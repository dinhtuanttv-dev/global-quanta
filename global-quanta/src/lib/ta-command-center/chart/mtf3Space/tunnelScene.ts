import {
  scaler,
  niceTicks,
  type P3,
} from "../../../kqkd/canvas3d";
import { compactStructure3 } from "../../../quant-core/mtf3/frame";
import { compactBases3 } from "../../../quant-core/mtf3/bases";
import {
  contextAt,
  RIBBON,
} from "../../../quant-core/mtf3/ribbon";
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
  TunnelTableData,
} from "./types";

const frames = ["D", "W", "M"] as const;

const Z = {
  D: -0.78,
  W: 0,
  M: 0.78,
};

const colors = {
  D: "#79a8ff",
  W: "#57d8c3",
  M: "#c4a7ff",
};

const ma = ["ema21", "ema50", "ema100", "ma200"] as const;

const ink = {
  ema21: "#3b82f6",
  ema50: "#facc15",
  ema100: "#a855f7",
  ma200: "#fca5a5",
};

const day = (d: string) =>
  Date.parse(d + "T00:00:00Z") / 86_400_000;

export function tunnelScene(s: SpaceSource, o: Mtf3SpaceOpts) {
  const {
    a,
    snapshot: doc,
    asOfUsed: last,
    replaying,
  } = s;

  const range = o.range === 500 ? 252 : o.range;
  const datesD = a ? [] : doc?.ribbon.lines.D.dates ?? [];
  const start = Math.max(0, s.closedBars.length - range);

  const firstDate = a
    ? s.closedBars[start].date
    : datesD.slice(-range)[0] ?? "";

  const firstCloseD = s.closedBars[start]?.close ?? null;
  const dev = !!a && o.yMode === "dev50Atr";

  const table: TunnelTableData = {
    kind: "tunnel",
    firstDate,
    firstCloseD,
    align: null,
    nested: null,
    rows: [],
    bases: [],
    levelCount: 0,
    yMode: dev
      ? "dev50Atr"
      : firstCloseD == null
        ? "price"
        : "index100",
  };

  const v = createView(s, table);
  const { scene, overlay, meta } = v;

  if (
    !last ||
    !firstDate ||
    (a ? s.closedBars.length : datesD.length) < 20
  ) {
    meta.emptyReason = "Chưa đủ nến ngày (cần ≥ 20)";
    return v;
  }

  const rc = a
    ? contextAt(a.ribbon, s.end.D)
    : doc?.ribbon.context;

  const structure = a
    ? compactStructure3(a)
    : doc?.structure;

  const bases = a
    ? compactBases3(a)
    : doc?.bases;

  // Khi phát lại, dùng các mức đã tính lại từ prefix.
  const levels = !replaying && doc?.bases
    ? doc.bases.levels
    : bases?.levels ?? [];

  const ew =
    !replaying &&
    doc?.elliott &&
    "waveEnd" in doc.elliott
      ? doc.elliott.waveEnd
      : null;

  table.align = rc?.align ?? null;
  table.nested = rc?.nested ?? null;
  table.levelCount = levels.length;

  meta.notices.push(
    "MTF-v3 dùng EMA21/50/100/MA200 (7 tiêu chí giá, thiếu RS #8 tr. 102).",
  );

  if (!a) {
    meta.notices.push(
      "Thiếu giá đóng cửa gốc và ATR. Trục Y dùng giá của tài liệu.",
    );
  }

  if (dev) {
    meta.notices.push(
      "So EMA50/ATR cùng khung. Mốc quá đà ±3 ATR.",
    );
  }

  if (bases) {
    meta.notices.push(
      "Số nền ước lượng theo đỉnh sóng H.",
    );
  }

  // Mô tả bổ sung. Trục X dùng ngày lịch và đệm phải 3%.
  const lo = day(firstDate);
  const hi = day(last);
  const time = scaler(lo, hi + (hi - lo) * 0.03);
  const X = (d: string) => time(day(d));

  // Mô tả bổ sung. Một gốc đóng cửa D cho cả ba khung.
  const idx = (p: number) =>
    firstCloseD == null ? p : 100 * p / firstCloseD;

  let bottom = Infinity;
  let top = -Infinity;

  const lanes = frames.map(tf => {
    const r = a?.[tf].r;
    const line = doc?.ribbon.lines[tf];
    const snap = rc?.[tf];
    const st = structure?.context?.[tf];
    const draw = structure?.frames[tf];
    const z = Z[tf];

    // compactRibbon3 vẫn chứa kỳ W/M đang hình thành.
    // Giới hạn theo ngày snapshot hoặc closedIndex của engine.
    const endDate = r
      ? r.bars[s.end[tf]]?.date
      : snap?.date ?? (tf === "D" ? last : null);

    const count = r
      ? s.end[tf] + 1
      : snap?.bars ?? (tf === "D" ? datesD.length : 0);

    const missing =
      count < RIBBON.ma || snap?.ma200 == null;

    if (missing) meta.missingMa200.push(tf);

    const close = snap?.close ?? null;
    const ev = st?.lastEvent;

    table.rows.push({
      tf,
      bars: count,
      close,
      index100:
        firstCloseD != null && close != null
          ? idx(r?.bars[s.end[tf]]?.close ?? close)
          : null,
      stage: st?.stage ?? "NA",
      stageAge: st?.stageAge ?? 0,
      dowLabel: st?.dowLabel ?? "—",
      order: snap?.order ?? null,
      templateScore: st?.templateScore ?? 0,
      templateTotal: 7,
      ma200Missing: missing,
      protectedLow: st?.protectedLow ?? null,
      lastEvent: ev
        ? {
            type: ev.type,
            date: ev.date,
            label: ev.label,
          }
        : null,
    });

    const base = tf === "M" ? null : bases?.[tf];

    if (tf !== "M" && base) {
      table.bases.push({
        tf,
        footprint: base.footprint,
        valid: base.valid,
        baseCount: base.baseCount,
      });
    }

    const rows: {
      date: string;
      x: number;
      i: number;
      close: number | null;
    }[] = [];

    // Mô tả bổ sung. EMA50 và ATR luôn thuộc cùng khung.
    const value = (
      i: number,
      p: number | null | undefined,
    ) => {
      if (p == null || !Number.isFinite(p)) return NaN;
      if (!dev) return idx(p);

      return r && r.atr[i] > 0
        ? (p - r.ema50[i]) / r.atr[i]
        : NaN;
    };

    const avg = (i: number, k: typeof ma[number]) =>
      k === "ma200" && missing
        ? null
        : r
          ? r[k][i]
          : line?.[k][i];

    const include = (n: number | null | undefined) => {
      if (n == null || !Number.isFinite(n)) return;

      const y = idx(n);
      bottom = Math.min(bottom, y);
      top = Math.max(top, y);
    };

    if (o.frames[tf] && endDate) {
      const end = r
        ? s.end[tf]
        : (line?.dates.length ?? 0) - 1;

      for (let i = Math.max(0, end - range); i <= end; i++) {
        const date = r
          ? r.bars[i].date
          : line?.dates[i];

        if (
          !date ||
          date < firstDate ||
          date > endDate ||
          date > last
        ) continue;

        const c = r?.bars[i].close ?? null;

        rows.push({
          date,
          x: X(date),
          i,
          close: c,
        });

        include(c);

        if (o.layers.ribbon) {
          for (const k of ma) include(avg(i, k));
        }
      }

      if (o.layers.base && base) {
        include(base.leftHigh);
        include(base.low);
        include(base.pivot);
      }

      if (o.layers.dow) {
        for (const e of draw?.events ?? []) {
          if (e.date >= firstDate && e.date <= endDate) {
            include(e.close);
          }
        }
      }

      if (o.layers.swings) {
        for (const h of draw?.swings ?? []) {
          if (
            h.date >= firstDate &&
            h.confirmedDate <= endDate
          ) include(h.price);
        }
      }

      if (tf === "D" && o.layers.elliott && ew) {
        include(ew.price);
      }
    }

    return {
      tf,
      rows,
      z,
      draw,
      endDate,
      base,
      avg,
      value,
    };
  });

  if (meta.missingMa200.length) {
    meta.notices.push(
      "Chưa đủ 200 kỳ · " + meta.missingMa200.join("/"),
    );
  }

  if (o.layers.levels) {
    for (const l of levels) {
      bottom = Math.min(bottom, idx(l.lo));
      top = Math.max(top, idx(l.hi));
    }
  }

  if (dev) {
    bottom = -5;
    top = 5;
  }

  if (!Number.isFinite(bottom)) {
    bottom = 0;
    top = 1;
  }

  // Mô tả bổ sung. Dành khoảng dưới trục Y cho thảm giai đoạn.
  const scale = scaler(bottom, top);
  const Y = (p: number) => 0.08 + 0.8 * scale(p);

  const ticks = dev
    ? [-5, -RIBBON.overAtr, 0, RIBBON.overAtr, 5]
    : niceTicks(bottom, top);

  scene.axes = {
    x: {
      label: "Ngày",
      ticks: [firstDate, last].map(d => ({
        v: X(d),
        text: d.slice(5),
      })),
    },
    y: axis(
      dev ? "Lệch EMA50 (ATR)" : a ? "Gốc 100" : "Giá",
      ticks,
      Y,
      n => String(+n.toFixed(3)),
    ),
    z: {
      label: "Khung",
      ticks: frames
        .filter(tf => o.frames[tf])
        .map(tf => ({ v: Z[tf], text: tf })),
    },
  };

  let anchor: P3 | undefined;

  for (const lane of lanes) {
    const {
      tf,
      rows,
      z,
      draw,
      endDate,
      base,
      avg,
      value,
    } = lane;

    if (!rows.length || !endDate) continue;

    const byDate = new Map(rows.map(b => [b.date, b]));
    type Row = typeof rows[number];

    const point = (
      b: Row,
      p: number | null | undefined,
    ): P3 | null => {
      const val = value(b.i, p);

      return Number.isFinite(val)
        ? { x: b.x, y: Y(val), z }
        : null;
    };

    // Ngắt đường tại mọi giá trị thiếu.
    // Chia đoạn ngắn để giảm sai thứ tự vẽ theo độ sâu.
    function trace(
      get: (b: Row) => number | null | undefined,
      color: string,
      width: number,
    ) {
      let run: P3[] = [];

      function flush() {
        if (run.length > 1) {
          scene.items.push({
            kind: "line",
            pts: run,
            color,
            width,
          });
        } else if (run.length) {
          scene.items.push({
            kind: "dot",
            p: run[0],
            r: width,
            fill: color,
            stroke: color,
          });
        }

        run = [];
      }

      for (const b of rows) {
        const p = point(b, get(b));

        if (!p) {
          flush();
        } else {
          run.push(p);

          if (
            run.length === 13 &&
            b !== rows[rows.length - 1]
          ) {
            flush();
            run.push(p);
          }
        }
      }

      flush();
    }

    function mark(
      date: string,
      price: number | null,
      name: string,
      color: string,
      r: number,
      confirmedDate?: string,
      stroke?: string,
    ) {
      const b = byDate.get(date);
      if (!b) return null;

      const p = point(b, price);
      if (!p) return null;

      const id = tf + ":" + name + ":" + date;

      const lines = [
        "Đóng cửa " + fmt(
          b.close ??
          (confirmedDate || name.startsWith("Elliott")
            ? null
            : price),
        ),
        scene.axes.y.label + " " + fmt(value(b.i, price)),
        name,
      ];

      if (confirmedDate) {
        lines.push("Xác nhận " + confirmedDate);
      }

      target(
        v,
        p,
        {
          id,
          tf,
          date,
          confirmedDate,
          title: tf + " · " + date,
          lines,
        },
        color,
        r,
        stroke,
      );

      return p;
    }

    if (o.layers.ribbon) {
      for (const k of ma) {
        trace(b => avg(b.i, k), ink[k], 1.1);
      }
    }

    // Structure3Doc không có chuỗi close.
    if (a) {
      trace(
        b => b.close,
        colors[tf],
        tf === "D" ? 2 : 2.2,
      );
    }

    let seg = 0;
    const segments = draw?.segments ?? [];

    for (let j = 0; j < rows.length; j++) {
      const b = rows[j];
      const next = rows[j + 1];

      while (
        seg < segments.length &&
        segments[seg].to < b.date
      ) seg++;

      const part = segments[seg];

      if (
        o.layers.stage &&
        part &&
        part.from <= b.date &&
        part.stage !== "NA"
      ) {
        const x0 = j
          ? (rows[j - 1].x + b.x) / 2
          : Math.max(-1, b.x - 0.01);

        const x1 = next
          ? (b.x + next.x) / 2
          : Math.min(1, b.x + 0.01);

        scene.items.push({
          kind: "poly",
          // 0x73 / 255 ≈ 0,45.
          fill: STAGE[part.stage] + "73",
          pts: [
            [x0, -1],
            [x1, -1],
            [x1, 1],
            [x0, 1],
          ].map(([x, k]) => ({
            x,
            y: -0.96,
            z: z + k * 0.12,
          })),
        });
      }

      if (!next) continue;

      const strip = (
        low: number | null | undefined,
        high: number | null | undefined,
        low2: number | null | undefined,
        high2: number | null | undefined,
        fill: string,
      ) => {
        const p = point(b, low);
        const q = point(b, high);
        const u = point(next, high2);
        const w = point(next, low2);

        if (p && q && u && w) {
          scene.items.push({
            kind: "poly",
            fill,
            pts: [p, q, u, w],
          });
        }
      };

      if (o.layers.ribbon) {
        strip(
          avg(b.i, "ema21"),
          avg(b.i, "ema50"),
          avg(next.i, "ema21"),
          avg(next.i, "ema50"),
          "#79a8ff13",
        );
      }

      if (
        o.layers.base &&
        base &&
        b.date >= base.from &&
        next.date <= base.to
      ) {
        strip(
          base.low,
          base.leftHigh,
          base.low,
          base.leftHigh,
          "#94a3b812",
        );

        const from = point(b, base.pivot);
        const to = point(next, base.pivot);

        if (from && to) {
          scene.items.push({
            kind: "line",
            pts: [from, to],
            color: "#fbbf24",
            width: 1.4,
            dash: [4, 3],
          });
        }
      }
    }

    if (o.layers.base && base) {
      const b = byDate.get(base.to);
      const p = b && point(b, base.pivot);

      if (p) {
        overlay.rings.push({
          id: "base" + tf,
          p,
          r: 2,
          label: base.footprint,
          stroke: "#fbbf24",
        });
      }
    }

    if (o.layers.dow) {
      for (const e of draw?.events ?? []) {
        mark(
          e.date,
          e.close,
          e.label,
          colors[tf],
          e.type.startsWith("CHOCH") ? 4 : 3,
          undefined,
          e.type.startsWith("BREAK") ? WHITE : undefined,
        );
      }
    }

    if (o.layers.swings) {
      let prev: P3 | null = null;

      for (const sw of draw?.swings ?? []) {
        if (
          sw.confirmedDate > endDate ||
          sw.confirmedDate > last
        ) continue;

        const p = mark(
          sw.date,
          sw.price,
          sw.kind,
          colors[tf],
          2.5,
          sw.confirmedDate,
        );

        if (p && prev) {
          scene.items.push({
            kind: "line",
            pts: [prev, p],
            width: 1,
            color: colors[tf],
            dash: [3, 3],
          });
        }

        prev = p;
      }
    }

    if (tf === "D" && o.layers.elliott && ew?.date) {
      const p = mark(
        ew.date,
        ew.price,
        "Elliott " + ew.wave,
        WHITE,
        3,
      );

      if (p) {
        overlay.rings.push({
          id: "wave",
          p,
          r: 6,
          stroke: WHITE,
          label: ew.wave,
        });
      }
    }

    const tail = rows[rows.length - 1];

    const p = a
      ? mark(
          tail.date,
          tail.close,
          "Đóng cửa",
          colors[tf],
          3,
        )
      : null;

    const q = {
      x: X(last),
      y: p?.y ?? -0.96,
      z,
    };

    overlay.rings.push({
      id: tf,
      p: q,
      r: 0,
      stroke: colors[tf],
      label: tf,
    });

    if (p) {
      if (anchor) {
        overlay.segments.push({
          from: anchor,
          to: q,
          color: WHITE,
          width: 1,
          dash: [4, 4],
        });
      }

      anchor = q;
    }

    if (o.layers.levels) {
      for (const l of levels) {
        const fill = l.role === "support"
          ? "rgba(52,211,153,0.14)"
          : "rgba(251,113,133,0.14)";

        const dz = Math.min(
          0.21,
          0.04 + l.strength * 0.015,
        );

        const step = dev ? 3 : 12;

        for (
          let j = 0;
          j < rows.length - 1;
          j += step
        ) {
          const b = rows[j];
          const c = rows[
            Math.min(j + step, rows.length - 1)
          ];

          const p = point(b, l.lo);
          const q = point(c, l.lo);
          const u = point(c, l.hi);
          const w = point(b, l.hi);

          if (p && q && u && w) {
            scene.items.push({
              kind: "poly",
              fill,
              pts: [
                { ...p, z: z - dz },
                { ...q, z: z - dz },
                { ...u, z: z + dz },
                { ...w, z: z + dz },
              ],
            });
          }
        }
      }
    }
  }

  const lastZ = frames.find(tf => o.frames[tf]);

  if (lastZ) {
    const p = {
      x: X(last),
      y: 0.95,
      z: Z[lastZ],
    };

    overlay.segments.push({
      from: { ...p, y: -0.96 },
      to: p,
      color: WHITE,
      width: 1,
      dash: [4, 4],
    });

    overlay.rings.push({
      id: "now",
      p,
      r: 0,
      label: replaying ? "R" : "T",
      stroke: WHITE,
    });
  } else {
    meta.emptyReason = "Chọn ít nhất một khung";
  }

  return v;
}
