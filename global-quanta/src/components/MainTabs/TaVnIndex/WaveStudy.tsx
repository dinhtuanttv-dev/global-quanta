import { useEffect, useMemo, useState } from "react";
import { useElliottHistory, type ElliottHistory } from "../../../hooks/useElliottHistory";
import {
  buildElliottMap,
  nextWaveSpec,
  pointsOf,
  positionPath,
  type WaveCount,
} from "../../../lib/quant-core/elliott/v5";
import {
  audit,
  branches,
  channel,
  channelPoints,
  convergence,
  degrees,
  measurement,
  readNumber,
  sensitivity,
} from "../../../lib/quant-core/elliott/v51/geometry";
import {
  aggregate,
  discontinuous,
  duration,
  momentum,
  normalize,
  retest,
  type Bar,
  type Frame,
  type Period,
  type Region,
} from "../../../lib/quant-core/elliott/v51/series";
import {
  assess,
  fingerprint,
  readJournal,
  verdict,
  type Evidence,
  type Revision,
} from "../../../lib/quant-core/elliott/v51/journal";
import { WaveStudyChart, fmt51 as fmt } from "./WaveStudyChart";
import { clockComparison, compare, guideTests, hypotheses } from "../../../lib/quant-core/elliott/v51/review";
import "./wave-study.css";

interface Props {
  ticker: string;
  history?: ElliottHistory | null;
  bars: Bar[];
  counts: WaveCount[];
  selected?: string;
}
const states = {
  waiting: "Chờ phá",
  broken: "Đã phá",
  testing: "Đang kiểm tra",
  held: "Giữ vùng",
  failed: "Mất vùng",
  gap: "Nhảy qua vùng",
  expired: "Hết hạn",
  missing: "Thiếu dữ liệu",
};
const tabs = ["Đo lường", "Kiểm luật", "Kênh & vùng giá", "Phản chứng", "Nhật ký"];
const evidence = { zone: "Giữ vùng", channel: "Trong kênh", rsi: "RSI" };
const units = { D: "Ngày", W: "Tuần", M: "Tháng" };
const show = (v: boolean | null) => (v == null ? "Chưa rõ" : v ? "Đạt" : "Chưa đạt");
const last = <T,>(xs: T[]) => xs[xs.length - 1];

