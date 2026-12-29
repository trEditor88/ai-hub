// 날씨(울트라 전용, 화면 연출만 — 시뮬레이션 수치에는 영향을 주지 않는다)
// 상태 하나를 고르면 구름·비·눈·안개 값이 서서히 따라가고, 노면 젖음은 비보다 늦게 마른다. 눈은 내리는 동안 쌓이고 그치면 천천히 녹는다
export const WEATHER = {
  clear: { name: '맑음', cloud: 0.22, rain: 0, fog: 0, w: 46 },
  cloudy: { name: '흐림', cloud: 0.85, rain: 0, fog: 0.05, w: 24 },
  rain: { name: '약한 비', cloud: 0.9, rain: 0.4, fog: 0.12, w: 14 },
  storm: { name: '강한 비', cloud: 1, rain: 1, fog: 0.25, w: 7 },
  snow: { name: '약한 눈', cloud: 0.88, rain: 0, snow: 0.45, fog: 0.10, w: 10 },
  blizzard: { name: '강한 눈', cloud: 1, rain: 0, snow: 1, fog: 0.28, w: 5 },
  fog: { name: '안개', cloud: 0.6, rain: 0, fog: 1, w: 9 },
};
const KEYS = Object.keys(WEATHER);
const toward = (a, b, step) => (a < b ? Math.min(b, a + step) : Math.max(b, a - step));

export class Weather {
  constructor() {
    this.mode = 'auto';       // 'auto' 또는 고정할 상태
    this.cur = 'clear';
    this.left = 150;          // 자동일 때 다음 변화까지 남은 시간(초)
    Object.assign(this, { cloud: 0.22, rain: 0, snow: 0, fog: 0, wet: 0, cover: 0 }); // cover: 쌓인 눈 0..1
  }
  set(mode, instant = false) {
    this.mode = mode === 'auto' || WEATHER[mode] ? mode : 'auto';
    if (this.mode !== 'auto') this.cur = this.mode;
    if (instant) { const t = WEATHER[this.cur]; this.cloud = t.cloud; this.rain = t.rain; this.fog = t.fog; this.wet = t.rain > 0 ? 1 : 0; this.snow = t.snow || 0; this.cover = Math.min(1, this.snow * 1.8); }
  }
  pick() {
    // 비와 눈은 흐린 하늘에서만 온다 (맑음 → 곧바로 폭우 방지)
    const ok = KEYS.filter((k) => k !== this.cur && !((WEATHER[k].rain || WEATHER[k].snow) && this.cur === 'clear'));
    let r = Math.random() * ok.reduce((s, k) => s + WEATHER[k].w, 0);
    for (const k of ok) { r -= WEATHER[k].w; if (r <= 0) return k; }
    return 'clear';
  }
  update(dt) {
    if (this.mode === 'auto') {
      this.left -= dt;
      if (this.left <= 0) { this.cur = this.pick(); this.left = 80 + Math.random() * 130; }
    }
    const t = WEATHER[this.cur];
    this.cloud = toward(this.cloud, t.cloud, dt / 14);
    this.rain = toward(this.rain, this.cloud > 0.7 ? t.rain : 0, dt / 12);
    this.fog = toward(this.fog, t.fog, dt / 16);
    this.snow = toward(this.snow, this.cloud > 0.7 ? t.snow || 0 : 0, dt / 10);
    // 쌓인 눈: 약한 눈은 0.8 까지만 덮인다. 그치면 녹고, 비가 오면 빨리 녹는다
    if (this.snow > 0.05) this.cover = Math.max(this.cover, toward(this.cover, Math.min(1, this.snow * 1.8), dt * (0.4 + this.snow * 0.6) / 30));
    else this.cover = toward(this.cover, 0, dt * (1 + this.rain * 3) / 100);
    const wet = this.rain > 0.05 ? 1 : this.snow <= 0.05 && this.cover > 0.05 ? 0.4 : 0; // 눈 녹은 물
    this.wet = toward(this.wet, wet, wet > this.wet ? dt / 10 : dt / 45);
  }
}
