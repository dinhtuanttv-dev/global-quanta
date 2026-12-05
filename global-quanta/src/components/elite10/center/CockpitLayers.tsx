// BUỒNG LÁI CHỈ HUY (20/11/2026, docs/elite-hl-cockpit 06, C1–C5) — các khối CHỈ THÊM trên Bảng quyết định Elite HL.
// Mọi phần tử mang data-hl-layer="cockpit" (test vân tay toàn bảng gỡ chúng ra và so với bảng gốc từng ký tự). Chỉ diễn giải dữ liệu
// đã có (tài liệu quyết định, hl-history, nhật ký PZ /api/elite/hl/watch/log); không đổi danh mục, thứ tự hay ngưỡng. MÔ TẢ.
//  - CockpitStatusBar (C1): phiên, khoá, phiên bản, chế độ PZ, chốt dữ liệu, nguồn phụ lệch phiên, đếm theo trạng thái chính,
//    số chuyển trạng thái trong phiên (cảnh báo một lần cho mỗi bản dựng).
//  - FunnelNotes (C2) đã gỡ 27/11/2026 theo chủ dự án (ít tác dụng, chật giao diện); cảnh báo phễu không nhất quán chuyển vào bảng chính.
//  - StateMap (C3–C4 -> HL-C1 PR2 06/12/2026): SƠ ĐỒ CHU TRÌNH theo docs/hl-state-cycle/01 — 4 giai đoạn, mỗi mã một nút (lib/elite10/lifecycle),
//    bấm mã -> lý do, điều kiện bước kế, chuỗi chuyển trạng thái đến hết phiên đang xem + mở Hồ sơ.
//  - HlBreadcrumb (C4): hai bước chuyển gần nhất ngay dưới mã ở bảng danh mục.
//  - QueueMatrix (C5): hàng chờ dạng ma trận (mở khi cần); dạng thẻ hiện có giữ nguyên.
import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { fetchMarketJson, isMarketGatewayEnabled } from "../../../services/marketDataClient";
import type { EliteDecision } from "../../../lib/elite10/decisionTypes";
import { hlCadenceVi } from "../../../lib/elite10/hlCadence";
import {
  QUEUE_CODE_VI, PZ_VI, transitionsFrom,
  type BoardStates, type HistSessionLite, type SessionSeal, type Transition, type WatchLogEntry,
} from "../../../lib/elite10/cockpit";
import { LC_META, LC_NODES, LC_STAGE_VI, TR_TONE_VI, transitionTone, type LcNode, type LcStage, type LcTone, type Lifecycle, type TrTone } from "../../../lib/elite10/lifecycle";

const dm = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");
const hm = (iso: string | null | undefined) => { if (!iso) return "—"; const v = new Date(Date.parse(iso) + 7 * 3_600_000).toISOString(); return v.slice(11, 16); };
const reduceMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Nhật ký chuyển trạng thái PZ (đã có trên Gateway, chưa giao diện nào dùng trước buồng lái). */
export function useHlWatchLog(enabled: boolean) {
  return useSWR<{ entries: WatchLogEntry[] }>(enabled && isMarketGatewayEnabled() ? "elite-hl-watch-log" : null,
    () => fetchMarketJson<{ entries: WatchLogEntry[] }>("/api/elite/hl/watch/log"), { revalidateOnFocus: false, refreshInterval: 30 * 60_000, dedupingInterval: 5 * 60_000, errorRetryCount: 1 });
}

/** Màu theo nghĩa, cùng bộ quan hệ Evidence Brain (support / risk / context / ai) + cảnh báo + chưa đủ điều kiện. Luôn kèm chữ. */
export const LC_TONE: Record<LcTone, string> = {
  support: "border-emerald-400/45 text-emerald-200", risk: "border-rose-400/50 text-rose-200", context: "border-sky-400/45 text-sky-200",
  ai: "border-violet-400/50 text-violet-200", warn: "border-amber-400/50 text-amber-200", muted: "border-slate-500/45 text-slate-300",
};
export const TR_TONE_CLS: Record<TrTone, string> = {
  enter: "text-emerald-300", exit: "text-rose-300", good: "text-emerald-300", bad: "text-rose-300", hot: "text-amber-300", cool: "text-sky-300", neutral: "text-slate-200", blocked: "text-slate-400",
};

