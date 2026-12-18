import { pathToFileURL } from "node:url";
import { migrate, pool, q, tx } from "./pool.ts";

type Row = [string, string[], string?]; // soru, seçenekler (ilki doğru), açıklama

const PACKS: { title: string; description: string; category: string; theme: number; time: number; questions: Row[] }[] = [
  {
    title: "Günlük Kelimeler: A1–A2", description: "Her gün karşına çıkan temel İngilizce kelimeler.", category: "Kelime", theme: 0, time: 20,
    questions: [
      ["“Library” ne demektir?", ["Kütüphane", "Kitapçı", "Okul", "Laboratuvar"], "Kitapçı “bookshop” olarak söylenir."],
      ["“Ucuz” kelimesinin İngilizcesi hangisi?", ["Cheap", "Chip", "Expensive", "Cheer"]],
      ["“Breakfast” hangi öğündür?", ["Kahvaltı", "Öğle yemeği", "Akşam yemeği", "Ara öğün"]],
      ["“Borrow” kelimesinin anlamı nedir?", ["Ödünç almak", "Ödünç vermek", "Satın almak", "Geri vermek"], "Ödünç vermek “lend” fiilidir."],
      ["Which one is a vegetable?", ["Spinach", "Peach", "Plum", "Cherry"], "Spinach: ıspanak."],
      ["“Tired” ne demektir?", ["Yorgun", "Aç", "Kızgın", "Heyecanlı"]],
      ["The opposite of “early” is ___.", ["late", "soon", "fast", "new"]],
      ["“Neighbour” ne anlama gelir?", ["Komşu", "Akraba", "Misafir", "Arkadaş"]],
    ],
  },
  {
    title: "Tenses Maratonu", description: "Simple, Continuous ve Perfect zamanları ayırt edebiliyor musun?", category: "Dil Bilgisi", theme: 1, time: 25,
    questions: [
      ["She ___ to school every day.", ["goes", "go", "going", "is go"], "Geniş zamanda he/she/it ile fiile -s/-es eklenir."],
      ["Look! It ___ .", ["is raining", "rains", "rained", "has rain"], "“Look!” şu anda olan bir eylemi gösterir."],
      ["I ___ him yesterday.", ["saw", "see", "have seen", "seeing"], "“Yesterday” Simple Past ister."],
      ["We ___ in Izmir since 2019.", ["have lived", "live", "lived", "are living"], "“Since” ile Present Perfect kullanılır."],
      ["By this time tomorrow, I ___ the report.", ["will have finished", "finish", "finished", "am finishing"], "Future Perfect."],
      ["While I ___ TV, the phone rang.", ["was watching", "watched", "watch", "have watched"], "Uzun süren eylem Past Continuous olur."],
      ["They ___ dinner when we arrived.", ["had already eaten", "already eat", "have already eaten", "will eat"], "Geçmişten de önceki eylem: Past Perfect."],
      ["___ you ever been to London?", ["Have", "Did", "Are", "Do"]],
    ],
  },
  {
    title: "Phrasal Verbs Arenası", description: "En sık kullanılan öbek fiiller.", category: "Kelime", theme: 2, time: 20,
    questions: [
      ["“Give up” ne demektir?", ["Vazgeçmek", "Vermek", "Ayağa kalkmak", "Teslim almak"]],
      ["Please ___ the lights when you leave.", ["turn off", "turn up", "turn into", "turn down"]],
      ["“Look after” ile en yakın anlamlı olan?", ["take care of", "search for", "look into", "wait for"]],
      ["I ___ an old friend at the mall.", ["ran into", "ran out", "ran over", "ran off"], "Run into: tesadüfen karşılaşmak."],
      ["The meeting was ___ until Friday.", ["put off", "put on", "put out", "put up"], "Put off: ertelemek."],
      ["“Run out of” ne anlama gelir?", ["Tükenmek / bitirmek", "Kaçmak", "Koşuya çıkmak", "Taşmak"]],
      ["Can you ___ this form, please?", ["fill in", "fill off", "full up", "file on"]],
    ],
  },
  {
    title: "Havalimanı ve Seyahat İngilizcesi", description: "Yolculukta işine yarayacak ifadeler.", category: "Günlük İngilizce", theme: 3, time: 20,
    questions: [
      ["“Boarding pass” nedir?", ["Uçuş kartı", "Pasaport", "Bagaj fişi", "Vize"]],
      ["“Your flight is delayed.” ne demek?", ["Uçuşunuz rötarlı.", "Uçuşunuz iptal.", "Uçuşunuz erken.", "Uçuşunuz dolu."]],
      ["Where do you collect your suitcase?", ["Baggage claim", "Check-in desk", "Departure gate", "Duty free"]],
      ["“Aisle seat” hangi koltuktur?", ["Koridor kenarı", "Cam kenarı", "Orta koltuk", "Ön sıra"]],
      ["How do you politely ask for the bill?", ["Could we have the bill, please?", "Give bill.", "I want money paper.", "Where is my pay?"]],
      ["“One-way ticket” ne demektir?", ["Tek yön bilet", "Gidiş-dönüş bilet", "Aktarmalı bilet", "Açık bilet"]],
    ],
  },
  {
    title: "Sınav Hazırlık: Bağlaçlar", description: "YDS / YÖKDİL tarzı bağlaç soruları.", category: "Sınav Hazırlık", theme: 4, time: 30,
    questions: [
      ["___ it was cold, we went for a walk.", ["Although", "Because", "Unless", "So"]],
      ["He studied hard; ___, he failed the exam.", ["however", "therefore", "moreover", "thus"]],
      ["You won't pass ___ you study.", ["unless", "if", "while", "since"], "Unless = if … not."],
      ["___ the heavy traffic, we arrived on time.", ["Despite", "Although", "Even though", "Whereas"], "Despite isim öbeği alır."],
      ["She saved money ___ she could buy a car.", ["so that", "in case of", "due to", "as if"]],
      ["The roads were icy; ___, schools were closed.", ["therefore", "nevertheless", "otherwise", "whereas"]],
    ],
  },
  {
    title: "Dünya Turu: Genel Kültür", description: "Karışık genel kültür soruları.", category: "Genel Kültür", theme: 5, time: 20,
    questions: [
      ["Güneş sisteminin en büyük gezegeni hangisidir?", ["Jüpiter", "Satürn", "Neptün", "Dünya"]],
      ["Japonya'nın başkenti neresidir?", ["Tokyo", "Kyoto", "Osaka", "Seul"]],
      ["Suyun kimyasal formülü nedir?", ["H₂O", "CO₂", "O₂", "NaCl"]],
      ["Mona Lisa tablosunu kim yapmıştır?", ["Leonardo da Vinci", "Michelangelo", "Raffaello", "Van Gogh"]],
      ["Hangisi bir programlama dili değildir?", ["HTTP", "Python", "Kotlin", "Rust"], "HTTP bir iletişim protokolüdür."],
      ["İstanbul Boğazı hangi iki denizi bağlar?", ["Karadeniz – Marmara", "Ege – Akdeniz", "Marmara – Ege", "Karadeniz – Hazar"]],
    ],
  },
];

