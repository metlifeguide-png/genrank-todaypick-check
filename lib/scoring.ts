// 순수 로직 모듈 — 브라우저·서버·node --test 모두에서 그대로 돈다.
// 규칙: 다른 파일 import 금지, enum·namespace 금지(Node 타입 제거 실행 호환).

export const FOOD_CATEGORIES = [
  { key: 'places-dining', label: '식당 전체' },
  { key: 'places-dining-korean', label: '한식' },
  { key: 'places-dining-chinese', label: '중식' },
  { key: 'places-dining-japanese', label: '일식' },
  { key: 'places-dining-western', label: '양식' },
  { key: 'places-cafes', label: '카페·베이커리' },
] as const;

export type TagId = 'team' | 'hoesik' | 'date' | 'quick';

export const TAGS: { id: TagId; label: string; words: string[] }[] = [
  { id: 'team', label: '팀 점심', words: ['단체', '팀', '넓', '좌석', '점심', '가성비', '직장인', '세트', '예약'] },
  { id: 'hoesik', label: '회식', words: ['회식', '단체', '룸', '고기', '술', '주류', '모임', '코스', '삼겹', '소주', '맥주', '대관'] },
  { id: 'date', label: '데이트', words: ['분위기', '데이트', '뷰', '와인', '인테리어', '감성', '조용', '기념일', '파스타'] },
  { id: 'quick', label: '빠른 한 끼', words: ['빠른', '빠르게', '간단', '혼밥', '회전', '포장', '가성비', '국밥', '분식', '웨이팅 없'] },
];

// ---------- API 응답(필요한 칸만) ----------
export type ModelInfo = { model_id: string; name: string };
export type Citation = { url: string; domain: string; title?: string | null };
export type ResponseEntity = { id: string; slug?: string; name: string; rank: number | null };
export type ModelResponse = {
  model_id: string;
  status: 'ok' | 'empty' | 'failed';
  response_text?: string | null;
  entities: ResponseEntity[];
  citations: Citation[];
};
export type Cell = { model_id: string; entity_id: string; trials: number; mentions: number };
export type HistoryPoint = { week_start: string; entity_id: string; model_id: string | null; mentioned: boolean; rank?: number | null };
export type BoardInput = {
  question: { slug: string; text: string };
  week_start: string;
  models: ModelInfo[];
  responses: ModelResponse[];
  cells: Cell[];
  entities: { id: string; slug?: string; name: string }[];
  history: HistoryPoint[];
};

export type SourceKind = 'map' | 'blog' | 'youtube' | 'other';
export type TieState = 'leader-clear' | 'leader-tied' | 'tied-with-leader' | 'behind';

export type Card = {
  id: string;
  name: string;
  aiCount: number;
  aiTotal: number;
  unanimous: boolean;
  modelNames: string[];
  bestRank: number | null;
  mentions: number;
  trials: number;
  rate: number;
  ci: [number, number];
  tie: TieState;
  trend: 'up' | 'down' | 'flat' | 'none';
  trendSeries: { week: string; value: number }[];
  sources: Record<SourceKind, number>;
  links: Citation[];
  /** 인용 도메인별 개수(많은 순). 출처 거품 판정에 쓴다. */
  domains: { domain: string; count: number }[];
  /** 이번 주 답한 AI마다 추천 여부·순위(없으면 null)·그 AI 답이 인용한 도메인. 공식 서비스 순서. */
  perModel: { modelId: string; name: string; recommended: boolean; rank: number | null; domains: string[] }[];
  /** 지난주 대비 AI별 순위 변동. */
  delta: WeekDelta;
  /** AI 답변에서 가게 이름 바로 뒤 한 문장(추천 이유 요약). */
  reason: string;
  tagHits: string[];
  score: number;
};

