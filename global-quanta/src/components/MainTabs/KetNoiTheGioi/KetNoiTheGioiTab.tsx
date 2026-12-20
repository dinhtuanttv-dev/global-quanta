import { useMemo, useState, type ReactNode } from "react";
import { Globe2, WifiOff, LayoutDashboard, Factory, Package, Workflow, ShieldCheck, type LucideIcon } from "lucide-react";
import { useGlobalStream } from "../../../hooks/useGlobalStream";
import CommodityPulseSubTab from "./CommodityPulseSubTab";
import WorldSectorPanel from "./worldSectors/WorldSectorPanel";
import WorldSourcePanel from "./WorldSourcePanel";
import WorldConfirmatoryPanel from "./WorldConfirmatoryPanel";
import useSWR from "swr";
import { fetchMarketJson } from "../../../services/marketDataClient";
import EvidenceTag, { EvidencePriorityNote } from "./EvidenceTag";
import { WorldTab } from "../../../macro-center/src/ui/world/WorldTab";
import StrategyPanel from "./strategy/StrategyPanel";
import EvidenceLedgerPanel from "./strategy/EvidenceLedgerPanel";
import WorldTodayStrip from "../ChatXucTac/WorldTodayStrip";
import SectorMap2D from "./center/SectorMap2D";
import TransmissionMap2D from "./center/TransmissionMap2D";
import MarketMonitor from "./center/MarketMonitor";
import WorldNewsPanel from "./center/WorldNewsPanel";
import AiBriefPanel from "./center/AiBriefPanel";
import WorldStockLookup from "./center/WorldStockLookup";
import KntgSection from "./ui/KntgSection";
import { prefetchWorld } from "../../../macro-center/src/world-client";

/** Sang tab Phân tích vĩ mô bằng đúng cơ chế back/forward của thanh điều hướng, rồi cuộn tới bản tin. */
function openMacroBrief() {
  const url = new URL(window.location.href);
  url.searchParams.set("tab", "phan-tich-vi-mo");
  window.history.pushState(null, "", url);
  window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
  window.setTimeout(() => document.getElementById("mh-brief")?.scrollIntoView({ block: "start" }), 400);
}
import "./world-gq.css";
import "./world-v2.css";
import { GlassSubtabs, GlassTabShell } from "../../shared/glass";
import { getMarketGateway } from "../../../config/marketGateway";
import { WorldNavContext } from "./worldNav";
import { onWorldPointerMove, useWorldUi } from "./ui/worldUi";

/** Bản 2: thêm lớp bọc (khe giữa khối + viền bắt sáng theo con trỏ). Bản 1: không thêm phần tử nào, DOM y như main. */
function V2Body({ on, children }: { on: boolean; children: ReactNode }) {
  if (!on) return <>{children}</>;
  return <div className="kntg-v2-body" data-world-ui="v2" onPointerMove={onWorldPointerMove}>{children}</div>;
}

/** Ngày hôm nay theo giờ Việt Nam cho dòng tiêu đề bản 2, ví dụ "Chủ nhật, 20/12". */
function todayVi(): string {
  try {
    const d = new Date();
    const wd = new Intl.DateTimeFormat("vi-VN", { weekday: "long", timeZone: "Asia/Ho_Chi_Minh" }).format(d);
    const dm = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }).format(d);
    return `${wd.charAt(0).toUpperCase()}${wd.slice(1)}, ${dm}`;
  } catch { return ""; }
}

// Mau theo bien token cua du an (muc 3.1 guide) - KHONG hardcode hex moi.
// Doc qua inline style thay vi Tailwind, vi tab nay khong lien quan
// TA VN-Index (muc 3.2: "neu tab moi doc lap -> dung CSS thuan + bien token").
const T = {
  bgSurface: "var(--bg-surface, #0e1626)",
  bgSurface2: "var(--bg-surface-2, #0a1020)",
  gold: "var(--q-warn)", // U4: U1 đã đổi nhầm vàng (cảnh báo) thành xanh
  goldBright: "var(--q-warn)",
  positive: "var(--positive, #34d399)",
  negative: "var(--negative, #f87171)",
  textSecondary: "var(--text-secondary, #94a3b8)",
  textTertiary: "var(--text-tertiary, #64748b)",
};

