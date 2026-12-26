// Sổ sự kiện thang mua 4 bước của lớp Nền giá (T-258, cờ FEATURE_MTF_BASE_STEPS): lên bước, hỏng, hết hạn. Ghi MỘT lần sau phiên, không sửa
// dòng đã ghi, để sau này chấm được bằng đúng thứ bảng đã nói tối hôm đó. Tệp nhỏ trên Railway Volume, không dùng Supabase / Neon.
const FILE = "steps-ledger";
/** Máy chủ nghỉ vài phiên thì ghi bù tối đa số phiên này; dòng ghi bù mang late: true. */
export const STEP_LEDGER_CATCH_UP = 20;

/**
 * @param doc   { v, through, events } đang có, hoặc null
 * @param asOf  phiên vừa quét
 * @param found [{ t, d, type, k, c, s }] sự kiện của các phiên gần đây (gồm asOf)
 */
export function mergeStepEvents(doc, asOf, found, version) {
  const cur = doc ?? { v: version, through: null, events: [] };
  if (!asOf || (cur.through && asOf < cur.through)) return cur;
  const seen = new Set(cur.events.map((e) => `${e.t}|${e.d}|${e.type}|${e.k}`));
  // Lần đầu chỉ ghi phiên hiện tại: không dựng lại quá khứ thành "đã ghi từ trước".
  const from = cur.through ?? asOf;
  const add = found.filter((e) => e.d <= asOf && e.d >= from && !seen.has(`${e.t}|${e.d}|${e.type}|${e.k}`))
    // phiên đã chốt sổ mà nay mới "có" sự kiện (giá điều chỉnh lại): không chen vào
    .filter((e) => e.d === asOf || !cur.through || e.d > cur.through)
    .map((e) => ({ ...e, v: version, ...(e.d < asOf ? { late: true } : {}) }))
    .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.t < b.t ? -1 : a.t > b.t ? 1 : a.k - b.k));
  return { v: version, through: asOf, events: [...cur.events, ...add] };
}

export function createStepLedger({ disk, now = Date.now }) {
  return {
    async record(asOf, found, version) {
      const doc = await disk.readJson(FILE), next = mergeStepEvents(doc, asOf, found, version);
      if (next === doc) return { added: 0, total: doc.events.length, through: doc.through };
      const ok = await disk.writeJson(FILE, { ...next, updatedAt: new Date(now()).toISOString() });
      return { added: next.events.length - (doc?.events.length ?? 0), total: next.events.length, through: next.through, disk: ok };
    },
    async read() { return disk.readJson(FILE); },
  };
}
