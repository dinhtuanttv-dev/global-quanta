// cycle3d v1.3 · các phần thêm ở giai đoạn B–E: tệp chọn tham số, biến thể chỉ theo hướng, mức bằng chứng của nhãn, sự kiện lần đầu,
// hiệu chuẩn, đăng ký trước và tệp khóa, quỹ đạo 3D, cửa sổ thời gian. Không dùng dữ liệu thị trường thật cho kết quả thống kê.
import { describe, it, expect } from "vitest";
import { CYCLE3D_BASE_CONFIG, CYCLE3D_CONFIG, CYCLE3D_RULE_VERSION, cycle3dConfigHash, validateSelected, windowProbOf, withSelected, type SelectedFile } from "../core/config";
import { directionOnly } from "../ensemble/consensus";
import { analyzeCycle3d, labelEvidence, summaryRow } from "../analyze";
import { timeCycleViews } from "../schools/timeCycle";
import { trajectory3d } from "../trajectory";
import { firstConsensus, rowAt, COOLDOWN_W } from "../validate/events";
import { completedRuns, medianOf, pickMinStrength, emptyHist, shuffledCloses } from "../validate/calibrate";
import { buildPrereg, verifyPrereg } from "../validate/prereg";
import { assertLock13Runnable, createLock13, markLock13Run } from "../validate/lock13";
import { buildPanel, consensusRows, evalPoints } from "../validate/panel";
import { collectSymbol } from "../validate/collect";
import { liftCi, diffObs, lockVerdicts } from "../validate/evaluate";
import { toBars } from "../validate/data";
import { synthBars } from "../../cong0/synthetic";
import { analyzeCong0 } from "../../cong0/analyze";
import { indexMap } from "../../cong0/gate1/execution";
import { aggregate } from "../../mtf3/series";
import type { ConsRow } from "../validate/panel";
import type { EnsembleRow, Cycle3DView } from "../core/contract";
import type { SchoolInput } from "../core/contract";

const sel = (values: SelectedFile["values"], extra: Partial<SelectedFile> = {}): SelectedFile => ({ ruleVersion: CYCLE3D_RULE_VERSION, status: "DA_CHON", values, ...extra });
const FULL = sel({ groups: [["cong0", "weinstein"]], weinsteinMedianAge: { M: 10, W: 20, D: 50 }, cong0MedianAgeW: 6, timeCycleMinStrength: { W: 0.6, D: 0.65 },
  timeCycleWindowProb: { edges: [0, 0.65, 0.75, 0.85], p: [null, 0.3, 0.4, 0.5] }, entry: { L: 13, W: 10, b: 0.02, w2: 5 } });

