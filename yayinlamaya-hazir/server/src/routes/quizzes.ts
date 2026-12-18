import { Router } from "express";
import { z } from "zod";
import { q, tx } from "../db/pool.ts";
import { AppError } from "../errors.ts";
import { requireAccount, requireUser } from "../auth/session.ts";
import { rateLimit } from "../security.ts";
import { grant } from "../game/progression.ts";
import { CATEGORIES, type QuizSummary, type QuestionDraft } from "../../../shared/types.ts";

export const quizRouter = Router();

const videoUrl = z.string().trim().max(300).refine(
  (v) => /^\/api\/media\/[0-9a-f-]{36}$/.test(v) || /^https:\/\/(www\.)?(youtube\.com\/watch\?|youtu\.be\/|youtube\.com\/shorts\/|vimeo\.com\/\d)/.test(v),
  "Video için YouTube/Vimeo bağlantısı kullan ya da dosya yükle.");

const questionSchema = z.object({
  text: z.string().trim().min(1, "Her sorunun bir metni olmalı.").max(300, "Soru metni en fazla 300 karakter olabilir."),
  options: z.array(z.object({ text: z.string().trim().min(1, "Boş cevap seçeneği bırakma.").max(120), correct: z.boolean() }))
    .min(2, "Her soruda en az 2 seçenek olmalı.").max(6, "Bir soruda en fazla 6 seçenek olabilir.")
    .refine((o) => o.some((x) => x.correct), "Her soruda en az bir doğru cevap işaretle."),
  timeLimit: z.number().int().min(5, "Süre en az 5 saniye olmalı.").max(180),
  points: z.number().int().min(0).max(2000),
  imageId: z.string().uuid().nullable(),
  videoUrl: videoUrl.nullable(),
  explanation: z.string().trim().max(400),
});
const quizSchema = z.object({
  title: z.string().trim().min(3, "Paket adı en az 3 karakter olmalı.").max(80),
  description: z.string().trim().max(300),
  category: z.enum(CATEGORIES),
  theme: z.number().int().min(0).max(5),
  visibility: z.enum(["private", "unlisted", "public"]),
  allowCopy: z.boolean(),
  questions: z.array(questionSchema).min(1, "En az bir soru eklemelisin.").max(100),
});

const uuid = (v: unknown) => {
  const r = z.string().uuid().safeParse(v);
  if (!r.success) throw new AppError("Soru paketi bulunamadı.", 404);
  return r.data;
};

const SELECT = `
  SELECT z.id, z.title, z.description, z.category, z.theme, z.visibility, z.allow_copy AS "allowCopy", z.plays,
         (SELECT count(*)::int FROM questions WHERE quiz_id=z.id) AS "questionCount",
         z.owner_id AS "ownerId", u.display_name AS "ownerName", (z.owner_id=$1) AS "isOwner",
         EXISTS(SELECT 1 FROM favorites f WHERE f.quiz_id=z.id AND f.user_id=$1) AS favorite,
         z.updated_at AS "updatedAt"
    FROM quizzes z JOIN users u ON u.id=z.owner_id`;

const NOBODY = "00000000-0000-0000-0000-000000000000";

quizRouter.get("/", async (req, res) => {
  const me = req.user?.id ?? NOBODY;
  const p = z.object({
    scope: z.enum(["public", "mine", "favorites"]).default("public"),
    search: z.string().max(80).default(""),
    category: z.string().max(40).default(""),
    sort: z.enum(["popular", "new"]).default("popular"),
  }).parse(req.query);
  if (p.scope !== "public") requireUser(req);
  const where = {
    public: "z.visibility='public'",
    mine: "z.owner_id=$1",
    favorites: "EXISTS(SELECT 1 FROM favorites f WHERE f.quiz_id=z.id AND f.user_id=$1) AND (z.visibility<>'private' OR z.owner_id=$1)",
  }[p.scope];
  const search = p.search.replace(/[\\%_]/g, "\\$&");
  const rows = await q<QuizSummary>(
    `${SELECT} WHERE ${where} AND (z.title ILIKE '%'||$2||'%' OR z.description ILIKE '%'||$2||'%') AND ($3='' OR z.category=$3)
     ORDER BY ${p.sort === "popular" ? "z.plays DESC, z.updated_at DESC" : "z.updated_at DESC"} LIMIT 100`,
    [me, search, p.category]);
  res.json({ quizzes: rows });
});

export async function loadQuestions(quizId: string) {
  return q<QuestionDraft & { id: string }>(
    `SELECT id, text, options, time_limit AS "timeLimit", points, image_id AS "imageId", video_url AS "videoUrl", explanation
       FROM questions WHERE quiz_id=$1 ORDER BY position`, [quizId]);
}

/** Erişim denetimli paket: özel paketleri yalnızca sahibi görebilir */
export async function findQuiz(id: unknown, userId: string) {
  const [quiz] = await q<QuizSummary>(`${SELECT} WHERE z.id=$2 AND (z.visibility<>'private' OR z.owner_id=$1)`, [userId, uuid(id)]);
  if (!quiz) throw new AppError("Soru paketi bulunamadı.", 404);
  return quiz;
}

