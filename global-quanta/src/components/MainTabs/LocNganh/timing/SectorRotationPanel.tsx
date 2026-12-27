// Lọc ngành (L4–L5) — Xoay vòng ngành ICB: bản đồ dòng tiền dịch chuyển giữa các ngành (4 tuần), tích lũy / phân phối âm thầm,
// RRG 4D (mặc định nhìn phẳng), bảng toàn bộ ngành: Trạng thái (Tăng trưởng / Tích lũy / Tích lũy đáy / Phân phối / Suy thoái), Giai đoạn,
// Dòng tiền (thị phần GTGD, CMF), Góc RRG, 4 cột thời điểm của engine, Quyết định; bấm ngành -> bảng phụ phân tích chuyên sâu.
// Nguồn: Gateway sector-rrg/L5 + Project A locnganh-timing/L2. EXPERIMENTAL (kiểm định L3 không đạt).
import { useEffect, useMemo, useRef, useState } from "react";
import { useAppStore } from "../../../../store/useAppStore";
import { useTabNavigation } from "../../../../lib/TabNavigationContext";
import { useSectorLadder, useSectorRrg } from "../../../../hooks/useSectorRotation";
import { useSectorTimingSignals } from "../../../../hooks/useSectorTimingSignals";
import { honestSignal, type HonestSignal } from "../../../../lib/locnganh/honestDecision";
import type { GatewaySectorRrg, SectorRotation, SectorStateKey, SectorTimingSignalV2 } from "../../../../lib/locnganh/types";
import { SectorScreenerCells } from "./SectorScreenerCells";
import { SectorDeepPanel } from "./SectorDeepPanel";
import { QUADRANT_COLORS, QUADRANT_VI } from "./quadrant";
import RRG4DProjection from "./RRG4DProjection";
import SectorLadderGrid from "./SectorLadderGrid";
import { RefreshCw } from "lucide-react";
import { EvidenceBadge, GlassAlert } from "../../../shared/glass";

export const STATE_COLOR: Record<SectorStateKey, string> = { GROWTH: "var(--positive)", ACCUMULATION: "#E8B84B", BOTTOMING: "#38bdf8", DISTRIBUTION: "var(--warning)", DECLINE: "var(--negative)", NEUTRAL: "var(--text-tertiary)" }; // ui-exempt: bảng màu phân loại trạng thái ngành (biểu đồ)
const STATE_RANK: Record<SectorStateKey, number> = { GROWTH: 0, ACCUMULATION: 1, BOTTOMING: 2, NEUTRAL: 3, DISTRIBUTION: 4, DECLINE: 5 };
const FLOW_VI = { INFLOW: "Tiền vào mạnh", RISING: "Tiền vào", FALLING: "Tiền ra", OUTFLOW: "Tiền ra mạnh" } as const;
const LEVEL_VI = { FAVORABLE: "Thuận lợi", WATCH: "Quan sát", AVOID: "Chưa nên" } as const;
const LEVEL_RANK = { FAVORABLE: 0, WATCH: 1, AVOID: 2 } as const;
const ACTION_VI: Record<string, string> = { NO_DATE: "Chưa từng vào Cải thiện", NO_SIGNAL: "Chưa đủ bằng chứng", TOO_EARLY: "Chưa tới vùng mua", IN_WINDOW: "Trong vùng mua", WINDOW_PASSED: "Qua vùng mua", POST_EX: "Hết chu kỳ" };
const num = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "—" : v.toFixed(d).replace(".", ","));
const signed = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "—" : `${v > 0 ? "+" : ""}${num(v, d)}`);

function Chip({ color, children, title, testId }: { color: string; children: React.ReactNode; title?: string; testId?: string }) {
  return <span title={title} data-testid={testId} style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 10, color, background: "rgba(148,163,184,0.08)", whiteSpace: "nowrap" }}>{children}</span>;
}