describe("tệp chọn tham số (core/selected.json)", () => {
  it("tệp trong repo còn TẠM: mọi khóa tạm vẫn trong danh sách", () => {
    expect(CYCLE3D_CONFIG.tam.sort()).toEqual([...CYCLE3D_BASE_CONFIG.tam].sort());
  });
  it("đủ khóa thì danh sách tạm rỗng, không sửa cấu hình gốc, hash đổi", () => {
    const c = withSelected(CYCLE3D_BASE_CONFIG, FULL);
    expect(c.tam).toEqual([]);
    expect(c.timeCycle.W.minStrength).toBe(0.6);
    expect(CYCLE3D_BASE_CONFIG.timeCycle.W.minStrength).toBe(0.55);
    expect(cycle3dConfigHash(c)).not.toBe(cycle3dConfigHash(CYCLE3D_BASE_CONFIG));
  });
  it("từ chối tệp sai: phiên bản, nhóm chồng nhau, điểm vào ngoài lưới, bảng xác suất lệch độ dài", () => {
    expect(validateSelected(sel({}, { ruleVersion: "c3d-1.2.0" })).length).toBe(1);
    expect(validateSelected(sel({ groups: [["cong0", "weinstein"], ["cong0", "wyckoff"]] }))[0]).toMatch(/một nhóm/);
    expect(validateSelected(sel({ groups: [["cong0", "elliott"]] })).length).toBe(1);
    expect(validateSelected(sel({ entry: { L: 9, W: 10, b: 0.02, w2: 5 } })).length).toBe(1);
    expect(validateSelected(sel({ timeCycleWindowProb: { edges: [0, 0.7], p: [0.2] } })).length).toBe(1);
    expect(validateSelected(sel({ timeCycleWindowProb: { edges: [0.7, 0.6], p: [0.2, 0.3] } })).length).toBe(1);
    expect(() => withSelected(CYCLE3D_BASE_CONFIG, sel({ cong0MedianAgeW: -1 }))).toThrow();
    expect(validateSelected(FULL)).toEqual([]);
  });
  it("xác suất cửa sổ theo nhóm độ mạnh", () => {
    const c = withSelected(CYCLE3D_BASE_CONFIG, FULL);
    expect(windowProbOf(c, 0.7)).toBe(0.3);
    expect(windowProbOf(c, 0.9)).toBe(0.5);
    expect(windowProbOf(c, 0.5)).toBe(null);
    expect(windowProbOf(CYCLE3D_BASE_CONFIG, 0.9)).toBe(null);
  });
});

const ballot = (st: string, school = "weinstein") => ({ school, state: st }) as never;
describe("biến thể chỉ theo hướng (H-ENS-1B)", () => {
  it("TANG khi ≥ 2 TANG, 0 GIAM, n ≥ 3; tích lũy / phân phối là trung tính", () => {
    expect(directionOnly([ballot("TANG"), ballot("TANG"), ballot("TICH_LUY")], 3)).toBe("TANG");
    expect(directionOnly([ballot("TANG"), ballot("TANG"), ballot("GIAM")], 3)).toBe(null);
    expect(directionOnly([ballot("TANG"), ballot("TANG")], 2)).toBe(null);
    expect(directionOnly([ballot("GIAM"), ballot("GIAM"), ballot("PHAN_PHOI")], 3)).toBe("GIAM");
  });
});

const ens = (p: Partial<EnsembleRow>): EnsembleRow => ({ frame: "W", majority: "TANG", k: 3, n: 4, label: "DONG_THUAN_3", flags: [], buyCap: "KHONG_DOI", huong: null, ...p });
describe("mức bằng chứng của nhãn đồng thuận", () => {
  const st = { "C3D/H-ENS-1": "DA_KIEM_DINH", "C3D/H-ENS-4": "KHONG_DAT" } as never;
  it("chỉ DONG_THUAN mang trạng thái ENS-1 / ENS-4; nhãn khác luôn MO_TA", () => {
    expect(labelEvidence(ens({}), st)).toBe("DA_KIEM_DINH");
    expect(labelEvidence(ens({ majority: "GIAM" }), st)).toBe("KHONG_DAT");
    expect(labelEvidence(ens({ label: "LECH_NGUOC" }), st)).toBe("MO_TA");
    expect(labelEvidence(ens({ label: "CHUA_RO" }), st)).toBe("MO_TA");
    expect(labelEvidence(ens({ majority: "TICH_LUY" }), st)).toBe("MO_TA");
  });
  it("dòng tóm tắt có hướng và trạng thái của hướng", () => {
    const r = summaryRow(analyzeCycle3d({ symbol: "S", daily: synthBars({ seed: 4 }) }));
    expect(r).toHaveProperty("huong");
    expect(r.trang_thai_huong).toBe("MO_TA");
  });
});

const crow = (i: number, up: boolean, wi = i): ConsRow => ({ t: i * 5, date: `2015-01-${String(1 + (i % 28)).padStart(2, "0")}`, wi, wDate: "", votes: [], s4: false, tc: null,
  e: ens(up ? {} : { label: "CHUA_RO", majority: null }) });
