// Mã chuẩn, nến mẫu và sao thị trường Việt Nam cho thư viện setup (T-208, FEATURE_TA_SETUP_LIBRARY, mặc định TẮT).
// - Mã chuẩn: HỌ-Rnn (đảo chiều) / HỌ-Cnn (tiếp diễn) + mũi tên chiều. Hai setup gương (Lực đẩy xuống / Lực đẩy lên…) dùng CHUNG số,
//   khác mũi tên; setup ra cả hai chiều mang ↕. 28 setup → 20 mã. Mã + chiều trùng đúng đơn vị của nhãn kiểm định (evidenceFor).
// - Nến mẫu: hình minh hoạ luật, vẽ cho chiều tăng; chiều giảm = lật dọc. Thuần dữ liệu, giao diện tự vẽ.
// - Sao thị trường Việt Nam: 4 điều kiện đo được, ĐỦ CẢ 4 mới có sao; không cộng điểm, không xác suất (luật R5), không nói setup có lãi.
//   Điều kiện cần đo (tần suất, duyệt mẫu, nguồn khối lượng) chỉ chuyển "đạt" khi có kết quả ghi trong VN_MEASURED kèm tài liệu.
// Chỉ dùng cú pháp TypeScript "bỏ kiểu được" (backend chạy thẳng bằng Node ≥ 22.18).
import { SETUP_LIBRARY, setupById } from "./registry.ts";
import type { SetupDef, SetupDirection } from "./registry.ts";

export const SETUP_CATALOG_VERSION = "setup-catalog-1.0.0";

export type SetupFamily = "PA" | "VSA" | "NN" | "DV";
export type CodeArrow = "↑" | "↓" | "↕";

export const FAMILY_LABEL_VI: Readonly<Record<SetupFamily, string>> = Object.freeze({
  PA: "Price Action", VSA: "VSA, Uneeb", NN: "Nến Nhật, Tudela", DV: "Hộp Darvas",
});

/** Mã chuẩn theo thứ tự hiển thị. Mỗi mục: mã gốc và các setup dùng mã đó cùng mũi tên. */
type CodeEntry = { code: string; setups: readonly { id: string; arrow: CodeArrow }[] };
const CODE_ROWS: CodeEntry[] = [
  { code: "PA-R01", setups: [{ id: "pa.pin-bar", arrow: "↕" }] },
  { code: "PA-R02", setups: [{ id: "pa.key-reversal", arrow: "↕" }] },
  { code: "PA-R03", setups: [{ id: "pa.three-bar-reversal", arrow: "↕" }] },
  { code: "PA-R04", setups: [{ id: "pa.reversal-bar", arrow: "↕" }] },
  { code: "PA-R05", setups: [{ id: "pa.two-bar-reversal", arrow: "↕" }] },
  { code: "PA-R06", setups: [{ id: "pa.exhaustion", arrow: "↕" }] },
  { code: "PA-C01", setups: [{ id: "pa.nr7", arrow: "↕" }] },
  { code: "PA-C02", setups: [{ id: "pa.inside-bar", arrow: "↕" }] },
  { code: "PA-C03", setups: [{ id: "pa.three-bar-pullback", arrow: "↕" }] },
  { code: "VSA-R01", setups: [{ id: "vsa.down-thrust", arrow: "↑" }, { id: "vsa.upthrust", arrow: "↓" }] },
  { code: "VSA-R02", setups: [{ id: "vsa.selling-climax", arrow: "↑" }, { id: "vsa.buying-climax", arrow: "↓" }] },
  { code: "VSA-R03", setups: [{ id: "vsa.effort-less-result-down", arrow: "↑" }, { id: "vsa.effort-less-result-up", arrow: "↓" }] },
  { code: "VSA-R04", setups: [{ id: "vsa.effort-more-result-down", arrow: "↑" }, { id: "vsa.effort-more-result-up", arrow: "↓" }] },
  { code: "VSA-R05", setups: [{ id: "vsa.sos-retest", arrow: "↑" }, { id: "vsa.sow-retest", arrow: "↓" }] },
  { code: "VSA-C01", setups: [{ id: "vsa.no-supply", arrow: "↑" }, { id: "vsa.no-demand", arrow: "↓" }] },
  { code: "VSA-C02", setups: [{ id: "vsa.pseudo-down-thrust", arrow: "↑" }, { id: "vsa.pseudo-upthrust", arrow: "↓" }] },
  { code: "NN-R01", setups: [{ id: "nhat.dark-cloud", arrow: "↓" }] },
  { code: "NN-R02", setups: [{ id: "nhat.kicker", arrow: "↕" }] },
  { code: "NN-R03", setups: [{ id: "nhat.star", arrow: "↕" }] },
  { code: "DV-C01", setups: [{ id: "darvas.breakout", arrow: "↑" }, { id: "darvas.breakdown", arrow: "↓" }] },
];
export const SETUP_CODES: readonly CodeEntry[] = Object.freeze(CODE_ROWS.map((c) => Object.freeze(c)));

