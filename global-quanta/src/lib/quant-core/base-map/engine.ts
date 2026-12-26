// @gq/quant-core · Nền giá — bộ tính: nến -> BaseMapDoc (thuần hàm, không DOM, không đồng hồ). Quy tắc suy ra từ MỘT ảnh mẫu, chưa phải công
// thức gốc và chưa kiểm định; ngưỡng nằm ở config.ts. Mọi thứ tại nến t chỉ dùng bars[0..t], nên chạy trên tiền tố cho cùng kết quả:
//  • nền chỉ được gọi là nền sau `minWeeks` tuần (knownDate); đỉnh / đáy quan trọng chỉ biết sau `pivotSide` nến (confirmedDate);
//  • mục tiêu đã chạm / đáy đã thủng là việc XẢY RA SAU, chỉ dò tới nến cuối đang có.
import type { Bar } from "../math";
import type { Stage4 } from "../mtf3/structure";
import { atr as atrOf, ema, sma } from "../mtf3/series";
import { cleanBars } from "./clean";
import { BASE_MAP_VERSION, configFor } from "./config";
import type { BaseMapDoc, BaseMapOptions, BmBase, BmConfig, BmConfigPatch, BmEvent, BmKeyLevel, BmLeg, BmStageSegment, BmTf, BmWarning } from "./types";

/** Điều khung lớn không tự thấy được sau khi gộp nến (frames.ts chuyển từ khung Ngày sang). */
export interface BmUpstream { warnings?: BmWarning[]; /** Chỉ số nến CHỨA một chỗ hở giá nghi chưa điều chỉnh. */ gapInside?: number[]; /** Chỗ hở đã xét theo biên độ sàn ở khung Ngày. */ limited?: boolean }

type Ohlc = { H: number[]; L: number[]; C: number[]; atr: number[]; dates: string[] };
const orNull = (xs: number[]) => xs.map((x) => (Number.isFinite(x) ? x : null));
const dmy = (d: string) => (/^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : d);
const listDates = (ds: string[]) => ds.slice(0, 5).map(dmy).join(", ") + (ds.length > 5 ? ` và ${ds.length - 5} ngày khác` : "");
const inPosition = (s: Stage4) => s === "S2" || s === "S3";

/** Chỉ số giá trị lớn nhất (sgn = 1) / nhỏ nhất (sgn = −1) trong [from, to]; bằng nhau lấy nến đầu tiên. */
function argExt(xs: number[], from: number, to: number, sgn: 1 | -1): number {
  let k = from;
  for (let i = from + 1; i <= to; i++) if (sgn * (xs[i] - xs[k]) > 0) k = i;
  return k;
}

/**
 * Giai đoạn 1–4 theo SMA `stageMa` và độ dốc `slopeLen` nến. GĐ2: dốc lên rõ và giá trên MA; GĐ4: dốc xuống rõ (kể cả khi giá nhảy lên trên MA,
 * như 7/2025 trong ảnh mẫu). Đang GĐ2/3 thì vùng xám thành GĐ3 (hoặc giữ GĐ2 khi MA còn dốc và giá mới thủng nhẹ); chưa từng tăng thì vùng xám là GĐ1.
 */
function stageByMa(C: number[], ma: number[], c: BmConfig): Stage4[] {
  const out = new Array<Stage4>(C.length).fill("NA");
  let st: Stage4 = "NA";
  for (let i = c.stageMa - 1 + c.slopeLen; i < C.length; i++) {
    const slope = (ma[i] / ma[i - c.slopeLen] - 1) * 100, above = C[i] > ma[i], up = slope > c.slopeUpPct, down = slope < -c.slopeDownPct;
    if (up && above) st = "S2";
    else if (down && !above) st = "S4";
    else if (inPosition(st)) st = up && C[i] > ma[i] * c.stage2HoldRatio ? "S2" : down ? "S4" : "S3";
    else st = down ? "S4" : "S1";
    out[i] = st;
  }
  return out;
}