describe("sự kiện lần đầu đồng thuận", () => {
  it("chỉ tuần đầu của chuỗi liên tiếp, và không sự kiện mới trong 4 tuần sau", () => {
    const rows = [false, true, true, false, true, false, false, false, false, true].map((u, i) => crow(i, u));
    // i=1 sự kiện; i=4 trong cooldown (4 − 1 ≤ 4) nên bỏ; i=9 (9 − 1 > 4) nhận
    expect(firstConsensus(rows, "TANG", "a", { from: "0000", to: null })).toEqual([1, 9]);
    expect(COOLDOWN_W).toBe(4);
  });
  it("hàng trước không liền tuần (thiếu dữ liệu) thì vẫn là lần đầu", () => {
    const rows = [crow(0, true, 0), crow(1, true, 7)];
    expect(firstConsensus(rows, "TANG", "a", { from: "0000", to: null })).toEqual([0, 1]);
  });
  it("cooldown tính cả sự kiện ngoài khoảng (không để rìa khoảng sinh sự kiện giả)", () => {
    const rows = [crow(0, true), crow(1, false), crow(2, true)];
    rows[0].date = "2012-12-31"; rows[2].date = "2013-01-14";
    expect(firstConsensus(rows, "TANG", "a", { from: "2013-01-01", to: null })).toEqual([]);
  });
  it("rowAt trả hàng cuối có t ≤ phiên", () => {
    const rows = [crow(0, true), crow(1, true), crow(2, true)];
    expect(rowAt(rows, 4)?.t).toBe(0);
    expect(rowAt(rows, 5)?.t).toBe(5);
    expect(rowAt(rows, -1)).toBe(null);
  });
});

describe("hiệu chuẩn", () => {
  it("đoạn hoàn tất bỏ đoạn đầu, cuối và nhãn bỏ qua", () => {
    expect(completedRuns(["A", "A", "B", "B", "B", "NA", "C", "C"], ["NA"])).toEqual([3]);
    expect(medianOf([5, 1, 3])).toBe(3);
    expect(medianOf([])).toBe(null);
  });
  it("minStrength: giá trị nhỏ nhất có tỷ lệ rõ ≤ 20%", () => {
    const h = emptyHist();
    for (let i = 0; i < 100; i++) { h.bins[i] += 1; h.total++; }
    expect(pickMinStrength(h).value).toBe(0.8);
  });
  it("xáo trộn giữ điểm đầu và tập lợi suất", () => {
    const c = [10, 11, 12, 11, 13, 14];
    const s = shuffledCloses(c, 3);
    expect(s[0]).toBe(10);
    expect(s.length).toBe(c.length);
    expect(s[s.length - 1]).toBeCloseTo(14, 9);
  });
});

