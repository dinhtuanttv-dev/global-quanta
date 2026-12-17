// Nhóm cổ phiếu NG-v1 — đọc biện chứng (hàm thuần): mỗi nhóm có lập luận ỦNG HỘ và PHẢN BIỆN, kèm một kết luận mô tả.
// Ngưỡng dưới đây chỉ để diễn giải số liệu trên giao diện (nhãn "Kinh nghiệm"), KHÔNG phải luật giao dịch và không vào sổ NG-r1.
import type { GroupRow } from "./types";

export const READ_RULES = Object.freeze({ gapNarrow: 0.03, top3Heavy: 0.5, nEffLow: 5, breadthGood: 0.6, breadthWeak: 0.4, flowBreadth: 0.2, flowGain: 1.2,
  persistHigh: 6, persistLow: 3, exitHard: 5, dealHigh: 0.3 });
const R = READ_RULES;

const fin = (x: number | null | undefined): x is number => typeof x === "number" && Number.isFinite(x);
export const pct = (x: number | null | undefined, d = 1) => (fin(x) ? `${(x * 100).toFixed(d).replace(".", ",")} %` : "—");
export const signedPct = (x: number | null | undefined, d = 1) => (fin(x) ? `${x > 0 ? "+" : ""}${pct(x, d)}` : "—");
export const num = (x: number | null | undefined, d = 1) => (fin(x) ? x.toFixed(d).replace(".", ",") : "—");

export type Verdict = "Mạnh, lan toả" | "Mạnh nhưng hẹp" | "Hồi phục sớm" | "Yếu" | "Trung tính" | "Ít mã";
export interface Dialectic { verdict: Verdict; pros: string[]; cons: string[] }

export function dialectic(g: GroupRow): Dialectic {
  const pros: string[] = [], cons: string[] = [];
  const rs20 = g.rs[20], rs5 = g.rs[5], rs65 = g.rs[65], ma50 = g.breadth.ma50, gap = g.concentration.leadershipGap;
  if (fin(rs20) && rs20 > 0) pros.push(`Mạnh hơn VN-Index ${signedPct(rs20)} trong 20 phiên.`);
  if (fin(rs20) && rs20 < 0) cons.push(`Yếu hơn VN-Index ${signedPct(rs20)} trong 20 phiên.`);
  if (fin(rs65) && rs65 > 0) pros.push(`Xu hướng trung hạn (65 phiên) vẫn vượt VN-Index ${signedPct(rs65)}.`);
  if (fin(ma50) && ma50 >= R.breadthGood) pros.push(`Độ rộng tốt: ${pct(ma50, 0)} số mã trên MA50.`);
  if (fin(ma50) && ma50 < R.breadthWeak) cons.push(`Độ rộng hẹp: chỉ ${pct(ma50, 0)} số mã trên MA50.`);
  if (fin(gap) && gap >= R.gapNarrow) cons.push(`Sức mạnh do vài mã kéo: bỏ 3 mã lớn nhất thì RS20 thấp hơn ${pct(gap)} (${g.concentration.top3.join(", ")}).`);
  if (fin(gap) && gap <= -R.gapNarrow) pros.push(`Phần còn lại của nhóm mạnh hơn 3 mã lớn nhất (${pct(-gap)}): sức mạnh không phụ thuộc trụ.`);
  if ((fin(g.concentration.top3Share) && g.concentration.top3Share >= R.top3Heavy) || (fin(g.concentration.nEff) && g.concentration.nEff < R.nEffLow))
    cons.push(`Dòng tiền tập trung: 3 mã chiếm ${pct(g.concentration.top3Share, 0)} GTGD, số mã hiệu dụng ${num(g.concentration.nEff)}.`);
  if (fin(g.flow.flowBreadth) && g.flow.flowBreadth >= R.flowBreadth) pros.push(`Tiền vào lan rộng: ${pct(g.flow.flowBreadth, 0)} số mã có GTGD đột biến kèm giá tăng.`);
  if (fin(g.flow.flowGain) && g.flow.flowGain >= R.flowGain) pros.push(`GTGD phiên cuối gấp ${num(g.flow.flowGain, 2)} lần trung vị 20 phiên.`);
  if (fin(g.foreign.net20Bn) && g.foreign.net20Bn > 0 && g.foreign.persistence10 >= R.persistHigh) pros.push(`Khối ngoại mua ròng bền: ${num(g.foreign.net20Bn, 0)} tỷ / 20 phiên, ${g.foreign.persistence10}/10 phiên ròng mua.`);
  if (fin(g.foreign.net20Bn) && g.foreign.net20Bn < 0 && g.foreign.persistence10 <= R.persistLow) cons.push(`Khối ngoại bán ròng: ${num(g.foreign.net20Bn, 0)} tỷ / 20 phiên, chỉ ${g.foreign.persistence10}/10 phiên ròng mua.`);
  if (g.breadth.nh52 > g.breadth.nl52 && g.breadth.nh52 > 0) pros.push(`${g.breadth.nh52} mã lập đỉnh ${g.breadth.shortWindow ? `${g.breadth.window52} phiên` : "52 tuần"}, ${g.breadth.nl52} mã lập đáy.`);
  if (g.breadth.nl52 > g.breadth.nh52 && g.breadth.nl52 > 0) cons.push(`${g.breadth.nl52} mã lập đáy ${g.breadth.shortWindow ? `${g.breadth.window52} phiên` : "52 tuần"}, chỉ ${g.breadth.nh52} mã lập đỉnh.`);
  if (fin(g.exit.days10Bn) && g.exit.days10Bn > R.exitHard) cons.push(`Khó thoát hàng: bán 10 tỷ mất khoảng ${num(g.exit.days10Bn)} phiên (trung vị, 20 % thanh khoản).`);
  if (fin(g.exit.dealShare20) && g.exit.dealShare20 >= R.dealHigh) cons.push(`Thoả thuận chiếm ${pct(g.exit.dealShare20, 0)} GTGD: thanh khoản khớp lệnh thấp hơn con số tổng.`);
  if (g.rrg?.quadrant === "LEADING") pros.push("RRG tuần ở góc Dẫn dắt.");
  if (g.rrg?.quadrant === "IMPROVING") pros.push("RRG tuần ở góc Cải thiện.");
  if (g.rrg?.quadrant === "WEAKENING") cons.push("RRG tuần ở góc Suy yếu: động lượng tương đối đang giảm.");
  if (g.thin) cons.push(`Chỉ ${g.n} mã: số liệu dễ nhiễu.`);
  let verdict: Verdict = "Trung tính";
  if (g.thin) verdict = "Ít mã";
  else if (fin(rs20) && rs20 > 0 && fin(ma50) && ma50 >= 0.5 && !(fin(gap) && gap >= R.gapNarrow)) verdict = "Mạnh, lan toả";
  else if (fin(rs20) && rs20 > 0) verdict = "Mạnh nhưng hẹp";
  else if (fin(rs5) && rs5 > 0 && g.rrg?.quadrant === "IMPROVING") verdict = "Hồi phục sớm";
  else if (fin(rs20) && rs20 < 0 && fin(ma50) && ma50 < R.breadthWeak) verdict = "Yếu";
  return { verdict, pros, cons };
}

