import type { Avatar as A } from "../../../shared/types.ts";

export const AVATAR_COLORS = ["#8b5cf6", "#22d3ee", "#f472b6", "#a3e635", "#fbbf24", "#fb7185", "#38bdf8", "#34d399", "#c084fc", "#fb923c"];
export const AVATAR_PARTS = { shape: 6, color: AVATAR_COLORS.length, eyes: 6, mouth: 6, extra: 6 } as const;

const SHAPES = [
  <circle cx="50" cy="56" r="34" />,
  <rect x="17" y="24" width="66" height="66" rx="22" />,
  <path d="M50 20c22 0 36 20 36 42 0 18-14 28-36 28S14 80 14 62c0-22 14-42 36-42Z" />,
  <path d="M50 20 82 38v36L50 92 18 74V38z" strokeLinejoin="round" strokeWidth="8" />,
  <path d="M18 90V52a32 32 0 0 1 64 0v38l-11-8-10 8-11-8-11 8-10-8z" />,
  <path d="M50 18c6 8 36 24 36 46a36 30 0 0 1-72 0c0-22 30-38 36-46Z" />,
];
const INK = "#14122b";
const EYES = [
  <><circle cx="38" cy="52" r="6" fill={INK} /><circle cx="62" cy="52" r="6" fill={INK} /><circle cx="40" cy="50" r="2" fill="#fff" /><circle cx="64" cy="50" r="2" fill="#fff" /></>,
  <><ellipse cx="38" cy="52" rx="9" ry="10" fill="#fff" /><ellipse cx="62" cy="52" rx="9" ry="10" fill="#fff" /><circle cx="40" cy="54" r="4.5" fill={INK} /><circle cx="60" cy="54" r="4.5" fill={INK} /></>,
  <path d="M31 54q7-9 14 0M55 54q7-9 14 0" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />,
  <><circle cx="50" cy="50" r="13" fill="#fff" /><circle cx="50" cy="51" r="6.5" fill={INK} /></>,
  <><path d="M31 46l13 5M69 46l-13 5" stroke={INK} strokeWidth="4" strokeLinecap="round" /><circle cx="39" cy="56" r="4.5" fill={INK} /><circle cx="61" cy="56" r="4.5" fill={INK} /></>,
  <><circle cx="38" cy="52" r="6" fill={INK} /><path d="M55 52h14" stroke={INK} strokeWidth="4" strokeLinecap="round" /></>,
];
const MOUTHS = [
  <path d="M38 68q12 12 24 0" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />,
  <path d="M37 66h26q-2 15-13 15T37 66Z" fill={INK} />,
  <circle cx="50" cy="72" r="6" fill={INK} />,
  <path d="M40 72h20" stroke={INK} strokeWidth="4" strokeLinecap="round" />,
  <><path d="M38 67q12 11 24 0" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" /><path d="M45 72h10v6a5 5 0 0 1-10 0z" fill="#fb7185" /></>,
  <path d="M38 70q6-6 12 0t12 0" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />,
];
const EXTRAS = [
  null,
  <><path d="M50 24V9" stroke="#e2e8f0" strokeWidth="4" /><circle cx="50" cy="9" r="6" fill="#22d3ee" /></>,
  <path d="M32 27 29 8l12 10 9-14 9 14 12-10-3 19z" fill="#fbbf24" stroke="#b45309" strokeWidth="2" strokeLinejoin="round" />,
  <><path d="M17 58V50a33 33 0 0 1 66 0v8" fill="none" stroke="#e2e8f0" strokeWidth="6" /><rect x="9" y="50" width="14" height="22" rx="7" fill="#f472b6" /><rect x="77" y="50" width="14" height="22" rx="7" fill="#f472b6" /></>,
  <><circle cx="37" cy="52" r="12" fill="none" stroke="#f8fafc" strokeWidth="3.5" /><circle cx="63" cy="52" r="12" fill="none" stroke="#f8fafc" strokeWidth="3.5" /><path d="M49 52h2" stroke="#f8fafc" strokeWidth="3.5" /></>,
  <><path d="M24 33a27 22 0 0 1 52 0z" fill="#312e81" /><path d="M60 33h32q-3 8-20 6z" fill="#4c1d95" /></>,
];

export function Avatar({ avatar, size = 48, className = "" }: { avatar: A; size?: number; className?: string }) {
  const color = AVATAR_COLORS[avatar.color % AVATAR_COLORS.length];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={`shrink-0 ${className}`} role="img" aria-label="Avatar">
      <g fill={color} stroke={color}>{SHAPES[avatar.shape % 6]}</g>
      <ellipse cx="37" cy="38" rx="11" ry="6" fill="#fff" opacity=".22" transform="rotate(-30 37 38)" />
      {EYES[avatar.eyes % 6]}{MOUTHS[avatar.mouth % 6]}{EXTRAS[avatar.extra % 6]}
    </svg>
  );
}