/** Các nhịp giảm trong nền: đảo chiều khi giá đi ngược ≥ k × ATR của chính nến đó; nhịp cuối chưa có hồi đủ -> open. */
function legsOf(x: Ohlc, from: number, to: number, k: number): BmLeg[] {
  const legs: BmLeg[] = [];
  let falling = true, hi = from, lo = from;
  const push = (open: boolean) => legs.push({ hiIndex: hi, hiDate: x.dates[hi], hi: x.H[hi], loIndex: lo, loDate: x.dates[lo], lo: x.L[lo], depthPct: (1 - x.L[lo] / x.H[hi]) * 100, open });
  for (let i = from + 1; i <= to; i++) {
    const th = k * x.atr[i]; // chưa có ATR (NaN) -> không đảo chiều
    if (falling) {
      if (x.L[i] < x.L[lo]) lo = i;
      else if (x.H[i] - x.L[lo] >= th) { push(false); falling = false; hi = i; }
    } else if (x.H[i] > x.H[hi]) hi = i;
    else if (x.H[hi] - x.L[i] >= th) { falling = true; lo = argExt(x.L, hi, i, -1); } // ATR đổi giữa chừng có thể đã bỏ qua một đáy thấp hơn
  }
  if (falling && lo > hi) push(true);
  return legs;
}

/** Đáy W: hai đáy nhịp LIỀN NHAU lệch ≤ tolPct, cách ≥ minGapBars, giữa hồi ≥ reboundPct so với đáy cao hơn; lấy cặp gần nhất. */
function wBottomOf(x: Ohlc, legs: BmLeg[], c: BmConfig["wBottom"]): BmBase["wBottom"] {
  for (let j = legs.length - 1; j > 0; j--) {
    const a = legs[j - 1].loIndex, b = legs[j].loIndex;
    if (b - a < c.minGapBars || Math.abs(x.L[b] / x.L[a] - 1) * 100 > c.tolPct) continue;
    if (b - a < 2) continue;
    const m = argExt(x.H, a + 1, b - 1, 1); // đỉnh giữa phải nằm GIỮA hai đáy
    if ((x.H[m] / Math.max(x.L[a], x.L[b]) - 1) * 100 >= c.reboundPct) return { lo1Index: a, lo1Date: x.dates[a], midIndex: m, midDate: x.dates[m], lo2Index: b, lo2Date: x.dates[b] };
  }
  return null;
}

/**
 * Đường cổ đáy W ĐÃ VƯỢT, ở mọi giai đoạn (đường gạch xanh ngọc trong ảnh mẫu): đáy ±pivotSide (lo1); sau đó một đáy thấp hơn, không quá `tolPct`; đỉnh giữa
 * cao hơn lo1 ≥ `reboundPct`. Chỉ gọi tên khi ĐÓNG CỬA vượt đỉnh giữa, nên không vẽ sớm và không biến mất về sau. Thủng quá `tolPct` hoặc đã có đáy ±pivotSide khác thì bỏ.
 */
function necksOf(x: Ohlc, lows: number[], c: BmConfig): { lo1: number; mid: number; lo2: number; end: number }[] {
  const out: { lo1: number; mid: number; lo2: number; end: number }[] = [], n = x.C.length, w = c.wBottom;
  for (let q = 0; q < lows.length; q++) {
    const a = lows[q], next = lows[q + 1] ?? n, floor = x.L[a] * (1 - w.tolPct / 100);
    let hi = a + 1, mid = -1, lo2 = -1;
    for (let i = a + 1; i < n; i++) {
      if (x.L[i] < floor || (lo2 < 0 && i > next)) break; // qua đáy ±pivotSide kế tiếp mà chưa có đáy sau -> cặp này thuộc về đáy kế tiếp (và giữ phép dò gần tuyến tính)
      if (i > a + 1 && x.L[i] < x.L[lo2 < 0 ? a : lo2]) { if (i > next) break; lo2 = i; mid = hi; }
      if (lo2 >= 0 && i > lo2 && x.C[i] > x.H[mid]) {
        if (i >= a + c.pivotSide && lo2 - a >= w.minGapBars && (x.H[mid] / x.L[a] - 1) * 100 >= w.reboundPct && !out.some((o) => o.mid === mid)) out.push({ lo1: a, mid, lo2, end: i });
        break;
      }
      if (x.H[i] > x.H[hi]) hi = i;
    }
  }
  return out;
}

