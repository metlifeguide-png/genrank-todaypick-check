'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FOOD_CATEGORIES, applyVote, decodeRoom, encodeRoom, winnerOf } from '@/lib/scoring';
import type { VoteRoom } from '@/lib/scoring';
import { saveMeal, todayKst } from '../_lib/meals';
import { copyText } from '../_lib/clipboard';
import { TopBar, Container } from '../_components/TopBar';
import { Check, ChevronLeft } from '../_components/Icons';

const COPIED_MS = 2500;

function VoteBoard() {
  const params = useSearchParams();
  const [room, setRoom] = useState<VoteRoom | null>(() => decodeRoom(params.get('d')));
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // 표가 바뀔 때마다 주소에 반영 → 그 주소를 다음 사람에게 넘기면 이어서 투표
  useEffect(() => {
    if (room) window.history.replaceState(null, '', `/vote?d=${encodeRoom(room)}`);
  }, [room]);

  if (!room) {
    return (
      <Container className="py-24 text-center">
        <p className="text-[16px] text-body">투표 링크가 깨졌거나 비어 있어요.</p>
        <Link href="/lunch" className="mt-5 inline-flex h-12 items-center rounded-xl bg-rausch-dark px-6 text-[15px] font-bold text-white hover:bg-rausch-deep">처음으로</Link>
      </Container>
    );
  }

  const total = room.t.reduce((a, b) => a + b, 0);
  const win = winnerOf(room);
  const menu = FOOD_CATEGORIES.find((c) => c.key === room.c)?.label || '식당';

  function vote(i: number) {
    const r = applyVote(room!, i, name);
    if (!r.ok) return setMsg({ tone: 'warn', text: r.reason || '투표가 안 됐어요' });
    setRoom(r.room);
    setMsg({ tone: 'ok', text: `${name.trim()} 님 투표 완료!` });
    setName('');
  }

  function confirm() {
    if (!win) return;
    const o = room!.o[win.index];
    saveMeal({ date: todayKst(), category: room!.c, entityId: o.i, name: o.n, region: room!.r });
    setDone(true);
  }

  async function copy() {
    const ok = await copyText(window.location.href);
    clearTimeout(timer.current);
    if (ok) {
      setCopied(true);
      setMsg({ tone: 'ok', text: '링크를 복사했어요. 단톡방에 붙여 넣으세요.' });
      timer.current = setTimeout(() => setCopied(false), COPIED_MS);
    } else {
      setMsg({ tone: 'warn', text: '복사가 막혔어요. 주소창의 링크를 길게 눌러 복사해 주세요.' });
    }
  }

  return (
    <Container className="pb-20 pt-6 sm:pt-10">
      <div className="mx-auto max-w-[640px]">
        <Link href="/lunch" className="-ml-2 inline-flex h-10 items-center gap-1 rounded-full px-2 text-[14px] font-semibold text-body hover:bg-white">
          <ChevronLeft />다시 고르기
        </Link>
        <h1 className="mt-3 text-[24px] font-bold leading-tight tracking-[-0.02em] text-ink">오늘 {menu}, 어디로 갈까요?</h1>
        <p className="mt-1.5 text-[14px] tabular-nums text-body">{room.d} · {total}명 투표 · 이름을 쓰고 한 곳을 눌러요</p>

        <div className="mt-6 rounded-2xl border border-hairline bg-white p-4 shadow-card">
          <label htmlFor="voter" className="block text-[13px] font-bold text-ink">내 이름</label>
          <input id="voter" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="예: 민지"
            className="mt-2 h-12 w-full rounded-xl bg-soft px-4 text-[16px] text-ink placeholder:text-muted focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-ink" autoComplete="nickname" />
        </div>

        <ul className="mt-3 space-y-2.5">
          {room.o.map((o, i) => {
            const pct = total ? Math.round((room.t[i] / total) * 100) : 0;
            const lead = !!win && win.index === i;
            return (
              <li key={o.i}>
                <button type="button" onClick={() => vote(i)} disabled={done}
                  className={`w-full rounded-2xl border bg-white p-4 text-left shadow-card transition-shadow hover:shadow-lift disabled:cursor-default disabled:hover:shadow-card ${lead ? 'border-rausch/50' : 'border-hairline'}`}>
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[16px] font-bold text-ink">{o.n}</span>
                        {lead && <span className="shrink-0 rounded-md bg-rausch-tint px-1.5 py-0.5 text-[11.5px] font-bold text-rausch-dark">1위</span>}
                      </span>
                      <span className="mt-0.5 block text-[12.5px] text-body">AI {o.a}곳 추천</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[18px] font-bold tabular-nums leading-none text-ink">{room.t[i]}표</span>
                      <span className="mt-1 block text-[12px] tabular-nums text-muted">{pct}%</span>
                    </span>
                  </span>
                  <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-soft" aria-hidden="true">
                    <span className={`block h-full rounded-full transition-[width] duration-500 ${lead ? 'bg-rausch' : 'bg-[#B0B8C1]'}`} style={{ width: `${pct}%` }} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <p className={`mt-4 min-h-5 text-[14px] ${msg?.tone === 'warn' ? 'text-warn' : 'text-ok'}`} role="status" aria-live="polite">{msg?.text}</p>
        {room.p.length > 0 && <p className="mt-1 text-[13px] text-body">투표한 사람: {room.p.join(', ')}</p>}

        <div className="mt-6 space-y-2.5">
          {done ? (
            <p className="rounded-2xl bg-mint-bg px-5 py-5 text-center text-[16px] font-bold text-mint-text">
              오늘은 {room.o[win!.index].n}! 내일은 여기를 빼고 추천해 드려요.
            </p>
          ) : (
            <button type="button" onClick={confirm} disabled={!win}
              className="h-14 w-full rounded-xl bg-rausch-dark text-[17px] font-bold text-white transition-colors hover:bg-rausch-deep disabled:cursor-not-allowed disabled:bg-[#E5E8EB] disabled:text-body">
              {win ? `${room.o[win.index].n}, 오늘 여기로 확정` : '첫 표를 기다리는 중'}
            </button>
          )}
          {win?.tied && !done && <p className="text-center text-[13px] text-muted">동점이라 AI 추천이 더 많은 곳을 먼저 올렸어요.</p>}
          <button type="button" onClick={copy}
            className={`flex h-12 w-full items-center justify-center gap-1.5 rounded-xl border text-[15px] font-semibold transition-colors ${copied ? 'border-ok bg-ok text-white' : 'border-hairline bg-white text-ink shadow-card hover:bg-soft-2'}`}>
            {copied ? <><Check />복사했어요!</> : '결과 링크 복사'}
          </button>
        </div>

        <p className="mt-10 border-t border-hairline pt-5 text-center text-[12px] leading-relaxed text-muted">출처: GenRank.com{room.w && ` · ${room.w} 주 측정`} · 표는 이 링크 안에만 담겨요(서버 저장 없음)</p>
      </div>
    </Container>
  );
}

export default function VotePage() {
  return (
    <>
      <TopBar />
      <Suspense fallback={<p className="py-24 text-center text-muted">불러오는 중…</p>}>
        <VoteBoard />
      </Suspense>
    </>
  );
}
