// T-039 (docs/vi-mo-giao-dien/00_KE_HOACH.md): tab Vĩ mô đã chuyển chuẩn kính thì không được lùi lại.
// PR-02a: cụm Tác động + Hỏi đáp. PR-02b: toàn bộ tab (mọi .tsx trong ChatXucTac/, macroHub/, eventResearch/, trừ test). PR-07: thêm luật không cyan.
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
// PR-07: .ta-label (q-glass.css) cũng in hoa → tính là nhãn in hoa.
const UPPER = /\buppercase\b|textTransform:\s*"uppercase"|\bta-label\b/g;
// T-039 PR-07: không dùng cyan / sky — cyan là màu giá sàn (--vn-floor); nhắc tên biến trong chú thích thì được.
const CYAN = /\b(?:cyan|sky)-\d{2,3}\b|#22d3ee|#06b6d4|#67e8f9|var\(--vn-floor/gi;

describe("chuẩn kính tab Vĩ mô", () => {
  it("quét đủ tệp của tab", () => { expect(CONVERTED.length).toBeGreaterThanOrEqual(39); });
  for (const f of CONVERTED) {
    const src = readFileSync(join(DIR, f), "utf8");
    it(`${f}: chữ ≥ 11px`, () => { expect(src.match(SMALL) ?? []).toEqual([]); });
    it(`${f}: không nền --q-accent trắng`, () => { expect(src.match(WHITE_BTN) ?? []).toEqual([]); });
    it(`${f}: không cyan / sky`, () => { expect(src.match(CYAN) ?? []).toEqual([]); });
    it(`${f}: không nhãn in hoa`, () => { expect((src.match(UPPER) ?? []).length).toBe(f === "ImpactBoard.tsx" ? 1 : 0); });
  }
});
