// Lưu hình vẽ tay theo MÃ + TÀI KHOẢN (TA_VNINDEX_UPGRADE_SPEC §2.1.1 "Lưu trạng thái").
// localStorage là bản làm việc (dùng ngay, offline), khoá GẮN THEO TÀI KHOẢN (A2 — userScope.ts); đã đăng nhập -> đồng bộ Gateway
// /api/market/chart-state. A2 (C-07): KHÔNG so giờ máy khách. `updatedAt` = phiên bản do máy chủ cấp lần đồng bộ cuối; `dirty` = có thay
// đổi trên máy chưa lên đám mây. Lưu gửi kèm phiên bản gốc -> máy chủ đang giữ bản khác (thiết bị khác vừa lưu) -> 409 -> GỘP theo id
// (giữ cả hai, bản trên máy thắng khi trùng id) rồi lưu lại — không mất hình vẽ của thiết bị nào.
import { fetchMarketJson, isMarketGatewayEnabled, MarketApiError } from "../../services/marketDataClient";
import { getAccessToken } from "../../services/api";
import { opaquePrimitives, sanitizePrimitives, type DrawnPrimitive, type OpaquePrimitive } from "./DrawingManager";
import { SHAPE_KINDS } from "./drawing/shapes";
import { readScoped, userScope, writeScoped } from "./userScope";

const key = (symbol: string) => `gq.ta.drawings.v1:${symbol.toUpperCase()}`;

/** `opaque` (T-248): hình của bản giao diện mới hơn — không vẽ được ở bản này, giữ nguyên để lần lưu sau không xoá mất. */
export interface Saved { primitives: DrawnPrimitive[]; updatedAt: string | null; dirty: boolean; opaque?: OpaquePrimitive[]; base?: SavedBase; /** Danh sách máy chủ vừa được đưa lên chart (không ghi xuống máy, chỉ để saveLocal nhận làm bản gốc). */ from?: CloudDoc }
/** `base` = bản gốc chung TRƯỚC lần đọc này (để gộp ba bên: hình đã xoá trên máy không sống lại). */
export interface CloudDoc { primitives: DrawnPrimitive[]; updatedAt: string | null; opaque?: OpaquePrimitive[]; base?: Synced }
/** Bản đồng bộ gần nhất ghi kèm danh sách trên máy: phiên bản + dấu vân tay từng hình [id, bản đã gửi, bản máy chủ giữ]. */
interface SavedBase { rev: string | null; ids: [string, string | null, string | null][] }
const withOpaque = (raw: unknown): { opaque?: OpaquePrimitive[] } => { const opaque = opaquePrimitives(raw); return opaque.length ? { opaque } : {}; };

export function loadLocal(symbol: string): Saved {
  try {
    const raw = JSON.parse(readScoped(key(symbol)) ?? "null") as (Omit<Partial<Saved>, "primitives" | "opaque"> & { primitives?: unknown; opaque?: unknown; base?: unknown }) | null;
    if (!raw) return { primitives: [], updatedAt: null, dirty: false };
    // Kiểu lạ của bản trước nay đã vẽ được -> đưa vào danh sách; kiểu chưa vẽ được nằm lẫn trong danh sách -> giữ ở `opaque`, không bỏ.
    const all = [...(Array.isArray(raw.primitives) ? raw.primitives : []), ...(Array.isArray(raw.opaque) ? raw.opaque : [])];
    const seen = new Set<string>(), primitives = sanitizePrimitives(all).filter((p) => !seen.has(p.id) && seen.add(p.id)), more = withOpaque(all);
    const base = readBase(raw.base) ? { base: raw.base as SavedBase } : {};
    // Bản trước A2 không có `dirty` và `updatedAt` có thể là giờ máy khách -> coi là CHƯA đồng bộ (gộp an toàn với đám mây).
    if (typeof raw.dirty !== "boolean") return { primitives, updatedAt: null, dirty: primitives.length > 0, ...more };
    return { primitives, updatedAt: raw.updatedAt ?? null, dirty: raw.dirty, ...more, ...base };
  } catch {
    return { primitives: [], updatedAt: null, dirty: false };
  }
}

