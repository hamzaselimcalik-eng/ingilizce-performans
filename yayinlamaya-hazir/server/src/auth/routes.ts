import { Router } from "express";
import { z } from "zod";
import { randomInt } from "node:crypto";
import { q } from "../db/pool.ts";
import { AppError } from "../errors.ts";
import { rateLimit } from "../security.ts";
import { hashPassword, verifyPassword } from "./password.ts";
import { createSession, destroySession, requireUser, toMe, type User } from "./session.ts";

export const authRouter = Router();

export const nameSchema = z.string().trim().min(2, "Görünen ad en az 2 karakter olmalı.").max(20, "Görünen ad en fazla 20 karakter olabilir.");
export const avatarSchema = z.object({
  shape: z.number().int().min(0).max(5),
  color: z.number().int().min(0).max(9),
  eyes: z.number().int().min(0).max(5),
  mouth: z.number().int().min(0).max(5),
  extra: z.number().int().min(0).max(5),
});
const passwordSchema = z.string().min(8, "Şifre en az 8 karakter olmalı.").max(128);
const registerSchema = z.object({
  username: z.string().trim().regex(/^[a-zA-Z0-9_]{3,20}$/, "Kullanıcı adı 3-20 karakter olmalı; harf, rakam ve alt çizgi kullanabilirsin."),
  email: z.string().trim().email("Geçerli bir e-posta adresi gir.").max(120),
  password: passwordSchema,
  displayName: nameSchema,
});

const randomAvatar = () => ({ shape: randomInt(6), color: randomInt(10), eyes: randomInt(6), mouth: randomInt(6), extra: randomInt(6) });
const getUser = async (id: string) => (await q<User>("SELECT * FROM users WHERE id=$1", [id]))[0];

authRouter.get("/me", (req, res) => { res.json({ user: req.user ? toMe(req.user) : null }); });

authRouter.post("/guest", async (req, res) => {
  rateLimit(`guest:${req.ip}`, 400, 3_600_000);
  const { displayName } = z.object({ displayName: nameSchema }).parse(req.body);
  if (req.user?.is_guest) {
    await q("UPDATE users SET display_name=$2 WHERE id=$1", [req.user.id, displayName]);
    return void res.json({ user: toMe(await getUser(req.user.id)) });
  }
  if (req.user) return void res.json({ user: toMe(req.user) });
  const [u] = await q<User>("INSERT INTO users(display_name,avatar,is_guest) VALUES ($1,$2,true) RETURNING *", [displayName, randomAvatar()]);
  await createSession(res, u.id);
  res.json({ user: toMe(u) });
});

authRouter.post("/register", async (req, res) => {
  rateLimit(`register:${req.ip}`, 20, 3_600_000);
  const d = registerSchema.parse(req.body);
  const [dup] = await q<{ u: boolean }>("SELECT lower(username)=lower($1) AS u FROM users WHERE lower(username)=lower($1) OR lower(email)=lower($2) LIMIT 1", [d.username, d.email]);
  if (dup) throw new AppError(dup.u ? "Bu kullanıcı adı alınmış." : "Bu e-posta adresi zaten kayıtlı.", 409);
  const hash = await hashPassword(d.password);
  let user: User;
  try {
    // Misafir olarak kazanılan XP ve geçmiş hesaba taşınır
    [user] = req.user?.is_guest
      ? await q<User>("UPDATE users SET username=$2,email=$3,password_hash=$4,display_name=$5,is_guest=false WHERE id=$1 RETURNING *", [req.user.id, d.username, d.email, hash, d.displayName])
      : await q<User>("INSERT INTO users(username,email,password_hash,display_name,avatar) VALUES ($1,$2,$3,$4,$5) RETURNING *", [d.username, d.email, hash, d.displayName, randomAvatar()]);
  } catch (e: any) {
    if (e.code === "23505") throw new AppError("Bu kullanıcı adı veya e-posta kullanımda.", 409);
    throw e;
  }
  await destroySession(req, res);
  await createSession(res, user.id);
  res.status(201).json({ user: toMe(user) });
});

authRouter.post("/login", async (req, res) => {
  rateLimit(`login:${req.ip}`, 30, 900_000);
  const d = z.object({ login: z.string().trim().min(1).max(120), password: z.string().min(1).max(128) }).parse(req.body);
  rateLimit(`login-user:${d.login.toLowerCase()}`, 10, 900_000);
  const [u] = await q<User & { password_hash: string }>("SELECT * FROM users WHERE (lower(username)=lower($1) OR lower(email)=lower($1)) AND is_guest=false", [d.login]);
  if (!u || !(await verifyPassword(d.password, u.password_hash))) throw new AppError("Kullanıcı adı/e-posta veya şifre hatalı.", 401);
  await destroySession(req, res);
  await createSession(res, u.id);
  res.json({ user: toMe(u) });
});

authRouter.post("/logout", async (req, res) => {
  await destroySession(req, res);
  res.json({ ok: true });
});

authRouter.patch("/profile", async (req, res) => {
  const me = requireUser(req);
  const d = z.object({ displayName: nameSchema.optional(), avatar: avatarSchema.optional() }).parse(req.body);
  await q("UPDATE users SET display_name=COALESCE($2,display_name), avatar=COALESCE($3,avatar) WHERE id=$1", [me.id, d.displayName ?? null, d.avatar ?? null]);
  res.json({ user: toMe(await getUser(me.id)) });
});

authRouter.post("/password", async (req, res) => {
  const me = requireUser(req);
  rateLimit(`pw:${me.id}`, 8, 900_000);
  const d = z.object({ current: z.string().max(128), next: passwordSchema }).parse(req.body);
  const [u] = await q<{ password_hash: string | null }>("SELECT password_hash FROM users WHERE id=$1", [me.id]);
  if (!u.password_hash || !(await verifyPassword(d.current, u.password_hash))) throw new AppError("Mevcut şifren hatalı.", 401);
  await q("UPDATE users SET password_hash=$2 WHERE id=$1", [me.id, await hashPassword(d.next)]);
  await q("DELETE FROM sessions WHERE user_id=$1", [me.id]); // diğer cihazlardan çıkış
  await createSession(res, me.id);
  res.json({ ok: true });
});
