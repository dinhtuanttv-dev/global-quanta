// Đối chiếu Project A production với CHÍNH Gateway production (route thật, sau cờ). Chỉ GET công khai, không bí mật.
// Dùng: node backend/scripts/qms-live-parity.mjs
import { SAMPLES } from "./qms-routes-parity-samples.mjs";
const A = "https://tuan-quant-scanner-psi.vercel.app";
const G = "https://gateway-production-1da0.up.railway.app";
const shape = (v, d = 0) => v === null ? "null" : Array.isArray(v) ? (d > 4 ? "[]" : `[${v.length ? shape(v[0], d + 1) : ""}]`) : typeof v === "object" ? (d > 4 ? "{}" : `{${Object.keys(v).sort().map((k) => `${k}:${shape(v[k], d + 1)}`).join(",")}}`) : typeof v;
const get = async (u) => { const t = Date.now(); const r = await fetch(u, { signal: AbortSignal.timeout(70_000) }); return { status: r.status, via: r.headers.get("x-qms-route"), text: await r.text(), ms: Date.now() - t }; };
const count = {};
for (const p of SAMPLES) {
  let v, a, g;
  try {
    [a, g] = await Promise.all([get(A + p), get(G + p)]);
    if (a.status !== g.status) v = "KHÁC TRẠNG THÁI";
    else if (a.text === g.text) v = "GIỐNG HỆT";
    else { try { v = shape(JSON.parse(a.text)) === shape(JSON.parse(g.text)) ? "CÙNG CẤU TRÚC" : "KHÁC CẤU TRÚC"; } catch { v = "KHÁC (không JSON)"; } }
    if (g.via !== "gateway" && !p.startsWith("/api/catalysts/latest")) v += " (KHÔNG qua bộ chuyển đổi)";
  } catch (e) { v = "LỖI " + String(e?.message ?? e).slice(0, 80); }
  count[v] = (count[v] ?? 0) + 1;
  console.log(`${v.padEnd(26)} ${a?.status ?? "-"}/${g?.status ?? "-"}  A ${a?.ms ?? "-"}ms  GW ${g?.ms ?? "-"}ms  ${p}`);
}
console.log("\nTổng:", count);
