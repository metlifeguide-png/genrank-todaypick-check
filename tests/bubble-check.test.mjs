// 실행: npm test  (= node --test tests/)   ※ Node 22.18+ (TypeScript 타입 자동 제거)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCards } from '../lib/scoring.ts';
import { domainLabel } from '../lib/insights.ts';
import {
  sourceFact, aiFact, keywordFact, mentionTexts, verdictOf, checkCard, checkBoard, compareTwo, neutralReason,
  isBlogDomain, hasBannedWord, CHECK_CATEGORIES, CHECK_KEYS, VERDICT_LABEL, highlightSegments, splitByCross,
  careOnly, keywordChip, toneLabels, isGeneralClinicName, isFranchiseName, brandKey, splitSections, nationalCareOf,
  CLINIC_NAME_CHIP, FRANCHISE_CHIP,
} from '../lib/bubble-check.ts';
import { isPlatformName } from '../lib/scoring.ts';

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
  assert.equal(CHECK_CATEGORIES.length, 10);
  assert.ok(CHECK_KEYS.includes('services-health-mental') && !CHECK_KEYS.includes('places-dining'));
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
  assert.ok(beauty.chips.includes('미용·시술 언급 많음') && beauty.chips.includes('일반의원 명칭(전문의 여부 확인)'));
  const care = checkCard(card('b', '수원 가나피부과'), ['수원 가나피부과: 아토피·건선 같은 피부질환을 전문의가 보험 진료'], DERMA);
  assert.equal(care.keywords.tone, 'care');
  assert.deepEqual([care.clinicName, care.chips.includes('질환·진료 언급 중심')], [false, true]);
  // '○○클리닉' 이름 속 '클리닉'은 세지 않는다 · 일반의원 칩은 이제 10개 진료과 모두('치과' 없는 '○○클리닉'도 표시)
  const named = checkCard(card('c', '닥터에버스클리닉'), ['닥터에버스클리닉 전문의가 신경치료'], DENTAL);
  assert.deepEqual([named.keywords.tone, named.keywords.event, named.clinicName], ['care', [], true]);
  assert.equal(checkCard(card('d', '노블클래식의원'), [], DERMA).clinicName, true);
  // 겹치는 낱말은 한 번만: '피부질환'은 '질환'으로 다시 세지 않는다
  assert.deepEqual(keywordFact(['피부질환 신경치료']).care.sort(), ['신경치료', '피부질환']);
  assert.deepEqual(careOnly([beauty, care, named]).map((r) => r.id), ['b', 'c']);
  // 다른 탭은 기존 이름 그대로 · 새 문구에 금지 낱말 없음
  assert.equal(keywordChip('event', 'places-dining'), '이벤트·트렌드 관련 말 많음');
  for (const t of [...beauty.chips, ...care.chips, '질환·진료 중심만', '질환·진료 언급이 중심인 곳이 아직 없어요.', ...Object.values(toneLabels(DERMA))])
    assert.equal(hasBannedWord(t), false, t);
});

// ---------- 2026-12-21 전국 10개 진료과 개편 ----------
const K = {
  DERM: 'services-health-dermatology', DENTAL: 'services-health-dental', ORTHO: 'services-health-orthopedics',
  EYE: 'services-health-ophthalmology', ORIENTAL: 'services-health-oriental', OBGYN: 'services-health-obgyn',
  ENT: 'services-health-ent', PLASTIC: 'services-health-plastic-surgery', URO: 'services-health-urology', MENTAL: 'services-health-mental',
};

