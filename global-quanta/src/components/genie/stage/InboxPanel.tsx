// T-126 (phương án B PR B3): Hộp thư của AI Thần đèn — bản tin theo lịch và sự kiện theo dõi (mới nhất trước). Mở hộp thư → đánh dấu đã đọc.
// Mã cổ phiếu bấm được (mở mã như thẻ điều ước). Chỉ khi bật brainInbox (Gateway bật bản tin hoặc luật theo dõi) và người dùng là chủ dự án.
import { useEffect, useState } from "react";
import { getInbox, markInboxRead, type InboxItem } from "../../../lib/obsidian/brainInboxApi";
import { RichAnswer } from "./RichAnswer";
import { SuggestPanel } from "./SuggestPanel";

const when = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); };

export function InboxPanel({ onTicker, onRead, suggest = false }: { onTicker: (ticker: string) => void; onRead?: (unread: number) => void; suggest?: boolean }) {
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    getInbox().then(async (d) => {
      if (!alive) return;
      setItems(d.items); setError(null);
      if (d.unread > 0) { await markInboxRead("all").catch(() => null); onRead?.(0); }
    }).catch((e: unknown) => { if (alive) setError(e instanceof Error ? e.message : "Không đọc được hộp thư."); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <section className="gn-inbox" aria-label="Hộp thư AI Thần đèn" data-testid="genie-inbox">
      {suggest && <SuggestPanel onTicker={onTicker} />}
      {error && <p className="gn-a" data-testid="genie-inbox-error">{error}</p>}
      {!error && !items && <p className="gn-a gn-wait">Đang mở hộp thư…</p>}
      {items && !items.length && <p className="gn-a" data-testid="genie-inbox-empty">Chưa có bản tin hay sự kiện nào.</p>}
      {items?.map((x) => (
        <article key={x.id} className="gn-inbox-item" data-kind={x.kind} data-unread={x.read ? undefined : "true"} data-testid="genie-inbox-item">
          <header className="gn-meta"><b>{x.titleVi}</b><span>{when(x.at)}</span>{!x.read && <span className="gn-inbox-new">Mới</span>}</header>
          <RichAnswer text={x.textVi} onTicker={onTicker} />
          {x.explainVi && <RichAnswer text={x.explainVi} onTicker={onTicker} />}
          {!!x.sources?.length && <p className="gn-src-meta">Nguồn: {x.sources.map((s) => `[${s.n}] ${s.labelVi}`).join(" · ")}</p>}
        </article>
      ))}
    </section>
  );
}
