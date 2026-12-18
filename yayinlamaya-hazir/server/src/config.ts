const env = process.env;
export const config = {
  port: Number(env.PORT ?? 3000),
  databaseUrl: env.DATABASE_URL ?? "postgres://ip:ip_dev_pass@localhost:5432/ip",
  origin: env.APP_ORIGIN ?? "http://localhost:3000",
  isProd: env.NODE_ENV === "production",
  /** Testlerde bekleme sürelerini kısaltmak için (1 = normal) */
  timeScale: Number(env.TIME_SCALE ?? 1),
};

/** İsteğin kökeni bu uygulamaya mı ait? */
export function originAllowed(origin: string | undefined, host: string | undefined) {
  if (!origin) return true; // tarayıcı dışı istemciler; çerez koruması SameSite ile sağlanır
  if (origin === config.origin) return true;
  try {
    const u = new URL(origin);
    if (u.host === host) return true;
    return !config.isProd && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
  } catch { return false; }
}
