// FS-v1 backtest: chỉ ĐỌC tbl/market_flow_daily -> stdout gzip+base64.
import fs from "node:fs"; import zlib from "node:zlib"; import path from "node:path";
const base = process.env.MARKET_LOCAL_DIR || (String(process.env.RAILWAY_VOLUME_MOUNT_PATH || "").replace(/\/+$/, "") + "/local");
const dir = path.join(base, "tbl", "market_flow_daily");
const out = []; let rows = 0, withF = 0;
for (const f of fs.readdirSync(dir)) {
  if (!f.endsWith(".json.gz")) continue;
  const doc = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, f))).toString("utf8"));
  for (const r of Object.values(doc)) {
    rows++; const ft = r.features; if (!ft) continue; withF++;
    out.push(JSON.stringify({ s: r.symbol, d: r.trading_date, E: ft.zEffort ?? null, R: ft.zResult ?? null, L: ft.zLarge ?? null, V: ft.logRvol ?? null }));
  }
}
out.push(JSON.stringify({ meta: true, rows, withF, files: fs.readdirSync(dir).length }));
process.stdout.write(zlib.gzipSync(out.join("\n")).toString("base64"));
