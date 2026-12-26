// Hình vẽ tay trên biểu đồ TA VN-Index theo TÀI KHOẢN + MÃ (đồng bộ mọi máy đã đăng nhập).
// Gateway xác thực phiên Supabase rồi đọc/ghi market_user_chart_state bằng service_role; trình duyệt không truy cập bảng.

import { assertBaseRevision, nextRevision } from "./revision.js";
export const CHART_STATE_TABLE = "market_user_chart_state";
// T-248: 100 -> 500 hình, 64 -> 256 KB mỗi mã; giao diện đọc mức này qua `limits` (máy chủ cũ không gửi -> giao diện dùng 100 / 64 KB).
export const MAX_PRIMITIVES = 500;
export const MAX_BYTES = 256 * 1024;
export const CHART_LIMITS = Object.freeze({ primitives: MAX_PRIMITIVES, bytes: MAX_BYTES });
const SYMBOL_RE = /^[A-Z][A-Z0-9]{2,9}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}/;
const TOOLS = new Set(["rectangle", "trendline", "fibonacci", "elliott", "fibTimeZone", "avwap", "shape"]);
// TA-T6a (28/11): kiểu hình chung — giống hệt SHAPE_SPEC phía giao diện (src/lib/ta-command-center/drawing/shapes.ts; có test đối chiếu).
// TA-T6b (28/11): + mẫu hình giá, sóng Elliott, chu kỳ, cọ vẽ, mũi tên, hình học.
export const SHAPE_KINDS = new Set(["hline", "hray", "vline", "ray", "extended", "channel", "priceRange", "dateRange", "measure", "long", "short", "text", "arrow",
  "xabcd", "cypher", "headShoulders", "abcd", "trianglePattern", "threeDrives", "impulse", "correction", "triangleE", "wxy", "wxyxz",
  "cyclicLines", "timeCycles", "sineLine", "brush", "highlighter", "arrowMarker", "arrowUp", "arrowDown",
  "rotatedRect", "path", "circle", "ellipse", "polyline", "triangleShape", "arc", "curve", "doubleCurve"]);
/** Kiểu hình mà giao diện TRƯỚC T-248 vẽ được (bản đó không gửi `kinds`). Kiểu mới thêm vào SHAPE_KINDS phải loại ra ở đây. */
const OLD_CLIENT_KINDS = new Set([...SHAPE_KINDS].filter((k) => k !== "vline")); // vline: có từ T-249
const MAX_SHAPE_POINTS = 400;
// Ngày (D) hoặc thời điểm ISO (khung intraday, VD 2026-10-02T10:15:00+07:00) — giữ nguyên giờ phút.
const ISO_RE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$/;

// T-248: kiểu hình chỉ cần TÊN đúng dạng. Trước đây kiểu ngoài danh sách bị bỏ âm thầm nên thêm công cụ nào cũng phải đưa máy chủ lên trước,
// và một tab cũ lưu lại là mất hình của bản mới. SHAPE_KINDS còn dùng để đối chiếu danh sách với giao diện.
const KIND_RE = /^[a-z][A-Za-z0-9]{1,31}$/;
// Kiểu dáng / tham số: túi khoá nhỏ có kiểm dạng — luật giống hệt src/lib/ta-command-center/drawing/props.ts (có test đối chiếu).
const KEY_RE = /^[a-z][A-Za-z0-9]{0,23}$/;
const TF_RE = /^[0-9A-Za-z]{1,8}$/;
const scalar = (v) => (typeof v === "boolean" ? v : typeof v === "number" ? (Number.isFinite(v) ? v : undefined) : typeof v === "string" ? v.slice(0, 120) : undefined);
const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const flat = (raw) => {
  const out = {};
  for (const [k, v] of Object.entries(raw).slice(0, 8)) { const s = scalar(v); if (KEY_RE.test(k) && s !== undefined) out[k] = s; }
  return Object.keys(out).length ? out : undefined;
};
export function sanitizeProps(raw) {
  if (!isObject(raw)) return undefined;
  const out = {};
  for (const [k, v] of Object.entries(raw).slice(0, 32)) {
    if (!KEY_RE.test(k)) continue;
    if (Array.isArray(v)) {
      const items = v.slice(0, 32).map((x) => (isObject(x) ? flat(x) : scalar(x))).filter((x) => x !== undefined);
      if (items.length) out[k] = items;
    } else { const s = scalar(v); if (s !== undefined) out[k] = s; }
  }
  return Object.keys(out).length ? out : undefined;
}
function extraMeta(p) {
  const style = sanitizeProps(p.style), params = sanitizeProps(p.params);
  const tf = Array.isArray(p.tf) ? [...new Set(p.tf.filter((t) => typeof t === "string" && TF_RE.test(t)))].slice(0, 16) : [];
  return { ...(style ? { style } : {}), ...(params ? { params } : {}), ...(typeof p.z === "number" && Number.isFinite(p.z) ? { z: p.z } : {}), ...(tf.length ? { tf } : {}) };
}

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

