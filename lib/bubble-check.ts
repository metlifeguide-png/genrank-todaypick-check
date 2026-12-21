// 거품체크 판독 엔진 — AI 답변의 '출처 분포 · AI 교차 · 추천 문구 낱말'을 사실 그대로 센다.
// 규칙: scoring.ts·insights.ts 처럼 순수 함수만, 값 import 금지(타입만) → node --test 에서 그대로 돈다.
// 법적 안전: 업체를 평가하지 않는다. 화면 문구는 분포 사실만 쓰고 BANNED_WORDS 낱말은 절대 만들지 않는다.
import type { Card, ModelResponse } from './scoring';

// ---------- 카테고리(고관여 6종 화이트리스트) ----------
export const CHECK_CATEGORIES = [
  { key: 'services-health-dermatology', label: '피부과', headline: '미용 이벤트 말고, 진료 보는 피부과' },
  { key: 'services-health-dental', label: '치과', headline: '연말 스케일링, 이벤트 치과 말고 치료 치과' },
  { key: 'services-care-postpartum', label: '산후조리원', headline: '협찬 후기 말고, 실제 언급이 고른 곳' },
  { key: 'services-care-senior', label: '요양병원', headline: '광고 말고, 여러 AI가 같이 말하는 곳' },
  { key: 'services-pets-vets', label: '동물병원', headline: '과잉진료 걱정될 때 먼저 확인' },
  { key: 'places-dining', label: '식당·카페', headline: '홍보 후기 말고, 여러 출처에서 고른 곳' },
] as const;
export type CheckKey = (typeof CHECK_CATEGORIES)[number]['key'];
export const CHECK_KEYS: string[] = CHECK_CATEGORIES.map((c) => c.key);
export const DEFAULT_CHECK: CheckKey = 'services-health-dermatology';

/** 판독 문구에 절대 나오면 안 되는 단정·비방 낱말. 테스트가 모든 출력에서 확인한다. */
export const BANNED_WORDS = ['거품', '바이럴', '체험단', '뒷광고', '허위', '피하세요'];
export function hasBannedWord(text: string): boolean {
  return BANNED_WORDS.some((w) => (text || '').includes(w));
}

// ---------- ① 출처 분포 ----------
export const BLOG_HEAVY = 0.7; // 블로그 인용이 이 비중 이상이면 '블로그 비중 높음'
export const ONE_SIDED = 0.7; // 블로그가 아닌 한 도메인이 이 비중 이상이면 '한 곳 출처 비중 높음'
export const DIVERSE_MIN = 3; // 서로 다른 출처 3종 이상이면 '다종 출처 확인'
export const MIN_CITES = 2; // 인용이 이보다 적으면 '출처 정보 적음'

export type SourceSignal = 'diverse' | 'mixed' | 'blog-heavy' | 'one-sided' | 'few';
export type SourceFact = { signal: SourceSignal; total: number; kinds: number; blogCount: number };

/** 네이버 블로그·포스트, 티스토리, 브런치, 다음 블로그, 벨로그 */
export function isBlogDomain(domain: string): boolean {
  const d = (domain || '').toLowerCase().trim().replace(/^(www|m)\./, '');
  return /^(m\.)?(blog|post)\.naver\.com$|(^|\.)tistory\.com$|^brunch\.co\.kr$|^blog\.daum\.net$|^velog\.io$/.test(d);
}

export function sourceFact(domains: Card['domains']): SourceFact {
  const total = domains.reduce((s, d) => s + d.count, 0);
  const blogCount = domains.filter((d) => isBlogDomain(d.domain)).reduce((s, d) => s + d.count, 0);
  const kinds = domains.length;
  let signal: SourceSignal;
  if (total < MIN_CITES) signal = 'few';
  else if (blogCount / total >= BLOG_HEAVY) signal = 'blog-heavy';
  else if (Math.max(...domains.map((d) => d.count)) / total >= ONE_SIDED) signal = 'one-sided';
  else signal = kinds >= DIVERSE_MIN ? 'diverse' : 'mixed';
  return { signal, total, kinds, blogCount };
}

// ---------- ② 6대 AI 교차 ----------
export type AiSignal = 'cross' | 'naver-only' | 'single' | 'none';
export type AiFact = { signal: AiSignal; recommenders: string[]; naver: number; others: number; answered: number };

