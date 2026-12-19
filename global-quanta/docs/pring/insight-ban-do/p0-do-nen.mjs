// T-066 PR0: đo nền Gateway cho route Pring Insight. CHỈ ĐỌC (GET), không đổi cờ, không ghi. Mô tả, chưa kiểm định.
// Dùng: node p0-do-nen.mjs <thư mục ra> [Gateway URL]
// Đo: (1) /health nhiều lần: heap, RSS, độ trễ vòng lặp sự kiện, danh sách lần đứng > 200 ms kèm tên việc;
//     (2) độ trễ route /api/market/pring/insight/:mã lần đầu (có thể lạnh) và lần hai (đệm 10 phút), trừ độ trễ mạng (RTT) đo bằng /health;
//     (3) heap/RSS trước và sau chuỗi gọi. Độ trễ đo từ máy này tới Railway nên có RTT; báo cáo trừ RTT trung vị.
import fs from "node:fs"; import path from "node:path";
const OUT = process.argv[2], G = process.argv[3] || "https://gateway-production-1da0.up.railway.app";
if (!OUT) { console.error("Thiếu thư mục ra"); process.exit(2); }
const H = { origin: "https://dinhtuan-ck.vercel.app" };
const SYMS = ["VIC", "HPG", "MBB", "FPT", "VNM", "VCB", "TCB", "ACB", "SSI", "VND", "STB", "MWG", "GAS", "PLX", "BID", "CTG", "VPB", "HDB", "SHB", "DIG", "DXG", "NVL", "PDR", "KDH"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
async function get(u) { const t = performance.now(); const r = await fetch(G + u, { headers: H }); const b = await r.arrayBuffer(); return { ms: performance.now() - t, status: r.status, bytes: b.byteLength, body: b }; }
async function health() { const r = await get("/health"); const j = JSON.parse(Buffer.from(r.body).toString("utf8")); return { ms: r.ms, mem: j.memory, loop: j.eventLoop, at: j.time }; }

const rtt = [], before = [], after = [];
for (let i = 0; i < 5; i++) { const h = await health(); rtt.push(h.ms); before.push(h); await sleep(1500); }
const rttMed = q(rtt, 0.5);
const feat = JSON.parse(Buffer.from((await get("/api/market/features")).body).toString("utf8"));
const rows = [];
for (const s of SYMS) {
  const a = await get(`/api/market/pring/insight/${s}`); await sleep(250);
  const b = await get(`/api/market/pring/insight/${s}`); await sleep(250);
  rows.push({ s, first: a.ms, second: b.ms, status: a.status, bytes: a.bytes });
}
for (let i = 0; i < 5; i++) { const h = await health(); after.push(h); await sleep(2000); }
const ok = rows.filter((r) => r.status === 200);
const lastHealth = after.at(-1);
const stalls = lastHealth.loop?.stallsOver200Ms ?? [];
const byJob = {};
for (const st of stalls) for (const j of (st.jobs.length ? st.jobs : ["(không rõ việc)"])) { const k = j.replace(/\/[A-Z0-9]{2,10}$/, "/:mã"); (byJob[k] ??= []).push(st.ms); }
const res = {
  at: new Date().toISOString(), gateway: G, rttMedianMs: Math.round(rttMed),
  flags: { pringInsight: feat.pringInsight, pringInsightV2: feat.pringInsightV2 },
  memoryBefore: before.map((h) => h.mem), memoryAfter: after.map((h) => h.mem),
  eventLoopNow: lastHealth.loop?.current, stallsCount: stalls.length, stallsByJob: Object.fromEntries(Object.entries(byJob).map(([k, v]) => [k, { n: v.length, maxMs: Math.max(...v) }])),
  insight: {
    symbols: SYMS.length, ok: ok.length, failed: rows.length - ok.length,
    firstMs: { p50: q(ok.map((r) => r.first), 0.5), p95: q(ok.map((r) => r.first), 0.95), max: Math.max(...ok.map((r) => r.first)) },
    secondMs: { p50: q(ok.map((r) => r.second), 0.5), p95: q(ok.map((r) => r.second), 0.95) },
    firstMinusRttMs: { p50: q(ok.map((r) => r.first - rttMed), 0.5), p95: q(ok.map((r) => r.first - rttMed), 0.95) },
    bytes: { p50: q(ok.map((r) => r.bytes), 0.5), max: Math.max(...ok.map((r) => r.bytes)) },
  },
  rows: rows.map((r) => ({ ...r, first: Math.round(r.first), second: Math.round(r.second) })),
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, "p0-do-nen.json"), JSON.stringify(res, null, 1));
console.log(JSON.stringify({ rtt: res.rttMedianMs, flags: res.flags, memBefore: res.memoryBefore.at(0), memAfter: res.memoryAfter.at(-1), insight: res.insight, stalls: res.stallsCount, byJob: res.stallsByJob }, null, 1));
