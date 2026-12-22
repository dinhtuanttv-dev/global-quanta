// Thư viện setup (đợt 1 T-206, đợt 2 T-207; FEATURE_TA_SETUP_LIBRARY, mặc định TẮT): MỘT nguồn định nghĩa setup theo sách cho Nhật ký tín hiệu
// (tab Phân tích kỹ thuật) và cho các tác tử (Gateway, qua src/lib/price-action/gateway.ts). Mỗi setup có: luật đã mã hoá, engine
// thực thi, trích sách (có trang khi đã đối chiếu), nhãn kiểm định lấy từ kết quả ĐÃ CHẠY trên main, và những phần sách chưa mã hoá được.
// Không có điểm tổng, độ tin cậy hay xác suất (luật R5 của AI Thần đèn). Thuần dữ liệu: không đọc đĩa, không mạng, không AI.
// Chỉ dùng cú pháp TypeScript "bỏ kiểu được" để backend chạy thẳng bằng Node ≥ 22.18 (như brain-council-methods.test.js).

export const SETUP_LIBRARY_VERSION = "setup-lib-1.1.0";

/** Trùng EVIDENCE_STATUS của Hội đồng (backend/src/market/brain/council/methods.js). */
export type EvidenceStatus = "pass" | "fail" | "untested";
export const EVIDENCE_LABEL_VI: Readonly<Record<EvidenceStatus, string>> = Object.freeze({ pass: "Đạt", fail: "Không đạt", untested: "Chưa kiểm" });

export type SetupDirection = "bullish" | "bearish";
export type SetupRole = "reversal" | "continuation";
export type SetupEngine = "pa-book-2" | "vsa-uneeb-1" | "candle-tudela-1" | "darvas-1";

export interface SetupBook {
  /** Tên sách như trong lộ trình nạp sách. */
  title: string;
  /** Trang của tệp sách gốc (số trang PDF). null = chưa đối chiếu trang. */
  page: number | null;
  /** Số trang in trên sách khi khác số trang PDF. */
  printedPage?: number;
  /** Câu sách nguyên văn (đoạn liền của trang). Với pa-book-2: câu chép trong chú thích mã, chưa có trang. */
  quote: string;
}

export interface SetupEvidence {
  status: EvidenceStatus;
  /** Mã kiểm định đã chạy, ví dụ "PA-VOL-r1". */
  test: string | null;
  date: string | null;
  doc: string | null;
  /** Chiều đã được kiểm. Chiều còn lại của cùng setup là "chưa kiểm". */
  directions: readonly SetupDirection[];
  noteVi: string;
}

export interface SetupDef {
  id: string;
  nameVi: string;
  /** id phương pháp trong sổ Hội đồng (council/methods.js); null = phương pháp chưa có thành viên trong Hội đồng. */
  methodId: "price-action" | "wyckoff" | null;
  engine: SetupEngine;
  /** Mã định nghĩa trong engine (pa-book-2: `definition` của mẫu hình; vsa-uneeb-1: tên luật). */
  definition: string;
  role: SetupRole;
  /** Chiều setup có thể ra. Mẫu hai chiều của pa-book-2 (inside bar, NR7) ra cả hai. */
  directions: readonly SetupDirection[];
  /** Luật đã mã hoá, viết lại bằng lời. */
  ruleVi: string;
  /** Ngưỡng do mã đặt vì sách không nêu số. Rỗng = mọi điều kiện đều theo câu sách. */
  selfSetVi: readonly string[];
  /** Phần sách nói mà luật chưa mã hoá. */
  uncodedVi: readonly string[];
  book: SetupBook;
  evidence: SetupEvidence;
}

