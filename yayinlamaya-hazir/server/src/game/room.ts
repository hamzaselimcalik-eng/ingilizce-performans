import { randomInt } from "node:crypto";
import {
  MIN_PLAYERS, SELF_PACED,
  type Feedback, type GameMode, type Joker, type Phase, type QuestionDraft, type Reaction,
  type ResultRow, type Results, type RoomSettings, type Snapshot, type TeamView,
} from "../../../shared/types.ts";
import { config } from "../config.ts";
import { AppError } from "../errors.ts";
import { Player, type Profile } from "./player.ts";
import { pickEliminated, racePoints, ranked, survivalTimeFactor, syncedPoints } from "./rules.ts";
import { saveGame, type Reward } from "./progression.ts";

export interface RoomQuiz { id: string; title: string; ownerId: string; questions: (QuestionDraft & { id: string })[] }
export interface Transport {
  state(userId: string, snapshot: Snapshot): void;
  reaction(userId: string, data: { from: string; reaction: Reaction }): void;
  closed(userId: string, reason: string): void;
}

const TEAMS = [
  { name: "Neon Kaplanlar", color: "#f472b6" },
  { name: "Mavi Kuyruklular", color: "#22d3ee" },
  { name: "Lime Şimşekleri", color: "#a3e635" },
  { name: "Altın Baykuşlar", color: "#fbbf24" },
];
const T = { countdown: 3500, intro: 2500, reveal: 5000, leaderboard: 5000, freeze: 2500 };
const scaled = (ms: number) => ms * config.timeScale;

