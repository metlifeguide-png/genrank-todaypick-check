// 실행: npm test  (= node --test tests/)   ※ Node 22.18+ (TypeScript 타입 자동 제거)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  wilson, overlaps, markTies, classifySource, extractSnippets, tagHits, trendOf,
  buildCards, addDays, excludeRecent, orderCategories,
  makeRoom, encodeRoom, decodeRoom, applyVote, winnerOf, nearest, cardScore,
  AI_SURFACES, officialModelName, normDomain, weekDeltaOf, reasonOf, isPlatformName,
} from '../lib/scoring.ts';
import {
  sourceMix, isNaverBlog, pickDuel, rankSpread, duelRows, splitSummary, deltaLines, deltaHeadline, receiptText,
  domainLabel, domainDisplay, sourceSummary, aiPickLine, dissentLine, applyAiFilter, aiIndex, chipAiName,
} from '../lib/insights.ts';

test('윌슨 95% 구간: 50/100 은 약 0.40~0.60, 0건이면 [0,1]', () => {
  const [lo, hi] = wilson(50, 100);
  assert.ok(Math.abs(lo - 0.4038) < 0.001, `lo=${lo}`);
  assert.ok(Math.abs(hi - 0.5962) < 0.001, `hi=${hi}`);
  assert.deepEqual(wilson(0, 0), [0, 1]);
  const [l0, h0] = wilson(0, 10);
  assert.equal(l0, 0);
  assert.ok(h0 > 0 && h0 < 0.35);
});

test('구간 겹침과 동률 판정', () => {
  assert.equal(overlaps([0.1, 0.3], [0.29, 0.5]), true);
  assert.equal(overlaps([0.1, 0.3], [0.31, 0.5]), false);
  const tied = markTies([
    { id: 'a', rate: 0.6, ci: wilson(12, 20) },
    { id: 'b', rate: 0.5, ci: wilson(10, 20) },
  ]);
  assert.equal(tied[0].tie, 'leader-tied');
  assert.equal(tied[1].tie, 'tied-with-leader');
  const clear = markTies([
    { id: 'a', rate: 0.9, ci: wilson(180, 200) },
    { id: 'b', rate: 0.1, ci: wilson(20, 200) },
  ]);
  assert.equal(clear[0].tie, 'leader-clear');
  assert.equal(clear[1].tie, 'behind');
  assert.deepEqual(markTies([]), []);
});

test('출처 분류: 지도·블로그·유튜브·기타', () => {
  assert.equal(classifySource('map.naver.com'), 'map');
  assert.equal(classifySource('m.place.naver.com'), 'map');
  assert.equal(classifySource('place.map.kakao.com'), 'map');
  assert.equal(classifySource('blog.naver.com'), 'blog');
  assert.equal(classifySource('foodie.tistory.com'), 'blog');
  assert.equal(classifySource('www.youtube.com'), 'youtube');
  assert.equal(classifySource('youtu.be'), 'youtube');
  assert.equal(classifySource('namu.wiki'), 'other');
});

test('상황 태그: 가게 이름 주변 글에서만 낱말을 찾는다', () => {
  const text = '성수 한식당 가는 단체석과 룸이 있어 회식에 좋아요. ' + 'x'.repeat(300) + ' 다른집은 데이트 분위기.';
  const snips = extractSnippets(text, '한식당 가');
  assert.equal(snips.length, 1);
  assert.deepEqual(tagHits(snips, 'hoesik').sort(), ['단체', '룸', '회식'].sort());
  assert.deepEqual(tagHits(snips, 'date'), []);
  assert.deepEqual(tagHits(snips, null), []);
});

test('4주 추세: 첫 주 대비 마지막 주 추천 AI 수', () => {
  const pts = [
    { week_start: '2026-11-22', entity_id: 'e', model_id: 'm1', mentioned: true },
    { week_start: '2026-11-22', entity_id: 'e', model_id: 'm2', mentioned: false },
    { week_start: '2026-12-13', entity_id: 'e', model_id: 'm1', mentioned: true },
    { week_start: '2026-12-13', entity_id: 'e', model_id: 'm2', mentioned: true },
  ];
  assert.equal(trendOf(pts, 'e').trend, 'up');
  assert.deepEqual(trendOf(pts, 'e').series.map((s) => s.value), [1, 2]);
  assert.equal(trendOf(pts, 'none').trend, 'none');
});

