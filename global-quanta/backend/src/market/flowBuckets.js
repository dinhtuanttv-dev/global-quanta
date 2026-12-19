// Khung phiên THEO SÀN và THEO NGÀY cho Áp lực dòng tiền và Chu kỳ trong phiên (ĐĐ PR 1, FEATURE_FLOW_PRESSURE, T-065).
// Hàm thuần, dựng từ đồng hồ phiên chung (flowDefs.scheduleFor), thay cho 17 khung chép giờ HOSE (intradayModel.BUCKETS).
//
// Lưới chung 18 ô, cùng chỉ số cho mọi sàn để hồ sơ của mã chuyển sàn vẫn thẳng hàng theo giờ:
//   ô 0      9:00–9:15   HOSE: ATO (gồm nến 9:15, bắt đầu từ 0 như khung cũ) · HNX / UPCoM: khớp liên tục "09:00"
//   ô 1–9    9:15–11:30  khớp liên tục, 15 phút (HOSE bắt đầu 9:16 vì nến 9:15 là ATO; ô 9 gồm cả nến 11:30 như khung cũ)
//   ô 10–15  13:00–14:30 khớp liên tục, 15 phút
//   ô 16     HOSE: ATC từ 14:30 tới hết ngày (như khung cũ) · HNX: ATC 14:30–14:45 (gồm nến 14:45) · UPCoM: liên tục "14:30"
//   ô 17     HNX: PLO từ 14:46 · UPCoM: liên tục "14:45" tới hết nến 15:00 · HOSE: không có (null)
// Mã HOSE: ô 0–16 trùng đúng 17 khung cũ từng phút (kiểm thử), nên mọi số của mã HOSE giống main.
// Siêu Quét (IFE, chu kỳ KL) vẫn dùng 17 khung cũ; chỉ bảng Dòng tiền dùng lưới này.

import { scheduleFor, normalizeExchange } from "./flowDefs.js";

export const SLOT_COUNT = 18;
const hm = (h, m) => h * 60 + m;
const pad = (n) => String(n).padStart(2, "0");
const label = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

/**
 * Lưới 18 ô của sàn tại ngày `date`: [{ id, label, start, end, phase, auction } | null].
 * phase: "ATO" | "LO" | "ATC" | "PLO"; auction = khớp định kỳ (không mang chiều mua/bán chủ động).
 */
export function bucketLayout(exchange, date = null) {
  const ex = normalizeExchange(exchange);
  const sched = scheduleFor(ex, date);
  const find = (p) => sched.find((w) => w.phase === p) ?? null;
  const ato = find("ATO"), atc = find("ATC"), plo = find("PLO");
  const lo = sched.filter((w) => w.phase === "LO");
  if (lo.length < 2) throw new Error(`Lịch phiên ${ex} ${date ?? ""} không có hai đoạn khớp liên tục.`);
  const slot = (i, lab, start, end, phase) => Object.freeze({ id: `K${i}`, label: lab, start, end, phase, auction: phase !== "LO" });
  const out = [];
  out.push(ato ? slot(0, "ATO", 0, ato.end, "ATO") : slot(0, label(lo[0].start), lo[0].start, hm(9, 15), "LO"));
  const amStart = ato ? ato.end : hm(9, 15);
  for (let k = 0; k < 9; k++) {
    const nominal = hm(9, 15) + 15 * k;
    const start = k === 0 ? amStart : nominal;
    const end = k === 8 ? lo[0].end + 1 : nominal + 15; // ô 9 gồm cả nến 11:30 (khung cũ: 11:15–11:31)
    out.push(slot(k + 1, label(nominal), start, end, "LO"));
  }
  for (let k = 0; k < 6; k++) {
    const start = lo[1].start + 15 * k;
    out.push(slot(k + 10, label(start), start, start + 15, "LO"));
  }
  const pmEnd = lo.at(-1).end;
  out.push(atc ? slot(16, "ATC", atc.start, atc.end, "ATC") : slot(16, label(hm(14, 30)), hm(14, 30), Math.min(hm(14, 45), pmEnd), "LO"));
  if (plo) out.push(slot(17, "PLO", plo.start, plo.end, "PLO"));
  else if (!atc && pmEnd > hm(14, 45)) out.push(slot(17, label(hm(14, 45)), hm(14, 45), pmEnd, "LO"));
  else out.push(null);
  return Object.freeze(out);
}

/** Ô chứa phút `minute` (giờ VN), -1 nếu ngoài phiên / nghỉ trưa. */
export function slotOfMinute(layout, minute) {
  if (minute === null || minute === undefined) return -1;
  for (let i = 0; i < layout.length; i++) {
    const s = layout[i];
    if (s && minute >= s.start && minute < s.end) return i;
  }
  return -1;
}

const minuteOf = (iso) => {
  const m = String(iso).match(/T(\d{2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** Gom nến phút của MỘT phiên vào lưới: [{ open, high, low, close, volume, vwapNum } | null] (null = ô không có nến hoặc không tồn tại). */
export function sessionSlots(bars, layout) {
  const out = layout.map(() => null);
  for (const b of [...(bars ?? [])].sort((a, c) => String(a.date).localeCompare(String(c.date)))) {
    const i = slotOfMinute(layout, minuteOf(b.date));
    if (i < 0) continue;
    const v = Number(b.volume) || 0;
    const cur = out[i];
    if (!cur) out[i] = { open: b.open, high: b.high, low: b.low, close: b.close, volume: v };
    else {
      cur.high = Math.max(cur.high, b.high);
      cur.low = Math.min(cur.low, b.low);
      cur.close = b.close;
      cur.volume += v;
    }
  }
  return out;
}

/**
 * Bước giá theo quy chế (đồng): HOSE < 10.000 -> 10, 10.000–49.950 -> 50, ≥ 50.000 -> 100; HNX và UPCoM 100.
 * Dùng để đo biến động giá bằng SỐ BƯỚC GIÁ, cho mã giá thấp và giá cao so được với nhau.
 */
export function tickSize(exchange, price) {
  if (!(price > 0)) return null;
  if (normalizeExchange(exchange) !== "HOSE") return 100;
  if (price < 10_000) return 10;
  if (price < 50_000) return 50;
  return 100;
}
