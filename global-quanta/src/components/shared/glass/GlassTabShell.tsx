// Vỏ kính chuẩn cho một tab chính (đồng bộ giao diện 08/12, PR-0): .q-glass + .tw-scope (bật lại tiện ích Tailwind p-/m-/space-
// vốn bị reset ngoài .tw-scope — N1). Tab dùng vỏ này nhận font Outfit, thẻ kính, tab con dạng viên thuốc.
import type { ReactNode } from "react";
import "../../../styles/q-glass.css";

export interface GlassTabShellProps {
  className?: string;
  testId?: string;
  /** Đệm 16px (10px trên di động). Mặc định bật. */
  padded?: boolean;
  children: ReactNode;
}

export function GlassTabShell({ className, testId, padded = true, children }: GlassTabShellProps) {
  const cls = ["q-glass", "tw-scope", "q-tab-shell", padded ? "q-tab-shell-pad" : "", className ?? ""].filter(Boolean).join(" ");
  return (
    <div className={cls} data-testid={testId}>
      {children}
    </div>
  );
}
