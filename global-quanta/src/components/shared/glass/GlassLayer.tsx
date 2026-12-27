// Lớp nổi cho ngăn chi tiết / hộp thoại mở từ trong vỏ kính (T-273). .q-glass có `isolation: isolate`, nên z-index bên trong vỏ
// không thắng được thanh trên (50) và cột Radar. Lớp này dựng thẳng vào <body>, giữ .q-ui .q-glass để màu và cỡ chữ không đổi.
// Kèm: Esc chỉ đóng lớp trên cùng, Tab không ra ngoài, đóng thì trả tiêu điểm về nút đã mở.
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "../../../styles/q-glass.css";

const stack: HTMLElement[] = [];
const FOCUSABLE = ["button:not([disabled])", "[href]", "input:not([disabled])", "select:not([disabled])", "textarea:not([disabled])", "[tabindex]"].map((s) => `${s}:not([tabindex="-1"])`).join(",");

export function GlassLayer({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    stack.push(el);
    (el.querySelector<HTMLElement>("[data-layer-focus]") ?? el.querySelector<HTMLElement>(FOCUSABLE))?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== el) return;
      if (e.key === "Escape") { e.stopImmediatePropagation(); close.current(); return; }
      if (e.key !== "Tab") return;
      const all = el.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (!all.length) return;
      const first = all[0], last = all[all.length - 1], at = document.activeElement, out = !el.contains(at);
      if (e.shiftKey ? at === first || out : at === last || out) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      stack.splice(stack.indexOf(el), 1);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(<div className="q-ui"><div ref={ref} className="q-glass tw-scope q-glass-layer" data-testid="glass-layer">{children}</div></div>, document.body);
}