/** RT: đoạn `n` nến có biên độ hẹp nhất trong nền (sau nến đầu, trước nến phá vỡ / nến đang xét); bằng nhau lấy đoạn sớm hơn. */
function rtOf(x: Ohlc, start: number, end: number, n: number): BmBase["rt"] {
  let best: BmBase["rt"] = null;
  for (let j = start + n; j < end; j++) {
    const hi = x.H[argExt(x.H, j - n + 1, j, 1)], lo = x.L[argExt(x.L, j - n + 1, j, -1)], r = (hi / lo - 1) * 100;
    if (!best || r < best.rangePct) best = { index: j, fromDate: x.dates[j - n + 1], toDate: x.dates[j], price: hi, rangePct: r };
  }
  return best;
}

/**
 * Đỉnh / đáy quan trọng: cực trị của ±side nến. Giá BẰNG NHAU trong cửa sổ ra nhiều mức trùng giá (đúng bộ máy mẫu) — lớp vẽ nên gộp theo giá. Nến đóng cửa vượt mức đầu tiên tìm bằng ngăn xếp
 * đơn điệu + nhị phân, để cổ phiếu ít biến động (rất nhiều mức) không thành O(n²).
 */
function keyLevelsOf(x: Ohlc, side: number): BmKeyLevel[] {
  const n = x.C.length, scan = (P: number[], sgn: 1 | -1, kind: "H" | "L"): BmKeyLevel[] => {
    const out: BmKeyLevel[] = [], st: number[] = []; // đáy -> đỉnh ngăn xếp: chỉ số giảm dần, sgn·C giảm dần
    for (let i = n - 1; i >= side; i--) {
      if (i + side < n) {
        let ok = true;
        for (let j = i - side; ok && j <= i + side; j++) ok = sgn * (P[i] - P[j]) >= 0;
        if (ok) {
          let a = 0, b = st.length; // số phần tử đầu ngăn xếp có đóng cửa vượt mức; phần tử cuối của đoạn đó là nến GẦN i nhất
          while (a < b) { const m = (a + b) >> 1; if (sgn * (x.C[st[m]] - P[i]) > 0) a = m + 1; else b = m; }
          out.push({ index: i, date: x.dates[i], confirmedDate: x.dates[i + side], price: P[i], kind, brokenDate: a ? x.dates[st[a - 1]] : null });
        }
      }
      while (st.length && sgn * (x.C[st[st.length - 1]] - x.C[i]) <= 0) st.pop();
      st.push(i);
    }
    return out;
  };
  return [...scan(x.L, -1, "L"), ...scan(x.H, 1, "H")].sort((a, b) => a.index - b.index || (a.kind === b.kind ? 0 : a.kind === "L" ? -1 : 1));
}

function segmentsOf(S: Stage4[], dates: string[]): BmStageSegment[] {
  const out: BmStageSegment[] = [];
  for (let i = 0; i < S.length; i++) {
    const last = out[out.length - 1];
    if (last && last.stage === S[i]) { last.to = dates[i]; last.bars++; } else out.push({ stage: S[i], from: dates[i], to: dates[i], bars: 1 });
  }
  return out;
}

const EVENT_RANK: Record<BmEvent["type"], number> = { stage: 0, breakout: 1, target: 2, lcp: 3, stop: 4 };
export const sortEvents = (ev: BmEvent[]): BmEvent[] => ev.sort((a, b) => a.index - b.index || EVENT_RANK[a.type] - EVENT_RANK[b.type]);

