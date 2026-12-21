// 카드(Card) 위에 얹는 판정들 — 출처 거품, 합의픽 vs 의견 갈림픽, 주간 변동 문장, 보고용 영수증.
// 규칙: scoring.ts 처럼 순수 함수만. 값 import 금지(타입만), node --test 에서 그대로 돈다.
import type { Card, WeekDelta } from './scoring';

// ---------- 출처 거품 감지 ----------
export const BLOG_HEAVY = 0.7; // 네이버 블로그 비중이 이 이상이면 '블로그 편식'
export const SOLID_MIN_DOMAINS = 3; // 서로 다른 도메인 3곳 이상
export const SOLID_MAX_SHARE = 0.5; // 그리고 한 도메인이 절반을 넘지 않으면 '고루 분산'
export const MIN_CITATIONS = 2; // 인용 1건으로는 판정하지 않는다

export type SourceBadge = 'blog-heavy' | 'solid' | null;
export type SourceMix = {
  total: number;
  shares: { domain: string; count: number; share: number; naverBlog: boolean }[];
  naverBlogShare: number;
  badge: SourceBadge;
};

/** blog.naver.com · post.naver.com (m.·www. 는 앞에서 떼어 둠) */
export function isNaverBlog(domain: string): boolean {
  return /^(m\.)?(blog|post)\.naver\.com$/.test((domain || '').toLowerCase().replace(/^www\./, ''));
}

export function sourceMix(card: Pick<Card, 'domains'>): SourceMix {
  const total = card.domains.reduce((s, d) => s + d.count, 0);
  const shares = card.domains.map((d) => ({ ...d, share: total ? d.count / total : 0, naverBlog: isNaverBlog(d.domain) }));
  const naverBlogShare = shares.filter((s) => s.naverBlog).reduce((s, d) => s + d.share, 0);
  let badge: SourceBadge = null;
  if (total >= MIN_CITATIONS) {
    if (naverBlogShare >= BLOG_HEAVY) badge = 'blog-heavy';
    else if (shares.length >= SOLID_MIN_DOMAINS && Math.max(...shares.map((s) => s.share)) <= SOLID_MAX_SHARE) badge = 'solid';
  }
  return { total, shares, naverBlogShare, badge };
}

// ---------- 합의픽 vs 의견 갈림픽 ----------
/** 추천 안 한 AI는 outRank(모든 순위 밖)로 본다. 순위를 모르는 추천은 뺀다. 편차 = 가장 낮은 자리 − 가장 높은 자리. */
export function rankSpread(card: Pick<Card, 'perModel'>, outRank: number): number {
  const rs = card.perModel.flatMap((p) => (!p.recommended ? [outRank] : p.rank === null ? [] : [p.rank]));
  return rs.length < 2 ? 0 : Math.max(...rs) - Math.min(...rs);
}

export type Duel<T> = { safe: T; adventure: T; spread: number } | null;

/** 안전픽 = 추천 AI 수 최다(같으면 점수). 모험픽 = 나머지 중 순위 편차 최대(같으면 최고 순위·점수). 둘 다 없으면 null. */
export function pickDuel<T extends Pick<Card, 'id' | 'aiCount' | 'score' | 'bestRank' | 'perModel'>>(cards: T[]): Duel<T> {
  const live = cards.filter((c) => c.aiCount > 0);
  if (live.length < 2) return null;
  const safe = live.slice().sort((a, b) => b.aiCount - a.aiCount || b.score - a.score)[0];
  const outRank = Math.max(0, ...live.flatMap((c) => c.perModel.map((p) => p.rank ?? 0))) + 1;
  const pool = live.filter((c) => c.id !== safe.id).map((c) => ({ c, s: rankSpread(c, outRank) })).filter((x) => x.s > 0);
  if (!pool.length) return null;
  pool.sort((a, b) => b.s - a.s || (a.c.bestRank ?? 99) - (b.c.bestRank ?? 99) || b.c.score - a.c.score);
  return { safe, adventure: pool[0].c, spread: pool[0].s };
}

