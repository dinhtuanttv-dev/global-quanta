// Công tắc tính năng của Gateway (đọc một lần lúc khởi động từ biến môi trường của Railway).
// Gộp mã vào nhánh chính không đổi hệ đang chạy:
//   FEATURE_CONG0      Cổng 0 v0.4 ĐÃ chạy trên main từ #537/#538 (12/12/2026) -> mặc định BẬT, là công tắc tắt khẩn cấp.
//                      Chỉ "0/false/off/no" mới tắt: job scanCong0 không đăng ký, route /api/market/cong0-* trả 404, giao diện ẩn Phần 1 và cột "Pha v0.4".
//   FEATURE_CYCLE3D=1  bật lớp pha thống nhất cycle3d v1.3 (job gộp scanPhaseStack, route /api/market/cycle3d-*). Mặc định TẮT.
//                      Bật cycle3d thì job gộp tính luôn Cổng 0 trong cùng vòng quét (Cổng 0 chỉ tính một lần mỗi mã).
// Đổi giá trị rồi khởi động lại. Dữ liệu cũ trên đĩa / KV không bị xoá.
export const FEATURE_ENV = Object.freeze({ cong0: "FEATURE_CONG0", cycle3d: "FEATURE_CYCLE3D" });
/** Giá trị khi biến không đặt (hoặc giá trị lạ): giữ đúng hành vi của main. */
export const FEATURE_DEFAULTS = Object.freeze({ cong0: true, cycle3d: false });

const ON = /^(1|true|on|yes)$/i;
const OFF = /^(0|false|off|no)$/i;
const read = (v, dflt) => { const s = String(v ?? "").trim(); return ON.test(s) ? true : OFF.test(s) ? false : dflt; };

/** @returns {{ cong0: boolean, cycle3d: boolean }} */
export function readFeatureFlags(env = process.env) {
  return Object.fromEntries(Object.entries(FEATURE_ENV).map(([key, name]) => [key, read(env[name], FEATURE_DEFAULTS[key])]));
}
