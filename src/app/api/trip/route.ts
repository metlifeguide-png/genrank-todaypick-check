// 여행 동선 서버 프록시: GenRank 키는 lib/genrank-fetch.ts, 카카오 키는 lib/kakao-local.ts 에서만 읽는다(브라우저로 안 감).
// GET /api/trip?region=<slug>&days=1|2&mode=car|transit|walk&stayType=hotel|pension|camp|custom&customStay=<이름>&stayBudget=budget|mid|luxury
//  → { source, kakaoLinked, week_start, regions, region, regionName, days, mode, stayType, customStay, stayBudget, center, dining[], cafes[], stays[], spots[], meta }
// 관광지(spots): 카카오 '<지역> 명소·해변·대표 명소'(AT4) + '<지역> 전통시장' 상위 8곳(24시간 캐시, 키 없으면 []). 장소마다 subCategory(카카오 세부 업종).
// 맛집·카페의 reason/aiReasons: 6개 AI 답변 원문에서 이름 뒤 문단 중 메뉴·특징이 가장 풍부한 문장(lib/scoring.ts richReasonOf).
// 맛집·카페(+ camp 일 때만 캠핑) 질문을 병렬로(10분 캐시 공유, 4주 추세 호출은 생략). 상위 12·8·5곳에 카카오 좌표·주소를 붙인다.
// 숙소: hotel·pension = 예산 단계별 검색어(lib/trip-info.ts stayQueries, 숙박 AD5) 최대 5곳 · custom = '<지역> <입력>' 1곳 — 카카오 로컬 실제 좌표(24시간 캐시).
// 동선 계산은 화면(lib/trip-planner.ts)에서 한다 — 바꾸기·이동 수단 변경 때 서버를 다시 부르지 않게.
import { NextResponse } from 'next/server';
import { aiReasonsOf, buildCards, richness } from '@/lib/scoring';
import type { BoardInput, Card } from '@/lib/scoring';
import { aiFact, hasBannedWord, isFragment, neutralReason } from '@/lib/bubble-check';
import { sampleBoard, SAMPLE_REGIONS } from '@/lib/sample-data';
import { ApiError, SLUG_RE, loadRegions, loadBoard, failNotice } from '@/lib/genrank-fetch';
import { sourceMix } from '@/lib/insights';
import { LOOKUP_CATEGORY, kakaoEnabled, kakaoLookupAll, kakaoSearch } from '@/lib/kakao-local';
import type { KakaoPlace } from '@/lib/kakao-local';
import { TRIP_LEAVES, TRIP_SAMPLE_REGIONS, approxCoord, tripCenter } from '@/lib/trip-regions';
import { coordsFor } from '@/lib/region-coords';
import { MODE_KEYS, STAY_BUDGET_KEYS, STAY_TYPE_KEYS, STAY_TYPES, haversineKm, isStubReason, spotTypeOf } from '@/lib/trip-planner';
import type { Kind, Mode, StayBudget, StayType, TripPlace } from '@/lib/trip-planner';
import { stayQueries } from '@/lib/trip-info';
import type { Meta, Region } from '@/lib/types';

export const dynamic = 'force-dynamic';

const ALLOWED = new Set<string>(Object.values(TRIP_LEAVES));
const TOP: Record<Kind, number> = { dining: 12, cafe: 8, stay: 5, spot: 8 };
const KINDS: Kind[] = ['dining', 'cafe', 'stay']; // GenRank 판이 있는 종류(관광지는 카카오 AT4에서만)
const DEFAULT_REGION = '강릉시';
const MAX_KM_FROM_CENTER = 50; // 이보다 멀면 동명이인 장소로 보고 카카오 결과를 버린다
const STAY_ENOUGH = 3; // 예산 검색어로 숙소가 이만큼 모이면 다음(폴백) 검색어는 부르지 않는다

type Center = { lat: number; lng: number } | null;

/** 화면에 내보내면 안 되는 문장: 영어 주소·% 숫자·주소창, '(초당동)' 같은 잘린 조각, 금지 낱말, 끊긴 조각. */
const badReason = (s: string) => !s || /%|https?:|www\.|\.(com|kr|net)\b/i.test(s) || isStubReason(s) || hasBannedWord(s) || isFragment(s);

