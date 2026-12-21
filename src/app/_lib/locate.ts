// '내 위치' 공통: GPS → 측정된 지역 중 가장 가까운 곳. 오늘픽(/)·거품체크(/check)가 같이 쓴다.
import { nearest } from '@/lib/scoring';
import { coordsFor } from '@/lib/region-coords';
import type { Region } from '@/lib/types';

export type LocateResult = { ok: true; region: Region; km: number; message: string } | { ok: false; message: string };

export function locateNearest(regions: Region[], done: (r: LocateResult) => void): void {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return done({ ok: false, message: '이 브라우저는 위치를 쓸 수 없어요.' });
  if (!regions.length) return done({ ok: false, message: '지역 목록을 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.' });
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const list = regions.flatMap((r) => {
        const c = coordsFor([r.name, ...r.aliases]);
        return c ? [{ ...c, r }] : [];
      });
      const best = nearest({ lat: pos.coords.latitude, lng: pos.coords.longitude }, list);
      if (!best) return done({ ok: false, message: '가까운 지역을 못 찾았어요. 위 지역 목록에서 골라 주세요.' });
      done({ ok: true, region: best.item.r, km: best.km, message: `내 위치에서 가까운 ${best.item.r.name}(약 ${best.km.toFixed(1)}km)로 바꿨어요.` });
    },
    () => done({ ok: false, message: '위치 권한이 없어요. 위 지역 목록에서 골라 주세요.' }),
    { timeout: 8000, maximumAge: 60000 },
  );
}
