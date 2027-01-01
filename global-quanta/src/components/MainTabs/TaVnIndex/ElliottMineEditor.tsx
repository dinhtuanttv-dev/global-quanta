// EW-57 — bảng chỉnh "Cách đếm của tôi" bản 2: loại cấu trúc, bậc, dạng, danh sách điểm, kiểm luật ngay khi sửa, mốc sai hiện tại.
// Điểm đặt bằng cú bấm lên biểu đồ hoặc kéo trực tiếp (TVChartPanel); tệp này chỉ hiển thị và phát thay đổi.
import { useEffect, useRef, useState } from "react";
import { Check, MousePointerClick, Plus, Redo2, Save, Trash2, Undo2, X } from "lucide-react";
import { checkMine, MINE_KINDS, mineLevels, mineText, nextMineLabel, patternOf, withKind, type MineDraft, type MineKind } from "../../../lib/quant-core/elliott/mineCount";
import { PATTERN_NAME, type PatternTag } from "../../../lib/quant-core/elliott/patterns";
import { blockingIssue } from "../../../lib/quant-core/elliott/userCount";
import { DEGREE_VI } from "../../../lib/quant-core/elliott/v4/panelModel";
import { DEGREE_ORDER, waveText } from "../../../lib/quant-core/elliott/waveStyle";
import type { Degree, Token } from "../../../lib/quant-core/elliott/eval/gold";
import type { OhlcvBar } from "../../../lib/ta-command-center/types";

const fmt = (v: number) => Math.round(v).toLocaleString("vi-VN");

interface Props {
  draft: MineDraft; onChange: (d: MineDraft) => void; bars: OhlcvBar[];
  placing: number | null; onPlace: (k: number | null) => void;
  machine: MineDraft[];
  canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void;
  onSave: (meta: { note: string; confirm: boolean }) => void; onCancel: () => void;
  syncing: boolean; cloudOk: boolean | null;
}

