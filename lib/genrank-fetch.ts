// 서버 전용(API 라우트에서만 import): GenRank API v2 호출 · 10분 캐시 · 만료본 대비.
// API 키는 여기서만 읽고 브라우저로 보내지 않는다. /api/genrank(오늘픽)와 /api/check(거품체크)가 같은 캐시를 쓴다.
import type { BoardInput, HistoryPoint } from './scoring';
import type { Region } from './types';

const BASE = 'https://www.genrank.com/api/v2';
const TTL_MS = 10 * 60 * 1000;
export const SLUG_RE = /^[a-z0-9-]{1,60}$/;

type Entry<T> = { at: number; data: T };
const cache = new Map<string, Entry<unknown>>();

export class ApiError extends Error {
  constructor(public status: number) { super(`GenRank ${status}`); }
}

async function getJson<T>(path: string): Promise<{ data: T; from: 'live' | 'cache' | 'stale' }> {
  const hit = cache.get(path) as Entry<T> | undefined;
  if (hit && Date.now() - hit.at < TTL_MS) return { data: hit.data, from: 'cache' };
  const key = process.env.GENRANK_API_KEY;
  try {
    if (!key) throw new ApiError(401);
    const res = await fetch(`${BASE}${path}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new ApiError(res.status);
    const data = (await res.json()) as T;
    cache.set(path, { at: Date.now(), data });
    return { data, from: 'live' };
  } catch (e) {
    if (hit) return { data: hit.data, from: 'stale' }; // 만료된 실제 자료가 샘플보다 낫다
    throw e;
  }
}

type RawRegion = { id: string; slug: string; name_ko: string; aliases?: string[]; leaves?: { key: string }[] };

/** 측정된 상권 목록. leaves 는 allowed 에 든 카테고리만 남기고, 하나도 없는 상권은 뺀다. */
export async function loadRegions(allowed: Set<string>) {
  const { data, from } = await getJson<{ regions: RawRegion[] }>('/regions?language=ko');
  const regions: Region[] = (data.regions || [])
    .map((r) => ({
      id: r.id, slug: r.slug, name: r.name_ko, aliases: r.aliases || [],
      leaves: (r.leaves || []).map((l) => l.key).filter((k) => allowed.has(k)),
    }))
    .filter((r) => r.leaves.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  return { regions, from };
}

type RawResults = {
  question: { slug: string; text: string };
  week_start: string;
  models: BoardInput['models'];
  responses: BoardInput['responses'];
  cells_4w?: { cells: BoardInput['cells'] };
  entities: BoardInput['entities'];
};

/** history:false 면 4주 추세(/history)를 부르지 않는다 — 여행 동선(/api/trip)처럼 질문 3개를 한꺼번에 부를 때 호출 수를 아낀다. */
export async function loadBoard(region: Region, leaf: string, opts: { history?: boolean } = {}) {
  const slug = `${leaf}--${region.slug}`;
  const q = `language=ko&region_id=${encodeURIComponent(region.id)}`;
  const results = await getJson<RawResults>(`/questions/${slug}/results?${q}`);
  // 4주 추세용. 실패해도 카드는 보여 준다.
  let history: HistoryPoint[] = [];
  if (opts.history !== false) try {
    const h = await getJson<{ points: HistoryPoint[] }>(`/questions/${slug}/history?${q}&weeks=4`);
    history = h.data.points || [];
  } catch { /* 추세만 비움 */ }
  return { board: toBoard(results.data, history), from: results.from };
}

function toBoard(r: RawResults, history: HistoryPoint[]): BoardInput {
  return {
    question: { slug: r.question.slug, text: r.question.text },
    week_start: r.week_start,
    models: r.models || [],
    responses: r.responses || [],
    cells: r.cells_4w?.cells || [],
    entities: r.entities || [],
    history,
  };
}

/** 지역 없는 전국 질문(예: 'health-dermatology-best-general'). 10분 캐시는 getJson 이 같이 맡는다. */
export async function loadNationalBoard(slug: string): Promise<BoardInput> {
  if (!SLUG_RE.test(slug)) throw new ApiError(400);
  const results = await getJson<RawResults>(`/questions/${slug}/results?language=ko`);
  return toBoard(results.data, []);
}

/** 429·401·그 밖의 장애를 사람 말로. */
export function failNotice(e: unknown): string {
  const status = e instanceof ApiError ? e.status : 0;
  return status === 429 ? '오늘 조회 한도가 차서 샘플 자료를 보여 줘요.'
    : status === 401 ? 'API 키가 없어 샘플 자료를 보여 줘요.'
    : 'GenRank 연결이 안 돼 샘플 자료를 보여 줘요.';
}
