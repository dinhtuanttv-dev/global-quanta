<!-- T-092 · GPT (Codex CLI) · 2026-12-20 11:11 UTC -->

| Tệp | Mới/sửa | Mục đích |
|---|---|---|
| `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/StructureSpace3D.tsx` | Mới | Một bảng Canvas 2D, ba chế độ, điều khiển, tương tác, bảng số liệu và trạng thái suy giảm |
| `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/structureSpace3D.css` | Mới | Bố cục hai cột, responsive theo container, QUANTA UI và truy cập bàn phím |
| `global-quanta/backend/src/market/featureFlags.js` | Sửa | Cờ `FEATURE_MTF3_SPACE_3D`, mặc định tắt |
| `global-quanta/backend/test/featureFlags.test.js` | Sửa | Cập nhật bốn assertion và kiểm thử cờ độc lập |
| `global-quanta/src/hooks/useMarketFeatures.ts` | Sửa | Kiểu, giá trị mặc định và phân tích phản hồi Gateway |
| `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/Mtf3Panel.tsx` | Sửa | Tab thứ sáu, tải lười, truyền dữ liệu và giới hạn ngày phát lại |
| `global-quanta/src/components/MainTabs/TaVnIndex/TVChartPanel.tsx` | Sửa | Truyền nến ngày, cơ sở giá, trạng thái nến chưa đóng và chuyển ngày D/W/M |
| `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/Mtf3Panel.test.tsx` | Sửa | Kiểm thử tab, tải lười, cờ tắt và ngày phát lại |
| `global-quanta/tests/mtf3-space/rtlShim.ts` | Mới | Dùng lại lớp tương thích DOM của Trung tâm Thời gian |
| `global-quanta/tests/mtf3-space/marketFeatures.test.tsx` | Mới | Kiểm thử parser và tính độc lập của cờ |
| `global-quanta/tests/mtf3-space/StructureSpace3D.test.tsx` | Mới | Kiểm thử ba chế độ, tương tác thật với phép chiếu, suy giảm và a11y |

## 1. Giao diện

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/mtf3/StructureSpace3D.tsx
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
```

```css
/* FILE: global-quanta/src/components/MainTabs/TaVnIndex/mtf3/structureSpace3D.css */

.m3s {
  container-name: mtf3-space;
  container-type: inline-size;
  min-width: 0;
  width: 100%;
  display: grid;
  gap: 10px;
  color: var(--q-text);
  font-family: var(--q-font-sans);
  font-size: 12px;
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
}

.m3s *,
.m3s *::before,
.m3s *::after {
  box-sizing: border-box;
}

.m3s h3,
.m3s h4,
.m3s h5,
.m3s p,
.m3s ul,
.m3s dl,
.m3s dd,
.m3s figure {
  margin: 0;
}

.m3s h3 {
  font-size: 14px;
  font-weight: 650;
}

.m3s h4,
.m3s h5 {
  font-size: 12px;
  font-weight: 650;
}

.m3s button,
.m3s select,
.m3s summary,
.m3s output {
  font: inherit;
  font-size: 12px;
}

.m3s button,
.m3s select {
  min-height: 30px;
  border: 1px solid var(--q-line-2);
  border-radius: 6px;
  background: var(--q-surface-2);
  color: var(--q-text-2);
  padding: 5px 9px;
}

.m3s button,
.m3s summary {
  cursor: pointer;
}

.m3s button:hover:not(:disabled),
.m3s select:hover {
  background: var(--q-surface-3);
  border-color: var(--q-line-3);
  color: var(--q-text);
}

.m3s button[aria-pressed="true"] {
  color: var(--q-text);
  background: var(--q-surface-3);
  border-color: var(--q-line-3);
  box-shadow: inset 0 -2px 0 var(--q-accent);
  font-weight: 600;
}

.m3s button:disabled {
  cursor: default;
  color: var(--q-text-3);
}

.m3s button:disabled:not([aria-pressed="true"]) {
  opacity: 0.65;
}

.m3s button:focus-visible,
.m3s select:focus-visible,
.m3s summary:focus-visible,
.m3s [tabindex]:focus-visible {
  outline: 2px solid var(--q-text);
  outline-offset: 2px;
}

.m3s-toolbar,
.m3s-controls,
.m3s-group,
.m3s-data-heading,
.m3s-selection {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  min-width: 0;
}

.m3s-toolbar {
  gap: 8px 12px;
}

.m3s-controls {
  gap: 8px 14px;
}

.m3s-group {
  gap: 4px;
}

.m3s-group-label {
  padding-right: 3px;
  color: var(--q-text-3);
  font-size: 11px;
}

.m3s-camera {
  margin-left: auto;
}

.m3s-camera output {
  min-width: 46px;
  text-align: center;
  font-family: var(--q-font-mono);
  font-variant-numeric: tabular-nums;
  color: var(--q-text);
}

.m3s-camera button {
  min-width: 32px;
}

.m3s-validation {
  display: inline-block;
  border: 1px solid var(--q-line-3);
  border-radius: 6px;
  color: var(--q-text-2);
  background: var(--q-surface-2);
  padding: 5px 8px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.m3s-badge {
  position: relative;
  cursor: help;
}

.m3s-version-tip {
  display: none;
  position: absolute;
  z-index: 5;
  inset-inline-start: 0;
  top: calc(100% + 6px);
  width: min(300px, 78cqi);
  padding: 9px;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.5;
  color: var(--q-text);
  background: var(--q-bg);
  border: 1px solid var(--q-line-3);
  border-radius: 7px;
  pointer-events: none;
}

.m3s-badge:hover .m3s-version-tip,
.m3s-badge:focus .m3s-version-tip {
  display: block;
}

.m3s-filters {
  min-width: 0;
}

.m3s summary {
  color: var(--q-text-2);
  padding: 5px 0;
  font-weight: 600;
}

.m3s details[open] > summary {
  margin-bottom: 5px;
}

.m3s-status {
  padding: 9px 11px;
  background: var(--q-surface-2);
  border: 1px solid var(--q-line-2);
  border-inline-start: 3px solid var(--q-text-3);
  border-radius: 7px;
  font-size: 12px;
  color: var(--q-text-2);
  overflow-wrap: anywhere;
}

.m3s-muted,
.m3s figcaption {
  font-size: 11px;
  color: var(--q-text-3);
  line-height: 1.55;
}

.m3s-layout {
  display: grid;
  grid-template-columns: minmax(0, 64fr) minmax(0, 36fr);
  align-items: start;
  gap: 12px;
  min-width: 0;
}

.m3s-visual,
.m3s-figure,
.m3s-data {
  display: grid;
  gap: 8px;
  min-width: 0;
  align-content: start;
}

.m3s-canvas-wrap,
.m3s-empty {
  position: relative;
  min-width: 0;
  border: 1px solid var(--q-line-2);
  border-radius: 9px;
  background: var(--q-bg);
}

.m3s-canvas-wrap {
  overflow: hidden;
  isolation: isolate;
}

.m3s canvas {
  display: block;
  width: 100%;
  height: clamp(350px, 40cqi, 520px);
  background: var(--q-bg);
  touch-action: none;
  cursor: grab;
  user-select: none;
}

.m3s canvas:active {
  cursor: grabbing;
}

.m3s canvas[data-available="false"] {
  cursor: default;
  touch-action: auto;
}

.m3s canvas:focus-visible {
  outline-offset: -3px;
}

.m3s-tooltip {
  display: grid;
  gap: 2px;
  position: absolute;
  z-index: 2;
  max-height: calc(100% - 8px);
  padding: 8px 10px;
  background: var(--q-bg);
  color: var(--q-text-2);
  border: 1px solid var(--q-line-3);
  border-radius: 7px;
  font-size: 11px;
  line-height: 1.4;
  pointer-events: none;
  overflow-wrap: anywhere;
}

.m3s-tooltip strong {
  color: var(--q-text);
  font-weight: 600;
}

.m3s-fallback,
.m3s-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 10px;
  padding: 20px;
  color: var(--q-text-2);
  font-size: 12px;
  text-align: center;
}

.m3s-fallback {
  position: absolute;
  inset: 0;
  background: var(--q-bg);
}

.m3s-empty {
  min-height: 350px;
}

.m3s figcaption {
  display: grid;
  gap: 4px;
  padding: 0 2px;
}

.m3s-data {
  padding: 10px;
  background: var(--q-surface-1, var(--q-surface));
  border: 1px solid var(--q-line-2);
  border-radius: 9px;
  gap: 12px;
}

