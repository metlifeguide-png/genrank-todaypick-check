// 실행: npm test  (= node --test tests/)   ※ Node 22.18+ (TypeScript 타입 자동 제거)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MODES, ROAD_FACTOR, haversineKm, legOf, pickHub, withinRadius, slotsFor, planTrip, planFromIds, swapIds,
  alternativesFor, improve, encodeTrip, decodeTrip, kakaoRouteUrl, kakaoPlaceUrl, naverSearchUrl, isStubReason, NEAR_STAY_KM,
  menuGroupOf, isNightOnly, spotTypeOf,
  scoreCost, aiModePenalty, isBlogSkewed, isAiHot, waitForecast, restoreTrip, vetoStop, changedFrom, backtrackCount, tripShareText, assemble,
  turnKm, returnsBack, finaleOk, normName,
} from '../lib/trip-planner.ts';
import { menuChips, noticeChips, priceOf, wonText, tripCost, stayQueries, nextWeekendDates, stayCompareLinks } from '../lib/trip-info.ts';
import { richReasonOf, aiReasonsOf } from '../lib/scoring.ts';
import { categoryOf, firstUsableHit, isParkingDoc, LOOKUP_CATEGORY } from '../lib/kakao-local.ts';
import { approxCoord, tripCenter } from '../lib/trip-regions.ts';

const C = { lat: 37.7519, lng: 128.8761 }; // 강릉 중심
const KM_LAT = 1 / 111.195; // 위도 1km
/** 중심에서 북(dn)·동(de) km 만큼 떨어진 장소 */
const P = (id, kind, dn, de, score = 50, extra = {}) => ({
  id, name: `장소${id}`, kind, coord: 'kakao', address: '', phone: '', placeUrl: '',
  lat: dn === null ? null : C.lat + dn * KM_LAT,
  lng: de === null ? null : C.lng + de * KM_LAT / Math.cos((C.lat * Math.PI) / 180),
  ais: ['ChatGPT', 'Claude'], aiTotal: 6, reason: '추천 이유', mentions4w: 3, sourceKinds: 2, score, ...extra,
});

test('① 거리·시간: 하버사인 × 1.25 · 이동 수단별 분(올림, 최소 1) · 좌표 없으면 null', () => {
  const a = P('a', 'dining', 0, 0), b = P('b', 'cafe', 4, 0);
  assert.ok(Math.abs(haversineKm(a, b) - 4) < 0.02);
  assert.equal(ROAD_FACTOR, 1.25);
  assert.deepEqual(legOf(a, b, 'car'), { km: 5, min: 10 }); // 5km / 32km/h = 9.4분 → 10
  assert.deepEqual(legOf(a, b, 'transit'), { km: 5, min: 17 }); // 5 / 18 → 16.7 → 17
  assert.deepEqual(legOf(a, b, 'walk'), { km: 5, min: 67 }); // 5 / 4.5 → 66.7 → 67
  assert.equal(legOf(a, a, 'car').min, 1);
  assert.equal(legOf(a, P('x', 'cafe', null, null), 'car'), null);
  assert.deepEqual([MODES.car.radiusKm, MODES.transit.radiusKm, MODES.walk.radiusKm], [18, 9, 2.8]);
  assert.deepEqual([MODES.car.kmh, MODES.transit.kmh, MODES.walk.kmh], [32, 18, 4.5]);
});

test('② 이동 수단별 반경 필터 · 후보가 가장 많이 모인 거점', () => {
  const ps = [P('a', 'dining', 0, 0), P('b', 'cafe', 2, 0), P('c', 'dining', 7, 0), P('d', 'cafe', 15, 0), P('e', 'stay', 40, 0)];
  assert.deepEqual(withinRadius(ps, C, 'walk').map((p) => p.id), ['a', 'b']);
  assert.deepEqual(withinRadius(ps, C, 'transit').map((p) => p.id), ['a', 'b', 'c']);
  assert.deepEqual(withinRadius(ps, C, 'car').map((p) => p.id), ['a', 'b', 'c', 'd']);
  // 멀리 떨어진 2곳보다 가까이 모인 3곳 쪽이 거점
  const cluster = [P('h1', 'dining', 30, 30), P('h2', 'cafe', 30.5, 30), P('h3', 'dining', 30, 30.5), P('far', 'cafe', 0, 0), P('far2', 'dining', -10, 0)];
  assert.ok(['h1', 'h2', 'h3'].includes(pickHub(cluster, 'walk').id));
  assert.equal(pickHub([P('n', 'cafe', null, null)], 'car'), null);
});

test('③ 일정 칸: 당일 3스톱 · 1박 2일 6스톱(숙소 포함) · 숙소 후보 없으면 5스톱', () => {
  assert.deepEqual(slotsFor(1).map((s) => s.label), ['점심', '카페', '저녁']);
  const two = slotsFor(2);
  assert.deepEqual(two.map((s) => `${s.day}${s.kind}`), ['1dining', '1cafe', '1dining', '1stay', '2dining', '2cafe']);
  assert.deepEqual(two.map((s) => s.time), ['12:00', '14:30', '18:30', '21:00', '11:30', '14:00']);
  assert.equal(slotsFor(2, false).length, 5);
});

const SET = [
  P('d1', 'dining', 0, 0, 90), P('d2', 'dining', 0.5, 0.2, 80), P('d3', 'dining', 1.0, 0.1, 70), P('d4', 'dining', -0.6, 0.3, 60),
  P('d5', 'dining', 30, 0, 99), // 반경 밖 고득점 → 자가용 반경 밖이라 뽑히지 않아야 함
  P('c1', 'cafe', 0.2, 0.1, 85), P('c2', 'cafe', 0.8, -0.2, 75), P('c3', 'cafe', -0.3, -0.4, 65), P('c4', 'cafe', 1.4, 0.6, 55),
  P('s1', 'stay', 1.1, 0.3, 70), P('s2', 'stay', 2.0, 1.0, 60),
];

test('④ 최단 동선: 1박 2일 6스톱 · 칸 종류 순서 유지 · 중복 없음 · 반경 밖 제외 · 합계 = 구간 합', () => {
  const plan = planTrip(SET, 2, 'car');
  assert.equal(plan.stops.length, 6);
  assert.deepEqual(plan.stops.map((s) => s.kind), ['dining', 'cafe', 'dining', 'stay', 'dining', 'cafe']);
  const ids = plan.stops.map((s) => s.place.id);
  assert.equal(new Set(ids).size, 6);
  assert.ok(!ids.includes('d5'));
  assert.equal(plan.stops[0].leg, null);
  const legs = plan.stops.slice(1).map((s) => s.leg);
  assert.ok(legs.every(Boolean));
  assert.equal(plan.totalMin, legs.reduce((t, l) => t + l.min, 0));
  assert.ok(Math.abs(plan.totalKm - legs.reduce((t, l) => t + l.km, 0)) < 0.05);
  assert.equal(plan.outOfRange, 0);
  const day1 = planTrip(SET, 1, 'walk');
  assert.deepEqual(day1.stops.map((s) => s.label), ['점심', '카페', '저녁']);
});

test('⑤ 2-opt 개선: 지그재그 순서를 거리가 줄도록 고치고, 칸 종류는 그대로', () => {
  // 같은 종류(dining) 3곳이 0 → 2 → 1 km 순으로 놓이면 0 → 1 → 2 가 더 짧다(카페 없이 dining만)
  const a = P('a', 'dining', 0, 0), b = P('b', 'dining', 2, 0), c = P('c', 'dining', 1, 0);
  const pools = { dining: [a, b, c], cafe: [], stay: [] };
  const out = improve([a, b, c], pools);
  assert.deepEqual(out.map((p) => p.id), ['a', 'c', 'b']);
  // 쓰지 않은 같은 종류 후보가 더 가까우면 맞바꾼다
  const near = P('n', 'cafe', 0.1, 0), far = P('f', 'cafe', 5, 0);
  const out2 = improve([a, far], { dining: [a], cafe: [far, near], stay: [] });
  assert.deepEqual(out2.map((p) => p.id), ['a', 'n']);
});

