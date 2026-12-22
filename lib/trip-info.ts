// 여행 카드 실용 정보 — 순수 로직(브라우저·서버·node --test 공통). 규칙: 실행 import 금지(type 만), enum·namespace 금지.
// 대표 메뉴 칩·브레이크타임/휴무 칩: AI 답변 원문(reason·aiReasons)과 카카오 세부 업종에 실제로 나온 낱말만 쓴다(지어내지 않음).
//   다른 가게 이름이 든 구절('… 먹으려면 동화가든 짬뽕순두부요')은 그 가게 이야기라 뺀다.
// 가격: 실시간 메뉴판이 아니라 업종·메뉴군별 1인 참고 범위(원). 화면에는 늘 '(참고)'를 붙이고 카카오맵 메뉴·가격으로 보낸다.
import type { StayBudget, StayType } from './trip-planner';

type InfoPlace = { name: string; kind: string; reason?: string; aiReasons?: { text: string }[]; subCategory?: string };
export type Won = { min: number; max: number | null };

// ---------- 대표 메뉴 ----------
const DINING_MENUS = [
  '짬뽕순두부', '순두부전골', '순두부청국장', '꼬막무침비빔밥', '꼬막비빔밥', '장칼국수', '감자옹심이', '옹심이', '감자전', '순두부', '초두부', '모두부',
  '칼국수', '막국수', '물회', '회덮밥', '생선찜', '생선구이', '곰치국', '섭국', '장치찜', '대게', '홍게', '닭강정', '돼지국밥', '밀면', '씨앗호떡',
  '흑돼지', '고기국수', '갈치조림', '전복죽', '해물뚝배기', '고등어회', '육회', '떡갈비', '닭갈비', '쌈밥', '간장게장', '콩국수', '냉면', '만두',
  '국밥', '수육', '보쌈', '족발', '곱창', '삼겹살', '갈비탕', '불고기', '짜장면', '짬뽕', '탕수육', '초밥', '라멘', '돈가스', '돈까스', '파스타',
  '피자', '햄버거', '브런치',
];
const CAFE_MENUS = [
  '초당옥수수커피', '흑임자라떼', '순두부젤라또', '아인슈페너', '핸드드립', '옥수수빵', '에그타르트', '크루아상', '소금빵', '휘낭시에', '젤라또',
  '빙수', '와플', '스콘', '도넛', '케이크', '밀크티', '라떼',
];
const MENU_STOP = /^(메뉴|특징|대표|곳|집|가게|맛집|카페|분위기|코스|식사|음료|디저트)$/;
const squash = (s: string) => s.replace(/\s+/g, '');
/** 가게 이름의 핵심: 괄호·지점(본점·강릉점)·빈칸을 뺀 이름. */
const coreName = (n: string) => squash(n.replace(/\([^)]*\)/g, ' ').replace(/\s+\S*점\s*$/, ''));

/** 이 가게 이야기인 구절만: 문장·쉼표·가운뎃점으로 나눈 뒤, 다른 가게 이름이 든 구절은 뺀다. */
function ownClauses(p: InfoPlace, otherNames: string[]): string[] {
  const mine = coreName(p.name);
  const others = Array.from(new Set(otherNames.map(coreName)))
    .filter((o) => o.length >= 2 && !mine.includes(o) && !o.includes(mine));
  return [p.reason || '', ...(p.aiReasons || []).map((r) => r.text)]
    .flatMap((t) => t.split(/[.!?。\n·•|]|,\s*/))
    .filter((c) => c.trim() && !others.some((o) => squash(c).includes(o)));
}

/** '대표 메뉴: 장칼국수, 모두부' · '짬뽕순두부가 대표 메뉴' · "시그니처 '툇마루 커피'" 에서 메뉴 이름. */
function patternMenus(clause: string): string[] {
  const out: string[] = [];
  const list = clause.match(/대표\s*메뉴\s*(?:는|은|로는|:|：)\s*(.+)$/);
  if (list) out.push(...list[1].split(/,|\s와\s|\s과\s|\s및\s|(?<=[가-힣])(?:와|과)\s/));
  const before = clause.match(/([가-힣]{2,10})(?:이|가)\s*대표\s*메뉴/);
  if (before) out.push(before[1]);
  const sig = clause.match(/시그니처\s*(?:메뉴\s*)?['‘"“]([^'’"”]{2,12})['’"”]/);
  if (sig) out.push(sig[1]);
  return out.map((s) => s.trim().replace(/(이|가|은|는|을|를|도|입니다|예요|이에요)$/, '').trim())
    .filter((s) => s.length >= 2 && s.length <= 12 && /[가-힣]/.test(s) && !MENU_STOP.test(s));
}

