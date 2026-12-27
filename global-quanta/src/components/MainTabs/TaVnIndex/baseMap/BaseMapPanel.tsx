// Bảng "Nền giá" ở dock: 8 mục đọc theo số trên biểu đồ, cảnh báo dữ liệu, ghi chú khung, danh sách nền và tham số.
// Chỉ MÔ TẢ: quy tắc suy ra từ một ảnh mẫu, chưa kiểm định — không có câu nào khuyên mua hay bán.
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { DEFAULT_BM_PARAMS, BM_PARAMS, cleanBmParams, type BaseMapDocs, type BmParams } from "../../../../hooks/useBaseMap";
import { ruleNotes } from "../../../../lib/quant-core/base-map/frames";
import type { BaseMapDoc, BmBase } from "../../../../lib/quant-core/base-map/types";
import type { Stage4 } from "../../../../lib/quant-core/mtf3/structure";
import { earningsView, type KqkdEarnings } from "../../../../lib/kqkd-base-map/earningsFromKqkd";
import type { BmLayerKey, BmLayers } from "../../../../lib/ta-command-center/chart/baseMapScene";
import type { Timeframe } from "../../../../lib/ta-command-center/TimeframeController";
import { MissingNote, QaBlock, SmallTable, dateVi, numVi, pctVi, useCollapsed } from "../shared/analysisUi";
import BaseMapLayerChips from "./BaseMapLayerChips";
import { bmAlertDraft, type BmAlerts } from "./bmAlerts";
import "./baseMap.css";

export interface BaseMapPanelProps {
  /** Phần đứng ngay dưới tiêu đề (thang 4 bước, Của bạn). */ lead?: ReactNode;
  /** Bố cục mới (T-262): gập phần chi tiết và phần cài đặt; `foot` đứng cuối bảng. */ folded?: boolean; /** Bảng có Cuộc đua hai mốc (T-270): nói rõ cột mốc tính cả sau khi giá đã giảm sâu. */ raced?: boolean; foot?: ReactNode;
  symbol: string; timeframe: Timeframe; docs: BaseMapDocs | null; error?: string | null;
  layers: BmLayers; onToggleLayer: (key: BmLayerKey, on: boolean) => void;
  params: BmParams; onParamsChange: (next: BmParams) => void;
  earnings?: KqkdEarnings | null; replaying?: boolean; /** Nút chọn nguồn giai đoạn. */ stageSwitch?: ReactNode; /** Lớp Cấu trúc MTF cũng đang bật. */ besideStructure?: boolean; onJumpDate?: (date: string) => void;
  /** Số lẻ của giá, cùng quy tắc với biểu đồ (50 nến cuối); bỏ trống = theo giá đóng cửa cuối. */ digits?: 0 | 2;
  alerts?: BmAlerts; /** Có khi trục giá chưa phải log. */ onSuggestLog?: () => void; /** Đưa nút lớp, nguồn giai đoạn và tham số về mặc định. */ onReset?: () => void; customized?: boolean;
}
const STAGE_TEXT: Record<Stage4, string> = { S1: "Giai đoạn 1 · tích lũy", S2: "Giai đoạn 2 · tăng", S3: "Giai đoạn 3 · phân phối", S4: "Giai đoạn 4 · giảm", NA: "Chưa xác định" };
const TF_TEXT: Record<Timeframe, string> = { "1m": "1 phút", "5m": "5 phút", "15m": "15 phút", "1H": "1 giờ", "4H": "4 giờ", D: "Ngày", W: "Tuần", M: "Tháng" };
const MAX_ROWS = 12;
const GRAVE: ReadonlySet<string> = new Set(["BASIS_UNKNOWN", "PRICE_GAP", "BAD_BARS", "UNSORTED"]);
/** Số lẻ của giá, cùng cách với biểu đồ: cổ phiếu tính bằng đồng không có số lẻ, chỉ số và mã ngoại có hai. */
const digitsFor = (close: number | null | undefined): 0 | 2 => (close != null && close >= 1000 && Number.isInteger(close) ? 0 : 2);
/** Chuỗi nến bắt đầu khi giá ĐANG ở giai đoạn 2–3 và từ đó chưa về giai đoạn 1 / 4: có thể còn nền trước đó, số thứ tự chỉ đếm từ đầu dữ liệu. */
export function countStartsMidway(doc: BaseMapDoc): boolean {
  const s = doc.stage.segments.filter((x) => x.stage !== "NA");
  return doc.bases.length + (doc.current ? 1 : 0) > 0 && s.length > 0 && s.every((x) => x.stage === "S2" || x.stage === "S3");
}

