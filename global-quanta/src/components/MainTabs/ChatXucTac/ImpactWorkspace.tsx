// A2 (17/12/2026, docs/vi-mo-tac-dong/02 §3) — không gian làm việc "Tác động ngành & cổ phiếu" sau FEATURE_IMPACT_V2.
// Một ô tìm chung (mã -> Mã đang chọn + lọc thẻ xúc tác theo mã; chữ -> lọc ngành ICB + thẻ ngành), một thanh trạng thái,
// một nút "Bằng chứng theo lớp". Dùng lại đúng các khối của main (ImpactBoard, CatalystImpactSection) — không tính lại số nào.
// A3: bảng ngành Bảng/Nhiệt + chi tiết ngành, bảng mã 4 chế độ (giữ đúng tập dữ liệu cũ). B1: nối mã qua phân ngành ICB.
// B2: hồ sơ 7 lớp (StockImpactCard, như tab Thế giới) cho mã đang chọn. B3: đồng thuận / mâu thuẫn giữa các lớp (chỉ mô tả).
// B4: giá sau tin (Gateway /api/catalysts/reaction/:ticker, biến động thô).
import { useMemo, useRef, useState, type FormEvent } from "react";
import { Search, X } from "lucide-react";
import { ImpactFreshness, SectorBoardCard, StockLookup, useImpactInputs, type WsStock } from "./ImpactBoard";
import { ConsensusStrip, ReactionPanel, SectorDetail, TickerBoard } from "./ImpactTables";
import CatalystHeatmap from "./CatalystHeatmap";
import StockImpactCard from "../../elite10/center/StockImpactCard";
import { useSectorTaxonomy } from "../../../hooks/useSectorRotation";
import { useCatalystHeatmap } from "../../../hooks/useCatalystHeatmap";
import { useTopBeneficiaries } from "../../../hooks/useTopBeneficiaries";
import { catalystByIcbFull, tickerIcbMap } from "../../../lib/catalyst/impactLinks";
import { CATALYST_SECTOR_ICB } from "../../../lib/catalyst/impactBoard";
import { CatalystImpactSection, EvidenceNote } from "./CatalystSections";
import WorldSectorDrawer from "../KetNoiTheGioi/worldSectors/WorldSectorDrawer";
import { foldVi } from "../../../hooks/useCatalystSearch";
import { isTicker, type ImpactSelection } from "../../../lib/catalyst/impactUrl";

const muted = { color: "var(--text-tertiary)" };

/** Mã hay chữ? 3–5 ký tự chữ/số mà không trùng tên ngành nào -> mã. */
export function classifyQuery(raw: string, sectorNames: string[]): { ticker: string } | { query: string } | null {
  const v = raw.trim();
  if (!v) return null;
  const f = foldVi(v);
  const nameHit = sectorNames.some((n) => foldVi(n).includes(f));
  return isTicker(v) && !nameHit ? { ticker: v.toUpperCase() } : { query: v };
}

function Chip({ label, onClear, testId }: { label: string; onClear: () => void; testId: string }) {
  return (
    <span data-testid={testId} className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]" style={{ background: "var(--q-accent-soft)", border: "1px solid var(--q-accent-line)", color: "var(--q-text)" }}>
      {label}
      <button type="button" aria-label={`Bỏ ${label}`} onClick={onClear} className="inline-flex" style={{ color: "var(--q-text-2)" }}><X className="w-3 h-3" /></button>
    </span>
  );
}

