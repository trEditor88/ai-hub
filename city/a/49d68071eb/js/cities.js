// 이 브라우저에 저장된 도시 목록 — 도시마다 따로 저장한다
// 목록(IDX)에는 이름·인구 같은 메타데이터만 두고, 도시 데이터는 도시마다 별도 키(PFX + key)에 둔다.
// 그래서 목록을 그릴 때 큰 저장 데이터를 파싱할 필요가 없다.
import { NAME } from './brand.js';
// 저장 열쇠 이름은 게임 이름이 바뀌어도 그대로 둔다 (바꾸면 저장한 도시가 사라진다)
const IDX = 'gridopolis-cities-v1';
const PFX = 'gridopolis-city-';

// 항목: { key, city, pop, day, map, updated(ms), opened(ms), cloudId, owner, cloudAt(서버 초), syncedAt(ms) }
let cache = null;

function load() {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(IDX) || '[]'); } catch { cache = []; }
  if (!Array.isArray(cache)) cache = [];
  return cache;
}
function persist() {
  try { localStorage.setItem(IDX, JSON.stringify(cache)); return true; } catch { return false; }
}

export function reload() { cache = null; }
// 목록은 창(탭)마다 따로 외우고 있으므로, 고치기 직전에 꼭 다시 읽는다 → 다른 창이 새로 넣은 도시를 지우지 않는다
function fresh() { cache = null; return load(); }
export const latest = (key) => fresh().find((e) => e.key === key) || null;
export const has = (key) => localStorage.getItem(PFX + key) !== null;
export const newKey = () => Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 8);
export const list = () => [...load()].sort((a, b) => b.updated - a.updated);
export const get = (key) => load().find((e) => e.key === key) || null;
export const findCloud = (id, owner) => load().find((e) => e.cloudId === id && (!owner || e.owner === owner)) || null;
// 클라우드 업로드가 끝난 뒤에 생긴 로컬 변경이 있는지
export const dirty = (e) => !!e && e.updated > (e.syncedAt || 0);

export function read(key) {
  const raw = localStorage.getItem(PFX + key);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export function patch(key, fields) {
  const e = latest(key);
  if (!e) return null;
  Object.assign(e, fields);
  persist();
  return e;
}

export function remove(key) {
  localStorage.removeItem(PFX + key);
  cache = fresh().filter((e) => e.key !== key);
  persist();
}

// 저장 공간이 모자라면, 클라우드에 최신본이 있는 다른 도시의 로컬 사본부터 지운다 (가장 오래 안 연 도시부터).
// 목록 항목은 남겨 두므로 그 도시는 다음에 열 때 클라우드에서 다시 받는다.
function evictOne(keep) {
  const c = fresh().filter((e) => e.key !== keep && e.cloudId && !dirty(e) && localStorage.getItem(PFX + e.key) !== null)
    .sort((a, b) => (a.opened || 0) - (b.opened || 0))[0];
  if (!c) return false;
  localStorage.removeItem(PFX + c.key);
  c.evicted = true;
  persist();
  return true;
}

// 도시 데이터 저장 + 목록 갱신. 저장 공간 부족으로 끝내 실패하면 false
export function write(key, data, meta) {
  const text = JSON.stringify(data);
  for (;;) {
    try { localStorage.setItem(PFX + key, text); break; } catch (err) {
      if (!evictOne(key)) { console.warn('local save failed', err); return false; }
    }
  }
  let e = latest(key);
  if (!e) { e = { key, cloudId: null, owner: null, cloudAt: 0, syncedAt: 0 }; load().push(e); }
  Object.assign(e, meta, { updated: Math.max(Date.now(), (e.updated || 0) + 1), evicted: false }); // 저장할 때마다 반드시 달라진다 (main.js 가 다른 창의 저장을 알아보는 표시)
  if (persist()) return true;
  cache = null; // 목록을 못 썼다. 이미 목록에 있던 도시는 데이터가 새것이니 괜찮지만, 새 도시는 열 길이 없으므로 실패로 알린다
  if (latest(key)) return true;
  localStorage.removeItem(PFX + key);
  return false;
}

// 저장 데이터의 건물 인구 합 (예전 저장본은 인구를 따로 기록하지 않았다)
function popOf(d) {
  const w = d.world;
  if (w.bk) { const k = w.bk.indexOf('pop'); return k < 0 ? 0 : w.bv.reduce((s, r) => s + (r[k] || 0), 0); }
  return (w.buildings || []).reduce((s, b) => s + (b.pop || 0), 0);
}

// 도시 데이터는 있는데 목록에서 빠진 도시를 되살린다 (예전에는 창을 둘 열면 목록에서 사라지는 일이 있었다).
// 일부러 지운 도시는 데이터도 함께 지워지므로 돌아오지 않는다. 되살린 수를 돌려준다
export function recover() {
  const known = new Set(fresh().map((e) => e.key)), found = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(PFX) && !known.has(k.slice(PFX.length))) found.push(k.slice(PFX.length)); }
  let n = 0;
  for (const key of found) {
    const d = read(key);
    if (!d || !d.world || !d.state) continue;
    try { load().push({ key, cloudId: null, owner: null, cloudAt: 0, syncedAt: 0, city: d.state.cityName || NAME, pop: popOf(d), day: d.state.day || 0, map: d.world.w || 72, opened: 0, updated: d.at || Date.now(), evicted: false }); n++; } catch { /* 읽을 수 없는 데이터는 그대로 둔다 */ }
  }
  if (n) persist();
  return n;
}

// 예전 단일 슬롯 저장본(SAVE_KEY)을 목록의 첫 도시로 옮긴다.
// 공간이 모자라 옮기지 못하면 옛 키를 먼저 비우고 다시 시도하고, 그래도 실패하면 원래대로 되돌린다
export function migrateLegacy(oldKey) {
  const raw = localStorage.getItem(oldKey);
  if (!raw) return;
  let d;
  try { d = JSON.parse(raw); } catch { return; }
  if (!d || !d.world || !d.state) return;
  const key = newKey();
  const meta = { city: d.state.cityName || NAME, pop: popOf(d), day: d.state.day || 0, map: d.world.w || 72, opened: 0 };
  if (write(key, d, meta)) { localStorage.removeItem(oldKey); return; }
  localStorage.removeItem(oldKey);
  if (!write(key, d, meta)) { try { localStorage.setItem(oldKey, raw); } catch { /* 되돌리기 실패 */ } }
}
