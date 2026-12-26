import { useEffect, useMemo, useRef, useState } from "react";
import type { Bar, PASetup, CandleFeature } from "../../../lib/price-action/types";
import type { MarketPriceActionInput } from "../../../lib/price-action/market";
import { PATTERN_VI } from "../../../lib/price-action/summary";
import { anatomy, japanese, outcome } from "../../../lib/price-action/pro";
import { assess, frame, type Scenario } from "../../../lib/price-action/replay";

const fmt = (x: number | null | undefined) =>
  x == null ? "—" : x.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
const ratio = (x: number | null) => (x == null ? "—" : fmt(x * 100) + "%");
const metric = { lower: "Bóng dưới", upper: "Bóng trên", body: "Thân", location: "Vị trí đóng" };
const samples = {
  Hammer: [0.74, 1, 0, 0.96],
  Doji: [0.49, 1, 0, 0.51],
  Marubozu: [0.01, 1, 0, 0.99],
  "Shooting Star": [0.26, 1, 0, 0.04],
};
const modes = {
  "": "Nguyên bản",
  volume: "Bỏ KL",
  breakout: "Bỏ kích hoạt",
  context: "Bỏ bối cảnh",
  failed: "Phá vỡ thất bại",
};
type Props = Omit<MarketPriceActionInput, "closed"> & {
  features: CandleFeature[];
  candle: boolean;
  focus?: { date: string };
  selected?: PASetup;
  onJump?: (date: string) => void;
};

function Dial({ value, label, amount }: { value: string; label: string; amount: number | null }) {
  return (
    <div className="pa-dial">
      <svg viewBox="0 0 180 160" aria-hidden="true">
        {[0, 1].map((i) => (
          <circle
            key={i}
            cx="90"
            cy="86"
            r="70"
            fill="none"
            className={i ? "pa-dial-arc" : "pa-dial-track"}
            strokeWidth="3"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={(i ? Math.min(1, Math.max(0, amount ?? 0)) : 1) * 75 + " 100"}
            transform="rotate(135 90 86)"
          />
        ))}
        {Array.from({ length: 55 }, (_, i) => (
          <path
            key={i}
            d={"M90 10v" + (i % 9 ? 3 : 7)}
            className="pa-dial-tick"
            transform={"rotate(" + (i * 5 - 135) + " 90 86)"}
          />
        ))}
      </svg>
      <div>
        <strong>{value}</strong>
        <span>{label}</span>
      </div>
    </div>
  );
}
function Candle({ x, b, label }: { x: number; b: Bar; label: string }) {
  const y = (p: number) => (b.high === b.low ? 145 : 238 - (184 * (p - b.low)) / (b.high - b.low));
  return (
    <g className={b.close >= b.open ? "pa-up" : "pa-down"}>
      <text x={x} y="30" textAnchor="middle">
        {label}
      </text>
      <line x1={x} x2={x} y1={y(b.high)} y2={y(b.low)} strokeWidth="4" />
      <rect
        x={x - 28}
        y={Math.min(y(b.open), y(b.close))}
        width="56"
        height={Math.max(1, Math.abs(y(b.open) - y(b.close)))}
        rx="3"
        fillOpacity=".62"
      />
      {(["high", "open", "close", "low"] as const).map((k, i) => {
        const left = k === "open" || k === "low",
          side = left ? -1 : 1;
        return (
          <g key={k}>
            <path
              d={"M" + x + " " + y(b[k]) + " h" + side * 38 + " L" + (x + side * 52) + " " + (61 + i * 56)}
              className="pa-guide"
              fill="none"
              strokeDasharray="3 3"
            />
            <text x={x + side * 56} y={65 + i * 56} textAnchor={left ? "end" : "start"}>
              {k[0].toUpperCase()} {fmt(b[k])}
            </text>
          </g>
        );
      })}
    </g>
  );
}
function Compare({ b }: { b: Bar }) {
  const [ref, setRef] = useState<keyof typeof samples>("Hammer"),
    [key, setKey] = useState<keyof typeof metric>("lower");
  const [open, high, low, close] = samples[ref],
    a = anatomy(b);
  return (
    <>
      <div className="pa-row">
        Mẫu tham chiếu
        {Object.keys(samples).map((k) => (
          <button key={k} aria-pressed={ref === k} onClick={() => setRef(k as keyof typeof samples)}>
            {k}
          </button>
        ))}
      </div>
      <div className="pa-stage">
        <div className="pa-twins">
          {[{ date: ref + " · 0–1", open, high, low, close, volume: 0 }, b].map((bar, j) => (
            <svg key={j} viewBox="0 0 320 276" role="img" aria-label={j ? "Nến thực tế" : "Nến tham chiếu"}>
              <path
                d="M6 8H314V268H6Z M6 8L22 42H298L314 8 M6 268L22 250H298L314 268 M22 42V250 M298 42V250"
                fill="none"
                className="pa-frame"
              />
              <Candle x={160} label={bar.date} b={bar} />
            </svg>
          ))}
        </div>
        <aside>
          <Dial value={ratio(a[key])} label={metric[key]} amount={a[key]} />
          {Object.entries(metric).map(([k, label]) => (
            <button key={k} aria-pressed={key === k} onClick={() => setKey(k as keyof typeof metric)}>
              {label}　{ratio(a[k as keyof typeof metric])}
            </button>
          ))}
        </aside>
      </div>
      <small>
        H−L = {fmt(a.range)} · Thân |C−O| · Bóng trên H−max(O,C) · Bóng dưới min(O,C)−L · Đóng C−L. Tỷ lệ chia cho
        H−L. Mẫu bên trái minh họa hình học.
      </small>
    </>
  );
}

