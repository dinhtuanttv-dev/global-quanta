// CH3 (05/12/2026): phần thêm của thẻ CAN SLIM cốc tay cầm trong Smart Note —
//   • CupNoteHeader: trạng thái v2 + độ chuẩn mẫu (mô tả) — tách bạch với nhãn kiểm định thống kê.
//   • CupAlertBar: "🔔 Gắn cảnh báo lên chart" cho các mốc của sơ đồ O'Neil: Phá vỡ pivot · Kiểm định pivot · Thủng đáy tay cầm · Mục tiêu +20%,
//     tuỳ chọn chỉ báo khi kèm nến xác nhận & KL ≥ 1,5× (Gateway kiểm cuối phiên); nến hội tụ gần nhất (chỉ ở đáy tay cầm / pivot).
import { useState } from "react";
import { Bell, BellRing } from "lucide-react";
import type { NoteModel } from "../../../../hooks/usePatternNotes";
import type { ConfluenceSignal } from "../../../../lib/ta-command-center/patterns/candleConfluence";
import type { Milestone } from "../../../../lib/ta-command-center/patterns/milestones";
import CupStatusBadge from "../cup/CupStatusBadge";

const f = (v: number) => Math.round(v).toLocaleString("vi-VN");
const POST = new Set(["BREAKOUT", "POST_BREAKOUT", "EXTENDED", "TARGET", "FAILED"]);

/** 4 mốc cảnh báo của cốc tay cầm (giá cố định — pivot / đáy tay cầm / mục tiêu không đổi theo phiên). */
export function cupMilestones(m: NoteModel): Milestone[] {
  const cup = m.cup;
  if (!cup) return [];
  const post = POST.has(cup.status), forming = cup.status === "FORMING";
  const handleLow = cup.handleLow?.price ?? null, target = m.plan?.target ?? null;
  return [
    { role: "breakout", label: forming ? "Vượt pivot dự kiến" : "Phá vỡ pivot", kind: "above", price: cup.pivot, disabled: post ? "đã phá vỡ pivot" : null },
    { role: "pullback", label: "Kiểm định pivot", kind: "below", price: cup.pivot, disabled: post ? null : "chưa phá vỡ — chưa có kiểm định" },
    { role: "fail", label: "Thủng đáy tay cầm", kind: "below", price: handleLow ?? 0, disabled: handleLow ? null : "chưa có tay cầm" },
    { role: "target1", label: "Mục tiêu +20%", kind: "above", price: target ?? 0, disabled: !forming && target ? null : "chưa có kế hoạch (chưa có tay cầm)" },
  ];
}

export function CupNoteHeader({ m }: { m: NoteModel }) {
  const cup = m.cup;
  if (!cup) return null;
  return (
    <span className="flex flex-wrap items-center gap-1 mt-0.5" data-testid="note-cup-header">
      <CupStatusBadge status={cup.status} title={cup.statusLabel} tier={cup.tier} />
      {cup.std != null && (
        <span className="text-[11px] text-slate-400" title={cup.checklist.map((c) => `${c.ok == null ? "–" : c.ok ? "✓" : "✗"} ${c.label} (${c.norm})`).join("\n") + "\nĐộ chuẩn mẫu: mô tả hình học, chưa kiểm định thống kê"}>
          chuẩn mẫu {cup.std}%
        </span>
      )}
    </span>
  );
}

export function CupAlertBar({ m, pinnedRoles, canConfirm, onAdd, confluence }: {
  m: NoteModel;
  pinnedRoles: Set<string>;
  canConfirm: boolean;
  onAdd: (ms: Milestone, confirm: boolean) => void;
  confluence: ConfluenceSignal[];
}) {
  const [confirm, setConfirm] = useState(false);
  const ms = cupMilestones(m);
  const cf = confluence[0];
  if (!ms.length) return null;
  return (
    <div className="rounded-md p-1.5 space-y-1" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)" }} data-testid="note-cup-alert-bar">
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
        <input type="checkbox" checked={confirm && canConfirm} disabled={!canConfirm} onChange={(e) => setConfirm(e.target.checked)} data-testid="note-cup-alert-confirm" />
        Chỉ báo khi kèm nến xác nhận &amp; KL ≥ 1,5×{canConfirm ? "" : " (cần đăng nhập)"}
      </label>
      {cf && <p className="text-[11px] text-slate-400" data-testid="note-cup-confluence">Nến hội tụ gần nhất: <span className="text-slate-200">{cf.label}</span> @ {cf.level} ({cf.date})</p>}
    </div>
  );
}
