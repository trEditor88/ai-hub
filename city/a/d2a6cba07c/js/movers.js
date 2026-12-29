// 움직이는 배와 비행기: 항구·해군 기지의 선박, 공항·공군 기지의 여객기와 전투기.
// 화면 연출만 담당한다 (저장하지 않고, 시뮬레이션 값에도 영향을 주지 않는다).
import { W, H, TW, TH, TERRAIN, BUILDINGS } from './config.js';
import { plan, pose, clashes } from './movers_air.js';
import { SHIPS, JETS, kit, jetOutline, drawPlaneHD, drawShipHD } from './movers_art.js';

const HW = TW / 2, HH = TH / 2, TAU = Math.PI * 2;
const iso = (x, y, z = 0) => [(x - y) * HW, (x + y) * HH - z];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const GAP = 2.4;           // 함대의 배 간격 (항로를 따라 잰 칸 수)
const MAX_SHIPS = 24;      // 화면에 유지하는 배 수 상한
const MAX_PLANES = 28;     // 동시에 이착륙하는 비행기 상한
const SHIP_K = 0.8;        // 배 그림 크기 (1 = 예전 크기)
const LIVERY = [[212, 70, 36], [356, 68, 44], [168, 60, 30], [28, 80, 48]]; // 여객기 꼬리 색

const NAVY_KINDS = ['destroyer', 'carrier', 'frigate', 'sub', 'corvette', 'amphib']; // 상 이상에서 늘 보이는 군함 6종
const JET_GROUPS = [['f22', 'f35'], ['b2'], ['harrier'], ['f14', 'a18'], ['f18', 'f22']];           // 상 이상의 공군 기지 출격 순서 (한 조가 뜨고, 다음 차례에 내린다)
const PORT_FLEET = { port: ['ferry', 'fishing', 'cargo'], megaport: ['container', 'tanker', 'ferry', 'cargo', 'container'] };
const BOXES = ['hsl(8,65%,48%)', 'hsl(205,60%,44%)', 'hsl(42,75%,52%)', 'hsl(140,40%,40%)'];

export class Movers {
  constructor() {
    this.world = null;
    this.key = '';
    this.fleets = new Map();   // 건물 id → 선단
    this.flights = [];
    this.timer = new WeakMap(); // 기지·공항별 다음 이착륙까지 남은 시간과 순번
    this.detail = 1;            // 그래픽 품질 (renderer 가 매 프레임 넣는다)
    this.zoom = 1;
    this.airports = [];
    this.bases = [];
    this.t = 0;
    this.inv = null;
  }

  // ───────── 갱신 ─────────
  update(game, dt, simSpeed) {
    const w = game.world;
    this.inv = game.state.nation ? game.state.nation.inv : null;
    const navy = this.navyList();
    const key = `${w.structVersion}|${navy.join()}`;
    if (w !== this.world || key !== this.key) {
      if (w !== this.world) { this.fleets.clear(); this.flights = []; }
      this.world = w; this.key = key;
      this.rebuild(navy);
    }
    if (simSpeed === 0) return;
    this.t += dt;
    for (const f of this.fleets.values()) this.sail(f, dt);
    this.updateFlights(dt);
  }

  // 해군 기지 함대 구성: 보유한 함정을 우선 보여 주고, 아직 없으면 기본 초계 함대
  navyList() {
    const inv = this.inv || {}, out = [];
    if (this.detail >= 3) { // 여섯 자리를 서로 다른 함종으로: 고속정을 보유했으면 아직 없는 함종 하나와 바꾼다
      const has = (k) => (k === 'sub' ? (inv.ssk || 0) + (inv.aip || 0) + (inv.ssn || 0) + (inv.ssbn || 0) : inv[k] || 0) > 0;
      const list = NAVY_KINDS.slice(), gap = has('patrol') ? list.findLastIndex((k) => !has(k)) : -1;
      if (gap >= 0) list[gap] = 'patrol';
      return list;
    }
    for (const [id, max] of [['carrier', 1], ['destroyer', 2], ['frigate', 2], ['corvette', 2], ['amphib', 1], ['patrol', 2]]) {
      for (let k = 0; k < Math.min(max, inv[id] || 0); k++) out.push(id);
    }
    if (!out.length) out.push('destroyer', 'frigate', 'frigate', 'corvette');
    if ((inv.ssk || 0) + (inv.aip || 0) + (inv.ssn || 0) + (inv.ssbn || 0) > 0) out.splice(5, 0, 'sub');
    return out.slice(0, 6);
  }

