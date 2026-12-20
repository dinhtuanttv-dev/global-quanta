
import {
  useId,
  useMemo,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import type { SwingPath } from "../../../../lib/time-center";

import {
  MonthNumberTable,
  monthMatrix,
  type MonthMatrix,
} from "./SeasonHeatmap";

import {
  EmptyRow,
  SmallTable,
  dateVi,
  num,
  pct,
  type V2Model,
} from "./TimeV2Shared";

type Mode = "price" | "swings" | "season";

interface Camera {
  yaw: number;
  pitch: number;
  zoom: number;
}

interface Point {
  x: number;
  y: number;
  z: number;
}

const HOME: Camera = {
  yaw: -0.38,
  pitch: 0.42,
  zoom: 1,
};

const clampValue = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));

function projector(camera: Camera) {
  const cy = Math.cos(camera.yaw);
  const sy = Math.sin(camera.yaw);
  const cp = Math.cos(camera.pitch);
  const sp = Math.sin(camera.pitch);

  return ({ x, y, z }: Point) => {
    const horizontal = x * cy - z * sy;
    const depth = x * sy + z * cy;

    const vertical = y * cp - depth * sp;
    const distance = y * sp + depth * cp;

    return {
      x: 360 + horizontal * 210 * camera.zoom,
      y: 190 - vertical * 135 * camera.zoom,
      depth: distance,
    };
  };
}

function makeCurrentPath(model: V2Model): SwingPath | null {
  const swing = model.structure.D.minor;
  const from = swing.pivotDate.value;
  const knownAt = swing.confirmedDate.value;

  if (!from || !knownAt || swing.age.value === null) return null;

  const bars = model.context.closedDaily;
  const start = bars.findIndex(bar => bar.date === from);

  if (start < 0 || bars[start].close <= 0) return null;

  const initial = bars[start].close;

  return {
    from,
    to: bars[bars.length - 1].date,
    knownAt,
    duration: bars.length - start - 1,
    values: bars.slice(start).map(bar => bar.close / initial - 1),
  };
}

function BaseGrid({ camera }: { camera: Camera }) {
  const project = projector(camera);

  const line = (from: Point, to: Point, key: string) => {
    const a = project(from);
    const b = project(to);

    return (
      <line
        key={key}
        x1={a.x}
        x2={b.x}
        y1={a.y}
        y2={b.y}
        className="tv2-guide"
      />
    );
  };

  return (
    <g aria-hidden="true">
      {Array.from({ length: 7 }, (_, i) => {
        const value = -1 + i / 3;

        return (
          <g key={i}>
            {line(
              { x: value, y: 0, z: -1 },
              { x: value, y: 0, z: 1 },
              `x-${i}`,
            )}

            {line(
              { x: -1, y: 0, z: value },
              { x: 1, y: 0, z: value },
              `z-${i}`,
            )}
          </g>
        );
      })}
    </g>
  );
}

function SwingScene({
  paths,
  current,
  camera,
  selected,
  onSelect,
}: {
  paths: readonly SwingPath[];
  current: SwingPath | null;
  camera: Camera;
  selected: number;
  onSelect: (index: number) => void;
}) {
  const project = projector(camera);
  const all = current ? [...paths, current] : [...paths];

  const maxAge = Math.max(1, ...all.map(path => path.duration));

  let maximum = 0.001;

  for (const path of all) {
    for (const value of path.values) {
      maximum = Math.max(maximum, Math.abs(value));
    }
  }

  const lines = all.map((path, index) => {
    const active = current !== null && index === all.length - 1;
    const z = active ? 1 : -1 + 1.8 * index / Math.max(paths.length - 1, 1);

    const points = path.values.map((value, age) =>
      project({
        x: -1 + 2 * age / maxAge,
        y: 0.82 * value / maximum,
        z,
      }),
    );

    return {
      path,
      index,
      active,
      points,
      depth: project({ x: 0, y: 0, z }).depth,
    };
  });

  lines.sort((a, b) =>
    Number(a.active) - Number(b.active) ||
    a.depth - b.depth,
  );

  return (
    <>
      <BaseGrid camera={camera} />

      {lines.map(({ path, points, index, active }) => {
        const last = points[points.length - 1];

        if (!last) return null;

        const highlighted = active || index === selected;

        return (
          <g
            key={`${path.from}-${index}`}
            onMouseEnter={() => onSelect(index)}
            onClick={() => onSelect(index)}
            className="tv2-scene-item"
          >
            <title>
              {active ? "Hiện tại" : dateVi(path.from)}
              {" · "}{path.duration} nến
              {" · "}{pct(path.values[path.values.length - 1])}
            </title>

            <polyline
              fill="none"
              points={points.map(point => `${point.x},${point.y}`).join(" ")}
              stroke={
                active
                  ? "var(--q-warn)"
                  : highlighted
                    ? "var(--q-text)"
                    : "var(--tc-accent)"
              }
              strokeWidth={active ? 3 : highlighted ? 2.5 : 1.5}
              opacity={highlighted ? 1 : 0.55}
              vectorEffect="non-scaling-stroke"
            />

            <circle
              cx={last.x}
              cy={last.y}
              r={active ? 4 : 2.5}
              fill={active ? "var(--q-warn)" : "var(--q-text-2)"}
            />
          </g>
        );
      })}
    </>
  );
}

