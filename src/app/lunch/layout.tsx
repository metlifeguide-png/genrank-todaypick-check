import type { Metadata } from 'next';

// 오늘픽 제목·설명은 /lunch 에서만 쓴다(옛 루트 layout 문구 그대로). openGraph 도 덮어써 메인(여행 동선) 문구가 섞이지 않게.
const TITLE = '오늘픽 · 오늘 점심, AI 6곳에 물어봤어요';
const DESC = '6대 AI가 함께 추천한 동네 식당을 근거와 함께 보고, 팀원 투표로 바로 정해요. 출처: GenRank.com';
export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  openGraph: { title: TITLE, description: DESC, type: 'website', locale: 'ko_KR' },
};

export default function LunchLayout({ children }: { children: React.ReactNode }) {
  return children;
}
