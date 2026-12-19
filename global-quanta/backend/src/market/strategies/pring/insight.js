// Pring Insight PI-1 (T-049, 18/12/2026, docs/pring/t049): lớp BỐI CẢNH + DỰ BÁO đặt trên engine pring/P4. Engine gốc không đổi.
// Ý chính: mô hình vừa xảy ra là bối cảnh cho mô hình đang xét (T-047/T-048).
//   1. Chuỗi sự kiện của một mã, point-in-time. Lặp lại đúng quy tắc của validate.extractEvents:
//      CONFIRMED được ghi ở ĐÚNG phiên xác nhận, lần đầu thấy cho mỗi khoá type|start|end|dir.
//      Thất bại / chạm T1 tính trên mức failLevel và T1 đã đóng băng, chỉ đọc nến ≤ t.
//   2. Bối cảnh (mô tả):
//      • bẫy giảm: tín hiệu bán CONFIRMED rồi tín hiệu mua CONFIRMED trong 1–20 phiên;
//      • giằng co hai chiều: bẫy tăng + bán xác nhận trước khi mua lại;
//      • cảnh báo bẫy tăng: tín hiệu mua đã xác nhận rồi đóng cửa dưới failLevel trước T1, trong 20 phiên.
//   3. Dự báo mô hình kế tiếp:
//      • các mô hình đang hình thành gần điểm phá vỡ (scanPatterns tại t);
//      • xác suất CONFIRMED kế tiếp trong 60 phiên theo bảng chuyển tiếp PCF-1 (forecastTable.js), có điều kiện theo số phiên đã trôi qua;
//      • kèm kỹ năng ngoài mẫu so với tỷ lệ nền.
// Nhãn: Mô tả, chưa kiểm định. Không phải tín hiệu mua / bán. Mọi số thống kê nhúng ở đây là số đo của tài liệu T-047/T-048/T-049
// trên dữ liệu đã nhìn (2022–2024), chỉ để người dùng hiểu bối cảnh.

import { eligibility, groupOf } from "./validate.js";
import { scanPatterns } from "./index.js";
import { FORECAST_TABLE } from "./forecastTable.js";
import { shapeOf } from "./insightShape.js";

export const INSIGHT_ENGINE = "pring-insight/PI-1";
export const INSIGHT = Object.freeze({
  /** Số phiên quét lùi để dựng chuỗi (bẫy giảm cần 20 + 20; giằng co cần thêm 20 cho bẫy tăng trước đó). */
  lookback: 80,
  /** Cửa sổ của bẫy giảm, bẫy tăng và giằng co (đặt trước ở T-047/T-048, không dò). */
  window: 20,
  /** Bẫy giảm "nhanh": độ trễ 1–5 phiên (chọn sau khi xem 2022–2024; giả thuyết BT-2, chưa kiểm). */
  fastLag: 5,
  /** Mô hình đang hình thành được coi là "ứng viên kế tiếp" khi cách đường phá vỡ ≤ 8%. */
  formingNearPct: 8,
  /** Chuỗi hiển thị: tối đa 12 sự kiện gần nhất. */
  chainMax: 12,
});
export const INSIGHT_LABEL = "Mô tả, chưa kiểm định";

/** Số mô tả 2022–2024 (dữ liệu đã nhìn) cho từng bối cảnh. Nguồn: docs/pring/t047/dev-out.md, docs/pring/t048/btg-out.md. */
export const INSIGHT_STATS = Object.freeze({
  bearTrap: { n: 1062, excessPct: 0.17, restPct: -1.19, pf: 0.99, note: "So với giả dược cùng độ trễ: chênh +0,7 điểm %, KTC chứa 0. Ghi trước BT-1 trên 2014–2021: KHÔNG ĐẠT (chênh +0,17 / +0,02, p 0,50)." },
  bearTrapFast: { n: 193, excessPct: 1.16, pf: 1.08, note: "Dương cả 3 năm 2022–2024, nhưng ghi trước BT-2 trên 2014–2021 KHÔNG ĐẠT (sai dấu 2014–2017, p 0,36 ở 2018–2021)." },
  whipsaw: { n: 119, excessPct: 2.26, note: "Mẫu nhỏ, 2024 âm (−2,96)." },
  bullTrap: { n: 784, afterPct: -0.04, peerPct: -0.06, note: "Giữ tiếp 20 phiên sau khi phát hiện không kém tín hiệu cùng tuổi chưa thất bại — cảnh báo để hiểu, không phải lệnh bán." },
  basePct: -0.54,
  window: "2022–2024 (đã nhìn)",
});

const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null);

/**
 * Chuỗi sự kiện Pring khung ngày của một mã tại t (chỉ dùng nến ≤ t).
 * @returns {{ confirmed: object[], derived: object[] }}
 *   confirmed: mỗi mô hình một dòng, ở phiên xác nhận;
 *   derived: BULL_TRAP / BEAR_FAILED / TARGET1, suy ra từ failLevel và T1 đã đóng băng.
 */
