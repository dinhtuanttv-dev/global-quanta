// RANK-r1 — hệ số đóng băng cho sổ tiến trên Gateway (KHÔNG thuộc băm prereg). null = chưa có: Gateway không xếp hạng, chỉ báo "chưa có hệ số".
// Điền 22/12/2026 từ `node scripts/rank-r1-validate.mjs dev …` (docs/quant-models/22_DEV_KET_QUA_RANK.md): chép nguyên nội dung rank-r1-model.json
// (prereg, hash, lambda, w, features, srVariance, trainedTo, days, samples). Hash phải trùng RANK_PREREG_HASH, nếu không Gateway bỏ qua.
// Huấn luyện trên mọi mẫu đủ nhãn tới 2026-11-11 (theo prereg mục 6); Gateway không huấn luyện lại trong thời gian ghi sổ tiến.
export const RANK_MODEL = Object.freeze({
  prereg: "RANK-r1",
  hash: "5ff0d031d87fbd54",
  lambda: 1,
  w: Object.freeze([-0.0070957485, -0.0097980792, -0.060146608, 0.24641661, 0.20060414, -0.052570613, -0.34180851, -0.020173782, -0.069502165, -0.021472131, -0.036894228]),
  features: Object.freeze(["mom20", "mom63", "mom6_1", "ma50Gap", "lnRV22", "lnPK22", "valRatio", "hi52Gap", "sectorMom20", "anomScore"]),
  srVariance: 0.00334978,
  trainedTo: "2026-11-11",
  days: 194,
  samples: 34020,
});