// ---------- 6대 AI 공식 서비스명 ----------
/** GenRank.com 패널의 공식 서비스명과 표시 순서. 모델 성격을 덧붙이지 않는다(이름만). */
export const AI_SURFACES: { name: string; match: RegExp }[] = [
  { name: 'ChatGPT', match: /openai|chatgpt|gpt/ },
  { name: '네이버 AI 브리핑', match: /briefing|브리핑/ },
  { name: '네이버 AI탭', match: /ai[\s_-]*tab|ai\s*탭/ },
  { name: 'Claude', match: /anthropic|claude/ },
  { name: 'Gemini', match: /gemini/ },
  { name: '구글 AI 개요', match: /overview|ai\s*개요|google[/_-]aio/ },
];
// 겹치는 낱말(예: google/gemini 와 google ai overview)은 구체적인 것부터 본다.
const MATCH_ORDER = ['네이버 AI 브리핑', '네이버 AI탭', '구글 AI 개요', 'ChatGPT', 'Claude', 'Gemini'];

/** API의 model_id·name을 공식 서비스명으로. 모르는 모델이면 API가 준 이름 그대로. */
export function officialModelName(modelId: string, name?: string | null): string {
  const hay = `${modelId || ''} ${name || ''}`.toLowerCase();
  for (const n of MATCH_ORDER) if (AI_SURFACES.find((s) => s.name === n)!.match.test(hay)) return n;
  return name || modelId;
}

function surfaceOrder(name: string): number {
  const i = AI_SURFACES.findIndex((s) => s.name === name);
  return i < 0 ? AI_SURFACES.length : i;
}

/** 'www.'·'m.' 을 뗀 소문자 도메인. m.blog.naver.com 과 blog.naver.com 을 같은 출처로 센다. */
export function normDomain(domain: string): string {
  return (domain || '').toLowerCase().trim().replace(/^(www|m)\./, '');
}

// ---------- 지난주 대비 변동 ----------
export type DeltaItem = { name: string; kind: 'up' | 'down' | 'same' | 'new' | 'out'; steps: number; prevRank: number | null; curRank: number | null };
export type WeekDelta = { from: string | null; to: string | null; items: DeltaItem[]; netSteps: number; newCount: number };

/** 기록의 마지막 두 주를 AI별로 비교한다. 계단 = 지난주 순위 − 이번 주 순위(+면 올라감). */
export function weekDeltaOf(points: HistoryPoint[], entityId: string, nameOf: (id: string) => string = (id) => id): WeekDelta {
  const mine = points.filter((p) => p.entity_id === entityId && p.model_id);
  const weeks = Array.from(new Set(mine.map((p) => p.week_start))).sort();
  if (weeks.length < 2) return { from: null, to: weeks[0] || null, items: [], netSteps: 0, newCount: 0 };
  const [from, to] = weeks.slice(-2);
  const at = (w: string, m: string) => mine.find((p) => p.week_start === w && p.model_id === m);
  const models = Array.from(new Set(mine.filter((p) => p.week_start === from || p.week_start === to).map((p) => p.model_id as string)));
  const items: DeltaItem[] = [];
  for (const m of models) {
    const a = at(from, m), b = at(to, m);
    const was = !!a?.mentioned, now = !!b?.mentioned;
    const prevRank = was && typeof a?.rank === 'number' ? a.rank : null;
    const curRank = now && typeof b?.rank === 'number' ? b.rank : null;
    if (!was && !now) continue;
    let kind: DeltaItem['kind'] = 'same', steps = 0;
    if (!was) kind = 'new';
    else if (!now) kind = 'out';
    else if (prevRank !== null && curRank !== null) {
      steps = prevRank - curRank;
      kind = steps > 0 ? 'up' : steps < 0 ? 'down' : 'same';
    }
    items.push({ name: nameOf(m), kind, steps, prevRank, curRank });
  }
  items.sort((x, y) => surfaceOrder(x.name) - surfaceOrder(y.name));
  return { from, to, items, netSteps: items.reduce((s, i) => s + i.steps, 0), newCount: items.filter((i) => i.kind === 'new').length };
}

/** AI 답의 마크다운 표시(**굵게**, __밑줄__, `코드`, # 제목, [글](주소))를 걷어낸 맨글. */
export function plainText(text: string): string {
  return (text || '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*+|__+|`+/g, '')
    .replace(/^[ \t]*#{1,6}[ \t]*/gm, '');
}

const LEAD_JUNK = /^[\s:：\-–—)\]】>|]+/;
const MIN_REASON = 5;

