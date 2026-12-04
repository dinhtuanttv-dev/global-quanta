// @vitest-environment node
// G4 (docs/wyckoff-pro/20): bộ nhãn bổ sung — khoá đúng mã băm, không vi phạm tiêu chí, bản gốc WY-r1 không đổi, liên hệ Ngày ↔ Tuần đủ.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import g1 from "../gold/wp0.gold.json";
import g2 from "../gold/wp0s2.gold.json";
import g4a from "../gold/wp0.g4.gold.json";
import g4b from "../gold/wp0s2.g4.gold.json";
import g3 from "../gold/wp0s3.gold.json";
import g4c from "../gold/wp0s3.g4.gold.json";
import { goldViolations, type GoldFrame, type WyGoldSet } from "./gold";

const sha = (s: unknown) => createHash("sha256").update(JSON.stringify(JSON.parse(JSON.stringify(s)))).digest("hex");

describe("Bộ nhãn G4", () => {
  for (const [g, base] of [[g4a, g1], [g4b, g2], [g4c, g3]] as unknown as [WyGoldSet, WyGoldSet][]) {
    it(`${g.version}: khoá đúng mã băm, trỏ về bản gốc WY-r1, 0 vi phạm`, () => {
      expect(g.status).toBe("approved");
      expect(sha(g.symbols)).toBe(g.sha256);
      expect(g.previous).toMatchObject({ version: base.version, sha256: base.sha256 });
      expect(sha(base.symbols)).toBe(base.sha256); // bản gốc (đầu vào WY-r1) không bị sửa
      for (const s of g.symbols) for (const tf of ["D", "W"] as const) expect(goldViolations(s.frames[tf] as GoldFrame)).toEqual([]);
    });
    it(`${g.version}: cùng số cấu trúc với bản gốc; mỗi cấu trúc Ngày có trường parentW`, () => {
      for (const [i, s] of g.symbols.entries()) {
        for (const tf of ["D", "W"] as const) expect(s.frames[tf].structures.length).toBe(base.symbols[i].frames[tf].structures.length);
        for (const st of s.frames.D.structures) expect(st).toHaveProperty("parentW");
      }
    });
  }
  it("Giai đoạn 3 (docs/wyckoff-pro/24): mã mới hoàn toàn, khoá mã băm WY-r2", () => {
    const old = new Set([...(g1 as unknown as WyGoldSet).symbols, ...(g2 as unknown as WyGoldSet).symbols].map((s) => s.symbol));
    const s3 = (g3 as unknown as WyGoldSet).symbols.map((s) => s.symbol);
    expect(s3.length).toBe(20);
    expect(s3.filter((x) => old.has(x))).toEqual([]);
    expect(g3.sha256).toBe("29406f3d94e04be0eac88953e50117296c06f4a3831ca98517f97d878551c477");
    expect(g4c.sha256).toBe("8f1a7450a3f8e37dcb369560b9033f686f0cab7ca35f9a2c3fc7739add02b050");
  });
});
