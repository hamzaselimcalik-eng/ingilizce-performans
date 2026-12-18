import { AnimatePresence, motion } from "framer-motion";
import { MIN_PLAYERS, REACTIONS } from "../../../shared/types.ts";
import { Avatar } from "../components/Avatar.tsx";
import { Icon } from "../components/icons.tsx";
import { Button } from "../components/ui.tsx";
import { MODE_INFO } from "../lib/modes.ts";
import { useToast } from "../lib/context.tsx";
import type { RoomApi } from "./useRoom.ts";

export const REACTION_EMOJI = { clap: "👏", fire: "🔥", heart: "💜", laugh: "😂", wow: "🤩" };
const TEAM_META = [["Neon Kaplanlar", "#f472b6"], ["Mavi Kuyruklular", "#22d3ee"], ["Lime Şimşekleri", "#a3e635"], ["Altın Baykuşlar", "#fbbf24"]];

export function Lobby({ room }: { room: RoomApi }) {
  const { snap, send } = room;
  const toast = useToast();
  const mode = MODE_INFO[snap.mode];
  const min = MIN_PLAYERS[snap.mode];
  const online = snap.players.filter((p) => p.connected).length;
  const me = snap.players.find((p) => p.id === snap.youId);
  const link = `${location.origin}/room/${snap.code}`;
  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); toast(`${what} kopyalandı.`, "success"); }
    catch { toast(`Kopyalanamadı. ${what}: ${text}`, "info"); }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section className="glass relative overflow-hidden rounded-[2rem] p-6 text-center sm:p-9">
        <p className="text-sm font-bold" style={{ color: mode.color }}>{mode.title} · {snap.quiz.title} · {snap.quiz.total} soru</p>
        <p className="mt-3 text-xs font-bold uppercase tracking-[.3em] text-muted">Oda kodu</p>
        <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={() => copy(snap.code, "Oda kodu")} title="Kodu kopyala"
          className="text-gradient mt-1 font-display text-6xl font-extrabold tracking-[.12em] drop-shadow-[0_0_30px_rgba(139,92,246,.5)] sm:text-8xl">{snap.code}</motion.button>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button variant="ghost" size="sm" icon="copy" onClick={() => copy(link, "Davet bağlantısı")}>Davet bağlantısını kopyala</Button>
          {"share" in navigator && <Button variant="ghost" size="sm" icon="share" onClick={() => navigator.share({ title: "İngilizce Performans", text: `Odama katıl: ${snap.code}`, url: link }).catch(() => {})}>Paylaş</Button>}
          {snap.settings.hasPassword && <span className="inline-flex items-center gap-1.5 rounded-2xl bg-amber-400/15 px-3 py-2 text-xs font-bold text-amber-200"><Icon name="lock" size={15} />Şifreli oda</span>}
        </div>
      </section>

      {snap.mode === "team" && (
        <section className="grid gap-3 sm:grid-cols-2">
          {TEAM_META.slice(0, snap.settings.teamCount).map(([name, color], t) => (
            <button key={t} type="button" disabled={!snap.isPlaying} onClick={() => send("room:team", { team: t })} aria-pressed={me?.team === t}
              className="glass rounded-3xl p-4 text-left" style={{ borderColor: me?.team === t ? color : undefined, boxShadow: me?.team === t ? `0 0 24px -6px ${color}` : undefined }}>
              <span className="font-display font-bold" style={{ color }}>{name}</span>
              <span className="mt-2 flex min-h-9 flex-wrap items-center gap-1">
                {snap.players.filter((p) => p.team === t).map((p) => <span key={p.id} title={p.name}><Avatar avatar={p.avatar} size={34} /></span>)}
                {snap.isPlaying && me?.team !== t && <span className="text-xs text-muted">Katılmak için dokun</span>}
              </span>
            </button>
          ))}
        </section>
      )}

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xl font-bold"><Icon name="users" />Oyuncular <span data-testid="player-count" className="rounded-full bg-violet-600 px-3 py-0.5 text-sm">{snap.players.length}/{snap.settings.maxPlayers}</span></h2>
          <div className="flex gap-1">{REACTIONS.map((r) => <button key={r} type="button" aria-label={`Tepki ${r}`} onClick={() => send("room:react", { reaction: r })} className="rounded-xl bg-white/5 px-2 py-1 text-lg transition hover:scale-125">{REACTION_EMOJI[r]}</button>)}</div>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          <AnimatePresence>
            {snap.players.map((p) => (
              <motion.li layout key={p.id} initial={{ scale: 0, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: "spring", bounce: 0.45 }}
                className={`glass group relative flex flex-col items-center rounded-3xl p-4 ${p.connected ? "" : "opacity-50"}`}>
                <Avatar avatar={p.avatar} size={72} />
                <span className="mt-2 w-full truncate text-center text-sm font-bold">{p.name}</span>
                <span className="text-xs text-muted">{!p.connected ? "bağlantı koptu" : p.isHost ? "Oda sahibi" : `Seviye ${p.level}`}</span>
                {snap.isHost && p.id !== snap.youId && <button type="button" onClick={() => send("room:kick", { userId: p.id })} aria-label={`${p.name} oyuncusunu çıkar`} className="absolute top-2 right-2 rounded-lg bg-rose-500/25 p-1 text-rose-200"><Icon name="x" size={14} /></button>}
              </motion.li>
            ))}
          </AnimatePresence>
          {!snap.players.length && <li className="col-span-full rounded-3xl border border-dashed border-white/20 p-8 text-center text-muted">Oyuncular bekleniyor. Kodu paylaş!</li>}
        </ul>
      </section>

      <div className="sticky bottom-4 flex justify-center">
        {snap.isHost ? (
          <Button size="lg" icon="play" disabled={online < min} onClick={() => send("room:start")} className="min-w-64">{online < min ? `En az ${min} oyuncu gerekli` : "Oyunu başlat"}</Button>
        ) : (
          <p className="glass animate-pulse rounded-full !bg-ink-2/90 px-6 py-3 text-sm font-bold">Oda sahibinin başlatması bekleniyor…</p>
        )}
      </div>
    </div>
  );
}