test('⑥ 바꾸기 대안: 코스에 없는 같은 종류 · 지금 스톱에서 가까운 순 최대 3곳 · 교체 후 복원', () => {
  const plan = planTrip(SET, 2, 'car');
  for (const s of plan.stops) {
    assert.ok(s.alternatives.length <= 3);
    const inRoute = new Set(plan.stops.map((x) => x.place.id));
    assert.ok(s.alternatives.every((a) => a.kind === s.kind && !inRoute.has(a.id)));
    const kms = s.alternatives.map((a) => a.km);
    assert.deepEqual(kms, [...kms].sort((x, y) => x - y));
  }
  const cafeIdx = plan.stops.findIndex((s) => s.kind === 'cafe');
  const alt = plan.stops[cafeIdx].alternatives[0];
  const swapped = planFromIds(SET, swapIds(plan, cafeIdx, alt.id), 2, 'car');
  assert.equal(swapped.stops[cafeIdx].place.id, alt.id);
  assert.deepEqual(swapped.stops.filter((_, i) => i !== cafeIdx).map((s) => s.place.id), plan.stops.filter((_, i) => i !== cafeIdx).map((s) => s.place.id));
  const d1 = P('z', 'dining', 0, 0);
  assert.equal(alternativesFor(d1, [d1], [d1, P('q', 'cafe', 0, 0)]).length, 0); // 다른 종류는 대안 아님
});

test('⑦ 공유 URL 왕복: encodeTrip → decodeTrip → planFromIds 가 같은 코스 · 깨진 링크는 null', () => {
  const plan = planTrip(SET, 2, 'transit');
  const ids = plan.stops.map((s) => s.place.id);
  const code = encodeTrip({ r: 'gangneung', d: 2, m: 'transit', ids });
  assert.match(code, /^[A-Za-z0-9_-]+$/);
  const back = decodeTrip(code);
  assert.deepEqual(back, { v: 1, r: 'gangneung', d: 2, m: 'transit', ids });
  const again = planFromIds(SET, back.ids, back.d, back.m);
  assert.deepEqual(again.stops.map((s) => s.place.id), ids);
  assert.equal(again.totalKm, plan.totalKm);
  // 한글 id 도 왕복
  assert.deepEqual(decodeTrip(encodeTrip({ r: 'jeju', d: 1, m: 'walk', ids: ['가나다'] })).ids, ['가나다']);
  for (const bad of [null, '', '!!!', 'abc', encodeTrip({ r: 'BAD SLUG', d: 2, m: 'car', ids: ['a'] }), encodeTrip({ r: 'x', d: 3, m: 'car', ids: ['a'] }), encodeTrip({ r: 'x', d: 2, m: 'bike', ids: ['a'] }), encodeTrip({ r: 'x', d: 2, m: 'car', ids: [] })])
    assert.equal(decodeTrip(bad), null, String(bad));
  // 없는 장소·종류가 칸과 안 맞으면 복원하지 않음(→ 화면이 새로 짬)
  assert.equal(planFromIds(SET, ['d1', 'nope'], 2, 'car'), null);
  assert.equal(planFromIds(SET, ['c1', 'c2', 'c3'], 1, 'car'), null);
  assert.equal(planFromIds(SET, ['d1', 'd1'], 2, 'car'), null);
});

test('⑧ 좌표 누락 안전: 일부 없음 → 좌표 있는 곳 우선 · 전부 없음 → 점수 순, 구간 null, 합계 0', () => {
  const mixed = [P('d1', 'dining', 0, 0), P('dn', 'dining', null, null, 99), P('c1', 'cafe', 0.3, 0), P('d2', 'dining', 0.5, 0)];
  const plan = planTrip(mixed, 1, 'car');
  assert.deepEqual(plan.stops.map((s) => s.place.id), ['d1', 'c1', 'd2']);
  const none = [P('x1', 'dining', null, null, 10), P('x2', 'dining', null, null, 90), P('y1', 'cafe', null, null, 50)];
  const p2 = planTrip(none, 1, 'walk');
  assert.equal(p2.hub, null);
  assert.deepEqual(p2.stops.map((s) => s.place.id), ['x2', 'y1', 'x1']);
  assert.ok(p2.stops.every((s) => s.leg === null));
  assert.deepEqual([p2.totalKm, p2.totalMin], [0, 0]);
  assert.equal(planTrip([], 2, 'car').stops.length, 0);
  // 카페가 없으면 카페 칸만 비우고 나머지는 이어서 짠다
  const noCafe = planTrip([P('d1', 'dining', 0, 0), P('d2', 'dining', 1, 0)], 1, 'car');
  assert.deepEqual(noCafe.stops.map((s) => s.label), ['점심', '저녁']);
  assert.equal(planFromIds([P('d1', 'dining', 0, 0), P('d2', 'dining', 1, 0)], ['d1', 'd2'], 1, 'car').stops[1].label, '저녁');
});

test('⑨ 지도 링크: 실제 좌표=카카오 길찾기 · 대략 위치=이름 검색 · place_url 우선 · 네이버 검색', () => {
  const k = P('k', 'cafe', 0, 0, 50, { name: '바다 카페', placeUrl: 'http://place.map.kakao.com/123' });
  assert.equal(kakaoRouteUrl(k), `https://map.kakao.com/link/to/${encodeURIComponent('바다 카페')},${k.lat},${k.lng}`);
  assert.equal(kakaoPlaceUrl(k), 'http://place.map.kakao.com/123');
  const ap = { ...k, coord: 'approx', placeUrl: '' };
  assert.equal(kakaoRouteUrl(ap), `https://map.kakao.com/link/search/${encodeURIComponent('바다 카페')}`);
  assert.equal(kakaoPlaceUrl(ap), kakaoRouteUrl(ap));
  assert.equal(naverSearchUrl(k, '강릉시'), `https://map.naver.com/p/search/${encodeURIComponent('강릉시 바다 카페')}`);
});

test('⑩ 여행 지역: 중심 좌표(긴 이름 우선) · 대략 위치는 같은 id면 같은 자리, 중심 0.4~2.6km 안', () => {
  assert.deepEqual(tripCenter(['해운대구']), { lat: 35.1631, lng: 129.1636 });
  assert.deepEqual(tripCenter(['서귀포시']), { lat: 33.2541, lng: 126.56 });
  assert.equal(tripCenter(['없는곳']), null);
  const a = approxCoord('id-1', C), b = approxCoord('id-1', C);
  assert.deepEqual(a, b);
  for (const id of ['x', 'y', 'z', 'sample-gangneung-places-cafes-3']) {
    const km = haversineKm(C, approxCoord(id, C));
    assert.ok(km >= 0.35 && km <= 2.65, `${id}: ${km}`);
  }
});

test('⑪ 숙소 앵커: 1일차 저녁 = 숙소에서 가장 가까운 맛집 · 2km 안이면 숙소 근처 표시 · 2일차는 숙소에서 출발', () => {
  const ps = [
    P('stay', 'stay', 10, 0),
    P('near', 'dining', 10.4, 0, 10), P('mid', 'dining', 9, 0, 95), P('s1', 'dining', 0, 0, 90), P('s2', 'dining', 0.3, 0, 85),
    P('c1', 'cafe', 0.1, 0.1), P('c2', 'cafe', 0.2, -0.1), P('c3', 'cafe', 9.5, 0.2), P('c4', 'cafe', 10.2, 0.3),
  ];
  const plan = planTrip(ps, 2, 'car');
  assert.deepEqual(plan.stops.map((s) => s.label), ['점심', '카페', '저녁', '숙소·캠핑', '점심', '카페']);
  assert.equal(plan.stops[3].place.id, 'stay');
  assert.equal(plan.stops[2].place.id, 'near'); // 점수 낮아도 숙소에서 0.4km로 가장 가까운 곳
  assert.equal(plan.stops[2].nearStay, true);
  assert.ok(plan.stops.filter((_, i) => i !== 2).every((s) => !s.nearStay));
  assert.ok(plan.stops[4].leg); // 숙소 → 2일차 점심 구간이 있다
  // 숙소에서 가장 가까운 맛집이 2km 밖이면 저녁은 그대로 그곳이지만 '숙소 근처' 표시는 없다
  const moved = { near: P('near', 'dining', 13, 0, 10), mid: P('mid', 'dining', 7.5, 0, 95) }; // 숙소에서 3km · 2.5km
  const far = planTrip(ps.map((p) => moved[p.id] || p), 2, 'car');
  assert.equal(far.stops[2].place.id, 'mid');
  assert.ok(haversineKm(far.stops[2].place, far.stops[3].place) > NEAR_STAY_KM && !far.stops[2].nearStay);
});

