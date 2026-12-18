// Kiểm phụ: sự kiện CONFIRMED mà giá đã chạm T1 trong [phá vỡ+1 .. t] (state thực tế ≠ CONFIRMED).
import fs from "node:fs"; import path from "node:path"; import { loadBars } from "./extract.mjs";
let ev = []; for (const f of fs.readdirSync("ev")) ev.push(...JSON.parse(fs.readFileSync(path.join("ev", f), "utf8")));
const bo = new Map(ev.filter((e) => e.kind === "BREAKOUT").map((e) => [`${e.symbol}|${e.key}`, e.t]));
const conf = ev.filter((e) => e.kind === "CONFIRMED" && e.dir === "bull" && e.group);
const cache = new Map(); let hit = 0, n = 0;
for (const e of conf) { const b = bo.get(`${e.symbol}|${e.key}`); if (b == null || !(e.targets?.[0] > 0)) continue; n++;
  if (!cache.has(e.symbol)) cache.set(e.symbol, loadBars(e.symbol)); const bars = cache.get(e.symbol);
  for (let j = b + 1; j <= e.t; j++) if (bars[j].high >= e.targets[0]) { hit++; break; } }
console.log("CONFIRMED có phá vỡ:", n, "| đã chạm T1 trước/ở phiên xác nhận:", hit, (hit / n * 100).toFixed(1) + "%");
