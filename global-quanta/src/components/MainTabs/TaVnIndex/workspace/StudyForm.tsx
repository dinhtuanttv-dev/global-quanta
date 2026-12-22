"use client";
// T-147 (Chart Pro C4, cờ taMultiStudy) — mục "Bản thêm" trong hộp Chỉ báo: thêm nhiều bản của cùng chỉ báo (VD EMA 34 + EMA 89,
// RSI 7 + RSI 21), mỗi bản chu kỳ / màu riêng, tối đa 6 bản cho cả biểu đồ. Bản gốc (lớp) giữ nguyên, không đổi.
import { Plus, Trash2 } from "lucide-react";
import { ANCHOR_NAME, HAS_ANCHOR, MAX_STUDIES, NO_PERIOD, STUDY_BASE, STUDY_MULT, STUDY_PERIOD, addStudy, removeStudy, studyLabel, updateStudy, type Study, type StudyAnchor, type StudyMaKind, type StudyType } from "../../../../lib/ta-command-center/chart/studies";
import { PLOT_PALETTE } from "../../../../lib/ta-command-center/chart/plotStyles";

export default function StudyForm({ type, list, onChange }: { type: StudyType; list: Study[]; onChange: (next: Study[]) => void }) {
  const mine = list.filter((s) => s.type === type);
  const full = list.length >= MAX_STUDIES;
  const [lo, hi] = STUDY_PERIOD[type];
  return (
    <section className="ws-study-form" data-testid="study-form" aria-label="Bản thêm">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] text-slate-300 font-semibold">Bản thêm <span className="text-slate-500 font-normal">({list.length}/{MAX_STUDIES} cả biểu đồ)</span></p>
        <button type="button" className="ws-btn" disabled={full} onClick={() => onChange(addStudy(list, type))} data-testid="study-add"
          title={full ? `Đã đủ ${MAX_STUDIES} bản — xoá bớt để thêm` : "Thêm một bản với tham số riêng"}><Plus className="w-3.5 h-3.5" />Thêm bản</button>
      </div>
      {mine.length === 0 && <p className="text-[12px] text-slate-500 mt-1">{STUDY_BASE[type] ? "Chưa có bản thêm. Bản gốc ở trên giữ nguyên; mỗi bản thêm có chu kỳ và màu riêng." : "Chưa có bản nào — bấm “Thêm bản” để vẽ lên chart."}</p>}
      <ul className="mt-1 flex flex-col gap-1.5">
        {mine.map((s) => (
          <li key={s.id} className="ws-study-row" data-study={s.id}>
            <span className="ws-study-dot" style={{ background: s.color }} aria-hidden />
            <b className="text-[12px] text-slate-200 min-w-[84px]">{studyLabel(s)}</b>
            {type === "ma" && (
              <select aria-label="Kiểu trung bình" value={s.kind ?? "ema"} onChange={(e) => onChange(updateStudy(list, s.id, { kind: e.target.value as StudyMaKind }))} data-testid={`study-kind-${s.id}`}>
                <option value="ema">EMA</option><option value="sma">MA</option><option value="wma">WMA</option>
              </select>
            )}
            {!NO_PERIOD.includes(type) && <label className="text-[12px] text-slate-400">{type === "fractals" ? "Số nến mỗi bên" : "Chu kỳ"}
              <input type="number" min={lo} max={hi} step={1} value={s.period} aria-label={`Chu kỳ ${studyLabel(s)}`} data-testid={`study-period-${s.id}`}
                onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v >= lo) onChange(updateStudy(list, s.id, { period: v })); }} />
            </label>}
            {/* T-150 (C6): VWAP / Pivot chọn kỳ neo (Tự động = theo khung đang xem). */}
            {HAS_ANCHOR.includes(type) && (
              <select aria-label="Kỳ neo" value={s.anchor ?? "auto"} onChange={(e) => onChange(updateStudy(list, s.id, { anchor: e.target.value as StudyAnchor }))} data-testid={`study-anchor-${s.id}`}>
                {(Object.keys(ANCHOR_NAME) as StudyAnchor[]).map((a) => <option key={a} value={a}>{ANCHOR_NAME[a]}</option>)}
              </select>
            )}
            {(type === "bb" || type === "keltner") && (
              <label className="text-[12px] text-slate-400">Độ lệch
                <input type="number" min={STUDY_MULT[0]} max={STUDY_MULT[1]} step={0.1} value={s.mult ?? 2} aria-label="Hệ số độ lệch chuẩn" data-testid={`study-mult-${s.id}`}
                  onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v > 0) onChange(updateStudy(list, s.id, { mult: v })); }} />
              </label>
            )}
            <span className="ws-study-palette" role="group" aria-label="Màu">
              {PLOT_PALETTE.slice(0, 12).map((c) => (
                <button key={c} type="button" aria-label={`Màu ${c}`} aria-pressed={s.color.toUpperCase() === c.toUpperCase()} style={{ background: c }}
                  onClick={() => onChange(updateStudy(list, s.id, { color: c }))} data-color={c} />
              ))}
            </span>
            <button type="button" className="ws-btn" aria-label={`Xoá ${studyLabel(s)}`} title="Xoá bản" onClick={() => onChange(removeStudy(list, s.id))} data-testid={`study-remove-${s.id}`}><Trash2 className="w-3.5 h-3.5" /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}
