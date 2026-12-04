// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Bar } from "../math";
import { ANN_DISPLAY, wyckoffAnnotate } from "./annotate";
import { wyckoffPro } from "./engine";

// Chuỗi giả lập: giảm → SC → range với đỉnh phụ quanh 108 → cắt lên 108 có KL → SOS vượt 112 → hồi LPS → tăng.
function series(): Bar[] {
  const px: number[] = [];
  for (let i = 0; i < 60; i++) px.push(150 - i * 0.8);            // giảm
  for (let i = 0; i < 6; i++) px.push(102 - i * 0.4);             // SC quanh 100
  const wave = [104, 108, 106, 103, 107.5, 104, 101.5, 105, 108.2, 105, 102, 106, 108.5, 104.5, 102.5];
  for (let r = 0; r < 4; r++) for (const w of wave) px.push(w);   // range 100–112, đỉnh phụ ~108
  for (let i = 0; i < 8; i++) px.push(103 + i * 1.3);            // cắt lên creek rồi vượt 112
  for (let i = 0; i < 5; i++) px.push(113 - i * 0.6);             // hồi LPS
  for (let i = 0; i < 30; i++) px.push(110 + i * 0.9);            // tăng
  return px.map((c, i) => ({ date: new Date(Date.UTC(2020, 0, 1) + i * 86400000).toISOString().slice(0, 10), open: c - 0.2, high: c + 1, low: c - 1, close: c,
    volume: i >= 61 && i <= 63 ? 5000 : i >= 120 && i <= 128 ? 3000 : 1000 }));
}

describe("G2 chú thích nhân quả", () => {
  it("không đổi kết quả engine; mỗi chú thích có nến xác nhận ≥ nến sự kiện và thuộc một cấu trúc", () => {
    const b = series();
    const res = wyckoffPro(b, "D");
    const before = JSON.stringify(res);
    const ann = wyckoffAnnotate(b, res, "D");
    expect(JSON.stringify(res)).toBe(before);
    const ids = new Set(res.structures.map((s) => s.id));
    for (const e of ann.events) { expect(e.confirmedIndex).toBeGreaterThanOrEqual(e.index); expect(ids.has(e.structureId)).toBe(true); }
    for (const L of ann.levels) { expect(ids.has(L.structureId)).toBe(true); expect(L.points.length).toBeGreaterThanOrEqual(2); }
  });

  it("nhân quả (dữ liệu thật FPT + VN-Index 800 phiên): cắt ngắn ở nhiều điểm cho đúng các chú thích đã xác nhận tới đó", () => {
    type Row = [string, number, number, number, number, number];
    const fx = JSON.parse(readFileSync(path.resolve(process.cwd(), "src/lib/ta-command-center/__fixtures__/ssiDaily800.json"), "utf8")) as Record<"FPT" | "VNINDEX", { bars: Row[] }>;
    let checked = 0;
    for (const sym of ["FPT", "VNINDEX"] as const) {
      const b: Bar[] = fx[sym].bars.map(([date, open, high, low, close, volume]) => ({ date, open, high, low, close, volume }));
      const full = wyckoffAnnotate(b, wyckoffPro(b, "D"), "D");
      for (const cut of [300, 450, 600, 750]) {
        const part = wyckoffAnnotate(b.slice(0, cut), wyckoffPro(b.slice(0, cut), "D"), "D");
        const key = (e: { type: string; index: number; structureId: string }) => `${e.structureId}:${e.type}@${e.index}`;
        // Mọi chú thích đã xác nhận trước điểm cắt (và cấu trúc đã được lập trước đó) phải có trong lần chạy cắt ngắn.
        for (const e of full.events.filter((x) => x.confirmedIndex < cut)) { expect(part.events.map(key)).toContain(key(e)); checked++; }
      }
    }
    expect(checked).toBeGreaterThan(0); // test không rỗng
  });

  it("chuỗi giả lập: chạy được", () => {
    const b = series();
    const full = wyckoffAnnotate(b, wyckoffPro(b, "D"), "D");
    const cut = 110;
    const part = wyckoffAnnotate(b.slice(0, cut), wyckoffPro(b.slice(0, cut), "D"), "D");
    const key = (e: { type: string; index: number }) => `${e.type}@${e.index}`;
    const early = full.events.filter((e) => e.confirmedIndex < cut - 1 && !["LPS", "LPSY", "Test"].includes(e.type)).map(key);
    for (const k of early) expect(part.events.map(key)).toContain(k);
  });

  it("chỉ vẽ loại đủ độ chính xác trong mẫu", () => {
    expect([...ANN_DISPLAY].sort()).toEqual(["ICE-break", "JAC", "LPS", "LPSY"]);
  });
});
