// T-274 (27/12/2026) — kiểm số BCTC quý khi dựng bảng. CHỈ GẮN CỜ, không sửa số, không đổi phiếu hay công thức nào. Hàm thuần.
//   DUP     LNST mẹ của một quý trùng từng đồng với mã khác (nguồn chép nhầm; đã gặp IJC = BCM Q3/2024, GEE = GEX Q1–Q3/2021).
//   SPLIT   LNST tổng − cổ đông thiểu số khác LNST mẹ quá 5% (tối thiểu 2 tỷ): một trong ba số sai (đã gặp SSI Q4/2024, Q2/2025).
//   ANNUAL  tổng 4 quý khác LNST mẹ trên BCTC năm quá 5% (tối thiểu 2 tỷ): chưa cập nhật theo kiểm toán hoặc sai một quý (ABB 2025).
export const DC = Object.freeze({ minVnd: 1e9, tolRel: 0.05, tolVnd: 2e9, recentQuarters: 12 });
const fin = (x) => typeof x === "number" && Number.isFinite(x);
const nOf = (f) => Number(f.slice(0, 4)) * 4 + Math.ceil(Number(f.slice(5, 7)) / 3) - 1;
const labelOf = (f) => `Q${Math.ceil(Number(f.slice(5, 7)) / 3)}/${f.slice(0, 4)}`;
const bn = (x) => (x / 1e9).toLocaleString("vi-VN", { maximumFractionDigits: 1 });
const keyOf = (q) => (fin(q.v?.npatParent) && Math.abs(q.v.npatParent) >= DC.minVnd ? `${q.fiscal}|${q.v.npatParent}` : null);

/** Gom (quý, LNST mẹ) của một mã vào bảng dò trùng. */
export function indexTicker(index, rec) {
  for (const q of rec?.quarters ?? []) { const k = keyOf(q); if (k) (index.get(k) ?? index.set(k, []).get(k)).push(rec.ticker); }
  return index;
}

/** Các điểm cần soát của một mã, mới -> cũ: [{ code, period, recent, text }]. */
export function checksFor(rec, index, { today = null, asOf = null } = {}) {
  const qs = (rec?.quarters ?? []).filter((q) => q.fiscal && (!today || !q.created || q.created <= today) && (!asOf || q.fiscal <= asOf)).sort((a, b) => b.fiscal.localeCompare(a.fiscal));
  if (!qs.length) return [];
  const last = nOf(qs[0].fiscal), recent = (f) => last - nOf(f) < DC.recentQuarters, off = (d, base) => Math.abs(d) > Math.max(DC.tolVnd, Math.abs(base) * DC.tolRel);
  const out = [];
  for (const q of qs) {
    const v = q.v ?? {}, same = (index?.get(keyOf(q)) ?? []).filter((t) => t !== rec.ticker), period = labelOf(q.fiscal);
    if (same.length) out.push({ code: "DUP", period, recent: recent(q.fiscal), text: `LNST ${period} trùng từng đồng với ${same.join(", ")}: nguồn có thể đã chép nhầm một trong các mã.` });
    if (fin(v.npat) && fin(v.minority) && fin(v.npatParent) && off(v.npat - v.minority - v.npatParent, v.npat)) out.push({ code: "SPLIT", period, recent: recent(q.fiscal),
      text: `${period}: LNST tổng ${bn(v.npat)} tỷ trừ cổ đông thiểu số ${bn(v.minority)} tỷ không bằng LNST cổ đông mẹ ${bn(v.npatParent)} tỷ.` });
  }
  const lastFull = Math.floor((last + 1) / 4) - 1; // năm trọn 4 quý gần nhất
  const by = new Map(qs.map((q) => [nOf(q.fiscal), q.v?.npatParent]));
  for (const a of [...(rec.annual ?? [])].sort((x, y) => y.year - x.year)) {
    const four = [0, 1, 2, 3].map((k) => by.get(a.year * 4 + k)), fy = a.v?.npatParent;
    if (!fin(fy) || !four.every(fin) || a.year < lastFull - 1) continue; // chỉ hai năm trọn gần nhất: năm cũ hơn ma trận quý đã ghi "lệch"
    const sum = four.reduce((s, x) => s + x, 0);
    if (off(sum - fy, fy)) out.push({ code: "ANNUAL", period: String(a.year), recent: a.year === lastFull, text: `Tổng 4 quý ${a.year} là ${bn(sum)} tỷ, BCTC năm ghi ${bn(fy)} tỷ: chưa cập nhật theo kiểm toán, hoặc một quý sai.` });
  }
  return out;
}