describe("đăng ký trước và tệp khóa", () => {
  const cfg = withSelected(CYCLE3D_BASE_CONFIG, FULL);
  const base = { cfg, specCommit: "abc1234", selectedSha256: "a".repeat(64), universe: { count: 2, listSha256: "b".repeat(64) }, createdAt: "2026-12-12T00:00:00Z" };
  it("từ chối khi còn khóa TẠM hoặc commit sai", () => {
    expect(() => buildPrereg({ ...base, cfg: CYCLE3D_BASE_CONFIG })).toThrow(/TẠM/);
    expect(() => buildPrereg({ ...base, specCommit: "HEAD" })).toThrow();
  });
  it("sha256 phát hiện sửa tay", () => {
    const p = buildPrereg(base);
    expect(verifyPrereg(p)).toBe(true);
    expect(verifyPrereg({ ...p, lockStart: "2024-01-01" })).toBe(false);
    expect(p.hypotheses.map((h) => h.id)).toContain("C3D/H-ENS-1B");
    expect(p.deviations.length).toBeGreaterThan(3);
  });
  it("tệp khóa chạy một lần; đổi cấu hình, dữ liệu hay đăng ký trước đều bị từ chối", () => {
    const p = buildPrereg(base);
    const lock = createLock13(p, cfg, "2026-06-30", "sha256:x", "2026-12-12");
    expect(() => assertLock13Runnable(lock, p, cfg, "sha256:x")).not.toThrow();
    expect(() => assertLock13Runnable(markLock13Run(lock, "t"), p, cfg, "sha256:x")).toThrow(/đã chạy/);
    expect(() => assertLock13Runnable(lock, p, cfg, "sha256:y")).toThrow(/dữ liệu/);
    expect(() => assertLock13Runnable(lock, p, withSelected(CYCLE3D_BASE_CONFIG, sel({ ...FULL.values, cong0MedianAgeW: 7 })), "sha256:x")).toThrow(/cấu hình/);
    const p2 = buildPrereg({ ...base, createdAt: "2026-12-13T00:00:00Z" });
    expect(() => assertLock13Runnable(lock, p2, cfg, "sha256:x")).toThrow(/đăng ký trước/);
    expect(() => createLock13(p, CYCLE3D_BASE_CONFIG, "2026-06-30", "sha256:x", "t")).toThrow();
    expect(() => createLock13(p, cfg, "2024-06-30", "sha256:x", "t")).toThrow();
  });
});

describe("quỹ đạo 3D theo giá", () => {
  const bars = synthBars({ seed: 21, repeat: 2 });
  it("Y, Z đúng định nghĩa (% so MA30, dốc MA30 trên 10 tuần)", () => {
    const tr = trajectory3d(bars, { weeks: 500 });
    const wk = aggregate(bars, "W");
    const p = tr.points[tr.points.length - 1];
    const i = wk.findIndex((w) => w.date.slice(0, 10) === p.date);
    const ma = (k: number) => wk.slice(k - 29, k + 1).reduce((s, w) => s + w.close, 0) / 30;
    expect(p.y).toBeCloseTo((wk[i].close / ma(i) - 1) * 100, 2);
    expect(p.z).toBeCloseTo(((ma(i) / ma(i - 10) - 1) / 10) * 100, 3);
  });
  it("nhân quả: điểm của các tuần cũ không đổi khi thêm nến", () => {
    const a = trajectory3d(bars.slice(0, 600), { weeks: 500 }), b = trajectory3d(bars, { weeks: 500 });
    const m = new Map(b.points.map((p) => [p.date, p]));
    for (const p of a.points) expect(m.get(p.date)).toEqual(p);
  });
});

describe("cửa sổ thời gian", () => {
  it("khung D không bao giờ hiện cửa sổ; khung W chỉ hiện khi H-ENS-3 đã kiểm định, kèm xác suất từ bảng", () => {
    const daily = synthBars({ seed: 9, repeat: 3 });
    const weekly = aggregate(daily, "W"), monthly = aggregate(daily, "M");
    const si: SchoolInput = { symbol: "S", daily, weekly, monthly, wClosed: weekly.length - 2, mClosed: monthly.length - 2 };
    const cfg = withSelected(CYCLE3D_BASE_CONFIG, sel({ timeCycleMinStrength: { W: 0.3, D: 0.3 }, timeCycleWindowProb: { edges: [0], p: [0.42] } }));
    const on = timeCycleViews(si, cfg, "DA_KIEM_DINH"), off = timeCycleViews(si, cfg, "MO_TA");
    const d = (vs: Cycle3DView[], f: string) => vs.find((v) => v.frame === f)!;
    expect(d(on, "D").window).toBe(null);
    expect(d(off, "W").window).toBe(null);
    if (d(on, "W").window) expect(d(on, "W").window!.prob).toBe(0.42);
  });
});

