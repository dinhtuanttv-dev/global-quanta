// Independent daily detectors. Raw adjusted prices only. No sketch score
// or future returns participate in a rule decision.
// pf-3.0: điểm xoay theo BIÊN ĐỘ (zigzag) thay cho "2-3 cực trị cuối"; mô hình thủng đáy/vượt đỉnh sau điểm xoay cuối thì loại;
// đảo chiều phải có xu hướng đi vào; đáy tròn/cốc phải nằm lâu ở vùng đáy (chữ V bị loại). Các mốc suy từ định nghĩa hình học
// và đo bằng chuỗi tổng hợp có đáp án (tests/patternFinderRecognition.mjs), không dò theo lợi suất.
export const catalog = [
  ["inverse", "Vai đầu vai ngược", 63, "Giảm trước đó, ba đáy, đầu thấp hơn hai vai ≥3%, hai vai lệch ≤5%."],
  ["double", "Hai đáy", 63, "Giảm trước đó, hai đáy lệch ≤3%, hồi giữa ≥6%, chưa thủng đáy."],
  ["triple", "Ba đáy", 84, "Giảm trước đó, ba đáy lệch ≤3,5%, hai lần hồi ≥8%."],
  ["bigW", "W rộng", 126, "Hai đáy lệch ≤5%, cách ≥40 phiên, hồi giữa ≥20%."],
  ["vcp", "VCP", 84, "Xu hướng lên, ba đáy cao dần, nhịp đầu sâu 8–35%, các nhịp sau thu hẹp."],
  ["cup", "Cốc tay cầm", 50, "Cốc chữ U dài từ 35 phiên, sâu 12–40%, tay cầm nông ở nửa trên."],
  ["flag", "Cờ tăng", 42, "Tăng ≥25%, sau đó điều chỉnh hẹp ≤12% gần đỉnh."],
  ["breakout", "Vượt kháng cự", 63, "Ba lần thử cản, vừa vượt hoặc còn cách ≤5%."],
  ["low", "Nến tăng tại đáy", 20, "Nhấn chìm tăng hoặc sao mai tại đáy 20 phiên."],
  ["round", "Đáy tròn", 126, "Giảm rồi hồi dần, nằm ít nhất 45% thời gian ở vùng đáy, sâu ≤50%."],
  ["shoulders", "Vai đầu vai", 63, "Tăng trước đó, ba đỉnh, đầu cao hơn hai vai ≥3%, hai vai lệch ≤5%."],
  ["top", "Hai đỉnh", 63, "Tăng trước đó, hai đỉnh lệch ≤3%, giảm giữa ≥6%, chưa vượt đỉnh."],
  ["threeTop", "Ba đỉnh", 84, "Tăng trước đó, ba đỉnh lệch ≤3,5%, hai lần giảm ≥8%."],
  ["bigM", "M rộng", 126, "Hai đỉnh lệch ≤5%, cách ≥40 phiên, giảm giữa ≥20%."],
  ["high", "Nến giảm tại đỉnh", 20, "Nhấn chìm giảm hoặc sao hôm tại đỉnh 20 phiên."],
].map(([id, name, n, description], i) => ({ id, name, n, description, bear: i >= 10 }));
const min = (a) => Math.min(...a),
  max = (a) => Math.max(...a),
  mean = (a) => a.reduce((v, x) => v + x, 0) / a.length;
const pct = (x) => (x * 100).toFixed(1).replace(".", ",") + "%";
/** Số phiên trước cửa sổ được đọc thêm để biết giá đi vào mô hình từ hướng nào. */
const LEAD = 40;
/**
 * Điểm xoay theo biên độ: cực trị chỉ được nhận khi giá đã quay lại ≥ `rev`. Cực trị của nhịp đang chạy được nhận tạm
 * khi đã có 2 phiên không phá nó (như luật cũ). Trả chỉ số các đáy (sign = 1) hoặc đỉnh (sign = -1).
 */
