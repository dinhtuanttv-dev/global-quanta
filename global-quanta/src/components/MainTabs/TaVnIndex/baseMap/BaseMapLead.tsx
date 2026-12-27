// Phần đứng đầu bảng Nền giá (T-258): danh sách mã đang có bước, thẻ Bước, "Của bạn". Đang giữ mã thì "Của bạn" đứng trên.
import type { StepsDoc } from "../../../../lib/quant-core/base-map/steps";
import type { Venue } from "../../../../lib/price-action/market";
import BaseMapMine from "./BaseMapMine";
import { StepCard, StepList, type StepListState } from "./BaseMapSteps";
import type { MineInput } from "./mineCalc";
import type { Mine } from "./mineStore";
import type { BaseMapDoc } from "../../../../lib/quant-core/base-map/types";

export interface BaseMapLeadProps {
  ticker: string; doc: StepsDoc; i: number; venue: Venue | null; marks: boolean | null; onMarks: (on: boolean) => void;
  /** null = đang phát lại: phần tiền và danh sách chỉ đúng ở hiện tại. */ input: MineInput | null; mine: Mine; onMine: (next: Mine) => void; held: boolean; today: string;
  /** Nền giá khung Ngày, chỉ bố cục mới dùng. */ base?: BaseMapDoc | null; /** Hạn sống và sổ đời nền (cờ mtfBaseLife). */ life?: boolean; /** Cuộc đua hai mốc và đồng hồ T+2 (cờ mtfBaseExit). */ exit?: boolean; list: StepListState; onPick?: (ticker: string) => void;
}
export default function BaseMapLead({ ticker, doc, i, venue, marks, onMarks, input, mine, onMine, held, today, list, onPick }: BaseMapLeadProps) {
  const card = <StepCard key="step" doc={doc} i={i} venue={venue} marks={marks} onMarks={onMarks} />;
  const money = input ? <BaseMapMine key={`mine-${ticker}`} a={input} mine={mine} onMine={onMine} today={today} /> : <p key="mine" className="bm-dim">Đang phát lại: phần Của bạn chỉ chạy ở hiện tại.</p>;
  return (
    <div className="bm-lead" data-testid="bm-lead">
      {input ? <StepList list={list} ticker={ticker} onPick={onPick} /> : null}
      {held && input ? [money, card] : [card, money]}
    </div>
  );
}
