import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Feedback, Joker } from "../../../shared/types.ts";
import { ANSWERS, AnswerShape, Icon } from "../components/icons.tsx";
import { Media } from "../components/Media.tsx";
import { Button } from "../components/ui.tsx";
import { sfx } from "../lib/prefs.ts";
import { CountUp, Lives, Standings, TeamBars, TimerRing, useNow } from "./parts.tsx";
import type { RoomApi } from "./useRoom.ts";

const JOKERS: Record<Joker, { label: string; hint: string }> = {
  fifty: { label: "50:50", hint: "Yanlışların yarısını siler" },
  double: { label: "×2 Puan", hint: "Doğruysa puanın ikiye katlanır" },
  shield: { label: "Kalkan", hint: "Yanlış olsa da serin bozulmaz" },
};

function FeedbackBanner({ fb, streak }: { fb: Feedback; streak: number }) {
  return (
    <motion.div initial={{ scale: 0.6, opacity: 0, y: 20 }} animate={fb.correct ? { scale: 1, opacity: 1, y: 0 } : { scale: 1, opacity: 1, y: 0, x: [0, -14, 14, -9, 9, 0] }}
      role="status" className={`w-full rounded-3xl p-4 text-center ${fb.correct ? "bg-emerald-500/90 shadow-[0_0_50px_-8px_#10b981]" : "bg-rose-600/90 shadow-[0_0_50px_-8px_#e11d48]"}`}>
      <p className="flex items-center justify-center gap-2 font-display text-2xl font-extrabold"><Icon name={fb.correct ? "check" : "x"} size={30} />{fb.correct ? "Doğru!" : fb.answered ? "Yanlış" : "Süre doldu"}</p>
      {fb.correct && <p className="mt-1 font-display text-lg font-bold">+<CountUp to={fb.points} /> puan{streak >= 2 && ` · ${streak} seri 🔥`}</p>}
      {fb.explanation && <p className="mt-1 text-sm text-white/90">{fb.explanation}</p>}
    </motion.div>
  );
}

