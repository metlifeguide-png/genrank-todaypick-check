// 여행 동선 화면 공통 스타일(한 곳). 세그먼트·태그·카드 액션 버튼은 모두 여기 값만 써서 크기·색이 화면 전체에서 같게 유지된다.

/** 세그먼트 컨트롤 바깥 상자(일정·이동 수단·코스 방식·숙소 스타일·숙소 예산·AI 성향 공통). 안쪽 배치(grid-cols-N)는 쓰는 곳에서 붙인다. */
export const SEG_BOX = 'gap-1 rounded-xl bg-[#F2F4F6] p-1';
/** 1줄 탭 */
export const SEG_BTN = 'inline-flex h-10 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13.5px] transition-colors';
/** 2줄(이름 + 설명) 탭 */
export const SEG_BTN2 = 'min-h-[54px] min-w-0 rounded-lg px-1.5 py-1.5 text-center transition-colors';
export const SEG_ON = 'bg-white font-bold text-[#191F28] shadow-[0_1px_2px_rgba(0,0,0,0.06)]';
export const SEG_OFF = 'font-semibold text-[#4E5968] hover:text-[#191F28]';

/** 뉴트럴 태그(대표 메뉴·브레이크타임·숙소 근처·웨이팅 예보) */
export const TAG = 'rounded-md bg-[#F4F5F7] px-1.5 py-0.5 text-[12px] font-medium text-[#333D4B]';

const ACT = 'inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg border border-[#E5E8EB] bg-white px-3 text-[13px] font-medium text-[#333D4B] transition-colors';
/** 카드 하단 액션(카카오맵·네이버지도·바꾸기) */
export const ACT_BTN = `${ACT} hover:bg-[#F7F8FA]`;
/** 빼기: 평소엔 같은 중립 톤, 마우스를 올렸을 때만 옅은 빨강 */
export const ACT_DANGER = `${ACT} hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#DC2626]`;
