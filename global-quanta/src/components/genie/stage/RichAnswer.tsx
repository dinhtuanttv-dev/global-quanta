// T-122 (phương án A PR A5): câu trả lời bậc D dạng kết luận + danh sách ý, mã cổ phiếu bấm được (mở mã ở Siêu Quét như thẻ điều ước).
// Chỉ khi bật brainAssistUi; tắt → ChatThread dùng RevealText như trước. Trình đọc màn hình đọc đủ chữ (nút mã có nhãn).
import { Fragment } from "react";
import { answerBlocks, tickerParts } from "../core/richText";

function Line({ text, onTicker }: { text: string; onTicker: (t: string) => void }) {
  return <>{tickerParts(text).map((p, i) => ("ticker" in p
    ? <button key={i} type="button" className="genie-btn gn-tk" onClick={() => onTicker(p.ticker)} aria-label={`Mở mã ${p.ticker}`} data-testid="genie-answer-ticker">{p.ticker}</button>
    : <Fragment key={i}>{p.text}</Fragment>))}</>;
}

export function RichAnswer({ text, onTicker }: { text: string; onTicker: (ticker: string) => void }) {
  const b = answerBlocks(text);
  return (
    <div className="gn-a-text gn-rich" data-testid="genie-rich">
      <p><Line text={b.lead} onTicker={onTicker} /></p>
      {b.items.length > 0 && <ul className="gn-rich-list">{b.items.map((l, i) => <li key={i}><Line text={l} onTicker={onTicker} /></li>)}</ul>}
    </div>
  );
}