/** 순위 칸 글자: '2위' · '추천(순위 없음)' · '—'(추천 안 함) */
export function rankCell(p: Card['perModel'][number] | undefined): string {
  if (!p || !p.recommended) return '—';
  return p.rank === null ? '추천' : `${p.rank}위`;
}

/** 대결 비교표: AI마다 두 가게 순위 + 모험픽을 추천한 AI가 참고한 도메인(근거 출처 차이). */
export function duelRows(safe: Pick<Card, 'perModel'>, adv: Pick<Card, 'perModel'>): { name: string; safe: string; adventure: string; domains: string[] }[] {
  return safe.perModel.map((p) => {
    const q = adv.perModel.find((x) => x.name === p.name);
    return { name: p.name, safe: rankCell(p), adventure: rankCell(q), domains: q?.recommended ? q.domains : [] };
  });
}

/** "Claude 1위 · Gemini 3위 / 추천 안 함: ChatGPT·구글 AI 개요" */
export function splitSummary(card: Pick<Card, 'perModel'>): string {
  const yes = card.perModel.filter((p) => p.recommended)
    .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)).map((p) => `${p.name} ${rankCell(p)}`);
  const no = card.perModel.filter((p) => !p.recommended).map((p) => p.name);
  return [yes.join(' · '), no.length ? `추천 안 함: ${no.join('·')}` : ''].filter(Boolean).join(' / ');
}

// ---------- 주간 변동 근거 ----------
export function deltaLines(d: WeekDelta): string[] {
  return d.items.map((i) => {
    if (i.kind === 'new') return `${i.name} 신규 진입${i.curRank ? `(${i.curRank}위)` : ''}`;
    if (i.kind === 'out') return `${i.name} 이번 주 추천에서 빠짐`;
    if (i.prevRank === null || i.curRank === null) return `${i.name} 계속 추천`;
    if (i.kind === 'same') return `${i.name} ${i.curRank}위 그대로`;
    return `${i.name} ${i.prevRank}위→${i.curRank}위 (${i.steps > 0 ? '+' : ''}${i.steps}계단)`;
  });
}

/** 한 줄 요약: '+3계단' · '신규 진입 AI 2곳' · '지난주와 같음' · 자료 없으면 '' */
export function deltaHeadline(d: WeekDelta): string {
  if (!d.from || d.items.length === 0) return '';
  const parts: string[] = [];
  if (d.netSteps !== 0) parts.push(`이번 주 ${d.netSteps > 0 ? '+' : ''}${d.netSteps}계단`);
  if (d.newCount > 0) parts.push(`신규 진입 AI ${d.newCount}곳`);
  const outs = d.items.filter((i) => i.kind === 'out').length;
  if (outs > 0) parts.push(`빠진 AI ${outs}곳`);
  return parts.join(' · ') || '지난주와 같음';
}

// ---------- 출처 도메인 → 한글 이름 ----------
// 화면에는 영어 도메인 대신 사람이 아는 이름을 쓴다. 모르는 도메인은 정리한 도메인 그대로.
const DOMAIN_KO: [RegExp, string][] = [
  [/^(blog|post)\.naver\.com$/, '네이버 블로그'],
  [/(^|\.)(place|map)\.naver\.com$|^naver\.me$/, '네이버 지도'],
  [/(^|\.)map\.kakao\.com$|^kko\.to$/, '카카오맵'],
  [/(^|\.)siksinhot\.com$/, '식신'],
  [/(^|\.)diningcode\.com$/, '다이닝코드'],
  [/(^|\.)youtube\.com$|^youtu\.be$/, '유튜브'],
  [/(^|\.)instagram\.com$/, '인스타그램'],
  [/(^|\.)trip\.com$/, '트립닷컴'],
  [/(^|\.)tripadvisor\.(com|co\.kr)$/, '트립어드바이저'],
  [/(^|\.)bluer\.co\.kr$/, '블루리본'],
  [/(^|\.)catchtable\.co\.kr$/, '캐치테이블'],
  [/(^|\.)hotplacehunter\.co\.kr$/, '핫플헌터'],
  [/(^|\.)dafood\.co\.kr$/, '다푸드'],
  [/(^|\.)mangoplate\.com$/, '망고플레이트'],
  [/(^|\.)tistory\.com$/, '티스토리'],
  [/^namu\.wiki$/, '나무위키'],
  [/(^|\.)visitgangnam\.net$/, '강남관광'],
  [/(^|\.)visitseoul\.net$/, '서울관광'], // korean.visitseoul.net 포함
];

