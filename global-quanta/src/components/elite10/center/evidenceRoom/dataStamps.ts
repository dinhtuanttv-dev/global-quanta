// T-192: gộp 5 chip mốc dữ liệu (Decision / Nến / Tin biết / Phiên kỳ vọng / KL chốt) thành MỘT chip.
// Bình thường: "Dữ liệu đến dd/mm". Khi các mốc phiên LỆCH nhau (hoặc phiên chưa đóng): chip chuyển cảnh báo và nêu từng mốc ngay trong chữ,
// nên ẩn bớt không làm mất tín hiệu bất thường. "Tin biết" là mốc Gateway biết bản tin (thời điểm, không phải phiên) nên chỉ nằm trong tooltip, không tính lệch.
import { dateVi } from "./roomView";

export interface Stamps {
  decision?: string | null; candle?: string | null; expected?: string | null; volume?: string | null;
  known?: string | null; knownClock?: string | null; pending?: boolean;
}
export interface StampSummary { text: string; warn: boolean; title: string }

export function summarizeStamps(s: Stamps): StampSummary {
  const rows: [string, string | null | undefined][] = [["Decision", s.decision], ["Nến", s.candle], ["Phiên kỳ vọng", s.expected], ["KL chốt", s.volume]];
  const present = rows.filter((r): r is [string, string] => Boolean(r[1]) && dateVi(r[1]) !== "—");
  const distinct = new Set(present.map(([, v]) => dateVi(v, true)));
  const mismatch = distinct.size > 1;
  const warn = mismatch || Boolean(s.pending);
  const known = s.known ? `Tin biết ${dateVi(s.known)}${s.knownClock && s.knownClock !== "—" ? ` ${s.knownClock}` : ""}` : null;
  const title = [...present.map(([l, v]) => `${l} ${dateVi(v, true)}`), known].filter(Boolean).join("\n") || "Chưa có mốc dữ liệu";
  if (!present.length) return { text: "Chưa có mốc dữ liệu", warn: false, title };
  const head = s.decision && dateVi(s.decision) !== "—" ? s.decision : present[0][1];
  const text = warn ? `Mốc lệch · ${present.map(([l, v]) => `${l} ${dateVi(v)}`).join(" · ")}` : `Dữ liệu đến ${dateVi(head)}`;
  return { text, warn, title };
}
