// Nhật ký (J7): lệnh mua của bạn có trùng với tín hiệu Siêu quét trong 30 ngày trước đó không, và kết quả theo từng tín hiệu.
// Chỉ là đối chiếu mô tả: tín hiệu ghi trong sổ tín hiệu trước ngày mua (không tính tín hiệu cùng ngày). Không suy ra quan hệ nhân quả.
import { useState } from "react";
import { journalApi, journalErrorText, type SignalTags } from "../../../services/journalApi";
import { MIN_TRADES_FOR_RATES, groupStats, type Episode } from "../../../lib/quant-core/journal";
import { EVIDENCE_VI } from "../../../lib/quant-core/phaseCore/evidence";
import { fmtDateVi, fmtNum, fmtPct, fmtVnd } from "./useJournal";

const NONE = "Không có tín hiệu";

export default function JournalSignals({ episodes }: { episodes: Episode[] }) {
  const [tags, setTags] = useState<SignalTags | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const closed = episodes.filter((e) => e.status === "closed" && e.buyQty > 0);
  const bySetup = groupStats(episodes, (e) => [e.setup ?? "Chưa ghi thiết lập"]);

  const load = async () => {
    setBusy(true); setErr(null);
    try {
      const items = [...new Map(closed.slice(0, 500).map((e) => [`${e.ticker}|${e.entryDate}`, { ticker: e.ticker, buyDate: e.entryDate }])).values()];
      setTags(await journalApi.signals(items));
    } catch (e) { setErr(journalErrorText(e)); } finally { setBusy(false); }
  };

  const tagMap = new Map((tags?.items ?? []).map((t) => [`${t.ticker}|${t.buyDate}`, t]));
  const covered = (e: Episode) => tagMap.get(`${e.ticker}|${e.entryDate}`)?.covered ?? false;
  const bySignal = tags ? groupStats(closed.filter(covered), (e) => {
    const t = tagMap.get(`${e.ticker}|${e.entryDate}`);
    const ids = [...new Set((t?.signals ?? []).map((s) => s.signal))];
    return ids.length ? ids : [NONE];
  }) : [];
  const uncovered = tags ? closed.filter((e) => !covered(e)).length : 0;

  const Table = ({ rows, testId, head }: { rows: ReturnType<typeof groupStats>; testId: string; head: string }) => (
    <table className="w-full text-[12px] text-slate-300" data-testid={testId}>
      <thead><tr className="text-left text-[11px] text-slate-500"><th>{head}</th><th className="text-right">Số vòng</th><th className="text-right">Lãi lỗ</th><th className="text-right">Tỷ lệ thắng</th><th className="text-right">R TB</th></tr></thead>
      <tbody>
        {rows.map((g) => (
          <tr key={g.key} className="border-t border-white/5">
            <td className="py-1 pr-2 text-slate-100">{g.key}</td>
            <td className="pr-2 text-right font-mono">{g.n}</td>
            <td className="pr-2 text-right font-mono">{fmtVnd(g.totalPnl)}</td>
            <td className="pr-2 text-right font-mono">{g.enough ? fmtPct(g.winRate) : "—"}</td>
            <td className="text-right font-mono">{g.enough && g.avgR != null ? `${fmtNum(g.avgR)}R` : "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <div className="space-y-3" data-testid="journal-signals">
      <p className="text-[11px] text-slate-500">Mức bằng chứng: {EVIDENCE_VI.MO_TA}. Tỷ lệ thắng và R trung bình của một nhóm chỉ hiện khi nhóm đủ {MIN_TRADES_FOR_RATES} vòng.</p>
      <div className="overflow-x-auto rounded-lg border border-white/10 p-2">
        <p className="mb-1 text-[12px] font-semibold text-slate-200">Theo thiết lập bạn ghi</p>
        {bySetup.length ? <Table rows={bySetup} testId="journal-by-setup" head="Thiết lập" /> : <p className="text-[12px] text-slate-400">Chưa có vòng nào đóng.</p>}
      </div>
      <div className="overflow-x-auto rounded-lg border border-white/10 p-2">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] font-semibold text-slate-200">Theo tín hiệu Siêu quét trong 30 ngày trước ngày mua</p>
          <button type="button" className="min-h-[28px] rounded border border-white/15 px-2 text-[12px] text-slate-200 hover:border-white/30 disabled:opacity-50" disabled={busy || !closed.length} onClick={() => void load()} data-testid="journal-signals-load">
            {busy ? "Đang đối chiếu…" : "Đối chiếu với sổ tín hiệu"}
          </button>
        </div>
        {err && <p className="text-[12px] text-rose-300" role="alert">{err}</p>}
        {tags && (
          <>
            <p className="mb-1 text-[12px] text-slate-400">Sổ tín hiệu bắt đầu từ {fmtDateVi(tags.ledgerFrom)}.{uncovered ? ` ${uncovered} vòng mua trước khi sổ đủ 30 ngày dữ liệu nên không xếp nhóm.` : ""}</p>
            {bySignal.length ? <Table rows={bySignal} testId="journal-by-signal" head="Tín hiệu" /> : <p className="text-[12px] text-slate-400">Chưa có vòng nào nằm trong giai đoạn sổ tín hiệu có dữ liệu.</p>}
          </>
        )}
      </div>
    </div>
  );
}
