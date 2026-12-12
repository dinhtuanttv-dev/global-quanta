// Bù phiên (14/11/2026) — sự cố 13/11/2026: chuỗi job cuối ngày không chạy (hàng đợi job bị một job treo chặn), Siêu Quét kẹt ở phiên
// 12/11 và bảng Elite không dựng được phiên 13/11. Lịch cũ chỉ chạy job "ngày giao dịch" ĐÚNG ngày đó, nên một phiên đã lỡ thì không bao
// giờ được dựng lại. Job này chạy cả ngày nghỉ: khi dữ liệu ngày (market_daily) đã có phiên mới hơn kết quả Siêu Quét, nó chạy lại chuỗi
// dựng của phiên đó theo đúng thứ tự lịch. Các job trong chuỗi đều lấy NGÀY từ dữ liệu (không từ đồng hồ) nên chạy bù không ghi sai phiên.
import { lastCompletedSessionDate, vnDate, vnParts } from "./calendar.js";

export const CATCH_UP_CHAIN = ["scanUniverse", "scanStrategies", "scanStructure", "scanCong0", "scanPhaseStack", "buildSectorRotation", "buildTop20Inputs"];
const SCAN_AT_MIN = 15 * 60 + 40; // giờ chạy Siêu Quét theo lịch

/**
 * @param deps.jobs   bảng job của runtime (gọi trực tiếp — job này đã chạy trong hàng đợi, gọi qua scheduler sẽ tự khoá)
 * @param deps.store  getMarketDailyDates, getKv
 * @param deps.followUps  [{ name, asOf }] — job dựng sau Siêu Quét có bản lưu riêng (vd. scanCong0). Khi Siêu Quét đã đúng phiên mà bản lưu
 *                    của job này còn thiếu hoặc cũ hơn (deploy mới, job lỡ lượt 15:50) thì chạy riêng job đó, không chạy lại cả chuỗi.
 */
export function createSessionCatchUp({ jobs, store, now = Date.now, log = console, chain = CATCH_UP_CHAIN, indexReady = null, followUps = [] }) {
  let unfinished = null;
  return async function sessionCatchUp() {
    const d = new Date(now());
    const expectedSession = lastCompletedSessionDate(d);
    const afterScanTime = expectedSession !== vnDate(d) || vnParts(d).minutes >= SCAN_AT_MIN;
    let latestDaily = (await store.getMarketDailyDates()).at(-1) ?? null;
    let dailyRepair;
    if (afterScanTime && (!latestDaily || latestDaily < expectedSession) && typeof jobs.syncMarketDaily === "function") {
      try {
        await jobs.syncMarketDaily();
        latestDaily = (await store.getMarketDailyDates()).at(-1) ?? null;
        dailyRepair = { expectedSession, available: latestDaily === expectedSession };
      } catch (error) {
        dailyRepair = { expectedSession, available: false, error: String(error?.message ?? error).slice(0, 160) };
      }
    }
    const scan = (await store.getKv("scanner:latest"))?.value ?? null;
    const scanAsOf = scan?.dataAsOf ?? null;
    const awaitingData = Boolean(dailyRepair && !dailyRepair.available);
    if (!latestDaily) return { skipped: "Chưa có dữ liệu ngày", dailyRepair, awaitingData };
    // Kết quả Siêu Quét đúng phiên nhưng trạng thái VN-Index còn của phiên trước (nến chỉ số lỗi lúc quét, đã được vá sau đó — 13/11/2026):
    // quét lại riêng Siêu Quét khi nến chỉ số của phiên đó đã hợp lệ.
    const remaining = unfinished?.session === latestDaily ? unfinished.steps : null;
    if (!remaining?.length && scanAsOf && scanAsOf >= latestDaily) {
      const idxAsOf = scan?.indexState?.dataAsOf ?? null;
      if (idxAsOf && idxAsOf < scanAsOf && indexReady && (await indexReady(scanAsOf).catch(() => false)) && typeof jobs.scanUniverse === "function") {
        try { await jobs.scanUniverse(); log.info?.(`[market] Quét lại Siêu Quét ${scanAsOf}: trạng thái VN-Index ${idxAsOf} -> ${scanAsOf}`); return { session: scanAsOf, rescanned: "indexState", indexBefore: idxAsOf }; }
        catch (e) { return { session: scanAsOf, rescanned: false, error: String(e?.message ?? e).slice(0, 160) }; }
      }
      const followed = [];
      for (const f of followUps) {
        if (typeof jobs[f.name] !== "function") continue;
        const had = await Promise.resolve().then(f.asOf).catch(() => null);
        if (had && had >= scanAsOf) continue;
        try { await jobs[f.name](); followed.push({ name: f.name, ok: true, before: had ?? null }); }
        catch (e) { followed.push({ name: f.name, ok: false, before: had ?? null, error: String(e?.message ?? e).slice(0, 160) }); }
      }
      if (followed.length) log.info?.(`[market] Bù job sau Siêu Quét ${scanAsOf}: ${followed.map((x) => (x.ok ? x.name : `${x.name} LỖI`)).join(", ")}`);
      return { skipped: awaitingData ? "Chưa có phiên đóng từ nguồn dữ liệu ngày" : "Siêu Quét đã cập nhật", session: latestDaily, scanAsOf, dailyRepair, awaitingData, ...(followed.length ? { followUps: followed } : {}) };
    }
    // Phiên hôm nay chưa tới giờ quét theo lịch -> để lịch thường chạy, không chạy sớm.
    if (latestDaily === vnDate(d) && vnParts(d).minutes < SCAN_AT_MIN) return { skipped: "Chưa tới giờ quét của phiên hôm nay", session: latestDaily, scanAsOf };
    const done = [];
    for (const name of remaining ?? chain) {
      if (typeof jobs[name] !== "function") continue;
      try { await jobs[name](); done.push({ name, ok: true }); }
      catch (e) { done.push({ name, ok: false, error: String(e?.message ?? e).slice(0, 160) }); }
    }
    const failed = done.filter((job) => !job.ok).map((job) => job.name);
    unfinished = failed.length ? { session: latestDaily, steps: failed } : null;
    log.info?.(`[market] Bù phiên ${latestDaily} (Siêu Quét đang ở ${scanAsOf ?? "—"}): ${done.map((x) => (x.ok ? x.name : `${x.name} LỖI`)).join(", ")}`);
    return { session: latestDaily, scanAsOfBefore: scanAsOf, done, dailyRepair, awaitingData: awaitingData || failed.length > 0 };
  };
}
