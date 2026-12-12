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

// Vận hành cycle3d (giai đoạn E, tài liệu tích hợp 11.4). Không bắt buộc; sai giá trị thì bỏ qua và ghi log, không làm sập Gateway.
//   FEATURE_CYCLE3D_SCHOOLS=weinstein,cong0,timeCycle   chỉ chạy các trường phái này (bỏ trống = cả năm). Tên sai bị bỏ.
//   CYCLE3D_WARN_MS=60000        cảnh báo khi một vòng quét lâu hơn ngưỡng (ms)
//   CYCLE3D_WARN_HEAP_MB=350     cảnh báo khi đỉnh heap trong vòng quét vượt ngưỡng (MB)
export const CYCLE3D_SCHOOL_NAMES = Object.freeze(["weinstein", "cong0", "wyckoff", "timeCycle", "elliott"]);

/** @returns {{ schools: string[] | undefined, ignored: string[], warnMs: number, warnHeapMb: number }} */
export function readCycle3dOps(env = process.env) {
  const raw = String(env.FEATURE_CYCLE3D_SCHOOLS ?? "").trim();
  const names = raw ? raw.split(/[\s,;]+/).filter(Boolean) : [];
  const schools = names.filter((n) => CYCLE3D_SCHOOL_NAMES.includes(n));
  const ignored = names.filter((n) => !CYCLE3D_SCHOOL_NAMES.includes(n));
  const pos = (v, d) => { const x = Number(v); return Number.isFinite(x) && x > 0 ? x : d; };
  return {
    schools: schools.length ? [...new Set(schools)] : undefined,
    ignored,
    warnMs: pos(env.CYCLE3D_WARN_MS, 60_000),
    warnHeapMb: pos(env.CYCLE3D_WARN_HEAP_MB, 350),
  };
}