const CODE_BY_ID: ReadonlyMap<string, { code: string; arrow: CodeArrow }> = new Map(
  SETUP_CODES.flatMap((c) => c.setups.map((s) => [s.id, { code: c.code, arrow: s.arrow }] as [string, { code: string; arrow: CodeArrow }])),
);

export const familyOfCode = (code: string): SetupFamily => code.split("-")[0] as SetupFamily;

/** Mã gốc và mũi tên của setup (null nếu id lạ). */
export function codeOfSetup(id: string): { code: string; arrow: CodeArrow } | null {
  return CODE_BY_ID.get(id) ?? null;
}

/** Mã hiển thị. Có chiều: mũi tên của đúng chiều đó (dòng nhật ký); không có chiều: mũi tên của setup (thẻ thư viện). */
export function setupCode(id: string, direction?: SetupDirection): string {
  const c = CODE_BY_ID.get(id);
  if (!c) return id;
  return c.code + (direction ? (direction === "bullish" ? "↑" : "↓") : c.arrow);
}

// ── Nến mẫu ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Nến mẫu: [mở, cao, thấp, đóng] thang 0–10; volume 0–1 (tuỳ chọn); avg = mức trung bình KL; box = [đáy, đỉnh] hộp Darvas. */
export interface GlyphSpec {
  candles: readonly (readonly [number, number, number, number])[];
  volume?: readonly number[];
  avg?: number;
  box?: readonly [number, number];
  /** Chiều mà candles đang vẽ (mặc định tăng). */
  drawn?: SetupDirection;
}

export const SETUP_GLYPHS: Readonly<Record<string, GlyphSpec>> = Object.freeze({
  "PA-R01": { candles: [[6, 6.5, 4.4, 4.8], [4.5, 5.2, 0.8, 5.0]] },
  "PA-R02": { candles: [[6, 6.4, 4.4, 4.8], [4.4, 7.0, 4.0, 6.8]] },
  "PA-R03": { candles: [[7, 7.3, 5.2, 5.5], [5.5, 5.8, 3.6, 4.2], [4.3, 6.6, 4.1, 6.4]] },
  "PA-R04": { candles: [[6.5, 6.8, 4.6, 5.0], [4.8, 5.8, 3.4, 5.6]] },
  "PA-R05": { candles: [[7, 7.2, 4.0, 4.2], [4.2, 7.1, 4.0, 6.9]] },
  "PA-R06": { candles: [[7, 7.2, 5.4, 5.6], [3.8, 4.9, 3.3, 4.7]] },
  "PA-C01": { candles: [[3, 7.5, 2.5, 7], [6.6, 7.8, 4.2, 5], [5, 6.6, 4.4, 6], [5.6, 6.1, 5.2, 5.8]] },
  "PA-C02": { candles: [[3.5, 7.6, 3, 7.2], [6.4, 6.9, 5, 5.6]] },
  "PA-C03": { candles: [[7.4, 7.6, 6.6, 6.8], [6.8, 7.0, 6.0, 6.2], [6.2, 6.4, 5.4, 5.6], [5.6, 7.8, 5.5, 7.6]] },
  "VSA-R01": { candles: [[6.5, 6.8, 4.8, 5.0], [4.6, 5.2, 1.0, 5.0]], volume: [0.4, 1], avg: 0.55 },
  "VSA-R02": { candles: [[7, 7.2, 6.0, 6.2], [6.2, 6.4, 2.0, 3.0]], volume: [0.4, 1], avg: 0.55 },
  "VSA-R03": { candles: [[6.5, 6.8, 5.3, 5.6], [5.6, 5.8, 2.4, 2.6]], volume: [0.85, 0.4] },
  "VSA-R04": { candles: [[7, 7.2, 4.6, 4.8], [4.8, 5.0, 3.9, 4.2]], volume: [0.4, 0.9] },
  "VSA-R05": { candles: [[4.6, 5.2, 1.2, 5.0], [5.0, 6.8, 4.8, 6.6], [6.6, 6.8, 4.6, 4.8], [4.4, 4.8, 1.8, 4.6]], volume: [1, 0.6, 0.5, 0.35] },
  "VSA-C01": { candles: [[6.6, 7, 5.6, 6], [6, 6.3, 5.2, 5.5], [5.4, 5.6, 4.0, 5.1]], volume: [0.75, 0.6, 0.3] },
  "VSA-C02": { candles: [[6.6, 7, 5.6, 6], [6, 6.3, 5.2, 5.5], [5.0, 5.5, 2.2, 5.3]], volume: [0.75, 0.6, 0.3] },
  "NN-R01": { candles: [[3, 7, 2.8, 6.8], [7.2, 7.5, 4.2, 4.4]], drawn: "bearish" },
  "NN-R02": { candles: [[6, 6, 3, 3], [6.6, 9.2, 6.6, 9.2]] },
  "NN-R03": { candles: [[8, 8.2, 4.8, 5], [4.0, 4.6, 3.2, 4.3], [4.8, 7.8, 4.6, 7.6]] },
  "DV-C01": { candles: [[5, 6.8, 4.2, 6.5], [6.5, 6.9, 5, 5.2], [5.2, 6.2, 4.1, 5.8], [6, 8.8, 5.9, 8.6]], volume: [0.4, 0.35, 0.4, 1], box: [4, 7] },
} as Record<string, GlyphSpec>);

