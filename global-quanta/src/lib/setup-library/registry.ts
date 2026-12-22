// Thư viện setup đợt 1 (T-206, FEATURE_TA_SETUP_LIBRARY, mặc định TẮT): MỘT nguồn định nghĩa setup theo sách cho Nhật ký tín hiệu
// (tab Phân tích kỹ thuật) và cho các tác tử (Gateway, qua src/lib/price-action/gateway.ts). Mỗi setup có: luật đã mã hoá, engine
// thực thi, trích sách (có trang khi đã đối chiếu), nhãn kiểm định lấy từ kết quả ĐÃ CHẠY trên main, và những phần sách chưa mã hoá được.
// Không có điểm tổng, độ tin cậy hay xác suất (luật R5 của AI Thần đèn). Thuần dữ liệu: không đọc đĩa, không mạng, không AI.
// Chỉ dùng cú pháp TypeScript "bỏ kiểu được" để backend chạy thẳng bằng Node ≥ 22.18 (như brain-council-methods.test.js).

export const SETUP_LIBRARY_VERSION = "setup-lib-1.0.0";

/** Trùng EVIDENCE_STATUS của Hội đồng (backend/src/market/brain/council/methods.js). */
export type EvidenceStatus = "pass" | "fail" | "untested";
export const EVIDENCE_LABEL_VI: Readonly<Record<EvidenceStatus, string>> = Object.freeze({ pass: "Đạt", fail: "Không đạt", untested: "Chưa kiểm" });

export type SetupDirection = "bullish" | "bearish";
export type SetupRole = "reversal" | "continuation";
export type SetupEngine = "pa-book-2" | "vsa-uneeb-1";

export interface SetupBook {
  /** Tên sách như trong lộ trình nạp sách. */
  title: string;
  /** Trang của tệp sách gốc (số trang PDF). null = chưa đối chiếu trang. */
  page: number | null;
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
  /** id phương pháp trong sổ Hội đồng (council/methods.js). */
  methodId: "price-action" | "wyckoff";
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
].map((s) => Object.freeze(s)) as SetupDef[]);

/** Setup của sách đã đọc nhưng CHƯA vào thư viện đợt 1, kèm lý do. Hiện trong tài liệu và cho tác tử biết giới hạn. */
export const SETUP_BACKLOG: readonly { nameVi: string; source: string; reasonVi: string }[] = Object.freeze([
  { nameVi: "Nỗ lực / kết quả (4 dạng tăng, giảm)", source: `${VSA_BOOK}, tr. 28–30, 37–39`, reasonVi: "Mã hoá được (so thân và khối lượng với nến trước); để đợt 2 vì giới hạn 15 setup." },
  { nameVi: "Giả lực đẩy xuống / lên và dạng đảo ngược (4 dạng)", source: `${VSA_BOOK}, tr. 31–32, 41–42`, reasonVi: "Mã hoá được, là biến thể của No Supply / No Demand; để đợt 2." },
  { nameVi: "Lực đẩy xuống / lên ngược (Inverse Thrust)", source: `${VSA_BOOK}, tr. 33, 43`, reasonVi: "\"Pin bar ngược\" chưa có định nghĩa hình học trong sách; cần chốt cách đọc trước." },
  { nameVi: "Cao trào bán / mua thất bại", source: `${VSA_BOOK}, tr. 34, 43`, reasonVi: "Cần nến sau \"hấp thụ toàn bộ đà\", sách không nói đo thế nào." },
  { nameVi: "Spring, Test, SOS, LPS, Shakeout", source: "Wyckoff (Uneeb và đợt 1 của lộ trình sách)", reasonVi: "Cần vùng giao dịch Wyckoff đã xác định; engine Cycle3D có pha nhưng WY-r1 không đạt, chưa tách từng sự kiện." },
  { nameVi: "Nến Nhật kiểu Nison (nhấn chìm, búa, sao mai…)", source: "Ba cuốn Nến Nhật (đợt 2 lộ trình)", reasonVi: "Sách chưa nạp; candleConfluence.ts có ngưỡng tự đặt, không dẫn sách." },
  { nameVi: "Ichimoku, Darvas, mô hình 123, Pitchfork, Wolfe Wave", source: "Sách đợt 2 lộ trình", reasonVi: "Chưa có trang sách để bám luật; Ichimoku có trong Hội đồng (M6) nhưng chưa đối chiếu trang." },
  { nameVi: "Bối cảnh, \"cảm nhận khối lượng\", tâm lý", source: "Wyckoff, VSA, Trading in the Zone", reasonVi: "Không có tiêu chí đo; ép thành ngưỡng cứng sẽ lệch ý sách." },
]);

export const setupById = (id: string): SetupDef | null => SETUP_LIBRARY.find((s) => s.id === id) ?? null;

/** Trạng thái kiểm định cho MỘT chiều của setup: chiều chưa nằm trong evidence.directions là "chưa kiểm". */
export function evidenceFor(def: SetupDef, direction: SetupDirection): EvidenceStatus {
  return def.evidence.status !== "untested" && def.evidence.directions.includes(direction) ? def.evidence.status : "untested";
}

/** Câu trích kèm nguồn, một dòng. */
export function citationVi(def: SetupDef): string {
  return def.book.page !== null ? `${def.book.title}, tr. ${def.book.page}` : `${def.book.title} (chưa đối chiếu trang)`;
}
