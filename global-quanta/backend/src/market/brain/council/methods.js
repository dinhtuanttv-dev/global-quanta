// Bộ não AI Thần đèn — Hội đồng phương pháp, M1: sổ phương pháp và bộ chuyển trạng thái chung (FEATURE_BRAIN_COUNCIL, mặc định TẮT).
// Mỗi phương pháp trong sách đã tải là một "thành viên": tự nhận định một mã theo luật của chính nó (mã tất định, không AI),
// rồi đổi nhãn riêng ("acc-C", "sóng 3", "pin bar tại hỗ trợ") sang 5 trạng thái chung TĂNG / TÍCH LUỸ / GIẢM / PHÂN PHỐI / KHÔNG RÕ
// (cùng bộ trạng thái sổ tình huống cases.js đang dùng). Mỗi phương pháp mang sẵn kết quả kiểm định đã chạy trên main: Hội đồng không
// bao giờ cộng các phương pháp thành một điểm (luật R5: không độ tin cậy / xác suất / điểm tổng hợp), chỉ đếm và chỉ ra mâu thuẫn.
// Loại A = luật (mã tính, kiểm định được) · B = bán luật (mã tính ứng viên, có nhiều cách đọc) · C = đọc hiểu (không nhận định mã, chỉ câu hỏi kỷ luật).
// Hàm thuần: không đọc đĩa, không mạng.

export const COUNCIL_VERSION = "council-1.0.0";
export const STATES = Object.freeze(["TANG", "TICH_LUY", "GIAM", "PHAN_PHOI", "KHONG_RO"]);
export const STATE_VI = Object.freeze({ TANG: "tăng", TICH_LUY: "tích luỹ", GIAM: "giảm", PHAN_PHOI: "phân phối", KHONG_RO: "không rõ" });
export const FRAME_VI = Object.freeze({ D: "khung ngày", W: "khung tuần" });
/** Hướng của trạng thái: +1 lên (tăng, tích luỹ), −1 xuống (giảm, phân phối), 0 không rõ. Giống expectOf của cases.js. */
export const dirOf = (state) => (state === "TANG" || state === "TICH_LUY" ? 1 : state === "GIAM" || state === "PHAN_PHOI" ? -1 : 0);

export const EVIDENCE_STATUS = Object.freeze({ pass: "Đạt", fail: "Không đạt", untested: "Chưa kiểm", na: "Không áp dụng" });

/**
 * Sổ phương pháp. books: từ khoá (đã bỏ dấu, chữ thường) khớp TÊN sách trong 60-Tai-lieu để gắn sách với phương pháp (M2 chỉ trích sách
 * của đúng phương pháp đó). terms: từ khoá tìm đoạn sách cho từng nhãn / chung. evidence: kiểm định đã chạy (đọc từ tài liệu trên main 22/12/2026).
 * bookVerified: định nghĩa của mã đã bám câu sách có trang hay chưa (false → bảng ghi "chưa đối chiếu trang sách").
 */
