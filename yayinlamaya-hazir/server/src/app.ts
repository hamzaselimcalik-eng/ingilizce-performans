import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import { ZodError } from "zod";
import { config, originAllowed } from "./config.ts";
import { AppError } from "./errors.ts";
import { attachUser } from "./auth/session.ts";
import { authRouter } from "./auth/routes.ts";
import { quizRouter } from "./routes/quizzes.ts";
import { mediaRouter } from "./routes/media.ts";
import { statsRouter } from "./routes/stats.ts";
import { publicRooms, getRoom } from "./game/manager.ts";
import { attachSockets } from "./socket.ts";
import { rateLimit } from "./security.ts";

export function createApp() {
  const app = express();
  app.set("trust proxy", Number(process.env.TRUST_PROXY ?? 0));
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "blob:"],
        mediaSrc: ["'self'", "blob:"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'", "data:"],
        frameSrc: ["https://www.youtube-nocookie.com", "https://player.vimeo.com"],
        connectSrc: ["'self'", "ws:", "wss:"],
        upgradeInsecureRequests: config.origin.startsWith("https://") ? [] : null,
      },
    },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  }));

  app.use("/api", (req, _res, next) => {
    // CSRF: durum değiştiren istekler yalnızca kendi kökenimizden kabul edilir
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !originAllowed(req.headers.origin, req.headers.host)) {
      throw new AppError("Bu istek güvenlik nedeniyle reddedildi.", 403);
    }
    rateLimit(`api:${req.ip}`, 3000, 60_000);
    next();
  });
  app.use("/api", express.json({ limit: "400kb" }), attachUser);
  app.use("/api/auth", authRouter);
  app.use("/api/quizzes", quizRouter);
  app.use("/api/media", mediaRouter);
  app.use("/api/stats", statsRouter);
  app.get("/api/rooms", (_req, res) => { res.json({ rooms: publicRooms() }); });
  app.get("/api/rooms/:code", (req, res) => {
    rateLimit(`peek:${req.ip}`, 60, 60_000);
    const r = getRoom(req.params.code);
    res.json({ code: r.code, mode: r.mode, title: r.quiz.title, hasPassword: !!r.settings.password, players: r.players.size });
  });
  app.get("/api/health", (_req, res) => { res.json({ ok: true }); });
  app.use("/api", () => { throw new AppError("Aradığın kaynak bulunamadı.", 404); });

  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");
  if (existsSync(dist)) {
    app.use(express.static(dist, { index: false, maxAge: "1h" }));
    app.use((req, res, next) => (req.method === "GET" ? res.sendFile(path.join(dist, "index.html")) : next()));
  }

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) return void res.status(err.status).json({ error: err.message });
    if (err instanceof ZodError) return void res.status(400).json({ error: err.issues[0]?.message ?? "Bilgileri kontrol et.", field: err.issues[0]?.path.join(".") });
    if (err.type === "entity.too.large") return void res.status(413).json({ error: "Gönderdiğin dosya veya veri çok büyük." });
    if (err.type === "entity.parse.failed") return void res.status(400).json({ error: "İstek okunamadı." });
    console.error(err);
    res.status(500).json({ error: "Sunucuda bir sorun oluştu. Lütfen biraz sonra tekrar dene." });
  });

  const server = createServer(app);
  const io = attachSockets(server);
  return { app, server, io };
}
