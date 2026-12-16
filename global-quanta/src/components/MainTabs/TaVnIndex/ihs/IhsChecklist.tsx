// IH5 (16/12/2026): checklist "độ chuẩn mẫu" Vai đầu vai ngược — tiêu chí mềm (chỉ mô tả, không lọc, chưa kiểm định).
import type { IhsCheck } from "../../../../lib/ta-command-center/ihs/ihsTypes";

const UNIT: Record<string, string> = { touches3: " lần", shoulderSym: "%", flatNeck: "%", rsVolDry: "×", breakoutVol: "×", rsBase: "%" };
const fmtV = (c: IhsCheck) => (c.value == null ? "" : `${c.value.toLocaleString("vi-VN", { maximumFractionDigits: UNIT[c.key] === "×" ? 2 : 1 })}${UNIT[c.key] ?? ""}`);

export default function IhsChecklist({ items, std }: { items: IhsCheck[]; std: number | null }) {
  const measured = items.filter((x) => x.ok != null);
  return (
    <div className="space-y-1" data-testid="ihs-checklist">
      <p className="text-[11px] text-slate-300">
        Độ chuẩn mẫu <b className="text-slate-50 tabular-nums" data-testid="ihs-std">{std != null ? `${std}%` : "—"}</b>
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
