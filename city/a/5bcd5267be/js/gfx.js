// 그래픽 품질 프리셋(울트라/프로/최상/상/중/하/최하) + 절차적 텍스처(지면 노이즈·구름·물결·반짝임·빛·그레인)
import { mulberry32 } from './world.js';

const KEY = 'gridopolis.gfx';

// 각 항목의 의미
//  dprMax      화면 해상도 배율 상한 (고해상도 모니터에서 픽셀 수를 제한)
//  spriteScale 건물·나무 스프라이트를 미리 그려 둘 배율 (확대했을 때 선명도)
//  detail      스프라이트 디테일 1=기본 2=음영·유리 반사 3=재질 질감·난간·창틀 4=층 띠·옥상 설비·창 색 변화
//  textures    지면 질감 0=없음 1=미세 질감+맨땅 얼룩 2=+큰 명암·풀/모래 결 3=+지형 음영·물가 습기
//  shadows     건물 그림자 0=없음 1=선명 2=부드러움 3=부드러움+접지 그림자(AO)
//  water       물 0=단색 1=하늘 반사+물결 2=+반짝임·물거품 3=+수심 색·태양 반사
//  clouds      0=없음 1=구름 그림자 2=+하늘의 구름(축소 시)
//  post        후처리 0=없음 1=비네트 2=블룸·심도·대기·색보정 3=+넓은 번짐·대기 산란·필름 그레인 4=+하늘빛 그러데이션 5=+고해상도 블룸
//  fx          1=WebGL2 셰이더(fxgl.js)로 물·젖은 노면·하늘·후처리 + 날씨(weather.js). 쓸 수 없으면 water 5·post 5 의 Canvas 2D 방식으로 그린다
//  curves      곡선 0=없음 1=굽은 도로·둥근 막다른 길, 둥근 해안선과 물거품, 지형 색 부드럽게 섞기
// (프로·울트라) detail 5=둥근 건물 모서리·창턱 6=+유리 커튼월 반사 띠, shadows 4=화면 해상도 그대로의 그림자 5=+해 방향을 따르는 나무 그림자,
//  water 4=둥근 해안선·거품 5=+물에 비친 건물(밤엔 불빛), textures 4=지형 색 부드럽게 섞기
// 이전 버전의 최상→상, 상→중, 중→하, 하→최하로 한 칸씩 내렸고, 새 최상을 추가했다
// 'ultra' 키는 저장값 호환 때문에 '최상'을 가리킨다. 새 단계는 'pro'(프로)와 'xultra'(울트라)
export const QUALITY = {
  xultra: {
    name: '울트라', desc: '프로 + GPU 셰이더 — 날씨(비·안개·흐림)와 젖은 노면 반사, 물결·윤슬·수심이 있는 물, 시간대별 햇빛과 톤 매핑 (외장 GPU·최신 내장 GPU 권장)',
    dprMax: 3, spriteScale: 4, detail: 6, textures: 4, grid: 0, shadows: 5, water: 5, clouds: 2, dayNight: true,
    post: 5, cars: 520, carDetail: 3, particles: 1200, puffs: true, ripples: false, cacheZoom: 1.05, curves: 1, fx: 1,
  },
  pro: {
    name: '프로', desc: '최상 + 곡선 — 재질이 다른 다양한 건물, 횡단보도, 부드럽게 회전하는 차량, 굽은 도로와 둥근 막다른 길, 둥근 해안선과 물거품, 부드럽게 섞이는 지형, 둥근 건물 모서리·창턱, 화면 해상도 그대로의 그림자, 하늘빛 색보정 (고성능 PC)',
    dprMax: 2, spriteScale: 4, detail: 6, textures: 4, grid: 0, shadows: 4, water: 4, clouds: 2, dayNight: true,
    post: 4, cars: 480, carDetail: 3, particles: 1000, puffs: true, ripples: false, cacheZoom: 1.05, curves: 1,
  },
  ultra: {
    name: '최상', desc: '실사풍 — 접지 그림자, 지형 음영, 수심 색과 태양 반사, 하늘의 구름, 넓은 번짐·필름 그레인, 정밀한 건물 디테일 (고성능 PC)',
    dprMax: 2, spriteScale: 3, detail: 4, textures: 3, grid: 0, shadows: 3, water: 3, clouds: 2, dayNight: true,
    post: 3, cars: 420, carDetail: 2, particles: 800, puffs: true, ripples: false, cacheZoom: 1.05,
  },
  high: {
    name: '상', desc: '사실적 조명 — 부드러운 그림자, 낮·밤 순환과 야간 조명, 하늘을 비추는 물, 구름 그림자, 블룸·심도 효과',
    dprMax: 2, spriteScale: 3, detail: 3, textures: 2, grid: 0, shadows: 2, water: 2, clouds: 1, dayNight: true,
    post: 2, cars: 320, carDetail: 2, particles: 600, puffs: true, ripples: false, cacheZoom: 1.05,
  },
  medium: {
    name: '중', desc: '질감 있는 지형, 건물 그림자, 물 반사, 입체 차량',
    dprMax: 2, spriteScale: 2, detail: 2, textures: 1, grid: 0.035, shadows: 1, water: 1, clouds: 0, dayNight: false,
    post: 1, cars: 320, carDetail: 1, particles: 500, puffs: true, ripples: false, cacheZoom: 1.05,
  },
  low: {
    name: '하', desc: '기본 그래픽 — 크롬북·모바일 권장',
    dprMax: 1.5, spriteScale: 2, detail: 1, textures: 0, grid: 0.07, shadows: 0, water: 0, clouds: 0, dayNight: false,
    post: 0, cars: 240, carDetail: 0, particles: 400, puffs: false, ripples: true, cacheZoom: 1.05,
  },
  lowest: {
    name: '최하', desc: '저사양 기기용 — 해상도·차량 수·효과를 줄여 가장 가볍게',
    dprMax: 1, spriteScale: 1, detail: 1, textures: 0, grid: 0.07, shadows: 0, water: 0, clouds: 0, dayNight: false,
    post: 0, cars: 90, carDetail: 0, particles: 120, puffs: false, ripples: false, cacheZoom: 99,
  },
};
export const QUALITY_ORDER = ['xultra', 'pro', 'ultra','high', 'medium', 'low', 'lowest'];
// v1 저장값(4단계)을 같은 화질의 새 이름으로 옮긴다
const MIGRATE_V1 = { ultra: 'high', high: 'medium', medium: 'low', low: 'lowest' };

