// Bruitages synthétisés (pas de fichiers audio à fournir).
let ctx;
const ac = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());

function tone(freq, dur = 0.15, { type = 'sine', vol = 0.18, delay = 0, slide = 0 } = {}) {
  try {
    const a = ac();
    const t = a.currentTime + delay;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  } catch {}
}

export const sfx = {
  tick: () => tone(880, 0.08, { type: 'triangle', vol: 0.12 }),
  wordOk: () => tone(1046, 0.12, { type: 'triangle', vol: 0.15 }),
  wordKo: () => tone(196, 0.18, { type: 'sawtooth', vol: 0.1 }),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, { type: 'triangle', delay: i * 0.11, vol: 0.2 })),
  lose: () => { tone(220, 0.5, { type: 'sawtooth', vol: 0.12, slide: 0.5 }); tone(165, 0.6, { type: 'square', vol: 0.06, delay: 0.1, slide: 0.5 }); },
  jingle: () => [392, 523, 659, 784, 659, 784].forEach((f, i) => tone(f, 0.18, { type: 'square', vol: 0.07, delay: i * 0.09 })),
  jackpot: () => { for (let i = 0; i < 12; i++) tone(523 * Math.pow(2, (i % 6) / 6), 0.2, { type: 'triangle', delay: i * 0.08, vol: 0.15 }); },
  lock: () => { tone(330, 0.1, { type: 'square', vol: 0.1 }); tone(495, 0.15, { type: 'square', vol: 0.1, delay: 0.1 }); },
};