/** Soru ekranı: senkron modlar ve kendi hızında modlar için ortak */
export function Stage({ room }: { room: RoomApi }) {
  const { snap, send, now } = room;
  const q = snap.question!;
  const you = snap.you;
  const me = snap.players.find((p) => p.id === snap.youId);
  const selfPaced = snap.phase === "running";
  const [picked, setPicked] = useState<number | null>(null);
  const [flash, setFlash] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);
  const t = useNow(now, 100);
  const banner = useRef<HTMLDivElement>(null);

  useEffect(() => { setPicked(null); }, [q.index]);
  useEffect(() => { if (!flash) return; const i = setTimeout(() => setFlash(null), 1100); return () => clearTimeout(i); }, [flash]);

  // Serbest modda geri bildirim sunucuda tutulur; senkron modlarda açılış anında gelir
  const fb = snap.mode === "race" ? null : you?.feedback?.index === q.index ? you.feedback : null;
  const revealed = !!snap.reveal || (snap.mode === "free" && !!fb);
  const correct = snap.reveal?.correctOptions ?? fb?.correctOptions ?? [];
  const choice = fb?.choice ?? you?.choice ?? picked;
  useEffect(() => { if (fb && snap.mode !== "race") sfx(fb.correct ? "correct" : "wrong"); }, [fb?.index, revealed]);

  // Küçük ekranlarda sonuç bildirimi görünür alana kaydırılır
  useEffect(() => { if (revealed) banner.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [revealed, q.index]);

  const frozen = !!you && you.frozenUntil > t;
  const canAnswer = !!you && !you.eliminated && !revealed && !frozen && !you.answered && picked === null && (snap.phase === "question" || selfPaced) && !busy;

  async function answer(i: number) {
    if (!canAnswer || you!.hidden.includes(i)) return;
    sfx("tap"); setPicked(i); setBusy(true);
    const r = await send<{ feedback: Feedback | null }>("game:answer", { index: q.index, choice: i });
    setBusy(false);
    if (!r) return setPicked(null);
    if (snap.mode === "race" && r.feedback) { setPicked(null); setFlash(r.feedback); sfx(r.feedback.correct ? "correct" : "wrong"); }
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => { const n = Number(e.key); if (n >= 1 && n <= q.options.length) void answer(n - 1); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const total = snap.reveal?.distribution.reduce((a, b) => a + b, 0) || 1;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-24 text-sm font-bold">
          {snap.mode === "survival" && you && <Lives n={you.lives} max={snap.settings.lives} />}
          {me && <p className="font-display text-xl font-extrabold">{me.score.toLocaleString("tr-TR")} <span className="text-xs text-muted">puan</span></p>}
          {me && me.streak >= 2 && <p className="flex items-center gap-1 text-orange-300"><Icon name="flame" size={16} />{me.streak} seri</p>}
        </div>
        {snap.mode === "race" && snap.phaseEndsAt ? <TimerRing endsAt={snap.phaseEndsAt} total={snap.settings.raceSeconds} now={now} />
          : snap.phase === "question" && q.endsAt ? <TimerRing endsAt={q.endsAt} total={q.timeLimit} now={now} />
          : <span className="grid size-[76px] place-items-center rounded-full bg-white/10 text-cyan-glow"><Icon name={snap.mode === "free" ? "leaf" : "clock"} size={30} /></span>}
        <div className="min-w-24 text-right text-sm font-bold">
          <p>Soru {q.index + 1}/{q.total}</p>
          {!selfPaced && <p className="text-muted" data-testid="answered">{snap.answeredCount}/{snap.eligibleCount} cevap</p>}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={q.index} initial={{ opacity: 0, x: 60, scale: 0.97 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: -60 }} transition={{ duration: 0.25 }} className="flex flex-1 flex-col gap-4">
          <div className="glass flex min-h-32 flex-1 flex-col items-center justify-center gap-4 rounded-3xl p-5 text-center sm:p-8">
            <h1 className="font-display text-2xl font-extrabold sm:text-4xl">{q.text}</h1>
            <Media imageUrl={q.imageUrl} videoUrl={q.videoUrl} />
          </div>

          {snap.phase === "intro" ? (
            <div className="py-6 text-center">
              <p className="text-sm font-bold text-muted">Seçenekler geliyor… · {q.points} puan · {q.timeLimit} sn</p>
              <motion.div className="mx-auto mt-3 h-2 max-w-md rounded-full bg-gradient-to-r from-violet-500 to-cyan-400" initial={{ width: 0 }} animate={{ width: "100%" }} transition={{ duration: 2.3, ease: "linear" }} />
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {q.options.map((text, i) => {
                const hidden = you?.hidden.includes(i);
                const good = revealed && correct.includes(i);
                const mine = choice === i;
                const dim = hidden || (revealed && !good) || (!revealed && choice !== null && choice !== undefined && !mine);
                return (
                  <motion.button key={i} type="button" disabled={!canAnswer || hidden} onClick={() => answer(i)}
                    initial={{ opacity: 0, y: 20 }} animate={{ opacity: hidden ? 0.12 : dim ? 0.38 : 1, y: 0, scale: good ? 1.02 : 1 }} transition={{ delay: revealed ? 0 : i * 0.06 }}
                    whileHover={canAnswer ? { scale: 1.015 } : undefined} whileTap={canAnswer ? { scale: 0.96 } : undefined}
                    className={`relative flex min-h-16 items-center gap-4 overflow-hidden rounded-2xl bg-gradient-to-br px-5 py-4 text-left text-base font-extrabold shadow-xl !cursor-default enabled:!cursor-pointer sm:min-h-24 sm:text-xl ${ANSWERS[i].bg} ${mine || good ? "ring-4 ring-white" : ""}`}>
                    {snap.reveal && <motion.span className="absolute inset-y-0 left-0 bg-black/25" initial={{ width: 0 }} animate={{ width: `${(snap.reveal.distribution[i] / total) * 100}%` }} />}
                    <span className="relative"><AnswerShape i={i} size={30} /></span>
                    <span className="relative flex-1 break-words drop-shadow">{hidden ? "" : text}</span>
                    {good && <Icon name="check" size={30} className="relative" />}
                    {snap.reveal && <span className="relative rounded-lg bg-black/30 px-2 text-sm">{snap.reveal.distribution[i]}</span>}
                  </motion.button>
                );
              })}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <div ref={banner} className="min-h-14 scroll-mb-4">
        {snap.mode === "friends" && you && snap.phase === "question" && !you.answered && (
          <div className="flex flex-wrap justify-center gap-2">
            {(Object.keys(JOKERS) as Joker[]).map((j) => (
              <Button key={j} size="sm" variant={you.activeJokers.includes(j) ? "cyan" : "ghost"} icon={j === "shield" ? "shield" : j === "double" ? "bolt" : "star"} title={JOKERS[j].hint}
                disabled={!you.jokers.includes(j) && !you.activeJokers.includes(j)} onClick={() => you.jokers.includes(j) && send("game:joker", { type: j })}>{JOKERS[j].label}</Button>
            ))}
          </div>
        )}
        {fb && <FeedbackBanner fb={fb} streak={me?.streak ?? 0} />}
        {snap.mode === "free" && fb && <div className="mt-3 text-center"><Button size="lg" icon="arrow" onClick={() => send("game:next")}>{q.index + 1 === q.total ? "Bitir" : "Sonraki soru"}</Button></div>}
        {!revealed && you?.answered && !you.eliminated && <p className="animate-pulse text-center font-bold text-cyan-200">Cevabın alındı! Diğer oyuncular bekleniyor…</p>}
        {you?.eliminated && <p className="mt-2 flex items-center justify-center gap-2 text-center font-bold text-rose-300"><Icon name="skull" />Elendin. Oyunu izlemeye devam ediyorsun.</p>}
        {snap.reveal && snap.reveal.eliminatedNow.length > 0 && <p className="mt-2 text-center text-sm font-bold text-orange-300">Bu turda elenen: {snap.players.filter((p) => snap.reveal!.eliminatedNow.includes(p.id)).map((p) => p.name).join(", ")}</p>}
        {!you && snap.reveal?.explanation && <p className="text-center text-muted">{snap.reveal.explanation}</p>}
      </div>

      <AnimatePresence>
        {(flash || frozen) && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className={`pointer-events-none fixed inset-0 z-30 grid place-items-center ${frozen ? "bg-sky-950/75" : flash?.correct ? "bg-emerald-600/35" : "bg-rose-700/40"}`}>
            <motion.p initial={{ scale: 0.3 }} animate={{ scale: 1 }} className="px-4 text-center font-display text-5xl font-extrabold drop-shadow-lg">
              {frozen ? <>❄️ Dondun<br /><span className="text-2xl">{Math.ceil((you!.frozenUntil - t) / 1000)} sn</span></> : flash!.correct ? `+${flash!.points}` : "Yanlış!"}
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Ev sahibi oynamıyorsa veya oyuncu erken bitirdiyse canlı tablo */
export function LiveBoard({ room, title }: { room: RoomApi; title: string }) {
  const { snap, now } = room;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-5">
      {snap.phaseEndsAt && <TimerRing endsAt={snap.phaseEndsAt} total={snap.settings.raceSeconds} now={now} size={110} />}
      <h1 className="text-center text-2xl font-extrabold">{title}</h1>
      {snap.teams.length > 0 && <TeamBars teams={snap.teams} />}
      <Standings players={snap.players} youId={snap.youId} mode={snap.mode} total={snap.quiz.total} maxLives={snap.settings.lives} limit={20} showDelta={false} />
    </div>
  );
}
