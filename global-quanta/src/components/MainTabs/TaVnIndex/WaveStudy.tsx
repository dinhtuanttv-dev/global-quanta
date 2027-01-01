import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { addStudyRevision, useStudyJournal, useStudySnapshot, useStudyVersions } from "../../../hooks/useElliottStudy";
import { confluence, TIME_WINDOW_51 } from "../../../lib/quant-core/elliott/v51/confluence";
import { buildElliottMap52, NO_COUNT_52 } from "../../../lib/quant-core/elliott/v52/map";
import { plan52, SAME_LEVEL_52 } from "../../../lib/quant-core/elliott/v52/plan";
import { levels52 } from "../../../lib/quant-core/elliott/v52/levels";
import { evidence53, type Evidence53 } from "../../../lib/quant-core/elliott/v52/evidence";
import { historyTick } from "../../../lib/quant-core/elliott/v51/ticks";
import type { ChangeReason } from "../../../lib/quant-core/elliott/v51/ledger";
import { isIndexTicker } from "../../../lib/price-action/market";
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
  degrees,
  measurement,
  ratiosFor,
  reachedAt,
  readNumber,
  sensitivity,
} from "../../../lib/quant-core/elliott/v51/geometry";
import {
  aggregate,
  discontinuous,
  duration,
  missingTail,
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
  liveText,
  readJournal,
  verdict,
  type Evidence,
  type Revision,
} from "../../../lib/quant-core/elliott/v51/journal";
import { WaveStudyChart, fmt51 as fmt, ratio51 } from "./WaveStudyChart";
import { clockComparison, compare, guideTests, hypotheses } from "../../../lib/quant-core/elliott/v51/review";
import { DEGREE_VI } from "../../../lib/quant-core/elliott/v4/panelModel";
import { token55 } from "../../../lib/quant-core/elliott/v52/official";
import "./wave-study.css";

const deg = (d: string) => DEGREE_VI[d as keyof typeof DEGREE_VI] ?? d;

