import type { Metadata } from 'next';

// 메인(/)이 거품체크가 되어, 오늘픽 제목·설명은 /lunch 에서만 쓴다(옛 루트 layout 문구 그대로).
export const metadata: Metadata = {
  title: '오늘픽 · 오늘 점심, AI 6곳에 물어봤어요',
  description: '6대 AI가 함께 추천한 동네 식당을 근거와 함께 보고, 팀원 투표로 바로 정해요. 출처: GenRank.com',
};

export default function LunchLayout({ children }: { children: React.ReactNode }) {
  return children;
}
