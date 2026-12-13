// Câu chữ "k/n phiếu": n đếm SAU khi gộp nhóm trường phái tương quan cao (cfg.groups), nên phải nói rõ nhóm gộp.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ConsensusChip, ballotVi } from "./Cycle3dCells";
import type { Cycle3DSummaryRow } from "../../../lib/quant-core/cycle3d";

describe("câu chữ phiếu đồng thuận", () => {
  it("nêu nhóm gộp một phiếu; không có phiếu hợp lệ thì nói thẳng", () => {
    expect(ballotVi(1, 1)).toBe("1/1 phiếu cùng hướng · Weinstein + Cổng 0 tính chung một phiếu");
    expect(ballotVi(0, 0)).toBe("chưa có phiếu hợp lệ");
  });
  it("chip Đồng thuận trong bảng lọc giải thích k/n bằng nhóm gộp", () => {
    const row = { ma: "AAA", nhan: "THIEU_TIN_HIEU", da_so: null, k: 1, n: 1, co: [], buyCap: "KHONG_DOI", huong: null, w: {}, khong_ro: [], trang_thai_bang_chung: "MO_TA" } as unknown as Cycle3DSummaryRow;
    const title = new DOMParser().parseFromString(renderToStaticMarkup(<ConsensusChip row={row} />), "text/html").querySelector('[data-testid="c3d-cell"]')?.getAttribute("title") ?? "";
    expect(title).toContain("1/1 phiếu cùng hướng · Weinstein + Cổng 0 tính chung một phiếu");
    expect(title).not.toContain("phiếu hợp lệ khung Tuần");
  });
});
