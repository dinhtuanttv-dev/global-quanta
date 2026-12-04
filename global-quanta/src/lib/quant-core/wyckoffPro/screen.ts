// Wyckoff Pro · "Mẫu Wyckoff" cho Bộ lọc Hợp lưu + Smart Note (docs/wyckoff-pro/30). THỬ NGHIỆM · MÔ TẢ.
//   • Một hàm dùng chung cho Gateway (quét) và trình duyệt (Smart Note) → cùng dữ liệu, cùng kết luận.
//   • Đầu vào CHỈ nến Ngày đã điều chỉnh; khung Tuần gộp từ nến Ngày, bỏ tuần chưa đóng (closedWeeks) — nhân quả.
//   • KHÔNG vào điểm Hợp lưu / Elite / xếp hạng: WY-r1 không đạt (docs/wyckoff-pro/18). Chỉ để lọc + mô tả.
//   • Phiên bản engine đổi bằng MỘT hằng số WY_SCREEN_ENGINE (1.1 chờ WY-r2, docs/wyckoff-pro/25).
import type { Bar } from "../math";
import { toWeekly } from "../mtf/align";
import { PRO_PARAMS, PRO_PARAMS_V11, wyckoffPro, type ProKind, type ProPhase, type ProResult, type ProSide, type ProStructure } from "./engine";
import { closedWeeks, linkDayWeek, weekSideFn } from "./dw";
import { WYCKOFF_SCHEMATICS, eventSeq, isEngineStep, rankSchematics, type SchematicId } from "./schematics";

/** Đổi "1.0" → "1.1" khi (và chỉ khi) WY-r2 đạt — không sửa gì khác. */
export const WY_SCREEN_ENGINE: "1.0" | "1.1" = "1.0";
export const WY_SCREEN_VERSION = "wy-screen-1";
/** Cửa sổ như chart: tối đa 750 nến mỗi khung. */
const LIMIT = 750;
/** Cấu trúc đã kết thúc trong ≤ … nến gần nhất vẫn được báo (để thấy vừa phá vỡ / vừa thất bại). */
const RECENT = { D: 10, W: 4 } as const;
/** Ngưỡng gán mẫu như matchSchematic. */
const MIN_SCORE = 0.5;

export interface WyScreenMatch { id: SchematicId; short: string; matched: number; total: number; /** Bước bắt buộc kế sau bước xa nhất đã khớp (nhãn như sơ đồ); null = đã qua bước bắt buộc cuối. Bước bị bỏ qua phía trước không tính là "tiếp theo". */ next: string | null }
export interface WyScreenFrame {
  kind: ProKind;
  side: ProSide;
  phase: ProPhase;
  status: ProStructure["status"];
  start: string;
  end: string | null;
  support: number;
  resistance: number;
  /** Sự kiện đã xác nhận gần nhất (loại + ngày nến). */
  last: { type: string; date: string } | null;
  /** Mẫu gần nhất (chỉ khi đã có bước Phase C/D, như matchSchematic); null = còn Phase A/B, chưa phân biệt. */
  match: WyScreenMatch | null;
}
export interface WyScreen {
  version: string;
  engine: string;
  asOf: string;
  D: WyScreenFrame | null;
  W: WyScreenFrame | null;
  /** Cấu trúc Ngày so với cấu trúc Tuần chứa TUẦN BẮT ĐẦU của nó (như chart, docs/wyckoff-pro/22): same / opposite / open / none. */
  dw: "same" | "opposite" | "open" | "none";
  /** Số tuần dùng (khung Tuần gộp từ dữ liệu Ngày có sẵn — có thể ngắn hơn lịch sử dài của chart). */
  weeks: number;
}

/**
 * Bước bắt buộc tiếp theo theo ĐÚNG phép khớp LCS mà rankSchematics dùng để chấm "khớp m/n" (sửa T-010):
 *   • i "khớp được" nếu req[i] nằm trong ÍT NHẤT MỘT nghiệm LCS tối ưu (f[i][j] + 1 + g[i+1][j+1] = L);
 *   • tiếp theo = bước ngay sau bước khớp được xa nhất; bước bị bỏ qua phía trước (vd. ST khi đã ở Phase D) không tính.
 * Trả chỉ số trong req, hoặc null nếu đã qua bước cuối.
 */