function cleanDomain(domain: string): string {
  return (domain || '').toLowerCase().trim().replace(/^(www|m)\./, '');
}

/** 'siksinhot.com' → '식신', 'm.blog.naver.com' → '네이버 블로그'. 모르면 정리한 도메인. */
export function domainLabel(domain: string): string {
  const d = cleanDomain(domain);
  return DOMAIN_KO.find(([re]) => re.test(d))?.[1] || d;
}

/** 링크 글자: '식신 (siksinhot.com)'. 한글 이름이 없으면 도메인만. */
export function domainDisplay(domain: string): string {
  const d = cleanDomain(domain);
  const ko = domainLabel(d);
  return ko === d ? d : `${ko} (${d})`;
}

/** 카드 한 줄 출처 요약: '식신·트립닷컴 등 3곳' · '블로그 후기 위주' · 인용 없으면 '' */
export function sourceSummary(card: Pick<Card, 'domains'>): string {
  const mix = sourceMix(card);
  if (!mix.total) return '';
  if (mix.badge === 'blog-heavy') return '블로그 후기 위주';
  const names = Array.from(new Set(card.domains.map((d) => domainLabel(d.domain))));
  return names.length <= 2 ? names.join('·') : `${names.slice(0, 2).join('·')} 등 ${names.length}곳`;
}

// ---------- AI 이름 줄 · 이견 문장 · 의사결정 필터 ----------
const AI_SHORT: Record<string, string> = { '구글 AI 개요': '구글 AI', '네이버 AI 브리핑': '네이버 브리핑' };
export function shortAiName(name: string): string {
  return AI_SHORT[name] || name;
}

/** 카드 칩용 아주 짧은 이름: ChatGPT · Claude · Gemini · 네이버B · 네이버T · 구글 */
const AI_CHIP: Record<string, string> = { '네이버 AI 브리핑': '네이버B', '네이버 AI탭': '네이버T', '구글 AI 개요': '구글' };
export function chipAiName(name: string): string {
  return AI_CHIP[name] || name;
}

// ---------- AI 추천 지수(0~100) ----------
// 합의 40 + 평균 순위 25 + 4주 언급률 20 + 출처 다양성 15. 숫자 하나로 카드끼리 1초 비교용.
export const INDEX_RANK_FLOOR = 10; // 평균 10위 이하면 순위 점수 0
export const INDEX_DIVERSE_MAX = 5; // 서로 다른 출처 5종 이상이면 다양성 만점

export function aiIndex(card: Pick<Card, 'aiCount' | 'aiTotal' | 'perModel' | 'rate' | 'domains'>): number {
  if (card.aiCount <= 0 && card.rate <= 0) return 0;
  const consensus = card.aiTotal > 0 ? Math.min(1, card.aiCount / card.aiTotal) : 0;
  const ranks = card.perModel.filter((p) => p.recommended && p.rank !== null).map((p) => p.rank as number);
  const avg = ranks.length ? ranks.reduce((s, r) => s + r, 0) / ranks.length : null;
  // 추천은 했지만 순위를 모르면 중간(0.5)으로 본다. 추천한 AI가 없으면 0.
  const rankPart = avg === null ? (card.aiCount > 0 ? 0.5 : 0) : Math.max(0, 1 - (avg - 1) / (INDEX_RANK_FLOOR - 1));
  const ratePart = Math.max(0, Math.min(1, card.rate));
  const diversity = Math.min(card.domains.length, INDEX_DIVERSE_MAX) / INDEX_DIVERSE_MAX;
  return Math.round(consensus * 40 + rankPart * 25 + ratePart * 20 + diversity * 15);
}

