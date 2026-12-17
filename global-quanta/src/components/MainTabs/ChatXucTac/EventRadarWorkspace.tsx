import { useState, type KeyboardEvent, type ReactNode } from "react";
import type { EventRadarEvent } from "../../../hooks/useEventRadar";
import EventRadarPanel from "./EventRadarPanel";
import EventResearchWorkspace from "./eventResearch/EventResearchWorkspace";
import { seedFromEvent, type EventSeed } from "./eventResearch/researchFormat";
import { Microscope, Radar, type LucideIcon } from "lucide-react";

type Section = "radar" | "research";
// Đồng bộ giao diện PR-0b (08/12): biểu tượng thay số thứ tự.
const SECTIONS: readonly [Section, string, LucideIcon][] = [["radar", "Radar sự kiện", Radar], ["research", "Phân tích chuyên sâu", Microscope]];
const KEY = "gq.eventRadar.section.v1";

function readSection(): Section {
  try { return window.localStorage.getItem(KEY) === "research" ? "research" : "radar"; } catch { return "radar"; }
}

/**
 * Event Radar (tab Chất xúc tác › 4) — 30/10/2026 gồm 2 phần:
 *   1. Radar sự kiện · Sự kiện → phản ứng → drift (đang có).
 *   2. Phân tích chuyên sâu — chuyển từ tab Siêu quét AI: Quant Edge H1/H2, ESA cảnh báo bất thường intraday, Sự kiện vĩ mô.
 * Nút "Phân tích chuyên sâu" trên thẻ sự kiện mở phần 2 với đúng mã + thời điểm công bố. Phần 2 chỉ tải khi mở.
 */
export default function EventRadarWorkspace({ radarExtra, initialTicker, forceRadar, extraFirst }: { radarExtra?: ReactNode; initialTicker?: string | null; forceRadar?: boolean; extraFirst?: boolean } = {}) {
  // Mở từ nút "Xem mọi tin của mã" (Tác động) luôn vào danh sách Radar đã lọc, không theo phần đã nhớ (T-039 rà soát #580).
  // T-040 #1: mở từ Tổng quan (forceRadar) cũng vào danh sách.
  const [section, setSectionState] = useState<Section>(() => (initialTicker || forceRadar ? "radar" : readSection()));
  // T-040 #2: nhớ bộ lọc mã hiện hành (người dùng xoá / đổi) để khi quay lại phần danh sách không gắn lại mã ban đầu. Chỉ khi mở có mã.
  const [liveTicker, setLiveTicker] = useState<string | null>(initialTicker ?? null);
  const seeded = initialTicker != null && initialTicker !== "";
  const [seed, setSeed] = useState<EventSeed | null>(null);
  const setSection = (next: Section) => {
    setSectionState(next);
    try { window.localStorage.setItem(KEY, next); } catch { /* chỉ nhớ trong phiên */ }
  };
  const analyze = (event: EventRadarEvent) => { setSeed(seedFromEvent(event)); setSection("research"); };
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const next: Section | null = e.key === "Home" || e.key === "ArrowLeft" ? "radar" : e.key === "End" || e.key === "ArrowRight" ? "research" : null;
    if (!next) return;
    e.preventDefault();
    setSection(next);
    document.getElementById(`event-workspace-${next}-tab`)?.focus();
  };

  return (
    // tw-scope: tab Chất xúc tác nằm ngoài vùng Tailwind — reset toàn cục (App.css) xoá padding/margin của mọi phần tử ngoài .tw-scope.
    <section aria-label="Event Radar và phân tích chuyên sâu" className="tw-scope space-y-3">
      {/* PR-2 (08/12): mục con cấp 2 dùng nút phân đoạn kính .ta-pill-seg (cấp 1 là thanh tab con viên thuốc). */}
      <div role="tablist" aria-label="Các phần Event Radar" className="ta-pill-seg">
        {SECTIONS.map(([id, label, Icon]) => (
          <button key={id} id={`event-workspace-${id}-tab`} type="button" role="tab" aria-selected={section === id}
            aria-controls={`event-workspace-${id}-panel`} tabIndex={section === id ? 0 : -1} onKeyDown={onKeyDown} onClick={() => setSection(id)}
            className="inline-flex items-center gap-1.5">
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />{label}
          </button>
        ))}
      </div>
      <div id={`event-workspace-${section}-panel`} role="tabpanel" aria-labelledby={`event-workspace-${section}-tab`}>
        {/* T-040 #1: mở từ "Xem lịch đầy đủ" (extraFirst) → lịch lên đầu, không phụ thuộc thời điểm Radar tải xong. */}
        {section === "radar" ? <div className="flex flex-col gap-3">{extraFirst && radarExtra}<EventRadarPanel onAnalyzeEvent={analyze} initialTicker={seeded ? liveTicker : initialTicker} onTickerFilterChange={seeded ? setLiveTicker : undefined} />{!extraFirst && radarExtra}</div> : <EventResearchWorkspace seed={seed} />}
      </div>
    </section>
  );
}
