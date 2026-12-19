// Dữ liệu giả cho kiểm thử mục Áp lực (T-065). Không dùng ở mã chạy thật.
import type { PressureDetail, PressureResponse, PressureSession, PressureSlot, SlotState } from "./pressureModel";

export const LABELS_HOSE = ["ATO", "09:15", "09:30", "09:45", "10:00", "10:15", "10:30", "10:45", "11:00", "11:15", "13:00", "13:15", "13:30", "13:45", "14:00", "14:15", "ATC"];

export function fixtureSessions(n = 60, { mismatchAt = -1 } = {}): PressureSession[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(2026, 8, 1) + i * 86_400_000).toISOString().slice(0, 10);
    const r = Math.sin(i / 4) * 0.2;
    return { date: d, exchange: "HOSE", method: i >= n - 8 ? "LEE_READY" : "BVC", ratio: i === mismatchAt ? null : Math.round(r * 1000) / 1000,
      recon: i === mismatchAt ? "MISMATCH" : "OK", reconRatio: i === mismatchAt ? 0.021 : 0.003, absorb: i % 11 === 0, buyPress: 1, sellPress: 0, locked: false };
  });
}

export function fixtureDetail(date: string, { locked = false, exchange = "HOSE" } = {}): PressureDetail {
  const states: SlotState[] = ["AUCTION", "NEUTRAL", "NEUTRAL", "NEUTRAL", "ABSORB_SELL", "ABSORB_SELL", "NEUTRAL", "NEUTRAL", "NEUTRAL", "NEUTRAL", "NEUTRAL", "NEUTRAL", "SELL_PRESS", "SELL_PRESS", "NEUTRAL", "NEUTRAL", "AUCTION"];
  const ratios = [null, -0.03, 0.05, -0.02, -0.3, -0.28, -0.06, -0.04, 0.02, 0.03, 0.04, -0.08, -0.35, -0.32, -0.15, -0.12, null];
  const vols = [310, 425, 311, 245, 237, 286, 270, 213, 196, 180, 188, 213, 335, 368, 319, 270, 832].map((v) => v * 1000);
  const slots: (PressureSlot | null)[] = LABELS_HOSE.map((label, i) => {
    const lockedSlot = locked && i >= 12 && i < 16;
    return { slot: i, label, phase: i === 0 ? "ATO" : i === 16 ? "ATC" : "LO", volume: vols[i], delta: ratios[i] === null || lockedSlot ? null : Math.round(ratios[i]! * vols[i]),
      ratio: lockedSlot ? null : ratios[i], retTicks: 0, state: lockedSlot ? "UNKNOWN" : states[i], zEffort: null, zResult: null, rvol: 1 };
  });
  slots.push(null);
  const total = vols.reduce((a, b) => a + b, 0);
  let acc = 0;
  const cumToday = [...vols.map((v) => { acc += v; return Math.round(acc / total * 10_000) / 10_000; }), null];
  const p50 = [210, 300, 220, 180, 170, 190, 180, 150, 140, 130, 140, 160, 200, 210, 190, 180, 290].map((v) => v * 1000);
  const tot50 = p50.reduce((a, b) => a + b, 0);
  let acc2 = 0;
  const normal = [...p50.map((v) => { acc2 += v; return Math.round(acc2 / tot50 * 10_000) / 10_000; }), null];
  return {
    date, exchange, method: "LEE_READY", recon: "OK", reconRatio: 0.003,
    layout: [...LABELS_HOSE.map((label, i) => ({ label, phase: i === 0 ? "ATO" : i === 16 ? "ATC" : "LO" })), null],
    slots, profile: [...p50.map((v, i) => ({ p10: Math.round(v * 0.6), p50: v, p90: i === 16 ? 360_000 : Math.round(v * 1.5) })), null], profileSessions: 20,
    cumToday, normal, normalSource: "OWN_20", flips: 4, atc: { share: vols[16] / total, p50: 0.09, p90: 0.11 },
  };
}

export function fixtureResponse(n = 60, opts: { mismatchAt?: number; locked?: boolean } = {}): PressureResponse {
  const sessions = fixtureSessions(n, opts);
  const last = sessions.length ? sessions[sessions.length - 1] : null;
  return { symbol: "FPT", asOf: last?.date ?? null, sessions, detail: last ? fixtureDetail(last.date, opts) : null, stateLabels: {}, labels: {}, note: "Mô tả, chưa kiểm định" };
}
