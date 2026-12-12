// @gq/quant-core · cycle3d v1.3 — lớp đồng thuận (đặc tả mục 6). Chỉ khung W bỏ phiếu; M và D chỉ hiển thị.
// Hai nguyên tắc không đổi: không trường phái nào thắng trường phái nào (bản ghi luôn mang đủ năm view), và buyCap KHÔNG BAO GIỜ nâng.
import type { EvidenceLevel } from "../../phaseCore/evidence";
import { opposite } from "../../phaseCore/canonical";
import type { CanonicalState, Cycle3DView, EnsembleFlag, EnsembleLabel, EnsembleRow, BuyCap, School } from "../core/contract";

export interface ConsensusCtx {
  phaLechS4: boolean;             // cờ sẵn có của Cổng 0 tại phiên cuối
  ens2Status: EvidenceLevel;      // statusOf("C3D/H-ENS-2"): chỉ DA_KIEM_DINH mới cho LECH_NGUOC hạ tín hiệu
  maLechNhieu?: boolean;          // tính từ lịch sử 52 tuần (xem maLechNhieu dưới)
}

const isTemp = (v: Cycle3DView) => v.warnings.some((w) => w.startsWith("PHA_TAM"));
export const validBallot = (v: Cycle3DView) => v.votes && v.frame === "W" && v.state !== "KHONG_RO" && !isTemp(v);

/** Gộp phiếu: mỗi nhóm một phiếu; thành viên hợp lệ khác nhau thì phiếu nhóm là KHONG_RO và bị bỏ. */
export function mergeByGroup(valid: Cycle3DView[], groups: readonly (readonly string[])[]): { schools: School[]; state: CanonicalState }[] {
  const out: { schools: School[]; state: CanonicalState }[] = [];
  const used = new Set<School>();
  for (const g of groups) {
    const members = valid.filter((v) => g.includes(v.school));
    members.forEach((m) => used.add(m.school));
    if (!members.length) continue;
    const states = new Set(members.map((m) => m.state));
    if (states.size === 1) out.push({ schools: members.map((m) => m.school), state: members[0].state });
  }
  for (const v of valid) if (!used.has(v.school)) out.push({ schools: [v.school], state: v.state });
  return out;
}

/** Chu kỳ thời gian khác cả Weinstein lẫn Cổng 0 (cả ba phải có trạng thái rõ ở khung W). */
export function timeCycleDisagrees(views: Cycle3DView[]): boolean {
  const s = (sc: School) => views.find((v) => v.school === sc && v.frame === "W")?.state ?? "KHONG_RO";
  const tc = s("timeCycle"), wn = s("weinstein"), c0 = s("cong0");
  if (tc === "KHONG_RO" || wn === "KHONG_RO" || c0 === "KHONG_RO") return false;
  return tc !== wn && tc !== c0;
}

export function consensus(views: Cycle3DView[], groups: readonly (readonly string[])[], ctx: ConsensusCtx): EnsembleRow {
  const voters = views.filter((v) => v.votes && v.frame === "W");
  const valid = voters.filter(validBallot);
  const ballots = mergeByGroup(valid, groups);
  const n = ballots.length;
  const counts = new Map<CanonicalState, number>();
  for (const b of ballots) counts.set(b.state, (counts.get(b.state) ?? 0) + 1);
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const tie = sorted.length > 1 && sorted[0][1] === sorted[1][1];
  const majority = sorted.length && !tie ? sorted[0][0] : null;
  const k = sorted.length ? sorted[0][1] : 0;

  const flags: EnsembleFlag[] = [];
  if (ballots.some((a) => ballots.some((b) => opposite(a.state, b.state)))) flags.push("LECH_NGUOC");
  if (timeCycleDisagrees(views)) flags.push("CK_LECH_XU_HUONG");
  if (ctx.phaLechS4) flags.push("PHA_LECH_S4");
  if (ctx.maLechNhieu) flags.push("MA_LECH_NHIEU");

  const unclear = voters.length - valid.length;
  const label: EnsembleLabel =
    unclear >= 2 ? "THIEU_TIN_HIEU" :
    flags.includes("LECH_NGUOC") ? "LECH_NGUOC" :
    majority && k === n && n >= 3 ? (n >= 4 ? "DONG_THUAN_4" : "DONG_THUAN_3") :
    majority && k >= 3 ? "DONG_THUAN_3" : "CHUA_RO";

  const buyCap: BuyCap =
    flags.includes("PHA_LECH_S4") ? "CO_DIEU_KIEN" :
    flags.includes("LECH_NGUOC") && ctx.ens2Status === "DA_KIEM_DINH" ? "CO_DIEU_KIEN" : "KHONG_DOI";
  return { frame: "W", majority, k, n, label, flags, buyCap, huong: directionOnly(ballots, n) };
}

/** Biến thể (b): chỉ đếm hướng. Hàm riêng để test và để báo cáo dev so hai biến thể trên cùng phiếu. */
export function directionOnly(ballots: readonly { state: CanonicalState }[], n = ballots.length): "TANG" | "GIAM" | null {
  if (n < 3) return null;
  const up = ballots.filter((b) => b.state === "TANG").length, dn = ballots.filter((b) => b.state === "GIAM").length;
  if (up >= 2 && dn === 0) return "TANG";
  if (dn >= 2 && up === 0) return "GIAM";
  return null;
}

/** Áp giới hạn trên lên mức phù hợp của Cổng 0: chỉ có thể giữ nguyên hoặc hạ về "có điều kiện". */
export function applyBuyCap<T extends string>(level: T, cap: BuyCap, downgrade: T): T {
  return cap === "CO_DIEU_KIEN" ? downgrade : level;
}

/** MA_LECH_NHIEU: trong `lookbackW` tuần gần nhất, LECH_NGUOC chiếm hơn `share` số tuần có nhãn. */
export function maLechNhieu(history: readonly boolean[], lookbackW: number, share: number): boolean {
  const h = history.slice(-lookbackW);
  return h.length >= Math.min(lookbackW, 26) && h.filter(Boolean).length / h.length > share;
}