  rebuild(navy) {
    const w = this.world, live = new Set();
    this.airports = w.buildings.filter((b) => BUILDINGS[b.type] && BUILDINGS[b.type].airport);
    this.bases = w.buildings.filter((b) => b.type === 'airbase');
    this.flights = this.flights.filter((p) => this.airports.includes(p.ap) || this.bases.includes(p.ap));
    let total = 0;
    for (const b of w.buildings) {
      const isNavy = b.type === 'navalbase';
      if (!isNavy && !PORT_FLEET[b.type]) continue;
      if (total >= MAX_SHIPS) break;
      const kinds = (isNavy ? navy : PORT_FLEET[b.type]).slice(0, MAX_SHIPS - total);
      const old = this.fleets.get(b.id);
      // 항로가 그대로 뚫려 있고 구성이 같으면 배 위치를 유지한다
      let f = old && old.kinds.join() === kinds.join() && old.routes.every((r) => r.tiles.every((i) => this.sea(i))) ? old : null;
      if (!f) f = this.makeFleet(b, kinds, isNavy);
      if (!f) { this.fleets.delete(b.id); continue; }
      this.fleets.set(b.id, f);
      live.add(b.id);
      total += f.ships.length;
    }
    for (const id of this.fleets.keys()) if (!live.has(id)) this.fleets.delete(id);
  }

  // ───────── 항로 ─────────
  sea(i) { const w = this.world; return w.terrain[i] === TERRAIN.WATER && !w.road[i] && !w.rail[i]; } // 다리는 통과하지 않는다
  seaAt(x, y) { const tx = Math.floor(x), ty = Math.floor(y); return tx >= 0 && ty >= 0 && tx < W && ty < H && this.sea(ty * W + tx); }
  open(i) {
    const x = i % W, y = (i / W) | 0;
    return x > 0 && y > 0 && x < W - 1 && y < H - 1 && this.sea(i - 1) && this.sea(i + 1) && this.sea(i - W) && this.sea(i + W);
  }