const volTag = (b: BmBase) => (b.hv == null ? "" : b.hv ? " (HV)" : " (LV)");
export interface BmReadout { n: number; label: string; value: string; note: string }
/** 8 mục đọc, cùng số với chú giải trên biểu đồ. */
export function readoutsOf(doc: BaseMapDoc, lcpDoc: BaseMapDoc, earnings: KqkdEarnings | null | undefined, digits: 0 | 2 = digitsFor(doc.metrics.close)): BmReadout[] {
  const px = (v: number) => numVi(v, digits), cur = doc.current, last = doc.bases[doc.bases.length - 1], lcp = lcpDoc.lcp[lcpDoc.lcp.length - 1], hl = doc.hl52, close = doc.metrics.close, waiting = last && !last.suspect ? last.targets.filter((g) => !g.hitDate) : [], e = earnings ? earningsView(earnings.rows, doc, earnings) : null;
  return [
    { n: 1, label: "Giai đoạn", value: STAGE_TEXT[doc.stage.now], note: doc.stage.since ? `từ ${dateVi(doc.stage.since)}${doc.stage.source === "external" ? " · theo Cấu trúc MTF" : ""}` : "cần thêm lịch sử giá" },
    { n: 2, label: "Nền hiện tại", value: cur ? cur.label : "Không có nền", note: cur ? `từ ${dateVi(cur.startDate)}${cur.suspect ? " · nghi giá chưa điều chỉnh" : ""}` : "chưa đủ dài, quá sâu hoặc ngoài giai đoạn 2–3" },
    { n: 3, label: "Phá vỡ gần nhất", value: last?.endDate ? dateVi(last.endDate) : "Chưa có", note: last ? `${last.label} · khối lượng ${last.volRatio == null ? "chưa rõ" : `${numVi(last.volRatio, 1)}× TB${volTag(last)}`}${last.provisional ? " · tạm" : ""}${waiting.length ? ` · mốc chưa chạm: ${waiting.map((g) => `+${numVi(g.pct, 0)}% ở ${px(g.price)}`).join(", ")}` : ""}` : "trong dữ liệu đang có" },
    { n: 4, label: "Pivot", value: cur ? px(cur.pivot) : "—", note: cur && close ? `cách giá ${pctVi((cur.pivot / close - 1) * 100)}` : "chỉ có khi nền đang hình thành" },
    { n: 5, label: "LCP gần nhất", value: lcp ? dateVi(lcp.date) : "Chưa có", note: lcp ? `các đường TB cách nhau ${numVi(lcp.spreadPct, 1)}%${lcp.provisional ? " · tạm" : ""}` : "các đường TB chưa hội tụ" },
    { n: 6, label: "Cắt lỗ tham chiếu", value: doc.stop.now == null ? "—" : px(doc.stop.now), note: doc.stop.now == null ? "chỉ tính trong giai đoạn 2–3" : `${pctVi(doc.stop.pct)} so với giá · trong ${doc.dates.length} ${doc.tf === "W" ? "tuần" : "phiên"} dữ liệu có ${doc.stop.hits} lần đóng cửa dưới mức` },
    { n: 7, label: e ? `Kết quả · ${e.epsLabel}` : "Kết quả", value: e ? e.epsTrend.text : "Chưa có", note: e ? `${e.epsTrend.periods} · ${e.epsTrend.stateText}` : "không có số liệu theo quý" },
    { n: 8, label: hl && !hl.full ? "Đỉnh / đáy (chưa đủ 52 tuần)" : "Đỉnh / đáy 52 tuần", value: hl ? `${px(hl.hi)} / ${px(hl.lo)}` : "—", note: hl ? `${pctVi(hl.hiPct)} / ${pctVi(hl.loPct)} so với giá` : "" },
  ];
}
const flags = (b: BmBase, digits: number) => [b.vcp ? `VCP ${b.legs.length} nhịp` : "", b.wBottom ? "đáy W" : "", b.rt ? `RT ${numVi(b.rt.price, digits)} (biên độ ${numVi(b.rt.rangePct, 1)}%)` : "", b.provisional ? "tạm" : "", b.suspect ? "nghi giá chưa điều chỉnh" : ""].filter(Boolean).join(" · ") || "—";

