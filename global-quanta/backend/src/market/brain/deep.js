// Bộ não AI Thần đèn (B4) — bậc C: Thủ thư (đoạn trích) → PHÂN TÍCH (Gemini, 1 lượt) → KIỂM CHỨNG → BIÊN TẬP.
// Hỏng ở bất kỳ bước nào (hết ngân sách, 429, quá giờ, không claim nào sống sót, lệch số ở câu cuối) → trả null để Điều phối lùi về bậc B (R29).
// Mỗi lượt thử đều được Giám sát ghi vào QA-r1.
import { verifyClaims, finalAudit } from "./verifier.js";
import { editAnswer } from "./editor.js";

export const DEEP = Object.freeze({ deadlineMs: 15_000 });

export function brainCFromEnv(env = process.env) {
  return String(env.BRAIN_TIER_C ?? "on").toLowerCase() !== "off";
}

export function createDeepTier({ analyst, budget, auditor, enabled = brainCFromEnv(), now = Date.now, log = console, rules = DEEP }) {
  const state = () => {
    if (!enabled) return { on: false, reason: "tắt bằng BRAIN_TIER_C" };
    if (!analyst?.available()) return { on: false, reason: "chưa có GEMINI_API_KEY" };
    if (auditor?.cDisabled()) return { on: false, reason: "QA-r1 trượt ngưỡng 3 ngày liên tiếp" };
    return { on: true, reason: null };
  };
  return {
    /** Bậc C có chạy được không (không tính đăng nhập / ngân sách). */
    available: () => state().on,
    /** → { text, sources, passages } hoặc null (lùi bậc). */
    async run({ question, passages, userId, suffix = "" }) {
      if (!state().on) return null;
      const t0 = now();
      const gate = budget.take(userId);
      if (!gate.ok) { auditor?.c({ ok: false, reason: gate.reason }); return null; }
      let draft;
      try {
        let timer;
        draft = await Promise.race([
          analyst.analyze({ question, passages }),
          new Promise((_, rej) => { timer = setTimeout(() => rej(Object.assign(new Error("quá giờ"), { reason: "timeout" })), rules.deadlineMs); }),
        ]).finally(() => clearTimeout(timer));
      } catch (e) {
        auditor?.c({ ok: false, reason: e.reason ?? "error", ms: now() - t0 });
        log.warn?.(`[brain] bậc C lùi về B: ${e.reason ?? e.message}`);
        return null;
      }
      if (!draft.answerable) { auditor?.c({ ok: false, reason: "not-answerable", ms: now() - t0 }); return null; }
      const v = verifyClaims({ question, claims: draft.claims, passages });
      const out = editAnswer({ kept: v.kept, suffix });
      if (!out) { auditor?.c({ ok: false, reason: "no-claims", dropped: v.dropped.length, mismatch: v.numberMismatch, ms: now() - t0 }); return null; }
      // Chốt an toàn: câu đã biên tập vẫn có số không truy được → không trả (đếm vào tỷ lệ lệch số QA-r1).
      if (finalAudit(out.text, out.passages, question).length) {
        auditor?.c({ ok: false, reason: "final-mismatch", finalMismatch: true, dropped: v.dropped.length, mismatch: v.numberMismatch, ms: now() - t0 });
        return null;
      }
      auditor?.c({ ok: true, sources: out.sources.length, dropped: v.dropped.length, mismatch: v.numberMismatch, ms: now() - t0 });
      return { ...out, model: draft.modelUsed ?? null };
    },
    status() { const s = state(); return { enabled: s.on, reasonVi: s.reason, models: analyst?.models ?? [], budget: budget.status() }; },
  };
}