/** 가게 이름 바로 뒤 첫 문장(최대 max자). 5자 미만이면 같은 줄 다음 문장. 없으면 ''(→ 다른 AI 답으로 넘어감). */
export function reasonOf(text: string, name: string, max = 50): string {
  const clean = plainText(text);
  const at = name ? clean.indexOf(name) : -1;
  if (at < 0) return '';
  const line = clean.slice(at + name.length).split('\n')[0];
  const sentence = line.split(/(?<=[.!?。])\s+/)
    .map((s) => s.replace(LEAD_JUNK, '').trim())
    .find((s) => s.length >= MIN_REASON) || '';
  return sentence.length > max ? `${sentence.slice(0, max - 1)}…` : sentence;
}

// ---------- 정보가 풍부한 추천 이유(여행 동선용) ----------
const RICH_WORDS = [
  '메뉴', '대표', '시그니처', '유명', '인기', '맛', '분위기', '뷰', '바다', '오션', '전망', '풍경', '라떼', '커피', '디저트', '빵', '케이크',
  '순두부', '짬뽕', '국수', '막국수', '비빔밥', '물회', '해산물', '고기', '한옥', '감성', '웨이팅', '현지인', '신선', '수제', '직접', '정갈',
  '푸짐', '가성비', '노포', '전통', '고소', '담백', '진한', '쫄깃', '바삭', '산책', '해변', '야경', '테라스', '로스팅', '꼭', '추천',
];
const NOISE_LINE = /^(주소|위치|전화|연락처|영업\s*시간|운영\s*시간|휴무|가격대?|주차|예약)\s*[:：]/;
/**
 * 괄호 동네명·주소·전화·주소창·목록 머리표를 걷어낸 글.
 * 붙은 괄호는 빈칸 없이 뗀다(짬뽕순두부(…)와 → 짬뽕순두부와). 전화·주소를 뺀 괄호는 남은 구분자를 정리한다('( / 브레이크…)' → '(브레이크…)').
 */
function stripNoise(s: string): string {
  return s
    .replace(/https?:\/\/\S+|www\.\S+/g, ' ')
    .replace(/\s?(\([^()]{0,40}\)|（[^（）]{0,40}）|\[[^\]]{0,40}\])/g, '')
    .replace(/0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}/g, ' ')
    .replace(/([가-힣]+도\s+)?[가-힣]+(시|군|구)\s+[가-힣0-9]+(로|길)\s*\d+[0-9-]*(번길\s*[0-9-]+)?/g, ' ')
    .replace(/\(\s*[/·,|]\s*/g, '(').replace(/\s*[/·,|]\s*\)/g, ')').replace(/\(\s*\)/g, '')
    .replace(/^\s*\d+[.)]\s+/, '')
    .replace(/^[\s:：\-–—)\]】>|•·*,.]+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
/** 조사로 시작하는 문장(앞의 장소명·주소가 잘려 나간 조각). */
const DANGLING = /^(에서|에게|으로|[에은는이가을를와과도의로])(?=[\s,.]|$)/;
/**
 * stripNoise 로 앞 주소·괄호가 빠져 조사로 시작하게 된 문장('… 77에 있으며, 대기가 잦아요' → '에 있으며, …')은
 * 첫 쉼표 뒤만 남기고(그것도 조사로 시작하면 버림), 원문부터 조사로 시작한 문장('이 집은 …')은 그대로 둔다.
 */
function cleanPart(raw: string): string {
  const c = stripNoise(raw);
  if (!DANGLING.test(c) || DANGLING.test(raw.replace(/^[\s\-*•·]+/, ''))) return c;
  const rest = c.includes(',') ? c.slice(c.indexOf(',') + 1).trim() : '';
  return DANGLING.test(rest) ? '' : rest;
}
/** 문장 하나의 정보량: 서로 다른 특징 낱말 수 × 10 + 길이(최대 8). */
export function richness(s: string): number {
  return RICH_WORDS.filter((w) => s.includes(w)).length * 10 + Math.min(s.length, 80) / 10;
}

