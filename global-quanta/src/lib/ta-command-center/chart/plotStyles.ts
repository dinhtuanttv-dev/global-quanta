// T-143 (Chart Pro C1, docs/ta-chart-pro/02_KE_HOACH.md) — KIỂU DÁNG từng đường chỉ báo như tab "Style" của TradingView:
// màu, độ dày, kiểu nét, hiện / ẩn. Chỉ là lớp hiển thị chồng lên màu mặc định (TV_STYLE) — không đổi công thức, không chạm
// lớp phủ canvas (Elliott / Wyckoff / Smart Note / Price Action / vùng giá). Không có ghi đè nào -> biểu đồ y như trước.
import { TV_STYLE } from "./indicatorStyle";

export type PlotDash = "solid" | "dashed" | "dotted";
export interface PlotStyle { color?: string; width?: 1 | 2 | 3 | 4; dash?: PlotDash; visible?: boolean }
/** Khoá `lop.duong` (VD "rsi.line", "maSet.ema21") -> ghi đè của người dùng. */
export type PlotStyles = Record<string, PlotStyle>;

export interface PlotSpec { key: string; label: string; color: string; width: 1 | 2 }
const P = (key: string, label: string, color: string, width: 1 | 2 = 1): PlotSpec => ({ key, label, color, width });

/** Các đường có thể chỉnh kiểu, theo lớp (LayerKey). Màu / độ dày mặc định = đúng giá trị đang vẽ hôm nay. */
export const PLOT_SPEC: Record<string, PlotSpec[]> = {
  maSet: [P("ema21", "Đường 1", TV_STYLE.ma.ema21), P("ema50", "Đường 2", TV_STYLE.ma.ema50), P("ema100", "Đường 3", TV_STYLE.ma.ema100), P("ma200", "Đường 4", TV_STYLE.ma.ma200, 2)],
  ichimoku: [P("tenkan", "Tenkan", TV_STYLE.ichimoku.tenkan), P("kijun", "Kijun", TV_STYLE.ichimoku.kijun), P("chikou", "Chikou", TV_STYLE.ichimoku.chikou)],
  bollinger: [P("upper", "Dải trên", TV_STYLE.bb.upper), P("mid", "Đường giữa", TV_STYLE.bb.mid), P("lower", "Dải dưới", TV_STYLE.bb.lower)],
  psar: [P("dots", "Điểm SAR", TV_STYLE.psar)],
  rsi: [P("line", "RSI", TV_STYLE.rsi.line)],
  macd: [P("macd", "MACD", TV_STYLE.macd.macd), P("signal", "Signal", TV_STYLE.macd.signal)],
  adx: [P("adx", "ADX", TV_STYLE.dmi.adx, 2), P("plus", "+DI", TV_STYLE.dmi.plus), P("minus", "−DI", TV_STYLE.dmi.minus)],
  stoch: [P("k", "%K", TV_STYLE.stoch.k), P("d", "%D", TV_STYLE.stoch.d)],
  stochRsi: [P("k", "%K", TV_STYLE.stoch.k), P("d", "%D", TV_STYLE.stoch.d)],
  atr: [P("line", "ATR", TV_STYLE.atr)],
  obv: [P("line", "OBV", TV_STYLE.obv)],
  mfi: [P("line", "MFI", TV_STYLE.mfi.line)],
  cci: [P("line", "CCI", TV_STYLE.cci.line)],
  willr: [P("line", "%R", TV_STYLE.willr.line)],
  volMa: [P("line", "TB khối lượng", TV_STYLE.volMa)],
};

/** Bảng màu nhanh (màu đường dựng sẵn của TradingView) — ô chọn màu tự do vẫn có. */
export const PLOT_PALETTE = ["#2962FF", "#2196F3", "#00BCD4", "#089981", "#43A047", "#8BC34A", "#FFEB3B", "#FF9800", "#FF6D00", "#F23645", "#E91E63", "#F50057",
  "#9C27B0", "#7E57C2", "#673AB7", "#B71C1C", "#787B86", "#FFFFFF"] as const;

const HEX = /^#[0-9a-fA-F]{6}$/;
const KNOWN = new Set(Object.entries(PLOT_SPEC).flatMap(([layer, ps]) => ps.map((p) => `${layer}.${p.key}`)));
export const isPlotKey = (k: string) => KNOWN.has(k);
export const plotSpecOf = (key: string): PlotSpec | undefined => { const [layer, plot] = key.split("."); return PLOT_SPEC[layer]?.find((p) => p.key === plot); };

/** Không tin dữ liệu vào (máy / đám mây): khoá lạ, màu sai dạng, độ dày ngoài 1–4, kiểu nét lạ -> bỏ. Ghi đè rỗng -> bỏ cả khoá. */
export function sanitizePlotStyles(raw: unknown): PlotStyles {
  const out: PlotStyles = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 60)) {
    if (!KNOWN.has(k) || !v || typeof v !== "object") continue;
    const s = v as Record<string, unknown>, o: PlotStyle = {};
    if (typeof s.color === "string" && HEX.test(s.color)) o.color = s.color.toUpperCase();
    if (s.width === 1 || s.width === 2 || s.width === 3 || s.width === 4) o.width = s.width;
    if (s.dash === "solid" || s.dash === "dashed" || s.dash === "dotted") o.dash = s.dash;
    if (typeof s.visible === "boolean") o.visible = s.visible;
    if (Object.keys(o).length) out[k] = o;
  }
  return out;
}

/** Màu thực tế của một đường (ghi đè hoặc mặc định) — chú giải dùng để khớp màu đường. */
export const plotColor = (styles: PlotStyles | null | undefined, key: string, fallback: string) => styles?.[key]?.color ?? fallback;

/** Cập nhật một đường; giá trị trùng mặc định thì bỏ khỏi ghi đè (giữ tài liệu nhỏ, "Đặt lại" = xoá khoá). */
export function patchPlotStyle(styles: PlotStyles, key: string, patch: PlotStyle): PlotStyles {
  const spec = plotSpecOf(key);
  if (!spec) return styles;
  const next: PlotStyle = { ...styles[key], ...patch };
  if (next.color != null && next.color.toUpperCase() === spec.color.toUpperCase()) delete next.color;
  if (next.width === spec.width) delete next.width;
  if (next.dash === "solid") delete next.dash;
  if (next.visible === true) delete next.visible;
  const out = { ...styles };
  if (Object.keys(next).length) out[key] = next; else delete out[key];
  return out;
}

/** Xoá ghi đè của mọi đường thuộc một lớp. */
export function resetLayerStyles(styles: PlotStyles, layer: string): PlotStyles {
  return Object.fromEntries(Object.entries(styles).filter(([k]) => !k.startsWith(`${layer}.`)));
}
