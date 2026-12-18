/** Modlara özgü puanlama, eleme, bitiş ve sıralama kuralları */
import type { GameMode } from "../../../shared/types.ts";
import type { Player } from "./player.ts";

/** Senkron modlarda doğru cevap puanı: hız (en az %50) + seri bonusu */
export function syncedPoints(base: number, remaining: number, streak: number) {
  const speed = 0.5 + 0.5 * Math.min(1, Math.max(0, remaining));
  const streakBonus = Math.min(Math.max(streak - 1, 0), 5) * 0.1;
  return Math.round(base * (speed + streakBonus));
}
/** Zamana karşı: hız yerine kombo çarpanı */
export const racePoints = (base: number, streak: number) => Math.round(base * (1 + Math.min(streak - 1, 8) * 0.15));

/** Hayatta kalmada süre her turda %6 kısalır (en az %55) */
export const survivalTimeFactor = (round: number) => Math.max(0.55, 1 - round * 0.06);

/**
 * Eleme: yanlış/boş cevaplayanlar elenir. Herkes doğruysa en yavaş olan elenir.
 * Herkes yanlışsa kimse elenmez.
 */
export function pickEliminated(alive: Player[]): Player[] {
  if (alive.length < 2) return [];
  const wrong = alive.filter((p) => !p.answer?.correct);
  if (wrong.length === alive.length) return [];
  if (wrong.length) return wrong;
  return [alive.reduce((a, b) => (b.answer!.at > a.answer!.at ? b : a))];
}

export function compare(mode: GameMode) {
  return (a: Player, b: Player) => {
    if (mode === "elimination" || mode === "survival") {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (a.eliminated && a.outRound !== b.outRound) return b.outRound - a.outRound;
      if (mode === "survival" && a.lives !== b.lives) return b.lives - a.lives;
    }
    return b.score - a.score || b.correct - a.correct;
  };
}

export function ranked(mode: GameMode, players: Player[]) {
  const cmp = compare(mode);
  const list = [...players].sort(cmp);
  const ranks = new Map<string, number>();
  list.forEach((p, i) => ranks.set(p.id, i > 0 && cmp(list[i - 1], p) === 0 ? ranks.get(list[i - 1].id)! : i + 1));
  return { list, ranks };
}
