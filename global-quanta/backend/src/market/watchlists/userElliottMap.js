// Elliott Pro v5 · EV4 (24/12/2026) — trạng thái "Bản đồ cấu trúc sóng" theo TÀI KHOẢN + MÃ: cách đếm đang ghim (👁) + phương án chiếu
// đặt tay. Cách đếm của engine KHÔNG lưu ở đây (sổ v5 trên Gateway + tính ở trình duyệt); cách đếm vẽ tay vẫn ở /elliott/counts (DW8).
// Bảng market_user_elliott_map chỉ ở kho cục bộ (tiền tố market_user_elliott_). Không tin dữ liệu vào: chỉ nhận khoá / kiểu đã biết,
// ≤ 20 ghim, ≤ 20 phương án × ≤ 5 bước, ≤ 16 KB / dòng; khoá phiên bản (baseUpdatedAt) -> 409 khi bản khác vừa lưu ở thiết bị khác.
import { assertBaseRevision, nextRevision } from "./revision.js";

export const ELLIOTT_MAP_TABLE = "market_user_elliott_map";
export const ELLIOTT_MAP_SCHEMA = 1;
export const MAX_PINS = 20;
export const MAX_PROJECTIONS = 20;
const MAX_STEPS = 5;
const MAX_BYTES = 16 * 1024;
const SYMBOL_RE = /^[A-Z][A-Z0-9]{2,9}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[A-Za-z0-9|:,._-]{1,160}$/;
const TOKENS = new Set(["1", "2", "3", "4", "5", "A", "B", "C", "D", "E", "W", "X", "Y"]);
const FORMS = new Set(["straight", "impulse", "diagonal", "zigzag", "flat", "triangle"]);

function badRequest(message) { const e = new Error(message); e.statusCode = 400; return e; }

export function normalizeMapSymbol(raw) {
  const symbol = String(raw ?? "").trim().toUpperCase();
  if (!SYMBOL_RE.test(symbol)) throw badRequest("symbol không hợp lệ.");
  return symbol;
}
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 && n < 1e9 ? n : null; };

function sanitizeProjection(p) {
  if (!p || typeof p !== "object") return null;
  const id = String(p.id ?? ""), countId = String(p.countId ?? ""), workStart = String(p.workStart ?? "");
  if (!ID_RE.test(id) || !ID_RE.test(countId) || !DAY_RE.test(workStart)) return null;
  const steps = (Array.isArray(p.steps) ? p.steps : []).slice(0, MAX_STEPS).map((s) => {
    if (!s || typeof s !== "object" || !TOKENS.has(String(s.wave))) return null;
    const price = num(s.price), ratio = num(s.ratio);
    if (price == null || ratio == null) return null;
    return { wave: String(s.wave), form: FORMS.has(s.form) ? s.form : "straight", price, ratio };
  });
  if (!steps.length || steps.some((s) => !s)) return null;
  const createdAt = DAY_RE.test(String(p.createdAt ?? "")) ? String(p.createdAt) : new Date().toISOString().slice(0, 10);
  return { id, countId, workStart, steps, createdAt, visible: p.visible !== false, follow: p.follow === true, note: String(p.note ?? "").slice(0, 300) };
}

const DEGREES = new Set(["supercycle", "cycle", "primary", "intermediate", "minor", "minute", "minuette"]);
const PATTERN_RE = /^[A-Z0-9]{1,8}(?:-[A-Z0-9]{1,4})?$/; // có EX-FL (phẳng mở rộng)
/** EW-56: ảnh chụp cách đếm đang ghim = cây [loại, mẫu, đã xong, chưa chốt, chiều, ngày cuối, sóng con]. Sai một chỗ -> bỏ cả ảnh chụp (400), không lưu cây hỏng. */
function sanitizeSnap(s) {
  if (s == null) return null;
  const bad = () => badRequest("Ảnh chụp cách đếm không hợp lệ.");
  let count = 0;
  const node = (n, depth) => {
    if (!Array.isArray(n) || n.length !== 7 || depth > 7 || ++count > 600) throw bad();
    const [k, p, c, v, d, end, kids] = n;
    if (![0, 1, 2].includes(k) || (p !== 0 && !PATTERN_RE.test(String(p))) || ![0, 1].includes(c) || ![0, 1].includes(v) || ![1, -1].includes(d) || typeof end !== "string" || !DAY_RE.test(end) || !Array.isArray(kids) || kids.length > 5) throw bad();
    return [k, p === 0 ? 0 : String(p), c, v, d, end, kids.map((x) => node(x, depth + 1))];
  };
  const level = Number(s?.level);
  if (typeof s !== "object" || !ID_RE.test(String(s.id ?? "")) || !DAY_RE.test(String(s.at ?? "")) || !DAY_RE.test(String(s.start ?? "")) || !DEGREES.has(s.degree) || !Number.isInteger(level) || level < 0 || level > 9) throw bad();
  return { id: String(s.id), at: String(s.at), degree: s.degree, level, start: String(s.start), root: node(s.root, 0) };
}

export function sanitizeMapDoc(raw) {
  if (!raw || typeof raw !== "object") throw badRequest("Thiếu dữ liệu.");
  const pins = [...new Set((Array.isArray(raw.pins) ? raw.pins : []).map(String).filter((x) => ID_RE.test(x)))].slice(0, MAX_PINS);
  const projections = (Array.isArray(raw.projections) ? raw.projections : []).map(sanitizeProjection).filter(Boolean).slice(-MAX_PROJECTIONS);
  const ids = new Set(projections.map((p) => p.id));
  if (ids.size !== projections.length) throw badRequest("id phương án bị trùng.");
  const snap = sanitizeSnap(raw.snap);
  const doc = { schemaVersion: ELLIOTT_MAP_SCHEMA, pins, projections, ...(snap ? { snap } : {}) };
  if (Buffer.byteLength(JSON.stringify(doc)) > MAX_BYTES) throw badRequest("Dữ liệu bản đồ quá lớn (tối đa 16KB/mã).");
  return doc;
}

const EMPTY = { schemaVersion: ELLIOTT_MAP_SCHEMA, pins: [], projections: [] };

export async function getUserElliottMap(store, userId, symbol) {
  const r = (await store.selectRows(ELLIOTT_MAP_TABLE, { eq: { user_id: userId, symbol }, limit: 1 }))[0];
  return { symbol, ...(r?.doc ?? EMPTY), updatedAt: r?.updated_at ?? null };
}

export async function saveUserElliottMap(store, userId, symbol, body, now = new Date()) {
  const doc = sanitizeMapDoc(body);
  const current = await getUserElliottMap(store, userId, symbol);
  assertBaseRevision(body, current);
  const updatedAt = nextRevision(now, current.updatedAt);
  await store.upsertRows(ELLIOTT_MAP_TABLE, [{ user_id: userId, symbol, doc, updated_at: updatedAt }], "user_id,symbol");
  return { symbol, ...doc, updatedAt };
}
