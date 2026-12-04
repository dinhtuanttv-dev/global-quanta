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
  | "SOS" | "SOW" | "LPS" | "LPSY" | "Spring-fail" | "UT-fail" | "SOS-fail" | "SOW-fail";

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
}
/** Tham số chốt 04/12/2026 (WP2.1: eExitAtr Ngày 1,5 / Tuần 2) theo lưới CHỈ TRÊN PHẦN TRONG MẪU của bộ nhãn wp0-gold-ai-1 (scripts/wyckoff-pro-eval.ts --grid). Khoá trước WY-r1. */
export const PRO_PARAMS: Record<"D" | "W", ProParams> = {
  D: { zigK: 3.5, lookback: 40, minLegAtr: 4, arMinShare: 0.25, climaxVol: 1.8, breakAtr: 0, confirmBars: 1, reclaimBars: 3, minBBars: 15, failBars: 10, eShare: 0.25, bRetrace: 0.5, earlyA: 1, eExitAtr: 1.5 },
  W: { zigK: 3.5, lookback: 26, minLegAtr: 4, arMinShare: 0.25, climaxVol: 1.6, breakAtr: 0, confirmBars: 1, reclaimBars: 2, minBBars: 6, failBars: 4, eShare: 0.25, bRetrace: 0.5, earlyA: 0, eExitAtr: 2 },
};
export interface ProResult { version: string; tf: "D" | "W"; params: ProParams; structures: ProStructure[]; current: ProStructure | null }

interface Pivot { kind: "H" | "L"; index: number; price: number }

export const kindOf = (stopped: "down" | "up", side: ProSide): ProKind =>
  side === "long" ? (stopped === "down" ? "accumulation" : "re-accumulation")
    : side === "short" ? (stopped === "up" ? "distribution" : "re-distribution") : "undetermined";

