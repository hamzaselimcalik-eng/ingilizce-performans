// Gerçek sunucu + gerçek PostgreSQL + gerçek Socket.IO istemcileriyle uçtan uca testler
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://ip:ip_dev_pass@localhost:5432/ip_test";
process.env.TIME_SCALE = "0.04";
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { io as connect, type Socket } from "socket.io-client";
import type { Snapshot, GameMode, RoomSettings } from "../../shared/types.ts";

const { createApp } = await import("../src/app.ts");
const { migrate, pool, q } = await import("../src/db/pool.ts");
const { seed } = await import("../src/db/seed.ts");
const { rooms, closeRoom } = await import("../src/game/manager.ts");

let base = "";
let app: ReturnType<typeof createApp>;
const sockets: Socket[] = [];
const run = Date.now().toString(36).slice(-6);

before(async () => {
  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
  await migrate(); await seed();
  app = createApp();
  await new Promise<void>((r) => app.server.listen(0, r));
  base = `http://localhost:${(app.server.address() as any).port}`;
});
after(async () => {
  sockets.forEach((s) => s.close());
  for (const c of [...rooms.keys()]) closeRoom(c);
  await app.io.close();
  await new Promise((r) => setTimeout(r, 300));
  await pool.end();
});

class Client {
  cookie = ""; id = ""; socket!: Socket; state!: Snapshot; closed: string | null = null;
  private waiters: (() => void)[] = [];

  async api(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const raw = Buffer.isBuffer(body);
    const res = await fetch(base + path, {
      method, headers: { cookie: this.cookie, ...(body && !raw ? { "content-type": "application/json" } : {}), ...headers },
      body: body ? (raw ? (body as any) : JSON.stringify(body)) : undefined,
    });
    const set = res.headers.getSetCookie().find((c) => c.startsWith("ip_session=") && !c.startsWith("ip_session=;"));
    if (set) this.cookie = set.split(";")[0];
    return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
  }
  static async guest(name: string) {
    const c = new Client();
    const r = await c.api("POST", "/api/auth/guest", { displayName: name });
    assert.equal(r.status, 200);
    c.id = r.body.user.id;
    await c.connect();
    return c;
  }
  async connect() {
    this.socket = connect(base, { extraHeaders: { cookie: this.cookie }, transports: ["websocket"], forceNew: true });
    sockets.push(this.socket);
    this.socket.on("state", (s: Snapshot) => { this.state = s; this.waiters.splice(0).forEach((w) => w()); });
    this.socket.on("closed", (d) => { this.closed = d.reason; });
    await new Promise<void>((res, rej) => { this.socket.once("connect", () => res()); this.socket.once("connect_error", rej); });
  }
  emit(event: string, data: unknown = {}) { return this.socket.timeout(3000).emitWithAck(event, data) as Promise<any>; }
  async ok(event: string, data: unknown = {}) {
    const r = await this.emit(event, data);
    assert.ok(r.ok, `${event}: ${r.error}`);
    return r;
  }
  async until(pred: (s: Snapshot) => boolean, label = "", ms = 8000) {
    const end = Date.now() + ms;
    while (!(this.state && pred(this.state))) {
      if (Date.now() > end) assert.fail(`beklenen durum gelmedi: ${label} (faz: ${this.state?.phase})`);
      await new Promise<void>((r) => { this.waiters.push(r); setTimeout(r, 100); });
    }
    return this.state;
  }
}

const quizId = async (title: string) => (await q("SELECT id FROM quizzes WHERE title LIKE $1", [`${title}%`]))[0].id as string;

async function lobby(mode: GameMode, names: string[], settings: Partial<RoomSettings> = {}, pack = "Sınav") {
  const clients = await Promise.all(names.map((n) => Client.guest(n)));
  const [host] = clients;
  const { code } = await host.ok("room:create", { quizId: await quizId(pack), mode, settings: { shuffleAnswers: false, ...settings } });
  for (const c of clients) await c.ok("room:join", { code });
  await host.until((s) => s.players.length === clients.length, "lobi dolsun");
  return { clients, host, code: code as string };
}
/** Karıştırma kapalıyken 0 numaralı seçenek doğrudur */
const RIGHT = 0, WRONG = 1;

