// Bộ não Obsidian (T-101): gọi /api/brain/docs trên Gateway (T-099/T-100, FEATURE_BRAIN_DOCS). Mọi lệnh cần đăng nhập;
// tải lên / xoá / tải bản gốc chỉ chủ dự án (BRAIN_DOCS_OWNERS). Tệp gửi thô (application/octet-stream), tên trong X-File-Name.
import { getAccessToken } from "../../services/api";
import { marketUrl, MarketApiError } from "../../services/marketDataClient";

export type BrainDocKind = "pdf" | "csv" | "xlsx";
export interface BrainDoc {
  id: string; title: string; fileName: string; kind: BrainDocKind; ticker: string | null; bytes: number; uploadedAt: string;
  pages: number | null; rows: number | null; needsOcr: boolean; warnings: string[]; notes: string[]; storage: string;
  source?: "library" | "ocr"; volume?: { k: number; n: number };
}
export interface BrainDocsUsage { docs: number; bytes: number; maxDocs: number; maxTotalBytes: number; warn: boolean; storage: string }
export interface BrainDocsMe { userId: string; canUpload: boolean; kinds: BrainDocKind[]; limits: { maxBytes: number; maxPdfPages: number; maxCsvRows: number } }

const BASE = "/api/brain/docs";
/** Đuôi tệp nhận theo loại (dùng cho accept của ô chọn tệp và kiểm trước khi gửi). */
export const KIND_EXT: Record<BrainDocKind, string[]> = { pdf: [".pdf"], csv: [".csv", ".tsv", ".txt"], xlsx: [".xlsx"] };
export const acceptFor = (kinds: BrainDocKind[]) => kinds.flatMap((k) => KIND_EXT[k] ?? []).join(",");

async function auth(): Promise<string> {
  const token = await getAccessToken();
  if (!token) throw new MarketApiError("Cần đăng nhập để dùng tài liệu dự án.", 401, {});
  return `Bearer ${token}`;
}
async function call<T>(path: string, init: RequestInit = {}, timeoutMs = 15_000): Promise<T> {
  const res = await fetch(marketUrl(BASE + path), { cache: "no-store", ...init, signal: init.signal ?? AbortSignal.timeout(timeoutMs), headers: { ...(init.headers ?? {}), authorization: await auth() } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new MarketApiError(body?.error ?? `Lỗi ${res.status}`, res.status, body ?? {});
  return body as T;
}

export const getBrainDocsMe = () => call<BrainDocsMe>("/me");
export const listBrainDocs = () => call<{ docs: BrainDoc[]; usage: BrainDocsUsage }>("");
/** Tải lên; trả { doc, duplicate }. Đọc PDF dài có thể mất tới 90 giây trên Gateway. */
export const uploadBrainDoc = (file: Blob & { name?: string }, opts: { title?: string; ticker?: string } = {}) => {
  const q = new URLSearchParams();
  if (opts.title?.trim()) q.set("title", opts.title.trim());
  if (opts.ticker?.trim()) q.set("ticker", opts.ticker.trim().toUpperCase());
  const qs = q.toString();
  return call<{ doc: BrainDoc; duplicate: boolean }>(qs ? `?${qs}` : "", {
    method: "POST", body: file, headers: { "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(file.name ?? "") },
  }, 120_000);
};
export const deleteBrainDoc = (id: string) => call<{ ok: boolean }>(`/${encodeURIComponent(id)}`, { method: "DELETE" });
/** Bản gốc (chỉ chủ dự án) dưới dạng Blob. */
export async function downloadBrainDoc(id: string): Promise<Blob> {
  const res = await fetch(marketUrl(`${BASE}/${encodeURIComponent(id)}/file`), { cache: "no-store", headers: { authorization: await auth() }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) { const b = await res.json().catch(() => ({})); throw new MarketApiError(b?.error ?? `Lỗi ${res.status}`, res.status, b ?? {}); }
  return res.blob();
}

// T-130 (FEATURE_BRAIN_LIBRARY): đọc chữ từ ảnh cho bản scan bằng Gemini trả phí, chạy nền trên Gateway.
export interface OcrStatus { status: "running" | "done" | "error"; done: number; total: number; error: string | null; filled?: number }
async function lib<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(marketUrl(`/api/brain/library${path}`), { cache: "no-store", ...init, signal: AbortSignal.timeout(15_000), headers: { ...(init.headers ?? {}), authorization: await auth() } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new MarketApiError(body?.error ?? `Lỗi ${res.status}`, res.status, body ?? {});
  return body as T;
}
export const startBrainDocOcr = (id: string) => lib<{ status: OcrStatus }>(`/ocr/${encodeURIComponent(id)}`, { method: "POST" });
export const getBrainDocOcr = (id: string) => lib<{ status: OcrStatus | null }>(`/ocr/${encodeURIComponent(id)}`);
