"use client";
import { useCallback, useEffect, useState } from "react";
import { Crosshair, FlaskConical, Landmark, MessagesSquare, Radar } from "lucide-react";
import MacroHub from "./macroHub/MacroHub";
import MacroModels from "./macroHub/MacroModels";
import CatalystChatPanel from "./CatalystChatPanel";
import ImpactBoard from "./ImpactBoard";
import ImpactWorkspace from "./ImpactWorkspace";
import { useMarketFeatures } from "../../../hooks/useMarketFeatures";
import { EMPTY_SELECTION, readImpactUrl, writeImpactUrl, type ImpactSelection, type MacroView } from "../../../lib/catalyst/impactUrl";
import EventRadarWorkspace from "./EventRadarWorkspace";
import { CatalystEventsSection, CatalystImpactSection, MacroCalendarFull } from "./CatalystSections";
import { GlassSubtabs, GlassTabShell, type GlassSubtabItem } from "../../shared/glass";

type SubTab = MacroView;
// Z3 (2026-10-17): thêm "Tác động ngành & cổ phiếu" (ghép chiến lược thế giới + hàng hoá + xúc tác theo ICB) — đầu mối từ vĩ mô tới mã.
// Đồng bộ giao diện PR-2 (08/12, docs/ui-sync/02 Q4): gỡ tab con "Chất xúc tác hiện tại"; khối của nó chuyển sang Tác động (bản đồ nhiệt, thẻ ngành…),
// Event Radar (sự kiện trong nước, công bố, nguồn mới nổi) và Phân tích vĩ mô (lịch) — xem CatalystSections.tsx.
const SUB_TABS: readonly GlassSubtabItem<SubTab>[] = [
  // T-039 PR-05: 4 + 1 tab (Tổng quan · Sự kiện và tin · Mô hình và giả thuyết · Tác động, + Hỏi đáp). id giữ nguyên để URL cũ mở đúng.
  { id: "macro", label: "Tổng quan", icon: <Landmark /> },
  { id: "radar", label: "Sự kiện và tin", icon: <Radar /> },
  { id: "model", label: "Mô hình và giả thuyết", icon: <FlaskConical /> },
  { id: "impact", label: "Tác động ngành & cổ phiếu", icon: <Crosshair /> },
  { id: "chat", label: "Hỏi đáp xúc tác", icon: <MessagesSquare /> },
];

export default function ChatXucTacTab() {
  // A2 (FEATURE_IMPACT_V2): tab con + lựa chọn của Tác động đọc từ URL và giữ khi chuyển tab con. Tắt công tắc = y như main.
  const { impactV2 } = useMarketFeatures();
  const [activeSubTab, setActiveSubTab] = useState<SubTab>("macro");
  const [seed, setSeed] = useState<string | null>(null);
  const [sel, setSel] = useState<ImpactSelection>(EMPTY_SELECTION);
  const [urlRead, setUrlRead] = useState(false);
  useEffect(() => {
    if (!impactV2 || urlRead) return;
    const u = readImpactUrl(window.location.search);
    if (u.view) setActiveSubTab(u.view);
    setSel(u.sel);
    setUrlRead(true);
  }, [impactV2, urlRead]);
  useEffect(() => {
    if (!impactV2 || !urlRead) return;
    const next = writeImpactUrl(window.location.search, activeSubTab, sel);
    if (next !== window.location.search) window.history.replaceState(window.history.state, "", `${window.location.pathname}${next}${window.location.hash}`);
  }, [impactV2, urlRead, activeSubTab, sel]);
  const onSel = useCallback((s: ImpactSelection) => setSel(s), []);
  // Chỉ nút "Xem mọi tin của mã" mới điền sẵn mã cho Radar; mở tab Radar thường thì như main.
  const [radarTicker, setRadarTicker] = useState<string | null>(null);
  // T-040 #1: nút từ Tổng quan (lịch đầy đủ / mọi tin) luôn mở phần danh sách Radar, không theo phần "chuyên sâu" đã nhớ.
  const [radarForce, setRadarForce] = useState<null | "list" | "calendar">(null);
  const pickSubTab = (t: SubTab) => { setRadarTicker(null); setRadarForce(null); setActiveSubTab(t); };
  const openRadar = (focus: "list" | "calendar") => { setRadarTicker(null); setRadarForce(focus); setActiveSubTab("radar"); };
  useEffect(() => {
    if (activeSubTab !== "radar" || radarForce !== "calendar") return;
    // Lịch đã lên đầu (extraFirst) nên vị trí không bị nội dung tải sau đẩy lệch: cuộn tới lịch (trang có thể đang cuộn sâu từ Tổng quan) + chuyển tiêu điểm.
    const id = window.requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>('[data-testid="macro-calendar-full"]');
      el?.scrollIntoView?.({ block: "start" });
      el?.focus?.({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(id);
  }, [activeSubTab, radarForce]);
  const askAi = (question: string) => { setSeed(question); setActiveSubTab("chat"); };

  return (
    <GlassTabShell className="cxt-root" testId="macro-tab-root">
      {/* T41-1: chỉ tab Vĩ mô bật revealActive — 4 tab khác dùng GlassSubtabs giữ nguyên. */}
      <GlassSubtabs ariaLabel="Chất xúc tác" idPrefix="chat-xuc-tac" value={activeSubTab} onChange={pickSubTab} items={SUB_TABS} revealActive />

      <section id={`chat-xuc-tac-${activeSubTab}-panel`} role="tabpanel" aria-labelledby={`chat-xuc-tac-${activeSubTab}-tab`} tabIndex={0} className="flex min-w-0 flex-col gap-3">
        {/* X2: API vĩ mô chạy trên Market Gateway (/api/macro/*) */}
        {activeSubTab === "macro" && <MacroHub onOpenRadar={() => openRadar("list")} onOpenCalendar={() => openRadar("calendar")} onOpenModel={() => pickSubTab("model")} />}
        {activeSubTab === "model" && <MacroModels />}
        {activeSubTab === "impact" && (impactV2 ? <ImpactWorkspace onAsk={askAi} sel={sel} onSel={onSel} onOpenRadar={() => { setRadarForce(null); setRadarTicker(sel.ticker); setActiveSubTab("radar"); }} /> : <><ImpactBoard onAsk={askAi} /><CatalystImpactSection /></>)}
        {/* Event Radar: tổng hợp tin & công bố gắn nguồn, phân tích phản ứng H1 + sự kiện trong nước (chuyển từ tab con xúc tác cũ) */}
        {activeSubTab === "radar" && <EventRadarWorkspace radarExtra={<><MacroCalendarFull /><CatalystEventsSection /></>} initialTicker={impactV2 ? radarTicker : undefined} forceRadar={radarForce != null} extraFirst={radarForce === "calendar"} />}
        {/* X4/Z2: Claude hoặc Gemini + công cụ vĩ mô, thế giới, ngành ICB (Gateway) & xúc tác (snapshot engine) */}
        {activeSubTab === "chat" && <CatalystChatPanel seedQuestion={seed} onSeedConsumed={() => setSeed(null)} />}
      </section>
    </GlassTabShell>
  );
}