// ---------- 가게 한 항목의 범위(다른 가게 설명이 섞이지 않게) ----------
const NUM_ITEM = /^\s*\d+[.)]\s/; // 2. 3) …
const BULLET_ITEM = /^\s*[-•·*+]\s/; // - • · * +
const HEAD_ITEM = /^\s*(\*\*|__|#{1,6}\s)/; // **다른 가게** · ## 제목
const indentOf = (raw: string) => (raw.match(/^[ \t]*/)?.[0] || '').replace(/\t/g, '    ').length;
/** 같은 줄 안에서 다음 항목이 이어 나오면(… 2. 대풍칼국수 / … • 곰돌이왕만두) 그 앞에서 자른다. */
const cutInline = (s: string) => s.split(/\s+(?=\d+[.)]\s+\S)|\s+(?=[•]\s)/)[0];

/**
 * 원문 rawLines[i] 줄에서 이름(n) 뒤 글 + 그 가게에 딸린 줄만 돌려준다(최대 220자).
 *  - 이름 줄에 설명이 있으면 그 줄(첫 줄바꿈)에서 끝. 단, 이름 줄보다 더 들여 쓴 하위 줄(   - 대표 메뉴: …)은 그 가게 것.
 *  - 이름 줄이 제목뿐이면('1. 툇마루 (초당동)') 다음 항목(번호·같은 글머리표·**굵은 이름**·빈 줄) 전까지 설명 줄을 붙인다.
 */
function itemTail(rawLines: string[], i: number, cleanLine: string, end: number): string {
  const raw = rawLines[i];
  const base = indentOf(raw);
  const bullet = BULLET_ITEM.test(raw);
  const first = cutInline(cleanLine.slice(end));
  const headerOnly = stripNoise(first).replace(LEAD_JUNK, '').length < MIN_REASON;
  const out = [first];
  let gap = false;
  for (let k = i + 1; k < rawLines.length && out.join('\n').length < 220; k++) {
    const line = rawLines[k];
    if (!line.trim()) { gap = true; continue; }
    if (indentOf(line) > base) { out.push(cutInline(plainText(line))); continue; } // 하위 줄 = 이 가게 설명
    const sibling = NUM_ITEM.test(line) || HEAD_ITEM.test(line) || (bullet && BULLET_ITEM.test(line));
    if (!headerOnly || gap || sibling) break; // 다음 가게(또는 이름 줄에 이미 설명이 있음) → 첫 줄바꿈에서 끝
    out.push(cutInline(plainText(line)));
  }
  return out.join('\n').slice(0, 220);
}

/**
 * 답변 원문에서 가게 이름이 나오는 곳마다 그 가게 항목(itemTail: 이름 줄 + 딸린 하위 줄, 다음 가게 전까지)만 보고,
 * 괄호 동네명·주소·전화를 뺀 뒤 메뉴·특징·분위기가 가장 풍부한 1~2문장(20~110자)을 고른다. 없으면 ''.
 */
export function richReasonOf(text: string, name: string, min = 20, max = 110): string {
  const rawLines = (text || '').split('\n');
  const names = Array.from(new Set([name, (name || '').replace(/\s+/g, '')])).filter((n) => n.length >= 2);
  let best = { s: '', r: -1 };
  for (const n of names) {
    for (let li = 0; li < rawLines.length; li++) {
      const clean = plainText(rawLines[li]);
      for (let at = clean.indexOf(n); at >= 0; at = clean.indexOf(n, at + n.length)) {
        let tail = itemTail(rawLines, li, clean, at + n.length);
        if (/^[은는이가을를와과도의에]/.test(tail)) tail = n + tail; // '툇마루는 흑임자라떼로…' → 이름째 한 문장(끊긴 조각 아님)
        const parts = tail.split(/\n|(?<=[.!?。])\s+/).map((s) => s.trim()).filter((s) => s && !NOISE_LINE.test(s.replace(/^[\s\-*•·]+/, '')))
          .map(cleanPart).filter(Boolean);
        const units: string[] = [];
        parts.forEach((s, i) => {
          units.push(s);
          if (parts[i + 1]) units.push(`${s}${/[.!?。]$/.test(s) ? ' ' : ' · '}${parts[i + 1]}`);
        });
        for (const u of units) {
          if (u.length < min || u.length > max) continue;
          const r = richness(u);
          if (r > best.r) best = { s: u, r };
        }
      }
    }
  }
  return best.s;
}

