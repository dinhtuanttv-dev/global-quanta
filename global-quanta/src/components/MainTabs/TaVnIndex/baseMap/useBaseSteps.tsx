// Thang 4 bước và "Của bạn" trên lớp Nền giá (cờ mtfBaseSteps, T-258). Cờ tắt hoặc lớp tắt: không tính, không gọi máy chủ, không đọc bộ nhớ.
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { buildSteps, type StepsDoc } from "../../../../lib/quant-core/base-map/steps";
import { tickUp } from "../../../../lib/quant-core/base-map/ladderMoney";
import type { BaseMapDoc } from "../../../../lib/quant-core/base-map/types";
import { venueLimitPct, venueOn, type Venue } from "../../../../lib/price-action/market";
import type { VenueMove } from "../../../../lib/price-action/venueMove";
import { stepSceneItems } from "../../../../lib/ta-command-center/chart/baseMapSteps";
import type { SceneItem } from "../../../../lib/ta-command-center/chart/scene";
import type { Timeframe } from "../../../../lib/ta-command-center/TimeframeController";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import { useStructureSummary } from "../../../../hooks/useStructure";
import { lotRows, type MineInput } from "./mineCalc";
import { MINE_KEY, readMine, type Mine } from "./mineStore";

const BaseMapLead = lazy(() => import("./BaseMapLead")); // chỉ tải khi cờ và lớp đang bật
const BaseMapBoard = lazy(() => import("./BaseMapBoard")); // T-262, cờ mtfBaseBoard
const IndexBoard = lazy(() => import("./BaseMapBoard").then((m) => ({ default: m.IndexBoard })));
const StepListFoot = lazy(() => import("./BaseMapSteps").then((m) => ({ default: m.StepList })));

export interface BaseStepsArgs {
  on: boolean; /** Bố cục mới (cờ mtfBaseBoard). */ board?: boolean; /** Hạn sống (cờ mtfBaseLife), chỉ ở bố cục mới. */ life?: boolean; /** Sau phá vỡ và lúc thoát lệnh (cờ mtfBaseExit). */ exit?: boolean; ticker: string; isIndex: boolean; venue: Venue | null; moved: VenueMove | null; timeframe: Timeframe; dailyBars: OhlcvBar[]; dailyForming: boolean; replayIndex: number | null;
  /** Tài liệu Nền giá khung Ngày: lấy cắt lỗ tham chiếu theo phiên. */ base: BaseMapDoc | null; actions: readonly string[]; compact: boolean; today: string;
  marks: boolean; onMarks: (on: boolean) => void; onPickTicker?: (ticker: string) => void;
}
const NONE: SceneItem[] = [];
const EMPTY: Mine = { risk: null, lots: {}, seen: {} };

function useMine(on: boolean): [Mine, (next: Mine) => void] {
  const [mine, setMine] = useState<Mine>(EMPTY), loaded = useRef(false);
  useEffect(() => { if (on && !loaded.current) { loaded.current = true; setMine(readMine()); } }, [on]);
  // Thẻ trình duyệt khác vừa ghi: đọc lại, để lần ghi sau không xoá lệnh của thẻ kia.
  useEffect(() => { if (!on) return; const f = (e: StorageEvent) => { if (e.key === MINE_KEY) setMine(readMine()); }; window.addEventListener("storage", f); return () => window.removeEventListener("storage", f); }, [on]);
  const save = useCallback((next: Mine) => { try { window.localStorage.setItem(MINE_KEY, JSON.stringify(next)); } catch { /* bộ nhớ bị chặn: chỉ mất phần nhớ */ } setMine(next); }, []);
  return [mine, save];
}

