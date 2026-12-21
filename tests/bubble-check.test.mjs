// 실행: npm test  (= node --test tests/)   ※ Node 22.18+ (TypeScript 타입 자동 제거)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCards } from '../lib/scoring.ts';
import { domainLabel } from '../lib/insights.ts';
import {
  sourceFact, aiFact, keywordFact, mentionTexts, verdictOf, checkCard, checkBoard, compareTwo, neutralReason,
  isBlogDomain, hasBannedWord, CHECK_CATEGORIES, CHECK_KEYS, VERDICT_LABEL, highlightSegments, splitByCross,
  careOnly, keywordChip, toneLabels,
} from '../lib/bubble-check.ts';

const pm = (name, recommended) => ({ modelId: name, name, recommended, rank: recommended ? 1 : null, domains: [] });
const SIX = ['ChatGPT', '네이버 AI 브리핑', '네이버 AI탭', 'Claude', 'Gemini', '구글 AI 개요'];
const models = (yes) => SIX.map((n) => pm(n, yes.includes(n)));

test('① 출처 분포: 블로그 70% 이상 · 3종 이상 분산 · 한 곳 쏠림 · 2종 · 인용 1건', () => {
  assert.equal(sourceFact([{ domain: 'blog.naver.com', count: 7 }, { domain: 'map.naver.com', count: 3 }]).signal, 'blog-heavy');
  assert.equal(sourceFact([{ domain: 'm.blog.naver.com', count: 4 }, { domain: 'x.tistory.com', count: 3 }, { domain: 'a.com', count: 3 }]).signal, 'blog-heavy');
  const div = sourceFact([{ domain: 'map.naver.com', count: 2 }, { domain: 'youtube.com', count: 2 }, { domain: 'hira.or.kr', count: 1 }]);
  assert.deepEqual([div.signal, div.kinds, div.total], ['diverse', 3, 5]);
  assert.equal(sourceFact([{ domain: 'map.naver.com', count: 8 }, { domain: 'a.com', count: 1 }, { domain: 'b.com', count: 1 }]).signal, 'one-sided');
  assert.equal(sourceFact([{ domain: 'map.naver.com', count: 1 }, { domain: 'a.com', count: 1 }]).signal, 'mixed');
  assert.equal(sourceFact([{ domain: 'blog.naver.com', count: 1 }]).signal, 'few');
  assert.equal(sourceFact([]).signal, 'few');
  assert.equal(isBlogDomain('www.brunch.co.kr'), true);
  assert.equal(isBlogDomain('place.map.kakao.com'), false);
});

test('② AI 교차: 네이버 밖 포함 2곳 이상=교차 · 네이버 AI만=네이버 중심 · 1곳=단독 · 0곳=none', () => {
  const cross = aiFact(models(['네이버 AI 브리핑', 'Gemini']));
  assert.deepEqual([cross.signal, cross.naver, cross.others], ['cross', 1, 1]);
  assert.equal(aiFact(models(['ChatGPT', 'Claude', '구글 AI 개요'])).signal, 'cross');
  assert.equal(aiFact(models(['네이버 AI 브리핑', '네이버 AI탭'])).signal, 'naver-only');
  const one = aiFact(models(['Claude']));
  assert.deepEqual([one.signal, one.recommenders], ['single', ['Claude']]);
  assert.equal(aiFact(models([])).signal, 'none');
});

test('③ 키워드 성향: 진료·실질 낱말이 많으면 care, 이벤트·트렌드가 많으면 event, 같으면 even', () => {
  const care = keywordFact(['전문의가 진료 전에 꼼꼼하게 설명', '치료 계획 설명']);
  assert.equal(care.tone, 'care');
  assert.deepEqual(care.care.slice(0, 1), ['설명']);
  assert.equal(keywordFact(['연말 이벤트 할인', '인스타 감성 시술']).tone, 'event');
  assert.equal(keywordFact(['이벤트도 있고 진료도 봄']).tone, 'even');
  assert.deepEqual(keywordFact(['아무 낱말 없음']), { tone: 'even', care: [], event: [] });
});