describe("kiểm định trên rổ tổng hợp (chỉ kiểm logic công cụ)", () => {
  const daily = synthBars({ seed: 41, repeat: 3, start: "2014-01-02" });
  const index = synthBars({ seed: 999, repeat: 3, start: "2014-01-02", vol: 0.008 });
  const c0 = analyzeCong0(daily, { ma: "TS" });
  const cfg = CYCLE3D_BASE_CONFIG;
  it("bảng tuần không nhìn trước: bảng dựng trên chuỗi đầy đủ trùng bảng dựng trên chuỗi đã cắt, ở các tuần trước điểm cắt", () => {
    const cut = Math.floor(daily.length * 0.7);
    const full = buildPanel("TS", daily, c0, cfg);
    const part = buildPanel("TS", daily.slice(0, cut), analyzeCong0(daily.slice(0, cut), { ma: "TS" }), cfg);
    const last = daily[cut - 1].date;
    const pick = (p: typeof full) => p.rows.filter((r) => r.date <= last).map((r) => JSON.stringify(r));
    expect(pick(part).length).toBeGreaterThan(10);
    expect(pick(full).slice(0, pick(part).length)).toEqual(pick(part));
    expect(evalPoints(daily).length).toBe(full.rows.length);
  }, 60_000);
  it("gom sự kiện chạy trọn, lưới điểm vào đủ 27 ô, tỷ lệ khớp trong [0; 1], phán quyết tập khóa nhỏ là KHÔNG KẾT LUẬN", () => {
    const panel = buildPanel("TS", daily, c0, cfg);
    const rows = consensusRows(panel, cfg.groups, cfg);
    const col = collectSymbol("TS", daily, c0, rows, indexMap(index), { range: { from: "2015-01-01", to: null }, draws: 50 });
    const keys = Object.keys(col.ent1);
    if (col.ens1.a.length) expect(keys.length).toBe(27);
    for (const xs of Object.values(col.ent1)) for (const x of xs) expect(Number.isFinite(x.d)).toBe(true);
    expect(col.ens3.hits).toBeLessThanOrEqual(col.ens3.n);
    const v = lockVerdicts([col], { calendar: index.map((b) => b.date), marketRegime: new Map(), halfDate: "2018-01-01", lockStart: "2015-01-01", reps: 100 });
    expect(v.map((x) => x.id).sort()).toEqual(["C3D/H-ENS-1", "C3D/H-ENS-1B", "C3D/H-ENS-2", "C3D/H-ENS-3", "C3D/H-ENS-4", "C3D/H-ENT-1", "C3D/H-ENT-2", "C3D/H-REG-1"]);
    for (const x of v) expect(x.verdict === "DAT").toBe(false); // n nhỏ: không được ra DAT
  }, 60_000);
  it("liftCi và diffObs", () => {
    expect(liftCi([{ hits: 0, pl: 0, n: 0 }]).lift).toBe(null);
    const l = liftCi([{ hits: 6, pl: 3, n: 10 }, { hits: 4, pl: 2, n: 10 }], 200);
    expect(l.lift).toBe(2);
    expect(diffObs([{ date: "a", value: 3 }], [{ date: "b", value: 1 }, { date: "c", value: 3 }])).toEqual([{ date: "a", value: 1 }]);
  });
  it("đọc tệp mtf3-fetch: nhân 1.000, bỏ nến hỏng, cắt ở mốc, bỏ trùng ngày", () => {
    const b = toBars({ bars: [["2020-01-03", 10, 11, 9, 10.5, 10.5, 1000, 1], ["2020-01-02", 10, 11, 9, 10, 10, 500, 1], ["2020-01-02", 1, 1, 1, 1, 1, 1, 1], ["2021-01-04", 10, 11, 9, 10, 10, 1, 1], ["bad", 1, 1, 1, 1, 1, 1, 1], ["2020-01-06", 10, 9, 11, 10, 10, 1, 1]] }, { to: "2020-12-31" });
    expect(b.map((x) => x.date)).toEqual(["2020-01-02", "2020-01-03"]);
    expect(b[1].close).toBe(10500);
  });
});
