// Elliott Pro v5 · EV5 — PHÁT LẠI job Gateway elliottV5Ledger trên lịch sử thật (dữ liệu < 2025), kho bộ nhớ, mỗi STEP phiên một lần,
// rồi so sổ ew-scn-v5 với scripts/elliott-v5-backtest.ts trên cùng mã (phải KHỚP: cùng engine, cùng quy tắc ghi lần đầu thấy).
// Chạy: node scripts/elliott-v5-job-replay.mjs [thư mục lịch sử]   (biến SYMBOLS=VNINDEX,FPT,HPG, STEP=5)
import os from "node:os";
import path from "node:path";
import { createElliottHistory } from "../backend/src/market/elliott/history.js";
import { createMemoryStore } from "../backend/src/market/store/memoryStore.js";
import { createElliottV5Ledger, V5_LEDGER_TABLE, V5_PROJ_TABLE } from "../backend/src/market/elliott/v5Ledger.js";

const dir = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), "gq-elliott-history"));
const CUTOFF = "2025-01-01", START = "2016-01-01", STEP = Number(process.env.STEP ?? 5);
const SYMBOLS = (process.env.SYMBOLS ?? "VNINDEX,FPT,HPG").split(",");
const hist = createElliottHistory({ dir });
const out = {};
for (const sym of SYMBOLS) {
  const rows = (await hist.get({ symbol: sym, tf: "D" })).rows.filter((r) => r[0] < CUTOFF);
  const store = createMemoryStore();
  let upTo = 0;
  const L = createElliottV5Ledger({ store, history: { get: async () => ({ rows: rows.slice(0, upTo) }) }, log: { warn() {} } });
  const i0 = Math.max(300, rows.findIndex((r) => r[0] >= START));
  const t0 = Date.now();
  for (let t = i0; t < rows.length; t += STEP) { upTo = t + 1; await L.updateSymbol(sym); }
  upTo = rows.length; // chấm lần cuối trên toàn bộ nến < 2025 (như script kiểm ngược)
  const led = (await store.selectRows(V5_LEDGER_TABLE, {})).map((r) => r.doc);
  // phiên cuối không ghi mới (đã ghi ở bước cuối của vòng lặp nếu trùng ngày) — chỉ chấm lại các kịch bản đang mở
  await L.updateSymbol(sym);
  const led2 = (await store.selectRows(V5_LEDGER_TABLE, {})).map((r) => r.doc);
  const closed = led2.filter((d) => d.triggerPrice != null && d.outcome);
  const proj = (await store.selectRows(V5_PROJ_TABLE, {})).map((r) => r.doc);
  out[sym] = { logged: led2.length, loggedBeforeFinal: led.length, closed: closed.length, hits: closed.filter((d) => d.outcome === "hit").length,
    lookAheadViolations: led2.filter((d) => d.closedAt && d.closedAt <= d.loggedAt).length, proj: proj.length, projClosed: proj.filter((p) => p.real != null).length,
    seconds: Math.round((Date.now() - t0) / 1000) };
  console.error(sym, JSON.stringify(out[sym]));
}
console.log(JSON.stringify(out, null, 1));
