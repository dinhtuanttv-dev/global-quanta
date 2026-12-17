import { MacroCenterTab } from "../../../../macro-center/src/ui/MacroCenterTab";
import { getMarketGateway } from "../../../../config/marketGateway";
import MacroEventsPanel from "../eventResearch/MacroEventsPanel";
import DomesticBrief from "./DomesticBrief";
import MacroPulse from "./MacroPulse";
import MacroUpcoming from "./MacroUpcoming";
import BrokerConsensus from "./BrokerConsensus";
import AiBriefPanel from "../../KetNoiTheGioi/center/AiBriefPanel";

// Mục lục: mh-* (tổng quan) + mc-* (id tiêu đề có sẵn của phần phân tích định lượng).
const SECTIONS: readonly [string, string][] = [
  ["mh-pulse", "Nhịp vĩ mô"], ["mh-brief", "Bản tin & đồng thuận"], ["mh-news", "Tin vĩ mô"], ["mh-calendar", "Lịch"], ["mc-thermo", "Nhiệt kế"], ["mc-matrix", "Ma trận tác động"],
  ["mc-regime", "Chế độ"], ["mc-scn", "Kịch bản"], ["mc-report", "Báo cáo tháng"], ["mc-src", "Nguồn dữ liệu"],
];

/**
 * Trung tâm vĩ mô (Chất xúc tác › 1) — 31/10/2026. Một đầu mối: bối cảnh thế giới → nhịp số liệu → tin từ Event Radar → lịch công bố →
 * phân tích định lượng có sẵn (nhiệt kế, ma trận, chế độ, kịch bản, báo cáo). Phần phân tích giữ giao diện riêng (.mc) nên nằm ngoài tw-scope.
 */
export default function MacroHub({ onOpenRadar }: { onOpenRadar: () => void }) {
  const go = (id: string) => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };
  return (
    <div data-testid="macro-hub">
      {/* PR-2 (08/12, docs/ui-sync/02 Q3): tab Vĩ mô chỉ phân tích TRONG NƯỚC — khối "Bối cảnh thế giới hôm nay" chỉ còn ở tab Thế giới,
          thay bằng bản tin ngắn thị trường trong nước (quy tắc, nhãn MÔ TẢ). */}
      <div className="tw-scope flex flex-col gap-4 pb-4">
        <header>
          <h2 style={{ fontSize: 18, fontWeight: 500, letterSpacing: "-0.01em", color: "var(--q-text)" }}>Trung tâm vĩ mô</h2>
          <p className="mt-0.5 text-[11px] text-slate-400">Số liệu, tin tức và lịch công bố của kinh tế Việt Nam và thế giới, cùng phân tích tác động lên chỉ số HOSE. Tham khảo — không phải khuyến nghị đầu tư.</p>
          {/* PR-2: thanh neo một dòng, cuộn ngang khi chật (thay 9 chip xuống dòng, bỏ màu hổ phách khi rê chuột). */}
          <nav aria-label="Mục trong Trung tâm vĩ mô" className="q-anchor-bar mt-3" data-testid="macro-anchor-bar">
            {SECTIONS.map(([id, label]) => <button key={id} type="button" onClick={() => go(id)}>{label}</button>)}
          </nav>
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
            <button type="button" onClick={onOpenRadar} className="mt-2 text-[11px] text-q-text-2 underline decoration-sky-300/30 hover:decoration-sky-300">Xem toàn bộ tin và phản ứng giá trong Event Radar →</button>
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            {/* T-039 PR-04: một lịch đầy đủ duy nhất ở Event Radar; ở đây chỉ xem trước 4 mốc. */}
            <MacroUpcoming limit={4} onMore={onOpenRadar} />
          </div>
        </div>
      </div>
      <MacroCenterTab baseUrl={getMarketGateway().baseUrl} embedded />
    </div>
  );
}
