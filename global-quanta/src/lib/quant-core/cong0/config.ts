// @gq/quant-core · Cổng 0 v0.4 — sổ tham số. Nguồn duy nhất: sheet CauHinh của CongBo_Cong0_v0.4.xlsx (31 tham số, đặc tả mục 12).
// Không có hằng số ngưỡng nào khác trong mã (RQ-19, AC-25): mọi hàm nhận `cfg` và chỉ đọc các tên dưới đây.
// Ngày 11/12/2026 mọi giá trị được "chốt theo đề xuất" (mục 16A): vẫn đổi được nhưng phải đổi TRƯỚC lần chạy tập khóa và tăng phiên bản.
import { sha256Hex, stableStringify } from "./hash";

export const CONG0_RULE_VERSION = "0.4";

export interface Cong0Config {
  // Chỉ báo (đã chốt v0.3)
  MA_N: number; ATR_N: number; SLOPE_K_D1: number; SLOPE_K_W1: number; SLOPE_K_MN: number; SLOPE_EPS: number;
  // Granville (đã chốt v0.3)
  DEV_THETA: number; TOUCH_TOL: number; DIP_LOOKBACK: number;
  // Kiểm thử
  TOL_TEST: number;
  // Granville v0.4
  L_TURN: number; N_ABOVE: number; PEN_MAX: number; COOLDOWN: number;
  // Pha
  CONFIRM_BARS: number; MIN_HOLD: number; SWING_K: number; INIT_LOOKBACK_W1: number;
  // Hạ bậc (NZ)
  ROOM_MIN: number; SPREAD_MAX: number; NZ_DEV: number;
  // Mẫu hình, thoát
  HEAD_MIN: number; SZ_TOL: number; BREAK_BUF: number;
  // Thống kê, dữ liệu
  COST_RT: number; HORIZON: number; LOCK_START: string; ADV_MIN: number; PRICE_MIN: number;
  // Vùng điều chỉnh (Q-16)
  ZONE_SHALLOW: number; ZONE_DEEP: number;
}

/** Giá trị mặc định = CauHinh v0.4 (kiểm bằng config.test.ts so với bảng công bố). */
export const CAU_HINH_V04: Readonly<Cong0Config> = Object.freeze({
  MA_N: 20, ATR_N: 14, SLOPE_K_D1: 5, SLOPE_K_W1: 5, SLOPE_K_MN: 3, SLOPE_EPS: 0.05,
  DEV_THETA: 2, TOUCH_TOL: 0.3, DIP_LOOKBACK: 10,
  TOL_TEST: 1e-6,
  L_TURN: 10, N_ABOVE: 3, PEN_MAX: 0.1, COOLDOWN: 5,
  CONFIRM_BARS: 2, MIN_HOLD: 3, SWING_K: 2, INIT_LOOKBACK_W1: 13,
  ROOM_MIN: 1.5, SPREAD_MAX: 3, NZ_DEV: 2,
  HEAD_MIN: 0.5, SZ_TOL: 0.5, BREAK_BUF: 0.2,
  COST_RT: 0.0035, HORIZON: 20, LOCK_START: "2025-01-01", ADV_MIN: 10_000_000_000, PRICE_MIN: 5000,
  ZONE_SHALLOW: 1.5, ZONE_DEEP: 3,
});

/** Miền hợp lệ (cột "Miền hợp lệ" của CauHinh). [min, max]; null = không giới hạn trên bảng. */
export const CAU_HINH_RANGE: Record<keyof Cong0Config, [number, number] | null> = {
  MA_N: [10, 30], ATR_N: [14, 14], SLOPE_K_D1: [3, 10], SLOPE_K_W1: [3, 10], SLOPE_K_MN: [2, 6], SLOPE_EPS: [0.03, 0.1],
  DEV_THETA: [1.5, 3], TOUCH_TOL: [0.2, 0.5], DIP_LOOKBACK: [5, 20], TOL_TEST: null,
  L_TURN: [5, 20], N_ABOVE: [2, 5], PEN_MAX: [0, 0.3], COOLDOWN: [3, 10],
  CONFIRM_BARS: [1, 3], MIN_HOLD: [2, 6], SWING_K: [2, 3], INIT_LOOKBACK_W1: [8, 26],
  ROOM_MIN: [1, 3], SPREAD_MAX: [2, 4], NZ_DEV: [1.5, 3],
  HEAD_MIN: [0.3, 1], SZ_TOL: [0.2, 0.6], BREAK_BUF: [0.1, 0.5],
  COST_RT: [0.002, 0.006], HORIZON: [10, 60], LOCK_START: null, ADV_MIN: [5e9, 20e9], PRICE_MIN: null,
  ZONE_SHALLOW: [1, 2], ZONE_DEEP: [2.5, 4],
};

/**
 * Công tắc cài đặt (KHÔNG thuộc 31 tham số quy tắc). Mặc định đúng quyết định Cổng 1:
 * NZ và PHA-LECH chỉ gắn cờ (Q-21, Q-10); chỉ bật "downgrade" như một phiên bản quy tắc mới sau khi kiểm định đạt (H10, H11).
 */