export function ElliottMineEditor({ draft: d, onChange, bars, placing, onPlace, machine, canUndo, canRedo, onUndo, onRedo, onSave, onCancel, syncing, cloudOk }: Props) {
  const [note, setNote] = useState(""), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (placing != null) ref.current?.scrollIntoView?.({ block: "nearest" }); }, [placing]);
  const K = MINE_KINDS[d.kind], next = nextMineLabel(d), { errors, notes } = checkMine(d, bars), levels = mineLevels(d), blocked = d.points.length ? blockingIssue(d.points) : "Chưa có điểm nào.";
  const mark = (l: string) => (d.degree && l !== "0" ? waveText(d.degree, l as Token) : l);
  const sample = (x: Degree) => `${DEGREE_VI[x]} · ${waveText(x, (d.kind === "motive" ? "1" : d.kind === "wxy" ? "W" : "A") as Token)}`;
  return (
    <div ref={ref} className="ew57" data-testid="ew57-editor">
      <p className="ew57-head"><b>Chỉnh cách đếm</b><span className="ew2-dim">{syncing ? "đang lưu…" : cloudOk === false ? "chỉ lưu trên máy này" : cloudOk ? "đồng bộ tài khoản" : ""}</span></p>
      <div className="ew57-row" role="radiogroup" aria-label="Loại cấu trúc">
        {(Object.keys(MINE_KINDS) as MineKind[]).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={d.kind === k} className="ew57-chip" data-testid={`ew57-kind-${k}`} onClick={() => { if (k !== d.kind) { onPlace(null); onChange(withKind(d, k)); } }}>{MINE_KINDS[k].name}</button>
        ))}
      </div>
      <div className="ew57-row">
        <label>Bậc <select value={d.degree ?? ""} onChange={(e) => onChange({ ...d, degree: (e.target.value || null) as Degree | null })} data-testid="ew57-degree">
          <option value="">Chưa chọn</option>{DEGREE_ORDER.map((x) => <option key={x} value={x}>{sample(x)}</option>)}
        </select></label>
        <label>Dạng <select value={d.pattern ?? ""} onChange={(e) => onChange({ ...d, pattern: (e.target.value || null) as PatternTag | null })} data-testid="ew57-pattern">
          <option value="">{d.kind === "motive" || d.kind === "abc" ? "Chưa xác định" : `Tự nhận: ${PATTERN_NAME[patternOf({ ...d, pattern: null })!]}`}</option>{K.patterns.map((t) => <option key={t} value={t}>{PATTERN_NAME[t]}</option>)}
        </select></label>
      </div>
      {!d.points.length && machine.length > 0 && (
        <div className="ew57-row" data-testid="ew57-machine"><span className="ew2-dim">Lấy từ cách đếm của máy:</span>
          {machine.map((m) => <button key={`${m.degree}${m.points[0].date}`} type="button" className="ew57-chip" data-testid={`ew57-from-${m.degree}`} onClick={() => onChange(m)} title={`${DEGREE_VI[m.degree!]}: ${m.pattern ? PATTERN_NAME[m.pattern] : MINE_KINDS[m.kind].name}`}>{DEGREE_VI[m.degree!]} {mineText(m)}</button>)}
        </div>
      )}
      {placing != null && <p data-testid="ew57-placing">Bấm lên biểu đồ để đặt điểm <b>{mark(d.points[placing]?.label ?? next ?? "")}</b>. Điểm tự bám đỉnh hoặc đáy nến. <button type="button" className="underline" onClick={() => onPlace(null)}>Huỷ</button></p>}
      {d.points.length > 0 && (
        <table className="ew57-points"><tbody>
          {d.points.map((p, k) => (
            <tr key={k} aria-selected={placing === k} data-testid={`ew57-row-${k}`}>
              <th scope="row">{mark(p.label)}</th><td>{p.date.slice(0, 16).replace("T", " ")}</td><td className="ew57-num">{fmt(p.price)}</td>
              <td className="ew57-num">
                <button type="button" className="ew57-ico" onClick={() => onPlace(k)} aria-label={`Chọn lại điểm ${p.label}`} title="Chọn lại trên biểu đồ" data-testid={`ew57-place-${k}`}><MousePointerClick /></button>
                {k === d.points.length - 1 && <button type="button" className="ew57-ico" onClick={() => { onPlace(null); onChange({ ...d, points: d.points.slice(0, -1) }); }} aria-label={`Bỏ điểm ${p.label}`} title="Bỏ điểm cuối"><Trash2 /></button>}
              </td>
            </tr>
          ))}
        </tbody></table>
      )}
      <div className="ew57-row">
        {next && <button type="button" className="ew57-chip" onClick={() => onPlace(d.points.length)} data-testid="ew57-add"><Plus />Thêm điểm {mark(next)}</button>}
        <button type="button" className="ew57-ico" onClick={onUndo} disabled={!canUndo} aria-label="Hoàn tác" title="Hoàn tác" data-testid="ew57-undo"><Undo2 /></button>
        <button type="button" className="ew57-ico" onClick={onRedo} disabled={!canRedo} aria-label="Làm lại" title="Làm lại"><Redo2 /></button>
        {d.points.length > 0 && <span className="ew2-dim">Kéo điểm trên biểu đồ để dời.</span>}
      </div>
      {errors.length > 0 ? <ul className="ew57-bad" data-testid="ew57-errors">{errors.map((e) => <li key={e}>✕ {e}</li>)}</ul>
        : d.points.length > 2 && <p className="ew57-ok" data-testid="ew57-ok">✓ Chưa trái luật cứng nào kiểm được{next && d.points.length < (d.kind === "motive" || d.kind === "tri" ? 6 : 4) ? " (chưa đủ sóng)" : ""}.</p>}
      {notes.length > 0 && <ul className="ew2-dim ew57-notes" data-testid="ew57-notes">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      {levels.length > 0 && <ul className="ew57-notes" data-testid="ew57-levels">{levels.map((l) => <li key={l.text}>Sai nếu {l.touch ? "chạm" : l.closeOnly ? "đóng cửa vượt" : "vượt"} {fmt(l.price)}: {l.text}.</li>)}</ul>}
      <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} placeholder="Ghi chú" aria-label="Ghi chú" />
      <div className="ew57-row">
        <button type="button" className="ew57-chip" disabled={!!blocked} onClick={() => onSave({ note, confirm: false })} data-testid="ew57-save"><Save />Lưu</button>
        <button type="button" className="ew57-chip" disabled={!!blocked} onClick={() => onSave({ note, confirm: true })} data-testid="ew57-confirm"><Check />Lưu và xác nhận</button>
        <button type="button" className="ew57-chip" onClick={onCancel} data-testid="ew57-cancel"><X />Đóng</button>
        {blocked && d.points.length > 0 ? <span className="ew57-bad">{blocked}</span> : errors.length > 0 && <span className="ew2-dim">Vẫn lưu được, bản lưu mang dấu trái luật.</span>}
      </div>
    </div>
  );
}