/** AI별 실제 추천 이유(그 가게를 추천한 응답에서 richReasonOf, 공식 서비스 순서, 최대 max개, 같은 문장 중복 없음). */
export function aiReasonsOf(input: BoardInput, entityId: string, name: string, max = 3): { ai: string; text: string }[] {
  const out: { ai: string; text: string }[] = [];
  const nameOf = new Map(input.models.map((m) => [m.model_id, officialModelName(m.model_id, m.name)]));
  const rs = input.responses.filter((r) => r.status === 'ok' && r.entities.some((e) => e.id === entityId))
    .map((r) => ({ ai: nameOf.get(r.model_id) || officialModelName(r.model_id), text: richReasonOf(r.response_text || '', name) }))
    .filter((x) => x.text)
    .sort((a, b) => surfaceOrder(a.ai) - surfaceOrder(b.ai));
  for (const x of rs) {
    if (out.length >= max) break;
    if (out.some((o) => o.ai === x.ai || o.text === x.text)) continue;
    out.push(x);
  }
  return out;
}

// ---------- 통계 ----------
/** 95% 윌슨 신뢰구간. 표본이 작아도 0~1 밖으로 나가지 않는다. */
export function wilson(mentions: number, trials: number, z = 1.96): [number, number] {
  if (!trials || trials <= 0) return [0, 1];
  const p = Math.min(Math.max(mentions / trials, 0), 1);
  const z2 = z * z;
  const denom = 1 + z2 / trials;
  const center = (p + z2 / (2 * trials)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / trials + z2 / (4 * trials * trials))) / denom;
  return [Math.max(0, center - half), Math.min(1, center + half)];
}

export function overlaps(a: [number, number], b: [number, number]): boolean {
  return a[0] <= b[1] && b[0] <= a[1];
}

/** 언급률 1위와 신뢰구간이 겹치면 '통계적 동률'. 1위 자신은 겹치는 후보가 있으면 leader-tied. */
export function markTies<T extends { rate: number; ci: [number, number] }>(cards: T[]): (T & { tie: TieState })[] {
  if (cards.length === 0) return [];
  let leader = 0;
  cards.forEach((c, i) => { if (c.rate > cards[leader].rate) leader = i; });
  const L = cards[leader];
  const anyTied = cards.some((c, i) => i !== leader && overlaps(c.ci, L.ci));
  return cards.map((c, i) => {
    let tie: TieState;
    if (i === leader) tie = anyTied ? 'leader-tied' : 'leader-clear';
    else tie = overlaps(c.ci, L.ci) ? 'tied-with-leader' : 'behind';
    return { ...c, tie };
  });
}

// ---------- 출처·상황 태그 ----------
export function classifySource(domain: string): SourceKind {
  const d = (domain || '').toLowerCase().replace(/^www\./, '');
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(d)) return 'youtube';
  if (/^(map|place|m\.place|pcmap)\.naver\.com$|(^|\.)map\.kakao\.com$|^maps\.google\.com$|(^|\.)kakaomap\.com$/.test(d)) return 'map';
  if (/^(m\.)?blog\.naver\.com$|^(m\.)?post\.naver\.com$|tistory\.com$|^brunch\.co\.kr$|^velog\.io$|blog\.daum\.net$/.test(d)) return 'blog';
  return 'other';
}

/** 응답 글에서 가게 이름 앞뒤 문장 조각을 뽑는다(상황 태그 근거). */
export function extractSnippets(text: string, name: string, before = 60, after = 120): string[] {
  if (!text || !name) return [];
  const out: string[] = [];
  const names = Array.from(new Set([name, name.replace(/\s+/g, '')])).filter((n) => n.length >= 2);
  for (const n of names) {
    let from = 0;
    for (;;) {
      const at = text.indexOf(n, from);
      if (at < 0) break;
      out.push(text.slice(Math.max(0, at - before), Math.min(text.length, at + n.length + after)));
      from = at + n.length;
    }
  }
  return out;
}

/** 태그 낱말 중 조각에 실제로 나온 것(중복 없이). */
export function tagHits(snippets: string[], tag: TagId | null): string[] {
  if (!tag) return [];
  const def = TAGS.find((t) => t.id === tag);
  if (!def) return [];
  const joined = snippets.join(' ');
  return def.words.filter((w) => joined.includes(w));
}

