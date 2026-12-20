
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  DEFAULT_ROT,
  clamp,
  renderScene,
  type Drawable,
  type Hit,
  type P3,
  type Rot,
  type Scene,
} from "../../../../lib/kqkd/canvas3d";
import {
  frameBars,
  type TimeCenterModel,
} from "../../../../lib/time-center";
import TimeSpaceLayers from "./TimeSpaceLayers";
import { hasV2 } from "./TimeV2Shared";

interface Props {
  model: TimeCenterModel;
}

const FRAMES = ["D", "W", "M"] as const;

const FRAME_COLOR = {
  D: "#79a8ff",
  W: "#57d8c3",
  M: "#c4a7ff",
};

const STAGE_COLOR = {
  S1: "#94a3b8",
  S2: "#34d399",
  S3: "#fbbf24",
  S4: "#fb7185",
};

const RANGE_OPTIONS = [63, 126, 252, 750] as const;

const day = (date: string) =>
  Date.parse(`${date}T00:00:00Z`) / 86_400_000;

const iso = (value: number) =>
  new Date(Math.round(value) * 86_400_000)
    .toISOString()
    .slice(0, 10);

const number = (value: number | null | undefined) =>
  value == null || !Number.isFinite(value)
    ? "—"
    : value.toLocaleString("vi-VN", {
        maximumFractionDigits: 2,
      });

