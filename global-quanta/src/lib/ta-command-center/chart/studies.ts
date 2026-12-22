// T-147 (Chart Pro C4, cờ taMultiStudy) — "bản thêm" của một chỉ báo, như TradingView cho thêm nhiều MA / RSI cùng lúc.
// Mỗi bản: một khoá cố định st1…st6 (tối đa 6), loại + tham số + màu. Bản lớp phủ (MA, BB) vẽ trên pane giá;
// bản dao động (RSI, CCI, MFI, Williams %R, ATR, Stochastic) có pane riêng, khoá pane = khoá bản.
// Chỉ dùng lại các hàm tính sẵn có (cùng công thức với chỉ báo gốc), không đổi công thức nào.
import type { LayerKey } from "../LayerManager";
import type { OhlcvBar } from "../types";
import { ema, sma, wma } from "../detectors/movingAverages";
import { bollingerBands } from "../detectors/bandsTrend";
import { calculateRSI } from "../detectors/technicalOscillators";
import { atr, cci, mfi, stochastic, williamsR } from "../detectors/extraIndicators";
import { PLOT_PALETTE } from "./plotStyles";

export const MAX_STUDIES = 6;
export const STUDY_IDS = ["st1", "st2", "st3", "st4", "st5", "st6"] as const;
export type StudyId = (typeof STUDY_IDS)[number];
export type StudyType = "ma" | "bb" | "rsi" | "cci" | "mfi" | "willr" | "atr" | "stoch";
export type StudyMaKind = "ema" | "sma" | "wma";
/** `hidden`: 👁 ẩn đường nhưng giữ bản (pane vẫn còn, chú giải mờ) — như TradingView. */
export interface Study { id: StudyId; type: StudyType; period: number; kind?: StudyMaKind; mult?: number; color: string; hidden?: boolean }

/** Lớp gốc của từng loại (hộp Chỉ báo hiện mục "Bản thêm" ở đúng chỉ báo này). */
export const STUDY_BASE: Record<StudyType, LayerKey> = { ma: "maSet", bb: "bollinger", rsi: "rsi", cci: "cci", mfi: "mfi", willr: "willr", atr: "atr", stoch: "stoch" };
export const STUDY_OF_LAYER: Partial<Record<LayerKey, StudyType>> = Object.fromEntries(Object.entries(STUDY_BASE).map(([t, l]) => [l, t])) as Partial<Record<LayerKey, StudyType>>;
/** Tham số mặc định của bản mới (MA mới = EMA 34 để khác bốn đường sẵn có). */
export const STUDY_DEFAULT: Record<StudyType, Omit<Study, "id" | "type" | "color">> = {
  ma: { period: 34, kind: "ema" }, bb: { period: 20, mult: 2 }, rsi: { period: 21 }, cci: { period: 20 }, mfi: { period: 14 }, willr: { period: 14 }, atr: { period: 14 }, stoch: { period: 14 },
};
/** Miền chu kỳ — giống hệt phía Gateway (backend/src/market/watchlists/userWorkspace.js sanitizeStudies). */
export const STUDY_PERIOD: Record<StudyType, [number, number]> = { ma: [2, 500], bb: [2, 200], rsi: [2, 100], cci: [2, 200], mfi: [2, 100], willr: [2, 200], atr: [2, 100], stoch: [2, 100] };
export const STUDY_MULT: [number, number] = [0.5, 5];
const TYPES = Object.keys(STUDY_BASE) as StudyType[];
const KINDS: StudyMaKind[] = ["ema", "sma", "wma"];
const HEX = /^#[0-9a-fA-F]{6}$/;
/** Màu bản mới: lần lượt theo bảng màu, bỏ màu đã dùng. */
const STUDY_COLORS = ["#FF9800", "#E91E63", "#00BCD4", "#8BC34A", "#7E57C2", "#FFEB3B", "#2962FF", "#F23645"];

export const isPaneStudy = (t: StudyType) => t !== "ma" && t !== "bb";
export const isStudyId = (x: unknown): x is StudyId => typeof x === "string" && (STUDY_IDS as readonly string[]).includes(x);
const clamp = (v: unknown, [lo, hi]: [number, number], def: number, int = true) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : def;
  const c = Math.min(hi, Math.max(lo, n));
  return int ? Math.round(c) : Math.round(c * 100) / 100;
};

