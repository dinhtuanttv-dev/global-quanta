// Đồng bộ giao diện PR-2 (08/12, docs/ui-sync/02 Q4): gỡ tab con "Chất xúc tác hiện tại" — các khối của nó chuyển sang tab con hợp lý, không mất tính năng:
//   • CatalystImpactSection  -> "Tác động ngành & cổ phiếu": bản đồ nhiệt, mã tăng/giảm hạng, cổ phiếu hưởng lợi, thẻ ngành + tìm kiếm, ngành chưa ánh xạ.
//   • CatalystEventsSection  -> "Event Radar": sự kiện trong nước, theo dõi công bố thông tin, nguồn / ngành mới nổi.
//   • CatalystMacroCalendar  -> "Phân tích vĩ mô", ngay dưới Lịch vĩ mô sắp tới.
// Cùng một bộ đệm SWR (useCatalystData) nên mở nhiều phần không gọi thêm API.
import { useCatalystData } from "../../../hooks/useCatalystData";
import { useCatalystSearch } from "../../../hooks/useCatalystSearch";
import { useLiveFreshness } from "../../../hooks/useLiveFreshness";
import { useCatalystHeatmap } from "../../../hooks/useCatalystHeatmap";
import { useTopBeneficiaries } from "../../../hooks/useTopBeneficiaries";
import { useDomesticEvents } from "../../../hooks/useDomesticEvents";
import SectorCard from "./SectorCard";
import EmergingSourceRow from "./EmergingSourceRow";
import MoversList from "./MoversList";
import UnmappedSectorsPanel from "./UnmappedSectorsPanel";
import MacroCalendarPanel from "./MacroCalendarPanel";
import MacroUpcoming from "./macroHub/MacroUpcoming";
import CatalystHeatmap from "./CatalystHeatmap";
import TopBeneficiariesPanel from "./TopBeneficiariesPanel";
import DomesticEventsPanel from "./DomesticEventsPanel";
import MarketAnnouncementWatchPanel from "./MarketAnnouncementWatchPanel";
import CatalystSkeleton from "./CatalystSkeleton";
import CatalystErrorBoundary from "./CatalystErrorBoundary";
import RetryButton from "./RetryButton";
import { CATALYST_EVIDENCE as EV } from "./catalystEvidence";
import type { CatalystSector } from "../../../types/catalyst";
import { EvidenceBadge, GlassAlert, GlassCard } from "../../shared/glass";

const pctVi = (x: number, d = 1) => `${x >= 0 ? "+" : ""}${(x * 100).toLocaleString("vi-VN", { maximumFractionDigits: d })}%`;
const ageText = (m: number | null | undefined) => (m != null && m >= 120 ? `${Math.round(m / 60)} giờ` : `${m ?? "?"} phút`);

/** X6: nhãn bằng chứng của chiều tác động (kiểm định đặt trước) — nhãn THỬ NGHIỆM thu gọn + giải thích trong chi tiết. */
export function EvidenceNote() {
  return (
    <details className="text-[11px]" style={{ color: "var(--q-text-3)" }}>
      <summary style={{ cursor: "pointer" }}>Vì sao chiều "tích cực / tiêu cực" chỉ để tham khảo</summary>
      <p style={{ margin: "4px 0 0", lineHeight: 1.5 }}>
        Kiểm định đặt trước ({EV.window}) cho lợi suất vượt VN-Index 20 phiên theo chiều tín hiệu {pctVi(EV.prereg.meanSar20)} (KTC95 {pctVi(EV.prereg.ci95[0])} … {pctVi(EV.prereg.ci95[1])}, n = {EV.prereg.n20}).
        Rà soát nguồn gốc sau đó phát hiện {EV.seedSignals} tín hiệu đến từ dữ liệu mẫu bịa (đã gỡ). Loại chúng và tin trung lập, mẫu sạch còn {EV.clean.n20} tín hiệu — dưới ngưỡng {EV.minN} đã đăng ký
        ({pctVi(EV.clean.meanSar20)}, KTC95 {pctVi(EV.clean.ci95[0])} … {pctVi(EV.clean.ci95[1])}). Chấm lại bằng kiểm định tiến khi đủ {EV.minN} tín hiệu sạch.
        "Tỷ lệ thắng" trên thẻ là tỷ lệ tăng giá thô 5 phiên, không phải lợi suất vượt trội. Không phải khuyến nghị đầu tư.
      </p>
    </details>
  );
}

