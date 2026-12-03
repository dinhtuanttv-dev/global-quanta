// Elliott Pro v4 · EW6 (03/12/2026) — ẢNH CHỤP cách đếm ew-v4.2 hằng ngày + SỔ KỊCH BẢN `ew-v4` (thời gian thực, không nhìn trước).
//   Mỗi phiên sau đóng cửa (job elliottV4Ledger, 16:15): với VNINDEX + các mã thanh khoản nhất của universe Siêu Quét (tối đa V4_MAX_SYMBOLS),
//   dựng mô hình v4 trên lịch sử dài (elliottHistory, cùng nguồn trang duyệt nhãn), lưu ảnh chụp gọn (id = mã|ngày) và:
//     - ghi kịch bản MỚI của sóng đang chạy ở bậc Tuần nhỏ nhất (mục tiêu Fibonacci 1 + mức vô hiệu), loggedAt = ngày dữ liệu;
//     - chấm các kịch bản đang mở CHỈ bằng nến SAU ngày ghi sổ.
//   Cổng (đặt trước, EW6_PREREG): ≥ 60 kịch bản đã kết thúc và tỉ lệ đạt MT1 trước vô hiệu ≥ 75,1% (MT1 của sổ ew-scn-1.0).
//   Hai bảng chỉ ở kho cục bộ (Railway Volume): market_elliott_v4_snapshots, market_elliott_v4_ledger. Sổ ew-scn-1.0 không đổi.
import { liveStability, snapshotFromDaily, scoreV4Ledger, v4OutcomeOf, v4ScenarioOf, EW6_PREREG, V4_LEDGER_VERSION } from "../vendor/quantCore.mjs";

export const V4_SNAP_TABLE = "market_elliott_v4_snapshots";
export const V4_LEDGER_TABLE = "market_elliott_v4_ledger";
export const V4_KV_LAST = "elliott:v4:lastRun";
export const V4_MAX_SYMBOLS = 30;

const toCandles = (bars) => bars.filter((b) => b.close > 0).map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume ?? 0 }));
const fromRows = (rows) => rows.map(([date, open, high, low, close, volume]) => ({ date, open, high, low, close, volume }));

export function createElliottV4Ledger({ store, history, log = console, maxSymbols = V4_MAX_SYMBOLS }) {
  async function universe() {
    const u = (await store.getKv("scanner:universe").catch(() => null))?.value?.tickers ?? [];
    return ["VNINDEX", ...u.map((t) => t.ticker).filter((t) => t && t !== "VNINDEX")].slice(0, maxSymbols);
  }

  async function updateSymbol(symbol) {
    const h = await history.get({ symbol, tf: "D" });
    const bars = fromRows(h.rows ?? []);
    if (bars.length < 120) return { symbol, skipped: "thiếu nến" };
    const snap = snapshotFromDaily(symbol, toCandles(bars));
    if (!snap) return { symbol, skipped: "không dựng được cây" };
    await store.upsertRows(V4_SNAP_TABLE, [{ id: `${symbol}|${snap.asOf}`, symbol, doc: snap }], "id");
    const rows = [];
    const sc = v4ScenarioOf(snap);
    // T-003 #1: lịch sử cũ (stale, Gateway giữ bản đã lưu khi tải lỗi) -> vẫn chụp + chấm, nhưng KHÔNG mở kịch bản mới trên dữ liệu cũ.
    const fresh = !h.stale;
    if (sc && fresh && !(await store.selectRows(V4_LEDGER_TABLE, { eq: { id: sc.id }, limit: 1 }))[0]) {
      rows.push({ id: sc.id, symbol, doc: { scenario: sc, loggedAt: sc.loggedAt, version: V4_LEDGER_VERSION, outcome: null, closedAt: null, updatedAt: snap.asOf } });
    }
    const open = (await store.selectRows(V4_LEDGER_TABLE, { eq: { symbol } })).filter((r) => r.doc && !r.doc.outcome);
    for (const r of open) {
      const o = v4OutcomeOf(r.doc.scenario, bars);
      if (o.outcome) rows.push({ ...r, doc: { ...r.doc, outcome: o.outcome, closedAt: o.at, updatedAt: snap.asOf, ...(o.adj ? { adj: o.adj } : {}) } });
    }
    if (rows.length) await store.upsertRows(V4_LEDGER_TABLE, rows, "id");
    return { symbol, asOf: snap.asOf, logged: sc && fresh ? 1 : 0, stale: !fresh, closed: rows.filter((r) => r.doc.outcome).length };
  }

  async function run() {
    const syms = await universe();
    let ok = 0, failed = 0, closed = 0;
    for (const s of syms) { // tuần tự: mỗi mã ~0,1 giây CPU, tránh dồn bộ nhớ (Gateway 489 MB)
      try { const r = await updateSymbol(s); if (!r.skipped) ok++; closed += r.closed ?? 0; }
      catch (e) { failed++; log.warn?.(`[elliott-v4] ${s}: ${e.message}`); }
    }
    const res = { at: new Date().toISOString(), symbols: syms.length, ok, failed, closed, version: V4_LEDGER_VERSION };
    await store.setKv(V4_KV_LAST, res).catch(() => {});
    return res;
  }

  async function snapshots(symbol, limit = 60) {
    const rows = (await store.selectRows(V4_SNAP_TABLE, { eq: { symbol } })).map((r) => r.doc).filter(Boolean).sort((a, b) => (a.asOf < b.asOf ? -1 : 1));
    return { symbol, stability: liveStability(rows), rows: rows.slice(-Math.max(1, Math.min(250, Number(limit) || 60))) };
  }

  async function summary() {
    const docs = (await store.selectRows(V4_LEDGER_TABLE, {})).map((r) => r.doc).filter(Boolean);
    const snaps = (await store.selectRows(V4_SNAP_TABLE, { eq: { symbol: "VNINDEX" } })).map((r) => r.doc).filter(Boolean);
    const firstLogged = docs.reduce((m, d) => (!m || d.loggedAt < m ? d.loggedAt : m), null);
    const last = (await store.getKv(V4_KV_LAST).catch(() => null))?.value ?? null;
    return { ...scoreV4Ledger(docs), prereg: EW6_PREREG, version: V4_LEDGER_VERSION, firstLogged, lastRun: last, vnindexStability: liveStability(snaps),
      open: docs.filter((d) => !d.outcome).sort((a, b) => (a.loggedAt < b.loggedAt ? 1 : -1)).slice(0, 20).map((d) => d.scenario) };
  }

  return { run, updateSymbol, snapshots, summary };
}