/** Mọi chuyển trạng thái xảy ra ĐÚNG phiên đang xem (để cảnh báo); kèm loại cạnh (E9). */
export function todayTransitions(tickers: Iterable<string>, d: EliteDecision, sessions: HistSessionLite[] | undefined, log: WatchLogEntry[] | undefined) {
  const out: { ticker: string; t: Transition; tone: TrTone }[] = [];
  for (const tk of tickers) for (const t of transitionsFrom(tk, sessions, log, 20, d.date)) if (t.date === d.date) out.push({ ticker: tk, t, tone: transitionTone(t) });
  return out;
}

/** Cảnh báo chuyển trạng thái chỉ một lần cho mỗi bản dựng (phiên + thời điểm khoá), nhớ theo trình duyệt. */
const SEEN_KEY = "gq.hl.cockpitSeen.v1";
export function useFreshFlag(key: string, has: boolean): boolean {
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (!has) return;
    let seen: string | null = null;
    try { seen = window.localStorage.getItem(SEEN_KEY); } catch { /* */ }
    if (seen === key) return;
    setFresh(true);
    try { window.localStorage.setItem(SEEN_KEY, key); } catch { /* */ }
    if (reduceMotion()) return;
    const id = setTimeout(() => setFresh(false), 1200);
    return () => clearTimeout(id);
  }, [key, has]);
  return fresh;
}

export function CockpitStatusBar({ seal, lc, today }: { seal: SessionSeal; lc: Lifecycle; today: { ticker: string; t: Transition; tone: TrTone }[] }) {
  const fresh = useFreshFlag(`${seal.date}|${seal.builtAt}`, today.length > 0);
  const lag = seal.sources.filter((s) => s.lag);
  const byTone = today.reduce<Partial<Record<TrTone, number>>>((a, x) => { a[x.tone] = (a[x.tone] ?? 0) + 1; return a; }, {});
  return (
    <section className={`rounded-lg border bg-q-surface px-3 py-2 text-[11px] transition-shadow ${fresh ? "border-white/25" : "border-white/10"}`} data-hl-layer="cockpit" data-testid="cockpit-status">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <b className="text-q-text">PHIÊN {dm(seal.date)}</b>
        <span className="text-slate-300">khoá {hm(seal.builtAt)}</span>
        <span className="text-slate-400">· {seal.version}{seal.ruleVersion ? ` · ${seal.ruleVersion}` : ""}</span>
        {seal.pzMode && <span className="rounded border border-white/15 px-1 text-[10px] text-slate-300">{seal.pzMode === "GATE" ? "PZ-v2 CỔNG BẬT" : "PZ-v2 CHỈ HIỂN THỊ"}</span>}
        <span className="rounded border border-amber-400/40 px-1 text-[10px] font-bold text-amber-200">THĂM DÒ</span>
        <span className="text-slate-400">· {seal.rebalance ? hlCadenceVi(seal.version).session : `không phải phiên vào lệnh — mua mới chờ ${hlCadenceVi(seal.version).next}`}</span>
      </p>
      <p className="mt-0.5 flex flex-wrap gap-x-2 text-slate-400" data-testid="cockpit-data">
        {seal.frozen ? <b className="text-rose-300">● Chốt dữ liệu: {seal.frozenWhy.join(" · ")}</b> : <span><span className="text-emerald-300">●</span> Dữ liệu phiên đủ nguồn</span>}
        {seal.sessionsBehind != null && seal.sessionsBehind > 0 && <b className="text-rose-300">· bảng chậm {seal.sessionsBehind} phiên</b>}
        {seal.sources.map((s) => <span key={s.key} data-testid={`cockpit-src-${s.key}`} className={s.lag ? "text-amber-300" : ""}>· {s.label} {s.date ? dm(s.date) : "—"}{s.lag ? " (lệch phiên)" : ""}</span>)}
        {lag.length === 0 && seal.sources.length > 0 && <span>· mọi nguồn cùng phiên</span>}
      </p>
      <p className="mt-0.5 flex flex-wrap gap-x-2" data-testid="cockpit-counts">
        {LC_NODES.filter((n) => lc.byNode[n.id].length > 0).map((n) => <span key={n.id}><span className="text-slate-400">{n.vi}</span> <b className="text-slate-100">{lc.byNode[n.id].length}</b></span>)}
      </p>
      {today.length > 0 && (
        <p className="mt-0.5 text-q-text" data-testid="cockpit-today">
          Chuyển trạng thái phiên này ({today.length}{Object.keys(byTone).length ? `: ${(Object.entries(byTone) as [TrTone, number][]).map(([k, n]) => `${TR_TONE_VI[k]} ${n}`).join(", ")}` : ""}): {today.slice(0, 6).map((x, i) => <span key={i}>{i ? " · " : ""}{x.ticker} <span className={TR_TONE_CLS[x.tone]}>{x.t.label}</span></span>)}{today.length > 6 ? " · …" : ""}
        </p>
      )}
    </section>
  );
}

