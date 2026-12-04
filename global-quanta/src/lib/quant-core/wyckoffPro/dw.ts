// Wyckoff Pro · liên hệ NGÀY ↔ TUẦN (docs/wyckoff-pro/22) — chỉ mô tả, không đổi engine.
//   Mỗi cấu trúc khung Ngày gắn với cấu trúc khung Tuần chứa tuần bắt đầu của nó (khoá tuần = Thứ Hai), kèm pha Tuần tại tuần đó
//   và pha Tuần hiện tại. Nhân quả: `knownFrom` = từ khi cả hai cấu trúc đã được lập; tuần chưa đóng nến
//   (tuần của nến Ngày cuối, khi nến Tuần cuối cùng tuần đó) bị bỏ — khớp quy tắc U4 ("chỉ nến tuần đã đóng").
//   Cùng phía = cả hai đã khẳng định phía và trùng nhau. Bộ nhãn G4: 164/170 cấu trúc Ngày đã rõ phía cùng phía với Tuần.
import type { Bar } from "../math";
import type { ProKind, ProPhase, ProResult, ProSide, ProStructure } from "./engine";
import { wyckoffPro } from "./engine";

/** Thứ Hai của tuần chứa ngày d. */
export function weekKey(d: string): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
  return t.toISOString().slice(0, 10);
}

export interface DWLink {
  dayId: string;
  week: { id: string; kind: ProKind; side: ProSide; phaseAtStart: ProPhase; phaseNow: ProPhase; status: ProStructure["status"]; support: number; resistance: number; start: string; end: string | null } | null;
  /** "same" cùng phía · "opposite" ngược phía · "open" một trong hai chưa rõ phía · "none" không có cấu trúc Tuần chứa. */
  relation: "same" | "opposite" | "open" | "none";
  /** Ngày sớm nhất liên hệ này biết được (nến Tuần lập cấu trúc Tuần, hoặc ngày bắt đầu cấu trúc Ngày nếu muộn hơn). */
  knownFrom: string | null;
}

/** Bỏ nến Tuần của tuần chưa đóng (tuần chứa nến Ngày cuối) để không dùng nến Tuần dở dang. */
export function closedWeeks(week: Bar[], lastDay: string): Bar[] {
  const last = week[week.length - 1];
  return last && weekKey(last.date) === weekKey(lastDay) && new Date(`${lastDay}T00:00:00Z`).getUTCDay() !== 5 ? week.slice(0, -1) : week;
}

export function linkDayWeek(day: ProResult, week: ProResult, weekBars: Pick<Bar, "date">[]): DWLink[] {
  const wk = weekBars.map((b) => weekKey(b.date));
  return day.structures.map((d) => {
    const k = weekKey(d.start);
    // Cấu trúc Tuần chứa tuần bắt đầu của cấu trúc Ngày. Liên hệ chỉ BIẾT ĐƯỢC từ khi cả hai đã được lập (knownFrom).
    const w = [...week.structures].reverse().find((s) => wk[s.startIndex] <= k && (s.endIndex == null || k <= wk[s.endIndex]));
    if (!w) return { dayId: d.id, week: null, relation: "none" as const, knownFrom: null };
    let phaseAtStart: ProPhase = "A";
    for (const p of w.phases) if (wk[p.fromIndex] <= k) phaseAtStart = p.phase;
    const relation = !d.side || !w.side ? "open" : d.side === w.side ? "same" : "opposite";
    return {
      dayId: d.id, relation, knownFrom: weekBars[w.createdIndex].date > d.start ? weekBars[w.createdIndex].date : d.start,
      week: { id: w.id, kind: w.kind, side: w.side, phaseAtStart, phaseNow: w.phase, status: w.status, support: w.support, resistance: w.resistance, start: w.start, end: w.end },
    };
  });
}

/** Tiện ích: chạy engine Tuần trên nến Tuần đã đóng rồi liên kết với kết quả Ngày. */
export function dayWeekLinks(day: ProResult, weekBars: Bar[], lastDay: string): { week: ProResult; links: DWLink[] } {
  const wb = closedWeeks(weekBars, lastDay);
  const week = wyckoffPro(wb, "W");
  return { week, links: linkDayWeek(day, week, wb) };
}

/**
 * G3d (tệp 26): phía cấu trúc Tuần tại mỗi nến Ngày, CHỈ từ nến Tuần đã đóng trước tuần của nến Ngày đó.
 * Phát lại sự kiện theo nến xác nhận (engine không vẽ lại — W7 = 0), nên một lượt chạy Tuần là đủ:
 *   Spring / SOS / JAC → mua; UTAD / SOW / ICE-break → bán; Spring-fail / UT-fail → bỏ; SOS-fail / SOW-fail → bỏ nếu chưa có Phase C.
 * Kết thúc theo closedIndex (nến PHÁT HIỆN), không theo endIndex (có thể ghi lùi về nến đỉnh) — sửa nhìn trước T-008 #1.
 */
export function weekSideFn(week: ProResult, weekBars: Pick<Bar, "date">[], dayBars: Pick<Bar, "date">[]): (i: number) => ProSide {
  const wk = weekBars.map((b) => weekKey(b.date));
  const memo = new Map<number, ProSide>();
  const atWeek = (k: number): ProSide => {
    if (memo.has(k)) return memo.get(k)!;
    let side: ProSide = null;
    // Còn hoạt động tại tuần k = chưa bị PHÁT HIỆN kết thúc tới hết tuần k (closedIndex), không theo endIndex ghi lùi (T-008 #1).
    const closedAt = (x: ProStructure) => x.closedIndex ?? x.endIndex;
    const s = [...week.structures].reverse().find((x) => x.createdIndex <= k && x.startIndex <= k && (closedAt(x) == null || closedAt(x)! > k));
    if (s) {
      let hadC = false;
      for (const e of [...s.events].filter((x) => x.confirmedIndex <= k).sort((a, b) => a.confirmedIndex - b.confirmedIndex)) {
        if (e.type === "Spring" || e.type === "UTAD") { hadC = true; side = e.type === "Spring" ? "long" : "short"; }
        else if (e.type === "SOS" || e.type === "JAC") side = "long";
        else if (e.type === "SOW" || e.type === "ICE-break") side = "short";
        else if (e.type === "Spring-fail" || e.type === "UT-fail") side = null;
        else if ((e.type === "SOS-fail" || e.type === "SOW-fail") && !hadC) side = null;
      }
    }
    memo.set(k, side);
    return side;
  };
  const kOf: number[] = [];
  let k = -1;
  for (const d of dayBars) {
    const dk = weekKey(d.date);
    while (k + 1 < wk.length && wk[k + 1] < dk) k++;
    kOf.push(k);
  }
  return (i: number) => (kOf[i] != null && kOf[i] >= 0 ? atWeek(kOf[i]) : null);
}
