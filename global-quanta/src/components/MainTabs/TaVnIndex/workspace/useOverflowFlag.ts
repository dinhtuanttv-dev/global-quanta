import { useCallback, useRef } from "react";

/**
 * T-236 PR E (U8): gắn `data-overflow` lên vùng cuộn khi nội dung dài hơn khung.
 * CSS chỉ chặn cuộn lan ra trang (`overscroll-behavior: contain`) khi có thuộc tính này:
 * nếu áp cho mọi lúc, bảng ngắn (vd tab Đối tượng trống) sẽ nuốt cú lăn chuột và trang không cuộn được.
 * Theo dõi cỡ của khung và của từng con trực tiếp (nội dung lớn lên/thu lại), danh sách con đổi khi đổi tab.
 */
export function useOverflowFlag<T extends HTMLElement = HTMLElement>(): (el: T | null) => void {
  const cleanup = useRef<(() => void) | null>(null);
  return useCallback((el: T | null) => {
    cleanup.current?.();
    cleanup.current = null;
    if (!el) return;
    const check = () => el.toggleAttribute("data-overflow", el.scrollHeight > el.clientHeight + 1);
    if (typeof ResizeObserver === "undefined" || typeof MutationObserver === "undefined") { check(); return; }
    const ro = new ResizeObserver(check);
    const watch = () => {
      ro.disconnect();
      ro.observe(el);
      for (const c of Array.from(el.children)) ro.observe(c);
      check();
    };
    const mo = new MutationObserver(watch);
    mo.observe(el, { childList: true });
    watch();
    cleanup.current = () => { ro.disconnect(); mo.disconnect(); };
  }, []);
}
