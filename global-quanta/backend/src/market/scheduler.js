// Bộ lập lịch đơn giản theo giờ Việt Nam, chạy trong cùng tiến trình Ingestor.
// Mỗi job chạy tối đa 1 lần/ngày; nếu tiến trình khởi động lại sau giờ hẹn thì
// chạy bù trong ngày. Các job chạy tuần tự trong mỗi hàng đợi.
// Tự phục hồi (2026-10-20): job LỖI (VD kho dữ liệu tạm khoá / mạng) được thử lại sau RETRY_MS, tối đa RETRY_MAX lần
// mỗi ngày — trước đây job lỗi phải đợi tới hôm sau hoặc tới khi khởi động lại tiến trình.
// Thời hạn (14/11/2026): các job chạy TUẦN TỰ trên một hàng đợi, nên một job treo (lời gọi mạng không bao giờ trả) chặn MỌI job sau nó
// tới khi khởi động lại. Sự cố 13/11/2026: sau lần khởi động lại 12:18, cả chuỗi cuối ngày (đồng bộ ngày, Siêu Quét, chiến lược…) không
// chạy, bảng Elite kẹt ở phiên 12/11. Nay mỗi job có thời hạn (mặc định 90 phút, `timeoutMs` riêng cho job dài): quá hạn = lỗi
// (được thử lại như lỗi thường) và hàng đợi đi tiếp. Trạng thái tách "đang chờ" (queued) và "đang chạy" (running) để thấy job nào treo.

import { expectsLiveTicks, isTradingDay, vnDate, vnParts } from "./calendar.js";
import { withDbTag } from "./store/egressMeter.js";
import { trackJob } from "./loopLag.js";

const DEFAULT_SCHEDULE = [
  { name: "syncSecurities", at: "08:15", tradingDayOnly: true },
  { name: "syncPriceLimits", at: "08:45", tradingDayOnly: true },
  { name: "syncEod", at: "15:05", tradingDayOnly: true },
  { name: "reconcile", at: "15:50", tradingDayOnly: true },
  { name: "backfill", at: "02:00", tradingDayOnly: false },
];

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

const RETRY_MS = 30 * 60_000;
const DEFAULT_TIMEOUT_MS = Number(process.env.MARKET_JOB_TIMEOUT_MS) > 0 ? Number(process.env.MARKET_JOB_TIMEOUT_MS) : 90 * 60_000;
const SLOW_LOG_MS = 120_000;
const RETRY_MAX = 3;
// T-042 L1 (18/12/2026): "phiên yên tĩnh". Đo production: việc nặng chạy bù trong giờ khớp lệnh (sau khởi động lại / thử lại)
// chặn event loop 1,4–5,6 s -> tick SSI tới bảng giá trễ rồi dồn cục. Bật FEATURE_QUIET_SESSION=1: trong ATO/LO/ATC, việc trễ
// giờ hẹn > 10 phút (chạy bù) và lượt thử lại được HOÃN tới nghỉ trưa / sau ATC. Không hoãn: hàng đóng phiên, việc gấp, chạy tay,
// việc hẹn đúng giờ trong phiên. Tắt (mặc định) = y như trước.
// applyExchangeTransitions: một lần ghi KV, phải có trước phiên đầu trên sàn mới (28/12) dù Gateway khởi động lại giữa phiên.
const QUIET_URGENT = new Set(["syncPriceLimits", "sessionCatchUp", "sessionCatchUpLate", "applyExchangeTransitions"]);
const QUIET_RECHECK = new Set(["schedule", "retry", "startup"]);
const QUIET_LATE_MIN = 10;
const quietSessionOn = () => process.env.FEATURE_QUIET_SESSION === "1";