.m3s-data-heading {
  justify-content: space-between;
  gap: 5px;
}

.m3s-data-heading > span {
  color: var(--q-text-3);
  font-size: 11px;
}

.m3s-table-wrap {
  min-width: 0;
  width: 100%;
  max-height: 340px;
  overflow: auto;
  border: 1px solid var(--q-line-2);
  border-radius: 7px;
  overscroll-behavior-inline: contain;
}

.m3s table {
  width: 100%;
  border-collapse: collapse;
  color: var(--q-text-2);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.m3s caption {
  text-align: left;
  caption-side: top;
  padding: 8px;
  color: var(--q-text);
  font-size: 12px;
  font-weight: 600;
}

.m3s th,
.m3s td {
  border-top: 1px solid var(--q-line-2);
  padding: 6px 8px;
  white-space: nowrap;
  text-align: right;
  font-size: 11px;
  font-weight: 400;
}

.m3s th:first-child,
.m3s td:first-child {
  text-align: left;
}

.m3s thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  color: var(--q-text-2);
  background: var(--q-surface-3);
  font-weight: 600;
}

.m3s tbody th {
  color: var(--q-text);
  font-weight: 600;
}

.m3s tbody tr:hover {
  background: var(--q-surface-2);
}

.m3s .m3s-empty-cell {
  text-align: left;
  white-space: normal;
  color: var(--q-text-3);
}

.m3s-metrics {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 5px 10px;
  font-size: 11px;
  align-items: baseline;
}

.m3s-metrics dt {
  color: var(--q-text-3);
}

.m3s-metrics dd {
  text-align: right;
  font-weight: 500;
  color: var(--q-text);
}

.m3s-metrics dt,
.m3s-metrics dd {
  min-width: 0;
  overflow-wrap: anywhere;
}

.m3s-notices,
.m3s-checks ul {
  display: grid;
  gap: 5px;
  color: var(--q-text-2);
  font-size: 11px;
}

.m3s-notices {
  padding-left: 17px;
}

.m3s-checks {
  display: grid;
  gap: 6px;
}

.m3s-checks ul {
  padding: 0;
  list-style: none;
}

.m3s-checks li {
  display: grid;
  grid-template-columns: 16px minmax(0, 1fr);
  gap: 4px;
}

.m3s-check-result {
  color: var(--q-text);
  font-weight: 600;
}

.m3s-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 12px;
  padding: 0;
  list-style: none;
  color: var(--q-text-2);
  font-size: 11px;
}

.m3s-legend li {
  display: inline-flex;
  gap: 5px;
  align-items: center;
}

.m3s-legend i {
  display: inline-block;
  width: 7px;
  height: 7px;
  flex: 0 0 7px;
  border-radius: 2px;
}

.m3s-points label {
  display: grid;
  gap: 4px;
  min-width: 0;
  color: var(--q-text-2);
}

.m3s-points select {
  width: 100%;
  min-width: 0;
}

.m3s-selection {
  gap: 5px 12px;
  color: var(--q-text-2);
  font-size: 11px;
  overflow-wrap: anywhere;
}

.m3s-selection:not(:empty) {
  background: var(--q-surface-2);
  border: 1px solid var(--q-line-2);
  border-radius: 7px;
  padding: 8px;
}

.m3s-selection strong {
  color: var(--q-text);
}

@container mtf3-space (width < 900px) {
  .m3s-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .m3s canvas {
    height: 300px;
  }

  .m3s-empty {
    min-height: 300px;
  }

  .m3s-modes {
    flex-basis: 100%;
  }

  .m3s-camera {
    margin-left: 0;
  }

  .m3s-toolbar,
  .m3s-controls {
    gap: 8px;
  }

  .m3s-data {
    padding: 9px;
  }

  .m3s-table-wrap {
    max-height: 300px;
  }
}

@container mtf3-space (max-width: 480px) {
  .m3s-toolbar {
    align-items: flex-start;
  }

  .m3s button {
    min-height: 34px;
  }

  .m3s-modes button {
    flex: 1 1 120px;
  }

  .m3s-group-label {
    flex-basis: 100%;
  }

  .m3s-camera button {
    min-width: 36px;
  }

  .m3s-data {
    padding: 8px;
  }

  .m3s-version-tip {
    width: min(260px, 80cqi);
  }
}

@media (prefers-reduced-motion: reduce) {
  .m3s *,
  .m3s *::before,
  .m3s *::after {
    animation: none;
    transition: none;
    scroll-behavior: auto;
  }
}
```

## 2. Cờ tính năng

Các đoạn thay thế dưới đây áp dụng theo số dòng của checkout hiện tại. Với những khai báo đối tượng viết trên một dòng, chỉ thay chuỗi con được chỉ rõ.

| Tệp | Đoạn cũ NGUYÊN VĂN | Đoạn mới |
|---|---|---|
| `backend/src/market/featureFlags.js:70` | `// Đổi giá trị rồi khởi động lại. Dữ liệu cũ trên đĩa / KV không bị xoá.` | `//   FEATURE_MTF3_SPACE_3D=1 Bảng mô phỏng cấu trúc MTF ba chế độ (T-092). Chỉ giao diện, mặc định tắt.`<br>`// Đổi giá trị rồi khởi động lại. Dữ liệu cũ trên đĩa / KV không bị xoá.` |
| `backend/src/market/featureFlags.js:71` | `timeCenterV2: "FEATURE_TIME_CENTER_V2", brainStateV2: "FEATURE_BRAIN_STATE_V2"` | `timeCenterV2: "FEATURE_TIME_CENTER_V2", mtf3Space3d: "FEATURE_MTF3_SPACE_3D", brainStateV2: "FEATURE_BRAIN_STATE_V2"` |
| `backend/src/market/featureFlags.js:73` | `timeCenterV2: false, brainStateV2: false` | `timeCenterV2: false, mtf3Space3d: false, brainStateV2: false` |
| `backend/src/market/featureFlags.js:79` | `timeCenterV2: boolean, brainStateV2: boolean` | `timeCenterV2: boolean, mtf3Space3d: boolean, brainStateV2: boolean` |
| `backend/test/featureFlags.test.js:8,9,18` — thay đúng ba lần | `timeCenterV2: false, brainStateV2: false` | `timeCenterV2: false, mtf3Space3d: false, brainStateV2: false` |
| `backend/test/featureFlags.test.js:25` | `timeCenterV2: "FEATURE_TIME_CENTER_V2", brainStateV2: "FEATURE_BRAIN_STATE_V2"` | `timeCenterV2: "FEATURE_TIME_CENTER_V2", mtf3Space3d: "FEATURE_MTF3_SPACE_3D", brainStateV2: "FEATURE_BRAIN_STATE_V2"` |
| `backend/test/featureFlags.test.js:24` | `test("tên biến cố định", () => {` | `test("FEATURE_MTF3_SPACE_3D: mặc định tắt, độc lập với Trung tâm Thời gian", () => {`<br>`  assert.equal(readFeatureFlags({}).mtf3Space3d, false);`<br>`  for (const v of ["1", "true", " ON ", "yes"]) {`<br>`    const flags = readFeatureFlags({ FEATURE_MTF3_SPACE_3D: v });`<br>`    assert.equal(flags.mtf3Space3d, true, v);`<br>`    assert.equal(flags.timeCenter, false);`<br>`    assert.equal(flags.timeCenterV2, false);`<br>`  }`<br>`  for (const v of ["0", "false", "off", "no", "", "2", "abc", undefined]) {`<br>`    const flags = readFeatureFlags({ FEATURE_MTF3_SPACE_3D: v, FEATURE_TIME_CENTER: "1", FEATURE_TIME_CENTER_V2: "1" });`<br>`    assert.equal(flags.mtf3Space3d, false, String(v));`<br>`  }`<br>`});`<br>`test("tên biến cố định", () => {` |
| `src/hooks/useMarketFeatures.ts:19` | `// genieChatV2 / genieVoice (A1, 16/12/2026, docs/than-den/07): AI Thần đèn hội thoại + micro — chỉ khi Gateway báo === true; micro cần cả hai.` | `// genieChatV2 / genieVoice (A1, 16/12/2026, docs/than-den/07): AI Thần đèn hội thoại + micro — chỉ khi Gateway báo === true; micro cần cả hai.`<br>`// mtf3Space3d (T-092): tab mô phỏng 3D cấu trúc, độc lập với timeCenter và timeCenterV2.` |
| `src/hooks/useMarketFeatures.ts:20` | `timeCenterV2: boolean; brainSchema: boolean }` | `timeCenterV2: boolean; brainSchema: boolean; mtf3Space3d: boolean }` |
| `src/hooks/useMarketFeatures.ts:21` | `timeCenterV2: false, brainSchema: false });` | `timeCenterV2: false, brainSchema: false, mtf3Space3d: false });` |
| `src/hooks/useMarketFeatures.ts:27` | `brainSchema: body.brainSchema === true };` | `brainSchema: body.brainSchema === true, mtf3Space3d: body.mtf3Space3d === true };` |

