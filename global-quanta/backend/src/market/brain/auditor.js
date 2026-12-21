// Bộ não AI Thần đèn (B4) — tác nhân GIÁM SÁT: sổ chất lượng hỏi đáp QA-r1 (docs/than-den/04 mục 7). Đo chất lượng trả lời, KHÔNG phải tín hiệu thị trường.
// Không ghi câu hỏi, không danh tính — chỉ đếm. Bậc C trượt ngưỡng 3 ngày liên tiếp (ngày có ≥ minAttempts lượt) → tự tắt bậc C, báo ở /api/genie/health.
import { vnDate } from "./budget.js";

export const QA_STATE_FILE = "_state/qa-r1.json";
export const QA_RULES = Object.freeze({ keepDays: 21, minSourceRate: 0.95, maxMismatchRate: 0, fallbackWarn: 0.2, medianMsMax: 12_000, failDays: 3, minAttempts: 5, maxLatencies: 300 });

const emptyDay = () => ({ asks: 0, tiers: {}, cAttempts: 0, cOk: 0, cWithSource: 0, droppedClaims: 0, numberMismatch: 0, finalMismatch: 0, fallbacks: {}, ms: [] });
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

/** Chỉ số một ngày + đạt/trượt ngưỡng duy trì bậc C. */
export function dayMetrics(d, rules = QA_RULES) {
  const fb = Object.values(d.fallbacks).reduce((s, x) => s + x, 0);
  const sourceRate = d.cOk ? d.cWithSource / d.cOk : null;
  const mismatchRate = d.cOk + d.finalMismatch ? d.finalMismatch / (d.cOk + d.finalMismatch) : null;
  const fallbackRate = d.cAttempts ? fb / d.cAttempts : null;
  const judged = d.cAttempts >= rules.minAttempts;
  const pass = !judged || ((sourceRate == null || sourceRate >= rules.minSourceRate) && (mismatchRate == null || mismatchRate <= rules.maxMismatchRate));
  return { asks: d.asks, tiers: d.tiers, cAttempts: d.cAttempts, cOk: d.cOk, sourceRate, mismatchRate, fallbackRate, fallbackWarn: fallbackRate != null && fallbackRate > rules.fallbackWarn,
    fallbacks: d.fallbacks, droppedClaims: d.droppedClaims, numberMismatch: d.numberMismatch, medianMs: median(d.ms), judged, pass,
    // T-103: bậc D (chỉ chủ dự án) — chỉ đếm, không vào ngưỡng tự tắt bậc C. Ngày cũ không có trường d → bỏ qua.
    ...(d.d ? { d: { attempts: d.d.attempts, ok: d.d.ok, sourceRate: d.d.ok ? d.d.withSource / d.d.ok : null, noData: d.d.noData, dropped: d.d.dropped, mismatch: d.d.mismatch,
      models: d.d.models, providers: d.d.providers, fallbacks: d.d.fallbacks, medianMs: median(d.d.ms) } } : {}) };
}

export function createAuditor({ getVault = null, now = Date.now, rules = QA_RULES } = {}) {
  let days = {}, loaded = false, dirty = false;
  const today = () => vnDate(now());
  const day = () => (days[today()] ??= emptyDay());
  async function load() {
    if (loaded) return;
    loaded = true;
    const st = getVault ? await getVault().readJson(QA_STATE_FILE, null).catch(() => null) : null;
    if (st?.days) days = { ...st.days, ...days };
  }
  /** Bậc C tắt khi `failDays` ngày ĐÃ KẾT THÚC gần nhất (có chấm) đều trượt liên tiếp. */
  function cDisabled() {
    const closed = Object.keys(days).filter((k) => k < today()).sort().reverse().map((k) => dayMetrics(days[k], rules)).filter((m) => m.judged);
    return closed.length >= rules.failDays && closed.slice(0, rules.failDays).every((m) => !m.pass);
  }
  return {
    load,
    cDisabled,
    /** Một lượt hỏi (mọi bậc). */
    ask(tier) { const d = day(); d.asks++; d.tiers[tier] = (d.tiers[tier] ?? 0) + 1; dirty = true; },
    /** Một lượt thử bậc C: ok / lý do lùi bậc / số claim bị bỏ / lệch số / thời gian. */
    c({ ok, reason = null, sources = 0, dropped = 0, mismatch = 0, finalMismatch = false, ms = null }) {
      const d = day();
      d.cAttempts++;
      if (ok) { d.cOk++; if (sources > 0) d.cWithSource++; }
      if (finalMismatch) d.finalMismatch++;
      if (reason) d.fallbacks[reason] = (d.fallbacks[reason] ?? 0) + 1;
      d.droppedClaims += dropped; d.numberMismatch += mismatch;
      if (Number.isFinite(ms)) { d.ms.push(Math.round(ms)); if (d.ms.length > rules.maxLatencies) d.ms.shift(); }
      dirty = true;
    },
    /** T-103: một lượt bậc D (kèm nhà cung cấp / model đã trả lời). Không ghi câu hỏi, không danh tính. */
    d({ ok, reason = null, provider = null, model = null, sources = 0, dropped = 0, mismatch = 0, noData = false, ms = null }) {
      const day0 = day();
      const d = (day0.d ??= { attempts: 0, ok: 0, withSource: 0, noData: 0, dropped: 0, mismatch: 0, models: {}, providers: {}, fallbacks: {}, ms: [] });
      d.attempts++;
      if (ok) { d.ok++; if (sources > 0) d.withSource++; if (noData) d.noData++; if (model) d.models[model] = (d.models[model] ?? 0) + 1; if (provider) d.providers[provider] = (d.providers[provider] ?? 0) + 1; }
      if (reason) d.fallbacks[reason] = (d.fallbacks[reason] ?? 0) + 1;
      d.dropped += dropped; d.mismatch += mismatch;
      if (ok && Number.isFinite(ms)) { d.ms.push(Math.round(ms)); if (d.ms.length > rules.maxLatencies) d.ms.shift(); }
      dirty = true;
    },
    summary() {
      const keys = Object.keys(days).sort().reverse().slice(0, 7);
      return { version: "QA-r1", today: today(), cDisabled: cDisabled(), thresholds: { minSourceRate: rules.minSourceRate, maxMismatchRate: rules.maxMismatchRate, fallbackWarn: rules.fallbackWarn, medianMsMax: rules.medianMsMax, failDays: rules.failDays },
        days: Object.fromEntries(keys.map((k) => [k, dayMetrics(days[k], rules)])) };
    },
    async flush() {
      if (!dirty || !getVault) return false;
      const keep = Object.keys(days).sort().slice(-rules.keepDays);
      days = Object.fromEntries(keep.map((k) => [k, days[k]]));
      await getVault().writeJson(QA_STATE_FILE, { version: "QA-r1", days });
      dirty = false;
      return true;
    },
  };
}