const BADGE = <EvidenceBadge kind="exploratory" label="THỬ NGHIỆM" title='Chiều "tích cực / tiêu cực" của engine chưa được kiểm chứng đủ mẫu sạch.' />;

/** Trạng thái tải / lỗi chung của snapshot xúc tác. Trả null khi đã có snapshot. */
function SnapshotState() {
  const { snapshot, noDataYet, transientError, isLoading, error, refresh } = useCatalystData();
  if (snapshot) return null;
  if (isLoading) return <CatalystSkeleton />;
  if (error || transientError) return <GlassAlert tone="danger" title="Không tải được chất xúc tác">{error ? `Lỗi kết nối: ${String(error)}` : transientError}<div className="mt-1"><RetryButton onRetry={() => refresh()} /></div></GlassAlert>;
  if (noDataYet) return <p className="text-[12px]" style={{ color: "var(--q-text-3)" }}>{noDataYet}</p>;
  return null;
}

function StaleAlert() {
  const { snapshot } = useCatalystData();
  if (!snapshot?.isStale) return null;
  return <GlassAlert tone="warn">Dữ liệu xúc tác cũ ({ageText(snapshot.ageMinutes)} trước) — lần quét gần nhất có thể đã thất bại.</GlassAlert>;
}

/** `query` (A2): từ khoá do ô tìm chung điều khiển — khi có, ẩn ô tìm riêng và hiện dòng "Đang lọc theo …"; để trống = y như main. */
/** `merged` (A3): ẩn danh sách mã, bản đồ nhiệt, Top hưởng lợi — các khối này đã có trong bảng mã / bảng ngành của ImpactWorkspace. `sectorFilter`: chỉ giữ thẻ ngành của ICB đang chọn. */
export function CatalystImpactSection({ query: external, hideEvidence = false, merged = false, sectorFilter }: { query?: string; hideEvidence?: boolean; merged?: boolean; sectorFilter?: (s: CatalystSector) => boolean } = {}) {
  const { snapshot } = useCatalystData();
  const { query, setQuery, filteredSectors: searched } = useCatalystSearch(snapshot?.sectors ?? [], snapshot?.emerging ?? [], external);
  const filteredSectors = sectorFilter ? searched.filter(sectorFilter) : searched;
  const freshnessLabel = useLiveFreshness(snapshot?.scannedAt);
  const heatmapCells = useCatalystHeatmap(snapshot?.sectors ?? []);
  const topBeneficiaries = useTopBeneficiaries(snapshot?.tickerImpacts, snapshot?.sectors ?? []);
  return (
    <GlassCard testId="catalyst-impact" id="catalyst-impact" title="Chất xúc tác theo ngành & cổ phiếu" subtitle={snapshot ? `Catalyst engine · cập nhật ${freshnessLabel}` : "Catalyst engine"} right={BADGE}>
      <div className="flex flex-col gap-3">
        {!hideEvidence && <EvidenceNote />}
        <SnapshotState />
        {snapshot && (
          <CatalystErrorBoundary>
            <StaleAlert />
            {snapshot.sanitized && (
              <p role="note" className="text-[11px]" style={{ color: "var(--q-text-2)" }}>
                Đã ẩn {snapshot.sanitized.removedCards} thẻ và {snapshot.sanitized.removedMovers} mục tăng/giảm hạng. {snapshot.sanitized.reason}
              </p>
            )}
            {!snapshot.sanitized && (
              <div className="flex flex-wrap gap-4 text-[12px]" style={{ color: "var(--q-text-3)" }}>
                <span>Tích cực: <b style={{ color: "var(--positive)" }}>{snapshot.totalBenefitCount}</b></span>
                <span>Tiêu cực: <b style={{ color: "var(--negative)" }}>{snapshot.totalHarmCount}</b></span>
              </div>
            )}
            {!merged && <MoversList upMovers={snapshot.upMovers} downMovers={snapshot.downMovers} />}
            {!merged && <CatalystHeatmap cells={heatmapCells} />}
            {!merged && <TopBeneficiariesPanel rows={topBeneficiaries} />}
            <div className="flex flex-wrap items-center justify-between gap-2" style={{ marginTop: 6 }}>
              <p className="text-[11px] font-medium" style={{ color: "var(--q-text-3)" }}>Theo ngành</p>
              {external === undefined ? <input type="search" placeholder="Tìm theo mã cổ phiếu hoặc tên ngành…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Tìm chất xúc tác theo mã hoặc ngành"
                data-testid="catalyst-search"
                style={{ flex: "1 1 260px", maxWidth: 420, height: 32, padding: "0 12px", fontSize: 12, background: "var(--ta-glass-2)", border: "1px solid var(--q-line-2)", borderRadius: 999, color: "var(--q-text)", outline: "none" }} />
                : external.trim() ? <span className="text-[11px]" data-testid="catalyst-filter-note" style={{ color: "var(--q-text-3)" }}>Đang lọc theo “{external.trim()}” ({filteredSectors.length} ngành)</span> : null}
            </div>
            {filteredSectors.length === 0 && <p className="text-[12px]" style={{ color: "var(--q-text-3)" }}>Không tìm thấy kết quả phù hợp.</p>}
            <div>{filteredSectors.map((s) => <SectorCard key={s.sector} sector={s} />)}</div>
            <UnmappedSectorsPanel ingest={snapshot.ingestResult} />
          </CatalystErrorBoundary>
        )}
      </div>
    </GlassCard>
  );
}

