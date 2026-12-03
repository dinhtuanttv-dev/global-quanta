// Elliott Pro v4 · EW0 (03/12/2026): trang DUYỆT NHÃN CHUẨN VNINDEX (docs/elliott-pro-v4/02 §2.2).
//   Mở bằng ?tab=phan-tich-ky-thuat&elliottGold=1 — không vào menu, không đổi chart / panel đang có.
//   Chart nến (Tuần thang log / Ngày) từ lịch sử dài Gateway + nhãn sóng theo bậc; bảng sửa nhãn (lưu trên máy này),
//   kiểm luật cứng trực tiếp, xuất JSON để khoá bản duyệt. Engine KHÔNG đọc bản sửa trên máy.
import { useEffect, useMemo, useRef, useState } from "react";
import { CandlestickSeries, createChart, createSeriesMarkers, PriceScaleMode, type IChartApi, type ISeriesApi, type SeriesMarker, type Time } from "lightweight-charts-v5";
import goldDraft from "../../../../lib/quant-core/elliott/gold/vnindex.gold.json";
import { DEGREES, degreeNotation, goldRuleViolations, type Degree, type GoldFrame, type GoldSet, type Token } from "../../../../lib/quant-core/elliott/eval/gold";
import { useElliottHistory } from "../../../../hooks/useElliottHistory";

const STORE_KEY = "gq.elliott.goldReview.v1";
const TOKENS: Token[] = ["0", "1", "2", "3", "4", "5", "A", "B", "C", "D", "E", "W", "X", "Y"];
const CONF = ["high", "medium", "low"] as const;
const DEG_VI: Record<Degree, string> = { supercycle: "Supercycle", cycle: "Cycle", primary: "Primary", intermediate: "Intermediate", minor: "Minor", minute: "Minute", minuette: "Minuette" };
/** Màu theo bậc (bậc lớn sáng hơn); trung tính theo chuẩn QUANTA UI v2 — không dùng vàng (dành cho cảnh báo). */
const DEG_COLOR: Partial<Record<Degree, string>> = { cycle: "#f8fafc", primary: "#79a8ff", intermediate: "#6ee7b7", minor: "#cbd5e1", minute: "#94a3b8" };
const INPUT = "rounded px-1 py-0.5 text-[11px] text-slate-200 bg-[var(--q-surface-2)] border border-[var(--q-line-2)]";
const fmt = (v: number) => v.toLocaleString("vi-VN", { maximumFractionDigits: 1 });

const DRAFT = goldDraft as unknown as GoldSet;
type Frames = GoldSet["frames"];

function loadFrames(): Frames {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const v = raw ? JSON.parse(raw) : null;
    if (v?.base === DRAFT.version && v.frames?.W && v.frames?.D) return v.frames as Frames;
  } catch { /* bỏ qua */ }
  return structuredClone(DRAFT.frames);
}

function GoldChart({ frame, tf }: { frame: GoldFrame; tf: "W" | "D" }) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const series = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const markers = useRef<ReturnType<typeof createSeriesMarkers<Time>> | null>(null);
  const { data, error, isLoading } = useElliottHistory("VNINDEX", tf);

  useEffect(() => {
    if (!box.current) return;
    const c = createChart(box.current, {
      height: 420, layout: { background: { color: "transparent" }, textColor: "#94a3b8", fontSize: 11 },
      grid: { vertLines: { color: "rgba(255,255,255,0.04)" }, horzLines: { color: "rgba(255,255,255,0.04)" } },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.1)" }, timeScale: { borderColor: "rgba(255,255,255,0.1)" },
      localization: { priceFormatter: fmt },
    });
    const s = c.addSeries(CandlestickSeries, { upColor: "#34d399", downColor: "#fb7185", borderVisible: false, wickUpColor: "#34d399", wickDownColor: "#fb7185" });
    chart.current = c; series.current = s; markers.current = createSeriesMarkers(s, []);
    const ro = new ResizeObserver(() => c.applyOptions({ width: box.current?.clientWidth ?? 600 }));
    ro.observe(box.current);
    return () => { ro.disconnect(); c.remove(); chart.current = null; series.current = null; markers.current = null; };
  }, []);

  useEffect(() => {
    if (!series.current || !chart.current || !data) return;
    series.current.setData(data.bars.filter((b) => b.date >= (tf === "W" ? "2000-01-01" : "2019-06-01")).map((b) => ({ time: b.date as Time, open: b.open, high: b.high, low: b.low, close: b.close })));
    chart.current.priceScale("right").applyOptions({ mode: tf === "W" ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal });
    chart.current.timeScale().fitContent();
  }, [data, tf]);

  useEffect(() => {
    if (!markers.current) return;
    const known = new Set(data?.bars.map((b) => b.date) ?? []);
    const m: SeriesMarker<Time>[] = frame.pivots.filter((p) => known.has(p.date)).map((p) => {
      const top = [...p.labels].sort((a, b) => DEGREES.indexOf(a.degree) - DEGREES.indexOf(b.degree));
      return { time: p.date as Time, position: p.type === "H" ? "aboveBar" : "belowBar", shape: "circle", size: 0.6,
        color: DEG_COLOR[top[0].degree] ?? "#cbd5e1", text: top.map((l) => degreeNotation(l.degree, l.label) + (l.confidence === "low" ? "?" : "")).join(" ") };
    });
    markers.current.setMarkers(m);
  }, [frame, data]);

  return (
    <div>
      <div ref={box} data-testid="elliott-gold-chart" style={{ width: "100%", minHeight: 420 }} />
      {isLoading && <p className="text-[11px] text-slate-400">Đang tải lịch sử dài từ Gateway…</p>}
      {error && <p role="alert" className="text-[11px] text-rose-300">{error.message}</p>}
      {data && (
        <p className="text-[11px] text-slate-400" data-testid="elliott-gold-provenance">
          Nguồn: {data.sources.map((s) => `${s.source === "DNSE" ? "DNSE" : s.source.startsWith("VNDIRECT") ? "VNDirect" : s.source} ${s.from} → ${s.to}`).join(" · ")}
          {data.closeOnlyUntil && ` · tới ${data.closeOnlyUntil} nhiều phiên chỉ có một giá (khớp lệnh định kỳ)`}
          {data.stale && " · ⚠ đang dùng bản đã lưu (nguồn lỗi)"}
        </p>
      )}
    </div>
  );
}