// 기기 프로필별 기본 품질 (device.js 가 넘겨줌)
export function defaultQuality(profile) {
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
  if (cores <= 2 || mem <= 2) return 'lowest';
  if (profile === 'mobile') return mem >= 8 && cores >= 8 ? 'medium' : 'low';
  if (profile === 'chromebook') return cores >= 8 && mem >= 8 ? 'medium' : 'low';
  return cores >= 8 && mem >= 8 ? 'high' : 'medium';
}

// 울트라 세부 설정의 기본값. weather 는 'auto' 또는 weather.js 의 상태 이름, fps 0=모니터 주사율
export const ULTRA_DEFAULT = { scale: 1, weather: 'auto', bloom: true, dof: false, refl: true, clouds: true, sway: true, relief: true, rim: true, rays: true, fps: 0 };

export function loadGfx(profile = 'pc') {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s) {
      const q = s.v >= 2 ? s.q : MIGRATE_V1[s.q];
      if (QUALITY[q]) return { v: 2, q, dayNight: s.dayNight !== false, auto: s.auto ?? profile !== 'pc', opt: { ...ULTRA_DEFAULT, ...s.opt } };
    }
  } catch { /* 저장값 없음 */ }
  return { v: 2, q: defaultQuality(profile), dayNight: true, auto: profile !== 'pc', opt: { ...ULTRA_DEFAULT } };
}
export function saveGfx(s) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...s, v: 2 })); } catch { /* 저장 불가 */ }
}

// ───────── 절차적 텍스처 ─────────
const fade = (t) => t * t * (3 - 2 * t);

// 이음매 없이 반복되는 fBm 값 노이즈 (0..1)
function fbmTile(size, base, octaves, seed) {
  const r = mulberry32(seed);
  const out = new Float32Array(size * size);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const cells = base << o;
    const lat = new Float32Array(cells * cells);
    for (let k = 0; k < lat.length; k++) lat[k] = r();
    for (let y = 0; y < size; y++) {
      const fy = (y * cells) / size, iy = fy | 0, ty = fade(fy - iy);
      const y0 = (iy % cells) * cells, y1 = ((iy + 1) % cells) * cells;
      for (let x = 0; x < size; x++) {
        const fx = (x * cells) / size, ix = fx | 0, tx = fade(fx - ix);
        const x0 = ix % cells, x1 = (ix + 1) % cells;
        const a = lat[y0 + x0] + (lat[y0 + x1] - lat[y0 + x0]) * tx;
        const b = lat[y1 + x0] + (lat[y1 + x1] - lat[y1 + x0]) * tx;
        out[y * size + x] += (a + (b - a) * ty) * amp;
      }
    }
    total += amp; amp *= 0.5;
  }
  for (let k = 0; k < out.length; k++) out[k] /= total;
  return out;
}

