import {
  clamp,
  scaler,
  type P3,
} from "../../../kqkd/canvas3d";
import {
  STRUCT,
  trendTemplateAt,
} from "../../../quant-core/mtf3/structure";
import {
  axis,
  createView,
  fmt,
  STAGE,
  target,
  WHITE,
} from "./overlay";
import type {
  SpaceSource,
  Mtf3SpaceOpts,
  TrajectoryPoint,
  TrajectoryTableData,
} from "./types";

/**
 * Chuyển điều kiện giá của Trend Template sang tọa độ pos52.
 * #6: close >= 1.30 * lo52.
 * #7: close >= 0.75 * hi52.
 *
 * 0.30 và 0.75 không phải hai tọa độ cố định trên trục pos52.
 */
export function pos52Thresholds(lo: number, hi: number) {
  if (!(hi > lo)) return null;

  const pos = (p: number) =>
    clamp((p - lo) / (hi - lo), 0, 1);

  return {
    x6: pos(1.3 * lo),
    x7: pos(0.75 * hi),
  };
}

export function trajectoryScene(
  s: SpaceSource,
  o: Mtf3SpaceOpts,
) {
  const f = s.a?.D;
  const n = s.closedBars.length;
  const t = n - 1;
  const range = o.range === 63 ? 252 : o.range;

  const table: TrajectoryTableData = {
    kind: "trajectory",
    available: false,
    windowUsed: Math.min(n, range),
    partialWindow:
      n >= 120 && n < STRUCT.hiLoWindow,
    missingRsNote: true,
    current: null,
    recentRows: [],
    thresholds: null,
  };

  const v = createView(s, table);
  const { meta, scene, overlay } = v;

  if (n < 200) meta.missingMa200.push("D");

  if (!f || n < 120) {
    meta.emptyReason = !f
      ? "Cần ≥ 200 phiên cùng cơ sở giá. Xem Đường hầm D/W/M."
      : "Chưa đủ 120 phiên để tính vị trí trong biên 52 tuần";

    return v;
  }

  const { bars, ma200, atr } = f.r;

  const scoreMode = o.yMode === "templateScore";
  const long = o.slopeWindow === "5m";

  // Mô tả bổ sung. Các giới hạn chỉ áp dụng khi dựng hình.
  // Bảng số liệu và tooltip giữ nguyên giá trị chưa kẹp.
  const limit = long ? 0.25 : 0.08;

  const X = scaler(0, 1);
  const Y = scoreMode
    ? scaler(0, 7)
    : scaler(-6, 6);

  const Z = scaler(-limit, limit);

  scene.axes = {
    x: axis(
      "Vị trí 52 tuần",
      [0, 0.5, 1],
      X,
      x => x * 100 + "%",
    ),
    y: scoreMode
      ? axis("Điểm TT", [0, 3, 5, 7], Y)
      : axis(
          "Lệch MA200 (ATR)",
          [-6, -3, 0, 3, 6],
          Y,
        ),
    z: axis(
      long ? "Dốc 5T" : "Dốc 1T",
      [-limit, 0, limit],
      Z,
      z => Math.round(100 * z) + "%",
    ),
  };

  meta.notices.push(
    "MTF-v3 dùng EMA21/50/100 thay MA50/150 của sách. Thiếu RS (#8).",
  );

  if (table.partialWindow) {
    meta.notices.push(
      "Biên độ tạm tính trên " + n + " phiên (< 252)",
    );
  }

  if (n < 300) {
    meta.notices.push(
      "Cần ≥ 300 phiên cho dốc 5 tháng",
    );
  }

  const rows: TrajectoryPoint[] = [];

  let first = -1;
  let last = -1;

  // Mô tả bổ sung.
  // Mỗi cửa sổ kết thúc tại i và có thể bắt đầu trước mép trái hình.
  // Giới hạn tối đa 500 × 252 lần đọc high/low.
  for (let i = n - table.windowUsed; i <= t; i++) {
    const from = Math.max(
      0,
      i - STRUCT.hiLoWindow + 1,
    );

    let lo = Infinity;
    let hi = -Infinity;

    if (i >= 119) {
      for (let j = from; j <= i; j++) {
        lo = Math.min(lo, bars[j].low);
        hi = Math.max(hi, bars[j].high);
      }
    }

    const c = bars[i].close;
    const m = ma200[i];

    const slope = (k: number) =>
      ma200[i - k] > 0 && Number.isFinite(m)
        ? m / ma200[i - k] - 1
        : null;

    const row: TrajectoryPoint = {
      date: bars[i].date,

      // Dùng chính stageSeries, kể cả NA và score=0 lúc thiếu MA.
      stage: f.stage.stage[i],
      stageAge: f.stage.stageAge[i],
      score: f.stage.templateScore[i],

      partialWindow:
        i >= 119 && i + 1 < STRUCT.hiLoWindow,

      pos52:
        hi > lo
          ? (c - lo) / (hi - lo)
          : null,

      dev200Atr:
        Number.isFinite(m) && atr[i] > 0
          ? (c - m) / atr[i]
          : null,

      slope1m: slope(STRUCT.slope200Len),

      // 100 phiên là tham số mô tả bổ sung cho khoảng 5 tháng.
      // MA200[i-100] đầu tiên có tại i=299.
      slope5m: slope(100),
    };

    if (i === t) {
      table.thresholds = pos52Thresholds(lo, hi);

      table.current = {
        ...row,
        checks: [
          ...trendTemplateAt(f.r, i),
          {
            key: "c8",
            ok: null,
            text: "#8 RS (IBD ≥ 70): chưa có dữ liệu",
          },
        ],
      };
    }

    if (
      row.pos52 != null &&
      (scoreMode || row.dev200Atr != null) &&
      (long ? row.slope5m : row.slope1m) != null
    ) {
      if (first < 0) first = rows.length;
      last = rows.length;
    }

    rows.push(row);
  }

  table.recentRows = rows.slice(-12);

  if (first < 0) {
    // CLAUDE-KIỂM: có MA200 từ n=200 nhưng chưa có
    // MA200[t-20] trước n=220. Không tự gán độ dốc bằng 0.
    meta.emptyReason = n < 200
      ? "Chưa đủ 200 phiên để tính MA200 / quỹ đạo Y–Z"
      : n < (long ? 300 : 220)
        ? long
          ? "Cần ≥ 300 phiên cho dốc 5 tháng"
          : "Cần ≥ 220 phiên cho dốc 1 tháng"
        : "Biên 52 tuần hoặc ATR bằng 0";

    return v;
  }

  table.available = true;

  if (last < rows.length - 1) {
    meta.notices.push(
      "Phiên cuối thiếu tọa độ, chỉ hiển thị lịch sử.",
    );
  }

  let prev: P3 | null = null;

  for (let i = first; i <= last; i++) {
    const b = rows[i];
    const y = scoreMode ? b.score : b.dev200Atr;
    const z = long ? b.slope5m : b.slope1m;

    // Không nối qua đoạn thiếu ATR, MA200 hoặc biên 52 tuần.
    if (b.pos52 == null || y == null || z == null) {
      prev = null;
      continue;
    }

    const p = {
      x: X(b.pos52),
      y: Y(y),
      z: Z(z),
    };

    const id = "tt:" + b.date;

    const u = last === first
      ? 1
      : (i - first) / (last - first);

    // Mô tả bổ sung. Alpha 0,22 → 1, độ dày 1,2 → 2,6 px.
    const color =
      STAGE[b.stage] +
      Math.round(255 * (0.22 + 0.78 * u)).toString(16);

    if (prev) {
      scene.items.push({
        kind: "line",
        pts: [prev, p],
        color,
        width: 1.2 + 1.4 * u,
      });
    }

    target(
      v,
      p,
      {
        id,
        tf: "D",
        date: b.date,
        title: b.date + " · " + b.stage,
        lines: [
          "Vị trí 52 tuần " + fmt(100 * b.pos52) + "%",
          "Lệch MA200 " + fmt(b.dev200Atr) + " ATR",
          "Dốc 1T / 5T " +
            fmt(
              b.slope1m == null
                ? null
                : 100 * b.slope1m,
            ) +
            "% / " +
            fmt(
              b.slope5m == null
                ? null
                : 100 * b.slope5m,
            ) +
            "%",
          "TT " + b.score + "/7",
        ],
      },
      color,
      prev ? 0 : 1.2,
      color,
    );

    if (i === rows.length - 1) {
      overlay.rings.push({
        id,
        p,
        r: 5,
        stroke: WHITE,
        label: s.replaying ? "R" : "T",
      });
    }

    prev = p;
  }

  // Chỉ vẽ hai ngưỡng của phiên hiện tại.
  // Không dùng chúng làm ngưỡng đánh giá các điểm quá khứ.
  if (table.thresholds) {
    for (const key of ["x6", "x7"] as const) {
      const value = table.thresholds[key];
      const x = X(value);

      const p = {
        x,
        y: 1,
        z: -1,
      };

      overlay.segments.push({
        from: {
          x,
          y: -1,
          z: -1,
        },
        to: p,
        color: "#94a3b880",
        width: 1,
        dash: [3, 4],
      });

      overlay.rings.push({
        id: key,
        p,
        r: 0,
        stroke: "#94a3b8",
        label:
          "#" +
          key[1] +
          " " +
          fmt(value * 100, 1) +
          "%",
      });
    }
  }

  return v;
}
