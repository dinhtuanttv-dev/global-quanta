// Wyckoff Pro · WP1 + WP2 (docs/wyckoff-pro/03 §1–2): range theo cấu trúc SC/BC → AR → ST + máy trạng thái A → E hai chiều.
//   • CHẠY MỘT LƯỢT, NHÂN QUẢ: quyết định ở nến i chỉ dùng nến ≤ i. Sự kiện đã xác nhận KHÔNG bao giờ bị xoá hay đổi ngày (W7).
//   • Pivot: zigzag đảo chiều k × ATR14 (pivot được xác nhận ở nến đảo chiều đủ k × ATR).
//   • Điểm dừng xu hướng P: pivot là cực trị của cửa sổ `lookback` nến và nhịp trước dài ≥ minLegAtr × ATR.
//     Cấu trúc chỉ được lập khi AR (pivot ngược chiều đầu tiên sau P) được xác nhận và sâu ≥ arMinShare × nhịp trước.
//     Tích luỹ/tái phân phối (sau nhịp giảm): range = [đáy SC, đỉnh AR]. Phân phối/tái tích luỹ (sau nhịp tăng): [đáy AR, đỉnh BC].
//   • Phía (mua/bán) và kiểu chỉ được khẳng định từ Phase C (Spring / UTAD) hoặc Phase D (SOS / SOW) — Phase A/B để "chưa rõ".
//   • Chỉ một cấu trúc ĐANG HOẠT ĐỘNG tại một thời điểm, và luôn là cấu trúc gần nhất (sửa L1). Không có hạn theo độ dài range (sửa L4).
//   • Sự kiện thất bại (sửa L3): Spring-fail / UT-fail (phá vỡ ngược sau C), SOS-fail / SOW-fail (quay lại range trong failBars nến).
import { atrSeries, type Bar } from "../math";

export const WY_PRO_VERSION = "wy-pro-1.0";

export type ProPhase = "A" | "B" | "C" | "D" | "E";
export type ProSide = "long" | "short" | null;
export type ProKind = "accumulation" | "re-accumulation" | "distribution" | "re-distribution" | "undetermined";
export type ProEventType =
  | "SC" | "BC" | "AR" | "ST" | "ST-B" | "UA" | "UT" | "Spring" | "UTAD"
  | "SOS" | "SOW" | "LPS" | "LPSY" | "Test" | "Spring-fail" | "UT-fail" | "SOS-fail" | "SOW-fail"
  | "JAC" | "ICE-break";