```tsx
// FILE: global-quanta/tests/mtf3-space/marketFeatures.test.tsx
import { describe, expect, it } from "vitest";

import {
  FEATURES_DEFAULT,
  parseMarketFeatures,
} from "../../src/hooks/useMarketFeatures";

describe("T-092 · Công tắc mô phỏng cấu trúc MTF", () => {
  it("mặc định tắt và giữ nguyên Gateway cũ", () => {
    expect(FEATURES_DEFAULT.mtf3Space3d).toBe(false);
    expect(parseMarketFeatures({})).toEqual(FEATURES_DEFAULT);

    expect(parseMarketFeatures({
      timeCenter: true,
      timeCenterV2: true,
      brainSchema: true,
    }).mtf3Space3d).toBe(false);
  });

  it.each([
    [false, false, false],
    [false, true, false],
    [true, false, false],
    [true, true, true],
  ])(
    "độc lập với timeCenter=%s, timeCenterV2=%s",
    (timeCenter, timeCenterV2, expectedV2) => {
      const flags = parseMarketFeatures({
        mtf3Space3d: true,
        timeCenter,
        timeCenterV2,
      });

      expect(flags.mtf3Space3d).toBe(true);
      expect(flags.timeCenter).toBe(timeCenter);
      expect(flags.timeCenterV2).toBe(expectedV2);
    },
  );

  it.each([
    "1",
    "true",
    "on",
    1,
    0,
    false,
    null,
    undefined,
    {},
    [],
  ])("chỉ nhận boolean true, loại %j", value => {
    expect(parseMarketFeatures({
      mtf3Space3d: value,
    }).mtf3Space3d).toBe(false);
  });

  it("phản hồi lỗi giữ mặc định", () => {
    expect(parseMarketFeatures(null)).toEqual(FEATURES_DEFAULT);
    expect(parseMarketFeatures(undefined)).toEqual(FEATURES_DEFAULT);
    expect(parseMarketFeatures("invalid")).toEqual(FEATURES_DEFAULT);
    expect(parseMarketFeatures(1)).toEqual(FEATURES_DEFAULT);
  });

  it("không thay đổi các điều kiện phụ thuộc hiện hữu", () => {
    const flags = parseMarketFeatures({
      mtf3Space3d: true,
      genieVoice: true,
      taFlowState: true,
      flowBand: true,
      flowPressure: true,
      pringInsightV2: true,
      timeCenterV2: true,
      brainSchema: true,
    });

    expect(flags).toMatchObject({
      mtf3Space3d: true,
      brainSchema: true,
      genieVoice: false,
      taFlowState: false,
      flowBand: false,
      flowPressure: false,
      pringInsightV2: false,
      timeCenterV2: false,
    });
  });
});
```

## 3. Tích hợp `Mtf3Panel.tsx`

| Tệp | Đoạn cũ NGUYÊN VĂN | Đoạn mới |
|---|---|---|
| `Mtf3Panel.tsx:8` | `import { useState } from "react";` | `import { lazy, Suspense, useState } from "react";`<br>`import { useMarketFeatures } from "../../../../hooks/useMarketFeatures";`<br>`import type { Mtf3SpaceInput } from "../../../../lib/ta-command-center/chart/mtf3Space";` |
| `Mtf3Panel.tsx:17` | `import BasePanel from "./BasePanel";` | `import BasePanel from "./BasePanel";`<br><br>`const StructureSpace3D = lazy(async () => {`<br>`  try {`<br>`    return await import("./StructureSpace3D");`<br>`  } catch {`<br>`    return { default: function SpaceLoadError() {`<br>`      return <p role="alert" style={{ fontSize: 12, color: "var(--q-text-2)" }}>Không tải được mô phỏng 3D. Hãy tải lại trang để thử lại.</p>;`<br>`    } };`<br>`  }`<br>`});` |
| `Mtf3Panel.tsx:20` | `type TabKey = "overview" \| "trend" \| "elliott" \| "bases" \| "evidence";` | `type TabKey = "overview" \| "trend" \| "elliott" \| "bases" \| "evidence" \| "space3d";` |
| `Mtf3Panel.tsx:28` | `const readTab = (): TabKey => { try { const v = localStorage.getItem(TAB_KEY); return TABS.some((t) => t.key === v) ? (v as TabKey) : "overview"; } catch { return "overview"; } };` | `const readTab = (): TabKey => {`<br>`  try {`<br>`    const v = localStorage.getItem(TAB_KEY);`<br>`    if (v === "space3d") return v;`<br>`    return TABS.some((t) => t.key === v) ? (v as TabKey) : "overview";`<br>`  } catch { return "overview"; }`<br>`};` |
| `Mtf3Panel.tsx:116–117` | `  replay?: ReplayControl; momentum?: StructureMomentumStats \| null;`<br>`}` | `  replay?: ReplayControl; momentum?: StructureMomentumStats \| null;`<br>`  dailyBars?: Mtf3SpaceInput["dailyBars"];`<br>`  dailyPriceBasis?: Mtf3SpaceInput["dailyPriceBasis"];`<br>`  replayDate?: Mtf3SpaceInput["replayDate"];`<br>`  onJumpDate?: (date: string) => void;`<br>`  dailyLastPartial?: boolean;`<br>`}` |
| `Mtf3Panel.tsx:119–120` | `export default function Mtf3Panel({ doc, isLoading, error, mode, onModeChange, replay, momentum = null }: Mtf3PanelProps) {`<br>`  const [tab, setTabState] = useState<TabKey>(readTab);` | `export default function Mtf3Panel({`<br>`  doc, isLoading, error, mode, onModeChange, replay, momentum = null,`<br>`  dailyBars, dailyPriceBasis, replayDate, onJumpDate, dailyLastPartial,`<br>`}: Mtf3PanelProps) {`<br>`  const spaceEnabled = useMarketFeatures().mtf3Space3d === true;`<br>`  const [savedTab, setTabState] = useState<TabKey>(readTab);`<br>`  const tab: TabKey = savedTab === "space3d" && !spaceEnabled ? "overview" : savedTab;` |
| `Mtf3Panel.tsx:124` | `  const replaying = replay?.index != null;` | `  const replaying = replay?.index != null;`<br>`  const sliderDate = replaying && (replay?.available !== false \|\| replayDate === undefined)`<br>`    ? replay?.date ?? ""`<br>`    : null;`<br>`  const spaceReplayDate = replayDate == null`<br>`    ? sliderDate`<br>`    : sliderDate == null \|\| replayDate <= sliderDate ? replayDate : sliderDate;` |
| `Mtf3Panel.tsx:146–149` | `        ))}`<br>`      </div>`<br>`      <div role="tabpanel">`<br>`        {tab === "overview" && <Overview doc={doc} />}` | `        ))}`<br>`        {spaceEnabled && (`<br>`          <button`<br>`            type="button"`<br>`            role="tab"`<br>`            aria-selected={tab === "space3d"}`<br>`            data-testid="mtf3-tab-space3d"`<br>`            onClick={() => setTab("space3d")}`<br>`            style={{`<br>`              padding: "5px 10px", borderRadius: 6, fontSize: 11, fontWeight: 600,`<br>`              color: tab === "space3d" ? "var(--q-text)" : "var(--q-text-2)",`<br>`              background: tab === "space3d" ? "var(--q-surface-3)" : "transparent",`<br>`              boxShadow: tab === "space3d" ? "inset 0 -2px 0 var(--q-accent)" : undefined,`<br>`            }}`<br>`          >Mô phỏng 3D</button>`<br>`        )}`<br>`      </div>`<br>`      <div role="tabpanel">`<br>`        {spaceEnabled && tab === "space3d" && (`<br>`          <Suspense fallback={`<br>`            <div role="status" aria-busy="true" data-testid="mtf3-space-loading"`<br>`              style={{ minHeight: 300, display: "grid", placeItems: "center", fontSize: 12, color: "var(--q-text-2)", background: "var(--q-surface-2)", borderRadius: 8 }}>`<br>`              Đang tải mô phỏng 3D cấu trúc…`<br>`            </div>`<br>`          }>`<br>`            <StructureSpace3D`<br>`              key={doc.symbol}`<br>`              doc={doc}`<br>`              dailyBars={dailyBars}`<br>`              dailyPriceBasis={dailyPriceBasis}`<br>`              dailyLastPartial={dailyLastPartial}`<br>`              replayDate={spaceReplayDate}`<br>`              onJumpDate={onJumpDate}`<br>`            />`<br>`          </Suspense>`<br>`        )}`<br>`        {tab === "overview" && <Overview doc={doc} />}` |