const PA_BOOK = "Price Action – Hành động giá chuyên sâu, Tập 2";
const VSA_BOOK = "Phương pháp Wyckoff VSA, Muhammad Uneeb";
const PA_VOL: Omit<SetupEvidence, "noteVi"> = {
  status: "fail", test: "PA-VOL-r1", date: "2026-11-26", doc: "docs/price-action-volume/02_RESULT.md", directions: ["bullish"],
};
const paNote = (pct: string) => `Ngoài mẫu 2021–10/2026, setup mua đã kích hoạt kém rổ đều trọng số ${pct} sau 10 phiên (sau phí 0,45%). Chiều bán chưa kiểm.`;
const VSA_UNTESTED: SetupEvidence = {
  status: "untested", test: null, date: null, doc: null, directions: [],
  noteVi: "Chưa có kiểm định đặt trước. WY-r1 kiểm pha Wyckoff, không kiểm từng nến VSA này.",
};
const PA_LOCATION = "Setup chỉ ra khi mẫu đảo chiều chạm vùng hỗ trợ / kháng cự còn hiệu lực, hoặc mẫu tiếp diễn cùng chiều xu hướng cấu trúc (lớp setup của pa-book-2).";
const PA_UNCODED = ["Bối cảnh rộng hơn vùng và xu hướng của engine (ví dụ tin tức, khung lớn) không mã hoá."] as const;
const VSA_CONTEXT = "Sách đặt nến này trong bối cảnh xu hướng (Điểm mạnh sau đà giảm, Điểm yếu sau đà tăng) nhưng không cho tiêu chí đo; luật chưa lọc theo xu hướng.";
const TUDELA_BOOK = "The Secret Code of Japanese Candlesticks, Felipe Tudela (tệp \"nến nhật.pdf\")";
const DARVAS_BOOK = "Lý thuyết hộp Darvas (tài liệu tổng hợp, người soạn tự dịch)";
const UNTESTED = (noteVi: string): SetupEvidence => ({ status: "untested", test: null, date: null, doc: null, directions: [], noteVi });
const NO_CANDLE_TEST = UNTESTED("Chưa có kiểm định đặt trước; nhóm nến Nhật chưa từng được kiểm định trên main.");
const NO_DARVAS_TEST = UNTESTED("Chưa có kiểm định đặt trước cho hộp Darvas.");
const VSA_RETEST_CONTEXT = "Sách chỉ đòi kiểm tra lại khi Điểm Mạnh xuất hiện trong xu hướng giảm hoặc vùng tích luỹ (tr. 62, 64–65); luật chưa lọc theo xu hướng.";
const VOL_AVG = "\"Khối lượng cực cao hoặc cao trên trung bình\" = khối lượng lớn hơn trung bình 20 phiên trước (sách không nói trung bình bao nhiêu phiên).";