function SeasonScene({
  matrix,
  camera,
  selected,
  onSelect,
}: {
  matrix: MonthMatrix;
  camera: Camera;
  selected: number;
  onSelect: (index: number) => void;
}) {
  const project = projector(camera);

  const pointAt = (row: number, column: number) => {
    const value = matrix.rows[row]?.[column];

    if (value == null) return null;

    return project({
      x: -1 + 2 * column / 11,
      y: 0.85 * value / matrix.maxAbs,
      z: -1 + 2 * row / Math.max(1, matrix.rows.length - 1),
    });
  };

  const surfaces: {
    key: string;
    points: string;
    depth: number;
    magnitude: number;
  }[] = [];

  for (let r = 0; r < matrix.rows.length - 1; r++) {
    for (let c = 0; c < 11; c++) {
      const a = pointAt(r, c);
      const b = pointAt(r, c + 1);
      const d = pointAt(r + 1, c);
      const e = pointAt(r + 1, c + 1);

      // Chừa lỗ tại quan sát thiếu.
      if (!a || !b || !d || !e) continue;

      const points = [a, b, e, d];

      const magnitude = [
        matrix.rows[r][c],
        matrix.rows[r][c + 1],
        matrix.rows[r + 1][c],
        matrix.rows[r + 1][c + 1],
      ].reduce<number>((sum, value) => sum + Math.abs(value ?? 0), 0);

      surfaces.push({
        key: `${r}-${c}`,
        points: points.map(p => `${p.x},${p.y}`).join(" "),
        depth: points.reduce((sum, p) => sum + p.depth, 0) / 4,
        magnitude: magnitude / (4 * matrix.maxAbs),
      });
    }
  }

  surfaces.sort((a, b) => a.depth - b.depth);

  return (
    <>
      <BaseGrid camera={camera} />

      {surfaces.map(surface => (
        <polygon
          key={surface.key}
          points={surface.points}
          fill="var(--tc-accent)"
          fillOpacity={0.12 + 0.5 * surface.magnitude}
          stroke="var(--q-line-3)"
          strokeWidth={0.7}
        />
      ))}

      {matrix.rows.map((row, r) =>
        row.map((value, c) => {
          const point = pointAt(r, c);

          if (!point || value === null) return null;

          const index = r * 12 + c;

          return (
            <circle
              key={`${r}-${c}`}
              cx={point.x}
              cy={point.y}
              r={index === selected ? 4.5 : 2.5}
              fill={
                index === selected
                  ? "var(--q-warn)"
                  : "var(--q-text-2)"
              }
              className="tv2-scene-item"
              onClick={() => onSelect(index)}
              onMouseEnter={() => onSelect(index)}
            >
              <title>
                Tháng {c + 1}/{matrix.years[r]} · {pct(value, 2)}
              </title>
            </circle>
          );
        }),
      )}
    </>
  );
}

