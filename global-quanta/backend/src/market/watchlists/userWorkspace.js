// Super Chart SC1 — BỐ CỤC tab TA VN-Index theo TÀI KHOẢN (anh duyệt 24/10/2026, lựa chọn 3): preset, lớp đang bật, bảng chi tiết,
// dock, tỷ lệ pane… Tách hẳn khỏi hình vẽ (market_user_chart_state, theo mã) — chỉ là sở thích hiển thị, không chứa dữ liệu phân tích.
// Bảng chỉ ở kho cục bộ Railway (localFirstStore.isLocalOnlyTable). Không tin dữ liệu vào: chỉ nhận khoá / kiểu đã biết, ≤ 8KB.
import { assertBaseRevision, nextRevision } from "./revision.js";

export const WORKSPACE_TABLE = "market_user_workspace";
export const WORKSPACE_SCHEMA = 1;
const MAX_BYTES = 8 * 1024;
const KEY_RE = /^[a-zA-Z][a-zA-Z0-9]{1,23}$/;
const ENUMS = {
  preset: new Set(["clean", "priceVolume", "structure", "momentum", "elliott", "manual", "mine", "custom"]),
  inspectorTab: new Set(["overview", "objects", "notes"]),
  dockTab: new Set(["structure", "elliott", "methods", "flow", "indicators", "priceaction", "backtest", "time", "log"]),
  layout: new Set(["workspace", "classic"]),
  structureMode: new Set(["overview", "trade", "deep"]),
  elliottProMode: new Set(["compact", "chart", "deep"]),
};

// R5: tham số chỉ báo — miền giống hệt frontend (workspace/indicatorSettings.ts). Ngày neo AVWAP lưu theo mã (≤ 30 mã).
const IND_LIMITS = {
  rsi: { period: [2, 100, 14], upper: [51, 95, 70], lower: [5, 49, 30] },
  macd: { fast: [2, 50, 12], slow: [3, 200, 26], signal: [2, 50, 9] },
  adx: { period: [2, 100, 14], threshold: [10, 60, 25] },
  vprofile: { bars: [20, 500, 60] },
  bollinger: { period: [5, 100, 20], mult: [0.5, 5, 2] },
  supertrend: { period: [2, 100, 10], mult: [0.5, 10, 3] },
  // TA-T5 (28/11): 4 đường MA (chu kỳ + kiểu), Stochastic, Stoch RSI, ATR, MFI — mặc định = chỉ báo dựng sẵn TradingView.
  ma: { p1: [2, 400, 21], p2: [2, 400, 50], p3: [2, 400, 100], p4: [2, 400, 200] },
  stoch: { length: [2, 100, 14], smoothK: [1, 20, 1], smoothD: [1, 20, 3], upper: [51, 95, 80], lower: [5, 49, 20] },
  stochRsi: { rsiLength: [2, 100, 14], stochLength: [2, 100, 14], smoothK: [1, 20, 3], smoothD: [1, 20, 3] },
  atr: { period: [1, 100, 14] },
  mfi: { period: [2, 100, 14], upper: [51, 95, 80], lower: [5, 49, 20] },
  // Pha B (03/12/2026): TB khối lượng, Ichimoku, Parabolic SAR, CCI, Williams %R — bố cục cũ chưa có -> mặc định.
  volMa: { period: [2, 200, 20] },
  ichimoku: { tenkan: [2, 100, 9], kijun: [2, 200, 26], senkouB: [2, 300, 52], shift: [1, 100, 26] },
  psar: { step: [0.001, 0.2, 0.02], max: [0.05, 1, 0.2] },
  cci: { period: [2, 200, 20] },
  willr: { period: [2, 200, 14] },
};
/** Hệ số cho phép một chữ số thập phân. */
const IND_DECIMAL = new Set(["mult"]);
/** Ba chữ số thập phân (bước / tối đa PSAR). */
const IND_DEC3 = new Set(["step", "max"]);
const roundField = (f, v) => (IND_DEC3.has(f) ? Math.round(v * 1000) / 1000 : IND_DECIMAL.has(f) ? Math.round(v * 10) / 10 : Math.round(v));
const IND_ENUMS = { rsi: { method: ["wilder", "cutler"] }, vprofile: { method: ["triangular", "uniform"] },
  // phần tử đầu = mặc định khi giá trị lạ (đường 4 mặc định SMA = MA 200).
  // Pha B: thêm WMA.
  ma: { t1: ["ema", "sma", "wma"], t2: ["ema", "sma", "wma"], t3: ["ema", "sma", "wma"], t4: ["sma", "ema", "wma"] } };
