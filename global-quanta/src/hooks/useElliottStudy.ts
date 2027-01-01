// EW-51 (Elliott v5.1): kho snapshot có phiên bản + sổ giả thuyết trên Gateway (/api/market/elliott/study/*, cờ elliottStudy).
import useSWR from "swr";
import { getAccessToken } from "../services/api";
import { fetchMarketJson, isMarketGatewayEnabled, marketUrl } from "../services/marketDataClient";
import type { Bar } from "../lib/quant-core/elliott/v51/series";
import type { ChangeReason, LiveResult, LiveRevision } from "../lib/quant-core/elliott/v51/ledger";

export interface StudyVersion { id: string; seq: number; reason: string; receivedAt: string; asOf: string; hash: string; changed: number | null }
export interface StudyVersions { symbol: string; exchange: string | null; versions: StudyVersion[] }
export type StudyEntry = LiveRevision & { result: LiveResult };
export type StudyDraft = Pick<LiveRevision, "id" | "parentId" | "symbol" | "frame" | "side" | "level" | "invalid" | "expires" | "branch" | "reason" | "policy"> & { changeReason: ChangeReason };

const once = { revalidateOnFocus: false };
export function useStudyVersions(symbol: string) {
  return useSWR<StudyVersions | null>(isMarketGatewayEnabled() ? ["ew51-versions", symbol] : null, () =>
    fetchMarketJson<StudyVersions>("/api/market/elliott/study/snapshots", { symbol }).catch(() => null), once).data ?? null;
}
export function useStudySnapshot(symbol: string, at: string | null) {
  return useSWR<{ bars: Bar[] }>(at && isMarketGatewayEnabled() ? ["ew51-snapshot", symbol, at] : null, async () => {
    const r = await fetchMarketJson<{ rows: [string, number, number, number, number, number][] }>("/api/market/elliott/study/snapshot", { symbol, at: at! });
    return { bars: r.rows.map(([date, open, high, low, close, volume]) => ({ date, open, high, low, close, volume })) };
  }, once);
}

async function call<T>(path: string, init?: RequestInit): Promise<{ status: number; body: T & { error?: string } } | null> {
  const token = await getAccessToken().catch(() => null);
  if (!token) return null;
  const res = await fetch(marketUrl(path), { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` } });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
/** null = chưa đăng nhập hoặc Gateway chưa có sổ. */
export function useStudyJournal(symbol: string) {
  return useSWR<{ revisions: StudyEntry[] } | null>(isMarketGatewayEnabled() ? ["ew51-journal", symbol] : null, async () => {
    const r = await call<{ revisions: StudyEntry[] }>(`/api/market/elliott/study/journal?symbol=${encodeURIComponent(symbol)}`).catch(() => null);
    return r?.status === 200 && Array.isArray(r.body.revisions) ? r.body : null;
  }, once);
}
export async function addStudyRevision(draft: StudyDraft): Promise<{ error?: string }> {
  const r = await call("/api/market/elliott/study/journal", { method: "POST", body: JSON.stringify(draft) }).catch(() => null);
  if (!r) return { error: "Không gửi được. Bản nháp vẫn còn, thử lại." };
  if (r.status === 409) return { error: r.body.error ?? "Giả thuyết vừa có bản mới hơn. Đã tải lại sổ, hãy xem trước khi khóa." };
  return r.status < 300 ? {} : { error: r.body.error ?? `Máy chủ từ chối (HTTP ${r.status}).` };
}