export function saveLocal(symbol: string, saved: Saved): void {
  const { base: old, from, ...rest } = saved;
  if (from) { remember(symbol, from.updatedAt, from.primitives, from.primitives); held.set(slot(symbol), rest.primitives); }
  const s = synced.get(slot(symbol)), base = s ? writeBase(s) : old;
  writeScoped(key(symbol), JSON.stringify({ ...rest, ...(base ? { base } : {}) }));
}

async function authed<T>(params: Record<string, string>, init?: RequestInit): Promise<T | null> {
  if (!isMarketGatewayEnabled()) return null;
  const token = await getAccessToken().catch(() => null);
  if (!token) return null;
  return fetchMarketJson<T>("/api/market/chart-state", params, {
    ...init,
    headers: { ...(init?.headers ?? {}), authorization: `Bearer ${token}`, ...(init?.body ? { "content-type": "application/json" } : {}) },
  });
}

/** Bản đám mây (null: chưa đăng nhập / Gateway tắt / lỗi mạng). */
export async function loadCloud(symbol: string): Promise<CloudDoc | null> {
  const k = slot(symbol);
  // Danh sách vừa mở từ máy đi kèm bản gốc của chính nó; máy chưa có thay đổi chưa đồng bộ thì chính nó là bản gốc.
  const local = loadLocal(symbol), stored = readBase(local.base);
  opened.set(k, local.updatedAt ?? null);
  held.set(k, local.primitives);
  if (stored) synced.set(k, stored); else if (!local.dirty && local.updatedAt) remember(symbol, local.updatedAt, local.primitives, local.primitives); else synced.delete(k);
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      await queue.get(k)?.done.catch(() => null); // đang lưu dở mã này: đọc sau, nếu không sẽ nhận danh sách cũ hơn cái vừa lưu
      const base = synced.get(k), r = await authed<{ primitives: unknown; updatedAt: string | null; limits?: unknown }>({ symbol });
      if (!r) { readFailed.add(k); return null; }
      if (slot(symbol) !== k) return null;
      readFailed.delete(k);
      if (queue.has(k) || synced.get(k) !== base) continue; // có lần lưu chen vào giữa: bản vừa đọc đã cũ -> đọc lại
      setCloudLimits(r.limits);
      // CHƯA coi là bản gốc: chỉ khi giao diện thật sự đưa lên chart (saveLocal nhận `from`). Đọc xong mà người dùng đã sang mã khác thì bỏ.
      return { primitives: sanitizePrimitives(r.primitives), updatedAt: r.updatedAt, ...(r.limits ? { opaque: opaquePrimitives(r.primitives) } : {}), ...(base ? { base } : {}) };
    }
    return null;
  } catch {
    readFailed.add(k);
    return null;
  }
}

/** Mức của máy chủ TRƯỚC T-248 (không gửi `limits`): 100 hình, 64 KB mỗi mã. Dùng cho tới khi máy chủ báo mức của mình. */
export const CLOUD_MAX_PRIMITIVES = 100;
export const CLOUD_MAX_BYTES = 64 * 1024;
const OLD_LIMITS = { primitives: CLOUD_MAX_PRIMITIVES, bytes: CLOUD_MAX_BYTES };
let limits = OLD_LIMITS;
/** Mức do máy chủ báo (GET / PUT chart-state): giao diện lên trước hay máy chủ lên trước đều đúng, không gửi quá mức máy chủ đang chạy. */
export function setCloudLimits(raw: unknown): void {
  const l = (raw ?? {}) as { primitives?: unknown; bytes?: unknown };
  limits = typeof l.primitives === "number" && l.primitives > 0 && typeof l.bytes === "number" && l.bytes > 0 ? { primitives: l.primitives, bytes: l.bytes } : OLD_LIMITS;
}
export const cloudLimits = () => limits;
export type SaveResult = { status: "saved"; updatedAt: string; kept?: DrawnPrimitive[] } | { status: "conflict"; current: CloudDoc } | { status: "offline" } | { status: "rejected"; reason: string; updatedAt?: string; kept?: DrawnPrimitive[] };

