// 그리도폴리스 — 게임 상수 정의
// 맵 크기: 새 도시는 160×160(이전 72×72의 약 5배 면적). 저장본은 자기 크기로 불러온다.
// let + setMapSize 로 바꾸면 ES 모듈 live binding 덕에 W/H 를 import 한 모든 모듈이 새 값을 본다.
export const MAP_DEFAULT = 160;
export const MAP_LEGACY = 72;
export let W = MAP_DEFAULT;
export let H = MAP_DEFAULT;
export function setMapSize(w, h = w) { W = w | 0; H = h | 0; }
export const TW = 64; // 타일 너비(px)
export const TH = 32; // 타일 높이(px)

export const TERRAIN = { GRASS: 0, WATER: 1, SAND: 2 };
// 도로 id 는 저장 호환을 위해 기존 값(1~3)을 유지하고 새 종류를 뒤에 붙인다. 등급 비교는 rank 로 한다
export const ROAD = { NONE: 0, STREET: 1, AVENUE: 2, HIGHWAY: 3, ALLEY: 4, ARTERIAL: 5, TOLL: 6 };
export const ZONE = { NONE: 0, R: 1, C: 2, I: 3 };
export const ZONE_REACH = 3; // 도로에서 구역 지정 가능한 거리
// ───────── 새 규칙 (2026-12-29) ─────────
// 새로 시작한 도시에만 켜진다(state.rules = 2). 그 전에 저장한 도시에는 이 값이 없어 옛 규칙 그대로 돈다
export const RULES = 2, LOT_REACH = 2; // LOT_REACH: 구역은 길에 닿은 칸과 그 바로 뒤 한 칸까지
// 시설 하나가 돌볼 수 있는 주민 수. 범위 안 주민이 이보다 많으면 그만큼 효과가 준다
export const SEATS = {
  kinder: 500, elem: 1000, middle: 1200, school: 1500, library: 800, academy: 500, science: 1800, univ: 6000, kaist: 12000,
  hcenter: 800, clinic: 1500, nursing: 2500, hospital: 5000, sshosp: 15000,
  pcenter: 900, police: 2000, hqpolice: 6000, jail: 2000, prison: 6000, court: 2500, supreme: 4000, nis: 6000, army: 4000, armybase: 5000,
  fire119: 900, fire: 2000, hqfire: 6000,
};
export const SEAT_KINDS = { edu: ['🏫', '학교'], health: ['🏥', '병원'], police: ['🚓', '경찰'], fire: ['🚒', '소방서'] };

// cap: 하루 교통량 용량 · speed: 상대 주행 속도(경로 선택 비용 = 1/speed) · hw: 고속도로 계열(맵 가장자리면 외부 연결)
export const ROAD_TYPES = {
  4: { name: '골목길', lanes: '1차선', cost: 6, upkeep: 0.2, cap: 40, speed: 0.6, rank: 1 },
  1: { name: '도로', lanes: '2차선', cost: 12, upkeep: 0.4, cap: 90, speed: 1, rank: 2 },
  2: { name: '대로', lanes: '4차선', cost: 30, upkeep: 0.9, cap: 220, speed: 1.3, rank: 3 },
  5: { name: '간선도로', lanes: '6차선', cost: 55, upkeep: 1.5, cap: 360, speed: 1.65, rank: 4 },
  3: { name: '고속도로', lanes: '8차선', cost: 90, upkeep: 2.4, cap: 600, speed: 2.4, rank: 5, hw: true },
  6: { name: '톨게이트', lanes: '요금소', cost: 4000, upkeep: 30, cap: 520, speed: 1.1, rank: 5, hw: true, toll: true },
};
export const isHW = (t) => t === 3 || t === 6;
// 통행료: 차량 1대(교통량 1)당 ₩, 경로 비용에 더해져 요금이 비싸면 운전자가 우회한다
export const TOLL = { min: 0, max: 10, def: 3, perUnit: 0.02, timePerWon: 0.8 };
// 철도
export const RAIL = { cost: 40, upkeep: 0.6 };
export const BRIDGE_MULT = 4;

// 구역 건물 레벨별 수치 (index = level)
export const ZONE_STATS = {
  1: { name: '주거', pop: [0, 6, 18, 48], jobs: [0, 0, 0, 0], power: [0, 2, 4, 8], water: [0, 2, 4, 9] },
  2: { name: '상업', pop: [0, 0, 0, 0], jobs: [0, 5, 14, 32], power: [0, 3, 6, 12], water: [0, 1, 3, 6] },
  3: { name: '산업', pop: [0, 0, 0, 0], jobs: [0, 9, 20, 36], power: [0, 5, 9, 15], water: [0, 3, 6, 10] },
};
export const ZONE_COLORS = {
  1: '#4fc36a',
  2: '#3d9bff',
  3: '#f2b632',
};

// 아파트 레벨업(증축): Lv.n → n+1 비용 = 건설비 × upMul[n], 조건 = 건물 지가 lv[n] 이상, Lv.svc 부터 교육·의료 필요
export const APT = { max: 5, upMul: [0, 0.5, 0.8, 1.2, 1.8], lv: [0, 30, 45, 58, 70], svc: 3 };

