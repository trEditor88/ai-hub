// 쌓인 눈(울트라): 건물·나무 그림마다 '눈이 앉는 자리'만 담은 덧그림을 한 번 만들어 두고, 쌓인 정도만큼 투명도를 달리해 얹는다
//  건물: 그림을 그릴 때 적어 둔 면의 순서(sp.ups)를 되짚어 윗면은 칠하고, 그 앞을 가리는 벽은 지운다
//  나무: 빛을 받는 위쪽 잎일수록 눈이 많이 앉는다
import { TW, TH } from './config.js';
import { NIGHT_TINT } from './sprites.js';
import { textures } from './gfx.js';

const MAXS = 3; // 덧그림 해상도 상한(배율). 눈은 가장자리가 부드러워 건물 그림만큼 선명할 필요가 없다
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const LOT = 'rgba(232,238,246,0.80)', TOP = ['rgba(246,249,253,0.95)', 'rgba(222,230,242,0.92)']; // 0=밝은 면 1=그늘진 비탈
const leaves = new WeakMap(); // 나무 그림 → 눈 그림

// 잎 그림에서 밝고 높은 곳만 희게 남긴다
function leafSnow(src) {
  let out = leaves.get(src);
  if (out) return out;
  const w = src.width, h = src.height;
  out = mk(w, h);
  const g = out.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 0, 0);
  const im = g.getImageData(0, 0, w, h), d = im.data;
  let y0 = h, y1 = 0, sum = 0, n = 0;
  for (let k = 3, i = 0; k < d.length; k += 4, i++) if (d[k] > 60) { const y = (i / w) | 0; if (y < y0) y0 = y; if (y > y1) y1 = y; sum += d[k - 2]; n++; }
  const mean = n ? sum / n : 1, span = Math.max(1, y1 - y0);
  for (let k = 0, i = 0; k < d.length; k += 4, i++) {
    if (!d[k + 3]) continue;
    const l = Math.max(0, Math.min(1, (d[k + 1] / mean - 0.72) / 0.55)), t = 1 - (((i / w) | 0) - y0) / span; // t: 1=꼭대기 0=밑동
    const a = l * Math.max(0, Math.min(1, 0.25 + t * 1.1)) * (t < 0.12 ? 0 : 1);
    d[k] = 236 + l * 12; d[k + 1] = 241 + l * 9; d[k + 2] = 249; d[k + 3] *= a * 0.95;
  }
  g.putImageData(im, 0, 0);
  leaves.set(src, out);
  return out;
}

function path(g, q) { g.beginPath(); g.moveTo(q[0][0], q[0][1]); for (let k = 1; k < q.length; k++) g.lineTo(q[k][0], q[k][1]); g.closePath(); }

function bakeBuilding(sp, bw, bh) {
  const s = Math.min(MAXS, sp.scale), c = mk(sp.cw * s, sp.ch * s), g = c.getContext('2d');
  g.scale(s, s);
  const P = (x, y) => [(x - y) * TW / 2 + sp.ox, (x + y) * TH / 2 + sp.oy];
  path(g, [P(0, 0), P(bw, 0), P(bw, bh), P(0, bh)]); g.fillStyle = LOT; g.fill();
  // 상자 기록만 남기고 따로 그린 건물(시설): 벽에 대지의 눈이 비치지 않게 그 자리를 먼저 비운다
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
  for (const [x0, y0, x1, y1, z] of sp.boxes) {
    if (z <= 6) continue;
    const up = ([x, y]) => [x, y - z];
    g.globalAlpha = z < 30 && (x1 - x0) * (y1 - y0) > bw * bh * 0.6 ? 0.45 : 1; // 놀이공원처럼 대지 전체를 뭉뚱그린 상자는 마당이 섞여 있다
    path(g, [P(x0, y1), P(x1, y1), P(x1, y0), up(P(x1, y0)), up(P(x0, y0)), up(P(x0, y1))]); g.fill();
  }
  g.globalAlpha = 1;
  for (const u of sp.ups || []) {
    if (u.img) { // 대지 안의 나무
      g.globalCompositeOperation = 'destination-out'; g.drawImage(u.img, u.x, u.y, u.w, u.h);
      g.globalCompositeOperation = 'source-over'; g.drawImage(leafSnow(u.img), u.x, u.y, u.w, u.h);
      continue;
    }
    path(g, u.q);
    if (u.up < 0) { g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; } else { g.globalCompositeOperation = 'source-over'; g.fillStyle = TOP[u.up]; }
    g.fill();
  }
  // 바람에 쓸린 옅은 얼룩, 그다음 건물 그림 밖으로 나간 부분을 잘라 낸다
  g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.10; g.fillStyle = g.createPattern(textures().ground, 'repeat'); g.fillRect(0, 0, sp.cw, sp.ch);
  g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(sp.canvas, 0, 0, sp.cw, sp.ch);
  // 상자로 기록되지 않은 둥근 지붕·탑도 위쪽 가장자리에는 눈이 얇게 앉는다
  const e = mk(sp.cw * s, sp.ch * s), t = e.getContext('2d'); t.scale(s, s);
  t.drawImage(sp.canvas, 0, 0, sp.cw, sp.ch);
  t.globalCompositeOperation = 'destination-out'; t.drawImage(sp.canvas, 0, 1.3, sp.cw, sp.ch);
  t.globalCompositeOperation = 'source-in'; t.fillStyle = 'rgba(244,248,253,0.85)'; t.fillRect(0, 0, sp.cw, sp.ch);
  g.globalCompositeOperation = 'source-over'; g.drawImage(e, 0, 0, sp.cw, sp.ch);
  return c;
}

// { day, night } 덧그림. night 는 밤 색조를 곱한 것
export function snowSprite(sp, tree) {
  if (sp.snow && sp.snow.of === sp.canvas) return sp.snow;
  let bw = 1, bh = 1;
  if (!tree) { bh = Math.round(sp.ox * 2 / TW); bw = Math.round(sp.cw * 2 / TW) - bh; } // make() 의 캔버스 크기에서 칸 수를 되돌린다
  const day = tree ? leafSnow(sp.canvas) : bakeBuilding(sp, bw, bh);
  return (sp.snow = { of: sp.canvas, day, night: null });
}
export function snowNight(sn) {
  if (sn.night) return sn.night;
  const c = mk(sn.day.width, sn.day.height), g = c.getContext('2d');
  g.drawImage(sn.day, 0, 0);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${NIGHT_TINT})`; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(sn.day, 0, 0);
  return (sn.night = c);
}