export interface MarketRead { strongest: GroupRow[]; weakest: GroupRow[]; size: string | null; foreign: string | null; transfer: string | null }

/** Đọc toàn cảnh: 3 nhóm mạnh / yếu nhất theo RS20 (bỏ nhóm ít mã), xoay vòng quy mô, khối ngoại, nhóm chuyển sàn. */
export function marketRead(rows: GroupRow[]): MarketRead {
  const ok = rows.filter((r) => !r.thin && fin(r.rs[20]));
  const byRs = [...ok].sort((a, b) => (b.rs[20] as number) - (a.rs[20] as number));
  const lon = rows.find((r) => r.id === "CAP_LON"), nho = rows.find((r) => r.id === "CAP_NHO");
  let size: string | null = null;
  if (lon && nho && fin(lon.rs[20]) && fin(nho.rs[20])) {
    const d = (nho.rs[20] as number) - (lon.rs[20] as number);
    size = d > 0 ? `Vốn hoá nhỏ đang mạnh hơn vốn hoá lớn ${pct(d)} (20 phiên): dòng tiền ưa rủi ro.` : `Vốn hoá lớn đang mạnh hơn vốn hoá nhỏ ${pct(-d)} (20 phiên): dòng tiền phòng thủ, ưa trụ.`;
  }
  const withF = rows.filter((r) => !r.thin && fin(r.foreign.net20Bn));
  let foreign: string | null = null;
  if (withF.length) {
    const buy = withF.reduce((a, b) => ((b.foreign.net20Bn as number) > (a.foreign.net20Bn as number) ? b : a));
    const sell = withF.reduce((a, b) => ((b.foreign.net20Bn as number) < (a.foreign.net20Bn as number) ? b : a));
    foreign = `Khối ngoại mua ròng nhiều nhất ở ${buy.label} (${num(buy.foreign.net20Bn, 0)} tỷ), bán ròng nhiều nhất ở ${sell.label} (${num(sell.foreign.net20Bn, 0)} tỷ) trong 20 phiên.`;
  }
  const goc = rows.find((r) => r.id === "EX_GOC_HNX");
  const transfer = goc && goc.n > 0 ? `${goc.n} mã gốc HNX đang giao dịch trên HOSE; RS20 của nhóm ${signedPct(goc.rs[20])}.` : null;
  return { strongest: byRs.slice(0, 3), weakest: byRs.slice(-3).reverse(), size, foreign, transfer };
}

export type SortKey = "rs5" | "rs20" | "rs65" | "rs130" | "ma50" | "gap" | "flowBreadth" | "share" | "foreign" | "exit" | "n";
const KEY: Record<SortKey, (g: GroupRow) => number | null> = {
  rs5: (g) => g.rs[5], rs20: (g) => g.rs[20], rs65: (g) => g.rs[65], rs130: (g) => g.rs[130], ma50: (g) => g.breadth.ma50,
  gap: (g) => g.concentration.leadershipGap, flowBreadth: (g) => g.flow.flowBreadth, share: (g) => g.flow.valueShare20,
  foreign: (g) => g.foreign.net20Bn, exit: (g) => g.exit.days10Bn, n: (g) => g.n,
};
/** Sắp xếp; ô trống luôn xuống cuối. */
export function sortRows(rows: GroupRow[], key: SortKey, desc = true): GroupRow[] {
  const f = KEY[key];
  return [...rows].sort((a, b) => {
    const x = f(a), y = f(b);
    if (!fin(x) && !fin(y)) return 0; if (!fin(x)) return 1; if (!fin(y)) return -1;
    return desc ? y - x : x - y;
  });
}
