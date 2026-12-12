// @gq/quant-core · Cổng 0 v0.4 — máy trạng thái pha P0–P6 trên nến W1 ĐÃ ĐÓNG (mục 7).
// Máy chạy trên "quan sát tuần" (WObs) để kịch bản tổng hợp của AC-23 có thể đặt thẳng từng điều kiện; buildWObs tạo quan sát từ dữ liệu thật.
import type { Cong0Config, Cong0Switches } from "./config";
import type { Frames } from "./indicators";
import { fractalSwings, lastKnown } from "./swings";
import type { Phase, PhaseTransition, SwingPoint, TransitionKind, Trend } from "./types";

/** Điều kiện đo được của một nến W1 đã đóng (tất cả chỉ dùng dữ liệu ≤ nến đó). */
export interface WObs {
  date: string;
  trend: Trend | null;
  slope: number;
  /** Đóng cửa W1 > MA W1 / < MA W1 (false khi thiếu MA). */
  aboveMa: boolean; belowMa: boolean;
  /** Đóng cửa W1 vượt đỉnh swing W1 gần nhất đã biết / thủng đáy swing W1 gần nhất đã biết (false khi chưa có swing). */
  breakHigh: boolean; breakLow: boolean;
  /** CONFIRM_BARS phiên D1 cuối của tuần (không kẹt) đều có xu hướng D1 ≠ TĂNG và đóng < MA20 D1 (P2→P3, PB-01). */
  d1Weak: boolean;
  /** CONFIRM_BARS phiên D1 cuối của tuần đều đóng > MA20 D1 và xu hướng D1 TĂNG (P3→P2). */
  d1Strong: boolean;
  /** Nến W1 kẹt (phiên cuối tuần kẹt trần / sàn): không làm nến xác nhận, máy không xét chuyển tại nến này. */
  stuck: boolean;
}

export type Cell = `${Exclude<Phase, "P0">}>${Exclude<Phase, "P0">}`;
interface Rule { from: Phase; to: Phase; kind: TransitionKind; bars: "CB" | "2CB" | "D1"; test: (o: WObs) => boolean }

const p45 = (o: WObs) => o.belowMa && o.breakLow && o.trend !== null && o.trend !== "TANG";

/** 14 chuyển được phép (mục 7.2). Thứ tự trong cùng kiểu theo bảng đặc tả. */
export function allowedRules(sw: Pick<Cong0Switches, "P3_P5_KIND">): Rule[] {
  return [
    { from: "P1", to: "P2", kind: "T", bars: "CB", test: (o) => o.trend === "TANG" && o.aboveMa && o.breakHigh },
    { from: "P2", to: "P3", kind: "T", bars: "D1", test: (o) => o.trend === "TANG" && o.d1Weak },
    { from: "P2", to: "P4", kind: "T", bars: "CB", test: (o) => o.trend === "NGANG" },
    { from: "P3", to: "P4", kind: "T", bars: "CB", test: (o) => o.trend === "NGANG" },
    { from: "P3", to: "P2", kind: "T", bars: "D1", test: (o) => o.d1Strong },
    { from: "P4", to: "P5", kind: "T", bars: "CB", test: p45 },
    { from: "P5", to: "P6", kind: "T", bars: "CB", test: (o) => o.trend === "GIAM" },
    { from: "P6", to: "P1", kind: "T", bars: "CB", test: (o) => o.trend === "NGANG" },
    { from: "P1", to: "P6", kind: "H", bars: "CB", test: (o) => o.trend === "GIAM" },
    sw.P3_P5_KIND === "E"
      ? { from: "P3", to: "P5", kind: "E", bars: "2CB", test: p45 }
      : { from: "P3", to: "P5", kind: "H", bars: "CB", test: p45 },
    { from: "P4", to: "P2", kind: "H", bars: "CB", test: (o) => o.trend === "TANG" && o.aboveMa },
    { from: "P5", to: "P4", kind: "H", bars: "CB", test: (o) => o.aboveMa && o.trend !== null && o.trend !== "GIAM" },
    { from: "P2", to: "P5", kind: "E", bars: "2CB", test: p45 },
    { from: "P6", to: "P2", kind: "E", bars: "2CB", test: (o) => o.aboveMa && o.trend !== null && o.trend !== "GIAM" && o.breakHigh },
  ];
}

const MAIN: readonly Exclude<Phase, "P0">[] = ["P1", "P2", "P3", "P4", "P5", "P6"];
export function allowedCells(sw: Pick<Cong0Switches, "P3_P5_KIND">): Set<Cell> {
  return new Set(allowedRules(sw).map((r) => `${r.from}>${r.to}` as Cell));
}
/** 16 ô cấm = 30 ô ngoài đường chéo − 14 ô được phép. */
export function forbiddenCells(sw: Pick<Cong0Switches, "P3_P5_KIND">): Cell[] {
  const ok = allowedCells(sw), out: Cell[] = [];
  for (const a of MAIN) for (const b of MAIN) if (a !== b && !ok.has(`${a}>${b}` as Cell)) out.push(`${a}>${b}` as Cell);
  return out;
}