export default function ElliottGoldReview() {
  const [tf, setTf] = useState<"W" | "D">("W");
  const [frames, setFrames] = useState<Frames>(loadFrames);
  const [copied, setCopied] = useState(false);
  const frame = frames[tf];
  const violations = useMemo(() => goldRuleViolations(frame), [frame]);
  const edited = JSON.stringify(frames) !== JSON.stringify(DRAFT.frames);

  useEffect(() => { try { localStorage.setItem(STORE_KEY, JSON.stringify({ base: DRAFT.version, frames })); } catch { /* đầy bộ nhớ */ } }, [frames]);

  const update = (fn: (f: GoldFrame) => GoldFrame) => setFrames((fs) => ({ ...fs, [tf]: fn(structuredClone(fs[tf])) }));
  const exportSet = (): GoldSet => ({ ...DRAFT, version: edited ? `${DRAFT.version}-review` : DRAFT.version, frames });
  const json = () => JSON.stringify(exportSet(), null, 2);
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([json()], { type: "application/json" }));
    a.download = "vnindex.gold.review.json"; a.click(); URL.revokeObjectURL(a.href);
  };
  const copy = async () => { try { await navigator.clipboard.writeText(json()); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); } };

  return (
    <section className="q-card p-3 space-y-2 mb-3" aria-label="Duyệt nhãn chuẩn Elliott" data-testid="elliott-gold-review">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-slate-100">Duyệt nhãn chuẩn Elliott · VNINDEX <span className="text-[11px] font-normal text-slate-400">({DRAFT.status === "draft" ? "bản nháp chờ duyệt" : "đã duyệt"} · {DRAFT.version})</span></h2>
        <div className="q-subtabs" role="tablist" aria-label="Khung">
          {(["W", "D"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tf === k} className="q-subtab" onClick={() => setTf(k)} data-testid={`elliott-gold-tf-${k}`}>{k === "W" ? "Tuần (2003 → nay)" : "Ngày (2020 → nay)"}</button>
          ))}
        </div>
      </header>
      <p className="text-[11px] text-slate-400 leading-relaxed">
        Nhãn ghi theo <b className="text-slate-200">bậc tuyệt đối</b>: Cycle I–V · Primary ①–⑤ / Ⓐ Ⓑ Ⓒ · Intermediate (1)–(5) / (A)(B)(C) · Minor 1–5 / A B C. Dấu "?" = độ tin cậy thấp.
        Bản sửa chỉ lưu trên máy này; bấm <b className="text-slate-200">Tải JSON</b> hoặc <b className="text-slate-200">Sao chép JSON</b> rồi gửi lại để khoá bản duyệt (mã băm). Engine không đọc bản sửa trên máy.
      </p>
      <GoldChart frame={frame} tf={tf} />
      <div className={`rounded-md px-2 py-1 text-[11px] ${violations.length ? "text-rose-300" : "text-emerald-300"}`} style={{ background: "var(--q-surface-2)" }} data-testid="elliott-gold-rules">
        {violations.length ? <>Vi phạm luật cứng ({violations.length}): {violations.join(" · ")}</> : "✓ Không vi phạm luật cứng (sóng 2 không vượt gốc · sóng 3 không ngắn nhất · sóng 4 không chồng sóng 1)"}
      </div>
      <div className="overflow-x-auto" style={{ maxHeight: 360 }}>
        <table className="w-full text-left text-[11px] border-collapse" data-testid="elliott-gold-table">
          <thead className="sticky top-0" style={{ background: "var(--q-surface)" }}>
            <tr className="text-slate-400"><th className="py-1">Ngày</th><th>Giá</th><th>Đỉnh/đáy</th><th>Nhãn (bậc · sóng · tin cậy)</th><th>Ghi chú</th><th /></tr>
          </thead>
          <tbody>
            {frame.pivots.map((p, i) => (
              <tr key={p.date} className="border-t align-top" style={{ borderColor: "var(--q-line)" }} data-testid="elliott-gold-row">
                <td className="py-1 font-mono text-slate-200">{p.date}</td>
                <td className="font-mono text-slate-200">{fmt(p.price)}</td>
                <td className="text-slate-300">{p.type === "H" ? "Đỉnh" : "Đáy"}</td>
                <td className="space-y-0.5">
                  {p.labels.map((l, j) => (
                    <div key={j} className="flex items-center gap-1">
                      <span className="w-12 text-right font-semibold" style={{ color: DEG_COLOR[l.degree] }}>{degreeNotation(l.degree, l.label)}</span>
                      <select aria-label="Bậc" value={l.degree} onChange={(e) => update((f) => { f.pivots[i].labels[j].degree = e.target.value as Degree; return f; })} className={INPUT}>
                        {DEGREES.map((d) => <option key={d} value={d}>{DEG_VI[d]}</option>)}
                      </select>
                      <select aria-label="Sóng" value={l.label} onChange={(e) => update((f) => { f.pivots[i].labels[j].label = e.target.value as Token; return f; })} className={INPUT}>
                        {TOKENS.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <select aria-label="Tin cậy" value={l.confidence ?? "medium"} onChange={(e) => update((f) => { f.pivots[i].labels[j].confidence = e.target.value as (typeof CONF)[number]; return f; })} className={INPUT}>
                        {CONF.map((c) => <option key={c} value={c}>{c === "high" ? "cao" : c === "medium" ? "vừa" : "thấp"}</option>)}
                      </select>
                      <button type="button" className="text-slate-500 hover:text-rose-300" aria-label="Xoá nhãn" onClick={() => update((f) => { f.pivots[i].labels.splice(j, 1); return f; })}>✕</button>
                    </div>
                  ))}
                  <button type="button" className="text-slate-400 hover:text-slate-100" onClick={() => update((f) => { f.pivots[i].labels.push({ degree: "minor", label: "1", confidence: "medium" }); return f; })}>+ nhãn</button>
                </td>
                <td><input aria-label="Ghi chú" className={`${INPUT} w-full`} value={p.note ?? ""} onChange={(e) => update((f) => { f.pivots[i].note = e.target.value || undefined; return f; })} /></td>
                <td><button type="button" className="text-slate-500 hover:text-rose-300" aria-label={`Xoá pivot ${p.date}`} onClick={() => update((f) => { f.pivots.splice(i, 1); return f; })}>Xoá</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <AddPivot tf={tf} onAdd={(p) => update((f) => { f.pivots = [...f.pivots.filter((x) => x.date !== p.date), p].sort((a, b) => a.date.localeCompare(b.date)); return f; })} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="ws-btn" onClick={download} data-testid="elliott-gold-download">Tải JSON</button>
        <button type="button" className="ws-btn" onClick={() => void copy()} data-testid="elliott-gold-copy">{copied ? "Đã sao chép" : "Sao chép JSON"}</button>
        <button type="button" className="ws-btn" disabled={!edited} onClick={() => setFrames(structuredClone(DRAFT.frames))} data-testid="elliott-gold-reset">Khôi phục bản nháp gốc</button>
        <span className="text-[11px] text-slate-400">{edited ? "Có chỉnh sửa chưa gửi." : "Chưa chỉnh sửa."}</span>
      </div>
    </section>
  );
}

function AddPivot({ tf, onAdd }: { tf: "W" | "D"; onAdd: (p: GoldFrame["pivots"][number]) => void }) {
  const { data } = useElliottHistory("VNINDEX", tf);
  const [date, setDate] = useState("");
  const [type, setType] = useState<"H" | "L">("H");
  const bar = data?.bars.find((b) => b.date === date) ?? null;
  return (
    <form className="flex flex-wrap items-center gap-1 text-[11px] text-slate-400" onSubmit={(e) => { e.preventDefault(); if (bar) onAdd({ date, type, price: type === "H" ? bar.high : bar.low, labels: [{ degree: "minor", label: "1", confidence: "medium" }] }); }}>
      Thêm pivot: <input aria-label="Ngày pivot" className={INPUT} placeholder={tf === "W" ? "ngày phiên cuối tuần" : "YYYY-MM-DD"} value={date} onChange={(e) => setDate(e.target.value.trim())} />
      <select aria-label="Loại pivot" className={INPUT} value={type} onChange={(e) => setType(e.target.value as "H" | "L")}><option value="H">Đỉnh</option><option value="L">Đáy</option></select>
      <button type="submit" className="ws-btn" disabled={!bar}>Thêm{bar ? ` (${fmt(type === "H" ? bar.high : bar.low)})` : ""}</button>
      {date && !bar && <span>không có nến ngày này{tf === "W" ? " (khung Tuần dùng ngày phiên cuối tuần)" : ""}</span>}
    </form>
  );
}
