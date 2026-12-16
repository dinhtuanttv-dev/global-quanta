// SN5-B: tách hình học SEPA ra sepaGeometry KHÔNG được đổi một ký tự SVG nào của bảng SEPA (SepaSketch).
// Ảnh chụp tạo trên SepaSketch TRƯỚC khi tách (origin/main a3f6b918), giữ nguyên sau khi tách.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import SepaSketch from "../../../components/MainTabs/TaVnIndex/SepaSketch";
import { SEPA_CASES } from "./sepaFixtures";

describe("SepaSketch — SVG không đổi sau khi tách sepaGeometry", () => {
  for (const [name, c] of Object.entries(SEPA_CASES)) {
    it(name, () => { expect(renderToStaticMarkup(<SepaSketch bars={c.bars} row={c.row} />)).toMatchSnapshot(); });
  }
});
