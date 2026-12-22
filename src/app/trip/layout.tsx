import type { Metadata } from 'next';

const TITLE = '주말 여행 동선 · 6대 AI 추천으로 짠 1박 2일 코스';
const DESC = '맛집·카페 AI 추천과 카카오맵 숙소·명소를 이동이 가장 짧은 순서로 이은 여행 코스. 출처: GenRank.com · 위치: Kakao Local API';

// 미리보기 그림은 같은 폴더의 opengraph-image.tsx 가 자동으로 붙는다.
export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  openGraph: { title: '주말 1박 2일 AI 여행 자동 동선표', description: '6대 AI 합의 + 무왕복 최단 동선', type: 'website' },
  twitter: { card: 'summary_large_image', title: '주말 1박 2일 AI 여행 자동 동선표', description: '6대 AI 합의 + 무왕복 최단 동선' },
};

export default function TripLayout({ children }: { children: React.ReactNode }) {
  return children;
}
