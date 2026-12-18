// T-042 L1b: luồng phụ chạy CPU_TASKS. Nhận { id, task, args }, trả { id, ok, value | error }.
import { parentPort } from "node:worker_threads";
import { CPU_TASKS } from "./cpuTasks.js";

parentPort.on("message", ({ id, task, args }) => {
  try {
    const fn = CPU_TASKS[task];
    if (!fn) throw new Error(`Không có tác vụ ${task}`);
    parentPort.postMessage({ id, ok: true, value: fn(...args) });
  } catch (e) {
    parentPort.postMessage({ id, ok: false, error: e?.message ?? String(e) });
  }
});
