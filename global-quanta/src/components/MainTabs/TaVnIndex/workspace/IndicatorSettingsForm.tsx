"use client";
// R5 — chỉnh tham số chỉ báo ngay trong menu "Lớp & pane": chu kỳ, ngưỡng, kiểu tính, số nến profile, ngày neo AVWAP.
// Số nhập được kẹp trong miền hợp lệ (sanitizeIndicators) và chỉ áp khi rời ô / Enter (không lưu giá trị gõ dở).
import { useEffect, useState } from "react";
import { DEFAULT_INDICATORS, INDICATOR_LIMITS, isDefaultSection, sanitizeIndicators, type IndicatorSettings } from "./indicatorSettings";

export type Section = "rsi" | "macd" | "adx" | "bollinger" | "supertrend" | "vprofile" | "avwap" | "ma" | "stoch" | "stochRsi" | "atr" | "mfi"
  | "volMa" | "ichimoku" | "psar" | "cci" | "willr";
const SECTIONS: { id: Section; label: string }[] = [
  { id: "ma", label: "Đường TB" }, { id: "stoch", label: "Stoch" }, { id: "stochRsi", label: "Stoch RSI" }, { id: "atr", label: "ATR" }, { id: "mfi", label: "MFI" },
  { id: "rsi", label: "RSI" }, { id: "macd", label: "MACD" }, { id: "adx", label: "ADX" }, { id: "bollinger", label: "Bollinger" }, { id: "supertrend", label: "SuperTrend" }, { id: "vprofile", label: "Profile" }, { id: "avwap", label: "AVWAP" },
  // Pha B (03/12/2026)
  { id: "ichimoku", label: "Ichimoku" }, { id: "psar", label: "PSAR" }, { id: "cci", label: "CCI" }, { id: "willr", label: "Williams %R" }, { id: "volMa", label: "TB KL" },
];

function NumField({ label, value, range, onCommit, testid, step }: { step?: number; label: string; value: number; range: readonly [number, number]; onCommit: (v: number) => void; testid: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => { const n = Number(text); if (Number.isFinite(n) && n !== value) onCommit(n); else setText(String(value)); };
  return (
    <label className="flex items-center justify-between gap-2 text-[10px] text-slate-300">
      <span>{label} <span className="text-slate-500">({range[0]}–{range[1]})</span></span>
      <input type="number" inputMode={step ? "decimal" : "numeric"} step={step} min={range[0]} max={range[1]} value={text} data-testid={testid}
        onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }}
        className="w-16 rounded-md bg-slate-900 border border-slate-700 px-1.5 py-1 text-right font-mono text-slate-100 focus:outline-none focus:border-cyan-500" />
    </label>
  );
}

function Choice<T extends string>({ label, value, options, onChange, testid }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; testid: string }) {
  return (
    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-300" role="radiogroup" aria-label={label} data-testid={testid}>
      <span>{label}</span>
      <span className="flex gap-1">
        {options.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
            className={`ws-btn ws-btn-sm ${value === o.id ? "ws-btn-on" : ""}`}>{o.label}</button>
        ))}
      </span>
    </div>
  );
}