export interface ProEvent {
  type: ProEventType;
  index: number;
  date: string;
  price: number;
  /** Nến mà tại đó sự kiện được xác nhận (≥ index). Trước nến này engine không được biết sự kiện. */
  confirmedIndex: number;
  confirmedDate: string;
}
export interface ProPhaseMark { phase: ProPhase; fromIndex: number; from: string }
export interface ProStructure {
  id: string;
  /** Xu hướng trước bị dừng: "down" = sau nhịp giảm (climax ở đáy), "up" = sau nhịp tăng (climax ở đỉnh). */
  stopped: "down" | "up";
  /** Điểm dừng có KL climax (≥ climaxVol × trung vị 50 nến). */
  climax: boolean;
  kind: ProKind;
  side: ProSide;
  /** #1 có Spring/UTAD, #2 không; null khi chưa tới Phase D. */
  schematic: 1 | 2 | null;
  startIndex: number;
  start: string;
  /** Nến được lập cấu trúc (AR xác nhận) — trước nến này cấu trúc chưa tồn tại với engine. */
  createdIndex: number;
  endIndex: number | null;
  end: string | null;
  /** Nến mà engine PHÁT HIỆN kết thúc (≥ endIndex; endIndex có thể ghi lùi về nến đỉnh). Dùng cho tính nhân quả (T-008 #1). */
  closedIndex: number | null;
  status: "active" | "done" | "failed";
  support: number;
  resistance: number;
  phase: ProPhase;
  phases: ProPhaseMark[];
  events: ProEvent[];
}
export interface ProParams {
  /** Zigzag: đảo chiều k × ATR14. */
  zigK: number;
  /** Cửa sổ (nến) đo nhịp xu hướng trước điểm dừng; điểm dừng phải là cực trị của cửa sổ. */
  lookback: number;
  /** Nhịp xu hướng trước ≥ … × ATR. */
  minLegAtr: number;
  /** AR phải hồi ≥ … × độ dài nhịp trước. */
  arMinShare: number;
  /** KL climax ≥ … × trung vị KL 50 nến. */
  climaxVol: number;
  /** Đóng cửa vượt biên ≥ … × ATR = phá vỡ. */
  breakAtr: number;
  /** Số nến đóng cửa liên tiếp ngoài biên để xác nhận phá vỡ (1 = nến đóng cửa đầu tiên, như quy ước nhãn chuẩn). */
  confirmBars: number;
  /** Spring / UTAD phải đóng cửa lại trong range trong … nến kể từ nến cực trị. */
  reclaimBars: number;
  /** Phase B tối thiểu (nến) trước khi nhận Spring / UTAD (Phase C). */
  minBBars: number;
  /** SOS / SOW quay lại range trong … nến = thất bại. */
  failBars: number;
  /** Phase E: đóng cửa vượt biên + eShare × chiều cao range (giá rời range). */
  eShare: number;
  /** Phase A → B khi giá hồi ≥ … × chiều cao range từ AR về phía điểm dừng (0 = chỉ theo pivot ST). */
  bRetrace: number;
  /** 1 = mở Phase A ngay khi điểm dừng có KL climax được xác nhận (AR tạm theo cực trị chạy); 0 = đợi pivot AR. */
  earlyA: number;
  /** Phase E đã đạt 1× chiều cao: đóng cửa lùi khỏi cực trị ≥ … × ATR → kết thúc (0 = đợi pivot zigzag). */
  eExitAtr: number;
  // ── Nâng cấp U1–U6 (04/12/2026, thử thêm/bớt CHỈ TRONG MẪU, tệp 15). 0 = tắt (hành vi wy-pro-1.0). ──
  /** U1: zigzag phụ k × ATR (nhỏ hơn zigK) để nhận AR / ST / LPS sớm hơn; climax vẫn theo zigzag chính. */
  u1MinorK?: number;
  /** U2: sau Phase C, đóng cửa vượt sup + u2DShare × h (mua) / dưới res − … (bán) → Phase D ngay trong range. */
  u2DShare?: number;
  /** U3: ST-B / UA nới biên tới cực trị của nhịp vượt biên (1 = bật). */
  u3Expand?: number;
  /** U5: Spring / UTAD chỉ nhận khi KL nến cực trị ≤ u5SpringVol × trung vị; thêm sự kiện Test sau Spring/UTAD (KL < trung vị). */
  u5SpringVol?: number;
  /** U6 (chỉ khung Ngày): climax tính cả chuỗi nến biên độ ≥ 6,5% (trần/sàn HOSE) và KL cộng 3 nến (1 = bật). */
  u6Vn?: number;
  // ── G3 (05/12/2026, tệp 26, CHỈ chỉnh trên giai đoạn 1–2). 0 / không đặt = hành vi wy-pro-1.0. ──
  /** G3a: SOS/SOW quay lại range ở Phase E khi chưa đi đủ 1× chiều cao → lùi về Phase C/B, KHÔNG đóng cấu trúc thất bại. */
  g3NoFrag?: number;
  /** G3b: Phase D trong range bằng JAC / phá ICE. 1 = chỉ sau Phase C (cùng phía C), 2 = cả Phase B (JAC chốt phía, sơ đồ #2). */
  g3Jac?: number;
  /** G3b: zigzag phụ k × ATR cho đỉnh/đáy Creek/ICE (mặc định 1,5 như G2). */
  g3MinorK?: number;
  /** G3b: KL nến JAC ≥ … × trung vị 50 nến (mặc định 1,2 như G2). */
  g3JacVol?: number;
  /** G3d (cần ctx.weekSide): chốt phía NGƯỢC khung Tuần → 1 = phá vỡ chặt hơn (confirmBars + 1, breakAtr + 0,5); 2 = thêm: không nhận Spring/UTAD ngược. */
  g3Week?: number;
}
/** Bối cảnh ngoài khung (G3d): phía của cấu trúc Tuần đang hoạt động tại nến i (chỉ từ nến Tuần đã đóng), null = chưa rõ / không có. */
export interface ProContext { weekSide?: (i: number) => ProSide }
/** Tham số chốt 04/12/2026 (WP2.1: eExitAtr Ngày 1,5 / Tuần 2) theo lưới CHỈ TRÊN PHẦN TRONG MẪU của bộ nhãn wp0-gold-ai-1 (scripts/wyckoff-pro-eval.ts --grid). Khoá trước WY-r1. */
export const PRO_PARAMS: Record<"D" | "W", ProParams> = {
  D: { zigK: 3.5, lookback: 40, minLegAtr: 4, arMinShare: 0.25, climaxVol: 1.8, breakAtr: 0, confirmBars: 1, reclaimBars: 3, minBBars: 15, failBars: 10, eShare: 0.25, bRetrace: 0.5, earlyA: 1, eExitAtr: 1.5 },
  W: { zigK: 3.5, lookback: 26, minLegAtr: 4, arMinShare: 0.25, climaxVol: 1.6, breakAtr: 0, confirmBars: 1, reclaimBars: 2, minBBars: 6, failBars: 4, eShare: 0.25, bRetrace: 0.5, earlyA: 0, eExitAtr: 2 },
};
/**
 * wy-pro-1.1 (G3, tệp 26 §3, 05/12/2026): luật giữ / bỏ một lượt trên giai đoạn 1–2 chỉ giữ G3d mức 2 cho khung Ngày
 * (cần ctx.weekSide từ weekSideFn trong dw.ts). Khung Tuần = 1.0. CHƯA là mặc định: chờ WY-r2 trên giai đoạn 3 (tệp 25 §4).
 */
