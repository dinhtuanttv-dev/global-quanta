import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PATTERN_VI, SETUP_VI } from "../../../lib/price-action/summary";
import { type Bar, type PriceActionResult, type PASetup } from "../../../lib/price-action/types";
import { PA_STUDY_FEE_BPS_PER_SIDE, type PaView, setupLevelsConsistent } from "../../../lib/price-action/view";
import { type Venue, venueTickSize } from "../../../lib/price-action/market";
import type { VenueMove } from "../../../lib/price-action/venueMove";
import { clampBps, efficiency, outcome, structureLab, study, valueArea, volumeLab } from "../../../lib/price-action/pro";
import "./priceActionPro.css";
import { liveZonesAt, zoneOverlapsBar } from "../../../lib/price-action/zones";
import { isLimitLocked, type LimitPct } from "../../../lib/price-action/math";

const Studio = lazy(() => import("./PriceActionStudio"));
const labels = ["Câu trả lời", "Cấu trúc", "Nến Nhật", "Setup", "Vùng giá", "Khối lượng", "Mô phỏng", "Kiểm định"];
const states = { forming: "Đang chờ", triggered: "Đã kích hoạt", invalidated: "Vô hiệu", expired: "Hết hạn" };
const trendVi = { bullish: "tăng", bearish: "giảm", mixed: "hỗn hợp", undetermined: "chưa xác định" };
const fmt = (n: number | null | undefined, d = 2) =>
  n == null || !Number.isFinite(n) ? "—" : n.toLocaleString("vi-VN", { maximumFractionDigits: d });
