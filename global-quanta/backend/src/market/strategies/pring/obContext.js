// Pring Insight PI-1: vùng Order Block gần giá và xác suất giữ vùng OBP. Dùng nguyên bộ nhận diện và công thức của OBP-r1
// (vendor/quantCore.mjs), không đổi gì. Nền xác suất lấy từ kết quả OBP-r1 đã lưu (KV prereg:obp-r1 → descriptive.baseSet).
// OBP-r1 KHÔNG ĐẠT (Brier skill, hiệu chuẩn), nên xác suất chỉ để mô tả. Mỗi vùng ghi rõ có trùng mức thất bại hay mức phá vỡ
// của mô hình Pring hay không, để thấy hai cách nhìn có cùng một mốc giá.

import { buildObRecords, obProbability } from "../../vendor/quantCore.mjs";

export const OB_CONTEXT = Object.freeze({ nearPct: 8, max: 4 });

/** Dựng BaseRates từ baseSet đã lưu (thiếu `dv` → cộng các ô cùng D×V). */
export function ratesFromBaseSet(baseSet) {
  if (!baseSet || !baseSet.cells) return null;
  const cells = {}, dv = {};
  for (const [k, v] of Object.entries(baseSet.cells)) {
    if (!(v?.n > 0)) continue;
    cells[k] = { n: v.n, hold: v.hold };
    const m = /^D(\d)V(\d)/.exec(k);
    if (!m) continue;
    const key = `D${m[1]}V${m[2]}`;
    const a = (dv[key] ??= { n: 0, hold: 0 });
    a.n += v.n; a.hold += v.hold;
  }
  const n = Number(baseSet.n) || 0, hold = Number(baseSet.hold) || 0;
  return { before: baseSet.before ?? null, n, hold, r0: n > 0 ? hold / n : null, cells, dv };
}

const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null);
const overlaps = (z, price) => Number.isFinite(price) && price >= z.bottom * 0.99 && price <= z.top * 1.01;

/**
 * @param bars nến ngày đã làm sạch (date YYYY-MM-DD tăng dần), kết thúc ở phiên đánh giá
 * @param obpDoc tài liệu KV prereg:obp-r1 (hoặc null)
 * @param pringLevels mức giá Pring để đối chiếu: [{ label, price }]
 */
export function obContext(symbol, bars, obpDoc, pringLevels = []) {
  const rates = ratesFromBaseSet(obpDoc?.descriptive?.baseSet);
  const verdict = obpDoc?.verdict ? { pass: Boolean(obpDoc.verdict.pass), skill: r4(obpDoc.verdict.skill), n: obpDoc.verdict.n ?? null } : null;
  if (!bars?.length) return { zones: [], verdict, ready: !!rates };
  let recs;
  try { recs = buildObRecords(symbol, bars); } catch { return { zones: [], verdict, ready: !!rates, error: "Không dựng được Order Block từ chuỗi giá." }; }
  const close = bars.at(-1).close;
  const zones = recs
    .filter((r) => r.outcome.resolvedIndex == null && r.outcome.kind === "CENSORED") // còn hiệu lực tại phiên cuối
    .filter((r) => Math.abs(((r.dir === "bullish" ? r.top : r.bottom) / close - 1) * 100) <= OB_CONTEXT.nearPct)
    .sort((a, b) => b.t - a.t)
    .slice(0, OB_CONTEXT.max)
    .map((r) => {
      const pr = rates ? obProbability(r, recs, rates) : null;
      return {
        dir: r.dir === "bullish" ? "bull" : "bear", date: r.date, top: r2(r.top), bottom: r2(r.bottom),
        touched: r.outcome.touchIndex != null,
        distancePct: r2(((r.dir === "bullish" ? r.top : r.bottom) / close - 1) * 100),
        p: pr?.p != null ? r4(pr.p) : null, prior: pr?.r != null ? r4(pr.r) : null, priorSource: pr?.source ?? null, history: pr ? { hold: pr.g, broke: pr.h } : null,
        matches: pringLevels.filter((l) => overlaps(r, l.price)).map((l) => l.label),
      };
    });
  return { zones, verdict, ready: !!rates };
}