function SwingNumberTable({
  paths,
  current,
}: {
  paths: readonly SwingPath[];
  current: SwingPath | null;
}) {
  const rows = current ? [...paths, current] : [...paths];

  return (
    <>
      <SmallTable
        caption="Nhịp cùng pha theo tuổi nến"
        testId="time-v2-space-swings-table"
        headings={[
          "Nhịp",
          "Từ",
          "Đến",
          "Xác nhận",
          "Độ dài",
          "Lợi suất cuối",
        ]}
      >
        {rows.map((path, index) => (
          <tr key={`${path.from}-${index}`}>
            <th scope="row">
              {path === current ? "Hiện tại" : index + 1}
            </th>

            <td>{dateVi(path.from)}</td>
            <td>{dateVi(path.to)}</td>
            <td>{dateVi(path.knownAt)}</td>
            <td>{path.duration} nến</td>
            <td>{pct(path.values[path.values.length - 1], 2)}</td>
          </tr>
        ))}

        {!rows.length && (
          <EmptyRow columns={6}>
            Chưa có đường nhịp hợp lệ.
          </EmptyRow>
        )}
      </SmallTable>

      {rows.length > 0 && (
        <details className="tc-details">
          <summary>Lợi suất tại từng tuổi nến</summary>

          <SmallTable
            caption="Dữ liệu đường nhịp theo tuổi"
            headings={["Nhịp", "Tuổi", "Lợi suất từ cực trị"]}
          >
            {rows.flatMap((path, index) =>
              path.values.map((value, age) => (
                <tr key={`${index}-${age}`}>
                  <th scope="row">
                    {path === current ? "Hiện tại" : dateVi(path.from)}
                  </th>

                  <td>{age}</td>
                  <td>{pct(value, 2)}</td>
                </tr>
              )),
            )}
          </SmallTable>
        </details>
      )}
    </>
  );
}

