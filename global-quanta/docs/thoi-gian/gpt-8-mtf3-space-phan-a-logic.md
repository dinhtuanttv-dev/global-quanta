<!-- T-092 · GPT (Codex CLI) · 2026-12-20 11:00 UTC -->

| Tệp | Mục đích | API repo đã dùng (file:dòng) |
|---|---|---|
| `types.ts` | Hợp đồng kiểu §2.5, dữ liệu bổ sung cho tooltip và bảng | `src/lib/ta-command-center/types.ts:1-8`, `src/hooks/useTaSeries.ts:7-12`, `src/hooks/useStructure3.ts:5-55,73-79`, `canvas3d.ts:4-5,35-42` |
| `prepareBars.ts` | Lọc nến, cắt replay, đối chiếu cơ sở giá và ngày dữ liệu | `useStructure3.ts:33-45`, `TVChartPanel.tsx:391-399,678` |
| `tunnelScene.ts` | Đường hầm D/W/M, MA, giai đoạn, Dow, nền giá, S/R, Elliott | `frame.ts:20-23,95-101,115-125`, `ribbon.ts:7,132-135,145-153`, `bases.ts:178-185`, `canvas3d.ts:108-116` |
| `vcpScene.ts` | Phễu VCP, nhịp co, khối lượng và các cờ mô tả | `bases.ts:10-13,87-99,102-159,165-175`, `frame.ts:11-12` |
| `trajectoryScene.ts` | Quỹ đạo, vị trí 52 tuần, ngưỡng động #6/#7, Trend Template | `structure.ts:7,152-170,180-209`, `ribbon.ts:41-44`, `canvas3d.ts:7,108` |
| `overlay.ts` | Khởi tạo cảnh, nhãn kiểm định, overlay, hit-test và điều kiện nhảy ngày | `canvas3d.ts:30-42,50-95`, `version.ts:1`, `TVChartPanel.tsx:1802-1840` |
| `index.ts` | API công khai, mặc định và điều phối ba chế độ | `frame.ts:20-23`, `ribbon.ts:132-135`, `series.ts:51-76` |
| `mtf3Space.test.ts` | Oracle VIVO, biên dữ liệu, parity, prefix-invariance, hình học, hit-test và benchmark | `doc.ts:11-25`, `bases.ts:114-159`, `structure.ts:152-209`, `canvas3d.ts:30-33` |

    // FILE: global-quanta/src/lib/ta-command-center/chart/mtf3Space/types.ts
    import type { OhlcvBar } from "../../types";
    import type { PriceBasis } from "../../../../hooks/useTaSeries";
    import type {
      Base3View,
      DowEvent,
      Stage4,
      Structure3Doc,
      Tf3,
    } from "../../../../hooks/useStructure3";
    import type { P3, Scene } from "../../../kqkd/canvas3d";
    import type { Analysis3 } from "../../../quant-core/mtf3/frame";

    export type Mtf3SpaceMode = "tunnel" | "vcp" | "trajectory";

    export type TunnelLayerKey =
      | "ribbon"
      | "stage"
      | "base"
      | "levels"
      | "dow"
      | "swings"
      | "elliott";

    // OhlcvBar của repo hiện chưa khai báo partial.
    // Mở rộng cục bộ, giữ nguyên khả năng nhận readonly OhlcvBar[].
    export type SpaceBar = OhlcvBar & {
      partial?: boolean;
    };

    export interface Mtf3SpaceInput {
      doc: Structure3Doc;
      dailyBars?: readonly SpaceBar[];
      dailyPriceBasis?: PriceBasis | null;
      replayDate?: string | null;
      mode: Mtf3SpaceMode;
    }

    export interface Mtf3SpaceOpts {
      range: 63 | 126 | 252 | 500;
      yMode: "index100" | "dev50Atr" | "templateScore";
      frames: Record<Tf3, boolean>;
      layers: Record<TunnelLayerKey, boolean>;
      vcpTf: "D" | "W";
      slopeWindow: "1m" | "5m";
      showBookBand: boolean;
      showClimax: boolean;
    }

    export interface SpaceHitTarget {
      id: string;
      date: string;
      tf: Tf3;
      confirmedDate?: string;
      radius: number;
      title: string;
      lines: string[];
      jumpable: boolean;
    }

    export interface SpaceOverlaySegment {
      from: P3;
      to: P3;
      color: string;
      width: number;
      dash?: number[];
    }

    export interface SpaceOverlayRing {
      id: string;
      p: P3;
      r: number;
      stroke: string;
      fill?: string;
      label?: string;
      shape?: "diamond" | "arrow";
    }

    export interface SpaceStatus {
      degraded: boolean;
      degradedReason: string | null;
      asOfUsed: string | null;
      basisMismatch: boolean;
      partialBarDropped: boolean;
      notices: string[];
    }

    export interface PreparedBars extends SpaceStatus {
      closedBars: SpaceBar[];
      snapshot: Structure3Doc | null;
      replaying: boolean;
    }

    export interface SpaceSource extends PreparedBars {
      a: Analysis3 | null;
      end: Record<Tf3, number>;
    }

    export interface Mtf3SpaceScene {
      mode: Mtf3SpaceMode;
      scene: Scene;
      overlay: {
        segments: SpaceOverlaySegment[];
        rings: SpaceOverlayRing[];
      };
      hitTargets: Record<string, SpaceHitTarget>;
      meta: SpaceStatus & {
        missingMa200: Tf3[];
        validationLabel: string;
        engineVersion: string;
        validationNote: string;
        emptyReason: string | null;
      };
      table: TunnelTableData | VcpTableData | TrajectoryTableData;
    }

    export interface TunnelTableData {
      kind: "tunnel";
      firstDate: string;
      firstCloseD: number | null;
      align: number | null;
      nested: "up" | "down" | null;
      // Khi thiếu firstCloseD, không tự lấy EMA làm gốc 100.
      yMode: "index100" | "dev50Atr" | "price";
      rows: {
        tf: Tf3;
        bars: number;
        close: number | null;
        index100: number | null;
        stage: Stage4;
        stageAge: number;
        dowLabel: string;
        order: number | null;
        templateScore: number;
        templateTotal: number;
        ma200Missing: boolean;
        lastEvent: {
          type: DowEvent;
          date: string;
          label: string;
        } | null;
        protectedLow: number | null;
      }[];
      bases: {
        tf: "D" | "W";
        footprint: string;
        valid: boolean;
        baseCount: number | null;
      }[];
      levelCount: number;
    }

    export interface VcpPoint {
      date: string;
      close: number;
      low: number;
      closePct: number;
      volRatio: number | null;
      partial: boolean;
      undercut: boolean;
      maxDown: boolean;
      highVolDown: boolean;
      bigDemand: boolean;
    }

    export interface VcpTableData {
      kind: "vcp";
      tf: "D" | "W";
      available: boolean;
      footprint: string | null;
      patternLabel: string | null;
      bars: number;
      depthPct: number | null;
      dryUp: number | null;
      vcpEngine: boolean;
      vShape: boolean;
      valid: boolean;
      baseCount: number | null;
      undercutCount: number;
      hasVolume: boolean;
      warnings: string[];
      h3Label: string;
      pivot: number | null;
      breakout: Base3View["breakout"];
      points: VcpPoint[];
      arcs: (Base3View["contractions"][number] & {
        label: string;
        ratioToPrev: number | null;
        meetsBookHalf: boolean | null;
        meetsEngine: boolean | null;
      })[];
    }

    export interface TrajectoryPoint {
      date: string;
      stage: Stage4;
      stageAge: number;
      pos52: number | null;
      dev200Atr: number | null;
      slope1m: number | null;
      slope5m: number | null;
      score: number;
      partialWindow: boolean;
    }

    export interface TrajectoryTableData {
      kind: "trajectory";
      available: boolean;
      windowUsed: number;
      partialWindow: boolean;
      missingRsNote: true;
      current: (TrajectoryPoint & {
        checks: {
          key: string;
          ok: boolean | null;
          text: string;
        }[];
      }) | null;
      recentRows: TrajectoryPoint[];
      thresholds: {
        x6: number;
        x7: number;
      } | null;
    }

    // FILE: global-quanta/src/lib/ta-command-center/chart/mtf3Space/prepareBars.ts
    import type {
      Mtf3SpaceInput,
      PreparedBars,
      SpaceBar,
    } from "./types";

    /**
     * Chuẩn bị dữ liệu trước mọi phép tính MTF.
     * Không sửa mảng hoặc đối tượng nến của caller.
     *
     * dailyBars === undefined: cho phép phác khung từ snapshot phù hợp.
     * dailyBars === []: chuỗi ngày đã được cung cấp nhưng rỗng.
     * Không phục hồi dữ liệu từ snapshot cũ trong trường hợp thứ hai.
     */
    export function prepareMtf3Bars(input: Mtf3SpaceInput): PreparedBars {
      const { doc, dailyBars, dailyPriceBasis, replayDate } = input;

      const basisMismatch =
        !!doc.priceBasis &&
        !!dailyPriceBasis &&
        doc.priceBasis !== dailyPriceBasis;

      const closedBars: SpaceBar[] = [];
      const notices: string[] = [];

      let partialBarDropped = false;
      let last = "";
      let invalidAtDoc = false;

      for (const b of dailyBars ?? []) {
        // Phải cắt trước cả việc ghi nhận trạng thái partial.
        // Nến tương lai không được làm thay đổi cảnh phát lại.
        if (replayDate != null && b.date > replayDate) continue;

        if (b.partial) partialBarDropped = true;

        if (
          b.partial ||
          !(b.close > 0 && b.high > 0 && b.low > 0) ||
          !Number.isFinite(b.close + b.high + b.low) ||
          !Number.isFinite(Date.parse(b.date))
        ) {
          if (b.date === doc.asOf) invalidAtDoc = true;
          continue;
        }

        if (b.date <= last) {
          throw new RangeError(
            "Nến ngày phải tăng dần và không trùng ngày",
          );
        }

        last = b.date;

        // min(closedLast, doc.asOf), không trộn hai cơ sở giá.
        if (!basisMismatch && b.date <= doc.asOf) {
          closedBars.push(b);
        }
      }

      if (partialBarDropped) {
        notices.push("Đã bỏ nến ngày chưa đóng");
      }

      if (last && last !== doc.asOf) {
        notices.push(
          "Nến ngày cuối: " + last +
          " · Tài liệu cấu trúc: " + doc.asOf,
        );
      }

      const degraded = !closedBars.length;

      // Snapshot có thể chứa stage, nền, mức giá và Elliott của tương lai.
      // Nếu ngày không khớp, chỉ sử dụng kết quả phân tích lại từ prefix.
      const canUseDoc =
        (!replayDate || doc.asOf <= replayDate) &&
        !invalidAtDoc &&
        (dailyBars == null || (!!last && doc.asOf <= last));

      const asOfUsed =
        closedBars[closedBars.length - 1]?.date ??
        (canUseDoc ? doc.asOf : null);

      const snapshot =
        canUseDoc && asOfUsed === doc.asOf ? doc : null;

      const degradedReason = degraded
        ? "Chưa có chuỗi ngày cùng cơ sở giá" +
          (basisMismatch ? " · Lệch cơ sở giá" : "")
        : null;

      // CLAUDE-KIỂM: TVChartPanel.tsx:678 còn nhận partialToday
      // từ provenance. Nếu caller không đánh dấu partial trên nến,
      // cần chuyển cờ đó sang bản sao nến cuối tại tầng tích hợp.

      return {
        closedBars,
        snapshot,
        replaying: replayDate != null,
        degraded,
        degradedReason,
        basisMismatch,
        partialBarDropped,
        asOfUsed,
        notices,
      };
    }

    // FILE: global-quanta/src/lib/ta-command-center/chart/mtf3Space/tunnelScene.ts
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

    // FILE: global-quanta/src/lib/ta-command-center/chart/mtf3Space/vcpScene.ts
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

    // FILE: global-quanta/src/lib/ta-command-center/chart/mtf3Space/trajectoryScene.ts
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

    // FILE: global-quanta/src/lib/ta-command-center/chart/mtf3Space/overlay.ts
    import {
      project,
      clamp,
      type Rot,
      type Hit,
      type P3,
    } from "../../../kqkd/canvas3d";
    import {
      MTF3_VERSION,
    } from "../../../quant-core/mtf3/version";
    import type {
      Mtf3SpaceScene,
      SpaceSource,
      SpaceHitTarget,
    } from "./types";

    export const WHITE = "#f8fafc";

    export const STAGE = {
      S1: "#94a3b8",
      S2: "#34d399",
      S3: "#fbbf24",
      S4: "#fb7185",
      NA: "#94a3b8",
    };

    export const fmt = (
      v: number | null,
      d = 2,
    ) =>
      v == null || !Number.isFinite(v)
        ? "—"
        : v.toFixed(d);

    export function axis(
      label: string,
      values: number[] = [],
      scale = (n: number) => n,
      format = (n: number) => String(n),
    ) {
      return {
        label,
        ticks: values.map(n => ({
          v: scale(n),
          text: format(n),
        })),
      };
    }

    export function createView(
      s: SpaceSource,
      table: Mtf3SpaceScene["table"],
    ): Mtf3SpaceScene {
      const {
        degraded,
        degradedReason,
        basisMismatch,
        partialBarDropped,
        asOfUsed,
      } = s;

      return {
        mode: table.kind,
        table,
        scene: {
          items: [],
          floorY: -1,
          axes: {
            x: axis(""),
            y: axis(""),
            z: axis(""),
          },
        },
        hitTargets: {},
        overlay: {
          segments: [],
          rings: [],
        },
        meta: {
          degraded,
          degradedReason,
          basisMismatch,
          partialBarDropped,
          asOfUsed,
          notices: [...s.notices],
          missingMa200: [],
          emptyReason: null,
          validationLabel:
            "MÔ TẢ · kiểm định MTF-v3 KHÔNG ĐẠT (H1–H6, 3.0.0-s6)",
          engineVersion: MTF3_VERSION,
          validationNote:
            "Ngoài mẫu H1–H6 đều không đạt trên 3.0.0-s6. Engine hiện tại " +
            MTF3_VERSION +
            " chưa được kiểm định lại.",
        },
      };
    }

    /**
     * hidden=true vẫn tạo Hit trong renderScene của canvas3d.ts.
     * Nhờ đó không phải vẽ hàng trăm chấm trên đường quỹ đạo.
     */
    export function target(
      v: Mtf3SpaceScene,
      p: P3,
      info: Omit<SpaceHitTarget, "radius" | "jumpable">,
      fill: string,
      r = 0,
      stroke?: string,
    ) {
      const { id } = info;

      v.hitTargets[id] = {
        ...info,
        radius: 12,
        jumpable: true,
      };

      v.scene.items.push({
        kind: "dot",
        id,
        p,
        fill,
        r,
        stroke,
        hidden: !r,
      });

      // r=0 chỉ hiện vòng khi chọn hoặc rê chuột.
      v.overlay.rings.push({
        id,
        p,
        r: 0,
        stroke: WHITE,
      });
    }

    /**
     * x/y và Hit đều ở đơn vị CSS px.
     * Caller dùng cùng W/H nguyên cho renderScene và drawSpaceOverlay.
     * Nếu canvas có DPR, scale context một lần ở tầng UI.
     */
    export function hitTestSpace(
      hits: readonly Hit[],
      targets: Mtf3SpaceScene["hitTargets"],
      x: number,
      y: number,
      touch = false,
    ): SpaceHitTarget | null {
      let best: SpaceHitTarget | null = null;
      let min = Infinity;

      for (const h of hits) {
        const t = h.id && targets[h.id];

        if (!t) continue;

        const d = (x - h.x) ** 2 + (y - h.y) ** 2;

        // 12px chuột, 18px cảm ứng với bán kính mặc định.
        // Khi khoảng cách bằng nhau, ưu tiên điểm được vẽ sau.
        if (
          d <= (t.radius * (touch ? 1.5 : 1)) ** 2 &&
          d <= min
        ) {
          min = d;
          best = t;
        }
      }

      return best;
    }

    /**
     * dragPx là khoảng cách kéo lớn nhất kể từ pointerDown.
     * Caller quy đổi ngày sang D/W/M của chart chính trước jumpToDate.
     */
    export function jumpDateForHit(
      hit: SpaceHitTarget | null,
      dragPx: number,
    ) {
      return hit?.jumpable && dragPx >= 0 && dragPx < 5
        ? hit.date
        : null;
    }

    /**
     * Pass 2, gọi ngay sau renderScene.
     * Không clear canvas, không thay đổi canvas3d.ts.
     * Không tạo vòng requestAnimationFrame riêng.
     */
    export function drawSpaceOverlay(
      ctx: CanvasRenderingContext2D,
      overlay: Mtf3SpaceScene["overlay"],
      rot: Rot,
      width: number,
      height: number,
      state: {
        hoverId?: string | null;
        selectedId?: string | null;
        font?: string;
      } = {},
    ) {
      const w = Math.max(1, Math.round(width));
      const h = Math.max(1, Math.round(height));

      const screen = (p: P3) =>
        project(p, rot, w, h);

      const labels: {
        x: number;
        y: number;
        right: number;
      }[] = [];

      ctx.save();

      try {
        // renderScene để lại textBaseline và textAlign.
        // Tự đặt trạng thái của pass overlay.
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.font =
          "600 11px " +
          (state.font ?? "system-ui, sans-serif");

        for (const l of overlay.segments) {
          const a = screen(l.from);
          const b = screen(l.to);

          ctx.setLineDash(l.dash ?? []);
          ctx.strokeStyle = l.color;
          ctx.lineWidth = l.width;

          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }

        ctx.setLineDash([]);

        for (const m of overlay.rings) {
          const active =
            m.id === state.hoverId ||
            m.id === state.selectedId;

          if (!active && !m.r && !m.label) continue;

          const q = screen(m.p);
          const r = active && !m.r ? 7 : m.r;

          ctx.lineWidth = active ? 2.5 : 1.5;
          ctx.strokeStyle = active ? WHITE : m.stroke;

          if (r) {
            ctx.beginPath();

            if (m.shape) {
              ctx.moveTo(q.x, q.y - r);

              ctx.lineTo(
                q.x + r,
                q.y + (m.shape === "arrow" ? r : 0),
              );

              if (m.shape === "diamond") {
                ctx.lineTo(q.x, q.y + r);
              }

              ctx.lineTo(
                q.x - r,
                q.y + (m.shape === "arrow" ? r : 0),
              );

              ctx.closePath();
            } else {
              ctx.arc(
                q.x,
                q.y,
                r,
                0,
                Math.PI * 2,
              );
            }

            if (m.fill) {
              ctx.fillStyle = m.fill;
              ctx.fill();
            }

            ctx.stroke();
          }

          if (
            !m.label ||
            q.x < 0 ||
            q.x > w ||
            q.y < 0 ||
            q.y > h
          ) continue;

          const len = ctx.measureText(m.label).width;

          const x = clamp(
            q.x + r + 5,
            2,
            Math.max(2, w - len - 2),
          );

          // Thử các hàng gần điểm nhất, bỏ nhãn nếu hết chỗ.
          // Dữ liệu đầy đủ vẫn còn trong hitTargets và bảng.
          for (const dy of [0, -15, 15, -30, 30, -45, 45]) {
            const y = q.y + dy;

            if (
              y < 7 ||
              y > h - 7 ||
              labels.some(
                b =>
                  Math.abs(y - b.y) < 14 &&
                  x < b.right + 3 &&
                  x + len + 3 > b.x,
              )
            ) continue;

            labels.push({
              x,
              y,
              right: x + len,
            });

            if (dy) {
              ctx.beginPath();
              ctx.moveTo(q.x, q.y);
              ctx.lineTo(x, y);
              ctx.stroke();
            }

            ctx.fillStyle = m.stroke;
            ctx.fillText(m.label, x, y);

            break;
          }
        }
      } finally {
        ctx.restore();
      }
    }

    // FILE: global-quanta/src/lib/ta-command-center/chart/mtf3Space/index.ts
    import { analyze3 } from "../../../quant-core/mtf3/frame";
    import { prepareMtf3Bars } from "./prepareBars";
    import { tunnelScene } from "./tunnelScene";
    import { vcpScene } from "./vcpScene";
    import { trajectoryScene } from "./trajectoryScene";
    import type {
      Mtf3SpaceInput,
      Mtf3SpaceOpts,
      Mtf3SpaceScene,
      SpaceSource,
    } from "./types";

    export * from "./types";

    export {
      prepareMtf3Bars,
      tunnelScene,
      vcpScene,
      trajectoryScene,
    };

    export {
      drawSpaceOverlay,
      hitTestSpace,
      jumpDateForHit,
    } from "./overlay";

    export {
      DEFAULT_ROT,
      renderScene,
    } from "../../../kqkd/canvas3d";

    export const DEFAULT_SPACE_OPTS: Mtf3SpaceOpts = {
      range: 252,
      yMode: "index100",
      vcpTf: "D",
      slopeWindow: "1m",
      frames: {
        D: true,
        W: true,
        M: true,
      },
      layers: {
        ribbon: true,
        stage: true,
        base: true,
        dow: true,
        levels: false,
        swings: false,
        elliott: false,
      },
      showBookBand: true,
      showClimax: true,
    };

    /**
     * API công khai của mô-đun thuần.
     * Chỉ gọi từ chunk lazy sau khi mtf3Space3d === true.
     * Cờ FEATURE_MTF3_SPACE_3D mặc định false thuộc tầng tích hợp.
     *
     * Không gọi buildStructure3([]).
     * Mỗi lần dựng cảnh chỉ phân tích chuỗi nến một lần.
     */
    export function buildMtf3SpaceScene(
      input: Mtf3SpaceInput,
      opts = DEFAULT_SPACE_OPTS,
    ): Mtf3SpaceScene {
      const b = prepareMtf3Bars(input);
      const t = b.closedBars.length - 1;

      // ribbon3 gọi aggregate và closedIndex.
      // Không lấy kỳ W/M cuối chưa đóng.
      const a = t >= 0
        ? analyze3(b.closedBars)
        : null;

      const s: SpaceSource = {
        ...b,
        a,
        end: {
          D: t,
          W: a?.ribbon.wIdx[t] ?? -1,
          M: a?.ribbon.mIdx[t] ?? -1,
        },
      };

      switch (input.mode) {
        case "tunnel":
          return tunnelScene(s, opts);

        case "vcp":
          return vcpScene(s, opts);

        case "trajectory":
          return trajectoryScene(s, opts);
      }
    }

    // FILE: global-quanta/src/lib/ta-command-center/chart/mtf3Space/mtf3Space.test.ts
    import { expect, it } from "vitest";
    import {
      buildStructure3,
    } from "../../../quant-core/mtf3/doc";
    import {
      project,
      type P3,
    } from "../../../kqkd/canvas3d";
    import type {
      Structure3Doc,
    } from "../../../../hooks/useStructure3";
    import {
      buildMtf3SpaceScene,
      DEFAULT_SPACE_OPTS,
      DEFAULT_ROT,
      drawSpaceOverlay,
      hitTestSpace,
      jumpDateForHit,
      prepareMtf3Bars,
      type Mtf3SpaceMode,
      type Mtf3SpaceScene,
      type SpaceBar,
    } from "./index";
    import { relativeVolume } from "./vcpScene";

    /**
     * Fixture cục bộ hoàn toàn xác định.
     * Không gọi Gateway, không tải dữ liệu thị trường.
     */
    function prices(
      n: number,
      fn: (i: number) => number,
    ): SpaceBar[] {
      return Array.from({ length: n }, (_, i) => {
        const close = fn(i);

        return {
          date: new Date(
            Date.UTC(2020, 0, 1 + i),
          ).toISOString().slice(0, 10),
          open: close,
          high: close,
          low: close,
          close,
          volume: 100,
        };
      });
    }

    function path(knots: [number, number][]) {
      return prices(
        knots[knots.length - 1][0] + 1,
        i => {
          const k = knots.findIndex(([j]) => j >= i);

          if (!k) return knots[0][1];

          const [a, p] = knots[k - 1];
          const [b, q] = knots[k];

          return p + (q - p) * (i - a) / (b - a);
        },
      );
    }

    // 50 nến đầu tạo lịch sử trước đỉnh trái.
    // Nền thật dài 200 phiên, từ chỉ số 50 đến 249.
    //
    // T1 = (100 - 69) / 100 = 31%.
    // T2 = (99 - 82.17) / 99 = 17%.
    // T3 = (98 - 90.16) / 98 = 8%.
    // T4 = (97 - 94.09) / 97 = 3%.
    const vivo = path([
      [0, 65],
      [50, 100],
      [80, 69],
      [110, 99],
      [135, 82.17],
      [160, 98],
      [180, 90.16],
      [205, 97],
      [225, 94.09],
      [249, 96.8],
    ]);

    // Tạo chuyển tiếp S1 → S2 → S3 → S4 qua stageSeries thật.
    const cycle = path([
      [0, 100],
      [220, 104],
      [280, 160],
      [320, 175],
      [340, 121],
      [430, 50],
      [499, 60],
    ]);

    const modes = [
      "tunnel",
      "vcp",
      "trajectory",
    ] as const;

    const opts = {
      ...DEFAULT_SPACE_OPTS,
      layers: {
        ...DEFAULT_SPACE_OPTS.layers,
        levels: true,
        swings: true,
        elliott: true,
      },
    };

    function documentFor(bars: SpaceBar[]): Structure3Doc {
      if (!bars.length) throw new Error("Fixture rỗng");

      return {
        ...buildStructure3(bars, { elliott: false }),
        priceBasis: "INDEX_POINTS",
        symbol: "TEST",
        evidence: {
          label: "",
          note: "",
        },
      } as Structure3Doc;
    }

    function view(
      mode: Mtf3SpaceMode,
      dailyBars: SpaceBar[],
      options = opts,
    ) {
      // Không gọi buildStructure3([]).
      // Truyền snapshot cũ cho n=0 để bắt lỗi phục hồi dữ liệu.
      const doc = documentFor(
        dailyBars.length ? dailyBars : cycle,
      );

      return buildMtf3SpaceScene(
        { mode, dailyBars, doc },
        options,
      );
    }

    function bounded(v: Mtf3SpaceScene) {
      const check = (p: P3) => {
        if (
          ![p.x, p.y, p.z].every(
            x => Number.isFinite(x) && Math.abs(x) <= 1,
          )
        ) {
          throw new Error(JSON.stringify(p));
        }
      };

      for (const d of v.scene.items) {
        if ("pts" in d) d.pts.forEach(check);
        else check(d.p);
      }

      for (const l of v.overlay.segments) {
        check(l.from);
        check(l.to);
      }

      for (const m of v.overlay.rings) check(m.p);

      for (const a of Object.values(v.scene.axes)) {
        expect(
          a.ticks.every(t => Math.abs(t.v) <= 1),
        ).toBe(true);
      }
    }

    it("VIVO đo từ 200 nến trong nền, không dựng sẵn contractions", () => {
      const { table: b } = view("vcp", vivo);

      if (b.kind !== "vcp") throw new Error();

      expect(
        b.arcs.map(x => x.depthPct),
      ).toEqual([31, 17, 8, 3]);

      expect(
        b.arcs.map(x =>
          x.ratioToPrev == null
            ? null
            : +x.ratioToPrev.toFixed(3),
        ),
      ).toEqual([null, 0.548, 0.471, 0.375]);

      expect(
        b.arcs.map(x => x.meetsBookHalf),
      ).toEqual([null, true, true, true]);

      expect(b.footprint).toBe("40W 31/3 4T");
      expect(b.pivot).toBe(97);
      expect(b.vcpEngine).toBe(true);
      expect(b.h3Label).toContain("−2,80%");
    });

    it("phá vỡ dùng TB50 trước phiên, dryUp gồm phiên cuối", () => {
      const bars = prices(
        251,
        i => i === 250 ? 98 : vivo[i].close,
      );

      bars[250].volume = 200;

      const b = view("vcp", bars).table;

      if (b.kind !== "vcp") throw new Error();

      expect(b.breakout).toEqual({
        date: bars[250].date,
        volRatio: 2,
      });

      // TB10 = 110, TB50 = 102.
      // Engine làm tròn 110/102 thành 1,08.
      expect(b.dryUp).toBe(1.08);

      const doc = documentFor(bars);
      doc.bases!.D!.leftHigh = 0;

      expect(
        buildMtf3SpaceScene({
          mode: "vcp",
          doc,
        }).scene.items,
      ).toHaveLength(0);
    });

    it("30 nến, kiểm tra riêng fixture tài liệu giả lập S2, Dow và S/R", () => {
      const bars = cycle.slice(0, 30);
      const doc = documentFor(bars);

      const d = doc.structure!.frames.D;
      const date = bars[29].date;

      // Fixture chỉ kiểm lớp vẽ.
      // Engine thật không thể xác nhận S2 với 30 nến.
      d.segments = [
        {
          from: bars[0].date,
          to: date,
          stage: "S2",
          bars: 30,
        },
      ];

      d.events = [
        {
          date,
          type: "CHOCH_UP",
          close: 101,
          label: "CHoCH",
        },
      ];

      doc.bases!.levels = [
        {
          lo: 99,
          hi: 99,
          price: 99,
          touches: 2,
          strength: 2,
          frames: ["D"],
          role: "support",
          flipped: false,
          lastTouch: date,
        },
      ];

      const v = buildMtf3SpaceScene(
        { mode: "tunnel", doc },
        opts,
      );

      expect(
        v.scene.items.some(
          x => x.kind === "poly" && x.fill === "#34d39973",
        ),
      ).toBe(true);

      expect(
        v.scene.items.some(
          x => x.kind === "dot" && x.r === 4,
        ),
      ).toBe(true);

      expect(
        v.scene.items.some(
          x =>
            x.kind === "poly" &&
            x.fill === "rgba(52,211,153,0.14)",
        ),
      ).toBe(true);

      const live = view("tunnel", bars).table;

      expect(
        live.kind === "tunnel" && live.firstCloseD,
      ).toBe(bars[0].close);
    });

    it("các ngưỡng dữ liệu, không nội suy MA200, mọi tọa độ hữu hạn", () => {
      for (const n of [
        0, 1, 14, 15, 19, 20, 50, 63,
        119, 120, 199, 200, 219, 220,
        251, 252, 260, 299, 300, 326, 500,
      ]) {
        const bars = cycle.slice(0, n);

        for (const mode of modes) {
          const v = view(mode, bars);
          const b = v.table;

          bounded(v);

          expect(v.meta.engineVersion).toBe("3.1.0-s6");

          expect(v.meta.validationLabel).toBe(
            "MÔ TẢ · kiểm định MTF-v3 KHÔNG ĐẠT (H1–H6, 3.0.0-s6)",
          );

          if (mode === "tunnel" && n < 20) {
            expect(v.scene.items).toHaveLength(0);
          }

          if (mode === "tunnel" && n < 200) {
            expect(
              v.scene.items.some(
                x =>
                  x.kind === "line" &&
                  x.color === "#fca5a5",
              ),
            ).toBe(false);
          }

          if (b.kind === "vcp" && n <= 15) {
            expect(b.available).toBe(false);
          }

          if (b.kind === "trajectory") {
            expect(b.partialWindow).toBe(
              n >= 120 && n < 252,
            );

            expect(b.available).toBe(n >= 220);

            expect(
              b.current?.slope5m != null,
            ).toBe(n >= 300);
          }
        }
      }

      bounded(
        view("tunnel", cycle, {
          ...opts,
          yMode: "dev50Atr",
        }),
      );

      bounded(
        view("trajectory", cycle, {
          ...opts,
          yMode: "templateScore",
          slopeWindow: "5m",
          range: 500,
        }),
      );
    });

    it("đồng nhất với buildStructure3 ở kỳ đóng cuối cùng", () => {
      for (const bars of [
        cycle,
        vivo,
        cycle.slice(0, 326),
      ]) {
        const d = buildStructure3(
          bars,
          { elliott: false },
        );

        const tt = view("trajectory", bars).table;
        const tunnel = view("tunnel", bars).table;

        if (
          tt.kind !== "trajectory" ||
          tunnel.kind !== "tunnel"
        ) throw new Error();

        const c = d.structure.context!;

        expect([
          tt.current?.stage,
          tt.current?.stageAge,
          tt.current?.score,
        ]).toEqual([
          c.D.stage,
          c.D.stageAge,
          c.D.templateScore,
        ]);

        expect(
          tt.current?.checks.slice(0, 7),
        ).toEqual(c.D.template);

        expect(tunnel.align).toBe(
          d.ribbon.context!.align,
        );

        expect(tunnel.nested).toBe(
          d.ribbon.context!.nested,
        );

        for (const row of tunnel.rows) {
          const k = row.tf;
          const f = c[k];
          const r = d.ribbon.context![k];

          expect([
            row.stage,
            row.stageAge,
            row.templateScore,
            row.protectedLow,
            row.close,
            row.bars,
            row.order,
          ]).toEqual([
            f.stage,
            f.stageAge,
            f.templateScore,
            f.protectedLow,
            r.close,
            r.bars,
            r.order,
          ]);

          if (k === "M") continue;

          const b = view("vcp", bars, {
            ...opts,
            vcpTf: k,
          }).table;

          const ref = d.bases[k];

          if (b.kind !== "vcp") throw new Error();

          expect(b.available).toBe(!!ref);

          if (ref) {
            expect([
              b.vcpEngine,
              b.valid,
              b.pivot,
              b.footprint,
              b.dryUp,
              b.baseCount,
              b.breakout,
            ]).toEqual([
              ref.vcp,
              ref.valid,
              ref.pivot,
              ref.footprint,
              ref.dryUp,
              ref.baseCount,
              ref.breakout,
            ]);
          }
        }
      }
    });

    it("cắt trước phân tích, không mang mức, sóng hay snapshot tương lai vào replay", () => {
      for (const [all, k] of [
        [cycle, 347],
        [vivo, 240],
      ] as const) {
        const before = all.slice(0, k);
        const replayDate = before[k - 1].date;

        for (const mode of modes) {
          const make = (bars: SpaceBar[]) =>
            buildMtf3SpaceScene(
              {
                mode,
                doc: documentFor(bars),
                dailyBars: bars,
                replayDate,
              },
              opts,
            );

          const x = make(all);
          const y = make(before);

          expect(x.meta.asOfUsed).toBe(replayDate);

          // notices có thể khác do ngày snapshot nguồn khác nhau.
          // Hình học, bảng và điểm tương tác phải giống tuyệt đối.
          expect([
            x.table,
            x.scene,
            x.overlay,
            x.hitTargets,
          ]).toEqual([
            y.table,
            y.scene,
            y.overlay,
            y.hitTargets,
          ]);

          for (const h of Object.values(x.hitTargets)) {
            expect(
              h.date <= replayDate &&
              (
                !h.confirmedDate ||
                h.confirmedDate <= replayDate
              ),
            ).toBe(true);
          }
        }
      }

      const a = view(
        "trajectory",
        cycle.slice(0, 499),
      ).table;

      const b = view("trajectory", cycle).table;

      if (
        a.kind !== "trajectory" ||
        b.kind !== "trajectory"
      ) throw new Error();

      expect(
        a.recentRows.slice(1),
      ).toEqual(b.recentRows.slice(0, -1));

      const old = documentFor(vivo.slice(0, 230));

      expect(
        prepareMtf3Bars({
          mode: "tunnel",
          doc: old,
          dailyBars: vivo,
        }).closedBars,
      ).toEqual(vivo.slice(0, 230));
    });

    it("lọc partial và giá lỗi, kể cả khi tài liệu đi trước", () => {
      const doc = documentFor(vivo);

      const bad = [
        ...vivo.slice(0, -2),
        { ...vivo[248], low: 0 },
        { ...vivo[249], partial: true },
      ];

      const b = prepareMtf3Bars({
        mode: "tunnel",
        doc,
        dailyBars: bad,
      });

      expect(b.partialBarDropped).toBe(true);
      expect(b.asOfUsed).toBe(vivo[247].date);
      expect(b.snapshot).toBeNull();

      expect(b.closedBars).toEqual(
        vivo.slice(0, -2),
      );

      expect(
        prepareMtf3Bars({
          mode: "vcp",
          doc,
          dailyBars: bad,
          replayDate: vivo[247].date,
        }).partialBarDropped,
      ).toBe(false);
    });

    it("thiếu chuỗi hoặc lệch cơ sở giá, không ghép dữ liệu", () => {
      const doc = {
        ...documentFor(vivo),
        elliott: { error: "x" },
      };

      for (const mode of modes) {
        for (const dailyBars of [undefined, cycle]) {
          const v = buildMtf3SpaceScene(
            {
              mode,
              doc,
              dailyBars,
              dailyPriceBasis: dailyBars
                ? "LEGACY"
                : null,
            },
            {
              ...opts,
              yMode: "dev50Atr",
            },
          );

          expect(v.meta.degraded).toBe(true);

          expect(v.meta.basisMismatch).toBe(
            !!dailyBars,
          );

          const b = v.table;

          if (b.kind === "trajectory") {
            expect(b.current).toBeNull();
          }

          if (b.kind === "vcp") {
            expect(b.hasVolume).toBe(false);
            expect(b.arcs).toHaveLength(4);
          }

          if (b.kind === "tunnel") {
            expect(b.yMode).toBe("price");

            expect(
              v.scene.items.some(
                x =>
                  x.kind === "line" &&
                  x.color === "#79a8ff" &&
                  x.width === 2,
              ),
            ).toBe(false);
          }

          bounded(v);

          const past = buildMtf3SpaceScene({
            mode,
            doc,
            replayDate: vivo[150].date,
          });

          expect(past.scene.items).toHaveLength(0);
        }
      }
    });

    it("ngưỡng #6/#7 trên trục pos52, chỉ cho phiên hiện tại", () => {
      for (const [hi, x6, x7] of [
        [20, 0.3, 0.5],
        [50, 0.075, 0.6875],
      ]) {
        const v = view(
          "trajectory",
          prices(300, i => i % 2 ? hi : 10),
        );

        if (v.table.kind !== "trajectory") {
          throw new Error();
        }

        expect(v.table.thresholds).toEqual({
          x6,
          x7,
        });

        // Kiểm cả tọa độ hình học, không chỉ dữ liệu bảng.
        expect(
          v.overlay.segments.map(l => l.from.x),
        ).toEqual([
          2 * x6 - 1,
          2 * x7 - 1,
        ]);
      }

      const flat = view(
        "trajectory",
        prices(300, () => 10),
      ).table;

      if (flat.kind !== "trajectory") {
        throw new Error();
      }

      expect(flat.current?.pos52).toBeNull();
      expect(flat.current?.dev200Atr).toBeNull();
      expect(flat.thresholds).toBeNull();
    });

    it("quỹ đạo đủ bốn giai đoạn và đổi dấu Y, Z", () => {
      const v = view("trajectory", cycle, {
        ...opts,
        range: 500,
      });

      expect([
        ...new Set(
          Object.values(v.hitTargets).map(
            h => h.title.slice(-2),
          ),
        ),
      ]).toEqual(["S1", "S2", "S3", "S4"]);

      const dots = v.scene.items.flatMap(
        x => x.kind === "dot" ? [x.p] : [],
      );

      for (const k of ["y", "z"] as const) {
        expect(
          dots.some(p => p[k] > 0) &&
          dots.some(p => p[k] < 0),
        ).toBe(true);
      }
    });

    it("KL chỉ lấy 20–50 kỳ trước, tách giảm mạnh nhất và KL cao", () => {
      const bars = vivo.map(b => ({ ...b }));

      bars[50].volume = 600;

      expect(relativeVolume(bars, 19)).toBeNull();
      expect(relativeVolume(bars, 20)).toBe(1);
      expect(relativeVolume(bars, 50)).toBe(6);

      expect(
        relativeVolume(bars.slice(0, 51), 50),
      ).toBe(6);

      const zero = view(
        "vcp",
        vivo.map(b => ({ ...b, volume: 0 })),
      ).table;

      if (zero.kind !== "vcp") throw new Error();

      expect(zero.hasVolume).toBe(false);

      expect(
        zero.points.every(p => p.volRatio == null),
      ).toBe(true);

      const sample = path([
        [0, 60],
        [235, 150],
        [247, 145],
        [248, 141],
        [252, 140],
        [253, 146],
        [260, 149],
      ]);

      sample[247].volume = 800;
      sample[253].volume = 500;

      const v = view("vcp", sample).table;

      if (v.kind !== "vcp") throw new Error();

      // Giảm mạnh nhất ở 248, KL kỷ lục ở 247.
      expect(
        v.points.find(p => p.maxDown)?.date,
      ).toBe(sample[248].date);

      expect(
        v.points.find(p => p.bigDemand)?.date,
      ).toBe(sample[253].date);

      expect(
        v.points.some(p => p.highVolDown),
      ).toBe(false);

      sample[248].volume = 400;

      const high = view("vcp", sample).table;

      expect(
        high.kind === "vcp" &&
        high.points.some(p => p.highVolDown),
      ).toBe(true);

      const shape = view(
        "vcp",
        path([
          [0, 60],
          [235, 150],
          [255, 130],
          [257, 149],
        ]),
      ).table;

      expect(
        shape.kind === "vcp" && shape.vShape,
      ).toBe(true);
    });

    it("đúng bán kính 12/18 CSS px, ưu tiên gần nhất, kéo 5 px không nhảy", () => {
      const v = view("trajectory", cycle);

      const [a, b] = Object.values(v.hitTargets);

      const hits = [
        {
          id: a.id,
          x: 0,
          y: 0,
        },
      ];

      const pick = (x: number, touch = false) =>
        hitTestSpace(
          hits,
          v.hitTargets,
          x,
          0,
          touch,
        );

      expect(pick(12)).toBe(a);
      expect(pick(12.01)).toBeNull();

      expect(pick(18, true)).toBe(a);
      expect(pick(18.01, true)).toBeNull();

      hits.push({
        id: b.id,
        x: 9,
        y: 0,
      });

      expect(pick(8)).toBe(b);

      expect(
        jumpDateForHit(b, 4.99),
      ).toBe(b.date);

      expect(
        jumpDateForHit(b, 5),
      ).toBeNull();

      const p = { x: 0.4, y: 0, z: 0 };

      const q = project(
        p,
        DEFAULT_ROT,
        640,
        320,
      );

      const arcs: number[][] = [];
      const noop = () => {};

      const ctx = {
        save: noop,
        restore: noop,
        setLineDash: noop,
        beginPath: noop,
        stroke: noop,
        arc: (...args: number[]) => arcs.push(args),
      } as unknown as CanvasRenderingContext2D;

      drawSpaceOverlay(
        ctx,
        {
          segments: [],
          rings: [
            {
              id: a.id,
              p,
              r: 0,
              stroke: "#fff",
            },
          ],
        },
        DEFAULT_ROT,
        640,
        320,
        { hoverId: a.id },
      );

      expect(
        arcs[0].slice(0, 2),
      ).toEqual([q.x, q.y]);
    });

    /**
     * Đo riêng trên desktop.
     * Không tính tạo fixture, buildStructure3, renderScene hay Canvas.
     * Bỏ .skip để đo p50 và p95 sau 15 lượt làm nóng mỗi chế độ.
     *
     * Chạy từ global-quanta:
     * npx vitest run src/lib/ta-command-center/chart/mtf3Space/mtf3Space.test.ts
     * npx tsc --noEmit
     * node scripts/ui-lint.mjs
     *
     * Kết quả kiểm tra bản đề xuất trong bộ nhớ, Node 24.17.0:
     * - TypeScript 5.9.3 strict, không có chẩn đoán lỗi ở 8 tệp mới.
     * - 12 nhóm kiểm tra qua bộ so khớp @vitest/expect.
     * - Không có kết quả khớp ở cả 10 biểu thức kiểm tra UI của repo.
     * - tunnel      p50 1,74 ms | p95 2,03 ms.
     * - vcp         p50 1,61 ms | p95 3,03 ms.
     * - trajectory  p50 1,63 ms | p95 2,18 ms.
     *
     * CLAUDE-KIỂM: phiên cố vấn chỉ đọc, chưa tạo tệp và chưa chạy
     * Vitest CLI hoặc build Vite trên cây mã đã tích hợp.
     * Cần đo riêng khung vẽ Canvas, heap và kích thước chunk lazy
     * sau khi nối UI cùng cờ mtf3Space3d.
     */
    it.skip("ngân sách 10 ms cho 500 nến", () => {
      const doc = documentFor(cycle);

      for (const mode of modes) {
        const input = {
          mode,
          doc,
          dailyBars: cycle,
        };

        const options = {
          ...DEFAULT_SPACE_OPTS,
          range: 500 as const,
        };

        const ms: number[] = [];

        for (let i = 0; i < 75; i++) {
          const start = performance.now();

          buildMtf3SpaceScene(input, options);

          if (i >= 15) {
            ms.push(performance.now() - start);
          }
        }

        ms.sort((a, b) => a - b);

        console.info(mode, {
          p50: ms[30],
          p95: ms[56],
        });

        expect(ms[56]).toBeLessThanOrEqual(10);
      }
    });
