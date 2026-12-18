import type { GameMode } from "../../../shared/types.ts";
import type { IconName } from "../components/icons.tsx";

export const MODE_INFO: Record<GameMode, { title: string; tag: string; desc: string; icon: IconName; color: string; rules: string[] }> = {
  classic: { title: "Klasik", tag: "Herkes aynı anda", desc: "Hızlı ve doğru cevap daha çok puan getirir.", icon: "quiz", color: "#8b5cf6",
    rules: ["Hız puanı artırır", "Art arda doğrular seri bonusu verir"] },
  race: { title: "Zamana Karşı", tag: "Kendi hızında", desc: "Süre bitmeden olabildiğince çok soru çöz.", icon: "clock", color: "#22d3ee",
    rules: ["Kombo çarpanı büyür", "Yanlışta kısa süre donarsın"] },
  team: { title: "Takım Savaşı", tag: "En az 2 oyuncu", desc: "Takımın ortalama puanı yarışı belirler.", icon: "swords", color: "#f472b6",
    rules: ["2–4 takım", "Takımca doğru: herkese +200"] },
  elimination: { title: "Eleme", tag: "En az 2 oyuncu", desc: "Yanlış yapan elenir. Son kalan kazanır.", icon: "skull", color: "#fb923c",
    rules: ["Herkes doğruysa en yavaş elenir", "Herkes yanlışsa kimse elenmez"] },
  survival: { title: "Hayatta Kalma", tag: "Canını koru", desc: "Her hata bir can götürür, süre giderek kısalır.", icon: "heart", color: "#fb7185",
    rules: ["1–5 can", "Her turda daha az süre"] },
  free: { title: "Serbest Oyun", tag: "Baskısız pratik", desc: "Süre yok. Cevapla, açıklamayı oku, ilerle.", icon: "leaf", color: "#a3e635",
    rules: ["Tek başına oynanabilir", "Her cevaptan sonra açıklama"] },
  friends: { title: "Arkadaşlarla Özel", tag: "Jokerli", desc: "Gizli oda, davet bağlantısı ve joker güçleri.", icon: "users", color: "#fbbf24",
    rules: ["50:50, Çift Puan, Kalkan", "Oda listede görünmez"] },
};
export const THEMES = [
  "from-violet-600 to-indigo-900", "from-cyan-500 to-blue-900", "from-pink-500 to-purple-900",
  "from-emerald-500 to-teal-900", "from-amber-500 to-rose-900", "from-fuchsia-500 to-indigo-900",
];
