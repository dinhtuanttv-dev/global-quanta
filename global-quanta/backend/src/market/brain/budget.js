// Bộ não AI Thần đèn (B4) — ngân sách lượt Gemini của bậc C (R29): tối đa 1 lượt/câu (Điều phối bảo đảm), trần ngày theo tài khoản
// và trần toàn hệ thống; ngày tính theo giờ VN. Riêng với hạn mức 40/ngày của Hỏi đáp xúc tác cũ (sẽ gỡ ở B5).
export const BUDGET = Object.freeze({ perUser: 15, global: 150 });

export const vnDate = (ms) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);

export function budgetFromEnv(env = process.env) {
  const n = (v, d) => { const x = Number(v); return Number.isSafeInteger(x) && x >= 0 ? x : d; };
  return { perUser: n(env.BRAIN_C_USER_DAILY, BUDGET.perUser), global: n(env.BRAIN_C_DAILY, BUDGET.global) };
}

export function createBudget({ limits = budgetFromEnv(), now = Date.now } = {}) {
  let day = null, total = 0;
  const users = new Map();
  const roll = () => { const d = vnDate(now()); if (d !== day) { day = d; total = 0; users.clear(); } };
  return {
    /** Giữ một lượt; { ok:false, reason } khi hết trần (Điều phối lùi về bậc B). */
    take(userId) {
      roll();
      if (!userId) return { ok: false, reason: "login" };
      if (total >= limits.global) return { ok: false, reason: "budget-global" };
      const u = users.get(userId) ?? 0;
      if (u >= limits.perUser) return { ok: false, reason: "budget-user" };
      users.set(userId, u + 1); total++;
      return { ok: true, remainingUser: limits.perUser - u - 1 };
    },
    status() { roll(); return { day, used: total, limit: limits.global, perUser: limits.perUser, users: users.size }; },
  };
}