// 배치형 건물
export const BUILDINGS = {
  coal:   { name: '석탄 발전소', icon: '🏭', w: 2, h: 2, cost: 4000, upkeep: 110, powerOut: 900, jobs: 20, pol: 55, polR: 9, unlock: 0, desc: '대용량 전력 · 심한 오염' },
  wind:   { name: '풍력 발전기', icon: '🌀', w: 1, h: 1, cost: 900, upkeep: 20, powerOut: 60, jobs: 1, unlock: 0, desc: '청정 에너지 · 소용량' },
  pump:   { name: '급수 펌프', icon: '🚰', w: 1, h: 1, cost: 1200, upkeep: 30, waterOut: 800, jobs: 4, power: 4, nearWater: true, unlock: 0, desc: '물가에 설치 · 전력 필요' },
  tower:  { name: '급수탑', icon: '💧', w: 1, h: 1, cost: 700, upkeep: 15, waterOut: 120, jobs: 1, unlock: 0, desc: '어디든 설치 · 소용량' },
  police: { name: '경찰서', icon: '🚓', w: 1, h: 1, cost: 1500, upkeep: 50, cover: 'police', radius: 11, jobs: 12, power: 4, water: 3, unlock: 100, desc: '치안 · 지가 상승' },
  fire:   { name: '소방서', icon: '🚒', w: 1, h: 1, cost: 1500, upkeep: 50, cover: 'fire', radius: 11, jobs: 12, power: 4, water: 3, unlock: 100, desc: '화재 예방 · 진압' },
  clinic: { name: '병원', icon: '🏥', w: 1, h: 1, cost: 2200, upkeep: 65, cover: 'health', radius: 10, jobs: 16, power: 5, water: 4, unlock: 400, desc: '건강 · 고층 주거 조건' },
  school: { name: '고등학교', icon: '🏫', w: 1, h: 1, cost: 2600, upkeep: 70, cover: 'edu', radius: 12, jobs: 16, power: 5, water: 4, unlock: 400, desc: '교육 · Lv3 건물 조건' },
  // ── 발전소 추가 ──
  solar:   { name: '태양광 발전소', icon: '☀️', w: 2, h: 2, cost: 3000, upkeep: 40, powerOut: 240, jobs: 6, unlock: 400, desc: '청정 에너지 · 중간 용량' },
  gas:     { name: '가스 복합발전소', icon: '🔥', w: 2, h: 2, cost: 5500, upkeep: 120, powerOut: 650, jobs: 25, pol: 22, polR: 7, unlock: 1000, desc: '중대형 전력 · 약한 오염' },
  nuclear: { name: '원자력 발전소', icon: '☢️', w: 3, h: 3, cost: 24000, upkeep: 520, powerOut: 3000, jobs: 80, nearWater: true, unlock: 6000, desc: '초대용량 · 냉각수 때문에 물가 필수' },
  // ── 기업 시설 (수익 = 월 매출, 전력·수도가 공급될 때만 발생) ──
  factory: { name: '공장', icon: '🏭', w: 2, h: 2, cost: 6000, upkeep: 150, revenue: 900, jobs: 60, power: 20, water: 8, pol: 30, polR: 7, unlock: 400, desc: '일자리 60 · 월 매출 ₩900 · 오염' },
  mall:    { name: '쇼핑몰', icon: '🛍️', w: 2, h: 2, cost: 7000, upkeep: 160, revenue: 1100, jobs: 70, power: 25, water: 10, unlock: 1000, desc: '일자리 70 · 월 매출 ₩1,100' },
  phone:   { name: '삼성 스마트폰 공장', icon: '📱', w: 3, h: 2, cost: 22000, upkeep: 400, revenue: 4200, jobs: 160, power: 45, water: 15, pol: 12, polR: 6, unlock: 2500, desc: '일자리 160 · 월 매출 ₩4,200' },
  semi:    { name: '삼성 반도체 공장', icon: '💾', w: 3, h: 3, cost: 40000, upkeep: 800, revenue: 8500, jobs: 260, power: 100, water: 70, pol: 16, polR: 8, unlock: 6000, desc: '일자리 260 · 월 매출 ₩8,500 · 전력·물 대량 소비' },
  hq:      { name: '삼성전자 본사 타워', icon: '🏢', w: 2, h: 2, cost: 60000, upkeep: 1000, revenue: 11000, jobs: 180, power: 60, water: 25, unlock: 12000, desc: '일자리 180 · 월 매출 ₩11,000' },
  univ:    { name: '대학교', icon: '🎓', w: 3, h: 3, cost: 14000, upkeep: 300, cover: 'edu', radius: 18, jobs: 60, power: 20, water: 12, unlock: 2500, desc: '넓은 범위 교육 · Lv3 건물 조건' },
  // ───────── 2차 추가 (art = 스프라이트 생성 설정) ─────────
  // 전력
  windfarm: { name: '풍력 단지', icon: '🌬️', w: 2, h: 2, cost: 4800, upkeep: 70, powerOut: 480, jobs: 8, unlock: 1000, desc: '터빈 3기 · 청정 에너지', art: { k: 'windfarm' } },
  hydro:    { name: '수력 발전소', icon: '🌊', w: 2, h: 2, cost: 9000, upkeep: 150, powerOut: 1100, jobs: 18, nearWater: true, unlock: 2500, desc: '물가에 설치 · 청정 대용량', art: { k: 'hydro' } },
  biomass:  { name: '바이오매스 발전소', icon: '🌿', w: 2, h: 2, cost: 4500, upkeep: 100, powerOut: 380, jobs: 20, pol: 8, polR: 5, unlock: 1000, desc: '친환경 · 약한 오염', art: { k: 'plant', tanks: 2, stacks: 1, hue: 100, sat: 30, li: 62 } },
  fusion:   { name: '핵융합 발전소', icon: '⚛️', w: 3, h: 3, cost: 90000, upkeep: 1500, powerOut: 9000, jobs: 120, unlock: 12000, desc: '초거대 청정 전력', art: { k: 'fusion' } },
  // 수도
  watertank: { name: '물탱크', icon: '🛢️', w: 1, h: 1, cost: 1800, upkeep: 30, waterOut: 350, jobs: 2, unlock: 400, desc: '어디든 설치 · 중소용량', art: { k: 'watertank' } },
  wplant:    { name: '정수장', icon: '🚿', w: 2, h: 2, cost: 3500, upkeep: 60, waterOut: 1800, power: 15, jobs: 14, unlock: 1000, desc: '대용량 급수 · 전력 필요', art: { k: 'plant', tanks: 3, stacks: 0, hue: 205, sat: 45, li: 62 } },
  desal:     { name: '담수화 시설', icon: '🧪', w: 2, h: 2, cost: 9000, upkeep: 160, waterOut: 4000, power: 50, jobs: 20, nearWater: true, unlock: 2500, desc: '바닷가 · 초대용량 급수', art: { k: 'plant', tanks: 2, stacks: 0, hue: 190, sat: 50, li: 55 } },
  // 공공
  library:  { name: '도서관', icon: '📚', w: 1, h: 1, cost: 1800, upkeep: 40, cover: 'edu', radius: 8, jobs: 8, power: 3, water: 2, unlock: 400, desc: '교육 · 소범위', art: { k: 'block', hue: 30, sat: 35, li: 66, h: 20, rows: 2, top: 'gable' } },
  hqpolice: { name: '경찰 본부', icon: '🚔', w: 2, h: 2, cost: 5000, upkeep: 150, cover: 'police', radius: 18, jobs: 40, power: 10, water: 6, unlock: 2500, desc: '넓은 범위 치안', art: { k: 'block', hue: 222, sat: 50, li: 48, h: 34, rows: 3, top: 'unit', light: 1 } },
  hqfire:   { name: '소방 본부', icon: '🧯', w: 2, h: 2, cost: 5000, upkeep: 150, cover: 'fire', radius: 18, jobs: 40, power: 10, water: 6, unlock: 2500, desc: '넓은 범위 화재 대응', art: { k: 'block', hue: 4, sat: 62, li: 46, h: 30, rows: 3, top: 'tower', light: 1 } },
  hospital: { name: '종합병원', icon: '🏨', w: 2, h: 2, cost: 8000, upkeep: 220, cover: 'health', radius: 16, jobs: 60, power: 15, water: 14, unlock: 2500, desc: '넓은 범위 의료', art: { k: 'block', hue: 0, sat: 0, li: 92, h: 44, rows: 4, cross: true } },
  cityhall: { name: '시청', icon: '🏛️', w: 2, h: 2, cost: 9000, upkeep: 120, cover: 'park', radius: 11, jobs: 50, power: 10, water: 6, unlock: 2500, desc: '넓은 범위 지가 상승', art: { k: 'block', hue: 40, sat: 20, li: 86, h: 28, rows: 2, top: 'dome' } },
  // 공원·관광
  golf:      { name: '골프장', icon: '⛳', w: 3, h: 3, cost: 9000, upkeep: 120, cover: 'park', radius: 8, revenue: 900, jobs: 20, power: 4, water: 12, unlock: 1000, desc: '지가 상승 · 월 매출 ₩900', art: { k: 'golf' } },
  zoo:       { name: '동물원', icon: '🦁', w: 3, h: 3, cost: 15000, upkeep: 220, cover: 'park', radius: 9, revenue: 1800, jobs: 50, power: 15, water: 25, unlock: 2500, desc: '지가 상승 · 월 매출 ₩1,800', art: { k: 'zoo' } },
  themepark: { name: '놀이공원', icon: '🎢', w: 3, h: 3, cost: 26000, upkeep: 380, cover: 'park', radius: 10, revenue: 3800, jobs: 120, power: 50, water: 30, unlock: 2500, desc: '지가 상승 · 월 매출 ₩3,800', art: { k: 'themepark' } },
  stadium:   { name: '월드컵 경기장', icon: '⚽', w: 3, h: 3, cost: 30000, upkeep: 400, cover: 'park', radius: 12, revenue: 3000, jobs: 80, power: 40, water: 20, unlock: 6000, desc: '지가 상승 · 월 매출 ₩3,000', art: { k: 'stadium' } },
  // 기업
  office:  { name: '오피스 타워', icon: '🏙️', w: 2, h: 2, cost: 12000, upkeep: 250, revenue: 2600, jobs: 140, power: 40, water: 20, unlock: 2500, desc: '일자리 140 · 월 매출 ₩2,600', art: { k: 'block', hue: 200, sat: 30, li: 58, h: 96, rows: 11, wz: 6 } },
  hotel:   { name: '호텔', icon: '🛎️', w: 2, h: 2, cost: 10000, upkeep: 200, revenue: 2000, jobs: 70, power: 25, water: 25, unlock: 1000, desc: '일자리 70 · 월 매출 ₩2,000', art: { k: 'block', hue: 18, sat: 45, li: 78, h: 54, rows: 6, top: 'unit', sign: 'HOTEL', signBg: '#8a5a2b' } },
  studio:  { name: '방송국', icon: '📺', w: 2, h: 2, cost: 8000, upkeep: 150, revenue: 1500, jobs: 60, power: 30, water: 8, unlock: 1000, desc: '일자리 60 · 월 매출 ₩1,500', art: { k: 'block', hue: 280, sat: 30, li: 60, h: 26, rows: 2, top: 'antenna', sign: 'TV', signBg: '#6a3fb5' } },
  dc:      { name: '데이터센터', icon: '🖧', w: 2, h: 2, cost: 16000, upkeep: 350, revenue: 4500, jobs: 40, power: 110, water: 25, unlock: 2500, desc: '전력 대량 소비 · 월 매출 ₩4,500', art: { k: 'block', hue: 215, sat: 8, li: 38, h: 20, rows: 1, top: 'unit', sign: 'DATA', signBg: '#2a3b57' } },
  logi:    { name: '물류 창고', icon: '📦', w: 2, h: 2, cost: 5000, upkeep: 90, revenue: 750, jobs: 50, power: 8, water: 3, unlock: 1000, desc: '일자리 50 · 월 매출 ₩750', art: { k: 'block', hue: 25, sat: 40, li: 66, h: 16, rows: 1, top: 'gable', sign: 'LOGIS', signBg: '#c8791e' } },
  // 삼성
  svc:      { name: '삼성 서비스센터', icon: '🛠️', w: 1, h: 1, cost: 2500, upkeep: 40, revenue: 350, jobs: 14, power: 4, water: 2, unlock: 400, desc: '일자리 14 · 월 매출 ₩350', art: { k: 'block', hue: 210, sat: 12, li: 92, h: 16, rows: 1, sign: 'SAMSUNG', hp: 6 } },
  plaza_s:  { name: '삼성 디지털프라자', icon: '🏬', w: 1, h: 1, cost: 3500, upkeep: 60, revenue: 550, jobs: 18, power: 6, water: 2, unlock: 1000, desc: '일자리 18 · 월 매출 ₩550', art: { k: 'block', hue: 215, sat: 20, li: 88, h: 22, rows: 2, sign: 'SAMSUNG', hp: 6 } },
  sdi:      { name: '삼성SDI 배터리 공장', icon: '🔋', w: 3, h: 2, cost: 26000, upkeep: 450, revenue: 4800, jobs: 150, power: 60, water: 25, pol: 10, polR: 5, unlock: 2500, desc: '일자리 150 · 월 매출 ₩4,800', art: { k: 'block', hue: 210, sat: 10, li: 88, h: 28, rows: 2, top: 'unit', sign: 'SAMSUNG SDI', hp: 11, oval: true, stack: 36 } },
  display:  { name: '삼성디스플레이 공장', icon: '🖥️', w: 3, h: 2, cost: 34000, upkeep: 600, revenue: 6000, jobs: 190, power: 80, water: 40, pol: 10, polR: 5, unlock: 6000, desc: '일자리 190 · 월 매출 ₩6,000', art: { k: 'block', hue: 215, sat: 12, li: 90, h: 34, rows: 3, top: 'unit', sign: 'SAMSUNG DISPLAY', hp: 11, oval: true } },
  bio:      { name: '삼성바이오로직스', icon: '💉', w: 3, h: 2, cost: 38000, upkeep: 650, revenue: 7000, jobs: 170, power: 70, water: 80, unlock: 6000, desc: '일자리 170 · 월 매출 ₩7,000 · 물 대량 소비', art: { k: 'plant', tanks: 3, stacks: 0, hue: 170, sat: 30, li: 86, sh: 210, ss: 10, sl: 92, sign: 'SAMSUNG BIO' } },
  rnd:      { name: '삼성 R&D 캠퍼스', icon: '🔬', w: 3, h: 3, cost: 55000, upkeep: 900, revenue: 7500, jobs: 280, power: 80, water: 30, unlock: 12000, desc: '일자리 280 · 월 매출 ₩7,500', art: { k: 'block', hue: 210, sat: 14, li: 92, h: 40, rows: 4, top: 'unit', sign: 'SAMSUNG', hp: 12, oval: true } },
  // 중공업
  car:      { name: '자동차 공장', icon: '🚗', w: 3, h: 3, cost: 30000, upkeep: 500, revenue: 5800, jobs: 230, power: 70, water: 40, pol: 28, polR: 8, unlock: 6000, desc: '일자리 230 · 월 매출 ₩5,800 · 오염', art: { k: 'plant', tanks: 0, stacks: 2, dark: true, sh: 8, ss: 10, sl: 62 } },
  steel:    { name: '제철소', icon: '🔩', w: 3, h: 3, cost: 28000, upkeep: 500, revenue: 5000, jobs: 200, power: 90, water: 60, pol: 45, polR: 10, unlock: 6000, desc: '일자리 200 · 월 매출 ₩5,000 · 심한 오염', art: { k: 'plant', tanks: 1, stacks: 3, dark: true, sh: 12, ss: 25, sl: 44 } },
  refinery: { name: '정유 공장', icon: '🛢️', w: 3, h: 3, cost: 26000, upkeep: 450, revenue: 4800, jobs: 120, power: 50, water: 40, pol: 50, polR: 10, unlock: 6000, desc: '일자리 120 · 월 매출 ₩4,800 · 심한 오염', art: { k: 'plant', tanks: 4, stacks: 2, dark: true, hue: 0, sat: 0, li: 84 } },
  // ───────── 3차 추가: 학교 3종 + 10종 ─────────
  elem:     { name: '초등학교', icon: '🏫', w: 1, h: 1, cost: 1600, upkeep: 45, cover: 'edu', radius: 8, jobs: 10, power: 4, water: 3, unlock: 100, desc: '교육 · 소범위(8)', art: { k: 'block', hue: 48, sat: 70, li: 74, h: 18, rows: 2, top: 'gable', sign: '초등학교', signBg: '#e0a21c', hp: 7 } },
  middle:   { name: '중학교', icon: '🏫', w: 1, h: 1, cost: 2200, upkeep: 58, cover: 'edu', radius: 10, jobs: 13, power: 4, water: 3, unlock: 400, desc: '교육 · 중범위(10)', art: { k: 'block', hue: 14, sat: 45, li: 70, h: 24, rows: 3, top: 'unit', sign: '중학교', signBg: '#a8492a', hp: 7 } },
  science:  { name: '과학관', icon: '🔭', w: 2, h: 2, cost: 7000, upkeep: 130, cover: 'edu', radius: 12, revenue: 600, jobs: 35, power: 14, water: 6, unlock: 1000, desc: '교육 · 월 매출 ₩600', art: { k: 'block', hue: 215, sat: 35, li: 82, h: 30, rows: 3, top: 'dome' } },
  pcenter:  { name: '파출소', icon: '🚨', w: 1, h: 1, cost: 900, upkeep: 28, cover: 'police', radius: 7, jobs: 6, power: 2, water: 1, unlock: 100, desc: '소범위 치안', art: { k: 'block', hue: 222, sat: 45, li: 58, h: 14, rows: 1, top: 'gable', light: 1 } },
  fire119:  { name: '119 안전센터', icon: '🚒', w: 1, h: 1, cost: 900, upkeep: 28, cover: 'fire', radius: 7, jobs: 6, power: 2, water: 1, unlock: 100, desc: '소범위 화재 대응', art: { k: 'block', hue: 4, sat: 60, li: 52, h: 14, rows: 1, top: 'gable' } },
  hcenter:  { name: '보건소', icon: '🩺', w: 1, h: 1, cost: 1200, upkeep: 35, cover: 'health', radius: 7, jobs: 8, power: 3, water: 2, unlock: 100, desc: '소범위 의료', art: { k: 'block', hue: 160, sat: 35, li: 84, h: 16, rows: 1, cross: true } },
  playground: { name: '놀이터', icon: '🛝', w: 1, h: 1, cost: 600, upkeep: 12, cover: 'park', radius: 4, jobs: 0, unlock: 100, desc: '소규모 지가 상승' },
  gym:      { name: '체육관·수영장', icon: '🏊', w: 2, h: 2, cost: 5500, upkeep: 90, cover: 'park', radius: 7, revenue: 500, jobs: 24, power: 12, water: 20, unlock: 1000, desc: '지가 상승 · 월 매출 ₩500', art: { k: 'block', hue: 195, sat: 45, li: 78, h: 20, rows: 1, top: 'gable' } },
  botanic:  { name: '식물원', icon: '🌺', w: 2, h: 2, cost: 6500, upkeep: 100, cover: 'park', radius: 8, revenue: 800, jobs: 20, power: 8, water: 22, unlock: 1000, desc: '지가 상승 · 월 매출 ₩800', art: { k: 'block', hue: 130, sat: 25, li: 84, h: 18, rows: 1, top: 'dome' } },
  cinema:   { name: '영화관', icon: '🎬', w: 2, h: 2, cost: 8500, upkeep: 150, revenue: 1700, jobs: 45, power: 28, water: 8, unlock: 1000, desc: '일자리 45 · 월 매출 ₩1,700', art: { k: 'block', hue: 340, sat: 40, li: 48, h: 26, rows: 2, sign: 'CINEMA', signBg: '#8a1f3d' } },
  bank:     { name: '은행 본점', icon: '🏦', w: 2, h: 2, cost: 14000, upkeep: 280, revenue: 3200, jobs: 90, power: 25, water: 10, unlock: 2500, desc: '일자리 90 · 월 매출 ₩3,200', art: { k: 'block', hue: 45, sat: 18, li: 84, h: 32, rows: 3, top: 'dome', sign: 'BANK', signBg: '#2f5d3a' } },
  mart:     { name: '편의점', icon: '🏪', w: 1, h: 1, cost: 1200, upkeep: 20, revenue: 280, jobs: 6, power: 3, water: 1, unlock: 100, desc: '일자리 6 · 월 매출 ₩280', art: { k: 'block', hue: 140, sat: 45, li: 82, h: 12, rows: 1, sign: '24', signBg: '#1f8a4a', hp: 6 } },
  jail:     { name: '감옥', icon: '⛓️', w: 2, h: 2, cost: 9000, upkeep: 180, cover: 'police', radius: 13, jobs: 45, power: 12, water: 8, unlock: 1000, nuis: 14, nuisR: 5, serve: { crime: 2500 }, desc: '치안 · 중범위(13) · 수감 2,500명 · 주변 지가 하락', art: { k: 'block', hue: 30, sat: 6, li: 56, h: 22, rows: 2, top: 'tower', light: 1 } },
  prison:   { name: '교도소', icon: '🔒', w: 4, h: 4, cost: 28000, upkeep: 420, cover: 'police', radius: 22, jobs: 140, power: 40, water: 30, unlock: 2500, nuis: 26, nuisR: 8, serve: { crime: 9000 }, desc: '대형 시설 · 넓은 범위 치안(22) · 수감 9,000명 · 주변 지가 하락', art: { k: 'block', hue: 30, sat: 5, li: 60, h: 26, rows: 2, top: 'tower', light: 1 } },
  hyperdc:  { name: '하이퍼스케일 데이터센터', icon: '🖧', w: 4, h: 3, cost: 60000, upkeep: 900, revenue: 10500, jobs: 90, power: 260, water: 60, unlock: 6000, desc: '초대형 · 월 매출 ₩10,500 · 전력 대량 소비', art: { k: 'block', hue: 215, sat: 8, li: 40, h: 24, rows: 1, top: 'unit', sign: 'DATA CENTER', signBg: '#1e3a66', hp: 10, stack: 10 } },
  // ───────── 4차 추가 (20종) ─────────
  geothermal: { name: '지열 발전소', icon: '♨️', w: 2, h: 2, cost: 11000, upkeep: 170, powerOut: 900, jobs: 22, unlock: 2500, desc: '청정 · 안정적 전력', art: { k: 'plant', tanks: 2, stacks: 1, hue: 20, sat: 30, li: 60 } },
  tidal:      { name: '조력 발전소', icon: '🌊', w: 2, h: 2, cost: 12000, upkeep: 180, powerOut: 1300, jobs: 16, nearWater: true, unlock: 6000, desc: '물가 필수 · 청정 대용량', art: { k: 'hydro' } },
  sewage:     { name: '하수처리장', icon: '♻️', w: 2, h: 2, cost: 5000, upkeep: 90, jobs: 16, power: 12, water: 0, unlock: 400, nuis: 16, nuisR: 6, serve: { sewage: 5000 }, desc: '필수 기반시설 · 하수 처리 5,000명 · 주변 지가 하락', art: { k: 'plant', tanks: 3, stacks: 0, hue: 150, sat: 25, li: 58 } },
  hypermart:  { name: '대형마트', icon: '🛒', w: 3, h: 2, cost: 12000, upkeep: 220, revenue: 2300, jobs: 110, power: 35, water: 14, unlock: 2500, desc: '일자리 110 · 월 매출 ₩2,300', art: { k: 'block', hue: 210, sat: 55, li: 62, h: 20, rows: 1, top: 'unit', sign: 'MART', signBg: '#1d5fbf', hp: 10 } },
  convention: { name: '컨벤션센터', icon: '🎪', w: 3, h: 3, cost: 24000, upkeep: 380, revenue: 3600, jobs: 90, power: 45, water: 25, unlock: 6000, desc: '일자리 90 · 월 매출 ₩3,600', art: { k: 'block', hue: 190, sat: 20, li: 80, h: 30, rows: 2, top: 'dome', sign: 'EXPO', signBg: '#1f6f78', hp: 9 } },
  techpark:   { name: '테크노밸리', icon: '💻', w: 3, h: 3, cost: 36000, upkeep: 550, revenue: 6200, jobs: 260, power: 75, water: 30, unlock: 6000, desc: '일자리 260 · 월 매출 ₩6,200', art: { k: 'block', hue: 175, sat: 25, li: 70, h: 48, rows: 5, top: 'unit', wz: 6 } },
  sshosp:     { name: '삼성서울병원', icon: '🏥', w: 3, h: 3, cost: 42000, upkeep: 700, cover: 'health', radius: 24, jobs: 220, power: 60, water: 50, unlock: 6000, desc: '최상급 의료 · 반경 24', art: { k: 'block', hue: 210, sat: 12, li: 93, h: 52, rows: 6, cross: true, sign: 'SAMSUNG', hp: 12, oval: true } },
  slife:      { name: '삼성생명 타워', icon: '🏦', w: 2, h: 2, cost: 30000, upkeep: 500, revenue: 5600, jobs: 150, power: 40, water: 16, unlock: 6000, desc: '일자리 150 · 월 매출 ₩5,600', art: { k: 'block', hue: 210, sat: 18, li: 80, h: 84, rows: 10, wz: 6, sign: 'SAMSUNG', hp: 9, oval: true } },
  selec:      { name: '삼성전기 공장', icon: '🔌', w: 3, h: 2, cost: 24000, upkeep: 420, revenue: 4400, jobs: 140, power: 55, water: 20, pol: 10, polR: 5, unlock: 2500, desc: '일자리 140 · 월 매출 ₩4,400', art: { k: 'block', hue: 212, sat: 10, li: 88, h: 26, rows: 2, top: 'unit', sign: 'SAMSUNG', hp: 10, oval: true, stack: 24 } },
  cement:     { name: '시멘트 공장', icon: '🧱', w: 3, h: 3, cost: 20000, upkeep: 350, revenue: 3600, jobs: 120, power: 50, water: 20, pol: 40, polR: 9, unlock: 2500, nuis: 10, nuisR: 6, desc: '일자리 120 · 월 매출 ₩3,600 · 오염', art: { k: 'plant', tanks: 2, stacks: 2, dark: true, hue: 40, sat: 5, li: 76 } },
  chem:       { name: '화학 공장', icon: '⚗️', w: 3, h: 3, cost: 27000, upkeep: 480, revenue: 4900, jobs: 150, power: 65, water: 55, pol: 48, polR: 10, unlock: 6000, desc: '일자리 150 · 월 매출 ₩4,900 · 심한 오염', art: { k: 'plant', tanks: 5, stacks: 1, dark: true, hue: 90, sat: 40, li: 70 } },
  shipyard:   { name: '조선소', icon: '🚢', w: 4, h: 3, cost: 38000, upkeep: 600, revenue: 6500, jobs: 300, power: 80, water: 40, pol: 30, polR: 8, nearWater: true, unlock: 6000, nuis: 8, nuisR: 6, desc: '물가 필수 · 월 매출 ₩6,500', art: { k: 'block', hue: 8, sat: 55, li: 48, h: 22, rows: 1, top: 'unit', stack: 50 } },
  recycle:    { name: '재활용 센터', icon: '♻️', w: 2, h: 2, cost: 6500, upkeep: 110, revenue: 500, jobs: 30, power: 14, water: 6, unlock: 100, nuis: 8, nuisR: 4, serve: { waste: 3000 }, desc: '월 매출 ₩500 · 쓰레기 처리 3,000명', art: { k: 'block', hue: 130, sat: 40, li: 62, h: 16, rows: 1, top: 'gable', sign: 'RECYCLE', signBg: '#2a8a3e', hp: 8 } },
  incin:      { name: '쓰레기 소각장', icon: '🔥', w: 2, h: 2, cost: 7500, upkeep: 130, powerOut: 220, jobs: 25, pol: 20, polR: 6, unlock: 100, nuis: 22, nuisR: 7, serve: { waste: 4000 }, desc: '필수 기반시설 · 쓰레기 처리 4,000명 · 소량 발전 · 오염 · 주변 지가 하락', art: { k: 'plant', tanks: 1, stacks: 2, dark: true, hue: 20, sat: 10, li: 58 } },
  post:       { name: '우체국', icon: '📮', w: 1, h: 1, cost: 1400, upkeep: 30, cover: 'park', radius: 6, jobs: 10, power: 3, water: 2, unlock: 400, desc: '소범위 지가 상승', art: { k: 'block', hue: 5, sat: 60, li: 60, h: 16, rows: 1, top: 'gable', sign: '우체국', signBg: '#c62828', hp: 7 } },
  court:      { name: '법원', icon: '⚖️', w: 2, h: 2, cost: 11000, upkeep: 160, cover: 'police', radius: 14, jobs: 60, power: 14, water: 8, unlock: 2500, desc: '치안 · 지가 상승', art: { k: 'block', hue: 40, sat: 12, li: 88, h: 28, rows: 2, top: 'dome' } },
  museum:     { name: '박물관', icon: '🖼️', w: 2, h: 2, cost: 9500, upkeep: 130, cover: 'park', radius: 9, revenue: 900, jobs: 30, power: 10, water: 6, unlock: 1000, desc: '지가 상승 · 월 매출 ₩900', art: { k: 'block', hue: 35, sat: 22, li: 84, h: 24, rows: 2, top: 'dome' } },
  aquarium:   { name: '수족관', icon: '🐠', w: 3, h: 2, cost: 16000, upkeep: 240, cover: 'park', radius: 9, revenue: 2200, jobs: 55, power: 30, water: 45, unlock: 2500, desc: '지가 상승 · 월 매출 ₩2,200', art: { k: 'block', hue: 195, sat: 55, li: 70, h: 24, rows: 1, top: 'dome', sign: 'AQUA', signBg: '#1b7fa8', hp: 8 } },
  // ───────── 아파트 (주거 · 구역과 달리 돈을 내고 짓고, 증축비를 내면 레벨이 오른다) ─────────
  // apt.pop[level] = 입주 정원. 전력·수도 사용량은 레벨에 비례해 늘어난다 (sim.buildingUse)
  villa:      { name: '빌라', icon: '🏘️', w: 1, h: 1, cost: 2500, upkeep: 15, jobs: 0, power: 2, water: 2, unlock: 0, apt: { pop: [0, 16, 24, 34, 46, 60] }, desc: '주거 · 주민 16~60명 (Lv.1~5)', art: { k: 'apt', h: 14, hl: 6, top: 'gable', hue: 30, sat: 35, li: 80, rh: 8 } },
  townhouse:  { name: '타운하우스', icon: '🏡', w: 2, h: 1, cost: 5000, upkeep: 30, jobs: 0, power: 4, water: 4, unlock: 100, apt: { pop: [0, 40, 60, 84, 110, 140] }, desc: '주거 · 주민 40~140명 (Lv.1~5)', art: { k: 'apt', h: 16, hl: 6, top: 'gable', hue: 18, sat: 30, li: 84, rh: 200, towers: [[0.12, 0.14, 0.94, 0.86], [1.06, 0.14, 1.88, 0.86]] } },
  apt:        { name: '아파트', icon: '🏢', w: 2, h: 2, cost: 9000, upkeep: 60, jobs: 0, power: 8, water: 8, unlock: 100, apt: { pop: [0, 110, 170, 240, 320, 410] }, desc: '주거 · 주민 110~410명 (Lv.1~5)', art: { k: 'apt', h: 28, hl: 12, hue: 40, sat: 14, li: 90, rh: 210, rs: 55, rl: 48, towers: [[0.16, 0.18, 1.84, 0.72], [0.16, 1.22, 1.84, 1.76]] } },
  aptcomplex: { name: '대단지 아파트', icon: '🏙️', w: 3, h: 3, cost: 32000, upkeep: 200, jobs: 0, power: 25, water: 25, unlock: 1000, apt: { pop: [0, 420, 640, 900, 1200, 1550] }, desc: '주거 · 주민 420~1,550명 (Lv.1~5)', art: { k: 'apt', h: 34, hl: 14, hue: 35, sat: 12, li: 92, rh: 150, rs: 45, rl: 42, towers: [[0.2, 0.2, 1.3, 0.72], [1.7, 0.2, 2.8, 0.72], [0.2, 1.55, 1.3, 2.07], [1.7, 1.55, 2.8, 2.07]], trees: [[1.5, 1.2], [0.6, 2.6], [2.4, 2.6], [1.5, 2.7]] } },
  highapt:    { name: '고층 아파트', icon: '🏬', w: 2, h: 2, cost: 24000, upkeep: 150, jobs: 0, power: 18, water: 18, unlock: 2500, apt: { pop: [0, 300, 450, 630, 830, 1050] }, desc: '주거 · 주민 300~1,050명 (Lv.1~5)', art: { k: 'apt', h: 60, hl: 18, hue: 210, sat: 10, li: 86, rh: 200, rs: 50, rl: 45, towers: [[0.4, 0.4, 1.6, 1.6]], trees: [[0.25, 1.75], [1.75, 1.75]] } },
  mixeduse:   { name: '주상복합', icon: '🌆', w: 2, h: 2, cost: 40000, upkeep: 260, jobs: 60, revenue: 600, power: 30, water: 26, unlock: 6000, apt: { pop: [0, 480, 700, 950, 1250, 1600] }, desc: '주거 + 상가 · 주민 480~1,600명 · 월 매출 ₩600', art: { k: 'apt', h: 80, hl: 20, hue: 205, sat: 32, li: 58, rh: 190, rs: 20, rl: 80, towers: [[0.3, 0.3, 1.7, 1.7]] } },
  skyapt:     { name: '초고층 아파트', icon: '🗼', w: 3, h: 3, cost: 90000, upkeep: 520, jobs: 0, power: 60, water: 50, unlock: 12000, apt: { pop: [0, 1100, 1600, 2200, 2900, 3700] }, desc: '주거 · 주민 1,100~3,700명 (Lv.1~5)', art: { k: 'apt', h: 110, hl: 24, hue: 215, sat: 14, li: 80, rh: 215, rs: 30, rl: 70, towers: [[0.3, 0.3, 1.3, 1.3], [1.7, 1.7, 2.7, 2.7]], trees: [[2.3, 0.6], [0.7, 2.4]] } },
  temple:     { name: '전통 사찰', icon: '⛩️', w: 2, h: 2, cost: 5000, upkeep: 60, cover: 'park', radius: 10, revenue: 300, jobs: 8, power: 2, water: 3, unlock: 1000, desc: '지가 상승 · 월 매출 ₩300', art: { k: 'block', hue: 12, sat: 50, li: 50, h: 20, rows: 1, top: 'gable' } },
  tvtower:    { name: '전망 타워', icon: '🗼', w: 2, h: 2, cost: 18000, upkeep: 220, cover: 'park', radius: 13, revenue: 2500, jobs: 40, power: 25, water: 10, unlock: 6000, desc: '지가 상승 · 월 매출 ₩2,500', art: { k: 'block', hue: 0, sat: 0, li: 85, h: 28, rows: 1, top: 'antenna', stack: 90, sign: 'TOWER', signBg: '#b32424', hp: 8 } },
  // ───────── 5차 추가 (22종) ─────────
  cemetery:   { name: '공공묘지', icon: '🪦', w: 3, h: 3, cost: 6000, upkeep: 60, jobs: 6, power: 1, water: 2, unlock: 400, nuis: 14, nuisR: 5, serve: { grave: 6000 }, desc: '필수 기반시설 · 매장 6,000명 · 주변 지가 하락', art: { k: 'cemetery' } },
  monument:   { name: '기념탑', icon: '🗿', w: 2, h: 2, cost: 7000, upkeep: 50, cover: 'park', radius: 12, revenue: 400, jobs: 4, power: 3, unlock: 1000, desc: '도시의 상징 · 지가 상승 · 월 매출 ₩400', art: { k: 'monument' } },
  lakepark:   { name: '호수공원', icon: '🦆', w: 3, h: 3, cost: 8000, upkeep: 90, cover: 'park', radius: 11, jobs: 6, power: 2, water: 10, unlock: 1000, desc: '넓은 범위 지가 상승', art: { k: 'garden', pond: true, trees: 9 } },
  arboretum:  { name: '수목원', icon: '🌲', w: 3, h: 3, cost: 7000, upkeep: 80, cover: 'park', radius: 10, revenue: 600, jobs: 10, power: 3, water: 12, unlock: 2500, desc: '지가 상승 · 월 매출 ₩600', art: { k: 'garden', hue: 125, trees: 14 } },
  fuelcell:   { name: '연료전지 발전소', icon: '🔋', w: 2, h: 2, cost: 8500, upkeep: 130, powerOut: 520, jobs: 14, unlock: 2500, desc: '청정 · 중대형 전력', art: { k: 'plant', tanks: 3, stacks: 0, hue: 165, sat: 30, li: 74 } },
  pumped:     { name: '양수 발전소', icon: '💦', w: 2, h: 2, cost: 15000, upkeep: 220, powerOut: 1700, jobs: 20, nearWater: true, unlock: 6000, desc: '물가 필수 · 청정 대용량', art: { k: 'hydro' } },
  rainwater:  { name: '빗물저류조', icon: '🌧️', w: 1, h: 1, cost: 1400, upkeep: 20, waterOut: 260, jobs: 1, unlock: 100, desc: '어디든 설치 · 소용량', art: { k: 'watertank' } },
  telecom:    { name: '통신 기지국', icon: '📡', w: 1, h: 1, cost: 2000, upkeep: 30, revenue: 400, jobs: 4, power: 6, unlock: 400, desc: '월 매출 ₩400', art: { k: 'block', hue: 0, sat: 0, li: 82, h: 10, rows: 1, top: 'antenna' } },
  hanok:      { name: '한옥마을', icon: '🏯', w: 2, h: 2, cost: 6000, upkeep: 70, cover: 'park', radius: 8, revenue: 700, jobs: 20, power: 4, water: 6, unlock: 1000, desc: '지가 상승 · 월 매출 ₩700', art: { k: 'block', hue: 28, sat: 40, li: 66, h: 14, rows: 1, top: 'gable' } },
  busterm:    { name: '버스터미널', icon: '🚌', w: 3, h: 2, cost: 9000, upkeep: 130, revenue: 1000, jobs: 45, power: 18, water: 6, unlock: 1000, cover: 'transit', radius: 9, desc: '반경 9 대중교통 · 출퇴근 차량 감소 · 월 매출 ₩1,000', art: { k: 'block', hue: 205, sat: 35, li: 74, h: 16, rows: 1, top: 'unit', sign: 'BUS', signBg: '#1565c0', hp: 8 } },
  trainst:    { name: '기차역', icon: '🚉', w: 3, h: 2, cost: 15000, upkeep: 200, revenue: 1800, jobs: 70, power: 25, water: 10, unlock: 2500, rail: true, cover: 'transit', radius: 14, desc: '철도에 붙여 지으면 반경 14 출퇴근 차량 최대 35% 감소 · 월 매출 ₩1,800 (철도 미연결 시 30%)', art: { k: 'block', hue: 30, sat: 20, li: 78, h: 20, rows: 1, top: 'gable', sign: 'STATION', signBg: '#334455', hp: 10 } },
  sstore:     { name: '삼성 스토어 플래그십', icon: '🏬', w: 2, h: 2, cost: 14000, upkeep: 220, revenue: 2400, jobs: 60, power: 22, water: 8, unlock: 2500, desc: '일자리 60 · 월 매출 ₩2,400', art: { k: 'block', hue: 210, sat: 14, li: 94, h: 30, rows: 3, sign: 'SAMSUNG', hp: 12, oval: true } },
  appliance:  { name: '삼성 가전 공장', icon: '🧺', w: 3, h: 2, cost: 23000, upkeep: 400, revenue: 4100, jobs: 170, power: 50, water: 25, pol: 12, polR: 5, unlock: 2500, desc: '일자리 170 · 월 매출 ₩4,100', art: { k: 'block', hue: 210, sat: 10, li: 90, h: 24, rows: 2, top: 'unit', sign: 'SAMSUNG', hp: 10, oval: true, stack: 28 } },
  smul:       { name: '삼성물산 타워', icon: '🏙️', w: 2, h: 2, cost: 34000, upkeep: 550, revenue: 6300, jobs: 200, power: 45, water: 18, unlock: 6000, desc: '일자리 200 · 월 매출 ₩6,300', art: { k: 'block', hue: 205, sat: 22, li: 72, h: 100, rows: 12, wz: 6, sign: 'SAMSUNG', hp: 9, oval: true } },
  army:       { name: '군부대', icon: '🪖', w: 3, h: 3, cost: 20000, upkeep: 320, cover: 'police', radius: 16, jobs: 160, power: 25, water: 15, unlock: 2500, nuis: 8, nuisR: 6, desc: '대형 부지 · 넓은 범위 치안 · 주변 지가 하락', art: { k: 'block', hue: 90, sat: 18, li: 52, h: 14, rows: 1, top: 'tower', light: 1 } },
  kinder:     { name: '유치원', icon: '🧸', w: 1, h: 1, cost: 1000, upkeep: 30, cover: 'edu', radius: 6, jobs: 6, power: 2, water: 2, unlock: 100, desc: '교육 · 소범위(6)', art: { k: 'block', hue: 330, sat: 60, li: 82, h: 12, rows: 1, top: 'gable' } },
  kaist:      { name: '과학기술원', icon: '🧪', w: 3, h: 3, cost: 30000, upkeep: 450, cover: 'edu', radius: 22, revenue: 800, jobs: 150, power: 50, water: 20, unlock: 6000, desc: '최상급 교육 · 반경 22', art: { k: 'block', hue: 215, sat: 28, li: 72, h: 40, rows: 4, top: 'dome' } },
  community:  { name: '주민센터', icon: '🏠', w: 1, h: 1, cost: 1100, upkeep: 25, cover: 'park', radius: 6, jobs: 8, power: 2, water: 1, unlock: 100, desc: '소범위 지가 상승', art: { k: 'block', hue: 25, sat: 28, li: 78, h: 14, rows: 1, top: 'gable' } },
  baseball:   { name: '야구장', icon: '⚾', w: 3, h: 3, cost: 22000, upkeep: 320, cover: 'park', radius: 10, revenue: 2400, jobs: 70, power: 35, water: 18, unlock: 2500, desc: '지가 상승 · 월 매출 ₩2,400', art: { k: 'stadium' } },
  department: { name: '백화점', icon: '🛍️', w: 2, h: 2, cost: 13000, upkeep: 240, revenue: 2800, jobs: 120, power: 38, water: 14, unlock: 2500, desc: '일자리 120 · 월 매출 ₩2,800', art: { k: 'block', hue: 20, sat: 20, li: 88, h: 46, rows: 5, sign: 'DEPT', signBg: '#7a2a3c', hp: 8 } },
  gasstation: { name: '주유소', icon: '⛽', w: 1, h: 1, cost: 1500, upkeep: 25, revenue: 350, jobs: 5, power: 2, water: 0, unlock: 400, desc: '월 매출 ₩350', art: { k: 'block', hue: 8, sat: 70, li: 60, h: 9, rows: 1, top: 'unit', sign: 'OIL', signBg: '#c62828', hp: 6 } },
  restaurant: { name: '맛집 거리', icon: '🍜', w: 2, h: 1, cost: 2800, upkeep: 40, revenue: 600, jobs: 24, power: 6, water: 6, unlock: 400, desc: '일자리 24 · 월 매출 ₩600', art: { k: 'block', hue: 15, sat: 55, li: 64, h: 14, rows: 1, top: 'gable', sign: 'FOOD', signBg: '#b5651d', hp: 7 } },
  // ───────── 6차: 국가 기관 (국가당 1개) ─────────
  presidential: { name: '대통령실', icon: '🏛️', w: 3, h: 3, cost: 40000, upkeep: 600, cover: 'park', radius: 16, jobs: 120, power: 30, water: 15, unlock: 2500, unique: true, desc: '국가 원수 집무실 · 국가 행정의 중심 · 넓은 범위 지가 상승', art: { k: 'gov', li: 93, roof: [214, 62, 42], wings: true, flag: true } },
  assembly:   { name: '국회의사당', icon: '🏛️', w: 3, h: 3, cost: 38000, upkeep: 560, cover: 'park', radius: 12, jobs: 150, power: 30, water: 15, unlock: 2500, unique: true, desc: '입법 · 국방 정책(병역 제도·국방 태세) 결정', art: { k: 'gov', li: 90, dome: [165, 30, 52], columns: true, flag: true } },
  govcomplex: { name: '정부종합청사', icon: '🏢', w: 3, h: 2, cost: 30000, upkeep: 420, jobs: 300, power: 45, water: 20, unlock: 2500, unique: true, desc: '행정 효율 · 모든 시설 유지비 5% 절감', art: { k: 'block', hue: 210, sat: 12, li: 82, h: 64, rows: 8, top: 'unit', flag: true } },
  supreme:    { name: '대법원', icon: '⚖️', w: 2, h: 2, cost: 22000, upkeep: 300, cover: 'police', radius: 16, jobs: 80, power: 18, water: 10, unlock: 2500, unique: true, desc: '최고 사법기관 · 넓은 범위 치안', art: { k: 'gov', li: 94, columns: true, flag: true } },
  mofa:       { name: '외교부', icon: '🌐', w: 2, h: 2, cost: 24000, upkeep: 320, revenue: 1500, jobs: 90, power: 20, water: 10, unlock: 2500, unique: true, desc: '외교 · 통상 수익 월 ₩1,500 (멀티플레이 외교 기반)', art: { k: 'block', hue: 205, sat: 22, li: 78, h: 52, rows: 6, top: 'unit', flag: true } },
  cbank:      { name: '중앙은행', icon: '🏦', w: 2, h: 2, cost: 30000, upkeep: 400, revenue: 3000, jobs: 100, power: 20, water: 10, unlock: 6000, unique: true, desc: '통화 정책 · 월 수익 ₩3,000', art: { k: 'gov', li: 86, hue: 40, columns: true } },
  nis:        { name: '국가정보원', icon: '🕵️', w: 2, h: 2, cost: 26000, upkeep: 380, cover: 'police', radius: 20, jobs: 110, power: 25, water: 10, unlock: 6000, unique: true, serve: { defense: 1500 }, desc: '정보 · 대간첩 · 넓은 범위 치안 · 안보 1,500명', art: { k: 'block', hue: 210, sat: 10, li: 46, h: 36, rows: 4, top: 'antenna' } },
  embassy:    { name: '대사관', icon: '🏳️', w: 1, h: 1, cost: 3000, upkeep: 40, revenue: 450, cover: 'park', radius: 5, jobs: 10, power: 3, water: 2, unlock: 2500, desc: '외국 공관 · 월 매출 ₩450', art: { k: 'block', hue: 35, sat: 20, li: 88, h: 18, rows: 2, top: 'gable', flag: true } },
  // ───────── 6차: 국방 (무기는 🎖️ 국가 창에서 구매) ─────────
  mod:        { name: '국방부', icon: '🎖️', w: 2, h: 2, cost: 26000, upkeep: 380, jobs: 120, power: 25, water: 10, unlock: 2500, unique: true, serve: { defense: 1000 }, desc: '무기 구매·레벨 업그레이드의 필수 기관', art: { k: 'block', hue: 100, sat: 14, li: 62, h: 44, rows: 5, top: 'antenna', flag: true } },
  airbase:    { name: '공군 기지', icon: '✈️', w: 6, h: 3, cost: 60000, upkeep: 900, jobs: 200, power: 40, water: 15, unlock: 2500, nuis: 10, nuisR: 6, serve: { defense: 2000 }, desc: '활주로·격납고 · 항공기 40대 수용 · 소음으로 주변 지가 하락', art: { k: 'airbase' } },
  navalbase:  { name: '해군 기지', icon: '⚓', w: 4, h: 3, cost: 55000, upkeep: 800, jobs: 220, power: 35, water: 20, nearWater: true, unlock: 2500, nuis: 6, nuisR: 5, serve: { defense: 2000 }, desc: '물가 필수 · 수상함 12척 + 잠수함 8척 수용', art: { k: 'navalbase' } },
  armybase:   { name: '육군 기지', icon: '🪖', w: 4, h: 4, cost: 35000, upkeep: 520, cover: 'police', radius: 18, jobs: 260, power: 30, water: 20, unlock: 2500, nuis: 8, nuisR: 6, serve: { defense: 2500 }, desc: '전차·장갑차·헬기 64대 수용 · 넓은 범위 치안', art: { k: 'armybase' } },
  missilebase:{ name: '미사일 기지', icon: '🚀', w: 3, h: 3, cost: 45000, upkeep: 600, jobs: 80, power: 30, water: 8, unlock: 6000, nuis: 10, nuisR: 6, serve: { defense: 1500 }, desc: '발사대 36기 수용 · 주변 지가 하락', art: { k: 'silo' } },
  radar:      { name: '레이더 기지', icon: '📡', w: 2, h: 2, cost: 12000, upkeep: 160, jobs: 20, power: 25, unlock: 2500, serve: { defense: 1200 }, desc: '조기 경보 · 안보 1,200명', art: { k: 'radar' } },
  defind:     { name: '방위산업 공장', icon: '🏭', w: 3, h: 3, cost: 32000, upkeep: 520, revenue: 6000, jobs: 240, power: 70, water: 30, pol: 22, polR: 7, unlock: 6000, desc: '무기 수출 월 ₩6,000 · 무기 업그레이드 비용 15% 할인', art: { k: 'plant', tanks: 1, stacks: 2, hue: 95, sat: 12, li: 52, sh: 95, ss: 10, sl: 52 } },
  defrnd:     { name: '국방과학연구소', icon: '🔬', w: 3, h: 3, cost: 48000, upkeep: 760, jobs: 160, power: 60, water: 20, unlock: 6000, unique: true, desc: '무기 Lv6~10 업그레이드 해금', art: { k: 'block', hue: 200, sat: 16, li: 84, h: 34, rows: 3, top: 'dome', flag: true } },
  // ───────── 7차: 교통 ─────────
  port:       { name: '항구', icon: '🛳️', w: 3, h: 2, cost: 18000, upkeep: 260, revenue: 3200, jobs: 90, power: 20, water: 10, nearWater: true, unlock: 1000, nuis: 4, nuisR: 4, desc: '물가 필수 · 여객선·어선·화물선 운항 · 월 매출 ₩3,200', art: { k: 'port' } },
  megaport:   { name: '대형 항구', icon: '🚢', w: 6, h: 3, cost: 90000, upkeep: 1300, revenue: 13000, jobs: 380, power: 80, water: 35, nearWater: true, unlock: 6000, nuis: 10, nuisR: 6, desc: '물가 필수 · 컨테이너선·유조선 운항 · 월 매출 ₩13,000', art: { k: 'port', big: true } },
  airfield:   { name: '지방 공항', icon: '🛩️', w: 5, h: 3, cost: 45000, upkeep: 650, revenue: 4200, jobs: 160, power: 35, water: 15, unlock: 6000, nuis: 12, nuisR: 6, airport: 1, desc: '관광객 유입(상업 수요 +6) · 월 매출 ₩4,200 · 소음으로 주변 지가 하락', art: { k: 'airport', small: true } },
  airport:    { name: '국제공항', icon: '✈️', w: 8, h: 4, cost: 120000, upkeep: 1500, revenue: 12000, jobs: 420, power: 80, water: 40, unlock: 25000, nuis: 20, nuisR: 8, airport: 2, desc: '대형 활주로·터미널 · 관광객 유입(상업 수요 +14) · 월 매출 ₩12,000 · 넓은 소음 범위', art: { k: 'airport' } },
  // ───────── 8차: 글로벌 빅테크 (간판은 회사 이름 글자만 — 로고는 그리지 않는다) ─────────
  // NVIDIA
  nvlab:    { name: '엔비디아 AI 연구소', icon: '🟩', w: 2, h: 2, cost: 20000, upkeep: 360, revenue: 3800, jobs: 90, power: 60, water: 12, unlock: 2500, desc: '일자리 90 · 월 매출 ₩3,800 · 전력 소비 큼', art: { k: 'block', hue: 90, sat: 8, li: 24, h: 40, rows: 4, top: 'unit', sign: 'NVIDIA', signBg: '#76b900', signFg: '#0b0b0b', hp: 9 } },
  nvhq:     { name: '엔비디아 본사', icon: '🔺', w: 3, h: 2, cost: 46000, upkeep: 760, revenue: 8600, jobs: 210, power: 90, water: 22, unlock: 6000, desc: '일자리 210 · 월 매출 ₩8,600', art: { k: 'block', hue: 95, sat: 10, li: 20, h: 30, rows: 3, top: 'unit', sign: 'NVIDIA', signBg: '#76b900', signFg: '#0b0b0b', hp: 11 } },
  nvsuper:  { name: '엔비디아 AI 슈퍼컴퓨터 센터', icon: '🧠', w: 3, h: 3, cost: 72000, upkeep: 1150, revenue: 14000, jobs: 120, power: 340, water: 80, unlock: 12000, desc: '월 매출 ₩14,000 · 전력·물 대량 소비', art: { k: 'block', hue: 90, sat: 10, li: 18, h: 26, rows: 1, top: 'unit', sign: 'NVIDIA', signBg: '#76b900', signFg: '#0b0b0b', hp: 11, stack: 12 } },
  // Google
  gstore:   { name: '구글 스토어', icon: '🔍', w: 1, h: 1, cost: 3000, upkeep: 50, revenue: 450, jobs: 14, power: 5, water: 2, unlock: 400, desc: '일자리 14 · 월 매출 ₩450', art: { k: 'block', hue: 210, sat: 18, li: 84, h: 16, rows: 1, sign: 'Google', signBg: '#ffffff', signFg: '#4285f4', hp: 7 } },
  gdc:      { name: '구글 데이터센터', icon: '🗄️', w: 3, h: 2, cost: 32000, upkeep: 520, revenue: 6000, jobs: 60, power: 150, water: 50, unlock: 6000, desc: '월 매출 ₩6,000 · 전력·물 대량 소비', art: { k: 'block', hue: 215, sat: 10, li: 52, h: 22, rows: 1, top: 'unit', sign: 'Google', signBg: '#ffffff', signFg: '#4285f4', hp: 10, stack: 10 } },
  gcampus:  { name: '구글 캠퍼스', icon: '🌈', w: 3, h: 3, cost: 52000, upkeep: 850, revenue: 9600, jobs: 300, power: 80, water: 30, cover: 'park', radius: 6, unlock: 12000, desc: '일자리 300 · 월 매출 ₩9,600 · 주변 지가 소폭 상승', art: { k: 'block', hue: 140, sat: 30, li: 80, h: 28, rows: 3, top: 'gable', sign: 'Google', signBg: '#ffffff', signFg: '#34a853', hp: 12 } },
  // Microsoft
  msoffice: { name: '마이크로소프트 오피스', icon: '🪟', w: 2, h: 2, cost: 16000, upkeep: 280, revenue: 3000, jobs: 120, power: 35, water: 14, unlock: 2500, desc: '일자리 120 · 월 매출 ₩3,000', art: { k: 'block', hue: 205, sat: 30, li: 66, h: 60, rows: 7, wz: 6, sign: 'Microsoft', signBg: '#f3f3f3', signFg: '#5e5e5e', hp: 8 } },
  azure:    { name: 'Azure 클라우드 센터', icon: '☁️', w: 3, h: 2, cost: 36000, upkeep: 600, revenue: 6800, jobs: 70, power: 170, water: 55, unlock: 6000, desc: '월 매출 ₩6,800 · 전력·물 대량 소비', art: { k: 'block', hue: 205, sat: 40, li: 48, h: 22, rows: 1, top: 'unit', sign: 'AZURE', signBg: '#0078d4', hp: 10, stack: 10 } },
  mscampus: { name: '마이크로소프트 캠퍼스', icon: '💠', w: 3, h: 3, cost: 56000, upkeep: 900, revenue: 10200, jobs: 320, power: 85, water: 32, unlock: 12000, desc: '일자리 320 · 월 매출 ₩10,200', art: { k: 'block', hue: 200, sat: 26, li: 72, h: 46, rows: 5, top: 'unit', wz: 6, sign: 'Microsoft', signBg: '#f3f3f3', signFg: '#5e5e5e', hp: 12 } },
  // OpenAI
  oaioffice:{ name: 'OpenAI 오피스', icon: '💬', w: 2, h: 2, cost: 18000, upkeep: 320, revenue: 3400, jobs: 80, power: 45, water: 12, unlock: 2500, desc: '일자리 80 · 월 매출 ₩3,400', art: { k: 'block', hue: 30, sat: 8, li: 90, h: 32, rows: 3, top: 'unit', sign: 'OpenAI', signBg: '#111111', hp: 9 } },
  oailab:   { name: 'OpenAI 연구소', icon: '🤖', w: 2, h: 2, cost: 40000, upkeep: 680, revenue: 7600, jobs: 110, power: 120, water: 20, unlock: 6000, desc: '일자리 110 · 월 매출 ₩7,600 · 전력 소비 큼', art: { k: 'block', hue: 0, sat: 0, li: 30, h: 56, rows: 6, wz: 6, top: 'antenna', sign: 'OpenAI', signBg: '#f5f5f5', signFg: '#111', hp: 9 } },
  stargate: { name: 'OpenAI 스타게이트 AI 캠퍼스', icon: '🌀', w: 4, h: 4, cost: 115000, upkeep: 1800, revenue: 22000, jobs: 180, power: 520, water: 130, unlock: 25000, desc: '초대형 AI 캠퍼스 · 월 매출 ₩22,000 · 전력·물 초대량 소비', art: { k: 'block', hue: 0, sat: 0, li: 26, h: 28, rows: 1, top: 'unit', sign: 'STARGATE', signBg: '#111111', hp: 12, stack: 14 } },
  // Tesla
  supercharger: { name: '테슬라 슈퍼차저', icon: '🔌', w: 1, h: 1, cost: 2200, upkeep: 30, revenue: 380, jobs: 3, power: 24, unlock: 400, desc: '월 매출 ₩380 · 전력 소비', art: { k: 'block', hue: 0, sat: 0, li: 92, h: 8, rows: 1, top: 'unit', sign: 'TESLA', signBg: '#cc0000', hp: 6 } },
  tshow:    { name: '테슬라 쇼룸', icon: '🚘', w: 2, h: 1, cost: 6000, upkeep: 100, revenue: 1100, jobs: 22, power: 10, water: 3, unlock: 1000, desc: '일자리 22 · 월 매출 ₩1,100', art: { k: 'block', hue: 0, sat: 0, li: 94, h: 18, rows: 1, sign: 'TESLA', signBg: '#cc0000', hp: 8 } },
  giga:     { name: '테슬라 기가팩토리', icon: '🏭', w: 4, h: 3, cost: 66000, upkeep: 1050, revenue: 12500, jobs: 420, power: 150, water: 60, pol: 14, polR: 6, unlock: 12000, desc: '일자리 420 · 월 매출 ₩12,500 · 전기차·배터리 생산 · 약한 오염', art: { k: 'block', hue: 0, sat: 0, li: 93, h: 30, rows: 2, top: 'unit', sign: 'TESLA GIGAFACTORY', signBg: '#cc0000', hp: 11, stack: 20 } },
  // ── 빅테크 2차 ──
  nvlounge: { name: '엔비디아 지포스 라운지', icon: '🎮', w: 1, h: 1, cost: 3200, upkeep: 50, revenue: 520, jobs: 12, power: 8, water: 2, unlock: 1000, desc: '일자리 12 · 월 매출 ₩520', art: { k: 'block', hue: 90, sat: 8, li: 22, h: 16, rows: 1, sign: 'NVIDIA', signBg: '#76b900', signFg: '#0b0b0b', hp: 7 } },
  nvrobot:  { name: '엔비디아 로보틱스 연구소', icon: '🦾', w: 3, h: 2, cost: 38000, upkeep: 640, revenue: 7000, jobs: 150, power: 90, water: 18, unlock: 6000, desc: '일자리 150 · 월 매출 ₩7,000', art: { k: 'block', hue: 90, sat: 8, li: 26, h: 26, rows: 2, top: 'dome', sign: 'NVIDIA', signBg: '#76b900', signFg: '#0b0b0b', hp: 10 } },
  nvcampus: { name: '엔비디아 엔데버 캠퍼스', icon: '💚', w: 4, h: 3, cost: 95000, upkeep: 1500, revenue: 18000, jobs: 380, power: 160, water: 45, unlock: 25000, desc: '일자리 380 · 월 매출 ₩18,000', art: { k: 'block', hue: 95, sat: 12, li: 20, h: 36, rows: 3, top: 'gable', sign: 'NVIDIA', signBg: '#76b900', signFg: '#0b0b0b', hp: 13 } },
  gstartup: { name: '구글 스타트업 캠퍼스', icon: '🚀', w: 2, h: 2, cost: 15000, upkeep: 260, revenue: 2800, jobs: 110, power: 30, water: 12, unlock: 2500, desc: '일자리 110 · 월 매출 ₩2,800', art: { k: 'block', hue: 45, sat: 60, li: 74, h: 28, rows: 3, top: 'unit', sign: 'Google', signBg: '#ffffff', signFg: '#4285f4', hp: 9 } },
  deepmind: { name: '구글 딥마인드 연구소', icon: '🧬', w: 2, h: 2, cost: 42000, upkeep: 700, revenue: 8000, jobs: 120, power: 130, water: 20, unlock: 6000, desc: '일자리 120 · 월 매출 ₩8,000 · 전력 소비 큼', art: { k: 'block', hue: 220, sat: 25, li: 40, h: 64, rows: 7, wz: 6, top: 'antenna', sign: 'DeepMind', signBg: '#1a73e8', hp: 9 } },
  waymo:    { name: '웨이모 자율주행 차고지', icon: '🚕', w: 3, h: 2, cost: 30000, upkeep: 500, revenue: 5600, jobs: 90, power: 60, water: 10, unlock: 6000, desc: '일자리 90 · 월 매출 ₩5,600', art: { k: 'block', hue: 180, sat: 30, li: 82, h: 16, rows: 1, top: 'unit', sign: 'WAYMO', signBg: '#00a896', hp: 9 } },
  gquantum: { name: '구글 퀀텀 AI 연구소', icon: '⚛️', w: 3, h: 3, cost: 90000, upkeep: 1400, revenue: 17000, jobs: 160, power: 200, water: 60, unlock: 25000, desc: '월 매출 ₩17,000 · 전력·물 대량 소비', art: { k: 'block', hue: 210, sat: 18, li: 88, h: 32, rows: 3, top: 'dome', sign: 'Google Quantum AI', signBg: '#ffffff', signFg: '#4285f4', hp: 12 } },
  msstore:  { name: '마이크로소프트 스토어', icon: '🛍️', w: 1, h: 1, cost: 3200, upkeep: 50, revenue: 500, jobs: 14, power: 5, water: 2, unlock: 1000, desc: '일자리 14 · 월 매출 ₩500', art: { k: 'block', hue: 205, sat: 20, li: 86, h: 18, rows: 2, sign: 'Microsoft', signBg: '#f3f3f3', signFg: '#5e5e5e', hp: 7 } },
  xbox:     { name: '엑스박스 게임 스튜디오', icon: '🕹️', w: 2, h: 2, cost: 17000, upkeep: 290, revenue: 3200, jobs: 130, power: 40, water: 12, unlock: 2500, desc: '일자리 130 · 월 매출 ₩3,200', art: { k: 'block', hue: 110, sat: 45, li: 34, h: 30, rows: 3, top: 'unit', sign: 'XBOX', signBg: '#107c10', hp: 9 } },
  msresearch: { name: '마이크로소프트 리서치', icon: '🔭', w: 3, h: 2, cost: 40000, upkeep: 660, revenue: 7400, jobs: 170, power: 80, water: 20, unlock: 6000, desc: '일자리 170 · 월 매출 ₩7,400', art: { k: 'block', hue: 200, sat: 22, li: 78, h: 34, rows: 3, top: 'dome', sign: 'Microsoft Research', signBg: '#f3f3f3', signFg: '#5e5e5e', hp: 10 } },
  azureai:  { name: 'Azure AI 슈퍼컴퓨터', icon: '🌩️', w: 4, h: 3, cost: 100000, upkeep: 1600, revenue: 19000, jobs: 140, power: 420, water: 110, unlock: 25000, desc: '월 매출 ₩19,000 · 전력·물 초대량 소비', art: { k: 'block', hue: 205, sat: 40, li: 36, h: 26, rows: 1, top: 'unit', sign: 'AZURE AI', signBg: '#0078d4', hp: 12, stack: 14 } },
  oaidev:   { name: 'OpenAI 데브데이 컨벤션홀', icon: '🎤', w: 3, h: 2, cost: 28000, upkeep: 460, revenue: 5200, jobs: 80, power: 45, water: 15, unlock: 6000, desc: '일자리 80 · 월 매출 ₩5,200', art: { k: 'block', hue: 0, sat: 0, li: 92, h: 22, rows: 1, top: 'dome', sign: 'OpenAI DevDay', signBg: '#111111', hp: 10 } },
  oaidesign:{ name: 'OpenAI 디바이스 디자인 스튜디오', icon: '✏️', w: 2, h: 2, cost: 30000, upkeep: 500, revenue: 5600, jobs: 90, power: 40, water: 12, unlock: 6000, desc: '일자리 90 · 월 매출 ₩5,600', art: { k: 'block', hue: 35, sat: 10, li: 86, h: 24, rows: 2, top: 'gable', sign: 'OpenAI', signBg: '#111111', hp: 9 } },
  oaidc:    { name: 'OpenAI 데이터센터', icon: '🧊', w: 3, h: 3, cost: 70000, upkeep: 1120, revenue: 13500, jobs: 90, power: 300, water: 80, unlock: 12000, desc: '월 매출 ₩13,500 · 전력·물 대량 소비', art: { k: 'block', hue: 0, sat: 0, li: 34, h: 24, rows: 1, top: 'unit', sign: 'OpenAI', signBg: '#f5f5f5', signFg: '#111', hp: 11, stack: 12 } },
  tservice: { name: '테슬라 서비스센터', icon: '🔧', w: 1, h: 1, cost: 2400, upkeep: 36, revenue: 360, jobs: 12, power: 5, water: 2, unlock: 400, desc: '일자리 12 · 월 매출 ₩360', art: { k: 'block', hue: 0, sat: 0, li: 90, h: 14, rows: 1, top: 'gable', sign: 'TESLA', signBg: '#cc0000', hp: 6 } },
  megapack: { name: '테슬라 메가팩 에너지 저장소', icon: '🔋', w: 2, h: 2, cost: 9000, upkeep: 120, powerOut: 700, jobs: 6, unlock: 2500, desc: '청정 전력 700 · 배터리 저장 단지', art: { k: 'block', hue: 0, sat: 0, li: 94, h: 10, rows: 1, top: 'unit', sign: 'MEGAPACK', signBg: '#cc0000', hp: 7 } },
  optimus:  { name: '테슬라 옵티머스 로봇 공장', icon: '🤖', w: 3, h: 3, cost: 60000, upkeep: 960, revenue: 11500, jobs: 300, power: 120, water: 40, pol: 8, polR: 5, unlock: 12000, desc: '일자리 300 · 월 매출 ₩11,500 · 약한 오염', art: { k: 'block', hue: 0, sat: 0, li: 30, h: 30, rows: 2, top: 'unit', sign: 'TESLA OPTIMUS', signBg: '#cc0000', hp: 11, stack: 18 } },
  dojo:     { name: '테슬라 도조 AI 슈퍼컴퓨터', icon: '🥋', w: 3, h: 2, cost: 64000, upkeep: 1000, revenue: 12500, jobs: 80, power: 300, water: 70, unlock: 12000, desc: '월 매출 ₩12,500 · 전력·물 대량 소비', art: { k: 'block', hue: 0, sat: 0, li: 22, h: 24, rows: 1, top: 'unit', sign: 'TESLA DOJO', signBg: '#cc0000', hp: 10, stack: 10 } },
  // ───────── 6차 추가: 생활 (26종) — 한국 도시에 흔한 건물. 값은 크기·해금이 비슷한 옛 건물 사이로 맞췄다 ─────────
  senior: { name: '경로당', icon: '👵', w: 1, h: 1, cost: 800, upkeep: 18, cover: 'park', radius: 4, jobs: 2, power: 1, water: 1, unlock: 100, desc: '소범위 지가 상승', art: { k: 'block', hue: 12, sat: 38, li: 46, h: 10, rows: 1, top: 'gable' } },
  cafe: { name: '카페', icon: '☕', w: 1, h: 1, cost: 1300, upkeep: 24, revenue: 300, jobs: 7, power: 3, water: 2, unlock: 100, desc: '일자리 7 · 월 매출 ₩300', art: { k: 'block', hue: 26, sat: 36, li: 50, h: 16, rows: 2, sign: '카페', signBg: '#3a2a20', hp: 6 } },
  oneroom: { name: '원룸', icon: '🚪', w: 1, h: 1, cost: 3800, upkeep: 24, jobs: 0, power: 3, water: 3, apt: { pop: [0, 26, 40, 56, 75, 96] }, unlock: 100, desc: '주거 · 주민 26~96명 (Lv.1~5) · 1층은 주차장', art: { k: 'apt', h: 20, hl: 7, hue: 30, sat: 16, li: 74, rh: 14, rs: 40, rl: 46 } },
  futsal: { name: '풋살장', icon: '🥅', w: 1, h: 1, cost: 1000, upkeep: 20, cover: 'park', radius: 4, revenue: 80, jobs: 2, power: 2, unlock: 100, desc: '소범위 지가 상승 · 월 매출 ₩80', art: { k: 'garden', hue: 130, trees: 2 } },
  carwash: { name: '세차장·정비소', icon: '🧽', w: 1, h: 1, cost: 1600, upkeep: 30, revenue: 340, jobs: 6, power: 3, water: 6, unlock: 400, desc: '일자리 6 · 월 매출 ₩340', art: { k: 'block', hue: 205, sat: 40, li: 60, h: 12, rows: 1, sign: '세차', signBg: '#1f6fd1', hp: 6 } },
  sauna: { name: '목욕탕', icon: '♨️', w: 1, h: 1, cost: 2300, upkeep: 45, revenue: 440, jobs: 10, power: 6, water: 14, unlock: 400, desc: '일자리 10 · 월 매출 ₩440', art: { k: 'block', hue: 14, sat: 28, li: 62, h: 23, rows: 3, top: 'unit', sign: '목욕탕', signBg: '#c0392b', hp: 6 } },
  church: { name: '교회', icon: '⛪', w: 1, h: 1, cost: 1600, upkeep: 28, cover: 'park', radius: 6, jobs: 4, power: 2, water: 1, unlock: 400, desc: '소범위 지가 상승', art: { k: 'block', hue: 12, sat: 38, li: 44, h: 20, rows: 1, top: 'gable' } },
  academy: { name: '학원', icon: '✏️', w: 1, h: 1, cost: 2400, upkeep: 60, cover: 'edu', radius: 6, revenue: 200, jobs: 16, power: 6, water: 2, unlock: 400, desc: '교육 · 소범위(6) · 월 매출 ₩200', art: { k: 'block', hue: 38, sat: 16, li: 78, h: 38, rows: 5, top: 'unit', sign: '학원', signBg: '#1f5fae', hp: 6 } },
  karaoke: { name: '노래방·PC방 상가', icon: '🎤', w: 1, h: 1, cost: 2200, upkeep: 42, revenue: 430, jobs: 12, power: 9, water: 2, unlock: 400, desc: '일자리 12 · 월 매출 ₩430', art: { k: 'block', hue: 280, sat: 14, li: 40, h: 31, rows: 4, top: 'unit', sign: '노래방', signBg: '#c2185b', hp: 6 } },
  parktower: { name: '주차타워', icon: '🅿️', w: 1, h: 1, cost: 2600, upkeep: 35, revenue: 420, jobs: 2, power: 6, unlock: 400, desc: '월 매출 ₩420', art: { k: 'block', hue: 205, sat: 12, li: 78, h: 66, rows: 6, sign: 'P', signBg: '#1f6fd1', hp: 6 } },
  foodalley: { name: '먹자골목', icon: '🍢', w: 2, h: 1, cost: 3200, upkeep: 48, revenue: 680, jobs: 28, power: 7, water: 7, unlock: 400, desc: '일자리 28 · 월 매출 ₩680', art: { k: 'block', hue: 20, sat: 45, li: 60, h: 16, rows: 2, sign: '맛', signBg: '#b5281e', hp: 6 } },
  market: { name: '전통시장', icon: '🧺', w: 3, h: 2, cost: 8000, upkeep: 130, revenue: 1450, jobs: 85, power: 12, water: 10, unlock: 400, desc: '일자리 85 · 월 매출 ₩1,450', art: { k: 'block', hue: 30, sat: 34, li: 62, h: 16, rows: 1, top: 'gable', sign: '시장', signBg: '#b5281e', hp: 6 } },
  greenhouse: { name: '비닐하우스', icon: '🍅', w: 2, h: 2, cost: 2600, upkeep: 36, revenue: 400, jobs: 12, power: 3, water: 14, unlock: 100, desc: '일자리 12 · 월 매출 ₩400', art: { k: 'garden', hue: 90, trees: 2 } },
  paddy: { name: '논', icon: '🌾', w: 2, h: 2, cost: 1500, upkeep: 14, revenue: 190, jobs: 4, water: 12, unlock: 100, desc: '월 매출 ₩190 · 물을 많이 씀', art: { k: 'garden', hue: 84, trees: 1 } },
  campsite: { name: '캠핑장', icon: '🏕️', w: 2, h: 2, cost: 3600, upkeep: 50, cover: 'park', radius: 6, revenue: 420, jobs: 6, power: 2, water: 4, unlock: 400, desc: '지가 상승 · 월 매출 ₩420', art: { k: 'garden', hue: 104, trees: 8 } },
  motel: { name: '모텔', icon: '🛏️', w: 1, h: 1, cost: 2900, upkeep: 52, revenue: 540, jobs: 9, power: 6, water: 7, unlock: 1000, desc: '일자리 9 · 월 매출 ₩540', art: { k: 'block', hue: 330, sat: 18, li: 72, h: 42, rows: 5, sign: '모텔', signBg: '#c2185b', hp: 6 } },
  officetel: { name: '오피스텔', icon: '🏢', w: 1, h: 1, cost: 7000, upkeep: 45, revenue: 90, jobs: 8, power: 6, water: 6, apt: { pop: [0, 80, 120, 165, 220, 280] }, unlock: 1000, desc: '주거 + 상가 · 주민 80~280명 (Lv.1~5) · 월 매출 ₩90', art: { k: 'apt', h: 58, hl: 15, hue: 210, sat: 12, li: 82, rh: 205, rs: 40, rl: 40 } },
  cathedral: { name: '성당', icon: '🕍', w: 2, h: 2, cost: 5200, upkeep: 62, cover: 'park', radius: 10, revenue: 250, jobs: 8, power: 3, water: 3, unlock: 1000, desc: '지가 상승 · 월 매출 ₩250', art: { k: 'block', hue: 16, sat: 32, li: 50, h: 34, rows: 2, top: 'gable' } },
  wedding: { name: '결혼식장', icon: '💒', w: 2, h: 2, cost: 8200, upkeep: 150, revenue: 1600, jobs: 50, power: 22, water: 12, unlock: 1000, desc: '일자리 50 · 월 매출 ₩1,600', art: { k: 'block', hue: 38, sat: 26, li: 90, h: 30, rows: 2, top: 'dome', sign: 'WEDDING', signBg: '#b06a86', hp: 6 } },
  funeral: { name: '장례식장', icon: '🕯️', w: 2, h: 2, cost: 6800, upkeep: 120, revenue: 1350, jobs: 34, power: 12, water: 8, nuis: 8, nuisR: 4, unlock: 1000, desc: '일자리 34 · 월 매출 ₩1,350 · 주변 지가 하락', art: { k: 'block', hue: 30, sat: 8, li: 52, h: 22, rows: 2, top: 'unit', sign: '장례식장', signBg: '#23282e', hp: 6 } },
  nursing: { name: '요양병원', icon: '🩼', w: 2, h: 2, cost: 5600, upkeep: 150, cover: 'health', radius: 12, jobs: 40, power: 12, water: 12, unlock: 1000, desc: '의료 · 중소범위(12)', art: { k: 'block', hue: 42, sat: 24, li: 86, h: 36, rows: 4, top: 'unit', sign: '요양병원', signBg: '#1e7a45', hp: 6 } },
  busdepot: { name: '버스 차고지', icon: '🚍', w: 2, h: 2, cost: 5200, upkeep: 85, cover: 'transit', radius: 7, jobs: 36, power: 8, water: 6, unlock: 1000, desc: '반경 7 대중교통 · 출퇴근 차량 감소', art: { k: 'block', hue: 205, sat: 16, li: 72, h: 14, rows: 1, top: 'gable', sign: 'BUS', signBg: '#1e7a45', hp: 6 } },
  fishmarket: { name: '수산시장', icon: '🐟', w: 3, h: 2, cost: 10500, upkeep: 165, revenue: 1950, jobs: 95, power: 20, water: 30, nearWater: true, unlock: 1000, desc: '물가 필수 · 일자리 95 · 월 매출 ₩1,950', art: { k: 'block', hue: 205, sat: 30, li: 78, h: 18, rows: 1, top: 'gable', sign: '수산시장', signBg: '#14508f', hp: 8 } },
  restarea: { name: '휴게소', icon: '🍡', w: 3, h: 2, cost: 10000, upkeep: 160, revenue: 1850, jobs: 60, power: 18, water: 16, unlock: 2500, desc: '일자리 60 · 월 매출 ₩1,850', art: { k: 'block', hue: 28, sat: 28, li: 66, h: 14, rows: 1, top: 'gable', sign: '휴게소', signBg: '#1e6b45', hp: 8 } },
  knowledge: { name: '지식산업센터', icon: '🏬', w: 2, h: 2, cost: 13000, upkeep: 270, revenue: 2750, jobs: 180, power: 44, water: 18, unlock: 2500, desc: '일자리 180 · 월 매출 ₩2,750', art: { k: 'block', hue: 210, sat: 12, li: 76, h: 70, rows: 8, top: 'unit', sign: '지식산업센터', signBg: '#24476b', hp: 7 } },
  artcenter: { name: '문화예술회관', icon: '🎻', w: 3, h: 2, cost: 14500, upkeep: 215, cover: 'park', radius: 10, revenue: 1600, jobs: 42, power: 24, water: 8, unlock: 2500, desc: '지가 상승 · 월 매출 ₩1,600', art: { k: 'block', hue: 30, sat: 16, li: 66, h: 36, rows: 2, top: 'unit', sign: 'ART', signBg: '#5a4632', hp: 8 } },
  park:   { name: '공원', icon: '🌳', w: 1, h: 1, cost: 300, upkeep: 8, cover: 'park', radius: 5, jobs: 0, unlock: 0, desc: '지가 상승 · 오염 완화' },
  plaza:  { name: '중앙 광장', icon: '⛲', w: 2, h: 2, cost: 2000, upkeep: 30, cover: 'park', radius: 9, jobs: 2, unlock: 1000, desc: '넓은 범위 지가 상승' },
};

