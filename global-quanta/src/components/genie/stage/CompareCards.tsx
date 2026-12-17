// A5 (docs/than-den/07 C9, R50): so hai thẻ mã đã ghim, cùng trường cạnh nhau. Khác phiên thì nói rõ và không so.
// Không điểm tổng hợp, không xếp hạng, không tô màu "tốt hơn"; nhãn bằng chứng giữ bằng chữ ở từng ô (R44).
import { X } from "lucide-react";
import { compareCards, type TickerCard } from "../core/compare";
import { evidenceVi, freshnessVi, type CardRow } from "../core/cards";

const vnd = (x: number | null) => (x != null ? `${x.toLocaleString("vi-VN", { maximumFractionDigits: 0 })} đ` : "—");

function Cell({ r }: { r: CardRow | null }) {
  if (!r) return <td className="gn-cmp-none">— <small>không có trên thẻ này</small></td>;
  return <td><span className="gn-card-val">{r.valueVi}</span> <span className="gn-ev" data-kind={r.evidence}>{evidenceVi(r.evidence)}</span></td>;
}

export function CompareCards({ pins, onUnpin }: { pins: readonly TickerCard[]; onUnpin: (ticker: string) => void }) {
  if (pins.length === 0) return null;
  const chips = (
    <div className="gn-cmp-pins">
      {pins.map((p) => (
        <button key={p.ticker} type="button" className="genie-btn" onClick={() => onUnpin(p.ticker)} aria-label={`Bỏ ghim ${p.ticker}`} data-testid={`genie-unpin-${p.ticker}`}>
          {p.ticker} <X aria-hidden size={12} />
        </button>
      ))}
    </div>
  );
  if (pins.length === 1) {
    return <section className="gn-cmp" data-testid="genie-compare" data-state="one">{chips}<p className="gn-cmp-hint">Đã ghim {pins[0].ticker}. Ghim thêm một thẻ mã nữa để so cùng trường.</p></section>;
  }
  const [a, b] = pins;
  const c = compareCards(a, b);
  if (!c.ok) return <section className="gn-cmp" data-testid="genie-compare" data-state="blocked">{chips}<p className="gn-cmp-hint" data-testid="genie-compare-why">{c.reasonVi}</p></section>;
  return (
    <section className="gn-cmp" data-testid="genie-compare" data-state="ok" aria-label={`So sánh ${a.ticker} và ${b.ticker}`}>
      {chips}
      <table className="gn-cmp-table">
        <caption>So cùng trường, {freshnessVi(a.asOf, a.sessionsBehind).textVi.toLowerCase()}. Không xếp hạng hai mã.</caption>
        <thead><tr><th scope="col">Trường</th><th scope="col">{a.ticker}</th><th scope="col">{b.ticker}</th></tr></thead>
        <tbody>
          <tr><th scope="row">Giá đóng cửa</th><td className="gn-card-val">{vnd(a.close)}</td><td className="gn-card-val">{vnd(b.close)}</td></tr>
          <tr><th scope="row">Vị trí</th><td>{a.placeVi}</td><td>{b.placeVi}</td></tr>
          {c.rows.map((r) => <tr key={r.id} data-row={r.id}><th scope="row">{r.labelVi}</th><Cell r={r.a} /><Cell r={r.b} /></tr>)}
          <tr><th scope="row">Rủi ro chính</th><td>{a.risk?.textVi ?? "—"}</td><td>{b.risk?.textVi ?? "—"}</td></tr>
        </tbody>
      </table>
    </section>
  );
}
