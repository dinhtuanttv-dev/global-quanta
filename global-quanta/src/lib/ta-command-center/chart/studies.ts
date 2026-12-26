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
import { accDist, aroon, donchian, fractals, keltner, linreg, pivotStandard, roc, trix, vwapAnchored, type Anchor } from "../detectors/studiesV2";
import { isIntradayTf, type Timeframe } from "../TimeframeController";

export const MAX_STUDIES = 6;
export const STUDY_IDS = ["st1", "st2", "st3", "st4", "st5", "st6"] as const;
export type StudyId = (typeof STUDY_IDS)[number];
/** T-150 (C6, cờ taStudiesV2): thêm 10 loại — Keltner, Donchian, VWAP, ROC, TRIX, Aroon, A/D, Pivot, hồi quy tuyến tính, Fractals. */
export type StudyType = "ma" | "bb" | "rsi" | "cci" | "mfi" | "willr" | "atr" | "stoch"
  | "keltner" | "donchian" | "vwap" | "roc" | "trix" | "aroon" | "ad" | "pivot" | "linreg" | "fractals";
export const V2_TYPES: StudyType[] = ["keltner", "donchian", "vwap", "roc", "trix", "aroon", "ad", "pivot", "linreg", "fractals"];
export type StudyAnchor = "auto" | Anchor;
export type StudyMaKind = "ema" | "sma" | "wma";
/** `hidden`: 👁 ẩn đường nhưng giữ bản (pane vẫn còn, chú giải mờ) — như TradingView. */
export interface Study { id: StudyId; type: StudyType; period: number; kind?: StudyMaKind; mult?: number; anchor?: StudyAnchor; color: string; hidden?: boolean }

/** Lớp gốc của từng loại (hộp Chỉ báo hiện mục "Bản thêm" ở đúng chỉ báo này). */
export const STUDY_BASE: Partial<Record<StudyType, LayerKey>> = { ma: "maSet", bb: "bollinger", rsi: "rsi", cci: "cci", mfi: "mfi", willr: "willr", atr: "atr", stoch: "stoch" };
export const STUDY_OF_LAYER: Partial<Record<LayerKey, StudyType>> = Object.fromEntries(Object.entries(STUDY_BASE).map(([t, l]) => [l, t])) as Partial<Record<LayerKey, StudyType>>;
/** Tham số mặc định của bản mới (MA mới = EMA 34 để khác bốn đường sẵn có). */
export const STUDY_DEFAULT: Record<StudyType, Omit<Study, "id" | "type" | "color">> = {
  ma: { period: 34, kind: "ema" }, bb: { period: 20, mult: 2 }, rsi: { period: 21 }, cci: { period: 20 }, mfi: { period: 14 }, willr: { period: 14 }, atr: { period: 14 }, stoch: { period: 14 },
  // C6: mặc định của chỉ báo dựng sẵn TradingView.
  keltner: { period: 20, mult: 2 }, donchian: { period: 20 }, vwap: { period: 1, anchor: "auto" }, roc: { period: 9 }, trix: { period: 18 }, aroon: { period: 14 },
  ad: { period: 1 }, pivot: { period: 1, anchor: "auto" }, linreg: { period: 25 }, fractals: { period: 2 },
};
/** Miền chu kỳ — giống hệt phía Gateway (backend/src/market/watchlists/userWorkspace.js sanitizeStudies). */
export const STUDY_PERIOD: Record<StudyType, [number, number]> = { ma: [2, 500], bb: [2, 200], rsi: [2, 100], cci: [2, 200], mfi: [2, 100], willr: [2, 200], atr: [2, 100], stoch: [2, 100],
  keltner: [2, 200], donchian: [2, 200], vwap: [1, 1], roc: [1, 200], trix: [2, 100], aroon: [2, 100], ad: [1, 1], pivot: [1, 1], linreg: [2, 500], fractals: [2, 5] };
