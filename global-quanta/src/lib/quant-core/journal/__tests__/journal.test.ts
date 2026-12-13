import { describe, expect, it } from "vitest";
import {
  DEFAULT_JOURNAL_SETTINGS, buildEpisodes, checkRules, detectMapping, equityCurve, excursion, findHeaderRow, groupStats, journalStats, maxDrawdown,
  outsideBand, parseCsv, parseDateTime, parseNumberVN, parseSide, rowsToFills, sortFills, weekdaysBetween, type Fill, type JournalSettings,
} from "..";

let n = 0;
const f = (o: Partial<Fill>): Fill => ({ id: `f${String(++n).padStart(3, "0")}`, ticker: "FPT", side: "B", date: "2026-12-01", qty: 1000, price: 100_000, fee: 150, tax: null, stop: null, ...o });
const S: JournalSettings = { ...DEFAULT_JOURNAL_SETTINGS, feeRate: 0.0015 };

describe("FIFO và vòng giao dịch", () => {
  it("mua 2 lần, bán 2 lần -> một vòng đóng; lãi sau phí và thuế 0,1%; R theo cắt lỗ", () => {
    const fills = [
      f({ date: "2026-12-01", qty: 1000, price: 100_000, fee: 150, stop: 95_000 }),
      f({ date: "2026-12-02", qty: 1000, price: 102_000, fee: 153 }),
      f({ side: "S", date: "2026-12-07", qty: 1500, price: 110_000, fee: 247.5 }),
      f({ side: "S", date: "2026-12-08", qty: 500, price: 108_000, fee: 81 }),
    ];
    const [e] = buildEpisodes(fills, S);
    expect(e.status).toBe("closed");
    expect(e.buyQty).toBe(2000);
    expect(e.avgBuy).toBe(101_000);
    const cost = 1000 * 100_000 + 150 + 1000 * 102_000 + 153;
    const proceeds = 1500 * 110_000 - 247.5 - 165_000 + 500 * 108_000 - 81 - 54_000;
    expect(e.taxes).toBe(165_000 + 54_000);
    expect(e.realizedPnl).toBeCloseTo(proceeds - cost, 6);
    expect(e.initialRisk).toBe((101_000 - 95_000) * 2000);
    expect(e.rMultiple).toBeCloseTo((proceeds - cost) / 12_000_000, 9);
    expect(e.holdingDays).toBe(7);
    expect(e.warnings.map((w) => w.code)).toEqual(["TAX_ESTIMATED", "TAX_ESTIMATED"]);
  });

  it("về 0 rồi mua lại -> vòng mới; còn mở thì giá vốn kèm phí", () => {
    const fills = [f({ date: "2026-11-02" }), f({ side: "S", date: "2026-11-10", price: 90_000, fee: 135, tax: 90_000 }), f({ date: "2026-11-20", qty: 500, price: 80_000, fee: 60 })];
    const eps = buildEpisodes(fills, S);
    expect(eps).toHaveLength(2);
    const open = eps.find((e) => e.status === "open")!;
    expect(open.openQty).toBe(500);
    expect(open.openCostPerShare).toBeCloseTo(80_000 + 60 / 500, 9);
    const closed = eps.find((e) => e.status === "closed")!;
    expect(closed.realizedPnl).toBe(1000 * 90_000 - 135 - 90_000 - (1000 * 100_000 + 150));
    expect(closed.rMultiple).toBeNull();
  });

  it("cùng ngày không có giờ: bán trước mua (chốt vòng cũ rồi mở vòng mới)", () => {
    const fills = [f({ date: "2026-11-02" }), f({ date: "2026-11-09", qty: 1000, price: 99_000 }), f({ side: "S", date: "2026-11-09", price: 101_000, tax: 0 })];
    expect(sortFills(fills).map((x) => x.side)).toEqual(["B", "S", "B"]);
    expect(buildEpisodes(fills, S).map((e) => e.status).sort()).toEqual(["closed", "open"]);
  });

  it("cảnh báo: bán trước T+2, bán vượt, thiếu phí, lô lẻ, bán không có lệnh mua", () => {
    const eps = buildEpisodes([
      f({ date: "2026-12-04", fee: null, qty: 150 }), // thứ Sáu
      f({ side: "S", date: "2026-12-07", qty: 200, fee: 0, tax: 0 }), // thứ Hai = 1 phiên làm việc
      f({ ticker: "HPG", side: "S", date: "2026-12-01" }),
    ], { ...S, feeRate: null });
    const fpt = eps.find((e) => e.ticker === "FPT")!;
    expect(fpt.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(["FEE_MISSING", "ODD_LOT", "OVERSELL", "T2"]));
    expect(fpt.sellQty).toBe(150);
    expect(eps.find((e) => e.ticker === "HPG")!.warnings[0].code).toBe("OVERSELL");
    expect(weekdaysBetween("2026-12-04", "2026-12-08")).toBe(2);
  });

  it("phí ước theo tỷ lệ khi file thiếu; cắt lỗ không thấp hơn giá mua thì không có R", () => {
    const [e] = buildEpisodes([f({ fee: null, stop: 100_000 }), f({ side: "S", date: "2026-12-05", fee: null, tax: null })], S);
    expect(e.fees).toBe(150_000 + 150_000); // 0,15% × 100 triệu mỗi chiều
    expect(e.rMultiple).toBeNull();
    expect(e.warnings.some((w) => w.code === "STOP_ABOVE_ENTRY")).toBe(true);
  });

  it("biên độ giá theo sàn", () => {
    expect(outsideBand(107_000, 100_000, "HOSE")).toBe(false);
    expect(outsideBand(108_000, 100_000, "HOSE")).toBe(true);
    expect(outsideBand(109_000, 100_000, "HNX")).toBe(false);
    expect(outsideBand(84_000, 100_000, "UPCOM")).toBe(true);
  });
});