test('판독 3단계: 고루 검증됨 / 한쪽 출처 집중 / 단독 AI 추천', () => {
  const diverse = sourceFact([{ domain: 'a.com', count: 1 }, { domain: 'b.com', count: 1 }, { domain: 'c.com', count: 1 }]);
  const blog = sourceFact([{ domain: 'blog.naver.com', count: 9 }, { domain: 'a.com', count: 1 }]);
  const few = sourceFact([{ domain: 'a.com', count: 1 }]);
  const cross = aiFact(models(['ChatGPT', 'Claude']));
  assert.equal(verdictOf(diverse, cross), 'balanced');
  assert.equal(verdictOf(blog, cross), 'concentrated');
  assert.equal(verdictOf(diverse, aiFact(models(['네이버 AI 브리핑', '네이버 AI탭']))), 'concentrated');
  assert.equal(verdictOf(diverse, aiFact(models(['Gemini']))), 'single');
  assert.equal(verdictOf(few, cross), 'single');
  assert.deepEqual(Object.values(VERDICT_LABEL), ['고루 검증됨', '한쪽 출처 집중', '단독 AI 추천']);
});

test('compareTwo: 두 곳 차이를 % 없이 사실 한 문장으로, 같으면 "모두"', () => {
  const a = { name: '가나 피부과', source: sourceFact([{ domain: 'a.com', count: 2 }, { domain: 'b.com', count: 1 }, { domain: 'c.com', count: 1 }]), ai: aiFact(models(['ChatGPT', 'Claude', 'Gemini'])) };
  const b = { name: '다라 의원', source: sourceFact([{ domain: 'blog.naver.com', count: 4 }]), ai: aiFact(models(['네이버 AI 브리핑'])) };
  const s = compareTwo(a, b);
  assert.equal(s, '가나 피부과는 AI 3곳 교차 추천·출처 3종, 다라 의원은 네이버 AI 브리핑 단독 추천·블로그 출처 중심으로 정리돼요.');
  assert.ok(!/%/.test(s) && s.split('.').filter(Boolean).length === 1);
  assert.match(compareTwo(a, { ...a, name: '마바' }), /^두 곳 모두 AI 3곳 교차 추천·출처 3종으로/);
});

test('법적 안전: 카테고리·판독·칩·비교·이유 문구 어디에도 금지 낱말이 없다', () => {
  assert.equal(CHECK_CATEGORIES.length, 6);
  assert.ok(CHECK_KEYS.includes('services-pets-vets') && CHECK_KEYS.includes('places-dining'));
  const texts = [...CHECK_CATEGORIES.flatMap((c) => [c.label, c.headline]), ...Object.values(VERDICT_LABEL)];
  const cases = [
    { domains: [{ domain: 'blog.naver.com', count: 9 }], yes: ['네이버 AI 브리핑', '네이버 AI탭'] },
    { domains: [{ domain: 'a.com', count: 1 }, { domain: 'b.com', count: 1 }, { domain: 'c.com', count: 1 }], yes: SIX },
    { domains: [], yes: [] },
  ];
  const results = cases.map((c, i) => checkCard({ id: `e${i}`, name: `곳${i}`, domains: c.domains, perModel: models(c.yes), reason: '' }, ['이벤트 할인']));
  for (const r of results) texts.push(...r.chips, r.reason);
  texts.push(compareTwo(results[0], results[1]), compareTwo(results[1], results[2]));
  for (const t of texts) assert.equal(hasBannedWord(t), false, t);
  assert.ok(results[0].chips.length >= 2 && results[0].chips.length <= 3);
});

