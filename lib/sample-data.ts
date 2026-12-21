// API 키가 없거나 429·장애일 때 쓰는 내장 샘플.
// 가게 이름은 모두 지어낸 이름이고 화면에 '샘플' 표시가 붙는다(GenRank.com 측정 결과로 보이면 안 됨).
import type { BoardInput, ModelResponse, Cell, HistoryPoint } from './scoring';
import { FOOD_CATEGORIES } from './scoring';
import type { Region } from './types';

const ALL_LEAVES = FOOD_CATEGORIES.map((c) => c.key);

export const SAMPLE_REGIONS: Region[] = [
  ['seongsu', '성수동'], ['gangnam-station', '강남역'], ['euljiro', '을지로'], ['hongdae', '홍대'],
  ['yeouido', '여의도'], ['pangyo', '판교'], ['gwanghwamun', '광화문'], ['haeundae', '해운대'],
].map(([slug, name]) => ({ id: `sample-${slug}`, slug, name, aliases: [], leaves: ALL_LEAVES }));

export const SAMPLE_MODELS = [
  { model_id: 'sample/chatgpt', name: 'ChatGPT' },
  { model_id: 'sample/naver-briefing', name: '네이버 AI 브리핑' },
  { model_id: 'sample/claude', name: 'Claude' },
  { model_id: 'sample/gemini', name: 'Gemini' },
  { model_id: 'sample/google-aio', name: '구글 AI 개요' },
  { model_id: 'sample/naver-aitab', name: '네이버 AI탭' },
];

const MENU_WORD: Record<string, string> = {
  'places-dining': '밥집', 'places-dining-korean': '한식당', 'places-dining-chinese': '중식당',
  'places-dining-japanese': '일식당', 'places-dining-western': '양식당', 'places-cafes': '카페',
};

// 가게마다 붙는 설명(상황 태그 낱말이 섞여 있어 태그 필터를 시험할 수 있다)
const BLURBS = [
  '단체석이 넓어 팀 점심과 회식 모임에 좋고 예약이 됩니다.',
  '분위기 좋은 인테리어와 와인 리스트로 데이트 장소로 많이 꼽힙니다.',
  '회전이 빠르고 혼밥하기 편해 빠른 한 끼로 좋습니다. 포장도 됩니다.',
  '룸이 있어 회식 코스와 주류 구성이 잘 되어 있습니다.',
  '가성비 좋은 점심 세트로 직장인이 많이 찾습니다.',
  '조용하고 뷰가 좋아 기념일에 어울립니다.',
  '국밥처럼 간단하게 먹기 좋고 웨이팅 없이 들어갈 때가 많습니다.',
  '고기 메뉴가 강하고 단체 대관이 가능합니다.',
];
const LETTERS = ['가', '나', '다', '라', '마', '바', '사', '아'];
const SOURCES = [
  { url: 'https://map.naver.com/', domain: 'map.naver.com', title: '네이버 지도' },
  { url: 'https://blog.naver.com/', domain: 'blog.naver.com', title: '네이버 블로그' },
  { url: 'https://www.youtube.com/', domain: 'www.youtube.com', title: '유튜브' },
  { url: 'https://place.map.kakao.com/', domain: 'place.map.kakao.com', title: '카카오맵' },
];

/** 같은 입력이면 늘 같은 값(문자열 해시 기반 의사난수). */
function seeded(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function lastSunday(today = new Date()): string {
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - d.getUTCDay() - 7);
  return d.toISOString().slice(0, 10);
}

export function sampleBoard(leaf: string, regionSlug: string): BoardInput {
  const region = SAMPLE_REGIONS.find((r) => r.slug === regionSlug)?.name || '이 상권';
  const rnd = seeded(`${leaf}|${regionSlug}`);
  const week = lastSunday();
  const shops = LETTERS.map((L, i) => ({ id: `sample-${regionSlug}-${leaf}-${i}`, name: `(샘플) ${region} ${MENU_WORD[leaf] || '식당'} ${L}`, strength: 1 - i * 0.11, blurb: BLURBS[(i + Math.floor(rnd() * 8)) % 8] }));

  // 시연용 고정 장치: 네이버 AI 브리핑 답은 블로그만 인용하고, 마지막 가게('아')는 그 답에만 나온다
  // → '아'는 '블로그 편식 주의' + 의견 갈림픽 후보, 여러 AI가 고른 가게는 '출처 탄탄'이 된다.
  const blogOnly = 'sample/naver-briefing';
  const lone = shops[shops.length - 1];
  const responses: ModelResponse[] = SAMPLE_MODELS.map((m, mi) => {
    const drawn = shops.filter((s) => s !== lone && rnd() < s.strength);
    const picked = m.model_id === blogOnly ? [...drawn.slice(0, 4), lone] : drawn.slice(0, 5);
    const cites = m.model_id === blogOnly ? [SOURCES[1], SOURCES[1], SOURCES[1]] : [0, 1, 2].map((k) => SOURCES[(mi + k) % SOURCES.length]);
    return {
      model_id: m.model_id,
      status: 'ok',
      response_text: picked.map((s) => `${s.name}: ${s.blurb}`).join('\n'),
      entities: picked.map((s, rank) => ({ id: s.id, name: s.name, rank: rank + 1 })),
      citations: cites.map((src, k) => ({ ...src, url: `${src.url}#${m.model_id}-${k}` })),
    };
  });

  const cells: Cell[] = [];
  for (const m of SAMPLE_MODELS) for (const s of shops) {
    cells.push({ model_id: m.model_id, entity_id: s.id, trials: 4, mentions: Math.round(4 * Math.max(0, s.strength - rnd() * 0.3)) });
  }

  // 지난 3주는 의사난수, 이번 주(w=0)는 위 응답 그대로 → 카드의 '지난주 대비 변동'이 이번 주 순위와 맞는다.
  const history: HistoryPoint[] = [];
  for (let w = 3; w >= 0; w--) {
    const d = new Date(`${week}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 7 * w);
    const ws = d.toISOString().slice(0, 10);
    for (const m of SAMPLE_MODELS) {
      const now = responses.find((r) => r.model_id === m.model_id)!;
      let rank = 0;
      for (const s of shops) {
        const hit = now.entities.find((e) => e.id === s.id);
        const mentioned = w === 0 ? !!hit : rnd() < s.strength - 0.1 + (s.id.endsWith('-1') ? (3 - w) * 0.1 : 0);
        history.push({ week_start: ws, entity_id: s.id, model_id: m.model_id, mentioned, rank: w === 0 ? hit?.rank ?? null : mentioned ? ++rank : null });
      }
    }
  }

  return {
    question: { slug: `${leaf}--${regionSlug}`, text: `${region} ${MENU_WORD[leaf] || '식당'} 추천 (샘플)` },
    week_start: week,
    models: SAMPLE_MODELS,
    responses,
    cells,
    entities: shops.map((s) => ({ id: s.id, name: s.name })),
    history,
  };
}
