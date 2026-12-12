// Cổng 1 · tập khóa (Q-04): từ LOCK_START tới ngày cuối, đóng băng khi lập tệp đăng ký trước, ghi mã băm dữ liệu + cấu hình + bảng 8.1
// (PB-08). Mỗi phiên bản quy tắc chỉ chạy tập khóa MỘT lần: chạy lại phải tăng phiên bản và ghi nhật ký.
import type { Cong0Config, Cong0Switches } from "../config";
import { CONG0_RULE_VERSION, configHash } from "../config";
import { sha256Hex, stableStringify } from "../hash";
import { SUIT_TABLE } from "../suit";

export interface LockFile {
  quy_tac: string; lock_start: string; lock_end: string;
  du_lieu: string; cau_hinh: string; bang_8_1: string;
  tao_luc: string; da_chay: boolean; chay_luc: string | null;
}

export const suitTableHash = () => `sha256:${sha256Hex(stableStringify(SUIT_TABLE))}`;

export function createLock(cfg: Cong0Config, sw: Cong0Switches, lockEnd: string, dataHash: string, now: string): LockFile {
  return { quy_tac: CONG0_RULE_VERSION, lock_start: cfg.LOCK_START, lock_end: lockEnd, du_lieu: dataHash, cau_hinh: configHash(cfg, sw), bang_8_1: suitTableHash(), tao_luc: now, da_chay: false, chay_luc: null };
}

/** Kiểm trước khi chạy tập khóa; ném lỗi nếu đã chạy, hoặc dữ liệu / cấu hình / bảng 8.1 đã khác lúc đóng băng. */
export function assertLockRunnable(lock: LockFile, cfg: Cong0Config, sw: Cong0Switches, dataHash: string): void {
  if (lock.da_chay) throw new Error(`Tập khóa của quy tắc ${lock.quy_tac} đã chạy lúc ${lock.chay_luc}. Chạy lại phải tăng phiên bản quy tắc.`);
  if (lock.quy_tac !== CONG0_RULE_VERSION) throw new Error("phiên bản quy tắc khác tệp khóa");
  if (lock.cau_hinh !== configHash(cfg, sw)) throw new Error("cấu hình đã đổi sau khi đóng băng");
  if (lock.bang_8_1 !== suitTableHash()) throw new Error("bảng 8.1 đã đổi sau khi đóng băng");
  if (lock.du_lieu !== dataHash) throw new Error("tập dữ liệu đã đổi sau khi đóng băng");
}

export const markLockRun = (lock: LockFile, now: string): LockFile => ({ ...lock, da_chay: true, chay_luc: now });
