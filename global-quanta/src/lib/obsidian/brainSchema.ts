// T-079 (FEATURE_BRAIN_SCHEMA) — lược đồ chung giữa bản xuất trình duyệt và kho bộ não trên Gateway (backend/src/market/brain/notes.js).
// Tên ngành phải trùng VN_SECTORS của Gateway (backend/src/market/worldSectors/catalog.js) để đồ thị Obsidian chỉ có MỘT nút cho một ngành;
// test brainSchema.test.ts so hai bảng.
export const BRAIN_SECTOR_NAMES: Readonly<Record<string, string>> = Object.freeze({
  "0500": "Dầu khí", "1300": "Hóa chất", "1700": "Tài nguyên", "1750": "Kim loại công nghiệp", "2300": "Xây dựng & Vật liệu",
  "2700": "Hàng hoá & dịch vụ công nghiệp", "2770": "Giao thông công nghiệp", "3300": "Ô tô & phụ tùng", "3500": "Thực phẩm & đồ uống",
  "3570": "Sản xuất thực phẩm", "3700": "Đồ dùng cá nhân & gia dụng", "4500": "Y tế", "5300": "Bán lẻ", "5700": "Du lịch & giải trí",
  "6500": "Viễn thông", "7500": "Tiện ích", "7530": "Điện lực", "8300": "Ngân hàng", "8500": "Bảo hiểm", "8600": "Bất động sản",
  "8700": "Dịch vụ tài chính", "9500": "Công nghệ",
});
/** Nhãn bằng chứng của kho Gateway cho lời văn AI (md.js EVIDENCE.EXPLORATORY). */
export const BRAIN_EVIDENCE_AI = "THĂM DÒ";
/** Tên ngành cho liên kết: bảng của giao diện nếu có, không thì bảng của bộ não khi brain bật. */
export const sectorNamesFor = (i: { sectorNames?: Record<string, string>; brain?: boolean }) => i.sectorNames ?? (i.brain ? BRAIN_SECTOR_NAMES : undefined);
