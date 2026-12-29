// DOM UI: 상단 바 · 건설 도크(그룹 + 검색 격자) · 정보 보기 · 패널(예산·설정·국가·도움말·정보) · 모바일 탭/시트 · 알림
// PC·크롬북은 떠 있는 도크, 모바일은 하단 탭 + 시트로 배치가 바뀐다 (배치는 CSS, 동작은 여기)
import { REBUILD, RUIN_COST, nextMapSize } from './world.js';
import { TOOL_GROUPS, BUILDINGS, MILESTONES, ZONE_STATS, ROAD_TYPES, TERRAIN, SPEEDS, CITY_PROBLEMS, RAIL, TOLL, isHW } from './config.js';
import { OVERLAYS } from './render.js';
import { QUALITY } from './gfx.js';
import { WEATHER } from './weather.js';
import { PROFILES } from './device.js';
import * as N from './nation.js';
import { MISSILES, loadOf, crisisLoads } from './disaster.js';
import * as M from './mutiny.js';
const DEPLOY = { tank: ['🛡️', '전차'], inf: ['🪖', '보병'], aa: ['🎯', '대공'] };

const $ = (id) => document.getElementById(id);
const won = (n) => `₩${Math.round(n).toLocaleString()}`;
const num = (n) => Math.round(n).toLocaleString();
const TERRAIN_NAME = ['초원', '물', '모래사장'];
const PANELS = ['budget', 'help', 'info', 'settings', 'nation', 'milestones'];
const SPEED_LABEL = ['⏸', '▶', '▶▶', '▶▶▶', '×50', '×200', '×500'];
const ALL_TOOLS = TOOL_GROUPS.flatMap((g) => g.tools.map((t) => ({ t, g })));
const TOOL_BY_ID = new Map(ALL_TOOLS.map((x) => [x.t.id, x]));

export class UI {
  constructor(app) {
    this.app = app;
    this.group = null;
    this.sheet = null;
    this.lastUpdate = 0;
    this.natTab = 'overview';
    this.natBranch = 'air';
    this.cache = {};
    this.buildToolbar();
    this.buildOverlays();
    this.bindTop();
    this.bindDock();
    this.bindMobile();
    this.bindSettings();
    this.bindNation();
    $('crisis').onclick = (e) => { const b = e.target.closest('[data-cr]'); if (b && !b.disabled) this.crisisAction(b.dataset.cr); };
  }

  // ───────── 재난 · 반란 상황판 ─────────
  crisisAction(act) {
    const g = this.game, m = g.state.mutiny;
    if (!m) return;
    if (act === 'see') { const r = M.rebels(m)[0]; if (r) this.app.jumpTo({ x: r.x - 0.5, y: r.y - 0.5 }); return; }
    if (act === 'air') { this.selectGroup(null); this.selectTool({ id: 'air', kind: 'air', name: '해리어 공습', icon: '✈️', unlock: 0 }); return; }
    if (act.startsWith('put-')) {
      const unit = act.slice(4), [icon, name] = DEPLOY[unit];
      this.selectGroup(null); this.selectTool({ id: act, kind: 'deploy', unit, icon, name, unlock: 0 });
      if (this.mobile) this.closeSheet();
      return;
    }
    if (act === 'auto') { M.autoDeploy(g); this.selectTool(null); this.update(true); return; }
    if (act === 'charge') { m.charge = !m.charge; this.update(true); return; }
    if (act === 'start') { const e = M.beginBattle(g); if (e) this.toast(`⚠️ ${e}`, 'bad'); else { this.selectTool(null); this.setSpeed(1); this.app.sfx('siren'); } this.update(true); return; }
    const err = act === 'troops' ? M.sendTroops(g) : M.negotiate(g);
    if (err) this.toast(`⚠️ ${err}`, 'bad');
    else if (act === 'troops') { this.toast('🪖 진압군이 출동했습니다', 'good'); this.app.sfx('build'); }
    if (!g.state.mutiny) g.recomputeAll();
    this.app.drainEvents();
    this.update(true);
  }
  renderCrisis() {
    const g = this.game, st = g.state, m = st.mutiny, el = $('crisis'), L = crisisLoads(g), over = L.health > 1 || L.fire > 1;
    el.classList.toggle('hidden', !m && !over);
    el.classList.toggle('war', !!m);
    let s = '';
    if (m && m.grand) {
      const r = M.rebels(m).length, l = M.loyals(m).length, plan = m.phase === 'deploy';
      const put = (k) => `<button type="button" data-cr="put-${k}" ${m.res[k] > 0 ? '' : 'disabled'}>${DEPLOY[k][0]} ${DEPLOY[k][1]}<small>예비 ${m.res[k]}</small></button>`;
      s += `<div class="crh">🔥 <b>군사 대반란${plan ? ' · 배치 중' : ''}</b><button type="button" data-cr="see">전선 보기</button></div>
        <div class="crf"><span class="rb">반란군 ${r}</span><div class="crbar vs"><i style="width:${Math.round(l / Math.max(1, r + l) * 100)}%"></i></div><span class="ly">진압군 ${l}</span></div>
        <div class="crl"><span>${m.goalName} 점거</span><div class="crbar red"><i style="width:${Math.round(m.grip)}%"></i></div><b>${Math.round(m.grip)}%</b></div>
        <div class="crl"><span>반란군 전투기</span><span></span><b class="rb">${m.jets}기</b></div>
        <div class="crb">${put('tank')}${put('inf')}${put('aa')}
        <button type="button" data-cr="air" ${!plan && m.res.jet > 0 ? '' : 'disabled'}>✈️ 전투기<small>출격 ${m.res.jet}</small></button>
        ${plan ? `<button type="button" data-cr="auto">🧭 자동 배치<small>남은 예비 전부</small></button><button type="button" data-cr="start" class="go">⚔️ 작전 개시<small>전투 시작</small></button>`
          : `<button type="button" data-cr="charge" class="${m.charge ? 'go' : ''}">📣 ${m.charge ? '총공격 중' : '방어 중'}<small>누르면 전환</small></button>`}</div>`;
    } else if (m) {
      const r = M.rebels(m).length, l = M.loyals(m).length, dis = (c) => (c ? 'disabled' : '');
      s += `<div class="crh">🚩 <b>군사 반란 진압</b><button type="button" data-cr="see">전선 보기</button></div>
        <div class="crf"><span class="rb">반란군 ${r}</span><div class="crbar vs"><i style="width:${Math.round(l / Math.max(1, r + l) * 100)}%"></i></div><span class="ly">진압군 ${l}</span></div>
        <div class="crl"><span>${m.goalName} 점거</span><div class="crbar red"><i style="width:${Math.round(m.grip)}%"></i></div><b>${Math.round(m.grip)}%</b></div>
        <div class="crb"><button type="button" data-cr="troops" ${dis(st.money < M.MUTINY.troops || l + 3 > M.MUTINY.maxLoyal)}>🪖 진압군<small>${won(M.MUTINY.troops)}</small></button>
        <button type="button" data-cr="air" ${dis(!M.canAir(g) || st.money < M.MUTINY.air)} title="${M.canAir(g) ? '' : '공군·해군 기지가 필요합니다'}">✈️ 공습<small>${M.canAir(g) ? won(M.MUTINY.air) : '기지 필요'}</small></button>
        <button type="button" data-cr="talk" ${dis(m.talk > 0 || st.money < M.talkCost(m))}>🤝 협상 ${Math.round(M.talkOdds(m) * 100)}%<small>${m.talk > 0 ? `${Math.ceil(m.talk)}초 뒤` : won(M.talkCost(m))}</small></button></div>`;
    }
    if (over) {
      const row = (ic, nm, v) => `<div class="crl"><span>${ic} ${nm}</span><div class="crbar ${v > 1 ? 'red' : ''}"><i style="width:${Math.min(100, Math.round(v / 3 * 100))}%"></i></div><b>${v > 1 ? '포화 ' : ''}${Math.round(v * 100)}%</b></div>`;
      s += `${m ? '' : '<div class="crh">🚨 <b>재난 사태</b></div>'}${row('🏥', '병원', L.health)}${row('🚒', '소방서', L.fire)}`;
    }
    this.html(el, s);
  }

  get game() { return this.app.game; }
  get mobile() { return this.app.device.profile === 'mobile'; }

  // 같은 내용이면 DOM을 다시 쓰지 않는다 (클릭 중인 요소가 교체되는 것 방지 + 레이아웃 비용 절감)
  html(el, s) { if (this.cache[el.id] !== s) { this.cache[el.id] = s; el.innerHTML = s; } }

  // ───────── 건설 도구 ─────────
  buildToolbar() {
    const bar = $('toolbar');
    bar.innerHTML = '';
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
    let n = 0;
    TOOL_GROUPS.forEach((g) => {
      const k = g.id === 'life' ? -1 : n++; // 나중에 끼운 '생활' 때문에 손에 익은 숫자 키가 밀리지 않게
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tgroup';
      b.dataset.group = g.id;
      b.title = `${g.name} (${g.id === 'bulldoze' ? 'B' : keys[k]})`;
      b.innerHTML = `<span class="ic">${g.icon}</span><span class="lb">${g.name}</span><kbd>${g.id === 'bulldoze' ? 'B' : keys[k] || ''}</kbd>`;
      b.onclick = () => (g.id === 'bulldoze' ? this.selectToolById('bulldoze') : this.selectGroup(this.group === g.id && !this.mobile ? null : g.id));
      bar.appendChild(b);
    });
  }

