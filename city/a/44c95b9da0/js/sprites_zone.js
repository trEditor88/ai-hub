// 구역 건물의 여러 칸짜리 모형과 한국 동네에 흔한 한 칸 건물, 그리고 공사장
//  · 좌표는 앞면(길 쪽)이 +y 인 기준. 옆으로 돌려 세우는 것은 sprites.js make 의 flip, 3D 는 v3d_mesh.js 가 한다
//  · 상(detail 3) 이상은 기업 건물과 같은 도구(sprites_corp.js kit)로 그리고, 그 아래는 상자와 창만 그린다
import { mulberry32 } from './world.js';
import { props } from './sprites_facility.js';
import { kit } from './sprites_corp.js';
import { CAP } from './cap3d.js';

const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${Math.max(0, Math.min(100, l))}%,${a})`;
const PAVE = hsl(38, 10, 70), COOL = hsl(210, 6, 66), ASPH = hsl(220, 5, 36), GRASS = hsl(100, 34, 42), DIRT = hsl(32, 26, 48);
const WHITE = [210, 8, 92], STEEL = [210, 7, 70], IVORY = [42, 22, 86], BRICK = [12, 38, 42], RED = [8, 36, 38], TAN = [30, 26, 62], GREY = [210, 5, 66];
const GREEN = [146, 30, 40]; // 초록 방수 칠을 한 옥상
const GLASS = [[207, 40, 46], [184, 30, 42], [215, 36, 36], [200, 24, 56], [192, 36, 46]];
// 간판: 글자, 바탕색
const SHOPS = [['치킨', '#c0392b'], ['카페', '#4e342e'], ['편의점', '#1f7a4d'], ['분식', '#d35400'], ['미용실', '#8e44ad'], ['약국', '#1e8449'], ['세탁소', '#2471a3'], ['꽃집', '#c2577e'], ['빵집', '#a04000'], ['부동산', '#1f618d'], ['정육점', '#922b21'], ['문구점', '#b7950b']];
const FLOORS = [['학원', '#1a5276'], ['치과', '#148f77'], ['노래방', '#7d3c98'], ['PC방', '#1c2833'], ['태권도', '#b03a2e'], ['헬스', '#c87f0a'], ['내과', '#1f618d'], ['당구장', '#196f3d'], ['피아노', '#6c3483'], ['스터디카페', '#34495e'], ['한의원', '#7b5b2e'], ['필라테스', '#a93275'], ['영어', '#ca6f1e'], ['안과', '#2874a6']];

// ───────── 모두가 쓰는 조각 ─────────
export function more(c) {
  const { S, P, w, h, mid, fine } = c, r = c.r;
  const pick = (a) => a[(r() * a.length) | 0];
  const lot = (col) => S.rect(0.02, 0.02, w - 0.02, h - 0.02, col);
  // 박공·모임 지붕 (그림자·눈·3D 까지 원래 지붕 함수가 챙긴다)
  const gable = (x0, y0, x1, y1, z, rh, col, along = true) => c.K.roof(c.g, P, x0, y0, x1, y1, z, rh, col, along);
  // 파란(노란) 물탱크, 옥탑방
  const waterTank = (x, y, z, col = [205, 62, 52]) => { c.K.bits(() => c.K.cyl(c.g, P, x, y, z, 3, 4.6, col)); };
  const attic = (x0, y0, x1, y1, z, col, hh = 7) => { c.wall(x0, y0, x1, y1, z, hh, col, { win: 'punch', fl: hh, bay: 0.18, z0: 1.5, floor: GREEN }); };
  // 앞벽(y=at)에 줄지은 발코니 난간
  const rails = (x0, x1, at, z0, fl, n, col = 'rgba(236,240,244,0.85)') => { for (let k = 0; k < n; k++) { const z = z0 + k * fl; S.b(x0, at, x1, at + 0.035, z, 0.7, [0, 0, 80], 6); S.wall([[x0, at + 0.036, z + 0.7], [x1, at + 0.036, z + 0.7], [x1, at + 0.036, z + 2.8], [x0, at + 0.036, z + 2.8]], col); } };
  // 상가 간판 한 줄
  const signs = (x0, x1, at, z, hp, n, list = SHOPS) => { const w1 = (x1 - x0) / n, s = (r() * list.length) | 0; for (let k = 0; k < n; k++) { const [t, b] = list[(s + k * 5) % list.length]; c.sign(x0 + k * w1 + 0.015, x0 + (k + 1) * w1 - 0.015, at, z, hp, t, { bg: b }); } };
  // 세로로 튀어나온 돌출 간판
  const blade = (x, y, z, n) => { for (let k = 0; k < n; k++) { const [, b] = pick(FLOORS), q = b.match(/\w\w/g).map((v) => parseInt(v, 16) / 255), M = Math.max(...q), m = Math.min(...q), l = (M + m) / 2, d = M - m, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, hu = d ? (M === q[0] ? ((q[1] - q[2]) / d + 6) % 6 : M === q[1] ? (q[2] - q[0]) / d + 2 : (q[0] - q[1]) / d + 4) * 60 : 0; S.b(x, y, x + 0.035, y + 0.09, z + k * 5.4, 4.6, [hu, s * 100, l * 100 + 8], 6); S.wall([[x + 0.036, y + 0.02, z + k * 5.4 + 1], [x + 0.036, y + 0.07, z + k * 5.4 + 1], [x + 0.036, y + 0.07, z + k * 5.4 + 3.6], [x + 0.036, y + 0.02, z + k * 5.4 + 3.6]], 'rgba(255,255,255,0.8)'); } };
  // 아파트 한 동(판상형): 앞은 층마다 긴 창, 옆은 동 번호가 붙은 민벽
  const slab = (x0, y0, x1, y1, H, col, no, acc = [205, 40, 50], z = 0) => {
    const fl = 7, n = Math.max(3, Math.round(H / fl)), f = H / n;
    c.wall(x0, y0, x1, y1, z, H, col, { win: 'none', joint: 0.5 });
    for (const s of c.sides(x0, y0, x1, y1)) {
      const { F, len, k, R, front } = s;
      if (front) {
        const units = Math.max(2, Math.round(len / 0.36));
        for (let u = 0; u < units; u++) for (let j = 0; j < n; j++) {
          const a = (u + 0.05) / units, b = (u + 0.95) / units, z0 = z + j * f + f * 0.34, z1 = z + (j + 1) * f - f * 0.08;
          if (j === 0 && u % 2 === 0) continue;
          const q = c.quad(F, a, b, z0, z1); c.poly(q, c.vg(q[2][1], q[0][1], hsl(206, 26, 62 * k), hsl(212, 26, 30 * k)));
          const m = 3; for (let i = 0; i < m; i++) { const p = c.quad(F, a + ((b - a) * (i + 0.05)) / m, a + ((b - a) * (i + 0.95)) / m, z0 + 0.2, z1 - 0.2), v = r(); c.lamp(p); if (mid && v < 0.24) c.poly(p, 'rgba(238,230,210,0.36)'); else if (mid && v < 0.42) c.poly(p, 'rgba(8,14,26,0.26)'); }
        }
        for (let u = 0; u < units; u += 2) c.poly(c.quad(F, (u + 0.3) / units, (u + 0.7) / units, z, z + f * 0.8), hsl(212, 20, 24 * k)); // 현관
        for (let u = 1; u < units; u++) c.poly(c.quad(F, u / units - 0.012 / len, u / units + 0.012 / len, z, z + H), hsl(col[0], col[1], (col[2] - 12) * k)); // 세대 사이 벽
      } else {
        c.poly(c.quad(F, 0.36, 0.64, z, z + H * 0.995), hsl(acc[0], acc[1], acc[2] * k)); // 옆벽 색 띠와 계단실 창
        for (let j = 1; j < n; j++) { const p = c.quad(F, 0.44, 0.56, z + j * f + 1.8, z + j * f + 4.6); c.poly(p, hsl(210, 24, 34 * k)); c.lamp(p); }
      }
    }
    if (no) { const hp = 11, a = y1 - (y1 - y0) * 0.02, b = y0 + (y1 - y0) * 0.02; c.sign(a, b, x1 + 0.002, z + H - 14, hp, no, { R: 1, fg: '#ffffff', bg: hslHex(acc) }); }
    S.b(x0 - 0.01, y0 - 0.01, x1 + 0.01, y1 + 0.01, z + H, 1.6, [col[0], col[1], col[2] - 4], 4);
    for (let k = 0, m = Math.max(1, Math.round((x1 - x0) / 0.7)); k < m; k++) { const x = x0 + ((x1 - x0) * (k + 0.5)) / m; S.b(x - 0.09, (y0 + y1) / 2 - 0.08, x + 0.09, (y0 + y1) / 2 + 0.08, z + H + 1.6, 6, [col[0], col[1], col[2] - 8], 8); }
    c.shadow([x0, y0, x1, y1, z + H + 4]);
  };
  const play = (x, y) => { // 놀이터
    S.rect(x, y, x + 0.42, y + 0.3, hsl(24, 46, 58)); S.b(x + 0.05, y + 0.05, x + 0.14, y + 0.14, 0, 6, [205, 66, 52]); S.K.bits(() => c.K.roof(c.g, P, x + 0.03, y + 0.03, x + 0.16, y + 0.16, 6, 4, [6, 68, 52], true)); S.wall([[x + 0.14, y + 0.06, 5], [x + 0.14, y + 0.13, 5], [x + 0.32, y + 0.13, 0.5], [x + 0.32, y + 0.06, 0.5]], hsl(46, 88, 58));
    if (mid) { S.ln([[x + 0.1, y + 0.24, 0], [x + 0.1, y + 0.24, 6], [x + 0.34, y + 0.24, 6], [x + 0.34, y + 0.24, 0]], '#c0392b', 0.8); S.person(x + 0.24, y + 0.2, 3); }
  };
  const trees = (l, s = 0.55) => l.forEach(([x, y], k) => c.tree(x, y, s * (0.85 + ((k * 7) % 4) * 0.1), (k * 5) % 7 === 3 ? 1 : 0));
  // 담장: 앞은 대문 자리를 비운다
  const yardWall = (x0, y0, x1, y1, gx0, gx1, col = [20, 14, 62], zh = 3.4) => { S.b(x0, y1, gx0, y1 + 0.03, 0, zh, col, 8); S.b(gx1, y1, x1, y1 + 0.03, 0, zh, col, 8); S.b(x1, y0, x1 + 0.03, y1 + 0.03, 0, zh, col, 8); };
  Object.assign(c, { pick, lot, gable, waterTank, attic, rails, signs, blade, slab, play, trees, yardWall });
}
const hslHex = ([h, s, l]) => hsl(h, s, l);

// ───────── 주거 ─────────
// 기와를 얹은 ㄱ자 한옥
function hanok(c) {
  const { S } = c, tile = c.pick([[215, 10, 30], [210, 6, 26]]), wd = [36, 30, 80]; c.lot(hsl(36, 24, 64)); c.trees([[0.8, 0.24]], 0.5);
  c.wall(0.12, 0.14, 0.72, 0.42, 1.2, 7, wd, { win: 'punch', fl: 7, bay: 0.15, z0: 1, top: false }); c.gable(0.06, 0.08, 0.78, 0.48, 8.2, 7.5, tile, true);
  c.wall(0.12, 0.42, 0.38, 0.8, 1.2, 7, wd, { win: 'punch', fl: 7, bay: 0.13, z0: 1, top: false }); c.gable(0.06, 0.4, 0.44, 0.86, 8.2, 6, tile, false);
  if (c.mid) for (let k = 0; k < 4; k++) S.b(0.53 + (k % 2) * 0.09, 0.55 + (k >> 1) * 0.09, 0.59 + (k % 2) * 0.09, 0.61 + (k >> 1) * 0.09, 0, 3, [22, 40, 26], 10); // 장독대
  c.yardWall(0.05, 0.08, 0.93, 0.92, 0.55, 0.72, [30, 20, 66], 3.2); c.gable(0.52, 0.88, 0.75, 0.98, 6, 3, tile, true); S.b(0.53, 0.91, 0.55, 0.95, 0, 6, [24, 40, 34]); S.b(0.72, 0.91, 0.74, 0.95, 0, 6, [24, 40, 34]);
}
// 붉은 벽돌 양옥: 평지붕, 2층 발코니, 초록 옥상
function yangok(c) {
  const { S } = c, col = c.pick([BRICK, RED, [22, 30, 56], IVORY]); c.lot(hsl(34, 10, 60)); S.rect(0.08, 0.72, 0.6, 0.92, GRASS); c.trees([[0.18, 0.82]], 0.46);
  c.wall(0.14, 0.12, 0.86, 0.66, 0, 16, col, { win: 'punch', fl: 8, bay: 0.24, z0: 0.6, floor: GREEN });
  S.b(0.14, 0.66, 0.56, 0.74, 7.6, 1, [0, 0, 78], 6); S.wall([[0.14, 0.741, 8.6], [0.56, 0.741, 8.6], [0.56, 0.741, 11], [0.14, 0.741, 11]], 'rgba(236,240,244,0.9)'); c.door(0.7, 0.662, 0.05, 6, [24, 40, 34]);
  S.b(0.2, 0.18, 0.4, 0.34, 14.2, 6, [col[0], col[1], col[2] + 6], 8); c.waterTank(0.7, 0.26, 14.4, c.v & 1 ? [48, 80, 56] : [205, 62, 52]);
  if (c.mid) { S.ln([[0.46, 0.5, 19], [0.8, 0.5, 19]], '#c9ced2', 0.5); for (let k = 0; k < 4; k++) S.wall([[0.5 + k * 0.07, 0.5, 15.6], [0.55 + k * 0.07, 0.5, 15.6], [0.55 + k * 0.07, 0.5, 19], [0.5 + k * 0.07, 0.5, 19]], hsl([0, 205, 48, 340][k], k ? 50 : 0, k ? 66 : 94)); } // 빨래
  c.yardWall(0.05, 0.08, 0.93, 0.94, 0.62, 0.78, [col[0], col[1] * 0.6, col[2] + 10]); c.car(0.62, 0.76, true, c.v);
}
// 필로티 빌라: 1층은 기둥만 세운 주차장
function pilotiVilla(c) {
  const { S } = c, col = c.pick([IVORY, [28, 22, 70], [14, 32, 50], [210, 6, 82]]), n = 4 + (c.v & 1), fl = 7.6, H = n * fl; c.lot(ASPH);
  for (let k = 0; k < 3; k++) c.car(0.2 + k * 0.22, 0.58, false, k + c.v); S.b(0.12, 0.12, 0.5, 0.5, 0, 7, [col[0], col[1], col[2] - 14]);
  c.K.shadow([0.1, 0.1, 0.9, 0.86, 8]); for (const [x, y] of [[0.12, 0.82], [0.47, 0.82], [0.84, 0.82], [0.84, 0.46], [0.84, 0.14]]) S.b(x, y, x + 0.045, y + 0.045, 0, 7, GREY);
  c.wall(0.1, 0.1, 0.9, 0.87, 7, H, col, { win: 'punch', fl, bay: 0.26, z0: 0.6, floor: GREEN });
  for (let k = 0; k < n; k++) for (const x of [0.14, 0.62]) { S.wall([[x, 0.873, 7 + k * fl + 1], [x + 0.22, 0.873, 7 + k * fl + 1], [x + 0.22, 0.873, 7 + k * fl + 3], [x, 0.873, 7 + k * fl + 3]], 'rgba(60,70,80,0.75)'); }
  c.attic(0.16, 0.16, 0.5, 0.5, H + 5.2, [col[0], col[1], col[2] - 6]); c.waterTank(0.74, 0.24, H + 5.2); c.S.hedge(0.06, 0.93, 0.3, 0.97, 2);
}
// 붉은 벽돌 다세대: 바깥 계단, 옥탑방
function dasedae(c) {
  const { S } = c, col = c.pick([BRICK, RED, [18, 34, 48]]), n = 3 + (c.v & 1), H = 2 + n * 8; c.lot(hsl(34, 8, 60));
  c.wall(0.1, 0.1, 0.8, 0.84, 0, H, col, { win: 'punch', fl: 8, bay: 0.24, z0: 2, floor: GREEN }); c.wall(0.8, 0.3, 0.92, 0.62, 0, H - 4, [col[0], col[1], col[2] - 6], { win: 'none' });
  for (let k = 0; k < n; k++) S.b(0.09, 0.84, 0.81, 0.86, 1 + k * 8, 1, [36, 14, 82], 6);
  c.attic(0.14, 0.14, 0.5, 0.52, H - 1.8, [col[0], col[1], col[2] + 8]); c.waterTank(0.66, 0.24, H - 1.6); c.waterTank(0.66, 0.4, H - 1.6, [48, 80, 56]); c.door(0.45, 0.842, 0.06, 6, [210, 10, 40]);
  c.car(0.12, 0.9, true, c.v); if (c.mid) { S.lampPost(0.94, 0.94, 10); S.ln([[0.94, 0.94, 10], [0.8, 0.6, H * 0.8]], '#2a2e33', 0.6); }
}
// 상가주택: 1층 가게, 위층 살림집
function shopHouse(c) {
  const { S } = c, col = c.pick([IVORY, TAN, [206, 10, 80], BRICK]), H = 9 + (3 + (c.v & 1)) * 8; c.lot(PAVE);
  c.wall(0.09, 0.1, 0.91, 0.86, 0, H, col, { win: 'punch', fl: 8, bay: 0.27, z0: 10, floor: GREEN }); c.shop(0.12, 0.13, 0.91, 0.863, 0.4, 5.8); c.signs(0.1, 0.9, 0.868, 6.6, 3.2, 2);
  c.rails(0.52, 0.88, 0.862, 10.6, 8, Math.round((H - 10) / 8)); c.attic(0.14, 0.14, 0.52, 0.52, H - 1.8, [col[0], col[1], col[2] - 5]); c.waterTank(0.72, 0.28, H - 1.6); c.people([[0.4, 0.94], [0.64, 0.95]]);
}
// 타운하우스: 지붕이 이어진 세 집
function townhouse(c) {
  const { S, w } = c, cols = [[38, 20, 84], [14, 34, 48], [205, 12, 74], [30, 22, 66], [96, 12, 74]], rf = c.pick([[215, 10, 34], [14, 30, 34], [20, 18, 30]]), n = 4, s = (c.r() * 5) | 0; c.lot(GRASS);
  for (let k = 0; k < n; k++) { const x = 0.12 + (k * (w - 0.24)) / n, x1 = x + (w - 0.24) / n, col = cols[(s + k) % 5]; c.wall(x, 0.2, x1, 0.7, 0, 15, col, { win: 'punch', fl: 7.5, bay: 0.22, z0: 0.6, top: false }); c.gable(x - 0.01, 0.15, x1 + 0.01, 0.75, 15, 9, rf, k % 2 === 0 ? false : false); c.door(x + 0.12, 0.703, 0.045, 5.6, [col[0], 40, 32]); S.rect(x + 0.06, 0.76, x + 0.18, 0.98, hsl(36, 8, 68)); S.b(x + 0.3, 0.3, x + 0.36, 0.36, 18, 7, [14, 24, 40]); if (k < n - 1) S.hedge(x1 - 0.015, 0.76, x1 + 0.015, 0.96, 2.4); S.shrub(x + 0.3, 0.9, 0.9); if (c.fine) S.flowers(x + 0.22, 0.78, x + 0.4, 0.82, k); }
  c.trees([[0.07, 0.12], [1.93, 0.14]], 0.5);
}
// 마당 넓은 단독주택
function estate(c) {
  const { S } = c, col = c.pick([WHITE, IVORY, [28, 26, 66]]); c.lot(GRASS); c.trees([[1.86, 0.2], [1.66, 0.14], [0.12, 0.16], [1.84, 0.56]], 0.62);
  c.wall(0.2, 0.16, 1.0, 0.7, 0, 16, col, { win: 'punch', fl: 8, bay: 0.25, z0: 0.6, top: false }); c.gable(0.14, 0.1, 1.06, 0.76, 16, 10, c.pick([[215, 10, 32], [12, 36, 38]]), true); c.wall(1.0, 0.3, 1.36, 0.72, 0, 8, [col[0], col[1], col[2] - 8], { win: 'none' }); c.docks(1.04, 1.32, 0.723, 1, 6); S.rect(1.02, 0.74, 1.36, 0.98, hsl(36, 7, 66)); c.car(1.14, 0.78, false, c.v); c.door(0.6, 0.703, 0.06, 6, [24, 40, 34]); S.rect(0.55, 0.72, 0.66, 0.98, hsl(36, 14, 70));
  S.pond(1.62, 0.7, 0.17, 0.12, hsl(196, 56, 54)); c.yardWall(0.05, 0.06, 1.94, 0.94, 0.52, 0.7, [36, 10, 76], 3);
}
// 연립주택: 계단실마다 현관이 있는 긴 4층
function yeonrip(c) {
  const { S, w } = c, col = c.pick([BRICK, [24, 26, 60], IVORY, [16, 30, 54]]), n = 4, H = 2 + n * 8; c.lot(hsl(34, 8, 62));
  c.wall(0.12, 0.14, w - 0.14, 0.7, 0, H, col, { win: 'punch', fl: 8, bay: 0.22, z0: 2, floor: GREEN });
  for (let k = 0; k < 3; k++) { const x = 0.4 + k * 0.6; S.b(x - 0.07, 0.7, x + 0.07, 0.75, 0, H, [col[0], col[1] * 0.7, col[2] + 14], 6); c.door(x, 0.752, 0.045, 5.6, [210, 8, 60]); if (c.mid) for (let z = 10; z < H - 2; z += 8) { const q = [[x - 0.04, 0.752, z], [x + 0.04, 0.752, z], [x + 0.04, 0.752, z + 3.4], [x - 0.04, 0.752, z + 3.4]]; S.wall(q, '#4e6272'); c.lamp(q.map((p) => c.P(...p))); } c.waterTank(x + 0.2, 0.34, H - 1.6, k & 1 ? [48, 80, 56] : [205, 62, 52]); }
  c.parking(0.14, 0.76, Math.floor((w - 0.3) / 0.14), c.v, 0.6); c.trees([[0.08, 0.1], [w - 0.07, 0.2]], 0.5);
}
// 연립 두 동과 가운데 마당
function villas4(c) {
  const { S } = c, col = c.pick([BRICK, IVORY, [26, 24, 62]]); c.lot(hsl(34, 8, 62));
  for (const [y, k] of [[0.12, 0], [1.16, 1]]) { c.wall(0.12, y, 1.88, y + 0.5, 0, 34, [col[0], col[1], col[2] + k * 6], { win: 'punch', fl: 8, bay: 0.22, z0: 2, floor: GREEN }); for (const x of [0.45, 1.0, 1.55]) { S.b(x - 0.07, y + 0.5, x + 0.07, y + 0.55, 0, 34, [col[0], col[1] * 0.6, col[2] + 16], 6); c.door(x, y + 0.552, 0.045, 5.6, STEEL); c.waterTank(x + 0.18, y + 0.2, 32.4); } if (!k) { c.parking(0.16, 0.72, 8, c.v, 0.6); c.play(1.42, 0.76); } }
  c.trees([[1.36, 0.94], [0.08, 0.96], [0.1, 1.9], [0.62, 1.88], [1.9, 1.86]], 0.55); c.edge([0.8, 1.2]);
}
// 오피스텔
function officetel(c) {
  const { S } = c, col = c.pick([[210, 6, 74], IVORY, [24, 16, 58]]), H = 78 + c.v % 3 * 10; c.lot(PAVE);
  c.wall(0.1, 0.1, 0.9, 0.88, 0, 12, [210, 6, 42], { win: 'none' }); c.shop(0.12, 0.12, 0.9, 0.883, 0.5, 6.4); c.signs(0.12, 0.88, 0.888, 7.4, 3.4, 2);
  c.wall(0.14, 0.14, 0.86, 0.82, 12, H, col, { win: 'tall', fl: 6.6, bay: 0.12, z0: 0.5 }); for (const x of [0.38, 0.62]) S.wall([[x - 0.014, 0.822, 12], [x + 0.014, 0.822, 12], [x + 0.014, 0.822, 12 + H], [x - 0.014, 0.822, 12 + H]], hsl(205, 30, 36));
  c.plant(0.3, 0.26, 0.66, 0.56, H + 10.4, 6); c.edge([0.3, 0.7]); c.people([[0.5, 0.95]]);
}
// 주상복합: 상가 위에 둥근 유리 아파트
function tower1(c) {
  const t = c.pick(GLASS), H = 96 + (c.v % 3) * 12; c.lot(PAVE); c.wall(0.06, 0.06, 0.94, 0.9, 0, 16, [30, 14, 72], { win: 'none', band: [36, 40, 56], bandZ: 0.86 }); c.shop(0.08, 0.08, 0.94, 0.903, 0.5, 9); c.signs(0.1, 0.9, 0.908, 10, 3.6, 2, FLOORS);
  c.drum(0.48, 0.46, 14.2, 17, H, { t, fl: 7, cap: WHITE, n: 18, fin: true }); c.garden(0.7, 0.66, 0.9, 0.86, 14.4, 1); c.K.bits(() => c.K.cyl(c.g, c.P, 0.48, 0.46, H + 13, 8, 5, GREY)); c.mast(0.48, 0.46, H + 18, 10);
}
// 판상형 아파트 한 동
function aptSlab(c) {
  const col = c.pick([IVORY, [32, 20, 84], [205, 12, 86]]), acc = c.pick([[205, 44, 46], [146, 34, 40], [18, 52, 50], [262, 22, 48]]); c.lot(hsl(98, 22, 46));
  c.slab(0.12, 0.16, 1.88, 0.58, 98 + (c.v % 3) * 10, col, `${101 + (c.v % 4)}`, acc); c.parking(0.3, 0.68, 10, c.v, 0.7); c.trees([[0.1, 0.82], [0.2, 0.92], [1.9, 0.86], [1.78, 0.74]], 0.6);
}
// 아파트 단지
function aptBlock(c) {
  const col = c.pick([IVORY, [36, 18, 86], [205, 10, 88]]), acc = c.pick([[205, 44, 46], [146, 34, 40], [18, 52, 50]]), { S } = c, H = 100 + (c.v % 3) * 9; c.lot(hsl(98, 24, 45)); c.trees([[0.1, 0.8], [0.26, 0.9], [1.88, 0.72]], 0.6);
  c.slab(0.12, 0.12, 1.3, 0.5, H, col, '101', acc); c.slab(1.46, 0.12, 1.84, 0.5, H + 18, [col[0], col[1], col[2] - 3], '102', acc);
  S.rect(0.4, 0.62, 1.84, 0.74, hsl(210, 4, 44)); c.play(1.36, 0.78); c.trees([[0.5, 0.86], [0.72, 0.94], [0.96, 0.84], [1.2, 0.96]], 0.55);
  c.slab(0.7, 1.24, 1.84, 1.6, H * 0.86, col, '103', acc); c.parking(0.14, 1.2, 3, c.v); c.parking(0.14, 1.54, 3, c.v + 2); c.gate = 1; S.b(0.62, 1.84, 0.68, 1.9, 0, 9, IVORY); S.b(1.1, 1.84, 1.16, 1.9, 0, 9, IVORY); S.b(0.6, 1.83, 1.18, 1.91, 9, 2, acc); c.sign(0.66, 1.12, 1.912, 9.1, 1.8, 'APT', {}); c.trees([[0.2, 1.88], [0.42, 1.86], [1.4, 1.86], [1.62, 1.88], [1.86, 1.84]], 0.5);
}
// 큰 단지: 동 넷과 가운데 공원
function aptTown(c) {
  const col = c.pick([IVORY, [36, 18, 86], [205, 10, 88]]), acc = c.pick([[205, 44, 46], [18, 52, 50], [146, 34, 40]]), { S } = c, H = 104 + (c.v % 2) * 12; c.lot(hsl(98, 24, 45)); c.trees([[0.1, 0.7], [2.88, 0.66], [1.46, 0.5]], 0.6);
  c.slab(0.12, 0.12, 1.34, 0.48, H, col, '101', acc); c.slab(1.58, 0.12, 2.86, 0.48, H + 14, col, '102', acc);
  S.rect(0.14, 0.62, 2.88, 0.74, hsl(210, 4, 44)); c.parking(0.2, 0.78, 5, 2); S.pond(1.5, 0.98, 0.26, 0.13, hsl(196, 54, 52)); c.play(2.1, 0.82); c.trees([[1.06, 0.9], [1.12, 1.08], [1.94, 1.06], [2.66, 0.92], [2.76, 1.1], [1.86, 0.84]], 0.55);
  c.slab(0.12, 1.3, 1.02, 1.64, H * 0.82, col, '103', acc); c.slab(1.94, 1.3, 2.86, 1.64, H * 0.9, col, '104', acc); S.b(1.2, 1.36, 1.76, 1.62, 0, 9, [34, 14, 80]); c.shop(1.2, 1.36, 1.76, 1.622, 0.5, 5); c.signs(1.22, 1.74, 1.626, 5.8, 2.8, 3); // 단지 안 상가
  for (const x of [1.24, 1.68]) S.b(x, 1.86, x + 0.06, 1.92, 0, 9, IVORY); S.b(1.22, 1.85, 1.76, 1.93, 9, 2, acc); c.trees([[0.2, 1.86], [0.5, 1.88], [0.8, 1.84], [2.1, 1.88], [2.4, 1.84], [2.72, 1.88]], 0.5);
}

// ───────── 상업 ─────────
function cafe(c) {
  const { S } = c; c.lot(hsl(32, 14, 66)); const col = c.pick([[24, 20, 34], WHITE, [146, 16, 34]]); c.wall(0.12, 0.12, 0.88, 0.7, 0, 16, col, { win: 'none' }); c.shop(0.14, 0.14, 0.88, 0.703, 0.4, 9, { tone: [34, 60, 80] }); c.sign(0.24, 0.76, 0.706, 10.6, 3.8, 'CAFE', { fg: col[2] > 60 ? '#3a2a20' : '#f6ead8' }); c.garden(0.2, 0.2, 0.6, 0.5, 14.2, 2); c.chiller(0.66, 0.24, 14.2, 1);
  for (const [x, hu] of [[0.24, 8], [0.52, 44], [0.78, 150]]) { const [a, b] = c.P(x, 0.84, 7); S.ln([[x, 0.84, 0], [x, 0.84, 7]], '#6b5a44', 0.5); c.ell(a, b, 4, 1.9, hsl(hu, 50, 54)); S.b(x - 0.03, 0.82, x + 0.03, 0.86, 2, 0.6, [32, 40, 60]); } c.people([[0.32, 0.88], [0.62, 0.9], [0.86, 0.86]]);
}
function conveni(c) { // 단층 편의점과 앞마당
  const { S } = c, hu = c.pick([[146, 60, 34], [268, 44, 44], [22, 80, 50]]); c.lot(PAVE); c.wall(0.1, 0.12, 0.9, 0.66, 0, 11, [0, 0, 92], { win: 'none' }); c.shop(0.12, 0.14, 0.9, 0.663, 0.4, 6.6, { tone: [50, 40, 90] });
  S.b(0.09, 0.66, 0.91, 0.69, 7.2, 3.4, hu, 6); S.b(0.9, 0.12, 0.93, 0.69, 7.2, 3.4, hu, 6); c.sign(0.2, 0.8, 0.692, 7.4, 3, '24시 편의점', { fg: '#fff' }); c.chiller(0.24, 0.24, 9.2, 2); c.car(0.12, 0.8, true, c.v); c.car(0.42, 0.82, true, c.v + 3); c.totem(0.8, 0.92, 15, hu, '24'); c.people([[0.7, 0.76]]);
}
function kkoma(c) { // 꼬마빌딩: 층마다 간판
  const col = c.pick([[210, 5, 74], IVORY, [16, 22, 46], [210, 8, 34]]), n = 4 + (c.v % 3), H = 9 + n * 7.6; c.lot(PAVE); c.wall(0.1, 0.1, 0.88, 0.88, 0, H, col, { win: 'ribbon', fl: 7.6, bay: 0.13, z0: 9.6, floor: GREEN }); c.shop(0.12, 0.12, 0.88, 0.883, 0.4, 5.8); c.signs(0.12, 0.86, 0.888, 6.4, 3, 2);
  for (let k = 0; k < n; k++) { const [t, b] = FLOORS[(k * 3 + c.v * 5) % FLOORS.length]; c.sign(0.14, 0.5 + ((k * 5) % 3) * 0.12, 0.889, 9.4 + k * 7.6 + 5.2, 2.6, t, { bg: b }); } c.blade(0.9, 0.8, 12, Math.min(4, n)); c.chillers(0.18, 0.18, 0.8, 0.5, H - 1.8); c.waterTank(0.24, 0.7, H - 1.6); c.people([[0.3, 0.95], [0.7, 0.94]]);
}
function shopRow(c) { // 낮은 가게가 이어진 거리
  const { S, w } = c, n = 4, s = (c.r() * 6) | 0, cols = [IVORY, BRICK, [206, 14, 76], TAN, [210, 6, 60], [146, 14, 70]]; c.lot(PAVE);
  for (let k = 0; k < n; k++) { const x = 0.06 + (k * (w - 0.12)) / n, x1 = x + (w - 0.12) / n, H = 14 + ((k * 5 + s) % 3) * 6, col = cols[(k + s) % 6], [t, b] = SHOPS[(k * 5 + s) % SHOPS.length]; c.wall(x, 0.1, x1, 0.72, 0, H, col, { win: 'punch', fl: 7, bay: 0.16, z0: 10.6, floor: k & 1 ? GREEN : null }); c.shop(x + 0.02, 0.12, x1, 0.723, 0.4, 5.8); if (k & 1) c.awning(x + 0.02, x1 - 0.02, 0.724, 5.6, 0.08, [8, 205, 146, 40][k]); c.sign(x + 0.03, x1 - 0.03, 0.728, 7.4, 3.2, t, { bg: b }); c.chiller(x + 0.1, 0.24, H - 1.8, 1); if (k === 2) c.waterTank(x1 - 0.12, 0.28, H - 1.6); }
  c.people([[0.3, 0.84], [0.62, 0.9], [1.1, 0.84], [1.36, 0.9], [1.7, 0.86]]); if (c.mid) { S.lampPost(0.52, 0.94, 11); S.lampPost(1.5, 0.94, 11); } c.trees([[1.0, 0.92]], 0.42);
}
function foodStreet(c) { // 포차와 노천 자리
  const { S, w } = c; c.lot(hsl(30, 10, 60)); for (let k = 0; k < 2; k++) { const x = 0.08 + k * 0.94, col = k ? BRICK : [36, 26, 74]; c.wall(x, 0.1, x + 0.88, 0.56, 0, 15, col, { win: 'none' }); c.shop(x + 0.02, 0.12, x + 0.88, 0.563, 0.4, 6.4, { tone: [34, 78, 78] }); c.signs(x + 0.03, x + 0.85, 0.568, 7.6, 4.4, 2, [['고깃집', '#a93226'], ['국밥', '#7e5109'], ['호프', '#ca6f1e'], ['횟집', '#1a5276'], ['족발', '#6e2c00']]); c.chiller(x + 0.2, 0.22, 13.2, 2); }
  for (let k = 0; k < 4; k++) { const x = 0.24 + k * 0.46; S.b(x - 0.13, 0.7, x + 0.13, 0.86, 9, 1.2, [[4, 70, 48], [28, 80, 54]][k & 1], 10); for (const [a, b] of [[-0.12, 0.85], [0.12, 0.85]]) S.ln([[x + a, b, 0], [x + a, b, 9]], '#e5e8ea', 0.6); S.b(x - 0.06, 0.76, x + 0.06, 0.82, 2.4, 0.6, [205, 10, 80]); } c.people([[0.16, 0.8], [0.34, 0.82], [0.62, 0.8], [0.84, 0.82], [1.1, 0.8], [1.3, 0.83], [1.56, 0.8], [1.78, 0.82], [1.0, 0.94]]);
}
function sangga(c) { // 근린상가: 간판이 층마다 빼곡하다
  const { w } = c, col = c.pick([[210, 5, 78], IVORY, [20, 18, 62], [206, 10, 66]]), n = 5 + (c.v & 1), H = 10 + n * 7.4; c.lot(PAVE); c.wall(0.08, 0.1, w - 0.1, 0.84, 0, H, col, { win: 'ribbon', fl: 7.4, bay: 0.14, z0: 10, floor: GREEN }); c.shop(0.1, 0.12, w - 0.1, 0.843, 0.4, 5.8); c.signs(0.1, w - 0.12, 0.848, 6.5, 3.2, 6);
  for (let k = 0; k < n; k++) { let x = 0.14; for (let j = 0; j < 4; j++) { const [t, b] = FLOORS[(k * 4 + j * 3 + c.v * 5) % FLOORS.length], L = 0.24 + ((k + j) % 3) * 0.07; if (x + L > w - 0.14) break; if ((k * 3 + j + c.v) % 5) c.sign(x, x + L, 0.849, 10 + k * 7.4 + 5, 2.7, t, { bg: b }); x += L + 0.09; } }
  c.blade(w - 0.09, 0.74, 12, 5); c.wall(0.86, 0.2, 1.16, 0.5, H - 1.8, 8, [col[0], col[1], col[2] - 8], { win: 'none' }); c.chillers(1.26, 0.18, w - 0.2, 0.7, H - 1.8); c.waterTank(0.3, 0.3, H - 1.6); c.waterTank(0.42, 0.3, H - 1.6, [48, 80, 56]); c.door(1.0, 0.846, 0.08, 6.4, STEEL); c.people([[0.3, 0.93], [0.6, 0.95], [1.2, 0.93], [1.5, 0.95], [1.8, 0.93]]); c.car(0.7, 0.9, true, c.v);
}
function clinicRow(c) { // 유리와 벽돌이 섞인 새 상가
  const t = c.pick(GLASS), { w } = c, H = 46 + (c.v % 3) * 6; c.lot(PAVE); c.wall(0.1, 0.1, 0.9, 0.84, 0, H, c.pick([BRICK, [24, 24, 52], [210, 6, 38]]), { win: 'punch', fl: 7.6, bay: 0.16, z0: 9 }); c.glass(0.9, 0.14, w - 0.1, 0.84, 0, H - 9, { t, cap: WHITE, fin: 2 }); c.shop(0.12, 0.12, w - 0.1, 0.843, 0.4, 6.6); c.signs(0.12, w - 0.12, 0.848, 7.2, 3.2, 5, SHOPS); c.garden(1.0, 0.24, w - 0.2, 0.7, H - 10.8, 3); c.chillers(0.2, 0.2, 0.8, 0.6, H - 1.8); c.sign(1.0, 1.7, 0.846, H - 17, 5, c.v & 1 ? '메디컬' : '학원가', { bg: c.v & 1 ? '#148f77' : '#1a5276' }); c.people([[0.4, 0.94], [1.0, 0.93], [1.4, 0.95]]);
}
function complex(c) { // 네 칸짜리 복합상가: 광장과 대형 화면
  const { S } = c, t = c.pick(GLASS); c.lot(PAVE); c.trees([[0.12, 0.12]], 0.5); c.wall(0.12, 0.12, 1.86, 1.0, 0, 44, c.pick([[34, 14, 78], [210, 5, 80], [16, 20, 52]]), { win: 'ribbon', fl: 8, bay: 0.16, z0: 11 }); c.glass(0.12, 0.3, 1.2, 1.44, 0, 30, { t, fl: 8, cap: WHITE }); c.garden(0.2, 1.06, 1.1, 1.36, 28.4, 4); c.chillers(1.3, 0.22, 1.8, 0.9, 42.2); c.plant(0.3, 0.2, 0.9, 0.5, 42.2);
  c.shop(0.14, 0.32, 1.2, 1.443, 0.5, 9, { tone: [42, 60, 84] }); c.shop(1.22, 0.14, 1.86, 1.003, 0.5, 8); c.screen(0.3, 0.86, 1.446, 14, 12, 200 + c.v * 30); c.signs(1.3, 1.84, 1.006, 9, 3.6, 2, FLOORS); for (let k = 0; k < 3; k++) c.signs(1.32 + (k % 2) * 0.16, 1.7 + (k % 2) * 0.12, 1.006, 16 + k * 8, 2.8, 1 + (k & 1), FLOORS); c.sign(0.92, 1.18, 1.446, 17, 6, 'PLAZA', { bg: '#b8312f' });
  S.basin(1.55, 1.42, 0, 9, 1.8); c.people([[1.3, 1.3], [1.4, 1.6], [1.7, 1.24], [0.6, 1.62], [0.9, 1.7], [1.2, 1.8], [1.5, 1.74], [0.3, 1.8]]); c.trees([[1.82, 1.7], [1.3, 1.86], [0.7, 1.88]], 0.45); c.edge([0.5, 1.7]);
}
function slabOffice(c) { // 가로로 긴 사무 빌딩
  const { w, S } = c, t = c.pick(GLASS), st = c.pick([[36, 14, 74], WHITE, [210, 6, 60]]), H = 88 + (c.v % 3) * 12; c.lot(PAVE); c.trees([[0.1, 0.14]], 0.5); c.wall(0.1, 0.12, w - 0.1, 0.86, 0, 13, st, { win: 'none' }); c.shop(0.12, 0.14, w - 0.1, 0.863, 0.5, 8);
  if (c.v & 1) c.glass(0.18, 0.18, w - 0.18, 0.78, 13, H, { t, fin: 2, cap: st }); else c.wall(0.18, 0.18, w - 0.18, 0.78, 13, H, st, { win: 'ribbon', fl: 7, bay: 0.14, z0: 1 }); c.wall(w - 0.62, 0.14, w - 0.3, 0.82, 13, H + 12, [st[0], st[1], st[2] - 10], { win: 'none' });
  c.chillers(0.28, 0.26, w - 0.7, 0.7, H + 11.2); c.sign(0.3, 0.86, 0.784, H + 2, 8, c.pick(['금융', '빌딩', '타워', '증권']), { fg: '#ffffff' }); c.door(1.0, 0.864, 0.12, 8, STEEL); c.edge([0.7, 1.3]); c.people([[0.9, 0.93], [1.1, 0.94]]); S.b(0.5, 0.9, 0.56, 0.94, 0, 7, st);
}
function bigTower(c) { // 저층부와 광장을 갖춘 초고층
  const { S } = c, t = c.pick(GLASS), H = 128 + (c.v % 3) * 14; c.lot(PAVE); c.trees([[0.12, 0.3], [1.86, 0.2]], 0.55); c.wall(0.1, 0.1, 1.86, 1.4, 0, 20, [34, 12, 76], { win: 'ribbon', fl: 9, z0: 10, bay: 0.18 }); c.shop(0.12, 0.12, 1.86, 1.403, 0.5, 8);
  if (c.v % 3 === 0) { c.glass(0.24, 0.24, 1.24, 1.2, 20, H, { t, fin: 2, cap: WHITE }); c.glass(0.36, 0.36, 1.12, 1.08, 20 + H, 16, { t, cap: WHITE }); c.mast(0.74, 0.72, 36 + H, 22); }
  else if (c.v % 3 === 1) { c.glass(0.2, 0.2, 0.86, 0.96, 20, H, { t, fin: 1, cap: WHITE }); c.glass(1.04, 0.44, 1.7, 1.2, 20, H * 0.8, { t: [t[0], t[1], t[2] + 8], fin: 1, cap: WHITE }); c.glass(0.86, 0.6, 1.04, 0.86, 20 + H * 0.5, 8, { t: [200, 30, 60], cap: WHITE }); c.helipad(0.53, 0.58, 20 + H, 10); c.plant(1.2, 0.6, 1.54, 1.0, 18.4 + H * 0.8); }
  else { c.wall(0.24, 0.24, 1.24, 1.2, 20, H * 0.62, [36, 16, 72], { win: 'tall', fl: 7, bay: 0.12, z0: 1 }); c.wall(0.36, 0.36, 1.12, 1.08, 20 + H * 0.62, H * 0.3, [36, 16, 76], { win: 'tall', fl: 7, bay: 0.12, z0: 1 }); c.wall(0.5, 0.5, 0.98, 0.94, 20 + H * 0.92, 14, [36, 16, 80], { win: 'tall', fl: 14, bay: 0.12, z0: 1 }); c.mast(0.74, 0.72, 33 + H * 0.92, 20); }
  c.garden(1.32, 0.24, 1.78, 0.42, 18.4, 2); c.signs(0.2, 1.8, 1.406, 9.4, 4, 5, FLOORS); c.door(0.98, 1.404, 0.14, 8, STEEL); S.basin(1.0, 1.66, 0, 11, 1.8); c.edge([0.6, 1.4]); c.people([[0.5, 1.6], [0.7, 1.74], [1.3, 1.6], [1.5, 1.76], [1.7, 1.56], [0.3, 1.7]]);
}

// ───────── 산업 ─────────
function garage(c) { // 카센터·철공소
  const { S } = c, col = c.pick([[205, 46, 46], [4, 56, 44], [44, 60, 54]]); c.lot(ASPH); c.wall(0.08, 0.1, 0.92, 0.6, 0, 13, STEEL, { win: 'none', ribs: true, band: col, bandZ: 0.7 }); c.docks(0.12, 0.88, 0.603, 3, 7.4); c.sign(0.2, 0.8, 0.608, 8.6, 3.4, c.pick(['카센터', '철공소', '공업사']), { bg: hsl(...col) }); c.car(0.14, 0.72, false, c.v); c.car(0.4, 0.74, false, c.v + 2); if (c.mid) for (let k = 0; k < 4; k++) { const [a, b] = c.P(0.72 + (k % 2) * 0.07, 0.86, 1 + (k >> 1) * 1.4); c.ell(a, b, 1.6, 1, '#22262a'); } S.b(0.74, 0.7, 0.88, 0.78, 0, 5, [210, 50, 44]); c.people([[0.34, 0.68]]);
}
function longShed(c) { // 긴 창고와 하역장
  const { w, S } = c, col = c.pick([[205, 30, 58], STEEL, [146, 18, 56], [30, 14, 70]]); c.lot(hsl(34, 5, 50)); c.wall(0.08, 0.1, w - 0.1, 0.62, 0, 15, col, { win: 'none', ribs: true, top: false }); c.gable(0.05, 0.07, w - 0.07, 0.65, 15, 7, [col[0], col[1] * 0.6, col[2] - 10], true); c.docks(0.2, w - 0.2, 0.623, 6, 7.6); c.sign(0.2, 0.7, 0.626, 9.6, 4, c.pick(['물류', '창고', '자재']), { bg: '#1f4e79' }); c.truck(0.42, 0.66, [210, 8, 92], false); c.truck(1.0, 0.66, [205, 50, 46], false); for (let k = 0; k < 3; k++) S.b(1.44, 0.7 + k * 0.09, 1.72, 0.77 + k * 0.09, 0, 4, [[12, 50, 42], [208, 44, 40], [140, 26, 38]][k]); c.people([[0.9, 0.8]]);
}
function yard4(c) { // 컨테이너 야적장
  const { S } = c; c.lot(hsl(34, 5, 50)); c.wall(0.1, 0.1, 1.2, 0.8, 0, 17, [205, 26, 60], { win: 'none', ribs: true, top: false }); c.gable(0.07, 0.07, 1.23, 0.83, 17, 8, [205, 14, 48], true); c.docks(0.2, 1.1, 0.803, 3, 8); c.wall(1.34, 0.14, 1.84, 0.6, 0, 14, IVORY, { win: 'ribbon', fl: 6 }); c.chiller(1.5, 0.24, 12.2, 2);
  for (let j = 0; j < 3; j++) for (let k = 0; k < 4; k++) for (let z = 0; z < 1 + ((j * 3 + k + c.v) % 3); z++) S.b(0.16 + k * 0.42, 1.12 + j * 0.24, 0.54 + k * 0.42, 1.27 + j * 0.24, z * 5, 5, [[12, 52, 44], [208, 46, 42], [140, 28, 38], [40, 62, 50], [0, 0, 74]][(j * 2 + k * 3 + z + c.v) % 5], 8); c.shadow([0.16, 1.12, 1.8, 1.8, 9]); c.truck(1.3, 0.86, [0, 0, 92]); c.truck(0.3, 0.9, [44, 60, 54]); S.fence([[1.95, 0.06], [1.95, 1.95], [1.1, 1.95]], 4, '#8b959e'); S.fence([[0.7, 1.95], [0.06, 1.95]], 4, '#8b959e'); c.people([[1.7, 1.0]]);
}
function sawFactory(c, out) {
  const { w, S } = c, col = c.pick([BRICK, [210, 8, 72], [30, 12, 66]]); c.lot(hsl(34, 5, 52)); c.stack(0.3, 0.2, 0, 52, 4, [18, 14, 56], 2); out.emit.push([0.3, 0.2, 54]); c.tank(0.62, 0.22, 6, 12, STEEL); c.wall(0.1, 0.4, w - 0.1, 0.84, 0, 17, col, { win: 'tall', fl: 14, bay: 0.18, z0: 2, top: false }); c.saw(0.1, 0.4, w - 0.1, 0.84, 17, 7, 6, [212, 8, 58]); c.docks(1.1, w - 0.16, 0.843, 2, 7); c.door(0.4, 0.843, 0.07, 6, STEEL); c.sign(0.55, 1.0, 0.846, 9, 4, '공장', { bg: '#34495e' }); for (let k = 0; k < 3; k++) S.b(0.9 + k * 0.32, 0.12, 1.16 + k * 0.32, 0.26, 0, 5, [[8, 50, 44], [212, 46, 42], [44, 56, 50]][k]); c.car(0.6, 0.9, true, c.v);
}
function factory4(c, out) {
  const { S } = c, col = c.pick([WHITE, [206, 14, 78], [40, 10, 74]]), b = c.pick([[205, 56, 44], [146, 44, 38], [20, 66, 48]]); c.lot(COOL); for (let k = 0; k < 2; k++) c.tank(0.32 + k * 0.42, 0.32, 8, 17, k ? WHITE : [b[0], 18, 78]); c.stack(1.3, 0.3, 0, 62, 4.4); out.emit.push([1.3, 0.3, 64]); c.chiller(1.5, 0.24, 0, 3); if (c.mid) c.pipe([[0.3, 0.52, 6], [1.8, 0.52, 6]], [44, 60, 56]);
  c.wall(0.12, 0.6, 1.86, 1.5, 0, 24, col, { win: 'ribbon', fl: 10, z0: 13, bay: 0.18, band: b, bandZ: 0.44 }); c.skylights(0.24, 0.7, 1.3, 1.4, 22.2, 4, 2); c.plant(1.42, 0.76, 1.76, 1.3, 22.2, 5); c.glass(0.12, 1.5, 0.7, 1.64, 0, 18, { t: [206, 34, 48], cap: WHITE, fl: 6 }); c.docks(0.86, 1.8, 1.503, 3, 8); c.truck(0.92, 1.54, [210, 8, 92], false); c.truck(1.52, 1.54, [b[0], b[1], b[2]], false); c.car(0.2, 1.74, true, 2); c.car(0.46, 1.74, true, 5); c.edge([0.8, 1.7]); c.people([[0.4, 1.7], [1.3, 1.66]]);
}
function chemPlant(c, out) { // 배관과 탑이 선 공정 공장
  const { S } = c; c.lot(hsl(36, 6, 58)); for (let k = 0; k < 3; k++) c.tank(0.32 + k * 0.5, 0.34, 9.5, 15, k & 1 ? [40, 8, 86] : WHITE); c.stack(1.78, 0.26, 0, 66, 4.4); out.emit.push([1.78, 0.26, 68]); c.rack(0.14, 1.86, 0.72, 13, 4); [[0.3, 1.02, 4, 56], [0.58, 1.04, 3.2, 44], [0.84, 1.02, 4.4, 50]].forEach((q) => c.column(...q)); c.ball(1.22, 1.08, 9, WHITE); c.ball(1.62, 1.08, 9, WHITE); c.wall(0.14, 1.36, 0.9, 1.7, 0, 14, IVORY, { win: 'ribbon', fl: 6 }); c.chiller(0.3, 1.44, 12.2, 3); c.wall(1.06, 1.38, 1.84, 1.72, 0, 20, [205, 22, 60], { win: 'none', ribs: true, band: [205, 56, 44] }); c.docks(1.14, 1.76, 1.723, 2, 7); if (c.mid) c.pipe([[0.3, 1.1, 40], [0.58, 1.1, 32], [0.84, 1.1, 34]], STEEL, 1.4); c.truck(0.3, 1.8, [6, 56, 46]); S.fence([[1.95, 0.06], [1.95, 1.95], [1.0, 1.95]], 4, '#8b959e');
}
function smartFactory(c) { // 지식산업센터: 사무실처럼 생긴 층층 공장
  const { S, w } = c, col = c.pick([WHITE, [210, 6, 72], IVORY]), t = c.pick(GLASS); c.lot(PAVE); c.trees([[0.12, 0.14], [w - 0.1, 0.2]], 0.5); const X = w - 0.14;
  c.wall(0.12, 0.14, X, 1.36, 0, 58, col, { win: 'ribbon', fl: 9, bay: 0.18, z0: 10, floor: GREY }); c.glass(0.12, 0.5, 0.8, 1.48, 0, 66, { t, cap: WHITE, fin: 2, fl: 8 }); c.docks(1.0, X - 0.06, 1.363, Math.round((X - 1) / 0.34), 8); c.solar(1.0, 0.24, X - 0.1, 0.8, 56.4); c.chillers(1.0, 0.9, X - 0.1, 1.3, 56.2); c.plant(0.26, 0.7, 0.66, 1.2, 64.2);
  c.sign(1.04, Math.min(X - 0.1, 1.84), 1.366, 40, 6, '지식산업센터', { bg: '#24476b' }); c.door(0.46, 1.484, 0.12, 8, STEEL); S.rect(0.9, 1.4, w - 0.08, 1.7, ASPH); c.truck(1.1, 1.44, [0, 0, 92], false); if (w > 2) c.truck(1.9, 1.44, [205, 50, 46], false); c.car(0.3, 1.74, true, 1); c.car(0.6, 1.76, true, 4); c.edge([0.2, 1.0]); c.people([[0.5, 1.6], [0.7, 1.66], [1.7, 1.66]]);
}
function bigPlant(c, out) { // 여섯 칸짜리 큰 공장
  const { S } = c, col = c.pick([WHITE, [206, 12, 80]]), b = c.pick([[205, 56, 44], [146, 44, 38]]); c.lot(COOL); for (const x of [0.36, 0.78]) { c.stack(x, 0.24, 0, 70, 4.8); out.emit.push([x, 0.24, 72]); } for (let k = 0; k < 4; k++) c.tank(1.24 + k * 0.42, 0.28, 8, 16, k & 1 ? WHITE : [b[0], 20, 78]); if (c.mid) c.pipe([[0.3, 0.5, 7], [2.8, 0.5, 7]], [44, 60, 56]);
  c.wall(0.12, 0.6, 2.86, 1.5, 0, 26, col, { win: 'ribbon', fl: 11, z0: 14, bay: 0.18, band: b, bandZ: 0.42 }); c.saw(0.2, 0.66, 1.7, 1.44, 26, 7, 4, [212, 8, 62]); c.plant(1.84, 0.72, 2.2, 1.36, 24.2, 6, WHITE); c.plant(2.34, 0.72, 2.7, 1.36, 24.2, 6, WHITE); c.glass(0.12, 1.5, 0.86, 1.64, 0, 20, { t: [206, 34, 48], cap: WHITE, fl: 6.5 }); c.docks(1.0, 2.8, 1.503, 5, 8); for (const [x, q] of [[1.08, [210, 8, 92]], [1.8, b], [2.52, [210, 8, 92]]]) c.truck(x, 1.54, q, false); c.parking(0.16, 1.7, 5, c.v); c.edge([1, 2.7]); c.people([[0.5, 1.68], [1.6, 1.7], [2.3, 1.7]]);
}

// 구역·레벨·크기마다 고를 수 있는 모형. 1x1 은 울트라 그림(sprites_ultra.js) 열 가지 뒤에 이어 붙는다
const LOTS = {
  1: [null, { '1x1': [hanok, yangok, yangok], '2x1': [townhouse, estate] }, { '1x1': [pilotiVilla, dasedae, shopHouse, pilotiVilla], '2x1': [yeonrip], '2x2': [villas4] }, { '1x1': [officetel, tower1], '2x1': [aptSlab], '2x2': [aptBlock], '3x2': [aptTown] }],
  2: [null, { '1x1': [cafe, conveni], '2x1': [shopRow, foodStreet] }, { '1x1': [kkoma, kkoma], '2x1': [sangga, clinicRow, sangga], '2x2': [complex] }, { '1x1': [], '2x1': [slabOffice], '2x2': [bigTower] }],
  3: [null, { '1x1': [garage], '2x1': [longShed], '2x2': [yard4] }, { '1x1': [], '2x1': [sawFactory], '2x2': [factory4], '3x2': [bigPlant] }, { '1x1': [], '2x1': [sawFactory], '2x2': [chemPlant, smartFactory], '3x2': [bigPlant, smartFactory] }],
};
const listOf = (zone, level, w, h) => (LOTS[zone][level] || {})[w >= h ? `${w}x${h}` : `${h}x${w}`] || [];
const FEW = 4; // 여러 칸짜리는 모형마다 색·높이가 다른 것 네 가지

// 건물 번호(seed)로 고르는 모형 번호. 예전 상자 모형과 새 모형을 섞는다
export function zoneVariant(b, detail = 6) {
  if (b.w * b.h > 1) return b.seed % (FEW * Math.max(1, listOf(b.zone, b.level, b.w, b.h).length));
  const n = listOf(b.zone, b.level, 1, 1).length, old = detail < 6 ? 6 : 10, v = b.seed % (old + n * 2); // 예전 모형은 울트라 그림 열 가지, 그 아래 품질은 여섯 가지
  return v < old ? v : 10 + v - old;
}
export const lotHeight = (zone, level, w, h) => (level === 3 ? (zone === 3 ? 90 : zone === 2 ? (w * h > 2 ? 196 : 130) : 150) : zone === 3 ? 74 : level === 2 ? 74 : 46);

export function zoneLot(K, g, P, zone, level, variant, w, h) {
  const out = { emit: [] }, one = w * h === 1, v = one ? variant - 10 : variant, list = listOf(zone, level, w, h), r = mulberry32(v * 7919 + level * 131 + zone * 17 + w * 5 + h);
  const fn = list[v % list.length];
  if (!fn) { plain(K, g, P, zone, level, r, w, h); return out; }
  const S = props(K, g, P);
  const c = { K, g, P, S, D: K.D, mid: K.D >= 4, fine: K.D >= 6, w, h, out, r, v: (v / list.length) | 0, lamp: K.lamp, shadow: K.shadow, tree: (x, y, s, k, z = 0) => K.tree(g, (a, b, q = 0) => P(a, b, q + z), x, y, s, k) };
  kit(c); more(c); c.r = r; fn(c, out);
  return out;
}
// 모형이 없는 크기: 상자와 창
function plain(K, g, P, zone, level, r, w, h) {
  const { box, windows, roof } = K, m = 0.12, H = [0, 14, 34, zone === 3 ? 30 : 92][level] + r() * 8, col = zone === 1 ? (level === 1 ? [36, 24, 80] : [30, 22, 76]) : zone === 2 ? [205, 22, 56] : [32, 12, 58], glass = zone === 2 ? 'rgba(150,205,240,0.85)' : 'rgba(40,52,70,0.9)', dark = zone === 2 ? 'rgba(110,165,205,0.85)' : 'rgba(30,40,55,0.9)';
  if (zone === 1 && level > 1 && w * h > 2) { // 단지: 통짜 상자 하나가 아니라 여러 동
    box(g, P, 0.04, 0.04, w - 0.04, h - 0.04, 0, 0.8, [98, 26, 48]);
    for (let j = 0; j < h; j++) for (let k = 0; k < (w > 2 ? 2 : 1); k++) { const W1 = w > 2 ? w / 2 : w, x0 = k * W1 + 0.14, x1 = (k + 1) * W1 - 0.16, y0 = j + 0.2, y1 = j + 0.66, T = H * (0.86 + 0.14 * ((j + k) & 1)); box(g, P, x0, y0, x1, y1, 0.8, T, col); windows(g, P, x0, y0, x1, y1, 3, T - 4, Math.round((x1 - x0) * 4), Math.max(1, Math.round(T / 9)), glass, dark, 0.6, 0.5); box(g, P, x0 + 0.2, y0 + 0.12, x0 + 0.5, y1 - 0.1, T + 0.8, 5, [col[0], col[1], col[2] + 6]); }
    return;
  }
  box(g, P, m, m, w - m, h - m - 0.06, 0, H, col); windows(g, P, m, m, w - m, h - m - 0.06, 2, H - 4, w * 3, Math.max(1, Math.round(H / 9)), glass, dark, 0.6, 0.5);
  if (zone === 1 && level === 1) roof(g, P, m - 0.03, m - 0.03, w - m + 0.03, h - m - 0.03, H, 9, [12, 40, 40], true);
  else if (w * h > 2) box(g, P, w * 0.3, h * 0.25, w * 0.6, h * 0.6, H, level === 3 && zone < 3 ? 26 : 6, [col[0], col[1], col[2] + 6]);
}

// ───────── 공사장 ─────────
// 다 지은 모습의 큰 덩어리(boxes: [x0, y0, x1, y1, 높이])만 받아 그 자리에 뼈대를 세운다.
// stage 1 터파기(흙·울타리·굴착기) 2 골조(기둥과 바닥판, 타워크레인) 3 마감(초록 안전망과 비계)
export function siteDraw(K, g, P, w, h, boxes, stage) {
  const S = props(K, g, P), D = K.D, mid = D >= 4;
  S.rect(0.03, 0.03, w - 0.03, h - 0.03, DIRT);
  const big = boxes.filter((b) => b[2] - b[0] > 0.24 && b[3] - b[1] > 0.24 && b[4] > 6).sort((a, b) => b[4] - a[4]), use = [];
  for (const b of big) { if (use.length > 5) break; const q = [Math.max(0.08, b[0]), Math.max(0.08, b[1]), Math.min(w - 0.1, b[2]), Math.min(h - 0.1, b[3]), b[4]]; if (q[2] - q[0] < 0.2 || q[3] - q[1] < 0.2 || use.some((u) => u[0] <= q[0] + 0.03 && u[1] <= q[1] + 0.03 && u[2] >= q[2] - 0.03 && u[3] >= q[3] - 0.03)) continue; use.push(q); }
  if (!use.length) use.push([0.14, 0.14, w - 0.16, h - 0.16, 12]);
  use.sort((a, b) => a[0] + a[1] - b[0] - b[1] || a[2] + a[3] - b[2] - b[3]);
  const H = Math.max(...use.map((b) => b[4])), front = (x0, y0, x1, y1) => [[(u, z) => [x0 + (x1 - x0) * u, y1, z], x1 - x0, 1], [(u, z) => [x1, y1 - (y1 - y0) * u, z], y1 - y0, 0.78]];
  if (stage === 1) {
    for (const [a, b, c, d] of use.slice(0, 3)) { S.rect(a, b, c, d, hsl(30, 24, 34)); S.wall([[a, b, 0], [c, b, 0], [c, b + 0.05, -2], [a + 0.05, b + 0.05, -2]], hsl(28, 24, 26)); if (mid) for (let x = a + 0.1; x < c - 0.04; x += 0.16) for (let y = b + 0.12; y < d; y += 0.2) S.ln([[x, y, 0], [x, y, 3]], '#a4634a', 0.7); }
    const ex = w * 0.52, ey = h * 0.62; S.b(ex, ey, ex + 0.2, ey + 0.13, 0.4, 1.8, [0, 0, 18]); S.b(ex + 0.02, ey + 0.01, ex + 0.15, ey + 0.12, 2.2, 4, [44, 86, 52]); S.ln([[ex + 0.15, ey + 0.06, 5], [ex + 0.26, ey + 0.06, 11], [ex + 0.36, ey + 0.06, 3]], '#e0a51f', 1.7); S.b(ex + 0.34, ey + 0.03, ex + 0.39, ey + 0.1, 0.6, 2.4, [0, 0, 30]);
    for (const [x, y, s] of [[w * 0.22, h * 0.78, 1], [w * 0.8, h * 0.26, 0.8]]) for (const [dx, q] of [[0, 1], [0.05, 0.7]]) { const [u, v] = P(x + dx, y, 0); g.fillStyle = hsl(30, 26, 42 + dx * 100); g.beginPath(); g.moveTo(u - 7 * s * q, v); g.lineTo(u, v - 5 * s * q); g.lineTo(u + 7 * s * q, v); g.lineTo(u, v + 2.4 * s * q); g.closePath(); g.fill(); }
  } else for (const [x0, y0, x1, y1, top] of use) {
    const fl = 7.6, n = Math.max(1, Math.round(top / fl)), f = top / n;
    if (stage === 2) { // 골조: 층마다 바닥판, 사이는 비어 어둡고 기둥이 보인다
      const m = Math.max(1, Math.ceil(n * 0.72)), nx = Math.max(2, Math.round((x1 - x0) / 0.26)), ny = Math.max(2, Math.round((y1 - y0) / 0.26));
      for (let j = 0; j < m; j++) {
        const z = j * f; for (const [F, , k] of front(x0 + 0.05, y0 + 0.05, x1 - 0.05, y1 - 0.05)) S.wall([F(0, z), F(1, z), F(1, z + f - 1.4), F(0, z + f - 1.4)], hsl(28, 8, 24 * k));
        for (let k = 0; k <= nx; k++) { const x = x0 + ((x1 - x0 - 0.05) * k) / nx; S.b(x, y1 - 0.05, x + 0.05, y1, z, f - 1.4, [36, 5, 68], 0); } for (let k = 0; k < ny; k++) { const y = y0 + ((y1 - y0 - 0.05) * k) / ny; S.b(x1 - 0.05, y, x1, y + 0.05, z, f - 1.4, [36, 5, 68], 0); }
        S.b(x0, y0, x1, y1, z + f - 1.4, 1.4, [36, 5, 72], 5);
      }
      const z = m * f; if (mid) for (let x = x0 + 0.06; x < x1; x += 0.13) for (const y of [y0 + 0.08, y1 - 0.05]) S.ln([[x, y, z], [x, y, z + 4]], '#9a5a42', 0.6);
      K.shadow([x0, y0, x1, y1, z]);
    } else { // 마감: 비계에 안전망
      K.box(g, P, x0, y0, x1, y1, 0, top, [36, 6, 66]);
      const e = 0.03, X1 = Math.min(w - 0.03, x1 + e), Y1 = Math.min(h - 0.03, y1 + e), up = top + 2;
      for (const [F, len, k] of front(x0 - 0.01, y0 - 0.01, X1, Y1)) {
        const t = top * 0.86; S.wall([F(0, 0), F(1, 0), F(1, t), F(0, t)], hsl(152, 34, 40 * k)); S.wall([F(0, t), F(1, t), F(1, up), F(0, up)], hsl(150, 22, 58 * k, CAP.on ? 1 : 0.5));
        const line = (a, b, c, wd) => S.ln([a, b], c, wd); for (let z = f; z < up; z += f) line(F(0, z), F(1, z), 'rgba(236,240,238,0.55)', 0.5); for (let j = 0, q = Math.max(2, Math.round(len / 0.2)); j <= q; j++) line(F(j / q, 0), F(j / q, up), 'rgba(236,240,238,0.4)', 0.4);
      }
    }
  }
  if (stage >= 2 && H > 26) { // 타워크레인: 가장 높은 덩어리 뒤쪽
    const b = use.reduce((a, q) => (q[4] > a[4] ? q : a)), x = Math.min(w - 0.1, b[2] + 0.05), y = Math.max(0.08, b[1] + 0.06), z = H + 16, c = '#e2a01c', L = Math.min(1.5, w * 0.5 + 0.4);
    S.ln([[x, y, 0], [x, y, z + 7]], '#8f6a14', 1.9); S.ln([[x, y, 0], [x, y, z + 7]], c, 1); if (mid) for (let q = 3; q < z; q += 4) S.ln([[x - 0.02, y + 0.02, q], [x + 0.02, y - 0.02, q + 3]], '#f0c04a', 0.6);
    S.ln([[x - L, y, z], [x + 0.36, y, z]], c, 1.4); S.ln([[x, y, z + 7], [x - L * 0.8, y, z]], '#6d7276', 0.6); S.ln([[x, y, z + 7], [x + 0.32, y, z]], '#6d7276', 0.6); S.b(x + 0.24, y - 0.03, x + 0.36, y + 0.03, z - 3.4, 3.4, [210, 6, 60]); S.ln([[x - L * 0.6, y, z], [x - L * 0.6, y, z - 12]], '#3a3f44', 0.6); S.b(x - L * 0.6 - 0.04, y - 0.03, x - L * 0.6 + 0.04, y + 0.03, z - 14, 2, [205, 60, 48]);
  }
  // 흰 가설 울타리: 앞 두 면, 드나드는 문은 비운다
  const zf = 5; for (const [a, b] of [[0.04, w * 0.6], [w * 0.6 + 0.2, w - 0.04]]) if (b > a) S.b(a, h - 0.05, b, h - 0.03, 0, zf, [205, 14, 90], 6); S.b(w - 0.05, 0.04, w - 0.03, h - 0.03, 0, zf, [205, 14, 90], 6);
  S.wall([[0.04, h - 0.029, 1.4], [w * 0.6, h - 0.029, 1.4], [w * 0.6, h - 0.029, 2.6], [0.04, h - 0.029, 2.6]], hsl(205, 60, 50));
  if (mid) { S.person(w * 0.66, h - 0.12, 2); S.person(w * 0.3, h - 0.14, 5); }
}