test('카드 만들기: 추천 AI 수·만장일치·점수 순서', () => {
  const ent = (id, name, rank) => ({ id, name, rank });
  const input = {
    question: { slug: 'q', text: 'q' },
    week_start: '2026-12-13',
    models: [{ model_id: 'm1', name: 'A' }, { model_id: 'm2', name: 'B' }, { model_id: 'm3', name: 'C' }],
    responses: [
      { model_id: 'm1', status: 'ok', response_text: '가게일 회식 단체석', entities: [ent('x', '가게일', 1), ent('y', '가게이', 2)], citations: [{ url: 'https://map.naver.com/1', domain: 'map.naver.com' }] },
      { model_id: 'm2', status: 'ok', response_text: '', entities: [ent('x', '가게일', 1)], citations: [{ url: 'https://blog.naver.com/2', domain: 'blog.naver.com' }] },
      { model_id: 'm3', status: 'ok', response_text: '', entities: [ent('x', '가게일', 2)], citations: [] },
      { model_id: 'm4', status: 'failed', response_text: '', entities: [ent('y', '가게이', 1)], citations: [] },
    ],
    cells: [
      { model_id: 'm1', entity_id: 'x', trials: 12, mentions: 10 },
      { model_id: 'm1', entity_id: 'y', trials: 12, mentions: 3 },
    ],
    entities: [{ id: 'x', name: '가게일' }, { id: 'y', name: '가게이' }],
    history: [],
  };
  const cards = buildCards(input, 'hoesik');
  assert.equal(cards[0].id, 'x');
  assert.equal(cards[0].aiCount, 3);
  assert.equal(cards[0].aiTotal, 3, '실패한 응답(m4)은 분모에서 뺀다');
  assert.equal(cards[0].unanimous, true);
  assert.equal(cards[0].bestRank, 1);
  assert.deepEqual(cards[0].sources, { map: 1, blog: 1, youtube: 0, other: 0 });
  assert.ok(cards[0].tagHits.includes('회식'));
  assert.equal(cards[1].aiCount, 1);
  assert.equal(cards[1].unanimous, false);
  assert.equal(cardScore(3, 3, 1, 0), 80);
  assert.equal(cardScore(0, 0, 0, 9), 20, '태그 점수는 20점이 상한');
});

test('어제 먹은 식당 숨기기·메뉴 뒤로 보내기', () => {
  const recs = [
    { date: '2026-12-20', category: 'places-dining-chinese', entityId: 'x', name: '가' },
    { date: '2026-12-10', category: 'places-dining-korean', entityId: 'y', name: '나' },
  ];
  const { kept, hidden } = excludeRecent([{ id: 'x' }, { id: 'y' }, { id: 'z' }], recs, '2026-12-21');
  assert.deepEqual(kept.map((c) => c.id), ['y', 'z']);
  assert.deepEqual(hidden.map((c) => c.id), ['x']);
  const keys = ['places-dining', 'places-dining-korean', 'places-dining-chinese', 'places-cafes'];
  const o = orderCategories(keys, recs, '2026-12-21');
  assert.deepEqual(o.keys, ['places-dining', 'places-dining-korean', 'places-cafes', 'places-dining-chinese']);
  assert.deepEqual(o.demoted, ['places-dining-chinese']);
  assert.equal(addDays('2026-01-01', -1), '2025-12-31');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
});

