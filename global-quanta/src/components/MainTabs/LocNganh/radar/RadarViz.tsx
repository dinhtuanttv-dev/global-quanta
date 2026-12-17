// Radar dẫn dắt — thành phần hình ảnh (mô tả): bản đồ Dẫn dắt × Vốn hoá, Ai kéo ngành, đường RS thu nhỏ, thanh điểm.
// SVG thuần + token QUANTA (lớp CSS trong sector-radar.css), không màu viết cứng, không thư viện biểu đồ.
import { useMemo } from "react";
import type { RadarRow, RadarSector } from "../../../../lib/sectorRadar/types";
import { capText, num, signedPct, stageTone } from "../../../../lib/sectorRadar/read";

const fin = (x: number | null | undefined): x is number => typeof x === "number" && Number.isFinite(x);

export function ScoreBar({ value, w = 48 }: { value: number | null | undefined; w?: number }) {
  const v = fin(value) ? Math.max(0, Math.min(100, value)) : 0;
  return (
    <svg className="ra-bar" width={w} height={6} viewBox={`0 0 ${w} 6`} aria-hidden="true">
      <rect x={0} y={0} width={w} height={6} rx={3} className="ra-bar-bg" />
      <rect x={0} y={0} width={(v / 100) * w} height={6} rx={3} className="ra-bar-fill" />
    </svg>
  );
}