describe("thống kê", () => {
  const ep = (pnl: number, r: number | null, exit: string) => ({ ...buildEpisodes([f({})], S)[0], key: exit + pnl, status: "closed" as const, exitDate: exit, realizedPnl: pnl, rMultiple: r, holdingDays: 5 });
  it("dưới 30 vòng: enough = false; tỷ lệ vẫn tính để test", () => {
    const st = journalStats([ep(100, 1, "2026-01-02"), ep(-50, -0.5, "2026-01-03"), ep(200, 2, "2026-01-04")]);
    expect(st.n).toBe(3);
    expect(st.enough).toBe(false);
    expect(st.winRate).toBeCloseTo(2 / 3);
    expect(st.profitFactor).toBe(6);
    expect(st.payoff).toBe(3);
    expect(st.avgR).toBeCloseTo(2.5 / 3);
    expect(st.expectancy).toBeCloseTo(250 / 3);
  });
  it("từ 30 vòng: enough = true", () => {
    expect(journalStats(Array.from({ length: 30 }, (_, i) => ep(i % 2 ? 10 : -5, null, `2026-02-${String(1 + (i % 28)).padStart(2, "0")}`))).enough).toBe(true);
  });
  it("đường lãi cộng dồn và sụt giảm", () => {
    expect(equityCurve([ep(100, null, "2026-01-02"), ep(-300, null, "2026-01-03"), ep(50, null, "2026-01-03")]).map((p) => p.equity)).toEqual([100, -150]);
    expect(maxDrawdown([100, -150, 50, 20])).toBe(-250);
  });
  it("MAE / MFE theo giá danh nghĩa và theo R", () => {
    const [e] = buildEpisodes([f({ stop: 95_000, fee: 0 }), f({ side: "S", date: "2026-12-05", price: 104_000, fee: 0, tax: 0 })], S);
    const x = excursion(e, [{ date: "2026-11-30", high: 1e9, low: 1 }, { date: "2026-12-01", high: 101_000, low: 97_000 }, { date: "2026-12-04", high: 106_000, low: 99_000 }])!;
    expect(x.maePct).toBeCloseTo(-0.03);
    expect(x.mfePct).toBeCloseTo(0.06);
    expect(x.maeR).toBeCloseTo(-0.6);
    expect(x.bars).toBe(2);
  });
  it("thống kê theo nhóm", () => {
    const g = groupStats([ep(100, 1, "2026-01-02"), ep(-50, null, "2026-01-03")], (e) => (e.realizedPnl > 0 ? ["A", "B"] : ["A"]));
    expect(g.map((x) => [x.key, x.n, x.nR])).toEqual([["A", 2, 1], ["B", 1, 1]]);
  });
});

