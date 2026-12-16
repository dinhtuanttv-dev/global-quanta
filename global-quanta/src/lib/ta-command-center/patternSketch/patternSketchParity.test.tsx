// SN5-C: tách hình học PatternSketch ra patternSketchGeometry KHÔNG được đổi một ký tự SVG nào của bảng CAN SLIM cũ / Base Breakout.
// Ảnh chụp tạo trên PatternSketch TRƯỚC khi tách (origin/main b2b7b036), giữ nguyên sau khi tách.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import PatternSketch from "../../../components/MainTabs/TaVnIndex/PatternSketch";
import { SKETCH_CASES } from "./patternSketchFixtures";

describe("PatternSketch — SVG không đổi sau khi tách patternSketchGeometry", () => {
  for (const [name, c] of Object.entries(SKETCH_CASES)) {
    it(name, () => { expect(renderToStaticMarkup(<PatternSketch bars={c.bars} result={c.result} strategy={c.strategy} />)).toMatchSnapshot(); });
  }
});