/** 4주 추세: 주마다 추천한 AI 수. 처음 주 대비 마지막 주 ±1 이상이면 상승/하락. */
export function trendOf(points: HistoryPoint[], entityId: string): { trend: Card['trend']; series: { week: string; value: number }[] } {
  const byWeek = new Map<string, number>();
  for (const p of points) {
    if (p.entity_id !== entityId) continue;
    byWeek.set(p.week_start, (byWeek.get(p.week_start) || 0) + (p.mentioned ? 1 : 0));
  }
  const series = Array.from(byWeek.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([week, value]) => ({ week, value }));
  if (series.length < 2) return { trend: 'none', series };
  const diff = series[series.length - 1].value - series[0].value;
  return { trend: diff >= 1 ? 'up' : diff <= -1 ? 'down' : 'flat', series };
}

/**
 * 카드 점수(0~100):
 *  AI 합의 50점(추천 AI 수 / 응답 AI 수) + 4주 언급률 30점 + 상황 태그 근거 최대 20점(낱말 1개당 4점).
 */
export function cardScore(aiCount: number, aiTotal: number, rate: number, hits: number): number {
  const consensus = aiTotal > 0 ? (aiCount / aiTotal) * 50 : 0;
  return Math.round((consensus + rate * 30 + Math.min(hits, 5) * 4) * 10) / 10;
}

// ---------- 업체가 아닌 플랫폼 이름(지도·예약·리뷰 앱) ----------
/** AI 답이 출처로 말한 플랫폼이 업체처럼 엔티티로 들어오는 경우. 띄어쓰기·대소문자 무시, 이름 전체가 같을 때만. */
export const PLATFORM_NAMES = [
  '네이버', '네이버 지도', '네이버 플레이스', '네이버 예약', '네이버 블로그', '카카오맵', '카카오 지도', '구글 지도', '구글 맵',
  '캐시닥', '강남언니', '바비톡', '모두닥', '식신',
  '건강보험심사평가원 병원 정보 서비스', '건강보험심사평가원', '심평원', '하이닥', '굿닥', '똑닥', '다이닝코드', '캐치테이블', '야놀자', '여기어때', '망고플레이트',
  'naver map', 'naver place', 'kakaomap', 'kakao map', 'google maps', 'google map', 'catchtable', 'yanolja', 'babitalk', 'modoodoc', 'cashdoc', 'diningcode',
];
const normName = (s: string) => (s || '').toLowerCase().replace(/[\s·.\-_()]/g, '');
const PLATFORM_SET = new Set(PLATFORM_NAMES.map(normName));
/** '네이버 지도'·'캐치테이블 앱'·'강남언니 리뷰' → true. '식신 고깃집'처럼 업체 이름이 붙으면 false. */
export function isPlatformName(name: string): boolean {
  const n = normName(name).replace(/(앱|어플|리뷰|후기)$/, '');
  return PLATFORM_SET.has(n);
}

