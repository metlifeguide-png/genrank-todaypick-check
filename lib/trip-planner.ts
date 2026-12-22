// 주말 여행 자동 동선 엔진 — 순수 로직(브라우저·서버·node --test 공통).
// 규칙: 다른 파일 import 금지, enum·namespace 금지(Node 타입 제거 실행 호환).
// 흐름: 좌표 있는 후보 → 이동 수단 반경 안에 후보가 가장 많이 모이는 거점(후보 묶음) →
//       ① 숙소부터 정함(1박 2일) ② 1일차 저녁 = 그 숙소 가까이(dinnerKm) 맛집 중 거리 + AI 성향 손해가 가장 작은 곳 ③ 남은 칸(점심1·카페2 / 점심5·카페6)은
//       1→2→3→4 + 4→5→6 총 거리가 가장 짧은 조합을 전부 따져 고름(같은 동네를 두 날에 찢어 왕복하지 않게) → 구간 거리·시간·대안.
//       코스 B·C 는 앞 코스에 쓴 곳에 거리 손해를 얹어 다시 고른다. 사용자가 고른 곳(mustIncludeIds)은 반드시 넣는다.
// GenRank 점수·AI 성향(aiMode: 만장일치/네이버/글로벌)·블로그 쏠림 제외·AI 집중 핫플(2일차 10:30 오픈런)은 모두 'km 손해'로 같은 저울에 얹는다.
// 빼기(excludeIds)는 후보에서 지우고, 공유 링크 복원(restoreTrip)은 빠진 칸만 새로 채운다.
// 관광지(spot, 카카오 AT4)가 있으면 점심 → 관광지 → 카페 → 저녁 (→ 숙소 → 아점 → 관광지 → 카페) 칸을 쓴다. 없으면 예전 칸 그대로.
// 식사 칸 규칙(거리 손해로 처리 → 후보가 모자랄 때만 어김): 저녁 전용(포차·횟집·고기…)은 낮 칸 금지 · 낮 선호(순두부·칼국수…)는 낮 칸 우선 ·
//       같은 메뉴군(순두부·국수·회/해산물…)은 코스에 한 번만. 관광지도 같은 유형(해변/시장·문화명소)은 한 번만(spotPenalty).
// 역주행 방지: A → B → A 꺾임(turnKm)은 거리 손해로 얹고, 2일차 마무리 카페는 직전 장소 가까이(finaleOk)만 — 없으면 칸을 뺀다.
// 같은 장소 중복 방지: id 가 달라도 이름(normName)이 같으면 한 번만(맛집 '강릉 중앙시장' · 관광지 '강릉중앙시장').

export type Mode = 'car' | 'transit' | 'walk';
export type Kind = 'dining' | 'cafe' | 'stay' | 'spot';
export type Days = 1 | 2;
export type Variant = 0 | 1 | 2;
export type StayType = 'hotel' | 'pension' | 'camp' | 'custom';

export const STAY_TYPES: Record<StayType, { label: string }> = {
  hotel: { label: '호텔·리조트' },
  pension: { label: '펜션·풀빌라' },
  camp: { label: '캠핑·글램핑' },
  custom: { label: '내 숙소 입력' },
};
export const STAY_TYPE_KEYS = Object.keys(STAY_TYPES) as StayType[];
/** 숙소 예산(호텔·펜션일 때만): 1박 객실 요금 참고 범위(원, max null = 상한 없음). 카카오 검색어는 lib/trip-info.ts stayQueries. */
export type StayBudget = 'budget' | 'mid' | 'luxury';
export const STAY_BUDGETS: Record<StayBudget, { label: string; desc: string; min: number; max: number | null }> = {
  budget: { label: '가성비', desc: '~10만 원 · 잠만 자는 실속형', min: 60000, max: 100000 },
  mid: { label: '적당', desc: '10~20만 원', min: 100000, max: 200000 },
  luxury: { label: '호캉스', desc: '20만 원 이상', min: 200000, max: null },
};
export const STAY_BUDGET_KEYS = Object.keys(STAY_BUDGETS) as StayBudget[];
/** AI 성향별 코스: 어느 AI 묶음의 추천을 앞세울지. */
export type AiMode = 'consensus' | 'naver' | 'global';
export const AI_MODES: Record<AiMode, { label: string; desc: string }> = {
  consensus: { label: '6대 AI 만장일치', desc: '여러 AI가 함께 추천한 곳 우선' },
  naver: { label: '네이버 AI 로컬', desc: '네이버 AI 브리핑·AI탭 추천 우선' },
  global: { label: '글로벌 AI 대표', desc: 'ChatGPT·Claude·Gemini·구글 추천 우선' },
};
export const AI_MODE_KEYS = Object.keys(AI_MODES) as AiMode[];
/** 1일차 저녁이 숙소에서 이 거리(직선) 안이면 '숙소 근처' 표시. */
export const NEAR_STAY_KM = 2;

