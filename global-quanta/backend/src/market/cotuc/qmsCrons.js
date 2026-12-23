// Lịch chạy nền thay cron Vercel + workflow GitHub của repo Project A (đợt 2c gỡ Project A, T-216).
// Mỗi phút xem job nào đến giờ (UTC, cú pháp cron 5 trường), xếp hàng và chạy TUẦN TỰ — mỗi job trong worker_thread riêng
// (heap có trần) — để không bao giờ có hai job nặng song song làm Gateway OOM (11 lần 23/10/2026). Không bù các lượt lỡ (như Vercel).
// Công tắc FEATURE_QMS_CRONS mặc định TẮT. Job db:true cần QMS_DATABASE_RW_URL (vai trò ghi hẹp), thiếu thì bỏ qua và ghi log.
// QUAN TRỌNG khi bật: phải tắt cron Vercel / workflow GitHub tương ứng của repo A (tạm dừng dự án Vercel), tránh chạy đôi.
import { fileURLToPath } from "node:url";
import { CRON_JOBS } from "../../routes/qmsRoutesList.js";
import { qmsJobsConfig, runInWorker } from "./qmsJobs.js";

const CRON_BUNDLE = fileURLToPath(new URL("../vendor/qmsCronsDb.mjs", import.meta.url));
const CRON_WORKER = new URL("./qmsCronWorker.mjs", import.meta.url);

function fieldMatches(spec, value, min, max) {
  for (const part of String(spec).split(",")) {
    const [range, stepStr] = part.split("/");
    const step = stepStr == null ? 1 : Number(stepStr);
    if (!Number.isInteger(step) || step < 1) return false;
    let lo, hi;
    if (range === "*") { lo = min; hi = max; }
    else if (range.includes("-")) { [lo, hi] = range.split("-").map(Number); }
    else { lo = Number(range); hi = stepStr == null ? lo : max; }
    if (!Number.isInteger(lo) || !Number.isInteger(hi)) return false;
    if (value >= lo && value <= hi && (value - lo) % step === 0) return true;
  }
  return false;
}

// Cú pháp cron 5 trường (phút giờ ngày tháng thứ), giờ UTC: dấu sao, a, a-b, a,b, bước (dấu sao hoặc a-b rồi /n). Thứ 0 và 7 đều là Chủ nhật.
export function cronMatches(expr, date) {
  const f = String(expr).trim().split(/\s+/);
  if (f.length !== 5) return false;
  const dow = date.getUTCDay();
  const dowOk = fieldMatches(f[4], dow, 0, 7) || (dow === 0 && fieldMatches(f[4], 7, 0, 7));
  return fieldMatches(f[0], date.getUTCMinutes(), 0, 59) && fieldMatches(f[1], date.getUTCHours(), 0, 23)
    && fieldMatches(f[2], date.getUTCDate(), 1, 31) && fieldMatches(f[3], date.getUTCMonth() + 1, 1, 12) && dowOk;
}

export function qmsCronsEnv(env = process.env, port = env.PORT || 4000) {
  const x = { MARKET_GATEWAY_URL: `http://127.0.0.1:${port}`, COTUC_STORE_URL: `http://127.0.0.1:${port}` };
  if (env.QMS_DATABASE_RW_URL) x.DATABASE_URL = env.QMS_DATABASE_RW_URL;
  if (!env.KV_REST_API_URL && !env.KV_REST_API_TOKEN && env.LEDGER_BACKUP_REDIS_URL && env.LEDGER_BACKUP_REDIS_TOKEN) {
    x.KV_REST_API_URL = env.LEDGER_BACKUP_REDIS_URL; x.KV_REST_API_TOKEN = env.LEDGER_BACKUP_REDIS_TOKEN;
  }
  return x;
}

export function createQmsCrons({ gate = () => null, env = process.env, jobs = CRON_JOBS, run = runInWorker, now = Date.now, log = console, maxQueue = 40, bundle = CRON_BUNDLE } = {}) {
  const queue = [];
  let running = null;
  let lastMinute = -1;
  const last = {};
  const stats = { ticks: 0, started: 0, failed: 0, skipped: 0 };

  async function drain() {
    if (running) return;
    while (queue.length) {
      const job = queue.shift();
      running = job.id;
      const t0 = now();
      stats.started += 1;
      try {
        const config = { ...qmsJobsConfig(env), timeoutMs: Number(env.QMS_CRON_TIMEOUT_MS) > 0 ? Number(env.QMS_CRON_TIMEOUT_MS) : 290_000, heapMb: Number(env.QMS_CRON_HEAP_MB) > 0 ? Number(env.QMS_CRON_HEAP_MB) : 384 };
        const r = await run({ fn: job.path, params: {}, config, modulePath: bundle, workerUrl: CRON_WORKER, extraEnv: qmsCronsEnv(env) });
        last[job.id] = { at: new Date(t0).toISOString(), ms: now() - t0, status: r.status };
        if (r.status >= 400) { stats.failed += 1; log.warn?.(`[qms-crons] ${job.id} -> HTTP ${r.status} ${String(r.body?.error ?? "").slice(0, 120)}`); }
        else log.log?.(`[qms-crons] ${job.id} -> ${r.status} (${((now() - t0) / 1000).toFixed(1)}s)`);
      } catch (e) {
        stats.failed += 1;
        last[job.id] = { at: new Date(t0).toISOString(), ms: now() - t0, error: String(e?.message ?? e).slice(0, 160) };
        log.warn?.(`[qms-crons] ${job.id} lỗi: ${last[job.id].error}`);
      } finally { running = null; }
    }
  }

  return {
    /** Gọi mỗi ~30–60 giây. Mỗi phút lịch chỉ xét một lần. Trả danh sách job vừa xếp hàng (để test). */
    tick() {
      if (gate()) return [];
      const t = now();
      const minute = Math.floor(t / 60_000);
      if (minute === lastMinute) return [];
      lastMinute = minute;
      stats.ticks += 1;
      const date = new Date(minute * 60_000);
      const queued = [];
      for (const job of jobs) {
        if (!cronMatches(job.cron, date)) continue;
        if (job.db && !env.QMS_DATABASE_RW_URL) { stats.skipped += 1; log.warn?.(`[qms-crons] bỏ ${job.id}: thiếu QMS_DATABASE_RW_URL`); continue; }
        if (running === job.id || queue.some((q) => q.id === job.id)) { stats.skipped += 1; continue; }   // lượt trước chưa xong
        if (queue.length >= maxQueue) { stats.skipped += 1; continue; }
        queue.push(job); queued.push(job.id);
      }
      if (queued.length) void drain();
      return queued;
    },
    status: () => ({ running, queued: queue.map((q) => q.id), stats: { ...stats }, last: { ...last }, jobs: jobs.length }),
    drain,
  };
}