function Tape({ bars, levels }: { bars: readonly Bar[]; levels?: ReturnType<typeof assess> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    if (!el || typeof CanvasRenderingContext2D === "undefined") return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const series = bars.slice(-40);
    if (!series.length) return;
    // Màu lấy từ token QUANTA (không viết cứng): tăng / giảm / cảnh báo / lưới / chữ.
    const css = getComputedStyle(el);
    const tok = (name: string) => css.getPropertyValue(name).trim() || "currentColor";
    const col = { up: tok("--q-up"), down: tok("--q-down"), warn: tok("--q-warn"), grid: tok("--q-line-2"), text: tok("--q-text-2") };
    const marks: [string, number | null | undefined, string][] = [
      ["Kích hoạt", levels?.entry, col.warn],
      ["Vô hiệu", levels?.stop, col.down],
      ["Mục tiêu", levels?.target, col.up],
    ];
    const range = marks.flatMap(([, n]) => (n != null ? [n] : []));
    const bottom = Math.min(...series.map((x) => x.low), ...range),
      top = Math.max(...series.map((x) => x.high), ...range);
    const maxVol = Math.max(1, ...series.map((x) => (Number.isFinite(x.volume) ? x.volume : 0)));
    function draw() {
      const w = el!.clientWidth,
        h = el!.clientHeight,
        dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!w || !h) return;
      el!.width = w * dpr;
      el!.height = h * dpr;
      const c = ctx!;
      c.scale(dpr, dpr);
      const gap = (w - 24) / series.length;
      const y = (price: number) => 32 + ((top - price) * (h - 120)) / (top - bottom || 1);
      c.font = "11px monospace";
      for (let i = 0; i < 6; i++) {
        c.fillStyle = col.grid;
        c.fillRect(0, 30 + (i * (h - 118)) / 5, w, 1);
      }
      series.forEach((b, i) => {
        const x = 12 + (i + 0.5) * gap,
          width = Math.max(1, gap * 0.58);
        c.fillStyle = b.close >= b.open ? col.up : col.down;
        c.fillRect(x, y(b.high), 1, Math.max(1, y(b.low) - y(b.high)));
        c.fillRect(
          x - width / 2,
          y(Math.max(b.close, b.open)),
          width,
          Math.max(1, Math.abs(y(b.open) - y(b.close))),
        );
        if (Number.isFinite(b.volume)) {
          const bar = (b.volume / maxVol) * 42;
          c.globalAlpha = 0.52;
          c.fillRect(x - width / 2, h - 22 - bar, width, bar);
          c.globalAlpha = 1;
        }
      });
      c.fillStyle = col.text;
      c.fillText(series[0].date, 10, h - 5);
      c.fillText(series[series.length - 1].date, w - 84, h - 5);
      marks.forEach(([label, n, color], i) => {
        if (n == null) return;
        c.setLineDash([5, 4]);
        c.strokeStyle = color;
        c.beginPath();
        c.moveTo(0, y(n));
        c.lineTo(w, y(n));
        c.stroke();
        c.fillStyle = color;
        c.fillText(label + " " + fmt(n), 8 + i * (w / 3), y(n) - 5);
      });
    }
    draw();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(draw);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [bars, levels]);
  return <canvas ref={canvas} aria-label="Tối đa 40 nến đã đóng và cột khối lượng tại mốc phát lại" />;
}

