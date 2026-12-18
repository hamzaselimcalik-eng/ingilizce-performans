import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { z, ZodError } from "zod";
import { MODES, REACTIONS, levelFromXp } from "../../shared/types.ts";
import { originAllowed } from "./config.ts";
import { AppError } from "./errors.ts";
import { userFromCookie } from "./auth/session.ts";
import { rateLimit } from "./security.ts";
import { closeRoom, createRoom, getRoom } from "./game/manager.ts";
import { findQuiz, loadQuestions } from "./routes/quizzes.ts";
import type { Transport } from "./game/room.ts";

const code = z.string().regex(/^\d{6}$/, "Oda kodu 6 haneli olmalı.");
const settingsSchema = z.object({
  isPublic: z.boolean().default(false),
  password: z.string().max(30).default(""),
  maxPlayers: z.number().int().min(1).max(100).default(50),
  hostPlays: z.boolean().default(true),
  autoAdvance: z.boolean().default(true),
  shuffleQuestions: z.boolean().default(false),
  shuffleAnswers: z.boolean().default(true),
  raceSeconds: z.number().int().min(30).max(600).default(90),
  teamCount: z.number().int().min(2).max(4).default(2),
  lives: z.number().int().min(1).max(5).default(3),
});

export function attachSockets(http: HttpServer) {
  const io = new Server(http, {
    maxHttpBufferSize: 10_000,
    allowRequest: (req, cb) => cb(null, originAllowed(req.headers.origin, req.headers.host)),
  });
  const channel = (roomCode: string, userId: string) => `${roomCode}:${userId}`;
  const transport = (roomCode: string): Transport => ({
    state: (u, s) => io.to(channel(roomCode, u)).emit("state", s),
    reaction: (u, d) => io.to(channel(roomCode, u)).emit("reaction", d),
    closed: (u, reason) => {
      io.to(channel(roomCode, u)).emit("closed", { code: roomCode, reason });
      io.in(channel(roomCode, u)).socketsLeave(channel(roomCode, u));
    },
  });

  io.use(async (socket, next) => {
    try {
      const user = await userFromCookie(socket.handshake.headers.cookie);
      if (!user) return next(new Error("AUTH"));
      socket.data.userId = user.id;
      next();
    } catch { next(new Error("SERVER")); }
  });

  io.on("connection", (socket: Socket) => {
    const userId: string = socket.data.userId;

    /** Bu soketin bulunduğu oda (aynı anda tek oda) */
    const current = () => {
      if (!socket.data.code) throw new AppError("Önce bir odaya katılmalısın.");
      return getRoom(socket.data.code);
    };
    const detach = () => {
      const c: string | undefined = socket.data.code;
      if (!c) return;
      socket.data.code = undefined;
      void socket.leave(channel(c, userId));
      try { getRoom(c).disconnect(userId, socket.id); } catch { /* oda kapanmış */ }
    };

    function on<S extends z.ZodType>(event: string, schema: S, handler: (data: z.infer<S>) => unknown) {
      socket.on(event, async (payload: unknown, ack?: (r: unknown) => void) => {
        const reply = typeof ack === "function" ? ack : () => {};
        try {
          rateLimit(`ws:${userId}`, 200, 10_000);
          const result = await handler(schema.parse(payload ?? {}));
          reply({ ok: true, ...(result as object) });
        } catch (e) {
          if (e instanceof AppError) return reply({ ok: false, error: e.message, status: e.status });
          if (e instanceof ZodError) return reply({ ok: false, error: e.issues[0]?.message ?? "Geçersiz istek.", status: 400 });
          console.error(`Soket hatası (${event}):`, e);
          reply({ ok: false, error: "Beklenmeyen bir hata oluştu. Lütfen tekrar dene.", status: 500 });
        }
      });
    }

    async function profile() {
      const u = await userFromCookie(socket.handshake.headers.cookie);
      if (!u) throw new AppError("Oturumun sona ermiş. Yeniden giriş yap.", 401);
      return { id: u.id, name: u.display_name, avatar: u.avatar, level: levelFromXp(u.xp) };
    }

    on("room:create", z.object({ quizId: z.string(), mode: z.enum(MODES), settings: settingsSchema.prefault({}) }), async (d) => {
      rateLimit(`create:${userId}`, 30, 600_000);
      const quiz = await findQuiz(d.quizId, userId);
      const questions = await loadQuestions(quiz.id);
      const settings = { ...d.settings };
      if (d.mode === "friends") Object.assign(settings, { isPublic: false, hostPlays: true });
      const roomCode: { v: string } = { v: "" };
      const lazy: Transport = {
        state: (u, s) => transport(roomCode.v).state(u, s),
        reaction: (u, x) => transport(roomCode.v).reaction(u, x),
        closed: (u, x) => transport(roomCode.v).closed(u, x),
      };
      const room = createRoom(d.mode, userId, settings, { id: quiz.id, title: quiz.title, ownerId: quiz.ownerId, questions }, lazy);
      roomCode.v = room.code;
      return { code: room.code };
    });

    on("room:join", z.object({ code, password: z.string().max(30).optional() }), async (d) => {
      // Oda kodu ve şifre deneme saldırılarına karşı
      rateLimit(`join:${userId}`, 40, 60_000);
      const room = getRoom(d.code);
      const me = await profile();
      if (socket.data.code && socket.data.code !== d.code) detach();
      await socket.join(channel(d.code, userId));
      try {
        room.join(me, socket.id, d.password);
      } catch (e) {
        await socket.leave(channel(d.code, userId));
        throw e;
      }
      socket.data.code = d.code;
      return { snapshot: room.snapshot(userId) };
    });

    on("room:leave", z.object({}), () => {
      const c: string | undefined = socket.data.code;
      if (!c) return;
      const room = getRoom(c);
      socket.data.code = undefined;
      void socket.leave(channel(c, userId));
      room.leave(userId);
    });
    on("room:start", z.object({}), () => current().start(userId));
    on("room:next", z.object({}), () => current().next(userId));
    on("room:end", z.object({}), () => current().end(userId));
    on("room:rematch", z.object({}), () => current().rematch(userId));
    on("room:close", z.object({}), () => {
      const room = current();
      if (room.hostId !== userId) throw new AppError("Bunu yalnızca oda sahibi yapabilir.", 403);
      closeRoom(room.code, "Oda sahibi odayı kapattı.");
    });
    on("room:kick", z.object({ userId: z.string().uuid() }), (d) => current().kick(userId, d.userId));
    on("room:team", z.object({ team: z.number().int().min(0).max(3) }), (d) => current().setTeam(userId, d.team));
    on("room:react", z.object({ reaction: z.enum(REACTIONS) }), (d) => {
      rateLimit(`react:${userId}`, 8, 5_000);
      current().react(userId, d.reaction);
    });
    on("game:answer", z.object({ index: z.number().int().min(0), choice: z.number().int().min(0).max(5) }), (d) => ({ feedback: current().answer(userId, d.index, d.choice) }));
    on("game:next", z.object({}), () => current().nextOwn(userId));
    on("game:joker", z.object({ type: z.enum(["fifty", "double", "shield"]) }), (d) => current().joker(userId, d.type));

    socket.on("disconnect", detach);
  });
  return io;
}