## 4. Tích hợp `TVChartPanel.tsx`

| Tệp | Đoạn cũ NGUYÊN VĂN | Đoạn mới |
|---|---|---|
| `TVChartPanel.tsx:1810–1811` | `  const timeEventBarDate = (date: string): string \| null => {`<br>`    if (timeCenterV2 !== true \|\| isIntradayTf(timeframe)) return null;` | `  const chartBarDate = (date: string): string \| null => {`<br>`    if (isIntradayTf(timeframe)) return null;` |
| `TVChartPanel.tsx:1833–1834` | `  const canJumpToTimeEvent = (date: string) =>`<br>`    timeEventBarDate(date) !== null;` | `  const timeEventBarDate = (date: string): string \| null =>`<br>`    timeCenterV2 === true ? chartBarDate(date) : null;`<br><br>`  const jumpToStructureDate = (date: string) => {`<br>`    const target = chartBarDate(date);`<br>`    if (target !== null) jumpToDate(target);`<br>`  };`<br><br>`  const canJumpToTimeEvent = (date: string) =>`<br>`    timeEventBarDate(date) !== null;` |
| `TVChartPanel.tsx:1845–1846` | `        <Mtf3Panel doc={structureDoc ?? undefined} isLoading={structure.isLoading} error={structure.error}`<br>`          mode={structureMode} onModeChange={setStructureMode}` | `        <Mtf3Panel doc={structureDoc ?? undefined} isLoading={structure.isLoading} error={structure.error}`<br>`          mode={structureMode} onModeChange={setStructureMode}`<br>`          dailyBars={bars}`<br>`          dailyPriceBasis={dataContext?.priceBasis ?? null}`<br>`          dailyLastPartial={Boolean(provenance?.partialToday) \|\| Boolean(liveBar && liveBar.date === bars[bars.length - 1]?.date)}`<br>`          replayDate={replayOn && replayIdxDeferred != null ? bars[replayIdxDeferred]?.date ?? "" : null}`<br>`          onJumpDate={isIntradayTf(timeframe) ? undefined : jumpToStructureDate}` |

`// CLAUDE-KIỂM: TaCommandCenterTab.tsx:43–54 dùng analysisLive để tạo chartBars qua mergeLiveDaily. liveBar.ts:23–30,37–42 tạo nến trực tiếp không mang partial. Prop dailyLastPartial bổ sung để đánh dấu trên bản sao riêng của bảng 3D. Kiểm chứng sau giờ đóng cửa khi analysisLive còn tồn tại nhưng liveBar đã null và provenance.partialToday đã đổi.`

`// CLAUDE-KIỂM: TVChartPanel.tsx:396–402 đang tính structureDoc bằng replayIdxDeferred trong khi ReplayControl.date ở dòng 1849 dùng replayIdx tức thời. spaceReplayDate lấy ngày sớm hơn trong thời gian chuyển phiên để tránh hiển thị dữ liệu tương lai.`

## 5. Kiểm thử `Mtf3Panel.test.tsx`

| Tệp | Đoạn cũ NGUYÊN VĂN | Đoạn mới |
|---|---|---|
| `Mtf3Panel.test.tsx:2–3` | `import { afterEach, beforeEach, describe, expect, it } from "vitest";`<br>`import { cleanup, fireEvent, render, screen } from "../../../../test/rtl-lite";` | `import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";`<br>`import { cleanup, fireEvent, render, screen, waitFor } from "../../../../../tests/mtf3-space/rtlShim";` |
| `Mtf3Panel.test.tsx:6` | `import type { Structure3Doc } from "../../../../hooks/useStructure3";` | `import type { Structure3Doc } from "../../../../hooks/useStructure3";`<br>`import type { StructureSpace3DProps } from "./StructureSpace3D";`<br><br>`const feature = vi.hoisted(() => ({ enabled: false, load: vi.fn(), props: vi.fn() }));`<br><br>`vi.mock("../../../../hooks/useMarketFeatures", () => ({`<br>`  useMarketFeatures: () => ({ mtf3Space3d: feature.enabled }),`<br>`}));`<br><br>`vi.mock("./StructureSpace3D", () => {`<br>`  feature.load();`<br>`  return {`<br>`    default: (props: StructureSpace3DProps) => {`<br>`      feature.props(props);`<br>`      return <div data-testid="mock-mtf3-space">{props.replayDate ?? "hiện tại"}</div>;`<br>`    },`<br>`  };`<br>`});` |
| `Mtf3Panel.test.tsx:24–25` | `  beforeEach(() => { try { localStorage.clear(); } catch { /* bỏ qua */ } });`<br>`  afterEach(() => cleanup());` | `  beforeEach(() => {`<br>`    feature.enabled = false;`<br>`    feature.props.mockClear();`<br>`    try { localStorage.clear(); } catch { /* bỏ qua */ }`<br>`    vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Không được gọi mạng"); }));`<br>`  });`<br>`  afterEach(() => {`<br>`    cleanup();`<br>`    expect(fetch).not.toHaveBeenCalled();`<br>`    vi.unstubAllGlobals();`<br>`  });` |
| `Mtf3Panel.test.tsx:26` | `  it("tab Tổng quan: thẻ quyết định + ma trận Ngày/Tuần/Tháng; các tab khác; không có chữ MUA / BÁN", () => {` | `  it("cờ tắt giữ đúng năm tab và bỏ qua lựa chọn 3D lưu từ phiên cũ", () => {`<br>`    localStorage.setItem("gq:mtf3Tab", "space3d");`<br>`    const before = feature.load.mock.calls.length;`<br>`    const { container } = render(<Mtf3Panel doc={doc} mode="trade" onModeChange={() => {}} />);`<br>`    const tabs = Array.from(container.querySelectorAll('[role="tab"]'));`<br>`    expect(tabs.map(tab => tab.textContent)).toEqual(["Tóm tắt", "Xu hướng · Dow", "Elliott", "Nền · mức giá", "Kiểm định"]);`<br>`    expect(tabs[0].getAttribute("aria-selected")).toBe("true");`<br>`    expect(screen.queryByTestId("mtf3-tab-space3d")).toBeNull();`<br>`    expect(container.textContent).not.toContain("Mô phỏng 3D");`<br>`    expect(feature.load).toHaveBeenCalledTimes(before);`<br>`    expect(feature.props).not.toHaveBeenCalled();`<br>`  });`<br><br>`  it("cờ bật chỉ tải chunk khi mở tab thứ sáu", async () => {`<br>`    feature.enabled = true;`<br>`    const before = feature.load.mock.calls.length;`<br>`    const bars = walk(1100);`<br>`    const jump = vi.fn();`<br>`    const ui = <Mtf3Panel doc={doc} mode="trade" onModeChange={() => {}} dailyBars={bars} dailyPriceBasis="INDEX_POINTS" onJumpDate={jump} />;`<br>`    const { container, rerender } = render(ui);`<br>`    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(6);`<br>`    expect(feature.load).toHaveBeenCalledTimes(before);`<br>`    expect(feature.props).not.toHaveBeenCalled();`<br>`    fireEvent.click(screen.getByRole("tab", { name: "Mô phỏng 3D" }));`<br>`    await screen.findByTestId("mock-mtf3-space");`<br>`    expect(feature.load.mock.calls.length).toBeGreaterThanOrEqual(1);`<br>`    expect(feature.props).toHaveBeenLastCalledWith(expect.objectContaining({ doc, dailyBars: bars, dailyPriceBasis: "INDEX_POINTS", onJumpDate: jump }));`<br>`    feature.enabled = false;`<br>`    rerender(<Mtf3Panel doc={doc} mode="trade" onModeChange={() => {}} />);`<br>`    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(5);`<br>`    expect(screen.queryByTestId("mock-mtf3-space")).toBeNull();`<br>`    expect(screen.getByTestId("decision3")).toBeTruthy();`<br>`  });`<br><br>`  it("phát lại dùng replay.date và chặn ngày của tài liệu trễ hơn thanh chọn", async () => {`<br>`    feature.enabled = true;`<br>`    const replay = { index: 500, min: 129, max: 1099, date: "2023-01-02", available: true, onChange: vi.fn() };`<br>`    const base = { doc, mode: "overview" as const, onModeChange: vi.fn(), replay };`<br>`    const { rerender } = render(<Mtf3Panel {...base} />);`<br>`    fireEvent.click(screen.getByTestId("mtf3-tab-space3d"));`<br>`    await screen.findByTestId("mock-mtf3-space");`<br>`    expect(screen.getByTestId("mock-mtf3-space").textContent).toBe("2023-01-02");`<br>`    rerender(<Mtf3Panel {...base} replayDate="2023-02-15" />);`<br>`    await waitFor(() => expect(feature.props).toHaveBeenLastCalledWith(expect.objectContaining({ replayDate: "2023-01-02" })));`<br>`    rerender(<Mtf3Panel {...base} replayDate="2022-12-30" />);`<br>`    expect(screen.getByTestId("mock-mtf3-space").textContent).toBe("2022-12-30");`<br>`  });`<br><br>`  it("tab Tổng quan: thẻ quyết định + ma trận Ngày/Tuần/Tháng; các tab khác; không có chữ MUA / BÁN", () => {` |