test('⑫ 무왕복: 초당동(북 8km)·시내(남) 2권역 → 권역이 한 번만 바뀌고 저녁·숙소·2일차는 숙소 권역', () => {
  const north = [P('n1', 'dining', 8, 0), P('n2', 'dining', 8.3, 0.2), P('nc1', 'cafe', 8.1, 0.3), P('ns', 'stay', 8.2, -0.1)];
  const south = [P('t1', 'dining', 0, 0), P('t2', 'dining', 0.2, 0.1), P('t3', 'dining', 0.4, -0.1), P('tc1', 'cafe', 0.1, 0.2), P('tc2', 'cafe', 0.3, 0)];
  const zone = (id) => (north.some((p) => p.id === id) ? 'N' : 'S');
  const plan = planTrip([...south, ...north], 2, 'car');
  const zones = plan.stops.map((s) => zone(s.place.id));
  assert.equal(zones.length, 6);
  const changes = zones.slice(1).filter((z, i) => z !== zones[i]).length;
  assert.equal(changes, 1, zones.join('')); // 남→북 한 번만(북↔남 왕복 없음)
  assert.deepEqual([zones[2], zones[3]], ['N', 'N']);
  assert.equal(plan.stops[2].place.id, 'n1'); // 숙소에서 가장 가까운 맛집
  assert.ok(plan.totalKm < 13, String(plan.totalKm)); // 권역 사이 이동(약 10km)은 한 번뿐
});

test('⑬ 직접 고르기: mustIncludeIds 장소(맛집·카페·숙소)는 반드시 코스에 들어간다 · 당일치기도 같음', () => {
  const must = ['d4', 'c4', 's2'];
  const plan = planTrip(SET, 2, 'car', { mustIncludeIds: must });
  const ids = plan.stops.map((s) => s.place.id);
  for (const id of must) assert.ok(ids.includes(id), `${id} in ${ids}`);
  assert.equal(plan.stops[3].place.id, 's2');
  assert.deepEqual(plan.stops.map((s) => s.kind), ['dining', 'cafe', 'dining', 'stay', 'dining', 'cafe']);
  // 반경 밖이라 평소엔 빠지는 d5 도 고르면 넣는다
  assert.ok(planTrip(SET, 2, 'car', { mustIncludeIds: ['d5'] }).stops.some((s) => s.place.id === 'd5'));
  const day = planTrip(SET, 1, 'walk', { mustIncludeIds: ['c3', 'd3'] }).stops.map((s) => s.place.id);
  assert.ok(day.includes('c3') && day.includes('d3'), String(day));
  // 맛집을 칸 수(3)보다 많이 고르면 먼저 고른 3곳까지
  const many = planTrip(SET, 2, 'car', { mustIncludeIds: ['d4', 'd3', 'd2', 'd1'] }).stops.map((s) => s.place.id);
  assert.ok(['d4', 'd3', 'd2'].every((id) => many.includes(id)) && !many.includes('d1'), String(many));
});

test('⑭ 코스 변형: 코스 A·B·C 는 서로 다른 코스 · 모두 6스톱 · A 가 가장 짧다 · 고른 곳은 B·C 에도 유지', () => {
  const [a, b, c] = [0, 1, 2].map((variant) => planTrip(SET, 2, 'car', { variant }));
  const key = (p) => p.stops.map((s) => s.place.id).join(',');
  assert.equal(new Set([key(a), key(b), key(c)]).size, 3, [key(a), key(b), key(c)].join(' | '));
  for (const p of [a, b, c]) {
    assert.equal(p.stops.length, 6);
    assert.equal(new Set(p.stops.map((s) => s.place.id)).size, 6);
  }
  assert.ok(a.totalKm <= b.totalKm + 0.1 && a.totalKm <= c.totalKm + 0.1, `${a.totalKm} ${b.totalKm} ${c.totalKm}`);
  assert.equal(key(planTrip(SET, 2, 'car', { variant: 0 })), key(planTrip(SET, 2, 'car'))); // 기본값 = 코스 A
  const kept = planTrip(SET, 2, 'car', { variant: 2, mustIncludeIds: ['c2'] });
  assert.ok(kept.stops.some((s) => s.place.id === 'c2'));
});

test('⑮ 잘린 추천 이유(8자 이하 조각) 판별 · 공유 링크에 숙소 스타일 왕복', () => {
  for (const s of ['(초당동)', '', '  ', '(강문해변 근처)', '초당 순두부.']) assert.equal(isStubReason(s), true, s);
  for (const s of ['초당동 순두부 골목 안쪽의 오래된 집이에요.', 'ChatGPT·Claude의 답변에 이름이 나왔어요.']) assert.equal(isStubReason(s), false, s);
  const back = decodeTrip(encodeTrip({ r: 'gangneung', d: 2, m: 'car', ids: ['a'], s: 'custom', q: '세인트존스호텔' }));
  assert.deepEqual(back, { v: 1, r: 'gangneung', d: 2, m: 'car', ids: ['a'], s: 'custom', q: '세인트존스호텔' });
  assert.equal(decodeTrip(encodeTrip({ r: 'x', d: 2, m: 'car', ids: ['a'], s: 'boat' })), null);
});

// ---------- 관광지·식사 칸 규칙·추천 이유 ----------
const N = (id, kind, dn, de, name, reason = '추천 이유', score = 50) => P(id, kind, dn, de, score, { name, reason });

test('⑯ 낮 12시 점심·10시 30분 아점에 포장마차 금지 → 저녁(18:30)에만 · 극단(저녁 전용뿐)만 예외', () => {
  const ps = [
    N('pocha', 'dining', 0, 0, '강문 포장마차', '해산물 안주와 바다 야경', 99), // 가장 가깝고 점수 높아도 낮 칸 금지
    N('kal', 'dining', 3, 0, '장칼국수 집', '얼큰한 장칼국수', 40),
    N('bab', 'dining', 3.2, 0, '꼬막 비빔밥', '꼬막비빔밥이 유명', 40),
    P('c1', 'cafe', 0.2, 0), P('c2', 'cafe', 3.1, 0), P('st', 'stay', 0.3, 0),
  ];
  assert.equal(isNightOnly(ps[0]), true);
  for (const days of [1, 2]) {
    const plan = planTrip(ps, days, 'car');
    const day = plan.stops.filter((s) => s.kind === 'dining' && s.time !== '18:30');
    assert.ok(day.length >= 1 && day.every((s) => s.place.id !== 'pocha'), `${days}: ${day.map((s) => s.place.id)}`);
    const at = plan.stops.find((s) => s.place.id === 'pocha');
    if (at) assert.deepEqual([at.time, at.label], ['18:30', '저녁']);
  }
  // 1박 2일: 숙소 바로 옆 포장마차 → 1일차 저녁(18:30)
  assert.equal(planTrip(ps, 2, 'car').stops[2].place.id, 'pocha');
  // 후보가 저녁 전용뿐이면 낮 칸에도 넣는다(칸을 비우지 않음)
  const only = planTrip([N('a', 'dining', 0, 0, '한우 갈비'), N('b', 'dining', 1, 0, '동해 횟집'), P('c', 'cafe', 0.5, 0)], 1, 'car');
  assert.equal(only.stops.length, 3);
});

