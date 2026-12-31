// T-306 (cờ taTimeOnchart) — câu ngắn luôn hiện trên chart, thay cho bảng dưới chart. Hàm thuần. Mỗi câu có vài độ dài để chọn theo chỗ trống; bản đầy đủ nằm trong thẻ.
// Không nói như lệnh mua bán: "nếu mua… thì hàng về…", không dấu ✓. Đặc tả: docs/ta-thoi-diem-su-kien/04_BO_BANG.md.
import { arrivalOf } from "../../time-center/corpFacts";
import { day, entryTone, gets, lastEntry, rightAhead, rightFrom, type Lot, type Read, type TimeEvents } from "./model";
import type { Issue } from "./shares";

/** ok = kịp, late = không kịp hoặc cần quyết, sell = cảnh báo, ask = cần nhập, unknown = lệch nguồn, none = không có gì đặc biệt. */
export type SayTone = "ok" | "late" | "sell" | "ask" | "unknown" | "none";
export interface Say { tone: SayTone; /** Dài tới ngắn. */ forms: string[] }
const price = (v: number) => v.toLocaleString("vi-VN");
const same = (tone: SayTone, ...forms: string[]): Say => ({ tone, forms });

/** Câu khi chưa có hàng, hỏi phiên `at`. `read` = kết quả readEntry của cùng phiên. */
export function sayEntry(m: TimeEvents, at: string, read: Read | null, pinned = false): Say {
  if (m.missing.corp) return same("none", m.missing.corp);
  const v = arrivalOf(m.cal, m.halts, at), chip = read?.chips[0];
  if (chip?.tone === "sell") return same("sell", read!.main.replace(/\.$/, ""), chip.text);
  if (!v || chip?.text === "Thị trường nghỉ") return same("none", chip?.text ?? "Chưa tính được");
  const past = at < m.next, r = rightFrom(m, at), t = entryTone(m, at), back = day(v.sellable ?? v.arrive);
  const come = v.halted ? (v.sellable ? `bán được sớm nhất ${back}` : "mã tạm ngừng, chưa rõ ngày bán được") : `hàng về ${v.lag === 2 ? "chiều " : ""}${back}`;
  const [long, short] = t === "ok" ? [`kịp bán trước GDKHQ ${day(r!.ex)}`, "kịp trước quyền"] : t === "late" ? [`không kịp bán trước GDKHQ ${day(r!.ex)}`, "không kịp"] : t === "unknown" ? r?.one ? [`GDKHQ ${day(r.ex)} mới CafeF ghi, chưa tính hạn`, "mới một nguồn"] : ["ngày quyền lệch nguồn", "lệch nguồn"] : r && at === r.ex ? ["không còn quyền đợt này", "hết quyền"] : ["chưa ghi nhận mốc quyền", "chưa có mốc"];
  if (m.fix) {
    // Điện thoại chỉ có khoảng 156 px. Bỏ ngày hàng về (thanh ba đã ghi), giữ chữ "Nếu" để không thành lời khuyên.
    const word = t === "ok" ? "kịp bán" : t === "late" ? "không kịp" : t === "unknown" ? r?.one ? "mới một nguồn" : "lệch nguồn" : r && at === r.ex ? "hết quyền" : "chưa thấy quyền", lim = t === "ok" && r ? lastEntry(m, r) : null, who = past ? "Nếu đã mua" : "Nếu mua";
    return same(t === "halt" ? "sell" : t, `${pinned ? "Đang ghim. " : ""}${who} ${day(at)}: ${come}, ${long}${lim ? `, hạn cuối ${day(lim)}` : ""}`, `${pinned ? "Đang ghim. " : ""}${who} ${day(at)}: ${come}, ${long}`, `${who} ${day(at)}, về ${back}: ${word}`, `Nếu ${day(at)}: ${word}`);
  }
  return same(t === "halt" ? "sell" : t, `${pinned ? "Đang ghim. " : ""}${past ? "Nếu đã mua" : "Nếu mua"} ${day(at)}: ${come}, ${long}`, `${past ? "Đã mua" : "Mua"} ${day(at)}, về ${back}, ${short}`, `${day(at)}→${back} · ${short}`);
}