test('10개 진료과: 과별 키워드 사전 · 과별 성향 이름 · 일반의원 명칭(전문의 여부 확인) 칩', () => {
  assert.deepEqual(CHECK_KEYS, Object.values(K));
  assert.deepEqual(CHECK_CATEGORIES.filter((c) => c.main).map((c) => c.label), ['피부과', '치과', '정형외과', '안과', '한의원']);
  // 과별 사전: 긴 낱말 우선('도수치료'는 '치료'로, '약침'은 '침'으로, '정신건강의학과전문의'는 '전문의'로 다시 세지 않음)
  const ortho = keywordFact(['도수치료 패키지 이벤트'], K.ORTHO);
  assert.deepEqual([ortho.tone, ortho.care], ['event', []]);
  assert.equal(keywordFact(['망막·녹내장 전문의 진료'], K.EYE).tone, 'care');
  assert.equal(keywordFact(['라식 라섹 할인'], K.EYE).tone, 'event');
  const ori = keywordFact(['추나·약침 통증 진료'], K.ORIENTAL);
  assert.deepEqual([ori.tone, ori.care.includes('약침'), ori.care.includes('침')], ['care', true, false]);
  const mental = keywordFact(['정신건강의학과전문의가 우울·불면 상담'], K.MENTAL);
  assert.deepEqual([mental.tone, mental.care.includes('정신건강의학과전문의'), mental.care.includes('전문의')], ['care', true, false]);
  assert.equal(keywordFact(['특가 이벤트 패키지'], K.PLASTIC).tone, 'event');
  assert.equal(keywordFact(['성형외과전문의 대표원장 1:1 상담'], K.PLASTIC).tone, 'care');
  assert.equal(keywordFact(['전립선·요로결석 진료'], K.URO).tone, 'care');
  assert.equal(keywordFact(['질성형 이벤트'], K.OBGYN).tone, 'event');
  assert.equal(keywordFact(['비염·축농증 진료'], K.ENT).tone, 'care');
  assert.equal(keywordFact(['임플란트 할인 이벤트'], K.DENTAL).tone, 'event');
  assert.equal(keywordFact(['보톡스'], K.DENTAL).tone, 'even'); // 다른 과 낱말은 세지 않는다
  assert.deepEqual(highlightSegments('사랑니 발치 이벤트', K.DENTAL).filter((s) => s.tone).map((s) => [s.text, s.tone]),
    [['사랑니', 'care'], ['발치', 'care'], ['이벤트', 'event']]);
  // 과별 성향 이름
  assert.equal(keywordChip('care', K.ORTHO), '질환·진료 언급 중심');
  assert.equal(keywordChip('event', K.DENTAL), '상업·이벤트 언급 많음');
  assert.deepEqual(toneLabels(K.MENTAL), { care: '전문의·진료', event: '상업·비전문' });
  // 의료법상 진료과 명칭
  const clinic = [
    ['바른정형외과의원', K.ORTHO, false], ['바른의원', K.ORTHO, true], ['밝은안과의원', K.EYE, false], ['밝은클리닉', K.EYE, true],
    ['경희한의원', K.ORIENTAL, false], ['자연한방클리닉', K.ORIENTAL, false], ['행복의원', K.ORIENTAL, true],
    ['여성산부인과의원', K.OBGYN, false], ['연세 의원', K.ENT, true], ['예쁜이비인후과', K.ENT, false],
    ['아름성형외과의원', K.PLASTIC, false], ['서울비뇨의학과의원', K.URO, false], ['마음정신건강의학과의원', K.MENTAL, false],
    ['마음클리닉', K.MENTAL, true], ['가나피부과', K.DERM, false], ['가나치과의원', K.DENTAL, false],
  ];
  for (const [name, key, want] of clinic) assert.equal(isGeneralClinicName(name, key), want, `${name}/${key}`);
  assert.equal(isGeneralClinicName('노블클래식의원'), true); // 과를 안 주면 피부과 기준(옛 동작)
  const r = checkCard({ id: 'x', name: '바른의원', domains: [], perModel: models(['ChatGPT']), reason: '' }, ['바른의원: 도수치료 패키지'], K.ORTHO);
  assert.ok(r.clinicName && r.chips.includes(CLINIC_NAME_CHIP) && r.chips.includes('비급여·상업 언급 많음'));
  // 법적 안전: 10개 과 이름·헤드라인·성향 이름·칩에 금지 낱말 없음
  for (const c of CHECK_CATEGORIES)
    for (const t of [c.label, c.headline, c.careLabel, c.eventLabel, keywordChip('care', c.key), keywordChip('event', c.key)])
      assert.equal(hasBannedWord(t), false, t);
  for (const t of [CLINIC_NAME_CHIP, FRANCHISE_CHIP]) assert.equal(hasBannedWord(t), false, t);
});