export const SETUP_LIBRARY: readonly SetupDef[] = Object.freeze([
  // ── Price Action pa-book-2: đã có trên main (src/lib/price-action/candlePatterns.ts + setups.ts), số kiểm định PA-VOL-r1 theo mẫu hình.
  {
    id: "pa.pin-bar", nameVi: "Pin bar tại vùng", methodId: "price-action", engine: "pa-book-2", definition: "pin-book-v2",
    role: "reversal", directions: ["bullish", "bearish"],
    ruleVi: `Một đuôi ≥ 60% biên độ nến, đuôi còn lại ≤ 15%, biên độ ≥ 0,5 ATR. ${PA_LOCATION}`,
    selfSetVi: ["60% / 15% / 0,5 ATR là tham số của pa-book-2, sách chỉ nói \"chiếm phần lớn\" và \"gần với thân\"."], uncodedVi: PA_UNCODED,
    book: { title: PA_BOOK, page: null, quote: "1 cái đuôi dài … chiếm phần lớn chiều dài nến, đuôi còn lại phải gần với phần thân nến" },
    evidence: { ...PA_VOL, noteVi: paNote("0,60%") },
  },
  {
    id: "pa.key-reversal", nameVi: "Đảo chiều chủ chốt tại vùng", methodId: "price-action", engine: "pa-book-2", definition: "key-reversal-book-v2",
    role: "reversal", directions: ["bullish", "bearish"],
    ruleVi: `Mở thấp hơn giá mở nến trước, đóng cao hơn giá đóng nến trước, thân nhấn chìm thân trước (chiều bán đối xứng). ${PA_LOCATION}`,
    selfSetVi: [], uncodedVi: PA_UNCODED,
    book: { title: PA_BOOK, page: null, quote: "Mở thấp hơn mở trước, đóng cao hơn đóng trước, thân nhấn chìm thân trước" },
    evidence: { ...PA_VOL, noteVi: paNote("0,82%") },
  },
  {
    id: "pa.nr7", nameVi: "NR7", methodId: "price-action", engine: "pa-book-2", definition: "nr7-book-v2",
    role: "continuation", directions: ["bullish", "bearish"],
    ruleVi: `Biên độ ngắn nhất trong 7 nến; mẫu hai chiều, kích hoạt khi phá đỉnh (mua) hoặc đáy (bán). ${PA_LOCATION}`,
    selfSetVi: [], uncodedVi: PA_UNCODED,
    book: { title: PA_BOOK, page: null, quote: "Biên độ ngắn nhất trong 7 nến" },
    evidence: { ...PA_VOL, noteVi: paNote("0,83%") },
  },
  {
    id: "pa.three-bar-reversal", nameVi: "Đảo chiều 3 thanh", methodId: "price-action", engine: "pa-book-2", definition: "three-bar-book-v2",
    role: "reversal", directions: ["bullish", "bearish"],
    ruleVi: `Nến giảm, nến giữa có đáy thấp hơn, nến tăng đóng trên đỉnh nến giữa (chiều bán đối xứng). ${PA_LOCATION}`,
    selfSetVi: [], uncodedVi: PA_UNCODED,
    book: { title: PA_BOOK, page: null, quote: "Nến giảm, nến đỉnh/đáy thấp hơn, nến tăng đóng trên đỉnh nến giữa" },
    evidence: { ...PA_VOL, noteVi: paNote("0,86%") },
  },
  {
    id: "pa.reversal-bar", nameVi: "Nến đảo chiều", methodId: "price-action", engine: "pa-book-2", definition: "reversal-bar-book-v2",
    role: "reversal", directions: ["bullish", "bearish"],
    ruleVi: `Đáy thấp hơn nến trước nhưng đóng cao hơn giá đóng nến trước (chiều bán đối xứng). ${PA_LOCATION}`,
    selfSetVi: [], uncodedVi: PA_UNCODED,
    book: { title: PA_BOOK, page: null, quote: "Đáy thấp hơn nến trước nhưng đóng cao hơn giá đóng trước" },
    evidence: { ...PA_VOL, noteVi: paNote("0,93%") },
  },
  {
    id: "pa.inside-bar", nameVi: "Inside bar", methodId: "price-action", engine: "pa-book-2", definition: "inside-book-v2",
    role: "continuation", directions: ["bullish", "bearish"],
    ruleVi: `Nến nằm toàn bộ trong nến mẹ (không chấp nhận cạnh bằng); mẫu hai chiều. ${PA_LOCATION}`,
    selfSetVi: [], uncodedVi: PA_UNCODED,
    book: { title: PA_BOOK, page: null, quote: "Nằm toàn bộ trong nến mẹ" },
    evidence: { ...PA_VOL, noteVi: paNote("1,05%") },
  },
  {
    id: "pa.two-bar-reversal", nameVi: "Đảo chiều 2 thanh", methodId: "price-action", engine: "pa-book-2", definition: "two-bar-book-v2",
    role: "reversal", directions: ["bullish", "bearish"],
    ruleVi: `Hai nến thân mạnh đuôi ngắn, ngược hướng, nến sau xoá đà nến trước. ${PA_LOCATION}`,
    selfSetVi: ["\"Thân mạnh\" theo tham số bars.strongBodyRange của pa-book-2."], uncodedVi: PA_UNCODED,
    book: { title: PA_BOOK, page: null, quote: "Hai nến mạnh đuôi ngắn, ngược hướng, nến sau xoá đà nến trước" },
    evidence: { ...PA_VOL, noteVi: paNote("1,07%") },
  },
  {
    id: "pa.three-bar-pullback", nameVi: "3 nến hồi", methodId: "price-action", engine: "pa-book-2", definition: "three-bar-pullback-book-v2",
    role: "continuation", directions: ["bullish", "bearish"],
    ruleVi: `3 nến giảm nhỏ rồi 1 nến tăng, cùng chiều xu hướng (chiều bán đối xứng). ${PA_LOCATION}`,
    selfSetVi: [], uncodedVi: PA_UNCODED,
    book: { title: PA_BOOK, page: null, quote: "3 nến giảm nhỏ rồi 1 nến tăng" },
    evidence: { ...PA_VOL, noteVi: paNote("1,23%") },
  },
  {
    id: "pa.exhaustion", nameVi: "Nến đuối sức", methodId: "price-action", engine: "pa-book-2", definition: "exhaustion-book-v2",
    role: "reversal", directions: ["bullish", "bearish"],
    ruleVi: `Gap xuống, đóng trên giá mở, gap không bị lấp (chiều bán đối xứng). ${PA_LOCATION}`,
    selfSetVi: [], uncodedVi: PA_UNCODED,
    book: { title: PA_BOOK, page: null, quote: "Gap xuống, đóng trên giá mở, gap không bị lấp" },
    evidence: { ...PA_VOL, noteVi: paNote("1,94%") },
  },
  // ── VSA vsa-uneeb-1 (mới, src/lib/setup-library/vsaUneeb.ts): luật bám câu sách; trang = trang PDF của bản đã tải.
  {
    id: "vsa.down-thrust", nameVi: "Lực đẩy xuống (Down Thrust)", methodId: "wyckoff", engine: "vsa-uneeb-1", definition: "down-thrust",
    role: "reversal", directions: ["bullish"],
    ruleVi: "Pin bar tăng (đuôi dưới dài, theo định nghĩa pin bar của pa-book-2) và khối lượng cao trên trung bình.",
    selfSetVi: [VOL_AVG, "Hình pin bar dùng ngưỡng của pa-book-2 (đuôi ≥ 60%, đuôi kia ≤ 15%, biên độ ≥ 0,5 ATR)."], uncodedVi: [VSA_CONTEXT],
    book: { title: VSA_BOOK, page: 26, quote: "Lực đẩy xuống là một nến Pinbar, hoặc nến Pin Bar theo kiểu Doji có khối lượng cực lớn, hoặc khối lượng cao trên trung bình." },
    evidence: VSA_UNTESTED,
  },
  {
    id: "vsa.selling-climax", nameVi: "Cao trào bán (Selling Climax)", methodId: "wyckoff", engine: "vsa-uneeb-1", definition: "selling-climax",
    role: "reversal", directions: ["bullish"],
    ruleVi: "Nến giảm thân dài, có bấc dưới dài 25–50% thân nến, khối lượng cao trên trung bình.",
    selfSetVi: [VOL_AVG, "\"Thân dài\" = thân lớn hơn thân trung bình 20 phiên trước."],
    uncodedVi: [VSA_CONTEXT, "Câu sách \"nếu nến này xuất hiện với khối lượng thấp\" mâu thuẫn với điều kiện khối lượng cao; luật theo định nghĩa khối lượng cao."],
    book: { title: VSA_BOOK, page: 27, quote: "Nến selling Climax có bấc nến chiếm tỉ lệ 25-50% thân nến." },
    evidence: VSA_UNTESTED,
  },
  {
    id: "vsa.no-supply", nameVi: "Không có nguồn cung (No Supply)", methodId: "wyckoff", engine: "vsa-uneeb-1", definition: "no-supply",
    role: "continuation", directions: ["bullish"],
    ruleVi: "Nến giảm thân nhỏ, đuôi dưới dài hơn đuôi trên, khối lượng thấp hơn cả 2 nến trước đó.",
    selfSetVi: ["\"Thân nhỏ\" = thân ≤ 30% biên độ.", "\"Đuôi hướng xuống\" = đuôi dưới dài hơn đuôi trên."], uncodedVi: [VSA_CONTEXT],
    book: { title: VSA_BOOK, page: 30, quote: "Một nến giảm giá thân nến nhỏ có đuôi nến hướng xuống. Khối lượng thấp hơn 2 nến trước đó." },
    evidence: VSA_UNTESTED,
  },
  {
    id: "vsa.upthrust", nameVi: "Lực đẩy lên (Upthrust)", methodId: "wyckoff", engine: "vsa-uneeb-1", definition: "upthrust",
    role: "reversal", directions: ["bearish"],
    ruleVi: "Pin bar giảm (đuôi trên dài, theo định nghĩa pin bar của pa-book-2) và khối lượng cao trên trung bình.",
    selfSetVi: [VOL_AVG, "Hình pin bar dùng ngưỡng của pa-book-2."], uncodedVi: [VSA_CONTEXT],
    book: { title: VSA_BOOK, page: 35, quote: "Là một nến Pin Bar giảm giá hay Pin Bar dạng Doji có khối lượng cực cao hoặc cao trên trung bình." },
    evidence: VSA_UNTESTED,
  },
  {
    id: "vsa.buying-climax", nameVi: "Cao trào mua (Buying Climax)", methodId: "wyckoff", engine: "vsa-uneeb-1", definition: "buying-climax",
    role: "reversal", directions: ["bearish"],
    ruleVi: "Nến tăng thân dài, đóng cửa trên đỉnh nến trước, bấc trên dài 25–50% thân nến, khối lượng cao trên trung bình.",
    selfSetVi: [VOL_AVG, "\"Thân dài\" = thân lớn hơn thân trung bình 20 phiên trước."], uncodedVi: [VSA_CONTEXT],
    book: { title: VSA_BOOK, page: 36, quote: "Là một nến tăng giá có thân dài, đóng cửa cao khỏi mức giá cao trước đó bấc nến từ chối đi lên." },
    evidence: VSA_UNTESTED,
  },
  {
    id: "vsa.no-demand", nameVi: "Không có nhu cầu (No Demand)", methodId: "wyckoff", engine: "vsa-uneeb-1", definition: "no-demand",
    role: "continuation", directions: ["bearish"],
    ruleVi: "Nến tăng thân nhỏ, đuôi trên dài hơn đuôi dưới, khối lượng thấp hơn cả 2 nến trước đó.",
    selfSetVi: ["\"Thân nhỏ\" = thân ≤ 30% biên độ.", "\"Râu hướng lên\" = đuôi trên dài hơn đuôi dưới."], uncodedVi: [VSA_CONTEXT],
    book: { title: VSA_BOOK, page: 40, quote: "Là nến tăng giá có thân nhỏ, bấc (râu) nến hướng lên, khối lượng thấp hơn 2 nến trước đó." },
    evidence: VSA_UNTESTED,
  },
  // ── Đợt 2 (T-207). VSA vsa-uneeb-1.1.0: nỗ lực / kết quả, giả lực đẩy, kiểm tra lại khối lượng thấp.
  {
    id: "vsa.effort-less-result-down", nameVi: "Nỗ lực giảm < kết quả giảm", methodId: "wyckoff", engine: "vsa-uneeb-1", definition: "effort-less-result-down",
    role: "reversal", directions: ["bullish"],
    ruleVi: "Nến giảm thân dài, thân dài hơn nến trước nhưng khối lượng thấp hơn nến trước.",
    selfSetVi: ["\"Thân dài\" = thân lớn hơn thân trung bình 20 phiên trước."], uncodedVi: [VSA_CONTEXT],
    book: { title: VSA_BOOK, page: 29, quote: "Nến giảm giá thân dài, thân nến dài hơn so với nến trước đó nhưng khối lượng lại thấp hơn." },
    evidence: VSA_UNTESTED,
  },
  {
    id: "vsa.effort-more-result-down", nameVi: "Nỗ lực giảm > kết quả giảm", methodId: "wyckoff", engine: "vsa-uneeb-1", definition: "effort-more-result-down",
    role: "reversal", directions: ["bullish"],
    ruleVi: "Nến giảm có thân nhỏ hơn nến trước nhưng khối lượng cao hơn nến trước.",
    selfSetVi: [], uncodedVi: [VSA_CONTEXT, "Điều kiện rất rộng (mọi nến giảm thân ngắn lại mà khối lượng tăng); sách không thêm ngưỡng nào."],
    book: { title: VSA_BOOK, page: 30, quote: "Một nến giảm giá có thân nến thấp hơn nến trước đó. Nhưng khối lượng lại cao hơn." },
    evidence: VSA_UNTESTED,
  },
  {
    id: "vsa.effort-less-result-up", nameVi: "Nỗ lực tăng < kết quả tăng", methodId: "wyckoff", engine: "vsa-uneeb-1", definition: "effort-less-result-up",
    role: "reversal", directions: ["bearish"],
    ruleVi: "Nến tăng thân dài, thân dài hơn nến trước nhưng khối lượng thấp hơn nến trước.",
    selfSetVi: ["\"Thân dài\" = thân lớn hơn thân trung bình 20 phiên trước."], uncodedVi: [VSA_CONTEXT],
    book: { title: VSA_BOOK, page: 38, quote: "Là một nến tăng giá có thân dài, thân dài hơn nến trước đó nhưng khối lượng lại thấp hơn." },
    evidence: VSA_UNTESTED,
  },
  {
    id: "vsa.effort-more-result-up", nameVi: "Nỗ lực tăng > kết quả tăng", methodId: "wyckoff", engine: "vsa-uneeb-1", definition: "effort-more-result-up",
    role: "reversal", directions: ["bearish"],
    ruleVi: "Nến tăng có thân nhỏ hơn nến trước nhưng khối lượng cao hơn nến trước.",
    selfSetVi: [], uncodedVi: [VSA_CONTEXT, "Điều kiện rất rộng; sách không thêm ngưỡng nào."],
    book: { title: VSA_BOOK, page: 39, quote: "Nến tăng giá có thân nến nhỏ hơn nến trước đó nhưng khối lượng lại cao hơn." },
    evidence: VSA_UNTESTED,
  },
  {
    id: "vsa.pseudo-down-thrust", nameVi: "Giả lực đẩy xuống", methodId: "wyckoff", engine: "vsa-uneeb-1", definition: "pseudo-down-thrust",
    role: "continuation", directions: ["bullish"],
    ruleVi: "Pin bar tăng (định nghĩa pin bar của pa-book-2) và khối lượng thấp hơn cả 2 nến trước.",
    selfSetVi: ["Hình pin bar dùng ngưỡng của pa-book-2."], uncodedVi: [VSA_CONTEXT],
    book: { title: VSA_BOOK, page: 31, quote: "Nến giả lực đẩy xuống là nến Pin Bar tăng giá, hoặc Pin Bar dạng Doji. Thân nến nhỏ với khối lượng thấp hơn 2 nến trước đó." },
    evidence: VSA_UNTESTED,
  },
  {
    id: "vsa.pseudo-upthrust", nameVi: "Giả lực đẩy lên", methodId: "wyckoff", engine: "vsa-uneeb-1", definition: "pseudo-upthrust",
    role: "continuation", directions: ["bearish"],
    ruleVi: "Pin bar giảm (định nghĩa pin bar của pa-book-2) và khối lượng thấp hơn cả 2 nến trước.",
    selfSetVi: ["Hình pin bar dùng ngưỡng của pa-book-2."], uncodedVi: [VSA_CONTEXT],
    book: { title: VSA_BOOK, page: 41, quote: "Là một nến Pin Bar giảm giá hoặc dạng Doji có thân nến nhỏ, khối lượng thấp hơn 2 nến trước đó." },
    evidence: VSA_UNTESTED,
  },
  {
    id: "vsa.sos-retest", nameVi: "Kiểm tra lại Điểm Mạnh, khối lượng thấp", methodId: "wyckoff", engine: "vsa-uneeb-1", definition: "sos-retest",
    role: "reversal", directions: ["bullish"],
    ruleVi: "Sau nến Điểm Mạnh gốc (lực đẩy xuống, cao trào bán, hai nến nỗ lực giảm), giá có phiên đóng cửa trên đỉnh nến gốc, rồi một nến Điểm Mạnh hoặc No Supply mới có khối lượng thấp hơn nến gốc, trong 20 phiên.",
    selfSetVi: ["Tối đa 20 phiên giữa nến gốc và lần kiểm tra lại.", "\"Di chuyển lên do hiệu ứng của Điểm Mạnh\" = có phiên đóng cửa trên đỉnh nến gốc."],
    uncodedVi: [VSA_RETEST_CONTEXT, "Lần kiểm tra lại khối lượng cao hơn là thất bại theo sách: không ra dòng."],
    book: { title: VSA_BOOK, page: 71, quote: "Điểm Mạnh kiểm tra lại là hợp lệ xảy ra khi giá giảm và hình thành Điểm Mạnh. Sau đó di chuyển lên do hiệu ứng của Điểm Mạnh, giá giảm một lần nữa ở cùng mức giá Điểm Mạnh 1, hình thành Điểm Mạnh 2." },
    evidence: VSA_UNTESTED,
  },
  {
    id: "vsa.sow-retest", nameVi: "Kiểm tra lại Điểm Yếu, khối lượng thấp", methodId: "wyckoff", engine: "vsa-uneeb-1", definition: "sow-retest",
    role: "reversal", directions: ["bearish"],
    ruleVi: "Sau nến Điểm Yếu gốc (lực đẩy lên, cao trào mua, hai nến nỗ lực tăng), giá có phiên đóng cửa dưới đáy nến gốc, rồi một nến Điểm Yếu hoặc No Demand mới có khối lượng thấp hơn nến gốc, trong 20 phiên.",
    selfSetVi: ["Tối đa 20 phiên giữa nến gốc và lần kiểm tra lại.", "\"Di chuyển xuống\" = có phiên đóng cửa dưới đáy nến gốc."],
    uncodedVi: ["Sách chỉ đòi kiểm tra lại Điểm Yếu trong xu hướng tăng hoặc vùng tích luỹ (tr. 60, 64–65); luật chưa lọc theo xu hướng.", "Lần kiểm tra lại khối lượng cao hơn là thất bại theo sách: không ra dòng."],
    book: { title: VSA_BOOK, page: 60, quote: "Điểm Yếu khối lượng thấp kiểm tra lại Điểm Yếu trước đó." },
    evidence: VSA_UNTESTED,
  },
  // ── Nến Nhật candle-tudela-1 (mới, src/lib/setup-library/candleTudela.ts). Trang = trang PDF, kèm trang in.
  {
    id: "nhat.dark-cloud", nameVi: "Mây đen che phủ (Kabuse)", methodId: null, engine: "candle-tudela-1", definition: "dark-cloud",
    role: "reversal", directions: ["bearish"],
    ruleVi: "Nến trắng (tăng) rồi nến đen (giảm) đóng cửa dưới điểm giữa biên độ của nến trước.",
    selfSetVi: ["\"Mid-range\" = điểm giữa đỉnh và đáy của nến trước."],
    uncodedVi: ["Tên mẫu gợi ý nến đen mở trên nến trắng, nhưng câu định nghĩa không nói; luật chưa đòi điều đó.", "Tudela dùng mẫu nến để xác nhận trong 5 pha của chu kỳ Sakata; bối cảnh pha chưa mã hoá."],
    book: { title: TUDELA_BOOK, page: 43, printedPage: 31, quote: "Bearish. The second day (in black) closes below the mid-range of the preceding day." },
    evidence: NO_CANDLE_TEST,
  },
  {
    id: "nhat.kicker", nameVi: "Kicker (Keri Ashi)", methodId: null, engine: "candle-tudela-1", definition: "kicker",
    role: "reversal", directions: ["bullish", "bearish"],
    ruleVi: "Hai nến Marubozu ngược màu với khoảng trống giữa hai nến: đen rồi trắng nhảy lên (tăng), trắng rồi đen nhảy xuống (giảm). Marubozu: ít nhất một đầu thân không có bóng.",
    selfSetVi: ["\"Gap\" = đáy nến sau cao hơn đỉnh nến trước (chiều giảm đối xứng)."],
    uncodedVi: ["Bối cảnh pha Sakata chưa mã hoá. Biên độ trần / sàn làm nhảy giá ít gặp trên cổ phiếu Việt Nam."],
    book: { title: TUDELA_BOOK, page: 45, printedPage: 33, quote: "Two Marubozus with a gap between them:" },
    evidence: NO_CANDLE_TEST,
  },
  {
    id: "nhat.star", nameVi: "Sao mai / sao hôm", methodId: null, engine: "candle-tudela-1", definition: "star",
    role: "reversal", directions: ["bullish", "bearish"],
    ruleVi: "Nến dài, rồi nến thân nhỏ có khoảng trống thân với cả hai nến bên cạnh, rồi nến ngược màu nến đầu (đen–sao–trắng: sao mai; trắng–sao–đen: sao hôm).",
    selfSetVi: ["\"Long day\" = thân lớn hơn thân trung bình 20 phiên trước.", "\"Small body\" = thân ≤ 30% biên độ.", "\"Gap\" đo giữa các thân nến."],
    uncodedVi: ["Bối cảnh pha Sakata chưa mã hoá."],
    book: { title: TUDELA_BOOK, page: 43, printedPage: 31, quote: "There is a gap in each between the central figure and the ones at the sides." },
    evidence: NO_CANDLE_TEST,
  },
  // ── Hộp Darvas darvas-1 (mới, src/lib/setup-library/darvas.ts).
  {
    id: "darvas.breakout", nameVi: "Vượt đỉnh hộp Darvas kèm khối lượng", methodId: null, engine: "darvas-1", definition: "breakout",
    role: "continuation", directions: ["bullish"],
    ruleVi: "Hộp: đỉnh mới cao nhất 60 phiên, giữ 3 phiên không bị vượt; đáy thấp nhất sau đỉnh, giữ 3 phiên không bị thủng. Dòng ra khi giá đóng cửa vượt đỉnh hộp với khối lượng ≥ 1,5 lần trung bình 20 phiên.",
    selfSetVi: ["\"Mức mới\" = cao nhất 60 phiên.", "Đỉnh / đáy xác lập sau 3 phiên (tài liệu không nêu số).", "\"Khối lượng tăng vọt\" = ≥ 1,5 lần trung bình 20 phiên (tham số breakoutRvol của pa-book-2)."],
    uncodedVi: ["Điều kiện chọn cổ phiếu dẫn dắt, ngành mạnh, thu nhập tương lai (bài học 4, 5, 22) không mã hoá.", "Tài liệu là bản tổng hợp tự dịch, không phải sách gốc của Darvas."],
    book: { title: DARVAS_BOOK, page: 13, quote: "Tín hiệu mua vào xuất hiện khi giá tăng lên một mức mới, vượt đỉnh hộp, kết hợp với một khối lượng giao dịch tăng vọt." },
    evidence: NO_DARVAS_TEST,
  },
  {
    id: "darvas.breakdown", nameVi: "Phá đáy hộp Darvas", methodId: null, engine: "darvas-1", definition: "breakdown",
    role: "continuation", directions: ["bearish"],
    ruleVi: "Cùng cách dựng hộp như trên; dòng ra khi giá đóng cửa dưới đáy hộp đã xác lập.",
    selfSetVi: ["Đỉnh / đáy xác lập sau 3 phiên (tài liệu không nêu số)."],
    uncodedVi: ["Tài liệu dùng phá đáy làm tín hiệu bán ra (thoát lệnh), không phải bán khống."],
    book: { title: DARVAS_BOOK, page: 16, quote: "Ông mua khi xuất hiện một hộp mới đang hình thành cao hơn hộp cũ và bán khi xuất hiện xu thế phá vỡ bên dưới hộp hiện tại." },
    evidence: NO_DARVAS_TEST,
  },
].map((s) => Object.freeze(s)) as SetupDef[]);

