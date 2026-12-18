import { createHash, randomBytes } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { q } from "../db/pool.ts";
import { config } from "../config.ts";
import { AppError } from "../errors.ts";
import { levelFromXp, xpForLevel, type Avatar, type Me } from "../../../shared/types.ts";

export const COOKIE = "ip_session";
const DAYS = 30;
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

export interface User {
  id: string; username: string | null; email: string | null;
  display_name: string; avatar: Avatar; is_guest: boolean; xp: number;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express { interface Request { user?: User } }
}

export function toMe(u: User): Me {
  const level = levelFromXp(u.xp);
  return {
    id: u.id, displayName: u.display_name, username: u.username, email: u.email,
    isGuest: u.is_guest, avatar: u.avatar, xp: u.xp, level,
    levelXp: xpForLevel(level), nextLevelXp: xpForLevel(level + 1),
  };
}

export function readCookie(header: string | undefined, name: string) {
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

export async function userFromCookie(header: string | undefined): Promise<User | null> {
  const token = readCookie(header, COOKIE);
  if (!token) return null;
  const [u] = await q<User>(
    `SELECT u.id,u.username,u.email,u.display_name,u.avatar,u.is_guest,u.xp
       FROM sessions s JOIN users u ON u.id=s.user_id
      WHERE s.token_hash=$1 AND s.expires_at > now()`, [sha(token)]);
  return u ?? null;
}

export async function createSession(res: Response, userId: string) {
  const token = randomBytes(32).toString("base64url");
  await q(`INSERT INTO sessions(token_hash,user_id,expires_at) VALUES ($1,$2, now() + interval '${DAYS} days')`, [sha(token), userId]);
  res.cookie(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/",
    secure: config.origin.startsWith("https://"),
    maxAge: DAYS * 86_400_000,
  });
}

export async function destroySession(req: Request, res: Response) {
  const token = readCookie(req.headers.cookie, COOKIE);
  if (token) await q("DELETE FROM sessions WHERE token_hash=$1", [sha(token)]);
  res.clearCookie(COOKIE, { path: "/" });
}

export async function attachUser(req: Request, _res: Response, next: NextFunction) {
  req.user = (await userFromCookie(req.headers.cookie)) ?? undefined;
  next();
}

export function requireUser(req: Request): User {
  if (!req.user) throw new AppError("Bu işlem için giriş yapmalısın.", 401);
  return req.user;
}
export function requireAccount(req: Request): User {
  const u = requireUser(req);
  if (u.is_guest) throw new AppError("Bu özellik için ücretsiz bir hesap oluşturmalısın.", 403);
  return u;
}
