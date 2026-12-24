import { describe, expect, it } from "vitest";
import { BARRIER_TOL, patternWaves, triangleRules, waveNotation, wavesMismatch, type WaveInput } from "./patternWaves";

const failed = (prices: number[], expanding = false) =>
  triangleRules(prices.map((price, k) => ({ i: k * 10, price })), expanding).filter((r) => r.hard && r.ok === false).map((r) => r.id);

// Dựng điểm cách đều 10 nến, giá cho trước (dãy xen kẽ đỉnh/đáy).
const pts = (prices: number[]) => prices.map((price, k) => ({ name: `P${k}`, i: k * 10, date: `2020-01-${String(k + 1).padStart(2, "0")}`, price }));
const inp = (type: string, family: string, dir: "bull" | "bear", prices: number[], extra: Partial<WaveInput> = {}): WaveInput =>
  ({ type, family, dir, role: "continuation", timeframe: "D", points: pts(prices), ...extra });

describe("waveNotation — ký hiệu bậc của dự án (Q1)", () => {
  it("khung tuần = Intermediate (A), khung ngày = Minor A; gốc 0 không ghi chữ", () => {
    expect(waveNotation("W", "A")).toBe("(A)");
    expect(waveNotation("D", "A")).toBe("A");
    expect(waveNotation("W", "3")).toBe("(3)");
    expect(waveNotation("D", "0")).toBe("");
    expect(waveNotation("D", "")).toBe("");
  });
});

describe("Ảnh 55 — tam giác theo hai chiều thị trường", () => {
  it("tăng · tam giác đối xứng: 0·A·B·C·D·E, cú đẩy lên, mục tiêu ≈ chân rộng nhất", () => {
    const w = patternWaves(inp("SYM_TRIANGLE", "triangle", "bull", [100, 80, 95, 84, 91, 87]));
    expect(w).not.toBeNull();
    expect(w!.tag).toBe("TR");
    expect(w!.tokens).toEqual(["0", "A", "B", "C", "D", "E"]);
    expect(w!.labels).toEqual(["", "A", "B", "C", "D", "E"]);
    expect(w!.expectDir).toBe(1);
    expect(w!.target!.price).toBeCloseTo(87 + 20);
    expect(w!.invalidation!.price).toBe(87);
    expect(w!.conflict).toBeNull();
    expect(w!.pending).toBe(false);
  });

  it("giảm · tam giác đối xứng: cú đẩy xuống", () => {
    const w = patternWaves(inp("SYM_TRIANGLE", "triangle", "bear", [80, 100, 85, 96, 89, 93]));
    expect(w!.tag).toBe("TR");
    expect(w!.expectDir).toBe(-1);
    expect(w!.target!.price).toBeCloseTo(93 - 20);
    expect(w!.conflict).toBeNull();
  });

  it("tăng · tam giác giảm (đáy ngang A, C, E): Elliott kỳ vọng phá LÊN, Pring cố định hướng xuống -> cảnh báo mâu thuẫn", () => {
    const w = patternWaves(inp("DESC_TRIANGLE", "triangle", "bear", [100, 80, 95, 80.5, 90, 80.2]));
    expect(w!.tag).toBe("TR");
    expect(w!.expectDir).toBe(1);
    expect(w!.conflict).toMatch(/Mâu thuẫn với Elliott/);
  });

  it("giảm · tam giác tăng (đỉnh ngang A, C, E): Elliott kỳ vọng phá XUỐNG, Pring cố định hướng lên -> cảnh báo", () => {
    const w = patternWaves(inp("ASC_TRIANGLE", "triangle", "bull", [80, 100, 85, 99.8, 90, 99.5]));
    expect(w!.tag).toBe("TR");
    expect(w!.expectDir).toBe(-1);
    expect(w!.conflict).toMatch(/Mâu thuẫn/);
  });

  it("tăng · tam giác tăng (đỉnh ngang B, D): khớp hướng, không cảnh báo", () => {
    const w = patternWaves(inp("ASC_TRIANGLE", "triangle", "bull", [100, 82, 99.6, 87, 99.9, 92]));
    expect(w!.tag).toBe("TR");
    expect(w!.expectDir).toBe(1);
    expect(w!.conflict).toBeNull();
  });

  it("tăng · tam giác mở rộng ngược: mỗi sóng dài hơn sóng trước, không đặt mục tiêu cú đẩy", () => {
    const w = patternWaves(inp("BROADENING", "broadening", "bull", [100, 96, 101, 94, 104, 90]));
    expect(w!.tag).toBe("ETR");
    expect(w!.tokens.slice(1)).toEqual(["A", "B", "C", "D", "E"]);
    expect(w!.target).toBeNull();
    expect(w!.expectDir).toBe(1);
  });
});

