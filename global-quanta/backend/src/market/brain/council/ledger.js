// Bộ não AI Thần đèn — Hội đồng phương pháp, M5: sổ chấm (FEATURE_BRAIN_COUNCIL). Không gọi AI.
// Mỗi lần bảng Hội đồng của một mã được dựng theo lịch, sổ ghi MỘT dòng / (phiên, mã): trạng thái từng phương pháp, phần đếm khung tuần,
// giá đóng cửa của mã và VN-Index phiên đó. Sau 5 và 20 phiên chấm: lợi suất, lợi suất vượt VN-Index, và với từng phương pháp có hướng
// thì "đúng hướng" / "sai hướng". Ghi CẢ ca sai, không chọn lọc. Tóm tắt theo phương pháp × trạng thái và theo nhóm đồng thuận khung tuần
// (≥ 3 phương pháp lên và 0 xuống; ≥ 3 xuống và 0 lên; mâu thuẫn; còn lại) — đúng các nhóm mà prereg COUNCIL-r1 (bản nháp) sẽ kiểm.
// Đây là MÔ TẢ, không phải kiểm định: kiểm định là COUNCIL-r1 chạy một lần trên dữ liệu cũ, sau khi prereg được khoá băm.
import { forward } from "../briefLedger.js";
import { METHODS, STATE_VI, dirOf, voting } from "./methods.js";

export const COUNCIL_LEDGER = "_state/council-ledger.json";
export const LEDGER_RULES = Object.freeze({ horizons: [5, 20], keep: 6000, consensusMin: 3 });

/** Nhóm đồng thuận khung tuần của một bảng (cùng định nghĩa với prereg COUNCIL-r1, bản nháp). */
export function consensusOf(counts, min = LEDGER_RULES.consensusMin) {
  const w = counts?.W;
  if (!w) return "khong-du";
  if (w.up && w.down) return "mau-thuan";
  if (w.up >= min && !w.down) return "dong-thuan-len";
  if (w.down >= min && !w.up) return "dong-thuan-xuong";
  return "khac";
}
export const CONSENSUS_VI = Object.freeze({ "dong-thuan-len": "≥ 3 phương pháp mô tả lên, 0 xuống", "dong-thuan-xuong": "≥ 3 phương pháp mô tả xuống, 0 lên",
  "mau-thuan": "mâu thuẫn", khac: "khác", "khong-du": "không đủ dữ liệu khung tuần" });

const r4 = (x) => Math.round(x * 1e4) / 1e4;

/**
 * deps: enabled(); getVault(); series(t) → { bars } (có VNINDEX); now. → { record(ticker, council), score(), summary() }.
 */
