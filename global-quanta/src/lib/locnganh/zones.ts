// Vùng giá ngành SZ-v1: kiểu dữ liệu của /api/market/sectors/:code/zones và câu chữ hiển thị (thuần, có test).
export interface SectorZone { kind: "buy" | "avoid"; from: string; to: string | null; sessions: number; ret: number | null }
export interface SectorZonesDoc {
  engine: string; dataAsOf: string; code: string; name: string; evidence: "pooled" | "low" | "none";
  state: "buy" | "avoid" | "none" | "missing"; since: string | null; sessions: number | null; z: number | null; breadth: number | null;
  zones: SectorZone[]; series: [string, number, number | null][];
  research: { source: string; from: string; to: string; horizon: number; buy: { up: number; base: number; range: readonly [number, number]; n: number }; hold: { zonePct: number; zoneDrawdown: number; indexPct: number; indexDrawdown: number } };
  own: { from: string | null; to: string | null; horizon: number; n: number; up: number | null; base: number | null };
}

/** Màu đã kiểm phân biệt được với người mù màu trên nền tối; luôn đi kèm nhãn chữ. */
export const ZONE_META = { buy: { label: "Vùng mua", color: "#12b3a0" }, avoid: { label: "Vùng tránh", color: "#e0563f" } } as const; // ui-exempt: màu dữ liệu biểu đồ
/** Ít lần mở hơn mức này thì không in tỷ lệ của rổ dự án. */
export const MIN_OWN_OPENS = 30;

export const dateVi = (d: string) => (d.length === 7 ? `${d.slice(5)}/${d.slice(0, 4)}` : `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`);
const p0 = (v: number) => `${Math.round(v * 100)}%`;
const n1 = (v: number) => String(v).replace(".", ",");

export function stateLine(d: SectorZonesDoc): string {
  if (d.state === "missing") return "Phiên gần nhất thiếu dữ liệu nên chưa xếp vùng.";
  if (d.state === "none") return "Ngành đang ở ngoài cả hai vùng.";
  const open = `mở từ ${dateVi(d.since ?? "")}, ${d.sessions} phiên`;
  return d.state === "buy" ? `Ngành đang trong vùng mua (${open}).` : `Ngành đang trong vùng tránh (${open}): hạn chế mua thêm, không phải lời nhắc bán.`;
}

/** Phần hơn mức bình thường còn nằm trong ±2 sai số của tỷ lệ. Các lần mở hay trùng ngày giữa nhiều ngành nên sai số thật còn rộng hơn: chỉ được dùng để nói "chưa chắc". */
export const withinNoise = (o: { n: number; up: number; base: number }): boolean => Math.abs(o.up - o.base) < 2 * Math.sqrt((o.base * (1 - o.base)) / o.n);

/** Các câu bằng chứng: mỗi con số đi kèm mức bình thường, nguồn, cỡ mẫu và ngày cuối. */
export function evidenceLines(d: SectorZonesDoc): string[] {
  const r = d.research, avoid = "Vùng tránh không phải tín hiệu bán: khi kiểm, giá ngành sau đó vẫn tăng nhiều hơn giảm.";
  if (d.evidence === "none") return ["Ngành này quá ít mã hoặc quá ít dữ liệu nên không in tỷ lệ.", avoid];
  const own = d.own.n >= MIN_OWN_OPENS && d.own.up !== null && d.own.base !== null && d.own.from && d.own.to
    ? [`Đếm trên rổ mã của dự án (danh sách hôm nay), ${dateVi(d.own.from)} đến ${dateVi(d.own.to)}: ${p0(d.own.up)} trong ${d.own.n} lần mở, bình thường ${p0(d.own.base)}. ${withinNoise({ n: d.own.n, up: d.own.up, base: d.own.base }) ? "Chênh lệch này còn trong sai số, chưa chắc hơn mức bình thường. " : ""}Mẫu ngắn, chỉ để đối chiếu.`] : [];
  return [
    `Khi vùng mua vừa mở, sau ${r.horizon} phiên giá ngành tăng khoảng ${p0(r.buy.up)} số lần; bình thường là ${p0(r.buy.base)}. Chỉ áp cho ngày vùng vừa mở.`,
    `Đo trên rổ nghiên cứu (giá ${r.source}, ${r.from.slice(0, 4)} đến ${dateVi(r.to)}, ${r.buy.n} lần mở, sai số ${p0(r.buy.range[0])} đến ${p0(r.buy.range[1])}), gộp mọi ngành, không phải rổ của dự án.${d.evidence === "low" ? " Riêng ngành này ít dữ liệu." : ""}`,
    ...own,
    `Chỉ giữ ngành trong vùng mua chưa hơn được giữ VN-Index: ${n1(r.hold.zonePct)}% so với ${n1(r.hold.indexPct)}% mỗi năm, đổi lại mức giảm sâu nhất là ${r.hold.zoneDrawdown}% so với ${r.hold.indexDrawdown}%.`,
    avoid,
  ];
}
