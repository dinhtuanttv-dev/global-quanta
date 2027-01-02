// Pring Insight v2 PI-3a (T-060): rút gọn một mô hình của scanPatterns thành dạng vẽ được. Tệp riêng, không import gì (tránh vòng import với insight.js).
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);

/** Rút gọn một mô hình của scanPatterns thành dạng vẽ được (khớp PringScenePattern của frontend + trường mở rộng). */
export function shapeOf(p) {
  return {
    type: p.type, label: p.label, dir: p.dir, role: p.role ?? null, stateLabel: p.stateLabel, state: p.state,
    family: p.family ?? null, bidirectional: Boolean(p.bidirectional), // T-066 PR2: nhãn "chưa rõ hướng" và họ cho bộ đối chiếu
    startDate: p.startDate, endDate: p.endDate,
    points: (p.points ?? []).map((x) => ({ name: x.name, date: x.date, price: r2(x.price), ...(typeof x.touch === "boolean" ? { touch: x.touch } : {}) })),
    lines: (p.lines ?? []).map((l) => ({ name: l.name, p0: r2(l.p0), p1: r2(l.p1), d0: l.d0, d1: l.d1 })),
    // T-063 PR2: thêm ngày xác nhận (vạch "Xác nhận"), mục tiêu 3×, đỉnh tam giác, đường cong — để vẽ đầy đủ như Bộ lọc.
    breakout: p.breakout ? { date: p.breakout.date, price: r2(p.breakout.price), confirmDate: p.breakout.confirmDate ?? null } : null,
    failLevel: r2(p.failLevel), targets: (p.targets ?? []).slice(0, 3).map(r2),
    apexDate: p.apexDate ?? null,
    curve: p.curve && p.curve.startDate ? { startDate: p.curve.startDate, N: p.curve.N, c0: p.curve.c0, b1: p.curve.b1, q: p.curve.q } : null,
    levelNow: r2(p.levelNow), distancePct: r2(p.distancePct), apexBarsAhead: p.apexBarsAhead ?? null,
    invalidation: r2(p.invalidation ?? p.opposite),
  };
}