export function pivots(a, sign, rev) {
  const out = [];
  let hi = 0,
    lo = 0,
    dir = 0;
  const add = (i, kind) => i > 0 && kind === sign && out.push(i);
  for (let i = 1; i < a.length; i++) {
    if (dir >= 0 && a[i] > a[hi]) hi = i;
    if (dir <= 0 && a[i] < a[lo]) lo = i;
    if (dir >= 0 && a[i] <= a[hi] * (1 - rev)) {
      add(hi, -1);
      dir = -1;
      lo = i;
    } else if (dir <= 0 && a[i] >= a[lo] * (1 + rev)) {
      add(lo, 1);
      dir = 1;
      hi = i;
    }
  }
  const last = dir > 0 ? hi : lo;
  if (dir && a.length - 1 - last >= 2) add(last, dir > 0 ? -1 : 1);
  return out;
}
/** Tỷ lệ phiên nằm trong 1/3 dưới của biên độ: chữ V thẳng = 33%, parabol = 58%. */
function floorShare(a) {
  const lo = min(a),
    line = lo + (max(a) - lo) / 3;
  return a.filter((v) => v <= line).length / a.length;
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
    min([b[0], b[5]]) > 1.06 * max([b[2], b[3]]) &&
    floorShare(a) >= 0.45
  );
}
/** Kết luận của một luật: câu căn cứ, mốc cần vượt (pivot, giá điều chỉnh) và đã vượt hay chưa. */
function verdict(text, pivot, c, sign = 1, n) {
  return { text, pivot, crossed: (c - pivot) * sign > 0, gap: Math.abs(pivot / c - 1), ...(n ? { n } : {}) };
}
function cup(a, c) {
  // Từ dài tới ngắn: cốc lớn được ưu tiên vì cốc nhỏ có thể chỉ là tay cầm của nó.
  for (const m of [220, 170, 126, 84, 50]) {
    if (a.length < m) continue;
    const w = a.slice(-m),
      left = w.indexOf(max(w.slice(0, Math.floor(m * 0.28))));
    const from = m - 26 > left + 35 ? m - 26 : left + 35,
      zone = w.slice(from, m - 5);
    if (!zone.length) continue;
    const right = from + zone.indexOf(max(zone));
    const bowl = w.slice(left, right + 1),
      lip = w[right],
      depth = 1 - min(bowl) / w[left],
      handle = 1 - min(w.slice(right)) / lip;
    if (
      rounded(bowl) &&
      depth >= 0.12 &&
      depth <= 0.4 &&
      Math.abs(lip / w[left] - 1) <= 0.08 &&
      handle >= 0.01 &&
      handle <= Math.min(0.12, depth / 2) &&
      c >= lip * 0.92
    )
      return verdict(
        "Cốc " + (right - left) + " phiên, sâu " + pct(depth) + " · tay cầm " + (m - 1 - right) + " phiên, lùi " + pct(handle),
        lip,
        c,
        1,
        m,
      );
  }
}
/** Tổ hợp `count` điểm xoay gần nhất thoả luật đảo chiều nhiều đáy/đỉnh. */
function reversal({ id, bear }, a, lead, c) {
  const sign = bear ? -1 : 1,
    head = id === "inverse" || id === "shoulders",
    wide = id === "bigW" || id === "bigM",
    count = head || id === "triple" || id === "threeTop" ? 3 : 2;
  const spreadMax = (wide || head ? 0.05 : count === 3 ? 0.035 : 0.03) + 1e-10,
    moveMin = (wide ? 0.2 : head ? 0.03 : count === 3 ? 0.08 : 0.06) - 1e-10;
  const p = pivots(a, sign, wide ? 0.08 : head ? 0.025 : moveMin / 2);
  const deeper = (i, j, v) => a.slice(i, j).some((x) => (x - v) * sign < 0);
  const test = (idx) => {
    const last = idx[count - 1],
      values = idx.map((i) => a[i]),
      sides = head ? [values[0], values[2]] : values;
    if (last - idx[0] < (wide ? 40 : 8) || (c - a[last]) * sign <= 0) return;
    // Giá đã phá điểm xoay cuối -> mô hình hỏng, không còn là "đang đạt".
    if (deeper(last + 1, a.length, a[last])) return;
    const spread = max(sides) / min(sides) - 1;
    if (spread > spreadMax) return;
    if (head && sides.some((v) => (1 - values[1] / v) * sign < 0.03)) return;
    const middles = idx.slice(1).map((end, i) => (bear ? min : max)(a.slice(idx[i] + 1, end)));
    const moves = middles.map((m, i) => (m / (bear ? min : max)(values.slice(i, i + 2)) - 1) * sign);
    if (min(moves) < moveMin) return;
    // Giữa hai điểm xoay không được có điểm sâu hơn cả hai.
    if (idx.slice(1).some((end, i) => deeper(idx[i] + 1, end, (bear ? max : min)(values.slice(i, i + 2))))) return;
    // Xu hướng đi vào: nhịp trước điểm xoay đầu ít nhất bằng biên độ tối thiểu của mô hình (vai đầu vai: 6%).
    const before = [...lead, ...a.slice(0, idx[0])].slice(-LEAD);
    if (!before.length || ((bear ? min : max)(before) / values[0] - 1) * sign < Math.max(0.06, moveMin)) return;
    // Đáy (đỉnh) của mô hình phải là đáy (đỉnh) của cả đoạn đi vào, không phải một nhịp nghỉ giữa xu hướng.
    if (deeper(0, idx[0], (bear ? max : min)(values)) || before.some((x) => (x - (bear ? max : min)(values)) * sign < 0)) return;
    const neck = (bear ? min : max)(middles);
    // Đã đi quá xa khỏi đường cổ: mô hình hoàn tất từ lâu, không còn là cơ hội đang xét.
    if ((c / neck - 1) * sign > 0.1) return;
    return verdict(
      "Lệch " + pct(spread) + " · " + (bear ? "giảm " : "hồi ") + pct(min(moves)) + " · " + (last - idx[0]) + " phiên",
      neck,
      c,
      sign,
    );
  };
  // Điểm xoay cuối phải còn mới: nằm trong 1/3 cuối cửa sổ.
  for (let k = p.length - 1; k >= count - 1 && p[k] >= (a.length * 2) / 3; k--)
    for (let j = k - 1; j >= count - 2; j--) {
      if (count === 2) {
        const r = test([p[j], p[k]]);
        if (r) return r;
      } else
        for (let i = j - 1; i >= 0; i--) {
          const r = test([p[i], p[j], p[k]]);
          if (r) return r;
        }
    }
}
/** @returns {{ text: string, pivot?: number, crossed?: boolean, gap?: number, n?: number } | undefined} */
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
      return { text: bear ? "Nhấn chìm giảm · đỉnh 20 phiên" : "Nhấn chìm tăng · đáy 20 phiên" };
    if (
      body(x) < 0 &&
      Math.abs(body(y)) <= -body(x) * 0.4 &&
      ((y.open + y.close) / 2 - x.close) * sign <= 0 &&
      (z.close - (x.open + x.close) / 2) * sign > 0
    )
      return { text: bear ? "Sao hôm" : "Sao mai" };
    return;
  }
  if (id === "round") {
    const depth = 1 - min(a) / a[0];
    return rounded(a) && depth <= 0.5 ? verdict("Sâu " + pct(depth), a[0], c) : undefined;
  }
  if (id === "cup") return cup(bars.slice(-220).map((x) => x.close), c);
  if (id === "flag") {
    const pole = max(a.slice(8, 37)),
      at = a.indexOf(pole, 8),
      rise = pole / min(a.slice(0, at)) - 1;
    const drift = a.slice(at + 1),
      drop = 1 - min(drift) / pole;
    if (rise >= 0.25 && drop >= 0.01 && drop <= 0.12 && max(drift) <= pole * 1.02 && c >= pole * 0.92 && c < pole)
      return verdict("Cột tăng " + pct(rise) + " · lùi " + pct(drop), pole, c);
    return;
  }
  if (id === "breakout") {
    const level = max(a.slice(0, -1)),
      tests = pivots(a.slice(0, -1), -1, 0.02).filter((i) => a[i] >= level * 0.98);
    if (tests.length >= 3 && c >= level * 0.95 && min(a.slice(tests[0])) < level * 0.96)
      return verdict(tests.length + " lần thử cản", level, c);
    return;
  }
  if (id === "vcp") {
    const lows = pivots(a, 1, 0.02).slice(-3);
    if (lows.length < 3 || c <= a[0] || c < max(a) * 0.92 || lows.some((k, i) => i && a[k] <= a[lows[i - 1]])) return;
    if (a.slice(lows[2] + 1).some((v) => v < a[lows[2]])) return;
    const peaks = lows.map((k, i) => max(a.slice(i ? lows[i - 1] : 0, k))),
      d = lows.map((k, i) => 1 - a[k] / peaks[i]);
    if (d[0] >= 0.08 && d[0] <= 0.35 && d[1] < d[0] && d[2] < d[1])
      return verdict("Nhịp lùi " + d.map(pct).join(" → "), peaks[2], c);
    return;
  }
  return reversal(rule, a, bars.slice(-(n + LEAD), -n).map((x) => x.close), c);
}
/** Mẫu cụ thể hơn thắng mẫu chung: mã đã là ba đáy / vai đầu vai / W rộng thì không đếm lại ở hai đáy. */
export const SPECIFIC = { double: ["triple", "inverse", "bigW"], top: ["threeTop", "shoulders", "bigM"] };
export const median20 = (bars) => {
  const v = bars.slice(-20).map((b) => b.value ?? b.close * (b.volume ?? 0));
  v.sort((x, y) => x - y);
  return v.length === 20 ? (v[9] + v[10]) / 2 : null;
};
export function scanCatalog({ stocks, asOf }, q) {
  const groups = catalog.map((r) => ({ ...r, eligible: 0, rows: [] }));
  for (const symbol of q.scope ?? stocks.keys()) {
    const item = stocks.get(symbol);
    if (!item) continue;
    const { bars, pos, name, sector, exchange } = item;
    if (bars.at(-1).date !== asOf) continue;
    // Số phiên liên tục tính từ phiên chốt: luật nào cũng chỉ đọc trong đoạn này.
    let run = 1;
    while (run < bars.length && run < 260 && pos.get(bars.at(-run).date) - pos.get(bars.at(-run - 1).date) === 1) run++;
    const clean = bars.slice(-run),
      found = new Map();
    const value20 = median20(clean),
      last = clean.at(-1),
      prev = clean.at(-2);
    for (const group of groups) {
      if (run < group.n) continue;
      group.eligible++;
      const hit = detect(group, clean);
      if (hit) found.set(group.id, { group, hit });
    }
    for (const [id, { group, hit }] of found) {
      if (SPECIFIC[id]?.some((k) => found.has(k))) continue;
      const n = hit.n ?? group.n;
      group.rows.push({
        symbol,
        name,
        sector,
        exchange,
        reason: hit.text,
        ...(hit.pivot ? { pivot: hit.pivot, crossed: hit.crossed, gap: hit.gap } : {}),
        price: last.close,
        change: prev ? last.close / prev.close - 1 : null,
        value20,
        start: clean.at(-n).date,
        trace: clean.slice(-n).map((b) => b.close),
      });
    }
  }
  return {
    asOf,
    groups: groups.map((g) => ({ ...g, rows: g.rows.sort((a, b) => (b.value20 ?? 0) - (a.value20 ?? 0) || a.symbol.localeCompare(b.symbol)) })),
  };
}