test('⑰ 같은 메뉴 중복 금지: 순두부 2곳이면 한 곳만(후보 부족 때만 허용)', () => {
  const ps = [
    N('dh', 'dining', 0, 0, '동화가든 본점', '짬뽕순두부로 유명한 집', 90),
    N('ch', 'dining', 0.2, 0, '초당할머니순두부', '맑은 초당 순두부', 88),
    N('mk', 'dining', 4, 0, '삼교리 막국수', '동치미 막국수', 60),
    N('gal', 'dining', 0.3, 0.1, '교동 갈비', '숯불 돼지갈비', 70),
    N('bap', 'dining', 0.4, 0, '중앙시장 국밥', '뜨끈한 국밥 한 그릇', 50),
    P('c1', 'cafe', 0.1, 0.1), P('c2', 'cafe', 3.9, 0), P('st', 'stay', 0.25, 0.05),
  ];
  assert.equal(menuGroupOf(ps[0]), '순두부');
  assert.equal(menuGroupOf(ps[1]), '순두부');
  const plan = planTrip(ps, 2, 'car');
  const ids = plan.stops.map((s) => s.place.id);
  assert.equal(ids.filter((id) => id === 'dh' || id === 'ch').length, 1, String(ids));
  const groups = plan.stops.filter((s) => s.kind === 'dining').map((s) => menuGroupOf(s.place));
  assert.equal(new Set(groups).size, groups.length, String(groups));
  // 맛집이 순두부 2곳뿐이면 어쩔 수 없이 둘 다(칸을 비우지 않음)
  const two = planTrip([ps[0], ps[1], P('c1', 'cafe', 0.1, 0.1)], 1, 'car');
  assert.equal(two.stops.filter((s) => s.kind === 'dining').length, 2);
});

test('⑱ 관광지(spot): 당일 4스톱(점심→관광지→카페→저녁) · 1박 2일 8스톱(1·2일차 관광지) · 없으면 예전 칸', () => {
  const spots = [P('beach', 'spot', 0.5, 0.5), P('ojuk', 'spot', 1.0, -0.3), P('lake', 'spot', 0.8, 0.2)];
  const all = [...SET, ...spots];
  assert.deepEqual(slotsFor(1, true, true).map((s) => `${s.time} ${s.kind}`), ['12:00 dining', '14:00 spot', '16:00 cafe', '18:30 dining']);
  const day = planTrip(all, 1, 'car');
  assert.deepEqual(day.stops.map((s) => s.kind), ['dining', 'spot', 'cafe', 'dining']);
  const plan = planTrip(all, 2, 'car');
  assert.deepEqual(plan.stops.map((s) => `${s.day} ${s.time} ${s.kind}`), [
    '1 12:00 dining', '1 14:00 spot', '1 16:00 cafe', '1 18:30 dining', '1 21:00 stay', '2 10:30 dining', '2 12:30 spot', '2 14:30 cafe',
  ]);
  assert.equal(new Set(plan.stops.map((s) => s.place.id)).size, 8);
  // 관광지 바꾸기 대안 · 직접 고르기 · 공유 링크 복원
  const si = plan.stops.findIndex((s) => s.kind === 'spot');
  assert.ok(plan.stops[si].alternatives.length >= 1 && plan.stops[si].alternatives.every((a) => a.kind === 'spot'));
  assert.ok(planTrip(all, 2, 'car', { mustIncludeIds: ['lake'] }).stops.some((s) => s.place.id === 'lake'));
  const ids = plan.stops.map((s) => s.place.id);
  assert.deepEqual(planFromIds(all, decodeTrip(encodeTrip({ r: 'gangneung', d: 2, m: 'car', ids })).ids, 2, 'car').stops.map((s) => s.place.id), ids);
  // 관광지가 없으면 예전 칸(맛집·카페·숙소만)
  assert.equal(planTrip(SET, 2, 'car').stops.length, 6);
});

test('⑲ 추천 이유: 이름 뒤 (초당동)만 있어도 그 뒤 실제 이유 문장을 뽑는다 · AI별 원문 최대 3개', () => {
  const text = '강릉 카페 추천\n1. **카페 툇마루** (초당동)\n   - 주소: 강원 강릉시 난설헌로 232\n   - 흑임자라떼가 대표 메뉴인 한옥 감성 카페로, 웨이팅이 길어요.\n2. **다른 카페** (안목)\n   - 바다 뷰';
  const r = richReasonOf(text, '카페 툇마루');
  assert.match(r, /흑임자라떼/);
  assert.ok(!r.includes('(초당동)') && !r.includes('난설헌로') && r.length >= 20 && r.length <= 110, r);
  assert.equal(isStubReason(r), false);
  assert.equal(richReasonOf('1. 카페 툇마루 (초당동)\n2. 다른 곳', '카페 툇마루'), ''); // 이유가 없으면 '' (→ 기본 문장)
  const res = (model_id, response_text) => ({ model_id, status: 'ok', response_text, entities: [{ id: 't', name: '카페 툇마루', rank: 1 }], citations: [] });
  const board = {
    models: [{ model_id: 'openai', name: 'ChatGPT' }, { model_id: 'claude', name: 'Claude' }, { model_id: 'gemini', name: 'Gemini' }, { model_id: 'x', name: 'X' }],
    responses: [
      res('openai', text),
      res('claude', '- 카페 툇마루 (초당동): 고소한 흑임자라떼와 한옥 분위기로 유명한 초당 대표 카페예요.'),
      res('gemini', '카페 툇마루 — 초당순두부 마을 안쪽, 흑임자 크림 커피가 인기인 곳입니다.'),
      res('x', '카페 툇마루 (초당동) 줄이 깁니다. 디저트와 라떼 맛이 진해서 꼭 가 볼 만해요.'),
    ],
  };
  const rs = aiReasonsOf(board, 't', '카페 툇마루');
  assert.equal(rs.length, 3);
  assert.deepEqual(rs.map((x) => x.ai), ['ChatGPT', 'Claude', 'Gemini']);
  assert.ok(rs.every((x) => x.text.length >= 20 && x.text.length <= 110 && !x.text.includes('(초당동)')), JSON.stringify(rs));
});

test('⑳ 추천 이유 섞임 금지: 이름 줄에 설명이 있으면 첫 줄바꿈에서 끝 · 동화가든 본점·초당할머니순두부 = 순두부 → 한 곳만', () => {
  // 실사용 버그 재현: 글머리표(-) 목록이라 예전엔 다음 줄(다른 가게) 설명이 딸려 들어왔다.
  const text = [
    '강릉 현지인 맛집',
    '- 동화가든 본점: 짬뽕순두부 원조로 유명한 초당 대표 맛집이에요.',
    '- 형제칼국수: 얼큰한 장칼국수가 유명하고 현지인 추천이 많은 집이에요.',
    '- 대풍칼국수, 곰돌이왕만두: 시장 안 손만두와 칼국수가 인기인 가성비 노포예요. 2. 초당할머니순두부 따로 소개',
    '- 초당할머니순두부: 맑은 초당 순두부와 직접 만든 두부가 담백한 집이에요.',
  ].join('\n');
  const dh = richReasonOf(text, '동화가든 본점'), hj = richReasonOf(text, '형제칼국수'), ch = richReasonOf(text, '초당할머니순두부');
  assert.match(dh, /짬뽕순두부/);
  assert.ok(!/형제칼국수|대풍|곰돌이/.test(dh), dh);
  assert.match(hj, /장칼국수/);
  assert.ok(!/대풍|곰돌이|순두부/.test(hj), hj);
  assert.ok(!/동화가든|형제/.test(ch), ch);
  // 같은 줄 안에서 이어지는 다음 번호 항목(… 2. 초당할머니순두부)도 그 앞에서 자른다
  assert.ok(!richReasonOf(text, '곰돌이왕만두').includes('초당할머니'));
  const ps = [
    N('dh', 'dining', 0, 0, '동화가든 본점', dh, 90), N('ch', 'dining', 0.2, 0, '초당할머니순두부', ch, 88),
    N('hj', 'dining', 0.5, 0.1, '형제칼국수', hj, 70), N('gal', 'dining', 0.3, 0.1, '교동 갈비', '숯불 돼지갈비', 65),
    N('bap', 'dining', 0.4, 0, '중앙시장 국밥', '뜨끈한 국밥 한 그릇', 50),
    P('c1', 'cafe', 0.1, 0.1), P('c2', 'cafe', 0.6, 0), P('st', 'stay', 0.25, 0.05),
  ];
  assert.deepEqual([menuGroupOf(ps[0]), menuGroupOf(ps[1])], ['순두부', '순두부']);
  // 이유가 비어도 카카오 세부 업종(순두부)으로 같은 메뉴군
  assert.equal(menuGroupOf({ ...ps[0], reason: '', subCategory: '순두부' }), '순두부');
  for (const variant of [0, 1, 2]) {
    const ids = planTrip(ps, 2, 'car', { variant }).stops.map((s) => s.place.id);
    assert.ok(ids.filter((id) => id === 'dh' || id === 'ch').length <= 1, `${variant}: ${ids}`);
  }
});

