// "Khói nói gì?" (R12–R13c, MÔ TẢ) và "Đèn nhớ" (sổ WISH-r1, R14: dưới 30 bản chỉ ghi CHƯA ĐỦ MẪU, không nêu tỷ lệ).
import { EvidenceBadge } from "../../shared/glass";
import { Fragment } from "react";
import type { LedgerDoc, LedgerRow, LedgerSummary, MoodDoc } from "../core/types";
import { ddmm, moodLine } from "../core/lines";
import { ArcGauge, Tick } from "./cine";

const n3 = (x: number | null | undefined, d = 2) => (x == null || !Number.isFinite(x) ? "—" : x.toLocaleString("vi-VN", { maximumFractionDigits: d, minimumFractionDigits: d }));
const pct = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "—" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(2).replace(".", ",")}%`);

export function MoodPanel({ mood }: { mood: MoodDoc | null }) {
  if (!mood) return <div className="genie-panel" data-testid="genie-mood"><p>Đang lấy dữ liệu khói…</p></div>;
  const b = mood.inputs.breadth, t = mood.inputs.turbulence, d = mood.inputs.density;
  return (
    <div className="genie-panel" data-testid="genie-mood">
      <h3>Khói nói gì? <EvidenceBadge kind="descriptive" label="MÔ TẢ: khói chỉ minh hoạ trạng thái, không là tín hiệu" /></h3>
      <p>{moodLine(mood.hue, mood.state)}{mood.state === "closed" ? " Ngoài giờ khớp lệnh, khói chuyển động chậm một nửa." : ""}</p>
      {/* DA1: ba đồng hồ cung — cùng số liệu với bảng dưới, vạch giữa = mốc trung tính (độ rộng 0,5; độ xoáy / mật độ 1). */}
      <div className="gn-gauges" data-testid="genie-mood-gauges">
        <ArcGauge label="Màu · độ rộng" value={b.value} min={0} max={1} mid={0.5} hue={mood.hue} testId="genie-gauge-breadth" />
        <ArcGauge label="Độ xoáy" value={t.value} min={0.5} max={2} mid={1} hue={mood.hue} testId="genie-gauge-turbulence" />
        <ArcGauge label="Mật độ" value={d.value} min={0.4} max={1.8} mid={1} hue={mood.hue} testId="genie-gauge-density" />
      </div>
      <div className="genie-kv">
        <span>Màu</span><b>{n3(b.value)}</b><span>{b.measureVi}{b.advances != null ? ` (${b.advances} tăng / ${b.declines} giảm)` : ""}</span>
        <span>Độ xoáy</span><b>{n3(t.value)}</b><span>{t.measureVi}{t.value == null ? " (chưa đủ 250 phiên, khói dùng 1)" : ""}</span>
        <span>Mật độ</span><b>{n3(d.value)}</b><span>{d.measureVi}{d.deviationPct != null ? ` (${d.deviationPct >= 0 ? "+" : ""}${String(d.deviationPct).replace(".", ",")}%)` : ""}</span>
      </div>
    </div>
  );
}

const dmy = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—");

// Sổ tiến (prereg R14): chưa đủ 30 mẫu ở T+20 thì KHÔNG nêu kỳ hạn nào. Hồi cứu: nêu từng kỳ hạn đủ 30 mẫu.
function HorizonStats({ s, testid, perHorizon = false }: { s: LedgerSummary; testid: string; perHorizon?: boolean }) {
  const hs = ["20", "5"].map((k) => [k, s.horizons[k]] as const).filter(([, h]) => h && (perHorizon ? (h.show ?? false) : s.show));
  if (!hs.length) return null;
  return (
    <div className="genie-kv" data-testid={testid}>
      {hs.map(([k, h]) => (
        <Fragment key={k}>
          <span>T+{k} sau phí</span><Tick className={(h.meanExcessNet ?? 0) >= 0 ? "is-up" : "is-down"} value={pct(h.meanExcessNet)} />
          <span>{h.beat}/{h.n} điều ước vượt VN-Index · {h.sessions} phiên · t (cụm phiên) {n3(h.tCluster)}</span>
          <span>T+{k} so với rổ vùng mua</span><Tick className={(h.vsBaseline.meanDiff ?? 0) >= 0 ? "is-up" : "is-down"} value={pct(h.vsBaseline.meanDiff)} />
          <span>{h.vsBaseline.sessions} phiên · t {n3(h.vsBaseline.t)}</span>
        </Fragment>
      ))}
    </div>
  );
}

function Rows({ rows, testid }: { rows: LedgerRow[]; testid: string }) {
  if (!rows.length) return null;
  return (
    <div className="genie-ledger-rows" data-testid={testid}>
      <div><span>Mã</span><span>Phiên</span><span>T+5 (trước phí)</span><span>T+20 (trước phí)</span></div>
      {rows.slice(0, 9).map((e) => (
        <div key={e.id}><b>{e.ticker}</b><span>{ddmm(e.session)}</span>
          <span>{e.results["5"] ? pct(e.results["5"]!.excess) : "chờ chấm"}</span><span>{e.results["20"] ? pct(e.results["20"]!.excess) : "chờ chấm"}</span></div>
      ))}
    </div>
  );
}

export function LedgerPanel({ doc }: { doc: LedgerDoc | null }) {
  if (!doc) return <div className="genie-panel" data-testid="genie-ledger"><p>Đang mở sổ điều ước…</p></div>;
  const s = doc.summary, sc = doc.schedule ?? null, rt = doc.retro ?? null;
  const n20 = s.horizons["20"]?.n ?? 0, need = sc?.show.need ?? 30, needV = sc?.verdict.need ?? 60;
  return (
    <div className="genie-panel" data-testid="genie-ledger">
      <h3>Đèn nhớ: sổ điều ước WISH-r1 <EvidenceBadge kind={s.verdict === "ĐẠT" ? "evidence" : s.verdict === "KHÔNG ĐẠT" ? "failed" : "exploratory"} label={s.labelVi} /></h3>
      <p>{s.labelVi}</p>
      <div className="genie-progress" data-testid="genie-ledger-progress" role="meter" aria-valuemin={0} aria-valuemax={needV} aria-valuenow={n20}
        aria-label={`Sổ tiến: ${n20} điều ước đã chấm ở T+20, cần ${need} để hiện kết quả và ${needV} để có phán quyết`}>
        <i style={{ width: `${Math.min(100, (n20 / needV) * 100)}%` }} />
        <em style={{ left: `${(need / needV) * 100}%` }} />
      </div>
      <p className="genie-src">
        Sổ tiến từ {ddmm(doc.forwardFrom ?? sc?.firstSession)}: {s.wishes} điều ước đã ghi{sc ? ` qua ${sc.recordedSessions} phiên` : ""}, {n20} đã chấm ở T+20.
        {sc ? ` Ước tính đủ ${need} mẫu (hiện kết quả) khoảng ${dmy(sc.show.scoredOn)}, đủ ${needV} mẫu (phán quyết) khoảng ${dmy(sc.verdict.scoredOn)}. ${sc.noteVi}` : ""}
      </p>
      <HorizonStats s={s} testid="genie-ledger-forward" />
      <p className="genie-src">{s.methodVi}</p>
      <Rows rows={doc.recent} testid="genie-ledger-rows" />
      {rt && (
        <section className="genie-retro" data-testid="genie-ledger-retro">
          <h4>Hồi cứu {rt.summary.sessions ?? ""} phiên trước sổ tiến <EvidenceBadge kind="exploratory" label="HỒI CỨU: chỉ mô tả, không dùng cho phán quyết" /></h4>
          <p>{rt.summary.labelVi} {rt.summary.wishes} điều ước dựng lại từ tài liệu Elite HL đã khoá.{rt.sessions.some((x) => x.status === "LATE_BUILD") ? ` Loại ${rt.sessions.filter((x) => x.status === "LATE_BUILD").length} phiên có tài liệu dựng sau giờ mở cửa phiên kế tiếp.` : ""}</p>
          <HorizonStats s={rt.summary} testid="genie-retro-stats" perHorizon />
          <p className="genie-src">{rt.summary.methodVi}</p>
          <Rows rows={[...rt.recent].sort((a, b) => (b.results["5"] ? 1 : 0) - (a.results["5"] ? 1 : 0))} testid="genie-retro-rows" />
        </section>
      )}
    </div>
  );
}