## 6. Kiểm thử giao diện

```ts
// FILE: global-quanta/tests/mtf3-space/rtlShim.ts
export {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "../time-center/rtlShim";
```

```tsx
// FILE: global-quanta/tests/mtf3-space/StructureSpace3D.test.tsx
import { act } from "react";

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "./rtlShim";

import StructureSpace3D from "../../src/components/MainTabs/TaVnIndex/mtf3/StructureSpace3D";

import {
  buildMtf3SpaceScene,
  DEFAULT_ROT,
  DEFAULT_SPACE_OPTS,
  hitTestSpace,
  renderScene,
  type SpaceBar,
} from "../../src/lib/ta-command-center/chart/mtf3Space";

import {
  buildStructure3,
} from "../../src/lib/quant-core/mtf3/doc";

import type {
  Structure3Doc,
} from "../../src/hooks/useStructure3";

const WIDTH = 640;
const HEIGHT = 360;

const source: SpaceBar[] = Array.from(
  { length: 520 },
  (_, i) => {
    const close = 100 + i * 0.05 + 5 * Math.sin(i / 12);

    return {
      date: new Date(Date.UTC(2021, 0, 1 + i))
        .toISOString()
        .slice(0, 10),
      open: close,
      high: close + 1,
      low: close - 1,
      close,
      volume: 1000 + i,
    };
  },
);

function documentFor(bars: SpaceBar[]): Structure3Doc {
  return {
    ...buildStructure3(bars, { elliott: false }),
    symbol: "TST",
    priceBasis: "INDEX_POINTS",
    evidence: { label: "", note: "" },
  } as Structure3Doc;
}

const doc = documentFor(source);

const baseProps = {
  doc,
  dailyBars: source,
  dailyPriceBasis: "INDEX_POINTS" as const,
};

function vivoBars(): SpaceBar[] {
  const knots: [number, number][] = [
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
  ];

  return Array.from({ length: 250 }, (_, i) => {
    let k = 1;

    while (k < knots.length - 1 && knots[k][0] < i) {
      k++;
    }

    const [a, x] = knots[k - 1];
    const [b, y] = knots[k];
    const close = x + (y - x) * (i - a) / (b - a);

    return {
      date: new Date(Date.UTC(2020, 0, 1 + i))
        .toISOString()
        .slice(0, 10),
      open: close,
      high: close,
      low: close,
      close,
      volume: 100,
    };
  });
}

function makeContext() {
  return {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    arc: vi.fn(),
    setLineDash: vi.fn(),
    fillText: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    measureText: vi.fn((text: string) => ({
      width: text.length * 6,
    })),
    textBaseline: "alphabetic",
    textAlign: "left",
    font: "",
    lineWidth: 1,
    fillStyle: "",
    strokeStyle: "",
  };
}

type MockContext = ReturnType<typeof makeContext>;

let context: MockContext;
let fetchMock: ReturnType<typeof vi.fn>;
let canvasAvailable: boolean;
let measuredWidth: number;
let measuredHeight: number;

const observers = new Set<ResizeObserverCallback>();

class TestResizeObserver {
  private readonly callback: ResizeObserverCallback;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }

  observe() {
    observers.add(this.callback);
  }

  unobserve() {
    observers.delete(this.callback);
  }

  disconnect() {
    observers.delete(this.callback);
  }
}

function notifyResize() {
  act(() => {
    for (const callback of observers) {
      callback([], {} as ResizeObserver);
    }
  });
}

function motion(reduced: boolean) {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: reduced,
    media: "(prefers-reduced-motion: reduce)",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
    onchange: null,
  })));
}

function canvas() {
  return screen.getByTestId("m3s-canvas") as HTMLCanvasElement;
}

function button(name: string) {
  return screen.getByRole("button", { name });
}

function click(name: string) {
  fireEvent.click(button(name));
}

function key(value: string) {
  fireEvent.keyDown(canvas(), { key: value });
}

function pointer(
  node: HTMLCanvasElement,
  type: string,
  x: number,
  y: number,
  pointerType = "mouse",
) {
  const init = {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    pointerId: 7,
    pointerType,
    isPrimary: true,
    button: 0,
    buttons: type === "pointerup" ? 0 : 1,
  };

  const event =
    typeof PointerEvent === "function"
      ? new PointerEvent(type, init)
      : new MouseEvent(type, init);

  if (!("pointerId" in event)) {
    Object.defineProperties(event, {
      pointerId: { value: 7 },
      pointerType: { value: pointerType },
      isPrimary: { value: true },
    });
  }

  act(() => {
    node.dispatchEvent(event);
  });
}

function wheel(
  node: HTMLCanvasElement,
  options: WheelEventInit = {},
) {
  const event = new WheelEvent("wheel", {
    bubbles: true,
    cancelable: true,
    deltaY: -100,
    ...options,
  });

  act(() => {
    node.dispatchEvent(event);
  });

  return event;
}

function projectedDailyHit() {
  const view = buildMtf3SpaceScene(
    {
      ...baseProps,
      mode: "tunnel",
    },
    DEFAULT_SPACE_OPTS,
  );

  // Dùng chính bộ chiếu và bộ vẽ của repo.
  // Không giả lập hitTestSpace hay thay danh sách hit bằng hằng số.
  const hits = renderScene(
    makeContext() as unknown as CanvasRenderingContext2D,
    view.scene,
    DEFAULT_ROT,
    WIDTH,
    HEIGHT,
  );

  const found = hits.find(hit => {
    const target = hit.id ? view.hitTargets[hit.id] : undefined;

    return (
      target?.tf === "D" &&
      target.date === doc.asOf &&
      target.jumpable
    );
  });

  if (!found) {
    throw new Error("Fixture thiếu điểm đóng cửa ngày cuối");
  }

  const x = Math.round(found.x);
  const y = Math.round(found.y);

  const target = hitTestSpace(
    hits,
    view.hitTargets,
    x,
    y,
  );

  if (!target || target.date !== doc.asOf) {
    throw new Error("Điểm chiếu không khớp ngày oracle");
  }

  return { x, y, target };
}

function assertTable(caption: string) {
  const table = screen.getByRole("table", {
    name: caption,
  });

  expect(table.querySelector("caption")?.textContent)
    .toBe(caption);

  const headers = Array.from(
    table.querySelectorAll("thead th"),
  );

  expect(headers.length).toBeGreaterThan(0);

  for (const header of headers) {
    expect(header.getAttribute("scope")).toBe("col");
  }

  for (const header of table.querySelectorAll("tbody th")) {
    expect(header.getAttribute("scope")).toBe("row");
  }

  return table;
}

function assertDescriptiveText() {
  const root = screen.getByTestId("mtf3-space");
  const text = root.textContent ?? "";

  expect(text).not.toMatch(
    /(?:^|[^\p{L}])(?:MUA|BÁN|TÍN HIỆU)(?=$|[^\p{L}])/iu,
  );
}

beforeEach(() => {
  context = makeContext();
  canvasAvailable = true;
  measuredWidth = WIDTH;
  measuredHeight = HEIGHT;
  observers.clear();

  fetchMock = vi.fn(() => {
    throw new Error("Test mô phỏng không được gọi mạng");
  });

  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("ResizeObserver", TestResizeObserver);

  motion(false);

  vi.spyOn(
    HTMLCanvasElement.prototype,
    "getContext",
  ).mockImplementation(
    (() => canvasAvailable ? context : null) as unknown as
      HTMLCanvasElement["getContext"],
  );

  vi.spyOn(
    HTMLCanvasElement.prototype,
    "getBoundingClientRect",
  ).mockImplementation(() => ({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    width: measuredWidth,
    height: measuredHeight,
    right: measuredWidth,
    bottom: measuredHeight,
    toJSON: () => ({}),
  } as DOMRect));
});

afterEach(() => {
  cleanup();

  try {
    expect(fetchMock).not.toHaveBeenCalled();
    expect(observers.size).toBe(0);
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

describe("T-092 · Giao diện cấu trúc 3D", () => {
  it("mặc định có một canvas, đủ ba chế độ và đúng các lớp", () => {
    const { container } = render(
      <StructureSpace3D {...baseProps} />,
    );

    expect(container.querySelectorAll("canvas")).toHaveLength(1);

    const group = screen.getByRole("group", {
      name: "Chế độ mô phỏng 3D",
    });

    for (const label of [
      "Đường hầm D/W/M",
      "Phễu VCP",
      "Quỹ đạo chu kỳ",
    ]) {
      expect(
        within(group).getByRole("button", { name: label }),
      ).toBeTruthy();
    }

    expect(button("Đường hầm D/W/M").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("252 phiên").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("Chỉ số 100").getAttribute("aria-pressed"))
      .toBe("true");

    for (const label of [
      "D",
      "W",
      "M",
      "Dải MA",
      "GĐ S1–S4",
      "Nền · Pivot",
      "Dow",
    ]) {
      expect(button(label).getAttribute("aria-pressed")).toBe("true");
    }

    for (const label of ["S/R", "Sóng", "Elliott"]) {
      expect(button(label).getAttribute("aria-pressed")).toBe("false");
    }

    expect(context.clearRect).toHaveBeenCalled();
    expect(context.save).toHaveBeenCalled();
    expect(context.restore).toHaveBeenCalled();

    assertDescriptiveText();
  });

  it("đổi khung và lớp, giữ ít nhất một khung", () => {
    render(<StructureSpace3D {...baseProps} />);

    click("63 phiên");
    click("Lệch EMA50 (ATR)");
    click("S/R");
    click("Sóng");
    click("Elliott");

    expect(button("63 phiên").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("Lệch EMA50 (ATR)").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("S/R").getAttribute("aria-pressed"))
      .toBe("true");

    click("W");
    click("M");

    expect((button("D") as HTMLButtonElement).disabled).toBe(true);
    expect((button("W") as HTMLButtonElement).disabled).toBe(false);

    click("W");

    expect((button("D") as HTMLButtonElement).disabled).toBe(false);

    expect(screen.getByTestId("mtf3-space").textContent)
      .toContain("So EMA50/ATR cùng khung");
  });

  it("đổi ba chế độ và giữ lựa chọn riêng của từng chế độ", () => {
    const { container } = render(
      <StructureSpace3D {...baseProps} />,
    );

    click("126 phiên");
    click("Lệch EMA50 (ATR)");

    click("Phễu VCP");

    expect(screen.getByTestId("mtf3-space").dataset.mode)
      .toBe("vcp");

    expect(button("Vùng sách 10–35%").getAttribute("aria-pressed"))
      .toBe("true");

    click("Vùng sách 10–35%");
    click("Đánh dấu giảm mạnh / cầu lớn");
    click("W");

    expect(button("W").getAttribute("aria-pressed")).toBe("true");

    expect(button("Vùng sách 10–35%").getAttribute("aria-pressed"))
      .toBe("false");

    expect(screen.getByTestId("m3s-h3").textContent)
      .toBe("H3 ngoài mẫu −2,80% [−5,31%; −0,46%] · KHÔNG ĐẠT");

    assertTable("Phễu VCP W · các nhịp co");
    assertDescriptiveText();

    click("Quỹ đạo chu kỳ");

    expect(screen.getByTestId("mtf3-space").dataset.mode)
      .toBe("trajectory");

    expect(button("252 phiên").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("Lệch MA200 (ATR)").getAttribute("aria-pressed"))
      .toBe("true");

    click("500 phiên");
    click("Điểm TT");
    click("Dốc 5 tháng");

    expect(button("500 phiên").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("Điểm TT").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("Dốc 5 tháng").getAttribute("aria-pressed"))
      .toBe("true");

    expect(container.querySelectorAll("canvas")).toHaveLength(1);

    assertTable("Quỹ đạo chu kỳ · 12 phiên gần nhất");

    expect(screen.getByTestId("m3s-data").textContent)
      .toContain("#8 RS");

    assertDescriptiveText();

    click("Đường hầm D/W/M");

    expect(button("126 phiên").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("Lệch EMA50 (ATR)").getAttribute("aria-pressed"))
      .toBe("true");

    click("Phễu VCP");

    expect(button("W").getAttribute("aria-pressed")).toBe("true");

    expect(button("Vùng sách 10–35%").getAttribute("aria-pressed"))
      .toBe("false");
  });

  it("VCP hiển thị các nhịp co từ fixture VIVO của phần A", () => {
    const bars = vivoBars();

    render(
      <StructureSpace3D
        doc={documentFor(bars)}
        dailyBars={bars}
        dailyPriceBasis="INDEX_POINTS"
      />,
    );

    click("Phễu VCP");

    const table = assertTable("Phễu VCP D · các nhịp co");

    for (const name of ["T1", "T2", "T3", "T4"]) {
      expect(
        within(table).getByRole("rowheader", { name }),
      ).toBeTruthy();
    }

    expect(table.textContent).toContain("31%");
    expect(table.textContent).toContain("17%");
    expect(table.textContent).toContain("8%");
    expect(table.textContent).toContain("3%");

    expect(screen.getByTestId("m3s-data").textContent)
      .toContain("40W 31/3 4T");

    assertDescriptiveText();
  });

  it("huy hiệu nêu đúng hai phiên bản engine", () => {
    render(<StructureSpace3D {...baseProps} />);

    const badge = screen.getByTestId("m3s-validation");

    expect(badge.textContent)
      .toContain("MÔ TẢ · kiểm định MTF-v3 KHÔNG ĐẠT");

    expect(badge.getAttribute("title")).toContain("3.0.0-s6");
    expect(badge.getAttribute("title")).toContain("3.1.0-s6");
    expect(badge.getAttribute("tabindex")).toBe("0");

    const description = badge.getAttribute("aria-describedby");

    expect(description).toBeTruthy();
    expect(document.getElementById(description!)?.textContent)
      .toContain("chưa được kiểm định lại");
  });

  it("canvas có tên, hướng dẫn và liên kết đúng bảng tương đương", () => {
    render(<StructureSpace3D {...baseProps} />);

    const image = screen.getByRole("img", {
      name: /Mô phỏng 3D TST.*Đường hầm/,
    });

    expect(image.getAttribute("tabindex")).toBe("0");

    const ids = image.getAttribute("aria-describedby")!.split(/\s+/);

    expect(ids).toHaveLength(2);

    expect(document.getElementById(ids[0])?.tagName)
      .toBe("FIGCAPTION");

    const table = assertTable("Đường hầm · số liệu ba khung");

    expect(table.id).toBe(ids[1]);

    for (const name of ["D", "W", "M"]) {
      expect(
        within(table).getByRole("rowheader", { name }),
      ).toBeTruthy();
    }

    expect(document.querySelector(".m3s-data dl")).toBeTruthy();
    expect(document.querySelector(".m3s-legend i")).toBeTruthy();
  });

  it("mũi tên xoay thật, +/− thu phóng, Home và 0 đặt lại", () => {
    render(<StructureSpace3D {...baseProps} />);

    const node = canvas();
    const output = screen.getByTestId("m3s-zoom");

    expect(output.textContent).toBe("100%");

    key("ArrowLeft");

    expect(Number(node.dataset.yaw))
      .toBeCloseTo(DEFAULT_ROT.yaw - 0.1);

    key("ArrowUp");

    expect(Number(node.dataset.pitch))
      .toBeCloseTo(DEFAULT_ROT.pitch - 0.1);

    key("+");
    expect(output.textContent).toBe("110%");

    key("-");
    expect(output.textContent).toBe("100%");

    key("=");
    key("Home");

    expect(output.textContent).toBe("100%");
    expect(Number(node.dataset.yaw)).toBe(DEFAULT_ROT.yaw);
    expect(Number(node.dataset.pitch)).toBe(DEFAULT_ROT.pitch);

    key("ArrowRight");
    key("ArrowDown");
    key("+");
    key("0");

    expect(output.textContent).toBe("100%");
    expect(Number(node.dataset.yaw)).toBe(DEFAULT_ROT.yaw);
    expect(Number(node.dataset.pitch)).toBe(DEFAULT_ROT.pitch);

    act(() => node.focus());

    expect(document.activeElement).toBe(node);

    key("Escape");

    expect(document.activeElement).not.toBe(node);
  });

  it("giới hạn zoom trong khoảng 60–240%", () => {
    render(<StructureSpace3D {...baseProps} />);

    for (let i = 0; i < 18; i++) click("Phóng to");

    expect(screen.getByTestId("m3s-zoom").textContent).toBe("240%");
    expect((button("Phóng to") as HTMLButtonElement).disabled)
      .toBe(true);

    for (let i = 0; i < 24; i++) click("Thu nhỏ");

    expect(screen.getByTestId("m3s-zoom").textContent).toBe("60%");
    expect((button("Thu nhỏ") as HTMLButtonElement).disabled)
      .toBe(true);

    click("Đặt lại");

    expect(screen.getByTestId("m3s-zoom").textContent).toBe("100%");
  });

  it("wheel chỉ thu phóng khi focus hoặc giữ Shift", () => {
    render(<StructureSpace3D {...baseProps} />);

    const node = canvas();
    const output = screen.getByTestId("m3s-zoom");

    expect(wheel(node).defaultPrevented).toBe(false);
    expect(output.textContent).toBe("100%");

    expect(wheel(node, { shiftKey: true }).defaultPrevented)
      .toBe(true);

    expect(output.textContent).toBe("110%");

    act(() => node.focus());

    expect(wheel(node, { deltaY: 100 }).defaultPrevented)
      .toBe(true);

    expect(output.textContent).toBe("100%");

    expect(wheel(node, { ctrlKey: true }).defaultPrevented)
      .toBe(false);

    expect(output.textContent).toBe("100%");

    key("Escape");

    expect(wheel(node).defaultPrevented).toBe(false);
  });

  it("hover dùng điểm chiếu thật và nhấn chọn đúng ngày", () => {
    const jump = vi.fn();

    render(
      <StructureSpace3D {...baseProps} onJumpDate={jump} />,
    );

    const node = canvas();
    const { x, y, target } = projectedDailyHit();

    pointer(node, "pointermove", x, y);

    const tooltip = document.querySelector(".m3s-tooltip");

    expect(tooltip?.getAttribute("role")).toBe("tooltip");
    expect(tooltip?.textContent).toContain(target.title);
    expect(tooltip?.textContent).toContain("Đóng cửa");
    expect(jump).not.toHaveBeenCalled();

    pointer(node, "pointerdown", x, y);
    pointer(node, "pointerup", x, y);

    expect(jump).toHaveBeenCalledTimes(1);
    expect(jump).toHaveBeenCalledWith(doc.asOf);

    expect(document.querySelector(".m3s-selection")?.textContent)
      .toContain(doc.asOf);

    click("Bỏ chọn");

    expect(document.querySelector(".m3s-selection")?.textContent)
      .toBe("");
  });

  it("dịch 4px vẫn là nhấn, dịch 5px là kéo", () => {
    const jump = vi.fn();

    render(
      <StructureSpace3D {...baseProps} onJumpDate={jump} />,
    );

    const node = canvas();
    const { x, y } = projectedDailyHit();

    pointer(node, "pointerdown", x, y);
    pointer(node, "pointermove", x + 4, y);
    pointer(node, "pointerup", x + 4, y);

    expect(jump).toHaveBeenCalledTimes(1);
    expect(jump).toHaveBeenCalledWith(doc.asOf);

    jump.mockClear();

    pointer(node, "pointerdown", x, y);
    pointer(node, "pointermove", x + 5, y);
    pointer(node, "pointerup", x + 5, y);

    expect(jump).not.toHaveBeenCalled();

    expect(Number(node.dataset.yaw))
      .toBeCloseTo(DEFAULT_ROT.yaw + 5 * 0.008);
  });

  it("kéo xa rồi quay về điểm xuất phát không gọi nhảy ngày", () => {
    const jump = vi.fn();

    render(
      <StructureSpace3D {...baseProps} onJumpDate={jump} />,
    );

    const node = canvas();
    const { x, y } = projectedDailyHit();

    pointer(node, "pointerdown", x, y);
    pointer(node, "pointermove", x + 50, y + 20);
    pointer(node, "pointermove", x, y);
    pointer(node, "pointerup", x, y);

    expect(jump).not.toHaveBeenCalled();

    pointer(node, "pointerdown", x, y);
    pointer(node, "pointercancel", x, y);
    pointer(node, "pointerup", x, y);

    expect(jump).not.toHaveBeenCalled();
  });

  it("cảm ứng chọn được điểm và không tạo tooltip khi chỉ di chuyển", () => {
    const jump = vi.fn();

    render(
      <StructureSpace3D {...baseProps} onJumpDate={jump} />,
    );

    const node = canvas();
    const { x, y } = projectedDailyHit();

    pointer(node, "pointermove", x, y, "touch");

    expect(document.querySelector(".m3s-tooltip")).toBeNull();

    pointer(node, "pointerdown", x, y, "touch");
    pointer(node, "pointerup", x, y, "touch");

    expect(jump).toHaveBeenCalledWith(doc.asOf);
  });

  it("reduced-motion giảm độ nhạy kéo còn 0,7", () => {
    motion(true);

    render(<StructureSpace3D {...baseProps} />);

    const node = canvas();

    expect(node.dataset.reducedMotion).toBe("true");

    pointer(node, "pointerdown", 100, 100);
    pointer(node, "pointermove", 150, 120);
    pointer(node, "pointerup", 150, 120);

    expect(Number(node.dataset.yaw))
      .toBeCloseTo(DEFAULT_ROT.yaw + 50 * 0.008 * 0.7);

    expect(Number(node.dataset.pitch))
      .toBeCloseTo(DEFAULT_ROT.pitch + 20 * 0.006 * 0.7);
  });

  it("ResizeObserver làm tròn CSS px và không vẽ lại khi kích thước nguyên không đổi", () => {
    render(<StructureSpace3D {...baseProps} />);

    measuredWidth = 719.7;
    measuredHeight = 359.8;

    notifyResize();

    expect(context.clearRect)
      .toHaveBeenLastCalledWith(0, 0, 720, 360);

    const count = context.clearRect.mock.calls.length;

    measuredWidth = 720.2;
    measuredHeight = 360.2;

    notifyResize();

    expect(context.clearRect).toHaveBeenCalledTimes(count);
  });

  it("không đăng ký vòng requestAnimationFrame thường trực", () => {
    const raf = vi.fn(() => 1);

    vi.stubGlobal("requestAnimationFrame", raf);
    vi.stubGlobal("cancelAnimationFrame", vi.fn());

    render(<StructureSpace3D {...baseProps} />);

    key("ArrowLeft");
    click("Phóng to");
    click("Đặt lại");

    expect(raf).not.toHaveBeenCalled();
    expect(context.clearRect).toHaveBeenCalled();
  });

  it("thiếu dailyBars dùng snapshot và vô hiệu hóa trục ATR", () => {
    render(<StructureSpace3D doc={doc} />);

    expect(screen.getByTestId("m3s-degraded").textContent)
      .toContain("Chưa có chuỗi ngày cùng cơ sở giá");

    expect(
      (button("Lệch EMA50 (ATR)") as HTMLButtonElement).disabled,
    ).toBe(true);

    expect(screen.getByTestId("m3s-data").textContent)
      .toContain("Giá tài liệu");

    assertTable("Đường hầm · số liệu ba khung");

    click("Phễu VCP");

    expect(screen.getByTestId("m3s-degraded").textContent)
      .toContain("phác khung");

    expect(
      (button("Đánh dấu giảm mạnh / cầu lớn") as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    assertTable("Phễu VCP D · các nhịp co");

    click("Quỹ đạo chu kỳ");

    expect(screen.getByTestId("m3s-degraded").textContent)
      .toContain("dailyBars");

    expect(screen.getByTestId("m3s-empty").textContent)
      .toContain("200 phiên");

    expect(screen.queryByTestId("m3s-canvas")).toBeNull();

    click("Xem Đường hầm D/W/M");

    expect(screen.getByTestId("m3s-canvas")).toBeTruthy();

    assertDescriptiveText();
  });

  it("lệch cơ sở giá không trộn nến với snapshot", () => {
    render(
      <StructureSpace3D
        {...baseProps}
        dailyPriceBasis="ADJUSTED_CUMULATIVE"
      />,
    );

    expect(screen.getByTestId("m3s-degraded").textContent)
      .toContain("Lệch cơ sở giá");

    click("Quỹ đạo chu kỳ");

    expect(screen.getByTestId("m3s-empty")).toBeTruthy();
    expect(screen.queryByTestId("m3s-canvas")).toBeNull();
  });

  it("mảng rỗng không tự phục hồi snapshot", () => {
    render(
      <StructureSpace3D
        {...baseProps}
        dailyBars={[]}
      />,
    );

    expect(screen.getByTestId("m3s-empty").textContent)
      .toContain("Chưa đủ nến ngày");

    expect(screen.queryByTestId("m3s-canvas")).toBeNull();

    assertTable("Đường hầm · số liệu ba khung");
  });

  it("getContext null vẫn đọc được bảng ở cả ba chế độ", () => {
    canvasAvailable = false;

    render(<StructureSpace3D {...baseProps} />);

    expect(screen.getByTestId("mtf3-space").textContent)
      .toContain("chưa hỗ trợ Canvas 2D");

    expect(canvas().dataset.available).toBe("false");

    assertTable("Đường hầm · số liệu ba khung");

    click("Phễu VCP");
    assertTable("Phễu VCP D · các nhịp co");

    click("Quỹ đạo chu kỳ");
    assertTable("Quỹ đạo chu kỳ · 12 phiên gần nhất");

    expect(screen.getByTestId("m3s-data").textContent)
      .toContain("Trend Template");

    assertDescriptiveText();
  });

  it("lỗi getContext không làm mất bảng", () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext)
      .mockImplementation(() => {
        throw new Error("Canvas unavailable");
      });

    render(<StructureSpace3D {...baseProps} />);

    expect(screen.getByTestId("mtf3-space").textContent)
      .toContain("không thể vẽ cảnh");

    assertTable("Đường hầm · số liệu ba khung");
  });

  it("nến trùng ngày hiển thị lỗi dữ liệu và không vẽ cảnh", () => {
    render(
      <StructureSpace3D
        {...baseProps}
        dailyBars={[...source, source[source.length - 1]]}
      />,
    );

    expect(screen.getByRole("alert").textContent)
      .toContain("không trùng ngày");

    expect(screen.queryByTestId("m3s-canvas")).toBeNull();
  });

  it("đánh dấu nến trực tiếp trên bản sao, giữ nguyên nguồn", () => {
    const last = source[source.length - 1];
    const previous = source[source.length - 2];

    render(
      <StructureSpace3D
        {...baseProps}
        dailyLastPartial
      />,
    );

    expect(last.partial).toBeUndefined();

    expect(screen.getByTestId("mtf3-space").textContent)
      .toContain("Đã bỏ nến ngày chưa đóng");

    expect(screen.getByTestId("m3s-data").textContent)
      .toContain(previous.date);
  });

  it("phát lại loại ngày tương lai và tắt Elliott", () => {
    const replayDate = source[350].date;

    render(
      <StructureSpace3D
        {...baseProps}
        replayDate={replayDate}
      />,
    );

    expect((button("Elliott") as HTMLButtonElement).disabled)
      .toBe(true);

    expect(screen.getByTestId("m3s-data").textContent)
      .toContain(replayDate);

    click("Quỹ đạo chu kỳ");

    const table = assertTable("Quỹ đạo chu kỳ · 12 phiên gần nhất");

    const dates = Array.from(
      table.querySelectorAll("tbody th[scope='row']"),
      header => header.textContent ?? "",
    );

    expect(dates).toHaveLength(12);
    expect(dates.every(date => date <= replayDate)).toBe(true);
    expect(dates[dates.length - 1]).toBe(replayDate);
    expect(dates).not.toContain(doc.asOf);

    assertDescriptiveText();
  });

  it("thiếu lịch sử MA200 và dốc 5 tháng có lý do riêng", () => {
    const short = source.slice(0, 180);

    const { rerender } = render(
      <StructureSpace3D
        {...baseProps}
        doc={documentFor(short)}
        dailyBars={short}
      />,
    );

    click("Quỹ đạo chu kỳ");

    expect(screen.getByTestId("m3s-empty").textContent)
      .toContain("Chưa đủ 200 phiên");

    const middle = source.slice(0, 250);

    rerender(
      <StructureSpace3D
        {...baseProps}
        doc={documentFor(middle)}
        dailyBars={middle}
      />,
    );

    expect(screen.getByTestId("mtf3-space").textContent)
      .toContain("Biên độ tạm tính");

    click("Dốc 5 tháng");

    expect(screen.getByTestId("m3s-empty").textContent)
      .toContain("300 phiên");

    click("Dốc 1 tháng");

    expect(screen.getByTestId("m3s-canvas")).toBeTruthy();
  });
});
```

