// Nhóm cổ phiếu NG-v1 (17/12/2026, docs/nhom-co-phieu) — tab con trong tab Ngành, chỉ hiện khi Gateway bật FEATURE_STOCK_GROUPS.
// Đọc toàn cảnh + bảng nhóm (RS, độ rộng, tập trung, dòng tiền, khối ngoại, thoát hàng, RRG) + chi tiết biện chứng từng nhóm + sổ NG-r1.
import { Fragment, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { EvidenceBadge, GlassAlert, GlassCard } from "../../../shared/glass";
import { useStockGroups } from "../../../../hooks/useStockGroups";
import type { GroupFamily, GroupRow, GroupScope, StockGroupsDoc } from "../../../../lib/stockGroups/types";
import { dialectic, marketRead, num, pct, signedPct, sortRows, type SortKey } from "../../../../lib/stockGroups/read";
import "./stock-groups.css";

const QUAD_VI = { LEADING: "Dẫn dắt", WEAKENING: "Suy yếu", IMPROVING: "Cải thiện", LAGGING: "Tụt hậu" } as const;
const tone = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "" : x > 0 ? "sg-pos" : x < 0 ? "sg-neg" : "");

function Spark({ points }: { points: [string, number][] }) {
  if (points.length < 2) return <span className="sg-muted">—</span>;
  const ys = points.map((p) => p[1]), lo = Math.min(...ys, 100), hi = Math.max(...ys, 100), W = 96, H = 26;
  const x = (i: number) => (i / (points.length - 1)) * W, y = (v: number) => H - ((v - lo) / (hi - lo || 1)) * H;
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
  const up = ys[ys.length - 1] >= 100;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-label="Đường RS so VN-Index" className="sg-spark">
      <line x1={0} x2={W} y1={y(100)} y2={y(100)} className="sg-spark-base" />
      <path d={d} className={up ? "sg-spark-up" : "sg-spark-down"} />
    </svg>
  );
}

function ReadCard({ rows, onSelectTicker }: { rows: GroupRow[]; onSelectTicker: (t: string) => void }) {
  const r = useMemo(() => marketRead(rows), [rows]);
  // Biện chứng: nhóm mạnh -> nêu phản biện; nhóm yếu -> nêu điểm sáng (bỏ câu chỉ nhắc lại RS).
  const line = (g: GroupRow, strong: boolean) => {
    const d = dialectic(g);
    const other = strong ? d.cons.find((x) => !x.startsWith("Yếu hơn VN-Index")) : d.pros.find((x) => !x.startsWith("Mạnh hơn VN-Index"));
    return (
      <li key={g.id}>
        <b>{g.label}</b> <span className={tone(g.rs[20])}>{signedPct(g.rs[20])}</span> · <i>{d.verdict}</i>
        {other ? <span className="sg-muted"> — {strong ? "phản biện" : "điểm sáng"}: {other}</span> : null}
        {g.leaders[0] ? <> · dẫn dắt <button type="button" className="sg-link" onClick={() => onSelectTicker(g.leaders[0].symbol)}>{g.leaders[0].symbol}</button></> : null}
      </li>
    );
  };
  return (
    <GlassCard level={2} title="Đọc nhanh" testId="sg-read">
      <div className="sg-read-grid">
        <div><div className="sg-h">Mạnh nhất (RS20)</div><ul className="sg-list">{r.strongest.map((g) => line(g, true))}</ul></div>
        <div><div className="sg-h">Yếu nhất (RS20)</div><ul className="sg-list">{r.weakest.map((g) => line(g, false))}</ul></div>
      </div>
      <ul className="sg-list sg-notes">
        {r.size ? <li data-testid="sg-size">{r.size}</li> : null}
        {r.foreign ? <li>{r.foreign}</li> : null}
        {r.transfer ? <li data-testid="sg-transfer">{r.transfer}</li> : <li className="sg-muted">Nhóm Gốc HNX chưa có mã (chuyển sàn HNX → HOSE có hiệu lực từ 28/12/2026).</li>}
      </ul>
    </GlassCard>
  );
}

