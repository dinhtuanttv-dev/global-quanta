import { describe, expect, it } from "vitest";
import { analyzeStructure } from "../engine";
import { crossCount, springAt } from "../stage";
import { cycleBars, flatIndex, pathBars } from "../__fixtures__/synth";
import type { Stage } from "../types";

const firstOf = (stages: Stage[], s: Stage) => stages.indexOf(s);

describe("cycle3d · máy trạng thái giai đoạn", () => {
  const bars = cycleBars(1);
  const r = analyzeStructure({ symbol: "SYN", bars, index: flatIndex(bars) });
  const st = r.stages.map((x) => x.stage);

  it("chưa gán nhãn trong thời gian khởi động (200 phiên và 30 tuần)", () => {
    for (const x of r.stages) {
      const w = r.weeks[x.i];
      if (w.dayIndex + 1 < 200 || x.i + 1 < 30) expect(x.stage).toBe(0);
    }
  });
  it("chu kỳ giả lập đi đúng thứ tự giảm → nền → tăng → đỉnh → giảm", () => {
    const decline = firstOf(st, 4), base = st.indexOf(1, decline), up = st.indexOf(2, base), top = st.indexOf(3, up), down = st.indexOf(4, top);
    expect(decline).toBeGreaterThan(0);
    expect(base).toBeGreaterThan(decline);
    expect(up).toBeGreaterThan(base);
    expect(top).toBeGreaterThan(up);
    expect(down).toBeGreaterThan(top);
  });
  it("không có bước 4 → 2 trực tiếp; mọi bước nhảy lạ đều có cờ", () => {
    const allowed = new Set(["1>2", "2>3", "3>4", "4>1", "3>2", "1>4", "0>1", "0>2", "0>3", "0>4"]);
    for (let t = 1; t < st.length; t++) {
      if (st[t] === st[t - 1]) continue;
      expect(`${st[t - 1]}>${st[t]}`).not.toBe("4>2");
      if (!allowed.has(`${st[t - 1]}>${st[t]}`)) expect(r.stages[t].flags.some((f) => f.startsWith("jump:"))).toBe(true);
    }
  });
  it("pha con luôn thuộc giai đoạn đã xác nhận; độ tin ∈ [0, 1]", () => {
    for (const x of r.stages) {
      if (x.sub) expect(Number(x.sub[0])).toBe(x.stage);
      expect(x.confidence).toBeGreaterThanOrEqual(0);
      expect(x.confidence).toBeLessThanOrEqual(1);
    }
  });
  it("đổi giai đoạn cần ứng viên đúng 2 tuần liền", () => {
    for (let t = 2; t < r.stages.length; t++) {
      const a = r.stages[t - 1], b = r.stages[t];
      if (a.stage !== 0 && b.stage !== a.stage && !b.flags.includes("blocked:4→2")) {
        expect(r.stages[t - 1].candidate).toBe(b.candidate);
      }
    }
  });
  it("KHÔNG NHÌN TRƯỚC: chạy trên tiền tố cho đúng nhãn như chạy trên toàn chuỗi", () => {
    for (const cut of [900, 1100, 1300]) {
      const pre = analyzeStructure({ symbol: "SYN", bars: bars.slice(0, cut), index: flatIndex(bars).slice(0, cut) });
      const full = r.stages.slice(0, pre.stages.length - 1); // tuần cuối của tiền tố có thể chưa đủ phiên
      expect(pre.stages.slice(0, -1).map((x) => [x.stage, x.sub])).toEqual(full.map((x) => [x.stage, x.sub]));
      expect(pre.weeks.slice(0, -1).map((x) => x.z)).toEqual(r.weeks.slice(0, pre.weeks.length - 1).map((x) => x.z));
    }
  });
  it("D khi mã ngừng giao dịch quá lâu tính tới asOf hoặc huỷ niêm yết", () => {
    const s = analyzeStructure({ symbol: "SYN", bars, asOf: "2030-01-01" });
    expect(s.stages[s.stages.length - 1].stage).toBe("D");
    const d = analyzeStructure({ symbol: "SYN", bars, delisted: true });
    expect(d.stages[d.stages.length - 1].flags).toContain("delisted");
  });
  it("hàm phụ: đếm lần cắt MA30w và spring theo ngày", () => {
    const w = [10, 12, 9, 11, 8].map((c, i) => ({ close: c, ma30w: 10, i } as never));
    expect(crossCount(w, 4, 10)).toBe(3); // 12 → 9 → 11 → 8 (tuần đầu nằm đúng trên MA, không tính)
    const b = pathBars([[60, 0, 0.002, 1]], 5);
    const low = Math.min(...b.slice(0, 50).map((x) => x.low));
    b[55] = { ...b[55], low: low * 0.97 };
    b[56] = { ...b[56], close: low * 1.01 };
    expect(springAt(b, 59)).toBe(true);
  });
});
