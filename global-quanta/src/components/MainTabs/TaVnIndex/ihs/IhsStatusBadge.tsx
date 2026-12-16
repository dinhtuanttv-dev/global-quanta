// IH5 (16/12/2026): huy hiệu trạng thái Vai đầu vai ngược — cùng kiểu CupStatusBadge.
import { IHS_KIND_SHORT, IHS_STATUS_SHORT, IHS_STATUS_TONE, type IhsKind, type IhsStatus } from "../../../../lib/ta-command-center/ihs/ihsTypes";

const TONE_CLASS: Record<(typeof IHS_STATUS_TONE)[IhsStatus], string> = {
  up: "bg-emerald-500/10 text-emerald-300",
  info: "bg-indigo-500/10 text-indigo-200",
  warn: "bg-amber-500/10 text-amber-300",
  down: "bg-rose-500/10 text-rose-300",
  muted: "bg-slate-500/15 text-slate-300",
};

export function IhsKindBadge({ kind }: { kind: IhsKind }) {
  const cls = kind === "CONTINUATION" ? "border-indigo-400/40 text-indigo-200" : kind === "BOTTOM" ? "border-violet-400/40 text-violet-200" : "border-dashed border-slate-400/40 text-slate-300";
  return <span className={`text-[10.5px] px-1.5 py-0.5 rounded-full whitespace-nowrap border ${cls}`} data-testid="ihs-kind" data-kind={kind}>{IHS_KIND_SHORT[kind]}</span>;
}

export default function IhsStatusBadge({ status, title }: { status: IhsStatus; title?: string | null }) {
  return (
    <span className={`text-[10.5px] px-1.5 py-0.5 rounded-full font-bold whitespace-nowrap ${TONE_CLASS[IHS_STATUS_TONE[status]]}`}
      title={title ?? undefined} data-testid="ihs-status" data-status={status}>
      {IHS_STATUS_SHORT[status]}
    </span>
  );
}
