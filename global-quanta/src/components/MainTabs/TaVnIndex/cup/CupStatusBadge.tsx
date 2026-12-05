// CH2 (05/12/2026): huy hiệu trạng thái cốc tay cầm v2 — dùng ở bảng CAN SLIM, phân tích chuyên sâu, Smart Note.
import { CUP_STATUS_SHORT, CUP_STATUS_TONE, CUP_TIER_SHORT, CUP_TIER_TITLE, type CupStatus, type CupTier } from "../../../../lib/ta-command-center/cupHandle/cupGeometry";

const TONE_CLASS: Record<(typeof CUP_STATUS_TONE)[CupStatus], string> = {
  up: "bg-emerald-500/10 text-emerald-300",
  info: "bg-sky-500/10 text-sky-300",
  warn: "bg-amber-500/10 text-amber-300",
  down: "bg-rose-500/10 text-rose-300",
  muted: "bg-slate-500/15 text-slate-300",
};

export function isCupStatus(s: string | null | undefined): s is CupStatus {
  return !!s && s in CUP_STATUS_SHORT;
}

/** CH-r2: bậc mẫu hình — "Chuẩn O'Neil" (viền xanh) / "Mở rộng" (viền vàng, nét đứt). */
export function CupTierBadge({ tier }: { tier: CupTier }) {
  return (
    <span className={`text-[10px] px-1.5 py-0.5 rounded-full whitespace-nowrap border ${tier === "oneil" ? "border-sky-400/40 text-sky-200" : "border-dashed border-amber-400/50 text-amber-200"}`}
      title={CUP_TIER_TITLE[tier]} data-testid="cup-tier" data-tier={tier}>
      {CUP_TIER_SHORT[tier]}
    </span>
  );
}

export default function CupStatusBadge({ status, title, tier, className = "" }: { status: CupStatus; title?: string | null; tier?: CupTier; className?: string }) {
  const badge = (
    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold whitespace-nowrap ${TONE_CLASS[CUP_STATUS_TONE[status]]} ${className}`}
      title={title ?? undefined} data-testid="cup-status" data-status={status}>
      {CUP_STATUS_SHORT[status]}
    </span>
  );
  return tier ? <span className="inline-flex items-center gap-1 flex-wrap">{badge}<CupTierBadge tier={tier} /></span> : badge;
}