/** 추천 이유가 '(초당동)'처럼 괄호·기호를 빼면 8자 이하인 잘린 조각이면 true(→ 기본 문장으로 바꾼다). */
export function isStubReason(reason: string): boolean {
  return (reason || '').replace(/[\s()[\]{}<>·.,!?~'"「」『』\-]/g, '').length <= 8;
}

/**
 * finaleKm: 2일차 마무리 카페는 직전 장소에서 이 길 거리(km) 안만 — 없으면 그 칸을 빼고 직전 장소에서 귀가.
 * dinnerKm: 1일차 저녁은 숙소에서 이 길 거리(km) 안 맛집 중에서 AI 성향까지 따져 고른다(안에 없을 때만 전체에서).
 */
export const MODES: Record<Mode, { label: string; radiusKm: number; kmh: number; finaleKm: number; dinnerKm: number }> = {
  car: { label: '자가용', radiusKm: 18, kmh: 32, finaleKm: 2.5, dinnerKm: 4 },
  transit: { label: '대중교통', radiusKm: 9, kmh: 18, finaleKm: 1.8, dinnerKm: 2.5 },
  walk: { label: '도보', radiusKm: 2.8, kmh: 4.5, finaleKm: 1.0, dinnerKm: 1.0 },
};
export const MODE_KEYS = Object.keys(MODES) as Mode[];
/** 직선(하버사인) 거리를 실제 길 거리로 늘리는 보정계수. */
export const ROAD_FACTOR = 1.25;

export type TripPlace = {
  id: string; name: string; kind: Kind;
  lat: number | null; lng: number | null;
  /** kakao: 카카오 로컬 실제 좌표 · approx: 지역 중심 근처 대략 위치(카카오 미연결) */
  coord: 'kakao' | 'approx' | 'none';
  address: string; phone: string; placeUrl: string;
  ais: string[]; aiTotal: number; reason: string;
  /** AI별 실제 추천 이유 원문(최대 3개). 카드의 '왜 추천했나 보기'. */
  aiReasons?: { ai: string; text: string }[];
  mentions4w: number; sourceKinds: number; score: number;
  /** 카카오 category_name 끝 칸(칼국수·커피전문점·해수욕장) · categoryLabel = 맨 앞 칸 뺀 나머지(한식 · 칼국수). 카카오 미연결이면 없음. */
  subCategory?: string; categoryLabel?: string;
  /** 인용 출처 중 네이버 블로그 비중이 높음(lib/insights.ts sourceMix 'blog-heavy'). */
  blogBias?: boolean;
};

/**
 * meal: 식사 칸의 낮(점심·아점)/밤(저녁) 구분. peak: 12시 점심(붐비는 때) · openRun: 2일차 10:30 아점(문 열 때).
 * finale: 2일차 마지막 카페 — 직전 장소 가까이(MODES.finaleKm)에 되돌아가지 않는 후보만. 없으면 칸을 빼고 직전 장소에서 귀가.
 */
export type Slot = { day: 1 | 2; time: string; label: string; kind: Kind; meal?: 'day' | 'night'; peak?: boolean; openRun?: boolean; finale?: boolean };

// 관광지 후보가 없을 때(카카오 키 없음 등): 예전 칸 그대로.
const D1: Slot[] = [
  { day: 1, time: '12:00', label: '점심', kind: 'dining', meal: 'day', peak: true },
  { day: 1, time: '14:30', label: '카페', kind: 'cafe' },
  { day: 1, time: '18:30', label: '저녁', kind: 'dining', meal: 'night' },
];
const STAY: Slot = { day: 1, time: '21:00', label: '숙소·캠핑', kind: 'stay' };
const D2: Slot[] = [
  { day: 2, time: '11:30', label: '점심', kind: 'dining', meal: 'day' },
  { day: 2, time: '14:00', label: '카페', kind: 'cafe', finale: true },
];
// 관광지 후보가 있을 때: 진짜 여행 일정(당일 4스톱 · 1박 2일 8스톱).
const D1S: Slot[] = [
  { day: 1, time: '12:00', label: '점심', kind: 'dining', meal: 'day', peak: true },
  { day: 1, time: '14:00', label: '관광지', kind: 'spot' }, // 바다일 수도, 시장·문화명소일 수도(spotPenalty 로 두 날 유형이 갈림)
  { day: 1, time: '16:00', label: '카페', kind: 'cafe' },
  { day: 1, time: '18:30', label: '저녁', kind: 'dining', meal: 'night' },
];
const D2S: Slot[] = [
  { day: 2, time: '10:30', label: '아점', kind: 'dining', meal: 'day', openRun: true },
  { day: 2, time: '12:30', label: '관광지·산책', kind: 'spot' },
  { day: 2, time: '14:30', label: '마무리 카페', kind: 'cafe', finale: true },
];

/** 일정 칸. 1박 2일인데 숙소 후보가 없으면 숙소 칸만 뺀다. 관광지 후보가 있으면 관광지 칸이 든 일정. */
export function slotsFor(days: Days, hasStay = true, hasSpot = false): Slot[] {
  const [a, b] = hasSpot ? [D1S, D2S] : [D1, D2];
  return days === 1 ? a : [...a, ...(hasStay ? [STAY] : []), ...b];
}

// ---------- 식사 칸 규칙(메뉴군·낮/밤) ----------
const NIGHT_ONLY = /포장마차|포차|술집|이자카야|호프|와인바|펍|곱창|막창|대창|삼겹살|갈비(?!탕)|소고기|횟집|활어|대게|킹크랩|조개구이|생선찜|회센터/;
const DAY_PREF = /순두부|칼국수|장칼국수|막국수|국밥|해장국|국수|비빔밥|덮밥|초밥|돈까스|돈가스|파스타|브런치|백반|곰탕|설렁탕|냉면|만두/;
/** 메뉴군: 앞에 있는 것부터 본다(짬뽕순두부 → 순두부, 막국수 → 막국수·냉면, 조개구이 → 회·해산물). */
const MENU_GROUPS: { id: string; re: RegExp }[] = [
  { id: '순두부', re: /순두부/ },
  { id: '막국수·냉면', re: /막국수|냉면|밀면/ },
  { id: '칼국수·국수', re: /칼국수|장칼|국수|우동|소바/ },
  { id: '회·해산물·게', re: /횟집|회센터|활어|물회|생선회|모둠회|대게|킹크랩|홍게|게장|해산물|해물|조개|전복|문어|오징어|섭국/ },
  { id: '생선찜·조림', re: /생선|조림|코다리|가자미|아귀|아구/ },
  { id: '고기·갈비·곱창', re: /고기|갈비|곱창|막창|대창|삼겹|한우|돼지|숯불|불고기|족발|보쌈/ },
  { id: '중식', re: /짬뽕|짜장|중식|중화|반점|마라|탕수육|딤섬/ },
  { id: '양식·파스타', re: /파스타|피자|스테이크|양식|브런치|리조또|버거|비스트로/ },
  { id: '일식·초밥', re: /초밥|스시|일식|돈까스|돈가스|돈카츠|라멘|오마카세|이자카야|덮밥|규동|텐동/ },
];
const mealText = (p: TripPlace) => `${p.name} ${p.reason || ''}`;
/** 식당 메뉴군(이름 → 카카오 세부 업종 → 추천 이유 순). 모르면 null. */
export function menuGroupOf(p: TripPlace): string | null {
  if (p.kind !== 'dining') return null;
  for (const t of [p.name, p.subCategory || '', p.reason || '']) for (const g of MENU_GROUPS) if (g.re.test(t)) return g.id;
  return null;
}

// ---------- 관광지 유형(바다만 두 번 가지 않게) ----------
export type SpotType = 'beach' | 'culture_market';
const BEACH = /해수욕장|해변|바다|해안|비치|beach|포구|등대|해맞이|일출|방파제|항구|해상|모래사장/i;
/** 관광지 유형: 이름·카카오 세부 업종에 바다 낱말이 있으면 beach, 아니면 시장·문화·명소(culture_market). 관광지가 아니면 null. */
export function spotTypeOf(p: TripPlace): SpotType | null {
  if (p.kind !== 'spot') return null;
  return BEACH.test(`${p.name} ${p.subCategory || ''} ${p.categoryLabel || ''}`) ? 'beach' : 'culture_market';
}
const SAME_SPOT_KM = 500; // 이미 코스에 든 관광지 유형 = 다른 유형 후보가 없을 때만
/** 관광지 칸 손해(km): 코스에 이미 같은 유형(해변 → 해변)이 있으면 SAME_SPOT_KM. */
export function spotPenalty(slot: Slot, p: TripPlace, usedSpotTypes: (SpotType | null)[]): number {
  if (p.kind !== 'spot' || slot.kind !== 'spot') return 0;
  return usedSpotTypes.includes(spotTypeOf(p)) ? SAME_SPOT_KM : 0;
}
/** 저녁 전용(포차·횟집·고기…). 이름에 낮 메뉴(국밥 등)가 있으면 저녁 전용이 아니다(소고기국밥). */
export function isNightOnly(p: TripPlace): boolean {
  return p.kind === 'dining' && NIGHT_ONLY.test(mealText(p)) && !DAY_PREF.test(p.name);
}
export function isDayPreferred(p: TripPlace): boolean {
  return p.kind === 'dining' && DAY_PREF.test(mealText(p)) && !isNightOnly(p);
}
const NIGHT_IN_DAY_KM = 1000; // 낮 칸에 저녁 전용 = 다른 후보가 하나도 없을 때만
const SAME_MENU_KM = 500; // 이미 코스에 든 메뉴군 = 후보가 모자랄 때만
const DAY_NOT_PREF_KM = 2; // 낮 칸에 낮 선호 메뉴가 아니면 이만큼 먼 것으로 친다(낮 선호 우선)
/** 이 칸에 이 식당을 넣을 때 손해(km). usedMenus = 이미 코스에 든 다른 식당의 메뉴군. 항상 0 이상. */
export function mealPenalty(slot: Slot, p: TripPlace, usedMenus: (string | null)[]): number {
  if (p.kind !== 'dining' || slot.kind !== 'dining') return 0;
  let c = 0;
  if (slot.meal === 'day') c += isNightOnly(p) ? NIGHT_IN_DAY_KM : isDayPreferred(p) ? 0 : DAY_NOT_PREF_KM;
  const g = menuGroupOf(p);
  if (g && usedMenus.includes(g)) c += SAME_MENU_KM;
  return c;
}
/** 이만큼 이상 손해면 '어긴 자리'(낮 칸 저녁 전용 · 메뉴·관광지 유형 중복) — 바꾸기 대안에서 뺀다. */
const HARD_KM = Math.min(SAME_MENU_KM, SAME_SPOT_KM);

// ---------- GenRank 데이터 → km 손해(같은 저울) ----------
const SCORE_KM = 0.015; // GenRank 점수 1점 = 15m → 100점 차이 = 1.5km
/** GenRank 점수 손해(km): (100 − 점수) × 0.015. 점수는 0~100으로 자른다. */
export function scoreCost(p: TripPlace): number {
  return (100 - Math.min(Math.max(p.score, 0), 100)) * SCORE_KM;
}
const AI_GROUPS: Record<AiMode, string[]> = {
  consensus: ['ChatGPT', '네이버 AI 브리핑', '네이버 AI탭', 'Claude', 'Gemini', '구글 AI 개요'],
  naver: ['네이버 AI 브리핑', '네이버 AI탭'],
  global: ['ChatGPT', 'Claude', 'Gemini', '구글 AI 개요'],
};
// 예전(최대 3km)엔 2~3km 가까운 것만으로 그 모드 AI가 0곳 추천한 곳이 그대로 뽑혀 세 모드 코스가 같아졌다.
const AI_MODE_KM = 6; // 그 모드 AI 묶음 중 추천하지 않은 비율 × 6km
const AI_ZERO_KM = 4; // 그 모드 AI가 한 곳도 추천하지 않았으면 4km 더(합 10km) — 그런 곳은 후보가 모자랄 때만
/** AI 추천 집계 대상(맛집·카페)만 AI 성향·블로그 쏠림을 따진다. 숙소·관광지(카카오 검색)는 0. */
const aiRated = (p: TripPlace) => p.kind === 'dining' || p.kind === 'cafe';
/**
 * AI 성향 손해(km, 0~10): 6 × (그 모드 AI 묶음 중 추천하지 않은 비율) + (한 곳도 추천 안 했으면 4).
 * 예) 네이버 모드: 네이버 2곳 0 · 1곳 3 · 0곳 10 / 만장일치: 6곳 0 · 4곳 2 · 2곳 4. 후보가 모자라면 손해를 안고 들어온다(칸을 비우지 않음).
 */
export function aiModePenalty(p: TripPlace, mode?: AiMode): number {
  if (!mode || !aiRated(p)) return 0;
  const group = AI_GROUPS[mode];
  const hit = p.ais.filter((a) => group.includes(a)).length;
  return AI_MODE_KM * (1 - hit / group.length) + (hit === 0 ? AI_ZERO_KM : 0);
}
const BLOG_KM = 3;
/** 블로그 쏠림: 네이버 블로그 비중 높음(blogBias) 또는 출처가 1종 이하. */
export function isBlogSkewed(p: TripPlace): boolean {
  return aiRated(p) && (!!p.blogBias || p.sourceKinds <= 1);
}
/** AI 집중 핫플(웨이팅 예보 — 가설): 추천 AI 4곳 이상, 또는 3곳 이상 + 4주 언급 12번 이상. */
export function isAiHot(p: TripPlace): boolean {
  return p.kind === 'dining' && (p.ais.length >= 4 || (p.ais.length >= 3 && p.mentions4w >= 12));
}
const HOT_OPENRUN_KM = 1; // 핫플을 2일차 10:30 아점에 두면 1km 가까운 것으로 친다(가산)
const HOT_PEAK_KM = 0.5; // 핫플을 12시 점심에 두면 0.5km 먼 것으로 친다(소폭 감점)
/** 핫플 칸 손익(km): 아점(오픈런) −1 · 12시 점심 +0.5 · 그 밖 0. */
export function hotCost(slot: Slot, p: TripPlace): number {
  if (slot.kind !== 'dining' || !isAiHot(p)) return 0;
  return slot.openRun ? -HOT_OPENRUN_KM : slot.peak ? HOT_PEAK_KM : 0;
}
/** 카드·일정표 뱃지: 'openrun' = 핫플이 아점 칸(오픈런 추천) · 'hot' = 다른 칸의 핫플 · null. */
export function waitForecast(stop: Slot & { place: TripPlace }): 'openrun' | 'hot' | null {
  if (!isAiHot(stop.place)) return null;
  return stop.openRun ? 'openrun' : 'hot';
}

// ---------- 거리·시간 ----------
type LL = { lat: number; lng: number };
export function haversineKm(a: LL, b: LL): number {
  const R = 6371, rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export function hasCoord(p: { lat: number | null; lng: number | null }): p is { lat: number; lng: number } {
  return typeof p.lat === 'number' && typeof p.lng === 'number' && Number.isFinite(p.lat) && Number.isFinite(p.lng);
}
/** 구간: 길 거리(km, 소수 첫째) · 예상 분(올림, 최소 1). 좌표가 없으면 null. */
export function legOf(a: TripPlace, b: TripPlace, mode: Mode): { km: number; min: number } | null {
  if (!hasCoord(a) || !hasCoord(b)) return null;
  const km = haversineKm(a, b) * ROAD_FACTOR;
  return { km: Math.round(km * 10) / 10, min: Math.max(1, Math.ceil((km / MODES[mode].kmh) * 60)) };
}
function roadKm(a: TripPlace, b: TripPlace): number {
  return hasCoord(a) && hasCoord(b) ? haversineKm(a, b) * ROAD_FACTOR : 0;
}
function routeKm(route: TripPlace[]): number {
  let s = 0;
  for (let i = 1; i < route.length; i++) s += roadKm(route[i - 1], route[i]);
  return s;
}
/**
 * 방향 꺾임(U턴) 손해(km): a → b → c 에서 c 가 a 쪽으로 되돌아온 만큼 = max(0, min(ab, bc) − ac).
 * 직진·직각·60° 꺾임은 0, A → B → A 왕복은 AB 만큼. 좌표가 없으면 0.
 */
export function turnKm(a: TripPlace | undefined, b: TripPlace | undefined, c: TripPlace): number {
  if (!a || !b || !hasCoord(a) || !hasCoord(b) || !hasCoord(c)) return 0;
  return Math.max(0, Math.min(roadKm(a, b), roadKm(b, c)) - roadKm(a, c));
}
const BACK_NEAR_KM = 1.5; // 이 안으로 다시 오면 '같은 곳'
const BACK_AWAY_KM = 3; // 그 사이에 이만큼 떠났다가
/** 되돌아감: p 가 앞에서 들른 곳(바로 앞 제외, 직선 1.5km 안)으로, 그 사이 3km 넘게 떠났다가 다시 온 곳이면 true. 좌표 없으면 false. */
export function returnsBack(route: TripPlace[], p: TripPlace): boolean {
  if (!hasCoord(p)) return false;
  return route.slice(0, -1).some((pj, j) => hasCoord(pj) && haversineKm(pj, p) <= BACK_NEAR_KM
    && route.slice(j + 1).some((pk) => hasCoord(pk) && haversineKm(pj, pk) >= BACK_AWAY_KM));
}
/** 2일차 마무리 카페 후보: 직전 장소에서 길 거리 MODES.finaleKm 안 · 되돌아감 아님. 좌표가 없으면 판단하지 않고 허용. */
export function finaleOk(route: TripPlace[], p: TripPlace, mode: Mode): boolean {
  const prev = route[route.length - 1];
  if (!prev || !hasCoord(prev) || !hasCoord(p)) return true;
  return roadKm(prev, p) <= MODES[mode].finaleKm && !returnsBack(route, p);
}

// ---------- 거점 ----------
/** 반경 안 후보가 가장 많은 장소(같으면 반경 안 점수 합이 큰 곳). 좌표가 하나도 없으면 null. */
export function pickHub(places: TripPlace[], mode: Mode): TripPlace | null {
  const geo = places.filter(hasCoord);
  let best: { p: TripPlace; n: number; s: number } | null = null;
  for (const p of geo) {
    const near = geo.filter((q) => haversineKm(p as LL, q as LL) <= MODES[mode].radiusKm);
    const n = near.length, s = near.reduce((t, q) => t + q.score, 0);
    if (!best || n > best.n || (n === best.n && s > best.s)) best = { p, n, s };
  }
  return best ? best.p : null;
}
export function withinRadius(places: TripPlace[], hub: LL, mode: Mode): TripPlace[] {
  return places.filter((p) => hasCoord(p) && haversineKm(hub, p) <= MODES[mode].radiusKm);
}

// ---------- 동선 ----------
export type Stop = Slot & { place: TripPlace; leg: { km: number; min: number } | null; alternatives: (TripPlace & { km: number | null })[]; nearStay: boolean };
/** skippedFinale: 마무리 카페 칸을 뺐음(직전 장소 가까이에 되돌아가지 않는 카페 후보가 없어서). */
export type TripPlan = { days: Days; mode: Mode; hub: TripPlace | null; stops: Stop[]; totalKm: number; totalMin: number; outOfRange: number; skippedFinale?: boolean };

const byScore = (a: TripPlace, b: TripPlace) => b.score - a.score || a.name.localeCompare(b.name, 'ko');

/**
 * 같은 장소 판별용 이름: 빈칸·문장부호·기호를 빼고 소문자로('강릉 중앙시장' = '강릉중앙시장').
 * 맛집(GenRank)과 관광지(카카오)는 id 가 달라, id 만 보면 같은 곳이 두 칸에 들어간다 → 이름으로도 막는다.
 */
export function normName(name: string): string {
  return (name || '').replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase();
}
/** 이미 쓴 이름과 겹치지 않는 후보만. 고른 곳(keep)은 늘 남기고, 남는 후보가 하나도 없을 때만 그대로 둔다. */
function freshNames(pool: TripPlace[], taken: TripPlace[], keep: (p: TripPlace) => boolean = () => false): TripPlace[] {
  const names = new Set(taken.map((p) => normName(p.name)));
  const fresh = pool.filter((p) => keep(p) || !names.has(normName(p.name)));
  return fresh.length ? fresh : pool;
}

/** 같은 종류 후보 목록: 반경 안(선호 손해 → 점수 순) 먼저, 모자라면 거점에서 가까운 반경 밖, 좌표 없는 곳은 맨 뒤. */
function candidates(places: TripPlace[], kind: Kind, hub: TripPlace | null, mode: Mode, prefer: (p: TripPlace) => number): TripPlace[] {
  const mine = places.filter((p) => p.kind === kind);
  const order = (a: TripPlace, b: TripPlace) => prefer(a) - prefer(b) || byScore(a, b);
  if (!hub || !hasCoord(hub)) return [...mine].sort(order);
  const inR = withinRadius(mine, hub, mode).sort(order);
  const ids = new Set(inR.map((p) => p.id));
  const outR = mine.filter((p) => !ids.has(p.id) && hasCoord(p)).sort((a, b) => haversineKm(hub, a as LL) - haversineKm(hub, b as LL));
  return [...inR, ...outR, ...mine.filter((p) => !hasCoord(p)).sort(order)];
}

// ---------- 조합 최적화(숙소 앵커 + 무왕복) ----------
const NO_COORD_KM = 50; // 좌표 없는 곳은 사실상 마지막 수단
const REUSE_KM = 4; // 코스 B·C: 앞 코스에 쓴 곳을 다시 쓰면 이만큼 먼 것으로 친다
const POOL_EXTRA = 5; // 종류별 후보 = 칸 수 + 5
const TURN_W = 1; // U턴(turnKm) 1km = 1km 먼 것으로 친다
// 마무리 카페 칸을 뺀 경로의 손해. 직전 장소 가까이에 맞는 카페가 없을 때만 빼며, 카페를 살리려고 다른 날에
// A → B → A 왕복(먼 구간 2번 + U턴)을 만드는 것보다는 싸고, 1~2km 비켜 가 카페를 넣는 것보다는 비싸게 둔다.
const FINALE_SKIP_KM = 6;

/** prefer: AI 성향·블로그 쏠림 손해(km) — 후보 순서와 경로 비용에 같이 쓴다. */
type Ctx = { slots: Slot[]; pools: Record<Kind, TripPlace[]>; must: Set<string>; hub: TripPlace | null; mode: Mode; prefer: (p: TripPlace) => number };

/** 후보 개수만큼만 칸을 채운다(모자란 종류는 뒤 칸부터 비움 — 예전 동작과 같음). */
function fillable(slots: Slot[], pools: Record<Kind, TripPlace[]>): Slot[] {
  const left: Record<Kind, number> = { dining: pools.dining.length, cafe: pools.cafe.length, stay: pools.stay.length, spot: pools.spot.length };
  return slots.filter((s) => left[s.kind]-- > 0);
}

/**
 * 1일차 저녁(숙소 앵커): 숙소에서 가까운 맛집 + AI 성향·블로그 쏠림 손해(prefer). 저녁 칸 규칙(메뉴 중복)도 같이 따지고,
 * 고른 맛집이 맛집 칸을 다 채우면 저녁 전용(포차 등)을 저녁에 둬서 낮 칸으로 밀리지 않게 한다.
 * 숙소에서 멀리 튀지 않게: 숙소 MODES.dinnerKm 안 후보 중에서 고른다(안에 없거나 고른 맛집이 칸을 다 채우면 전체에서).
 */
function pickDinner(stay: TripPlace, slot: Slot, from: TripPlace[], must: TripPlace[], mustFills: boolean, prefer: (p: TripPlace) => number, mode: Mode): TripPlace | null {
  if (!from.length) return null;
  const km = (p: TripPlace) => (hasCoord(stay) && hasCoord(p) ? roadKm(stay, p) : NO_COORD_KM);
  const near = mustFills ? [] : from.filter((p) => km(p) <= MODES[mode].dinnerKm);
  const cost = (p: TripPlace) => {
    const others = must.filter((q) => q.id !== p.id);
    return km(p) + prefer(p)
      + mealPenalty(slot, p, others.map(menuGroupOf))
      + (mustFills ? others.filter(isNightOnly).length * NIGHT_IN_DAY_KM : 0);
  };
  return (near.length ? near : from).reduce((a, b) => (cost(b) < cost(a) - 1e-9 ? b : a));
}

function context(places: TripPlace[], days: Days, mode: Mode, mustIds: string[], prefer: (p: TripPlace) => number): Ctx {
  const hub = pickHub(places, mode);
  const want = slotsFor(days, places.some((p) => p.kind === 'stay'), places.some((p) => p.kind === 'spot'));
  const byId = new Map(places.map((p) => [p.id, p]));
  const pools = {} as Record<Kind, TripPlace[]>;
  const must = new Set<string>();
  for (const k of ['dining', 'cafe', 'stay', 'spot'] as Kind[]) {
    const n = want.filter((s) => s.kind === k).length;
    // 고른 곳은 그 종류 칸 수까지만(넘치면 먼저 고른 순) 반드시 넣는다.
    const mine = mustIds.map((id) => byId.get(id)).filter((p): p is TripPlace => !!p && p.kind === k).slice(0, n);
    mine.forEach((p) => must.add(p.id));
    // AI 성향 모드면 그 AI 추천 곳이 후보 묶음 앞쪽에 온다. 모자라면 나머지 전체 후보로 자연히 채워진다.
    const rest = candidates(places, k, hub, mode, prefer).filter((p) => !mine.includes(p)).slice(0, n + POOL_EXTRA);
    pools[k] = k === 'stay' && mine.length ? mine : [...mine, ...rest];
  }
  return { slots: fillable(want, pools), pools, must, hub, mode, prefer };
}

/**
 * 칸마다 후보를 전부 따져 (이동 km + U턴 + 좌표 없음·재사용·점수·AI 성향·식사·관광지·핫플 손해) 가 가장 작은 경로.
 * 마무리 카페(finale) 칸은 finaleOk 후보만(고른 곳은 예외) — 맞는 곳이 없으면 그 칸 없이 끝낸다(FINALE_SKIP_KM).
 */
function search(ctx: Ctx, penalty: Map<string, number>): TripPlace[] {
  const { slots, pools, must, hub, mode, prefer } = ctx;
  const n = slots.length;
  if (!n) return [];
  if (!hub) return byScoreFill(ctx); // 좌표가 하나도 없으면 점수 순
  const cost = (p: TripPlace) => (hasCoord(p) ? 0 : NO_COORD_KM) + (penalty.get(p.id) || 0) + scoreCost(p) + prefer(p);
  const stayAt = slots.findIndex((s) => s.kind === 'stay');
  const dinnerAt = stayAt > 0 && slots[stayAt - 1].kind === 'dining' ? stayAt - 1 : -1;
  const diningMust = pools.dining.filter((p) => must.has(p.id));
  const diningSlots = slots.filter((s) => s.kind === 'dining').length;
  // 칸을 빼도 AI 성향 손해는 아끼지 못한다(가장 낮은 카페 손해만큼 얹음) — 성향 손해가 커져도 '빼기 vs 넣기' 저울은 거리로만 갈린다.
  const skipKm = FINALE_SKIP_KM + (pools.cafe.length ? Math.min(...pools.cafe.map(prefer)) : 0);
  let best: { c: number; route: TripPlace[] } = { c: Infinity, route: [] };

  for (const stay of stayAt >= 0 ? pools.stay : [null]) {
    const fixed: (TripPlace | null)[] = slots.map(() => null);
    if (stay) {
      fixed[stayAt] = stay;
      // 1일차 저녁 = 숙소 가까운 맛집 중 AI 성향까지 따진 곳(고른 맛집이 맛집 칸을 다 채우면 그중에서). 메뉴 중복·저녁 전용 규칙 포함.
      if (dinnerAt >= 0) {
        const fills = diningMust.length >= diningSlots;
        fixed[dinnerAt] = pickDinner(stay, slots[dinnerAt], fills ? diningMust : pools.dining, diningMust, fills, prefer, mode);
      }
    }
    const route: TripPlace[] = [];
    const fixedPlaces = fixed.filter((p): p is TripPlace => !!p);
    const used = new Set(fixedPlaces.map((p) => p.id));
    const fixedMenus = fixed.map((p) => (p ? menuGroupOf(p) : null));
    // 식사 칸 손해: 앞에 고른 식당 + 미리 정한 식당(저녁)의 메뉴군과 겹치는지. 미리 정한 칸 자신은 세지 않는다.
    const mealCost = (i: number, p: TripPlace) => (fixed[i] ? 0
      : mealPenalty(slots[i], p, [...route.map(menuGroupOf), ...fixedMenus.filter((_, k) => k >= i)])
        + spotPenalty(slots[i], p, route.map(spotTypeOf)));
    const walk = (i: number, c: number) => {
      if (c - HOT_OPENRUN_KM > best.c) return; // 남은 칸에서 받을 수 있는 가산(오픈런 최대 1km)을 감안한 가지치기
      if (i === n) {
        if ([...must].some((id) => !route.some((p) => p.id === id))) return;
        const first = route[0];
        const total = c + (first && hasCoord(first) ? haversineKm(hub as LL, first) * 1e-3 : 0); // 같으면 거점 가까운 출발
        if (total < best.c - 1e-9) best = { c: total, route: route.slice() };
        return;
      }
      const fin = !!slots[i].finale;
      // 이름이 같은 곳(공백만 다른 '강릉 중앙시장' 맛집 · '강릉중앙시장' 관광지)은 앞 칸·미리 정한 칸과 겹치지 않게.
      const free = pools[slots[i].kind].filter((p) => !used.has(p.id));
      const opts = (fixed[i] ? [fixed[i]!] : freshNames(free, [...route, ...fixedPlaces], (p) => must.has(p.id)))
        .filter((p) => !fin || must.has(p.id) || finaleOk(route, p, mode));
      const last = route[route.length - 1];
      for (const p of opts) {
        const move = last ? roadKm(last, p) + TURN_W * turnKm(route[route.length - 2], last, p) : 0;
        const step = move + cost(p) + mealCost(i, p) + hotCost(slots[i], p);
        if (!fixed[i]) used.add(p.id);
        route.push(p);
        walk(i + 1, c + step);
        route.pop();
        if (!fixed[i]) used.delete(p.id);
      }
      if (fin && !opts.length) walk(i + 1, c + skipKm); // 맞는 카페가 없을 때만: 칸 없이 직전 장소에서 귀가
    };
    walk(0, 0);
  }
  return best.route.length ? best.route : byScoreFill(ctx);
}

/** 좌표가 없을 때: 칸 순서대로 고른 곳 먼저, 그다음 점수 순. */
function byScoreFill(ctx: Ctx): TripPlace[] {
  const used = new Set<string>();
  const route: TripPlace[] = [];
  for (const s of ctx.slots) {
    const pool = freshNames(ctx.pools[s.kind].filter((p) => !used.has(p.id)), route, (p) => ctx.must.has(p.id));
    const pen = (p: TripPlace) => mealPenalty(s, p, route.map(menuGroupOf)) + spotPenalty(s, p, route.map(spotTypeOf)) + ctx.prefer(p);
    const pick = pool.find((p) => ctx.must.has(p.id)) || [...pool].sort((a, b) => pen(a) - pen(b) || byScore(a, b))[0];
    used.add(pick.id);
    route.push(pick);
  }
  return route;
}

/** 2-opt: 구간을 뒤집어도 칸 종류 순서가 그대로이고 거리가 줄면 받아들인다. + 쓰지 않은 같은 종류 후보와 맞바꾸기. */
export function improve(route: TripPlace[], pools: Record<Kind, TripPlace[]>): TripPlace[] {
  let r = route.slice();
  const kinds = r.map((p) => p.kind);
  for (let pass = 0, better = true; better && pass < 20; pass++) {
    better = false;
    for (let i = 0; i < r.length - 1; i++) for (let j = i + 1; j < r.length; j++) {
      const cand = [...r.slice(0, i), ...r.slice(i, j + 1).reverse(), ...r.slice(j + 1)];
      if (cand.every((p, k) => p.kind === kinds[k]) && routeKm(cand) < routeKm(r) - 1e-9) { r = cand; better = true; }
    }
    for (let i = 0; i < r.length; i++) {
      const ids = new Set(r.map((p) => p.id));
      for (const alt of pools[r[i].kind]) {
        if (ids.has(alt.id) || !hasCoord(alt)) continue;
        const cand = r.slice();
        cand[i] = alt;
        if (routeKm(cand) < routeKm(r) - 1e-9) { r = cand; better = true; break; }
      }
    }
  }
  return r;
}

/**
 * 지금 코스 스톱 하나를 바꿀 대안: 코스에 없는 같은 종류 중 그 스톱에서 가까운 순 최대 3곳.
 * slot 을 주면 그 칸 규칙(낮 칸 저녁 전용 · 코스 안 메뉴군·관광지 유형 중복)을 어기는 곳은 뺀다 — 어기지 않는 대안이 하나도 없을 때만 남긴다.
 */
export function alternativesFor(stopPlace: TripPlace, route: TripPlace[], places: TripPlace[], max = 3, slot?: Slot) {
  const ids = new Set(route.map((p) => p.id));
  const others = route.filter((p) => p.id !== stopPlace.id);
  const pen = (p: TripPlace) => (slot ? mealPenalty(slot, p, others.map(menuGroupOf)) + spotPenalty(slot, p, others.map(spotTypeOf)) : 0);
  const names = new Set(route.map((p) => normName(p.name))); // 코스에 든 이름과 같은 곳은 대안으로도 내지 않는다(없으면 바꾸기 비활성)
  const all = places
    .filter((p) => p.kind === stopPlace.kind && !ids.has(p.id) && !names.has(normName(p.name)))
    .map((p) => {
      const km = hasCoord(p) && hasCoord(stopPlace) ? Math.round(haversineKm(stopPlace, p) * ROAD_FACTOR * 10) / 10 : null;
      return { p: { ...p, km }, hard: pen(p) >= HARD_KM };
    });
  const clean = all.filter((x) => !x.hard);
  return (clean.length ? clean : all)
    .map((x) => x.p)
    .sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity) || byScore(a, b))
    .slice(0, max);
}

/** 정해진 장소 순서로 스톱·구간·합계·대안을 만든다(바꾸기·공유 복원도 이 함수). */
export function assemble(route: TripPlace[], slots: Slot[], places: TripPlace[], days: Days, mode: Mode, hub: TripPlace | null): TripPlan {
  const stay = route.find((p) => p.kind === 'stay');
  const stops: Stop[] = route.map((place, i) => ({
    ...slots[i], place,
    leg: i === 0 ? null : legOf(route[i - 1], place, mode),
    alternatives: alternativesFor(place, route, places, 3, slots[i]),
    // 숙소 바로 앞 저녁이 숙소 2km 안이면: 차 두고 걸어가거나 택시로 저녁·한잔 가능
    nearStay: !!stay && route[i + 1] === stay && place.kind === 'dining' && hasCoord(place) && hasCoord(stay) && haversineKm(place, stay) <= NEAR_STAY_KM,
  }));
  const legs = stops.map((s) => s.leg).filter((l): l is { km: number; min: number } => !!l);
  const outOfRange = hub && hasCoord(hub) ? route.filter((p) => !hasCoord(p) || haversineKm(hub, p) > MODES[mode].radiusKm).length : 0;
  return {
    days, mode, hub, stops, outOfRange,
    totalKm: Math.round(legs.reduce((s, l) => s + l.km, 0) * 10) / 10,
    totalMin: legs.reduce((s, l) => s + l.min, 0),
  };
}

/**
 * variant: 0 최단 · 1·2 앞 코스에 쓴 곳을 피한 대안 · aiMode: AI 성향(만장일치/네이버/글로벌) 우선 ·
 * noBlogBias: 블로그 쏠림(isBlogSkewed) 감점 · excludeIds: 후보에서 뺄 곳(일행 거부권) · mustIncludeIds: 반드시 넣을 곳.
 */
export type PlanOptions = { variant?: Variant; mustIncludeIds?: string[]; excludeIds?: string[]; aiMode?: AiMode; noBlogBias?: boolean };

/** variant 0 = 최단 동선, 1·2 = 앞 코스(들)에 쓴 곳을 피한 대안 조합. 고른 곳(mustIncludeIds)은 늘 포함. */
export function planTrip(allPlaces: TripPlace[], days: Days, mode: Mode, opts: PlanOptions = {}): TripPlan {
  const out = new Set(opts.excludeIds || []);
  const places = out.size ? allPlaces.filter((p) => !out.has(p.id)) : allPlaces;
  const prefer = (p: TripPlace) => aiModePenalty(p, opts.aiMode) + (opts.noBlogBias && isBlogSkewed(p) ? BLOG_KM : 0);
  const ctx = context(places, days, mode, opts.mustIncludeIds || [], prefer);
  const penalty = new Map<string, number>();
  let route = search(ctx, penalty);
  for (let v = 1; v <= (opts.variant || 0); v++) {
    for (const p of route) if (!ctx.must.has(p.id)) penalty.set(p.id, (penalty.get(p.id) || 0) + REUSE_KM);
    route = search(ctx, penalty);
  }
  const plan = assemble(route, ctx.slots, places, days, mode, ctx.hub);
  return route.length < ctx.slots.length && ctx.slots.some((s) => s.finale) ? { ...plan, skippedFinale: true } : plan;
}

/** 공유 링크·바꾸기: 장소 id 목록 그대로 복원. 하나라도 없으면 null(→ 새로 짠다). */
export function planFromIds(places: TripPlace[], ids: string[], days: Days, mode: Mode): TripPlan | null {
  const byId = new Map(places.map((p) => [p.id, p]));
  const route = ids.map((id) => byId.get(id));
  if (!route.length || route.some((p) => !p)) return null;
  if (new Set(ids).size !== ids.length) return null;
  // 칸 순서 안에서 종류가 맞는 칸에 차례로 넣는다(후보가 모자라 비운 칸은 건너뜀).
  const all = slotsFor(days, route.some((p) => p!.kind === 'stay'), route.some((p) => p!.kind === 'spot'));
  const slots: Slot[] = [];
  let k = 0;
  for (const p of route) {
    while (k < all.length && all[k].kind !== p!.kind) k++;
    if (k >= all.length) return null;
    slots.push(all[k++]);
  }
  return assemble(route as TripPlace[], slots, places, days, mode, pickHub(places, mode));
}

/**
 * 공유 링크 복원: 장소가 다 있으면 그대로(planFromIds). 다음 주 순위 변동 등으로 일부가 빠졌으면
 * 남은 곳은 mustIncludeIds 로 지키고 빠진 칸만 새로 채운다. missing = 빠진 곳 수. 후보가 하나도 없으면 null.
 */
export function restoreTrip(places: TripPlace[], ids: string[], days: Days, mode: Mode, opts: PlanOptions = {}): { plan: TripPlan; missing: number } | null {
  const exact = planFromIds(places, ids, days, mode);
  if (exact) return { plan: exact, missing: 0 };
  const have = new Set(places.map((p) => p.id));
  const keep = Array.from(new Set(ids.filter((id) => have.has(id))));
  const plan = planTrip(places, days, mode, { ...opts, mustIncludeIds: keep });
  return plan.stops.length ? { plan, missing: ids.filter((id) => !have.has(id)).length } : null;
}

/** i번째 스톱을 다른 장소로 바꾼 id 목록. */
export function swapIds(plan: TripPlan, index: number, newId: string): string[] {
  return plan.stops.map((s, i) => (i === index ? newId : s.place.id));
}

/** 일행 거부권: i번째 스톱을 빼고, 나머지는 그대로 둔 채 그 칸만 최적 대안으로 다시 짠다. excludeIds 에 이미 뺀 곳들을 넘긴다. */
export function vetoStop(places: TripPlace[], plan: TripPlan, index: number, opts: PlanOptions = {}): TripPlan {
  const outId = plan.stops[index]?.place.id;
  const keep = plan.stops.filter((_, i) => i !== index).map((s) => s.place.id);
  return planTrip(places, plan.days, plan.mode, { ...opts, mustIncludeIds: keep, excludeIds: [...(opts.excludeIds || []), ...(outId ? [outId] : [])] });
}

/** 원본 코스 대비 바뀐 곳 수(원본에 없던 장소 수). */
export function changedFrom(origIds: string[], ids: string[]): number {
  const o = new Set(origIds);
  return ids.filter((id) => !o.has(id)).length;
}

// ---------- 카톡방 일정표 ----------
/** 되돌아감(returnsBack)에 걸린 스톱 수. 좌표 없는 곳은 세지 않는다. */
export function backtrackCount(plan: TripPlan): number {
  const ps = plan.stops.map((s) => s.place);
  return ps.filter((p, i) => i >= 2 && returnsBack(ps.slice(0, i), p)).length;
}

/** 카톡 단톡방에 그대로 붙일 일정표 + 수정 링크. 거리는 구간이 하나라도 있을 때만 적는다(지어내지 않음). */
export function tripShareText(plan: TripPlan, regionName: string, link: string): string {
  const dist = plan.stops.some((s) => s.leg) ? ` 총 ${plan.totalKm}km · 되돌아감 ${backtrackCount(plan)}번` : '';
  const head = `🗺️ [${regionName} ${plan.days === 1 ? '당일치기' : '1박 2일'} · ${MODES[plan.mode].label}]${dist}`;
  const days = plan.days === 2 ? [1, 2] : [1];
  const lines = days.flatMap((d) => {
    const mine = plan.stops.filter((s) => s.day === d);
    return mine.length ? [`${d}일차: ${mine.map((s) => `${s.time} ${s.place.name}${waitForecast(s) === 'openrun' ? '(⏰오픈런)' : ''}`).join(' → ')}`] : [];
  });
  return [head, ...lines, `👉 마음에 안 드는 곳 1곳 빼기: ${link}`].join('\n');
}

// ---------- 지도 링크 ----------
/** 실제 좌표면 카카오맵 길찾기, 대략 위치면 이름 검색(엉뚱한 곳으로 안내하지 않게). */
export function kakaoRouteUrl(p: TripPlace): string {
  return p.coord === 'kakao' && hasCoord(p)
    ? `https://map.kakao.com/link/to/${encodeURIComponent(p.name)},${p.lat},${p.lng}`
    : `https://map.kakao.com/link/search/${encodeURIComponent(p.name)}`;
}
export function kakaoPlaceUrl(p: TripPlace): string {
  return p.placeUrl || `https://map.kakao.com/link/search/${encodeURIComponent(p.name)}`;
}
export function naverSearchUrl(p: TripPlace, regionName = ''): string {
  return `https://map.naver.com/p/search/${encodeURIComponent(`${regionName} ${p.name}`.trim())}`;
}

// ---------- 공유 URL ----------
/** s: 숙소 스타일, q: 직접 입력한 숙소 이름, b: 숙소 예산(셋 다 없으면 예전 링크와 같은 모양). */
export type SharedTrip = { v: 1; r: string; d: Days; m: Mode; ids: string[]; s?: StayType; q?: string; b?: StayBudget };

export function encodeTrip(t: { r: string; d: Days; m: Mode; ids: string[]; s?: StayType; q?: string; b?: StayBudget }): string {
  const bytes = new TextEncoder().encode(JSON.stringify({ v: 1, r: t.r, d: t.d, m: t.m, ids: t.ids, ...(t.s ? { s: t.s } : {}), ...(t.q ? { q: t.q } : {}), ...(t.b ? { b: t.b } : {}) }));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeTrip(data: string | null | undefined): SharedTrip | null {
  if (!data || data.length > 4000 || !/^[A-Za-z0-9_-]+$/.test(data)) return null;
  try {
    const b64 = data.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((data.length + 3) % 4);
    const x = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
    if (!x || x.v !== 1 || typeof x.r !== 'string' || !/^[a-z0-9-]{1,60}$/.test(x.r)) return null;
    if (x.d !== 1 && x.d !== 2) return null;
    if (!MODE_KEYS.includes(x.m)) return null;
    if (!Array.isArray(x.ids) || x.ids.length < 1 || x.ids.length > 8 || !x.ids.every((s: unknown) => typeof s === 'string' && s.length <= 120)) return null;
    if (x.s !== undefined && !STAY_TYPE_KEYS.includes(x.s)) return null;
    if (x.q !== undefined && (typeof x.q !== 'string' || x.q.length > 40)) return null;
    if (x.b !== undefined && !STAY_BUDGET_KEYS.includes(x.b)) return null;
    return { v: 1, r: x.r, d: x.d, m: x.m, ids: x.ids.slice(), ...(x.s ? { s: x.s } : {}), ...(x.q ? { q: x.q } : {}), ...(x.b ? { b: x.b } : {}) };
  } catch {
    return null;
  }
}