/** Mã thuộc lựa chọn đánh dấu (mã lý do hàng chờ / ra / chưa giao dịch được). */
export function pickedTickers(d: EliteDecision, picked: string | null): Set<string> {
  if (!picked || !d.hl) return new Set();
  if (picked === "blocked") return new Set((d.hl.queueIlliquid ?? []).map((q) => q.ticker));
  const [kind, code] = picked.split(":");
  if (kind === "q") return new Set(d.hl.queue.filter((q) => String(q.code) === code).map((q) => q.ticker));
  if (kind === "x") return new Set(d.hl.changes.exits.filter((x) => x.code === code).map((x) => x.ticker));
  return new Set();
}

export function TransitionList({ tr, testId }: { tr: Transition[]; testId?: string }) {
  if (!tr.length) return <p className="text-[11px] text-slate-500" data-testid={testId}>Chưa có chuyển trạng thái trong các phiên đã lưu.</p>;
  return (
    <ol className="space-y-0.5 text-[11px]" data-testid={testId}>
      {tr.map((x, i) => <li key={i}><span className="font-mono text-slate-500">{dm(x.date)}</span> <b className={TR_TONE_CLS[transitionTone(x)]}>{x.label}</b>{x.reason ? <span className="text-slate-400"> — {x.reason}</span> : null}</li>)}
    </ol>
  );
}

const STAGES: LcStage[] = ["SOURCE", "PREP", "HELD", "OUT"];
const hiddenOf = (lc: Lifecycle, n: LcNode): number => {
  const h = lc.hidden; if (!h) return 0;
  return n === "QUEUE" ? h.queue : n === "ILLIQUID" ? h.illiquid : n === "CANDIDATE" ? h.candidates : n === "SECTOR_NA" ? h.sectorNa : 0;
};

