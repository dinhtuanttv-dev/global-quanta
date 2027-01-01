// Independent daily detectors. Raw adjusted prices only. No sketch score
// or future returns participate in a rule decision.
export const catalog = [
  ["inverse", "Vai đầu vai ngược", 63, "Ba đáy, đầu thấp hơn vai ≥3%, hai vai lệch ≤5%."],
  ["double", "Hai đáy", 63, "Hai đáy lệch ≤3%, hồi giữa ≥6%."],
  ["triple", "Ba đáy", 84, "Ba đáy lệch ≤3,5%, hai lần hồi ≥8%."],
  ["bigW", "W rộng", 126, "Hai đáy lệch ≤5%, cách ≥40 phiên, hồi ≥20%."],
  ["vcp", "VCP", 84, "Xu hướng lên, ba đáy cao dần, ba nhịp giảm thu hẹp."],
  ["cup", "Cốc tay cầm", 84, "Cốc chữ U ≥35 phiên, sâu 12–40%, tay cầm nông."],
  ["flag", "Cờ tăng", 42, "Tăng ≥25%, sau đó điều chỉnh hẹp ≤12% gần đỉnh."],
  ["breakout", "Vượt kháng cự", 63, "Ba lần thử cản, vừa vượt hoặc cách phía dưới ≤5%."],
  ["low", "Nến tăng tại đáy", 20, "Nhấn chìm tăng hoặc sao mai tại đáy 20 phiên."],
  ["round", "Đáy tròn", 126, "Đáy chữ U, giảm rồi hồi dần qua 6 nhóm phiên."],
  ["shoulders", "Vai đầu vai", 63, "Ba đỉnh, đầu cao hơn vai ≥3%, hai vai lệch ≤5%."],
  ["top", "Hai đỉnh", 63, "Hai đỉnh lệch ≤3%, giảm giữa ≥6%."],
  ["threeTop", "Ba đỉnh", 84, "Ba đỉnh lệch ≤3,5%, hai lần giảm ≥8%."],
  ["bigM", "M rộng", 126, "Hai đỉnh lệch ≤5%, cách ≥40 phiên, giảm ≥20%."],
  ["high", "Nến giảm tại đỉnh", 20, "Nhấn chìm giảm hoặc sao hôm tại đỉnh 20 phiên."],
].map(([id, name, n, description], i) => ({ id, name, n, description, bear: i >= 10 }));
const min = (a) => Math.min(...a),
  max = (a) => Math.max(...a),
  mean = (a) => a.reduce((v, x) => v + x, 0) / a.length;
