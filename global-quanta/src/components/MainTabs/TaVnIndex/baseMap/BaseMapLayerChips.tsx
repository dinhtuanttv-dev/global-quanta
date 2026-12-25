// Hàng nút bật / tắt từng lớp của "Nền giá". Số trong vòng tròn khớp chú giải 1–8; lớp không vẽ ở khung đang xem vẫn bấm được, ghi rõ trong tooltip.
import { BM_LAYERS, bmLayerDrawn, type BmLayerKey, type BmLayers } from "../../../../lib/ta-command-center/chart/baseMapScene";
import type { Timeframe } from "../../../../lib/ta-command-center/TimeframeController";
import "./baseMap.css";

export interface BaseMapLayerChipsProps { layers: BmLayers; timeframe: Timeframe; onToggle: (key: BmLayerKey, on: boolean) => void }
export default function BaseMapLayerChips({ layers, timeframe, onToggle }: BaseMapLayerChipsProps) {
  return (
    <div className="bm-chips" role="group" aria-label="Lớp vẽ của Nền giá" data-testid="bm-chips">
      {BM_LAYERS.map((l) => {
        const drawn = bmLayerDrawn(l.key, timeframe);
        return (
          <button key={l.key} type="button" className="bm-chip" aria-pressed={layers[l.key]} data-bm-layer={l.key} data-drawn={drawn} title={drawn ? l.hint : `${l.hint}. Không vẽ ở khung đang xem.`} onClick={() => onToggle(l.key, !layers[l.key])}>
            {l.number != null ? <span className="bm-num" aria-hidden="true">{l.number}</span> : null}{l.label}
          </button>
        );
      })}
    </div>
  );
}