async function playRound(clients: Client[], choices: (number | null)[], index: number) {
  await Promise.all(clients.map((c) => c.until((s) => s.phase === "question" && s.question!.index === index, `soru ${index}`)));
  for (let i = 0; i < clients.length; i++) {
    if (choices[i] === null) continue;
    await clients[i].ok("game:answer", { index, choice: choices[i] });
    await new Promise((r) => setTimeout(r, 15));
  }
}

test("klasik: sunucu yönetimli akış, hız puanı, cevap gizliliği, kalıcılık, rövanş", async () => {
  const { clients, host, code } = await lobby("classic", ["Ada", "Bora"]);
  const [a, b] = clients;
  assert.equal((await b.emit("room:start")).ok, false, "yalnızca ev sahibi başlatabilir");
  await host.ok("room:start");
  for (let i = 0; i < 6; i++) {
    await a.until((s) => s.phase === "question" && s.question!.index === i);
    assert.equal(a.state.you!.feedback, null);
    assert.equal(a.state.reveal, null, "doğru cevap soru sırasında gönderilmemeli");
    assert.ok(!JSON.stringify(a.state).includes('"correct":true'));
    await playRound(clients, [RIGHT, WRONG], i);
    await a.until((s) => s.phase === "reveal" && s.reveal !== null);
    assert.deepEqual(a.state.reveal!.correctOptions, [0]);
    assert.deepEqual(a.state.reveal!.distribution.slice(0, 2), [1, 1]);
    assert.equal(a.state.you!.feedback!.correct, true);
  }
  const s = await a.until((s) => !!s.results?.you, "sonuç ve ödül");
  assert.equal(s.results!.ranking[0].id, a.id);
  assert.equal(s.results!.ranking[0].correct, 6);
  assert.ok(s.results!.you!.xp >= 180);
  assert.ok(s.results!.you!.achievements.includes("first_win"));
  assert.ok(s.results!.you!.achievements.includes("streak_5"));
  const stats = await a.api("GET", "/api/stats/me");
  assert.equal(stats.body.totals.games, 1);
  assert.equal(stats.body.totals.wins, 1);
  assert.equal((await q("SELECT count(*)::int n FROM games WHERE mode='classic'"))[0].n, 1);
  await host.ok("room:rematch");
  await b.until((s) => s.phase === "lobby" && s.players.every((p) => p.score === 0));
  assert.equal(rooms.get(code)!.phase, "lobby");
});

test("yeniden bağlanma: puan korunur ve aynı soruya dönülür", async () => {
  const { clients, host, code } = await lobby("classic", ["Cem", "Derya"]);
  const [a, b] = clients;
  await host.ok("room:start");
  await playRound(clients, [RIGHT, RIGHT], 0);
  await b.until((s) => s.phase === "question" && s.question!.index === 1);
  const score = b.state.players.find((p) => p.id === b.id)!.score;
  assert.ok(score > 0);
  b.socket.close();
  await a.until((s) => s.players.find((p) => p.id === b.id)?.connected === false, "kopma");
  await b.connect();
  const r = await b.ok("room:join", { code });
  assert.equal(r.snapshot.players.find((p: any) => p.id === b.id).score, score);
  await host.ok("room:end");
  await a.until((s) => s.phase === "finished");
});

test("eleme: yanlış cevaplayan elenir ve son kalan kazanır", async () => {
  const { clients, host } = await lobby("elimination", ["E1", "E2", "E3"]);
  await host.ok("room:start");
  await playRound(clients, [RIGHT, RIGHT, WRONG], 0);
  await host.until((s) => s.phase === "reveal" && s.reveal!.eliminatedNow.length === 1);
  await clients[2].until((s) => s.you!.eliminated);
  await clients[2].until((s) => s.phase === "question" && s.question!.index === 1);
  assert.equal((await clients[2].emit("game:answer", { index: 1, choice: 0 })).ok, false);
  await playRound(clients.slice(0, 2), [RIGHT, RIGHT], 1); // ikisi de doğru → yavaş olan elenir
  const s = await host.until((s) => s.phase === "finished" && !!s.results);
  assert.deepEqual(s.results!.ranking.map((r) => r.name), ["E1", "E2", "E3"]);
});

