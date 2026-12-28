// TO-v1 (07/11/2026) — biểu đồ "Neo công bố (2D)": mỗi đợt cổ tức tiền đang diễn ra là một làn ngang
// công bố → phiên vào (phiên đầu sau công bố) → nắm giữ → phiên bán (cuối còn quyền) → GDKHQ, với vạch "hôm nay". Nhãn THĂM DÒ, không phải khuyến nghị.
// T-282/T-283 (28/12/2026): chuyển từ tab Timeline sang mục Thời điểm tối ưu; màu theo entryState (như Radar): chỉ đợt còn vào đúng phiên
// quy tắc mới xanh; phiên vào tính theo ngày giao dịch; chữ ≥ 11px; làn mở được bằng bàn phím. Quy tắc TO-r1 không đổi.
import { useEffect, useMemo, useRef } from "react";
import { dm, entryState, pct, pctS, type EntryState, type ToOverview, type ToRadarRow } from "../../../../lib/cotuc/to";

const DAY = 864e5;
const ms = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
const addDays = (iso: string, n: number) => new Date(ms(iso) + n * DAY).toISOString().slice(0, 10);
/** Ngày thường kế tiếp (thứ 2–6), chỉ dùng khi Gateway chưa có phiên vào thật (`entryDate`). */
export const nextWeekday = (iso: string) => { let d = addDays(iso, 1); while ([0, 6].includes(new Date(ms(d)).getUTCDay())) d = addDays(d, 1); return d; };
export const laneEntry = (r: Pick<ToRadarRow, "entryDate" | "disclosed">) => r.entryDate ?? nextWeekday(r.disclosed);
const TONE: Record<EntryState, string> = { OPEN: "#34d399", PASSED: "#fbbf24", CLOSED: "#94a3b8", NO: "#64748b" };
const STATE_TEXT: Record<EntryState, string> = { OPEN: "còn vào được", PASSED: "đã qua phiên vào", CLOSED: "quá hạn vào", NO: "chưa đủ điều kiện" };