export function RsSpark({ points, w = 72, h = 20 }: { points?: number[]; w?: number; h?: number }) {
  if (!points || points.length < 2) return <span className="sg-muted">—</span>;
  const lo = Math.min(...points, 100), hi = Math.max(...points, 100);
  const x = (i: number) => (i / (points.length - 1)) * w, y = (v: number) => h - 1 - ((v - lo) / (hi - lo || 1)) * (h - 2);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p).toFixed(1)}`).join("");
  const up = points[points.length - 1] >= 100;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="ra-spark" aria-label={`Đường RS 60 phiên: ${num(points[points.length - 1] - 100)} %`}>
      <line x1={0} x2={w} y1={y(100)} y2={y(100)} className="ra-spark-base" />
      <path d={d} className={up ? "ra-spark-up" : "ra-spark-down"} />
    </svg>
  );
}

const TIERS = ["Lớn", "Vừa", "Nhỏ"] as const;

/**
 * Bản đồ Dẫn dắt × Vốn hoá. Trục ngang = hạng RS so ngành TRONG nhóm vốn hoá (0–100, phải = dẫn dắt hơn các mã cùng cỡ);
 * dải dọc = 3 nhóm vốn hoá (trong dải: vốn hoá log). Cỡ chấm = GTGD TB60, màu = giai đoạn SEPA, vòng sáng = RS dẫn trước giá,
 * viền đôi = phá nền / gần điểm mua. Luôn vẽ toàn universe; mã ngoài bộ lọc làm mờ (active). Bấm chấm -> mở thẻ mã.
 */
export function LeaderMap({ rows, active, selected, onPick }: { rows: RadarRow[]; active?: ReadonlySet<string>; selected: string | null; onPick: (t: string) => void }) {
  const W = 760, H = 342, L = 56, R = 20, T = 26, B = 34, bandH = (H - T - B) / 3;
  const pts = useMemo(() => {
    const ok = rows.filter((r) => fin(r.qTier) && fin(r.cap) && r.tier);
    const band = new Map(TIERS.map((t) => [t, ok.filter((r) => r.tier === t).map((r) => Math.log10(r.cap as number))]));
    const vmax = Math.max(1, ...ok.map((r) => r.avgValue60));
    return ok.map((r) => {
      const logs = band.get(r.tier as (typeof TIERS)[number]) ?? [], lo = Math.min(...logs), hi = Math.max(...logs);
      const bi = TIERS.indexOf(r.tier as (typeof TIERS)[number]);
      const fy = hi > lo ? (Math.log10(r.cap as number) - lo) / (hi - lo) : 0.5;
      return { r, x: L + ((r.qTier as number) / 100) * (W - L - R), y: T + bi * bandH + (1 - fy) * (bandH - 16) + 8, rad: 3 + 7 * Math.sqrt(r.avgValue60 / vmax) };
    });
  }, [rows, W, L, R, T, bandH]);
  // nhãn: dẫn dắt mạnh nhất mỗi nhóm + trụ + đang chọn (tránh rối)
  const labelled = useMemo(() => {
    const s = new Set<string>();
    for (const t of TIERS) pts.filter((p) => p.r.tier === t).sort((a, b) => (b.r.qTier ?? 0) - (a.r.qTier ?? 0)).slice(0, 3).forEach((p) => s.add(p.r.ticker));
    pts.filter((p) => (p.r.impact?.rank ?? 99) <= 5 || p.r.rsLeadsPrice).forEach((p) => s.add(p.r.ticker));
    if (selected) s.add(selected);
    return s;
  }, [pts, selected]);
  return (
    <div className="ra-map-wrap" data-testid="ra-map">
      <svg viewBox={`0 0 ${W} ${H}`} className="ra-map" role="img" aria-label="Bản đồ dẫn dắt theo vốn hoá">
        {TIERS.map((t, i) => (
          <g key={t}>
            <rect x={L} y={T + i * bandH} width={W - L - R} height={bandH} className={i % 2 ? "ra-band ra-band-alt" : "ra-band"} />
            <text x={L - 8} y={T + i * bandH + bandH / 2} className="ra-axis ra-axis-tier" textAnchor="end" dominantBaseline="middle">{t}</text>
          </g>
        ))}
        {[25, 50, 75].map((q) => <line key={q} x1={L + (q / 100) * (W - L - R)} x2={L + (q / 100) * (W - L - R)} y1={T} y2={H - B} className={q === 75 ? "ra-grid ra-grid-lead" : "ra-grid"} />)}
        <text x={L + 0.875 * (W - L - R)} y={T - 9} className="ra-axis ra-zone" textAnchor="middle">Vùng dẫn dắt (hạng ≥ 75)</text>
        {[0, 25, 50, 75, 100].map((q) => <text key={q} x={L + (q / 100) * (W - L - R)} y={H - B + 14} className="ra-axis" textAnchor="middle">{q}</text>)}
        <text x={L + (W - L - R) / 2} y={H - 4} className="ra-axis" textAnchor="middle">Hạng RS so ngành trong cùng nhóm vốn hoá →</text>
        {pts.map(({ r, x, y, rad }) => (
          <g key={r.ticker} className={`ra-dot ra-tone-${stageTone(r.stage)}${selected === r.ticker ? " is-sel" : ""}${active && !active.has(r.ticker) ? " is-dim" : ""}`} data-testid={`ra-dot-${r.ticker}`}
            onClick={() => onPick(r.ticker)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") onPick(r.ticker); }}>
            <title>{`${r.ticker} · ${r.sectorName} · ${r.tier} ${capText(r.cap)} · hạng RS trong nhóm ${num(r.qTier, 0)} · ${r.stageLabel ?? "chưa rõ giai đoạn"}${r.base ? ` · ${r.base.name} ${r.base.statusVi}` : ""}${r.rsLeadsPrice ? " · RS dẫn trước giá" : ""}`}</title>
            {r.rsLeadsPrice ? <circle cx={x} cy={y} r={rad + 4} className="ra-halo" /> : null}
            <circle cx={x} cy={y} r={rad} className="ra-dot-core" />
            {r.base && (r.base.status === "BREAKOUT" || r.base.status === "NEAR_PIVOT") ? <circle cx={x} cy={y} r={rad + 2} className="ra-ring" /> : null}
            {labelled.has(r.ticker) ? (x > W - 110
              ? <text x={x - rad - 3} y={y + 3} className="ra-dot-label" textAnchor="end">{r.ticker}</text>
              : <text x={x + rad + 3} y={y + 3} className="ra-dot-label">{r.ticker}</text>) : null}
          </g>
        ))}
      </svg>
      <div className="ra-legend">
        <span><i className="ra-lg ra-tone-up" />GĐ2 tăng</span><span><i className="ra-lg ra-tone-flat" />GĐ1 tích luỹ</span>
        <span><i className="ra-lg ra-tone-warn" />GĐ3 phân phối</span><span><i className="ra-lg ra-tone-down" />GĐ4 giảm</span>
        <span><i className="ra-lg ra-lg-halo" />RS dẫn trước giá</span><span><i className="ra-lg ra-lg-ring" />Phá nền / gần điểm mua</span>
        <span className="sg-muted">Cỡ chấm = GTGD 60 phiên. Trong mỗi dải: vốn hoá lớn ở trên.</span>
      </div>
    </div>
  );
}

const READ_TONE: Record<string, string> = { "Rộng": "up", "Trụ kéo": "warn", "Mã nhỏ dẫn, trụ đè": "accent", "Yếu": "down" };

/** Ai kéo ngành: RS20 bình quân đều so với theo vốn hoá + mã kéo / đè. */
export function SectorFlow({ sectors, selected, onSelect, onPickTicker }: { sectors: RadarSector[]; selected: string | null; onSelect: (c: string | null) => void; onPickTicker: (t: string) => void }) {
  const list = sectors.filter((s) => !s.thin && s.read);
  const m = Math.max(0.02, ...list.flatMap((s) => [Math.abs(s.rs20 ?? 0), Math.abs(s.rs20cw ?? 0)]));
  const bar = (v: number | null | undefined, cls: string) => {
    const w = fin(v) ? (Math.min(Math.abs(v), m) / m) * 50 : 0;
    return <svg className="ra-flow-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><line x1={50} x2={50} y1={0} y2={8} className="ra-flow-mid" />{fin(v) ? <rect x={v >= 0 ? 50 : 50 - w} y={1} width={w} height={6} rx={2} className={`${cls} ${v >= 0 ? "is-up" : "is-down"}`} /> : null}</svg>;
  };
  return (
    <div className="ra-flow" data-testid="ra-flow">
      {list.map((s) => (
        <div key={String(s.code)} className={selected === s.code ? "ra-flow-row is-sel" : "ra-flow-row"} data-testid={`ra-flow-${s.code}`}>
          <button type="button" className="ra-flow-name" onClick={() => onSelect(selected === s.code ? null : s.code)} title="Lọc mã theo ngành">
            <b>{s.name}</b> <span className={`ra-chip ra-chip-${READ_TONE[s.read as string] ?? "flat"}`}>{s.read}</span>
            {fin(s.dS5) && Math.abs(s.dS5) >= 5 ? <span className={s.dS5 > 0 ? "sg-pos ra-ds" : "sg-neg ra-ds"} title="Điểm ngành S so với 5 phiên trước">{s.dS5 > 0 ? "▲" : "▼"}{num(Math.abs(s.dS5), 0)}</span> : null}
          </button>
          <div className="ra-flow-bars">
            <div className="ra-flow-line"><span className="ra-flow-k">Đều</span>{bar(s.rs20, "ra-flow-ew")}<span className={`ra-flow-v ${fin(s.rs20) && s.rs20 > 0 ? "sg-pos" : "sg-neg"}`}>{signedPct(s.rs20)}</span></div>
            <div className="ra-flow-line"><span className="ra-flow-k">Vốn hoá</span>{bar(s.rs20cw, "ra-flow-cw")}<span className={`ra-flow-v ${fin(s.rs20cw) && s.rs20cw > 0 ? "sg-pos" : "sg-neg"}`}>{signedPct(s.rs20cw)}</span></div>
          </div>
          <div className="ra-flow-who">
            {(s.pullUp ?? []).map(([t, v]) => <button key={t} type="button" className="sg-chip ra-who-up" onClick={() => onPickTicker(t)} title={`Đóng góp ${signedPct(v, 2)} vào RS20 theo vốn hoá`}>▲ {t}</button>)}
            {(s.pullDown ?? []).map(([t, v]) => <button key={t} type="button" className="sg-chip ra-who-down" onClick={() => onPickTicker(t)} title={`Đóng góp ${signedPct(v, 2)} vào RS20 theo vốn hoá`}>▼ {t}</button>)}
          </div>
        </div>
      ))}
      {!list.length ? <p className="sg-muted">Chưa có vốn hoá để so sánh hai cách tính.</p> : null}
    </div>
  );
}
