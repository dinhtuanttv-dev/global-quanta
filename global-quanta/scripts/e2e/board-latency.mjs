#!/usr/bin/env node
// T-042 — nghiệm thu độ trễ bảng giá (chạy TRONG PHIÊN, 9:15–11:30 hoặc 13:00–14:30).
// Mở một luồng SSE như trình duyệt (session=1&batch=1, 30 mã thanh khoản cao) trong N giây, đọc /health.eventLoop, rồi in:
//   - số giây không có tick nào, số khoảng lặng > 3 s (toàn luồng)
//   - khoảng cách tick theo mã p50/p90
//   - event loop Gateway: p99 / max cửa sổ 60 s, số lần chặn > 1 s trong lúc đo
// Ngưỡng đạt (T-042 L0–L4): 0 giây trống, 0 khoảng lặng > 3 s, không lần chặn > 1 s.
// Dùng: node scripts/e2e/board-latency.mjs [giây=180] [gateway=https://gateway-production-1da0.up.railway.app]
// Chỉ đọc: GET /api/market/stream và /health, không đăng nhập, không ghi gì.

const DUR_S = Number(process.argv[2] || 180);
const GW = (process.argv[3] || "https://gateway-production-1da0.up.railway.app").replace(/\/+$/, "");
const ORIGIN = "https://dinhtuan-ck.vercel.app";
const SYMS = "SSI,HPG,VCB,FPT,MWG,TCB,VPB,MBB,STB,SHB,VND,VIX,DIG,DXG,NVL,PDR,VHM,VIC,HSG,NKG,POW,GEX,EIB,ACB,CTG,BID,SSB,HDB,MSN,VNM".split(",");

const pct = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return Math.round(s[Math.floor(p * (s.length - 1))]); };
const health = async () => { try { return await (await fetch(`${GW}/health`)).json(); } catch { return null; } };

const h0 = await health();
const t0 = Date.now();
const ctl = new AbortController();
setTimeout(() => ctl.abort(), DUR_S * 1000);
const quoteTimes = [];
const bySym = new Map();
const counts = {};
try {
  const res = await fetch(`${GW}/api/market/stream?session=1&batch=1&symbols=${SYMS.join(",")}`, { headers: { origin: ORIGIN }, signal: ctl.signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const rd = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await rd.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, i); buf = buf.slice(i + 2);
      const ev = /^event: (\w+)/m.exec(block)?.[1];
      if (!ev) continue;
      counts[ev] = (counts[ev] ?? 0) + 1;
      if (ev !== "quote" && ev !== "quotes") continue;
      const data = JSON.parse(/^data: (.*)$/m.exec(block)[1]);
      const t = Date.now();
      for (const q of ev === "quotes" ? data : [data]) {
        quoteTimes.push(t);
        if (!bySym.has(q.symbol)) bySym.set(q.symbol, []);
        bySym.get(q.symbol).push(t);
      }
    }
  }
} catch (e) {
  if (e.name !== "AbortError") { console.error("Lỗi luồng:", e.message); process.exitCode = 2; }
}
const h1 = await health();

const secs = Math.floor((Date.now() - t0) / 1000);
const perSec = new Array(secs).fill(0);
for (const t of quoteTimes) { const k = Math.floor((t - t0) / 1000); if (k >= 0 && k < secs) perSec[k]++; }
const emptySeconds = perSec.slice(2).filter((n) => n === 0).length; // bỏ 2 giây đầu (đang kết nối)
const silences = [];
for (let i = 1; i < quoteTimes.length; i++) if (quoteTimes[i] - quoteTimes[i - 1] > 3000) silences.push(quoteTimes[i] - quoteTimes[i - 1]);
const gaps = [];
for (const ts of bySym.values()) for (let i = 1; i < ts.length; i++) gaps.push(ts[i] - ts[i - 1]);
const stalls = (h1?.eventLoop?.stallsOver200Ms ?? []).filter((s) => Date.parse(s.at) >= t0 && s.ms > 1000);

const out = {
  gateway: GW, seconds: secs, events: counts, quotes: quoteTimes.length, symbolsSeen: bySym.size,
  emptySeconds, silencesOver3s: silences.length, maxSilenceMs: silences.length ? Math.max(...silences) : 0,
  gapPerSymbolMs: { p50: pct(gaps, 0.5), p90: pct(gaps, 0.9) },
  eventLoop: { lastWindow: h1?.eventLoop?.lastWindow ?? null, stallsOver1sDuringRun: stalls },
  uptimeSec: { before: h0?.uptimeSec ?? null, after: h1?.uptimeSec ?? null },
};
const pass = emptySeconds === 0 && silences.length === 0 && stalls.length === 0;
console.log(JSON.stringify(out, null, 2));
console.log(pass ? "ĐẠT (0 giây trống, 0 khoảng lặng > 3 s, không chặn > 1 s)" : "CHƯA ĐẠT — xem số liệu trên (ngoài phiên thì luôn chưa đạt)");
if (!pass && !process.exitCode) process.exitCode = 1;
