// @gq/quant-core · cycle3d v1.3 · tệp khóa một lần (đặc tả 7.5). Cùng cách với Cổng 0 (cong0/gate1/lock.ts): đóng băng hash dữ liệu,
// hash đăng ký trước và hash cấu hình; tập khóa của một phiên bản quy tắc chỉ chạy MỘT lần. Chạy lại phải tăng phiên bản và ghi nhật ký.
import { CYCLE3D_RULE_VERSION, cycle3dConfigHash, type Cycle3DConfig } from "../core/config";
import { verifyPrereg, type Prereg } from "./prereg";

export interface Lock13 {
  ruleVersion: string; lockStart: string; lockEnd: string;
  dataHash: string; preregHash: string; cfgHash: string; specCommit: string;
  createdAt: string; ran: boolean; ranAt: string | null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function createLock13(prereg: Prereg, cfg: Cycle3DConfig, lockEnd: string, dataHash: string, now: string): Lock13 {
  if (!verifyPrereg(prereg)) throw new Error("tệp đăng ký trước hỏng hoặc đã bị sửa (sha256 không khớp)");
  if (prereg.ruleVersion !== CYCLE3D_RULE_VERSION) throw new Error("phiên bản quy tắc của tệp đăng ký trước khác mã nguồn");
  if (prereg.cfgHash !== cycle3dConfigHash(cfg)) throw new Error("cấu hình hiện tại khác cấu hình trong tệp đăng ký trước");
  if (!DATE.test(lockEnd) || lockEnd < prereg.lockStart) throw new Error("lockEnd phải là ngày YYYY-MM-DD không trước lockStart");
  if (!dataHash) throw new Error("thiếu hash dữ liệu");
  return { ruleVersion: CYCLE3D_RULE_VERSION, lockStart: prereg.lockStart, lockEnd, dataHash, preregHash: prereg.sha256, cfgHash: prereg.cfgHash, specCommit: prereg.specCommit, createdAt: now, ran: false, ranAt: null };
}

/** Ném lỗi nếu đã chạy, hoặc quy tắc / đăng ký trước / cấu hình / dữ liệu đã khác lúc đóng băng. */
export function assertLock13Runnable(lock: Lock13, prereg: Prereg, cfg: Cycle3DConfig, dataHash: string): void {
  if (lock.ran) throw new Error(`Tập khóa của ${lock.ruleVersion} đã chạy lúc ${lock.ranAt}. Chạy lại phải tăng phiên bản quy tắc.`);
  if (lock.ruleVersion !== CYCLE3D_RULE_VERSION) throw new Error("phiên bản quy tắc khác tệp khóa");
  if (!verifyPrereg(prereg) || prereg.sha256 !== lock.preregHash) throw new Error("tệp đăng ký trước đã đổi sau khi đóng băng");
  if (lock.cfgHash !== cycle3dConfigHash(cfg)) throw new Error("cấu hình đã đổi sau khi đóng băng");
  if (lock.dataHash !== dataHash) throw new Error("tập dữ liệu đã đổi sau khi đóng băng");
}

export const markLock13Run = (lock: Lock13, now: string): Lock13 => ({ ...lock, ran: true, ranAt: now });
