// T-237 G4: đo bề rộng thật của SVG (chữ co giãn theo bảng từ 5,7 tới 20,8 px). Không có ResizeObserver (test) -> null.
import { useEffect, useState } from "react";

export function useSvgWidth(): [(el: SVGSVGElement | null) => void, number | null] {
  const [el, setEl] = useState<SVGSVGElement | null>(null);
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((es) => { const w = es[0]?.contentRect.width; if (w) setWidth(Math.round(w)); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, width];
}