function policyLabel(raw: string) {
  try {
    const p = JSON.parse(raw);
    const labels: Record<string, string> = { base: "Cơ sở", guide: "Tham khảo", final: "Cuối" };
    return [
      p.branch,
      labels[p.kind],
      p.log ? "Log" : "Tuyến tính",
      "Tỷ lệ " + fmt(p.ratio),
      "Mục tiêu " + fmt(p.target),
      "Kích hoạt " + fmt(p.trigger),
      p.zone ? "Vùng " + fmt(p.zone.low) + "–" + fmt(p.zone.high) : "Chưa khóa vùng",
      p.base,
    ]
      .filter(Boolean)
      .join(" · ");
  } catch {
    return "Không đọc được thông số";
  }
}
export default function WaveStudy(props: Props) {
  const [frame, setFrame] = useState<Frame>("M");
  const { history: h, ticker, bars } = props;
  const benchmark = useElliottHistory(ticker === "VNINDEX" ? null : "VNINDEX", "D").data;
  const input = useMemo(() => {
    try {
      const { bars: daily, duplicates } = normalize(bars);
      const calendar = benchmark?.symbol === "VNINDEX" && !benchmark.stale ? benchmark.bars.map((b) => b.date) : [];
      const all = aggregate(daily, frame, h?.closeOnlyUntil ?? null, calendar);
      return {
        daily,
        duplicates,
        rows: all.filter((r) => !r.provisional),
        partial: last(all)?.provisional,
        calendar: calendar.length > 0,
      };
    } catch (e) {
      return { error: String(e) };
    }
  }, [bars, h, frame, benchmark]);
  return (
    <section className="w51" data-testid="ew51-study">
      <div className="w51-line w51-top">
        <strong>{ticker} · Cấu trúc dài hạn</strong>
        {(["D", "W", "M"] as Frame[]).map((t) => (
          <button type="button" key={t} aria-pressed={frame === t} onClick={() => setFrame(t)}>
            {units[t]}
          </button>
        ))}
        <span className="w51-note">Nghiên cứu · dựng lại theo lịch sử hiện có</span>
      </div>
      {input.rows && input.rows.length > 1 ? (
        <>
          <p>
            {input.rows.length} nến {units[frame].toLowerCase()} · {input.rows[0].date} → {last(input.rows).date}
            {input.partial ? " · Đã bỏ kỳ đang mở" : ""}
            {input.duplicates ? " · Bỏ " + input.duplicates + " bản trùng" : ""}
            {h?.closeOnlyUntil ? " · Chỉ có giá đóng cửa đến " + h.closeOnlyUntil : ""}
            {h?.stale ? " · Nguồn cũ" : ""}
            {h?.gaps?.length ? " · Nguồn báo " + h.gaps.length + " đoạn thiếu" : ""}
            {input.calendar ? " · Đối chiếu phiên VNINDEX" : " · Chưa đối chiếu lịch sàn độc lập"}
          </p>
          <Workspace key={ticker + frame} {...props} frame={frame} rows={input.rows} daily={input.daily} />
        </>
      ) : (
        <p role="status">{input.error || "Chưa đủ hai nến đã kết thúc. Chọn khung nhỏ hơn."}</p>
      )}
    </section>
  );
}
function Workspace({
  ticker,
  history,
  rows,
  daily,
  frame,
  counts,
  selected,
}: Props & { rows: Period[]; daily: Bar[]; frame: Frame }) {
  const [until, setUntil] = useState(""),
    [running, play] = useState(false),
    [id, setId] = useState(selected),
    [key, setKey] = useState("");
  const [tab, setTab] = useState(0),
    [kind, setKind] = useState("base"),
    [log, setLog] = useState(false);
  const [ratio, setRatio] = useState(""),
    [step, setStep] = useState("1"),
    [skip, setSkip] = useState<Evidence[]>([]);
  const [pick, setPick] = useState(""),
    [left, setLeft] = useState(""),
    [right, setRight] = useState("");
  const [zone, setZone] = useState<(Region & { source: string }) | null>(null),
    [lower, setLower] = useState(""),
    [upper, setUpper] = useState("");
  const [side, setSide] = useState<1 | -1>(1),
    [limit, setLimit] = useState("6"),
    [threshold, setThreshold] = useState(""),
    [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [refBars, setRef] = useState(""),
    [tolerance, setTolerance] = useState("0");
  const storage = "elliott.research.51." + encodeURIComponent(ticker);
  const [records, setRecords] = useState<Revision[] | null>(() => {
    try {
      return readJournal(localStorage.getItem(storage) ?? "[]", ticker);
    } catch {
      return null;
    }
  });
  const cut = until
    ? Math.max(
        0,
        rows.findIndex((r) => r.date === until),
      )
    : rows.length - 1;
  const active = useMemo(() => rows.slice(0, cut + 1), [rows, cut]);
  const end = last(active);
  const prefix = useMemo(() => daily.filter((v) => v.date <= end.date), [daily, end]);
  // Never use a present-day count or the pinned library to reconstruct a historical prefix.
  const library = useMemo(
    () =>
      prefix.length === daily.length
        ? counts
        : buildElliottMap(
            prefix.map((v) => ({ ...v, time: v.date, volume: v.volume ?? 0 })),
            { symbol: ticker },
          ).counts,
    [daily, counts, prefix, ticker],
  );
  const count =
    library.find((c) => c.id === id) ??
    library.find((c) => c.status === "developing" || c.status === "stretched") ??
    library[0];
  const list = useMemo(() => (count ? branches(count.structure) : []), [count]);
  const path = count ? positionPath(count.structure) : [];
  // Prefer a leg resolved at the displayed frame, without changing v5's choice of count.
  const resolved = path.find(
    (n) =>
      !n.complete &&
      n.children.length >= 2 &&
      new Set(pointsOf(n).map((p) => active.findIndex((r) => r.first <= p.time && p.time <= r.date))).size ===
        n.children.length + 1 &&
      !!nextWaveSpec(n),
  );
  const branch = list.find((v) => v.key === key) ?? list.find((v) => v.node === resolved) ?? list[0];
  const node = branch?.node;
  const pts = node ? pointsOf(node) : [];
  const context = useMemo(() => {
    if (!node || !count) return [];
    return branches(count.structure)
      .filter((v) => branch.key.startsWith(v.key + "."))
      .flatMap((v) =>
        audit(v.node, prefix, history?.closeOnlyUntil ?? null).errors.map((error) => v.address + " · " + error),
      );
  }, [node, branch, count, prefix, history]);
  const report = useMemo(
    () => (node ? audit(node, prefix, history?.closeOnlyUntil ?? null) : null),
    [node, prefix, history],
  );
  const bad =
    !!context.length || !!report?.errors.length || count?.status === "invalidated" || count?.status === "archived";
  const spec = node ? nextWaveSpec(node) : null;
  const peers = useMemo(
    () =>
      compare(
        library.flatMap((c) => {
          if (!node || c.status === "invalidated" || c.status === "archived") return [];
          const peer = positionPath(c.structure).find(
            (n) =>
              n.degree === node.degree &&
              n.kind === node.kind &&
              n.dir === node.dir &&
              nextWaveSpec(n)?.token === spec?.token,
          );
          return peer && !audit(peer, prefix, history?.closeOnlyUntil ?? null).errors.length
            ? [{ id: c.id, tests: guideTests(peer) }]
            : [];
        }),
      ),
    [library, node, spec?.token, prefix, history],
  );
  const ratios =
    spec?.kind === "W2/W1" || spec?.kind === "W4/W3" || spec?.kind === "B/A" ? [0.382, 0.5, 0.618] : [1, 1.618, 2.618];
  const k = readNumber(ratio, ratios[1]),
    tick = readNumber(step);
  const calc = (r: number | null, l: boolean) => (node && r && !bad ? measurement(node, r, l) : null);
  const m = calc(k, log),
    linear = calc(k, false),
    scaled = calc(k, true);
  const trial = node && m && k && tick ? sensitivity(node, k, log, tick) : null;
  const overlap = m && k && tick && count && node ? convergence(count.structure, node, k, log, tick) : null;
  const index = (date: string) => active.findIndex((r) => r.first <= date && date <= r.date);
  const anchor = node ? channelPoints(node, kind) : [];
  const coords = anchor.map((p) => ({ x: index(p.time), price: p.price }));
  const rail = coords.length === 3 && coords.every((c) => c.x >= 0) ? channel(coords, false) : null;
  const locked = Math.max(-1, ...coords.map((p) => p.x));
  const rails = active.map((r, i) => (rail && i >= Math.min(...coords.map((c) => c.x)) ? rail(i, r.close) : null));
  const current = last(rails),
    prev = rails[cut - 1];
  const gap = active.some(
    (r, i) => !!rail && i >= Math.min(...coords.map((c) => c.x)) && (r.closeOnly || discontinuous(active, i, frame)),
  );
  const inside = current && cut > locked && !gap ? current.q >= 0 && current.q <= 1 : null;
  const reentered = inside && prev && (prev.q < 0 || prev.q > 1);
  const osc = useMemo(() => momentum(active, frame), [active, frame]);
  const zoneChanged =
    !!zone && zone.lock <= end.date && fingerprint(active.filter((r) => r.date <= zone.lock)) !== zone.source;
  const z = zone && !zoneChanged && zone.lock <= end.date ? retest(active, frame, zone) : null;
  const restricted =
    !node ||
    !!history?.stale ||
    !!history?.gaps?.length ||
    end.closeOnly ||
    end.missing > 0 ||
    !!report?.pending.some((t) => t !== "Cấu trúc đang phát triển");
  const inputs = {
    channel: restricted ? null : inside,
    zone: !restricted && z && z.state !== "missing" ? z.state === "held" : null,
  };
  const base = verdict(bad, inputs, []),
    sim = verdict(bad, inputs, skip);
  const b = right && index(right) > 0 ? index(right) : cut;
  const a = left && index(left) >= 0 && index(left) < b ? index(left) : Math.max(0, b - 36);
  const length = duration(active, frame, a, b);
  const d = readNumber(refBars, b - a);
  const timeCheck =
    d != null && /^\d+$/.test(tolerance) ? clockComparison(active, frame, a, b, d, Number(tolerance)) : null;
  const horizon = readNumber(limit);
  const validHorizon = horizon && Number.isInteger(horizon) && horizon <= 600 ? horizon : null;
  const priceMissing = !!history?.stale || !!history?.gaps?.length || end.closeOnly || end.missing > 0;
  const variant = node && spec?.token === "2" && !bad ? hypotheses(node, log) : [];
  const visible = records?.filter((r) => r.frame === frame && r.lock <= end.date) ?? [];
  const setCut = (i: number) => {
    setUntil(i === rows.length - 1 ? "" : rows[i].date);
    setId(undefined);
    setKey("");
    setMessage("");
    setPick("");
  };
  useEffect(() => {
    if (!running) return;
    if (cut >= rows.length - 1) {
      play(false);
      return;
    }
    const t = setTimeout(() => setCut(cut + 1), 720);
    return () => clearTimeout(t);
  }, [running, cut, rows]);
  function select(i: number) {
    if (pick === "A" && i < cut) {
      setLeft(active[i].date);
      setRight(end.date);
      setPick("B");
    }
    if (pick === "B" && i > a) {
      setRight(active[i].date);
      setPick("");
    }
  }
  function lockZone() {
    const low = readNumber(lower),
      high = readNumber(upper);
    if (!low || !high || low > high || !validHorizon) {
      setMessage("Cần hai biên dương có thứ tự và hạn 1–600 kỳ.");
      return;
    }
    setZone({ low, high, limit: validHorizon, lock: end.date, side, source: fingerprint(active) });
    setMessage("Đã khóa vùng trong phiên nghiên cứu. Tiến thêm một kỳ để bắt đầu kiểm tra.");
  }
  function save() {
    const level = readNumber(threshold);
    if (!level || !validHorizon || !note.trim() || !records || priceMissing || bad) {
      setMessage("Kiểm tra ngưỡng, lý do, dữ liệu và kỳ hạn.");
      return;
    }
    const branchId = count ? count.id + "/" + branch?.key : "thủ công";
    const parent = visible.find((r) => r.branch === branchId && r.side === side);
    const revision: Revision = {
      id: crypto.randomUUID(),
      created: new Date().toISOString(),
      parent: parent?.id ?? null,
      frame,
      symbol: ticker,
      branch: count ? count.id + "/" + branch?.key : "thủ công",
      lock: end.date,
      side,
      expires: validHorizon,
      level,
      reason: note.trim(),
      invalid: m?.spec.dir === side ? (m.result.invalidation?.price ?? null) : null,
      fingerprint: fingerprint(active),
      policy: JSON.stringify({
        kind,
        zone: z ? zone : null,
        ratio: k,
        log,
        base,
        anchors: pts,
        branch: branch?.address,
        trigger: m?.result.trigger?.price,
        target: m?.price,
      }),
    };
    try {
      const existing = readJournal(localStorage.getItem(storage) ?? "[]", ticker);
      if (existing[0]?.id !== records[0]?.id) {
        setRecords(existing);
        setMessage("Sổ vừa thay đổi. Kiểm tra lại trước khi lưu.");
        return;
      }
      const next = [revision, ...records];
      localStorage.setItem(storage, JSON.stringify(next));
      setRecords(next);
      setNote("");
      setMessage("Đã lưu bản mô phỏng trên thiết bị.");
    } catch {
      setMessage("Không thể lưu. Bản nháp được giữ nguyên.");
    }
  }
  const rangeControls = (
    <>
      <label>
        Hướng{" "}
        <select value={side} onChange={(e) => setSide(+e.target.value as 1 | -1)}>
          <option value={1}>Vượt lên</option>
          <option value={-1}>Xuyên xuống</option>
        </select>
      </label>
      <label>
        Hạn (kỳ) <input value={limit} inputMode="numeric" onChange={(e) => setLimit(e.target.value)} />
      </label>
    </>
  );
  return (
    <>
      <div className="w51-line">
        <select
          aria-label="Cách đếm nghiên cứu"
          value={count?.id ?? ""}
          onChange={(e) => {
            setId(e.target.value);
            setKey("");
          }}
        >
          {!count && <option value="">Không có cây tại mốc này</option>}
          {library.map((v, i) => (
            <option key={v.id} value={v.id}>
              {i + 1}. {v.title} · {v.structure.start.time}
            </option>
          ))}
        </select>
        {node && (
          <select
            aria-label="Địa chỉ sóng"
            value={branch.key}
            onChange={(e) => {
              setKey(e.target.value);
              setRatio("");
            }}
          >
            {list.map((v) => (
              <option key={v.key} value={v.key}>
                {v.address} · {v.node.start.time}
              </option>
            ))}
          </select>
        )}
        <span>{frame === "D" ? "Nến ngày" : "Bối cảnh " + units[frame].toLowerCase()} · Cây từ nến ngày</span>
      </div>
      <div className="w51-grid">
        <div>
          <WaveStudyChart
            rows={active}
            points={pts}
            labels={["0", ...(node?.children.map((n) => n.label) ?? [])]}
            rails={rails}
            target={m?.price}
            zone={zone && z ? [zone.low, zone.high] : undefined}
            a={a}
            b={b}
            picking={pick}
            pick={select}
          />
          <div className="w51-line w51-play">
            <button
              type="button"
              onClick={() => {
                if (cut === rows.length - 1) setCut(Math.max(0, cut - 36));
                play(!running);
              }}
            >
              {running ? "Dừng" : "▶ Phát"}
            </button>
            <button
              type="button"
              aria-label="Lùi kỳ"
              disabled={!cut}
              onClick={() => {
                play(false);
                setCut(cut - 1);
              }}
            >
              ‹
            </button>
            <input
              type="range"
              min="0"
              max={rows.length - 1}
              aria-label="Thời điểm phát lại"
              aria-valuetext={end.date}
              value={cut}
              onChange={(e) => {
                play(false);
                setCut(+e.target.value);
              }}
            />
            <button
              type="button"
              aria-label="Tiến kỳ"
              disabled={cut === rows.length - 1}
              onClick={() => {
                play(false);
                setCut(cut + 1);
              }}
            >
              ›
            </button>
            <strong>{end.date}</strong>
            <button
              type="button"
              onClick={() => {
                play(false);
                setCut(rows.length - 1);
              }}
            >
              Mới nhất
            </button>
          </div>
        </div>
        <aside>
          <h4>Luận điểm · {spec ? "Sóng " + spec.token : "Bối cảnh"}</h4>
          <strong className="w51-value">
            {bad ? "Sai luật hoặc đã lưu trữ" : !node ? "Thiếu cây" : priceMissing ? "Dữ liệu hạn chế" : base}
          </strong>
          <p>Điều kiện nghiên cứu gồm giữ vùng và trong kênh. Không thay kết luận v5.</p>
          <dl>
            {[
              ["Điểm cuối chuẩn", fmt(last(pts)?.price)],
              ["Kích hoạt (đóng cửa)", fmt(m?.result.trigger?.price)],
              ["Vô hiệu kịch bản", fmt(m?.result.invalidation?.price)],
              ["Mốc cây", fmt(count?.hardInvalidation?.price)],
              ["Vùng theo dõi", z ? states[z.state] : "Chưa khóa"],
              ["Vị trí kênh", current ? fmt(current.q * 100) + "%" : "—"],
              ["RSI 14", fmt(last(osc.rsi))],
            ].map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
      <div className="w51-line w51-tabs">
        {tabs.map((name, i) => (
          <button
            type="button"
            key={name}
            aria-pressed={tab === i}
            onClick={() => {
              setTab(i);
              setMessage("");
              setPick("");
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <div className="w51-cols">
          <article>
            <h4>
              Chiếu {spec?.token} · {log ? "Log" : "Tuyến tính"}
            </h4>
            <div className="w51-line">
              {[false, true].map((v) => (
                <button type="button" key={String(v)} aria-pressed={log === v} onClick={() => setLog(v)}>
                  {v ? "Log" : "Tuyến tính"}
                </button>
              ))}
            </div>
            {spec ? (
              <>
                <div className="w51-line">
                  {ratios.map((r) => (
                    <button type="button" key={r} aria-pressed={k === r} onClick={() => setRatio(String(r))}>
                      {fmt(r)}×<br />
                      {fmt(calc(r, log)?.price)}
                    </button>
                  ))}
                </div>
                <label>
                  Tỷ lệ <input value={ratio} placeholder={fmt(ratios[1])} onChange={(e) => setRatio(e.target.value)} />
                </label>
                <p>
                  {m
                    ? "Từ " + fmt(m.spec.from.price) + " · tham chiếu " + fmt(m.a.price) + " → " + fmt(m.b.price)
                    : "Kiểm tra điểm neo, tỷ lệ và luật. Không chiếu chân thiếu điểm gốc đã chốt."}
                </p>
                <p>
                  {linear && scaled
                    ? "Chênh hai cách đo " + fmt(Math.abs(scaled.price / linear.price - 1) * 100) + "% · Cùng nguồn"
                    : "Không đủ hai phép đo hợp lệ"}
                </p>
              </>
            ) : (
              <p>Chọn bậc chưa hoàn tất để chiếu chân kế tiếp.</p>
            )}
          </article>
          <article>
            <h4>Độ bền điểm neo</h4>
            <label>
              Bước giá thử <input inputMode="decimal" value={step} onChange={(e) => setStep(e.target.value)} />
            </label>
            {trial && trial.valid ? (
              <>
                <strong className="w51-value">
                  {fmt(trial.min)} – {fmt(trial.max)}
                </strong>
                <details>
                  <summary>
                    {trial.valid}/{trial.tests.length} biến thể hợp lệ
                  </summary>
                  {trial.tests.map((t) => (
                    <p key={t.time + t.delta}>
                      {t.time} · {t.delta > 0 ? "+" : ""}
                      {t.delta} → {fmt(t.value)}
                    </p>
                  ))}
                </details>
              </>
            ) : (
              <p>Chưa đo được độ bền.</p>
            )}
            <p>
              {overlap
                ? "Gần giá cha/con " + fmt(overlap.lo) + " – " + fmt(overlap.hi) + " · chưa kiểm thời gian"
                : "Chưa có vùng giao cha/con"}
            </p>
            <p>Bước thử thủ công theo đơn vị lịch sử. Không cộng phiếu hội tụ.</p>
          </article>
          <article>
            <h4>Thước thời gian</h4>
            <div className="w51-line">
              {(["A", "B"] as const).map((id) => (
                <label key={id}>
                  {id}{" "}
                  <select
                    aria-label={"Neo " + id}
                    value={id === "A" ? a : b}
                    onChange={(e) => {
                      const t = active[+e.target.value].date;
                      if (id === "A") setLeft(t);
                      else setRight(t);
                    }}
                  >
                    {active.map((r, i) => (
                      <option key={r.date} disabled={id === "A" ? i >= b : i <= a} value={i}>
                        {r.date}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                play(false);
                setPick(pick ? "" : "A");
              }}
            >
              {pick ? "Hủy chọn" : "Chọn trên biểu đồ"}
            </button>
            <div className="w51-line">
              <label>
                Kỳ chuẩn <input value={refBars} placeholder={String(b - a)} onChange={(e) => setRef(e.target.value)} />
              </label>
              <label>
                ± kỳ <input value={tolerance} onChange={(e) => setTolerance(e.target.value)} />
              </label>
            </div>
            {length && (
              <>
                <strong className="w51-value">
                  {length.bars} khoảng · {length.days} ngày
                </strong>
                <p>
                  {length.bars + 1} nến · {length.missing} kỳ trống · {length.sessions} phiên thiếu đã nhận diện
                </p>
              </>
            )}
            {timeCheck ? (
              <p>
                Tỷ số kỳ {fmt(timeCheck.relative)}× · ngày so với đoạn trước {fmt(timeCheck.calendarRatio)} · cửa sổ giả
                định sau B từ +{timeCheck.earliest} đến +{timeCheck.latest} kỳ
              </p>
            ) : (
              <p>Kiểm tra độ phủ và khoảng sai số.</p>
            )}
          </article>
        </div>
      )}
      {tab === 0 && variant.length > 0 && (
        <details>
          <summary>Mô phỏng sóng 2 chưa khóa · 9 tổ hợp, không cộng phiếu</summary>
          {variant.map((v) => (
            <p key={v.r}>
              Hồi {fmt(v.r * 100)}% → {fmt(v.p2)} · Đích 3 (1 / 1,618 / 2,618){" "}
              {v.targets.map((t) => fmt(t)).join(" · ")}
            </p>
          ))}
        </details>
      )}
      {tab === 1 && (
        <div className="w51-cols">
          <article>
            <h4>Luật tại bậc đang chọn</h4>
            {!node
              ? "Chưa đủ dữ liệu"
              : report?.errors.length
                ? report.errors.map((t, i) => (
                    <p className="w51-note" key={i}>
                      {t}
                    </p>
                  ))
                : "Chưa thấy vi phạm đã xác định"}
            {context.map((t, i) => (
              <p className="w51-note" key={i}>
                {t}
              </p>
            ))}
            {report?.pending.map((t, i) => (
              <p key={i}>{t}</p>
            ))}
          </article>
          <article>
            <h4>Điểm cuối và cực trị</h4>
            {node?.children.map((c, i) => {
              const leg = prefix.filter((v) => v.date >= c.start.time && v.date <= c.end.time);
              const extreme = leg.reduce(
                (x, y) => (c.dir === 1 ? Math.max(x, y.high) : Math.min(x, y.low)),
                c.end.price,
              );
              return (
                <p key={i}>
                  {c.label || i + 1} · {c.end.time} · {fmt(c.end.price)} / {fmt(extreme)} {c.complete ? "" : "(tạm)"}
                </p>
              );
            })}
          </article>
          <article>
            <h4>Bậc sóng tham khảo</h4>
            {degrees.map((v) => (
              <span key={v} className={node?.degree === v.toLowerCase() ? "w51-note" : ""}>
                {v} ·{" "}
              </span>
            ))}
            <p>Giữ bảy khóa định danh của v5. Hai bậc ngoài cùng chỉ để tham khảo.</p>
          </article>
        </div>
      )}
      {tab === 1 && (
        <details>
          <summary>So sánh cùng bậc · {peers.ranked.length} nhánh · không đổi hạng v5</summary>
          <p>{peers.shared.join(" · ") || "Thiếu tiêu chí chung, không phân hạng."}</p>
          {peers.ranked.map((r) => (
            <p key={r.id}>
              {r.id} · {r.score}/{peers.shared.length} tiêu chí hướng dẫn. Không phải xác suất.
            </p>
          ))}
        </details>
      )}
      {tab === 2 && (
        <div className="w51-cols">
          <article>
            <h4>Phá và kiểm tra lại</h4>
            <div className="w51-line">
              <label>
                Dưới <input value={lower} onChange={(e) => setLower(e.target.value)} />
              </label>
              <label>
                Trên <input value={upper} onChange={(e) => setUpper(e.target.value)} />
              </label>
              {rangeControls}
              <button type="button" disabled={running || priceMissing} onClick={lockZone}>
                Khóa vùng tại {end.date}
              </button>
            </div>
            {zone && z && (
              <p>
                {fmt(zone.low)}–{fmt(zone.high)} · {zone.side === 1 ? "Lên" : "Xuống"} · khóa {zone.lock} · {zone.limit}{" "}
                kỳ · {states[z.state]}
                {z.start >= 0 && " · phá " + active[z.start].date}
                {z.touch >= 0 && " · giao " + active[z.touch].date}
                {z.end >= 0 && " · kết quả " + active[z.end].date}
                {z.wick && " · xuyên rồi hồi"}
              </p>
            )}
            <p>Vùng thử chỉ giữ trong khung hiện tại. Lùi về trước khi phá để khóa.</p>
          </article>
          <article>
            <h4>Kênh theo bậc</h4>
            <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Loại kênh">
              <option value="base">
                {node?.kind === "corrective" ? "Điều chỉnh · gốc–B qua A" : "Cơ sở · 0–2 qua 1"}
              </option>
              <option value="guide">Tham khảo · 1–3 qua 2</option>
              <option value="final">Cuối · 2–4 qua 3</option>
            </select>
            <p>{current ? fmt(current.lo) + " – " + fmt(current.hi) : "Thiếu neo đã xác nhận hoặc kênh suy biến"}</p>
            <p>
              {reentered
                ? "Tái nhập" + (end.close === active[cut - 1].close ? " · Giá đứng yên" : "")
                : inside == null
                  ? "Chưa xác minh"
                  : inside
                    ? "Trong kênh"
                    : "Ngoài kênh"}
            </p>
            <p>Kênh tuyến tính theo nến {units[frame].toLowerCase()}. Đổi trục chỉ đổi hiển thị.</p>
          </article>
          <article>
            <h4>Động lượng · RSI 14</h4>
            <strong className="w51-value">{fmt(last(osc.rsi))}</strong>
            <p>
              {osc.divergence
                ? "Phân kỳ " +
                  (osc.divergence.side === "high" ? "giảm" : "tăng") +
                  " · " +
                  active[osc.divergence.a].date +
                  " → " +
                  active[osc.divergence.b].date +
                  " · biết từ " +
                  osc.divergence.known
                : "Chưa có cặp phân kỳ xác nhận"}
            </p>
            <p>Điểm xoay cần hai nến mỗi phía. RSI chỉ bổ trợ.</p>
          </article>
        </div>
      )}
      {tab === 3 && (
        <div className="w51-cols">
          <article>
            <h4>Loại căn cứ trên bản sao</h4>
            {(Object.keys(evidence) as Evidence[]).map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={skip.includes(key)}
                  onChange={() => setSkip(skip.includes(key) ? skip.filter((v) => v !== key) : [...skip, key])}
                />
                {evidence[key]}
              </label>
            ))}
            <button type="button" onClick={() => setSkip([])}>
              Khôi phục
            </button>
          </article>
          {[false, true].map((copy) => (
            <article key={String(copy)}>
              <h4>{copy ? "Mô phỏng" : "Gốc nghiên cứu"}</h4>
              <strong className="w51-value">{copy ? sim : base}</strong>
              <p>Giữ vùng · {copy && skip.includes("zone") ? "Đã loại" : show(inputs.zone)}</p>
              <p>Kênh · {copy && skip.includes("channel") ? "Đã loại cả vị trí q" : show(inputs.channel)}</p>
              <p>RSI phụ · {copy && skip.includes("rsi") ? "Đã loại" : fmt(last(osc.rsi))}</p>
            </article>
          ))}
        </div>
      )}
      {tab === 4 && (
        <>
          <div className="w51-line">
            {rangeControls}
            <label>
              Ngưỡng <input value={threshold} onChange={(e) => setThreshold(e.target.value)} />
            </label>
            <input
              aria-label="Lý do"
              maxLength={160}
              value={note}
              placeholder="Lý do lập / sửa giả thuyết"
              onChange={(e) => setNote(e.target.value)}
            />
            <button type="button" disabled={!records || running || priceMissing || bad} onClick={save}>
              Khóa bản mới
            </button>
          </div>
          <p>
            {records
              ? "Sổ mô phỏng trên thiết bị · chỉ chấm lần cắt sau mốc khóa, không gửi cảnh báo."
              : "Không đọc được sổ. Không ghi đè dữ liệu."}
          </p>
          {visible.map((r) => (
            <details key={r.id}>
              <summary>
                {r.lock} · {r.side === 1 ? "Vượt" : "Dưới"} {fmt(r.level)} · {assess(r, active)} · {r.reason}
              </summary>
              <p>
                {r.branch} · {r.expires} kỳ · vô hiệu {fmt(r.invalid)} · tạo {r.created} · mã {r.id} · bản trước{" "}
                {r.parent ?? "—"}
              </p>
              <p>Thông số đã khóa · {policyLabel(r.policy)}</p>
              <button
                type="button"
                onClick={() => {
                  play(false);
                  setUntil(r.lock);
                  setId(undefined);
                  setKey("");
                }}
              >
                Về mốc khóa
              </button>
            </details>
          ))}
        </>
      )}
      {zoneChanged && (
        <p role="alert">Dữ liệu của vùng đã khóa thay đổi. Cần kiểm tra lại cơ sở giá trước khi khóa mới.</p>
      )}
      {message && <p role="status">{message}</p>}
      <p>
        Đơn vị giá theo lịch sử Gateway · chỉ mô phỏng trên bản dữ liệu hiện tại. Chưa có thời điểm biết từng nến hoặc
        lịch điều chỉnh theo phiên bản. Không dùng làm kết quả kiểm định.
      </p>
    </>
  );
}
