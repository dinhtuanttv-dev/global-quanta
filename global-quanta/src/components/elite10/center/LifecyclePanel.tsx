// T-190 R3 — công tắc giao diện cho Sơ đồ chu trình cổ phiếu: kiểu cũ (LifecycleGraph) hoặc kiểu mới "bộ định tuyến" (LifecycleRouter).
// MẶC ĐỊNH TẮT: khi chưa bật, hiện LifecycleGraph như trước (chỉ thêm một nút nhỏ phía trên). Lựa chọn nhớ trong trình duyệt (localStorage),
// không cần cờ Gateway, không đổi biến môi trường. Khung bọc mang data-hl-layer="cockpit" (quy ước test vân tay toàn bảng: phần tử thêm vào phải gỡ được). Hai kiểu dùng chung một nguồn dữ liệu (lifecycleEdges / resolveLifecycle).
import { useState } from "react";
import type { HistSessionLite, WatchLogEntry } from "../../../lib/elite10/cockpit";
import type { Lifecycle } from "../../../lib/elite10/lifecycle";
import LifecycleGraph from "./LifecycleGraph";
import LifecycleRouter from "./LifecycleRouter";

export const ROUTER_KEY = "gq.hl.lifecycle.router.v1";
/** Lựa chọn đã lưu thắng; chưa lưu -> `fallback` (T-194: bố cục gọn mặc định dùng kiểu bộ định tuyến). */
const read = (fallback: boolean): boolean => { try { const v = window.localStorage.getItem(ROUTER_KEY); return v == null ? fallback : v === "1"; } catch { return fallback; } };

export default function LifecyclePanel({ lc, sessions, log, highlight, today, onOpenTicker, defaultRouter = false }: {
  lc: Lifecycle; sessions: HistSessionLite[] | undefined; log: WatchLogEntry[] | undefined; highlight: Set<string>; today: Set<string>; onOpenTicker: (t: string) => void; defaultRouter?: boolean;
}) {
  const [router, setRouter] = useState<boolean>(() => read(defaultRouter));
  const flip = () => { const next = !router; setRouter(next); try { window.localStorage.setItem(ROUTER_KEY, next ? "1" : "0"); } catch { /* chế độ riêng tư: chỉ đổi trong phiên */ } };
  return (
    <div data-hl-layer="cockpit" data-testid="lifecycle-panel" data-view={router ? "router" : "graph"}>
      <div className="mb-1 flex justify-end">
        <button type="button" onClick={flip} aria-pressed={router} data-testid="lifecycle-switch" title="Đổi giữa kiểu sơ đồ cũ và kiểu bộ định tuyến (thử). Lựa chọn được nhớ trên trình duyệt này."
          className="min-h-[28px] rounded border border-white/15 px-2 text-[11px] text-slate-300 hover:text-q-text">{router ? "Về kiểu cũ" : "Xem kiểu mới (thử)"}</button>
      </div>
      {router
        ? <LifecycleRouter lc={lc} sessions={sessions} log={log} today={today} onOpenTicker={onOpenTicker} />
        : <LifecycleGraph lc={lc} sessions={sessions} log={log} highlight={highlight} today={today} onOpenTicker={onOpenTicker} />}
    </div>
  );
}
