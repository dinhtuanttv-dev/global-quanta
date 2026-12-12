// @gq/quant-core · cycle3d v1.3 · đăng ký trước (đặc tả 7.5). Tệp này ghi MỌI thứ sẽ được phán trên tập khóa TRƯỚC khi nhìn tập khóa:
// phiên bản quy tắc, hash cấu hình (sau khi áp selected.json), commit mã nguồn, giả thuyết và tiêu chí, độ lệch so với đặc tả, MDE dự kiến.
// Thuần: không đọc git hay ổ đĩa; script cycle3d-prereg.ts lo phần đó rồi gọi buildPrereg.
import { sha256Hex, stableStringify } from "../../cong0/hash";
import { CAU_HINH_V04 } from "../../cong0/config";
import { HYPOTHESES } from "../../validation/registry";
import { CYCLE3D_RULE_VERSION, cycle3dConfigHash, type Cycle3DConfig } from "../core/config";
import { COOLDOWN_W, COSTS } from "./events";

/** Độ lệch có chủ đích so với đặc tả, suy từ độ sâu dữ liệu hoặc từ định nghĩa vận hành, KHÔNG từ lợi suất. Ghi nguyên văn vào tệp. */
export const C3D_DEVIATIONS: readonly string[] = Object.freeze([
  "Thời điểm đánh giá: tuần k coi là đã đóng ở nến ngày đầu tiên của tuần k+1 (thường là thứ Hai); vào lệnh ở giá mở cửa phiên kế tiếp. Lệch 1 phiên so với đặc tả 7.3 (vào ở mở cửa phiên đầu tuần k+1) để không dùng giá đóng cửa của chính phiên vào lệnh.",
  "Weinstein khung W dùng MA30 tuần cổ điển (w30-1.0) thay vì MA200 tuần của mtf3, vì Gateway chỉ có ≈ 156 tuần.",
  "Chu kỳ thời gian khung W: maxPeriod 40, windowMult 1,5 (cố định) để vừa độ sâu dữ liệu.",
  "H-ENS-2: tín hiệu mua Cổng 0 chia theo cờ LECH_NGUOC của tuần đã đóng gần nhất (có cờ = nhóm thấp, không cờ = nhóm cao).",
  "H-ENT-1: chạm vùng hồi = low ≤ p(1+b) và close ≥ p(1−b) trong W phiên kể từ phiên đánh giá; sự kiện không khớp tính bằng −lợi suất chỉ số cùng kỳ (ITT).",
  "H-ENS-3: chỉ kiểm cửa sổ khung W; khung D không hiện cửa sổ trong mọi trường hợp.",
  "H-ENS-1B (chỉ theo hướng) là biến thể ghi trước, gộp BH q 0,1 cùng H-ENS-1.",
]);

export interface PreregInput {
  cfg: Cycle3DConfig;
  specCommit: string;            // git rev-parse HEAD trên cây sạch
  selectedSha256: string;        // sha256 của core/selected.json đã commit
  devReportSha256?: string | null;
  mde?: Record<string, { nLockExpected: number | null; mde: number | null; overOnePct: boolean | null }>;
  universe: { count: number; listSha256: string };
  lockStart?: string;
  createdAt: string;
}

export interface Prereg {
  ruleVersion: string; cfgHash: string; specCommit: string; selectedSha256: string; devReportSha256: string | null;
  lockStart: string; createdAt: string; universe: PreregInput["universe"];
  params: { cfg: Cycle3DConfig; horizon: number; costs: typeof COSTS; cooldownW: number };
  hypotheses: { id: string; primary: boolean; family: string; criterion: string; statement: string }[];
  deviations: readonly string[]; mde: PreregInput["mde"] | null;
  sha256: string;
}

const HEX = /^[0-9a-f]{7,40}$/;

/** Dựng tệp đăng ký trước. Ném lỗi nếu còn khóa TẠM, thiếu commit, hoặc tập khóa bắt đầu khác cấu hình Cổng 0. */
export function buildPrereg(i: PreregInput): Prereg {
  if (i.cfg.tam.length) throw new Error(`còn khóa TẠM: ${i.cfg.tam.join(", ")}. Chọn trên dev và ghi core/selected.json trước.`);
  if (!HEX.test(i.specCommit)) throw new Error("specCommit phải là mã commit git dạng hex (cây làm việc sạch)");
  if (!/^[0-9a-f]{64}$/.test(i.selectedSha256)) throw new Error("selectedSha256 phải là sha256 hex");
  const lockStart = i.lockStart ?? CAU_HINH_V04.LOCK_START;
  const hypotheses = HYPOTHESES.filter((h) => h.id.startsWith("C3D/")).map((h) => ({ id: h.id, primary: h.primary, family: h.family, criterion: h.criterion, statement: h.statement }));
  const body = {
    ruleVersion: CYCLE3D_RULE_VERSION, cfgHash: cycle3dConfigHash(i.cfg), specCommit: i.specCommit, selectedSha256: i.selectedSha256,
    devReportSha256: i.devReportSha256 ?? null, lockStart, createdAt: i.createdAt, universe: i.universe,
    params: { cfg: i.cfg, horizon: CAU_HINH_V04.HORIZON, costs: COSTS, cooldownW: COOLDOWN_W },
    hypotheses, deviations: C3D_DEVIATIONS, mde: i.mde ?? null,
  };
  return { ...body, sha256: sha256Hex(stableStringify(body)) };
}

/** Kiểm tính toàn vẹn: sha256 khớp nội dung. */
export function verifyPrereg(p: Prereg): boolean {
  const { sha256, ...body } = p;
  return sha256 === sha256Hex(stableStringify(body));
}
