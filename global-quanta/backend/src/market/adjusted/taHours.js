// T-255 (cờ FEATURE_TA_4H): NẾN 1 GIỜ lịch sử dài cho khung 4 giờ của chart Kỹ thuật.
//   VÌ SAO: /ta-intraday chỉ giữ nến 1 phút của tối đa 30 phiên. Một phiên VN chỉ có HAI nến 4 giờ (sáng 09:00, chiều 13:00), nên 30 phiên
//   mới được 60 nến. Nến 1 phút của 2 năm là hơn 100.000 dòng / mã; nến 1 giờ chỉ khoảng 2.500 dòng nên lưu và gửi được.
//   - Nguồn: SSI FC Data IntradayOhlc (nến 1 phút; mỗi cửa sổ 30 ngày khoảng 5 trang), gộp ngay thành nến giờ 9 · 10 · 11 · 13 · 14 rồi bỏ nến phút.
//   - Lần đầu mở một mã: tải 60 ngày gần nhất và trả luôn; phần cũ hơn tải NỀN từng cửa sổ, mỗi lúc một mã, lưu dần vào tệp trên Volume.
//     Sau đó mỗi ngày chỉ tải đuôi. Giao diện hỏi lại khi `backfill.done = false`.
//   - Giá lưu là giá gốc của nguồn; điều chỉnh lúc ĐỌC (sự kiện quyền mới không làm hỏng tệp). Hệ số lấy theo sự kiện quyền như /ta-intraday,
//     riêng phiên mà nguồn đã trả giá điều chỉnh sẵn (đã gặp ở MWG / SAB 2023) thì khớp theo nến ngày của chính chart.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { canonicalSymbol, isIndexSymbol, isValidSymbol } from "../normalizer.js";
import { ValidationError } from "../errors.js";
import { expectsLiveTicks, isTradingDay, lastCompletedSessionDate, vnDate, vnParts } from "../calendar.js";
import { addDays } from "../util.js";
import { factorForDate } from "./taIntraday.js";

export const TA_HOURS_VERSION = "th-1";
/** Cửa sổ một lượt tải (ngày lịch) — đúng giới hạn 30 ngày / yêu cầu của SSI. */
const WINDOW_DAYS = 30;
const FIRST_DAYS = 60;
const MAX_CACHE = 24;
const RETRY_MS = 30 * 60_000;
const DAY_MS = 24 * 3_600_000;

export function taHoursDirFromEnv(env = process.env, cwd = process.cwd()) {
  if (env.TA_HOURS_DIR) return path.resolve(env.TA_HOURS_DIR);
  if (env.RAILWAY_VOLUME_MOUNT_PATH) return `${env.RAILWAY_VOLUME_MOUNT_PATH.replace(/\/+$/, "")}/ta-hours`;
  return path.resolve(cwd, "data", "ta-hours");
}
/** Số năm muốn có (1–3, mặc định 2). */
export const taHoursYears = (env = process.env) => { const n = Number(env.TA_HOURS_YEARS); return Number.isFinite(n) && n >= 1 && n <= 3 ? n : 2; };

/** Gộp nến phút (giờ VN) thành nến giờ của phiên: 9, 10, 11 (tới 11:30), 13, 14 (gồm ATC và phần tới 15:00 của UPCoM). Hàm thuần. */
export function toHours(bars1m) {
  const out = new Map();
  for (const b of bars1m) {
    if (!(b?.close > 0) || !(b.high > 0) || !(b.low > 0) || !(b.open > 0)) continue;
    const day = String(b.date).slice(0, 10), h0 = Number(String(b.date).slice(11, 13));
    if (!Number.isFinite(h0)) continue;
    const h = h0 < 9 ? 9 : h0 === 12 ? 11 : h0 > 14 ? 14 : h0;
    const key = `${day}T${String(h).padStart(2, "0")}`, cur = out.get(key);
    if (!cur) out.set(key, [key, b.open, b.high, b.low, b.close, b.volume || 0]);
    else { cur[2] = Math.max(cur[2], b.high); cur[3] = Math.min(cur[3], b.low); cur[4] = b.close; cur[5] += b.volume || 0; }
  }
  return [...out.values()].sort((a, b) => a[0].localeCompare(b[0]));
}

