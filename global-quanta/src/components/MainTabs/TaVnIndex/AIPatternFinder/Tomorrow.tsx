// PF-02 "Diễn tập phiên mai": mã nào mai có thể thành mẫu và cần đóng cửa ở giá nào. Con số là khả năng XUẤT HIỆN MẪU, không phải khả năng có lãi.
import { useEffect, useState } from "react";
import { billion, day, fmt, pct } from "./format";

export interface TomorrowRow {
  symbol: string; name: string; exchange: string; rule: string; ruleName: string; bear: boolean; start: string; kind: "NEW" | "KEEP";
  close: number; ref: number; refBasis: "CLOSE" | "AVERAGE" | "OFFICIAL"; floor: number; ceil: number;
  p: number; runs: { from: number; to: number; p: number }[]; value20: number | null; back: boolean; ex: { cash: number; ratio: number } | null;
}
export interface TomorrowData { asOf: string; session: string; scanned: number; skipped: Record<string, number>; rows: TomorrowRow[] }
export type Load = <T>(path: string, body?: unknown, signal?: AbortSignal) => Promise<T>;

const MIN_P = 0.3;
const LIQUID = [5e9, 1.5e9];
const WEEKDAYS = ["Chủ nhật", "thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy"];
const SKIPPED: Record<string, string> = {
  NO_BAR: "chưa có giá phiên chốt", SHORT: "thiếu phiên liền mạch", NEW_LISTING: "mới niêm yết", RIGHTS: "có quyền mua",
  NO_EVENTS: "chưa có dữ liệu quyền", BASIS: "giá chưa khớp", CASH: "cổ tức tiền quá lớn", EXCHANGE: "chưa rõ sàn",
};
const short = (d: string) => day(d).slice(0, 5);
const range = (r: { from: number; to: number }) => (r.from === r.to ? fmt(r.from, 0) : fmt(r.from, 0) + "–" + fmt(r.to, 0));
/** Ngày không hưởng quyền thì so với giá tham chiếu đã chỉnh, ngày thường so với giá đóng cửa hôm nay. */
const versus = (row: TomorrowRow, r: { from: number; to: number }) => {
  const base = row.ex ? row.ref : row.close;
  return r.from === r.to ? pct(r.from / base - 1) : pct(r.from / base - 1) + " đến " + pct(r.to / base - 1);
};

function Ruler({ row }: { row: TomorrowRow }) {
  const at = (p: number) => (row.ceil > row.floor ? ((p - row.floor) / (row.ceil - row.floor)) * 100 : 0);
  return (
    <div className="pf-tm-ruler" role="img" aria-label={`Từ sàn ${fmt(row.floor, 0)} tới trần ${fmt(row.ceil, 0)}; mẫu xuất hiện khi đóng cửa ${row.runs.map(range).join(", ")}`}>
      <div className="pf-tm-track">
        {row.runs.map((r) => <i key={r.from} style={{ left: at(r.from) + "%", width: Math.max(1, at(r.to) - at(r.from)) + "%" }} />)}
        <b style={{ left: Math.min(100, Math.max(0, at(row.ref))) + "%" }} />
      </div>
      <div className="pf-tm-ends"><span>Sàn {fmt(row.floor, 0)}</span><span>Tham chiếu {fmt(row.ref, 0)}</span><span>Trần {fmt(row.ceil, 0)}</span></div>
    </div>
  );
}