/** Nến đầu của chuỗi có đúng là những phiên đầu sau niêm yết (lệch ≤ 7 ngày lịch)? Không thì lịch sử bị cắt, không xét nền IPO. */
export const hasIpoHistory = (firstDate: string | undefined, listingDate: string | null | undefined): boolean =>
  !!firstDate && !!listingDate && Math.abs(Date.parse(firstDate.slice(0, 10)) - Date.parse(listingDate.slice(0, 10))) <= 7 * 864e5;

const defined = (p: BmConfigPatch = {}): BmConfigPatch => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined));
const UNIT: Record<BmTf, string> = { D: "phiên", W: "tuần" };

export function buildBaseMap(input: Bar[], opts: BaseMapOptions, upstream: BmUpstream = {}): BaseMapDoc {
  const c = configFor(opts.tf, defined(opts.config));
  if (opts.stages && opts.stages.length !== input.length) throw new Error(`buildBaseMap: "stages" có ${opts.stages.length} phần tử nhưng có ${input.length} nến — hai mảng phải dài bằng nhau.`);
  const cl = cleanBars(input), bars = cl.bars, n = bars.length, t = n - 1, unit = UNIT[opts.tf];
  // nến mới nhất hỏng và đã bị bỏ -> nến cuối còn lại là một phiên cũ hơn, chắc chắn đã đóng
  const lastClosed = opts.lastClosed !== false || !cl.lastKept, provisional = (i: number) => !lastClosed && i === t;
  const dates = bars.map((b) => b.date), H = bars.map((b) => b.high), L = bars.map((b) => b.low), C = bars.map((b) => b.close), V = bars.map((b) => b.volume);
  const warnings: BmWarning[] = [...(upstream.warnings ?? [])], events: BmEvent[] = [];
  const warn = (code: BmWarning["code"], text: string, ds?: string[]) => { warnings.push(ds ? { code, text, dates: ds } : { code, text }); };

  // --- cảnh báo dữ liệu ---
  if (cl.badDates.length) warn("BAD_BARS", `Đã bỏ ${cl.badDates.length} nến có giá hỏng: ${listDates(cl.badDates)}.`, cl.badDates);
  if (cl.unsortedDates.length) warn("UNSORTED", `${cl.unsortedDates.length} nến trùng ngày hoặc sai thứ tự, đã xếp lại (ngày trùng giữ bản sau cùng): ${listDates(cl.unsortedDates)}.`, cl.unsortedDates);
  if (!n) warn("EMPTY", "Không có nến nào để tính.");
  if (opts.priceBasis == null) warn("BASIS_UNKNOWN", "Không rõ giá đã điều chỉnh cổ tức và chia tách hay chưa.");
  // Biết biên độ sàn: hở quá biên độ gần như luôn là quyền chưa điều chỉnh (ngoại lệ: lúc đó mã ở sàn khác). Không biết: giá báo đã điều chỉnh mà vẫn hở lớn thường do tin -> chỉ cảnh báo.
  const limited = opts.tf === "D" && opts.dailyLimitPct != null && opts.dailyLimitPct > 0, gapPct = limited ? opts.dailyLimitPct! + 2 : c.gapSuspectPct;
  // Mã đổi sàn giữa chuỗi: phiên cũ xét theo biên độ sàn cũ.
  const moved = limited ? opts.dailyLimitBefore ?? null : null, limitAt = (i: number) => (moved && dates[i].slice(0, 10) < moved.until ? moved.pct + 2 : gapPct);
  const basis = opts.priceBasis ?? "", full = basis === "INDEX_POINTS" || basis === "ADJUSTED_CUMULATIVE", trusted = !limited && !upstream.limited && full;
  // SSI_LATEST_EVENT_ADJUSTED chỉ điều chỉnh đợt quyền gần nhất: tên có "ADJUSTED" nhưng nến cũ vẫn lệch.
  if (opts.priceBasis != null && !full) warn("BASIS_UNKNOWN", "Giá chưa điều chỉnh đủ mọi đợt cổ tức và chia tách: các mức và đường trung bình đi qua ngày chốt quyền cũ có thể sai.");
  const gaps: number[] = [], bad = new Set(cl.badDates);
  /** Thiếu phiên giữa hai nến (nến hỏng đã bỏ, nghỉ > 5 ngày lịch): hở nhiều phiên cộng lại, không so với biên độ MỘT phiên. */
  const skipped = (i: number) => Date.parse(dates[i].slice(0, 10)) - Date.parse(dates[i - 1].slice(0, 10)) > 5 * 864e5 || [...bad].some((d) => d > dates[i - 1] && d < dates[i]);
  for (let i = 1; i < n; i++) if (Math.abs(bars[i].open / C[i - 1] - 1) * 100 > (limited && skipped(i) ? c.gapSuspectPct : limitAt(i))) gaps.push(i);
  if (gaps.length) { const ds = gaps.map((i) => dates[i]); warn("PRICE_GAP", `Giá mở cửa lệch hơn ${moved ? `biên độ ngày + 2 điểm %` : `${gapPct}%`} so với đóng cửa trước (${listDates(ds)}): ${trusted ? "giá đã điều chỉnh nên nhiều khả năng do tin rất lớn." : limited ? `vượt biên độ ngày ${moved ? `của sàn lúc đó (${moved.pct}% trước ngày chuyển sàn ${dmy(moved.until)}, ${opts.dailyLimitPct}% từ ngày đó): nhiều khả năng giá chưa điều chỉnh hết.` : `${opts.dailyLimitPct}% của sàn hiện tại: nhiều khả năng giá chưa điều chỉnh hết, trừ khi lúc đó mã ở sàn khác.`} Nếu chưa điều chỉnh thì các mức tính qua ngày này đều sai.` : "có thể giá chưa điều chỉnh, hoặc do tin rất lớn. Nếu chưa điều chỉnh thì đường trung bình, giai đoạn và nền đi qua ngày này đều sai."}`, ds); }
  if (n) {
    if (n < c.stageMa + c.slopeLen) warn("SHORT_HISTORY", `Có ${n} ${unit}, cần ít nhất ${c.stageMa + c.slopeLen} để tính MA${c.stageMa} và độ dốc của nó.`);
    if (n < c.hl52Bars) warn("NO_52W", `Chưa đủ 52 tuần (${n}/${c.hl52Bars} ${unit}): đỉnh và đáy chỉ tính trên phần đã có.`);
    if (V.filter((v) => v === 0).length * 2 > n) warn("NO_VOLUME", "Phần lớn nến không có khối lượng: không xét được phá vỡ có khối lượng lớn hay không.");
    if (!lastClosed) warn("LAST_BAR_OPEN", opts.tf === "W" ? "Tuần cuối chưa hết: tín hiệu tại nến này là tạm tính." : "Phiên cuối chưa đóng cửa: tín hiệu tại nến này là tạm tính.", [dates[t]]);
  }

  // --- chuỗi nền ---
  const stageMa = sma(C, c.stageMa), fast = ema(C, c.ma.fast), mid = sma(C, c.ma.mid), long = sma(C, c.ma.long), atr = atrOf(bars, c.atrLen);
  const x: Ohlc = { H, L, C, atr, dates };
  const S: Stage4[] = opts.stages ? cl.source.map((i) => opts.stages![i]) : stageByMa(C, stageMa, c);
  for (let i = 1; i < n; i++) if (S[i] !== S[i - 1] && S[i] !== "NA" && S[i - 1] !== "NA") events.push({ type: "stage", index: i, date: dates[i], from: S[i - 1], to: S[i], provisional: provisional(i) });

  // --- nền giá ---
  /** KL nến phá vỡ / TB `volAvg` nến ĐỨNG TRƯỚC nó — cùng cách với MTF v3 và SEPA, để một phá vỡ không có hai tỷ lệ trong một ứng dụng. Cộng thẳng cửa sổ: tổng trượt của KL lẻ để lại số dư ≠ 0 khi cả cửa sổ bằng 0. */
  const volRatioAt = (i: number): number | null => {
    if (i < c.volAvg) return null;
    let s = 0;
    for (let j = i - c.volAvg; j < i; j++) s += V[j];
    return s > 0 && V[i] > 0 ? V[i] / (s / c.volAvg) : null; // khối lượng 0 = thiếu số, không phải phá vỡ khối lượng thấp
  };
  const depthTo = (p: number, to: number) => (1 - L[argExt(L, p, to, -1)] / H[p]) * 100;
  const make = (kind: BmBase["kind"], p: number, end: number | null, known: number, id: { number: number | null; short: boolean; named: boolean }): BmBase => {
    const last = end == null ? t : end - 1, lo = argExt(L, p, last, -1), len = (end ?? t) - p, weeks = Math.floor(len / c.weekBars), depthPct = (1 - L[lo] / H[p]) * 100;
    const size = `${weeks} tuần · ${Math.round(depthPct)}%`, name = `${id.named ? `Nền ${id.number}` : "Pivot"}${id.short ? " (nông)" : ""}`;
    const legs = legsOf(x, p, last, c.zigzagAtrK), volRatio = end == null ? null : volRatioAt(end);
    let tail = legs.length ? 1 : 0;
    for (let j = legs.length - 1; j > 0 && legs[j].depthPct <= legs[j - 1].depthPct * c.vcpRatio; j--) tail++;
    return {
      id: `${opts.tf}-${kind}-${dates[p]}`, kind, startIndex: p, startDate: dates[p], endIndex: end, endDate: end == null ? null : dates[end], knownIndex: known, knownDate: dates[known],
      pivot: H[p], low: L[lo], lowDate: dates[lo], depthPct, bars: len, weeks, ...id,
      label: kind === "ipo" ? `Nền IPO · ${size}` : end == null ? `${name} · ${size}` : name,
      volRatio, hv: volRatio == null ? null : volRatio >= c.hvRatio ? true : provisional(end!) ? null : false, // phiên chưa đóng thì khối lượng mới có một phần: chưa gọi là thấp được
      provisional: provisional(end ?? known), suspect: !trusted && (gaps.some((g) => g > p && g <= (end ?? t)) || (upstream.gapInside ?? []).some((g) => g >= p && g <= (end ?? t))),
      legs, vcp: legs.length >= c.vcpMinLegs && tail === legs.length, vcpTail: tail, // co hẹp dần = MỌI nhịp đều co, như MTF v3; chỉ vài nhịp cuối co thì không gọi là VCP
      wBottom: wBottomOf(x, legs, c.wBottom), rt: rtOf(x, p, end ?? t, c.rtBars),
      targets: c.targetPcts.map((pct) => {
        const price = H[p] * (1 + pct / 100);
        let hit: number | null = null;
        if (end != null) for (let j = end; j < n; j++) if (H[j] >= price) { hit = j; break; }
        return { pct, price, hitIndex: hit, hitDate: hit == null ? null : dates[hit] };
      }),
    };
  };

  // Nền thường (chỉ trong GĐ2/3): pivot = đỉnh cao nhất kể từ lần vượt gần nhất. Nền còn non mà giá chạm cao hơn -> dời pivot; nền đã đủ `minWeeks`
  // thì pivot đứng yên tới khi ĐÓNG CỬA vượt. Nền NÔNG (chú giải ảnh mẫu: shallow = "short") = không nến nào có đáy dưới TB trung hạn; nó không làm tăng số
  // thứ tự, và ngắn hơn `nameMinWeeks` thì chỉ gọi là "Pivot". Theo độ sâu % thì không ngưỡng nào tách đúng năm nền của ảnh; theo TB50 thì tách đúng cả năm. Về GĐ1/4 thì đếm lại từ đầu.
  const done: BmBase[] = [], minBars = c.minWeeks * c.weekBars;
  const shallow = (a: number, b: number) => { for (let i = a; i <= b; i++) if (!(L[i] >= mid[i])) return false; return true; }; // chưa có TB trung hạn (NaN) -> không gọi là nông
  const namedAt = (short: boolean, len: number) => !short || Math.floor(len / c.weekBars) >= c.nameMinWeeks;
  let p = -1, count = 0, current: BmBase | null = null;
  for (let i = 1; i < n; i++) {
    if (!inPosition(S[i])) { p = -1; if (S[i] !== "NA") count = 0; continue; }
    if (p < 0) { p = i; continue; }
    const len = i - p;
    if (C[i] > H[p]) {
      if (len >= minBars && depthTo(p, i - 1) <= c.maxDepthPct) {
        const short = shallow(p, i - 1);
        if (!short) count++;
        done.push(make("base", p, i, p + minBars, { number: short ? count + 1 : count, short, named: namedAt(short, len) }));
      }
      p = i;
    } else if (H[i] > H[p] && len < minBars) p = i;
  }
  if (p >= 0 && t - p >= minBars && depthTo(p, t) <= c.maxDepthPct) { const short = shallow(p, t); current = make("base", p, null, p + minBars, { number: count + 1, short, named: namedAt(short, t - p) }); }

  // --- nền IPO: từ ngày niêm yết tới lần phá vỡ nền đầu tiên, không phụ thuộc giai đoạn ---
  let ipo: BmBase | null = null;
  if (hasIpoHistory(dates[0], opts.listingDate)) {
    const id = { number: null, short: false, named: true };
    const fits = (q: number, i: number, low: number) => { const len = i - q; return len >= c.ipo.minBars && i + 1 >= c.ipo.minBars + 2 * c.weekBars && (1 - low / H[q]) * 100 <= (len <= c.ipo.shortBars ? c.ipo.maxDepthShortPct : c.ipo.maxDepthPct) && (H[q] / C[0] - 1) * 100 >= c.ipo.minRunUpPct; };
    let q = 0, low = L[0], known = -1;
    const end = Math.min(n, c.ipo.maxAgeBars);
    for (let i = 1; i < end && q >= 0; i++) {
      if (C[i] > H[q]) {
        if (fits(q, i, low)) { ipo = make("ipo", q, i, known < 0 ? i : known, id); q = -1; continue; }
        q = i; low = L[i]; known = -1;
      } else if (H[i] > H[q] && i - q < c.ipo.minBars) { q = i; low = L[i]; known = -1; } else {
        low = Math.min(low, L[i]);
        if (known < 0 && fits(q, i, low)) known = i;
      }
    }
    if (!ipo && q >= 0 && n <= c.ipo.maxAgeBars && n && fits(q, t, low)) ipo = make("ipo", q, null, known < 0 ? t : known, id);
  }
  // trùng điểm đầu với một nền thường -> chỉ giữ nền thường
  if (ipo && [...done, current].some((b) => b?.startIndex === ipo!.startIndex)) ipo = null;
  if (ipo?.endIndex != null) { done.push(ipo); done.sort((a, b) => a.endIndex! - b.endIndex! || a.startIndex - b.startIndex); ipo = null; }
  for (const b of done) {
    events.push({ type: "breakout", index: b.endIndex!, date: b.endDate!, baseId: b.id, hv: b.hv, provisional: provisional(b.endIndex!) });
    for (const g of b.targets) if (g.hitIndex != null) events.push({ type: "target", index: g.hitIndex, date: g.hitDate!, baseId: b.id, pct: g.pct, provisional: provisional(g.hitIndex) });
  }

  // --- LCP: ba đường trung bình ngắn hội tụ trong GĐ2, giá đứng trên cả ba; chỉ ghi nến ĐẦU của mỗi đợt; đợt mở lại trong vòng minGapBars nến kể từ lần GHI trước coi là cùng đợt (không ghi) ---
  const lcp: BaseMapDoc["lcp"] = [];
  if (c.lcp) {
    const [a, b, d] = c.lcp.periods, m1 = sma(C, a), m2 = ema(C, b), m3 = sma(C, d);
    let on = false;
    for (let i = Math.max(a, b, d) - 1; i < n; i++) {
      const hi = Math.max(m1[i], m2[i], m3[i]), spreadPct = ((hi - Math.min(m1[i], m2[i], m3[i])) / C[i]) * 100, ok = S[i] === "S2" && spreadPct <= c.lcp.maxSpreadPct && C[i] >= hi;
      if (ok && !on && !(lcp.length && i - lcp[lcp.length - 1].index < c.lcp.minGapBars)) {
        lcp.push({ index: i, date: dates[i], spreadPct, provisional: provisional(i) });
        events.push({ type: "lcp", ...lcp[lcp.length - 1] });
      }
      on = ok;
    }
  }

  // --- cắt lỗ: đáy nến − k × ATR, chỉ nâng; đóng cửa dưới mức HÔM TRƯỚC thì tính một lần chạm và đặt lại.
  // Nến CHƯA đóng không nâng cũng không đặt lại mức: đáy trong phiên còn có thể xuống, nếu nâng thì mức tăng đầu phiên rồi tụt, trái "chỉ nâng" ---
  const stops = new Array<number | null>(n).fill(null);
  let s: number | null = null, hits = 0;
  for (let i = 0; i < n; i++) {
    const cand = L[i] - c.stopAtrK * atr[i];
    if (!inPosition(S[i]) || !Number.isFinite(cand)) { s = null; continue; }
    if (s != null && C[i] < s) { hits++; events.push({ type: "stop", index: i, date: dates[i], level: s, provisional: provisional(i) }); if (!provisional(i)) s = cand; } else if (s == null) s = cand; else if (!provisional(i)) s = Math.max(s, cand);
    stops[i] = s;
  }

  // --- 52 tuần, chỉ số tại nến cuối ---
  const from52 = Math.max(0, n - c.hl52Bars), hiI = n ? argExt(H, from52, t, 1) : 0, loI = n ? argExt(L, from52, t, -1) : 0, pctFrom = (v: number) => (v / C[t] - 1) * 100;
  const atrPct = n && Number.isFinite(atr[t]) ? (atr[t] / C[t]) * 100 : null, midPct = n && Number.isFinite(mid[t]) ? (C[t] / mid[t] - 1) * 100 : null;
  const keyLevels = keyLevelsOf(x, c.pivotSide), lows = [...new Set(keyLevels.filter((k) => k.kind === "L").map((k) => k.index))];
  const segments = segmentsOf(S, dates), now: Stage4 = n ? S[t] : "NA", stopNow = n ? stops[t] : null;
  return {
    version: BASE_MAP_VERSION, tf: opts.tf, asOf: n ? dates[t] : null, lastClosed, config: c, dates, warnings,
    stage: { source: opts.stages ? "external" : "ma", series: S, now, since: now === "NA" ? null : segments[segments.length - 1].from, segments },
    lines: { fast: orNull(fast), mid: orNull(mid), stage: orNull(stageMa), long: orNull(long), stageRising: stageMa.map((v, i) => (Number.isFinite(v) && Number.isFinite(stageMa[i - c.slopeLen]) ? v > stageMa[i - c.slopeLen] : null)) },
    bases: done, current: current ?? ipo, currentIpo: current ? ipo : null, lcp,
    stop: { series: stops, now: stopNow, pct: stopNow == null ? null : pctFrom(stopNow), hits },
    hl52: n ? { hi: H[hiI], hiDate: dates[hiI], hiPct: pctFrom(H[hiI]), lo: L[loI], loDate: dates[loI], loPct: pctFrom(L[loI]), full: n >= c.hl52Bars } : null,
    keyLevels,
    necks: necksOf(x, lows, c).map((k) => ({ lo1Date: dates[k.lo1], midDate: dates[k.mid], lo2Date: dates[k.lo2], price: H[k.mid], endIndex: k.end, endDate: dates[k.end], provisional: provisional(k.end) })),
    metrics: { close: n ? C[t] : null, atrPct, midPct, atrMultiple: atrPct && midPct != null ? midPct / atrPct : null },
    events: sortEvents(events),
  };
}
