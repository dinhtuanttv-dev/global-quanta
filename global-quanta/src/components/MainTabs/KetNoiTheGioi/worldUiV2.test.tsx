// T-088 (20/12/2026): giao diện tab Thế giới bản 2 sau cờ ?worldUi=v2.
// 1) Cờ đọc đúng (địa chỉ thắng bộ nhớ, mặc định v1). 2) Khung khối cấp 1 đi qua kSurface: khi cờ tắt giá trị dự phòng = màu cũ.
// 3) Hàng rào mã: không còn nền navy / viền slate viết cứng trong style của tab (trừ thuộc tính SVG của biểu đồ, giữ thiết kế).
// 4) CSS bản 2 chỉ áp trong .kntg-v2 và không dùng nét chữ 700–900.
import { afterEach, describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { readWorldUi, kSurface, WORLD_UI_KEY } from "./ui/worldUi";

const DIR = join(process.cwd(), "src/components/MainTabs/KetNoiTheGioi");
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : p.endsWith(".tsx") && !p.includes(".test.") ? [p] : [];
});

function setUrl(q: string) { window.history.replaceState(null, "", `/${q}`); }

describe("cờ giao diện bản 2", () => {
  afterEach(() => { window.localStorage.removeItem(WORLD_UI_KEY); setUrl(""); });

  it("mặc định v1 khi không có tham số và bộ nhớ", () => {
    expect(readWorldUi()).toBe("v1");
  });
  it("?worldUi=v2 bật và được nhớ; ?worldUi=v1 tắt lại", () => {
    setUrl("?worldUi=v2");
    expect(readWorldUi()).toBe("v2");
    expect(window.localStorage.getItem(WORLD_UI_KEY)).toBe("v2");
    setUrl("");
    expect(readWorldUi()).toBe("v2");
    setUrl("?worldUi=v1");
    expect(readWorldUi()).toBe("v1");
    setUrl("");
    expect(readWorldUi()).toBe("v1");
  });
  it("giá trị lạ không đổi lựa chọn đã nhớ", () => {
    window.localStorage.setItem(WORLD_UI_KEY, "v2");
    setUrl("?worldUi=abc");
    expect(readWorldUi()).toBe("v2");
  });
});

describe("kSurface: cờ tắt dùng đúng màu cũ", () => {
  it("thẻ cấp 1 mặc định", () => {
    expect(kSurface()).toEqual({
      background: "var(--kntg-card-bg, rgba(2,6,15,0.55))",
      border: "var(--kntg-card-line, 1px solid rgba(148,163,184,0.1))",
    });
  });
  it("ô lồng dùng biến riêng", () => {
    expect(kSurface(0.6, 0.08, "tile").background).toBe("var(--kntg-tile-bg, rgba(2,6,15,0.6))");
  });
});

describe("hàng rào mã tab Thế giới", () => {
  const files = walk(DIR);
  it("quét đủ tệp", () => { expect(files.length).toBeGreaterThanOrEqual(20); });
  // Màu viết cứng trong JS (style, hằng số). Thuộc tính SVG (fill="…", stroke="…") là biểu đồ, được miễn.
  const LITERAL = /(?<![a-zA-Z]=)"[^"]*rgba\(\s*(?:2,\s*6,\s*15|148,\s*163,\s*184)\s*,/g;
  for (const f of files) {
    const rel = f.slice(DIR.length + 1);
    if (rel === "ui/worldUi.ts") continue;
    it(`${rel}: nền navy / viền slate đi qua biến --kntg-*`, () => {
      const src = readFileSync(f, "utf8").split("\n").filter((l) => !/\b(?:fill|stroke)="rgba/.test(l)).join("\n");
      expect(src.match(LITERAL) ?? []).toEqual([]);
    });
  }
  it("các khối cấp 1 chính có lớp kntg-card", () => {
    const need = ["center/AiBriefPanel.tsx", "center/MarketMonitor.tsx", "center/SectorMap2D.tsx", "center/TransmissionMap2D.tsx",
      "center/WorldNewsPanel.tsx", "center/WorldStockLookup.tsx", "strategy/StrategyPanel.tsx", "strategy/EvidenceLedgerPanel.tsx",
      "worldSectors/WorldSectorPanel.tsx", "WorldSourcePanel.tsx", "WorldConfirmatoryPanel.tsx"];
    for (const f of need) expect(readFileSync(join(DIR, f), "utf8"), f).toMatch(/className="kntg-card /);
  });
});

describe("CSS bản 2", () => {
  const css = readFileSync(join(DIR, "world-v2.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors = css.split("}").map((b) => b.split("{")[0].trim()).filter((s) => s && !s.startsWith("@"));
  it("mọi quy tắc chỉ áp trong .kntg-root.kntg-v2", () => {
    // tách danh sách bộ chọn theo dấu phẩy ở cấp ngoài cùng (bỏ qua dấu phẩy trong :is(…), :not(…))
    const split = (sel: string) => { const out: string[] = []; let depth = 0, cur = "";
      for (const ch of sel) { if (ch === "(") depth++; if (ch === ")") depth--; if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += ch; }
      out.push(cur.trim()); return out; };
    const bad = selectors.flatMap(split).filter((x) => x && !x.includes(".kntg-root.kntg-v2"));
    expect(bad).toEqual([]);
  });
  it("không dùng nét chữ 700–900 (Outfit chỉ nạp 300–600)", () => {
    expect(css.match(/font-weight:\s*(?:700|800|900|bold)/g) ?? []).toEqual([]);
  });
  it("không in hoa nhãn (chuẩn chữ quốc tế cho tiếng Việt)", () => {
    expect(css.match(/text-transform:\s*uppercase/g) ?? []).toEqual([]);
  });
  it("bản 2 không có chữ nét ≥ 700: <th> và <summary> được đặt nét 600 (T-088, 21/12)", () => {
    expect(css).toMatch(/\.kntg-v2 th \{ font-weight: 600; \}/);
    expect(css).toMatch(/\.kntg-v2 details > summary \{ font-weight: 600 !important; \}/);
    expect(css.match(/font-weight:\s*(?:700|800|900|bold)\b/g) ?? []).toEqual([]);
  });
});
