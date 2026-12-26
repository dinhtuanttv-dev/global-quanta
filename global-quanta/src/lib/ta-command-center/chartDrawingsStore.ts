// Lưu hình vẽ tay theo MÃ + TÀI KHOẢN (TA_VNINDEX_UPGRADE_SPEC §2.1.1 "Lưu trạng thái").
// localStorage là bản làm việc (dùng ngay, offline), khoá GẮN THEO TÀI KHOẢN (A2 — userScope.ts); đã đăng nhập -> đồng bộ Gateway
// /api/market/chart-state. A2 (C-07): KHÔNG so giờ máy khách. `updatedAt` = phiên bản do máy chủ cấp lần đồng bộ cuối; `dirty` = có thay
// đổi trên máy chưa lên đám mây. Lưu gửi kèm phiên bản gốc -> máy chủ đang giữ bản khác (thiết bị khác vừa lưu) -> 409 -> GỘP theo id
// (giữ cả hai, bản trên máy thắng khi trùng id) rồi lưu lại — không mất hình vẽ của thiết bị nào.
import { fetchMarketJson, isMarketGatewayEnabled, MarketApiError } from "../../services/marketDataClient";
import { getAccessToken } from "../../services/api";
import { opaquePrimitives, sanitizePrimitives, type DrawnPrimitive, type OpaquePrimitive } from "./DrawingManager";
import { readScoped, writeScoped } from "./userScope";

const key = (symbol: string) => `gq.ta.drawings.v1:${symbol.toUpperCase()}`;

/** `opaque` (T-248): hình của bản giao diện mới hơn — không vẽ được ở bản này, giữ nguyên để lần lưu sau không xoá mất. */
export interface Saved { primitives: DrawnPrimitive[]; updatedAt: string | null; dirty: boolean; opaque?: OpaquePrimitive[] }
export interface CloudDoc { primitives: DrawnPrimitive[]; updatedAt: string | null; opaque?: OpaquePrimitive[] }
const withOpaque = (raw: unknown): { opaque?: OpaquePrimitive[] } => { const opaque = opaquePrimitives(raw); return opaque.length ? { opaque } : {}; };

export function loadLocal(symbol: string): Saved {
  try {
    const raw = JSON.parse(readScoped(key(symbol)) ?? "null") as (Omit<Partial<Saved>, "primitives" | "opaque"> & { primitives?: unknown; opaque?: unknown }) | null;
    if (!raw) return { primitives: [], updatedAt: null, dirty: false };
    const primitives = sanitizePrimitives(raw.primitives), more = withOpaque(raw.opaque);
    // Bản trước A2 không có `dirty` và `updatedAt` có thể là giờ máy khách -> coi là CHƯA đồng bộ (gộp an toàn với đám mây).
    if (typeof raw.dirty !== "boolean") return { primitives, updatedAt: null, dirty: primitives.length > 0, ...more };
    return { primitives, updatedAt: raw.updatedAt ?? null, dirty: raw.dirty, ...more };
  } catch {
    return { primitives: [], updatedAt: null, dirty: false };
  }
}

