// Trung tâm Dòng tiền (T-053/T-054, docs/dong-tien/01_DAC_TA.md) — hàm thuần, không gọi mạng.
// Nhãn chung: Mô tả, chưa kiểm định. Không cộng điểm: chỉ gom bằng chứng theo NHÓM NGUỒN để không đếm trùng.
// T-055 (GPT rà soát ngược, Claude kiểm): độ phủ so với KL phiên thật; nhãn nguồn không suy diễn; số 0 hợp lệ giữ nguyên
// trừ Stealth (kho trả 0 cho thiếu cửa sổ); cấu trúc là VỊ TRÍ, không phải hướng dòng tiền; chặn NaN / số âm.
import type { FlowMinute } from "../../../../lib/quant-core";
import { anchoredVwap, atrSeries, buildVolumeProfile } from "../../../../lib/quant-core";

export interface FBar { date: string; open: number; high: number; low: number; close: number; volume: number }
export type Dir = 1 | -1 | 0;

const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const nonNeg = (x: unknown) => (fin(x) && x >= 0 ? x : null);
const validBar = (b: FBar) => fin(b.high) && fin(b.low) && fin(b.close) && b.high >= b.low && b.close > 0;

/** ATR14 theo đúng quy ước chart (quant-core atrSeries, RMA Wilder). null nếu < 15 nến hợp lệ hoặc ATR ≤ 0. */
export function atr14(bars: FBar[], n = 14): number | null {
  const b = bars.filter(validBar);
  if (b.length < n + 1) return null;
  const s = atrSeries(b, n); const a = s[s.length - 1] ?? 0;
  return a > 0 ? a : null;
}

// ---------------- Độ phủ dòng lệnh (FC-3) ----------------
export type TapeBasis = "TICK" | "LOW" | "NONE";
export interface TapeCoverage {
  session: string | null;
  /** KL đã ghi được tick (kể cả đấu giá) / KL phiên thật từ nến — null khi không có KL phiên để so. */
  observedPct: number | null;
  /** Tỷ số chưa cắt (KL tick / KL nến) — > 1,05 nghĩa là tick vượt KL nến (trùng / thoả thuận): cần kiểm dữ liệu. */
  observedRaw: number | null;
  /** Trong phần khớp liên tục đã ghi: KL xác định được chiều / KL khớp liên tục đã ghi. */
  signedPct: number | null;
  /** KL đấu giá (ATO/ATC theo quy ước giờ của Gateway) / KL đã ghi. */
  auctionPct: number | null;
  delta: number | null; buy: number; sell: number; unknown: number; auction: number; large: number;
  /** TICK: đủ phủ (≥ 50% KL phiên VÀ ≥ 50% có chiều) · LOW: có tick nhưng chưa đủ -> không kết luận chiều · NONE: không có tick. */
  basis: TapeBasis;
}
export const TICK_MIN_COVERAGE = 0.5;

/**
 * Độ phủ + delta tick của MỘT phiên (mặc định phiên mới nhất có tick).
 * @param sessionVolume KL khớp cả phiên từ nến (mẫu số độc lập) — thiếu thì observedPct = null và basis không thể là TICK.
 */
export function tapeCoverage(minutes: FlowMinute[], { session, sessionVolume }: { session?: string; sessionVolume?: number | null } = {}): TapeCoverage {
  const day = session ?? minutes.reduce<string | null>((m, x) => (m === null || x.date.slice(0, 10) > m ? x.date.slice(0, 10) : m), null);
  const rows = day ? minutes.filter((x) => x.date.slice(0, 10) === day) : [];
  let buy = 0, sell = 0, unknown = 0, auction = 0, large = 0;
  for (const r of rows) {
    const v = [nonNeg(r.buy), nonNeg(r.sell), nonNeg(r.unknown), nonNeg(r.auction), nonNeg(r.large)];
    if (v.some((x) => x === null)) continue; // phút hỏng (âm / NaN) -> bỏ, không ép thành 0
    buy += v[0]!; sell += v[1]!; unknown += v[2]!; auction += v[3]!; large += v[4]!;
  }
  const cont = buy + sell + unknown, recorded = cont + auction;
  const sv = nonNeg(sessionVolume);
  const observedRaw = sv && sv > 0 ? recorded / sv : null;
  const observedPct = observedRaw === null ? null : Math.min(1, observedRaw);
  const signedPct = cont > 0 ? (buy + sell) / cont : null;
  const enough = observedPct !== null && observedPct >= TICK_MIN_COVERAGE && signedPct !== null && signedPct >= TICK_MIN_COVERAGE;
  return {
    session: day, observedPct, observedRaw, signedPct, auctionPct: recorded > 0 ? auction / recorded : null,
    delta: buy + sell > 0 ? buy - sell : null, buy, sell, unknown, auction, large,
    basis: recorded === 0 ? "NONE" : enough ? "TICK" : "LOW",
  };
}

