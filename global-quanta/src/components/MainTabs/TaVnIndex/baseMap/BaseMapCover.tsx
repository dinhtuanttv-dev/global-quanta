// Xếp dọc chú giải giá (.ws-legend) → hàng chip (.ws-chips) → bảng kết quả (.bm-earn, nếu có) và báo vùng chúng che để nhãn trên chart né.
// Chạy khi lớp Nền giá bật, KHÔNG phụ thuộc bảng kết quả (chỉ số, hoặc tắt lớp Kết quả vẫn có chú giải và chip).
import { useEffect, useRef } from "react";

export type CoverRect = { left: number; top: number; right: number; bottom: number; solid?: boolean };

/** Đặt hàng chip ngay dưới chú giải; trả về vị trí (px) cho bảng: dưới hàng chip nếu có chip, không thì dưới chú giải. */
export function stackUnderLegend(legend: { offsetTop: number; offsetHeight: number }, chips: { offsetHeight: number; style: { top: string } } | null): number {
  const under = legend.offsetTop + legend.offsetHeight;
  if (!chips || !chips.offsetHeight) { if (chips) chips.style.top = ""; return under + 6; }
  chips.style.top = `${under + 4}px`;
  return under + 4 + chips.offsetHeight + 6;
}

const rectsOf = (els: readonly Element[], solid: boolean): CoverRect[] => els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0)
  .map((r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, solid }));

/** Đo một lượt. Chú giải lấy từng mẩu chữ (khung của nó rộng cả chart); dòng chỉ báo nằm trong .ws-legend-extras nên bóc thêm một lớp. */
export function measureCover(stage: HTMLElement): CoverRect[] {
  const legend = stage.querySelector<HTMLElement>(".ws-legend"), chips = stage.querySelector<HTMLElement>(".ws-chips"), table = stage.querySelector<HTMLElement>(".bm-earn");
  if (legend) { const top = stackUnderLegend(legend, chips); table?.style.setProperty("--bm-earn-top", `${top}px`); }
  const text = legend ? [...legend.children].flatMap((e) => (e.classList.contains("ws-legend-extras") ? [...e.children].flatMap((row) => [...row.children]) : [e])) : [];
  return [...rectsOf(text, false), ...rectsOf([...(table ? [table] : []), ...(chips?.children ?? [])], true)];
}

export default function BaseMapCover({ onCover }: { onCover: (rects: CoverRect[]) => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const stage = ref.current?.parentElement;
    if (!stage || typeof ResizeObserver !== "function" || typeof MutationObserver !== "function") return;
    let frame = 0;
    const seen = new Set<Element>();
    const place = () => {
      frame = 0;
      // Bảng tải chậm và chip đến sau: theo dõi cỡ từng khung ngay khi nó xuất hiện.
      for (const e of stage.querySelectorAll(".ws-legend, .ws-chips, .ws-chips > *, .bm-earn")) if (!seen.has(e)) { seen.add(e); ro.observe(e); }
      onCover(measureCover(stage));
    };
    const later = () => { if (!frame) frame = requestAnimationFrame(place); };
    const ro = new ResizeObserver(later), mo = new MutationObserver(later); // chip đổi chữ trong cùng hàng không đổi cỡ khung .ws-chips
    mo.observe(stage, { childList: true, subtree: true, characterData: true });
    ro.observe(stage);
    place();
    return () => {
      cancelAnimationFrame(frame); ro.disconnect(); mo.disconnect(); onCover([]);
      const chips = stage.querySelector<HTMLElement>(".ws-chips"); if (chips) chips.style.top = "";
    };
  }, [onCover]);
  return <span ref={ref} hidden data-testid="bm-cover" />;
}