const DATE_RE = /^\d{4}-\d{2}-\d{2}(T[0-9:.+Z-]{4,20})?$/;
const TICKER_RE = /^[A-Z0-9]{2,12}$/;

export function sanitizeIndicators(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out = {};
  for (const [sec, fields] of Object.entries(IND_LIMITS)) {
    const src = raw[sec] && typeof raw[sec] === "object" ? raw[sec] : {};
    out[sec] = {};
    for (const [f, [lo, hi, d]] of Object.entries(fields)) out[sec][f] = Number.isFinite(Number(src[f])) ? Math.min(hi, Math.max(lo, roundField(f, Number(src[f])))) : d;
    for (const [f, allowed] of Object.entries(IND_ENUMS[sec] ?? {})) out[sec][f] = allowed.includes(src[f]) ? src[f] : allowed[0];
  }
  if (out.macd.fast >= out.macd.slow) { out.macd.fast = 12; out.macd.slow = 26; }
  if (out.psar.max < out.psar.step) out.psar = { step: 0.02, max: 0.2 };
  const anchors = raw.avwap?.anchors && typeof raw.avwap.anchors === "object" ? Object.entries(raw.avwap.anchors) : [];
  out.avwap = { anchors: {} };
  for (const [t, d] of anchors.slice(-30)) if (TICKER_RE.test(t) && typeof d === "string" && DATE_RE.test(d)) out.avwap.anchors[t] = d;
  return out;
}

// T-143 (Chart Pro C1): kiểu dáng từng đường chỉ báo — khoá "lop.duong" như frontend (chart/plotStyles.ts), màu #RRGGBB,
// độ dày 1–4, nét solid / dashed / dotted, hiện / ẩn. Khoá lạ / giá trị sai bị bỏ; tối đa 60 khoá.
const PLOT_KEY_RE = /^(maSet|ichimoku|bollinger|psar|rsi|macd|adx|stoch|stochRsi|atr|obv|mfi|cci|willr|volMa)\.[a-zA-Z0-9]{1,12}$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
export function sanitizePlotStyles(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out = {};
  for (const [k, v] of Object.entries(raw).slice(0, 60)) {
    if (!PLOT_KEY_RE.test(k) || !v || typeof v !== "object" || Array.isArray(v)) continue;
    const o = {};
    if (typeof v.color === "string" && HEX_RE.test(v.color)) o.color = v.color.toUpperCase();
    if ([1, 2, 3, 4].includes(v.width)) o.width = v.width;
    if (["solid", "dashed", "dotted"].includes(v.dash)) o.dash = v.dash;
    if (typeof v.visible === "boolean") o.visible = v.visible;
    if (Object.keys(o).length) out[k] = o;
  }
  return out;
}

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

const bool = (v) => (typeof v === "boolean" ? v : undefined);
const num = (v, lo, hi) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : undefined);

/** Chuẩn hoá tài liệu bố cục: khoá lạ bị bỏ, giá trị ngoài miền bị bỏ / kẹp. */
export function sanitizeWorkspace(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw badRequest("Thiếu dữ liệu bố cục.");
  const out = { schemaVersion: WORKSPACE_SCHEMA };
  for (const [k, set] of Object.entries(ENUMS)) if (set.has(raw[k])) out[k] = raw[k];
  for (const k of ["inspectorOpen", "dockOpen", "magnet"]) { const b = bool(raw[k]); if (b !== undefined) out[k] = b; }
  const h = num(raw.dockHeight, 160, 1200); if (h !== undefined) out.dockHeight = Math.round(h);
  for (const key of ["layers", "mine"]) {
    const src = raw[key];
    if (!src || typeof src !== "object" || Array.isArray(src)) continue;
    out[key] = {};
    for (const [k, v] of Object.entries(src).slice(0, 40)) if (KEY_RE.test(k) && typeof v === "boolean") out[key][k] = v;
  }
  if (raw.paneStretch && typeof raw.paneStretch === "object" && !Array.isArray(raw.paneStretch)) {
    out.paneStretch = {};
    for (const [k, v] of Object.entries(raw.paneStretch).slice(0, 8)) { const x = num(v, 0.02, 1); if (KEY_RE.test(k) && x !== undefined) out.paneStretch[k] = Math.round(x * 1000) / 1000; }
  }
  const ind = sanitizeIndicators(raw.indicators);
  if (ind) out.indicators = ind;
  const ps = sanitizePlotStyles(raw.plotStyles);
  if (ps) out.plotStyles = ps;
  // T-145 (Chart Pro C3): thứ tự pane + pane thu gọn — danh sách loại pane (khoá ngắn), không trùng, ≤ 16.
  for (const k of ["paneOrder", "paneCollapsed"]) {
    if (Array.isArray(raw[k])) out[k] = [...new Set(raw[k].filter((x) => typeof x === "string" && KEY_RE.test(x)))].slice(0, 16);
  }
  const studies = sanitizeStudies(raw.studies);
  if (studies) out.studies = studies;
  if (Buffer.byteLength(JSON.stringify(out)) > MAX_BYTES) throw badRequest("Bố cục quá lớn (tối đa 8KB).");
  return out;
}