/** Nến mẫu cho một chiều: lật dọc khi chiều cần vẽ khác chiều đang vẽ. Đảm bảo cao ≥ thấp sau khi lật. */
export function glyphFor(code: string, direction: SetupDirection): GlyphSpec | null {
  const g = SETUP_GLYPHS[code];
  if (!g) return null;
  if ((g.drawn ?? "bullish") === direction) return g;
  const f = (v: number) => 10 - v;
  return {
    candles: g.candles.map(([o, h, l, c]) => [f(o), f(l), f(h), f(c)] as const),
    volume: g.volume, avg: g.avg,
    box: g.box ? [f(g.box[1]), f(g.box[0])] as const : undefined,
    drawn: direction,
  };
}

// ── Sao thị trường Việt Nam ───────────────────────────────────────────────────────────────────────────────────────
export type VnCheck = "pass" | "fail" | "unmeasured";
export type VnCriterionId = "frequency" | "recognition" | "market" | "data";

export const VN_CHECK_LABEL_VI: Readonly<Record<VnCheck, string>> = Object.freeze({ pass: "đạt", fail: "không đạt", unmeasured: "chưa đo" });

/** 4 điều kiện. Số trong ngoặc vuông là ngưỡng chờ chốt trong prereg, chưa phải kết quả. */
export const VN_STAR_CRITERIA: readonly { id: VnCriterionId; mark: string; titleVi: string; ruleVi: string; howVi: string }[] = Object.freeze([
  { id: "frequency", mark: "①", titleVi: "Hay xuất hiện",
    ruleVi: "Trên rổ mã đủ thanh khoản, 2021 tới nay, setup ra từ [a] đến [b] lần mỗi mã mỗi năm.",
    howVi: "Quá hiếm thì không dùng được, quá dày là nhiễu. Ngưỡng chốt trong prereg." },
  { id: "recognition", mark: "②", titleVi: "Nhận dạng đúng",
    ruleVi: "Câu sách có số trang, và người duyệt xem [50] lần ra ngẫu nhiên trên biểu đồ thấy ít nhất [45] lần đúng như sách tả.",
    howVi: "Đo độ đúng của máy nhận dạng, không đo lãi lỗ." },
  { id: "market", mark: "③", titleVi: "Hợp cơ chế sàn",
    ruleVi: "Không cần nhảy giá vượt biên độ trần/sàn (HOSE ±7%, HNX ±10%, UPCoM ±15%), không cần bán khống.",
    howVi: "Đo với hàng về T+2,5 và chỉ dùng nến đã đóng sau ATC. Chiều giảm hiểu là thoát hàng." },
  { id: "data", mark: "④", titleVi: "Dữ liệu tin được",
    ruleVi: "Khối lượng là KL khớp lệnh, đã bỏ giao dịch thoả thuận; giá đã điều chỉnh cổ tức và chia tách.",
    howVi: "Chỉ áp cho setup có điều kiện khối lượng." },
].map((c) => Object.freeze(c)) as { id: VnCriterionId; mark: string; titleVi: string; ruleVi: string; howVi: string }[]);

/** Kết quả đo đã chạy cho các điều kiện cần đo. RỖNG: chưa đo setup nào. Mỗi mục phải có tài liệu kết quả. */
export const VN_MEASURED: Readonly<Record<string, Partial<Record<"frequency" | "recognition" | "data", { status: "pass" | "fail"; doc: string }>>>> = Object.freeze({});