export default function IndicatorSettingsForm({ value, onChange, ticker, anchor, onPickAnchor, onClearAnchor, initial = null, only = false }: {
  value: IndicatorSettings; onChange: (next: IndicatorSettings) => void;
  ticker: string; anchor: string | null; onPickAnchor: () => void; onClearAnchor: () => void;
  /** TA-T5: mở sẵn mục này (nút ⚙ trên chú giải / hộp Chỉ báo); `only` = chỉ hiện mục đó, không hiện hàng nút mục. */
  initial?: Section | null; only?: boolean;
}) {
  const [open, setOpen] = useState<Section | null>(initial);
  useEffect(() => { if (initial) setOpen(initial); }, [initial]);
  const set = <K extends Exclude<Section, "avwap">>(k: K, patch: Partial<IndicatorSettings[K]>) => onChange(sanitizeIndicators({ ...value, [k]: { ...value[k], ...patch } }));
  const reset = (k: Exclude<Section, "avwap">) => onChange({ ...value, [k]: DEFAULT_INDICATORS[k] });
  const L = INDICATOR_LIMITS;
  const edited = (k: Section) => (k === "avwap" ? anchor != null : !isDefaultSection(value, k));
  return (
    <section aria-label="Tham số chỉ báo" data-testid="indicator-settings">
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <h3 className="text-[10px] font-bold uppercase tracking-wide text-slate-300">Tham số</h3>
        <span className="text-[10px] text-slate-500 truncate">Lưu theo tài khoản · ngày neo AVWAP theo mã</span>
      </div>
      {!only && <div className="flex flex-wrap gap-1">
        {SECTIONS.map((s) => (
          <button key={s.id} type="button" aria-expanded={open === s.id} data-testid={`settings-btn-${s.id}`} onClick={() => setOpen((o) => (o === s.id ? null : s.id))}
            className={`ws-btn ws-btn-sm ${open === s.id ? "ws-btn-on" : ""}`}>⚙ {s.label}{edited(s.id) && <span className="text-amber-300" title="Đã chỉnh khác mặc định"> •</span>}</button>
        ))}
      </div>}
      {open && (
        <div className="mt-2 space-y-1.5 rounded-lg border border-slate-700/60 bg-slate-950/60 p-2" data-testid={`settings-form-${open}`}>
          {open === "ma" && <>
            {([1, 2, 3, 4] as const).map((k) => (
              <div key={k} className="grid grid-cols-[1fr_auto] items-center gap-2">
                <NumField label={`Đường ${k} · chu kỳ`} value={value.ma[`p${k}`]} range={L.ma[`p${k}`]} onCommit={(v) => set("ma", { [`p${k}`]: v } as Partial<IndicatorSettings["ma"]>)} testid={`set-ma-p${k}`} />
                <Choice label="" value={value.ma[`t${k}`]} onChange={(v) => set("ma", { [`t${k}`]: v } as Partial<IndicatorSettings["ma"]>)} testid={`set-ma-t${k}`}
                  options={[{ id: "ema", label: "EMA" }, { id: "sma", label: "SMA" }, { id: "wma", label: "WMA" }]} />
              </div>
            ))}
            <p className="text-[11px] text-slate-500">Mặc định EMA 21 · EMA 50 · EMA 100 · SMA 200 (như trước). WMA = trung bình trọng số tuyến tính.</p>
          </>}
          {open === "stoch" && <>
            <NumField label="%K độ dài" value={value.stoch.length} range={L.stoch.length} onCommit={(v) => set("stoch", { length: v })} testid="set-stoch-length" />
            <NumField label="%K làm mượt" value={value.stoch.smoothK} range={L.stoch.smoothK} onCommit={(v) => set("stoch", { smoothK: v })} testid="set-stoch-smoothk" />
            <NumField label="%D làm mượt" value={value.stoch.smoothD} range={L.stoch.smoothD} onCommit={(v) => set("stoch", { smoothD: v })} testid="set-stoch-smoothd" />
            <NumField label="Ngưỡng trên" value={value.stoch.upper} range={L.stoch.upper} onCommit={(v) => set("stoch", { upper: v })} testid="set-stoch-upper" />
            <NumField label="Ngưỡng dưới" value={value.stoch.lower} range={L.stoch.lower} onCommit={(v) => set("stoch", { lower: v })} testid="set-stoch-lower" />
          </>}
          {open === "stochRsi" && <>
            <NumField label="RSI độ dài" value={value.stochRsi.rsiLength} range={L.stochRsi.rsiLength} onCommit={(v) => set("stochRsi", { rsiLength: v })} testid="set-srsi-rsi" />
            <NumField label="Stoch độ dài" value={value.stochRsi.stochLength} range={L.stochRsi.stochLength} onCommit={(v) => set("stochRsi", { stochLength: v })} testid="set-srsi-stoch" />
            <NumField label="%K làm mượt" value={value.stochRsi.smoothK} range={L.stochRsi.smoothK} onCommit={(v) => set("stochRsi", { smoothK: v })} testid="set-srsi-k" />
            <NumField label="%D làm mượt" value={value.stochRsi.smoothD} range={L.stochRsi.smoothD} onCommit={(v) => set("stochRsi", { smoothD: v })} testid="set-srsi-d" />
          </>}
          {open === "atr" && <NumField label="Chu kỳ (RMA)" value={value.atr.period} range={L.atr.period} onCommit={(v) => set("atr", { period: v })} testid="set-atr-period" />}
          {open === "mfi" && <>
            <NumField label="Chu kỳ" value={value.mfi.period} range={L.mfi.period} onCommit={(v) => set("mfi", { period: v })} testid="set-mfi-period" />
            <NumField label="Ngưỡng trên" value={value.mfi.upper} range={L.mfi.upper} onCommit={(v) => set("mfi", { upper: v })} testid="set-mfi-upper" />
            <NumField label="Ngưỡng dưới" value={value.mfi.lower} range={L.mfi.lower} onCommit={(v) => set("mfi", { lower: v })} testid="set-mfi-lower" />
          </>}
          {open === "volMa" && <NumField label="Chu kỳ (SMA khối lượng)" value={value.volMa.period} range={L.volMa.period} onCommit={(v) => set("volMa", { period: v })} testid="set-volma-period" />}
          {open === "ichimoku" && <>
            <NumField label="Tenkan" value={value.ichimoku.tenkan} range={L.ichimoku.tenkan} onCommit={(v) => set("ichimoku", { tenkan: v })} testid="set-ichi-tenkan" />
            <NumField label="Kijun" value={value.ichimoku.kijun} range={L.ichimoku.kijun} onCommit={(v) => set("ichimoku", { kijun: v })} testid="set-ichi-kijun" />
            <NumField label="Senkou B" value={value.ichimoku.senkouB} range={L.ichimoku.senkouB} onCommit={(v) => set("ichimoku", { senkouB: v })} testid="set-ichi-senkoub" />
            <NumField label="Dịch mây / Chikou" value={value.ichimoku.shift} range={L.ichimoku.shift} onCommit={(v) => set("ichimoku", { shift: v })} testid="set-ichi-shift" />
          </>}
          {open === "psar" && <>
            <NumField label="Bước (khởi đầu = mức tăng)" step={0.001} value={value.psar.step} range={L.psar.step} onCommit={(v) => set("psar", { step: v })} testid="set-psar-step" />
            <NumField label="Tối đa" step={0.01} value={value.psar.max} range={L.psar.max} onCommit={(v) => set("psar", { max: v })} testid="set-psar-max" />
            <p className="text-[10px] text-slate-500">Tối đa phải ≥ bước (sai -&gt; về 0,02 / 0,2).</p>
          </>}
          {open === "cci" && <NumField label="Chu kỳ" value={value.cci.period} range={L.cci.period} onCommit={(v) => set("cci", { period: v })} testid="set-cci-period" />}
          {open === "willr" && <NumField label="Chu kỳ" value={value.willr.period} range={L.willr.period} onCommit={(v) => set("willr", { period: v })} testid="set-willr-period" />}
          {open === "rsi" && <>
            <NumField label="Chu kỳ" value={value.rsi.period} range={L.rsi.period} onCommit={(v) => set("rsi", { period: v })} testid="set-rsi-period" />
            <NumField label="Ngưỡng trên" value={value.rsi.upper} range={L.rsi.upper} onCommit={(v) => set("rsi", { upper: v })} testid="set-rsi-upper" />
            <NumField label="Ngưỡng dưới" value={value.rsi.lower} range={L.rsi.lower} onCommit={(v) => set("rsi", { lower: v })} testid="set-rsi-lower" />
            <Choice label="Kiểu tính" value={value.rsi.method} onChange={(v) => set("rsi", { method: v })} testid="set-rsi-method"
              options={[{ id: "wilder", label: "Wilder (chuẩn)" }, { id: "cutler", label: "Cutler (SMA)" }]} />
          </>}
          {open === "macd" && <>
            <NumField label="EMA nhanh" value={value.macd.fast} range={L.macd.fast} onCommit={(v) => set("macd", { fast: v })} testid="set-macd-fast" />
            <NumField label="EMA chậm" value={value.macd.slow} range={L.macd.slow} onCommit={(v) => set("macd", { slow: v })} testid="set-macd-slow" />
            <NumField label="Signal" value={value.macd.signal} range={L.macd.signal} onCommit={(v) => set("macd", { signal: v })} testid="set-macd-signal" />
            <p className="text-[10px] text-slate-500">EMA nhanh phải ngắn hơn EMA chậm (sai -&gt; về 12/26).</p>
          </>}
          {open === "adx" && <>
            <NumField label="Chu kỳ" value={value.adx.period} range={L.adx.period} onCommit={(v) => set("adx", { period: v })} testid="set-adx-period" />
            <NumField label="Ngưỡng xu hướng" value={value.adx.threshold} range={L.adx.threshold} onCommit={(v) => set("adx", { threshold: v })} testid="set-adx-threshold" />
          </>}
          {open === "bollinger" && <>
            <NumField label="Chu kỳ" value={value.bollinger.period} range={L.bollinger.period} onCommit={(v) => set("bollinger", { period: v })} testid="set-bb-period" />
            <NumField label="Số độ lệch chuẩn" step={0.1} value={value.bollinger.mult} range={L.bollinger.mult} onCommit={(v) => set("bollinger", { mult: v })} testid="set-bb-mult" />
          </>}
          {open === "supertrend" && <>
            <NumField label="Chu kỳ ATR" value={value.supertrend.period} range={L.supertrend.period} onCommit={(v) => set("supertrend", { period: v })} testid="set-st-period" />
            <NumField label="Hệ số ATR" step={0.1} value={value.supertrend.mult} range={L.supertrend.mult} onCommit={(v) => set("supertrend", { mult: v })} testid="set-st-mult" />
          </>}
          {open === "vprofile" && <>
            <NumField label="Số nến (khung D/W/M)" value={value.vprofile.bars} range={L.vprofile.bars} onCommit={(v) => set("vprofile", { bars: v })} testid="set-vp-bars" />
            <Choice label="Phân bổ KL trong nến" value={value.vprofile.method} onChange={(v) => set("vprofile", { method: v })} testid="set-vp-method"
              options={[{ id: "triangular", label: "Tam giác" }, { id: "uniform", label: "Đều" }]} />
            <p className="text-[10px] text-slate-500">D/W/M là ước tính từ OHLCV; intraday dùng nến 1 phút theo phiên (không đổi).</p>
          </>}
          {open === "avwap" && <>
            <p className="text-[10px] text-slate-300" data-testid="set-avwap-state">{ticker}: {anchor ? <>neo tại <b className="font-mono">{anchor.slice(0, 16).replace("T", " ")}</b> (bạn chọn)</> : "tự động — đầu dải giao dịch gần nhất"}</p>
            <div className="flex flex-wrap gap-1">
              <button type="button" className="ws-btn ws-btn-sm" onClick={onPickAnchor} data-testid="set-avwap-pick">Bấm chọn trên chart</button>
              {anchor && <button type="button" className="ws-btn ws-btn-sm" onClick={onClearAnchor} data-testid="set-avwap-auto">Về tự động</button>}
            </div>
          </>}
          {open !== "avwap" && edited(open) && <button type="button" className="ws-btn ws-btn-sm" onClick={() => reset(open)} data-testid={`settings-reset-${open}`}>Mặc định</button>}
        </div>
      )}
    </section>
  );
}
