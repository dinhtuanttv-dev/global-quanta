// SM3 (05/12/2026, docs/smc-ob-probability/00 §3.3): thẻ "Thống kê OB" (góc trên phải) + chú giải 3 công tắc (góc dưới trái) trên chart.
// Theo quyết định người dùng 05/12: KHÔNG ghi % trên từng OB — OBP-r1 KHÔNG ĐẠT (tỉ lệ giữ vùng ≈ 50% cho mọi OB); thẻ ghi rõ kết quả kiểm định.
import type { LayerKey, LayerState } from "../../../lib/ta-command-center/LayerManager";
import type { SmcState } from "../../../lib/ta-command-center/AnalysisController";
import type { Timeframe } from "../../../lib/ta-command-center/TimeframeController";
import { useObpR1 } from "../../../hooks/useObpR1";

const pct = (x: number | null) => (x == null ? "—" : `${(x * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`);
const num = (x: number | null) => (x == null ? "—" : x.toLocaleString("vi-VN"));

const TOGGLES: { key: LayerKey; label: string; swatch: string }[] = [
  { key: "smcMsb", label: "Cấu trúc (MSB)", swatch: "linear-gradient(90deg, var(--q-up, #22c55e) 50%, var(--q-down, #ef4444) 50%)" },
  { key: "smcOb", label: "Order Block", swatch: "rgba(34,197,94,0.35)" },
  { key: "smcObStats", label: "Thống kê OB", swatch: "var(--q-accent, #4f8ef7)" },
];

export function SmcObStatsCard({ smc, timeframe }: { smc: SmcState; timeframe: Timeframe }) {
  const { summary, error } = useObpR1(true);
  const c = smc.obCounts;
  return (
    <div data-testid="smc-ob-stats" role="note" aria-label="Thống kê Order Block"
      className="absolute top-2 right-16 z-[12] w-60 rounded-xl px-3 py-2 text-[11px] leading-snug pointer-events-auto"
      style={{ background: "var(--q-surface-2, rgba(15,20,28,0.86))", border: "1px solid var(--q-line-2, rgba(255,255,255,0.12))", color: "var(--q-text, #e5e7eb)", backdropFilter: "blur(10px)" }}>
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="font-semibold">Thống kê OB</span>
        {summary?.status === "DONE"
          ? <span data-testid="obp-verdict" className="px-1.5 rounded text-[10px] font-semibold" style={{ background: summary.pass ? "rgba(34,197,94,0.18)" : "rgba(245,158,11,0.18)", color: summary.pass ? "#86efac" : "#fcd34d" }}>OBP-r1 {summary.pass ? "ĐẠT" : "KHÔNG ĐẠT"}</span>
          : <span className="text-[10px] opacity-70">OBP-r1 {error ? "lỗi tải" : "đang chờ"}</span>}
      </div>
      {summary?.status === "DONE" && (
        <p data-testid="obp-hold-rate">
          Tỉ lệ giữ vùng lịch sử ≈ <b>{pct(summary.holdRate)}</b>
          <span className="opacity-70"> · ngoài mẫu, {num(summary.n)} OB, {num(summary.tickers)} mã, khung Ngày</span>
        </p>
      )}
      <p className="mt-1">
        Mã này: <b>{c.active + c.mitigated}</b> OB còn hiệu lực
        <span className="opacity-70"> ({c.mitigated} đã chạm) · {c.breaker} đã thủng · {c.expired} hết hạn</span>
      </p>
      <p className="mt-1 opacity-70">
        {timeframe !== "D" ? `Khung ${timeframe} chưa kiểm định. ` : ""}
        Không ghi % trên từng OB vì kiểm định cho thấy khả năng giữ vùng ≈ 50% với mọi OB. Chỉ mô tả, không phải tín hiệu mua / bán.
      </p>
    </div>
  );
}

export function SmcObLegend({ layers, onToggle }: { layers: LayerState; onToggle: (k: LayerKey) => void }) {
  return (
    <div data-testid="smc-ob-legend" className="absolute bottom-10 left-3 z-[12] flex flex-col gap-1 rounded-lg px-2 py-1.5 text-[11px] pointer-events-auto"
      style={{ background: "var(--q-surface-2, rgba(15,20,28,0.8))", border: "1px solid var(--q-line-2, rgba(255,255,255,0.12))", color: "var(--q-text, #e5e7eb)" }}>
      {TOGGLES.map((t) => (
        <label key={t.key} className="inline-flex items-center gap-1.5 cursor-pointer select-none">
          <input type="checkbox" className="accent-current" checked={Boolean(layers[t.key])} onChange={() => onToggle(t.key)} data-testid={`smc-legend-${t.key}`} />
          <span aria-hidden className="inline-block w-3 h-2 rounded-sm" style={{ background: t.swatch }} />
          {t.label}
        </label>
      ))}
    </div>
  );
}

/** Lớp phủ SM3: chỉ hiện khi bật ít nhất một lớp SM3 (mặc định tắt hết). */
export default function SmcObOverlay({ layers, smc, timeframe, onToggle }: { layers: LayerState | null; smc: SmcState; timeframe: Timeframe; onToggle: (k: LayerKey) => void }) {
  if (!layers || !(layers.smcMsb || layers.smcOb || layers.smcObStats)) return null;
  return (
    <>
      {layers.smcObStats && <SmcObStatsCard smc={smc} timeframe={timeframe} />}
      <SmcObLegend layers={layers} onToggle={onToggle} />
    </>
  );
}