test("hayatta kalma: canlar azalır, canı biten elenir", async () => {
  const { clients, host } = await lobby("survival", ["H1", "H2"], { lives: 2 });
  await host.ok("room:start");
  await playRound(clients, [RIGHT, WRONG], 0);
  await clients[1].until((s) => s.you!.lives === 1);
  await playRound(clients, [RIGHT, null], 1);
  const s = await host.until((s) => s.phase === "finished" && !!s.results, "bitiş");
  assert.equal(s.results!.ranking[1].eliminated, true);
});

test("takım savaşı: otomatik denge, ortalama puan ve takım bonusu", async () => {
  const { clients, host } = await lobby("team", ["T1", "T2", "T3", "T4"]);
  await clients[0].ok("room:team", { team: 0 }); await clients[1].ok("room:team", { team: 0 });
  await host.ok("room:start");
  await playRound(clients, [RIGHT, RIGHT, WRONG, WRONG], 0);
  const s = await host.until((s) => s.phase === "reveal");
  assert.equal(s.teams.length, 2);
  assert.ok(s.teams[0].score > s.teams[1].score);
  assert.ok(s.teams[0].score > 700 + 200 - 100);
  await host.ok("room:end");
  await host.until((s) => s.phase === "finished");
});

test("zamana karşı: herkes kendi hızında, yanlışta donma, süre dolunca bitiş", async () => {
  const { clients, host } = await lobby("race", ["R1", "R2"], { raceSeconds: 60 });
  const [a, b] = clients;
  await host.ok("room:start");
  await a.until((s) => s.phase === "running");
  const r1 = await a.ok("game:answer", { index: 0, choice: RIGHT });
  assert.equal(r1.feedback.correct, true);
  await a.until((s) => s.question?.index === 1);
  const w = await b.ok("game:answer", { index: 0, choice: WRONG });
  assert.equal(w.feedback.correct, false);
  assert.match((await b.emit("game:answer", { index: 1, choice: RIGHT })).error, /bekle/i);
  const s = await host.until((s) => s.phase === "finished" && !!s.results, "süre sonu");
  assert.equal(s.results!.ranking[0].name, "R1");
});

test("serbest oyun: tek kişi, süre yok, açıklama ve elle ilerleme", async () => {
  const { host } = await lobby("free", ["Solo"]);
  await host.ok("room:start");
  for (let i = 0; i < 6; i++) {
    await host.until((s) => s.phase === "running" && s.question?.index === i && !s.you!.feedback);
    assert.equal(host.state.phaseEndsAt, null);
    await host.ok("game:answer", { index: i, choice: RIGHT });
    await host.until((s) => !!s.you!.feedback);
    await host.ok("game:next");
  }
  await host.until((s) => s.phase === "finished" && !!s.results?.you);
});

test("arkadaş modu: jokerler, şifre, odadan çıkarma", async () => {
  const [a, b, c] = await Promise.all(["F1", "F2", "F3"].map((n) => Client.guest(n)));
  const { code } = await a.ok("room:create", { quizId: await quizId("Sınav"), mode: "friends", settings: { password: "gizli", shuffleAnswers: false, isPublic: true } });
  await a.ok("room:join", { code });
  assert.equal((await b.emit("room:join", { code })).status, 401);
  assert.equal((await b.emit("room:join", { code, password: "yanlis" })).ok, false);
  await b.ok("room:join", { code, password: "gizli" });
  await c.ok("room:join", { code, password: "gizli" });
  assert.equal((await a.api("GET", "/api/rooms")).body.rooms.some((r: any) => r.code === code), false, "arkadaş odası listelenmez");
  await a.ok("room:kick", { userId: c.id });
  await c.until(() => c.closed !== null);
  assert.equal((await c.emit("room:join", { code, password: "gizli" })).ok, false);
  await a.ok("room:start");
  await a.until((s) => s.phase === "question");
  await a.ok("game:joker", { type: "fifty" });
  await a.until((s) => s.you!.hidden.length === 2);
  assert.ok(!a.state.you!.hidden.includes(0));
  assert.equal((await a.emit("game:joker", { type: "fifty" })).ok, false);
  await a.ok("game:joker", { type: "double" });
  await playRound([a, b], [RIGHT, RIGHT], 0);
  const s = await a.until((s) => s.phase === "reveal");
  assert.ok(s.players.find((p) => p.id === a.id)!.score > 1000);
  await a.ok("room:end");
  await a.until((s) => s.phase === "finished");
});

