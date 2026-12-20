import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import {
  clamp,
  type Hit,
  type Rot,
} from "../../../../lib/kqkd/canvas3d";

import {
  DEFAULT_ROT,
  DEFAULT_SPACE_OPTS,
  buildMtf3SpaceScene,
  drawSpaceOverlay,
  hitTestSpace,
  jumpDateForHit,
  renderScene,
  type Mtf3SpaceInput,
  type Mtf3SpaceMode,
  type Mtf3SpaceOpts,
  type Mtf3SpaceScene,
  type SpaceHitTarget,
  type TunnelLayerKey,
  type TunnelTableData,
  type VcpTableData,
  type TrajectoryTableData,
} from "../../../../lib/ta-command-center/chart/mtf3Space";

import {
  STAGE,
} from "../../../../lib/ta-command-center/chart/mtf3Space/overlay";

import "./structureSpace3D.css";

export interface StructureSpace3DProps
  extends Omit<Mtf3SpaceInput, "mode"> {
  onJumpDate?: (date: string) => void;
  dailyLastPartial?: boolean;
}

type Mode = Mtf3SpaceMode;
type Options = Mtf3SpaceOpts;
type View = Mtf3SpaceScene;

const MODES = [
  ["tunnel", "Đường hầm D/W/M"],
  ["vcp", "Phễu VCP"],
  ["trajectory", "Quỹ đạo chu kỳ"],
] as const;

const MODE_NAMES: Record<Mode, string> = {
  tunnel: "Đường hầm D/W/M",
  vcp: "Phễu VCP",
  trajectory: "Quỹ đạo chu kỳ",
};

const FRAMES = ["D", "W", "M"] as const;

const LAYERS: readonly [TunnelLayerKey, string][] = [
  ["ribbon", "Dải MA"],
  ["stage", "GĐ S1–S4"],
  ["base", "Nền · Pivot"],
  ["dow", "Dow"],
  ["levels", "S/R"],
  ["swings", "Sóng"],
  ["elliott", "Elliott"],
];

const FRAME_COLORS = {
  D: "#79a8ff",
  W: "#57d8c3",
  M: "#c4a7ff",
};

const MA_COLORS = [
  ["EMA21", "#3b82f6"],
  ["EMA50", "#facc15"],
  ["EMA100", "#a855f7"],
  ["MA200", "#fca5a5"],
] as const;

const STAGES = ["S1", "S2", "S3", "S4"] as const;

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.4;
const ZOOM_STEP = 1.1;

const VALIDATION = "MÔ TẢ · kiểm định MTF-v3 KHÔNG ĐẠT";

const numberFormat = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 2,
});

function num(value: number | null | undefined) {
  return value == null || !Number.isFinite(value)
    ? "—"
    : numberFormat.format(value);
}

function pct(value: number | null | undefined) {
  return value == null || !Number.isFinite(value)
    ? "—"
    : `${num(value)}%`;
}

function fractionPct(value: number | null | undefined) {
  return value == null ? "—" : pct(value * 100);
}

function multiple(value: number | null | undefined) {
  return value == null || !Number.isFinite(value)
    ? "—"
    : `${num(value)}×`;
}

function check(value: boolean | null) {
  return value == null ? "—" : value ? "Có" : "Không";
}

function freshOptions(): Options {
  return {
    ...DEFAULT_SPACE_OPTS,
    frames: { ...DEFAULT_SPACE_OPTS.frames },
    layers: { ...DEFAULT_SPACE_OPTS.layers },
  };
}

function initialOptions(): Record<Mode, Options> {
  return {
    tunnel: freshOptions(),
    vcp: freshOptions(),
    trajectory: freshOptions(),
  };
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;

    const query = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    const update = () => setReduced(query.matches);

    update();
    query.addEventListener?.("change", update);

    return () => query.removeEventListener?.("change", update);
  }, []);

  return reduced;
}

function Chip({
  active,
  children,
  disabled = false,
  onClick,
  title,
}: {
  active: boolean;
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      title={title}
    >
      {children}
    </button>
  );
}

function Group({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      className="m3s-group"
      role="group"
      aria-label={label}
    >
      <span className="m3s-group-label">{label}</span>
      {children}
    </div>
  );
}

function SecondaryControls({
  children,
}: {
  children: ReactNode;
}) {
  const element = useRef<HTMLDetailsElement>(null);

  useLayoutEffect(() => {
    const node = element.current;
    const root = node?.closest(".m3s");

    if (!node || !root) return;

    let previous: boolean | undefined;

    const measure = () => {
      const width = Math.round(root.getBoundingClientRect().width);
      const desktop = width === 0 || width >= 900;

      if (desktop !== previous) {
        node.open = desktop;
        previous = desktop;
      }
    };

    measure();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);

      observer.observe(root);

      return () => observer.disconnect();
    }

    window.addEventListener("resize", measure);

    return () => window.removeEventListener("resize", measure);
  }, []);

  return (
    <details className="m3s-filters" ref={element}>
      <summary>Khung và lớp hiển thị</summary>
      <div className="m3s-controls">{children}</div>
    </details>
  );
}

interface ControlsProps {
  mode: Mode;
  options: Options;
  degraded: boolean;
  replaying: boolean;
  change: (patch: Partial<Options>) => void;
}