interface Props {
  ticker: string;
  history?: ElliottHistory | null;
  bars: Bar[];
  /** null = dựng lại cây từ chính chuỗi nến đang xem (khi mở một bản dữ liệu đã lưu). */
  counts: WaveCount[] | null;
  selected?: string;
  /** Bộ đếm v5.2 + quy tắc bài 21 (cờ elliottV52). */
  v52?: boolean;
  /** EW-53: trần sóng Y, bảng đối chiếu Fibonacci – kênh, kênh dựng trên log (cờ elliottV53). */
  v53?: boolean;
  /** EW-55: bộ luật thống nhất của bản chính thức. */
  official?: boolean;
  /** EW-54: hiện thêm mốc vô hiệu của bậc nhỏ đang chạy (cờ elliottLevels). */
  levels?: boolean;
}
type Zone = Region & { source: string };
const change: Record<Exclude<ChangeReason, "first">, string> = {
  evidence: "Bằng chứng mới",
  recount: "Đổi cách đếm",
  parameter: "Đổi tham số",
  data: "Đổi bản dữ liệu",
};
const snapshotWhy: Record<string, string> = { first: "lần đầu", "new-bars": "nến mới", revision: "nguồn sửa", rebase: "đổi gốc giá" };
const when = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });
const one = (x?: number | null) => (x == null || !Number.isFinite(x) ? "—" : x.toLocaleString("vi-VN", { maximumFractionDigits: 1 }));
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
      "Tỷ lệ " + (p.ratio ? ratio51(p.ratio) : "—"),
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
  const [tab, setTab] = useState(0),
    [log, setLog] = useState(false),
    [at, setAt] = useState("");
  // Vùng đã khoá giữ theo khung: đổi khung rồi quay lại không mất.
  const [zones, setZones] = useState<Partial<Record<Frame, Zone | null>>>({});
  const { history: h, ticker } = props;
  const versions = useStudyVersions(ticker);
  const snap = useStudySnapshot(ticker, at || null);
  const waiting = !!at && !snap.data;
  const bars = at ? snap.data?.bars : props.bars;
  const benchmark = useElliottHistory(ticker === "VNINDEX" ? null : "VNINDEX", "D").data;
  const input = useMemo(() => {
    try {
      if (!bars) return { error: snap.error ? "Không tải được bản dữ liệu đã chọn." : "Đang tải bản dữ liệu…" };
      const { bars: daily, duplicates } = normalize(bars);
      const calendar = benchmark?.symbol === "VNINDEX" && !benchmark.stale ? benchmark.bars.map((b) => b.date) : [];
      const all = aggregate(daily, frame, h?.closeOnlyUntil ?? null, calendar);
      return {
        daily,
        duplicates,
        rows: all.filter((r) => !r.provisional),
        partial: last(all)?.provisional,
        calendar: calendar.length > 0,
        // Chỉ so đuôi với bản hiện tại; bản cũ đương nhiên kết thúc sớm hơn VNINDEX hôm nay.
        tail: at ? 0 : missingTail(daily, calendar),
      };
    } catch (e) {
      return { error: String(e) };
    }
  }, [bars, h, frame, benchmark, at, snap.error]);
  return (
    <section className="w51" data-testid="ew51-study">
      <div className="w51-line w51-top">
        <strong>{ticker} · Cấu trúc dài hạn</strong>
        {(["D", "W", "M"] as Frame[]).map((t) => (
          <button type="button" key={t} aria-pressed={frame === t} onClick={() => setFrame(t)}>
            {units[t]}
          </button>
        ))}
        {!!versions?.versions.length && (
          <select aria-label="Bản dữ liệu" value={at} onChange={(e) => setAt(e.target.value)}>
            <option value="">Bản hiện tại</option>
            {versions.versions.map((v) => (
              <option key={v.id} value={v.receivedAt}>
                Đã có lúc {when(v.receivedAt)} · {snapshotWhy[v.reason] ?? v.reason}
              </option>
            ))}
          </select>
        )}
        <span className="w51-note">
          MÔ TẢ · chưa kiểm định · {at ? "đúng dữ liệu hệ thống đã có lúc đó" : "dựng lại theo lịch sử hiện có"}
        </span>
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
            {input.tail ? " · Mã thiếu " + input.tail + " phiên gần nhất so với VNINDEX" : ""}
            {input.calendar ? " · Đối chiếu phiên VNINDEX" : " · Chưa đối chiếu lịch sàn độc lập"}
          </p>
          <Workspace
            key={ticker + frame + at}
            {...props}
            counts={at ? null : props.counts}
            frame={frame}
            rows={input.rows}
            daily={input.daily}
            tail={input.tail}
            snapshot={at}
            exchange={versions?.exchange ?? null}
            tab={tab}
            setTab={setTab}
            log={log}
            setLog={setLog}
            zone={zones[frame] ?? null}
            setZone={(z) => setZones({ ...zones, [frame]: z })}
          />
        </>
      ) : (
        <p role="status" aria-busy={waiting}>{input.error || "Chưa đủ hai nến đã kết thúc. Chọn khung nhỏ hơn."}</p>
      )}
    </section>
  );
}
/** EW-53: chỉ để đọc, không phải điểm tin cậy. */
function EvidenceRows({ e }: { e: Evidence53 }) {
  return (
    <details data-testid="ew53-evidence">
      <summary>
        Đối chiếu Fibonacci và kênh: {e.pass} đạt · {e.fail} không đạt · {e.mixed} trái nhau
      </summary>
      {e.checks.map((c) => (
        <p key={c.degree + c.token + c.time}>
          {deg(c.degree)} · sóng {c.token} · {c.time} · {ratio51(c.ratio)}× sóng {c.of}, mức gần nhất {ratio51(c.level)} ({c.fib ? "đạt" : "không đạt"})
          {c.q != null && ` · kênh ${one(c.q * 100)}% bề rộng (${c.channel ? "đạt" : "không đạt"})`}
        </p>
      ))}
      {!e.checks.length && <p>Chưa có sóng nào đã chốt để đối chiếu.</p>}
      <p>Không dùng để xếp hạng. Đo trước 2020, giá xáo trộn khớp gần như giá thật, và cách đếm khớp nhiều không bền hơn.</p>
    </details>
  );
}
/** Bài 21 "Giả thuyết hay kế hoạch". */
function PlanCard({ plans, evidence: fit }: { plans: ReturnType<typeof plan52> | null; evidence: Evidence53 | null }) {
  const line = (x: { degree: string; token: string; ratio: number; breaks?: string | null }) => `${deg(x.degree)} · sóng ${x.token} ${ratio51(x.ratio)}×${x.breaks ? ` (tới mức này thì cách đếm bậc ${deg(x.breaks)} sai)` : ""}`;
  const empty = !plans || (!plans.plans.length && !plans.hypotheses.length);
  return (
    <article data-testid="ew52-plan">
      <h4>Kế hoạch hay giả thuyết</h4>
      {!plans && <p>{NO_COUNT_52} Không có cách đếm thì không có mục tiêu.</p>}
      {plans?.plans.slice(0, 3).map((v, i) => (
        <div key={i} data-testid="ew52-plan-row">
          <strong className="w51-value">
            {fmt(v.lo)} – {fmt(v.hi)} · {v.measures.length} phép đo {v.dir > 0 ? "↑" : "↓"}
          </strong>
          <p>
            {v.measures.map(line).join(" + ")}
            
          </p>
        </div>
      ))}
      {!!plans && !plans.plans.length && !!plans.hypotheses.length && <p>Chưa có hai phép đo độc lập ở cùng một mức. Các mức dưới đây chỉ là giả thuyết.</p>}
      {plans && !empty && !!plans.hypotheses.length && (
        <details open={!plans.plans.length}>
          <summary>{plans.hypotheses.length} mức chỉ có một phép đo</summary>
          {plans.hypotheses.slice(0, 6).map((v, i) => (
            <p key={i}>{fmt(v.price)} · {line(v)}</p>
          ))}
        </details>
      )}
      {!!plans?.recount.length && <p>Giá đã đi qua mọi mức chiếu của {plans.recount.join(", ")}: nên kiểm lại cách đếm.</p>}
      {plans && empty && !plans.recount.length && <p>Cách đếm này chưa cho phép đo nào.</p>}
      {plans && !empty && (
        <p>Đã so {plans.pairs} cặp, coi là cùng mức khi lệch không quá {one(SAME_LEVEL_52 * 100)}%. So càng nhiều càng dễ trùng ngẫu nhiên; chưa kiểm định.</p>
      )}
      {fit && <EvidenceRows e={fit} />}
    </article>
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
  v52 = false,
  v53 = false,
  levels = false,
  official = false,
  tail,
  snapshot,
  exchange,
  tab,
  setTab,
  log,
  setLog,
  zone,
  setZone,
}: Omit<Props, "bars"> & {
  rows: Period[];
  daily: Bar[];
  frame: Frame;
  tail: number;
  snapshot: string;
  exchange: string | null;
  tab: number;
  setTab: (t: number) => void;
  log: boolean;
  setLog: (v: boolean) => void;
  zone: Zone | null;
  setZone: (z: Zone) => void;
}) {
  const [until, setUntil] = useState(""),
    [running, play] = useState(false),
    [id, setId] = useState(selected),
    [key, setKey] = useState("");
  const [kind, setKind] = useState("base");
  const [ratio, setRatio] = useState(""),
    [step, setStep] = useState(""),
    [skip, setSkip] = useState<Evidence[]>([]);
  const [pick, setPick] = useState(""),
    [left, setLeft] = useState(""),
    [right, setRight] = useState("");
  const [lower, setLower] = useState(""),
    [upper, setUpper] = useState("");
  const [side, setSide] = useState<1 | -1>(1),
    [limit, setLimit] = useState("6"),
    [threshold, setThreshold] = useState(""),
    [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [refBars, setRef] = useState(""),
    [tolerance, setTolerance] = useState("0");
  const journal = useStudyJournal(ticker);
  const [parent, setParent] = useState<string | null>(null),
    [why, setWhy] = useState<Exclude<ChangeReason, "first">>("evidence"),
    [busy, setBusy] = useState(false);
  useEffect(() => setId(selected), [selected]);
  const storage = "elliott.research.51." + encodeURIComponent(ticker);
  const [records, setRecords] = useState<Revision[] | null>(() => {
    try {
      return readJournal(localStorage.getItem(storage) ?? "[]", ticker);
    } catch {
      return null;
    }
  });
  // Thanh trượt đổi ngay; cây và phép đo dựng ở lượt vẽ có thể bị ngắt nên kéo không khựng. Mọi phần dưới đây dùng CÙNG một mốc `cut`.
  const target = until
    ? Math.max(
        0,
        rows.findIndex((r) => r.date === until),
      )
    : rows.length - 1;
  const cut = useDeferredValue(target);
  const active = useMemo(() => rows.slice(0, cut + 1), [rows, cut]);
  const end = last(active);
  const prefix = useMemo(() => daily.filter((v) => v.date <= end.date), [daily, end]);
  // Never use a present-day count or the pinned library to reconstruct a historical prefix.
  const library = useMemo(
    () =>
      counts && prefix.length === daily.length
        ? counts
        : (v52 ? buildElliottMap52 : buildElliottMap)(
            prefix.map((v) => ({ ...v, time: v.date, volume: v.volume ?? 0 })),
            { symbol: ticker, ...(v53 ? { capY: true } : {}), ...(official ? { official: true, closeOnlyUntil: history?.closeOnlyUntil ?? null } : {}) },
          ).counts,
    [daily, counts, prefix, ticker, v52, v53, official, history],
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
  // Nói đúng lý do chặn: giá đã phá cách đếm, cách đếm đã lưu trữ, hay cấu trúc sai luật.
  const blocked = !bad
    ? null
    : count?.status === "invalidated"
      ? "Giá đã phá cách đếm"
      : count?.status === "archived"
        ? "Cách đếm đã lưu trữ"
        : "Sai luật";
  const why51 = report?.errors[0] ?? context[0];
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
  const ratios = ratiosFor(spec?.kind, node?.pattern);
  const autoTick = historyTick(end.close, end.date, exchange, isIndexTicker(ticker));
  const k = readNumber(ratio, ratios[1]),
    tick = readNumber(step, autoTick ?? undefined);
  const calc = (r: number | null, l: boolean) => (node && r && !bad ? measurement(node, r, l) : null);
  const m = calc(k, log),
    linear = calc(k, false),
    scaled = calc(k, true);
  const trial = node && m && k && tick ? sensitivity(node, k, log, tick) : null;
  const reached = m ? reachedAt(m, prefix) : null;
  const usable = !!count && count.status !== "invalidated" && count.status !== "archived";
  const meet = useMemo(
    () => (!v52 && count && usable && tick ? confluence(count.structure, prefix, { log, tick, tolerance: tick }) : null),
    [v52, count, usable, prefix, log, tick],
  );
  // Bài 21: hai phép đo độc lập cùng một mức = kế hoạch. Luôn đo trên log như tác giả.
  const plans = useMemo(() => (v52 && count && usable ? plan52(count.structure, prefix, true, official, history?.closeOnlyUntil ?? null) : null), [v52, count, usable, prefix, official, history]);
  const fit = useMemo(() => (v53 && count && usable && !bad ? evidence53(positionPath(count.structure), prefix) : null), [v53, count, usable, bad, prefix]);
  const inner = useMemo(() => (levels && count && usable && !bad ? levels52(count.structure, prefix.map((v) => ({ time: v.date, high: v.high, low: v.low, close: v.close })), official)[0] : undefined), [levels, count, usable, bad, prefix, official]);
  // Khung tuần/tháng dừng ở kỳ đã đóng: vẫn phải báo nếu phiên sau đó đã phá mốc của cách đếm.
  const hard = count?.hardInvalidation;
  const broken =
    hard && target === rows.length - 1
      ? daily.find((v) => v.date > end.date && (hard.side === "below" ? v.low < hard.price : v.high > hard.price))
      : undefined;
  const lost = !!id && !library.some((c) => c.id === id);
  const index = (date: string) => active.findIndex((r) => r.first <= date && date <= r.date);
  const anchor = node ? channelPoints(node, kind) : [];
  const coords = anchor.map((p) => ({ x: index(p.time), price: p.price }));
  const rail = coords.length === 3 && coords.every((c) => c.x >= 0) ? channel(coords, v53, tick ?? 0) : null;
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
    tail > 0 ||
    !!history?.gaps?.length ||
    end.closeOnly ||
    end.missing > 0 ||
    !!report?.pending.some((t) => t !== "Cấu trúc đang phát triển" && !t.startsWith("Chưa đếm được"));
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
  const priceMissing = !!history?.stale || tail > 0 || !!history?.gaps?.length || end.closeOnly || end.missing > 0;
  const variant = node && spec?.token === "2" && !bad ? hypotheses(node, log) : [];
  const visible = records?.filter((r) => r.frame === frame && r.lock <= end.date) ?? [];
  const setCut = (i: number) => {
    setUntil(i === rows.length - 1 ? "" : rows[i].date);
    setMessage("");
    setPick("");
  };
  useEffect(() => {
    if (!running) return;
    if (target >= rows.length - 1) {
      play(false);
      return;
    }
    const t = setTimeout(() => setCut(target + 1), 720);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, target, rows]);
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
  // Sổ máy chủ chỉ nhận giả thuyết lập tại dữ liệu mới nhất; lập khi đang lùi lịch sử hoặc xem bản cũ là mô phỏng trên thiết bị.
  const live = !!journal.data && target === rows.length - 1 && !snapshot;
  const server = journal.data?.revisions.filter((r) => r.frame === frame && !snapshot && r.lock <= end.date) ?? [];
  const draft = () => ({
    branch: (count ? count.id + "/" + branch?.key : "thủ công").slice(0, 200),
    invalid: m?.spec.dir === side ? (m.result.invalidation?.price ?? null) : null,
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
      confluence: (plans?.plans ?? meet?.zones)?.slice(0, 3).map((v) => [v.lo, v.hi, v.measures.length]),
    }).slice(0, 4000),
  });
  async function saveLive() {
    const level = readNumber(threshold);
    if (!level || !validHorizon || !note.trim() || priceMissing || bad) {
      setMessage("Kiểm tra ngưỡng, lý do, dữ liệu và kỳ hạn.");
      return;
    }
    setBusy(true);
    const { invalid, ...rest } = draft();
    const res = await addStudyRevision({
      ...rest,
      id: crypto.randomUUID(),
      parentId: parent,
      symbol: ticker,
      frame,
      side,
      level,
      invalid: invalid != null && side * (level - invalid) > 0 ? invalid : null,
      expires: validHorizon,
      reason: note.trim(),
      changeReason: parent ? why : "first",
    });
    setBusy(false);
    setMessage(res.error ?? "Đã khóa trên máy chủ. Chỉ chấm các phiên đóng cửa sau thời điểm khóa.");
    if (!res.error) {
      setNote("");
      setParent(null);
    }
    void journal.mutate();
  }
  function save() {
    const level = readNumber(threshold);
    if (!level || !validHorizon || !note.trim() || !records || priceMissing || bad) {
      setMessage("Kiểm tra ngưỡng, lý do, dữ liệu và kỳ hạn.");
      return;
    }
    const branchId = draft().branch;
    const prior = visible.find((r) => r.branch === branchId && r.side === side);
    const revision: Revision = {
      id: crypto.randomUUID(),
      created: new Date().toISOString(),
      parent: prior?.id ?? null,
      frame,
      symbol: ticker,
      lock: end.date,
      side,
      expires: validHorizon,
      level,
      reason: note.trim(),
      ...draft(),
      basis: prefix.slice(-5).map((v) => ({ date: v.date, close: v.close })),
      fingerprint: fingerprint(active),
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
        {lost && <span role="status">Cách đếm bạn chọn chưa có tại mốc này, đang xem cách đếm khác.</span>}
        <span>{frame === "D" ? "Nến ngày" : "Bối cảnh " + units[frame].toLowerCase()} · Cây từ nến ngày, tính tới {end.date}</span>
      </div>
      {broken && (
        <p role="alert">
          Sau mốc này, phiên {broken.date} đã phá mốc {fmt(hard?.price)} của cách đếm. Xem khung Ngày.
        </p>
      )}
      <div className="w51-grid">
        <div>
          <WaveStudyChart
            rows={active}
            points={pts}
            labels={["0", ...(node?.children.map((n) => n.label) ?? [])]}
            rails={rails}
            target={reached ? undefined : m?.price}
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
                if (target === rows.length - 1) setCut(Math.max(0, target - 36));
                play(!running);
              }}
            >
              {running ? "Dừng" : "▶ Phát"}
            </button>
            <button
              type="button"
              aria-label="Lùi kỳ"
              disabled={!target}
              onClick={() => {
                play(false);
                setCut(target - 1);
              }}
            >
              ‹
            </button>
            <input
              type="range"
              min="0"
              max={rows.length - 1}
              aria-label="Thời điểm phát lại"
              aria-valuetext={rows[target].date}
              value={target}
              onChange={(e) => {
                play(false);
                setCut(+e.target.value);
              }}
            />
            <button
              type="button"
              aria-label="Tiến kỳ"
              disabled={target === rows.length - 1}
              onClick={() => {
                play(false);
                setCut(target + 1);
              }}
            >
              ›
            </button>
            <strong>{rows[target].date}</strong>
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
          <h4>Luận điểm · {spec ? "Sóng " + token55(node?.pattern, spec.token) : "Bối cảnh"}</h4>
          <strong className="w51-value">
            {blocked ? blocked : !node ? "Thiếu cây" : priceMissing ? "Dữ liệu hạn chế" : base}
          </strong>
          {blocked && why51 && <p className="w51-note">{why51}</p>}
          <p>Điều kiện nghiên cứu gồm giữ vùng và trong kênh. Không thay cách đếm chính.</p>
          <dl>
            {[
              ["Điểm cuối chuẩn", fmt(last(pts)?.price)],
              ["Kích hoạt (đóng cửa)", fmt(m?.result.trigger?.price)],
              ["Vô hiệu kịch bản", fmt(m?.result.invalidation?.price)],
              ["Mốc làm sai cách đếm", fmt(count?.hardInvalidation?.price)],
              ...(inner && !inner.root ? [["Mốc bậc nhỏ (" + deg(inner.at[0].degree) + " · sóng " + inner.at[0].token + ")", fmt(inner.price) + (inner.broken ? " · đã phá" : "")]] : []),
              ["Vùng theo dõi", z ? states[z.state] : "Chưa khóa"],
              ["Vị trí kênh", current ? one(current.q * 100) + "%" : "—"],
              ["RSI 14", one(last(osc.rsi))],
            ].map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
      <div className="w51-line w51-tabs" role="tablist" aria-label="Công cụ nghiên cứu">
        {tabs.map((name, i) => (
          <button
            type="button"
            key={name}
            role="tab"
            aria-selected={tab === i}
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
              Chiếu sóng {spec ? token55(node?.pattern, spec.token) : ""} · {log ? "Log" : "Tuyến tính"}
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
                      {ratio51(r)}×<br />
                      {fmt(calc(r, log)?.price)}
                    </button>
                  ))}
                </div>
                <label>
                  Tỷ lệ <input value={ratio} placeholder={ratio51(ratios[1])} onChange={(e) => setRatio(e.target.value)} />
                </label>
                <p>
                  {m
                    ? "Từ " + fmt(m.spec.from.price) + " · tham chiếu " + fmt(m.a.price) + " → " + fmt(m.b.price)
                    : "Chưa chiếu được: điểm gốc chưa được xác nhận, tỷ lệ sai hoặc mức chiếu trái luật."}
                </p>
                {reached && <p className="w51-note">Giá đã tới mức này ngày {reached}, không còn là mục tiêu phía trước.</p>}
                <p>
                  {linear && scaled
                    ? "Chênh hai cách đo " + one(Math.abs(scaled.price / linear.price - 1) * 100) + "% · Cùng nguồn"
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
              Bước giá thử{" "}
              <input inputMode="decimal" value={step} placeholder={autoTick ? ratio51(autoTick) : "nhập tay"} onChange={(e) => setStep(e.target.value)} />
            </label>
            {trial && trial.valid ? (
              <>
                <strong className="w51-value">
                  {fmt(trial.min)} – {fmt(trial.max)}
                </strong>
                <details>
                  <summary>
                    {trial.valid}/{trial.tests.length} biến thể hợp lệ
                    {trial.edge ? " · sát biên cấu trúc" : ""}
                  </summary>
                  {trial.tests.map((t) => (
                    <p key={t.time + t.delta}>
                      {t.time} · {t.delta > 0 ? "+" : ""}
                      {ratio51(t.delta)} → {t.value == null ? "sai luật" : fmt(t.value)}
                    </p>
                  ))}
                </details>
              </>
            ) : (
              <p>Chưa đo được độ bền.</p>
            )}
            <p>{autoTick ? "Bước theo sàn " + (exchange ?? "chỉ số") + ". Giá điều chỉnh nên đây là bước thử, không phải giá đặt lệnh." : "Chưa biết sàn của mã, hãy nhập bước giá."}</p>
          </article>
          {v52 ? <PlanCard plans={plans} evidence={fit} /> : <article data-testid="ew51-confluence">
            <h4>Vùng hội tụ</h4>
            {!meet ? (
              <p>Cần cách đếm còn hiệu lực và bước giá.</p>
            ) : meet.zones.length ? (
              meet.zones.slice(0, 4).map((v, i) => (
                <div key={i}>
                  <strong className="w51-value">
                    {fmt(v.lo)} – {fmt(v.hi)} · {v.measures.length} phép đo
                  </strong>
                  <p>
                    Dự kiến sau {v.from - prefix.length + 1}–{v.to - prefix.length + 1} phiên ·{" "}
                    {v.measures.map((x) => `${deg(x.degree)} · sóng ${x.token} ${ratio51(x.ratio)}×`).join(" + ")}
                  </p>
                </div>
              ))
            ) : (
              <p>
                {meet.priceOnly.length
                  ? "Gần giá " + fmt(meet.priceOnly[0].lo) + " – " + fmt(meet.priceOnly[0].hi) + " nhưng thời gian không giao nhau."
                  : "Chưa có hai phép đo độc lập giao nhau."}
              </p>
            )}
            {meet && (
              <p>
                Đã thử {meet.trials} tổ hợp từ {meet.measures.length} phép đo; thử càng nhiều càng dễ trùng ngẫu nhiên. Cửa sổ{" "}
                {ratio51(TIME_WINDOW_51.lo)}–{ratio51(TIME_WINDOW_51.hi)} lần số phiên tham chiếu là quy ước, chưa kiểm định.
              </p>
            )}
            {!!meet?.dropped.length && (
              <details>
                <summary>{meet.dropped.length} phép đo bị loại</summary>
                {meet.dropped.slice(0, 12).map((v, i) => (
                  <p key={i}>
                    {deg(v.degree)} · sóng {v.token} {ratio51(v.ratio)}× · {v.reason}
                  </p>
                ))}
              </details>
            )}
          </article>}
          <article>
            <h4>Thước thời gian</h4>
            <div className="w51-line">
              {(["A", "B"] as const).map((id) => (
                <label key={id}>
                  {id}{" "}
                  <input
                    type="date"
                    aria-label={"Neo " + id}
                    min={active[0].date}
                    max={end.date}
                    value={active[id === "A" ? a : b].date}
                    onChange={(e) => {
                      // Bám kỳ gần nhất không muộn hơn ngày nhập; giữ A đứng trước B.
                      const t = active.reduce((n, r, i) => (r.first <= e.target.value ? i : n), -1);
                      if (id === "A" && t >= 0 && t < b) setLeft(active[t].date);
                      if (id === "B" && t > a) setRight(active[t].date);
                    }}
                  />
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
                  {length.bars + 1} nến · {length.missing} kỳ không có dữ liệu · thiếu {length.sessions} phiên
                </p>
              </>
            )}
            {timeCheck ? (
              <p>
                Nếu lặp lại nhịp chuẩn: khoảng kỳ thứ {timeCheck.earliest}
                {timeCheck.latest !== timeCheck.earliest ? "–" + timeCheck.latest : ""} sau B · đoạn A–B bằng {ratio51(timeCheck.relative)} lần
                nhịp chuẩn{timeCheck.calendarRatio != null ? ", bằng " + ratio51(timeCheck.calendarRatio) + " lần đoạn trước theo ngày lịch" : ""}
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
              Hồi {one(v.r * 100)}% → {fmt(v.p2)} · Đích 3 (1 / 1,618 / 2,618){" "}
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
            <p>Bộ đếm dùng bảy bậc; hai bậc ngoài cùng chỉ để tham khảo.</p>
          </article>
        </div>
      )}
      {tab === 1 && (
        <details>
          <summary>So sánh cùng bậc · {peers.ranked.length} nhánh · không đổi thứ hạng</summary>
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
            <p>{v53 ? "Kênh trên thang log" : "Kênh tuyến tính"} theo nến {units[frame].toLowerCase()}. Đổi trục chỉ đổi hiển thị.</p>
          </article>
          <article>
            <h4>Động lượng · RSI 14</h4>
            <strong className="w51-value">{one(last(osc.rsi))}</strong>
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
              <p>Kênh · {copy && skip.includes("channel") ? "Đã loại, cùng mọi kết quả suy từ kênh" : show(inputs.channel)}</p>
              <p>RSI phụ · {copy && skip.includes("rsi") ? "Đã loại" : one(last(osc.rsi))}</p>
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
            {live && parent && (
              <select aria-label="Loại thay đổi" value={why} onChange={(e) => setWhy(e.target.value as typeof why)}>
                {(Object.keys(change) as (typeof why)[]).map((v) => (
                  <option key={v} value={v}>
                    {change[v]}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              disabled={busy || (!live && !records) || running || priceMissing || bad}
              onClick={() => (live ? void saveLive() : save())}
            >
              {live && parent ? "Khóa bản sửa" : "Khóa bản mới"}
            </button>
            {parent && (
              <button type="button" onClick={() => setParent(null)}>
                Bỏ sửa
              </button>
            )}
          </div>
          <p>
            {live
              ? "Lưu vào tài khoản. Bản đã khóa không sửa, không xóa được; chỉ chấm các phiên sau lúc khóa."
              : records
                ? (journal.data ? "Đang ở mốc quá khứ" : "Chưa đăng nhập hoặc chưa nối được sổ trên máy chủ") +
                  ": lưu mô phỏng trên thiết bị này, chỉ chấm lần cắt sau mốc khóa."
                : "Không đọc được sổ trên thiết bị. Không ghi đè dữ liệu."}
          </p>
          {server.map((r) => (
            <details key={r.id}>
              <summary>
                {r.lock} · {r.side === 1 ? "Vượt" : "Dưới"} {fmt(r.level)} · {liveText(r.result)} · {r.reason}
                {r.revision > 1 ? " · bản " + r.revision : ""}
              </summary>
              <p>
                Khóa lúc {when(r.frozenAt)} · dữ liệu {r.snapshotId} · {r.expires} kỳ · vô hiệu {fmt(r.invalid)}
                {r.changeReason !== "first" ? " · " + change[r.changeReason] : ""}
              </p>
              <p>Thông số đã khóa · {policyLabel(r.policy)}</p>
              {!server.some((v) => v.parentId === r.id) && (
                <button
                  type="button"
                  onClick={() => {
                    setParent(r.id);
                    setSide(r.side);
                    setThreshold(String(r.level));
                    setLimit(String(r.expires));
                  }}
                >
                  Lập bản sửa
                </button>
              )}
            </details>
          ))}
          {!!visible.length && <h4>Mô phỏng trên thiết bị</h4>}
          {visible.map((r) => (
            <details key={r.id}>
              <summary>
                {r.lock} · {r.side === 1 ? "Vượt" : "Dưới"} {fmt(r.level)} · {assess(r, active, prefix)} · {r.reason}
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
        Giá cổ phiếu tính bằng nghìn đồng, đã điều chỉnh. Kiểm ngược trước 2025 không thấy các mức chiếu này hơn mức ngẫu nhiên; dùng để mô tả
        và tự phản biện, không phải tín hiệu.
      </p>
    </>
  );
}
