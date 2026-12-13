// Nhật ký (J4): nhập lệnh khớp từ CSV của công ty chứng khoán hoặc nhập tay; sửa giá cắt lỗ, thiết lập, ghi chú; xoá.
// Chưa đọc trực tiếp .xlsx: mở file bằng Excel và "Lưu thành CSV" (tránh thêm thư viện đọc Excel vào bản dựng).
import { useMemo, useState, type FormEvent } from "react";
import { journalApi, journalErrorText, type ImportResult } from "../../../services/journalApi";
import { FIELD_VI, FILL_FIELDS, REQUIRED_FIELDS, detectMapping, findHeaderRow, parseCsv, rowsToFills, type ColumnMapping, type FillField, type FillInput, type PriceUnit } from "../../../lib/quant-core/journal";
import type { Fill } from "../../../lib/quant-core/journal";
import { useEliteDecision } from "../../../hooks/elite10/useEliteCenter";
import { sortedPicks } from "../center/evidenceRoom/PortfolioRail";
import { fmtDateVi, fmtVnd, numVN } from "./useJournal";

const input = "min-h-[30px] rounded border border-white/15 bg-black/30 px-2 text-[12px] text-slate-100 placeholder:text-slate-500 focus:border-white/40 focus:outline-none";
const btn = "min-h-[30px] rounded border border-white/20 px-3 text-[12px] font-semibold text-slate-100 hover:border-white/40 disabled:opacity-50";
const MAX_FILE = 5 * 1024 * 1024;
const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

function ImportSummary({ r }: { r: ImportResult }) {
  return (
    <p className="text-[12px] text-slate-300" data-testid="journal-import-result">
      Đã thêm {r.added} lệnh{r.duplicates ? `, bỏ qua ${r.duplicates} lệnh trùng` : ""}{r.rejectedCount ? `, từ chối ${r.rejectedCount} lệnh (${r.rejected.slice(0, 3).map((x) => `dòng ${x.index + 1}: ${x.reason}`).join("; ")})` : ""}.
    </p>
  );
}

