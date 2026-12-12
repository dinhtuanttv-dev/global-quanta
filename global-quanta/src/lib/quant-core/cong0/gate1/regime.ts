// Cổng 1 · chế độ thị trường theo ngày để báo cáo tách (mục 10: "báo cáo theo chế độ thị trường").
// Từ bước 3 của tài liệu tích hợp: dùng MỘT bộ lọc thị trường chuẩn ở phaseCore/market.ts (đúng quy tắc và cách làm tròn của
// backend/src/market/research/regime.js), thay cho bản chép riêng trước đây (bản đó không làm tròn MA nên lệch vài phiên sát ngưỡng).
export { regimeByDate, classifyRegime, type Regime } from "../../phaseCore/market";