// 셰이더용 노이즈 256² RGBA: r,g=기울기(128이 평평) b=fBm 높이(명암 펼침) a=1
export function noiseData() {
  const size = 256, n = fbmTile(size, 4, 6, 71), data = new Uint8Array(size * size * 4);
  let lo = 1, hi = 0;
  for (const v of n) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const at = (x, y) => n[((y + size) % size) * size + ((x + size) % size)];
  const b8 = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = (y * size + x) * 4;
    data[k] = b8(128 + (at(x + 1, y) - at(x - 1, y)) * 1500);
    data[k + 1] = b8(128 + (at(x, y + 1) - at(x, y - 1)) * 1500);
    data[k + 2] = b8(((n[y * size + x] - lo) / (hi - lo)) * 255);
    data[k + 3] = 255;
  }
  return { size, data };
}

// 땅안개 띠(울트라): 가로로 이어지는 안개 덩어리. 위아래로 옅어져 깊이 순서 사이사이에 겹쳐 놓을 수 있다
export function fogStrip([r, g, b]) {
  const S = 256, HT = 64, n = fbmTile(S, 3, 5, 91);
  const c = document.createElement('canvas');
  c.width = S; c.height = HT;
  const x2 = c.getContext('2d'), img = x2.createImageData(S, HT), d = img.data;
  for (let y = 0; y < HT; y++) for (let x = 0; x < S; x++) {
    const v = y / (HT - 1), env = fade(Math.min(1, v / 0.62)) * fade(Math.min(1, (1 - v) / 0.38));
    const k = (y * S + x) * 4, t = Math.max(0, Math.min(1, (n[y * 2 * S + x] - 0.28) / 0.36));
    d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = Math.round(env * (0.35 + 0.65 * t) * 255);
  }
  x2.putImageData(img, 0, 0);
  return c;
}

function canvasFrom(size, pixel) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const d = img.data;
  for (let k = 0; k < size * size; k++) {
    const [r, gg, b, a] = pixel(k);
    d[k * 4] = r; d[k * 4 + 1] = gg; d[k * 4 + 2] = b; d[k * 4 + 3] = a;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function radial(size, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [t, col] of stops) grd.addColorStop(t, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  return c;
}

const clamp1 = (t) => Math.max(0, Math.min(1, t));

// 이음매 없는 결 타일: 가장자리에 걸친 선은 반대쪽에도 한 번 더 긋는다
function strokeTile(size, groups) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.lineCap = 'round';
  for (const { color, width, lines } of groups) {
    g.strokeStyle = color; g.lineWidth = width; g.beginPath();
    for (const [x, y, dx, dy, bend] of lines) for (const ox of [0, -size, size]) for (const oy of [0, -size, size]) {
      const X = x + ox, Y = y + oy;
      if (X < -40 || X > size + 40 || Y < -40 || Y > size + 40) continue;
      g.moveTo(X, Y); g.quadraticCurveTo(X + dx / 2, Y + dy / 2 + bend, X + dx, Y + dy);
    }
    g.stroke();
  }
  return c;
}

// 풀 결: 뭉쳐 자라도록 노이즈가 높은 곳에만 짧은 풀잎을 세운다 (월드 1px = 2텍셀)
function grassTile() {
  const S = 768, N = 256, r = mulberry32(311), n = fbmTile(N, 8, 3, 313);
  const lines = (count) => {
    const out = [];
    while (out.length < count) {
      const x = r() * S, y = r() * S;
      if (n[((y / 3) | 0) * N + ((x / 3) | 0)] < 0.36 + r() * 0.28) continue;
      out.push([x, y, (r() - 0.5) * 4, -(3 + r() * 5), 0]);
    }
    return out;
  };
  return strokeTile(S, [
    { color: 'rgba(16,40,10,0.34)', width: 1.15, lines: lines(5200) },
    { color: 'rgba(198,212,120,0.34)', width: 1, lines: lines(4200) },
  ]);
}

// 모래 결: 바람이 만든 옆으로 누운 잔물결
function sandTile() {
  const S = 512, r = mulberry32(331);
  const lines = (count) => Array.from({ length: count }, () => [r() * S, r() * S, 12 + r() * 24, (r() - 0.5) * 3, (r() - 0.6) * 5]);
  return strokeTile(S, [
    { color: 'rgba(112,82,44,0.2)', width: 1.4, lines: lines(620) },
    { color: 'rgba(255,248,222,0.3)', width: 1.2, lines: lines(520) },
  ]);
}

