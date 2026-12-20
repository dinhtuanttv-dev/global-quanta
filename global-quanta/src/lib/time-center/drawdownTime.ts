
import type { Bar } from "../quant-core/math";
import {
  type Distribution,
  type Field,
  type Quality,
} from "./types";
import { distributionV2, metric } from "./qualityV2";

export interface DrawdownEpisode {
  readonly peakDate: string;
  readonly peakClose: number;
  readonly troughDate: string;
  readonly troughClose: number;
  readonly recoveryDate: string | null;
  readonly through: string;
  readonly depth: number;
  readonly currentDepth: number;
  readonly underwaterSessions: number;
  readonly recoverySessions: number | null;
  readonly censored: boolean;
}

export interface DrawdownTime {
  readonly label: "Thời lượng hồi cứu";
  readonly completed: readonly DrawdownEpisode[];
  readonly current: DrawdownEpisode | null;
  readonly n: number;
  readonly censoredN: 0 | 1;
  readonly recoveryHistory: Distribution;
  readonly underwaterHistory: Distribution;
  readonly depthHistory: Distribution;
  readonly currentUnderwater: Field<number>;
  readonly currentDepth: Field<number>;
  readonly reason: string;
}

/**
 * Đỉnh là giá đóng cửa cao nhất đã biết.
 * Khi có hai đỉnh bằng nhau, dùng ngày chạm đỉnh gần nhất.
 *
 * [100, 90, 80, 100] có hai phiên dưới đỉnh.
 * Từ đỉnh đến phục hồi là ba khoảng phiên.
 *
 * Đơn vị là phiên có nến của mã. Nếu chuỗi thiếu phiên,
 * quality phản ánh hạn chế của số đếm.
 */
export function drawdownTime(
  bars: readonly Readonly<Bar>[],
  quality: Quality = "ok",
): DrawdownTime {
  const completed: DrawdownEpisode[] = [];

  let peak = -1;
  let trough = -1;
  let active = false;
  let lastIndex = -1;
  let invalid = false;
  let previousDate = "";

  function episode(end: number, recovered: boolean): DrawdownEpisode {
    const high = bars[peak];
    const low = bars[trough];
    const final = bars[end];

    return {
      peakDate: high.date,
      peakClose: high.close,
      troughDate: low.date,
      troughClose: low.close,
      recoveryDate: recovered ? final.date : null,
      through: final.date,
      depth: low.close / high.close - 1,
      currentDepth: recovered ? 0 : final.close / high.close - 1,
      underwaterSessions: end - peak - (recovered ? 1 : 0),
      recoverySessions: recovered ? end - peak : null,
      censored: !recovered,
    };
  }

  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];

    if (
      !Number.isFinite(b.close) ||
      b.close <= 0 ||
      b.date <= previousDate
    ) {
      // Không nối một đợt qua dữ liệu hỏng.
      invalid = true;
      peak = -1;
      trough = -1;
      active = false;
      continue;
    }

    previousDate = b.date;
    lastIndex = i;

    if (peak < 0) {
      peak = trough = i;
      continue;
    }

    if (b.close >= bars[peak].close) {
      if (active) completed.push(episode(i, true));

      peak = trough = i;
      active = false;
      continue;
    }

    active = true;

    if (b.close < bars[trough].close) trough = i;
  }

  const current = active && lastIndex >= 0
    ? episode(lastIndex, false)
    : null;

  const dataQuality: Quality = lastIndex < 0
    ? "na"
    : invalid || quality === "partial" ? "partial" : quality;

  const warning = dataQuality === "partial"
    ? "Độ phủ giá hoặc phiên chưa đầy đủ"
    : undefined;

  return {
    label: "Thời lượng hồi cứu",
    completed,
    current,
    n: completed.length,
    censoredN: current ? 1 : 0,
    recoveryHistory: distributionV2(
      completed.map(e => e.recoverySessions!),
      undefined,
      dataQuality,
      warning,
    ),
    underwaterHistory: distributionV2(
      completed.map(e => e.underwaterSessions),
      current?.underwaterSessions,
      dataQuality,
      warning,
    ),
    depthHistory: distributionV2(
      completed.map(e => e.depth),
      current?.depth,
      dataQuality,
      warning,
    ),
    currentUnderwater: metric<number>(
      lastIndex < 0 ? null : current?.underwaterSessions ?? 0,
      "Số phiên có nến dưới đỉnh tính đến ngày quan sát",
      dataQuality,
    ),
    currentDepth: metric<number>(
      lastIndex < 0 ? null : current?.currentDepth ?? 0,
      "Giá đóng cửa hiện tại chia đỉnh cũ trừ một",
      dataQuality,
    ),
    reason: "Chỉ dùng các đợt đã phục hồi cho phân bố thời lượng. Đợt hiện tại được kiểm duyệt phải",
  };
}