test('㉑ 관광지 유형: 1일차 바다 → 2일차 시장·문화명소(해변 2번 금지) · 해변뿐이면 허용 · 카카오 세부 업종 끝 칸', () => {
  const S = (id, dn, de, name, sub = '') => P(id, 'spot', dn, de, 50, { name, subCategory: sub });
  const spots = [
    S('kp', 0.3, 0.3, '경포해수욕장', '해수욕장,해변'), S('gm', 0.4, 0.2, '강문해변', '해수욕장,해변'),
    S('mk', 1.5, 0, '강릉중앙시장', '전통시장'), S('oj', 2.0, 0.5, '오죽헌', '문화유적'),
  ];
  assert.deepEqual(spots.map(spotTypeOf), ['beach', 'beach', 'culture_market', 'culture_market']);
  assert.equal(spotTypeOf(SET[0]), null);
  for (const variant of [0, 1, 2]) {
    const types = planTrip([...SET, ...spots], 2, 'car', { variant }).stops.filter((s) => s.kind === 'spot').map((s) => spotTypeOf(s.place));
    assert.equal(types.length, 2);
    assert.equal(new Set(types).size, 2, `${variant}: ${types}`);
  }
  // 관광지가 해변뿐이면 칸을 비우지 않고 둘 다 해변
  assert.equal(planTrip([...SET, spots[0], spots[1]], 2, 'car').stops.filter((s) => s.kind === 'spot').length, 2);
  assert.deepEqual(categoryOf('음식점 > 한식 > 칼국수'), { subCategory: '칼국수', categoryLabel: '한식 · 칼국수' });
  assert.deepEqual(categoryOf('음식점 > 카페 > 커피전문점'), { subCategory: '커피전문점', categoryLabel: '카페 · 커피전문점' });
  assert.deepEqual(categoryOf(''), { subCategory: '', categoryLabel: '' });
});

test('㉒ 추천 이유 범위: 제목 줄(1. 이름) 아래 같은 들여쓰기 글머리표는 그 가게 설명 · 다음 **굵은 이름** 줄에서 끝', () => {
  const text = '1. **형제칼국수**\n- 대표 메뉴는 얼큰한 장칼국수와 감자옹심이, 현지인 단골이 많아요.\n**대풍칼국수**\n- 바지락 칼국수가 시원하고 푸짐한 노포예요.';
  const r = richReasonOf(text, '형제칼국수');
  assert.match(r, /장칼국수/);
  assert.ok(!/바지락|대풍/.test(r), r);
  assert.match(richReasonOf(text, '대풍칼국수'), /바지락/);
});

// ---------- A등급 패키지: 점수 가중치·저녁/대안 규칙·AI 성향·블로그·핫플·복원·빼기·카톡 일정표·주차장 ----------
const G4 = ['ChatGPT', 'Claude', 'Gemini', '구글 AI 개요'];
const NV = ['네이버 AI 브리핑', '네이버 AI탭'];

test('㉓ GenRank 점수 가중치: (100−점수)×0.015km · 100점 차이면 1km 더 가도 고득점 맛집을 넣는다', () => {
  assert.equal(scoreCost({ score: 100 }), 0);
  assert.ok(Math.abs(scoreCost({ score: 0 }) - 1.5) < 1e-9);
  assert.equal(scoreCost({ score: 150 }), 0); // 0~100으로 자름
  const ps = [P('c', 'cafe', 0, 0), P('lo1', 'dining', 0.1, 0, 10), P('lo2', 'dining', -0.1, 0, 10), P('hi', 'dining', 0.6, 0, 100)];
  const ids = planTrip(ps, 1, 'car').stops.map((s) => s.place.id);
  assert.equal(ids.length, 3);
  assert.ok(ids.includes('hi'), String(ids)); // 예전(점수 × 1e-4)엔 lo1·lo2 만 골랐다
});

test('㉔ 1일차 저녁 고정·바꾸기 대안에도 식사 칸 규칙: 고른 포차는 저녁으로 · 낮 대안에 포차·갈비·중복 순두부 없음', () => {
  const ps = [
    P('st', 'stay', 0, 0),
    N('kal', 'dining', 0.1, 0, '장칼국수 집', '얼큰한 장칼국수'), N('pocha', 'dining', 2, 0, '강문 포장마차', '해산물 안주와 바다 야경'),
    N('bab', 'dining', 3, 0, '꼬막 비빔밥', '꼬막비빔밥이 유명'), P('c1', 'cafe', 1, 0), P('c2', 'cafe', 2.5, 0),
  ];
  const plan = planTrip(ps, 2, 'car', { mustIncludeIds: ['kal', 'pocha', 'bab'] });
  assert.deepEqual([plan.stops[2].label, plan.stops[2].place.id], ['저녁', 'pocha']); // 예전엔 숙소에 가장 가까운 kal 이 저녁 → 포차가 낮 칸
  assert.ok(plan.stops.filter((s) => s.kind === 'dining' && s.meal === 'day').every((s) => !isNightOnly(s.place)));
  // 바꾸기 대안(낮 점심 칸): 가장 가까워도 포장마차·갈비(저녁 전용)·코스에 이미 있는 순두부는 빠진다
  const kal = N('kal', 'dining', 0, 0, '장칼국수 집'), sun = N('sun', 'dining', 3, 0, '초당 순두부'), c1 = P('c1', 'cafe', 1, 0);
  const cand = [
    kal, sun, c1, N('pocha', 'dining', 0.05, 0, '강문 포장마차'), N('sun2', 'dining', 0.1, 0, '할머니 순두부', '맑은 순두부'),
    N('gal', 'dining', 0.15, 0, '교동 갈비', '숯불 돼지갈비'), N('bab', 'dining', 0.5, 0, '꼬막 비빔밥'),
  ];
  assert.deepEqual(alternativesFor(kal, [kal, c1, sun], cand, 3, slotsFor(1)[0]).map((a) => a.id), ['bab']);
  assert.equal(alternativesFor(kal, [kal, c1, sun], cand)[0].id, 'pocha'); // 칸을 안 주면 예전처럼 거리 순
  // 규칙을 어기지 않는 대안이 하나도 없으면 어긴 곳이라도 보여 준다(바꾸기 버튼이 죽지 않게)
  assert.deepEqual(alternativesFor(kal, [kal, c1, sun], [kal, sun, c1, cand[3]], 3, slotsFor(1)[0]).map((a) => a.id), ['pocha']);
});

