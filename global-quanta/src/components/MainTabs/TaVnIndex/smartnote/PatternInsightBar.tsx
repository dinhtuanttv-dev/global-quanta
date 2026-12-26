// Smart Note Blueprint v2 — Bước 3 (03/12/2026): phần thêm của thẻ mô hình Pattern Scanner trong Smart Note.
//   • InsightHeader: dãy sao 1★–5★ (độ chuẩn hình học) — TÁCH BẠCH với nhãn kiểm định thống kê; Form-Fit % và huy hiệu ⚡ ĐÚNG MẪU NHẤT.
//   • InsightAlertBar: "🔔 Gắn cảnh báo lên chart" cho 4 mốc (phá vỡ biên động, pullback, thất bại 50%, mục tiêu 1×) + tuỳ chọn
//     chỉ báo khi kèm nến xác nhận & KL ≥ 1,5× (chỉ Gateway kiểm được); chi tiết điểm sao + nến hội tụ gần nhất.
import { useState } from "react";
import { Bell, BellRing } from "lucide-react";
import type { PatternInsight } from "../../../../lib/ta-command-center/patterns/patternInsights";
import { vnDay } from "../../../../lib/ta-command-center/patternNotes/noteFormat";
import { starText } from "../../../../lib/ta-command-center/patterns/patternRating";
import { milestonesOf, waveMilestonesOf, type Milestone } from "../../../../lib/ta-command-center/patterns/milestones";

const f = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("vi-VN") : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));
const AMBER = "#FFB020";
/** T-237 G1: sao là thang điểm, không phải cảnh báo — vàng chỉ dành cho cảnh báo / huy hiệu. */
const STAR = "#e2e8f0";

export function InsightHeader({ ins, evidence, v4 = false }: { ins: PatternInsight; evidence: string | null; v4?: boolean }) {
  const r = ins.rating, fit = ins.fit;
  const tip = [`Chất lượng cấu trúc (tiêu chí Pring): ${r.score}/100 (${r.stars}★)`, ...r.parts.map((p) => `• ${p.label}: ${p.score}/${p.max} — ${p.notes.join("; ")}`),
    `Kiểm định thống kê: ${evidence ?? "chưa có nhãn"}`, r.disclaimer].join("\n");
  return (
    <span className="flex flex-wrap items-center gap-1 mt-0.5" data-testid="note-insight-header">
      <span className="text-[12px] tracking-tight" style={{ color: STAR }} title={tip} aria-label={`${r.stars} sao — ${r.score}/100 điểm chất lượng cấu trúc`} data-stars={r.stars}>{starText(r.stars)}</span>
      <span className="text-[11px] text-slate-400" title={tip}>{v4 ? "cấu trúc " : ""}{r.score}/100</span>
      {fit?.isTopFit && (
        <span className="text-[11px] font-semibold px-1 rounded" style={{ color: "#0b0f17", background: AMBER }} data-testid="note-topfit"
          title={`Form-Fit ${fit.score}% ≥ 80 · ${r.stars}★ ≥ 4 · cách phá vỡ ≤ 3,5% — mô tả, chưa kiểm định thống kê`}>⚡ ĐÚNG MẪU NHẤT ({fit.score}%)</span>
      )}
      {!v4 && fit && !fit.isTopFit && <span className="text-[11px] text-slate-400" title={fit.notes.join("\n")} data-testid="note-formfit">Form-Fit {fit.score}%</span>}
    </span>
  );
}