function toPlaces(kind: Kind, cards: Card[], board: BoardInput): TripPlace[] {
  return cards.slice(0, TOP[kind]).map((c) => {
    // 6개 AI 답변 원문 전체에서 이름 뒤 문단을 훑어 메뉴·특징이 가장 풍부한 문장(AI별 최대 3개)을 뽑는다.
    const aiReasons = aiReasonsOf(board, c.id, c.name).filter((r) => !badReason(r.text));
    const best = aiReasons.length ? aiReasons.reduce((a, b) => (richness(b.text) > richness(a.text) ? b : a)).text : '';
    return {
      id: c.id, name: c.name, kind, lat: null, lng: null, coord: 'none' as const,
      address: '', phone: '', placeUrl: '',
      ais: c.modelNames, aiTotal: c.aiTotal,
      reason: neutralReason(best || (badReason(c.reason) ? '' : c.reason), aiFact(c.perModel)),
      aiReasons,
      mentions4w: c.mentions, sourceKinds: c.domains.length, score: c.score,
      blogBias: sourceMix(c).badge === 'blog-heavy',
    };
  });
}

/** 카카오 좌표·주소를 붙이고, 못 붙인 곳은 지역 중심 근처 대략 위치로 둔다. 맛집은 FD6·카페는 CE7 분류부터 찾고 주차장은 버린다. */
async function attachCoords(places: TripPlace[], regionName: string, center: Center, live: boolean) {
  const useKakao = live && kakaoEnabled();
  const hits = useKakao
    ? await kakaoLookupAll(places.map((p) => `${regionName} ${p.name}`), places.map((p) => LOOKUP_CATEGORY[p.kind]))
    : places.map(() => null);
  let linked = 0;
  const out = places.map((p, i) => {
    const h = hits[i];
    if (h && (!center || haversineKm(center, h) <= MAX_KM_FROM_CENTER)) {
      linked++;
      return { ...p, lat: h.lat, lng: h.lng, coord: 'kakao' as const, address: h.address, phone: h.phone, placeUrl: h.placeUrl, subCategory: h.subCategory, categoryLabel: h.categoryLabel };
    }
    return center ? { ...p, ...approxCoord(p.id, center), coord: 'approx' as const } : p;
  });
  return { places: out, kakaoLinked: useKakao && linked > 0 };
}

/**
 * 숙소(캠핑 제외): 카카오 로컬 숙박 검색 결과. 키가 없거나 결과가 없으면 []. 지역 중심 50km 밖은 버린다.
 * 호텔·펜션은 예산 단계 검색어(stayQueries)를 앞에서부터 — 3곳이 안 모이면 다음 검색어(마지막 = 예전 기본 검색)로 채운다.
 */
async function kakaoStays(regionName: string, stayType: StayType, customStay: string, center: Center, budget: StayBudget): Promise<TripPlace[]> {
  if (!kakaoEnabled() || stayType === 'camp' || (stayType === 'custom' && !customStay)) return [];
  const found: { h: KakaoPlace; label: string; rank: number }[] = [];
  const near = (h: KakaoPlace) => !center || haversineKm(center, h) <= MAX_KM_FROM_CENTER;
  if (stayType === 'custom') {
    const label = `${regionName} ${customStay}`;
    let hits = await kakaoSearch(label, { size: 1, category: 'AD5' });
    if (!hits.length) hits = await kakaoSearch(label, { size: 1 }); // 숙박 분류에 없는 이름(지인 집·레지던스 등)
    found.push(...hits.filter(near).map((h) => ({ h, label, rank: 1 })));
  } else {
    for (const label of stayQueries(regionName, stayType, budget)) {
      if (found.length >= STAY_ENOUGH) break;
      (await kakaoSearch(label, { size: 5, category: 'AD5' })).forEach((h, k) => {
        if (found.length < TOP.stay && near(h) && !found.some((f) => f.h.id === h.id)) found.push({ h, label, rank: k + 1 });
      });
    }
  }
  return found
    .map(({ h, label, rank }, i) => ({
      id: `kakao-${h.id}`, name: h.name, kind: 'stay' as const, lat: h.lat, lng: h.lng, coord: 'kakao' as const,
      address: h.address, phone: h.phone, placeUrl: h.placeUrl, subCategory: h.subCategory, categoryLabel: h.categoryLabel,
      ais: [], aiTotal: 0, mentions4w: 0, sourceKinds: 0, score: 50 - i * 5,
      reason: stayType === 'custom'
        ? '직접 입력하신 숙소예요. 위치는 카카오맵 검색 결과로 잡았어요.'
        : `카카오맵 '${label}' 검색 ${rank}번째 ${STAY_TYPES[stayType].label} 숙소예요. 요금·예약은 직접 확인해 주세요.`,
    }));
}