function Detail({ g, onSelectTicker }: { g: GroupRow; onSelectTicker: (t: string) => void }) {
  const d = dialectic(g);
  return (
    <div className="sg-detail" data-testid={`sg-detail-${g.id}`}>
      <div className="sg-detail-grid">
        <div>
          <div className="sg-h">Ủng hộ</div>
          {d.pros.length ? <ul className="sg-list sg-pros">{d.pros.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="sg-muted">Chưa có điểm ủng hộ rõ.</p>}
        </div>
        <div>
          <div className="sg-h">Phản biện</div>
          {d.cons.length ? <ul className="sg-list sg-cons">{d.cons.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="sg-muted">Chưa có điểm phản biện rõ.</p>}
        </div>
        <div>
          <div className="sg-h">Mã dẫn dắt (RS20)</div>
          <ul className="sg-list">
            {g.leaders.map((l) => <li key={l.symbol}><button type="button" className="sg-link" onClick={() => onSelectTicker(l.symbol)}>{l.symbol}</button> <span className={tone(l.rs20)}>{signedPct(l.rs20)}</span></li>)}
          </ul>
        </div>
      </div>
      <div className="sg-kv">
        <span>Lợi suất 5/20/65/130: {[5, 20, 65, 130].map((h) => signedPct(g.ret[h as 5])).join(" · ")}</span>
        <span>Trên MA200: {pct(g.breadth.ma200, 0)}</span>
        <span>Trần / sàn phiên cuối: {g.breadth.ceiling} / {g.breadth.floor}</span>
        <span>FlowGain: {num(g.flow.flowGain, 2)} · HHI: {num(g.flow.hhi, 3)}</span>
        <span>Khối ngoại phiên cuối: {num(g.foreign.netBn, 1)} tỷ · % mã ròng mua: {pct(g.foreign.breadth, 0)}</span>
        <span>Amihud (trung vị): {num(g.exit.amihud, 3)} · Thoả thuận 20 phiên: {pct(g.exit.dealShare20, 0)}</span>
        {g.rrg ? <span>RRG: {QUAD_VI[g.rrg.quadrant]} (tỷ lệ {num(g.rrg.ratio, 1)}, động lượng {num(g.rrg.momentum, 1)})</span> : <span className="sg-muted">RRG: chưa đủ tuần</span>}
      </div>
      <div className="sg-members">
        <span className="sg-muted">Thành phần ({g.n}{g.symbols.length < g.n ? `, hiện ${g.symbols.length} mã thanh khoản nhất` : ""}):</span>
        {g.symbols.slice(0, 60).map((s) => <button key={s} type="button" className="sg-chip" onClick={() => onSelectTicker(s)}>{s}</button>)}
      </div>
    </div>
  );
}

const COLS: { key: SortKey | null; label: string; title: string }[] = [
  { key: null, label: "Nhóm", title: "Nhóm cổ phiếu" },
  { key: "n", label: "Số mã", title: "Số mã trong phạm vi đang xem" },
  { key: "rs5", label: "RS5", title: "Lợi suất nhóm − VN-Index, 5 phiên" },
  { key: "rs20", label: "RS20", title: "Lợi suất nhóm − VN-Index, 20 phiên" },
  { key: "rs65", label: "RS65", title: "65 phiên" },
  { key: "rs130", label: "RS130", title: "130 phiên" },
  { key: null, label: "RS 130 phiên", title: "Đường RS (nhóm / VN-Index, = 100 tại đầu cửa sổ)" },
  { key: "ma50", label: "> MA50", title: "% mã trên MA50" },
  { key: null, label: "Đỉnh / đáy", title: "Số mã lập đỉnh / đáy 52 tuần (hoặc cửa sổ ngắn hơn nếu kho chưa đủ)" },
  { key: "gap", label: "Gap top 3", title: "RS20 − RS20 khi bỏ 3 mã GTGD lớn nhất. Dương lớn = do vài mã kéo" },
  { key: "flowBreadth", label: "Độ rộng tiền", title: "% mã có GTGD > 1,5 × trung vị 20 phiên và giá tăng" },
  { key: "share", label: "Thị phần GTGD", title: "Tỷ trọng GTGD 20 phiên của nhóm trong toàn thị trường" },
  { key: "foreign", label: "Ngoại 20p", title: "Khối ngoại ròng 20 phiên (tỷ đồng) · số phiên ròng mua / 10" },
  { key: "exit", label: "Thoát 10 tỷ", title: "Số phiên bán 10 tỷ ở 20 % thanh khoản (trung vị nhóm)" },
  { key: null, label: "RRG", title: "Góc phần tư RRG tuần" },
];

function GroupTable({ rows, onSelectTicker }: { rows: GroupRow[]; onSelectTicker: (t: string) => void }) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "rs20", desc: true });
  const [open, setOpen] = useState<string | null>(null);
  const sorted = useMemo(() => sortRows(rows, sort.key, sort.desc), [rows, sort]);
  return (
    <div className="sg-table-wrap">
      <table className="sg-table" data-testid="sg-table">
        <thead>
          <tr>{COLS.map((c) => (
            <th key={c.label} title={c.title} aria-sort={c.key && sort.key === c.key ? (sort.desc ? "descending" : "ascending") : undefined}>
              {c.key ? <button type="button" className="sg-th-btn" onClick={() => setSort((s) => ({ key: c.key as SortKey, desc: s.key === c.key ? !s.desc : true }))}>{c.label}{sort.key === c.key ? (sort.desc ? " ↓" : " ↑") : ""}</button> : c.label}
            </th>
          ))}</tr>
        </thead>
        <tbody>
          {sorted.map((g) => (
            <Fragment key={g.id}>
              <tr className={open === g.id ? "sg-row sg-row-open" : "sg-row"} data-testid={`sg-row-${g.id}`} onClick={() => setOpen((o) => (o === g.id ? null : g.id))}>
                <td className="sg-name">{g.label}{g.thin ? <span className="sg-flag" title="Ít hơn 5 mã: số liệu dễ nhiễu">ít mã</span> : null}</td>
                <td>{g.n}</td>
                {[5, 20, 65, 130].map((h) => <td key={h} className={tone(g.rs[h as 5])}>{signedPct(g.rs[h as 5])}</td>)}
                <td><Spark points={g.spark} /></td>
                <td>{pct(g.breadth.ma50, 0)}</td>
                <td>{g.breadth.nh52} / {g.breadth.nl52}</td>
                <td className={g.concentration.leadershipGap != null && g.concentration.leadershipGap >= 0.03 ? "sg-warn" : ""}>{signedPct(g.concentration.leadershipGap)}</td>
                <td>{pct(g.flow.flowBreadth, 0)}</td>
                <td>{pct(g.flow.valueShare20, 1)}</td>
                <td className={tone(g.foreign.net20Bn)}>{num(g.foreign.net20Bn, 0)} · {g.foreign.persistence10}/10</td>
                <td className={g.exit.days10Bn != null && g.exit.days10Bn > 5 ? "sg-warn" : ""}>{num(g.exit.days10Bn, 1)}</td>
                <td>{g.rrg ? QUAD_VI[g.rrg.quadrant] : "—"}</td>
              </tr>
              {open === g.id ? <tr className="sg-detail-row"><td colSpan={COLS.length}><Detail g={g} onSelectTicker={onSelectTicker} /></td></tr> : null}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LedgerCard({ doc }: { doc: StockGroupsDoc }) {
  const L = doc.ledger;
  return (
    <GlassCard level={2} title={`Sổ ghi tiến ${L.prereg}`} subtitle={L.startedAt ? `Ghi từ ${L.startedAt} · ${L.totalRecords} bản ghi · băm ${L.hash}` : "Chưa có bản ghi (sổ bắt đầu từ phiên đầu tiên tính năng chạy)"}
      right={<EvidenceBadge kind="exploratory" label="Đang theo dõi, chưa kiểm định" />} testId="sg-ledger">
      <div className="sg-table-wrap">
        <table className="sg-table sg-ledger">
          <thead><tr><th>Giả thuyết</th><th>Luật (chốt trước)</th><th>h</th><th>Đã chấm</th><th>Cửa sổ</th><th>TB vượt trội</th><th>t</th><th>Tỷ lệ thắng</th><th>Hôm nay chọn</th><th>Trạng thái</th></tr></thead>
          <tbody>
            {L.hypotheses.map((h) => (
              <tr key={h.id} data-testid={`sg-hyp-${h.id}`}>
                <td><b>{h.id}</b> {h.name}</td><td className="sg-muted">{h.rule}</td><td>{h.h}</td><td>{h.records}{h.pending ? ` (+${h.pending} chờ)` : ""}</td>
                <td>{h.windows} / {h.minWindows}</td><td className={tone(h.mean)}>{signedPct(h.mean, 2)}</td><td>{num(h.tStat, 2)}</td><td>{pct(h.hitRate, 0)}</td>
                <td>{(doc.picksToday[h.id] ?? []).map((id) => doc.scopes.tradable.find((g) => g.id === id)?.label ?? id).join(", ") || "—"}</td>
                <td title={`Chấm sớm nhất ${h.earliest}, cần ≥ ${h.minWindows} cửa sổ không chồng lấn`}>{h.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sg-muted sg-foot">Vượt trội = lợi suất h phiên của nhóm được chọn − trung bình mọi nhóm đủ điều kiện (phạm vi giao dịch được, ≥ 5 mã). Tham số chốt trong docs/nhom-co-phieu/01_PREREG_NG-r1.md; không chỉnh theo kết quả.</p>
    </GlassCard>
  );
}

export default function StockGroupsPanel({ onSelectTicker }: { onSelectTicker: (t: string) => void }) {
  const { data, error, isLoading, isValidating, refresh } = useStockGroups(true);
  const [scope, setScope] = useState<GroupScope>("tradable");
  const [family, setFamily] = useState<GroupFamily | "all">("all");
  const rows = useMemo(() => (data ? data.scopes[scope].filter((g) => family === "all" || g.family === family) : []), [data, scope, family]);
  if (!data) return <div className="t1-state-msg" data-testid="sg-state">{error ? `Không tải được Nhóm cổ phiếu: ${error.message}` : isLoading ? "Đang tải Nhóm cổ phiếu…" : "Chưa có dữ liệu."}</div>;
  const q = data.quality;
  return (
    <div className="sg-root" data-testid="stock-groups">
      <GlassCard title="Nhóm cổ phiếu" subtitle={`Phiên ${data.asOf} · ${q.present} mã · ${q.sessions} phiên dữ liệu từ ${q.firstDate}`}
        right={<>
          <EvidenceBadge kind="descriptive" label={data.evidence} title="Số liệu mô tả. Giả thuyết giao dịch đang ở sổ ghi tiến NG-r1." testId="sg-evidence" />
          <button type="button" className="sg-icon-btn" aria-label="Tải lại" onClick={() => { void refresh(); }} disabled={isValidating}><RefreshCw size={14} /></button>
        </>}>
        <div className="sg-controls">
          <div className="sg-seg" role="group" aria-label="Phạm vi">
            {(["tradable", "all"] as GroupScope[]).map((s) => (
              <button key={s} type="button" aria-pressed={scope === s} className={scope === s ? "sg-seg-on" : ""} onClick={() => setScope(s)} data-testid={`sg-scope-${s}`}>
                {s === "tradable" ? "Giao dịch được (GTGD ≥ 5 tỷ)" : "Toàn thị trường"}
              </button>
            ))}
          </div>
          <div className="sg-seg" role="group" aria-label="Họ nhóm">
            {[{ id: "all", label: "Tất cả" }, ...data.families].map((f) => (
              <button key={f.id} type="button" aria-pressed={family === f.id} className={family === f.id ? "sg-seg-on" : ""} onClick={() => setFamily(f.id as GroupFamily | "all")} data-testid={`sg-family-${f.id}`}>{f.label}</button>
            ))}
          </div>
        </div>
        {q.missingShares > q.present * 0.2 ? <GlassAlert tone="warn">Thiếu số cổ phiếu cho {q.missingShares} mã: nhóm quy mô chưa đầy đủ.</GlassAlert> : null}
        {q.indexFallback || q.indexErrors.length ? <GlassAlert tone="neutral">Rổ chỉ số: {q.indexErrors.length ? `không lấy được ${q.indexErrors.length} mã nguồn` : "dùng bản lưu sớm nhất"}{q.indexAsOf ? ` (bản ${q.indexAsOf})` : ""}.</GlassAlert> : null}
        <ReadCard rows={data.scopes[scope]} onSelectTicker={onSelectTicker} />
        <GroupTable rows={rows} onSelectTicker={onSelectTicker} />
        <p className="sg-muted sg-foot">
          Chỉ số nhóm bình quân đều theo giá điều chỉnh, thành phần hiện tại (đường lịch sử có thiên lệch sống sót). Quy mô = số cổ phiếu VNDirect × giá đóng cửa ({q.sharesFetchedAt ? `cập nhật ${q.sharesFetchedAt.slice(0, 10)}` : "chưa rõ ngày"}), là ước tính.
          {q.shortHistory ? " Kho mới có dưới 250 phiên nên đỉnh / đáy dùng cửa sổ ngắn hơn 52 tuần." : ""} Bấm một dòng để xem lập luận ủng hộ / phản biện và thành phần.
        </p>
      </GlassCard>
      <LedgerCard doc={data} />
    </div>
  );
}
