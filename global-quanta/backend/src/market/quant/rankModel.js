// RANK-r1 — hệ số đóng băng cho sổ tiến trên Gateway (KHÔNG thuộc băm prereg). null = chưa có: Gateway không xếp hạng, chỉ báo "chưa có hệ số".
// Chỉ điền bằng PR sau khi chạy `node scripts/rank-r1-validate.mjs dev …` trên PC: chép nguyên nội dung rank-r1-model.json
// (prereg, hash, lambda, w, features, srVariance, trainedTo, days, samples). Hash phải trùng RANK_PREREG_HASH, nếu không Gateway bỏ qua.
export const RANK_MODEL = null;