function CsvImport({ onImported }: { onImported: () => void }) {
  const [rows, setRows] = useState<string[][] | null>(null);
  const [name, setName] = useState("");
  const [header, setHeader] = useState(0);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [unit, setUnit] = useState<PriceUnit>("auto");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  const onFile = async (file: File | undefined) => {
    setErr(null); setResult(null);
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) { setErr("Chưa đọc trực tiếp file Excel. Mở bằng Excel rồi chọn Lưu thành CSV (UTF-8)."); return; }
    if (file.size > MAX_FILE) { setErr("File lớn hơn 5 MB."); return; }
    const parsed = parseCsv(await file.text());
    if (!parsed.length) { setErr("File trống."); return; }
    const h = findHeaderRow(parsed);
    setRows(parsed); setName(file.name); setHeader(h); setMapping(detectMapping(parsed[h] ?? []));
  };
  const out = useMemo(() => (rows ? rowsToFills(rows, header, mapping, { priceUnit: unit }) : null), [rows, header, mapping, unit]);
  const headers = rows?.[header] ?? [];

  const doImport = async () => {
    if (!out?.fills.length) return;
    setBusy(true); setErr(null);
    try { setResult(await journalApi.importFills(out.fills)); setRows(null); onImported(); } catch (e) { setErr(journalErrorText(e)); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-2 rounded-lg border border-white/10 p-3" data-testid="journal-csv">
      <p className="text-[13px] font-semibold text-slate-100">Nhập sổ lệnh từ file CSV</p>
      <p className="text-[12px] text-slate-400">Xuất "Sổ lệnh" hoặc "Lịch sử khớp lệnh" từ công ty chứng khoán, lưu thành CSV. Lệnh trùng (cùng mã, ngày, chiều, giá, khối lượng, số hiệu lệnh) tự bỏ qua.</p>
      <input type="file" accept=".csv,.txt,text/csv" onChange={(e) => void onFile(e.target.files?.[0])} className="text-[12px] text-slate-300" data-testid="journal-csv-file" aria-label="Chọn file CSV" />
      {rows && (
        <div className="space-y-2">
          <p className="text-[12px] text-slate-300">{name}: {rows.length} dòng, dòng tiêu đề số {header + 1}.</p>
          <div className="flex flex-wrap gap-2">
            {FILL_FIELDS.map((f: FillField) => (
              <label key={f} className="flex flex-col text-[11px] text-slate-400">{FIELD_VI[f]}{REQUIRED_FIELDS.includes(f) ? " *" : ""}
                <select className={input} value={mapping[f] ?? ""} onChange={(e) => setMapping({ ...mapping, [f]: e.target.value === "" ? undefined : Number(e.target.value) })} data-testid={`journal-map-${f}`}>
                  <option value="">(không có)</option>
                  {headers.map((h, i) => <option key={i} value={i}>{h || `Cột ${i + 1}`}</option>)}
                </select>
              </label>
            ))}
            <label className="flex flex-col text-[11px] text-slate-400">Đơn vị giá
              <select className={input} value={String(unit)} onChange={(e) => setUnit(e.target.value === "auto" ? "auto" : (Number(e.target.value) as 1 | 1000))} data-testid="journal-price-unit">
                <option value="auto">Tự nhận</option>
                <option value="1">Đồng (95.500)</option>
                <option value="1000">Nghìn đồng (95,5)</option>
              </select>
            </label>
          </div>
          {out && (
            <div className="space-y-1 text-[12px] text-slate-300">
              <p data-testid="journal-csv-preview">Đọc được {out.fills.length} lệnh{out.priceFactor === 1000 ? " (giá đã nhân 1.000)" : ""}; {out.errors.length} dòng lỗi.</p>
              {out.errors.slice(0, 5).map((e) => <p key={e.row} className="text-rose-300">Dòng {e.row}: {e.reason}</p>)}
              {out.fills.slice(0, 3).map((f, i) => <p key={i} className="font-mono text-slate-400">{f.date} {f.side === "B" ? "Mua" : "Bán"} {f.ticker} {f.qty.toLocaleString("vi-VN")} × {fmtVnd(f.price)}</p>)}
            </div>
          )}
          <button type="button" className={btn} disabled={busy || !out?.fills.length} onClick={() => void doImport()} data-testid="journal-csv-import">{busy ? "Đang lưu…" : `Lưu ${out?.fills.length ?? 0} lệnh`}</button>
        </div>
      )}
      {err && <p className="text-[12px] text-rose-300" role="alert">{err}</p>}
      {result && <ImportSummary r={result} />}
    </div>
  );
}

