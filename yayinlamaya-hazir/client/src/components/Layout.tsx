import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { Icon, Logo, type IconName } from "./icons.tsx";
import { Avatar } from "./Avatar.tsx";
import { Modal } from "./ui.tsx";
import { useAuth } from "../lib/context.tsx";

const NAV: [string, string, IconName][] = [
  ["/", "Ana Menü", "home"],
  ["/play", "Oyna", "play"],
  ["/create", "Oyun Oluştur", "plus"],
  ["/join", "Oyunlara Katıl", "door"],
  ["/explore", "Keşfet", "compass"],
  ["/library", "Soru Kütüphanem", "library"],
  ["/stats", "İstatistikler", "chart"],
  ["/leaderboard", "Liderlik Tablosu", "trophy"],
  ["/profile", "Profil ve Ayarlar", "user"],
];

function Item({ to, label, icon, id }: { to: string; label: string; icon: IconName; id: string }) {
  return (
    <NavLink to={to} end={to === "/"} className={({ isActive }) => `relative flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-bold transition ${isActive ? "text-white" : "text-muted hover:bg-white/5 hover:text-white"}`}>
      {({ isActive }) => (
        <>
          {isActive && <motion.span layoutId={id} className="absolute inset-0 rounded-2xl border border-violet-400/30 bg-gradient-to-r from-violet-600/40 to-fuchsia-600/10" />}
          <span className="relative"><Icon name={icon} /></span><span className="relative">{label}</span>
        </>
      )}
    </NavLink>
  );
}

function UserChip() {
  const { me } = useAuth();
  if (!me) return <Link to="/auth" className="glass flex items-center gap-3 rounded-2xl p-3 text-sm font-bold hover:bg-white/10"><Icon name="user" />Giriş yap / Kaydol</Link>;
  const pct = ((me.xp - me.levelXp) / (me.nextLevelXp - me.levelXp)) * 100;
  return (
    <Link to="/profile" className="glass block rounded-2xl p-3 hover:bg-white/10">
      <span className="flex items-center gap-3">
        <Avatar avatar={me.avatar} size={42} />
        <span className="min-w-0"><span className="block truncate text-sm font-bold">{me.displayName}</span><span className="block text-xs text-muted">{me.isGuest ? "Misafir" : `Seviye ${me.level}`} · {me.xp} XP</span></span>
      </span>
      <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400" style={{ width: `${pct}%` }} /></span>
    </Link>
  );
}

export function Layout() {
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [pathname]);

  return (
    <div className="mx-auto flex max-w-[1440px]">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-1 overflow-y-auto border-r border-white/[.07] p-4 lg:flex">
        <Link to="/" className="mb-5 px-2 pt-1"><Logo /></Link>
        {NAV.map(([to, label, icon]) => <Item key={to} to={to} label={label} icon={icon} id="side" />)}
        <div className="mt-auto pt-4"><UserChip /></div>
      </aside>

      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[.07] bg-ink/80 px-4 py-3 backdrop-blur-xl lg:hidden">
          <Link to="/"><Logo /></Link>
          <button type="button" onClick={() => setMenu(true)} aria-label="Menüyü aç" className="glass rounded-xl p-2.5"><Icon name="grip" /></button>
        </div>
        <motion.main key={pathname} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="px-4 py-6 pb-28 sm:px-8 lg:py-10">
          <Outlet />
        </motion.main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-white/10 bg-ink-2/95 px-1 pt-1.5 pb-[max(.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden">
        {([["/", "Ana", "home"], ["/play", "Oyna", "play"], ["/join", "Katıl", "door"], ["/explore", "Keşfet", "compass"], ["/library", "Kütüphane", "library"]] as const).map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => `flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-bold ${isActive ? "bg-violet-600/35 text-white" : "text-muted"}`}>
            <Icon name={icon} />{label}
          </NavLink>
        ))}
      </nav>

      <Modal open={menu} onClose={() => setMenu(false)} title="Menü">
        <div className="grid gap-1">{NAV.map(([to, label, icon]) => <Item key={to} to={to} label={label} icon={icon} id="drawer" />)}</div>
        <div className="mt-4"><UserChip /></div>
      </Modal>
    </div>
  );
}
