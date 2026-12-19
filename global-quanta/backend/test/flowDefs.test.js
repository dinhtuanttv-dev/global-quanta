import test from "node:test";
import assert from "node:assert/strict";
import {
  FLOW_DEFS_VERSION, phaseOf, scheduleFor, isContinuousMinute, isAuctionMinute, continuousMinutes, sessionExchange,
  exchangeByDate, TICK_COVERAGE_MIN, directionMethod, priorLargeThreshold, phaseVolumes, normalizeExchange,
} from "../src/market/flowDefs.js";
import { LR_MIN_COVERAGE } from "../src/market/scanner/ife.js";
import { BUCKETS } from "../src/market/scanner/intradayModel.js";

const hm = (h, m) => h * 60 + m;

test("phiên bản định nghĩa có mặt để ghi vào sổ", () => {
  assert.equal(FLOW_DEFS_VERSION, "fd-1");
});

// 3 sàn × 7 mốc giờ (nghiệm thu Sổ phiên PR 1).
const GRID = [
  ["08:59", "PRE", "PRE", "PRE"],
  ["09:05", "ATO", "LO", "LO"],
  ["09:15", "ATO", "LO", "LO"],
  ["10:30", "LO", "LO", "LO"],
  ["12:00", "BREAK", "BREAK", "BREAK"],
  ["14:35", "ATC", "ATC", "LO"],
  ["14:50", "ATC", "PLO", "LO"],
];
for (const [t, hose, hnx, upcom] of GRID) {
  test(`pha lúc ${t}: HOSE ${hose} · HNX ${hnx} · UPCoM ${upcom}`, () => {
    const [h, m] = t.split(":").map(Number);
    assert.equal(phaseOf("HOSE", hm(h, m), "2026-12-18"), hose);
    assert.equal(phaseOf("HNX", hm(h, m), "2026-12-18"), hnx);
    assert.equal(phaseOf("UPCOM", hm(h, m), "2026-12-18"), upcom);
  });
}

test("mốc biên: ATO HOSE gồm phút khớp 9:15, liên tục từ 9:16; ATC HNX gồm 14:45, PLO từ 14:46; UPCoM 15:00 còn liên tục", () => {
  assert.equal(phaseOf("HOSE", hm(9, 15)), "ATO");
  assert.equal(phaseOf("HOSE", hm(9, 16)), "LO");
  assert.equal(phaseOf("HOSE", hm(14, 29)), "LO");
  assert.equal(phaseOf("HOSE", hm(14, 30)), "ATC");
  assert.equal(phaseOf("HOSE", hm(14, 45)), "ATC");
  assert.equal(phaseOf("HNX", hm(14, 45)), "ATC");
  assert.equal(phaseOf("HNX", hm(14, 46)), "PLO");
  assert.equal(phaseOf("UPCOM", hm(15, 0)), "LO");
  assert.equal(phaseOf("UPCOM", hm(15, 1)), "AFTER");
  assert.equal(phaseOf("HOSE", null), null);
});

test("HOSE trùng đúng 17 khung cũ: ATO kết thúc 9:16, ATC bắt đầu 14:30", () => {
  assert.equal(BUCKETS[0].end, hm(9, 16));
  assert.equal(BUCKETS.at(-1).start, hm(14, 30));
  for (let m = hm(9, 0); m < hm(15, 0); m++) {
    const old = m < hm(9, 16) ? "ATO" : m >= hm(14, 30) ? "ATC" : (m >= hm(11, 30) && m < hm(13, 0)) ? "BREAK" : "LO";
    assert.equal(phaseOf("HOSE", m), old, `phút ${m}`);
  }
});

test("HNX 9:05 ngày 23/12 là khớp liên tục; cùng mã ngày 28/12 (đã sang HOSE) là ATO", () => {
  const moved = new Map([["SHS", { from: "HNX", to: "HOSE", effective: "2026-12-28" }]]);
  const exOld = sessionExchange({ symbol: "SHS", date: "2026-12-23", current: "HOSE", moved });
  const exNew = sessionExchange({ symbol: "SHS", date: "2026-12-28", current: "HOSE", moved });
  assert.equal(exOld, "HNX");
  assert.equal(exNew, "HOSE");
  assert.equal(isContinuousMinute(exOld, hm(9, 5), "2026-12-23"), true);
  assert.equal(isAuctionMinute(exNew, hm(9, 5), "2026-12-28"), true);
});