function RiskStatusBadge({ status }: { status: "RISK_ON" | "NEUTRAL" | "RISK_OFF" }) {
  const map = {
    RISK_ON: { label: "RISK-ON", color: T.positive, bg: "rgba(52,211,153,0.1)" },
    NEUTRAL: { label: "TRUNG LẬP", color: "var(--q-text-2)", bg: "rgba(var(--kntg-slate, 148, 163, 184),0.1)" },
    RISK_OFF: { label: "RISK-OFF", color: T.negative, bg: "rgba(248,113,113,0.1)" },
  }[status];
  return (
    <span style={{ color: map.color, background: map.bg, border: `1px solid ${map.color}40` }}
      className="text-xs font-black px-3 py-1 rounded-lg">
      {map.label}
    </span>
  );
}

type TabId = "overview" | "sectors" | "markets" | "transmission" | "evidence";
const TABS: { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Tổng quan", icon: LayoutDashboard },
  { id: "sectors", label: "Ngành Việt Nam", icon: Factory },
  { id: "markets", label: "Thị trường & rủi ro", icon: Package },
  { id: "transmission", label: "Truyền dẫn & kịch bản", icon: Workflow },
  { id: "evidence", label: "Bằng chứng & nguồn", icon: ShieldCheck },
];
const TAB_KEY = "gq.world.tab.v1";
function readTab(): TabId {
  try { const raw = window.localStorage.getItem(TAB_KEY); const v = raw === "stocks" ? "transmission" : raw; return TABS.some((t) => t.id === v) ? (v as TabId) : "overview"; } catch { return "overview"; }
}

/** Một phần của động cơ Truyền dẫn (gói macro-center), giao diện đồng nhất qua .gq-world. */
function Engine({ only }: { only: "overview" | "matrix" | "events" | "connect" | "scenario" }) {
  return <div className="gq-world"><WorldTab baseUrl={getMarketGateway().baseUrl} theme="dark" only={only} /></div>;
}

/**
 * Trung tâm kinh tế thế giới (31/10/2026). Mạch đọc: Tổng quan -> Ngành Việt Nam -> Hàng hoá & thị trường -> Cổ phiếu & kịch bản -> Bằng chứng.
 * Mọi tính năng cũ giữ nguyên, chỉ xếp lại một tầng tab. Risk-On (đã trượt kiểm định) chuyển sang tab Bằng chứng. Tab chỉ tải khi mở.
 */
