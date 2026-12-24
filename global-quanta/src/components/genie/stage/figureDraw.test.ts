import { describe, expect, it } from "vitest";
import { FIGURE_STYLES, poseOf } from "../core/figure";
import { GENIE_STATES } from "../core/types";
import { armFromK, armFromPose, drawFace, drawPosedFigure, paintFigure } from "./figureDraw";

/** Context 2D giả: ghi mọi lệnh / gán thuộc tính thành chuỗi, kiểm số hữu hạn. */
function rec() {
  const log: string[] = [], nums: number[] = [];
  const grad = { addColorStop: (o: number, col: string) => { log.push(`stop(${o},${col})`); } };
  const h: ProxyHandler<object> = {
    get(_t, k: string) {
      if (k === "createLinearGradient") return (...a: number[]) => { nums.push(...a); log.push(`lg(${a.join(",")})`); return grad; };
      return (...a: unknown[]) => { for (const x of a) if (typeof x === "number") nums.push(x); log.push(`${k}(${a.map((x) => (typeof x === "object" ? "obj" : String(x))).join(",")})`); };
    },
    set(_t, k: string, v: unknown) { if (typeof v === "number") nums.push(v); log.push(`${k}=${typeof v === "object" ? "grad" : String(v)}`); return true; },
  };
  return { c: new Proxy({}, h) as unknown as CanvasRenderingContext2D, log, nums };
}
const tint = { hue: 12, grey: false };
const rest = (arms: number) => ({ ...poseOf("idle", FIGURE_STYLES.flat, { t: 0, reduced: true }), arms });

describe("T-229 F2 figureDraw — tay", () => {
  it("armFromK giữ đúng dáng đường bay: k = 0 dang tay đón, 1 khoanh tay", () => {
    expect(armFromK(1, 0)).toEqual({ ex: 0.62, ey: -0.3, hx: 0.8, hy: -0.74 });
    const l1 = armFromK(-1, 1); for (const [k, v] of Object.entries({ ex: -0.46, ey: -0.12, hx: 0.16, hy: -0.27 })) expect(l1[k as keyof typeof l1]).toBeCloseTo(v, 12);
    expect(armFromK(1, 1).hy).toBe(-0.12);
  });
  it("dáng chỉ có arms (không giơ, không chống cằm…) trùng đúng tay đường bay, nên bay vào bảng không đổi hình", () => {
    for (const k of [0, 0.3, 1]) for (const sg of [1, -1]) expect(armFromPose(sg, rest(k), 0)).toEqual(armFromK(sg, k));
  });
  it("giơ tay reo: bàn tay cao hơn đỉnh đầu; chống cằm: tay phải lên cằm, tay trái đỡ khuỷu", () => {
    const up = { ...rest(0.2), raise: 1 };
    for (const sg of [1, -1]) expect(armFromPose(sg, up, 0).hy).toBeLessThan(-1);
    const chin = { ...rest(1), chin: 1 }, r = armFromPose(1, chin, 0), l = armFromPose(-1, chin, 0);
    expect(r.hx).toBeCloseTo(0.1, 10); expect(r.hy).toBeCloseTo(-0.6, 10); expect(l.hy).toBeCloseTo(-0.2, 10);
  });
  it("chỉ đường: chỉ duỗi tay phía được chỉ, tay kia giữ nguyên", () => {
    const p = { ...rest(1), point: 1 };
    expect(armFromPose(1, p, 0).hx).toBeGreaterThan(1); expect(armFromPose(-1, p, 0)).toEqual(armFromK(-1, 1));
    const q = { ...rest(1), point: -1 };
    expect(armFromPose(-1, q, 0).hx).toBeLessThan(-1); expect(armFromPose(1, q, 0)).toEqual(armFromK(1, 1));
  });
  it("vẫy chào thì bàn tay phải đưa qua lại theo thời gian; tay khum sau tai ở cạnh đầu", () => {
    const w = { ...rest(0.3), wave: 1 }, xs = [0, 0.05, 0.1, 0.15, 0.2].map((t) => armFromPose(1, w, t).hx);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.1);
    const e = armFromPose(1, { ...rest(1), ear: 1 }, 0); expect(e.hy).toBeCloseTo(-0.86, 10); expect(e.hx).toBeCloseTo(0.24, 10);
  });
});