// T-147 (Chart Pro C4): "bản thêm" của chỉ báo — giống hệt src/lib/ta-command-center/chart/studies.ts sanitizeStudies.
const STUDY_IDS = ["st1", "st2", "st3", "st4", "st5", "st6"];
// T-150 (C6): thêm 10 loại (Keltner, Donchian, VWAP, ROC, TRIX, Aroon, A/D, Pivot, LSMA, Fractals); VWAP / Pivot có neo kỳ.
const STUDY_PERIOD = { ma: [2, 500], bb: [2, 200], rsi: [2, 100], cci: [2, 200], mfi: [2, 100], willr: [2, 200], atr: [2, 100], stoch: [2, 100],
  keltner: [2, 200], donchian: [2, 200], vwap: [1, 1], roc: [1, 200], trix: [2, 100], aroon: [2, 100], ad: [1, 1], pivot: [1, 1], linreg: [2, 500], fractals: [2, 5] };
const STUDY_DEF = { ma: 34, bb: 20, rsi: 21, cci: 20, mfi: 14, willr: 14, atr: 14, stoch: 14,
  keltner: 20, donchian: 20, vwap: 1, roc: 9, trix: 18, aroon: 14, ad: 1, pivot: 1, linreg: 25, fractals: 2 };
const STUDY_ANCHORS = ["auto", "D", "W", "M", "Y"];
const STUDY_COLORS = ["#FF9800", "#E91E63", "#00BCD4", "#8BC34A", "#7E57C2", "#FFEB3B", "#2962FF", "#F23645"];
export function sanitizeStudies(x) {
  if (!Array.isArray(x)) return undefined;
  const out = [];
  for (const o of x) {
    if (out.length >= 6) break;
    if (!o || typeof o !== "object" || !STUDY_IDS.includes(o.id) || out.some((s) => s.id === o.id) || typeof o.type !== "string" || !Object.hasOwn(STUDY_PERIOD, o.type)) continue;
    const [lo, hi] = STUDY_PERIOD[o.type];
    const p = typeof o.period === "number" && Number.isFinite(o.period) ? o.period : STUDY_DEF[o.type];
    const s = { id: o.id, type: o.type, period: Math.round(Math.min(hi, Math.max(lo, p))), color: typeof o.color === "string" && /^#[0-9a-fA-F]{6}$/.test(o.color) ? o.color : STUDY_COLORS[out.length % STUDY_COLORS.length] };
    if (o.type === "ma") s.kind = ["ema", "sma", "wma"].includes(o.kind) ? o.kind : "ema";
    if (o.type === "bb" || o.type === "keltner") { const m = typeof o.mult === "number" && Number.isFinite(o.mult) ? o.mult : 2; s.mult = Math.round(Math.min(5, Math.max(0.5, m)) * 100) / 100; }
    if (o.type === "vwap" || o.type === "pivot") s.anchor = STUDY_ANCHORS.includes(o.anchor) ? o.anchor : "auto";
    if (o.hidden === true) s.hidden = true;
    out.push(s);
  }
  return out;
}

export async function getUserWorkspace(store, userId) {
  const rows = await store.selectRows(WORKSPACE_TABLE, { eq: { user_id: userId }, limit: 1 });
  const r = rows[0];
  return { workspace: r?.doc ?? null, updatedAt: r?.updated_at ?? null };
}

export async function saveUserWorkspace(store, userId, body, now = new Date()) {
  const doc = sanitizeWorkspace(body?.workspace ?? body);
  const current = await getUserWorkspace(store, userId);
  assertBaseRevision(body, current);
  const updatedAt = nextRevision(now, current.updatedAt);
  await store.upsertRows(WORKSPACE_TABLE, [{ user_id: userId, doc, updated_at: updatedAt }], "user_id");
  return { workspace: doc, updatedAt };
}
