// Radar dẫn dắt ngành (17/12/2026, docs/radar-a) — tab con trong tab Ngành, chỉ hiện khi Gateway bật FEATURE_SECTOR_RADAR.
// v2 (docs/radar-a/04_VON_HOA_DINH_HINH.md): dải KPI -> BẢN ĐỒ DẪN DẮT × VỐN HOÁ (điểm nhấn) -> Ai kéo ngành (RS đều vs theo vốn hoá)
// -> mã theo nhóm Lớn / Vừa / Nhỏ (bảng trên máy tính, thẻ trên điện thoại; giai đoạn + nền SEPA, đường RS, tiến triển hạng)
// -> danh mục A1 -> sổ A-r1. Lớp vốn hoá / định hình chỉ MÔ TẢ, không đổi điểm A1. OOS A-r1 KHÔNG ĐẠT -> nhãn mô tả vĩnh viễn.
import { Fragment, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { EvidenceBadge, GlassAlert, GlassCard, GlassKpiStrip } from "../../../shared/glass";
import { useSectorRadar } from "../../../../hooks/useSectorRadar";
import type { RadarRow, RadarSector, SectorRadarDoc } from "../../../../lib/sectorRadar/types";
import { byTier, capText, filterRows, num, parts, reasons, shapeLine, signedPct, stageTone, type RowFilter, type TierFilter } from "../../../../lib/sectorRadar/read";
import { LeaderMap, RsSpark, ScoreBar, SectorFlow } from "./RadarViz";
import "../groups/stock-groups.css";
import "./sector-radar.css";

const tone = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "" : x > 0 ? "sg-pos" : x < 0 ? "sg-neg" : "");
const PAGE = 40;
const FILTERS: { id: RowFilter; label: string }[] = [
  { id: "all", label: "Tất cả" }, { id: "leader", label: "Dẫn dắt ngành" }, { id: "leaderNonPillar", label: "Dẫn dắt ngoài trụ" },
  { id: "pillar", label: "Trụ (top 10 quyền số)" }, { id: "book", label: "Trong danh mục" }, { id: "warn", label: "Có cảnh báo" },
];
const TIER_TABS: { id: TierFilter; label: string }[] = [{ id: "all", label: "Mọi cỡ" }, { id: "Lớn", label: "Vốn hoá lớn" }, { id: "Vừa", label: "Vừa" }, { id: "Nhỏ", label: "Nhỏ" }];
const GATE_TEXT: Record<string, string> = {
  G1: "Đủ kỳ (≥ 24 kỳ 20 phiên)", G2: "Vượt universe sau phí (cận dưới > 0)", G3: "Vượt placebo (cận dưới > 0)", G4: "Hơn M1 và momentum 6-1",
  G5: "DSR ≥ 0,95", G6: "Turnover ≤ 30 %", G7: "Tầng ngành có ích (A1 − A0 > 0)",
};
const Bar = ({ value }: { value: number | null }) => <ScoreBar value={value} />;
const NARROW = "(max-width: 720px)";
/** Điện thoại -> thẻ; máy tính -> bảng. Chỉ render MỘT kiểu (không trùng phần tử). */
function useNarrow() {
  const get = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(NARROW).matches;
  const [narrow, setNarrow] = useState(get);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(NARROW), on = () => setNarrow(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return narrow;
}

function Kpis({ doc }: { doc: SectorRadarDoc }) {
  const c = doc.context, lt = c.leadersByTier;
  return (
    <GlassKpiStrip testId="ra-context" items={[
      { label: "Bối cảnh", value: c.regime ?? "—", tone: c.regime === "TĂNG" ? "up" : c.regime === "YẾU" ? "down" : "neutral" },
      { label: "Độ rộng > MA50", value: num(c.breadth, 0), unit: "%" },
      { label: "Phân kỳ 20 phiên", value: signedPct(c.divergence20), title: "r20 VN-Index − trung bình r20 các mã. Dương lớn = chỉ số được vài mã lớn kéo", tone: c.divergence20 != null && c.divergence20 > 0.02 ? "down" : "neutral" },
      { label: "Dẫn dắt ngành", value: lt ? `${lt["Lớn"]} · ${lt["Vừa"]} · ${lt["Nhỏ"]}` : "—", sub: "Lớn · Vừa · Nhỏ" },
      { label: "RS dẫn trước giá", value: c.rsLeadsPrice ?? "—", sub: "mã", tone: c.rsLeadsPrice ? "good" : "neutral" },
      { label: "Phá nền SEPA", value: c.breakouts ?? "—", sub: "mã" },
    ]} />
  );
}

function SectorTable({ sectors, selected, onSelect }: { sectors: RadarSector[]; selected: string | null; onSelect: (c: string | null) => void }) {
  return (
    <div className="sg-table-wrap">
      <table className="sg-table" data-testid="ra-sectors">
        <thead><tr>
          <th>Ngành ICB 2</th><th>Số mã</th><th title="(M + B + D) / 3, phân vị giữa các ngành">Điểm S</th><th title="Phân vị RS 20 và 63 phiên so VN-Index">Sức mạnh M</th>
          <th title="% mã trên MA50 và thay đổi 20 phiên">Độ rộng B</th><th title="RS20 khi bỏ 3 mã GTGD lớn nhất">Lan toả D</th>
          <th>RS20 đều</th><th title="RS20 bình quân theo vốn hoá">RS20 vốn hoá</th><th>RS63</th><th>&gt; MA50</th><th>Δ 20p</th><th title="RS20 − RS20 bỏ top 3. Dương lớn = do vài mã kéo">Gap top 3</th>
        </tr></thead>
        <tbody>
          {sectors.map((s) => (
            <tr key={String(s.code)} className={selected === s.code ? "sg-row sg-row-open" : "sg-row"} data-testid={`ra-sector-${s.code ?? "none"}`}
              onClick={() => onSelect(selected === s.code ? null : s.code)}>
              <td className="sg-name">{s.name}{s.thin ? <span className="sg-flag" title="Dưới 6 mã: điểm ngành trung tính 50">mỏng</span> : null}</td>
              <td>{s.n}</td>
              <td><Bar value={s.S ?? 50} /> {num(s.S, 0)}</td>
              <td>{num(s.M, 0)}</td><td>{num(s.B, 0)}</td><td>{num(s.D, 0)}</td>
              <td className={tone(s.rs20)}>{signedPct(s.rs20)}</td><td className={tone(s.rs20cw)}>{signedPct(s.rs20cw)}</td><td className={tone(s.rs63)}>{signedPct(s.rs63)}</td>
              <td>{num(s.b50, 0)} %</td><td className={tone(s.dB)}>{s.dB == null ? "—" : `${s.dB > 0 ? "+" : ""}${num(s.dB, 0)}`}</td>
              <td className={s.gap != null && s.gap > 0.05 ? "sg-warn" : ""}>{signedPct(s.gap)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Stage = ({ r }: { r: RadarRow }) => (r.stageLabel ? <span className={`ra-chip ra-chip-${stageTone(r.stage)}`}>{r.stageLabel}</span> : <span className="sg-muted">—</span>);
const BaseChip = ({ r }: { r: RadarRow }) => (r.base ? <span className={`ra-chip ${r.base.status === "BREAKOUT" || r.base.status === "NEAR_PIVOT" ? "ra-chip-accent" : r.base.status === "FAILED" ? "ra-chip-down" : "ra-chip-flat"}`} title={`${r.base.name}${r.base.pivot ? ` · pivot ${r.base.pivot.toLocaleString("vi-VN")}` : ""}`}>{r.base.name} · {r.base.statusVi}</span> : <span className="sg-muted">—</span>);
const Delta = ({ r }: { r: RadarRow }) => (r.d20 == null ? <span className="sg-muted">mới</span> : <span className={r.d20 > 0 ? "sg-pos" : r.d20 < 0 ? "sg-neg" : ""} title={`5 phiên: ${r.d5 == null ? "—" : `${r.d5 > 0 ? "+" : ""}${r.d5}`} bậc`}>{r.d20 > 0 ? "▲" : r.d20 < 0 ? "▼" : "·"}{Math.abs(r.d20)}</span>);
const TierChip = ({ r }: { r: RadarRow }) => (r.tier ? <span className="ra-tier" title={`Hạng vốn hoá ${r.capRank}`}>{r.tier}</span> : null);

function RowDetail({ r, onSelectTicker }: { r: RadarRow; onSelectTicker: (t: string) => void }) {
  const why = reasons(r), shape = shapeLine(r);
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
          <div className="sg-h ra-gap">Vốn hoá và định hình giá</div>
          <ul className="sg-list" data-testid={`ra-shape-${r.ticker}`}>
            <li>{r.tier ? <>Nhóm <b>{r.tier}</b> ({capText(r.cap)}): hạng RS so ngành <b>{r.tierRank}/{r.tierN}</b> trong cùng nhóm{r.rsz20 != null ? `, độ lệch chuẩn hoá ${num(r.rsz20, 2)}` : ""}.</> : "Chưa có vốn hoá."}</li>
            {shape.map((x) => <li key={x}>{x}</li>)}
          </ul>
        </div>
        <div>
          <div className="sg-h">Vì sao ở hạng {r.rank}</div>
          <ul className="sg-list sg-pros">{why.pros.length ? why.pros.map((p) => <li key={p.key}>{p.label} {num(p.value, 0)}: {p.hint}</li>) : <li>Không có thành phần nào trên mức trung tính.</li>}</ul>
          <div className="sg-h ra-gap">Bằng chứng ngược chiều</div>
          <ul className="sg-list sg-cons" data-testid={`ra-warns-${r.ticker}`}>
            {why.cons.map((p) => <li key={p.key}>{p.label} chỉ {num(p.value, 0)}: {p.hint}</li>)}
            {r.warns.map((w) => <li key={w.k}>{w.text}</li>)}
            {r.stage === 4 ? <li>Giai đoạn SEPA 4 (giảm giá): dẫn dắt ngắn hạn trong xu hướng giảm dài hạn.</li> : null}
            {r.base?.status === "FAILED" ? <li>Mô hình nền {r.base.name} đã hỏng.</li> : null}
            {!why.cons.length && !r.warns.length && r.stage !== 4 && r.base?.status !== "FAILED" ? <li>Chưa thấy điểm ngược chiều trong các phép kiểm đã định.</li> : null}
          </ul>
        </div>
      </div>
      <div className="sg-kv">
        <span>Hạng trong ngành: <b>{r.rankIn}/{r.nIn}</b> ({r.sectorName})</span>
        <span>Bền vững {num(r.P, 0)} % · xu hướng {r.trend}/6</span>
        <span>Top 20 M1: <b>{r.m1Rank ? `hạng ${r.m1Rank}` : "ngoài 140"}</b></span>
        <span>GTGD TB60: {num(r.avgValue60 / 1e9, 0)} tỷ</span>
        {r.impact ? <span title="Đóng góp điểm VN-Index, số cổ phiếu hiện tại">VN-Index: quyền số {signedPct(r.impact.weight, 2).replace("+", "")} (hạng {r.impact.rank}) · 1p {num(r.impact.i1, 2)} · 5p {num(r.impact.i5, 2)} · 20p {num(r.impact.i20, 2)} điểm</span>
          : <span className="sg-muted">Không thuộc rổ VN-Index (HNX / UPCoM) hoặc thiếu số cổ phiếu: không áp dụng.</span>}
        <button type="button" className="sg-link" onClick={() => onSelectTicker(r.ticker)}>Mở {r.ticker} →</button>
      </div>
    </div>
  );
}

function StockList({ rows, open, setOpen, onSelectTicker }: { rows: RadarRow[]; open: string | null; setOpen: (f: (o: string | null) => string | null) => void; onSelectTicker: (t: string) => void }) {
  const [limit, setLimit] = useState(PAGE);
  const idx = open ? rows.findIndex((r) => r.ticker === open) : -1;
  const shown = rows.slice(0, Math.max(limit, idx + 1));
  const toggle = (t: string) => setOpen((o) => (o === t ? null : t));
  const narrow = useNarrow();
  return (
    <>
      {!narrow ? <div className="sg-table-wrap">
        <table className="sg-table" data-testid="ra-rows">
          <thead><tr>
            <th>#</th><th>Mã</th><th>Ngành</th><th>Vốn hoá</th><th title="0,75 × điểm mã + 0,25 × điểm ngành">A1</th><th title="Hạng theo A1 trong ngành">Nội ngành</th>
            <th title="Hạng RS so ngành trong cùng nhóm vốn hoá">Hạng cỡ</th><th>Giai đoạn</th><th>Nền SEPA</th><th title="Thay đổi hạng A1 so với 20 phiên trước (di chuột: 5 phiên)">Δ hạng</th>
            <th title="Đường RS (giá / VN-Index) 60 phiên">RS 60p</th><th>Vai trò</th><th>Cảnh báo</th>
          </tr></thead>
          <tbody>
            {shown.map((r) => (
              <Fragment key={r.ticker}>
                <tr className={open === r.ticker ? "sg-row sg-row-open" : "sg-row"} data-testid={`ra-row-${r.ticker}`} onClick={() => toggle(r.ticker)}>
                  <td>{r.rank}</td>
                  <td className="sg-name">{r.ticker}{r.inBook ? <span className="sg-flag" title="Trong danh mục A1 đang nắm">DM</span> : null}{r.rsLeadsPrice ? <span className="ra-star" title="RS dẫn trước giá">◆</span> : null}</td>
                  <td>{r.sectorName}</td>
                  <td><TierChip r={r} /> {capText(r.cap)}</td>
                  <td><Bar value={r.A1} /> {num(r.A1)}</td>
                  <td>{r.rankIn}/{r.nIn}</td>
                  <td>{r.tierRank ? `${r.tierRank}/${r.tierN}` : "—"}</td>
                  <td><Stage r={r} /></td>
                  <td><BaseChip r={r} /></td>
                  <td><Delta r={r} /></td>
                  <td><RsSpark points={r.spark} /></td>
                  <td>{r.roles.length ? r.roles.map((x) => <span key={x} className="ra-role">{x}</span>) : <span className="sg-muted">—</span>}</td>
                  <td className={r.warns.length >= 2 ? "sg-warn" : ""}>{r.warns.length || "—"}</td>
                </tr>
                {open === r.ticker ? <tr className="sg-detail-row"><td colSpan={13}><RowDetail r={r} onSelectTicker={onSelectTicker} /></td></tr> : null}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div> : <div className="ra-cards" data-testid="ra-cards">
        {shown.map((r) => (
          <div key={r.ticker} className={open === r.ticker ? "ra-card is-open" : "ra-card"}>
            <button type="button" className="ra-card-head" data-testid={`ra-card-${r.ticker}`} onClick={() => toggle(r.ticker)}>
              <span className="ra-card-rank">{r.rank}</span>
              <span className="ra-card-main">
                <span className="ra-card-t"><b>{r.ticker}</b>{r.rsLeadsPrice ? <span className="ra-star">◆</span> : null} <TierChip r={r} /> <span className="sg-muted">{r.sectorName}</span></span>
                <span className="ra-card-sub"><Stage r={r} /> {r.base ? <BaseChip r={r} /> : null} <Delta r={r} /></span>
              </span>
              <span className="ra-card-score"><b>{num(r.A1)}</b><RsSpark points={r.spark} w={56} h={18} /></span>
            </button>
            {open === r.ticker ? <RowDetail r={r} onSelectTicker={onSelectTicker} /> : null}
          </div>
        ))}
      </div>}
      {rows.length > shown.length ? <button type="button" className="sg-chip ra-more" onClick={() => setLimit((n) => n + PAGE)} data-testid="ra-more">Xem thêm ({rows.length - shown.length} mã)</button> : null}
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
  const [tier, setTier] = useState<TierFilter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [jump, setJump] = useState(0);
  const rows = useMemo(() => (data ? byTier(filterRows(data.rows, filter, sector), tier) : []), [data, filter, sector, tier]);
  const activeSet = useMemo(() => new Set(rows.map((r) => r.ticker)), [rows]);
  // bấm chấm trên bản đồ / chip "ai kéo": bỏ lọc nếu mã bị ẩn, mở thẻ, cuộn tới dòng đang hiển thị (bảng hoặc thẻ)
  const pick = (t: string) => {
    if (!rows.some((r) => r.ticker === t)) { setFilter("all"); setTier("all"); setSector(null); }
    setOpen(t); setJump((n) => n + 1);
  };
  useEffect(() => {
    if (!open || !jump) return;
    const el = [document.querySelector(`[data-testid="ra-row-${open}"]`), document.querySelector(`[data-testid="ra-card-${open}"]`)].find((x) => x && (x as HTMLElement).offsetParent !== null);
    (el as HTMLElement | undefined)?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }, [jump, open]);
  if (!data) return <div className="t1-state-msg" data-testid="ra-state">{error ? `Không tải được Radar dẫn dắt: ${error.message}` : isLoading ? "Đang tải Radar dẫn dắt…" : "Chưa có dữ liệu."}</div>;
  const secName = sector == null ? null : data.sectors.find((s) => s.code === sector)?.name ?? sector;
  const hasCap = data.rows.some((r) => r.tier);
  return (
    <div className="sg-root ra-root" data-testid="sector-radar">
      <GlassCard title="Radar dẫn dắt ngành" subtitle={`Phiên ${data.dataAsOf} · ${data.universe} mã (GTGD TB60 ≥ 5 tỷ, ≥ 252 phiên) · ${data.engine}`}
        right={<>
          <EvidenceBadge kind="descriptive" label={data.label} title="Xếp hạng mô tả. Kiểm định một lần 2025–2026 KHÔNG ĐẠT." testId="ra-evidence" />
          <button type="button" className="sg-icon-btn" aria-label="Tải lại" onClick={() => { void refresh(); }} disabled={isValidating}><RefreshCw size={14} /></button>
        </>}>
        <Kpis doc={data} />
        {data.shares.hose < 100 ? <GlassAlert tone="warn">Chỉ có số cổ phiếu cho {data.shares.hose} mã HOSE: vai trò trụ và đóng góp VN-Index chưa đầy đủ.</GlassAlert> : null}
        {hasCap ? (
          <>
            <div className="sg-h ra-gap">Bản đồ dẫn dắt × vốn hoá</div>
            <p className="sg-muted ra-lead">Mỗi chấm là một mã. Càng sang phải = càng mạnh hơn ngành so với các mã <b>cùng cỡ vốn hoá</b> (RS mã nhỏ dao động gấp 3 lần mã lớn, nên so cùng cỡ mới công bằng).</p>
            <LeaderMap rows={data.rows} active={activeSet} selected={open} onPick={pick} />
          </>
        ) : <GlassAlert tone="neutral">Chưa có vốn hoá VNDirect cho phiên này: bản đồ và nhóm vốn hoá tạm ẩn.</GlassAlert>}
      </GlassCard>
      <GlassCard level={2} title="Ai kéo ngành" testId="ra-flow-card"
        subtitle="RS20 so VN-Index tính hai cách: bình quân đều (mọi mã như nhau) và theo vốn hoá (mã lớn nặng hơn). Lệch nhau = cổ phiếu lớn và nhỏ đang đi ngược chiều. Bấm tên ngành để lọc.">
        <SectorFlow sectors={data.sectors} selected={sector} onSelect={setSector} onPickTicker={pick} />
        <details className="ra-details" open>
          <summary>Bảng điểm ngành chi tiết</summary>
          <SectorTable sectors={data.sectors} selected={sector} onSelect={setSector} />
        </details>
      </GlassCard>
      <GlassCard level={2} title={secName ? `Mã · ${secName}` : "Mã"} testId="ra-stocks"
        subtitle="A1 = 0,75 × điểm mã + 0,25 × điểm ngành. Vốn hoá, giai đoạn và nền SEPA là lớp mô tả, không cộng vào điểm. ◆ = RS dẫn trước giá. Bấm một dòng để xem lý do và bằng chứng ngược chiều.">
        <div className="sg-controls">
          <div className="sg-seg" role="group" aria-label="Nhóm vốn hoá">
            {TIER_TABS.map((t) => <button key={t.id} type="button" aria-pressed={tier === t.id} className={tier === t.id ? "sg-seg-on" : ""} onClick={() => setTier(t.id)} data-testid={`ra-tier-${t.id}`}>{t.label}</button>)}
          </div>
          <div className="sg-seg" role="group" aria-label="Lọc mã">
            {FILTERS.map((f) => <button key={f.id} type="button" aria-pressed={filter === f.id} className={filter === f.id ? "sg-seg-on" : ""} onClick={() => setFilter(f.id)} data-testid={`ra-filter-${f.id}`}>{f.label}</button>)}
          </div>
          {sector != null ? <button type="button" className="sg-chip" onClick={() => setSector(null)} data-testid="ra-clear-sector">Bỏ lọc ngành ×</button> : null}
        </div>
        <StockList key={`${filter}:${sector}:${tier}`} rows={rows} open={open} setOpen={setOpen} onSelectTicker={onSelectTicker} />
      </GlassCard>
      <PortfolioCard doc={data} onSelectTicker={onSelectTicker} />
      <LedgerCard doc={data} />
    </div>
  );
}
