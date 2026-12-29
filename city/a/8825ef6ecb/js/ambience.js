// 도시 소리. 녹음 파일 없이 WebAudio 로 만든다. 보고 있는 자리와 높이에서 들릴 만한 것만 들린다.
//  · 계속 깔리는 소리: 차 소리, 멀리서 웅웅대는 도시, 바람, 물가, 비, 공장
//  · 가끔 나는 소리: 새(낮)·풀벌레(밤), 경적, 기차, 비행기, 뱃고동, 사이렌, 천둥
import { W, H } from './config.js';

const KEY = 'gridopolis.amb', clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rnd = (a, b) => a + Math.random() * (b - a);
export class Ambience {
  constructor(app) { this.app = app; this.t = 0; this.level = {}; this.next = { bird: 3, bug: 1, horn: 6, plane: 0, ship: 20, train: 0, siren: 0 }; try { const v = +(localStorage.getItem(KEY) ?? 60); this.vol = v >= 0 && v <= 100 ? v : 60; } catch { this.vol = 60; } }
  setVolume(v) { this.vol = clamp(v, 0, 100); try { localStorage.setItem(KEY, String(this.vol)); } catch { /* 저장 못 함 */ } }

  // 소리는 사용자가 한 번 누른 뒤에만 켤 수 있다 (브라우저 규칙)
  start() {
    if (this.ac || !this.app.unlocked) return;
    try {
      const ac = (this.app.ac = this.app.ac || new (window.AudioContext || window.webkitAudioContext)()); this.ac = ac;
      const lim = ac.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; this.out = ac.createGain(); this.out.gain.value = 0; this.out.connect(lim).connect(ac.destination); this.bus = lim;
      const n = ac.sampleRate * 5, mk = (brown) => { const b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (brown) { l = (l + 0.03 * w) / 1.03; d[i] = l * 4.5; } else d[i] = w; } for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); } return b; };
      this.white = mk(false); this.brown = mk(true);
      const layer = (name, buf, chain, rate = 1) => { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; s.loop = true; s.loopEnd = 5 - 4000 / ac.sampleRate; s.playbackRate.value = rate; let x = s; for (const [type, f, q] of chain) { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q ?? 0.7; x.connect(b); x = b; } g.gain.value = 0; x.connect(g).connect(this.out); s.start(0, Math.random() * 4); return (this.level[name] = { g, f: x, v: 0 }); };
      layer('road', this.brown, [['highpass', 70], ['lowpass', 620, 0.4]]); // 구르는 바퀴
      layer('tyre', this.white, [['bandpass', 900, 0.6]], 0.7);
      layer('hum', this.brown, [['lowpass', 130]], 0.8);                     // 멀리서 뭉개진 도시
      layer('wind', this.white, [['bandpass', 340, 1.1]], 0.6);
      layer('water', this.white, [['lowpass', 850, 0.3]], 0.5);
      layer('rain', this.white, [['highpass', 1500, 0.3], ['lowpass', 7500, 0.3]]);
      layer('plant', this.brown, [['bandpass', 118, 6]]);
    } catch { this.ac = null; this.dead = true; }
  }

  // 듣는 자리: 땅의 어디를 얼마나 높은 데서 보고 있나 (타일)
  ear() {
    const v = this.app.v3d, R = this.app.renderer;
    if (v && v.on) return { x: v.cam.x, z: v.cam.z, h: Math.max(1, v.cam.dist * Math.sin(v.cam.pitch) + v.cam.y), d: v.cam.dist, yaw: v.cam.yaw };
    const a = R.cam.x / 32, b = R.cam.y / 16, d = R.cw / R.cam.z / 45.25; return { x: (a + b) / 2, z: (b - a) / 2, h: d * 0.45, d: d * 0.8, yaw: Math.PI / 4 };
  }
  // 한 자리에서 나는 소리의 크기와 좌우
  at(e, x, z, reach) { const dx = x - e.x, dz = z - e.z, l = Math.hypot(dx, dz, e.h * 0.8), side = (dx * Math.sin(e.yaw) - dz * Math.cos(e.yaw)) / Math.max(2, l); return { k: clamp(1 - l / reach, 0, 1) ** 2, pan: clamp(side, -0.8, 0.8) }; }

  update(dt) {
    if (this.dead || (this.t += dt) < 0.2) return;
    const step = this.t; this.t = 0; const app = this.app, home = !document.getElementById('start').classList.contains('hidden'), quiet = app.muted || home || !this.vol || document.hidden || !app.game;
    if (!this.ac) { if (quiet) return; this.start(); if (!this.ac) return; }
    const ac = this.ac, now = ac.currentTime; if (ac.state === 'suspended' && !quiet) ac.resume();
    this.out.gain.setTargetAtTime(quiet ? 0 : (this.vol / 100) ** 1.5 * 0.9, now, quiet ? 0.12 : 0.5);
    if (quiet) return;
    const R = app.renderer, w = R.world, e = this.ear(), go = app.speed > 0 ? 1 : 0.25, fx = (app.v3d && app.v3d.on) || R.q.fx, wx = fx ? R.wx : { rain: 0, snow: 0, wet: 0, cloud: 0.2, fog: 0 }, night = R.tod > 0.76 && R.tod < 0.98;
    // 둘레에 무엇이 있나
    const r = clamp(Math.ceil(e.d * 0.55), 4, 16); let tree = 0, water = 0, plant = 0, built = 0, all = 0;
    for (let y = Math.max(0, (e.z - r) | 0); y <= Math.min(H - 1, e.z + r); y += r > 9 ? 2 : 1) for (let x = Math.max(0, (e.x - r) | 0); x <= Math.min(W - 1, e.x + r); x += r > 9 ? 2 : 1) { const i = x + y * W, k = 1 / (1 + ((x - e.x) ** 2 + (y - e.z) ** 2) / 12); all += k; if (w.terrain[i] === 1 && !w.road[i]) water += k; if (w.tree[i]) tree += k; if (w.bld[i]) { built += k; if (w.zone[i] === 3) plant += k; } }
    all = all || 1; tree /= all; water /= all; plant /= all; built /= all;
    let cars = 0, big = 0; for (const c of R.cars) { const l2 = ((c.i % W) + 0.5 - e.x) ** 2 + (((c.i / W) | 0) + 0.5 - e.z) ** 2; cars += (Math.min(c.v, 1.6) + 0.12) / (1 + l2 / 9); if (c.v < 0.05 && c.stuck > 5) big++; }
    const near = 1 / (1 + (e.h / 9) ** 1.5), far = 1 - 1 / (1 + (e.h / 16) ** 2), hush = 1 - 0.55 * Math.min(1, (R.wx.cover || 0) * (fx ? 1 : 0)), pop = Math.min(1, app.game.stats.pop / 30000); // 눈이 쌓이면 조용해진다
    const set = (n, v, f) => { const q = this.level[n]; q.v = v; q.g.gain.setTargetAtTime(v, now, 0.7); if (f) q.f.frequency.setTargetAtTime(f, now, 1.2); };
    const roll = Math.min(1, cars / 7) ** 0.8 * near * go * hush;
    set('road', roll * 0.32); set('tyre', roll * (0.03 + 0.1 * wx.wet)); // 젖은 길은 쏴 하는 소리가 커진다
    set('hum', (0.1 + 0.4 * far) * (0.25 + 0.75 * pop) * Math.min(1, built * 2 + 0.2) * hush * (night ? 0.6 : 1));
    const gust = 0.6 + 0.4 * Math.sin(now * 0.21) * Math.sin(now * 0.083 + 1); set('wind', (0.035 + 0.16 * clamp(e.h / 60, 0, 1) + 0.12 * wx.rain + 0.1 * wx.snow) * gust, 260 + 260 * gust);
    set('water', Math.min(1, water * 2.2) * near * 0.24 * (0.55 + 0.45 * Math.sin(now * 0.9) * Math.sin(now * 0.37)));
    set('rain', wx.rain * 0.24 * (0.55 + 0.45 * near)); set('plant', Math.min(1, plant * 2.5) * near * 0.5 * go);
    if (app.speed === 0) return;
    // 가끔 나는 소리
    const N = this.next; for (const k in N) N[k] -= step;
    if (N.bird < 0) { N.bird = rnd(1.2, 6); if (!night && wx.rain < 0.1 && wx.snow < 0.1 && Math.random() < tree * 3 + 0.08) this.bird(0.07 * near * Math.min(1, tree * 3 + 0.25)); }
    if (N.bug < 0) { N.bug = rnd(0.9, 2.4); if (night && wx.rain < 0.1 && (R.wx.cover || 0) < 0.1 && tree > 0.04) this.cricket(0.016 * near * Math.min(1, tree * 4)); }
    if (N.horn < 0) { N.horn = rnd(5, 16); if (cars > 1.5 && Math.random() < 0.25 + Math.min(0.5, big * 0.08)) this.horn(0.05 * near * hush); }
    if (N.train < 0) for (const l of R.trains.carsByTile(null).values()) { const c = l[0], q = this.at(e, c.x, c.y, 11); if (q.k > 0.03) { N.train = 0.95; this.rails(q.k * 0.4, q.pan); if (c.kind === 2 && Math.random() < 0.05) this.trainHorn(q.k * 0.09, q.pan); break; } }
    if (N.plane < 0) for (const f of R.movers.flights) { const m = f.seen || (f.seen = {}); if (m.done || !f.ap) continue; const q = this.at(e, f.ap.x + 2, f.ap.y + 1, 26); m.done = true; if (q.k > 0.02) { N.plane = 5; this.jet(q.k * 0.5, q.pan); break; } }
    if (N.ship < 0) { N.ship = rnd(25, 60); for (const f of R.movers.fleets.values()) { const s = f.ships[0], q = s && this.at(e, s.x, s.y, 20); if (q && q.k > 0.04) { this.shipHorn(q.k * 0.14, q.pan); break; } } }
    if (N.siren < 0) for (const u of R.emergency.units) { if (!u.siren || u.wait > 0) continue; const p = R.emergency.pose(u), q = this.at(e, p.x, p.y, 24); if (q.k > 0.03) { N.siren = 1.36; this.siren(q.k * 0.07, q.pan); break; } }
  }

  // ── 소리 하나씩 ── (모두 저절로 끝나고 사라진다)
  voice(vol, pan, len, a = 0.01) { const ac = this.ac, g = ac.createGain(), p = ac.createStereoPanner(), t = ac.currentTime + 0.02; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + a); g.gain.setValueAtTime(Math.max(0.0002, vol), t + Math.max(a, len * 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, t + len); p.pan.value = pan; g.connect(p).connect(this.out); return { g, t, end: t + len + 0.05 }; }
  osc(v, type, f, to) { const o = this.ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, v.t); if (to) for (const [x, y] of to) o.frequency.linearRampToValueAtTime(y, v.t + x); o.connect(v.g); o.start(v.t); o.stop(v.end); return o; }
  hiss(v, buf, type, f0, f1, q = 0.8) { const s = this.ac.createBufferSource(), b = this.ac.createBiquadFilter(); s.buffer = buf; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, v.t); if (f1) b.frequency.exponentialRampToValueAtTime(f1, v.end); s.connect(b).connect(v.g); s.start(v.t, Math.random() * 4); s.stop(v.end); return b; }
  bird(k) { const pan = rnd(-0.7, 0.7), f = rnd(2300, 4300), n = 2 + ((Math.random() * 4) | 0), up = Math.random() < 0.5 ? 1.25 : 0.78; for (let i = 0; i < n; i++) setTimeout(() => this.ac && this.osc(this.voice(k * rnd(0.6, 1), pan, 0.09, 0.012), 'sine', f, [[0.04, f * up], [0.09, f * rnd(0.85, 1.1)]]), i * rnd(95, 150)); }
  cricket(k) { const pan = rnd(-0.8, 0.8), f = rnd(3900, 4700); for (let i = 0; i < 3; i++) setTimeout(() => this.ac && this.osc(this.voice(k, pan, 0.045, 0.008), 'sine', f), i * 62); }
  horn(k) { const f = rnd(330, 430), pan = rnd(-0.7, 0.7), one = (len, d) => setTimeout(() => { if (!this.ac) return; const v = this.voice(k, pan, len, 0.015); const b = this.ac.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = 1500; const g = v.g; v.g = b; b.connect(g); this.osc(v, 'sawtooth', f); this.osc(v, 'sawtooth', f * 1.26); }, d); if (Math.random() < 0.5) one(0.32, 0); else { one(0.12, 0); one(0.22, 190); } }
  rails(k, pan) { for (const d of [0, 120, 480, 600]) setTimeout(() => this.ac && this.hiss(this.voice(k, pan, 0.075, 0.004), this.brown, 'bandpass', 420, 180, 1.4), d); this.hiss(this.voice(k * 0.35, pan, 1.3, 0.25), this.brown, 'bandpass', 210, 0, 0.8); }
  trainHorn(k, pan) { const v = this.voice(k, pan, 1.5, 0.08); for (const f of [311, 370, 466]) this.osc(v, 'triangle', f); }
  jet(k, pan) { const v = this.voice(k, pan, 9, 3); this.hiss(v, this.white, 'lowpass', 900, 220, 0.5); this.hiss(v, this.brown, 'lowpass', 300, 120, 0.7); }
  shipHorn(k, pan) { const v = this.voice(k, pan, 2.4, 0.25); this.osc(v, 'triangle', 92); this.osc(v, 'triangle', 138.6); }
  siren(k, pan) { const v = this.voice(k, pan, 1.4, 0.05); this.osc(v, 'triangle', 640, [[0.7, 1180], [1.4, 640]]); }
  thunder(k = 1) { if (!this.ac || this.app.muted || !this.vol) return; setTimeout(() => { if (!this.ac) return; const pan = rnd(-0.6, 0.6); this.hiss(this.voice(0.5 * k, pan, 0.5, 0.01), this.white, 'lowpass', 1800, 200, 0.4); this.hiss(this.voice(0.9 * k, pan, rnd(3, 5), 0.12), this.brown, 'lowpass', 260, 60, 0.5); }, rnd(300, 1900)); }
}
