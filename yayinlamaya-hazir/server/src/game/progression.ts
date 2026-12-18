import { q, tx } from "../db/pool.ts";
import { levelFromXp, type GameMode, type ResultRow } from "../../../shared/types.ts";

export async function grant(userId: string, keys: string[]) {
  if (!keys.length) return [];
  const rows = await q<{ key: string }>(
    "INSERT INTO achievements(user_id,key) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING RETURNING key", [userId, keys]);
  return rows.map((r) => r.key);
}

export interface FinishedPlayer extends ResultRow { fastestMs: number; won: boolean; counts: boolean }
export interface FinishedGame {
  quizId: string; quizTitle: string; quizOwnerId: string; mode: GameMode;
  totalQuestions: number; startedAt: Date; players: FinishedPlayer[];
}
export type Reward = { xp: number; levelBefore: number; levelAfter: number; achievements: string[] };

export function xpFor(p: FinishedPlayer, g: Pick<FinishedGame, "players" | "mode" | "quizOwnerId">) {
  if (!p.answered) return 0;
  let xp = 20 + p.correct * 10;
  if (p.counts && g.players.length > 1) xp += p.won ? 100 : p.rank <= 3 ? 40 : 0;
  if (g.mode === "free") xp *= 0.5;
  if (p.id === g.quizOwnerId) xp *= 0.25; // kendi sorularının cevabını bilir
  return Math.round(xp);
}

/** Biten oyunu kalıcı hale getirir; XP ve başarımları verir */
export async function saveGame(g: FinishedGame): Promise<Map<string, Reward>> {
  const rewards = new Map<string, Reward>();
  await tx(async (c) => {
    const gameId = (await c.query("INSERT INTO games(quiz_id,quiz_title,mode,player_count,total_questions,started_at) VALUES ((SELECT id FROM quizzes WHERE id=$1),$2,$3,$4,$5,$6) RETURNING id",
      [g.quizId, g.quizTitle, g.mode, g.players.length, g.totalQuestions, g.startedAt])).rows[0].id;
    await c.query("UPDATE quizzes SET plays=plays+1 WHERE id=$1", [g.quizId]);
    for (const p of g.players) {
      const xp = xpFor(p, g);
      const r = await c.query("UPDATE users SET xp=xp+$2 WHERE id=$1 RETURNING xp", [p.id, xp]);
      if (!r.rowCount) continue;
      await c.query("INSERT INTO game_players(game_id,user_id,name,score,rank,correct,answered,best_streak,avg_ms,won,xp_gained) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
        [gameId, p.id, p.name, p.score, p.rank, p.correct, p.answered, p.bestStreak, p.avgMs, p.won, xp]);
      rewards.set(p.id, { xp, levelBefore: levelFromXp(r.rows[0].xp - xp), levelAfter: levelFromXp(r.rows[0].xp), achievements: [] });
    }
  });
  for (const p of g.players) {
    const reward = rewards.get(p.id);
    if (!reward || !p.answered) continue;
    const [s] = await q<{ games: number; wins: number }>("SELECT count(*)::int AS games, count(*) FILTER (WHERE won)::int AS wins FROM game_players WHERE user_id=$1", [p.id]);
    const multi = g.players.length > 1;
    const keys = [
      "first_game",
      s.wins >= 1 && "first_win",
      s.wins >= 10 && "wins_10",
      g.totalQuestions >= 5 && p.correct >= g.totalQuestions && p.id !== g.quizOwnerId && "perfect",
      p.bestStreak >= 5 && "streak_5",
      p.bestStreak >= 10 && "streak_10",
      p.fastestMs < 2000 && "speedster",
      s.games >= 10 && "games_10",
      s.games >= 50 && "games_50",
      multi && p.won && g.mode === "survival" && "survivor",
      multi && p.won && g.mode === "elimination" && "last_standing",
      multi && p.won && g.mode === "team" && "team_player",
      g.players.length >= 5 && "full_house",
      reward.levelAfter >= 5 && "level_5",
      reward.levelAfter >= 10 && "level_10",
    ].filter(Boolean) as string[];
    reward.achievements = await grant(p.id, keys);
  }
  return rewards;
}