  bindDock() {
    const s = $('toolSearch');
    s.oninput = () => this.search(s.value);
    s.onkeydown = (e) => {
      if (e.key === 'Enter') {
        const first = [...document.querySelectorAll('#toolGrid .tool')].find((el) => !el.classList.contains('locked'));
        if (first) { this.pickTool(TOOL_BY_ID.get(first.dataset.tool).t); s.blur(); }
      } else if (e.key === 'Escape') { s.value = ''; this.search(''); s.blur(); }
    };
    $('subClose').onclick = () => (this.mobile ? this.closeSheet() : this.selectGroup(null));
    $('toolChipX').onclick = () => this.selectTool(null);
    $('toolChip').onclick = (e) => { if (e.target.id !== 'toolChipX' && this.mobile) this.openSheet('build'); };
    $('actOk').onclick = () => this.app.input.confirmPending();
    $('actCancel').onclick = () => this.app.input.cancelPending();
  }

  selectGroup(gid) {
    this.group = gid;
    document.querySelectorAll('.tgroup').forEach((b) => b.classList.toggle('on', b.dataset.group === gid));
    const sub = $('subbar');
    $('toolSearch').value = '';
    if (!gid || gid === 'bulldoze') {
      sub.classList.add('hidden');
      if (this.mobile && !gid && this.sheet === 'build') this.selectGroup(TOOL_GROUPS[0].id);
      return;
    }
    const g = TOOL_GROUPS.find((x) => x.id === gid);
    $('subTitle').textContent = `${g.icon} ${g.name}`;
    this.renderTools(g.tools.map((t) => ({ t, g })), false);
    sub.classList.remove('hidden');
  }

  // 모든 그룹에서 이름·설명으로 찾기
  search(q) {
    q = q.trim().toLowerCase();
    if (!q) {
      if (this.group && this.group !== 'bulldoze') this.selectGroup(this.group);
      else this.renderTools(ALL_TOOLS, true);
      return;
    }
    const hit = ALL_TOOLS.filter(({ t }) => {
      const d = t.b ? BUILDINGS[t.b] : null;
      return t.name.toLowerCase().includes(q) || (d && (d.name.toLowerCase().includes(q) || (d.desc || '').toLowerCase().includes(q)));
    });
    $('subTitle').textContent = `🔍 ${hit.length}개`;
    this.renderTools(hit, true);
  }

  focusSearch() {
    if (this.mobile) this.openSheet('build');
    else if ($('subbar').classList.contains('hidden')) {
      $('subbar').classList.remove('hidden');
      $('subTitle').textContent = '🔍 모든 건물';
      this.renderTools(ALL_TOOLS, true);
    }
    requestAnimationFrame(() => $('toolSearch').focus());
  }

  renderTools(items, showGroup) {
    const grid = $('toolGrid');
    grid.textContent = '';
    if (!items.length) { grid.innerHTML = '<div class="empty">찾는 건물이 없습니다</div>'; return; }
    const frag = document.createDocumentFragment();
    for (const { t, g } of items) {
      const def = t.b ? BUILDINGS[t.b] : null;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tool';
      b.dataset.tool = t.id;
      const cost = def ? won(def.cost) : t.kind === 'road' ? `${won(ROAD_TYPES[t.road].cost)}/칸` : t.kind === 'rail' ? `${won(RAIL.cost)}/칸`
        : t.kind === 'toll' ? won(ROAD_TYPES[6].cost - ROAD_TYPES[3].cost) : t.kind === 'zone' ? '무료' : '';
      const desc = def ? def.desc : t.desc;
      b.title = desc ? `${def ? def.name : t.name} — ${desc}` : t.name;
      b.innerHTML = `<span class="ic">${def ? def.icon : t.icon}</span><span class="nm">${t.name}</span><span class="cs">${cost}</span>` +
        (desc ? `<span class="ds">${desc}</span>` : '') + '<span class="lock"></span>' + (showGroup ? `<span class="grp">${g.icon}</span>` : '');
      b.onclick = () => this.pickTool(t);
      frag.appendChild(b);
    }
    grid.appendChild(frag);
    this.refreshLocks();
    this.markTool();
  }

  refreshLocks() {
    document.querySelectorAll('#toolGrid .tool').forEach((el) => {
      const lk = this.app.input.locked(TOOL_BY_ID.get(el.dataset.tool).t);
      el.classList.toggle('locked', !!lk);
      el.querySelector('.lock').textContent = lk ? `🔒 ${num(lk)}` : '';
    });
  }

  pickTool(t) {
    const cur = this.app.input.tool;
    this.selectTool(cur && cur.id === t.id ? null : t);
    // 모바일: 도구를 고르면 시트를 닫아 지도를 넓게 보여 준다
    if (this.mobile && this.app.input.tool) this.closeSheet();
  }

  selectTool(t) {
    if (t && this.app.input.locked(t)) {
      this.toast(`🔒 인구 ${num(this.app.input.locked(t))}명 달성 시 해금됩니다`, 'bad');
      return;
    }
    this.app.input.setTool(t);
    if (!t && this.group === 'bulldoze') this.selectGroup(null);
    // 도구에 맞는 정보 보기 자동 표시
    const d = t && t.b ? BUILDINGS[t.b] : null;
    const auto = d ? (d.powerOut ? 'power' : d.waterOut ? 'water' : d.cover && d.cover !== 'park' ? d.cover : d.nuis ? 'nuisance' : null) : null;
    if (auto && OVERLAYS[auto]) this.setOverlay(auto, true);
    else if (this.autoOverlay) this.setOverlay(null);
    this.markTool();
  }

  selectToolById(id) {
    const x = TOOL_BY_ID.get(id);
    if (!x) return;
    if (x.g.id === 'bulldoze') {
      const on = !(this.app.input.tool && this.app.input.tool.id === 'bulldoze');
      this.selectGroup(null);
      this.group = on ? 'bulldoze' : null;
      this.selectTool(on ? x.t : null);
      if (this.mobile && on) this.closeSheet();
      return;
    }
    this.selectGroup(x.g.id); this.selectTool(x.t);
  }

  hotkeyGroup(n) {
    const g = TOOL_GROUPS.filter((x) => x.id !== 'life')[n];
    if (!g) return;
    if (g.id === 'bulldoze') this.selectToolById('bulldoze');
    else this.selectGroup(this.group === g.id ? null : g.id);
  }

  markTool() {
    const t = this.app.input.tool, id = t && t.id;
    document.querySelectorAll('#toolGrid .tool').forEach((el) => el.classList.toggle('on', el.dataset.tool === id));
    document.querySelector('.tgroup[data-group="bulldoze"]')?.classList.toggle('on', id === 'bulldoze');
    this.updateChip();
  }

  // 모바일: 선택한 도구를 하단 칩으로 표시 (탭하면 시트, ✕ 해제)
  updateChip() {
    const t = this.app.input.tool, chip = $('toolChip');
    const show = this.mobile && t && !this.sheet && $('actionBar').classList.contains('hidden');
    chip.classList.toggle('hidden', !show);
    if (show) {
      const d = t.b ? BUILDINGS[t.b] : null;
      $('toolChipText').textContent = `${d ? d.icon : t.icon} ${t.name} · 그려서 배치`;
    }
  }

  // 터치 확인 막대
  showConfirm(text, bad) {
    const t = this.app.input.tool, d = t && t.b ? BUILDINGS[t.b] : null;
    $('actIcon').textContent = d ? d.icon : t ? t.icon : '';
    $('actText').textContent = text || '';
    $('actText').classList.toggle('bad', !!bad);
    $('actOk').disabled = !!bad;
    $('actionBar').classList.remove('hidden');
    document.body.classList.add('confirming');
    $('toolChip').classList.add('hidden');
  }
  hideConfirm() {
    $('actionBar').classList.add('hidden');
    document.body.classList.remove('confirming');
    this.updateChip();
  }

  // ───────── 정보 보기 (오버레이) ─────────
  buildOverlays() {
    const box = $('overlays');
    box.innerHTML = '<div class="ovt">🗺️ 정보 보기</div>';
    for (const [k, name] of Object.entries(OVERLAYS)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.ov = k;
      b.textContent = name;
      b.onclick = () => {
        this.setOverlay(this.app.renderer.overlay === k ? null : k);
        if (this.mobile) this.closeSheet();
      };
      box.appendChild(b);
    }
  }

  setOverlay(k, auto = false) {
    this.app.renderer.overlay = k;
    this.autoOverlay = auto && !!k;
    this.app.renderer.updateOverlayCache(true);
    document.querySelectorAll('#overlays button').forEach((b) => b.classList.toggle('on', b.dataset.ov === k));
    $('legend').innerHTML = k ? `<b>${OVERLAYS[k]}</b> ${this.legend(k)}` : '';
    $('legend').classList.toggle('hidden', !k);
  }