export default function Tomorrow({ load, visible, open }: { load: Load; visible: boolean; open: (s: string, h: { start: string; end: string; label: string }) => void }) {
  const [data, setData] = useState<TomorrowData>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [liquid, setLiquid] = useState(LIQUID[0]),
    [all, setAll] = useState(false),
    [opened, setOpened] = useState("");
  useEffect(() => {
    if (!visible) return;
    const ac = new AbortController();
    setBusy(true);
    setError("");
    load<TomorrowData>("tomorrow", undefined, ac.signal)
      .then((x) => !ac.signal.aborted && setData(x))
      .catch((e) => !ac.signal.aborted && setError((e as Error).message))
      .finally(() => !ac.signal.aborted && setBusy(false));
    return () => ac.abort();
  }, [load, visible]);

  if (!data)
    return (
      <section className="pf-box">
        {error ? <p role="alert" className="pf-error">{error}</p> : <p role="status">{busy ? "Đang diễn tập phiên kế…" : "Chưa có dữ liệu."}</p>}
      </section>
    );
  const pool = data.rows.filter((r) => r.kind === "NEW" && (r.value20 ?? 0) >= liquid);
  const shown = pool.filter((r) => all || r.p >= MIN_P);
  const skipped = Object.entries(data.skipped).map(([k, n]) => `${n} mã ${SKIPPED[k] ?? "lý do khác"}`).join(", ");
  return (
    <section className="pf-box pf-tm">
      <h3>Cho phiên {WEEKDAYS[new Date(data.session).getUTCDay()]} {short(data.session)} · tính từ giá đóng cửa {short(data.asOf)}</h3>
      <p className="pf-note">Con số là khả năng mẫu xuất hiện, tính từ 120 phiên giá gần nhất của chính mã. Đây không phải khả năng có lãi hay tăng giá. Mô tả, chưa kiểm định trên thực tế.</p>
      {error && <p role="alert" className="pf-error">{error}</p>}
      <div className="pf-row" role="group" aria-label="Lọc danh sách">
        {LIQUID.map((v) => <button type="button" key={v} aria-pressed={liquid === v} onClick={() => setLiquid(v)}>Từ {fmt(v / 1e9)} tỷ/phiên</button>)}
        <button type="button" aria-pressed={all} onClick={() => setAll(!all)}>Cả mã dưới {MIN_P * 100}%</button>
      </div>
      {[false, true].map((bear) => {
        const rows = shown.filter((r) => r.bear === bear);
        return (
          <div key={String(bear)}>
            <h4>{bear ? "Có thể thành mẫu giảm" : "Có thể thành mẫu tăng"} · {rows.length}</h4>
            {!rows.length && <p>Không có mã đạt bộ lọc.</p>}
            <ul className="pf-tm-list">
              {rows.map((r) => {
                const key = r.symbol + "|" + r.rule, on = opened === key;
                return (
                  <li key={key}>
                    <button type="button" className="pf-tm-row" aria-expanded={on} onClick={() => setOpened(on ? "" : key)}>
                      <strong className="pf-tm-sym">{r.symbol} <small>{r.exchange}</small></strong>
                      <span className="pf-tm-rule">{r.ruleName}</span>
                      <span className="pf-tm-range pf-num">{r.runs.map(range).join(" · ")}</span>
                      <span className="pf-tm-vs pf-num">{r.runs.map((x) => versus(r, x)).join(" · ")}</span>
                      <span className="pf-tm-p pf-num" title="Khả năng mẫu xuất hiện">{fmt(r.p * 100, 0)}%</span>
                      <span className="pf-tm-val">{billion(r.value20)}</span>
                      {(r.back || r.ex || r.refBasis === "AVERAGE") && (
                        <span className="pf-tm-tags">
                          {r.back && <span className="pf-tag">Trở lại</span>}
                          {r.ex && <span className="pf-tag">Ngày không hưởng quyền</span>}
                          {r.refBasis === "AVERAGE" && <span className="pf-tag">Giá tham chiếu ước tính</span>}
                        </span>
                      )}
                    </button>
                    {on && (
                      <div className="pf-tm-detail">
                        <Ruler row={r} />
                        <button type="button" onClick={() => open(r.symbol, { start: r.start, end: data.asOf, label: r.ruleName })}>Xem biểu đồ ↗</button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      <p className="pf-note">Đã quét {data.scanned} mã{skipped ? "; bỏ " + skipped : ""}.</p>
    </section>
  );
}