test('neutralReason: 금지 낱말이 든 AI 문장은 쓰지 않고 사실 문장으로 바꾼다', () => {
  const ai = aiFact(models(['ChatGPT', 'Claude', 'Gemini']));
  assert.equal(neutralReason('진료 설명이 꼼꼼해요.', ai), '진료 설명이 꼼꼼해요.');
  assert.equal(neutralReason('체험단 후기가 많아요.', ai), 'ChatGPT·Claude 등 3곳의 답변에 이름이 나왔어요.');
  assert.equal(neutralReason('', aiFact(models([]))), '이번 주 AI 답변에서 추천한 곳이 없어요.');
});

test('neutralReason: 조사·어미로 시작하거나 끊긴 조각은 중립 기본 문장으로 바꾼다', () => {
  const ai = aiFact(models(['ChatGPT', 'Claude']));
  const fallback = 'ChatGPT·Claude의 답변에 이름이 나왔어요.';
  for (const frag of ['처럼 꼼꼼하게 봐줘요.', '이 많아요.', '가 친절해요.', '은 진료가 좋아요.', '를 잘해요.', '에서 추천됐어요.', '으로 유명해요.', '도 괜찮아요.', '만 봐요.', '1위를 차지했어요.'])
    assert.equal(neutralReason(frag, ai), fallback, frag);
  assert.equal(neutralReason('원장이 진료를 자세히 설명해요.', ai), '원장이 진료를 자세히 설명해요.');
});

test('출처 한글 이름 추가분: 강남관광 · 서울관광', () => {
  assert.equal(domainLabel('visitgangnam.net'), '강남관광');
  assert.equal(domainLabel('www.visitseoul.net'), '서울관광');
  assert.equal(domainLabel('korean.visitseoul.net'), '서울관광');
});

test('실제 응답 모양으로 끝까지: buildCards → checkBoard', () => {
  const resp = (model_id, ents, cites, text) => ({ model_id, status: 'ok', response_text: text, entities: ents, citations: cites });
  const A = { id: 'A', name: '가나 치과', rank: 1 }, B = { id: 'B', name: '다라 치과', rank: 2 };
  const c = (u, d) => ({ url: u, domain: d });
  const board = {
    question: { slug: 'q', text: 'q' }, week_start: '2026-12-14',
    models: [{ model_id: 'openai/gpt', name: 'GPT' }, { model_id: 'naver/briefing', name: '브리핑' }, { model_id: 'anthropic/claude', name: 'Claude' }],
    responses: [
      resp('openai/gpt', [A], [c('u1', 'map.naver.com'), c('u2', 'youtube.com')], '1. **가나 치과** - 원장이 치료를 꼼꼼히 설명'),
      resp('anthropic/claude', [A], [c('u3', 'hira.or.kr')], '가나 치과: 진료 설명이 자세함'),
      resp('naver/briefing', [A, B], [c('u4', 'blog.naver.com'), c('u5', 'm.blog.naver.com'), c('u6', 'blog.naver.com')], '가나 치과\n다라 치과: 스케일링 이벤트 할인'),
    ],
    cells: [], entities: [], history: [],
  };
  const res = checkBoard(buildCards(board), board.responses);
  const a = res.find((r) => r.id === 'A'), b = res.find((r) => r.id === 'B');
  assert.equal(a.ai.signal, 'cross');
  assert.equal(b.ai.signal, 'single');
  assert.equal(b.verdict, 'single');
  assert.equal(b.source.signal, 'blog-heavy');
  assert.equal(b.keywords.tone, 'event');
  assert.equal(a.keywords.tone, 'care');
  assert.deepEqual(mentionTexts(board.responses, '다라 치과'), ['다라 치과: 스케일링 이벤트 할인']);
});

test('③ 형광펜 조각: 진료·실질=care, 이벤트·시술=event, 이어 붙이면 원문 그대로', () => {
  const text = '전문의가 꼼꼼히 설명하고 이벤트 할인도 있는 시술 맛집';
  const segs = highlightSegments(text);
  assert.equal(segs.map((s) => s.text).join(''), text);
  assert.deepEqual(segs.filter((s) => s.tone === 'care').map((s) => s.text), ['전문의', '꼼꼼', '설명']);
  assert.deepEqual(segs.filter((s) => s.tone === 'event').map((s) => s.text), ['이벤트', '할인', '시술']);
  assert.deepEqual(highlightSegments('그냥 문장'), [{ text: '그냥 문장', tone: null }]);
  assert.deepEqual(highlightSegments(''), []);
});