export function InsightAlertBar({ ins, pinnedRoles, canConfirm, onAdd, onWatchState, ew = false }: {
  ins: PatternInsight;
  /** Vai trò đã có cảnh báo đang chờ cho mô hình này. */
  pinnedRoles: Set<string>;
  /** Đăng nhập (Gateway kiểm được nến / KL cuối phiên). */
  canConfirm: boolean;
  onAdd: (m: Milestone, confirm: boolean) => void;
  /** Bước 4 (cần đăng nhập): báo khi mô hình đổi trạng thái (Gateway, báo lặp). Không truyền -> không hiện nút. */
  onWatchState?: () => void;
  /** T-231 (FEATURE_PSV2_EW): thêm 2 chuông Elliott (E hoàn tất, cú đẩy chạm mục tiêu) khi mẫu đếm được sóng. */
  ew?: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const ms = milestonesOf(ins);
  const wms = ew ? waveMilestonesOf(ins) : [];
  const cf = ins.confluence[0];
  return (
    <div className="rounded-md p-1.5 space-y-1" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)" }} data-testid="note-alert-bar">
      <p className="text-[11px] text-slate-300 flex items-center gap-1"><Bell className="w-3.5 h-3.5" /> Gắn cảnh báo lên chart</p>
      <div className="grid grid-cols-2 gap-1">
        {ms.map((m) => {
          const on = pinnedRoles.has(m.role);
          return (
            <button key={m.role} type="button" className="ws-btn justify-start" aria-pressed={on} disabled={!!m.disabled || on} data-alert-role={m.role}
              title={m.disabled ?? (on ? "Đã gắn — quản lý ở nút 🔔 Cảnh báo hoặc bấm chuông trên chart" : `${m.label}: báo khi giá ${m.kind === "above" ? "≥" : "≤"} ${f(m.price)}${m.trendline ? " (đường động — tự cập nhật theo độ dốc mỗi phiên)" : ""}`)}
              onClick={() => onAdd(m, confirm && canConfirm)}>
              {on ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
              <span className="truncate">{m.label}{m.disabled ? "" : ` (${m.trendline ? "~" : ""}${f(m.price)})`}</span>
            </button>
          );
        })}
      </div>
      {wms.length > 0 && (
        <div className="space-y-1" data-testid="note-alert-ew">
          <p className="text-[11px] text-violet-200">Elliott · mô tả, chưa kiểm định</p>
          <div className="grid grid-cols-2 gap-1">
            {wms.map((m) => {
              const on = pinnedRoles.has(m.role);
              return (
                <button key={m.role} type="button" className="ws-btn justify-start" aria-pressed={on} disabled={!!m.disabled || on} data-alert-role={m.role}
                  title={m.disabled ?? (on ? "Đã gắn — quản lý ở nút 🔔 Cảnh báo hoặc bấm chuông trên chart" : `${m.label}: báo khi giá ${m.kind === "above" ? "≥" : "≤"} ${f(m.price)} (Elliott, tham khảo — tín hiệu vẫn theo Pring)`)}
                  onClick={() => onAdd(m, confirm && canConfirm)}>
                  {on ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                  <span className="truncate">{m.label}{m.disabled ? "" : ` (${f(m.price)})`}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {onWatchState && (
        <button type="button" className="ws-btn w-full justify-start" aria-pressed={pinnedRoles.has("state")} disabled={pinnedRoles.has("state")} data-alert-role="state" onClick={onWatchState}
          title={`Báo mỗi khi mô hình đổi trạng thái (hiện: ${ins.pattern.stateLabel}) — Hình thành → Phá vỡ → Xác nhận → Pullback → Mục tiêu / Thất bại`}>
          {pinnedRoles.has("state") ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}<span className="truncate">Báo khi đổi trạng thái (hiện: {ins.pattern.stateLabel})</span>
        </button>
      )}
      <label className="flex items-center gap-1 text-[11px] text-slate-400" title={canConfirm ? "Máy chủ kiểm lúc cuối phiên: giá đóng cửa vượt mức và KL ≥ 1,5× trung bình 20 phiên" : "Cần đăng nhập — chỉ máy chủ kiểm được nến / khối lượng cuối phiên"}>
        <input type="checkbox" checked={confirm && canConfirm} disabled={!canConfirm} onChange={(e) => setConfirm(e.target.checked)} data-testid="note-alert-confirm" />
        Chỉ báo khi kèm nến xác nhận &amp; KL ≥ 1,5×{canConfirm ? "" : " (cần đăng nhập)"}
      </label>
      {cf && <p className="text-[11px] text-slate-400" data-testid="note-confluence">Nến hội tụ gần nhất: <span className="text-slate-200">{cf.label}</span> @ {cf.level} ({vnDay(cf.date)})</p>}
    </div>
  );
}
