import { describe, expect, it } from "vitest";
import tvSrc from "../TVChartPanel.tsx?raw";

describe("TVChartPanel — Pring Insight", () => {
  it("v2 chỉ cấp tài liệu cho chuỗi D, PI-1 vẫn dùng tài liệu cũ", () => {
    expect(tvSrc).toMatch(/const pringMarkDoc = pringInsightV2 === true\s*\? \(insightView\.mode === "chain" \? activeInsightDoc : null\)\s*: pi1MarkDoc;/);
    expect(tvSrc.match(/\bpringChainMarkers\s*\(/g)).toHaveLength(1);
    expect(tvSrc).toContain('if (pringMarkDoc && timeframe === "D") markers.push(...pringChainMarkers(pringMarkDoc,');
    expect(tvSrc).toContain("onMarkers={pringInsightV2 === true ? setInsightDoc : setPringMarkDoc}");
    expect(tvSrc).toContain("const [pi1MarkDoc, setPringMarkDoc]");
    expect(tvSrc).toContain("structureMode, pringMarkDoc]");
  });

  it("đổi mã tắt, đổi khung chỉ bỏ khoá đang chọn", () => {
    expect(tvSrc).toMatch(/setInsightDoc\(null\);\s*setInsightView\(\{ mode: "off" \}\);\s*\}, \[ticker, pringInsightV2\]\);/);
    expect(tvSrc).toContain('setInsightView((v) => v.mode === "pattern" ? { mode: "pattern", key: null } : v)');
    expect(tvSrc).toContain("}, [timeframe, pringInsightV2]);");
  });

  it("chỉ vẽ trong pattern, tạm ẩn đúng nguồn và giữ cảnh báo", () => {
    expect(tvSrc).toContain('if (pringInsightV2 !== true || insightView.mode !== "pattern" || !activeInsightDoc) return null;');
    expect(tvSrc).toContain("const drawingInsight = isDrawingInsight(pringInsightScene);");
    expect(tvSrc).not.toContain('items.some((item) => item.kind !== "text")'); // T-066 PR1: nền tuần không còn được coi là đang vẽ
    expect(tvSrc).toContain('const hideScanner = drawingInsight && noteDrawn?.source === "patterns";');
    expect(tvSrc).toContain("const visiblePring = drawingInsight ? null : pringScene;");
    expect(tvSrc).toContain("const visibleNoteItems = hideScanner ? null : noteItems;");
    expect(tvSrc).toContain("pring: visiblePring,");
    expect(tvSrc).toContain("noteOverlay: visibleNoteItems, alertOverlay,");
    expect(tvSrc).toContain('if (pringInsightV2 === true && m?.source === "patterns") setInsightView({ mode: "off" });');
    expect(tvSrc).toContain("drawnId={hideScanner ? null : noteDrawn?.id ?? null}");
  });
});