let TEX = null;
export function textures() {
  if (TEX) return TEX;
  const S = 256;
  const r = mulberry32(4242);
  // 지면: 중간 회색(128) 주변의 명암 노이즈 → soft-light로 덮으면 색은 유지하고 질감만 생김
  const gn = fbmTile(S, 4, 6, 11);
  const ground = canvasFrom(S, (k) => {
    const v = 128 + (gn[k] - 0.5) * 170 + (r() - 0.5) * 46;
    const c = Math.max(0, Math.min(255, v));
    return [c, c, c, 255];
  });
  // 큰 얼룩(풀밭 색 변화)
  const mn = fbmTile(S, 2, 4, 23);
  const macro = canvasFrom(S, (k) => { const c = Math.max(0, Math.min(255, 128 + (mn[k] - 0.5) * 200)); return [c, c, c, 255]; });
  // 맨땅 얼룩: 마른 풀(누런색)·이끼 낀 짙은 풀·드러난 흙. 투명 바탕이라 지형 색 위에 그대로 얹는다
  const dry = fbmTile(S, 5, 5, 131), wet = fbmTile(S, 4, 5, 149), dirt = fbmTile(S, 9, 4, 167);
  const stain = canvasFrom(S, (k) => {
    const a = fade(clamp1((dry[k] - 0.52) / 0.16)) * 0.42, b = fade(clamp1((wet[k] - 0.52) / 0.16)) * 0.36;
    const d = fade(clamp1((dirt[k] - 0.64) / 0.1)) * 0.5, t = a + b + d;
    if (t < 0.004) return [0, 0, 0, 0];
    const mix = (x, y, z) => (x * a + y * b + z * d) / t;
    return [mix(176, 24, 122), mix(160, 52, 98), mix(84, 22, 64), Math.min(0.55, t) * 255];
  });
  // 모래 얼룩: 젖은 자리만 갈색으로
  const sandStain = canvasFrom(S, (k) => [122, 92, 52, fade(clamp1((wet[k] - 0.5) / 0.2)) * 0.26 * 255]);
  const blades = grassTile(), dunes = sandTile();
  // 구름 그림자: 덩어리 모양 알파
  const cn = fbmTile(S, 3, 5, 37);
  const cloud = canvasFrom(S, (k) => {
    const t = Math.max(0, Math.min(1, (cn[k] - 0.5) / 0.2));
    return [18, 28, 48, Math.round(fade(t) * 255)];
  });
  // 하늘의 구름: 같은 모양을 흰색(윗면)과 푸른 회색(아랫면 그늘)으로
  const cloudLit = canvasFrom(S, (k) => {
    const t = Math.max(0, Math.min(1, (cn[k] - 0.52) / 0.2));
    const core = Math.max(0, Math.min(1, (cn[k] - 0.62) / 0.2));
    const c = 236 + core * 19;
    return [c, c, Math.min(255, c + 4), Math.round(fade(t) * 235)];
  });
  const cloudShade = canvasFrom(S, (k) => {
    const t = Math.max(0, Math.min(1, (cn[k] - 0.55) / 0.2));
    return [120, 132, 156, Math.round(fade(t) * 200)];
  });
  // 필름 그레인 (128px, 중간 회색 주변)
  const grain = canvasFrom(128, () => { const c = 128 + (r() - 0.5) * 120; return [c, c, c, 255]; });
  // 물결
  const wn = fbmTile(S, 8, 4, 53);
  const ripple = canvasFrom(S, (k) => { const c = Math.max(0, Math.min(255, 128 + (wn[k] - 0.5) * 260)); return [c, c, c, 255]; });
  // 햇빛 반짝임: 드문드문한 밝은 점
  const sparkle = document.createElement('canvas');
  sparkle.width = sparkle.height = S;
  const sg = sparkle.getContext('2d');
  for (let k = 0; k < 110; k++) {
    sg.fillStyle = `rgba(255,250,235,${0.5 + r() * 0.5})`;
    sg.fillRect((r() * S) | 0, (r() * S) | 0, 1 + ((r() * 3) | 0), 1);
  }
  TEX = {
    ground, macro, stain, sandStain, blades, dunes, cloud, cloudLit, cloudShade, grain, ripple, sparkle,
    glow: radial(64, [[0, 'rgba(255,226,170,1)'], [0.25, 'rgba(255,200,120,0.45)'], [1, 'rgba(255,180,90,0)']]),
    beam: radial(64, [[0, 'rgba(255,248,226,1)'], [0.35, 'rgba(255,240,205,0.42)'], [1, 'rgba(255,236,200,0)']]),
    red: radial(32, [[0, 'rgba(255,60,40,1)'], [1, 'rgba(255,40,20,0)']]),
    puff: radial(64, [[0, 'rgba(232,232,236,1)'], [0.5, 'rgba(225,225,230,0.55)'], [1, 'rgba(220,220,226,0)']]),
    puffDark: radial(64, [[0, 'rgba(45,45,48,1)'], [0.5, 'rgba(50,50,54,0.55)'], [1, 'rgba(55,55,60,0)']]),
  };
  return TEX;
}