/** Setup cần khoảng trống giá vượt biên độ: không hợp sàn Việt Nam (ghi chú trong registry: nhảy giá ít gặp trên cổ phiếu Việt Nam). */
const NEEDS_LIMIT_GAP: ReadonlySet<string> = new Set(["nhat.kicker"]);
/** Setup cần khoảng trống giá thường: chưa biết có đủ ở sàn Việt Nam, phải đo tần suất. */
const NEEDS_GAP: Readonly<Record<string, string>> = Object.freeze({
  "pa.exhaustion": "Cần khoảng trống giá, chưa đo ở sàn Việt Nam",
  "nhat.star": "Cần khoảng trống giữa thân nến, chưa đo ở sàn Việt Nam",
});
/** Tần suất đã thấy trên chuỗi thử (docs/than-den/13_THU_VIEN_SETUP.md): gợi ý quá dày, vẫn là "chưa đo" trên rổ. */
const DENSE_HINT: Readonly<Record<string, string>> = Object.freeze({
  "nhat.dark-cloud": "Chuỗi thử: khoảng 30/220 phiên, có thể quá dày",
  "vsa.effort-less-result-down": "Chuỗi thử: 15–30/220 phiên, có thể quá dày",
  "vsa.effort-more-result-down": "Chuỗi thử: 15–30/220 phiên, có thể quá dày",
  "vsa.effort-less-result-up": "Chuỗi thử: 15–30/220 phiên, có thể quá dày",
  "vsa.effort-more-result-up": "Chuỗi thử: 15–30/220 phiên, có thể quá dày",
});
const usesVolume = (def: SetupDef) => def.engine === "vsa-uneeb-1" || def.id === "darvas.breakout";

export interface VnCriterionState { id: VnCriterionId; status: VnCheck; noteVi: string }

/** Trạng thái 4 điều kiện của một setup, theo thứ tự VN_STAR_CRITERIA. */
export function vnCriteria(def: SetupDef): VnCriterionState[] {
  const m = VN_MEASURED[def.id] ?? {};
  const measured = (id: "frequency" | "recognition" | "data", fallback: string): VnCriterionState => {
    const r = m[id];
    return r ? { id, status: r.status, noteVi: `Đã đo: ${r.doc}` } : { id, status: "unmeasured", noteVi: fallback };
  };
  const frequency = measured("frequency", DENSE_HINT[def.id] ?? "Chưa đo trên rổ mã");
  const recognition: VnCriterionState = def.book.page === null
    ? { id: "recognition", status: "fail", noteVi: "Chưa đối chiếu trang sách" }
    : measured("recognition", "Chưa duyệt mẫu ngẫu nhiên");
  let market: VnCriterionState;
  if (NEEDS_LIMIT_GAP.has(def.id)) market = { id: "market", status: "fail", noteVi: "Cần nhảy giá vượt biên độ trần/sàn, ít gặp ở Việt Nam" };
  else if (NEEDS_GAP[def.id]) market = { id: "market", status: "unmeasured", noteVi: NEEDS_GAP[def.id] };
  else if (def.directions.length === 1 && def.directions[0] === "bearish") market = { id: "market", status: "pass", noteVi: "Chiều giảm dùng để thoát hàng, không bán khống" };
  else if (def.directions.includes("bearish")) market = { id: "market", status: "pass", noteVi: "Chiều giảm chỉ dùng để thoát hàng" };
  else market = { id: "market", status: "pass", noteVi: "Không cần bán khống hay nhảy giá" };
  const data: VnCriterionState = usesVolume(def)
    ? measured("data", "Cần KL khớp lệnh, chưa kiểm nguồn")
    : { id: "data", status: "pass", noteVi: "Luật không dùng khối lượng" };
  return [frequency, recognition, market, data];
}

/** Sao: đủ cả 4 điều kiện. */
export function hasVnStar(def: SetupDef): boolean {
  return vnCriteria(def).every((c) => c.status === "pass");
}

export function hasVnStarById(id: string): boolean {
  const d = setupById(id);
  return d ? hasVnStar(d) : false;
}

/** Tóm tắt cho bảng: số có sao, số vướng ít nhất một điều kiện, số còn chờ đo. */
export function vnStarSummary(defs: readonly SetupDef[] = SETUP_LIBRARY): { star: number; blocked: number; waiting: number } {
  let star = 0, blocked = 0, waiting = 0;
  for (const d of defs) {
    const cs = vnCriteria(d);
    if (cs.every((c) => c.status === "pass")) star++;
    else if (cs.some((c) => c.status === "fail")) blocked++;
    else waiting++;
  }
  return { star, blocked, waiting };
}
