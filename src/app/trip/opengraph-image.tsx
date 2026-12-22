// /trip 공유 미리보기 카드(1200×630). 카톡·SNS에 링크를 붙이면 빈 링크 대신 이 카드가 뜬다.
// 글자·숫자는 지어내지 않는다(고정 소개 문구만). 한글·이모지 글꼴은 next/og 가 렌더링 때 불러온다.
import { ImageResponse } from 'next/og';

export const alt = '주말 1박 2일 AI 여행 자동 동선표 · 6대 AI 합의 + 무왕복 최단 동선';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const STEPS = ['🍜 점심', '🏖️ 관광지', '☕ 카페', '🍻 저녁', '🏨 숙소', '🥞 아점'];

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '64px 72px', background: 'linear-gradient(135deg, #F4F7FF 0%, #FFFFFF 55%, #FFF8E1 100%)', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ display: 'flex', padding: '8px 18px', borderRadius: 999, background: '#2563EB', color: '#FFFFFF', fontSize: 28, fontWeight: 700 }}>GenRank × 카카오맵</div>
          <div style={{ display: 'flex', fontSize: 28, color: '#4E5968' }}>주말 여행 자동 동선</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', fontSize: 66, fontWeight: 800, color: '#191F28', letterSpacing: -2, lineHeight: 1.2 }}>주말 1박 2일 AI 여행 자동 동선표</div>
          <div style={{ display: 'flex', fontSize: 40, fontWeight: 700, color: '#2563EB' }}>6대 AI 합의 + 무왕복 최단 동선</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {STEPS.map((s, i) => (
            <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ display: 'flex', padding: '12px 20px', borderRadius: 18, background: '#FFFFFF', border: '2px solid #E5E8EB', fontSize: 28, color: '#191F28', fontWeight: 600 }}>{s}</div>
              {i < STEPS.length - 1 && <div style={{ display: 'flex', fontSize: 28, color: '#8B95A1' }}>→</div>}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
