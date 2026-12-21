// T-110: Đúng / Sai dưới câu trả lời bậc D. Sai mở ô ghi chú ngắn (tuỳ chọn) trước khi gửi. Gửi xong hiện "Đã ghi: …"; lỗi hiện đúng lời Gateway.
import { useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { sendFeedback } from "../../../lib/obsidian/brainHarvestApi";

type State = { kind: "idle" } | { kind: "note" } | { kind: "sending" } | { kind: "done"; verdict: "dung" | "sai" } | { kind: "error"; message: string };
const VI = { dung: "Đúng", sai: "Sai" } as const;

export function FeedbackButtons({ answerId, send = sendFeedback }: { answerId: string; send?: typeof sendFeedback }) {
  const [st, setSt] = useState<State>({ kind: "idle" });
  const [note, setNote] = useState("");
  const go = async (verdict: "dung" | "sai") => {
    setSt({ kind: "sending" });
    try { await send(answerId, verdict, verdict === "sai" ? note.trim() || undefined : undefined); setSt({ kind: "done", verdict }); }
    catch (e) { setSt({ kind: "error", message: e instanceof Error ? e.message : "Không gửi được." }); }
  };
  if (st.kind === "done") return <p className="gn-harvest" role="status" data-testid="genie-feedback-done">Đã ghi: {VI[st.verdict]}. Cảm ơn bạn.</p>;
  return (
    <div className="gn-harvest" data-testid="genie-feedback">
      <span>Câu này:</span>
      <button type="button" className="genie-btn" disabled={st.kind === "sending"} onClick={() => go("dung")} data-testid="genie-feedback-ok"><ThumbsUp size={14} aria-hidden /> Đúng</button>
      <button type="button" className="genie-btn" disabled={st.kind === "sending"} aria-expanded={st.kind === "note"} onClick={() => setSt({ kind: "note" })} data-testid="genie-feedback-bad"><ThumbsDown size={14} aria-hidden /> Sai</button>
      {st.kind === "note" && (
        <>
          <label className="sr-only" htmlFor={`fb-${answerId}`}>Sai ở đâu (tuỳ chọn)</label>
          <input id={`fb-${answerId}`} className="gn-fb-note" maxLength={300} placeholder="Sai ở đâu (tuỳ chọn)" value={note} onChange={(e) => setNote(e.target.value)} data-testid="genie-feedback-note" />
          <button type="button" className="genie-btn" onClick={() => go("sai")} data-testid="genie-feedback-send">Gửi</button>
        </>
      )}
      {st.kind === "error" && <span role="alert" data-testid="genie-feedback-error">{st.message}</span>}
    </div>
  );
}
