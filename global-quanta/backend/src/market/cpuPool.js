// T-042 L1b (18/12/2026): chạy việc CPU nặng ngoài luồng chính để không chặn event loop (đo production: patternDetail trong vòng
// cảnh báo Elliott / route chi tiết mô hình chặn 1–5 s -> tick SSI tới bảng giá trễ rồi dồn cục).
// FEATURE_CPU_WORKER=1: một worker_threads (tạo lười, tự tắt sau 10 phút rảnh, tự tạo lại khi lỗi). Tắt (mặc định) hoặc worker lỗi
// -> chạy ngay trên luồng chính như trước (cùng kết quả). Mỗi việc có hạn 60 s; quá hạn thì huỷ worker và chạy lại trên luồng chính.
import { Worker } from "node:worker_threads";
import { CPU_TASKS } from "./cpuTasks.js";

const IDLE_MS = 10 * 60_000;
const TIMEOUT_MS = 60_000;
const enabled = () => process.env.FEATURE_CPU_WORKER === "1";

let worker = null;
let seq = 0;
let idleTimer = null;
const waiting = new Map(); // id -> { resolve, reject, timer, fallback, w }
const stats = { worker: 0, inline: 0, fallback: 0, restarts: 0 };

// T-043: mọi xử lý gắn với ĐÚNG worker phát sự kiện — worker cũ thoát muộn không được xoá worker mới hay việc của nó.
function failAll(owner, error) {
  for (const [id, w] of waiting) if (w.w === owner) { clearTimeout(w.timer); waiting.delete(id); w.fallback(error); }
}

function ensureWorker() {
  if (worker) return worker;
  const me = new Worker(new URL("./cpuWorker.js", import.meta.url));
  worker = me;
  me.unref();
  me.on("message", ({ id, ok, value, error }) => {
    const w = waiting.get(id);
    if (!w) return;
    clearTimeout(w.timer);
    waiting.delete(id);
    if (ok) w.resolve(value); else w.reject(new Error(error));
    armIdle();
  });
  const dead = (e) => {
    if (worker === me) { worker = null; stats.restarts++; }
    failAll(me, e instanceof Error ? e : new Error(`worker thoát (${e})`));
  };
  me.on("error", dead);
  me.on("exit", (code) => { if (code !== 0) dead(code); else if (worker === me) worker = null; failAll(me, new Error("worker đã tắt")); });
  return me;
}

function armIdle() {
  clearTimeout(idleTimer);
  if (waiting.size) return;
  idleTimer = setTimeout(() => { if (!waiting.size && worker) { const w = worker; worker = null; void w.terminate(); } }, IDLE_MS);
  idleTimer.unref?.();
}

function inline(task, args) {
  const fn = CPU_TASKS[task];
  if (!fn) throw new Error(`Không có tác vụ ${task}`);
  return fn(...args);
}

/** Chạy CPU_TASKS[task](...args): ngoài luồng chính khi FEATURE_CPU_WORKER=1, không thì ngay tại chỗ. Luôn trả Promise. */
export function runCpu(task, args, { timeoutMs = TIMEOUT_MS } = {}) {
  if (!enabled()) { stats.inline++; return Promise.resolve().then(() => inline(task, args)); }
  return new Promise((resolve, reject) => {
    const fallback = () => { stats.fallback++; try { resolve(inline(task, args)); } catch (e) { reject(e); } };
    let w;
    try { w = ensureWorker(); } catch { fallback(); return; }
    const id = ++seq;
    const timer = setTimeout(() => {
      waiting.delete(id);
      if (worker === w) { worker = null; stats.restarts++; }
      failAll(w, new Error("worker quá hạn")); // các việc khác đang chờ trên worker này chạy tại chỗ ngay, không treo tới hạn riêng
      void w.terminate();
      fallback();
    }, timeoutMs);
    timer.unref?.();
    waiting.set(id, { resolve, reject, timer, fallback, w });
    clearTimeout(idleTimer);
    stats.worker++;
    try { w.postMessage({ id, task, args }); } catch { clearTimeout(timer); waiting.delete(id); armIdle(); fallback(); }
  });
}

export function cpuPoolStatus() {
  return { enabled: enabled(), alive: Boolean(worker), waiting: waiting.size, ...stats };
}

/** Chỉ cho test. */
export async function shutdownCpuPoolForTest() { clearTimeout(idleTimer); const w = worker; worker = null; if (w) await w.terminate(); }