export function buildCards(input: BoardInput, tag: TagId | null = null): Card[] {
  const okResponses = input.responses.filter((r) => r.status === 'ok');
  const nameOf = new Map(input.models.map((m) => [m.model_id, officialModelName(m.model_id, m.name)]));
  const nameFor = (id: string) => nameOf.get(id) || officialModelName(id);
  const aiTotal = new Set(okResponses.map((r) => r.model_id)).size;

  const ents = new Map<string, string>();
  for (const e of input.entities) ents.set(e.id, e.name);
  for (const r of okResponses) for (const e of r.entities) if (!ents.has(e.id)) ents.set(e.id, e.name);
  for (const [id, name] of ents) if (isPlatformName(name)) ents.delete(id);

  const base = Array.from(ents.entries()).map(([id, name]) => {
    const mine = okResponses.filter((r) => r.entities.some((e) => e.id === id));
    const modelIds = Array.from(new Set(mine.map((r) => r.model_id)));
    const ranks = mine.flatMap((r) => r.entities.filter((e) => e.id === id).map((e) => e.rank)).filter((x): x is number => typeof x === 'number');
    let mentions = 0, trials = 0;
    for (const c of input.cells) if (c.entity_id === id) { mentions += c.mentions || 0; trials += c.trials || 0; }
    const rate = trials > 0 ? mentions / trials : 0;
    const sources: Record<SourceKind, number> = { map: 0, blog: 0, youtube: 0, other: 0 };
    const links: Citation[] = [];
    const seen = new Set<string>();
    const domainCount = new Map<string, number>();
    for (const r of mine) for (const c of r.citations || []) {
      if (!c.url || seen.has(c.url)) continue;
      seen.add(c.url);
      sources[classifySource(c.domain)] += 1;
      const d = normDomain(c.domain);
      domainCount.set(d, (domainCount.get(d) || 0) + 1);
      links.push(c);
    }
    const perModel = Array.from(new Set(okResponses.map((r) => r.model_id))).map((m) => {
      const rs = okResponses.filter((r) => r.model_id === m);
      const rk = rs.flatMap((r) => r.entities.filter((e) => e.id === id).map((e) => e.rank)).filter((x): x is number => typeof x === 'number');
      const hit = rs.some((r) => r.entities.some((e) => e.id === id));
      const ds = hit ? Array.from(new Set(rs.flatMap((r) => (r.citations || []).map((c) => normDomain(c.domain))))) : [];
      return { modelId: m, name: nameFor(m), rank: hit ? (rk.length ? Math.min(...rk) : null) : null, recommended: hit, domains: ds };
    }).sort((a, b) => surfaceOrder(a.name) - surfaceOrder(b.name));
    const snippets = mine.flatMap((r) => extractSnippets(r.response_text || '', name));
    const hits = tagHits(snippets, tag);
    const { trend, series } = trendOf(input.history, id);
    return {
      id, name,
      aiCount: modelIds.length,
      aiTotal,
      unanimous: aiTotal > 0 && modelIds.length === aiTotal,
      modelNames: perModel.filter((p) => p.recommended).map((p) => p.name),
      perModel,
      domains: Array.from(domainCount.entries()).map(([domain, count]) => ({ domain, count })).sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain)),
      delta: weekDeltaOf(input.history, id, nameFor),
      reason: mine.map((r) => reasonOf(r.response_text || '', name)).find(Boolean) || '',
      bestRank: ranks.length ? Math.min(...ranks) : null,
      mentions, trials, rate,
      ci: wilson(mentions, trials),
      trend, trendSeries: series,
      sources,
      links: links.sort((a, b) => order(classifySource(a.domain)) - order(classifySource(b.domain))).slice(0, 3),
      tagHits: hits,
      score: cardScore(modelIds.length, aiTotal, rate, hits.length),
    };
  });

  return markTies(base.filter((c) => c.aiCount > 0 || c.mentions > 0))
    .sort((a, b) => b.score - a.score || b.rate - a.rate || a.name.localeCompare(b.name));
}

function order(k: SourceKind): number {
  return { map: 0, blog: 1, youtube: 2, other: 3 }[k];
}

// ---------- 어제 먹은 메뉴·식당 제외 ----------
export type MealRecord = { date: string; category: string; entityId: string; name: string; region?: string };

/** 'YYYY-MM-DD' 날짜 더하기(시간대 영향 없음). */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/** 오늘 기준 days일 전부터 오늘까지의 기록. 기본은 어제+오늘. */
export function recentRecords(records: MealRecord[], today: string, days = 1): MealRecord[] {
  const from = addDays(today, -days);
  return records.filter((r) => r.date >= from && r.date <= today);
}

export function excludeRecent<T extends { id: string }>(cards: T[], records: MealRecord[], today: string, days = 1): { kept: T[]; hidden: T[] } {
  const ids = new Set(recentRecords(records, today, days).map((r) => r.entityId));
  return { kept: cards.filter((c) => !ids.has(c.id)), hidden: cards.filter((c) => ids.has(c.id)) };
}

/** 최근 먹은 세부 메뉴(한식·중식…)를 탭 맨 뒤로 보낸다. '식당 전체'·'카페'는 그대로. */
export function orderCategories(keys: string[], records: MealRecord[], today: string, days = 1): { keys: string[]; demoted: string[] } {
  const general = new Set(['places-dining', 'places-cafes']);
  const recent = new Set(recentRecords(records, today, days).map((r) => r.category).filter((k) => !general.has(k)));
  const demoted = keys.filter((k) => recent.has(k));
  return { keys: [...keys.filter((k) => !recent.has(k)), ...demoted], demoted };
}