export function createCouncilLedger({ enabled = () => false, getVault, series = async () => ({ bars: [] }), now = Date.now, log = console, rules = LEDGER_RULES } = {}) {
  const on = () => { try { return enabled() === true; } catch { return false; } };
  const safe = async (f, ...a) => { try { return await f(...a); } catch (e) { log.warn?.(`[brain] sổ Hội đồng: ${e?.message}`); return null; } };
  const read = async () => (await getVault().readJson(COUNCIL_LEDGER, null)) ?? { entries: [] };
  const write = async (st) => { st.entries = st.entries.slice(-rules.keep); await getVault().writeJson(COUNCIL_LEDGER, st); };

  return {
    enabled: on,
    /** Ghi một bảng (mỗi phiên, mã một dòng). Phiên = ngày mới nhất trong các nhận định của bảng; chưa có giá phiên đó → bỏ. */
    async record(ticker, c) {
      if (!on() || !c?.asOf || !c.rows?.some((r) => r.state)) return null;
      const st = await read(), id = `${c.asOf}:${ticker}`;
      if (st.entries.some((e) => e.id === id)) return null;
      const px = (await safe(series, ticker))?.bars ?? [], vn = (await safe(series, "VNINDEX"))?.bars ?? [];
      const c0 = forward(px, c.asOf, 0);
      if (!c0) return null;
      const e = { id, date: c.asOf, ticker, close0: c0.c0, vn0: forward(vn, c.asOf, 0)?.c0 ?? null, version: c.version,
        states: Object.fromEntries(c.rows.filter((r) => r.state).map((r) => [r.method, r.state])), countsW: c.counts?.W ?? null,
        consensus: consensusOf(c.counts, rules.consensusMin), scores: {}, at: new Date(now()).toISOString() };
      st.entries.push(e);
      await write(st);
      return e;
    },
    /** Chấm các dòng đủ 5 / 20 phiên. Mỗi kỳ hạn chấm một lần. */
    async score() {
      if (!on()) return { scored: 0 };
      const st = await read(), cache = new Map();
      const bars = async (t) => { if (!cache.has(t)) cache.set(t, (await safe(series, t))?.bars ?? []); return cache.get(t); };
      let n = 0;
      for (const e of st.entries) for (const h of rules.horizons) {
        if (e.scores[h]) continue;
        const f = forward(await bars(e.ticker), e.date, h); if (!f) continue;
        const v = forward(await bars("VNINDEX"), e.date, h);
        const ret = f.ch / f.c0 - 1, vret = v ? v.ch / v.c0 - 1 : null;
        e.scores[h] = { dateH: f.dateH, ret: r4(ret), excess: vret == null ? null : r4(ret - vret) };
        n++;
      }
      if (n) await write(st);
      return { scored: n };
    },
    /** Tóm tắt MÔ TẢ: theo phương pháp × trạng thái (đúng / sai hướng) và theo nhóm đồng thuận (vượt VN-Index trung bình). */
    async summary() {
      const st = await read();
      const byMethod = METHODS.filter(voting).map((m) => {
        const groups = {};
        for (const e of st.entries) {
          const s = e.states?.[m.id]; if (!s) continue;
          const g = groups[s] ?? (groups[s] = { state: s, stateVi: STATE_VI[s], n: 0, h: {} }); g.n++;
          for (const h of rules.horizons) {
            const x = e.scores?.[h]; if (!x || x.excess == null) continue;
            const k = g.h[h] ?? (g.h[h] = { scored: 0, rightWay: 0, wrongWay: 0, sumExcess: 0 });
            k.scored++; k.sumExcess += x.excess;
            const d = dirOf(s); if (d && Math.sign(x.excess) === d) k.rightWay++; else if (d && Math.sign(x.excess) === -d) k.wrongWay++;
          }
        }
        return { method: m.id, labelVi: m.labelVi, evidence: m.evidence.status, groups: Object.values(groups).map((g) => ({ ...g,
          h: Object.fromEntries(Object.entries(g.h).map(([h, k]) => [h, { scored: k.scored, rightWay: k.rightWay, wrongWay: k.wrongWay, meanExcess: k.scored ? r4(k.sumExcess / k.scored) : null }])) })) };
      });
      const byConsensus = {};
      for (const e of st.entries) {
        const g = byConsensus[e.consensus] ?? (byConsensus[e.consensus] = { consensus: e.consensus, labelVi: CONSENSUS_VI[e.consensus], n: 0, h: {} }); g.n++;
        for (const h of rules.horizons) { const x = e.scores?.[h]; if (!x || x.excess == null) continue; const k = g.h[h] ?? (g.h[h] = { scored: 0, sum: 0 }); k.scored++; k.sum += x.excess; }
      }
      return { label: "Mô tả, không phải kiểm định. Gồm cả ca sai.", entries: st.entries.length, byMethod,
        byConsensus: Object.values(byConsensus).map((g) => ({ consensus: g.consensus, labelVi: g.labelVi, n: g.n,
          h: Object.fromEntries(Object.entries(g.h).map(([h, k]) => [h, { scored: k.scored, meanExcess: r4(k.sum / k.scored) }])) })) };
    },
  };
}
