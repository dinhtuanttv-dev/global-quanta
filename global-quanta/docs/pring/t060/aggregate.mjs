// T-060: tổng hợp backtest.mjs -> bảng mô tả. Dùng: node aggregate.mjs <thư mục ra>
import fs from "node:fs"; import path from "node:path";
const D = process.argv[2];
const rows = []; const bad = [];
for (const f of fs.readdirSync(D).filter((x) => /^bt-\d+\.json$/.test(x))) { const j = JSON.parse(fs.readFileSync(path.join(D, f))); rows.push(...j.trades); bad.push(...j.stats.badOrder); }
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
/** TB + KTC 95% bootstrap theo mã (cụm). */
function boot(xs, key = (r) => r.v) {
  const by = new Map(); for (const r of xs) { const k = r.sym; if (!by.has(k)) by.set(k, []); by.get(k).push(key(r)); }
  const groups = [...by.values()], all = groups.flat(); if (!all.length) return null;
  const mean = all.reduce((s, x) => s + x, 0) / all.length, sims = [];
  for (let b = 0; b < 2000; b++) { let s = 0, n = 0; for (let g = 0; g < groups.length; g++) { const G = groups[Math.floor(rnd() * groups.length)]; for (const x of G) { s += x; n++; } } sims.push(s / n); }
  sims.sort((a, b) => a - b);
  return { mean, lo: sims[50], hi: sims[1949], n: all.length };
}
const f2 = (x) => (x == null ? "—" : (x >= 0 ? "+" : "") + x.toFixed(2));
const pc = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : "—");
const ci = (b) => (b ? `${f2(b.mean)} [${f2(b.lo)}; ${f2(b.hi)}]` : "—");
function block(name, xs) {
  const cand = xs.length, beyond = xs.filter((r) => r.beyond).length, sim = xs.filter((r) => !r.beyond);
  const tr = sim.filter((r) => r.trig), pre = sim.filter((r) => r.preInvalid).length;
  const tg = tr.filter((r) => r.out === "target").length, st = tr.filter((r) => r.out === "stop").length, ex = tr.filter((r) => r.out === "expire").length;
  const withC = tr.filter((r) => Number.isFinite(r.ctrlR) && Number.isFinite(r.R));
  const R = boot(tr.filter((r) => Number.isFinite(r.R)), (r) => r.R), C = boot(withC, (r) => r.ctrlR), Dd = boot(withC, (r) => r.R - r.ctrlR);
  return `| ${name} | ${cand} | ${pc(beyond, cand)} | ${pc(tr.length, sim.length)} | ${pc(pre, sim.length)} | ${tr.length} | ${pc(tg, tr.length)} / ${pc(st, tr.length)} / ${pc(ex, tr.length)} | ${ci(R)} | ${ci(C)} | ${ci(Dd)} |`;
}
const out = [];
out.push(`Kịch bản sai chiều (Gateway không dựng kịch bản sau bản sửa): ${bad.length} / ${rows.length + bad.length}`);
out.push("");
out.push("| Nhóm | Mô hình | Đã vượt phá vỡ lúc thấy | Kích hoạt trong 60 phiên | Vô hiệu trước kích hoạt | Lệnh | Đạt / Dừng / Hết hạn | R TB [KTC 95%] | Đối chứng R | Chênh R − đối chứng |");
out.push("|---|---|---|---|---|---|---|---|---|---|");
for (const per of ["dev", "seen"]) {
  const P = rows.filter((r) => r.period === per), tag = per === "dev" ? "2014–2021" : "2022–2024";
  out.push(block(`**${tag} — tất cả**`, P));
  for (const role of ["continuation", "reversal"]) out.push(block(`${tag} · ${role === "continuation" ? "tiếp diễn" : "đảo chiều"}`, P.filter((r) => r.role === role)));
  for (const dir of ["bull", "bear"]) out.push(block(`${tag} · ${dir === "bull" ? "tăng" : "giảm"}`, P.filter((r) => r.dir === dir)));
}
const s = out.join("\n"); fs.writeFileSync(path.join(D, "table.md"), s); console.log(s);
