// Elliott Pro v4 · EW2: engine v4.0 (neo cực trị lớn, pivot đa thang, nhãn mở đầu theo xen kẽ, luật L10) + khoá v3.1 không đổi.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { ElliottCandle } from "../elliottGet.js";
import { generateSynthetic } from "../eval/synthetic";
import { inProgressByLevel, motiveViolations, treeRuleViolations } from "../eval/score";
import { buildWaveTree, WAVE_TREE_VERSION } from "../v3/waveTree";
import { buildWaveTreeV4, findAnchor, pivotRanks, stickyBasePct, WAVE_TREE_V4_VERSION } from "./waveTreeV4";

/** Chuỗi có đáy lớn ở nến 300 và đỉnh lớn ở nến 700 (dao động nhỏ chồng lên). */
function bigSwing(n: number): ElliottCandle[] {
  const out: ElliottCandle[] = [];
  for (let i = 0; i < n; i++) {
    const base = i < 300 ? 200 - i * 0.3 : i < 700 ? 110 + (i - 300) * 0.4 : 270 - (i - 700) * 0.15;
    const px = base * (1 + 0.02 * Math.sin(i / 6));
    out.push({ time: `t${String(i).padStart(5, "0")}`, open: px, high: px * 1.006, low: px * 0.994, close: px, volume: 1 });
  }
  return out;
}

describe("v3.1 không đổi khi không truyền tuỳ chọn v4", () => {
  it("dấu vân tay 60 cây trên dữ liệu giả = bản trước EW2", () => {
    const h = createHash("sha256");
    for (let k = 1; k <= 60; k++) h.update(JSON.stringify(buildWaveTree(generateSynthetic({ seed: k, noise: 0.01 }).candles)));
    // Giá trị đo trên main (28b56500) trước khi thêm tuỳ chọn v4; khớp 1.208 cây VNINDEX + giả khi đối chiếu trực tiếp.
    expect(h.digest("hex").slice(0, 16)).toBe("72b29390167a4fe1");
    expect(buildWaveTree(generateSynthetic({ seed: 1, noise: 0.01 }).candles)!.version).toBe(WAVE_TREE_VERSION);
  });
});

describe("engine v4.0", () => {
  it("khoá phiên bản riêng ew-v4.*", () => {
    expect(WAVE_TREE_V4_VERSION).toMatch(/^ew-v4\./);
    expect(buildWaveTreeV4(generateSynthetic({ seed: 3, noise: 0.01 }).candles)!.version).toBe(WAVE_TREE_V4_VERSION);
  });

  it("L10: không cấu trúc đẩy nào vi phạm luật cứng (kể cả 'không tiến') trên 120 chuỗi giả", () => {
    let bad = 0;
    for (let k = 1; k <= 120; k++) {
      const t = buildWaveTreeV4(generateSynthetic({ seed: k, noise: [0.005, 0.01, 0.02][k % 3] }).candles);
      if (t) bad += treeRuleViolations(t);
    }
    expect(bad).toBe(0);
    // Ví dụ tay: nêm mở rộng kết thúc ngược phía điểm gốc bị luật bắt
    expect(motiveViolations([100, 110, 104, 120, 95, 98], true)).toContain("no-net-progress");
  });

  it("neo vào cực trị lớn cũ hơn trong 1.000 nến cuối; thêm dữ liệu không làm neo trượt", () => {
    const c = bigSwing(1100);
    const base = stickyBasePct(c);
    const a = findAnchor(c, base)!;
    expect(Math.abs(a - 300)).toBeLessThanOrEqual(8);
    expect(findAnchor(c.slice(0, 1050), stickyBasePct(c.slice(0, 1050)))).toBe(a);
    expect(buildWaveTreeV4(c)!.pivots[0].time).toBe(c[a].time);
  });

  it("ngưỡng nền lượng tử theo thang log; hạng pivot 0–3", () => {
    const c = bigSwing(1100);
    const b = stickyBasePct(c);
    const q = Math.log2(b) * 4;
    expect(Math.abs(q - Math.round(q))).toBeLessThan(0.01);
    expect(stickyBasePct(c.map((x) => ({ ...x, high: x.high * 0.9995 })))).toBe(b); // ATR đổi nhẹ (1,20% -> 1,15%) -> ngưỡng giữ nguyên
    const r = pivotRanks(c, b);
    expect(Math.max(...r.values())).toBeLessThanOrEqual(3);
    expect([...r.values()].some((x) => x === 3)).toBe(true);
  });

  it("sóng đang chạy ở bậc 1 luôn có nhãn (chặng mở đầu mang nhãn 1 / A)", () => {
    let missing = 0;
    for (let k = 1; k <= 40; k++) {
      const s = generateSynthetic({ seed: k, noise: 0.01 }).candles;
      for (const cut of [0.6, 0.8, 1]) {
        const t = buildWaveTreeV4(s.slice(0, Math.floor(s.length * cut)));
        if (t && t.levels.length > 1 && !inProgressByLevel(t).has(1)) missing++;
      }
    }
    expect(missing).toBe(0);
  });
});
