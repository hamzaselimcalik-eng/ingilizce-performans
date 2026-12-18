import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CATEGORIES, type QuizSummary } from "../../../shared/types.ts";
import { api } from "../lib/api.ts";
import { THEMES } from "../lib/modes.ts";
import { useAuth, useToast } from "../lib/context.tsx";
import { ANSWERS, AnswerShape, Icon } from "../components/icons.tsx";
import { Button, Empty, Loading, Modal, PageHeader, Segmented, Skeletons } from "../components/ui.tsx";
import { QuizCard, visibilityLabel } from "../components/QuizCard.tsx";

function useQuizList(query: string) {
  const [quizzes, setQuizzes] = useState<QuizSummary[] | null>(null);
  const [error, setError] = useState("");
  const toast = useToast();
  const load = useCallback(async () => {
    try { setQuizzes((await api(`/quizzes?${query}`)).quizzes); setError(""); }
    catch (e: any) { setError(e.message); setQuizzes([]); }
  }, [query]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);
  const toggleFavorite = async (q: QuizSummary) => {
    try {
      await api(`/quizzes/${q.id}/favorite`, { method: "PUT", body: { favorite: !q.favorite } });
      toast(q.favorite ? "Kaydedilenlerden çıkarıldı." : "Kütüphanene kaydedildi.", "success");
      await load();
    } catch (e: any) { toast(e.message); }
  };
  return { quizzes, error, toggleFavorite };
}

