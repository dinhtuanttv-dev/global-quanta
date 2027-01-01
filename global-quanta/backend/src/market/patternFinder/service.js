import { recoverMarket, fetchDaily } from "./recovery.js";
export const finderSchedule = [
  { name: "refreshFinder", at: "16:35", tradingDayOnly: true },
  { name: "retryFinder", at: "17:20", tradingDayOnly: true },
];
import { Worker } from "node:worker_threads";
import { pack } from "./transfer.js";
import { randomUUID } from "node:crypto";
import { lastCompletedSessionDate } from "../calendar.js";
import { loadAdjustedUniverse } from "../universeSeries.js";
import { validate, templates, version } from "./engine.js";
const prefix = "pf1:saved:";
const fail = (status, message) => Object.assign(new Error(message), { statusCode: status });
export function createFinder({
  store,
  corporateActions,
  features = {},
  load = loadAdjustedUniverse,
  day = lastCompletedSessionDate,
  recovery = load === loadAdjustedUniverse ? fetchDaily : null,
}) {
  let audit,
    worker,
    stamp,
    until = 0,
    queue = Promise.resolve(),
    waiting = 0,
    closed = false;
  const cache = new Map();
  function close() {
    worker?.terminate();
    worker = null;
    cache.clear();
  }
  function ask(message) {
    const w = worker;
    return new Promise((resolve, reject) => {
      const done = (err, v) => {
        clearTimeout(timer);
        w.off("message", received);
        w.off("error", broken);
        w.off("exit", broken);
        err ? reject(err) : resolve(v);
      };
      const broken = () => {
        if (worker === w) close();
        done(fail(503, "Bộ quét chưa sẵn sàng"));
      };
      const timer = setTimeout(broken, 45000);
      const received = (x) => (x.error ? done(fail(message.data ? 503 : 422, x.error)) : done(null, x.result));
      w.once("message", received);
      w.once("error", broken);
      w.once("exit", broken);
      try {
        w.postMessage(message, message.data ? Array.from(message.data.columns.values(), (col) => col.buffer) : []);
      } catch {
        broken();
      }
    });
  }
  async function run(q) {
    if (closed) throw fail(503, "Bộ quét đã dừng");
    const today = day();
    if (!worker || stamp !== today || Date.now() >= until) {
      close();
      const raw = await load({
        store,
        corporateActions,
        historyDays: 1250,
        asOf: stamp === today ? today : undefined,
      });
      if (closed) throw fail(503, "Bộ quét đã dừng");
      const recovered = recovery ? await recoverMarket(raw, today, recovery) : raw;
      audit = recovered.audit;
      const data = await pack(recovered, today).catch((e) => {
        throw fail(503, e.message);
      });
      if (closed) throw fail(503, "Bộ quét đã dừng");
      worker = new Worker(new URL("./worker.js", import.meta.url));
      worker.unref();
      const current = worker;
      current.on("error", () => {
        if (worker === current) close();
      });
      try {
        await ask({ data, day: today });
      } catch (e) {
        close();
        throw e;
      }
      stamp = today;
      until = Date.now() + 30 * 60_000;
    }
    const key = JSON.stringify(q);
    if (cache.has(key)) return cache.get(key);
    const result = await ask({ q });
    if (audit)
      result.recovery = {
        added: audit.added.length,
        zero: audit.zero.length,
        unconfirmed: audit.unconfirmed.length,
        unavailable: audit.unavailable.length,
      };
    result.snapshotId = stamp + "-" + until;
    if (cache.size >= 12) cache.delete(cache.keys().next().value);
    cache.set(key, result);
    return result;
  }
  function permitted(q) {
    return !(
      ((q.mode === "advanced" || q.proOptions) && features.finderAdvanced === false) ||
      (q.where === "history" && features.finderHistory === false)
    );
  }
  function scan(raw) {
    const q = validate(raw);
    if (!permitted(q)) throw fail(403, "Chế độ đã tắt");
    return enqueue(q);
  }
  function catalog(scope) {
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
    return enqueue({ catalog: true, scope: q.scope });
  }
  function enqueue(q) {
    if (waiting >= 4) throw fail(429, "Hàng đợi đầy, vui lòng thử lại");
    waiting++;
    const task = queue.then(() => run(q)).finally(() => waiting--);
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
  function refresh() {
    if (features.finderWatch === false) return Promise.resolve({ updated: 0 });
    if (!refreshing)
      refreshing = refreshOnce().finally(() => {
        refreshing = undefined;
      });
    return refreshing;
  }
  async function refreshOnce() {
    let retry = false,
      updated = 0,
      failed = 0;
    const keys = store.finderKeys ? await store.finderKeys() : await store.listKv(prefix);
    for (const key of keys) {
      for (const item of await read(key)) {
        if (!item.watch || !permitted(item.query) || item.asOf === day()) continue;
        try {
          const result = await scan(item.query),
            latest = new Map(result.all),
            before = new Map(item.matches);
          const events = [];
          for (const [symbol, v] of latest) {
            const prev = before.get(symbol);
            if (prev == null || Math.abs(prev - v) >= 1)
              events.push({
                symbol,
                type: prev == null ? "NEW_MATCH" : v > prev ? "MATCH_IMPROVED" : "MATCH_WEAKENED",
              });
          }
          const covered = new Set(result.covered);
          for (const [symbol, score] of before) {
            if (!covered.has(symbol)) latest.set(symbol, score);
            else if (!latest.has(symbol)) events.push({ symbol, type: "NO_LONGER_MATCHED" });
          }
          const pending = [
            ...new Set([
              ...result.pending,
              ...[...before.keys()].filter((s) => !covered.has(s)),
              ...(item.query.scope ?? []).filter((s) => s !== item.query.symbol && !covered.has(s)),
            ]),
          ];
          if (!covered.size && !pending.length) throw fail(503, "Thiếu dữ liệu quét lại");
          const merged = new Map(
            (item.attempt === result.asOf ? (item.events ?? []) : []).map((e) => [e.symbol, e]),
          );
          for (const event of events) merged.set(event.symbol, event);
          await update(key, (rows) =>
            rows.map((r) =>
              !r.watch || r.id !== item.id
                ? r
                : {
                    ...r,
                    attempt: result.asOf,
                    sourceEnd: result.sourceEnd,
                    pending: pending.length,
                    asOf: pending.length ? r.asOf : result.asOf,
                    matches: [...latest],
                    events: [...merged.values()].slice(0, 100),
                  },
            ),
          );
          if (pending.length) retry = true;
          else updated++;
        } catch {
          failed++;
        }
      }
    }
    if (retry || failed) until = 0;
    if (failed) throw fail(503, "Một số mẫu chưa được cập nhật");
    return { updated };
  }
  return {
    scan,
    catalog,
    save,
    saved: (user) => read(prefix + user),
    refresh,
    close() {
      closed = true;
      close();
    },
    status: () => ({ version, asOf: stamp ?? null, target: day(), waiting, templates }),
  };
}
