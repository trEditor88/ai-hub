// 소리는 전부 그 자리에서 만든다(파일 없음)
let c, out, noise, muted = false;
export const mute = v => { muted = v; if (out) out.gain.value = v ? 0 : .8; };
export function wake() {
  try {
    if (c) return void c.resume(); c = new (window.AudioContext || window.webkitAudioContext)(); out = c.createGain(); out.gain.value = muted ? 0 : .8; out.connect(c.destination);
    noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; c.resume();
  } catch { c = null; }
}
const tone = (f, v, len, at = 0, type = 'sine') => { if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + .05); };
const hiss = (f, v, len, at = 0, q = .8) => { if (!c) return; const t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * .5); s.stop(t + len + .02); };
export const found = i => { hiss(3200, .12, .16); hiss(2600, .1, .2, .1); [0, 4, 7].forEach((k, j) => tone(523 * 2 ** ((k + [0, 4, 9][i % 3]) / 12), .13, .5, j * .07, 'triangle')); }; // 연필로 동그라미 긋는 소리 + 찾을수록 올라가는 음
export const miss = () => { tone(150, .3, .14); tone(118, .25, .2, .07); };
export const hint = () => [1175, 1568].forEach((f, i) => tone(f, .08, .4, i * .12));
export const page = () => { hiss(1800, .22, .22, 0, .5); hiss(3400, .14, .16, .08, .5); };
export const stamp = () => { tone(82, .6, .16); hiss(420, .5, .08); };
export const tick = () => hiss(4200, .12, .03, 0, 4);
export const bell = (at = 0) => [659, 523, 587, 392].forEach((f, i) => { tone(f, .16, 1.1, at + i * .42); tone(f * 2, .05, .7, at + i * .42); }); // 딩동댕동
