import { useState } from "react";
import MacroEventsPanel from "../eventResearch/MacroEventsPanel";
import DomesticBrief from "./DomesticBrief";
import MacroPulse from "./MacroPulse";
import MacroStatus from "./MacroStatus";
import MacroUpcoming from "./MacroUpcoming";
import BrokerConsensus from "./BrokerConsensus";
import AiBriefPanel from "../../KetNoiTheGioi/center/AiBriefPanel";

/**
 * Tổng quan vĩ mô — T-039 PR-06 theo phương án A (ba tầng, mẫu MarketCenterPanel):
 *   1. Trạng thái (kỳ, cập nhật, số cũ / chậm công bố) + bản tin mô tả trong nước;
 *   2. dải 6 chỉ số Nhịp vĩ mô (ⓘ nguồn trên từng thẻ);
 *   3. bản tin AI + đồng thuận CTCK (8/12) cạnh mốc công bố gần (4/12); tin vĩ mô mở theo nhu cầu.
 * Phần định lượng ở tab con "Mô hình và giả thuyết" (PR-05), lịch đầy đủ ở "Sự kiện và tin" (PR-04). Chỉ giao diện, không đổi dữ liệu.
 */
export default function MacroHub({ onOpenRadar, onOpenCalendar, onOpenModel }: { onOpenRadar: () => void; onOpenCalendar?: () => void; onOpenModel?: () => void }) {
  const [newsOpen, setNewsOpen] = useState(false);
  return (
    <div data-testid="macro-hub" className="tw-scope flex flex-col gap-4 pb-4">
      <section className="flex flex-col gap-3" data-testid="macro-tier-1">
        <MacroStatus />
        <DomesticBrief />
      </section>
      <div data-testid="macro-tier-2"><MacroPulse /></div>
      <div className="grid items-start gap-4 xl:grid-cols-12" data-testid="macro-tier-3">
        {/* id mh-brief: tab Thế giới cuộn tới đây (KetNoiTheGioiTab). */}
        <div id="mh-brief" className="min-w-0 scroll-mt-4 space-y-4 xl:col-span-8"><AiBriefPanel /><BrokerConsensus /></div>
        {/* Điện thoại: mốc công bố lên trước bản tin AI (bố cục 390px của phương án A). */}
        <div className="order-first flex min-w-0 flex-col gap-3 xl:order-none xl:col-span-4"><MacroUpcoming limit={4} onMore={onOpenCalendar ?? onOpenRadar} /></div>
      </div>
      <section id="mh-news" className="scroll-mt-4 rounded-xl border border-white/10 p-3" data-testid="macro-news">
        <button type="button" aria-expanded={newsOpen} aria-controls={newsOpen ? "mh-news-body" : undefined} onClick={() => setNewsOpen((v) => !v)} data-testid="macro-news-toggle"
          className="flex w-full items-center justify-between gap-2 text-left text-xs font-semibold text-slate-100">
          <span>Tin vĩ mô gần đây</span><span aria-hidden="true" className="text-[11px] font-normal text-slate-400">{newsOpen ? "Thu gọn" : "Mở"}</span>
        </button>
        {/* Chỉ tải tin khi mở — Tổng quan không gọi Event Radar trước khi cần. */}
        {newsOpen && <div id="mh-news-body" className="mt-2">
          <MacroEventsPanel />
          <button type="button" onClick={onOpenRadar} className="mt-2 text-[11px] text-q-text-2 underline decoration-white/20 hover:decoration-white/60">Xem toàn bộ tin và phản ứng giá ở Sự kiện và tin →</button>
        </div>}
      </section>
      {onOpenModel && <button type="button" onClick={onOpenModel} data-testid="macro-open-model" className="self-start text-[11px] text-q-text-2 underline decoration-white/20 hover:decoration-white/60">Nhiệt kế, ma trận tác động, chế độ, kịch bản, báo cáo tháng → Mô hình và giả thuyết</button>}
    </div>
  );
}
