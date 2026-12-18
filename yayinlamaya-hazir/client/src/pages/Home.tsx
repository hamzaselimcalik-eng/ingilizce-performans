import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { MODES, type QuizSummary } from "../../../shared/types.ts";
import { api } from "../lib/api.ts";
import { MODE_INFO } from "../lib/modes.ts";
import { useAuth } from "../lib/context.tsx";
import { ANSWERS, AnswerShape, Icon, type IconName } from "../components/icons.tsx";
import { Button, Empty, Skeletons } from "../components/ui.tsx";
import { QuizCard } from "../components/QuizCard.tsx";

const TILES: [string, string, string, IconName, string][] = [
  ["/play", "Oyna", "Mod seç, oda kur", "play", "from-violet-600/60"],
  ["/create", "Oyun Oluştur", "Kendi sorularını yaz", "plus", "from-fuchsia-600/55"],
  ["/join", "Oyunlara Katıl", "Kodla odaya gir", "door", "from-cyan-500/50"],
  ["/explore", "Keşfet", "Herkese açık paketler", "compass", "from-emerald-500/45"],
  ["/library", "Soru Kütüphanem", "Paketlerin ve kayıtların", "library", "from-amber-500/45"],
  ["/stats", "İstatistikler", "Gelişimini izle", "chart", "from-sky-500/45"],
  ["/profile", "Profil ve Ayarlar", "Avatar, ses, hesap", "user", "from-rose-500/45"],
];

export function Home() {
  const { me } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [popular, setPopular] = useState<QuizSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { api("/quizzes?sort=popular").then((r) => setPopular(r.quizzes.slice(0, 3))).catch(() => { setFailed(true); setPopular([]); }); }, []);

  return (
    <div className="space-y-10">
      <section className="glass relative overflow-hidden rounded-[2rem] p-6 sm:p-10">
        <div className="pointer-events-none absolute -top-24 -right-16 size-80 rounded-full bg-fuchsia-500/30 blur-3xl" />
        <div className="relative grid items-center gap-8 md:grid-cols-[1.25fr_1fr]">
          <div>
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-400/10 px-3 py-1 text-xs font-bold text-cyan-200"><Icon name="bolt" size={14} />Gerçek zamanlı bilgi arenası</p>
            <h1 className="text-4xl font-extrabold sm:text-5xl">{me ? <>Sahne senin, <span className="text-gradient">{me.displayName}</span></> : <>Bil, yarış, <span className="text-gradient">yüksel.</span></>}</h1>
            <p className="mt-4 max-w-md text-muted">Arkadaşlarını odaya çağır, yedi farklı modda yarış, XP topla ve liderlik tablosuna adını yazdır.</p>
            <form className="mt-7 flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); if (code.length === 6) navigate(`/room/${code}`); }}>
              <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" placeholder="6 haneli oda kodu" aria-label="Oda kodu" className="field font-display text-lg font-bold tracking-[.2em] placeholder:text-sm placeholder:tracking-normal" />
              <Button type="submit" variant="cyan" disabled={code.length !== 6}>Katıl</Button>
            </form>
          </div>
          <div className="hidden grid-cols-2 gap-3 md:grid" aria-hidden="true">
            {ANSWERS.slice(0, 4).map((a, i) => (
              <motion.div key={i} animate={{ y: [0, i % 2 ? 10 : -10, 0], rotate: [0, i % 2 ? 2 : -2, 0] }} transition={{ repeat: Infinity, duration: 4 + i * 0.6 }}
                className={`grid aspect-[4/3] place-items-center rounded-3xl bg-gradient-to-br shadow-2xl ${a.bg}`}><AnswerShape i={i} size={54} /></motion.div>
            ))}
          </div>
        </div>
      </section>

      <nav aria-label="Ana menü" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {TILES.map(([to, title, desc, icon, tint], i) => (
          <motion.div key={to} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} whileHover={{ y: -4 }} whileTap={{ scale: 0.97 }} className={i === 0 ? "col-span-2 xl:col-span-2" : ""}>
            <Link to={to} className={`glass flex h-full min-h-36 flex-col justify-between gap-4 rounded-3xl !bg-gradient-to-br to-white/[.03] p-5 ${tint}`}>
              <span className="grid size-12 place-items-center rounded-2xl bg-white/15"><Icon name={icon} size={24} /></span>
              <span><span className="block font-display text-lg font-bold">{title}</span><span className="text-sm text-white/65">{desc}</span></span>
            </Link>
          </motion.div>
        ))}
      </nav>

      <section>
        <h2 className="mb-4 text-xl font-bold">Oyun modları</h2>
        <div className="flex snap-x gap-3 overflow-x-auto pb-3">
          {MODES.map((m) => (
            <Link key={m} to={`/play?mode=${m}`} className="glass w-52 shrink-0 snap-start rounded-3xl p-4 transition hover:-translate-y-1">
              <span className="grid size-11 place-items-center rounded-2xl" style={{ background: `${MODE_INFO[m].color}33`, color: MODE_INFO[m].color }}><Icon name={MODE_INFO[m].icon} /></span>
              <h3 className="mt-3 font-bold">{MODE_INFO[m].title}</h3>
              <p className="mt-1 text-xs text-muted">{MODE_INFO[m].desc}</p>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-bold">Popüler paketler</h2><Link to="/explore" className="text-sm font-bold text-cyan-glow">Tümünü gör</Link></div>
        {!popular ? <Skeletons n={3} /> : popular.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{popular.map((q) => <QuizCard key={q.id} quiz={q} />)}</div>
        ) : <Empty icon="compass" title={failed ? "Paketler yüklenemedi" : "Henüz paket yok"}>{failed ? "Bağlantını kontrol edip sayfayı yenile." : "İlk herkese açık paketi sen oluştur."}</Empty>}
      </section>
    </div>
  );
}
