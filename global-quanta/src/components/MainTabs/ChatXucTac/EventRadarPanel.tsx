"use client";
import { useEffect, useMemo, useState } from "react";
import { fetchMarketJson } from "../../../services/marketDataClient";
import { getAccessToken } from "../../../services/api";
import { isTrustedUrl } from "../../../lib/urlSafety";
import { useEventRadar, type EventRadarEvent } from "../../../hooks/useEventRadar";
import { ratio, seedFromEvent, signedPct, vnDateTime as asOf, type EventReactionStudy as ReactionStudy } from "./eventResearch/researchFormat";

const EVENT_LABEL: Record<string, string> = {
  MONETARY_POLICY: "Chính sách tiền tệ", FISCAL_POLICY: "Chính sách tài khóa / thuế",
  MACRO_DATA: "Dữ liệu vĩ mô", SYSTEMIC_STRESS: "Cú sốc / rủi ro hệ thống",
  MARKET_STRUCTURE: "Hạ tầng thị trường", LEGAL: "Pháp lý", EARNINGS: "Kết quả kinh doanh",
  MACRO_NEWS: "Tin kinh tế vĩ mô", DIVIDEND: "Cổ tức", MNA: "M&A / thoái vốn", ISSUANCE: "Phát hành / tăng vốn",
  CONTRACT: "Hợp đồng / dự án", AGM: "ĐHĐCĐ / nghị quyết", OTHER: "Tin doanh nghiệp",
};
const STATUS_LABEL: Record<string, string> = {
  disclosure_tagged_unverified: "Nguồn gắn nhãn công bố · chưa đối chiếu bản gốc",
  official_source_not_crosschecked: "Nguồn chính thức cấu hình · chưa đối chiếu độc lập",
  unconfirmed: "Chưa xác nhận độc lập", updated_needs_review: "Có cập nhật · cần rà soát",
};
const SEVERITY_LABEL: Record<string, string> = {
  critical_watch: "Cảnh báo cần xác minh", high_attention: "Chú ý cao", material: "Trọng yếu", monitor: "Theo dõi",
};
const pct = (value: number | null | undefined) => signedPct(value, 2);

