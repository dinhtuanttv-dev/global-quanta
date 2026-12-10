// "Khói nói gì?" (R12–R13c, MÔ TẢ) và "Đèn nhớ" (sổ WISH-r1, R14: dưới 30 bản chỉ ghi CHƯA ĐỦ MẪU, không nêu tỷ lệ).
import { EvidenceBadge } from "../../shared/glass";
import type { LedgerDoc, MoodDoc } from "../core/types";
import { ddmm, moodLine } from "../core/lines";

const n3 = (x: number | null | undefined, d = 2) => (x == null || !Number.isFinite(x) ? "—" : x.toLocaleString("vi-VN", { maximumFractionDigits: d, minimumFractionDigits: d }));
const pct = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "—" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(2).replace(".", ",")}%`);

export function MoodPanel({ mood }: { mood: MoodDoc | null }) {
  if (!mood) return <div className="genie-panel" data-testid="genie-mood"><p>Đang lấy dữ liệu khói…</p></div>;
  const b = mood.inputs.breadth, t = mood.inputs.turbulence, d = mood.inputs.density;
  return (
    <div className="genie-panel" data-testid="genie-mood">
      <h3>Khói nói gì? <EvidenceBadge kind="descriptive" label="MÔ TẢ: khói chỉ minh hoạ trạng thái, không là tín hiệu" /></h3>
      <p>{moodLine(mood.hue, mood.state)}{mood.state === "closed" ? " Ngoài giờ khớp lệnh, khói chuyển động chậm một nửa." : ""}</p>
      <div className="genie-kv">
        <span>Màu</span><b>{n3(b.value)}</b><span>{b.measureVi}{b.advances != null ? ` (${b.advances} tăng / ${b.declines} giảm)` : ""}</span>
        <span>Độ xoáy</span><b>{n3(t.value)}</b><span>{t.measureVi}{t.value == null ? " (chưa đủ 250 phiên, khói dùng 1)" : ""}</span>
        <span>Mật độ</span><b>{n3(d.value)}</b><span>{d.measureVi}{d.deviationPct != null ? ` (${d.deviationPct >= 0 ? "+" : ""}${String(d.deviationPct).replace(".", ",")}%)` : ""}</span>
      </div>
    </div>
  );
}

export function LedgerPanel({ doc }: { doc: LedgerDoc | null }) {
  if (!doc) return <div className="genie-panel" data-testid="genie-ledger"><p>Đang mở sổ điều ước…</p></div>;
  const s = doc.summary, h20 = s.horizons["20"], h5 = s.horizons["5"];
  return (
    <div className="genie-panel" data-testid="genie-ledger">
      <h3>Đèn nhớ: sổ điều ước WISH-r1 <EvidenceBadge kind={s.verdict === "ĐẠT" ? "evidence" : s.verdict === "KHÔNG ĐẠT" ? "failed" : "exploratory"} label={s.labelVi} /></h3>
      <p>{s.labelVi}</p>
      {s.show && h20 && (
        <div className="genie-kv">
          <span>T+20 sau phí</span><b className={(h20.meanExcessNet ?? 0) >= 0 ? "is-up" : "is-down"}>{pct(h20.meanExcessNet)}</b><span>{h20.beat}/{h20.n} điều ước vượt VN-Index · t (cụm phiên) {n3(h20.tCluster)}</span>
          <span>So với rổ vùng mua</span><b>{pct(h20.vsBaseline.meanDiff)}</b><span>{h20.vsBaseline.sessions} phiên · t {n3(h20.vsBaseline.t)}</span>
          {h5 && <><span>T+5 sau phí</span><b>{pct(h5.meanExcessNet)}</b><span>{h5.beat}/{h5.n} vượt</span></>}
        </div>
      )}
      <p className="genie-src">{s.methodVi}</p>
      {doc.recent.length > 0 && (
        <div className="genie-ledger-rows" data-testid="genie-ledger-rows">
          <div><span>Mã</span><span>Phiên</span><span>T+5 (trước phí)</span><span>T+20 (trước phí)</span></div>
          {doc.recent.slice(0, 9).map((e) => (
            <div key={e.id}><b>{e.ticker}</b><span>{ddmm(e.session)}</span>
              <span>{e.results["5"] ? pct(e.results["5"]!.excess) : "chờ chấm"}</span><span>{e.results["20"] ? pct(e.results["20"]!.excess) : "chờ chấm"}</span></div>
          ))}
        </div>
      )}
    </div>
  );
}
