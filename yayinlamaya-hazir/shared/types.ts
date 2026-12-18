// İstemci ve sunucunun ortak sözleşmesi.
export const MODES = ["classic", "race", "team", "elimination", "survival", "free", "friends"] as const;
export type GameMode = (typeof MODES)[number];
/** Her oyuncunun kendi hızında ilerlediği modlar */
export const SELF_PACED: GameMode[] = ["race", "free"];
export const MIN_PLAYERS: Record<GameMode, number> = {
  classic: 1, race: 1, team: 2, elimination: 2, survival: 1, free: 1, friends: 1,
};
export type Joker = "fifty" | "double" | "shield";
export const REACTIONS = ["clap", "fire", "heart", "laugh", "wow"] as const;
export type Reaction = (typeof REACTIONS)[number];

export interface Avatar { shape: number; color: number; eyes: number; mouth: number; extra: number }

export interface RoomSettings {
  isPublic: boolean;
  password: string;
  maxPlayers: number;
  hostPlays: boolean;
  autoAdvance: boolean;
  shuffleQuestions: boolean;
  shuffleAnswers: boolean;
  raceSeconds: number;
  teamCount: number;
  lives: number;
}

export type Phase = "lobby" | "countdown" | "intro" | "question" | "reveal" | "leaderboard" | "running" | "finished";

export interface PlayerView {
  id: string; name: string; avatar: Avatar; level: number;
  score: number; delta: number; rank: number; streak: number; correct: number;
  connected: boolean; isHost: boolean; team: number; lives: number;
  eliminated: boolean; answered: boolean; progress: number; done: boolean;
}
export interface TeamView { id: number; name: string; color: string; score: number; size: number }

export interface QuestionView {
  index: number; total: number; text: string; options: string[];
  imageUrl: string | null; videoUrl: string | null;
  timeLimit: number; points: number; startsAt: number; endsAt: number | null;
}
export interface Feedback {
  index: number; correct: boolean; answered: boolean; choice: number | null;
  correctOptions: number[]; points: number; explanation: string;
}
export interface YouView {
  answered: boolean; choice: number | null;
  jokers: Joker[]; activeJokers: Joker[]; hidden: number[];
  frozenUntil: number; lives: number; eliminated: boolean; done: boolean;
  feedback: Feedback | null;
}
export interface ResultRow {
  id: string; name: string; avatar: Avatar; score: number; rank: number; team: number;
  correct: number; answered: number; bestStreak: number; avgMs: number; eliminated: boolean;
}
export interface Results {
  ranking: ResultRow[];
  teams: TeamView[];
  totalQuestions: number;
  you: { xp: number; levelBefore: number; levelAfter: number; achievements: string[] } | null;
}
export interface Snapshot {
  code: string; mode: GameMode; phase: Phase; serverNow: number; phaseEndsAt: number | null;
  quiz: { id: string; title: string; total: number };
  hostId: string; youId: string; isHost: boolean; isPlaying: boolean;
  settings: Omit<RoomSettings, "password"> & { hasPassword: boolean };
  players: PlayerView[];
  teams: TeamView[];
  question: QuestionView | null;
  answeredCount: number; eligibleCount: number;
  you: YouView | null;
  reveal: { correctOptions: number[]; distribution: number[]; explanation: string; eliminatedNow: string[] } | null;
  results: Results | null;
}

export interface QuestionDraft {
  id?: string;
  text: string;
  options: { text: string; correct: boolean }[];
  timeLimit: number;
  points: number;
  imageId: string | null;
  videoUrl: string | null;
  explanation: string;
}
export const CATEGORIES = ["Kelime", "Dil Bilgisi", "Okuma", "Günlük İngilizce", "Sınav Hazırlık", "Genel Kültür", "Bilim", "Diğer"] as const;
export type Visibility = "private" | "unlisted" | "public";
export interface QuizSummary {
  id: string; title: string; description: string; category: string; theme: number;
  visibility: Visibility; allowCopy: boolean; plays: number; questionCount: number;
  ownerId: string; ownerName: string; isOwner: boolean; favorite: boolean; updatedAt: string;
}
export interface Me {
  id: string; displayName: string; username: string | null; email: string | null;
  isGuest: boolean; avatar: Avatar; xp: number; level: number; levelXp: number; nextLevelXp: number;
}

export const ACHIEVEMENTS: Record<string, { title: string; desc: string }> = {
  first_game: { title: "İlk Adım", desc: "İlk oyununu tamamla" },
  first_win: { title: "Zirveyle Tanışma", desc: "Rakiplerin olduğu bir oyunu kazan" },
  wins_10: { title: "Seri Şampiyon", desc: "10 oyun kazan" },
  perfect: { title: "Kusursuz", desc: "En az 5 soruluk oyunda tüm soruları doğru bil" },
  streak_5: { title: "Ateş Aldı", desc: "Art arda 5 doğru cevap ver" },
  streak_10: { title: "Durdurulamaz", desc: "Art arda 10 doğru cevap ver" },
  speedster: { title: "Şimşek", desc: "2 saniyenin altında doğru cevap ver" },
  games_10: { title: "Müdavim", desc: "10 oyun tamamla" },
  games_50: { title: "Efsane Oyuncu", desc: "50 oyun tamamla" },
  creator: { title: "Soru Ustası", desc: "En az 5 soruluk bir paket yayınla" },
  survivor: { title: "Hayatta Kalan", desc: "Hayatta kalma modunu rakiplere karşı kazan" },
  last_standing: { title: "Son Kale", desc: "Eleme modunu kazan" },
  team_player: { title: "Takım Ruhu", desc: "Takım savaşını kazan" },
  full_house: { title: "Kalabalık Sahne", desc: "5 veya daha fazla oyunculu oyuna katıl" },
  level_5: { title: "Yükselen Yıldız", desc: "5. seviyeye ulaş" },
  level_10: { title: "Usta", desc: "10. seviyeye ulaş" },
};

/** n. seviyeye ulaşmak için gereken toplam XP */
export const xpForLevel = (n: number) => 50 * (n - 1) * n;
export const levelFromXp = (xp: number) => Math.floor((1 + Math.sqrt(1 + (8 * xp) / 100)) / 2);
