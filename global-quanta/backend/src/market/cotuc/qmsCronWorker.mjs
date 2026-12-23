// Luồng phụ chạy MỘT route cron của Project A (vendor/qmsCronsDb.mjs) rồi thoát — đợt 2c gỡ Project A (23/12/2026).
// Heap riêng có trần (resourceLimits ở qmsJobs.runInWorker), không chặn vòng sự kiện Gateway. Gọi đúng hàm GET của route với
// Authorization: Bearer CRON_SECRET (route tự kiểm bí mật như trên Vercel). fn = đường dẫn route.
import { parentPort, workerData } from "node:worker_threads";
import { pathToFileURL } from "node:url";

const { modulePath, fn: routePath } = workerData;
try {
  const mod = await import(pathToFileURL(modulePath).href);
  const handler = mod.routes?.[routePath]?.GET;
  if (typeof handler !== "function") throw new Error(`Gói cron không có route ${routePath}`);
  const res = await handler(new Request(`http://127.0.0.1${routePath}`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET ?? ""}` } }));
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 500) }; }
  parentPort.postMessage({ ok: true, status: res.status, body });
} catch (e) {
  parentPort.postMessage({ ok: false, error: String(e?.message ?? e).slice(0, 500) });
}