  legend(k) {
    const L = {
      power: '<i style="background:#ffd600"></i>공급 <i style="background:#e63232"></i>부족',
      water: '<i style="background:#28c8ff"></i>공급 <i style="background:#e63232"></i>부족',
      traffic: '<i style="background:#3c3"></i>원활 <i style="background:#ec3"></i>보통 <i style="background:#e33"></i>정체',
      pollution: '<i style="background:#3a6"></i>깨끗 <i style="background:#a52"></i>오염',
      landvalue: '<i style="background:#e33"></i>낮음 <i style="background:#ec3"></i>중간 <i style="background:#3c3"></i>높음',
      nuisance: '<i style="background:#3a6"></i>영향 없음 <i style="background:#c4c"></i>지가 하락',
    };
    return L[k] || '<i style="background:#4696ff"></i>서비스 범위';
  }

  // 3D 보기를 켜고 끌 때: 건설 도구·미니맵을 숨기고 3D 조작 막대를 보인다
  on3d(on) {
    $('btn3d').classList.toggle('on', on);
    $('v3dBar').classList.toggle('hidden', !on); $('v3dLift').classList.toggle('hidden', !on);
    if (!on) return;
    this.app.v3d.syncBar = () => this.sync3d();
    $('v3dHint').textContent = matchMedia('(pointer: coarse)').matches ? '한 손가락 이동 · 두 손가락 확대·회전 · 건물 두 번 누르면 가운데로' : '끌기 이동 · 오른쪽 끌기 회전 · 휠 확대 · R/F 또는 Shift+끌기 높이 · 건물 더블클릭 가운데로 · Esc 2D';
    this.sync3d();
  }
  sync3d() {
    const v = this.app.v3d;
    $('v3dAuto').classList.toggle('on', v.auto);
    document.querySelectorAll('#v3dBar [data-tod]').forEach((b) => b.classList.toggle('on', (b.dataset.tod === '' ? null : +b.dataset.tod) === v.todLock));
    const w = this.app.renderer.wx.mode; $('v3dWx').textContent = '날씨 ' + (w === 'auto' ? '흐름' : WEATHER[w].name); $('v3dWx').classList.toggle('on', w !== 'auto');
  }