export function CatalystEventsSection() {
  const { snapshot } = useCatalystData();
  const { events: domesticEvents } = useDomesticEvents();
  const emerging = snapshot?.emerging ?? [];
  return (
    <GlassCard testId="catalyst-events" id="catalyst-events" title="Sự kiện trong nước & công bố thông tin" subtitle="Sự kiện doanh nghiệp, theo dõi công bố, nguồn mới nổi" right={BADGE}>
      <div className="flex flex-col gap-3">
        <StaleAlert />
        <CatalystErrorBoundary>
          <DomesticEventsPanel events={domesticEvents} />
          <MarketAnnouncementWatchPanel />
          {emerging.length > 0 && (
            <div>
              <p className="text-[11px] font-medium" style={{ color: "var(--q-text-3)", marginBottom: 6 }}>Ngành mới nổi</p>
              {emerging.map((s) => <EmergingSourceRow key={s.sourceId} source={s} />)}
            </div>
          )}
        </CatalystErrorBoundary>
      </div>
    </GlassCard>
  );
}

export function CatalystMacroCalendar() {
  const { snapshot } = useCatalystData();
  if (!snapshot?.upcomingEvents?.length) return null;
  return <CatalystErrorBoundary><MacroCalendarPanel events={snapshot.upcomingEvents} /></CatalystErrorBoundary>;
}

/** T-039 PR-04: lịch vĩ mô đầy đủ duy nhất của tab (ở Event Radar). Lịch Gateway là chính; sự kiện chính sách của engine xúc tác
 *  giữ nguyên dữ liệu, đặt trong phần mở thêm (chưa chắc trùng từng bản ghi với lịch Gateway nên không gộp cơ học). */
export function MacroCalendarFull() {
  const { snapshot } = useCatalystData();
  const n = snapshot?.upcomingEvents?.length ?? 0;
  return (
    <div className="flex scroll-mt-4 flex-col gap-2 outline-none" data-testid="macro-calendar-full" tabIndex={-1} aria-label="Lịch vĩ mô đầy đủ">
      <MacroUpcoming />
      {n > 0 && <details className="rounded-xl border border-white/10 bg-white/[0.02] p-3" data-testid="macro-calendar-engine">
        <summary className="cursor-pointer text-[12px] font-semibold text-slate-200">Sự kiện chính sách theo engine xúc tác ({n})</summary>
        <div className="mt-2"><CatalystMacroCalendar /></div>
      </details>}
    </div>
  );
}
