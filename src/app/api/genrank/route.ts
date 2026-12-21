// 서버 전용 프록시: API 키는 여기서만 읽고 브라우저로 보내지 않는다.
// GET /api/genrank?region=<상권 slug>&category=<leaf key>
//  → { source: 'live'|'fallback', week_start, regions, board, meta }
// GenRank 호출·10분 캐시·만료본 대비는 lib/genrank-fetch.ts(거품체크 /api/check 와 같이 씀).
import { NextResponse } from 'next/server';
import { FOOD_CATEGORIES } from '@/lib/scoring';
import { SAMPLE_REGIONS, sampleBoard } from '@/lib/sample-data';
import { ApiError, SLUG_RE, loadRegions, loadBoard, failNotice } from '@/lib/genrank-fetch';
import type { Meta } from '@/lib/types';

export const dynamic = 'force-dynamic';

const FOOD = new Set<string>(FOOD_CATEGORIES.map((c) => c.key));

function fallback(regionSlug: string, leaf: string, notice: string) {
  const region = SAMPLE_REGIONS.find((r) => r.slug === regionSlug) || SAMPLE_REGIONS[0];
  const board = sampleBoard(leaf, region.slug);
  const meta: Meta = { source: 'sample', fetchedAt: new Date().toISOString(), notice };
  return { source: 'fallback' as const, week_start: board.week_start, regions: SAMPLE_REGIONS, region: region.slug, board, meta };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const regionSlug = url.searchParams.get('region') || '';
  const leafRaw = url.searchParams.get('category') || 'places-dining';
  const leaf = FOOD.has(leafRaw) ? leafRaw : 'places-dining';
  if (regionSlug && !SLUG_RE.test(regionSlug)) {
    return NextResponse.json({ error: 'bad region' }, { status: 400 });
  }

  try {
    const { regions, from: rFrom } = await loadRegions(FOOD);
    if (!regions.length) throw new ApiError(503);
    const region = regions.find((r) => r.slug === regionSlug) || regions[0];
    const useLeaf = region.leaves.includes(leaf) ? leaf : region.leaves[0];
    const { board, from } = await loadBoard(region, useLeaf);
    const worst = from === 'stale' || rFrom === 'stale' ? 'stale' : from;
    const meta: Meta = {
      source: worst, fetchedAt: new Date().toISOString(),
      notice: worst === 'stale' ? 'GenRank 응답이 늦어 10분 넘은 저장본을 보여 줘요.' : undefined,
    };
    return NextResponse.json({ source: 'live', week_start: board.week_start, regions, region: region.slug, category: useLeaf, board, meta });
  } catch (e) {
    return NextResponse.json({ ...fallback(regionSlug, leaf, failNotice(e)), category: leaf });
  }
}
