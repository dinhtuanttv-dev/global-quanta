import useSWR from "swr";
import { fetchMarketJson } from "../../../../services/marketDataClient";
import RetryAlert from "./RetryAlert";
import { upcomingEvents, type MacroCalendarItem, type MacroCalendarResponse } from "./macroHubData";

const whenVi = (d: number) => d === 0 ? "Hôm nay" : d === 1 ? "Ngày mai" : `Còn ${d} ngày`;
const dateVi = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function Row({ e }: { e: MacroCalendarItem }) {
  const signal = e.kind === "alert" || e.kind === "regime"; // tín hiệu từ số liệu thật, không phải lịch công bố
  return (
    <li className="flex items-start gap-3 border-t border-white/5 py-2 first:border-t-0" data-testid="macro-upcoming-row">
      <div className="w-12 shrink-0 text-center">
        <p className="text-xs font-semibold tabular-nums text-slate-100">{dateVi(e.date)}</p>
        <p className="text-[11px] text-slate-500">{whenVi(e.daysRemaining)}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] leading-snug text-slate-100">{e.title}</p>
        {/* T-040 #14: không dùng xanh/đỏ (tăng/giảm) cho loại mốc — tín hiệu = cảnh báo, ước tính = trung tính, chính thức = mint (đã xác nhận). */}
        <p className="mt-0.5 text-[11px]" data-kind={signal ? "signal" : e.estimated ? "estimated" : "official"} style={{ color: signal ? "var(--q-warn)" : e.estimated ? "var(--q-text-3)" : "var(--ta-mint)" }}>{signal ? "Tín hiệu từ số liệu" : e.estimated ? "Ngày ước tính" : "Ngày chính thức"}{e.country ? ` · ${e.country}` : ""}</p>
      </div>
    </li>
  );
}

/** Lịch vĩ mô sắp tới: lịch hợp nhất trên Gateway — FOMC (ngày chính thức), GSO/NHNN/PMI (ước tính, ghi rõ), cảnh báo vĩ mô.
 * T-039 PR-04: `limit` + `onMore` = bản xem trước ở Tổng quan (lịch đầy đủ chỉ ở Event Radar). Không truyền = lịch đầy đủ như cũ. */
export default function MacroUpcoming({ limit, onMore }: { limit?: number; onMore?: () => void } = {}) {
  const { data, error, isLoading, mutate } = useSWR<MacroCalendarResponse>(["macro-upcoming"], () => fetchMarketJson<MacroCalendarResponse>("/api/macro/catalyst-events", { horizonDays: 60 }), {
    revalidateOnFocus: false, dedupingInterval: 5 * 60_000, refreshInterval: 60 * 60_000, keepPreviousData: true,
  });
  const all = upcomingEvents(data);
  const rows = limit != null ? all.slice(0, Math.max(0, limit)) : all;
  const preview = limit != null;
  return (
    <section aria-labelledby="mh-calendar" className="scroll-mt-4 rounded-xl border border-white/10 bg-slate-950/70 p-4" data-testid={preview ? "macro-upcoming-preview" : "macro-upcoming"}>
      <h3 id="mh-calendar" className="text-xs font-semibold text-slate-100">{preview ? "Sắp công bố" : "Lịch vĩ mô sắp tới"}</h3>
      <p className="mb-2 text-[11px] text-slate-400">{preview ? (data && all.length > 0 ? `${rows.length}/${all.length} mốc gần nhất trong 60 ngày tới.` : "Mốc gần nhất trong 60 ngày tới.") : "Công bố số liệu và họp chính sách trong 60 ngày tới."}</p>
      {error && <RetryAlert testId={preview ? "macro-upcoming-preview-error" : "macro-upcoming-error"} title={data ? "Không cập nhật được lịch — đang hiện dữ liệu lần trước" : "Không tải được lịch vĩ mô"} detail={error.message} onRetry={() => mutate?.()} />}
      {isLoading && !data && <p className="text-[11px] text-slate-400">Đang tải…</p>}
      {data && rows.length === 0 && <p className="text-[11px] text-slate-400">Chưa có sự kiện trong 60 ngày tới.</p>}
      {rows.length > 0 && <ul>{rows.map((e) => <Row key={e.id} e={e} />)}</ul>}
      {!preview && data?.caveat && <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{data.caveat}</p>}
      {preview && onMore && <button type="button" onClick={onMore} data-testid="macro-upcoming-more" className="mt-2 text-[11px] text-q-text-2 underline decoration-white/20 hover:decoration-white/60">Xem lịch đầy đủ ở Sự kiện và tin →</button>}
    </section>
  );
}