function recommendedByRank(card: Pick<Card, 'perModel'>) {
  return card.perModel.filter((p) => p.recommended).slice().sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
}

/** 추천한 AI만: 'Gemini · 구글 AI' · 'Gemini 단독픽' · 'ChatGPT · Claude 외 2곳' · 'AI 6곳 모두 추천' */
export function aiPickLine(card: Pick<Card, 'perModel'>): string {
  const yes = recommendedByRank(card).map((p) => shortAiName(p.name));
  if (!yes.length) return '';
  if (yes.length === 1) return `${yes[0]} 단독픽`;
  if (yes.length === card.perModel.length && yes.length > 2) return `AI ${yes.length}곳 모두 추천`;
  return yes.length <= 3 ? yes.join(' · ') : `${yes.slice(0, 2).join(' · ')} 외 ${yes.length - 2}곳`;
}

/** 의견이 갈린 모양: 'Claude 1위 단독 추천' · 'ChatGPT 1위 · Claude 3위 · 2곳은 추천 안 함' */
export function dissentLine(card: Pick<Card, 'perModel'>): string {
  const yes = recommendedByRank(card);
  if (!yes.length) return '';
  const cell = (p: Card['perModel'][number]) => `${shortAiName(p.name)}${p.rank ? ` ${p.rank}위` : ''}`;
  if (yes.length === 1) return `${cell(yes[0])} 단독 추천`;
  const last = yes[yes.length - 1];
  const ends = last.rank !== yes[0].rank ? `${cell(yes[0])} · ${cell(last)}` : cell(yes[0]);
  const no = card.perModel.length - yes.length;
  return no ? `${ends} · ${no}곳은 추천 안 함` : `${ends}로 순위 갈림`;
}

export type AiFilter = 'all' | 'consensus' | 'split' | 'rising' | 'noBlog';
/** '여러 AI 합의' 기준: 답한 AI의 절반 이상(최소 2곳). */
export function majorityOf(total: number): number {
  return Math.max(2, Math.ceil(total / 2));
}

/** 합의 = 절반 이상 추천 · 갈림 = 일부만 추천하고 순위 편차 있음 · 급상승 = 지난주보다 오르거나 새로 진입 · 블로그 편중 제외. */
export function applyAiFilter<T extends Pick<Card, 'aiCount' | 'aiTotal' | 'perModel' | 'delta' | 'domains'>>(cards: T[], f: AiFilter): T[] {
  if (f === 'all') return cards;
  const outRank = Math.max(0, ...cards.flatMap((c) => c.perModel.map((p) => p.rank ?? 0))) + 1;
  return cards.filter((c) => {
    const consensus = c.aiCount >= majorityOf(c.aiTotal);
    if (f === 'consensus') return consensus;
    if (f === 'split') return c.aiCount > 0 && !consensus && rankSpread(c, outRank) > 0;
    if (f === 'rising') return c.delta.netSteps > 0 || c.delta.newCount > 0;
    return sourceMix(c).badge !== 'blog-heavy';
  });
}

// ---------- 보고용 영수증 ----------
export function receiptText(card: Card, week: string, region = ''): string {
  const mix = sourceMix(card);
  const src = mix.badge === 'blog-heavy'
    ? `출처 ${mix.shares.length}종 · 블로그 비중 ${Math.round(mix.naverBlogShare * 100)}%`
    : `출처 ${mix.shares.length}종 분산`;
  const facts = [`${card.aiTotal}개 AI 중 ${card.aiCount}개 합의`, mix.total ? src : '', deltaHeadline(card.delta)].filter(Boolean);
  return [
    `[점심 보고] ${region ? `${region} · ` : ''}${card.name}`,
    facts.join(' · '),
    card.reason ? `추천 이유: ${card.reason}` : '',
    card.modelNames.length ? `추천한 AI: ${card.modelNames.join(', ')}` : '',
    `출처: GenRank.com (${week} 주 측정)`,
  ].filter(Boolean).join('\n');
}
