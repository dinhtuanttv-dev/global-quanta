// Trading Matrix — Trụ chỉ số (spec §6.8) theo chuẩn Index Movers quốc tế (IM1–IM4, 05/12/2026, docs/index-movers/00).
// 1. Đối chiếu + ⓘ công thức  2. Độ tập trung (IM3)  3. Cầu nối theo ngành bằng mức VN-Index (IM1)
// 4. Đường đóng góp trong phiên (IM4, chỉ "Trong phiên")  5. Bảng trụ kéo / đè xếp theo |điểm| + dòng đối chiếu (IM2).
// Cùng số của /index-impact (c_i = I(t−1)·(P − R̃)·N / Σ R̃·N); không thêm mô hình. Bấm mã -> chọn mã; bấm ngành -> lọc bảng trụ.
import { useMemo, useState } from "react";
import type { IndexImpactDoc } from "../../../../hooks/useTradingMatrix";
import { vn, when } from "./MatrixCards";
import { buildBridge, concentration, moverGroups, pathSeries, reconcile, type Bridge, type MoverRow, type PathSeries } from "./indexMovers";

const UP = "#34d399", DOWN = "#fb7185", NEUTRAL = "#c9d1d8", MUTED = "#9aa5ae";
const sgn = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${vn(Math.abs(v), d)}`);
const tone = (v: number) => (v > 0 ? "text-emerald-300" : v < 0 ? "text-rose-300" : "text-slate-300");
const hhmm = (iso: string | number | null | undefined) => (iso == null || iso === "" ? "—" : new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }));

/** Dòng đối chiếu: tổng tính được so VN-Index thật, cùng đơn vị điểm chỉ số (bỏ "điểm %" gây khó đọc). */
function CheckLine({ data, onInfo, info }: { data: IndexImpactDoc; onInfo: () => void; info: boolean }) {
  const c = data.check;
  const ok = c?.status === "MATCH";
  const diff = c?.actualPoints != null ? c.actualPoints - c.predictedPoints : null;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-300">
      <span>{data.horizon === "intraday" ? <>Trong phiên {when(data.date)} · giá lúc {hhmm(data.asOf)}{data.refreshing ? " (đang làm mới)" : ""}</> : <>Phiên {when(data.date)}</>}</span>
      <span>· Tổng đóng góp tính được <b className="font-mono">{c ? sgn(c.predictedPoints) : "—"}</b> điểm</span>
      {c?.actualPoints != null && <span>· VN-Index {data.horizon === "intraday" ? "hiện tại" : "thật"} <b className="font-mono">{sgn(c.actualPoints)}</b> điểm</span>}
      {c && <span className={`rounded px-1.5 ${ok ? "text-emerald-300 bg-emerald-500/10" : "text-amber-300 bg-amber-500/10"}`} data-testid="mx-impact-check"
        title={c.diffPp != null ? `Chênh ${vn(c.diffPp, 3)} điểm phần trăm; ngưỡng khớp 0,05` : undefined}>
        {ok ? `✓ khớp (chênh ${vn(Math.abs(diff ?? 0), 2)} điểm)` : c.status === "NO_INDEX" ? "chưa có VN-Index phiên này" : `⚠ chênh ${vn(Math.abs(diff ?? 0), 2)} điểm — có thể thiếu sự kiện quyền / mã mới`}
      </span>}
      <button type="button" onClick={onInfo} aria-expanded={info} aria-controls="mx-impact-method" data-testid="mx-impact-info"
        className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-white/15 text-[11px] text-slate-300 hover:text-slate-50" title="Cách tính">ⓘ</button>
      {data.lastError && <span className="text-amber-300">· đang dùng bản {Math.round((data.ageSec ?? 0) / 60)} phút trước ({data.lastError})</span>}
    </p>
  );
}

function Method({ data }: { data: IndexImpactDoc }) {
  return (
    <div id="mx-impact-method" className="space-y-1 rounded-lg border border-white/10 bg-white/[0.02] p-2.5 text-[11px] text-slate-300" data-testid="mx-impact-method">
      <p><b className="text-slate-100">Điểm đóng góp</b> của mã i = VN-Index phiên trước × (giá − giá tham chiếu) × số cổ phiếu ÷ tổng vốn hoá tham chiếu toàn sàn HOSE.
        Giá tham chiếu được điều chỉnh khi có sự kiện quyền (cổ tức tiền, cổ phiếu thưởng) để không tính sụt giá giả.</p>
      <p><b className="text-slate-100">% biến động</b> = điểm của mã ÷ mức thay đổi của VN-Index (thật nếu có). Không chia khi chỉ số đổi dưới 0,5 điểm.</p>
      <p className="text-slate-400">{data.method}</p>
      <p className="text-slate-400">Số cổ phiếu: {data.sharesSource}{data.sharesAsOf ? ` (${when(data.sharesAsOf.slice(0, 10))})` : ""} · {data.coverage.symbols}/{data.coverage.of} mã HOSE
        {data.coverage.missing.length ? ` · thiếu: ${data.coverage.missing.slice(0, 6).join(", ")}${data.coverage.missing.length > 6 ? "…" : ""}` : ""}{data.sharesWarning ? ` · dùng bản lưu (${data.sharesWarning})` : ""}</p>
      <p className="text-slate-400">VN30 trong dòng tập trung = thành phần hiện tại ({data.vn30?.source ?? "chưa tải được"}); {data.vn30Note}</p>
    </div>
  );
}

/** IM3 — một dòng: kéo / đè, độ tập trung 5 mã, VN30 vs ngoài VN30, số mã tăng / giảm. */
function ConcentrationLine({ data }: { data: IndexImpactDoc }) {
  const c = concentration(data);
  const chip = "inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5";
  return (
    <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-300" data-testid="mx-impact-conc">
      <span className={chip}>Kéo <b className={`font-mono ${tone(1)}`}>{sgn(c.pull)}</b> · Đè <b className={`font-mono ${tone(-1)}`}>{sgn(c.drag)}</b> điểm</span>
      {c.top5Share != null && <span className={chip} title="Tổng |điểm| của 5 mã tác động lớn nhất ÷ tổng |điểm| toàn sàn">5 mã lớn nhất chiếm <b className="font-mono text-slate-100">{vn(c.top5Share, 0)}%</b> tác động</span>}
      {c.vn30 != null && <span className={chip} data-testid="mx-impact-vn30" title="Theo thành phần VN30 hiện tại">VN30 <b className={`font-mono ${tone(c.vn30)}`}>{sgn(c.vn30)}</b> · ngoài VN30 <b className={`font-mono ${tone(c.nonVn30 ?? 0)}`}>{sgn(c.nonVn30)}</b></span>}
      <span className={chip}><b className="text-emerald-300">{c.up}</b> tăng · <b className="text-rose-300">{c.down}</b> giảm · <b className="text-slate-200">{c.flat}</b> đứng</span>
    </div>
  );
}

/** IM1 — cầu nối ngang theo ngành, trục = mức VN-Index. */
function SectorBridge({ b, data, active, onPick }: { b: Bridge; data: IndexImpactDoc; active: string | null; onPick: (industry: string | null) => void }) {
  const X = (v: number) => ((v - b.lo) / (b.hi - b.lo)) * 100;
  const ticks = useMemo(() => {
    const span = b.hi - b.lo, raw = span / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
    const out: number[] = []; for (let v = Math.ceil(b.lo / step) * step; v <= b.hi; v += step) out.push(v); return out;
  }, [b.lo, b.hi]);
  const endLabel = data.horizon === "intraday" ? `VN-Index lúc ${hhmm(data.indexAsOf ?? data.asOf)}` : `Đóng cửa ${when(data.date)}`;
  const row = "grid grid-cols-[minmax(7rem,11rem)_1fr_4.2rem] items-center gap-2 text-[11px]";
  const Marker = ({ label, v, testId }: { label: string; v: number; testId: string }) => (
    <div className={row} data-testid={testId}>
      <span className="truncate font-semibold text-slate-100">{label}</span>
      <span className="relative h-5"><i className="absolute inset-y-0 w-[2px] rounded" style={{ left: `calc(${X(v)}% - 1px)`, background: NEUTRAL }} /></span>
      <span className="text-right font-mono font-semibold text-slate-100">{vn(v, 2)}</span>
    </div>
  );
  return (
    <div className="space-y-0.5" data-testid="mx-bridge" role="group" aria-label={`Cầu nối VN-Index theo ngành: ${vn(b.start, 2)} → ${vn(b.end, 2)}`}>
      <div className="flex items-baseline justify-between gap-2 text-[11px] text-slate-400">
        <span>Cầu nối VN-Index theo ngành (điểm chỉ số){b.estimated ? " · điểm cuối là ước tính" : ""}</span>
        <span>Bấm ngành để xem các mã của ngành</span>
      </div>
      <div className={`${row} text-slate-500`} aria-hidden>
        <span />
        <span className="relative h-4">{ticks.map((t) => <span key={t} className="absolute -translate-x-1/2 font-mono text-[10px]" style={{ left: `${X(t)}%` }}>{vn(t, 0)}</span>)}</span>
        <span />
      </div>
      <Marker label={data.prevSession ? `Đóng cửa ${when(data.prevSession)}` : "Đóng cửa phiên trước"} v={b.start} testId="mx-bridge-start" />
      {b.steps.map((s) => {
        const l = X(Math.min(s.from, s.to)), w = Math.max(0.4, Math.abs(X(s.to) - X(s.from)));
        const color = s.kind === "residual" ? MUTED : s.v >= 0 ? UP : DOWN;
        const clickable = s.kind === "sector";
        const on = active === s.key;
        const inner = <>
          <span className={`truncate text-left ${on ? "font-semibold text-slate-50" : "text-slate-200"}`}>{s.label}</span>
          <span className="relative h-5">
            {ticks.map((t) => <i key={t} className="absolute inset-y-0 w-px bg-white/[0.06]" style={{ left: `${X(t)}%` }} />)}
            <i className="absolute inset-y-[3px] w-px bg-white/20" style={{ left: `${X(s.from)}%` }} />
            <i className="absolute inset-y-[3px] rounded-sm" style={{ left: `${l}%`, width: `${w}%`, background: color, opacity: s.kind === "sector" ? 0.85 : 0.5, backgroundImage: s.kind === "residual" ? "repeating-linear-gradient(135deg, rgba(0,0,0,0.35) 0 3px, transparent 3px 6px)" : undefined }} />
          </span>
          <span className={`text-right font-mono ${s.kind === "residual" ? "text-slate-400" : tone(s.v)}`}>{sgn(s.v)}</span>
        </>;
        return clickable
          ? <button key={s.key} type="button" className={`${row} w-full rounded hover:bg-white/[0.04] ${on ? "bg-white/[0.06]" : ""}`} title={s.title} aria-pressed={on}
              data-testid={`mx-bridge-${s.key}`} onClick={() => onPick(on ? null : s.key)}>{inner}</button>
          : <div key={s.key} className={row} title={s.title} data-testid={`mx-bridge-${s.key === "__residual" ? "residual" : "other"}`}>{inner}</div>;
      })}
      <Marker label={endLabel} v={b.end} testId="mx-bridge-end" />
    </div>
  );
}

/** IM4 — đường đóng góp cộng dồn trong phiên (mỗi ảnh chụp ~5 phút). */
function IntradayPath({ data }: { data: IndexImpactDoc }) {
  const s = pathSeries(data);
  if (!s) return data.horizon === "intraday"
    ? <p className="text-[11px] text-slate-500" data-testid="mx-path-empty">Đường trong phiên hiện khi có từ 2 ảnh chụp (mỗi ~5 phút).</p>
    : null;
  const W = 760, H = 170, L = 36, R = 56, T = 8, B = 18;
  const all = [s.total, ...(s.actual ? [s.actual] : []), ...s.movers];
  const ts = all.flatMap((x) => x.pts.map((p) => p.t)), vs = all.flatMap((x) => x.pts.map((p) => p.v)).concat(0);
  const t0 = Math.min(...ts), t1 = Math.max(...ts), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1;
  const Xp = (t: number) => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R), Yp = (v: number) => T + ((hi - v) / span) * (H - T - B);
  const d = (x: PathSeries) => x.pts.map((p, i) => `${i ? "L" : "M"}${Xp(p.t).toFixed(1)},${Yp(p.v).toFixed(1)}`).join(" ");
  const label = (x: PathSeries, color: string, bold = false) => <text x={W - R + 4} y={Yp(x.last) + 3} fontSize={10} fill={color} fontWeight={bold ? 700 : 400}>{x.label === "Tổng ước tính" ? "Tổng" : x.label === "VN-Index thật" ? "VNI" : x.label}</text>;
  return (
    <div data-testid="mx-path">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11px] text-slate-400">
        <span>Đóng góp cộng dồn trong phiên (điểm) · {s.total.pts.length} ảnh chụp {hhmm(t0)}–{hhmm(t1)}</span>
        <span className="flex items-center gap-3"><span><i className="mr-1 inline-block h-0.5 w-3 align-middle" style={{ background: NEUTRAL }} />Tổng ước tính</span>{s.actual && <span><i className="mr-1 inline-block w-3 border-t border-dashed align-middle" style={{ borderColor: MUTED }} />VN-Index</span>}<span>5 trụ lớn nhất hiện tại</span></span>
      </div>
      <div className="overflow-x-auto"><svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" style={{ minWidth: 560 }} role="img" aria-label={`Đóng góp trong phiên: tổng ${sgn(s.total.last)} điểm`}>
        <line x1={L} x2={W - R} y1={Yp(0)} y2={Yp(0)} stroke="rgba(148,163,184,0.35)" />
        {[lo, hi].map((v) => <text key={v} x={L - 4} y={Yp(v) + 3} fontSize={10} fill={MUTED} textAnchor="end">{sgn(v, 1)}</text>)}
        <text x={L} y={H - 4} fontSize={10} fill={MUTED}>{hhmm(t0)}</text><text x={W - R} y={H - 4} fontSize={10} fill={MUTED} textAnchor="end">{hhmm(t1)}</text>
        {s.movers.map((m) => <g key={m.key}><path d={d(m)} fill="none" stroke={m.last >= 0 ? UP : DOWN} strokeOpacity={0.55} strokeWidth={1.2} />{label(m, m.last >= 0 ? UP : DOWN)}</g>)}
        {s.actual && <path d={d(s.actual)} fill="none" stroke={MUTED} strokeDasharray="4 3" strokeWidth={1.2} />}
        <path d={d(s.total)} fill="none" stroke={NEUTRAL} strokeWidth={2} />{label(s.total, NEUTRAL, true)}
      </svg></div>
    </div>
  );
}

/** IM2 — bảng trụ chỉ số: nhóm kéo + nhóm đè (5 / 10 mã mỗi chiều), thanh hai chiều quanh 0, dòng đối chiếu. */
function MoversTable({ data, industry, onSelect, onIndustry, onClear }: { data: IndexImpactDoc; industry: string | null; onSelect: (t: string) => void; onIndustry: (n: string | null) => void; onClear: () => void }) {
  const [n, setN] = useState<5 | 10>(5);
  const { pull, drag } = moverGroups(data, n, industry);
  const rows = [...pull, ...drag];
  const rec = reconcile(data, rows, industry);
  const max = Math.max(0.01, ...rows.map((r) => Math.abs(r.points)));
  const line = (r: MoverRow) => {
    const w = (Math.abs(r.points) / max) * 50;
    return (
                <tr key={r.symbol} className="border-b border-white/5" data-testid={`mx-mover-${r.symbol}`}
                  title={r.adjusted ? `Tham chiếu điều chỉnh ${r.adjusted.label}` : undefined}>
                  <td className="px-2 py-1 font-mono text-slate-500">{r.rank}</td>
                  <td className="px-2 py-1"><button type="button" onClick={() => onSelect(r.symbol)} className="font-semibold text-slate-50 hover:underline" aria-label={`Chọn ${r.symbol}`}>{r.symbol}</button>
                    {r.vn30 && <span className="ml-1 text-[10px] text-slate-500">VN30</span>}</td>
                  <td className="hidden max-w-[11rem] truncate px-2 py-1 text-slate-400 md:table-cell">{r.industry}</td>
                  <td className="hidden px-2 py-1 text-right font-mono text-slate-200 sm:table-cell">{vn(r.close / 1000, 2)}</td>
                  <td className={`px-2 py-1 text-right font-mono ${tone(r.changePct)}`}>{sgn(r.changePct)}%</td>
                  <td className="hidden px-2 py-1 text-right font-mono text-slate-300 sm:table-cell">{vn(r.weightPct, 2)}%</td>
                  <td className="px-2 py-1">
                    <span className="grid grid-cols-[1fr_3.4rem] items-center gap-1.5">
                      <span className="relative h-2.5 min-w-[90px] rounded-sm bg-white/[0.04]" aria-hidden>
                        <i className="absolute inset-y-0 left-1/2 w-px bg-white/25" />
                        <i className="absolute inset-y-0 rounded-sm" style={{ left: r.points >= 0 ? "50%" : `${50 - w}%`, width: `${w}%`, background: r.points >= 0 ? UP : DOWN, opacity: 0.85 }} />
                      </span>
                      <b className={`text-right font-mono font-medium ${tone(r.points)}`}>{sgn(r.points)}</b>
                    </span>
                  </td>
                  <td className="px-2 py-1 text-right font-mono text-slate-300">{r.share == null ? "—" : `${sgn(r.share, 0)}%`}</td>
                </tr>
    );
  };
  const group = (title: string, list: MoverRow[], testId: string) => [
    <tr key={`${testId}-h`} data-testid={testId}><td colSpan={8} className={`px-2 pt-2 pb-0.5 text-[11px] font-semibold ${testId.endsWith("pull") ? "text-emerald-300" : "text-rose-300"}`}>{title}</td></tr>,
    ...(list.length ? list.map((r) => line(r)) : [<tr key={`${testId}-0`}><td colSpan={8} className="px-2 py-1 text-slate-500">Không có mã.</td></tr>]),
  ];
  const th = "px-2 py-1 font-normal text-slate-400 whitespace-nowrap";
  return (
    <div className="space-y-1.5" data-testid="mx-movers-table">
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="font-semibold text-slate-100">Trụ chỉ số{industry ? ` · ${industry}` : ""}</span>
        <span className="text-slate-400">kéo / đè lớn nhất theo điểm đóng góp</span>
        <span role="group" aria-label="Số mã mỗi chiều" className="ml-auto inline-flex overflow-hidden rounded-full border border-white/10">
          {([5, 10] as const).map((k) => <button key={k} type="button" aria-pressed={n === k} onClick={() => setN(k)} data-testid={`mx-movers-top${k}`}
            className={`px-2.5 py-0.5 ${n === k ? "bg-white/10 text-slate-50" : "text-slate-400"}`}>{k} mỗi chiều</button>)}
        </span>
        {industry && <>
          <button type="button" onClick={() => onIndustry(industry)} className="rounded-full border border-white/10 px-2 py-0.5 text-slate-300 hover:text-slate-50" data-testid="mx-movers-filter-board">Lọc bảng giao dịch theo ngành →</button>
          <button type="button" onClick={onClear} className="rounded-full border border-white/10 px-2 py-0.5 text-slate-300 hover:text-slate-50" data-testid="mx-movers-clear">Toàn sàn ✕</button>
        </>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[11px]">
          <thead><tr className="border-b border-white/10 text-left">
            <th className={th}>#</th><th className={th}>Mã</th><th className={`${th} hidden md:table-cell`}>Ngành</th>
            <th className={`${th} text-right hidden sm:table-cell`}>Giá</th><th className={`${th} text-right`}>% giá</th><th className={`${th} text-right hidden sm:table-cell`}>Tỷ trọng</th>
            <th className={`${th} text-center`}>Điểm đóng góp</th><th className={`${th} text-right`} title="Điểm của mã ÷ mức thay đổi VN-Index">% biến động</th>
          </tr></thead>
          <tbody>
            {group(`Kéo chỉ số tăng (${pull.length})`, pull, "mx-movers-pull")}
            {group(`Đè chỉ số giảm (${drag.length})`, drag, "mx-movers-drag")}
          </tbody>
          {rec && <tfoot className="text-slate-300" data-testid="mx-movers-reconcile">
            <tr className="border-t border-white/10"><td colSpan={6} className="px-2 py-1 text-slate-400">{rec.shownN} mã hiển thị</td><td className={`px-2 py-1 text-right font-mono ${tone(rec.shown)}`}>{sgn(rec.shown)}</td><td /></tr>
            <tr><td colSpan={6} className="px-2 py-1 text-slate-400">{rec.restN} mã còn lại{industry ? " của ngành" : ""}</td><td className={`px-2 py-1 text-right font-mono ${tone(rec.rest)}`}>{sgn(rec.rest)}</td><td /></tr>
            <tr className="border-t border-white/10"><td colSpan={6} className="px-2 py-1 font-semibold text-slate-100">{industry ? `Tổng ngành ${industry}` : "Tổng đóng góp tính được"}</td><td className="px-2 py-1 text-right font-mono font-semibold text-slate-100">{sgn(rec.predicted)}</td><td /></tr>
            {rec.actual != null && <tr><td colSpan={6} className="px-2 py-1 text-slate-400">VN-Index {data.horizon === "intraday" ? "hiện tại" : "thật"} · chênh {sgn(rec.diff)} điểm</td><td className="px-2 py-1 text-right font-mono text-slate-100">{sgn(rec.actual)}</td><td /></tr>}
          </tfoot>}
        </table>
      </div>
    </div>
  );
}

export default function IndexImpactTable({ data, onSelect, onIndustry }: { data: IndexImpactDoc; onSelect: (t: string) => void; onIndustry: (n: string | null) => void }) {
  const [info, setInfo] = useState(false);
  const [sector, setSector] = useState<string | null>(null);
  const bridge = useMemo(() => (data.items?.length ? buildBridge(data) : null), [data]);
  if (data.live === false || data.pending) return <p className="text-[11px] text-slate-400" data-testid="mx-impact-pending">{data.reason}</p>;
  if (!data.items?.length) return <p className="text-[11px] text-slate-400" data-testid="mx-impact-pending">Chưa có dữ liệu trụ chỉ số cho phiên này.</p>;
  return (
    <div className="space-y-3" data-testid="mx-impact">
      <CheckLine data={data} info={info} onInfo={() => setInfo((v) => !v)} />
      {data.horizon === "intraday" && (
        <p className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-300" data-testid="mx-impact-estimate">
          Ước tính từ giá khớp lúc {hhmm(data.asOf)} (làm mới ~5 phút) — <b className="text-slate-100">không phải số chính thức</b> của HOSE; số chốt xem ở "Phiên đã chốt" sau 15:00.
        </p>
      )}
      {info && <Method data={data} />}
      <ConcentrationLine data={data} />
      {bridge && <SectorBridge b={bridge} data={data} active={sector} onPick={setSector} />}
      <IntradayPath data={data} />
      <MoversTable data={data} industry={sector} onSelect={onSelect} onIndustry={onIndustry} onClear={() => setSector(null)} />
    </div>
  );
}