describe("kỷ luật", () => {
  it("thiếu cắt lỗ, rủi ro quá lớn, bình quân giá xuống, cắt lỗ muộn, quá số vị thế", () => {
    const fills = [
      f({ id: "a1", date: "2026-12-01", stop: 90_000, qty: 2000 }),
      f({ id: "a2", date: "2026-12-02", price: 95_000 }),
      f({ id: "a3", side: "S", date: "2026-12-08", qty: 3000, price: 85_000, tax: 0 }),
      f({ id: "b1", ticker: "HPG", date: "2026-12-03", price: 30_000 }),
    ];
    const eps = buildEpisodes(fills, S);
    const rep = checkRules(eps, fills, { ...S, capital: 1_000_000_000, rules: { ...S.rules, maxOpenPositions: 1, maxRiskPct: 0.01 } });
    const fpt = rep.byEpisode.get(eps.find((e) => e.ticker === "FPT")!.key)!.map((v) => v.code);
    expect(fpt).toEqual(expect.arrayContaining(["RISK_TOO_BIG", "AVERAGING_DOWN", "SOLD_BELOW_STOP"]));
    const hpg = rep.byEpisode.get(eps.find((e) => e.ticker === "HPG")!.key)!.map((v) => v.code);
    expect(hpg).toEqual(expect.arrayContaining(["NO_STOP", "TOO_MANY_POSITIONS"]));
    expect(rep.checked).toBe(1);
    expect(rep.adherence).toBe(0);
  });
});