const median3 = (a, b, c) => [a, b, c].sort((x, y) => x - y)[1];
/**
 * Điều chỉnh nến giờ về cùng cơ sở với nến ngày của chart (hàm thuần). Mỗi phiên một hệ số:
 *   1. hệ số sự kiện quyền (như /ta-intraday);
 *   2. nếu nến ngày cùng phiên cho hệ số KHÁC quá 0,3% và cả cao, thấp, đóng cùng nói một số (lệch nhau ≤ 0,5%) -> nguồn đã điều chỉnh sẵn: theo nến ngày.
 */
export function adjustHours(rows, dailyBars, actions, { isIndex = false } = {}) {
  if (isIndex) return { rows, rebased: 0 };
  const daily = new Map((dailyBars ?? []).map((b) => [b.date, b]));
  const out = [];
  let rebased = 0;
  for (let i = 0; i < rows.length;) {
    const day = rows[i][0].slice(0, 10);
    let j = i, hi = -Infinity, lo = Infinity;
    for (; j < rows.length && rows[j][0].startsWith(day); j++) { hi = Math.max(hi, rows[j][2]); lo = Math.min(lo, rows[j][3]); }
    const close = rows[j - 1][4], d = daily.get(day);
    let k = factorForDate(day, actions);
    if (d && d.high > 0 && d.low > 0 && d.close > 0) {
      const rs = [d.high / hi, d.low / lo, d.close / close], m = median3(...rs);
      if (Math.abs(m / k - 1) > 0.003 && Math.max(...rs) / Math.min(...rs) - 1 <= 0.005) { k = m; rebased++; }
      // T-256: đóng cửa đã khớp nến ngày mà hệ số quyền lại kéo ra xa -> nguồn đã điều chỉnh sẵn (chỉ cao / thấp thiếu), không nhân lần hai.
      else if (Math.abs(rs[2] - 1) <= 0.003 && Math.abs(k - 1) > 0.006) { k = 1; rebased++; }
    }
    const r = (v) => (k === 1 ? v : Math.round(v * k * 100) / 100);
    for (; i < j; i++) out.push([rows[i][0], r(rows[i][1]), r(rows[i][2]), r(rows[i][3]), r(rows[i][4]), rows[i][5]]);
  }
  return { rows: out, rebased };
}