export interface Cong0Switches {
  NZ_MODE: "flag" | "downgrade";
  PHA_LECH_MODE: "flag" | "downgrade";
  /** Khung của mtf3 dùng làm nhãn đối chiếu S1–S4. "D" = giai đoạn Minervini khung ngày (như cột Cấu trúc hiện có). */
  WEINSTEIN_FRAME: "D" | "W";
  /** Biên độ giá theo sàn (đặc tả mục 4). Dùng để nhận nến kẹt trần / sàn khi dữ liệu có giá danh nghĩa và giá tham chiếu. */
  LIMIT_PCT: Record<"HOSE" | "HNX" | "UPCOM", number>;
  /** Dung sai làm tròn bước giá khi so với giá trần / sàn lý thuyết (tỷ lệ). */
  LIMIT_ROUND_TOL: number;
  /** Q-13: phương án A (mặc định) giữ P3→P5 là chuyển H; phương án B đổi thành E (cần 2×CONFIRM_BARS). Chỉ so trên dữ liệu phát triển. */
  P3_P5_KIND: "H" | "E";
  /** Sàn mặc định khi mã không khai báo sàn. */
  DEFAULT_EXCHANGE: "HOSE" | "HNX" | "UPCOM";
  /** Độ sâu tối thiểu (ATR D1) để mở một vùng điều chỉnh. 0 = đúng đặc tả (mọi phiên đóng dưới gốc sau phiên đỉnh). */
  ZONE_OPEN_MIN: number;
}

export const SWITCHES_CONG1: Readonly<Cong0Switches> = Object.freeze({
  NZ_MODE: "flag", PHA_LECH_MODE: "flag", WEINSTEIN_FRAME: "D",
  LIMIT_PCT: Object.freeze({ HOSE: 0.07, HNX: 0.1, UPCOM: 0.15 }), LIMIT_ROUND_TOL: 0.002,
  P3_P5_KIND: "H", DEFAULT_EXCHANGE: "HOSE", ZONE_OPEN_MIN: 0,
});

export interface ConfigIssue { key: string; value: unknown; problem: string }

/** Kiểm cấu hình theo miền hợp lệ và quan hệ giữa các tham số. Trả mảng rỗng khi hợp lệ. */
export function validateConfig(cfg: Cong0Config): ConfigIssue[] {
  const out: ConfigIssue[] = [];
  for (const k of Object.keys(CAU_HINH_V04) as (keyof Cong0Config)[]) {
    const v = cfg[k];
    if (v === undefined || v === null) { out.push({ key: k, value: v, problem: "thiếu" }); continue; }
    if (k === "LOCK_START") { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v))) out.push({ key: k, value: v, problem: "phải dạng YYYY-MM-DD" }); continue; }
    if (typeof v !== "number" || !Number.isFinite(v)) { out.push({ key: k, value: v, problem: "không phải số" }); continue; }
    const r = CAU_HINH_RANGE[k];
    if (r && (v < r[0] - 1e-12 || v > r[1] + 1e-12)) out.push({ key: k, value: v, problem: `ngoài miền ${r[0]}–${r[1]}` });
  }
  const ints: (keyof Cong0Config)[] = ["MA_N", "ATR_N", "SLOPE_K_D1", "SLOPE_K_W1", "SLOPE_K_MN", "DIP_LOOKBACK", "L_TURN", "N_ABOVE", "COOLDOWN", "CONFIRM_BARS", "MIN_HOLD", "SWING_K", "INIT_LOOKBACK_W1", "HORIZON"];
  for (const k of ints) if (Number.isFinite(cfg[k] as number) && !Number.isInteger(cfg[k])) out.push({ key: k, value: cfg[k], problem: "phải là số nguyên" });
  if (cfg.ZONE_SHALLOW >= cfg.ZONE_DEEP) out.push({ key: "ZONE_SHALLOW", value: cfg.ZONE_SHALLOW, problem: "phải nhỏ hơn ZONE_DEEP" });
  return out;
}

/** Ghép cấu hình riêng của một mã (tối đa 3 tham số: SLOPE_EPS, DEV_THETA, CONFIRM_BARS — đặc tả mục 11). */
export const PROFILE_KEYS = ["SLOPE_EPS", "DEV_THETA", "CONFIRM_BARS"] as const;
export function withProfile(base: Cong0Config, profile: Partial<Pick<Cong0Config, (typeof PROFILE_KEYS)[number]>>): Cong0Config {
  const extra = Object.keys(profile).filter((k) => !(PROFILE_KEYS as readonly string[]).includes(k));
  if (extra.length) throw new Error(`Hồ sơ mã chỉ được chỉnh ${PROFILE_KEYS.join(", ")}; có thêm: ${extra.join(", ")}`);
  return { ...base, ...profile };
}

/** Mã băm cấu hình (đi kèm mọi đầu ra, mục 12). */
export const configHash = (cfg: Cong0Config, sw: Cong0Switches = SWITCHES_CONG1) => `sha256:${sha256Hex(stableStringify({ cfg, sw, rule: CONG0_RULE_VERSION }))}`;
