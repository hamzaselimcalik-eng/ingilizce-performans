import type { Avatar, Feedback, Joker } from "../../../shared/types.ts";

export interface Profile { id: string; name: string; avatar: Avatar; level: number }

export interface Answer { choice: number; at: number; correct: boolean; points: number }

export class Player {
  score = 0; delta = 0; streak = 0; bestStreak = 0; correct = 0; answered = 0;
  times: number[] = [];
  lives = 0; eliminated = false; outRound = 0;
  answer: Answer | null = null;
  jokers: Joker[] = []; activeJokers: Joker[] = []; hidden: number[] = [];
  // Kendi hızında modlar
  pos = 0; done = false; frozenUntil = 0; feedback: Feedback | null = null; shownAt = 0;
  team = -1;
  disconnectedAt: number | null = null;
  id: string; name: string; avatar: Avatar; level: number;

  constructor(p: Profile) {
    this.id = p.id; this.name = p.name; this.avatar = p.avatar; this.level = p.level;
  }

  reset(lives: number, jokers: Joker[]) {
    Object.assign(this, {
      score: 0, delta: 0, streak: 0, bestStreak: 0, correct: 0, answered: 0, times: [],
      lives, eliminated: false, outRound: 0, answer: null,
      jokers: [...jokers], activeJokers: [], hidden: [],
      pos: 0, done: false, frozenUntil: 0, feedback: null, shownAt: 0,
    });
  }

  record(correct: boolean, ms: number) {
    this.answered++;
    this.times.push(ms);
    if (correct) {
      this.correct++;
      this.bestStreak = Math.max(this.bestStreak, ++this.streak);
    }
  }
}