/** Loại không có chu kỳ (ô chu kỳ ẩn) và loại có neo kỳ. */
export const NO_PERIOD: StudyType[] = ["vwap", "ad", "pivot"];
export const HAS_ANCHOR: StudyType[] = ["vwap", "pivot"];
const ANCHORS: StudyAnchor[] = ["auto", "D", "W", "M", "Y"];
/** Tên + mô tả + từ khoá tìm (hộp Chỉ báo) của 10 loại C6. */
export const V2_INFO: Record<string, { name: string; desc: string; kw: string }> = {
  keltner: { name: "Kênh Keltner", desc: "EMA 20 ± 2 × ATR 10", kw: "keltner channel kenh" },
  donchian: { name: "Kênh Donchian", desc: "Cao nhất / thấp nhất 20 nến", kw: "donchian channel kenh breakout turtle" },
  vwap: { name: "VWAP", desc: "Giá trung bình theo khối lượng, đặt lại mỗi phiên (khung ngày: mỗi tuần)", kw: "vwap volume weighted average price phien" },
  roc: { name: "ROC", desc: "Tốc độ thay đổi giá 9 nến (%)", kw: "roc rate of change toc do momentum" },
  trix: { name: "TRIX", desc: "Động lượng EMA ba lần 18 (trên log giá)", kw: "trix triple exponential" },
  aroon: { name: "Aroon", desc: "Số nến kể từ đỉnh / đáy 14 nến (lên / xuống)", kw: "aroon up down xu huong" },
  ad: { name: "Tích luỹ / Phân phối (A/D)", desc: "Cộng dồn vị trí đóng cửa trong biên độ × khối lượng", kw: "ad accumulation distribution tich luy phan phoi" },
  pivot: { name: "Pivot chuẩn", desc: "P, R1–R3, S1–S3 từ kỳ trước (khung ngày: theo tháng)", kw: "pivot points standard floor ho tro khang cu" },
  linreg: { name: "Hồi quy tuyến tính (LSMA)", desc: "Đường bình phương nhỏ nhất 25 nến", kw: "linear regression lsma hoi quy tuyen tinh" },
  fractals: { name: "Fractals Williams", desc: "Đỉnh / đáy fractal 2 nến mỗi bên (xác nhận sau 2 nến)", kw: "fractals williams dinh day" },
};
export const STUDY_MULT: [number, number] = [0.5, 5];
const TYPES = Object.keys(STUDY_DEFAULT) as StudyType[];
const KINDS: StudyMaKind[] = ["ema", "sma", "wma"];
const HEX = /^#[0-9a-fA-F]{6}$/;
/** Màu bản mới: lần lượt theo bảng màu, bỏ màu đã dùng. */
const STUDY_COLORS = ["#FF9800", "#E91E63", "#00BCD4", "#8BC34A", "#7E57C2", "#FFEB3B", "#2962FF", "#F23645"];

const OVERLAY: StudyType[] = ["ma", "bb", "keltner", "donchian", "vwap", "pivot", "linreg", "fractals"];
export const isPaneStudy = (t: StudyType) => !OVERLAY.includes(t);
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
    if (type === "bb" || type === "keltner") s.mult = clamp(o.mult, STUDY_MULT, d.mult ?? 2, false);
    if (HAS_ANCHOR.includes(type)) s.anchor = ANCHORS.includes(o.anchor as StudyAnchor) ? (o.anchor as StudyAnchor) : "auto";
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
    case "keltner": return `KC ${s.period} · ${String(s.mult ?? 2).replace(".", ",")}`;
    case "donchian": return `DC ${s.period}`;
    case "vwap": return `VWAP${s.anchor && s.anchor !== "auto" ? ` · ${ANCHOR_NAME[s.anchor]}` : ""}`;
    case "roc": return `ROC ${s.period}`;
    case "trix": return `TRIX ${s.period}`;
    case "aroon": return `Aroon ${s.period}`;
    case "ad": return "A/D";
    case "pivot": return `Pivot${s.anchor && s.anchor !== "auto" ? ` · ${ANCHOR_NAME[s.anchor]}` : ""}`;
    case "linreg": return `LSMA ${s.period}`;
    case "fractals": return `Fractals ${s.period}`;
  }
}