/** '네이버 AI 브리핑' · '네이버 AI탭' */
export function isNaverAi(name: string): boolean {
  return (name || '').startsWith('네이버');
}

/** 교차 = 2곳 이상 + 네이버 밖 AI(ChatGPT·Claude·Gemini·구글) 1곳 이상. 네이버 AI끼리만 = 네이버 중심. */
export function aiFact(perModel: Card['perModel']): AiFact {
  const recommenders = perModel.filter((p) => p.recommended).map((p) => p.name);
  const naver = recommenders.filter(isNaverAi).length;
  const others = recommenders.length - naver;
  const signal: AiSignal = recommenders.length === 0 ? 'none'
    : recommenders.length === 1 ? 'single'
    : others === 0 ? 'naver-only' : 'cross';
  return { signal, recommenders, naver, others, answered: perModel.length };
}

// ---------- ③ 추천 문구 낱말 성향 ----------
export const CARE_WORDS = [
  '전문의', '치료', '진료', '원장', '대학병원', '내돈내산', '과잉진료', '꼼꼼', '설명',
  '아토피', '습진', '건선', '두드러기', '무좀', '대상포진', '피부질환', '질환', '보험', '스케일링', '신경치료', '발치',
];
export const EVENT_WORDS = [
  '이벤트', '할인', '시술', '핫플', '감성', '인스타', '프랜차이즈', '프로모션',
  '보톡스', '필러', '리프팅', '레이저', '슈링크', '울쎄라', '인모드', '써마지', '제모', '쁘띠', '스킨부스터',
  '토닝', '색소', '미백', '탄력', '윤곽', '클리닉', '패키지',
];

/** 피부과·치과 탭: 낱말 성향을 '질환·진료 / 미용·시술'로 부른다. 다른 탭은 '진료·실질 / 이벤트·트렌드'. */
export const MEDICAL_KEYS = ['services-health-dermatology', 'services-health-dental'];
export const DERMA_KEY = 'services-health-dermatology';
export function toneLabels(category?: string): { care: string; event: string } {
  return MEDICAL_KEYS.includes(category || '') ? { care: '질환·진료', event: '미용·시술' } : { care: '진료·실질', event: '이벤트·트렌드' };
}

/** 의료법상 '피부과' 표방 없이 '○○의원'·'○○클리닉'으로 끝나는 이름(사실 확인용, 평가 아님). */
export function isGeneralClinicName(name: string): boolean {
  const n = (name || '').trim();
  return !n.includes('피부과') && /(의원|클리닉)$/.test(n);
}
export const CLINIC_NAME_CHIP = '일반의원 명칭(미용·시술 확인)';

export type KeywordTone = 'care' | 'event' | 'even';
export type KeywordFact = { tone: KeywordTone; care: string[]; event: string[] };