test('㉕ AI 성향별 3코스: 만장일치·네이버·글로벌 우선 · 블로그 쏠림 제외 · 후보가 모자라면 전체 풀로 보충', () => {
  const A = (id, dn, ais, extra = {}) => P(id, 'dining', dn, 0, 50, { ais, ...extra });
  // 6 × 추천 안 한 비율 + (0곳이면 4): 만장일치 6곳 0 · 4곳 2 / 네이버 2곳 0 · 1곳 3 · 0곳 10
  assert.equal(aiModePenalty(A('x', 0, [...G4, ...NV]), 'consensus'), 0);
  assert.ok(Math.abs(aiModePenalty(A('x', 0, G4), 'consensus') - 2) < 1e-9);
  assert.equal(aiModePenalty(A('x', 0, G4), 'naver'), 10);
  assert.equal(aiModePenalty(A('x', 0, ['ChatGPT', '네이버 AI탭']), 'naver'), 3);
  assert.equal(aiModePenalty(A('x', 0, NV), 'naver'), 0);
  assert.equal(aiModePenalty(A('x', 0, NV), 'global'), 10);
  assert.equal(aiModePenalty(A('x', 0, NV)), 0); // 모드 없음
  assert.equal(aiModePenalty(P('s', 'stay', 0, 0), 'naver'), 0); // 숙소·관광지는 AI 집계 대상 아님
  const c = P('c', 'cafe', 0, 0);
  const set = [c, A('g1', 0.1, G4), A('g2', -0.1, G4), A('n1', 0.5, NV), A('n2', -0.5, NV)];
  const dining = (opts) => planTrip(set, 1, 'car', opts).stops.filter((s) => s.kind === 'dining').map((s) => s.place.id).sort();
  assert.deepEqual(dining({}), ['g1', 'g2']); // 기본 = 가장 짧은 동선
  assert.deepEqual(dining({ aiMode: 'naver' }), ['n1', 'n2']);
  assert.deepEqual(dining({ aiMode: 'global' }), ['g1', 'g2']);
  assert.ok(dining({ aiMode: 'consensus' }).length === 2 && planTrip([...set, A('u', 0.3, [...G4, ...NV])], 1, 'car', { aiMode: 'consensus' }).stops.some((s) => s.place.id === 'u'));
  assert.equal(planTrip([c, A('g1', 0.1, G4), A('g2', -0.1, G4)], 1, 'car', { aiMode: 'naver' }).stops.length, 3); // 네이버 추천이 없어도 코스는 채운다
  // 블로그 쏠림: blogBias 또는 출처 1종 이하 → 뒤로
  const blog = [c, A('b1', 0.1, G4, { blogBias: true }), A('b2', -0.1, G4, { sourceKinds: 1 }), A('ok1', 0.6, G4), A('ok2', -0.6, G4)];
  assert.deepEqual([isBlogSkewed(blog[1]), isBlogSkewed(blog[2]), isBlogSkewed(blog[3]), isBlogSkewed(P('s', 'stay', 0, 0, 50, { sourceKinds: 0 }))], [true, true, false, false]);
  const pick = (noBlogBias) => planTrip(blog, 1, 'car', { noBlogBias }).stops.filter((s) => s.kind === 'dining').map((s) => s.place.id).sort();
  assert.deepEqual(pick(false), ['b1', 'b2']);
  assert.deepEqual(pick(true), ['ok1', 'ok2']);
});

test('㉖ AI 줄서기 예보: AI 4곳+ 또는 3곳+·언급 12+ 핫플은 2일차 10:30 아점(오픈런)에 · 카드 뱃지·카톡 일정표 표시', () => {
  const H = (ais, m = 3, kind = 'dining') => P('h', kind, 0, 0, 50, { ais, mentions4w: m });
  assert.equal(isAiHot(H(G4)), true);
  assert.equal(isAiHot(H(G4.slice(0, 3), 12)), true);
  assert.equal(isAiHot(H(G4.slice(0, 3), 11)), false);
  assert.equal(isAiHot(H([...G4, ...NV], 30, 'cafe')), false);
  const ps = [
    P('H', 'dining', 0, 0, 50, { ais: [...G4, '네이버 AI탭'] }), P('d1', 'dining', 0.05, 0), P('d2', 'dining', 0, 0.05), P('dn', 'dining', 0.3, 0),
    P('st', 'stay', 0.32, 0), N('S1', 'spot', 0.02, 0.02, '해변A'), N('S2', 'spot', 0.03, -0.02, '시장A'),
    P('ca', 'cafe', 0.01, 0.03), P('cb', 'cafe', -0.02, 0.01),
  ];
  const plan = planTrip(ps, 2, 'car');
  const at = plan.stops.find((s) => s.place.id === 'H');
  assert.deepEqual([at.day, at.time, at.label], [2, '10:30', '아점']);
  assert.equal(waitForecast(at), 'openrun');
  assert.equal(waitForecast(plan.stops.find((s) => s.place.id === 'd1') || plan.stops[1]), null);
  assert.match(tripShareText(plan, '강릉시', 'https://x/trip?c=a'), /10:30 장소H\(⏰오픈런\)/);
});

test('㉗ 공유 링크 복원: 1~2곳이 후보에서 빠져도 남은 곳은 지키고 빠진 칸만 채움 · 일행 거부권(✕ 여긴 빼기)', () => {
  const plan = planTrip(SET, 2, 'car');
  const ids = plan.stops.map((s) => s.place.id);
  const full = restoreTrip(SET, ids, 2, 'car');
  assert.deepEqual([full.missing, full.plan.stops.map((s) => s.place.id)], [0, ids]);
  const gone = [ids[1], ids[4]];
  const pool = SET.filter((p) => !gone.includes(p.id));
  assert.equal(planFromIds(pool, ids, 2, 'car'), null); // 예전: 통째로 버림
  const part = restoreTrip(pool, ids, 2, 'car');
  const got = part.plan.stops.map((s) => s.place.id);
  assert.equal(part.missing, 2);
  assert.equal(got.length, 6);
  assert.ok(ids.filter((id) => !gone.includes(id)).every((id) => got.includes(id)), String(got));
  assert.equal(restoreTrip([], ids, 2, 'car'), null);
  // ✕ 여긴 빼기: 그 곳만 빠지고 나머지 5곳은 그대로 · 원본 대비 1곳 교체
  const next = vetoStop(SET, plan, 1);
  const nIds = next.stops.map((s) => s.place.id);
  assert.equal(nIds.length, 6);
  assert.ok(!nIds.includes(ids[1]) && ids.filter((_, i) => i !== 1).every((id) => nIds.includes(id)), String(nIds));
  assert.equal(changedFrom(ids, nIds), 1);
  const again = vetoStop(SET, next, 5, { excludeIds: [ids[1]] }).stops.map((s) => s.place.id);
  assert.ok(!again.includes(ids[1]) && !again.includes(nIds[5]), String(again)); // 앞서 뺀 곳이 되살아나지 않음
  assert.ok(planTrip(SET, 2, 'car', { excludeIds: ['d1'] }).stops.every((s) => s.place.id !== 'd1'));
});

test('㉘ 카톡방 일정표: 머리줄(지역·일정·수단·총 km·되돌아감) · 날짜별 줄 · 수정 링크 · 좌표 없으면 거리 생략', () => {
  const plan = planTrip(SET, 2, 'car');
  const lines = tripShareText(plan, '강릉시', 'https://x/trip?c=abc').split('\n');
  assert.equal(lines[0], `🗺️ [강릉시 1박 2일 · 자가용] 총 ${plan.totalKm}km · 되돌아감 0번`);
  assert.match(lines[1], /^1일차: 12:00 장소\w+ → 14:30 /);
  assert.match(lines[2], /^2일차: 11:30 /);
  assert.equal(lines[3], '👉 마음에 안 드는 곳 1곳 빼기: https://x/trip?c=abc');
  const none = planTrip([P('x1', 'dining', null, null), P('y1', 'cafe', null, null)], 1, 'walk');
  assert.equal(tripShareText(none, '제주시', 'L').split('\n')[0], '🗺️ [제주시 당일치기 · 도보]');
  // 되돌아감: 0km → 5km 갔다가 다시 0.2km 로 오면 1번
  const a = P('a', 'dining', 0, 0), b = P('b', 'cafe', 5, 0), a2 = P('a2', 'dining', 0.2, 0);
  assert.equal(backtrackCount(assemble([a, b, a2], slotsFor(1), [a, b, a2], 1, 'car', a)), 1);
  assert.equal(backtrackCount(plan), 0);
});

test('㉙ 카카오 조회: 맛집 FD6·카페 CE7 우선 · 주차장(PK6·세부 업종 주차장)은 좌표로 쓰지 않음', () => {
  assert.deepEqual([LOOKUP_CATEGORY.dining, LOOKUP_CATEGORY.cafe, LOOKUP_CATEGORY.stay], ['FD6', 'CE7', undefined]);
  const park = { id: '1', place_name: '테라로사 커피공장 주차장', x: '128.90', y: '37.70', category_group_code: 'PK6', category_name: '교통,수송 > 주차장' };
  const cafe = { id: '2', place_name: '테라로사 커피공장', x: '128.95', y: '37.71', category_group_code: 'CE7', category_name: '음식점 > 카페 > 커피전문점' };
  assert.equal(isParkingDoc(park), true);
  assert.equal(isParkingDoc({ ...park, category_group_code: '' }), true); // 분류 코드가 없어도 세부 업종이 주차장이면
  assert.equal(isParkingDoc(cafe), false);
  const hit = firstUsableHit([park, cafe]);
  assert.deepEqual([hit.lng, hit.lat, hit.subCategory], [128.95, 37.71, '커피전문점']);
  assert.equal(firstUsableHit([park]), null);
  assert.equal(firstUsableHit([{ ...cafe, x: undefined }]), null);
  assert.equal(firstUsableHit([]), null);
});