/** KL khớp của một phiên từ nến chart (cộng mọi nến có ngày đó — dùng được cho khung ngày và khung phút). */
export function sessionVolumeFrom(bars: FBar[], session: string | null): number | null {
  if (!session) return null;
  let s = 0, n = 0;
  for (const b of bars) if (b.date.slice(0, 10) === session && fin(b.volume) && b.volume >= 0) { s += b.volume; n++; }
  return n ? s : null;
}

// ---------------- Cấu trúc (FC-2) ----------------
export interface ZoneLite { top: number; bottom: number; dir: "bullish" | "bearish"; status?: string; date?: string }
export type ZoneView = ZoneLite & { distAtr: number | null; overlapVa: number | null; inside: boolean };
export interface StructureView {
  bars: number; atr: number | null; close: number;
  poc: number | null; vah: number | null; val: number | null; hvn: number[]; lvn: number[];
  position: "above" | "inside" | "below" | null;
  pocDistAtr: number | null;
  avwap: { anchor: string; value: number; distAtr: number | null } | null;
  /** OB còn hiệu lực đang chứa giá (giá nằm trong vùng). */
  obAt: ZoneView | null;
  obAbove: ZoneView | null;
  obBelow: ZoneView | null;
  fvgAbove: ZoneView | null;
  fvgBelow: ZoneView | null;
}

