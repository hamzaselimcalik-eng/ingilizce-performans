import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../lib/api.ts";
import { useAuth, useToast } from "../lib/context.tsx";
import { Button, Field } from "./ui.tsx";

/** Hesapsız oyuncular için misafir adı ekranı */
export function NameGate({ title = "Oyuna girmeden önce" }) {
  const { setMe } = useAuth();
  const toast = useToast();
  const { pathname, search } = useLocation();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className="glass mx-auto mt-10 max-w-md space-y-4 rounded-3xl p-7" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try { setMe((await api("/auth/guest", { body: { displayName: name } })).user); }
      catch (err: any) { toast(err.message); }
      finally { setBusy(false); }
    }}>
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="text-sm text-muted">Takma adını yaz, misafir olarak devam et. İstersen sonradan hesap açıp ilerlemeni koruyabilirsin.</p>
      <Field label="Takma ad"><input className="field" autoFocus value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="Örn. HızlıBaykuş" /></Field>
      <Button type="submit" size="lg" className="w-full" busy={busy} disabled={name.trim().length < 2}>Devam et</Button>
      <p className="text-center text-sm text-muted">Hesabın var mı? <Link className="font-bold text-cyan-glow" to={`/auth?next=${encodeURIComponent(pathname + search)}`}>Giriş yap</Link></p>
    </form>
  );
}