export function wyckoffPro(bars: Bar[], tf: "D" | "W", params: Partial<ProParams> = {}): ProResult {
  const p: ProParams = { ...PRO_PARAMS[tf], ...params };
  const n = bars.length;
  const atr = atrSeries(bars, 14);
  const out: ProStructure[] = [];
  const at = (i: number) => atr[i] || bars[i].high - bars[i].low || 1;
  const medVol = (i: number) => {
    const w = bars.slice(Math.max(0, i - 50), i).map((b) => b.volume).sort((x, y) => x - y);
    return w.length ? w[w.length >> 1] : 0;
  };

  // ── Zigzag nhân quả ──
  let dir = 0, hiI = 0, loI = 0;
  const zig = (i: number): Pivot | null => {
    const b = bars[i];
    if (b.high >= bars[hiI].high && dir >= 0) hiI = i;
    if (b.low <= bars[loI].low && dir <= 0) loI = i;
    const k = p.zigK * at(i);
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

  // ── Trạng thái cấu trúc ──
  let cand: { pv: Pivot; leg: number; climax: boolean } | null = null;
  let S = null as ProStructure | null; // ép kiểu để TS không thu hẹp về null (S được gán trong hàm open)
  let arIdx = -1, bFrom = -1, cType: ProEventType | null = null, sosIdx = -1, eMax = 0, eMaxIdx = -1, reached = false;
  let arProv = null as { leg: number } | null, stDone = false;
  let exc: { up: boolean; ext: number } | null = null;
  let brk: { up: boolean; first: number; count: number } | null = null;
  let lastEnd = -1, lastStart = -1;

  const ev = (type: ProEventType, index: number, price: number, conf: number) =>
    S!.events.push({ type, index, date: bars[index].date, price, confirmedIndex: conf, confirmedDate: bars[conf].date });
  const setPhase = (ph: ProPhase, idx: number) => {
    if (S!.phase === ph) return;
    S!.phase = ph;
    S!.phases.push({ phase: ph, fromIndex: idx, from: bars[idx].date });
  };
  const close = (status: "done" | "failed", idx: number) => {
    S!.status = status; S!.endIndex = idx; S!.end = bars[idx].date; lastEnd = idx; lastStart = S!.startIndex;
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
    const vmax = Math.max(...bars.slice(Math.max(0, pv.index - 1), pv.index + 2).map((b) => b.volume));
    return { pv, leg, climax: vmax >= p.climaxVol * medVol(pv.index) };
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
      startIndex: c.pv.index, start: bars[c.pv.index].date, createdIndex: i, endIndex: null, end: null, status: "active",
      support: down ? c.pv.price : arPrice, resistance: down ? arPrice : c.pv.price,
      phase: "A", phases: [{ phase: "A", fromIndex: c.pv.index, from: bars[c.pv.index].date }], events: [],
    };
    out.push(S);
    ev(down ? "SC" : "BC", c.pv.index, c.pv.price, i);
    if (arPv) ev("AR", arPv.index, arPv.price, i);
    arIdx = arPv ? arPv.index : -1; arProv = arPv ? null : { leg: c.leg };
    bFrom = -1; stDone = false; cType = null; sosIdx = -1; eMax = 0; eMaxIdx = -1; reached = false; exc = null; brk = null;
    cand = null;
  };

  for (let i = 0; i < n; i++) {
    const b = bars[i];
    const pv = zig(i);
    const a = at(i);

    // 1) Ứng viên điểm dừng → chờ AR.
    if (!S) {
      if (cand && pv && pv.kind !== cand.pv.kind && pv.index > cand.pv.index && Math.abs(pv.price - cand.pv.price) >= p.arMinShare * cand.leg) {
        open(cand, pv, i); // AR xác nhận và hồi đủ sâu → lập cấu trúc.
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
      if (pv && pv.kind === (down ? "H" : "L") && pv.index > s.startIndex) {
        if (Math.abs(pv.price - (down ? s.support : s.resistance)) < p.arMinShare * arProv.leg) { close("failed", i); arProv = null; cand = qualify(pv); continue; }
        if (down) s.resistance = pv.price; else s.support = pv.price;
        ev("AR", pv.index, pv.price, i);
        arIdx = pv.index; arProv = null;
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
        else { ev(long ? "SOS-fail" : "SOW-fail", i, b.close, i); close("failed", i); }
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
    if (!stDone && (s.phase === "A" || s.phase === "B") && pv && pv.kind === (down ? "L" : "H") && pv.index > arIdx) {
      ev("ST", pv.index, pv.price, i);
      stDone = true;
      if (s.phase === "A") { bFrom = pv.index; setPhase("B", pv.index); }
    }
    if (s.phase === "A" && p.bRetrace > 0 && (down ? b.low <= res - p.bRetrace * h : b.high >= sup + p.bRetrace * h)) { bFrom = i; setPhase("B", i); }

    // 2c) Phá vỡ: đóng cửa ngoài biên ≥ breakAtr × ATR trong confirmBars nến liên tiếp.
    const upOut = b.close > res + p.breakAtr * a, dnOut = b.close < sup - p.breakAtr * a;
    if (upOut || dnOut) {
      if (brk && brk.up === upOut) brk.count++;
      else brk = { up: upOut, first: i, count: 1 };
    } else brk = null;

    if (brk && brk.count >= p.confirmBars) {
      const up = brk.up, first = brk.first;
      brk = null; exc = null;
      if (s.phase === "D" && s.side === (up ? "long" : "short")) {
        // đã ở Phase D cùng hướng: không lặp sự kiện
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
      if (pv && pv.kind === (long ? "L" : "H") && pv.index > sosIdx && (long ? pv.price >= res - 0.5 * h : pv.price <= sup + 0.5 * h)) ev(long ? "LPS" : "LPSY", pv.index, pv.price, i);
      if (long ? b.close >= res + p.eShare * h : b.close <= sup - p.eShare * h) { setPhase("E", i); eMax = long ? b.high : b.low; eMaxIdx = i; reached = false; }
      continue;
    }

    // 2e) Phase B/C: đi ra ngoài biên rồi đóng cửa lại trong range → Spring / UTAD (Phase C, nếu Phase B đủ dài và đóng lại trong
    //     reclaimBars nến) hoặc ST-B / UA / UT (Phase B). UTAD chỉ ở cấu trúc sau nhịp tăng; sau nhịp giảm, vượt đỉnh rồi quay lại = UA.
    if (s.phase === "B" || s.phase === "C") {
      if (!exc) {
        if (b.low < sup) exc = { up: false, ext: i };
        else if (b.high > res) exc = { up: true, ext: i };
      } else if (exc.up ? b.high > bars[exc.ext].high : b.low < bars[exc.ext].low) exc.ext = i;
      if (exc && (exc.up ? b.close <= res : b.close >= sup)) {
        const x = exc.ext, up = exc.up;
        exc = null;
        const asC = !cType && s.phase === "B" && i - x <= p.reclaimBars && x - bFrom >= p.minBBars;
        if (up) {
          if (asC && s.stopped === "up") { cType = "UTAD"; ev("UTAD", x, bars[x].high, i); s.side = "short"; s.kind = kindOf(s.stopped, "short"); setPhase("C", x); }
          else ev(s.stopped === "up" ? "UT" : "UA", x, bars[x].high, i);
        } else if (asC) { cType = "Spring"; ev("Spring", x, bars[x].low, i); s.side = "long"; s.kind = kindOf(s.stopped, "long"); setPhase("C", x); }
        else ev("ST-B", x, bars[x].low, i);
      }
    }
  }

  const current = out.length && out[out.length - 1].status === "active" ? out[out.length - 1] : null;
  return { version: WY_PRO_VERSION, tf, params: p, structures: out, current };
}
