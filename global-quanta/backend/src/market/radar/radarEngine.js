// Radar dẫn dắt ngành A-r1 — engine thuần (docs/radar-a/00_DAC_TA.md §3). Đầu vào = dữ liệu prepareAlpha (cùng chuỗi, cùng lịch,
// cùng ngành với Top 20 M1). Mọi giá trị tại ngày lịch ce chỉ dùng dữ liệu ≤ ce.
import { RA, ROLE } from "./radarDefs.js";
import { fundamentalFactors } from "../alpha/factors.js";

const ln = Math.log;
const fin = Number.isFinite;
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const r1 = (x) => (fin(x) ? Math.round(x * 10) / 10 : null);
const r4 = (x) => (fin(x) ? Math.round(x * 1e4) / 1e4 : null);

/** Phân vị 0–100 (hạng trung bình khi bằng nhau): Q = 100·(hạng − 0,5)/n. Giá trị không hữu hạn -> NaN. */
export function quantiles(values) {
  const out = new Float64Array(values.length).fill(NaN);
  const idx = []; for (let i = 0; i < values.length; i++) if (fin(values[i])) idx.push(i);
  idx.sort((a, b) => values[a] - values[b]);
  const n = idx.length;
  for (let t = 0; t < n;) {
    let u = t; while (u + 1 < n && values[idx[u + 1]] === values[idx[t]]) u++;
    const q = (100 * ((t + u) / 2 + 0.5)) / n;
    for (let v = t; v <= u; v++) out[idx[v]] = q;
    t = u + 1;
  }
  return out;
}

const retH = (it, e, h) => (e - h >= 0 && it.c[e - h] > 0 ? ln(it.c[e] / it.c[e - h]) : NaN);
const maAt = (c, e, n) => { if (e < n - 1) return NaN; let s = 0; for (let i = e - n + 1; i <= e; i++) s += c[i]; return s / n; };
const sum = (a, from, to) => { let s = 0; for (let i = Math.max(0, from); i <= to; i++) s += a[i]; return s; };

/** Universe tại ce: cùng điều kiện M1 (≥ 252 phiên, GTGD TB60 ≥ 5 tỷ). */
export function universeAt(data, ce) {
  const out = [];
  for (const it of data.items) {
    const e = it.pos.get(ce);
    if (e == null || e < RA.minHistory) continue;
    const avg60 = sum(it.val, e - 59, e) / 60;
    if (avg60 >= RA.minValue60) out.push({ it, e, avg60 });
  }
  return out;
}

function trendScore(c, e) {
  const m50 = maAt(c, e, 50), m150 = maAt(c, e, 150), m200 = maAt(c, e, 200);
  let b = 0; for (let i = e - 220; i < e - 20; i++) b += c[i];
  const m200b = b / 200;
  return (c[e] > m150) + (c[e] > m200) + (m150 > m200) + (m200 > m200b) + (m50 > m150) + (c[e] > m50);
}

/** RSex20 của từng thành viên (thành phần cố định) tại ngày lịch cj; ngành < 3 mã -> so VN-Index. */
function rsexAt(members, cj, vni20) {
  const r = members.map((m) => { const e = m.it.pos.get(cj); return e == null ? NaN : retH(m.it, e, RA.rsShort); });
  const ok = r.filter(fin), s = ok.reduce((a, x) => a + x, 0), n = ok.length;
  return r.map((x) => (!fin(x) ? NaN : members.length < 3 || n < 2 ? x - vni20 : x - (s - x) / (n - 1)));
}

/**
 * Tính Radar A tại ngày lịch ce.
 * @param {object} data  prepareAlpha(...)
 * @param {number} ce
 * @param {{ impactOf?: Map<string, {weight:number, rank:number, i1:number|null, i5:number|null, i20:number|null}>, withFund?: boolean }} [opt]
 */
export const TIER_LABEL = Object.freeze({ L: "Lớn", M: "Vừa", S: "Nhỏ" });

/** Nhãn đọc RS ngành bình quân đều × theo vốn hoá (mô tả). */
export function sectorRead(rsEw, rsCw) {
  if (!fin(rsEw) || !fin(rsCw)) return null;
  if (rsEw > 0 && rsCw > 0) return "Rộng";
  if (rsCw > 0) return "Trụ kéo";
  if (rsEw > 0) return "Mã nhỏ dẫn, trụ đè";
  return "Yếu";
}

