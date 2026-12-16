// IHS (16/12/2026): phần thêm của thẻ Vai đầu vai ngược trong Smart Note — cùng khuôn CupAlertBar của cốc tay cầm:
//   • IhsNoteHeader: trạng thái + loại (tiếp diễn / đáy) + độ chuẩn mẫu (mô tả) — tách bạch với nhãn kiểm định.
//   • IhsAlertBar: "🔔 Gắn cảnh báo lên chart" cho 4 mốc Kibar: Phá vỡ cổ +3% · Kiểm định đường cổ · Thủng LAST FULL DAY / phủ nhận mẫu ·
//     Mục tiêu chiều cao; tuỳ chọn chỉ báo khi kèm nến xác nhận & KL ≥ 1,5× (Gateway kiểm cuối phiên).
import { useState } from "react";
import { Bell, BellRing } from "lucide-react";
import type { NoteModel } from "../../../../hooks/usePatternNotes";
import type { Milestone } from "../../../../lib/ta-command-center/patterns/milestones";
import IhsStatusBadge, { IhsKindBadge } from "../ihs/IhsStatusBadge";

const f = (v: number) => Math.round(v).toLocaleString("vi-VN");
const POST = new Set(["BREAKOUT", "POST_BREAKOUT", "EXTENDED", "TARGET", "FAILED"]);

/** 4 mốc cảnh báo của IHS (giá cố định theo hình học đã đóng băng tại phiên phá vỡ). */
export function ihsMilestones(m: NoteModel): Milestone[] {
  const g = m.ihs;
  if (!g) return [];
  const post = POST.has(g.status), r2 = (v: number) => Math.round(v * 100) / 100;
  const neckAtBo = g.stops?.type2 ?? null;
  const stop = g.stops?.type3 ?? null, inval = g.stops?.type4 ?? g.rightShoulder.price ?? null;
  const fail: Milestone = post && stop != null
    ? { role: "fail", label: g.stops?.type3Fallback ? "Thủng đáy vai phải" : "Thủng LAST FULL DAY", kind: "below", price: r2(stop), disabled: g.status === "FAILED" ? "mẫu đã bị phủ nhận" : null }
    : { role: "fail", label: "Phủ nhận mẫu (đáy vai phải)", kind: "below", price: inval != null ? r2(inval) : 0, disabled: inval != null ? null : "chưa có đáy vai phải" };
  return [
    { role: "breakout", label: "Phá vỡ cổ +3%", kind: "above", price: g.trigger != null ? r2(g.trigger) : 0, disabled: post ? "đã phá vỡ" : g.trigger == null ? "chưa có mức phá vỡ" : null },
    { role: "pullback", label: "Kiểm định đường cổ", kind: "below", price: neckAtBo != null ? r2(neckAtBo) : 0, disabled: post && neckAtBo != null ? null : "chưa phá vỡ — chưa có kiểm định" },
    fail,
    { role: "target1", label: "Mục tiêu chiều cao", kind: "above", price: g.target != null ? r2(g.target) : 0, disabled: g.status === "TARGET" ? "đã đạt mục tiêu" : g.target == null ? "chưa có mục tiêu" : null },
  ];
}

export function IhsNoteHeader({ m }: { m: NoteModel }) {
  const g = m.ihs;
  if (!g) return null;
  return (
    <span className="flex flex-wrap items-center gap-1 mt-0.5" data-testid="note-ihs-header">
      <IhsStatusBadge status={g.status} title={g.statusLabel} />
      <IhsKindBadge kind={g.kind} />
      {g.std != null && (
        <span className="text-[11px] text-slate-400" title={g.checklist.map((c) => `${c.ok == null ? "–" : c.ok ? "✓" : "✗"} ${c.label} (${c.norm})`).join("\n") + "\nĐộ chuẩn mẫu: mô tả hình học, chưa kiểm định thống kê"}>
          độ chuẩn {g.std}%
        </span>
      )}
    </span>
  );
}

export function IhsAlertBar({ m, pinnedRoles, canConfirm, onAdd }: {
  m: NoteModel;
  pinnedRoles: Set<string>;
  canConfirm: boolean;
  onAdd: (ms: Milestone, confirm: boolean) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const ms = ihsMilestones(m);
  if (!ms.length) return null;
  return (
    <div className="rounded-md p-1.5 space-y-1" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)" }} data-testid="note-ihs-alert-bar">
      <p className="text-[11px] text-slate-300 flex items-center gap-1"><Bell className="w-3.5 h-3.5" /> Gắn cảnh báo lên chart</p>
      <div className="grid grid-cols-2 gap-1">
        {ms.map((x) => {
          const on = pinnedRoles.has(x.role);
          return (
            <button key={x.role} type="button" className="ws-btn justify-start" aria-pressed={on} disabled={!!x.disabled || on} data-alert-role={x.role}
              title={x.disabled ?? (on ? "Đã gắn — quản lý ở nút 🔔 Cảnh báo hoặc bấm chuông trên chart" : `${x.label}: báo khi giá ${x.kind === "above" ? "≥" : "≤"} ${f(x.price)}`)}
              onClick={() => onAdd(x, confirm && canConfirm)}>
              {on ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
              <span className="truncate">{x.label}{x.disabled ? "" : ` (${f(x.price)})`}</span>
            </button>
          );
        })}
      </div>
      <label className="flex items-center gap-1 text-[11px] text-slate-400" title={canConfirm ? "Máy chủ kiểm lúc cuối phiên: giá đóng cửa vượt mức và KL ≥ 1,5× trung bình 20 phiên" : "Cần đăng nhập — chỉ máy chủ kiểm được nến / khối lượng cuối phiên"}>
        <input type="checkbox" checked={confirm && canConfirm} disabled={!canConfirm} onChange={(e) => setConfirm(e.target.checked)} data-testid="note-ihs-alert-confirm" />
        Chỉ báo khi kèm nến xác nhận &amp; KL ≥ 1,5×{canConfirm ? "" : " (cần đăng nhập)"}
      </label>
    </div>
  );
}
