"use client";
import { useState } from "react";
import { Crosshair, Landmark, MessagesSquare, Radar } from "lucide-react";
import MacroHub from "./macroHub/MacroHub";
import CatalystChatPanel from "./CatalystChatPanel";
import ImpactBoard from "./ImpactBoard";
import EventRadarWorkspace from "./EventRadarWorkspace";
import { CatalystEventsSection, CatalystImpactSection } from "./CatalystSections";
import { GlassSubtabs, GlassTabShell, type GlassSubtabItem } from "../../shared/glass";

type SubTab = "macro" | "impact" | "radar" | "chat";
// Z3 (2026-10-17): thêm "Tác động ngành & cổ phiếu" (ghép chiến lược thế giới + hàng hoá + xúc tác theo ICB) — đầu mối từ vĩ mô tới mã.
// Đồng bộ giao diện PR-2 (08/12, docs/ui-sync/02 Q4): gỡ tab con "Chất xúc tác hiện tại"; khối của nó chuyển sang Tác động (bản đồ nhiệt, thẻ ngành…),
// Event Radar (sự kiện trong nước, công bố, nguồn mới nổi) và Phân tích vĩ mô (lịch) — xem CatalystSections.tsx.
const SUB_TABS: readonly GlassSubtabItem<SubTab>[] = [
  { id: "macro", label: "Phân tích vĩ mô", icon: <Landmark /> },
  { id: "impact", label: "Tác động ngành & cổ phiếu", icon: <Crosshair /> },
  { id: "radar", label: "Event Radar", icon: <Radar /> },
  { id: "chat", label: "Hỏi đáp xúc tác", icon: <MessagesSquare /> },
];

export default function ChatXucTacTab() {
  const [activeSubTab, setActiveSubTab] = useState<SubTab>("macro");
  const [seed, setSeed] = useState<string | null>(null);
  const askAi = (question: string) => { setSeed(question); setActiveSubTab("chat"); };

  return (
    <GlassTabShell className="cxt-root" testId="macro-tab-root">
      <GlassSubtabs ariaLabel="Chất xúc tác" idPrefix="chat-xuc-tac" value={activeSubTab} onChange={setActiveSubTab} items={SUB_TABS} />

      <section id={`chat-xuc-tac-${activeSubTab}-panel`} role="tabpanel" aria-labelledby={`chat-xuc-tac-${activeSubTab}-tab`} tabIndex={0} className="flex min-w-0 flex-col gap-3">
        {/* X2: API vĩ mô chạy trên Market Gateway (/api/macro/*) */}
        {activeSubTab === "macro" && <MacroHub onOpenRadar={() => setActiveSubTab("radar")} />}
        {activeSubTab === "impact" && <><ImpactBoard onAsk={askAi} /><CatalystImpactSection /></>}
        {/* Event Radar: tổng hợp tin & công bố gắn nguồn, phân tích phản ứng H1 + sự kiện trong nước (chuyển từ tab con xúc tác cũ) */}
        {activeSubTab === "radar" && <EventRadarWorkspace radarExtra={<CatalystEventsSection />} />}
        {/* X4/Z2: Claude hoặc Gemini + công cụ vĩ mô, thế giới, ngành ICB (Gateway) & xúc tác (snapshot engine) */}
        {activeSubTab === "chat" && <CatalystChatPanel seedQuestion={seed} onSeedConsumed={() => setSeed(null)} />}
      </section>
    </GlassTabShell>
  );
}