export function computeRadar(data, ce, { impactOf = null, withFund = true, shares = null } = {}) {
  const { cal } = data;
  const U = universeAt(data, ce);
  const vni = (h) => (ce - h >= 0 ? ln(cal.closes[ce] / cal.closes[ce - h]) : NaN);
  const vni20 = vni(RA.rsShort), vni63 = vni(RA.rsLong);
  for (const u of U) {
    const { it, e } = u;
    u.r20 = retH(it, e, RA.rsShort); u.r63 = retH(it, e, RA.rsLong);
    u.above = it.c[e] > maAt(it.c, e, RA.ma);
    const e0 = e - RA.breadthLag; u.aboveLag = e0 >= RA.ma - 1 ? it.c[e0] > maAt(it.c, e0, RA.ma) : null;
    u.val20 = sum(it.val, e - 19, e);
  }
  // ---- tầng ngành
  const bySec = new Map();
  for (const u of U) { const k = u.it.sector ?? null; if (!bySec.has(k)) bySec.set(k, []); bySec.get(k).push(u); }
  const sectors = [];
  for (const [code, mem] of bySec) {
    const s = { code, n: mem.length, thin: code == null || mem.length < RA.sectorMin };
    s.rs20 = mean(mem.map((m) => m.r20).filter(fin)) - vni20;
    s.rs63 = mean(mem.map((m) => m.r63).filter(fin)) - vni63;
    s.b50 = (100 * mem.filter((m) => m.above).length) / mem.length;
    const lag = mem.filter((m) => m.aboveLag != null);
    s.dB = lag.length ? s.b50 - (100 * lag.filter((m) => m.aboveLag).length) / lag.length : NaN;
    const rest = [...mem].sort((a, b) => b.val20 - a.val20).slice(RA.topDrop);
    s.rs20ex = rest.length >= RA.sectorAfterTop3Min ? mean(rest.map((m) => m.r20).filter(fin)) - vni20 : NaN;
    s.gap = s.rs20 - s.rs20ex;
    s.members = mem;
    sectors.push(s);
  }
  const ranked = sectors.filter((s) => !s.thin);
  const qa = (f) => quantiles(ranked.map(f));
  const [q20, q63, qb, qdb, qd] = [qa((s) => s.rs20), qa((s) => s.rs63), qa((s) => s.b50), qa((s) => s.dB), qa((s) => s.rs20ex)];
  const nz = (x) => (fin(x) ? x : 50);
  ranked.forEach((s, i) => {
    s.M = (nz(q20[i]) + nz(q63[i])) / 2; s.B = (nz(qb[i]) + nz(qdb[i])) / 2; s.D = nz(qd[i]);
    s.S = (s.M + s.B + s.D) / 3;
  });
  for (const s of sectors) if (s.thin) { s.M = s.B = s.D = null; s.S = 50; }
  const secOf = new Map(sectors.map((s) => [s.code, s]));

  // ---- tầng mã
  for (const s of sectors) {
    const mem = s.members;
    const own = mem.map((m) => [m.r20, m.r63]);
    const ok20 = own.filter((x) => fin(x[0])), ok63 = own.filter((x) => fin(x[1]));
    const s20 = ok20.reduce((a, x) => a + x[0], 0), s63 = ok63.reduce((a, x) => a + x[1], 0);
    const vsIndex = mem.length < 3;
    mem.forEach((m) => {
      m.rsex20 = !fin(m.r20) ? NaN : vsIndex || ok20.length < 2 ? m.r20 - vni20 : m.r20 - (s20 - m.r20) / (ok20.length - 1);
      m.rsex63 = !fin(m.r63) ? NaN : vsIndex || ok63.length < 2 ? m.r63 - vni63 : m.r63 - (s63 - m.r63) / (ok63.length - 1);
    });
  }
  const qx20 = quantiles(U.map((u) => u.rsex20)), qx63 = quantiles(U.map((u) => u.rsex63));
  U.forEach((u, i) => { u.L = (nz(qx20[i]) + nz(qx63[i])) / 2; u.persistDays = 0; });
  // PERSIST: 20 phiên gần nhất, thành phần cố định tại ce
  const idxOf = new Map(U.map((u, i) => [u, i]));
  for (let j = 0; j < RA.persistWin; j++) {
    const cj = ce - j; if (cj < 0) break;
    const vj = cj - RA.rsShort >= 0 ? ln(cal.closes[cj] / cal.closes[cj - RA.rsShort]) : NaN;
    const wide = [], wideVals = [];
    for (const s of sectors) {
      const vals = rsexAt(s.members, cj, vj);
      if (s.members.length >= RA.persistSectorMin && s.code != null) {
        const q = quantiles(vals);
        s.members.forEach((m, k) => { if (j === 0) m.qIn = q[k]; if (q[k] >= RA.persistQ) m.persistDays++; });
      } else { s.members.forEach((m, k) => { wide.push(m); wideVals.push(vals[k]); }); }
    }
    if (wide.length) {
      // ngành < 4 mã: xếp hạng trên toàn universe (RSex20 của mọi mã tại cj)
      const all = U.map((u) => { const e = u.it.pos.get(cj); return e == null ? NaN : retH(u.it, e, RA.rsShort) - vj; });
      const qall = quantiles(all);
      wide.forEach((m) => { const q = qall[idxOf.get(m)]; if (j === 0) m.qIn = q; if (q >= RA.persistQ) m.persistDays++; });
    }
  }
  // Xác nhận + chống chịu
  const resRaw = U.map((u) => {
    const { it } = u; let s = 0, k = 0;
    for (let cj = ce - RA.resWin + 1; cj <= ce; cj++) {
      const m = cal.mktRet[cj]; if (!(m < 0)) continue;
      const e = it.pos.get(cj); if (e == null || !fin(it.ret[e])) continue;
      s += it.ret[e] - m; k++;
    }
    return k >= RA.resMinDown ? s / k : NaN;
  });
  const qr = quantiles(resRaw);
  const date = cal.dates[ce];
  U.forEach((u, i) => {
    const { it, e } = u;
    u.P = (100 * u.persistDays) / RA.persistWin;
    u.trend = trendScore(it.c, e);
    let up = 0, mv = 0; for (let k = e - RA.upWin + 1; k <= e; k++) { if (it.c[k] > it.c[k - 1]) up += it.val[k]; if (it.c[k] !== it.c[k - 1]) mv += it.val[k]; }
    u.U = mv > 0 ? (100 * up) / mv : 50;
    u.C = ((100 * u.trend) / 6 + u.U) / 2;
    u.resRaw = resRaw[i]; u.R = nz(qr[i]);
    u.stock = (u.L + u.P + u.C + u.R) / 4;
    const s = secOf.get(u.it.sector ?? null);
    u.S = s?.S ?? 50;
    u.A0 = u.stock; u.A1 = RA.wStock * u.stock + RA.wSector * u.S;
    if (withFund) {
      let fs = 0, fk = 0; for (let k = e - 19; k <= e; k++) if (fin(it.foreign[k])) { fs += it.foreign[k]; fk++; }
      u.foreign20 = fk >= 15 ? fs / (u.avg60 * 20) : NaN;
      u.npAccel = fundamentalFactors(it.fund, date, it.mcap[e]).npAccel;
    }
  });
  // ---- vốn hoá (MÔ TẢ, không vào A1/A0): VNDirect MARKETCAP tại phiên (it.mcap), thiếu -> số CP × giá; nhóm 1/3 theo thời điểm
  for (const u of U) { const m = u.it.mcap?.[u.e]; const n = shares?.get(u.it.ticker); u.cap = fin(m) && m > 0 ? m : n > 0 ? n * u.it.c[u.e] : NaN; }
  const capped = U.filter((u) => fin(u.cap)).sort((a, b) => b.cap - a.cap || a.it.ticker.localeCompare(b.it.ticker));
  capped.forEach((u, i) => { u.capRank = i + 1; u.tier = i < capped.length / 3 ? "L" : i < (2 * capped.length) / 3 ? "M" : "S"; });
  for (const t of ["L", "M", "S"]) {
    const g = capped.filter((u) => u.tier === t);
    const x20 = g.map((u) => u.rsex20).filter(fin), m = mean(x20), sd = Math.sqrt(mean(x20.map((v) => (v - m) ** 2)));
    const q20 = quantiles(g.map((u) => u.rsex20)), q63 = quantiles(g.map((u) => u.rsex63));
    g.forEach((u, i) => { u.rsz20 = sd > 0 && fin(u.rsex20) ? u.rsex20 / sd : NaN; u.qTier = (nz(q20[i]) + nz(q63[i])) / 2; });
    [...g].sort((a, b) => b.qTier - a.qTier || a.it.ticker.localeCompare(b.it.ticker)).forEach((u, i) => { u.tierRank = i + 1; u.tierN = g.length; });
  }
  for (const s of sectors) {
    const mem = s.members.filter((m) => fin(m.cap));
    const tot = mem.reduce((a, m) => a + m.cap, 0);
    const cw = (k, v) => (tot > 0 && mem.length ? mem.filter((m) => fin(m[k])).reduce((a, m) => a + m.cap * m[k], 0) / mem.filter((m) => fin(m[k])).reduce((a, m) => a + m.cap, 0) - v : NaN);
    s.rs20cw = cw("r20", vni20); s.rs63cw = cw("r63", vni63);
    s.read = s.thin ? null : sectorRead(s.rs20, s.rs20cw);
    // ai kéo ngành: đóng góp (điểm %) của mã vào RS20 theo vốn hoá = tỷ trọng × (r20 − VN-Index)
    const contrib = tot > 0 ? mem.filter((m) => fin(m.r20)).map((m) => [m.it.ticker, (m.cap / tot) * (m.r20 - vni20)]) : [];
    contrib.sort((a, b) => b[1] - a[1]);
    s.pullUp = contrib.filter((x) => x[1] > 0).slice(0, 2).map(([t, v]) => [t, r4(v)]);
    s.pullDown = contrib.filter((x) => x[1] < 0).slice(-2).reverse().map(([t, v]) => [t, r4(v)]);
    s.capShare = tot;
  }
  const capAll = sectors.reduce((a, s) => a + s.capShare, 0);
  // ---- hạng nội ngành, vai trò, cảnh báo
  for (const s of sectors) {
    const ord = [...s.members].sort((a, b) => b.A1 - a.A1);
    ord.forEach((m, k) => { m.rankIn = k + 1; m.nIn = ord.length; });
  }
  const rows = U.map((u) => {
    const s = secOf.get(u.it.sector ?? null), imp = impactOf?.get(u.it.ticker) ?? null;
    const leader = u.qIn >= RA.leaderQ && u.P >= RA.leaderPersist;
    const pillar = imp != null && imp.rank <= RA.pillarTop;
    const roles = [];
    if (leader) roles.push(pillar ? ROLE.PILLAR_LEADER : ROLE.LEADER); else if (pillar) roles.push(ROLE.PILLAR);
    if (pillar && fin(imp.i5) && imp.i5 < 0) roles.push(ROLE.PILLAR_DRAG);
    if (pillar && fin(imp.i5) && imp.i5 > 0 && s && s.b50 < RA.narrowBreadth) roles.push(ROLE.NARROW_PULL);
    const warns = [];
    if (fin(u.foreign20) && u.foreign20 < 0) warns.push({ k: "foreign", text: `Khối ngoại bán ròng 20 phiên (${(u.foreign20 * 100).toFixed(1)}% GTGD)` });
    if (fin(u.npAccel) && u.npAccel < 0) warns.push({ k: "npAccel", text: "LNST quý gần nhất giảm tốc so với quý trước" });
    if (s && fin(s.dB) && s.dB < 0) warns.push({ k: "breadth", text: `Độ rộng ngành giảm ${Math.abs(s.dB).toFixed(0)} điểm trong 20 phiên` });
    if (u.U < 50) warns.push({ k: "volume", text: `GTGD phiên tăng chỉ ${u.U.toFixed(0)}% tổng GTGD 20 phiên` });
    if (s && fin(s.gap) && s.gap > 0.05) warns.push({ k: "narrow", text: "Ngành tăng chủ yếu nhờ 3 mã GTGD lớn nhất" });
    return {
      ticker: u.it.ticker, sector: u.it.sector ?? null, avgValue60: Math.round(u.avg60),
      A1: r1(u.A1), A0: r1(u.A0), stock: r1(u.stock), S: r1(u.S), L: r1(u.L), P: r1(u.P), C: r1(u.C), R: r1(u.R),
      qIn: r1(u.qIn), rankIn: u.rankIn, nIn: u.nIn, trend: u.trend, U: r1(u.U),
      rsex20: r4(u.rsex20), rsex63: r4(u.rsex63), r20: r4(u.r20), resRaw: r4(u.resRaw),
      foreign20: r4(u.foreign20), npAccel: r4(u.npAccel),
      impact: imp ? { weight: r4(imp.weight), rank: imp.rank, i1: r4(imp.i1), i5: r4(imp.i5), i20: r4(imp.i20) } : null,
      leader, pillar, roles, warns,
      cap: fin(u.cap) ? Math.round(u.cap / 1e9) : null, capRank: u.capRank ?? null, tier: u.tier ? TIER_LABEL[u.tier] : null,
      rsz20: fin(u.rsz20) ? Math.round(u.rsz20 * 100) / 100 : null, qTier: fin(u.qTier) ? r1(u.qTier) : null, tierRank: u.tierRank ?? null, tierN: u.tierN ?? null,
    };
  }).sort((a, b) => b.A1 - a.A1 || a.ticker.localeCompare(b.ticker));
  rows.forEach((r, i) => { r.rank = i + 1; });
  // ---- bối cảnh
  const c = cal.closes, m50 = maAt(c, ce, 50), m200 = maAt(c, ce, 200);
  const breadth = U.length ? (100 * U.filter((u) => u.above).length) / U.length : NaN;
  const regime = !fin(m200) ? null : c[ce] < m200 || breadth < RA.regimeWeakBreadth ? "YẾU" : c[ce] > m50 && m50 > m200 && breadth >= RA.regimeUpBreadth ? "TĂNG" : "TÍCH LUỸ";
  const divergence = vni20 - mean(U.map((u) => u.r20).filter(fin));
  return {
    date, n: U.length,
    context: { regime, breadth: r1(breadth), divergence20: r4(divergence), vni20: r4(vni20) },
    sectors: sectors.map((s) => ({ code: s.code, n: s.n, thin: s.thin, S: r1(s.S), M: r1(s.M), B: r1(s.B), D: r1(s.D), rs20: r4(s.rs20), rs63: r4(s.rs63), b50: r1(s.b50), dB: r1(s.dB), rs20ex: r4(s.rs20ex), gap: r4(s.gap),
      rs20cw: r4(s.rs20cw), rs63cw: r4(s.rs63cw), read: s.read, pullUp: s.pullUp, pullDown: s.pullDown, capWeight: capAll > 0 ? r4(s.capShare / capAll) : null }))
      .sort((a, b) => (b.S ?? 0) - (a.S ?? 0) || String(a.code).localeCompare(String(b.code))),
    rows,
  };
}