describe("T-229 F2 figureDraw — vẽ", () => {
  it("drawFace không có pose = có pose null (bản đường bay)", () => {
    const a = rec(), b = rec();
    drawFace(a.c, 0.8, { tint, t: 1.3, lookX: 0.4 }); drawFace(b.c, 0.8, { tint, t: 1.3, lookX: 0.4, pose: null });
    expect(b.log).toEqual(a.log);
  });
  it("drawPosedFigure: mọi trạng thái × giọng diễn cho toàn số hữu hạn, save/restore cân bằng", () => {
    for (const st of GENIE_STATES) for (const s of Object.values(FIGURE_STYLES)) for (const sleep of [0, 1]) {
      const r = rec(), p = poseOf(st, s, { t: 2.7, mouth: 0.6, point: 0.5, sleep });
      drawPosedFigure(r.c, p, s, { tint, t: 2.7, lookX: 0.3, lookY: -0.2, alpha: 0.9 });
      expect(r.nums.every(Number.isFinite)).toBe(true);
      expect(r.log.filter((l) => l.startsWith("save(")).length).toBe(r.log.filter((l) => l.startsWith("restore(")).length);
    }
  });
  it("giọng hoạt hình (B) có viền thân 0,035, mắt to và má hồng; giọng điện ảnh (C) có viền sáng; khói sống (A) không có", () => {
    const draw = (s: (typeof FIGURE_STYLES)["up"]) => { const r = rec(); drawPosedFigure(r.c, poseOf("idle", s, { t: 1 }), s, { tint, t: 1, lookX: 0, lookY: 0, alpha: 1 }); return r.log; };
    const B = draw(FIGURE_STYLES.up), C = draw(FIGURE_STYLES.down), A = draw(FIGURE_STYLES.flat);
    expect(B).toContain("lineWidth=0.035"); expect(B.some((l) => l.startsWith("fillStyle=rgba(255,120,140"))).toBe(true);
    expect(B.some((l) => l.startsWith("ellipse(") && Math.abs(Number(l.slice(8).split(",")[2]) - 0.042 * 1.35) < 1e-9)).toBe(true); // mắt 0,042 × 1,35
    expect(A.some((l) => l.startsWith("ellipse(") && Math.abs(Number(l.slice(8).split(",")[2]) - 0.042 * 1.35) < 1e-9)).toBe(false);
    expect(C).toContain("shadowBlur=14");
    for (const x of ["lineWidth=0.035", "shadowBlur=14"]) expect(A).not.toContain(x);
    expect(A.some((l) => l.startsWith("fillStyle=rgba(255,120,140"))).toBe(false);
  });
  it("ngủ gật: mắt nhắm (cung), không vẽ lòng trắng mắt", () => {
    const r = rec(), p = poseOf("idle", FIGURE_STYLES.flat, { t: 1, sleep: 1 });
    drawPosedFigure(r.c, p, FIGURE_STYLES.flat, { tint, t: 1, lookX: 0, lookY: 0, alpha: 1 });
    expect(r.log).not.toContain("fillStyle=rgb(255,253,242)");
    expect(r.log.filter((l) => l.startsWith("arc(") && l.includes(",0.47123889803846897,")).length).toBe(2);
  });
  it("nói: miệng mở (hình elip tô), độ mở theo talk", () => {
    const open = (m: number) => { const r = rec(); drawPosedFigure(r.c, poseOf("speaking", FIGURE_STYLES.flat, { t: 0, mouth: m, reduced: true }), FIGURE_STYLES.flat, { tint, t: 0, lookX: 0, lookY: 0, alpha: 1 }); return r.log.find((l) => l.startsWith("ellipse(0.005,")); };
    expect(open(0)).toBeUndefined();
    const a = open(0.3)!, b = open(1)!; expect(a).toBeDefined();
    expect(Number(b.split(",")[3])).toBeGreaterThan(Number(a.split(",")[3]));
  });
  it("paintFigure vẫn tô đủ thân (dùng cho đốm khói đường bay)", () => {
    const r = rec(); paintFigure(r.c, 0, tint);
    expect(r.log.filter((l) => l === "fill()").length).toBe(8); // 2 bàn tay + thân + 3 lửa + cổ áo + đầu expect(r.nums.every(Number.isFinite)).toBe(true);
  });
});
