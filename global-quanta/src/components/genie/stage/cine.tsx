// DA1 (docs/than-den/05): thành phần điện ảnh dùng chung của sân khấu AI Thần đèn — dải đen 2,35:1, phụ đề hiện từng từ,
// số đổi mượt, đồng hồ cung, bộ lọc kính lỏng (chỉ Chromium, Q5). Chỉ transform / opacity / filter; tôn trọng reduced-motion.
import { Fragment, useMemo } from "react";

/** Độ trễ hiện từ thứ i (ms) — token --gn-stagger-word 28 ms, trần 1,2 s để câu dài không chờ lâu. */
export const wordDelay = (i: number) => Math.min(i * 28, 1200);

/** Phụ đề lower-third: chữ hiện dần theo cụm. textContent giữ nguyên câu gốc (khoảng trắng là nút văn bản). */
export function Subtitle({ text, src, reduced }: { text: string; src?: string; reduced: boolean }) {
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text]);
  const total = wordDelay(words.length);
  if (reduced) return <>{text}{src && <span className="genie-src">{src}</span>}</>;
  return (
    <>
      <span className="gn-words" key={text}>
        {words.map((w, i) => (
          <Fragment key={i}>{i > 0 && " "}<span className="gn-w" style={{ animationDelay: `${wordDelay(i)}ms` }}>{w}</span></Fragment>
        ))}
      </span>
      {src && <span className="genie-src gn-credit" key={`s-${text}`} style={{ animationDelay: `${total + 400}ms` }}>{src}</span>}
    </>
  );
}

/** Dải đen điện ảnh 2,35:1 — chỉ hiện khi triệu hồi / trở về (Q3). */
export function Letterbox({ on }: { on: boolean }) {
  return (
    <div className="gn-letterbox" data-on={on} aria-hidden data-testid="genie-letterbox">
      <i /><i />
    </div>
  );
}

/** Số đổi mượt: đổi giá trị thì khối số mờ-trượt vào lại (key theo chuỗi). */
export function Tick({ value, className }: { value: string; className?: string }) {
  return <b className={className}><span className="gn-tick" key={value}>{value}</span></b>;
}

/** Đồng hồ cung 220°: giá trị chuẩn hoá trong [min, max]; null → cung rỗng + "—". Vạch giữa = mốc trung tính. */
export function ArcGauge({ label, value, min, max, mid, hue, testId }: { label: string; value: number | null; min: number; max: number; mid?: number; hue: number; testId?: string }) {
  const R = 30, C = 2 * Math.PI * R, sweep = 220 / 360, arc = C * sweep;
  const k = value == null || !Number.isFinite(value) ? null : Math.min(1, Math.max(0, (value - min) / (max - min)));
  const midK = mid == null ? null : (mid - min) / (max - min);
  const rot = 90 + (360 - 220) / 2; // cung đối xứng phía trên
  const tick = midK == null ? null : (rot + midK * 220) * (Math.PI / 180);
  return (
    <figure className="gn-gauge" data-testid={testId} aria-label={`${label}: ${value == null ? "chưa có" : value.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}`}>
      <svg viewBox="0 0 80 66" aria-hidden>
        <circle cx="40" cy="40" r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${arc} ${C}`} transform={`rotate(${rot} 40 40)`} />
        {k != null && (
          <circle className="gn-gauge-val" cx="40" cy="40" r={R} fill="none" stroke={`hsl(${hue} 80% 62%)`} strokeWidth="6" strokeLinecap="round"
            strokeDasharray={`${Math.max(0.01, k * arc)} ${C}`} transform={`rotate(${rot} 40 40)`} style={{ filter: `drop-shadow(0 0 4px hsl(${hue} 90% 60% / 0.55))` }} />
        )}
        {tick != null && <line x1={40 + Math.cos(tick) * 24} y1={40 + Math.sin(tick) * 24} x2={40 + Math.cos(tick) * 36} y2={40 + Math.sin(tick) * 36} stroke="rgba(242,245,247,0.45)" strokeWidth="1" />}
      </svg>
      <figcaption><b>{value == null || !Number.isFinite(value) ? "—" : value.toLocaleString("vi-VN", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}</b><span>{label}</span></figcaption>
    </figure>
  );
}

/** Kính lỏng khúc xạ (Q5): backdrop-filter: url() chỉ chạy trên Chromium; trình duyệt khác giữ kính mờ thường. */
export function liquidGlassSupported(): boolean {
  if (typeof navigator === "undefined") return false;
  const brands = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands ?? [];
  return brands.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand));
}

/** Định nghĩa bộ lọc SVG dùng chung (một lần trong sân khấu). */
export function LiquidDefs() {
  return (
    <svg className="gn-defs" aria-hidden width="0" height="0" focusable="false">
      <filter id="gn-liquid" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves="2" seed="7" result="n" />
        <feGaussianBlur in="n" stdDeviation="2" result="nb" />
        <feDisplacementMap in="SourceGraphic" in2="nb" scale="38" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}