describe("đọc CSV", () => {
  it("ngoặc kép, dấu chấm phẩy, BOM; dòng tiêu đề sau dòng thông tin", () => {
    const text = "﻿Sổ lệnh khớp;Tài khoản ***123\n\nNgày GD;Mã CK;Mua/Bán;KL khớp;Giá khớp;Giá trị khớp;Phí GD;Thuế;Số hiệu lệnh\n05/12/2026;FPT;Mua;1.000;95,5;95.500.000;143.250;0;\"A-1\"\n08/12/2026;FPT;Bán;1.000;99,2;99.200.000;148.800;99.200;A-2\n;Tổng;;;;;;;\n";
    const rows = parseCsv(text);
    const h = findHeaderRow(rows);
    expect(h).toBe(1);
    const m = detectMapping(rows[h]);
    expect(m).toMatchObject({ date: 0, ticker: 1, side: 2, qty: 3, price: 4, fee: 6, tax: 7, orderNo: 8 });
    const r = rowsToFills(rows, h, m);
    expect(r.priceFactor).toBe(1000);
    expect(r.fills).toHaveLength(2);
    expect(r.fills[0]).toMatchObject({ ticker: "FPT", side: "B", date: "2026-12-05", qty: 1000, price: 95_500, fee: 143_250, orderNo: "A-1" });
    expect(r.fills[1]).toMatchObject({ side: "S", price: 99_200, tax: 99_200 });
    expect(r.errors).toEqual([]);
  });
  it("tiếng Anh, dấu phẩy, giá đồng; dòng lỗi có số dòng và lý do", () => {
    const rows = parseCsv('Date,Symbol,Side,Quantity,Price\n2026-12-01 09:15:02,hpg,BUY,"2,000","27,500"\n2026-13-01,HPG,SELL,100,28000\n2026-12-02,HPG,X,100,28000\n');
    const r = rowsToFills(rows, 0, detectMapping(rows[0]));
    expect(r.priceFactor).toBe(1);
    expect(r.fills[0]).toMatchObject({ ticker: "HPG", qty: 2000, price: 27_500, time: "09:15:02" });
    expect(r.errors).toEqual([{ row: 3, reason: "Không đọc được ngày" }, { row: 4, reason: "Không đọc được mua / bán" }]);
  });
  it("dấu ; nhận theo cả bảng: dòng thông tin đầu file có dấu phẩy, không có dấu ;", () => {
    const text = "SỔ LỆNH KHỚP\nTừ ngày 01/12/2026, đến ngày 10/12/2026\nNgày GD;Mã CK;Mua/Bán;KL khớp;Giá khớp\n05/12/2026;FPT;Mua;1.000;95,5\n08/12/2026;FPT;Bán;1.000;99,2\n";
    const rows = parseCsv(text);
    const h = findHeaderRow(rows);
    expect(rows[h]).toEqual(["Ngày GD", "Mã CK", "Mua/Bán", "KL khớp", "Giá khớp"]);
    const r = rowsToFills(rows, h, detectMapping(rows[h]));
    expect(r.errors).toEqual([]);
    expect(r.fills.map((x) => x.price)).toEqual([95_500, 99_200]);
  });
  it("cột mua / bán tên chung chung không chiếm nhầm Ngày giao dịch hay Số hiệu lệnh", () => {
    expect(detectMapping(["Ngày giao dịch", "Mã CK", "Loại", "KL khớp", "Giá khớp"])).toMatchObject({ date: 0, side: 2 });
    expect(detectMapping(["Số hiệu lệnh", "Ngày GD", "Mã CK", "M/B", "KL khớp", "Giá khớp"])).toMatchObject({ orderNo: 0, date: 1, side: 3 });
  });
  it("ngày tháng/ngày/năm (Excel tiếng Anh) nhận theo cả cột; yyyy/mm/dd", () => {
    const rows = parseCsv("Date,Symbol,Side,Quantity,Price\n12/05/2026,FPT,BUY,100,95000\n12/18/2026,FPT,SELL,100,99000\n");
    expect(rowsToFills(rows, 0, detectMapping(rows[0])).fills.map((x) => x.date)).toEqual(["2026-12-05", "2026-12-18"]);
    expect(parseDateTime("2026/12/13").date).toBe("2026-12-13");
  });
  it("giá trộn nghìn đồng và đồng: chỉ nhân dòng dưới 1.000", () => {
    const rows = parseCsv("Ngày GD;Mã CK;Mua/Bán;KL khớp;Giá khớp\n05/12/2026;FPT;Mua;100;95,5\n06/12/2026;FPT;Mua;100;96,1\n08/12/2026;FPT;Bán;100;99.200\n");
    expect(rowsToFills(rows, 0, detectMapping(rows[0])).fills.map((x) => x.price)).toEqual([95_500, 96_100, 99_200]);
  });
  it("thiếu cột bắt buộc -> một lỗi rõ", () => {
    const rows = parseCsv("Mã,KL\nFPT,100");
    expect(rowsToFills(rows, 0, detectMapping(rows[0])).errors[0].reason).toMatch(/Chưa chọn cột/);
  });
  it("số, chiều lệnh, ngày giờ", () => {
    expect([parseNumberVN("1.234.567"), parseNumberVN("1,5"), parseNumberVN("(2.000)"), parseNumberVN("x")]).toEqual([1234567, 1.5, -2000, null]);
    expect(["Mua", "NB", "sell", "Bán ra", "?"].map(parseSide)).toEqual(["B", "B", "S", "S", null]);
    expect(parseDateTime("31/02/2026")).toEqual({ date: null, time: null });
    expect(parseDateTime("1/12/2026 9:05")).toEqual({ date: "2026-12-01", time: "09:05" });
  });
});