/** T-247: lý do danh sách hình không lưu theo tài khoản được; null = trong mức. Máy chủ cũ tự cắt từ hình thứ 101 (mất hình MỚI nhất) nên phải chặn trước khi gửi. */
export function cloudLimitReason(primitives: readonly (DrawnPrimitive | OpaquePrimitive)[]): string | null {
  if (primitives.length > limits.primitives) return `có ${primitives.length} hình, mức lưu theo tài khoản là ${limits.primitives} hình mỗi mã`;
  if (new TextEncoder().encode(JSON.stringify(primitives)).length > limits.bytes) return `nét cọ chiếm quá nhiều chỗ (mức lưu theo tài khoản là ${Math.round(limits.bytes / 1024)} KB mỗi mã)`;
  return null;
}

/**
 * Bản đồng bộ gần nhất của CHÍNH tab này theo mã: phiên bản máy chủ, danh sách đã gửi (`mine`) và danh sách máy chủ giữ (`theirs`).
 * Trước đây phiên bản gốc đọc từ localStorage dùng chung: hai tab cùng trình duyệt thì tab lưu sau xoá hình của tab trước mà không gộp.
 */
interface Synced { rev: string | null; mine: Map<string, string>; theirs: Map<string, string> }
const synced = new Map<string, Synced>();
/** T-256: phiên bản máy chủ mà tab này biết LÚC MỞ mã (kể cả null), dùng khi chưa có bản gốc (đọc lỗi / đang đọc). */
const opened = new Map<string, string | null>();
/** Lần đọc gần nhất của mã bị lỗi (chưa biết mức lưu của máy chủ). */
const readFailed = new Set<string>();
/** T-257: danh sách đã GỬI mà chưa nhận được trả lời (máy chủ có thể đã nhận). */
const unconfirmed = new Map<string, DrawnPrimitive[]>();
/** T-257: danh sách mà chart của CHÍNH tab này đang giữ (để biết tab khác vừa ghi gì xuống bộ nhớ chung). */
const held = new Map<string, DrawnPrimitive[]>();
const slot = (symbol: string) => `${userScope()}|${symbol.toUpperCase()}`;
/** JSON có khoá xếp thứ tự: cột jsonb của máy chủ trả khoá theo thứ tự khác. */
const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([p], [q]) => (p < q ? -1 : 1))) : x));
/** Dấu vân tay của một hình (53 bit, cyrb53): đủ để biết có đổi hay không mà không phải giữ cả nội dung. */
const print = (v: unknown): string => {
  const s = canon(v);
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
};
const index = (list: readonly { id: string }[]) => new Map(list.map((p) => [p.id, print(p)]));
const writeBase = (s: Synced): SavedBase => ({ rev: s.rev, ids: [...new Set([...s.mine.keys(), ...s.theirs.keys()])].map((id) => [id, s.mine.get(id) ?? null, s.theirs.get(id) ?? null]) });
function readBase(raw: unknown): Synced | null {
  const b = raw as SavedBase | null | undefined;
  if (!b || typeof b !== "object" || !Array.isArray(b.ids) || !(b.rev === null || typeof b.rev === "string")) return null;
  const mine = new Map<string, string>(), theirs = new Map<string, string>();
  for (const e of b.ids) { if (!Array.isArray(e) || typeof e[0] !== "string") return null; if (typeof e[1] === "string") mine.set(e[0], e[1]); if (typeof e[2] === "string") theirs.set(e[0], e[2]); }
  return { rev: b.rev, mine, theirs };
}
function remember(symbol: string, rev: string | null, mine: readonly DrawnPrimitive[], theirs: readonly DrawnPrimitive[]): void {
  synced.set(slot(symbol), { rev, mine: index(mine), theirs: index(theirs) });
}
/** Chỉ cho kiểm thử: giả lập tab mới mở. */
export const forgetSynced = () => { synced.clear(); queue.clear(); opened.clear(); held.clear(); readFailed.clear(); unconfirmed.clear(); };