test('투표 방: 한글 그대로 URL 왕복·한 사람 한 표·최다 득표', () => {
  const room = makeRoom('성수동', 'places-dining-korean', '2026-12-13', '2026-12-21', [
    { i: 'a', n: '성수 국밥집', a: 6 }, { i: 'b', n: '을지로 "노포" & 냉면', a: 4 },
  ]);
  const code = encodeRoom(room);
  assert.match(code, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(decodeRoom(code), room);
  assert.equal(decodeRoom('!!bad'), null);
  assert.equal(decodeRoom(encodeRoom({ ...room, t: [1] })), null, '득표 칸 수가 다르면 거절');

  let r = applyVote(room, 1, '민수');
  assert.equal(r.ok, true);
  assert.deepEqual(room.t, [0, 0], '원본은 그대로');
  const dup = applyVote(r.room, 0, ' 민수 ');
  assert.equal(dup.ok, false);
  r = applyVote(r.room, 0, '지영');
  assert.deepEqual(r.room.t, [1, 1]);
  assert.deepEqual(winnerOf(r.room), { index: 0, tied: true }, '동점이면 AI 추천 수가 많은 쪽');
  r = applyVote(r.room, 1, '현우');
  assert.deepEqual(winnerOf(r.room), { index: 1, tied: false });
  assert.equal(winnerOf(room), null);
  assert.deepEqual(decodeRoom(encodeRoom(r.room)), r.room);
});

// ---------- 킬러 업그레이드 ----------
test('6대 AI 공식 이름: 순서 고정·model_id 매핑·모르는 모델은 API 이름 그대로', () => {
  assert.deepEqual(AI_SURFACES.map((s) => s.name), ['ChatGPT', '네이버 AI 브리핑', '네이버 AI탭', 'Claude', 'Gemini', '구글 AI 개요']);
  assert.equal(officialModelName('openai/gpt-5.6-luna', 'GPT-5.6 Luna'), 'ChatGPT');
  assert.equal(officialModelName('anthropic/claude-opus', ''), 'Claude');
  assert.equal(officialModelName('google/gemini-3-pro', 'Gemini 3 Pro'), 'Gemini');
  assert.equal(officialModelName('google/ai-overviews', 'Google AI Overviews'), '구글 AI 개요');
  assert.equal(officialModelName('naver/hyperclova-x', '네이버 AI 브리핑'), '네이버 AI 브리핑');
  assert.equal(officialModelName('naver/ai-tab', 'Naver AI Tab'), '네이버 AI탭');
  assert.equal(officialModelName('acme/foo', 'Foo Bot'), 'Foo Bot');
  assert.equal(officialModelName('acme/foo'), 'acme/foo');
  for (const s of AI_SURFACES) assert.doesNotMatch(s.name, /깐깐|트렌디|성향|꼼꼼|센스/, '성격 의인화 금지');
});

test('도메인 정리와 네이버 블로그 판정', () => {
  assert.equal(normDomain('M.Blog.Naver.com'), 'blog.naver.com');
  assert.equal(normDomain('www.youtube.com'), 'youtube.com');
  assert.equal(isNaverBlog('blog.naver.com'), true);
  assert.equal(isNaverBlog('m.post.naver.com'), true);
  assert.equal(isNaverBlog('map.naver.com'), false);
  assert.equal(isNaverBlog('foodie.tistory.com'), false);
});

test('출처 거품: 네이버 블로그 70% 이상은 편식, 3곳 이상 고루면 탄탄', () => {
  const d = (...xs) => ({ domains: xs.map(([domain, count]) => ({ domain, count })) });
  const heavy = sourceMix(d(['blog.naver.com', 5], ['post.naver.com', 2], ['map.naver.com', 3]));
  assert.equal(heavy.total, 10);
  assert.ok(Math.abs(heavy.naverBlogShare - 0.7) < 1e-9);
  assert.equal(heavy.badge, 'blog-heavy', '정확히 70%도 편식');
  assert.equal(sourceMix(d(['blog.naver.com', 6], ['map.naver.com', 4])).badge, null, '60%는 편식 아님, 2곳뿐이라 탄탄도 아님');
  assert.equal(sourceMix(d(['map.naver.com', 2], ['youtube.com', 2], ['blog.naver.com', 1])).badge, 'solid');
  assert.equal(sourceMix(d(['map.naver.com', 4], ['youtube.com', 1], ['namu.wiki', 1])).badge, null, '한 곳이 절반 넘으면 고루가 아님');
  assert.equal(sourceMix(d(['blog.naver.com', 1])).badge, null, '인용 1건으로는 판정 안 함');
  assert.deepEqual(sourceMix(d()), { total: 0, shares: [], naverBlogShare: 0, badge: null });
});

test('지난주 대비 변동: 몇 계단·신규 진입·빠짐을 AI별로', () => {
  const p = (w, m, mentioned, rank) => ({ week_start: w, entity_id: 'e', model_id: m, mentioned, rank });
  const pts = [
    p('2026-11-29', 'openai/gpt', true, 9), // 오래된 주는 비교에 안 씀
    p('2026-12-06', 'openai/gpt', true, 5), p('2026-12-13', 'openai/gpt', true, 2),
    p('2026-12-06', 'google/gemini', false, null), p('2026-12-13', 'google/gemini', true, 4),
    p('2026-12-06', 'anthropic/claude', true, 3), p('2026-12-13', 'anthropic/claude', false, null),
    p('2026-12-06', 'naver/ai-tab', true, 1), p('2026-12-13', 'naver/ai-tab', true, 1),
    { week_start: '2026-12-13', entity_id: 'e', model_id: null, mentioned: true, rank: 1 }, // 모델 없는 점은 무시
    { week_start: '2026-12-13', entity_id: 'other', model_id: 'openai/gpt', mentioned: true, rank: 1 },
  ];
  const d = weekDeltaOf(pts, 'e', officialModelName);
  assert.equal(d.from, '2026-12-06');
  assert.equal(d.to, '2026-12-13');
  assert.equal(d.netSteps, 3);
  assert.equal(d.newCount, 1);
  assert.deepEqual(deltaLines(d), [
    'ChatGPT 5위→2위 (+3계단)',
    '네이버 AI탭 1위 그대로',
    'Claude 이번 주 추천에서 빠짐',
    'Gemini 신규 진입(4위)',
  ]);
  assert.equal(deltaHeadline(d), '이번 주 +3계단 · 신규 진입 AI 1곳 · 빠진 AI 1곳');
  const one = weekDeltaOf(pts.filter((x) => x.week_start === '2026-12-13'), 'e');
  assert.equal(one.from, null);
  assert.equal(deltaHeadline(one), '');
  const down = weekDeltaOf([p('a', 'm', true, 1), p('b', 'm', true, 4)], 'e');
  assert.deepEqual(deltaLines(down), ['m 1위→4위 (-3계단)']);
  assert.equal(deltaHeadline(down), '이번 주 -3계단');
});

test('추천 이유: 가게 이름 바로 뒤 첫 문장', () => {
  assert.equal(reasonOf('성수 국밥집: 회전이 빠르고 혼밥하기 편합니다. 포장도 됩니다.', '성수 국밥집'), '회전이 빠르고 혼밥하기 편합니다.');
  assert.equal(reasonOf('1. 을지로 냉면 - 육수가 진해요\n2. 다른 집', '을지로 냉면'), '육수가 진해요');
  assert.equal(reasonOf('없는 이름', '가게'), '');
  assert.equal(reasonOf('가게: ' + '가'.repeat(80), '가게', 10).length, 10);
});

test('추천 이유: 마크다운 기호·앞쪽 콜론을 걷어내고, 5자 미만이면 다음 문장', () => {
  assert.equal(reasonOf('1. **성수 국밥집**: 회전이 **빠르고** 혼밥하기 편해요. 포장도 돼요.', '성수 국밥집'), '회전이 빠르고 혼밥하기 편해요.');
  assert.equal(reasonOf('### __을지로 냉면__ - 좋아요. 육수가 진하고 면이 쫄깃해요.\n2. 다른 집', '을지로 냉면'), '육수가 진하고 면이 쫄깃해요.');
  assert.equal(reasonOf('- [강남 고깃집](https://x.y/1) : 룸이 있어 회식에 좋아요.', '강남 고깃집'), '룸이 있어 회식에 좋아요.');
  assert.equal(reasonOf('**가게** : 굿.\n2. **다른 집**: 넓고 조용해요.', '가게'), '', '짧은 문장뿐이면 다음 가게 설명을 끌어오지 않고 빈칸(다른 AI 답으로 넘어감)');
});

/** 6개 AI가 답한 판: x는 6곳 합의, y는 ChatGPT만 2위, z는 Claude만 1위로 민다(편차 최대). */
function duelInput() {
  const ent = (id, name, rank) => ({ id, name, rank });
  const c = (domain, k) => ({ url: `https://${domain}/${k}`, domain });
  const r = (model_id, entities, citations, text = '') => ({ model_id, status: 'ok', response_text: text, entities, citations });
  return {
    question: { slug: 'q', text: 'q' },
    week_start: '2026-12-13',
    models: [
      { model_id: 'openai/gpt-5.6-luna', name: 'GPT-5.6 Luna' }, { model_id: 'naver/briefing', name: '네이버 AI 브리핑' },
      { model_id: 'naver/ai-tab', name: '네이버 AI탭' }, { model_id: 'anthropic/claude', name: 'Claude' },
      { model_id: 'google/gemini', name: 'Gemini' }, { model_id: 'google/ai-overview', name: 'Google AI Overview' },
    ],
    responses: [
      r('openai/gpt-5.6-luna', [ent('x', '합의집', 1), ent('y', '보통집', 2)], [c('map.naver.com', 1), c('youtube.com', 2)], '합의집: 단체석이 넓어 팀 점심에 좋아요. 다음 문장.'),
      r('naver/briefing', [ent('x', '합의집', 2)], [c('blog.naver.com', 3), c('m.blog.naver.com', 4)]),
      r('naver/ai-tab', [ent('x', '합의집', 1)], [c('place.map.kakao.com', 5)]),
      r('anthropic/claude', [ent('z', '모험집', 1), ent('x', '합의집', 3)], [c('blog.naver.com', 6), c('blog.naver.com', 7), c('www.blog.naver.com', 8)]),
      r('google/gemini', [ent('x', '합의집', 1)], [c('namu.wiki', 9)]),
      r('google/ai-overview', [ent('x', '합의집', 2)], [c('map.naver.com', 10)]),
    ],
    cells: [],
    entities: [{ id: 'x', name: '합의집' }, { id: 'y', name: '보통집' }, { id: 'z', name: '모험집' }],
    history: [
      { week_start: '2026-12-06', entity_id: 'x', model_id: 'openai/gpt-5.6-luna', mentioned: true, rank: 4 },
      { week_start: '2026-12-13', entity_id: 'x', model_id: 'openai/gpt-5.6-luna', mentioned: true, rank: 1 },
      { week_start: '2026-12-06', entity_id: 'x', model_id: 'google/gemini', mentioned: false, rank: null },
      { week_start: '2026-12-13', entity_id: 'x', model_id: 'google/gemini', mentioned: true, rank: 1 },
    ],
  };
}

test('카드 새 칸: 공식 이름·AI별 순위·도메인 합산·변동·추천 이유', () => {
  const cards = buildCards(duelInput());
  const x = cards.find((k) => k.id === 'x');
  assert.deepEqual(x.modelNames, ['ChatGPT', '네이버 AI 브리핑', '네이버 AI탭', 'Claude', 'Gemini', '구글 AI 개요']);
  assert.deepEqual(x.perModel.map((p) => [p.name, p.rank]), [['ChatGPT', 1], ['네이버 AI 브리핑', 2], ['네이버 AI탭', 1], ['Claude', 3], ['Gemini', 1], ['구글 AI 개요', 2]]);
  assert.equal(x.domains[0].domain, 'blog.naver.com', 'm.·www. 를 떼고 합친다');
  assert.equal(x.domains[0].count, 5);
  assert.equal(x.reason, '단체석이 넓어 팀 점심에 좋아요.');
  assert.equal(x.delta.netSteps, 3);
  assert.equal(x.delta.newCount, 1);
  const z = cards.find((k) => k.id === 'z');
  assert.deepEqual(z.perModel.filter((p) => p.recommended).map((p) => p.name), ['Claude']);
  assert.deepEqual(z.perModel.find((p) => p.name === 'ChatGPT').domains, [], '추천 안 한 AI의 출처는 비운다');
  assert.equal(sourceMix(z).badge, 'blog-heavy', 'Claude 답은 블로그만 인용');
});

test('2장 대결: 안전픽 = 합의 최다, 모험픽 = AI별 순위 편차 최대', () => {
  const cards = buildCards(duelInput());
  const duel = pickDuel(cards);
  assert.equal(duel.safe.id, 'x');
  assert.equal(duel.adventure.id, 'z');
  assert.equal(duel.spread, 3, 'Claude 1위 vs 나머지 순위 밖(4)');
  assert.equal(rankSpread(cards.find((k) => k.id === 'x'), 4), 2);
  const rows = duelRows(duel.safe, duel.adventure);
  assert.deepEqual(rows.find((r) => r.name === 'Claude'), { name: 'Claude', safe: '3위', adventure: '1위', domains: ['blog.naver.com'] });
  assert.deepEqual(rows.find((r) => r.name === 'ChatGPT'), { name: 'ChatGPT', safe: '1위', adventure: '—', domains: [] });
  assert.equal(splitSummary(duel.adventure), 'Claude 1위 / 추천 안 함: ChatGPT·네이버 AI 브리핑·네이버 AI탭·Gemini·구글 AI 개요');
  assert.equal(pickDuel(cards.slice(0, 1)), null, '후보가 1곳이면 대결 없음');
  const flat = cards.map((k) => ({ ...k, perModel: k.perModel.map((p) => ({ ...p, recommended: true, rank: 1 })) }));
  assert.equal(pickDuel(flat), null, '의견이 갈린 곳이 없으면 대결 없음');
  // 대결 두 곳으로 바로 투표 방을 만든다
  const room = makeRoom('성수동', 'places-dining', '2026-12-13', '2026-12-21', [duel.safe, duel.adventure].map((k) => ({ i: k.id, n: k.name, a: k.aiCount })));
  assert.deepEqual(decodeRoom(encodeRoom(room)).o.map((o) => o.n), ['합의집', '모험집']);
});

test('보고용 영수증: 합의·출처·변동·이유·GenRank.com 주차', () => {
  const x = buildCards(duelInput()).find((k) => k.id === 'x');
  assert.equal(receiptText(x, '2026-12-13', '성수동'), [
    '[점심 보고] 성수동 · 합의집',
    '6개 AI 중 6개 합의 · 출처 5종 분산 · 이번 주 +3계단 · 신규 진입 AI 1곳',
    '추천 이유: 단체석이 넓어 팀 점심에 좋아요.',
    '추천한 AI: ChatGPT, 네이버 AI 브리핑, 네이버 AI탭, Claude, Gemini, 구글 AI 개요',
    '출처: GenRank.com (2026-12-13 주 측정)',
  ].join('\n'));
  const z = buildCards(duelInput()).find((k) => k.id === 'z');
  const zt = receiptText(z, '2026-12-13');
  assert.match(zt, /^\[점심 보고\] 모험집\n6개 AI 중 1개 합의 · 출처 1종 · 블로그 비중 100%\n/);
  assert.ok(zt.endsWith('출처: GenRank.com (2026-12-13 주 측정)'));
});

test('출처 한글 이름: 도메인 → 식신·네이버 블로그·네이버 지도… 모르면 도메인 그대로', () => {
  const cases = [
    ['siksinhot.com', '식신'], ['www.diningcode.com', '다이닝코드'], ['blog.naver.com', '네이버 블로그'],
    ['m.blog.naver.com', '네이버 블로그'], ['post.naver.com', '네이버 블로그'], ['place.naver.com', '네이버 지도'],
    ['m.place.naver.com', '네이버 지도'], ['pcmap.place.naver.com', '네이버 지도'], ['map.naver.com', '네이버 지도'],
    ['www.youtube.com', '유튜브'], ['m.youtube.com', '유튜브'], ['instagram.com', '인스타그램'], ['kr.trip.com', '트립닷컴'],
    ['bluer.co.kr', '블루리본'], ['app.catchtable.co.kr', '캐치테이블'], ['hotplacehunter.co.kr', '핫플헌터'],
    ['dafood.co.kr', '다푸드'], ['place.map.kakao.com', '카카오맵'], ['namu.wiki', '나무위키'],
    ['Example.COM', 'example.com'], ['', ''],
  ];
  for (const [d, ko] of cases) assert.equal(domainLabel(d), ko, d);
  assert.equal(domainDisplay('www.siksinhot.com'), '식신 (siksinhot.com)');
  assert.equal(domainDisplay('unknown.kr'), 'unknown.kr', '한글 이름이 없으면 괄호 없이');
  const cards = buildCards(duelInput());
  const by = (id) => cards.find((k) => k.id === id);
  assert.equal(sourceSummary(by('x')), '네이버 블로그·네이버 지도 등 5곳');
  assert.equal(sourceSummary(by('y')), '네이버 지도·유튜브');
  assert.equal(sourceSummary(by('z')), '블로그 후기 위주');
  assert.equal(sourceSummary({ domains: [] }), '');
});

test('AI 의사결정 필터·추천 AI 줄·이견 문장', () => {
  const cards = buildCards(duelInput());
  const ids = (f) => applyAiFilter(cards, f).map((k) => k.id).sort();
  assert.deepEqual(ids('all'), ['x', 'y', 'z']);
  assert.deepEqual(ids('consensus'), ['x'], '6곳 중 3곳 이상');
  assert.deepEqual(ids('split'), ['y', 'z']);
  assert.deepEqual(ids('rising'), ['x'], '지난주 +3계단');
  assert.deepEqual(ids('noBlog'), ['x', 'y'], 'Claude 블로그만 인용한 z 제외');
  const by = (id) => cards.find((k) => k.id === id);
  assert.equal(aiPickLine(by('x')), 'AI 6곳 모두 추천');
  assert.equal(aiPickLine(by('z')), 'Claude 단독픽');
  const two = { perModel: by('x').perModel.map((p) => ({ ...p, recommended: p.name === 'Gemini' || p.name === '구글 AI 개요' })) };
  assert.equal(aiPickLine(two), 'Gemini · 구글 AI');
  assert.equal(dissentLine(by('z')), 'Claude 1위 단독 추천');
  assert.equal(dissentLine(by('x')), 'ChatGPT 1위 · Claude 3위로 순위 갈림');
  assert.equal(dissentLine(two), 'Gemini 1위 · 구글 AI 2위 · 4곳은 추천 안 함');
});

test('AI 추천 지수(0~100): 합의 40 + 평균 순위 25 + 4주 언급률 20 + 출처 다양성 15, 정수', () => {
  const cards = buildCards(duelInput());
  const by = (id) => cards.find((k) => k.id === id);
  // x: 6/6 합의 40 · 평균 1.67위 → 23.1 · 언급률 0 · 출처 5종 15 → 78
  assert.equal(aiIndex(by('x')), 78);
  // z: 1/6 합의 6.7 · 1위 25 · 출처 1종 3 → 35
  assert.equal(aiIndex(by('z')), 35);
  assert.ok(aiIndex(by('x')) > aiIndex(by('z')), '여러 AI가 고른 곳이 위');
  const six = by('x').perModel.map((p) => ({ ...p, recommended: true, rank: 1 }));
  const doms = ['a', 'b', 'c', 'd', 'e', 'f'].map((d) => ({ domain: `${d}.com`, count: 1 }));
  assert.equal(aiIndex({ aiCount: 6, aiTotal: 6, perModel: six, rate: 1, domains: doms }), 100);
  assert.equal(aiIndex({ aiCount: 0, aiTotal: 6, perModel: [], rate: 0, domains: [] }), 0);
  const noRank = six.map((p, i) => ({ ...p, recommended: i < 3, rank: null }));
  assert.equal(aiIndex({ aiCount: 3, aiTotal: 6, perModel: noRank, rate: 0.5, domains: [] }), 43, '순위 모름=중간 12.5 + 합의 20 + 언급 10');
  assert.ok(Number.isInteger(aiIndex(by('y'))));
  assert.deepEqual(by('x').perModel.map((p) => chipAiName(p.name)), ['ChatGPT', '네이버B', '네이버T', 'Claude', 'Gemini', '구글']);
});

test('가장 가까운 상권', () => {
  const list = [{ n: '강남', lat: 37.4979, lng: 127.0276 }, { n: '성수', lat: 37.5446, lng: 127.0559 }];
  const me = { lat: 37.5440, lng: 127.0500 };
  const hit = nearest(me, list);
  assert.equal(hit.item.n, '성수');
  assert.ok(hit.km < 1);
  assert.equal(nearest(me, []), null);
});

test('플랫폼 이름(네이버 지도·캐시닥·강남언니 등)은 업체 카드에서 빠지고, 업체 이름이 붙으면 남는다', () => {
  for (const n of ['네이버 지도', '네이버플레이스', '네이버 예약', '카카오맵', '캐시닥', '강남언니', '바비톡', '모두닥', '구글 지도', '식신', '다이닝코드', '캐치테이블 앱', '야놀자', '여기어때', 'Google Maps'])
    assert.equal(isPlatformName(n), true, n);
  for (const n of ['식신 고깃집', '디에스타의원', '수원 OO피부과', '여기어때 카페'])
    assert.equal(isPlatformName(n), false, n);
  const resp = (model_id, ents) => ({ model_id, status: 'ok', response_text: ents.map((e) => e.name).join('\n'), entities: ents, citations: [] });
  const board = {
    question: { slug: 'q', text: 'q' }, week_start: '2026-12-14', models: [{ model_id: 'openai/gpt', name: 'GPT' }],
    responses: [resp('openai/gpt', [{ id: 'p1', name: '네이버 지도', rank: 1 }, { id: 'h1', name: '디에스타의원', rank: 2 }, { id: 'p2', name: '강남언니', rank: 3 }])],
    cells: [], entities: [{ id: 'p3', name: '캐시닥' }], history: [],
  };
  assert.deepEqual(buildCards(board).map((c) => c.name), ['디에스타의원']);
});