/** Đọc danh sách bản thêm từ máy / đám mây (không tin dữ liệu): loại lạ bỏ, khoá trùng bỏ, số kẹp miền, tối đa 6. */
export function sanitizeStudies(x: unknown): Study[] {
  if (!Array.isArray(x)) return [];
  const out: Study[] = [];
  for (const r of x) {
    if (out.length >= MAX_STUDIES) break;
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    if (!isStudyId(o.id) || out.some((s) => s.id === o.id) || !TYPES.includes(o.type as StudyType)) continue;
    const type = o.type as StudyType, d = STUDY_DEFAULT[type];
    const s: Study = { id: o.id, type, period: clamp(o.period, STUDY_PERIOD[type], d.period), color: typeof o.color === "string" && HEX.test(o.color) ? o.color : STUDY_COLORS[out.length % STUDY_COLORS.length] };
    if (type === "ma") s.kind = KINDS.includes(o.kind as StudyMaKind) ? (o.kind as StudyMaKind) : "ema";
    if (type === "bb") s.mult = clamp(o.mult, STUDY_MULT, d.mult ?? 2, false);
    if (o.hidden === true) s.hidden = true;
    out.push(s);
  }
  return out;
}

/** Thêm một bản (khoá trống nhỏ nhất, màu chưa dùng). Đã đủ 6 -> trả lại nguyên danh sách. */
export function addStudy(list: Study[], type: StudyType): Study[] {
  if (list.length >= MAX_STUDIES) return list;
  const id = STUDY_IDS.find((k) => !list.some((s) => s.id === k))!;
  const used = new Set(list.map((s) => s.color.toUpperCase()));
  const color = STUDY_COLORS.find((c) => !used.has(c.toUpperCase())) ?? PLOT_PALETTE[list.length % PLOT_PALETTE.length];
  return sanitizeStudies([...list, { id, type, color, ...STUDY_DEFAULT[type] }]);
}
export function updateStudy(list: Study[], id: StudyId, patch: Partial<Omit<Study, "id" | "type">>): Study[] {
  if (patch.hidden === false) patch = { ...patch, hidden: undefined };
  return sanitizeStudies(list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
}
export const removeStudy = (list: Study[], id: StudyId): Study[] => list.filter((s) => s.id !== id);

const MA_NAME: Record<StudyMaKind, string> = { ema: "EMA", sma: "MA", wma: "WMA" };
/** Tên trên chú giải / tiêu đề pane, VD "EMA 34", "BB 20 · 2", "RSI 21". */
export function studyLabel(s: Study): string {
  switch (s.type) {
    case "ma": return `${MA_NAME[s.kind ?? "ema"]} ${s.period}`;
    case "bb": return `BB ${s.period} · ${String(s.mult ?? 2).replace(".", ",")}`;
    case "rsi": return `RSI ${s.period}`;
    case "cci": return `CCI ${s.period}`;
    case "mfi": return `MFI ${s.period}`;
    case "willr": return `Williams %R ${s.period}`;
    case "atr": return `ATR ${s.period}`;
    case "stoch": return `Stoch ${s.period} · 1 · 3`;
  }
}

export interface StudySeries { lines: { id: string; values: (number | null)[] }[]; levels?: number[]; band?: [number, number] }
/** Tính chuỗi của một bản trên `bars` — cùng hàm với chỉ báo gốc. Stochastic dùng %K làm mượt 1, %D 3 (mặc định của chỉ báo gốc). */
export function computeStudy(s: Study, bars: OhlcvBar[]): StudySeries {
  const close = bars.map((b) => b.close);
  switch (s.type) {
    case "ma": return { lines: [{ id: "line", values: (s.kind === "sma" ? sma : s.kind === "wma" ? wma : ema)(close, s.period) }] };
    case "bb": { const r = bollingerBands(bars, { period: s.period, mult: s.mult ?? 2 }); return { lines: [{ id: "upper", values: r.upper }, { id: "mid", values: r.mid }, { id: "lower", values: r.lower }] }; }
    case "rsi": return { lines: [{ id: "line", values: calculateRSI(bars, s.period).series }], levels: [70, 30], band: [30, 70] };
    case "cci": return { lines: [{ id: "line", values: cci(bars, s.period) }], levels: [100, -100], band: [-100, 100] };
    case "mfi": return { lines: [{ id: "line", values: mfi(bars, s.period) }], levels: [80, 20], band: [20, 80] };
    case "willr": return { lines: [{ id: "line", values: williamsR(bars, s.period) }], levels: [-20, -80], band: [-80, -20] };
    case "atr": return { lines: [{ id: "line", values: atr(bars, s.period) }] };
    case "stoch": { const r = stochastic(bars, { length: s.period, smoothK: 1, smoothD: 3 }); return { lines: [{ id: "k", values: r.k }, { id: "d", values: r.d }], levels: [80, 20], band: [20, 80] }; }
  }
}

/** Giá trị chú giải tại nến `i` ("—" khi chưa đủ dữ liệu). `fmt` = định dạng số của nơi gọi (giá / dao động). */
export function studyValueAt(d: StudySeries, i: number, fmt: (v: number) => string): string {
  const vs = d.lines.map((l) => l.values[i]);
  if (vs.every((v) => v == null)) return "—";
  return vs.map((v) => (v == null ? "—" : fmt(v))).join(" / ");
}