/** HL-C1 PR2: sơ đồ chu trình — 4 giai đoạn (Nguồn → Chuẩn bị → Đang giữ → Ra), mỗi mã một nút. Đồ thị có đường nối: PR3. */
export function StateMap({ lc, sessions, log, highlight, today, onOpenTicker }: {
  lc: Lifecycle; sessions: HistSessionLite[] | undefined; log: WatchLogEntry[] | undefined; highlight: Set<string>; today: Set<string>; onOpenTicker: (t: string) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const sel = open ? lc.items.get(open) ?? null : null;
  const againstHidden = lc.hidden?.against ?? 0;
  return (
    <section className="rounded-lg border border-white/10 bg-q-surface p-3" data-hl-layer="cockpit" data-testid="cockpit-map">
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-[12px] font-bold uppercase tracking-wide text-slate-100">Sơ đồ chu trình cổ phiếu</h4>
        <span className="text-[11px] text-slate-500">mỗi mã một trạng thái · Đang giữ &gt; Vừa ra &gt; Chưa giao dịch được &gt; Ngoài Hợp lưu &gt; Hàng chờ &gt; Chờ nền &gt; Ứng viên · MÔ TẢ</span>
      </div>
      {lc.frozen && <p className="mb-1.5 text-[11px] text-rose-300" data-testid="cockpit-map-frozen">● Chốt dữ liệu phiên này: danh mục giữ nguyên, chưa dựng hàng chờ — {lc.frozenWhy.join(" · ")}</p>}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {STAGES.map((stage) => {
          const nodes = LC_NODES.filter((n) => n.stage === stage);
          return (
            <div key={stage} className="space-y-1.5" data-testid={`cockpit-stage-${stage}`}>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{LC_STAGE_VI[stage]}</p>
              {nodes.map((n) => {
                const items = lc.byNode[n.id], hid = hiddenOf(lc, n.id);
                if (!items.length && !hid && stage !== "PREP" && stage !== "HELD") return null;
                return (
                  <div key={n.id} className={`rounded-md border bg-white/[0.02] p-1.5 ${LC_TONE[n.tone].split(" ")[0]}`} data-testid={`cockpit-node-${n.id}`} title={n.hint}>
                    <p className={`text-[11px] font-semibold ${LC_TONE[n.tone].split(" ")[1]}`}>{n.vi} · <b>{items.length}</b>{hid > 0 && <span className="font-normal text-slate-400" data-testid={`cockpit-hidden-${n.id}`}> (+{hid} chưa hiện)</span>}</p>
                    {items.length > 0 ? (
                      <ul className="mt-1 flex flex-wrap gap-1">
                        {items.map((x) => (
                          <li key={x.ticker}>
                            <button type="button" aria-expanded={open === x.ticker} onClick={() => setOpen(open === x.ticker ? null : x.ticker)} data-testid={`cockpit-cell-${x.ticker}`}
                              title={[x.reason, ...x.flags].filter(Boolean).join(" · ")}
                              className={`min-h-[28px] rounded border px-1.5 text-left text-[11px] ${LC_TONE[n.tone]} ${highlight.has(x.ticker) ? "bg-q-accent/20 ring-1 ring-q-accent/70" : ""} ${today.has(x.ticker) ? "border-dashed" : ""}`}>
                              <b className="font-mono">{x.ticker}</b>{x.rank != null && <span className="ml-1 text-slate-500">#{x.rank}</span>}
                              {x.flags.length > 0 && <span className="ml-1 text-slate-400">· {x.flags[0]}{x.flags.length > 1 ? ` +${x.flags.length - 1}` : ""}</span>}
                              {today.has(x.ticker) && <span className="ml-1 text-q-text" title="Có chuyển trạng thái trong phiên đang xem">· đổi phiên này</span>}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="mt-0.5 text-[11px] text-slate-500">—</p>}
                  </div>
                );
              })}
              {stage === "SOURCE" && againstHidden > 0 && <p className="text-[11px] text-slate-500" data-testid="cockpit-hidden-against">+{againstHidden} mã đạt tầng 1 nhưng ngành phản đối chưa hiện</p>}
              {stage === "OUT" && (
                <div className="rounded-md border border-white/10 bg-white/[0.02] p-1.5" data-testid="cockpit-node-ENDED">
                  <p className="text-[11px] font-semibold text-slate-200">Kết thúc đợt chờ nền (≤ 5 phiên) · <b>{lc.ended.length}</b></p>
                  {lc.ended.length > 0 ? (
                    <ul className="mt-0.5 space-y-0.5 text-[11px]">
                      {lc.ended.map((e) => <li key={`${e.ticker}-${e.date}`}><b className="font-mono text-slate-100">{e.ticker}</b> <span className={e.to === "FAILED" ? "text-rose-300" : "text-emerald-300"}>{e.kindVi}</span> <span className="text-slate-500">{dm(e.date)}</span></li>)}
                    </ul>
                  ) : <p className="mt-0.5 text-[11px] text-slate-500">—</p>}
                  {lc.gaps.length > 0 && <p className="mt-0.5 text-[11px] text-slate-500" data-testid="cockpit-gaps">Gián đoạn dữ liệu vị trí giá: {lc.gaps.join(", ")}</p>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {sel && (
        <div className="mt-2 rounded-md border border-white/10 bg-white/[0.02] p-2" data-testid="cockpit-detail">
          <p className="flex flex-wrap items-center gap-2 text-[12px]"><b className="font-mono text-slate-100">{sel.ticker}</b>
            <span className={`rounded border px-1 text-[11px] ${LC_TONE[LC_META[sel.node].tone]}`}>{LC_META[sel.node].vi}</span>
            {sel.reason && <span className="text-slate-300">{sel.reason}</span>}
            {sel.flags.length > 0 && <span className="text-slate-400">· {sel.flags.join(" · ")}</span>}
            <button type="button" onClick={() => onOpenTicker(sel.ticker)} className="ml-auto min-h-[28px] rounded border border-white/15 px-2 text-[11px] text-slate-300 hover:text-q-text">Mở Hồ sơ 360° →</button>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400" data-testid="cockpit-detail-next"><span className="text-slate-500">Điều kiện bước kế:</span> {LC_META[sel.node].hint}</p>
          <div className="mt-1"><TransitionList tr={transitionsFrom(sel.ticker, sessions, log, 6, lc.date)} testId="cockpit-detail-tr" /></div>
        </div>
      )}
    </section>
  );
}

export function HlBreadcrumb({ ticker, sessions, log }: { ticker: string; sessions: HistSessionLite[] | undefined; log: WatchLogEntry[] | undefined }) {
  const tr = transitionsFrom(ticker, sessions, log, 2);
  if (!tr.length) return null;
  return (
    <span className="mt-0.5 block text-[10px] text-slate-400" data-hl-layer="cockpit" data-testid={`cockpit-crumb-${ticker}`} title={tr.map((x) => `${dm(x.date)} ${x.label}${x.reason ? ` — ${x.reason}` : ""}`).join("\n")}>
      {tr.map((x, i) => <span key={i}>{i ? " → " : ""}<span className={TR_TONE_CLS[transitionTone(x)]}>{x.label}</span> {dm(x.date)}</span>)}
    </span>
  );
}

export function QueueMatrix({ d, states, secName }: { d: EliteDecision; states: BoardStates; secName: (k: string | null | undefined) => string }) {
  const [open, setOpen] = useState<boolean>(() => { try { return window.localStorage.getItem("gq.hl.queueMatrix.v1") === "1"; } catch { return false; } });
  const toggle = () => setOpen((v) => { try { window.localStorage.setItem("gq.hl.queueMatrix.v1", v ? "0" : "1"); } catch { /* */ } return !v; });
  const hl = d.hl; if (!hl || (!hl.queue.length && !(hl.queueIlliquid ?? []).length)) return null;
  const heldBySec = new Map<string, number>(); for (const s of hl.sectors) heldBySec.set(s.sectorKey, s.names);
  const row = (q: typeof hl.queue[number], i: number | null) => {
    const st = states.byTicker.get(q.ticker);
    return (
      <tr key={q.ticker} className="border-t border-white/5" data-testid={`cockpit-qm-${q.ticker}`}>
        <td className="py-1 pr-2 font-mono text-slate-500">{i ?? "—"}</td>
        <td className="sticky left-0 bg-q-surface pr-2 font-mono font-bold text-q-text">{q.ticker}</td>
        <td className="pr-2">{QUEUE_CODE_VI[String(q.code)] ?? q.reasonVi}</td>
        <td className="pr-2 text-slate-400">{secName(q.sectorKey)} · giữ {heldBySec.get(q.sectorKey ?? "") ?? 0}/{hl.rule.maxPerSector}</td>
        <td className="pr-2 font-mono">{q.lsPct == null ? "—" : Math.round(q.lsPct)}</td>
        <td className="pr-2 font-mono">{q.taCount}</td>
        <td className="pr-2">{q.rrg == null ? "—" : q.rrg > 0 ? "ủng hộ" : "phản đối"}</td>
        <td className="pr-2 font-mono">{q.advBn == null ? "—" : `${q.advBn.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tỷ`}</td>
        <td>{q.pz ? PZ_VI[q.pz.state] : "—"}{st && st.secondary.length ? <span className="ml-1 text-[10px] text-q-text">(+{st.secondary.join(", ")})</span> : null}</td>
      </tr>
    );
  };
  return (
    <section className="rounded-lg border border-white/10 bg-q-surface p-3 text-[11px]" data-hl-layer="cockpit" data-testid="cockpit-queue-matrix">
      <button type="button" aria-expanded={open} onClick={toggle} data-testid="cockpit-qm-toggle" className="min-h-[24px] font-bold text-q-text hover:underline">
        {open ? "▾" : "▸"} Hàng chờ dạng ma trận ({hl.queue.length} mã{(hl.queueIlliquid ?? []).length ? ` + ${(hl.queueIlliquid ?? []).length} chưa giao dịch được` : ""}) — dạng thẻ ở trên giữ nguyên
      </button>
      {open && (
        <div tabIndex={0} role="group" aria-label="Bảng cuộn ngang" className="mt-1 overflow-x-auto">
          <table className="w-full" style={{ borderCollapse: "collapse", minWidth: 720 }}>
            <thead><tr className="text-left text-[10px] text-slate-500"><th className="py-1 pr-2 font-normal">#</th><th className="sticky left-0 bg-q-surface pr-2 font-normal">Mã</th><th className="pr-2 font-normal">Lý do chờ</th><th className="pr-2 font-normal">Ngành · đang giữ / trần</th><th className="pr-2 font-normal">LS-v1</th><th className="pr-2 font-normal">TA</th><th className="pr-2 font-normal">RRG</th><th className="pr-2 font-normal">GTGD TB20</th><th className="font-normal">Vị trí giá PZ</th></tr></thead>
            <tbody>
              {hl.queue.map((q, i) => row(q, i + 1))}
              {(hl.queueIlliquid ?? []).length > 0 && <tr><td colSpan={9} className="pt-2 text-[10px] font-bold uppercase text-slate-500">Chưa giao dịch được — không xếp thứ tự thay thế</td></tr>}
              {(hl.queueIlliquid ?? []).map((q) => row(q, null))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