export default function ImpactWorkspace({ onAsk, sel, onSel, onOpenRadar }: { onAsk: (q: string) => void; sel: ImpactSelection; onSel: (s: ImpactSelection) => void; onOpenRadar?: () => void }) {
  const inp = useImpactInputs();
  const [draft, setDraft] = useState(sel.ticker ?? sel.query);
  const [open, setOpen] = useState<string | null>(null);
  const rows = inp.strategy?.short.rows ?? [];
  const sectorNames = useMemo(() => [...rows.map((r) => r.nameVi), ...(inp.snapshot?.sectors ?? []).map((s) => s.sector)], [rows, inp.snapshot]);
  const icbName = (icb: string | null) => (icb ? rows.find((r) => r.icb === icb)?.nameVi ?? `ICB ${icb}` : "");
  const [sectorMode, setSectorMode] = useState<"table" | "heat">("table");
  const taxonomy = useSectorTaxonomy();
  const tickerIcb = useMemo(() => tickerIcbMap(taxonomy, rows.map((r) => r.icb)), [taxonomy, rows]);
  // T-040 #8: chưa có danh sách 22 ngành (strategy) thì chưa đếm "không thuộc 22 ngành" — tránh báo sai khi tải lệch.
  const full = useMemo(() => (taxonomy && rows.length > 0 ? catalystByIcbFull(inp.snapshot, tickerIcb) : null), [taxonomy, rows.length, inp.snapshot, tickerIcb]);
  const catSectors = inp.snapshot?.sectors ?? [];
  const heatCells = useCatalystHeatmap(catSectors);
  const top = useTopBeneficiaries(inp.snapshot?.tickerImpacts, catSectors);
  const cardCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of catSectors) for (const c of [...s.primaryCards, ...s.cascadeCards]) m.set(c.ticker, (m.get(c.ticker) ?? 0) + 1);
    return m;
  }, [catSectors]);
  const constituentsOf = (icb: string) => new Map((rows.find((r) => r.icb === icb)?.constituents ?? []).map((c) => [c.ticker, c.weight]));
  const pickTicker = (t: string) => { autoIcb.current = false; setDraft(t); onSel({ ticker: t, icb: sel.icb, query: "" }); };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const c = classifyQuery(draft, sectorNames);
    if (!c) return onSel({ ticker: null, icb: null, query: "" });
    if ("ticker" in c) { autoIcb.current = true; onSel({ ticker: c.ticker, icb: null, query: "" }); }
    else onSel({ ticker: null, icb: null, query: c.query });
  };
  const clearAll = () => { setDraft(""); onSel({ ticker: null, icb: null, query: "" }); };
  // Mã gõ vào ô tìm (hoặc mở từ URL) vừa tra xong: tô ngành của mã nếu chưa chọn ngành. Mã bấm từ bảng thì không (giữ bảng như đang xem).
  const autoIcb = useRef(true);
  const onResult = (d: WsStock | null) => { if (autoIcb.current && d?.sector && sel.ticker === d.ticker && !sel.icb) onSel({ ...sel, icb: d.sector.icb }); autoIcb.current = false; };

  const q = foldVi(sel.query.trim());
  const filter = q ? (r: { icb: string; nameVi: string }) => foldVi(r.nameVi).includes(q) || r.icb.includes(q) : undefined;
  const shown = filter ? rows.filter(filter).length : rows.length;
  const drawerRow = open ? inp.wsRows.get(open) : undefined;
  const evShort = inp.strategy?.evidence.short;

  return (
    <div className="tw-scope space-y-3" data-testid="impact-workspace">
      <div>
        <p className="text-[11px] font-bold" style={{ color: "var(--text-secondary)" }}>Tác động tới ngành & cổ phiếu Việt Nam</p>
        <p className="text-[11px]" style={muted}>Một ô tìm cho cả mã và ngành. Gõ mã (VD HPG) để xem tác động lên mã đó; gõ tên ngành (VD ngân hàng) để lọc bảng ngành và thẻ xúc tác.</p>
      </div>

      <form onSubmit={submit} className="flex flex-wrap items-center gap-2" role="search">
        <label className="flex flex-1 min-w-[220px] items-center gap-2 rounded-lg px-2.5 py-1.5" style={{ background: "var(--bg-surface)", border: "1px solid var(--border)" }}>
          <Search className="w-3.5 h-3.5 shrink-0" style={muted} aria-hidden="true" />
          <input data-testid="impact-global-search" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={60}
            placeholder="Mã cổ phiếu hoặc tên ngành — VD HPG, ngân hàng" aria-label="Tìm mã cổ phiếu hoặc ngành"
            className="flex-1 min-w-0 bg-transparent text-[11.5px]" style={{ color: "var(--text-primary)", outline: "none", border: 0 }} />
        </label>
        <button type="submit" className="ta-btn-metal" data-testid="impact-search-submit" style={{ height: 34, padding: "0 18px", fontSize: 12 }}>Tìm</button>
        {(sel.ticker || sel.icb || sel.query) && <button type="button" onClick={clearAll} className="text-[11px] underline" style={muted}>Bỏ chọn</button>}
      </form>
      {(sel.ticker || sel.icb || sel.query) && (
        <div className="flex flex-wrap gap-1.5" data-testid="impact-selection">
          {sel.ticker && <Chip testId="impact-chip-ticker" label={`Mã ${sel.ticker}`} onClear={() => { setDraft(""); onSel({ ...sel, ticker: null }); }} />}
          {sel.icb && <Chip testId="impact-chip-icb" label={`Ngành ${icbName(sel.icb)}`} onClear={() => onSel({ ...sel, icb: null })} />}
          {sel.query && <Chip testId="impact-chip-query" label={`“${sel.query}”`} onClear={() => { setDraft(""); onSel({ ...sel, query: "" }); }} />}
        </div>
      )}

      <div data-testid="impact-status"><div className="space-y-3"><ImpactFreshness inp={inp} /></div></div>

      <details data-testid="impact-evidence" className="rounded-xl px-3 py-2 text-[11px]" style={{ background: "rgba(2,6,15,0.55)", border: "1px solid rgba(148,163,184,0.1)", color: "var(--q-text-2)" }}>
        <summary style={{ cursor: "pointer" }} className="font-bold">Bằng chứng theo lớp</summary>
        <ul className="mt-2 space-y-1.5 leading-relaxed" style={{ listStyle: "none", padding: 0 }}>
          <li><b>Ngành ngắn hạn</b> ({evShort?.version ?? "WS-v1"}): kiểm định đặt trước, IC ≈ {evShort?.ic ?? "0,02"} — lợi thế nhỏ ở cấp xếp hạng ngành, không phải dự báo từng mã.</li>
          <li><b>Ngành trung hạn</b>: chỉ là bối cảnh — {inp.strategy?.evidence.medium.reasonVi ?? "kiểm định không đạt"}.</li>
          <li><b>Hàng hoá dẫn dắt</b>: mô tả biến động giá và chiều tác động lên ngành; các kiểm định chuỗi hàng hoá (CT-r1, CT-r2) chưa chạy.</li>
          <li><b>Chất xúc tác</b> (THỬ NGHIỆM): <EvidenceNote /></li>
        </ul>
      </details>

      {sel.ticker
        ? <div className="space-y-2">
            <StockLookup onAsk={onAsk} commodityPct={inp.commodityPct} catalyst={inp.snapshot?.tickerImpacts ?? {}} ticker={sel.ticker} title={`Mã đang chọn · ${sel.ticker}`} testId="impact-selected" onResult={onResult} />
            <ConsensusStrip ticker={sel.ticker} />
            <ReactionPanel ticker={sel.ticker} />
            {onOpenRadar && <button type="button" data-testid="impact-open-radar" onClick={onOpenRadar} className="rounded-lg px-2.5 py-1 text-[11px] font-bold" style={{ border: "1px solid var(--q-accent-line)", color: "var(--q-text)" }}>Xem mọi tin của {sel.ticker} ở Sự kiện và tin →</button>}
            <section className="rounded-xl p-3" data-testid="impact-layers" style={{ background: "rgba(2,6,15,0.55)", border: "1px solid rgba(148,163,184,0.1)" }}>
              <StockImpactCard ticker={sel.ticker} />
            </section>
          </div>
        : <p className="text-[11px] rounded-lg px-3 py-2" data-testid="impact-selected-empty" style={{ ...muted, border: "1px dashed rgba(148,163,184,0.2)" }}>Chưa chọn mã — gõ một mã vào ô tìm để xem ngành, phơi nhiễm, hàng hoá và chất xúc tác của mã.</p>}

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Chế độ bảng ngành">
        {([["table", "Bảng ngành ICB"], ["heat", "Bản đồ nhiệt xúc tác"]] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={sectorMode === id} data-testid={`impact-sector-mode-${id}`} onClick={() => setSectorMode(id)}
            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
            style={sectorMode === id ? { background: "var(--q-accent-soft)", border: "1px solid var(--q-accent-line)", color: "var(--q-text)" } : { border: "1px solid var(--border)", color: "var(--text-secondary)" }}>{label}</button>
        ))}
        {!taxonomy && <span className="text-[11px]" style={muted}>Đang tải phân ngành — cột xúc tác tạm dùng nhóm thành phần lớn.</span>}
        {full && full.unmatched.length > 0 && <span className="text-[11px]" data-testid="impact-unmatched" style={muted} title={full.unmatched.join(", ")}>{full.unmatched.length} mã có tín hiệu nhưng không thuộc 22 ngành của bảng.</span>}
      </div>
      {sectorMode === "table"
        ? <SectorBoardCard inp={inp} onAsk={onAsk} onOpen={() => {}} filter={filter} selectedIcb={sel.icb} catOf={full?.byIcb}
            onPick={(icb) => onSel({ ...sel, icb: sel.icb === icb ? null : icb })} />
        : <div data-testid="impact-heatmap"><CatalystHeatmap cells={heatCells} /></div>}
      {filter && sectorMode === "table" && <p className="text-[11px]" data-testid="impact-sector-filter-note" style={muted}>{shown ? `${shown}/${rows.length} ngành khớp “${sel.query}”.` : `Không có ngành ICB khớp “${sel.query}”.`}</p>}
      {sel.icb && <SectorDetail icb={sel.icb} name={icbName(sel.icb)} data={full?.byIcb.get(sel.icb)} constituents={constituentsOf(sel.icb)}
        onPickTicker={pickTicker} canOpenWorld={inp.wsRows.has(sel.icb)} onOpenWorld={() => setOpen(sel.icb)} onClose={() => onSel({ ...sel, icb: null })} />}
      {open && drawerRow && <WorldSectorDrawer icb={open} row={drawerRow} onClose={() => setOpen(null)} />}

      <TickerBoard snapshot={inp.snapshot} top={top} cardCount={cardCount} tickerIcb={tickerIcb} icb={taxonomy ? sel.icb : null} icbName={icbName(sel.icb)} selected={sel.ticker} onPick={pickTicker} />

      <CatalystImpactSection query={sel.ticker ?? sel.query} hideEvidence merged
        sectorFilter={sel.icb ? (s) => CATALYST_SECTOR_ICB[s.sector] === sel.icb : undefined} />
    </div>
  );
}