/** Setup của sách đã đọc nhưng CHƯA vào thư viện đợt 1, kèm lý do. Hiện trong tài liệu và cho tác tử biết giới hạn. */
export const SETUP_BACKLOG: readonly { nameVi: string; source: string; reasonVi: string }[] = Object.freeze([
  { nameVi: "Lực đẩy ngược và giả lực đẩy ngược (Inverse Thrust, 4 dạng)", source: `${VSA_BOOK}, tr. 32–33, 42–43, 50`, reasonVi: "\"Pin bar ngược\" chưa có định nghĩa hình học, và tr. 50 mô tả màu nến ngược với tr. 33; cần chốt cách đọc trước." },
  { nameVi: "Cao trào bán / mua thất bại", source: `${VSA_BOOK}, tr. 34, 43`, reasonVi: "Cần nến sau \"hấp thụ toàn bộ đà\", sách không nói đo thế nào." },
  { nameVi: "Spring, rũ bỏ (Shakeout), phá vỡ vùng tích luỹ", source: `${VSA_BOOK}, tr. 65–70, 75`, reasonVi: "Cần dựng vùng tích luỹ từ cặp Điểm Mạnh / Điểm Yếu; đoạn Spring tr. 67 tự mâu thuẫn (nói \"Short\" ở cả hai phía), nên chưa mã hoá được đúng ý sách." },
  { nameVi: "Khối lượng dừng (Stopping Volume)", source: `${VSA_BOOK}, tr. 57–58, 75`, reasonVi: "Mô tả chuỗi 2–3 phiên bằng hình ảnh, không có tiêu chí đo; phần đo được trùng với \"nỗ lực giảm > kết quả\"." },
  { nameVi: "Ba chàng lính trắng, ba con quạ, người treo cổ / cây búa", source: `${TUDELA_BOOK}, tr. PDF 42, 44–45`, reasonVi: "Sách chỉ nêu tên và ý nghĩa, không định nghĩa hình dạng; pin bar của pa-book-2 đã bao phần búa." },
  { nameVi: "Ba phương pháp tăng / giảm", source: `${TUDELA_BOOK}, tr. PDF 46–47`, reasonVi: "Phụ thuộc \"xu hướng chính\" và số nến điều chỉnh không cố định; để đợt sau." },
  { nameVi: "Ichimoku (giao cắt Tenkan / Kijun, mây)", source: "Tài Liệu Ichimoku Tiếng Việt (Drive)", reasonVi: "Tệp là ảnh chụp, không có lớp chữ để trích trang; máy không có OCR. Ichimoku vẫn có trong Hội đồng (M6) với tham số chuẩn." },
  { nameVi: "Bối cảnh, \"cảm nhận khối lượng\", tâm lý", source: "Wyckoff, VSA, Trading in the Zone", reasonVi: "Không có tiêu chí đo; ép thành ngưỡng cứng sẽ lệch ý sách." },
]);

export const setupById = (id: string): SetupDef | null => SETUP_LIBRARY.find((s) => s.id === id) ?? null;

/** Trạng thái kiểm định cho MỘT chiều của setup: chiều chưa nằm trong evidence.directions là "chưa kiểm". */
export function evidenceFor(def: SetupDef, direction: SetupDirection): EvidenceStatus {
  return def.evidence.status !== "untested" && def.evidence.directions.includes(direction) ? def.evidence.status : "untested";
}

/** Câu trích kèm nguồn, một dòng. */
export function citationVi(def: SetupDef): string {
  if (def.book.page === null) return `${def.book.title} (chưa đối chiếu trang)`;
  return def.book.printedPage !== undefined && def.book.printedPage !== def.book.page
    ? `${def.book.title}, tr. ${def.book.page} PDF (trang in ${def.book.printedPage})` : `${def.book.title}, tr. ${def.book.page}`;
}