/**
 * Quyền số + đóng góp điểm VN-Index (mã HOSE) từ chuỗi đã điều chỉnh: c_i,h = I_{t−h} · N_i (P_t − P̃_{t−h}) / Σ_j N_j P̃_{t−h,j}.
 * Σ c_i,h = I_{t−h}·(vốn hoá_t / vốn hoá_{t−h} − 1) ≈ biến động VN-Index (số cổ phiếu hiện tại cho mọi h).
 */
export function impactMap(data, ce, { shares, hose }) {
  const out = new Map();
  const list = [];
  for (const it of data.items) {
    if (!hose.has(it.ticker)) continue;
    const n = shares.get(it.ticker), e = it.pos.get(ce);
    if (!(n > 0) || e == null) continue;
    list.push({ it, n, e });
  }
  const cap = list.reduce((s, x) => s + x.n * x.it.c[x.e], 0);
  if (!(cap > 0)) return out;
  const contrib = (h) => {
    const cj = ce - h; if (cj < 0) return new Map();
    let den = 0; const px = new Map();
    for (const x of list) { const e0 = x.it.pos.get(cj); if (e0 == null) continue; px.set(x, x.it.c[e0]); den += x.n * x.it.c[e0]; }
    const I0 = data.cal.closes[cj];
    return new Map([...px].map(([x, p0]) => [x.it.ticker, den > 0 ? (I0 * x.n * (x.it.c[x.e] - p0)) / den : NaN]));
  };
  const [c1, c5, c20] = [contrib(1), contrib(5), contrib(20)];
  const ordered = [...list].sort((a, b) => b.n * b.it.c[b.e] - a.n * a.it.c[a.e]);
  ordered.forEach((x, k) => out.set(x.it.ticker, { weight: (x.n * x.it.c[x.e]) / cap, rank: k + 1, i1: c1.get(x.it.ticker) ?? null, i5: c5.get(x.it.ticker) ?? null, i20: c20.get(x.it.ticker) ?? null }));
  return out;
}
