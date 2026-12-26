// T-248 — thuộc tính mở rộng của hình vẽ: `style` (màu, độ dày, kiểu nét, cỡ chữ…) và `params` (tham số riêng của công cụ: mức Fibonacci,
// vốn, rủi ro…). Là TÚI KHOÁ NHỎ có kiểm dạng, không liệt kê từng khoá: công cụ mới thêm khoá mới mà không cần đổi máy chủ.
// Luật giống hệt sanitizeProps ở backend/src/market/watchlists/userChartState.js (có test đối chiếu).
export type PropScalar = string | number | boolean;
export type PropValue = PropScalar | (PropScalar | Record<string, PropScalar>)[];
export type DrawProps = Record<string, PropValue>;

export const MAX_PROP_KEYS = 32, MAX_PROP_ITEMS = 32, MAX_PROP_TEXT = 120;
const KEY_RE = /^[a-z][A-Za-z0-9]{0,23}$/;
const TF_RE = /^[0-9A-Za-z]{1,8}$/;

const scalar = (v: unknown): PropScalar | undefined =>
  typeof v === "boolean" ? v : typeof v === "number" ? (Number.isFinite(v) ? v : undefined) : typeof v === "string" ? v.slice(0, MAX_PROP_TEXT) : undefined;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
function flat(raw: Record<string, unknown>): Record<string, PropScalar> | undefined {
  const out: Record<string, PropScalar> = {};
  for (const [k, v] of Object.entries(raw).slice(0, 8)) { const s = scalar(v); if (KEY_RE.test(k) && s !== undefined) out[k] = s; }
  return Object.keys(out).length ? out : undefined;
}

/** Giữ khoá / giá trị đúng dạng; không còn gì -> undefined (không ghi túi rỗng). */
export function sanitizeProps(raw: unknown): DrawProps | undefined {
  if (!isObject(raw)) return undefined;
  const out: DrawProps = {};
  for (const [k, v] of Object.entries(raw).slice(0, MAX_PROP_KEYS)) {
    if (!KEY_RE.test(k)) continue;
    if (Array.isArray(v)) {
      const items = v.slice(0, MAX_PROP_ITEMS).map((x) => (isObject(x) ? flat(x) : scalar(x))).filter((x): x is PropScalar | Record<string, PropScalar> => x !== undefined);
      if (items.length) out[k] = items;
    } else { const s = scalar(v); if (s !== undefined) out[k] = s; }
  }
  return Object.keys(out).length ? out : undefined;
}

/** Khung thời gian được hiện hình (VD ["D","W"]); không có = mọi khung. Danh sách rỗng sau khi lọc = không có. */
export function sanitizeTfs(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out = [...new Set(raw.filter((t): t is string => typeof t === "string" && TF_RE.test(t)))].slice(0, 16);
  return out.length ? out : undefined;
}

export interface ExtraMeta { style?: DrawProps; params?: DrawProps; z?: number; tf?: string[] }
/** Phần mở rộng hợp lệ của một hình (chỉ gồm khoá có giá trị). */
export function extraMeta(p: ExtraMeta): ExtraMeta {
  const style = sanitizeProps(p.style), params = sanitizeProps(p.params), tf = sanitizeTfs(p.tf);
  return { ...(style ? { style } : {}), ...(params ? { params } : {}), ...(typeof p.z === "number" && Number.isFinite(p.z) ? { z: p.z } : {}), ...(tf ? { tf } : {}) };
}