function Controls({
  mode,
  options: o,
  degraded,
  replaying,
  change,
}: ControlsProps) {
  if (mode === "vcp") {
    return (
      <div className="m3s-controls">
        <Group label="Khung VCP">
          {(["D", "W"] as const).map(tf => (
            <Chip
              key={tf}
              active={o.vcpTf === tf}
              onClick={() => change({ vcpTf: tf })}
            >
              {tf}
            </Chip>
          ))}
        </Group>

        <Group label="Lớp VCP">
          <Chip
            active={o.showBookBand}
            onClick={() => change({
              showBookBand: !o.showBookBand,
            })}
          >
            Vùng sách 10–35%
          </Chip>

          <Chip
            active={!degraded && o.showClimax}
            disabled={degraded}
            title={
              degraded
                ? "Cần chuỗi ngày cùng cơ sở giá"
                : "Đánh dấu các kỳ có biến động giá và khối lượng lớn"
            }
            onClick={() => change({
              showClimax: !o.showClimax,
            })}
          >
            Đánh dấu giảm mạnh / cầu lớn
          </Chip>
        </Group>
      </div>
    );
  }

  if (mode === "trajectory") {
    return (
      <div className="m3s-controls">
        <Group label="Cửa sổ">
          {([126, 252, 500] as const).map(range => (
            <Chip
              key={range}
              active={o.range === range}
              onClick={() => change({ range })}
            >
              {range} phiên
            </Chip>
          ))}
        </Group>

        <Group label="Trục Y">
          <Chip
            active={o.yMode !== "templateScore"}
            onClick={() => change({ yMode: "index100" })}
          >
            Lệch MA200 (ATR)
          </Chip>

          <Chip
            active={o.yMode === "templateScore"}
            onClick={() => change({ yMode: "templateScore" })}
          >
            Điểm TT
          </Chip>
        </Group>

        <Group label="Trục Z">
          <Chip
            active={o.slopeWindow === "1m"}
            onClick={() => change({ slopeWindow: "1m" })}
          >
            Dốc 1 tháng
          </Chip>

          <Chip
            active={o.slopeWindow === "5m"}
            onClick={() => change({ slopeWindow: "5m" })}
          >
            Dốc 5 tháng
          </Chip>
        </Group>
      </div>
    );
  }

  return (
    <>
      <div className="m3s-controls">
        <Group label="Phạm vi">
          {([63, 126, 252] as const).map(range => (
            <Chip
              key={range}
              active={o.range === range}
              onClick={() => change({ range })}
            >
              {range} phiên
            </Chip>
          ))}
        </Group>

        <Group label="Trục Y">
          <Chip
            active={!degraded && o.yMode === "index100"}
            disabled={degraded}
            onClick={() => change({ yMode: "index100" })}
          >
            Chỉ số 100
          </Chip>

          <Chip
            active={!degraded && o.yMode === "dev50Atr"}
            disabled={degraded}
            title={
              degraded
                ? "Thiếu giá đóng cửa và ATR cùng khung"
                : "Độ lệch so với EMA50 theo ATR của từng khung"
            }
            onClick={() => change({ yMode: "dev50Atr" })}
          >
            Lệch EMA50 (ATR)
          </Chip>

          {degraded && (
            <span className="m3s-muted">Giá tài liệu</span>
          )}
        </Group>
      </div>

      <SecondaryControls>
        <Group label="Khung">
          {FRAMES.map(tf => {
            const last =
              o.frames[tf] &&
              FRAMES.filter(key => o.frames[key]).length === 1;

            return (
              <Chip
                key={tf}
                active={o.frames[tf]}
                disabled={last}
                title={last ? "Giữ ít nhất một khung" : undefined}
                onClick={() => change({
                  frames: {
                    ...o.frames,
                    [tf]: !o.frames[tf],
                  },
                })}
              >
                {tf}
              </Chip>
            );
          })}
        </Group>

        <Group label="Lớp">
          {LAYERS.map(([key, label]) => {
            const blocked = key === "elliott" && replaying;

            return (
              <Chip
                key={key}
                active={!blocked && o.layers[key]}
                disabled={blocked}
                title={
                  blocked
                    ? "Elliott không tính trong chế độ phát lại"
                    : undefined
                }
                onClick={() => change({
                  layers: {
                    ...o.layers,
                    [key]: !o.layers[key],
                  },
                })}
              >
                {label}
              </Chip>
            );
          })}
        </Group>
      </SecondaryControls>
    </>
  );
}

