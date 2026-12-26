// T-231 S3 (FEATURE_PSV2_EW) — thẻ "Đếm sóng Elliott" trong Smart Note của mô hình Pattern Scanner v2.
// MÔ TẢ, CHƯA KIỂM ĐỊNH: chỉ giải thích hình dạng; tín hiệu / dừng lỗ / mục tiêu vẫn theo luật Pring (bảng phía dưới).
import { Check, X } from "lucide-react";
import type { NoteWaves } from "../../../../lib/ta-command-center/patternNotes/noteWaves";

export default function PatternWavesCard({ nw }: { nw: NoteWaves }) {
  const w = nw.waves;
  if (!w && !nw.mismatch) return null;
  if (!w) {
    return (
      <div className="rounded-md px-2 py-1.5 text-[11px] text-slate-300" style={{ border: "1px dashed var(--q-line-2)" }} data-testid="note-waves-mismatch">
        <p className="font-semibold text-slate-200">Đếm sóng Elliott: không khớp {nw.mismatch!.family}</p>
        <p className="text-slate-400">Yêu cầu chưa đạt:</p>
        <ul className="mt-0.5 space-y-0.5">
          {nw.mismatch!.failed.map((r) => (
            <li key={r.id} className="flex gap-1"><X className="w-3 h-3 mt-0.5 shrink-0 text-rose-300" aria-label="chưa đạt" /><span>{r.id === "diag-wedge" ? "Độ dài các sóng không theo dạng nêm (thu hẹp: 1 > 3 > 5 và 2 > 4; mở rộng: ngược lại)" : r.text}{r.page ? ` (tài liệu trang ${r.page})` : ""}</span></li>
          ))}
        </ul>
        <p className="mt-0.5 text-slate-500">Giữ nhãn Đỉnh/Đáy của mẫu cổ điển. Mô tả, chưa kiểm định.</p>
      </div>
    );
  }
  const seq = w.labels.filter(Boolean).join(" · ");
  return (
    <div className="rounded-md px-2 py-1.5 text-[11px] text-slate-300 space-y-1" style={{ border: "1px solid var(--q-line-2)", background: "var(--q-surface-2)" }} data-testid="note-waves">
      <p className="font-semibold text-slate-100">
        Đếm sóng Elliott · {w.name} <span className="font-normal text-slate-400">· mô tả, chưa kiểm định</span>
      </p>
      <p className="font-mono text-violet-200" data-testid="note-waves-seq">{seq}{w.pending ? " · E? (chưa hình thành)" : ""}</p>
      <p className="text-slate-400 leading-snug">{w.context}</p>
      {w.conflict && <p className="text-amber-300 leading-snug" data-testid="note-waves-conflict">⚠ {w.conflict}</p>}
      <ul className="space-y-0.5">
        {w.rules.filter((r) => r.ok !== null).map((r) => (
          <li key={r.id} className="flex gap-1">
            {r.ok ? <Check className="w-3 h-3 mt-0.5 shrink-0 text-emerald-300" aria-label="đạt" /> : <X className="w-3 h-3 mt-0.5 shrink-0 text-rose-300" aria-label="chưa đạt" />}
            <span>{r.text}{r.hard ? "" : " (hướng dẫn)"}{r.page ? ` · trang ${r.page}` : ""}</span>
          </li>
        ))}
      </ul>
      <p className="text-slate-300">
        {w.invalidation && <span data-testid="note-waves-invalid">{w.invalidation.label}</span>}
        {w.target && <span className="text-slate-400"> · {w.target.label}</span>}
      </p>
      {w.target == null && w.invalidation == null && <p className="text-slate-500">Chưa có mức tham chiếu.</p>}
      <p className="text-slate-500">Nguồn luật: tài liệu "Lý thuyết sóng Elliott" (Tài liệu dự án · Phòng họp AI). Tín hiệu, dừng lỗ và mục tiêu vẫn theo Pring.</p>
    </div>
  );
}
