// T-293 / T-294 — phần thêm của chỉ báo "Thời điểm và sự kiện": thẻ các đợt cổ tức trước, dải bối cảnh ngành, vùng giá THĂM DÒ. Hàm thuần.
// Ba phần này KHÔNG đổi trạng thái thời gian (model.ts): chỉ thêm chữ, dải và khung viền.
import { inSpans } from "../../time-center/corpFacts";
import { day, rightFrom, sessions, shift, vnd, type TimeEvents, type Tone } from "./model";

// ---- Thẻ lịch sử ----
export interface PastDividend { ex: string; cash: number; /** Từ đóng cửa phiên đầu sau công bố tới đóng cửa phiên cuối còn quyền, trừ VN-Index. */ pre: number | null; /** Từ đóng cửa phiên cuối còn quyền, giữ thêm 5 phiên, trừ VN-Index. */ post: number | null }
export const HOLD = 5;
type Px = readonly { date: string; close: number }[];
/** Các đợt chỉ trả tiền đã qua ngày GDKHQ. Giá PHẢI là giá điều chỉnh cộng dồn, nếu không khoảng giảm vì cổ tức bị tính thành lỗ. */
export function pastDividends(m: TimeEvents, bars: Px, bench: Px): PastDividend[] {
  const done = bars.filter((b) => b.close > 0 && b.date.slice(0, 10) < m.today), at = new Map(done.map((b, i) => [b.date.slice(0, 10), i])), ix = new Map(bench.map((b) => [b.date.slice(0, 10), b.close]));
  const excess = (i: number | undefined, j: number | undefined) => {
    if (i == null || j == null || j <= i || j >= done.length) return null;
    const a = done[i], b = done[j], x = ix.get(a.date.slice(0, 10)), y = ix.get(b.date.slice(0, 10));
    return x && y ? b.close / a.close - y / x : null;
  };
  return m.rights.filter((r) => r.ex < m.today && r.cash > 0 && !r.extra.length && !r.conflict).flatMap((r) => {
    const c = at.get(r.lastCum); if (c == null) return [];
    const first = r.disclosed && r.disclosed < r.lastCum ? shift(m.cal, r.disclosed, 1) : null;
    const row = { ex: r.ex, cash: r.cash, pre: first ? excess(at.get(first), c) : null, post: excess(c, c + HOLD) };
    return row.pre == null && row.post == null ? [] : [row];
  }).reverse();
}
export const pctText = (v: number | null) => (v == null ? "chưa đủ" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(1).replace(".", ",")}%`);

// ---- Ngành ----
export interface SectorContext { ticker: string; dataAsOf: string | null; sector: { code: string; name: string } | null; state: "buy" | "avoid" | "none" | null; since: string | null; sessions: number | null; zones: { kind: "buy" | "avoid"; from: string; to: string | null }[]; top: { ticker: string; weight: number } | null; hidden: string | null }
/** Tên cũ của SZ-v1 là "vùng mua / vùng tránh"; ở đây gọi theo đúng cái nó đo là đà, vì không phải điểm mua bán. */
export function sectorLine(s: SectorContext): string {
  if (s.hidden || !s.sector) return `Không hiện đà ngành: ${lower(s.hidden ?? "chưa có dữ liệu")}.`;
  const what = s.state === "buy" ? `đà mạnh từ ${day(s.since ?? "")}` : s.state === "avoid" ? `đà yếu từ ${day(s.since ?? "")}` : "đà trung tính";
  return `Ngành ${s.sector.name}: ${what}${s.dataAsOf ? `, tới ${day(s.dataAsOf)}` : ""}. Chỉ là bối cảnh, không đổi trạng thái của mã.`;
}
const lower = (t: string) => (/^[A-ZĐ]{3}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));

// ---- Vùng giá (bộ PZ) ----
export interface PriceZone { ticker: string; date: string; scope: "ELITE" | "SOLO"; state: string; pivot: number | null; stopRef: number | null; zoneLow: number | null; zoneHigh: number | null; missingVi: string[]; reasonVi: string | null }
export interface ZoneRead { chip: { tone: Tone | "zone"; text: string }; note: string; /** Khung để vẽ; null = không vẽ. */ box: { lo: number; hi: number; pivot: number; stop: number } | null }
const WAIT: Record<string, string> = { IN_BASE: "Chờ · trong nền", NO_SETUP: "Chờ · chưa có nền", EXTENDED: "Chờ · đã tăng nóng", COOLING: "Chờ · hạ nhiệt", REBASING: "Chờ · dựng nền mới", FAILED: "Chờ · hỏng nền" };
const plain = (t: string) => t.replace(/pivot/g, "điểm phá vỡ").replace(/vùng mua/g, "vùng xem xét").replace(/ — /g, ", ").replace(/\d{4}-(\d{2})-(\d{2})/g, "$2/$1").replace("khác phiên của bảng", "nên chưa xếp được vị trí").replace(/\.$/, "");
/** `live` = giá đang khớp. Trả null khi trạng thái thời gian đã là Đứng ngoài hoặc Thiếu dữ liệu: khi đó nói thêm vùng giá chỉ gây hiểu lầm. */
export function readZone(m: TimeEvents, z: PriceZone | null, live: number | null): ZoneRead | null {
  if (!z || z.ticker !== m.ticker || m.missing.corp || inSpans(m.halts, m.next) || m.exit) return null;
  const none = (note: string): ZoneRead => ({ chip: { tone: "neutral", text: "Chưa có vùng giá" }, note, box: null }), at = `chốt ${day(z.date)}`, solo = z.scope === "SOLO" ? " Mã ngoài danh sách theo dõi của Elite nên tính riêng." : "";
  const right = m.rights.find((r) => r.ex > z.date && r.ex <= m.next);
  if (right) return none(`Vùng giá ${at} trước ngày GDKHQ ${day(right.ex)}, giá ${right.ex > m.today ? "sẽ" : "đã"} đổi gốc. Chờ chốt phiên.`);
  { const r = rightFrom(m, m.next); if (r?.conflict) return none(r.one ? "Đợt quyền mới có một nguồn nên chưa dùng vùng giá." : "Ngày GDKHQ lệch nguồn nên chưa dùng vùng giá."); }
  if (sessions(m.cal, z.date, m.today) > 2) return none(`Vùng giá mới ${at}, đã cũ.`);
  const levels = z.pivot && z.stopRef && z.zoneLow && z.zoneHigh ? { lo: z.zoneLow, hi: z.zoneHigh, pivot: z.pivot, stop: z.stopRef } : null;
  if (z.state === "BUY_ZONE" && levels) {
    const { lo, hi, stop } = levels;
    if (live != null && live <= stop) return { chip: { tone: "neutral", text: "Chờ · dưới đáy nền" }, note: `Giá ${vnd(live)} đã dưới đáy nền ${vnd(stop)} (${at}), chờ chốt phiên.${solo}`, box: null };
    const move = live == null ? "" : live > hi ? ` Giá ${vnd(live)} đã vượt vùng.` : live < lo ? ` Giá ${vnd(live)} đã xuống dưới vùng.` : "";
    return { chip: { tone: "zone", text: "Vùng xem xét · THĂM DÒ" }, note: `Vùng ${vnd(lo).replace(" đ", "")}–${vnd(hi)}, đáy nền ${vnd(stop)}, ${at}.${move}${solo}`, box: levels };
  }
  const text = WAIT[z.state]; if (!text) return none(`${plain(z.missingVi[0] ?? "Chưa đủ dữ liệu giá")}.${solo}`);
  const enter = z.state === "IN_BASE" && levels && live != null && live >= levels.lo && live <= levels.hi ? ` Giá ${vnd(live)} vừa vào vùng, chờ chốt phiên.` : "", why = z.missingVi[0] ?? z.reasonVi;
  return { chip: { tone: "neutral", text }, note: `${why ? `${plain(why)}, ` : "Vị trí giá "}${at}.${enter}${solo}`, box: null };
}
/** Câu bằng chứng luôn đi cùng khung vùng giá. Nguồn: evidenceRegistry.js, PZ-r2. */
export const ZONE_PROOF = "Luật vùng giá này đã kiểm và không đạt: 1,1% mỗi năm so với 5,1% khi không dùng. Chỉ để quan sát.";
