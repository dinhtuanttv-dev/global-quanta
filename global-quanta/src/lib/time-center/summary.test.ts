
import { describe, expect, it } from "vitest";
import { pathBars } from "../quant-core/cycle3d/structure/__fixtures__/synth";
import { buildTimeCenter } from "./index";
import { DESCRIPTION, type TimeCenterInput } from "./types";
import { summary } from "./summary";

function model(n: number, extra: Partial<TimeCenterInput> = {}) {
  const bars = pathBars([[n, 0.001, 0.015, 1]]);

  const date = bars[bars.length - 1]?.date ?? "2015-01-05";

  return buildTimeCenter({
    ticker: "TEST",
    bars,
    observedAt: Date.parse(`${date}T16:00:00+07:00`),
    priceBasis: "Giá giả lập",
    exchange: "HOSE",
    calendar: {
      version: "test",
      knownAt: 0,
      from: "2015-01-01",
      to: "2030-12-31",
      holidays: new Set(),
    },
    ...extra,
  });
}

describe("Tóm tắt một dòng", () => {
  it("có nhãn bằng chứng, Stage và tuổi nhịp khi đủ dữ liệu", () => {
    const m = model(300);
    const result = summary(m);

    expect(result.line.value).toContain(DESCRIPTION);
    expect(result.line.value).toContain("TEST");
    expect(result.line.value).toContain("phiên thứ");
    expect(result.line.value).toContain("Nhịp");
    expect(result.line.value).not.toContain("\n");
  });

  it("mã mới vẫn có độ phủ và đồng hồ phiên", () => {
    const result = model(20).summary;

    expect(result.coverage.value).toContain("20 D");
    expect(result.line.value).toContain("20 nến ngày");
    expect(result.line.value).toContain(DESCRIPTION);
    expect(result.line.value).not.toMatch(/S[1-4] D/);
  });

  it("mốc gần nhất được đưa vào tóm tắt khi không có nến", () => {
    const result = model(0, {
      observedAt: Date.parse("2024-04-19T16:00:00+07:00"),
      eventSnapshots: [{
        ticker: "TEST",
        knownAt: 0,
        archived: true,
        corporate: [{
          id: "E1",
          t: "TEST",
          ex: "2024-04-22",
          record: null,
          pay: null,
          disclosed: "2024-04-17",
          changed: null,
        }],
        earnings: [],
      }],
    }).summary;

    expect(result.line.value).toContain("không hưởng quyền");
    expect(result.line.value).toContain("còn 1 phiên");
    expect(result.asOf.value).toBeNull();
  });

  it("không chèn ngày giao dịch khuyến nghị hoặc xác suất đảo chiều", () => {
    const text = model(750).summary.line.value ?? "";

    expect(text).not.toMatch(/ngày mua|ngày bán|nên mua|nên bán|xác suất đảo chiều/i);
    expect(text).toContain("Mô tả, chưa kiểm định");
  });
});