export function makeTimeSpace(model: TimeCenterModel, range: number) {
  const context = model.context;
  const first = context.closedDaily.slice(-range)[0];

  if (!first || first.close <= 0) return null;

  const lo = day(first.date);
  const now = day(context.today);

  const events = (model.calendar.events.value ?? []).filter(event =>
    event.from.value &&
    event.to.value &&
    day(event.to.value) >= lo &&
    day(event.from.value) <= now + 90,
  );

  // Chừa tối đa 90 ngày lịch ở phía trước để các mốc xa
  // không làm mất độ phân giải của phần lịch sử giá.
  const hi = Math.max(
    lo + 1,
    now,
    ...events.map(event =>
      Math.min(now + 90, day(event.to.value!)),
    ),
  );

  const x = (value: number) => -1 + 2 * (value - lo) / (hi - lo);

  const rows = FRAMES.map((frame, index) => {
    const bars = frameBars(context, frame)
      .filter(bar => bar.date >= first.date);

    return {
      frame,
      z: (index - 1) * 0.78,
      bars,
      values: bars.map(bar => 100 * bar.close / first.close),
    };
  });

  const values = rows.flatMap(row => row.values);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = Math.max(0.1, (max - min) * 0.07);

  const y = (value: number) =>
    -0.69 + 1.56 * (value - min + pad) / (max - min + 2 * pad);

  const items: Drawable[] = [];

  function band(
    from: string,
    to: string,
    z: number,
    height: number,
    color: string,
  ) {
    if (day(to) < lo || day(from) > hi) return;

    const left = x(Math.max(lo, day(from) - 0.5));
    const right = x(Math.min(hi, day(to) + 0.5));

    items.push({
      kind: "poly",
      pts: [
        { x: left, y: height, z: z - 0.09 },
        { x: right, y: height, z: z - 0.09 },
        { x: right, y: height, z: z + 0.09 },
        { x: left, y: height, z: z + 0.09 },
      ],
      fill: `${color}99`,
      stroke: color,
    });
  }

  for (const row of rows) {
    const { frame, z, bars, values: normalized } = row;
    let previous: P3 | undefined;

    bars.forEach((bar, index) => {
      const point: P3 = {
        x: x(day(bar.date)),
        y: y(normalized[index]),
        z,
      };

      if (previous) {
        items.push({
          kind: "line",
          pts: [previous, point],
          color: FRAME_COLOR[frame],
          width: frame === "D" ? 1.8 : 2.2,
        });
      }

      const last = index === bars.length - 1;

      items.push({
        kind: "dot",
        p: point,
        r: last ? 4 : 2,
        fill: FRAME_COLOR[frame],
        hidden: !last,
        id: `${frame}-${bar.date}`,
        tip: [
          `${frame} · ${bar.date}`,
          `Giá đóng cửa ${number(bar.close)}`,
          `Chỉ số ${number(normalized[index])}`,
        ].join("\n"),
      });

      previous = point;
    });

    for (const segment of model.stage[frame].segments.value ?? []) {
      band(
        segment.from,
        segment.to,
        z,
        -0.97,
        STAGE_COLOR[segment.stage],
      );
    }

    if (frame !== "M") {
      const swing = model.structure[frame].minor;
      const end = bars[bars.length - 1]?.date;

      if (
        end &&
        swing.pivotDate.value &&
        swing.age.value !== null
      ) {
        band(
          swing.pivotDate.value,
          end,
          z,
          -0.79,
          "#f8fafc",
        );

        const confirmed = swing.confirmedDate.value;

        if (confirmed && day(confirmed) >= lo && day(confirmed) <= hi) {
          items.push({
            kind: "dot",
            p: {
              x: x(day(confirmed)),
              y: -0.79,
              z,
            },
            r: 3,
            fill: "#f8fafc",
            tip: `Xác nhận nhịp ${frame} · ${confirmed}`,
          });
        }
      }
    }
  }

  events.forEach((event, index) => {
    const from = event.from.value!;
    const to = event.to.value!;

    const left = x(Math.max(lo, day(from)));
    const right = x(Math.min(hi, day(to)));

    const point: P3 = {
      x: left,
      y: 0.45 + 0.15 * (index % 3),
      z: -0.99,
    };

    items.push({
      kind: "line",
      pts: [
        { ...point, y: -1 },
        point,
        { ...point, x: right },
      ],
      color: "#fbbf24",
      width: 1.3,
      dash: event.estimated ? [3, 3] : [],
    });

    items.push({
      kind: "dot",
      p: point,
      r: 3.5,
      fill: "#fbbf24",
      id: event.id,
      tip: [
        event.label.value ?? event.kind,
        from === to ? from : `${from} → ${to}`,
        event.estimated ? "Dự kiến" : "Mốc đã biết",
        event.reason,
      ].join("\n"),
    });
  });

  const todayPoint: P3 = {
    x: x(now),
    y: -0.93,
    z: -0.99,
  };

  items.push({
    kind: "line",
    pts: [todayPoint, { ...todayPoint, z: 1 }],
    color: "#f8fafc",
    width: 1.5,
    dash: [4, 4],
  });

  items.push({
    kind: "dot",
    p: todayPoint,
    r: 4.5,
    fill: "#f8fafc",
    label: context.replay ? "R" : "T",
    tip: `${context.replay ? "Hồi phát" : "Hôm nay"} · ${context.today}`,
  });

  // Chỉ hai nhãn ngày ở hai đầu: nhãn giữa trùng tiêu đề trục khi xoay mặc định.
  const xTicks = [lo, hi];

  const scene: Scene = {
    items,
    floorY: -1,
    axes: {
      x: {
        label: "Ngày",
        ticks: xTicks.map(value => ({
          v: x(value),
          text: iso(value).slice(2).replace(/-/g, "/"),
        })),
      },
      y: {
        label: "Giá = 100",
        ticks: (
          min === max
            ? [min]
            : [min, (min + max) / 2, max]
        ).map(value => ({
          v: y(value),
          text: value.toFixed(1),
        })),
      },
      z: {
        label: "",
        ticks: rows.map(row => ({
          v: row.z,
          text: row.frame,
        })),
      },
    },
  };

  return {
    rows,
    scene,
    events,
    first,
    end: iso(hi),
  };
}

interface DragState {
  pointerId: number;
  x: number;
  y: number;
  rotation: Rot;
}

interface Tooltip {
  x: number;
  y: number;
  text: string;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;

    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);

    update();
    query.addEventListener?.("change", update);

    return () => query.removeEventListener?.("change", update);
  }, []);

  return reduced;
}

