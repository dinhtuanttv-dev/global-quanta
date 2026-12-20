import {
  scaler,
  type P3,
} from "../../../kqkd/canvas3d";
import {
  BASE,
  baseAt,
  compactBase,
} from "../../../quant-core/mtf3/bases";
import {
  axis,
  createView,
  fmt,
  target,
  WHITE,
} from "./overlay";
import type {
  SpaceSource,
  Mtf3SpaceOpts,
  VcpTableData,
  VcpPoint,
  SpaceBar,
} from "./types";

/**
 * Mô tả bổ sung theo T-092.
 * KL[i] / SMA50(KL)[i-1].
 * Cho phép 20–49 kỳ trước, đánh dấu partial tại VcpPoint.
 * Giữ nguyên dryUp của engine, vốn gồm cả phiên cuối.
 */
export function relativeVolume(
  bars: readonly SpaceBar[],
  i: number,
) {
  const n = Math.min(i, BASE.volAvg);

  if (n < 20) return null;

  let sum = 0;

  for (let j = i - n; j < i; j++) {
    sum += bars[j].volume;
  }

  if (!(sum > 0)) return null;

  const r = bars[i].volume / (sum / n);

  return r >= 0 && Number.isFinite(r) ? r : null;
}

export function vcpScene(s: SpaceSource, o: Mtf3SpaceOpts) {
  const tf = o.vcpTf;
  const f = s.a?.[tf];
  const t = s.end[tf];

  // baseAt kiểm tra t < BASE.minBars với t là chỉ số từ 0.
  // Giữ đúng hành vi engine ở biên 15 nến.
  const raw = f && t >= 0 ? baseAt(f, t) : null;

  const b = f
    ? compactBase(f, raw)
    : s.snapshot?.bases?.[tf];

  const table: VcpTableData = {
    kind: "vcp",
    tf,
    available: false,
    footprint: b?.footprint ?? null,
    patternLabel: b?.patternLabel ?? null,
    bars: b?.bars ?? 0,
    depthPct: b?.depthPct ?? null,
    dryUp: b?.dryUp ?? null,
    vcpEngine: !!b?.vcp,
    vShape: !!b?.vShape,
    valid: !!b?.valid,
    baseCount: b?.baseCount ?? null,
    undercutCount: b?.undercuts.length ?? 0,
    hasVolume: false,
    warnings: [...(b?.reasons ?? [])],
    pivot: b?.pivot ?? null,
    breakout: b?.breakout ?? null,
    arcs: [],
    points: [],
    h3Label:
      "H3 ngoài mẫu: −2,80% [−5,31%; −0,46%] · KHÔNG ĐẠT",
  };

  const v = createView(s, table);
  const { scene, overlay, meta } = v;

  if (
    !b ||
    !(b.leftHigh > 0) ||
    !s.asOfUsed ||
    b.to > s.asOfUsed ||
    (b.breakout && b.breakout.date > s.asOfUsed)
  ) {
    meta.emptyReason =
      "Chưa có vùng củng cố đang hình thành. Xem Quỹ đạo chu kỳ.";

    return v;
  }

  const left = raw?.leftHigh ?? b.leftHigh;

  // Mô tả bổ sung. Giá so với đỉnh trái, đơn vị phần trăm.
  const pct = (p: number) => (p / left - 1) * 100;

  const bars = f?.r.bars ?? [];
  const cap = tf === "D" ? BASE.maxBars : 65;

  // CLAUDE-KIỂM: bases.ts dùng BASE.maxBars cho cả D và W,
  // đồng thời tính weeks = round(nb / 5) ở cả hai khung.
  // Giữ footprint nguyên bản để parity, giới hạn hình W ở 65 kỳ.
  const end = raw
    ? Math.max(raw.end, raw.breakout?.index ?? -1)
    : -1;

  const start = raw
    ? Math.max(raw.start, end - cap + 1)
    : 0;

  const until =
    b.breakout && b.breakout.date > b.to
      ? b.breakout.date
      : b.to;

  const dates = raw
    ? bars.slice(start, end + 1).map(x => x.date)
    : (s.snapshot?.ribbon.lines[tf].dates ?? [])
        .filter(d => d >= b.from && d <= until)
        .slice(-cap);

  if (
    !raw &&
    (
      dates.length < Math.min(cap, b.bars) ||
      !dates.includes(until)
    )
  ) {
    // CLAUDE-KIỂM: snapshot mặc định chỉ giữ 260 ngày.
    // Không suy đoán số phiên trong phần lịch sử bị thiếu.
    meta.notices.push(
      "Phác khung theo thứ tự các mốc có ngày, thiếu lịch phiên đầy đủ",
    );

    const marks = [
      b.from,
      b.to,
      until,
      b.lowDate,
      b.pivotDate,
      ...b.undercuts,
      ...b.contractions.flatMap(c => [c.hiDate, c.loDate]),
    ];

    dates.splice(
      0,
      dates.length,
      ...Array.from(new Set(marks)).sort().slice(-cap),
    );
  }

  const index = new Map(
    dates.map((d, i) => [d, i]),
  );

  const X = scaler(0, dates.length - 1);
  const points = new Map<string, VcpPoint>();
  const cuts = new Set(b.undercuts);

  let min = pct(raw?.low ?? b.low);

  if (raw && f) {
    const change = (i: number) =>
      i
        ? (bars[i].close - bars[i - 1].close) /
          bars[i - 1].close
        : 0;

    let s2 = t + 1;
    let worst = -1;
    let minChange = 0;

    // Xác định đúng chuỗi S2 hiện tại.
    // Không đưa các phiên thuộc S2 cũ vào phép so sánh.
    while (
      s2 > 0 &&
      f.stage.stage[s2 - 1] === "S2"
    ) s2--;

    // max-down độc lập với kỷ lục khối lượng.
    for (let i = s2; i <= t; i++) {
      const delta = change(i);

      if (delta < minChange) {
        minChange = delta;
        worst = i;
      }
    }

    for (let i = start; i <= end; i++) {
      const bar = bars[i];
      const r = relativeVolume(bars, i);
      const ret = change(i);

      // ±2%, 2× và 3× là tham số mô tả bổ sung.
      // Không phải hằng số sách hoặc điều kiện của baseAt.
      // Gap tăng được định nghĩa là mở cửa vượt đỉnh kỳ trước.
      const p: VcpPoint = {
        date: bar.date,
        close: bar.close,
        low: bar.low,
        closePct: pct(bar.close),
        volRatio: r,
        partial: i >= 20 && i < BASE.volAvg,
        undercut: cuts.has(bar.date),
        maxDown: i === worst,
        highVolDown:
          i >= s2 &&
          ret <= -0.02 &&
          r != null &&
          r >= 2,
        bigDemand:
          r != null &&
          r >= 3 &&
          (
            ret >= 0.02 ||
            (i > 0 && bar.open > bars[i - 1].high)
          ),
      };

      min = Math.min(min, pct(bar.low));

      table.points.push(p);
      points.set(p.date, p);

      if (bar.volume > 0 && r != null) {
        table.hasVolume = true;
      }
    }
  }

  table.available = true;

  if (!table.hasVolume) {
    table.warnings.push(
      "Không có dữ liệu khối lượng theo phiên",
    );
  }

  if (b.vShape) {
    table.warnings.push("Chữ V");
  }

  for (const limit of [35, 50, 60]) {
    if ((raw ? raw.depth * 100 : b.depthPct) > limit) {
      table.warnings.push(
        "Độ sâu > " +
        limit +
        "%" +
        (limit === 50 ? " (engine)" : " (sách)"),
      );
    }
  }

  if (b.bars > cap) {
    table.warnings.push(
      "Chỉ vẽ " + cap + " kỳ cuối",
    );
  }

  meta.notices.push(
    "Nền thứ N là ước lượng theo đỉnh sóng H. Mỗi đáy chỉ xét lần thủng đầu tiên.",
    "KL 10/50 gồm kỳ cuối. Cột KL dùng tối đa 50 kỳ trước.",
    "Mô tả bổ sung: co ≤ 0,55×, giảm ≥ 2% với KL ≥ 2×, tăng ≥ 2% hoặc gap tăng với KL ≥ 3×.",
  );

  // Mô tả bổ sung theo T-092 §2.3.
  const floor = -Math.max(
    40,
    Math.ceil(Math.abs(min) / 10) * 10,
  );

  const Y = scaler(floor, 15);
  const Z = scaler(0, 4);

  const price = (
    date: string,
    value: number,
  ): P3 => ({
    x: X(index.get(date)!),
    y: Y(pct(value)),
    z: -0.3,
  });

  scene.axes = {
    x: axis(
      tf === "D" ? "Phiên" : "Tuần",
      [0, dates.length - 1],
      X,
      i => dates[i].slice(5),
    ),
    y: axis(
      "So đỉnh trái",
      [floor, -35, -10, 0, 15],
      Y,
      n => n + "%",
    ),
    z: table.hasVolume
      ? axis(
          "KL/TB50",
          [0, 1, 2, 3, 4],
          Z,
          n => n + "×",
        )
      : axis(""),
  };

  if (o.showBookBand) {
    // Vùng 10–35% theo sách, tr. 255.
    // Chia thành 12 mảnh để giảm lỗi painter's algorithm.
    for (let i = 0; i < 12; i++) {
      const a = -1 + i / 6;
      const c = -1 + (i + 1) / 6;

      scene.items.push({
        kind: "poly",
        fill: "rgba(148,163,184,0.08)",
        pts: [
          [a, -10],
          [c, -10],
          [c, -35],
          [a, -35],
        ].map(([x, d]) => ({
          x,
          y: Y(d),
          z: -0.3,
        })),
      });
    }

    // Mốc 50% của engine và 60% của sách chỉ vẽ
    // khi nằm trong miền Y, tránh kẹp hai mốc vào cùng một vị trí.
    for (const d of [-50, -60]) {
      if (d < floor) continue;

      const y = Y(d);
      const z = -0.3;

      overlay.segments.push({
        from: { x: -1, y, z },
        to: { x: 1, y, z },
        color: "#fb7185aa",
        width: 1,
        dash: [2, 4],
      });

      overlay.rings.push({
        id: "depth" + d,
        p: { x: 1, y, z },
        r: 0,
        label: d + "%",
        stroke: "#fb7185",
      });
    }
  }

  const pivot = {
    x: 1,
    y: Y(pct(raw?.pivot ?? b.pivot)),
    z: -0.3,
  };

  overlay.segments.push({
    from: { ...pivot, x: -1 },
    to: pivot,
    color: "#fbbf24",
    width: 1.5,
    dash: [5, 4],
  });

  overlay.rings.push({
    id: "pivot",
    p: pivot,
    r: 0,
    stroke: "#fbbf24",
    label: "Pivot " + fmt(b.pivot),
  });

  function mark(
    date: string,
    name: string,
    value: number | null,
    p: P3,
    color: string,
    radius = 0,
  ) {
    const q = points.get(date);
    const r = q?.volRatio;

    const flags = [
      q?.maxDown && "max-down",
      q?.highVolDown && "high-vol-down",
      q?.bigDemand && "bigDemand",
    ];

    const id = name + ":" + date;

    const lines = [
      value == null
        ? "Thiếu giá tại mốc"
        : fmt(value) + " · " + fmt(pct(value)) + "%",
      "KL/TB50 " +
        fmt(r ?? null) +
        (q?.partial ? " (tạm tính)" : "") +
        (r != null && r > 4 ? " (>4×)" : ""),
    ];

    if (cuts.has(date)) lines.push("undercut");

    if (o.showClimax) {
      for (const flag of flags) {
        if (flag) lines.push(flag);
      }
    }

    target(
      v,
      p,
      {
        id,
        date,
        tf,
        title: date + " · " + name,
        lines,
      },
      color,
      radius,
      color,
    );

    return id;
  }

  let prev: P3 | undefined;

  for (const q of table.points) {
    const p = price(q.date, q.close);
    const r = q.volRatio;

    if (prev) {
      scene.items.push({
        kind: "line",
        pts: [prev, p],
        color: "#e2e8f0",
        width: 2,
      });
    }

    prev = p;

    const down =
      o.showClimax && (q.maxDown || q.highVolDown);

    const color = down
      ? "#fb7185"
      : o.showClimax && q.bigDemand
        ? "#38bdf8"
        : r != null && r <= 0.75
          ? "rgba(148,163,184,0.22)"
          : "rgba(148,163,184,0.45)";

    mark(
      q.date,
      "Giá",
      q.close,
      p,
      color,
      down || (o.showClimax && q.bigDemand) ? 3 : 0,
    );

    if (table.hasVolume && r != null) {
      // Z kẹp ở 4×. Tooltip vẫn giữ tỷ lệ thực.
      const top = { ...p, z: Z(r) };

      scene.items.push({
        kind: "line",
        pts: [{ ...p, z: -1 }, top],
        color,
        width: 2,
      });

      mark(q.date, "KL", q.close, top, color);
    }
  }

  // Phác khung khi chỉ có snapshot.
  if (!raw) {
    for (const [d, val, name] of [
      [b.from, b.leftHigh, "Đỉnh trái"],
      [b.lowDate, b.low, "Đáy"],
      [b.pivotDate, b.pivot, "Pivot"],
    ] as const) {
      if (index.has(d)) {
        mark(
          d,
          name,
          val,
          price(d, val),
          "#e2e8f0",
          3,
        );
      }
    }
  }

  // Với dữ liệu đầy đủ, dùng depth chưa làm tròn của engine.
  // Snapshot chỉ còn depthPct đã làm tròn một chữ số.
  const depth = (i: number) =>
    raw
      ? raw.contractions[i].depth
      : b.contractions[i].depthPct / 100;

  b.contractions.forEach((c, i) => {
    const d = depth(i);
    const prevDepth = i ? depth(i - 1) : 0;

    const ratio = prevDepth > 0
      ? d / prevDepth
      : null;

    // 0,55 là tham số mô tả bổ sung cho ý "~một nửa".
    // Sách tr. 244 không quy định hằng số cứng này.
    const half = ratio == null
      ? null
      : ratio <= 0.55;

    const engine = ratio == null
      ? null
      : d <= BASE.vcpRatio * prevDepth;

    const label = "T" + (i + 1);

    table.arcs.push({
      ...c,
      label,
      ratioToPrev: ratio,
      meetsBookHalf: half,
      meetsEngine: engine,
    });

    if (
      !index.has(c.hiDate) ||
      !index.has(c.loDate)
    ) return;

    const hi = raw?.contractions[i].hi ?? c.hi;
    const lo = raw?.contractions[i].lo ?? c.lo;

    const a = price(c.hiDate, hi);
    const z = price(c.loDate, lo);

    const color = engine ? "#57d8c3" : "#94a3b8";

    const pts = [
      a,
      {
        x: (a.x + z.x) / 2,
        y: (a.y + z.y) / 2,
        z: -0.48,
      },
      z,
    ];

    if (half) {
      scene.items.push({
        kind: "line",
        pts,
        color: WHITE,
        width: 4,
      });
    }

    scene.items.push({
      kind: "line",
      pts,
      color,
      width: 2,
    });

    const id = mark(
      c.hiDate,
      label + " H",
      hi,
      a,
      color,
      3,
    );

    mark(
      c.loDate,
      label + " L",
      lo,
      z,
      color,
      3,
    );

    overlay.rings.push({
      id,
      p: a,
      r: 0,
      stroke: color,
      label,
    });
  });

  for (const d of cuts) {
    if (!index.has(d)) continue;

    const low = points.get(d)?.low ?? null;

    // Khi thiếu OHLC, ký hiệu đặt trên sàn theo ngày.
    // Không tự gán giá đáy tại ngày rũ bỏ.
    const p = low == null
      ? {
          x: X(index.get(d)!),
          y: -1,
          z: -0.3,
        }
      : price(d, low);

    p.y = Math.max(-1, p.y - 0.045);

    const id = mark(
      d,
      "Rũ bỏ",
      low,
      p,
      "#fbbf24",
    );

    overlay.rings.push({
      id,
      p,
      r: 4,
      shape: "diamond",
      stroke: "#fbbf24",
    });
  }

  if (b.breakout && index.has(b.breakout.date)) {
    const d = b.breakout.date;
    const close = points.get(d)?.close ?? null;

    // Trong phác khung, đặt ký hiệu tại mức pivot.
    // Tooltip thông báo thiếu giá đóng cửa thật.
    const p = price(d, close ?? b.pivot);

    const id = mark(
      d,
      "Phá vỡ",
      close,
      p,
      "#fbbf24",
    );

    v.hitTargets[id].lines.push(
      "KL phá vỡ " + b.breakout.volRatio + "×",
    );

    overlay.rings.push({
      id,
      p,
      r: 5,
      shape: "arrow",
      stroke: "#fbbf24",
    });
  }

  if (b.vShape) {
    for (let i = 0; i < 10; i++) {
      overlay.segments.push({
        from: {
          x: 0.93,
          y: -1 + i * 0.18,
          z: -0.3,
        },
        to: {
          x: 1,
          y: -0.9 + i * 0.18,
          z: -0.3,
        },
        color: "#fbbf2480",
        width: 2,
      });
    }

    overlay.rings.push({
      id: "V",
      p: {
        x: 0.93,
        y: 0.9,
        z: -0.3,
      },
      r: 0,
      stroke: "#fbbf24",
      label: "Chữ V",
    });
  }

  return v;
}
