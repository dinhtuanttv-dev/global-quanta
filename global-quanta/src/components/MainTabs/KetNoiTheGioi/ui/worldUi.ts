// Giao diện tab Thế giới bản 2 (T-088, 20/12/2026) — sau cờ, mặc định TẮT: khi tắt, mọi kiểu dáng y như main.
// Bật/tắt: thêm ?worldUi=v2 (hoặc ?worldUi=v1) vào địa chỉ; lựa chọn được nhớ trong trình duyệt (localStorage).
// Cách làm: các khung và màu cũ đọc qua biến CSS có giá trị dự phòng = màu cũ (xem kSurface). Biến chỉ được đặt trong
// .kntg-root.kntg-v2 (world-v2.css), nên khi cờ tắt trình duyệt dùng đúng màu cũ.
import { useEffect, useState, type PointerEvent as ReactPointerEvent } from "react";

export const WORLD_UI_KEY = "gq.world.ui.v1";
export const WORLD_UI_PARAM = "worldUi";
export type WorldUiVersion = "v1" | "v2";

/** Đọc cờ: tham số địa chỉ thắng bộ nhớ; tham số hợp lệ được ghi nhớ. Không đọc được gì -> v1. */
export function readWorldUi(): WorldUiVersion {
  try {
    const q = new URL(window.location.href).searchParams.get(WORLD_UI_PARAM);
    if (q === "v1" || q === "v2") {
      try { window.localStorage.setItem(WORLD_UI_KEY, q); } catch { /* chỉ nhớ trong phiên */ }
      return q;
    }
    return window.localStorage.getItem(WORLD_UI_KEY) === "v2" ? "v2" : "v1";
  } catch {
    return "v1";
  }
}

export function useWorldUi(): WorldUiVersion {
  const [v, setV] = useState<WorldUiVersion>(readWorldUi);
  useEffect(() => {
    const on = () => setV(readWorldUi());
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, []);
  return v;
}

/**
 * Khung khối cấp 1 của tab. Khi cờ tắt: nền rgba(2,6,15,a) + viền rgba(148,163,184,l) như cũ.
 * Khi cờ bật: world-v2.css đặt --kntg-card-bg / --kntg-card-line (thẻ cấp 1, lớp .kntg-card vẽ viền ánh sáng)
 * hoặc --kntg-tile-bg / --kntg-tile-line (ô lồng trong lưới, lớp .kntg-tile).
 */
export function kSurface(bg = 0.55, line = 0.1, kind: "card" | "tile" = "card"): { background: string; border: string } {
  return {
    background: `var(--kntg-${kind}-bg, rgba(2,6,15,${bg}))`,
    border: `var(--kntg-${kind}-line, 1px solid rgba(148,163,184,${line}))`,
  };
}

/**
 * Điểm nhấn "viền bắt sáng": ánh sáng chạy theo con trỏ trên viền của khối đang rê.
 * Một bộ nghe duy nhất trên gốc tab, ghi --mx / --my lên khối gần nhất (không render lại React).
 * Bỏ qua cảm ứng; CSS tắt hiệu ứng khi người dùng chọn giảm chuyển động.
 */
export function onWorldPointerMove(e: ReactPointerEvent<HTMLElement>) {
  if (e.pointerType !== "mouse") return;
  const card = (e.target as Element | null)?.closest?.(".kntg-card") as HTMLElement | null;
  if (!card) return;
  const r = card.getBoundingClientRect();
  card.style.setProperty("--mx", `${Math.round(e.clientX - r.left)}px`);
  card.style.setProperty("--my", `${Math.round(e.clientY - r.top)}px`);
}
