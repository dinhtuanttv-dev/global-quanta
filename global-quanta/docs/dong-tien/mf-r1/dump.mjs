// MF-r1: chỉ ĐỌC volume Gateway -> stdout (gzip+base64). Không ghi gì vào /data.
import fs from "node:fs"; import zlib from "node:zlib"; import path from "node:path";
const base = process.env.MARKET_LOCAL_DIR || (String(process.env.RAILWAY_VOLUME_MOUNT_PATH || "").replace(/\/+$/, "") + "/local");
const rd = (p) => JSON.parse(zlib.gunzipSync(fs.readFileSync(p)).toString("utf8"));
const lines = [];
const tdir = path.join(base, "tbl", "market_signal_ledger");
let ledgerAll = 0, minDate = "9999";
for (const f of fs.readdirSync(tdir)) {
  if (!f.endsWith(".json.gz")) continue;
  const doc = rd(path.join(tdir, f));
  for (const r of Object.values(doc)) {
    ledgerAll++;
    if (r.signal !== "STEALTH_20") continue;
    lines.push(JSON.stringify({ t: "L", s: r.symbol, d: r.signal_date, dir: Number(r.direction), z: r.score === null ? null : Number(r.score), g: r.regime ?? null }));
    if (r.signal_date < minDate) minDate = r.signal_date;
  }
}
const mdir = path.join(base, "md");
const from = new Date(Date.parse(minDate) - 130 * 864e5).toISOString().slice(0, 10);
let days = 0;
for (const f of fs.readdirSync(mdir).sort()) {
  const d = f.replace(/\.json\.gz$/, "");
  if (d < from || d > "2026-12-18") continue;
  const doc = rd(path.join(mdir, f)); days++;
  const ix = Object.fromEntries(doc.cols.map((c, i) => [c, i]));
  for (const a of doc.rows) {
    const v = a[ix.value];
    if (!(a[ix.close] > 0)) continue;
    lines.push(JSON.stringify({ t: "P", s: a[ix.symbol], d, o: a[ix.open], c: a[ix.close], ca: a[ix.closeAdj], ce: a[ix.ceiling], v }));
  }
}
lines.push(JSON.stringify({ t: "M", base, ledgerAll, minDate, from, days }));
process.stdout.write(zlib.gzipSync(lines.join("\n")).toString("base64"));
