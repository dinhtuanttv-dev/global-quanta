// T-039 (docs/vi-mo-giao-dien/00_KE_HOACH.md): tab Vĩ mô đã chuyển chuẩn kính thì không được lùi lại.
// PR-02a: cụm Tác động + Hỏi đáp. PR-02b: toàn bộ tab (mọi .tsx trong ChatXucTac/, macroHub/, eventResearch/, trừ test).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = join(process.cwd(), "src/components/MainTabs/ChatXucTac");
const CONVERTED = ["", "macroHub", "eventResearch"].flatMap((sub) =>
  readdirSync(join(DIR, sub)).filter((f) => f.endsWith(".tsx") && !f.includes(".test.")).map((f) => (sub ? `${sub}/${f}` : f)));
const SMALL = /text-\[(?:[0-9]|10)(?:\.[0-9])?px\]|fontSize:\s*(?:[0-9]|10)(?:\.[0-9])?(?=[,\s}])|fontSize="(?:[0-9]|10)(?:\.[0-9])?"/g;
// Nút / dải nền trắng chói: --q-accent / --q-accent-strong trong kính đều là #f2f5f7.
const WHITE_BTN = /background:\s*"var\(--q-accent(?:-strong)?(?:,[^)]*)?\)"/g;
// Nhãn in hoa: chỉ ô nhập mã (ImpactBoard) được viết hoa.
const UPPER = /\buppercase\b|textTransform:\s*"uppercase"/g;

describe("chuẩn kính tab Vĩ mô", () => {
  it("quét đủ tệp của tab", () => { expect(CONVERTED.length).toBeGreaterThanOrEqual(39); });
  for (const f of CONVERTED) {
    const src = readFileSync(join(DIR, f), "utf8");
    it(`${f}: chữ ≥ 11px`, () => { expect(src.match(SMALL) ?? []).toEqual([]); });
    it(`${f}: không nền --q-accent trắng`, () => { expect(src.match(WHITE_BTN) ?? []).toEqual([]); });
    it(`${f}: không nhãn in hoa`, () => { expect((src.match(UPPER) ?? []).length).toBe(f === "ImpactBoard.tsx" ? 1 : 0); });
  }
});
