import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Reorder, useDragControls } from "framer-motion";
import { CATEGORIES, type QuestionDraft, type Visibility } from "../../../shared/types.ts";
import { api } from "../lib/api.ts";
import { THEMES } from "../lib/modes.ts";
import { useAuth, useToast } from "../lib/context.tsx";
import { ANSWERS, AnswerShape, Icon } from "../components/icons.tsx";
import { Button, Empty, Field, Loading, Modal, PageHeader, Segmented, Toggle } from "../components/ui.tsx";
import { Media } from "../components/Media.tsx";

type Q = QuestionDraft & { key: string };
interface Draft { title: string; description: string; category: string; theme: number; visibility: Visibility; allowCopy: boolean; questions: Q[] }

const newKey = () => Math.random().toString(36).slice(2);
const blank = (): Q => ({ key: newKey(), text: "", options: [{ text: "", correct: true }, { text: "", correct: false }, { text: "", correct: false }, { text: "", correct: false }], timeLimit: 20, points: 1000, imageId: null, videoUrl: null, explanation: "" });
const emptyDraft = (): Draft => ({ title: "", description: "", category: "Kelime", theme: 0, visibility: "private", allowCopy: false, questions: [blank()] });

const problem = (q: Q) =>
  !q.text.trim() ? "Soru metni boş" : q.options.some((o) => !o.text.trim()) ? "Boş seçenek var" : !q.options.some((o) => o.correct) ? "Doğru cevap seçilmedi" : null;

function ListItem({ q, i, active, count, onSelect, onMove }: { q: Q; i: number; active: boolean; count: number; onSelect: () => void; onMove: (d: number) => void }) {
  const drag = useDragControls();
  return (
    <Reorder.Item value={q} dragListener={false} dragControls={drag} className={`flex w-60 shrink-0 items-center gap-1 rounded-2xl border p-2 lg:w-auto ${active ? "border-violet-400 bg-violet-600/30" : "border-white/10 bg-ink-2"}`}>
      <span onPointerDown={(e) => { e.preventDefault(); drag.start(e); }} className="cursor-grab touch-none p-1 text-muted active:cursor-grabbing" title="Sürükleyerek sırala"><Icon name="grip" /></span>
      <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left">
        <span className="block truncate text-sm font-bold">{i + 1}. {q.text || "Yeni soru"}</span>
        <span className={`block text-xs ${problem(q) ? "text-amber-300" : "text-muted"}`}>{problem(q) ?? `${q.options.length} seçenek · ${q.timeLimit} sn`}</span>
      </button>
      <span className="flex flex-col text-muted">
        <button type="button" aria-label="Yukarı taşı" disabled={i === 0} onClick={() => onMove(-1)} className="disabled:opacity-20"><Icon name="up" size={16} /></button>
        <button type="button" aria-label="Aşağı taşı" disabled={i === count - 1} onClick={() => onMove(1)} className="disabled:opacity-20"><Icon name="down" size={16} /></button>
      </span>
    </Reorder.Item>
  );
}

export default function Editor() {
  const { me } = useAuth();
  const { id } = useParams();
  const navigate = useNavigate();
  if (!me || me.isGuest) {
    return <Empty icon="edit" title="Soru yazmak için hesap gerekiyor" action={<Button onClick={() => navigate(`/auth?next=${id ? `/edit/${id}` : "/create"}`)}>Giriş yap / Kaydol</Button>}>Paketlerin hesabında güvenle saklanır.</Empty>;
  }
  return <EditorForm key={id ?? "new"} id={id} userId={me.id} />;
}