/**
 * 관광지: 바다(해변)와 시장·문화명소가 고르게 모이도록 4가지 검색을 번갈아 섞은 상위 8곳(24시간 캐시). 키가 없으면 [].
 *  '<지역> 명소'·'<지역> 해변'·'<지역> 대표 명소'는 관광명소(AT4), '<지역> 전통시장'은 분류 없이 찾고 카카오 분류에 '시장'이 든 곳만.
 *  1·2일차가 둘 다 해변이 되지 않게 하는 건 동선 엔진(spotPenalty)이 맡는다.
 */
async function kakaoSpots(regionName: string, center: Center): Promise<TripPlace[]> {
  if (!kakaoEnabled()) return [];
  const searches: { label: string; category?: string; keep?: (h: KakaoPlace) => boolean }[] = [
    { label: `${regionName} 명소`, category: 'AT4' },
    { label: `${regionName} 해변`, category: 'AT4' },
    { label: `${regionName} 전통시장`, keep: (h) => /시장/.test(`${h.categoryLabel} ${h.subCategory}`) },
    { label: `${regionName} 대표 명소`, category: 'AT4' },
  ];
  const labels = searches.map((s) => s.label);
  const lists = await Promise.all(searches.map((s) => kakaoSearch(s.label, { size: TOP.spot, category: s.category })
    .then((list) => (s.keep ? list.filter(s.keep) : list))));
  const seen = new Set<string>();
  const out: { h: KakaoPlace; label: string; rank: number }[] = [];
  for (let i = 0; i < TOP.spot && out.length < TOP.spot; i++) {
    lists.forEach((list, k) => {
      const h = list[i];
      if (!h || seen.has(h.id) || out.length >= TOP.spot || (center && haversineKm(center, h) > MAX_KM_FROM_CENTER)) return;
      seen.add(h.id);
      out.push({ h, label: labels[k], rank: i + 1 });
    });
  }
  return out.map(({ h, label, rank }, i) => {
    const p: TripPlace = {
      id: `kakao-${h.id}`, name: h.name, kind: 'spot' as const, lat: h.lat, lng: h.lng, coord: 'kakao' as const,
      address: h.address, phone: h.phone, placeUrl: h.placeUrl, subCategory: h.subCategory, categoryLabel: h.categoryLabel,
      ais: [], aiTotal: 0, mentions4w: 0, sourceKinds: 0, score: 50 - i * 3, reason: '',
    };
    const type = spotTypeOf(p) === 'beach' ? '바다·해변 명소' : '시장·문화 명소';
    return { ...p, reason: `카카오맵 '${label}' 검색 ${rank}번째 ${type}예요. 운영 시간·입장료는 직접 확인해 주세요.` };
  });
}

async function respond(source: 'live' | 'fallback', region: Region, regions: Region[], boards: Partial<Record<Kind, BoardInput>>, extra: { days: number; mode: Mode; stayType: StayType; customStay: string; stayBudget: StayBudget; meta: Meta }) {
  const names = [region.name, ...region.aliases];
  const center = tripCenter(names) || coordsFor(names); // 여행 지역표 → 오늘픽 상권 좌표표
  const raw = KINDS.flatMap((k) => (boards[k] ? toPlaces(k, buildCards(boards[k]!), boards[k]!) : []));
  const [{ places, kakaoLinked }, hotels, spots] = await Promise.all([
    attachCoords(raw, region.name, center, source === 'live'),
    kakaoStays(region.name, extra.stayType, extra.customStay, center, extra.stayBudget),
    kakaoSpots(region.name, center),
  ]);
  const of = (k: Kind) => places.filter((p) => p.kind === k);
  const week = boards.dining?.week_start || boards.cafe?.week_start || boards.stay?.week_start || '';
  return NextResponse.json({
    source, kakaoLinked, week_start: week, regions, region: region.slug, regionName: region.name, center,
    days: extra.days, mode: extra.mode, stayType: extra.stayType, customStay: extra.customStay, stayBudget: extra.stayBudget,
    dining: of('dining'), cafes: of('cafe'), stays: extra.stayType === 'camp' ? of('stay') : hotels, spots, meta: extra.meta,
  });
}

