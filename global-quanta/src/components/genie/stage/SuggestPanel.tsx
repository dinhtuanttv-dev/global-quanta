// T-129 (phương án B PR B6): đề xuất chờ duyệt và công tắc từng loại tin, trong Hộp thư của AI Thần đèn.
// AI chỉ hỏi ("Thêm DGC vào danh sách theo dõi?"). Bấm Đồng ý thì CHÍNH giao diện thêm mã vào ★ danh sách đang chọn (đồng bộ sẵn có),
// rồi báo Gateway đánh dấu đã đồng ý. Bấm Bỏ thì Gateway không hỏi lại mã đó 30 ngày. Không bấm thì không có gì xảy ra.
import { useEffect, useState } from "react";
import { decideSuggest, getSuggest, setBrainPrefs, type BrainPref, type Suggestion } from "../../../lib/obsidian/brainSuggestApi";
import { watchlistActions, watchlistStore } from "../../../hooks/useWatchlists";
import { RichAnswer } from "./RichAnswer";

const GROUP_VI: Record<BrainPref["group"], string> = { "ban-tin": "Bản tin", "theo-doi": "Luật theo dõi", "de-xuat": "Đề xuất" };
const msg = (e: unknown, d: string) => (e instanceof Error ? e.message : d);

export function SuggestPanel({ onTicker }: { onTicker: (ticker: string) => void }) {
  const [items, setItems] = useState<Suggestion[]>([]);
  const [prefs, setPrefs] = useState<BrainPref[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    getSuggest().then((d) => { if (alive) { setItems(d.items.filter((x) => x.status === "pending")); setPrefs(d.prefs); } })
      .catch((e: unknown) => { if (alive) setNote(msg(e, "Không đọc được đề xuất.")); });
    return () => { alive = false; };
  }, []);

  async function decide(x: Suggestion, decision: "approved" | "dismissed") {
    setBusy(x.id); setNote(null);
    try {
      if (decision === "approved") {
        const s = watchlistStore.get(), list = s.lists.find((l) => l.id === s.activeId);
        if (!list?.tickers.includes(x.ticker) && watchlistActions.add([x.ticker]) === 0) { setNote(`Danh sách "${list?.name ?? ""}" đã đủ mã, chưa thêm được ${x.ticker}.`); return; }
        await decideSuggest(x.id, "approved");
        setNote(`Đã thêm ${x.ticker} vào danh sách "${list?.name ?? ""}".`);
      } else {
        await decideSuggest(x.id, "dismissed");
        setNote(`Đã bỏ. Tôi sẽ không hỏi lại về ${x.ticker} trong 30 ngày.`);
      }
      setItems((xs) => xs.filter((i) => i.id !== x.id));
    } catch (e) { setNote(msg(e, "Không lưu được.")); }
    finally { setBusy(null); }
  }

  async function toggle(p: BrainPref) {
    setBusy(p.key);
    try { setPrefs((await setBrainPrefs({ [p.key]: !p.on })).prefs); } catch (e) { setNote(msg(e, "Không lưu được công tắc.")); }
    finally { setBusy(null); }
  }

  const groups = (["ban-tin", "theo-doi", "de-xuat"] as const).map((g) => ({ g, ps: prefs.filter((p) => p.group === g) })).filter((x) => x.ps.length);
  return (
    <div className="gn-suggest" data-testid="genie-suggest">
      {items.map((x) => (
        <article key={x.id} className="gn-inbox-item" data-kind="suggest" data-testid="genie-suggest-item">
          <header className="gn-meta"><b>{x.questionVi}</b><span>Chờ bạn duyệt</span></header>
          <RichAnswer text={x.reasonVi} onTicker={onTicker} />
          <div className="gn-suggest-act">
            <button type="button" className="genie-btn" disabled={busy === x.id} onClick={() => void decide(x, "approved")} data-testid="genie-suggest-yes">Đồng ý</button>
            <button type="button" className="genie-btn" disabled={busy === x.id} onClick={() => void decide(x, "dismissed")} data-testid="genie-suggest-no">Bỏ</button>
          </div>
        </article>
      ))}
      {note && <p className="gn-a" data-testid="genie-suggest-note">{note}</p>}
      {!!groups.length && (
        <details className="gn-prefs" data-testid="genie-prefs">
          <summary>Loại tin bạn nhận</summary>
          {groups.map(({ g, ps }) => (
            <fieldset key={g}><legend>{GROUP_VI[g]}</legend>
              {ps.map((p) => (
                <label key={p.key}><input type="checkbox" checked={p.on} disabled={busy === p.key} onChange={() => void toggle(p)} data-testid={`genie-pref-${p.key}`} /> {p.labelVi}</label>
              ))}
            </fieldset>
          ))}
        </details>
      )}
    </div>
  );
}
