// Theo dõi dung lượng ổ dữ liệu (Railway volume) — sự cố 23/12/2026: ổ /data đầy 499/500 MB, mọi lượt ghi báo ENOSPC mà không ai biết
// cho tới khi lỗi xảy ra. Đo bằng statfs mỗi phút, đưa vào /health.disk và ghi log khi đổi mức (ok -> warn -> crit), không lặp lại mỗi phút.
import { statfs } from "node:fs/promises";

export const DISK_WARN_PCT = 85;
export const DISK_CRIT_PCT = 95;

export function diskLevel(usedPct) {
  return usedPct >= DISK_CRIT_PCT ? "crit" : usedPct >= DISK_WARN_PCT ? "warn" : "ok";
}

export function createDiskWatch({ dir, statfsImpl = statfs, log = console.warn, now = Date.now, repeatMs = 6 * 3_600_000 } = {}) {
  let last = null;
  let lastLoggedLevel = "ok";
  let lastLoggedAt = 0;

  async function refresh() {
    if (!dir) return null;
    try {
      const s = await statfsImpl(dir);
      const bsize = Number(s.bsize), total = Number(s.blocks) * bsize;
      // bavail = chỗ trống dùng được cho tiến trình thường (khác bfree gồm phần dành riêng cho root).
      const free = Number(s.bavail) * bsize;
      const used = total - free;
      const usedPct = total > 0 ? Math.round((used / total) * 1000) / 10 : 0;
      last = { dir, totalMb: Math.round(total / 1048576), usedMb: Math.round(used / 1048576), freeMb: Math.round(free / 1048576), usedPct, level: diskLevel(usedPct) };
      const t = now();
      if (last.level !== lastLoggedLevel || (last.level !== "ok" && t - lastLoggedAt >= repeatMs)) {
        if (last.level !== "ok") log(`[disk] ${last.level === "crit" ? "NGUY CẤP" : "cảnh báo"}: ổ ${dir} dùng ${usedPct}% (còn ${last.freeMb} MB / ${last.totalMb} MB). Ghi tệp có thể thất bại (ENOSPC).`);
        else log(`[disk] ổ ${dir} trở lại bình thường: dùng ${usedPct}% (còn ${last.freeMb} MB).`);
        lastLoggedLevel = last.level; lastLoggedAt = t;
      }
    } catch (error) {
      last = { dir, error: String(error?.code ?? error?.message ?? error).slice(0, 80) };
    }
    return last;
  }

  return {
    refresh,
    /** Kết quả đo gần nhất (đồng bộ, cho /health); null nếu chưa đo hoặc không có ổ bền vững. */
    snapshot: () => last,
    start({ intervalMs = 60_000 } = {}) {
      if (!dir) return () => {};
      refresh();
      const timer = setInterval(refresh, intervalMs);
      timer.unref?.();
      return () => clearInterval(timer);
    },
  };
}
