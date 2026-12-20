
import { describe, expect, it } from "vitest";
import {
  DESCRIPTION,
  TIME_CENTER_VERSION,
  analysisFor,
  benchmark,
  buildTimeCenter,
  buildTimeCenterInWorker,
  buildTimeContext,
  calendarTime,
  circularPhaseDifference,
  closeTimestamp,
  convergeTime,
  cycleTime,
  drawdownTime,
  field,
  refreshTimeCenter,
  seasonTime,
  sessionTime,
  stageTime,
  structureTime,
  summary,
  technicalMarks,
  type InputBar,
  type TimeCenterInput,
  type TimeCenterModel,
} from "./index";

function bars(n: number): InputBar[] {
  const out: InputBar[] = [];

  for (let d = 0; out.length < n; d++) {
    const date = new Date(Date.UTC(2009, 0, 2 + d));

    if (date.getUTCDay() % 6 === 0) continue;

    const i = out.length;
    const close = 100 +
      7 * Math.sin(i * 0.17) +
      3 * Math.cos(i * 0.061) +
      i * 0.003;

    out.push({
      date: date.toISOString().slice(0, 10),
      open: close,
      high: close + 0.8,
      low: close - 0.8,
      close,
      volume: 1000 + i,
    });
  }

  return out;
}

function fixture(n = 750): TimeCenterInput {
  const data = bars(n);
  const observedAt = closeTimestamp(data[data.length - 1].date);

  return {
    ticker: "FPT",
    seriesTicker: "FPT",
    observedAt,
    bars: data,
    priceBasis: "Giá điều chỉnh giả lập",
    exchange: "HOSE",
    calendar: {
      from: "2009-01-01",
      to: "2024-12-31",
      holidays: new Set<string>(),
      knownAt: observedAt,
      version: "fixture",
    },
  };
}

/**
 * Oracle sao lại trình tự ghép model trước T-077.
 * Không gọi buildTimeCenter để tạo expected.
 */
function originalModel(input: TimeCenterInput): TimeCenterModel {
  const context = buildTimeContext(input);
  const analysis = analysisFor(context, input);
  const structure = structureTime(context, analysis);
  const stage = stageTime(context, analysis);
  const cycle = cycleTime(context);
  const season = seasonTime(context);
  const calendar = calendarTime(context, input);
  const session = sessionTime(context);

  const convergence = convergeTime(context, [
    ...technicalMarks(context, structure, stage),
    ...calendar.marks,
  ]);

  return {
    version: TIME_CENTER_VERSION,
    evidence: field(DESCRIPTION, "Không công bố dự báo ngày giao dịch"),
    context,
    structure,
    stage,
    cycle,
    season,
    calendar,
    session,
    convergence,
    summary: summary({
      context,
      structure,
      stage,
      calendar,
      session,
    }),
  };
}

