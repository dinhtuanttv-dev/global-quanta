// Nhịp nghi thức theo phiên (ý 8, R19). Pha lấy từ topbar sessions.VN.phase (đã có lịch nghỉ thật) + giờ VN để tách ATO/ATC/sáng trước phiên.
import type { SessionPhase } from "../../../hooks/useTopbar";

export type Ritual = "sleep" | "dawn" | "ato" | "session" | "lunch" | "atc" | "dusk";
export interface RitualInfo { ritual: Ritual; labelVi: string; flame: number; grant: boolean }

/** Giờ VN (UTC+7) dạng phút trong ngày. */
export function vnMinutes(d: Date): number { return ((d.getUTCHours() + 7) % 24) * 60 + d.getUTCMinutes(); }

const R: Record<Ritual, Omit<RitualInfo, "ritual">> = {
  sleep: { labelVi: "Đèn ngủ (ngoài ngày giao dịch)", flame: 0.35, grant: false },
  dawn: { labelVi: "Trước giờ mở cửa: trao điều ước", flame: 0.8, grant: true },
  ato: { labelVi: "Phiên mở cửa (ATO)", flame: 1.15, grant: true },
  session: { labelVi: "Trong phiên", flame: 1, grant: true },
  lunch: { labelVi: "Nghỉ trưa: đèn vặn nhỏ", flame: 0.55, grant: true },
  atc: { labelVi: "Phiên đóng cửa (ATC)", flame: 1.2, grant: true },
  dusk: { labelVi: "Sau phiên: khói đọng", flame: 0.6, grant: true },
};

export function ritualOf(phase: SessionPhase | null | undefined, now: Date): RitualInfo {
  const m = vnMinutes(now);
  let r: Ritual;
  if (phase === "holiday") r = "sleep";
  else if (phase === "break") r = "lunch";
  else if (phase === "open" || phase === "auction" || phase === "closing") r = m < 9 * 60 + 15 ? "ato" : m >= 14 * 60 + 30 ? "atc" : "session";
  else if (phase === "pre_open") r = "dawn";
  else {
    const dow = new Date(now.getTime() + 7 * 3_600_000).getUTCDay();
    if (dow === 0 || dow === 6) r = "sleep";
    else r = m < 9 * 60 ? "dawn" : m >= 15 * 60 ? "dusk" : m >= 11 * 60 + 30 && m < 13 * 60 ? "lunch" : "session";
  }
  return { ritual: r, ...R[r] };
}
