// Bảng dữ liệu nén cho Nhóm cổ phiếu: market_daily đọc TỪNG NGÀY, gộp vào mảng kiểu số (mã × phiên), không giữ object dòng.
// Ô thiếu = NaN (số) / 0 (cờ, sàn). Bố cục: chỉ số ô = s * T + t.
import { EXCHANGE_CODE } from "./groupDefs.js";

const FIELDS = ["close", "adj", "value", "deal", "fnet", "room", "ceilP", "floorP"];
const fin = (x) => typeof x === "number" && Number.isFinite(x);

export function createPanelBuilder(dates, { capacity = 2048 } = {}) {
  const T = dates.length, tOf = new Map(dates.map((d, i) => [d, i]));
  const symbols = [], idx = new Map();
  let cap = Math.max(1, capacity);
  const alloc = (n) => {
    const a = {};
    for (const f of FIELDS) a[f] = new Float32Array(n * T).fill(NaN);
    a.exch = new Uint8Array(n * T);
    return a;
  };
  let A = alloc(cap);
  const grow = () => {
    const next = alloc(cap * 2);
    for (const f of [...FIELDS, "exch"]) next[f].set(A[f]);
    A = next; cap *= 2;
  };
  const sIdx = (sym) => {
    let s = idx.get(sym);
    if (s === undefined) { s = symbols.length; if (s >= cap) grow(); symbols.push(sym); idx.set(sym, s); }
    return s;
  };
  return {
    add(date, rows) {
      const t = tOf.get(date);
      if (t === undefined) return 0;
      let n = 0;
      for (const r of rows) {
        if (!r?.symbol || !fin(r.close) || r.close <= 0) continue;
        const k = sIdx(r.symbol) * T + t;
        A.close[k] = r.close;
        A.adj[k] = fin(r.closeAdj) && r.closeAdj > 0 ? r.closeAdj : r.close;
        A.value[k] = fin(r.value) ? r.value / 1e9 : NaN;
        A.deal[k] = fin(r.dealValue) ? r.dealValue / 1e9 : 0;
        A.fnet[k] = fin(r.foreignBuyVal) || fin(r.foreignSellVal) ? ((r.foreignBuyVal ?? 0) - (r.foreignSellVal ?? 0)) / 1e9 : NaN;
        A.room[k] = fin(r.foreignRoom) ? r.foreignRoom : NaN;
        A.ceilP[k] = fin(r.ceiling) ? r.ceiling : NaN;
        A.floorP[k] = fin(r.floor) ? r.floor : NaN;
        A.exch[k] = EXCHANGE_CODE[String(r.exchange ?? "").toUpperCase()] ?? 0;
        n++;
      }
      return n;
    },
    finalize() {
      const N = symbols.length, out = { dates: [...dates], T, N, symbols, idx };
      for (const f of [...FIELDS, "exch"]) out[f] = A[f].subarray(0, N * T);
      // Tổng tích luỹ adj để tính MA nhanh (chỉ đếm ô có giá).
      out.cum = new Float64Array(N * (T + 1)); out.cnt = new Uint16Array(N * (T + 1));
      for (let s = 0; s < N; s++) {
        let sum = 0, c = 0; const b = s * (T + 1);
        for (let t = 0; t < T; t++) { const v = out.adj[s * T + t]; if (v > 0) { sum += v; c++; } out.cum[b + t + 1] = sum; out.cnt[b + t + 1] = c; }
      }
      return out;
    },
  };
}

/** Trung bình adj trong [t−n+1, t]; thiếu ô nào trong cửa sổ -> NaN. */
export function maAt(P, s, t, n) {
  if (t + 1 < n) return NaN;
  const b = s * (P.T + 1), c = P.cnt[b + t + 1] - P.cnt[b + t + 1 - n];
  return c === n ? (P.cum[b + t + 1] - P.cum[b + t + 1 - n]) / n : NaN;
}
/** Số phiên có giá tới t. */
export const historyAt = (P, s, t) => P.cnt[s * (P.T + 1) + t + 1];

/** Trung vị một mảng số (bỏ NaN); rỗng -> NaN. */
export function median(xs) {
  const a = xs.filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return NaN;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
