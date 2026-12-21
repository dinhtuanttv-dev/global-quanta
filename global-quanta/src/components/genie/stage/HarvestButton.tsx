// T-109: "Lưu vào Thu hoạch" dưới câu trả lời bậc D. Lưu xong hiện đường dẫn ghi chú và nút mở trong Obsidian; lỗi hiện đúng lời Gateway.
import { useState } from "react";
import { BookmarkPlus, ExternalLink } from "lucide-react";
import { saveHarvest } from "../../../lib/obsidian/brainHarvestApi";
import { obsidianUrl, readVault } from "../core/sources";

type State = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; path: string } | { kind: "error"; message: string };

export function HarvestButton({ answerId, save = saveHarvest }: { answerId: string; save?: typeof saveHarvest }) {
  const [st, setSt] = useState<State>({ kind: "idle" });
  if (st.kind === "saved") {
    const href = obsidianUrl(readVault(), st.path);
    return (
      <p className="gn-harvest" role="status" data-testid="genie-harvest-saved">
        Đã lưu vào Thu hoạch: {st.path}
        {href && <a className="genie-btn gn-src-open" href={href} data-testid="genie-harvest-open">Mở trong Obsidian <ExternalLink size={12} aria-hidden /></a>}
      </p>
    );
  }
  return (
    <p className="gn-harvest">
      <button type="button" className="genie-btn" disabled={st.kind === "saving"} data-testid="genie-harvest"
        onClick={async () => {
          setSt({ kind: "saving" });
          try { setSt({ kind: "saved", path: (await save(answerId)).path }); }
          catch (e) { setSt({ kind: "error", message: e instanceof Error ? e.message : "Không lưu được." }); }
        }}>
        <BookmarkPlus size={14} aria-hidden /> {st.kind === "saving" ? "Đang lưu…" : "Lưu vào Thu hoạch"}
      </button>
      {st.kind === "error" && <span role="alert" data-testid="genie-harvest-error"> {st.message}</span>}
    </p>
  );
}
