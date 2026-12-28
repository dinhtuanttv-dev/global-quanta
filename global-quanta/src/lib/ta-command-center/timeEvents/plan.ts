// T-303 (cờ taTimePlan) — Timeline điểm mua trên làn "Nếu mua phiên này": phần thuần. Lấy ĐÚNG ngày của tab Timeline (/api/elite/buy-timing), không tính lại.
// Chỉ tham khảo: nhóm "gần đạt" hiển thị thắng cao nhưng kiểm ngược không giữ được, nên không in tỷ lệ thắng và không gọi là tối ưu.
import type { TimelineRow } from "../../cotuc/buy-timeline";
import { day, sessions, shift, type TimeEvents } from "./model";

export const PLAN = { near: 10, /** Lệch với làn KQKD từ chừng này phiên thì không vẽ. */ gap: 3, /** Xa hơn phần chừa bên phải thì không có gì để xem. */ reach: 40 } as const;
/** Lịch sử TO-v1 (divRunup.js), chốt 27/12/2026. */
export const TO_PROOF = "trung bình các đợt trước +1,48% so với VN-Index, riêng năm 2026 −0,5%";
export interface ToEvent { ex: string; disclosed: string | null; qualifies: boolean; entryDate: string | null }
export interface ToDoc { ticker: string; events?: ToEvent[] }
export interface Rail { from: string; to: string; exit: string | null; label: string; /** Khi không đủ chỗ. */ short: string; /** Mẫu đạt kiểm định: nét trắng, vẫn đứt vì ngày ước tính. */ proven: boolean }
export interface PlanRead { rail: Rail | null; line: string; /** Ray còn xa, chỉ vẽ khi người dùng bấm "Xem". */ far: Rail | null }

const WHAT: Record<string, string> = { e1: "trước KQKD", e2: "giữ qua KQKD", e3: "sau KQKD", e4: "sau KQKD", w1: "gom sớm trước mùa cổ tức", w2: "trước họp cổ đông", w3: "trước GDKHQ", w4: "sau GDKHQ", w5: "sau khi cổ tức về tài khoản" };
type Kind = "draw" | "far" | "wait" | "gap" | "avoid";
interface Hit { row: TimelineRow; kind: Kind; away: number }
const dist = (m: TimeEvents, d: string, a: string, b: string) => (d < a ? sessions(m.cal, d, a) : d > b ? sessions(m.cal, b, d) : 0);

function judge(m: TimeEvents, r: TimelineRow): Hit | null {
  if (r.status === "PASSED" || r.entryToDate < m.next) return null;
  const away = Math.max(0, sessions(m.cal, m.next, r.entryFromDate)), hit = (kind: Kind): Hit => ({ row: r, kind, away });
  if (r.kind === "DIVIDEND") {
    // Đã có GDKHQ công bố thì cửa sổ dựng trên ngày ước tính không còn nghĩa.
    if (r.eventDateBasis !== "CONFIRMED" && m.rights.some((x) => x.ex > m.today && x.disclosed)) return null;
  } else {
    if (m.missing.earnings) return hit("gap");
    const done = m.earnings.find((e) => e.reported && dist(m, r.eventDate, e.reported, e.reported) < PLAN.gap), after = r.windowId === "e3" || r.windowId === "e4";
    if (done && !after) return null; // đã công bố: mẫu trước KQKD hết nghĩa
    if (after) { if (r.decisionLevel === "AVOID") return hit("avoid"); if (!done) return hit("wait"); }
    else if (!m.earnings.some((e) => !e.reported && !e.overdue && dist(m, r.eventDate, e.from, e.to) < PLAN.gap)) return hit(r.decisionLevel === "AVOID" ? "avoid" : "gap");
  }
  if (r.decisionLevel === "AVOID") return hit("avoid");
  return hit(away <= PLAN.near ? "draw" : "far");
}
const RANK: Record<Kind, number> = { draw: 0, far: 1, wait: 2, gap: 3, avoid: 4 };

export function readPlan(m: TimeEvents, rows: readonly TimelineRow[], to: readonly ToEvent[], compact: boolean): PlanRead {
  const none: PlanRead = { rail: null, line: "", far: null }; if (m.missing.corp || m.exit) return none;
  const hits = rows.filter((r) => r.ticker === m.ticker).flatMap((r) => judge(m, r) ?? []).sort((a, b) => RANK[a.kind] - RANK[b.kind] || a.away - b.away || a.row.entryFromDate.localeCompare(b.row.entryFromDate)), h = hits[0] ?? null;
  const rest = hits.slice(1).filter((x) => x.kind === "draw" || x.kind === "far" || x.kind === "wait").length, more = rest ? ` Còn ${rest} khung khác ở tab Timeline.` : "";
  // Săn cổ tức TO-v1: luật chỉ đo đúng phiên đầu sau công bố, vào muộn hơn không có số nào chống lưng.
  const t = to.find((e) => e.qualifies && e.ex > m.next && e.disclosed) ?? null, tIn = t ? t.entryDate ?? shift(m.cal, t.disclosed!, 1) : null;
  if (tIn && tIn === m.next) return { rail: { from: tIn, to: tIn, exit: shift(m.cal, t!.ex, -1), label: compact ? "săn cổ tức · thăm dò" : `Săn cổ tức ${day(tIn)} · thăm dò`, short: "thăm dò", proven: false }, line: `Săn cổ tức: ${day(tIn)} là phiên vào duy nhất của luật, ra trước GDKHQ ${day(t!.ex)}. Thăm dò: ${TO_PROOF}.${hits.length ? ` Còn ${hits.length} khung khác ở tab Timeline.` : ""}`, far: null };
  const gone = tIn && tIn < m.next ? ` Săn cổ tức (thăm dò): đã qua phiên vào ${day(tIn)} của luật.` : "";
  if (!h) return { ...none, line: gone.trim() };
  const r = h.row, q = r.eventDateBasis === "CONFIRMED" ? "" : "≈", span = `${q}${day(r.entryFromDate)}–${day(r.entryToDate)}`, what = WHAT[r.windowId] ?? "theo lịch", proven = r.tier === "VALIDATED";
  if (h.kind === "avoid") return { ...none, line: `Timeline đang xếp Tránh với mẫu ${what}.${gone}` };
  if (h.kind === "gap") return { ...none, line: `Timeline: hai nguồn ngày KQKD chưa khớp nên không vẽ khung ${what}.${gone}` };
  if (h.kind === "wait") return { ...none, line: `Timeline: mẫu sau KQKD chỉ xét mua sau khi công bố thật.${more}${gone}` };
  const rail: Rail = { from: r.entryFromDate, to: r.entryToDate, exit: r.exitDate, label: `Timeline ${span}${compact ? "" : proven ? " · ngày ước tính" : " · tham khảo"}`, short: span, proven };
  const line = `Timeline: mẫu ${what} xét mua ${span}, ra ${q}${day(r.exitDate)}${h.away ? `, còn ${h.away} phiên` : ", đang trong khung"}. ${proven ? `Mẫu đạt kiểm định${q ? ", ngày còn ước tính" : ""}.` : "Tham khảo, chưa chứng minh được hiệu quả."}${more}${gone}`;
  if (h.kind === "draw") return { rail, line, far: null };
  return { rail: null, line, far: h.away <= PLAN.reach - 3 ? rail : null };
}