function Replay({ input, i, selected }: { input: MarketPriceActionInput; i: number; selected?: PASetup }) {
  const [data, setData] = useState<{
    input: MarketPriceActionInput;
    index: number;
    setups?: PASetup[];
    error?: boolean;
  }>();
  const [key, setKey] = useState(""),
    [sc, setSc] = useState<Scenario>({ omit: "" });
  const worker = useRef<Worker | null>(null);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    setData(undefined);
    if (typeof Worker === "undefined" || fallback) return;
    try {
      const w = new Worker(new URL("../../../lib/price-action/replay.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.current = w;
      w.onmessage = (e) => setData({ ...e.data, input });
      w.onerror = () => setFallback(true);
      w.postMessage({ input, index: -1 });
      return () => {
        w.onmessage = w.onerror = null;
        w.terminate();
        worker.current = null;
      };
    } catch {
      worker.current?.terminate();
      worker.current = null;
      setFallback(true);
    }
  }, [input, fallback]);
  useEffect(() => {
    if (worker.current) {
      worker.current.postMessage({ index: i });
      return;
    }
    const id = setTimeout(() => {
      try {
        setData({ input, index: i, setups: frame(input, i) });
      } catch {
        setData({ input, index: i, error: true });
      }
    }, 0);
    return () => clearTimeout(id);
  }, [input, i, fallback]);
  useEffect(() => {
    setSc({ omit: "" });
    setKey("");
  }, [selected]);
  const bars = input.bars.slice(0, i + 1);
  const list = data?.input === input && data.index === i ? (data.setups ?? []) : [];
  const s = key
    ? list.find((x) => x.id === key)
    : selected
      ? list.find(
          (x) =>
            x.confirmedDate === selected.confirmedDate &&
            x.kind === selected.kind &&
            x.patternId === selected.patternId &&
            x.direction === selected.direction,
        )
      : list[0];
  const close = bars[i].close;
  const previousId = useRef<string>();
  useEffect(() => {
    // Keep the counterfactual while the worker advances the same setup.
    if (s && s.id !== previousId.current) {
      previousId.current = s.id;
      setSc({ omit: "" });
    }
  }, [s?.id]);
  const orig = useMemo(() => (s ? assess(s, { omit: "" }, close) : undefined), [s, close]);
  const sim = useMemo(() => (s ? assess(s, sc, close) : undefined), [s, sc, close]);
  const levels = sim?.valid ? sim : undefined;
  return (
    <>
      <div className="pa-row">
        <select
          aria-label="Setup đến thời điểm này"
          value={s?.id ?? ""}
          onChange={(e) => {
            setKey(e.target.value);
            setSc({ omit: "" });
          }}
        >
          <option value="" disabled>
            Chọn setup
          </option>
          {list.map((x) => (
            <option key={x.id} value={x.id}>
              {x.confirmedDate} · {PATTERN_VI[x.patternId]} · {x.direction === "bullish" ? "Mua" : "Thoát"}
            </option>
          ))}
        </select>
        {s && (
          <b>
            {s.stateDate} · {s.stateReason}
          </b>
        )}
      </div>
      <div className="pa-stage">
        <Tape bars={bars} levels={levels} />
        <aside>
          <Dial
            amount={sim?.rr == null ? null : sim.rr / 3}
            label="R:R · thang 3R"
            value={sim?.rr == null ? "—" : fmt(sim.rr) + "R"}
          />
          <p>
            {s
              ? outcome(bars, s)
              : data?.input !== input || data.index !== i
                ? "Đang tính…"
                : data.error
                  ? "Lỗi tính toán"
                  : "Chưa có setup phù hợp tại mốc này"}
          </p>
          {s && (
            <>
              <small>
                {s.confirmedDate} · Hình thành · RVOL {fmt(s.volume.patternRvol)}
              </small>
              <small>
                RVOL kích hoạt {fmt(s.volume.triggerRvol)} · KL tăng/giảm {fmt(s.volume.upDownRatio)}
              </small>
              <small>{s.targetReferences[0]?.basis ?? "Chưa có căn cứ mục tiêu"}</small>
            </>
          )}
        </aside>
      </div>
      {s && orig && sim && (
        <>
          <div className="pa-row">
            {Object.entries(modes).map(([k, label]) => (
              <button
                key={k}
                aria-pressed={
                  sc.omit === k && (k !== "" || (sc.entry == null && sc.stop == null && sc.target == null))
                }
                onClick={() => setSc(k ? { ...sc, omit: k as Scenario["omit"] } : { omit: "" })}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="pa-row">
            {(["entry", "stop", "target"] as const).map((k, j) => (
              <label key={k}>
                {["Kích hoạt", "Vô hiệu", "Mục tiêu"][j]}{" "}
                <input
                  type="number"
                  min={1}
                  placeholder={fmt(orig[k])}
                  value={sc[k] ?? ""}
                  onChange={(e) => setSc({ ...sc, [k]: e.target.value === "" ? undefined : +e.target.value })}
                />
              </label>
            ))}
          </div>
          <div className="pa-grid">
            {[orig, sim].map((x, j) => (
              <article key={j} className="pa-card">
                <b>
                  {j ? "B · Mô phỏng" : "A · Gốc"}　{fmt(x.rr)}R
                </b>
                <p>{x.issues.join(" · ") || "Đủ các lớp kiểm tra tại kích hoạt"}</p>
                <small>
                  {fmt(x.entry)} / {fmt(x.stop)} / {fmt(x.target)}
                </small>
                <p>
                  Còn lại ·{" "}
                  {[
                    !j || sc.omit !== "context" ? (s.zoneId ? "Vùng giá" : "Bối cảnh xu hướng") : null,
                    (!j || sc.omit !== "volume") && s.volume.confirmed ? "Khối lượng" : null,
                    (!j || !["failed", "breakout"].includes(sc.omit)) &&
                    s.state === "triggered" &&
                    (!j || sc.entry == null || (close - sc.entry) * (s.direction === "bullish" ? 1 : -1) > 0)
                      ? "Kích hoạt"
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </p>
              </article>
            ))}
          </div>
          <small>
            Phản chứng chỉ thay đổi lớp kiểm tra. Ngưỡng nhập mới đối chiếu với đóng cửa tại mốc chọn. Kết quả chạm
            biên 20 nến ở trên thuộc setup gốc. Không tạo cảnh báo.
          </small>
        </>
      )}
    </>
  );
}

export default function PriceActionStudio({
  bars,
  candle,
  selected,
  focus,
  ticker,
  venue,
  moved,
  timeframe,
  priceBasis,
  onJump,
  features,
}: Props) {
  const input = useMemo(
    () => ({ bars, ticker, venue, moved, timeframe, priceBasis, closed: true }),
    [bars, ticker, venue, moved, timeframe, priceBasis],
  );
  const [index, setIndex] = useState(bars.length - 1),
    [play, setPlay] = useState(false),
    [speed, setSpeed] = useState(1),
    [blind, setBlind] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const last = bars.length - 1,
    i = Math.min(index, last),
    b = bars[i];
  useEffect(() => {
    const k = focus ? bars.findIndex((x) => x.date === focus.date) : (selected?.stateIndex ?? last);
    setIndex(k < 0 ? last : k);
    setPlay(false);
    setBlind(false);
  }, [focus, selected, last]);
  useEffect(() => {
    if (!play) return;
    if (i >= last) {
      setPlay(false);
      return;
    }
    const timer = setTimeout(() => setIndex(i + 1), 1000 / speed);
    return () => clearTimeout(timer);
  }, [play, i, last, speed]);
  const step = (n: number) => {
    setPlay(false);
    setIndex(Math.max(0, Math.min(n, last)));
  };
  const atlas = useMemo(
    () =>
      candle
        ? bars
            .map((b, k) => ({ date: b.date, names: japanese(bars, k), k }))
            .filter((x) => x.names.length)
            .reverse()
        : [],
    [bars, candle],
  );
  const names = japanese(bars, i);
  const [match, setMatch] = useState("");
  const hasFocus = focus == null || bars.some((x) => x.date === focus.date);
  if (!b) return <p className="pa-warn">Chưa có nến đã đóng để mô phỏng.</p>;
  return (
    <div ref={box} className="pa-lab">
      <div className="pa-head">
        <b>
          {candle ? "Giải phẫu nến" : "Phát lại setup"} · {ticker} · {b.date}
        </b>
        <span className="pa-warn">MÔ PHỎNG</span>
        {document.fullscreenEnabled && (
          <button
            onClick={() =>
              void (
                document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen()
              )?.catch(() => {})
            }
          >
            ⛶ Toàn màn hình
          </button>
        )}
      </div>
      <div className="pa-row">
        <button onClick={() => step(i - 1)} disabled={!i}>
          ◀ Trước
        </button>
        <button
          onClick={() => {
            if (i === last) setIndex(Math.max(0, last - 39));
            setPlay(!play);
          }}
        >
          {play ? "Tạm dừng" : "▶ Phát"}
        </button>
        <button onClick={() => step(i + 1)} disabled={i === last}>
          Sau ▶
        </button>
        <input
          aria-label="Mốc phát lại"
          type="range"
          min="0"
          max={last}
          value={i}
          onChange={(e) => step(+e.target.value)}
        />
        <select aria-label="Tốc độ" value={speed} onChange={(e) => setSpeed(+e.target.value)}>
          {[1, 2, 4].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
        <button onClick={() => step(last)}>Cuối</button>
        <button
          aria-pressed={blind}
          onClick={() => {
            if (!blind) step(Math.max(0, last - 40));
            setBlind(!blind);
          }}
        >
          Ẩn kết quả
        </button>
        <button onClick={() => onJump?.(b.date)}>Đến biểu đồ ↗</button>
      </div>
      {!hasFocus && <p className="pa-warn">Ngày chọn chưa có nến đóng hợp lệ. Mốc hiển thị {b.date}.</p>}
      <p>
        O {fmt(b.open)}　H {fmt(b.high)}　L {fmt(b.low)}　C {fmt(b.close)}　KL{" "}
        {fmt(Number.isFinite(b.volume) ? b.volume : null)}　Biên độ / ATR {fmt(features[i]?.rangeAtr)}
      </p>
      {blind ? (
        <Tape bars={bars.slice(0, i + 1)} />
      ) : candle ? (
        <>
          <Compare b={b} />
          <b>{names.join(" · ") || "Chưa khớp mẫu bổ sung"}</b>
          <small>
            Quy tắc mô tả v1 · Doji ≤10% thân, Marubozu ≥95%, búa có bóng ≥2 thân và bóng đối diện ≤10%, bối cảnh
            theo ba bước đóng cửa trước.
          </small>
          <details>
            <summary>Thư viện nến bổ sung · {atlas.length} mốc trên toàn chuỗi</summary>
            <select aria-label="Lọc nến Nhật" value={match} onChange={(e) => setMatch(e.target.value)}>
              <option value="">Tất cả</option>
              {[...new Set(atlas.flatMap((x) => x.names))].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <div className="pa-log">
              {atlas
                .filter((x) => !match || x.names.includes(match))
                .map((x) => (
                  <div className="pa-row" key={x.k}>
                    <button onClick={() => step(x.k)}>
                      {x.date} · {x.names.join(" · ")}
                    </button>
                  </div>
                ))}
            </div>
          </details>
        </>
      ) : (
        <Replay input={input} i={i} selected={selected} />
      )}
    </div>
  );
}