test('전체 2구획: AI 2곳 이상=교차 일치, 1곳 이하=나머지 · 순서 유지 · 새 화면 문구에 금지 낱말 없음', () => {
  const rs = [
    { id: 'a', ai: aiFact(models(['Claude'])) },
    { id: 'b', ai: aiFact(models(['ChatGPT', 'Gemini'])) },
    { id: 'c', ai: aiFact(models([])) },
    { id: 'd', ai: aiFact(models(['네이버 AI 브리핑', '네이버 AI탭'])) },
  ];
  const { cross, rest } = splitByCross(rs);
  assert.deepEqual(cross.map((r) => r.id), ['b', 'd']);
  assert.deepEqual(rest.map((r) => r.id), ['a', 'c']);
  for (const t of ['6대 AI 교차 검증 통과', '단독 AI · 한쪽 출처 쏠림 — 방문 전 추가 확인', '이 지역은 아직 2곳 이상 겹친 곳이 없어요.',
    '블로그 중심 쏠림', '한 곳 출처 중심 쏠림', '출처 정보 적음', '1곳만 단독 언급 · 다른 AI 5곳 미추천', 'AI 교차 일치', '출처 채널 분산', '추천 문구 키워드']) {
    assert.equal(hasBannedWord(t), false, t);
  }
});

test('피부과·치과: 미용·시술 vs 질환·진료 성향 칩 · 일반의원 명칭 칩(피부과 탭만) · 질환·진료 중심만 필터', () => {
  const DERMA = 'services-health-dermatology', DENTAL = 'services-health-dental';
  const card = (id, name) => ({ id, name, domains: [], perModel: models(['ChatGPT', 'Claude']), reason: '' });
  const beauty = checkCard(card('a', '디에스타의원'), ['디에스타의원: 보톡스·필러·울쎄라 리프팅 패키지, 전문의 상주'], DERMA);
  assert.equal(beauty.keywords.tone, 'event');
  assert.ok(beauty.chips.includes('미용·시술 언급 많음') && beauty.chips.includes('일반의원 명칭(미용·시술 확인)'));
  const care = checkCard(card('b', '수원 가나피부과'), ['수원 가나피부과: 아토피·건선 같은 피부질환을 전문의가 보험 진료'], DERMA);
  assert.equal(care.keywords.tone, 'care');
  assert.deepEqual([care.clinicName, care.chips.includes('질환·진료 언급 중심')], [false, true]);
  // '○○클리닉' 이름 속 '클리닉'은 세지 않는다 · 일반의원 칩은 피부과 탭에서만
  const named = checkCard(card('c', '닥터에버스클리닉'), ['닥터에버스클리닉 원장이 진료'], DENTAL);
  assert.deepEqual([named.keywords.tone, named.keywords.event, named.clinicName], ['care', [], false]);
  assert.equal(checkCard(card('d', '노블클래식의원'), [], DERMA).clinicName, true);
  // 겹치는 낱말은 한 번만: '피부질환'은 '질환'으로 다시 세지 않는다
  assert.deepEqual(keywordFact(['피부질환 신경치료']).care.sort(), ['신경치료', '피부질환']);
  assert.deepEqual(careOnly([beauty, care, named]).map((r) => r.id), ['b', 'c']);
  // 다른 탭은 기존 이름 그대로 · 새 문구에 금지 낱말 없음
  assert.equal(keywordChip('event', 'places-dining'), '이벤트·트렌드 관련 말 많음');
  for (const t of [...beauty.chips, ...care.chips, '질환·진료 중심만', '질환·진료 언급이 중심인 곳이 아직 없어요.', ...Object.values(toneLabels(DERMA))])
    assert.equal(hasBannedWord(t), false, t);
});