/** Câu khi đang giữ. `read` = kết quả readLot. Cảnh báo bán đứng trước mọi mốc khác. */
export function sayLot(m: TimeEvents, lot: Lot | null, read: Read | null, issues: readonly Issue[] = []): Say {
  if (!lot || !read) return same("ask", "Đang giữ: nhập ngày mua để biết hàng về lúc nào", "Nhập ngày mua");
  const chip = read.chips[0], r = rightAhead(m, m.next), v = arrivalOf(m.cal, m.halts, lot.buy), stop = lot.stop ? price(lot.stop) : "";
  // T-312: hàng T+2 về trong ngày, tới chiều mới bán được.
  const noon = m.fix && v?.sellable === m.next && v.lag === 2 && !v.halted && !m.exit && !(m.next === m.today && m.pm);
  const when = noon ? `bán được từ chiều ${m.next === m.today ? "nay" : day(m.next)}` : v?.sellable && v.sellable <= m.next && !m.exit ? (m.next === m.today ? "bán được ngay" : `bán được từ phiên kế ${day(m.next)}`) : v?.sellable ? `chưa bán được, sớm nhất ${day(v.sellable)}` : "chưa có ngày bán được", cum = r && !r.conflict ? day(r.lastCum) : "";
  if (chip?.text === "Kiểm lại mức sai") return same("late", `Giá có thể đã đổi gốc, kiểm lại mức sai ${stop} đ`, "Giá đổi gốc? Kiểm lại mức sai", "Đổi gốc? Kiểm mức sai");
  if (m.fix && chip?.text === "Dưới mức sai") return same("sell", `Đóng cửa dưới mức sai ${stop} đ, chưa kiểm được ngày quyền`, `Dưới mức sai ${stop}, chưa kiểm quyền`, "Dưới mức sai, chưa kiểm quyền");
  if (chip?.text === "Dưới mức sai") return same("sell", `Đóng cửa dưới mức sai ${stop} đ, chưa kiểm được ngày quyền`, `Dưới mức sai ${stop}, chưa kiểm quyền`, `Dưới mức sai ${stop}`);
  if (chip?.text === "Cảnh báo bán") { const s = m.exit ? "" : `, ${when}`; return same("sell", `Đóng cửa dưới mức sai ${stop} đ${s}${cum ? `. Phiên cuối còn quyền ${cum}` : ""}`, `Đóng cửa dưới mức sai ${stop} đ${s}`, `Dưới mức sai ${stop}`); }
  if (m.missing.corp) return same("none", m.missing.corp);
  if (chip?.text === "Mốc cần quyết" && !m.exit && r) return same("late", `Phiên cuối còn quyền ${cum}: bán, hoặc giữ để nhận ${gets(r)}`, `Cần quyết trước hết ${cum}`, "Mốc cần quyết");
  if (chip && chip.text !== "Theo dõi") return same(chip.tone === "sell" ? "sell" : chip.tone === "late" ? "late" : "ask", chip.text);
  // Quyền mua còn hạn: chỉ nói khi lô có từ trước GDKHQ, và nói có điều kiện vì không biết người dùng đã đăng ký hay chưa.
  const due = issues.filter((i) => i.cat === "RIGHTS" && i.due && i.due >= m.today && lot.buy < i.ex && i.ex <= m.today).map((i) => i.due!).sort()[0];
  if (due) return same("late", `Hạn đăng ký quyền mua ${day(due)}, nếu bạn còn giữ quyền`, `Hạn quyền mua ${day(due)}`);
  return same("none", `Lô mua ${day(lot.buy)}: ${when}${cum ? `. Phiên cần quyết ${cum}` : ""}`, cum ? `Đang giữ · cần quyết ${cum}` : when, cum ? `Cần quyết ${cum}` : "Đang giữ");
}

/** Câu dài nhất còn vừa `max` điểm ảnh; không câu nào vừa thì lấy câu ngắn nhất. */
export const fitSay = (s: Say, max: number, width: (t: string) => number) => s.forms.find((t) => width(t) <= max) ?? s.forms[s.forms.length - 1];