function ParamsForm({ params, onChange }: { params: BmParams; onChange: (p: BmParams) => void }) {
  const same = BM_PARAMS.every((m) => params[m.key] === DEFAULT_BM_PARAMS[m.key]), form = useRef<HTMLFormElement>(null);
  // Đồng bộ ô nhập khi tham số đổi từ nơi khác (Về mặc định, hai mốc tự xếp lại) mà không dựng lại ô: dựng lại thì mất tiêu điểm bàn phím sau khi bấm Enter.
  useEffect(() => { for (const el of form.current?.querySelectorAll<HTMLInputElement>("[data-bm-param]") ?? []) el.value = String(params[el.dataset.bmParam as keyof BmParams]); }, [params]);
  const commit = (key: keyof BmParams, el: HTMLInputElement) => {
    const v = el.value.trim() === "" ? NaN : Number(el.value), next = cleanBmParams({ ...params, [key]: Number.isFinite(v) ? v : params[key] });
    el.value = String(next[key]);
    if (BM_PARAMS.some((m) => next[m.key] !== params[m.key])) onChange(next);
  };
  return (
    <form ref={form} className="bm-form" onSubmit={(e) => e.preventDefault()} data-testid="bm-params">
      {BM_PARAMS.map((m) => (
        <label key={m.key} className="bm-field" title={m.hint}>
          <span>{m.label} <small>({m.unit})</small></span>
          <input type="number" inputMode="decimal" min={m.min} max={m.max} step={m.step} defaultValue={params[m.key]} data-bm-param={m.key}
            onBlur={(e) => commit(m.key, e.currentTarget)} onKeyDown={(e) => { if (e.key === "Enter") commit(m.key, e.currentTarget); }} />
        </label>
      ))}
      <button type="button" className="bm-reset" disabled={same} onClick={() => onChange({ ...DEFAULT_BM_PARAMS })}>Về mặc định</button>
    </form>
  );
}

const ALERT_TEXT = { pivot: "Đóng cửa trên pivot", stop: "Đóng cửa dưới mức cắt lỗ" } as const;
function AlertButtons({ doc, alerts, digits }: { doc: BaseMapDoc; alerts: BmAlerts; digits: 0 | 2 }) {
  return (
    <div className="bm-alerts" data-testid="bm-alerts">
      {(["pivot", "stop"] as const).map((role) => {
        const d = bmAlertDraft(doc, role), on = d ? alerts.active(d) : false;
        return <button key={role} type="button" className="ws-btn" data-bm-alert={role} aria-pressed={on} disabled={!d || on || alerts.note != null} onClick={() => { if (d) alerts.add(d); }}>
          {ALERT_TEXT[role]}{d && d.condition.type === "level" ? ` ${numVi(d.condition.price, digits)}` : ": chưa có mức"}{on ? " · đã gắn" : ""}</button>;
      })}
      <p className="bm-dim">{alerts.note ?? (doc.lastClosed ? "Mức cố định lúc gắn, không tự dời theo nền hay cắt lỗ mới. Máy chủ kiểm một lần sau mỗi phiên. Quản lý ở mục Cảnh báo." : "Phiên hôm nay chưa đóng: gắn được sau giờ đóng cửa, khi mức đã chốt.")}</p>
    </div>
  );
}