// 도시 문제: 인구가 from 을 넘으면 처리 시설이 필요하다 (serve 합계가 모자라면 행복도·지가 하락)
export const CITY_PROBLEMS = [
  { id: 'waste', name: '쓰레기', icon: '🗑️', from: 300, fix: '쓰레기 소각장 · 재활용 센터', hap: 22, lv: 14 },
  { id: 'sewage', name: '하수', icon: '🚽', from: 500, fix: '하수처리장', hap: 18, lv: 8 },
  { id: 'grave', name: '묘지', icon: '🪦', from: 800, fix: '공공묘지', hap: 15, lv: 6 },
  { id: 'crime', name: '범죄자', icon: '⛓️', from: 1000, fix: '감옥 · 교도소', hap: 22, lv: 12 },
  { id: 'defense', name: '국가 안보', icon: '🛡️', from: 6000, fix: '국방부·군 기지 + 🎖️ 국가 창에서 무기 구매', hap: 10, lv: 4 },
];

// 저장본은 마일스톤을 '번호'로 기억한다. 단계를 끼워 넣었으므로 예전(7단계) 번호는 sim.js 에서 인구 기준으로 옮긴다
export const MILESTONES_V1 = [0, 100, 400, 1000, 2500, 6000, 12000];
export const MILESTONES = [
  { pop: 0, name: '개척지', icon: '⛺', reward: 0 },
  { pop: 50, name: '정착촌', icon: '🏕️', reward: 2000 },
  { pop: 100, name: '작은 마을', icon: '🏡', reward: 5000 },
  { pop: 250, name: '마을', icon: '🏘️', reward: 7000 },
  { pop: 400, name: '번화한 마을', icon: '🏪', reward: 10000 },
  { pop: 700, name: '읍', icon: '🏫', reward: 14000 },
  { pop: 1000, name: '소도시', icon: '🏙️', reward: 20000 },
  { pop: 1600, name: '중소도시', icon: '🚌', reward: 28000 },
  { pop: 2500, name: '도시', icon: '🌆', reward: 40000 },
  { pop: 4000, name: '중견 도시', icon: '🛣️', reward: 55000 },
  { pop: 6000, name: '대도시', icon: '🏢', reward: 80000 },
  { pop: 9000, name: '광역 도시', icon: '🚄', reward: 110000 },
  { pop: 12000, name: '메트로폴리스', icon: '🌃', reward: 150000 },
  { pop: 18000, name: '거대 도시', icon: '🏗️', reward: 200000 },
  { pop: 25000, name: '광역시', icon: '✈️', reward: 260000 },
  { pop: 35000, name: '특별시', icon: '🏛️', reward: 330000 },
  { pop: 50000, name: '수도권', icon: '🗺️', reward: 420000 },
  { pop: 75000, name: '메갈로폴리스', icon: '🌐', reward: 550000 },
  { pop: 100000, name: '세계 도시', icon: '🌍', reward: 700000 },
  { pop: 150000, name: '글로벌 허브', icon: '🛰️', reward: 900000 },
  { pop: 250000, name: '국가 수도', icon: '👑', reward: 1200000 },
  { pop: 400000, name: '초강대국 수도', icon: '🌟', reward: 1600000 },
];