function EditorForm({ id, userId }: { id?: string; userId: string }) {
  const toast = useToast();
  const navigate = useNavigate();
  const draftKey = `ip.draft.${userId}.${id ?? "new"}`;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [restored, setRestored] = useState(false);
  const [error, setError] = useState("");
  const original = useRef<Draft>(emptyDraft());

  useEffect(() => {
    void (async () => {
      try {
        if (id) {
          const r = await api(`/quizzes/${id}`);
          if (!r.quiz.isOwner) return setError("Bu paketi yalnızca sahibi düzenleyebilir.");
          const { title, description, category, theme, visibility, allowCopy } = r.quiz;
          original.current = { title, description, category, theme, visibility, allowCopy, questions: r.questions.map((q: any) => ({ ...q, key: q.id })) };
        }
        let saved: Draft | null = null;
        try { saved = JSON.parse(localStorage.getItem(draftKey) ?? "null"); } catch { /* yok say */ }
        if (saved?.questions?.length) { setDraft(saved); setDirty(true); setRestored(true); }
        else setDraft(original.current);
      } catch (e: any) { setError(e.message); }
    })();
  }, []);

  useEffect(() => {
    if (!dirty || !draft) return;
    try { localStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* depolama yok */ }
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft, dirty]);

  if (error) return <Empty icon="lock" title="Düzenlenemiyor" action={<Button onClick={() => navigate("/library")}>Kütüphaneye dön</Button>}>{error}</Empty>;
  if (!draft) return <Loading />;

  const idx = Math.min(active, draft.questions.length - 1);
  const q = draft.questions[idx];
  const patch = (p: Partial<Draft>) => { setDraft((d) => ({ ...d!, ...p })); setDirty(true); };
  const patchQ = (p: Partial<Q>, key = q.key) => { setDraft((d) => ({ ...d!, questions: d!.questions.map((x) => (x.key === key ? { ...x, ...p } : x)) })); setDirty(true); };
  const reorder = (questions: Q[]) => { patch({ questions }); setActive(questions.findIndex((x) => x.key === q.key)); };
  const move = (i: number, d: number) => { const list = [...draft.questions]; [list[i], list[i + d]] = [list[i + d], list[i]]; reorder(list); };
  const add = (item: Q) => {
    if (draft.questions.length >= 100) return toast("Bir pakette en fazla 100 soru olabilir.");
    const list = [...draft.questions]; list.splice(idx + 1, 0, item);
    patch({ questions: list }); setActive(idx + 1);
  };

  async function upload(file: File | undefined, kind: "image" | "video") {
    if (!file) return;
    const max = kind === "image" ? 4 : 16;
    if (file.size > max * 1024 * 1024) return toast(`Dosya en fazla ${max} MB olabilir.`);
    const key = q.key;
    setUploading(true);
    try {
      const r = await api("/media", { file });
      patchQ(kind === "image" ? { imageId: r.id, videoUrl: null } : { videoUrl: r.url, imageId: null }, key);
    } catch (e: any) { toast(e.message); }
    finally { setUploading(false); }
  }

  async function save() {
    setBusy(true);
    try {
      const body = { ...draft!, questions: draft!.questions.map(({ key: _k, id: _i, ...x }) => ({ ...x, videoUrl: x.videoUrl?.trim() || null })) };
      const r = await api(id ? `/quizzes/${id}` : "/quizzes", { method: id ? "PUT" : "POST", body });
      try { localStorage.removeItem(draftKey); } catch { /* yok say */ }
      setDirty(false);
      toast("Paket kaydedildi.", "success");
      navigate(`/quiz/${r.id}`);
    } catch (e: any) {
      const n = e.field?.match(/^questions\.(\d+)/)?.[1];
      if (n !== undefined) setActive(Number(n));
      toast(n !== undefined ? `Soru ${Number(n) + 1}: ${e.message}` : e.message);
    } finally { setBusy(false); }
  }

  return (
    <div>
      <PageHeader title={id ? "Paketi düzenle" : "Oyun Oluştur"} subtitle={`${draft.questions.length} soru${dirty ? " · kaydedilmemiş değişiklikler cihazında taslak olarak duruyor" : ""}`}
        action={<div className="flex gap-2">
          {restored && <Button variant="ghost" onClick={() => { try { localStorage.removeItem(draftKey); } catch { /* yok */ } setDraft(original.current); setDirty(false); setRestored(false); setActive(0); }}>Taslağı sil</Button>}
          <Button variant="ghost" icon="eye" onClick={() => setPreview(true)}>Önizle</Button>
          <Button icon="check" busy={busy} disabled={uploading} onClick={save}>Kaydet</Button>
        </div>} />

      <section className="glass mb-5 grid gap-4 rounded-3xl p-5 lg:grid-cols-2">
        <div className="space-y-3">
          <Field label="Paket adı"><input className="field" value={draft.title} maxLength={80} placeholder="Örn. B1 Kelime Kampı" onChange={(e) => patch({ title: e.target.value })} /></Field>
          <Field label="Açıklama"><textarea className="field resize-none" rows={2} maxLength={300} value={draft.description} onChange={(e) => patch({ description: e.target.value })} /></Field>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Kategori"><select className="field" value={draft.category} onChange={(e) => patch({ category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Kapak rengi"><div className="flex h-12 items-center gap-1.5">{THEMES.map((t, i) => <button key={t} type="button" aria-label={`Renk ${i + 1}`} aria-pressed={draft.theme === i} onClick={() => patch({ theme: i })} className={`size-7 rounded-lg bg-gradient-to-br ${t} ${draft.theme === i ? "ring-2 ring-white" : ""}`} />)}</div></Field>
          </div>
          <Field label="Paylaşım"><Segmented value={draft.visibility} options={[["private", "Özel"], ["unlisted", "Bağlantıyla"], ["public", "Herkese açık"]]} onChange={(v) => patch({ visibility: v })} /></Field>
          <Toggle label="Başkaları kopyalayabilsin" hint="Kopyalayanlar doğru cevapları görür" checked={draft.allowCopy} onChange={(v) => patch({ allowCopy: v })} />
        </div>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[280px_1fr]">
        <aside className="min-w-0 space-y-3 lg:sticky lg:top-6">
          <Reorder.Group axis="y" values={draft.questions} onReorder={reorder} className="flex gap-2 overflow-auto pb-1 lg:max-h-[65vh] lg:flex-col">
            {draft.questions.map((x, i) => <ListItem key={x.key} q={x} i={i} active={i === idx} count={draft.questions.length} onSelect={() => setActive(i)} onMove={(d) => move(i, d)} />)}
          </Reorder.Group>
          <Button variant="cyan" icon="plus" className="w-full" onClick={() => add(blank())}>Soru ekle</Button>
        </aside>

        <section className="glass min-w-0 space-y-5 rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Soru {idx + 1}</h2>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" icon="copy" onClick={() => add({ ...structuredClone(q), key: newKey() })}>Çoğalt</Button>
              <Button size="sm" variant="danger" icon="trash" disabled={draft.questions.length === 1} onClick={() => patch({ questions: draft.questions.filter((x) => x.key !== q.key) })}>Sil</Button>
            </div>
          </div>
          <textarea aria-label="Soru metni" className="field resize-none text-center font-display !text-xl font-bold" rows={3} maxLength={300} placeholder="Sorunu buraya yaz…" value={q.text} onChange={(e) => patchQ({ text: e.target.value })} />

          <div className="rounded-2xl border border-dashed border-white/15 p-4">
            {q.imageId || q.videoUrl?.startsWith("/api/") || (q.videoUrl && /^https:\/\/(www\.)?(youtu|vimeo)/.test(q.videoUrl)) ? (
              <div className="flex flex-col items-center gap-3">
                <Media imageUrl={q.imageId ? `/api/media/${q.imageId}` : null} videoUrl={q.videoUrl} />
                <Button size="sm" variant="danger" icon="trash" onClick={() => patchQ({ imageId: null, videoUrl: null })}>Medyayı kaldır</Button>
              </div>
            ) : (
              <div className="grid items-center gap-3 sm:grid-cols-[auto_auto_1fr]">
                {(["image", "video"] as const).map((kind) => (
                  <label key={kind} className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[.07] px-4 py-3 text-sm font-bold hover:bg-white/[.13]">
                    <Icon name={kind} />{uploading ? "Yükleniyor…" : kind === "image" ? "Görsel yükle" : "Video yükle"}
                    <input type="file" className="sr-only" disabled={uploading} accept={kind === "image" ? "image/png,image/jpeg,image/gif,image/webp" : "video/mp4,video/webm"} onChange={(e) => { void upload(e.target.files?.[0], kind); e.target.value = ""; }} />
                  </label>
                ))}
                <input className="field" aria-label="Video bağlantısı" placeholder="veya YouTube / Vimeo bağlantısı" value={q.videoUrl ?? ""} onChange={(e) => patchQ({ videoUrl: e.target.value || null })} />
              </div>
            )}
          </div>

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Cevaplar · doğru olanları işaretle</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {q.options.map((o, k) => (
                <div key={k} className={`flex items-center gap-2 rounded-2xl bg-gradient-to-br p-2 pl-3 ${ANSWERS[k].bg}`}>
                  <AnswerShape i={k} size={22} />
                  <input aria-label={`Seçenek ${k + 1}`} className="min-w-0 flex-1 rounded-xl bg-black/25 px-3 py-2.5 font-bold placeholder:text-white/60" maxLength={120} placeholder={`Seçenek ${k + 1}`} value={o.text}
                    onChange={(e) => patchQ({ options: q.options.map((x, j) => (j === k ? { ...x, text: e.target.value } : x)) })} />
                  <button type="button" aria-label={`Seçenek ${k + 1} doğru`} aria-pressed={o.correct} onClick={() => patchQ({ options: q.options.map((x, j) => (j === k ? { ...x, correct: !x.correct } : x)) })}
                    className={`grid size-9 shrink-0 place-items-center rounded-full border-2 border-white ${o.correct ? "bg-white text-emerald-600" : "bg-black/20 text-transparent"}`}><Icon name="check" size={18} /></button>
                  {q.options.length > 2 && <button type="button" aria-label={`Seçenek ${k + 1} sil`} onClick={() => patchQ({ options: q.options.filter((_, j) => j !== k) })} className="p-1 text-white/70 hover:text-white"><Icon name="x" size={16} /></button>}
                </div>
              ))}
              {q.options.length < 6 && <button type="button" onClick={() => patchQ({ options: [...q.options, { text: "", correct: false }] })} className="min-h-14 rounded-2xl border border-dashed border-white/25 text-sm font-bold text-muted hover:bg-white/5">+ Seçenek ekle</button>}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Süre"><Segmented value={q.timeLimit} options={[[10, "10"], [20, "20"], [30, "30"], [60, "60"], [90, "90 sn"]]} onChange={(v) => patchQ({ timeLimit: v })} /></Field>
            <Field label="Puan"><Segmented value={q.points} options={[[0, "0"], [500, "500"], [1000, "1000"], [2000, "2000"]]} onChange={(v) => patchQ({ points: v })} /></Field>
          </div>
          <Field label="Açıklama (cevaptan sonra gösterilir)"><input className="field" maxLength={400} value={q.explanation} onChange={(e) => patchQ({ explanation: e.target.value })} placeholder="İsteğe bağlı" /></Field>
        </section>
      </div>

      <Modal open={preview} onClose={() => setPreview(false)} title={`Önizleme · Soru ${idx + 1}`} wide>
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="rounded-full bg-white/10 px-4 py-1 text-sm font-bold">{q.timeLimit} sn · {q.points} puan</span>
          <p className="font-display text-2xl font-bold">{q.text || "Soru metni"}</p>
          <Media imageUrl={q.imageId ? `/api/media/${q.imageId}` : null} videoUrl={q.videoUrl} />
          <div className="grid w-full gap-3 sm:grid-cols-2">
            {q.options.map((o, k) => <div key={k} className={`flex min-h-16 items-center gap-3 rounded-2xl bg-gradient-to-br px-4 text-left font-bold ${ANSWERS[k].bg}`}><AnswerShape i={k} />{o.text || `Seçenek ${k + 1}`}</div>)}
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" disabled={idx === 0} onClick={() => setActive(idx - 1)}>Önceki</Button>
            <Button size="sm" variant="ghost" disabled={idx === draft.questions.length - 1} onClick={() => setActive(idx + 1)}>Sonraki</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
