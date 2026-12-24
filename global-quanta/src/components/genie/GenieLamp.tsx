// Đèn nổi AI Thần đèn — có mặt trên mọi tab (Q4). Nhẹ: không canvas, không thư viện; ngọn lửa tô từ topbar đã tải sẵn (0 request thêm),
// điều ước tải một lần khi trang rảnh để ngọc báo "có điều ước mới". Sân khấu chỉ tải khi triệu hồi (lazy chunk).
// T-222 (cờ genieFlight, mặc định tắt): đèn ở lại màn hình khi bảng mở; bấm đèn = Thần đèn bay ra / cùng bảng bay về đèn (useFlight.ts).
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { useTopbar } from "../../hooks/useTopbar";
import { useMarketFeatures } from "../../hooks/useMarketFeatures";
import { useGenieWishes, isNewWishes, SEEN_KEY } from "./api";
import { rubFeed, rubInit } from "./core/rubDetector";
import { breadthShare, hueOfBreadth } from "./core/smoke";
import { ritualOf } from "./core/rhythm";
import { useFlight } from "./useFlight";
import "./genie.css";

const GenieStage = lazy(() => import("./stage/GenieStage"));

const readSeen = () => { try { return localStorage.getItem(SEEN_KEY); } catch { return null; } };
const isTyping = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export default function GenieLamp() {
  const [open, setOpen] = useState(false);
  const [idle, setIdle] = useState(false);
  const [seen, setSeen] = useState<string | null>(readSeen);
  const [rubbing, setRubbing] = useState(false);
  const rub = useRef(rubInit()), moved = useRef(0), btn = useRef<HTMLButtonElement>(null);
  const { data: topbar } = useTopbar();
  const { genieFlight } = useMarketFeatures();

  // Tải điều ước sau khi trang rảnh (không chen vào lượt tải đầu).
  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const id = w.requestIdleCallback ? w.requestIdleCallback(() => setIdle(true), { timeout: 6000 }) : window.setTimeout(() => setIdle(true), 4000);
    return () => { if (!w.requestIdleCallback) window.clearTimeout(id); };
  }, []);
  const { data: wishes } = useGenieWishes(idle || open);
  const fresh = isNewWishes(wishes, seen);

  const close = useCallback(() => {
    setOpen(false);
    if (wishes?.date) { try { localStorage.setItem(SEEN_KEY, wishes.date); } catch { /* chế độ riêng tư */ } setSeen(wishes.date); }
    requestAnimationFrame(() => btn.current?.focus());
  }, [wishes?.date]);

  const b = breadthShare(topbar?.breadth?.data);
  const hue = hueOfBreadth(b);
  // Bay: open (sân khấu đang gắn) bật ngay khi cất cánh, tắt khi cả hai đã vào trong đèn.
  const flight = useFlight(genieFlight, btn, hue, close), { launch, toggle, land, phase, warm } = flight;
  // Chốt kiểu mở theo lúc bấm: cờ tải xong muộn (hoặc Gateway chớp lỗi) khi bảng đang mở không được làm bảng tự đóng.
  const [viaFlight, setViaFlight] = useState(false), fly = open ? viaFlight : genieFlight;
  const summon = useCallback(() => { setOpen(true); setViaFlight(genieFlight); if (genieFlight) launch(); }, [genieFlight, launch]);
  useEffect(() => { if (genieFlight && idle) void warm().catch(() => { /* bấm đèn sẽ thử lại */ }); }, [genieFlight, idle, warm]);

  // Phím G (không khi đang gõ, không kèm phím bổ trợ).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      if (e.key !== "g" && e.key !== "G") return;
      if (!open) { e.preventDefault(); summon(); }
      else if (fly) { e.preventDefault(); toggle(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, summon, fly, toggle]);
  // Esc khi bảng còn đang tải (sân khấu chưa gắn nên chưa tự nghe phím).
  useEffect(() => {
    if (phase !== "opening") return;
    const onEsc = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) land(); };
    window.addEventListener("keydown", onEsc); return () => window.removeEventListener("keydown", onEsc);
  }, [phase, land]);

  const onDown = (e: RPointerEvent<HTMLButtonElement>) => { rub.current = rubInit(); moved.current = 0; rub.current = rubFeed(rub.current, e.clientX, e.timeStamp).s; setRubbing(true); e.currentTarget.setPointerCapture?.(e.pointerId); };
  const onMove = (e: RPointerEvent<HTMLButtonElement>) => {
    if (!rubbing) return;
    moved.current += Math.abs(e.movementX || 0);
    const r = rubFeed(rub.current, e.clientX, e.timeStamp); rub.current = r.s;
    if (r.fire && !open) { setRubbing(false); summon(); }
  };
  const onUp = () => setRubbing(false);
  // Nhấn một lần (không kéo) = triệu hồi; kéo xoa đã tự kích hoạt ở onMove.
  // Đang bay hoặc đang mở (cờ genieFlight): nhấn = đổi chiều.
  const onClick = () => { if (moved.current < 8) { if (open) toggle(); else summon(); } moved.current = 0; };

  const ritual = ritualOf(topbar?.sessions?.data?.VN?.phase, new Date());
  const flameH = 9 + 5 * ritual.flame;
  // DA1: dầu trong bầu = tỷ lệ tiền mặt danh mục Elite HL (cùng quy ước với cảnh sân khấu); chưa có → 30%.
  const oil = Math.max(0.04, Math.min(1, wishes?.cash ?? 0.3)), oilTop = 27 - 8 * oil;
  const idleLabel = `AI Thần đèn — ${ritual.labelVi}${fresh ? ". Có điều ước mới" : ""}. Nhấn, xoa đèn hoặc phím G để triệu hồi.`;
  const label = flight.open ? "Thu Thần đèn và bảng về đèn (phím G)" : idleLabel;
  const glow = `hsl(${hue.toFixed(0)} 90% 60% / ${(0.18 + 0.14 * ritual.flame).toFixed(2)})`;

  return (
    <>
      {(!open || fly) && (
        <button ref={btn} type="button" className="genie-lamp" style={{ ["--gl-glow" as string]: glow }} aria-label={label} title={label} data-testid="genie-lamp" data-rubbing={rubbing}
          data-flight={fly ? phase : undefined} aria-expanded={fly ? flight.open : undefined}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onClick={onClick}>
          <svg viewBox="0 0 34 34" aria-hidden>
            {/* Đèn dầu thuỷ tinh: thông phong, ngọn lửa (màu = độ rộng thị trường), bầu dầu, chân */}
            <ellipse cx="17" cy="31" rx="8" ry="1.6" fill="none" stroke="rgba(214,178,110,0.7)" strokeWidth="1" />
            <path d="M14 30 q1-2.5 0.6-4 h4.8 q-0.4 1.5 0.6 4 z" fill="rgba(214,178,110,0.35)" stroke="rgba(214,178,110,0.8)" strokeWidth="0.8" />
            <defs>
              <clipPath id="gl-bulb"><ellipse cx="17" cy="23" rx="7" ry="4" /></clipPath>
              <radialGradient id="gl-halo"><stop offset="0" stopColor={`hsl(${hue.toFixed(0)} 95% 66%)`} stopOpacity="0.55" /><stop offset="1" stopColor={`hsl(${hue.toFixed(0)} 95% 60%)`} stopOpacity="0" /></radialGradient>
            </defs>
            <circle className="gl-halo" cx="17" cy={17.2 - flameH * 0.45} r={flameH * 0.95} fill="url(#gl-halo)" />
            <ellipse cx="17" cy="23" rx="7" ry="4" fill="rgba(214,178,110,0.10)" />
            <rect className="gl-oil" clipPath="url(#gl-bulb)" x="9" y={oilTop.toFixed(2)} width="16" height="9" fill="rgba(214,178,110,0.42)" data-testid="genie-lamp-oil" data-oil={oil.toFixed(2)} />
            <ellipse cx="17" cy="23" rx="7" ry="4" fill="none" stroke="rgba(242,245,247,0.75)" strokeWidth="0.9" />
            <path d="M12.2 21.6 q1.6-1.6 4-1.9" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.7" strokeLinecap="round" />
            <rect x="14.2" y="17.6" width="5.6" height="2.2" rx="0.5" fill="rgba(40,36,30,1)" stroke="rgba(214,178,110,0.9)" strokeWidth="0.7" />
            <path d="M14.8 17.6 C11 14 12 8 15.4 4.2 h3.2 C22 8 23 14 19.2 17.6 z" fill="rgba(242,245,247,0.06)" stroke="rgba(242,245,247,0.7)" strokeWidth="0.9" />
            <path d="M14.4 15.6 C13.2 12.6 13.6 9 15.6 6" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.6" strokeLinecap="round" />
            <path className="gl-flame" d={`M17 ${17.2 - flameH} q2.6 ${flameH * 0.62} 0 ${flameH} q-2.6 ${-flameH * 0.38} 0 ${-flameH} z`} fill={`hsl(${hue.toFixed(0)} 90% 62%)`} />
          </svg>
          {fresh && <span className="gl-gem" aria-hidden data-testid="genie-gem" />}
        </button>
      )}
      {open && (
        <Suspense fallback={null}>
          <GenieStage onClose={fly ? flight.rest : close} wishes={wishes ?? null} topbar={topbar ?? null} flight={fly ? flight.stage : undefined} />
        </Suspense>
      )}
    </>
  );
}
