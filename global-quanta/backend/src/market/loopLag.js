// T-042 L0 (18/12/2026): đo độ trễ event loop của Gateway để tìm việc chặn luồng chính (bảng giá thấy tick trễ đều mỗi 30 s).
// - monitorEventLoopDelay: phân vị theo cửa sổ 60 s gần nhất.
// - Bộ dò trôi nhịp 100 ms: ghi từng lần chặn > STALL_MS kèm các việc đang chạy lúc đó (nhãn đặt bằng trackJob).
// Chỉ đo, không đổi hành vi. Bộ nhớ cố định (vòng đệm 50 lần chặn, 50 lượt việc).
import { constants as perf, monitorEventLoopDelay, PerformanceObserver } from "node:perf_hooks";

const STALL_MS = 200;
const TICK_MS = 100;
const RING = 50;

const active = new Map(); // nhãn -> số lượt đang chạy
const stalls = [];
const jobs = [];
const gcs = []; // L0b: các lần dọn rác > 50 ms (mark-compact dài cũng chặn event loop)
// T-043: lấy mã loại GC từ Node (major = 4, incremental = 8, weakcb = 16), không tự gán số.
const GC_KIND = { [perf.NODE_PERFORMANCE_GC_MINOR]: "minor", [perf.NODE_PERFORMANCE_GC_MAJOR]: "major", [perf.NODE_PERFORMANCE_GC_INCREMENTAL]: "incremental", [perf.NODE_PERFORMANCE_GC_WEAKCB]: "weakcb" };
// T-043: /health công khai — không lộ định danh: đoạn kho ngoài nhóm dữ liệu thị trường chỉ ghi loại; đường dẫn che phần có số / id.
const PUBLIC_SEG = /^(md|tbl|bars|tick|fund|bak|ic|pl|misc)\//;
export const safeSegId = (id) => (PUBLIC_SEG.test(id) ? id : `${String(id).split("/")[0]}/*`);
export const safePath = (p) => String(p).split("/").map((x) => (/\d|[^A-Za-z_-]/.test(x) || x.length > 24 ? ":x" : x)).join("/");
let histogram = null;
let window = null;
let started = false;

const push = (arr, item) => { arr.push(item); if (arr.length > RING) arr.shift(); };
const ms = (ns) => Math.round(ns / 1e6);

export function startLoopLag() {
  if (started) return;
  started = true;
  histogram = monitorEventLoopDelay({ resolution: 20 });
  histogram.enable();
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (e.duration > 50) push(gcs, { at: new Date(performance.timeOrigin + e.startTime).toISOString(), ms: Math.round(e.duration), kind: GC_KIND[e.detail?.kind] ?? String(e.detail?.kind ?? "") });
    }).observe({ entryTypes: ["gc"] });
  } catch { /* môi trường không hỗ trợ gc entry */ }
  const roll = () => {
    window = { at: new Date().toISOString(), p50Ms: ms(histogram.percentile(50)), p99Ms: ms(histogram.percentile(99)), maxMs: ms(histogram.max) };
    histogram.reset();
  };
  setInterval(roll, 60_000).unref?.();
  let last = performance.now();
  setInterval(() => {
    const now = performance.now();
    const lag = now - last - TICK_MS;
    last = now;
    if (lag > STALL_MS) push(stalls, { at: new Date(Date.now() - lag).toISOString(), ms: Math.round(lag), jobs: [...active.keys()] });
  }, TICK_MS).unref?.();
}

/** Bọc một việc nền (đồng bộ hoặc Promise) để /health biết việc nào đang chạy khi event loop bị chặn và nó chạy bao lâu. */
export function trackJob(name, fn) {
  active.set(name, (active.get(name) ?? 0) + 1);
  const t0 = performance.now(), at = new Date().toISOString();
  const done = () => {
    const n = (active.get(name) ?? 1) - 1;
    if (n > 0) active.set(name, n); else active.delete(name);
    push(jobs, { name, at, ms: Math.round(performance.now() - t0) });
  };
  try {
    const out = fn();
    if (out && typeof out.then === "function") return out.finally(done);
    done();
    return out;
  } catch (e) { done(); throw e; }
}

// T-042 L1c: thao tác ĐỒNG BỘ (đọc/ghi đĩa, gzip, JSON) — tổng theo loại + 20 lần chậm nhất gần đây (≥ 50 ms).
const syncTotals = new Map(); // op -> { n, ms, maxMs }
const slowSync = [];
export function noteSync(op, id, ms) {
  const t = syncTotals.get(op) ?? { n: 0, ms: 0, maxMs: 0 };
  t.n++; t.ms += ms; if (ms > t.maxMs) t.maxMs = ms;
  syncTotals.set(op, t);
  if (ms >= 50) push(slowSync, { op, id: safeSegId(id), ms: Math.round(ms), at: new Date().toISOString(), jobs: [...active.keys()] });
}
function syncSnapshot() {
  const totals = {};
  for (const [op, t] of syncTotals) totals[op] = { n: t.n, ms: Math.round(t.ms), maxMs: Math.round(t.maxMs) };
  return { totals, slow: [...slowSync] };
}

/** Đánh dấu một việc bắt đầu (không bọc được bằng hàm, VD request HTTP); trả hàm kết thúc. */
export function beginJob(name) {
  active.set(name, (active.get(name) ?? 0) + 1);
  const t0 = performance.now(), at = new Date().toISOString();
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    const n = (active.get(name) ?? 1) - 1;
    if (n > 0) active.set(name, n); else active.delete(name);
    const ms = Math.round(performance.now() - t0);
    if (ms >= 1000 || !name.startsWith("http:")) push(jobs, { name, at, ms });
  };
}

export function loopLagSnapshot() {
  if (!started) return null;
  return {
    current: { p50Ms: ms(histogram.percentile(50)), p99Ms: ms(histogram.percentile(99)), maxMs: ms(histogram.max) },
    lastWindow: window,
    stallsOver200Ms: stalls.slice(-20),
    recentJobs: jobs.slice(-20),
    slowJobs: jobs.filter((j) => j.ms >= 1000).slice(-10),
    gcOver50Ms: gcs.slice(-15),
    sync: syncSnapshot(),
  };
}

/** Chỉ cho test. */
export function resetLoopLagForTest() { active.clear(); stalls.length = 0; jobs.length = 0; gcs.length = 0; syncTotals.clear(); slowSync.length = 0; }
export const _internals = { active, stalls, jobs };