function Metrics({
  items,
}: {
  items: readonly (readonly [string, ReactNode])[];
}) {
  return (
    <dl className="m3s-metrics">
      {items.map(([label, value]) => (
        <Fragment key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

function DataTable({
  id,
  caption,
  columns,
  rows,
  empty,
}: {
  id?: string;
  caption: string;
  columns: readonly string[];
  rows: readonly (readonly ReactNode[])[];
  empty: string;
}) {
  return (
    <div
      className="m3s-table-wrap"
      role="region"
      aria-label={caption}
      tabIndex={0}
    >
      <table id={id}>
        <caption>{caption}</caption>

        <thead>
          <tr>
            {columns.map(column => (
              <th key={column} scope="col">{column}</th>
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.length ? rows.map((row, index) => (
            <tr key={index}>
              <th scope="row">{row[0]}</th>

              {row.slice(1).map((value, cell) => (
                <td key={cell}>{value}</td>
              ))}
            </tr>
          )) : (
            <tr>
              <td colSpan={columns.length} className="m3s-empty-cell">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function TunnelData({
  table: t,
  tableId,
}: {
  table: TunnelTableData;
  tableId: string;
}) {
  return (
    <>
      <DataTable
        id={tableId}
        caption="Đường hầm · số liệu ba khung"
        columns={[
          "Khung",
          "Nến",
          "Đóng cửa",
          "Chỉ số",
          "GĐ (tuổi)",
          "Dow",
          "Dải EMA (τ)",
          "TT",
          "MA200",
        ]}
        rows={t.rows.map(row => [
          row.tf,
          num(row.bars),
          num(row.close),
          num(row.index100),
          row.stage === "NA"
            ? "—"
            : `${row.stage} (${row.stageAge})`,
          row.dowLabel,
          num(row.order),
          `${row.templateScore}/${row.templateTotal}`,
          row.ma200Missing ? "Chưa đủ 200 kỳ" : "Có",
        ])}
        empty="Chưa có số liệu ba khung."
      />

      <Metrics
        items={[
          [
            "Gốc 100",
            t.firstCloseD == null
              ? "—"
              : `${num(t.firstCloseD)} · ${t.firstDate}`,
          ],
          [
            "Thang giá",
            t.yMode === "price"
              ? "Giá tài liệu"
              : t.yMode === "dev50Atr"
                ? "EMA50 / ATR cùng khung"
                : "Chỉ số 100",
          ],
          ["Đồng thuận 3 khung", num(t.align)],
          [
            "Mở rộng lồng khung",
            t.nested === "up"
              ? "Tăng"
              : t.nested === "down"
                ? "Giảm"
                : "—",
          ],
          ["Số mức S/R", num(t.levelCount)],
        ]}
      />

      {t.bases.length > 0 && (
        <Metrics
          items={t.bases.map(base => [
            `Nền ${base.tf}`,
            [
              base.footprint,
              base.baseCount == null
                ? null
                : `ước lượng thứ ${base.baseCount}`,
              base.valid ? "đủ điều kiện nền" : "chưa đủ điều kiện nền",
            ].filter(Boolean).join(" · "),
          ] as const)}
        />
      )}

      {t.rows.length > 0 && (
        <details>
          <summary>Mốc Dow và đáy bảo vệ</summary>

          <DataTable
            caption="Sự kiện Dow gần nhất"
            columns={["Khung", "Ngày", "Sự kiện", "Đáy bảo vệ"]}
            rows={t.rows.map(row => [
              row.tf,
              row.lastEvent?.date ?? "—",
              row.lastEvent?.label ?? "—",
              num(row.protectedLow),
            ])}
            empty="Chưa có sự kiện Dow."
          />
        </details>
      )}
    </>
  );
}

function VcpPoints({
  table,
}: {
  table: VcpTableData;
}) {
  const [open, setOpen] = useState(false);

  if (!table.points.length) return null;

  return (
    <details
      onToggle={event => setOpen(event.currentTarget.open)}
    >
      <summary>
        Giá và khối lượng từng kỳ ({table.points.length})
      </summary>

      {open && (
        <DataTable
          caption={`VCP ${table.tf} · giá và khối lượng`}
          columns={[
            "Ngày",
            "Đóng cửa",
            "Thấp nhất",
            "So đỉnh trái",
            "KL/TB50",
            "Đặc điểm",
          ]}
          rows={table.points.map(point => [
            point.date,
            num(point.close),
            num(point.low),
            pct(point.closePct),
            point.volRatio == null
              ? "—"
              : `${multiple(point.volRatio)}${point.partial ? " *" : ""}`,
            [
              point.undercut && "Rũ bỏ",
              point.maxDown && "Giảm mạnh nhất GĐ2",
              point.highVolDown && "Giảm, KL lớn",
              point.bigDemand && "Cầu lớn",
            ].filter(Boolean).join(" · ") || "—",
          ])}
          empty="Chưa có chuỗi giá."
        />
      )}

      {open && (
        <p className="m3s-muted">
          * Tạm tính từ 20–49 kỳ trước. Trục Z giới hạn ở 4×,
          bảng giữ tỷ lệ thực.
        </p>
      )}
    </details>
  );
}

function VcpData({
  table: t,
  tableId,
}: {
  table: VcpTableData;
  tableId: string;
}) {
  return (
    <>
      <p className="m3s-validation" data-testid="m3s-h3">
        {t.h3Label.replace("H3 ngoài mẫu:", "H3 ngoài mẫu")}
      </p>

      <DataTable
        id={tableId}
        caption={`Phễu VCP ${t.tf} · các nhịp co`}
        columns={[
          "Nhịp",
          "Đỉnh (ngày)",
          "Đáy (ngày)",
          "Độ sâu",
          "So nhịp trước",
          "Mốc ≈ 0,5× (≤ 0,55)",
          "Engine (≤ 0,75)",
        ]}
        rows={t.arcs.map(arc => [
          arc.label,
          `${num(arc.hi)} · ${arc.hiDate}`,
          `${num(arc.lo)} · ${arc.loDate}`,
          pct(arc.depthPct),
          multiple(arc.ratioToPrev),
          check(arc.meetsBookHalf),
          check(arc.meetsEngine),
        ])}
        empty={
          t.available
            ? "Chưa có nhịp co đã xác nhận."
            : "Chưa có vùng củng cố."
        }
      />

      {t.available && (
        <Metrics
          items={[
            ["Dấu chân", t.footprint ?? "—"],
            ["Loại nền", t.patternLabel ?? "—"],
            ["Chiều dài", `${t.bars} ${t.tf === "D" ? "phiên" : "tuần"}`],
            ["Độ sâu", pct(t.depthPct)],
            ["KL 10/50 gồm kỳ cuối", multiple(t.dryUp)],
            ["Nền thứ N theo đỉnh H", num(t.baseCount)],
            ["Pivot", num(t.pivot)],
            ["Số lần rũ bỏ", num(t.undercutCount)],
            ["VCP theo engine", check(t.vcpEngine)],
            ["Đủ điều kiện nền", check(t.valid)],
            ["Chữ V", check(t.vShape)],
            [
              "Phá vỡ",
              t.breakout
                ? `${t.breakout.date} · ${multiple(t.breakout.volRatio)}`
                : "—",
            ],
          ]}
        />
      )}

      {t.warnings.length > 0 && (
        <ul className="m3s-notices" aria-label="Lưu ý nền giá">
          {Array.from(new Set(t.warnings)).map(message => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}

      <VcpPoints table={t} />

      <p className="m3s-muted">
        Mốc 0,55× minh họa mức co khoảng một nửa.
        Engine dùng ngưỡng 0,75×. Các ngưỡng bổ sung chỉ phục vụ mô tả.
      </p>
    </>
  );
}

function TrajectoryData({
  table: t,
  tableId,
}: {
  table: TrajectoryTableData;
  tableId: string;
}) {
  const current = t.current;

  return (
    <>
      <DataTable
        id={tableId}
        caption="Quỹ đạo chu kỳ · 12 phiên gần nhất"
        columns={[
          "Ngày",
          "GĐ (tuổi)",
          "Vị trí 52 tuần",
          "Lệch MA200 (ATR)",
          "Dốc 1T",
          "Dốc 5T",
          "TT",
        ]}
        rows={t.recentRows.map(row => [
          row.date,
          row.stage === "NA"
            ? "—"
            : `${row.stage} (${row.stageAge})`,
          `${fractionPct(row.pos52)}${row.partialWindow ? " *" : ""}`,
          num(row.dev200Atr),
          fractionPct(row.slope1m),
          fractionPct(row.slope5m),
          `${row.score}/7`,
        ])}
        empty="Chưa có điểm quỹ đạo."
      />

      <Metrics
        items={[
          ["Cửa sổ thực tế", `${t.windowUsed} phiên`],
          ["Vị trí biên 52 tuần", fractionPct(current?.pos52)],
          ["Lệch MA200 (ATR)", num(current?.dev200Atr)],
          ["Dốc MA200 1 tháng", fractionPct(current?.slope1m)],
          ["Dốc MA200 5 tháng", fractionPct(current?.slope5m)],
          [
            "Giai đoạn",
            current && current.stage !== "NA"
              ? `${current.stage} · ${current.stageAge} phiên`
              : "—",
          ],
          ["Trend Template", current ? `${current.score}/7` : "—"],
          [
            "Vị trí ngưỡng #6 / #7",
            t.thresholds
              ? `${fractionPct(t.thresholds.x6)} / ${fractionPct(t.thresholds.x7)}`
              : "—",
          ],
        ]}
      />

      {current && (
        <div className="m3s-checks">
          <h5>Trend Template</h5>

          <ul>
            {current.checks.map(item => (
              <li key={item.key}>
                <span
                  className="m3s-check-result"
                  aria-label={
                    item.ok == null
                      ? "Chưa đủ dữ liệu"
                      : item.ok ? "Đạt" : "Không đạt"
                  }
                >
                  {item.ok == null ? "—" : item.ok ? "✓" : "✗"}
                </span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!current && t.missingRsNote && (
        <p className="m3s-muted">
          #8 RS (IBD ≥ 70) chưa có dữ liệu.
        </p>
      )}

      {t.recentRows.some(row => row.partialWindow) && (
        <p className="m3s-muted">
          * Biên 52 tuần tạm tính trên ít hơn 252 phiên.
        </p>
      )}

      <p className="m3s-muted">
        Ngưỡng #6 và #7 được tính lại theo đáy, đỉnh 52 tuần
        của phiên cuối và giới hạn trong miền trục X.
        Điều kiện giá tương ứng là ≥ 1,30 lần đáy và ≥ 0,75 lần đỉnh.
      </p>
    </>
  );
}

function Legend({
  view,
  options,
}: {
  view: View;
  options: Options;
}) {
  const items: [string, string][] = [];

  if (view.mode === "tunnel") {
    if (!view.meta.degraded) {
      for (const f of FRAMES) {
        if (options.frames[f]) {
          items.push([`Giá ${f}`, FRAME_COLORS[f]]);
        }
      }
    }

    if (options.layers.ribbon) {
      for (const [label, color] of MA_COLORS) {
        items.push([label, color]);
      }
    }

    if (options.layers.base) {
      items.push(["Pivot", "#fbbf24"]);
    }

    if (options.layers.levels) {
      items.push(["Hỗ trợ", "#34d399"]);
      items.push(["Kháng cự", "#fb7185"]);
    }
  }

  if (
    view.mode === "trajectory" ||
    (view.mode === "tunnel" && options.layers.stage)
  ) {
    for (const stage of STAGES) {
      items.push([stage, STAGE[stage]]);
    }
  }

  if (view.mode === "vcp") {
    items.push(
      ["Giá", "#e2e8f0"],
      ["Pivot · rũ bỏ", "#fbbf24"],
      ["Nhịp co ≤ 0,75×", "#57d8c3"],
      ["Nhịp còn lại", "#94a3b8"],
      ["Nhịp co ≤ 0,55×", "#f8fafc"],
    );

    if (options.showClimax && !view.meta.degraded) {
      items.push(
        ["Giảm mạnh", "#fb7185"],
        ["Cầu lớn", "#38bdf8"],
      );
    }
  }

  if (!items.length) return null;

  return (
    <ul className="m3s-legend" aria-label="Chú giải màu">
      {items.map(([label, color]) => (
        <li key={label}>
          <i
            aria-hidden="true"
            style={{ backgroundColor: color }}
          />
          {label}
        </li>
      ))}
    </ul>
  );
}

const SpaceData = memo(function SpaceData({
  view,
  options,
  tableId,
  replaying,
}: {
  view: View;
  options: Options;
  tableId: string;
  replaying: boolean;
}) {
  const t = view.table;

  return (
    <aside
      className="m3s-data"
      aria-label="Số liệu tương đương"
      data-testid="m3s-data"
    >
      <div className="m3s-data-heading">
        <h4>Số liệu</h4>
        <span>
          {replaying ? "Phát lại" : "Ngày dữ liệu"}
          {" · "}
          {view.meta.asOfUsed ?? "—"}
        </span>
      </div>

      {t.kind === "tunnel" && (
        <TunnelData table={t} tableId={tableId} />
      )}

      {t.kind === "vcp" && (
        <VcpData table={t} tableId={tableId} />
      )}

      {t.kind === "trajectory" && (
        <TrajectoryData table={t} tableId={tableId} />
      )}

      <Legend view={view} options={options} />

      <p className="m3s-muted">
        {view.meta.validationNote}
      </p>
    </aside>
  );
});

interface Drag {
  pointerId: number;
  x: number;
  y: number;
  rotation: Rot;
  maxDistance: number;
}

interface Tooltip {
  target: SpaceHitTarget;
  x: number;
  y: number;
}

interface CanvasProps {
  view: View;
  rotation: Rot;
  setRotation: React.Dispatch<React.SetStateAction<Rot>>;
  selected: SpaceHitTarget | null;
  select: (target: SpaceHitTarget | null) => void;
  zoom: (factor: number) => void;
  reset: () => void;
  tableId: string;
  symbol: string;
}

function SpaceCanvas({
  view,
  rotation,
  setRotation,
  selected,
  select,
  zoom,
  reset,
  tableId,
  symbol,
}: CanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const hits = useRef<Hit[]>([]);
  const drag = useRef<Drag | null>(null);

  const [tip, setTip] = useState<Tooltip | null>(null);
  const [available, setAvailable] = useState(true);
  const [size, setSize] = useState({
    width: 640,
    height: 360,
  });

  const helpId = useId();
  const tipId = useId();
  const reduced = useReducedMotion();

  const hoverId = tip?.target.id ?? null;
  const selectedId = selected?.id ?? null;

  const cancelDrag = useCallback(() => {
    const current = drag.current;
    const node = canvas.current;

    drag.current = null;

    if (
      current &&
      node?.hasPointerCapture?.(current.pointerId)
    ) {
      node.releasePointerCapture(current.pointerId);
    }
  }, []);

  useLayoutEffect(() => {
    const node = canvas.current;
    if (!node) return;

    const measure = () => {
      const rect = node.getBoundingClientRect();

      if (!(rect.width > 0 && rect.height > 0)) return;

      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));

      setSize(previous =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height },
      );
    };

    measure();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(node);

      return () => observer.disconnect();
    }

    window.addEventListener("resize", measure);

    return () => window.removeEventListener("resize", measure);
  }, []);

  useLayoutEffect(() => {
    cancelDrag();
    setTip(null);
  }, [view, size, cancelDrag]);

  useLayoutEffect(() => {
    setTip(null);
  }, [rotation]);

  useLayoutEffect(() => {
    const node = canvas.current;
    if (!node) return;

    const { width, height } = size;
    const ratio = clamp(window.devicePixelRatio || 1, 1, 2);

    hits.current = [];

    try {
      const ctx = node.getContext("2d");

      if (!ctx) {
        setAvailable(false);
        return;
      }

      const pixelWidth = Math.max(1, Math.round(width * ratio));
      const pixelHeight = Math.max(1, Math.round(height * ratio));

      if (node.width !== pixelWidth) node.width = pixelWidth;
      if (node.height !== pixelHeight) node.height = pixelHeight;

      ctx.setTransform(
        pixelWidth / width,
        0,
        0,
        pixelHeight / height,
        0,
        0,
      );

      const style = getComputedStyle(node);
      const token = (name: string) =>
        style.getPropertyValue(name).trim() || undefined;

      const font =
        token("--q-font-sans") ||
        "Inter, system-ui, sans-serif";

      const nextHits = renderScene(
        ctx,
        view.scene,
        rotation,
        width,
        height,
        {
          muted: token("--q-text-3"),
          grid: token("--q-line-3"),
          text: token("--q-text"),
          font,
        },
      );

      drawSpaceOverlay(
        ctx,
        view.overlay,
        rotation,
        width,
        height,
        {
          hoverId,
          selectedId,
          font,
        },
      );

      hits.current = nextHits;
      setAvailable(true);
    } catch {
      hits.current = [];
      setAvailable(false);
    }
  }, [view, rotation, size, hoverId, selectedId]);

  useEffect(() => {
    const node = canvas.current;
    if (!node || !available) return;

    const wheel = (event: WheelEvent) => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        (document.activeElement !== node && !event.shiftKey)
      ) {
        return;
      }

      const delta = event.deltaY || (
        event.shiftKey ? event.deltaX : 0
      );

      if (!delta) return;

      event.preventDefault();
      event.stopPropagation();

      cancelDrag();
      setTip(null);
      zoom(delta > 0 ? 1 / ZOOM_STEP : ZOOM_STEP);
    };

    node.addEventListener("wheel", wheel, { passive: false });

    return () => node.removeEventListener("wheel", wheel);
  }, [available, zoom, cancelDrag]);

  useEffect(() => () => {
    drag.current = null;
    hits.current = [];
  }, []);

  function locate(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();

    if (!(rect.width > 0 && rect.height > 0)) return null;

    const x = (event.clientX - rect.left) * size.width / rect.width;
    const y = (event.clientY - rect.top) * size.height / rect.height;

    if (x < 0 || x > size.width || y < 0 || y > size.height) {
      return null;
    }

    const target = hitTestSpace(
      hits.current,
      view.hitTargets,
      x,
      y,
      event.pointerType === "touch",
    );

    return target ? { target, x, y } : null;
  }

  function pointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (
      !available ||
      !event.isPrimary ||
      event.button !== 0 ||
      drag.current
    ) {
      return;
    }

    event.currentTarget.focus({ preventScroll: true });

    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Một số môi trường DOM không hỗ trợ pointer capture.
    }

    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      rotation,
      maxDistance: 0,
    };

    setTip(null);
  }

  function pointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!available || !event.isPrimary) return;

    const start = drag.current;

    if (start) {
      if (start.pointerId !== event.pointerId) return;

      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;

      start.maxDistance = Math.max(
        start.maxDistance,
        Math.hypot(dx, dy),
      );

      if (start.maxDistance < 5) return;

      const sensitivity = reduced ? 0.7 : 1;

      setRotation({
        ...start.rotation,
        yaw: start.rotation.yaw + dx * 0.008 * sensitivity,
        pitch: clamp(
          start.rotation.pitch + dy * 0.006 * sensitivity,
          -1.35,
          0.35,
        ),
      });

      return;
    }

    if (event.pointerType === "touch") return;

    const next = locate(event);

    setTip(previous =>
      previous?.target === next?.target
        ? previous
        : next,
    );
  }

  function pointerUp(event: PointerEvent<HTMLCanvasElement>) {
    const start = drag.current;

    if (!start || start.pointerId !== event.pointerId) return;

    const distance = Math.max(
      start.maxDistance,
      Math.hypot(
        event.clientX - start.x,
        event.clientY - start.y,
      ),
    );

    cancelDrag();

    if (distance >= 5) return;

    const result = locate(event);

    if (!result) {
      select(null);
      setTip(null);
      return;
    }

    const date = jumpDateForHit(result.target, distance);

    if (date != null) {
      select(result.target);
      setTip(event.pointerType === "touch" ? null : result);
    }
  }

  function cancelPointer(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;

    cancelDrag();
    setTip(null);
  }

  function keyboard(event: KeyboardEvent<HTMLCanvasElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    const step = event.shiftKey ? 0.25 : 0.1;

    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight": {
        const delta = event.key === "ArrowLeft" ? -step : step;

        setRotation(previous => ({
          ...previous,
          yaw: previous.yaw + delta,
        }));

        break;
      }

      case "ArrowUp":
      case "ArrowDown": {
        const delta = event.key === "ArrowUp" ? -step : step;

        setRotation(previous => ({
          ...previous,
          pitch: clamp(previous.pitch + delta, -1.35, 0.35),
        }));

        break;
      }

      case "+":
      case "=":
        zoom(ZOOM_STEP);
        break;

      case "-":
      case "_":
      case "−":
        zoom(1 / ZOOM_STEP);
        break;

      case "Home":
      case "0":
        reset();
        break;

      case "Escape":
        select(null);
        event.currentTarget.blur();
        break;

      default:
        return;
    }

    cancelDrag();
    setTip(null);

    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <figure className="m3s-figure">
      <div className="m3s-canvas-wrap">
        <canvas
          ref={canvas}
          role="img"
          tabIndex={available ? 0 : -1}
          aria-label={`Mô phỏng 3D ${symbol} · ${MODE_NAMES[view.mode]}`}
          aria-describedby={
            `${helpId} ${tableId}${tip ? ` ${tipId}` : ""}`
          }
          data-testid="m3s-canvas"
          data-yaw={rotation.yaw}
          data-pitch={rotation.pitch}
          data-zoom={rotation.zoom}
          data-reduced-motion={String(reduced)}
          data-available={String(available)}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={cancelPointer}
          onLostPointerCapture={cancelPointer}
          onPointerLeave={() => {
            if (!drag.current) setTip(null);
          }}
          onDoubleClick={() => {
            cancelDrag();
            setTip(null);
            reset();
          }}
          onKeyDown={keyboard}
          onBlur={() => {
            cancelDrag();
            setTip(null);
          }}
        >
          Xem bảng số liệu tương đương bên cạnh.
        </canvas>

        {!available && (
          <div className="m3s-fallback" role="status">
            Trình duyệt chưa hỗ trợ Canvas 2D hoặc không thể vẽ cảnh.
            Bảng số liệu tương đương vẫn khả dụng.
          </div>
        )}

        {available && tip && (
          <div
            className="m3s-tooltip"
            id={tipId}
            role="tooltip"
            style={{
              left: tip.x <= size.width / 2
                ? Math.max(4, tip.x + 12)
                : undefined,
              right: tip.x > size.width / 2
                ? Math.max(4, size.width - tip.x + 12)
                : undefined,
              top: clamp(
                tip.y + 12,
                4,
                Math.max(4, size.height - 175),
              ),
              maxWidth: Math.max(
                80,
                Math.min(245, size.width / 2 - 16),
              ),
            }}
          >
            <strong>{tip.target.title}</strong>

            {tip.target.lines.map((line, index) => (
              <span key={index}>{line}</span>
            ))}
          </div>
        )}
      </div>

      <figcaption id={helpId}>
        {available && (
          <p>
            Kéo để xoay. Chọn điểm để xem ngày tương ứng.
            Cuộn khi khung đang được chọn hoặc giữ Shift.
            Phím mũi tên xoay, +/− thu phóng, Home/0 đặt lại,
            Escape trả cuộn cho trang.
          </p>
        )}

        {view.mode === "tunnel" && (
          <p>
            X là ngày, Y là giá chuẩn hóa hoặc độ lệch,
            Z là khung D/W/M. Gốc 100 dùng giá đóng cửa ngày đầu.
            Các kỳ tuần và tháng chưa hoàn tất được loại khỏi phép tính.
          </p>
        )}

        {view.mode === "vcp" && (
          <p>
            X là thứ tự kỳ, Y là phần trăm so với đỉnh trái,
            Z là khối lượng so với trung bình các kỳ trước.
            Vùng 10–35% là vùng tham khảo từ sách.
          </p>
        )}

        {view.mode === "trajectory" && (
          <p>
            X là vị trí trong biên 52 tuần. Y và Z theo lựa chọn phía trên.
            Đường đậm dần về phiên gần nhất.
            Dốc 1 tháng dùng 20 phiên, dốc 5 tháng dùng 100 phiên.
          </p>
        )}

        {view.meta.notices.map((message, index) => (
          <p key={index}>{message}</p>
        ))}
      </figcaption>
    </figure>
  );
}

function PointAccess({
  view,
  selected,
  select,
}: {
  view: View;
  selected: SpaceHitTarget | null;
  select: (target: SpaceHitTarget | null) => void;
}) {
  const [open, setOpen] = useState(false);

  const points = useMemo(
    () => Object.values(view.hitTargets).filter(hit => hit.jumpable),
    [view],
  );

  if (!points.length) return null;

  return (
    <details
      className="m3s-points"
      onToggle={event => setOpen(event.currentTarget.open)}
    >
      <summary>Chọn điểm bằng bàn phím ({points.length})</summary>

      {open && (
        <label>
          <span>Điểm dữ liệu</span>
          <select
            aria-label="Điểm dữ liệu"
            value={selected?.id ?? ""}
            onChange={event => {
              const hit = view.hitTargets[event.currentTarget.value];
              select(hit ?? null);
            }}
          >
            <option value="">Chọn một điểm</option>

            {points.map(point => (
              <option key={point.id} value={point.id}>
                {point.title} · {point.lines.join(" · ")}
              </option>
            ))}
          </select>
        </label>
      )}
    </details>
  );
}

export default function StructureSpace3D({
  doc,
  dailyBars,
  dailyPriceBasis,
  replayDate,
  dailyLastPartial = false,
  onJumpDate,
}: StructureSpace3DProps) {
  const [mode, setMode] = useState<Mode>("tunnel");
  const [settings, setSettings] = useState(initialOptions);

  const [rotation, setRotation] = useState<Rot>(
    () => ({ ...DEFAULT_ROT }),
  );

  const [selected, setSelected] = useState<SpaceHitTarget | null>(null);

  const tableId = useId();
  const headingId = useId();
  const validationId = useId();

  const options = settings[mode];
  const replaying = replayDate != null;

  const sourceBars = useMemo(() => {
    if (!dailyLastPartial || !dailyBars?.length) return dailyBars;

    const last = dailyBars[dailyBars.length - 1];

    if (last.partial) return dailyBars;

    return [
      ...dailyBars.slice(0, -1),
      { ...last, partial: true },
    ];
  }, [dailyBars, dailyLastPartial]);

  const result = useMemo(() => {
    if (replayDate === "") {
      return {
        view: null,
        error: "Chưa xác định được ngày phát lại.",
      };
    }

    try {
      const view = buildMtf3SpaceScene(
        {
          doc,
          dailyBars: sourceBars,
          dailyPriceBasis,
          replayDate,
          mode,
        },
        options,
      );

      return { view, error: null };
    } catch (error) {
      return {
        view: null,
        error: error instanceof RangeError
          ? error.message
          : "Không thể dựng cảnh từ dữ liệu cấu trúc hiện tại.",
      };
    }
  }, [
    doc,
    sourceBars,
    dailyPriceBasis,
    replayDate,
    mode,
    options,
  ]);

  const view = result.view;

  // Không giữ điểm đã chọn của tài liệu, chế độ hoặc ngày khác.
  const activePoint =
    selected && view?.hitTargets[selected.id] === selected
      ? selected
      : null;

  const zoom = useCallback((factor: number) => {
    setRotation(previous => ({
      ...previous,
      zoom: clamp(previous.zoom * factor, MIN_ZOOM, MAX_ZOOM),
    }));
  }, []);

  const reset = useCallback(() => {
    setRotation({ ...DEFAULT_ROT });
    setSelected(null);
  }, []);

  const pickMode = (next: Mode) => {
    if (next === mode) return;

    setMode(next);
    reset();
  };

  const change = (patch: Partial<Options>) => {
    setSettings(previous => ({
      ...previous,
      [mode]: {
        ...previous[mode],
        ...patch,
      },
    }));

    setSelected(null);
  };

  const select = useCallback((target: SpaceHitTarget | null) => {
    if (target && view?.hitTargets[target.id] !== target) return;

    setSelected(target);

    const date = jumpDateForHit(target, 0);

    if (
      date != null &&
      (!replayDate || date <= replayDate) &&
      (!view?.meta.asOfUsed || date <= view.meta.asOfUsed)
    ) {
      onJumpDate?.(date);
    }
  }, [view, replayDate, onJumpDate]);

  const validationNote = view?.meta.validationNote ??
    "Kiểm định H1–H6 trên 3.0.0-s6. Engine đang chạy 3.1.0-s6 chưa được kiểm định lại.";

  const empty = view?.meta.emptyReason;
  const drawable = !!view && !empty;

  return (
    <section
      className="q-ui m3s"
      aria-labelledby={headingId}
      data-testid="mtf3-space"
      data-mode={mode}
    >
      <header className="m3s-toolbar">
        <h3 id={headingId}>Mô phỏng 3D cấu trúc</h3>

        <span
          className="m3s-validation m3s-badge"
          title={validationNote}
          aria-describedby={validationId}
          tabIndex={0}
          data-testid="m3s-validation"
        >
          {VALIDATION}

          <span
            className="m3s-version-tip"
            role="tooltip"
            id={validationId}
          >
            {validationNote}
          </span>
        </span>

        <div
          className="m3s-group m3s-modes"
          role="group"
          aria-label="Chế độ mô phỏng 3D"
        >
          {MODES.map(([key, label]) => (
            <Chip
              key={key}
              active={mode === key}
              onClick={() => pickMode(key)}
            >
              {label}
            </Chip>
          ))}
        </div>

        <div
          className="m3s-group m3s-camera"
          role="group"
          aria-label="Điều khiển góc nhìn"
        >
          <button
            type="button"
            aria-label="Thu nhỏ"
            onClick={() => zoom(1 / ZOOM_STEP)}
            disabled={!drawable || rotation.zoom <= MIN_ZOOM}
          >
            −
          </button>

          <output
            aria-label="Mức thu phóng"
            data-testid="m3s-zoom"
          >
            {Math.round(rotation.zoom * 100)}%
          </output>

          <button
            type="button"
            aria-label="Phóng to"
            onClick={() => zoom(ZOOM_STEP)}
            disabled={!drawable || rotation.zoom >= MAX_ZOOM}
          >
            +
          </button>

          <button type="button" onClick={reset}>
            Đặt lại
          </button>
        </div>
      </header>

      <Controls
        mode={mode}
        options={options}
        degraded={view?.meta.degraded ?? false}
        replaying={replaying}
        change={change}
      />

      {result.error && (
        <p className="m3s-status" role="alert">
          {result.error}
        </p>
      )}

      {view && (
        <>
          {view.meta.degraded && (
            <div
              className="m3s-status"
              data-testid="m3s-degraded"
              role="status"
            >
              <strong>Chế độ suy giảm.</strong>
              {" "}
              {view.meta.degradedReason}.

              {mode === "tunnel" && (
                <> Dùng tài liệu cấu trúc, ẩn đường giá liên tục và độ lệch ATR.</>
              )}

              {mode === "vcp" && (
                <> Chỉ phác khung nền, thiếu khối lượng và biến động từng kỳ.</>
              )}

              {mode === "trajectory" && (
                <> Quỹ đạo cần dailyBars cùng cơ sở giá, tối thiểu 200 phiên để tính MA200.</>
              )}
            </div>
          )}

          {replaying && mode === "tunnel" && (
            <p className="m3s-muted">
              Phát lại tới {replayDate}. Elliott được ẩn.
            </p>
          )}

          <div className="m3s-layout">
            <div className="m3s-visual">
              {empty ? (
                <div
                  className="m3s-empty"
                  data-testid="m3s-empty"
                >
                  <p role="status">{empty}</p>

                  {view.meta.notices.map((message, index) => (
                    <p key={index} className="m3s-muted">
                      {message}
                    </p>
                  ))}

                  {mode !== "tunnel" && (
                    <button
                      type="button"
                      onClick={() => pickMode("tunnel")}
                    >
                      Xem Đường hầm D/W/M
                    </button>
                  )}

                  {mode === "vcp" && !view.meta.degraded && (
                    <button
                      type="button"
                      onClick={() => pickMode("trajectory")}
                    >
                      Xem Quỹ đạo chu kỳ
                    </button>
                  )}
                </div>
              ) : (
                <SpaceCanvas
                  view={view}
                  rotation={rotation}
                  setRotation={setRotation}
                  selected={activePoint}
                  select={select}
                  zoom={zoom}
                  reset={reset}
                  symbol={doc.symbol}
                  tableId={tableId}
                />
              )}

              <PointAccess
                view={view}
                selected={activePoint}
                select={select}
              />

              <div
                aria-live="polite"
                aria-atomic="true"
                className="m3s-selection"
              >
                {activePoint && (
                  <>
                    <strong>{activePoint.title}</strong>

                    {activePoint.lines.map((line, index) => (
                      <span key={index}>{line}</span>
                    ))}

                    <button
                      type="button"
                      onClick={() => select(null)}
                    >
                      Bỏ chọn
                    </button>
                  </>
                )}
              </div>
            </div>

            <SpaceData
              view={view}
              options={options}
              tableId={tableId}
              replaying={replaying}
            />
          </div>
        </>
      )}
    </section>
  );
}