export const METHODS = Object.freeze([
  Object.freeze({
    id: "price-action", labelVi: "Price Action", kind: "A", frame: "D", engine: "pa-book-2", bookVerified: true,
    books: ["price action", "hanh dong gia"],
    terms: { default: ["mẫu hình", "pin bar", "hỗ trợ", "kháng cự"] },
    evidence: { status: "fail", test: "PA-VOL-r1", date: "2026-11-26", doc: "docs/price-action-volume/02_RESULT.md",
      noteVi: "Setup mua theo sách kém rổ cổ phiếu 0,81% sau 10 phiên (sau phí, ngoài mẫu 2021–10/2026); không mẫu hình nào dương." },
  }),
  Object.freeze({
    id: "wyckoff", labelVi: "Wyckoff", kind: "A", frame: "W", school: "wyckoff", engine: "cycle3d", bookVerified: false,
    books: ["wyckoff", "vsa", "tom williams", "gavin holmes", "dong tien thong minh", "an nap"],
    terms: { default: ["tích luỹ", "phân phối", "spring", "upthrust"], acc: ["tích luỹ", "accumulation", "spring"], dist: ["phân phối", "distribution", "upthrust"] },
    evidence: { status: "fail", test: "WY-r1", date: "2026-12-04", doc: "docs/wyckoff-pro/18_WY_R1_KET_QUA.md",
      noteVi: "Mô tả trượt 4/7 cổng khung ngày, 2/7 khung tuần; lợi suất phía mua không đạt." },
  }),
  Object.freeze({
    id: "elliott", labelVi: "Elliott", kind: "B", frame: "W", school: "elliott", engine: "cycle3d", bookVerified: false,
    books: ["elliott", "elliot"],
    terms: { default: ["sóng", "wave"], impulse: ["sóng đẩy", "sóng 3", "impulse"], corrective: ["sóng điều chỉnh", "corrective"] },
    evidence: { status: "fail", test: "EW-r1", date: "2026-12-03", doc: "docs/elliott-pro-v4/09_EWR1_KET_QUA.md",
      noteVi: "Trượt cổng G3: nhãn đúng ngoài mẫu khung tuần 33,3% (cần ≥ 60%). Đây là kiểm định cách đếm, không phải lợi nhuận." },
  }),
  Object.freeze({
    id: "weinstein", labelVi: "Weinstein", kind: "A", frame: "W", school: "weinstein", engine: "cycle3d", bookVerified: false,
    books: ["weinstein", "giao dich theo xu huong"],
    terms: { default: ["giai đoạn", "stage", "đường trung bình 30 tuần"] },
    evidence: { status: "untested", test: null, date: null, doc: "backend/src/market/structure/MTF-v3-prereg.md",
      noteVi: "Bản Cycle3D chưa có kiểm định riêng; kiểm định cấu trúc đa khung MTF-v3 (30/10) không đạt cả H1–H6." },
  }),
  Object.freeze({
    id: "time-cycle", labelVi: "Chu kỳ thời gian", kind: "A", frame: "W", school: "timeCycle", engine: "cycle3d", bookVerified: false,
    books: ["chu ky"],
    terms: { default: ["chu kỳ", "đáy chu kỳ", "cycle"] },
    evidence: { status: "untested", test: null, date: null, doc: null, noteVi: "Chưa có kiểm định đặt trước." },
  }),
  Object.freeze({
    id: "ichimoku", labelVi: "Ichimoku", kind: "A", frame: "D", engine: "ichimoku-std-1", bookVerified: false,
    books: ["ichimoku", "kinko hyo", "higashino"],
    terms: { default: ["mây", "kumo", "tenkan", "kijun"] },
    evidence: { status: "untested", test: null, date: null, doc: null,
      noteVi: "Tham số chuẩn 9 / 26 / 52 của Hosoda; chưa kiểm định, chưa đối chiếu trang sách." },
  }),
  Object.freeze({
    id: "discipline", labelVi: "Kỷ luật và tâm lý", kind: "C", frame: null, engine: null, bookVerified: true,
    books: ["trading in the zone", "livermore", "hoi uc", "tam ly", "le bon"],
    // Loại C không nhận định mã. Mỗi câu hỏi chỉ hiện khi tìm được đoạn sách đỡ cho nó (M2).
    questions: Object.freeze([
      Object.freeze({ id: "stop", textVi: "Bạn đã định trước mức cắt lỗ cho mã này chưa?", terms: ["cắt lỗ", "thua lỗ", "stop"] }),
      Object.freeze({ id: "size", textVi: "Khoản này chiếm bao nhiêu phần tài khoản nếu sai?", terms: ["rủi ro", "khối lượng", "vốn"] }),
    ]),
    evidence: { status: "na", test: null, date: null, doc: null, noteVi: "Nguyên tắc đọc hiểu, không cho nhận định về mã." },
  }),
]);

export const methodById = (id) => METHODS.find((m) => m.id === id) ?? null;
export const voting = (m) => m.kind === "A" || m.kind === "B";

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const day = (s) => (typeof s === "string" && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);

/**
 * Một nhận định. method: id; frame: "D" | "W"; state ∈ STATES; labelVi: nhãn gốc của phương pháp; date: phiên của nhãn;
 * invalidation: mức giá làm nhận định sai (null khi không có); basisVi: căn cứ một dòng; terms: từ khoá tìm đoạn sách.
 */
export function reading(method, { frame, state, labelVi, date = null, invalidation = null, basisVi = null, terms = null } = {}) {
  const m = methodById(method);
  if (!m) return null;
  return {
    method, frame: frame ?? m.frame, state: STATES.includes(state) ? state : "KHONG_RO", labelVi: String(labelVi ?? "—").slice(0, 80),
    date: day(date), invalidation: fin(invalidation) ? invalidation : null, basisVi: basisVi ? String(basisVi).slice(0, 160) : null,
    terms: Array.isArray(terms) && terms.length ? terms.slice(0, 6) : m.terms?.default ?? [],
  };
}

/** Từ khoá tìm sách theo nhãn Wyckoff / Elliott của Cycle3D. */
function cycleTerms(m, label) {
  const l = String(label ?? "").toLowerCase();
  if (m.id === "wyckoff") return l.startsWith("dist") || l.startsWith("redist") ? m.terms.dist : l.startsWith("acc") || l.startsWith("reacc") ? m.terms.acc : m.terms.default;
  if (m.id === "elliott") { const t = l.split(/\s+/).pop(); return /^[1-5]$/.test(t) ? m.terms.impulse : /^[abcwxyz]$/.test(t) ? m.terms.corrective : m.terms.default; }
  return m.terms.default;
}

