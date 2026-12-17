// A5 (docs/than-den/07 C9–C11, R50): so sánh, cảnh báo giá, gợi ý hỏi tiếp — phần thuần.
import { describe, expect, it } from "vitest";
import { MAX_PINS, compareCards, isPinned, togglePin, type TickerCard } from "./compare";
import { alertDraft, parsePriceVi } from "./priceAlert";
import { followUps, MAX_FOLLOW_UPS } from "./followUps";
import type { AskAnswer, WishesDoc } from "./types";

const card = (ticker: string, over: Partial<TickerCard> = {}): TickerCard => ({
  kind: "ticker", version: "genie-card-1", ticker, asOf: "2026-12-16", sessionsBehind: 0, placeVi: "Danh mục Elite HL", close: 100_000,
  rows: [
    { id: "hl", labelVi: "Elite HL", valueVi: "Hạng 2", evidence: "exploratory" },
    { id: "pz", labelVi: "Vị trí giá", valueVi: "Trong vùng mua", evidence: "descriptive" },
  ],
  risk: null, sources: [{ id: "elite-decision", labelVi: "Elite HL", asOf: "2026-12-16" }], focus: null, ...over,
});

describe("compare (C9, R50)", () => {
  it("ghim theo mã, tối đa 2; bấm lại là bỏ ghim; mã thứ ba bị từ chối", () => {
    let p = togglePin([], card("FPT"));
    p = togglePin(p, card("VPL"));
    expect(p.map((x) => x.ticker)).toEqual(["FPT", "VPL"]);
    expect(togglePin(p, card("HPG"))).toBe(p);
    expect(p).toHaveLength(MAX_PINS);
    const fptLater = card("FPT", { asOf: "2026-12-17" });
    expect(togglePin(p, fptLater).map((x) => x.ticker)).toEqual(["VPL"]);
    expect(isPinned(p, "FPT")).toBe(true);
    expect(isPinned(p, "HPG")).toBe(false);
  });

  it("cùng phiên: so từng trường cùng id; trường chỉ một thẻ có -> ô trống ở thẻ kia; không có điểm / thứ hạng", () => {
    const b = card("VPL", { rows: [{ id: "pz", labelVi: "Vị trí giá", valueVi: "Trên vùng mua", evidence: "descriptive" }, { id: "rrg", labelVi: "RRG ngành", valueVi: "Dẫn", evidence: "descriptive" }] });
    const c = compareCards(card("FPT"), b);
    expect(c.ok).toBe(true);
    if (!c.ok) throw new Error("phải so được");
    expect(c.rows.map((r) => r.id)).toEqual(["hl", "pz", "rrg"]);
    expect(c.rows[0].b).toBeNull();
    expect(c.rows[1].a?.valueVi).toBe("Trong vùng mua");
    expect(c.rows[1].b?.valueVi).toBe("Trên vùng mua");
    expect(c.rows[2].a).toBeNull();
    expect(Object.keys(c)).toEqual(["ok", "asOf", "rows"]);
  });

  it("khác phiên: không so, nói rõ hai phiên", () => {
    const c = compareCards(card("FPT", { asOf: "2026-12-15" }), card("VPL"));
    expect(c.ok).toBe(false);
    if (c.ok) throw new Error("không được so");
    expect(c.reasonVi).toContain("15/12");
    expect(c.reasonVi).toContain("16/12");
    expect(c.reasonVi).toContain("không so");
  });
});

describe("priceAlert (C10)", () => {
  it("đọc mức giá kiểu Việt Nam; số lẻ / chữ / rỗng -> null", () => {
    expect(parsePriceVi("100.000")).toBe(100_000);
    expect(parsePriceVi("100 000 đ")).toBe(100_000);
    expect(parsePriceVi("96200")).toBe(96_200);
    expect(parsePriceVi("1.234.500")).toBe(1_234_500);
    expect(parsePriceVi("100,5")).toBeNull();
    expect(parsePriceVi("10.00")).toBeNull();
    expect(parsePriceVi("abc")).toBeNull();
    expect(parsePriceVi("")).toBeNull();
    expect(parsePriceVi("0")).toBeNull();
  });

  it("mức trên giá -> đóng cửa ≥; dưới -> ≤; luôn kiểm theo giá đóng cửa (close: true)", () => {
    const up = alertDraft("VPL", 96_200, "2026-12-16", "100.000");
    expect(up.ok).toBe(true);
    if (!up.ok) throw new Error();
    expect(up.draft.condition).toEqual({ type: "level", price: 100_000, side: "above", close: true });
    expect(up.draft).toMatchObject({ symbol: "VPL", kind: "price", timeframe: "D" });
    expect(up.previewVi).toContain("đóng cửa ≥ 100.000 đ");
    expect(up.previewVi).toContain("+4,0%");
    expect(up.previewVi).toContain("phiên 16/12");
    const down = alertDraft("VPL", 96_200, "2026-12-16", "90000");
    expect(down.ok).toBe(true);
    if (!down.ok) throw new Error();
    expect(down.draft.condition.side).toBe("below");
    expect(down.previewVi).toContain("đóng cửa ≤ 90.000 đ");
    expect(down.previewVi).toContain("-6,4%");
  });

  it("chặn: không có giá đóng cửa, trùng giá, quá xa ±50%, gõ sai", () => {
    expect(alertDraft("VPL", null, null, "100000")).toMatchObject({ ok: false });
    expect(alertDraft("VPL", 96_200, "2026-12-16", "96.200")).toMatchObject({ ok: false });
    const far = alertDraft("VPL", 96_200, "2026-12-16", "962.000");
    expect(far.ok).toBe(false);
    if (far.ok) throw new Error();
    expect(far.errorVi).toContain("quá xa");
    expect(alertDraft("VPL", 96_200, "2026-12-16", "abc")).toMatchObject({ ok: false });
  });
});

describe("followUps (C11)", () => {
  const ans = (intent: string): AskAnswer => ({ version: "ASK-v1", intent, text: "x", focus: null, sources: [], genieState: "speaking" });
  const wishes = { wishes: [{ symbol: "VPI" }, { symbol: "NAF" }, { symbol: "FPT" }] } as unknown as WishesDoc;

  it("theo ý định; không quá 3; không gợi lại câu đã hỏi; không gợi lại chính mã vừa hỏi", () => {
    expect(followUps(ans("TICKER"), "VPI", ["VPI thế nào?"], wishes)).toEqual(["Thị trường hôm nay?", "NAF thế nào?", "Điều ước hôm nay"]);
    expect(followUps(ans("MARKET"), null, ["Thị trường hôm nay?"], wishes)).toEqual(["Điều ước hôm nay", "Tiền mặt", "VPI thế nào?"]);
    expect(followUps(ans("WISHES"), null, ["điều ước hôm nay"], wishes)).toEqual(["VPI thế nào?", "NAF thế nào?", "Đèn nhớ: điều ước đúng sai thế nào?"]);
    expect(followUps(ans("CASH"), null, ["thị trường hôm nay"], wishes)).toEqual(["Điều ước hôm nay"]);
    for (const i of ["TICKER", "MARKET", "WISHES", "CASH", "LEDGER", "HELP"]) expect(followUps(ans(i), null, [], wishes).length).toBeLessThanOrEqual(MAX_FOLLOW_UPS);
  });

  it("chưa có trả lời -> không gợi ý; không có khay điều ước -> chỉ câu chung", () => {
    expect(followUps(null, null, [], wishes)).toEqual([]);
    expect(followUps(ans("TICKER"), "VPL", [], null)).toEqual(["Thị trường hôm nay?", "Điều ước hôm nay"]);
  });
});