test("sàn theo phiên: ưu tiên dòng ngày; thiếu dòng hôm nay thì suy từ phiên trước + lịch chuyển sàn, không nhìn dòng sau", () => {
  const rows = [
    { date: "2026-12-22", exchange: "HNX" },
    { date: "2026-12-23", exchange: "HNX" },
    { date: "2026-12-29", exchange: "HOSE" },
  ];
  const m = exchangeByDate(rows, ["2026-12-22", "2026-12-23", "2026-12-28", "2026-12-29", "2026-12-30"]);
  assert.equal(m.get("2026-12-23"), "HNX");
  assert.equal(m.get("2026-12-28"), "HOSE"); // không có dòng: suy từ 23/12 HNX + chuyển sàn 28/12
  assert.equal(m.get("2026-12-29"), "HOSE");
  assert.equal(m.get("2026-12-30"), "HOSE");
  assert.equal(exchangeByDate([], ["2026-12-01"]).get("2026-12-01"), "HOSE");
  assert.equal(sessionExchange({ date: "2026-12-01", dailyExchange: "UPCOM" }), "UPCOM");
  assert.equal(sessionExchange({ date: "2026-12-01" }), "HOSE");
  assert.equal(sessionExchange({ symbol: "ABC", date: "2026-12-28", current: "HNX", lastDate: "2026-12-23" }), "HOSE");
});

test("chuẩn hoá tên sàn", () => {
  assert.equal(normalizeExchange("hnx"), "HNX");
  assert.equal(normalizeExchange("UPCoM"), "UPCOM");
  assert.equal(normalizeExchange("HNX_UPCOM"), "UPCOM");
  assert.equal(normalizeExchange(undefined), "HOSE");
});

test("số phút khớp liên tục theo sàn", () => {
  assert.equal(continuousMinutes("HOSE"), 224);
  assert.equal(continuousMinutes("HNX"), 240);
  assert.equal(continuousMinutes("UPCOM"), 271);
});

test("lịch đổi theo ngày: thay đổi có hiệu lực từ ngày ghi, phiên trước giữ lịch cũ", () => {
  const windows = [{ phase: "LO", start: hm(9, 0), end: hm(15, 0) }];
  const changes = [{ exchange: "HOSE", effective: "2027-03-01", windows }];
  assert.equal(phaseOf("HOSE", hm(9, 5), "2027-02-26", changes), "ATO");
  assert.equal(phaseOf("HOSE", hm(9, 5), "2027-03-01", changes), "LO");
  assert.equal(scheduleFor("HOSE", "2027-03-02", changes), windows);
});

test("một hằng số ngưỡng phủ tick, trùng với IFE", () => {
  assert.equal(TICK_COVERAGE_MIN, 0.6);
  assert.equal(TICK_COVERAGE_MIN, LR_MIN_COVERAGE);
  assert.equal(directionMethod(600, 1000), "LEE_READY");
  assert.equal(directionMethod(599, 1000), "BVC");
  assert.equal(directionMethod(10, 0), "BVC");
});

test("ngưỡng lệnh lớn chỉ từ phiên trước: thêm phiên t+1 không đổi ngưỡng phiên t", () => {
  const days = Array.from({ length: 30 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`, value: 100 + i }));
  const t = "2026-11-20";
  const base = priorLargeThreshold(days.filter((d) => d.date <= t), t);
  const withFuture = priorLargeThreshold([...days, { date: "2026-12-01", value: 1e9 }], t);
  assert.equal(base, withFuture);
  assert.equal(base, 109); // trung vị 19 phiên trước (100..118)
  // Chính phiên t không được dùng, dù số đo của nó rất lớn.
  assert.equal(priorLargeThreshold(days.map((d) => (d.date === t ? { ...d, value: 1e9 } : d)), t), base);
});

test("ngưỡng lệnh lớn: chưa đủ 10 phiên trước -> null; cửa sổ tối đa 60 phiên", () => {
  const few = Array.from({ length: 9 }, (_, i) => ({ date: `2026-10-0${i + 1}`, value: 50 }));
  assert.equal(priorLargeThreshold(few, "2026-10-20"), null);
  const many = Array.from({ length: 80 }, (_, i) => ({ date: `2026-${String(1 + Math.floor(i / 28)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`, value: i < 20 ? 1 : 10 }));
  assert.equal(priorLargeThreshold(many, "2027-01-01"), 10);
});

test("KL theo pha từ nến phút: HNX 9:00–9:15 vào khớp liên tục, PLO tách riêng", () => {
  const bar = (t, v) => ({ date: `2026-12-23T${t}`, volume: v });
  const bars = [bar("09:00", 10), bar("09:15", 20), bar("10:00", 30), bar("14:45", 40), bar("14:50", 50), bar("15:10", 5)];
  const hnx = phaseVolumes(bars, "HNX");
  assert.deepEqual(hnx, { ATO: 0, LO: 60, ATC: 40, PLO: 55, other: 0, total: 155 });
  const hose = phaseVolumes(bars, "HOSE");
  assert.deepEqual(hose, { ATO: 30, LO: 30, ATC: 95, PLO: 0, other: 0, total: 155 });
  const upcom = phaseVolumes(bars, "UPCOM");
  assert.deepEqual(upcom, { ATO: 0, LO: 150, ATC: 0, PLO: 0, other: 5, total: 155 });
});
