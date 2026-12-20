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
