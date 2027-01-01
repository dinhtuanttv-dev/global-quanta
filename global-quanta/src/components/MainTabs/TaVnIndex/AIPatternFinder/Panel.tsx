import ContextBadges from "./ContextBadges";
import type { AnalogFan, FanTarget } from "./fan";
import Catalog, { type Library } from "./Catalog";
import { useEffect, useRef, useState } from "react";
import { ScanLine, Upload, Undo2, Share2, Bookmark, ChartNoAxesCombined } from "lucide-react";
import { AUTH_SIGNOUT_EVENT, getAccessToken } from "../../../../services/api";
import { fetchMarketJson } from "../../../../services/marketDataClient";
import { useWatchlists } from "../../../../hooks/useWatchlists";
import { useEliteDecision } from "../../../../hooks/elite10/useEliteCenter";
import type { MarketFeatures } from "../../../../hooks/useMarketFeatures";
import { eliteStripGroups } from "../EliteHlStrip";
import { Pad, Importer } from "./Editor";
import { line, norm, resize, smooth } from "./geometry";
import "./finder.css";

const names: Record<string, string> = {
  vcp: "VCP",
  up: "Xu hướng tăng",
  breakout: "Phá vỡ",
  cup: "Cốc tay cầm",
  double: "Hai đáy",
  flag: "Cờ tăng",
  recovery: "Hồi chữ V",
  round: "Đáy tròn",
  shoulders: "Vai đầu vai",
  down: "Xu hướng giảm",
};
const labels: Record<string, string> = {
  C10: "Giá > EMA10",
  C20: "Giá > EMA20",
  C50: "Giá > EMA50",
  C200: "Giá > EMA200",
  "10>20": "EMA10 > 20",
  "20>50": "EMA20 > 50",
  "50>200": "EMA50 > 200",
  rising: "EMA20 tăng",
  retest: "Retest EMA20",
  cross: "Cắt lên EMA20",
  near: "Cách EMA20 ≤ 2%",
  cluster: "EMA 10/20/50 tụ ≤ 3%",
  rvol: "RVOL20 ≥ 1,5",
  rsi: "RSI đơn 14 > 50",
  obv: "OBV 20 tăng",
  cmf: "CMF20 dương",
  roc: "ROC20 dương",
  liquid: "Trung vị GT 20 ≥ 5 tỷ",
};
type ProOptions = { multiScale?: boolean; volumeWeight?: number; radar?: boolean };
type Query = {
  proOptions?: ProOptions;
  window: number;
  min: number;
  where: string;
  mode: string;
  logic: string;
  filters: string[];
  scope: string[] | null;
  preset?: string;
  series?: number[];
  symbol?: string;
  from?: string;
  to?: string;
};
type Hit = {
  coiling?: { state: string; coilingScore: number } | null;
  microFlags?: string[];
  matchedWindow?: number;
  volScore?: number | null;
  volumeSlope?: number | null;
  excess5?: number | null;
  excess10?: number | null;
  excess20?: number | null;
  excess60?: number | null;
  fallbackDates?: string[];
  name?: string;
  before?: number[];
  symbol: string;
  exchange: string;
  sector: string;
  price: number;
  change: number;
  score: number;
  parts: Record<string, number | null>;
  checks: Record<string, string>;
  depths: number[];
  reasons: string[];
  start: string;
  end: string;
  bars: number[][];
  after: number[];
  future: ({ h: number; ret: number; mae: number; mfe: number } | null)[];
};
type Result = {
  analogFan?: AnalogFan | null;
  beatVniRate?: Record<number, number | null>;
  sampleSize?: Record<number, number>;
  template: number[];
  asOf: string;
  pending?: string[];
  total: number;
  skipped: number;
  scanned: number;
  near: boolean;
  rows: Hit[];
  sourceEnd?: string;
  version: string;
};
type Saved = {
  pending?: number;
  sourceEnd?: string;
  attempt?: string;
  id: string;
  name: string;
  query: Query;
  watch: boolean;
  asOf?: string;
  events?: { symbol: string; type: string }[];
};
type Props = {
  source?: { symbol: string };
  features: MarketFeatures;
  open: (s: string, h: { start: string; end: string; label: string; fan?: FanTarget }) => void;
  vision: (s: string) => void;
  visible: boolean;
};
const initial: Query = {
  preset: "vcp",
  window: 63,
  min: 65,
  where: "now",
  mode: "original",
  logic: "all",
  filters: [],
  scope: null,
};
const fmt = (n: number, d = 1) => n.toLocaleString("vi-VN", { maximumFractionDigits: d });
const pct = (n: number) => (n > 0 ? "+" : "") + fmt(n * 100, 2) + "%";
const base = "/api/market/pattern-finder/";
async function call<T>(path: string, body?: unknown, signal?: AbortSignal) {
  const token = await getAccessToken();
  if (!token) throw Error("Đăng nhập để quét hoặc lưu mẫu.");
  return fetchMarketJson<T>(
    base + path,
    {},
    {
      signal,
      headers: { authorization: "Bearer " + token, "content-type": "application/json" },
      ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
    },
  );
}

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
      <rect x={x} y="-5" width={320 - x} height="140" fill="#4387fa" opacity=".15" />
      <polyline points={line(norm(all), 320, 130)} stroke="#39dfbb" strokeWidth="1.35" fill="none" />
      <polyline
        transform={"translate(" + x + " 0)"}
        points={line(guide, 320 - x, 130)}
        stroke="#ffce59"
        strokeWidth="2"
        strokeDasharray="5 3"
        fill="none"
      />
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
          fill = end >= o ? "#20d6a2" : "#ff6374",
          vol = (27 * (v ?? 0)) / max;
        return (
          <g key={i} fill={fill}>
            <line x1={x} x2={x} y1={y(h)} y2={y(l)} stroke={fill} strokeWidth=".9" />
            <rect x={x - w / 2} y={y(Math.max(o, end))} width={w} height={Math.max(1, Math.abs(y(o) - y(end)))} />
            <rect x={x - w / 2} width={w} y={171 - vol} height={vol} opacity=".44" />
          </g>
        );
      })}
      <polyline
        fill="none"
        points={t.map((v, i) => dx / 2 + ((320 - dx) * i) / (t.length - 1) + "," + y(bottom + span * v)).join(" ")}
        stroke="#ffce59"
        strokeWidth="2"
        strokeDasharray="5 3"
      />
    </svg>
  );
}