export const WY_PRO_V11_VERSION = "wy-pro-1.1";
export const PRO_PARAMS_V11: Record<"D" | "W", ProParams> = { D: { ...PRO_PARAMS.D, g3Week: 2 }, W: { ...PRO_PARAMS.W } };
export interface ProResult { version: string; tf: "D" | "W"; params: ProParams; structures: ProStructure[]; current: ProStructure | null }

interface Pivot { kind: "H" | "L"; index: number; price: number }

export const kindOf = (stopped: "down" | "up", side: ProSide): ProKind =>
  side === "long" ? (stopped === "down" ? "accumulation" : "re-accumulation")
    : side === "short" ? (stopped === "up" ? "distribution" : "re-distribution") : "undetermined";

export function wyckoffPro(bars: Bar[], tf: "D" | "W", params: Partial<ProParams> = {}, ctx: ProContext = {}): ProResult {
  const p: ProParams = { ...PRO_PARAMS[tf], ...params };
  const n = bars.length;
  const atr = atrSeries(bars, 14);
  const out: ProStructure[] = [];
  const at = (i: number) => atr[i] || bars[i].high - bars[i].low || 1;
  const medVol = (i: number) => {
    const w = bars.slice(Math.max(0, i - 50), i).map((b) => b.volume).sort((x, y) => x - y);
    return w.length ? w[w.length >> 1] : 0;
  };

  // ── Zigzag nhân quả (chính: zigK; phụ U1: u1MinorK) ──
  const makeZig = (kMul: number) => {
    let dir = 0, hiI = 0, loI = 0;
    return (i: number): Pivot | null => {
      const b = bars[i];
      if (b.high >= bars[hiI].high && dir >= 0) hiI = i;
      if (b.low <= bars[loI].low && dir <= 0) loI = i;
      const k = kMul * at(i);
      if (dir >= 0 && hiI < i && bars[hiI].high - b.low >= k && (dir === 1 || hiI > loI)) {
        const pv: Pivot = { kind: "H", index: hiI, price: bars[hiI].high };
        dir = -1; loI = hiI + 1;
        for (let j = hiI + 1; j <= i; j++) if (bars[j].low <= bars[loI].low) loI = j;
        return pv;
      }
      if (dir <= 0 && loI < i && b.high - bars[loI].low >= k && (dir === -1 || loI > hiI)) {
        const pv: Pivot = { kind: "L", index: loI, price: bars[loI].low };
        dir = 1; hiI = loI + 1;
        for (let j = loI + 1; j <= i; j++) if (bars[j].high >= bars[hiI].high) hiI = j;
        return pv;
      }
      return null;
    };
  };
  const zig = makeZig(p.zigK);
  const u1 = (p.u1MinorK ?? 0) > 0 && (p.u1MinorK ?? 0) < p.zigK;
  const zigMinor = u1 ? makeZig(p.u1MinorK!) : null;
  const g3j = p.g3Jac ?? 0;
  const zigCreek = g3j ? makeZig(p.g3MinorK ?? 1.5) : null;
  /** G3d: chốt phía `side` ở nến i có ngược phía cấu trúc Tuần không. */
  const counter = (i: number, side: "long" | "short") => {
    if (!p.g3Week || !ctx.weekSide) return false;
    const w = ctx.weekSide(i);
    return !!w && w !== side;
  };

  // ── Trạng thái cấu trúc ──
  let cand: { pv: Pivot; leg: number; climax: boolean } | null = null;
  let S = null as ProStructure | null; // ép kiểu để TS không thu hẹp về null (S được gán trong hàm open)
  let arIdx = -1, bFrom = -1, cType: ProEventType | null = null, sosIdx = -1, eMax = 0, eMaxIdx = -1, reached = false;
  let arProv = null as { leg: number } | null, stDone = false;
  let exc: { up: boolean; ext: number } | null = null;
  let brk: { up: boolean; first: number; count: number } | null = null;
  let lastEnd = -1, lastStart = -1;
  let cExt = -1, testDone = false; // U5: nến cực trị Spring/UTAD; đã có Test
  let creekPts: number[] = [], icePts: number[] = []; // G3b: giá đỉnh / đáy phụ trong range ở Phase B–C

  const ev = (type: ProEventType, index: number, price: number, conf: number) =>
    S!.events.push({ type, index, date: bars[index].date, price, confirmedIndex: conf, confirmedDate: bars[conf].date });
  const setPhase = (ph: ProPhase, idx: number) => {
    if (S!.phase === ph) return;
    S!.phase = ph;
    S!.phases.push({ phase: ph, fromIndex: idx, from: bars[idx].date });
  };
  let cur = 0; // nến đang xử lý (để không đọc dữ liệu sau nến này)
  const close = (status: "done" | "failed", idx: number) => {
    S!.status = status; S!.endIndex = idx; S!.end = bars[idx].date; S!.closedIndex = cur; lastEnd = idx; lastStart = S!.startIndex;
    S = null; exc = null; brk = null;
  };

  /** Điểm dừng xu hướng: pivot là cực trị cửa sổ + nhịp trước đủ dài. */
  const qualify = (pv: Pivot) => {
    if (pv.index < lastEnd) return null;
    const from = Math.max(0, pv.index - p.lookback, lastStart + 1);
    let ext = pv.price;
    for (let j = from; j <= pv.index; j++) {
      if (pv.kind === "L") { if (bars[j].low < pv.price) return null; ext = Math.max(ext, bars[j].high); }
      else { if (bars[j].high > pv.price) return null; ext = Math.min(ext, bars[j].low); }
    }
    const leg = Math.abs(ext - pv.price);
    if (leg < p.minLegAtr * at(pv.index)) return null;
    // T-008 #3: không đọc KL nến sau nến đang xử lý (pivot đỉnh pha E có thể là chính nến hiện tại).
    const vEnd = Math.min(pv.index + 2, cur + 1);
    const vmax = Math.max(...bars.slice(Math.max(0, pv.index - 1), vEnd).map((b) => b.volume));
    let climax = vmax >= p.climaxVol * medVol(pv.index);
    if (!climax && p.u6Vn && tf === "D") {
      // U6: sàn/trần liên tiếp làm KL thấp giả (không có bên đối ứng) → nhận climax theo chuỗi nến biên độ lớn hoặc KL cộng 3 nến.
      const lo = Math.max(1, pv.index - 3);
      let limit = 0;
      for (let j = lo; j <= pv.index; j++) if (Math.abs(bars[j].close / bars[j - 1].close - 1) >= 0.065) limit++;
      const v3 = bars.slice(Math.max(0, pv.index - 1), vEnd).reduce((a, b) => a + b.volume, 0);
      climax = limit >= 2 || v3 >= 1.5 * p.climaxVol * medVol(pv.index);
    }
    return { pv, leg, climax };
  };

  /** Mở cấu trúc ở nến i từ điểm dừng c; arPv = pivot AR đã xác nhận, null = AR tạm (earlyA). */
  const open = (c: NonNullable<typeof cand>, arPv: Pivot | null, i: number) => {
    const down = c.pv.kind === "L";
    // AR tạm (earlyA): cực trị chạy từ sau điểm dừng tới nến hiện tại.
    let arPrice = arPv?.price ?? c.pv.price;
    if (!arPv) for (let j = c.pv.index + 1; j <= i; j++) arPrice = down ? Math.max(arPrice, bars[j].high) : Math.min(arPrice, bars[j].low);
    S = {
      id: `${tf}-${bars[c.pv.index].date}`, stopped: down ? "down" : "up", climax: c.climax,
      kind: "undetermined", side: null, schematic: null,
      startIndex: c.pv.index, start: bars[c.pv.index].date, createdIndex: i, endIndex: null, end: null, closedIndex: null, status: "active",
      support: down ? c.pv.price : arPrice, resistance: down ? arPrice : c.pv.price,
      phase: "A", phases: [{ phase: "A", fromIndex: c.pv.index, from: bars[c.pv.index].date }], events: [],
    };
    out.push(S);
    ev(down ? "SC" : "BC", c.pv.index, c.pv.price, i);
    if (arPv) ev("AR", arPv.index, arPv.price, i);
    arIdx = arPv ? arPv.index : -1; arProv = arPv ? null : { leg: c.leg };
    bFrom = -1; stDone = false; cExt = -1; testDone = false; creekPts = []; icePts = []; cType = null; sosIdx = -1; eMax = 0; eMaxIdx = -1; reached = false; exc = null; brk = null;
    cand = null;
  };

  if (p.g3Week && !ctx.weekSide) throw new Error("wyckoffPro: g3Week cần ctx.weekSide (bối cảnh Tuần) — không chạy âm thầm như 1.0.");
  for (let i = 0; i < n; i++) {
    cur = i;
    const b = bars[i];
    const pv = zig(i);
    const pm = zigMinor ? zigMinor(i) : null;
    /** Pivot dùng cho AR / ST / LPS / Test: zigzag phụ khi bật U1, ngược lại zigzag chính. */
    const pvs = u1 ? pm : pv;
    const pc = zigCreek ? zigCreek(i) : null;
    const a = at(i);

    // 1) Ứng viên điểm dừng → chờ AR.
    if (!S) {
      if (cand && pv && pv.kind !== cand.pv.kind && pv.index > cand.pv.index && Math.abs(pv.price - cand.pv.price) >= p.arMinShare * cand.leg) {
        open(cand, pv, i); // AR xác nhận và hồi đủ sâu → lập cấu trúc.
        continue;
      }
      if (u1 && cand && pm && pm.kind !== cand.pv.kind && pm.index > cand.pv.index && Math.abs(pm.price - cand.pv.price) >= p.arMinShare * cand.leg) {
        open(cand, pm, i); // U1: AR theo zigzag phụ.
        continue;
      }
      if (pv) cand = qualify(pv); // AR không đủ sâu → bỏ ứng viên; pivot mới có thể là điểm dừng mới
      if (cand && cand.climax && p.earlyA && pv === cand.pv) open(cand, null, i);
      continue;
    }

    // 2) Cấu trúc đang hoạt động.
    const s = S;
    const down = s.stopped === "down";

    // 2·) AR tạm: kéo theo cực trị chạy; pivot ngược chiều xác nhận AR; giá đóng cửa vượt điểm dừng trước đó → huỷ (thất bại).
    if (arProv) {
      if (down) s.resistance = Math.max(s.resistance, b.high); else s.support = Math.min(s.support, b.low);
      if (down ? b.close < s.support : b.close > s.resistance) { close("failed", i); arProv = null; if (pv) cand = qualify(pv); continue; }
      const arPv = pv && pv.kind === (down ? "H" : "L") && pv.index > s.startIndex ? pv
        : u1 && pm && pm.kind === (down ? "H" : "L") && pm.index > s.startIndex ? pm : null;
      if (arPv) {
        if (Math.abs(arPv.price - (down ? s.support : s.resistance)) < p.arMinShare * arProv.leg) {
          if (arPv === pv) { close("failed", i); arProv = null; cand = qualify(pv); continue; }
        } else {
          if (down) s.resistance = arPv.price; else s.support = arPv.price;
          ev("AR", arPv.index, arPv.price, i);
          arIdx = arPv.index; arProv = null;
        }
      }
      continue;
    }
    const sup = s.support, res = s.resistance, h = res - sup;

    // 2a) Phase E: theo dõi nhịp xu hướng; kết thúc khi đã đi ≥ 1 × chiều cao rồi đảo chiều (pivot), thất bại nếu quay lại range.
    if (s.phase === "E") {
      const long = s.side === "long";
      if (long ? b.high > eMax : b.low < eMax) { eMax = long ? b.high : b.low; eMaxIdx = i; }
      if (long ? eMax >= res + h : eMax <= sup - h) reached = true;
      if (reached && p.eExitAtr > 0 && (long ? b.close <= eMax - p.eExitAtr * a : b.close >= eMax + p.eExitAtr * a)) {
        const top: Pivot = { kind: long ? "H" : "L", index: eMaxIdx, price: eMax };
        close("done", eMaxIdx); cand = qualify(top);
        if (cand && cand.climax && p.earlyA) open(cand, null, i);
        continue;
      }
      if (long ? b.close < res : b.close > sup) {
        if (reached) close("done", i);
        else if (p.g3NoFrag) {
          // G3a: lùi về range thay vì đóng cấu trúc (bộ nhãn chỉ 2–4% cấu trúc thất bại).
          ev(long ? "SOS-fail" : "SOW-fail", i, b.close, i);
          if (!cType) { s.side = null; s.kind = "undetermined"; s.schematic = null; bFrom = i; } // T-008: mốc B nhất quán
          setPhase(cType ? "C" : "B", i);
          sosIdx = -1; eMax = 0; eMaxIdx = -1;
        } else { ev(long ? "SOS-fail" : "SOW-fail", i, b.close, i); close("failed", i); }
        continue;
      }
      if (pv && pv.kind === (long ? "H" : "L") && pv.index > sosIdx) {
        // Đảo chiều: đã đạt 1× chiều cao → xong; chưa đạt nhưng pivot đủ tiêu chuẩn điểm dừng mới → cũng xong (cấu trúc sau mở ra).
        const q = qualify(pv);
        if (reached || q) { close("done", pv.index); cand = q; }
      }
      continue;
    }

    // 2b) Phase A: chờ ST (pivot cùng phía điểm dừng, sau AR) → Phase B.
    if (!stDone && (s.phase === "A" || s.phase === "B") && pvs && pvs.kind === (down ? "L" : "H") && pvs.index > arIdx) {
      ev("ST", pvs.index, pvs.price, i);
      stDone = true;
      if (s.phase === "A") { bFrom = pvs.index; setPhase("B", pvs.index); }
    }
    if (s.phase === "A" && p.bRetrace > 0 && (down ? b.low <= res - p.bRetrace * h : b.high >= sup + p.bRetrace * h)) { bFrom = i; setPhase("B", i); }

    // 2c) Phá vỡ: đóng cửa ngoài biên ≥ breakAtr × ATR trong confirmBars nến liên tiếp.
    // G3d: phá vỡ sẽ CHỐT phía ngược khung Tuần → đòi chặt hơn.
    const ctrUp = !s.side && counter(i, "long"), ctrDn = !s.side && counter(i, "short");
    const upOut = b.close > res + (p.breakAtr + (ctrUp ? 0.5 : 0)) * a, dnOut = b.close < sup - (p.breakAtr + (ctrDn ? 0.5 : 0)) * a;
    if (upOut || dnOut) {
      if (brk && brk.up === upOut) brk.count++;
      else brk = { up: upOut, first: i, count: 1 };
    } else brk = null;

    if (brk && brk.count >= p.confirmBars + ((brk.up ? ctrUp : ctrDn) ? 1 : 0)) {
      const up = brk.up, first = brk.first;
      brk = null; exc = null;
      if (s.phase === "D" && s.side === (up ? "long" : "short")) {
        // đã ở Phase D cùng hướng: không lặp sự kiện — trừ khi vào D trong range (U2) và đây là lần phá biên đầu tiên.
        if (sosIdx < 0) { ev(up ? "SOS" : "SOW", first, up ? bars[first].high : bars[first].low, i); sosIdx = first; }
      } else if (s.side === (up ? "short" : "long")) {
        // Phá ngược hướng đã khẳng định → thất bại.
        ev(cType && s.phase === "C" ? (up ? "UT-fail" : "Spring-fail") : (up ? "SOW-fail" : "SOS-fail"), first, up ? bars[first].high : bars[first].low, i);
        close("failed", i);
        continue;
      } else {
        s.side = up ? "long" : "short";
        s.kind = kindOf(s.stopped, s.side);
        s.schematic = cType ? 1 : 2;
        if (s.phase === "A" && bFrom < 0) setPhase("B", first); // bỏ qua ST: vẫn đánh dấu B để giữ thứ tự pha
        ev(up ? "SOS" : "SOW", first, up ? bars[first].high : bars[first].low, i);
        sosIdx = first;
        setPhase("D", first);
      }
    }
    if (!S) continue;

    // 2d) Phase D: thất bại nếu quay lại range trong failBars; LPS/LPSY; sang E khi rời range.
    if (s.phase === "D") {
      const long = s.side === "long";
      if (i - sosIdx <= p.failBars && (long ? b.close < res - p.breakAtr * a : b.close > sup + p.breakAtr * a)) {
        ev(long ? "SOS-fail" : "SOW-fail", i, b.close, i);
        // Lùi về Phase B (giữ cấu trúc), bỏ khẳng định phía nếu không có Phase C.
        if (!cType) { s.side = null; s.kind = "undetermined"; s.schematic = null; }
        setPhase(cType ? "C" : "B", i);
        sosIdx = -1;
        continue;
      }
      if (pvs && pvs.kind === (long ? "L" : "H") && pvs.index > sosIdx && (long ? pvs.price >= res - 0.5 * h : pvs.price <= sup + 0.5 * h)) ev(long ? "LPS" : "LPSY", pvs.index, pvs.price, i);
      if (sosIdx >= 0 && (long ? b.close >= res + p.eShare * h : b.close <= sup - p.eShare * h)) { setPhase("E", i); eMax = long ? b.high : b.low; eMaxIdx = i; reached = false; }
      continue;
    }

    // 2e) Phase B/C: đi ra ngoài biên rồi đóng cửa lại trong range → Spring / UTAD (Phase C, nếu Phase B đủ dài và đóng lại trong
    //     reclaimBars nến) hoặc ST-B / UA / UT (Phase B). UTAD chỉ ở cấu trúc sau nhịp tăng; sau nhịp giảm, vượt đỉnh rồi quay lại = UA.
    if (g3j && (s.phase === "B" || s.phase === "C")) {
      // G3b: Creek = trung vị ≤ 3 đỉnh phụ cuối ở nửa trên range; ICE = trung vị ≤ 3 đáy phụ cuối ở nửa dưới (cần ≥ 2 điểm, như G2).
      if (pc && pc.index > Math.max(s.startIndex, bFrom)) { // T-008: chỉ đỉnh/đáy phụ hình thành từ Phase B
        if (pc.kind === "H" && pc.price <= res && pc.price >= sup + 0.5 * h) creekPts = [...creekPts, pc.price].slice(-3);
        if (pc.kind === "L" && pc.price >= sup && pc.price <= sup + 0.5 * h) icePts = [...icePts, pc.price].slice(-3);
      }
      const med = (xs: number[]) => { const t = [...xs].sort((x, y) => x - y); return t[t.length >> 1]; };
      const volOk = b.volume >= (p.g3JacVol ?? 1.2) * medVol(i);
      const canLong = s.phase === "C" ? s.side === "long" : g3j >= 2 && !s.side && !counter(i, "long");
      const canShort = s.phase === "C" ? s.side === "short" : g3j >= 2 && !s.side && !counter(i, "short");
      // T-008: phải CẮT QUA mức (nến trước còn ở phía bên kia), như G2.
      const pc0 = bars[i - 1]?.close ?? b.close;
      const jac = creekPts.length >= 2 && canLong && volOk && b.close > med(creekPts) && pc0 <= med(creekPts) && b.close <= res;
      const ice = !jac && icePts.length >= 2 && canShort && volOk && b.close < med(icePts) && pc0 >= med(icePts) && b.close >= sup;
      if (jac || ice) {
        if (!s.side) { s.side = jac ? "long" : "short"; s.kind = kindOf(s.stopped, s.side); }
        s.schematic = cType ? 1 : 2;
        ev(jac ? "JAC" : "ICE-break", i, b.close, i);
        setPhase("D", i); sosIdx = -1; exc = null;
        continue;
      }
    }
    if (s.phase === "C" && cType) {
      const long = s.side === "long";
      // U5: Test = pivot cùng phía Spring/UTAD, không vượt cực trị C, KL < trung vị.
      if (p.u5SpringVol && !testDone && pvs && pvs.kind === (long ? "L" : "H") && pvs.index > cExt
        && (long ? pvs.price > bars[cExt].low : pvs.price < bars[cExt].high) && bars[pvs.index].volume < medVol(pvs.index)) {
        ev("Test", pvs.index, pvs.price, i); testDone = true;
      }
      // U2: vào Phase D trong range khi giá đóng cửa qua u2DShare chiều cao (theo hướng đã khẳng định ở C).
      if (p.u2DShare && (long ? b.close >= sup + p.u2DShare * h : b.close <= res - p.u2DShare * h)) { setPhase("D", i); sosIdx = -1; continue; }
    }
    if (s.phase === "B" || s.phase === "C") {
      if (!exc) {
        if (b.low < sup) exc = { up: false, ext: i };
        else if (b.high > res) exc = { up: true, ext: i };
      } else if (exc.up ? b.high > bars[exc.ext].high : b.low < bars[exc.ext].low) exc.ext = i;
      if (exc && (exc.up ? b.close <= res : b.close >= sup)) {
        const x = exc.ext, up = exc.up;
        exc = null;
        const volOk = !p.u5SpringVol || bars[x].volume <= p.u5SpringVol * medVol(x);
        const asC = !cType && s.phase === "B" && i - x <= p.reclaimBars && x - bFrom >= p.minBBars && volOk
          && !((p.g3Week ?? 0) >= 2 && counter(i, up ? "short" : "long"));
        if (up) {
          if (asC && s.stopped === "up") { cType = "UTAD"; cExt = x; ev("UTAD", x, bars[x].high, i); s.side = "short"; s.kind = kindOf(s.stopped, "short"); setPhase("C", x); }
          else {
            ev(s.stopped === "up" ? "UT" : "UA", x, bars[x].high, i);
            if (p.u3Expand && s.phase === "B" && !cType) s.resistance = Math.max(s.resistance, bars[x].high); // U3
          }
        } else if (asC) { cType = "Spring"; cExt = x; ev("Spring", x, bars[x].low, i); s.side = "long"; s.kind = kindOf(s.stopped, "long"); setPhase("C", x); }
        else {
          ev("ST-B", x, bars[x].low, i);
          if (p.u3Expand && s.phase === "B" && !cType) s.support = Math.min(s.support, bars[x].low); // U3
        }
      }
    }
  }

  const current = out.length && out[out.length - 1].status === "active" ? out[out.length - 1] : null;
  const g3 = !!(p.g3NoFrag || p.g3Jac || p.g3Week);
  return { version: !g3 ? WY_PRO_VERSION : p.g3Week && !p.g3NoFrag && !p.g3Jac ? WY_PRO_V11_VERSION : "wy-pro-g3-thu", tf, params: p, structures: out, current };
}

/**
 * U4 (04/12/2026): đối chiếu Ngày × Tuần. Khung Ngày chỉ giữ phía đã chốt khi khung Tuần (chỉ dùng các nến tuần ĐÃ ĐÓNG)
 * không khẳng định phía ngược lại. Trả về phía sau đối chiếu (null = bỏ chốt).
 */
export function wyDWConfirm(daySide: ProSide, week: ProResult | null): ProSide {
  if (!daySide || !week?.current) return daySide;
  const w = week.current;
  const wSide = w.phase === "C" || w.phase === "D" || w.phase === "E" ? w.side : null;
  return wSide && wSide !== daySide ? null : daySide;
}