/** 낱말마다 나온 횟수를 세어 많은 쪽을 성향으로. 같거나 둘 다 0이면 'even'. care·event 는 나온 낱말(많은 순). */
export function keywordFact(texts: string[]): KeywordFact {
  // 형광펜과 같은 규칙(긴 낱말 우선, 겹치지 않게): '피부질환'은 '질환'으로 한 번 더 세지 않는다.
  const hits = texts.join(' ').match(WORD_RE) || [];
  const count = (w: string) => hits.filter((h) => h === w).length;
  const found = (ws: string[]) => ws.map((w) => ({ w, n: count(w) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  const care = found(CARE_WORDS), event = found(EVENT_WORDS);
  const c = care.reduce((s, x) => s + x.n, 0), e = event.reduce((s, x) => s + x.n, 0);
  return { tone: c > e ? 'care' : e > c ? 'event' : 'even', care: care.map((x) => x.w), event: event.map((x) => x.w) };
}

export type Segment = { text: string; tone: 'care' | 'event' | null };
const escapeRe = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WORD_RE = new RegExp(`(${[...CARE_WORDS, ...EVENT_WORDS].sort((a, b) => b.length - a.length).map(escapeRe).join('|')})`, 'g');

/** 형광펜용 조각: '전문의가 꼼꼼히' → [전문의(care) · '가 ' · 꼼꼼(care) · '히']. 이어 붙이면 원문과 같다. */
export function highlightSegments(text: string): Segment[] {
  return (text || '').split(WORD_RE).filter(Boolean).map((t): Segment => ({
    text: t, tone: CARE_WORDS.includes(t) ? 'care' : EVENT_WORDS.includes(t) ? 'event' : null,
  }));
}

/** 이 곳 이름이 나온 AI 답변 줄(성향 낱말을 셀 글). 띄어쓰기 없는 이름도 찾는다. */
export function mentionTexts(responses: ModelResponse[], name: string): string[] {
  const names = Array.from(new Set([name, name.replace(/\s+/g, '')])).filter((n) => n.length >= 2);
  return responses.filter((r) => r.status === 'ok').flatMap((r) =>
    (r.response_text || '').split('\n').filter((line) => names.some((n) => line.includes(n))));
}

// ---------- 판독(중립 3단계 신호등) ----------
export type Verdict = 'balanced' | 'concentrated' | 'single';
export const VERDICT_LABEL: Record<Verdict, string> = { balanced: '고루 검증됨', concentrated: '한쪽 출처 집중', single: '단독 AI 추천' };

/** 단독 = AI 1곳 이하 또는 출처 정보 적음. 고루 = 다종 출처 + 교차 추천. 나머지(블로그·한 곳 비중 높음, 네이버 중심, 출처 2종) = 한쪽 집중. */
export function verdictOf(src: SourceFact, ai: AiFact): Verdict {
  if (ai.signal === 'none' || ai.signal === 'single' || src.signal === 'few') return 'single';
  if (src.signal === 'diverse' && ai.signal === 'cross') return 'balanced';
  return 'concentrated';
}

const SRC_CHIP: Record<SourceSignal, (s: SourceFact) => string> = {
  diverse: (s) => `출처 ${s.kinds}종 확인`,
  mixed: (s) => `출처 ${s.kinds}종`,
  'blog-heavy': () => '블로그 출처 비중 높음',
  'one-sided': () => '한 곳 출처 비중 높음',
  few: () => '출처 정보 적음',
};

function aiChip(a: AiFact): string {
  if (a.signal === 'cross') return `국내·외 AI ${a.recommenders.length}곳 교차 추천`;
  if (a.signal === 'naver-only') return '네이버 AI 중심 언급';
  if (a.signal === 'single') return `${a.recommenders[0]} 단독 추천`;
  return '이번 주 추천 AI 없음';
}

/** 낱말 성향 칩. 피부과·치과는 '질환·진료 언급 중심'(초록) / '미용·시술 언급 많음'(호박). */
export function keywordChip(tone: KeywordTone, category?: string): string {
  if (tone === 'even') return '';
  const medical = MEDICAL_KEYS.includes(category || '');
  if (tone === 'care') return medical ? '질환·진료 언급 중심' : '진료·실질 관련 말 많음';
  return medical ? '미용·시술 언급 많음' : '이벤트·트렌드 관련 말 많음';
}

export type CheckResult = {
  id: string; name: string; verdict: Verdict;
  source: SourceFact; ai: AiFact; keywords: KeywordFact;
  /** 피부과 탭에서 '피부과' 없이 '의원·클리닉'으로 끝나는 이름 */
  clinicName: boolean;
  chips: string[]; reason: string;
};

/** 문장 추출이 앞을 잘라 먹은 조각: 조사·어미로 시작하거나 '1위를 차지…'처럼 주어 없이 시작. */
const FRAGMENT_START = /^(처럼|에서|으로|[이가은는을를와과도만]\s)|^\d+\s*위(를|로|에)?\s*차지/;
export function isFragment(text: string): boolean {
  return FRAGMENT_START.test((text || '').trim());
}

/** 카드 한 줄 이유: AI 답변 문장이 있고 금지 낱말·끊긴 조각이 아니면 그대로, 아니면 사실 문장. */
export function neutralReason(reason: string, ai: AiFact): string {
  const r = (reason || '').trim();
  if (r && !hasBannedWord(r) && !isFragment(r)) return r;
  if (!ai.recommenders.length) return '이번 주 AI 답변에서 추천한 곳이 없어요.';
  const who = ai.recommenders.length <= 2 ? ai.recommenders.join('·') : `${ai.recommenders.slice(0, 2).join('·')} 등 ${ai.recommenders.length}곳`;
  return `${who}의 답변에 이름이 나왔어요.`;
}

export function checkCard(card: Pick<Card, 'id' | 'name' | 'domains' | 'perModel' | 'reason'>, texts: string[], category?: string): CheckResult {
  const source = sourceFact(card.domains);
  const ai = aiFact(card.perModel);
  // 이름 속 낱말('○○클리닉'의 '클리닉')은 추천 문구가 아니므로 세기 전에 뺀다.
  const names = Array.from(new Set([card.name, card.name.replace(/\s+/g, '')])).filter((n) => n.length >= 2);
  const strip = (t: string) => names.reduce((s, n) => s.split(n).join(' '), t);
  const keywords = keywordFact([...texts, card.reason || ''].map(strip));
  const clinicName = category === DERMA_KEY && isGeneralClinicName(card.name);
  const chips = [SRC_CHIP[source.signal](source), aiChip(ai), keywordChip(keywords.tone, category), clinicName ? CLINIC_NAME_CHIP : ''].filter(Boolean);
  return { id: card.id, name: card.name, verdict: verdictOf(source, ai), source, ai, keywords, clinicName, chips, reason: neutralReason(card.reason, ai) };
}

export function checkBoard(cards: Card[], responses: ModelResponse[], category?: string): CheckResult[] {
  return cards.map((c) => checkCard(c, mentionTexts(responses, c.name), category));
}

/** '질환·진료 중심만' 빠른 필터: 추천 문구 성향이 질환·진료 쪽인 곳만. */
export function careOnly<T extends Pick<CheckResult, 'keywords'>>(results: T[]): T[] {
  return results.filter((r) => r.keywords.tone === 'care');
}

/** '전체' 화면 2구획: AI 2곳 이상이 같이 말한 곳(교차 일치) / 나머지(단독 AI·한쪽 출처). 순서는 들어온 순서 유지. */
export function splitByCross<T extends Pick<CheckResult, 'ai'>>(results: T[]): { cross: T[]; rest: T[] } {
  const cross = results.filter((r) => r.ai.recommenders.length >= 2);
  return { cross, rest: results.filter((r) => r.ai.recommenders.length < 2) };
}

// ---------- A vs B 한 줄 비교 ----------
function hasBatchim(word: string): boolean | null {
  const ch = word.trim().slice(-1).charCodeAt(0);
  if (ch >= 0xac00 && ch <= 0xd7a3) return (ch - 0xac00) % 28 !== 0;
  if (ch >= 0x30 && ch <= 0x39) return [0, 1, 3, 6, 7, 8].includes(ch - 0x30); // 영·일·삼·육·칠·팔
  return null;
}
function eunNeun(word: string): string {
  const b = hasBatchim(word);
  return `${word}${b === null ? '은(는)' : b ? '은' : '는'}`;
}

export function aiPhrase(a: AiFact): string {
  return a.signal === 'cross' ? `AI ${a.recommenders.length}곳 교차 추천`
    : a.signal === 'naver-only' ? `네이버 AI ${a.recommenders.length}곳 추천`
    : a.signal === 'single' ? `${a.recommenders[0]} 단독 추천` : '이번 주 추천 AI 없음';
}

export function sourcePhrase(s: SourceFact): string {
  return s.signal === 'diverse' || s.signal === 'mixed' ? `출처 ${s.kinds}종`
    : s.signal === 'blog-heavy' ? '블로그 출처 중심' : s.signal === 'one-sided' ? '한 곳 출처 중심' : '출처 정보 부족';
}

/** 'AI 3곳 교차 추천·출처 4종' 처럼 한 곳의 사실 묶음(숫자는 곳·종 개수만, %는 쓰지 않음). */
export function factPhrase(r: Pick<CheckResult, 'source' | 'ai'>): string {
  return `${aiPhrase(r.ai)}·${sourcePhrase(r.source)}`;
}

/** 두 곳의 출처·AI 교차 차이를 사실 한 문장으로. 평가·권유 없이 분포만 말한다. */
export function compareTwo(a: Pick<CheckResult, 'name' | 'source' | 'ai'>, b: Pick<CheckResult, 'name' | 'source' | 'ai'>): string {
  const pa = factPhrase(a), pb = factPhrase(b);
  if (pa === pb) return `두 곳 모두 ${pa}으로 신호 분포가 같아요.`;
  return `${eunNeun(a.name)} ${pa}, ${eunNeun(b.name)} ${pb}으로 정리돼요.`;
}