describe("Luật cứng tam giác (tài liệu trang 31)", () => {
  it("D vượt điểm khởi đầu C -> không gắn chữ sóng", () => {
    expect(patternWaves(inp("SYM_TRIANGLE", "triangle", "bull", [100, 80, 95, 84, 97, 88]))).toBeNull();
    expect(failed([100, 80, 95, 84, 97, 88])).toContain("tri-d");
  });
  it("sóng C ngắn nhất -> không gắn chữ sóng", () => {
    // L = 20, 15, 2, 3, 2.5 -> C (2) ngắn nhất
    expect(patternWaves(inp("SYM_TRIANGLE", "triangle", "bull", [100, 80, 95, 93, 96, 93.5]))).toBeNull();
    expect(failed([100, 80, 95, 93, 96, 93.5])).toContain("tri-c-short");
  });
  it("A và D không chồng nhau -> không gắn chữ sóng", () => {
    // A = [80,100], D = [101,104]: không giao (dãy vẫn xen kẽ)
    const w = patternWaves(inp("SYM_TRIANGLE", "triangle", "bull", [100, 80, 112, 101, 104, 102]));
    expect(w).toBeNull();
    expect(failed([100, 80, 112, 101, 104, 102])).toContain("tri-ad");
  });
  it("cạnh ngang lệch quá dung sai barrier -> không còn là tam giác thu hẹp", () => {
    // chặng C dài hơn B quá 5%
    const lenB = 15, c = 95 - lenB * (1 + BARRIER_TOL) - 0.5;
    expect(patternWaves(inp("DESC_TRIANGLE", "triangle", "bear", [100, 80, 95, c, 90, 85]))).toBeNull();
    expect(failed([100, 80, 95, c, 90, 85])).toEqual(["tri-shrink"]);
    // trong dung sai thì vẫn đạt
    expect(failed([100, 80, 95, 95 - lenB * (1 + BARRIER_TOL) + 0.2, 90, 85])).toEqual([]);
  });
  it("5 điểm: sóng E chưa hình thành (pending), chưa có mục tiêu, vô hiệu tại điểm cuối C", () => {
    const w = patternWaves(inp("SYM_TRIANGLE", "triangle", "bull", [100, 80, 95, 84, 91]));
    expect(w!.pending).toBe(true);
    expect(w!.labels).toEqual(["", "A", "B", "C", "D"]);
    expect(w!.target).toBeNull();
    expect(w!.invalidation!.price).toBe(84);
  });
  it("7 điểm: đếm trên 6 điểm cuối, điểm đầu không mang chữ", () => {
    const w = patternWaves(inp("SYM_TRIANGLE", "triangle", "bear", [70, 100, 80, 95, 84, 91, 87]));
    expect(w!.labels).toEqual(["", "", "A", "B", "C", "D", "E"]);
  });
  it("khung tuần dùng ký hiệu (A)…(E)", () => {
    const w = patternWaves(inp("SYM_TRIANGLE", "triangle", "bull", [100, 80, 95, 84, 91, 87], { timeframe: "W" }));
    expect(w!.labels).toEqual(["", "(A)", "(B)", "(C)", "(D)", "(E)"]);
  });
});

describe("Nêm = nêm chéo 1-5 (tài liệu trang 41–43)", () => {
  it("nêm tăng đảo chiều -> nêm chéo kết thúc, mục tiêu về vùng sóng 2, khớp hướng Pring", () => {
    const w = patternWaves(inp("RISING_WEDGE", "wedge", "bear", [80, 92, 85, 95, 90, 97], { role: "reversal" }));
    expect(w).not.toBeNull();
    expect(w!.tag).toBe("ED");
    expect(w!.tokens).toEqual(["0", "1", "2", "3", "4", "5"]);
    expect(w!.target!.price).toBe(85);
    expect(w!.invalidation!.price).toBe(97);
    expect(w!.expectDir).toBe(-1);
    expect(w!.conflict).toBeNull();
  });
  it("sóng 4 không chồng sóng 1 -> không phải nêm chéo", () => {
    expect(patternWaves(inp("RISING_WEDGE", "wedge", "bear", [80, 88, 84, 95, 90, 97], { role: "reversal" }))).toBeNull();
  });
});

describe("Chữ nhật — thử phẳng / W-X-Y (Q4)", () => {
  it("4 điểm cuối -> A-B-C, đánh dấu thử", () => {
    const w = patternWaves(inp("RECTANGLE", "rect", "bull", [100, 90, 99.5, 89.5]));
    expect(w).not.toBeNull();
    expect(w!.trial).toBe(true);
    expect(w!.tokens).toEqual(["0", "A", "B", "C"]);
    expect(["FL", "ZZ"]).toContain(w!.tag);
  });
});

describe("Ngoài phạm vi", () => {
  it("mẫu không có tương ứng Elliott -> null", () => {
    expect(patternWaves(inp("HS_TOP", "hs", "bear", [100, 90, 110, 90, 100, 85]))).toBeNull();
    expect(patternWaves(inp("DOUBLE_TOP", "double", "bear", [100, 90, 100]))).toBeNull();
  });
  it("dãy không xen kẽ -> null", () => {
    expect(patternWaves(inp("SYM_TRIANGLE", "triangle", "bull", [100, 80, 75, 84, 91, 87]))).toBeNull();
  });
});

describe("wavesMismatch — giải thích vì sao không đếm được", () => {
  it("ảnh 57 (VNINDEX tuần, giá thật 06/2026–10/2026): sóng C vượt điểm đầu B -> không phải tam giác thu hẹp Elliott", () => {
    // 6 điểm cuối của mẫu tuần: Đỉnh 1 1933 · Đáy 2 1776 · Đỉnh 2 1895 · Đáy 3 1651 · Đỉnh 3 1874 · Đáy 4 1677
    const real = inp("SYM_TRIANGLE", "triangle", "bear", [1582, 1933, 1776, 1895, 1651, 1874, 1677], { timeframe: "W", role: "reversal" });
    expect(patternWaves(real)).toBeNull();
    const m = wavesMismatch(real);
    expect(m!.family).toBe("Tam giác thu hẹp");
    expect(m!.failed.map((r) => r.id)).toContain("tri-shrink");
  });
  it("đếm được thì không có giải thích", () => {
    expect(wavesMismatch(inp("SYM_TRIANGLE", "triangle", "bull", [100, 80, 95, 84, 91, 87]))).toBeNull();
  });
});
