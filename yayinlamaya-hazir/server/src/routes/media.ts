import express, { Router } from "express";
import { q } from "../db/pool.ts";
import { AppError } from "../errors.ts";
import { requireAccount } from "../auth/session.ts";
import { rateLimit } from "../security.ts";

export const mediaRouter = Router();
const MB = 1024 * 1024;

/** Dosya türü, istemcinin beyanına değil içeriğin imzasına göre belirlenir */
function sniff(b: Buffer): string | null {
  if (b.length < 12) return null;
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.toString("ascii", 0, 4) === "GIF8") return "image/gif";
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (b.toString("ascii", 4, 8) === "ftyp") return "video/mp4";
  if (b.readUInt32BE(0) === 0x1a45dfa3) return "video/webm";
  return null;
}

mediaRouter.post("/", (req, _res, next) => { requireAccount(req); next(); },
  express.raw({ type: ["image/*", "video/*"], limit: 16 * MB }),
  async (req, res) => {
    const me = requireAccount(req);
    rateLimit(`media:${me.id}`, 60, 3_600_000);
    const body = req.body as Buffer;
    const mime = Buffer.isBuffer(body) ? sniff(body) : null;
    if (!mime) throw new AppError("Desteklenmeyen dosya. PNG, JPG, GIF, WEBP, MP4 veya WEBM yükle.", 415);
    if (mime.startsWith("image/") && body.length > 4 * MB) throw new AppError("Görsel en fazla 4 MB olabilir.", 413);
    const [{ used }] = await q<{ used: string }>("SELECT COALESCE(sum(size),0) AS used FROM media WHERE owner_id=$1", [me.id]);
    if (Number(used) + body.length > 200 * MB) throw new AppError("Medya depolama kotan doldu (200 MB).", 413);
    const [{ id }] = await q<{ id: string }>("INSERT INTO media(owner_id,mime,bytes,size) VALUES ($1,$2,$3,$4) RETURNING id", [me.id, mime, body, body.length]);
    res.status(201).json({ id, url: `/api/media/${id}`, mime });
  });

mediaRouter.get("/:id", async (req, res) => {
  if (!/^[0-9a-f-]{36}$/.test(req.params.id)) throw new AppError("Dosya bulunamadı.", 404);
  const [m] = await q<{ mime: string; bytes: Buffer }>("SELECT mime,bytes FROM media WHERE id=$1", [req.params.id]);
  if (!m) throw new AppError("Dosya bulunamadı.", 404);
  res.set({ "Content-Type": m.mime, "Cache-Control": "public, max-age=31536000, immutable", "Accept-Ranges": "bytes" });
  // Video oynatıcıların (özellikle Safari) aralık isteklerini destekle
  const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    const len = m.bytes.length;
    const start = range[1] ? Number(range[1]) : Math.max(0, len - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), len - 1) : len - 1;
    if (start > end || start >= len) return void res.status(416).set("Content-Range", `bytes */${len}`).end();
    return void res.status(206).set("Content-Range", `bytes ${start}-${end}/${len}`).end(m.bytes.subarray(start, end + 1));
  }
  res.end(m.bytes);
});