/**
 * Cycle3D → nhận định của Wyckoff, Elliott, Weinstein, chu kỳ thời gian. Ưu tiên khung của phương pháp (tuần), rồi khung còn lại.
 * c3d: { asOf, views: { W: [view], D: [view] } } với view = { school, state, nativeLabel, barDate, invalidation }.
 */
export function fromCycle3d(c3d) {
  const out = [];
  for (const m of METHODS.filter((x) => x.engine === "cycle3d")) {
    const frames = m.frame === "W" ? ["W", "D"] : ["D", "W"];
    let v = null, f = null;
    for (const fr of frames) {
      const hit = (c3d?.views?.[fr] ?? []).find((x) => x?.school === m.school && x.nativeLabel && x.nativeLabel !== "—" && STATES.includes(x.state));
      if (hit) { v = hit; f = fr; break; }
    }
    if (!v) continue;
    out.push(reading(m.id, { frame: f, state: v.state, labelVi: v.nativeLabel, date: v.barDate ?? c3d?.asOf ?? null, invalidation: v.invalidation ?? null,
      basisVi: `Máy đo Cycle3D ${FRAME_VI[f]}: ${v.nativeLabel}`, terms: cycleTerms(m, v.nativeLabel) }));
  }
  return out;
}

const PATTERN_VI = Object.freeze({
  PIN_BAR: "pin bar", KEY_REVERSAL_BAR: "đảo chiều chủ chốt", NR7: "NR7", THREE_BAR_REVERSAL: "đảo chiều 3 thanh", REVERSAL_BAR: "nến đảo chiều",
  INSIDE_BAR: "inside bar", TWO_BAR_REVERSAL: "đảo chiều 2 thanh", THREE_BAR_PULLBACK: "3 nến hồi", EXHAUSTION_CANDIDATE: "nến đuối sức",
});
const PATTERN_TERMS = Object.freeze({
  PIN_BAR: ["pin bar"], KEY_REVERSAL_BAR: ["đảo chiều chủ chốt", "key reversal"], NR7: ["NR7"], THREE_BAR_REVERSAL: ["đảo chiều 3 thanh"],
  REVERSAL_BAR: ["nến đảo chiều"], INSIDE_BAR: ["inside bar", "nến mẹ"], TWO_BAR_REVERSAL: ["đảo chiều 2 thanh"], THREE_BAR_PULLBACK: ["3 nến"],
  EXHAUSTION_CANDIDATE: ["đuối sức", "exhaustion"],
});
export const PA_RECENT_BARS = 5;

/**
 * Kết quả engine Price Action (PriceActionResult của src/lib/price-action) → một nhận định khung ngày.
 * Có setup đang hình thành / đã kích hoạt mà mẫu hình xác nhận trong PA_RECENT_BARS phiên cuối → theo chiều setup;
 * không có → theo xu hướng cấu trúc của engine (tăng / giảm / chưa rõ). Engine "invalid" hoặc thiếu → null.
 */
export function fromPriceAction(res, { recentBars = PA_RECENT_BARS } = {}) {
  if (!res || res.status !== "ready") return null;
  const asOf = res.trend?.asOfIndex ?? -1;
  const setups = (res.setups ?? []).filter((s) => (s.state === "forming" || s.state === "triggered") && asOf >= 0 && asOf - s.confirmedIndex < recentBars)
    .sort((a, b) => b.confirmedIndex - a.confirmedIndex);
  const s = setups[0];
  if (s) {
    const up = s.direction === "bullish";
    const where = s.kind === "REVERSAL_AT_SUPPORT" ? "tại vùng hỗ trợ" : s.kind === "REVERSAL_AT_RESISTANCE" ? "tại vùng kháng cự" : "theo xu hướng";
    const label = `${PATTERN_VI[s.patternId] ?? s.patternId} ${up ? "tăng" : "giảm"} ${where}`;
    return reading("price-action", { frame: "D", state: up ? "TANG" : "GIAM", labelVi: label, date: s.confirmedDate, invalidation: s.invalidationLevel,
      basisVi: `${s.state === "triggered" ? "Đã kích hoạt" : "Đang chờ kích hoạt"}; ${res.engineVersion ?? "pa-book-2"}`, terms: PATTERN_TERMS[s.patternId] ?? null });
  }
  const t = res.trend?.state;
  const state = t === "bullish" ? "TANG" : t === "bearish" ? "GIAM" : "KHONG_RO";
  return reading("price-action", { frame: "D", state, labelVi: t === "bullish" ? "Xu hướng cấu trúc tăng" : t === "bearish" ? "Xu hướng cấu trúc giảm" : "Chưa rõ xu hướng",
    date: res.trend?.asOfDate ?? null, basisVi: `Không có setup trong ${recentBars} phiên; theo đỉnh đáy đã xác nhận`, terms: ["xu hướng", "đỉnh", "đáy"] });
}
