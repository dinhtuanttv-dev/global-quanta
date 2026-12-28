// T-302 (cờ dilutionV2) — cổ phiếu mới của các đợt phát hành trên làn "Quyền và tiền": phần thuần. Ngày giao dịch do Gateway nối (backend/src/market/elite/dilutionLink.js).
// Mô tả lịch, không phải tín hiệu bán: PX-r1 (520 đợt) không thấy khác biệt có ý nghĩa. Đặc tả: docs/ta-thoi-diem-su-kien/03_DUONG_MUA_PHA_LOANG.md.
import { day, sessions, type TimeEvents, type Upcoming } from "./model";

export interface Issue {
  ex: string; cat: "STOCK" | "BONUS" | "RIGHTS"; /** % cổ phiếu thêm. */ ratio: number; disclosed: string | null; /** Hạn nộp tiền (quyền mua). */ due: string | null; /** Giá phát hành, đồng. */ price: number | null;
  listing: string; basis: "ANNOUNCED" | "ESTIMATED_OWN" | "ESTIMATED_MARKET"; listed: boolean; /** Quá ngày ước tính mà chưa thấy công bố. */ late: boolean; /** Phần giá trị mất nếu có quyền mà không đăng ký. */ skipLoss: number | null;
}
export interface DilutionDoc { ticker: string; issues?: Issue[] }
export const SHARES = { min: 5, strong: 10, fade: 5, late: 20 } as const;
const pct = (v: number) => `${v.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`, WHAT = { STOCK: "cổ tức cổ phiếu", BONUS: "cổ phiếu thưởng", RIGHTS: "quyền mua" } as const;
export const approx = (i: Issue) => `${i.basis === "ANNOUNCED" ? "" : "≈"}${day(i.listing)}`;
/** Còn đáng nói: chưa giao dịch, hoặc mới giao dịch trong 5 phiên; ngày ước tính trôi qua quá 20 phiên mà không có công bố thì thôi. */
export const alive = (m: TimeEvents, i: Issue) => { const n = sessions(m.cal, i.listing, m.today); return n <= (i.late ? SHARES.late : SHARES.fade); };
export const usable = (d: DilutionDoc | null | undefined, ticker: string): Issue[] => (d?.ticker === ticker && Array.isArray(d.issues) ? d.issues.filter((i) => i.ratio >= SHARES.min && i.ex && i.listing > i.ex) : []);
export function shareLabel(i: Issue, compact: boolean): string {
  const when = i.late ? `quá ${approx(i)}, chưa công bố` : compact ? approx(i) : `giao dịch ${approx(i)}`;
  return compact ? `${i.cat === "RIGHTS" ? "quyền " : ""}+${pct(i.ratio)} · ${when}` : `${i.cat === "RIGHTS" ? "quyền mua " : ""}+${pct(i.ratio)} cổ phiếu · ${when}`;
}

/** Câu phụ về cổ phiếu mới. `at` = phiên đang hỏi; `buy` = ngày mua của lô đang giữ. */
export function shareNote(m: TimeEvents, issues: readonly Issue[], o: { at: string; buy: string | null }): string {
  const live = issues.filter((i) => alive(m, i)); if (!live.length) return "";
  const held = o.buy, from = held ?? o.at, mine = live.filter((i) => from < i.ex), other = live.filter((i) => from >= i.ex), out: string[] = [];
  for (const i of mine) {
    const right = i.cat === "RIGHTS", soon = i.late ? `đã quá ngày ước tính ${approx(i)}, chưa thấy công bố` : `chưa bán được tới ${approx(i)}`;
    if (i.listed) { out.push(`${right ? "Cổ phiếu mua theo quyền" : "Phần nhận thêm"} đã giao dịch từ ${day(i.listing)}.`); continue; }
    const got = right ? `${held ? "Nếu bạn đã đăng ký" : "Nếu giữ qua GDKHQ và đăng ký"} quyền mua ${pct(i.ratio)}, cổ phiếu mới ${soon}.` : `${held ? "Phần" : `Giữ qua GDKHQ ${day(i.ex)} thì phần`} nhận thêm ${pct(i.ratio)} ${soon}; số cổ phiếu tăng, tỷ lệ sở hữu không đổi.`;
    out.push(`${got}${right && i.skipLoss && (!i.due || i.due >= m.today) ? ` Có quyền mà không đăng ký thì mất khoảng ${pct(i.skipLoss * 100)} giá trị, tính theo giá trước GDKHQ.` : ""}`);
  }
  // Ngày của các đợt đang chờ đã nằm ở danh sách mốc bên dưới; ở đây chỉ nói điều người mua cần biết.
  if (!held && other.length) {
    const wait = other.filter((i) => !i.listed && !i.late), odd = other.filter((i) => i.late), done = other.filter((i) => i.listed), dates = (l: Issue[]) => [...new Set(l.map((i) => day(i.ex)))].join(", ");
    if (wait.length) out.push(`Mua phiên này không nhận cổ phiếu mới của đợt GDKHQ ${dates(wait)}.`);
    for (const i of odd) out.push(`Cổ phiếu mới của đợt ${WHAT[i.cat]} ${pct(i.ratio)} đã quá ngày ước tính ${approx(i)}, chưa thấy công bố.`);
    for (const i of done) out.push(`Cổ phiếu mới của đợt ${WHAT[i.cat]} ${pct(i.ratio)} đã giao dịch từ ${day(i.listing)}.`);
  }
  return out.join(" ");
}
/** Mốc cho danh sách chữ (bản đọc được của thanh trên làn). */
export function shareUpcoming(m: TimeEvents, issues: readonly Issue[]): (Upcoming & { at: string })[] {
  return issues.filter((i) => !i.listed && !i.late && i.listing >= m.today).map((i) => ({ at: i.listing, key: `new-${i.ex}-${i.cat}-${i.ratio}`, title: `Cổ phiếu mới giao dịch ${approx(i)}`, sub: `${WHAT[i.cat]} ${pct(i.ratio)} · ${i.basis === "ANNOUNCED" ? "đã công bố" : "ước tính"}`, est: i.basis !== "ANNOUNCED" }));
}

export interface ShareEnd { p: number; est: boolean; label: string; /** Khi không đủ chỗ. */ short: string; due: number | null; strong: boolean }
export interface ShareBar { ex: number; ends: ShareEnd[]; faded: boolean }
export function shareBars(m: TimeEvents, issues: readonly Issue[], oldest: string, pos: (d: string) => number | null, compact: boolean): ShareBar[] {
  const by = new Map<string, Issue[]>(); for (const i of issues) if (i.ex >= oldest) (by.get(i.ex) ?? by.set(i.ex, []).get(i.ex)!).push(i);
  return [...by].map(([ex, list]) => { const on = list.filter((i) => alive(m, i)), show = on.length ? on : list; return { ex: pos(ex) ?? -1, faded: !on.length, ends: [...show].sort((a, b) => a.listing.localeCompare(b.listing)).map((i) => ({ p: pos(i.listing) ?? -1, est: i.basis !== "ANNOUNCED", label: on.length ? shareLabel(i, compact) : "", short: on.length ? shareLabel(i, true) : "", due: i.due ? pos(i.due) : null, strong: i.ratio >= SHARES.strong })) }; });
}
