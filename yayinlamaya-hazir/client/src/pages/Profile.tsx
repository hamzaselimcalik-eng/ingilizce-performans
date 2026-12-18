import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { Avatar as A } from "../../../shared/types.ts";
import { api } from "../lib/api.ts";
import { prefs, sfx } from "../lib/prefs.ts";
import { useAuth, useToast } from "../lib/context.tsx";
import { Avatar, AVATAR_PARTS } from "../components/Avatar.tsx";
import { Button, Field, PageHeader, Segmented, Toggle } from "../components/ui.tsx";

export function AuthPage() {
  const { me, setMe } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ login: "", password: "", username: "", email: "", displayName: me?.displayName ?? "" });
  const next = params.get("next")?.startsWith("/") && !params.get("next")!.startsWith("//") ? params.get("next")! : "/";
  const input = (k: keyof typeof f, props: React.InputHTMLAttributes<HTMLInputElement>) => <input className="field" required value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...props} />;

  return (
    <form className="glass mx-auto max-w-md space-y-4 rounded-3xl p-7" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try {
        const body = tab === "login" ? { login: f.login, password: f.password } : { username: f.username, email: f.email, password: f.password, displayName: f.displayName };
        setMe((await api(`/auth/${tab}`, { body })).user);
        toast(tab === "login" ? "Tekrar hoş geldin!" : "Hesabın hazır. Hoş geldin!", "success");
        navigate(next);
      } catch (err: any) { toast(err.message); }
      finally { setBusy(false); }
    }}>
      <h1 className="text-2xl font-bold">{tab === "login" ? "Giriş yap" : "Hesap oluştur"}</h1>
      <Segmented value={tab} options={[["login", "Giriş"], ["register", "Kayıt ol"]]} onChange={setTab} />
      {tab === "login" ? (
        <Field label="Kullanıcı adı veya e-posta">{input("login", { autoComplete: "username" })}</Field>
      ) : (
        <>
          <Field label="Görünen ad">{input("displayName", { maxLength: 20, minLength: 2 })}</Field>
          <Field label="Kullanıcı adı" hint="3-20 karakter: harf, rakam, alt çizgi">{input("username", { autoComplete: "username", maxLength: 20 })}</Field>
          <Field label="E-posta">{input("email", { type: "email", autoComplete: "email" })}</Field>
        </>
      )}
      <Field label="Şifre" hint={tab === "register" ? "En az 8 karakter" : undefined}>{input("password", { type: "password", autoComplete: tab === "login" ? "current-password" : "new-password" })}</Field>
      <Button type="submit" size="lg" className="w-full" busy={busy}>{tab === "login" ? "Giriş yap" : "Kayıt ol"}</Button>
      {tab === "register" && me?.isGuest && <p className="text-center text-xs text-muted">Misafirken kazandığın XP ve oyun geçmişi hesabına taşınır.</p>}
    </form>
  );
}

const PART_LABELS: Record<keyof A, string> = { shape: "Gövde", color: "Renk", eyes: "Gözler", mouth: "Ağız", extra: "Aksesuar" };

export function Profile() {
  const { me, setMe } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [name, setName] = useState(me?.displayName ?? "");
  const [avatar, setAvatar] = useState<A>(me?.avatar ?? { shape: 0, color: 0, eyes: 0, mouth: 0, extra: 0 });
  const [part, setPart] = useState<keyof A>("shape");
  const [sound, setSound] = useState(prefs.sound);
  const [calm, setCalm] = useState(prefs.calm);
  const [pw, setPw] = useState({ current: "", next: "" });
  const [busy, setBusy] = useState(false);

  if (!me) return <AuthPage />;
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast(ok, "success"); } catch (e: any) { toast(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Profil ve Ayarlar" subtitle={me.isGuest ? "Misafir hesabı" : `@${me.username} · Seviye ${me.level}`}
        action={me.isGuest ? <Button onClick={() => navigate("/auth?next=/profile")}>Hesap oluştur</Button> : undefined} />
      <section className="glass grid gap-6 rounded-3xl p-6 md:grid-cols-[220px_1fr]">
        <div className="flex flex-col items-center gap-4">
          <div className="grid size-52 place-items-center rounded-[2rem] bg-gradient-to-br from-violet-600/40 to-cyan-400/15"><Avatar avatar={avatar} size={180} /></div>
          <Button variant="ghost" size="sm" icon="dice" onClick={() => setAvatar(Object.fromEntries(Object.entries(AVATAR_PARTS).map(([k, n]) => [k, Math.floor(Math.random() * n)])) as unknown as A)}>Rastgele</Button>
        </div>
        <div className="min-w-0 space-y-4">
          <Field label="Görünen ad"><input className="field" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} /></Field>
          <div className="overflow-x-auto"><Segmented value={part} options={Object.entries(PART_LABELS) as [keyof A, string][]} onChange={setPart} /></div>
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
            {Array.from({ length: AVATAR_PARTS[part] }, (_, i) => (
              <button key={i} type="button" aria-label={`${PART_LABELS[part]} ${i + 1}`} aria-pressed={avatar[part] === i} onClick={() => setAvatar({ ...avatar, [part]: i })}
                className={`grid place-items-center rounded-2xl p-1 ${avatar[part] === i ? "bg-violet-600/50 ring-2 ring-violet-300" : "bg-white/5 hover:bg-white/10"}`}>
                <Avatar avatar={{ ...avatar, [part]: i }} size={48} />
              </button>
            ))}
          </div>
          <Button busy={busy} icon="check" disabled={name.trim().length < 2} onClick={() => run(async () => setMe((await api("/auth/profile", { method: "PATCH", body: { displayName: name, avatar } })).user), "Profilin güncellendi.")}>Profili kaydet</Button>
        </div>
      </section>

      <section className="glass rounded-3xl p-6">
        <h2 className="mb-2 text-lg font-bold">Ayarlar</h2>
        <Toggle label="Ses efektleri" hint="Doğru/yanlış, geri sayım ve kutlama sesleri" checked={sound} onChange={(v) => { prefs.sound = v; setSound(v); sfx("correct"); }} />
        <Toggle label="Sakin hareket" hint="Animasyonları azaltır (sayfa yenilenince uygulanır)" checked={calm} onChange={(v) => { prefs.calm = v; setCalm(v); }} />
      </section>

      {!me.isGuest && (
        <form className="glass space-y-3 rounded-3xl p-6" onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/auth/password", { body: pw }); setPw({ current: "", next: "" }); }, "Şifren değişti. Diğer cihazlardan çıkış yapıldı."); }}>
          <h2 className="text-lg font-bold">Şifre değiştir</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Mevcut şifre"><input className="field" type="password" autoComplete="current-password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
            <Field label="Yeni şifre"><input className="field" type="password" autoComplete="new-password" required minLength={8} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
          </div>
          <Button type="submit" variant="ghost" icon="lock" busy={busy}>Şifreyi güncelle</Button>
        </form>
      )}
      <Button variant="danger" icon="logout" onClick={() => run(async () => { await api("/auth/logout", { method: "POST" }); setMe(null); navigate("/"); }, "Çıkış yapıldı.")}>
        {me.isGuest ? "Misafir oturumunu kapat" : "Çıkış yap"}
      </Button>
    </div>
  );
}
