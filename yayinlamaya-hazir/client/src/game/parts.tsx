import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, animate, motion } from "framer-motion";
import type { PlayerView, TeamView } from "../../../shared/types.ts";
import { Avatar } from "../components/Avatar.tsx";
import { Icon } from "../components/icons.tsx";
import { sfx } from "../lib/prefs.ts";

export function useNow(now: () => number, ms = 100) {
  const [t, setT] = useState(now());
  useEffect(() => { const i = setInterval(() => setT(now()), ms); return () => clearInterval(i); }, [now, ms]);
  return t;
}

export function TimerRing({ endsAt, total, now, size = 76 }: { endsAt: number; total: number; now: () => number; size?: number }) {
  const t = useNow(now);
  const left = Math.max(0, (endsAt - t) / 1000);
  const secs = Math.ceil(left);
  useEffect(() => { if (secs > 0 && secs <= 5) sfx("tick"); }, [secs]);
  const color = left <= 5 ? "#fb7185" : left <= total / 2 ? "#fbbf24" : "#22d3ee";
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} role="timer" aria-label={`${secs} saniye kaldı`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <circle cx="50" cy="50" r="44" fill="rgba(0,0,0,.35)" stroke="rgba(255,255,255,.12)" strokeWidth="8" />
        <circle cx="50" cy="50" r="44" fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - Math.min(1, left / total)} style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
      </svg>
      <motion.span key={secs} initial={{ scale: secs <= 5 ? 1.45 : 1.1 }} animate={{ scale: 1 }} className="relative font-display font-extrabold" style={{ fontSize: size * 0.34 }}>{secs}</motion.span>
    </div>
  );
}

export function CountUp({ from = 0, to }: { from?: number; to: number }) {
  const [v, setV] = useState(from);
  useEffect(() => { const c = animate(from, to, { duration: 0.9, onUpdate: (x) => setV(Math.round(x)) }); return () => c.stop(); }, [from, to]);
  return <>{v.toLocaleString("tr-TR")}</>;
}

export function Confetti({ n = 90 }: { n?: number }) {
  const bits = useMemo(() => Array.from({ length: n }, (_, i) => ({
    x: Math.random() * 100, delay: Math.random() * 1.5, dur: 2.8 + Math.random() * 2.5, rot: Math.random() * 720 - 360,
    color: ["#8b5cf6", "#22d3ee", "#f472b6", "#a3e635", "#fbbf24"][i % 5], w: 6 + Math.random() * 7,
  })), [n]);
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="true">
      {bits.map((b, i) => (
        <motion.span key={i} className="absolute top-0 rounded-sm" style={{ left: `${b.x}%`, width: b.w, height: b.w * 1.6, background: b.color }}
          initial={{ y: -30, rotate: 0, opacity: 1 }} animate={{ y: "105vh", rotate: b.rot, opacity: [1, 1, 0.4] }} transition={{ duration: b.dur, delay: b.delay, ease: "easeIn" }} />
      ))}
    </div>
  );
}

export const Lives = ({ n, max }: { n: number; max: number }) => (
  <span className="inline-flex gap-0.5" aria-label={`${n} can`}>
    {Array.from({ length: max }, (_, i) => <Icon key={i} name="heart" size={16} className={i < n ? "text-rose-400" : "text-white/20"} fill={i < n ? "currentColor" : "none"} />)}
  </span>
);

export function TeamBars({ teams, mine }: { teams: TeamView[]; mine?: number }) {
  const max = Math.max(1, ...teams.map((t) => t.score));
  return (
    <div className="w-full space-y-2">
      {teams.map((t) => (
        <div key={t.id} className="flex items-center gap-3">
          <span className="w-32 shrink-0 truncate text-right text-sm font-bold sm:w-40" style={{ color: t.color }}>{t.name}{mine === t.id && " •"}</span>
          <div className="h-7 flex-1 overflow-hidden rounded-full bg-white/10">
            <motion.div className="h-full rounded-full" style={{ background: t.color, boxShadow: `0 0 18px ${t.color}` }} initial={{ width: 0 }} animate={{ width: `${Math.max(2, (t.score / max) * 100)}%` }} transition={{ type: "spring", bounce: 0.25 }} />
          </div>
          <span className="w-16 font-display font-extrabold">{t.score}</span>
        </div>
      ))}
    </div>
  );
}

export function Standings({ players, youId, mode, total, maxLives, limit = 8, showDelta = true }: {
  players: PlayerView[]; youId: string; mode: string; total: number; maxLives: number; limit?: number; showDelta?: boolean;
}) {
  const list = players.slice(0, limit);
  const me = players.find((p) => p.id === youId);
  if (me && !list.includes(me)) list.push(me);
  return (
    <ol className="w-full space-y-2">
      <AnimatePresence>
        {list.map((p) => (
          <motion.li layout key={p.id} initial={{ opacity: 0, x: -30 }} animate={{ opacity: p.eliminated ? 0.45 : 1, x: 0 }} transition={{ type: "spring", bounce: 0.2 }}
            className={`glass flex items-center gap-3 rounded-2xl p-2.5 pr-4 ${p.id === youId ? "!border-cyan-300 ring-2 ring-cyan-400/30" : ""}`}>
            <span className={`grid size-9 shrink-0 place-items-center rounded-xl font-display text-sm font-extrabold ${p.rank === 1 ? "bg-amber-400 text-ink" : "bg-white/10"}`}>{p.rank}</span>
            <Avatar avatar={p.avatar} size={38} className={p.connected ? "" : "grayscale"} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">{p.name}{!p.connected && <span className="ml-2 text-xs text-amber-300">bağlantı koptu</span>}{p.eliminated && <span className="ml-2 text-xs text-rose-300">elendi</span>}</span>
              {mode === "survival" && <Lives n={p.lives} max={maxLives} />}
              {(mode === "race" || mode === "free") && (
                <span className="mt-1 flex items-center gap-2"><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all" style={{ width: `${(p.progress / total) * 100}%` }} /></span><span className="text-xs text-muted">{p.done ? "bitirdi" : `${p.progress}/${total}`}</span></span>
              )}
            </span>
            {p.streak >= 2 && <span className="flex items-center gap-0.5 text-sm font-bold text-orange-300"><Icon name="flame" size={16} />{p.streak}</span>}
            {showDelta && p.delta > 0 && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-sm font-bold text-lime-glow">+{p.delta}</motion.span>}
            <span className="min-w-14 text-right font-display font-extrabold"><CountUp from={Math.max(0, p.score - p.delta)} to={p.score} /></span>
          </motion.li>
        ))}
      </AnimatePresence>
    </ol>
  );
}
