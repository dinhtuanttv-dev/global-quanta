// T-066 PR0 (19/12/2026): đo từng bước của một route bằng tiêu đề Server-Timing (chỉ thêm tiêu đề, KHÔNG đổi nội dung phản hồi).
// Dùng cho /api/market/pring/insight/:symbol để tách "nạp chuỗi giá" / "tính (worker)" / "đồng thuận" — số đo nền ở docs/pring/insight-ban-do/p0-do-nen.mjs.
/** Bộ đo: `await t.time("tên", () => ...)` ghi thời gian (ms, làm tròn) kể cả khi hàm ném lỗi; `t.header()` -> chuỗi Server-Timing hoặc null. */
export function createTimer(now = () => performance.now()) {
  const marks = new Map();
  const start = now();
  return {
    async time(name, fn) {
      const t = now();
      try { return await fn(); } finally { marks.set(name, (marks.get(name) ?? 0) + (now() - t)); }
    },
    header() {
      if (!marks.size) return null;
      const parts = [...marks].map(([k, v]) => `${k.replace(/[^A-Za-z0-9_-]/g, "_")};dur=${Math.round(v)}`);
      parts.push(`total;dur=${Math.round(now() - start)}`);
      return parts.join(", ");
    },
  };
}