/**
 * 대표 메뉴 칩(최대 max개): AI 원문 구절에서 '대표 메뉴·시그니처' 표현 → 메뉴 사전 낱말 → 카카오 세부 업종 순.
 * 긴 이름이 짧은 이름을 품으면 긴 것만(짬뽕순두부 > 순두부). 맛집·카페만, 못 찾으면 [].
 */
export function menuChips(p: InfoPlace, otherNames: string[] = [], max = 3): string[] {
  if (p.kind !== 'dining' && p.kind !== 'cafe') return [];
  const dict = p.kind === 'cafe' ? CAFE_MENUS : DINING_MENUS;
  const clauses = ownClauses(p, otherNames);
  const found: string[] = [];
  const add = (m: string) => {
    const k = squash(m);
    if (found.some((f) => squash(f).includes(k))) return;
    for (let i = found.length - 1; i >= 0; i--) if (k.includes(squash(found[i]))) found.splice(i, 1);
    found.push(m);
  };
  for (const c of clauses) patternMenus(c).forEach(add);
  for (const c of clauses) for (const m of [...dict].sort((a, b) => b.length - a.length)) if (squash(c).includes(m)) add(m);
  if (p.subCategory && dict.includes(p.subCategory)) add(p.subCategory);
  return found.slice(0, max);
}

// ---------- 브레이크타임·휴무 ----------
/** AI 원문에 브레이크타임·휴무 이야기가 있으면 짧은 안내 칩(시간·요일이 적혀 있으면 그대로). 없으면 []. */
export function noticeChips(p: InfoPlace, otherNames: string[] = []): string[] {
  const text = ownClauses(p, otherNames).join(' ');
  const out: string[] = [];
  if (/브레이크\s*타임/.test(text)) {
    const t = text.match(/브레이크\s*타임\s*[:：]?\s*(\d{1,2}:\d{2})\s*[~\-–]\s*(\d{1,2}:\d{2})/);
    out.push(t ? `브레이크타임 ${t[1]}~${t[2]}` : '브레이크타임 있음');
  }
  const day = text.match(/([월화수목금토일])요일\s*(?:정기\s*)?휴무/);
  if (day) out.push(`${day[1]}요일 휴무`);
  else if (/정기\s*휴무/.test(text)) out.push('정기휴무 있음');
  else if (/연중\s*무휴/.test(text)) out.push('연중무휴');
  return out;
}

// ---------- 1인 가격대(참고) ----------
/** 메뉴군(lib/trip-planner.ts menuGroupOf 의 id)별 1인 참고 범위(원). */
const GROUP_WON: Record<string, [number, number]> = {
  '순두부': [10000, 15000], '막국수·냉면': [10000, 15000], '칼국수·국수': [10000, 14000],
  '회·해산물·게': [20000, 40000], '생선찜·조림': [15000, 25000], '고기·갈비·곱창': [20000, 35000],
  '중식': [10000, 20000], '양식·파스타': [15000, 25000], '일식·초밥': [15000, 30000],
};
const DINING_WON: [number, number] = [10000, 20000];
const NIGHT_WON: [number, number] = [20000, 30000]; // 메뉴군을 모르는 저녁 전용(포차·술집)
const CAFE_WON: [number, number] = [6000, 10000];
/** 1인 참고 가격대: 카페 · 맛집(메뉴군 → 저녁 전용 → 기본). 숙소·관광지는 null. */
export function priceOf(kind: string, menuGroup: string | null, nightOnly = false): Won | null {
  const r = kind === 'cafe' ? CAFE_WON : kind !== 'dining' ? null
    : (menuGroup && GROUP_WON[menuGroup]) || (nightOnly ? NIGHT_WON : DINING_WON);
  return r ? { min: r[0], max: r[1] } : null;
}

