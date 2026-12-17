// Bản tin ngắn thị trường trong nước (PR-2, 08/12) — xem domesticBriefRules.ts. Dùng chung bộ đệm SWR với thanh trên cùng và Nhịp vĩ mô (không gọi thêm).
import { mutate as swrMutate } from "swr";
import { Newspaper } from "lucide-react";
import { useTopbar } from "../../../../hooks/useTopbar";
import { marketUrl } from "../../../../services/marketDataClient";
import { EvidenceBadge, GlassCard } from "../../../shared/glass";
import { buildPulseTiles } from "./macroHubData";
import RetryAlert from "./RetryAlert";
import { useMacroSeries } from "./useMacroData";
import { buildDomesticBrief } from "./domesticBriefRules";

const TONE = { up: "var(--q-up, #34d399)", down: "var(--q-down, #fb7185)", neutral: "var(--q-text-2)" } as const;

export default function DomesticBrief() {
  const { data: tb, isLoading, error: tbErr } = useTopbar();
  const { data: series } = useMacroSeries();
  // T41-2: useTopbar (hook dùng chung) không trả mutate — không sửa hook, gọi lại đúng khoá SWR của nó.
  const retryTopbar = () => swrMutate(marketUrl("/api/market/topbar"));
  const lines = buildDomesticBrief(tb, buildPulseTiles(series));
  const asOf = tb?.generatedAt ? new Date(Date.parse(tb.generatedAt) + 7 * 3600_000).toISOString().slice(11, 16) : null;
  return (
    <GlassCard testId="domestic-brief" title={<span className="flex items-center gap-2"><Newspaper size={16} aria-hidden="true" style={{ color: "var(--q-text-2)" }} />Bản tin thị trường trong nước</span>}
      subtitle={asOf ? `Tổng hợp tự động từ số liệu phiên · cập nhật ${asOf}` : "Tổng hợp tự động từ số liệu phiên"}
      right={<EvidenceBadge kind="descriptive" label="MÔ TẢ" title="Câu chữ dựng bằng quy tắc từ số liệu thật (VN-Index, độ rộng HOSE, thanh khoản cùng khung giờ, CPI, USD/VND). Không dự báo, không khuyến nghị." />}>
      {lines.length === 0 && tbErr ? (
        <RetryAlert testId="domestic-brief-error" title="Không tải được số liệu phiên" detail={tbErr.message} onRetry={retryTopbar} />
      ) : lines.length === 0 ? (
        <p className="text-[12px]" style={{ color: "var(--q-text-3)" }}>{isLoading ? "Đang tải số liệu phiên…" : "Chưa có số liệu phiên để tổng hợp."}</p>
      ) : (
        <ul className="flex flex-col gap-1.5" data-testid="domestic-brief-lines">
          {lines.map((l) => (
            <li key={l.id} className="flex items-start gap-2 text-[13px] leading-relaxed" style={{ color: "var(--q-text)" }} data-testid={`domestic-brief-${l.id}`}>
              <span aria-hidden="true" style={{ marginTop: 8, width: 6, height: 6, borderRadius: 999, flex: "0 0 auto", background: TONE[l.tone] }} />
              <span>{l.text}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px]" style={{ color: "var(--q-text-4)" }}>Thế giới tác động thế nào: xem tab Thế giới. Tham khảo — không phải khuyến nghị đầu tư.</p>
    </GlassCard>
  );
}