test('프랜차이즈 교차 매칭(공백·지점명 제외 브랜드) · 스마트 2섹션 자동 분리 · 전국 질환 진료 TOP 5', () => {
  assert.equal(brandKey('리엔장 피부과 강남점'), '리엔장피부과');
  assert.equal(brandKey('유앤아이의원(강남)'), '유앤아이의원');
  assert.equal(brandKey('톡스앤필'), '톡스앤필');
  const brands = ['톡스앤필 강남점', '리엔장 피부과', '피부과'];
  assert.equal(isFranchiseName('톡스앤필 수원점', brands, K.DERM), true);
  assert.equal(isFranchiseName('리엔장피부과의원 강남점', brands, K.DERM), true);
  assert.equal(isFranchiseName('가나피부과', brands, K.DERM), false); // 진료과 명칭만 남는 열쇠는 쓰지 않음
  assert.equal(isFranchiseName('톡스앤필 수원점', [], K.DERM), false);

  const mk = (id, name, yes, text) => checkCard({ id, name, domains: [], perModel: models(yes), reason: '' }, [`${name}: ${text}`], K.DERM, brands);
  const X = ['ChatGPT', 'Claude'], ONE = ['Claude'];
  const rs = [
    mk('a', '가나피부과', X, '아토피 전문의 진료'), // 교차 + 질환 → 1섹션
    mk('b', '톡스앤필 수원점', X, '보톡스 필러 이벤트'), // 프랜차이즈 + 미용 → 2섹션
    mk('c', '다라피부과', ONE, '건선 진료'), // 단독이지만 질환 우세 → 1섹션(교차 뒤)
    mk('d', '마바의원', X, ''), // 일반의원 명칭 + 성향 없음 → 2섹션
    mk('e', '사아피부과', X, ''), // 교차 + 성향 없음 → 1섹션
    mk('f', '자차피부과', ONE, ''), // 단독 + 성향 없음 → 2섹션
    mk('g', '카타피부과', X, '슈링크 울쎄라 할인'), // 교차지만 미용 우세 → 2섹션
    mk('h', '파하의원', ONE, '아토피 건선 진료'), // 일반의원 명칭이지만 질환 우세 → 1섹션
  ];
  assert.equal(rs[1].franchise, true);
  assert.ok(rs[1].chips.includes(FRANCHISE_CHIP));
  assert.equal(rs[0].franchise, false);
  const { care, check } = splitSections(rs);
  assert.deepEqual(care.map((r) => r.id), ['a', 'e', 'c', 'h']);
  assert.deepEqual(check.map((r) => r.id), ['b', 'd', 'f', 'g']);
  assert.equal(care.length + check.length, rs.length);
  for (const t of ['질환·진료 중심 · 교차 검증 우선', '미용·시술·프랜차이즈 성격 또는 단독 AI 언급 — 방문 전 확인',
    '멀더라도 진짜 치료 잘하는 곳 — 전국 6대 AI 추천', ...rs.flatMap((r) => r.chips)])
    assert.equal(hasBannedWord(t), false, t);

  // 전국 질환 진료 TOP 5: 앞 5곳만, 금지 낱말 이유는 사실 문장으로, 비면 null
  const nc = (i, reason) => ({ name: `전국${i}`, aiCount: 3, aiTotal: 6, perModel: models(['ChatGPT', 'Claude', 'Gemini']), reason });
  const nat = nationalCareOf('아토피·건선 치료 피부과', [0, 1, 2, 3, 4, 5].map((i) => nc(i, i === 1 ? '체험단 후기가 많아요.' : '아토피 진료를 오래 봐요.')));
  assert.deepEqual([nat.title, nat.items.length, nat.items[0].name, nat.items[4].name], ['아토피·건선 치료 피부과', 5, '전국0', '전국4']);
  assert.equal(nat.items[1].reason, 'ChatGPT·Claude 등 3곳의 답변에 이름이 나왔어요.');
  assert.equal(nationalCareOf('x', []), null);
  // 피부과·치과만 전국 교차 질문이 있다
  assert.deepEqual(CHECK_CATEGORIES.filter((c) => c.national).map((c) => [c.key, c.national.brands, c.national.care]), [
    [K.DERM, 'health-dermatology-best-general', 'health-dermatology-best-medical-skin'],
    [K.DENTAL, 'dental-network-brands-affordable', 'health-dental-best-wisdom-tooth'],
  ]);
});

test('플랫폼 노이즈 추가 제외: 심평원·하이닥·굿닥·똑닥 (병원 이름에 붙으면 그대로 둠)', () => {
  for (const n of ['건강보험심사평가원 병원 정보 서비스', '건강보험심사평가원', '심평원', '하이닥', '굿닥', '똑닥', '굿닥 앱', '똑닥 어플'])
    assert.equal(isPlatformName(n), true, n);
  for (const n of ['하이닥피부과의원', '굿닥치과', '심평원 앞 정형외과'])
    assert.equal(isPlatformName(n), false, n);
  const resp = (model_id, ents) => ({ model_id, status: 'ok', response_text: ents.map((e) => e.name).join('\n'), entities: ents, citations: [] });
  const board = {
    question: { slug: 'q', text: 'q' }, week_start: '2026-12-14', models: [{ model_id: 'openai/gpt', name: 'GPT' }],
    responses: [resp('openai/gpt', [{ id: 'p1', name: '심평원', rank: 1 }, { id: 'h1', name: '가나피부과', rank: 2 }, { id: 'p2', name: '굿닥', rank: 3 }])],
    cells: [], entities: [{ id: 'p3', name: '건강보험심사평가원 병원 정보 서비스' }, { id: 'p4', name: '똑닥' }], history: [],
  };
  assert.deepEqual(buildCards(board).map((c) => c.name), ['가나피부과']);
});
