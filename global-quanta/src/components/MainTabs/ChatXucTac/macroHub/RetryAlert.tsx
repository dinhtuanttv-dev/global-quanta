// T41-2: khối lỗi chuẩn kính (GlassAlert) + nút "Thử lại" gọi lại đúng một khoá SWR. Chỉ dùng trong tab Vĩ mô; không sửa shared/glass.
import { useState, type ReactNode } from "react";
import { GlassAlert } from "../../../shared/glass";

export default function RetryAlert({ title, detail, onRetry, testId, children }: { title: ReactNode; detail?: string; onRetry?: () => unknown; testId: string; children?: ReactNode }) {
  const [busy, setBusy] = useState(false);
  const retry = async () => {
    if (!onRetry || busy) return;
    setBusy(true);
    try { await onRetry(); } catch { /* lỗi mới hiện lại qua SWR */ } finally { setBusy(false); }
  };
  return (
    <GlassAlert tone="warn" title={title} testId={testId}>
      {detail && <p className="text-[11px]" style={{ color: "var(--q-text-2)" }}>{detail}</p>}
      {children}
      {onRetry && <button type="button" onClick={retry} disabled={busy} aria-busy={busy} data-testid={`${testId}-retry`}
        className="mt-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold disabled:opacity-60"
        style={{ borderColor: "rgba(255,255,255,0.18)", color: "var(--q-text)" }}>{busy ? "Đang thử lại…" : "Thử lại"}</button>}
    </GlassAlert>
  );
}
