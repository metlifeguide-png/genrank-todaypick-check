// 옛 주소(/trip): 메인(/)과 같은 여행 동선 화면을 그대로 렌더한다(리다이렉트 없음).
// 예전에 보낸 공유 링크 /trip?c=... 의 쿼리를 TripApp 이 그대로 읽어 같은 코스를 복원한다.
import { TripApp } from './_components/TripApp';

export default function TripPage() {
  return <TripApp />;
}
