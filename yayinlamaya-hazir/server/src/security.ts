import { AppError } from "./errors.ts";

const buckets = new Map<string, { count: number; reset: number }>();
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
}, 60_000).unref();

/** Sabit pencereli basit hız sınırlayıcı (tek sunucu için) */
export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.reset < now) buckets.set(key, (b = { count: 0, reset: now + windowMs }));
  if (++b.count > max) throw new AppError("Çok fazla istek gönderdin. Lütfen biraz bekleyip tekrar dene.", 429);
}