export function pringEventHistory(S, t, { lookback = INSIGHT.lookback, eligible = null, keepShape = false } = {}) {
  const confirmed = [], seen = new Set();
  let current = null;
  for (let d = Math.max(60, t - lookback); d <= t; d++) {
    const date = S.date[d];
    const scan = scanPatterns(S, d);
    if (d === t) current = scan;
    for (const p of scan) {
      if (p.breakout?.confirmDate !== date) continue;
      const key = `${p.type}|${p.startDate}|${p.endDate}|${p.dir}`;
      if (seen.has(key)) continue;
      seen.add(key);
      confirmed.push({
        t: d, date, key, type: p.type, label: p.label, family: p.family, group: groupOf(p.family), dir: p.dir,
        level: p.levelAtBreakout, failLevel: p.failLevel, target1: p.targets?.[0] ?? null,
        // Cùng ngưỡng với validate.extractEvents (bảng PCF-1, số thống kê): sự kiện ở phiên dưới ngưỡng thanh khoản chỉ hiện trong chuỗi.
        eligible: eligible ? Boolean(eligible[d]) : true,
        // T-060 PI-3a: hình tại phiên xác nhận (chỉ khi gọi với keepShape — cờ FEATURE_PRING_INSIGHT_V2).
        ...(keepShape ? { shape: shapeOf(p) } : {}),
      });
    }
  }
  const derived = [];
  for (const e of confirmed) {
    if (!(e.failLevel > 0) || !(e.target1 > 0)) continue;
    const bull = e.dir === "bull";
    for (let i = e.t + 1; i <= Math.min(t, e.t + INSIGHT.window); i++) {
      if (bull ? S.H[i] >= e.target1 : S.L[i] <= e.target1) { derived.push({ t: i, date: S.date[i], kind: "TARGET1", of: e.key, dir: e.dir, eligible: e.eligible }); break; }
      if (bull ? S.C[i] < e.failLevel : S.C[i] > e.failLevel) {
        derived.push({ t: i, date: S.date[i], kind: bull ? "BULL_TRAP" : "BEAR_FAILED", of: e.key, dir: e.dir, level: e.failLevel, close: S.C[i], eligible: e.eligible });
        break;
      }
    }
  }
  return { confirmed, derived, current };
}