// 건물 정의에서 도구 목록을 만든다
const T = (...ids) => ids.map((id) => ({ id, name: BUILDINGS[id].name, kind: 'build', b: id }));

// 도구 정의 (UI 카테고리)
export const TOOL_GROUPS = [
  { id: 'roads', name: '교통', icon: '🛣️', tools: [
    { id: 'road4', name: '골목길', icon: '🏘️', kind: 'road', road: 4, unlock: 0, desc: '1차선 · 싸지만 느리고 용량 40' },
    { id: 'road1', name: '도로', icon: '🛣️', kind: 'road', road: 1, unlock: 0, desc: '2차선 · 용량 90' },
    { id: 'road2', name: '대로', icon: '🚦', kind: 'road', road: 2, unlock: 1000, desc: '4차선 · 용량 220' },
    { id: 'road5', name: '간선도로', icon: '🛤️', kind: 'road', road: 5, unlock: 2500, desc: '6차선 · 용량 360 · 빠름' },
    { id: 'road3', name: '고속도로', icon: '🏎️', kind: 'road', road: 3, unlock: 4000, desc: '8차선 · 용량 600 · 가장 빠름 · 맵 가장자리에 닿으면 외부 연결' },
    { id: 'toll', name: '톨게이트', icon: '🚧', kind: 'toll', unlock: 4000, desc: '고속도로 위에 설치 · 지나는 차량에게 통행료 징수 (예산 창에서 요금 조절)' },
    { id: 'rail', name: '철도', icon: '🛤️', kind: 'rail', unlock: 2500, desc: '기차역끼리 또는 맵 가장자리와 이으면 역 주변 출퇴근 차량 감소 · 도로와 평면 교차 가능' },
    ...T('busterm', 'trainst', 'port', 'megaport', 'airfield', 'airport'),
  ] },
  { id: 'zones', name: '구역', icon: '🏘️', tools: [
    { id: 'zoneR', name: '주거 구역', icon: '🏠', kind: 'zone', zone: 1, unlock: 0 },
    ...T('villa', 'townhouse', 'apt', 'aptcomplex', 'highapt', 'mixeduse', 'skyapt'),
    { id: 'zoneC', name: '상업 구역', icon: '🏪', kind: 'zone', zone: 2, unlock: 0 },
    { id: 'zoneI', name: '산업 구역', icon: '🏗️', kind: 'zone', zone: 3, unlock: 0 },
    { id: 'dezone', name: '구역 해제', icon: '⬜', kind: 'zone', zone: 0, unlock: 0 },
  ] },
  { id: 'power', name: '전력', icon: '⚡', tools: T('coal', 'wind', 'solar', 'windfarm', 'biomass', 'gas', 'hydro', 'geothermal', 'incin', 'tidal', 'fuelcell', 'pumped', 'nuclear', 'fusion') },
  { id: 'water', name: '수도', icon: '💧', tools: T('pump', 'tower', 'rainwater', 'watertank', 'wplant', 'sewage', 'desal') },
  { id: 'corp', name: '기업', icon: '🏢', tools: T('mart', 'gasstation', 'restaurant', 'telecom', 'factory', 'mall', 'department', 'hypermart', 'cinema', 'office', 'hotel', 'studio', 'bank', 'techpark', 'convention', 'dc', 'hyperdc') },
  { id: 'samsung', name: '삼성', icon: '📱', tools: T('svc', 'plaza_s', 'sstore', 'phone', 'appliance', 'sdi', 'display', 'semi', 'bio', 'selec', 'slife', 'smul', 'sshosp', 'rnd', 'hq') },
  // 회사별로 묶고, 회사 안에서는 해금 순서
  { id: 'bigtech', name: '빅테크', icon: '🌐', tools: T(
    'nvlounge', 'nvlab', 'nvhq', 'nvrobot', 'nvsuper', 'nvcampus',
    'gstore', 'gstartup', 'gdc', 'deepmind', 'waymo', 'gcampus', 'gquantum',
    'msstore', 'msoffice', 'xbox', 'azure', 'msresearch', 'mscampus', 'azureai',
    'oaioffice', 'oailab', 'oaidev', 'oaidesign', 'oaidc', 'stargate',
    'supercharger', 'tservice', 'tshow', 'megapack', 'giga', 'optimus', 'dojo') },
  { id: 'industry', name: '중공업', icon: '🏗️', tools: T('logi', 'recycle', 'cement', 'chem', 'car', 'shipyard', 'steel', 'refinery') },
  { id: 'services', name: '공공', icon: '🏛️', tools: T('pcenter', 'police', 'hqpolice', 'court', 'jail', 'prison', 'fire119', 'fire', 'hqfire', 'hcenter', 'clinic', 'hospital', 'kinder', 'elem', 'middle', 'school', 'library', 'science', 'univ', 'kaist', 'community', 'post', 'cityhall') },
  { id: 'life', name: '생활', icon: '☕', tools: T('senior', 'cafe', 'oneroom', 'futsal', 'greenhouse', 'paddy', 'carwash', 'sauna', 'church', 'academy', 'karaoke', 'parktower', 'foodalley', 'market', 'campsite', 'motel', 'officetel', 'cathedral', 'wedding', 'funeral', 'nursing', 'busdepot', 'fishmarket', 'restarea', 'knowledge', 'artcenter') },
  { id: 'parks', name: '공원·관광', icon: '🌳', tools: T('park', 'playground', 'plaza', 'lakepark', 'arboretum', 'hanok', 'monument', 'cemetery', 'gym', 'botanic', 'museum', 'temple', 'aquarium', 'tvtower', 'golf', 'zoo', 'themepark', 'stadium', 'baseball') },
  { id: 'nation', name: '국가', icon: '🏛️', tools: T('presidential', 'assembly', 'govcomplex', 'supreme', 'mofa', 'embassy', 'cbank', 'nis') },
  { id: 'defense', name: '국방', icon: '🎖️', tools: T('mod', 'army', 'armybase', 'airbase', 'navalbase', 'radar', 'missilebase', 'defind', 'defrnd') },
  { id: 'bulldoze', name: '철거', icon: '🚜', tools: [
    { id: 'bulldoze', name: '철거', icon: '🚜', kind: 'bulldoze', unlock: 0 },
  ] },
];

export const SPEEDS = [0, 600, 280, 110, 12, 3, 1.2]; // ms per day (0 = 일시정지) — 4|5|6단계는 보통의 약 50|200|500배
export const START_MONEY = 30000;
export const SAVE_KEY = 'gridopolis-save-v1';