function ReactionDetail({ event }: { event: EventRadarEvent }) {
  const [study, setStudy] = useState<ReactionStudy | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // Cùng cách dựng tham số với H1 đầy đủ (phần Phân tích chuyên sâu) — mã đầu tiên + thời điểm công bố.
  const { symbol, eventDate: date, eventTimestamp, eventTimeSource, eventLabel } = seedFromEvent(event);

  async function run() {
    if (!symbol || !date) return;
    setLoading(true); setError(""); setStudy(null);
    try {
      const result = await fetchMarketJson<ReactionStudy>("/api/market/research/event-reaction", {
        symbol, eventDate: date, eventTimestamp, eventTimeSource, eventLabel,
      });
      setStudy(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không tải được nghiên cứu phản ứng sự kiện.");
    } finally { setLoading(false); }
  }

  return <div className="min-w-0 flex-1">
    <button type="button" onClick={run} disabled={!symbol || !date || loading}
      className="rounded border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-q-text disabled:cursor-not-allowed disabled:opacity-40">
      {loading ? "Đang phân tích…" : `Nghiên cứu H1${symbol ? ` · ${symbol}` : ""}`}
    </button>
    {!symbol && <span className="ml-2 text-[11px] text-slate-500">Sự kiện chưa ghép được mã cổ phiếu.</span>}
    {error && <p role="alert" className="mt-2 text-[11px] text-rose-300">{error}</p>}
    {study && <div className="mt-3 space-y-2">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        <Metric label="Lợi suất phiên đo" value={pct(study.event.stockReturn)} />
        <Metric label="Vượt VN-Index" value={pct(study.event.excessReturn)} />
        <Metric label="KL / median 20 phiên" value={ratio(study.event.abnormalVolumeRatio)} />
      </div>
      <p className="text-[11px] text-slate-300">{study.event.absorptionInterpretation}</p>
      <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
        {study.drift.map((row) => <span key={row.horizon}>T+{row.horizon}: <b className="text-slate-200">{pct(row.excessReturn)}</b></span>)}
      </div>
      <p className="text-[11px] text-slate-500">Phiên đo {study.meta.eventSessionDate ?? study.meta.sourceEventDate ?? date} · as-of {asOf(study.meta.asOf)} · {study.meta.methodVersion} · nghiên cứu mô tả, không phải xác suất hoặc khuyến nghị.</p>
      {study.meta.warnings.map((warning) => <p key={warning} className="text-[11px] text-amber-300">{warning}</p>)}
    </div>}
  </div>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded bg-white/[0.035] p-2"><div className="text-[11px] text-slate-500">{label}</div><div className="mt-1 text-xs font-semibold text-slate-200">{value}</div></div>;
}

function EventCard({ event, onAnalyzeEvent }: { event: EventRadarEvent; onAnalyzeEvent?: (event: EventRadarEvent) => void }) {
  // T-040 #13: viền + nhãn mức theo SEVERITY_MARK (không dùng đỏ = giảm); mức 4 thêm vòng ngoài như trên biểu đồ.
  const lv = severityLevel(event.severityScore); const mark = SEVERITY_MARK[lv];
  return <article className="rounded-lg border bg-slate-950/65 p-3" data-level={lv}
    style={{ borderColor: lv >= 3 ? "rgba(251,191,36,0.4)" : "rgba(255,255,255,0.1)", boxShadow: mark.ring ? "0 0 0 1px rgba(251,191,36,0.35)" : undefined }}>
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-q-text">{EVENT_LABEL[event.eventType] ?? event.eventLabel}</span>
      <span className="rounded bg-white/5 px-1.5 py-0.5 text-[11px]" data-testid="event-severity-badge" style={{ color: mark.fill }}>{SEVERITY_LABEL[event.severity] ?? event.severity}</span>
      <span className="text-[11px] text-slate-500">{STATUS_LABEL[event.verificationStatus] ?? event.verificationStatus}</span>
      <span className="ml-auto text-[11px] text-slate-500">Đăng {asOf(event.publishedAt)} · phát hiện {asOf(event.firstSeenAt)}</span>
    </div>
    <h3 className="mt-2 text-xs font-semibold leading-relaxed text-slate-100">{event.title}</h3>
    {event.summary && <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{event.summary}</p>}
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {event.tickers.map((ticker) => <span key={ticker} className="rounded border border-slate-700 px-1.5 py-0.5 font-mono text-[11px] text-slate-200">{ticker}</span>)}
      <span className="text-[11px] text-slate-500">Ghép mã: {Math.round(event.entityConfidence * 100)}% · phiên bản {event.revision}</span>
      {event.usageTermsStatus !== "approved" && <span className="text-[11px] text-amber-300">Điều khoản lưu/trích dẫn: cần rà soát</span>}
      {event.corroborationCount > 1 && <span className="text-[11px] text-emerald-300">{event.corroborationCount} nguồn: {event.corroboratingSources.join(", ")}</span>}
      {isTrustedUrl(event.url) && <a href={event.url!} target="_blank" rel="noopener noreferrer" className="ml-auto text-[11px] text-q-text-2 underline">Mở nguồn: {event.sourceLabel}</a>}
    </div>
    {event.sourceDocuments.length > 1 && <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 border-t border-white/5 pt-2">
      {event.sourceDocuments.slice(0, 6).map((source) => isTrustedUrl(source.url) ? <a key={source.eventId} href={source.url!} target="_blank" rel="noopener noreferrer" className="text-[11px] text-q-text-2 underline">{source.sourceLabel}</a> : null)}
    </div>}
    <div className="mt-3 flex flex-wrap items-start gap-2 border-t border-white/10 pt-3">
      <ReactionDetail event={event} />
      {onAnalyzeEvent && event.tickers.length > 0 && <button type="button" onClick={() => onAnalyzeEvent(event)}
        className="rounded border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-white/30 hover:text-q-text">Phân tích chuyên sâu →</button>}
    </div>
  </article>;
}

// T-039 PR-01: một bảng ký hiệu chung cho chấm, chú giải và mô tả. Không dùng cyan (trùng màu giá sàn --vn-floor)
// và không dùng xanh/đỏ (dành cho tăng/giảm). Mức 4 phân biệt với mức 3 bằng vòng viền ngoài, không chỉ bằng màu.
export const SEVERITY_MARK: Record<1 | 2 | 3 | 4, { label: string; fill: string; ring: boolean }> = {
  1: { label: "Theo dõi", fill: "var(--q-text-3)", ring: false },
  2: { label: "Trọng yếu", fill: "var(--q-text)", ring: false },
  3: { label: "Chú ý cao", fill: "var(--q-warn)", ring: false },
  4: { label: "Cần xác minh", fill: "var(--q-warn)", ring: true },
};
export const severityLevel = (score: number): 1 | 2 | 3 | 4 => (score >= 4 ? 4 : score >= 3 ? 3 : score >= 2 ? 2 : 1);

function RadarPlot({ events, selectedId, onSelect }: {
  events: EventRadarEvent[];
  selectedId: string | null;
  onSelect: (eventId: string) => void;
}) {
  const plotted = events.slice(0, 80);
  const xFor = (count: number) => 70 + (Math.min(5, Math.max(1, count)) - 1) * 92;
  const yFor = (level: number) => 206 - (Math.min(4, Math.max(1, level)) - 1) * 48;
  const markFor = (event: EventRadarEvent) => SEVERITY_MARK[severityLevel(event.severityScore)];
  return <div className="overflow-hidden rounded-xl border border-white/15 bg-[#07111f] p-3 shadow-[inset_0_0_42px_rgba(148,163,184,0.05)]">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h3 className="text-xs font-semibold tracking-wide text-slate-100">RADAR 2D · mức chú ý × đối chiếu nguồn</h3>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">Định vị heuristic để ưu tiên rà soát; không phải xác suất tác động hay dự báo giá. Chọn điểm để mở sự kiện.</p></div>
      <span className="rounded border border-white/15 bg-white/5 px-2 py-1 text-[11px] text-q-text">{plotted.length}/{events.length} sự kiện</span>
    </div>
    {/* T-040 #15: SVG co theo viewBox 540 → chữ 11 đơn vị chỉ còn ~7px ở 390px. Giữ tối thiểu 540px, cuộn ngang trong khung (trang không tràn). */}
    <div className="mt-3 w-full overflow-x-auto" role="group" aria-label="Biểu đồ radar sự kiện hai chiều" data-testid="event-radar-plot-scroll">
      <svg viewBox="0 0 540 250" className="h-auto max-h-[290px] w-full min-w-[540px]" role="group" aria-labelledby="event-radar-plot-title event-radar-plot-desc">
        <title id="event-radar-plot-title">Mức chú ý heuristic theo số nguồn ghi nhận</title>
        <desc id="event-radar-plot-desc">Trục ngang là số nguồn ghi nhận, trục dọc là mức chú ý heuristic từ thấp đến cao. Kích thước điểm phản ánh độ mới tương đối.</desc>
        <defs><linearGradient id="radar-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#111821"/><stop offset="1" stopColor="#07111f"/></linearGradient></defs>
        <rect x="48" y="20" width="460" height="190" rx="9" fill="url(#radar-bg)" stroke="rgba(148,163,184,0.25)" />
        {[1, 2, 3, 4].map((level) => <g key={`y-${level}`}>
          <line x1="48" x2="508" y1={yFor(level)} y2={yFor(level)} stroke="rgba(148,163,184,0.18)" strokeDasharray="3 5" />
          <text x="39" y={yFor(level) + 3} textAnchor="end" fill="#94a3b8" fontSize="11">{level}</text>
        </g>)}
        {[1, 2, 3, 4, 5].map((count) => <g key={`x-${count}`}>
          <line x1={xFor(count)} x2={xFor(count)} y1="20" y2="210" stroke="rgba(148,163,184,0.12)" />
          <text x={xFor(count)} y="226" textAnchor="middle" fill="#94a3b8" fontSize="11">{count}{count === 5 ? "+" : ""}</text>
        </g>)}
        <text x="278" y="244" textAnchor="middle" fill="#94a3b8" fontSize="11">Số nguồn ghi nhận trong cụm</text>
        <text x="10" y="118" textAnchor="middle" fill="#94a3b8" fontSize="11" transform="rotate(-90 10 118)">Mức chú ý heuristic</text>
        {plotted.map((event) => {
          const parsedAt = Date.parse(event.publishedAt ?? event.firstSeenAt);
          const ageHours = Number.isFinite(parsedAt) ? Math.max(0, (Date.now() - parsedAt) / 3_600_000) : 24 * 7;
          const radius = 4 + 6 * Math.exp(-ageHours / 72);
          const selected = event.eventId === selectedId;
          return <g key={event.eventId} role="button" tabIndex={0} aria-label={`${event.title}; mức chú ý ${event.severityScore} trên 4; ${event.corroborationCount} nguồn`} aria-pressed={selected}
            onClick={() => onSelect(event.eventId)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(event.eventId); } }} className="group cursor-pointer outline-none">
            <title>{event.title} · {SEVERITY_LABEL[event.severity] ?? event.severity} · {event.corroborationCount} nguồn</title>
            <circle cx={xFor(event.corroborationCount)} cy={yFor(event.severityScore)} r={selected ? radius + 4 : radius + 2} fill="transparent" />
            {markFor(event).ring && <circle cx={xFor(event.corroborationCount)} cy={yFor(event.severityScore)} r={radius + 3} fill="none" stroke={markFor(event).fill} strokeWidth={1.2} strokeOpacity=".8" data-ring="1" />}
            <circle className="group-focus-visible:stroke-white" cx={xFor(event.corroborationCount)} cy={yFor(event.severityScore)} r={radius} fill={markFor(event).fill} fillOpacity={selected ? ".95" : ".68"} stroke={selected ? "#f8fafc" : markFor(event).fill} strokeWidth={selected ? 2 : 1} data-level={severityLevel(event.severityScore)} />
          </g>;
        })}
      </svg>
    </div>
    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400" aria-label="Chú giải mức chú ý" data-testid="event-radar-legend">
      {([1, 2, 3, 4] as const).map((lv) => <span key={lv} data-testid={`event-radar-legend-${lv}`}><i className="mr-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: SEVERITY_MARK[lv].fill, boxShadow: SEVERITY_MARK[lv].ring ? `0 0 0 1.5px #07111f, 0 0 0 3px ${SEVERITY_MARK[lv].fill}` : undefined }} />{lv} · {SEVERITY_MARK[lv].label}</span>)}
      <span className="ml-auto">Kích thước = độ mới tương đối</span>
    </div>
  </div>;
}

/** `initialTicker` (B5, FEATURE_IMPACT_V2): mở sẵn bộ lọc theo mã đang chọn ở Tác động; để trống = y như main. */
export default function EventRadarPanel({ onAnalyzeEvent, initialTicker, onTickerFilterChange }: { onAnalyzeEvent?: (event: EventRadarEvent) => void; initialTicker?: string | null; onTickerFilterChange?: (ticker: string | null) => void } = {}) {
  const [tickerInput, setTickerInput] = useState(initialTicker ?? "");
  const [tickerFilter, setTickerFilter] = useState(initialTicker ?? "");
  // T-040 #2: báo bộ lọc hiện hành cho EventRadarWorkspace (chỉ khi được truyền).
  useEffect(() => { onTickerFilterChange?.(tickerFilter || null); }, [tickerFilter, onTickerFilterChange]);
  const [category, setCategory] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refreshingSources, setRefreshingSources] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const { data, error, isLoading, refresh, enabled } = useEventRadar({ ticker: tickerFilter || undefined, category: category || undefined, limit: 250 });
  const events = useMemo(() => data?.events ?? [], [data?.events]);
  const categories = useMemo(() => [...new Set(events.map((event) => event.eventType))].sort(), [events]);

  useEffect(() => {
    if (!selectedId) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(`event-${selectedId}`)?.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
  }, [selectedId]);

  async function refreshSources() {
    setRefreshingSources(true);
    setRefreshError("");
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Đăng nhập để yêu cầu Gateway quét nguồn ngay.");
      await fetchMarketJson("/api/market/event-radar/refresh", {}, {
        method: "POST", headers: { authorization: `Bearer ${token}` },
      });
      await refresh();
    } catch (cause) {
      setRefreshError(cause instanceof Error ? cause.message : "Không thể yêu cầu cập nhật nguồn.");
    } finally { setRefreshingSources(false); }
  }

  if (!enabled) return <div className="rounded-xl border border-amber-700/40 bg-amber-950/20 p-4 text-xs text-amber-200">Event Radar cần Market Gateway được bật. Kiểm tra cấu hình kết nối Gateway của ứng dụng.</div>;

  return <section className="space-y-3" aria-labelledby="event-radar-heading">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h2 id="event-radar-heading" className="text-sm font-semibold text-slate-100">Event Radar · Sự kiện → phản ứng → drift</h2>
        <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-slate-400">Tổng hợp tin và công bố có gắn nguồn; mức độ chú ý là bộ lọc heuristic, không phải xác suất tác động hay khuyến nghị giao dịch.</p></div>
      <button type="button" onClick={() => void refreshSources()} disabled={refreshingSources} className="rounded border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-300 disabled:opacity-50">{refreshingSources ? "Đang quét nguồn…" : "Cập nhật nguồn"}</button>
    </div>

    <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(180px,1fr)_minmax(180px,1fr)_auto]">
      <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); setTickerFilter(tickerInput.trim().toUpperCase()); }}>
        <input aria-label="Lọc sự kiện theo mã" value={tickerInput} onChange={(e) => setTickerInput(e.target.value)} placeholder="Lọc mã, ví dụ FPT" maxLength={12} className="min-w-0 flex-1 rounded border border-white/10 bg-slate-950 px-2 py-1.5 text-[11px] text-slate-100" />
        <button className="rounded border border-white/10 px-2 text-[11px] text-slate-300">Lọc</button>
      </form>
      <select aria-label="Lọc loại sự kiện" value={category} onChange={(e) => setCategory(e.target.value)} className="rounded border border-white/10 bg-slate-950 px-2 py-1.5 text-[11px] text-slate-200">
        <option value="">Tất cả nhóm sự kiện</option>{categories.map((key) => <option key={key} value={key}>{EVENT_LABEL[key] ?? key}</option>)}
      </select>
      {tickerFilter && <button type="button" onClick={() => { setTickerFilter(""); setTickerInput(""); }} className="text-left text-[11px] text-q-text-2">Xóa lọc {tickerFilter}</button>}
    </div>

    {data && <div className="rounded-lg border border-white/5 bg-white/[0.02] p-2.5 text-[11px] text-slate-400">
      <div className="flex flex-wrap gap-x-4 gap-y-1"><span>Cập nhật nguồn: {asOf(data.generatedAt)}</span><span>Kho: Gateway file · {data.meta.storage.durability === "persistent_volume_required" ? "cần xác nhận volume đã mount" : "đường dẫn volume chưa được xác nhận"}</span><span>{data.meta.disclosureCoverage}</span></div>
      <div className="mt-2 flex flex-wrap gap-2">{Object.entries(data.sources).map(([name, source]) => <span key={name} className={source.ok ? "text-emerald-300" : "text-rose-300"} title={source.error}>{source.ok ? "●" : "○"} {name}{source.items != null ? ` · ${source.items}` : ""}</span>)}</div>
    </div>}

    {error && <div role="alert" className="rounded border border-rose-700/40 bg-rose-950/20 p-3 text-[11px] text-rose-300">Không tải được Event Radar: {error.message}.<button type="button" onClick={() => void refresh()} className="ml-2 underline">Thử lại</button></div>}
    {refreshError && <div role="alert" className="rounded border border-amber-700/40 bg-amber-950/20 p-2.5 text-[11px] text-amber-200">{refreshError}</div>}
    {isLoading && !data && <div className="rounded border border-white/5 p-4 text-[11px] text-slate-400">Đang lấy sự kiện và kiểm tra trạng thái nguồn…</div>}
    {!isLoading && !error && events.length === 0 && <div className="rounded border border-white/5 p-4 text-[11px] text-slate-400">Chưa có sự kiện phù hợp. Radar chỉ ghi nhận những nội dung tìm thấy từ các nguồn hiện được cấu hình.</div>}
    {events.length > 0 && <div className="grid gap-3 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <RadarPlot events={events} selectedId={selectedId} onSelect={setSelectedId} />
      <div className="max-h-[620px] space-y-2 overflow-y-auto pr-1" aria-label="Danh sách sự kiện Radar">
        {events.map((event) => <div key={event.eventId} id={`event-${event.eventId}`} className={event.eventId === selectedId ? "rounded-xl ring-1 ring-q-accent/60" : "rounded-xl"}>
          <EventCard event={event} onAnalyzeEvent={onAnalyzeEvent} />
        </div>)}
      </div>
    </div>}
    {data && <p className="text-[11px] leading-relaxed text-slate-500">{data.meta.disclaimer} Việc tin xuất hiện trong Radar không xác nhận nguyên nhân biến động giá. Sự kiện không có mã ghép sẽ không có nghiên cứu H1 theo cổ phiếu.</p>}
  </section>;
}

