'use client';
// 실제 도로·바다가 보이는 인터랙티브 지도(Leaflet 1.9.4 + OpenStreetMap 타일). npm 설치 없이 unpkg CDN 을 화면에서 동적으로 불러온다.
// 1일차 파랑·2일차 초록 원형 번호 핀 + 날짜 색 점선 경로. 핀을 누르면 팝업(장소명·시간대) + 그 타임라인 카드로 스크롤(onSelect).
// 150m 안에 겹친 핀은 몇 픽셀 비켜 그리고(pinOffsets), 고른 핀·마우스 올린 핀은 맨 위로 올린다.
// CDN 로드 전·실패(오프라인)·타일이 하나도 안 뜨면 기존 SVG 지도(TripMapSvg)로 자동 대체한다.
import { useEffect, useRef, useState } from 'react';
import { hasCoord, haversineKm } from '@/lib/trip-planner';
import type { TripPlan } from '@/lib/trip-planner';
import { DAY_COLOR, TripMapSvg } from './TripMapSvg';

const CSS = { href: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=' };
const JS = { src: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=' };
const LOAD_TIMEOUT_MS = 8000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type L = any;
let loading: Promise<L> | null = null;

/** Leaflet CSS·JS 를 한 번만 불러온다(실패하면 다음에 다시 시도). */
function loadLeaflet(): Promise<L> {
  const w = window as unknown as { L?: L };
  if (w.L) return Promise.resolve(w.L);
  if (loading) return loading;
  loading = new Promise<L>((resolve, reject) => {
    if (!document.querySelector(`link[href="${CSS.href}"]`)) {
      const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: CSS.href, integrity: CSS.integrity, crossOrigin: '' });
      document.head.appendChild(link);
    }
    const script = Object.assign(document.createElement('script'), { src: JS.src, integrity: JS.integrity, crossOrigin: '', async: true });
    const timer = window.setTimeout(() => reject(new Error('timeout')), LOAD_TIMEOUT_MS);
    script.onload = () => { window.clearTimeout(timer); if (w.L) resolve(w.L); else reject(new Error('no L')); };
    script.onerror = () => { window.clearTimeout(timer); script.remove(); reject(new Error('load failed')); };
    document.head.appendChild(script);
  }).catch((e) => { loading = null; throw e; });
  return loading;
}

const NEAR_PIN_KM = 0.15; // 이 안에 앞 핀이 있으면 겹치지 않게 조금 비켜 그린다
const NUDGE: [number, number][] = [[0, 0], [15, -11], [-15, -11], [0, 15]]; // 화면 픽셀(줌과 무관)
/** 핀 비켜 그리기: 앞 핀 중 150m 안에 있는 개수만큼 차례로 오른쪽 위·왼쪽 위·아래로 옮긴다(위치 자체는 그대로). */
function pinOffsets(plan: TripPlan): [number, number][] {
  const ps = plan.stops.map((s) => s.place);
  return ps.map((p, i) => {
    if (!hasCoord(p)) return NUDGE[0];
    const at = { lat: p.lat as number, lng: p.lng as number };
    const dup = ps.slice(0, i).filter((q) => hasCoord(q) && haversineKm(at, q) <= NEAR_PIN_KM).length;
    return NUDGE[dup % NUDGE.length];
  });
}

function pinIcon(Lf: L, n: number, color: string, on: boolean, [dx, dy]: [number, number] = NUDGE[0]) {
  const size = on ? 30 : 26;
  return Lf.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2 - dx, size / 2 - dy],
    popupAnchor: [dx, dy - size / 2],
    html: `<span style="display:grid;place-items:center;width:${size}px;height:${size}px;border-radius:9999px;background:${color};color:#fff;font:700 ${on ? 14 : 12.5}px/1 system-ui,sans-serif;border:2.5px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)${on ? `,0 0 0 6px ${color}33` : ''}">${n}</span>`,
  });
}

/** 팝업 내용: 외부 자료(장소명)는 textContent 로만 넣는다. */
function popupNode(name: string, when: string) {
  const box = document.createElement('div');
  const b = document.createElement('b');
  b.textContent = name;
  b.style.cssText = 'display:block;font-size:13.5px;color:#191F28';
  const s = document.createElement('span');
  s.textContent = when;
  s.style.cssText = 'font-size:12px;color:#4E5968';
  box.append(b, s);
  return box;
}