function pickRegion(regions: Region[], slug: string): Region {
  return regions.find((r) => r.slug === slug)
    || regions.find((r) => r.name === DEFAULT_REGION || r.aliases.includes(DEFAULT_REGION))
    || regions[0];
}

/** 샘플 판: 오늘픽 샘플을 쓰되 이름의 지역·메뉴 낱말만 여행 지역에 맞춘다(가게 이름은 지어낸 이름 그대로). */
function sampleTripBoard(leaf: string, region: Region): BoardInput {
  const from = SAMPLE_REGIONS.find((r) => r.slug === region.slug)?.name || '이 상권';
  const word = leaf === TRIP_LEAVES.stay ? '캠핑장' : null;
  let json = JSON.stringify(sampleBoard(leaf, region.slug)).split(`${from} `).join(`${region.name} `);
  if (word) json = json.split(`${region.name} 식당`).join(`${region.name} ${word}`);
  return JSON.parse(json) as BoardInput;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const regionSlug = url.searchParams.get('region') || '';
  const days = url.searchParams.get('days') === '1' ? 1 : 2;
  const modeRaw = url.searchParams.get('mode') as Mode;
  const mode: Mode = MODE_KEYS.includes(modeRaw) ? modeRaw : 'car';
  const stayRaw = url.searchParams.get('stayType') as StayType;
  const stayType: StayType = STAY_TYPE_KEYS.includes(stayRaw) ? stayRaw : 'hotel';
  // 직접 입력: 제어 문자·기호 제거, 40자까지
  const customStay = stayType === 'custom' ? (url.searchParams.get('customStay') || '').replace(/\p{Cc}|[<>"'`\\]/gu, '').trim().slice(0, 40) : '';
  const budgetRaw = url.searchParams.get('stayBudget') as StayBudget;
  const stayBudget: StayBudget = STAY_BUDGET_KEYS.includes(budgetRaw) ? budgetRaw : 'budget';
  if (regionSlug && !SLUG_RE.test(regionSlug)) return NextResponse.json({ error: 'bad region' }, { status: 400 });
  const kinds: (keyof typeof TRIP_LEAVES)[] = KINDS.filter((k): k is keyof typeof TRIP_LEAVES => k in TRIP_LEAVES && (k !== 'stay' || stayType === 'camp')); // GenRank 캠핑장은 캠핑일 때만

  try {
    const { regions: all, from: rFrom } = await loadRegions(ALLOWED);
    const regions = all.filter((r) => r.leaves.includes(TRIP_LEAVES.dining) || r.leaves.includes(TRIP_LEAVES.cafe));
    if (!regions.length) throw new ApiError(503);
    const region = pickRegion(regions, regionSlug);
    const want = kinds.filter((k) => region.leaves.includes(TRIP_LEAVES[k]));
    const got = await Promise.allSettled(want.map((k) => loadBoard(region, TRIP_LEAVES[k], { history: false })));
    const boards: Partial<Record<Kind, BoardInput>> = {};
    let stale = rFrom === 'stale';
    got.forEach((g, i) => {
      if (g.status !== 'fulfilled') return;
      boards[want[i]] = g.value.board;
      if (g.value.from === 'stale') stale = true;
    });
    if (!boards.dining && !boards.cafe) throw got.find((g): g is PromiseRejectedResult => g.status === 'rejected')?.reason ?? new ApiError(503);
    const meta: Meta = {
      source: stale ? 'stale' : 'live', fetchedAt: new Date().toISOString(),
      notice: stale ? 'GenRank 응답이 늦어 10분 넘은 저장본을 보여 줘요.' : undefined,
    };
    return await respond('live', region, regions, boards, { days, mode, stayType, customStay, stayBudget, meta });
  } catch (e) {
    const region = TRIP_SAMPLE_REGIONS.find((r) => r.slug === regionSlug) || TRIP_SAMPLE_REGIONS[0];
    const boards = Object.fromEntries(kinds.map((k) => [k, sampleTripBoard(TRIP_LEAVES[k], region)])) as Partial<Record<Kind, BoardInput>>;
    const meta: Meta = { source: 'sample', fetchedAt: new Date().toISOString(), notice: failNotice(e) };
    return respond('fallback', region, TRIP_SAMPLE_REGIONS, boards, { days, mode, stayType, customStay, stayBudget, meta });
  }
}
