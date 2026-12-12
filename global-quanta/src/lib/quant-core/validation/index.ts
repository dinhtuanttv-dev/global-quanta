// @gq/quant-core · Khung kiểm định chung (bước 4 của tài liệu tích hợp). Lấy gate1 của Cổng 0 làm lõi, vì nó đã đủ phần
// phí và T+2,5, placebo, bootstrap khối, BH, MDE, chia theo chế độ thị trường, tệp khóa một lần. Mọi bộ lọc mới gọi qua đây,
// không viết lại thống kê riêng. Sổ giả thuyết chung ở registry.ts.
export { blockBootstrap, bootstrapCi, bootstrapP, benjaminiHochberg, quantile, mde, Z95, Z80, type Obs, type Ci } from "../cong0/gate1/stats";
export { cohenKappa, KAPPA_MIN } from "../cong0/gate1/kappa";
export { placeboMean, type PlaceboOpts } from "../cong0/gate1/placebo";
export { runTc1, TC1, type Tc1Result, type Verdict } from "../cong0/gate1/tc1";
export { simulateTrade, indexReturn, indexMap, T_PLUS_MIN_HOLD, type Trade, type TradeResult } from "../cong0/gate1/execution";
export { stratifiedDevSet, delistedShare, type UniverseMeta } from "../cong0/gate1/universe";
export { regimeByDate, classifyRegime, type Regime } from "../phaseCore/market";
export * from "./registry";
export * from "./periods";
