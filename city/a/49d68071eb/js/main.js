// 원작: 현승 (그리도폴리스 — 기획·코드). 3D 보기(view3d.js · v3d_mesh.js · cap3d.js)와 그에 딸린 손질은 뒤에 덧붙인 것.
// 부트스트랩 & 게임 루프
import { SPEEDS, SAVE_KEY, MAP_DEFAULT, setMapSize } from './config.js';
import { World, expandWorldData, nextMapSize } from './world.js';
import { Game } from './sim.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { Auth } from './auth.js';
import { NAME, TAGLINE } from './brand.js';
import { installCheats } from './cheats.js';
import { Ambience } from './ambience.js';
import { loadGfx, saveGfx, QUALITY, QUALITY_ORDER, ULTRA_DEFAULT } from './gfx.js';
import { loadDevice, saveDevice, applyDevice, vibrate } from './device.js';
import { MISSILES, missileImpact } from './disaster.js';
import { MUTINY, startMutiny, startGrand, rollMutiny, stepMutiny, hitUnits, airHit } from './mutiny.js';
import { isWater } from './strikes.js';
import * as Cities from './cities.js';
import { View3D } from './view3d.js';

const $ = (id) => document.getElementById(id);

const app = {
  game: null, renderer: null, input: null, ui: null,
  speed: 1, muted: false, running: false, acc: 0,
  device: null, gfx: null,
  cityKey: null, // 지금 열린 도시의 로컬 목록 key

  newGame(name, seed) {
    this.cityKey = Cities.newKey();
    this.auth.lastCloudSave = 0; // 새 도시는 첫 자동 저장 때 바로 클라우드에 만든다
    setMapSize(MAP_DEFAULT); // 새 도시는 160×160 (기존 72×72의 약 5배 면적). 옛 저장본은 저장된 크기로 불러온다
    const world = new World(seed);
    world.generate();
    const game = new Game(world);
    game.state.cityName = name || NAME;
    this.attach(game);
    this.renderer.cam.z = 1.1;
    this.renderer.centerOn(16, world.highwayY);
    this.save();
    this.syncUrl();
    this.ui.toast(`🏙️ ${game.state.cityName}에 오신 것을 환영합니다, 시장님!`, 'good');
  },

  // 도시 열기: 로컬 사본과 클라우드 중 더 최신인 쪽을 쓴다.
  // 다른 기기에서 더 나중에 저장했으면 클라우드를, 이 기기에 아직 안 올린 더 새 변경이 있으면 로컬을 고른다
  async openCity({ key, cloudId }) {
    if (this.busyOpen) return false;
    const user = this.auth.user && this.auth.user.username;
    let e = key ? Cities.get(key) : cloudId ? Cities.findCloud(cloudId, user) || (!user && Cities.findCloud(cloudId)) : null;
    if (e && !cloudId && e.owner === user) cloudId = e.cloudId;
    const meta = cloudId && user ? this.auth.cities.find((c) => c.id === cloudId) : null;
    let data = e ? Cities.read(e.key) : null;
    const localWins = data && Cities.dirty(e) && (!meta || e.updated / 1000 >= meta.updated_at);
    if (meta && (!data || (meta.updated_at > (e.cloudAt || 0) && !localWins))) {
      this.busyOpen = true;
      this.setCityMsg('☁️ 클라우드에서 받는 중…');
      const r = await this.auth.fetchCity(cloudId);
      this.busyOpen = false;
      this.setCityMsg('');
      if (r.error) { if (!data) { this.ui ? this.ui.toast(`⚠️ ${r.error}`, 'bad') : alert(r.error); return false; } }
      else {
        data = r.data;
        const k = e ? e.key : Cities.newKey();
        const m = { city: r.meta.city, pop: r.meta.pop, day: r.meta.day, map: r.meta.map };
        Cities.write(k, data, m);
        e = Cities.patch(k, { cloudId, owner: user, cloudAt: r.meta.updated_at, syncedAt: Date.now() });
      }
    }
    if (!data || !e) { alert('이 도시의 저장 데이터를 찾지 못했습니다.' + (this.auth.noServer ? '' : ' (로그인이 필요할 수 있어요)')); return false; }
    if (this.game && this.cityKey && this.cityKey !== e.key) this.leaveCity();
    const was = this.game ? this.cityKey : null;
    this.cityKey = e.key;
    if (!this.loadData(data)) { this.cityKey = was; return false; } // 하던 도시는 그대로 저장된다
    Cities.patch(e.key, { opened: Date.now() });
    this.based();
    this.auth.lastCloudSave = Date.now();
    this.syncUrl();
    this.ui.toast(`📂 ${data.state.cityName} — 불러왔습니다`, 'good');
    return true;
  },

  // 다른 도시로 넘어가기 전에 지금 도시를 저장 (클라우드에 안 올린 변경이 있으면 함께 올림)
  leaveCity() {
    if (!this.game || !this.cityKey) return;
    this.save();
    if (this.auth.user && Cities.dirty(Cities.get(this.cityKey))) this.auth.cloudSave(true);
  },

  // 주소창: 클라우드 도시는 ?c=<id>, 이 기기에만 있는 도시는 ?l=<key> → 도시마다 따로 북마크·새 탭으로 열 수 있다
  syncUrl() {
    if (!$('start').classList.contains('hidden')) return; // 시작 화면에서는 주소를 비워 둔다 (늦게 끝난 업로드가 되돌리지 않게)
    const e = this.cityKey && Cities.get(this.cityKey);
    const user = this.auth.user && this.auth.user.username;
    const q = !e ? '' : e.cloudId && e.owner === user ? `?c=${e.cloudId}` : `?l=${e.key}`;
    if (location.search !== q) history.replaceState(null, '', location.pathname + q);
    document.title = e && e.city !== NAME ? `${e.city} — ${NAME}` : NAME;
  },

  goHome() {
    this.leaveCity();
    this.showStart();
  },

  setCityMsg(t) { $('cityCount').textContent = t || this.cityCountText || ''; },

  // 로컬/클라우드 공통: 저장 객체로 게임 복원
  loadData(data) {
    try {
      const game = Game.deserialize(data);
      this.attach(game);
      if (data.cam) Object.assign(this.renderer.cam, data.cam);
      else this.renderer.centerOn(16, game.world.highwayY);
      this.kept = this.mark();
      return true;
    } catch (e) {
      console.error('load failed', e);
      if (this.game) setMapSize(this.game.world.W, this.game.world.H); // 열다 만 도시의 크기가 지금 도시에 남지 않게
      this.ui && this.ui.toast('⚠️ 저장 데이터를 불러오지 못했습니다', 'bad');
      return false;
    }
  },

  // 현재 게임을 저장 가능한 순수 객체로 직렬화
  snapshot() {
    const data = this.game.serialize();
    data.cam = { ...this.renderer.cam };
    data.at = Date.now(); // 저장한 때 (목록이 망가졌을 때 되살리는 데 쓴다)
    return data;
  },

  // 알림을 눌렀을 때: 그 칸이 화면 가운데 오도록 옮기고, 너무 멀면 확대한다
  jumpTo({ x, y }) {
    const R = this.renderer, v = this.v3d;
    if (v && v.on) { v.auto = false; v.ease = 1; Object.assign(v.goal, { x: x + 0.5, z: y + 0.5, y: 0, dist: Math.min(v.goal.dist, 16) }); if (v.syncBar) v.syncBar(); return; }
    R.cam.z = Math.max(R.cam.z, 1.3);
    R.centerOn(x, y);
    R.clampCam();
  },

  // 🗺️ 맵 늘리기: 현재 도시를 저장 객체로 만든 뒤 넓힌 월드로 다시 불러온다 (렌더러·시뮬 버퍼가 새 크기로 다시 만들어짐)
  expandMap() {
    const g = this.game;
    if (!g) return;
    const nx = nextMapSize(g.world.W);
    if (!nx) { this.ui.toast('이미 최대 크기입니다', 'info'); return; }
    if (!confirm(`맵을 ${g.world.W}×${g.world.H}에서 ${nx}×${nx}로 넓힐까요?
기존 도시는 그대로 유지되고, 되돌릴 수 없습니다.`)) return;
    const R = this.renderer, [tx, ty] = R.screenToTile(R.cw / 2, R.ch / 2), z = R.cam.z;
    const snap = this.snapshot();
    snap.state = JSON.parse(JSON.stringify(snap.state)); // 실패해도 지금 도시의 반란 좌표가 밀리지 않게 복사본에서 옮긴다
    let made;
    try { made = expandWorldData(snap.world, nx); } catch (e) { console.error('expand failed', e); setMapSize(g.world.W, g.world.H); this.ui.toast('⚠️ 맵을 넓히지 못했습니다', 'bad'); return; }
    const { data, dy } = made;
    snap.world = data;
    const mu = snap.state.mutiny; // 반란 부대의 좌표도 함께 옮긴다
    if (mu) for (const p of [mu.from, mu.goal, ...mu.units]) { p.y += dy; if (p.w) p.w = null; }
    delete snap.cam;
    if (!this.loadData(snap)) return;
    this.renderer.cam.z = z;
    this.renderer.centerOn(tx, ty + dy);
    this.renderer.clampCam();
    this.save();
    this.auth.autoCloudSave();
    this.ui.renderSettings();
    this.ui.toast(`🗺️ 맵이 ${nx}×${nx}로 넓어졌습니다`, 'good');
  },

  // 마지막으로 저장하거나 연 뒤에 도시가 바뀌었을 때만 저장한다 (탭을 가리거나 닫을 때, 멈춰 놓고 짓는 동안).
  // 바뀐 것이 없으면 쓰지 않는다 → 같은 도시를 열어 둔 묵은 탭이 새 저장을 덮지 않는다
  keep() {
    this.keepT = 0;
    if (!this.game || !this.cityKey) return;
    if (this.mark() !== this.kept) this.save();
  },
  // 도시 내용의 지문 (카메라는 빼고)
  mark() {
    const t = JSON.stringify(this.game.serialize()); let h = 5381;
    for (let i = 0; i < t.length; i++) h = (Math.imul(h, 33) ^ t.charCodeAt(i)) | 0;
    return `${this.cityKey}|${t.length}|${h}`;
  },

  // ── 같은 도시를 연 다른 창 ──
  // 이 창의 도시가 마지막으로 읽거나 쓴 저장이 어느 것인지 적어 둔다
  based() { const e = this.cityKey && Cities.latest(this.cityKey); this.base = e ? { key: e.key, rev: e.updated } : null; },
  // 그 뒤에 다른 창이 '새로 저장'했거나(newer) '지웠는가'(gone)
  other() {
    const b = this.base;
    if (!b || b.key !== this.cityKey) return '';
    const e = Cities.latest(b.key);
    return e ? (e.updated !== b.rev ? 'newer' : '') : Cities.has(b.key) ? '' : 'gone';
  },
  // 이 창에서 바꾼 것이 없으면 다른 창이 저장한 새 도시로 맞춘다
  async catchUp() {
    if (!this.game || !this.cityKey || this.other() !== 'newer' || this.mark() !== this.kept) return false;
    const sp = this.speed, key = this.cityKey;
    if (!(await this.openCity({ key }))) return false;
    this.ui.setSpeed(sp);
    this.ui.toast('🔄 다른 창에서 저장한 최신 도시로 맞췄어요', 'info');
    return true;
  },

  // 저장했으면 true
  save(asNew = false) {
    if (!this.game || !this.cityKey) return false;
    const other = this.other();
    if (other === 'gone' && !asNew) { // 다른 창에서 일부러 지운 도시를 자동 저장이 되살리지 않는다
      this.kept = this.mark(); this.keepT = 0; this.saveT = performance.now();
      if (this.goneKey !== this.cityKey) { this.goneKey = this.cityKey; this.ui.toast('🗑️ 다른 창에서 지운 도시라 저장하지 않아요. 계속 쓰려면 💾를 누르세요', 'bad'); }
      return false;
    }
    if (other === 'newer' && this.mark() === this.kept) return false; // 이 창은 묵은 것일 뿐이다: 덮지도, 따로 두지도 않는다
    if (other) { // 다른 창의 저장을 덮지 않고, 이 창 것은 새 도시로 따로 둔다
      const s = this.game.state;
      this.cityKey = Cities.newKey(); this.base = null;
      if (other === 'newer') { s.cityName = `${s.cityName.replace(/ \(다른 창\)$/, '')} (다른 창)`; this.ui.toast(`⚠️ 다른 창에서도 이 도시를 저장해서, 여기 것은 «${s.cityName}»(으)로 따로 저장해요`, 'bad'); }
    }
    this.keepT = 0; this.saveT = performance.now();
    const st = this.game.state;
    const ok = Cities.write(this.cityKey, this.snapshot(), { city: st.cityName, pop: (this.game.stats && this.game.stats.pop) || 0, day: st.day, map: this.game.world.W });
    if (ok) { this.kept = this.mark(); this.based(); }
    if (other) this.syncUrl();
    if (!ok && !this.warnedQuota) {
      this.warnedQuota = true;
      this.ui.toast(this.auth.user ? '⚠️ 브라우저 저장 공간이 가득 찼습니다 — 클라우드에만 저장됩니다' : '⚠️ 브라우저 저장 공간이 가득 찼습니다 — 안 쓰는 도시를 지워 주세요' + (this.auth.noServer ? '' : ' (로그인하면 클라우드에 저장돼요)'), 'bad');
    }
    return ok;
  },

  // 💾 버튼: 로컬 저장 + 로그인 상태면 클라우드에도 저장
  saveAll() {
    if (this.other() === 'newer' && this.mark() === this.kept) { this.catchUp(); return; }
    const ok = this.save(true);
    if (this.auth.user) this.auth.cloudSave();
    else if (!ok) this.ui.toast('⚠️ 저장하지 못했어요. 저장 공간이 가득 찼으니 안 쓰는 도시를 지워 주세요', 'bad');
    else this.ui.toast(this.auth.noServer ? '💾 이 기기에 저장했어요' : '💾 이 브라우저에 저장되었습니다 (로그인하면 클라우드에도 저장돼요)', 'good');
  },

  // 그래픽 품질 변경 (울트라/프로/최상/상/중/하/최하) — 즉시 적용하고 이 브라우저에 기억
  setQuality(q, auto = false) {
    if (!auto) this.lowT = 0;
    this.gfx.q = q;
    saveGfx(this.gfx);
    if (this.renderer) this.renderer.applyQuality(q, this.gfx.dayNight);
    this.ui && this.ui.renderSettings();
  },
  setDayNight(on) {
    this.gfx.dayNight = on;
    saveGfx(this.gfx);
    if (this.renderer) this.renderer.applyQuality(this.gfx.q, on);
    this.ui && this.ui.renderSettings();
  },

  // 울트라 세부 설정 하나를 바꾼다 (값을 주지 않으면 전부 기본값으로)
  setGfxOpt(key, val) {
    this.gfx.opt = key ? { ...this.gfx.opt, [key]: val } : { ...ULTRA_DEFAULT };
    saveGfx(this.gfx);
    if (this.renderer) this.renderer.setOptions(this.gfx.opt);
    this.ui && this.ui.renderSettings();
  },

  setAutoQuality(on) {
    this.gfx.auto = on;
    this.lowT = 0;
    saveGfx(this.gfx);
    this.ui && this.ui.renderSettings();
  },

  // 기기 프로필·조작 설정 변경. 프로필을 바꾸면 그 기기에 맞는 기본 조작으로 다시 맞춘다
  setDevice(patch) {
    const d = this.device;
    Object.assign(d, patch);
    if ('mode' in patch) {
      d.profile = d.mode === 'auto' ? d.detected : d.mode;
      d.wheel = d.profile === 'chromebook' ? 'pan' : 'zoom';
      d.confirm = d.profile === 'mobile';
    }
    saveDevice(d);
    applyDevice(d);
    if (this.renderer) this.renderer.resize();
    this.ui && this.ui.onDevice();
  },

  // 자동 품질: 일반 배속에서 8초 이상 26fps 미만이면 한 단계 낮춘다 (올리지는 않음 → 오락가락 방지)
  adaptQuality(dt) {
    if (!this.gfx.auto || this.speed > 3 || document.hidden || this.renderer.strikes.busy) { this.lowT = 0; return; }
    this.lowT = this.fps < 26 ? (this.lowT || 0) + dt : Math.max(0, (this.lowT || 0) - dt * 2);
    if (this.lowT < 8) return;
    this.lowT = 0;
    const i = QUALITY_ORDER.indexOf(this.gfx.q);
    if (i < 0 || i >= QUALITY_ORDER.length - 1) return;
    const q = QUALITY_ORDER[i + 1];
    this.setQuality(q, true);
    this.ui.toast(`⚙️ 프레임이 낮아 그래픽을 '${QUALITY[q].name}'(으)로 낮췄어요 (설정에서 변경)`, 'info');
  },

  // ───────── 미사일 · 공습 · 반란 ─────────
  fireMissile(base, x, y, T = MISSILES.srbm) {
    const g = this.game, S = this.renderer.strikes;
    if (S.flying(base.id)) { this.ui.toast('🚀 앞서 쏜 미사일이 떨어진 뒤에 다시 발사할 수 있습니다', 'info'); return; }
    g.state.money -= T.cost;
    this.sfx('launch');
    if (T.nuke) this.sfx('siren');
    this.ui.toast(`${T.icon} ${T.name} 발사!`, 'bad');
    S.launch(base, x, y, T, () => {
      const sea = isWater(g.world, x, y), res = missileImpact(g, x, y, T), wet = sea || res.flooded > 0;
      if (T.nuke) S.nuke(x + 0.5, y + 0.5, wet); else S.boom(x + 0.5, y + 0.5, T.boom, wet, !wet);
      this.sfx(T.nuke ? 'nuke' : 'boom', Math.min(1.2, 0.5 + T.boom * 0.5));
      vibrate(this.device, T.nuke ? 600 : 120);
      hitUnits(g, x + 0.5, y + 0.5, T.burn, T.dmg);
      // 건물이 맞아 재난이 나면 20%, 핵이면 45% 확률로 군이 등을 돌린다
      // 대반란은 8%. 이미 반란 중이면 새로 일어나지 않는다
      const kind = res.hit && !g.state.mutiny ? rollMutiny(MUTINY.grandCrisis, T.mutiny) : null;
      if (kind) this.beginMutiny(base, kind === 'grand');
      g.recomputeAll();
      this.drainEvents();
      this.ui.update(true);
    });
    this.ui.update(true);
  },
  beginMutiny(base, grand) {
    if ((grand ? startGrand : startMutiny)(this.game, base)) this.slowForMutiny();
  },
  slowForMutiny() {
    const m = this.game.state.mutiny;
    if (m && m.grand && m.phase === 'deploy') { // 배치를 마칠 때까지 멈춘다
      this.ui.setSpeed(0); this.sfx('siren'); this.jumpTo({ x: m.goal.x - 0.5, y: m.goal.y - 0.5 });
      this.ui.toast('⏸️ 시간을 멈췄습니다. 진압군을 배치하고 [작전 개시]를 누르세요', 'bad'); return;
    }
    if (this.speed > 1) { this.ui.setSpeed(1); this.ui.toast('⏱️ 지휘할 수 있게 속도를 보통으로 낮췄습니다', 'info'); }
  },
  callAir(x, y) {
    const g = this.game, S = this.renderer.strikes;
    const m = g.state.mutiny;
    if (m && m.grand) m.res.jet--; else g.state.money -= MUTINY.air;
    S.airstrike(x, y, () => { airHit(g, x, y); S.boom(x + 0.5, y + 0.5, 0.45); this.sfx('boom', 0.5); });
    this.ui.update(true);
  },
  // 🧊 3D 보기: 같은 도시를 진짜 3D 로 돌려 본다 (view3d.js). 시뮬레이션은 그대로 돌고, 짓기는 2D 로 돌아가서 한다
  toggle3d(on = !(this.v3d && this.v3d.on)) {
    if (!this.game || (on && !$('start').classList.contains('hidden'))) return;
    if (on) {
      if (!View3D.supported()) { this.ui.toast('⚠️ 이 기기·브라우저에서는 3D 보기를 쓸 수 없어요 (WebGL2 필요)', 'bad'); return; }
      this.v3d = this.v3d || new View3D(this);
      this.ui.selectTool(null); this.ui.selectGroup(null);
      if (!this.v3d.enter()) { this.ui.toast('⚠️ 3D 보기를 시작하지 못했습니다', 'bad'); return; }
    } else if (this.v3d) this.v3d.exit();
    this.ui.on3d(!!(this.v3d && this.v3d.on));
  },
  drainEvents() { const g = this.game; while (g.events.length) { const e = g.events.shift(); this.ui.toast(e.text, e.kind, e.at, e.group); } },

  attach(game) {
    this.game = game;
    if (!this.renderer) {
      this.renderer = new Renderer($('view'), game);
      this.renderer.setOptions(this.gfx.opt);
      this.renderer.applyQuality(this.gfx.q, this.gfx.dayNight);
      this.input = new Input(this);
      this.ui = new UI(this);
      const onResize = () => { applyDevice(this.device); this.renderer.resize(); };
      window.addEventListener('resize', onResize);
      screen.orientation?.addEventListener?.('change', onResize);
      const mm = $('minimap');
      const jump = (e) => {
        const rc = mm.getBoundingClientRect();
        const [tx, ty] = this.renderer.minimapToTile((e.clientX - rc.left) * (mm.width / rc.width), (e.clientY - rc.top) * (mm.height / rc.height));
        this.renderer.centerOn(tx - 0.5, ty - 0.5);
        this.renderer.clampCam();
      };
      mm.addEventListener('pointerdown', (e) => { jump(e); mm.setPointerCapture(e.pointerId); mm._drag = true; });
      mm.addEventListener('pointermove', (e) => { if (mm._drag) jump(e); });
      mm.addEventListener('pointerup', () => { mm._drag = false; });
    } else {
      this.renderer.setGame(game);
    }
    this.ui.selectGroup(null);
    this.ui.selectTool(null);
    this.ui.setOverlay(null);
    this.ui.setSpeed(1);
    this.ui.update(true);
    $('start').classList.add('hidden');
    this.auth.render();
    $('hud').classList.remove('hidden');
    if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame((t) => this.frame(t)); }
  },

  showStart() {
    if (this.v3d && this.v3d.on) this.toggle3d(false);
    $('start').classList.remove('hidden');
    this.ui && this.ui.setSpeed(0);
    history.replaceState(null, '', location.pathname);
    document.title = NAME;
    this.renderCityList();
    this.auth.refreshCities().then(() => this.renderCityList());
  },

  // 시작 화면 도시 목록: 이 기기의 도시 + 계정의 클라우드 도시를 하나로 합쳐 보여 준다
  renderCityList() {
    const ul = $('cityList'), A = this.auth;
    const user = A.user && A.user.username;
    const local = Cities.list();
    const linked = new Map(local.filter((e) => e.cloudId && e.owner === user).map((e) => [e.cloudId, e]));
    const rows = [];
    for (const c of A.cities) {
      const e = linked.get(c.id);
      const useLocal = e && e.updated / 1000 > c.updated_at;
      const src = useLocal ? e : c;
      rows.push({ key: e && e.key, cloudId: c.id, city: src.city, pop: src.pop, day: src.day, map: src.map, t: useLocal ? e.updated : c.updated_at * 1000, where: e && !e.evicted ? '☁️💻' : '☁️' });
      if (e) linked.delete(c.id), e._shown = true;
    }
    for (const e of local) {
      if (e._shown) { delete e._shown; continue; }
      if (e.evicted) continue; // 데이터가 지워진 클라우드 사본(다른 계정 것)은 열 수 없다
      rows.push({ key: e.key, cloudId: null, city: e.city, pop: e.pop, day: e.day, map: e.map, t: e.updated, where: '💻' });
    }
    rows.sort((a, b) => b.t - a.t);
    this.cityCountText = user ? `☁️ 클라우드 ${A.cities.length}/${A.maxCities}` : rows.length ? (A.noServer ? '💻 이 기기에 저장' : '💻 이 기기에만 저장 · 로그인하면 클라우드에도') : '';
    if (this.rescued) this.cityCountText = `🛟 목록에서 빠졌던 도시 ${this.rescued}개를 되찾았어요 · ${this.cityCountText}`;
    $('cityCount').textContent = this.cityCountText;
    const esc = (t) => String(t).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
    const fmtT = (ms) => new Date(ms).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' });
    ul.innerHTML = rows.length ? rows.map((r, n) => {
      const href = r.cloudId ? `?c=${r.cloudId}` : `?l=${encodeURIComponent(r.key)}`;
      const cur = r.key && r.key === this.cityKey && this.game ? ' class="cur"' : '';
      return `<li${cur}><div class="nm"><b>${esc(r.city)}</b><small>${r.where} 인구 ${(r.pop || 0).toLocaleString()} · ${Math.floor((r.day || 0) / 360) + 1}년차 · ${r.map || 72}칸 · ${fmtT(r.t)}</small></div>`
        + `<button type="button" class="open" data-n="${n}">${cur ? '계속' : '열기'}</button>`
        + `<a href="${href}" target="_blank" rel="noopener" title="새 탭에서 열기" aria-label="${esc(r.city)} 새 탭에서 열기">↗</a>`
        + `<button type="button" class="del" data-del="${n}" title="삭제" aria-label="${esc(r.city)} 삭제">🗑</button></li>`;
    }).join('') : '<li class="empty">아직 도시가 없습니다. 아래에서 새 도시를 만들어 보세요.</li>';
    $('newCity').open = !rows.length;
    ul.querySelectorAll('[data-n]').forEach((b) => (b.onclick = () => {
      const r = rows[+b.dataset.n];
      if (r.key && r.key === this.cityKey && this.game) { this.resume(); return; }
      this.openCity(r);
    }));
    ul.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => this.deleteCity(rows[+b.dataset.del])));
  },

  resume() {
    $('start').classList.add('hidden');
    this.ui.setSpeed(1);
    this.syncUrl();
    this.catchUp();
  },

  async deleteCity(r) {
    const where = r.cloudId ? '클라우드와 이 기기에서' : '이 기기에서';
    if (!confirm(`«${r.city}»을(를) ${where} 영구 삭제할까요? 되돌릴 수 없습니다.`)) return;
    if (r.cloudId) {
      const err = await this.auth.deleteCloud(r.cloudId);
      if (err) { alert(err); return; }
    }
    if (r.key) Cities.remove(r.key);
    if (r.key && r.key === this.cityKey) this.cityKey = null; // 이후 자동 저장이 지운 도시를 되살리지 않게
    this.renderCityList();
  },

  frame(t) {
    // 프레임 제한(울트라 설정): 목표 간격보다 일찍 온 화면 갱신은 건너뛴다. 2ms 여유 = 주사율 오차 흡수
    const cap = QUALITY[this.gfx.q].fx ? this.gfx.opt.fps : 0;
    if (cap) {
      if (t < this.capNext - 2) { requestAnimationFrame((tt) => this.frame(tt)); return; }
      // 다음 시각을 '이번 시각 + 간격'이 아니라 일정한 눈금으로 잡아야 144Hz 화면에서도 평균이 60에 맞는다
      this.capNext = Math.max((this.capNext || 0) + 1000 / cap, t);
    }
    // rAF 시각은 프레임 시작 시각이라 방금 performance.now() 로 잡은 last 보다 이를 수 있다 → 음수면 차가 뒤로 밀려 건물 위에 그려진다
    const dt = Math.max(0, Math.min(0.1, (t - this.last) / 1000));
    this.last = t;
    const g = this.game;
    if (this.speed > 0 && $('start').classList.contains('hidden')) {
      this.acc += dt * 1000;
      const step = SPEEDS[this.speed];
      g.world.siteOn = this.speed <= 3; // 빠른 배속에서는 공사 모습을 건너뛴다 (world.js startSite)
      // 낮은 배속은 프레임당 최대 3틱, 고배속(×50~×500)은 시간 예산(≈9ms) 안에서 최대한 따라잡는다
      const t0 = performance.now(), maxN = this.speed > 3 ? 400 : 3;
      let n = 0, capped = false;
      while (this.acc >= step) {
        if (n >= maxN || (this.speed > 3 && (n & 3) === 3 && performance.now() - t0 > 9)) { capped = true; break; }
        g.tick(); this.acc -= step; n++;
        if (g.alarm) { capped = true; break; }
      }
      if (capped) this.acc = 0;
      if (n) {
        if (g.alarm) { g.alarm = false; this.slowForMutiny(); }
        this.drainEvents();
        if (g.autosave && !(performance.now() - this.saveT < 8000)) { g.autosave = false; this.save(); this.auth.autoCloudSave(); }
        this.ui.update();
      }
    }
    if (g.state.mutiny && this.speed > 0 && $('start').classList.contains('hidden')) {
      // 빠른 배속에서도 지휘할 틈이 있도록 전투는 최대 4배까지만 빨라진다
      if (stepMutiny(g, dt * [0, 1, 2, 3, 4, 4, 4][this.speed], this.renderer.strikes)) { g.recomputeAll(); this.drainEvents(); this.ui.update(true); }
    }
    if ((this.keepT = (this.keepT || 0) + dt) > 60 && $('start').classList.contains('hidden')) this.keep(); // 멈춰 놓고 짓는 동안에도 1분마다
    const in3d = this.v3d && this.v3d.on;
    if (in3d) this.v3d.frame(dt, this.speed);
    else { this.input.update(dt); this.renderer.render(dt, this.speed); }
    this.mmT = (this.mmT || 0) + dt;
    if (this.mmT > 0.25) { this.mmT = 0; if (!in3d) this.renderer.drawMinimap($('minimap')); this.ui.update(); }
    this.amb.update(dt);
    this.fps = this.fps ? this.fps * 0.95 + (1 / Math.max(dt, 0.001)) * 0.05 : 60;
    if (!in3d && $('start').classList.contains('hidden')) this.adaptQuality(dt);
    requestAnimationFrame((tt) => this.frame(tt));
  },

  // 폭발·발사음: 잡음을 낮은 대역으로 훑어 내린다
  noise(kind, vol) {
    try {
      const ac = this.ac = this.ac || new (window.AudioContext || window.webkitAudioContext)(), now = ac.currentTime, nuke = kind === 'nuke', boom = kind === 'boom' || nuke, len = nuke ? 7 : boom ? 2.6 : 2.2;
      if (kind === 'siren') { // 공습경보: 오르내리는 두 음
        const o = ac.createOscillator(), q = ac.createGain(); o.type = 'sawtooth'; q.gain.setValueAtTime(0.0001, now); q.gain.linearRampToValueAtTime(0.045, now + 0.4); q.gain.setValueAtTime(0.045, now + 3.2); q.gain.linearRampToValueAtTime(0.0001, now + 4);
        o.frequency.setValueAtTime(320, now); for (let k = 0; k < 4; k++) { o.frequency.linearRampToValueAtTime(640, now + k + 0.5); o.frequency.linearRampToValueAtTime(320, now + k + 1); }
        o.connect(q).connect(ac.destination); o.start(now); o.stop(now + 4); return;
      }
      if (!this.nbuf) { this.nbuf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = this.nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const n = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
      n.buffer = this.nbuf; n.loop = true; f.type = 'lowpass';
      f.frequency.setValueAtTime(boom ? 2400 : 300, now); f.frequency.exponentialRampToValueAtTime(boom ? 70 : 1500, now + len * 0.7);
      v.gain.setValueAtTime(boom ? 0.5 * vol : 0.001, now); if (!boom) v.gain.exponentialRampToValueAtTime(0.14 * vol, now + 0.5);
      v.gain.exponentialRampToValueAtTime(0.0001, now + len);
      n.connect(f).connect(v).connect(ac.destination); n.start(now); n.stop(now + len);
      if (boom) { const o = ac.createOscillator(), q = ac.createGain(); o.frequency.setValueAtTime(95, now); o.frequency.exponentialRampToValueAtTime(28, now + (nuke ? 3 : 0.9)); q.gain.setValueAtTime(0.45 * vol, now); q.gain.exponentialRampToValueAtTime(0.0001, now + (nuke ? 4.5 : 1.1)); o.connect(q).connect(ac.destination); o.start(now); o.stop(now + (nuke ? 4.6 : 1.2)); }
    } catch { /* 오디오 미지원 */ }
  },

  // 간단한 효과음 (WebAudio)
  sfx(kind, vol = 1) {
    if (this.muted) return;
    if (kind === 'boom' || kind === 'launch' || kind === 'nuke' || kind === 'siren') { this.noise(kind, vol); return; }
    try {
      this.ac = this.ac || new (window.AudioContext || window.webkitAudioContext)();
      const ac = this.ac, o = ac.createOscillator(), gn = ac.createGain();
      const now = ac.currentTime;
      const cfg = { build: [520, 760, 0.09, 'triangle'], zone: [660, 660, 0.06, 'sine'], bulldoze: [180, 90, 0.14, 'sawtooth'], milestone: [523, 1046, 0.5, 'triangle'] }[kind] || [440, 440, 0.05, 'sine'];
      o.type = cfg[3];
      o.frequency.setValueAtTime(cfg[0], now);
      o.frequency.exponentialRampToValueAtTime(cfg[1], now + cfg[2]);
      gn.gain.setValueAtTime(0.08, now);
      gn.gain.exponentialRampToValueAtTime(0.0001, now + cfg[2] + 0.05);
      o.connect(gn).connect(ac.destination);
      o.start(now); o.stop(now + cfg[2] + 0.06);
    } catch { /* 오디오 미지원 */ }
  },
};
app.amb = new Ambience(app); app.thunder = () => app.amb.thunder();
for (const k of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(k, () => { app.unlocked = true; }, { capture: true, passive: true }); // 소리는 한 번 누른 뒤에만 낼 수 있다
window.gridopolis = app;
// 빌드를 거치지 않은 index.html(개발 서버)이면 이름 자리를 여기서 채운다
if (document.title.includes('%')) {
  document.title = NAME;
  document.querySelectorAll('#cityName, #start h1, #start .sub').forEach((el) => (el.textContent = el.className === 'sub' ? TAGLINE : NAME));
  $('cityInput').placeholder = NAME;
}
// 기기 프로필 먼저: 화면 배치(CSS)·조작·기본 그래픽 품질이 여기에 따라 정해진다
app.device = loadDevice();
app.gfx = loadGfx(app.device.profile);
applyDevice(app.device);
window.addEventListener('resize', () => applyDevice(app.device));
// 아이콘 전용 버튼은 이모지 대신 title을 접근 가능한 이름으로 노출 (스크린리더용)
document.querySelectorAll('#topbar button[title]').forEach((b) => b.setAttribute('aria-label', b.title));
app.auth = new Auth(app);
installCheats(app);
Cities.migrateLegacy(SAVE_KEY);
app.rescued = Cities.recover();
app.renderCityList();
// 주소에 도시가 지정돼 있으면(?c= 클라우드 · ?l= 이 기기) 로그인 상태를 확인한 뒤 바로 연다
{
  const q = new URLSearchParams(location.search), c = Number(q.get('c')) || null, l = q.get('l');
  app.auth.refresh().then(() => {
    if (!l && (!c || app.auth.noServer)) return;
    if (c && !app.auth.user && !Cities.findCloud(c)) { app.setCityMsg('☁️ 이 도시를 열려면 로그인하세요'); app.auth.open('login'); app.pendingOpen = { cloudId: c }; return; }
    app.openCity({ key: l, cloudId: c });
  });
}

// 시작 화면
$('btnNew').onclick = () => {
  app.leaveCity();
  const name = $('cityInput').value.trim() || NAME;
  const seedTxt = $('seedInput').value.trim();
  const seed = seedTxt ? [...seedTxt].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) : (Math.random() * 1e9) | 0;
  app.newGame(name, seed);
};
// 폰은 beforeunload 가 안 올 때가 많다 → 화면이 가려지는 순간에도 저장한다
for (const ev of ['beforeunload', 'pagehide']) window.addEventListener(ev, () => app.keep());
document.addEventListener('visibilitychange', () => { if (document.hidden) app.keep(); else if ($('start').classList.contains('hidden')) app.catchUp(); });
// 다른 탭에서 도시를 만들거나 지우면 시작 화면 목록을 다시 그린다
// 이 창이 멈춰 있고 바뀐 것이 없으면 다른 창이 저장한 도시로 바로 맞춘다
window.addEventListener('storage', (e) => {
  if (e.key !== 'gridopolis-cities-v1') return;
  Cities.reload();
  if (!$('start').classList.contains('hidden')) app.renderCityList(); else if (app.speed === 0 && !document.hidden) app.catchUp();
});
