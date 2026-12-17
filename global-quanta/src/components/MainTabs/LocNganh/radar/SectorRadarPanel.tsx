// Radar dẫn dắt ngành A-r1 (17/12/2026, docs/radar-a) — tab con trong tab Ngành, chỉ hiện khi Gateway bật FEATURE_SECTOR_RADAR.
// Bối cảnh -> bảng ngành (S = sức mạnh, độ rộng, lan toả) -> bảng mã (A1, hạng nội ngành, vai trò trụ / dẫn dắt, bằng chứng ngược chiều)
// -> danh mục ràng buộc hôm nay -> sổ ghi tiến A-r1. Nhãn "Mô tả, chưa kiểm định" cho tới khi prereg đạt.
import { Fragment, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { EvidenceBadge, GlassAlert, GlassCard } from "../../../shared/glass";
import { useSectorRadar } from "../../../../hooks/useSectorRadar";
import type { RadarRow, RadarSector, SectorRadarDoc } from "../../../../lib/sectorRadar/types";
import { filterRows, num, parts, reasons, signedPct, type RowFilter } from "../../../../lib/sectorRadar/read";
import "../groups/stock-groups.css";
import "./sector-radar.css";

const tone = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "" : x > 0 ? "sg-pos" : x < 0 ? "sg-neg" : "");
const PAGE = 40;
const FILTERS: { id: RowFilter; label: string }[] = [
  { id: "all", label: "Tất cả" }, { id: "leader", label: "Dẫn dắt ngành" }, { id: "leaderNonPillar", label: "Dẫn dắt ngoài trụ" },
  { id: "pillar", label: "Trụ (top 10 quyền số)" }, { id: "book", label: "Trong danh mục" }, { id: "warn", label: "Có cảnh báo" },
];
const GATE_TEXT: Record<string, string> = {
  G1: "Đủ kỳ (≥ 24 kỳ 20 phiên)", G2: "Vượt universe sau phí (cận dưới > 0)", G3: "Vượt placebo (cận dưới > 0)", G4: "Hơn M1 và momentum 6-1",
  G5: "DSR ≥ 0,95", G6: "Turnover ≤ 30 %", G7: "Tầng ngành có ích (A1 − A0 > 0)",
};

function Bar({ value }: { value: number }) {
  return <span className="ra-bar" aria-hidden="true"><span className="ra-bar-fill" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></span>;
}

function Context({ doc }: { doc: SectorRadarDoc }) {
  const c = doc.context;
  return (
    <div className="sg-kv" data-testid="ra-context">
      <span>Bối cảnh: <b>{c.regime ?? "—"}</b></span>
      <span>Độ rộng (trên MA50): <b>{num(c.breadth, 0)} %</b></span>
      <span title="r20 VN-Index − trung bình r20 các mã (bình quân đều). Dương lớn = chỉ số được vài mã lớn kéo">Phân kỳ 20 phiên: <b className={tone(c.divergence20)}>{signedPct(c.divergence20)}</b></span>
      <span>VN-Index 20 phiên: <b className={tone(c.vni20)}>{signedPct(c.vni20)}</b></span>
    </div>
  );
}

