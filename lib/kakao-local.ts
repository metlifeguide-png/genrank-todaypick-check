// 서버 전용(API 라우트에서만 import): 카카오 로컬 키워드 검색으로 장소 좌표·주소·전화·place_url 을 붙인다.
// 키(KAKAO_REST_API_KEY)는 여기서만 읽고 브라우저로 보내지 않는다. 결과는 검색어별 24시간 메모리 캐시.
// 키가 없거나 한 곳이 실패해도 예외를 밖으로 내보내지 않는다(그 장소만 null).
const ENDPOINT = 'https://dapi.kakao.com/v2/local/search/keyword.json';
const TTL_MS = 24 * 60 * 60 * 1000;
const PARALLEL = 5;

/** subCategory: category_name 끝 칸('음식점 > 한식 > 칼국수' → '칼국수') · categoryLabel: 맨 앞 칸을 뺀 나머지('한식 · 칼국수'). */
export type KakaoHit = { lat: number; lng: number; address: string; phone: string; placeUrl: string; subCategory: string; categoryLabel: string };
export type KakaoPlace = KakaoHit & { id: string; name: string };
export type Doc = { id?: string; place_name?: string; x?: string; y?: string; road_address_name?: string; address_name?: string; phone?: string; place_url?: string; category_name?: string; category_group_code?: string };

/** 맛집·카페 이름 조회 때 먼저 볼 카카오 분류(FD6 음식점 · CE7 카페). 없으면 분류 없이 찾는다. */
export const LOOKUP_CATEGORY: Partial<Record<string, string>> = { dining: 'FD6', cafe: 'CE7' };

/** 주차장(PK6 또는 세부 업종 '주차장')은 가게 좌표로 쓰지 않는다(예: '테라로사 커피공장 주차장'). */
export function isParkingDoc(d: Doc): boolean {
  return d.category_group_code === 'PK6' || categoryOf(d.category_name).subCategory === '주차장';
}
/** 검색 결과에서 좌표가 있고 주차장이 아닌 첫 곳 → KakaoHit. 없으면 null. */
export function firstUsableHit(docs: Doc[]): KakaoHit | null {
  for (const d of docs) {
    const lat = Number(d.y), lng = Number(d.x);
    if (!d.x || !d.y || !Number.isFinite(lat) || !Number.isFinite(lng) || isParkingDoc(d)) continue;
    return { lat, lng, address: d.road_address_name || d.address_name || '', phone: d.phone || '', placeUrl: d.place_url || '', ...categoryOf(d.category_name) };
  }
  return null;
}

/** 카카오 category_name → { subCategory, categoryLabel }. 칸이 하나뿐이면 둘 다 그 칸. */
export function categoryOf(categoryName: string | undefined): { subCategory: string; categoryLabel: string } {
  const parts = (categoryName || '').split('>').map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return { subCategory: '', categoryLabel: '' };
  return { subCategory: parts[parts.length - 1], categoryLabel: (parts.length > 1 ? parts.slice(1) : parts).join(' · ') };
}

const cache = new Map<string, { at: number; hit: KakaoHit | null }>();
const listCache = new Map<string, { at: number; list: KakaoPlace[] }>();

/** 여러 곳 검색(숙소·관광지 목록용). category 예: AD5(숙박)·AT4(관광명소). 결과 없음도 24시간 캐시, 통신 실패는 캐시하지 않고 []. */
export async function kakaoSearch(query: string, opts: { size?: number; category?: string } = {}): Promise<KakaoPlace[]> {
  const key = process.env.KAKAO_REST_API_KEY;
  const size = Math.min(Math.max(opts.size || 5, 1), 15);
  if (!key || !query.trim()) return [];
  const ck = `${query}|${opts.category || ''}|${size}`;
  const hit = listCache.get(ck);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.list;
  try {
    const qs = new URLSearchParams({ query, size: String(size), ...(opts.category ? { category_group_code: opts.category } : {}) });
    const res = await fetch(`${ENDPOINT}?${qs}`, {
      headers: { Authorization: `KakaoAK ${key}` }, cache: 'no-store', signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const docs = ((await res.json()) as { documents?: Doc[] }).documents || [];
    const list: KakaoPlace[] = [];
    for (const d of docs) {
      const lat = Number(d.y), lng = Number(d.x);
      if (!d.id || !d.place_name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      list.push({ id: d.id, name: d.place_name, lat, lng, address: d.road_address_name || d.address_name || '', phone: d.phone || '', placeUrl: d.place_url || '', ...categoryOf(d.category_name) });
    }
    listCache.set(ck, { at: Date.now(), list });
    return list;
  } catch {
    return [];
  }
}

export function kakaoEnabled(): boolean {
  return !!process.env.KAKAO_REST_API_KEY;
}

/** 한 번 조회: 주차장을 뺀 첫 결과. 결과 없음 = null, 통신 실패 = undefined. */
async function lookupOnce(key: string, query: string, category?: string): Promise<KakaoHit | null | undefined> {
  try {
    const qs = new URLSearchParams({ query, size: '5', ...(category ? { category_group_code: category } : {}) });
    const res = await fetch(`${ENDPOINT}?${qs}`, {
      headers: { Authorization: `KakaoAK ${key}` }, cache: 'no-store', signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return undefined;
    return firstUsableHit(((await res.json()) as { documents?: Doc[] }).documents || []);
  } catch {
    return undefined;
  }
}

/**
 * 검색어 하나 → 첫 결과(주차장 제외). category(FD6·CE7)를 주면 그 분류부터 찾고, 결과가 없을 때만 분류 없이 다시 찾는다.
 * 결과 없음은 null 로 캐시, 통신 실패는 캐시하지 않고 null.
 */
export async function kakaoLookup(query: string, category?: string): Promise<KakaoHit | null> {
  const key = process.env.KAKAO_REST_API_KEY;
  if (!key || !query.trim()) return null;
  const ck = `${query}|${category || ''}`;
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.hit;
  let found = category ? await lookupOnce(key, query, category) : null;
  if (found === null) found = await lookupOnce(key, query);
  if (found === undefined) return null;
  cache.set(ck, { at: Date.now(), hit: found });
  return found;
}

/** 여러 검색어를 5개씩 나눠 조회(categories[i] = i번째 검색어의 우선 분류). 순서 그대로 결과를 돌려준다. */
export async function kakaoLookupAll(queries: string[], categories: (string | undefined)[] = []): Promise<(KakaoHit | null)[]> {
  const out: (KakaoHit | null)[] = new Array(queries.length).fill(null);
  for (let i = 0; i < queries.length; i += PARALLEL) {
    const part = await Promise.all(queries.slice(i, i + PARALLEL).map((q, k) => kakaoLookup(q, categories[i + k])));
    part.forEach((h, k) => { out[i + k] = h; });
  }
  return out;
}
