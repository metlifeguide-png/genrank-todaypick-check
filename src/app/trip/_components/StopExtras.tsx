// 스톱 카드 실용 정보: 대표 메뉴 칩 · 브레이크타임/휴무 칩(AI 원문에 나온 것만) · 1인 예상 가격대(업종 참고치) + 카카오맵 메뉴·가격 링크.
// 가격은 실시간 메뉴판이 아니라 참고 범위라 늘 '(참고)'를 붙이고, 실제 가격은 카카오맵 장소 화면으로 보낸다.
// 숙소 카드는 대신 '이번 주말 최저가 비교'(네이버 호텔 · 구글 호텔 링크, lib/trip-info.ts stayCompareLinks).
import { isNightOnly, menuGroupOf } from '@/lib/trip-planner';
import type { TripPlace } from '@/lib/trip-planner';
import { menuChips, noticeChips, priceOf, stayCompareLinks, wonText } from '@/lib/trip-info';
import { TAG } from './tripStyles';

const LINK_BTN = 'inline-flex h-8 items-center rounded-lg border border-[#E5E8EB] bg-white px-3 text-[13px] font-medium text-[#333D4B] transition-colors hover:bg-[#F7F8FA]';

/** 숙소 카드: 이번 주말(토~일 1박) 최저가 비교 원클릭 링크. 요금은 지어내지 않고 비교 화면으로 보낸다. */
function StayCompare({ p, regionName }: { p: TripPlace; regionName: string }) {
  const c = stayCompareLinks(regionName, p.name);
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <div className="rounded-xl bg-[#F8F9FB] px-3.5 py-2.5">
      <p className="text-[13px] font-semibold text-[#191F28]">이번 주말(<span className="tabular-nums">{c.label}</span>) 최저가 비교</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <a href={c.naver} target="_blank" rel="noopener noreferrer" onClick={stop} className={LINK_BTN}>네이버 호텔<span className="sr-only"> 최저가 비교 (새 창)</span></a>
        <a href={c.google} target="_blank" rel="noopener noreferrer" onClick={stop} className={LINK_BTN}>구글 호텔<span className="sr-only"> 요금 비교 (새 창)</span></a>
      </div>
      <p className="mt-2 text-[12px] leading-relaxed text-[#6B7684]">최저가 보고 예약한 숙소는 위 &lsquo;내 숙소 입력&rsquo;에 넣으면 동선이 바로 다시 짜여요.</p>
    </div>
  );
}

export function StopExtras({ p, otherNames, regionName = '' }: { p: TripPlace; otherNames: string[]; regionName?: string }) {
  if (p.kind === 'stay') return <StayCompare p={p} regionName={regionName} />;
  const menus = menuChips(p, otherNames);
  const notes = noticeChips(p, otherNames);
  const price = priceOf(p.kind, menuGroupOf(p), isNightOnly(p));
  if (!menus.length && !notes.length && !price) return null;
  return (
    <div className="space-y-1.5">
      {menus.length > 0 && (
        <p className="flex flex-wrap items-center gap-1">
          <span className="mr-0.5 text-[12.5px] font-medium text-[#6B7684]">대표 메뉴</span>
          {menus.map((m) => <span key={m} className={TAG}>{m}</span>)}
        </p>
      )}
      {(notes.length > 0 || price) && (
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] text-[#4E5968]">
          {notes.map((n) => <span key={n} className={TAG}>{n}</span>)}
          {price && (
            <span>
              1인 약 <b className="font-semibold tabular-nums text-[#191F28]">{wonText(price)}대</b>
              <span className="text-[#6B7684]">(업종 평균 참고)</span>
              {p.placeUrl && (
                <>
                  {' · '}
                  <a href={p.placeUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
                    className="font-medium text-[#333D4B] underline underline-offset-2 hover:text-[#191F28]">
                    카카오맵 메뉴·가격 보기<span className="sr-only"> (새 창)</span>
                  </a>
                </>
              )}
            </span>
          )}
        </p>
      )}
    </div>
  );
}