/** 원 범위 → '1~1.5만 원' · '6천~1만 원' · '20만 원 이상'. */
export function wonText(w: Won): string {
  const man = (v: number) => +(v / 10000).toFixed(1);
  const short = (v: number) => (v >= 10000 ? `${man(v)}만` : `${v / 1000}천`);
  if (w.max === null) return `${short(w.min)} 원 이상`;
  if (w.min >= 10000) return `${man(w.min)}~${man(w.max)}만 원`;
  return `${short(w.min)}~${short(w.max)} 원`;
}

/**
 * 예상 경비(참고): 식사·카페 1인 가격대 × 인원 + 숙소 1박(객실 1개). 합계는 만 원 단위로 아래·위로 맞춘다.
 * stay 가 null 이면(당일·캠핑·직접 입력) 숙소비는 빼고 셈한다. 상한 없는 숙소(호캉스)면 합계 max 도 null.
 */
export function tripCost(prices: (Won | null)[], stay: Won | null, people = 2): { food: Won; stay: Won | null; total: Won; count: number } {
  const ps = prices.filter((w): w is Won => !!w);
  const food = { min: ps.reduce((s, w) => s + w.min, 0) * people, max: ps.reduce((s, w) => s + (w.max ?? w.min), 0) * people };
  const min = Math.floor((food.min + (stay?.min || 0)) / 10000) * 10000;
  const max = stay && stay.max === null ? null : Math.ceil((food.max + (stay?.max || 0)) / 10000) * 10000;
  return { food, stay, total: { min, max }, count: ps.length };
}

// ---------- 이번 주말 숙소 최저가 비교 ----------
export type Weekend = { checkIn: string; checkOut: string; label: string };
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const md = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;
/** 다가오는 토~일 1박(현지 날짜). 토요일이면 오늘~내일, 일요일이면 다음 주 토~일. */
export function nextWeekendDates(now: Date = new Date()): Weekend {
  const day = now.getDay(); // 0 일 · 6 토
  const sat = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (day === 6 ? 0 : 6 - day));
  const sun = new Date(sat.getFullYear(), sat.getMonth(), sat.getDate() + 1);
  return { checkIn: ymd(sat), checkOut: ymd(sun), label: `${md(sat)}(토)~${md(sun)}(일)` };
}

/** 숙소 카드 최저가 비교 링크(가격은 지어내지 않고 비교 화면으로 보낸다): 네이버 호텔 최저가 검색 · 구글 호텔. */
export function stayCompareLinks(regionName: string, placeName: string, now: Date = new Date()): Weekend & { naver: string; google: string } {
  const w = nextWeekendDates(now);
  const base = `${regionName} ${placeName}`.trim();
  return {
    ...w,
    naver: `https://search.naver.com/search.naver?${new URLSearchParams({ query: `${base} 호텔 최저가 ${w.checkIn}` })}`,
    google: `https://www.google.com/travel/hotels?${new URLSearchParams({ q: base })}`,
  };
}

// ---------- 숙소 예산 → 카카오 검색어 ----------
/**
 * 호텔·펜션 + 예산 단계별 카카오 숙박 검색어(앞에서부터, 결과가 모자라면 다음 것으로 채움). 마지막은 예전 기본 검색(폴백).
 * 캠핑·직접 입력은 [](다른 길로 찾음).
 */
export function stayQueries(region: string, stayType: StayType, budget: StayBudget = 'budget'): string[] {
  const r = region;
  if (stayType === 'hotel') {
    const first = { budget: [`${r} 비즈니스호텔`, `${r} 가성비 호텔`], mid: [`${r} 인기 호텔`], luxury: [`${r} 리조트`] }[budget];
    return Array.from(new Set([...first, `${r} 인기 호텔`, `${r} 호텔`]));
  }
  if (stayType === 'pension') {
    const first = { budget: [`${r} 가성비 펜션`], mid: [`${r} 인기 펜션`], luxury: [`${r} 풀빌라`] }[budget];
    return [...first, `${r} 펜션`];
  }
  return [];
}
