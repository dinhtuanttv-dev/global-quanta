// GET /api/global/housing — giá nhà thực theo quốc gia (BIS), thay route cùng tên của Project A (gỡ Project A, T-217).
// Project A đọc bảng Supabase world_housing_prices (cron refresh-lowfreq hằng tuần). Supabase đang bị hạn chế băng thông và Project A sắp
// bị gỡ, nên Gateway phục vụ BẢN CHỤP dữ liệu quý (9 quốc gia, 2,4 KB, BIS quý 2026-Q2, lấy 21/11/2026) nằm trong mã nguồn.
// Dữ liệu đổi mỗi quý: cập nhật bằng cách thay market/static/worldHousing.json. Cùng hợp đồng JSON { countries: [...] } như Project A.
import { Router } from "express";
import { readFileSync } from "node:fs";

const SNAPSHOT = JSON.parse(readFileSync(new URL("../market/static/worldHousing.json", import.meta.url), "utf8"));

export function createWorldHousingRouter({ data = SNAPSHOT } = {}) {
  const router = Router();
  router.get("/", (req, res) => {
    const fetched = (data.countries ?? []).map((c) => String(c.fetched_at ?? "")).sort().pop() ?? null;
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.setHeader("X-Data-Source", "snapshot");
    if (fetched) res.setHeader("X-Data-Fetched-At", fetched);
    res.json({ countries: data.countries ?? [] });
  });
  return router;
}