function ManualFill({ onSaved, stopHint }: { onSaved: () => void; stopHint: (ticker: string) => number | null }) {
  const [f, setF] = useState({ ticker: "", side: "B" as "B" | "S", date: today(), time: "", qty: "", price: "", fee: "", stop: "", setup: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const hint = f.side === "B" ? stopHint(f.ticker.trim().toUpperCase()) : null;
  const n = numVN;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const fill: FillInput = { ticker: f.ticker.trim().toUpperCase(), side: f.side, date: f.date, time: f.time.trim() || null, qty: Number(n(f.qty)), price: Number(n(f.price)),
      fee: n(f.fee), tax: null, stop: n(f.stop), setup: f.setup.trim() || null, note: f.note.trim() || null, source: "manual" };
    setBusy(true); setMsg(null);
    try {
      const r = await journalApi.importFills([fill]);
      setMsg(r.added ? "Đã lưu lệnh." : r.duplicates ? "Đã có lệnh giống hệt (cùng ngày, mã, chiều, khối lượng, giá, giờ). Nếu là lệnh khác, nhập giờ khớp." : r.rejected[0]?.reason ?? "Không lưu được.");
      if (r.added) { setF({ ...f, ticker: "", time: "", qty: "", price: "", fee: "", stop: "", note: "" }); onSaved(); }
    } catch (e2) { setMsg(journalErrorText(e2)); } finally { setBusy(false); }
  };
  const field = (k: keyof typeof f, label: string, props: Record<string, unknown> = {}) => (
    <label className="flex flex-col text-[11px] text-slate-400">{label}
      <input className={input} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} data-testid={`journal-manual-${k}`} {...props} />
    </label>
  );
  return (
    <form onSubmit={submit} className="space-y-2 rounded-lg border border-white/10 p-3" data-testid="journal-manual">
      <p className="text-[13px] font-semibold text-slate-100">Nhập tay một lệnh khớp</p>
      <div className="flex flex-wrap gap-2">
        {field("ticker", "Mã", { maxLength: 10, placeholder: "FPT" })}
        <label className="flex flex-col text-[11px] text-slate-400">Chiều
          <select className={input} value={f.side} onChange={(e) => setF({ ...f, side: e.target.value as "B" | "S" })} data-testid="journal-manual-side">
            <option value="B">Mua</option><option value="S">Bán</option>
          </select>
        </label>
        {field("date", "Ngày", { type: "date" })}
        {field("time", "Giờ khớp (nếu có)", { type: "time", step: 1 })}
        {field("qty", "Khối lượng", { inputMode: "numeric" })}
        {field("price", "Giá khớp (đồng)", { inputMode: "decimal", placeholder: "95500" })}
        {field("fee", "Phí (đồng, nếu biết)", { inputMode: "decimal" })}
        {f.side === "B" && field("stop", "Giá cắt lỗ (đồng)", { inputMode: "decimal" })}
        {field("setup", "Thiết lập", { maxLength: 60, placeholder: "Nền giá, bứt phá…" })}
        {field("note", "Ghi chú", { maxLength: 500 })}
      </div>
      {hint != null && !f.stop && (
        <p className="text-[12px] text-slate-400" data-testid="journal-stop-hint">Elite HL hôm nay đặt cắt lỗ {f.ticker.toUpperCase()} ở {fmtVnd(hint)}.{" "}
          <button type="button" className="underline hover:text-slate-200" onClick={() => setF({ ...f, stop: String(hint) })}>Dùng giá này</button>
        </p>
      )}
      <div className="flex items-center gap-2">
        <button type="submit" className={btn} disabled={busy || !f.ticker || !f.qty || !f.price} data-testid="journal-manual-save">{busy ? "Đang lưu…" : "Lưu lệnh"}</button>
        {msg && <span className="text-[12px] text-slate-300" role="status">{msg}</span>}
      </div>
    </form>
  );
}

