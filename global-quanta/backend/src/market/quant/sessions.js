// T-181 — thứ tự PHIÊN GIAO DỊCH THẬT cho đoạn, cụm và khối bootstrap (hàm thuần). Trước đây các hàm đánh số theo VỊ TRÍ trong mảng ngày đã chốt:
// ngày khuyết (dịch vụ ngừng, ngày không có mẫu) bị nén lại nên "20 phiên" hay "125 phiên" có thể trải trên nhiều phiên thật hơn. Nay mọi nhóm tính theo
// chỉ số phiên `c` (đã có sẵn trong bảng PC; trên Gateway lấy từ lịch VN-Index lưu append-only trong sổ).

/** Thêm các phiên mới (sau phiên cuối đã có) vào lịch của sổ. Chỉ nối thêm, không đổi chỉ số cũ. `dates` tăng dần. */
export function extendCal(cal, dates) {
  const out = cal ? [...cal] : [];
  for (const d of dates ?? []) if (!out.length || d > out[out.length - 1]) out.push(d);
  return out;
}
export const ordinalMap = (cal) => new Map((cal ?? []).map((d, i) => [d, i]));

/** Gán chỉ số phiên cho các ngày của sổ theo lịch của sổ. Ngày không có trong lịch bị loại (đếm ở `dropped`). Không có lịch (sổ cũ): dùng vị trí mảng. */
export function withSessions(days, cal) {
  if (!cal?.length) return { days: days.map((d, i) => ({ ...d, c: i })), dropped: 0, legacy: true };
  const ord = ordinalMap(cal), out = [];
  for (const d of days) { const c = ord.get(d.date); if (c != null) out.push({ ...d, c }); }
  return { days: out, dropped: days.length - out.length, legacy: false };
}

/** Nhóm các ngày (đã sắp theo c) theo khối `size` phiên liên tiếp tính từ phiên đầu: floor((c − c0) / size). Khối không có ngày nào bị bỏ. */
export function chunkBySession(days, size) {
  if (!days.length) return [];
  const c0 = days[0].c, groups = new Map();
  for (const d of days) { const g = Math.floor((d.c - c0) / size); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(d); }
  return [...groups.keys()].sort((a, b) => a - b).map((g) => groups.get(g));
}

/** Số cụm `size` phiên khác nhau có ít nhất một ngày thoả `pred`. */
export function clusterCount(days, size, pred = () => true) {
  if (!days.length) return 0;
  const c0 = days[0].c; return new Set(days.filter(pred).map((d) => Math.floor((d.c - c0) / size))).size;
}

/** Điểm giữa theo phiên (không theo vị trí): tách hai nửa có cùng số phiên. */
export function halvesBySession(days) {
  if (!days.length) return [[], []];
  const c0 = days[0].c, last = days[days.length - 1].c, mid = c0 + Math.floor((last - c0 + 1) / 2);
  return [days.filter((d) => d.c < mid), days.filter((d) => d.c >= mid)];
}

/**
 * Bootstrap khối trượt theo phiên: chọn ngày bắt đầu st (đủ một khối `block` phiên trước phiên cuối), lấy mọi ngày có c ∈ [c_st, c_st + block).
 * Trả { starts, end(st) } để dùng chung cho các bản cài đặt khác nhau. Không đủ `block` phiên -> null.
 */
export function movingBlocks(items, block) {
  const n = items.length;
  if (!n) return null;
  const first = items[0].c, last = items[n - 1].c;
  if (last - first + 1 < block) return null;
  let starts = 0; while (starts < n && items[starts].c + block - 1 <= last) starts++;
  return { starts, end: (st) => { let i = st; while (i < n && items[i].c < items[st].c + block) i++; return i; } };
}
