// T-235 PR 3 (FEATURE_TA_BRIEF_AUTOLOAD) — Bản tin nạp lười 2 nguồn Gateway, TÁI DÙNG khoá SWR có sẵn (không thêm route):
//   /structure3/:sym (useStructure3 — bỏ qua khi lớp MTF đã bật và truyền doc vào), /scanner/:sym/volume?detail=summary
//   (cùng khoá FlowCenter). KHÔNG gọi /research/:sym: đo 25/12 mỗi lần gọi làm vòng lặp sự kiện Gateway đứng 2,4–4,3 giây
//   (đọc ledger/outcomes của mã), trong khi Bản tin chỉ cần dòng POC — bỏ dòng đó thay vì làm đứng Gateway mỗi lần đổi mã.
// Debounce mã 500 ms (lướt danh sách không bắn request) và chỉ nạp khi tab trình duyệt đang hiện.
import { useEffect, useState } from "react";
import { useStructure3, type Structure3Doc } from "./useStructure3";
import { useVolumeAnalysis, type VolumeAnalysis } from "./useVolumeAnalysis";
import type { ResearchSymbol } from "./useResearch";
import type { SrcState } from "../lib/ta-command-center/brief/gateway";
import { inTradingWindow } from "../lib/ta-command-center/liveBar";

export const BRIEF_DEBOUNCE_MS = 500;

const visible = () => typeof document === "undefined" || document.visibilityState !== "hidden";

/** Mã sau khi đứng yên `ms` VÀ tab đang hiện; còn lại null (không nạp). */
export function useSettledSymbol(symbol: string | null, on: boolean, ms = BRIEF_DEBOUNCE_MS): string | null {
  const [settled, setSettled] = useState<string | null>(null);
  const [shown, setShown] = useState(visible);
  useEffect(() => {
    const f = () => setShown(visible());
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, []);
  useEffect(() => {
    if (!on || !symbol) { setSettled(null); return; }
    const id = setTimeout(() => setSettled(symbol), ms);
    return () => clearTimeout(id);
  }, [symbol, on, ms]);
  return on && shown && settled === symbol ? settled : null;
}

function src<T>(on: boolean, r: { data?: T; error?: unknown; isLoading?: boolean }): SrcState<T> {
  if (!on) return { state: "off" };
  if (r.data) return { state: "ok", data: r.data };
  if (r.error) return { state: "error", message: String((r.error as Error)?.message ?? r.error) };
  return { state: "loading" };
}

/** `res` luôn "off" (không gọi /research — xem đầu tệp); giữ trường để gatewayLines không đổi chữ ký. */
export interface BriefGateway { s3: SrcState<Structure3Doc>; vol: SrcState<VolumeAnalysis>; res: SrcState<ResearchSymbol> }

/** `structureDoc`: doc MTF TVChartPanel đã nạp (lớp MTF bật) — có thì không gọi lần hai. */
export function useBriefGateway(symbol: string, on: boolean, structureDoc: Structure3Doc | null | undefined): BriefGateway {
  const sym = useSettledSymbol(symbol, on);
  // T-236 (S2): chỉ làm mới 60 giây trong giờ giao dịch — ngoài giờ dữ liệu không đổi, không gọi Gateway mỗi phút cả đêm.
  const refreshMs = inTradingWindow() ? 60_000 : 0;
  const own = useStructure3(sym && !structureDoc ? sym : null, refreshMs);
  const vol = useVolumeAnalysis(sym, sym != null, "summary", refreshMs);
  const pending = on && !sym; // đang chờ debounce / tab ẩn
  const s3: SrcState<Structure3Doc> = structureDoc && on ? { state: "ok", data: structureDoc } : pending ? (on ? { state: "loading" } : { state: "off" }) : src(on, own);
  return {
    s3,
    vol: pending ? { state: "loading" } : src(on, vol),
    res: { state: "off" },
  };
}
