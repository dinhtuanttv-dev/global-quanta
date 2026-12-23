import { auditNumbers as v1 } from "../../backend/src/market/catalystChat/numberAudit.js";
import { auditNumbers as v2 } from "../../backend/src/market/catalystChat/numberAudit2.js";
const big = { rows: Array.from({ length: 300 }, (_, i) => ({ ticker: `M${String(i).padStart(2, "0")}X`, v: Math.round((10 + i * 0.29) * 100) / 100 })) };
const cases = [
  ["dấu: 'HPG giảm -5,3%' khi nguồn +5,3", "HPG giảm -5,3% trong phiên.", [{ ticker: "HPG", changePct: 5.3 }]],
  ["số nhỏ: '9 mã tăng trần' khi nguồn 3", "Hôm nay có 9 mã tăng trần.", [{ ceilings: 3, advances: 132 }]],
  ["nguồn lớn: bịa 47,2 trong 300 số", "Chỉ số đạt 47,2 điểm.", [big]],
  ["đúng: 'HPG tăng 5,3%' (phải qua)", "HPG tăng 5,3% trong phiên.", [{ ticker: "HPG", changePct: 5.3 }]],
  ["đúng: '3 mã tăng trần' (phải qua)", "Hôm nay có 3 mã tăng trần.", [{ ceilings: 3, advances: 132 }]],
];
for (const [name, t, s] of cases) console.log(name.padEnd(42), "v1 chặn:", v1(t, s).length > 0, " v2 chặn:", v2(t, s).length > 0);
