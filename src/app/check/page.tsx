// 옛 주소(/check): 2026-12-21부터 거품체크가 메인(/)이 되어 그대로 넘긴다. 화면 코드는 src/app/page.tsx 한 곳.
import { redirect } from 'next/navigation';

export default function CheckRedirect() {
  redirect('/');
}
