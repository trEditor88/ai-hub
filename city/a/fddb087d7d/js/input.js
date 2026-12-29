// 마우스/키보드/터치/터치패드 입력 → 도구 적용 & 카메라
// 기기 프로필(app.device)에 따라: PC=휠 확대·우클릭 이동·즉시 적용, 크롬북=두 손가락 스크롤 이동·핀치 확대,
// 모바일=두 손가락 이동+핀치, 놓기 전에 ✓ 확인(오터치 방지), 진동 피드백
import { BUILDINGS, SEATS, ROAD_TYPES, ZONE_COLORS, MILESTONES, RAIL, W } from './config.js';
import { checkStrike } from './disaster.js';
import { MUTINY, canAir, canDeploy, deploy, GROUP } from './mutiny.js';
import { vibrate } from './device.js';
import { keyOf, isField, releaseKeys } from './keys.js';

export class Input {
  constructor(app) {
    this.app = app;
    this.canvas = app.renderer.canvas;
    this.tool = null;
    this.drag = null;
    this.pan = null;
    this.keys = new Set();
    this.pointers = new Map();
    this.mouse = [0, 0];
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.cancel(e));
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = c.getBoundingClientRect(), R = this.app.renderer;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dx = e.deltaX * unit, dy = e.deltaY * unit;
      // ctrl+휠 = 터치패드 핀치(크롬·크롬북이 이렇게 보낸다) → 항상 확대/축소
      if (e.ctrlKey) { R.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-dy * 0.01)); return; }
      // 두 손가락 스크롤(가로 성분이 있거나 설정이 '이동')이면 화면 이동
      const pan = this.app.device.wheel === 'pan' || (Math.abs(dx) > 0.5 && this.app.device.profile !== 'mobile');
      if (pan && !e.shiftKey) { R.cam.x += dx / R.cam.z; R.cam.y += dy / R.cam.z; R.clampCam(); return; }
      R.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-dy * 0.0015));
    }, { passive: false });
    window.addEventListener('keydown', (e) => this.key(e, true));
    window.addEventListener('keyup', (e) => this.key(e, false));
    releaseKeys(() => this.keys.clear());
    document.addEventListener('mouseleave', () => (this.mouseIn = false));
    document.addEventListener('mouseenter', () => (this.mouseIn = true));
    this.mouseIn = true;
  }

  get game() { return this.app.game; }
  get world() { return this.app.game.world; }
  get r() { return this.app.renderer; }

  setTool(tool) {
    this.tool = tool;
    this.drag = null;
    this.pending = null;
    this.app.ui.hideConfirm();
    this.updatePreview();
    this.canvas.style.cursor = tool ? 'crosshair' : 'grab';
  }

  local(e) {
    const rc = this.canvas.getBoundingClientRect();
    return [e.clientX - rc.left, e.clientY - rc.top];
  }

  down(e) {
    if (e.target !== this.canvas) return;
    this.canvas.setPointerCapture?.(e.pointerId);
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    this.touch = e.pointerType === 'touch' || e.pointerType === 'pen';
    if (this.pointers.size === 2) {
      // 두 손가락: 핀치 확대 + 이동 (도구 드래그는 취소)
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 };
      this.drag = null; this.pan = null;
      this.updatePreview();
      return;
    }
    if (this.pointers.size > 2) return;
    if (e.button === 2 || e.button === 1 || (e.button === 0 && !this.tool)) {
      this.pan = { x: p[0], y: p[1], moved: 0, click: e.button === 0 };
      this.canvas.style.cursor = 'grabbing';
      return;
    }
    if (e.button === 0 && this.tool) {
      if (this.pending && !(this.touch && this.app.device.confirm)) this.cancelPending(); // 마우스로 새로 짓기 시작하면 ✓ 를 기다리던 것은 버린다
      const t = this.r.screenToTile(...p);
      this.drag = { start: t, end: t };
      this.updatePreview();
    }
  }

  move(e) {
    const p = this.local(e);
    this.mouse = p;
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p);
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      this.r.cam.x -= (mx - this.pinch.mx) / this.r.cam.z; this.r.cam.y -= (my - this.pinch.my) / this.r.cam.z;
      this.r.zoomAt(mx, my, d / Math.max(1, this.pinch.d));
      this.pinch.d = d; this.pinch.mx = mx; this.pinch.my = my;
      return;
    }
    if (this.pan) {
      const dx = p[0] - this.pan.x, dy = p[1] - this.pan.y;
      this.pan.moved += Math.abs(dx) + Math.abs(dy);
      this.r.cam.x -= dx / this.r.cam.z; this.r.cam.y -= dy / this.r.cam.z;
      this.r.clampCam();
      this.pan.x = p[0]; this.pan.y = p[1];
      return;
    }
    if (e.target !== this.canvas && !this.drag) { this.r.hover = null; if (!this.pending) this.app.ui.setTip(null); return; }
    const t = this.r.screenToTile(...p);
    if (e.pointerType === 'mouse' || this.drag) this.r.hover = t;
    if (this.drag) this.drag.end = t;
    if (this.drag || !this.pending) this.updatePreview();
  }

  up(e) {
    this.pointers.delete(e.pointerId);
    if (this.pinch && this.pointers.size === 1 && !this.tool) { // 두 손가락 가운데 하나만 뗐다: 남은 손가락으로 이어서 화면을 끈다
      const [q] = this.pointers.values(); this.pinch = null; this.pan = { x: q[0], y: q[1], moved: 99, click: false };
      return;
    }
    if (this.pointers.size < 2) this.pinch = null;
    if (this.pan) {
      if (this.pan.click && this.pan.moved < 6) {
        const t = this.r.screenToTile(...this.local(e));
        this.app.ui.showInfo(t);
      }
      this.pan = null;
      this.canvas.style.cursor = this.tool ? 'crosshair' : 'grab';
      return;
    }
    if (this.drag && e.button === 0) {
      // 터치 + 확인 모드: 바로 짓지 않고 미리보기를 남긴 채 ✓/✕ 를 묻는다
      if (this.touch && this.app.device.confirm) {
        this.pending = { start: this.drag.start, end: this.drag.end };
        this.drag = null;
        this.updatePreview();
        return;
      }
      this.apply();
      this.drag = null;
      this.updatePreview();
    }
  }

  // 시스템이 손가락을 가로챘다(알림, 가장자리 제스처): 하던 끌기는 없던 일로 한다. 남겨 두면 다음에 아무 단추나 누를 때 지어지거나 철거된다
  cancel(e) {
    if (!this.pointers.delete(e.pointerId)) return;
    if (this.pointers.size < 2) this.pinch = null;
    this.drag = null; this.pan = null;
    this.canvas.style.cursor = this.tool ? 'crosshair' : 'grab';
    this.updatePreview();
  }

  confirmPending() {
    if (!this.pending) return;
    this.drag = this.pending;
    this.pending = null;
    this.apply();
    this.drag = null;
    this.app.ui.hideConfirm();
    this.updatePreview();
  }
  cancelPending() {
    this.pending = null;
    this.app.ui.hideConfirm();
    this.updatePreview();
  }

  key(e, isDown) {
    const k = keyOf(e).toLowerCase();
    if (!isDown) { this.keys.delete(k); return; } // 입력칸에서 떼어도 놓는다
    if (isField(e.target)) return;
    if (isDown) {
      if (e.ctrlKey || e.metaKey || e.altKey) return; // 브라우저 단축키(Ctrl+B 등)는 건드리지 않는다
      if (e.repeat && k !== 'q' && k !== 'e') { if (k === ' ') e.preventDefault(); return; } // 누르고 있어도 켜고 끄는 것은 한 번만
      if (k === 'escape') { this.app.ui.selectTool(null); this.app.ui.closePanels(); }
      else if (k === ' ') { e.preventDefault(); this.app.ui.togglePause(); }
      else if (k >= '1' && k <= '9') this.app.ui.hotkeyGroup(+k - 1);
      else if (k === '0') this.app.ui.hotkeyGroup(9);
      else if (k === '-') this.app.ui.hotkeyGroup(10);
      else if (k === '=') this.app.ui.hotkeyGroup(11);
      else if (k === 'b') this.app.ui.selectToolById('bulldoze');
      else if (k === 'n') this.app.ui.togglePanel('nation');
      else if (k === 'enter' && this.pending) this.confirmPending();
      else if (k === 'f') this.app.ui.focusSearch();
      else if (k === 'q') this.r.zoomAt(this.r.cw / 2, this.r.ch / 2, 1 / 1.2);
      else if (k === 'e') this.r.zoomAt(this.r.cw / 2, this.r.ch / 2, 1.2);
      else if (k === 'v') this.app.toggle3d(); // 3D 보기
      this.keys.add(k);
    }
  }

  update(dt) {
    const s = (620 * dt) / this.r.cam.z;
    let dx = 0, dy = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= s;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx += s;
    if (this.keys.has('w') || this.keys.has('arrowup')) dy -= s;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dy += s;
    // 가장자리 이동 (PC 설정): 창 가장자리 14px 안에 마우스가 있으면 그쪽으로
    const D = this.app.device;
    if (D.edgePan && D.profile === 'pc' && this.mouseIn && !this.drag && !this.pan) {
      const [mx, my] = this.mouse, m = 14;
      if (mx < m) dx -= s; else if (mx > this.r.cw - m) dx += s;
      if (my < m) dy -= s; else if (my > this.r.ch - m) dy += s;
    }
    if (dx || dy) { this.r.cam.x += dx; this.r.cam.y += dy; this.r.clampCam(); }
  }

  locked(tool) {
    const unlock = tool.unlock ?? (tool.b ? BUILDINGS[tool.b].unlock : 0);
    return MILESTONES[this.game.state.milestone].pop < unlock ? unlock : 0;
  }

  // ───────── 미리보기 ─────────
  updatePreview() {
    const r = this.r, w = this.world, tool = this.tool, ui = this.app.ui;
    r.preview = null;
    if (!tool) { ui.setTip(null); return; }
    const act = this.drag || this.pending;
    const hv = act ? act.end : r.hover;
    if (!hv) { ui.setTip(null); return; }
    const money = this.game.state.money;
    const fmt = (n) => `₩${Math.round(n).toLocaleString()}`;
    if (tool.kind === 'missile') {
      const [x, y] = hv, T = tool.type, chk = checkStrike(this.game, tool.base, x, y, T);
      r.preview = { strike: { base: tool.base, x, y, ok: chk.ok, r: T.burn, core: T.kill, square: T.square } };
      this.tip(chk.ok ? `${T.icon} ${T.name} ${fmt(T.cost)} · ${T.range} · ${chk.hit ? `피해 범위에 건물 ${chk.hit}채` : '범위에 건물 없음'}` : chk.msg, !chk.ok);
      return;
    }
    if (tool.kind === 'deploy') {
      const [x, y] = hv, err = canDeploy(this.game, tool.unit, x, y), m = this.game.state.mutiny;
      r.preview = { strike: { x, y, ok: !err, r: tool.unit === 'aa' ? MUTINY.aaRange : 2.5, core: 0.8, color: '74,158,255' } };
      this.tip(err || `${tool.icon} ${tool.name} ${Math.min(GROUP[tool.unit], m.res[tool.unit])}개 배치 · 예비 ${m.res[tool.unit]}${tool.unit === 'aa' ? ' · 원은 대공 범위' : ''}`, !!err);
      return;
    }
    if (tool.kind === 'air') {
      const [x, y] = hv, ok = w.inb(x, y);
      r.preview = { strike: { x, y, ok, r: 2.2, core: 0.8 } };
      const gm = this.game.state.mutiny, big = gm && gm.grand;
      this.tip(big ? `✈️ 전투기 출격 · 남은 출격 ${gm.res.jet}` : `✈️ 해리어 공습 ${fmt(MUTINY.air)}`, !ok || (big ? gm.res.jet <= 0 : money < MUTINY.air));
      return;
    }
    if (tool.kind === 'road') {
      const path = act ? w.roadPath(...act.start, ...act.end) : [hv];
      const tiles = path.map(([x, y]) => [x, y, w.inb(x, y) && !w.bld[w.idx(x, y)] && w.canRoad(w.idx(x, y), tool.road)]);
      const { cost } = w.roadCost(path, tool.road);
      const rt = ROAD_TYPES[tool.road];
      r.preview = { tiles, color: 'rgba(160,170,190,0.6)' };
      this.tip(`${rt.name}(${rt.lanes}) ${path.length}칸 · ${fmt(cost)} · 용량 ${rt.cap}`, cost > money);
    } else if (tool.kind === 'rail') {
      const path = act ? w.roadPath(...act.start, ...act.end) : [hv];
      const tiles = path.map(([x, y]) => [x, y, w.inb(x, y) && w.canRail(w.idx(x, y))]);
      const { cost } = w.railCost(path);
      r.preview = { tiles, color: 'rgba(170,140,100,0.65)' };
      this.tip(`철도 ${path.length}칸 · ${fmt(cost)} · 유지비 ${fmt(RAIL.upkeep * path.length)}/월`, cost > money);
    } else if (tool.kind === 'toll') {
      const [x, y] = hv;
      const chk = w.checkToll(x, y);
      const row = w.inb(x, y) ? w.wideGroup(w.idx(x, y)) : [];
      r.preview = { tiles: row.length ? row.map((j) => [j % W, (j / W) | 0, chk.ok]) : [[x, y, false]], color: chk.ok ? 'rgba(255,190,60,0.7)' : 'rgba(255,80,60,0.6)' };
      this.tip(chk.ok ? `톨게이트${chk.n > 1 ? ` (폭 ${chk.n}칸 전체)` : ''} · ${fmt(chk.cost)} · 요금 ₩${this.game.state.tollRate}/대` : chk.msg, !chk.ok || chk.cost > money);
    } else if (tool.kind === 'zone') {
      const [s, e] = act ? [act.start, act.end] : [hv, hv];
      const rect = w.rectTiles(s[0], s[1], e[0], e[1]);
      const tiles = rect.map(([x, y]) => {
        const i = w.idx(x, y);
        return [x, y, tool.zone ? w.canZone(i) : !!(w.zone[i] && !w.bld[i])];
      });
      r.preview = { tiles, reach: true, color: tool.zone ? ZONE_COLORS[tool.zone] + '99' : 'rgba(255,255,255,0.4)' };
      this.tip(tool.zone ? `${tool.name} · 무료 (${this.zoneReach()})` : '구역 해제', false);
    } else if (tool.kind === 'bulldoze') {
      const [s, e] = act ? [act.start, act.end] : [hv, hv];
      const rect = w.rectTiles(s[0], s[1], e[0], e[1]);
      const { cost, n } = w.bulldozeCost(rect);
      r.preview = { tiles: rect.map(([x, y]) => [x, y, true]), color: 'rgba(255,90,60,0.45)' };
      this.tip(n ? `철거 ${n}개 · ${fmt(cost)}` : '철거할 대상 없음', cost > money);
    } else if (tool.kind === 'build') {
      const def = BUILDINGS[tool.b];
      const [x, y] = hv;
      const chk = w.checkBuild(tool.b, x, y);
      // 지었을 때 바라볼 길 쪽으로 미리 돌려 보여 준다
      r.preview = { build: { type: tool.b, x, y, ok: chk.ok, face: this.app.game.faceOf({ type: tool.b, def, x, y, w: def.w, h: def.h, door: -1 }) } };
      const seat = this.game.strict && SEATS[tool.b] ? ` · 정원 ${SEATS[tool.b].toLocaleString()}명` : '', warn = chk.ok ? this.game.siteWarn(tool.b, x, y) : '';
      this.tip(chk.ok ? `${def.name} · ${fmt(def.cost)} · 유지비 ${fmt(def.upkeep)}/월${seat}${warn ? ` · ⚠️ ${warn}` : ''}` : chk.msg, !chk.ok || def.cost > money);
    }
  }

  zoneReach() { return this.game.strict ? '도로에 닿은 칸 + 뒤 한 칸' : '도로 3칸 이내'; }

  // ───────── 적용 ─────────
  // 확인 대기 중이면 비용 문구를 확인 막대에 띄운다 (모바일은 손가락에 가리는 툴팁 대신)
  tip(text, bad) {
    const ui = this.app.ui;
    if (this.pending) ui.showConfirm(text, bad);
    else ui.setTip(text, this.mouse, bad);
  }

  apply() {
    const tool = this.tool, w = this.world, game = this.game, st = game.state, ui = this.app.ui;
    if (!tool || !this.drag) return;
    const lk = this.locked(tool);
    if (lk) { ui.toast(`🔒 인구 ${lk.toLocaleString()}명 달성 시 해금됩니다`, 'bad'); return; }
    const [s, e] = [this.drag.start, this.drag.end];
    let changed = false;
    if (tool.kind === 'missile') {
      const T = tool.type, chk = checkStrike(game, tool.base, ...e, T);
      if (!chk.ok) { ui.toast(`⚠️ ${chk.msg}`, 'bad'); return; }
      if (T.nuke && !confirm(`핵미사일을 발사할까요?\n35×35칸이 피해를 입습니다 (건물 ${chk.hit}채). 되돌릴 수 없습니다.`)) return;
      this.app.fireMissile(tool.base, ...e, T);
      ui.selectTool(null);
      return;
    }
    if (tool.kind === 'deploy') {
      const err = deploy(game, tool.unit, ...e);
      if (err) { ui.toast(`⚠️ ${err}`, 'bad'); return; }
      this.app.sfx('build'); ui.update(true);
      if (!(game.state.mutiny.res[tool.unit] > 0)) ui.selectTool(null);
      return;
    }
    if (tool.kind === 'air') {
      const gm = game.state.mutiny, big = gm && gm.grand;
      const err = !gm ? '반란이 이미 끝났습니다' : big ? (gm.phase === 'deploy' ? '작전을 개시한 뒤에 출격할 수 있습니다' : gm.res.jet <= 0 ? '남은 전투기 출격이 없습니다' : !w.inb(...e) ? '맵 밖입니다' : '') : !canAir(game) ? '가동 중인 공군·해군 기지가 필요합니다' : st.money < MUTINY.air ? '자금이 부족합니다' : !w.inb(...e) ? '맵 밖입니다' : '';
      if (err) { ui.toast(`⚠️ ${err}`, 'bad'); return; }
      this.app.callAir(...e);
      ui.selectTool(null);
      return;
    }
    if (tool.kind === 'road') {
      const path = w.roadPath(...s, ...e);
      const { cost, valid } = w.roadCost(path, tool.road);
      if (!valid) return;
      if (cost > st.money) { ui.toast('💸 자금이 부족합니다', 'bad'); return; }
      w.placeRoad(path, tool.road);
      st.money -= cost; changed = true;
      this.app.sfx('build');
    } else if (tool.kind === 'rail') {
      const path = w.roadPath(...s, ...e);
      const { cost, valid } = w.railCost(path);
      if (!valid) return;
      if (cost > st.money) { ui.toast('💸 자금이 부족합니다', 'bad'); return; }
      w.placeRail(path);
      st.money -= cost; changed = true;
      this.app.sfx('build');
    } else if (tool.kind === 'toll') {
      const [x, y] = e;
      const chk = w.checkToll(x, y);
      if (!chk.ok) { ui.toast(chk.msg, 'bad'); return; }
      if (chk.cost > st.money) { ui.toast('💸 자금이 부족합니다', 'bad'); return; }
      w.placeToll(x, y);
      st.money -= chk.cost; changed = true;
      this.app.sfx('build');
    } else if (tool.kind === 'zone') {
      const n = w.paintZone(w.rectTiles(s[0], s[1], e[0], e[1]), tool.zone);
      if (n) { changed = true; this.app.sfx('zone'); }
      else if (tool.zone) ui.toast(game.strict ? '도로에 닿은 칸과 그 바로 뒤 한 칸의 빈 땅에만 구역을 지정할 수 있습니다' : '도로에서 3칸 이내의 빈 땅에만 구역을 지정할 수 있습니다', 'info');
    } else if (tool.kind === 'bulldoze') {
      const rect = w.rectTiles(s[0], s[1], e[0], e[1]);
      const { cost, n } = w.bulldozeCost(rect);
      if (!n) return;
      if (cost > st.money) { ui.toast('💸 자금이 부족합니다', 'bad'); return; }
      w.bulldoze(rect);
      st.money -= cost; changed = true;
      this.app.sfx('bulldoze');
    } else if (tool.kind === 'build') {
      const [x, y] = e;
      const chk = w.checkBuild(tool.b, x, y);
      if (!chk.ok) { ui.toast(chk.msg, 'bad'); return; }
      const def = BUILDINGS[tool.b];
      if (def.cost > st.money) { ui.toast('💸 자금이 부족합니다', 'bad'); return; }
      w.startSite(w.addBuilding(tool.b, x, y, def.apt ? { occ: 0.3 } : {})); // 아파트는 30% 입주로 시작해 차오른다
      st.money -= def.cost; changed = true;
      this.app.sfx('build');
      const warn = game.siteWarn(tool.b, x, y);
      if (warn) ui.toast(`🚧 ${def.name}: ${warn}`, 'bad');
    }
    if (changed) { game.recomputeAll(); ui.update(true); vibrate(this.app.device, 14); }
  }
}