  // 부두 앞 물 칸에서 출발하는 최단 비용 탐색 (물가 칸은 비용 4배 → 되도록 가운데로 다닌다)
  explore(start) {
    const cost = new Map([[start, 0]]), from = new Map(), buckets = [[start]], MAX = 70;
    for (let c = 0; c < buckets.length && c <= MAX; c++) {
      for (const i of buckets[c] || []) {
        if (cost.get(i) !== c) continue;
        const x = i % W, y = (i / W) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const j = ny * W + nx;
          if (!this.sea(j) || (dx && dy && (!this.sea(y * W + nx) || !this.sea(ny * W + x)))) continue;
          const n = c + (this.open(j) ? 1 : 4) * (dx && dy ? 1.4 : 1);
          const nc = Math.round(n);
          if (nc > MAX || (cost.has(j) && cost.get(j) <= nc)) continue;
          cost.set(j, nc); from.set(j, i);
          (buckets[nc] || (buckets[nc] = [])).push(j);
        }
      }
    }
    return { cost, from };
  }

  makeFleet(b, kinds, isNavy) {
    // 건물 둘레 2칸 안의 물 칸 중 가장 넓은 바다로 이어지는 곳이 부두 앞
    const near = [];
    for (let y = b.y - 2; y < b.y + b.h + 2; y++) for (let x = b.x - 2; x < b.x + b.w + 2; x++) {
      if (x >= 0 && y >= 0 && x < W && y < H && this.sea(y * W + x)) near.push(y * W + x);
    }
    let best = null, dock = -1;
    const seen = new Set();
    for (const i of near) {
      if (seen.has(i)) continue;
      const e = this.explore(i);
      for (const j of e.cost.keys()) seen.add(j);
      if (!best || e.cost.size > best.cost.size) { best = e; dock = i; }
    }
    if (!best) return null;
    const dx = dock % W, dy = (dock / W) | 0;
    let targets = [...best.cost.keys()].filter((i) => this.open(i));
    if (!targets.length) targets = [...best.cost.keys()];
    // 항로 끝: 부두에서 먼 곳. 항구의 배는 서로 다른 방향의 끝을 고른다
    const ends = [], nRoute = isNavy ? 1 : Math.min(3, kinds.length);
    for (let r = 0; r < nRoute; r++) {
      let pick = dock, score = -1;
      for (const i of targets) {
        const x = i % W, y = (i / W) | 0;
        let s = Math.hypot(x - dx, y - dy);
        for (const e of ends) s = Math.min(s, Math.hypot(x - (e % W), y - ((e / W) | 0)));
        if (s > score) { score = s; pick = i; }
      }
      ends.push(pick);
    }
    const routes = ends.map((end) => this.makeRoute(best.from, dock, end));
    const f = { b, kinds, isNavy, routes, ships: [], s: 0, wait: 0 };
    const gap = GAP;
    kinds.forEach((kind, k) => {
      const route = routes[k % routes.length];
      if (isNavy && k && k * gap > route.len - 1) return; // 좁은 물에서는 겹치지 않게 척수를 줄인다
      f.ships.push({ kind, route, s: isNavy ? -k * gap : (route.len * (k / kinds.length + k * 0.13)) % (route.len || 1),
        wait: 0, x: 0, y: 0, hx: 1, hy: 0, key: -1, moving: false });
    });
    for (const sh of f.ships) this.place(f, sh, 1);
    return f;
  }

  // 왕복 항로를 닫힌 선으로 만든다: 갈 때와 올 때가 겹치지 않게 진행 방향 오른쪽으로 비켜 간다
  makeRoute(from, dock, end) {
    const tiles = [end];
    while (tiles[tiles.length - 1] !== dock) tiles.push(from.get(tiles[tiles.length - 1]));
    tiles.reverse();
    const path = tiles.map((i) => [(i % W) + 0.5, ((i / W) | 0) + 0.5]);
    const loop = path.concat(path.slice(1, -1).reverse());
    const n = loop.length;
    let pts = loop.map(([x, y], k) => {
      const a = loop[(k + n - 1) % n], c = loop[(k + 1) % n];
      const tx = c[0] - a[0], ty = c[1] - a[1], d = Math.hypot(tx, ty);
      if (!d) return [x, y];
      const ox = x - (ty / d) * 0.48, oy = y + (tx / d) * 0.48;
      return this.seaAt(ox, oy) ? [ox, oy] : [x, y];
    });
    for (let pass = 0; pass < 5; pass++) {
      pts = pts.map(([x, y], k) => {
        const a = pts[(k + n - 1) % n], c = pts[(k + 1) % n];
        const nx = (a[0] + 2 * x + c[0]) / 4, ny = (a[1] + 2 * y + c[1]) / 4;
        return this.seaAt(nx, ny) ? [nx, ny] : [x, y];
      });
    }
    const acc = [0];
    for (let k = 1; k <= n; k++) acc.push(acc[k - 1] + Math.hypot(pts[k % n][0] - pts[k - 1][0], pts[k % n][1] - pts[k - 1][1]));
    return { tiles, pts, acc, len: n > 2 ? acc[n] : 0 };
  }

  sample(route, s) {
    const { pts, acc, len } = route, n = pts.length;
    if (!len) return pts[0];
    s = ((s % len) + len) % len;
    let lo = 0, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (acc[m] <= s) lo = m; else hi = m; }
    const a = pts[lo], b = pts[hi % n], u = (s - acc[lo]) / (acc[hi] - acc[lo] || 1);
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  }

  place(f, sh, dt) {
    const p = this.sample(sh.route, sh.s), a = this.sample(sh.route, sh.s - 0.6), c = this.sample(sh.route, sh.s + 0.6);
    let tx = c[0] - a[0], ty = c[1] - a[1], d = Math.hypot(tx, ty);
    if (d > 0.05) { // 뱃머리는 천천히 돌아간다
      tx /= d; ty /= d;
      const u = Math.min(1, dt * 2.5);
      let hx = sh.hx + (tx - sh.hx) * u, hy = sh.hy + (ty - sh.hy) * u, m = Math.hypot(hx, hy);
      if (m < 0.1) { hx = -sh.hy; hy = sh.hx; m = 1; }
      sh.hx = hx / m; sh.hy = hy / m;
    }
    sh.x = p[0]; sh.y = p[1];
    // 깊이 순서: 선체에서 화면 앞쪽으로 가장 나온 칸
    const half = SHIPS[sh.kind].L * SHIP_K * (SHIPS[sh.kind].k || 1) * 0.45, fr = sh.hx + sh.hy >= 0 ? half : -half;
    const kx = clamp(Math.floor(sh.x + sh.hx * fr), 0, W - 1), ky = clamp(Math.floor(sh.y + sh.hy * fr), 0, H - 1);
    sh.key = ky * W + kx;
  }

  sail(f, dt) {
    if (f.isNavy) { // 함대는 한 줄로 함께 움직인다
      f.s += dt * 0.55;
      f.ships.forEach((sh, k) => { sh.moving = sh.route.len > 0; sh.s = f.s - k * GAP; this.place(f, sh, dt); });
      return;
    }
    for (const sh of f.ships) {
      const len = sh.route.len;
      sh.moving = false;
      if (!len) continue;
      if (sh.wait > 0) { sh.wait -= dt; continue; }
      const next = sh.s + dt * (sh.kind === 'ferry' || sh.kind === 'fishing' ? 0.6 : 0.42);
      if (next >= len) { sh.s = 0; sh.wait = 5 + Math.random() * 5; } else { sh.s = next; sh.moving = true; } // 부두에서 정박
      this.place(f, sh, dt);
    }
  }

  // 객체 그리기 순서에 끼워 넣기 위한 칸 → 배 목록
  shipsByTile() {
    const at = new Map();
    for (const f of this.fleets.values()) for (const sh of f.ships) {
      let a = at.get(sh.key);
      if (!a) at.set(sh.key, (a = []));
      a.push(sh);
    }
    return at;
  }

  // ───────── 배 그리기 ─────────
  drawShip(g, sh, Lt, view) {
    const [bx, by] = iso(sh.x, sh.y);
    if (bx < view.x0 - 90 || bx > view.x1 + 90 || by < view.y0 - 60 || by > view.y1 + 90) return;
    const S = SHIPS[sh.kind], L = S.L, wd = S.wd, hx = sh.hx, hy = sh.hy;
    const m = Lt.mul, lf = (m[0] + m[1] + m[2]) / 765;
    const bob = Math.sin(this.t * 2 + sh.x + sh.y) * 0.5, K = SHIP_K * (S.k || 1);
    const hd = this.detail >= 3 && this.zoom >= 0.7; // 멀리서는 세부가 안 보이므로 기본 그림
    const tools = kit(g, { x: sh.x, y: sh.y, z: bob, hx, hy }, K, lf), { at, poly, prism, rect, col } = tools;

    // 물살
    if (sh.moving) {
      g.lineWidth = 1.4; g.lineCap = 'round';
      const phase = (this.t * 1.6) % 1;
      for (let k = 0; k < 3; k++) {
        const u = (k + phase) / 3, back = -L * 0.45 - u * 1.1, spread = wd * 0.7 + u * 0.4;
        g.strokeStyle = `rgba(235,248,255,${(1 - u) * 0.55 * (0.35 + lf * 0.65)})`;
        const a = at(back, spread, -bob / K), b = at(back + 0.3, 0, -bob / K), c = at(back, -spread, -bob / K);
        g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(b[0], b[1], c[0], c[1]); g.stroke();
      }
    }
    const h = S.hh;
    const hullShape = [[-L / 2, -wd], [L * 0.22, -wd], [L / 2, 0], [L * 0.22, wd], [-L / 2, wd]];
    // 물 위 그림자
    poly(hullShape.map(([f, r]) => at(f * 1.04, r * 1.35 + 0.05, -bob / K)), 'rgba(6,20,40,0.28)');
    if (!hd) prism(hullShape, 0, h, S.hull, S.deck);

    const gray = [210, 7, 66], white = [0, 0, 92], dark = [215, 12, 28];
    if (hd) drawShipHD(g, sh, S, tools, this.detail >= 6, this.t, K, bob);
    else switch (sh.kind) {
      case 'carrier':
        g.strokeStyle = `rgba(255,255,255,${0.75 * lf})`; g.lineWidth = 0.8; g.setLineDash([5, 4]);
        { const a = at(-L * 0.46, -0.06, h), b = at(L * 0.4, -0.06, h); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
        g.setLineDash([]);
        for (const f of [-0.55, -0.2, 0.15]) prism([[f + 0.16, 0.1], [f - 0.06, 0.02], [f - 0.02, 0.1], [f - 0.06, 0.18]], h, h + 1.5, gray, [210, 6, 72]);
        rect(-0.1, 0.25, 0.06, h, h + 9, gray); rect(0, 0.14, 0.04, h + 9, h + 15, dark);
        break;
      case 'destroyer': case 'frigate': case 'corvette':
        rect(-L * 0.2, L * 0.12, wd * 0.7, h, h + 5, gray);
        rect(-L * 0.04, L * 0.08, wd * 0.5, h + 5, h + 9, gray);
        rect(-L * 0.13, -L * 0.07, wd * 0.25, h + 5, h + 12, dark);
        rect(L * 0.22, L * 0.29, wd * 0.3, h, h + 3, gray);            // 함포
        { const a = at(0, 0, h + 9), b = at(0, 0, h + 19); g.strokeStyle = col(dark, 10); g.lineWidth = 1; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
        break;
      case 'patrol': rect(-L * 0.18, L * 0.12, wd * 0.65, h, h + 4, white); break;
      case 'amphib': rect(-L * 0.05, L * 0.22, wd * 0.8, h, h + 6, gray); rect(L * 0.02, L * 0.15, wd * 0.55, h + 6, h + 10, gray); break;
      case 'sub': rect(-L * 0.05, L * 0.12, wd * 0.45, h, h + 6, [220, 10, 22]); break;
      case 'container':
        rect(-L * 0.46, -L * 0.3, wd * 0.75, h, h + 12, white);        // 선교
        for (let k = 0; k < 5; k++) {
          const f0 = -L * 0.26 + k * L * 0.12;
          for (const [s, c] of [[-1, k % 4], [1, (k + 2) % 4]]) {
            const lv = 3 + ((k + (s > 0 ? 1 : 0)) % 3) * 2, base = [[f0, s * wd * 0.04], [f0 + L * 0.105, s * wd * 0.04], [f0 + L * 0.105, s * wd * 0.82], [f0, s * wd * 0.82]];
            const hue = [8, 205, 42, 140][c];
            prism(base, h, h + lv, [hue, 62, 44], [hue, 62, 56]);
          }
        }
        break;
      case 'tanker':
        rect(-L * 0.46, -L * 0.28, wd * 0.75, h, h + 10, white);
        for (const f of [-0.12, 0.08, 0.28]) rect(L * f, L * (f + 0.14), wd * 0.6, h, h + 3, [12, 45, 48]);
        break;
      case 'cargo':
        rect(-L * 0.45, -L * 0.25, wd * 0.7, h, h + 9, white);
        rect(-L * 0.15, L * 0.05, wd * 0.65, h, h + 4, [30, 45, 50]); rect(L * 0.09, L * 0.24, wd * 0.6, h, h + 3, [205, 40, 45]);
        break;
      case 'ferry':
        rect(-L * 0.4, L * 0.22, wd * 0.8, h, h + 5, white); rect(-L * 0.28, L * 0.1, wd * 0.6, h + 5, h + 9, white);
        rect(-L * 0.18, -L * 0.09, wd * 0.25, h + 9, h + 14, [4, 65, 46]);
        break;
      case 'fishing': rect(-L * 0.28, L * 0.02, wd * 0.6, h, h + 6, white); break;
    }
    // 밤: 항해등
    if (Lt.night > 0.3) {
      g.globalAlpha = clamp((Lt.night - 0.3) * 2, 0, 1);
      for (const [f, r, z, c] of [[L * 0.42, -wd * 0.3, h + 2, '#ff5a4a'], [L * 0.42, wd * 0.3, h + 2, '#5cff8a'], [0, 0, h + 14, '#fff6d0'], [-L * 0.45, 0, h + 3, '#ffe9a8']]) {
        const [px, py] = at(f, r, z); g.fillStyle = c; g.beginPath(); g.arc(px, py, 1.4, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
    }
  }

  // ───────── 비행기 ─────────
  // 모든 비행기는 이륙해서 멀리 사라지거나, 멀리서 날아와 착륙한다 (선회 비행 없음)
  runway(b) {
    const def = BUILDINGS[b.type], mil = b.type === 'airbase';
    // 활주로·유도로 중심선은 sprites 와 맞춘다
    const ry = b.y + (mil ? 2.35 : def.h - (def.art.small ? 0.65 : 0.75));
    const ty = mil ? b.y + 1.7 : ry - (def.art.small ? 0.54 : 0.68);
    return { rx0: b.x + 0.5, ry, ty, run: def.w - 1 };
  }

  // 다음에 띄우거나 내릴 비행 묶음 (전투기는 2~4대가 한 조)
  sortie(b, n) {
    const def = BUILDINGS[b.type], mil = b.type === 'airbase', inv = this.inv || {};
    const rw = this.runway(b), dep = n % 2 === 0, list = [];
    const rich = this.detail >= 3, group = JET_GROUPS[(n >> 1) % JET_GROUPS.length];
    const support = (rich ? 0 : inv.bomber || 0) + (inv.aew || 0) + (inv.tanker || 0) > 0;
    if (mil && !(support && n % 5 >= 3)) {
      if (rich && group[0] === 'b2') return [plan({ ...rw, ap: b, dep, type: 'bomber', model: 'b2', slot: 0, delay: 0, stop: rw.run - 0.6, s: 1.3 })];
      if (rich && group[0] === 'harrier') { // 해리어: 활주로 끝에서 두 대가 차례로 수직 이착륙
        return [0, 1].map((k) => plan({ ...rw, ap: b, dep, type: 'vtol', model: 'harrier', slot: 0, delay: k * 5.2, pad: rw.run - 0.6 - k * 0.1, s: 1.15 }));
      }
      const fighters = (inv.harrier || 0) + (inv.lightatk || 0) + (inv.fighter || 0) + (inv.stealth || 0) + (inv.attacker || 0);
      const size = clamp(Math.ceil(fighters / 4) + 1, 2, 4);
      for (let k = 0; k < size; k++) {
        list.push(plan({ ...rw, ap: b, dep, type: 'jet', slot: [0, -0.8, 0.8, -1.6][k], delay: k * 2,
          stop: rw.run - 0.4 - k * 1.1, s: 1.15, stealth: k < (inv.stealth || 0), model: rich ? group[k % group.length] : undefined }));
      }
    } else {
      const type = mil ? 'heavy' : 'liner';
      list.push(plan({ ...rw, ap: b, dep, type, slot: 0, delay: 0, stop: rw.run - 0.6,
        s: mil ? 1.2 : def.airport === 2 ? 1.25 : 0.95, radome: mil && (inv.aew || 0) > 0,
        livery: LIVERY[(b.id + n) % LIVERY.length] }));
    }
    return list;
  }

  updateFlights(dt) {
    this.flights = this.flights.filter((p) => this.t - p.t0 <= p.dur);
    for (const ap of this.airports.concat(this.bases)) {
      let st = this.timer.get(ap);
      if (!st) this.timer.set(ap, (st = { left: Math.random() * 3, n: ap.id % 2 }));
      st.left -= dt;
      if (st.left > 0) continue;
      const list = this.sortie(ap, st.n);
      if (this.flights.length + list.length > MAX_PLANES || clashes(this.flights, ap, list, this.t)) { st.left = 0.6; continue; }
      for (const p of list) { p.t0 = this.t + p.delay; this.flights.push(p); }
      st.n++;
      const big = ap.type === 'airbase' || BUILDINGS[ap.type].airport === 2;
      st.left = (big ? 2 : 5) + Math.random() * 4;
    }
  }

  drawAir(g, Lt, view) {
    const m = Lt.mul, lf = (m[0] + m[1] + m[2]) / 765;
    const rgb = (r, gg, b) => `rgb(${r * lf | 0},${gg * lf | 0},${b * lf | 0})`;
    const list = [];
    for (const op of this.flights) {
      const q = pose(op, this.t - op.t0);
      if (!q) continue;
      q.type = op.type; q.s = op.s; q.stealth = op.stealth; q.radome = op.radome; q.livery = op.livery; q.jet = op.type === 'jet' || op.type === 'vtol'; q.model = this.detail >= 3 ? op.model || (op.type === 'jet' ? 'f18' : undefined) : undefined;
      list.push(q);
    }
    if (!list.length) return;
    const hd = this.detail >= 3 && this.zoom >= 0.55;
    const colors = (p) => {
      if (p.type === 'liner') { const [h, s, l] = p.livery; return [rgb(236, 240, 245), `hsl(${h},${s}%,${l * lf}%)`]; }
      if (p.model) { const [h, s, l] = JETS[p.model].tone; return [`hsl(${h},${s}%,${l * lf}%)`, '']; }
      return p.stealth ? [rgb(82, 90, 102), rgb(58, 64, 76)] : [rgb(150, 160, 172), rgb(96, 106, 120)];
    };

    const inView = (x, y) => x > view.x0 - 60 && x < view.x1 + 60 && y > view.y0 - 40 && y < view.y1 + 40;
    // 그림자를 먼저, 기체는 낮은 것부터
    if (Lt.shadowA > 0.02) {
      for (const p of list) {
        const sx = p.x + p.z * 0.012 * Lt.dir[0], sy = p.y + p.z * 0.012 * Lt.dir[1];
        if (!inView(...iso(sx, sy))) continue;
        g.globalAlpha = Lt.shadowA * p.fade * Math.max(0.3, 1 - p.z / 220);
        this.planeShape(g, sx, sy, 0, p, 'rgb(18,30,62)', 'rgb(18,30,62)');
      }
    }
    list.sort((a, b) => a.z - b.z || a.x + a.y - b.x - b.y);
    for (const p of list) {
      const [px, py] = iso(p.x, p.y, p.z);
      if (!inView(px, py)) continue;
      g.globalAlpha = p.fade;
      if (p.jet && p.z > 20 && !p.hover) { // 비행운: 배경이 어두워도 전투기가 눈에 띄게
        const a = iso(p.x - p.hx * 0.55, p.y - p.hy * 0.55, p.z - 1), b = iso(p.x - p.hx * 1.9, p.y - p.hy * 1.9, p.z - 9);
        const trail = g.createLinearGradient(a[0], a[1], b[0], b[1]);
        trail.addColorStop(0, `rgba(245,250,255,${0.25 + lf * 0.4})`); trail.addColorStop(1, 'rgba(245,250,255,0)');
        g.strokeStyle = trail; g.lineWidth = 1.6; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      }
      if (hd) drawPlaneHD(g, p, lf, this.t, this.zoom >= 0.9);
      else {
        const [body, tail] = colors(p);
        this.planeShape(g, p.x, p.y, p.z, p, body, tail);
        if (p.type === 'jet' && p.thrust) { // 뒤로 늘어지는 배기 불빛
          const [ex, ey] = iso(p.x - p.hx * 0.3 * p.s, p.y - p.hy * 0.3 * p.s, p.z);
          g.fillStyle = 'rgba(255,170,80,0.9)'; g.beginPath(); g.arc(ex, ey, 1.3, 0, TAU); g.fill();
        }
      }
      if (Lt.night > 0.3) { // 깜빡이는 항법등
        const span = (p.model === 'b2' ? 0.54 : p.jet ? 0.27 : 0.43) * p.s, blink = (this.t * 1.4 + p.x * 0.3) % 1 < 0.6;
        if (blink) for (const [side, c] of [[-1, '#ff5a4a'], [1, '#5cff8a']]) {
          const [lx, ly] = iso(p.x - p.hy * span * side, p.y + p.hx * span * side, p.z);
          g.fillStyle = c; g.beginPath(); g.arc(lx, ly, 1.5, 0, TAU); g.fill();
        }
      }
    }
    g.globalAlpha = 1;
  }

  planeShape(g, cx, cy, z, p, body, tail) {
    if (p.model) { jetOutline(g, p, cx, cy, z, body); return; }
    const s = p.s, hx = p.hx, hy = p.hy;
    const poly = (pts, fill) => {
      g.beginPath();
      pts.forEach(([f, r], k) => {
        const q = iso(cx + (hx * f - hy * r) * s, cy + (hy * f + hx * r) * s, z);
        if (k) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]);
      });
      g.closePath(); g.fillStyle = fill; g.fill();
    };
    if (p.jet) { // 델타익 전투기
      poly([[0.4, 0], [0.1, 0.05], [-0.16, 0.24], [-0.24, 0.24], [-0.2, 0.06], [-0.3, 0.13], [-0.34, 0.12], [-0.3, 0],
        [-0.34, -0.12], [-0.3, -0.13], [-0.2, -0.06], [-0.24, -0.24], [-0.16, -0.24], [0.1, -0.05]], body);
      poly([[0.16, 0], [0.04, 0.04], [-0.02, 0], [0.04, -0.04]], 'rgba(40,60,90,0.9)');
      return;
    }
    poly([[-0.42, -0.04], [0.36, -0.04], [0.46, 0], [0.36, 0.04], [-0.42, 0.04]], body);                         // 동체
    poly([[-0.02, -0.34], [0.12, -0.05], [0.12, 0.05], [-0.02, 0.34], [-0.1, 0.34], [-0.06, 0.05], [-0.06, -0.05], [-0.1, -0.34]], body); // 주익
    poly([[-0.42, -0.13], [-0.33, -0.03], [-0.33, 0.03], [-0.42, 0.13], [-0.46, 0.13], [-0.44, 0], [-0.46, -0.13]], tail);   // 꼬리
  }
}
