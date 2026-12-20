// Bộ não Obsidian (T-075, FEATURE_BRAIN_ALERTS) — sức khoẻ bộ não: một hàm THUẦN đọc trạng thái Ghi chép + Đồng bộ đã có và trả mức
// ok / warn / fail kèm lý do tiếng Việt. Vì sao: repo bộ não trống 8 ngày (11–19/12/2026) mà không ai biết, vì lỗi đồng bộ chỉ nằm
// trong /api/brain/status. Route /api/brain/health trả 503 khi "fail" để workflow uptime mở issue (GitHub gửi email cho chủ repo).
import { BRAIN_STATE_FILE } from "./vault.js";
import { SYNC_STATE_FILE } from "./syncer.js";

export const HEALTH_RULES = Object.freeze({ maxFails: 3, maxPushAgeMs: 24 * 3_600_000, stateWarnRatio: 0.75, bootGraceMs: 20 * 60_000 });
export const STATE_FILES = Object.freeze([BRAIN_STATE_FILE, SYNC_STATE_FILE]);

const ms = (iso) => { const t = Date.parse(iso ?? ""); return Number.isFinite(t) ? t : null; };
const hours = (x) => Math.round(x / 3_600_000);

/**
 * scribe: kết quả scribe.status() ({ vault, lastRun }); sync: syncer.status() hoặc null; stateSizes: { rel: bytes|null }; stateLimit: byte.
 * bootAt: thời điểm tiến trình khởi động (ms) — trong bootGraceMs đầu chưa coi "chưa chạy lượt nào" là lỗi.
 */
export function brainHealth({ scribe, sync, stateSizes = {}, stateLimit = 256 * 1024, now = Date.now(), bootAt = 0, rules = HEALTH_RULES }) {
  const reasons = [];
  const add = (level, code, vi) => reasons.push({ level, code, vi });
  const v = scribe?.vault ?? null, run = scribe?.lastRun ?? null;
  const booting = now - bootAt < rules.bootGraceMs;

  if (v && v.persistent === false) add("fail", "no-volume", "Kho không có volume: ghi chú nằm trong RAM và mất khi Gateway khởi động lại (thiếu RAILWAY_VOLUME_MOUNT_PATH / BRAIN_DIR).");
  if (run && run.ok === false) add("fail", "scribe-failed", `Lượt Ghi chép gần nhất lỗi: ${String(run.reasonVi ?? "không rõ").slice(0, 160)}`);
  else if (!run && !booting) add("warn", "scribe-idle", "Tác nhân Ghi chép chưa chạy lượt nào từ khi khởi động.");

  if (!sync) add("fail", "sync-missing", "Không đọc được trạng thái Đồng bộ.");
  else if (!sync.enabled) add("fail", "sync-disabled", "Đồng bộ đang tắt: chưa đặt BRAIN_GIT_TOKEN trên Railway, hoặc BRAIN_SYNC=off. Repo bộ não không nhận ghi chú mới.");
  else {
    if ((sync.fails ?? 0) >= rules.maxFails) add("fail", "sync-failing", `Đồng bộ lỗi ${sync.fails} lần liên tiếp: ${String(sync.lastError ?? "không rõ").slice(0, 160)}`);
    const pushed = ms(sync.lastPushAt), wrote = ms(v?.lastWriteAt);
    if (pushed == null) {
      if (!booting && (v?.notes ?? 0) > 0) add("fail", "never-pushed", `Chưa đẩy lần nào lên ${sync.repo} dù kho có ${v.notes} ghi chú.`);
    } else if (wrote != null && wrote > pushed && now - pushed > rules.maxPushAgeMs) {
      add("fail", "push-stale", `Có ghi chú mới nhưng lần đẩy gần nhất đã ${hours(now - pushed)} giờ trước.`);
    }
  }

  for (const [rel, bytes] of Object.entries(stateSizes)) {
    if (typeof bytes === "number" && bytes >= stateLimit * rules.stateWarnRatio) {
      add(bytes >= stateLimit ? "fail" : "warn", "state-large", `${rel} đã ${Math.round(bytes / 1024)} KB / trần ${Math.round(stateLimit / 1024)} KB${stateLimit < 1024 * 1024 ? " (bật FEATURE_BRAIN_STATE_V2 để nâng trần)" : ""}.`);
    }
  }

  const level = reasons.some((r) => r.level === "fail") ? "fail" : reasons.length ? "warn" : "ok";
  return { version: "brain-health-1", level, reasons, checkedAt: new Date(now).toISOString() };
}

/** Theo dõi chuyển mức (gọi sau mỗi lượt Ghi chép): chỉ ghi log khi mức đổi, để log không lặp mỗi 30 phút. */
export function createHealthWatch({ log = console, now = Date.now, bootAt = Date.now() } = {}) {
  let lastLevel = null;
  return {
    async check({ scribe, syncer, vault }) {
      try {
        const [st, sync] = await Promise.all([scribe.status(), syncer ? syncer.status().catch(() => null) : null]);
        const h = brainHealth({ scribe: st, sync, stateSizes: vault?.stateSizes ? await vault.stateSizes(STATE_FILES) : {}, stateLimit: vault?.stateLimit?.() ?? 256 * 1024, now: now(), bootAt });
        if (h.level !== lastLevel) {
          const msg = `[brain] sức khoẻ ${lastLevel ?? "—"} → ${h.level}${h.reasons.length ? `: ${h.reasons.map((r) => r.vi).join(" | ")}` : ""}`;
          (h.level === "ok" ? log.info ?? log.log : log.warn)?.call(log, msg);
          lastLevel = h.level;
        }
        return h;
      } catch (e) { log.warn?.(`[brain] không đọc được sức khoẻ: ${e.message}`); return null; }
    },
  };
}
