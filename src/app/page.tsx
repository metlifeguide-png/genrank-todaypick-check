// 메인(/) = 주말 1박 2일 AI 여행 자동 동선표(2026-12-22 승격). 화면 본체는 trip/_components/TripApp.tsx 한 곳.
// 옛 주소 /trip(공유 링크 /trip?c=...)도 같은 컴포넌트를 그대로 렌더한다. 거품체크는 /check, 오늘픽은 /lunch.
import { TripApp } from './trip/_components/TripApp';

export default function HomePage() {
  return <TripApp />;
}
