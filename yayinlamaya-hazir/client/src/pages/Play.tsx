import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { MODES, type GameMode, type QuizSummary } from "../../../shared/types.ts";
import { api } from "../lib/api.ts";
import { MODE_INFO, THEMES } from "../lib/modes.ts";
import { createSocket, emit } from "../lib/socket.ts";
import { useAuth, useToast } from "../lib/context.tsx";
import { Icon } from "../components/icons.tsx";
import { Button, Empty, Field, PageHeader, Segmented, Skeletons, Toggle } from "../components/ui.tsx";
import { NameGate } from "../components/NameGate.tsx";

export function Play() {
  const [params, setParams] = useSearchParams();
  const { me } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const mode = (MODES as readonly string[]).includes(params.get("mode") ?? "") ? (params.get("mode") as GameMode) : "classic";
  const quizId = params.get("quiz");
  const [quizzes, setQuizzes] = useState<QuizSummary[] | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [s, setS] = useState({ isPublic: false, password: "", maxPlayers: 50, hostPlays: true, autoAdvance: true, shuffleQuestions: false, shuffleAnswers: true, raceSeconds: 90, teamCount: 2, lives: 3 });
  const set = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) => setS((o) => ({ ...o, [k]: v }));
  const pick = (k: string, v: string) => setParams((p) => { p.set(k, v); return p; }, { replace: true });

  useEffect(() => {
    void (async () => {
      try {
        const [pub, mine, fav] = await Promise.all([
          api("/quizzes"),
          me ? api("/quizzes?scope=mine") : { quizzes: [] },
          me ? api("/quizzes?scope=favorites") : { quizzes: [] },
        ]);
        const all = new Map<string, QuizSummary>([...mine.quizzes, ...fav.quizzes, ...pub.quizzes].map((q: QuizSummary) => [q.id, q]));
        if (quizId && !all.has(quizId)) {
          await api(`/quizzes/${quizId}`).then((r) => all.set(quizId, r.quiz)).catch((e) => toast(e.message));
        }
        setQuizzes([...all.values()]);
      } catch (e: any) { toast(e.message); setQuizzes([]); }
    })();
  }, [me?.id]);

  const selected = quizzes?.find((q) => q.id === quizId);
  const shown = useMemo(() => (quizzes ?? [])
    .filter((q) => q.title.toLocaleLowerCase("tr").includes(search.toLocaleLowerCase("tr")))
    .sort((a, b) => Number(b.id === quizId) - Number(a.id === quizId)), [quizzes, search, quizId]);

  async function create() {
    setBusy(true);
    const socket = createSocket();
    try {
      const { code } = await emit(socket, "room:create", { quizId, mode, settings: s });
      navigate(`/room/${code}`);
    } catch (e: any) { toast(e.message); }
    finally { socket.close(); setBusy(false); }
  }

  if (!me) return <NameGate title="Oda kurmadan önce" />;
  const info = MODE_INFO[mode];
  return (
    <div className="space-y-9">
      <PageHeader title="Oyna" subtitle="Modunu ve soru paketini seç, odanı kur." />
      <section>
        <h2 className="mb-3 text-lg font-bold">1. Oyun modu</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {MODES.map((m) => (
            <motion.button key={m} type="button" whileTap={{ scale: 0.96 }} onClick={() => pick("mode", m)} aria-pressed={m === mode}
              className={`glass rounded-3xl p-4 text-left transition ${m === mode ? "!border-violet-400 ring-4 ring-violet-500/30" : "hover:-translate-y-1"}`}>
              <span className="grid size-11 place-items-center rounded-2xl" style={{ background: `${MODE_INFO[m].color}33`, color: MODE_INFO[m].color }}><Icon name={MODE_INFO[m].icon} /></span>
              <span className="mt-3 block font-display text-sm font-bold">{MODE_INFO[m].title}</span>
              <span className="text-xs text-muted">{MODE_INFO[m].tag}</span>
            </motion.button>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted"><b className="text-white">{info.title}:</b> {info.desc} {info.rules.join(" · ")}.</p>
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[1fr_380px]">
        <section>
          <h2 className="mb-3 text-lg font-bold">2. Soru paketi</h2>
          <input className="field mb-3" placeholder="Paket ara…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Paket ara" />
          {!quizzes ? <Skeletons n={4} /> : !shown.length ? <Empty icon="search" title="Paket bulunamadı">Farklı bir arama dene veya kendi paketini oluştur.</Empty> : (
            <div className="grid max-h-[520px] gap-3 overflow-y-auto p-1 sm:grid-cols-2">
              {shown.map((q) => (
                <button key={q.id} type="button" onClick={() => pick("quiz", q.id)} aria-pressed={q.id === quizId}
                  className={`glass flex items-center gap-3 rounded-2xl p-3 text-left ${q.id === quizId ? "!border-cyan-300 ring-4 ring-cyan-400/25" : "hover:bg-white/10"}`}>
                  <span className={`grid size-14 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${THEMES[q.theme]}`}><Icon name={q.id === quizId ? "check" : "quiz"} size={26} /></span>
                  <span className="min-w-0"><span className="block truncate font-bold">{q.title}</span><span className="text-xs text-muted">{q.questionCount} soru · {q.category}{q.isOwner ? " · senin" : ""}</span></span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="glass space-y-4 rounded-3xl p-5 xl:sticky xl:top-6">
          <h2 className="text-lg font-bold">3. Oda ayarları</h2>
          {mode === "race" && <Field label="Toplam süre"><Segmented value={s.raceSeconds} options={[[60, "60 sn"], [90, "90 sn"], [120, "2 dk"], [180, "3 dk"]]} onChange={(v) => set("raceSeconds", v)} /></Field>}
          {mode === "team" && <Field label="Takım sayısı"><Segmented value={s.teamCount} options={[[2, "2"], [3, "3"], [4, "4"]]} onChange={(v) => set("teamCount", v)} /></Field>}
          {mode === "survival" && <Field label="Can sayısı"><Segmented value={s.lives} options={[[1, "1"], [2, "2"], [3, "3"], [5, "5"]]} onChange={(v) => set("lives", v)} /></Field>}
          <div>
            {mode !== "friends" && <Toggle label="Ben de oynayacağım" hint="Kapalıysa yalnızca sunucu ekranını yönetirsin" checked={s.hostPlays} onChange={(v) => set("hostPlays", v)} />}
            {mode !== "friends" && <Toggle label="Herkese açık oda" hint="“Oyunlara Katıl” listesinde görünür" checked={s.isPublic} onChange={(v) => set("isPublic", v)} />}
            {mode !== "race" && mode !== "free" && <Toggle label="Otomatik ilerle" hint="Kapalıysa sonraki soruya sen geçersin" checked={s.autoAdvance} onChange={(v) => set("autoAdvance", v)} />}
            <Toggle label="Soruları karıştır" checked={s.shuffleQuestions} onChange={(v) => set("shuffleQuestions", v)} />
            <Toggle label="Seçenekleri karıştır" checked={s.shuffleAnswers} onChange={(v) => set("shuffleAnswers", v)} />
          </div>
          <Field label="Oda şifresi (isteğe bağlı)"><input className="field" value={s.password} maxLength={30} onChange={(e) => set("password", e.target.value)} placeholder="Boş bırakılabilir" autoComplete="off" /></Field>
          <Button size="lg" className="w-full" icon="play" busy={busy} disabled={!selected} onClick={create}>{selected ? "Odayı kur" : "Önce paket seç"}</Button>
        </section>
      </div>
    </div>
  );
}
