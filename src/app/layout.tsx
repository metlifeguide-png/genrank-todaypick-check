import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '거품체크 · 전국 10개 진료과 AI 병원 추천 X-ray',
  description: '피부과·치과·정형외과 등 전국 10개 진료과에서 6대 AI가 추천한 병원을 출처 분포와 교차 질문으로 객관적으로 정리해요. 출처: GenRank.com',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#FFFFFF' };

// 페이지마다 TopBar(화면 전체 폭) + Container(max-w-[820px])를 직접 놓는다.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="min-h-dvh bg-canvas font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
