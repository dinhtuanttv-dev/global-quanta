// CH2 (05/12/2026): checklist "độ chuẩn mẫu" của cốc tay cầm v2 — 10 tiêu chí mềm O'Neil (chỉ mô tả, không lọc, chưa kiểm định).
import type { CupCheck } from "../../../../lib/ta-command-center/cupHandle/cupGeometry";

const VALUE_UNIT: Record<string, string> = {
  depthIdeal: "%", priorVol: "×", bottomDry: "×", rightVol: "×", handleDry: "×", marketDepth: "% VN-Index", handleDepthIdeal: "%", rightLipIdeal: "%", uStrong: "%", handleAboveMa50: "",
};
const fmtV = (c: CupCheck) => {
  if (c.value == null) return "";
  if (c.key === "handleAboveMa50") return `MA50 ${Math.round(c.value).toLocaleString("vi-VN")}`;
  return `${c.value.toLocaleString("vi-VN", { maximumFractionDigits: VALUE_UNIT[c.key] === "×" ? 2 : 1 })}${VALUE_UNIT[c.key] ?? ""}`;
};

export default function CupChecklist({ items, std }: { items: CupCheck[]; std: number | null }) {
  const measured = items.filter((x) => x.ok != null);
  return (
    <div className="space-y-1" data-testid="cup-checklist">
      <p className="text-[11px] text-slate-300">
        Độ chuẩn mẫu <b className="text-slate-50 tabular-nums" data-testid="cup-std">{std != null ? `${std}%` : "—"}</b>
        <span className="text-slate-500"> · {measured.filter((x) => x.ok).length}/{measured.length} tiêu chí đo được · mô tả, chưa kiểm định</span>
      </p>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-0.5 text-[10.5px]">
        {items.map((c) => (
          <li key={c.key} className="flex items-start gap-1.5 min-w-0" data-check={c.key} data-ok={c.ok == null ? "na" : String(c.ok)}>
            <span aria-hidden="true" className={`w-3 shrink-0 font-bold ${c.ok == null ? "text-slate-500" : c.ok ? "text-emerald-400" : "text-rose-400"}`}>{c.ok == null ? "–" : c.ok ? "✓" : "✗"}</span>
            <span className="min-w-0">
              <span className={c.ok == null ? "text-slate-500" : "text-slate-200"}>{c.label}</span>
              <span className="text-slate-500"> · {c.norm}{fmtV(c) ? ` · ${fmtV(c)}` : ""}{c.ok == null ? " · chưa đo được" : ""}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
