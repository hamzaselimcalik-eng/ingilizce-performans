import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ACHIEVEMENTS, type GameMode } from "../../../shared/types.ts";
import { api } from "../lib/api.ts";
import { MODE_INFO } from "../lib/modes.ts";
import { useAuth } from "../lib/context.tsx";
import { Avatar } from "../components/Avatar.tsx";
import { Icon, type IconName } from "../components/icons.tsx";
import { Button, Empty, Loading, PageHeader, Segmented } from "../components/ui.tsx";

const date = (d: string) => new Date(d).toLocaleDateString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const Stat = ({ icon, label, value }: { icon: IconName; label: string; value: ReactNode }) => (
  <div className="glass rounded-3xl p-5">
    <span className="text-cyan-glow"><Icon name={icon} /></span>
    <p className="mt-3 font-display text-2xl font-extrabold sm:text-3xl">{value}</p>
    <p className="text-xs font-bold uppercase tracking-wider text-muted">{label}</p>
  </div>
);

export function Stats() {
  const { me, refresh } = useAuth();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  useEffect(() => { if (me) { refresh(); api("/stats/me").then(setData).catch((e) => setError(e.message)); } }, [me?.id]);

  if (!me) return <Empty icon="chart" title="Henüz istatistik yok" action={<Link to="/play"><Button>Oynamaya başla</Button></Link>}>Bir oyun oynadığında sonuçların burada birikir.</Empty>;
  if (error) return <Empty icon="chart" title="Yüklenemedi">{error}</Empty>;
  if (!data) return <Loading />;
  const t = data.totals;
  const unlocked = new Map(data.achievements.map((a: any) => [a.key, a.unlockedAt]));
  const recent = data.history.slice(0, 15).reverse();
  const pct = (a: number, b: number) => (b ? `%${Math.round((a / b) * 100)}` : "—");

  return (
    <div className="space-y-8">
      <PageHeader title="İstatistikler" subtitle={`Seviye ${me.level} · ${me.xp} XP · sonraki seviyeye ${me.nextLevelXp - me.xp} XP`} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat icon="play" label="Oyun" value={t.games} />
        <Stat icon="trophy" label="Galibiyet" value={t.wins} />
        <Stat icon="medal" label="Kazanma oranı" value={pct(t.wins, t.games)} />
        <Stat icon="check" label="İsabet" value={pct(t.correct, t.answered)} />
        <Stat icon="flame" label="En uzun seri" value={t.bestStreak} />
        <Stat icon="clock" label="Ort. cevap" value={t.avgMs ? `${(t.avgMs / 1000).toFixed(1)} sn` : "—"} />
      </div>

      {!t.games ? <Empty icon="chart" title="İlk oyununu oyna" action={<Link to="/play"><Button>Oyna</Button></Link>}>Grafikler ve geçmiş ilk oyundan sonra görünür.</Empty> : (
        <>
          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <section className="glass rounded-3xl p-5">
              <h2 className="font-bold">Son oyunlarda isabet oranı</h2>
              <div className="mt-4 flex h-40 items-end gap-2">
                {recent.map((g: any, i: number) => {
                  const v = g.answered ? g.correct / g.answered : 0;
                  return (
                    <div key={g.id} className="group relative flex h-full max-w-10 flex-1 items-end" title={`${g.quizTitle}: %${Math.round(v * 100)}`}>
                      <motion.div initial={{ height: 0 }} animate={{ height: `${Math.max(3, v * 100)}%` }} transition={{ delay: i * 0.03 }} className="w-full rounded-t-lg bg-gradient-to-t from-violet-600 to-cyan-400" />
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 flex justify-between text-xs text-muted"><span>Eski</span><span>En yeni</span></p>
            </section>
            <section className="glass rounded-3xl p-5">
              <h2 className="mb-3 font-bold">Modlara göre</h2>
              {data.modes.map((m: any) => (
                <p key={m.mode} className="flex justify-between border-b border-white/5 py-2 text-sm last:border-0"><span className="font-bold">{MODE_INFO[m.mode as GameMode].title}</span><span className="text-muted">{m.games} oyun · {m.wins} galibiyet</span></p>
              ))}
            </section>
          </div>
          <section>
            <h2 className="mb-3 text-xl font-bold">Oyun geçmişi</h2>
            <div className="glass divide-y divide-white/5 rounded-3xl">
              {data.history.map((g: any) => (
                <div key={g.id} className="flex items-center gap-4 p-4">
                  <span className={`grid size-11 shrink-0 place-items-center rounded-2xl font-display font-extrabold ${g.won ? "bg-amber-400 text-ink" : "bg-white/10"}`}>{g.rank}.</span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-bold">{g.quizTitle}</span><span className="text-xs text-muted">{MODE_INFO[g.mode as GameMode].title} · {g.playerCount} oyuncu · {date(g.finishedAt)}</span></span>
                  <span className="text-right text-sm"><span className="block font-bold">{g.score} puan</span><span className="text-xs text-muted">{g.correct}/{g.answered} doğru · +{g.xp} XP</span></span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      <section>
        <h2 className="mb-3 text-xl font-bold">Başarımlar <span className="text-sm text-muted">{unlocked.size}/{Object.keys(ACHIEVEMENTS).length}</span></h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(ACHIEVEMENTS).map(([key, a]) => {
            const on = unlocked.has(key);
            return (
              <div key={key} className={`glass flex items-center gap-3 rounded-2xl p-4 ${on ? "!border-amber-300/50" : "opacity-55"}`}>
                <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${on ? "bg-gradient-to-br from-amber-300 to-orange-500 text-ink" : "bg-white/10"}`}><Icon name={on ? "medal" : "lock"} /></span>
                <span><span className="block text-sm font-bold">{a.title}</span><span className="text-xs text-muted">{a.desc}</span></span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function Leaderboard() {
  const { me } = useAuth();
  const [period, setPeriod] = useState<"all" | "week">("all");
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { setRows(null); api(`/stats/leaderboard?period=${period}`).then((r) => setRows(r.rows)).catch((e) => { setError(e.message); setRows([]); }); }, [period]);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Liderlik Tablosu" subtitle="En çok XP toplayan kayıtlı oyuncular." />
      <div className="mb-6 max-w-sm"><Segmented value={period} options={[["all", "Tüm zamanlar"], ["week", "Son 7 gün"]]} onChange={setPeriod} /></div>
      {!rows ? <Loading /> : !rows.length ? <Empty icon="trophy" title={error ? "Yüklenemedi" : "Tablo henüz boş"}>{error || "Hesap açıp oyun oynayan ilk kişi sen ol."}</Empty> : (
        <ol className="space-y-2">
          {rows.map((r, i) => (
            <motion.li key={r.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 12) * 0.04 }}
              className={`glass flex items-center gap-4 rounded-2xl p-3 ${r.id === me?.id ? "!border-cyan-300 ring-2 ring-cyan-400/30" : ""}`}>
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl font-display font-extrabold ${["bg-amber-400 text-ink", "bg-slate-300 text-ink", "bg-orange-600"][i] ?? "bg-white/10"}`}>{i + 1}</span>
              <Avatar avatar={r.avatar} size={44} />
              <span className="min-w-0 flex-1"><span className="block truncate font-bold">{r.name}</span><span className="text-xs text-muted">Seviye {r.level} · {r.wins} galibiyet</span></span>
              <span className="font-display font-extrabold text-violet-300">{r.xp} XP</span>
            </motion.li>
          ))}
        </ol>
      )}
    </div>
  );
}
