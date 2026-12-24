// Elliott Pro v5 · T-227 — 13 sơ đồ mẫu của sách: đủ mẫu, hình hợp lệ, KHÔNG vi phạm luật cứng của chính engine, vị trí hiện tại đúng.
import { describe, expect, it } from "vitest";
import { PATTERN_NAME, type PatternTag } from "../patterns";
import { BOOK_TEMPLATE_ORDER, BOOK_TEMPLATES, checkRules, templateProgress, type StructNode } from "./index";

const MOTIVE = new Set<PatternTag>(["IM", "LD", "ED"]);
const leg = (a: number, b: number, complete = true): StructNode => ({ level: 0, degree: "minor", kind: "leg", pattern: null, label: "", token: null, dir: b >= a ? 1 : -1,
  start: { time: "2024-01-01", price: a }, end: { time: "2024-01-02", price: b }, complete, children: [] });
const node = (kind: "motive" | "corrective", pattern: PatternTag | null, prices: number[], lastComplete = true): StructNode => ({
  level: 1, degree: "intermediate", kind, pattern, label: "", token: null, dir: 1, start: { time: "2024-01-01", price: prices[0] }, end: { time: "2024-02-01", price: prices[prices.length - 1] },
  complete: false, children: prices.slice(1).map((p, i) => leg(prices[i], p, i < prices.length - 2 ? true : lastComplete)) });

describe("BOOK_TEMPLATES (13 mẫu của sách)", () => {
  it("đủ đúng 13 mẫu = mọi PatternTag của engine, thứ tự hiển thị không thiếu / trùng", () => {
    expect(Object.keys(BOOK_TEMPLATES).sort()).toEqual(Object.keys(PATTERN_NAME).sort());
    expect(BOOK_TEMPLATE_ORDER).toHaveLength(13);
    expect(new Set(BOOK_TEMPLATE_ORDER).size).toBe(13);
  });
  it.each(BOOK_TEMPLATE_ORDER)("%s: số nhãn = số điểm, x tăng dần, toạ độ trong [0, 1], chặng đầu đi lên", (k) => {
    const t = BOOK_TEMPLATES[k];
    expect(t.labels).toHaveLength(t.pts.length);
    expect(t.pts.length).toBe(MOTIVE.has(k) || ["TR", "RTR", "ETR", "T3"].includes(k) ? 6 : 4);
    for (let i = 1; i < t.pts.length; i++) expect(t.pts[i][0]).toBeGreaterThan(t.pts[i - 1][0]);
    for (const [x, y] of [...t.pts, ...(t.detail ?? [])]) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(1); }
    expect(t.pts[1][1]).toBeGreaterThan(t.pts[0][1]);
  });
  it.each(BOOK_TEMPLATE_ORDER)("%s: hình minh hoạ không vi phạm luật cứng mà engine dùng (checkRules)", (k) => {
    const t = BOOK_TEMPLATES[k];
    const pts = t.pts.map(([, y], i) => ({ time: `2024-01-${String(i + 1).padStart(2, "0")}`, price: 100 + 100 * y }));
    expect(checkRules(MOTIVE.has(k) ? "motive" : "corrective", k, pts).map((r) => r.id)).toEqual([]);
  });
  it("hình đặc trưng: flat mở rộng B vượt gốc + C vượt cuối A; flat chạy C không tới cuối A; tam giác thu hẹp / mở rộng", () => {
    const y = (k: PatternTag) => BOOK_TEMPLATES[k].pts.map((p) => p[1]);
    const ex = y("EX-FL"); expect(ex[2]).toBeLessThan(ex[0]); expect(ex[3]).toBeGreaterThan(ex[1]);
    const rf = y("RFL"); expect(rf[2]).toBeLessThan(rf[0]); expect(rf[3]).toBeLessThan(rf[1]);
    const tr = y("TR"); expect(tr[1] > tr[3] && tr[3] > tr[5]).toBe(true); expect(tr[2] < tr[4]).toBe(true);
    const et = y("ETR"); expect(et[1] < et[3] && et[3] < et[5]).toBe(true); expect(et[2] > et[4]).toBe(true);
    const im = y("IM"); expect(im[4]).toBeGreaterThan(im[1]); // sóng 4 không lấn sóng 1
    const ld = y("LD"); expect(ld[4]).toBeLessThanOrEqual(ld[1]); // nêm: sóng 4 lấn sóng 1
  });
});

describe("templateProgress (vị trí hiện tại trong mẫu)", () => {
  it("xung lực có 3 sóng con, sóng 3 đang chạy -> current 3, done 2, running", () => {
    const p = templateProgress(node("motive", "IM", [100, 150, 120, 200], false))!;
    expect(p.template.tag).toBe("IM");
    expect([p.done, p.current, p.running, p.inferred, p.flip]).toEqual([2, 3, true, false, false]);
  });
  it("zigzag xong A, B -> sóng kế tiếp C (chưa chạy)", () => {
    const p = templateProgress(node("corrective", "ZZ", [200, 150, 180]))!;
    expect([p.done, p.current, p.running]).toEqual([2, 3, false]);
    expect(p.template.labels[p.current!]).toBe("C");
    expect(p.flip).toBe(true); // chặng đầu đi xuống -> lật
  });
  it("đủ sóng -> current null; engine chưa gán mẫu -> mẫu mặc định theo loại, inferred", () => {
    expect(templateProgress(node("corrective", "ZZ", [200, 150, 180, 120]))!.current).toBeNull();
    const p = templateProgress(node("corrective", null, [200, 150]))!;
    expect([p.template.tag, p.inferred]).toEqual(["ZZ", true]);
    expect(templateProgress(node("motive", null, [100, 150]))!.template.tag).toBe("IM");
  });
  it("chặng không phải cấu trúc -> null", () => {
    expect(templateProgress(leg(1, 2))).toBeNull();
  });
});