## 7. Đối chiếu và kiểm chứng

| Hạng mục | Kết quả |
|---|---|
| Sổ giao việc | Đã đối chiếu `global-quanta/docs/TASKS.md:97`, T-092 đã giao |
| Hợp đồng phần A | Đã đọc `types.ts`, `prepareBars.ts`, ba bộ dựng cảnh, `overlay.ts`, `index.ts` và fixture trong tài liệu phần A |
| TypeScript phần A | Đã kiểm tra bằng TypeScript 5.9.3 với các nguồn ảo trong bộ nhớ, không ghi tệp. Không phát hiện diagnostic trong bảy module logic |
| Ba chế độ | Đã thực thi trong bộ nhớ với fixture 520 nến, có và thiếu `dailyBars`. Bảng đường hầm có ba khung, quỹ đạo đủ dữ liệu có 12 dòng |
| Hit-test | Đã thực thi bộ chiếu và bộ vẽ thật tại 640×360. Điểm đóng cửa D ngày `2022-06-04` chiếu tới khoảng `(370,15; 162,93)`, hit-test tại `(370; 163)` trả đúng ngày |
| Cờ Gateway | Bản sửa tương đương trong bộ nhớ vượt qua 14/14 kiểm thử Node |
| Parser frontend | Đã thực thi trong bộ nhớ, kiểm tra boolean nghiêm ngặt và phản hồi thiếu trường |
| QUANTA UI | Đã đối chiếu thủ công các lớp mới với `scripts/ui-lint.mjs:17–28`. Chữ DOM mới từ 11px, màu dữ liệu chỉ nằm ở swatch và Canvas |
| Phạm vi | Không sửa `canvas3d.ts`, engine MTF, cấu hình, route Gateway hoặc nguồn dữ liệu |
| Trạng thái repo | Chỉ đọc, không tạo hoặc sửa tệp |