export function createTaHours({ service, taSeries, dir = taHoursDirFromEnv(), years = taHoursYears(), now = Date.now, log = console, pauseMs = 400, sleep = (ms) => new Promise((r) => { setTimeout(r, ms).unref?.(); }) }) {
  const cache = new Map(), inflight = new Map(), waiting = new Map(), retryAt = new Map(), checked = new Map(), holes = new Map(), holeAt = new Map();
  let running = null;
  const fileOf = (s) => path.join(dir, `${s}.json.gz`);

  function read(symbol) {
    try {
      const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(fileOf(symbol))).toString("utf8"));
      return d?.version === TA_HOURS_VERSION && Array.isArray(d.rows) && d.from && d.to ? d : null;
    } catch { return null; }
  }
  function keep(doc, write = true) {
    cache.delete(doc.symbol); cache.set(doc.symbol, doc);
    while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
    if (write) {
      try {
        fs.mkdirSync(dir, { recursive: true });
        const tmp = `${fileOf(doc.symbol)}.tmp-${process.pid}`;
        fs.writeFileSync(tmp, zlib.gzipSync(JSON.stringify(doc)));
        fs.renameSync(tmp, fileOf(doc.symbol));
      } catch (e) { log.warn?.(`[ta-hours] ${doc.symbol}: không ghi được tệp — ${e.message}`); }
    }
    return doc;
  }
  const providerOf = () => {
    const p = service.router.providers?.ssiFcV2;
    if (p?.isConfigured?.() && typeof p.getIntradayRange === "function") return p;
    throw Object.assign(new Error("Chưa cấu hình SSI FC Data cho nến giờ."), { statusCode: 503 });
  };
  const targetFrom = () => addDays(vnDate(new Date(now())), -Math.round(years * 365.25));

  /** Đủ số năm muốn có, hoặc hai cửa sổ liền không có nến (nguồn hết lịch sử, mã chưa niêm yết). */
  // T-257: "nguồn hết lịch sử" chỉ đúng trong một ngày — nguồn lỗi cũng trả rỗng, chốt vĩnh viễn thì không bao giờ tải thêm.
  const isDone = (doc) => ((doc.empty ?? 0) >= 2 && now() - (doc.emptyAt ?? 0) < DAY_MS) || doc.from <= targetFrom();

  async function refresh(symbol, end) {
    const provider = providerOf();
    const doc = cache.get(symbol) ?? read(symbol);
    // T-256: nguồn có lúc mới trả buổi sáng -> phiên cuối chưa có nến chiều thì thử lại, tối đa 30 phút một lần.
    const half = doc && doc.to === end && Number(doc.rows.at(-1)?.[0].slice(11, 13)) < 13 && now() - (checked.get(symbol) ?? 0) >= RETRY_MS;
    if (doc && doc.to >= end && !half) return keep(doc, false);
    checked.set(symbol, now());
    // Có tệp: tải lại từ phiên cuối đã lưu (phiên đó có thể mới có một phần). Chưa có: 60 ngày gần nhất.
    const from = doc ? doc.to : addDays(end, -(FIRST_DAYS - 1));
    const fresh = toHours(await provider.getIntradayRange(symbol, from, end));
    if (!doc) {
      if (!fresh.length) throw Object.assign(new Error(`SSI chưa trả nến trong ngày của ${symbol}.`), { statusCode: 404 });
      return keep({ version: TA_HOURS_VERSION, symbol, from, to: fresh.at(-1)[0].slice(0, 10), empty: 0, rows: fresh });
    }
    if (!fresh.length) return keep(doc, false);
    const start = fresh[0][0].slice(0, 10), latest = cache.get(symbol) ?? doc; // phần nền có thể vừa nối thêm đoạn cũ trong lúc chờ
    return keep({ ...latest, to: fresh.at(-1)[0].slice(0, 10), rows: latest.rows.filter((r) => r[0].slice(0, 10) < start).concat(fresh) });
  }

  /** Tải NỀN phần cũ hơn, một mã mỗi lúc, mã vừa mở được ưu tiên. */
  async function drain() {
    const failed = new Map();
    while (waiting.size) {
      const symbol = [...waiting.keys()].at(-1);
      const doc = cache.get(symbol) ?? read(symbol);
      const target = targetFrom();
      const hole = holes.get(symbol);
      if (doc && hole) {
        holes.delete(symbol);
        try {
          const got = toHours(await providerOf().getIntradayRange(symbol, hole.from, hole.to));
          const cur = cache.get(symbol) ?? doc, have = new Set(cur.rows.map((r) => r[0].slice(0, 10)));
          const add = got.filter((r) => !have.has(r[0].slice(0, 10)));
          if (add.length) keep({ ...cur, rows: cur.rows.concat(add).sort((a, b) => a[0].localeCompare(b[0])) });
        } catch (e) { log.warn?.(`[ta-hours] ${symbol}: chưa tải bù được ${hole.from}..${hole.to} — ${e.message}`); }
        await sleep(expectsLiveTicks(new Date(now())) ? pauseMs * 4 : pauseMs);
        continue;
      }
      if (!doc || isDone(doc)) { waiting.delete(symbol); continue; }
      const end = addDays(doc.from, -1), a = addDays(end, -(WINDOW_DAYS - 1)), from = a > target ? a : target;
      try {
        const older = toHours(await providerOf().getIntradayRange(symbol, from, end));
        const cur = cache.get(symbol) ?? doc, empty = older.length ? 0 : ((cur.empty ?? 0) >= 2 ? 0 : (cur.empty ?? 0)) + 1;
        keep({ ...cur, from, empty, ...(older.length ? {} : { emptyAt: now() }), rows: older.filter((r) => r[0].slice(0, 10) < cur.from).concat(cur.rows) });
      } catch (e) {
        const n = (failed.get(symbol) ?? 0) + 1;
        failed.set(symbol, n);
        if (n >= 2) { waiting.delete(symbol); retryAt.set(symbol, now() + RETRY_MS); log.warn?.(`[ta-hours] ${symbol}: tạm dừng tải lịch sử — ${e.message}`); }
      }
      // Trong giờ giao dịch đi chậm hơn để nhường các lượt gọi giá.
      await sleep(expectsLiveTicks(new Date(now())) ? pauseMs * 4 : pauseMs);
    }
  }
  function enqueue(symbol) {
    if ((retryAt.get(symbol) ?? 0) > now()) return;
    waiting.delete(symbol); waiting.set(symbol, true);
    running ??= drain().catch((e) => log.warn?.(`[ta-hours] lỗi hàng đợi — ${e.message}`)).finally(() => { running = null; });
  }

  return {
    async get({ symbol: raw }) {
      const symbol = canonicalSymbol(raw);
      if (!isValidSymbol(symbol)) throw new ValidationError("Mã chứng khoán không hợp lệ.");
      const provider = providerOf(), isIndex = isIndexSymbol(symbol), nowDate = new Date(now()), today = vnDate(nowDate);
      const closed = lastCompletedSessionDate(nowDate);
      const live = isTradingDay(nowDate) && vnParts(nowDate).minutes >= 9 * 60 && closed < today;
      if (!inflight.has(symbol)) inflight.set(symbol, refresh(symbol, closed).finally(() => inflight.delete(symbol)));
      let doc, stale = false;
      try { doc = await inflight.get(symbol); } catch (e) {
        doc = cache.get(symbol) ?? read(symbol); // nguồn lỗi: dùng bản đã lưu, nói rõ là cũ
        if (!doc) throw e;
        stale = true;
      }
      const todayRows = live
        ? toHours(await service.cache.wrap(`ta-intraday-today:${symbol}:${today}`, expectsLiveTicks(nowDate) ? 60_000 : 5 * 60_000, () => provider.getIntradayOhlcv(symbol, today).catch(() => [])))
        : [];
      let actions = [], daily = [], priceBasis = isIndex ? "INDEX_POINTS" : "NOMINAL_UNADJUSTED";
      if (!isIndex) {
        try {
          const ta = await taSeries.get({ symbol, range: "5y", limit: 1300 });
          if (ta.priceBasis === "ADJUSTED_CUMULATIVE") {
            priceBasis = "ADJUSTED_CUMULATIVE";
            actions = (ta.corporateActions ?? []).map((a) => ({ date: a.date, factor: a.factor }));
            daily = (ta.bars ?? []).filter((b) => !b.partial);
          }
        } catch { /* không có chuỗi điều chỉnh -> giữ giá gốc, priceBasis nói rõ */ }
      }
      const raws = todayRows.length ? doc.rows.filter((r) => r[0].slice(0, 10) < today).concat(todayRows) : doc.rows;
      const adj = adjustHours(raws, daily, actions, { isIndex });
      const done = isDone(doc);
      // T-256: phiên có nến ngày mà không có nến giờ nằm GIỮA lịch sử đã tải -> tải bù (cửa sổ tối đa 30 ngày, mỗi giờ tối đa một lần mỗi mã).
      const have = new Set(doc.rows.map((r) => r[0].slice(0, 10)));
      const lost = daily.filter((b) => b.volume !== 0 && b.date > doc.from && b.date < doc.to && !have.has(b.date)).map((b) => b.date);
      if (lost.length && now() - (holeAt.get(symbol) ?? 0) >= 2 * RETRY_MS) {
        holeAt.set(symbol, now());
        const last = lost.at(-1), first = lost.find((d) => d >= addDays(last, -(WINDOW_DAYS - 1)));
        holes.set(symbol, { from: first, to: last });
      }
      if (!done || holes.has(symbol)) enqueue(symbol);
      return {
        symbol, ticker: symbol, resolution: "1h", priceBasis,
        cols: ["date", "open", "high", "low", "close", "volume"],
        rows: adj.rows.map((r) => [`${r[0]}:00:00+07:00`, r[1], r[2], r[3], r[4], r[5]]),
        sessions: new Set(adj.rows.map((r) => r[0].slice(0, 10))).size,
        backfill: { done, from: doc.from, target: targetFrom(), paused: (retryAt.get(symbol) ?? 0) > now() },
        provenance: { source: "SSI_FC_V2", asOf: adj.rows.at(-1)?.[0] ?? null, live, stale, rebased: adj.rebased },
      };
    },
    /** Cho kiểm thử: chờ hàng đợi nền xong. */
    idle: () => running ?? Promise.resolve(),
    status: () => ({ dir, cached: [...cache.keys()], waiting: [...waiting.keys()] }),
  };
}