/** Hazır soru paketlerini bir kez yükler (yinelenmez) */
export async function seed() {
  await tx(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(727274)");
    let owner = (await c.query("SELECT id FROM users WHERE username='performans'")).rows[0]?.id;
    if (owner) return;
    // Şifresiz sistem hesabı: giriş yapılamaz (password_hash geçersiz biçimde)
    owner = (await c.query("INSERT INTO users(username,password_hash,display_name,avatar) VALUES ('performans','00:00','İP Editör',$1) RETURNING id",
      [{ shape: 1, color: 0, eyes: 2, mouth: 1, extra: 3 }])).rows[0].id;
    for (const pack of PACKS) {
      const id = (await c.query("INSERT INTO quizzes(owner_id,title,description,category,theme,visibility,allow_copy) VALUES ($1,$2,$3,$4,$5,'public',true) RETURNING id",
        [owner, pack.title, pack.description, pack.category, pack.theme])).rows[0].id;
      for (const [i, [text, opts, explanation]] of pack.questions.entries()) {
        await c.query("INSERT INTO questions(quiz_id,position,text,options,time_limit,points,explanation) VALUES ($1,$2,$3,$4,$5,1000,$6)",
          [id, i, text, JSON.stringify(opts.map((t, k) => ({ text: t, correct: k === 0 }))), pack.time, explanation ?? ""]);
      }
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await migrate();
  await seed();
  console.log("Örnek paketler hazır:", (await q("SELECT count(*)::int AS n FROM quizzes"))[0].n);
  await pool.end();
}
