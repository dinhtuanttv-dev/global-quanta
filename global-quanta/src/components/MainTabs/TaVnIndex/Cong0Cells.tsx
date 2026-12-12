// Cổng 0 v0.4 · ô hiển thị dùng chung cho phần 1 và phần 2 của Bộ Lọc (mục 3.3). Mọi nhãn chỉ MÔ TẢ: làm nổi / làm mờ, không ẩn mã (AC-29).
import { Compass, Layers } from "lucide-react";
import type { Cong0SummaryRow } from "../../../lib/quant-core/cong0/output";
import { JOIN_VI, joinLabel, type FilterKey, type JoinLabel } from "../../../lib/quant-core/cong0/join";
import { AGREE_SHORT_VI, AGREE_VI, PHASE_VI, ZONE_VI } from "../../../lib/quant-core/cong0/labels";
import type { AgreeCode } from "../../../lib/quant-core/cong0/types";
import { toPart1Row, useCong0Focus } from "../../../hooks/useCong0";

const PHASE_TONE: Record<string, string> = {
  P0: "text-slate-500 border-slate-700/60", P1: "text-indigo-300 border-sky-500/30", P2: "text-emerald-300 border-emerald-500/30",
  P3: "text-teal-300 border-teal-500/30", P4: "text-amber-300 border-amber-500/30", P5: "text-orange-300 border-orange-500/30", P6: "text-rose-300 border-rose-500/30",
};
const JOIN_TONE: Record<JoinLabel, string> = {
  HOP_LUU: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30", THUAN_PHA: "bg-sky-500/10 text-indigo-300 border-sky-500/30",
  CHO_MO_HINH: "bg-slate-500/10 text-slate-300 border-slate-500/30", LECH: "bg-amber-500/10 text-amber-300 border-amber-500/30",
  KHAC_NGAY: "bg-q-surface text-slate-400 border-slate-700/60",
};
const ARROW: Record<string, string> = { TANG: "↑", GIAM: "↓", NGANG: "→" };

export function PhaseChip({ row }: { row: Cong0SummaryRow | undefined }) {
  if (!row) return <span className="text-slate-600">—</span>;
  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] font-bold ${PHASE_TONE[row.pha]}`}
      title={`${PHASE_VI[row.pha]} · ${row.soNen} nến W1${row.phaTam && row.phaTam !== row.pha ? ` · tuần đang chạy tạm ${row.phaTam}` : ""}${row.batThuong ? " · có chuyển pha bất thường" : ""}`} data-testid="cong0-phase">
      {row.pha}{row.batThuong && <span className="text-rose-400">!</span>}
    </span>
  );
}

/** Mũi tên Tháng · Tuần · Ngày (+ nhãn ngắn, mục 7A.7). Thiếu 23 tháng dữ liệu: "Chưa đủ dữ liệu" — mã vẫn nằm trong danh sách. */
export function FrameArrows({ row, withLabel = false }: { row: Cong0SummaryRow | undefined; withLabel?: boolean }) {
  if (!row) return <span className="text-slate-600">—</span>;
  const a = (t: string | null) => (t ? ARROW[t] : "·");
  const code = row.khung.dongThuan as AgreeCode;
  return (
    <span className="inline-flex flex-col" title={`Tháng · Tuần · Ngày: ${AGREE_VI[code] ?? code} (chỉ mô tả cho tới khi qua H-MTF)`} data-testid="cong0-frames">
      <span className="font-mono">{a(row.khung.m)}{a(row.khung.w)}{a(row.khung.d)}</span>
      {withLabel && <span className="text-[11px] text-slate-400 whitespace-nowrap">{AGREE_SHORT_VI[code] ?? code}</span>}
    </span>
  );
}

/** Tháng và Tuần cùng TĂNG (giao diện mẫu v0.4: "chỉ tô nổi mã có Tháng và Tuần cùng tăng") — nút "Đồng thuận khung" ở phần 2 (chỉ tô nổi). */
export const isFrameAgree = (row: Cong0SummaryRow | undefined) => row?.khung.m === "TANG" && row?.khung.w === "TANG";

export function ZoneTag({ row }: { row: Cong0SummaryRow | undefined }) {
  if (!row?.vung) return null;
  return <span className="block text-[11px] text-slate-400" data-testid="cong0-zone">vùng {ZONE_VI[row.vung.muc]} {row.vung.doSau.toFixed(1)} ATR · {row.vung.tuoi}p{row.vung.tam ? " · gốc tạm" : ""}</span>;
}

/** Ô "Pha v0.4" ở phần 2: chip pha + nhãn kết nối với bộ lọc đang xem. */
export function Cong0JoinCell({ filter, row, filterAsOf }: { filter: FilterKey; row: Cong0SummaryRow | undefined; filterAsOf?: string | null }) {
  const j = joinLabel(filter, toPart1Row(row), true, filterAsOf);
  return (
    <span className="inline-flex flex-col gap-0.5">
      <span className="inline-flex items-center gap-1"><PhaseChip row={row} />{j.label && <JoinBadge label={j.label} reason={j.reason} />}{row && <FrameArrows row={row} />}</span>
      <ZoneTag row={row} />
    </span>
  );
}

export function JoinBadge({ label, reason }: { label: JoinLabel; reason?: string | null }) {
  return <span className={`text-[11px] px-1.5 py-0.5 rounded-full border font-bold ${JOIN_TONE[label]}`} title={`${JOIN_VI[label]}${reason ? `: ${reason}` : ""} (chỉ mô tả)`} data-testid="cong0-join">{JOIN_VI[label]}</span>;
}

/** Nút "Thuận pha v0.4": làm nổi mã có nhãn Hợp lưu hoặc Thuận pha (mã Lệch luôn bị làm mờ, Q-17); không ẩn mã nào. */
export function PhaseAlignToggle({ on, onChange, count }: { on: boolean; onChange: (v: boolean) => void; count?: number }) {
  return (
    <button type="button" onClick={() => onChange(!on)} aria-pressed={on} data-testid="cong0-align-toggle"
      title="Làm nổi mã Hợp lưu hoặc Thuận pha theo Cổng 0 v0.4. Mã Lệch luôn được làm mờ, không bị ẩn (Q-17; chỉ mô tả)"
      className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border transition ${on ? "text-teal-300 border-teal-400/40 bg-teal-500/10" : "text-slate-400 border-slate-700/60"}`}>
      <Compass className="w-3 h-3" /> Thuận pha v0.4{count != null ? ` · ${count}` : ""}
    </button>
  );
}

