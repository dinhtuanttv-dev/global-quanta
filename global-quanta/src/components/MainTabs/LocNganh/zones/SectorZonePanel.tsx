// T-263 (docs/nganh-vung-gia): đường giá của một ngành, tô vùng mua / vùng tránh. Chỉ hiện khi Gateway bật FEATURE_SECTOR_ZONES. MÔ TẢ.
import { useMemo, useState } from "react";
import { useSectorZones } from "../../../../hooks/useSectorZones";
import { dateVi, evidenceLines, stateLine, ZONE_META } from "../../../../lib/locnganh/zones";
import { EvidenceBadge } from "../../../shared/glass";
import LineChart from "../../KetNoiTheGioi/commodity/LineChart";

const RANGES = [{ label: "1 năm", n: 250 }, { label: "3 năm", n: 750 }, { label: "Tất cả", n: Infinity }] as const;
const LINE_COLOR = "#cbd5e1"; // ui-exempt: màu đường giá trên biểu đồ
const signed = (v: number | null) => (v === null ? "—" : `${v > 0 ? "+" : ""}${(v * 100).toFixed(1).replace(".", ",")}%`);

/** Một mã chiếm từ mức này của rổ thì đường giá ngành thực chất là giá của mã đó. */
export const TOP_HEAVY = 0.5;

export default function SectorZonePanel({ code, top }: { code: string; /** Mã nặng nhất của rổ. */ top?: { ticker: string; weight: number } }) {
  const { data, error } = useSectorZones(code, true);
  const [range, setRange] = useState<number>(250);
  const view = useMemo(() => {
    if (!data) return null;
    const rows = data.series.slice(-range), first = rows[0]?.[0] ?? "";
    return {
      series: [{ key: "price", label: "Giá ngành", color: LINE_COLOR, points: rows.map(([d, c]) => [d, c] as [string, number]) }],
      bands: data.zones.filter((z) => z.to === null || z.to > first).map((z) => ({ from: z.from, to: z.to, ...ZONE_META[z.kind] })),
    };
  }, [data, range]);
  // Ngành cấp 3 hoặc rổ < 3 mã: Gateway trả 404 kèm lý do -> một dòng chữ, phần còn lại của bảng vẫn dùng được.
  if (error) return <p data-testid="sector-zones-empty" style={{ fontSize: 11, color: "var(--text-tertiary)", margin: "0 0 10px" }}>{error.message}</p>;
  if (!data || !view) return <div className="t1-state-msg">Đang tải đường giá ngành…</div>;
  const [main, ...rest] = evidenceLines(data);
  return (
    <section className="panel-block" style={{ padding: 10, marginBottom: 10 }} data-testid="sector-zones" aria-label={`Đường giá ngành ${data.name} và các vùng`}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 6 }}>
        <b style={{ fontSize: 13, color: "var(--q-text)" }} data-testid="sector-zones-state">{stateLine(data)}</b>
        <EvidenceBadge kind="exploratory" label="Mô tả, chưa kiểm định" title="Mô tả lịch sử, không phải khuyến nghị mua bán." />
        <div className="ta-pill-seg" role="group" aria-label="Khoảng thời gian" style={{ marginLeft: "auto" }}>
          {RANGES.map((r) => <button key={r.label} type="button" aria-pressed={range === r.n} onClick={() => setRange(r.n)}>{r.label}</button>)}
        </div>
      </div>
      <div style={{ display: "flex", gap: 12, fontSize: 11, color: "var(--text-secondary)", marginBottom: 4 }} data-testid="sector-zones-legend">
        {Object.values(ZONE_META).map((m) => <span key={m.label}><span aria-hidden="true" style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, marginRight: 5, background: m.color }} />{m.label}</span>)}
      </div>
      <LineChart series={view.series} bands={view.bands} height={240} testId="sector-zones-chart" ariaLabel={`Giá ngành ${data.name} tới ${dateVi(data.dataAsOf)}, có ${view.bands.length} vùng được tô`} />
      {top && top.weight >= TOP_HEAVY && <p style={{ fontSize: 12, margin: "8px 0 0", color: "var(--q-warn)" }} data-testid="sector-zones-heavy">{top.ticker} chiếm {Math.round(top.weight * 100)}% rổ, nên đường giá này gần như là giá của {top.ticker}, không phải của cả ngành.</p>}
      <p style={{ fontSize: 12, margin: "8px 0 0" }} data-testid="sector-zones-evidence">{main}</p>
      {rest.map((t) => <p key={t} style={{ fontSize: 11, color: "var(--text-secondary)", margin: "4px 0 0" }}>{t}</p>)}
      <details style={{ marginTop: 8, fontSize: 11 }}>
        <summary style={{ cursor: "pointer", color: "var(--text-secondary)" }}>Các vùng gần đây</summary>
        <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 4 }} data-testid="sector-zones-table">
          <thead><tr style={{ color: "var(--text-tertiary)" }}><th style={{ textAlign: "left" }}>Vùng</th><th style={{ textAlign: "left" }}>Mở</th><th style={{ textAlign: "left" }}>Đóng</th><th style={{ textAlign: "right" }}>Phiên</th><th style={{ textAlign: "right" }}>Giá ngành từ lúc mở</th></tr></thead>
          <tbody>
            {data.zones.slice(-10).reverse().map((z) => (
              <tr key={`${z.kind}-${z.from}`} style={{ borderTop: "1px solid var(--bg-surface-2)" }}>
                <td><span aria-hidden="true" style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, marginRight: 6, background: ZONE_META[z.kind].color }} />{ZONE_META[z.kind].label}</td>
                <td>{dateVi(z.from)}</td><td>{z.to ? dateVi(z.to) : "đang mở"}</td><td style={{ textAlign: "right" }}>{z.sessions}</td><td style={{ textAlign: "right" }}>{signed(z.ret)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ color: "var(--text-tertiary)", margin: "6px 0 0" }}>Vùng mua mở khi giá ngành tăng mạnh hơn hẳn mức dao động thường ngày (20 phiên), đóng khi đà mất hoặc sau 40 phiên. Vùng tránh mở khi chỉ còn dưới 30% số mã trên đường trung bình 50 phiên và giá đang giảm.</p>
      </details>
    </section>
  );
}