test("erken bitirilen oyun galibiyet ve podyum XP'si vermez", async () => {
  const { clients, host } = await lobby("classic", ["X1", "X2"]);
  await host.ok("room:start");
  await playRound(clients, [RIGHT, WRONG], 0);
  await host.until((s) => s.phase === "reveal");
  await host.ok("room:end");
  const s = await host.until((s) => !!s.results?.you);
  assert.equal(s.results!.you!.xp, 30);
  assert.ok(!s.results!.you!.achievements.includes("first_win"));
});

test("hesap, paket yönetimi ve güvenlik denetimleri", async () => {
  const u = new Client();
  const reg = { username: `kul_${run}`, email: `k_${run}@ornek.com`, password: "cok-gizli-123", displayName: "Kullanıcı" };
  assert.equal((await u.api("POST", "/api/auth/register", { ...reg, password: "123" })).status, 400);
  assert.equal((await u.api("POST", "/api/auth/register", reg)).status, 201);
  assert.equal((await new Client().api("POST", "/api/auth/register", reg)).status, 409);
  assert.equal((await new Client().api("POST", "/api/auth/login", { login: reg.username, password: "yanlis-sifre" })).status, 401);
  const u2 = new Client();
  assert.equal((await u2.api("POST", "/api/auth/login", { login: reg.email, password: reg.password })).status, 200);

  const question = { text: "Soru?", options: [{ text: "A", correct: true }, { text: "B", correct: false }], timeLimit: 20, points: 1000, imageId: null as string | null, videoUrl: null, explanation: "" };
  const quiz = { title: "Deneme Paketi", description: "", category: "Kelime", theme: 0, visibility: "private", allowCopy: false, questions: [question] };
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const up = await u.api("POST", "/api/media", png, { "content-type": "image/png" });
  assert.equal(up.status, 201);
  assert.equal((await u.api("POST", "/api/media", Buffer.from("<svg onload=alert(1)></svg>"), { "content-type": "image/svg+xml" })).status, 415);
  assert.equal((await fetch(base + up.body.url)).headers.get("content-type"), "image/png");

  const made = await u.api("POST", "/api/quizzes", { ...quiz, questions: [{ ...question, imageId: up.body.id }] });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const id = made.body.id;
  const stranger = await Client.guest("Yabancı");
  assert.equal((await stranger.api("GET", `/api/quizzes/${id}`)).status, 404, "özel paket gizli");
  assert.equal((await stranger.emit("room:create", { quizId: id, mode: "classic" })).ok, false);
  assert.equal((await stranger.api("POST", "/api/quizzes", quiz)).status, 403, "misafir paket oluşturamaz");

  assert.equal((await u.api("PUT", `/api/quizzes/${id}`, { ...quiz, visibility: "public" })).status, 200);
  const seen = await stranger.api("GET", `/api/quizzes/${id}`);
  assert.equal(seen.status, 200);
  assert.ok(!JSON.stringify(seen.body.questions).includes("correct"), "cevaplar sızmamalı");

  const other = new Client();
  await other.api("POST", "/api/auth/register", { ...reg, username: `dig_${run}`, email: `d_${run}@ornek.com` });
  assert.equal((await other.api("PUT", `/api/quizzes/${id}`, quiz)).status, 403);
  assert.equal((await other.api("DELETE", `/api/quizzes/${id}`)).status, 403);
  assert.equal((await other.api("POST", `/api/quizzes/${id}/copy`)).status, 403, "kopyalama kapalı");
  assert.equal((await other.api("PUT", `/api/quizzes/${id}/favorite`, { favorite: true })).status, 200);
  assert.equal((await other.api("GET", "/api/quizzes?scope=favorites")).body.quizzes.length, 1);

  assert.equal((await u.api("POST", "/api/quizzes", quiz, { origin: "https://kotu.example" })).status, 403, "CSRF");
  assert.equal((await u.api("POST", "/api/quizzes", { ...quiz, questions: [{ ...question, options: [{ text: "A", correct: false }, { text: "B", correct: false }] }] })).status, 400);
  assert.equal((await u.api("GET", "/api/quizzes/bozuk-id")).status, 404);
  assert.equal((await u.api("DELETE", `/api/quizzes/${id}`)).status, 200);
  await u.api("POST", "/api/auth/logout");
  assert.equal((await u.api("GET", "/api/stats/me")).status, 401);
  assert.ok((await u2.api("GET", "/api/stats/leaderboard")).body.rows);
});