export function useBaseSteps(a: BaseStepsArgs): { items: SceneItem[]; panel: ReactNode; /** Danh sách mã, đặt cuối bảng; chỉ có ở bố cục mới. */ foot?: ReactNode } {
  // Chỉ số ở bố cục mới (T-268): chỉ mượn nến đã làm sạch của `doc`, không dùng bước nào.
  const ready = a.on && a.dailyBars.length > 0, on = ready && !a.isIndex, index = ready && a.isIndex && a.board === true, { venue, moved, dailyBars, dailyForming, replayIndex, base } = a, replaying = replayIndex != null;
  const doc = useMemo((): StepsDoc | null => (on || index ? buildSteps(dailyBars, { lastClosed: !dailyForming, limit: venue ? (d) => venueLimitPct(venueOn(venue, moved, d)) : null }) : null), [on, index, dailyBars, dailyForming, venue, moved]);
  // Phát lại: bộ tính tại phiên i chỉ dùng nến tới i, nên đọc thẳng phiên đang dừng.
  const cut = replaying ? dailyBars[replayIndex]?.date : undefined;
  const i = useMemo(() => { if (!doc) return -1; let k = doc.dates.length - 1; while (cut && k >= 0 && doc.dates[k] > cut) k--; return k; }, [doc, cut]);
  const [mine, setMine] = useMine(on), summary = useStructureSummary((on || index) && !replaying);
  const input = useMemo((): MineInput | null => {
    if (!on || !doc || !doc.bars.length || replaying) return null;
    const at = new Map(base?.dates.map((d, k) => [d, base.stop.series[k]]));
    return { ticker: a.ticker, venue, steps: doc, ref: doc.dates.map((d) => at.get(d) ?? null), actions: a.actions, venueAt: (d) => (venue ? venueOn(venue, moved, d) : null) };
  }, [on, doc, replaying, base, a.ticker, venue, moved, a.actions]);
  const lots = mine.lots[a.ticker], held = (lots?.length ?? 0) > 0;
  // Đang giữ thì vạch trên biểu đồ là giá hỏng của lệnh, không phải của thang.
  const own = useMemo(() => (input && lots ? lotRows(input, lots).filter((r) => !r.state.stale && !r.state.failed).map((r) => ({ price: tickUp(venue, r.state.stop), from: r.lot.bought })) : []), [input, lots, venue]);
  const items = useMemo(() => (on && doc && i >= 0 && a.timeframe === "D" ? stepSceneItems(doc, i, { marks: a.marks, compact: a.compact, own, round: (p) => tickUp(venue, p) }) : NONE), [on, doc, i, a.timeframe, a.marks, a.compact, own, venue]);
  const list = { doc: summary.data, loading: summary.isLoading, error: summary.error != null }, Lead = a.board ? BaseMapBoard : BaseMapLead;
  // Danh sách rỗng (máy chủ chưa quét) thì bố cục mới không chiếm chỗ.
  const foot = a.board && !replaying && list.doc?.rows.some((r) => r.b4 !== undefined) ? <Suspense fallback={null}><StepListFoot list={list} ticker={a.ticker} onPick={a.onPickTicker} /></Suspense> : null;
  if (index && doc && i >= 0) return { items: NONE, foot, panel: <Suspense fallback={<p role="status" className="bm-dim">Đang tải bản đồ nền…</p>}><IndexBoard doc={doc} i={i} base={base} life={a.life} /></Suspense> };
  // Trang mở ra ở VN-Index: im lặng thì người dùng tưởng phần này chưa lên.
  if (a.on && a.isIndex) return { items: NONE, panel: <p className="bm-dim" data-testid="bm-lead-index">Thang 4 bước và phần Của bạn chỉ tính cho cổ phiếu, không tính cho chỉ số. Chọn một mã, ví dụ FPT, để xem.</p> };
  if (!on || !doc || i < 0) return { items: NONE, panel: null };
  return { items, ...(a.board ? { foot } : {}), panel: (
    <Suspense fallback={<p role="status" className="bm-dim">Đang tải thang 4 bước…</p>}>
      <Lead base={base} life={a.life} exit={a.exit} ticker={a.ticker} doc={doc} i={i} venue={venue} marks={a.timeframe === "D" ? a.marks : null} onMarks={a.onMarks} input={input} mine={mine} onMine={setMine} today={a.today} held={held}
        list={list} onPick={a.onPickTicker} />
    </Suspense>
  ) };
}