// ---------- AI 성향 3코스 실데이터 형태(강릉: 네이버만 · 글로벌만 · 공통) · 저녁 균형 · U턴 · trip-info ----------
const ALL6 = [...G4, ...NV];
const nvCount = (p) => p.ais.filter((a) => NV.includes(a)).length;
const glCount = (p) => p.ais.filter((a) => G4.includes(a)).length;

test('㉚ 강릉 실데이터 형태: 3개 AI 모드가 서로 다른 코스 · 네이버 0곳 추천(이모네생선찜·형제칼국수)은 네이버 코스에 없음 · 되돌아감 0', () => {
  const A = (id, kind, dn, de, ais, extra = {}) => P(id, kind, dn, de, 50, { ais, ...extra });
  const ps = [
    P('ST', 'stay', 0, 0),
    // 글로벌 AI만(숙소 바로 옆): 예전엔 거리만으로 세 모드 모두 저녁·점심에 고정됐다
    A('imone', 'dining', 0.15, 0, G4, { name: '이모네생선찜', reason: '생선찜이 유명해요' }),
    A('hj', 'dining', 0.5, 0.1, ['ChatGPT', 'Claude', 'Gemini'], { name: '형제칼국수', reason: '얼큰한 장칼국수' }),
    A('g3', 'dining', 0.7, -0.1, G4), A('gc1', 'cafe', 0.3, 0.2, G4), A('gc2', 'cafe', 0.6, -0.2, G4),
    // 네이버 AI만(숙소 남쪽)
    A('n1', 'dining', -0.5, 0, NV), A('n2', 'dining', -0.7, 0.2, NV), A('n3', 'dining', -0.4, -0.2, NV),
    A('nc1', 'cafe', -0.6, -0.1, NV), A('nc2', 'cafe', -0.3, 0.2, NV),
    // 6개 AI 공통(숙소 동쪽 1.4km)
    A('m1', 'dining', 0, 1.4, ALL6), A('m2', 'dining', 0.2, 1.6, ALL6), A('m3', 'dining', -0.2, 1.5, ALL6),
    A('mc1', 'cafe', 0.1, 1.3, ALL6), A('mc2', 'cafe', -0.1, 1.7, ALL6),
  ];
  const plans = Object.fromEntries(['consensus', 'naver', 'global'].map((aiMode) => [aiMode, planTrip(ps, 2, 'car', { aiMode })]));
  const key = (p) => p.stops.map((s) => s.place.id).join(',');
  assert.equal(new Set(Object.values(plans).map(key)).size, 3, Object.values(plans).map(key).join(' | '));
  const rated = (p) => p.stops.filter((s) => s.kind === 'dining' || s.kind === 'cafe').map((s) => s.place);
  for (const [m, p] of Object.entries(plans)) {
    assert.equal(p.stops.length, 6, `${m}: ${key(p)}`); // 마무리 카페까지 다 채움
    assert.ok(!p.skippedFinale, m);
    assert.equal(backtrackCount(p), 0, `${m}: ${key(p)}`); // U턴·역주행 금지 규칙 유지
    assert.equal(p.stops[3].place.id, 'ST');
  }
  // 네이버 AI 로컬: 저녁도 네이버 추천 곳 · 네이버 0곳 추천(이모네생선찜·형제칼국수)은 숙소 옆이어도 빠진다
  assert.ok(rated(plans.naver).every((p) => nvCount(p) >= 1), key(plans.naver));
  assert.ok(!rated(plans.naver).some((p) => p.id === 'imone' || p.id === 'hj'), key(plans.naver));
  assert.notEqual(plans.naver.stops[2].place.id, 'imone');
  // 글로벌 AI 대표: 글로벌 0곳 추천(네이버만)은 없음 · 숙소 옆 글로벌 추천 이모네생선찜이 저녁
  assert.ok(rated(plans.global).every((p) => glCount(p) >= 1), key(plans.global));
  assert.equal(plans.global.stops[2].place.id, 'imone');
  // 6대 AI 만장일치: 6곳 모두 추천한 곳이 저녁 포함 3곳 이상 · AI 수 평균이 네이버 코스보다 높다
  assert.equal(plans.consensus.stops[2].place.id, 'm1');
  assert.ok(rated(plans.consensus).filter((p) => p.ais.length === 6).length >= 3, key(plans.consensus));
  const avg = (p) => rated(p).reduce((t, q) => t + q.ais.length, 0) / rated(p).length;
  assert.ok(avg(plans.consensus) > avg(plans.naver), `${avg(plans.consensus)} ${avg(plans.naver)}`);
});

test('㉛ 1일차 저녁 균형: AI 성향을 따지되 숙소에서 멀리 튀지 않는다(자가용 4km 안 후보부터)', () => {
  const A = (id, kind, dn, de, ais) => P(id, kind, dn, de, 50, { ais });
  const base = [
    P('ST', 'stay', 0, 0), A('a', 'dining', 0.2, 0, G4), A('b', 'dining', 0.4, 0.3, G4), A('c', 'dining', -0.3, 0.2, G4),
    A('far', 'dining', 8, 0, NV), A('k1', 'cafe', 0.1, 0.1, NV), A('k2', 'cafe', 0.3, -0.1, NV),
  ];
  // 네이버 추천 맛집이 숙소에서 10km(길) 밖뿐이면 저녁은 숙소 옆(네이버 0곳이어도)
  assert.equal(planTrip(base, 2, 'car', { aiMode: 'naver' }).stops[2].place.id, 'a');
  // 숙소 2.5km(길) 안에 네이버 추천 맛집이 있으면 0.25km 옆 네이버 0곳 맛집 대신 그곳
  const withNear = [...base, A('nv', 'dining', 2, 0, NV)];
  assert.equal(planTrip(withNear, 2, 'car', { aiMode: 'naver' }).stops[2].place.id, 'nv');
  assert.equal(planTrip(withNear, 2, 'car', { aiMode: 'global' }).stops[2].place.id, 'a');
  assert.equal(planTrip(withNear, 2, 'car').stops[2].place.id, 'a'); // 모드 없음 = 예전처럼 가장 가까운 곳
  assert.deepEqual([MODES.car.dinnerKm, MODES.transit.dinnerKm, MODES.walk.dinnerKm], [4, 2.5, 1]);
});

test('㉜ U턴·되돌아감: A→B→A 꺾임 = AB 만큼 · 직진·직각 0 · 마무리 카페는 직전 장소 가까이 + 되돌아가지 않는 곳만', () => {
  const a = P('a', 'dining', 0, 0), b = P('b', 'cafe', 5, 0);
  assert.ok(Math.abs(turnKm(a, b, P('a2', 'dining', 0, 0)) - 5 * ROAD_FACTOR) < 0.05);
  assert.equal(turnKm(a, b, P('s', 'dining', 10, 0)), 0); // 직진
  assert.equal(turnKm(a, b, P('r', 'dining', 5, 5)), 0); // 직각
  assert.equal(turnKm(undefined, b, a), 0);
  assert.equal(turnKm(a, b, P('n', 'dining', null, null)), 0);
  // 마무리 카페: 직전 장소(b) 0.6km 옆은 됨 · 출발지(a) 옆으로 되돌아가는 곳은 안 됨 · 도보는 1km 안만
  assert.equal(finaleOk([a, b], P('f1', 'cafe', 5.5, 0), 'car'), true);
  assert.equal(finaleOk([a, b], P('f2', 'cafe', 0.3, 0), 'car'), false);
  assert.equal(finaleOk([a, b], P('f3', 'cafe', 6, 0), 'car'), true);
  assert.equal(finaleOk([a, b], P('f3', 'cafe', 6, 0), 'walk'), false);
  // 0 → 4km 갔다가 1.5km 로 돌아온 뒤 0.5km(출발지 옆) 카페 = 되돌아감
  const route = [a, P('b4', 'cafe', 4, 0), P('c15', 'dining', 1.5, 0)], back = P('f4', 'cafe', 0.5, 0);
  assert.equal(returnsBack(route, back), true);
  assert.equal(finaleOk(route, back, 'car'), false);
  assert.equal(returnsBack([a, P('b1', 'cafe', 1, 0)], P('f5', 'cafe', 0.2, 0)), false); // 바로 앞 장소는 되돌아감 아님
  assert.equal(finaleOk([a], P('x', 'cafe', null, null), 'car'), true); // 좌표 없으면 판단하지 않음
});