// ---------- 투표 방 (서버 없이 URL에 담기) ----------
export type VoteOption = { i: string; n: string; a: number };
export type VoteRoom = { v: 1; r: string; c: string; w: string; d: string; o: VoteOption[]; t: number[]; p: string[] };

const MAX_OPTIONS = 5;
const MAX_VOTERS = 30;

export function makeRoom(region: string, category: string, week: string, date: string, options: VoteOption[]): VoteRoom {
  const o = options.slice(0, MAX_OPTIONS).map((x) => ({ i: String(x.i).slice(0, 80), n: String(x.n).slice(0, 60), a: Math.max(0, Math.floor(Number(x.a) || 0)) }));
  return { v: 1, r: region.slice(0, 40), c: category.slice(0, 40), w: week.slice(0, 10), d: date.slice(0, 10), o, t: o.map(() => 0), p: [] };
}

export function encodeRoom(room: VoteRoom): string {
  const bytes = new TextEncoder().encode(JSON.stringify(room));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeRoom(data: string | null | undefined): VoteRoom | null {
  if (!data || data.length > 6000 || !/^[A-Za-z0-9_-]+$/.test(data)) return null;
  try {
    const b64 = data.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((data.length + 3) % 4);
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    const x = JSON.parse(new TextDecoder().decode(bytes));
    if (!x || x.v !== 1 || !Array.isArray(x.o) || !Array.isArray(x.t) || !Array.isArray(x.p)) return null;
    if (x.o.length < 1 || x.o.length > MAX_OPTIONS || x.t.length !== x.o.length || x.p.length > MAX_VOTERS) return null;
    if (!x.o.every((o: VoteOption) => o && typeof o.i === 'string' && typeof o.n === 'string')) return null;
    if (!x.t.every((n: unknown) => Number.isInteger(n) && (n as number) >= 0)) return null;
    const room = makeRoom(String(x.r || ''), String(x.c || ''), String(x.w || ''), String(x.d || ''), x.o);
    room.t = x.t.slice();
    room.p = x.p.map((s: unknown) => String(s).slice(0, 20));
    return room;
  } catch {
    return null;
  }
}

/** 한 사람이 한 표. 같은 이름이면 거절(ok:false). 원본은 바꾸지 않는다. */
export function applyVote(room: VoteRoom, index: number, voter: string): { ok: boolean; room: VoteRoom; reason?: string } {
  const name = voter.trim().slice(0, 20);
  if (!name) return { ok: false, room, reason: '이름을 적어 주세요' };
  if (index < 0 || index >= room.o.length) return { ok: false, room, reason: '없는 후보예요' };
  if (room.p.some((p) => p.toLowerCase() === name.toLowerCase())) return { ok: false, room, reason: '이미 투표한 이름이에요' };
  if (room.p.length >= MAX_VOTERS) return { ok: false, room, reason: '투표 인원이 가득 찼어요' };
  const t = room.t.slice();
  t[index] += 1;
  return { ok: true, room: { ...room, t, p: [...room.p, name] } };
}

/** 최다 득표. 같으면 AI 추천 수가 많은 쪽, 그것도 같으면 먼저 담긴 쪽. */
export function winnerOf(room: VoteRoom): { index: number; tied: boolean } | null {
  if (room.t.every((n) => n === 0)) return null;
  const max = Math.max(...room.t);
  const tops = room.t.map((n, i) => (n === max ? i : -1)).filter((i) => i >= 0);
  tops.sort((a, b) => room.o[b].a - room.o[a].a || a - b);
  return { index: tops[0], tied: tops.length > 1 };
}

// ---------- 내 위치 → 가까운 상권 ----------
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function nearest<T extends { lat: number; lng: number }>(me: { lat: number; lng: number }, list: T[]): { item: T; km: number } | null {
  let best: { item: T; km: number } | null = null;
  for (const item of list) {
    const km = distanceKm(me, item);
    if (!best || km < best.km) best = { item, km };
  }
  return best;
}
