// PF-02 — sổ "Diễn tập phiên mai": mỗi phiên ghi một lần, không sửa dự báo đã ghi; kết quả chấm nằm ở trường riêng. Khoá local: = chỉ trên Volume.
import fs from "node:fs";
import { tickSize } from "../elite/executionVN.js";
import { MIN_P } from "./rehearsal.js";

export const LEDGER_PREFIX = "local:pf-next:";
export const MIN_FREE_BYTES = 40 * 1024 * 1024;
const CONTROLS = 20;
const freeBytes = () => {
  try { const s = fs.statfsSync(process.env.LOCAL_STORE_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || "."); return s.bavail * s.bsize; }
  catch { return Infinity; }
};
const keyOf = (session) => LEDGER_PREFIX + session.slice(0, 7);

export function createNextLedger({ store, free = freeBytes, now = () => new Date().toISOString() }) {
  /** "Chưa có" khác "đọc lỗi": khoá có trong kho mà đọc ra rỗng thì dừng, không ghi đè cả tháng. */
  async function month(key) {
    const value = (await store.getKv(key))?.value;
    if (value) return value;
    if ((await store.listKv(key)).includes(key)) throw new Error("Không đọc được sổ diễn tập " + key);
    return { sessions: {} };
  }
  // Chỉ ghi khi sổ thật sự bền: kho cục bộ có đĩa và còn đủ chỗ.
  const guard = () => (!store.localFirst ? "NOT_LOCAL" : store.localInfo?.().local?.disk === false ? "NO_DISK" : free() < MIN_FREE_BYTES ? "DISK_LOW" : null);

  async function record(result) {
    const blocked = guard();
    if (blocked) return { skipped: blocked };
    const key = keyOf(result.session), doc = await month(key);
    if (doc.sessions[result.session]) return { skipped: "RECORDED" };
    const rows = result.raw.filter((r) => r.kind === "NEW" && r.p >= MIN_P)
      .map(({ symbol, exchange, rule, ref, refBasis, p, runs }) => ({ symbol, exchange, rule, ref, refBasis, p, runs }));
    const controls = [...result.controls].sort((a, b) => b.rules.length - a.rules.length || b.vol - a.vol || a.symbol.localeCompare(b.symbol)).slice(0, CONTROLS);
    doc.sessions[result.session] = { asOf: result.asOf, version: result.version, rules: result.rules, at: now(), rows, controls };
    await store.setKv(key, doc);
    return { recorded: rows.length, controls: controls.length };
  }

  /**
   * Chấm phiên đã ghi, khi dữ liệu của chính phiên đó đã về. `detectOn(items)` chạy lại luật trên giá thật, trả Map "mã|luật" -> đạt hay không.
   * Loại khỏi phép chấm (đếm riêng): không khớp lệnh, tham chiếu thật lệch quá một bước giá so với tham chiếu đã dùng.
   */
  async function grade(session, { daily, detectOn }) {
    const blocked = guard();
    if (blocked) return { skipped: blocked };
    const key = keyOf(session), doc = await month(key), entry = doc.sessions[session];
    if (!entry) return { skipped: "NOT_RECORDED" };
    if (entry.graded) return { skipped: "GRADED" };
    const excluded = {}, items = [];
    for (const row of entry.rows) {
      const day = daily.get(row.symbol);
      const why = !day || !(day.close > 0) || !(day.volume > 0) ? "NO_TRADE"
        : day.refPrice > 0 && Math.abs(day.refPrice - row.ref) > tickSize(row.ref, row.exchange) ? "REF_MOVED" : null;
      if (why) excluded[why] = (excluded[why] ?? 0) + 1;
      else items.push({ ...row, close: day.close });
    }
    const controlItems = entry.controls.flatMap((c) => c.rules.map((rule) => ({ symbol: c.symbol, rule })));
    const hit = await detectOn([...items, ...controlItems].map(({ symbol, rule }) => ({ symbol, rule })));
    const done = (x) => hit.get(`${x.symbol}|${x.rule}`);
    entry.graded = {
      at: now(),
      excluded,
      rows: items.filter((x) => done(x) !== undefined).map((x) => ({
        symbol: x.symbol, rule: x.rule, p: x.p, estimated: x.refBasis === "AVERAGE",
        appeared: done(x), inRange: x.runs.some((r) => x.close >= r.from && x.close <= r.to),
      })),
      controls: controlItems.filter((x) => done(x) !== undefined).map((x) => ({ ...x, appeared: done(x) })),
    };
    await store.setKv(key, doc);
    return { graded: entry.graded.rows.length };
  }

  /** Phiên đã ghi mà chưa chấm, cũ hơn hoặc bằng asOf. Xem tháng này và tháng trước. */
  async function pending(asOf) {
    const prev = new Date(Date.parse(asOf.slice(0, 7) + "-01") - 86_400_000).toISOString().slice(0, 7);
    const out = [];
    for (const ym of [prev, asOf.slice(0, 7)]) {
      const doc = await month(LEDGER_PREFIX + ym);
      out.push(...Object.entries(doc.sessions).filter(([s, e]) => s <= asOf && !e.graded).map(([s]) => s));
    }
    return out.sort();
  }

  return { record, grade, pending };
}