/**
 * Đặc trưng của riêng nến W1 hiện tại (để nhận "điều kiện chỉ khớp ô bị cấm", mục 7.3). Thứ tự: P6, P5, P3, P2, rồi NGANG -> P1/P4
 * theo xu hướng không ngang gần nhất trước đó (GIẢM -> P1, TĂNG -> P4). null khi không đọc được.
 */
export function barCharacter(o: WObs, prevNonFlat: Trend | null): Exclude<Phase, "P0"> | null {
  if (o.trend === null) return null;
  if (o.trend === "GIAM") return "P6";
  if (o.trend !== "TANG" && o.belowMa && o.breakLow) return "P5";
  if (o.trend === "TANG" && o.d1Weak) return "P3";
  if (o.trend === "TANG" && o.aboveMa) return "P2";
  if (o.trend === "NGANG") return prevNonFlat === "GIAM" ? "P1" : prevNonFlat === "TANG" ? "P4" : null;
  return null;
}

export interface PhaseStep {
  w: number; phase: Phase; entryW: number;
  /** Số nến W1 ở pha hiện tại, tính cả nến vào pha. */
  soNen: number;
  transition: PhaseTransition | null;
  batThuong: boolean;
  /** Ô cấm mà nến này khớp (khi batThuong). */
  forbidden: Cell | null;
}

export interface PhaseRun { steps: PhaseStep[]; transitions: PhaseTransition[]; anomalies: { w: number; cell: Cell }[] }

function heldW(obs: readonly WObs[], w: number, n: number, test: (o: WObs) => boolean): boolean {
  let got = 0;
  for (let j = w; j >= 0 && got < n; j--) {
    if (obs[j].stuck) continue;
    if (!test(obs[j])) return false;
    got++;
  }
  return got === n;
}

/** Pha khởi đầu khi thoát P0 (mục 7.1). TĂNG mà chưa trên MA được xử lý như trường hợp NGANG. Độ dốc TB = 0 -> P1 (thận trọng). */
export function initialPhase(obs: readonly WObs[], w: number, cfg: Cong0Config): Exclude<Phase, "P0"> {
  const o = obs[w];
  if (o.trend === "TANG" && o.aboveMa) return "P2";
  if (o.trend === "GIAM") return "P6";
  const xs: number[] = [];
  for (let j = Math.max(0, w - cfg.INIT_LOOKBACK_W1 + 1); j <= w; j++) if (Number.isFinite(obs[j].slope)) xs.push(obs[j].slope);
  const mean = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
  return mean > 0 ? "P4" : "P1";
}

/** Một bước của máy (thuật toán 7.3) — dùng chung cho chạy lịch sử và pha tạm của tuần đang chạy. */
export function stepPhase(state: { phase: Phase; entryW: number; prevNonFlat: Trend | null }, obs: readonly WObs[], w: number, cfg: Cong0Config, rules: readonly Rule[]): PhaseStep {
  const o = obs[w];
  const mk = (phase: Phase, entryW: number, transition: PhaseTransition | null, batThuong = false, forbidden: Cell | null = null): PhaseStep =>
    ({ w, phase, entryW, soNen: phase === "P0" ? 0 : w - entryW + 1, transition, batThuong, forbidden });
  if (state.phase === "P0") {
    if (o.trend === null || o.stuck) return mk("P0", -1, null);
    const p = initialPhase(obs, w, cfg);
    return mk(p, w, { from: "P0", to: p, kind: "INIT", wIndex: w, date: o.date });
  }
  if (o.stuck || o.trend === null) return mk(state.phase, state.entryW, null);
  const hold = w - state.entryW; // số nến đã ở pha trước nến này
  for (const kind of ["E", "H", "T"] as const) {
    for (const r of rules) {
      if (r.from !== state.phase || r.kind !== kind) continue;
      if (kind === "H" && hold < cfg.MIN_HOLD) continue;
      const ok = r.bars === "D1" ? r.test(o) : heldW(obs, w, r.bars === "2CB" ? 2 * cfg.CONFIRM_BARS : cfg.CONFIRM_BARS, r.test);
      if (ok) return mk(r.to, w, { from: r.from, to: r.to, kind, wIndex: w, date: o.date });
    }
  }
  const ch = barCharacter(o, state.prevNonFlat);
  if (ch && ch !== state.phase) {
    const cell = `${state.phase}>${ch}` as Cell;
    if (!rules.some((r) => r.from === state.phase && r.to === ch)) return mk(state.phase, state.entryW, null, true, cell);
  }
  return mk(state.phase, state.entryW, null);
}