/** Bối cảnh tại t từ chuỗi sự kiện. Mỗi mục null khi không có. */
export function pringContext(S, t, hist) {
  const W = INSIGHT.window;
  const ok = hist.confirmed.filter((e) => e.eligible !== false);
  const bulls = ok.filter((e) => e.dir === "bull"), bears = ok.filter((e) => e.dir === "bear");
  const traps = hist.derived.filter((x) => x.kind === "BULL_TRAP" && x.eligible !== false);
  const byKey = new Map(hist.confirmed.map((e) => [e.key, e]));
  const lastBull = bulls.filter((e) => t - e.t <= W).at(-1) ?? null;

  let bearTrap = null, whipsaw = null;
  if (lastBull) {
    const bear = bears.filter((b) => b.t < lastBull.t && lastBull.t - b.t <= W).at(-1) ?? null;
    if (bear) {
      const lag = lastBull.t - bear.t;
      bearTrap = {
        date: lastBull.date, daysAgo: t - lastBull.t, lag, fast: lag <= INSIGHT.fastLag,
        sell: { date: bear.date, label: bear.label }, buy: { date: lastBull.date, label: lastBull.label, level: r2(lastBull.level) },
        stats: lag <= INSIGHT.fastLag ? INSIGHT_STATS.bearTrapFast : INSIGHT_STATS.bearTrap,
      };
      const trap = traps.filter((x) => x.t < lastBull.t && lastBull.t - x.t <= W).at(-1) ?? null;
      if (trap) {
        whipsaw = {
          date: lastBull.date, daysAgo: t - lastBull.t,
          // Định nghĩa T-048: bẫy tăng trong 20 phiên trước tín hiệu mua (không bắt buộc trước tín hiệu bán) -> sắp theo ngày.
          steps: [
            { kind: "BULL_TRAP", date: trap.date, label: byKey.get(trap.of)?.label ?? null },
            { kind: "BEAR_CONFIRMED", date: bear.date, label: bear.label },
            { kind: "BULL_CONFIRMED", date: lastBull.date, label: lastBull.label },
          ].sort((a, b) => a.date.localeCompare(b.date)),
          stats: INSIGHT_STATS.whipsaw,
        };
      }
    }
  }

  const trap = traps.filter((x) => t - x.t <= W).at(-1) ?? null;
  let bullTrap = null;
  if (trap) {
    const src = byKey.get(trap.of);
    bullTrap = {
      date: trap.date, daysAgo: t - trap.t, label: src?.label ?? null, confirmDate: src?.date ?? null,
      failLevel: r2(trap.level), breakoutLevel: r2(src?.level), closeNow: r2(S.C[t]),
      belowFailPct: r2((S.C[t] / trap.level - 1) * 100),
      recovered: src?.level > 0 ? S.C[t] > src.level : false,
      stats: INSIGHT_STATS.bullTrap,
    };
  }

  const chain = [
    ...hist.confirmed.map((e) => ({ date: e.date, kind: e.dir === "bull" ? "BULL_CONFIRMED" : "BEAR_CONFIRMED", label: e.label, group: e.group, price: r2(e.level), eligible: e.eligible !== false })),
    ...hist.derived.map((x) => ({ date: x.date, kind: x.kind, label: byKey.get(x.of)?.label ?? null, group: byKey.get(x.of)?.group ?? null, price: r2(x.level ?? null), eligible: x.eligible !== false })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(-INSIGHT.chainMax);

  return { bearTrap, whipsaw, bullTrap, chain };
}

/**
 * Xác suất CONFIRMED kế tiếp trong (k, H] phiên, với điều kiện chưa có sự kiện trong (0, k].
 * Đã làm trơn về tỷ lệ nền (Dirichlet, trọng số `smoothing`).
 */
export function transitionProbs(from, k, table = FORECAST_TABLE) {
  const T = table.from?.[from];
  if (!T || !(k >= 0) || k >= table.horizon) return null;
  const cats = table.categories, kb = Math.floor(k / table.bin), M = table.smoothing, pi = table.marginal;
  // Ô kb đã trôi qua một phần (k không chia hết cho bin): bỏ phần lẻ f của ô đó, giả định sự kiện rải đều trong ô.
  const f = (k - kb * table.bin) / table.bin;
  let early = 0;
  for (const c of cats) { for (let b = 0; b < kb; b++) early += T.next[c][b]; if (kb < T.next[c].length) early += f * T.next[c][kb]; }
  const N = T.n - early;
  const p = {};
  for (const c of cats) p[c] = (T.next[c].slice(kb).reduce((s, x) => s + x, 0) - (kb < T.next[c].length ? f * T.next[c][kb] : 0) + M * pi[c]) / (N + M);
  p.none = (T.none + M * pi.none) / (N + M);
  return { p, n: N };
}

/** Dự báo mô hình kế tiếp tại t. `current` = kết quả scanPatterns(S, t), truyền vào để không quét lại. */
export function pringForecast(S, t, hist, current, table = FORECAST_TABLE) {
  const forming = current
    .filter((p) => p.state === "FORMING" && Math.abs(p.distancePct) <= INSIGHT.formingNearPct)
    .map((p) => ({ label: p.label, type: p.type, dir: p.dir, group: groupOf(p.family), levelNow: r2(p.levelNow), distancePct: r2(p.distancePct), apexBarsAhead: p.apexBarsAhead ?? null, startDate: p.startDate, endDate: p.endDate }))
    .sort((a, b) => Math.abs(a.distancePct) - Math.abs(b.distancePct));

  const last = hist.confirmed.filter((e) => e.group && e.eligible !== false).at(-1) ?? null;
  let next = null;
  if (last && t - last.t < table.horizon) {
    const from = `${last.dir}:${last.group}`, k = t - last.t;
    const tp = transitionProbs(from, k, table);
    if (tp) {
      const cats = table.categories.map((c) => ({ cat: c, dir: c.split(":")[0], group: c.split(":")[1], p: r4(tp.p[c]), base: r4(table.marginal[c]) }))
        .sort((a, b) => b.p - a.p);
      const sum = (d) => cats.filter((c) => c.dir === d).reduce((s, c) => s + c.p, 0);
      const baseSum = (d) => table.categories.filter((c) => c.startsWith(d)).reduce((s, c) => s + table.marginal[c], 0);
      next = {
        from: { cat: from, date: last.date, label: last.label, barsAgo: k },
        horizonLeft: table.horizon - k, sample: tp.n,
        pBull: r4(sum("bull")), pBear: r4(sum("bear")), pNone: r4(tp.p.none),
        baseBull: r4(baseSum("bull")), baseBear: r4(baseSum("bear")), baseNone: r4(table.marginal.none),
        top: cats.slice(0, 4),
      };
    }
  }
  return {
    forming, next,
    model: { engine: table.engine, horizon: table.horizon, dataTo: table.dataTo, n: table.n, skill: table.skill, label: table.label },
  };
}

/**
 * Pring Insight cho một mã tại phiên cuối của S.
 * @param S chuỗi đã preparePattern
 */
export function buildPringInsight(S, { table = FORECAST_TABLE, eligible = null, geometry = null } = {}) {
  const t = S.n - 1;
  if (t < 60) return null;
  const hist = pringEventHistory(S, t, { eligible, keepShape: Boolean(geometry) });
  const current = hist.current ?? scanPatterns(S, t); // dùng lại lần quét tại t
  return {
    engine: INSIGHT_ENGINE, label: INSIGHT_LABEL, dataAsOf: S.date[t],
    eligibleNow: eligible ? Boolean(eligible[t]) : null,
    context: pringContext(S, t, hist),
    forecast: pringForecast(S, t, hist, current, table),
    baseline: { excessPct: INSIGHT_STATS.basePct, window: INSIGHT_STATS.window },
    // T-060 PI-3a: chỉ khi truyền hàm geometry (insightTask, cờ FEATURE_PRING_INSIGHT_V2). Không truyền -> y như PI-1.
    ...(geometry ? { geometry: geometry(S, t, hist, current) } : {}),
  };
}
