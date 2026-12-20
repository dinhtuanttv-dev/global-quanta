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
