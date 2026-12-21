// 거품체크 서버 프록시: API 키는 lib/genrank-fetch.ts 에서만 읽고 브라우저로 보내지 않는다.
// GET /api/check?category=<10개 진료과 화이트리스트 key>&region=<slug>
//  → { source: 'live'|'fallback', week_start, regions, region, category, board, meta, franchiseNames, nationalCare }
// 지역을 안 주면 강남구(측정된 경우)를 먼저 보여 준다. 오늘픽(/api/genrank)과 캐시를 같이 쓴다.
// 피부과·치과는 전국 교차 질문 2종(프랜차이즈 브랜드 목록 · 전국 질환 진료 상위 5곳)을 함께 불러온다.
// 전국 질문이 실패해도 지역 목록은 그대로 돌려준다(franchiseNames: [] · nationalCare: null).
import { NextResponse } from 'next/server';
import { CHECK_KEYS, DEFAULT_CHECK, categoryOf, nationalCareOf } from '@/lib/bubble-check';
import type { NationalCare } from '@/lib/bubble-check';
import { buildCards } from '@/lib/scoring';
import { CHECK_SAMPLE_REGIONS, checkSampleBoard } from '@/lib/check-sample';
import { ApiError, SLUG_RE, loadRegions, loadBoard, loadNationalBoard, failNotice } from '@/lib/genrank-fetch';
import type { Region, Meta } from '@/lib/types';

export const dynamic = 'force-dynamic';

const ALLOWED = new Set<string>(CHECK_KEYS);
const DEFAULT_REGION = '강남구';

type Extras = { franchiseNames: string[]; nationalCare: NationalCare | null };
const NO_EXTRAS: Extras = { franchiseNames: [], nationalCare: null };

function pickRegion(regions: Region[], slug: string): Region {
  return regions.find((r) => r.slug === slug)
    || regions.find((r) => r.name === DEFAULT_REGION || r.aliases.includes(DEFAULT_REGION))
    || regions[0];
}

/** 전국 교차 질문 2종을 병렬로. 하나씩 실패해도 나머지는 쓴다. */
async function loadExtras(leaf: string): Promise<Extras> {
  const nat = categoryOf(leaf)?.national;
  if (!nat) return NO_EXTRAS;
  const [brands, care] = await Promise.allSettled([loadNationalBoard(nat.brands), loadNationalBoard(nat.care)]);
  return {
    franchiseNames: brands.status === 'fulfilled' ? buildCards(brands.value).map((c) => c.name) : [],
    nationalCare: care.status === 'fulfilled' ? nationalCareOf(nat.title, buildCards(care.value)) : null,
  };
}

function fallback(regionSlug: string, leaf: string, notice: string, extras: Extras) {
  const region = CHECK_SAMPLE_REGIONS.find((r) => r.slug === regionSlug) || CHECK_SAMPLE_REGIONS[0];
  const board = checkSampleBoard(leaf, region.slug);
  const meta: Meta = { source: 'sample', fetchedAt: new Date().toISOString(), notice };
  return { source: 'fallback' as const, week_start: board.week_start, regions: CHECK_SAMPLE_REGIONS, region: region.slug, category: leaf, board, meta, ...extras };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const regionSlug = url.searchParams.get('region') || '';
  const leafRaw = url.searchParams.get('category') || DEFAULT_CHECK;
  const leaf = ALLOWED.has(leafRaw) ? leafRaw : DEFAULT_CHECK;
  if (regionSlug && !SLUG_RE.test(regionSlug)) {
    return NextResponse.json({ error: 'bad region' }, { status: 400 });
  }

  const extrasP = loadExtras(leaf).catch(() => NO_EXTRAS);
  try {
    const { regions, from: rFrom } = await loadRegions(ALLOWED);
    if (!regions.length) throw new ApiError(503);
    const region = pickRegion(regions, regionSlug);
    const useLeaf = region.leaves.includes(leaf) ? leaf : region.leaves[0];
    const [{ board, from }, extras] = await Promise.all([
      loadBoard(region, useLeaf),
      useLeaf === leaf ? extrasP : loadExtras(useLeaf).catch(() => NO_EXTRAS),
    ]);
    const worst = from === 'stale' || rFrom === 'stale' ? 'stale' : from;
    const meta: Meta = {
      source: worst, fetchedAt: new Date().toISOString(),
      notice: worst === 'stale' ? 'GenRank 응답이 늦어 10분 넘은 저장본을 보여 줘요.' : undefined,
    };
    return NextResponse.json({ source: 'live', week_start: board.week_start, regions, region: region.slug, category: useLeaf, board, meta, ...extras });
  } catch (e) {
    return NextResponse.json(fallback(regionSlug, leaf, failNotice(e), await extrasP));
  }
}