export function normalizeChartSymbol(raw) {
  const s = String(raw ?? "").trim().toUpperCase();
  if (!SYMBOL_RE.test(s)) throw badRequest("symbol không hợp lệ.");
  return s;
}

const point = (p) => p && typeof p === "object" && typeof p.date === "string" && DATE_RE.test(p.date) && Number.isFinite(Number(p.price))
  ? { date: ISO_RE.test(p.date) ? p.date : p.date.slice(0, 10), price: Number(p.price), ...(typeof p.f === "number" && p.f > 0 && p.f < 1 ? { f: Math.round(p.f * 1000) / 1000 } : {}) } : null;

// T-248: quá mức thì TỪ CHỐI (giao diện báo lý do, hình còn trên máy); trước đây cắt từ hình thứ 101 nên mất đúng những hình vừa vẽ.
const assertCount = (list) => { if (list.length > MAX_PRIMITIVES) throw badRequest(`Quá nhiều hình vẽ (tối đa ${MAX_PRIMITIVES} hình/mã).`); };
const assertBytes = (list) => { if (Buffer.byteLength(JSON.stringify(list)) > MAX_BYTES) throw badRequest(`Dữ liệu hình vẽ quá lớn (tối đa ${MAX_BYTES / 1024}KB/mã).`); };
const assertLimits = (list) => { assertCount(list); assertBytes(list); };

/** Kiểm tra + chuẩn hoá danh sách hình vẽ (không tin dữ liệu đầu vào). */
export function sanitizeChartPrimitives(raw) {
  if (!Array.isArray(raw)) throw badRequest("primitives phải là mảng.");
  assertCount(raw);
  const out = [];
  for (const p of raw) {
    if (!p || typeof p !== "object" || !TOOLS.has(p.toolType)) continue;
    const id = String(p.id ?? "").slice(0, 60);
    if (!id) continue;
    const createdAt = Number.isFinite(Number(p.createdAt)) ? Number(p.createdAt) : Date.now();
    // Super Chart SC3: thuộc tính quản lý đối tượng (tên, ẩn, khoá) — tuỳ chọn, chỉ giữ khi đúng kiểu.
    const meta = {
      ...(typeof p.name === "string" && p.name.trim() ? { name: p.name.trim().slice(0, 40) } : {}),
      ...(p.hidden === true ? { hidden: true } : {}), ...(p.locked === true ? { locked: true } : {}), ...extraMeta(p),
    };
    if (p.toolType === "elliott") {
      const pts = Array.isArray(p.points) ? p.points.map(point) : [];
      if (pts.length !== 6 || pts.some((x) => !x)) continue;
      const labels = Array.isArray(p.labels) ? p.labels.slice(0, 6).map((l) => String(l).slice(0, 4)) : ["0", "1", "2", "3", "4", "5"];
      const violations = Array.isArray(p.violations) ? p.violations.slice(0, 5).map((v) => String(v).slice(0, 160)) : [];
      out.push({ id, toolType: "elliott", points: pts, labels, violations, createdAt, ...meta });
    } else if (p.toolType === "shape") {
      if (typeof p.kind !== "string" || !KIND_RE.test(p.kind)) continue;
      const pts = Array.isArray(p.points) ? p.points.slice(0, MAX_SHAPE_POINTS).map(point) : [];
      if (!pts.length || pts.some((x) => !x)) continue;
      const text = typeof p.text === "string" && p.text.trim() ? { text: p.text.trim().slice(0, 1000) } : {};
      out.push({ id, toolType: "shape", kind: p.kind, points: pts, ...text, createdAt, ...meta });
    } else if (p.toolType === "fibTimeZone" || p.toolType === "avwap") {
      const anchor = point(p.anchor);
      if (anchor) out.push({ id, toolType: p.toolType, anchor, createdAt, ...meta });
    } else {
      const p1 = point(p.p1);
      const p2 = point(p.p2);
      if (!p1 || !p2) continue;
      const item = { id, toolType: p.toolType, p1, p2, createdAt, ...meta };
      if (p.toolType === "fibonacci") {
        item.levels = (Array.isArray(p.levels) ? p.levels : [])
          .slice(0, 24)
          .map((l) => ({ ratio: Number(l?.ratio), price: Number(l?.price) }))
          .filter((l) => Number.isFinite(l.ratio) && Number.isFinite(l.price));
      }
      out.push(item);
    }
  }
  assertBytes(out);
  return out;
}

export async function getUserChartState(store, userId, symbol) {
  const rows = await store.selectRows(CHART_STATE_TABLE, { select: "primitives,updated_at", eq: { user_id: userId, symbol }, limit: 1 });
  const r = rows[0];
  return { symbol, primitives: r?.primitives ?? [], updatedAt: r?.updated_at ?? null, limits: CHART_LIMITS };
}