describe("Hợp đồng tích hợp Trung tâm Thời gian v2", () => {
  it("v2 tắt cho đầu ra giống hệt fixture v1, kể cả hình dạng đối tượng", () => {
    const input = fixture();
    const expected = originalModel(input);

    const omitted = buildTimeCenter(input);
    const disabled = buildTimeCenter({
      ...input,
      v2: false,
      longDaily: bars(1200),
      benchmarkDaily: bars(800),
      sourceSnapshots: [],
    });

    expect(omitted).toStrictEqual(expected);
    expect(disabled).toStrictEqual(expected);
    expect(Object.hasOwnProperty.call(disabled, "v2")).toBe(false);
    expect(buildTimeCenterInWorker(input)).toStrictEqual(expected);
  });

  it("nguồn dài mở khung W nhưng không thay tuổi gần đây hoặc nến chart", () => {
    const full = fixture(3481);
    const recent = {
      ...full,
      bars: full.bars.slice(-750),
    };

    const before = buildTimeCenter(recent);
    const after = buildTimeCenter({
      ...recent,
      v2: true,
      longDaily: full.bars,
    });

    expect(after.v2?.longHistory.used).toBe(true);
    expect(after.v2?.longHistory.nD).toBe(3481);
    expect(after.context.closedDaily).toStrictEqual(before.context.closedDaily);
    expect(after.context.nD.value).toBe(750);
    expect(after.context.dataThrough).toBe(before.context.dataThrough);

    expect(after.structure.D.minor.age)
      .toStrictEqual(before.structure.D.minor.age);

    expect(after.structure.D.minor.pivotDate)
      .toStrictEqual(before.structure.D.minor.pivotDate);

    expect(after.stage.D.age).toStrictEqual(before.stage.D.age);
    expect(after.stage.W30.age).toStrictEqual(before.stage.W30.age);
    expect(after.cycle.D).toStrictEqual(before.cycle.D);

    expect(after.stage.W.availableBars.value).toBeGreaterThanOrEqual(220);
    expect(after.stage.W.stage.value).not.toBeNull();
    expect(after.stage.M.stage.quality).toBe("na");
    expect(after.stage.M.stage.reason).toContain("220 tháng");
    expect(after.stage.M.stage.reason).toContain(
      String(after.v2!.longHistory.nM),
    );

    expect(after.cycle.W.version).toBe("c3d-1.3.0");
    expect(after.cycle.W.requiredBars.value).toBe(101);
    expect(after.cycle.W.availableBars.value).toBe(after.v2!.longHistory.nW);
    expect(after.cycle.W.window.value).toBeNull();

    const ref = after.v2!.swings.D.minor;

    expect(ref.durations.length)
      .toBe(after.structure.D.minor.history.n.value);

    expect(ref.atRisk).toBe(ref.durations.filter(
      x => x > (after.structure.D.minor.age.value ?? Infinity),
    ).length);

    expect(after.v2!.answers.length).toBeLessThanOrEqual(6);
    expect(after.evidence.value).toBe("Mô tả, chưa kiểm định");
  });

  it("đối chiếu thất bại giữ nguồn TA cho toàn bộ thống kê", () => {
    const full = fixture(1800);
    const recent = { ...full, bars: full.bars.slice(-750) };

    const changed = full.bars.map((b, i) => i < 1400 ? b : {
      ...b,
      open: b.open * 2,
      high: b.high * 2,
      low: b.low * 2,
      close: b.close * 2,
    });

    const a = buildTimeCenter({ ...recent, v2: true });
    const b = buildTimeCenter({ ...recent, v2: true, longDaily: changed });

    expect(b.v2!.longHistory.basis.status).toBe("mismatch");
    expect(b.v2!.longHistory.used).toBe(false);
    expect(b.structure).toStrictEqual(a.structure);
    expect(b.stage).toStrictEqual(a.stage);
    expect(b.cycle).toStrictEqual(a.cycle);
    expect(b.season).toStrictEqual(a.season);
  });

  it("tiền tố bất biến cho cả nguồn dài, benchmark và kết quả worker", () => {
    const all = bars(1900);
    const prefix = all.slice(0, 1700);
    const input = fixture(1700);

    const a: TimeCenterInput = {
      ...input,
      bars: prefix.slice(-750),
      v2: true,
      longDaily: prefix,
      benchmarkDaily: prefix.slice(-750),
    };

    const b: TimeCenterInput = {
      ...a,
      bars: [...a.bars, ...all.slice(1700)],
      longDaily: all,
      benchmarkDaily: all.slice(950),
    };

    expect(buildTimeCenterInWorker(b))
      .toStrictEqual(buildTimeCenterInWorker(a));
  });

  it("luồng đồng bộ không chạy bootstrap, worker chạy và trả kết quả lặp lại", () => {
    const input = { ...fixture(750), v2: true };

    const main = buildTimeCenter(input);
    const worker = buildTimeCenterInWorker(input);

    expect(main.v2!.season.inferenceMode).toBe("descriptive");
    expect(main.season.weekdays[0].inference?.bootstrapN).toBe(0);

    expect(worker.v2!.season.inferenceMode).toBe("worker");
    expect(worker.season.weekdays[0].inference!.bootstrapN)
      .toBeGreaterThan(0);

    expect(buildTimeCenterInWorker(input)).toStrictEqual(worker);
  });

  it("ghép lại ngày thanh toán không tính lại thống kê nặng", () => {
    const input = { ...fixture(750), v2: true };
    const base = buildTimeCenterInWorker(input);

    const next = refreshTimeCenter(base, {
      observedAt: input.observedAt + 1000,
      purchaseDate: base.context.dataThrough,
    });

    expect(next.season).toBe(base.season);
    expect(next.structure).toBe(base.structure);
    expect(next.v2!.swings).toBe(base.v2!.swings);
    expect(next.calendar.settlement.purchaseDate.value)
      .toBe(base.context.dataThrough);
  });
});

