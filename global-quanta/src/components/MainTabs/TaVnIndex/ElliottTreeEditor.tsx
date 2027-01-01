// EW-58 — bảng chỉnh "Cách đếm của tôi" nhiều bậc, và ba nút ẩn/hiện sóng tăng, sóng giảm, sóng con.
// Mỗi lúc chỉnh MỘT nhóm; cây nhóm ở trên cho biết đang ở đâu và nhóm nào trái luật.
import { useEffect, useRef, useState } from "react";
import { Check, CornerLeftUp, Eye, EyeOff, GitBranch, MousePointerClick, Plus, Redo2, Save, Trash2, Undo2, X } from "lucide-react";
import type { Degree, Token } from "../../../lib/quant-core/elliott/eval/gold";
import { MINE_KINDS, mineLevels, mineText, patternOf, type MineKind } from "../../../lib/quant-core/elliott/mineCount";
import { canDegree, checkTree, groupAt, groupName, isClosed, nextLabelAt, removeGroup, removeLast, setDegree, setKind, setPattern, splitLeg, subIndex, waveName, type MineTree } from "../../../lib/quant-core/elliott/mineTree";
import { PATTERN_NAME, type PatternTag } from "../../../lib/quant-core/elliott/patterns";
import { blockingIssue } from "../../../lib/quant-core/elliott/userCount";
import { DEGREE_VI } from "../../../lib/quant-core/elliott/v4/panelModel";
import { DEGREE_ORDER, waveText } from "../../../lib/quant-core/elliott/waveStyle";
import type { MineView } from "../../../lib/ta-command-center/chart/mineTreeScene";
import type { OhlcvBar } from "../../../lib/ta-command-center/types";

const fmt = (v: number) => Math.round(v).toLocaleString("vi-VN");

export function MineViewToggles({ view, onChange }: { view: MineView; onChange: (v: MineView) => void }) {
  const row: [keyof MineView, string][] = [["up", "Sóng tăng"], ["down", "Sóng giảm"], ["sub", "Sóng con"]];
  return (
    <span className="ew58-view" role="group" aria-label="Ẩn hoặc hiện phần của cách đếm">
      {row.map(([k, name]) => (
        <button key={k} type="button" aria-pressed={view[k]} data-dir={k} className="ew57-chip" data-testid={`ew58-view-${k}`} title={`${view[k] ? "Ẩn" : "Hiện"} ${name.toLowerCase()} trên biểu đồ`} onClick={() => onChange({ ...view, [k]: !view[k] })}>
          {view[k] ? <Eye /> : <EyeOff />}{name}
        </button>
      ))}
    </span>
  );
}

interface Props {
  tree: MineTree; sel: number; onSelect: (i: number) => void; onChange: (t: MineTree) => void; bars: OhlcvBar[];
  placing: number | null; onPlace: (k: number | null) => void; machine: MineTree[];
  canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void;
  onSave: (meta: { note: string; confirm: boolean }) => void; onCancel: () => void; syncing: boolean; cloudOk: boolean | null;
}

