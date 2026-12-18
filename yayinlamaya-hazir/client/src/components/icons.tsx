import type { SVGProps } from "react";

/** Uygulamaya özel çizgi ikon seti (24px ızgara) */
const paths = {
  play: <path d="M7 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L8.500 4.64A1 1 0 0 0 7 5.500Z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  door: <><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="M4 12h11M11 8l4 4-4 4" /></>,
  compass: <><circle cx="12" cy="12" r="9" /><path d="m15.500 8.500-2 5-5 2 2-5z" /></>,
  library: <><path d="M5 4h3v16H5zM10.500 4h3v16h-3z" /><path d="m16 5.500 2.900-.8 3.800 14.500-2.900.8z" /></>,
  chart: <><path d="M4 20V11M10 20V4M16 20v-7M22 20H2" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4.500 20c1-4 4-5.500 7.500-5.500s6.500 1.500 7.500 5.500" /></>,
  users: <><circle cx="9" cy="8" r="3.500" /><path d="M2.500 19.500c.8-3.500 3.400-5 6.500-5s5.700 1.500 6.500 5M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.800c2 .7 3.200 2.300 3.600 4.700" /></>,
  home: <path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" />,
  trophy: <><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v3M8 20h8M9.500 20l.5-3h4l.5 3" /></>,
  bolt: <path d="M13 3 5 13.500h6L10 21l9-11.500h-6z" />,
  clock: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l3 2M9 2h6" /></>,
  shield: <path d="M12 3 4.500 6v5.500c0 4.600 3 7.900 7.500 9.500 4.500-1.600 7.500-4.900 7.500-9.500V6z" />,
  heart: <path d="M12 20S3.500 15 3.500 9a4.500 4.500 0 0 1 8.500-2 4.500 4.500 0 0 1 8.500 2c0 6-8.500 11-8.500 11Z" />,
  leaf: <><path d="M5 19c0-9 5-14 15-14 0 10-5 15-14 14" /><path d="M5 20c2-5 5-8 9-10" /></>,
  swords: <><path d="m4 4 9.500 9.500M20 4l-9.500 9.500M4 4h4l1 1M20 4h-4l-1 1M7 13l4 4M17 13l-4 4M5 19l3-3M19 19l-3-3" /></>,
  skull: <><path d="M5 11a7 7 0 0 1 14 0c0 2.500-1 4-2.500 5v3h-9v-3C6 15 5 13.500 5 11Z" /><path d="M10 19v-2M14 19v-2" /><circle cx="9" cy="11" r="1.300" /><circle cx="15" cy="11" r="1.300" /></>,
  quiz: <><rect x="3" y="3" width="18" height="18" rx="5" /><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.3-1 .9-1 1.700M12 17v.1" /></>,
  check: <path d="m4.500 12.500 5 5 10-11" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />,
  copy: <><rect x="8" y="8" width="12" height="12" rx="3" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  edit: <path d="M4 20h4L19.500 8.500a2.100 2.100 0 0 0-3-3L5 17zM14.500 7.500l3 3" />,
  search: <><circle cx="11" cy="11" r="6.500" /><path d="m16 16 4.500 4.500" /></>,
  star: <path d="m12 3.500 2.600 5.300 5.900.9-4.300 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800-4.300-4.100 5.900-.9z" />,
  share: <><circle cx="6" cy="12" r="3" /><circle cx="18" cy="6" r="3" /><circle cx="18" cy="18" r="3" /><path d="m8.700 10.700 6.600-3.400M8.700 13.300l6.600 3.400" /></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="8.500" cy="9.500" r="1.800" /><path d="m4 18 5.500-5 4 3.500 3-2.500 4 3.500" /></>,
  video: <><rect x="3" y="5" width="13" height="14" rx="3" /><path d="m16 10 5-3v10l-5-3z" /></>,
  grip: <path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" strokeWidth="3" />,
  eye: <><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Z" /><circle cx="12" cy="12" r="3" /></>,
  lock: <><rect x="5" y="10.500" width="14" height="10" rx="3" /><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500" /></>,
  sound: <><path d="M4 9.500v5h3.500L13 19V5L7.500 9.500z" /><path d="M16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11" /></>,
  mute: <><path d="M4 9.500v5h3.500L13 19V5L7.500 9.500zM16.500 9.500l5 5M21.500 9.500l-5 5" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
  up: <path d="m6 15 6-6 6 6" />,
  down: <path d="m6 9 6 6 6-6" />,
  logout: <><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" /><path d="M9 12h11M16 8l4 4-4 4" /></>,
  flame: <path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2.500 1.500-4 2.500-5 0 2 1 3 2 3 1.500-2.500-.5-5 1.500-9Z" />,
  dice: <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M9 9h.01M15 15h.01M15 9h.01M9 15h.01M12 12h.01" strokeWidth="2.600" /></>,
  medal: <><circle cx="12" cy="15" r="6" /><path d="M8.500 10 5 3h5l2 5 2-5h5l-3.500 7M12 13v4" /></>,
};
export type IconName = keyof typeof paths;

export function Icon({ name, size = 20, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {paths[name]}
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <img src="/favicon.svg" alt="" className="size-10 drop-shadow-[0_0_16px_rgba(139,92,246,.7)]" />
      {!compact && (
        <span className="font-display leading-none">
          <span className="block text-[15px] font-extrabold">İngilizce</span>
          <span className="text-gradient block text-[15px] font-extrabold">Performans</span>
        </span>
      )}
    </span>
  );
}

/** Cevap butonlarının renk + şekil kimliği (renk körlüğü için şekil de ayırt edici) */
export const ANSWERS = [
  { bg: "from-rose-500 to-pink-600", solid: "#f43f5e", shape: <path d="M12 3 22 21H2z" /> },
  { bg: "from-sky-500 to-blue-600", solid: "#0ea5e9", shape: <path d="M12 2 22 12 12 22 2 12z" /> },
  { bg: "from-amber-400 to-orange-600", solid: "#f59e0b", shape: <circle cx="12" cy="12" r="10" /> },
  { bg: "from-emerald-400 to-green-600", solid: "#10b981", shape: <rect x="3" y="3" width="18" height="18" rx="3" /> },
  { bg: "from-violet-500 to-purple-700", solid: "#8b5cf6", shape: <path d="M12 2l9 5v10l-9 5-9-5V7z" /> },
  { bg: "from-cyan-400 to-teal-600", solid: "#06b6d4", shape: <path d="m12 2 2.900 6.300 6.900.7-5.200 4.600 1.500 6.800L12 17l-6.100 3.400 1.500-6.800L2.200 9l6.900-.7z" /> },
];
export const AnswerShape = ({ i, size = 26 }: { i: number; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="shrink-0 drop-shadow">{ANSWERS[i].shape}</svg>
);