export const ANCHOR_NAME: Record<StudyAnchor, string> = { auto: "Tự động", D: "Phiên", W: "Tuần", M: "Tháng", Y: "Năm" };
/** Neo "Tự động" theo khung. Pivot — như Pivot Points Standard của TradingView: ≤ 15 phút: phiên, 1H: tuần, D: tháng, W/M: năm.
 *  VWAP — quy ước của dự án (VWAP TradingView mặc định neo Phiên, vô nghĩa trên khung ngày): trong ngày: phiên, D: tuần, W: tháng, M: năm. */
export function resolveAnchor(s: Study, tf: Timeframe): Anchor {
  if (s.anchor && s.anchor !== "auto") return s.anchor;
  if (s.type === "pivot") return isIntradayTf(tf) ? (tf === "1H" || tf === "4H" ? "W" : "D") : tf === "D" ? "M" : "Y";
  if (isIntradayTf(tf)) return "D";
  return tf === "D" ? "W" : tf === "W" ? "M" : "Y";
}
export interface StudySeries { lines: { id: string; values: (number | null)[]; style?: "dashed" | "dots"; color?: string }[]; levels?: number[]; band?: [number, number]; format?: "price" | "volume" }
/** Tính chuỗi của một bản trên `bars` — cùng hàm với chỉ báo gốc. Stochastic dùng %K làm mượt 1, %D 3 (mặc định của chỉ báo gốc). */
export function computeStudy(s: Study, bars: OhlcvBar[], tf: Timeframe = "D"): StudySeries {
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
    case "keltner": { const r = keltner(bars, s.period, s.mult ?? 2); return { lines: [{ id: "upper", values: r.upper }, { id: "mid", values: r.mid, style: "dashed" }, { id: "lower", values: r.lower }] }; }
    case "donchian": { const r = donchian(bars, s.period); return { lines: [{ id: "upper", values: r.upper }, { id: "mid", values: r.mid, style: "dashed" }, { id: "lower", values: r.lower }] }; }
    case "vwap": return { lines: [{ id: "line", values: vwapAnchored(bars, resolveAnchor(s, tf)) }] };
    case "roc": return { lines: [{ id: "line", values: roc(bars, s.period) }], levels: [0] };
    case "trix": return { lines: [{ id: "line", values: trix(bars, s.period) }], levels: [0] };
    case "aroon": { const r = aroon(bars, s.period); return { lines: [{ id: "up", values: r.up }, { id: "down", values: r.down, color: "#2962FF" }] }; }
    case "ad": return { lines: [{ id: "line", values: accDist(bars) }], format: "volume" };
    case "pivot": { const r = pivotStandard(bars, resolveAnchor(s, tf));
      return { lines: (["r3", "r2", "r1", "p", "s1", "s2", "s3"] as const).map((k) => ({ id: k, values: r[k], style: k === "p" ? undefined : "dashed" as const, color: k === "p" ? undefined : k.startsWith("r") ? "#F23645" : "#089981" })) }; }
    case "linreg": return { lines: [{ id: "line", values: linreg(bars, s.period) }] };
    case "fractals": { const r = fractals(bars, s.period); return { lines: [{ id: "up", values: r.up, style: "dots" }, { id: "down", values: r.down, style: "dots", color: "#089981" }] }; }
  }
}

/** Giá trị chú giải tại nến `i` ("—" khi chưa đủ dữ liệu). `fmt` = định dạng số của nơi gọi (giá / dao động). */
export function studyValueAt(d: StudySeries, i: number, fmt: (v: number) => string): string {
  const vs = d.lines.map((l) => l.values[i]);
  if (vs.every((v) => v == null)) return "—";
  return vs.map((v) => (v == null ? "—" : fmt(v))).join(" / ");
}