function FillRow({ fill, onChanged, stopHint }: { fill: Fill; onChanged: () => void; stopHint: (t: string) => number | null }) {
  const [edit, setEdit] = useState(false);
  const [stop, setStop] = useState(fill.stop != null ? String(fill.stop) : "");
  const [setup, setSetup] = useState(fill.setup ?? "");
  const [note, setNote] = useState(fill.note ?? "");
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setErr(null);
    const s = numVN(stop);
    try { await journalApi.updateFill(fill.id, { stop: s, setup: setup.trim() || null, note: note.trim() || null }); setEdit(false); onChanged(); } catch (e) { setErr(journalErrorText(e)); }
  };
  const remove = async () => {
    if (typeof window !== "undefined" && !window.confirm(`Xoá lệnh ${fill.side === "B" ? "mua" : "bán"} ${fill.ticker} ngày ${fmtDateVi(fill.date)}?`)) return;
    try { await journalApi.deleteFill(fill.id); onChanged(); } catch (e) { setErr(journalErrorText(e)); }
  };
  const hint = fill.side === "B" ? stopHint(fill.ticker) : null;
  return (
    <tr className="border-t border-white/5 align-top" data-testid="journal-fill-row">
      <td className="py-1 pr-2 font-mono">{fmtDateVi(fill.date)}</td>
      <td className="pr-2 font-semibold text-slate-100">{fill.ticker}</td>
      <td className="pr-2">{fill.side === "B" ? "Mua" : "Bán"}</td>
      <td className="pr-2 text-right font-mono">{fill.qty.toLocaleString("vi-VN")}</td>
      <td className="pr-2 text-right font-mono">{fmtVnd(fill.price)}</td>
      <td className="pr-2">
        {edit ? (
          <div className="flex flex-col gap-1">
            {fill.side === "B" && <input className={input} value={stop} onChange={(e) => setStop(e.target.value)} placeholder="Cắt lỗ (đồng)" aria-label="Giá cắt lỗ" data-testid="journal-edit-stop" />}
            {fill.side === "B" && hint != null && !stop && <button type="button" className="text-left text-[11px] text-slate-400 underline" onClick={() => setStop(String(hint))}>Cắt lỗ Elite HL: {fmtVnd(hint)}</button>}
            <input className={input} value={setup} onChange={(e) => setSetup(e.target.value)} placeholder="Thiết lập" aria-label="Thiết lập" />
            <input className={input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ghi chú" aria-label="Ghi chú" />
          </div>
        ) : (
          <span className="text-slate-400">{fill.side === "B" ? `Cắt lỗ ${fmtVnd(fill.stop)}` : ""}{fill.setup ? ` · ${fill.setup}` : ""}{fill.note ? ` · ${fill.note}` : ""}</span>
        )}
        {err && <p className="text-[11px] text-rose-300">{err}</p>}
      </td>
      <td className="whitespace-nowrap text-right">
        {edit ? (
          <>
            <button type="button" className="mr-2 text-slate-200 underline" onClick={() => void save()} data-testid="journal-edit-save">Lưu</button>
            <button type="button" className="text-slate-400 underline" onClick={() => setEdit(false)}>Huỷ</button>
          </>
        ) : (
          <>
            <button type="button" className="mr-2 text-slate-300 underline" onClick={() => setEdit(true)} data-testid="journal-edit">Sửa</button>
            <button type="button" className="text-rose-300 underline" onClick={() => void remove()} data-testid="journal-delete">Xoá</button>
          </>
        )}
      </td>
    </tr>
  );
}

export default function JournalFills({ fills, onChanged }: { fills: Fill[]; onChanged: () => void }) {
  const { data: decision } = useEliteDecision();
  const stops = useMemo(() => new Map(sortedPicks(decision).filter((p) => p.stop != null && p.stop > 0).map((p) => [p.ticker, p.stop as number])), [decision]);
  const stopHint = (t: string) => stops.get(t) ?? null;
  const [limit, setLimit] = useState(100);
  const sorted = useMemo(() => fills.slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.time ?? "").localeCompare(String(a.time ?? ""))), [fills]);
  return (
    <div className="space-y-3" data-testid="journal-fills">
      <div className="grid gap-3 lg:grid-cols-2">
        <CsvImport onImported={onChanged} />
        <ManualFill onSaved={onChanged} stopHint={stopHint} />
      </div>
      <div className="overflow-x-auto rounded-lg border border-white/10 p-2">
        <p className="mb-1 text-[13px] font-semibold text-slate-100">Sổ lệnh đã lưu ({fills.length})</p>
        {!fills.length ? <p className="text-[12px] text-slate-400">Chưa có lệnh nào. Nhập file CSV hoặc nhập tay ở trên.</p> : (
          <table className="w-full text-[12px] text-slate-300">
            <thead><tr className="text-left text-[11px] text-slate-500"><th>Ngày</th><th>Mã</th><th>Chiều</th><th className="text-right">KL</th><th className="text-right">Giá</th><th>Cắt lỗ · thiết lập · ghi chú</th><th /></tr></thead>
            <tbody>{sorted.slice(0, limit).map((f) => <FillRow key={f.id} fill={f} onChanged={onChanged} stopHint={stopHint} />)}</tbody>
          </table>
        )}
        {sorted.length > limit && <button type="button" className="mt-2 text-[12px] text-slate-300 underline" onClick={() => setLimit(limit + 200)}>Xem thêm</button>}
      </div>
    </div>
  );
}