export default function BaseMapPanel({ lead = null, folded = false, raced = false, foot = null, symbol, timeframe, docs, error = null, layers, onToggleLayer, params, onParamsChange, earnings = null, replaying = false, stageSwitch = null, besideStructure = false, onJumpDate, alerts, onSuggestLog, onReset, customized = false, digits: chartDigits }: BaseMapPanelProps) {
  const [collapsed, toggle] = useCollapsed("gq.baseMap.collapsed.1");
  const doc = docs ? (timeframe === "W" || timeframe === "M" ? docs.W : docs.D) : null;
  const tiles = useMemo(() => (docs && doc ? readoutsOf(doc, docs.D, earnings, chartDigits) : []), [docs, doc, earnings, chartDigits]);
  const rows = useMemo(() => (doc ? [doc.current, doc.currentIpo, ...[...doc.bases].reverse()].filter((b): b is BmBase => b != null) : []), [doc]);
  const notes = ruleNotes(timeframe), digits = chartDigits ?? digitsFor(doc?.metrics.close);
  const block = (id: string, title: string, badge: string, body: ReactNode) => <QaBlock id={id} title={title} badge={badge} collapsed={collapsed.has(id)} onToggle={() => toggle(id)}>{body}</QaBlock>;
  // Bố cục mới: lưu ý có thể làm sai mức giá đứng ngay dưới tiêu đề, phần còn lại ở trong mục gập.
  const warnings = doc?.warnings ?? [], grave = folded ? warnings.filter((w) => GRAVE.has(w.code)) : [], lesser = folded ? warnings.filter((w) => !GRAVE.has(w.code)) : warnings;
  const settings = <>
      {besideStructure ? <p className="bm-dim" data-testid="bm-beside">Cấu trúc MTF cũng đang bật. Nền màu và nhãn không có chữ MTF thuộc lớp Nền giá. Nhãn có chữ MTF, vạch màu ở đáy khung giá và mũi tên CH, BOS thuộc Cấu trúc MTF. Hai lớp tính giai đoạn và pivot theo quy tắc khác nhau nên có thể lệch.</p> : null}
      {stageSwitch}
      <BaseMapLayerChips layers={layers} timeframe={timeframe} onToggle={onToggleLayer} />
      {onSuggestLog || onReset ? (
        <div className="bm-switch">
          {onSuggestLog ? <><span className="bm-dim">Ảnh mẫu dùng trục giá log, biểu đồ đang ở trục thường.</span><button type="button" className="ws-btn" data-testid="bm-log" onClick={onSuggestLog}>Chuyển sang trục log</button></> : null}
          {onReset ? <button type="button" className="ws-btn" data-testid="bm-reset-all" disabled={!customized} onClick={onReset}>Đưa lớp về mặc định</button> : null}
        </div>
      ) : null}
      {layers.stage ? <p className="bm-key" aria-label="Ý nghĩa màu nền">{([["s1", "Giai đoạn 1"], ["s2", "2 tăng"], ["s3", "3 phân phối"], ["s4", "4 giảm"]] as const).map(([k, t]) => <span key={k}><i data-stage={k} aria-hidden="true" />{t}</span>)}</p> : null}
  </>;
  const problems = <>
      {error ? <p className="bm-error" role="alert">Không tính được nền giá: {error}</p> : null}
      {!doc && !error ? <MissingNote>Chưa có nến ngày để tính nền giá.</MissingNote> : null}
  </>;
  const details = <>
      {doc ? (
        <>
          {countStartsMidway(doc) ? <MissingNote>Số thứ tự nền đếm từ đầu dữ liệu ({dateVi(doc.dates[0])}): lúc đó giá đã ở giai đoạn 2 hoặc 3, có thể còn nền trước đó.</MissingNote> : null}
          {lesser.map((w) => <MissingNote key={`${w.code}-${w.text}`}>{w.text}</MissingNote>)}
          {block("bm-a", "Đọc nhanh theo số trên nút lớp", "", (
            <dl className="bm-tiles">
              {tiles.map((t) => <div key={t.n} className="bm-tile" data-bm-readout={t.n}><dt><span className="bm-num" aria-hidden="true">{t.n}</span>{t.label}</dt><dd><strong>{t.value}</strong><span>{t.note}</span></dd></div>)}
            </dl>
          ))}
          {alerts && !replaying ? block("bm-e", "Cảnh báo theo giá đóng cửa", "", <AlertButtons doc={doc} alerts={alerts} digits={digits} />) : null}
          {block("bm-b", "Các nền đã nhận ra", `${rows.length} nền`, rows.length ? (
            <SmallTable caption={rows.length > MAX_ROWS ? `${MAX_ROWS} nền gần nhất trong ${rows.length} nền` : "Mới nhất ở trên"} headings={["Nền", "Từ", "Phá vỡ", "Dài", "Sâu", "Pivot", "Khối lượng", raced ? "Từng chạm mốc" : "Mốc đã chạm", "Ghi chú"]} testId="bm-bases">
              {rows.slice(0, MAX_ROWS).map((b) => (
                <tr key={b.id}>
                  <th scope="row">{onJumpDate ? <button type="button" className="bm-link" onClick={() => onJumpDate(b.startDate)}>{b.label.split(" · ")[0]}</button> : b.label.split(" · ")[0]}</th>
                  <td>{dateVi(b.startDate)}</td><td>{b.endDate ? dateVi(b.endDate) : "đang hình thành"}</td><td>{b.weeks} tuần</td><td>{numVi(b.depthPct, 0)}%</td><td>{numVi(b.pivot, digits)}</td>
                  <td>{b.volRatio == null ? "—" : `${numVi(b.volRatio, 1)}×${volTag(b)}`}</td><td>{b.targets.filter((g) => g.hitDate).map((g) => `+${numVi(g.pct, 0)}%`).join(", ") || "—"}</td><td>{flags(b, digits)}</td>
                </tr>
              ))}
            </SmallTable>
          ) : <MissingNote>Không có nền nào thoả tham số hiện tại.</MissingNote>)}
          {raced ? <p className="bm-dim" data-testid="bm-raced-note">Từng chạm mốc: tính tới nay, kể cả khi giá đã giảm sâu trước đó. Mốc nào tới trước xem ở Cuộc đua hai mốc.</p> : null}
        </>
      ) : null}
  </>, formula = <>
      {block("bm-d", "Cách tính ở khung này", "", (
        <ul className="bm-notes">
          {(notes.length ? notes : ["Khung Ngày là khung gốc: nền, phá vỡ, LCP và mức cắt lỗ tính thẳng trên nến ngày đã đóng."]).map((x) => <li key={x}>{x}</li>)}
          <li>Nền có chữ (nông): chưa nến nào có đáy dưới đường trung bình trung hạn (TB50 ngày, TB10 tuần). Nền nông không làm tăng số thứ tự.</li>
          <li>HV / LV: khối lượng nến phá vỡ trên / dưới {numVi(params.hvRatio, 1)} lần trung bình. Mốc +% và mức cắt lỗ là phép tính số học từ giá, không phải khuyến nghị.</li>
        </ul>
      ))}
  </>;
  const form = block("bm-c", "Tham số", "áp dụng cho khung Ngày và Tuần", <ParamsForm params={params} onChange={onParamsChange} />);
  return (
    <div className="q-ui bm" data-testid="bm-panel">
      <header className="bm-head">
        <h2 className="bm-title">Nền giá · {symbol}</h2>
        <span className="bm-dim">{doc ? `Khung ${TF_TEXT[timeframe]} · dữ liệu đến ${dateVi((docs?.D ?? doc).asOf)}${replaying ? " (phát lại)" : ""}` : `Khung ${TF_TEXT[timeframe]}`}</span>
        <span className="bm-badge" title="Quy tắc suy ra từ một ảnh mẫu, chưa phải công thức gốc và chưa được kiểm định">MÔ TẢ · chưa kiểm định</span>
      </header>
      {grave.map((w) => <p key={`${w.code}-${w.text}`} className="bm-grave" role="note" data-testid="bm-grave">{w.text}</p>)}
      {lead}
      {folded ? <>
        {problems}
        <details className="bm-fold" data-testid="bm-fold-detail"><summary>Nền giá chi tiết<span className="bm-dim">nền, pivot, phá vỡ, LCP, cảnh báo{lesser.length ? ` · ${lesser.length} lưu ý dữ liệu` : ""}</span></summary><div>{details}{formula}</div></details>
        <details className="bm-fold" data-testid="bm-fold-settings"><summary>Cài đặt biểu đồ<span className="bm-dim">lớp vẽ, giai đoạn, trục giá, tham số</span></summary><div>{settings}{form}</div></details>
        {foot}
      </> : <>{settings}{problems}{details}{form}{formula}</>}
    </div>
  );
}