export function ElliottTreeEditor({ tree: t, sel, onSelect, onChange, bars, placing, onPlace, machine, canUndo, canRedo, onUndo, onRedo, onSave, onCancel, syncing, cloudOk }: Props) {
  const [note, setNote] = useState(""), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (placing != null) ref.current?.scrollIntoView?.({ block: "nearest" }); }, [placing]);
  const g = groupAt(t, sel), K = MINE_KINDS[g.kind], next = nextLabelAt(t, sel), checks = checkTree(t, bars), { errors, notes } = checks[sel], closed = isClosed(t, sel);
  const levels = mineLevels(g), blocked = t.points.length ? blockingIssue(t.points) : "Chưa có điểm nào.", bad = checks.some((c) => c.errors.length), parent = sel ? t.subs[sel - 1].parent : 0;
  const mark = (l: string) => (g.degree && l !== "0" ? waveText(g.degree, l as Token) : l), runLeg = g.points.length, canRun = g.points.length > 0 && !!next && /^[1-5A-EW-Z]$/.test(next);
  const go = (i: number) => { onPlace(null); onSelect(i); }, edit = (x: MineTree) => { onPlace(null); onChange(x); };
  const split = (leg: number) => { const r = splitLeg(t, sel, leg); if (r) { if (r.tree !== t) onChange(r.tree); go(r.index); } };
  const splitTitle = (leg: number) => (subIndex(t, sel, leg) ? `Mở sóng con của ${waveName(g, leg)}` : !g.degree ? "Chọn bậc trước khi chia nhỏ" : g.degree === DEGREE_ORDER[DEGREE_ORDER.length - 1] ? "Đã ở bậc nhỏ nhất" : `Chia nhỏ sóng ${waveName(g, leg)}`);
  const noSplit = (leg: number) => !subIndex(t, sel, leg) && (!g.degree || g.degree === DEGREE_ORDER[DEGREE_ORDER.length - 1]);
  const branch = (i: number, depth: number): React.ReactNode[] => [
    <li key={i} style={{ paddingLeft: depth * 14 }}><button type="button" aria-current={i === sel} className="ew57-chip" data-testid={`ew58-group-${i}`} onClick={() => go(i)}>{groupName(t, i)}: {mineText(groupAt(t, i))}{checks[i].errors.length > 0 && <span className="ew57-bad"> ✕ {checks[i].errors.length}</span>}</button></li>,
    ...t.subs.map((s, k) => ({ s, i: k + 1 })).filter((x) => x.s.parent === i).sort((a, b) => a.s.leg - b.s.leg).flatMap((x) => branch(x.i, depth + 1))];
  return (
    <div ref={ref} className="ew57" data-testid="ew58-editor">
      <p className="ew57-head"><b>Chỉnh cách đếm</b><span className="ew2-dim">{syncing ? "đang lưu…" : cloudOk === false ? "chỉ lưu trên máy này" : cloudOk ? "đồng bộ tài khoản" : ""}</span></p>
      {t.subs.length > 0 && <ul className="ew58-tree" aria-label="Các bậc của cách đếm" data-testid="ew58-tree">{branch(0, 0)}</ul>}
      {sel > 0 && (
        <div className="ew57-row">
          <b data-testid="ew58-here">Đang chỉnh {groupName(t, sel)}</b>
          <button type="button" className="ew57-chip" onClick={() => go(parent)} data-testid="ew58-up"><CornerLeftUp />Lên bậc trên</button>
          <button type="button" className="ew57-chip" onClick={() => { go(parent); onChange(removeGroup(t, sel)); }} data-testid="ew58-remove"><Trash2 />Xoá nhóm này</button>
        </div>
      )}
      <div className="ew57-row" role="radiogroup" aria-label="Loại cấu trúc">
        {(Object.keys(MINE_KINDS) as MineKind[]).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={g.kind === k} className="ew57-chip" data-testid={`ew57-kind-${k}`} onClick={() => { if (k !== g.kind) edit(setKind(t, sel, k)); }}>{MINE_KINDS[k].name}</button>
        ))}
      </div>
      <div className="ew57-row">
        {sel ? <span>Bậc {g.degree ? DEGREE_VI[g.degree] : "chưa chọn"} <span className="ew2-dim">(theo bậc của gốc)</span></span> : (
          <label>Bậc <select value={g.degree ?? ""} onChange={(e) => onChange(setDegree(t, (e.target.value || null) as Degree | null))} data-testid="ew57-degree">
            <option value="" disabled={t.subs.length > 0}>Chưa chọn</option>{DEGREE_ORDER.map((x) => <option key={x} value={x} disabled={!canDegree(t, x)}>{DEGREE_VI[x]} · {waveText(x, K.labels[1] as Token)}</option>)}
          </select></label>
        )}
        <label>Dạng <select value={g.pattern ?? ""} onChange={(e) => edit(setPattern(t, sel, (e.target.value || null) as PatternTag | null))} data-testid="ew57-pattern">
          <option value="">{g.kind === "motive" || g.kind === "abc" ? "Chưa xác định" : `Tự nhận: ${PATTERN_NAME[patternOf({ ...g, pattern: null })!]}`}</option>{K.patterns.map((x) => <option key={x} value={x}>{PATTERN_NAME[x]}</option>)}
        </select></label>
      </div>
      {!t.points.length && machine.length > 0 && (
        <div className="ew57-row" data-testid="ew57-machine"><span className="ew2-dim">Lấy từ cách đếm của máy, kèm sóng con:</span>
          {machine.map((m) => <button key={`${m.degree}${m.points[0].date}`} type="button" className="ew57-chip" data-testid={`ew57-from-${m.degree}`} onClick={() => edit(m)}>{DEGREE_VI[m.degree!]} {mineText(m)}{m.subs.length > 0 && ` (+${m.subs.length} nhóm)`}</button>)}
        </div>
      )}
      {placing != null && <p data-testid="ew57-placing">Bấm lên biểu đồ để đặt điểm <b>{mark(g.points[placing]?.label ?? next ?? "")}</b>. Điểm tự bám đỉnh hoặc đáy nến. <button type="button" className="underline" onClick={() => onPlace(null)}>Huỷ</button></p>}
      {g.points.length > 0 && (
        <table className="ew57-points"><tbody>
          {g.points.map((p, k) => {
            const shared = sel > 0 && (k === 0 || (closed && k === g.points.length - 1));
            return (
              <tr key={k} aria-selected={placing === k} data-testid={`ew57-row-${k}`}>
                <th scope="row">{mark(p.label)}</th><td className="ew58-date">{p.date.slice(0, 16).replace("T", " ")}{shared && <span className="ew58-shared">chung với bậc trên</span>}</td><td className="ew57-num">{fmt(p.price)}</td>
                <td className="ew57-num">
                  {k > 0 && <button type="button" className="ew57-ico" disabled={noSplit(k)} aria-pressed={subIndex(t, sel, k) > 0} onClick={() => split(k)} aria-label={splitTitle(k)} title={splitTitle(k)} data-testid={`ew58-split-${k}`}><GitBranch /></button>}
                  <button type="button" className="ew57-ico" onClick={() => onPlace(k)} aria-label={`Chọn lại điểm ${p.label}`} title="Chọn lại trên biểu đồ" data-testid={`ew57-place-${k}`}><MousePointerClick /></button>
                  {k === g.points.length - (closed ? 2 : 1) && (sel === 0 || k > 0) && <button type="button" className="ew57-ico" onClick={() => edit(removeLast(t, sel))} aria-label={`Bỏ điểm ${p.label}`} title="Bỏ điểm này"><Trash2 /></button>}
                </td>
              </tr>
            );
          })}
        </tbody></table>
      )}
      <div className="ew57-row">
        {next && <button type="button" className="ew57-chip" onClick={() => onPlace(g.points.length)} data-testid="ew57-add"><Plus />Thêm điểm {mark(next)}</button>}
        {canRun && <button type="button" className="ew57-chip" disabled={noSplit(runLeg)} title={splitTitle(runLeg)} onClick={() => split(runLeg)} data-testid="ew58-split-run"><GitBranch />{subIndex(t, sel, runLeg) ? "Mở" : "Chia nhỏ"} sóng {mark(next!)} {sel && t.subs[sel - 1] && groupAt(t, parent).points[t.subs[sel - 1].leg] ? "" : "đang chạy"}</button>}
        <button type="button" className="ew57-ico" onClick={onUndo} disabled={!canUndo} aria-label="Hoàn tác" title="Hoàn tác" data-testid="ew57-undo"><Undo2 /></button>
        <button type="button" className="ew57-ico" onClick={onRedo} disabled={!canRedo} aria-label="Làm lại" title="Làm lại"><Redo2 /></button>
        {g.points.length > 0 && <span className="ew2-dim">Kéo điểm trên biểu đồ để dời.</span>}
      </div>
      {errors.length > 0 ? <ul className="ew57-bad" data-testid="ew57-errors">{errors.map((e) => <li key={e}>✕ {e}</li>)}</ul>
        : g.points.length > 2 && <p className="ew57-ok" data-testid="ew57-ok">✓ Chưa trái luật cứng nào kiểm được{next && g.points.length < (g.kind === "motive" || g.kind === "tri" ? 6 : 4) ? " (chưa đủ sóng)" : ""}.</p>}
      {sel > 0 && !closed && next && <p className="ew2-dim" data-testid="ew58-open">{groupAt(t, parent).points[t.subs[sel - 1].leg] ? "Đặt các điểm bên trong; đủ sóng thì điểm cuối tự nối vào điểm của bậc trên." : "Sóng này đang chạy: khi bậc trên có điểm cuối, nhóm tự nối vào đó."}</p>}
      {notes.length > 0 && <ul className="ew2-dim ew57-notes" data-testid="ew57-notes">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      {levels.length > 0 && !(sel && groupAt(t, parent).points[t.subs[sel - 1].leg]) && <ul className="ew57-notes" data-testid="ew57-levels">{levels.map((l) => <li key={l.text}>Sai nếu {l.touch ? "chạm" : l.closeOnly ? "đóng cửa vượt" : "vượt"} {fmt(l.price)}: {l.text}.</li>)}</ul>}
      <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} placeholder="Ghi chú" aria-label="Ghi chú" />
      <div className="ew57-row">
        <button type="button" className="ew57-chip" disabled={!!blocked} onClick={() => onSave({ note, confirm: false })} data-testid="ew57-save"><Save />Lưu</button>
        <button type="button" className="ew57-chip" disabled={!!blocked} onClick={() => onSave({ note, confirm: true })} data-testid="ew57-confirm"><Check />Lưu và xác nhận</button>
        <button type="button" className="ew57-chip" onClick={onCancel} data-testid="ew57-cancel"><X />Đóng</button>
        {blocked && t.points.length > 0 ? <span className="ew57-bad">{blocked}</span> : bad && <span className="ew2-dim">Vẫn lưu được, bản lưu mang dấu trái luật.</span>}
      </div>
    </div>
  );
}
