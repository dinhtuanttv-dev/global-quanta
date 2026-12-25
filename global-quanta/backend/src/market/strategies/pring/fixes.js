// T-230 Pattern Scanner v2 tinh chỉnh (docs/pring/t230): công tắc từng bản sửa nhận dạng. Đọc biến môi trường một lần lúc nạp module
// (luồng chính và worker_threads của cpuTasks đều thấy cùng process.env).
//   FEATURE_PSV2=1   bật; PSV2_FIXES="I01,I02,..." chọn tập con (rỗng = PSV2_DEFAULT). Mã lạ bị bỏ qua.
//   Tắt (mặc định)   tập rỗng -> mọi kết quả nhận dạng y như main, PATTERN_ENGINE = "pring/P4".
// Bản sửa (backtest 2014–2017 chọn, 2018–2021 xác nhận một lần, "Mô tả, chưa kiểm định"; scratchpad psv2/idea-*):
//   I01  tam giác/nêm: không nhận phá vỡ ở/sau đỉnh (hai biên đã cắt nhau) -> HẾT HẠN
//   I02  đáy/đỉnh tròn: điểm cuối neo ổn định (không đổi khoá mỗi phiên), điểm phá vỡ = max(miệng trái, đỉnh phần phải)
//   I03  trạng thái cuối: đạt T1 rồi không còn THẤT BẠI; quá 60 phiên chưa T1 = HẾT HẠN. KHÔNG nằm trong mặc định: đổi tập sự kiện mà
//        luật khoá PRING-C3 chọn (registry.js) -> chỉ bật cùng một challenger mới, không chấm chung với C3 cũ.
//   I04  mô hình hai chiều: hướng phá trước đã thất bại -> hiện hướng ngược đã phá vỡ trước đỉnh và còn hiệu lực
//   I05  tam giác vuông / nêm / mở rộng: đóng cửa thủng biên đối diện trước khi phá vỡ = THẤT BẠI
//   I06  chữ nhật: dải đỉnh/đáy ≤ 25% chiều cao (đúng config, bỏ hệ số ×2), đường phá = đỉnh cao nhất / đáy thấp nhất
//   I10  đỉnh/đáy đôi–ba: rãnh ≥ 10%, ba cần tổng ≥ 2×minSep và cả hai rãnh ≥ 10%; KL quanh đỉnh/đáy không đọc quá t
//   I13  bỏ cờ đuôi nheo (PENNANT) trên khung ngày
//   I15  khử trùng không che mô hình đã xác nhận còn hiệu lực (≤ 20 phiên), xếp chúng lên đầu trước khi cắt maxOut
//   WARN cảnh báo (không ẩn): nêm nhỏ đi cùng xu hướng trước ("kênh", I09), phá vỡ ngược xu hướng chính (I08); nhãn chạm biên
//        đúng nghĩa; kiểm + điểm cộng vị trí ½–⅔ tới đỉnh chỉ cho tam giác (nêm hết được +5 điểm sai — lỗi L8)
//   I16  (T-231 S5, KHÔNG mặc định) tam giác tăng / giảm nhận CẢ HAI hướng phá vỡ như tam giác đối xứng (ảnh mẫu Elliott: hướng cú đẩy
//        theo chặng trước, không theo cạnh ngang). I16W: tương tự cho nêm tăng / giảm. Chỉ bật khi người dùng duyệt sau backtest.
//   I16WU (T-232, KHÔNG mặc định) chỉ NÊM TĂNG nhận thêm hướng phá LÊN (nêm giảm giữ nguyên) — luật của kiểm định đặt trước
//        I16WU-r1 (docs/pring/t231/03_PREREG_I16WU.md).
//   Bản tổng hợp (patternScan.js): tiêu chí chưa biết (ok = null) không đếm là đạt; khung tuần gắn cờ tuần chưa trọn
import { readFeatureFlags } from "../../featureFlags.js";

export const PSV2_ALL = Object.freeze(["I01", "I02", "I03", "I04", "I05", "I06", "I10", "I13", "I15", "I16", "I16W", "I16WU", "WARN"]);
// Không mặc định: I03 (cần challenger C3 mới), I16 / I16W (T-231 S5), I16WU (T-232) — FEATURE_PSV2 đã bật trên production, bộ mặc định phải giữ nguyên.
export const PSV2_DEFAULT = Object.freeze(PSV2_ALL.filter((k) => k !== "I03" && k !== "I16" && k !== "I16W" && k !== "I16WU"));

/** @returns {Set<string>} */
export function parseFixes(env = {}) {
  if (!readFeatureFlags(env).psv2) return new Set();
  const raw = String(env.PSV2_FIXES ?? "").trim();
  if (!raw) return new Set(PSV2_DEFAULT);
  return new Set(raw.split(/[\s,;]+/).map((x) => x.toUpperCase()).filter((x) => PSV2_ALL.includes(x)));
}

let ACTIVE = parseFixes(typeof process !== "undefined" && process.env ? process.env : {});

export const fixOn = (k) => ACTIVE.has(k);
export const activeFixes = () => [...ACTIVE].sort();
/** Chỉ cho test: đặt tập bản sửa, trả tập cũ để khôi phục. */
export function setPsv2Fixes(list) { const prev = [...ACTIVE]; ACTIVE = new Set(list ?? []); return prev; }
/** Phiên bản động cơ ghi vào sổ (events.js) và KV strategies:patterns. */
export const patternEngineVersion = () => (ACTIVE.size ? `pring/P5:${activeFixes().join(",")}` : "pring/P4");
