import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "../lib/context.tsx";
import { MODE_INFO } from "../lib/modes.ts";
import { prefs, sfx } from "../lib/prefs.ts";
import { Icon, Logo } from "../components/icons.tsx";
import { Button, Empty, Loading, Modal } from "../components/ui.tsx";
import { NameGate } from "../components/NameGate.tsx";
import { useRoom, type RoomApi } from "./useRoom.ts";
import { Lobby, REACTION_EMOJI } from "./Lobby.tsx";
import { LiveBoard, Stage } from "./Stage.tsx";
import { Final } from "./Final.tsx";
import { Standings, TeamBars, useNow } from "./parts.tsx";

function Countdown({ room }: { room: RoomApi }) {
  const t = useNow(room.now);
  const n = Math.max(1, Math.ceil(((room.snap.phaseEndsAt ?? t) - t) / 1000));
  const mode = MODE_INFO[room.snap.mode];
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
      <p className="text-lg font-bold" style={{ color: mode.color }}>{mode.title}</p>
      <AnimatePresence mode="wait">
        <motion.p key={n} initial={{ scale: 2.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} className="text-gradient font-display text-[9rem] leading-none font-extrabold">{n}</motion.p>
      </AnimatePresence>
      <p className="text-muted">{mode.rules.join(" · ")}</p>
    </div>
  );
}

export default function Room() {
  const { code = "" } = useParams();
  const { me } = useAuth();
  const navigate = useNavigate();
  const room = useRoom(code, !!me);
  const { snap, error, needPassword, online, send, reactions } = room;
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [sound, setSound] = useState(prefs.sound);
  const count = useRef(0);

  useEffect(() => {
    if (snap?.phase === "lobby" && snap.players.length > count.current && count.current) sfx("join");
    count.current = snap?.players.length ?? 0;
  }, [snap?.players.length]);

  if (!me) return <div className="p-4"><NameGate /></div>;
  if (error) return <div className="mx-auto max-w-lg p-4 pt-16"><Empty icon="door" title="Odaya girilemiyor" action={<Button onClick={() => navigate("/join")}>Oyunlara Katıl</Button>}>{error}</Empty></div>;
  if (needPassword) {
    return (
      <form className="glass mx-auto mt-20 max-w-sm space-y-4 rounded-3xl p-7" onSubmit={(e) => { e.preventDefault(); room.submitPassword(password); }}>
        <h1 className="flex items-center gap-2 text-xl font-bold"><Icon name="lock" />Şifreli oda</h1>
        <input className="field" autoFocus type="password" aria-label="Oda şifresi" placeholder="Oda şifresi" value={password} onChange={(e) => setPassword(e.target.value)} />
        <Button type="submit" className="w-full" disabled={!password}>Odaya gir</Button>
      </form>
    );
  }
  if (!snap) return <Loading label="Odaya bağlanılıyor…" />;

  const api = { ...room, snap };
  const inGame = snap.phase !== "lobby" && snap.phase !== "finished";
  const leave = async () => {
    await send("room:leave");
    navigate("/");
  };

  let body;
  if (snap.phase === "lobby") body = <Lobby room={api} />;
  else if (snap.phase === "finished") body = snap.results ? <Final room={api} /> : <Loading label="Sonuçlar hesaplanıyor…" />;
  else if (snap.phase === "countdown") body = <Countdown room={api} />;
  else if (snap.phase === "leaderboard") {
    body = (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
        <h1 className="text-center text-3xl font-extrabold">Sıralama</h1>
        {snap.teams.length > 0 && <TeamBars teams={snap.teams} mine={snap.players.find((p) => p.id === snap.youId)?.team} />}
        <Standings players={snap.players} youId={snap.youId} mode={snap.mode} total={snap.quiz.total} maxLives={snap.settings.lives} />
      </div>
    );
  } else if (snap.question) body = <Stage room={api} />;
  else body = <LiveBoard room={api} title={snap.you?.done ? "Bitirdin! Diğerleri bekleniyor…" : "Canlı yarış tablosu"} />;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-white/[.07] px-4 py-3">
        <Logo compact />
        <p className="min-w-0 truncate text-center text-sm font-bold"><span style={{ color: MODE_INFO[snap.mode].color }}>{MODE_INFO[snap.mode].title}</span><span className="text-muted"> · Oda {snap.code}</span></p>
        <div className="flex items-center gap-1.5">
          {snap.isHost && inGame && snap.phase !== "running" && <Button size="sm" variant="cyan" icon="arrow" onClick={() => send("room:next")}>Atla</Button>}
          <button type="button" aria-label={sound ? "Sesi kapat" : "Sesi aç"} onClick={() => { prefs.sound = !sound; setSound(!sound); }} className="rounded-xl bg-white/[.07] p-2"><Icon name={sound ? "sound" : "mute"} /></button>
          <button type="button" aria-label="Odadan ayrıl" onClick={() => (snap.phase === "finished" ? leave() : setConfirm(true))} className="rounded-xl bg-white/[.07] p-2"><Icon name="logout" /></button>
        </div>
      </header>
      {!online && <p role="alert" className="bg-amber-500 py-2 text-center text-sm font-bold text-ink">Bağlantı koptu, yeniden bağlanılıyor…</p>}
      <main className="flex flex-1 flex-col px-3 py-5 sm:px-6">{body}</main>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-0" aria-hidden="true">
        <AnimatePresence>
          {reactions.map((r) => (
            <motion.div key={r.id} initial={{ y: 0, opacity: 1 }} animate={{ y: -260, opacity: 0 }} transition={{ duration: 2.4 }} className="absolute bottom-10 text-center" style={{ left: `${r.x}%` }}>
              <span className="block text-4xl">{REACTION_EMOJI[r.reaction]}</span><span className="text-xs font-bold">{r.from}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <Modal open={confirm} onClose={() => setConfirm(false)} title={snap.isHost ? "Odadan ayrıl veya bitir" : "Odadan ayrılmak istiyor musun?"}>
        <p className="mb-5 text-sm text-muted">{inGame ? "Oyun devam ediyor. Ayrılırsan aynı kodla geri dönebilirsin; puanın korunur." : snap.isHost ? "Ayrılırsan oda sahipliği başka bir oyuncuya geçer." : "Lobiden çıkacaksın."}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirm(false)}>Vazgeç</Button>
          {snap.isHost && inGame && <Button variant="danger" onClick={() => { setConfirm(false); send("room:end"); }}>Oyunu bitir</Button>}
          {snap.isHost && !inGame && <Button variant="danger" onClick={async () => { await send("room:close"); navigate("/"); }}>Odayı kapat</Button>}
          <Button onClick={leave}>Ayrıl</Button>
        </div>
      </Modal>
    </div>
  );
}