function Results({ r, open, vision }: { r: Result; open: Props["open"]; vision: Props["vision"] }) {
  const [compact, compactMode] = useState(true);
  const [sector, filter] = useState(""),
    [page, move] = useState(0),
    [sort, order] = useState("score"),
    [dense, density] = useState(false),
    [single, toggle] = useState(false),
    [compare, set] = useState<string[]>([]);
  const size = dense && !single ? 12 : 6;
  const rows = r.rows
    .filter((x) => !sector || x.sector === sector)
    .sort((a, b) => (sort === "score" ? b.score - a.score : b.end.localeCompare(a.end)));
  const selected = r.rows.filter((x) => compare.includes(x.symbol));
  return (
    <div className="pf-box">
      <div className="pf-row">
        <h3>{r.total} kết quả</h3>
        <select
          aria-label="Lọc ngành trong kết quả"
          value={sector}
          onChange={(e) => {
            filter(e.target.value);
            move(0);
          }}
        >
          <option value="">Tất cả ngành</option>
          {Array.from(new Set(r.rows.map((x) => x.sector))).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select
          aria-label="Sắp xếp"
          value={sort}
          onChange={(e) => {
            order(e.target.value);
            move(0);
          }}
        >
          <option value="score">Khớp cao nhất</option>
          <option value="date">Mới nhất</option>
        </select>
        {!single && (
          <button
            aria-pressed={dense}
            onClick={() => {
              density(!dense);
              move(0);
            }}
          >
            {dense ? "6 mã / trang" : "12 mã / trang"}
          </button>
        )}
        <button
          onClick={() => {
            toggle(!single);
            move(0);
          }}
        >
          {single ? "Lưới" : "Danh sách"}
        </button>
        <button onClick={() => compactMode(!compact)}>
          {compact ? "Nến & khối lượng" : "Đường giá & vùng khớp"}
        </button>
        <span className="pf-green">━ Giá</span>
        <span className="pf-amber">┄ Mẫu vẽ</span>
      </div>
      <small>
        Chốt {r.asOf} · {r.scanned} mã đủ chuỗi · Bỏ {r.skipped} mã · Giá điều chỉnh · {r.version} · Trừ phiên tạm
        ngừng chuyển sàn đã xác nhận
        {r.sourceEnd ? " · Mẫu đến " + r.sourceEnd : ""}
      </small>
      {r.beatVniRate && (
        <div className="pf-box">
          <b>Vượt VN-Index · các kết quả đủ dữ liệu trên danh sách trả về</b>
          <div className="pf-row">
            {[5, 10, 20, 60].map((h) => (
              <small key={h}>
                {h} phiên · {r.beatVniRate?.[h] != null ? fmt(100 * r.beatVniRate[h]) + "%" : "—"} · n=
                {r.sampleSize?.[h] ?? 0}
              </small>
            ))}
          </div>
          <small>
            {r.analogFan
              ? "P25–P50–P75 · " +
                r.analogFan.count +
                " mẫu trong top 10 đủ 20 phiên · xem trên biểu đồ ngày cùng phiên chốt"
              : "Chưa đủ hai quỹ đạo hoàn chỉnh trong top 10"}{" "}
            · Mô phỏng lịch sử, có thể có thiên lệch chọn mẫu.
          </small>
        </div>
      )}
      {!!r.pending?.length && (
        <p className="pf-amber">
          {r.pending.length} mã chờ dữ liệu phiên, khối lượng hoặc bộ lọc · {r.pending.slice(0, 8).join(", ")}
          {r.pending.length > 8 ? "…" : ""}
        </p>
      )}
      {r.total > 60 && <p>Hiển thị và lọc trong 60 kết quả đầu.</p>}
      {r.near && (
        <p className="pf-amber">
          Không có mã đạt ngưỡng.{" "}
          {rows.length ? "Các mẫu gần nhất bên dưới chưa đạt." : "Thử nới bộ lọc hoặc chọn mẫu khác."}
        </p>
      )}
      {selected.length > 0 && (
        <div className="pf-compare">
          <b>Đối chiếu · {selected.map((x) => x.symbol).join(" / ")}</b>
          <svg viewBox="0 0 400 112" className="pf-mini">
            {[r.template, ...selected.map((x) => norm(x.bars.map((b) => b[3])))].map((a, i) => (
              <polyline
                key={i}
                points={line(a, 400, 110)}
                stroke={["#f8be50", "#12e3be", "#7b9cff"][i]}
                fill="none"
                strokeDasharray={i ? undefined : "4 3"}
                strokeWidth="1.7"
              />
            ))}
          </svg>
          <button onClick={() => set([])}>Đóng so sánh</button>
        </div>
      )}
      <div className={single ? "pf-list" : dense ? "pf-grid pf-dense" : "pf-grid"}>
        {rows.slice(page * size, (page + 1) * size).map((x) => (
          <article key={x.symbol}>
            <div className="pf-row">
              <strong>{x.symbol}</strong>
              <small>{x.exchange}</small>
              {!!x.fallbackDates?.length && (
                <small className="pf-amber">VNDirect · {x.fallbackDates.join(", ")}</small>
              )}
              <b className={r.near ? "pf-amber" : "pf-green"}>{fmt(x.score)}%</b>
            </div>
            <div className={x.change >= 0 ? "pf-green" : "pf-red"}>
              {fmt(x.price, 0)}　{pct(x.change)}
            </div>
            {x.microFlags && (
              <>
                <ContextBadges symbol={x.symbol} />
                <div className="pf-row">
                  {x.matchedWindow && <small>{x.matchedWindow} phiên</small>}
                  {x.volScore !== undefined && (
                    <small>
                      {x.volScore == null
                        ? "Thiếu mẫu khối lượng · chỉ chấm giá"
                        : "Khớp KL " + fmt(x.volScore) + "%" + ((x.volumeSlope ?? 0) < 0 ? " · dốc cuối giảm" : "")}
                    </small>
                  )}
                  {x.coiling === null ? (
                    <small>Thiếu dữ liệu nén</small>
                  ) : (
                    x.coiling && (
                      <b className={x.coiling.state === "COILING_READY" ? "pf-green" : ""}>
                        {x.coiling.state === "COILING_READY" ? "COILING_READY" : "Nén"} ·{" "}
                        {fmt(x.coiling.coilingScore)}/100
                      </b>
                    )
                  )}
                </div>
                {x.microFlags.map((flag) => (
                  <small key={flag} className="pf-amber">
                    {flag === "UPPER_WICK"
                      ? "⚠ Râu trên dài khi vượt đỉnh"
                      : "⚠ Biên độ tăng trên nền thanh khoản thấp · chưa xác minh ATC"}
                  </small>
                ))}
              </>
            )}
            {x.name && <small>{x.name}</small>}
            {compact ? <ContextChart row={x} template={r.template} /> : <Chart row={x} template={r.template} />}
            <small>
              {x.start} → {x.end}
            </small>
            {x.reasons.length > 0 && <p className="pf-amber">{x.reasons.join(" · ")}</p>}
            <div className="pf-row">
              <button
                onClick={() =>
                  open(x.symbol, {
                    start: x.start,
                    end: x.end,
                    label: "AI Pattern Finder",
                    ...(r.analogFan ? { fan: { ticker: x.symbol, asOf: r.asOf, analogFan: r.analogFan } } : {}),
                  })
                }
              >
                Xem biểu đồ ↗
              </button>
              <button
                aria-label={"So sánh " + x.symbol}
                aria-pressed={compare.includes(x.symbol)}
                onClick={() =>
                  set(
                    compare.includes(x.symbol)
                      ? compare.filter((k) => k !== x.symbol)
                      : [...compare.slice(-1), x.symbol],
                  )
                }
              >
                ⇄
              </button>
            </div>
            <details>
              <summary>Xem căn cứ</summary>
              <p>
                {x.sector} · Sai lệch hình dạng {fmt(100 - x.parts.shape!)} điểm
              </p>
              {Object.entries(x.parts).map(
                ([k, v]) =>
                  v != null && (
                    <small key={k}>
                      {k} {fmt(v)} / 100　
                    </small>
                  ),
              )}
              {!!x.depths.length && <p>Nhịp hồi {x.depths.map((d) => fmt(d * 100) + "%").join(" → ")}</p>}
              {Object.entries(x.checks).map(([k, v]) => (
                <p key={k}>
                  {labels[k]} · {v}
                </p>
              ))}
              {x.future.length > 0 && (
                <>
                  <b>Diễn biến sau mẫu</b>
                  {x.after.length > 1 && (
                    <svg viewBox="0 0 200 50" className="pf-mini">
                      <polyline points={line(norm([x.price, ...x.after]), 200, 48)} stroke="#46d4fa" fill="none" />
                    </svg>
                  )}
                  {x.future.map((f, i) => (
                    <p key={i}>
                      {[5, 10, 20, 60][i]} phiên ·{" "}
                      {r.beatVniRate && (
                        <span>
                          Vượt VN-Index{" "}
                          {[x.excess5, x.excess10, x.excess20, x.excess60][i] == null
                            ? "—"
                            : pct([x.excess5, x.excess10, x.excess20, x.excess60][i]!)}{" "}
                          ·{" "}
                        </span>
                      )}
                      {f ? pct(f.ret) + " · MAE " + pct(f.mae) + " · MFE " + pct(f.mfe) : "Chưa đủ nến"}
                    </p>
                  ))}
                </>
              )}
              <button onClick={() => vision(x.symbol)}>
                AI Chart Vision{x.future.length ? " · dữ liệu hiện tại" : ""}
              </button>
            </details>
          </article>
        ))}
      </div>
      <div className="pf-row">
        <button disabled={!page} onClick={() => move(page - 1)}>
          ‹ Trước
        </button>
        {page + 1}/{Math.max(1, Math.ceil(rows.length / size))}
        <button disabled={(page + 1) * size >= rows.length} onClick={() => move(page + 1)}>
          Sau ›
        </button>
      </div>
    </div>
  );
}

export default function Panel({ source, features: f, open, vision, visible }: Props) {
  const [q, update] = useState(initial),
    [tab, select] = useState("Tự thiết kế"),
    [templates, load] = useState<Record<string, number[]>>({});
  const [past, back] = useState<Query[]>([]),
    [future, next] = useState<Query[]>([]),
    [file, setFile] = useState<File>(),
    [busy, wait] = useState(false),
    [err, error] = useState(""),
    [name, title] = useState(""),
    [watch, track] = useState(false);
  const [saved, list] = useState<Saved[]>([]),
    [result, show] = useState<{ key: string; r: Result }>(),
    [scope, universe] = useState("all"),
    [custom, type] = useState("");
  const { active } = useWatchlists(),
    { data } = useEliteDecision(scope === "portfolio");
  const output = useRef<HTMLDivElement>(null);
  const req = useRef<AbortController>(),
    input = useRef<HTMLInputElement>(null),
    generation = useRef(0);
  const symbols =
    scope === "watch"
      ? active.tickers
      : scope === "portfolio"
        ? eliteStripGroups(data).portfolio.map((x) => x.ticker)
        : scope === "custom"
          ? custom
              .toUpperCase()
              .split(/[,;\s]+/)
              .filter(Boolean)
          : null;
  const scopeControls = (
    <>
      <select aria-label="Phạm vi" value={scope} onChange={(e) => universe(e.target.value)}>
        <option value="all">Toàn bộ kho quét</option>
        <option value="watch">Theo dõi · {active.name}</option>
        <option value="portfolio">Danh mục Elite HL</option>
        <option value="custom">Nhập danh sách</option>
      </select>
      {scope === "custom" && (
        <input placeholder="FPT, MBB, HPG" value={custom} onChange={(e) => type(e.target.value)} />
      )}
    </>
  );
  const [catalogContext, setCatalogContext] = useState(false);
  const [target, setTarget] = useState<string>();
  const [catalog, setCatalog] = useState<Library>(),
    [reload, refresh] = useState(0),
    [loadingRules, setLoading] = useState(false),
    [freeze, pin] = useState(true);
  const scopeKey = JSON.stringify(symbols);
  useEffect(() => {
    if (!visible || tab !== "Mẫu có sẵn" || file) return;
    const ac = new AbortController();
    setCatalog(undefined);
    setLoading(false);
    error("");
    const scope = JSON.parse(scopeKey);
    if (scope && !scope.length) {
      error("Danh sách mã trống");
      return;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      void call<Library>("catalog", { scope }, ac.signal)
        .then((data) => {
          if (!ac.signal.aborted) setCatalog(data);
        })
        .catch((e) => {
          if (!ac.signal.aborted) notify(e);
        })
        .finally(() => {
          if (!ac.signal.aborted) setLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [tab, scopeKey, visible, reload, file]);
  const unsupported =
    ((q.mode === "advanced" || !!q.proOptions) && !f.finderAdvanced) || (q.where === "history" && !f.finderHistory);
  function restoreDrawing({ series, preset, symbol, from, to }: Query) {
    edit({ series, preset, symbol, from, to });
  }
  const payload = { ...q, scope: symbols };
  const key = JSON.stringify(payload);
  const values = q.series ?? resize(templates[q.preset ?? ""] ?? [0.5, 0.5]);
  const notify = (e: unknown) => error(e instanceof Error ? e.message : "Không thể đọc dữ liệu");
  const edit = (patch: Partial<Query>) => {
    update({ ...q, ...patch });
    error("");
  };
  function change(patch: Partial<Query>) {
    back([...past.slice(-29), q]);
    next([]);
    edit({ series: undefined, preset: undefined, symbol: undefined, from: undefined, to: undefined, ...patch });
  }
  function restore(x: Query) {
    req.current?.abort();
    show(undefined);
    wait(false);
    generation.current++;
    update(x);
    universe(x.scope ? "custom" : "all");
    type(x.scope?.join(",") ?? "");
    select("Tự thiết kế");
    back([]);
    next([]);
    error("");
    track(false);
    pin(true);
    setFile(undefined);
  }
  useEffect(() => {
    if (!visible) return;
    let abort: AbortController | undefined;
    function checkStatus() {
      abort?.abort();
      const request = new AbortController();
      abort = request;
      fetchMarketJson<{ templates: Record<string, number[]>; target?: string }>(
        base + "status",
        {},
        { signal: request.signal },
      )
        .then((x) => {
          if (request.signal.aborted) return;
          load(x.templates);
          setTarget(x.target);
        })
        .catch((e) => {
          if (!request.signal.aborted) notify(e);
        });
    }
    checkStatus();
    window.addEventListener("focus", checkStatus);
    return () => {
      abort?.abort();
      window.removeEventListener("focus", checkStatus);
    };
  }, [visible]);
  useEffect(() => {
    function clear() {
      setCatalogContext(false);
      generation.current++;
      setCatalog(undefined);
      req.current?.abort();
      wait(false);
      list([]);
      show(undefined);
      restore(initial);
      title("");
      track(false);
      error("");
    }

    window.addEventListener(AUTH_SIGNOUT_EVENT, clear);
    return () => {
      generation.current++;
      req.current?.abort();
      window.removeEventListener(AUTH_SIGNOUT_EVENT, clear);
    };
  }, []);
  useEffect(() => {
    if (source) {
      restore({ ...initial, preset: undefined, symbol: source.symbol });
    }
  }, [source]);
  useEffect(() => {
    if (!f.finderImage) {
      setFile(undefined);
      return;
    }
    if (!visible) return;
    const paste = (e: ClipboardEvent) => {
      const img = e.clipboardData?.files[0];
      if (img?.type.startsWith("image/")) {
        e.preventDefault();
        setFile(img);
      }
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [visible, f.finderImage]);
  async function scan() {
    if (unsupported) {
      error("Cần đổi chế độ trước khi quét");
      return;
    }
    if (symbols && !symbols.length) {
      error("Danh sách mã trống");
      return;
    }
    req.current?.abort();
    const ac = new AbortController();
    req.current = ac;
    wait(true);
    error("");
    show(undefined);
    try {
      const r = await call<Result>("search", payload, ac.signal);
      if (!ac.signal.aborted) {
        show({ key, r });
        if (output.current && output.current.getBoundingClientRect().width < 890)
          output.current.scrollIntoView({ block: "start" });
      }
    } catch (e) {
      if (!ac.signal.aborted) notify(e);
    } finally {
      if (req.current === ac) wait(false);
    }
  }
  async function importPattern() {
    try {
      const text = await navigator.clipboard.readText();
      if (text.length > 24000) throw Error();
      const a = JSON.parse(text);
      const pro = a.proOptions;
      if (
        pro !== undefined &&
        (!f.finderAdvanced ||
          !pro ||
          typeof pro !== "object" ||
          Array.isArray(pro) ||
          Object.entries(pro).some(([k, v]) =>
            k === "volumeWeight"
              ? typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1
              : !["radar", "multiScale"].includes(k) || typeof v !== "boolean",
          ))
      )
        throw Error();
      const { window, min, where, mode, logic, filters, preset, symbol, from, to, series } = a;
      if (
        ![21, 63, 126, 252].includes(window) ||
        !Number.isFinite(min) ||
        min < 0 ||
        min > 100 ||
        !["now", "history"].includes(where) ||
        !["original", "advanced"].includes(mode) ||
        !["any", "all"].includes(logic) ||
        (where === "history" && !f.finderHistory) ||
        (mode === "advanced" && !f.finderAdvanced) ||
        !Array.isArray(filters) ||
        filters.length > 18 ||
        !filters.every((v) => typeof v === "string" && Object.prototype.hasOwnProperty.call(labels, v)) ||
        [preset, symbol, series].filter((v) => v != null).length !== 1 ||
        (preset != null && (typeof preset !== "string" || !Object.prototype.hasOwnProperty.call(names, preset))) ||
        (symbol != null && (typeof symbol !== "string" || !/^[A-Z][A-Z0-9]{2}$/.test(symbol))) ||
        [from, to].some((v) => v != null && (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v))) ||
        (series != null &&
          (!Array.isArray(series) ||
            series.length < 3 ||
            series.length > 512 ||
            !series.every((v) => Number.isFinite(v) && v >= 0 && v <= 1) ||
            Math.max(...series) === Math.min(...series)))
      )
        throw Error();
      restore({
        proOptions: pro,
        window,
        min,
        where,
        mode,
        logic,
        filters,
        preset,
        symbol,
        from,
        to,
        series,
        scope: null,
      });
    } catch {
      error("Không thể đọc mẫu. Kiểm tra quyền dán, định dạng và chế độ đang bật.");
    }
  }
  async function library(body?: unknown) {
    const id = ++generation.current;
    error("");
    try {
      const rows = await call<Saved[]>("saved", body);
      if (id === generation.current) {
        list(rows);
        if (body && typeof body === "object" && "query" in body) select("Đã lưu");
      }
    } catch (e) {
      if (id === generation.current) notify(e);
    }
  }
  const presets = (
    <div className="pf-presets">
      {Object.entries(templates).map(([k, v]) => (
        <button
          key={k}
          aria-pressed={q.preset === k}
          onClick={() => {
            change({ preset: k });
            select("Tự thiết kế");
          }}
        >
          <svg viewBox="0 0 62 24">
            <polyline points={line(v, 62, 21)} stroke="#48c6ff" strokeWidth="2" fill="none" />
          </svg>
          {names[k]}
        </button>
      ))}
    </div>
  );
  return (
    <div className="tw-scope pf">
      <header className="pf-row">
        <ChartNoAxesCombined color="#399fff" />
        <h2>AI Pattern Finder</h2>
        <small>PRO</small>
        {["Mẫu có sẵn", "Tự thiết kế", "Đã lưu"].map((t) => (
          <button
            aria-pressed={tab === t}
            key={t}
            onClick={() => {
              setFile(undefined);
              generation.current++;
              error("");
              select(t);
              if (t === "Đã lưu") void library();
            }}
          >
            {t}
          </button>
        ))}
      </header>
      {err && <p role="alert">{err}</p>}
      {file ? (
        <Importer
          key={file.name + file.lastModified + file.size}
          file={file}
          cancel={() => setFile(undefined)}
          accept={(a) => {
            change({ series: a });
            select("Tự thiết kế");
            setFile(undefined);
          }}
        />
      ) : tab === "Đã lưu" ? (
        <div className="pf-box">
          <h3>Mẫu đã lưu · theo tài khoản</h3>
          {!saved.length && <p>Chưa có mẫu được tải.</p>}
          {saved.map((x) => (
            <article key={x.id}>
              <div className="pf-row">
                <b>{x.name}</b>
                <small>{x.watch ? "Theo dõi · " + (x.asOf ?? "chờ sau phiên") : "Đã lưu"}</small>
                {x.attempt && x.attempt !== x.asOf && <small>Phiên quét · {x.attempt}</small>}
                {x.pending ? <small>Chờ quét bù · {x.pending} mã</small> : null}
                {x.sourceEnd && <small>Mẫu đến {x.sourceEnd}</small>}
                {f.finderWatch && x.query.where === "now" && (
                  <button onClick={() => library({ toggle: x.id, enabled: !x.watch })}>
                    {x.watch ? "Dừng theo dõi" : "Bật theo dõi"}
                  </button>
                )}
                <button onClick={() => restore(x.query)}>Mở mẫu</button>
                <button
                  onClick={() => {
                    if (confirm("Xóa mẫu " + x.name + "?")) void library({ remove: x.id });
                  }}
                >
                  Xóa
                </button>
              </div>
              {x.events?.map((e) => (
                <small key={e.symbol}>
                  {e.symbol} ·{" "}
                  {(
                    {
                      NEW_MATCH: "Khớp mới",
                      MATCH_IMPROVED: "Khớp tốt hơn",
                      MATCH_WEAKENED: "Khớp yếu đi",
                      NO_LONGER_MATCHED: "Mất mẫu",
                    } as Record<string, string>
                  )[e.type] ?? e.type}
                  　
                </small>
              ))}
            </article>
          ))}
        </div>
      ) : tab === "Mẫu có sẵn" ? (
        <div className="pf-box pf-library">
          <div className="pf-row">
            <h3>Thư viện quy tắc · {catalog?.asOf ?? "Phiên gần nhất"}</h3>
            {scopeControls}
            {f.finderAdvanced && (
              <label>
                <input
                  type="checkbox"
                  checked={catalogContext}
                  onChange={(e) => setCatalogContext(e.target.checked)}
                />
                Ngữ cảnh Pro
              </label>
            )}
            <button onClick={() => refresh(reload + 1)}>Quét lại</button>
          </div>
          <small>
            Quét riêng theo điều kiện từng thẻ trên nến ngày đã đóng. Các bộ lọc của bảng vẽ chỉ áp dụng trong Tự
            thiết kế.
          </small>
          {loadingRules && <p role="status">Đang kiểm tra 15 quy tắc…</p>}
          {catalog && <Catalog context={catalogContext && !!f.finderAdvanced} data={catalog} open={open} />}
        </div>
      ) : (
        <div className="pf-work">
          <div ref={output}>
            {busy ? (
              <div className="pf-box" role="status">
                Đang quét kho nến đã đóng…{" "}
                <button
                  onClick={() => {
                    req.current?.abort();
                    wait(false);
                  }}
                >
                  Hủy
                </button>
              </div>
            ) : result?.key === key ? (
              <>
                {target && result.r.asOf < target && (
                  <p role="status" className="pf-amber">
                    Kết quả phiên {result.r.asOf} · Đã có phiên {target}. Quét lại để cập nhật.
                  </p>
                )}
                <Results key={key} r={result.r} open={open} vision={vision} />
              </>
            ) : (
              <div className="pf-box pf-empty">
                <ScanLine size={42} />
                <h3>
                  {q.symbol ? "Tìm biểu đồ tương tự " + q.symbol : q.preset ? names[q.preset] : "Mẫu tự thiết kế"}
                </h3>
                <p>
                  {result
                    ? "Đã đổi tham số. Quét lại để cập nhật."
                    : "Vẽ từ trái sang phải, chọn một mẫu hoặc lấy đoạn giá từ biểu đồ."}
                </p>
                {!q.symbol && (
                  <svg viewBox="0 0 400 155" className="pf-mini">
                    <polyline
                      points={line(values, 400, 150)}
                      fill="none"
                      stroke="#edbe58"
                      strokeDasharray="5 3"
                      strokeWidth="2"
                    />
                  </svg>
                )}
                <p>So khớp hình dạng trên giá đóng cửa điều chỉnh. Độ khớp không phải xác suất tăng giá.</p>
              </div>
            )}
          </div>
          <aside className="pf-box">
            {unsupported && (
              <p role="alert">
                Chế độ đã lưu đang tắt.{" "}
                <button onClick={() => edit({ mode: "original", where: "now", proOptions: undefined })}>
                  Dùng cơ bản · phiên mới nhất
                </button>
              </p>
            )}
            <div className="pf-row">
              <h3>Vẽ mô hình</h3>
              {f.finderImage && (
                <>
                  <input
                    hidden
                    ref={input}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      setFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  <button onClick={() => input.current?.click()}>
                    <Upload size={15} /> Tải ảnh
                  </button>
                </>
              )}
            </div>
            {q.symbol != null ? (
              <>
                <label>
                  Mã gốc
                  <input
                    value={q.symbol}
                    maxLength={3}
                    onChange={(e) => edit({ symbol: e.target.value.toUpperCase() })}
                  />
                </label>
                <label>
                  Từ
                  <input
                    type="date"
                    value={q.from ?? ""}
                    onChange={(e) => edit({ from: e.target.value || undefined })}
                  />
                </label>
                <label>
                  Đến
                  <input
                    type="date"
                    value={q.to ?? ""}
                    onChange={(e) => edit({ to: e.target.value || undefined })}
                  />
                </label>
                <button onClick={() => change({ preset: "vcp" })}>Về bảng vẽ</button>
              </>
            ) : (
              <>
                <Pad values={values} change={(series) => change({ series })} />
                <div className="pf-row">
                  <button onClick={() => change({ symbol: "" })}>Dùng mã</button>
                  <button onClick={() => change({ series: Array(96).fill(0.5) })}>Xóa hết</button>
                  <button onClick={() => change({ series: values.map((v) => 1 - v) })}>Đảo chiều</button>
                  <button onClick={() => change({ series: smooth(values, 65) })}>Làm mượt</button>
                </div>
              </>
            )}
            <div className="pf-row">
              <button
                disabled={!past.length}
                onClick={() => {
                  next([q, ...future]);
                  restoreDrawing(past[past.length - 1]);
                  back(past.slice(0, -1));
                }}
              >
                <Undo2 size={14} />
                Hoàn tác
              </button>
              <button
                disabled={!future.length}
                onClick={() => {
                  back([...past, q]);
                  restoreDrawing(future[0]);
                  next(future.slice(1));
                }}
              >
                Làm lại
              </button>
            </div>
            <div className="pf-row">
              Khung quét{" "}
              {[
                [21, "1T"],
                [63, "3T"],
                [126, "6T"],
                [252, "1N"],
              ].map(([n, l]) => (
                <button key={n} aria-pressed={q.window === n} onClick={() => edit({ window: +n })}>
                  {l}
                </button>
              ))}
            </div>
            {scopeControls}
            <div className="pf-row">
              <button aria-pressed={q.where === "now"} onClick={() => edit({ where: "now" })}>
                Đang hình thành
              </button>
              {f.finderHistory && (
                <button aria-pressed={q.where === "history"} onClick={() => edit({ where: "history" })}>
                  Trong năm qua
                </button>
              )}
            </div>
            <div className="pf-row">
              <label>
                Độ khớp ≥ {q.min}%
                <input type="range" value={q.min} onChange={(e) => edit({ min: +e.target.value })} />
              </label>
              {f.finderAdvanced && (
                <>
                  <label>
                    <input
                      type="checkbox"
                      checked={!!q.proOptions}
                      onChange={(e) => edit({ proOptions: e.target.checked ? {} : undefined })}
                    />
                    Pro · Ngữ cảnh & lịch sử
                  </label>
                  {q.proOptions && (
                    <>
                      <label>
                        <input
                          type="checkbox"
                          checked={!!q.proOptions.multiScale}
                          onChange={(e) =>
                            edit({
                              mode: e.target.checked ? "advanced" : q.mode,
                              proOptions: {
                                ...q.proOptions,
                                multiScale: e.target.checked,
                                volumeWeight: e.target.checked ? (q.proOptions?.volumeWeight ?? 0.2) : undefined,
                              },
                            })
                          }
                        />
                        Đa tỷ lệ & Khối lượng
                      </label>
                      <label>
                        Trọng số khối lượng
                        <input
                          aria-label="Trọng số khối lượng"
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={(q.proOptions.volumeWeight ?? 0) * 100}
                          onChange={(e) =>
                            edit({ proOptions: { ...q.proOptions, volumeWeight: Number(e.target.value) / 100 } })
                          }
                        />
                      </label>
                      <small>
                        {q.symbol || ["vcp", "cup", "breakout"].includes(q.preset ?? "")
                          ? "Giá " +
                            fmt(100 - (q.proOptions.volumeWeight ?? 0) * 100, 2) +
                            "% · KL " +
                            fmt((q.proOptions.volumeWeight ?? 0) * 100, 2) +
                            "% khi có mẫu khối lượng. Thiếu KL ứng viên sẽ chờ dữ liệu."
                          : "Không có mẫu khối lượng · chỉ chấm giá."}
                      </small>
                      {q.where === "now" && (
                        <label>
                          <input
                            type="checkbox"
                            checked={!!q.proOptions.radar}
                            onChange={(e) => edit({ proOptions: { ...q.proOptions, radar: e.target.checked } })}
                          />
                          Radar Nén Sớm
                        </label>
                      )}
                      <small>RRG và cấu trúc theo dữ liệu hiện tại, không dùng để xếp hạng lịch sử.</small>
                    </>
                  )}
                </>
              )}
              {f.finderAdvanced && (
                <label>
                  <input
                    type="checkbox"
                    checked={q.mode === "advanced"}
                    onChange={(e) => edit({ mode: e.target.checked ? "advanced" : "original" })}
                  />{" "}
                  Nâng cao · DTW
                </label>
              )}
            </div>
            <details>
              <summary>Điều kiện EMA và chỉ báo · {q.filters.length}</summary>
              <select aria-label="Logic" value={q.logic} onChange={(e) => edit({ logic: e.target.value })}>
                <option value="all">Tất cả</option>
                <option value="any">Bất kỳ</option>
              </select>
              <div className="pf-presets">
                {Object.entries(labels).map(([id, l]) => (
                  <button
                    key={id}
                    aria-pressed={q.filters.includes(id)}
                    onClick={() =>
                      edit({
                        filters: q.filters.includes(id) ? q.filters.filter((k) => k !== id) : [...q.filters, id],
                      })
                    }
                  >
                    {l}
                  </button>
                ))}
              </div>
            </details>
            <label>
              <input
                type="checkbox"
                checked={q.filters.includes("liquid")}
                onChange={(e) =>
                  edit({
                    filters: e.target.checked
                      ? [...q.filters, "liquid"]
                      : q.filters.filter((id) => id !== "liquid"),
                  })
                }
              />{" "}
              Thanh khoản ≥ 5 tỷ · theo logic bộ lọc
            </label>
            <b>Mẫu nhanh</b>
            {presets}
            <button className="pf-primary" disabled={busy} onClick={scan}>
              <ScanLine size={17} />
              Quét mô hình
            </button>
            <details>
              <summary>Lưu, theo dõi và chia sẻ</summary>
              {q.symbol && !q.to && (
                <label>
                  <input type="checkbox" checked={freeze} onChange={(e) => pin(e.target.checked)} /> Khóa ngày kết
                  thúc khi lưu (bỏ chọn để trượt theo phiên)
                </label>
              )}
              <input placeholder="Tên mẫu" maxLength={60} value={name} onChange={(e) => title(e.target.value)} />
              {f.finderWatch && q.where === "now" && (
                <label>
                  <input type="checkbox" checked={watch} onChange={() => track(!watch)} /> Quét lại sau phiên
                </label>
              )}
              <div className="pf-row">
                <button
                  disabled={unsupported || !name.trim()}
                  onClick={() => library({ name, watch, freeze, query: payload })}
                >
                  <Bookmark size={15} />
                  Lưu mẫu
                </button>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(JSON.stringify({ ...payload, scope: null }));
                      error("Đã sao chép mẫu, không kèm danh sách mã.");
                    } catch {
                      error("Không thể sao chép");
                    }
                  }}
                >
                  <Share2 size={15} />
                  Sao chép
                </button>
                <button onClick={importPattern}>Dán mẫu</button>
              </div>
            </details>
            <details
              onToggle={(e) => {
                if (e.currentTarget.open) void library();
              }}
            >
              <summary>
                Mẫu của tôi ·{" "}
                {saved.reduce((n, x) => n + (x.events?.filter((e) => e.type === "NEW_MATCH").length ?? 0), 0)} khớp
                mới
              </summary>
              {saved.map((x) => (
                <button key={x.id} onClick={() => restore(x.query)}>
                  {x.name} · {x.events?.filter((e) => e.type === "NEW_MATCH").length ?? 0} mới
                </button>
              ))}
            </details>
          </aside>
        </div>
      )}
      <footer>
        Chỉ dùng để nghiên cứu hình dạng · Mẫu lịch sử dựa trên kho mã hiện có, có thể có thiên lệch sống sót.
      </footer>
    </div>
  );
}
