// T-039 PR-06 — tầng 1 của Tổng quan (phương án A): tên vùng + kỳ dữ liệu + ngày cập nhật + cảnh báo số cũ / chậm công bố / giá ngày lỗi.
// Dùng đúng khoá SWR của Nhịp vĩ mô ("macro-pulse", "macro-live") nên không phát thêm yêu cầu.
import { useRef, useState, type ReactNode } from "react";
import { fmtDay, fmtPeriod, overviewStatus, PULSE_TILES, STALE_AFTER_MONTHS } from "./macroHubData";
import { useMacroLive, useMacroSeries } from "./useMacroData";

// T41-2: ⓘ chung — giải thích các nhãn trạng thái (chỉ mô tả cách đọc, không chấm điểm).
const LEGEND: readonly [string, string][] = [
  ["Kỳ mới nhất", "Tháng đã đóng mới nhất trong 6 thẻ Nhịp vĩ mô. Số chính trên thẻ luôn là tháng đã đóng."],
  ["Cập nhật", "Thời điểm Gateway dựng lại chuỗi tháng."],
  ["Chuỗi cũ", `Kỳ đang hiện cũ hơn ${STALE_AFTER_MONTHS} tháng so với hôm nay — vẫn hiện, gắn nhãn "cũ", không coi là hiện hành.`],
  ["Chậm công bố", "Đã qua ngày dự kiến công bố kỳ tới mà nguồn chưa có số — khác với chuỗi cũ (nguồn ngừng hoặc không cập nhật)."],
  ["Giá ngày", "Dòng \u201cHiện tại\u201d trên thẻ là giá ngày mới nhất, so với cuối tháng đã đóng; chỉ hiện khi cùng kỳ với thẻ."],
  ["Đủ kỳ", "Có đủ 6 chỉ số, đã kiểm lịch công bố, không có chuỗi cũ / chậm và lần cập nhật gần nhất không lỗi."],
  ["Giới hạn", "Vĩ mô chỉ mô tả bối cảnh. Tăng/giảm tự nó không phải tốt/xấu; không phải tín hiệu mua bán."],
];

function Chip({ children, warn, testId, title }: { children: ReactNode; warn?: boolean; testId: string; title?: string }) {
  return (
    <li data-testid={testId} title={title} className="rounded-full border px-2 py-0.5 text-[11px] tabular-nums"
      style={{ borderColor: warn ? "rgba(251,191,36,0.35)" : "rgba(255,255,255,0.12)", color: warn ? "var(--q-warn)" : "var(--q-text-2)" }}>{children}</li>
  );
}

export default function MacroStatus() {
  const { data, error, isLoading } = useMacroSeries();
  const { data: liveDoc, error: liveErr } = useMacroLive();
  const [legendOpen, setLegendOpen] = useState(false);
  const infoBtn = useRef<HTMLButtonElement>(null);
  const live = liveDoc && typeof liveDoc === "object" ? liveDoc : undefined;
  const s = overviewStatus(data, live, !!liveErr && !liveDoc);
  // T-040 #3–#5: "đủ kỳ" chỉ khi có đủ 6 thẻ, đã nhận /live (không lỗi) và lần làm mới gần nhất không lỗi — kể cả khi SWR còn bộ đệm.
  const total = PULSE_TILES.length;
  const liveChecked = !!live && !liveErr;
  const clean = !!data && !error && liveChecked && s.tiles === total && s.stale.length === 0 && s.overdue.length === 0;
  return (
    <header data-testid="macro-status" onKeyDown={(e) => { if (legendOpen && e.key === "Escape") { e.stopPropagation(); setLegendOpen(false); infoBtn.current?.focus(); } }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 style={{ fontSize: 18, fontWeight: 500, letterSpacing: "-0.01em", color: "var(--q-text)" }}>Vĩ mô Việt Nam</h2>
        <ul className="flex flex-wrap items-center gap-1.5" aria-label="Trạng thái dữ liệu vĩ mô" data-testid="macro-status-chips">
          {isLoading && !data && <Chip testId="macro-status-loading">Đang tải số liệu…</Chip>}
          {error && !data && <Chip testId="macro-status-error" warn title={error.message}>Không tải được số liệu tháng</Chip>}
          {error && data && <Chip testId="macro-status-refresh-error" warn title={error.message}>Không cập nhật được số tháng — đang dùng dữ liệu lần trước</Chip>}
          {data && s.tiles < total && <Chip testId="macro-status-partial" warn>Có số liệu {s.tiles}/{total} chỉ số</Chip>}
          {s.latestPeriod && <Chip testId="macro-status-period" title="Kỳ tháng đã đóng mới nhất trong các thẻ Nhịp vĩ mô">Kỳ mới nhất {fmtPeriod(s.latestPeriod)}</Chip>}
          {s.asOf && <Chip testId="macro-status-asof">Cập nhật {fmtDay(s.asOf.slice(0, 10))}/{s.asOf.slice(0, 4)}</Chip>}
          {s.stale.length > 0 && <Chip testId="macro-status-stale" warn title={s.stale.join(", ")}>{s.stale.length} chuỗi cũ</Chip>}
          {s.overdue.length > 0 && <Chip testId="macro-status-overdue" warn title={s.overdue.join(", ")}>{s.overdue.length} nguồn chậm công bố</Chip>}
          {s.liveFailed && <Chip testId="macro-status-live" warn>Giá ngày chưa lấy được</Chip>}
          {liveErr && live && <Chip testId="macro-status-live-stale" warn title={liveErr.message}>Không cập nhật được giá ngày — đang dùng dữ liệu lần trước</Chip>}
          {data && !error && !live && !liveErr && <Chip testId="macro-status-live-pending">Đang kiểm tra lịch công bố…</Chip>}
          {clean && <Chip testId="macro-status-ok">Đủ kỳ, không có số cũ</Chip>}
          <li><button ref={infoBtn} type="button" aria-expanded={legendOpen} aria-controls={legendOpen ? "macro-status-legend" : undefined} aria-label="Giải thích nhãn trạng thái"
            data-testid="macro-status-info" onClick={() => setLegendOpen((v) => !v)} className="rounded-full px-1.5 text-[11px] text-slate-400 hover:text-q-text">ⓘ</button></li>
        </ul>
      </div>
      {legendOpen && <dl id="macro-status-legend" data-testid="macro-status-legend" className="mt-2 grid gap-x-3 gap-y-1 rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-[11px] sm:grid-cols-[auto_1fr]">
        {LEGEND.map(([k, v]) => <div key={k} className="contents"><dt className="font-semibold text-slate-300">{k}</dt><dd className="mb-1 sm:mb-0" style={{ color: "var(--q-text-2)" }}>{v}</dd></div>)}
      </dl>}
      <p className="mt-0.5 text-[11px]" style={{ color: "var(--q-text-3)" }} data-testid="macro-disclaimer">Số liệu, tin và lịch công bố của kinh tế Việt Nam và thế giới. Vĩ mô chỉ mô tả bối cảnh, không phát tín hiệu mua bán. Tham khảo — không phải khuyến nghị đầu tư.</p>
    </header>
  );
}
