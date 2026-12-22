import type { Metadata } from 'next';

const TITLE = '거품체크 · 전국 10개 진료과 AI 병원 추천 X-ray';
const DESC = '피부과·치과·정형외과 등 전국 10개 진료과에서 6대 AI가 추천한 병원을 출처 분포와 교차 질문으로 객관적으로 정리해요. 출처: GenRank.com';

// 메인(/)이 주말 여행 동선이 되어(2026-12-22), 거품체크는 /check 에서 그대로 연다. openGraph 도 덮어써 여행 문구가 섞이지 않게.
export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  openGraph: { title: TITLE, description: DESC, type: 'website', locale: 'ko_KR' },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESC },
};

export default function CheckLayout({ children }: { children: React.ReactNode }) {
  return children;
}
