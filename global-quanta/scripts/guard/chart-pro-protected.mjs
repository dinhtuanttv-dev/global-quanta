#!/usr/bin/env node
// T-142 — hàng rào chương trình Chart Pro (docs/ta-chart-pro/02_KE_HOACH.md): các lớp phân tích riêng
// (Elliott v4, Wyckoff, Smart Note, Price Action, vùng giá / lớp phủ) GIỮ NGUYÊN — PR Chart Pro không được sửa tệp nào dưới đây.
// Dùng: node scripts/guard/chart-pro-protected.mjs [gốc so sánh, mặc định origin/main]  -> mã thoát 1 nếu có tệp bị chạm.
import { execFileSync } from "node:child_process";

export const PROTECTED = [
  /^src\/components\/MainTabs\/TaVnIndex\/(Elliott[^/]*|elliott[^/]*|Wyckoff[^/]*|wyckoff[^/]*|SmartNote[^/]*|smartNote[^/]*|PriceAction[^/]*|priceAction[^/]*|PatternDeepPanel[^/]*|PatternSketch[^/]*)$/,
  /^src\/components\/MainTabs\/TaVnIndex\/(elliott|wyckoff|smartnote)\//,
  /^src\/lib\/(price-action|elliott-ui|wyckoff-ui)\//,
  /^src\/lib\/ta-command-center\/(detectors|patternNotes|patterns|patternSketch|drawing)\//,
  /^src\/lib\/ta-command-center\/(elliottCountsStore|AnalysisController|AIEngine|DrawingManager)\.ts$/,
  /^src\/lib\/ta-command-center\/chart\/(OverlayPrimitive|buildScene|scene|elliott[^/]*|wyckoff[^/]*|priceAction[^/]*|pattern[^/]*|pring[^/]*|structure3Scene|msGarchScene|ihsScene|cupHandleScene|sepaScene|insightMap|alertOverlayScene|drawingHit)\.ts$/,
];

export const touchedProtected = (files) => files.filter((f) => PROTECTED.some((re) => re.test(f)));

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/guard/chart-pro-protected.mjs")) {
  const base = process.argv[2] ?? "origin/main";
  const out = execFileSync("git", ["diff", "--name-only", `${base}...HEAD`, "--relative"], { encoding: "utf8" });
  const hit = touchedProtected(out.split(/\r?\n/).filter(Boolean));
  if (hit.length) { console.error(`Chart Pro chạm ${hit.length} tệp lớp riêng (cấm):\n  ${hit.join("\n  ")}`); process.exit(1); }
  console.log("Chart Pro: 0 tệp lớp riêng bị chạm.");
}