test('㉝ trip-info: 대표 메뉴 칩(다른 가게 구절 제외) · 브레이크타임·휴무 · 1인 가격대 · 예상 경비 · 숙소 예산 검색어', () => {
  const ch = { name: '초당할머니순두부', kind: 'dining', reason: '맑은 순두부가 담백해요. 짬뽕순두부는 동화가든 본점이 유명해요.' };
  assert.deepEqual(menuChips(ch, ['동화가든 본점']), ['순두부']); // 동화가든 이야기 구절은 뺀다
  assert.deepEqual(menuChips(ch), ['짬뽕순두부']); // 긴 이름이 짧은 이름을 품으면 긴 것만
  assert.deepEqual(menuChips({ name: '카페X', kind: 'cafe', subCategory: '젤라또' }), ['젤라또']);
  assert.deepEqual(menuChips({ name: '호텔', kind: 'stay', reason: '순두부' }), []);
  assert.deepEqual(noticeChips({ name: '형제칼국수', kind: 'dining', reason: '브레이크타임 15:00~17:00, 화요일 휴무예요.' }), ['브레이크타임 15:00~17:00', '화요일 휴무']);
  assert.deepEqual(noticeChips({ name: 'x', kind: 'dining', reason: '연중무휴로 운영해요' }), ['연중무휴']);
  assert.deepEqual(noticeChips({ name: 'x', kind: 'dining', reason: '' }), []);
  assert.deepEqual(priceOf('dining', '순두부'), { min: 10000, max: 15000 });
  assert.deepEqual(priceOf('dining', null, true), { min: 20000, max: 30000 });
  assert.deepEqual(priceOf('dining', null), { min: 10000, max: 20000 });
  assert.deepEqual(priceOf('cafe', null), { min: 6000, max: 10000 });
  assert.equal(priceOf('stay', null), null);
  assert.deepEqual([wonText({ min: 10000, max: 15000 }), wonText({ min: 6000, max: 10000 }), wonText({ min: 200000, max: null })], ['1~1.5만 원', '6천~1만 원', '20만 원 이상']);
  const meals = [{ min: 10000, max: 15000 }, { min: 6000, max: 10000 }, null];
  assert.deepEqual(tripCost(meals, { min: 60000, max: 100000 }, 2), { food: { min: 32000, max: 50000 }, stay: { min: 60000, max: 100000 }, total: { min: 90000, max: 150000 }, count: 2 });
  assert.equal(tripCost(meals, { min: 200000, max: null }).total.max, null); // 호캉스 = 상한 없음
  assert.deepEqual(tripCost(meals, null).total, { min: 30000, max: 50000 });
  assert.deepEqual(stayQueries('강릉시', 'hotel'), ['강릉시 비즈니스호텔', '강릉시 가성비 호텔', '강릉시 인기 호텔', '강릉시 호텔']);
  assert.deepEqual(stayQueries('강릉시', 'hotel', 'mid'), ['강릉시 인기 호텔', '강릉시 호텔']);
  assert.deepEqual(stayQueries('강릉시', 'pension', 'luxury'), ['강릉시 풀빌라', '강릉시 펜션']);
  assert.deepEqual(stayQueries('강릉시', 'camp'), []);
});

test('㉞ 같은 장소 이름 중복 금지: 저녁 \'강릉 중앙시장\'(맛집) · 관광지 \'강릉중앙시장\'은 한 번만 · 후보가 그것뿐이면 예외', () => {
  assert.equal(normName('강릉 중앙시장'), normName('강릉중앙시장'));
  assert.equal(normName(' 카페·툇마루 (초당) '), '카페툇마루초당');
  const N = (id, kind, dn, de, name, score = 50) => P(id, kind, dn, de, score, { name });
  // 숙소 바로 옆 맛집 '강릉 중앙시장' = 1일차 저녁. 같은 자리 관광지 '강릉중앙시장'은 이름만 붙여 쓴 같은 곳.
  const all = [
    N('m', 'dining', 0.2, 0, '강릉 중앙시장', 80), N('d1', 'dining', 1.5, 0.5, '형제칼국수'), N('d2', 'dining', -1.2, 0.4, '초당순두부'), N('d3', 'dining', 2.0, -0.5, '해물뚝배기집'),
    N('c1', 'cafe', 1.0, 0.2, '카페A'), N('c2', 'cafe', -0.8, 0.3, '카페B'), N('c3', 'cafe', 1.8, 0.1, '카페C'),
    N('s', 'stay', 0, 0, '시내호텔'),
    N('ms', 'spot', 0.25, 0.05, '강릉중앙시장', 99), N('sp2', 'spot', 2.5, 0.3, '오죽헌'), N('sp3', 'spot', -2.0, -0.2, '경포대'),
  ];
  for (const aiMode of ['consensus', 'naver', 'global']) {
    const plan = planTrip(all, 2, 'car', { aiMode });
    const names = plan.stops.map((s) => normName(s.place.name));
    assert.equal(new Set(names).size, names.length, `${aiMode}: ${plan.stops.map((s) => s.place.name).join(' → ')}`);
    assert.ok(plan.stops.some((s) => s.place.id === 'm') !== plan.stops.some((s) => s.place.id === 'ms'));
    // 바꾸기 대안에도 코스에 든 이름과 같은 곳은 없다
    for (const s of plan.stops) assert.ok(s.alternatives.every((a) => !plan.stops.some((o) => normName(o.place.name) === normName(a.name))));
  }
  // 관광지 후보가 '강릉중앙시장' 하나뿐이면 칸을 비우지 않고 넣는다(후보가 전혀 없을 때만 예외)
  const only = planTrip([N('m', 'dining', 0.2, 0, '강릉 중앙시장'), N('d1', 'dining', 1, 0, '형제칼국수'), N('c1', 'cafe', 0.5, 0, '카페A'), N('ms', 'spot', 0.25, 0, '강릉중앙시장')], 1, 'car');
  assert.deepEqual(only.stops.map((s) => s.kind), ['dining', 'spot', 'cafe', 'dining']);
});

test('㉟ 이번 주말 숙소 최저가 비교: 다가오는 토~일 1박(토=오늘~내일 · 일=다음 주 · 해 넘김) · 네이버 호텔 · 구글 호텔 링크', () => {
  assert.deepEqual(nextWeekendDates(new Date(2026, 11, 22, 10)), { checkIn: '2026-12-26', checkOut: '2026-12-27', label: '12/26(토)~12/27(일)' }); // 화
  assert.deepEqual(nextWeekendDates(new Date(2026, 11, 26, 23)), { checkIn: '2026-12-26', checkOut: '2026-12-27', label: '12/26(토)~12/27(일)' }); // 토
  assert.deepEqual(nextWeekendDates(new Date(2026, 11, 27, 9)), { checkIn: '2027-01-02', checkOut: '2027-01-03', label: '1/2(토)~1/3(일)' }); // 일
  assert.deepEqual(nextWeekendDates(new Date(2027, 1, 26, 9)), { checkIn: '2027-02-27', checkOut: '2027-02-28', label: '2/27(토)~2/28(일)' }); // 금
  const c = stayCompareLinks('강릉시', '세인트존스 호텔', new Date(2026, 11, 22, 10));
  assert.equal(c.label, '12/26(토)~12/27(일)');
  assert.ok(c.naver.startsWith('https://search.naver.com/search.naver?query='));
  assert.equal(new URL(c.naver).searchParams.get('query'), '강릉시 세인트존스 호텔 호텔 최저가 2026-12-26');
  assert.ok(c.naver.includes('+') && !c.naver.includes(' '));
  const g = new URL(c.google);
  assert.equal(`${g.origin}${g.pathname}`, 'https://www.google.com/travel/hotels');
  assert.equal(g.searchParams.get('q'), '강릉시 세인트존스 호텔');
});
