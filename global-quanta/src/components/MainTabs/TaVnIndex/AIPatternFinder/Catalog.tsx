import ContextBadges from "./ContextBadges";
import { useState } from "react";
import { line, norm } from "./geometry";
type Row = { symbol: string; sector: string; name?: string; start: string; reason: string; trace: number[] };
type Group = {
  id: string;
  name: string;
  n: number;
  description: string;
  eligible: number;
  bear: boolean;
  rows: Row[];
};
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
const inverse: Record<string, string> = {
  shoulders: "inverse",
  top: "double",
  threeTop: "triple",
  bigM: "bigW",
  high: "low",
};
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
    [limit, more] = useState(12);
  const active = data.groups.find((g) => g.id === selected);
  if (active)
    return (
      <section className="pf-box">
        <div className="pf-row">
          <button onClick={() => choose("")}>← 15 quy tắc</button>
          <h3>
            {active.name} · {active.rows.length} mã
          </h3>
          <small>{data.asOf}</small>
        </div>
        <p>{active.description}</p>
        <div className="pf-grid">
          {active.rows.slice(0, limit).map((r) => (
            <article key={r.symbol}>
              <strong>{r.symbol}</strong>
              {context && <ContextBadges symbol={r.symbol} />}
              <small>
                {r.name} · {r.sector}
              </small>
              <svg viewBox="0 -4 240 84" className="pf-mini" aria-label={r.symbol}>
                <polyline
                  points={line(norm(r.trace), 240, 76)}
                  stroke={active.bear ? "#ff8194" : "#24d7ac"}
                  fill="none"
                  strokeWidth="1.6"
                />
              </svg>
              <p>{r.reason}</p>
              <small>
                {r.start} → {data.asOf}
              </small>
              <button onClick={() => open(r.symbol, { start: r.start, end: data.asOf, label: active.name })}>
                Xem biểu đồ ↗
              </button>
            </article>
          ))}
        </div>
        {limit < active.rows.length && <button onClick={() => more(limit + 12)}>Xem thêm</button>}
      </section>
    );
  return (
    <>
      {[false, true].map((bear) => (
        <section key={String(bear)} className="pf-box">
          <h3>{bear ? "Mẫu giảm · 5" : "Mẫu tăng · 10"}</h3>
          <div className="pf-rules">
            {data.groups
              .filter((g) => g.bear === bear)
              .map((g) => {
                const path = shapes[g.id] ?? shapes[inverse[g.id]]?.map((x) => 1 - x);
                return (
                  <button
                    key={g.id}
                    className={bear ? "pf-bear" : ""}
                    disabled={!g.rows.length}
                    onClick={() => {
                      choose(g.id);
                      more(12);
                    }}
                  >
                    <div className="pf-row">
                      <b>{g.name}</b>
                      <span>{g.rows.length} mã</span>
                    </div>
                    {path && (
                      <svg viewBox="-4 -5 208 55" aria-hidden="true">
                        <path d="M0 8 H200 M0 36 H200" stroke="currentColor" opacity=".28" strokeDasharray="3 4" />
                        <polyline
                          points={line(path, 200, 44)}
                          stroke="currentColor"
                          strokeWidth="2.4"
                          fill="none"
                        />
                      </svg>
                    )}
                    <p>{g.description}</p>
                    <small>
                      {g.n} phiên · {g.eligible ? g.eligible + " mã đủ chuỗi" : "Chưa đủ nến"}
                    </small>
                  </button>
                );
              })}
          </div>
        </section>
      ))}
    </>
  );
}
