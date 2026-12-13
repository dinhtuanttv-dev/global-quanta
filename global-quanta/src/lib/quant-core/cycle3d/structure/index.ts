// @gq/quant-core · cycle3d · lớp cấu trúc (lõi v1.2): giai đoạn Weinstein + 11 pha con, trục Y (cấu trúc) / Z (động lượng), góc Y–Z,
// vùng củng cố, sổ ghi tiến, kịch bản ba nhánh, chế độ thị trường, kiểm chứng CY-r1. Nhãn bằng chứng: MÔ TẢ.
// Không xuất toàn bộ ra quant-core/index.ts: các tên Stage, Zone, ema, sma, atr trùng với module khác.
export { STRUCTURE_VERSION, STRUCTURE_EVIDENCE } from "./version";
export * from "./types";
export * from "./params";
export * from "./series";
export * from "./indicators";
export * from "./quadrant";
export * from "./stage";
export * from "./regime";
export * from "./zones";
export * from "./model";
export * from "./scenarios";
export * from "./validation";
export * from "./engine";
export * from "./strategy";
export * from "./dataset";
export * from "./compact";
