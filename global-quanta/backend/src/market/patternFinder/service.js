import { recoverMarket, fetchDaily, rememberSettled } from "./recovery.js";
import { finderDirFromEnv, settledSnapshot } from "./snapshot.js";
export const finderSchedule = [
  { name: "refreshFinder", at: "16:35", tradingDayOnly: true },
  { name: "retryFinder", at: "17:20", tradingDayOnly: true },
];
import { Worker } from "node:worker_threads";
import { pack } from "./transfer.js";
import { createHash, randomUUID } from "node:crypto";
import { lastCompletedSessionDate } from "../calendar.js";
import { loadAdjustedUniverse } from "../universeSeries.js";
import { loadMovedSymbols } from "../cong0/cong0Service.js";
import { validate, templates, version } from "./engine.js";
import { NEXT_VERSION, nextSession, preferSpecific } from "./rehearsal.js";
const prefix = "pf1:saved:";
const fail = (status, message) => Object.assign(new Error(message), { statusCode: status });
const IDLE_MS = 20 * 60_000; // worker rảnh thì đóng để trả RAM; mở lại nhờ memo chuỗi giá nên nhanh
const RETRY_MS = 5 * 60_000; // phiên đích chưa về kho: không nạp lại dồn dập
const ASK_MS = 45_000;
const NEXT_BATCH = 25;
export function createFinder({
  store,
  corporateActions,
  taSeries = null,
  features = {},
  load = loadAdjustedUniverse,
  day = lastCompletedSessionDate,
  recovery = load === loadAdjustedUniverse ? fetchDaily : null,
  now = Date.now,
  idleMs = IDLE_MS,
  nextSources = {}, // PF-02: { rights(mã) -> { events } | null, version() }
  dir = load === loadAdjustedUniverse ? finderDirFromEnv() : null, // thư mục giữ kho đã dựng; null: không lưu
}) {
  let live = null, // { worker, asOf, target, audit, id, stale }
    nextTry = 0,
    tried = null, // phiên đích của lần nạp gần nhất
    loading = null,
    force = false,
    queue = Promise.resolve(),
    waiting = 0,
    computing = 0,
    next = null, // { key, promise } của lượt diễn tập gần nhất
    idle = null,
    closed = false;
  const cache = new Map(),
    inflight = new Map(),
    busy = new Map(),
    stats = { loads: 0, loadMs: null, stages: null, source: null, fileMb: null, timeouts: 0, rejected: 0, lastError: null };
  function retire(w) {
    if (!w) return;
    w.terminate();
    if (live?.worker === w) {
      live = null;
      cache.clear();
    }
  }
  function touch() {
    clearTimeout(idle);
    idle = setTimeout(() => (waiting || loading || computing ? touch() : retire(live?.worker)), idleMs);
    idle.unref?.();
  }
  function ask(w, message) {
    return new Promise((resolve, reject) => {
      const done = (err, v) => {
        clearTimeout(timer);
        w.off("message", received);
        w.off("error", broken);
        w.off("exit", broken);
        err ? reject(err) : resolve(v);
      };
      const broken = () => {
        retire(w);
        done(fail(503, "Bộ quét chưa sẵn sàng"));
      };
      const timer = setTimeout(() => {
        stats.timeouts++;
        broken();
      }, ASK_MS);
      const received = (x) => {
        // Tin phụ về việc đọc/ghi tệp kho: không phải câu trả lời của lượt này.
        if (x.note || x.savedMb != null) return;
        if (!x.error) return done(null, x.result);
        // Chỉ chuyển câu đã soạn cho người dùng; lỗi nội bộ ghi lại, không đưa ra ngoài.
        if (!x.status) stats.lastError = x.error;
        done(fail(x.status ?? 503, x.status ? x.error : "Bộ quét gặp lỗi, vui lòng thử lại"));
      };
      w.on("message", received);
      w.once("error", broken);
      w.once("exit", broken);
      try {
        w.postMessage(message, message.data ? Array.from(message.data.columns.values(), (col) => col.buffer) : []);
      } catch {
        broken();
      }
    });
  }
  function spawn() {
    const w = new Worker(new URL("./worker.js", import.meta.url), { resourceLimits: { maxOldGenerationSizeMb: 256 } });
    w.unref();
    w.on("error", () => retire(w));
    w.on("message", (x) => {
      if (x.savedMb != null) stats.fileMb = x.savedMb;
      if (x.note) stats.lastError = x.note;
    });
    return w;
  }
  /** Danh mục mã và sàn lúc dựng: đổi thì bản lưu chỉ dùng tạm trong lúc dựng lại. */
  async function universeKey() {
    const tickers = (await store.getKv("scanner:universe").catch(() => null))?.value?.tickers ?? [];
    return createHash("sha256").update(tickers.map((u) => u.ticker + ":" + u.exchange).join()).digest("hex").slice(0, 16);
  }
  /** Mở kho đã lưu trên đĩa. Không có hoặc không đọc được thì trả false, nơi gọi dựng lại như thường. */
  async function open() {
    const started = now(),
      w = spawn();
    try {
      const meta = await ask(w, { open: dir });
      if (!meta || closed) throw fail(503, "Chưa có kho đã lưu");
      rememberSettled(meta.audit?.zero, meta.day);
      const stale = !settledSnapshot(meta, now()) || meta.universe !== (await universeKey());
      if (closed) throw fail(503, "Bộ quét đã dừng");
      live = { worker: w, asOf: meta.day, target: meta.target, audit: meta.audit, id: `${meta.day}-d${++stats.loads}`, stale };
      stats.loadMs = now() - started;
      stats.stages = null;
      stats.source = "disk";
      return true;
    } catch {
      w.terminate();
      return false;
    }
  }
  /** Dựng bản mới bên cạnh bản đang chạy rồi mới thay: trong lúc nạp, người dùng vẫn quét được trên phiên trước. */
  async function build(target) {
    const started = now();
    const raw = await load({ store, corporateActions, taSeries, historyDays: 1250, asOf: force ? target : undefined, yieldEvery: 1 });
    raw.moved ??= await loadMovedSymbols(store);
    const loaded = now();
    const recovered = recovery ? await recoverMarket(raw, target, recovery) : raw;
    const data = await pack(recovered, target),
      packed = now();
    if (closed) throw fail(503, "Bộ quét đã dừng");
    const next = spawn();
    const save = dir && { dir, meta: { day: data.day, target, builtAt: now(), universe: await universeKey(), audit: recovered.audit } };
    try {
      await ask(next, { data, day: data.day, save });
    } catch (e) {
      next.terminate();
      throw e;
    }
    if (closed) {
      next.terminate();
      throw fail(503, "Bộ quét đã dừng");
    }
    const old = live?.worker;
    cache.clear();
    live = { worker: next, asOf: data.day, target, audit: recovered.audit, id: `${data.day}-${++stats.loads}` };
    // Bản cũ có thể đang trả lời một lượt: chỉ đóng khi hàng đợi hiện tại đã xong.
    if (old) queue.finally(() => old.terminate());
    force = false;
    stats.loadMs = now() - started;
    stats.source = "build";
    stats.stages = { pricesMs: loaded - started, recoveryMs: packed - loaded, workerMs: now() - packed, viaTaSeries: raw.viaTaSeries ?? 0 };
  }
  function reload(target) {
    if (!loading) {
      nextTry = now() + RETRY_MS;
      tried = target;
      loading = build(target)
        .catch((e) => {
          stats.lastError = e.message;
          throw e.statusCode ? e : fail(503, "Chưa tải được dữ liệu giá, vui lòng thử lại sau ít phút");
        })
        .finally(() => (loading = null));
      loading.catch(() => {});
    }
    return loading;
  }
  /** `fresh`: việc theo dõi cuối ngày cần đúng phiên đích; người dùng thì dùng được bản phiên trước trong lúc chờ. */
  async function ready(fresh) {
    if (closed) throw fail(503, "Bộ quét đã dừng");
    const today = day();
    if (!live && dir) await open();
    if (live && live.asOf === today && !force && !live.stale) return live;
    if (!live) {
      if (now() < nextTry && stats.lastError && !loading && !fresh) throw fail(503, "Chưa tải được dữ liệu giá, vui lòng thử lại sau ít phút");
      await reload(today);
      if (!live) throw fail(503, "Bộ quét chưa sẵn sàng");
    } else if (fresh) await reload(today);
    else if (tried !== today || now() >= nextTry) reload(today);
    return live;
  }
  async function run(q, fresh) {
    const current = await ready(fresh);
    touch();
    const key = JSON.stringify(q);
    if (cache.has(key)) return { ...cache.get(key), target: day() };
    const result = await ask(current.worker, { q }),
      audit = current.audit;
    if (audit)
      result.recovery = {
        added: audit.added.length,
        zero: audit.zero.length,
        unconfirmed: audit.unconfirmed.length,
        unavailable: audit.unavailable.length,
      };
    result.target = day();
    result.snapshotId = current.id;
    if (live === current) {
      if (cache.size >= 12) cache.delete(cache.keys().next().value);
      cache.set(key, result);
    }
    return result;
  }
  /** Một lượt trên đúng worker `current`, xếp sau các lượt đang chờ. Kho vừa bị thay thì báo STALE để làm lại từ đầu. */
  function onWorker(current, q) {
    const job = queue.then(() => {
      if (live !== current) throw Object.assign(new Error("STALE"), { stale: true });
      return ask(current.worker, { q });
    });
    queue = job.catch(() => {});
    return job;
  }
  async function nextInputs(asOf, session) {
    const universe = (await store.getKv("scanner:universe"))?.value?.tickers ?? [];
    const symbols = universe.map((u) => u.ticker);
    await corporateActions?.prefetch?.(symbols).catch(() => {});
    const actions = new Map(), rights = new Set(), rightsUnknown = new Set();
    for (const symbol of symbols) {
      const events = await corporateActions?.get(symbol).catch(() => null);
      if (events?.covered) actions.set(symbol, events.events);
      const book = nextSources.rights?.(symbol);
      if (!book) rightsUnknown.add(symbol);
      else if (book.events.some((e) => e.cat === "RIGHTS" && e.ex > asOf && e.ex <= session)) rights.add(symbol);
    }
    const daily = new Map((await store.getMarketDailyByDate(asOf)).map((r) => [r.symbol, { close: r.close, value: r.value, volume: r.volume }]));
    return { symbols, ctx: { asOf, session, actions, rights, rightsUnknown, daily } };
  }
  async function computeNext(current, session, stored) {
    const { symbols, ctx } = await nextInputs(current.asOf, session);
    // Chỉ ĐỌC kho trần/sàn (syncPriceLimits 08:45 ghi): dòng đúng phiên kế mới được coi là số chính thức.
    ctx.limits = new Map((stored?.rows ?? []).filter((r) => r.date === session).map((r) => [r.symbol, r]));
    const rows = [], controls = [], skipped = {};
    let scanned = 0;
    for (let i = 0; i < symbols.length; i += NEXT_BATCH) {
      const part = await onWorker(current, { tomorrow: { ctx, symbols: symbols.slice(i, i + NEXT_BATCH) } });
      rows.push(...part.rows);
      controls.push(...part.controls);
      scanned += part.scanned;
      for (const [k, n] of Object.entries(part.skipped)) skipped[k] = (skipped[k] ?? 0) + n;
    }
    const shown = preferSpecific(rows).sort((a, b) => b.p - a.p || (b.value20 ?? 0) - (a.value20 ?? 0) || a.symbol.localeCompare(b.symbol));
    return { version: NEXT_VERSION, rules: version, asOf: current.asOf, session, scanned, skipped, rows: shown, raw: rows, controls, track: null };
  }
  /** PF-02. `fresh`: việc cuối ngày cần đúng phiên đích. Nhớ theo (kho, phiên kế, trần/sàn chính thức, đợt sự kiện quyền). */
  async function tomorrow({ fresh = false, retried = false } = {}) {
    if (features.finderNext !== true) throw fail(404, "Diễn tập phiên mai chưa bật");
    const current = await ready(fresh);
    touch();
    const session = nextSession(current.asOf);
    const stored = (await store.getPriceLimits?.(session).catch(() => null)) ?? null;
    const key = [current.id, session, stored?.updatedAt ?? "", nextSources.version?.() ?? ""].join("|");
    if (next?.key !== key) {
      computing++;
      const promise = computeNext(current, session, stored).finally(() => computing--);
      next = { key, promise };
      promise.catch(() => next?.promise === promise && (next = null));
    }
    try {
      return await next.promise;
    } catch (e) {
      if (e.stale && !retried) return tomorrow({ fresh, retried: true });
      throw e.statusCode ? e : fail(503, "Chưa diễn tập được phiên kế, vui lòng thử lại");
    }
  }
  /** Chạy lại luật trên giá thật để chấm sổ. */
  async function detectSession(session, items) {
    const current = await ready(false);
    touch();
    return onWorker(current, { grade: { session, items } });
  }
  function permitted(q) {
    return !(
      ((q.mode === "advanced" || q.proOptions) && features.finderAdvanced === false) ||
      (q.where === "history" && features.finderHistory === false)
    );
  }
  function scan(raw, options) {
    const q = validate(raw);
    if (!permitted(q)) throw fail(403, "Chế độ đã tắt");
    return enqueue(q, options);
  }
  function catalog(scope, options) {
    const q = validate({
      window: 63,
      preset: "vcp",
      where: "now",
      mode: "original",
      min: 0,
      logic: "all",
      filters: [],
      scope,
    });
    return enqueue({ catalog: true, scope: q.scope }, options);
  }
  /** Truy vấn giống nhau dùng chung một lượt; mỗi tài khoản tối đa 2 lượt chờ; việc nền không chiếm chỗ của người dùng. */
  function enqueue(q, { user = null, signal = null, system = false } = {}) {
    const key = JSON.stringify(q);
    if (inflight.has(key) && !system) return inflight.get(key);
    const mine = busy.get(user) ?? 0;
    if (!system && (waiting >= 4 || (user && mine >= 2))) {
      stats.rejected++;
      throw fail(429, user && mine >= 2 ? "Bạn đang có 2 lượt quét chưa xong" : "Hàng đợi đầy, vui lòng thử lại");
    }
    waiting++;
    if (user) busy.set(user, mine + 1);
    const task = queue
      .then(() => {
        if (signal?.aborted) throw fail(499, "Đã hủy lượt quét");
        return run(q, system);
      })
      .finally(() => {
        waiting--;
        if (inflight.get(key) === task) inflight.delete(key);
        if (user) busy.get(user) > 1 ? busy.set(user, busy.get(user) - 1) : busy.delete(user);
      });
    // Lượt có thể bị hủy thì không cho người khác dùng chung.
    if (!system && !signal) inflight.set(key, task);
    queue = task.catch(() => {});
    return task;
  }
  const read = async (key) => (await store.getKv(key))?.value ?? [];
  // Serialize per-owner updates to avoid overwriting edits while a watch scan runs.
  const pending = new Map();
  function update(key, fn) {
    const work = (pending.get(key) ?? Promise.resolve())
      .catch(() => {})
      .then(async () => {
        const rows = await fn(await read(key));
        await store.setKv(key, rows);
        return rows;
      });
    pending.set(key, work);
    return work.finally(() => {
      if (pending.get(key) === work) pending.delete(key);
    });
  }
  function save(user, body) {
    const key = prefix + user;
    return update(key, (rows) => {
      if (body?.remove && typeof body.remove === "string") return rows.filter((x) => x.id !== body.remove);
      if (typeof body?.toggle === "string") {
        const item = rows.find((r) => r.id === body.toggle);
        if (!item || typeof body.enabled !== "boolean") throw fail(400, "Mẫu không hợp lệ");
        if (
          body.enabled &&
          (!permitted(item.query) || features.finderWatch === false || item.query.where !== "now")
        )
          throw fail(403, "Chế độ theo dõi đã tắt");
        return rows.map((r) => (r.id === item.id ? { ...r, watch: body.enabled } : r));
      }
      if (rows.length >= 20) throw fail(409, "Tối đa 20 mẫu mỗi tài khoản");
      if (typeof body?.name !== "string" || !body.name.trim() || body.name.length > 60)
        throw fail(400, "Tên mẫu từ 1 đến 60 ký tự");
      const q = validate(body.query);
      if (!permitted(q)) throw fail(403, "Chế độ đã tắt");
      if (q.symbol && !q.to && body.freeze === true) q.to = day();
      return [
        {
          id: randomUUID(),
          name: body.name.trim(),
          query: q,
          watch: features.finderWatch !== false && body.watch === true && q.where === "now",
        },
        ...rows,
      ];
    });
  }
  let refreshing;
  /** `final`: lượt cuối ngày — chốt phiên dù còn mã chưa có nến, kèm số mã thiếu. */
  function refresh({ final = false } = {}) {
    if (features.finderWatch === false) return Promise.resolve({ updated: 0 });
    if (!refreshing)
      refreshing = refreshOnce(final).finally(() => {
        refreshing = undefined;
      });
    return refreshing;
  }
  async function refreshOnce(final) {
    let waitingFor = 0,
      updated = 0,
      failed = 0;
    const keys = store.finderKeys ? await store.finderKeys() : await store.listKv(prefix);
    for (const key of keys) {
      let items = [];
      try {
        items = await read(key);
      } catch {
        failed++;
        continue;
      }
      for (const item of items) {
        if (!item.watch || !permitted(item.query) || item.asOf === day()) continue;
        try {
          const result = await scan(item.query, { system: true });
          if (result.asOf !== day()) throw fail(503, "Phiên mới chưa về kho");
          const latest = new Map(result.all),
            baseline = !Array.isArray(item.matches) || (item.baseline === true && item.attempt === result.asOf),
            before = new Map(item.matches),
            covered = new Set(result.covered),
            events = [];
          // Lượt đầu chỉ lập mốc: mã khớp sẵn từ trước không phải tin mới.
          if (!baseline)
            for (const [symbol, v] of latest) {
              const prev = before.get(symbol);
              if (prev == null || Math.abs(prev - v) >= 1)
                events.push({
                  symbol,
                  type: prev == null ? "NEW_MATCH" : v > prev ? "MATCH_IMPROVED" : "MATCH_WEAKENED",
                });
            }
          for (const [symbol, score] of before) {
            if (!covered.has(symbol)) latest.set(symbol, score);
            else if (!latest.has(symbol)) events.push({ symbol, type: "NO_LONGER_MATCHED" });
          }
          // Chỉ chờ mã có trong kho và trễ đúng phiên này. Mã ngoài kho hay thiếu lịch sử thì chờ bao lâu cũng vậy.
          const pending = result.pending.length;
          if (!covered.size && !pending && !result.unsupported?.length) throw fail(503, "Thiếu dữ liệu quét lại");
          const merged = new Map(
            (item.attempt === result.asOf ? (item.events ?? []) : []).map((e) => [e.symbol, e]),
          );
          for (const event of events) merged.set(event.symbol, event);
          const done = !pending || final;
          await update(key, (rows) =>
            rows.map((r) =>
              !r.watch || r.id !== item.id
                ? r
                : {
                    ...r,
                    attempt: result.asOf,
                    sourceEnd: result.sourceEnd,
                    pending,
                    baseline,
                    asOf: done ? result.asOf : r.asOf,
                    matches: [...latest],
                    events: [...merged.values()].slice(0, 100),
                  },
            ),
          );
          if (done) updated++;
          else waitingFor++;
        } catch (e) {
          stats.lastError = e.message;
          failed++;
        }
      }
    }
    // Dựng sẵn kho của phiên mới dù chưa ai theo dõi mẫu nào: người quét đầu tiên không phải chờ.
    if (dir && !failed && (live?.asOf !== day() || live.stale)) await ready(true).then(touch, () => {});
    // Lượt sau nạp lại thẳng từ kho (bỏ qua memo) để nhận nến về muộn.
    if (waitingFor || failed) force = true;
    if (failed) throw fail(503, `${failed} mẫu chưa được cập nhật`);
    return { updated, pending: waitingFor };
  }
  return {
    scan,
    catalog,
    tomorrow,
    detectSession,
    save,
    saved: (user) => read(prefix + user),
    refresh,
    close() {
      closed = true;
      clearTimeout(idle);
      retire(live?.worker);
    },
    status: () => ({
      version,
      asOf: live?.asOf ?? null,
      target: day(),
      waiting,
      templates,
      health: { ready: !!live, loading: !!loading, loads: stats.loads, loadMs: stats.loadMs, source: stats.source, stages: stats.stages, fileMb: stats.fileMb, timeouts: stats.timeouts, rejected: stats.rejected },
    }),
  };
}