const EXTRA_KEYS = ["style", "params", "z", "tf"];
const samePoints = (a, b) => a.length === b.length && a.every((p, i) => p.date === b[i].date && p.price === b[i].price);
/** T-256: cách bản T-247 (578b303c) gọn nét cọ: gộp theo ngày, mất `f`. Nét nó gửi trả khớp đúng kết quả này = chưa hề bị sửa. */
export function legacyCompact(pts) {
  const price = (v) => { const a = Math.abs(v), k = a >= 10_000 ? 1 : a >= 1 ? 100 : 1e6; return Math.round(v * k) / k; }, out = [];
  for (let i = 0; i < pts.length;) {
    let j = i, hi = i, lo = i;
    while (j + 1 < pts.length && pts[j + 1].date === pts[i].date) { j++; if (pts[j].price > pts[hi].price) hi = j; if (pts[j].price < pts[lo].price) lo = j; }
    for (const k of [...new Set([i, hi, lo, j])].sort((a, b) => a - b)) {
      const p = { date: pts[k].date, price: price(pts[k].price) }, prev = out[out.length - 1];
      if (!prev || prev.date !== p.date || prev.price !== p.price) out.push(p);
    }
    i = j + 1;
  }
  return out;
}
/**
 * T-248: giao diện cũ hơn (tab mở từ trước, máy chưa tải bản mới) không vẽ được kiểu hình mới nên không gửi trả -> trước đây lần lưu đó xoá hẳn hình.
 * Giữ lại hình đang lưu có kiểu nằm NGOÀI danh sách máy khách khai (`kinds`); kiểu nằm trong danh sách mà vắng mặt = người dùng đã xoá.
 * Giao diện trước T-248 (không khai) còn bỏ mất màu, kiểu nét và vị trí trong nến của nét cọ: trả lại khi hình đó không bị dời.
 */
export function keepUnknownShapes(incoming, stored, kinds) {
  const declared = Array.isArray(kinds), known = declared ? new Set(kinds.filter((k) => typeof k === "string").slice(0, 400)) : OLD_CLIENT_KINDS;
  const before = new Map((Array.isArray(stored) ? stored : []).map((p) => [p?.id, p])), ids = new Set(incoming.map((p) => p.id));
  const list = declared ? incoming : incoming.map((p) => {
    const old = before.get(p.id);
    if (!old || old.toolType !== p.toolType || old.kind !== p.kind) return p;
    const out = { ...p };
    for (const k of EXTRA_KEYS) if (out[k] === undefined && old[k] !== undefined) out[k] = old[k];
    if (p.points && Array.isArray(old.points) && !p.points.some((x) => x.f) && old.points.some((x) => x.f) && (samePoints(p.points, old.points) || samePoints(p.points, legacyCompact(old.points)))) out.points = old.points;
    return out;
  });
  // T-256: giao diện không khai `kinds` chỉ nạp 100 hình đầu -> hình từ vị trí 101 nó chưa từng thấy, không phải người dùng xoá.
  const unseen = new Set(declared || !Array.isArray(stored) ? [] : stored.slice(100).map((p) => p?.id));
  const kept = [...before.values()].filter((p) => !ids.has(p?.id) && (unseen.has(p?.id) || (p?.toolType === "shape" && !known.has(p.kind))));
  return kept.length || !declared ? [...list, ...kept] : list;
}

/**
 * T-257: đọc - kiểm phiên bản - ghi phải liền nhau, nếu không hai lần lưu cùng lúc đều qua kiểm tra và lần sau xoá lần trước.
 * Gateway chạy MỘT tiến trình nên xếp hàng trong bộ nhớ là đủ; chạy nhiều bản thì phải chuyển sang ghi có điều kiện ở kho.
 */
const saving = new Map();
export function saveUserChartState(store, userId, symbol, body, now = new Date()) {
  const key = `${userId}|${symbol}`, run = (saving.get(key) ?? Promise.resolve()).then(() => saveOne(store, userId, symbol, body, now));
  const tail = run.catch(() => {});
  saving.set(key, tail);
  void tail.then(() => { if (saving.get(key) === tail) saving.delete(key); });
  return run;
}

async function saveOne(store, userId, symbol, body, now) {
  const sent = sanitizeChartPrimitives(body?.primitives);
  const current = await getUserChartState(store, userId, symbol);
  assertBaseRevision(body, current);
  const primitives = keepUnknownShapes(sent, current.primitives, body?.kinds);
  if (primitives !== sent) assertLimits(primitives);
  const updatedAt = nextRevision(now, current.updatedAt);
  await store.upsertRows(CHART_STATE_TABLE, [{ user_id: userId, symbol, primitives, updated_at: updatedAt }], "user_id,symbol");
  return { symbol, primitives, updatedAt, limits: CHART_LIMITS };
}