export function AnnouncementTimeline({ data, onSelectTicker }: { data: ToOverview; onSelectTicker?: (t: string) => void }) {
  const rows = useMemo(() => [...data.radar.rows].sort((a, b) => (a.lastCumDate ?? a.ex).localeCompare(b.lastCumDate ?? b.ex)), [data]);
  const scroller = useRef<HTMLDivElement>(null);
  // Cột mã nằm ngoài khung cuộn: màn hẹp cuộn biểu đồ vẫn thấy dòng nào là mã nào. SVG vẽ đúng cỡ điểm ảnh để hai bên thẳng hàng.
  const L = 20, R = 210, W = 830, TOP = 30, ROW = 32, H = TOP + 4 + rows.length * ROW;
  // Màn hẹp: biểu đồ rộng hơn khung -> cuộn sẵn tới gần vạch "hôm nay".
  useEffect(() => { const el = scroller.current, mark = el?.querySelector("[data-today]"); if (!el || !mark || el.scrollWidth <= el.clientWidth) return;
    el.scrollLeft = Math.max(0, (Number(mark.getAttribute("data-today")) / W) * el.scrollWidth - el.clientWidth * 0.35); }, [rows]);
  const today = data.radar.asOf;
  const from = [addDays(today, -15), ...rows.map((r) => r.disclosed.slice(0, 10))].sort()[0];
  const to = [addDays(today, 14), ...rows.map((r) => addDays(r.ex, 2))].sort().reverse()[0];
  const span = (ms(to) - ms(from)) / DAY;
  const x = (iso: string) => L + ((ms(iso) - ms(from)) / DAY / span) * (W - L - R);
  const ticks: string[] = []; for (let d = from; d <= to; d = addDays(d, 7)) ticks.push(d);
  return (
    <section className="tw-scope space-y-2 rounded-xl p-4 max-md:p-3" style={{ background: "rgba(13,17,26,0.75)", border: "1px solid rgba(255,255,255,0.06)" }} data-testid="to-timeline" aria-label="Biểu đồ các đợt theo ngày công bố">
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="font-bold text-slate-200">Các đợt theo ngày công bố</span>
        <span className="rounded border border-sky-400/40 px-1.5 font-semibold text-sky-300">{data.label}</span>
        <span className="text-slate-400">{rows.length} đợt cổ tức tiền đang chờ GDKHQ · quy tắc TO-r1</span>
      </div>
      {rows.length === 0 ? <p className="py-4 text-center text-[11px] text-slate-400">Hiện không có đợt cổ tức tiền nào đang chờ GDKHQ.</p> : (
        <>
          <div className="flex">
          <div className="shrink-0" style={{ paddingTop: TOP }}>
            {rows.map((r) => { const st = entryState(r); return (
              <button key={`${r.t}|${r.ex}`} type="button" data-testid="to-lane-open" onClick={() => onSelectTicker?.(r.t)} style={{ height: ROW }} className="flex w-[88px] items-center gap-2 rounded text-left hover:bg-white/[0.04]"
                aria-label={`${r.t}: ${STATE_TEXT[st]}, vào ${dm(laneEntry(r))}, bán ${dm(r.lastCumDate ?? addDays(r.ex, -1))}, GDKHQ ${dm(r.ex)}. Mở hồ sơ`}>
                <span className="font-mono text-[12px] font-semibold" style={{ color: "var(--q-text, #f2f5f7)" }}>{r.t}</span><span className="text-[11px] text-slate-400">{pct(r.yieldNow ?? r.yieldPre, 1)}</span>
              </button>); })}
          </div>
          <div className="min-w-0 flex-1 overflow-x-auto" ref={scroller}>
            <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block" role="img" aria-label="Làn thời gian từng đợt: công bố, phiên vào, nắm giữ, phiên bán, GDKHQ">
              {ticks.map((d) => <g key={d}><line x1={x(d)} x2={x(d)} y1={18} y2={H} stroke="rgba(255,255,255,0.05)" /><text x={x(d)} y={12} fontSize="11" fill="#94a3b8" textAnchor="middle">{dm(d)}</text></g>)}
              <line x1={x(today)} x2={x(today)} y1={14} y2={H} stroke="#38bdf8" strokeDasharray="3 3" data-today={x(today)} /><text x={x(today) + 3} y={27} fontSize="11" fill="#38bdf8">hôm nay</text>
              {rows.map((r, i) => {
                const y = TOP + i * ROW, mid = y + ROW / 2; const sell = r.lastCumDate ?? addDays(r.ex, -1), entry = laneEntry(r);
                const st = entryState(r), tone = TONE[st];
                const held = Math.min(x(sell), x(entry) + 8);
                return (
                  <g key={`${r.t}|${r.ex}`} data-testid="to-lane" data-state={st} data-ticker={r.t} style={{ cursor: "pointer" }} onClick={() => onSelectTicker?.(r.t)}>
                    <rect x={0} y={y} width={W} height={ROW} fill="transparent" />
                    <rect x={x(r.disclosed)} y={mid - 3} width={Math.max(2, x(sell) - x(r.disclosed))} height={6} rx={3} fill={tone} opacity={0.18} />
                    <rect x={held} y={mid - 2} width={Math.max(0, x(sell) - held)} height={4} rx={2} fill={tone} opacity={0.55}><title>Nắm giữ tới phiên cuối còn quyền</title></rect>
                    <rect x={x(entry) - 1} y={mid - 6} width={9} height={12} rx={2} fill={tone}><title>Phiên vào {dm(entry)}: phiên đầu sau công bố</title></rect>
                    <circle cx={x(r.disclosed)} cy={mid} r={3.5} fill="#e2e8f0"><title>Công bố {dm(r.disclosed)}</title></circle>
                    <path d={`M${x(sell) - 4},${mid - 7}L${x(sell) + 4},${mid - 7}L${x(sell)},${mid}Z`} fill={tone}><title>Bán {dm(sell)} (phiên cuối còn quyền)</title></path>
                    <line x1={x(r.ex)} x2={x(r.ex)} y1={mid - 8} y2={mid + 8} stroke="#f43f5e" strokeWidth="2"><title>GDKHQ {dm(r.ex)}</title></line>
                    <text x={x(r.ex) + 6} y={mid + 4} fontSize="11" fill={st === "NO" ? "#94a3b8" : tone}>{STATE_TEXT[st]}{r.runUp != null ? <tspan fill="#94a3b8"> · đã chạy {pctS(r.runUp)}</tspan> : null}</text>
                  </g>
                );
              })}
            </svg>
          </div>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400" data-testid="to-timeline-legend">
            <span>● công bố</span><span><span className="mr-1 inline-block h-2.5 w-2 rounded-sm bg-slate-300 align-middle" />phiên vào (phiên đầu sau công bố)</span>
            <span>▼ phiên bán (cuối còn quyền)</span><span><span className="mr-1 inline-block h-3 w-0.5 bg-rose-500 align-middle" />GDKHQ</span>
            <span className="text-emerald-300">xanh: còn vào đúng phiên quy tắc</span><span className="text-amber-300">vàng: đã qua phiên vào</span><span>xám: không kịp T+2 hoặc chưa đủ điều kiện</span>
          </div>
        </>
      )}
    </section>
  );
}
