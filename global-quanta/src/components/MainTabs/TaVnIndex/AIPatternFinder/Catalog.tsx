import { useEffect, useRef, useState } from "react";
import ContextBadges from "./ContextBadges";
import { billion, day, fmt, nameLine, pct } from "./format";
import { line, norm } from "./geometry";

type Row = {
  symbol: string;
  exchange?: string;
  sector: string;
  name?: string;
  start: string;
  reason: string;
  trace: number[];
  pivot?: number;
  crossed?: boolean;
  gap?: number;
  price?: number;
  change?: number | null;
  value20?: number | null;
};
type Group = { id: string; name: string; n: number; description: string; eligible: number; bear: boolean; rows: Row[] };
export type Library = { groups: Group[]; asOf: string };
const shapes: Record<string, number[]> = {
  inverse: [1, 0.4, 0.8, 0, 0.8, 0.4, 1],
  double: [1, 0, 0.8, 0, 1],
  triple: [1, 0, 0.8, 0, 0.8, 0, 1],
  bigW: [1, 0.5, 0, 0.4, 0.8, 0.4, 0, 0.5, 1],
  vcp: [0, 0.85, 0.4, 0.9, 0.63, 0.94, 0.81, 1],
  cup: [1, 0.44, 0.12, 0, 0.12, 0.44, 1, 0.79, 0.99],
  flag: [0, 0.5, 1, 0.86, 0.94, 0.8, 0.92],
  breakout: [0.1, 0.75, 0.28, 0.75, 0.48, 0.75, 0.6, 1],
  low: [1, 0.65, 0.8, 0.4, 0.45, 0.02, 0.38],
  round: [1, 0.6, 0.28, 0.1, 0, 0.1, 0.28, 0.6, 1],
};
const inverse: Record<string, string> = { shoulders: "inverse", top: "double", threeTop: "triple", bigM: "bigW", high: "low" };
const LIQUID = 5e9;

export default function Catalog({
  context,
  data,
  open,
}: {
  context?: boolean;
  data: Library;
  open: (s: string, h: { start: string; end: string; label: string }) => void;
}) {
  const [selected, choose] = useState(""),
    [limit, more] = useState(12),
    [all, showAll] = useState(false);
  const back = useRef<HTMLButtonElement>(null),
    origin = useRef("");
  // Chuyển màn thì đưa con trỏ bàn phím theo, không để rơi về đầu trang.
  useEffect(() => {
    if (selected) back.current?.focus();
    else if (origin.current) document.getElementById("pf-rule-" + origin.current)?.focus();
  }, [selected]);
  const pass = (r: Row) => all || (r.value20 ?? 0) >= LIQUID;
  const filter = (
    <label>
      <input type="checkbox" checked={!all} onChange={(e) => showAll(!e.target.checked)} />
      Chỉ mã từ 5 tỷ/phiên
    </label>
  );
  const active = data.groups.find((g) => g.id === selected);
  if (active) {
    const rows = active.rows.filter(pass);
    return (
      <section className="pf-box">
        <div className="pf-row">
          <button type="button" ref={back} onClick={() => choose("")}>
            ← 15 mẫu
          </button>
          <h3>
            {active.name} · {rows.length} mã
          </h3>
          {filter}
        </div>
        <p>{active.description}</p>
        {!rows.length && <p>Không có mã đủ thanh khoản. Bỏ chọn “Chỉ mã từ 5 tỷ/phiên” để xem tất cả.</p>}
        <div className="pf-grid">
          {rows.slice(0, limit).map((r) => (
            <article key={r.symbol} aria-label={r.symbol}>
              <div className="pf-row">
                <strong>{r.symbol}</strong>
                <small>{r.exchange}</small>
                {r.price != null && (
                  <span className="pf-num pf-end">
                    {fmt(r.price, 0)}{" "}
                    {r.change != null && <span className={r.change > 0 ? "pf-green" : r.change < 0 ? "pf-red" : ""}>{pct(r.change)}</span>}
                  </span>
                )}
              </div>
              <small className="pf-clip" title={r.name}>
                {nameLine(r.name, r.sector)}
              </small>
              <div className="pf-tags">
                {r.pivot != null && (
                  <span className="pf-tag" title={active.bear ? "Đường cổ: giá đóng cửa dưới mức này là xác nhận mẫu" : "Điểm phá vỡ: giá đóng cửa trên mức này là xác nhận mẫu"}>
                    {r.crossed ? (active.bear ? "Đã thủng " : "Đã vượt ") : "Còn " + fmt((r.gap ?? 0) * 100) + "% tới "}
                    {fmt(r.pivot, 0)}
                  </span>
                )}
                {billion(r.value20) && <span className="pf-tag">{billion(r.value20)}</span>}
              </div>
              {context && <ContextBadges symbol={r.symbol} bear={active.bear} />}
              <svg viewBox="0 -4 240 84" className="pf-mini" role="img" aria-label={"Đường giá " + r.symbol}>
                <polyline points={line(norm(r.trace), 240, 76)} className="pf-price" />
              </svg>
              <p>{r.reason}</p>
              <small>
                {day(r.start)} → {day(data.asOf)}
              </small>
              <button type="button" onClick={() => open(r.symbol, { start: r.start, end: data.asOf, label: active.name })}>
                Xem biểu đồ ↗
              </button>
            </article>
          ))}
        </div>
        {limit < rows.length && (
          <button type="button" onClick={() => more(limit + 12)}>
            Xem thêm
          </button>
        )}
      </section>
    );
  }
  return (
    <>
      {filter}
      {[false, true].map((bear) => (
        <section key={String(bear)} className="pf-box">
          <h3>{bear ? "Mẫu giảm" : "Mẫu tăng"}</h3>
          <div className="pf-rules">
            {data.groups
              .filter((g) => g.bear === bear)
              .map((g) => {
                const path = shapes[g.id] ?? shapes[inverse[g.id]]?.map((x) => 1 - x),
                  count = g.rows.filter(pass).length;
                return (
                  <button
                    type="button"
                    key={g.id}
                    id={"pf-rule-" + g.id}
                    className={bear ? "pf-bear" : ""}
                    disabled={!g.rows.length}
                    onClick={() => {
                      origin.current = g.id;
                      choose(g.id);
                      more(12);
                    }}
                  >
                    <span className="pf-row">
                      <b>{g.name}</b>
                      <span className="pf-num">{count} mã</span>
                    </span>
                    {path && (
                      <svg viewBox="-4 -5 208 55" aria-hidden="true">
                        <path d="M0 8 H200 M0 36 H200" stroke="currentColor" opacity=".28" strokeDasharray="3 4" />
                        <polyline points={line(path, 200, 44)} stroke="currentColor" strokeWidth="2.4" fill="none" />
                      </svg>
                    )}
                    <span className="pf-desc">{g.description}</span>
                    <small>{g.eligible ? "Kiểm " + g.eligible + " mã đủ " + g.n + " phiên" : "Chưa đủ nến"}</small>
                  </button>
                );
              })}
          </div>
        </section>
      ))}
    </>
  );
}
