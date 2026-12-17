// Radar dẫn dắt ngành A-r1 — đọc thuần cho giao diện: đóng góp từng thành phần vào A1, lý do, lọc. Không đổi điểm.
import type { RadarRow } from "./types";

const fin = (x: number | null | undefined): x is number => typeof x === "number" && Number.isFinite(x);
export const num = (x: number | null | undefined, d = 1) => (fin(x) ? x.toFixed(d).replace(".", ",") : "—");
export const signedPct = (x: number | null | undefined, d = 1) => (fin(x) ? `${x > 0 ? "+" : ""}${(x * 100).toFixed(d).replace(".", ",")} %` : "—");

/** Trọng số chốt (radarDefs.js RA.wStock / wSector): A1 = 0,75 × (L + P + C + R)/4 + 0,25 × S. */
export const W_STOCK = 0.75, W_SECTOR = 0.25;

export interface Part { key: "L" | "P" | "C" | "R" | "S"; label: string; value: number; points: number; hint: string }

export function parts(r: RadarRow): Part[] {
  const s = W_STOCK / 4;
  return [
    { key: "L", label: "Dẫn dắt", value: r.L, points: s * r.L, hint: `RS so phần còn lại của ngành: 20 phiên ${signedPct(r.rsex20)}, 63 phiên ${signedPct(r.rsex63)}` },
    { key: "P", label: "Bền vững", value: r.P, points: s * r.P, hint: `${Math.round(r.P / 5)}/20 phiên gần nhất nằm trong 25 % mạnh nhất ngành` },
    { key: "C", label: "Xác nhận", value: r.C, points: s * r.C, hint: `Xu hướng ${r.trend}/6 điều kiện; GTGD phiên tăng ${num(r.U, 0)} % GTGD 20 phiên` },
    { key: "R", label: "Chống chịu", value: r.R, points: s * r.R, hint: `Vượt VN-Index trung bình ${signedPct(r.resRaw, 2)} mỗi phiên VN-Index giảm (60 phiên)` },
    { key: "S", label: "Ngành", value: r.S, points: W_SECTOR * r.S, hint: "Điểm ngành: sức mạnh, độ rộng, lan toả" },
  ];
}

/** Hai thành phần đóng góp nhiều nhất (so với mức trung tính 50) và thành phần kéo lùi nhiều nhất. */
export function reasons(r: RadarRow): { pros: Part[]; cons: Part[] } {
  const ps = parts(r).map((p) => ({ ...p, edge: p.value - 50 }));
  return {
    pros: ps.filter((p) => p.edge > 0).sort((a, b) => b.edge * w(b) - a.edge * w(a)).slice(0, 2),
    cons: ps.filter((p) => p.edge < 0).sort((a, b) => a.edge * w(a) - b.edge * w(b)).slice(0, 2),
  };
}
const w = (p: Part) => (p.key === "S" ? W_SECTOR : W_STOCK / 4);

export type RowFilter = "all" | "leader" | "pillar" | "leaderNonPillar" | "book" | "warn";

export function filterRows(rows: RadarRow[], f: RowFilter, sector: string | null): RadarRow[] {
  return rows.filter((r) => (sector == null || r.sector === sector) && (
    f === "all" ? true : f === "leader" ? r.leader : f === "pillar" ? r.pillar : f === "leaderNonPillar" ? r.leader && !r.pillar : f === "book" ? r.inBook : r.warns.length > 0));
}