quizRouter.get("/:id", async (req, res) => {
  const quiz = await findQuiz(req.params.id, req.user?.id ?? NOBODY);
  const questions = await loadQuestions(quiz.id);
  // Doğru cevaplar yalnızca sahibine gönderilir (hile koruması)
  res.json({
    quiz,
    questions: quiz.isOwner ? questions : questions.map((x) => ({ text: x.text, optionCount: x.options.length, timeLimit: x.timeLimit, points: x.points })),
  });
});

async function save(userId: string, data: z.infer<typeof quizSchema>, id?: string) {
  const mediaIds = data.questions.flatMap((x) => [x.imageId, x.videoUrl?.startsWith("/api/media/") ? x.videoUrl.slice(11) : null]).filter(Boolean) as string[];
  if (mediaIds.length) {
    const ok = await q("SELECT id FROM media WHERE id = ANY($1) AND (owner_id=$2 OR EXISTS(SELECT 1 FROM questions qq JOIN quizzes z ON z.id=qq.quiz_id WHERE z.owner_id=$2 AND (qq.image_id=media.id OR qq.video_url='/api/media/'||media.id)))", [mediaIds, userId]);
    if (ok.length !== new Set(mediaIds).size) throw new AppError("Eklenen medya dosyalarından biri bulunamadı. Lütfen yeniden yükle.");
  }
  return tx(async (c) => {
    let quizId = id;
    const vals = [data.title, data.description, data.category, data.theme, data.visibility, data.allowCopy];
    if (quizId) {
      const r = await c.query("UPDATE quizzes SET title=$3,description=$4,category=$5,theme=$6,visibility=$7,allow_copy=$8,updated_at=now() WHERE id=$1 AND owner_id=$2", [quizId, userId, ...vals]);
      if (!r.rowCount) throw new AppError("Bu paketi düzenleme yetkin yok.", 403);
      await c.query("DELETE FROM questions WHERE quiz_id=$1", [quizId]);
    } else {
      quizId = (await c.query("INSERT INTO quizzes(owner_id,title,description,category,theme,visibility,allow_copy) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id", [userId, ...vals])).rows[0].id as string;
    }
    for (const [i, x] of data.questions.entries()) {
      await c.query("INSERT INTO questions(quiz_id,position,text,options,time_limit,points,image_id,video_url,explanation) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [quizId, i, x.text, JSON.stringify(x.options), x.timeLimit, x.points, x.imageId, x.videoUrl, x.explanation]);
    }
    return quizId!;
  });
}

async function afterPublish(userId: string, d: z.infer<typeof quizSchema>) {
  if (d.visibility === "public" && d.questions.length >= 5) await grant(userId, ["creator"]);
}

quizRouter.post("/", async (req, res) => {
  const me = requireAccount(req);
  rateLimit(`quiz:${me.id}`, 60, 3_600_000);
  const d = quizSchema.parse(req.body);
  const id = await save(me.id, d);
  await afterPublish(me.id, d);
  res.status(201).json({ id });
});

quizRouter.put("/:id", async (req, res) => {
  const me = requireAccount(req);
  const d = quizSchema.parse(req.body);
  const id = await save(me.id, d, uuid(req.params.id));
  await afterPublish(me.id, d);
  res.json({ id });
});

quizRouter.delete("/:id", async (req, res) => {
  const me = requireAccount(req);
  const rows = await q("DELETE FROM quizzes WHERE id=$1 AND owner_id=$2 RETURNING id", [uuid(req.params.id), me.id]);
  if (!rows.length) throw new AppError("Bu paketi silme yetkin yok.", 403);
  res.json({ ok: true });
});

quizRouter.post("/:id/copy", async (req, res) => {
  const me = requireAccount(req);
  rateLimit(`copy:${me.id}`, 30, 3_600_000);
  const quiz = await findQuiz(req.params.id, me.id);
  if (!quiz.isOwner && !quiz.allowCopy) throw new AppError("Paket sahibi kopyalamaya izin vermiyor.", 403);
  const id = await tx(async (c) => {
    const newId = (await c.query("INSERT INTO quizzes(owner_id,title,description,category,theme) VALUES ($1,$2,$3,$4,$5) RETURNING id",
      [me.id, `${quiz.title} (kopya)`.slice(0, 80), quiz.description, quiz.category, quiz.theme])).rows[0].id;
    await c.query(`INSERT INTO questions(quiz_id,position,text,options,time_limit,points,image_id,video_url,explanation)
      SELECT $1,position,text,options,time_limit,points,image_id,video_url,explanation FROM questions WHERE quiz_id=$2`, [newId, quiz.id]);
    return newId;
  });
  res.status(201).json({ id });
});

quizRouter.put("/:id/favorite", async (req, res) => {
  const me = requireUser(req);
  const quiz = await findQuiz(req.params.id, me.id);
  const { favorite } = z.object({ favorite: z.boolean() }).parse(req.body);
  await q(favorite ? "INSERT INTO favorites VALUES ($1,$2) ON CONFLICT DO NOTHING" : "DELETE FROM favorites WHERE user_id=$1 AND quiz_id=$2", [me.id, quiz.id]);
  res.json({ ok: true });
});