export function runPhaseMachine(obs: readonly WObs[], cfg: Cong0Config, sw: Pick<Cong0Switches, "P3_P5_KIND">): PhaseRun {
  const rules = allowedRules(sw);
  const steps: PhaseStep[] = [], transitions: PhaseTransition[] = [], anomalies: { w: number; cell: Cell }[] = [];
  const st: { phase: Phase; entryW: number; prevNonFlat: Trend | null } = { phase: "P0", entryW: -1, prevNonFlat: null };
  for (let w = 0; w < obs.length; w++) {
    const s = stepPhase(st, obs, w, cfg, rules);
    steps.push(s);
    if (s.transition) transitions.push(s.transition);
    if (s.batThuong && s.forbidden) anomalies.push({ w, cell: s.forbidden });
    st.phase = s.phase; st.entryW = s.entryW;
    const t = obs[w].trend;
    if (!obs[w].stuck && (t === "TANG" || t === "GIAM")) st.prevNonFlat = t;
  }
  return { steps, transitions, anomalies };
}

/** Quan sát tuần từ dữ liệu: swing fractal SWING_K trên W1 (chỉ dùng swing đã biết tại nến đó), điều kiện D1 cuối tuần, nến kẹt. */
export function buildWObs(f: Frames, cfg: Cong0Config, d1Blocked: readonly boolean[], swingsW?: SwingPoint[]): WObs[] {
  const w1 = f.w1, d1 = f.d1;
  const sw = swingsW ?? fractalSwings(w1.bars, cfg.SWING_K);
  const lastValidD = (end: number, n: number): number[] => {
    const out: number[] = [];
    for (let t = end; t >= 0 && out.length < n; t--) if (!d1Blocked[t]) out.push(t);
    return out.length === n ? out : [];
  };
  return w1.bars.map((b, w) => {
    const ma = w1.ma[w];
    const hasMa = Number.isFinite(ma);
    // swing phải được biết TRƯỚC nến này (confirmedIndex ≤ w − 1) để "vượt" có nghĩa là phá mốc đã có
    const hi = lastKnown(sw, w - 1, "H"), lo = lastKnown(sw, w - 1, "L");
    const end = f.wLastD[w];
    const ds = end >= 0 ? lastValidD(end, cfg.CONFIRM_BARS) : [];
    const d1Weak = ds.length > 0 && ds.every((t) => d1.trend[t] !== null && d1.trend[t] !== "TANG" && Number.isFinite(d1.ma[t]) && d1.bars[t].close < d1.ma[t]);
    const d1Strong = ds.length > 0 && ds.every((t) => d1.trend[t] === "TANG" && Number.isFinite(d1.ma[t]) && d1.bars[t].close > d1.ma[t]);
    return {
      date: b.date, trend: w1.trend[w], slope: w1.slope[w],
      aboveMa: hasMa && b.close > ma, belowMa: hasMa && b.close < ma,
      breakHigh: !!hi && b.close > hi.price, breakLow: !!lo && b.close < lo.price,
      d1Weak, d1Strong, stuck: end >= 0 && !!d1Blocked[end],
    };
  });
}

// ---- Số đo cho TC-2 -------------------------------------------------------------------------------------------------------------

const mainOf = (p: Phase) => (p === "P3" ? "P2" : p);

export interface PhaseEpisode { phase: Phase; startW: number; endW: number | null; endKind: TransitionKind | "INIT" | null; cancelled: boolean }

/** Đoạn pha; pha "bị hủy" = kết thúc bằng chuyển H trong vòng CONFIRM_BARS + MIN_HOLD nến (mục 7.4). */
export function episodes(run: PhaseRun, cfg: Cong0Config): PhaseEpisode[] {
  const out: PhaseEpisode[] = [];
  for (const t of run.transitions) {
    const prev = out[out.length - 1];
    if (prev && prev.endW === null) {
      prev.endW = t.wIndex; prev.endKind = t.kind;
      prev.cancelled = t.kind === "H" && t.wIndex - prev.startW <= cfg.CONFIRM_BARS + cfg.MIN_HOLD;
    }
    out.push({ phase: t.to, startW: t.wIndex, endW: null, endKind: null, cancelled: false });
  }
  return out;
}

/** Đổi pha chính (P2 gộp P3) và nhịp P2↔P3 riêng (PB-02, Q-20); bỏ chuyển INIT. */
export function countChanges(run: PhaseRun): { main: number; p2p3: number } {
  let main = 0, p2p3 = 0;
  for (const t of run.transitions) {
    if (t.kind === "INIT") continue;
    if (mainOf(t.from) === mainOf(t.to)) p2p3++;
    else main++;
  }
  return { main, p2p3 };
}