describe("So với VN-Index", () => {
  it("căn theo ngày dù hai chuỗi có độ dài và thứ tự khác nhau", () => {
    const input = fixture(300);
    const ctx = buildTimeContext(input);

    const market = input.bars
      .slice(30)
      .map(x => ({
        ...x,
        open: x.open * 10,
        high: x.high * 10,
        low: x.low * 10,
        close: x.close * 10,
      }))
      .reverse();

    const r = benchmark(ctx, market);

    expect(r.commonDates).toBe(270);
    expect(r.stockOnly).toBe(30);
    expect(r.indexOnly).toBe(0);
    expect(r.through).toBe(ctx.dataThrough);
    expect(r.correlation60.value).toBeCloseTo(1, 8);
    expect(r.stock.age.value).not.toBeNull();
    expect(r.index.age.value).not.toBeNull();
    expect(r.warnings.length).toBeGreaterThan(0);
  });

  it("thiếu một phiên trong cửa sổ cuối không nối qua khoảng trống", () => {
    const input = fixture(300);
    const ctx = buildTimeContext(input);
    const market = input.bars.filter((_, i) => i !== 280);

    const r = benchmark(ctx, market);

    expect(r.stockOnly).toBe(1);
    expect(r.correlation60.value).toBeNull();
    expect(r.phaseDifferenceDeg.value).toBeNull();
  });

  it("nguồn VN-Index stale không trả giá trị so sánh", () => {
    const input = fixture(300);
    const ctx = buildTimeContext(input);

    const r = benchmark(ctx, input.bars, {
      ticker: "VNINDEX",
      stale: true,
    });

    expect(r.through).toBeNull();
    expect(r.correlation60.quality).toBe("na");
    expect(r.phaseDifferenceDeg.quality).toBe("na");
  });

  it("chênh pha đi qua biên 0/360 đúng chiều", () => {
    expect(circularPhaseDifference(10, 350)).toBeCloseTo(20);
    expect(circularPhaseDifference(350, 10)).toBeCloseTo(-20);
    expect(circularPhaseDifference(90, 90)).toBeCloseTo(0);
  });

  it("chuỗi hằng không có tương quan và pha hợp lệ", () => {
    const input = fixture(300);
    const ctx = buildTimeContext(input);

    const market = input.bars.map(x => ({
      ...x,
      open: 100,
      high: 101,
      low: 99,
      close: 100,
    }));

    const r = benchmark(ctx, market);

    expect(r.correlation60.value).toBeNull();
    expect(r.phaseDifferenceDeg.value).toBeNull();
  });
});