export function createScheduler(jobs, { now = Date.now, tickMs = 30_000, extraSchedule = [], closeJobs = [], retryMs = RETRY_MS, retryMax = RETRY_MAX, timeoutMs = DEFAULT_TIMEOUT_MS, log = console } = {}) {
  const closing = new Set(["syncEod", "syncMarketDaily", "publishEliteDecision", ...closeJobs]);
  const schedule = [...DEFAULT_SCHEDULE, ...extraSchedule, ...(closeJobs.includes("publishEliteDecision") ?
    [{ name: "publishEliteDecision", at: "15:05", tradingDayOnly: true }] : [])].map((job) => ({
    ...job,
    at: process.env[`MARKET_JOB_${job.name.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()}_AT`] || job.at,
  }));
  const lastRunDate = new Map();
  const retries = new Map(); // name -> { date, attempts, at }
  const history = new Map();
  const lanes = { closing: Promise.resolve(), background: Promise.resolve() };
  const pending = new Map();
  const inProgress = new Map();
  const deferred = new Set();
  let timer;
  const quietHold = (name, date) => quietSessionOn() && !closing.has(name) && !QUIET_URGENT.has(name) && expectsLiveTicks(date);

  function scheduleRetry(name, delay) {
    const date = vnDate(new Date(now()));
    const previous = retries.get(name);
    const attempts = previous?.date === date ? previous.attempts : 0;
    // Publication can arrive hours late. Continue at most once per five minutes until the VN date changes.
    if (closing.has(name)) delay = Math.min(delay, [30_000, 60_000, 120_000, 180_000, 300_000][Math.min(attempts, 4)]);
    if (closing.has(name) || attempts < retryMax) retries.set(name, { date, attempts: attempts + 1, at: now() + delay });
  }

  function run(name, trigger = "schedule") {
    if (typeof jobs[name] !== "function") {
      const error = new Error(`Không có job ${name}.`);
      error.statusCode = 404;
      throw error;
    }
    if (pending.has(name)) return pending.get(name);
    const lane = closing.has(name) ? "closing" : "background";
    const queuedAt = new Date(now()).toISOString();
    history.set(name, { ...(history.get(name) || {}), running: false, queued: true, queuedAt, trigger });
    const config = schedule.find((j) => j.name === name);
    const limit = config?.timeoutMs ?? timeoutMs;
    const job = lanes[lane].then(async () => {
      // T-043: việc xếp hàng TRƯỚC giờ khớp lệnh nhưng tới lượt chạy khi đã vào phiên (đứng sau một việc dài) -> kiểm lại phiên yên tĩnh.
      // Chỉ việc tự động (lịch đã trễ > 10 phút, thử lại, khởi động); chạy tay và việc nối tiếp (publication) không bị giữ.
      if (QUIET_RECHECK.has(trigger) && quietHold(name, new Date(now()))) {
        const late = trigger !== "schedule" || !config?.at || vnParts(new Date(now())).minutes - toMinutes(config.at) > QUIET_LATE_MIN;
        if (late) {
          if (trigger === "schedule") lastRunDate.delete(name); // tick() chạy bù khi hết phiên
          if (trigger === "retry") { const r = retries.get(name); if (r) r.at = now(); }
          deferred.add(name);
          history.set(name, { ...(history.get(name) || {}), running: false, queued: false, deferredAt: new Date(now()).toISOString() });
          return { deferred: true };
        }
      }
      const started = new Date(now()).toISOString(), t0 = now();
      history.set(name, { ...(history.get(name) || {}), running: true, queued: false, queuedAt, startedAt: started, trigger });
      let timer = null;
      try {
        // A timed-out request may still be running. Join it before issuing another write.
        if (!inProgress.has(name)) {
          const work = Promise.resolve().then(() => withDbTag(`job:${name}`, () => trackJob(`job:${name}`, () => jobs[name]())));
          inProgress.set(name, work);
          void work.then(() => inProgress.delete(name), () => inProgress.delete(name));
        }
        const expire = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`quá thời hạn ${Math.round(limit / 60_000)} phút — bỏ qua để hàng đợi chạy tiếp`)), limit); timer.unref?.(); });
        const result = await Promise.race([inProgress.get(name), expire]);
        const awaitingData = result?.awaitingData === true;
        history.set(name, { running: false, queued: false, queuedAt, startedAt: started, finishedAt: new Date(now()).toISOString(), trigger, ok: !awaitingData, awaitingData, waitMs: t0 - Date.parse(queuedAt), elapsedMs: now() - t0, result });
        if (awaitingData && trigger !== "manual") scheduleRetry(name, Math.min(retryMs, 5 * 60_000));
        else if (!awaitingData) retries.delete(name);
        if (!awaitingData && config?.followUp && jobs[config.followUp]) void run(config.followUp, "publication").catch(() => {});
        if (now() - t0 >= SLOW_LOG_MS) log.info?.(`[market] Job ${name} xong sau ${Math.round((now() - t0) / 1000)} giây.`);
        return result;
      } catch (error) {
        history.set(name, { running: false, queued: false, queuedAt, startedAt: started, finishedAt: new Date(now()).toISOString(), trigger, ok: false, error: error.message });
        if (trigger !== "manual") scheduleRetry(name, retryMs);
        log.warn?.(`[market] Job ${name} lỗi: ${error.message}`);
        throw error;
      } finally { if (timer) clearTimeout(timer); }
    });
    pending.set(name, job);
    lanes[lane] = job.catch(() => {});
    void job.then(() => pending.delete(name), () => pending.delete(name));
    return job;
  }

  function tick() {
    const date = new Date(now());
    const today = vnDate(date);
    const { minutes, weekday } = vnParts(date);
    for (const job of schedule) {
      if (typeof jobs[job.name] !== "function") continue;
      const r = retries.get(job.name);
      if (r && r.date === today && r.at && now() >= r.at && !history.get(job.name)?.running && !history.get(job.name)?.queued) {
        if (quietHold(job.name, date)) { deferred.add(job.name); continue; } // giữ r.at: thử lại khi hết phiên khớp lệnh
        r.at = null; // một lần thử lại cho mỗi lần lỗi
        deferred.delete(job.name);
        run(job.name, "retry").catch(() => {});
        continue;
      }
      if (lastRunDate.get(job.name) === today) continue;
      if (job.tradingDayOnly && !isTradingDay(date)) continue;
      if (job.weekdays && !job.weekdays.includes(weekday)) continue;
      if (minutes < toMinutes(job.at)) continue;
      if (minutes - toMinutes(job.at) > QUIET_LATE_MIN && quietHold(job.name, date)) { deferred.add(job.name); continue; }
      deferred.delete(job.name);
      lastRunDate.set(job.name, today);
      run(job.name).catch(() => {});
    }
  }

  return {
    start({ runOnStart = [] } = {}) {
      // Khởi động lại trong giờ khớp lệnh: việc nặng để tick() chạy bù khi hết phiên (phiên yên tĩnh); việc gấp chạy ngay.
      for (const name of runOnStart) {
        if (quietHold(name, new Date(now()))) { deferred.add(name); continue; }
        run(name, "startup").catch(() => {});
      }
      timer = setInterval(tick, tickMs);
      timer.unref?.();
      tick();
    },
    stop() {
      clearInterval(timer);
    },
    run: (name) => run(name, "manual"),
    recover: (name) => run(name, "recovery"),
    tick,
    deferred: () => [...deferred],
    status() {
      return schedule.map((job) => ({ ...job, lane: closing.has(job.name) ? "closing" : "background", queue: closing.has(job.name) ? "EOD_PRIORITY_QUEUE" : "BATCH_QUEUE", lastRunDate: lastRunDate.get(job.name) ?? null, last: history.get(job.name) ?? null, retry: retries.get(job.name) ?? null }));
    },
  };
}