function merge3(base: Pick<Synced, "mine" | "theirs">, mine: readonly DrawnPrimitive[], theirs: readonly DrawnPrimitive[]): DrawnPrimitive[] {
  const M = new Map(mine.map((p) => [p.id, p])), out = new Map<string, DrawnPrimitive>();
  for (const t of theirs) {
    const m = M.get(t.id), editedThere = base.theirs.get(t.id) !== print(t);
    if (m) out.set(t.id, base.mine.get(t.id) === print(m) ? t : m); // hai bên cùng sửa: bản trên máy thắng
    else if (!base.mine.has(t.id) || editedThere) out.set(t.id, t);   // thiết bị khác thêm / sửa; mình đã xoá mà bên kia không đụng -> xoá thật
  }
  for (const m of mine) if (!out.has(m.id) && !(base.mine.has(m.id) && base.mine.get(m.id) === print(m))) out.set(m.id, m); // bên kia đã xoá -> bỏ, trừ khi mình vừa sửa
  return [...out.values()].sort((a, b) => a.createdAt - b.createdAt);
}
function knownFrom(base: Synced | undefined, sent: readonly DrawnPrimitive[], theirs: readonly DrawnPrimitive[]): Pick<Synced, "mine" | "theirs"> | undefined {
  const got = index(sanitizePrimitives(theirs)), ours = index(sanitizePrimitives(sent));
  const same = [...ours].filter(([id, v]) => got.get(id) === v);
  if (!same.length) return base;
  return { mine: new Map([...(base?.mine ?? []), ...same]), theirs: new Map([...(base?.theirs ?? []), ...same]) };
}
/** Gộp ba bên: `base` = danh sách chung trước khi hai bên tách ra. Khác gộp theo id: hình đã xoá không sống lại. */
export const mergeFrom = (base: readonly DrawnPrimitive[], mine: readonly DrawnPrimitive[], theirs: readonly DrawnPrimitive[]): DrawnPrimitive[] => {
  const b = index(base);
  return merge3({ mine: b, theirs: b }, mine, theirs);
};

/** Lưu kèm phiên bản gốc (`base`); máy chủ đang giữ phiên bản khác -> conflict + bản hiện tại. */
export async function saveCloud(symbol: string, primitives: DrawnPrimitive[], base: string | null): Promise<SaveResult> {
  let limit = cloudLimitReason(primitives);
  try {
    // T-256: còn đang dùng mức cũ vì chưa đọc được máy chủ -> đọc một lần rồi mới kết luận, không bắt người dùng xoá hình oan.
    if (limit && limits === OLD_LIMITS && readFailed.has(slot(symbol))) {
      const probe = await authed<{ limits?: unknown }>({ symbol });
      if (!probe) return { status: "offline" };
      setCloudLimits(probe.limits);
      limit = cloudLimitReason(primitives);
    }
    if (limit) return { status: "rejected", reason: limit };
    // `kinds`: các kiểu bản này vẽ được. Máy chủ giữ lại hình kiểu khác mà bản này chưa từng thấy (T-248), nên không cần gửi trả chúng.
    const r = await authed<{ updatedAt: string; primitives?: unknown; limits?: unknown }>({ symbol }, { method: "PUT", body: JSON.stringify({ primitives, baseUpdatedAt: base, kinds: SHAPE_KINDS }) });
    if (!r?.updatedAt) return { status: "offline" };
    setCloudLimits(r.limits);
    if (!Array.isArray(r.primitives)) return { status: "saved", updatedAt: r.updatedAt };
    // Máy chủ bản cũ bỏ âm thầm kiểu hình lạ hoặc hình quá mức: phải so danh sách trả về, không được báo là đã lưu.
    const got = new Set((r.primitives as { id?: unknown }[]).map((p) => p?.id)), lost = primitives.filter((p) => !got.has(p.id)).length, kept = sanitizePrimitives(r.primitives);
    if (lost) return { status: "rejected", reason: `máy chủ chưa nhận ${lost} hình`, updatedAt: r.updatedAt, kept };
    return { status: "saved", updatedAt: r.updatedAt, kept };
  } catch (e) {
    if (e instanceof MarketApiError && e.status === 409) {
      const cur = (e.body.current ?? {}) as { primitives?: unknown; updatedAt?: string | null; limits?: unknown };
      return { status: "conflict", current: { primitives: sanitizePrimitives(cur.primitives), updatedAt: cur.updatedAt ?? null, ...(cur.limits ? { opaque: opaquePrimitives(cur.primitives) } : {}) } };
    }
    // T-247: máy chủ TỪ CHỐI dữ liệu (400, 413, 422) khác với mất mạng: gửi lại cũng hỏng nên phải báo, trước đây bị coi là "offline".
    if (e instanceof MarketApiError && (e.status === 400 || e.status === 413 || e.status === 422)) return { status: "rejected", reason: e.message };
    return { status: "offline" };
  }
}