/** Nút "Đồng thuận khung" (mục 7A.7, giao diện mẫu): tô nổi mã có Tháng và Tuần cùng tăng; không ẩn mã nào, không đổi mức phù hợp. */
export function FrameAgreeToggle({ on, onChange, count }: { on: boolean; onChange: (v: boolean) => void; count?: number }) {
  return (
    <button type="button" onClick={() => onChange(!on)} aria-pressed={on} data-testid="cong0-agree-toggle"
      title="Tô nổi mã có khung Tháng và Tuần cùng tăng (Cổng 0 v0.4). Không ẩn mã khác; chỉ mô tả cho tới khi qua H-MTF"
      className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border transition ${on ? "text-teal-300 border-teal-400/40 bg-teal-500/10" : "text-slate-400 border-slate-700/60"}`}>
      <Layers className="w-3 h-3" /> Đồng thuận khung{count != null ? ` · ${count}` : ""}
    </button>
  );
}

export const cong0JoinOf = (filter: FilterKey, row: Cong0SummaryRow | undefined, filterAsOf?: string | null) => joinLabel(filter, toPart1Row(row), true, filterAsOf).label;

/**
 * Lớp CSS của dòng phần 2. Mã Lệch LUÔN được làm mờ, kể cả khi chưa bật nút (Q-17, đã chốt 11/12/2026) — chỉ làm mờ, không ẩn.
 * Tô nổi khi: phần 1 đang chọn một pha (mã ở pha đó), hoặc bật "Thuận pha v0.4" (Hợp lưu / Thuận pha), hoặc bật "Đồng thuận khung".
 */
export const cong0RowClass = (on: boolean, label: JoinLabel | null, focusPhase?: string | null, rowPhase?: string | null, agreeOn = false, agree = false) => {
  const dim = label === "LECH" ? "opacity-50" : "";
  const hl = focusPhase
    ? (rowPhase === focusPhase ? "shadow-[inset_2px_0_0_rgba(45,212,191,0.9)] bg-teal-500/5" : "")
    : (on && (label === "HOP_LUU" || label === "THUAN_PHA")) || (agreeOn && agree) ? "shadow-[inset_2px_0_0_rgba(45,212,191,0.7)]" : "";
  return [hl, dim].filter(Boolean).join(" ");
};

/** Gói dùng trong từng bảng phần 2: nhãn của từng mã, số mã thuận pha, lớp dòng. */
export function useCong0Join(filter: FilterKey, byTicker: Map<string, Cong0SummaryRow>, tickers: readonly string[], filterAsOf?: string | null) {
  const f = useCong0Focus();
  const labels = new Map(tickers.map((t) => [t, cong0JoinOf(filter, byTicker.get(t), filterAsOf)] as const));
  const count = [...labels.values()].filter((l) => l === "HOP_LUU" || l === "THUAN_PHA").length;
  const agreeCount = tickers.filter((t) => isFrameAgree(byTicker.get(t))).length;
  const rowClass = (on: boolean, t: string, agreeOn = false) => cong0RowClass(on, labels.get(t) ?? null, f.phase, byTicker.get(t)?.pha ?? null, agreeOn, isFrameAgree(byTicker.get(t)));
  return { labels, count, agreeCount, rowClass, focus: f };
}