export default function KetNoiTheGioiTab() {
  const { data, connected } = useGlobalStream();
  // T-088: giao diện bản 2 sau cờ ?worldUi=v2 (ui/worldUi.ts). Tắt -> y như main.
  const v2 = useWorldUi() === "v2";
  const [tab, setTabState] = useState<TabId>(readTab);
  const setTab = (next: TabId) => {
    setTabState(next);
    try { window.localStorage.setItem(TAB_KEY, next); } catch { /* chỉ nhớ trong phiên */ }
  };

  const macro = data?.macro ?? null;
  // giờ của dữ liệu giá thế giới (giờ Việt Nam), lấy từ chính payload — không phải đồng hồ máy
  const feedIso = (data as { timestamp?: string } | null)?.timestamp ?? (macro as { fetched_at?: string } | null)?.fetched_at ?? null;
  const feedTime = feedIso && !Number.isNaN(Date.parse(feedIso)) ? new Date(Date.parse(feedIso) + 7 * 3600_000).toISOString().slice(11, 16) : null;
  const { data: spill } = useSWR<{ spillover?: { total: number } }>(tab === "markets" ? "world-overview-spill" : null,
    () => fetchMarketJson("/api/world/overview"), { revalidateOnFocus: false, dedupingInterval: 10 * 60_000 });

  const nav = useMemo(() => ({ openEvidence: () => setTab("evidence") }), []);
  // W4: tải trước dữ liệu engine thế giới khi rê chuột / focus vào tab con (bộ đệm 5 phút của world-client, lỗi bỏ qua).
  const prefetchPart = (id: TabId) => {
    if (id === "overview" || id === "transmission" || id === "markets") prefetchWorld(getMarketGateway().baseUrl, id);
  };

  return (
    <WorldNavContext.Provider value={nav}>
    <GlassTabShell className={v2 ? "kntg-root kntg-v2 q-ui" : "kntg-root q-ui"} testId="world-center">
    <V2Body on={v2}>

      <div className={v2 ? "kntg-head" : "flex items-center justify-between flex-wrap gap-3"}>
        {v2 ? (
          <div className="kntg-head-main">
            <p className="kntg-eyebrow">Phân tích <span aria-hidden>/</span> Thế giới</p>
            <h3 className="kntg-title">
              <Globe2 className="kntg-title-icon" aria-hidden /> Trung tâm kinh tế thế giới<span className="kntg-title-date">{todayVi() ? ` · ${todayVi()}` : ""}</span>
            </h3>
            <p className="kntg-lede">Kinh tế thế giới tác động thế nào tới nhóm ngành và cổ phiếu Việt Nam, kèm mức bằng chứng cho từng mắt xích.</p>
          </div>
        ) : (
        <div>
          <h3 className="flex items-center gap-2" style={{ color: "var(--q-text)", fontSize: 18, fontWeight: 500, letterSpacing: "-0.01em" }}>
            <Globe2 className="w-4 h-4" style={{ color: "var(--q-text-2)" }} /> Trung tâm kinh tế thế giới
          </h3>
          <p className="text-[12px]" style={{ color: "var(--q-text-3)", marginTop: 3 }}>Kinh tế thế giới tác động thế nào tới nhóm ngành và cổ phiếu Việt Nam, kèm mức bằng chứng cho từng mắt xích.</p>
        </div>
        )}
        {/* G2/L5: ghi rõ LUỒNG nào (giá thế giới của tab này) + giờ dữ liệu, để không mâu thuẫn với đèn kết nối của thanh trên cùng (luồng giá VN). */}
        {connected ? (
          <span className="ta-chip ta-chip-mint" data-testid="world-feed-status" title="Luồng giá thế giới của tab này (Gateway). Đèn kết nối ở thanh trên cùng là luồng giá Việt Nam, độc lập.">
            <span className="ta-live-dot" aria-hidden /> Giá thế giới{feedTime ? ` · cập nhật ${feedTime}` : " · đã kết nối"}
          </span>
        ) : (
          <span className="ta-chip" data-testid="world-feed-status">
            <WifiOff className="w-3 h-3 animate-pulse" aria-hidden /> Giá thế giới: đang kết nối lại…
          </span>
        )}
      </div>

      {/* Đồng bộ giao diện PR-1 (08/12): thanh tab con chuẩn GlassSubtabs (viên thuốc trong kính, biểu tượng, phím mũi tên, tải trước khi rê chuột). */}
      <GlassSubtabs ariaLabel="Trung tâm kinh tế thế giới" idPrefix="world" value={tab} onChange={setTab} onHover={prefetchPart}
        items={TABS.map((t) => ({ id: t.id, label: t.label, icon: <t.icon /> }))} />

      <div id={`world-${tab}-panel`} role="tabpanel" aria-labelledby={`world-${tab}-tab`} className={tab === "sectors" ? "space-y-4" : "tw-scope space-y-4"}>
      {tab === "overview" && (
        <div className="tw-scope space-y-4" data-testid="world-overview">
          <WorldTodayStrip onOpenImpact={() => setTab("sectors")} />
          {/* G3/K5: điện thoại chỉ mở sẵn khối đầu; máy tính luôn mở (ui/KntgSection) */}
          <KntgSection id="ov-brief" title="Bản tin AI có kiểm chứng" summary="Diễn giải số liệu và tin đã có, mỗi câu được kiểm" openOnMobile><AiBriefPanel compact onOpenFull={openMacroBrief} /></KntgSection>
          <KntgSection id="ov-news" title="Tin kinh tế thế giới" summary="Tin theo nguồn, kèm mức xác nhận"><WorldNewsPanel /></KntgSection>
          <KntgSection id="ov-pulse" title="Nhịp đập thế giới" summary="Độ lệch của các yếu tố thế giới so với lịch sử (số liệu tháng)"><Engine only="overview" /></KntgSection>
          <KntgSection id="ov-map" title="Bản đồ gói ngành" summary="Ngành Việt Nam: ngắn hạn × 3 tháng"><SectorMap2D /></KntgSection>
        </div>
      )}

      {tab === "sectors" && (
        <div className="space-y-3" data-testid="td-root">
          <StrategyPanel />
          <KntgSection id="se-region" title="Ngành Việt Nam × khu vực thế giới" summary="Bản đồ nhiệt z theo khu vực, bấm ngành để xem chi tiết"><WorldSectorPanel /></KntgSection>
        </div>
      )}

      {tab === "markets" && (
        <>
          <MarketMonitor spillover={spill?.spillover?.total ?? null} />
          <KntgSection id="mk-commodity" title="Hàng hoá chiến lược" summary="Giá hàng hoá thế giới và tốc độ phản ánh vào cổ phiếu Việt Nam"><CommodityPulseSubTab /></KntgSection>
          <KntgSection id="mk-connect" title="Kết nối thị trường" summary="Mức lan truyền biến động giữa các thị trường"><Engine only="connect" /></KntgSection>
        </>
      )}

      {tab === "transmission" && (
        <div className="space-y-4" data-testid="world-transmission">
          <TransmissionMap2D />
          <KntgSection id="tr-scenario" title="Kịch bản" summary="Ngành Việt Nam phản ứng thế nào nếu một yếu tố thế giới đổi" openOnMobile><Engine only="scenario" /></KntgSection>
          <KntgSection id="tr-matrix" title="Ma trận yếu tố → ngành" summary="Thăm dò: liên kết lịch sử kèm bậc bằng chứng"><Engine only="matrix" /></KntgSection>
          <KntgSection id="tr-events" title="Sự kiện và phản ứng" summary="Phản ứng của ngành Việt Nam với sự kiện thế giới"><Engine only="events" /></KntgSection>
          {/* W3: khi chưa có dữ liệu phơi nhiễm BCTC thật -> tra cứu mã bằng khối Tác động lên cổ phiếu (D4) + cảnh báo thanh khoản LQ-v1 */}
          <KntgSection id="tr-stock" title="Cổ phiếu: tác động và thanh khoản" summary="Tra một mã: các lớp tác động kèm dấu bằng chứng"><WorldStockLookup /></KntgSection>
        </div>
      )}

      {tab === "evidence" && (
        <div className="space-y-3">
          <EvidencePriorityNote />
          <EvidenceLedgerPanel />
          <WorldConfirmatoryPanel />
          <WorldSourcePanel />
          <details className="kntg-card rounded-xl px-3 py-2 text-[10px]" style={{ background: "var(--kntg-card-bg, var(--q-surface-2))", border: "var(--kntg-card-line, 1px solid var(--q-line-2))", color: T.textSecondary }} data-testid="evidence-method">
            <summary style={{ cursor: "pointer", fontWeight: 700 }}>Phương pháp và cách đọc bậc bằng chứng</summary>
            <div className="space-y-1.5 pt-2" style={{ color: T.textTertiary }}>
              <p><b>Bậc A</b>: vượt hiệu chỉnh kiểm định bội, ổn định và vượt kiểm định ngoài mẫu. <b>Bậc B</b>: có ý nghĩa sau hiệu chỉnh. <b>Bậc C</b>: giả thuyết hoặc chưa đủ bằng chứng, không có nghĩa là có tác động.</p>
              <p>Ma trận gồm tối đa 13 yếu tố × 10 rổ ngành theo tháng, chọn trễ tốt nhất 0–6, chỉ để thăm dò. Yếu tố chưa có nguồn số liệu (hiện là cước container, PMI Trung Quốc, dòng vốn thị trường mới nổi) không xuất hiện trong ma trận. Rổ ngành ánh xạ sang ICB: Ngân hàng 8300, Chứng khoán 8700, BĐS 8600, Thép 1750, Dầu khí 0500, Cảng 2770, Công nghệ 9500, Điện 7530. Quyết định Lọc ngành chỉ dùng cổng xác nhận đặt trước.</p>
              <p>Kịch bản dùng local projection theo tháng; ước tính vượt ±50% trong 3 tháng là bất ổn về số và không được dùng.</p>
              <p data-testid="evidence-sources">Giá ngày lấy từ Gateway (Yahoo Finance), mỗi số kèm ngày phiên. Cao su, urê, DAP, cà phê là giá tháng của World Bank Pink Sheet (trung bình tháng, công bố đầu tháng sau), quặng sắt là giá ngày SGX; tất cả qua Gateway, xem mục Nhịp đập hàng hoá, mỗi số kèm kỳ và ngày công bố. Giá nhà các nước là chỉ số quý của BIS. Baltic Dry Index và cước container chưa có nguồn mở nên không hiển thị.</p>
            </div>
          </details>

          {macro && (
          <div style={{ background: "var(--kntg-card-bg, var(--q-surface-2))", border: "var(--kntg-card-line, 1px solid var(--q-line-2))" }} className="kntg-card rounded-xl p-4" data-testid="vol-term-card">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <p className="text-[10px] font-bold uppercase" style={{ color: T.textSecondary }}>Cấu trúc kỳ hạn biến động (VIX / VIX3M)</p>
                <EvidenceTag kind="heuristic" title={macro.vol_term_evidence?.note ?? "Chưa kiểm định đặt trước — chỉ mô tả, không đưa vào quyết định."} />
              </div>
              {macro.vol_term && <RiskStatusBadge status={macro.vol_term.regime} />}
            </div>
            {macro.vol_term ? (
              <>
                <p className="kntg-num-hero text-3xl font-semibold mb-1 font-mono" style={{ color: "var(--text-primary)" }}>{(macro.vol_term.slope * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1, signDisplay: "exceptZero" })}%<span className="text-sm ml-2" style={{ color: T.textTertiary }}>VolSlope · {macro.vol_term.stateVi}</span></p>
                <p className="text-[10px] mb-2" style={{ color: T.textTertiary }}>VIX {macro.vol_term.vix.toFixed(2)} / VIX3M {macro.vol_term.vix3m.toFixed(2)} − 1. Dưới −5% là contango (bình yên), trên +5% là backwardation (căng thẳng ngắn hạn), ở giữa là phẳng.</p>
                {macro.vol_term_evidence && <p className="text-[10px]" style={{ color: T.textTertiary }}>{macro.vol_term_evidence.history} {macro.vol_term_evidence.note}</p>}
              </>
            ) : (
              <p className="text-[11px]" style={{ color: T.textTertiary }}>Thiếu VIX hoặc VIX3M — chưa xác định cấu trúc kỳ hạn.</p>
            )}
            <p className="text-[10px] mt-2" style={{ color: T.textTertiary }}>Thay cho Risk-On Index cũ (DXY/VIX/US10Y đặt tay) đã KHÔNG ĐẠT kiểm định đặt trước.</p>
          </div>
          )}
        </div>
      )}
      </div>
    </V2Body>
    </GlassTabShell>
    </WorldNavContext.Provider>
  );
}
