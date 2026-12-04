// Wyckoff Pro (wy-pro) · dòng THỬ NGHIỆM trong ô Wyckoff Cycle (tệp 18: WY-r1 KHÔNG ĐẠT (a) và (b) → chỉ hiển thị kèm nhãn "thử nghiệm · mô tả",
// v2 vẫn là mặc định). Dữ liệu: lịch sử dài Gateway (Ngày + Tuần), engine thấy 750 nến cuối như khi chấm.
import { useMemo } from "react";
import { useElliottHistory } from "../../../../hooks/useElliottHistory";
import { wyckoffPro, type ProKind, type ProResult, type ProStructure } from "../../../../lib/quant-core/wyckoffPro/engine";

const KIND_VI: Record<ProKind, string> = {
  accumulation: "Tích luỹ",
  "re-accumulation": "Tái tích luỹ",
  distribution: "Phân phối",
  "re-distribution": "Tái phân phối",
  undetermined: "Range chưa rõ phía",
};
const fmt = (x: number) => x.toLocaleString("vi-VN", { maximumFractionDigits: x >= 100 ? 0 : 2 });

/** Mô tả ngắn một khung: cấu trúc đang hoạt động, hoặc cấu trúc vừa kết thúc. */
export function describePro(r: ProResult | null): string {
  if (!r) return "đang tải…";
  const c = r.current;
  if (c) {
    const last = c.events[c.events.length - 1];
    return `${KIND_VI[c.kind]} · Phase ${c.phase} · range ${fmt(c.support)}–${fmt(c.resistance)} từ ${c.start}${last ? ` · gần nhất ${last.type} ${last.date}` : ""}`;
  }
  const s: ProStructure | undefined = r.structures[r.structures.length - 1];
  if (!s) return "không có cấu trúc";
  const st = s.status === "failed" ? "thất bại" : "kết thúc";
  const last = s.events[s.events.length - 1];
  return `không có cấu trúc đang hoạt động · gần nhất: ${KIND_VI[s.kind]} ${s.start} → ${s.end ?? "?"} (${st}${last ? `, ${last.type} ${last.date}` : ""})`;
}

export default function WyckoffProLine({ symbol }: { symbol: string }) {
  const d = useElliottHistory(symbol, "D");
  const w = useElliottHistory(symbol, "W");
  const rD = useMemo(() => (d.data && d.data.bars.length > 60 ? wyckoffPro(d.data.bars.slice(-750), "D") : null), [d.data]);
  const rW = useMemo(() => (w.data && w.data.bars.length > 30 ? wyckoffPro(w.data.bars.slice(-750), "W") : null), [w.data]);
  if (!d.enabled) return null;
  const err = d.error || w.error;
  return (
    <div className="text-[10px] text-slate-500 border-t border-white/5 pt-1 space-y-0.5" data-testid="wyckoff-pro">
      <p>
        <span className="text-violet-300 font-semibold">Wyckoff Pro</span>{" "}
        <span className="px-1 rounded bg-amber-500/15 text-amber-300">thử nghiệm</span>{" "}
        <span title="Kiểm định đặt trước WY-r1 (04/12/2026, docs/wyckoff-pro/18): không đạt cổng mô tả, không có lợi suất vượt VN-Index. Không phải tín hiệu giao dịch.">WY-r1 không đạt · chỉ mô tả, không phải tín hiệu</span>
      </p>
      {err ? (
        <p className="text-slate-600">Không tải được lịch sử dài: {err.message}</p>
      ) : (
        <>
          <p data-testid="wyckoff-pro-D">Ngày: <span className="text-slate-300">{describePro(rD)}</span></p>
          <p data-testid="wyckoff-pro-W">Tuần: <span className="text-slate-300">{describePro(rW)}</span></p>
        </>
      )}
      <p className="text-slate-600">Engine {rD?.version ?? "wy-pro"} · dữ liệu tới {d.data?.asOf ?? "—"} · ngoài mẫu (30 mã, WY-r1): khi đã chốt phía, khớp nhãn chuẩn 82% Ngày / 89% Tuần, nhưng chỉ chốt phía ở ~30% số phiên</p>
    </div>
  );
}
