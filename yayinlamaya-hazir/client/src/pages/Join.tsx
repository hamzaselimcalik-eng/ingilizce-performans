import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api.ts";
import { MODE_INFO } from "../lib/modes.ts";
import { useToast } from "../lib/context.tsx";
import { Icon } from "../components/icons.tsx";
import { Button, Empty, PageHeader, Skeletons } from "../components/ui.tsx";

export function Join() {
  const navigate = useNavigate();
  const toast = useToast();
  const [code, setCode] = useState("");
  const [rooms, setRooms] = useState<any[] | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api("/rooms").then((r) => setRooms(r.rooms)).catch(() => setRooms((x) => x ?? [])), []);
  useEffect(() => { load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, [load]);

  return (
    <div className="space-y-8">
      <PageHeader title="Oyunlara Katıl" subtitle="Oda kodunu yaz veya açık odalardan birine gir." />
      <form className="glass mx-auto max-w-lg rounded-3xl p-6 text-center" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        try { await api(`/rooms/${code}`); navigate(`/room/${code}`); }
        catch (err: any) { toast(err.message); }
        finally { setBusy(false); }
      }}>
        <label htmlFor="code" className="text-sm font-bold text-muted">Oda kodu</label>
        <input id="code" autoFocus inputMode="numeric" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="••••••"
          className="field my-3 text-center font-display !text-4xl font-extrabold tracking-[.35em]" />
        <Button type="submit" variant="cyan" size="lg" className="w-full" icon="door" busy={busy} disabled={code.length !== 6}>Odaya gir</Button>
      </form>
      <section>
        <h2 className="mb-4 text-xl font-bold">Açık odalar</h2>
        {!rooms ? <Skeletons n={3} /> : !rooms.length ? (
          <Empty icon="door" title="Şu an bekleyen açık oda yok" action={<Button icon="plus" onClick={() => navigate("/play")}>Oda kur</Button>}>İlk odayı sen kur, herkes katılsın.</Empty>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.map((r) => {
              const m = MODE_INFO[r.mode as keyof typeof MODE_INFO];
              return (
                <button key={r.code} type="button" onClick={() => navigate(`/room/${r.code}`)} className="glass rounded-3xl p-5 text-left transition hover:-translate-y-1">
                  <span className="flex items-center justify-between text-xs font-bold" style={{ color: m.color }}><span className="flex items-center gap-2"><Icon name={m.icon} size={16} />{m.title}</span>{r.hasPassword && <Icon name="lock" size={16} />}</span>
                  <span className="mt-3 block truncate font-display font-bold">{r.title}</span>
                  <span className="mt-2 flex justify-between text-sm text-muted"><span>Sunucu: {r.host}</span><span className="flex items-center gap-1"><Icon name="users" size={15} />{r.players}/{r.maxPlayers}</span></span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