export function nextRequiredIndex(req: string[], seq: string[]): number | null {
  const n = req.length, m = seq.length;
  const f = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const g = Array.from({ length: n + 2 }, () => new Array<number>(m + 2).fill(0));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) f[i][j] = req[i - 1] === seq[j - 1] ? f[i - 1][j - 1] + 1 : Math.max(f[i - 1][j], f[i][j - 1]);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) g[i][j] = req[i] === seq[j] ? g[i + 1][j + 1] + 1 : Math.max(g[i + 1][j], g[i][j + 1]);
  const L = f[n][m];
  let far = -1;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (req[i] === seq[j] && f[i][j] + 1 + g[i + 1][j + 1] === L) { far = Math.max(far, i); break; }
  return far + 1 < n ? far + 1 : null;
}

/** Mẫu gần nhất + bước tiếp theo (cùng chuỗi sự kiện và cùng phép khớp LCS với rankSchematics). */
function bestMatch(s: ProStructure): WyScreenMatch | null {
  const m = rankSchematics(s).filter((x) => x.decisive > 0)[0];
  if (!m || m.score < MIN_SCORE) return null;
  const steps = WYCKOFF_SCHEMATICS.find((x) => x.id === m.id)!.steps.filter((x) => !x.optional && isEngineStep(x));
  const k = nextRequiredIndex(steps.map((x) => x.type as string), eventSeq(s.events));
  return { id: m.id, short: m.short, matched: m.matched, total: m.total, next: k == null ? null : steps[k].label };
}

function frameOf(r: ProResult, n: number, tf: "D" | "W"): { s: ProStructure; f: WyScreenFrame } | null {
  const s = r.current ?? [...r.structures].reverse().find((x) => (x.closedIndex ?? x.endIndex ?? -1) >= n - 1 - RECENT[tf]) ?? null;
  if (!s) return null;
  const evs = s.events.filter((e) => e.confirmedIndex <= n - 1).sort((a, b) => a.index - b.index);
  const ev = evs[evs.length - 1];
  return {
    s,
    f: {
      kind: s.kind, side: s.side, phase: s.phase, status: s.status, start: s.start, end: s.end,
      support: s.support, resistance: s.resistance, last: ev ? { type: ev.type, date: ev.date } : null, match: bestMatch(s),
    },
  };
}

/** Tóm tắt Wyckoff Pro tại nến Ngày cuối. null khi quá ít dữ liệu. */
export function wyckoffProScreen(daily: Bar[], engine: "1.0" | "1.1" = WY_SCREEN_ENGINE): WyScreen | null {
  if (daily.length < 60) return null;
  const d = daily.slice(-LIMIT);
  const asOf = d[d.length - 1].date;
  const wAll = closedWeeks(toWeekly(daily), asOf).slice(-LIMIT);
  const wr = wAll.length >= 30 ? wyckoffPro(wAll, "W", PRO_PARAMS.W) : null;
  const dr = engine === "1.1"
    ? wyckoffPro(d, "D", PRO_PARAMS_V11.D, { weekSide: wr ? weekSideFn(wr, wAll, d) : () => null })
    : wyckoffPro(d, "D", PRO_PARAMS.D);
  const D = frameOf(dr, d.length, "D"), W = wr ? frameOf(wr, wAll.length, "W") : null;
  let dw: WyScreen["dw"] = "none";
  if (D && wr) {
    const l = linkDayWeek({ ...dr, structures: [D.s] }, wr, wAll)[0];
    dw = l?.relation ?? "none";
  }
  return { version: WY_SCREEN_VERSION, engine: dr.version, asOf, D: D?.f ?? null, W: W?.f ?? null, dw, weeks: wAll.length };
}
