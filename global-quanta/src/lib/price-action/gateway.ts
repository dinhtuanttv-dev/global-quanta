// Lối vào Price Action cho Gateway (Node thuần): src/lib/price-action → backend/src/market/vendor/priceAction.mjs.
// Dùng bởi Hội đồng phương pháp (T-202, FEATURE_BRAIN_COUNCIL). Tạo lại: npm run bundle:price-action. Không đổi quy tắc của engine.
export { analyzeMarketPriceAction, normalizeVenue, isDailyBarClosed } from "./market.ts";
export { PRICE_ACTION_ENGINE_VERSION } from "./index.ts";
// T-206: thư viện setup (cùng gói, để tác tử trên Gateway dùng đúng định nghĩa và nhãn kiểm định của Nhật ký tín hiệu).
export { scanSetupLibrary, visibleHits, SETUP_LIBRARY, SETUP_BACKLOG, SETUP_LIBRARY_VERSION, SETUP_LIBRARY_LABEL_VI } from "../setup-library/index.ts";