`// CLAUDE-KIỂM: Phần A hiện còn ở dạng tài liệu. Cần tích hợp các module phần A trước khi chạy TypeScript và Vitest đầy đủ cho phần B.`

`// CLAUDE-KIỂM: Mtf3SpaceOpts của phần A không khai báo dev200Atr. trajectoryScene.ts dùng templateScore cho chế độ điểm và mọi giá trị còn lại cho độ lệch MA200. Giao diện dùng index100 làm giá trị mặc định theo đúng DEFAULT_SPACE_OPTS của phần A.`

`// CLAUDE-KIỂM: Chưa chạy Vitest DOM, tsc toàn dự án, ui-lint trên tệp đã tích hợp, build đo gzip, Playwright mobile hoặc benchmark khung vẽ của phần B. Chưa kết luận đạt ngân sách hiệu năng §2.7.`

| Kiểm chứng sau tích hợp | Lệnh tại `global-quanta/` |
|---|---|
| Cờ Gateway | `node --test backend/test/featureFlags.test.js` |
| Parser cờ và giao diện | `npx vitest run tests/mtf3-space` |
| Hồi quy năm tab hiện có | `npx vitest run src/components/MainTabs/TaVnIndex/mtf3/Mtf3Panel.test.tsx` |
| Hồi quy Trung tâm Thời gian | `npx vitest run tests/time-center` |
| Kiểu TypeScript | `npx tsc --noEmit` |
| Ngân sách giao diện | `node scripts/ui-lint.mjs --files` |
| Bundle chính và chunk lazy | `npm run build` |