const pct = (x) => (x * 100).toFixed(2) + "%";
function turns(a, sign) {
  const out = [];
  for (let i = 2; i < a.length - 2; i++) {
    const v = a[i] * sign;
    if (v >= a[i - 1] * sign || v >= a[i - 2] * sign || v > a[i + 1] * sign || v > a[i + 2] * sign) continue;
    const last = out.at(-1);
    if (last != null && i - last < 5) {
      if (v < a[last] * sign) out[out.length - 1] = i;
    } else out.push(i);
  }
  return out;
}
function rounded(a) {
  const b = Array.from({ length: 6 }, (_, k) =>
    mean(a.slice(Math.floor((k * a.length) / 6), Math.floor(((k + 1) * a.length) / 6))),
  );
  return (
    b[0] > b[1] &&
    b[1] > b[2] &&
    b[3] < b[4] &&
    b[4] < b[5] &&
    Math.abs(b[2] - b[3]) < 0.35 * (max(b) - min(b)) &&
    min([b[0], b[5]]) > 1.06 * max([b[2], b[3]])
  );
}
export function detect(rule, bars) {
  const { id, bear, n } = rule;
  if (bars.length < n) return;
  const b = bars.slice(-n),
    a = b.map((x) => x.close),
    c = a.at(-1),
    sign = bear ? -1 : 1;
  if (id === "high" || id === "low") {
    const [x, y, z] = b.slice(-3),
      body = (t) => (t.close - t.open) * sign;
    const near = bear
      ? max(b.slice(-3).map((t) => t.high)) === max(b.map((t) => t.high))
      : min(b.slice(-3).map((t) => t.low)) === min(b.map((t) => t.low));
    if (!near || body(z) <= 0) return;
    if (body(y) < 0 && (z.open - y.close) * sign <= 0 && (z.close - y.open) * sign >= 0 && body(z) > -body(y))
      return "Nhấn chìm · 20 phiên";
    if (
      body(x) < 0 &&
      Math.abs(body(y)) <= -body(x) * 0.4 &&
      ((y.open + y.close) / 2 - x.close) * sign <= 0 &&
      (z.close - (x.open + x.close) / 2) * sign > 0
    )
      return bear ? "Sao hôm" : "Sao mai";
    return;
  }
  if (id === "round") return rounded(a) ? "Độ sâu " + pct(1 - min(a) / a[0]) : undefined;
  if (id === "cup") {
    const left = a.indexOf(max(a.slice(0, 24))),
      right = 60 + a.slice(60).indexOf(max(a.slice(60, 79)));
    const bowl = a.slice(left, right + 1),
      lip = a[right],
      depth = 1 - min(bowl) / a[left],
      handle = 1 - min(a.slice(right)) / lip;
    if (
      right - left >= 35 &&
      rounded(bowl) &&
      depth >= 0.12 &&
      depth <= 0.4 &&
      Math.abs(lip / a[left] - 1) <= 0.08 &&
      handle >= 0.01 &&
      handle <= Math.min(0.12, depth / 2) &&
      c >= lip * 0.92
    )
      return "Cốc " + pct(depth) + " · tay cầm " + pct(handle);
    return;
  }
  if (id === "flag") {
    const pole = max(a.slice(8, 37)),
      at = a.indexOf(pole, 8),
      rise = pole / min(a.slice(0, at)) - 1;
    const drift = a.slice(at + 1),
      drop = 1 - min(drift) / pole;
    if (rise >= 0.25 && drop >= 0.01 && drop <= 0.12 && max(drift) <= pole * 1.02 && c >= pole * 0.92 && c < pole)
      return "Cột " + pct(rise) + " · lùi " + pct(drop);
    return;
  }
  if (id === "breakout") {
    const level = max(a.slice(0, -1)),
      tests = turns(a.slice(0, -1), -1).filter((i) => a[i] >= level * 0.98);
    if (tests.length >= 3 && c >= level * 0.95 && min(a.slice(tests[0])) < level * 0.96)
      return tests.length + " lần · " + (c > level ? "vượt " : "cách ") + pct(Math.abs(c / level - 1));
    return;
  }
  if (id === "vcp") {
    const lows = turns(a, 1).slice(-3);
    if (lows.length < 3 || c <= a[0] || c < max(a) * 0.92 || lows.some((k, i) => i && a[k] <= a[lows[i - 1]]))
      return;
    const d = lows.map((k, i) => 1 - a[k] / max(a.slice(i ? lows[i - 1] : 0, k)));
    if (d.every((x, i) => x > 0 && (!i || x < d[i - 1]))) return d.map(pct).join(" → ");
    return;
  }
  const head = id === "inverse" || id === "shoulders",
    wide = id === "bigW" || id === "bigM";
  const count = head || id === "triple" || id === "threeTop" ? 3 : 2;
  const p = turns(a, sign).slice(-count);
  if (p.length < count || p.at(-1) - p[0] < (wide ? 40 : 8) || (c - a[p.at(-1)]) * sign <= 0) return;
  const values = p.map((i) => a[i]),
    sides = [values[0], values.at(-1)];
  const spread = max(head ? sides : values) / min(head ? sides : values) - 1;
  if (spread > (wide || head ? 0.05 : count === 3 ? 0.035 : 0.03) + 1e-10) return;
  if (head && sides.some((v) => (1 - values[1] / v) * sign < 0.03)) return;
  const moves = p.slice(1).map((end, i) => {
    const middle = a.slice(p[i] + 1, end),
      base = (bear ? min : max)(values.slice(i, i + 2));
    return ((bear ? min : max)(middle) / base - 1) * sign;
  });
  if (min(moves) + 1e-10 < (wide ? 0.2 : head ? 0.03 : count === 3 ? 0.08 : 0.06)) return;
  return (
    "Lệch " +
    pct(spread) +
    " · " +
    (bear ? "giảm " : "hồi ") +
    pct(min(moves)) +
    " · " +
    (p.at(-1) - p[0]) +
    " phiên"
  );
}
export function scanCatalog({ stocks, asOf }, q) {
  const groups = catalog.map((r) => ({ ...r, eligible: 0, rows: [] }));
  for (const symbol of q.scope ?? stocks.keys()) {
    const item = stocks.get(symbol);
    if (!item) continue;
    const { bars, pos, name, sector } = item;
    if (bars.at(-1).date !== asOf) continue;
    for (const group of groups) {
      const start = bars.at(-group.n)?.date;
      if (!start || pos.get(asOf) - pos.get(start) !== group.n - 1) continue;
      group.eligible++;
      const reason = detect(group, bars);
      if (reason)
        group.rows.push({ symbol, name, sector, reason, start, trace: bars.slice(-group.n).map((b) => b.close) });
    }
  }
  return {
    asOf,
    groups: groups.map((g) => ({ ...g, rows: g.rows.sort((a, b) => a.symbol.localeCompare(b.symbol)) })),
  };
}
