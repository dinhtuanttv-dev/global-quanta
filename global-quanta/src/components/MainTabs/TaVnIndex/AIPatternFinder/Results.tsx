import { useState } from "react";
import ContextBadges from "./ContextBadges";
import { PARTS, STATES, billion, day, fmt, hasSector, nameLine, pct } from "./format";
import { line, norm } from "./geometry";
import { BEAR, labels, type Hit, type Props, type Result } from "./types";

const HORIZONS = [5, 10, 20, 60];
const LIQUID = 5e9;

function ContextChart({ row, template }: { row: Hit; template: number[] }) {
  const c = row.bars.map((b) => b[3]),
    before = row.before ?? [],
    all = [...before, ...c],
    x = (320 * before.length) / (all.length - 1),
    lo = Math.min(...all),
    range = Math.max(...all) - lo || 1;
  const guide = template.map((v) => (Math.min(...c) + v * (Math.max(...c) - Math.min(...c)) - lo) / range);
  return (
    <svg viewBox="0 -5 320 140" className="pf-mini" role="img" aria-label={"Vùng khớp " + row.symbol}>
      <rect x={x} y="-5" width={320 - x} height="140" className="pf-zone" />
      <polyline points={line(norm(all), 320, 130)} className="pf-price" />
      <polyline transform={"translate(" + x + " 0)"} points={line(guide, 320 - x, 130)} className="pf-guide" />
    </svg>
  );
}
function Chart({ row: r, template: t }: { row: Hit; template: number[] }) {
  const a = r.bars,
    lo = Math.min(...a.map((x) => x[2])),
    hi = Math.max(...a.map((x) => x[1])),
    max = Math.max(1, ...a.map((x) => x[4] ?? 0));
  const y = (v: number) => 136 - (125 * (v - lo)) / (hi - lo || 1),
    dx = 320 / a.length,
    w = Math.max(0.7, dx * 0.68);
  const c = a.map((x) => x[3]),
    bottom = Math.min(...c),
    span = Math.max(...c) - bottom;
  return (
    <svg viewBox="0 0 320 173" className="pf-mini" role="img" aria-label={"Giá và mẫu " + r.symbol}>
      {a.map(([o, h, l, end, v], i) => {
        const x = dx * (i + 0.5),
          vol = (27 * (v ?? 0)) / max;
        return (
          <g key={i} className={end >= o ? "pf-up" : "pf-down"}>
            <line x1={x} x2={x} y1={y(h)} y2={y(l)} strokeWidth=".9" />
            <rect x={x - w / 2} y={y(Math.max(o, end))} width={w} height={Math.max(1, Math.abs(y(o) - y(end)))} />
            <rect x={x - w / 2} width={w} y={171 - vol} height={vol} opacity=".44" />
          </g>
        );
      })}
      <polyline
        className="pf-guide"
        points={t.map((v, i) => dx / 2 + ((320 - dx) * i) / (t.length - 1) + "," + y(bottom + span * v)).join(" ")}
      />
    </svg>
  );
}
function Evidence({ row: x, r, vision }: { row: Hit; r: Result; vision: Props["vision"] }) {
  const excess = [x.excess5, x.excess10, x.excess20, x.excess60];
  return (
    <details>
      <summary>Xem căn cứ</summary>
      <dl className="pf-facts">
        {Object.entries(x.parts).map(
          ([k, v]) =>
            v != null && (
              <div key={k}>
                <dt>{PARTS[k] ?? "Thành phần khác"}</dt>
                <dd>{fmt(v)}/100</dd>
              </div>
            ),
        )}
        {!!x.depths.length && (
          <div>
            <dt>Các nhịp giảm</dt>
            <dd>{x.depths.map((d) => fmt(d * 100) + "%").join(" → ")}</dd>
          </div>
        )}
        {Object.entries(x.checks).map(([k, v]) => (
          <div key={k}>
            <dt>{labels[k]}</dt>
            <dd>{STATES[v] ?? "Chưa rõ"}</dd>
          </div>
        ))}
      </dl>
      {!!x.fallbackDates?.length && <small>Nến bù từ VNDirect: {x.fallbackDates.map(day).join(", ")}</small>}
      {x.future.length > 0 && (
        <>
          <b>Diễn biến sau mẫu</b>
          <div className="pf-scroll">
            <table>
              <thead>
                <tr>
                  <th>Sau</th>
                  <th>Lãi/lỗ</th>
                  {r.beatVniRate && <th>So VN-Index</th>}
                  <th title="Mức giảm sâu nhất trong khoảng này, tính từ giá lúc kết thúc mẫu">Giảm nhất</th>
                  <th title="Mức tăng cao nhất trong khoảng này, tính từ giá lúc kết thúc mẫu">Tăng nhất</th>
                </tr>
              </thead>
              <tbody>
                {x.future.map((v, i) => (
                  <tr key={HORIZONS[i]}>
                    <td>{HORIZONS[i]} phiên</td>
                    <td>{v ? pct(v.ret) : "Chưa đủ"}</td>
                    {r.beatVniRate && <td>{excess[i] == null ? "—" : pct(excess[i]!)}</td>}
                    <td>{v ? pct(v.mae) : "—"}</td>
                    <td>{v ? pct(v.mfe) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <button type="button" onClick={() => vision(x.symbol)}>
        AI Chart Vision{x.end !== r.asOf ? " · dữ liệu hiện tại" : ""}
      </button>
    </details>
  );
}
function Card({
  x,
  r,
  bear,
  compact,
  compared,
  compare,
  open,
  vision,
}: {
  x: Hit;
  r: Result;
  bear: boolean;
  compact: boolean;
  compared: boolean;
  compare: () => void;
  open: Props["open"];
  vision: Props["vision"];
}) {
  const live = x.end === r.asOf;
  return (
    <article aria-label={x.symbol}>
      <div className="pf-row">
        <strong>{x.symbol}</strong>
        <small>{x.exchange}</small>
        <b className={"pf-score" + (r.near ? "" : " pf-hit")}>{(r.near ? "Chưa đạt · " : "") + fmt(x.score)}%</b>
      </div>
      <div className="pf-row pf-num">
        <span>{fmt(x.price, 0)}</span>
        <span className={x.change > 0 ? "pf-green" : x.change < 0 ? "pf-red" : ""}>{pct(x.change)}</span>
        {!live && (
          <small>
            giá ngày {day(x.end)}
            {x.last != null && " · nay " + fmt(x.last, 0)}
          </small>
        )}
      </div>
      <small className="pf-clip" title={x.name}>
        {nameLine(x.name, x.sector)}
      </small>
      <div className="pf-tags">
        {x.rs != null && (
          <span className="pf-tag" title="Sức mạnh giá 64 phiên so với kho quét, thang 1–99, tính tới phiên chốt">
            RS {x.rs}
          </span>
        )}
        {billion(x.value20) && (
          <span className="pf-tag" title="Giá trị giao dịch trung bình 20 phiên gần nhất">
            {billion(x.value20)}
          </span>
        )}
        {x.matchedWindow && <span className="pf-tag">{x.matchedWindow} phiên</span>}
        {x.volScore != null && <span className="pf-tag">Khối lượng khớp {fmt(x.volScore)}%</span>}
        {x.coiling && (
          <span
            className="pf-tag"
            title="Điểm nén: biên độ co lại, giá đóng cửa chụm, khối lượng cạn và giá sát đỉnh mẫu. Không phải dự báo phá vỡ."
          >
            {x.coiling.state === "COILING_READY" ? "Nén chặt" : "Nén"} {fmt(x.coiling.coilingScore, 0)}/100
          </span>
        )}
        {x.coiling === null && <span className="pf-tag">Chưa đủ khối lượng để đo nén</span>}
      </div>
      {x.microFlags && <ContextBadges symbol={x.symbol} bear={bear} />}
      {x.microFlags?.map((flag) => (
        <small key={flag} className="pf-amber">
          ⚠ {flag === "UPPER_WICK" ? "Râu trên dài ở phiên vượt đỉnh" : "Nến tăng mạnh sau các phiên thanh khoản thấp"}
        </small>
      ))}
      {compact ? <ContextChart row={x} template={r.template} /> : <Chart row={x} template={r.template} />}
      <small>
        Mẫu {day(x.start)} → {day(x.end)}
      </small>
      {x.reasons.length > 0 && <small>Chưa đạt vì: {x.reasons.join(" · ")}</small>}
      <div className="pf-row">
        <button
          type="button"
          onClick={() =>
            open(x.symbol, {
              start: x.start,
              end: x.end,
              label: "AI Pattern Finder",
              ...(x.fan ? { fan: { ticker: x.symbol, asOf: r.asOf, analogFan: x.fan } } : {}),
            })
          }
        >
          Xem biểu đồ{x.fan ? " + dải 20 phiên" : ""} ↗
        </button>
        <button type="button" aria-label={"So sánh " + x.symbol} title="So sánh" aria-pressed={compared} onClick={compare}>
          ⇄
        </button>
      </div>
      <Evidence row={x} r={r} vision={vision} />
    </article>
  );
}

export default function Results({
  r,
  preset,
  symbol,
  stale,
  open,
  vision,
}: {
  r: Result;
  preset?: string;
  symbol?: string;
  stale: boolean;
  open: Props["open"];
  vision: Props["vision"];
}) {
  const [compact, compactMode] = useState(true),
    [sector, filter] = useState(""),
    [liquid, onlyLiquid] = useState(false),
    [page, move] = useState(0),
    [sort, order] = useState("score"),
    [dense, density] = useState(false),
    [single, toggle] = useState(false),
    [compare, set] = useState<string[]>([]);
  const size = dense && !single ? 12 : 6,
    bear = BEAR.includes(preset ?? "");
  const rows = r.rows
    .filter((x) => (!sector || x.sector === sector) && (!liquid || (x.value20 ?? 0) >= LIQUID))
    .sort((a, b) =>
      sort === "date" ? b.end.localeCompare(a.end) || b.score - a.score : sort === "rs" ? (b.rs ?? 0) - (a.rs ?? 0) : b.score - a.score,
    );
  const pages = Math.max(1, Math.ceil(rows.length / size)),
    selected = r.rows.filter((x) => compare.includes(x.symbol));
  const first = () => move(0);
  return (
    <div className={"pf-box" + (stale ? " pf-stale" : "")}>
      <div className="pf-row">
        <h3>{r.near ? "Chưa có mã đạt" : r.total + " mã khớp"}</h3>
        <select aria-label="Lọc ngành trong kết quả" value={sector} onChange={(e) => (filter(e.target.value), first())}>
          <option value="">Tất cả ngành</option>
          {Array.from(new Set(r.rows.map((x) => x.sector).filter(hasSector)))
            .sort((a, b) => a.localeCompare(b, "vi"))
            .map((x) => (
              <option key={x}>{x}</option>
            ))}
        </select>
        <select aria-label="Sắp xếp" value={sort} onChange={(e) => (order(e.target.value), first())}>
          <option value="score">Khớp cao nhất</option>
          <option value="date">Mới nhất</option>
          <option value="rs">RS cao nhất</option>
        </select>
        <label>
          <input type="checkbox" checked={liquid} onChange={(e) => (onlyLiquid(e.target.checked), first())} />
          Chỉ mã từ 5 tỷ/phiên
        </label>
        {!single && (
          <button type="button" aria-pressed={dense} onClick={() => (density(!dense), first())}>
            12 mã / trang
          </button>
        )}
        <button type="button" onClick={() => (toggle(!single), first())}>
          {single ? "Xem lưới" : "Xem danh sách"}
        </button>
        <button type="button" onClick={() => compactMode(!compact)}>
          {compact ? "Nến & khối lượng" : "Đường giá & vùng khớp"}
        </button>
        <span className="pf-legend">
          <i className="pf-key-price" /> Giá <i className="pf-key-guide" /> Mẫu
        </span>
      </div>
      <small>
        Phiên {day(r.asOf)} · quét {r.scanned} mã{r.skipped > 0 ? ", bỏ " + r.skipped + " mã thiếu dữ liệu" : ""} · giá đã điều chỉnh
        {r.sourceEnd ? " · đoạn mẫu đến " + day(r.sourceEnd) : ""}
      </small>
      {r.beatVniRate && !r.near && (
        <div className="pf-note">
          <b>Sau mẫu, bao nhiêu mã hơn VN-Index?</b>
          <div className="pf-scroll">
            <table>
              <thead>
                <tr>
                  <th>Sau</th>
                  <th>Các mẫu này</th>
                  <th>Ngày bất kỳ</th>
                  <th>Số mẫu</th>
                </tr>
              </thead>
              <tbody>
                {HORIZONS.map((h) => (
                  <tr key={h}>
                    <td>{h} phiên</td>
                    <td>{r.beatVniRate?.[h] != null ? fmt(100 * r.beatVniRate[h]!, 0) + "%" : "—"}</td>
                    <td>{r.baseRate?.[h] != null ? fmt(100 * r.baseRate[h]!, 0) + "%" : "—"}</td>
                    <td>{r.sampleSize?.[h] ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small>
            “Ngày bất kỳ” là tỷ lệ của mọi mã, mọi phiên trong cùng một năm. Các mẫu thường chung giai đoạn nên không độc lập.
            MÔ TẢ · chưa kiểm định.
          </small>
        </div>
      )}
      {r.sourceFan && symbol && (
        <button
          type="button"
          onClick={() =>
            open(symbol, {
              start: r.sourceEnd!,
              end: r.sourceEnd!,
              label: "AI Pattern Finder",
              fan: { ticker: symbol, asOf: r.asOf, analogFan: r.sourceFan! },
            })
          }
        >
          Xem dải 20 phiên của {symbol} ↗
        </button>
      )}
      {r.fanFound != null && r.fanNeed != null && r.fanFound < r.fanNeed && (
        <small>
          Chưa vẽ dải 20 phiên: mới có {r.fanFound}/{r.fanNeed} mẫu tương tự đã đi hết 20 phiên.
        </small>
      )}
      {r.volumeIgnored && <small>Mẫu này không có đường khối lượng nên chỉ chấm theo giá.</small>}
      {!!r.pending?.length && (
        <p className="pf-amber">
          {r.pending.length} mã chưa có đủ nến phiên {day(r.asOf)}: {r.pending.slice(0, 8).join(", ")}
          {r.pending.length > 8 ? "…" : ""}
        </p>
      )}
      {!!r.unsupported?.length && <small>{r.unsupported.length} mã thiếu lịch sử hoặc khối lượng cho bộ lọc đã chọn.</small>}
      {r.total > 60 && <small>Hiện 60 mã khớp cao nhất.</small>}
      {r.near && (
        <p>{r.rows.length ? "Dưới đây là các mã gần nhất, chưa đạt điều kiện." : "Thử giảm độ khớp, bỏ bớt điều kiện hoặc chọn mẫu khác."}</p>
      )}
      {selected.length > 0 && (
        <div className="pf-note">
          <b>So sánh · {selected.map((x) => x.symbol).join(" / ")}</b>
          <svg viewBox="0 0 400 112" className="pf-mini" role="img" aria-label="So sánh hình dạng">
            <polyline points={line(r.template, 400, 110)} className="pf-guide" />
            {selected.map((x, i) => (
              <polyline key={x.symbol} points={line(norm(x.bars.map((b) => b[3])), 400, 110)} className={i ? "pf-price-2" : "pf-price"} />
            ))}
          </svg>
          <button type="button" onClick={() => set([])}>
            Đóng so sánh
          </button>
        </div>
      )}
      <div className={single ? "pf-list" : dense ? "pf-grid pf-dense" : "pf-grid"}>
        {rows.slice(page * size, (page + 1) * size).map((x) => (
          <Card
            key={x.symbol}
            x={x}
            r={r}
            bear={bear}
            compact={compact}
            compared={compare.includes(x.symbol)}
            compare={() =>
              set(compare.includes(x.symbol) ? compare.filter((k) => k !== x.symbol) : [...compare.slice(-1), x.symbol])
            }
            open={open}
            vision={vision}
          />
        ))}
      </div>
      {!rows.length && r.rows.length > 0 && <p>Không còn mã nào với bộ lọc ngành hoặc thanh khoản này.</p>}
      {pages > 1 && (
        <div className="pf-row">
          <button type="button" disabled={!page} onClick={() => move(page - 1)}>
            ‹ Trước
          </button>
          <span className="pf-num">
            {page + 1}/{pages}
          </span>
          <button type="button" disabled={page + 1 >= pages} onClick={() => move(page + 1)}>
            Sau ›
          </button>
        </div>
      )}
    </div>
  );
}