function shuffle<V>(a: V[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class Room {
  players = new Map<string, Player>();
  /** Kullanıcı başına açık bağlantılar (birden fazla sekme olabilir) */
  conns = new Map<string, Set<string>>();
  kicked = new Set<string>();
  phase: Phase = "lobby";
  phaseEndsAt: number | null = null;
  emptySince: number | null = Date.now();
  private timer: NodeJS.Timeout | null = null;
  private graceTimer: NodeJS.Timeout | null = null;
  private order: number[] = [];
  private perms: number[][] = [];
  private round = 0;
  private startedAt = new Date();
  private startCount = 0;
  private questionStart = 0;
  private reveal: Snapshot["reveal"] = null;
  private results: Omit<Results, "you"> | null = null;
  private rewards = new Map<string, Reward>();
  private dirty = false;
  private hostAway: number | null = null;

  code: string; mode: GameMode; hostId: string; settings: RoomSettings; quiz: RoomQuiz;
  private io: Transport;

  constructor(code: string, mode: GameMode, hostId: string, settings: RoomSettings, quiz: RoomQuiz, io: Transport) {
    this.code = code; this.mode = mode; this.hostId = hostId;
    this.settings = settings; this.quiz = quiz; this.io = io;
  }

  get selfPaced() { return SELF_PACED.includes(this.mode); }
  get inGame() { return this.phase !== "lobby" && this.phase !== "finished"; }
  private connected(id: string) { return (this.conns.get(id)?.size ?? 0) > 0; }
  private alive() { return [...this.players.values()].filter((p) => !p.eliminated); }
  private question(i: number) { return this.quiz.questions[this.order[i]]; }

  // ───────────── Üyelik ─────────────

  join(profile: Profile, socketId: string, password = "") {
    const { id } = profile;
    if (this.kicked.has(id)) throw new AppError("Oda sahibi seni bu odadan çıkardı.", 403);
    const isHost = id === this.hostId;
    let player = this.players.get(id);
    if (!player && (!isHost || this.settings.hostPlays)) {
      if (!isHost && this.settings.password && password !== this.settings.password) {
        throw new AppError(password ? "Oda şifresi hatalı." : "Bu oda şifreli. Şifreyi gir.", 401);
      }
      if (this.phase === "finished" && !isHost) throw new AppError("Bu oyun sona erdi.");
      if (this.players.size >= this.settings.maxPlayers) throw new AppError("Oda dolu.");
      player = new Player(profile);
      player.reset(this.settings.lives, this.mode === "friends" ? ["fifty", "double", "shield"] : []);
      this.players.set(id, player);
      if (this.inGame) this.lateJoin(player);
    } else if (!player && !isHost) {
      throw new AppError("Odaya katılamadın.");
    }
    if (player) {
      player.disconnectedAt = null;
      if (this.phase === "lobby") Object.assign(player, { name: profile.name, avatar: profile.avatar, level: profile.level });
    }
    if (!this.conns.has(id)) this.conns.set(id, new Set());
    this.conns.get(id)!.add(socketId);
    if (isHost) this.hostAway = null;
    this.emptySince = null;
    this.changed();
  }

  private lateJoin(p: Player) {
    if (this.mode === "elimination" || this.mode === "survival") {
      p.eliminated = true; p.lives = 0; // izleyici olarak katılır
    }
    if (this.mode === "team") p.team = this.smallestTeam();
    if (this.selfPaced) p.shownAt = Date.now();
  }

  disconnect(userId: string, socketId: string) {
    const set = this.conns.get(userId);
    if (!set?.delete(socketId) || set.size) return;
    this.conns.delete(userId);
    const p = this.players.get(userId);
    if (p) p.disconnectedAt = Date.now();
    if (userId === this.hostId) {
      this.hostAway = Date.now();
      // Manuel ilerlemede oyun ev sahibi yokken takılı kalmasın
      if (!this.settings.autoAdvance && (this.phase === "reveal" || this.phase === "leaderboard")) {
        this.schedule(this.phase, 8000, () => this.advance());
      }
    }
    if (!this.conns.size) this.emptySince = Date.now();
    if (this.phase === "question") this.checkAllAnswered();
    if (this.phase === "running") this.checkAllDone();
    this.changed();
  }

  leave(userId: string) {
    if (this.phase === "lobby") this.players.delete(userId);
    for (const s of [...(this.conns.get(userId) ?? [])]) this.disconnect(userId, s);
    if (userId === this.hostId && this.phase === "lobby") this.transferHost();
    this.changed();
  }

  private transferHost() {
    const next = [...this.players.values()].find((p) => p.id !== this.hostId && this.connected(p.id));
    if (next) { this.hostId = next.id; this.hostAway = null; this.settings.hostPlays = true; }
  }

  /** Periyodik bakım: lobideki kopuk oyuncuları at, ev sahipliğini devret */
  sweep(now: number) {
    let changed = false;
    if (this.phase === "lobby") {
      for (const p of this.players.values()) {
        if (p.disconnectedAt && now - p.disconnectedAt > 60_000 && p.id !== this.hostId) { this.players.delete(p.id); changed = true; }
      }
    }
    if (this.hostAway && now - this.hostAway > 60_000) { const before = this.hostId; this.transferHost(); changed ||= before !== this.hostId; }
    if (changed) this.changed();
  }

  // ───────────── Ev sahibi işlemleri ─────────────

  private assertHost(userId: string) {
    if (userId !== this.hostId) throw new AppError("Bunu yalnızca oda sahibi yapabilir.", 403);
  }

  kick(by: string, target: string) {
    this.assertHost(by);
    if (target === this.hostId) throw new AppError("Kendini odadan çıkaramazsın.");
    this.kicked.add(target);
    this.players.delete(target);
    this.io.closed(target, "Oda sahibi seni odadan çıkardı.");
    this.conns.delete(target);
    if (this.phase === "question") this.checkAllAnswered();
    if (this.phase === "running") this.checkAllDone();
    this.changed();
  }

  setTeam(userId: string, team: number) {
    const p = this.players.get(userId);
    if (this.mode !== "team" || this.phase !== "lobby" || !p) throw new AppError("Takım şu an değiştirilemez.");
    if (team < 0 || team >= this.settings.teamCount) throw new AppError("Geçersiz takım.");
    p.team = team;
    this.changed();
  }

  private smallestTeam() {
    const sizes = Array.from({ length: this.settings.teamCount }, (_, t) => [...this.players.values()].filter((p) => p.team === t).length);
    return sizes.indexOf(Math.min(...sizes));
  }

  start(by: string) {
    this.assertHost(by);
    if (this.phase !== "lobby") throw new AppError("Oyun zaten başladı.");
    const min = MIN_PLAYERS[this.mode];
    const ready = [...this.players.values()].filter((p) => this.connected(p.id));
    if (ready.length < min) throw new AppError(`Bu mod için en az ${min} oyuncu gerekiyor.`);
    for (const p of [...this.players.values()]) if (!this.connected(p.id)) this.players.delete(p.id);

    const lives = this.mode === "survival" ? this.settings.lives : 0;
    for (const p of this.players.values()) p.reset(lives, this.mode === "friends" ? ["fifty", "double", "shield"] : []);
    if (this.mode === "team") {
      for (const p of this.players.values()) if (p.team < 0 || p.team >= this.settings.teamCount) p.team = -1;
      for (const p of this.players.values()) if (p.team < 0) p.team = this.smallestTeam();
      // Herkes aynı takımı seçtiyse dengele
      if (new Set([...this.players.values()].map((p) => p.team)).size < 2) {
        shuffle([...this.players.values()]).forEach((p, i) => (p.team = i % this.settings.teamCount));
      }
    }
    const n = this.quiz.questions.length;
    this.order = Array.from({ length: n }, (_, i) => i);
    if (this.settings.shuffleQuestions) shuffle(this.order);
    this.perms = this.order.map((qi) => {
      const perm = this.quiz.questions[qi].options.map((_, i) => i);
      return this.settings.shuffleAnswers ? shuffle(perm) : perm;
    });
    this.round = 0;
    this.startCount = this.players.size;
    this.startedAt = new Date();
    this.reveal = null; this.results = null; this.rewards = new Map();
    this.schedule("countdown", T.countdown, () => (this.selfPaced ? this.startRunning() : this.startIntro()));
  }

  next(by: string) {
    this.assertHost(by);
    if (!this.inGame || this.selfPaced) throw new AppError("Şu anda atlanacak bir adım yok.");
    this.advance();
  }

  end(by: string) {
    this.assertHost(by);
    if (this.inGame) void this.finish(true);
  }

  rematch(by: string) {
    this.assertHost(by);
    if (this.phase !== "finished") throw new AppError("Oyun henüz bitmedi.");
    for (const p of [...this.players.values()]) {
      if (!this.connected(p.id)) this.players.delete(p.id);
      else p.reset(this.settings.lives, this.mode === "friends" ? ["fifty", "double", "shield"] : []);
    }
    this.clearTimers();
    this.phase = "lobby"; this.phaseEndsAt = null; this.results = null; this.reveal = null; this.rewards = new Map();
    this.changed();
  }

  react(userId: string, reaction: Reaction) {
    const from = this.players.get(userId)?.name;
    if (!from) return;
    for (const id of this.conns.keys()) this.io.reaction(id, { from, reaction });
  }

  // ───────────── Senkron akış ─────────────

  private schedule(phase: Phase, ms: number | null, then: () => void) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.phase = phase;
    this.phaseEndsAt = ms === null ? null : Date.now() + scaled(ms);
    if (ms !== null) this.timer = setTimeout(then, scaled(ms));
    this.changed();
  }

  private clearTimers() {
    if (this.timer) clearTimeout(this.timer);
    if (this.graceTimer) clearTimeout(this.graceTimer);
    this.timer = this.graceTimer = null;
  }

  private advance() {
    switch (this.phase) {
      case "countdown": return this.selfPaced ? this.startRunning() : this.startIntro();
      case "intro": return this.startQuestion();
      case "question": return this.endQuestion();
      case "reveal":
        if (this.isOver()) return void this.finish();
        return this.pause("leaderboard", T.leaderboard);
      case "leaderboard":
        this.round++;
        return this.startIntro();
    }
  }

  private pause(phase: Phase, ms: number) {
    const manual = !this.settings.autoAdvance && this.connected(this.hostId);
    this.schedule(phase, manual ? null : ms, () => this.advance());
  }

  private startIntro() {
    this.reveal = null;
    for (const p of this.players.values()) { p.answer = null; p.delta = 0; p.activeJokers = []; p.hidden = []; }
    this.schedule("intro", T.intro, () => this.startQuestion());
  }

  private limitMs(i: number) {
    const q = this.question(i);
    return q.timeLimit * 1000 * (this.mode === "survival" ? survivalTimeFactor(i) : 1);
  }

  private startQuestion() {
    this.questionStart = Date.now();
    this.schedule("question", this.limitMs(this.round), () => this.endQuestion());
  }

  private checkAllAnswered() {
    const eligible = this.alive().filter((p) => this.connected(p.id));
    if (eligible.length && eligible.every((p) => p.answer)) this.endQuestion();
  }

  private endQuestion() {
    if (this.phase !== "question") return;
    const q = this.question(this.round);
    const perm = this.perms[this.round];
    const correctOptions = perm.flatMap((orig, i) => (q.options[orig].correct ? [i] : []));
    const limit = scaled(this.limitMs(this.round));
    const distribution = perm.map(() => 0);
    const alive = this.alive();

    for (const p of alive) {
      const a = p.answer;
      if (a) {
        distribution[a.choice]++;
        p.record(a.correct, (a.at - this.questionStart) / config.timeScale);
      }
      if (a?.correct) {
        a.points = syncedPoints(q.points, 1 - (a.at - this.questionStart) / limit, p.streak);
        if (p.activeJokers.includes("double")) a.points *= 2;
      } else {
        if (!p.activeJokers.includes("shield")) p.streak = 0;
        if (this.mode === "survival" && --p.lives <= 0) { p.eliminated = true; p.outRound = this.round + 1; }
      }
      p.delta = a?.points ?? 0;
      p.score += p.delta;
    }

    // Takım bonusu: bağlı tüm takım üyeleri doğruysa herkese +200
    if (this.mode === "team") {
      for (let t = 0; t < this.settings.teamCount; t++) {
        const members = alive.filter((p) => p.team === t && this.connected(p.id));
        if (members.length >= 2 && members.every((p) => p.answer?.correct)) {
          for (const p of members) { p.score += 200; p.delta += 200; }
        }
      }
    }

    let eliminatedNow = alive.filter((p) => p.eliminated).map((p) => p.id);
    if (this.mode === "elimination") {
      const out = pickEliminated(alive);
      for (const p of out) { p.eliminated = true; p.outRound = this.round + 1; }
      eliminatedNow = out.map((p) => p.id);
    }
    this.reveal = { correctOptions, distribution, explanation: q.explanation, eliminatedNow };
    this.pause("reveal", T.reveal);
  }

  private isOver() {
    if (this.round + 1 >= this.order.length) return true;
    if (this.mode === "elimination" || this.mode === "survival") {
      return this.alive().length <= (this.startCount > 1 ? 1 : 0);
    }
    return false;
  }

  // ───────────── Kendi hızında akış ─────────────

  private startRunning() {
    const now = Date.now();
    for (const p of this.players.values()) p.shownAt = now;
    this.schedule("running", this.mode === "race" ? this.settings.raceSeconds * 1000 : null, () => void this.finish());
  }

  answer(userId: string, index: number, choice: number): Feedback | null {
    const p = this.players.get(userId);
    if (!p) throw new AppError("Bu oyunda oyuncu değilsin.", 403);
    const now = Date.now();

    if (this.selfPaced) {
      if (this.phase !== "running" || p.done || index !== p.pos) throw new AppError("Bu soru artık geçerli değil.");
      if (p.feedback && this.mode === "free") throw new AppError("Bu soruyu zaten cevapladın.");
      if (now < p.frozenUntil) throw new AppError("Biraz bekle, henüz cevaplayamazsın.");
      const q = this.question(p.pos);
      const perm = this.perms[p.pos];
      if (choice >= perm.length) throw new AppError("Geçersiz seçenek.");
      const correct = q.options[perm[choice]].correct;
      p.record(correct, (now - p.shownAt) / config.timeScale);
      let points = 0;
      if (correct) points = this.mode === "race" ? racePoints(q.points, p.streak) : q.points;
      else p.streak = 0;
      p.score += points;
      p.delta = points;
      const feedback: Feedback = {
        index: p.pos, correct, answered: true, choice, points, explanation: q.explanation,
        correctOptions: perm.flatMap((o, i) => (q.options[o].correct ? [i] : [])),
      };
      p.feedback = feedback;
      if (this.mode === "race") {
        if (!correct) p.frozenUntil = now + scaled(T.freeze);
        this.step(p);
      }
      this.changed();
      return feedback;
    }

    if (this.phase !== "question" || index !== this.round) throw new AppError("Süre doldu.");
    if (p.eliminated) throw new AppError("Elendin; izlemeye devam edebilirsin.");
    if (p.answer) throw new AppError("Bu soruyu zaten cevapladın.");
    const perm = this.perms[this.round];
    if (choice >= perm.length || p.hidden.includes(choice)) throw new AppError("Geçersiz seçenek.");
    p.answer = { choice, at: now, correct: this.question(this.round).options[perm[choice]].correct, points: 0 };
    this.checkAllAnswered();
    this.changed();
    return null;
  }

  /** Serbest modda bir sonraki soruya geç */
  nextOwn(userId: string) {
    const p = this.players.get(userId);
    if (!p || this.mode !== "free" || this.phase !== "running" || !p.feedback) throw new AppError("Önce soruyu cevapla.");
    this.step(p);
    this.changed();
  }

  private step(p: Player) {
    p.pos++;
    p.shownAt = Math.max(Date.now(), p.frozenUntil);
    if (this.mode === "free") p.feedback = null;
    if (p.pos >= this.order.length) {
      p.done = true;
      // Erken bitirme bonusu: kalan saniye × 10 × doğruluk oranı (rastgele tıklamayı ödüllendirmez)
      if (this.mode === "race" && this.phaseEndsAt) {
        const left = Math.max(0, (this.phaseEndsAt - Date.now()) / 1000 / config.timeScale);
        p.score += Math.round(left * 10 * (p.correct / this.order.length));
      }
      this.checkAllDone();
    }
  }

  private checkAllDone() {
    if (this.phase !== "running") return;
    const all = [...this.players.values()];
    if (all.length && all.every((p) => p.done)) return void this.finish();
    const online = all.filter((p) => this.connected(p.id));
    if (online.length && online.every((p) => p.done) && !this.graceTimer) {
      // Kopan oyunculara geri dönmeleri için süre tanı
      this.graceTimer = setTimeout(() => {
        this.graceTimer = null;
        if ([...this.players.values()].filter((p) => this.connected(p.id)).every((p) => p.done)) void this.finish();
      }, scaled(30_000));
    }
  }

  joker(userId: string, type: Joker) {
    const p = this.players.get(userId);
    if (!p || this.mode !== "friends" || this.phase !== "question" || p.answer) throw new AppError("Joker şu an kullanılamaz.");
    if (!p.jokers.includes(type)) throw new AppError("Bu jokeri zaten kullandın.");
    if (type === "fifty") {
      const q = this.question(this.round);
      const wrong = this.perms[this.round].flatMap((o, i) => (q.options[o].correct ? [] : [i]));
      if (this.perms[this.round].length < 3) throw new AppError("Bu soruda 50:50 kullanılamaz.");
      p.hidden = shuffle(wrong).slice(0, Math.min(wrong.length, Math.floor(this.perms[this.round].length / 2)));
    }
    p.jokers = p.jokers.filter((j) => j !== type);
    p.activeJokers.push(type);
    this.changed();
  }

  // ───────────── Bitiş ─────────────

  private teams(): TeamView[] {
    if (this.mode !== "team") return [];
    return TEAMS.slice(0, this.settings.teamCount).map((t, id) => {
      const members = [...this.players.values()].filter((p) => p.team === id);
      // Kalabalık takım avantajı olmasın diye ortalama puan
      const score = members.length ? Math.round(members.reduce((s, p) => s + p.score, 0) / members.length) : 0;
      return { id, ...t, score, size: members.length };
    });
  }

  private async finish(endedByHost = false) {
    if (!this.inGame) return;
    this.clearTimers();
    this.phase = "finished";
    this.phaseEndsAt = null;
    const all = [...this.players.values()];
    const { list, ranks } = ranked(this.mode, all);
    const teams = this.teams();
    const best = Math.max(0, ...teams.filter((t) => t.size).map((t) => t.score));
    const rows: ResultRow[] = list.map((p) => ({
      id: p.id, name: p.name, avatar: p.avatar, score: p.score, rank: ranks.get(p.id)!, team: p.team,
      correct: p.correct, answered: p.answered, bestStreak: p.bestStreak, eliminated: p.eliminated,
      avgMs: p.times.length ? Math.round(p.times.reduce((a, b) => a + b, 0) / p.times.length) : 0,
    }));
    this.results = { ranking: rows, teams, totalQuestions: this.order.length };
    this.changed();

    if (!all.some((p) => p.answered)) return;
    const results = this.results;
    // Yarıda kesilen oyun (soruların yarısından azı oynandıysa) galibiyet saymaz: XP kasmayı önler
    const played = this.selfPaced ? Math.max(0, ...all.map((p) => p.answered)) : this.round + (this.reveal ? 1 : 0);
    const counts = !endedByHost || played * 2 >= this.order.length;
    try {
      const rewards = await saveGame({
        quizId: this.quiz.id, quizTitle: this.quiz.title, quizOwnerId: this.quiz.ownerId,
        mode: this.mode, totalQuestions: this.order.length, startedAt: this.startedAt,
        players: rows.map((r) => ({
          ...r,
          fastestMs: (() => { const p = this.players.get(r.id)!; return p.correct ? Math.min(...p.times) : Infinity; })(),
          counts,
          won: counts && r.answered > 0 && (this.mode === "team" ? teams[r.team]?.score === best && best > 0 : r.rank === 1 && r.score > 0),
        })),
      });
      if (this.results === results) { this.rewards = rewards; this.changed(); }
    } catch (e) {
      console.error("Oyun sonucu kaydedilemedi:", e);
    }
  }

  destroy(reason = "Oda kapatıldı.") {
    this.clearTimers();
    for (const id of this.conns.keys()) this.io.closed(id, reason);
    this.conns.clear();
  }

  // ───────────── Anlık görüntü ─────────────

  /** Aynı anda gelen değişiklikler tek yayında birleştirilir */
  private changed() {
    if (this.dirty) return;
    this.dirty = true;
    setImmediate(() => {
      this.dirty = false;
      for (const id of this.conns.keys()) this.io.state(id, this.snapshot(id));
    });
  }

  snapshot(userId: string): Snapshot {
    const me = this.players.get(userId);
    const { list, ranks } = ranked(this.mode, [...this.players.values()]);
    const synced = !this.selfPaced;
    const { password, ...settings } = this.settings;

    let question: Snapshot["question"] = null;
    const i = synced ? this.round : me?.pos ?? 0;
    const showing = synced ? ["intro", "question", "reveal"].includes(this.phase) : this.phase === "running" && !!me && !me.done;
    if (showing) {
      const q = this.question(i);
      const video = this.phase === "intro" ? null : q.videoUrl;
      question = {
        index: i, total: this.order.length, text: q.text,
        options: this.phase === "intro" ? [] : this.perms[i].map((o) => q.options[o].text),
        imageUrl: q.imageId ? `/api/media/${q.imageId}` : null, videoUrl: video,
        timeLimit: synced ? Math.round(this.limitMs(i) / 1000) : q.timeLimit, points: q.points,
        startsAt: synced ? this.questionStart : me!.shownAt,
        endsAt: this.phase === "question" || this.phase === "running" ? this.phaseEndsAt : null,
      };
    }
    const eligible = this.alive().filter((p) => this.connected(p.id));
    const revealed = this.phase !== "question";

    return {
      code: this.code, mode: this.mode, phase: this.phase, serverNow: Date.now(), phaseEndsAt: this.phaseEndsAt,
      quiz: { id: this.quiz.id, title: this.quiz.title, total: this.quiz.questions.length },
      hostId: this.hostId, youId: userId, isHost: userId === this.hostId, isPlaying: !!me,
      settings: { ...settings, hasPassword: !!password },
      players: list.map((p) => ({
        id: p.id, name: p.name, avatar: p.avatar, level: p.level, score: p.score, delta: revealed ? p.delta : 0,
        rank: ranks.get(p.id)!, streak: p.streak, correct: p.correct, connected: this.connected(p.id),
        isHost: p.id === this.hostId, team: p.team, lives: p.lives, eliminated: p.eliminated,
        answered: !!p.answer, progress: p.pos, done: p.done,
      })),
      teams: this.teams(),
      question,
      answeredCount: eligible.filter((p) => p.answer).length, eligibleCount: eligible.length,
      you: me ? {
        answered: !!me.answer, choice: me.answer?.choice ?? null,
        jokers: me.jokers, activeJokers: me.activeJokers, hidden: me.hidden,
        frozenUntil: me.frozenUntil, lives: me.lives, eliminated: me.eliminated, done: me.done,
        feedback: this.selfPaced ? me.feedback : this.phase === "reveal" && this.reveal ? {
          index: this.round, answered: !!me.answer, choice: me.answer?.choice ?? null,
          correct: !!me.answer?.correct, points: me.delta, correctOptions: this.reveal.correctOptions,
          explanation: this.reveal.explanation,
        } : null,
      } : null,
      reveal: this.phase === "reveal" ? this.reveal : null,
      results: this.phase === "finished" && this.results ? { ...this.results, you: this.rewards.get(userId) ?? null } : null,
    };
  }
}
