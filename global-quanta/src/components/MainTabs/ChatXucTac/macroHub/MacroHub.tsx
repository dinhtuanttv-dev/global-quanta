import MacroEventsPanel from "../eventResearch/MacroEventsPanel";
import DomesticBrief from "./DomesticBrief";
import MacroPulse from "./MacroPulse";
import MacroUpcoming from "./MacroUpcoming";
import BrokerConsensus from "./BrokerConsensus";
import AiBriefPanel from "../../KetNoiTheGioi/center/AiBriefPanel";

/**
 * Trung tâm vĩ mô (Chất xúc tác › 1) — 31/10/2026. Một đầu mối: bối cảnh thế giới → nhịp số liệu → tin từ Event Radar → lịch công bố →
 * phân tích định lượng (T-039 PR-05: đã chuyển sang tab con "Mô hình và giả thuyết", xem MacroModels.tsx).
 */
export default function MacroHub({ onOpenRadar, onOpenModel }: { onOpenRadar: () => void; onOpenModel?: () => void }) {
  return (
    <div data-testid="macro-hub">
      {/* PR-2 (08/12, docs/ui-sync/02 Q3): tab Vĩ mô chỉ phân tích TRONG NƯỚC — khối "Bối cảnh thế giới hôm nay" chỉ còn ở tab Thế giới,
          thay bằng bản tin ngắn thị trường trong nước (quy tắc, nhãn MÔ TẢ). */}
      <div className="tw-scope flex flex-col gap-4 pb-4">
        <header>
          <h2 style={{ fontSize: 18, fontWeight: 500, letterSpacing: "-0.01em", color: "var(--q-text)" }}>Trung tâm vĩ mô</h2>
          <p className="mt-0.5 text-[11px] text-slate-400">Số liệu, tin tức và lịch công bố của kinh tế Việt Nam và thế giới, cùng phân tích tác động lên chỉ số HOSE. Tham khảo — không phải khuyến nghị đầu tư.</p>
          {/* T-039 PR-05: bỏ thanh neo 10 mục — phần định lượng chuyển sang tab con "Mô hình và giả thuyết". */}
          {onOpenModel && <button type="button" onClick={onOpenModel} data-testid="macro-open-model" className="mt-2 text-[11px] text-q-text-2 underline decoration-white/20 hover:decoration-white/60">Nhiệt kế, ma trận tác động, chế độ, kịch bản, báo cáo tháng → Mô hình và giả thuyết</button>}
        </header>
        <DomesticBrief />
        <MacroPulse />
        <div id="mh-brief" className="min-w-0 scroll-mt-4 space-y-4">
          <AiBriefPanel />
          <BrokerConsensus />
        </div>
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
          <div id="mh-news" className="min-w-0 scroll-mt-4">
            <MacroEventsPanel />
            <button type="button" onClick={onOpenRadar} className="mt-2 text-[11px] text-q-text-2 underline decoration-sky-300/30 hover:decoration-sky-300">Xem toàn bộ tin và phản ứng giá ở Sự kiện và tin →</button>
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            {/* T-039 PR-04: một lịch đầy đủ duy nhất ở Event Radar; ở đây chỉ xem trước 4 mốc. */}
            <MacroUpcoming limit={4} onMore={onOpenRadar} />
          </div>
        </div>
      </div>
    </div>
  );
}