export function saveLocal(symbol: string, saved: Saved): void {
  writeScoped(key(symbol), JSON.stringify(saved));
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
  try {
    const r = await authed<{ primitives: unknown; updatedAt: string | null; limits?: unknown }>({ symbol });
    if (!r) return null;
    setCloudLimits(r.limits);
    return { primitives: sanitizePrimitives(r.primitives), updatedAt: r.updatedAt, ...withOpaque(r.primitives) };
  } catch {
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
export type SaveResult = { status: "saved"; updatedAt: string } | { status: "conflict"; current: CloudDoc } | { status: "offline" } | { status: "rejected"; reason: string };

/** T-247: lý do danh sách hình không lưu theo tài khoản được; null = trong mức. Máy chủ cũ tự cắt từ hình thứ 101 (mất hình MỚI nhất) nên phải chặn trước khi gửi. */
export function cloudLimitReason(primitives: readonly (DrawnPrimitive | OpaquePrimitive)[]): string | null {
  if (primitives.length > limits.primitives) return `có ${primitives.length} hình, mức lưu theo tài khoản là ${limits.primitives} hình mỗi mã`;
  if (new TextEncoder().encode(JSON.stringify(primitives)).length > limits.bytes) return `nét cọ chiếm quá nhiều chỗ (mức lưu theo tài khoản là ${Math.round(limits.bytes / 1024)} KB mỗi mã)`;
  return null;
}

/** Lưu kèm phiên bản gốc (`base`); máy chủ đang giữ phiên bản khác -> conflict + bản hiện tại. */
export async function saveCloud(symbol: string, primitives: DrawnPrimitive[], base: string | null, opaque: OpaquePrimitive[] = []): Promise<SaveResult> {
  const body = [...primitives, ...opaque], limit = cloudLimitReason(body);
  if (limit) return { status: "rejected", reason: limit };
  try {
    const r = await authed<{ updatedAt: string }>({ symbol }, { method: "PUT", body: JSON.stringify({ primitives: body, baseUpdatedAt: base }) });
    return r?.updatedAt ? { status: "saved", updatedAt: r.updatedAt } : { status: "offline" };
  } catch (e) {
    if (e instanceof MarketApiError && e.status === 409) {
      const cur = (e.body.current ?? {}) as { primitives?: unknown; updatedAt?: string | null };
      return { status: "conflict", current: { primitives: sanitizePrimitives(cur.primitives), updatedAt: cur.updatedAt ?? null, ...withOpaque(cur.primitives) } };
    }
    // T-247: máy chủ TỪ CHỐI dữ liệu (400, 413, 422) khác với mất mạng: gửi lại cũng hỏng nên phải báo, trước đây bị coi là "offline".
    if (e instanceof MarketApiError && (e.status === 400 || e.status === 413 || e.status === 422)) return { status: "rejected", reason: e.message };
    return { status: "offline" };
  }
}

/** Gộp theo id: giữ mọi hình của cả hai bên; trùng id -> bản trên máy (vừa sửa) thắng. Thứ tự theo thời điểm tạo. */
export function mergePrimitives<T extends { id: string; createdAt: number }>(local: T[], remote: T[]): T[] {
  const byId = new Map(remote.map((p) => [p.id, p]));
  for (const p of local) byId.set(p.id, p);
  return [...byId.values()].sort((a, b) => a.createdAt - b.createdAt);
}

/** Khi mở mã: máy không có thay đổi chưa đồng bộ -> dùng bản đám mây; có -> gộp (rồi đẩy lên). */
export function resolveOnLoad(local: Saved, cloud: CloudDoc | null): Saved {
  if (!cloud) return local;
  if (!local.dirty) return { primitives: cloud.primitives, updatedAt: cloud.updatedAt, dirty: false, ...(cloud.opaque ? { opaque: cloud.opaque } : {}) };
  const opaque = mergePrimitives(local.opaque ?? [], cloud.opaque ?? []);
  return { primitives: mergePrimitives(local.primitives, cloud.primitives), updatedAt: cloud.updatedAt, dirty: true, ...(opaque.length ? { opaque } : {}) };
}

/** "rejected": hình còn nguyên trên máy này nhưng tài khoản không nhận (`reason`). */
export type SyncOutcome = { state: "cloud" | "local" | "rejected"; primitives: DrawnPrimitive[]; merged: boolean; reason?: string };

/**
 * Lưu máy (đánh dấu chưa đồng bộ) rồi đẩy lên đám mây với phiên bản gốc; xung đột -> gộp + đẩy lại (tối đa 2 lần).
 * Trả danh sách cuối (đã gộp nếu có) để giao diện cập nhật.
 */
export async function syncDrawings(symbol: string, primitives: DrawnPrimitive[]): Promise<SyncOutcome> {
  const saved = loadLocal(symbol), base = saved.updatedAt;
  let list = primitives, rev = base, merged = false, opaque = saved.opaque ?? [];
  const keep = (updatedAt: string | null, dirty: boolean) => saveLocal(symbol, { primitives: list, updatedAt, dirty, ...(opaque.length ? { opaque } : {}) });
  keep(base, true);
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await saveCloud(symbol, list, rev, opaque);
    if (r.status === "saved") { keep(r.updatedAt, false); return { state: "cloud", primitives: list, merged }; }
    if (r.status === "offline") return { state: "local", primitives: list, merged };
    if (r.status === "rejected") return { state: "rejected", primitives: list, merged, reason: r.reason };
    list = mergePrimitives(list, r.current.primitives); rev = r.current.updatedAt; merged = true;
    opaque = mergePrimitives(opaque, r.current.opaque ?? []);
    keep(rev, true);
  }
  return { state: "local", primitives: list, merged };
}