function PriceTimeSpace({ model }: Props) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const drag = useRef<DragState | null>(null);
  const hits = useRef<Hit[]>([]);
  const helpId = useId();
  const tableId = useId();

  const [rotation, setRotation] = useState<Rot>(() => ({
    ...DEFAULT_ROT,
  }));

  const [range, setRange] = useState<number>(252);
  const [tip, setTip] = useState<Tooltip | null>(null);
  const [available, setAvailable] = useState(true);
  const [size, setSize] = useState({ width: 640, height: 360 });

  const reduced = useReducedMotion();

  const space = useMemo(
    () => makeTimeSpace(model, range),
    [model, range],
  );

  function reset() {
    drag.current = null;
    setTip(null);
    setRotation({ ...DEFAULT_ROT });
  }

  function zoom(factor: number) {
    setTip(null);
    setRotation(current => ({
      ...current,
      zoom: clamp(current.zoom * factor, 0.6, 2.4),
    }));
  }

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;

    function measure() {
      if (!element) return;

      const rect = element.getBoundingClientRect();

      if (rect.width <= 0 || rect.height <= 0) return;

      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));

      setSize(previous =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height },
      );
    }

    measure();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(element);

      return () => observer.disconnect();
    }

    window.addEventListener("resize", measure);

    return () => window.removeEventListener("resize", measure);
  }, [Boolean(space)]);

  useEffect(() => {
    const element = canvas.current;
    if (!element || !space) return;

    let context: CanvasRenderingContext2D | null = null;

    try {
      context = element.getContext("2d");
    } catch {
      context = null;
    }

    if (!context) {
      hits.current = [];
      setAvailable(false);
      return;
    }

    setAvailable(true);

    const ctx = context;
    const ratio = clamp(window.devicePixelRatio || 1, 1, 2);

    const draw = () => {
      const width = Math.round(size.width * ratio);
      const height = Math.round(size.height * ratio);

      if (element.width !== width) element.width = width;
      if (element.height !== height) element.height = height;

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

      hits.current = renderScene(
        ctx,
        space.scene,
        rotation,
        size.width,
        size.height,
        {
          muted: "#b4c0ce",
          grid: "rgba(148,163,184,0.19)",
          text: "#f8fafc",
          font: "Inter, system-ui, sans-serif",
        },
      );
    };

    // Không tự xoay và không tạo vòng lặp animation thường trực.
    if (reduced || typeof requestAnimationFrame !== "function") {
      draw();
      return;
    }

    const frame = requestAnimationFrame(draw);

    return () => cancelAnimationFrame(frame);
  }, [space, rotation, size, reduced]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;

    function wheel(event: WheelEvent) {
      if (!element || event.ctrlKey || event.metaKey) return;

      // Trang vẫn cuộn bình thường khi canvas chưa được chọn.
      if (document.activeElement !== element && !event.shiftKey) return;

      event.preventDefault();

      if (event.deltaY !== 0) {
        zoom(event.deltaY > 0 ? 0.92 : 1.08);
      }
    }

    element.addEventListener("wheel", wheel, { passive: false });

    return () => element.removeEventListener("wheel", wheel);
  }, [Boolean(space)]);

  function pointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (!event.isPrimary || event.button !== 0) return;

    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture?.(event.pointerId);

    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      rotation,
    };

    setTip(null);
  }

  function pointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const current = drag.current;

    if (current && current.pointerId === event.pointerId) {
      const dx = event.clientX - current.x;
      const dy = event.clientY - current.y;
      const sensitivity = reduced ? 0.7 : 1;

      setRotation({
        ...current.rotation,
        yaw: current.rotation.yaw + dx * 0.008 * sensitivity,
        pitch: clamp(
          current.rotation.pitch + dy * 0.006 * sensitivity,
          -1.35,
          0.35,
        ),
      });

      return;
    }

    if (event.pointerType === "touch") return;

    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const x = (event.clientX - rect.left) * size.width / rect.width;
    const y = (event.clientY - rect.top) * size.height / rect.height;

    let best: Hit | undefined;
    let distance = 12;

    for (const hit of hits.current) {
      const d = Math.hypot(hit.x - x, hit.y - y);

      if (d < distance && hit.tip) {
        best = hit;
        distance = d;
      }
    }

    setTip(
      best?.tip
        ? {
            x: clamp(x + 12, 4, Math.max(4, size.width - 230)),
            y: clamp(y + 12, 4, Math.max(4, size.height - 108)),
            text: best.tip,
          }
        : null,
    );
  }

  function pointerUp(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;

    drag.current = null;

    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function keyboard(event: KeyboardEvent<HTMLCanvasElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    const step = event.shiftKey ? 0.25 : 0.1;

    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
        setRotation(current => ({
          ...current,
          yaw: current.yaw + (
            event.key === "ArrowLeft" ? -step : step
          ),
        }));
        break;

      case "ArrowUp":
      case "ArrowDown":
        setRotation(current => ({
          ...current,
          pitch: clamp(
            current.pitch + (
              event.key === "ArrowUp" ? -step : step
            ),
            -1.35,
            0.35,
          ),
        }));
        break;

      case "+":
      case "=":
        zoom(1.1);
        break;

      case "-":
      case "_":
        zoom(1 / 1.1);
        break;

      case "Home":
      case "0":
        reset();
        break;

      case "Escape":
        event.currentTarget.blur();
        break;

      default:
        return;
    }

    event.preventDefault();
    event.stopPropagation();
    setTip(null);
  }

  const context = model.context;

  if (!space) {
    return (
      <div className="tc-empty" data-testid="time-space-empty">
        Chưa có nến ngày hoàn tất để dựng bảng mô phỏng 3D.
      </div>
    );
  }

  return (
    <figure
      className="tc-space"
      data-testid="time-space-3d"
      aria-label={`Không gian thời gian của ${context.ticker}`}
    >
      <div className="tc-toolbar">
        <h4>Bảng mô phỏng 3D</h4>

        <div
          className="q-seg"
          role="group"
          aria-label="Phạm vi lịch sử"
        >
          {RANGE_OPTIONS.map(value => (
            <button
              type="button"
              key={value}
              aria-pressed={range === value}
              onClick={() => {
                setRange(value);
                reset();
              }}
            >
              {value} phiên
            </button>
          ))}
        </div>

        <div className="tc-controls">
          <button
            type="button"
            aria-label="Thu nhỏ"
            onClick={() => zoom(1 / 1.1)}
            disabled={rotation.zoom <= 0.6}
          >
            −
          </button>

          <output
            className="num"
            aria-label="Mức thu phóng"
            data-testid="time-space-zoom"
          >
            {Math.round(rotation.zoom * 100)}%
          </output>

          <button
            type="button"
            aria-label="Phóng to"
            onClick={() => zoom(1.1)}
            disabled={rotation.zoom >= 2.4}
          >
            +
          </button>

          <button type="button" onClick={reset}>
            Đặt lại
          </button>
        </div>
      </div>

      <div className="tc-space-layout">
        <div className="tc-canvas-wrap">
          <canvas
            ref={canvas}
            role="img"
            tabIndex={0}
            aria-label={
              `Mô phỏng 3D ${context.ticker}. ` +
              "Trục X thời gian, Y giá chuẩn hóa, Z khung D W M."
            }
            aria-describedby={`${helpId} ${tableId}`}
            data-testid="time-space-canvas"
            data-reduced-motion={reduced ? "true" : "false"}
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onPointerCancel={pointerUp}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onPointerLeave={() => setTip(null)}
            onDoubleClick={reset}
            onKeyDown={keyboard}
            onBlur={() => {
              drag.current = null;
              setTip(null);
            }}
          >
            Xem bảng số liệu D, W, M bên cạnh.
          </canvas>

          {tip && (
            <div
              className="tc-canvas-tip"
              style={{ left: tip.x, top: tip.y }}
              aria-hidden="true"
            >
              {tip.text}
            </div>
          )}

          {!available && (
            <p className="tc-canvas-fallback" role="status">
              Trình duyệt chưa hỗ trợ Canvas 2D. Bảng số liệu vẫn sử dụng được.
            </p>
          )}
        </div>

        <div className="tc-space-data">
          <div className="tc-table-wrap">
            <table id={tableId} data-testid="time-space-table">
              <caption>Bảng số liệu mô phỏng 3D</caption>

              <thead>
                <tr>
                  <th scope="col">Khung</th>
                  <th scope="col">Nến</th>
                  <th scope="col">Giá</th>
                  <th scope="col">Chỉ số</th>
                  <th scope="col">Stage</th>
                  <th scope="col">Tuổi</th>
                </tr>
              </thead>

              <tbody>
                {space.rows.map(row => {
                  const last = row.bars[row.bars.length - 1];
                  const stage = model.stage[row.frame];

                  return (
                    <tr key={row.frame}>
                      <th scope="row">
                        <span
                          className="tc-swatch"
                          style={{ background: FRAME_COLOR[row.frame] }}
                          aria-hidden="true"
                        />
                        {row.frame}
                      </th>

                      <td>{row.bars.length}</td>
                      <td title={last?.date}>{number(last?.close)}</td>
                      <td>{number(row.values[row.values.length - 1])}</td>
                      <td title={stage.stage.reason}>
                        {stage.stage.value ?? "—"}
                      </td>
                      <td title={stage.age.reason}>
                        {number(stage.age.value)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <dl className="tc-compact-list">
            <div>
              <dt>Giá gốc bằng 100</dt>
              <dd>{space.first.date}</dd>
            </div>
            <div>
              <dt>{context.replay ? "Ngày hồi phát" : "Hôm nay"}</dt>
              <dd>{context.today}</dd>
            </div>
            <div>
              <dt>Nến đóng cuối</dt>
              <dd>{context.dataThrough ?? "—"}</dd>
            </div>
            <div>
              <dt>Nhịp D</dt>
              <dd>{number(model.structure.D.minor.age.value)} phiên</dd>
            </div>
            <div>
              <dt>Nhịp W</dt>
              <dd>{number(model.structure.W.minor.age.value)} tuần</dd>
            </div>
            <div>
              <dt>Mốc lịch trong cảnh</dt>
              <dd>{space.events.length}</dd>
            </div>
          </dl>

          <div className="tc-legend" aria-label="Chú giải Stage">
            {(Object.keys(STAGE_COLOR) as Array<keyof typeof STAGE_COLOR>)
              .map(stage => (
                <span key={stage}>
                  <i
                    className="tc-swatch"
                    style={{ background: STAGE_COLOR[stage] }}
                    aria-hidden="true"
                  />
                  {stage}
                </span>
              ))}
          </div>

          <p className="tc-muted">
            Dải trắng là tuổi nhịp. Cột vàng là sự kiện.
            Nét đứt ở cột vàng là ngày dự kiến.
          </p>
        </div>
      </div>

      <figcaption id={helpId} className="tc-muted">
        Kéo để xoay. Chọn hình rồi cuộn để thu phóng.
        Dùng phím mũi tên, +, − và Home để điều khiển.
        Escape trả cuộn cho trang. X tính theo ngày lịch.
        Y dùng chung giá gốc của khung D. Z tách D/W/M.
        Đường giá chỉ nối các nến đã hoàn tất.
        {reduced && " Đã giảm chuyển động."}
      </figcaption>
    </figure>
  );
}

/** T-077: có chuỗi v2 thì thêm bộ chọn chế độ (giá D/W/M · nhịp cùng pha · tháng × năm); không thì đúng cảnh T-075. */
export default function TimeSpace3D({ model }: Props) {
  if (!hasV2(model)) return <PriceTimeSpace model={model} />;

  return (
    <TimeSpaceLayers
      model={model}
      priceScene={<PriceTimeSpace model={model} />}
    />
  );
}
