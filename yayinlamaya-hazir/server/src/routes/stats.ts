import { Router } from "express";
import { z } from "zod";
import { q } from "../db/pool.ts";
import { requireUser } from "../auth/session.ts";
import { levelFromXp } from "../../../shared/types.ts";

export const statsRouter = Router();

statsRouter.get("/me", async (req, res) => {
  const me = requireUser(req);
  const [totals] = await q(`
    SELECT count(*)::int AS games, count(*) FILTER (WHERE won)::int AS wins,
           COALESCE(sum(correct),0)::int AS correct, COALESCE(sum(answered),0)::int AS answered,
           COALESCE(max(best_streak),0)::int AS "bestStreak", COALESCE(max(score),0)::int AS "bestScore",
           COALESCE(round(sum(avg_ms*answered)::numeric / NULLIF(sum(answered),0)),0)::int AS "avgMs",
           count(*) FILTER (WHERE g.player_count>1)::int AS "multiGames"
      FROM game_players p JOIN games g ON g.id=p.game_id WHERE p.user_id=$1`, [me.id]);
  const modes = await q(`SELECT g.mode, count(*)::int AS games, count(*) FILTER (WHERE p.won)::int AS wins
      FROM game_players p JOIN games g ON g.id=p.game_id WHERE p.user_id=$1 GROUP BY g.mode ORDER BY games DESC`, [me.id]);
  const history = await q(`SELECT g.id, g.quiz_title AS "quizTitle", g.mode, g.player_count AS "playerCount", g.finished_at AS "finishedAt",
      p.score, p.rank, p.correct, p.answered, p.won, p.xp_gained AS xp
      FROM game_players p JOIN games g ON g.id=p.game_id WHERE p.user_id=$1 ORDER BY g.finished_at DESC LIMIT 50`, [me.id]);
  const achievements = await q(`SELECT key, unlocked_at AS "unlockedAt" FROM achievements WHERE user_id=$1`, [me.id]);
  res.json({ totals, modes, history, achievements });
});

statsRouter.get("/leaderboard", async (req, res) => {
  const { period } = z.object({ period: z.enum(["all", "week"]).default("all") }).parse(req.query);
  const rows = period === "all"
    ? await q(`SELECT u.id, u.display_name AS name, u.avatar, u.xp,
        (SELECT count(*)::int FROM game_players WHERE user_id=u.id AND won) AS wins
        FROM users u WHERE NOT u.is_guest AND u.xp>0 ORDER BY u.xp DESC, u.created_at LIMIT 50`)
    : await q(`SELECT u.id, u.display_name AS name, u.avatar, sum(p.xp_gained)::int AS xp, count(*) FILTER (WHERE p.won)::int AS wins, u.xp AS total
        FROM game_players p JOIN games g ON g.id=p.game_id JOIN users u ON u.id=p.user_id
        WHERE NOT u.is_guest AND g.finished_at > now() - interval '7 days'
        GROUP BY u.id HAVING sum(p.xp_gained)>0 ORDER BY xp DESC LIMIT 50`);
  res.json({ rows: rows.map((r: any) => ({ id: r.id, name: r.name, avatar: r.avatar, xp: r.xp, wins: r.wins, level: levelFromXp(r.total ?? r.xp) })) });
});
