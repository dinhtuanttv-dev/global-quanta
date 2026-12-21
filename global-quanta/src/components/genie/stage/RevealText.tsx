// T-106: chữ hiện dần cho câu trả lời bậc D (từng cụm từ, khoảng 1,5 giây). Giảm chuyển động → hiện ngay. Trình đọc màn hình luôn nhận đủ câu.
import { useEffect, useState } from "react";

export const REVEAL = Object.freeze({ totalMs: 1500, stepMs: 40 });

export function RevealText({ text, reduced = false, className }: { text: string; reduced?: boolean; className?: string }) {
  const words = text.split(/(\s+)/);
  const [shown, setShown] = useState(reduced ? words.length : 0);
  useEffect(() => {
    if (reduced) { setShown(words.length); return; }
    setShown(0);
    const per = Math.max(1, Math.ceil(words.length / (REVEAL.totalMs / REVEAL.stepMs)));
    const id = setInterval(() => setShown((n) => { const next = Math.min(words.length, n + per); if (next >= words.length) clearInterval(id); return next; }), REVEAL.stepMs);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, reduced]);
  return (
    <p className={className} data-testid="genie-reveal" data-done={shown >= words.length ? "true" : "false"}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>{words.slice(0, shown).join("")}</span>
    </p>
  );
}