describe("Thời lượng hồi cứu dưới đỉnh", () => {
  function prices(values: number[]) {
    return bars(values.length).map((b, i) => ({
      ...b,
      open: values[i],
      high: values[i],
      low: values[i],
      close: values[i],
    }));
  }

  it("ví dụ tay có hai đợt hoàn tất và một đợt chưa hồi phục", () => {
    const input = prices([100, 90, 80, 100, 110, 99, 111, 100, 105]);
    const result = drawdownTime(input);

    expect(result.n).toBe(2);
    expect(result.censoredN).toBe(1);
    expect(result.completed[0].depth).toBeCloseTo(-0.2);
    expect(result.completed[0].underwaterSessions).toBe(2);
    expect(result.completed[0].recoverySessions).toBe(3);
    expect(result.completed[0].recoveryDate).toBe(input[3].date);

    expect(result.completed[1].depth).toBeCloseTo(-0.1);
    expect(result.completed[1].underwaterSessions).toBe(1);
    expect(result.completed[1].recoverySessions).toBe(2);

    expect(result.current?.peakClose).toBe(111);
    expect(result.current?.troughClose).toBe(100);
    expect(result.current?.underwaterSessions).toBe(2);
    expect(result.current?.recoveryDate).toBeNull();
    expect(result.current?.recoverySessions).toBeNull();
    expect(result.current?.currentDepth).toBeCloseTo(105 / 111 - 1);
    expect(result.recoveryHistory.n.value).toBe(2);
    expect(result.recoveryHistory.median.value).toBeNull();
  });

  it("hai đỉnh bằng nhau chọn đỉnh gần nhất", () => {
    const input = prices([100, 100, 90, 100]);
    const result = drawdownTime(input);

    expect(result.n).toBe(1);
    expect(result.completed[0].peakDate).toBe(input[1].date);
    expect(result.completed[0].recoverySessions).toBe(2);
    expect(result.current).toBeNull();
    expect(result.currentDepth.value).toBe(0);
  });

  it("chuỗi tăng liên tục không có đợt dưới đỉnh", () => {
    const result = drawdownTime(prices([100, 101, 102, 103]));

    expect(result.n).toBe(0);
    expect(result.current).toBeNull();
    expect(result.currentUnderwater.value).toBe(0);
  });

  it("mười đợt hoàn tất mới công bố trung vị", () => {
    const values = [100];

    for (let i = 0; i < 10; i++) values.push(90, 100);

    const result = drawdownTime(prices(values));

    expect(result.n).toBe(10);
    expect(result.recoveryHistory.median.value).toBe(2);
    expect(result.recoveryHistory.p25.value).toBeNull();
  });

  it("chuỗi rỗng không diễn giải thành đang ở đỉnh", () => {
    const result = drawdownTime([]);

    expect(result.currentUnderwater.value).toBeNull();
    expect(result.currentDepth.value).toBeNull();
  });
});

/**
 * Đo riêng bằng Vitest trên máy tham chiếu.
 *
 * 1. Chạy npx tsc --noEmit.
 * 2. Chạy npx vitest run src/lib/time-center tests/time-center.
 * 3. Bỏ .skip của phép đo dưới đây khi đo hiệu năng.
 * 4. Chạy riêng tệp này, một worker, không bật coverage.
 * 5. Đo thêm Chrome Performance và Memory trên module worker thật.
 *
 * So sánh bản v1 với v2 cho cùng 750 D gần đây và 3.481 D dài.
 * Báo trung vị, P95, cực đại, heap đỉnh và heap giữ lại sau GC.
 * Không dùng kích thước JSON để thay thế số đo heap.
 *
 * CLAUDE-KIỂM: Ngân sách nghiệm thu là 150 ms/mã và bộ nhớ tăng
 * dưới 5 MB. Chưa xác nhận hai giới hạn trên toàn bộ bản tích hợp.
 * Trong phiên tư vấn chỉ đọc, tsc của repo trước thay đổi đã qua.
 * Nhân lấy mẫu được chạy thử trong bộ nhớ trên dữ liệu giả lập.
 * Chưa chạy Vitest trên các tệp đề xuất hoặc đo heap worker tích hợp.
 */
describe.skip("Ngân sách hiệu năng T-077", () => {
  it("đo phần tăng thêm khi bật lịch sử dài và thống kê worker", () => {
    const full = fixture(3481);

    const recent: TimeCenterInput = {
      ...full,
      bars: full.bars.slice(-750),
    };

    const upgraded: TimeCenterInput = {
      ...recent,
      v2: true,
      longDaily: full.bars,
      benchmarkDaily: recent.bars,
    };

    for (let i = 0; i < 3; i++) {
      buildTimeCenterInWorker(recent);
      buildTimeCenterInWorker(upgraded);
    }

    const samples: number[] = [];

    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      const model = buildTimeCenterInWorker(upgraded);
      const elapsed = performance.now() - t0;

      expect(model.v2?.longHistory.used).toBe(true);
      samples.push(elapsed);
    }

    samples.sort((a, b) => a - b);

    const median = (samples[9] + samples[10]) / 2;
    const p95 = samples[18];
    const maximum = samples[19];

    console.info({
      medianMs: median,
      p95Ms: p95,
      maximumMs: maximum,
      n: samples.length,
    });

    expect(p95).toBeLessThanOrEqual(150);
  }, 30_000);
});