export default function TimeSpaceLayers({
  model,
  priceScene,
}: {
  model: V2Model;
  priceScene: ReactNode;
}) {
  const helpId = useId();
  const [mode, setMode] = useState<Mode>("price");
  const [camera, setCamera] = useState<Camera>(HOME);
  const [selected, setSelected] = useState(0);

  const allPaths = model.v2.swings.D.minor.paths;

  // Giới hạn hình học để tránh mặt 3D quá dày.
  // Histogram và bảng B vẫn sử dụng toàn bộ mẫu.
  const paths = useMemo(() => allPaths.slice(-24), [allPaths]);

  const current = useMemo(
    () => makeCurrentPath(model),
    [
      model.context.closedDaily,
      model.structure.D.minor,
    ],
  );

  const matrix = useMemo(
    () => monthMatrix(model.v2.season.observations),
    [model.v2.season.observations],
  );

  const hasSeason = model.v2.longHistory.used && matrix.rows.length > 0;

  const actualMode = mode === "season" && !hasSeason ? "price" : mode;

  const modes: readonly [Mode, string][] = [
    ["price", "Giá D/W/M"],
    ["swings", "Nhịp cùng pha"],
    ["season", "Tháng × năm"],
  ];

  const changeMode = (next: Mode) => {
    setMode(next);
    setSelected(0);
    setCamera(HOME);
  };

  const moveCamera = (yaw: number, pitch: number, zoom = 1) => {
    setCamera(previous => ({
      yaw: clampValue(previous.yaw + yaw, -1.2, 1.2),
      pitch: clampValue(previous.pitch + pitch, -0.85, 0.85),
      zoom: clampValue(previous.zoom * zoom, 0.65, 1.35),
    }));
  };

  const count = actualMode === "swings"
    ? paths.length + Number(Boolean(current))
    : matrix.rows.length * 12;

  const active = Math.max(0, Math.min(selected, count - 1));

  const keyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    switch (event.key) {
      case "ArrowLeft":
        moveCamera(-0.12, 0);
        break;

      case "ArrowRight":
        moveCamera(0.12, 0);
        break;

      case "ArrowUp":
        moveCamera(0, 0.10);
        break;

      case "ArrowDown":
        moveCamera(0, -0.10);
        break;

      case "+":
      case "=":
        moveCamera(0, 0, 1.1);
        break;

      case "-":
        moveCamera(0, 0, 1 / 1.1);
        break;

      case "Home":
        setCamera(HOME);
        break;

      case "PageUp":
        setSelected(Math.max(0, active - 1));
        break;

      case "PageDown":
        setSelected(Math.min(Math.max(count - 1, 0), active + 1));
        break;

      default:
        return;
    }

    event.preventDefault();
  };

  const selectedPath = active < paths.length ? paths[active] : current;
  const selectedYear = Math.floor(active / 12);
  const selectedMonth = active % 12;

  const readout = actualMode === "swings"
    ? selectedPath
      ? `${selectedPath === current ? "Hiện tại" : dateVi(selectedPath.from)} · ` +
        `${selectedPath.duration} nến · ` +
        `${pct(selectedPath.values[selectedPath.values.length - 1], 2)}`
      : "Chưa có nhịp phù hợp"
    : matrix.years[selectedYear] !== undefined
      ? `Tháng ${selectedMonth + 1}/${matrix.years[selectedYear]} · ` +
        pct(matrix.rows[selectedYear][selectedMonth], 2)
      : "Chưa có quan sát";

  return (
    <section
      className="tv2-space"
      aria-label="Không gian thời gian ba chiều"
      data-testid="time-v2-space"
    >
      <div className="tv2-toolbar">
        <h4>Không gian thời gian</h4>

        <div
          role="group"
          aria-label="Chế độ không gian thời gian"
          className="tv2-controls"
        >
          {modes.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={actualMode === key}
              disabled={key === "season" && !hasSeason}
              onClick={() => changeMode(key)}
              title={
                key === "season" && !hasSeason
                  ? "Cần chuỗi dài đã đối chiếu và lợi suất tháng hợp lệ"
                  : label
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {actualMode === "price" ? priceScene : (
        <>
          <div className="tv2-axes">
            {actualMode === "swings" ? (
              <>
                <span>X · Tuổi nến D</span>
                <span>Y · Lợi suất từ cực trị</span>
                <span>Z · Nhịp lịch sử cùng hướng</span>
              </>
            ) : (
              <>
                <span>X · Tháng 1–12</span>
                <span>Y · Lợi suất tháng</span>
                <span>Z · Năm</span>
              </>
            )}
          </div>

          {actualMode === "swings" && (
            <p className="tc-muted">
              Hiện {paths.length}/{allPaths.length} nhịp tham chiếu gần nhất.
              Nhịp hiện tại được đánh dấu bằng nét đậm màu cảnh báo.
            </p>
          )}

          <div className="tv2-controls" role="group" aria-label="Góc nhìn 3D">
            <button type="button" onClick={() => moveCamera(-0.12, 0)}>
              Xoay trái
            </button>

            <button type="button" onClick={() => moveCamera(0.12, 0)}>
              Xoay phải
            </button>

            <button type="button" onClick={() => moveCamera(0, 0.10)}>
              Nâng góc
            </button>

            <button type="button" onClick={() => moveCamera(0, -0.10)}>
              Hạ góc
            </button>

            <button
              type="button"
              disabled={camera.zoom <= 0.65}
              onClick={() => moveCamera(0, 0, 1 / 1.1)}
            >
              Thu nhỏ
            </button>

            <button
              type="button"
              disabled={camera.zoom >= 1.35}
              onClick={() => moveCamera(0, 0, 1.1)}
            >
              Phóng to
            </button>

            <button type="button" onClick={() => setCamera(HOME)}>
              Đặt lại
            </button>
          </div>

          {count > 0 ? (
            <svg
              className="tv2-scene"
              viewBox="0 0 720 380"
              tabIndex={0}
              role="group"
              aria-label={
                actualMode === "swings"
                  ? "Không gian nhịp lịch sử cùng pha"
                  : "Mặt mùa vụ tháng theo năm"
              }
              aria-describedby={helpId}
              onKeyDown={keyDown}
              data-testid="time-v2-projection"
            >
              {actualMode === "swings" ? (
                <SwingScene
                  paths={paths}
                  current={current}
                  camera={camera}
                  selected={active}
                  onSelect={setSelected}
                />
              ) : (
                <SeasonScene
                  matrix={matrix}
                  camera={camera}
                  selected={active}
                  onSelect={setSelected}
                />
              )}
            </svg>
          ) : (
            <p className="tc-empty">
              Chưa có nhịp cùng pha đủ điều kiện hiển thị.
            </p>
          )}

          <p id={helpId} className="tc-muted">
            Dùng phím mũi tên để xoay, +/− để thu phóng, Home để đặt lại,
            Page Up và Page Down để đọc lần lượt dữ liệu.
          </p>

          <output aria-live="polite" className="tv2-readout">
            {readout}
          </output>

          {actualMode === "swings" ? (
            <SwingNumberTable paths={paths} current={current} />
          ) : (
            <MonthNumberTable
              matrix={matrix}
              caption="Số liệu mặt mùa vụ tháng × năm"
            />
          )}
        </>
      )}
    </section>
  );
}
