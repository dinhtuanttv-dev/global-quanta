// @vitest-environment node
// T-142 (C0): nhóm Fibonacci nằm trên thanh vẽ DỌC -> popover phải mở sang phải nút (side="right"), như các nhóm hình khác.
// Trước C0 popover mở xuống dưới (x = mép trái nút) và đè lên thanh vẽ + biểu đồ (đo production 22/12: panel x=42, thanh x 38–78).
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const dir = path.resolve(process.cwd(), "src/components/MainTabs/TaVnIndex");
const panel = readFileSync(path.join(dir, "TVChartPanel.tsx"), "utf8");
const css = readFileSync(path.join(dir, "workspace/workspace.css"), "utf8");

describe("C0 — popover Fibonacci + cỡ chữ chú giải", () => {
  it("Popover nhóm Fibonacci mở sang phải (side=\"right\")", () => {
    const tag = panel.slice(panel.lastIndexOf("<Popover", panel.indexOf('testid="fib-group-btn"')), panel.indexOf(">", panel.indexOf('testid="fib-group-btn"')));
    expect(tag).toContain('testid="fib-group-btn"');
    expect(tag).toMatch(/side="right"/);
  });
  it("chú giải OHLC và tiêu đề pane ≥ 12px", () => {
    for (const cls of [".ws-legend {", ".ws-pane-title {"]) {
      const rule = css.slice(css.indexOf(cls), css.indexOf("}", css.indexOf(cls)));
      const px = Number(rule.match(/font:\s*(\d+)px/)?.[1]);
      expect(px, cls).toBeGreaterThanOrEqual(12);
    }
  });
});