/** Gộp theo id khi KHÔNG biết bản gốc chung: giữ mọi hình của cả hai bên; trùng id -> bản trên máy (vừa sửa) thắng. Thứ tự theo thời điểm tạo. */
export function mergePrimitives<T extends { id: string; createdAt: number }>(local: T[], remote: T[]): T[] {
  const byId = new Map(remote.map((p) => [p.id, p]));
  for (const p of local) byId.set(p.id, p);
  return [...byId.values()].sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Khi mở mã: máy không có thay đổi chưa đồng bộ -> dùng bản đám mây; có -> gộp (rồi đẩy lên).
 * `current` = danh sách trên chart lúc máy chủ trả lời: hình vẽ thêm / xoá trong lúc chờ được giữ (trước đây bị danh sách từ máy chủ đè mất).
 */
export function resolveOnLoad(local: Saved, cloud: CloudDoc | null, current: DrawnPrimitive[] = local.primitives): Saved {
  if (!cloud) return local;
  // Hình kiểu lạ: máy chủ là bản gốc (bản này không sửa được chúng); máy chủ cũ không biết kiểu lạ -> giữ bản trên máy.
  const opaque = cloud.opaque ?? local.opaque ?? [], more = opaque.length ? { opaque } : {};
  const removed = new Set(local.primitives.map((p) => p.id));
  for (const p of current) removed.delete(p.id);
  // Biết bản gốc chung -> gộp ba bên (xoá là xoá, sửa bên nào giữ bên đó); dữ liệu của bản cũ chưa ghi bản gốc -> gộp theo id, giữ của cả hai.
  const primitives = cloud.base ? merge3(cloud.base, current, cloud.primitives) : local.dirty ? mergePrimitives(current, cloud.primitives.filter((p) => !removed.has(p.id))) : mergeFrom(local.primitives, current, cloud.primitives);
  const mine = index(primitives), theirs = index(cloud.primitives), same = mine.size === theirs.size && [...theirs].every(([id, v]) => mine.get(id) === v);
  return { primitives: same ? cloud.primitives : primitives, updatedAt: cloud.updatedAt, dirty: !same, ...more, from: cloud };
}

/** "rejected": hình còn nguyên trên máy này nhưng tài khoản không nhận (`reason`). */
export type SyncOutcome = { state: "cloud" | "local" | "rejected"; primitives: DrawnPrimitive[]; merged: boolean; reason?: string };

/** Mỗi mã chỉ một lần lưu đang bay: mạng chậm thì lần sau chờ lần trước, không tự xung đột với chính mình (hình vừa xoá từng sống lại vì vậy). */
const queue = new Map<string, { list: DrawnPrimitive[]; done: Promise<SyncOutcome> }>();

/**
 * T-257: ghi hình của tab này xuống máy (chart gọi ngay mỗi lần đổi). Bộ nhớ máy dùng chung mọi tab: hình tab khác vừa ghi mà tab này chưa có
 * thì giữ lại, hình tab này đã xoá thì bỏ. Trả danh sách đã ghi.
 */
export function keepLocal(symbol: string, primitives: DrawnPrimitive[]): DrawnPrimitive[] {
  const k = slot(symbol), saved = loadLocal(symbol), mine = held.get(k);
  const merged = mine && canon(saved.primitives) !== canon(mine) ? mergeFrom(mine, primitives, saved.primitives) : primitives;
  const next = canon(merged) === canon(primitives) ? primitives : merged;
  held.set(k, primitives);
  saveLocal(symbol, { ...saved, primitives: next, dirty: true });
  return next;
}

/**
 * Lưu máy ngay (đánh dấu chưa đồng bộ) rồi đẩy lên đám mây với phiên bản gốc của tab này; xung đột -> gộp ba bên + đẩy lại (tối đa 2 lần).
 * Trả danh sách cuối (đã gộp nếu có) để giao diện cập nhật.
 */
export function syncDrawings(symbol: string, primitives: DrawnPrimitive[]): Promise<SyncOutcome> {
  const k = slot(symbol), before = queue.get(k), next = keepLocal(symbol, primitives);
  const written = canon(loadLocal(symbol).primitives); // cái đang THẬT SỰ nằm trên máy (bộ nhớ trình duyệt đầy thì vẫn là danh sách cũ)
  const done = (async () => {
    let list = next;
    if (before) {
      const r = await before.done.catch(() => null);
      // Lần trước vừa gộp hình của thiết bị khác mà danh sách này chưa có -> gộp vào, nếu không sẽ thành "mình đã xoá".
      if (r?.state === "cloud" && r.merged) list = mergeFrom(before.list, list, r.primitives);
    }
    const r = await push(symbol, k, list, canon(list) !== canon(primitives), written);
    if (r.merged && slot(symbol) === k) held.set(k, r.primitives);
    return r;
  })();
  queue.set(k, { list: primitives, done });
  void done.catch(() => null).then(() => { if (queue.get(k)?.done === done) queue.delete(k); });
  return done;
}

async function push(symbol: string, k: string, primitives: DrawnPrimitive[], already: boolean, written: string): Promise<SyncOutcome> {
  const saved = loadLocal(symbol), base = synced.get(k);
  // Chưa có bản gốc: KHÔNG lấy phiên bản từ bộ nhớ chung (tab khác có thể vừa ghi) -> gửi phiên bản lúc mở; lệch thì máy chủ trả 409 và gộp.
  let list = primitives, rev = base ? base.rev : opened.has(k) ? opened.get(k)! : saved.updatedAt, merged = already, opaque = saved.opaque ?? [];
  // Người dùng đã đổi tài khoản trong lúc chờ mạng: không ghi hình của tài khoản cũ vào tài khoản mới.
  const same = () => slot(symbol) === k;
  const keep = (updatedAt: string | null, dirty: boolean) => {
    if (!same()) return;
    // Đã có danh sách mới hơn trên máy (vẽ thêm trong lúc chờ mạng) -> chỉ cập nhật phiên bản, không ghi đè danh sách mới bằng danh sách vừa gửi.
    const now = loadLocal(symbol), newer = canon(now.primitives) !== written;
    // T-256: đã gộp hình của thiết bị khác thì danh sách mới hơn trên máy cũng phải nhận chúng, nếu không lần sau bị coi là "đã xoá".
    saveLocal(symbol, { primitives: newer ? (merged ? mergeFrom(primitives, now.primitives, list) : now.primitives) : list, updatedAt, dirty: dirty || newer, ...(opaque.length ? { opaque } : {}) });
    if (!newer) written = canon(loadLocal(symbol).primitives);
  };
  if (!same()) return { state: "local", primitives: list, merged };
  for (let attempt = 0; attempt < 2; attempt++) {
    const sent = unconfirmed.get(k);
    const r = await saveCloud(symbol, list, rev);
    if (r.status === "offline") unconfirmed.set(k, list);
    else if (r.status !== "conflict") unconfirmed.delete(k);
    if (r.status === "saved") { if (same()) remember(symbol, r.updatedAt, list, r.kept ?? list); keep(r.updatedAt, false); return { state: "cloud", primitives: list, merged }; }
    if (r.status === "offline") return { state: "local", primitives: list, merged };
    if (r.status === "rejected") { if (r.updatedAt && same()) { remember(symbol, r.updatedAt, r.kept ?? [], r.kept ?? []); keep(r.updatedAt, true); } return { state: "rejected", primitives: list, merged, reason: r.reason }; }
    // T-257: hình đã gửi ở lần mất phản hồi mà máy chủ đang giữ y nguyên = đã thuộc bản gốc; nay vắng ở đây là người dùng đã xoá.
    const known = sent ? knownFrom(base, sent, r.current.primitives) : base;
    unconfirmed.delete(k);
    list = known ? merge3(known, list, r.current.primitives) : mergePrimitives(list, r.current.primitives);
    rev = r.current.updatedAt; merged = true; opaque = r.current.opaque ?? opaque;
    keep(rev, true);
  }
  return { state: "local", primitives: list, merged };
}
