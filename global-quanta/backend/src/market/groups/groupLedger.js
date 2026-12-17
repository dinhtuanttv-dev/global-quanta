// Sổ ghi tiến NG-r1 (chỉ thêm): mỗi phiên ghi tập nhóm được chọn của 6 giả thuyết; đủ h phiên thì chấm vượt trội.
// Không ghi bù dữ liệu cũ. Không có con số nào ở đây được dùng để chỉnh tham số.
import { HYPOTHESES, PREREG, GROUPS_ENGINE, NG_PREREG_HASH } from "./groupDefs.js";
import { deflatedSharpe } from "../alpha/validate.js";

const H_OF = new Map(HYPOTHESES.map((h) => [h.id, h.h]));
export const LEDGER_MAX = 6 * 500;
const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null);

export const emptyLedger = () => ({ prereg: PREREG.id, engine: GROUPS_ENGINE, hash: NG_PREREG_HASH, startedAt: null, records: [] });

/** Thêm tín hiệu của ngày `date` (bỏ qua nếu ngày đó đã ghi). Trả số bản ghi mới. */
export function appendSignals(ledger, date, picks) {
  if (ledger.records.some((r) => r.date === date)) return 0;
  let n = 0;
  for (const h of HYPOTHESES) {
    const p = picks[h.id];
    if (!p?.length) continue;
    ledger.records.push({ date, hyp: h.id, h: h.h, picks: [...p] }); n++;
  }
  if (n && !ledger.startedAt) ledger.startedAt = date;
  if (ledger.records.length > LEDGER_MAX) ledger.records.splice(0, ledger.records.length - LEDGER_MAX);
  return n;
}

/**
 * Chấm các bản ghi đã đủ h phiên. `score(date, h, picks)` -> { excess, ... } | null (null = chưa đủ / ngày không còn trong panel).
 * `expired(date)` -> true khi ngày đã ra khỏi panel (đánh dấu lost, không chấm nữa).
 */
export function scoreLedger(ledger, { score, expired }) {
  let scored = 0, lost = 0;
  for (const r of ledger.records) {
    if (r.result || r.lost) continue;
    const got = score(r.date, r.h, r.picks);
    if (got) { r.result = got; scored++; }
    else if (expired(r.date)) { r.lost = true; lost++; }
  }
  return { scored, lost };
}

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1)); };

/** Mẫu con không chồng lấn: cứ h phiên (theo thứ tự ngày giao dịch `dates`) lấy một bản ghi, bắt đầu từ bản ghi đầu. */
export function nonOverlapping(records, h, dateIndex) {
  const out = []; let nextAt = -Infinity;
  for (const r of [...records].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const i = dateIndex(r.date);
    if (i == null || i < nextAt) continue;
    out.push(r); nextAt = i + h;
  }
  return out;
}

/** Tóm tắt từng giả thuyết. Trạng thái: ĐANG THEO DÕI cho tới ngày sớm nhất + đủ số cửa sổ; khi đủ: ĐỦ MẪU — CHỜ CHẤM (chấm một lần, có duyệt). */
export function summarizeLedger(ledger, { today, dateIndex }) {
  const rows = HYPOTHESES.map((hyp) => {
    const done = ledger.records.filter((r) => r.hyp === hyp.id && r.result && Number.isFinite(r.result.excess));
    const pending = ledger.records.filter((r) => r.hyp === hyp.id && !r.result && !r.lost).length;
    const sample = nonOverlapping(done, hyp.h, dateIndex).map((r) => r.result.excess);
    const n = sample.length, m = n ? mean(sample) : null, s = n > 1 ? sd(sample) : null;
    const tStat = n > 1 && s > 0 ? (m / s) * Math.sqrt(n) : null;
    const hit = n ? sample.filter((x) => x > 0).length / n : null;
    const ready = today >= PREREG.earliest[hyp.h] && n >= PREREG.minWindows[hyp.h];
    return { id: hyp.id, name: hyp.name, rule: hyp.rule, h: hyp.h, records: done.length, pending, windows: n, mean: r4(m), tStat: r4(tStat), hitRate: r4(hit),
      earliest: PREREG.earliest[hyp.h], minWindows: PREREG.minWindows[hyp.h], status: ready ? "ĐỦ MẪU — CHỜ CHẤM" : "ĐANG THEO DÕI", sample };
  });
  // DSR chỉ tính khi mọi giả thuyết có ≥ 3 cửa sổ (phương sai SR giữa 6 thử nghiệm).
  const srs = rows.filter((r) => r.windows >= 3).map((r) => { const s = sd(r.sample); return s > 0 ? mean(r.sample) / s : 0; });
  const srVariance = srs.length >= 2 ? sd(srs) ** 2 : null;
  for (const r of rows) {
    r.dsr = srVariance != null && r.windows >= 3 ? deflatedSharpe(r.sample, { nTrials: PREREG.nTrials, srVariance }) : null;
    delete r.sample;
  }
  return { prereg: PREREG.id, hash: ledger.hash, startedAt: ledger.startedAt, totalRecords: ledger.records.length, hypotheses: rows };
}