const pct = (n: number | null) => (n == null ? "—" : fmt(n * 100) + "%");
interface Props {
  ticker: string;
  timeframe: string;
  active: boolean;
  priceBasis: string | null;
  venue: Venue | null;
  /** Mã đã chuyển sàn (T-251): phần mô phỏng cũng phải biết, nếu không nến cũ bị xét theo sàn mới. */
  moved?: VenueMove | null;
  /** Biên độ theo khung + ngày (usePriceAction). */
  limit: LimitPct;
  view: PaView;
  result: PriceActionResult;
  bars: readonly Bar[];
  trendText: string;
  otherText: string;
  context: ReactNode;
  sides: ReactNode;
  zones: ReactNode;
  patterns: (pick: (date: string) => void) => ReactNode;
  swings: ReactNode;
  history: ReactNode;
  validation: ReactNode;
  focusBar?: { date: string };
  onJump?: (date: string) => void;
  discarded: number;
}
function Research({ bars, setups, limit }: { bars: readonly Bar[]; setups: PASetup[]; limit: LimitPct }) {
  const [h, setH] = useState(10),
    [slip, setSlip] = useState(5),
    [group, setGroup] = useState(""),
    [vol, setVol] = useState(false);
  const buys = useMemo(() => setups.filter((s) => s.direction === "bullish" && s.state === "triggered"), [setups]);
  const options = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of buys) {
      m.set(s.patternId, PATTERN_VI[s.patternId]);
      m.set(s.kind, SETUP_VI[s.kind]);
      if (s.trendAtTrigger) m.set(s.trendAtTrigger, "Xu hướng " + trendVi[s.trendAtTrigger]);
    }
    return m;
  }, [buys]);
  const base = useMemo(() => buys.filter((s) => !group || [s.kind, s.patternId, s.trendAtTrigger].some((x) => x === group)), [buys, group]);
  // study() chạy lại cả hai nhóm mỗi lần đổi kỳ / trượt giá / nhóm, không phải mỗi lần vẽ lại.
  const a = useMemo(() => study(bars, base, h, slip, limit), [bars, base, h, slip, limit]),
    b = useMemo(
      () => study(bars, base.filter((s) => s.volume.confirmed === true), h, slip, limit),
      [bars, base, h, slip, limit],
    );
  const r = vol ? b : a;
  return (
    <div className="pa-card">
      <div className="pa-row">
        <b>Nhóm mua · loại khoảng nắm giữ chồng lấn</b>
        <select aria-label="Nhóm kiểm định" value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">Tất cả</option>
          {[...options].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select aria-label="Kỳ quan sát" value={h} onChange={(e) => setH(+e.target.value)}>
          {[5, 10, 20].map((n) => (
            <option key={n} value={n}>
              {n} nến
            </option>
          ))}
        </select>
        <label>
          Trượt giá mỗi chiều (bps){" "}
          <input
            type="number"
            min={0}
            max={500}
            value={slip}
            onChange={(e) => setSlip(clampBps(+e.target.value))}
          />
        </label>
        <button aria-pressed={vol} onClick={() => setVol(!vol)}>
          Chỉ KL xác nhận
        </button>
      </div>
      <p>
        n={r.n} · Bỏ {r.censored} thiếu điều kiện, {r.overlap} trùng kỳ · Kỳ vọng ròng {pct(r.avg)} · Profit factor{" "}
        {fmt(r.pf)} · MAE {pct(r.mae)} · MFE {pct(r.mfe)}
      </p>
      <p>
        Khoảng Wilson 95% cho tỷ lệ dương {r.n ? pct(r.lower) + " – " + pct(r.upper) : "—"} · Giả định mẫu độc lập,
        chỉ tham khảo.
      </p>
      <p>
        So sánh trung bình ròng · Toàn nhóm {pct(a.avg)} (n={a.n}) · Có KL xác nhận {pct(b.avg)} (n={b.n})
      </p>
      <b>Kiểm tra cuốn chiếu · quy tắc cố định</b>
      {r.folds.map((f) => (
        <p key={f.date}>
          {f.date} · Trước mốc {pct(f.train.avg)} (n={f.train.n}) → ngoài mẫu {pct(f.test.avg)} (n={f.test.n})
        </p>
      ))}
      <small>
        Cửa sổ đầu 40%, sau đó 3 đoạn 20%. Loại sự kiện cắt biên. Giá mở nến sau, phí {fmt(PA_STUDY_FEE_BPS_PER_SIDE, 1)} bps mỗi chiều. MAE/MFE
        theo % giá mở. Không có lỗ thì Profit factor để trống.
      </small>
    </div>
  );
}
export default function PriceActionPro(p: Props) {
  const { view: v, result: r, venue } = p;
  const bars = useMemo(() => p.bars.slice(0, r.trend.asOfIndex + 1), [p.bars, r.trend.asOfIndex]);
  const root = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0),
    [closed, setClosed] = useState<number[]>([]);
  const [opened, setOpened] = useState<number[]>([]),
    [filter, setFilter] = useState("");
  const [rank, setRank] = useState(false);
  const [focus, setFocus] = useState<{ date: string }>();
  const [setup, setSetup] = useState<PASetup>();
  const sections = () => Array.from(root.current?.querySelectorAll<HTMLElement>("[data-pa-block]") ?? []);
  function go(i: number, scroll = true) {
    setClosed((old) => old.filter((n) => n !== i));
    setCurrent(i);
    setOpened((old) => (old.includes(i) ? old : [...old, i]));
    requestAnimationFrame(() => {
      if (!scroll) return;
      const target = sections()[i],
        dock = root.current?.closest<HTMLElement>(".ws-dock-body");
      if (!target) return;
      if (dock && dock.scrollHeight > dock.clientHeight) {
        dock.scrollTop += target.getBoundingClientRect().top - dock.getBoundingClientRect().top - 68;
      } else target.scrollIntoView?.({ block: "start" });
    });
  }
  useEffect(() => {
    if (!p.active || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) {
            const i = Number((e.target as HTMLElement).dataset.paBlock);
            if (i === 2 || i === 6) setOpened((old) => (old.includes(i) ? old : [...old, i]));
          }
        const top = root.current?.querySelector("nav")?.getBoundingClientRect().bottom ?? 0;
        const k = sections().findIndex((x) => x.getBoundingClientRect().bottom > top + 32);
        if (k >= 0) setCurrent(k);
      },
      { threshold: [0, 0.15, 0.5, 0.85, 1] },
    );
    sections().forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [p.active]);
  useEffect(() => {
    const nav = root.current?.querySelector("nav"),
      button = nav?.children[current] as HTMLElement | undefined;
    if (nav && button && nav.scrollWidth > nav.clientWidth)
      nav.scrollLeft = button.offsetLeft - (nav.clientWidth - button.offsetWidth) / 2;
  }, [current]);
  useEffect(() => {
    if (p.focusBar) {
      setFocus(p.focusBar);
      // Chọn nến trên biểu đồ: chỉ cuộn khi bảng nằm trong dock riêng (biểu đồ vẫn thấy được); bố cục cổ điển thì chỉ mở khối, không cuộn trang.
      go(2, Boolean(root.current?.closest(".ws-dock-body")));
    }
  }, [p.focusBar]);
  function block(i: number, content: ReactNode) {
    const hide = closed.includes(i);
    return (
      <section key={i} data-pa-block={i} className="pa-section">
        <div className="pa-head">
          <b>
            <em>{"ABCDEFGH"[i]}</em>
            {i === 0 ? "Price Action · " + p.ticker + " · " + p.timeframe : labels[i]}
          </b>
          <button
            aria-expanded={!hide}
            aria-label={(hide ? "Mở " : "Thu gọn ") + labels[i]}
            onClick={() => (hide ? go(i) : setClosed([...closed, i]))}
          >
            {hide ? "+ Mở" : "− Thu gọn"}
          </button>
        </div>
        <div hidden={hide}>
          <div className="pa-stack">{content}</div>
        </div>
      </section>
    );
  }
  const list = useMemo(() => r.setups.filter(setupLevelsConsistent).reverse(), [r]);
  const grade = (s: PASetup) =>
    Number(s.rewardRiskOk === true) + Number(s.volume.confirmed === true) + Number(s.state === "triggered");
  const rows = list.filter((s) => !filter || filter === s.state);
  if (rank) rows.sort((a, b) => grade(b) - grade(a) || b.confirmedIndex - a.confirmedIndex);
  const live = [v.buy.recent, v.buy.pending, v.sell.recent, v.sell.pending].flatMap((x) => (x ? [x.setup] : []));
  const support = v.zones.find((z) => z.role === "support"),
    resistance = v.zones.find((z) => z.role === "resistance");
  const vols = [10, 20, 50].map((n) => volumeLab(bars, n)),
    vol = vols[1];
  const area = valueArea(bars.slice(-20)),
    prior = valueArea(bars.slice(-40, -20));
  const gaps = bars
    .flatMap((b, i) => {
      const prev = bars[i - 1];
      if (!prev || !(b.low > prev.high || b.high < prev.low)) return [];
      const up = b.low > prev.high,
        level = up ? prev.high : prev.low;
      return [{ i, up, level, date: b.date }];
    })
    .slice(-8);
  const trend = r.trend.state;
  const candidates = r.patterns.filter((x) => x.confirmedIndex === bars.length - 1);
  function explain(buy: boolean) {
    const dir = buy ? "bullish" : "bearish",
      side = buy ? v.buy : v.sell;
    const rev = candidates.filter((x) => x.direction === dir && x.role === "reversal");
    const cont = candidates.some(
      (x) =>
        ["INSIDE_BAR", "NR7", "THREE_BAR_PULLBACK"].includes(x.id) &&
        (x.direction === dir || x.direction === "two_sided"),
    );
    const i = bars.length - 1;
    const touch =
      rev.length > 0 &&
      liveZonesAt(r.zones, i, buy ? "support" : "resistance").some((z) =>
        zoneOverlapsBar(z, {
          ...bars[i],
          low: Math.min(...rev.map((x) => x.priceLow)),
          high: Math.max(...rev.map((x) => x.priceHigh)),
        }),
      );
    const s = side.recent?.setup ?? side.pending?.setup;
    if (s) return PATTERN_VI[s.patternId] + " · " + states[s.state] + " · " + s.stateDate;
    if (isLimitLocked(bars, i, p.limit))
      return "Nến cuối khóa biên, không tạo setup mới";
    return (
      "Nến cuối · " +
      (rev.length ? (touch ? "đảo chiều chạm vùng" : "đảo chiều chưa giao vùng hợp lệ") : "thiếu mẫu đảo chiều") +
      " · " +
      (trend !== dir
        ? "xu hướng chưa cùng chiều"
        : cont
          ? "kiểm tra mức kích hoạt và vô hiệu"
          : "thiếu mẫu tiếp diễn")
    );
  }
  const answers: [string, string, number, number][] = [
    [
      "Xu hướng hai khung ra sao?",
      p.trendText + " · Khung đối chiếu " + p.otherText + (v.broken ? " · Đã phá cấu trúc" : ""),
      1,
      r.swings.length,
    ],
    [
      "Có setup mua nào?",
      explain(true),
      3,
      v.buy.recent || v.buy.pending ? Number(!!v.buy.recent) + Number(!!v.buy.pending) : 0,
    ],
    [
      "Vùng gần nhất ở đâu?",
      "Hỗ trợ " + fmt(support?.mid) + " · Kháng cự " + fmt(resistance?.mid) + " · Đóng cửa " + fmt(v.lastClose),
      4,
      v.zones.length,
    ],
    [
      "Khối lượng có gì đáng chú ý?",
      vol.tag + " · RVOL20 " + fmt(vol.rvol) + "× · Tăng/giảm " + fmt(vol.upDownRatio),
      5,
      Math.min(20, bars.length - 1),
    ],
    ["Có rủi ro thoát vị thế?", explain(false), 3, Number(!!v.sell.recent) + Number(!!v.sell.pending)],
    [
      "Tỷ lệ lời/lỗ có đủ?",
      live
        .map(
          (s) =>
            PATTERN_VI[s.patternId] +
            " " +
            fmt(s.rewardRisk) +
            "R " +
            (s.rewardRiskOk == null ? "thiếu mốc" : s.rewardRiskOk ? "đạt" : "dưới 1,5R"),
        )
        .join(" · ") || "Chưa có setup gần đây để đo",
      6,
      live.length,
    ],
    [
      "Nến cuối có mẫu nào?",
      candidates.map((x) => PATTERN_VI[x.id]).join(" · ") || "Chưa có mẫu của bộ quy tắc chính",
      2,
      candidates.length,
    ],
    [
      "Bằng chứng lịch sử ra sao?",
      "PA-VOL-r1 chưa đạt · Xem phân bố lợi suất sau phí và mẫu không chồng lấn.",
      7,
      v.study?.triggered ?? 0,
    ],
  ];
  function studio(i: number) {
    return opened.includes(i) && !closed.includes(i) && p.active ? (
      <Suspense fallback={<p>Đang tải mô phỏng…</p>}>
        <Studio
          bars={bars}
          ticker={p.ticker}
          timeframe={p.timeframe}
          priceBasis={p.priceBasis}
          venue={venue}
          moved={p.moved}
          candle={i === 2}
          features={r.candleFeatures}
          focus={i === 2 ? focus : undefined}
          selected={i === 6 ? setup : undefined}
          onJump={p.onJump}
        />
      </Suspense>
    ) : (
      <button onClick={() => go(i)}>Mở {labels[i]}</button>
    );
  }
  return (
    <div ref={root} className="tw-scope pa-pro" data-testid="pa-dock">
      <nav aria-label="Các phần Price Action">
        {labels.map((x, i) => (
          <button key={x} aria-current={current === i ? "location" : undefined} onClick={() => go(i)}>
            {"ABCDEFGH"[i]}　{x}
          </button>
        ))}
      </nav>
      {block(
        0,
        <>
          <div className="pa-row">
            <b>Câu trả lời</b>
            <span>
              {bars.length} nến đã đóng · {p.priceBasis ?? "Chưa rõ cơ sở giá"} · {r.engineVersion}
            </span>
            <span className="pa-warn">Mô tả · chưa xác nhận lợi thế</span>
          </div>
          {p.context}
          {p.discarded > 0 && <p className="pa-warn">Loại {p.discarded} nến OHLC không hợp lệ trước phân tích.</p>}
          {r.warnings.map((x) => (
            <p key={x} className="pa-warn">
              {x}
            </p>
          ))}
          <div className="pa-grid">
            {answers.map(([q, text, to, n]) => (
              <article key={q} className="pa-card">
                <div className="pa-head">
                  <b>{q}</b>
                  <small>n={n}</small>
                </div>
                <p>{text}</p>
                <div className="pa-row">
                  <small>
                    {!venue || (to === 5 && vol.rvol == null) ? "Dữ liệu hạn chế" : "Đến " + v.asOfDate}
                  </small>
                  <small>{n ? "Có quan sát" : "Chưa có mẫu"}</small>
                  <small className="pa-warn">Chỉ mô tả</small>
                  <button onClick={() => go(to)}>Xem căn cứ ↗</button>
                </div>
              </article>
            ))}
          </div>
        </>,
      )}
      {block(
        1,
        <>
          <p>
            Hiệu suất dịch chuyển ER20 {pct(efficiency(bars))} · |Thay đổi ròng| / tổng biến động tuyệt đối ·{" "}
            {v.broken ? "Đã phá cấu trúc" : "Chưa ghi nhận phá cấu trúc"}
          </p>
          <p>
            {structureLab(bars, r.swings).join(" · ") || "Chưa có cụm ba cực trị hoặc kiểm tra lại biên 20 nến."}
          </p>
          <small>Sakata thử nghiệm · ba đỉnh hoặc đáy đã xác nhận chênh tối đa 1,5%.</small>
          {p.swings}
        </>,
      )}
      {block(
        2,
        <>
          {studio(2)}
          {p.patterns((date) => {
            setFocus({ date });
            go(2);
          })}
        </>,
      )}
      {block(
        3,
        <>
          <p className="pa-warn">
            Mức phân tích theo {p.priceBasis ?? "cơ sở chưa rõ"} · Không tự quy đổi thành giá đặt lệnh. Cảnh báo
            theo đóng cửa ngày.
          </p>
          {p.sides}
          <div className="pa-row">
            <b>Nhật ký setup</b>
            <select aria-label="Lọc setup" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">Tất cả</option>
              {Object.entries(states).map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
            <button aria-pressed={rank} onClick={() => setRank(!rank)}>
              Xếp theo số lớp đạt
            </button>
            <span>
              {rows.length}/{list.length} · {r.setups.length - list.length} mức không nhất quán
            </span>
          </div>
          <small>
            Mỗi lớp một điểm · đã kích hoạt, R:R đạt, KL xác nhận. Điểm mô tả lịch sử, không phải xác suất. Không
            tính lại sau khi chạm biên.
          </small>
          <div className="pa-log">
            {!rows.length && <p>Không có setup khớp bộ lọc.</p>}
            {rows.map((s) => {
              const off =
                venue &&
                [s.entryReference, s.invalidationLevel, s.targetReferences[0]?.price].some(
                  (x) =>
                    x != null &&
                    Math.abs(x / venueTickSize(venue, x) - Math.round(x / venueTickSize(venue, x))) > 1e-7,
                );
              return (
                <div key={s.id} className="pa-row">
                  <b>
                    {s.confirmedDate} · {s.direction === "bullish" ? "Mua" : "Thoát"} · {PATTERN_VI[s.patternId]}
                  </b>
                  <span>
                    {states[s.state]} · {outcome(bars, s)}
                  </span>
                  <span>
                    {grade(s)}/3 · {fmt(s.rewardRisk)}R
                  </span>
                  {off && <span className="pa-warn">Lệch bước giá · kiểm tra cơ sở giá</span>}
                  <button
                    onClick={() => {
                      setSetup({ ...s });
                      go(6);
                    }}
                  >
                    Mô phỏng ↗
                  </button>
                </div>
              );
            })}
          </div>
        </>,
      )}
      {block(
        4,
        <>
          {!support && <p>Không có hỗ trợ trong nhóm vùng gần nhất.</p>}
          {!resistance && <p>Không có kháng cự trong nhóm vùng gần nhất.</p>}
          {p.zones}
          <div className="pa-grid">
            <div className="pa-card">
              <b>Vùng giá trị 70% · ước tính 20 nến</b>
              {area ? (
                <>
                  <p>
                    {fmt(area.low)} – {fmt(area.high)} · Giá kiểm soát {fmt(area.poc)} · Kỳ trước {fmt(prior?.poc)}
                  </p>
                  <div className="pa-hist">
                    {area.bins.map((x, i) => (
                      <i key={i} title={fmt(x)} style={{ height: (100 * x) / Math.max(...area.bins) + "%" }} />
                    ))}
                  </div>
                </>
              ) : (
                <p>Thiếu dữ liệu</p>
              )}
              <small>
                Gán toàn bộ KL mỗi nến cho (H+L+C)/3, chia 12 khoảng, mở rộng từ đỉnh KL. Không có dữ liệu từng giao
                dịch.
              </small>
            </div>
            <div className="pa-card">
              <b>Khoảng trống gần đây</b>
              {!gaps.length && <p>Chưa có gap</p>}
              {gaps.map((g) => (
                <p key={g.date}>
                  {g.date} · {g.up ? "Tăng" : "Giảm"} · {fmt(g.level)} ·{" "}
                  {bars.slice(g.i + 1).some((x) => (g.up ? x.low <= g.level : x.high >= g.level))
                    ? "Đã lấp"
                    : "Chưa lấp"}
                </p>
              ))}
            </div>
          </div>
        </>,
      )}
      {block(
        5,
        <>
          <div className="pa-grid">
            {vols.map((x, i) => (
              <div key={i} className="pa-card">
                <b>
                  RVOL {[10, 20, 50][i]} · {fmt(x.rvol)}×
                </b>
                <p>
                  {x.tag} · Biên độ {fmt(x.spread)}×
                </p>
                <p>
                  Phân vị {pct(x.rank)} · Z bền vững {fmt(x.z)} · KL tăng/giảm {fmt(x.upDownRatio)}
                </p>
              </div>
            ))}
          </div>
          <small>
            RVOL so với trung bình trước nến hiện tại. Z dùng trung vị và 1,4826 × MAD. Tỷ số tăng/giảm dùng quy ước
            chặn của bộ máy chính khi không có phiên giảm.
          </small>
        </>,
      )}
      {block(6, studio(6))}
      {block(
        7,
        <>
          {p.validation}
          {p.history}
          <Research bars={bars} setups={list} limit={p.limit} />
        </>,
      )}
    </div>
  );
}