/** Tỷ lệ chiều dài vùng [lo, hi] nằm trong vùng giá trị [val, vah] (0–1). */
export function overlapRatio(lo: number, hi: number, val: number, vah: number): number | null {
  if (![lo, hi, val, vah].every(fin)) return null;
  const len = hi - lo;
  if (!(len > 0) || vah < val) return null;
  return Math.max(0, Math.min(hi, vah) - Math.max(lo, val)) / len;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Profile (cùng phương pháp "triangular" với chart D/W/M) + AVWAP neo đáy thấp nhất cửa sổ + vùng OB / FVG gần giá.
 * Khoảng cách theo ATR14 = (giá − biên) / ATR: âm = vùng nằm trên giá.
 */
export function structureView(bars: FBar[], obs: ZoneLite[], { window = 60, isIndex = false, fvgs = [] as ZoneLite[] } = {}): StructureView | null {
  const all = bars.filter(validBar);
  if (all.length < 20) return null;
  const w = all.slice(-window);
  const last = all[all.length - 1];
  const atr = atr14(all);
  const vp = buildVolumeProfile(w, { isIndex, method: "triangular" });
  const d = (x: number) => (atr ? r2((last.close - x) / atr) : null);
  let lowIdx = 0;
  for (let i = 1; i < w.length; i++) if (w[i].low < w[lowIdx].low) lowIdx = i;
  const vw = anchoredVwap(w, lowIdx);
  const lastVw = vw[vw.length - 1];
  const poc = vp?.poc ?? null, vah = vp?.vah ?? null, val = vp?.val ?? null;
  const ext = (o: ZoneLite | null | undefined, edge: "bottom" | "top"): ZoneView | null => (o ? {
    ...o, distAtr: d(o[edge]), inside: last.close >= o.bottom && last.close <= o.top,
    overlapVa: val !== null && vah !== null ? overlapRatio(o.bottom, o.top, val, vah) : null,
  } : null);
  const zones = (list: ZoneLite[]) => {
    const ok = list.filter((o) => fin(o.top) && fin(o.bottom) && o.top >= o.bottom && (!o.status || o.status === "ACTIVE" || o.status === "OPEN" || o.status === "PARTIAL"));
    return {
      at: ok.filter((o) => last.close >= o.bottom && last.close <= o.top).sort((a, b) => (a.top - a.bottom) - (b.top - b.bottom))[0],
      above: ok.filter((o) => o.bottom > last.close).sort((a, b) => a.bottom - b.bottom)[0],
      below: ok.filter((o) => o.top < last.close).sort((a, b) => b.top - a.top)[0],
    };
  };
  const ob = zones(obs), fv = zones(fvgs);
  return {
    bars: w.length, atr, close: last.close, poc, vah, val, hvn: vp?.hvn ?? [], lvn: vp?.lvn ?? [],
    position: vah === null || val === null ? null : last.close > vah ? "above" : last.close < val ? "below" : "inside",
    pocDistAtr: poc === null ? null : d(poc),
    avwap: lastVw && fin(lastVw.vwap) ? { anchor: w[lowIdx].date, value: lastVw.vwap, distAtr: d(lastVw.vwap) } : null,
    obAt: ext(ob.at, "top"), obAbove: ext(ob.above, "bottom"), obBelow: ext(ob.below, "top"),
    fvgAbove: ext(fv.above, "bottom"), fvgBelow: ext(fv.below, "top"),
  };
}

// ---------------- Dòng lớn (FC-4) ----------------
/** Trường mà kho research ghi 0 THAY CHO thiếu cửa sổ (features.js: `clip(st.s20?.z ?? 0)`) — 0 không phân biệt được thiếu với trung tính. */
export const ZERO_AMBIGUOUS = new Set(["stealth5", "stealth20"]);
/** Giá trị đặc trưng research. Stealth = 0 -> null (mơ hồ); các trường khác giữ 0 hợp lệ. */
export function researchValue(features: { name: string; value: number | null }[] | undefined, name: string): number | null {
  const v = features?.find((f) => f.name === name)?.value;
  if (!fin(v)) return null;
  return v === 0 && ZERO_AMBIGUOUS.has(name) ? null : v;
}
/** Ngưỡng phát tín hiệu Stealth của sổ research (backend/src/market/research/feedback.js STEALTH_Z). */
export const STEALTH_Z = 1.5;

// ---------------- Tổng hợp theo nhóm nguồn (FC-5) ----------------
export type SourceState = "ok" | "loading" | "error" | "idle" | "missing";
export interface SourceRow { id: "priceVolume" | "tape" | "largeNow" | "large" | "foreign"; label: string; dir: Dir | null; state: SourceState; detail: string; members: string[] }
export interface SummaryInput {
  priceVolume?: { obv: "up" | "down" | "flat" | null; cmf20: number | null; upDown20: number | null; rvol: number | null; avgVolume20?: number | null } | null;
  tape?: TapeCoverage | null;
  tapeState?: SourceState;
  large?: { stealth20: number | null; stealth5: number | null; netIntent: number | null } | null;
  largeState?: SourceState;
  /** T-058 (chỉ khi FEATURE_TA_FLOW_STATE): zLarge phiên mới nhất — undefined = không thêm dòng (y như #629). */
  largeNow?: number | null;
  foreign?: { net5Val: number | null; streakDir: "buy" | "sell" | "none" | null; streak: number } | null;
}
const sgn = (x: number | null | undefined, eps = 0): Dir | null => (!fin(x) ? null : x > eps ? 1 : x < -eps ? -1 : 0);
const fmtN = (x: number | null | undefined, d = 2) => (!fin(x) ? "—" : x.toLocaleString("vi-VN", { maximumFractionDigits: d }));

/**
 * Nhóm "giá–KL ngày" (OBV, CMF20, tỷ lệ KL tăng/giảm cùng sinh từ giá × KL) -> MỘT dòng.
 * Mỗi chỉ báo: +1 / −1 / 0 (trung tính) / null (thiếu). Đa số tuyệt đối trên chỉ báo có hướng; có cả +1 và −1 mà không áp đảo -> 0 (lẫn lộn).
 * OBV "flat" khi KL TB = 0 (không có giao dịch) là THIẾU, không phải trung tính.
 */
export function priceVolumeDir(pv: NonNullable<SummaryInput["priceVolume"]>): Dir | null {
  const obv = pv.obv === "up" ? 1 : pv.obv === "down" ? -1 : pv.obv === "flat" && (pv.avgVolume20 ?? 1) > 0 ? 0 : null;
  const cmf = sgn(pv.cmf20, 0.05);
  const ud = !fin(pv.upDown20) ? null : pv.upDown20 >= 1.1 ? 1 : pv.upDown20 <= 0.9 ? -1 : 0;
  const votes = [obv, cmf, ud].filter((v): v is Dir => v !== null);
  if (!votes.length) return null;
  const up = votes.filter((v) => v === 1).length, down = votes.filter((v) => v === -1).length;
  return up > down && up * 2 > votes.length ? 1 : down > up && down * 2 > votes.length ? -1 : 0;
}

const STATE_VI: Record<SourceState, string> = { ok: "", loading: "đang tải", error: "lỗi tải", idle: "chưa yêu cầu", missing: "thiếu dữ liệu" };

export function sourceRows(x: SummaryInput): SourceRow[] {
  const rows: SourceRow[] = [];
  if (x.priceVolume) rows.push({ id: "priceVolume", label: "Giá–KL ngày (một nhóm phụ thuộc)", dir: priceVolumeDir(x.priceVolume), state: "ok", members: ["OBV", "CMF20", "KL tăng/giảm 20"],
    detail: `OBV ${x.priceVolume.obv ?? "—"} · CMF20 ${fmtN(x.priceVolume.cmf20)} · tăng/giảm ${fmtN(x.priceVolume.upDown20)}` });
  const ts = x.tapeState ?? (x.tape ? "ok" : "idle");
  if (ts !== "ok" || !x.tape) rows.push({ id: "tape", label: "Dòng lệnh quan sát (tick)", dir: null, state: ts === "ok" ? "missing" : ts, members: ["delta tick"], detail: STATE_VI[ts === "ok" ? "missing" : ts] });
  else rows.push({ id: "tape", label: "Dòng lệnh quan sát (tick)", dir: x.tape.basis === "TICK" ? sgn(x.tape.delta) : null, state: x.tape.basis === "NONE" ? "missing" : "ok", members: ["delta tick"],
    detail: x.tape.basis === "TICK" ? `phiên ${x.tape.session}: delta ${fmtN(x.tape.delta, 0)} cp · ghi được ${pct(x.tape.observedPct)} KL phiên, ${pct(x.tape.signedPct)} có chiều`
      : x.tape.basis === "LOW" ? `phiên ${x.tape.session}: ghi được ${pct(x.tape.observedPct)} KL phiên, ${pct(x.tape.signedPct)} có chiều — chưa đủ để kết luận chiều` : "không có tick" });
  if (x.largeNow !== undefined) {
    const L = x.largeNow;
    rows.push({ id: "largeNow", label: "Lệnh lớn hôm nay (zLarge)", dir: fin(L) ? (L >= 1 ? 1 : L <= -1 ? -1 : 0) : null, state: fin(L) ? "ok" : "missing", members: ["zLarge"],
      detail: fin(L) ? `delta lệnh lớn / KL TB20, z ${fmtN(L)} (ngưỡng ±1)${Math.abs(L) >= 3.99 ? " · mức cực đoan" : ""}` : "thiếu dữ liệu" });
  }
  const ls = x.largeState ?? (x.large ? "ok" : "missing");
  if (ls !== "ok" || !x.large) rows.push({ id: "large", label: "Dòng lớn (research)", dir: null, state: ls === "ok" ? "missing" : ls, members: ["Stealth 20"], detail: STATE_VI[ls === "ok" ? "missing" : ls] });
  else {
    // Chỉ Stealth 20, đúng ngưỡng tín hiệu của sổ (|z| ≥ 1,5); không lấy Stealth 5 thay khi Stealth 20 mơ hồ; trái dấu hai cửa sổ -> ghi rõ.
    const s20 = x.large.stealth20, s5 = x.large.stealth5;
    const dir: Dir | null = s20 === null ? null : s20 >= STEALTH_Z ? 1 : s20 <= -STEALTH_Z ? -1 : 0;
    const split = fin(s20) && fin(s5) && Math.abs(s20) >= STEALTH_Z && Math.abs(s5) >= STEALTH_Z && Math.sign(s20) !== Math.sign(s5);
    rows.push({ id: "large", label: "Dòng lớn (research)", dir, state: s20 === null ? "missing" : "ok", members: ["Stealth 20"],
      detail: `Stealth 20 ${fmtN(s20)} (ngưỡng ±${STEALTH_Z}) · Stealth 5 ${fmtN(s5)} · ý đồ ròng ${fmtN(x.large.netIntent)}${split ? " · hai cửa sổ trái dấu" : ""}${s20 === null ? " · Stealth 20 = 0 / thiếu cửa sổ: không phân biệt được" : ""}` });
  }
  if (x.foreign) rows.push({ id: "foreign", label: "Khối ngoại", dir: sgn(x.foreign.net5Val), state: x.foreign.net5Val === null ? "missing" : "ok", members: ["ròng 5 phiên"],
    detail: x.foreign.net5Val === null ? "thiếu dữ liệu (toàn 0 — không phân biệt được với cân bằng)" : `5 phiên ${(x.foreign.net5Val / 1e9).toFixed(1)} tỷ${x.foreign.streakDir && x.foreign.streakDir !== "none" ? ` · ${x.foreign.streak} phiên ${x.foreign.streakDir === "buy" ? "mua" : "bán"} ròng` : ""}` });
  return rows;
}
const pct = (x: number | null | undefined) => (fin(x) ? `${Math.round(x * 100)}%` : "—");

/** Câu tóm tắt theo quy tắc (không AI) + cờ trái chiều khi có nhóm +1 và nhóm −1 (chỉ các nhóm có HƯỚNG dòng tiền). */
export function summarize(rows: SourceRow[], rvol: number | null): { text: string; conflict: boolean; up: string[]; down: string[] } {
  const up = rows.filter((r) => r.dir === 1).map((r) => r.label), down = rows.filter((r) => r.dir === -1).map((r) => r.label);
  const neutral = rows.filter((r) => r.dir === 0).map((r) => r.label);
  const pending = rows.filter((r) => r.dir === null).map((r) => `${r.label}${r.state !== "ok" && STATE_VI[r.state] ? ` (${STATE_VI[r.state]})` : ""}`);
  const parts: string[] = [];
  if (fin(rvol)) parts.push(rvol >= 1.5 ? `KL bất thường (RVOL ${fmtN(rvol)})` : rvol <= 0.6 ? `KL thấp (RVOL ${fmtN(rvol)})` : `KL bình thường (RVOL ${fmtN(rvol)})`);
  if (up.length) parts.push(`nghiêng mua: ${up.join(", ")}`);
  if (down.length) parts.push(`nghiêng bán: ${down.join(", ")}`);
  if (neutral.length) parts.push(`trung tính / lẫn lộn: ${neutral.join(", ")}`);
  if (pending.length) parts.push(`chưa kết luận: ${pending.join(", ")}`);
  return { text: parts.length ? `${parts.join("; ")}.` : "Chưa có nguồn dòng tiền nào.", conflict: up.length > 0 && down.length > 0, up, down };
}

/** Ngoại ròng 5 phiên; chuỗi 20 phiên toàn 0 (backend thay thiếu bằng 0) -> null. */
export function foreignNet5(f: { net5Val: number; netSeries20: { netVal: number }[] } | null | undefined): number | null {
  if (!f || !fin(f.net5Val)) return null;
  const s = f.netSeries20 ?? [];
  if (s.length < 5 || s.every((x) => x.netVal === 0)) return null;
  return f.net5Val;
}

// ---------------- Thanh khoản thoát vị thế (FC-5) ----------------
export interface LiquidityView { avgValue20: number | null; p10Value20: number | null; amihud: number | null; sessions: number; pairs: number }
/**
 * Từ ≤ 30 phiên đã chốt của API khối lượng (detail=summary). Quy ước riêng của Trung tâm Dòng tiền (khác Elite: Elite nội suy phân vị,
 * giá điều chỉnh, 60 phiên, tỷ số tổng) -> không so trực tiếp với hồ sơ Elite.
 *   GTGD TB20 / P10: 20 phiên cuối, GIỮ phiên GTGD = 0 (thanh khoản thật bằng 0), bỏ phiên thiếu / âm.
 *   Amihud = TB |r_t| / GTGD_t (tỷ đồng), trên các cặp phiên liền nhau có giá > 0 và GTGD > 0.
 */
export function liquidityView(bars30: { close: number; value: number | null }[]): LiquidityView {
  const w = bars30.slice(-20);
  const vals = w.map((b) => nonNeg(b.value)).filter((v): v is number => v !== null);
  const ill: number[] = [];
  const pw = bars30.slice(-21);
  for (let i = 1; i < pw.length; i++) {
    const v = nonNeg(pw[i].value), c = pw[i].close, pc = pw[i - 1].close;
    if (v && v > 0 && fin(c) && fin(pc) && c > 0 && pc > 0) ill.push(Math.abs(c / pc - 1) / (v / 1e9));
  }
  if (vals.length < 10) return { avgValue20: null, p10Value20: null, amihud: null, sessions: vals.length, pairs: ill.length };
  const sorted = [...vals].sort((a, b) => a - b);
  return {
    avgValue20: vals.reduce((s, v) => s + v, 0) / vals.length, p10Value20: sorted[Math.floor((sorted.length - 1) * 0.1)],
    amihud: ill.length >= 10 ? ill.reduce((s, v) => s + v, 0) / ill.length : null, sessions: vals.length, pairs: ill.length,
  };
}
