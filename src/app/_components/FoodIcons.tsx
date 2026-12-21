// 음식 종류 아이콘 두 벌: 탭용 라인 아이콘(currentColor) + 리스트 카드 왼쪽 56px 컬러 일러스트. 모두 장식용(aria-hidden).
export type FoodKind = 'all' | 'korean' | 'chinese' | 'japanese' | 'western' | 'cafe';

const KIND_BY_KEY: Record<string, FoodKind> = {
  'places-dining': 'all',
  'places-dining-korean': 'korean',
  'places-dining-chinese': 'chinese',
  'places-dining-japanese': 'japanese',
  'places-dining-western': 'western',
  'places-cafes': 'cafe',
};
export function kindOf(categoryKey: string): FoodKind {
  return KIND_BY_KEY[categoryKey] || 'all';
}

/** 탭 이름: '식당 전체'·'카페·베이커리'를 탭 폭에 맞게 짧게 */
export const TAB_LABEL: Record<FoodKind, string> = {
  all: '전체', korean: '한식', chinese: '중식', japanese: '일식', western: '양식', cafe: '카페',
};

const LINE: Record<FoodKind, React.ReactNode> = {
  all: <><circle cx="12" cy="12.5" r="5.5" /><path d="M3.5 4v5a1.5 1.5 0 0 0 3 0V4M5 9v11M20.5 4c-1.6 1-2.5 3-2.5 6h2.5v10" /></>,
  korean: <><path d="M3.5 12h17a8.5 8.5 0 0 1-17 0Z" /><path d="M15 3.5l-2.5 6M19.5 4l-4 5.5" /></>,
  chinese: <><path d="M3.5 12h17a8.5 8.5 0 0 1-17 0Z" /><path d="M8 12c0-2 1.5-2 1.5-4S8 6 8 4M12 12c0-2 1.5-2 1.5-4S12 6 12 4M16 12c0-2 1.5-2 1.5-4" /></>,
  japanese: <><rect x="3.5" y="11" width="17" height="7.5" rx="3.5" /><path d="M4.5 11c2-3 5-4.5 7.5-4.5S17.5 8 19.5 11M10 7l1.5 4M14 6.8l1 4.2" /></>,
  western: <><ellipse cx="12" cy="14" rx="9" ry="5.5" /><path d="M6.5 13.5c1.5-3 3.5-4 5.5-4s4 1 5.5 4" /><path d="M10 12.5c.8.5 1.6-.5 2.4 0s1.6-.5 2.4 0" /></>,
  cafe: <><path d="M4.5 9.5h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5Z" /><path d="M16.5 11h1.5a2.5 2.5 0 0 1 0 5h-1.8M8.5 3.5c-.8 1 .8 1.8 0 3M12.5 3.5c-.8 1 .8 1.8 0 3" /></>,
};

export function FoodLine({ kind, className = 'h-[18px] w-[18px]' }: { kind: FoodKind; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {LINE[kind]}
    </svg>
  );
}

const ART: Record<FoodKind, { bg: string; svg: React.ReactNode }> = {
  all: {
    bg: '#EEF1F6',
    svg: <>
      <circle cx="20" cy="21" r="11" fill="#fff" stroke="#C9D1DC" strokeWidth="1.5" />
      <circle cx="20" cy="21" r="6.5" fill="#F4F6F9" stroke="#DDE3EA" />
      <path d="M5 8v6a2 2 0 0 0 4 0V8M7 14v18" stroke="#8B95A1" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      <path d="M35 8c-2 1.4-3 4-3 8h3v16" stroke="#8B95A1" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>,
  },
  korean: {
    bg: '#FFF1E6',
    svg: <>
      <path d="M27 5l-4 11M33 6.5l-6.5 9.5" stroke="#9A6A45" strokeWidth="2" strokeLinecap="round" />
      <path d="M10 19c1-5 5.5-7.5 10-7.5S29 14 30 19Z" fill="#fff" stroke="#EFE4D8" />
      <path d="M5 19h30a15 15 0 0 1-30 0Z" fill="#E8743B" />
      <path d="M9 24h22" stroke="#F6A06E" strokeWidth="1.6" strokeLinecap="round" />
    </>,
  },
  chinese: {
    bg: '#FFF4D6',
    svg: <>
      <path d="M12 19c0-3 2-3 2-6s-2-3-2-6M18 19c0-3 2-3 2-6s-2-3-2-6M24 19c0-3 2-3 2-6s-2-3-2-6" stroke="#F2B53A" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <path d="M5 19h30a15 15 0 0 1-30 0Z" fill="#E5484D" />
      <path d="M13 26.5h14" stroke="#FFD5D6" strokeWidth="1.8" strokeLinecap="round" />
    </>,
  },
  japanese: {
    bg: '#E8F4FF',
    svg: <>
      <rect x="6" y="18" width="28" height="13" rx="6.5" fill="#fff" stroke="#D6E4F0" />
      <path d="M7 19.5c3.5-6 9-8.5 13-8.5s9.5 2.5 13 8.5Z" fill="#FF8A65" />
      <path d="M14 13.5l2.5 5.5M20 11.5l1.5 7.5M26 12.5l.5 6.5" stroke="#FFD3C2" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="17" y="18" width="6" height="13" fill="#2F3A45" />
    </>,
  },
  western: {
    bg: '#FFF7DB',
    svg: <>
      <ellipse cx="20" cy="24" rx="16" ry="9" fill="#fff" stroke="#EDE3C4" />
      <path d="M8.5 23.5c2.5-6 7-8.5 11.5-8.5s9 2.5 11.5 8.5c-3 2.5-7 3.5-11.5 3.5s-8.5-1-11.5-3.5Z" fill="#FFC93C" />
      <path d="M13 19.5c2 1.2 3.5-1 5.5 0s3.5-1 5.5 0 3-.8 4 0" stroke="#E5484D" strokeWidth="2" strokeLinecap="round" fill="none" />
    </>,
  },
  cafe: {
    bg: '#F3ECE6',
    svg: <>
      <path d="M15 4.5c-1.4 1.6 1.4 3 0 5M21 4.5c-1.4 1.6 1.4 3 0 5" stroke="#B9AEA5" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      <path d="M8 13h22v8a9 9 0 0 1-9 9h-4a9 9 0 0 1-9-9Z" fill="#8B5E3C" />
      <ellipse cx="19" cy="13" rx="11" ry="2.2" fill="#C89B72" />
      <path d="M30 16h1.5a4 4 0 0 1 0 8H29" stroke="#8B5E3C" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M7 34h24" stroke="#C9BBAE" strokeWidth="2" strokeLinecap="round" />
    </>,
  },
};

/** 카드 왼쪽 56×56 둥근 사각: 종류별 파스텔 바탕 + 컬러 일러스트 */
export function FoodArt({ kind }: { kind: FoodKind }) {
  const a = ART[kind];
  return (
    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl" style={{ background: a.bg }} aria-hidden="true">
      <svg viewBox="0 0 40 40" className="h-10 w-10">{a.svg}</svg>
    </span>
  );
}
