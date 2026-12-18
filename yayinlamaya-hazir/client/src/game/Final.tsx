import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ACHIEVEMENTS, type ResultRow } from "../../../shared/types.ts";
import { Avatar } from "../components/Avatar.tsx";
import { Icon } from "../components/icons.tsx";
import { Button } from "../components/ui.tsx";
import { sfx } from "../lib/prefs.ts";
import { useAuth } from "../lib/context.tsx";
import { Confetti, CountUp, TeamBars } from "./parts.tsx";
import type { RoomApi } from "./useRoom.ts";

const PODIUM = [
  { place: 1, h: "h-40", delay: 1.1, color: "from-amber-300 to-amber-600", order: "order-2" },
  { place: 2, h: "h-28", delay: 0.7, color: "from-slate-200 to-slate-500", order: "order-1" },
  { place: 3, h: "h-20", delay: 0.3, color: "from-orange-400 to-orange-800", order: "order-3" },
];

export function Final({ room }: { room: RoomApi }) {
  const { snap, send } = room;
  const navigate = useNavigate();
  const { me, refresh } = useAuth();
  const res = snap.results!;
  const mine = res.ranking.find((r) => r.id === snap.youId);
  const winningTeam = res.teams.filter((t) => t.size).sort((a, b) => b.score - a.score)[0];
  const solo = res.ranking.length === 1;
  useEffect(() => { sfx("win"); }, []);
  useEffect(() => { if (res.you) void refresh(); }, [!!res.you]);

  const headline = winningTeam ? `${winningTeam.name} kazandı!` : solo ? "Tur tamamlandı!" : res.ranking[0] ? `${res.ranking[0].name} şampiyon!` : "Oyun bitti";

  return (
    <div className="mx-auto w-full max-w-3xl space-y-7">
      <Confetti />
      <motion.h1 initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", bounce: 0.5 }} className="text-center text-4xl font-extrabold sm:text-5xl"><span className="text-gradient">{headline}</span></motion.h1>
      {res.teams.length > 0 && <div className="glass rounded-3xl p-5"><TeamBars teams={res.teams} mine={mine?.team} /></div>}

      <div className="flex items-end justify-center gap-2 sm:gap-4">
        {PODIUM.map((p) => {
          const row: ResultRow | undefined = res.ranking[p.place - 1];
          if (!row) return null;
          return (
            <div key={p.place} className={`flex w-1/3 max-w-44 flex-col items-center ${p.order}`}>
              <motion.div initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: p.delay + 0.2, type: "spring" }} className="flex w-full flex-col items-center">
                {p.place === 1 && <span className="text-amber-300"><Icon name="trophy" size={36} /></span>}
                <Avatar avatar={row.avatar} size={p.place === 1 ? 92 : 68} />
                <span className="w-full truncate text-center font-bold">{row.name}</span>
                <span className="text-sm text-muted"><CountUp to={row.score} /> puan</span>
              </motion.div>
              <motion.div initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: p.delay, duration: 0.5 }} className={`mt-2 grid w-full origin-bottom place-items-center rounded-t-3xl bg-gradient-to-b font-display text-4xl font-extrabold text-ink ${p.h} ${p.color}`}>{p.place}</motion.div>
            </div>
          );
        })}
      </div>

      {mine && (
        <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.4 }} className="glass rounded-3xl p-5">
          <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            {[["Sıran", `${mine.rank}.`], ["Doğru", `${mine.correct}/${res.totalQuestions}`], ["En iyi seri", mine.bestStreak], ["Ort. süre", mine.answered ? `${(mine.avgMs / 1000).toFixed(1)} sn` : "—"]].map(([l, v]) => (
              <div key={l} className="rounded-2xl bg-white/5 p-3"><p className="font-display text-2xl font-extrabold">{v}</p><p className="text-xs text-muted">{l}</p></div>
            ))}
          </div>
          {res.you && (
            <div className="mt-4 text-center">
              <p className="font-display text-2xl font-extrabold text-lime-glow">+<CountUp to={res.you.xp} /> XP</p>
              {res.you.levelAfter > res.you.levelBefore && <p className="font-bold text-amber-300">Seviye atladın! Artık seviye {res.you.levelAfter}</p>}
              {res.you.achievements.length > 0 && (
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {res.you.achievements.map((k) => <span key={k} className="flex items-center gap-2 rounded-full bg-amber-400/20 px-4 py-2 text-sm font-bold text-amber-200"><Icon name="medal" size={17} />{ACHIEVEMENTS[k]?.title}</span>)}
                </div>
              )}
              {me?.isGuest && <Button variant="ghost" size="sm" className="mt-3" onClick={() => navigate("/auth?next=/stats")}>İlerlemeni kaydetmek için hesap aç</Button>}
            </div>
          )}
        </motion.section>
      )}

      {res.ranking.length > 3 && (
        <ol className="space-y-2">
          {res.ranking.slice(3).map((r) => (
            <li key={r.id} className="glass flex items-center gap-3 rounded-2xl p-2.5 pr-4"><span className="w-8 text-center font-bold">{r.rank}</span><Avatar avatar={r.avatar} size={34} /><span className="flex-1 truncate font-bold">{r.name}</span><span className="font-display font-extrabold">{r.score}</span></li>
          ))}
        </ol>
      )}

      <div className="flex flex-wrap justify-center gap-3">
        {snap.isHost ? <Button size="lg" icon="play" onClick={() => send("room:rematch")}>Tekrar oyna</Button> : <p className="w-full text-center text-sm text-muted">Oda sahibi “Tekrar oyna” derse aynı odada devam edersin.</p>}
        <Button size="lg" variant="ghost" icon="home" onClick={() => navigate("/")}>Ana menü</Button>
      </div>
    </div>
  );
}
