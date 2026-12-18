import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Icon, type IconName } from "./icons.tsx";

const VARIANTS = {
  primary: "bg-gradient-to-r from-violet-600 to-fuchsia-600 shadow-[0_8px_30px_-8px_rgba(168,85,247,.8)] hover:brightness-110",
  cyan: "bg-gradient-to-r from-cyan-400 to-sky-500 text-ink shadow-[0_8px_30px_-8px_rgba(34,211,238,.8)] hover:brightness-110",
  ghost: "bg-white/[.07] border border-white/10 hover:bg-white/[.13]",
  danger: "bg-rose-500/15 border border-rose-400/30 text-rose-200 hover:bg-rose-500/25",
};
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS; icon?: IconName; busy?: boolean; size?: "sm" | "md" | "lg" };

export function Button({ variant = "primary", icon, busy, size = "md", className = "", children, disabled, type = "button", ...rest }: ButtonProps) {
  const sizes = { sm: "px-3 py-2 text-xs gap-1.5", md: "px-5 py-3 text-sm gap-2", lg: "px-7 py-4 text-base gap-2.5" };
  return (
    <button type={type} disabled={disabled || busy} {...rest}
      className={`inline-flex items-center justify-center rounded-2xl font-bold transition active:scale-[.97] disabled:pointer-events-none disabled:opacity-45 ${VARIANTS[variant]} ${sizes[size]} ${className}`}>
      {busy ? <Spinner size={16} /> : icon && <Icon name={icon} size={size === "sm" ? 15 : 18} />}
      {children}
    </button>
  );
}

export const Spinner = ({ size = 28 }: { size?: number }) => (
  <span className="inline-block animate-spin rounded-full border-[3px] border-current border-t-transparent" style={{ width: size, height: size }} role="status" aria-label="Yükleniyor" />
);
export const Loading = ({ label = "Yükleniyor…" }) => (
  <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-violet-300">
    <Spinner size={44} /><p className="text-sm font-semibold text-muted">{label}</p>
  </div>
);
export const Skeletons = ({ n = 6 }) => (
  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Yükleniyor">
    {Array.from({ length: n }, (_, i) => <div key={i} className="glass h-52 animate-pulse rounded-3xl" />)}
  </div>
);

export function Empty({ icon, title, children, action }: { icon: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="glass flex flex-col items-center rounded-3xl px-6 py-14 text-center">
      <span className="animate-float mb-5 grid size-20 place-items-center rounded-3xl bg-gradient-to-br from-violet-500/30 to-cyan-400/20 text-cyan-glow"><Icon name={icon} size={38} /></span>
      <h3 className="text-xl font-bold">{title}</h3>
      {children && <p className="mt-2 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-extrabold sm:text-4xl">{title}</h1>{subtitle && <p className="mt-2 text-muted">{subtitle}</p>}</div>
      {action}
    </header>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted/80">{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-4 py-2 text-left">
      <span><span className="block text-sm font-bold">{label}</span>{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${checked ? "bg-gradient-to-r from-violet-500 to-cyan-400" : "bg-white/15"}`}>
        <span className={`absolute top-1 size-5 rounded-full bg-white shadow transition-all ${checked ? "left-6" : "left-1"}`} />
      </span>
    </button>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-2xl bg-black/30 p-1">
      {options.map(([v, label]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
          className={`flex-1 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-bold transition ${v === value ? "bg-violet-600 shadow-lg" : "text-muted hover:text-white"}`}>{label}</button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-6" onMouseDown={onClose}>
          <motion.div role="dialog" aria-modal="true" aria-label={title} initial={{ y: 60, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 40, opacity: 0 }}
            onMouseDown={(e) => e.stopPropagation()}
            className={`glass max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl !bg-ink-2/95 p-6 sm:rounded-3xl ${wide ? "sm:max-w-3xl" : "sm:max-w-lg"}`}>
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 className="text-xl font-bold">{title}</h2>
              <button type="button" onClick={onClose} aria-label="Kapat" className="rounded-xl p-2 text-muted hover:bg-white/10 hover:text-white"><Icon name="x" /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