function SectorTable({ sectors, selected, onSelect }: { sectors: RadarSector[]; selected: string | null; onSelect: (c: string | null) => void }) {
  return (
    <div className="sg-table-wrap">
      <table className="sg-table" data-testid="ra-sectors">
        <thead><tr>
          <th>Ngành ICB 2</th><th>Số mã</th><th title="(M + B + D) / 3, phân vị giữa các ngành">Điểm S</th><th title="Phân vị RS 20 và 63 phiên so VN-Index">Sức mạnh M</th>
          <th title="% mã trên MA50 và thay đổi 20 phiên">Độ rộng B</th><th title="RS20 khi bỏ 3 mã GTGD lớn nhất">Lan toả D</th>
          <th>RS20</th><th>RS63</th><th>&gt; MA50</th><th>Δ 20p</th><th title="RS20 − RS20 bỏ top 3. Dương lớn = do vài mã kéo">Gap top 3</th>
        </tr></thead>
        <tbody>
          {sectors.map((s) => (
            <tr key={String(s.code)} className={selected === s.code ? "sg-row sg-row-open" : "sg-row"} data-testid={`ra-sector-${s.code ?? "none"}`}
              onClick={() => onSelect(selected === s.code ? null : s.code)}>
              <td className="sg-name">{s.name}{s.thin ? <span className="sg-flag" title="Dưới 6 mã: điểm ngành trung tính 50">mỏng</span> : null}</td>
              <td>{s.n}</td>
              <td><Bar value={s.S ?? 50} /> {num(s.S, 0)}</td>
              <td>{num(s.M, 0)}</td><td>{num(s.B, 0)}</td><td>{num(s.D, 0)}</td>
              <td className={tone(s.rs20)}>{signedPct(s.rs20)}</td><td className={tone(s.rs63)}>{signedPct(s.rs63)}</td>
              <td>{num(s.b50, 0)} %</td><td className={tone(s.dB)}>{s.dB == null ? "—" : `${s.dB > 0 ? "+" : ""}${num(s.dB, 0)}`}</td>
              <td className={s.gap != null && s.gap > 0.05 ? "sg-warn" : ""}>{signedPct(s.gap)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RowDetail({ r, onSelectTicker }: { r: RadarRow; onSelectTicker: (t: string) => void }) {
  const why = reasons(r);
  return (
    <div className="sg-detail" data-testid={`ra-detail-${r.ticker}`}>
      <div className="sg-detail-grid">
        <div>
          <div className="sg-h">Thành phần điểm A1 = {num(r.A1)}</div>
          <ul className="sg-list">
            {parts(r).map((p) => (
              <li key={p.key} title={p.hint}><span className="ra-part">{p.label}</span> <Bar value={p.value} /> {num(p.value, 0)} <span className="sg-muted">· {num(p.points, 1)} điểm · {p.hint}</span></li>
            ))}
          </ul>
        </div>
        <div>
          <div className="sg-h">Vì sao ở hạng {r.rank}</div>
          <ul className="sg-list sg-pros">{why.pros.length ? why.pros.map((p) => <li key={p.key}>{p.label} {num(p.value, 0)}: {p.hint}</li>) : <li>Không có thành phần nào trên mức trung tính.</li>}</ul>
          <div className="sg-h ra-gap">Bằng chứng ngược chiều</div>
          <ul className="sg-list sg-cons" data-testid={`ra-warns-${r.ticker}`}>
            {why.cons.map((p) => <li key={p.key}>{p.label} chỉ {num(p.value, 0)}: {p.hint}</li>)}
            {r.warns.map((w) => <li key={w.k}>{w.text}</li>)}
            {!why.cons.length && !r.warns.length ? <li>Chưa thấy điểm ngược chiều trong các phép kiểm đã định.</li> : null}
          </ul>
        </div>
      </div>
      <div className="sg-kv">
        <span>Hạng trong ngành: <b>{r.rankIn}/{r.nIn}</b> ({r.sectorName})</span>
        <span>Top 20 M1: <b>{r.m1Rank ? `hạng ${r.m1Rank}` : "ngoài 140"}</b></span>
        <span>GTGD TB60: {num(r.avgValue60 / 1e9, 0)} tỷ</span>
        {r.impact ? <span title="Đóng góp điểm VN-Index, số cổ phiếu hiện tại">VN-Index: quyền số {signedPct(r.impact.weight, 2).replace("+", "")} (hạng {r.impact.rank}) · 1p {num(r.impact.i1, 2)} · 5p {num(r.impact.i5, 2)} · 20p {num(r.impact.i20, 2)} điểm</span>
          : <span className="sg-muted">Không thuộc rổ VN-Index (HNX / UPCoM) hoặc thiếu số cổ phiếu: không áp dụng.</span>}
        <button type="button" className="sg-link" onClick={() => onSelectTicker(r.ticker)}>Mở {r.ticker} →</button>
      </div>
    </div>
  );
}

function StockTable({ rows, onSelectTicker }: { rows: RadarRow[]; onSelectTicker: (t: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  return (
    <>
      <div className="sg-table-wrap">
        <table className="sg-table" data-testid="ra-rows">
          <thead><tr>
            <th>#</th><th>Mã</th><th>Ngành</th><th title="0,75 × điểm mã + 0,25 × điểm ngành">A1</th><th title="Hạng theo A1 trong ngành">Nội ngành</th>
            <th title="% số phiên trong 20 phiên ở 25 % mạnh nhất ngành">Bền vững</th><th title="Trend Template 0–6">Xu hướng</th><th>Vai trò</th><th>M1</th><th>Cảnh báo</th>
          </tr></thead>
          <tbody>
            {rows.slice(0, limit).map((r) => (
              <Fragment key={r.ticker}>
                <tr className={open === r.ticker ? "sg-row sg-row-open" : "sg-row"} data-testid={`ra-row-${r.ticker}`} onClick={() => setOpen((o) => (o === r.ticker ? null : r.ticker))}>
                  <td>{r.rank}</td>
                  <td className="sg-name">{r.ticker}{r.inBook ? <span className="sg-flag" title="Trong danh mục A1 đang nắm">DM</span> : null}</td>
                  <td>{r.sectorName}</td>
                  <td><Bar value={r.A1} /> {num(r.A1)}</td>
                  <td>{r.rankIn}/{r.nIn}</td>
                  <td>{num(r.P, 0)} %</td>
                  <td>{r.trend}/6</td>
                  <td>{r.roles.length ? r.roles.map((x) => <span key={x} className="ra-role">{x}</span>) : <span className="sg-muted">—</span>}</td>
                  <td>{r.m1Rank ?? "—"}</td>
                  <td className={r.warns.length >= 2 ? "sg-warn" : ""}>{r.warns.length || "—"}</td>
                </tr>
                {open === r.ticker ? <tr className="sg-detail-row"><td colSpan={10}><RowDetail r={r} onSelectTicker={onSelectTicker} /></td></tr> : null}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > limit ? <button type="button" className="sg-chip ra-more" onClick={() => setLimit((n) => n + PAGE)} data-testid="ra-more">Xem thêm ({rows.length - limit} mã)</button> : null}
      {!rows.length ? <p className="sg-muted">Không có mã nào khớp bộ lọc.</p> : null}
    </>
  );
}

function PortfolioCard({ doc, onSelectTicker }: { doc: SectorRadarDoc; onSelectTicker: (t: string) => void }) {
  const p = doc.portfolio;
  const changed = p.candidate.filter((t) => !p.picks.includes(t));
  return (
    <GlassCard level={2} title="Danh mục A1 (ràng buộc)" testId="ra-book"
      subtitle={`${p.rules.size} mã đều tỷ trọng · tối đa ${p.rules.perSector} mã / ngành · tối đa ${p.rules.maxPillars} trụ · giữ mã còn trong top ${p.rules.keepTop} · cân bằng mỗi ${p.rules.rebalance} phiên`}>
      <div className="sg-kv">
        <span>Nắm từ: <b>{p.since ?? "—"}</b></span>
        <span>Tiền mặt: <b>{p.cash} %</b></span>
        <span>{p.rebalancedToday ? "Cân bằng hôm nay" : `Cân bằng tiếp sau ${p.nextRebalanceIn} phiên`}</span>
      </div>
      <div className="sg-members">{p.picks.map((t) => <button key={t} type="button" className="sg-chip" onClick={() => onSelectTicker(t)}>{t}</button>)}</div>
      {changed.length && !p.rebalancedToday ? <p className="sg-muted">Nếu cân bằng hôm nay sẽ thêm: {changed.join(", ")}.</p> : null}
      {p.excluded.length ? <p className="sg-muted" data-testid="ra-excluded">Bị loại vì trần: {p.excluded.map((x) => `${x.ticker} (${x.reason === "sector" ? "đủ 3 mã ngành" : "đủ 5 trụ"})`).join(", ")}.</p> : null}
    </GlassCard>
  );
}

function LedgerCard({ doc }: { doc: SectorRadarDoc }) {
  const L = doc.ledger;
  return (
    <GlassCard level={2} title={`Sổ ghi tiến ${L.prereg}`} testId="ra-ledger"
      subtitle={L.startedAt ? `Ghi từ ${L.startedAt} · ${L.records} kỳ · đã chấm ${L.matured} / 24 · băm ${L.hash}` : "Chưa có kỳ nào"}
      right={<EvidenceBadge kind="exploratory" label={L.verdict === "ĐANG GHI" ? "Đang ghi, chưa kiểm định" : L.verdict} />}>
      <div className="sg-table-wrap">
        <table className="sg-table sg-ledger">
          <thead><tr><th>Cổng</th><th>Điều kiện</th><th>Hiện tại</th></tr></thead>
          <tbody>
            {Object.entries(L.gates).map(([k, g]) => (
              <tr key={k} data-testid={`ra-gate-${k}`}><td><b>{k}</b></td><td className="sg-muted">{GATE_TEXT[k]}</td>
                <td>{L.matured ? `${g.pass ? "đạt" : "chưa đạt"}${g.mean != null ? ` · TB ${signedPct(g.mean, 2)}` : ""}${g.lo != null ? ` [${signedPct(g.lo, 2)}; ${signedPct(g.hi, 2)}]` : ""}` : "—"}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sg-muted sg-foot">
        Lợi suất 20 phiên sau phí 0,30 % × turnover; so universe bình quân đều, placebo 200 đường, Top 20 M1 và momentum 6-1 cùng ngày.
        Kiểm định một lần 2025–2026 (23 kỳ): <b data-testid="ra-oos">KHÔNG ĐẠT</b> — A1 kém universe −0,12 %/kỳ, turnover 54 %; tầng ngành +0,44 %/kỳ nhưng khoảng tin cậy chứa 0.
        Vì vậy bảng này chỉ là mô tả, không phải tín hiệu giao dịch. Chi tiết: docs/radar-a/03_OOS_KET_QUA.md.
      </p>
    </GlassCard>
  );
}

export default function SectorRadarPanel({ onSelectTicker }: { onSelectTicker: (t: string) => void }) {
  const { data, error, isLoading, isValidating, refresh } = useSectorRadar(true);
  const [sector, setSector] = useState<string | null>(null);
  const [filter, setFilter] = useState<RowFilter>("all");
  const rows = useMemo(() => (data ? filterRows(data.rows, filter, sector) : []), [data, filter, sector]);
  if (!data) return <div className="t1-state-msg" data-testid="ra-state">{error ? `Không tải được Radar dẫn dắt: ${error.message}` : isLoading ? "Đang tải Radar dẫn dắt…" : "Chưa có dữ liệu."}</div>;
  const secName = sector == null ? null : data.sectors.find((s) => s.code === sector)?.name ?? sector;
  return (
    <div className="sg-root" data-testid="sector-radar">
      <GlassCard title="Radar dẫn dắt ngành" subtitle={`Phiên ${data.dataAsOf} · ${data.universe} mã (GTGD TB60 ≥ 5 tỷ, ≥ 252 phiên) · ${data.engine}`}
        right={<>
          <EvidenceBadge kind="descriptive" label={data.label} title="Xếp hạng mô tả. Bằng chứng chính là sổ ghi tiến A-r1." testId="ra-evidence" />
          <button type="button" className="sg-icon-btn" aria-label="Tải lại" onClick={() => { void refresh(); }} disabled={isValidating}><RefreshCw size={14} /></button>
        </>}>
        <Context doc={data} />
        {data.shares.hose < 100 ? <GlassAlert tone="warn">Chỉ có số cổ phiếu cho {data.shares.hose} mã HOSE: vai trò trụ và đóng góp VN-Index chưa đầy đủ.</GlassAlert> : null}
        <div className="sg-h ra-gap">Ngành (bấm để lọc mã)</div>
        <SectorTable sectors={data.sectors} selected={sector} onSelect={setSector} />
      </GlassCard>
      <GlassCard level={2} title={secName ? `Mã · ${secName}` : "Mã"} testId="ra-stocks"
        subtitle="A1 = 0,75 × điểm mã (dẫn dắt so ngành, bền vững, xác nhận, chống chịu) + 0,25 × điểm ngành. Bấm một dòng để xem lý do và bằng chứng ngược chiều.">
        <div className="sg-controls">
          <div className="sg-seg" role="group" aria-label="Lọc mã">
            {FILTERS.map((f) => <button key={f.id} type="button" aria-pressed={filter === f.id} className={filter === f.id ? "sg-seg-on" : ""} onClick={() => setFilter(f.id)} data-testid={`ra-filter-${f.id}`}>{f.label}</button>)}
          </div>
          {sector != null ? <button type="button" className="sg-chip" onClick={() => setSector(null)} data-testid="ra-clear-sector">Bỏ lọc ngành ×</button> : null}
        </div>
        <StockTable key={`${filter}:${sector}`} rows={rows} onSelectTicker={onSelectTicker} />
      </GlassCard>
      <PortfolioCard doc={data} onSelectTicker={onSelectTicker} />
      <LedgerCard doc={data} />
    </div>
  );
}
