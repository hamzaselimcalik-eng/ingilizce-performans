// Cihaza özgü küçük tercihler (ses, hareket)
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* gizli sekme */ } };

export const prefs = {
  get sound() { return read("ip.sound") !== "0"; },
  set sound(v: boolean) { write("ip.sound", v ? "1" : "0"); },
  get calm() { return read("ip.calm") === "1"; },
  set calm(v: boolean) { write("ip.calm", v ? "1" : "0"); },
};

let ctx: AudioContext | null = null;
/** WebAudio ile üretilen kısa efektler; ses dosyası gerektirmez */
export function sfx(name: "correct" | "wrong" | "join" | "tick" | "win" | "tap") {
  if (!prefs.sound) return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    const notes: Record<typeof name, [number[], number, OscillatorType]> = {
      correct: [[523, 659, 784], 0.09, "triangle"], wrong: [[220, 165], 0.16, "sawtooth"],
      join: [[440, 660], 0.07, "sine"], tick: [[880], 0.05, "square"], tap: [[600], 0.04, "sine"],
      win: [[523, 659, 784, 1047, 784, 1047], 0.13, "triangle"],
    };
    const [freqs, len, type] = notes[name];
    freqs.forEach((f, i) => {
      const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + i * len;
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(name === "tick" ? 0.03 : 0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + len * 1.6);
      o.connect(g).connect(ctx!.destination);
      o.start(t); o.stop(t + len * 1.7);
    });
  } catch { /* ses desteklenmiyor */ }
}