export function TripRealMap({ plan, selected, onSelect }: { plan: TripPlan; selected: number | null; onSelect: (i: number) => void }) {
  const el = useRef<HTMLDivElement | null>(null);
  const map = useRef<L>(null);
  const layer = useRef<L>(null);
  const markers = useRef<(L | null)[]>([]);
  const lib = useRef<L>(null);
  const select = useRef(onSelect);
  select.current = onSelect;
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [ver, setVer] = useState(0);
  const geoCount = plan.stops.filter((s) => hasCoord(s.place)).length;

  // 1) 지도 한 번 만들기
  useEffect(() => {
    if (!geoCount) return;
    let alive = true;
    loadLeaflet().then((Lf) => {
      if (!alive || !el.current) return;
      if (map.current && map.current.getContainer() === el.current) return;
      map.current?.remove(); // 좌표가 잠깐 없어져 SVG 로 바뀌었다 돌아온 경우: 새 칸에 다시 만든다
      lib.current = Lf;
      const m = Lf.map(el.current, { scrollWheelZoom: false, zoomControl: true, attributionControl: true });
      let ok = 0, bad = 0;
      Lf.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, subdomains: 'abc', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
      })
        .on('tileload', () => { ok++; })
        .on('tileerror', () => { bad++; if (bad >= 4 && ok === 0 && alive) setState('failed'); }) // 오프라인: 타일이 하나도 안 뜸
        .addTo(m);
      map.current = m;
      layer.current = Lf.layerGroup().addTo(m);
      setState('ready');
      setVer((v) => v + 1); // 새 지도 → 핀·경로를 다시 그린다
    }).catch(() => { if (alive) setState('failed'); });
    return () => { alive = false; };
  }, [geoCount]);

  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);

  // 2) 코스가 바뀌면 핀·경로 다시 그리기
  useEffect(() => {
    const Lf = lib.current, m = map.current, g = layer.current;
    if (state !== 'ready' || !Lf || !m || !g) return;
    m.invalidateSize(); // 불러오는 동안 숨겨 둔 칸이 막 보이게 됐으므로 크기부터 다시 잰다
    g.clearLayers();
    const pts: [number, number][] = [];
    const nudge = pinOffsets(plan);
    markers.current = plan.stops.map((s, i) => {
      if (!hasCoord(s.place)) return null;
      const ll: [number, number] = [s.place.lat as number, s.place.lng as number];
      pts.push(ll);
      const prev = plan.stops[i - 1]?.place;
      if (prev && hasCoord(prev)) {
        Lf.polyline([[prev.lat, prev.lng], ll], { color: DAY_COLOR[s.day], weight: 3.5, opacity: 0.85, dashArray: '7 7', lineCap: 'round' }).addTo(g);
      }
      const mk = Lf.marker(ll, { icon: pinIcon(Lf, i + 1, DAY_COLOR[s.day], false, nudge[i]), title: `${i + 1}번 ${s.place.name}`, keyboard: true, riseOnHover: true })
        .bindPopup(popupNode(`${i + 1}. ${s.place.name}`, `${s.day}일차 ${s.time} ${s.label}`), { closeButton: false, offset: [0, -2] })
        .on('click', () => select.current(i))
        .addTo(g);
      return mk;
    });
    if (pts.length === 1) m.setView(pts[0], 14);
    else if (pts.length) m.fitBounds(pts, { padding: [28, 28], maxZoom: 15 });
  }, [state, plan, ver]);

  // 3) 선택한 스톱 강조(타임라인 카드를 눌러도 같이)
  useEffect(() => {
    const Lf = lib.current;
    if (state !== 'ready' || !Lf) return;
    const nudge = pinOffsets(plan);
    markers.current.forEach((mk, i) => {
      if (!mk) return;
      const on = selected === i;
      mk.setIcon(pinIcon(Lf, i + 1, DAY_COLOR[plan.stops[i].day], on, nudge[i]));
      mk.setZIndexOffset(on ? 1000 : 0);
      if (on && !mk.isPopupOpen()) mk.openPopup();
    });
  }, [state, selected, plan, ver]);

  if (!geoCount || state === 'failed') return <TripMapSvg plan={plan} selected={selected} onSelect={onSelect} />;
  return (
    <figure className="mt-3">
      {state === 'loading' && <TripMapSvg plan={plan} selected={selected} onSelect={onSelect} />}
      <div className={`isolate h-[280px] w-full overflow-hidden rounded-xl bg-[#EEF2F7] ${state === 'loading' ? 'hidden' : ''}`}>
        <div ref={el} role="region" aria-label="실제 지도 위 동선: 번호 핀을 누르면 그 장소 카드로 이동해요"
          className="h-full w-full" />
      </div>
      {state === 'ready' && (
        <figcaption className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#4E5968]">
          <span className="inline-flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: DAY_COLOR[1] }} />1일차</span>
          {plan.days === 2 && <span className="inline-flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: DAY_COLOR[2] }} />2일차</span>}
          <span className="text-[#8B95A1]">핀을 누르면 그 장소로 이동해요 · 지도 © OpenStreetMap</span>
        </figcaption>
      )}
    </figure>
  );
}
