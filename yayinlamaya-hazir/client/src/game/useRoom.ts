import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import type { Reaction, Snapshot } from "../../../shared/types.ts";
import { createSocket, emit } from "../lib/socket.ts";
import { useToast } from "../lib/context.tsx";

export interface FloatingReaction { id: number; from: string; reaction: Reaction; x: number }

/** Odaya bağlanır; kopma sonrası otomatik yeniden katılır */
export function useRoom(code: string, enabled: boolean) {
  const toast = useToast();
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [needPassword, setNeedPassword] = useState(false);
  const [online, setOnline] = useState(true);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const socketRef = useRef<Socket | null>(null);
  const password = useRef("");
  const offset = useRef(0);

  const join = useCallback(async () => {
    const s = socketRef.current;
    if (!s) return;
    try {
      await emit(s, "room:join", { code, password: password.current || undefined });
      setNeedPassword(false); setError("");
    } catch (e: any) {
      if (e.status === 401 && /şifre/i.test(e.message)) {
        setNeedPassword(true);
        if (password.current) toast(e.message);
      } else if (e.status === 0) toast(e.message);
      else setError(e.message);
    }
  }, [code, toast]);

  useEffect(() => {
    if (!enabled) return;
    const s = createSocket();
    socketRef.current = s;
    s.on("connect", () => { setOnline(true); void join(); });
    s.on("disconnect", () => setOnline(false));
    s.on("connect_error", (e) => {
      setOnline(false);
      if (e.message === "AUTH") setError("Oturumun sona ermiş. Ana sayfadan yeniden giriş yap.");
    });
    s.on("state", (next: Snapshot) => {
      if (next.code !== code) return;
      offset.current = next.serverNow - Date.now();
      setSnap(next);
    });
    s.on("closed", (d: { code: string; reason: string }) => { if (d.code === code) setError(d.reason); });
    s.on("reaction", (d: { from: string; reaction: Reaction }) => {
      const id = Math.random();
      setReactions((r) => [...r.slice(-14), { ...d, id, x: 8 + Math.random() * 80 }]);
      setTimeout(() => setReactions((r) => r.filter((x) => x.id !== id)), 2500);
    });
    return () => { s.removeAllListeners(); s.close(); socketRef.current = null; setSnap(null); };
  }, [code, enabled, join]);

  const send = useCallback(async <T = any,>(event: string, data: unknown = {}): Promise<T | null> => {
    if (!socketRef.current) return null;
    try { return await emit<T>(socketRef.current, event, data); }
    catch (e: any) { toast(e.message); return null; }
  }, [toast]);

  const submitPassword = (p: string) => { password.current = p; void join(); };
  /** Sunucu saatine göre şimdi */
  const now = useCallback(() => Date.now() + offset.current, []);

  return { snap, error, needPassword, submitPassword, online, send, now, reactions };
}
export type RoomApi = ReturnType<typeof useRoom> & { snap: Snapshot };
