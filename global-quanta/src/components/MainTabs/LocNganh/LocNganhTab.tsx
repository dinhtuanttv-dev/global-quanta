import { useEffect, useState, useMemo } from "react";
import { useAppStore } from "../../../store/useAppStore";
import { CycleFingerprintTab } from "./CfTab";
import SectorRotationPanel from "./timing/SectorRotationPanel";
import { useSectorLadder, useSectorRrg } from "../../../hooks/useSectorRotation";
import { useSectorTimingSignals } from "../../../hooks/useSectorTimingSignals";
import { useCycleSummary } from "../../../hooks/useCycleSummary";
import type { SectorTimingSignalV2 } from "../../../lib/locnganh/types";
import { isMarketGatewayEnabled } from "../../../services/marketDataClient";
import Top20V2Panel from "./Top20V2Panel";
import { useAlphaTop20 } from "../../../hooks/useAlphaTop20";
import { Orbit, ScanLine, Boxes, Radar, type LucideIcon } from "lucide-react";
import { useMarketFeatures } from "../../../hooks/useMarketFeatures";
import StockGroupsPanel from "./groups/StockGroupsPanel";
import SectorRadarPanel from "./radar/SectorRadarPanel";
import { GlassSubtabs, GlassTabShell } from "../../shared/glass";

type SubTab = "rrg" | "fingerprint" | "groups" | "radar";
const SUBTABS: { id: SubTab; label: string; icon: LucideIcon }[] = [{ id: "rrg", label: "Xoay vòng ngành & Top 20", icon: Orbit }, { id: "fingerprint", label: "Cycle Fingerprint", icon: ScanLine }];
/** NG-v1 (17/12/2026): tab con thứ ba chỉ khi Gateway bật FEATURE_STOCK_GROUPS; tắt -> hai tab như main. */
const GROUPS_TAB: { id: SubTab; label: string; icon: LucideIcon } = { id: "groups", label: "Nhóm cổ phiếu", icon: Boxes };
/** Radar A-r1 (17/12/2026, docs/radar-a): chỉ khi Gateway bật FEATURE_SECTOR_RADAR; tắt -> như main. */
const RADAR_TAB: { id: SubTab; label: string; icon: LucideIcon } = { id: "radar", label: "Radar dẫn dắt", icon: Radar };
/** EC-1: nonce "Chu kỳ →" đã xử lý — để ở mức mô-đun để mở lại tab không tự nhảy sang Cycle Fingerprint lần nữa. */
let handledCycleNonce = 0;

export default function LocNganhTab() {
  const cycleFocus = useAppStore((s) => s.cycleFocus);
  const [subTab, setSubTab] = useState<SubTab>(() => (cycleFocus && cycleFocus.nonce > handledCycleNonce ? "fingerprint" : "rrg"));
  useEffect(() => {
    if (cycleFocus && cycleFocus.nonce > handledCycleNonce) { handledCycleNonce = cycleFocus.nonce; setSubTab("fingerprint"); }
  }, [cycleFocus]);

  const { stockGroups, sectorRadar } = useMarketFeatures();
  const subtabs = [...SUBTABS, ...(stockGroups ? [GROUPS_TAB] : []), ...(sectorRadar ? [RADAR_TAB] : [])];
  const view: SubTab = (subTab === "groups" && !stockGroups) || (subTab === "radar" && !sectorRadar) ? "rrg" : subTab;

  const selectedSectorKey = useAppStore((s) => s.selectedSectorKey);
  const setSelectedSectorKey = useAppStore((s) => s.setSelectedSectorKey);
  const selectTicker = useAppStore((s) => s.selectTicker);

  // L5: ma trận RRG cũ (Yahoo, 1 mã đại diện, 8 ngành) đã gỡ — ngành chọn ở bảng Xoay vòng ngành ICB (mã ICB 4 số)
  const sectorRrg = useSectorRrg();
  const selectedSector = useMemo(() => {
    if (!selectedSectorKey) return null;
    const s = sectorRrg.data?.sectors.find((x) => x.code === selectedSectorKey);
    if (s?.level === 3 && s.parent) {
      const parent = sectorRrg.data?.sectors.find((x) => x.level === 2 && x.code === s.parent);
      return { code: s.parent, name: `${s.name} · lọc theo ICB cấp 2: ${parent?.name ?? s.parent}` };
    }
    return { code: selectedSectorKey, name: s?.name ?? selectedSectorKey };
  }, [selectedSectorKey, sectorRrg.data]);
  const alpha = useAlphaTop20(view === "rrg");
  const gateway = isMarketGatewayEnabled();
  // Giai đoạn C: bối cảnh cho từng mã Top 20 (không cộng vào điểm).
  const ladder = useSectorLadder();
  const timing = useSectorTimingSignals({ enabled: gateway && view === "rrg" });
  const topTickers = useMemo(() => (view === "rrg" ? (alpha.data?.top20 ?? []).map((s) => s.ticker) : []), [alpha.data, view]);
  const cycles = useCycleSummary(topTickers);
  const ctx = useMemo(() => ({
    rrgOf: new Map((sectorRrg.data?.sectors ?? []).map((s) => [s.code, s])),
    ladderOf: new Map((ladder.data?.sectors ?? []).map((s) => [s.code, s])),
    timingOf: timing.bySector as ReadonlyMap<string, SectorTimingSignalV2>,
    cycleOf: new Map((cycles.data?.rows ?? []).map((r) => [r.symbol, r])),
    cycleLoading: cycles.isLoading,
  }), [sectorRrg.data, ladder.data, timing.bySector, cycles.data, cycles.isLoading]);
  const focusSector = useAppStore((s) => s.focusSector);
  const openCycle = (ticker: string) => { selectTicker(ticker); setSubTab("fingerprint"); };
  return (
    <GlassTabShell className="loc-nganh-tab" testId="nganh-root">
      {/* Sub-tab: chỉ điều hướng hiển thị, không ảnh hưởng logic xoay vòng ngành / Top 20. PR-3 (08/12): GlassSubtabs (viên thuốc trong kính). */}
      <GlassSubtabs ariaLabel="Tab con của Ngành" idPrefix="nganh" value={view} onChange={setSubTab} testId="nganh-subtabs"
        items={subtabs.map((t) => ({ id: t.id, label: t.label, icon: <t.icon />, testId: `nganh-view-${t.id}` }))} />
      <div id={`nganh-${view}-panel`} role="tabpanel" aria-labelledby={`nganh-${view}-tab`} className="min-w-0">

      {view === "rrg" && (
        <>
          {gateway && <SectorRotationPanel selectedSector={selectedSectorKey} onFilterSector={(code) => setSelectedSectorKey(code === selectedSectorKey ? null : code)} />}
          {alpha.data
            ? <Top20V2Panel data={alpha.data} selectedSector={selectedSector} onClearSector={() => setSelectedSectorKey(null)} onSelectTicker={selectTicker}
              onRefresh={() => { void alpha.refresh(); }} refreshing={alpha.isValidating}
              ctx={ctx} onOpenSector={focusSector} onOpenCycle={openCycle} />
            : <div className="t1-state-msg">{alpha.error ? `Không tải được Top 20: ${alpha.error.message}` : "Đang tải Top 20…"}</div>}
        </>
      )}

      {view === "fingerprint" && <CycleFingerprintTab />}
      {view === "groups" && <StockGroupsPanel onSelectTicker={selectTicker} />}
      {view === "radar" && <SectorRadarPanel onSelectTicker={selectTicker} />}
      </div>
    </GlassTabShell>
  );
}
