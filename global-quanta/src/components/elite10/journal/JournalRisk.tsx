// Nhật ký (J8): rủi ro của danh mục Elite đã khoá (như tab cũ) và rủi ro các vị thế ĐANG MỞ của bạn (tỷ trọng theo giá vốn).
import { useState } from "react";
import RiskTab, { RiskReport } from "../center/RiskTab";
import { journalApi, journalErrorText } from "../../../services/journalApi";
import type { EliteRisk } from "../../../lib/elite10/decisionTypes";
import type { Episode, JournalSettings } from "../../../lib/quant-core/journal";
import { fmtPct, fmtVnd } from "./useJournal";

/** Tỷ trọng = giá vốn phần còn mở / vốn (nếu đã nhập vốn và vốn ≥ tổng giá vốn), ngược lại / tổng giá vốn. */
export function openWeights(episodes: readonly Episode[], capital: number | null) {
  const open = episodes.filter((e) => e.status === "open" && e.openQty > 0 && (e.openCostPerShare ?? e.avgBuy) > 0);
  const byTicker = new Map<string, number>();
  for (const e of open) byTicker.set(e.ticker, (byTicker.get(e.ticker) ?? 0) + e.openQty * (e.openCostPerShare ?? e.avgBuy));
  const total = [...byTicker.values()].reduce((a, b) => a + b, 0);
  const base = capital != null && capital >= total ? capital : total;
  const positions = [...byTicker].map(([ticker, cost]) => ({ ticker, cost, weight: base > 0 ? cost / base : 0 }))
    .filter((p) => p.weight > 0).sort((a, b) => b.cost - a.cost).slice(0, 40);
  return { positions, total, base, usesCapital: base !== total };
}

export default function JournalRisk({ episodes, settings }: { episodes: Episode[]; settings: JournalSettings }) {
  const [risk, setRisk] = useState<EliteRisk | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const w = openWeights(episodes, settings.capital);
  const load = async () => {
    setBusy(true); setErr(null);
    try {
      // Làm tròn xuống 6 chữ số để tổng không vượt 1 do sai số dấu phẩy động.
      const positions = w.positions.map((p) => ({ ticker: p.ticker, weight: Math.floor(p.weight * 1e6) / 1e6 })).filter((p) => p.weight > 0);
      setRisk(await journalApi.risk(positions));
    } catch (e) { setErr(journalErrorText(e)); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4" data-testid="journal-risk">
      <div className="space-y-2 rounded-lg border border-white/10 p-3">
        <p className="text-[13px] font-semibold text-slate-100">Vị thế đang mở của bạn</p>
        {!w.positions.length ? <p className="text-[12px] text-slate-400">Không có vị thế đang mở trong Nhật ký.</p> : (
          <>
            <p className="text-[12px] text-slate-400">{w.positions.length} mã, giá vốn {fmtVnd(w.total)}. Tỷ trọng tính trên {w.usesCapital ? `vốn ${fmtVnd(w.base)} (phần còn lại coi là tiền mặt)` : "tổng giá vốn (chưa nhập vốn trong Cài đặt)"}.</p>
            <p className="text-[12px] text-slate-300">{w.positions.map((p) => `${p.ticker} ${fmtPct(p.weight)}`).join(" · ")}</p>
            <button type="button" className="min-h-[28px] rounded border border-white/15 px-2 text-[12px] text-slate-200 hover:border-white/30 disabled:opacity-50" disabled={busy} onClick={() => void load()} data-testid="journal-risk-load">
              {busy ? "Đang tính…" : "Tính rủi ro vị thế đang mở"}
            </button>
            {err && <p className="text-[12px] text-rose-300" role="alert">{err}</p>}
            {risk && <RiskReport r={risk} name="vị thế đang mở" basisVi="tỷ trọng theo giá vốn hiện tại" />}
          </>
        )}
      </div>
      <div className="space-y-2">
        <p className="text-[13px] font-semibold text-slate-100">Danh mục Elite đã khoá</p>
        <RiskTab />
      </div>
    </div>
  );
}
