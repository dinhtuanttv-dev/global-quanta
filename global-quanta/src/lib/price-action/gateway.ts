// Lối vào Price Action cho Gateway (Node thuần): src/lib/price-action → backend/src/market/vendor/priceAction.mjs.
// Dùng bởi Hội đồng phương pháp (T-202, FEATURE_BRAIN_COUNCIL). Tạo lại: npm run bundle:price-action. Không đổi quy tắc của engine.
export { analyzeMarketPriceAction, normalizeVenue, isDailyBarClosed } from "./market.ts";
export { PRICE_ACTION_ENGINE_VERSION } from "./index.ts";