export function Explore() {
  const { me } = useAuth();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<"popular" | "new">("popular");
  const { quizzes, error, toggleFavorite } = useQuizList(new URLSearchParams({ search, category, sort }).toString());
  return (
    <div>
      <PageHeader title="Keşfet" subtitle="Topluluğun herkese açık soru paketleri." action={<div className="w-56"><Segmented value={sort} options={[["popular", "Popüler"], ["new", "Yeni"]]} onChange={setSort} /></div>} />
      <div className="relative mb-4"><input className="field !pl-11" placeholder="Paket ara…" aria-label="Paket ara" value={search} onChange={(e) => setSearch(e.target.value)} /><Icon name="search" className="absolute top-3.5 left-4 text-muted" /></div>
      <div className="mb-6 flex gap-2 overflow-x-auto pb-1">
        {["", ...CATEGORIES].map((c) => (
          <button key={c} type="button" onClick={() => setCategory(c)} aria-pressed={c === category}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-bold ${c === category ? "border-violet-400 bg-violet-600" : "border-white/10 bg-white/5 text-muted"}`}>{c || "Tümü"}</button>
        ))}
      </div>
      {!quizzes ? <Skeletons /> : !quizzes.length ? <Empty icon="search" title={error ? "Yüklenemedi" : "Sonuç bulunamadı"}>{error || "Aramanı veya kategoriyi değiştir."}</Empty> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{quizzes.map((q) => <QuizCard key={q.id} quiz={q} onFavorite={me ? toggleFavorite : undefined} />)}</div>
      )}
    </div>
  );
}

export function Library() {
  const { me } = useAuth();
  if (!me) return <Empty icon="library" title="Kütüphanen seni bekliyor" action={<Link to="/auth?next=/library"><Button>Giriş yap / Kaydol</Button></Link>}>Soru paketi oluşturmak ve kaydetmek için hesabına giriş yap.</Empty>;
  return <LibraryInner />;
}
function LibraryInner() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"mine" | "favorites">("mine");
  const { quizzes, error, toggleFavorite } = useQuizList(`scope=${tab}&sort=new`);
  return (
    <div>
      <PageHeader title="Soru Kütüphanem" subtitle="Oluşturduğun ve kaydettiğin paketler." action={<Button icon="plus" onClick={() => navigate("/create")}>Yeni paket</Button>} />
      <div className="mb-6 max-w-sm"><Segmented value={tab} options={[["mine", "Paketlerim"], ["favorites", "Kaydettiklerim"]]} onChange={setTab} /></div>
      {!quizzes ? <Skeletons n={3} /> : !quizzes.length ? (
        <Empty icon={tab === "mine" ? "plus" : "star"} title={error ? "Yüklenemedi" : tab === "mine" ? "Henüz paketin yok" : "Kayıtlı paket yok"}
          action={<Button onClick={() => navigate(tab === "mine" ? "/create" : "/explore")}>{tab === "mine" ? "İlk paketini oluştur" : "Keşfet'e git"}</Button>}>
          {error || (tab === "mine" ? "Birkaç dakikada ilk yarışmanı hazırla." : "Keşfet'te yıldıza dokunarak paket kaydedebilirsin.")}
        </Empty>
      ) : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{quizzes.map((q) => <QuizCard key={q.id} quiz={q} onFavorite={toggleFavorite} />)}</div>}
    </div>
  );
}

export function QuizDetail() {
  const { id } = useParams();
  const { me } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<{ quiz: QuizSummary; questions: any[] } | null>(null);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const load = useCallback(() => api(`/quizzes/${id}`).then(setData).catch((e) => setError(e.message)), [id]);
  useEffect(() => { setData(null); setError(""); load(); }, [load, me?.id]);

  if (error) return <Empty icon="search" title="Paket açılamadı" action={<Button onClick={() => navigate("/explore")}>Keşfet'e git</Button>}>{error}</Empty>;
  if (!data) return <Loading />;
  const { quiz, questions } = data;
  const run = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e: any) { toast(e.message); } };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className={`rounded-[2rem] bg-gradient-to-br p-7 sm:p-9 ${THEMES[quiz.theme]}`}>
        <p className="text-xs font-bold uppercase tracking-widest text-white/75">{quiz.category} · {visibilityLabel[quiz.visibility]}</p>
        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">{quiz.title}</h1>
        {quiz.description && <p className="mt-2 max-w-2xl text-white/80">{quiz.description}</p>}
        <p className="mt-4 text-sm font-bold">{quiz.ownerName} · {quiz.questionCount} soru · {quiz.plays} kez oynandı</p>
      </header>
      <div className="flex flex-wrap gap-2">
        <Button icon="play" onClick={() => navigate(`/play?quiz=${quiz.id}`)}>Oda kur</Button>
        <Button variant="ghost" icon="leaf" onClick={() => navigate(`/play?quiz=${quiz.id}&mode=free`)}>Tek başına çalış</Button>
        <Button variant="ghost" icon="share" onClick={() => run(async () => {
          if (quiz.visibility === "private") return toast("Paylaşmak için görünürlüğü “Bağlantıyla” veya “Herkese açık” yap.", "info");
          if (navigator.share) return void (await navigator.share({ title: quiz.title, url: location.href }).catch(() => {}));
          await navigator.clipboard.writeText(location.href); toast("Bağlantı kopyalandı.", "success");
        })}>Paylaş</Button>
        {me && !quiz.isOwner && <Button variant="ghost" icon="star" onClick={() => run(async () => { await api(`/quizzes/${quiz.id}/favorite`, { method: "PUT", body: { favorite: !quiz.favorite } }); await load(); })}>{quiz.favorite ? "Kaydedildi" : "Kaydet"}</Button>}
        {me && !me.isGuest && (quiz.isOwner || quiz.allowCopy) && <Button variant="ghost" icon="copy" onClick={() => run(async () => { const r = await api(`/quizzes/${quiz.id}/copy`, { method: "POST" }); toast("Kopya kütüphanene eklendi.", "success"); navigate(`/edit/${r.id}`); })}>Kopyala</Button>}
        {quiz.isOwner && <Button variant="ghost" icon="edit" onClick={() => navigate(`/edit/${quiz.id}`)}>Düzenle</Button>}
        {quiz.isOwner && <Button variant="danger" icon="trash" onClick={() => setConfirm(true)}>Sil</Button>}
      </div>
      <ol className="space-y-3">
        {questions.map((q, i) => (
          <li key={i} className="glass rounded-2xl p-4">
            <p className="flex gap-3 font-bold"><span className="text-violet-300">{i + 1}.</span><span className="flex-1">{quiz.isOwner ? q.text : "Gizli soru — oyunda göreceksin"}</span><span className="shrink-0 text-xs text-muted">{q.timeLimit} sn · {q.points} p</span></p>
            {quiz.isOwner && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {q.options.map((o: any, k: number) => (
                  <span key={k} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${o.correct ? "bg-emerald-500/20 font-bold" : "bg-white/5"}`}>
                    <span style={{ color: ANSWERS[k].solid }}><AnswerShape i={k} size={14} /></span>{o.text}{o.correct && <Icon name="check" size={16} className="ml-auto text-lime-glow" />}
                  </span>
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Paketi sil?">
        <p className="mb-5 text-sm text-muted">“{quiz.title}” ve içindeki tüm sorular kalıcı olarak silinecek. Geçmiş oyun istatistiklerin korunur.</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirm(false)}>Vazgeç</Button>
          <Button variant="danger" onClick={() => run(async () => { await api(`/quizzes/${quiz.id}`, { method: "DELETE" }); toast("Paket silindi.", "success"); navigate("/library"); })}>Kalıcı olarak sil</Button>
        </div>
      </Modal>
    </div>
  );
}