/** Bản đồ dòng tiền: ngành nhận / mất thị phần GTGD và các luồng dịch chuyển ước lượng lớn nhất. */
function FlowMap({ sectors, rotation }: { sectors: GatewaySectorRrg[]; rotation: SectorRotation | undefined }) {
  const acc = sectors.filter((s) => s.flow?.money.stealthAccumulation || s.state?.key === "BOTTOMING" || s.state?.key === "ACCUMULATION");
  const dist = sectors.filter((s) => s.flow?.money.stealthDistribution || s.state?.key === "DISTRIBUTION");
  return (
    <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", marginBottom: 12 }} data-testid="sector-flow-map">
      <div className="panel-block" style={{ padding: 10 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 6 }}>Dòng tiền dịch chuyển · {rotation?.weeks ?? 4} tuần</div>
        {rotation?.transfers.length ? (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, fontSize: 12 }} data-testid="sector-transfers">
            {rotation.transfers.slice(0, 6).map((t) => (
              <li key={`${t.from}-${t.to}`} style={{ display: "flex", gap: 6, alignItems: "baseline", padding: "2px 0" }}>
                <span style={{ color: "var(--negative)" }}>{t.fromName}</span><span style={{ color: "var(--text-tertiary)" }}>→</span>
                <span style={{ color: "var(--positive)", fontWeight: 600 }}>{t.toName}</span>
                <span style={{ marginLeft: "auto", fontSize: 11, color: "var(--text-secondary)" }}>{num(t.pp, 2)} đ%</span>
              </li>
            ))}
          </ul>
        ) : <span style={{ fontSize: 11, color: "var(--text-tertiary)" }}>Chưa đủ lịch sử thị phần.</span>}
        <p style={{ fontSize: 10, color: "var(--text-tertiary)", margin: "6px 0 0" }} title={rotation?.note}>Điểm % thị phần GTGD (TB 20 phiên) — ước lượng phân bổ, không phải dòng tiền khớp lệnh thực.</p>
      </div>
      <div className="panel-block" style={{ padding: 10 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 6 }}>Thị phần GTGD thay đổi (TB20 so TB60)</div>
        <div style={{ display: "grid", gap: 3 }} data-testid="sector-share-bars">
          {[...sectors].filter((s) => s.flow).sort((a, b) => (b.flow!.share.changePct ?? 0) - (a.flow!.share.changePct ?? 0)).slice(0, 8).map((s) => {
            const v = s.flow!.share.changePct, w = Math.min(100, Math.abs(v) * 1.5);
            return (
              <div key={s.code} style={{ display: "grid", gridTemplateColumns: "110px 1fr 46px", gap: 6, alignItems: "center", fontSize: 11 }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</span>
                <span style={{ height: 6, borderRadius: 3, background: "var(--bg-surface-2)", position: "relative" }}><span style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${w}%`, borderRadius: 3, background: v >= 0 ? "var(--positive)" : "var(--negative)" }} /></span>
                <span style={{ textAlign: "right", color: v >= 0 ? "var(--positive)" : "var(--negative)" }}>{signed(v)}%</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="panel-block" style={{ padding: 10 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 6 }}>Tích lũy · phân phối âm thầm</div>
        <div style={{ fontSize: 11, marginBottom: 6 }} data-testid="sector-accumulating">
          <span style={{ color: "var(--text-tertiary)" }}>Tích lũy: </span>
          {acc.length ? acc.map((s) => <span key={s.code} style={{ marginRight: 6, color: STATE_COLOR[s.state?.key ?? "ACCUMULATION"], fontWeight: 600 }}>{s.name}{s.flow?.money.stealthAccumulation ? " (âm thầm)" : ""}</span>) : "—"}
        </div>
        <div style={{ fontSize: 11 }} data-testid="sector-distributing">
          <span style={{ color: "var(--text-tertiary)" }}>Phân phối: </span>
          {dist.length ? dist.map((s) => <span key={s.code} style={{ marginRight: 6, color: "var(--warning)", fontWeight: 600 }}>{s.name}{s.flow?.money.stealthDistribution ? " (âm thầm)" : ""}</span>) : "—"}
        </div>
        <p style={{ fontSize: 10, color: "var(--text-tertiary)", margin: "6px 0 0" }}>Tích lũy âm thầm = giá chỉ số ngành đi ngang, biến động co lại, CMF-20 &gt; 0, GTGD phiên tăng &gt; giảm, thị phần GTGD tăng.</p>
      </div>
    </div>
  );
}

export default function SectorRotationPanel({ selectedSector = null, onFilterSector }: { selectedSector?: string | null; onFilterSector?: (code: string) => void } = {}) {
  const rrg = useSectorRrg();
  const ladder = useSectorLadder();
  const timing = useSectorTimingSignals();
  const [level, setLevel] = useState<2 | 3>(2);
  const [open, setOpen] = useState<string | null>(null);
  // T-263: luật chưa đạt kiểm định thì không xếp Thuận lợi; ngành chưa có xác suất thống kê thì không in xác suất.
  const validated = rrg.data?.evidence?.validation?.verdict === "PASS";
  const bySector = useMemo<ReadonlyMap<string, HonestSignal>>(() => new Map([...timing.bySector].map(([k, s]) => [k, honestSignal(s as SectorTimingSignalV2, validated)])), [timing.bySector, validated]);
  const sectors = useMemo(() => (rrg.data?.sectors ?? []).filter((s) => s.level === level), [rrg.data, level]);
  const probabilities = useMemo(() => new Map(sectors.map((s) => [s.code, bySector.get(s.code)?.reactionProbability?.mean ?? null])), [sectors, bySector]);
  const rows = useMemo(() => [...sectors].sort((a, b) => {
    const sa = bySector.get(a.code), sb = bySector.get(b.code);
    return (LEVEL_RANK[sa?.decision.level ?? "AVOID"] - LEVEL_RANK[sb?.decision.level ?? "AVOID"])
      || (STATE_RANK[a.state?.key ?? "NEUTRAL"] - STATE_RANK[b.state?.key ?? "NEUTRAL"])
      || ((b.flow?.share.changePct ?? 0) - (a.flow?.share.changePct ?? 0));
  }), [sectors, bySector]);
  const toggle = (code: string) => setOpen((c) => (c === code ? null : code));
  // Bảng chi tiết nằm dưới bảng 19 dòng: bấm một dòng thì cuộn tới đó, nếu không người dùng tưởng bấm không ăn.
  const scrollToDetail = useRef(false);
  const toggleRow = (code: string) => { scrollToDetail.current = open !== code; toggle(code); };
  useEffect(() => {
    if (!open || !scrollToDetail.current) return;
    scrollToDetail.current = false;
    document.querySelector('[data-testid="sector-deep-panel"]')?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  }, [open]);
  // Đến từ bản đồ Ngành ở Tổng quan: chọn đúng cấp, mở đúng ngành, cuộn tới lưới kỳ hạn.
  const sectorFocus = useAppStore((s) => s.sectorFocus);
  const handledFocus = useRef<number | null>(null);
  useEffect(() => {
    if (!sectorFocus || !rrg.data || handledFocus.current === sectorFocus.nonce) return;
    handledFocus.current = sectorFocus.nonce;
    const target = rrg.data.sectors.find((s) => s.code === sectorFocus.code);
    if (!target) return;
    setLevel(target.level === 3 ? 3 : 2);
    setOpen(target.code);
    setTimeout(() => document.querySelector('[data-testid="sector-ladder"]')?.scrollIntoView?.({ block: "start", behavior: "smooth" }), 200);
  }, [sectorFocus, rrg.data]);
  const navigateTab = useTabNavigation();
  const focusScanSector = useAppStore((s) => s.focusScanSector);
  const openInScanner = (code: string) => { focusScanSector(code); navigateTab?.("Sieu quet AI"); };
  const data = timing.data as (typeof timing.data & { market?: { riskOnScore: number | null; macroRegime: string; riskOnRegime?: string; riskOnInDecision?: boolean }; evidence?: { label: string; reason: string } }) | null;
  const evidence = rrg.data?.evidence ?? data?.evidence;

  return (
    <div className="panel-block" style={{ marginBottom: 16 }} data-testid="sector-rotation-panel">
      <div className="sb-row" style={{ marginBottom: 6, flexWrap: "wrap", gap: 8 }}>
        <b style={{ color: "var(--q-text)", fontSize: 14, fontWeight: 600 }}>Xoay vòng ngành ICB · dòng tiền · RRG tuần (JdK)</b>
        {/* PR-3 (08/12): nhãn trung thực thống nhất (EvidenceBadge, mặc định thu gọn); nút cấp ICB = nút phân đoạn kính; tải lại = nút tròn kính. */}
        <EvidenceBadge kind="exploratory" label={evidence?.label ?? "EXPERIMENTAL"} title={evidence?.reason ?? "Kiểm định đặt trước L3 không đạt — chỉ tham khảo."} testId="sector-evidence-badge" />
        <div style={{ display: "flex", gap: 8, marginLeft: "auto", alignItems: "center" }}>
          <div className="ta-pill-seg" role="group" aria-label="Cấp ngành ICB">
            {([2, 3] as const).map((l) => (
              <button key={l} type="button" onClick={() => { setLevel(l); setOpen(null); }} aria-pressed={level === l} data-testid={`sector-level-${l}`}>
                ICB cấp {l}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => { void rrg.refresh(); }} disabled={rrg.isValidating} aria-label="Tải lại snapshot xoay vòng ngành" data-testid="sector-rrg-refresh"
            title={rrg.isValidating ? "Đang tải…" : "Tải lại snapshot"} className="ta-btn-round" style={{ width: 34, height: 34, cursor: rrg.isValidating ? "wait" : "pointer" }}>
            <RefreshCw size={15} aria-hidden="true" className={rrg.isValidating ? "animate-spin" : undefined} />
          </button>
        </div>
      </div>
      <p style={{ fontSize: 10, color: "var(--text-tertiary)", margin: "0 0 4px" }}>
        {rrg.data ? <>Gateway · phiên {rrg.data.dataAsOf} · tuần đã đóng {rrg.data.closedThrough} · {rrg.data.coverage.l2Covered}/{rrg.data.coverage.l2Total} ngành cấp 2{rrg.data.coverage.missing.length ? ` (thiếu: ${rrg.data.coverage.missing.map((m) => m.name).join(", ")})` : ""}</> : "Đang tải dữ liệu ngành…"}
        {data?.market && (data.market.riskOnInDecision === false
          ? <span title="Risk-On đã kiểm định đặt trước và KHÔNG ĐẠT — chế độ thị trường của quyết định chỉ dựa trên MA200/biến động VN-Index"> · Risk-On {data.market.riskOnScore ?? "—"} ({data.market.riskOnRegime ?? "—"}, heuristic — không dùng trong quyết định)</span>
          : <> · Risk-On {data.market.riskOnScore ?? "—"} ({data.market.macroRegime})</>)}
        {" "}· Chỉ số ngành = rổ mã ICB, trọng số GTGD; RRG chuẩn hoá z (1 đơn vị = 1σ), lọc nhiễu 0,15σ.
      </p>
      {evidence && <GlassAlert tone="warn" className="mb-2.5" testId="sector-evidence" title="Kiểm định đặt trước L3 không đạt">{evidence.reason}</GlassAlert>}
      {rrg.error && <div className="t1-state-msg t1-error">Không tải được dữ liệu ngành: {rrg.error.message}</div>}
      {timing.status === "error" && <div className="t1-state-msg t1-error">Không tải được tín hiệu thời điểm ngành: {timing.error?.message}</div>}
      {sectors.length > 0 && (
        <>
          <div className="panel-block" style={{ marginBottom: 12 }} data-testid="rrg4d-panel">
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
              <b style={{ color: "var(--text-secondary)", fontSize: 12 }}>RRG 4D · tuần đã đóng</b>
              <span style={{ color: "var(--text-tertiary)", fontSize: 11 }}>RS-Ratio, RS-Momentum, dòng tiền, tương quan · không phải xác suất</span>
            </div>
            <RRG4DProjection sectors={sectors} selectedSector={selectedSector} openSector={open} onSelectSector={toggle} probabilities={probabilities} />
          </div>
          {ladder.data && <SectorLadderGrid doc={ladder.data} level={level} openSector={open} onSelectSector={toggleRow} />}
          <FlowMap sectors={sectors} rotation={rrg.data?.rotation?.[String(level) as "2" | "3"]} />
          <div style={{ display: "grid", gap: 12 }}>
            <div style={{ overflowX: "auto" }}>
              <style>{".ln-sector-table th,.ln-sector-table td{padding-left:6px;padding-right:6px}.ln-sector-table th:first-child,.ln-sector-table td:first-child{padding-left:0}"}</style>
              <table className="ln-sector-table" style={{ width: "100%", fontSize: 12, borderCollapse: "collapse", minWidth: 1000 }} data-testid="sector-table">
                <thead>
                  <tr style={{ color: "var(--text-tertiary)", fontSize: 10, textTransform: "uppercase" }}>
                    <th style={{ textAlign: "left", padding: "4px 0" }}>Ngành</th>
                    <th style={{ textAlign: "left" }}>Trạng thái</th>
                    <th style={{ textAlign: "center" }} title="Giai đoạn Weinstein/Minervini của chỉ số ngành">GĐ</th>
                    <th style={{ textAlign: "left" }} title="Thị phần GTGD TB20 so TB60 · CMF-20">Dòng tiền</th>
                    <th style={{ textAlign: "left" }}>Góc RRG</th>
                    <th style={{ textAlign: "right" }} title="Số phiên giao dịch kể từ tuần chuyển vào Cải thiện gần nhất">Phiên</th>
                    <th style={{ textAlign: "left" }}>Cửa sổ tối ưu</th>
                    <th style={{ textAlign: "left" }}>Kỳ vọng ròng</th>
                    <th style={{ textAlign: "left" }}>Tin cậy</th>
                    <th style={{ textAlign: "left" }}>P(outperform)</th>
                    <th style={{ textAlign: "right" }}>Quyết định</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((s) => {
                    const sig = bySector.get(s.code), f = s.flow;
                    return (
                      <tr key={s.code} onClick={() => toggleRow(s.code)} data-testid="sector-row" aria-expanded={open === s.code}
                        style={{ cursor: "pointer", borderTop: "1px solid var(--bg-surface-2)", background: open === s.code ? "var(--bg-surface-2)" : selectedSector === s.code ? "var(--q-accent-soft)" : undefined }}>
                        <td style={{ padding: "6px 0" }}>
                          <b style={{ color: "var(--q-text)" }}>{s.name}</b>
                          <span style={{ display: "block", fontSize: 10, color: "var(--text-tertiary)" }}>{s.code} · {s.indexMembers} mã{s.thin ? " · rổ mỏng" : ""}</span>
                        </td>
                        <td>{s.state ? <Chip color={STATE_COLOR[s.state.key]} title={s.state.why.join(" · ")} testId="sector-state">{s.state.label}</Chip> : "—"}</td>
                        <td style={{ textAlign: "center", fontSize: 11 }} title={f?.stage?.label}>{f?.stage?.stage ?? "—"}</td>
                        <td style={{ fontSize: 11 }} data-testid="sector-flow-cell">
                          {f ? <>
                            <span style={{ color: f.share.changePct >= 0 ? "var(--positive)" : "var(--negative)", fontWeight: 600 }}>{signed(f.share.changePct)}%</span>
                            <span style={{ display: "block", fontSize: 10, color: "var(--text-tertiary)" }}>{FLOW_VI[f.share.state]} · CMF {signed(f.money.cmf20, 2)}{f.money.stealthAccumulation ? " · ✦ âm thầm" : ""}</span>
                          </> : "—"}
                        </td>
                        <td style={{ color: QUADRANT_COLORS[s.quadrant], fontWeight: 600, fontSize: 11 }}>
                          {QUADRANT_VI[s.quadrant]}
                          <span style={{ display: "block", fontSize: 10, color: "var(--text-tertiary)", fontWeight: 400 }}>{num(s.latestClosed.ratio)} / {num(s.latestClosed.momentum)}</span>
                        </td>
                        <td style={{ textAlign: "right", fontSize: 11 }}>{sig?.tdSinceTransition ?? "—"}</td>
                        {sig ? <SectorScreenerCells signal={sig} /> : <td colSpan={4} style={{ fontSize: 11, color: "var(--text-tertiary)" }}>{timing.status === "loading" ? "Đang tính…" : "—"}</td>}
                        <td style={{ textAlign: "right" }}>
                          {sig && <span title={`${ACTION_VI[sig.action] ?? sig.action} · ${sig.decision.headline}`} data-testid="sector-decision" style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 10, whiteSpace: "nowrap",
                            color: sig.decision.level === "FAVORABLE" ? "var(--positive)" : sig.decision.level === "WATCH" ? "var(--warning)" : "var(--text-tertiary)",
                            background: "rgba(148,163,184,0.08)" }}>{LEVEL_VI[sig.decision.level]}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {open && <SectorDeepPanel code={open} sector={sectors.find((s) => s.code === open)} signal={bySector.get(open)} evidence={evidence} onClose={() => setOpen(null)} onFilterSector={onFilterSector} filtered={selectedSector === open} onOpenScanner={openInScanner} />}
    </div>
  );
}
