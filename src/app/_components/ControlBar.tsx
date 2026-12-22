'use client';
// 상단 조작부: 지역 셀렉트 Pill · 내 위치 버튼 · 카테고리 탭(라인 아이콘) · AI 의사결정 퀵 필터 + '어제 먹은 곳 제외' 스위치 · 하단 투표 바.
import type { AiFilter } from '@/lib/insights';
import type { Region } from '@/lib/types';
import { Chevron, Locate } from './Icons';
import { FoodLine, TAB_LABEL, kindOf } from './FoodIcons';

export function RegionPill({ regions, region, onRegion }: { regions: Region[]; region: string; onRegion: (slug: string) => void }) {
  const currentLabel = regions.find((r) => r.slug === region)?.name ?? regions[0]?.name ?? '불러오는 중…';
  return (
    // 보이는 건 글자 + 꺾쇠(flex 정중앙)뿐이고, 투명한 네이티브 select 를 그 위에 덮는다 —
    // Windows·Edge 기본 ▼와 꺾쇠가 겹치거나 글자가 위로 뜨지 않으면서, 모바일·데스크톱 기본 드롭다운·키보드 조작은 그대로.
    <div className="relative flex h-9 min-w-0 max-w-[180px] items-center gap-1 rounded-full bg-soft pl-4 pr-3 transition-colors focus-within:ring-2 focus-within:ring-ink hover:bg-[#E8EBEF]">
      <span className="min-w-0 truncate text-[14px] font-semibold text-ink" aria-hidden="true">{currentLabel}</span>
      <Chevron className="pointer-events-none h-4 w-4 shrink-0 text-body" />
      <select value={region} onChange={(e) => onRegion(e.target.value)} aria-label="지역 선택"
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
        {regions.length === 0 && <option value="">불러오는 중…</option>}
        {regions.map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}
      </select>
    </div>
  );
}

export function LocateButton({ onLocate }: { onLocate: () => void }) {
  return (
    <button type="button" onClick={onLocate} aria-label="내 위치로 가까운 상권 찾기" title="내 위치"
      className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-body transition-colors hover:bg-soft hover:text-ink">
      <Locate className="h-[18px] w-[18px]" />
    </button>
  );
}

export function CategoryTabs({ tabs, category, onCategory }: {
  tabs: { keys: string[]; demoted: string[] }; category: string; onCategory: (key: string) => void;
}) {
  return (
    <div className="mx-auto w-full max-w-[820px]">
      <div role="tablist" aria-label="메뉴" className="no-scrollbar flex gap-5 overflow-x-auto px-4">
        {tabs.keys.map((k) => {
          const on = category === k;
          const kind = kindOf(k);
          return (
            <button key={k} role="tab" aria-selected={on} type="button" onClick={() => onCategory(k)}
              className={`relative flex h-12 shrink-0 items-center gap-1.5 text-[15px] transition-colors ${on ? 'font-bold text-ink' : 'font-medium text-muted hover:text-ink'}`}>
              <FoodLine kind={kind} />
              {TAB_LABEL[kind]}
              {tabs.demoted.includes(k) && <span className="rounded-full bg-soft px-1.5 py-0.5 text-[11px] font-medium text-body">어제 먹음</span>}
              <span className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full ${on ? 'bg-ink' : 'bg-transparent'}`} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

const FILTERS: { id: AiFilter; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'consensus', label: '여러 AI 합의' },
  { id: 'split', label: '의견 갈림' },
  { id: 'rising', label: '이번 주 급상승' },
  { id: 'noBlog', label: '블로그 편중 제외' },
];

/** 트랙 44×24, 노브 20×20, 여백 2px → 켜면 20px 이동(2+20+20=42 ≤ 44). 노브가 트랙 밖으로 안 나간다. */
function Switch({ on }: { on: boolean }) {
  return (
    <span className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? 'bg-rausch-dark' : 'bg-[#D1D6DB]'}`} aria-hidden="true">
      <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.2)] transition-transform duration-200 ${on ? 'translate-x-5' : 'translate-x-0'}`} />
    </span>
  );
}

export function QuickFilters({ filter, onFilter, skipYesterday, onSkip, hiddenCount }: {
  filter: AiFilter; onFilter: (f: AiFilter) => void; skipYesterday: boolean; onSkip: (v: boolean) => void; hiddenCount: number;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div role="group" aria-label="AI 의견으로 거르기" className="no-scrollbar -mx-4 flex min-w-0 gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {FILTERS.map((f) => {
          const on = filter === f.id;
          return (
            <button key={f.id} type="button" aria-pressed={on} onClick={() => onFilter(f.id)}
              className={`h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition-colors ${on ? 'bg-ink text-white' : 'border border-line bg-white text-body hover:border-[#C9CED4]'}`}>
              {f.label}
            </button>
          );
        })}
      </div>
      <button type="button" role="switch" aria-checked={skipYesterday} onClick={() => onSkip(!skipYesterday)}
        className="flex h-9 shrink-0 items-center gap-2 self-end rounded-full text-[13px] font-medium text-body sm:self-auto">
        어제 먹은 곳 제외
        {hiddenCount > 0 && <span className="text-muted">({hiddenCount}곳)</span>}
        <Switch on={skipYesterday} />
      </button>
    </div>
  );
}

/** 후보를 1곳 이상 담으면 화면 아래에 붙는 흰 바(토스형 하단 CTA). */
export function PickDock({ names, onVote, onClear }: { names: string[]; onVote: () => void; onClear: () => void }) {
  if (names.length === 0) return null;
  const ready = names.length >= 2;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-white shadow-dock" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      role="region" aria-label="담은 투표 후보">
      <div className="mx-auto flex w-full max-w-[820px] items-center gap-2 px-4 py-3">
        <p className="min-w-0 flex-1 truncate text-[14px] text-body" aria-live="polite">
          <b className="font-bold tabular-nums text-ink">{names.length}곳 담김</b>
          <span className="text-muted"> · {names.join(', ')}</span>
        </p>
        <button type="button" onClick={onClear} className="h-12 shrink-0 rounded-xl px-3 text-[14px] font-semibold text-body hover:bg-soft">
          비우기
        </button>
        <button type="button" onClick={onVote} disabled={!ready}
          className="h-12 shrink-0 rounded-xl bg-rausch-dark px-5 text-[15px] font-bold text-white transition-colors hover:bg-rausch-deep disabled:cursor-not-allowed disabled:bg-soft disabled:text-body">
          {ready ? '투표 만들기' : '1곳 더 담기'}
        </button>
      </div>
    </div>
  );
}
