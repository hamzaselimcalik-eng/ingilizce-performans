import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Me } from "../../../shared/types.ts";
import { api } from "./api.ts";
import { Icon } from "../components/icons.tsx";

type Toast = { id: number; text: string; kind: "error" | "success" | "info" };
const ToastCtx = createContext<(text: string, kind?: Toast["kind"]) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, kind: Toast["kind"] = "error") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} initial={{ opacity: 0, y: -20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10 }}
              className="glass flex max-w-md items-center gap-3 rounded-2xl !bg-ink-2/95 px-4 py-3 text-sm font-semibold">
              <span className={t.kind === "error" ? "text-pink-glow" : t.kind === "success" ? "text-lime-glow" : "text-cyan-glow"}>
                <Icon name={t.kind === "error" ? "x" : t.kind === "success" ? "check" : "bolt"} />
              </span>
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

interface Auth { me: Me | null; loading: boolean; setMe: (m: Me | null) => void; refresh: () => Promise<void> }
const AuthCtx = createContext<Auth>(null!);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try { setMe((await api<{ user: Me | null }>("/auth/me")).user); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh().catch(() => {}); }, [refresh]);
  const value = useMemo(() => ({ me, loading, setMe, refresh }), [me, loading, refresh]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
