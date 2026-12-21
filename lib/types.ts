import type { BoardInput } from './scoring';

/** 브라우저로 보내는 상권 정보(필요한 칸만). leaves = 이 상권에서 측정된 식당·카페 카테고리 키. */
export type Region = { id: string; slug: string; name: string; aliases: string[]; leaves: string[] };

/** live: 방금 받음 · cache: 10분 캐시 · stale: 캐시 만료본(장애 대비) · sample: 내장 샘플(실데이터 아님) */
export type DataSource = 'live' | 'cache' | 'stale' | 'sample';

export type Meta = { source: DataSource; fetchedAt: string; notice?: string };

export type RegionsPayload = { regions: Region[]; meta: Meta };
export type BoardPayload = { board: BoardInput; meta: Meta };
