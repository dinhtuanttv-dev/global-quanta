// Cycle3D v1.3 — đọc bản tóm tắt toàn universe (/api/market/cycle3d-summary, job scanPhaseStack 15:50) và chi tiết một mã
// (/api/market/cycle3d/:symbol) cho bảng 3D. Chỉ gọi mạng khi Gateway bật FEATURE_CYCLE3D; tắt thì giao diện giữ nguyên như trước tích hợp.
// Mọi nhãn chỉ MÔ TẢ cho tới khi giả thuyết tương ứng ĐẠT trên tập khóa (trang_thai_bang_chung của từng dòng).
import useSWR from "swr";
import { marketUrl } from "../services/marketDataClient";
import { useMarketFeatures } from "./useMarketFeatures";
import type { Cycle3DRecord, Cycle3DSummaryRow, StructureView, Trajectory, WeekState } from "../lib/quant-core/cycle3d";
import type { EvidenceLevel } from "../lib/quant-core/phaseCore/evidence";

export interface Cycle3dSummaryDoc {
  engine: "cycle3d"; ruleVersion: string; cfgHash: string; generatedAt: string; asOf: string;
  evidence: EvidenceLevel; statuses?: Record<string, EvidenceLevel>; schools?: string[] | null;
  rows: Cycle3DSummaryRow[]; skipped: string[]; counts: Record<string, number>; tuyenBo: string; canhBao?: string[];
}
export type Cycle3dDetail = Pick<Cycle3DRecord, "symbol" | "asOf" | "ruleVersion" | "cfgHash" | "views" | "ensemble" | "statuses"> & { row: Cycle3DSummaryRow; trajectory: Trajectory; history?: WeekState[]; structure?: StructureView };
/** history: trạng thái 104 tuần (nhân quả) để tô màu bảng 3D. Gateway cũ không gửi: giao diện tô theo vị trí giá.
 *  structure: lớp cấu trúc (lõi v1.2: giai đoạn, 11 pha con, vùng, kịch bản), chỉ có khi Gateway bật FEATURE_CYCLE3D_PHA. Không có thì giao diện y như trước. */

const fetcher = async <T,>(url: string): Promise<T> => {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) { const body = await res.json().catch(() => ({})); throw new Error((body as { error?: string }).error || `Gateway trả HTTP ${res.status}`); }
  return res.json();
};

export function useCycle3dSummary(want = true) {
  const features = useMarketFeatures();
  const enabled = want && features.cycle3d;
  const { data, error, isLoading } = useSWR<Cycle3dSummaryDoc>(enabled ? marketUrl("/api/market/cycle3d-summary") : null, fetcher,
    { refreshInterval: 10 * 60_000, revalidateOnFocus: false, dedupingInterval: 5 * 60_000 });
  const byTicker = new Map((data?.rows ?? []).map((r) => [r.ma, r]));
  return { enabled, data, byTicker, error: error as Error | undefined, isLoading };
}

export function useCycle3dDetail(symbol: string | null) {
  const features = useMarketFeatures();
  const ok = !!symbol && /^[A-Z0-9]{2,10}$/.test(symbol) && features.cycle3d;
  const { data, error, isLoading } = useSWR<Cycle3dDetail>(ok ? marketUrl(`/api/market/cycle3d/${symbol}`) : null, fetcher,
    { revalidateOnFocus: false, dedupingInterval: 5 * 60_000 });
  return { data, error: error as Error | undefined, isLoading };
}

/** Cửa sổ thời gian chỉ được hiện khi C3D/H-ENS-3 ĐÃ KIỂM ĐỊNH (đặc tả 7, quy tắc hiển thị). Mọi trường hợp khác: ẩn. */
export const windowAllowed = (statuses: Record<string, EvidenceLevel> | undefined | null) => statuses?.["C3D/H-ENS-3"] === "DA_KIEM_DINH";