  // ───────── 상단 바 · 패널 ─────────
  bindTop() {
    document.querySelectorAll('#speed button').forEach((b) => (b.onclick = () => { this.setSpeed(+b.dataset.s); $('speed').classList.remove('pop'); }));
    $('btnBudget').onclick = () => this.togglePanel('budget');
    $('btnNation').onclick = () => this.togglePanel('nation');
    $('btnHelp').onclick = () => this.togglePanel('help');
    $('btnSettings').onclick = () => this.togglePanel('settings');
    // 🧊 3D 보기
    $('btn3d').onclick = () => this.app.toggle3d();
    $('v3dBack').onclick = () => this.app.toggle3d(false);
    // 높이 단추: 누르고 있는 동안 움직인다. 글쇠로 누르면 한 걸음씩
    document.querySelectorAll('#v3dLift button').forEach((b) => {
      const k = b.dataset.lift, off = () => this.app.v3d && this.app.v3d.keys.delete(k);
      b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); this.app.v3d.keys.add(k); };
      b.onpointerup = b.onpointercancel = b.onlostpointercapture = off;
      b.oncontextmenu = (e) => e.preventDefault();
      b.onclick = (e) => { if (!e.detail) { const g = this.app.v3d.goal; g.y += (k === 'up' ? 1 : -1) * (0.4 + g.dist * 0.05); } };
    });
    $('v3dWx').onclick = () => { const R = this.app.renderer, o = ['auto', 'clear', 'cloudy', 'rain', 'storm', 'snow', 'blizzard', 'fog'], k = o[(o.indexOf(R.wx.mode) + 1) % o.length]; this.app.setGfxOpt('weather', k); R.wx.set(k, k !== 'auto'); this.sync3d(); };
    $('v3dAuto').onclick = () => { const v = this.app.v3d; v.auto = !v.auto; this.sync3d(); };
    document.querySelectorAll('#v3dBar [data-tod]').forEach((b) => (b.onclick = () => { this.app.v3d.todLock = b.dataset.tod === '' ? null : +b.dataset.tod; this.sync3d(); }));
    $('btnSave').onclick = () => this.app.saveAll();
    $('btnMenu').onclick = () => this.app.goHome();
    $('btnSound').onclick = () => this.toggleSound();
    for (const z of ['r', 'c', 'i']) {
      $(`tax_${z}`).oninput = (e) => {
        this.game.state.tax[z] = +e.target.value;
        this.game.computeStats();
        this.renderBudget();
      };
    }
    $('tollRate').oninput = (e) => {
      this.game.state.tollRate = +e.target.value;
      this.game.computeStats();
      this.renderBudget();
    };
    $('milestone').onclick = () => this.togglePanel('milestones');
    $('milestone').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.togglePanel('milestones'); } };
    document.querySelectorAll('.panel .close').forEach((b) => (b.onclick = () => this.closePanels()));
    $('advice').onclick = () => {
      // 불이 난 동안에는 접기 대신 화재 현장으로 이동 (여러 곳이면 누를 때마다 다음 곳)
      const fires = this.game.fires();
      if (!fires.length) { $('advice').classList.toggle(this.mobile ? 'open' : 'min'); return; }
      this.fireIdx = ((this.fireIdx ?? -1) + 1) % fires.length;
      this.app.jumpTo(this.game.spot(fires[this.fireIdx]));
    };
    $('problems').onclick = (e) => {
      const pr = e.target.closest('.pr');
      if (pr && pr.dataset.fix) this.toast(`${pr.dataset.name} — 해결: ${pr.dataset.fix}`, 'info');
    };
  }

  toggleSound() {
    this.app.muted = !this.app.muted;
    const ic = this.app.muted ? '🔇' : '🔊';
    $('btnSound').textContent = ic;
    const m = document.querySelector('#moreMenu [data-act="sound"]');
    if (m) m.textContent = `${ic} 소리 ${this.app.muted ? '꺼짐' : '켜짐'}`;
  }

  setSpeed(s) {
    this.app.speed = s;
    if (s > 0) this.prevSpeed = s;
    document.querySelectorAll('#speed button').forEach((b) => b.classList.toggle('on', +b.dataset.s === s));
    $('paused').classList.toggle('hidden', s !== 0);
    $('spdBtn').textContent = SPEED_LABEL[s] || '▶';
  }
  togglePause() { this.setSpeed(this.app.speed ? 0 : this.prevSpeed || 1); }

  togglePanel(id) {
    const el = $(id);
    const open = el.classList.contains('hidden');
    this.closePanels();
    if (open) {
      el.classList.remove('hidden');
      if (id === 'budget') this.renderBudget();
      if (id === 'settings') this.renderSettings();
      if (id === 'help') $('ruleNote').textContent = this.game.strict ? '이 도시는 새 규칙으로 돌아가요.' : '이 도시는 규칙이 바뀌기 전에 만들어서 옛 규칙 그대로 돌아가요. 구역은 도로 3칸까지 되고, 정원·길·역 제한이 없어요.';
      if (id === 'nation') this.renderNation();
      if (id === 'milestones') this.renderMilestones();
      el.scrollTop = 0;
    }
    this.markTabs();
  }
  closePanels() {
    PANELS.forEach((id) => $(id).classList.add('hidden'));
    this.closeSheet();
  }

  // ───────── 모바일: 탭 · 시트 · FAB · 속도 팝업 ─────────
  bindMobile() {
    document.querySelectorAll('#tabbar [data-tab]').forEach((b) => (b.onclick = () => {
      const t = b.dataset.tab;
      if (t === 'build' || t === 'view' || t === 'more') this.openSheet(t);
      else this.togglePanel(t);
    }));
    document.querySelectorAll('#moreMenu [data-act]').forEach((b) => (b.onclick = () => {
      const a = b.dataset.act;
      if (a === 'save') { this.closeSheet(); this.app.saveAll(); }
      else if (a === 'sound') this.toggleSound();
      else if (a === 'settings' || a === 'help') this.togglePanel(a);
      else if (a === 'account') { this.closeSheet(); this.app.auth.open(); }
      else if (a === 'menu') { this.closeSheet(); this.app.goHome(); }
      else if (a === 'v3d') { this.closeSheet(); this.app.toggle3d(); }
    }));
    const R = () => this.app.renderer;
    $('fabIn').onclick = () => R().zoomAt(R().cw / 2, R().ch / 2, 1.3);
    $('fabOut').onclick = () => R().zoomAt(R().cw / 2, R().ch / 2, 1 / 1.3);
    $('fabMap').onclick = () => { const on = document.body.classList.toggle('mm-on'); $('fabMap').classList.toggle('on', on); };
    $('spdBtn').onclick = (e) => { e.stopPropagation(); $('speed').classList.toggle('pop'); };
    document.addEventListener('pointerdown', (e) => {
      if ($('speed').classList.contains('pop') && !e.target.closest('#speed, #spdBtn')) $('speed').classList.remove('pop');
    });
  }

  openSheet(name) {
    const same = this.sheet === name;
    this.closePanels();
    if (same) return;
    this.sheet = name;
    document.body.classList.add(`sheet-${name}`, 'sheet-open');
    if (name === 'more') $('moreMenu').classList.remove('hidden');
    if (name === 'build' && (!this.group || this.group === 'bulldoze')) this.selectGroup(TOOL_GROUPS[0].id);
    else if (name === 'build') this.markTool();
    this.markTabs();
    this.updateChip();
  }
  closeSheet() {
    if (this.sheet) document.body.classList.remove(`sheet-${this.sheet}`, 'sheet-open');
    this.sheet = null;
    $('moreMenu').classList.add('hidden');
    this.markTabs();
    this.updateChip();
  }
  markTabs() {
    const open = (id) => !$(id).classList.contains('hidden');
    const on = {
      build: this.sheet === 'build', view: this.sheet === 'view', budget: open('budget'), nation: open('nation'),
      more: this.sheet === 'more' || open('settings') || open('help'),
    };
    document.querySelectorAll('#tabbar [data-tab]').forEach((b) => b.classList.toggle('on', !!on[b.dataset.tab]));
    $('btnNation').classList.toggle('on', on.nation);
    $('btnSettings').classList.toggle('on', open('settings'));
    $('btnBudget').classList.toggle('on', on.budget);
  }

  // 기기 프로필이 바뀌면 시트/칩 상태를 정리
  onDevice() {
    this.closeSheet();
    $('speed').classList.remove('pop');
    if (!this.mobile && !this.group) $('subbar').classList.add('hidden');
    this.updateChip();
    this.renderSettings();
  }

  // ───────── 설정 패널 ─────────
  bindSettings() {
    const A = this.app;
    document.querySelectorAll('#devSeg [data-dev]').forEach((b) => (b.onclick = () => A.setDevice({ mode: b.dataset.dev })));
    document.querySelectorAll('#qSeg [data-q]').forEach((b) => (b.onclick = () => A.setQuality(b.dataset.q)));
    $('gfxDayNight').onchange = (e) => A.setDayNight(e.target.checked);
    document.querySelectorAll('#ultraOpts [data-opt]').forEach((el) => (el.onchange = () =>
      A.setGfxOpt(el.dataset.opt, el.type === 'checkbox' ? el.checked : el.dataset.num !== undefined ? +el.value : el.value)));
    $('ultraReset').onclick = () => A.setGfxOpt(null);
    $('ambVol').oninput = (e) => { A.amb.setVolume(+e.target.value); $('ambVal').textContent = e.target.value; };
    $('gfxAuto').onchange = (e) => A.setAutoQuality(e.target.checked);
    document.querySelectorAll('#wheelSeg [data-wheel]').forEach((b) => (b.onclick = () => A.setDevice({ wheel: b.dataset.wheel })));
    $('optConfirm').onchange = (e) => A.setDevice({ confirm: e.target.checked });
    $('optHaptics').onchange = (e) => A.setDevice({ haptics: e.target.checked });
    $('optEdge').onchange = (e) => A.setDevice({ edgePan: e.target.checked });
    document.querySelectorAll('#uiSeg [data-ui]').forEach((b) => (b.onclick = () => A.setDevice({ uiScale: b.dataset.ui })));
    $('btnExpand').onclick = () => A.expandMap();
  }

  renderSettings() {
    const d = this.app.device, g = this.app.gfx;
    const seg = (sel, attr, val) => document.querySelectorAll(sel).forEach((b) => {
      const on = b.dataset[attr] === val;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on);
    });
    seg('#devSeg [data-dev]', 'dev', d.mode);
    const P = PROFILES[d.profile];
    $('devDetected').textContent = `· 자동 감지: ${PROFILES[d.detected].icon} ${PROFILES[d.detected].name}`;
    $('devDesc').textContent = `${P.icon} ${P.name} — ${P.desc}`;
    seg('#qSeg [data-q]', 'q', g.q);
    $('gfxDesc').textContent = QUALITY[g.q].desc;
    const dn = $('gfxDayNight');
    dn.checked = g.dayNight;
    dn.disabled = !QUALITY[g.q].dayNight;
    dn.parentElement.classList.toggle('off', dn.disabled);
    $('gfxAuto').checked = !!g.auto;
    $('ambVol').value = $('ambVal').textContent = this.app.amb.vol;
    const ul = !!QUALITY[g.q].fx;
    $('ultraOpts').classList.toggle('hidden', !ul);
    if (ul) document.querySelectorAll('#ultraOpts [data-opt]').forEach((el) => { const v = g.opt[el.dataset.opt]; if (el.type === 'checkbox') el.checked = !!v; else el.value = String(v); });
    seg('#wheelSeg [data-wheel]', 'wheel', d.wheel);
    $('optConfirm').checked = d.confirm;
    $('optHaptics').checked = d.haptics;
    $('optEdge').checked = d.edgePan;
    $('optHaptics').parentElement.classList.toggle('off', d.profile === 'pc');
    $('optEdge').parentElement.classList.toggle('off', d.profile !== 'pc');
    seg('#uiSeg [data-ui]', 'ui', d.uiScale);
    // 맵 크기: 옛 도시(72×72 등)도 단계별로 넓힐 수 있다
    const gw = this.app.game && this.app.game.world;
    if (gw) {
      const nx = nextMapSize(gw.W);
      $('mapSizeV').textContent = nx ? `현재 ${gw.W}×${gw.H} → ${nx}×${nx}로 넓히면 땅이 ${Math.round((nx * nx) / (gw.W * gw.H) * 100 - 100)}% 늘어나요. 기존 도시는 그대로 두고 오른쪽·위·아래로 새 땅이 생깁니다.` : `현재 ${gw.W}×${gw.H} · 최대 크기입니다`;
      $('btnExpand').disabled = !nx;
      $('btnExpand').textContent = nx ? `맵 늘리기 (${nx}×${nx})` : '최대 크기';
    }
  }

  // ───────── 국가 창 ─────────
  bindNation() {
    document.querySelectorAll('#natTabs [data-nt]').forEach((b) => (b.onclick = () => { this.natTab = b.dataset.nt; this.renderNation(); }));
    const body = $('natBody');
    body.addEventListener('click', (e) => {
      const el = e.target.closest('[data-act]');
      if (!el || el.disabled || el.tagName === 'SELECT') return;
      this.nationAction(el.dataset.act, el.dataset);
    });
    body.addEventListener('change', (e) => {
      const el = e.target.closest('select[data-act]');
      if (el) this.nationAction(el.dataset.act, { ...el.dataset, v: el.value });
    });
  }

  nationAction(act, d) {
    const g = this.game, k = +d.k || 1, f = +d.f;
    let err = null, ok = '';
    switch (act) {
      case 'branch': this.natBranch = d.b; break;
      case 'buy': err = N.buy(g, d.w, k); ok = `${N.WEAPONS[d.w].icon} ${N.WEAPONS[d.w].name} ${k}${N.BRANCHES[N.WEAPONS[d.w].b].unit} 구매`; break;
      case 'up': err = N.upgrade(g, d.w); ok = `${N.WEAPONS[d.w].name} Lv.${N.level(g.state.nation, d.w)} 달성`; break;
      case 'retire': err = N.retire(g, d.w, 1); ok = `${N.WEAPONS[d.w].name} 1${N.BRANCHES[N.WEAPONS[d.w].b].unit} 퇴역 (30% 환급)`; break;
      case 'form': { const nf = N.createForm(g, this.natBranch, +d.t); ok = `${nf.name} 창설`; break; }
      case 'add': err = N.assign(g, f, d.w, 1); break;
      case 'rem': err = N.assign(g, f, d.w, -1); break;
      case 'fill': {
        // 남은 정원을 미배치 무기로 자동 채움 (전력이 높은 순)
        const fm = g.state.nation.forms.find((x) => x.id === f);
        const ws = Object.keys(N.WEAPONS).filter((w) => N.WEAPONS[w].b === fm.branch).sort((a, b) => N.unitPower(g.state.nation, b) - N.unitPower(g.state.nation, a));
        for (const w of ws) while (!N.assign(g, f, w, 1));
        break;
      }
      case 'disband': N.disband(g, f); break;
      case 'mission': N.setMission(g, f, d.v); break;
      case 'parent': err = N.attach(g, f, d.v ? +d.v : null); break;
      case 'policy': err = N.setPolicy(g, d.key, d.val); break;
    }
    if (err) this.toast(`⚠️ ${err}`, 'bad');
    else {
      if (ok) this.toast(`🎖️ ${ok}`, 'good');
      if (act === 'buy' || act === 'up') this.app.sfx('build');
      g.computeStats();
      this.update(true);
    }
    this.renderNation();
  }

  renderNation() {
    const g = this.game, n = N.ensureNation(g.state);
    const ns = N.nationStats(g), es = N.essentials(g);
    this.natCache = { ns, es };
    this.renderNatHead();
    document.querySelectorAll('#natTabs [data-nt]').forEach((b) => b.classList.toggle('on', b.dataset.nt === this.natTab));
    const fn = { overview: this.natOverview, arsenal: this.natArsenal, forces: this.natForces, policy: this.natPolicy }[this.natTab];
    const body = $('natBody');
    const st = body.scrollTop;
    body.innerHTML = fn.call(this, g, n, ns, es);
    body.scrollTop = st;
  }

  renderNatHead() {
    const g = this.game, ns = N.nationStats(g), es = N.essentials(g);
    const def = (g.problems || []).find((p) => p.id === 'defense');
    const sec = !def || !def.active ? '<b class="pos">해당 없음</b>' : def.sev > 0.15 ? '<b class="neg">부족</b>' : '<b class="pos">양호</b>';
    this.html($('natHead'),
      `<div class="kpi"><small>국가 등급</small><b>${N.rank(es.score, ns.power)}</b></div>` +
      `<div class="kpi"><small>국가 완성도</small><b>${Math.round(es.score * 100)}%</b></div>` +
      `<div class="kpi"><small>국방력 · 안보</small><b>${num(ns.power)}</b> ${sec}</div>` +
      `<div class="kpi"><small>군 유지비</small><b>${won(ns.upkeep)}/월</b></div>`);
  }

  branchTabs() {
    return `<div class="btabs">${N.BRANCH_ORDER.map((b) => `<button type="button" data-act="branch" data-b="${b}" class="${b === this.natBranch ? 'on' : ''}">${N.BRANCHES[b].icon} ${N.BRANCHES[b].name}</button>`).join('')}</div>`;
  }

  natOverview(g, n, ns, es) {
    const cap = N.capacity(g);
    const maxP = Math.max(1, ...Object.values(ns.byBranch));
    const ess = es.list.map((e) => `<div class="${e.ok ? 'y' : e.part ? 'p' : 'n'}"><b>${e.ok ? '✔' : e.part ? '◐' : '✖'} ${e.name}</b><small>${e.hint}</small></div>`).join('');
    const rows = N.BRANCH_ORDER.map((b) => {
      const B = N.BRANCHES[b];
      return `<div class="brow"><span>${B.icon} ${B.name}</span><div class="pbar2"><i style="width:${(ns.byBranch[b] / maxP) * 100}%"></i></div><b>${num(ns.byBranch[b])} <small class="dim">${N.owned(n, b)}/${cap[b]}${B.unit}</small></b></div>`;
    }).join('');
    return `<h4>🏛️ 국가 필수 요소 — 국가 기관 탭(🏛️)과 국방 탭(🎖️)에서 지어요</h4><div class="ess">${ess}</div>
      <h4>🎖️ 군종별 전력 <small class="hint">(보유/기지 수용량)</small></h4>${rows}
      <h4>📘 국방 시작하기</h4>
      <ol class="guide">
        <li><b>국방부</b>를 짓고 공군·해군·육군·미사일 <b>기지</b>를 지으면 군종별로 무기를 보유할 수 있어요 (기지마다 수용량).</li>
        <li><b>무기 구매·레벨</b> 탭에서 게임 머니로 무기를 사고 레벨을 올려요. Lv6 이상은 <b>국방과학연구소</b>, <b>방위산업 공장</b>이 있으면 업그레이드 15% 할인.</li>
        <li><b>편제</b> 탭에서 편대(소대·전대·포대)에 무기를 배치하고, 비행대대·비행단처럼 상위 제대로 묶어 임무(초계·훈련·정비)를 맡겨요.</li>
        <li>제대에 넣지 않은 무기는 전력이 60%만 나와요. 정원을 채우면 +10%, 조기경보기·급유기·항공모함은 제대 전체를 강화해요.</li>
      </ol>`;
  }

  natArsenal(g, n) {
    const b = this.natBranch, B = N.BRANCHES[b], cap = N.capacity(g)[b], have = N.owned(n, b);
    const rows = Object.entries(N.WEAPONS).filter(([, W]) => W.b === b).map(([wid, W]) => {
      const lv = N.level(n, wid), m = N.levelMult(lv), inv = n.inv[wid] || 0, free = N.unassigned(n, wid);
      const why = N.canBuy(g, wid, 1), whyUp = N.canUpgrade(g, wid);
      const upCost = lv < N.MAX_LEVEL ? N.upgradePrice(g, wid) : 0;
      const bar = Array.from({ length: N.MAX_LEVEL }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
      return `<div class="wrow"><span class="wi">${W.icon}</span>
        <span class="wn">${W.name}<small>${W.role}</small> <span class="lvbar" title="Lv.${lv}">${bar}</span> <small>Lv.${lv}</small></span>
        <span class="wa">
          <button type="button" class="nbtn pri" data-act="buy" data-w="${wid}" data-k="1" ${why ? 'disabled' : ''} title="${why || ''}">+1 ${won(W.cost)}</button>
          <button type="button" class="nbtn" data-act="buy" data-w="${wid}" data-k="4" ${N.canBuy(g, wid, 4) ? 'disabled' : ''}>+4</button>
          <button type="button" class="nbtn up" data-act="up" data-w="${wid}" ${whyUp ? 'disabled' : ''} title="${whyUp || ''}">${lv >= N.MAX_LEVEL ? 'MAX' : `Lv↑ ${won(upCost)}`}</button>
          <button type="button" class="nbtn warnb" data-act="retire" data-w="${wid}" ${free ? '' : 'disabled'} title="구매가의 30% 환급">퇴역</button>
        </span>
        <span class="ws">공격 <b>${Math.round(W.atk * m)}</b> · 방어 <b>${Math.round(W.def * m)}</b> · 유지 ${won(W.up)}/월 · 보유 <b>${inv}</b>${inv ? ` (미배치 ${free})` : ''}${W.support ? ` · 지원 +${Math.round(W.support * 100)}%` : ''}</span>
        ${why && why !== '자금이 부족합니다' ? `<span class="why">${why}</span>` : ''}
      </div>`;
    }).join('');
    return `${this.branchTabs()}<p class="bdesc">${B.desc} · 보유 <b>${have}/${cap}</b>${B.unit} · 필요 기지: ${B.bases.map((t) => BUILDINGS[t].name).join(' 또는 ')}</p><div class="wlist">${rows}</div>`;
  }

  natForces(g, n) {
    const b = this.natBranch, B = N.BRANCHES[b];
    const ws = Object.keys(N.WEAPONS).filter((w) => N.WEAPONS[w].b === b);
    const pool = ws.filter((w) => N.unassigned(n, w) > 0).map((w) => `<span>${N.WEAPONS[w].icon} ${N.WEAPONS[w].name} ×${N.unassigned(n, w)}</span>`).join('') || '<span class="dim">미배치 무기 없음 — 무기 구매 탭에서 사세요</span>';
    const forms = n.forms.filter((f) => f.branch === b);
    const missionSel = (f) => `<select data-act="mission" data-f="${f.id}" aria-label="임무">${Object.entries(N.MISSIONS).map(([k, m]) => `<option value="${k}" ${f.mission === k ? 'selected' : ''}>${k === 'patrol' ? B.patrol : m.name}</option>`).join('')}</select>`;
    const parentSel = (f) => {
      if (f.tier >= 3) return '';
      const ps = forms.filter((p) => p.tier === f.tier + 1);
      if (!ps.length) return '';
      return `<select data-act="parent" data-f="${f.id}" aria-label="소속"><option value="">독립</option>${ps.map((p) => `<option value="${p.id}" ${f.parent === p.id ? 'selected' : ''}>→ ${p.name}</option>`).join('')}</select>`;
    };
    const card = (f) => {
      const size = f.tier === 1 ? N.formSize(f) : N.children(n, f).length, max = B.max[f.tier - 1];
      let inner = '';
      if (f.tier === 1) {
        const units = Object.entries(f.units).map(([w, k]) => `<span class="u">${N.WEAPONS[w].icon} ${N.WEAPONS[w].name} ×${k}<button type="button" data-act="rem" data-f="${f.id}" data-w="${w}" aria-label="빼기">−</button></span>`).join('');
        const adds = size < max ? ws.filter((w) => N.unassigned(n, w) > 0).map((w) => `<span class="u">＋ ${N.WEAPONS[w].icon} ${N.WEAPONS[w].name}<button type="button" data-act="add" data-f="${f.id}" data-w="${w}" aria-label="넣기">+</button></span>`).join('') : '';
        inner = `<div class="units">${units || '<span class="dim">비어 있음</span>'}${adds}</div>
          <div class="meta"><span>준비태세 <span class="meter2"><i style="width:${f.ready}%"></i></span> ${Math.round(f.ready)}%</span><span>숙련도 ${Math.round(f.xp)}</span>
          ${size < max && adds ? `<button type="button" class="nbtn" data-act="fill" data-f="${f.id}">정원 자동 채우기</button>` : ''}</div>`;
      } else {
        const kids = N.children(n, f);
        inner = `<div class="kids">${kids.map(card).join('') || `<p class="hint">하위 ${B.tiers[f.tier - 2]}의 ‘소속’에서 ${f.name}을(를) 고르면 편입돼요</p>`}</div>`;
      }
      return `<div class="form t${f.tier - 1}"><div class="fh"><b>${f.name}</b><span class="tag">${B.tiers[f.tier - 1]} ${size}/${max}</span><span class="tag">전력 ${num(N.formPower(n, f))}</span><span class="sp"></span>
        ${missionSel(f)}${parentSel(f)}<button type="button" class="nbtn warnb" data-act="disband" data-f="${f.id}">해체</button></div>${inner}</div>`;
    };
    const tops = forms.filter((f) => !f.parent || !forms.some((p) => p.id === f.parent)).sort((a, c) => c.tier - a.tier || a.id - c.id);
    return `${this.branchTabs()}<p class="bdesc">${B.desc}. ${B.tiers[0]} ${B.max[0]}${B.unit} → ${B.tiers[1]} ${B.max[1]}개 → ${B.tiers[2]} ${B.max[2]}개</p>
      <h4>미배치 무기</h4><div class="pool">${pool}</div>
      <div class="newform">${B.tiers.map((t, i) => `<button type="button" class="nbtn ${i ? '' : 'pri'}" data-act="form" data-t="${i + 1}">＋ ${t} 창설</button>`).join('')}</div>
      ${tops.map(card).join('') || '<p class="hint">아직 제대가 없어요. ‘창설’ 버튼으로 시작하세요.</p>'}`;
  }

  natPolicy(g, n, ns) {
    const hasAsm = g.world.buildings.some((x) => x.type === 'assembly');
    const blocks = Object.entries(N.POLICIES).map(([key, P]) => {
      const cur = n.policy[key];
      return `<div class="pol"><h4>${P.name}</h4><div class="seg">${Object.entries(P.opts).map(([k, o]) => `<button type="button" data-act="policy" data-key="${key}" data-val="${k}" class="${cur === k ? 'on' : ''}" ${hasAsm ? '' : 'disabled'}>${o.name}</button>`).join('')}</div>
        <p class="hint">${P.opts[cur].desc}</p></div>`;
    }).join('');
    return `${hasAsm ? '' : '<p class="why" style="color:#ffb74d">🏛️ 국회의사당을 지어야 정책을 바꿀 수 있어요</p>'}${blocks}
      <p class="hint">현재 정책으로 인한 행복도 변화: ${ns.happyPenalty ? `<b class="neg">−${ns.happyPenalty}</b>` : '없음'}</p>`;
  }

  // 국가 창이 열려 있을 때 주기적으로: 머리글 KPI와 버튼 활성 상태만 제자리에서 갱신
  refreshNation() {
    this.renderNatHead();
    if (this.natTab === 'overview') { this.natRefreshT = (this.natRefreshT || 0) + 1; if (this.natRefreshT % 8 === 0) this.renderNation(); return; }
    if (this.natTab !== 'arsenal') return;
    const g = this.game;
    document.querySelectorAll('#natBody button[data-act="buy"]').forEach((b) => { const why = N.canBuy(g, b.dataset.w, +b.dataset.k); b.disabled = !!why; b.title = why || ''; });
    document.querySelectorAll('#natBody button[data-act="up"]').forEach((b) => { const why = N.canUpgrade(g, b.dataset.w); b.disabled = !!why; b.title = why || ''; });
  }

  // ───────── 갱신 ─────────
  update(force = false) {
    const now = performance.now();
    if (!force && now - this.lastUpdate < 200) return;
    this.lastUpdate = now;
    const g = this.game, s = g.stats, st = g.state, u = g.util;
    $('money').textContent = won(st.money);
    $('money').classList.toggle('neg', st.money < 0);
    const net = s.incomeDay * 30 - s.upkeepMonth;
    $('moneyDelta').textContent = `${net >= 0 ? '+' : ''}${num(net)}/월`;
    $('moneyDelta').className = net >= 0 ? 'pos' : 'neg';
    $('pop').textContent = s.pop.toLocaleString();
    $('happy').textContent = `${Math.round(s.happiness)}%`; $('happy').className = s.pop > 100 && s.happiness < 35 ? 'neg' : '';
    $('happy').parentNode.title = `행복도 · 35%보다 낮으면 주민이 조금씩 떠나요${g.why.length ? ` · 낮추는 까닭: ${g.why.join(', ')}` : ''}`;
    const y = Math.floor(st.day / 360) + 1, m = Math.floor((st.day % 360) / 30) + 1, d = (st.day % 30) + 1;
    $('date').textContent = `${y}년 ${m}월 ${d}일`;
    $('cityName').textContent = st.cityName;
    const meter = (id, use, sup) => {
      const el = $(id);
      el.querySelector('b').textContent = `${Math.round(use)}/${sup}`;
      el.classList.toggle('warn', use > sup);
      el.querySelector('.fill').style.width = `${Math.min(100, sup ? (use / sup) * 100 : use ? 100 : 0)}%`;
    };
    meter('mPower', u.powerUse, u.powerSupply);
    meter('mWater', u.waterUse, u.waterSupply);
    $('mJobs').querySelector('b').textContent = `${Math.round(s.unemployed)}`;
    for (const z of ['r', 'c', 'i']) {
      const v = st.demand[z];
      const bar = $(`d_${z}`);
      bar.style.height = `${Math.min(50, Math.abs(v) / 2)}%`;
      bar.style.top = v >= 0 ? `${50 - Math.min(50, v / 2)}%` : '50%';
      bar.classList.toggle('neg', v < 0);
    }
    const mi = st.milestone, cur = MILESTONES[mi], next = MILESTONES[mi + 1];
    if (next) {
      const p = (s.pop - cur.pop) / (next.pop - cur.pop);
      $('msFill').style.width = `${Math.max(0, Math.min(100, p * 100))}%`;
      $('msNext').textContent = `다음: ${next.name} (${next.pop.toLocaleString()}명)`;
    } else { $('msFill').style.width = '100%'; $('msNext').textContent = '최고 단계 달성!'; }
    $('msName').textContent = `${cur.icon} ${mi + 1}단계 · ${cur.name}`;
    if (this.lastMilestone !== mi) { this.lastMilestone = mi; this.refreshLocks(); }
    if (!$('milestones').classList.contains('hidden')) this.renderMilestones();
    $('adviceText').textContent = g.advice();
    $('advice').classList.toggle('fire', g.fires().length > 0);
    this.renderProblems();
    this.renderCrisis();
    if (!$('budget').classList.contains('hidden')) this.renderBudget();
    if (!$('nation').classList.contains('hidden')) this.refreshNation();
    if (!$('settings').classList.contains('hidden')) {
      const fps = Math.round(this.app.fps || 0);
      $('gfxFps').textContent = fps;
      $('gfxFps').className = fps < 30 ? 'neg' : fps < 50 ? 'warn' : 'pos';
    }
    if (this.infoTile && !$('info').classList.contains('hidden')) this.showInfo(this.infoTile, true);
  }

  // 전체 마일스톤: 달성(✔)/현재/잠김, 보상, 그 단계에서 해금되는 시설
  renderMilestones() {
    const st = this.game.state, pop = this.game.stats.pop || 0;
    const unlocks = new Map();
    for (const { t } of ALL_TOOLS) {
      const u = t.unlock ?? (t.b ? BUILDINGS[t.b].unlock : 0);
      if (!unlocks.has(u)) unlocks.set(u, []);
      unlocks.get(u).push(t.b ? BUILDINGS[t.b].icon : t.icon);
    }
    this.html($('msList'), MILESTONES.map((m, k) => {
      const done = k <= st.milestone, cur = k === st.milestone + 1;
      const p = cur ? Math.min(1, (pop - MILESTONES[k - 1].pop) / (m.pop - MILESTONES[k - 1].pop)) : done ? 1 : 0;
      const un = unlocks.get(m.pop);
      return `<div class="ms ${done ? 'done' : cur ? 'cur' : ''}"><span class="mi">${done ? '✔' : m.icon}</span>` +
        `<div class="mt"><b>${k + 1}. ${m.name}</b><small>인구 ${num(m.pop)}명${m.reward ? ` · 보상 ${won(m.reward)}` : ''}</small>` +
        (un ? `<small class="un">해금 ${un.length}종 ${un.slice(0, 12).join('')}${un.length > 12 ? '…' : ''}</small>` : '') +
        (cur ? `<div class="pbar"><i style="width:${Math.round(p * 100)}%"></i></div>` : '') + '</div></div>';
    }).join(''));
  }

  renderProblems() {
    const el = $('problems'), list = (this.game.problems || []).filter((p) => p.active);
    el.classList.toggle('hidden', !list.length);
    if (!list.length) return;
    this.html(el, list.map((p) => {
      const ratio = p.need ? Math.min(1, p.have / p.need) : 1;
      const bad = p.sev > 0.15;
      return `<div class="pr ${bad ? 'bad' : 'ok'}" title="해결: ${p.fix}" data-name="${p.icon} ${p.name}" data-fix="${p.fix}"><span>${p.icon}</span><span>${p.name}</span><b>${bad ? '부족' : '양호'}</b><div class="pbar"><i style="width:${Math.round(ratio * 100)}%"></i></div></div>`;
    }).join(''));
  }

  renderBudget() {
    const g = this.game, s = g.stats, st = g.state;
    for (const z of ['r', 'c', 'i']) {
      $(`tax_${z}`).value = st.tax[z];
      $(`taxv_${z}`).textContent = `${st.tax[z]}%`;
    }
    const groups = {};
    for (const b of g.world.buildings) {
      const def = BUILDINGS[b.type];
      if (!def) continue;
      groups[def.name] = (groups[def.name] || 0) + def.upkeep;
    }
    $('tollRate').value = st.tollRate;
    $('tollRateV').textContent = `₩${st.tollRate}`;
    const tolls = g.G ? g.G.toll.reduce((a, b) => a + b, 0) : 0;
    $('tollHint').textContent = tolls
      ? `톨게이트 ${tolls}곳 · 하루 통과 ${num(Math.round(g.tollFlow || 0))}대 — 비쌀수록 수입은 늘지만 운전자가 무료 우회로를 찾습니다.`
      : '톨게이트가 없습니다. 교통 탭에서 고속도로 위에 🚧 톨게이트를 지으세요.';
    const roadUp = s.roadUp || 0;
    const rows = (arr) => arr.map(([k, v]) => `<tr><td>${k}</td><td>${won(v)}</td></tr>`).join('');
    this.html($('budgetIncome'), rows([
      ['주거세', s.incomeR * 30], ['상업세', s.incomeC * 30], ['산업세', s.incomeI * 30], ['기업 시설 매출', (s.incomeB || 0) * 30],
      ...(s.incomeT ? [['🚧 통행료', s.incomeT * 30]] : []),
    ]) + `<tr class="sum"><td>합계</td><td>${won(s.incomeDay * 30)}</td></tr>`);
    const exp = [['도로 유지', roadUp], ...(s.railUp ? [['🛤️ 철도 유지', s.railUp]] : []), ...Object.entries(groups).sort((a, b) => b[1] - a[1])];
    if (s.military) exp.splice(1, 0, ['🎖️ 군 유지비', s.military]);
    this.html($('budgetExpense'), rows(exp) + `<tr class="sum"><td>합계</td><td>${won(s.upkeepMonth)}</td></tr>`);
    const net = s.incomeDay * 30 - s.upkeepMonth;
    this.html($('budgetNet'), `월 수지: <b class="${net >= 0 ? 'pos' : 'neg'}">${net >= 0 ? '+' : ''}${won(net)}</b>`);
  }

  showInfo([x, y], refresh = false) {
    const w = this.game.world, g = this.game;
    x = Math.floor(x); y = Math.floor(y);
    if (!w.inb(x, y)) { $('info').classList.add('hidden'); return; }
    this.infoTile = [x, y];
    const i = w.idx(x, y), b = w.bld[i];
    const pct = (v) => `${Math.round(v)}`;
    const yes = (v) => (v ? '<span class="ok">✔</span>' : '<span class="no">✖</span>');
    let title = '', upg = null;
    const rows = [];
    if (b) {
      const def = BUILDINGS[b.type];
      if (def) {
        title = `${def.icon} ${def.name}${def.apt ? ` Lv.${b.level}` : ''}`;
        rows.push(['설명', def.desc], ['유지비', `${won(def.upkeep)}/월`]);
        if (def.apt) {
          rows.push(['주민', `${b.pop.toLocaleString()} / ${def.apt.pop[b.level].toLocaleString()}명 (입주 ${Math.round(b.occ * 100)}%)`]);
          if (b.pop > 0) rows.push(['행복도', `${pct(b.happy || 0)}%`]);
          if (b.door < 0) rows.push(['도로 연결', yes(false)]);
          else if (g.strict) rows.push(['도로 연결', yes(true)]);
          const u = g.aptUpgrade(b);
          rows.push(['다음 레벨', u.max ? '최고 레벨' : `Lv.${b.level + 1} · 주민 ${def.apt.pop[b.level + 1].toLocaleString()}명 · 지가 ${u.needLv}${u.needSvc ? ' + 교육·의료' : ''}`]);
          upg = u;
        }
        if (def.powerOut) rows.push(['전력 생산', `${def.powerOut} MW`]);
        if (def.waterOut) rows.push(['급수량', `${def.waterOut} 톤`]);
        if (def.power) rows.push(['전력', yes(b.powered)]);
        if (def.water) rows.push(['수도', yes(b.watered)]);
        if (g.strict && !def.apt && !g.works(b)) rows.push(['도로 연결', '<span class="no">✖ 밖으로 이어진 길에 안 닿아 멈춤 (일자리·매출·효과 없음)</span>']);
        else if (g.strict && (def.powerOut || def.waterOut || def.power || def.water) && !g.linked(b)) rows.push(['연결', '<span class="no">✖ 길이나 건물에 안 닿아 전기·물이 안 통함</span>']);
        if (def.jobs) rows.push(['일자리', b.jobs]);
        const seat = g.seats.get(b.id), line = g.lines.get(b.id);
        if (seat) rows.push(['맡은 주민', `${seat.need.toLocaleString()} / 정원 ${seat.cap.toLocaleString()}명${seat.need > seat.cap ? ` <span class="no">넘침 — 효과 ${Math.round(g.seatFactor(b) * 100)}%</span>` : ''}`]);
        if (line) rows.push(['통근 효과', line.have >= line.need ? '<span class="ok">100%</span>' : `<span class="no">${Math.round(g.seatFactor(b) * 100)}%</span> — 노선으로 갈 수 있는 일자리 ${line.have.toLocaleString()} / 통근 주민 ${line.need.toLocaleString()}`]);
        if (def.rail) rows.push(['철도 노선', g.strict && !g.works(b) ? '<span class="no">✖ 길에 안 닿은 역은 노선에 끼지 못해요</span>' : b.railOk ? '<span class="ok">✔ 운행 중</span>' : b.railComp >= 0 ? '<span class="no">역이 하나뿐 — 다른 역이나 맵 가장자리와 이으세요</span>' : '<span class="no">✖ 선로에 붙여 지으세요</span>']);
        if (def.airport) rows.push(['관광', `상업 수요 +${def.airport === 2 ? 14 : 6}`]);
        if (def.serve) {
          for (const k in def.serve) {
            const p = CITY_PROBLEMS.find((q) => q.id === k);
            if (p) rows.push([`${p.name} 처리`, `${def.serve[k].toLocaleString()}명${def.power && !b.powered ? ' <span class="no">(전력 필요)</span>' : ''}`]);
          }
        }
        const ld = loadOf(g, b);
        if (ld > 0.01) rows.push(['재난 대응', ld > 1 ? `<span class="no">🚨 포화 ${Math.round(ld * 100)}% — 효과 감소</span>` : `가동률 ${Math.round(ld * 100)}%`]);
        const bc = N.BASE_CAP[b.type];
        if (bc) rows.push(['무기 수용', Object.entries(bc).map(([k, v]) => `${N.BRANCHES[k].icon} ${v}${N.BRANCHES[k].unit}`).join(' · ')]);
        if (def.nuis) rows.push(['주변 지가', `<span class="no">하락 -${def.nuis}</span>`]);
        if (def.revenue) rows.push(['월 매출', !g.works(b) ? '<span class="no">길에 닿아야 해요</span>' : b.powered && b.watered ? won(def.revenue) : '<span class="no">전력·수도 필요</span>']);
      } else {
        const zs = ZONE_STATS[b.zone];
        title = `${['', '🏠', '🏪', '🏭'][b.zone]} ${zs.name} 건물 Lv.${b.level}${b.w * b.h > 1 ? ` · ${b.w * b.h}칸` : ''}`;
        if (b.abandoned) rows.push(['상태', '<span class="no">방치됨</span>']);
        if (b.zone === 1) rows.push(['주민', `${b.pop}명${b.occ < 0.97 && b.age > 40 && !b.abandoned ? ` (입주 ${Math.round(b.occ * 100)}%)` : ''}`], ['행복도', `${pct(b.happy || 0)}%`]);
        else rows.push(['일자리', `${b.jobs}개`]);
        rows.push(['전력', yes(b.powered)], ['수도', yes(b.watered)], ['도로 연결', yes(b.door >= 0)]);
        const at = w.lv[i], mark = (nm, v) => ` + ${nm} ${v > 0.1 ? '✔' : '✖'}`, need = b.level === 1 ? 35 : b.zone === 1 ? 55 : 50;
        const next = b.level > 2 ? '최고 레벨' : `지가 ${need} 이상 (지금 ${pct(at)})${b.level === 2 ? mark('교육', w.cov.edu[i]) + (b.zone === 1 ? mark('의료', w.cov.health[i]) : '') : ''}`;
        rows.push(['레벨업 조건', next]);
      }
      if (b.burning) rows.push(['상태', '<span class="no">🔥 화재 중</span>']);
      else if (b.site) rows.push(['상태', `🏗️ ${['', '터파기', '골조 올리는', '마감하는'][b.site]} 중 (운영에는 영향 없음)`]);
    } else if (w.road[i]) {
      const rt = ROAD_TYPES[w.road[i]];
      title = `${rt.toll ? '🚧' : '🛣️'} ${rt.name} · ${rt.lanes}${w.terrain[i] === TERRAIN.WATER ? ' (다리)' : ''}${w.rail[i] ? ' (철도 건널목)' : ''}`;
      rows.push(['교통량', `${Math.round(w.traffic[i])} / ${rt.cap}`], ['혼잡도', `${Math.round(g.congestion(i) * 100)}%`],
        ['화물 비율', `${w.traffic[i] > 0 ? Math.round((w.freight[i] / w.traffic[i]) * 100) : 0}%`], ['외부 연결', yes(w.connected[i])]);
      if (rt.toll) rows.push(['통행료 수입', `${won(w.traffic[i] * g.state.tollRate * TOLL.perUnit * 30)}/월`]);
      if (w.isFixed(i)) rows.push(['', '<span class="dim">외부 진입로 (철거 불가)</span>']);
    } else if (w.rail[i]) {
      title = `🛤️ 철도${w.terrain[i] === TERRAIN.WATER ? ' (철교)' : ''}`;
      const c = g.railComp ? g.railComp[i] : -1, L = g.railLines;
      const st = L && c >= 0 ? L.stations[c] : 0, ext = L && c >= 0 ? L.edge[c] : false;
      rows.push(['노선의 기차역', `${st}곳`], ['외부 노선', yes(ext)], ['운행', yes(st >= 2 || (ext && st >= 1))]);
    } else if (w.ruinAt[i]) {
      const r = w.ruinAt[i], d = BUILDINGS[r.type], left = REBUILD - r.age;
      title = `🏚️ ${r.burnt ? '불타 무너진' : '무너진'} ${d ? d.name : `${ZONE_STATS[r.zone].name} 건물`}`;
      rows.push(['치우기', `칸마다 ${won(RUIN_COST)} · 위에 바로 지어도 치워져요`]);
      if (w.zone[i]) rows.push(['다시 짓기', left > 0 ? `${left}일쯤 뒤부터 새 건물이 들어서요` : '조건이 맞으면 새 건물이 들어서요']);
    } else {
      title = w.zone[i] ? `${['', '🏠 주거', '🏪 상업', '🏭 산업'][w.zone[i]]} 구역 (빈 땅)` : `🌱 ${TERRAIN_NAME[w.terrain[i]]}${w.tree[i] ? ' (숲)' : ''}`;
      if (w.zone[i]) {
        rows.push(['도로 접근', yes(w.access[i])]);
        if (g.strict) {
          const front = g._ad && g._ad[i] === 1, dem = g.state.demand[' rci'[w.zone[i]]];
          rows.push(['새 건물', !w.access[i] ? '<span class="no">밖으로 이어진 길이 가까이 있어야 해요</span>'
            : !front ? '<span class="dim">길에 안 닿은 뒷땅 — 혼자는 못 짓고, 앞 건물이 자라면 넓혀 써요</span>'
              : dem <= 0 ? '<span class="no">지금은 이 구역을 찾는 수요가 없어요</span>' : '<span class="ok">곧 들어설 수 있어요</span>']);
        }
      }
    }
    if (w.terrain[i] !== TERRAIN.WATER) {
      rows.push(['지가', `${pct(w.lv[i])}`], ['오염', `${pct(w.pol[i])}`]);
      const c = w.cov;
      const cov = [['치안', c.police[i]], ['소방', c.fire[i]], ['의료', c.health[i]], ['교육', c.edu[i]]]
        .map(([nm, v]) => `<span class="${v > 0 ? 'ok' : 'dim'}">${nm}</span>`).join(' ');
      rows.push(['서비스', cov]);
    }
    this.html($('infoTitle'), title);
    this.html($('infoBody'), rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join(''));
    const up = $('infoUpgrade');
    up.classList.toggle('hidden', !upg || !!upg.max);
    if (upg && !upg.max) {
      up.textContent = `🔼 Lv.${b.level + 1} 증축 · ${won(upg.cost)}`;
      up.disabled = !upg.ok;
      up.title = upg.ok ? '' : upg.msg;
      if (!upg.ok) up.textContent += ` (${upg.msg})`;
      up.onclick = () => {
        if (!g.upgradeApt(b)) return this.toast(`⚠️ ${g.aptUpgrade(b).msg || '증축할 수 없습니다'}`, 'bad');
        this.app.sfx('build');
        this.toast(`🔼 ${BUILDINGS[b.type].name} Lv.${b.level} 증축 완료`, 'good');
        this.update(true);
        this.showInfo([x, y], true);
      };
    }
    const ms = $('infoLaunch'), isBase = !!b && b.type === 'missilebase';
    ms.classList.toggle('hidden', !isBase);
    if (isBase) {
      const why = b.burning ? '화재 중' : !b.powered ? '전력 필요' : this.app.renderer.strikes.flying(b.id) ? '비행 중' : '';
      this.html(ms, `<b>발사할 미사일${why ? ` <small>(${why})</small>` : ''}</b>` + Object.entries(MISSILES).map(([k, T]) =>
        `<button type="button" data-ms="${k}" class="${T.nuke ? 'nuke' : ''}" ${why || g.state.money < T.cost ? 'disabled' : ''}><span>${T.icon} ${T.name}</span><small>${T.range} · ${won(T.cost)}</small></button>`).join(''));
      ms.onclick = (e) => {
        const q = e.target.closest('[data-ms]');
        if (!q || q.disabled) return;
        const T = MISSILES[q.dataset.ms];
        this.closePanels(); this.selectGroup(null);
        this.selectTool({ id: 'missile', kind: 'missile', name: `${T.name} 조준`, icon: T.icon, unlock: 0, base: b, type: T });
        this.toast('🎯 목표를 눌러 발사하세요 (Esc 취소)', 'info');
      };
    }
    const del = $('infoBulldoze');
    del.classList.toggle('hidden', !(b || (w.road[i] && !w.isFixed(i)) || w.rail[i] || w.ruinAt[i]));
    del.onclick = () => {
      const r = !b && w.ruinAt[i], tiles = [[x, y]];
      if (r) { tiles.length = 0; for (let v = r.y; v < r.y + r.h; v++) for (let u = r.x; u < r.x + r.w; u++) tiles.push([u, v]); } // 잔해는 한 번에 다 치운다
      const { cost } = w.bulldozeCost(tiles);
      if (cost > g.state.money) return this.toast('💸 자금이 부족합니다', 'bad');
      w.bulldoze(tiles); g.state.money -= cost; g.recomputeAll(); this.app.sfx('bulldoze');
      $('info').classList.add('hidden');
    };
    if (!refresh) { this.closePanels(); }
    $('info').classList.remove('hidden');
  }

  // at 이 있으면 누를 수 있는 알림: 누르면 그 위치로 이동한다 (누를 시간이 있게 더 오래 띄운다)
  // 같은 일(group.id)이나 같은 글이 잇달아 오면 새 줄을 쌓지 않고 떠 있는 알림의 수만 늘린다.
  // 끊이지 않는 일이면 12초까지만 띄우고, 그 뒤 25초 동안은 모아만 뒀다가 한 번에 알린다
  toast(text, kind = 'info', at = null, group = null) {
    const box = $('toasts'), now = performance.now(), key = (group && group.id) || text, live = (this.toasts ||= new Map()), n = group ? group.n : 1;
    let o = live.get(key);
    if (o && !o.el.isConnected && now - o.end >= (group ? 25000 : 0)) { live.delete(key); o = o.held && group ? { held: o.held } : null; }
    if (o && o.el && !o.el.isConnected) { o.held = (o.held || 0) + n; return; } // 방금까지 떠 있던 일: 모아 둔다
    const line = (e) => { const t = group ? group.text(e.n) : e.n > 1 ? `${text} ×${e.n}` : text; e.el.textContent = e.at ? `${t} · 눌러서 이동 ›` : t; };
    const life = at ? 8000 : kind === 'milestone' ? 5800 : 4000;
    const arm = (e) => { clearTimeout(e.t1); clearTimeout(e.t2); const left = Math.max(1200, Math.min(life, e.born + (group ? 12000 : 20000) - now));
      e.t1 = setTimeout(() => e.el.classList.add('out'), left - 600); e.t2 = setTimeout(() => { e.end = performance.now(); e.el.remove(); }, left); };
    if (o && o.el) { o.n += n; o.at = at || o.at; line(o); if (!o.el.classList.contains('out')) arm(o); return; }
    const el = document.createElement(at ? 'button' : 'div'), e = { el, n: n + ((o && o.held) || 0), at, born: now, end: 0 };
    el.className = `toast ${kind}${at ? ' go' : ''}`;
    if (at) { el.type = 'button'; el.onclick = () => { this.app.jumpTo(e.at); e.end = performance.now(); el.remove(); }; }
    line(e); live.set(key, e); box.appendChild(el); arm(e);
    if (live.size > 60) for (const [k, v] of live) if (!v.el.isConnected && now - v.end > 25000) live.delete(k);
    // 넘치면 누를 수 없는 알림부터 지운다. 3D 로 구경할 때는 두 줄까지만
    const max = document.body.classList.contains('v3d') ? 2 : this.mobile ? 3 : 5;
    while (box.children.length > max) { const x = box.querySelector('.toast:not(.go)') || box.firstChild; for (const v of live.values()) if (v.el === x) v.end = now; x.remove(); }
    if (kind === 'milestone') this.app.sfx('milestone');
  }

  setTip(text, pos, bad = false) {
    const tip = $('tip');
    if (!text || this.mobile) { tip.classList.add('hidden'); return; }
    tip.textContent = text;
    tip.classList.toggle('bad', !!bad);
    tip.classList.remove('hidden');
    tip.style.transform = `translate(${pos[0] + 18}px, ${pos[1] + 18}px)`;
  }
}

export { SPEEDS };
