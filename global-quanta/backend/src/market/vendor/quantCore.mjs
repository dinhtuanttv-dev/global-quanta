// FILE SINH TỰ ĐỘNG — KHÔNG SỬA TAY. Nguồn: src/lib/quant-core (gateway.ts). Tạo lại: npm run bundle:gateway
var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/lib/quant-core/math.ts
function trueRange(bars, i) {
  const b = bars[i];
  if (i === 0) return b.high - b.low;
  const pc = bars[i - 1].close;
  return Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc));
}
function atrSeries(bars, period = 14) {
  const out = new Array(bars.length).fill(0);
  let sum = 0;
  let atr4 = 0;
  for (let i = 0; i < bars.length; i++) {
    const tr = trueRange(bars, i);
    if (i < period) {
      sum += tr;
      atr4 = sum / (i + 1);
    } else {
      atr4 = (atr4 * (period - 1) + tr) / period;
    }
    out[i] = atr4;
  }
  return out;
}
function emaSeries(values, period) {
  const out = new Array(values.length).fill(NaN);
  const k = 2 / (period + 1);
  let ema3 = NaN;
  for (let i = 0; i < values.length; i++) {
    ema3 = i === 0 ? values[0] : values[i] * k + ema3 * (1 - k);
    out[i] = ema3;
  }
  return out;
}
function trailingZ(values, i, window) {
  if (i < window) return null;
  let s2 = 0;
  let s22 = 0;
  for (let j = i - window; j < i; j++) {
    s2 += values[j];
    s22 += values[j] * values[j];
  }
  const mean2 = s2 / window;
  const variance = s22 / window - mean2 * mean2;
  if (!(variance > 1e-12)) return null;
  return (values[i] - mean2) / Math.sqrt(variance);
}
var logVolumes = (bars) => bars.map((b) => Math.log(Math.max(0, b.volume) + 1));
var spreads = (bars) => bars.map((b) => b.high - b.low);
function clv(b) {
  const r3 = b.high - b.low;
  return r3 > 0 ? (b.close - b.low) / r3 : 0.5;
}
function tickSize(price, isIndex = false) {
  if (isIndex) return 0.01;
  return price < 1e4 ? 10 : price < 5e4 ? 50 : 100;
}
function isLimitLocked(bars, i, limitPct) {
  if (!limitPct || i === 0) return false;
  const b = bars[i];
  const pc = bars[i - 1].close;
  if (!(pc > 0)) return false;
  const move = Math.abs(b.close / pc - 1);
  return move >= limitPct - 3e-3 && (b.close === b.high || b.close === b.low);
}

// src/lib/quant-core/structure.ts
var DEFAULT_STRUCTURE = { left: 5, right: 5, atrPeriod: 14, volWindow: 20 };
function detectPivots(bars, left = 5, right = 5) {
  const out = [];
  for (let i = left; i + right < bars.length; i++) {
    let isHigh = true;
    let isLow2 = true;
    for (let j = i - left; j < i && (isHigh || isLow2); j++) {
      if (bars[j].high >= bars[i].high) isHigh = false;
      if (bars[j].low <= bars[i].low) isLow2 = false;
    }
    for (let j = i + 1; j <= i + right && (isHigh || isLow2); j++) {
      if (bars[j].high > bars[i].high) isHigh = false;
      if (bars[j].low < bars[i].low) isLow2 = false;
    }
    if (isHigh) out.push({ index: i, date: bars[i].date, kind: "high", price: bars[i].high, confirmedIndex: i + right });
    if (isLow2) out.push({ index: i, date: bars[i].date, kind: "low", price: bars[i].low, confirmedIndex: i + right });
  }
  return out.sort((a, b) => a.confirmedIndex - b.confirmedIndex || a.index - b.index);
}
function computeStructure(bars, params = {}) {
  const p = { ...DEFAULT_STRUCTURE, ...params };
  const atr4 = atrSeries(bars, p.atrPeriod);
  const lv = logVolumes(bars);
  const pivots2 = detectPivots(bars, p.left, p.right);
  const events = [];
  let next = 0;
  let activeHigh = null;
  let activeLow = null;
  let trend = null;
  for (let i = 0; i < bars.length; i++) {
    while (next < pivots2.length && pivots2[next].confirmedIndex === i) {
      const pv = pivots2[next++];
      if (pv.kind === "high") activeHigh = pv;
      else activeLow = pv;
    }
    const b = bars[i];
    const breaks = [];
    if (activeHigh && b.close > activeHigh.price) breaks.push({ dir: "bullish", pv: activeHigh });
    if (activeLow && b.close < activeLow.price) breaks.push({ dir: "bearish", pv: activeLow });
    for (const { dir, pv } of breaks) {
      let legStart = pv.index;
      for (let j = pv.index; j <= i; j++) {
        if (dir === "bullish" ? bars[j].low < bars[legStart].low : bars[j].high > bars[legStart].high) legStart = j;
      }
      const a = atr4[i] > 0 ? atr4[i] : 1;
      const body = Math.abs(b.close - b.open) / a;
      let run = 0;
      for (let j = i; j >= Math.max(0, i - 2); j--) {
        const up = bars[j].close > bars[j].open;
        if (dir === "bullish" !== up) break;
        run += (bars[j].high - bars[j].low) / a;
      }
      const displacementATR = Math.round(Math.max(body, run / 1.5) * 100) / 100;
      events.push({
        kind: trend !== null && trend !== dir ? "CHoCH" : "BOS",
        dir,
        index: i,
        date: b.date,
        level: pv.price,
        pivotIndex: pv.index,
        legStartIndex: legStart,
        displacementATR,
        displaced: body >= 1 || run >= 1.5,
        volZ: trailingZ(lv, i, p.volWindow),
        confirmedIndex: i
      });
      trend = dir;
      if (dir === "bullish") activeHigh = null;
      else activeLow = null;
    }
  }
  return { pivots: pivots2, events, trend, atr: atr4 };
}

// src/lib/quant-core/zones.ts
var OB_EXPIRY_BARS = 120;
function detectOrderBlocks(bars, events, atr4) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const ev of events) {
    let j = -1;
    for (let k = ev.legStartIndex; k >= Math.max(0, ev.legStartIndex - 5); k--) {
      const down = bars[k].close < bars[k].open;
      if (ev.dir === "bullish" ? down : !down && bars[k].close !== bars[k].open) {
        j = k;
        break;
      }
    }
    if (j < 0) j = ev.legStartIndex;
    if (seen.has(j)) continue;
    seen.add(j);
    const c = bars[j];
    const a = atr4[ev.index] > 0 ? atr4[ev.index] : 1;
    let top = Math.max(c.open, c.close);
    let bottom = Math.min(c.open, c.close);
    if (top - bottom < 0.1 * a) {
      top = c.high;
      bottom = c.low;
    }
    const zone = {
      dir: ev.dir,
      index: j,
      date: c.date,
      top,
      bottom,
      createdByIndex: ev.index,
      confirmedIndex: ev.index,
      kind: ev.kind,
      status: "ACTIVE",
      statusIndex: null,
      statusDate: null,
      tests: 0,
      quality: Math.round(Math.min(1, 0.4 * Math.min(1, ev.displacementATR / 2) + 0.3 * Math.min(1, Math.max(0, ev.volZ ?? 0) / 2) + 0.3) * 100) / 100
    };
    const mid = (top + bottom) / 2;
    let inside = false;
    for (let k = ev.index + 1; k < bars.length; k++) {
      const b = bars[k];
      const touching = b.low <= top && b.high >= bottom;
      if (touching && !inside) zone.tests++;
      inside = touching;
      const brokeThrough = ev.dir === "bullish" ? b.close < bottom : b.close > top;
      if (brokeThrough) {
        zone.status = "BREAKER";
        zone.statusIndex = k;
        break;
      }
      const meanThreshold = ev.dir === "bullish" ? b.low <= mid : b.high >= mid;
      if (meanThreshold && zone.status === "ACTIVE") {
        zone.status = "MITIGATED";
        zone.statusIndex = k;
        continue;
      }
      if (zone.status === "ACTIVE" && k - ev.index > OB_EXPIRY_BARS) {
        zone.status = "EXPIRED";
        zone.statusIndex = k;
        break;
      }
    }
    zone.statusDate = zone.statusIndex !== null ? bars[zone.statusIndex].date : null;
    out.push(zone);
  }
  return out.sort((a, b) => a.confirmedIndex - b.confirmedIndex);
}
function detectFVG(bars, atr4, params = {}) {
  const p = { minATR: 0.25, minTicks: 2, limitPct: 0.07, isIndex: false, ...params };
  const out = [];
  for (let i = 2; i < bars.length; i++) {
    const c1 = bars[i - 2];
    const c3 = bars[i];
    const a = atr4[i] > 0 ? atr4[i] : 0;
    const minGap = Math.max(p.minATR * a, p.minTicks * tickSize(c3.close, p.isIndex));
    let dir = null;
    let top = 0;
    let bottom = 0;
    if (c3.low > c1.high && c3.low - c1.high >= minGap) {
      dir = "bullish";
      top = c3.low;
      bottom = c1.high;
    } else if (c3.high < c1.low && c1.low - c3.high >= minGap) {
      dir = "bearish";
      top = c1.low;
      bottom = c3.high;
    }
    if (!dir) continue;
    if (!p.isIndex && [i - 2, i - 1, i].some((k) => isLimitLocked(bars, k, p.limitPct))) continue;
    const zone = {
      dir,
      index: i - 1,
      startDate: c1.date,
      endDate: c3.date,
      top,
      bottom,
      sizeATR: a > 0 ? Math.round((top - bottom) / a * 100) / 100 : 0,
      confirmedIndex: i,
      state: "OPEN",
      filledPct: 0,
      stateIndex: null,
      stateDate: null
    };
    const h = top - bottom;
    for (let k = i + 1; k < bars.length; k++) {
      const b = bars[k];
      if (dir === "bullish" ? b.close < bottom : b.close > top) {
        zone.state = "INVERTED";
        zone.filledPct = 1;
        zone.stateIndex = k;
        break;
      }
      const pen = dir === "bullish" ? (top - b.low) / h : (b.high - bottom) / h;
      if (pen > zone.filledPct) {
        zone.filledPct = Math.min(1, Math.max(0, pen));
        const st = zone.filledPct >= 1 ? "FILLED" : zone.filledPct >= 0.5 ? "CE" : zone.filledPct > 0 ? "PARTIAL" : "OPEN";
        if (st !== zone.state) {
          zone.state = st;
          zone.stateIndex = k;
        }
        if (st === "FILLED") break;
      }
    }
    zone.filledPct = Math.round(zone.filledPct * 100) / 100;
    zone.stateDate = zone.stateIndex !== null ? bars[zone.stateIndex].date : null;
    out.push(zone);
  }
  return out;
}
function computeDealingRange(bars, pivots2) {
  const last = bars.length - 1;
  const confirmed = pivots2.filter((p) => p.confirmedIndex <= last);
  const hi = [...confirmed].reverse().find((p) => p.kind === "high");
  const lo = [...confirmed].reverse().find((p) => p.kind === "low");
  if (!hi || !lo || hi.price <= lo.price) return null;
  const r3 = hi.price - lo.price;
  const legDir = hi.index > lo.index ? "bullish" : "bearish";
  const eq = (hi.price + lo.price) / 2;
  const band = 0.05 * r3;
  const ote = legDir === "bullish" ? { oteLow: hi.price - 0.786 * r3, oteHigh: hi.price - 0.618 * r3, ote705: hi.price - 0.705 * r3 } : { oteLow: lo.price + 0.618 * r3, oteHigh: lo.price + 0.786 * r3, ote705: lo.price + 0.705 * r3 };
  const c = bars[last].close;
  return {
    high: hi.price,
    low: lo.price,
    highIndex: hi.index,
    lowIndex: lo.index,
    highDate: hi.date,
    lowDate: lo.date,
    legDir,
    eq,
    eqLow: eq - band,
    eqHigh: eq + band,
    ...ote,
    zone: c > eq + band ? "premium" : c < eq - band ? "discount" : "equilibrium"
  };
}

// src/lib/quant-core/vsa.ts
var VSA_DIRECTION = {
  "Selling Climax": "bullish",
  "Stopping Volume": "bullish",
  Shakeout: "bullish",
  "No Supply": "bullish",
  "Buying Climax": "bearish",
  Upthrust: "bearish",
  "No Demand": "bearish",
  Absorption: null
};
var W = 30;
var SWING_LOOKBACK = 10;
function detectVsa(bars) {
  const lv = logVolumes(bars);
  const sp = spreads(bars);
  const ema3 = emaSeries(bars.map((b) => b.close), 20);
  const atr4 = atrSeries(bars, 14);
  const out = [];
  for (let i = W; i < bars.length; i++) {
    const zV = trailingZ(lv, i, W);
    const zS = trailingZ(sp, i, W);
    if (zV === null || zS === null) continue;
    const b = bars[i];
    const prev = bars[i - 1];
    const c = clv(b);
    const slope2 = i >= 6 ? ema3[i - 1] / ema3[i - 6] - 1 : 0;
    const up = slope2 > 0;
    const down = slope2 < 0;
    const isUpBar = b.close > prev.close;
    const isDownBar = b.close < prev.close;
    let swingHigh = -Infinity;
    let swingLow = Infinity;
    for (let j = Math.max(0, i - SWING_LOOKBACK); j < i; j++) {
      swingHigh = Math.max(swingHigh, bars[j].high);
      swingLow = Math.min(swingLow, bars[j].low);
    }
    const lowEffort = b.volume < Math.min(bars[i - 1].volume, bars[i - 2].volume);
    let type = null;
    if (down && zV >= 2 && zS >= 1.5 && c >= 0.4) type = "Selling Climax";
    else if (up && zV >= 2 && zS >= 1.5 && c <= 0.6) type = "Buying Climax";
    else if (down && zV >= 1.5 && c >= 0.6 && zS >= 0) type = "Stopping Volume";
    else if (b.high > swingHigh && b.close < swingHigh && c <= 0.35 && zV >= 1) type = "Upthrust";
    else if (b.low < swingLow && b.close > swingLow && c >= 0.65 && zV >= 1) type = "Shakeout";
    else if (isDownBar && zS <= -0.5 && lowEffort && up) type = "No Supply";
    else if (isUpBar && zS <= -0.5 && lowEffort && down) type = "No Demand";
    else if (zV >= 1.5 && Math.abs(b.close - prev.close) <= 0.3 * (atr4[i] || Infinity)) type = "Absorption";
    if (!type) continue;
    let v20 = 0;
    let s20 = 0;
    for (let j = i - 20; j < i; j++) {
      v20 += bars[j].volume;
      s20 += sp[j];
    }
    out.push({
      type,
      dir: VSA_DIRECTION[type],
      index: i,
      date: b.date,
      zV: Math.round(zV * 100) / 100,
      zS: Math.round(zS * 100) / 100,
      clv: Math.round(c * 100) / 100,
      volumeRatio: v20 > 0 ? Math.round(b.volume / (v20 / 20) * 100) / 100 : 0,
      spreadRatio: s20 > 0 ? Math.round(sp[i] / (s20 / 20) * 100) / 100 : 0,
      confirmedIndex: i
    });
  }
  return out;
}

// src/lib/quant-core/volumeProfile.ts
function profileBinSize(low, high, isIndex, maxBins) {
  const tick = tickSize((low + high) / 2, isIndex);
  const n = Math.max(1, (high - low) / tick);
  return n <= maxBins ? tick : Math.ceil(n / maxBins) * tick;
}
function buildVolumeProfile(bars, opts = {}) {
  const method = opts.method ?? "uniform";
  const src = bars.filter((b) => !b.auction && b.volume > 0 && b.high >= b.low);
  if (!src.length) return null;
  let lo = Infinity;
  let hi = -Infinity;
  for (const b of src) {
    lo = Math.min(lo, b.low);
    hi = Math.max(hi, b.high);
  }
  const binSize = profileBinSize(lo, hi, Boolean(opts.isIndex), opts.maxBins ?? 120);
  const start = Math.floor(lo / binSize) * binSize;
  const count = Math.max(1, Math.floor((hi - start) / binSize) + 1);
  const vol = new Array(count).fill(0);
  const binOf = (p) => Math.min(count - 1, Math.max(0, Math.floor((p - start) / binSize + 1e-9)));
  for (const b of src) {
    const i0 = binOf(b.low);
    const i1 = binOf(b.high);
    if (i0 === i1) {
      vol[i0] += b.volume;
      continue;
    }
    if (method === "uniform") {
      const span = b.high - b.low;
      for (let i = i0; i <= i1; i++) {
        const a = Math.max(b.low, start + i * binSize);
        const z = Math.min(b.high, start + (i + 1) * binSize);
        if (z > a) vol[i] += b.volume * (z - a) / span;
      }
    } else {
      const tp = (b.high + b.low + b.close) / 3;
      const half = Math.max(tp - b.low, b.high - tp, binSize / 2);
      let wsum = 0;
      const w = [];
      for (let i = i0; i <= i1; i++) {
        const mid2 = start + (i + 0.5) * binSize;
        const x = Math.max(0, 1 - Math.abs(mid2 - tp) / half);
        w.push(x);
        wsum += x;
      }
      w.forEach((x, k) => {
        vol[i0 + k] += wsum > 0 ? b.volume * x / wsum : b.volume / w.length;
      });
    }
  }
  const total = vol.reduce((s2, v) => s2 + v, 0);
  if (!(total > 0)) return null;
  let pv = 0;
  for (const b of src) pv += (b.high + b.low + b.close) / 3 * b.volume;
  const vwap = pv / src.reduce((s2, b) => s2 + b.volume, 0);
  let poc = 0;
  for (let i = 1; i < count; i++) {
    const better = vol[i] > vol[poc] + 1e-9;
    const tie = Math.abs(vol[i] - vol[poc]) <= 1e-9 && Math.abs(start + (i + 0.5) * binSize - vwap) < Math.abs(start + (poc + 0.5) * binSize - vwap);
    if (better || tie) poc = i;
  }
  const [vaLo, vaHi] = valueArea(vol, poc, opts.valueAreaPct ?? 0.7);
  const { hvn, lvn } = nodes(vol, poc);
  const mid = (i) => start + (i + 0.5) * binSize;
  return {
    bins: vol.map((v, i) => ({ low: start + i * binSize, high: start + (i + 1) * binSize, volume: v })),
    binSize,
    totalVolume: total,
    maxVolume: vol[poc],
    poc: mid(poc),
    pocIndex: poc,
    vah: start + (vaHi + 1) * binSize,
    val: start + vaLo * binSize,
    hvn: hvn.map(mid),
    lvn: lvn.map(mid),
    method,
    fromDate: src[0].date,
    toDate: src[src.length - 1].date
  };
}
function valueArea(vol, poc, pct3 = 0.7) {
  const total = vol.reduce((s2, v) => s2 + v, 0);
  let lo = poc;
  let hi = poc;
  let acc = vol[poc];
  while (acc < pct3 * total && (lo > 0 || hi < vol.length - 1)) {
    const up = (hi + 1 < vol.length ? vol[hi + 1] : 0) + (hi + 2 < vol.length ? vol[hi + 2] : 0);
    const dn = (lo - 1 >= 0 ? vol[lo - 1] : 0) + (lo - 2 >= 0 ? vol[lo - 2] : 0);
    const canUp = hi < vol.length - 1;
    const canDn = lo > 0;
    const takeUp = canUp && (!canDn || up >= dn);
    const takeDn = canDn && (!canUp || dn >= up);
    if (takeUp) {
      const n = Math.min(2, vol.length - 1 - hi);
      for (let k = 1; k <= n; k++) acc += vol[hi + k];
      hi += n;
    }
    if (takeDn) {
      const n = Math.min(2, lo);
      for (let k = 1; k <= n; k++) acc += vol[lo - k];
      lo -= n;
    }
  }
  return [lo, hi];
}
function nodes(vol, poc, sigma = 2) {
  const r3 = Math.ceil(sigma * 3);
  const kernel = Array.from({ length: 2 * r3 + 1 }, (_, k) => Math.exp(-((k - r3) ** 2) / (2 * sigma * sigma)));
  const sm = vol.map((_, i) => {
    let s2 = 0;
    let w = 0;
    for (let k = -r3; k <= r3; k++) {
      const j = i + k;
      if (j < 0 || j >= vol.length) continue;
      s2 += vol[j] * kernel[k + r3];
      w += kernel[k + r3];
    }
    return w ? s2 / w : 0;
  });
  const ref = sm[poc] || Math.max(...sm);
  const hvn = [];
  const lvn = [];
  for (let i = 1; i < sm.length - 1; i++) {
    if (sm[i] >= sm[i - 1] && sm[i] > sm[i + 1] && sm[i] >= 0.15 * ref) hvn.push(i);
    if (sm[i] <= sm[i - 1] && sm[i] < sm[i + 1] && sm[i] <= 0.35 * ref) lvn.push(i);
  }
  return { hvn, lvn };
}

// src/lib/quant-core/vwap.ts
function anchoredVwap(bars, anchorIndex) {
  const out = [];
  if (anchorIndex < 0 || anchorIndex >= bars.length) return out;
  let pv = 0;
  let pv2 = 0;
  let v = 0;
  for (let i = anchorIndex; i < bars.length; i++) {
    const b = bars[i];
    const tp = (b.high + b.low + b.close) / 3;
    const w = Math.max(0, b.volume);
    pv += tp * w;
    pv2 += tp * tp * w;
    v += w;
    if (!(v > 0)) continue;
    const vwap = pv / v;
    out.push({ date: b.date, vwap, sigma: Math.sqrt(Math.max(0, pv2 / v - vwap * vwap)) });
  }
  return out;
}

// src/lib/quant-core/wyckoffEvidence.ts
var WYCKOFF_EVIDENCE = {
  avgWindow: 20,
  /** Spring/UT: KL ≥ x × TB20 hoặc thủng ≥ y ATR -> #1 (cao trào cung / cầu quá lớn). */
  climaxVol: 2,
  deepATR: 1.2,
  /** Spring #3: KL < x × TB20 và thủng ≤ y ATR. */
  quietVol: 1,
  shallowATR: 0.5,
  /** Test của Spring: nhịp lùi về trong N nến sau xác nhận (≥ 2 nến sau), đáy không thủng đáy Spring, về gần vùng Spring, KL < TB20 và < x × KL Spring. */
  testBars: 10,
  testVolVsSpring: 0.7,
  testNearATR: 1,
  /** Đỉnh/đáy dao động: fractal k nến mỗi bên (xác nhận sau k nến). */
  pivotK: 3,
  /** JAC: nến vượt Creek với biên độ ≥ x × TB20 biên độ và KL ≥ y × TB20. */
  jacSpread: 1.2,
  jacVol: 1.5,
  /** BUEC: trong N nến sau JAC, lùi về ≤ Creek + x ATR, KL < TB20, đóng cửa vẫn ≥ Creek − x ATR. */
  buecBars: 15,
  buecATR: 0.5
};
var WYCKOFF_EVIDENCE_NOTE = "Ch\u1EC9 hi\u1EC3n th\u1ECB, ch\u01B0a t\xEDnh v\xE0o pha. Ki\u1EC3m \u0111\u1ECBnh 225 m\xE3 (10/2024\u201310/2026): ch\u01B0a b\u1EB1ng ch\u1EE9ng n\xE0o \u0111\u1EA1t ti\xEAu ch\xED \u0111\u1EB7t tr\u01B0\u1EDBc; '\u0111\u1EB7c \u0111i\u1EC3m range' trong m\u1EABu c\xF2n cho k\u1EBFt qu\u1EA3 NG\u01AF\u1EE2C s\xE1ch (nghi\xEAng t\xEDch lu\u1EF9 k\xE9m h\u01A1n nghi\xEAng ph\xE2n ph\u1ED1i). Ng\u01B0\u1EE1ng l\xE0 gi\xE1 tr\u1ECB kh\u1EDFi \u0111i\u1EC3m, ch\u01B0a hi\u1EC7u ch\u1EC9nh cho VN.";
var LINE_POINTS = 4;
var avgBefore = (xs, i, w) => {
  let s2 = 0, c = 0;
  for (let j = Math.max(0, i - w); j < i; j++) {
    s2 += xs[j];
    c++;
  }
  return c ? s2 / c : 0;
};
function classifySpringBar(bars, k, ci, level, side2, atr4, forcedKind) {
  const E = WYCKOFF_EVIDENCE;
  const A = atr4 ?? atrSeries(bars, 14);
  const vols = bars.map((b) => b.volume);
  const av = avgBefore(vols, k, E.avgWindow) || 1;
  const a = A[k] || 1;
  const extreme = side2 === "spring" ? bars[k].low : bars[k].high;
  const depthATR = Math.abs(level - extreme) / a;
  const volRatio = bars[k].volume / av;
  const kind = forcedKind ?? (volRatio >= E.climaxVol || depthATR >= E.deepATR ? 1 : volRatio < E.quietVol && depthATR <= E.shallowATR ? 3 : 2);
  let test = null;
  if (kind !== 3) {
    for (let j = ci + 1; j <= Math.min(bars.length - 1, ci + E.testBars); j++) {
      const b = bars[j];
      const broke = side2 === "spring" ? b.close < extreme : b.close > extreme;
      if (broke) break;
      const retracing = j >= ci + 2 && (side2 === "spring" ? b.low < bars[j - 1].low : b.high > bars[j - 1].high);
      if (!retracing) continue;
      const near2 = side2 === "spring" ? b.low <= level + E.testNearATR * (A[j] || a) : b.high >= level - E.testNearATR * (A[j] || a);
      const holds = side2 === "spring" ? b.low >= extreme : b.high <= extreme;
      if (near2 && holds && b.volume < avgBefore(vols, j, E.avgWindow) && b.volume < E.testVolVsSpring * bars[k].volume) {
        test = { index: j, date: b.date, price: side2 === "spring" ? b.low : b.high };
        break;
      }
    }
  }
  const name = side2 === "spring" ? "Spring" : "UT";
  const actionable = kind === 3 || test != null;
  const note = kind === 1 ? `${name} #1: KL ${volRatio.toFixed(1)}\xD7 TB20, ${side2 === "spring" ? "th\u1EE7ng" : "v\u01B0\u1EE3t"} ${depthATR.toFixed(1)} ATR \u2014 ${side2 === "spring" ? "cung" : "c\u1EA7u"} c\xF2n l\u1EDBn, KH\xD4NG ${side2 === "spring" ? "mua" : "b\xE1n"} ngay; ${test ? `\u0111\xE3 c\xF3 Test ${test.date}` : "ch\u1EDD Test KL th\u1EA5p"}.` : kind === 2 ? `${name} #2: KL ${volRatio.toFixed(1)}\xD7 TB20 \u2014 c\u1EA7n Test KL th\u1EA5p${test ? `: \u0111\xE3 c\xF3 ${test.date}` : " (ch\u01B0a c\xF3)"}.` : `${name} #3: ${side2 === "spring" ? "th\u1EE7ng" : "v\u01B0\u1EE3t"} n\xF4ng ${depthATR.toFixed(1)} ATR, KL ${volRatio.toFixed(1)}\xD7 TB20 \u2014 ${side2 === "spring" ? "cung \u0111\xE3 c\u1EA1n" : "c\u1EA7u \u0111\xE3 c\u1EA1n"}.`;
  return { side: side2, kind, index: k, date: bars[k].date, price: extreme, confirmedIndex: ci, volRatio, depthATR, test, actionable, knownIndex: test ? test.index : ci, note };
}
function nextBarConfirmation(bars, k, dir, event) {
  const E = WYCKOFF_EVIDENCE;
  const base = { event, dir, index: k, date: bars[k].date };
  const j = k + 1;
  if (j >= bars.length) return { ...base, verdict: "pending", at: null, reason: "Ch\u01B0a c\xF3 n\u1EBFn k\u1EBF ti\u1EBFp." };
  const b = bars[j], p = bars[k];
  const spreads2 = bars.map((x) => x.high - x.low);
  const vols = bars.map((x) => x.volume);
  const avS = avgBefore(spreads2, j, E.avgWindow) || 1;
  const avV = avgBefore(vols, j, E.avgWindow) || 1;
  const spread = b.high - b.low;
  const pos = spread > 0 ? (b.close - b.low) / spread : 0.5;
  const wide = spread >= 1.2 * avS, narrow = spread <= 0.8 * avS;
  const hiVol = b.volume >= 1.2 * avV, loVol = b.volume < avV;
  const midK = (p.high + p.low) / 2;
  const at = { index: j, date: b.date };
  const up = dir === 1;
  const fav = up ? pos : 1 - pos;
  const followed = up ? b.close >= p.close : b.close <= p.close;
  const against = up ? b.close < midK : b.close > midK;
  if (wide && hiVol && against && fav < 0.4) return { ...base, verdict: "rejected", at, reason: up ? "N\u1EBFn sau gi\u1EA3m bi\xEAn r\u1ED9ng, KL l\u1EDBn, \u0111\xF3ng d\u01B0\u1EDBi gi\u1EEFa n\u1EBFn SOS \u2014 cung xu\u1EA5t hi\u1EC7n." : "N\u1EBFn sau t\u0103ng bi\xEAn r\u1ED9ng, KL l\u1EDBn, \u0111\xF3ng tr\xEAn gi\u1EEFa n\u1EBFn SOW \u2014 c\u1EA7u xu\u1EA5t hi\u1EC7n." };
  if (hiVol && narrow && fav < 0.5) return { ...base, verdict: "rejected", at, reason: "KL l\u1EDBn nh\u01B0ng bi\xEAn h\u1EB9p, \u0111\xF3ng c\u1EEDa ng\u01B0\u1EE3c h\u01B0\u1EDBng \u2014 n\u1ED7 l\u1EF1c kh\xF4ng c\xF3 k\u1EBFt qu\u1EA3." };
  if (followed && fav >= 0.5) return { ...base, verdict: "confirmed", at, reason: up ? "N\u1EBFn sau t\u0103ng ti\u1EBFp, \u0111\xF3ng c\u1EEDa n\u1EEDa tr\xEAn." : "N\u1EBFn sau gi\u1EA3m ti\u1EBFp, \u0111\xF3ng c\u1EEDa n\u1EEDa d\u01B0\u1EDBi." };
  if (narrow && loVol && !against) return { ...base, verdict: "confirmed", at, reason: up ? "N\u1EBFn sau bi\xEAn h\u1EB9p, KL th\u1EA5p, gi\u1EEF tr\xEAn gi\u1EEFa n\u1EBFn SOS \u2014 kh\xF4ng c\xF3 cung (No Supply)." : "N\u1EBFn sau bi\xEAn h\u1EB9p, KL th\u1EA5p, gi\u1EEF d\u01B0\u1EDBi gi\u1EEFa n\u1EBFn SOW \u2014 kh\xF4ng c\xF3 c\u1EA7u (No Demand)." };
  return { ...base, verdict: "unclear", at, reason: "N\u1EBFn sau kh\xF4ng r\xF5 r\xE0ng \u2014 ch\u1EDD th\xEAm." };
}
function pivots(bars, from, to, side2, k = WYCKOFF_EVIDENCE.pivotK) {
  const out = [];
  for (let p = Math.max(from, k); p <= Math.min(to, bars.length - 1 - k); p++) {
    const v = side2 === "high" ? bars[p].high : bars[p].low;
    let ok2 = true;
    for (let d = 1; d <= k && ok2; d++) {
      const l = side2 === "high" ? bars[p - d].high : bars[p - d].low;
      const r3 = side2 === "high" ? bars[p + d].high : bars[p + d].low;
      ok2 = side2 === "high" ? v >= l && v > r3 : v <= l && v < r3;
    }
    if (ok2) out.push({ index: p, ci: p + k, price: v });
  }
  return out;
}
function levelAt(pts3, x, dir) {
  const known = pts3.filter((p) => p.ci < x);
  if (known.length < 2 || x <= known[known.length - 1].index) return null;
  const a = known[known.length - 2].price, b = known[known.length - 1].price;
  return dir === 1 ? Math.max(a, b) : Math.min(a, b);
}
var BREAK_HORIZON = 40;
function lineBreak(bars, range, pts3, dir, atr4) {
  const E = WYCKOFF_EVIDENCE;
  const spreads2 = bars.map((x) => x.high - x.low);
  const vols = bars.map((x) => x.volume);
  const n = bars.length;
  const mid = (range.high + range.low) / 2;
  let weak = null;
  for (let x = range.start + 2 * E.pivotK + 1; x < Math.min(n, range.end + BREAK_HORIZON + 1); x++) {
    const L = levelAt(pts3, x, dir);
    if (L == null) continue;
    const crossed = dir === 1 ? bars[x].close > L && bars[x - 1].close <= L : bars[x].close < L && bars[x - 1].close >= L;
    if (!crossed) continue;
    const volRatio = bars[x].volume / (avgBefore(vols, x, E.avgWindow) || 1);
    const spreadRatio = spreads2[x] / (avgBefore(spreads2, x, E.avgWindow) || 1);
    const strong = volRatio >= E.jacVol && spreadRatio >= E.jacSpread;
    if (!strong) {
      if (!weak) weak = {
        kind: dir === 1 ? "creek-weak" : "ice-weak",
        level: L,
        index: x,
        date: bars[x].date,
        price: bars[x].close,
        volRatio,
        spreadRatio,
        backup: null,
        failed: null,
        knownIndex: x,
        note: `${dir === 1 ? "V\u01B0\u1EE3t Creek" : "Th\u1EE7ng ICE"} nh\u01B0ng thi\u1EBFu bi\xEAn \u0111\u1ED9/KL (${spreadRatio.toFixed(1)}\xD7 / ${volRatio.toFixed(1)}\xD7 TB20) \u2014 theo t\xE0i li\u1EC7u KH\xD4NG ph\u1EA3i ${dir === 1 ? "JAC" : "SOW"}.`
      };
      continue;
    }
    let backup = null, failed = null;
    for (let j = x + 1; j <= Math.min(n - 1, x + E.buecBars); j++) {
      const b = bars[j], a = atr4[j] || 1;
      if (dir === 1 ? b.close < mid : b.close > mid) {
        failed = { index: j, date: b.date, price: b.close };
        break;
      }
      const touch = dir === 1 ? b.low <= L + E.buecATR * a && b.close >= L - E.buecATR * a : b.high >= L - E.buecATR * a && b.close <= L + E.buecATR * a;
      if (touch && b.volume < (avgBefore(vols, j, E.avgWindow) || Infinity)) {
        backup = { index: j, date: b.date, price: dir === 1 ? b.low : b.high };
        break;
      }
    }
    const note = `${dir === 1 ? "JAC \u2014 v\u01B0\u1EE3t Creek" : "Ph\xE1 ICE"} (${Math.round(L).toLocaleString("vi-VN")}) v\u1EDBi bi\xEAn \u0111\u1ED9 ${spreadRatio.toFixed(1)}\xD7 v\xE0 KL ${volRatio.toFixed(1)}\xD7 TB20` + (backup ? `; ${dir === 1 ? "BUEC" : "h\u1ED3i v\u1EC1 ICE"} KL th\u1EA5p ${backup.date}` : "") + (failed ? `; th\u1EA5t b\u1EA1i \u2014 \u0111\xF3ng c\u1EEDa ${dir === 1 ? "d\u01B0\u1EDBi" : "tr\xEAn"} gi\u1EEFa range ${failed.date}` : "") + ".";
    return { kind: dir === 1 ? "JAC" : "ICE-break", level: L, index: x, date: bars[x].date, price: bars[x].close, volRatio, spreadRatio, backup, failed, knownIndex: x, note };
  }
  return weak;
}
function rangeLean(bars, range) {
  const len3 = range.end - range.start + 1;
  if (len3 < 20) return null;
  const seg = bars.slice(range.start, range.end + 1);
  const half = Math.floor(len3 / 2);
  const f = [];
  let li = 0, hi = 0;
  seg.forEach((b, i) => {
    if (b.low < seg[li].low) li = i;
    if (b.high > seg[hi].high) hi = i;
  });
  const lp = li / (len3 - 1), hp = hi / (len3 - 1);
  f.push({
    key: "extremes",
    label: "V\u1ECB tr\xED \u0111\xE1y / \u0111\u1EC9nh th\u1EA5p nh\u1EA5t \u2013 cao nh\u1EA5t trong range",
    value: `\u0111\xE1y \u1EDF ${Math.round(lp * 100)}%, \u0111\u1EC9nh \u1EDF ${Math.round(hp * 100)}% th\u1EDDi gian`,
    vote: lp <= 0.5 && hp > 0.5 ? 1 : hp <= 0.5 && lp > 0.5 ? -1 : 0
  });
  const lows = pivots(bars, range.start + half, range.end, "low", 2).filter((p) => p.ci <= range.end);
  const highs = pivots(bars, range.start + half, range.end, "high", 2).filter((p) => p.ci <= range.end);
  const slope2 = (ps) => ps.length >= 2 ? Math.sign(ps[ps.length - 1].price - ps[0].price) : 0;
  const sl = slope2(lows), sh = slope2(highs);
  f.push({
    key: "swings",
    label: "\u0110\xE1y / \u0111\u1EC9nh dao \u0111\u1ED9ng \u1EDF n\u1EEDa sau",
    value: `\u0111\xE1y ${sl > 0 ? "n\xE2ng d\u1EA7n" : sl < 0 ? "h\u1EA1 d\u1EA7n" : "\u2014"}, \u0111\u1EC9nh ${sh > 0 ? "n\xE2ng d\u1EA7n" : sh < 0 ? "h\u1EA1 d\u1EA7n" : "\u2014"}`,
    vote: sl > 0 && sh >= 0 ? 1 : sh < 0 && sl <= 0 ? -1 : 0
  });
  let dv = 0, uv = 0, dn = 0, un = 0;
  for (const b of seg.slice(half)) {
    if (b.close < b.open) {
      dv += b.volume;
      dn++;
    } else if (b.close > b.open) {
      uv += b.volume;
      un++;
    }
  }
  const ratio = dn && un && uv > 0 ? dv / dn / (uv / un) : null;
  f.push({
    key: "supply",
    label: "KL TB n\u1EBFn gi\u1EA3m \xF7 n\u1EBFn t\u0103ng \u1EDF n\u1EEDa sau",
    value: ratio == null ? "\u2014" : `${ratio.toFixed(2)}\xD7`,
    vote: ratio == null ? 0 : ratio < 0.85 ? 1 : ratio > 1.15 ? -1 : 0
  });
  const avgSpread = (xs) => xs.reduce((s2, b) => s2 + (b.high - b.low), 0) / Math.max(1, xs.length);
  const vr = avgSpread(seg.slice(half)) / (avgSpread(seg.slice(0, half)) || 1);
  f.push({ key: "volatility", label: "Bi\xEAn \u0111\u1ED9 TB n\u1EEDa sau \xF7 n\u1EEDa \u0111\u1EA7u", value: `${vr.toFixed(2)}\xD7`, vote: vr < 0.85 ? 1 : vr > 1.15 ? -1 : 0 });
  const score = f.reduce((s2, x) => s2 + x.vote, 0);
  return { score, label: score >= 2 ? "t\xEDch lu\u1EF9" : score <= -2 ? "ph\xE2n ph\u1ED1i" : "ch\u01B0a r\xF5", features: f };
}
var V3_KIND = { SPRING_3: 3, UT_3: 3, SPRING_2: 2, UT_2: 2, SHAKEOUT: 1, UTAD: 1 };
function wyckoffEvidence(bars, range, events) {
  const atr4 = atrSeries(bars, 14);
  const springs = [];
  const confirmations = [];
  for (const e of events) {
    if ((e.event === "Spring" || e.event === "UT" || e.event === "UTAD") && e.confirmedIndex != null) {
      const forced = e.label ? V3_KIND[e.label] : void 0;
      springs.push(classifySpringBar(bars, e.index, e.confirmedIndex, e.event === "Spring" ? range.low : range.high, e.event === "Spring" ? "spring" : "ut", atr4, forced));
    }
    if (e.event === "SOS" || e.event === "SOW") {
      const k = Math.max(e.index, e.confirmedIndex ?? e.index);
      confirmations.push(nextBarConfirmation(bars, k, e.event === "SOS" ? 1 : -1, e.event));
    }
  }
  const mid = (range.high + range.low) / 2;
  const hp = pivots(bars, range.start, range.end, "high").filter((p) => p.price >= mid);
  const lp = pivots(bars, range.start, range.end, "low").filter((p) => p.price <= mid);
  const breaks = [];
  const up = hp.length >= 2 ? lineBreak(bars, range, hp, 1, atr4) : null;
  const dn = lp.length >= 2 ? lineBreak(bars, range, lp, -1, atr4) : null;
  const toLine = (ps, br) => {
    const used = (br ? ps.filter((p) => p.ci < br.index) : ps).slice(-LINE_POINTS);
    if (used.length < 2) return null;
    const points2 = used.map((p) => ({ index: p.index, date: bars[p.index].date, price: p.price }));
    if (br) points2.push({ index: br.index, date: br.date, price: br.level });
    return { points: points2 };
  };
  if (up) breaks.push(up);
  if (dn) breaks.push(dn);
  breaks.sort((a, b) => a.index - b.index);
  return {
    springs,
    confirmations,
    creek: toLine(hp, up),
    ice: toLine(lp, dn),
    breaks,
    lean: rangeLean(bars, range),
    note: WYCKOFF_EVIDENCE_NOTE
  };
}

// src/lib/ta-command-center/detectors/wyckoffDetector.ts
var RANGE_LOOKBACK = 50;
var RANGE_MAX_WIDTH = 0.15;
var RANGE_MIN_BARS = 30;
var WYCKOFF_PHASE_LABEL = {
  accumulation: "Accumulation",
  spring: "Spring (Phase C)",
  test: "Test (Phase C)",
  markup: "Markup",
  distribution: "Distribution",
  decline: "Markdown",
  undetermined: "Ch\u01B0a x\xE1c \u0111\u1ECBnh"
};
function averageVolume(bars, n) {
  const recent = bars.slice(-n);
  return recent.length === 0 ? 0 : recent.reduce((sum, b) => sum + b.volume, 0) / recent.length;
}
function findTradingRange(bars) {
  if (bars.length < RANGE_MIN_BARS) return null;
  const windowSize = Math.min(RANGE_LOOKBACK, Math.floor(bars.length / 3));
  const searchStart = Math.floor(bars.length * 0.4);
  const scan = (from) => {
    let best = null;
    for (let s2 = from; s2 < bars.length - windowSize; s2 += 5) {
      const window = bars.slice(s2, s2 + windowSize);
      const high = Math.max(...window.map((x) => x.high));
      const low = Math.min(...window.map((x) => x.low));
      const width = (high - low) / low;
      if (width > RANGE_MAX_WIDTH) continue;
      if (!best || s2 + windowSize > best.endIdx) {
        best = { high, low, startIdx: s2, endIdx: s2 + windowSize - 1, width };
      }
    }
    return best;
  };
  const recent = scan(searchStart);
  if (recent) return { high: recent.high, low: recent.low, startIdx: recent.startIdx, endIdx: recent.endIdx };
  const fallback = scan(0);
  return fallback ? { high: fallback.high, low: fallback.low, startIdx: fallback.startIdx, endIdx: fallback.endIdx } : null;
}
function isSpike(volume, avg3) {
  return volume > avg3 * 2;
}
function isLow(volume, avg3) {
  return volume < avg3 * 0.6;
}
function classifyWyckoffPhase(bars) {
  const base = {
    phase: "undetermined",
    confidenceScore: 0,
    rangeHigh: null,
    rangeLow: null,
    rangeStartDate: null,
    rangeEndDate: null,
    events: [],
    springDate: null,
    testDate: null,
    markupDate: null,
    declineDate: null,
    dataQuality: "ESTIMATED"
  };
  if (bars.length < RANGE_MIN_BARS) return base;
  const avgVol20 = averageVolume(bars, 20);
  const range = findTradingRange(bars);
  if (!range) return base;
  base.rangeHigh = range.high;
  base.rangeLow = range.low;
  base.rangeStartDate = bars[range.startIdx].date;
  base.rangeEndDate = bars[range.endIdx].date;
  const rangeBars = bars.slice(range.startIdx, range.endIdx + 1);
  const events = [];
  let idxPS = -1, idxSC = -1, idxSpring = -1, idxST = -1, idxSOS = -1, idxLPS = -1;
  const lowPoint = Math.min(...rangeBars.slice(0, 10).map((b) => b.low));
  for (let i = 0; i < rangeBars.length; i++) {
    const b = rangeBars[i];
    if (idxPS === -1 && b.volume > avgVol20 * 1.5 && b.close > b.open) {
      idxPS = i;
      events.push({ event: "PS", date: b.date, index: range.startIdx + i, price: b.low, volume: b.volume, strength: 0.6 });
    }
    if (idxSC === -1 && isSpike(b.volume, avgVol20) && b.close < b.open * 0.97) {
      idxSC = i;
      events.push({ event: "SC", date: b.date, index: range.startIdx + i, price: b.low, volume: b.volume, strength: 0.9 });
    }
    if (idxSC >= 0 && idxSpring === -1 && b.low < lowPoint * 1.01 && b.low > lowPoint * 0.98 && isLow(b.volume, avgVol20)) {
      idxSpring = i;
      events.push({ event: "Spring", date: b.date, index: range.startIdx + i, price: b.low, volume: b.volume, strength: 0.8 });
      base.springDate = b.date;
    }
    if (idxSC >= 0 && idxST === -1 && Math.abs(b.low - lowPoint) / lowPoint <= 0.03 && i > idxSC + 2) {
      idxST = i;
      events.push({ event: "ST", date: b.date, index: range.startIdx + i, price: b.low, volume: b.volume, strength: 0.7 });
      base.testDate = b.date;
    }
    if (i >= (idxSpring >= 0 ? idxSpring + 1 : 0) && idxSOS === -1 && b.close > range.high * 0.98 && b.volume > avgVol20 * 1.3) {
      idxSOS = i;
      events.push({ event: "SOS", date: b.date, index: range.startIdx + i, price: b.high, volume: b.volume, strength: 0.85 });
      base.markupDate = b.date;
    }
    if (idxSOS >= 0 && idxLPS === -1 && b.low > range.low * 1.02 && b.close < b.open && b.volume < avgVol20) {
      idxLPS = i;
      events.push({ event: "LPS", date: b.date, index: range.startIdx + i, price: b.low, volume: b.volume, strength: 0.75 });
    }
  }
  let idxPSY = -1, idxBC = -1, idxUT = -1, idxSOW = -1, idxLPSY = -1;
  const highPoint = Math.max(...rangeBars.slice(0, 10).map((b) => b.high));
  for (let i = 0; i < rangeBars.length; i++) {
    const b = rangeBars[i];
    if (idxPSY === -1 && b.volume > avgVol20 * 1.5 && b.close < b.open) {
      idxPSY = i;
      events.push({ event: "PSY", date: b.date, index: range.startIdx + i, price: b.high, volume: b.volume, strength: 0.6 });
    }
    if (idxBC === -1 && isSpike(b.volume, avgVol20) && b.close > b.open * 1.03) {
      idxBC = i;
      events.push({ event: "BC", date: b.date, index: range.startIdx + i, price: b.high, volume: b.volume, strength: 0.9 });
    }
    if (idxBC >= 0 && idxUT === -1 && b.high > highPoint * 0.99 && b.high < highPoint * 1.02 && !isLow(b.volume, avgVol20)) {
      idxUT = i;
      events.push({ event: "UT", date: b.date, index: range.startIdx + i, price: b.high, volume: b.volume, strength: 0.8 });
    }
    if (i >= (idxUT >= 0 ? idxUT + 1 : 0) && idxSOW === -1 && b.close < range.low * 1.02 && b.volume > avgVol20 * 1.3) {
      idxSOW = i;
      events.push({ event: "SOW", date: b.date, index: range.startIdx + i, price: b.low, volume: b.volume, strength: 0.85 });
      base.declineDate = b.date;
    }
    if (idxSOW >= 0 && idxLPSY === -1 && b.high < range.high * 0.98 && b.close > b.open && b.volume < avgVol20) {
      idxLPSY = i;
      events.push({ event: "LPSY", date: b.date, index: range.startIdx + i, price: b.high, volume: b.volume, strength: 0.75 });
    }
  }
  const accumScore = [idxPS, idxSC, idxSpring, idxST, idxSOS, idxLPS].filter((x) => x >= 0).length;
  const distScore = [idxPSY, idxBC, idxUT, idxSOW, idxLPSY].filter((x) => x >= 0).length;
  const accumConfidence = Math.round(accumScore / 6 * 100);
  const distConfidence = Math.round(distScore / 5 * 100);
  if (idxSOS !== -1 && idxLPS !== -1) {
    base.phase = "markup";
    base.confidenceScore = accumConfidence;
    base.phaseA = "PS/SC/AR";
    base.phaseB = "Spring/ST";
    base.phaseD = "SOS/LPS";
  } else if (idxSOW !== -1 && idxLPSY !== -1) {
    base.phase = "decline";
    base.confidenceScore = distConfidence;
    base.phaseA = "PSY/BC/AR";
    base.phaseB = "UT";
    base.phaseD = "SOW/LPSY";
  } else if (idxSOS !== -1) {
    base.phase = "markup";
    base.confidenceScore = accumConfidence;
    base.phaseA = "Accumulation";
    base.phaseD = "SOS breakout";
  } else if (idxSOW !== -1) {
    base.phase = "decline";
    base.confidenceScore = distConfidence;
    base.phaseA = "Distribution";
    base.phaseD = "SOW breakdown";
  } else if (idxSpring !== -1 && idxST !== -1) {
    base.phase = "test";
    base.confidenceScore = accumConfidence;
    base.phaseA = "Accumulation";
    base.phaseC = "Spring/ST completed";
  } else if (idxSpring !== -1) {
    base.phase = "spring";
    base.confidenceScore = accumConfidence;
    base.phaseC = "Spring detected";
  } else if (distScore > accumScore && distScore >= 2) {
    base.phase = "distribution";
    base.confidenceScore = distConfidence;
    base.phaseA = "PSY/BC detected";
  } else if (idxSC !== -1) {
    base.phase = "accumulation";
    base.confidenceScore = accumConfidence;
    base.phaseA = "PS/SC completed";
    base.phaseB = "AR in progress";
  } else {
    base.phase = "undetermined";
    base.confidenceScore = 0;
  }
  base.events = events;
  return base;
}

// src/lib/quant-core/wyckoff.ts
var WYCKOFF_STALE = { minBars: 20, rangeFactor: 1, awayHeights: 1 };
var WYCKOFF_RANGE = { maxWidthATR: 8, minBars: 30, maxBars: 80, recentBars: 120 };
function findTradingRange2(bars) {
  const n = bars.length;
  if (n < WYCKOFF_RANGE.minBars + 20) return null;
  for (let len3 = WYCKOFF_RANGE.maxBars; len3 >= WYCKOFF_RANGE.minBars; len3 -= 5) {
    for (let end = n - 1; end >= Math.max(WYCKOFF_RANGE.minBars, n - 1 - WYCKOFF_RANGE.recentBars); end--) {
      const start = end - len3 + 1;
      if (start < 20) continue;
      let hh = -Infinity;
      let ll = Infinity;
      const trs = [];
      for (let k = start; k <= end; k++) {
        hh = Math.max(hh, bars[k].high);
        ll = Math.min(ll, bars[k].low);
        trs.push(Math.max(bars[k].high - bars[k].low, Math.abs(bars[k].high - bars[k - 1].close), Math.abs(bars[k].low - bars[k - 1].close)));
      }
      const unit2 = [...trs].sort((x, y) => x - y)[Math.floor(trs.length / 2)];
      if (!(unit2 > 0) || (hh - ll) / unit2 > WYCKOFF_RANGE.maxWidthATR) continue;
      let displaced = false;
      for (let k = start; k <= end && !displaced; k++) if (Math.abs(bars[k].close - bars[k - 1].close) > 3 * unit2) displaced = true;
      if (displaced) continue;
      let s2 = start;
      while (s2 - 1 >= 20 && bars[s2 - 1].high <= hh + 0.5 * unit2 && bars[s2 - 1].low >= ll - 0.5 * unit2) s2--;
      return { start: s2, end, high: hh, low: ll };
    }
  }
  return null;
}
var avgVolBefore = (bars, i, w = 20) => {
  let s2 = 0;
  let c = 0;
  for (let j = Math.max(0, i - w); j < i; j++) {
    s2 += bars[j].volume;
    c++;
  }
  return c ? s2 / c : 0;
};
function classifyWyckoffV2(bars) {
  const base = { ...classifyWyckoffPhase([]), engine: "v2", asOf: bars.length ? bars[bars.length - 1].date : null };
  if (bars.length < WYCKOFF_RANGE.minBars + 20) return { ...base, status: "insufficient", statusReason: `C\u1EA7n \u2265 ${WYCKOFF_RANGE.minBars + 20} n\u1EBFn, c\xF3 ${bars.length}.` };
  const atr4 = atrSeries(bars, 14);
  const range = findTradingRange2(bars);
  if (!range) return { ...base, status: "insufficient", statusReason: "Kh\xF4ng t\xECm th\u1EA5y trading range (bi\xEAn \u2264 8\xD7 ATR, 30\u201380 n\u1EBFn, trong 120 n\u1EBFn g\u1EA7n nh\u1EA5t)." };
  const n = bars.length;
  const res = {
    ...base,
    rangeHigh: range.high,
    rangeLow: range.low,
    rangeStartDate: bars[range.start].date,
    rangeEndDate: bars[range.end].date
  };
  const ref = bars[Math.max(0, range.start - 20)].close;
  const priorDown = bars[range.start].close < ref * 0.97;
  const priorUp = bars[range.start].close > ref * 1.03;
  const events = [];
  const push = (event, k, price, strength) => {
    events.push({ event, date: bars[k].date, index: k, price, volume: bars[k].volume, strength });
    return k;
  };
  const replace = (event, prev, k, price, strength) => {
    const at = prev >= 0 ? events.findIndex((e) => e.event === event && e.index === prev) : -1;
    if (at >= 0) events.splice(at, 1);
    return push(event, k, price, strength);
  };
  const a = (k) => atr4[k] || 1;
  const backInsideAt = (k, side2) => {
    for (let j = k; j <= Math.min(n - 1, k + 3); j++) {
      if (side2 === "low" ? bars[j].close > range.low : bars[j].close < range.high) return j;
    }
    return -1;
  };
  const closesBackInside = (k, side2) => backInsideAt(k, side2) >= 0;
  let ps = -1, sc = -1, st = -1, spring = -1, sos = -1, lps = -1;
  for (let k = Math.max(1, range.start - 10); k < n; k++) {
    const b = bars[k];
    const av = avgVolBefore(bars, k);
    if (priorDown && ps < 0 && k <= range.start + 5 && b.volume > 1.5 * av && b.close > b.open) ps = push("PS", k, b.low, 0.6);
    if (priorDown && sc < 0 && k <= range.start + 10 && b.volume > 2 * av && b.close < bars[k - 1].close - a(k)) sc = push("SC", k, b.low, 0.9);
    if (sc >= 0 && st < 0 && k > sc + 2 && k <= range.end && Math.abs(b.low - bars[sc].low) <= a(k) && b.volume < bars[sc].volume) st = push("ST", k, b.low, 0.7);
    if (k > spring + 3 && k >= range.start + 5 && b.low < range.low && b.low >= range.low - 1.5 * a(k) && closesBackInside(k, "low")) spring = replace("Spring", spring, k, b.low, 0.8);
    if (k > sos + 5 && k > range.start + 5 && b.close > range.high + 0.25 * a(k) && bars[k - 1].close <= range.high + 0.25 * a(k) && b.volume >= 1.3 * av) sos = replace("SOS", sos, k, b.high, 0.85);
    if (sos >= 0 && lps < sos && k > sos && b.low >= range.high - 0.5 * a(k) && b.close < b.open && b.volume < av) lps = lps >= 0 ? replace("LPS", lps, k, b.low, 0.75) : push("LPS", k, b.low, 0.75);
  }
  let psy = -1, bc = -1, ut = -1, sow = -1, lpsy = -1;
  for (let k = Math.max(1, range.start - 10); k < n; k++) {
    const b = bars[k];
    const av = avgVolBefore(bars, k);
    if (priorUp && psy < 0 && k <= range.start + 5 && b.volume > 1.5 * av && b.close < b.open) psy = push("PSY", k, b.high, 0.6);
    if (priorUp && bc < 0 && k <= range.start + 10 && b.volume > 2 * av && b.close > bars[k - 1].close + a(k)) bc = push("BC", k, b.high, 0.9);
    if (k > ut + 3 && k >= range.start + 5 && b.high > range.high && b.high <= range.high + 1.5 * a(k) && closesBackInside(k, "high")) ut = replace("UT", ut, k, b.high, 0.8);
    if (k > sow + 5 && k > range.start + 5 && b.close < range.low - 0.25 * a(k) && b.volume >= 1.3 * av && bars[k - 1].close >= range.low - 0.25 * a(k)) sow = replace("SOW", sow, k, b.low, 0.85);
    if (sow >= 0 && lpsy < sow && k > sow && b.high <= range.low + 0.5 * a(k) && b.close > b.open && b.volume < av) lpsy = lpsy >= 0 ? replace("LPSY", lpsy, k, b.high, 0.75) : push("LPSY", k, b.high, 0.75);
  }
  const acc = [ps, sc, st, spring, sos, lps].filter((x) => x >= 0).length;
  const dis = [psy, bc, ut, sow, lpsy].filter((x) => x >= 0).length;
  const accPct = Math.round(acc / 6 * 100);
  const disPct = Math.round(dis / 5 * 100);
  res.springDate = spring >= 0 ? bars[spring].date : null;
  res.testDate = st >= 0 ? bars[st].date : null;
  res.markupDate = sos >= 0 ? bars[sos].date : null;
  res.declineDate = sow >= 0 ? bars[sow].date : null;
  const decisive = [
    { k: sos, phase: "markup" },
    { k: sow, phase: "decline" },
    { k: spring, phase: "spring" },
    { k: ut, phase: "distribution" }
  ].filter((x) => x.k >= 0).sort((x, y) => y.k - x.k)[0];
  if (decisive?.phase === "markup") {
    res.phase = "markup";
    res.confidenceScore = accPct;
    res.phaseD = lps > sos ? "SOS/LPS" : "SOS breakout";
  } else if (decisive?.phase === "decline") {
    res.phase = "decline";
    res.confidenceScore = disPct;
    res.phaseD = lpsy > sow ? "SOW/LPSY" : "SOW breakdown";
  } else if (decisive?.phase === "spring") {
    res.phase = st > spring ? "test" : "spring";
    res.confidenceScore = accPct;
    res.phaseC = sow >= 0 && sow < spring ? "Spring sau SOW (ph\xE1 v\u1EE1 th\u1EA5t b\u1EA1i)" : "Spring";
  } else if (decisive?.phase === "distribution") {
    res.phase = "distribution";
    res.confidenceScore = disPct;
    res.phaseC = sos >= 0 && sos < ut ? "UT sau SOS (ph\xE1 v\u1EE1 th\u1EA5t b\u1EA1i)" : "UT";
  } else if (dis > acc && dis >= 2) {
    res.phase = "distribution";
    res.confidenceScore = disPct;
  } else if (acc >= 2 || sc >= 0) {
    res.phase = "accumulation";
    res.confidenceScore = accPct;
  } else if (priorDown) {
    res.phase = "accumulation";
    res.confidenceScore = accPct;
    res.phaseB = "Trading range sau xu h\u01B0\u1EDBng gi\u1EA3m \u2014 ch\u01B0a c\xF3 Spring/SOS";
  } else if (priorUp) {
    res.phase = "distribution";
    res.confidenceScore = disPct;
    res.phaseB = "Trading range sau xu h\u01B0\u1EDBng t\u0103ng \u2014 ch\u01B0a c\xF3 UT/SOW";
  } else {
    res.phase = "undetermined";
    res.confidenceScore = 0;
  }
  const last = bars[n - 1].close;
  res.phaseE = last > range.high ? "Gi\xE1 hi\u1EC7n TR\xCAN range" : last < range.low ? "Gi\xE1 hi\u1EC7n D\u01AF\u1EDAI range \u2014 ch\u01B0a c\xF3 SOW \u0111\u1EE7 effort x\xE1c nh\u1EADn" : "Gi\xE1 hi\u1EC7n TRONG range";
  if (last < range.low && sow >= 0 && sow === Math.max(sos, sow, spring, ut)) res.phaseE = "Gi\xE1 hi\u1EC7n D\u01AF\u1EDAI range (sau SOW)";
  for (const e of events) {
    const ci = e.event === "Spring" ? backInsideAt(e.index, "low") : e.event === "UT" ? backInsideAt(e.index, "high") : e.index;
    e.confirmedIndex = ci >= 0 ? ci : null;
    e.confirmedDate = ci >= 0 ? bars[ci].date : null;
  }
  res.events = events.sort((x, y) => x.index - y.index);
  res.evidence = wyckoffEvidence(bars, range, res.events);
  for (const sp of res.evidence.springs) {
    const e = res.events.find((x) => x.index === sp.index && (x.event === "Spring" || x.event === "UT"));
    if (e) e.label = `${e.event}#${sp.kind}`;
  }
  const lastIdx = n - 1;
  const rangeLen = range.end - range.start + 1;
  const limit = Math.max(WYCKOFF_STALE.minBars, Math.round(WYCKOFF_STALE.rangeFactor * rangeLen));
  const height = Math.max(1e-9, range.high - range.low);
  const springCi = spring >= 0 ? backInsideAt(spring, "low") : -1;
  const utCi = ut >= 0 ? backInsideAt(ut, "high") : -1;
  let springBroken = null;
  let utBroken = null;
  if (spring >= 0) {
    for (let j = Math.max(spring + 1, springCi); j <= lastIdx; j++) if (bars[j].close < bars[spring].low) {
      springBroken = j;
      break;
    }
  }
  if (ut >= 0) {
    for (let j = Math.max(ut + 1, utCi); j <= lastIdx; j++) if (bars[j].close > bars[ut].high) {
      utBroken = j;
      break;
    }
  }
  const decisiveIdx = decisive ? decisive.phase === "spring" ? Math.max(decisive.k, springCi) : decisive.phase === "distribution" ? Math.max(decisive.k, utCi) : decisive.k : null;
  const anchor = decisiveIdx ?? range.end;
  const age = lastIdx - anchor;
  const bullish = res.phase === "spring" || res.phase === "test" || res.phase === "markup" || res.phase === "accumulation";
  const bearish = res.phase === "distribution" || res.phase === "decline";
  const awayBelow = last < range.low - WYCKOFF_STALE.awayHeights * height;
  const awayAbove = last > range.high + WYCKOFF_STALE.awayHeights * height;
  const fmt7 = (v) => Math.round(v).toLocaleString("vi-VN");
  let staleReason = null;
  if (res.phase !== "undetermined") {
    if ((res.phase === "spring" || res.phase === "test") && springBroken != null) {
      staleReason = `Spring ${bars[spring].date} \u0111\xE3 b\u1ECB ph\xE1: \u0111\xF3ng c\u1EEDa d\u01B0\u1EDBi \u0111\xE1y Spring (${fmt7(bars[spring].low)}) ng\xE0y ${bars[springBroken].date}.`;
    } else if (res.phase === "distribution" && decisive?.phase === "distribution" && utBroken != null) {
      staleReason = `UT ${bars[ut].date} \u0111\xE3 b\u1ECB ph\xE1: \u0111\xF3ng c\u1EEDa tr\xEAn \u0111\u1EC9nh UT (${fmt7(bars[ut].high)}) ng\xE0y ${bars[utBroken].date}.`;
    } else if (age > limit) {
      staleReason = `S\u1EF1 ki\u1EC7n quy\u1EBFt \u0111\u1ECBnh cu\u1ED1i c\xE1ch \u0111\xE2y ${age} n\u1EBFn, qu\xE1 th\u1EDDi h\u1EA1n hi\u1EC7u l\u1EF1c ${limit} n\u1EBFn (= max(20, \u0111\u1ED9 d\xE0i range ${rangeLen} n\u1EBFn)).`;
    } else if (bullish && awayBelow || bearish && awayAbove) {
      staleReason = `Gi\xE1 hi\u1EC7n \u0111\xE3 r\u1EDDi ${awayBelow ? "xu\u1ED1ng d\u01B0\u1EDBi" : "l\xEAn tr\xEAn"} range qu\xE1 1 l\u1EA7n \u0111\u1ED9 r\u1ED9ng range, ng\u01B0\u1EE3c chi\u1EC1u pha ${WYCKOFF_PHASE_LABEL[res.phase]}.`;
    }
  }
  res.checks = [
    { label: "C\xF3 xu h\u01B0\u1EDBng tr\u01B0\u1EDBc range (gi\u1EA3m \u2192 t\xEDch lu\u1EF9 / t\u0103ng \u2192 ph\xE2n ph\u1ED1i)", ok: priorDown || priorUp },
    { label: "Climax (SC/BC) v\u1EDBi KL \u2265 2\xD7 TB20", ok: sc >= 0 || bc >= 0 },
    { label: "Spring/UT: th\u1EE7ng bi\xEAn \u2264 1,5 ATR r\u1ED3i \u0111\xF3ng c\u1EEDa tr\u1EDF l\u1EA1i trong range", ok: spring >= 0 || ut >= 0 },
    { label: "SOS/SOW: \u0111\xF3ng c\u1EEDa v\u01B0\u1EE3t bi\xEAn \xB1 0,25 ATR v\u1EDBi KL \u2265 1,3\xD7 TB20", ok: sos >= 0 || sow >= 0 },
    { label: `S\u1EF1 ki\u1EC7n quy\u1EBFt \u0111\u1ECBnh c\xF2n hi\u1EC7u l\u1EF1c (\u2264 ${limit} n\u1EBFn, ch\u01B0a b\u1ECB ph\xE1)`, ok: res.phase === "undetermined" ? null : staleReason == null }
  ];
  res.caveats = [
    "Engine v2 t\xECm range theo \u0111\u1ED9 n\xE9n (bi\xEAn \u2264 8\xD7 ATR), kh\xF4ng theo chu\u1ED7i SC \u2192 AR \u2192 ST c\u1EE7a Phase A.",
    "Spring/UT ch\u1EC9 nh\u1EADn ra khi gi\xE1 th\u1EE7ng bi\xEAn c\u1EE7a range \u0111\xE3 ch\u1ECDn \u2014 range c\xF3 th\u1EC3 kh\xE1c range ng\u01B0\u1EDDi ph\xE2n t\xEDch v\u1EBD tay."
  ];
  if (staleReason) {
    res.historical = {
      phase: res.phase,
      wyckoffPhase: null,
      kind: bullish ? "accumulation" : "distribution",
      status: "stale",
      rangeHigh: range.high,
      rangeLow: range.low,
      startDate: bars[range.start].date,
      endDate: bars[range.end].date,
      reason: staleReason
    };
    res.phase = "undetermined";
    res.status = "historical";
    res.statusReason = staleReason;
  } else {
    res.status = res.phase === "undetermined" ? "insufficient" : "active";
    res.statusReason = res.phase === "undetermined" ? "C\xF3 trading range nh\u01B0ng ch\u01B0a \u0111\u1EE7 s\u1EF1 ki\u1EC7n / b\u1ED1i c\u1EA3nh \u0111\u1EC3 x\xE1c \u0111\u1ECBnh pha." : `S\u1EF1 ki\u1EC7n quy\u1EBFt \u0111\u1ECBnh c\xE1ch \u0111\xE2y ${age} n\u1EBFn (hi\u1EC7u l\u1EF1c \u2264 ${limit}).`;
  }
  return res;
}

// src/lib/quant-core/wyckoffV3/wyckoffGet.js
var DEFAULTS = {
  atrN: 14,
  volBase: 50,
  // bối cảnh xu hướng trước đó
  trendLookback: 30,
  trendMinATR: 4,
  trendMinER: 0.25,
  // Phase A
  scVol: 2,
  scChainVol: 2,
  scSpread: 1.3,
  scLowLookback: 20,
  // SC: KLGD đột biến + biên rộng, hoặc chuỗi nến KLGD lớn thân hẹp
  psVol: 1.3,
  psLookback: 25,
  // PS: vài nến KLGD > trung bình
  arMinBars: 2,
  arMaxBars: 10,
  arPullbackFrac: 0.3,
  arMinRiseATR: 1.5,
  // AR: nhịp tăng 2–3 ngày
  stMaxBars: 60,
  stZoneFrac: 0.15,
  stBreakFrac: 0.1,
  stVolRatio: 0.8,
  // Phase B/C
  minBarsB: 12,
  // thủng đáy trước ngưỡng này = SOW trong B, sau ngưỡng = Spring/Shakeout (Phase C)
  falseBreakBars: 3,
  // số nến tối đa để coi là "quay lại ngay"
  breachMaxBars: 4,
  // số nến đóng dưới hỗ trợ tối đa vẫn coi là Spring/Shakeout
  lowVol: 0.8,
  highVol: 1.5,
  // KLGD thấp / lớn hơn trung bình (so với trung bình volBase nến)
  testMaxBars: 25,
  testZoneFrac: 0.25,
  testRallyFrac: 0.35,
  // Test chỉ tính sau khi giá đã hồi ≥ testRallyFrac × độ rộng TR
  // Phase D/E
  sosSpread: 1.3,
  sosVol: 1.2,
  sosHold: 3,
  sosFailFrac: 0.5,
  lpsMaxRetraceFrac: 0.5,
  buaMinBars: 3,
  buaMaxRangeATR: 3,
  // Quản lý lệnh: tài liệu dùng "5–10 pip" (forex). Với cổ phiếu dùng ATR/%.
  stop: { mode: "atr", value: 0.25 },
  // 'atr' | 'pct' | 'abs'
  poeSizes: [50, 30, 20],
  // % vị thế chuẩn cho POE#1, #2, #3 (tài liệu)
  // vùng đi ngang tổng quát (tái tích lũy / tái phân phối, không có SC/BC rõ)
  rangeMinBars: 25,
  rangeER: 0.3,
  rangeMaxATR: 12,
  allowNoVolume: false,
  // [GQ] hết hiệu lực: không có sự kiện xác nhận mới trong staleFactor × độ dài cấu trúc (tối thiểu staleMinBars nến),
  // hoặc giá đóng cửa cách biên TR quá awayHeights × độ rộng TR mà không có SOS/SOW xác nhận.
  staleFactor: 1,
  staleMinBars: 20,
  awayHeights: 1
};
var R = (x, d = 2) => x == null || !isFinite(x) ? x : +x.toFixed(d);
var merge = (a, b) => {
  const o = { ...a };
  for (const k in b) o[k] = b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) ? merge(a[k] || {}, b[k]) : b[k];
  return o;
};
var mirrorCandles = (c) => c.map((x) => ({ ...x, open: -x.open, close: -x.close, high: -x.low, low: -x.high }));
function atrSeries2(c, n = 14) {
  const out = new Array(c.length).fill(NaN);
  let sum = 0, prev = NaN;
  for (let i = 0; i < c.length; i++) {
    const tr = i === 0 ? c[i].high - c[i].low : Math.max(c[i].high - c[i].low, Math.abs(c[i].high - c[i - 1].close), Math.abs(c[i].low - c[i - 1].close));
    if (i < n) {
      sum += tr;
      if (i === n - 1) {
        prev = sum / n;
        out[i] = prev;
      }
    } else {
      prev = (prev * (n - 1) + tr) / n;
      out[i] = prev;
    }
  }
  return out;
}
var hasVolume = (c) => c.length > 0 && c.every((x) => Number.isFinite(x.volume));
function barMetrics(c, o = DEFAULTS) {
  const n = c.length, atr4 = atrSeries2(c, o.atrN), hv = hasVolume(c);
  const volRel = new Array(n).fill(1), spreadRel = new Array(n).fill(1), clv2 = new Array(n).fill(0), body = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    if (hv) {
      const a = Math.max(0, i - o.volBase), cnt = i - a;
      if (cnt >= 5) {
        let t = 0;
        for (let j = a; j < i; j++) t += c[j].volume;
        volRel[i] = c[i].volume / (t / cnt || 1);
      }
    }
    const rng2 = c[i].high - c[i].low, ref = i > 0 && isFinite(atr4[i - 1]) ? atr4[i - 1] : atr4[i];
    spreadRel[i] = ref > 0 ? rng2 / ref : 1;
    clv2[i] = rng2 > 0 ? (2 * c[i].close - c[i].high - c[i].low) / rng2 : 0;
    body[i] = rng2 > 0 ? Math.abs(c[i].close - c[i].open) / rng2 : 0;
  }
  return { atr: atr4, volRel, spreadRel, clv: clv2, body, hasVolume: hv };
}
var er = (c, i, L) => {
  let path = 0;
  for (let k = i - L + 1; k <= i; k++) path += Math.abs(c[k].close - c[k - 1].close);
  return path > 0 ? Math.abs(c[i].close - c[i - L].close) / path : 0;
};
function priorTrend(c, m, i, o = DEFAULTS) {
  const L = o.trendLookback;
  if (i < L) return { dir: 0 };
  const net = (c[i].close - c[i - L].close) / (m.atr[i] || 1), e = er(c, i, L);
  return { dir: e >= o.trendMinER && net <= -o.trendMinATR ? -1 : e >= o.trendMinER && net >= o.trendMinATR ? 1 : 0, netATR: net, er: e };
}
var stopBuf = (m, o, i, price) => o.stop.mode === "atr" ? o.stop.value * (m.atr[Math.min(i, m.atr.length - 1)] || 0) : o.stop.mode === "pct" ? o.stop.value * Math.abs(price) : o.stop.value;
function isClimax(c, m, i, o = DEFAULTS) {
  if (i < Math.max(o.trendLookback, o.scLowLookback) || i < 3) return false;
  if (priorTrend(c, m, i, o).dir !== -1) return false;
  for (let j = i - o.scLowLookback; j < i; j++) if (c[j].low < c[i].low) return false;
  const chain = (m.volRel[i] + m.volRel[i - 1] + m.volRel[i - 2]) / 3 >= o.scChainVol;
  return m.volRel[i] >= o.scVol && m.spreadRel[i] >= o.scSpread || chain;
}
function findPS(c, m, iSC, o) {
  const out = [];
  for (let k = Math.max(2, iSC - o.psLookback); k < iSC - 2; k++)
    if (m.volRel[k] >= o.psVol && c[k].low <= Math.min(c[k - 1].low, c[k - 2].low, c[k + 1].low, c[k + 2].low)) out.push(k);
  return out.slice(-2);
}
function trendlineBreak(c, iSC, iAR, resPrice) {
  const sw = [];
  for (let k = Math.max(2, iSC - 40); k < iSC - 2; k++)
    if (c[k].high >= Math.max(c[k - 1].high, c[k - 2].high, c[k + 1].high, c[k + 2].high)) sw.push(k);
  if (sw.length < 2) return false;
  const a = sw[sw.length - 2], b = sw[sw.length - 1];
  if (c[b].high >= c[a].high) return false;
  const slope2 = (c[b].high - c[a].high) / (b - a);
  return resPrice > c[b].high + slope2 * (iAR - b);
}
function buildPhaseA(c, m, iSC0, o, endI) {
  let iSC = iSC0, sup = c[iSC].low, j = iSC + 1, hi = -Infinity, iAR = -1, arEnd = iSC, broke = false;
  while (j <= endI && j <= iSC + o.arMaxBars) {
    if (c[j].low < sup) {
      iSC = j;
      sup = c[j].low;
      hi = -Infinity;
      iAR = -1;
      arEnd = j;
      j++;
      continue;
    }
    if (c[j].high > hi) {
      hi = c[j].high;
      iAR = j;
    }
    arEnd = j;
    if (j - iSC >= o.arMinBars && c[j].close < hi - o.arPullbackFrac * (hi - sup)) {
      broke = true;
      break;
    }
    j++;
  }
  if (iAR < 0) return { provisional: true, iSC, sup };
  const arProvisional = !broke && j > endI;
  const h = hi - sup;
  if (!arProvisional && h < o.arMinRiseATR * (m.atr[iSC] || 1)) return { demoted: arEnd };
  const st = { iSC, sup, iAR, res: hi, h, arEnd, arProvisional, ciA: arProvisional ? null : arEnd };
  if (arProvisional) return st;
  let iST = -1, ciST = null, rallied = false;
  for (let k = arEnd + 1; k <= Math.min(endI, arEnd + o.stMaxBars); k++) {
    if (c[k].close > hi) {
      rallied = true;
      break;
    }
    if (c[k].low <= sup + o.stZoneFrac * h) {
      if (c[k].close < sup - o.stBreakFrac * h) {
        if (k + 1 > endI) break;
        if (c[k + 1].close < sup) return { demoted: k };
        continue;
      }
      iST = k;
      let q = k + 1;
      for (; q <= Math.min(endI, k + 3) && c[q].low <= sup + o.stZoneFrac * h; q++) if (c[q].low < c[iST].low) iST = q;
      ciST = q <= endI && q <= k + 3 ? q : q === k + 4 ? k + 3 : null;
      break;
    }
  }
  st.iST = iST;
  st.ciST = ciST;
  st.iStart = iST >= 0 ? iST : arEnd;
  st.aComplete = ciST != null || iST < 0 && (rallied || arEnd + o.stMaxBars <= endI);
  return st;
}
function breachBelow(c, m, i0, sup, o, endI) {
  let n = 0, iLow = i0, low = Infinity, vsum = 0, last = i0 - 1;
  for (let j = i0; ; j++) {
    if (j > endI) return { complete: false, n, iLow, low, last, volMean: n ? vsum / n : 1 };
    if (j - i0 >= o.breachMaxBars) return { complete: true, recovered: false, n, iLow, low, last, at: j - 1, volMean: vsum / n };
    if (c[j].low < low) {
      low = c[j].low;
      iLow = j;
    }
    if (c[j].close < sup) {
      n++;
      last = j;
      vsum += m.volRel[j];
    } else return { complete: true, recovered: true, n, iRec: j, iLow, low, last, volMean: n ? vsum / n : 1 };
  }
}
function breachAbove(c, i0, res, o, endI) {
  let n = 0, iHigh = i0, high = -Infinity;
  for (let j = i0; ; j++) {
    if (j > endI) return { complete: false, n, iHigh, high };
    if (c[j].high > high) {
      high = c[j].high;
      iHigh = j;
    }
    if (c[j].close > res) {
      n++;
      if (n > o.falseBreakBars) return { complete: true, returned: false, n, iHigh, high, at: j };
    } else return { complete: true, returned: true, n, iRet: j, iHigh, high };
  }
}
function classifySpring(ep, o = DEFAULTS) {
  if (ep.n >= 3 || ep.volMean >= o.highVol) return "SHAKEOUT";
  if (ep.volMean < o.lowVol && ep.n <= 2) return "SPRING_3";
  return "SPRING_2";
}
function supplyReading(v, o = DEFAULTS) {
  if (v < o.lowVol) return "KLGD th\u1EA5p: cung \u0111\xE3 c\u1EA1n, kh\xF4ng c\xF2n c\u1EA3n tr\u1EDF nh\u1ECBp t\u0103ng";
  if (v >= o.highVol) return "KLGD l\u1EDBn: c\u1EA3nh b\xE1o nh\u1ECBp gi\u1EA3m m\u1EDBi, c\u1EA7n th\u1EADn tr\u1ECDng";
  return "KLGD trung b\xECnh: c\xF3 th\u1EC3 c\xF2n nhi\u1EC1u l\u1EA7n ki\u1EC3m \u0111\u1ECBnh cung n\u1EEFa";
}
function runB2E(c, m, tr, o, endI) {
  const sup = tr.sup, res = tr.res, h = res - sup, zone = sup + o.testZoneFrac * h, mid = sup + 0.5 * h;
  const ev = [], poes = [];
  const add = (type, i2, price, x = {}) => {
    const e = { type, i: i2, ci: i2, time: c[i2].time, price, volRel: R(m.volRel[i2]), spreadRel: R(m.spreadRel[i2]), ...x };
    ev.push(e);
    return e;
  };
  const buf = (i2, p) => stopBuf(m, o, i2, p);
  const poe = (n, i2, entry, stop, note) => poes.push({ poe: n, i: i2, time: c[i2].time, entry, stop, sizePct: o.poeSizes[n - 1], note });
  const fin4 = (x) => ({ events: ev, poes, ...x });
  let i = tr.iStart + 1, phase = "B", spring = null, springType = null, test = null, testRev = -1, springHigh = -Infinity;
  let sos = -1, sosWeak = false, status = "active", endIndex = endI, noSpringPath = false;
  while (i <= endI) {
    const b = c[i];
    if (b.close < sup) {
      const ep = breachBelow(c, m, i, sup, o, endI);
      if (!ep.complete) {
        add("SPRING_PENDING", ep.iLow, ep.low, { ci: null, closesBelow: ep.n, note: "\u0111ang d\u01B0\u1EDBi h\u1ED7 tr\u1EE3, ch\u01B0a r\xF5 l\xE0 Spring hay ph\xE1 v\u1EE1" });
        phase = i - tr.iStart >= o.minBarsB ? "C" : "B";
        i = endI + 1;
        break;
      }
      if (!ep.recovered) {
        add("BREAKDOWN", ep.iLow, ep.low, { ci: ep.at, closesBelow: ep.n, note: "kh\xF4ng quay l\u1EA1i TR \u2192 kh\xF4ng ph\u1EA3i Spring; c\u1EA5u tr\xFAc t\xEDch l\u0169y b\u1ECB ph\xE1 v\u1EE1" });
        return fin4({ phase, status: "broken-down", endIndex: ep.at });
      }
      if (i - tr.iStart < o.minBarsB) {
        add("SOW_B", ep.iLow, ep.low, { ci: ep.iRec, closesBelow: ep.n, volMean: R(ep.volMean) });
        i = ep.iRec + 1;
        continue;
      }
      spring = ep;
      break;
    }
    if (b.high > res) {
      const ep = breachAbove(c, i, res, o, endI);
      if (!ep.complete) {
        i = endI + 1;
        break;
      }
      if (ep.returned) {
        add("UTA", ep.iHigh, ep.high, { ci: ep.iRet, closesAbove: ep.n });
        i = ep.iRet + 1;
        continue;
      }
      noSpringPath = true;
      sos = -2;
      break;
    }
    if (i + 2 <= endI && b.close >= sup && b.low <= zone && b.low <= Math.min(c[i - 1].low, c[i - 2].low, c[i + 1].low, c[i + 2].low))
      add("ST", i, b.low, { ci: i + 2, inPhase: "B", volVsSC: tr.scVol ? R(m.volRel[i] / tr.scVol) : null });
    i++;
  }
  let jStart = i;
  if (spring) {
    springType = classifySpring(spring, o);
    phase = "C";
    add(springType, spring.iLow, spring.low, { ci: spring.iRec, closesBelow: spring.n, volMean: R(spring.volMean), supply: supplyReading(spring.volMean, o), recoveredAt: spring.iRec });
    const stopSpring = spring.low - buf(spring.iRec, spring.low);
    if (springType === "SPRING_3" && spring.iRec === spring.last + 1) poe(1, spring.iRec, c[spring.iRec].close, stopSpring, "POE#1: n\u1EBFn x\xE1c nh\u1EADn \u0111\xF3ng l\u1EA1i trong TR (Spring #3)");
    springHigh = c[spring.iRec].high;
    let cand = -1;
    const tEnd = Math.min(endI, spring.iRec + o.testMaxBars);
    let k = spring.iRec + 1;
    for (; k <= tEnd; k++) {
      const bk = c[k];
      if (bk.close < sup && bk.low < spring.low) {
        add("SPRING_FAIL", k, bk.low, { note: "th\u1EE7ng \u0111\xE1y Spring \u2192 Spring th\u1EA5t b\u1EA1i (SOW)" });
        return fin4({ phase, status: "failed", endIndex: k, spring, springType });
      }
      if (bk.close > res) break;
      if (cand < 0) {
        springHigh = Math.max(springHigh, bk.high);
        if (springHigh >= sup + o.testRallyFrac * h && bk.low <= zone && bk.low >= spring.low) cand = k;
      } else {
        if (bk.low < c[cand].low && bk.low >= spring.low) cand = k;
        if (bk.close > c[cand].high) {
          test = cand;
          testRev = k;
          break;
        }
      }
    }
    if (test != null && test >= 0) {
      add("TEST", test, c[test].low, { ci: testRev, higherLow: c[test].low > spring.low, volVsSpring: R(m.volRel[test] / Math.max(1e-9, spring.volMean)), lowVolume: m.volRel[test] < 1 });
      if (springType !== "SPRING_3") poe(1, testRev, c[testRev].close, stopSpring, `POE#1: \u0111\xE1y sau cao h\u01A1n x\xE1c nh\u1EADn nh\u1ECBp test (${springType === "SHAKEOUT" ? "Shakeout" : "Spring #2"})`);
      jStart = testRev + 1;
    } else jStart = spring.iRec + 1;
    for (let q = Math.max(k, spring.iRec + 1); q <= endI; q++) {
      if (c[q].close > res) break;
      if (c[q].close < spring.low) {
        add("SPRING_FAIL", q, c[q].low, { note: "\u0111\xF3ng c\u1EEDa d\u01B0\u1EDBi \u0111\xE1y Spring \u2192 Spring th\u1EA5t b\u1EA1i" });
        return fin4({ phase, status: "failed", endIndex: q, spring, springType });
      }
    }
    const lowRef = test != null && test >= 0 ? c[test].low : spring.low;
    for (let q = jStart; q <= endI; q++) if (c[q].close > springHigh) {
      poe(2, q, c[q].close, lowRef - buf(q, lowRef), "POE#2: breakout v\u01B0\u1EE3t \u0111\u1EC9nh nh\u1ECBp h\u1ED3i sau Spring");
      break;
    }
  }
  const strong = (j) => c[j].close > res && m.spreadRel[j] >= o.sosSpread && m.volRel[j] >= o.sosVol;
  let sosCi = null;
  if (sos === -2) {
    for (let j = i; j <= endI; j++) if (c[j].close > res) {
      sos = j;
      sosWeak = !strong(j);
      let q = j;
      for (; q <= Math.min(endI, j + o.falseBreakBars) && c[q].close > res; q++) if (strong(q)) {
        sos = q;
        sosWeak = false;
        break;
      }
      sosCi = !sosWeak ? sos : q <= endI ? Math.min(q, j + o.falseBreakBars) : null;
      break;
    }
  } else if (spring || phase === "B") {
    sos = -1;
    for (let j = jStart; j <= endI; j++) if (strong(j)) {
      sos = j;
      sosCi = j;
      break;
    }
  }
  let buaInfo = null, e5 = -1;
  if (sos >= 0) {
    add("SOS", sos, c[sos].close, { ci: sosCi, weak: sosWeak, noSpring: noSpringPath, holdUntil: sos + o.sosHold, note: "v\u01B0\u1EE3t kh\xE1ng c\u1EF1, bi\xEAn r\u1ED9ng, KLGD t\u0103ng" });
    phase = "D";
    for (let k = sos + 1; k <= Math.min(endI, sos + o.sosHold); k++) if (c[k].close < sup + o.sosFailFrac * h) {
      add("SOS_FAIL", k, c[k].close, { note: "SOS th\u1EA5t b\u1EA1i: quay s\xE2u v\xE0o TR \u2192 Spring/SOS kh\xF4ng th\xE0nh (SOW), h\u01B0\u1EDBng t\xEDch l\u0169y b\u1ECB v\xF4 hi\u1EC7u" });
      return fin4({ phase, status: "failed", endIndex: k, spring, springType, sos });
    }
    let iPeak = sos, peak2 = c[sos].high;
    for (let k = sos + 1; k <= endI; k++) {
      if (c[k].close < sup + o.sosFailFrac * h) {
        add("STRUCTURE_FAIL", k, c[k].close, { note: "\u0111\xF3ng c\u1EEDa s\xE2u v\xE0o TR (d\u01B0\u1EDBi gi\u1EEFa TR) sau SOS \u2192 ph\xE1 v\u1EE1 th\u1EA5t b\u1EA1i, c\u1EA5u tr\xFAc t\xEDch l\u0169y b\u1ECB v\xF4 hi\u1EC7u" });
        return fin4({ phase, status: "failed", endIndex: k, spring, springType, sos });
      }
      if (c[k].close > peak2) {
        if (k - iPeak >= 2) {
          const w = buaStats(c, m, iPeak + 1, k - 1, peak2, res, o);
          buaInfo = { ...w, i0: iPeak + 1, i1: k - 1 };
          add("BUA", w.iLow, w.low, { ci: k, buaType: w.type, bars: w.n, high: peak2, volMean: R(w.volMean), expectedDuration: w.duration, rangeATR: R(w.rangeATR) });
          const refLow = test != null && test >= 0 ? c[test].low : spring ? spring.low : sup;
          if (w.low > refLow && m.volRel[w.iLow] < 1 && peak2 - w.low <= o.lpsMaxRetraceFrac * (peak2 - sup)) add("LPS", w.iLow, w.low, { ci: k, note: "\u0111\xE1y sau cao h\u01A1n, KLGD th\u1EA5p" });
          add("E_BREAKOUT", k, c[k].close, { note: "ph\xE1 kh\u1ECFi BUA \u2192 xu h\u01B0\u1EDBng t\u0103ng \u0111\u01B0\u1EE3c x\xE1c nh\u1EADn (Phase E)" });
          poe(3, k, c[k].close, w.low - buf(k, w.low), "POE#3: breakout kh\u1ECFi BUA; d\u1EDDi to\xE0n b\u1ED9 SL l\xEAn \u0111\xE1y BUA");
          e5 = k;
          phase = "E";
          break;
        }
        peak2 = c[k].high;
        iPeak = k;
      } else if (c[k].high > peak2) {
        peak2 = c[k].high;
        iPeak = k;
      }
    }
    if (e5 < 0 && endI - iPeak >= 1) {
      const w = buaStats(c, m, iPeak + 1, endI, peak2, res, o);
      buaInfo = { ...w, i0: iPeak + 1, i1: endI, forming: true };
      add("BUA_FORMING", w.iLow, w.low, { ci: null, buaType: w.type, bars: w.n, high: peak2, volMean: R(w.volMean), expectedDuration: w.duration, note: "BUA \u0111ang h\xECnh th\xE0nh; POE#3 khi gi\xE1 ph\xE1 l\xEAn kh\u1ECFi \u0111\u1EC9nh BUA" });
    }
  }
  const out = { phase, status: e5 >= 0 ? "completed" : status, endIndex: e5 >= 0 ? e5 : endI, spring, springType, test, sos: sos >= 0 ? sos : null, bua: buaInfo, e5, noSpringPath };
  ev.sort((a, b) => a.i - b.i);
  return fin4(out);
}
function buaStats(c, m, i0, i1, peak2, res, o) {
  let lo = Infinity, iLow = i0, vs = 0;
  for (let k = i0; k <= i1; k++) {
    if (c[k].low < lo) {
      lo = c[k].low;
      iLow = k;
    }
    vs += m.volRel[k];
  }
  const n = i1 - i0 + 1, atr4 = m.atr[i1] || 1, volMean = vs / n, range = peak2 - lo;
  const type = lo < res ? "deep-into-TR" : n >= o.buaMinBars && range <= o.buaMaxRangeATR * atr4 ? "mini-TR" : "shallow-pullback";
  return { n, low: lo, iLow, volMean, type, rangeATR: range / atr4, duration: volMean < 1 ? "ng\u1EAFn (KLGD th\u1EA5p)" : volMean >= o.highVol ? "d\xE0i (KLGD l\u1EDBn)" : "trung b\xECnh" };
}
function classifyVariant(c, m, tr, run, o) {
  const h = tr.res - tr.sup, a = tr.iStart, b = run.spring ? run.spring.iLow : run.sos != null ? run.sos : c.length - 1;
  if (run.spring) return { variant: "conventional", note: "C\xF3 Spring/Shakeout (m\xF4 h\xECnh ti\xEAu chu\u1EA9n)" };
  const sowCount = run.events.filter((e) => e.type === "SOW_B").length;
  if (sowCount >= 2) return { variant: "continuous-weakness", note: "Nhi\u1EC1u SOW li\xEAn ti\u1EBFp, h\u1ED7 tr\u1EE3 b\u1ECB \u0111\u1EA9y th\u1EA5p d\u1EA7n" };
  if (b - a < 9) return { variant: "unspecified", note: "Phase B qu\xE1 ng\u1EAFn \u0111\u1EC3 ph\xE2n lo\u1EA1i" };
  const third = Math.floor((b - a) / 3), lowOf = (x, y) => Math.min(...c.slice(x, y + 1).map((z) => z.low));
  const l1 = lowOf(a, a + third), l3 = lowOf(b - third, b), rise = (l3 - l1) / h;
  if (rise >= 0.35) return { variant: "extra-strength", note: "\u0110\xE1y n\xE2ng cao m\u1EA1nh, kh\xF4ng c\u1EA7n Spring" };
  if (rise >= 0.15) return { variant: "absorption-at-higher-level", note: "H\u1EA5p th\u1EE5 cung \u1EDF v\xF9ng gi\xE1 cao h\u01A1n, kh\xF4ng c\xF3 SOW/Spring" };
  return { variant: "unspecified", note: "" };
}
function scanSC(c, m, o, endI) {
  const out = [];
  let i = Math.max(o.trendLookback, o.scLowLookback);
  while (i <= endI) {
    if (!isClimax(c, m, i, o)) {
      i++;
      continue;
    }
    const st = buildPhaseA(c, m, i, o, endI);
    if (st.demoted) {
      i = st.demoted + 1;
      continue;
    }
    if (st.provisional) {
      out.push({ st, run: { events: [], poes: [], phase: "A", status: "active", endIndex: endI }, provisional: true });
      break;
    }
    if (st.arProvisional || !st.aComplete) {
      out.push({ st, run: { events: [], poes: [], phase: "A", status: "active", endIndex: endI } });
      break;
    }
    st.scVol = m.volRel[st.iSC];
    const run = runB2E(c, m, st, o, endI);
    out.push({ st, run });
    if (run.status === "active") break;
    i = run.endIndex + 1;
  }
  return out;
}
var DIST_NAMES = {
  PS: "PSY",
  SC: "BC",
  AR: "AR",
  ST: "ST",
  UTA: "SOW_B",
  SOW_B: "UT",
  SPRING_3: "UT_3",
  SPRING_2: "UT_2",
  SHAKEOUT: "UTAD",
  SPRING_PENDING: "UT_PENDING",
  SPRING_FAIL: "UT_FAIL",
  BREAKDOWN: "BREAKOUT_UP",
  TEST: "TEST",
  SOS: "SOW",
  SOS_FAIL: "SOW_FAIL",
  LPS: "LPSY",
  BUA: "BUA",
  BUA_FORMING: "BUA_FORMING",
  E_BREAKOUT: "E_BREAKDOWN",
  STRUCTURE_FAIL: "STRUCTURE_FAIL"
};
function assemble(kind, long, c, m, o, st, run, extra = {}) {
  const sgn = long ? 1 : -1, name = (t) => long ? t : DIST_NAMES[t] || t;
  const A = [];
  if (st.iSC != null && !extra.generic) {
    findPS(c, m, st.iSC, o).forEach((k) => A.push({ type: "PS", i: k, ci: st.ciST ?? null, price: c[k].low, volRel: R(m.volRel[k]) }));
    A.push({ type: "SC", i: st.iSC, ci: st.ciST ?? null, price: st.sup, volRel: R(m.volRel[st.iSC]), spreadRel: R(m.spreadRel[st.iSC]) });
    if (st.iAR != null) A.push({ type: "AR", i: st.iAR, ci: st.ciST ?? null, price: st.res, provisional: !!st.arProvisional });
    if (st.iST >= 0) A.push({ type: "ST", i: st.iST, ci: st.ciST, price: c[st.iST].low, volRel: R(m.volRel[st.iST]), volVsSC: R(m.volRel[st.iST] / (m.volRel[st.iSC] || 1)), lowerVolume: m.volRel[st.iST] < m.volRel[st.iSC] * o.stVolRatio, inPhase: "A" });
  }
  const mirrorNote = (n) => long || !n ? n : n.replace(/tích lũy/g, "ph\xE2n ph\u1ED1i").replace(/Spring/g, "Upthrust").replace(/SOS/g, "SOW").replace(/hỗ trợ/g, "kh\xE1ng c\u1EF1").replace(/dưới/g, "\xA7TREN\xA7").replace(/trên/g, "d\u01B0\u1EDBi").replace(/§TREN§/g, "tr\xEAn").replace(/đáy/g, "\u0111\u1EC9nh").replace(/tăng/g, "gi\u1EA3m");
  const events = [...A, ...run.events].sort((a, b) => a.i - b.i).map((e) => ({ ...e, time: c[e.i].time, type: name(e.type), price: sgn * e.price, ...e.note ? { note: mirrorNote(e.note) } : {} }));
  const poes = run.poes.map((p) => ({
    ...p,
    side: long ? "long" : "short",
    entry: sgn * p.entry,
    stop: sgn * p.stop,
    note: long ? p.note : p.note.replace("\u0111\xE1y sau cao h\u01A1n", "\u0111\u1EC9nh sau th\u1EA5p h\u01A1n").replace("Spring", "Upthrust")
  }));
  const support = long ? st.sup : -st.res, resistance = long ? st.res : -st.sup;
  const vr = classifyVariant(c, m, st, run, o);
  const checklist = !extra.generic && st.iSC != null ? {
    climaxVolumeSpike: m.volRel[st.iSC] >= o.scVol,
    secondaryTestLowerVolume: st.iST >= 0 ? m.volRel[st.iST] < m.volRel[st.iSC] * o.stVolRatio : null,
    phaseATrendlineBreak: st.iAR != null ? trendlineBreak(c, st.iSC, st.iAR, st.res) : null,
    springLowVolume: run.spring ? run.spring.volMean < o.lowVol : null,
    sosWithVolume: run.sos != null ? m.volRel[run.sos] >= o.sosVol : null,
    shortTermReversalWarning: null
  } : null;
  const done = checklist ? Object.values(checklist).filter((v) => v === true).length : 0, avail = checklist ? Object.values(checklist).filter((v) => v !== null).length : 0;
  const phaseName = { A: "A", B: "B", C: "C", D: "D", E: "E" }[run.phase] || run.phase;
  return {
    key: `${st.iSC ?? st.iStart}|${long ? "L" : "S"}`,
    kind,
    direction: long ? "long" : "short",
    support,
    resistance,
    height: resistance - support,
    startI: st.iSC ?? st.iStart,
    endI: run.endIndex,
    phase: phaseName,
    status: run.status,
    variant: vr.variant,
    variantNote: vr.note,
    events,
    poes,
    checklist,
    checklistScore: avail ? done / avail : null,
    bua: run.bua,
    spring: run.spring ? { type: name(run.springType), low: sgn * (long ? run.spring.low : run.spring.low) } : null,
    ...extra
  };
}
function scanRanges(c, m, mc, mm, o, endI, claimed) {
  const out = [];
  let a = o.trendLookback;
  const W2 = o.rangeMinBars;
  while (a + W2 - 1 <= endI) {
    const b = a + W2 - 1;
    if (claimed(a, b)) {
      a += 5;
      continue;
    }
    let hi = -Infinity, lo = Infinity;
    for (let k = a; k <= b; k++) {
      hi = Math.max(hi, c[k].high);
      lo = Math.min(lo, c[k].low);
    }
    if (er(c, b, W2 - 1) > o.rangeER || hi - lo > o.rangeMaxATR * (m.atr[b] || 1)) {
      a++;
      continue;
    }
    const pt2 = priorTrend(c, m, a, o);
    if (pt2.dir === 0) {
      a++;
      continue;
    }
    const tr = { sup: lo, res: hi, iStart: b, iSC: null };
    const runL = runB2E(c, m, tr, o, endI);
    const runS = runB2E(mc, mm, { sup: -hi, res: -lo, iStart: b }, o, endI);
    const score = (r3) => r3.events.reduce((s2, e) => s2 + ({ SPRING_3: 3, SPRING_2: 3, SHAKEOUT: 3, TEST: 2, SOS: 3, LPS: 1, BUA: 1, E_BREAKOUT: 3 }[e.type] || 0), 0);
    const sL = score(runL), sS = score(runS);
    const long = sL >= sS, run = long ? runL : runS, best = Math.max(sL, sS);
    if (best >= 5 || run.status === "active") {
      const kind = best < 5 ? "range-undetermined" : long ? pt2.dir > 0 ? "re-accumulation" : "accumulation" : pt2.dir < 0 ? "re-distribution" : "distribution";
      const st = long ? tr : { sup: -hi, res: -lo, iStart: b };
      const s2 = assemble(kind, long, long ? c : mc, long ? m : mm, o, st, run, { generic: true, priorTrend: pt2.dir, evidence: { long: sL, short: sS } });
      s2.support = lo;
      s2.resistance = hi;
      s2.height = hi - lo;
      s2.startI = a;
      if (!long) s2.events.forEach((e) => {
        e.time = c[e.i].time;
      });
      out.push(s2);
    }
    a = Math.max(run.endIndex + 1, b + 1);
    if (run.status === "active") break;
  }
  return out;
}
function freshness(s2, c, o = DEFAULTS) {
  const endI = c.length - 1;
  const confirmed = s2.events.filter((e) => e.ci != null && e.ci <= endI);
  const lastCi = confirmed.length ? Math.max(...confirmed.map((e) => e.ci)) : s2.startI;
  const span = Math.max(1, lastCi - s2.startI);
  const limit = Math.max(o.staleMinBars, Math.round(o.staleFactor * span));
  const since = endI - lastCi;
  const close = c[endI].close, h = Math.max(1e-9, s2.resistance - s2.support);
  const away = close > s2.resistance + o.awayHeights * h ? "above" : close < s2.support - o.awayHeights * h ? "below" : null;
  const reasons = [];
  if (since > limit) reasons.push(`${since} n\u1EBFn kh\xF4ng c\xF3 s\u1EF1 ki\u1EC7n x\xE1c nh\u1EADn m\u1EDBi (ng\u01B0\u1EE1ng ${limit} = \u0111\u1ED9 d\xE0i c\u1EA5u tr\xFAc)`);
  if (away && !["D", "E"].includes(s2.phase)) reasons.push(`gi\xE1 \u0111\xE3 r\u1EDDi ${away === "above" ? "l\xEAn tr\xEAn" : "xu\u1ED1ng d\u01B0\u1EDBi"} TR qu\xE1 1 l\u1EA7n \u0111\u1ED9 r\u1ED9ng TR`);
  return { lastConfirmedIndex: lastCi, barsSinceLastEvent: since, limit, away, stale: reasons.length > 0, reasons };
}
function analyzeWyckoff(candles, userOpts = {}) {
  const o = merge(DEFAULTS, userOpts), n = candles.length;
  if (!hasVolume(candles) && !o.allowNoVolume) return { error: "Thi\u1EBFu tr\u01B0\u1EDDng volume: Wyckoff d\u1EF1a tr\xEAn kh\u1ED1i l\u01B0\u1EE3ng. \u0110\u1EB7t allowNoVolume:true \u0111\u1EC3 ch\u1EA1y v\u1EDBi kh\u1ED1i l\u01B0\u1EE3ng trung t\xEDnh (\u0111\u1ED9 tin c\u1EADy th\u1EA5p)." };
  const c = candles.map((x) => ({ ...x, volume: Number.isFinite(x.volume) ? x.volume : 1 })), endI = n - 1;
  if (n < o.trendLookback + 20) return { error: "Kh\xF4ng \u0111\u1EE7 d\u1EEF li\u1EC7u", structures: [] };
  const m = barMetrics(c, o), mc = mirrorCandles(c), mm = barMetrics(mc, o);
  const structures = [];
  scanSC(c, m, o, endI).forEach(({ st, run }) => structures.push(assemble("accumulation", true, c, m, o, st, run)));
  scanSC(mc, mm, o, endI).forEach(({ st, run }) => {
    const s2 = assemble("distribution", false, mc, mm, o, st, run);
    s2.events.forEach((e) => {
      e.time = c[e.i].time;
    });
    structures.push(s2);
  });
  const claimed = (a, b) => structures.some((s2) => s2.startI <= b && s2.endI >= a);
  scanRanges(c, m, mc, mm, o, endI, claimed).forEach((s2) => structures.push(s2));
  structures.sort((a, b) => a.startI - b.startI);
  structures.forEach((s2) => {
    s2.freshness = freshness(s2, c, o);
    if (s2.status === "active" && s2.freshness.stale) s2.status = "stale";
  });
  const rank = { A: 1, B: 2, C: 3, D: 4, E: 5 };
  const active = structures.filter((s2) => s2.status === "active").sort((x, y) => y.freshness.lastConfirmedIndex - x.freshness.lastConfirmedIndex || (rank[y.phase] || 0) - (rank[x.phase] || 0));
  const current = active[0] || null;
  const signals = structures.flatMap((s2) => s2.poes.map((p) => ({ ...p, structure: s2.key, kind: s2.kind }))).sort((a, b) => a.i - b.i);
  const alerts = [];
  structures.forEach((s2) => s2.events.forEach((e) => {
    if (["SOS_FAIL", "SOW_FAIL", "UT_FAIL", "SPRING_FAIL", "BREAKDOWN", "BREAKOUT_UP", "STRUCTURE_FAIL"].includes(e.type)) alerts.push({ i: e.i, time: e.time, type: e.type, structure: s2.key, note: e.note });
  }));
  return {
    options: o,
    metrics: m,
    structures,
    active,
    current,
    signals,
    alerts,
    plan: current ? planForPhase(current.phase, current.direction) : null
  };
}
function planForPhase(phase, direction = "long") {
  const L = direction === "long";
  const P2 = {
    A: { action: "\u0110\u1EE9ng ngo\xE0i", detail: "Wyckoffian kh\xF4ng giao d\u1ECBch \u1EDF Phase A (ch\u1EDD ST x\xE1c nh\u1EADn bi\xEAn TR)." },
    B: { action: L ? "Mua k\xEAnh d\u01B0\u1EDBi, b\xE1n k\xEAnh tr\xEAn" : "B\xE1n k\xEAnh tr\xEAn, mua k\xEAnh d\u01B0\u1EDBi", detail: "Nhi\u1EC1u false break hai ph\xEDa (UTA/SOW trong B). R\u1EE7i ro cao; m\u1EE5c ti\xEAu ch\xEDnh l\xE0 quan s\xE1t c\u1EA1n cung/c\u1EA7u." },
    C: { action: L ? "Mua b\xECnh qu\xE2n xu\u1ED1ng" : "B\xE1n b\xECnh qu\xE2n l\xEAn", detail: L ? "Spring/Shakeout r\u1ED3i Test. POE#1 sau khi test th\xE0nh c\xF4ng (50% v\u1ECB th\u1EBF chu\u1EA9n)." : "Upthrust/UTAD r\u1ED3i Test. T\xECm \u0111i\u1EC3m b\xE1n sau x\xE1c nh\u1EADn." },
    D: { action: L ? "Mua b\xECnh qu\xE2n l\xEAn" : "B\xE1n b\xECnh qu\xE2n xu\u1ED1ng", detail: L ? "POE#2 (breakout, 30%), LPS, POE#3 (breakout kh\u1ECFi BUA, 20%); d\u1EDDi SL l\xEAn \u0111\xE1y BUA." : "LPSY l\xE0 \u0111i\u1EC3m v\xE0o b\xE1n t\u1ED1t; ch\u1EC9 b\xE1n th\xEAm n\u1EBFu c\xE1c v\u1ECB th\u1EBF \u0111\u1EA7u \u0111\xE3 c\xF3 l\xE3i." },
    E: { action: L ? "\u0110i theo xu h\u01B0\u1EDBng t\u0103ng" : "\u0110i theo xu h\u01B0\u1EDBng gi\u1EA3m", detail: "Theo d\xF5i h\xE0nh vi kh\u1ED1i l\u01B0\u1EE3ng (volumeBehavior): t\u0103ng s\u1ED1c = c\u1EA3nh b\xE1o \u0111\u1EA3o chi\u1EC1u ng\u1EAFn h\u1EA1n; t\u0103ng r\u1ED3i gi\u1EA3m = nh\u1ECBp s\u1EAFp k\u1EBFt th\xFAc." }
  };
  return { phase, direction, ...P2[phase] || { action: "Ch\u01B0a x\xE1c \u0111\u1ECBnh", detail: "" } };
}
function timeframeAdvice(tf) {
  const t = String(tf).toUpperCase();
  if (["M", "1M", "MN", "W", "1W"].includes(t)) return { role: "d\xE0i h\u1EA1n", tradeable: true, note: "TR/Phase tr\xEAn Monthly\u2013Weekly th\u1EC3 hi\u1EC7n xu h\u01B0\u1EDBng d\xE0i h\u1EA1n." };
  if (["D", "1D", "H4", "4H"].includes(t)) return { role: "trung h\u1EA1n", tradeable: true, note: "TR/Phase tr\xEAn Daily\u2013H4 th\u1EC3 hi\u1EC7n xu h\u01B0\u1EDBng trung h\u1EA1n." };
  return { role: "khung nh\u1ECF", tradeable: false, note: "Kh\xF4ng th\u1EC3 hi\u1EC7n xu h\u01B0\u1EDBng: tr\xE1nh giao d\u1ECBch; ch\u1EC9 d\xF9ng TR khung nh\u1ECF \u0111\u1EC3 tinh ch\u1EC9nh POE, v\xE0 ch\u1EC9 khi \u0111\xE3 x\xE1c \u0111\u1ECBnh \u0111\xFAng s\u1EF1 ki\u1EC7n \u1EDF khung l\u1EDBn." };
}

// src/lib/quant-core/wyckoffV3/index.ts
var CANON = {
  PS: "PS",
  SC: "SC",
  AR: "AR",
  ST: "ST",
  SPRING_3: "Spring",
  SPRING_2: "Spring",
  SHAKEOUT: "Spring",
  TEST: "Test",
  SOS: "SOS",
  LPS: "LPS",
  PSY: "PSY",
  BC: "BC",
  UT_3: "UT",
  UT_2: "UT",
  UTAD: "UTAD",
  SOW: "SOW",
  LPSY: "LPSY",
  BUA: "BUA",
  BUA_FORMING: "BUA",
  E_BREAKOUT: "E",
  E_BREAKDOWN: "E",
  SOW_B: "SOW_B",
  UTA: "UTA",
  UT: "UT",
  SPRING_FAIL: "FAIL",
  UT_FAIL: "FAIL",
  SOS_FAIL: "FAIL",
  SOW_FAIL: "FAIL",
  STRUCTURE_FAIL: "FAIL",
  BREAKDOWN: "FAIL",
  BREAKOUT_UP: "FAIL",
  SPRING_PENDING: "PENDING",
  UT_PENDING: "PENDING"
};
function uiPhaseOf(s2) {
  if (s2.kind === "range-undetermined") return "undetermined";
  const long = s2.direction === "long";
  const hasTest = s2.events.some((e) => e.type === "TEST");
  switch (s2.phase) {
    case "A":
    case "B":
      return long ? "accumulation" : "distribution";
    case "C":
      return long ? hasTest ? "test" : "spring" : "distribution";
    case "D":
    case "E":
      return long ? "markup" : "decline";
    default:
      return "undetermined";
  }
}
var CHECK_LABEL = {
  climaxVolumeSpike: "Climax (SC/BC) c\xF3 KL \u0111\u1ED9t bi\u1EBFn \u2265 2\xD7 TB50",
  secondaryTestLowerVolume: "ST c\xF3 KL th\u1EA5p h\u01A1n climax",
  phaseATrendlineBreak: "AR ph\xE1 trendline c\u1EE7a xu h\u01B0\u1EDBng tr\u01B0\u1EDBc",
  springLowVolume: "Spring/UT v\u1EDBi KL th\u1EA5p (cung/c\u1EA7u c\u1EA1n)",
  sosWithVolume: "SOS/SOW c\xF3 KL \u2265 1,2\xD7 TB50"
};
var KIND_VI = {
  accumulation: "t\xEDch lu\u1EF9",
  "re-accumulation": "t\xE1i t\xEDch lu\u1EF9",
  distribution: "ph\xE2n ph\u1ED1i",
  "re-distribution": "t\xE1i ph\xE2n ph\u1ED1i",
  "range-undetermined": "v\xF9ng \u0111i ngang ch\u01B0a r\xF5 h\u01B0\u1EDBng"
};
function classifyWyckoffV3(bars, opts = {}) {
  const asOf = bars.length ? bars[bars.length - 1].date : null;
  const base = { ...classifyWyckoffPhase([]), engine: "v3", asOf, events: [] };
  const tf = opts.timeframe ?? "D";
  const advice = timeframeAdvice(tf);
  const caveats = [
    "Tham s\u1ED1 l\xE0 gi\xE1 tr\u1ECB kh\u1EDFi \u0111i\u1EC3m theo t\xE0i li\u1EC7u Wyckoff, ch\u01B0a hi\u1EC7u ch\u1EC9nh cho th\u1ECB tr\u01B0\u1EDDng VN.",
    "V\xF9ng \u0111i ngang kh\xF4ng c\xF3 SC/BC r\xF5 (t\xE1i t\xEDch lu\u1EF9 / t\xE1i ph\xE2n ph\u1ED1i): h\u01B0\u1EDBng \u0111\u01B0\u1EE3c ch\u1ECDn theo s\u1ED1 b\u1EB1ng ch\u1EE9ng t\u1EDBi hi\u1EC7n t\u1EA1i v\xE0 C\xD3 TH\u1EC2 \u0110\u1ED4I khi c\xF3 n\u1EBFn m\u1EDBi."
  ];
  if (!advice.tradeable) caveats.unshift(`Khung ${tf}: ${advice.note}`);
  if (opts.isIndex) caveats.push("VN-Index l\xE0 ch\u1EC9 s\u1ED1, kh\xF4ng giao d\u1ECBch tr\u1EF1c ti\u1EBFp; kh\u1ED1i l\u01B0\u1EE3ng l\xE0 KL to\xE0n th\u1ECB tr\u01B0\u1EDDng (kh\xF4ng ph\u1EA3i d\xF2ng ti\u1EC1n v\xE0o m\u1ED9t t\xE0i s\u1EA3n).");
  if (!bars.length || !bars.every((b) => Number.isFinite(b.volume) && b.volume >= 0)) {
    return { ...base, status: "insufficient", statusReason: "Thi\u1EBFu kh\u1ED1i l\u01B0\u1EE3ng \u2014 Wyckoff c\u1EA7n kh\u1ED1i l\u01B0\u1EE3ng.", caveats };
  }
  if (bars.every((b) => b.volume === 0)) return { ...base, status: "insufficient", statusReason: "Kh\u1ED1i l\u01B0\u1EE3ng to\xE0n b\u1EB1ng 0 \u2014 kh\xF4ng ph\xE2n t\xEDch \u0111\u01B0\u1EE3c.", caveats };
  const candles = bars.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume }));
  const res = analyzeWyckoff(candles);
  if (res.error) return { ...base, status: "insufficient", statusReason: res.error, caveats };
  const date = (i) => bars[Math.min(Math.max(0, i), bars.length - 1)].date;
  const mapEvents = (s2) => s2.events.map((e) => ({
    event: CANON[e.type] ?? "PENDING",
    label: e.type,
    date: date(e.i),
    index: e.i,
    price: e.price,
    volume: bars[e.i]?.volume ?? 0,
    strength: e.ci == null ? 0.5 : 0.8,
    confirmedIndex: e.ci,
    confirmedDate: e.ci == null ? null : date(e.ci)
  }));
  const evidenceOf = (s2, ev) => wyckoffEvidence(bars, { start: s2.startI, end: s2.endI, high: s2.resistance, low: s2.support }, ev);
  const current = res.current;
  const structures = res.structures.map((s2) => ({
    kind: s2.kind,
    direction: s2.direction,
    wyckoffPhase: s2.phase,
    status: s2.status,
    current: s2 === current,
    rangeHigh: s2.resistance,
    rangeLow: s2.support,
    startDate: date(s2.startI),
    endDate: date(s2.endI)
  }));
  if (!current) {
    const lastEnded2 = [...res.structures].filter((s2) => s2.status !== "active").sort((a, b) => b.endI - a.endI)[0] ?? null;
    if (lastEnded2 && lastEnded2.status === "completed" && !lastEnded2.freshness.stale) {
      const last = bars[bars.length - 1].close;
      const mid = (lastEnded2.support + lastEnded2.resistance) / 2;
      const holding = lastEnded2.direction === "long" ? last >= mid : last <= mid;
      if (holding) {
        const plan2 = planForPhase("E", lastEnded2.direction);
        return {
          ...base,
          structures,
          caveats,
          status: "active",
          phase: lastEnded2.direction === "long" ? "markup" : "decline",
          statusReason: `Phase E: xu h\u01B0\u1EDBng ${lastEnded2.direction === "long" ? "t\u0103ng" : "gi\u1EA3m"} sau c\u1EA5u tr\xFAc ${KIND_VI[lastEnded2.kind] ?? lastEnded2.kind} \u0111\xE3 ho\xE0n t\u1EA5t (ph\xE1 kh\u1ECFi BUA ${date(lastEnded2.endI)}).`,
          wyckoffPhase: "E",
          kind: lastEnded2.kind,
          rangeHigh: lastEnded2.resistance,
          rangeLow: lastEnded2.support,
          rangeStartDate: date(lastEnded2.startI),
          rangeEndDate: date(lastEnded2.endI),
          events: mapEvents(lastEnded2),
          evidence: evidenceOf(lastEnded2, mapEvents(lastEnded2)),
          checks: [
            { label: `C\xF2n hi\u1EC7u l\u1EF1c: ${lastEnded2.freshness.barsSinceLastEvent} n\u1EBFn t\u1EEB s\u1EF1 ki\u1EC7n x\xE1c nh\u1EADn cu\u1ED1i (ng\u01B0\u1EE1ng ${lastEnded2.freshness.limit})`, ok: true },
            { label: lastEnded2.direction === "long" ? "Gi\xE1 gi\u1EEF tr\xEAn h\u1ED7 tr\u1EE3 TR" : "Gi\xE1 gi\u1EEF d\u01B0\u1EDBi kh\xE1ng c\u1EF1 TR", ok: true }
          ],
          plan: { action: plan2.action, detail: plan2.detail }
        };
      }
    }
    const out = { ...base, structures, caveats, status: lastEnded2 ? "historical" : "insufficient", phase: "undetermined" };
    if (lastEnded2) {
      const failNote = lastEnded2.events.filter((e) => /FAIL|BREAKDOWN|BREAKOUT_UP/.test(e.type)).map((e) => e.note).find(Boolean);
      const reason = lastEnded2.status === "stale" ? lastEnded2.freshness.reasons.join("; ") : lastEnded2.status === "failed" ? `c\u1EA5u tr\xFAc th\u1EA5t b\u1EA1i (${failNote ?? "s\u1EF1 ki\u1EC7n th\u1EA5t b\u1EA1i"})` : lastEnded2.status === "completed" ? lastEnded2.freshness.stale ? `c\u1EA5u tr\xFAc \u0111\xE3 ho\xE0n t\u1EA5t (Phase E) t\u1EEB l\xE2u \u2014 ${lastEnded2.freshness.reasons.join("; ")}` : "c\u1EA5u tr\xFAc \u0111\xE3 ho\xE0n t\u1EA5t (Phase E) nh\u01B0ng gi\xE1 \u0111\xE3 quay s\xE2u v\xE0o TR (qua gi\u1EEFa TR) \u2014 ph\xE1 v\u1EE1 th\u1EA5t b\u1EA1i" : `c\u1EA5u tr\xFAc b\u1ECB ph\xE1 v\u1EE1 (${failNote ?? "kh\xF4ng quay l\u1EA1i trading range"})`;
      out.historical = {
        phase: uiPhaseOf(lastEnded2),
        wyckoffPhase: lastEnded2.phase,
        kind: lastEnded2.kind,
        status: lastEnded2.status,
        rangeHigh: lastEnded2.resistance,
        rangeLow: lastEnded2.support,
        startDate: date(lastEnded2.startI),
        endDate: date(lastEnded2.endI),
        reason
      };
      out.statusReason = `Kh\xF4ng c\xF3 c\u1EA5u tr\xFAc Wyckoff \u0111ang ho\u1EA1t \u0111\u1ED9ng. C\u1EA5u tr\xFAc g\u1EA7n nh\u1EA5t (${KIND_VI[lastEnded2.kind] ?? lastEnded2.kind}, Phase ${lastEnded2.phase}): ${reason}.`;
      out.rangeHigh = lastEnded2.resistance;
      out.rangeLow = lastEnded2.support;
      out.rangeStartDate = date(lastEnded2.startI);
      out.rangeEndDate = date(lastEnded2.endI);
      out.events = mapEvents(lastEnded2);
      out.evidence = evidenceOf(lastEnded2, out.events);
    } else out.statusReason = "Ch\u01B0a t\xECm th\u1EA5y c\u1EA5u tr\xFAc Wyckoff (climax SC/BC ho\u1EB7c trading range n\u1ED1i ti\u1EBFp m\u1ED9t xu h\u01B0\u1EDBng).";
    return out;
  }
  const phase = uiPhaseOf(current);
  const events = mapEvents(current);
  const lastConfirmed = (t) => {
    const list = events.filter((e) => e.event === t && e.confirmedIndex != null);
    return list.length ? list[list.length - 1].date : null;
  };
  const checks = Object.entries(current.checklist ?? {}).filter(([k]) => CHECK_LABEL[k]).map(([k, v]) => ({ label: CHECK_LABEL[k], ok: v }));
  checks.push({ label: `C\xF2n hi\u1EC7u l\u1EF1c: s\u1EF1 ki\u1EC7n x\xE1c nh\u1EADn cu\u1ED1i c\xE1ch ${current.freshness.barsSinceLastEvent} n\u1EBFn (ng\u01B0\u1EE1ng ${current.freshness.limit} = \u0111\u1ED9 d\xE0i c\u1EA5u tr\xFAc)`, ok: !current.freshness.stale });
  const okN = checks.filter((c) => c.ok === true).length, avail = checks.filter((c) => c.ok !== null).length;
  const provisional = events.filter((e) => e.confirmedIndex == null);
  if (provisional.length) caveats.unshift(`C\xF3 ${provisional.length} s\u1EF1 ki\u1EC7n CH\u01AFA x\xE1c nh\u1EADn (${provisional.map((e) => e.label).join(", ")}) \u2014 c\xF3 th\u1EC3 thay \u0111\u1ED5i \u1EDF n\u1EBFn sau.`);
  if (current.kind === "range-undetermined") caveats.unshift("\u0110ang trong trading range nh\u01B0ng ch\u01B0a \u0111\u1EE7 b\u1EB1ng ch\u1EE9ng \u0111\u1EC3 bi\u1EBFt l\xE0 t\xEDch lu\u1EF9 hay ph\xE2n ph\u1ED1i.");
  const plan = planForPhase(current.phase, current.direction);
  return {
    ...base,
    phase,
    structures,
    caveats,
    checks,
    status: phase === "undetermined" ? "insufficient" : "active",
    statusReason: phase === "undetermined" ? "\u0110ang trong trading range, ch\u01B0a \u0111\u1EE7 b\u1EB1ng ch\u1EE9ng h\u01B0\u1EDBng." : `C\u1EA5u tr\xFAc ${KIND_VI[current.kind] ?? current.kind} \u0111ang ho\u1EA1t \u0111\u1ED9ng, Phase ${current.phase}.`,
    wyckoffPhase: ["A", "B", "C", "D", "E"].includes(current.phase) ? current.phase : null,
    kind: current.kind,
    confidenceScore: avail ? Math.round(okN / avail * 100) : 0,
    rangeHigh: current.resistance,
    rangeLow: current.support,
    rangeStartDate: date(current.startI),
    rangeEndDate: date(current.endI),
    events,
    evidence: evidenceOf(current, events),
    springDate: lastConfirmed("Spring") ?? lastConfirmed("UT") ?? lastConfirmed("UTAD"),
    testDate: lastConfirmed("Test") ?? lastConfirmed("ST"),
    markupDate: lastConfirmed("SOS"),
    declineDate: lastConfirmed("SOW"),
    phaseC: current.spring ? `${current.spring.type} \xB7 ${current.variantNote || current.variant}` : current.variantNote || void 0,
    plan: { action: plan.action, detail: plan.detail }
  };
}

// src/lib/quant-core/wyckoffTests.ts
var WYCKOFF_TESTS = {
  /** Số nến trước range để tìm xu hướng trước đó (mục tiêu, đường cung/cầu). */
  priorBars: 60,
  /** Sức mạnh tương đối: số phiên so lợi suất với chỉ số. */
  rsBars: 20,
  /** Phép thử 9: lợi nhuận ước lượng ≥ x lần rủi ro. */
  minRewardRisk: 3,
  /** Mục tiêu ước lượng = biên range ± k × độ rộng range. */
  causeK: [1, 1.5, 2],
  /** Cao trào ngoài kênh: vượt đường song song ≥ x ATR. */
  outsideATR: 0.25
};
var WYCKOFF_TESTS_NOTE = "Danh s\xE1ch \u0111\u1EA1t / ch\u01B0a \u0111\u1EA1t (kh\xF4ng ph\u1EA3i x\xE1c su\u1EA5t), ch\u1EC9 hi\u1EC3n th\u1ECB \u2014 ch\u01B0a t\xEDnh v\xE0o pha. Ki\u1EC3m \u0111\u1ECBnh 225 m\xE3 (10/2024\u201310/2026): ch\u01B0a ph\xE9p \u0111o n\xE0o \u0111\u1EA1t ti\xEAu ch\xED; NG\u01AF\u1EE2C s\xE1ch: ph\xEDa b\xE1n c\xE0ng nhi\u1EC1u ph\xE9p th\u1EED \u0111\u1EA1t th\xEC 20 phi\xEAn sau gi\xE1 c\xE0ng t\u1ED1t h\u01A1n, '\u0111\xE3 ph\xE1 \u0111\u01B0\u1EDDng cung' v\xE0 'l\u1EE3i nhu\u1EADn \u2265 3\xD7 r\u1EE7i ro' k\xE9m h\u01A1n \u2014 kh\xF4ng d\xF9ng \u0111\u1EC3 ra quy\u1EBFt \u0111\u1ECBnh. M\u1EA1nh h\u01A1n VN-Index \u0111\xFAng chi\u1EC1u tr\xEAn to\xE0n k\u1EF3 nh\u01B0ng ch\u01B0a \u0111\u1EE7 \xFD ngh\u0129a ngo\xE0i m\u1EABu. M\u1EE5c ti\xEAu l\xE0 \u01B0\u1EDBc l\u01B0\u1EE3ng nguy\xEAn nh\xE2n\u2013k\u1EBFt qu\u1EA3, ch\u01B0a ki\u1EC3m \u0111\u1ECBnh.";
var fmt = (v) => Math.round(v).toLocaleString("vi-VN");
var pct = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;
var idxOf = (bars, date) => date ? bars.findIndex((b) => b.date === date) : -1;
var lineAt = (l, x) => l.ap + (l.bp - l.ap) * (x - l.ai) / (l.bi - l.ai);
function trendChannel(bars, start, kind, atr4) {
  const A = atr4 ?? atrSeries(bars, 14);
  const n = bars.length, last = n - 1;
  const from = Math.max(3, start - WYCKOFF_TESTS.priorBars);
  const side2 = kind === "down" ? "high" : "low";
  const ps = pivots(bars, from, last, side2).filter((p) => p.ci <= last);
  const before = ps.filter((p) => p.index <= start);
  if (!before.length) return null;
  const p1 = before.reduce((m, p) => kind === "down" ? p.price > m.price ? p : m : p.price < m.price ? p : m);
  const after = ps.filter((p) => p.index > p1.index + 2 && (kind === "down" ? p.price < p1.price : p.price > p1.price));
  if (!after.length) return null;
  let p2 = after[0];
  for (const c of after) {
    if (c.index > start + 10) break;
    const L2 = { ai: p1.index, ap: p1.price, bi: c.index, bp: c.price };
    let ok2 = true;
    for (let j = p1.index + 1; j < c.index && ok2; j++) ok2 = kind === "down" ? bars[j].high <= lineAt(L2, j) + 1e-9 : bars[j].low >= lineAt(L2, j) - 1e-9;
    if (ok2) {
      p2 = c;
      break;
    }
  }
  const L = { ai: p1.index, ap: p1.price, bi: p2.index, bp: p2.price };
  let best = kind === "down" ? Infinity : -Infinity;
  for (let j = p1.index; j <= p2.index; j++) {
    const off = kind === "down" ? bars[j].low - lineAt(L, j) : bars[j].high - lineAt(L, j);
    best = kind === "down" ? Math.min(best, off) : Math.max(best, off);
  }
  const par = (x) => lineAt(L, x) + best;
  let broken = null;
  for (let j = p2.index + 1; j <= last; j++) {
    if (kind === "down" ? bars[j].close > lineAt(L, j) : bars[j].close < lineAt(L, j)) {
      broken = { index: j, date: bars[j].date, price: bars[j].close };
      break;
    }
  }
  let climaxOutside = null;
  for (let j = p2.index; j <= Math.min(last, start + 10); j++) {
    const a = A[j] || 1;
    if (kind === "down" ? bars[j].low < par(j) - WYCKOFF_TESTS.outsideATR * a : bars[j].high > par(j) + WYCKOFF_TESTS.outsideATR * a) {
      climaxOutside = { index: j, date: bars[j].date, price: kind === "down" ? bars[j].low : bars[j].high };
      break;
    }
  }
  const end = broken ? broken.index : last;
  const pt2 = (i, p) => ({ index: i, date: bars[i].date, price: p });
  return {
    kind,
    broken,
    climaxOutside,
    line: { a: pt2(p1.index, p1.price), b: pt2(end, lineAt(L, end)) },
    parallel: { a: pt2(p1.index, par(p1.index)), b: pt2(end, par(end)) }
  };
}
function relativeStrength(bars, benchmark, N = WYCKOFF_TESTS.rsBars) {
  if (!benchmark?.length || bars.length < 2 * N + 1) return null;
  const bm = new Map(benchmark.map((b) => [b.date, b]));
  const rows = [];
  for (const b of bars) {
    const i = bm.get(b.date);
    if (i) rows.push({ s: b, i });
  }
  if (rows.length < 2 * N + 1) return null;
  const t = rows.length - 1;
  const r3 = (k) => (rows[t][k].close / rows[t - N][k].close - 1) * 100;
  const minLow2 = (k, a, b) => {
    let m = Infinity;
    for (let j = a; j <= b; j++) m = Math.min(m, rows[j][k].low);
    return m;
  };
  const sNow = minLow2("s", t - N + 1, t), sPrev = minLow2("s", t - 2 * N + 1, t - N);
  const iNow = minLow2("i", t - N + 1, t), iPrev = minLow2("i", t - 2 * N + 1, t - N);
  const stockPct = r3("s"), indexPct = r3("i");
  return { bars: N, stockPct, indexPct, diffPct: stockPct - indexPct, stockHigherLow: sNow > sPrev, indexLowerLow: iNow < iPrev };
}
function wyckoffNineTests(bars, w, benchmark) {
  if (w.rangeHigh == null || w.rangeLow == null || (w.status ?? "active") !== "active" || w.phase === "undetermined") return null;
  const start = idxOf(bars, w.rangeStartDate), endR = w.rangeEndDate ? idxOf(bars, w.rangeEndDate) : bars.length - 1;
  if (start < 0 || endR < 0) return null;
  const buy = w.phase === "accumulation" || w.phase === "spring" || w.phase === "test" || w.phase === "markup";
  const side2 = buy ? "buy" : "sell";
  const n = bars.length, last = n - 1;
  const atr4 = atrSeries(bars, 14);
  const H = w.rangeHigh, Lo = w.rangeLow, height = Math.max(1e-9, H - Lo);
  const close = bars[last].close;
  const ev = new Set(w.events.map((e) => e.event));
  const items = [];
  const add = (key, label, ok2, value) => items.push({ n: items.length + 1, key, label, ok: ok2, value });
  const from = Math.max(0, start - WYCKOFF_TESTS.priorBars);
  let ext = buy ? -Infinity : Infinity;
  for (let j = from; j <= start; j++) ext = buy ? Math.max(ext, bars[j].high) : Math.min(ext, bars[j].low);
  const move = buy ? ext - Lo : H - ext;
  add(
    "objective",
    buy ? "M\u1EE5c ti\xEAu gi\u1EA3m tr\u01B0\u1EDBc \u0111\xF3 \u0111\xE3 ho\xE0n th\xE0nh (\u01B0\u1EDBc l\u01B0\u1EE3ng)" : "M\u1EE5c ti\xEAu t\u0103ng tr\u01B0\u1EDBc \u0111\xF3 \u0111\xE3 ho\xE0n th\xE0nh (\u01B0\u1EDBc l\u01B0\u1EE3ng)",
    start - from >= 20 ? move >= height : null,
    start - from >= 20 ? `xu h\u01B0\u1EDBng tr\u01B0\u1EDBc ${(move / height).toFixed(1)}\xD7 \u0111\u1ED9 r\u1ED9ng range` : "thi\u1EBFu d\u1EEF li\u1EC7u tr\u01B0\u1EDBc range"
  );
  let uv = 0, un = 0, dv = 0, dn = 0;
  for (let j = start + Math.floor((endR - start) / 2); j <= last; j++) {
    if (bars[j].close > bars[j].open) {
      uv += bars[j].volume;
      un++;
    } else if (bars[j].close < bars[j].open) {
      dv += bars[j].volume;
      dn++;
    }
  }
  const act = un && dn && dv > 0 ? uv / un / (dv / dn) : null;
  add(
    "activity",
    buy ? "KL n\u1EBFn t\u0103ng l\u1EDBn h\u01A1n KL n\u1EBFn gi\u1EA3m" : "KL n\u1EBFn gi\u1EA3m l\u1EDBn h\u01A1n KL n\u1EBFn t\u0103ng",
    act == null ? null : buy ? act > 1 : act < 1,
    act == null ? "\u2014" : `KL TB n\u1EBFn t\u0103ng \xF7 n\u1EBFn gi\u1EA3m = ${act.toFixed(2)}\xD7`
  );
  const climax = buy ? ev.has("PS") || ev.has("SC") : ev.has("PSY") || ev.has("BC");
  add(
    "climax",
    buy ? "C\xF3 h\u1ED7 tr\u1EE3 s\u01A1 b\u1ED9 (PS) / b\xE1n th\xE1o cao tr\xE0o (SC)" : "C\xF3 cung s\u01A1 b\u1ED9 (PSY) / mua cao tr\xE0o (BC)",
    climax,
    [...ev].filter((e) => (buy ? ["PS", "SC"] : ["PSY", "BC"]).includes(e)).join(", ") || "kh\xF4ng c\xF3"
  );
  const rs = relativeStrength(bars, benchmark);
  add(
    "rs",
    buy ? "M\u1EA1nh h\u01A1n VN-Index" : "Y\u1EBFu h\u01A1n VN-Index",
    rs ? buy ? rs.diffPct > 0 : rs.diffPct < 0 : null,
    rs ? `${rs.bars} phi\xEAn: m\xE3 ${pct(rs.stockPct)} \xB7 VN-Index ${pct(rs.indexPct)}${rs.stockHigherLow && rs.indexLowerLow ? " \xB7 m\xE3 gi\u1EEF \u0111\xE1y cao h\u01A1n khi ch\u1EC9 s\u1ED1 t\u1EA1o \u0111\xE1y th\u1EA5p h\u01A1n" : ""}` : "ch\u01B0a c\xF3 d\u1EEF li\u1EC7u ch\u1EC9 s\u1ED1 (ch\u1EC9 khung D, m\xE3 c\u1ED5 phi\u1EBFu)"
  );
  const channel = trendChannel(bars, start, buy ? "down" : "up", atr4);
  add(
    "trendline",
    buy ? "\u0110\xE3 ph\xE1 \u0111\u01B0\u1EDDng cung c\u1EE7a xu h\u01B0\u1EDBng gi\u1EA3m" : "\u0110\xE3 ph\xE1 \u0111\u01B0\u1EDDng c\u1EA7u c\u1EE7a xu h\u01B0\u1EDBng t\u0103ng",
    channel ? channel.broken != null : null,
    channel ? channel.broken ? `\u0111\xF3ng c\u1EEDa ${buy ? "tr\xEAn" : "d\u01B0\u1EDBi"} \u0111\u01B0\u1EDDng ng\xE0y ${channel.broken.date}` : "ch\u01B0a ph\xE1" : "kh\xF4ng v\u1EBD \u0111\u01B0\u1EE3c \u0111\u01B0\u1EDDng xu h\u01B0\u1EDBng tr\u01B0\u1EDBc range"
  );
  const lows = pivots(bars, start, last, "low").filter((p) => p.ci <= last);
  const highs = pivots(bars, start, last, "high").filter((p) => p.ci <= last);
  const cmp = (ps) => ps.length >= 2 ? Math.sign(ps[ps.length - 1].price - ps[ps.length - 2].price) : null;
  const cl = cmp(lows), ch = cmp(highs);
  add(
    "lows",
    buy ? "\u0110\xE1y sau cao h\u01A1n \u0111\xE1y tr\u01B0\u1EDBc" : "\u0110\xE1y sau th\u1EA5p h\u01A1n \u0111\xE1y tr\u01B0\u1EDBc",
    cl == null ? null : buy ? cl > 0 : cl < 0,
    lows.length >= 2 ? `${fmt(lows[lows.length - 2].price)} \u2192 ${fmt(lows[lows.length - 1].price)}` : "ch\u01B0a \u0111\u1EE7 \u0111\xE1y"
  );
  add(
    "highs",
    buy ? "\u0110\u1EC9nh sau cao h\u01A1n \u0111\u1EC9nh tr\u01B0\u1EDBc" : "\u0110\u1EC9nh sau th\u1EA5p h\u01A1n \u0111\u1EC9nh tr\u01B0\u1EDBc",
    ch == null ? null : buy ? ch > 0 : ch < 0,
    highs.length >= 2 ? `${fmt(highs[highs.length - 2].price)} \u2192 ${fmt(highs[highs.length - 1].price)}` : "ch\u01B0a \u0111\u1EE7 \u0111\u1EC9nh"
  );
  const len3 = endR - start + 1;
  add("base", buy ? "\u0110\xE3 h\xECnh th\xE0nh n\u1EC1n \u0111i ngang (\u2265 20 n\u1EBFn)" : "\u0110\xE3 h\xECnh th\xE0nh v\xF9ng \u0111\u1EC9nh \u0111i ngang (\u2265 20 n\u1EBFn)", len3 >= 20, `${len3} n\u1EBFn`);
  const a = atr4[last] || 1;
  const spring = w.events.filter((e) => e.event === (buy ? "Spring" : "UT")).pop();
  const stop = buy ? Math.min(Lo, spring?.price ?? Lo) - 0.5 * a : Math.max(H, spring?.price ?? H) + 0.5 * a;
  const target = buy ? H + height : Lo - height;
  const risk = buy ? close - stop : stop - close, reward = buy ? target - close : close - target;
  const ratio = risk > 0 ? reward / risk : null;
  add(
    "reward",
    `L\u1EE3i nhu\u1EADn \u01B0\u1EDBc l\u01B0\u1EE3ng \u2265 ${WYCKOFF_TESTS.minRewardRisk}\xD7 r\u1EE7i ro`,
    ratio == null ? false : ratio >= WYCKOFF_TESTS.minRewardRisk,
    ratio == null ? "gi\xE1 \u0111\xE3 qua m\u1EE9c c\u1EAFt l\u1ED7" : `m\u1EE5c ti\xEAu ${fmt(target)} \xB7 c\u1EAFt l\u1ED7 ${fmt(stop)} \xB7 ${ratio.toFixed(1)}\xD7`
  );
  const passed = items.filter((x) => x.ok === true).length, avail = items.filter((x) => x.ok !== null).length;
  let extreme = buy ? -Infinity : Infinity;
  for (let j = start; j <= last; j++) extreme = buy ? Math.max(extreme, bars[j].high) : Math.min(extreme, bars[j].low);
  const leg = buy ? extreme - Lo : H - extreme;
  return {
    side: side2,
    items,
    passed,
    avail,
    channel,
    rs,
    targets: WYCKOFF_TESTS.causeK.map((k) => ({ k, price: buy ? H + k * height : Lo - k * height })),
    retrace50: leg > height ? buy ? Lo + leg / 2 : H - leg / 2 : null,
    rewardRisk: ratio == null ? null : { entry: close, stop, target, ratio },
    note: WYCKOFF_TESTS_NOTE
  };
}

// src/lib/quant-core/wyckoffPlan.ts
var WYCKOFF_PLAN = {
  /** Tỷ trọng mỗi lần (tr.54–58: khoảng 30% mỗi lần, chỉ mua thêm khi lần trước đang lãi). */
  sizes: [0.3, 0.3, 0.4],
  /** Giới hạn khối lượng mỗi lệnh theo KL TB20 (tr.58: 10–20%); mức giữa dùng làm mặc định. */
  liquidityPct: 0.15,
  liquidityBand: [0.1, 0.15, 0.2],
  stopATR: 0.5
};
var WYCKOFF_PLAN_NOTE = "V\xED d\u1EE5 minh ho\u1EA1 theo t\xE0i li\u1EC7u (3 l\u1EA7n, ch\u1EC9 mua th\xEAm khi l\u1EA7n tr\u01B0\u1EDBc \u0111ang l\xE3i, kh\xF4ng b\xECnh qu\xE2n gi\xE1 xu\u1ED1ng) \u2014 KH\xD4NG ph\u1EA3i khuy\u1EBFn ngh\u1ECB. \u0110i\u1EC3m v\xE0o ch\u01B0a c\xF3 l\u1EE3i th\u1EBF \u0111\xE3 ki\u1EC3m \u0111\u1ECBnh tr\xEAn d\u1EEF li\u1EC7u VN (POE v3 ngo\xE0i m\u1EABu PF 0,46). Kh\u1ED1i l\u01B0\u1EE3ng m\u1ED7i l\u1EC7nh 10\u201320% KL TB20 (m\u1EB7c \u0111\u1ECBnh 15%).";
var idx = (bars, d) => d ? bars.findIndex((b) => b.date === d) : -1;
var lastOf = (w, names) => [...w.events].filter((e) => names.includes(e.event) && e.confirmedIndex != null).sort((a, b) => a.index - b.index).pop() ?? null;
var firstOf = (w, names) => [...w.events].filter((e) => names.includes(e.event)).sort((a, b) => a.index - b.index)[0] ?? null;
function phaseSegments(bars, w) {
  if ((w.status ?? "active") !== "active" || w.phase === "undetermined") return [];
  const firstEv = w.events.length ? Math.min(...w.events.map((e) => e.index)) : -1;
  const start = w.rangeStartDate ? idx(bars, w.rangeStartDate) : firstEv;
  if (start < 0) return [];
  const last = bars.length - 1;
  const endR = w.rangeEndDate ? idx(bars, w.rangeEndDate) : last;
  const long = w.phase === "accumulation" || w.phase === "spring" || w.phase === "test" || w.phase === "markup";
  const climax = firstOf(w, long ? ["PS", "SC"] : ["PSY", "BC"]);
  const aEnd = lastOf(w, ["ST", "AR"]);
  const cEv = lastOf(w, long ? ["Spring"] : ["UT", "UTAD"]);
  const dEv = lastOf(w, long ? ["SOS"] : ["SOW"]);
  const marks = [];
  const aStart = climax ? Math.min(climax.index, start) : null;
  if (aStart != null) marks.push({ phase: "A", at: aStart });
  const bStart = aEnd && aEnd.index > (aStart ?? -1) ? aEnd.index : aStart != null ? Math.min(last, aStart + 5) : start;
  marks.push({ phase: "B", at: bStart });
  if (cEv && cEv.index > bStart) marks.push({ phase: "C", at: cEv.index });
  if (dEv && dEv.index > marks[marks.length - 1].at) marks.push({ phase: "D", at: dEv.index });
  const close = bars[last].close;
  const beyond = w.rangeHigh != null && w.rangeLow != null && (long ? close > w.rangeHigh : close < w.rangeLow);
  const lastMark = () => marks[marks.length - 1];
  if (w.wyckoffPhase === "E" || lastMark().phase === "D" && beyond && endR >= 0 && endR < last) {
    const eAt = Math.max(lastMark().at + 1, endR >= 0 ? endR : last);
    if (eAt <= last) marks.push({ phase: "E", at: eAt });
  }
  const ORDER = "ABCDE";
  if (w.wyckoffPhase) {
    const k = ORDER.indexOf(w.wyckoffPhase);
    while (marks.length > 1 && ORDER.indexOf(lastMark().phase) > k) marks.pop();
    if (ORDER.indexOf(lastMark().phase) < k) {
      const after = w.events.filter((e) => e.confirmedIndex != null && e.index > lastMark().at).map((e) => e.index);
      const at = after.length ? Math.max(...after) : lastMark().at + 1;
      if (at <= last) marks.push({ phase: w.wyckoffPhase, at });
    }
  }
  for (let i = marks.length - 1; i > 0; i--) if (marks[i].at <= marks[i - 1].at) marks.splice(i - 1, 1);
  const segs = marks.map((m, i) => {
    const e = i + 1 < marks.length ? Math.max(m.at, marks[i + 1].at - 1) : last;
    return { phase: m.phase, startIndex: m.at, endIndex: e, startDate: bars[m.at].date, endDate: bars[e].date, current: i === marks.length - 1 };
  });
  return segs;
}
function tradePlan3(bars, w) {
  if ((w.status ?? "active") !== "active" || w.phase === "undetermined" || w.rangeHigh == null || w.rangeLow == null || !bars.length) return null;
  const long = w.phase === "accumulation" || w.phase === "spring" || w.phase === "test" || w.phase === "markup";
  const last = bars.length - 1;
  const atr4 = atrSeries(bars, 14);
  const a = atr4[last] || 0;
  const H = w.rangeHigh, L = w.rangeLow;
  const ev = w.evidence ?? null;
  const tranches = [];
  const S = WYCKOFF_PLAN.sizes;
  const fmtP = (v2) => Math.round(v2).toLocaleString("vi-VN");
  if (long) {
    const sp = ev?.springs.filter((x) => x.side === "spring").pop() ?? null;
    const spring = lastOf(w, ["Spring"]);
    const a1 = sp?.actionable ? sp.kind === 3 ? sp.confirmedIndex : sp.test.index : -1;
    const s1Stop = (sp?.price ?? spring?.price ?? L) - WYCKOFF_PLAN.stopATR * a;
    tranches.push({
      n: 1,
      sizePct: S[0],
      label: "L\u1EA7n 1 \u2014 Spring #3, ho\u1EB7c Test c\u1EE7a Spring #1/#2",
      price: a1 >= 0 ? bars[a1].close : null,
      stop: s1Stop,
      status: sp ? a1 >= 0 ? "done" : "pending" : "na",
      date: a1 >= 0 ? bars[a1].date : null,
      note: sp ? a1 >= 0 ? `Spring #${sp.kind}${sp.test ? `, Test ${sp.test.date}` : ""}` : `Spring #${sp.kind} \u2014 ch\u1EDD Test KL th\u1EA5p` : "ch\u01B0a c\xF3 Spring trong c\u1EA5u tr\xFAc"
    });
    const sos = [...w.events].filter((e) => e.event === "SOS" && e.confirmedIndex != null && e.index > a1).sort((x, y) => x.index - y.index).pop() ?? null;
    let a2 = -1, a2Name = "";
    if (a1 >= 0 && sos) {
      const lps = [...w.events].filter((e) => e.event === "LPS" && e.index > sos.index).sort((x, y) => x.index - y.index)[0];
      const buec = ev?.breaks.find((x) => x.kind === "JAC" && !x.failed && x.backup && x.backup.index > Math.max(a1, sos.index))?.backup ?? null;
      const cand = [lps ? { i: lps.index, n: "LPS" } : null, buec ? { i: buec.index, n: "BUEC" } : null].filter(Boolean);
      const first = cand.sort((x, y) => x.i - y.i)[0];
      if (first) {
        a2 = first.i;
        a2Name = first.n;
      }
    }
    tranches.push({
      n: 2,
      sizePct: S[1],
      label: "L\u1EA7n 2 \u2014 LPS / BUEC sau SOS (JAC)",
      price: a2 >= 0 ? bars[a2].close : null,
      stop: a2 >= 0 ? bars[a2].low - WYCKOFF_PLAN.stopATR * a : null,
      status: a1 < 0 ? "pending" : a2 >= 0 ? "done" : "pending",
      date: a2 >= 0 ? bars[a2].date : null,
      note: a1 < 0 ? "ch\u1EDD l\u1EA7n 1" : a2 >= 0 ? `${a2Name} ${bars[a2].date}; d\u1EDDi c\u1EAFt l\u1ED7 l\u1EA7n 1 v\u1EC1 ho\xE0 v\u1ED1n` : sos ? "ch\u1EDD nh\u1ECBp l\xF9i KL th\u1EA5p v\u1EC1 kh\xE1ng c\u1EF1 c\u0169 (LPS / BUEC)" : "ch\u1EDD SOS"
    });
    let lvl = H;
    if (sos) for (let j = sos.index; j <= (a2 >= 0 ? a2 : last); j++) lvl = Math.max(lvl, bars[j].high);
    let a3 = -1;
    if (a2 >= 0) {
      for (let j = a2 + 1; j <= last; j++) if (bars[j].close > lvl) {
        a3 = j;
        break;
      }
    }
    tranches.push({
      n: 3,
      sizePct: S[2],
      label: "L\u1EA7n 3 \u2014 v\u01B0\u1EE3t \u0111\u1EC9nh SOS / BU",
      price: lvl,
      stop: a2 >= 0 ? bars[a2].low - WYCKOFF_PLAN.stopATR * a : null,
      status: a3 >= 0 ? "done" : "pending",
      date: a3 >= 0 ? bars[a3].date : null,
      note: a2 < 0 ? "ch\u1EDD l\u1EA7n 2" : a3 >= 0 ? "\u0111\xE3 v\u01B0\u1EE3t \u2014 d\u1EDDi c\u1EAFt l\u1ED7 d\u01B0\u1EDBi LPS" : `ch\u1EDD \u0111\xF3ng c\u1EEDa tr\xEAn ${fmtP(lvl)}`
    });
  } else {
    const ut = ev?.springs.filter((x) => x.side === "ut").pop() ?? null;
    const a1 = ut?.actionable ? ut.kind === 3 ? ut.confirmedIndex : ut.test.index : -1;
    tranches.push({
      n: 1,
      sizePct: S[0],
      label: "B\u01B0\u1EDBc 1 \u2014 UT #3, ho\u1EB7c Test c\u1EE7a UT",
      price: a1 >= 0 ? bars[a1].close : null,
      stop: ut ? ut.price + WYCKOFF_PLAN.stopATR * a : null,
      status: ut ? a1 >= 0 ? "done" : "pending" : "na",
      date: a1 >= 0 ? bars[a1].date : null,
      note: ut ? `UT #${ut.kind}${a1 >= 0 ? "" : " \u2014 ch\u1EDD Test"}` : "ch\u01B0a c\xF3 UT trong c\u1EA5u tr\xFAc"
    });
    const sow = [...w.events].filter((e) => e.event === "SOW" && e.confirmedIndex != null && e.index > a1).sort((x, y) => x.index - y.index).pop() ?? null;
    const lpsy = sow ? [...w.events].filter((e) => e.event === "LPSY" && e.index > sow.index).sort((x, y) => x.index - y.index)[0] ?? null : null;
    tranches.push({
      n: 2,
      sizePct: S[1],
      label: "B\u01B0\u1EDBc 2 \u2014 LPSY sau SOW",
      price: lpsy ? bars[lpsy.index].close : null,
      stop: lpsy ? bars[lpsy.index].high + WYCKOFF_PLAN.stopATR * a : null,
      status: lpsy ? "done" : "pending",
      date: lpsy?.date ?? null,
      note: lpsy ? `LPSY ${lpsy.date}` : sow ? "ch\u1EDD nh\u1ECBp h\u1ED3i KL th\u1EA5p (LPSY)" : "ch\u1EDD SOW"
    });
    const lvl = L;
    let a3 = -1;
    for (let j = Math.max(a1, idx(bars, w.rangeStartDate)) + 1; j <= last; j++) if (bars[j].close < lvl) {
      a3 = j;
      break;
    }
    tranches.push({
      n: 3,
      sizePct: S[2],
      label: "B\u01B0\u1EDBc 3 \u2014 \u0111\xF3ng c\u1EEDa th\u1EE7ng h\u1ED7 tr\u1EE3 range",
      price: a3 >= 0 ? bars[a3].close : lvl,
      stop: null,
      status: a3 >= 0 ? "done" : "pending",
      date: a3 >= 0 ? bars[a3].date : null,
      note: a3 >= 0 ? "\u0111\xE3 th\u1EE7ng \u2014 tho\xE1t ph\u1EA7n c\xF2n l\u1EA1i (c\xE1c b\u01B0\u1EDBc gi\u1EA3m t\u1EF7 tr\u1ECDng kh\xF4ng b\u1EAFt bu\u1ED9c theo th\u1EE9 t\u1EF1)" : `ch\u1EDD \u0111\xF3ng c\u1EEDa d\u01B0\u1EDBi ${fmtP(lvl)}`
    });
  }
  let v = 0, c = 0;
  for (let j = Math.max(0, last - 19); j <= last; j++) {
    v += bars[j].volume;
    c++;
  }
  const adv = c ? v / c : 0;
  const lots = (pct3) => Math.floor(adv * pct3 / 100) * 100;
  const maxShares = adv > 0 ? lots(WYCKOFF_PLAN.liquidityPct) : null;
  const liquidity = adv > 0 ? WYCKOFF_PLAN.liquidityBand.map((pct3) => ({ pct: pct3, shares: lots(pct3), value: lots(pct3) * bars[last].close })) : [];
  return {
    side: long ? "buy" : "sell",
    title: long ? "K\u1EBF ho\u1EA1ch 3 l\u1EA7n mua (theo t\xE0i li\u1EC7u)" : "3 b\u01B0\u1EDBc gi\u1EA3m t\u1EF7 tr\u1ECDng (VN kh\xF4ng b\xE1n kh\u1ED1ng)",
    tranches,
    maxShares,
    maxValue: maxShares != null ? maxShares * bars[last].close : null,
    liquidity,
    note: WYCKOFF_PLAN_NOTE
  };
}

// src/lib/quant-core/wyckoffSignalValidation.ts
var WYCKOFF_SIGNAL_VALIDATION = {
  T1: { status: "EXPERIMENTAL", adverse: true, summary: "Ngo\xE0i m\u1EABu 132 l\u1EC7nh: th\u1EAFng 6,8%, TB \u22124,35%/l\u1EC7nh [KTC \u22125,47; \u22123,21], PF 0,14 \u2014 k\xE9m h\u01A1n v\xE0o l\u1EC7nh ng\u1EABu nhi\xEAn (\u22123,68%). Trong m\u1EABu PF 1,36: ph\u1EE5 thu\u1ED9c ch\u1EBF \u0111\u1ED9 th\u1ECB tr\u01B0\u1EDDng." },
  T2: { status: "EXPERIMENTAL", adverse: false, summary: "Ngo\xE0i m\u1EABu m\u1EDBi 5 l\u1EC7nh (< 30) \u2014 ch\u01B0a ki\u1EC3m \u0111\u1ECBnh \u0111\u01B0\u1EE3c. To\xE0n k\u1EF3 55 l\u1EC7nh PF 0,81." },
  T3: { status: "EXPERIMENTAL", adverse: false, summary: "Ngo\xE0i m\u1EABu m\u1EDBi 2 l\u1EC7nh (< 30) \u2014 ch\u01B0a ki\u1EC3m \u0111\u1ECBnh \u0111\u01B0\u1EE3c. To\xE0n k\u1EF3 27 l\u1EC7nh PF 1,55." },
  "PH-buy:C": { status: "EXPERIMENTAL", adverse: true, summary: "Ngo\xE0i m\u1EABu 54 l\u1EA7n: v\u01B0\u1EE3t tr\u1ED9i 20 phi\xEAn \u22123,01% [KTC \u22124,92; \u22120,94] \u2014 NG\u01AF\u1EE2C k\u1EF3 v\u1ECDng." },
  "PH-buy:D": { status: "EXPERIMENTAL", adverse: false, summary: "Ngo\xE0i m\u1EABu 40 l\u1EA7n: \u22120,31% [\u22123,51; 2,96]; to\xE0n k\u1EF3 \u22121,23% \u2014 kh\xF4ng c\xF3 l\u1EE3i th\u1EBF." },
  "PH-buy:E": { status: "EXPERIMENTAL", adverse: false, summary: "Ngo\xE0i m\u1EABu 67 l\u1EA7n: \u22121,05% [\u22123,06; 1,45] \u2014 kh\xF4ng c\xF3 l\u1EE3i th\u1EBF (v3: to\xE0n k\u1EF3 \u22124,98%, ng\u01B0\u1EE3c k\u1EF3 v\u1ECDng)." },
  "PH-sell:D": { status: "EXPERIMENTAL", adverse: false, summary: "Ngo\xE0i m\u1EABu 50 l\u1EA7n: +0,10% [\u22122,55; 2,76] \u2014 kh\xF4ng c\xF3 l\u1EE3i th\u1EBF." },
  "PH-sell:E": { status: "EXPERIMENTAL", adverse: false, summary: "Ngo\xE0i m\u1EABu 113 l\u1EA7n: \u22120,47% [\u22122,35; 1,44] \u2014 \u0111\xFAng chi\u1EC1u nh\u01B0ng ch\u01B0a c\xF3 \xFD ngh\u0129a." }
};

// src/lib/quant-core/wyckoffSignals.ts
var WYCKOFF_SIGNAL_FRESH_BARS = 5;
var LABEL = {
  T1: "L\u1EA7n 1 kh\u1EDBp (Spring #3 / Test)",
  T2: "L\u1EA7n 2 kh\u1EDBp (LPS / BUEC sau SOS)",
  T3: "L\u1EA7n 3 kh\u1EDBp (v\u01B0\u1EE3t \u0111\u1EC9nh BU)",
  "PH-buy:C": "V\xE0o Phase C (t\xEDch lu\u1EF9)",
  "PH-buy:D": "V\xE0o Phase D (t\xEDch lu\u1EF9)",
  "PH-buy:E": "V\xE0o Phase E (t\u0103ng)",
  "PH-sell:D": "V\xE0o Phase D (ph\xE2n ph\u1ED1i)",
  "PH-sell:E": "V\xE0o Phase E (gi\u1EA3m)"
};
function wyckoffSignals(bars, w) {
  if ((w.status ?? "active") !== "active" || w.phase === "undetermined" || !bars.length) return [];
  const last = bars.length - 1;
  const at = (d) => bars.findIndex((b) => b.date === d);
  const out = [];
  const push = (key, side2, date, knownIdx) => {
    if (knownIdx < 0) return;
    const age = last - knownIdx;
    out.push({ key, side: side2, label: LABEL[key], date, knownDate: bars[knownIdx].date, ageBars: age, fresh: age <= WYCKOFF_SIGNAL_FRESH_BARS, validation: WYCKOFF_SIGNAL_VALIDATION[key] });
  };
  const p = w.tranches;
  if (p && p.side === "buy") {
    for (const t of p.tranches) if (t.status === "done" && t.date) push(`T${t.n}`, "buy", t.date, at(t.date));
  }
  const cur = w.phases?.find((x) => x.current);
  if (cur) {
    const long = w.phase === "accumulation" || w.phase === "spring" || w.phase === "test" || w.phase === "markup";
    const key = `PH-${long ? "buy" : "sell"}:${cur.phase}`;
    if (LABEL[key]) {
      const opener = w.events.filter((e) => e.index === cur.startIndex && e.confirmedIndex != null).map((e) => e.confirmedIndex);
      push(key, long ? "buy" : "sell", cur.startDate, opener.length ? Math.max(...opener) : cur.startIndex);
    }
  }
  return out.sort((a, b) => a.ageBars - b.ageBars);
}

// src/lib/quant-core/eventStudy.ts
var COSTS = { buy: 15e-4, sell: 15e-4 + 1e-3 };

// src/lib/quant-core/obProbability.ts
var OBP_ENGINE = "ob-prob-1.0.0";
var OBP_TOUCH_WINDOW = 120;
var OBP_RESOLVE_WINDOW = 40;
var OBP_FOLLOW_UP = OBP_TOUCH_WINDOW + OBP_RESOLVE_WINDOW - 1;
var OBP_PRIOR_WEIGHT = 20;
var OBP_HP = 0.7;
var OBP_MIN_CELL = 50;
var OBP_WARMUP = 30;
var OBP_DISP_ATR = 1.5;
var OBP_VOLZ = 1;
var OBP_SPLIT = "2025-07-01";
var OBP_BOOT_N = 2e3;
var OBP_BOOT_SEED = 20261205;
function obOutcome(bars, atr4, z) {
  const t = z.confirmedIndex;
  const last = bars.length - 1;
  const bull = z.dir === "bullish";
  let k = -1;
  for (let i = t + 1; i <= Math.min(last, t + OBP_TOUCH_WINDOW); i++) {
    const b = bars[i];
    if (bull ? b.low <= z.top : b.high >= z.bottom) {
      k = i;
      break;
    }
  }
  if (k < 0) {
    return { kind: t + OBP_TOUCH_WINDOW <= last ? "NO_TOUCH" : "CENSORED", y: null, touchIndex: null, resolvedIndex: null };
  }
  const a = atr4[k];
  for (let i = k; i <= Math.min(last, k + OBP_RESOLVE_WINDOW - 1); i++) {
    const c = bars[i].close;
    if (bull ? c < z.bottom : c > z.top) return { kind: "BREAK", y: 0, touchIndex: k, resolvedIndex: i };
    if (bull ? c >= z.top + a : c <= z.bottom - a) return { kind: "HOLD", y: 1, touchIndex: k, resolvedIndex: i };
  }
  return { kind: k + OBP_RESOLVE_WINDOW - 1 <= last ? "EXPIRED" : "CENSORED", y: null, touchIndex: k, resolvedIndex: null };
}
var cellKey = (c) => `D${+c.d}V${+c.v}${c.kind}`;
var cellKeyDV = (c) => `D${+c.d}V${+c.v}`;
function obCell(ev) {
  return { d: ev.displacementATR >= OBP_DISP_ATR, v: ev.volZ != null && ev.volZ >= OBP_VOLZ, kind: ev.kind };
}
var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function assertSessionDates(bars) {
  for (let i = 0; i < bars.length; i++) {
    if (!DATE_RE.test(bars[i].date)) throw new Error(`OBP: ng\xE0y phi\xEAn kh\xF4ng h\u1EE3p l\u1EC7 "${bars[i].date}" (c\u1EA7n YYYY-MM-DD)`);
    if (i > 0 && !(bars[i].date > bars[i - 1].date)) throw new Error(`OBP: ng\xE0y phi\xEAn kh\xF4ng t\u0103ng d\u1EA7n t\u1EA1i ${bars[i].date}`);
  }
}
function buildObRecords(symbol, bars) {
  if (bars.length <= OBP_WARMUP) return [];
  assertSessionDates(bars);
  const st = computeStructure(bars);
  const zones = detectOrderBlocks(bars, st.events, st.atr);
  const last = bars.length - 1;
  const out = [];
  for (const z of zones) {
    if (z.confirmedIndex < OBP_WARMUP) continue;
    const ev = st.events.find((e) => e.index === z.createdByIndex && e.dir === z.dir);
    if (!ev) continue;
    const outcome = obOutcome(bars, st.atr, z);
    out.push({
      symbol,
      t: z.confirmedIndex,
      date: bars[z.confirmedIndex].date,
      dir: z.dir,
      top: z.top,
      bottom: z.bottom,
      cell: obCell(ev),
      outcome,
      resolvedDate: outcome.resolvedIndex != null ? bars[outcome.resolvedIndex].date : null,
      followUpOk: z.confirmedIndex + OBP_FOLLOW_UP <= last
    });
  }
  return out;
}
function baseRates(records, before) {
  const cells = {};
  const dv = {};
  let n = 0;
  let hold = 0;
  for (const r3 of records) {
    if (r3.outcome.y == null || r3.resolvedDate == null || !(r3.resolvedDate < before)) continue;
    n++;
    hold += r3.outcome.y;
    const a = cells[cellKey(r3.cell)] ??= { n: 0, hold: 0 };
    a.n++;
    a.hold += r3.outcome.y;
    const b = dv[cellKeyDV(r3.cell)] ??= { n: 0, hold: 0 };
    b.n++;
    b.hold += r3.outcome.y;
  }
  return { before, n, hold, r0: n > 0 ? hold / n : null, cells, dv };
}
function priorRate(rates, cell) {
  const c = rates.cells[cellKey(cell)];
  if (c && c.n >= OBP_MIN_CELL) return { r: c.hold / c.n, source: "CELL", hold: c.hold, n: c.n };
  const d = rates.dv[cellKeyDV(cell)];
  if (d && d.n >= OBP_MIN_CELL) return { r: d.hold / d.n, source: "DV", hold: d.hold, n: d.n };
  if (rates.r0 != null) return { r: rates.r0, source: "R0", hold: rates.hold, n: rates.n };
  return { r: null, source: "NONE", hold: 0, n: 0 };
}
function obProbability(rec, sameSymbol, rates) {
  let g = 0;
  let h = 0;
  for (const o of sameSymbol) {
    if (o.symbol !== rec.symbol || o.outcome.y == null || o.outcome.resolvedIndex == null) continue;
    if (o.outcome.resolvedIndex < rec.t) {
      if (o.outcome.y === 1) g++;
      else h++;
    }
  }
  const pr = priorRate(rates, rec.cell);
  if (pr.r == null) return { p: null, g, h, r: null, source: pr.source, hp: false };
  const p = (g + OBP_PRIOR_WEIGHT * pr.r) / (g + h + OBP_PRIOR_WEIGHT);
  const hp = 10 * (g * pr.n + OBP_PRIOR_WEIGHT * pr.hold) >= 7 * (g + h + OBP_PRIOR_WEIGHT) * pr.n;
  return { p, g, h, r: pr.r, source: pr.source, hp };
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 >>> 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
var brier = (xs) => xs.reduce((s2, x) => s2 + (x.p - x.y) ** 2, 0) / xs.length;
function brierSkill(xs, r0) {
  if (!xs.length) return null;
  const ref = brier(xs.map((x) => ({ p: r0, y: x.y })));
  if (!(ref > 0)) return null;
  return 1 - brier(xs) / ref;
}
function calibrationFit(xs) {
  if (xs.length < 3) return null;
  if (xs.some((x) => !(x.p > 0 && x.p < 1))) return null;
  const xr = xs.map((x) => Math.log(x.p / (1 - x.p)));
  const ys = xs.map((x) => x.y ? 1 : 0);
  const sy = ys.reduce((s2, y) => s2 + y, 0);
  if (sy === 0 || sy === ys.length) return null;
  let min1 = Infinity, max1 = -Infinity, min0 = Infinity, max0 = -Infinity;
  xr.forEach((x, i) => {
    if (ys[i]) {
      min1 = Math.min(min1, x);
      max1 = Math.max(max1, x);
    } else {
      min0 = Math.min(min0, x);
      max0 = Math.max(max0, x);
    }
  });
  if (max0 <= min1 || max1 <= min0) return null;
  const mu = xr.reduce((s2, x) => s2 + x, 0) / xr.length;
  const sd = Math.sqrt(xr.reduce((s2, x) => s2 + (x - mu) ** 2, 0) / xr.length);
  if (!(sd > 1e-12)) return null;
  const xv = xr.map((x) => (x - mu) / sd);
  const ll = (a2, b2) => {
    let s2 = 0;
    for (let i = 0; i < xv.length; i++) {
      const e = a2 + b2 * xv[i];
      s2 += ys[i] * e - (e > 0 ? e + Math.log1p(Math.exp(-e)) : Math.log1p(Math.exp(e)));
    }
    return s2;
  };
  const ybar = sy / ys.length;
  let a = Math.log(ybar / (1 - ybar));
  let b = 0;
  let cur = ll(a, b);
  for (let it = 0; it < 200; it++) {
    let g0 = 0, g1 = 0, h00 = 0, h01 = 0, h11 = 0;
    for (let i = 0; i < xv.length; i++) {
      const m = 1 / (1 + Math.exp(-(a + b * xv[i])));
      const w = m * (1 - m);
      g0 += ys[i] - m;
      g1 += (ys[i] - m) * xv[i];
      h00 += w;
      h01 += w * xv[i];
      h11 += w * xv[i] * xv[i];
    }
    const det = h00 * h11 - h01 * h01;
    if (!(det > 1e-300)) return null;
    const da = (h11 * g0 - h01 * g1) / det;
    const db = (h00 * g1 - h01 * g0) / det;
    let step = 1;
    let next = ll(a + da, b + db);
    while (!(next >= cur) && step > 1e-8) {
      step /= 2;
      next = ll(a + step * da, b + step * db);
    }
    if (!(next >= cur)) return null;
    a += step * da;
    b += step * db;
    cur = next;
    if (Math.abs(step * da) < 1e-12 && Math.abs(step * db) < 1e-12) {
      const B = b / sd;
      return { a: a - B * mu, b: B };
    }
  }
  return null;
}
function bootstrapSkill(xs, r0, n = OBP_BOOT_N, seed = OBP_BOOT_SEED) {
  const bySym = /* @__PURE__ */ new Map();
  for (const x of xs) {
    const arr = bySym.get(x.symbol);
    if (arr) arr.push(x);
    else bySym.set(x.symbol, [x]);
  }
  const syms = [...bySym.keys()].sort();
  if (!syms.length) return null;
  const rnd = mulberry32(seed);
  const vals = [];
  let undefinedDraws = 0;
  for (let i = 0; i < n; i++) {
    const sample = [];
    for (let j = 0; j < syms.length; j++) sample.push(...bySym.get(syms[Math.floor(rnd() * syms.length)]));
    const s2 = brierSkill(sample, r0);
    if (s2 == null) undefinedDraws++;
    else vals.push(s2);
  }
  if (!vals.length) return null;
  vals.sort((a, b) => a - b);
  const q = (f) => vals[Math.min(vals.length - 1, Math.max(0, Math.ceil(f * vals.length) - 1))];
  return { lo: q(0.025), hi: q(0.975), undefinedDraws };
}
function scoreObp(bySymbol, split = OBP_SPLIT) {
  const all = [...bySymbol.values()].flat();
  const rates = baseRates(all, split);
  const scored = [];
  let n = 0;
  let nHold = 0;
  let unscored = 0;
  for (const [, recs] of bySymbol) {
    for (const rec of recs) {
      if (rec.date < split || !rec.followUpOk || rec.outcome.y == null) continue;
      n++;
      nHold += rec.outcome.y;
      const pr = obProbability(rec, recs, rates);
      if (pr.p == null) {
        unscored++;
        continue;
      }
      scored.push({ symbol: rec.symbol, p: pr.p, y: rec.outcome.y, hp: pr.hp });
    }
  }
  const r0 = rates.r0;
  const complete = unscored === 0 && n > 0;
  const holdRate = n ? nHold / n : null;
  const skill = complete && r0 != null ? brierSkill(scored, r0) : null;
  const skillCi = complete && r0 != null ? bootstrapSkill(scored, r0) : null;
  const calib = complete ? calibrationFit(scored) : null;
  const hp = scored.filter((x) => x.hp);
  const hpHold = hp.reduce((s2, x) => s2 + x.y, 0);
  const hpHoldRate = hp.length ? hpHold / hp.length : null;
  const criteria = {
    a: n >= 300,
    b: skill != null && skill > 0 && skillCi != null && skillCi.undefinedDraws === 0 && skillCi.lo > 0,
    c: calib != null && calib.b >= 0.7 && calib.b <= 1.3,
    // hpHold/hpN ≥ nHold/n + 8/100, so bằng số nguyên (T-014 #2)
    d: complete && hp.length >= 100 && 100 * hpHold * n >= (100 * nHold + 8 * n) * hp.length
  };
  return {
    engine: OBP_ENGINE,
    split,
    r0,
    n,
    unscored,
    holdRate,
    skill,
    skillCi,
    calib,
    hpN: hp.length,
    hpHoldRate,
    criteria,
    pass: criteria.a && criteria.b && criteria.c && criteria.d
  };
}

// src/lib/quant-core/index.ts
var ENGINE_VERSION = "2.3.0";
var WYCKOFF_DEFAULT_ENGINE = "v2";
function wyckoffTimeframePolicy(tf) {
  const t = tf ?? "D";
  if (t === "1m" || t === "5m") return { enabled: false, note: `Wyckoff t\u1EAFt \u1EDF khung ${t}: khung qu\xE1 nh\u1ECF, nhi\u1EC5u, ch\u01B0a ki\u1EC3m \u0111\u1ECBnh \u2014 xem khung D.` };
  if (t === "15m" || t === "1H" || t === "4H") return { enabled: true, note: `Khung ${t}: Wyckoff khung nh\u1ECF kh\xF4ng th\u1EC3 hi\u1EC7n xu h\u01B0\u1EDBng, ch\u01B0a ki\u1EC3m \u0111\u1ECBnh \u2014 ch\u1EC9 d\xF9ng \u0111\u1EC3 tinh ch\u1EC9nh \u0111i\u1EC3m v\xE0o khi khung D \u0111\xE3 r\xF5.` };
  if (t === "W" || t === "M") return { enabled: true, note: `Khung ${t}: ch\u01B0a ki\u1EC3m \u0111\u1ECBnh th\u1ED1ng k\xEA (benchmark ch\u1EC9 tr\xEAn khung D).` };
  return { enabled: true, note: null };
}
function wyckoffFor(bars, engine, tf, isIndex, benchmark) {
  const policy = wyckoffTimeframePolicy(tf);
  const r3 = engine === "v3" ? classifyWyckoffV3(bars, { timeframe: tf, isIndex }) : classifyWyckoffV2(bars);
  if (!policy.enabled) {
    return { ...r3, phase: "undetermined", status: "insufficient", statusReason: policy.note, events: [], structures: [], historical: null, checks: [], caveats: [policy.note] };
  }
  const caveats = [...r3.caveats ?? []];
  if (policy.note && !caveats.some((c) => c.startsWith(`Khung ${tf}`))) caveats.unshift(policy.note);
  if (isIndex && !caveats.some((c) => c.includes("kh\xF4ng giao d\u1ECBch tr\u1EF1c ti\u1EBFp"))) {
    caveats.push("VN-Index l\xE0 ch\u1EC9 s\u1ED1, kh\xF4ng giao d\u1ECBch tr\u1EF1c ti\u1EBFp; kh\u1ED1i l\u01B0\u1EE3ng l\xE0 KL to\xE0n th\u1ECB tr\u01B0\u1EDDng (kh\xF4ng ph\u1EA3i d\xF2ng ti\u1EC1n v\xE0o m\u1ED9t t\xE0i s\u1EA3n).");
  }
  const bm = !isIndex && (tf ?? "D") === "D" ? benchmark : null;
  const tests = wyckoffNineTests(bars, r3, bm);
  const rsItem = isIndex ? tests?.items.find((x) => x.key === "rs") : void 0;
  if (rsItem) rsItem.value = "kh\xF4ng \xE1p d\u1EE5ng cho ch\u1EC9 s\u1ED1";
  const out = { ...r3, caveats, tests, phases: phaseSegments(bars, r3), tranches: isIndex ? null : tradePlan3(bars, r3) };
  out.signals = wyckoffSignals(bars, out);
  return out;
}

// src/lib/quant-core/convergence.ts
var CONVERGENCE_VERSION = "convergence-v2/H1";
var CONVERGENCE = {
  /** Trọng số (tổng 100) — đặt trước kiểm định. */
  weights: { wyckoff: 30, zone: 25, effort: 15, rs: 10, tests: 10, liquidity: 10 },
  gradeA: 70,
  gradeB: 50,
  /** Gom mức giá trong ±1,5% (như hợp lưu tay cầm của CAN SLIM). */
  clusterTol: 0.015,
  /** Cụm hợp lưu phải nằm trong 1,5 ATR quanh giá (phía mua: dưới hoặc tại giá). */
  zoneATR: 1.5,
  effortBars: 20,
  /** Sức chứa mỗi lệnh = 15% GTGD TB20: ≥ 5 tỷ đủ điểm, ≥ 2 tỷ nửa điểm. */
  liquidityPct: 0.15,
  liquidityFull: 5e9,
  liquidityHalf: 2e9,
  /** Tín hiệu kế hoạch 3 lần trong ≤ 5 nến -> trạng thái READY. */
  freshBars: 5
};
var BULL_VSA = /* @__PURE__ */ new Set(["Selling Climax", "Stopping Volume", "Shakeout", "No Supply"]);
var BEAR_VSA = /* @__PURE__ */ new Set(["Buying Climax", "Upthrust", "No Demand"]);
function clusterLevels(levels, tol = CONVERGENCE.clusterTol) {
  const sorted = levels.filter((x) => Number.isFinite(x.price) && x.price > 0).sort((a, b) => a.price - b.price);
  const out = [];
  for (const x of sorted) {
    const cl = out[out.length - 1];
    if (cl && Math.abs(x.price - cl.price) <= tol * x.price) {
      cl.price = (cl.price * cl.weight + x.price * x.weight) / (cl.weight + x.weight);
      cl.weight += x.weight;
      cl.low = Math.min(cl.low, x.price);
      cl.high = Math.max(cl.high, x.price);
      cl.sources.push(x.label);
      cl.kinds.add(x.kind);
    } else out.push({ price: x.price, weight: x.weight, low: x.price, high: x.price, sources: [x.label], kinds: /* @__PURE__ */ new Set([x.kind]) });
  }
  return out;
}
var isBuyPhase = (w) => w.phase === "accumulation" || w.phase === "spring" || w.phase === "test" || w.phase === "markup";
function convergenceAt(bars, benchmark, opts = {}) {
  if (bars.length < 60) return null;
  const w = wyckoffFor(bars, WYCKOFF_DEFAULT_ENGINE, "D", false, benchmark ?? null);
  if (w.status !== "active" || w.phase === "undetermined") return null;
  const buy = isBuyPhase(w);
  const side2 = buy ? "buy" : "sell";
  const dir = buy ? "bullish" : "bearish";
  const last = bars.length - 1;
  const close = bars[last].close;
  const atr4 = atrSeries(bars, 14);
  const a = atr4[last] || close * 0.02;
  const W2 = CONVERGENCE.weights;
  const comp = [];
  const add = (key, label, max, frac, value) => comp.push({ key, label, max, points: Math.round(max * Math.max(0, Math.min(1, frac)) * 10) / 10, ok: frac >= 0.5, value });
  const cur = w.phases?.find((x) => x.current)?.phase ?? null;
  const spring = w.evidence?.springs.filter((x) => x.side === (buy ? "spring" : "ut")).pop() ?? null;
  const wFrac = buy ? cur === "D" ? 0.9 : cur === "E" ? 0.7 : cur === "C" ? spring?.actionable ? 1 : 0.6 : 0.3 : cur === "D" || cur === "E" ? 1 : cur === "C" ? spring?.actionable ? 0.8 : 0.6 : 0.3;
  add(
    "wyckoff",
    "Wyckoff \u0111ang ho\u1EA1t \u0111\u1ED9ng (pha A\u2013E)",
    W2.wyckoff,
    wFrac,
    `${buy ? "T\xEDch lu\u1EF9" : "Ph\xE2n ph\u1ED1i"} \xB7 Phase ${cur ?? w.wyckoffPhase ?? "?"}${spring ? ` \xB7 ${spring.side === "spring" ? "Spring" : "UT"} #${spring.kind}${spring.actionable ? " \u0111\u1EE7 \u0111i\u1EC1u ki\u1EC7n" : " ch\u1EDD Test"}` : ""}`
  );
  const st = computeStructure(bars);
  const obs = detectOrderBlocks(bars, st.events, st.atr).filter((z) => z.dir === dir && z.status === "ACTIVE");
  const fvgs = detectFVG(bars, st.atr, { limitPct: 0.07 }).filter((g) => g.dir === dir && (g.state === "OPEN" || g.state === "PARTIAL"));
  const levels = [];
  const lv = (kind, label, price, weight) => {
    if (price != null && Number.isFinite(price)) levels.push({ kind, label, price, weight });
  };
  if (buy) {
    lv("wyckoff", "H\u1ED7 tr\u1EE3 range Wyckoff", w.rangeLow, 1);
    const creek = w.evidence?.creek?.points;
    if (creek?.length) lv("wyckoff", "Creek", creek[creek.length - 1].price, 0.8);
    const lps = w.events.filter((e) => e.event === "LPS").pop();
    if (lps) lv("wyckoff", "LPS", lps.price, 1);
    if (spring) lv("wyckoff", "\u0110\xE1y Spring", spring.price, 0.8);
  } else {
    lv("wyckoff", "Kh\xE1ng c\u1EF1 range Wyckoff", w.rangeHigh, 1);
    const ice = w.evidence?.ice?.points;
    if (ice?.length) lv("wyckoff", "ICE", ice[ice.length - 1].price, 0.8);
    const lpsy = w.events.filter((e) => e.event === "LPSY").pop();
    if (lpsy) lv("wyckoff", "LPSY", lpsy.price, 1);
    if (spring) lv("wyckoff", "\u0110\u1EC9nh UT", spring.price, 0.8);
  }
  for (const z of obs.slice(-3)) lv("ob", `OB ${buy ? "t\u0103ng" : "gi\u1EA3m"} ${z.date}`, (z.top + z.bottom) / 2, 1);
  for (const g of fvgs.slice(-3)) lv("fvg", `FVG ${buy ? "t\u0103ng" : "gi\u1EA3m"} ${g.endDate}`, (g.top + g.bottom) / 2, 0.8);
  const vp = buildVolumeProfile(bars.slice(-60), { method: "triangular" });
  if (vp) lv("poc", "POC 60 phi\xEAn", vp.poc, 0.7);
  const dr = computeDealingRange(bars, st.pivots);
  if (dr) {
    const anchor = dr.highIndex < dr.lowIndex ? dr.highIndex : dr.lowIndex;
    const pts3 = anchoredVwap(bars, anchor);
    const lastV = pts3[pts3.length - 1];
    if (lastV) lv("avwap", "AVWAP swing", lastV.vwap, 0.7);
  }
  const clusters = clusterLevels(levels).filter((c2) => (buy ? c2.price <= close + 0.25 * a : c2.price >= close - 0.25 * a) && Math.abs(close - c2.price) <= CONVERGENCE.zoneATR * a);
  const best = clusters.sort((x, y) => y.kinds.size - x.kinds.size || y.weight - x.weight)[0] ?? null;
  const zone = best ? {
    price: best.price,
    low: best.low,
    high: best.high,
    weight: Math.round(best.weight * 100) / 100,
    sources: best.sources,
    kinds: [...best.kinds],
    distancePct: (close / best.price - 1) * 100
  } : null;
  add(
    "zone",
    "H\u1EE3p l\u01B0u v\xF9ng gi\xE1 c\xF9ng chi\u1EC1u (Wyckoff \u2229 OB \u2229 FVG \u2229 POC \u2229 AVWAP)",
    W2.zone,
    zone ? (zone.kinds.length - 1) / 3 + (zone.kinds.includes("wyckoff") ? 0.15 : 0) : 0,
    zone ? `${zone.kinds.length} lo\u1EA1i m\u1EE9c \xB7 ${Math.round(zone.low).toLocaleString("vi-VN")}\u2013${Math.round(zone.high).toLocaleString("vi-VN")} \xB7 c\xE1ch gi\xE1 ${zone.distancePct.toFixed(1)}%` : "kh\xF4ng c\xF3 c\u1EE5m trong 1,5 ATR"
  );
  const from = Math.max(0, last - CONVERGENCE.effortBars + 1);
  const vsa = detectVsa(bars).filter((s3) => s3.confirmedIndex >= from && s3.confirmedIndex <= last);
  const good = vsa.filter((s3) => (buy ? BULL_VSA : BEAR_VSA).has(s3.type)).length;
  const bad = vsa.filter((s3) => (buy ? BEAR_VSA : BULL_VSA).has(s3.type)).length;
  const act = w.tests?.items.find((x) => x.key === "activity") ?? null;
  add(
    "effort",
    buy ? "Cung c\u1EA1n / c\u1EA7u v\xE0o (VSA 20 phi\xEAn + KL t\u0103ng > KL gi\u1EA3m)" : "C\u1EA7u c\u1EA1n / cung ra (VSA 20 phi\xEAn + KL gi\u1EA3m > KL t\u0103ng)",
    W2.effort,
    (good > bad ? 0.5 : 0) + (act?.ok === true ? 0.5 : 0),
    `VSA c\xF9ng chi\u1EC1u ${good} / ng\u01B0\u1EE3c chi\u1EC1u ${bad}${act ? ` \xB7 ${act.value}` : ""}`
  );
  const rs = w.tests?.rs ?? null;
  add(
    "rs",
    buy ? "M\u1EA1nh h\u01A1n VN-Index (20 phi\xEAn)" : "Y\u1EBFu h\u01A1n VN-Index (20 phi\xEAn)",
    W2.rs,
    rs ? (buy ? rs.diffPct > 0 : rs.diffPct < 0) ? 1 : 0 : 0,
    rs ? `m\xE3 ${rs.stockPct >= 0 ? "+" : ""}${rs.stockPct.toFixed(1)}% \xB7 VN-Index ${rs.indexPct >= 0 ? "+" : ""}${rs.indexPct.toFixed(1)}%` : "ch\u01B0a c\xF3 d\u1EEF li\u1EC7u ch\u1EC9 s\u1ED1"
  );
  const t9 = w.tests ?? null;
  add("tests", `9 ph\xE9p th\u1EED ${buy ? "mua" : "b\xE1n"}`, W2.tests, t9 && t9.avail ? t9.passed / t9.avail : 0, t9 ? `${t9.passed}/${t9.avail} \u0111\u1EA1t` : "\u2014");
  let s2 = 0, c = 0;
  for (let j = from; j <= last; j++) {
    const b = bars[j];
    s2 += Number(b.value) > 0 ? Number(b.value) : b.close * b.volume;
    c++;
  }
  const avgValue20 = opts.avgValue20 ?? (c ? s2 / c : 0);
  const cap = avgValue20 * CONVERGENCE.liquidityPct;
  add("liquidity", "S\u1EE9c ch\u1EE9a m\u1ED7i l\u1EC7nh (15% GTGD TB20)", W2.liquidity, cap >= CONVERGENCE.liquidityFull ? 1 : cap >= CONVERGENCE.liquidityHalf ? 0.5 : 0, `${(cap / 1e9).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} t\u1EF7 \u0111\u1ED3ng`);
  const score = Math.round(comp.reduce((x, y) => x + y.points, 0));
  const grade = score >= CONVERGENCE.gradeA ? "A" : score >= CONVERGENCE.gradeB ? "B" : "C";
  const tr = w.tranches?.tranches.filter((x) => x.status === "done").pop() ?? null;
  const signals = (w.signals ?? []).map((x) => ({ key: x.key, knownDate: x.knownDate, fresh: x.fresh, adverse: x.validation.adverse }));
  const ready = signals.some((x) => x.fresh && /^T[123]$/.test(x.key)) || w.tranches?.side === "sell" && signals.some((x) => x.fresh);
  return {
    version: CONVERGENCE_VERSION,
    side: side2,
    status: ready ? "READY" : "WATCH",
    score,
    grade,
    components: comp,
    zone,
    levels,
    wyckoff: {
      engine: w.engine ?? WYCKOFF_DEFAULT_ENGINE,
      phase: w.phase,
      wyckoffPhase: w.wyckoffPhase ?? null,
      kind: w.kind ?? null,
      cyclePhase: cur,
      rangeHigh: w.rangeHigh,
      rangeLow: w.rangeLow,
      rangeStartDate: w.rangeStartDate,
      rangeEndDate: w.rangeEndDate,
      testsPassed: t9?.passed ?? null,
      testsAvail: t9?.avail ?? null,
      tranche: tr ? { n: tr.n, status: tr.status, date: tr.date } : null,
      signals
    },
    liquidity: { avgValue20: Math.round(avgValue20), capacity: [0.1, 0.15, 0.2].map((pct3) => ({ pct: pct3, value: Math.round(avgValue20 * pct3) })) },
    dataAsOf: bars[last].date,
    close
  };
}

// src/lib/quant-core/mtf/patterns.ts
var neckAt = (nk, j) => nk.i1 === nk.i0 ? nk.p0 : nk.p0 + (nk.p1 - nk.p0) * (j - nk.i0) / (nk.i1 - nk.i0);
function contextOf(dir, lowIdx, ready, bars, x, dow) {
  if (dir === 1) return x.slope[lowIdx] > 0 ? "reaccum" : "reversal";
  return x.slope[ready] > 0 && bars[ready].close > x.maSlow[ready] && dow[ready] === 1 ? "countertrend" : "reversal";
}
function detectPatterns(bars, atr4, mid, x, dow, p) {
  const n = bars.length;
  const close = bars.map((b) => b.close);
  const found = [];
  for (let j = 0; j < mid.length; j++) {
    const last = mid[j];
    const dir = last.kind === "L" ? 1 : -1;
    const seq = mid.slice(Math.max(0, j - 4), j + 1);
    const a = Math.max(atr4[last.index], 1e-9);
    const tol = p.patternTol * a;
    let pat = null;
    if (seq.length === 5 && seq[0].kind === last.kind && seq[2].kind === last.kind) {
      const [s1, n12, hd, n22, s2] = seq;
      if (dir * (s1.price - hd.price) > tol * 0.5 && dir * (s2.price - hd.price) > tol * 0.5) {
        const steep = Math.abs(n22.price - n12.price) > p.neckMaxSlopeAtr * a;
        const neck = steep ? { i0: n22.index, p0: n22.price, i1: n22.index, p1: n22.price } : { i0: n12.index, p0: n12.price, i1: n22.index, p1: n22.price };
        pat = {
          type: dir === 1 ? "IHS" : "HS",
          dir,
          context: "reversal",
          points: [
            { index: s1.index, price: s1.price, label: "Vai tr\xE1i" },
            { index: n12.index, price: n12.price, label: "C\u1ED5" },
            { index: hd.index, price: hd.price, label: "\u0110\u1EA7u" },
            { index: n22.index, price: n22.price, label: "C\u1ED5" },
            { index: s2.index, price: s2.price, label: "Vai ph\u1EA3i" }
          ],
          neck,
          start: s1.index,
          confirmedIndex: s2.confirmedIndex,
          breakIndex: null,
          failIndex: null,
          followIndex: null,
          height: 0,
          target: 0
        };
      }
    }
    if (!pat && seq.length >= 3) {
      const [b1, nk, b2] = seq.slice(-3);
      if (b1.kind === last.kind && dir * (b2.price - b1.price) >= -tol && Math.abs(b2.price - b1.price) <= 3 * tol) {
        pat = {
          type: dir === 1 ? "W" : "M",
          dir,
          context: "reversal",
          points: [
            { index: b1.index, price: b1.price, label: dir === 1 ? "\u0110\xE1y 1" : "\u0110\u1EC9nh 1" },
            { index: nk.index, price: nk.price, label: "C\u1ED5" },
            { index: b2.index, price: b2.price, label: dir === 1 ? "\u0110\xE1y 2" : "\u0110\u1EC9nh 2" }
          ],
          neck: { i0: nk.index, p0: nk.price, i1: nk.index, p1: nk.price },
          start: b1.index,
          confirmedIndex: b2.confirmedIndex,
          breakIndex: null,
          failIndex: null,
          followIndex: null,
          height: 0,
          target: 0
        };
      }
    }
    if (!pat) continue;
    const extremes = pat.points.filter((q) => q.label !== "C\u1ED5");
    const ext = extremes.reduce((m, q) => dir === 1 ? q.price < m.price ? q : m : q.price > m.price ? q : m);
    const lastPt = pat.points[pat.points.length - 1];
    if (dir * (neckAt(pat.neck, lastPt.index) - ext.price) < p.neckMinAtr * a) continue;
    const first = pat.points[0], m4 = x.maSlow[first.index];
    if (!Number.isFinite(m4) || dir * (m4 - first.price) <= 0) continue;
    pat.height = Math.abs(neckAt(pat.neck, ext.index) - ext.price);
    pat.target = neckAt(pat.neck, lastPt.index) + dir * pat.height;
    pat.context = contextOf(dir, ext.index, Math.min(n - 1, pat.confirmedIndex), bars, x, dow);
    const ready = pat.confirmedIndex;
    for (let i = ready; i < Math.min(n, ready + p.breakBars); i++) if (dir * (close[i] - neckAt(pat.neck, i)) > 0) {
      pat.breakIndex = i;
      break;
    }
    if (pat.breakIndex == null && ready + p.breakBars <= n - 1) pat.failIndex = ready + p.breakBars;
    if (pat.breakIndex != null) {
      for (let i = pat.breakIndex; i < Math.min(n, pat.breakIndex + 3 * x.maFast); i++) {
        if (Number.isFinite(x.maSlow[i]) && dir * (close[i] - x.maSlow[i]) > 0 && dir * x.slope[i] > 0) {
          pat.followIndex = i;
          break;
        }
      }
    }
    found.push(pat);
  }
  const uniq = /* @__PURE__ */ new Map();
  for (const pt2 of found) {
    const key = `${pt2.dir}|${pt2.breakIndex ?? `x${pt2.confirmedIndex}`}`;
    const cur = uniq.get(key);
    if (!cur || (pt2.type === "IHS" || pt2.type === "HS") && (cur.type === "W" || cur.type === "M")) uniq.set(key, pt2);
  }
  return [...uniq.values()].sort((a, b) => a.confirmedIndex - b.confirmedIndex);
}
function patternStatusAt(p, t) {
  if (p.confirmedIndex > t) return null;
  if (p.breakIndex != null && p.breakIndex <= t) return "confirmed";
  if (p.failIndex != null && p.failIndex <= t) return "failed";
  return "forming";
}
var PATTERN_NAME = {
  W: "Hai \u0111\xE1y (W)",
  M: "Hai \u0111\u1EC9nh (M)",
  IHS: "Vai\u2013\u0111\u1EA7u\u2013vai ng\u01B0\u1EE3c",
  HS: "Vai\u2013\u0111\u1EA7u\u2013vai (Sanzon)"
};
var PATTERN_CONTEXT_TEXT = {
  reversal: { short: "\u0111\u1EA3o chi\u1EC1u", text: "Xu\u1EA5t hi\u1EC7n sau m\u1ED9t nh\u1ECBp xu h\u01B0\u1EDBng \u0111\xE3 ch\u1EEFng \u2014 \u0111\xFAng v\u1ECB tr\xED c\u1EE7a m\u1EABu \u0111\u1EA3o chi\u1EC1u." },
  reaccum: { short: "t\xE1i t\xEDch l\u0169y", text: "M\u1EABu \u0111\xE1y trong xu h\u01B0\u1EDBng t\u0103ng (MA ch\xE2n tr\xEAn d\u1ED1c l\xEAn) \u2014 n\u1EC1n t\xE1i t\xEDch l\u0169y [B], thu\u1EADn xu h\u01B0\u1EDBng." },
  countertrend: { short: "ng\u01B0\u1EE3c xu h\u01B0\u1EDBng", text: "M\u1EABu \u0111\u1EC9nh gi\u1EEFa xu h\u01B0\u1EDBng t\u0103ng c\xF2n nguy\xEAn (Dow t\u0103ng, MA d\u1ED1c l\xEAn) \u2014 theo t\xE0i li\u1EC7u, b\xE1n theo m\u1EABu n\xE0y l\u1EE3i th\u1EBF th\u1EA5p." }
};

// src/lib/quant-core/mtf/align.ts
var dayKey = (date) => date.slice(0, 10);
function weekKey(date) {
  const d = /* @__PURE__ */ new Date(`${dayKey(date)}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow + 3);
  const y = d.getUTCFullYear();
  const wk = 1 + Math.floor((d.getTime() - Date.UTC(y, 0, 1)) / 864e5 / 7);
  return `${y}-W${String(wk).padStart(2, "0")}`;
}
function toWeekly(daily) {
  const out = [];
  let key = "";
  for (const b of daily) {
    const k = weekKey(b.date);
    const cur = out[out.length - 1];
    if (k !== key || !cur) {
      out.push({ ...b });
      key = k;
      continue;
    }
    cur.high = Math.max(cur.high, b.high);
    cur.low = Math.min(cur.low, b.low);
    cur.close = b.close;
    cur.volume += b.volume;
    cur.date = b.date;
  }
  return out;
}
function closedHtfIndex(ltf, htf, htfIsWeekly) {
  const key = htfIsWeekly ? (d) => weekKey(d) : dayKey;
  const hk = htf.map((b) => key(b.date));
  const out = new Array(ltf.length).fill(-1);
  let j = -1;
  for (let i = 0; i < ltf.length; i++) {
    const k = key(ltf[i].date);
    while (j + 1 < htf.length && hk[j + 1] < k) j++;
    out[i] = j;
  }
  return out;
}
var stageBias = (s2) => s2 === "UP" || s2 === "B" ? 1 : s2 === "DOWN" || s2 === "D" || s2 === "Bp" || s2 === "C" ? -1 : 0;
var BUY_CODES = /* @__PURE__ */ new Set(["M1", "M2", "M3", "G3", "L"]);
var VERDICT_DESCRIPTIVE = {
  "MUA": "C\u1EA5u tr\xFAc thu\u1EADn t\u0103ng",
  "CH\u1EDC MUA": "Ch\u1EDD t\xEDn hi\u1EC7u t\u0103ng",
  "\u0110\u1EE8NG NGO\xC0I": "Trung t\xEDnh",
  "GI\u1EA2M T\u1EF6 TR\u1ECCNG": "C\u1EA5u tr\xFAc suy y\u1EBFu",
  "B\xC1N": "C\u1EA5u tr\xFAc gi\u1EA3m"
};
var verdictLabel = (v, validated) => validated ? v : VERDICT_DESCRIPTIVE[v];
function alignMatrix(trend, entry, week, entryBuyRecent, opts = {}) {
  const rules = [];
  const cell = `Ng\xE0y:${trend}${entry ? ` \xD7 H1:${entry}` : ""}`;
  let verdict = "\u0110\u1EE8NG NGO\xC0I";
  let rule2 = "R6";
  let text = "";
  const e = entry ?? trend;
  const eBull = e === "UP" || e === "A" || e === "B";
  const eBear = e === "C" || e === "D" || e === "DOWN" || e === "Bp";
  const rrNg = opts.rrOk === false;
  const chase = (opts.extEntry ?? 0) > 0;
  switch (trend) {
    case "UP":
    case "B":
      rule2 = "R1";
      if ((opts.extDay ?? 0) > 0) {
        rule2 = "R3";
        verdict = "CH\u1EDC MUA";
        text = "Khung ng\xE0y t\u0103ng nh\u01B0ng gi\xE1 \u0111\xE3 l\u1EC7ch xa MA ch\xE2n tr\xEAn (qu\xE1 \u0111\xE0) \u2014 kh\xF4ng mua \u0111u\u1ED5i, ch\u1EDD \u0111i\u1EC1u ch\u1EC9nh v\u1EC1 MA (giai \u0111o\u1EA1n B t\xE1i t\xEDch l\u0169y).";
        rules.push("R3: qu\xE1 \u0111\xE0 \u2014 ch\u1EC9 mua \u1EDF nh\u1ECBp \u0111i\u1EC1u ch\u1EC9nh v\u1EC1 MA, kh\xF4ng mua \u1EDF v\xF9ng l\u1EC7ch xa.");
        break;
      }
      if (eBull && entryBuyRecent && !rrNg && !chase) {
        verdict = "MUA";
        text = trend === "B" ? "Khung ng\xE0y \u0111ang t\xE1i t\xEDch l\u0169y t\u1EA1i MA ch\xE2n tr\xEAn; khung v\xE0o l\u1EC7nh quay l\u1EA1i t\u0103ng v\xE0 c\xF3 t\xEDn hi\u1EC7u (L / Granville) \u2014 \u0111\xFAng \u0111i\u1EC3m v\xE0o c\u1EE7a t\xE0i li\u1EC7u." : "Khung ng\xE0y t\u0103ng; khung v\xE0o l\u1EC7nh quay l\u1EA1i t\u0103ng v\xE0 c\xF3 t\xEDn hi\u1EC7u (L / Granville) \u2014 thu\u1EADn c\u1EA3 hai khung.";
      } else if (eBull && entryBuyRecent && rrNg) {
        verdict = "CH\u1EDC MUA";
        text = "C\xF3 t\xEDn hi\u1EC7u thu\u1EADn khung nh\u01B0ng ph\u1EA7n th\u01B0\u1EDFng kh\xF4ng l\u1EDBn h\u01A1n r\u1EE7i ro (R:R < 1 \u2014 giao d\u1ECBch NG) \u2014 ch\u1EDD gi\xE1 v\u1EC1 g\u1EA7n \u0111i\u1EC3m c\u1EAFt l\u1ED7 h\u01A1n.";
      } else if (eBull && entryBuyRecent && chase) {
        verdict = "CH\u1EDC MUA";
        text = "C\xF3 t\xEDn hi\u1EC7u thu\u1EADn khung nh\u01B0ng khung v\xE0o l\u1EC7nh \u0111ang qu\xE1 \u0111\xE0 \u2014 kh\xF4ng mua \u0111u\u1ED5i, ch\u1EDD \u0111i\u1EC1u ch\u1EC9nh.";
      } else if (eBear) {
        verdict = "CH\u1EDC MUA";
        text = "Khung ng\xE0y t\u0103ng, khung v\xE0o l\u1EC7nh \u0111ang \u0111i\u1EC1u ch\u1EC9nh \u2014 ch\u1EDD khung nh\u1ECF quay l\u1EA1i t\u0103ng (\u0111i\u1EC3m L) r\u1ED3i m\u1EDBi mua.";
      } else if (trend === "B") {
        verdict = "CH\u1EDC MUA";
        text = "Khung ng\xE0y \u0111ang t\xE1i t\xEDch l\u0169y (\u0111i\u1EC1u ch\u1EC9nh v\u1EC1 MA ch\xE2n tr\xEAn) \u2014 v\xF9ng t\xECm \u0111i\u1EC3m mua, ch\u1EDD khung v\xE0o l\u1EC7nh b\u1EADt t\u0103ng.";
      } else {
        verdict = "CH\u1EDC MUA";
        text = "Khung ng\xE0y t\u0103ng \u2014 ch\u1EDD t\xEDn hi\u1EC7u (L / Granville 2\u20133) \u1EDF khung v\xE0o l\u1EC7nh.";
      }
      rules.push("R1: ch\u1EC9 m\u1EDF mua \u1EDF khung nh\u1ECF khi khung ng\xE0y \u0111ang t\u0103ng / t\xE1i t\xEDch l\u0169y, v\xE0 khung nh\u1ECF quay l\u1EA1i t\u0103ng c\xF9ng chi\u1EC1u.");
      if (verdict === "MUA" || rrNg) rules.push("C\u1ED5ng R:R: ch\u1EC9 mua khi ph\u1EA7n th\u01B0\u1EDFng l\u1EDBn h\u01A1n r\u1EE7i ro (R:R \u2265 1).");
      break;
    case "A":
      rule2 = "R6";
      if (eBull && entryBuyRecent && !rrNg && !chase) {
        verdict = "MUA";
        text = "Khung ng\xE0y v\u1EEBa t\u1EA1o \u0111\xE1y (M\u1ED8T); khung v\xE0o l\u1EC7nh \u0111\xE3 t\u0103ng \u2014 ch\u1EC9 mua th\u0103m d\xF2 (n\u1EEDa t\u1EF7 tr\u1ECDng) khi gi\xE1 ki\u1EC3m tra l\u1EA1i vi\u1EC1n c\u1ED5 / MA.";
      } else {
        verdict = "CH\u1EDC MUA";
        text = "Khung ng\xE0y \u0111ang t\u1EA1o \u0111\xE1y (M\u1ED8T) \u2014 ch\u1EDD gi\xE1 ki\u1EC3m tra l\u1EA1i vi\u1EC1n c\u1ED5 / MA ch\xE2n tr\xEAn v\xE0 gi\u1EEF \u0111\u01B0\u1EE3c.";
      }
      rules.push("R6: t\xEDch l\u0169y / \u0111\xE1y \u2014 ch\u1EC9 giao d\u1ECBch khi x\xE1c nh\u1EADn, t\u1EF7 tr\u1ECDng nh\u1ECF.");
      break;
    case "C":
      rule2 = "R4";
      verdict = "GI\u1EA2M T\u1EF6 TR\u1ECCNG";
      text = "Khung ng\xE0y \u0111ang ph\xE2n ph\u1ED1i / t\u1EA1o \u0111\u1EC9nh \u2014 kh\xF4ng mua \u0111u\u1ED5i, ch\u1ED1t l\u1EDDi d\u1EA7n, ch\u1EDD g\xE3y vi\u1EC1n c\u1ED5.";
      rules.push("R4: khung ng\xE0y \u1EDF giai \u0111o\u1EA1n C \u2014 kh\xF4ng m\u1EDF mua m\u1EDBi \u1EDF khung nh\u1ECF.");
      break;
    case "D":
    case "DOWN":
      rule2 = "R2";
      verdict = eBull ? "\u0110\u1EE8NG NGO\xC0I" : "B\xC1N";
      text = eBull ? "Khung ng\xE0y gi\u1EA3m \u2014 nh\u1ECBp t\u0103ng \u1EDF khung nh\u1ECF ch\u1EC9 l\xE0 h\u1ED3i k\u1EF9 thu\u1EADt, \u0111\u1EE9ng ngo\xE0i." : "Khung ng\xE0y gi\u1EA3m v\xE0 khung nh\u1ECF c\xF9ng chi\u1EC1u \u2014 b\xE1n / kh\xF4ng n\u1EAFm gi\u1EEF.";
      rules.push("R2: khung ng\xE0y gi\u1EA3m \u2014 kh\xF4ng mua, nh\u1ECBp h\u1ED3i khung nh\u1ECF l\xE0 c\u01A1 h\u1ED9i tho\xE1t h\xE0ng.");
      break;
    case "Bp":
      rule2 = "R5";
      verdict = eBear ? "B\xC1N" : "GI\u1EA2M T\u1EF6 TR\u1ECCNG";
      text = "Khung ng\xE0y h\u1ED3i l\xEAn MA trong xu h\u01B0\u1EDBng gi\u1EA3m \u2014 v\xF9ng MA l\xE0 \u0111i\u1EC3m b\xE1n, kh\xF4ng ph\u1EA3i \u0111i\u1EC3m mua.";
      rules.push("R5: B\u2032 \u2014 h\u1ED3i l\xEAn MA trong xu h\u01B0\u1EDBng gi\u1EA3m l\xE0 \u0111i\u1EC3m b\xE1n.");
      break;
    default:
      rule2 = "R6";
      verdict = e === "UP" && entryBuyRecent ? "CH\u1EDC MUA" : "\u0110\u1EE8NG NGO\xC0I";
      text = "Khung ng\xE0y \u0111i ngang \u2014 ch\u1EC9 mua g\u1EA7n bi\xEAn d\u01B0\u1EDBi v\xF9ng ho\u1EB7c khi ph\xE1 v\u1EE1 l\xEAn.";
      rules.push("R6: \u0111i ngang \u2014 giao d\u1ECBch \u1EDF bi\xEAn v\xF9ng / ch\u1EDD ph\xE1 v\u1EE1.");
  }
  let sizeMult = trend === "A" ? 0.5 : 1;
  const wb = stageBias(week), tb = stageBias(trend);
  if (week && wb !== 0 && tb !== 0 && wb !== tb) {
    sizeMult *= 0.5;
    rules.push("R7: khung tu\u1EA7n ng\u01B0\u1EE3c chi\u1EC1u khung ng\xE0y \u2014 gi\u1EA3m m\u1ED9t n\u1EEDa t\u1EF7 tr\u1ECDng.");
    if (verdict === "MUA") text += " Khung tu\u1EA7n ng\u01B0\u1EE3c chi\u1EC1u: ch\u1EC9 d\xF9ng n\u1EEDa t\u1EF7 tr\u1ECDng.";
  }
  return { verdict, rule: rule2, cell, sizeMult, text, rules };
}
var fmt2 = (x) => Math.abs(x) >= 100 ? x.toLocaleString("vi-VN", { maximumFractionDigits: 0 }) : x.toFixed(2).replace(".", ",");
function scenarios(a, extraZones = []) {
  const t = a.bars.length - 1;
  if (t < 1) return [];
  const c = a.bars[t].close, atr4 = Math.max(a.atr[t], 1e-9);
  const zones = [...a.zones, ...extraZones].filter((z) => z.strength >= 0.25);
  const above = zones.filter((z) => z.lo > c).sort((x, y) => x.mid - y.mid);
  const below = zones.filter((z) => z.hi < c).sort((x, y) => y.mid - x.mid);
  const pats = a.patterns.filter((p) => {
    const s2 = patternStatusAt(p, t);
    return s2 === "forming" || s2 === "confirmed" && t - p.breakIndex <= 20;
  });
  const bull = pats.filter((p) => p.dir === 1).pop();
  const bear = pats.filter((p) => p.dir === -1).pop();
  const out = [];
  const trigL = above[0] ? above[0].hi : c + atr4;
  const stopL = below[0] ? Math.min(below[0].lo - 0.5 * atr4, trigL - atr4) : trigL - 2 * atr4;
  const tgL = above.slice(1, 3).map((z) => z.mid);
  if (bull) tgL.push(bull.target);
  const targetsL = [...new Set(tgL.filter((x) => x > trigL).map((x) => +x.toFixed(4)))].sort((x, y) => x - y).slice(0, 3);
  const basisL = targetsL.length ? "zones" : "R-multiple";
  if (!targetsL.length) targetsL.push(trigL + 2 * (trigL - stopL));
  out.push({
    side: "L",
    title: "K\u1ECBch b\u1EA3n t\u0103ng",
    trigger: trigL,
    entry: trigL,
    stop: stopL,
    targets: targetsL,
    rr: trigL > stopL ? (targetsL[0] - trigL) / (trigL - stopL) : null,
    targetBasis: basisL,
    text: `N\u1EBFu gi\xE1 \u0110\xD3NG C\u1EECA tr\xEAn ${fmt2(trigL)}${bull ? ` (x\xE1c nh\u1EADn ${PATTERN_NAME[bull.type]})` : ""}: m\u1EE5c ti\xEAu ${targetsL.map(fmt2).join(" \u2192 ")}${basisL === "R-multiple" ? " (\u0111o theo 2R \u2014 ph\xEDa tr\xEAn kh\xF4ng c\xF2n v\xF9ng c\u1EA3n \u0111\xE3 bi\u1EBFt)" : ""}; c\u1EAFt l\u1ED7 d\u01B0\u1EDBi ${fmt2(stopL)}. Ch\u1ED1t m\u1ED9t n\u1EEDa \u1EDF m\u1EE5c ti\xEAu \u0111\u1EA7u.`
  });
  const trigS = below[0] ? below[0].lo : c - atr4;
  const stopS = above[0] ? Math.max(above[0].hi + 0.5 * atr4, trigS + atr4) : trigS + 2 * atr4;
  const tgS = below.slice(1, 3).map((z) => z.mid);
  if (bear) tgS.push(bear.target);
  const targetsS = [...new Set(tgS.filter((x) => x < trigS && x > 0).map((x) => +x.toFixed(4)))].sort((x, y) => y - x).slice(0, 3);
  const basisS = targetsS.length ? "zones" : "R-multiple";
  if (!targetsS.length) targetsS.push(Math.max(0, trigS - 2 * (stopS - trigS)));
  out.push({
    side: "S",
    title: "K\u1ECBch b\u1EA3n gi\u1EA3m",
    trigger: trigS,
    entry: trigS,
    stop: stopS,
    targets: targetsS,
    rr: stopS > trigS ? (trigS - targetsS[0]) / (stopS - trigS) : null,
    targetBasis: basisS,
    text: `N\u1EBFu gi\xE1 \u0110\xD3NG C\u1EECA d\u01B0\u1EDBi ${fmt2(trigS)}${bear ? ` (x\xE1c nh\u1EADn ${PATTERN_NAME[bear.type]})` : ""}: r\u1EE7i ro v\u1EC1 ${targetsS.map(fmt2).join(" \u2192 ")}${basisS === "R-multiple" ? " (\u0111o theo 2R \u2014 b\xEAn d\u01B0\u1EDBi kh\xF4ng c\xF2n h\u1ED7 tr\u1EE3 \u0111\xE3 bi\u1EBFt)" : ""} \u2014 tho\xE1t h\xE0ng / kh\xF4ng b\u1EAFt \u0111\xE1y.`
  });
  return out;
}
var recentBuy = (signals, t, within = 5) => signals.some((s2) => BUY_CODES.has(s2.code) && s2.confirmedIndex <= t && t - s2.confirmedIndex < within);

// src/lib/quant-core/mtf/core.ts
function smaSeries(values, period) {
  const out = new Array(values.length).fill(NaN);
  let s2 = 0;
  for (let i = 0; i < values.length; i++) {
    s2 += values[i];
    if (i >= period) s2 -= values[i - period];
    if (i >= period - 1) out[i] = s2 / period;
  }
  return out;
}
function indicators(bars, p) {
  const close = bars.map((b) => b.close);
  const maFast = smaSeries(close, p.maFast);
  const maSlow = smaSeries(close, p.maSlow);
  const atr4 = atrSeries(bars, p.atr);
  const n = bars.length;
  const slope2 = new Array(n).fill(NaN);
  const slopeFast = new Array(n).fill(NaN);
  const dev = new Array(n).fill(NaN);
  const spread = new Array(n).fill(NaN);
  for (let i = 0; i < n; i++) {
    const a = atr4[i] > 0 ? atr4[i] : NaN;
    if (i >= p.slopeLen) {
      slope2[i] = (maSlow[i] - maSlow[i - p.slopeLen]) / (p.slopeLen * a);
      slopeFast[i] = (maFast[i] - maFast[i - p.slopeLen]) / (p.slopeLen * a);
    }
    dev[i] = (close[i] - maSlow[i]) / a;
    spread[i] = (maFast[i] - maSlow[i]) / a;
  }
  const volAvg = smaSeries(bars.map((b) => b.volume), 20);
  return { maFast, maSlow, atr: atr4, slope: slope2, slopeFast, dev, spread, volAvg };
}
function zigzagSwings(bars, atr4, k, level, start = 0) {
  const out = [];
  const n = bars.length;
  if (n === 0 || start >= n) return out;
  let dir = 0;
  let extI = start, extP = bars[start].high, loI = start, loP = bars[start].low;
  for (let i = start + 1; i < n; i++) {
    const a = Number.isFinite(atr4[i]) && atr4[i] > 0 ? atr4[i] : atr4[start];
    const th = k * a, b = bars[i];
    if (dir >= 0) {
      if (b.high > extP) {
        extI = i;
        extP = b.high;
      }
      if (dir === 0 && b.low < loP) {
        loI = i;
        loP = b.low;
      }
      if (extP - b.low >= th && (dir === 1 || extP - loP >= th)) {
        if (dir === 0 && loI < extI) out.push({ kind: "L", index: loI, confirmedIndex: i, price: loP, level });
        out.push({ kind: "H", index: extI, confirmedIndex: i, price: extP, level });
        dir = -1;
        extI = i;
        extP = b.low;
        continue;
      }
    }
    if (dir <= 0) {
      if (dir === -1 && b.low < extP) {
        extI = i;
        extP = b.low;
      }
      if (dir === -1 && b.high - extP >= th) {
        out.push({ kind: "L", index: extI, confirmedIndex: i, price: extP, level });
        dir = 1;
        extI = i;
        extP = b.high;
      }
    }
  }
  return out;
}
function dowSeries(bars, sw) {
  const n = bars.length;
  const out = new Array(n).fill(0);
  const highs = [];
  const lows = [];
  let k = 0;
  let state = 0;
  let broken = false;
  for (let i = 0; i < n; i++) {
    let changed = false;
    while (k < sw.length && sw[k].confirmedIndex === i) {
      const s2 = sw[k++];
      (s2.kind === "H" ? highs : lows).push(s2.price);
      changed = true;
    }
    if (changed && highs.length >= 2 && lows.length >= 2) {
      const hh = highs[highs.length - 1] > highs[highs.length - 2];
      const hl = lows[lows.length - 1] > lows[lows.length - 2];
      const next = hh && hl ? 1 : !hh && !hl ? -1 : 0;
      if (next !== state || broken) {
        state = next;
        broken = false;
      }
    }
    const c = bars[i].close;
    if (!broken && state === 1 && lows.length && c < lows[lows.length - 1]) broken = true;
    if (!broken && state === -1 && highs.length && c > highs[highs.length - 1]) broken = true;
    out[i] = broken ? 0 : state;
  }
  return out;
}

// src/lib/quant-core/mtf/stages.ts
function stageMachine(bars, ind, patterns, large, p) {
  const n = bars.length;
  const stage = new Array(n).fill("RANGE");
  const stageAge = new Array(n).fill(0);
  const C2 = bars.map((b) => b.close), Lo = bars.map((b) => b.low), Hi = bars.map((b) => b.high);
  const { maFast: ma1, maSlow: ma4, atr: atr4, slope: slope2, slopeFast, dev, spread } = ind;
  const horizon = 3 * p.maFast;
  const bullBrk = new Array(n).fill(-1e9), bearBrk = new Array(n).fill(-1e9);
  const topForming = new Array(n).fill(false);
  for (const pt2 of patterns) {
    if (pt2.breakIndex != null) (pt2.dir > 0 ? bullBrk : bearBrk)[pt2.breakIndex] = pt2.breakIndex;
    if (pt2.dir < 0) {
      const end = pt2.breakIndex ?? Math.min(n - 1, pt2.confirmedIndex + p.breakBars);
      for (let i = pt2.confirmedIndex; i < end; i++) topForming[i] = true;
    }
  }
  for (let i = 1; i < n; i++) {
    bullBrk[i] = Math.max(bullBrk[i], bullBrk[i - 1]);
    bearBrk[i] = Math.max(bearBrk[i], bearBrk[i - 1]);
  }
  const lowerHigh4h = new Array(n).fill(false);
  const bigH = large.filter((s2) => s2.kind === "H").sort((x, y) => x.confirmedIndex - y.confirmedIndex);
  for (let k = 2; k < bigH.length; k++) {
    const flag = bigH[k - 1].price > bigH[k - 2].price && bigH[k].price < bigH[k - 1].price;
    for (let i = bigH[k].confirmedIndex; i < n; i++) lowerHigh4h[i] = flag;
  }
  let prev = "";
  let cur = "RANGE", age = 0;
  for (let i = 0; i < n; i++) {
    const valid = Number.isFinite(ma4[i]) && Number.isFinite(atr4[i]) && Number.isFinite(slope2[i]);
    if (valid) {
      const a = atr4[i], t = p.touchAtr * a;
      const up = C2[i] > ma4[i] && ma1[i] > ma4[i] && slope2[i] > 0;
      const down = C2[i] < ma4[i] && ma1[i] < ma4[i] && slope2[i] < 0;
      const war = Math.abs(spread[i]) < p.warAtr;
      const recentBear = i - bearBrk[i] <= horizon, recentBull = i - bullBrk[i] <= horizon;
      const nearMa = Lo[i] <= ma4[i] + t && C2[i] >= ma4[i] - t;
      const climax = dev[i] > p.overAtr * 0.5 && slopeFast[i] < 0 && lowerHigh4h[i];
      let s2;
      if (recentBear && C2[i] < ma4[i]) s2 = "D";
      else if (prev === "C" && C2[i] < ma4[i]) s2 = "D";
      else if (prev === "D" && C2[i] < ma4[i] && !down) s2 = "D";
      else if (slope2[i] > 0 && C2[i] > ma4[i] && (climax || topForming[i])) s2 = "C";
      else if (prev === "C" && C2[i] > ma4[i] + t) s2 = "C";
      else if (recentBull && C2[i] > ma4[i] && (prev === "" || prev === "A" || prev === "DOWN" || prev === "RANGE" || prev === "D")) s2 = "A";
      else if (prev === "A" && C2[i] > ma4[i] && !up) s2 = "A";
      else if (slope2[i] > 0 && nearMa && (prev === "A" || prev === "UP" || prev === "B" || prev === "RANGE" || prev === "C")) s2 = "B";
      else if (up) s2 = "UP";
      else if (down) s2 = "DOWN";
      else s2 = war || prev === "RANGE" || prev === "" ? "RANGE" : prev;
      prev = s2;
      const bp = (s2 === "DOWN" || s2 === "RANGE") && slope2[i] < 0 && Hi[i] >= ma4[i] - t && C2[i] <= ma4[i] + t;
      const out = bp ? "Bp" : s2;
      if (out !== cur) {
        cur = out;
        age = 0;
      }
    }
    stage[i] = cur;
    stageAge[i] = ++age;
  }
  return { stage, stageAge };
}
function extSeries(ind, p) {
  return ind.dev.map((d, i) => d >= p.overAtr && ind.slope[i] > 0 ? 1 : d <= -p.overAtr && ind.slope[i] < 0 ? -1 : 0);
}
var STAGE_LABEL = {
  A: "M\u1ED8T \xB7 T\xEDch l\u0169y / \u0110\xE1y",
  UP: "Xu h\u01B0\u1EDBng t\u0103ng",
  B: "B \xB7 T\xE1i t\xEDch l\u0169y",
  C: "C \xB7 Ph\xE2n ph\u1ED1i / \u0110\u1EC9nh",
  D: "D \xB7 \u0110\u1EA3o chi\u1EC1u gi\u1EA3m",
  DOWN: "Xu h\u01B0\u1EDBng gi\u1EA3m",
  Bp: "B\u2032 \xB7 H\u1ED3i l\xEAn MA trong xu h\u01B0\u1EDBng gi\u1EA3m",
  RANGE: "C\u1EE7ng c\u1ED1 / N\xE9n n\u1EC1n gi\xE1"
};
var STAGE_TEXT = {
  A: "Gi\xE1 v\u01B0\u1EE3t l\xEAn MA ch\xE2n tr\xEAn sau \u0111\xE1y W / vai-\u0111\u1EA7u-vai ng\u01B0\u1EE3c. \u01AFu ti\xEAn MUA khi gi\xE1 ki\u1EC3m tra l\u1EA1i vi\u1EC1n c\u1ED5 / MA ch\xE2n tr\xEAn v\xE0 gi\u1EEF \u0111\u01B0\u1EE3c (Granville 1 \u2192 3).",
  UP: "Gi\xE1 tr\xEAn MA ch\xE2n tr\xEAn, MA ch\xE2n d\u01B0\u1EDBi tr\xEAn MA ch\xE2n tr\xEAn, MA ch\xE2n tr\xEAn d\u1ED1c l\xEAn. Gi\u1EEF v\u1ECB th\u1EBF; ch\u1EC9 mua th\xEAm \u1EDF nh\u1ECBp \u0111i\u1EC1u ch\u1EC9nh v\u1EC1 MA, kh\xF4ng mua \u1EDF v\xF9ng l\u1EC7ch xa.",
  B: "Gi\xE1 \u0111i\u1EC1u ch\u1EC9nh v\u1EC1 MA ch\xE2n tr\xEAn (ch\xE2n t\u01B0\u1EDDng) trong xu h\u01B0\u1EDBng t\u0103ng, n\u1EC1n gi\xE1 \u0111\u01B0\u1EE3c n\xE2ng. T\xECm \u0111i\u1EC3m MUA khi b\u1EADt t\u0103ng t\u1EA1i MA (Granville 2/3, \u0111i\u1EC3m L khi khung nh\u1ECF quay l\u1EA1i t\u0103ng).",
  C: "Gi\xE1 l\u1EC7ch xa MA ch\xE2n tr\xEAn r\u1ED3i suy y\u1EBFu (\u0111\u1EC9nh s\xF3ng l\u1EDBn th\u1EA5p h\u01A1n) ho\u1EB7c \u0111ang h\xECnh th\xE0nh \u0111\u1EC9nh M / Sanzon. Kh\xF4ng mua \u0111u\u1ED5i; ch\u1ED1t l\u1EDDi d\u1EA7n, ch\u1EDD g\xE3y vi\u1EC1n c\u1ED5 \u0111\u1EC3 B\xC1N (Granville 4 b\xE1n).",
  D: "Gi\xE1 th\u1EE7ng vi\u1EC1n c\u1ED5 v\xE0 MA ch\xE2n tr\xEAn, MA quay xu\u1ED1ng. \u0110\u1EE9ng ngo\xE0i / B\xC1N khi gi\xE1 h\u1ED3i l\xEAn MA ch\xE2n tr\xEAn th\u1EA5t b\u1EA1i (Granville b\xE1n 2/3).",
  DOWN: "Gi\xE1 d\u01B0\u1EDBi MA ch\xE2n tr\xEAn, MA ch\xE2n tr\xEAn d\u1ED1c xu\u1ED1ng. Kh\xF4ng b\u1EAFt \u0111\xE1y; ch\u1EDD c\u1EA5u tr\xFAc \u0111\xE1y W / vai-\u0111\u1EA7u-vai ng\u01B0\u1EE3c xu\u1EA5t hi\u1EC7n.",
  Bp: "Nh\u1ECBp h\u1ED3i ch\u1EA1m MA ch\xE2n tr\xEAn \u0111ang d\u1ED1c xu\u1ED1ng trong xu h\u01B0\u1EDBng gi\u1EA3m \u2014 theo t\xE0i li\u1EC7u l\xE0 v\xF9ng B\xC1N (Granville b\xE1n 2/3, \u0111i\u1EC3m S), kh\xF4ng ph\u1EA3i \u0111i\u1EC3m mua.",
  RANGE: "Hai MA h\u1ED9i t\u1EE5, b\xEAn mua v\xE0 b\xEAn b\xE1n \u0111ang gi\u1EB1ng co. Kh\xF4ng giao d\u1ECBch trong v\xF9ng nhi\u1EC5u; ch\u1EDD gi\xE1 ph\xE1 v\xF9ng n\u1EC1n theo h\u01B0\u1EDBng MA ch\xE2n tr\xEAn."
};

// src/lib/quant-core/mtf/explain.ts
var STAGE_TONE = { A: "bull", UP: "bull", B: "bull", C: "warn", D: "bear", DOWN: "bear", Bp: "warn", RANGE: "neutral" };
var fmt3 = (x) => Math.abs(x) >= 100 ? x.toLocaleString("vi-VN", { maximumFractionDigits: 0 }) : x.toFixed(2).replace(".", ",");
function stageSegments(a) {
  const out = [];
  for (let i = 0; i < a.stage.length; i++) {
    const s2 = a.stage[i];
    const cur = out[out.length - 1];
    if (cur && cur.stage === s2) {
      cur.i1 = i;
      cur.to = a.bars[i].date;
      continue;
    }
    out.push({ stage: s2, label: STAGE_LABEL[s2], from: a.bars[i].date, to: a.bars[i].date, i0: i, i1: i });
  }
  return out;
}
function annotations(a, maxSignals = 12, maxStages = 8) {
  const t = a.bars.length - 1;
  const out = [];
  const at = (i) => a.bars[Math.max(0, Math.min(t, i))];
  for (const seg of stageSegments(a).slice(-maxStages)) {
    if (seg.i0 === 0) continue;
    const b = at(seg.i0);
    const up = seg.stage === "UP" || seg.stage === "A";
    out.push({
      tf: a.tf,
      kind: "stage",
      date: b.date,
      index: seg.i0,
      price: up ? b.low : b.high,
      text: seg.label,
      detail: `T\u1EEB ${seg.from}: ${seg.label}.`,
      tone: STAGE_TONE[seg.stage],
      confirmedIndex: seg.i0
    });
  }
  for (const p of a.patterns) {
    const st = patternStatusAt(p, t);
    if (!st || st === "failed") continue;
    if (p.points[0].index < t - a.params.levelLookback) continue;
    const i = st === "confirmed" ? p.breakIndex : p.confirmedIndex;
    const b = at(i);
    const name = PATTERN_NAME[p.type];
    out.push({
      tf: a.tf,
      kind: "pattern",
      date: b.date,
      index: i,
      price: p.dir === 1 ? b.low : b.high,
      text: st === "confirmed" ? `${name} \u2013 \u0111\xE3 ph\xE1 c\u1ED5` : `${name} \u2013 \u0111ang h\xECnh th\xE0nh`,
      detail: st === "confirmed" ? `${name}: gi\xE1 \u0111\xF3ng c\u1EEDa ${p.dir === 1 ? "v\u01B0\u1EE3t" : "th\u1EE7ng"} vi\u1EC1n c\u1ED5. M\u1EE5c ti\xEAu \u0111o theo \u0111\u1ED9 cao m\u1EABu \u2248 ${fmt3(p.target)}.` : `${name} \u0111ang h\xECnh th\xE0nh: c\u1EA7n \u0111\xF3ng c\u1EEDa ${p.dir === 1 ? "tr\xEAn" : "d\u01B0\u1EDBi"} vi\u1EC1n c\u1ED5 \u2248 ${fmt3(p.neck.p1)} \u0111\u1EC3 x\xE1c nh\u1EADn.`,
      tone: p.dir === 1 ? "bull" : "bear",
      confirmedIndex: i
    });
    for (const pt2 of p.points) {
      const pb = at(pt2.index);
      out.push({ tf: a.tf, kind: "swing", date: pb.date, index: pt2.index, price: pt2.price, text: pt2.label, detail: `${name}: ${pt2.label} ${fmt3(pt2.price)}`, tone: p.dir === 1 ? "bull" : "bear", confirmedIndex: p.confirmedIndex });
    }
  }
  for (const s2 of a.signals.slice(-maxSignals)) {
    const b = at(s2.index);
    out.push({
      tf: a.tf,
      kind: "signal",
      date: b.date,
      index: s2.index,
      price: s2.side === "MUA" ? b.low : b.high,
      text: s2.code,
      detail: s2.note,
      tone: s2.side === "MUA" ? "bull" : "bear",
      confirmedIndex: s2.confirmedIndex
    });
  }
  return out.sort((x, y) => x.index - y.index);
}
function narrateTf(a) {
  const t = a.bars.length - 1;
  if (t < 0) return [];
  const name = a.tf === "W" ? "Khung tu\u1EA7n" : a.tf === "D" ? "Khung ng\xE0y" : "Khung 1 gi\u1EDD";
  const c = a.bars[t].close;
  const lines = [`${name}: ${STAGE_LABEL[a.stage[t]]} (${a.stageAge[t]} n\u1EBFn).`];
  const ms = a.maSlow[t];
  if (Number.isFinite(ms)) lines.push(`Gi\xE1 ${fmt3(c)} ${c >= ms ? "tr\xEAn" : "d\u01B0\u1EDBi"} MA ch\xE2n tr\xEAn ${fmt3(ms)} (l\u1EC7ch ${a.dev[t].toFixed(1).replace(".", ",")} ATR); MA ${a.slope[t] > 0 ? "d\u1ED1c l\xEAn" : a.slope[t] < 0 ? "d\u1ED1c xu\u1ED1ng" : "\u0111i ngang"}.`);
  lines.push(a.dow[t] === 1 ? "Dow: \u0111\u1EC9nh \u2013 \u0111\xE1y sau cao h\u01A1n (xu h\u01B0\u1EDBng t\u0103ng)." : a.dow[t] === -1 ? "Dow: \u0111\u1EC9nh \u2013 \u0111\xE1y sau th\u1EA5p h\u01A1n (xu h\u01B0\u1EDBng gi\u1EA3m)." : "Dow: ch\u01B0a c\xF3 c\u1EA5u tr\xFAc r\xF5.");
  if (a.base && a.base.bars >= 15) {
    const b = a.base;
    lines.push(`N\u1EC1n gi\xE1 ${b.bars} n\u1EBFn (${fmt3(b.lo)}\u2013${fmt3(b.hi)}, bi\xEAn \u0111\u1ED9 ${b.rangeAtr.toFixed(1).replace(".", ",")} ATR${b.contractions ? `, co h\u1EB9p ${b.contractions} l\u1EA7n` : ""}${b.tight ? ", \u0111ang si\u1EBFt ch\u1EB7t" : ""}).`);
  }
  return lines;
}

// src/lib/quant-core/mtf/levels.ts
var LEVEL_W = { small: 1, mid: 2, large: 3 };
function volumePoc(bars, from, t, step) {
  if (!(step > 0) || t < from) return null;
  const m = /* @__PURE__ */ new Map();
  for (let j = from; j <= t; j++) {
    const b = bars[j];
    const k = Math.round((b.high + b.low + b.close) / 3 / step);
    m.set(k, (m.get(k) ?? 0) + b.volume);
  }
  let best = null, bv = -1;
  for (const [k, v] of m) if (v > bv) {
    bv = v;
    best = k;
  }
  return best == null ? null : best * step;
}
function zonesAt(bars, ind, swings, patterns, t, p, maxZones = 8) {
  if (t < 1) return [];
  const atr4 = Math.max(ind.atr[t], 1e-9);
  const from = Math.max(0, t - p.levelLookback);
  const close = bars[t].close;
  const cands = [];
  const recency = (idx2) => Math.exp(-((t - idx2) / Math.max(1, p.levelLookback)) * 2);
  const vol = (idx2) => {
    const va = ind.volAvg[idx2];
    return Number.isFinite(va) && va > 0 ? Math.min(2, Math.max(0.5, bars[idx2].volume / va)) : 1;
  };
  for (const lv of ["small", "mid", "large"]) {
    for (const s2 of swings[lv]) {
      if (s2.confirmedIndex > t || s2.index < from) continue;
      cands.push({ price: s2.price, w: LEVEL_W[lv] * recency(s2.index) * vol(s2.index), src: "Dow", kind: s2.kind });
    }
  }
  for (const pt2 of patterns) {
    if (pt2.confirmedIndex > t || pt2.start < from) continue;
    cands.push({ price: neckAt(pt2.neck, t), w: 2.5 * recency(pt2.confirmedIndex), src: "\u0110\u01B0\u1EDDng" });
  }
  if (Number.isFinite(ind.maFast[t])) cands.push({ price: ind.maFast[t], w: 1.5, src: "MA" });
  if (Number.isFinite(ind.maSlow[t])) cands.push({ price: ind.maSlow[t], w: 2.5, src: "MA" });
  const poc = volumePoc(bars, from, t, 0.25 * atr4);
  if (poc != null) cands.push({ price: poc, w: 2, src: "Kh\u1ED1i l\u01B0\u1EE3ng" });
  if (cands.length === 0) return [];
  const h = 0.5 * atr4;
  const lo = Math.min(...cands.map((c) => c.price)) - 2 * h;
  const hi = Math.max(...cands.map((c) => c.price)) + 2 * h;
  const step = h / 4;
  const steps = Math.min(4e3, Math.ceil((hi - lo) / step) + 1);
  const dens = new Float64Array(steps);
  for (let g = 0; g < steps; g++) {
    const x = lo + g * step;
    let s2 = 0;
    for (const c of cands) {
      const z = (x - c.price) / h;
      if (z > -4 && z < 4) s2 += c.w * Math.exp(-0.5 * z * z);
    }
    dens[g] = s2;
  }
  const peaks = [];
  for (let g = 1; g < steps - 1; g++) if (dens[g] > dens[g - 1] && dens[g] >= dens[g + 1]) peaks.push({ x: lo + g * step, d: dens[g] });
  if (!peaks.length) return [];
  const dMax = Math.max(...peaks.map((q) => q.d));
  peaks.sort((a, b) => b.d - a.d);
  const out = [];
  for (const pk of peaks) {
    if (out.length >= maxZones) break;
    if (pk.d < 0.15 * dMax) break;
    if (out.some((z) => Math.abs(z.mid - pk.x) < 1.2 * h)) continue;
    const zlo = pk.x - 0.6 * h, zhi = pk.x + 0.6 * h;
    const near2 = cands.filter((c) => Math.abs(c.price - pk.x) <= 1.5 * h);
    const sources = [...new Set(near2.map((c) => c.src))];
    let touches = 0;
    for (let j = from; j <= t; j++) if (bars[j].low <= zhi && bars[j].high >= zlo && (j === from || !(bars[j - 1].low <= zhi && bars[j - 1].high >= zlo))) touches++;
    const role2 = pk.x <= close ? "support" : "resistance";
    const hs = near2.filter((c) => c.kind === "H").length, ls = near2.filter((c) => c.kind === "L").length;
    const flipped = role2 === "support" ? hs > ls : ls > hs;
    out.push({ lo: zlo, hi: zhi, mid: pk.x, strength: Math.min(1, pk.d / dMax), sources, touches, role: role2, flipped });
  }
  return out.sort((a, b) => a.mid - b.mid);
}
function bbwPercentile(bars, t, look = 250) {
  const bbw = (i) => {
    if (i < 19) return NaN;
    let s2 = 0, s22 = 0;
    for (let j = i - 19; j <= i; j++) {
      s2 += bars[j].close;
      s22 += bars[j].close * bars[j].close;
    }
    const m = s2 / 20;
    const v = Math.max(0, s22 / 20 - m * m);
    return m > 0 ? 4 * Math.sqrt(v) / m : NaN;
  };
  const cur = bbw(t);
  if (!Number.isFinite(cur) || t < 60) return null;
  let below = 0, cnt = 0;
  for (let i = Math.max(19, t - look); i < t; i++) {
    const v = bbw(i);
    if (Number.isFinite(v)) {
      cnt++;
      if (v < cur) below++;
    }
  }
  return cnt ? Math.round(below / cnt * 100) : null;
}
function baseAt(bars, ind, small, t, p, maxRangeAtr = 6) {
  const atr4 = Math.max(ind.atr[t], 1e-9);
  let best = null;
  let lo = Infinity, hi = -Infinity;
  for (let s2 = t; s2 >= Math.max(0, t - 120); s2--) {
    lo = Math.min(lo, bars[s2].low);
    hi = Math.max(hi, bars[s2].high);
    if ((hi - lo) / atr4 > maxRangeAtr) break;
    if (t - s2 + 1 >= 15) best = { s: s2, lo, hi };
  }
  if (!best) return null;
  const sw = small.filter((x) => x.confirmedIndex <= t && x.index >= best.s);
  const depths = [];
  for (let k = 1; k < sw.length; k++) if (sw[k - 1].kind === "H" && sw[k].kind === "L") depths.push(sw[k - 1].price - sw[k].price);
  let contractions = 0;
  for (let k = 1; k < depths.length; k++) if (depths[k] < depths[k - 1]) contractions++;
  else contractions = 0;
  let tlo = Infinity, thi = -Infinity;
  for (let j = Math.max(0, t - 9); j <= t; j++) {
    tlo = Math.min(tlo, bars[j].low);
    thi = Math.max(thi, bars[j].high);
  }
  const sp = ind.spread[t];
  return {
    start: best.s,
    end: t,
    lo: best.lo,
    hi: best.hi,
    bars: t - best.s + 1,
    rangeAtr: (best.hi - best.lo) / atr4,
    contractions,
    tight: (thi - tlo) / atr4 <= 1.5,
    positionPct: best.hi > best.lo ? Math.round((bars[t].close - best.lo) / (best.hi - best.lo) * 100) : 50,
    bbwPct: bbwPercentile(bars, t),
    maConverged: Number.isFinite(sp) && Math.abs(sp) <= p.warAtr
  };
}

// src/lib/quant-core/mtf/signals.ts
var G3_WINDOW = 30;
var SIGNAL_TEXT = {
  M1: "Granville 1 \u2013 MA ch\xE2n tr\xEAn quay l\xEAn, gi\xE1 c\u1EAFt l\xEAn MA",
  M2: "Granville 2 \u2013 th\u1EE7ng nh\u1EB9 MA ch\xE2n tr\xEAn r\u1ED3i b\u1EADt l\u1EA1i",
  M3: "Granville 3 \u2013 ch\u1EA1m g\u1EA7n MA ch\xE2n tr\xEAn kh\xF4ng th\u1EE7ng, quay \u0111\u1EA7u t\u0103ng",
  M4: "Granville 4 \u2013 qu\xE1 b\xE1n, c\xE1ch xa MA ch\xE2n tr\xEAn \u2014 h\u1ED3i k\u1EF9 thu\u1EADt (ng\u01B0\u1EE3c xu h\u01B0\u1EDBng)",
  B1: "Granville 1 b\xE1n \u2013 MA ch\xE2n tr\xEAn quay xu\u1ED1ng, gi\xE1 c\u1EAFt xu\u1ED1ng MA",
  B2: "Granville 2 b\xE1n \u2013 v\u01B0\u1EE3t nh\u1EB9 MA ch\xE2n tr\xEAn r\u1ED3i th\u1EA5t b\u1EA1i",
  B3: "Granville 3 b\xE1n \u2013 h\u1ED3i l\xEAn g\u1EA7n MA ch\xE2n tr\xEAn r\u1ED3i quay xu\u1ED1ng",
  B4: "Granville 4 b\xE1n \u2013 qu\xE1 mua, c\xE1ch xa MA ch\xE2n tr\xEAn \u2014 d\u1EC5 \u0111i\u1EC1u ch\u1EC9nh",
  G3: "Mua 3 b\u01B0\u1EDBc \u2013 MA h\u1ED9i t\u1EE5 \u2192 ph\xE2n k\u1EF3 \u2192 nh\u1ECBp h\u1ED3i \u0111\u1EA7u ti\xEAn",
  L: "L \u2013 khung nh\u1ECF ph\xE1 \u0111\u1EC9nh g\u1EA7n nh\u1EA5t sau \u0111\xE1y cao h\u01A1n, c\xF9ng chi\u1EC1u MA ch\xE2n tr\xEAn (\u0111i\u1EC3m v\xE0o c\u1ED1t l\xF5i)",
  S: "S \u2013 khung nh\u1ECF th\u1EE7ng \u0111\xE1y g\u1EA7n nh\u1EA5t sau \u0111\u1EC9nh th\u1EA5p h\u01A1n, c\xF9ng chi\u1EC1u MA ch\xE2n tr\xEAn (\u0111i\u1EC3m v\xE0o c\u1ED1t l\xF5i)",
  "KT+": "\u0110\u1EE7 l\u1EE3i th\u1EBF k\u1EF9 thu\u1EADt mua",
  "KT-": "\u0110\u1EE7 l\u1EE3i th\u1EBF k\u1EF9 thu\u1EADt b\xE1n"
};
function granville(bars, ind, small, p) {
  const out = [];
  const last = {};
  const add = (i, code, side2, price) => {
    if (i - (last[code] ?? -1e9) < p.cooldown) return;
    last[code] = i;
    out.push({ index: i, confirmedIndex: i, code, side: side2, price, note: SIGNAL_TEXT[code] });
  };
  const sw = [...small].sort((a, b) => a.confirmedIndex - b.confirmedIndex);
  let k = 0;
  let lastH = null, prevH = null, lastL = null, prevL = null;
  let lastWar = -Infinity, lastG3 = -Infinity;
  const win2 = 3 * p.slopeLen;
  for (let i = 1; i < bars.length; i++) {
    while (k < sw.length && sw[k].confirmedIndex <= i) {
      const s2 = sw[k++];
      if (s2.kind === "H") {
        prevH = lastH;
        lastH = s2;
      } else {
        prevL = lastL;
        lastL = s2;
      }
    }
    const ma = ind.maSlow[i], maP = ind.maSlow[i - 1], sl = ind.slope[i], a = ind.atr[i];
    if (![ma, maP, sl, a, ind.atr[i - 1]].every(Number.isFinite)) continue;
    const b = bars[i], pb = bars[i - 1], C2 = b.close, Cp = pb.close;
    if (Math.abs(ind.spread[i]) <= p.warAtr) lastWar = i;
    const crossUp = Cp <= maP && C2 > ma, crossDn = Cp >= maP && C2 < ma;
    let mn = Infinity, mx = -Infinity;
    for (let j = Math.max(0, i - win2); j < i; j++) if (Number.isFinite(ind.slope[j])) {
      mn = Math.min(mn, ind.slope[j]);
      mx = Math.max(mx, ind.slope[j]);
    }
    const turnUp = sl > 0 && mn <= 0, turnDn = sl < 0 && mx >= 0;
    const bullBar = C2 > b.open && C2 > pb.high, bearBar = C2 < b.open && C2 < pb.low;
    const t = p.touchAtr * a;
    if (crossUp && turnUp) add(i, "M1", "MUA", b.low);
    else if (sl > 0 && b.low < ma && C2 > ma && bullBar && Cp > maP - a) add(i, "M2", "MUA", b.low);
    else if (sl > 0 && b.low >= ma && b.low - ma <= t && bullBar) {
      add(i, "M3", "MUA", b.low);
      if (i - lastWar <= G3_WINDOW && ind.spread[i] > p.warAtr && lastG3 < lastWar) {
        lastG3 = i;
        add(i, "G3", "MUA", b.low);
      }
    }
    if (sl < 0 && ind.dev[i] < -p.overAtr && bullBar) add(i, "M4", "MUA", b.low);
    if (crossDn && turnDn) add(i, "B1", "B\xC1N", b.high);
    else if (sl < 0 && b.high > ma && C2 < ma && bearBar && Cp < maP + a) add(i, "B2", "B\xC1N", b.high);
    else if (sl < 0 && b.high <= ma && ma - b.high <= t && bearBar) add(i, "B3", "B\xC1N", b.high);
    if (sl > 0 && ind.dev[i] > p.overAtr && bearBar) add(i, "B4", "B\xC1N", b.high);
    if (sl > 0 && C2 > ma && lastL && prevL && lastH && lastL.price > prevL.price && Cp <= lastH.price && lastH.price < C2 && lastH.index < lastL.index)
      add(i, "L", "MUA", b.low);
    if (sl < 0 && C2 < ma && lastH && prevH && lastL && lastH.price < prevH.price && Cp >= lastL.price && lastL.price > C2 && lastL.index < lastH.index)
      add(i, "S", "B\xC1N", b.high);
  }
  return out;
}
function rrNowAt(bars, ind, small, large, t) {
  const c = bars[t]?.close, ma = ind.maSlow[t], a = ind.atr[t];
  if (!(c > 0) || !Number.isFinite(ma) || !Number.isFinite(a) || c <= ma) return null;
  const lows = small.filter((s2) => s2.kind === "L" && s2.confirmedIndex <= t);
  if (!lows.length) return null;
  const stop = lows[lows.length - 1].price - 0.2 * a;
  if (!(c > stop)) return null;
  const above = large.filter((s2) => s2.kind === "H" && s2.confirmedIndex <= t && s2.price > c).map((s2) => s2.price);
  const target = above.length ? Math.min(...above) : c + 3 * (c - stop);
  const rr = (target - c) / (c - stop);
  return { entry: c, stop, target, targetBasis: above.length ? "swing4h" : "3R", rr, ok: rr >= 1 };
}
var fmt4 = (x) => (Math.abs(x) >= 100 ? x.toFixed(0) : x.toFixed(2)).replace(".", ",");
function checklists(bars, ind, dow, zones, t, p, rrNow = null) {
  const c = bars[t].close, a = Math.max(ind.atr[t], 1e-9);
  const ma = ind.maSlow[t], sl = ind.slope[t], sp = ind.spread[t], dv = ind.dev[t];
  let warRecent = false;
  for (let j = Math.max(0, t - G3_WINDOW); j < t; j++) if (Math.abs(ind.spread[j]) <= p.warAtr) {
    warRecent = true;
    break;
  }
  const spPrev = t >= 3 ? ind.spread[t - 3] : NaN;
  let upV = 0, dnV = 0;
  for (let j = Math.max(1, t - 9); j <= t; j++) bars[j].close >= bars[j - 1].close ? upV += bars[j].volume : dnV += bars[j].volume;
  const sup = zones.filter((z) => z.role === "support" && z.strength >= 0.3).sort((x, y) => y.mid - x.mid)[0];
  const res = zones.filter((z) => z.role === "resistance" && z.strength >= 0.3).sort((x, y) => x.mid - y.mid)[0];
  const stopB = sup ? sup.lo - 0.5 * a : c - 2 * a;
  const rrBuy = res && c > stopB ? (res.lo - c) / (c - stopB) : null;
  const stopS = res ? res.hi + 0.5 * a : c + 2 * a;
  const rrSell = sup && stopS > c ? (c - sup.hi) / (stopS - c) : null;
  const buy = [
    { key: "dow", ok: dow[t] === 1, text: "Dow t\u0103ng: \u0111\u1EC9nh \u2013 \u0111\xE1y sau cao h\u01A1n" },
    { key: "ma", ok: c > ma && sl > 0, text: "Gi\xE1 tr\xEAn MA ch\xE2n tr\xEAn, MA d\u1ED1c l\xEAn" },
    { key: "diverge", ok: warRecent && sp > p.warAtr && sp > spPrev, text: "MA v\u1EEBa h\u1ED9i t\u1EE5 r\u1ED3i ph\xE2n k\u1EF3 l\xEAn (\u0111i\u1EC3m v\xE0o h\u1EE3p l\u1EC7)" },
    { key: "support", ok: !!sup && c - sup.hi <= 1.5 * a, text: sup ? `G\u1EA7n h\u1ED7 tr\u1EE3 m\u1EA1nh ${fmt4(sup.mid)} (\u2264 1,5 ATR)` : "Ch\u01B0a c\xF3 h\u1ED7 tr\u1EE3 m\u1EA1nh b\xEAn d\u01B0\u1EDBi" },
    { key: "notOver", ok: Number.isFinite(dv) && dv < p.overAtr, text: "Ch\u01B0a qu\xE1 \u0111\xE0 (gi\xE1 ch\u01B0a l\u1EC7ch xa MA ch\xE2n tr\xEAn \u2014 kh\xF4ng mua \u0111u\u1ED5i)" },
    { key: "volume", ok: upV > dnV, text: "Kh\u1ED1i l\u01B0\u1EE3ng phi\xEAn t\u0103ng l\u1EDBn h\u01A1n phi\xEAn gi\u1EA3m (10 n\u1EBFn)" },
    { key: "rr", ok: !!rrNow?.ok, text: rrNow ? `Mua \u1EDF gi\xE1 hi\u1EC7n t\u1EA1i: R:R = 1:${fmt4(rrNow.rr)} (${rrNow.ok ? "giao d\u1ECBch \u1ED5n, ph\u1EA7n th\u01B0\u1EDFng > r\u1EE7i ro" : "giao d\u1ECBch NG, ph\u1EA7n th\u01B0\u1EDFng kh\xF4ng l\u1EDBn h\u01A1n r\u1EE7i ro"})` : "Ch\u01B0a \u0111o \u0111\u01B0\u1EE3c R:R (gi\xE1 d\u01B0\u1EDBi MA ch\xE2n tr\xEAn ho\u1EB7c ch\u01B0a c\xF3 \u0111\xE1y s\xF3ng nh\u1ECF)" }
  ];
  const sell = [
    { key: "dow", ok: dow[t] === -1, text: "Dow gi\u1EA3m: \u0111\u1EC9nh \u2013 \u0111\xE1y sau th\u1EA5p h\u01A1n" },
    { key: "ma", ok: c < ma && sl < 0, text: "Gi\xE1 d\u01B0\u1EDBi MA ch\xE2n tr\xEAn, MA d\u1ED1c xu\u1ED1ng" },
    { key: "diverge", ok: warRecent && sp < -p.warAtr && sp < spPrev, text: "MA v\u1EEBa h\u1ED9i t\u1EE5 r\u1ED3i ph\xE2n k\u1EF3 xu\u1ED1ng" },
    { key: "resistance", ok: !!res && res.lo - c <= 1.5 * a, text: res ? `G\u1EA7n kh\xE1ng c\u1EF1 m\u1EA1nh ${fmt4(res.mid)} (\u2264 1,5 ATR)` : "Ch\u01B0a c\xF3 kh\xE1ng c\u1EF1 m\u1EA1nh b\xEAn tr\xEAn" },
    { key: "notOver", ok: Number.isFinite(dv) && dv > -p.overAtr, text: "Ch\u01B0a qu\xE1 b\xE1n (gi\xE1 ch\u01B0a l\u1EC7ch xa d\u01B0\u1EDBi MA ch\xE2n tr\xEAn)" },
    { key: "volume", ok: dnV > upV, text: "Kh\u1ED1i l\u01B0\u1EE3ng phi\xEAn gi\u1EA3m l\u1EDBn h\u01A1n phi\xEAn t\u0103ng (10 n\u1EBFn)" },
    { key: "rr", ok: rrSell != null && rrSell >= 2, text: rrSell != null ? `D\u01B0 \u0111\u1ECBa gi\u1EA3m/r\u1EE7i ro \u0111\u1EBFn h\u1ED7 tr\u1EE3 g\u1EA7n nh\u1EA5t = ${fmt4(rrSell)} (c\u1EA7n \u2265 2)` : "Ch\u01B0a \u0111o \u0111\u01B0\u1EE3c d\u01B0 \u0111\u1ECBa gi\u1EA3m" }
  ];
  return { buy, sell, rrBuy, rrSell };
}

// src/lib/quant-core/mtf/types.ts
var SRC = { atr: 14, dcSmall: 1.5, dcMid: 2.5, dcLarge: 4, touchAtr: 0.6, overAtr: 3, warAtr: 0.35, patternTol: 0.8, neckMinAtr: 1.5, neckMaxSlopeAtr: 1.5 };
var TF_PARAMS = {
  H1: { tf: "H1", ...SRC, maFast: 20, maSlow: 80, maCtx: 100, slopeLen: 5, levelLookback: 500, breakBars: 60, cooldown: 12, minStageBars: 8 },
  D: { tf: "D", ...SRC, maFast: 20, maSlow: 100, maCtx: null, slopeLen: 5, levelLookback: 500, breakBars: 60, cooldown: 12, minStageBars: 5 },
  W: { tf: "W", ...SRC, maFast: 10, maSlow: 40, maCtx: null, slopeLen: 3, levelLookback: 260, breakBars: 30, cooldown: 6, minStageBars: 3 }
};

// src/lib/quant-core/mtf/index.ts
var MTF_STRUCTURE_VERSION = "2.0.0";
function analyzeTf(bars, tf, over = {}) {
  const p = { ...TF_PARAMS[tf], ...over, tf };
  const ind = indicators(bars, p);
  const swings = {
    small: zigzagSwings(bars, ind.atr, p.dcSmall, "small", p.atr - 1),
    mid: zigzagSwings(bars, ind.atr, p.dcMid, "mid", p.atr - 1),
    large: zigzagSwings(bars, ind.atr, p.dcLarge, "large", p.atr - 1)
  };
  const dow = dowSeries(bars, swings.mid);
  const patterns = detectPatterns(bars, ind.atr, swings.mid, { maSlow: ind.maSlow, slope: ind.slope, maFast: p.maFast }, dow, p);
  const { stage, stageAge } = stageMachine(bars, ind, patterns, swings.large, p);
  const signals = granville(bars, ind, swings.small, p);
  const t = bars.length - 1;
  const zones = t >= 1 ? zonesAt(bars, ind, swings, patterns, t, p) : [];
  const base = t >= 15 ? baseAt(bars, ind, swings.small, t, p) : null;
  const rrNow = t >= 1 ? rrNowAt(bars, ind, swings.small, swings.large, t) : null;
  const ck = t >= 1 ? checklists(bars, ind, dow, zones, t, p, rrNow) : { buy: [], sell: [] };
  return {
    tf,
    params: p,
    bars,
    maFast: ind.maFast,
    maSlow: ind.maSlow,
    maCtx: p.maCtx ? smaSeries(bars.map((b) => b.close), p.maCtx) : null,
    atr: ind.atr,
    slope: ind.slope,
    dev: ind.dev,
    spread: ind.spread,
    swings,
    dow,
    ext: extSeries(ind, p),
    rrNow,
    stage,
    stageAge,
    patterns,
    signals,
    zones,
    base,
    checklistBuy: ck.buy,
    checklistSell: ck.sell
  };
}
function analyzeTfSeries(bars, tf, over = {}) {
  const a = analyzeTf(bars, tf, over);
  const ind = indicators(bars, a.params);
  return {
    a,
    at(t) {
      const zones = zonesAt(bars, ind, a.swings, a.patterns, t, a.params);
      const base = t >= 15 ? baseAt(bars, ind, a.swings.small, t, a.params) : null;
      const rrNow = rrNowAt(bars, ind, a.swings.small, a.swings.large, t);
      const ck = checklists(bars, ind, a.dow, zones, t, a.params, rrNow);
      return { zones, base, rrNow, checklistBuy: ck.buy, checklistSell: ck.sell, rrBuy: ck.rrBuy, rrSell: ck.rrSell };
    }
  };
}
function analyzeStructureMtf(input) {
  const d = analyzeTf(input.d, "D");
  const wBars = input.w && input.w.length ? input.w : toWeekly(input.d);
  const w = wBars.length >= 20 ? analyzeTf(wBars, "W") : null;
  const h = input.h1 && input.h1.length >= 30 ? analyzeTf(input.h1, "H1") : null;
  const entry = h ?? d;
  const te = entry.bars.length - 1;
  let dayStage;
  let dayExt = 0;
  let dayStageOnH1 = null;
  if (h) {
    const map = closedHtfIndex(h.bars, d.bars, false);
    dayStageOnH1 = map.map((j2) => j2 >= 0 ? d.stage[j2] : null);
    const j = map[te];
    dayStage = j >= 0 ? d.stage[j] : "RANGE";
    dayExt = j >= 0 ? d.ext[j] : 0;
  } else {
    dayStage = d.stage[d.bars.length - 1] ?? "RANGE";
    dayExt = d.ext[d.bars.length - 1] ?? 0;
  }
  let weekStage = null;
  if (w) {
    const map = closedHtfIndex(entry.bars, w.bars, true);
    const j = map[te];
    weekStage = j >= 0 ? w.stage[j] : null;
  }
  const h1Stage = h ? h.stage[te] : null;
  const align = alignMatrix(
    dayStage,
    h1Stage,
    weekStage,
    recentBuy(entry.signals, te),
    { rrOk: entry.rrNow ? entry.rrNow.ok : null, extDay: dayExt, extEntry: entry.ext[te] ?? 0 }
  );
  const htfOk = dayStage === "UP" || dayStage === "A" || dayStage === "B";
  const htfDn = dayStage === "DOWN" || dayStage === "D" || dayStage === "Bp" || dayStage === "C";
  const buy = [{ key: "htf", ok: !h ? weekStage ? weekStage === "UP" || weekStage === "A" || weekStage === "B" : htfOk : htfOk, text: h ? "Khung ng\xE0y thu\u1EADn chi\u1EC1u t\u0103ng (t\u0103ng / t\xE1i t\xEDch l\u0169y B / \u0111\xE1y M\u1ED8T)" : "Khung tu\u1EA7n thu\u1EADn chi\u1EC1u t\u0103ng" }, ...entry.checklistBuy];
  const sell = [{ key: "htf", ok: !h ? weekStage ? weekStage === "DOWN" || weekStage === "D" : htfDn : htfDn, text: h ? "Khung ng\xE0y thu\u1EADn chi\u1EC1u gi\u1EA3m" : "Khung tu\u1EA7n thu\u1EADn chi\u1EC1u gi\u1EA3m" }, ...entry.checklistSell];
  const sc = scenarios(entry, h ? d.zones.filter((z) => z.strength >= 0.5) : []);
  const ann = [...w ? annotations(w, 6, 4) : [], ...annotations(d), ...h ? annotations(h) : []];
  const timeline = [
    ...w ? [{ tf: "W", segments: stageSegments(w) }] : [],
    { tf: "D", segments: stageSegments(d) },
    ...h ? [{ tf: "H1", segments: stageSegments(h) }] : []
  ];
  const narrative = [...w ? narrateTf(w) : [], ...narrateTf(d), ...h ? narrateTf(h) : [], `K\u1EBFt lu\u1EADn: ${align.verdict} \u2014 ${align.text}`, ...align.rules];
  return {
    version: MTF_STRUCTURE_VERSION,
    asOf: entry.bars[te]?.date ?? "",
    tfs: { ...w ? { W: w } : {}, D: d, ...h ? { H1: h } : {} },
    context: { week: weekStage, day: dayStage, h1: h1Stage },
    ext: { day: dayExt, entry: entry.ext[te] ?? 0 },
    rrNow: entry.rrNow,
    align,
    checklist: { buy, sell, buyScore: buy.filter((x) => x.ok).length, sellScore: sell.filter((x) => x.ok).length },
    scenarios: sc,
    annotations: ann,
    timeline,
    narrative,
    dayStageOnH1
  };
}
function minutesToH1(minutes) {
  const out = [];
  let key = "";
  for (const m of minutes) {
    const day5 = m.date.slice(0, 10);
    const hh = Number(m.date.slice(11, 13));
    if (!Number.isFinite(hh)) continue;
    const slot2 = hh < 9 ? 9 : hh === 12 ? 11 : hh >= 15 ? 14 : hh;
    const k = `${day5} ${String(slot2).padStart(2, "0")}:00`;
    const cur = out[out.length - 1];
    if (k !== key || !cur) {
      out.push({ date: k, open: m.open, high: m.high, low: m.low, close: m.close, volume: m.volume });
      key = k;
      continue;
    }
    cur.high = Math.max(cur.high, m.high);
    cur.low = Math.min(cur.low, m.low);
    cur.close = m.close;
    cur.volume += m.volume;
  }
  return out;
}

// src/lib/quant-core/elliott/elliottGet.js
function atr(c, n = 14) {
  const out = new Array(c.length).fill(NaN);
  let sum = 0, prev = NaN;
  for (let i = 0; i < c.length; i++) {
    const tr = i === 0 ? c[i].high - c[i].low : Math.max(c[i].high - c[i].low, Math.abs(c[i].high - c[i - 1].close), Math.abs(c[i].low - c[i - 1].close));
    if (i < n) {
      sum += tr;
      if (i === n - 1) {
        prev = sum / n;
        out[i] = prev;
      }
    } else {
      prev = (prev * (n - 1) + tr) / n;
      out[i] = prev;
    }
  }
  return out;
}
function zigzag(c, { pct: pct3 = 0.03, atrPeriod = 14, atrMult = 0 } = {}) {
  const n = c.length;
  if (n < 3) return [];
  const A = atrMult > 0 ? atr(c, atrPeriod) : null;
  const thr = (i) => A && !isNaN(A[i]) ? atrMult * A[i] : pct3 * c[i].close;
  const mk = (i, type, confirmed = true, ci = null) => ({ i, time: c[i].time, type, price: type === "H" ? c[i].high : c[i].low, confirmed, ci: confirmed ? ci : null });
  const out = [];
  let dir = 0, hi = 0, lo = 0, ext = 0;
  for (let i = 1; i < n; i++) {
    if (dir === 0) {
      if (c[i].high > c[hi].high) hi = i;
      if (c[i].low < c[lo].low) lo = i;
      if (c[hi].high - c[lo].low >= thr(i)) {
        if (lo < hi || lo === hi && c[i].close >= c[i].open) {
          out.push(mk(lo, "L", true, i));
          dir = 1;
          ext = hi;
        } else {
          out.push(mk(hi, "H", true, i));
          dir = -1;
          ext = lo;
        }
      }
    } else if (dir === 1) {
      if (c[i].high >= c[ext].high) ext = i;
      else if (c[ext].high - c[i].low >= thr(i)) {
        out.push(mk(ext, "H", true, i));
        dir = -1;
        ext = i;
      }
    } else {
      if (c[i].low <= c[ext].low) ext = i;
      else if (c[i].high - c[ext].low >= thr(i)) {
        out.push(mk(ext, "L", true, i));
        dir = 1;
        ext = i;
      }
    }
  }
  if (dir !== 0) out.push(mk(ext, dir === 1 ? "H" : "L", false));
  return out;
}
var DEFAULT_MODEL = { bias: 0, logp: 1, osc: 1.5, nest: 1, alt: 0.5 };
var DEFAULT_MODEL_FULL = { ...DEFAULT_MODEL, vol: 0.5, time: 0.3 };

// src/lib/quant-core/elliott/patterns.ts
var PATTERN_NAME2 = {
  IM: "Xung l\u1EF1c",
  LD: "N\xEAm m\u1EDF \u0111\u1EA7u (Leading Diagonal)",
  ED: "N\xEAm k\u1EBFt th\xFAc (Ending Diagonal)",
  ZZ: "Zigzag",
  DZ: "Zigzag k\xE9p",
  FL: "Flat",
  "EX-FL": "Flat m\u1EDF r\u1ED9ng",
  RFL: "Flat ch\u1EA1y",
  TR: "Tam gi\xE1c thu h\u1EB9p",
  RTR: "Tam gi\xE1c ch\u1EA1y",
  ETR: "Tam gi\xE1c m\u1EDF r\u1ED9ng",
  D3: "\u0110i\u1EC1u ch\u1EC9nh k\xE9p W-X-Y",
  T3: "\u0110i\u1EC1u ch\u1EC9nh ba W-X-Y-X-Z"
};
var DW_FIB = {
  retrace: [0.236, 0.382, 0.5, 0.618, 0.786],
  zzB: { typical: [0.5, 0.618], max: 0.786 },
  flatB: { min: 0.9, expandedMax: 1.382, expandedTypical: [1.272, 1.382] },
  w3: [1.618, 2.618, 3.618],
  w4: [0.382, 0.5],
  w5Of03: [0.382, 0.618],
  c: [1, 1.618]
};
var near = (v, xs, tol = 0.08) => xs.some((x) => Math.abs(v - x) <= tol * Math.max(1, x));
var fit = (tag, rules, labels) => {
  const hard = rules.filter((r3) => r3.severity === "hard"), soft = rules.filter((r3) => r3.severity === "soft" && r3.pass !== null);
  return { tag, name: PATTERN_NAME2[tag], labels, rules, valid: hard.every((r3) => r3.pass !== false), score: soft.length ? soft.filter((r3) => r3.pass).length / soft.length : 0.5 };
};
var pct2 = (v) => `${(v * 100).toFixed(1).replace(".", ",")}%`;
var len = (a, b) => Math.abs(b.price - a.price);
var dirOf = (a, b) => b.price >= a.price ? 1 : -1;
var slope = (a, b) => (b.price - a.price) / Math.max(1, b.i - a.i);
function rankFits(fits) {
  return fits.map((f, k) => ({ f, k })).sort((a, b) => Number(b.f.valid) - Number(a.f.valid) || b.f.score - a.f.score || a.k - b.k).map((x) => x.f);
}
function classifyMotive(p, position = "unknown") {
  if (p.length < 6) return [];
  const s2 = dirOf(p[0], p[1]);
  const w = [len(p[0], p[1]), len(p[1], p[2]), len(p[2], p[3]), len(p[3], p[4]), len(p[4], p[5])];
  const r25 = w[1] / w[0], r4 = w[3] / w[2];
  const w3Shortest = w[2] < w[0] && w[2] < w[4];
  const overlap = s2 * (p[4].price - p[1].price) <= 0;
  const w3Beyond = s2 * (p[3].price - p[1].price) > 0;
  const w5Beyond = s2 * (p[5].price - p[3].price) > 0;
  const base = [
    { id: "w2-origin", severity: "hard", pass: r25 < 1, text: `S\xF3ng 2 kh\xF4ng v\u01B0\u1EE3t g\u1ED1c s\xF3ng 1 (h\u1ED3i ${pct2(r25)})` },
    { id: "w3-not-shortest", severity: "hard", pass: !w3Shortest, text: "S\xF3ng 3 kh\xF4ng ph\u1EA3i s\xF3ng ng\u1EAFn nh\u1EA5t trong 1-3-5" },
    { id: "w3-beyond-w1", severity: "hard", pass: w3Beyond, text: "S\xF3ng 3 v\u01B0\u1EE3t \u0111i\u1EC3m cu\u1ED1i s\xF3ng 1" }
  ];
  const out = [];
  out.push(fit("IM", [
    ...base,
    { id: "w4-no-overlap", severity: "hard", pass: !overlap, text: "S\xF3ng 4 kh\xF4ng l\u1EA5n v\xE0o v\xF9ng gi\xE1 s\xF3ng 1" },
    { id: "w5-beyond-w3", severity: "soft", pass: w5Beyond, text: w5Beyond ? "S\xF3ng 5 v\u01B0\u1EE3t \u0111\u1EC9nh/\u0111\xE1y s\xF3ng 3" : "S\xF3ng 5 h\u1EE5t (truncation)" },
    { id: "w3-ext", severity: "soft", pass: near(w[2] / w[0], DW_FIB.w3, 0.12), text: `S\xF3ng 3 \u2248 161,8 / 261,8 / 361,8% s\xF3ng 1 (th\u1EF1c t\u1EBF ${pct2(w[2] / w[0])})` },
    { id: "w4-depth", severity: "soft", pass: near(r4, DW_FIB.w4, 0.12) || r4 < 0.5, text: `S\xF3ng 4 h\u1ED3i 38,2\u201350% s\xF3ng 3 (th\u1EF1c t\u1EBF ${pct2(r4)})` }
  ], ["0", "1", "2", "3", "4", "5"]));
  const s13 = slope(p[1], p[3]), s24 = slope(p[2], p[4]);
  const contracting = w[2] < w[0] && w[4] < w[2] && w[3] < w[1] && s2 * (s13 - s24) < 0;
  const expanding = w[2] > w[0] && w[4] > w[2] && w[3] > w[1] && s2 * (s13 - s24) > 0;
  const wedge = [
    ...base,
    { id: "diag-overlap", severity: "hard", pass: overlap, text: "S\xF3ng 4 l\u1EA5n v\xE0o v\xF9ng gi\xE1 s\xF3ng 1 (\u0111\u1EB7c tr\u01B0ng c\u1EE7a n\xEAm)" },
    { id: "diag-wedge", severity: "hard", pass: contracting || expanding, text: contracting ? "N\xEAm thu h\u1EB9p: 1 > 3 > 5, 2 > 4, hai \u0111\u01B0\u1EDDng h\u1ED9i t\u1EE5" : expanding ? "N\xEAm m\u1EDF r\u1ED9ng: 1 < 3 < 5, 2 < 4, hai \u0111\u01B0\u1EDDng ph\xE2n k\u1EF3" : "Hai \u0111\u01B0\u1EDDng 1-3 v\xE0 2-4 kh\xF4ng t\u1EA1o h\xECnh n\xEAm" },
    { id: "diag-w5", severity: "soft", pass: w5Beyond, text: w5Beyond ? "S\xF3ng 5 v\u01B0\u1EE3t s\xF3ng 3" : "S\xF3ng 5 kh\xF4ng v\u01B0\u1EE3t s\xF3ng 3 (n\xEAm h\u1EE5t)" },
    { id: "diag-deep", severity: "soft", pass: r25 >= 0.5 && r4 >= 0.5, text: "S\xF3ng 2 v\xE0 4 h\u1ED3i s\xE2u (\u2265 50%) \u2014 \u0111i\u1EC3n h\xECnh c\u1EE7a n\xEAm" }
  ];
  if (position !== "middle") {
    if (position !== "last") out.push(fit("LD", [...wedge, { id: "ld-pos", severity: "soft", pass: position === "first" ? true : null, text: "N\xEAm m\u1EDF \u0111\u1EA7u \u1EDF s\xF3ng 1 / s\xF3ng A" }], ["0", "1", "2", "3", "4", "5"]));
    if (position !== "first") out.push(fit("ED", [...wedge, { id: "ed-pos", severity: "soft", pass: position === "last" ? true : null, text: "N\xEAm k\u1EBFt th\xFAc \u1EDF s\xF3ng 5 / s\xF3ng C" }], ["0", "1", "2", "3", "4", "5"]));
  }
  return rankFits(out);
}
function classifyThreeLeg(start, A, B, C2, sub = {}) {
  const s2 = dirOf(start, A), lenA = len(start, A);
  if (!(lenA > 0)) return [];
  const bR = s2 * (A.price - B.price) / lenA;
  const cBeyond = C2 ? s2 * (C2.price - A.price) > 0 : null;
  const cR = C2 ? len(B, C2) / lenA : null;
  const L = ["0", "A", "B", "C"];
  const known = (n) => n === 3 || n === 5 ? n : null;
  const aw = known(sub.aWaves), cw = known(sub.cWaves);
  const out = [];
  out.push(fit("ZZ", [
    { id: "zz-b", severity: "hard", pass: bR < 1, text: `B kh\xF4ng v\u01B0\u1EE3t \u0111i\u1EC3m \u0111\u1EA7u A (B h\u1ED3i ${pct2(bR)})` },
    { id: "zz-c", severity: "hard", pass: cBeyond, text: C2 ? cBeyond ? "C v\u01B0\u1EE3t \u0111i\u1EC3m cu\u1ED1i A" : "C ch\u01B0a v\u01B0\u1EE3t \u0111i\u1EC3m cu\u1ED1i A" : "C ch\u01B0a h\xECnh th\xE0nh" },
    { id: "zz-b-depth", severity: "soft", pass: bR <= DW_FIB.zzB.max, text: `B h\u1ED3i 50\u201361,8% (\u2264 78,6%) c\u1EE7a A` },
    { id: "zz-c-ratio", severity: "soft", pass: cR == null ? null : near(cR, DW_FIB.c, 0.12), text: cR == null ? "C = 100 / 161,8% A (ch\u1EDD C)" : `C \u2248 100 / 161,8% A (th\u1EF1c t\u1EBF ${pct2(cR)})` },
    { id: "zz-a5", severity: "soft", pass: aw == null ? null : aw === 5, text: "A c\xF3 5 s\xF3ng con (5-3-5)" }
  ], L));
  out.push(fit("FL", [
    { id: "fl-b", severity: "hard", pass: bR >= DW_FIB.flatB.min && bR <= 1.05, text: `B h\u1ED3i 90\u2013105% c\u1EE7a A (th\u1EF1c t\u1EBF ${pct2(bR)})` },
    { id: "fl-c", severity: "soft", pass: cR == null ? null : cR >= 0.9 && cR <= 1.2, text: cR == null ? "C \u2248 A (ch\u1EDD C)" : `C \u2248 A, k\u1EBFt th\xFAc g\u1EA7n cu\u1ED1i A (th\u1EF1c t\u1EBF ${pct2(cR)})` },
    { id: "fl-a3", severity: "soft", pass: aw == null ? null : aw === 3, text: "A c\xF3 3 s\xF3ng con (3-3-5)" }
  ], L));
  out.push(fit("EX-FL", [
    { id: "exfl-b", severity: "hard", pass: bR > 1, text: `B v\u01B0\u1EE3t \u0111i\u1EC3m \u0111\u1EA7u A (B = ${pct2(bR)} c\u1EE7a A)` },
    { id: "exfl-c", severity: "hard", pass: C2 ? cBeyond : null, text: C2 ? cBeyond ? "C v\u01B0\u1EE3t \u0111i\u1EC3m cu\u1ED1i A" : "C ch\u01B0a v\u01B0\u1EE3t cu\u1ED1i A" : "C ch\u01B0a h\xECnh th\xE0nh" },
    { id: "exfl-b-ratio", severity: "soft", pass: bR <= DW_FIB.flatB.expandedMax + 0.05, text: `B \u2248 127,2 / 138,2% c\u1EE7a A` },
    { id: "exfl-c-ratio", severity: "soft", pass: cR == null ? null : near(cR, [1.618], 0.15), text: cR == null ? "C \u2248 161,8% A (ch\u1EDD C)" : `C \u2248 161,8% A (th\u1EF1c t\u1EBF ${pct2(cR)})` },
    { id: "exfl-a3", severity: "soft", pass: aw == null ? null : aw === 3, text: "A c\xF3 3 s\xF3ng con" }
  ], L));
  out.push(fit("RFL", [
    { id: "rfl-b", severity: "hard", pass: bR > 1, text: `B v\u01B0\u1EE3t \u0111i\u1EC3m \u0111\u1EA7u A (B = ${pct2(bR)} c\u1EE7a A)` },
    { id: "rfl-c", severity: "hard", pass: C2 ? cBeyond === false : null, text: C2 ? cBeyond ? "C v\u01B0\u1EE3t cu\u1ED1i A (kh\xF4ng ph\u1EA3i flat ch\u1EA1y)" : "C kh\xF4ng t\u1EDBi cu\u1ED1i A \u2014 xu h\u01B0\u1EDBng l\u1EDBn m\u1EA1nh" : "C ch\u01B0a h\xECnh th\xE0nh" },
    { id: "rfl-a3", severity: "soft", pass: aw == null ? null : aw === 3, text: "A c\xF3 3 s\xF3ng con" }
  ], L));
  out.push(fit("D3", [
    { id: "d3-w3", severity: "hard", pass: aw === 3, text: aw == null ? "W: ch\u01B0a \u0111\u1EBFm \u0111\u01B0\u1EE3c s\xF3ng con" : `W l\xE0 \u0111i\u1EC1u ch\u1EC9nh 3 s\xF3ng (\u0111\u1EBFm \u0111\u01B0\u1EE3c ${aw})` },
    { id: "d3-y3", severity: "hard", pass: cw === 3, text: cw == null ? "Y: ch\u01B0a \u0111\u1EBFm \u0111\u01B0\u1EE3c s\xF3ng con" : `Y l\xE0 \u0111i\u1EC1u ch\u1EC9nh 3 s\xF3ng (\u0111\u1EBFm \u0111\u01B0\u1EE3c ${cw})` },
    { id: "d3-x", severity: "hard", pass: bR < 1, text: `X kh\xF4ng v\u01B0\u1EE3t \u0111i\u1EC3m \u0111\u1EA7u W (X h\u1ED3i ${pct2(bR)})` },
    { id: "d3-y-ratio", severity: "soft", pass: cR == null ? null : near(cR, [1, 0.618, 1.618], 0.12), text: cR == null ? "Y \u2248 W (ch\u1EDD Y)" : `Y \u2248 61,8 / 100 / 161,8% W (th\u1EF1c t\u1EBF ${pct2(cR)})` }
  ], ["0", "W", "X", "Y"]));
  return rankFits(out);
}
function classifyTriangle(p) {
  if (p.length < 6) return [];
  const [o, a, b, c, d, e] = p;
  const L = [len(o, a), len(a, b), len(b, c), len(c, d), len(d, e)];
  const beyondPrevStart = (k) => L[k] > L[k - 1];
  const sAC = slope(a, c), sBD = slope(b, d);
  const s2 = dirOf(o, a);
  const gapStart = Math.abs(a.price - b.price), gapEnd = Math.abs(a.price + sAC * (e.i - a.i) - (b.price + sBD * (e.i - b.i)));
  const converge = gapEnd < gapStart, diverge = gapEnd > gapStart;
  const labels = ["0", "A", "B", "C", "D", "E"];
  const noneBeyond = [2, 3, 4].every((k) => !beyondPrevStart(k));
  const eInsideD = L[4] < L[3];
  return rankFits([
    fit("TR", [
      { id: "tr-b", severity: "hard", pass: !beyondPrevStart(1), text: "B kh\xF4ng v\u01B0\u1EE3t \u0111i\u1EC3m \u0111\u1EA7u A" },
      { id: "tr-nobeyond", severity: "hard", pass: noneBeyond, text: "C, D, E kh\xF4ng v\u01B0\u1EE3t \u0111i\u1EC3m \u0111\u1EA7u s\xF3ng tr\u01B0\u1EDBc" },
      { id: "tr-converge", severity: "hard", pass: converge, text: "Hai \u0111\u01B0\u1EDDng A-C v\xE0 B-D h\u1ED9i t\u1EE5" },
      { id: "tr-e", severity: "soft", pass: eInsideD, text: "E n\u1EB1m trong D" },
      { id: "tr-shrink", severity: "soft", pass: L[2] < L[1] && L[3] < L[2], text: "C\xE1c s\xF3ng co d\u1EA7n" }
    ], labels),
    fit("RTR", [
      { id: "rtr-b", severity: "hard", pass: beyondPrevStart(1), text: "B v\u01B0\u1EE3t \u0111i\u1EC3m \u0111\u1EA7u A (tam gi\xE1c ch\u1EA1y)" },
      { id: "rtr-nobeyond", severity: "hard", pass: noneBeyond, text: "C, D, E kh\xF4ng v\u01B0\u1EE3t \u0111i\u1EC3m \u0111\u1EA7u s\xF3ng tr\u01B0\u1EDBc" },
      { id: "rtr-converge", severity: "hard", pass: converge, text: "Hai \u0111\u01B0\u1EDDng A-C v\xE0 B-D h\u1ED9i t\u1EE5" },
      { id: "rtr-e", severity: "soft", pass: eInsideD, text: "E n\u1EB1m trong D" }
    ], labels),
    fit("ETR", [
      { id: "etr-grow", severity: "hard", pass: [2, 3, 4].every(beyondPrevStart), text: "M\u1ED7i s\xF3ng C, D, E v\u01B0\u1EE3t \u0111i\u1EC3m \u0111\u1EA7u s\xF3ng tr\u01B0\u1EDBc" },
      { id: "etr-diverge", severity: "hard", pass: diverge, text: "Hai \u0111\u01B0\u1EDDng A-C v\xE0 B-D ph\xE2n k\u1EF3" },
      { id: "etr-dir", severity: "soft", pass: s2 * (e.price - c.price) > 0 === s2 * (a.price - o.price) > 0, text: "E c\xF9ng h\u01B0\u1EDBng A" }
    ], labels)
  ]);
}
function innerPivots(candles, a, b, pct3) {
  const seg = candles.slice(a.i, b.i + 1);
  if (seg.length < 5) return [a, b];
  const inner = zigzag(seg, { pct: pct3 }).filter((p) => p.i > 0 && p.i < seg.length - 1 && p.confirmed).map((p) => ({ i: p.i + a.i, price: p.price, time: String(p.time) }));
  const out = [a];
  for (const p of [...inner, b]) {
    const prev = out[out.length - 1], prev2 = out[out.length - 2];
    if (prev2 && Math.sign(prev.price - prev2.price) === Math.sign(p.price - prev.price)) out[out.length - 1] = p;
    else out.push(p);
  }
  return out;
}

// src/lib/quant-core/elliott/v3/waveTree.ts
var WAVE_TREE_VERSION = "ew-v3.1";
var BASE_PCT_STEP = 2e-3;
var WINDOW_ANCHOR = 25;
var NOTATION = [
  () => "",
  (k, m) => m ? ["i", "ii", "iii", "iv", "v"][k] : ["a", "b", "c", "d", "e"][k],
  (k, m) => m ? String(k + 1) : "ABCDE"[k],
  (k, m) => `(${m ? k + 1 : "ABCDE"[k]})`,
  (k, m) => `[${m ? k + 1 : "ABCDE"[k]}]`,
  (k, m) => `{${m ? k + 1 : "ABCDE"[k]}}`
];
var WXY = ["W", "X", "Y"];
function waveLabel(level, index, pattern) {
  const f = NOTATION[Math.min(level, NOTATION.length - 1)];
  if (pattern === "D3") {
    const w = WXY[index] ?? "?";
    return level === 1 ? w.toLowerCase() : level >= 3 ? `(${w})` : w;
  }
  return f(index, pattern === "IM" || pattern === "LD" || pattern === "ED");
}
function medianAtrPct(c, n = 14, lookback = 200) {
  if (c.length < n + 2) return 0.03;
  const tr = [];
  let prev = NaN;
  const pcts = [];
  for (let i = 1; i < c.length; i++) {
    const t = Math.max(c[i].high - c[i].low, Math.abs(c[i].high - c[i - 1].close), Math.abs(c[i].low - c[i - 1].close));
    tr.push(t);
    if (tr.length === n) prev = tr.reduce((a, b) => a + b, 0) / n;
    else if (tr.length > n) prev = (prev * (n - 1) + t) / n;
    if (tr.length >= n && i >= c.length - lookback && c[i].close > 0) pcts.push(prev / c[i].close);
  }
  pcts.sort((a, b) => a - b);
  return pcts.length ? pcts[pcts.length >> 1] : 0.03;
}
var PT = (p) => ({ i: p.i, price: p.price, time: p.time });
var ROLE_H = /* @__PURE__ */ new Set();
var ROLE_L = /* @__PURE__ */ new Set();
function extremesOk(c, pts3, roleH = ROLE_H, roleL = ROLE_L) {
  for (let k = 1; k < pts3.length - 1; k++) {
    const up = pts3[k].price > pts3[k - 1].price;
    for (let i = pts3[k - 1].i + 1; i < pts3[k + 1].i; i++) {
      if (up ? !roleL.has(i) && c[i].high > pts3[k].price * (1 + 1e-9) : !roleH.has(i) && c[i].low < pts3[k].price * (1 - 1e-9)) return false;
    }
  }
  return true;
}
var role = (n) => n.kind === "motive" ? 5 : n.kind === "corrective" ? 3 : n.kind === "leg" ? n.sig >= 5 ? 5 : n.sig === 3 ? 3 : 1 : 1;
var sigScore = (nodes2, expect) => {
  let s2 = 0;
  nodes2.forEach((n, k) => {
    const r3 = role(n);
    if (r3 === 1) return;
    s2 += expect[k]?.includes(r3) ? 0.4 : -0.4;
  });
  return s2;
};
var CFG_OFF = { rankOf: null, strictMotive: false, edgeStart: false, noEdge: false, extra: null };
var CFG = CFG_OFF;
var RANK_BONUS = 0.15;
var rankBonus = (a, b) => CFG.rankOf ? RANK_BONUS * (CFG.rankOf(a.i) + CFG.rankOf(b.i)) : 0;
var PATTERN_PRIOR = { IM: 0.3, LD: -0.3, ED: -0.2, ZZ: 0.2, FL: 0.1, "EX-FL": 0, RFL: -2, TR: 0, RTR: -1.2, ETR: -1, D3: -0.2 };
var structScore = (len3, fitScore, sig, tag) => len3 * (0.45 + 0.55 * fitScore) + sig + (PATTERN_PRIOR[tag] ?? 0);
var partialScore = (len3, sig, tag) => len3 * 0.35 + 0.6 * sig + (PATTERN_PRIOR[tag] ?? 0);
var ORPHAN_COST = -0.6;
var ORPHAN_EDGE_COST = -0.25;
function makeNode(level, kind, pattern, children, complete, score, fit2) {
  const start = children[0].start, end = children[children.length - 1].end;
  return {
    level,
    kind,
    pattern,
    complete,
    provisional: children.some((c) => c.provisional),
    dir: end.price >= start.price ? 1 : -1,
    start,
    end,
    children,
    childLabels: [],
    sig: kind === "motive" ? 5 : kind === "corrective" ? 3 : 1,
    score,
    fit: fit2
  };
}
function candidatesAt(c, nodes2, j, level) {
  const out = [];
  const m = nodes2.length;
  const pts3 = (len3) => [nodes2[j].start, ...nodes2.slice(j, j + len3).map((n) => n.end)];
  if (j + 5 <= m) {
    const p = pts3(5), seg = nodes2.slice(j, j + 5);
    if (extremesOk(c, p)) {
      const pp = p.map(PT);
      const progress = Math.sign(p[5].price - p[0].price) === Math.sign(p[1].price - p[0].price);
      for (const f of classifyMotive(pp, "unknown")) if (f.valid && (!CFG.strictMotive || progress)) {
        const exp = f.tag === "IM" ? [[5], [3, 1], [5], [3, 1], [5]] : [[5, 3], [3], [5, 3], [3], [5, 3]];
        out.push({ len: 5, node: makeNode(level, "motive", f.tag, seg, true, structScore(5, f.score, sigScore(seg, exp), f.tag) + rankBonus(p[0], p[5]), f) });
      }
      for (const f of classifyTriangle(pp)) if (f.valid)
        out.push({ len: 5, node: makeNode(level, "corrective", f.tag, seg, true, structScore(5, f.score, sigScore(seg, [[3], [3], [3], [3], [3]]), f.tag) + rankBonus(p[0], p[5]), f) });
    }
  }
  if (j + 3 <= m) {
    const p = pts3(3), seg = nodes2.slice(j, j + 3);
    if (extremesOk(c, p)) {
      const [o, A, B, C2] = p.map(PT);
      for (const f of classifyThreeLeg(o, A, B, C2, { aWaves: role(seg[0]) === 1 ? null : role(seg[0]), cWaves: role(seg[2]) === 1 ? null : role(seg[2]) })) if (f.valid) {
        const exp = f.tag === "ZZ" ? [[5], [3], [5]] : f.tag === "D3" ? [[3], [3, 5], [3]] : [[3], [3], [5]];
        out.push({ len: 3, node: makeNode(level, "corrective", f.tag, seg, true, structScore(3, f.score, sigScore(seg, exp), f.tag) + rankBonus(p[0], p[3]), f) });
      }
    }
  }
  const rest = m - j;
  if (!CFG.noEdge && rest >= 1 && rest <= 4) {
    const p = pts3(rest), seg = nodes2.slice(j);
    if (extremesOk(c, p)) {
      const L = (a, b) => Math.abs(b.price - a.price);
      const s2 = Math.sign(p[1].price - p[0].price);
      const w2ok = rest < 2 || L(p[1], p[2]) < L(p[0], p[1]);
      const w3ok = rest < 3 || s2 * (p[3].price - p[1].price) > 0 || !p[3].confirmed;
      const w4ok = rest < 4 || s2 * (p[4].price - p[1].price) > 0;
      if (w2ok && w3ok && w4ok && rest >= 2)
        out.push({ len: rest, node: makeNode(level, "motive", "IM", seg, false, partialScore(rest, sigScore(seg, [[5], [3, 1], [5], [3, 1]]), "IM"), null) });
      if (rest <= 2 && w2ok && rest === 2)
        out.push({ len: rest, node: makeNode(level, "corrective", "ZZ", seg, false, partialScore(rest, sigScore(seg, [[5, 3], [3]]), "ZZ"), null) });
      if (rest === 2) {
        const bR = L(p[1], p[2]) / L(p[0], p[1]);
        if (bR > 1 && bR <= 1.382 + 0.05) out.push({ len: 2, node: makeNode(level, "corrective", "EX-FL", seg, false, partialScore(2, sigScore(seg, [[3], [3]]), "EX-FL"), null) });
      }
      if (rest === 1 && CFG.edgeStart) {
        out.push({ len: 1, edgeStart: true, node: makeNode(level, "motive", "IM", seg, false, partialScore(1, 0, "IM"), null) });
        out.push({ len: 1, edgeStart: true, node: makeNode(level, "corrective", "ZZ", seg, false, partialScore(1, 0, "ZZ"), null) });
      }
      if (rest >= 3) {
        const legs = seg.map((n) => L(n.start, n.end));
        const shrinking = legs.slice(1).every((x, k) => k === 0 || x < legs[k]);
        if (shrinking) out.push({ len: rest, node: makeNode(level, "corrective", "TR", seg, false, partialScore(rest, sigScore(seg, [[3], [3], [3], [3]]), "TR") - 0.3, null) });
      }
    }
  }
  if (CFG.extra) {
    for (const cd of out) if (cd.node.complete) cd.node.score += CFG.extra(c, cd.node);
  }
  return out;
}
var EDGE_CONTEXT_BONUS = 0.5;
var edgeBonus = (prev, cd) => {
  if (!cd.edgeStart) return 0;
  const last = prev.nodes[prev.nodes.length - 1];
  if (!last || !last.complete || last.kind !== "motive" && last.kind !== "corrective") return 0;
  return last.kind !== cd.node.kind ? EDGE_CONTEXT_BONUS : 0;
};
function parseLevel(c, nodes2, level, K3 = 2) {
  const m = nodes2.length;
  const best = Array.from({ length: m + 1 }, () => []);
  best[0] = [{ score: 0, nodes: [] }];
  const push = (e, p) => {
    const list = best[e];
    list.push(p);
    list.sort((a, b) => b.score - a.score);
    if (list.length > K3) list.length = K3;
  };
  for (let j = 0; j < m; j++) {
    if (!best[j].length) continue;
    const cands = candidatesAt(c, nodes2, j, level);
    for (const prev of best[j]) {
      const orphan = { ...nodes2[j], level, kind: "orphan", pattern: null, children: [nodes2[j]], complete: true, childLabels: [], sig: 1, score: 0, fit: null };
      push(j + 1, { score: prev.score + (j === m - 1 && !CFG.noEdge ? ORPHAN_EDGE_COST : ORPHAN_COST), nodes: [...prev.nodes, orphan] });
      for (const cd of cands) push(j + cd.len, { score: prev.score + cd.node.score + edgeBonus(prev, cd), nodes: [...prev.nodes, cd.node] });
    }
  }
  return best[m];
}
function withParseContext(ctx, fn) {
  const saved = { cfg: CFG, h: ROLE_H, l: ROLE_L };
  CFG = { rankOf: null, strictMotive: !!ctx.strictMotive, edgeStart: !!ctx.edgeStart, noEdge: false, extra: ctx.extra ?? null };
  ROLE_H = ctx.roleH;
  ROLE_L = ctx.roleL;
  try {
    return fn();
  } finally {
    CFG = saved.cfg;
    ROLE_H = saved.h;
    ROLE_L = saved.l;
  }
}
function wholeSpanCandidates(c, nodes2, level, edge) {
  const prev = CFG;
  CFG = { ...CFG, noEdge: !edge };
  try {
    return candidatesAt(c, nodes2, 0, level).filter((cd) => cd.len === nodes2.length && (edge || cd.node.complete)).map((cd) => cd.node);
  } finally {
    CFG = prev;
  }
}
function parseNodes(c, nodes2, level, edge) {
  const prev = CFG;
  CFG = { ...CFG, noEdge: !edge };
  try {
    return parseLevel(c, nodes2, level);
  } finally {
    CFG = prev;
  }
}
var labelNode = (n) => assignLabels(n);
function assignLabels(n) {
  if (n.kind !== "motive" && n.kind !== "corrective") return;
  n.childLabels = n.children.map((_, k) => waveLabel(n.level, k, n.pattern));
}
function buildWaveTree(candles, opts = {}) {
  CFG = { rankOf: opts.rankOf ?? null, strictMotive: !!opts.strictMotive, edgeStart: !!opts.edgeStart, noEdge: false, extra: null };
  try {
    return buildWaveTreeInner(candles, opts);
  } finally {
    CFG = CFG_OFF;
  }
}
function buildWaveTreeInner(candles, opts) {
  const start = opts.windowStart ?? Math.floor(Math.max(0, candles.length - 500) / WINDOW_ANCHOR) * WINDOW_ANCHOR;
  const c = candles.slice(start);
  if (c.length < 60) return null;
  const basePct = opts.basePct ?? Math.min(0.08, Math.max(8e-3, Math.round(medianAtrPct(c) / BASE_PCT_STEP) * BASE_PCT_STEP));
  const zz = zigzag(c, { pct: basePct });
  const pivots2 = zz.map((p) => ({ i: p.i, price: p.price, time: String(p.time), type: p.type, confirmed: p.confirmed, ci: p.ci })).filter((p) => !opts.confirmedOnly || p.confirmed);
  if (pivots2.length < 3) return null;
  ROLE_H = new Set(pivots2.filter((p) => p.type === "H").map((p) => p.i));
  ROLE_L = new Set(pivots2.filter((p) => p.type === "L").map((p) => p.i));
  const legs = [];
  for (let k = 1; k < pivots2.length; k++) {
    const a = pivots2[k - 1], b = pivots2[k];
    const n = innerPivots(c, PT(a), PT(b), basePct * 0.45).length - 1;
    legs.push({
      level: 0,
      kind: "leg",
      pattern: null,
      complete: b.confirmed,
      provisional: !b.confirmed,
      dir: b.price >= a.price ? 1 : -1,
      start: a,
      end: b,
      children: [],
      childLabels: [],
      sig: n,
      score: 0,
      fit: null
    });
  }
  const levels = [legs];
  const alternates = [];
  const maxLevels = opts.maxLevels ?? 5;
  let cur = legs;
  for (let lv = 1; lv <= maxLevels && cur.length >= 3; lv++) {
    const paths = parseLevel(c, cur, lv);
    if (!paths.length) break;
    const top = paths[0].nodes;
    if (!top.some((n) => n.kind === "motive" || n.kind === "corrective")) break;
    top.forEach(assignLabels);
    levels.push(top);
    const alt = paths[1]?.nodes[paths[1].nodes.length - 1];
    const last = top[top.length - 1];
    if (alt && (alt.kind !== last.kind || alt.pattern !== last.pattern || alt.start.i !== last.start.i)) {
      assignLabels(alt);
      alternates.push({ level: lv, node: alt });
    }
    if (top.length === cur.length) break;
    cur = top;
  }
  const position = levels.slice(1).map((l) => l[l.length - 1]).reverse();
  let dualLabel = null;
  for (const a of [...alternates].sort((x, y) => y.level - x.level)) {
    const main = levels[a.level][levels[a.level].length - 1];
    if (main.kind !== "orphan" && a.node.kind !== "orphan" && main.kind !== a.node.kind) {
      const nm = waveLabel(a.level + 1, 0, main.kind === "motive" ? "IM" : "ZZ"), na = waveLabel(a.level + 1, 0, a.node.kind === "motive" ? "IM" : "ZZ");
      dualLabel = main.kind === "motive" ? `${nm}/${na}` : `${na}/${nm}`;
      break;
    }
  }
  return { version: opts.version ?? WAVE_TREE_VERSION, basePct, pivots: pivots2, levels, position, alternates, dualLabel, asOf: String(c[c.length - 1].time), barCount: c.length };
}
var treeCovers = (t) => !!t && t.position.some((n) => (n.kind === "motive" || n.kind === "corrective") && n.children.length >= 2);
var PATTERN_VI = {
  IM: "xung l\u1EF1c",
  LD: "n\xEAm m\u1EDF \u0111\u1EA7u",
  ED: "n\xEAm k\u1EBFt th\xFAc",
  ZZ: "zigzag",
  DZ: "zigzag k\xE9p",
  FL: "flat",
  "EX-FL": "flat m\u1EDF r\u1ED9ng",
  RFL: "flat ch\u1EA1y",
  TR: "tam gi\xE1c",
  RTR: "tam gi\xE1c ch\u1EA1y",
  ETR: "tam gi\xE1c m\u1EDF r\u1ED9ng",
  D3: "W-X-Y",
  T3: "W-X-Y-X-Z"
};
function describePosition(t) {
  if (!t || !treeCovers(t)) return "Ch\u01B0a d\u1EF1ng \u0111\u01B0\u1EE3c c\u1EA5u tr\xFAc s\xF3ng.";
  const parts = [];
  for (const n of t.position) {
    if (n.kind === "orphan") continue;
    const lastLabel = n.childLabels[n.childLabels.length - 1];
    const what = `${PATTERN_VI[n.pattern ?? ""] ?? n.pattern ?? "c\u1EA5u tr\xFAc"} ${n.dir > 0 ? "t\u0103ng" : "gi\u1EA3m"}`;
    parts.push(`${lastLabel || "?"} c\u1EE7a ${what}${n.complete ? " (\u0111\xE3 \u0111\u1EE7 s\xF3ng)" : " (\u0111ang ch\u1EA1y)"}`);
  }
  return parts.join(" \u2192 ");
}

// src/lib/quant-core/elliott/price.ts
var fmtPrice = (v) => !Number.isFinite(v) ? "\u2014" : v <= 0 ? "d\u01B0\u1EDBi 0" : v.toLocaleString("vi-VN", { maximumFractionDigits: v >= 1e3 ? 0 : 2 });

// src/lib/quant-core/elliott/v3/scenarios.ts
var SCENARIO_ENGINE_VERSION = "ew-scn-1.0";
var STATE_LABEL = {
  waiting: "Ch\u1EDD k\xEDch ho\u1EA1t",
  triggered: "\u0110\xE3 k\xEDch ho\u1EA1t",
  target1: "\u0110\u1EA1t m\u1EE5c ti\xEAu 1",
  target2: "\u0110\u1EA1t m\u1EE5c ti\xEAu 2",
  invalidated: "V\xF4 hi\u1EC7u",
  expired: "H\u1EBFt h\u1EA1n"
};
var TEMPLATE_TITLE = {
  wave3: "S\xF3ng 3",
  wave5: "S\xF3ng 5",
  waveC: "S\xF3ng C",
  triangleThrust: "B\u1EADt kh\u1ECFi tam gi\xE1c",
  afterImpulse: "\u0110i\u1EC1u ch\u1EC9nh sau 5 s\xF3ng",
  afterCorrection: "Xu h\u01B0\u1EDBng m\u1EDBi sau \u0111i\u1EC1u ch\u1EC9nh"
};
var EXPIRY = { waitBars: 60, runBars: 120 };
var pts = (n) => [n.children[0].start, ...n.children.map((c) => c.end)];
var fmt5 = fmtPrice;
function finish(base, used, symbol) {
  const trig = base.trigger.price, d = base.dir;
  if (d * (base.invalidation.price - trig) >= 0) return null;
  const from = base.anchors[base.anchors.length - 1].price;
  if (d * (base.targets[0].price - trig) <= 0)
    base = { ...base, targets: base.targets.map((t) => ({ price: trig + d * Math.abs(t.price - from), label: `${t.label} (\u0111o t\u1EEB k\xEDch ho\u1EA1t)` })) };
  const ci = used.map((p) => p.ci);
  const provisional = ci.some((x) => x == null);
  const anchorKey = base.anchors.map((a) => a.time).join(",");
  return { ...base, id: `${symbol}|${base.template}|${base.level}|${anchorKey}`, createdAt: null, provisional, expiry: EXPIRY };
}
function scenarioFromNode(n, prev, role2, symbol = "") {
  if (n.kind !== "motive" && n.kind !== "corrective") return null;
  const p = pts(n);
  const k = n.children.length;
  const s2 = p[1].price >= p[0].price ? 1 : -1;
  const L = (a, b) => Math.abs(b.price - a.price);
  const lab = n.childLabels;
  const anchors = (k2) => p.slice(0, k2 + 1).map((x, j) => ({ time: x.time, price: x.price, label: j === 0 ? "0" : lab[j - 1] ?? String(j) }));
  const tri = n.pattern === "TR" || n.pattern === "RTR" || n.pattern === "ETR";
  if (n.kind === "motive") {
    if ((k === 2 || k === 3) && !n.complete) {
      const w1 = L(p[0], p[1]);
      return finish({
        template: "wave3",
        role: role2,
        level: n.level,
        dir: s2,
        title: TEMPLATE_TITLE.wave3,
        anchors: anchors(2),
        trigger: { price: p[1].price, line: null, text: `\u0110\xF3ng c\u1EEDa ${s2 > 0 ? "v\u01B0\u1EE3t" : "th\u1EE7ng"} ${lab[0]} ${fmt5(p[1].price)}` },
        targets: [{ price: p[2].price + s2 * 1.618 * w1, label: "161,8% s\xF3ng 1" }, { price: p[2].price + s2 * 2.618 * w1, label: "261,8% s\xF3ng 1" }],
        invalidation: { price: p[2].price, text: `${s2 > 0 ? "Th\u1EE7ng" : "V\u01B0\u1EE3t"} cu\u1ED1i s\xF3ng 2 ${fmt5(p[2].price)}` }
      }, p.slice(0, 3), symbol);
    }
    if ((k === 4 || k === 5) && !n.complete) {
      const len03 = L(p[0], p[3]);
      let t = [0.618, 1], t1 = p[4].price + s2 * t[0] * len03;
      if (s2 * (t1 - p[3].price) <= 0) {
        t = [1, 1.618];
        t1 = p[4].price + s2 * t[0] * len03;
      }
      return finish({
        template: "wave5",
        role: role2,
        level: n.level,
        dir: s2,
        title: TEMPLATE_TITLE.wave5,
        anchors: anchors(4),
        trigger: { price: p[3].price, line: null, text: `\u0110\xF3ng c\u1EEDa ${s2 > 0 ? "v\u01B0\u1EE3t" : "th\u1EE7ng"} cu\u1ED1i s\xF3ng 3 ${fmt5(p[3].price)}` },
        targets: t.map((r3) => ({ price: p[4].price + s2 * r3 * len03, label: `${String(r3 * 100).replace(".", ",")}% c\u1EE7a 0\u21923` })),
        invalidation: { price: p[4].price, text: `${s2 > 0 ? "Th\u1EE7ng" : "V\u01B0\u1EE3t"} cu\u1ED1i s\xF3ng 4 ${fmt5(p[4].price)}` }
      }, p.slice(0, 5), symbol);
    }
    if (n.complete && k === 5) {
      const len3 = L(p[0], p[5]);
      return finish({
        template: "afterImpulse",
        role: role2,
        level: n.level,
        dir: -s2,
        title: TEMPLATE_TITLE.afterImpulse,
        anchors: anchors(5),
        trigger: { price: p[4].price, line: null, text: `\u0110\xF3ng c\u1EEDa ${s2 > 0 ? "th\u1EE7ng" : "v\u01B0\u1EE3t"} cu\u1ED1i s\xF3ng 4 ${fmt5(p[4].price)}` },
        targets: [{ price: p[5].price - s2 * 0.382 * len3, label: "h\u1ED3i 38,2% c\u1EE7a 0\u21925" }, { price: p[5].price - s2 * 0.618 * len3, label: "h\u1ED3i 61,8% c\u1EE7a 0\u21925" }],
        invalidation: { price: p[5].price, text: `${s2 > 0 ? "V\u01B0\u1EE3t" : "Th\u1EE7ng"} \u0111\u1EC9nh s\xF3ng 5 ${fmt5(p[5].price)}` }
      }, p, symbol);
    }
    return null;
  }
  if (tri && k >= 4) {
    const A = L(p[0], p[1]), thrust = -s2;
    const B = p[2], D = p[4], last = p[Math.min(k, 5)];
    const opp = [p[3], p[5]].filter(Boolean).map((x) => x.price);
    const inv = thrust > 0 ? Math.min(...opp) : Math.max(...opp);
    return finish({
      template: "triangleThrust",
      role: role2,
      level: n.level,
      dir: thrust,
      title: TEMPLATE_TITLE.triangleThrust,
      anchors: anchors(Math.min(k, 5)),
      trigger: { price: D.price, line: { a: { time: B.time, price: B.price }, b: { time: D.time, price: D.price } }, text: "\u0110\xF3ng c\u1EEDa v\u01B0\u1EE3t \u0111\u01B0\u1EDDng B\u2013D c\u1EE7a tam gi\xE1c" },
      targets: [{ price: last.price + thrust * A, label: "100% \u0111\u1ED9 r\u1ED9ng ch\u1EB7ng A" }, { price: last.price + thrust * 1.618 * A, label: "161,8% ch\u1EB7ng A" }],
      invalidation: { price: inv, text: `${thrust > 0 ? "Th\u1EE7ng" : "V\u01B0\u1EE3t"} ${fmt5(inv)} (c\u1EF1c tr\u1ECB C/E)` }
    }, p.slice(0, Math.min(k, 5) + 1), symbol);
  }
  if (!tri && (k === 2 || k === 3) && !n.complete) {
    const lenA = L(p[0], p[1]);
    return finish({
      template: "waveC",
      role: role2,
      level: n.level,
      dir: s2,
      title: TEMPLATE_TITLE.waveC,
      anchors: anchors(2),
      trigger: { price: p[1].price, line: null, text: `\u0110\xF3ng c\u1EEDa ${s2 > 0 ? "v\u01B0\u1EE3t" : "th\u1EE7ng"} cu\u1ED1i ${lab[0]} ${fmt5(p[1].price)}` },
      targets: [{ price: p[2].price + s2 * lenA, label: "C = 100% A" }, { price: p[2].price + s2 * 1.618 * lenA, label: "C = 161,8% A" }],
      invalidation: { price: p[2].price, text: `${s2 > 0 ? "Th\u1EE7ng" : "V\u01B0\u1EE3t"} cu\u1ED1i ${lab[1]} ${fmt5(p[2].price)}` }
    }, p.slice(0, 3), symbol);
  }
  if (!tri && n.complete && k === 3) {
    const nd = -s2;
    const base = prev && prev.kind === "motive" ? L(prev.start, prev.end) : L(p[0], p[1]);
    return finish({
      template: "afterCorrection",
      role: role2,
      level: n.level,
      dir: nd,
      title: TEMPLATE_TITLE.afterCorrection,
      anchors: anchors(3),
      trigger: { price: p[2].price, line: null, text: `\u0110\xF3ng c\u1EEDa ${nd > 0 ? "v\u01B0\u1EE3t" : "th\u1EE7ng"} cu\u1ED1i ${lab[1]} ${fmt5(p[2].price)}` },
      targets: [{ price: p[3].price + nd * base, label: prev?.kind === "motive" ? "100% c\u1EA5u tr\xFAc \u0111\u1EA9y tr\u01B0\u1EDBc" : "100% ch\u1EB7ng A" }, { price: p[3].price + nd * 1.618 * base, label: "161,8%" }],
      invalidation: { price: p[3].price, text: `${nd > 0 ? "Th\u1EE7ng" : "V\u01B0\u1EE3t"} cu\u1ED1i ${lab[2]} ${fmt5(p[3].price)}` }
    }, p, symbol);
  }
  return null;
}
function scenariosFromTree(tree, candles, symbol = "") {
  if (!tree) return [];
  const w = candles.slice(candles.length - tree.barCount);
  const out = [];
  for (let lv = tree.levels.length - 1; lv >= 1 && out.length < 2; lv--) {
    const lvl = tree.levels[lv];
    const sc = scenarioFromNode(lvl[lvl.length - 1], lvl[lvl.length - 2] ?? null, out.length ? "secondary" : "primary", symbol);
    if (sc) out.push(sc);
  }
  for (const a of tree.alternates) {
    const lvl = tree.levels[a.level];
    const sc = scenarioFromNode(a.node, lvl[lvl.length - 2] ?? null, "alternate", symbol);
    if (sc && !out.some((x) => x.id === sc.id)) {
      out.push(sc);
      break;
    }
  }
  for (const sc of out) {
    if (sc.provisional) continue;
    const piv = tree.pivots.filter((p) => sc.anchors.some((a) => a.time === p.time));
    const ci = Math.max(...piv.map((p) => p.ci ?? -1));
    sc.createdAt = ci >= 0 && w[ci] ? String(w[ci].time) : null;
    if (!sc.createdAt) sc.provisional = true;
  }
  return out;
}
function triggerAt(sc, candles, i) {
  if (!sc.trigger.line) return sc.trigger.price;
  const ia = candles.findIndex((c) => String(c.time) === sc.trigger.line.a.time), ib = candles.findIndex((c) => String(c.time) === sc.trigger.line.b.time);
  if (ia < 0 || ib <= ia) return sc.trigger.price;
  const slope2 = (sc.trigger.line.b.price - sc.trigger.line.a.price) / (ib - ia);
  return sc.trigger.line.a.price + slope2 * (i - ia);
}
function evaluateLifecycle(sc, candles, fromTime = sc.createdAt) {
  const ev = [];
  if (!fromTime) return { state: "waiting", events: ev, triggerPrice: null, barsEvaluated: 0 };
  let state = "waiting", trigIdx = -1, waited = 0, n = 0;
  let triggerPrice = null;
  const d = sc.dir, inv = sc.invalidation.price, [t1, t2] = sc.targets.map((t) => t.price);
  const touchedInv = (adverse) => d * (inv - adverse) >= 0;
  const reached = (favorable, t) => d * (favorable - t) >= 0;
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const time = String(c.time);
    if (time <= fromTime) continue;
    n++;
    const fav = d > 0 ? c.high : c.low, adv = d > 0 ? c.low : c.high;
    if (touchedInv(adv)) {
      state = "invalidated";
      ev.push({ type: "invalidated", time, price: inv });
      break;
    }
    if (state === "waiting") {
      if (d * (c.close - triggerAt(sc, candles, i)) > 0) {
        state = "triggered";
        trigIdx = i;
        triggerPrice = c.close;
        ev.push({ type: "triggered", time, price: c.close });
        continue;
      }
      if (++waited > sc.expiry.waitBars) {
        state = "expired";
        ev.push({ type: "expired", time, price: c.close });
        break;
      }
      continue;
    }
    if (state === "triggered" && reached(fav, t1)) {
      state = "target1";
      ev.push({ type: "target1", time, price: t1 });
    }
    if (state === "target1" && t2 != null && reached(fav, t2)) {
      state = "target2";
      ev.push({ type: "target2", time, price: t2 });
      break;
    }
    if (state === "triggered" && i - trigIdx > sc.expiry.runBars) {
      state = "expired";
      ev.push({ type: "expired", time, price: c.close });
      break;
    }
  }
  return { state, events: ev, triggerPrice, barsEvaluated: n };
}
function randomWalkHitProb(x, target, invalid) {
  const a = Math.abs(target - x), b = Math.abs(x - invalid);
  return a + b > 0 ? b / (a + b) : 0.5;
}
function scoreLedger(rows) {
  let hits = 0, exp = 0, varSum = 0, n = 0;
  for (const r3 of rows) {
    if (r3.triggerPrice == null || !r3.outcome) continue;
    const p = randomWalkHitProb(r3.triggerPrice, r3.target1, r3.invalidation);
    n++;
    exp += p;
    varSum += p * (1 - p);
    if (r3.outcome === "hit") hits++;
  }
  const z = varSum > 0 ? (hits - exp) / Math.sqrt(varSum) : null;
  return { n, hits, expected: exp, hitRate: n ? hits / n : null, expectedRate: n ? exp / n : null, z, pass: n >= EP2_PREREG.minN && z != null && z >= EP2_PREREG.zPass };
}
var EP2_PREREG = {
  registeredAt: "2026-10-24",
  hypothesis: "K\u1ECBch b\u1EA3n \u0111\xE3 k\xEDch ho\u1EA1t \u0111\u1EA1t m\u1EE5c ti\xEAu 1 tr\u01B0\u1EDBc m\u1ED1c v\xF4 hi\u1EC7u NHI\u1EC0U H\u01A0N chu\u1EA9n ng\u1EABu nhi\xEAn (ng\u01B0\u1EDDi \u0111\xE1nh b\u1EA1c ph\xE1 s\u1EA3n).",
  minN: 100,
  zPass: 1.96,
  note: "Ch\u01B0a \u0111\u1EE7 100 k\u1ECBch b\u1EA3n k\u1EBFt th\xFAc th\xEC ghi 'ch\u01B0a \u0111\u1EE7 m\u1EABu'; kh\xF4ng \u0111\u1ED5i ti\xEAu ch\xED sau khi xem d\u1EEF li\u1EC7u."
};

// src/lib/quant-core/elliott/eval/gold.ts
var CIRCLED_NUM = ["\u24EA", "\u2460", "\u2461", "\u2462", "\u2463", "\u2464"];
var CIRCLED_LET = { A: "\u24B6", B: "\u24B7", C: "\u24B8", D: "\u24B9", E: "\u24BA", W: "\u24CC", X: "\u24CD", Y: "\u24CE" };
var ROMAN_UP = ["0", "I", "II", "III", "IV", "V"];
function degreeNotation(degree, token) {
  const num = /^[0-5]$/.test(token) ? Number(token) : null;
  switch (degree) {
    case "supercycle":
      return num != null ? `(${ROMAN_UP[num]})` : `(${token.toLowerCase()})`;
    case "cycle":
      return num != null ? ROMAN_UP[num] : token.toLowerCase();
    case "primary":
      return num != null ? CIRCLED_NUM[num] : CIRCLED_LET[token] ?? token;
    case "intermediate":
      return `(${token})`;
    case "minor":
      return token;
    case "minute":
      return num != null ? ["0", "i", "ii", "iii", "iv", "v"][num] : token.toLowerCase();
    default:
      return `(${num != null ? ["0", "i", "ii", "iii", "iv", "v"][num] : token.toLowerCase()})`;
  }
}

// src/lib/quant-core/elliott/v4/degree.ts
var RUNG_MAX = 7;
var rungPct = (k) => 0.01 * 2 ** k;
var rungOf = (pct3) => Math.max(0, Math.min(RUNG_MAX, Math.round(Math.log2(pct3 / 0.01))));
var RUNG_DEGREE = ["minuette", "minuette", "minute", "minor", "intermediate", "primary", "cycle", "supercycle"];
var degreeOfRung = (k) => RUNG_DEGREE[Math.max(0, Math.min(RUNG_MAX, k))];

// src/lib/quant-core/elliott/v4/guidelines.ts
var GUIDE_WEIGHTS_V1 = {
  momentumPeak3: 0.4,
  divergence5: 0.2,
  volume3: 0.3,
  alternation: 0.3,
  channel: 0.25,
  equality15: 0.3,
  fibTime: 0.1,
  fourthOfLesser: 0.3,
  zigzagEquality: 0.3
};
var ewoCache = /* @__PURE__ */ new WeakMap();
function ewoSeries(c) {
  const hit = ewoCache.get(c);
  if (hit) return hit;
  const n = c.length, out = new Float64Array(n).fill(NaN);
  let s5 = 0, s35 = 0;
  const mid = (i) => (c[i].high + c[i].low) / 2;
  for (let i = 0; i < n; i++) {
    s5 += mid(i);
    s35 += mid(i);
    if (i >= 5) s5 -= mid(i - 5);
    if (i >= 35) s35 -= mid(i - 35);
    if (i >= 34 && c[i].close > 0) out[i] = (s5 / 5 - s35 / 35) / c[i].close;
  }
  ewoCache.set(c, out);
  return out;
}
var peak = (e, a, b, d) => {
  let m = -Infinity, seen = false;
  for (let i = Math.max(0, a); i <= b && i < e.length; i++) if (!Number.isNaN(e[i])) {
    m = Math.max(m, d * e[i]);
    seen = true;
  }
  return seen ? m : null;
};
var meanVol = (c, a, b) => {
  let s2 = 0, n = 0;
  for (let i = a + 1; i <= b && i < c.length; i++) {
    s2 += c[i].volume ?? 0;
    n++;
  }
  return n ? s2 / n : 0;
};
var lg = (p) => Math.log(Math.max(p.price, 1e-9));
var len2 = (a, b) => Math.abs(lg(b) - lg(a));
var FIB_T = [0.618, 1, 1.618, 2.618];
var fibNear = (r3) => FIB_T.some((f) => Math.abs(r3 / f - 1) <= 0.12);
var family = (n) => n.pattern === "ZZ" || n.pattern === "DZ" ? "sharp" : n.pattern ? "side" : null;
function guidelineFeatures(c, n) {
  const P2 = [n.children[0].start, ...n.children.map((ch) => ch.end)];
  const f = {};
  if (n.kind === "motive" && n.children.length === 5) {
    const d = P2[1].price >= P2[0].price ? 1 : -1;
    const e = ewoSeries(c);
    const p1 = peak(e, P2[0].i, P2[1].i, d), p3 = peak(e, P2[2].i, P2[3].i, d), p5 = peak(e, P2[4].i, P2[5].i, d);
    if (p1 != null && p3 != null && p5 != null) {
      f.momentumPeak3 = p3 >= Math.max(p1, p5) ? 1 : -1;
      f.divergence5 = p5 < p3 ? 1 : -1;
    }
    const v1 = meanVol(c, P2[0].i, P2[1].i), v3 = meanVol(c, P2[2].i, P2[3].i);
    if (v1 > 0 && v3 > 0 && Math.abs(v3 / v1 - 1) > 1e-6) f.volume3 = v3 > v1 ? 1 : -1;
    const [L1, L2, L3, L4, L5] = [1, 2, 3, 4, 5].map((k) => len2(P2[k - 1], P2[k]));
    const [t1, t2, t3, t4, t5] = [1, 2, 3, 4, 5].map((k) => Math.max(1, P2[k].i - P2[k - 1].i));
    const fam2 = family(n.children[1]), fam4 = family(n.children[3]);
    const r25 = L2 / L1, r4 = L4 / L3;
    f.alternation = fam2 && fam4 && fam2 !== fam4 || Math.abs(r25 - r4) >= 0.2 || Math.max(t2, t4) / Math.min(t2, t4) >= 1.6 ? 1 : -1;
    if (P2[4].i > P2[2].i) {
      const slope2 = (lg(P2[4]) - lg(P2[2])) / (P2[4].i - P2[2].i);
      const target = lg(P2[3]) + slope2 * (P2[5].i - P2[3].i);
      const dev = Math.abs(lg(P2[5]) - target) / Math.max(1e-9, Math.abs(lg(P2[5]) - lg(P2[0])));
      f.channel = dev <= 0.1 ? 1 : dev <= 0.25 ? 0 : -1;
    }
    if (L3 > 1.618 * Math.max(L1, L5)) {
      const r3 = L5 / L1;
      f.equality15 = r3 >= 0.618 && r3 <= 1.618 ? 1 : -1;
    }
    f.fibTime = fibNear(t3 / t1) || fibNear(t5 / t1) ? 1 : 0;
    const w3 = n.children[2];
    if (w3.kind === "motive" && w3.children.length === 5) {
      const s4 = w3.children[3];
      const lo = Math.min(s4.start.price, s4.end.price), hi = Math.max(s4.start.price, s4.end.price);
      const pad = (hi - lo) * 0.25;
      f.fourthOfLesser = P2[4].price >= lo - pad && P2[4].price <= hi + pad ? 1 : -1;
    }
  } else if (n.kind === "corrective" && n.children.length === 3 && (n.pattern === "ZZ" || n.pattern === "DZ")) {
    const r3 = len2(P2[2], P2[3]) / Math.max(1e-9, len2(P2[0], P2[1]));
    f.zigzagEquality = r3 >= 0.618 && r3 <= 1.618 ? 1 : -1;
  }
  return f;
}
function guidelineScorer(weights = GUIDE_WEIGHTS_V1, lambda = 1) {
  return (c, n) => {
    const f = guidelineFeatures(c, n);
    let s2 = 0;
    for (const k of Object.keys(f)) s2 += weights[k] * (f[k] ?? 0);
    return lambda * s2;
  };
}
var GUIDELINE_LABEL = {
  momentumPeak3: "\u0110\u1ED9ng l\u01B0\u1EE3ng EWO \u0111\u1EC9nh \u1EDF s\xF3ng 3",
  divergence5: "Ph\xE2n k\u1EF3 \u0111\u1ED9ng l\u01B0\u1EE3ng \u1EDF s\xF3ng 5",
  volume3: "Kh\u1ED1i l\u01B0\u1EE3ng s\xF3ng 3 > s\xF3ng 1",
  alternation: "Xen k\u1EBD s\xF3ng 2 / s\xF3ng 4",
  channel: "S\xF3ng 5 k\u1EBFt th\xFAc g\u1EA7n k\xEAnh 2-4",
  equality15: "S\xF3ng 3 k\xE9o d\xE0i \u2192 s\xF3ng 1 \u2248 s\xF3ng 5",
  fibTime: "T\u1EC9 l\u1EC7 th\u1EDDi gian Fibonacci",
  fourthOfLesser: "S\xF3ng 4 v\u1EC1 v\xF9ng s\xF3ng 4 b\u1EADc d\u01B0\u1EDBi",
  zigzagEquality: "Zigzag: C \u2248 A"
};
var n1 = (v) => v.toFixed(1).replace(".", ",");
var n2 = (v) => v.toFixed(2).replace(".", ",");
function guidelineDetails(c, n, weights = GUIDE_WEIGHTS_V1) {
  const f = guidelineFeatures(c, n);
  const keys = Object.keys(f);
  if (!keys.length) return [];
  const P2 = [n.children[0].start, ...n.children.map((ch) => ch.end)];
  const d = P2[1].price >= P2[0].price ? 1 : -1;
  const e = ewoSeries(c);
  const pk = (a, b) => {
    const v = peak(e, a, b, d);
    return v == null ? "\u2014" : n2(v * 100);
  };
  const L = (k) => len2(P2[k - 1], P2[k]);
  const T = (k) => Math.max(1, P2[k].i - P2[k - 1].i);
  const text = {};
  if (n.kind === "motive") {
    text.momentumPeak3 = `EWO \u0111\u1EC9nh (% gi\xE1): s\xF3ng 1 ${pk(P2[0].i, P2[1].i)} \xB7 s\xF3ng 3 ${pk(P2[2].i, P2[3].i)} \xB7 s\xF3ng 5 ${pk(P2[4].i, P2[5].i)}`;
    text.divergence5 = `EWO s\xF3ng 5 ${pk(P2[4].i, P2[5].i)} so v\u1EDBi s\xF3ng 3 ${pk(P2[2].i, P2[3].i)}`;
    const v1 = meanVol(c, P2[0].i, P2[1].i), v3 = meanVol(c, P2[2].i, P2[3].i);
    text.volume3 = v1 > 0 ? `KL trung b\xECnh s\xF3ng 3 / s\xF3ng 1 = ${n2(v3 / v1)}` : "Kh\xF4ng c\xF3 kh\u1ED1i l\u01B0\u1EE3ng";
    text.alternation = `S\xF3ng 2 h\u1ED3i ${n1(L(2) / L(1) * 100)}% s\xF3ng 1 trong ${T(2)} n\u1EBFn \xB7 s\xF3ng 4 h\u1ED3i ${n1(L(4) / L(3) * 100)}% s\xF3ng 3 trong ${T(4)} n\u1EBFn`;
    text.channel = "K\xEAnh v\u1EBD qua \u0111\xE1y 2-4 (thang log), song song qua \u0111\u1EC9nh 3";
    text.equality15 = `S\xF3ng 5 / s\xF3ng 1 = ${n2(L(5) / L(1))} (thang log); s\xF3ng 3 / max(1, 5) = ${n2(L(3) / Math.max(L(1), L(5)))}`;
    text.fibTime = `Th\u1EDDi gian s\xF3ng 3 / s\xF3ng 1 = ${n2(T(3) / T(1))} \xB7 s\xF3ng 5 / s\xF3ng 1 = ${n2(T(5) / T(1))}`;
    text.fourthOfLesser = "\u0110\xE1y s\xF3ng 4 so v\u1EDBi v\xF9ng s\xF3ng 4 b\xEAn trong s\xF3ng 3";
  } else {
    text.zigzagEquality = `C / A = ${n2(len2(P2[2], P2[3]) / Math.max(1e-9, len2(P2[0], P2[1])))} (thang log)`;
  }
  return keys.map((k) => ({ key: k, label: GUIDELINE_LABEL[k], value: f[k] ?? 0, weight: weights[k], detail: text[k] ?? "" }));
}

// src/lib/quant-core/elliott/v4/waveTreeV4.ts
var V4_LOOKBACK = 1e3;
var V4_SCALES = [2, 4, 8];
var V4_MIN_WINDOW = 120;
function stickyBasePct(c) {
  const raw = medianAtrPct(c, 14, V4_LOOKBACK);
  if (!(raw > 0)) return 0.03;
  const q = 2 ** (Math.round(4 * Math.log2(raw)) / 4);
  return Math.min(0.08, Math.max(8e-3, Math.round(q * 1e5) / 1e5));
}
function findAnchor(c, basePct) {
  const from = Math.max(0, c.length - V4_LOOKBACK);
  const zz = zigzag(c, { pct: basePct * V4_SCALES[V4_SCALES.length - 1] }).filter((p) => p.i >= from);
  if (!zz.length) return null;
  let lo = null, hi = null;
  for (const p of zz) {
    if (p.type === "L" && (lo == null || c[p.i].low < c[lo].low)) lo = p.i;
    if (p.type === "H" && (hi == null || c[p.i].high > c[hi].high)) hi = p.i;
  }
  const cand = [lo, hi].filter((x) => x != null).sort((a, b) => a - b);
  for (const a of cand) if (c.length - a >= V4_MIN_WINDOW) return a;
  return null;
}

// src/lib/quant-core/elliott/v4/scaleTree.ts
var WAVE_TREE_V41_VERSION = "ew-v4.1";
var SWEEP_START = 2 ** -0.5;
var SWEEP_STEP = 2 ** -0.25;
var MAX_FINE_LEGS = 13;
var EXPECT_BONUS = 0.8;
var TOP_MIN_PIVOTS = 4;
var PT2 = (p) => ({ i: p.i, price: p.price, time: p.time });
var isStruct = (n) => n.kind === "motive" || n.kind === "corrective";
function nodeBuilder(c, kMin, roleH, roleL) {
  const floor = rungPct(kMin) * 0.999;
  const basePct = rungPct(kMin);
  const addRole = (p) => (p.type === "H" ? roleH : roleL).add(p.i);
  const toPivot = (p, prev, confirmed = true) => ({ i: p.i, price: p.price, time: String(p.time ?? c[p.i].time), type: p.price >= prev.price ? "H" : "L", confirmed, ci: null });
  function innerPts(a, b, pct3) {
    const pts3 = innerPivots(c, PT2(a), PT2(b), pct3);
    const out = [a];
    for (let k = 1; k < pts3.length - 1; k++) out.push(toPivot(pts3[k], out[out.length - 1]));
    out.push(b);
    return out;
  }
  function edgePts(a, pct3) {
    const zz = zigzag(c.slice(a.i), { pct: pct3 });
    const out = [a];
    for (const z of zz) {
      if (z.i === 0) continue;
      const p = { i: z.i + a.i, price: z.price, time: String(z.time), type: z.type, confirmed: z.confirmed, ci: null };
      const last = out[out.length - 1];
      if (p.type === last.type) {
        if (last === a) continue;
        if (p.type === "H" ? p.price >= last.price : p.price <= last.price) out[out.length - 1] = p;
        continue;
      }
      out.push(p);
    }
    if (out.length === 1) {
      let j = a.i;
      for (let i = a.i + 1; i < c.length; i++) if (a.type === "H" ? c[i].low < c[j].low || j === a.i : c[i].high > c[j].high || j === a.i) j = i;
      if (j === a.i) return out;
      out.push({ i: j, price: a.type === "H" ? c[j].low : c[j].high, time: String(c[j].time), type: a.type === "H" ? "L" : "H", confirmed: false, ci: null });
    }
    return out;
  }
  function leaf(a, b, level) {
    const sig = innerPivots(c, PT2(a), PT2(b), basePct * 0.45).length - 1;
    const bottom = {
      level: 0,
      kind: "leg",
      pattern: null,
      complete: b.confirmed,
      provisional: !b.confirmed,
      dir: b.price >= a.price ? 1 : -1,
      start: a,
      end: b,
      children: [],
      childLabels: [],
      sig,
      score: 0,
      fit: null
    };
    let n = bottom;
    for (let l = 1; l <= level; l++) n = { ...bottom, level: l, children: [n] };
    return n;
  }
  const looseNode = (a, children, level) => {
    const b = children[children.length - 1].end;
    return {
      level,
      kind: "leg",
      pattern: null,
      complete: b.confirmed,
      provisional: !b.confirmed,
      dir: b.price >= a.price ? 1 : -1,
      start: a,
      end: b,
      children,
      childLabels: [],
      sig: children.length,
      score: 0,
      fit: null
    };
  };
  function finePts(a, b, pct3) {
    let pick = null;
    for (let q = pct3 * SWEEP_START; q >= floor; q *= SWEEP_STEP) {
      const pts3 = b == null ? edgePts(a, q) : innerPts(a, b, q);
      if (pts3.length - 1 > MAX_FINE_LEGS) break;
      pick = pts3;
    }
    return pick ?? (b == null ? edgePts(a, Math.max(floor, pct3 * SWEEP_START)) : [a, b]);
  }
  function bestSplit(F, level, edge, expect) {
    const a = F[0], end = F[F.length - 1], inner = F.slice(1, -1);
    const sizes = edge ? [0, 1, 2, 3, 4] : [2, 4];
    let best = null;
    const pick = [];
    const evalPick = () => {
      const pts3 = [a, ...pick, end];
      if (pts3.length === 2) return;
      const legs = pts3.slice(1).map((p, k) => leaf(pts3[k], p, 0));
      for (const cd of wholeSpanCandidates(c, legs, level, edge)) {
        const sc = cd.score + (expect && cd.kind === expect ? EXPECT_BONUS : 0);
        if (!best || sc > best.score) best = { pts: pts3, node: cd, score: sc };
      }
    };
    const rec = (from, need, lastType) => {
      if (need === 0) {
        if (end.type !== lastType) evalPick();
        return;
      }
      for (let k = from; k <= inner.length - need; k++) {
        if (inner[k].type === lastType) continue;
        pick.push(inner[k]);
        rec(k + 1, need - 1, inner[k].type);
        pick.pop();
      }
    };
    for (const n of sizes) if (n <= inner.length) rec(0, n, a.type);
    return best;
  }
  const expectChild = (parent, k) => {
    const p = parent.pattern;
    if (parent.kind === "motive") return p === "ED" ? "corrective" : k % 2 === 0 ? "motive" : "corrective";
    if (p === "ZZ" || p === "DZ") return k === 1 ? "corrective" : "motive";
    if (p === "FL" || p === "EX-FL" || p === "RFL") return k === 2 ? "motive" : "corrective";
    if (p === "TR" || p === "RTR" || p === "ETR") return "corrective";
    return null;
  };
  function build(a, b, level, pct3, prevKind, expect = null) {
    const edge = b == null;
    const F = level === 0 || pct3 * SWEEP_START < floor ? null : finePts(a, b, pct3);
    if (!F || F.length < 2) {
      const end = b ?? edgePts(a, Math.max(floor, pct3))[1] ?? a;
      return leaf(a, end, level);
    }
    const split = bestSplit(F, level, edge, expect);
    if (!split) {
      if (!edge) return leaf(a, b, level);
      const end = F[F.length - 1];
      const child = build(a, null, level - 1, pct3 * 0.5, null, null);
      const corr = prevKind === "motive";
      const n3 = makeNode(level, corr ? "corrective" : "motive", corr ? "ZZ" : "IM", [child], false, 0, null);
      labelNode(n3);
      return n3;
    }
    const pts3 = split.pts;
    pts3.forEach(addRole);
    const shape = split.node;
    const children = [];
    for (let k = 1; k < pts3.length; k++) {
      const last = k === pts3.length - 1;
      const prev = children[children.length - 1];
      children.push(build(pts3[k - 1], edge && last ? null : pts3[k], level - 1, pct3 * 0.5, prev ? prev.kind : null, expectChild(shape, k - 1)));
    }
    const cands = wholeSpanCandidates(c, children, level, edge);
    const n = cands.find((x) => x.pattern === shape.pattern && x.kind === shape.kind) ?? cands.sort((x, y) => y.score - x.score)[0];
    if (!n) return looseNode(a, children, level);
    labelNode(n);
    return n;
  }
  return { build, edgePts, innerPts, leaf, addRole, expectChild };
}
function assembleTree(top, topLevel, alternates, c, kMin, kTop, basePct, version) {
  const levels = Array.from({ length: topLevel + 1 }, () => []);
  const walk = (n) => {
    levels[n.level].push(n);
    n.children.forEach(walk);
  };
  top.forEach(walk);
  const lv = levels;
  const leaves = lv[0];
  const pivots2 = leaves.length ? [leaves[0].start, ...leaves.map((n) => n.end)] : [];
  const position = lv.slice(1).map((l) => l[l.length - 1]).reverse();
  return { version, basePct, pivots: pivots2, levels: lv, position, alternates, dualLabel: null, asOf: String(c[c.length - 1].time), barCount: c.length, kMin, kTop };
}
function buildScaleTree(candles, opts = {}) {
  if (candles.length < 60) return null;
  const base = stickyBasePct(candles);
  const start = opts.windowStart ?? findAnchor(candles, base) ?? Math.max(0, candles.length - 500);
  const c = candles.slice(start);
  if (c.length < 20) return null;
  const kMin = opts.kMin ?? rungOf(base);
  let kTop = -1;
  let P2 = [];
  for (let k = RUNG_MAX; k > kMin; k--) {
    const zz = zigzag(c, { pct: rungPct(k) });
    if (zz.length >= TOP_MIN_PIVOTS) {
      kTop = k;
      P2 = zz;
      break;
    }
  }
  if (kTop < 0) return null;
  const roleH = /* @__PURE__ */ new Set(), roleL = /* @__PURE__ */ new Set();
  for (const p of zigzag(c, { pct: rungPct(kMin) })) (p.type === "H" ? roleH : roleL).add(p.i);
  return withParseContext({ roleH, roleL, strictMotive: true, edgeStart: true, extra: opts.extra ?? null }, () => {
    const B = nodeBuilder(c, kMin, roleH, roleL);
    const piv = P2.map((p) => ({ i: p.i, price: p.price, time: String(p.time), type: p.type, confirmed: p.confirmed, ci: p.ci }));
    piv.forEach(B.addRole);
    const L = kTop - kMin;
    const last = piv[piv.length - 1];
    let counter = last.price;
    for (let i = last.i + 1; i < c.length; i++) counter = last.type === "H" ? Math.min(counter, c[i].low) : Math.max(counter, c[i].high);
    const hasTail = Math.abs(counter / last.price - 1) >= rungPct(kTop) * 0.5;
    const ends = piv.slice(1).map((p, k) => k === piv.length - 2 && !hasTail ? null : { ...p, confirmed: true });
    const starts = piv.slice(0, -1);
    if (hasTail) {
      starts.push({ ...last, confirmed: true });
      ends.push(null);
    }
    const buildLegs = (expect2) => {
      const legs2 = [];
      for (let k = 0; k < starts.length; k++) legs2.push(B.build(starts[k], ends[k], L, rungPct(kTop), legs2[legs2.length - 1]?.kind ?? null, expect2[k] ?? null));
      return legs2;
    };
    let legs = buildLegs([]);
    const first = parseNodes(c, legs, L + 1, true)[0]?.nodes ?? [];
    const expect = [];
    for (const n of first) n.children.forEach((_, k) => expect.push(isStruct(n) ? B.expectChild(n, k) : null));
    legs = buildLegs(expect);
    const paths = parseNodes(c, legs, L + 1, true);
    const topNodes = paths[0]?.nodes ?? [];
    const hasStruct = topNodes.some(isStruct);
    topNodes.forEach(labelNode);
    const alternates = [];
    const alt = paths[1]?.nodes[paths[1].nodes.length - 1];
    if (hasStruct && alt && isStruct(alt)) {
      labelNode(alt);
      alternates.push({ level: L + 1, node: alt });
    }
    return assembleTree(hasStruct ? topNodes : legs, hasStruct ? L + 1 : L, alternates, c, kMin, kTop, rungPct(kMin), opts.version ?? WAVE_TREE_V41_VERSION);
  });
}

// src/lib/quant-core/elliott/v4/jointParse.ts
var isStruct2 = (n) => n.kind === "motive" || n.kind === "corrective";
function weeklyFromDaily(daily) {
  const weekly = [], ranges = [];
  let key = "";
  daily.forEach((b, i) => {
    const d = /* @__PURE__ */ new Date(`${String(b.time).slice(0, 10)}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
    const k = d.toISOString().slice(0, 10);
    if (k !== key) {
      weekly.push({ ...b });
      ranges.push([i, i]);
      key = k;
      return;
    }
    const w = weekly[weekly.length - 1];
    w.time = b.time;
    w.high = Math.max(w.high, b.high);
    w.low = Math.min(w.low, b.low);
    w.close = b.close;
    w.volume = (w.volume ?? 0) + (b.volume ?? 0);
    ranges[ranges.length - 1][1] = i;
  });
  return { weekly, ranges };
}
function buildJoint(daily, opts = {}) {
  const none = { weekly: null, daily: null, dailyOnly: null };
  const { weekly: wc, ranges } = weeklyFromDaily(daily);
  const weekly = buildScaleTree(wc, { extra: opts.extra, version: opts.version });
  if (!weekly || !weekly.levels[0]?.length) return { ...none, weekly };
  const wStart = wc.length - weekly.barCount;
  const toAbs = (p) => {
    const [s2, e] = ranges[wStart + p.i];
    let best = s2;
    for (let i = s2; i <= e; i++) if (p.type === "H" ? daily[i].high > daily[best].high : daily[i].low < daily[best].low) best = i;
    return best;
  };
  const dStart = toAbs(weekly.levels[0][0].start);
  const c = daily.slice(dStart);
  if (c.length < 20) return { ...none, weekly };
  const map = (p) => {
    const i = toAbs(p) - dStart;
    return { i, price: p.type === "H" ? c[i].high : c[i].low, time: String(c[i].time), type: p.type, confirmed: p.confirmed, ci: null };
  };
  const kMinD = Math.min(weekly.kMin, rungOf(stickyBasePct(daily)));
  const off = weekly.kMin - kMinD;
  const roleH = /* @__PURE__ */ new Set(), roleL = /* @__PURE__ */ new Set();
  for (const p of zigzag(c, { pct: rungPct(kMinD) })) (p.type === "H" ? roleH : roleL).add(p.i);
  const lastLeaf = weekly.levels[0][weekly.levels[0].length - 1];
  return withParseContext({ roleH, roleL, strictMotive: true, edgeStart: true, extra: opts.extra ?? null }, () => {
    const B = nodeBuilder(c, kMinD, roleH, roleL);
    const memo = /* @__PURE__ */ new Map();
    let prevLeafKind = null;
    const conv = (n, expect) => {
      const hit = memo.get(n);
      if (hit) return hit;
      let out;
      if (n.level === 0) {
        const a = map(n.start);
        B.addRole(a);
        const edge = n === lastLeaf;
        const b = edge ? null : map(n.end);
        if (b) B.addRole(b);
        out = off > 0 && (edge || b.i > a.i) ? B.build(a, b, off, rungPct(weekly.kMin), prevLeafKind, expect) : { ...n, start: a, end: b ?? map(n.end), children: [] };
        prevLeafKind = out.kind;
      } else {
        const children = n.children.map((ch, k) => conv(ch, isStruct2(n) ? B.expectChild(n, k) : n.children.length === 1 ? expect : null));
        const start = children[0]?.start ?? map(n.start), end = children[children.length - 1]?.end ?? map(n.end);
        out = { ...n, level: n.level + off, start, end, children, dir: end.price >= start.price ? 1 : -1 };
      }
      memo.set(n, out);
      return out;
    };
    const topLevel = weekly.levels.length - 1;
    const top = weekly.levels[topLevel].map((n) => conv(n, null));
    const alternates = weekly.alternates.map((a) => ({ level: a.level + off, node: conv(a.node, null) }));
    const full = assembleTree(top, topLevel + off, alternates, c, kMinD, weekly.kTop, rungPct(kMinD), opts.version ?? WAVE_TREE_V41_VERSION);
    const dl = full.levels.slice(0, off + 1);
    const dailyOnly = off > 0 ? { ...full, levels: dl, position: dl.slice(1).map((l) => l[l.length - 1]).reverse(), alternates: [], dualLabel: null } : null;
    return { weekly, daily: full, dailyOnly };
  });
}

// src/lib/quant-core/elliott/v4/engineV42.ts
var WAVE_TREE_V42_VERSION = "ew-v4.2";
var GUIDE_LAMBDA = 0.5;
var buildJointV42 = (daily, lambda = GUIDE_LAMBDA) => buildJoint(daily, { extra: guidelineScorer(GUIDE_WEIGHTS_V1, lambda), version: WAVE_TREE_V42_VERSION });

// src/lib/quant-core/elliott/v4/panelModel.ts
var DEGREE_VI = {
  supercycle: "Supercycle",
  cycle: "Cycle",
  primary: "Primary",
  intermediate: "Intermediate",
  minor: "Minor",
  minute: "Minute",
  minuette: "Minuette"
};
var isStruct3 = (n) => n.kind === "motive" || n.kind === "corrective";
var ROMAN = { i: "1", ii: "2", iii: "3", iv: "4", v: "5" };
function tokenOf(label) {
  const s2 = label.replace(/[^0-9A-Za-z]/g, "");
  if (!s2) return null;
  if (/^[0-5]$/.test(s2)) return s2;
  if (ROMAN[s2]) return ROMAN[s2];
  const u = s2.toUpperCase();
  return /^[A-EWXY]$/.test(u) ? u : null;
}
var pts2 = (n) => [n.children[0].start, ...n.children.map((ch) => ch.end)];
var side = (d) => d > 0 ? "below" : "above";
function invalidationOf(n) {
  if (!isStruct3(n) || !n.children.length) return null;
  const P2 = pts2(n), k = n.children.length - 1, d = n.children[0].dir;
  const lb = n.childLabels;
  if (n.kind === "motive") {
    const diag = n.pattern === "LD" || n.pattern === "ED";
    if (k <= 1) return { price: P2[0].price, side: side(d), text: `s\xF3ng 2 kh\xF4ng v\u01B0\u1EE3t g\u1ED1c s\xF3ng 1` };
    if (k === 2) return { price: P2[2].price, side: side(d), text: `s\xF3ng 3 kh\xF4ng v\u1EC1 qu\xE1 \u0111i\u1EC3m k\u1EBFt th\xFAc s\xF3ng 2` };
    if (k === 3) return diag ? { price: P2[2].price, side: side(d), text: `s\xF3ng 4 (n\xEAm) kh\xF4ng v\u01B0\u1EE3t \u0111i\u1EC3m k\u1EBFt th\xFAc s\xF3ng 2` } : { price: P2[1].price, side: side(d), text: `s\xF3ng 4 kh\xF4ng l\u1EA5n v\xF9ng gi\xE1 s\xF3ng 1` };
    return { price: P2[4].price, side: side(d), text: `s\xF3ng 5 kh\xF4ng v\u1EC1 qu\xE1 \u0111i\u1EC3m k\u1EBFt th\xFAc s\xF3ng 4` };
  }
  if (n.pattern === "ETR" && k >= 1 || n.pattern === "RTR" && k <= 1) return null;
  const tri = n.pattern === "TR" || n.pattern === "RTR" || n.pattern === "ETR";
  if (tri && k >= 3) {
    const cd = n.children[k].dir;
    return { price: P2[k - 1].price, side: cd > 0 ? "above" : "below", text: `s\xF3ng ${lb[k] ?? ""} (tam gi\xE1c) kh\xF4ng v\u01B0\u1EE3t \u0111i\u1EC3m k\u1EBFt th\xFAc s\xF3ng ${lb[k - 2] ?? ""}` };
  }
  if (k <= 1) {
    if (n.pattern === "FL" || n.pattern === "EX-FL" || n.pattern === "RFL") {
      const a = Math.abs(P2[1].price - P2[0].price);
      return { price: P2[1].price - d * a * DW_FIB.flatB.expandedMax, side: side(d), text: `s\xF3ng B (flat) kh\xF4ng v\u01B0\u1EE3t 138,2% s\xF3ng A` };
    }
    return { price: P2[0].price, side: side(d), text: `s\xF3ng B kh\xF4ng v\u01B0\u1EE3t g\u1ED1c s\xF3ng A` };
  }
  return { price: P2[2].price, side: side(d), text: `s\xF3ng C kh\xF4ng v\u1EC1 qu\xE1 \u0111i\u1EC3m k\u1EBFt th\xFAc s\xF3ng B` };
}
function targetsOf(n) {
  if (!isStruct3(n) || !n.children.length) return [];
  const P2 = pts2(n), k = n.children.length - 1, d = n.children[0].dir;
  const L = (a, b) => Math.abs(P2[b].price - P2[a].price);
  const pct3 = (r3) => `${(r3 * 100).toFixed(1).replace(".", ",").replace(",0", "")}%`;
  if (n.kind === "motive") {
    if (k === 1) return DW_FIB.zzB.typical.map((r3) => ({ price: P2[1].price - d * r3 * L(0, 1), label: `s\xF3ng 2 = ${pct3(r3)} s\xF3ng 1` }));
    if (k === 2) return DW_FIB.w3.slice(0, 2).map((r3) => ({ price: P2[2].price + d * r3 * L(0, 1), label: `s\xF3ng 3 = ${pct3(r3)} s\xF3ng 1` }));
    if (k === 3) return DW_FIB.w4.map((r3) => ({ price: P2[3].price - d * r3 * L(2, 3), label: `s\xF3ng 4 = ${pct3(r3)} s\xF3ng 3` }));
    if (k === 4) return [{ price: P2[4].price + d * L(0, 1), label: "s\xF3ng 5 = s\xF3ng 1" }, { price: P2[4].price + d * 0.618 * L(0, 3), label: "s\xF3ng 5 = 61,8% s\xF3ng 0\u21923" }];
    return [];
  }
  if (k === 1) {
    const flat = n.pattern === "FL" || n.pattern === "EX-FL" || n.pattern === "RFL";
    return (flat ? [DW_FIB.flatB.min, 1] : DW_FIB.zzB.typical).map((r3) => ({ price: P2[1].price - d * r3 * L(0, 1), label: `s\xF3ng B = ${pct3(r3)} s\xF3ng A` }));
  }
  if (k === 2) return DW_FIB.c.map((r3) => ({ price: P2[2].price + d * r3 * L(0, 1), label: `s\xF3ng C = ${pct3(r3)} s\xF3ng A` }));
  return [];
}
var degreeAt = (t, level) => degreeOfRung(t.kMin + level);
var arrow = (d) => d > 0 ? "\u2191" : "\u2193";
function rowOf(t, n, off) {
  const deg = degreeAt(t, n.level), childDeg = degreeAt(t, n.level - 1);
  const k = n.children.length - 1;
  const tok = k >= 0 ? tokenOf(n.childLabels[k] ?? "") : null;
  const last = n.children[k];
  return {
    level: n.level,
    frame: n.level > off ? "Tu\u1EA7n" : "Ng\xE0y",
    degree: deg,
    node: n,
    title: `${n.pattern ? PATTERN_NAME2[n.pattern] : n.kind === "motive" ? "S\xF3ng \u0111\u1EA9y" : "S\xF3ng \u0111i\u1EC1u ch\u1EC9nh"} ${arrow(n.children[0]?.dir ?? n.dir)}`,
    current: tok && last ? { degree: childDeg, token: tok, text: `${DEGREE_VI[childDeg]} ${degreeNotation(childDeg, tok)}`, dir: last.dir } : null,
    invalidation: invalidationOf(n),
    targets: targetsOf(n)
  };
}
var cardText = (r3) => `${DEGREE_VI[r3.degree]} \xB7 ${r3.title}${r3.current ? ` \xB7 \u0111ang ${r3.current.text} ${arrow(r3.current.dir)}` : ""}`;
function relativeWeights(scores) {
  const pos = scores.map((s2) => Math.max(0, s2));
  const sum = pos.reduce((a, b) => a + b, 0);
  return sum > 0 ? pos.map((s2) => s2 / sum) : scores.map(() => 1 / scores.length);
}
function buildV4Model(daily) {
  if (daily.length < 120) return null;
  const j = buildJointV42(daily);
  const t = j.daily;
  if (!t || !j.weekly || !t.levels[0]?.length) return null;
  const off = j.weekly.kMin - t.kMin;
  const rows = t.position.filter((n) => n.level >= 1 && isStruct3(n) && n.children.length).map((n) => rowOf(t, n, off));
  const close = daily[daily.length - 1].close;
  for (const r3 of rows) r3.targets = r3.targets.filter((x) => r3.current && (x.price - close) * r3.current.dir > 0);
  const cards = [];
  if (rows[0]) {
    const alts = t.alternates.filter((a) => a.level === rows[0].level && isStruct3(a.node)).slice(0, 2);
    const w = relativeWeights([rows[0].node.score, ...alts.map((a) => a.node.score)]);
    cards.push({ id: "primary", weight: w[0], text: cardText(rows[0]), invalidation: rows[0].invalidation });
    alts.forEach((a, i) => {
      const r3 = rowOf(t, a.node, off);
      cards.push({ id: i ? "alt2" : "alt1", weight: w[i + 1], text: cardText(r3), invalidation: r3.invalidation });
    });
  }
  const wLeaf = t.levels[off]?.[t.levels[off].length - 1];
  const nested = !!wLeaf && t.levels.slice(0, off).every((l) => {
    const x = l[l.length - 1];
    return !x || x.start.i >= wLeaf.start.i;
  });
  let guide = null;
  let best = null;
  for (let lv = t.levels.length - 1; lv >= 1; lv--) for (const n of t.levels[lv]) {
    if (!isStruct3(n) || !n.complete || n.children.length < 3) continue;
    if (!best || n.end.i > best.end.i) best = n;
  }
  if (best) {
    const items = guidelineDetails(daily.slice(daily.length - t.barCount), best);
    if (items.length) {
      const deg = degreeAt(t, best.level);
      guide = {
        title: `${DEGREE_VI[deg]} \xB7 ${best.pattern ? PATTERN_NAME2[best.pattern] : best.kind} ${String(best.start.time).slice(0, 10)} \u2192 ${String(best.end.time).slice(0, 10)}`,
        items,
        ok: items.filter((x) => x.value > 0).length,
        total: items.filter((x) => x.value !== 0).length
      };
    }
  }
  const labels = [];
  for (let lv = 1; lv < t.levels.length; lv++) for (const n of t.levels[lv]) {
    if (!isStruct3(n)) continue;
    const deg = degreeAt(t, lv - 1);
    n.children.forEach((ch, k) => {
      const tok = tokenOf(n.childLabels[k] ?? "");
      if (tok) labels.push({ time: String(ch.end.time).slice(0, 10), price: ch.end.price, type: ch.end.type, degree: deg, level: lv - 1, token: tok, text: degreeNotation(deg, tok) });
    });
  }
  return { version: WAVE_TREE_V42_VERSION, asOf: String(t.asOf).slice(0, 10), startDate: String(t.levels[0][0].start.time).slice(0, 10), barCount: t.barCount, rows, cards, nested, guide, labels };
}

// src/lib/quant-core/elliott/v4/liveLedger.ts
var V4_LEDGER_VERSION = "ew-v4-ledger-1";
var EW6_PREREG = { minClosed: 60, minHitRate: 0.751, note: "\u0110\u1EA1t MT1 tr\u01B0\u1EDBc v\xF4 hi\u1EC7u; n\u1EBFn c\xF9ng phi\xEAn ch\u1EA1m c\u1EA3 hai t\xEDnh l\xE0 v\xF4 hi\u1EC7u." };
function v4Snapshot(symbol, m, close) {
  return {
    symbol,
    asOf: m.asOf,
    version: m.version,
    close,
    rows: m.rows.map((r3) => {
      const last = r3.node.children[r3.node.children.length - 1];
      return {
        level: r3.level,
        degree: r3.degree,
        frame: r3.frame,
        token: r3.current?.token ?? null,
        text: r3.current?.text ?? null,
        dir: r3.current?.dir ?? null,
        start: String(last?.start.time ?? r3.node.start.time).slice(0, 10),
        startPrice: last?.start.price ?? r3.node.start.price,
        invalidation: r3.invalidation?.price ?? null,
        target1: r3.targets[0]?.price ?? null
      };
    }),
    cards: m.cards.map((c) => ({ id: c.id, weight: Math.round(c.weight * 1e3) / 1e3, text: c.text })),
    guide: m.guide ? { ok: m.guide.ok, total: m.guide.total } : null,
    nested: m.nested
  };
}
function snapshotFromDaily(symbol, daily) {
  const m = buildV4Model(daily);
  return m ? v4Snapshot(symbol, m, daily[daily.length - 1].close) : null;
}
var NEXT = { "1": "2", "2": "3", "3": "4", "4": "5", A: "B", B: "C", C: "D", D: "E", W: "X", X: "Y" };
function liveStability(snaps) {
  const s2 = [...snaps].sort((a, b) => a.asOf < b.asOf ? -1 : 1);
  let flips = 0, pairs = 0;
  for (let k = 1; k < s2.length; k++) {
    if (s2[k].asOf === s2[k - 1].asOf) continue;
    pairs++;
    for (const a of s2[k - 1].rows.filter((r3) => r3.frame === "Tu\u1EA7n")) {
      const b = s2[k].rows.find((r3) => r3.degree === a.degree);
      if (!b) {
        flips++;
        continue;
      }
      if (b.start === a.start) {
        if (b.token !== a.token) flips++;
        continue;
      }
      const natural = a.token && NEXT[a.token] === b.token || b.start > a.start;
      if (!natural) flips++;
    }
  }
  return { pairs, flips, per20: pairs ? Math.round(flips / pairs * 20 * 1e3) / 1e3 : null };
}
function scenarioOf(s2) {
  const r3 = [...s2.rows].reverse().find((x) => x.frame === "Tu\u1EA7n" && x.token && x.dir && x.target1 != null && (x.invalidation != null || x.startPrice != null));
  if (!r3) return null;
  const up = r3.dir > 0;
  const opposite2 = (p) => p != null && (up ? p < s2.close : p > s2.close);
  const stop = opposite2(r3.invalidation) ? r3.invalidation : opposite2(r3.startPrice) ? r3.startPrice : null;
  if (stop == null || !(up ? r3.target1 > s2.close : r3.target1 < s2.close)) return null;
  return {
    id: `${s2.symbol}|${V4_LEDGER_VERSION}|${r3.degree}|${r3.start}|${r3.token}`,
    symbol: s2.symbol,
    loggedAt: s2.asOf,
    degree: r3.degree,
    token: r3.token,
    text: r3.text ?? "",
    dir: r3.dir,
    start: r3.start,
    entry: s2.close,
    target1: r3.target1,
    invalidation: stop
  };
}
var ADJ_TOLERANCE = 2e-3;
function basisFactor(sc, bars) {
  let ref;
  for (const b of bars) {
    if (b.date > sc.loggedAt) break;
    ref = b.close;
  }
  if (!(ref != null && Number.isFinite(ref) && ref > 0 && sc.entry > 0)) return 1;
  const k = ref / sc.entry;
  return Math.abs(k - 1) < ADJ_TOLERANCE ? 1 : k;
}
function outcomeOf(sc, bars) {
  const k = basisFactor(sc, bars);
  const target = sc.target1 * k, stop = sc.invalidation * k;
  const tag = k === 1 ? {} : { adj: Math.round(k * 1e6) / 1e6 };
  for (const b of bars) {
    if (b.date <= sc.loggedAt) continue;
    const hitT = sc.dir > 0 ? b.high >= target : b.low <= target;
    const hitI = sc.dir > 0 ? b.low <= stop : b.high >= stop;
    if (hitI) return { outcome: "miss", at: b.date, ...tag };
    if (hitT) return { outcome: "hit", at: b.date, ...tag };
  }
  return { outcome: null, at: null, ...tag };
}
function scoreV4Ledger(rows) {
  const closed = rows.filter((r3) => r3.outcome === "hit" || r3.outcome === "miss");
  const hits = closed.filter((r3) => r3.outcome === "hit").length;
  const hitRate = closed.length ? hits / closed.length : null;
  const verdict = closed.length < EW6_PREREG.minClosed ? "ch\u01B0a \u0111\u1EE7 m\u1EABu" : hitRate >= EW6_PREREG.minHitRate ? "\u0110\u1EA0T" : "KH\xD4NG \u0110\u1EA0T";
  return { total: rows.length, closed: closed.length, hits, hitRate, verdict, prereg: EW6_PREREG };
}

// src/lib/quant-core/elliott/v5/types.ts
var ELLIOTT_V5_VERSION = "ew-v5.0";

// src/lib/quant-core/elliott/v5/structure.ts
var day = (t) => String(t).slice(0, 10);
var pt = (p) => ({ time: day(p.time), price: p.price });
var isStructNode = (n) => n.kind === "motive" || n.kind === "corrective";
function toStruct(n, degreeOf, label = "") {
  const kids = n.kind === "motive" || n.kind === "corrective" ? n.children : [];
  return {
    level: n.level,
    degree: degreeOf(n.level),
    kind: n.kind === "orphan" ? "leg" : n.kind,
    pattern: n.pattern,
    label,
    token: tokenOf(label),
    dir: n.dir,
    start: pt(n.start),
    end: pt(n.end),
    complete: n.complete,
    ...n.provisional || n.end.confirmed === false ? { provisional: true } : {},
    children: kids.map((c, k) => toStruct(c, degreeOf, n.childLabels[k] ?? ""))
  };
}
var degreeFn = (kMin) => (level) => degreeOfRung(kMin + level);
function toWaveNode(s2) {
  const piv = (p, type) => ({ i: -1, price: p.price, time: p.time, type, confirmed: true, ci: null });
  const endType = s2.dir > 0 ? "H" : "L", startType = s2.dir > 0 ? "L" : "H";
  const children = s2.children.map(toWaveNode);
  return {
    level: s2.level,
    kind: s2.kind,
    pattern: s2.pattern,
    complete: s2.complete,
    provisional: false,
    dir: s2.dir,
    start: piv(s2.start, startType),
    end: piv(s2.end, endType),
    children,
    childLabels: s2.children.map((c) => c.label),
    sig: s2.kind === "motive" ? 5 : s2.kind === "corrective" ? 3 : 1,
    score: 0,
    fit: null
  };
}
var pointsOf = (s2) => s2.children.length ? [s2.children[0].start, ...s2.children.map((c) => c.end)] : [s2.start, s2.end];
var lenOf = (a, b) => Math.abs(b.price - a.price);
function positionPath(root) {
  const out = [];
  let cur = root;
  while (cur && isStructNode(cur)) {
    out.push(cur);
    cur = cur.children[cur.children.length - 1];
  }
  return out;
}
function lastTime(root) {
  let t = root.end.time;
  const walk = (n) => {
    if (n.end.time > t) t = n.end.time;
    n.children.forEach(walk);
  };
  walk(root);
  return t;
}

// src/lib/quant-core/elliott/v5/bandsV1.ts
var BANDS_V1_HASH = "8b2e740aa543d033";
var BANDS_V1 = {
  "W2/W1": {
    "kind": "W2/W1",
    "n": 979,
    "p10": 0.297,
    "p25": 0.419,
    "p50": 0.571,
    "p75": 0.75,
    "p90": 0.869,
    "nTest": 933,
    "coverage": 0.471,
    "coverage1090": 0.763,
    "book": 0.618,
    "page": "tr. 41"
  },
  "W3/W1": {
    "kind": "W3/W1",
    "n": 979,
    "p10": 1,
    "p25": 1.379,
    "p50": 1.742,
    "p75": 2.591,
    "p90": 3.479,
    "nTest": 933,
    "coverage": 0.494,
    "coverage1090": 0.785,
    "book": 1.618,
    "page": "tr. 41"
  },
  "W4/W3": {
    "kind": "W4/W3",
    "n": 979,
    "p10": 0.2,
    "p25": 0.263,
    "p50": 0.342,
    "p75": 0.444,
    "p90": 0.541,
    "nTest": 933,
    "coverage": 0.496,
    "coverage1090": 0.794,
    "book": 0.382,
    "page": "tr. 42"
  },
  "W5/W1": {
    "kind": "W5/W1",
    "n": 979,
    "p10": 0.463,
    "p25": 0.722,
    "p50": 1.2,
    "p75": 2,
    "p90": 3.209,
    "nTest": 933,
    "coverage": 0.488,
    "coverage1090": 0.792,
    "book": 1,
    "page": "tr. 42"
  },
  "B/A": {
    "kind": "B/A",
    "n": 1948,
    "p10": 0.288,
    "p25": 0.391,
    "p50": 0.541,
    "p75": 0.712,
    "p90": 0.817,
    "nTest": 1809,
    "coverage": 0.534,
    "coverage1090": 0.789,
    "book": 0.618,
    "page": "tr. 42"
  },
  "C/A": {
    "kind": "C/A",
    "n": 2088,
    "p10": 0.543,
    "p25": 0.769,
    "p50": 1.072,
    "p75": 1.555,
    "p90": 2.281,
    "nTest": 1927,
    "coverage": 0.519,
    "coverage1090": 0.811,
    "book": 1,
    "page": "tr. 42"
  }
};

// src/lib/quant-core/elliott/v5/bands.ts
function empiricalBands(kind) {
  return BANDS_V1[kind] ?? null;
}

// src/lib/quant-core/elliott/v5/rules.ts
var TRI = /* @__PURE__ */ new Set(["TR", "RTR", "ETR", "T3"]);
function hardInvalidation(count) {
  const lv = invalidationOf(toWaveNode(count.structure));
  return lv ? { price: lv.price, side: lv.side, text: lv.text } : null;
}
var MOTIVE_TOK = ["1", "2", "3", "4", "5"];
var CORR_TOK = ["A", "B", "C", "D", "E"];
function waveSpec(s2, index, running = false) {
  const pts3 = pointsOf(s2);
  if (!s2.children.length || index < 2 || index > pts3.length) return null;
  const d = s2.children[0].dir, odd = index % 2 === 1;
  const dir = odd ? d : -d, from = pts3[index - 1];
  const L = (a, b) => lenOf(pts3[a], pts3[b]);
  if (s2.kind === "motive") {
    if (index > 5) return null;
    const ref = index === 4 ? L(2, 3) : L(0, 1);
    const kind2 = ["", "", "W2/W1", "W3/W1", "W4/W3", "W5/W1"][index];
    return { index, token: MOTIVE_TOK[index - 1], kind: kind2, from, refLen: ref, dir, running };
  }
  if (s2.kind !== "corrective") return null;
  if (s2.pattern && TRI.has(s2.pattern)) {
    if (index > 5) return null;
    return { index, token: CORR_TOK[index - 1], kind: null, from, refLen: L(index - 2, index - 1), dir, running };
  }
  if (index > 3) return null;
  const kind = index === 3 ? "C/A" : s2.pattern === "ZZ" || s2.pattern === "DZ" || s2.pattern == null ? "B/A" : null;
  return { index, token: CORR_TOK[index - 1], kind, from, refLen: L(0, 1), dir, running };
}
function nextWaveSpec(s2) {
  const k = s2.children.length;
  if (!k) return null;
  const last = s2.children[k - 1];
  return !last.complete && k >= 2 ? waveSpec(s2, k, true) : waveSpec(s2, k + 1, false);
}

// src/lib/quant-core/elliott/v5/library.ts
var LIBRARY_MAX = 20;
var day2 = (t) => String(t).slice(0, 10);
var arrow2 = (d) => d > 0 ? "\u2191" : "\u2193";
var fmt6 = fmtPrice;
function countTitle(s2) {
  const name = s2.pattern ? PATTERN_NAME2[s2.pattern] : s2.kind === "motive" ? "S\xF3ng \u0111\u1EA9y" : "S\xF3ng \u0111i\u1EC1u ch\u1EC9nh";
  return `${name} ${arrow2(s2.children[0]?.dir ?? s2.dir)} \xB7 ${DEGREE_VI[s2.degree]}`;
}
var engineCountId = (symbol, s2) => `${symbol}|eng|${s2.degree}|${s2.pattern ?? s2.kind}|${s2.start.time}`;
function engineCounts(t, symbol) {
  if (!t) return [];
  const deg = degreeFn(t.kMin);
  const top = t.position.filter((n) => n.level >= 1 && (n.kind === "motive" || n.kind === "corrective") && n.children.length);
  if (!top.length) return [];
  const root = top[0];
  const alts = t.alternates.filter((a) => a.level === root.level && (a.node.kind === "motive" || a.node.kind === "corrective") && a.node.children.length).slice(0, 2).map((a) => a.node);
  const nodes2 = [root, ...alts];
  const asOf = day2(t.asOf);
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  nodes2.forEach((n, k) => {
    const s2 = toStruct(n, deg);
    const id = engineCountId(symbol, s2);
    if (seen.has(id)) return;
    seen.add(id);
    const c = {
      id,
      symbol,
      frame: "D",
      source: "engine",
      title: countTitle(s2),
      rootDegree: s2.degree,
      structure: s2,
      createdAt: asOf,
      keptAt: asOf,
      status: "developing",
      rank: k + 1,
      pinned: false,
      hardInvalidation: null,
      projections: []
    };
    c.hardInvalidation = hardInvalidation(c);
    out.push(c);
  });
  return out;
}
function runningRatio(s2, bars) {
  const k = s2.children.length;
  if (k < 2) return null;
  const spec = waveSpec(s2, k, true);
  if (!spec?.kind || !(spec.refLen > 0)) return null;
  const b = empiricalBands(spec.kind);
  if (!b) return null;
  let ext = s2.children[k - 1].end.price;
  for (const x of bars) if (day2(x.time) > spec.from.time) ext = spec.dir > 0 ? Math.max(ext, x.high) : Math.min(ext, x.low);
  const ratio = lenOf(spec.from, { time: "", price: ext }) / spec.refLen;
  return { ratio, kind: spec.kind, p90: b.p90, token: spec.token };
}
var FULL = (s2) => s2.kind === "motive" ? s2.children.length === 5 : s2.pattern === "TR" || s2.pattern === "RTR" || s2.pattern === "ETR" ? s2.children.length === 5 : s2.children.length >= 3;
function countStatus(c, bars) {
  if (c.status === "archived") return { status: "archived", reason: c.statusReason };
  if (c.structure.complete && FULL(c.structure)) return { status: "finished", reason: "C\u1EA5u tr\xFAc \u0111\xE3 \u0111\u1EE7 s\xF3ng" };
  const hl = c.hardInvalidation, after = lastTime(c.structure);
  if (hl) for (const x of bars) {
    if (day2(x.time) <= after) continue;
    const at = hl.side === "below" ? x.low : x.high, broke = (hl.side === "below" ? at < hl.price : at > hl.price) || hl.touch === true && at === hl.price;
    if (broke) return { status: "invalidated", reason: `${day2(x.time)}: gi\xE1 ${hl.side === "below" ? "th\u1EE7ng" : "v\u01B0\u1EE3t"} ${fmt6(hl.price)} (${hl.text})` };
  }
  for (const n of positionPath(c.structure)) {
    if (!isStructNode(n)) continue;
    const r3 = runningRatio(n, bars);
    if (r3 && r3.ratio > r3.p90) {
      return { status: "stretched", reason: `${DEGREE_VI[n.degree]}: s\xF3ng ${r3.token} d\xE0i ${r3.ratio.toFixed(2).replace(".", ",")}\xD7 (p90 VN ${r3.p90.toFixed(2).replace(".", ",")}\xD7, ${r3.kind})` };
    }
  }
  return { status: "developing" };
}
function syncLibrary(prev, fresh, bars, asOf) {
  const byId = new Map(prev.map((c) => [c.id, { ...c }]));
  const freshIds = new Set(fresh.map((c) => c.id));
  for (const c of byId.values()) if (c.source === "engine" && !freshIds.has(c.id)) c.rank = null;
  for (const f of fresh) {
    const old = byId.get(f.id);
    byId.set(f.id, old ? {
      ...old,
      structure: f.structure,
      title: f.title,
      rank: f.rank,
      keptAt: asOf,
      hardInvalidation: f.hardInvalidation,
      status: old.status === "archived" ? "archived" : "developing"
    } : { ...f, keptAt: asOf });
  }
  let all = [...byId.values()].map((c) => {
    const s2 = countStatus(c, bars);
    return { ...c, status: s2.status, statusReason: s2.reason };
  });
  if (all.length > LIBRARY_MAX) {
    const drop = all.filter((c) => !c.pinned && c.source === "engine" && c.rank == null).sort((a, b) => Number(b.status === "invalidated") - Number(a.status === "invalidated") || a.keptAt.localeCompare(b.keptAt));
    const kill = new Set(drop.slice(0, all.length - LIBRARY_MAX).map((c) => c.id));
    all = all.filter((c) => !kill.has(c.id));
  }
  const ord = (c) => (c.status === "invalidated" || c.status === "archived" ? 2 : 0) + (c.pinned ? -1 : 0);
  return all.sort((a, b) => ord(a) - ord(b) || (a.rank ?? 99) - (b.rank ?? 99) || b.keptAt.localeCompare(a.keptAt));
}
var isLiveCount = (c) => c.status === "developing" || c.status === "stretched";
function activeCount(lib) {
  return lib.find((c) => c.pinned && isLiveCount(c)) ?? lib.find((c) => c.rank === 1 && isLiveCount(c)) ?? lib.find(isLiveCount) ?? lib.find((c) => c.rank === 1 && c.status !== "invalidated" && c.status !== "archived") ?? null;
}

// src/lib/quant-core/elliott/v5/scenarios.ts
function scenariosForCount(count, symbol = count.symbol) {
  const path = positionPath(count.structure);
  const out = [];
  for (let i = 0; i < path.length && out.length < 2; i++) {
    const parent = i > 0 ? path[i - 1] : null;
    const idx2 = parent ? parent.children.indexOf(path[i]) : -1;
    const prev = parent && idx2 > 0 ? parent.children[idx2 - 1] : null;
    const sc = scenarioFromNode(toWaveNode(path[i]), prev ? toWaveNode(prev) : null, out.length ? "secondary" : "primary", symbol);
    if (sc && !out.some((x) => x.id === sc.id)) out.push({ ...sc, provisional: false });
  }
  return out;
}
function evaluateCountScenarios(count, bars, fromTime) {
  return scenariosForCount(count).map((sc) => {
    const from = fromTime ?? sc.anchors[sc.anchors.length - 1].time;
    const lc = evaluateLifecycle(sc, bars, from);
    return { countId: count.id, scenario: { ...sc, createdAt: from }, state: lc.state, triggerPrice: lc.triggerPrice };
  });
}
function rng(seed) {
  return () => {
    seed = seed * 1664525 + 1013904223 >>> 0;
    return seed / 2 ** 32;
  };
}
function scoreTwoBaselines(rows, barsBySym, opts = {}) {
  const { seed = 20261224, k = 5, runBars = 120, from = "" } = opts;
  const closed = rows.filter((r3) => r3.triggerPrice != null && r3.outcome);
  let hits = 0, exp = 0, v = 0;
  const cl = /* @__PURE__ */ new Map();
  for (const r3 of closed) {
    const p = randomWalkHitProb(r3.triggerPrice, r3.target1, r3.invalidation), h = r3.outcome === "hit" ? 1 : 0;
    hits += h;
    exp += p;
    v += p * (1 - p);
    const key = `${r3.symbol}|${r3.loggedAt.slice(0, 7)}`;
    cl.set(key, (cl.get(key) ?? 0) + h - p);
  }
  const g = [...cl.values()], m = g.reduce((a, b) => a + b, 0) / (g.length || 1);
  const sd = Math.sqrt(g.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, g.length - 1));
  const n = closed.length;
  const random = {
    n,
    hits,
    hitRate: n ? hits / n : null,
    expectedRate: n ? exp / n : null,
    z: v > 0 ? (hits - exp) / Math.sqrt(v) : null,
    clusterT: g.length > 2 && sd > 0 ? m / (sd / Math.sqrt(g.length)) : null,
    clusters: g.length
  };
  const R3 = rng(seed);
  let ph = 0, pn = 0;
  for (const r3 of closed) {
    const c = barsBySym.get(r3.symbol);
    if (!c?.length) continue;
    const lo = Math.max(0, c.findIndex((b) => String(b.time) >= from));
    const ft = r3.target1 / r3.triggerPrice, fi = r3.invalidation / r3.triggerPrice, d = r3.dir;
    for (let j = 0; j < k; j++) {
      const i0 = lo + Math.floor(R3() * Math.max(1, c.length - runBars - 1 - lo));
      const px5 = c[i0].close, T = px5 * ft, S = px5 * fi;
      for (let i = i0 + 1; i < Math.min(c.length, i0 + 1 + runBars); i++) {
        const adv = d > 0 ? c[i].low : c[i].high, fav = d > 0 ? c[i].high : c[i].low;
        if (d * (S - adv) >= 0) {
          pn++;
          break;
        }
        if (d * (fav - T) >= 0) {
          pn++;
          ph++;
          break;
        }
      }
    }
  }
  const p1 = n ? hits / n : NaN, p0 = pn ? ph / pn : NaN, pp = (hits + ph) / (n + pn || 1);
  const placebo = {
    realHit: n ? p1 : null,
    placeboHit: pn ? p0 : null,
    nPlacebo: pn,
    z: n && pn ? (p1 - p0) / Math.sqrt(pp * (1 - pp) * (1 / n + 1 / pn)) : null
  };
  return { random, placebo };
}

// src/lib/quant-core/elliott/v5/map.ts
function buildElliottMap(daily, opts) {
  const asOf = daily.length ? String(daily[daily.length - 1].time).slice(0, 10) : "";
  const base = { version: ELLIOTT_V5_VERSION, bandsHash: BANDS_V1_HASH, symbol: opts.symbol, asOf, counts: opts.prev ?? [], activeId: null, scenarios: [], error: null };
  if (daily.length < 120) return { ...base, error: "Thi\u1EBFu d\u1EEF li\u1EC7u (< 120 phi\xEAn)" };
  let tree;
  try {
    tree = opts.tree !== void 0 ? opts.tree : buildJointV42(daily).daily;
  } catch (e) {
    return { ...base, error: `Engine l\u1ED7i: ${e.message}` };
  }
  const counts = syncLibrary(opts.prev ?? [], engineCounts(tree, opts.symbol), daily, asOf);
  const live = counts.filter((c) => isLiveCount(c) || c.status === "finished").filter((c) => c.rank != null || c.pinned).slice(0, 5);
  const scenarios2 = live.flatMap((c) => evaluateCountScenarios(c, daily));
  return { ...base, counts, activeId: activeCount(counts)?.id ?? null, scenarios: scenarios2 };
}

// src/lib/quant-core/elliott/v51/gateway.ts
var gateway_exports = {};
__export(gateway_exports, {
  CHANGE_REASONS: () => CHANGE_REASONS,
  RULES_51: () => RULES_51,
  STUDY_51: () => STUDY_51,
  aggregate: () => aggregate,
  closeInstant: () => closeInstant,
  evaluateLive: () => evaluateLive,
  eventKey: () => eventKey,
  vnClock: () => vnClock
});

// src/lib/quant-core/elliott/v51/series.ts
var DAY = 864e5;
var day3 = (s2) => Date.parse(s2 + "T00:00:00Z") / DAY;
function slot(date, frame) {
  if (frame === "M") return Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
  return frame === "W" ? Math.floor((day3(date) + 3) / 7) : day3(date);
}
function vnClock(now = Date.now()) {
  const iso = new Date(now + 7 * 36e5).toISOString();
  return { today: iso.slice(0, 10), closed: iso.slice(11, 16) >= "16:00" };
}
function aggregate(daily, frame, closeOnlyUntil, calendar = [], clock = vnClock()) {
  const out = [];
  const dates = new Set(daily.map((b) => b.date));
  const market = frame === "D" ? null : new Set(calendar.map((d) => slot(d, frame)));
  const missing = /* @__PURE__ */ new Map();
  for (const date of calendar) {
    if (date >= daily[0]?.date && date <= daily[daily.length - 1]?.date && !dates.has(date)) {
      const key = slot(date, frame);
      missing.set(key, (missing.get(key) ?? 0) + 1);
    }
  }
  let last;
  for (const b of daily) {
    if (b.date > clock.today) break;
    const key = slot(b.date, frame);
    if (!last || last.slot !== key) {
      let gaps = missing.get(key) ?? 0;
      if (last && frame === "D") for (let k = last.slot + 1; k < key; k++) gaps += missing.get(k) ?? 0;
      last = {
        ...b,
        first: b.date,
        slot: key,
        quiet: last && market && calendar[0] <= last.date ? emptySlots(market, last.slot, key) : 0,
        missing: gaps,
        closeOnly: !!closeOnlyUntil && b.date <= closeOnlyUntil,
        provisional: key === slot(clock.today, frame) && (frame !== "D" || !clock.closed)
      };
      out.push(last);
    } else {
      last.date = b.date;
      last.high = Math.max(last.high, b.high);
      last.low = Math.min(last.low, b.low);
      last.close = b.close;
      last.volume = last.volume == null || b.volume == null ? void 0 : last.volume + b.volume;
    }
  }
  return out;
}
function emptySlots(market, from, to) {
  let n = 0;
  for (let k = from + 1; k < to; k++) if (!market.has(k)) n++;
  return n;
}
var skipped = (rows, i, frame) => frame !== "D" && i > 0 && rows[i].slot !== rows[i - 1].slot + 1 + (rows[i].quiet ?? 0);
function discontinuous(rows, i, frame) {
  return rows[i].missing > 0 || rows[i].provisional || skipped(rows, i, frame);
}

// src/lib/quant-core/elliott/v51/ledger.ts
var STUDY_51 = "ew51";
var RULES_51 = "ew51-rule-1";
var CHANGE_REASONS = ["first", "evidence", "recount", "parameter", "data"];
var closeInstant = (date) => Date.parse(`${date}T08:00:00Z`);
function basisFactor2(basis, daily) {
  if (!basis.length) return null;
  const by = new Map(daily.map((b) => [b.date, b.close])), q = [];
  for (const b of basis) {
    const c = by.get(b.date);
    if (!(c && b.close > 0)) return null;
    q.push(c / b.close);
  }
  const f = q[q.length - 1];
  if (q.some((x) => Math.abs(x / f - 1) > 3e-3)) return null;
  return Math.abs(f - 1) <= 5e-4 ? 1 : f;
}
function evaluateLive(r3, rows, daily) {
  const f = basisFactor2(r3.basis, daily), base = { period: null, price: null, factor: f ?? 1, level: r3.level * (f ?? 1), invalid: r3.invalid == null ? null : r3.invalid * (f ?? 1), waited: 0 };
  if (f == null) return { ...base, state: "BASIS_CHANGED" };
  const start = rows.findIndex((x) => x.first <= r3.lock && r3.lock <= x.date), s2 = r3.side, frozen = Date.parse(r3.frozenAt);
  if (start < 0) return { ...base, state: "MISSING" };
  let waited = 0, prev = rows[start].close, above = s2 * (prev - base.level) > 0;
  for (let i = start + 1; i < rows.length; i++) {
    const b = rows[i], at = { period: b.date, waited };
    if (b.provisional) break;
    if (discontinuous(rows, i, r3.frame) || b.closeOnly) return { ...base, ...at, state: "MISSING" };
    if (closeInstant(b.date) <= frozen) {
      prev = b.close;
      above = s2 * (prev - base.level) > 0;
      continue;
    }
    waited++;
    const after = daily.filter((d) => d.date >= b.first && d.date <= b.date && closeInstant(d.date) > frozen);
    const worst = after.length ? s2 > 0 ? Math.min(...after.map((d) => d.low)) : Math.max(...after.map((d) => d.high)) : s2 > 0 ? b.low : b.high;
    if (base.invalid != null && s2 * (worst - base.invalid) <= 0) return { ...base, period: b.date, price: base.invalid, waited, state: "INVALID" };
    if (s2 * (b.close - base.level) > 0 && s2 * (prev - base.level) <= 0) return { ...base, period: b.date, price: b.close, waited, state: "CROSSED" };
    if (waited >= r3.expires) return { ...base, period: b.date, price: b.close, waited, state: "EXPIRED" };
    prev = b.close;
  }
  return { ...base, waited, state: above ? "ABOVE_AT_LOCK" : "WAITING" };
}
var eventKey = (x) => JSON.stringify([x.study, x.hypothesis, x.revision, x.symbol, x.frame, x.mode, x.snapshot, [...new Set(x.exclude)].sort(), x.condition, x.type, x.period]);
var DEPENDS_51 = Object.freeze({
  channelAnchors: ["count"],
  channel: ["channelAnchors"],
  reentry: ["channel"],
  zoneLock: [],
  zone: ["zoneLock"],
  rsi: [],
  divergence: ["rsi"],
  target: ["count"],
  confluence: ["target"],
  count: []
});

// src/lib/quant-core/mtf3/version.ts
var MTF3_VERSION = "3.1.0-s6";

// src/lib/quant-core/mtf3/series.ts
function ema(values, period) {
  const out = new Array(values.length).fill(NaN);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let e = 0;
  for (let i = 0; i < period; i++) e += values[i];
  e /= period;
  out[period - 1] = e;
  for (let i = period; i < values.length; i++) {
    e = values[i] * k + e * (1 - k);
    out[i] = e;
  }
  return out;
}
function sma(values, period) {
  const out = new Array(values.length).fill(NaN);
  let s2 = 0;
  for (let i = 0; i < values.length; i++) {
    s2 += values[i];
    if (i >= period) s2 -= values[i - period];
    if (i >= period - 1) out[i] = s2 / period;
  }
  return out;
}
function atr2(bars, period = 14) {
  const n = bars.length, out = new Array(n).fill(NaN);
  if (n < period) return out;
  const tr = bars.map((b, i) => i === 0 ? b.high - b.low : Math.max(b.high - b.low, Math.abs(b.high - bars[i - 1].close), Math.abs(b.low - bars[i - 1].close)));
  let a = 0;
  for (let i = 0; i < period; i++) a += tr[i];
  a /= period;
  out[period - 1] = a;
  for (let i = period; i < n; i++) {
    a = (a * (period - 1) + tr[i]) / period;
    out[i] = a;
  }
  return out;
}
var monthKey = (date) => date.slice(0, 7);
var keyOf = { W: weekKey, M: monthKey };
function aggregate2(daily, tf) {
  const key = keyOf[tf], out = [];
  let cur = "";
  for (const b of daily) {
    const k = key(b.date), last = out[out.length - 1];
    if (k !== cur || !last) {
      out.push({ ...b });
      cur = k;
      continue;
    }
    last.high = Math.max(last.high, b.high);
    last.low = Math.min(last.low, b.low);
    last.close = b.close;
    last.volume += b.volume;
    last.date = b.date;
  }
  return out;
}
function closedIndex(daily, htf, tf) {
  const key = keyOf[tf], hk = htf.map((b) => key(b.date)), out = new Array(daily.length).fill(-1);
  let j = -1;
  for (let i = 0; i < daily.length; i++) {
    const k = key(daily[i].date);
    while (j + 1 < htf.length && hk[j + 1] < k) j++;
    out[i] = j;
  }
  return out;
}
function trailingPct(x, i, window) {
  if (!Number.isFinite(x[i])) return null;
  let below = 0, eq = 0, n = 0;
  for (let j = Math.max(0, i - window); j < i; j++) {
    const v = x[j];
    if (!Number.isFinite(v)) continue;
    n++;
    if (v < x[i]) below++;
    else if (v === x[i]) eq++;
  }
  return n >= window / 2 ? (below + eq / 2) / n * 100 : null;
}

// src/lib/quant-core/mtf3/ribbon.ts
var RIBBON = { periods: [21, 50, 100], ma: 200, atr: 14, slopeLen: 5, pctWindow: 120, squeezePct: 20, extendedPct: 90, overAtr: 3, expandBars: 3, squeezeLookback: 10, minExpandWidth: 0.5 };
function orderTau(vals) {
  const v = vals.filter((x) => Number.isFinite(x));
  if (v.length < 2) return null;
  let c = 0, d = 0;
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) {
    if (v[i] > v[j]) c++;
    else if (v[i] < v[j]) d++;
  }
  return (c - d) / (v.length * (v.length - 1) / 2);
}
function ribbonSeries(bars, tf) {
  const n = bars.length, C2 = bars.map((b) => b.close);
  const e21 = ema(C2, 21), e50 = ema(C2, 50), e100 = ema(C2, 100), m200 = sma(C2, RIBBON.ma), a = atr2(bars, RIBBON.atr);
  const order = new Array(n).fill(NaN), orderAge = new Array(n).fill(0);
  const width = new Array(n).fill(NaN), dev50 = new Array(n).fill(NaN), gap = new Array(n).fill(NaN);
  const L = RIBBON.slopeLen, mk = () => new Array(n).fill(NaN);
  const slope2 = { e21: mk(), e50: mk(), e100: mk(), ma200: mk() };
  for (let i = 0; i < n; i++) {
    const at = a[i] > 0 ? a[i] : NaN;
    const tau = orderTau([e21[i], e50[i], e100[i], m200[i]]);
    const core = tf === "M" ? Number.isFinite(e50[i]) : Number.isFinite(e100[i]);
    order[i] = core && tau != null ? tau : NaN;
    orderAge[i] = Math.abs(order[i]) === 1 ? i > 0 && order[i - 1] === order[i] ? orderAge[i - 1] + 1 : 1 : 0;
    if (core) {
      const ls = [e21[i], e50[i], e100[i]].filter((x) => Number.isFinite(x));
      width[i] = (Math.max(...ls) - Math.min(...ls)) / at;
    }
    dev50[i] = (C2[i] - e50[i]) / at;
    gap[i] = (e21[i] - e100[i]) / at;
    if (i >= L) {
      slope2.e21[i] = (e21[i] - e21[i - L]) / (L * at);
      slope2.e50[i] = (e50[i] - e50[i - L]) / (L * at);
      slope2.e100[i] = (e100[i] - e100[i - L]) / (L * at);
      slope2.ma200[i] = (m200[i] - m200[i - L]) / (L * at);
    }
  }
  const widthPct = width.map((_, i) => trailingPct(width, i, RIBBON.pctWindow));
  const phase = new Array(n).fill("na"), expand = new Array(n).fill(0), over = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const p = widthPct[i];
    if (p == null) continue;
    let squeezedRecently = false;
    for (let j = Math.max(0, i - RIBBON.squeezeLookback); j < i; j++) if ((widthPct[j] ?? 101) <= RIBBON.squeezePct) {
      squeezedRecently = true;
      break;
    }
    let rising = i >= RIBBON.expandBars;
    for (let k = 0; k < RIBBON.expandBars && rising; k++) rising = width[i - k] > width[i - k - 1];
    const opening = squeezedRecently && rising && p > RIBBON.squeezePct;
    phase[i] = p <= RIBBON.squeezePct ? "squeeze" : opening ? "expanding" : p >= RIBBON.extendedPct ? "extended" : "normal";
    if (opening && width[i] >= RIBBON.minExpandWidth) {
      const dir = order[i] === 1 && C2[i] > e21[i] ? 1 : order[i] === -1 && C2[i] < e21[i] ? -1 : 0;
      let fresh = true;
      for (let j = Math.max(0, i - RIBBON.squeezeLookback); j < i && fresh; j++) if (expand[j] === dir) fresh = false;
      if (dir !== 0 && fresh) expand[i] = dir;
    }
    over[i] = dev50[i] >= RIBBON.overAtr && order[i] > 0 ? 1 : dev50[i] <= -RIBBON.overAtr && order[i] < 0 ? -1 : 0;
  }
  return { tf, bars, ema21: e21, ema50: e50, ema100: e100, ma200: m200, atr: a, order, orderAge, width, widthPct, dev50, gap, slope: slope2, phase, expand, over };
}
var fin = (x) => Number.isFinite(x) ? Math.round(x * 1e3) / 1e3 : null;
var px = (x) => Number.isFinite(x) ? Math.round(x * 100) / 100 : null;
function snapshotAt(s2, i) {
  const empty = { e21: null, e50: null, e100: null, ma200: null };
  if (i < 0 || i >= s2.bars.length) {
    return { tf: s2.tf, date: null, bars: 0, close: null, ema21: null, ema50: null, ema100: null, ma200: null, order: null, orderAge: 0, width: null, widthPct: null, dev50: null, gap: null, slope: empty, phase: "na", over: 0, lastExpand: null, inBand: null };
  }
  let lastExpand = null;
  for (let j = i; j >= Math.max(0, i - 60); j--) if (s2.expand[j] !== 0) {
    lastExpand = { ago: i - j, dir: s2.expand[j] };
    break;
  }
  const c = s2.bars[i].close, lo = Math.min(s2.ema21[i], s2.ema50[i]), hi = Math.max(s2.ema21[i], s2.ema50[i]);
  return {
    tf: s2.tf,
    date: s2.bars[i].date,
    bars: i + 1,
    close: px(c),
    ema21: px(s2.ema21[i]),
    ema50: px(s2.ema50[i]),
    ema100: px(s2.ema100[i]),
    ma200: px(s2.ma200[i]),
    order: fin(s2.order[i]),
    orderAge: s2.orderAge[i],
    width: fin(s2.width[i]),
    widthPct: s2.widthPct[i] == null ? null : Math.round(s2.widthPct[i]),
    dev50: fin(s2.dev50[i]),
    gap: fin(s2.gap[i]),
    slope: { e21: fin(s2.slope.e21[i]), e50: fin(s2.slope.e50[i]), e100: fin(s2.slope.e100[i]), ma200: fin(s2.slope.ma200[i]) },
    phase: s2.phase[i],
    over: s2.over[i],
    lastExpand,
    inBand: Number.isFinite(lo) && Number.isFinite(hi) ? c >= lo && c <= hi : null
  };
}
function ribbon3(daily) {
  const wBars = aggregate2(daily, "W"), mBars = aggregate2(daily, "M");
  return { D: ribbonSeries(daily, "D"), W: ribbonSeries(wBars, "W"), M: ribbonSeries(mBars, "M"), wIdx: closedIndex(daily, wBars, "W"), mIdx: closedIndex(daily, mBars, "M") };
}
function contextAt(r3, t) {
  const D = snapshotAt(r3.D, t), W2 = snapshotAt(r3.W, r3.wIdx[t] ?? -1), M = snapshotAt(r3.M, r3.mIdx[t] ?? -1);
  const sg = (x) => x == null ? 0 : x > 0 ? 1 : x < 0 ? -1 : 0;
  const align = sg(D.order) + sg(W2.order) + sg(M.order);
  const dExp = D.lastExpand && D.lastExpand.ago <= 5 ? D.lastExpand.dir : 0;
  const wOpen = (dir) => W2.order === dir && (W2.phase === "expanding" || W2.phase === "normal" || W2.phase === "extended");
  const nested = dExp > 0 && wOpen(1) ? "up" : dExp < 0 && wOpen(-1) ? "down" : null;
  return { D, W: W2, M, align, nested };
}
function compactRibbon3(r3, opts = {}) {
  const t = r3.D.bars.length - 1, win2 = opts.window ?? 260;
  const lines = (s2) => {
    const from = Math.max(0, s2.bars.length - win2);
    const pick = (x) => x.slice(from).map(px);
    return { dates: s2.bars.slice(from).map((b) => b.date), ema21: pick(s2.ema21), ema50: pick(s2.ema50), ema100: pick(s2.ema100), ma200: pick(s2.ma200) };
  };
  return { context: t >= 0 ? contextAt(r3, t) : null, lines: { D: lines(r3.D), W: lines(r3.W), M: lines(r3.M) } };
}

// src/lib/quant-core/mtf3/structure.ts
var STRUCT = { kMinor: 2, kMajor: 3.5, hiLoWindow: 252, stageHold: 3, stageS3Lookback: 60, ma200Flat: 5e-3, slope200Len: 20 };
function swings3(bars, atr4, k) {
  const out = [], n = bars.length;
  let dir = 0;
  let hiI = -1, hiP = -Infinity, loI = -1, loP = Infinity;
  for (let i = 0; i < n; i++) {
    const a = atr4[i];
    const b = bars[i];
    if (b.high > hiP && dir >= 0) {
      hiP = b.high;
      hiI = i;
    }
    if (b.low < loP && dir <= 0) {
      loP = b.low;
      loI = i;
    }
    if (!(a > 0)) continue;
    const th = k * a;
    if (dir >= 0 && hiI >= 0 && b.close <= hiP - th && (dir === 1 || hiI > loI || loI < 0)) {
      out.push({ kind: "H", index: hiI, price: hiP, confirmedIndex: i });
      dir = -1;
      loP = Infinity;
      loI = -1;
      for (let j = hiI + 1; j <= i; j++) if (bars[j].low < loP) {
        loP = bars[j].low;
        loI = j;
      }
      continue;
    }
    if (dir <= 0 && loI >= 0 && b.close >= loP + th && (dir === -1 || loI > hiI || hiI < 0)) {
      out.push({ kind: "L", index: loI, price: loP, confirmedIndex: i });
      dir = 1;
      hiP = -Infinity;
      hiI = -1;
      for (let j = loI + 1; j <= i; j++) if (bars[j].high > hiP) {
        hiP = bars[j].high;
        hiI = j;
      }
    }
  }
  return out;
}
var isUp = (s2) => s2 === "UP" || s2 === "UP_WEAK";
var isDown = (s2) => s2 === "DOWN" || s2 === "DOWN_WEAK";
function dowSeries3(bars, sw) {
  const n = bars.length;
  const state = new Array(n).fill("RANGE"), event = new Array(n).fill(null);
  const protectedLow = new Array(n).fill(NaN), pullbackHigh = new Array(n).fill(NaN);
  const lastHigh = new Array(n).fill(NaN), lastLow = new Array(n).fill(NaN);
  const H = [], L = [];
  let k = 0, st = "RANGE", pLow = NaN, pHigh = NaN;
  let crossedH = -1, crossedL = -1;
  for (let i = 0; i < n; i++) {
    while (k < sw.length && sw[k].confirmedIndex === i) {
      const s2 = sw[k++];
      if (s2.kind === "H") {
        const prev = H[H.length - 1];
        H.push(s2);
        if (prev) {
          if (s2.price > prev.price) {
            const lb = L.filter((x) => x.index < s2.index).pop();
            if (lb) pLow = lb.price;
            const lPrev = L.length >= 2 ? L[L.length - 2] : null, lLast = L[L.length - 1];
            if (lLast && lPrev && lLast.price > lPrev.price) st = "UP";
            else if (st === "UP_WEAK") st = "UP";
          } else if (isUp(st)) st = "UP_WEAK";
          else if (st === "BROKEN_UP" || st === "RANGE" || isDown(st) || st === "BROKEN_DOWN") {
            const lLast = L[L.length - 1], lPrev = L.length >= 2 ? L[L.length - 2] : null;
            if (lLast && lPrev && lLast.price < lPrev.price) st = "DOWN";
          }
        }
      } else {
        const prev = L[L.length - 1];
        L.push(s2);
        if (prev) {
          if (s2.price < prev.price) {
            const hb = H.filter((x) => x.index < s2.index).pop();
            if (hb) pHigh = hb.price;
            const hPrev = H.length >= 2 ? H[H.length - 2] : null, hLast = H[H.length - 1];
            if (hLast && hPrev && hLast.price < hPrev.price) st = "DOWN";
            else if (st === "DOWN_WEAK") st = "DOWN";
          } else if (isDown(st)) st = "DOWN_WEAK";
          else if (st === "BROKEN_DOWN" || st === "RANGE" || isUp(st) || st === "BROKEN_UP") {
            const hLast = H[H.length - 1], hPrev = H.length >= 2 ? H[H.length - 2] : null;
            if (hLast && hPrev && hLast.price > hPrev.price) st = "UP";
          }
        }
      }
    }
    const c = bars[i].close, lh = H[H.length - 1], ll = L[L.length - 1];
    const higherLow = L.length >= 2 && L[L.length - 1].price > L[L.length - 2].price;
    const lowerHigh = H.length >= 2 && H[H.length - 1].price < H[H.length - 2].price;
    const newHigh = lh && c > lh.price && crossedH !== lh.index, newLow = ll && c < ll.price && crossedL !== ll.index;
    if (isUp(st)) {
      if (Number.isFinite(pLow) && c < pLow) {
        if (lowerHigh) {
          event[i] = "CHOCH_DOWN";
          st = "DOWN";
          pHigh = lh.price;
        } else {
          st = "BROKEN_UP";
          event[i] = "BREAK_PROTECTED_LOW";
        }
      } else if (newHigh) event[i] = "BOS_UP";
    } else if (isDown(st)) {
      if (Number.isFinite(pHigh) && c > pHigh) {
        if (higherLow) {
          event[i] = "CHOCH_UP";
          st = "UP";
          pLow = ll.price;
        } else {
          st = "BROKEN_DOWN";
          event[i] = "BREAK_PULLBACK_HIGH";
        }
      } else if (newLow) event[i] = "BOS_DOWN";
    } else {
      if (newHigh && higherLow) {
        event[i] = "CHOCH_UP";
        st = "UP";
        pLow = ll.price;
      } else if (newLow && lowerHigh) {
        event[i] = "CHOCH_DOWN";
        st = "DOWN";
        pHigh = lh.price;
      }
    }
    if (newHigh) crossedH = lh.index;
    if (newLow) crossedL = ll.index;
    state[i] = st;
    protectedLow[i] = isUp(st) ? pLow : NaN;
    pullbackHigh[i] = isDown(st) ? pHigh : NaN;
    lastHigh[i] = lh ? lh.price : NaN;
    lastLow[i] = ll ? ll.price : NaN;
  }
  return { state, event, protectedLow, pullbackHigh, lastHigh, lastLow };
}
function trendTemplateAt(r3, t) {
  const b = r3.bars, c = b[t].close, e21 = r3.ema21[t], e50 = r3.ema50[t], e100 = r3.ema100[t], m200 = r3.ma200[t];
  const m200p = t >= STRUCT.slope200Len ? r3.ma200[t - STRUCT.slope200Len] : NaN;
  let hi = -Infinity, lo = Infinity;
  const from = Math.max(0, t - STRUCT.hiLoWindow + 1);
  for (let j = from; j <= t; j++) {
    hi = Math.max(hi, b[j].high);
    lo = Math.min(lo, b[j].low);
  }
  const enough = t - from + 1 >= 120;
  const f = (x) => Number.isFinite(x);
  const ok2 = (cond, ...need) => need.every(f) ? cond : null;
  return [
    { key: "c1", ok: ok2(c > e100 && c > m200, e100, m200), text: "Gi\xE1 tr\xEAn EMA100 v\xE0 MA200" },
    { key: "c2", ok: ok2(e100 > m200, e100, m200), text: "EMA100 tr\xEAn MA200" },
    { key: "c3", ok: ok2(m200 > m200p, m200, m200p), text: "MA200 d\u1ED1c l\xEAn (so v\u1EDBi 20 phi\xEAn tr\u01B0\u1EDBc)" },
    { key: "c4", ok: ok2(e21 > e50 && e50 > e100 && e100 > m200, e21, e50, e100, m200), text: "X\u1EBFp l\u1EDBp EMA21 > EMA50 > EMA100 > MA200" },
    { key: "c5", ok: ok2(c > e50, e50), text: "Gi\xE1 tr\xEAn EMA50" },
    { key: "c6", ok: enough ? c >= 1.3 * lo : null, text: "Cao h\u01A1n \u0111\xE1y 52 tu\u1EA7n \u2265 30%" },
    { key: "c7", ok: enough ? c >= 0.75 * hi : null, text: "C\xE1ch \u0111\u1EC9nh 52 tu\u1EA7n \u2264 25%" }
  ];
}
function stageSeries(r3) {
  const n = r3.bars.length;
  const stage = new Array(n).fill("NA"), stageAge = new Array(n).fill(0), templateScore = new Array(n).fill(0);
  let cur = "NA", age = 0, cand = null, candN = 0, lastS2 = -1e9;
  for (let t = 0; t < n; t++) {
    const m200 = r3.ma200[t], m200p = t >= STRUCT.slope200Len ? r3.ma200[t - STRUCT.slope200Len] : NaN, c = r3.bars[t].close;
    let raw = "NA";
    if (Number.isFinite(m200) && Number.isFinite(m200p) && Number.isFinite(r3.ema100[t])) {
      const tpl = trendTemplateAt(r3, t);
      const score = tpl.filter((x) => x.ok).length;
      templateScore[t] = score;
      const slope2 = m200 / m200p - 1;
      if (tpl.every((x) => x.ok === true)) raw = "S2";
      else if (cur === "S2" && c > m200 && slope2 > 0 && r3.ema50[t] > m200) raw = "S2";
      else if (c < m200 && slope2 < 0 && r3.ema50[t] < m200) raw = "S4";
      else if (t - lastS2 <= STRUCT.stageS3Lookback && (Math.abs(slope2) < STRUCT.ma200Flat || c < r3.ema100[t])) raw = "S3";
      else raw = "S1";
    }
    if (raw === "S2") lastS2 = t;
    if (raw !== cur) {
      const immediate = cur === "NA" || cur === "S2" && (raw === "S3" || raw === "S4") && Number.isFinite(m200) && c < m200;
      if (raw === cand) candN++;
      else {
        cand = raw;
        candN = 1;
      }
      if (immediate || candN >= STRUCT.stageHold) {
        cur = raw;
        age = 0;
        cand = null;
        candN = 0;
      }
    } else {
      cand = null;
      candN = 0;
    }
    stage[t] = cur;
    stageAge[t] = ++age;
  }
  return { stage, stageAge, templateScore };
}
var STAGE4_LABEL = { S1: "Giai \u0111o\u1EA1n 1 \xB7 T\xEDch l\u0169y n\u1EC1n", S2: "Giai \u0111o\u1EA1n 2 \xB7 T\u0103ng gi\xE1", S3: "Giai \u0111o\u1EA1n 3 \xB7 Ph\xE2n ph\u1ED1i", S4: "Giai \u0111o\u1EA1n 4 \xB7 Gi\u1EA3m gi\xE1", NA: "Ch\u01B0a \u0111\u1EE7 d\u1EEF li\u1EC7u" };
var DOW_LABEL = {
  UP: "T\u0103ng (\u0111\u1EC9nh v\xE0 \u0111\xE1y cao d\u1EA7n)",
  UP_WEAK: "T\u0103ng suy y\u1EBFu (\u0111\u1EC9nh th\u1EA5p h\u01A1n, ch\u01B0a th\u1EE7ng \u0111\xE1y b\u1EA3o v\u1EC7)",
  BROKEN_UP: "Xu h\u01B0\u1EDBng t\u0103ng \u0111\xE3 g\xE3y (th\u1EE7ng \u0111\xE1y b\u1EA3o v\u1EC7)",
  DOWN: "Gi\u1EA3m (\u0111\u1EC9nh v\xE0 \u0111\xE1y th\u1EA5p d\u1EA7n)",
  DOWN_WEAK: "Gi\u1EA3m suy y\u1EBFu (\u0111\xE1y cao h\u01A1n, ch\u01B0a v\u01B0\u1EE3t \u0111\u1EC9nh h\u1ED3i)",
  BROKEN_DOWN: "Xu h\u01B0\u1EDBng gi\u1EA3m \u0111\xE3 g\xE3y (v\u01B0\u1EE3t \u0111\u1EC9nh h\u1ED3i)",
  RANGE: "\u0110i ngang / ch\u01B0a r\xF5 c\u1EA5u tr\xFAc"
};
var DOW_EVENT_LABEL = {
  CHOCH_UP: "\u0110\u1ED5i t\xEDnh ch\u1EA5t \u2191 (\u0111\xE1y cao h\u01A1n + v\u01B0\u1EE3t \u0111\u1EC9nh s\xF3ng)",
  CHOCH_DOWN: "\u0110\u1ED5i t\xEDnh ch\u1EA5t \u2193 (\u0111\u1EC9nh th\u1EA5p h\u01A1n + th\u1EE7ng \u0111\xE1y s\xF3ng)",
  BOS_UP: "Ph\xE1 c\u1EA5u tr\xFAc \u2191 (thu\u1EADn xu h\u01B0\u1EDBng)",
  BOS_DOWN: "Ph\xE1 c\u1EA5u tr\xFAc \u2193 (thu\u1EADn xu h\u01B0\u1EDBng)",
  BREAK_PROTECTED_LOW: "Th\u1EE7ng \u0111\xE1y b\u1EA3o v\u1EC7 (\u62BC\u3057\u5B89\u5024)",
  BREAK_PULLBACK_HIGH: "V\u01B0\u1EE3t \u0111\u1EC9nh h\u1ED3i (\u623B\u308A\u9AD8\u5024)"
};

// src/lib/quant-core/mtf3/frame.ts
function frameOf(r3) {
  const minor = swings3(r3.bars, r3.atr, STRUCT.kMinor), major = swings3(r3.bars, r3.atr, STRUCT.kMajor);
  return { tf: r3.tf, r: r3, minor, major, dow: dowSeries3(r3.bars, minor), stage: stageSeries(r3) };
}
function analyze3(daily) {
  const ribbon = ribbon3(daily);
  return { ribbon, D: frameOf(ribbon.D), W: frameOf(ribbon.W), M: frameOf(ribbon.M) };
}
var px2 = (x) => Number.isFinite(x) ? Math.round(x * 100) / 100 : null;
function frameSnapshot(f, i) {
  if (i < 0 || i >= f.r.bars.length) {
    return { tf: f.tf, date: null, dow: "RANGE", dowLabel: DOW_LABEL.RANGE, protectedLow: null, pullbackHigh: null, lastHigh: null, lastLow: null, lastEvent: null, stage: "NA", stageLabel: STAGE4_LABEL.NA, stageAge: 0, templateScore: 0, template: [] };
  }
  let lastEvent = null;
  for (let j = i; j >= Math.max(0, i - 20); j--) {
    const e = f.dow.event[j];
    if (e) {
      lastEvent = { type: e, label: DOW_EVENT_LABEL[e], ago: i - j, date: f.r.bars[j].date, close: px2(f.r.bars[j].close) };
      break;
    }
  }
  const st = f.dow.state[i], sg = f.stage.stage[i];
  return {
    tf: f.tf,
    date: f.r.bars[i].date,
    dow: st,
    dowLabel: DOW_LABEL[st],
    protectedLow: px2(f.dow.protectedLow[i]),
    pullbackHigh: px2(f.dow.pullbackHigh[i]),
    lastHigh: px2(f.dow.lastHigh[i]),
    lastLow: px2(f.dow.lastLow[i]),
    lastEvent,
    stage: sg,
    stageLabel: STAGE4_LABEL[sg],
    stageAge: f.stage.stageAge[i],
    templateScore: f.stage.templateScore[i],
    template: Number.isFinite(f.r.ma200[i]) ? trendTemplateAt(f.r, i) : []
  };
}
function mtfTriggerAt(a, t) {
  const wi = a.ribbon.wIdx[t] ?? -1, W2 = a.W, D = a.D;
  const wUp = wi >= 0 && W2.dow.state[wi] === "UP" && W2.r.bars[wi].close > W2.r.ema50[wi] && W2.r.ema21[wi] > W2.r.ema50[wi];
  const wDn = wi >= 0 && W2.dow.state[wi] === "DOWN" && W2.r.bars[wi].close < W2.r.ema50[wi] && W2.r.ema21[wi] < W2.r.ema50[wi];
  let up = null, dn = null;
  for (let j = t; j >= Math.max(0, t - 5); j--) {
    if (up == null && D.dow.event[j] === "CHOCH_UP") up = t - j;
    if (dn == null && D.dow.event[j] === "CHOCH_DOWN") dn = t - j;
  }
  const side2 = wUp && up != null ? "L" : wDn && dn != null ? "S" : null;
  const lookUp = side2 !== "S";
  return {
    side: side2,
    ago: side2 === "L" ? up : side2 === "S" ? dn : null,
    steps: lookUp ? [
      { key: "w", ok: wUp, text: "Ch\xE2n tr\xEAn (Tu\u1EA7n) t\u0103ng: Dow tu\u1EA7n t\u0103ng, gi\xE1 tr\xEAn EMA50 tu\u1EA7n, EMA21 > EMA50 tu\u1EA7n" },
      { key: "d", ok: up != null, text: "Ch\xE2n d\u01B0\u1EDBi (Ng\xE0y) \u0111\u1ED5i t\xEDnh ch\u1EA5t \u2191 trong 5 phi\xEAn: \u0111\xE1y cao h\u01A1n + \u0111\xF3ng c\u1EEDa v\u01B0\u1EE3t \u0111\u1EC9nh h\u1ED3i" }
    ] : [
      { key: "w", ok: wDn, text: "Ch\xE2n tr\xEAn (Tu\u1EA7n) gi\u1EA3m: Dow tu\u1EA7n gi\u1EA3m, gi\xE1 d\u01B0\u1EDBi EMA50 tu\u1EA7n, EMA21 < EMA50 tu\u1EA7n" },
      { key: "d", ok: dn != null, text: "Ch\xE2n d\u01B0\u1EDBi (Ng\xE0y) \u0111\u1ED5i t\xEDnh ch\u1EA5t \u2193 trong 5 phi\xEAn: \u0111\u1EC9nh th\u1EA5p h\u01A1n + \u0111\xF3ng c\u1EEDa th\u1EE7ng \u0111\xE1y s\xF3ng" }
    ]
  };
}
function context3At(a, t) {
  return {
    ribbon: contextAt(a.ribbon, t),
    D: frameSnapshot(a.D, t),
    W: frameSnapshot(a.W, a.ribbon.wIdx[t] ?? -1),
    M: frameSnapshot(a.M, a.ribbon.mIdx[t] ?? -1),
    trigger: mtfTriggerAt(a, t)
  };
}
function stageSegments3(f, from) {
  const out = [];
  for (let i = Math.max(0, from); i < f.r.bars.length; i++) {
    const s2 = f.stage.stage[i], last = out[out.length - 1];
    if (last && last.stage === s2) {
      last.to = f.r.bars[i].date;
      last.bars++;
    } else out.push({ stage: s2, from: f.r.bars[i].date, to: f.r.bars[i].date, bars: 1 });
  }
  return out;
}
function compactStructure3(a, opts = {}) {
  const t = a.D.r.bars.length - 1, win2 = opts.window ?? 260;
  const frame = (f) => {
    const from = Math.max(0, f.r.bars.length - win2);
    const sw = (x) => x.filter((s2) => s2.index >= from).map((s2) => ({ kind: s2.kind, date: f.r.bars[s2.index].date, price: px2(s2.price), confirmedDate: f.r.bars[s2.confirmedIndex].date }));
    const events = [];
    for (let i = from; i < f.r.bars.length; i++) {
      const e = f.dow.event[i];
      if (e) events.push({ date: f.r.bars[i].date, type: e, label: DOW_EVENT_LABEL[e], close: px2(f.r.bars[i].close) });
    }
    return { swings: sw(f.minor), swingsMajor: sw(f.major), events, segments: stageSegments3(f, from) };
  };
  return { context: t >= 0 ? context3At(a, t) : null, frames: { D: frame(a.D), W: frame(a.W), M: frame(a.M) } };
}

// src/lib/quant-core/mtf3/elliott3.ts
var ELLIOTT3 = { w2Retrace: [0.382, 0.786], w4Retrace: [0.236, 0.618], bandAtr: 0.5, minBars: 60 };
var r2 = (x) => Math.round(x * 100) / 100;
var candlesOf = (bars) => bars.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume }));
var labelOf = (sc) => `${TEMPLATE_TITLE[sc.template]} ${sc.dir > 0 ? "t\u0103ng" : "gi\u1EA3m"}${sc.provisional ? " (t\u1EA1m)" : ""}`;
function brokenAt(sc, bars) {
  const from = String(sc.anchors[sc.anchors.length - 1].time).slice(0, 10), inv = sc.invalidation.price;
  const past = (x) => sc.dir > 0 ? x < inv : x > inv;
  return bars.find((b) => b.date > from && past(sc.dir > 0 ? b.low : b.high) || b.date === from && past(b.close))?.date ?? null;
}
function primaryOf(bars, frame, alive) {
  if (bars.length < ELLIOTT3.minBars) return null;
  const candles = candlesOf(bars), tree = buildWaveTree(candles);
  const scs = scenariosFromTree(tree, candles);
  const position = describePosition(tree), dead = [];
  if (!alive) return { sc: scs.find((s2) => s2.role === "primary") ?? scs[0] ?? null, position, dead };
  for (const sc of scs) {
    const date = brokenAt(sc, alive);
    if (!date) return { sc, position, dead };
    dead.push({ frame, label: labelOf(sc), price: r2(sc.invalidation.price), side: sc.dir > 0 ? "below" : "above", date });
  }
  return { sc: null, position, dead };
}
function viewOf(p) {
  if (!p) return null;
  const sc = p.sc;
  return {
    label: sc ? labelOf(sc) : p.dead.length ? "Ch\u01B0a c\xF3 k\u1ECBch b\u1EA3n c\xF2n hi\u1EC7u l\u1EF1c" : "Ch\u01B0a c\xF3 k\u1ECBch b\u1EA3n",
    position: p.position,
    template: sc?.template ?? null,
    dir: sc ? sc.dir > 0 ? "up" : "down" : null,
    provisional: !!sc?.provisional
  };
}
function elliott3(daily, a, opts = {}) {
  const t = daily.length - 1, R3 = a.D.r;
  const dp = primaryOf(daily, "day", opts.alive ? daily : null);
  const wi = a.ribbon.wIdx[t] ?? -1;
  const wb = wi >= 0 ? a.W.r.bars.slice(0, wi + 1) : [];
  const wp = wi >= 0 ? primaryOf(wb, "week", opts.alive ? [...wb, ...daily.filter((b) => b.date > wb[wi].date)] : null) : null;
  const day5 = viewOf(dp), week = viewOf(wp), sc = dp?.sc ?? null;
  let waveEnd = null;
  if (sc && (sc.template === "wave3" || sc.template === "wave5")) {
    const isW2 = sc.template === "wave3", an = sc.anchors;
    const e = an[an.length - 1], s0 = an[an.length - 3], s1 = an[an.length - 2];
    if (e && s0 && s1) {
      const leg = Math.abs(s1.price - s0.price), retrace = leg > 0 ? Math.abs(s1.price - e.price) / leg : null;
      const ti = daily.findIndex((b) => b.date === String(e.time).slice(0, 10));
      const [lo, hi] = isW2 ? ELLIOTT3.w2Retrace : ELLIOTT3.w4Retrace;
      const i = ti >= 0 ? ti : t;
      const e1 = isW2 ? R3.ema50[i] : R3.ema21[i], e2 = isW2 ? R3.ema100[i] : R3.ema50[i], at2 = R3.atr[i];
      const band = [e1, e2, at2].every(Number.isFinite) ? [Math.min(e1, e2) - ELLIOTT3.bandAtr * at2, Math.max(e1, e2) + ELLIOTT3.bandAtr * at2] : null;
      waveEnd = {
        wave: isW2 ? "2" : "4",
        price: r2(e.price),
        date: ti >= 0 ? daily[ti].date : null,
        retrace: retrace == null ? null : r2(retrace),
        inFibZone: retrace == null ? null : retrace >= lo && retrace <= hi,
        inEmaBand: band ? e.price >= band[0] && e.price <= band[1] : null,
        band: band ? [r2(band[0]), r2(band[1])] : null,
        bandName: isW2 ? "EMA50\u2013EMA100" : "EMA21\u2013EMA50"
      };
    }
  }
  const confluence = waveEnd && waveEnd.inFibZone && waveEnd.inEmaBand ? "strong" : waveEnd && (waveEnd.inFibZone || waveEnd.inEmaBand) ? "partial" : "none";
  const nested3 = day5?.template === "wave3" && week?.template === "wave3" && day5.dir === week.dir ? day5.dir : null;
  const relation = !day5?.dir || !week?.dir ? "unclear" : day5.dir === week.dir ? "aligned" : week.template === "wave3" || week.template === "wave5" ? "pullback" : "counter";
  const relationText = relation === "aligned" ? `Ng\xE0y v\xE0 Tu\u1EA7n c\xF9ng chi\u1EC1u ${day5.dir === "up" ? "t\u0103ng" : "gi\u1EA3m"}` : relation === "pullback" ? "Ng\xE0y \u0111ang \u0111i\u1EC1u ch\u1EC9nh ng\u01B0\u1EE3c chi\u1EC1u s\xF3ng \u0111\u1EA9y c\u1EE7a Tu\u1EA7n" : relation === "counter" ? "Ng\xE0y ng\u01B0\u1EE3c chi\u1EC1u Tu\u1EA7n" : "Ch\u01B0a \u0111\u1EE7 k\u1ECBch b\u1EA3n \u1EDF m\u1ED9t trong hai khung";
  const inv = sc ? { price: r2(sc.invalidation.price), side: sc.dir > 0 ? "below" : "above", reason: sc.invalidation.text } : null;
  const pl = a.D.dow.protectedLow[t], at = R3.atr[t];
  const stopAgreement = inv && inv.side === "below" && Number.isFinite(pl) && at > 0 ? { elliott: inv.price, dow: r2(pl), gapAtr: r2((pl - inv.price) / at) } : null;
  return {
    day: day5,
    week,
    relation,
    relationText,
    nested3,
    waveEnd,
    confluence,
    trigger: sc ? { price: r2(sc.trigger.price), text: sc.trigger.text } : null,
    invalidation: inv,
    stopAgreement,
    targets: (sc?.targets ?? []).slice(0, 3).map((x) => ({ label: x.label, price: r2(x.price) })),
    ...dp?.dead.length || wp?.dead.length ? { dead: [...dp?.dead ?? [], ...wp?.dead ?? []] } : {}
  };
}

// src/lib/quant-core/mtf3/levels.ts
var LEVELS = { tolAtr: 0.6, weight: { D: 1, W: 2, M: 3 }, maxLevels: 8, lookbackD: 500 };
function points(f, upTo, fromDate) {
  const out = [];
  for (const s2 of f.minor) {
    if (s2.confirmedIndex > upTo) continue;
    const date = f.r.bars[s2.index].date;
    if (fromDate && date < fromDate) continue;
    out.push({ price: s2.price, kind: s2.kind, tf: f.tf, date });
  }
  return out;
}
function levelsAt(a, t) {
  const D = a.D, atr4 = D.r.atr[t], close = D.r.bars[t].close;
  if (!(atr4 > 0)) return [];
  const fromD = D.r.bars[Math.max(0, t - LEVELS.lookbackD)].date;
  const wi = a.ribbon.wIdx[t] ?? -1, mi = a.ribbon.mIdx[t] ?? -1;
  const pts3 = [
    ...points(D, t, fromD),
    ...wi >= 0 ? points(a.W, wi, null) : [],
    ...mi >= 0 ? points(a.M, mi, null) : []
  ].sort((x, y) => x.price - y.price);
  const tol = LEVELS.tolAtr * atr4, clusters = [];
  for (const p of pts3) {
    const c = clusters[clusters.length - 1];
    if (c && Math.abs(p.price - avg(c.map((x) => x.price))) <= tol) c.push(p);
    else clusters.push([p]);
  }
  const out = [];
  for (const c of clusters) {
    const strength = c.reduce((s2, p) => s2 + LEVELS.weight[p.tf], 0);
    if (c.length < 2 && !c.some((p) => p.tf === "M")) continue;
    const price = avg(c.map((p) => p.price)), role2 = price < close ? "support" : "resistance";
    const highs = c.filter((p) => p.kind === "H").length, lows = c.length - highs;
    const flipped = role2 === "support" && highs > 0 && highs >= lows || role2 === "resistance" && lows > 0 && lows >= highs;
    out.push({
      price: r22(price),
      lo: r22(Math.min(...c.map((p) => p.price))),
      hi: r22(Math.max(...c.map((p) => p.price))),
      strength,
      touches: c.length,
      frames: [...new Set(c.map((p) => p.tf))].sort(),
      role: role2,
      flipped,
      lastTouch: c.map((p) => p.date).sort().pop()
    });
  }
  const half = LEVELS.maxLevels / 2;
  const pickSide = (side2) => out.filter((l) => l.role === side2).sort((x, y) => y.strength - x.strength || Math.abs(x.price - close) - Math.abs(y.price - close)).slice(0, half);
  return [...pickSide("resistance"), ...pickSide("support")].sort((x, y) => y.price - x.price);
}
function htfResistanceNear(levels, close, atr4, atrs = 1) {
  return levels.filter((l) => l.role === "resistance" && (l.frames.includes("W") || l.frames.includes("M")) && l.touches >= 2 && l.lo > close && l.lo <= close + atrs * atr4).sort((x, y) => x.lo - y.lo)[0] ?? null;
}
var avg = (xs) => xs.reduce((s2, x) => s2 + x, 0) / xs.length;
var r22 = (x) => Math.round(x * 100) / 100;

// src/lib/quant-core/mtf3/bases.ts
var BASE = {
  minBars: 15,
  maxBars: 325,
  minDepth: 0.08,
  maxDepth: 0.35,
  maxDepthFirst: 0.5,
  vcpRatio: 0.75,
  dryUp: 0.75,
  breakoutVol: 1.4,
  volAvg: 50,
  dryWindow: 10,
  flatDepth: 0.15,
  vRecover: 0.8,
  vTimeFrac: 0.25,
  undercutBars: 3,
  breakoutLookback: 10
};
var BASE_PATTERN_LABEL = {
  VCP: "VCP \xB7 thu h\u1EB9p bi\u1EBFn \u0111\u1ED9ng",
  FLAT: "N\u1EC1n ph\u1EB3ng",
  CUP_HANDLE: "C\u1ED1c tay c\u1EA7m",
  DOUBLE_BOTTOM: "\u0110\xE1y \u0111\xF4i (W)",
  TRIANGLE: "Tam gi\xE1c h\u1ED9i t\u1EE5",
  RECTANGLE: "H\u1ED9p ch\u1EEF nh\u1EADt",
  GENERIC: "N\u1EC1n gi\xE1"
};
var avg2 = (xs) => xs.length ? xs.reduce((s2, x) => s2 + x, 0) / xs.length : NaN;
function volAvgAt(bars, i, n) {
  const from = Math.max(0, i - n + 1);
  return avg2(bars.slice(from, i + 1).map((b) => b.volume));
}
function leftHighAt(bars, minor, t) {
  let best = null, maxAfter = -Infinity;
  const hs = minor.filter((s2) => s2.kind === "H" && s2.confirmedIndex <= t);
  let k = t;
  for (let h = hs.length - 1; h >= 0; h--) {
    const s2 = hs[h];
    if (t - s2.index + 1 > BASE.maxBars) break;
    for (; k > s2.index; k--) maxAfter = Math.max(maxAfter, bars[k].high);
    if (s2.price >= maxAfter && (!best || s2.price > best.price)) best = s2;
  }
  return best;
}
function classify(bars, b) {
  if (b.vcp) return "VCP";
  const seg = bars.slice(b.start, b.end + 1), n = seg.length;
  if (b.depth <= BASE.flatDepth) {
    const top = b.leftHigh, bot = b.low;
    const nearTop = b.contractions.filter((c) => c.hi >= top * 0.985).length, nearBot = b.contractions.filter((c) => c.lo <= bot * 1.015).length;
    return nearTop >= 2 && nearBot >= 2 ? "RECTANGLE" : "FLAT";
  }
  const pos = (b.lowIndex - b.start) / Math.max(1, n - 1);
  const last = b.contractions[b.contractions.length - 1];
  if (pos > 0.25 && pos < 0.75 && last && last.hiIndex > b.lowIndex && last.hi >= b.leftHigh * 0.85 && last.depth <= 0.12 && last.lo > (b.leftHigh + b.low) / 2) return "CUP_HANDLE";
  const lows = [...b.contractions].sort((x, y) => x.lo - y.lo);
  if (lows.length >= 2 && Math.abs(lows[1].lo / lows[0].lo - 1) <= 0.03 && Math.abs(lows[1].loIndex - lows[0].loIndex) >= 10) return "DOUBLE_BOTTOM";
  const cs = b.contractions;
  if (cs.length >= 3 && cs.every((c, i) => i === 0 || c.hi < cs[i - 1].hi && c.lo > cs[i - 1].lo)) return "TRIANGLE";
  return "GENERIC";
}
function baseAt2(f, t) {
  const bars = f.r.bars;
  if (t < BASE.minBars) return null;
  const lh = leftHighAt(bars, f.minor, t);
  if (lh) return baseCore(f, lh, t, t);
  for (let j = t - 1; j >= Math.max(BASE.minBars, t - BASE.breakoutLookback); j--) {
    const lj = leftHighAt(bars, f.minor, j);
    if (!lj) continue;
    const b = baseCore(f, lj, j, t);
    return b.breakout ? b : null;
  }
  return null;
}
function baseCore(f, lh, end, scanTo) {
  const bars = f.r.bars, t = end;
  const start = lh.index, nb = end - start + 1;
  let low = Infinity, lowIndex = start;
  for (let i = start; i <= end; i++) if (bars[i].low < low) {
    low = bars[i].low;
    lowIndex = i;
  }
  const depth = (lh.price - low) / lh.price;
  const sw = f.minor.filter((s2) => s2.index >= start && s2.confirmedIndex <= t);
  const contractions = [];
  for (let k = 0; k < sw.length - 1; k++) {
    if (sw[k].kind === "H" && sw[k + 1].kind === "L") contractions.push({ hiIndex: sw[k].index, hi: sw[k].price, loIndex: sw[k + 1].index, lo: sw[k + 1].price, depth: (sw[k].price - sw[k + 1].price) / sw[k].price });
  }
  const vcp = contractions.length >= 2 && contractions.every((c, i) => i === 0 || c.depth <= BASE.vcpRatio * contractions[i - 1].depth);
  const lastC = contractions[contractions.length - 1];
  const pivotIdx = lastC ? lastC.hiIndex : start, pivot = lastC ? lastC.hi : lh.price;
  const v50 = volAvgAt(bars, end, BASE.volAvg), v10 = volAvgAt(bars, end, BASE.dryWindow);
  const dryUp = v50 > 0 ? v10 / v50 : null;
  const undercuts = [];
  const lowsIn = sw.filter((s2) => s2.kind === "L");
  for (const L of lowsIn) {
    for (let i = L.confirmedIndex + 1; i <= end; i++) {
      if (bars[i].low < L.price) {
        for (let j = i; j <= Math.min(end, i + BASE.undercutBars); j++) if (bars[j].close > L.price) {
          undercuts.push(i);
          break;
        }
        break;
      }
    }
  }
  const recovered = (bars[end].close - low) / Math.max(1e-9, lh.price - low);
  const vShape = recovered > BASE.vRecover && end - lowIndex < BASE.vTimeFrac * nb;
  const weeks = Math.round(nb / 5);
  const lastDepth = lastC ? lastC.depth : depth;
  const footprint = `${weeks}W ${Math.round(depth * 100)}/${Math.round(lastDepth * 100)} ${contractions.length}T`;
  const core = { start, end, bars: nb, weeks, leftHigh: lh.price, low, lowIndex, depth, contractions, vcp, footprint, pivot, pivotIndex: pivotIdx, dryUp: dryUp == null ? null : Math.round(dryUp * 100) / 100, dry: dryUp != null && dryUp <= BASE.dryUp, undercuts, vShape };
  let baseCount = null;
  if (f.stage.stage[t] === "S2") {
    let s2 = t;
    while (s2 > 0 && f.stage.stage[s2 - 1] === "S2") s2--;
    let n = 0;
    for (const h of f.minor) if (h.kind === "H" && h.confirmedIndex <= t && h.index >= s2 && h.index < start) n++;
    baseCount = Math.min(n, 9) + 1;
  }
  const maxDepth = baseCount === 1 ? BASE.maxDepthFirst : BASE.maxDepth;
  const reasons = [];
  if (nb < BASE.minBars) reasons.push(`n\u1EC1n m\u1EDBi ${nb} phi\xEAn (< ${BASE.minBars})`);
  if (nb > BASE.maxBars) reasons.push("n\u1EC1n qu\xE1 d\xE0i");
  if (depth < BASE.minDepth) reasons.push(`n\xF4ng ${Math.round(depth * 100)}% (< 8%)`);
  if (depth > maxDepth) reasons.push(`s\xE2u ${Math.round(depth * 100)}% (> ${Math.round(maxDepth * 100)}%)`);
  if (vShape) reasons.push("n\xE9n th\u1EDDi gian ch\u1EEF V");
  let breakout = null;
  for (let i = Math.max(pivotIdx + 1, scanTo - BASE.breakoutLookback); i <= scanTo; i++) {
    const va = volAvgAt(bars, i - 1, BASE.volAvg);
    if (bars[i].close > pivot && bars[i - 1].close <= pivot && va > 0 && bars[i].volume >= BASE.breakoutVol * va) {
      breakout = { index: i, volRatio: Math.round(bars[i].volume / va * 100) / 100 };
      break;
    }
  }
  return { ...core, valid: reasons.length === 0, reasons, pattern: classify(bars, core), baseCount, breakout };
}
var px3 = (x) => Math.round(x * 100) / 100;
function compactBase(f, b) {
  if (!b) return null;
  const d = (i) => f.r.bars[i].date;
  return {
    from: d(b.start),
    to: d(b.end),
    bars: b.bars,
    weeks: b.weeks,
    leftHigh: px3(b.leftHigh),
    low: px3(b.low),
    lowDate: d(b.lowIndex),
    depthPct: Math.round(b.depth * 1e3) / 10,
    contractions: b.contractions.map((c) => ({ hiDate: d(c.hiIndex), hi: px3(c.hi), loDate: d(c.loIndex), lo: px3(c.lo), depthPct: Math.round(c.depth * 1e3) / 10 })),
    vcp: b.vcp,
    footprint: b.footprint,
    pivot: px3(b.pivot),
    pivotDate: d(b.pivotIndex),
    dryUp: b.dryUp,
    dry: b.dry,
    undercuts: b.undercuts.map(d),
    vShape: b.vShape,
    valid: b.valid,
    reasons: b.reasons,
    pattern: b.pattern,
    patternLabel: BASE_PATTERN_LABEL[b.pattern],
    baseCount: b.baseCount,
    breakout: b.breakout ? { date: d(b.breakout.index), volRatio: b.breakout.volRatio } : null
  };
}
function compactBases3(a) {
  const t = a.D.r.bars.length - 1, wi = a.ribbon.wIdx[t] ?? -1;
  return {
    D: t >= 0 ? compactBase(a.D, baseAt2(a.D, t)) : null,
    W: wi >= 0 ? compactBase(a.W, baseAt2(a.W, wi)) : null,
    levels: t >= 0 ? levelsAt(a, t) : []
  };
}

// src/lib/quant-core/mtf3/decision3.ts
var DECISION = { overAtr: 3, htfAtr: 1, extendedPct: 90, extendedAge: 40, lateAtr: 1.5, stopBufAtr: 0.25, minStopAtr: 1, minRr: 2, bandAtr: 0.25, bandLookback: 10, breakoutFresh: 3 };
var SETUP_LABEL = {
  pullback: "Mua \u0111i\u1EC1u ch\u1EC9nh \u2014 ch\xE2n d\u01B0\u1EDBi \u0111\u1ED5i theo ch\xE2n tr\xEAn",
  breakout: "Ph\xE1 v\u1EE1 n\u1EC1n trong giai \u0111o\u1EA1n 2",
  expansion: "N\xE9n \u2192 m\u1EDF r\u1ED9ng theo x\u1EBFp l\u1EDBp",
  reversal: "\u0110\u1EA3o chi\u1EC1u \u2014 \u0111\u1ED5i t\xEDnh ch\u1EA5t \u2191 sau n\u1EC1n"
};
var GATE_LABEL = {
  over: "Qu\xE1 \u0111\xE0: l\u1EC7ch \u2265 3 ATR tr\xEAn EMA50",
  htfResistance: "Kh\xE1ng c\u1EF1 Tu\u1EA7n / Th\xE1ng ngay ph\xEDa tr\xEAn (\u2264 1 ATR)",
  spent: "D\u1EA3i MA \u0111\xE3 m\u1EDF h\u1EBFt (\u2265 90%) v\xE0 x\u1EBFp l\u1EDBp \u2265 40 phi\xEAn",
  againstWeek: "Ng\u01B0\u1EE3c khung Tu\u1EA7n (Tu\u1EA7n gi\u1EA3m / t\u0103ng \u0111\xE3 g\xE3y)"
};
var r23 = (x) => Math.round(x * 100) / 100;
function decisionAt(a, t, elliottTarget = null, opts = {}) {
  const D = a.D, R3 = D.r, c = R3.bars[t].close, atr4 = R3.atr[t];
  const wi = a.ribbon.wIdx[t] ?? -1, wState = wi >= 0 ? a.W.dow.state[wi] : null;
  const trig = mtfTriggerAt(a, t);
  let touched = false;
  for (let j = Math.max(0, t - DECISION.bandLookback); j <= t && !touched; j++) {
    const top = Math.max(R3.ema21[j], R3.ema50[j]);
    if (Number.isFinite(top) && R3.bars[j].low <= top + DECISION.bandAtr * R3.atr[j]) touched = true;
  }
  const pullback = trig.side === "L" && touched;
  const base = baseAt2(D, t);
  const freshBreak = !!base?.breakout && t - base.breakout.index <= DECISION.breakoutFresh;
  const breakout = D.stage.stage[t] === "S2" && !!base && base.valid && (base.baseCount ?? 1) <= 3 && freshBreak && (base.vcp || base.depth <= 0.15);
  let exp = false;
  for (let j = Math.max(0, t - 3); j <= t; j++) if (R3.expand[j] === 1) exp = true;
  const expansion = exp && wState !== "DOWN" && wState !== "BROKEN_UP";
  let choch = false;
  for (let j = Math.max(0, t - 5); j <= t; j++) if (D.dow.event[j] === "CHOCH_UP") choch = true;
  const reversal = choch && D.stage.stage[t] === "S1" && wState !== "DOWN";
  const setups = [
    { key: "pullback", on: pullback, why: trig.side === "L" ? touched ? "Tu\u1EA7n t\u0103ng + Ng\xE0y \u0111\u1ED5i t\xEDnh ch\u1EA5t \u2191, v\u1EEBa ch\u1EA1m d\u1EA3i EMA21\u201350" : "C\xF3 \u0111\u1ED3ng pha nh\u01B0ng ch\u01B0a v\u1EC1 d\u1EA3i EMA21\u201350" : "Ch\u01B0a c\xF3 \u0111\u1ED3ng pha Tu\u1EA7n \xD7 Ng\xE0y" },
    { key: "breakout", on: breakout, why: !base ? "Ch\u01B0a c\xF3 n\u1EC1n" : freshBreak ? D.stage.stage[t] !== "S2" ? "Ph\xE1 v\u1EE1 nh\u01B0ng kh\xF4ng \u1EDF giai \u0111o\u1EA1n 2" : base.valid ? `Ph\xE1 v\u1EE1 ${base.footprint}` : `N\u1EC1n ch\u01B0a \u0111\u1EA1t: ${base.reasons.join(", ")}` : `\u0110ang trong n\u1EC1n \u2014 pivot ${r23(base.pivot)}` },
    { key: "expansion", on: expansion, why: exp ? "D\u1EA3i EMA v\u1EEBa tho\xE1t n\xE9n v\xE0 m\u1EDF r\u1ED9ng theo x\u1EBFp l\u1EDBp t\u0103ng" : `D\u1EA3i ${R3.phase[t] === "squeeze" ? "\u0111ang n\xE9n \u2014 ch\u1EDD bung" : "ch\u01B0a c\xF3 s\u1EF1 ki\u1EC7n m\u1EDF r\u1ED9ng"}` },
    { key: "reversal", on: reversal, why: choch ? `\u0110\u1ED5i t\xEDnh ch\u1EA5t \u2191 khi giai \u0111o\u1EA1n ${D.stage.stage[t]}` : "Ch\u01B0a \u0111\u1ED5i t\xEDnh ch\u1EA5t \u2191" }
  ].map((s2) => ({ ...s2, label: SETUP_LABEL[s2.key] }));
  const active = setups.find((s2) => s2.on)?.key ?? null;
  const lv = levelsAt(a, t), res = Number.isFinite(atr4) ? htfResistanceNear(lv, c, atr4, DECISION.htfAtr) : null;
  const gates = [
    { key: "over", hit: R3.dev50[t] >= DECISION.overAtr, detail: Number.isFinite(R3.dev50[t]) ? `l\u1EC7ch ${r23(R3.dev50[t])} ATR` : null },
    { key: "htfResistance", hit: !!res, detail: res ? `${res.frames.join("/")} ${r23(res.price)} (${res.touches} l\u1EA7n ch\u1EA1m)` : null },
    { key: "spent", hit: (R3.widthPct[t] ?? 0) >= DECISION.extendedPct && R3.orderAge[t] >= DECISION.extendedAge, detail: R3.widthPct[t] != null ? `d\u1EA3i ${Math.round(R3.widthPct[t])}% \xB7 x\u1EBFp l\u1EDBp ${R3.orderAge[t]} phi\xEAn` : null },
    { key: "againstWeek", hit: wState === "DOWN" || wState === "BROKEN_UP", detail: wState }
  ].map((g) => ({ ...g, label: GATE_LABEL[g.key] }));
  let plan = null;
  if (Number.isFinite(atr4) && atr4 > 0) {
    const pl = D.dow.protectedLow[t], lastLow = D.dow.lastLow[t];
    const baseStop = active === "breakout" && base?.contractions.length ? base.contractions[base.contractions.length - 1].lo : NaN;
    const [stopRef, stopBasis] = Number.isFinite(baseStop) ? [baseStop, "\u0111\xE1y nh\u1ECBp co cu\u1ED1i c\u1EE7a n\u1EC1n"] : Number.isFinite(pl) && pl < c ? [pl, "\u0111\xE1y b\u1EA3o v\u1EC7 (\u62BC\u3057\u5B89\u5024)"] : Number.isFinite(lastLow) && lastLow < c ? [lastLow, "\u0111\xE1y s\xF3ng g\u1EA7n nh\u1EA5t"] : [NaN, ""];
    if (Number.isFinite(stopRef)) {
      const stop = Math.min(stopRef - DECISION.stopBufAtr * atr4, c - DECISION.minStopAtr * atr4), risk = c - stop;
      const lvT = lv.filter((l) => l.role === "resistance" && l.lo > c).sort((x, y) => x.lo - y.lo)[0] ?? null;
      const [target1, t1Basis] = lvT ? [lvT.lo, `kh\xE1ng c\u1EF1 ${lvT.frames.join("/")} ${r23(lvT.price)}`] : [c + 2 * risk, "2R (kh\xF4ng c\xF3 m\u1EE9c c\u1EA3n ph\xEDa tr\xEAn)"];
      const rr1 = r23(risk > 0 ? (target1 - c) / risk : 0);
      const t2Def = c + 3 * risk, t2 = elliottTarget != null && elliottTarget > target1 ? elliottTarget : opts.orderedTargets && t2Def <= target1 ? target1 + risk : t2Def;
      plan = { entry: r23(c), stop: r23(stop), stopBasis, target1: r23(target1), target1Basis: t1Basis, target2: r23(t2), rr1, ok: rr1 >= DECISION.minRr, trail: Number.isFinite(pl) ? r23(pl) : null };
    }
  }
  const trigPrice = active === "breakout" && base ? base.pivot : D.dow.lastHigh[t];
  const late = !!active && Number.isFinite(trigPrice) && Number.isFinite(atr4) && c - trigPrice > DECISION.lateAtr * atr4;
  const blocked = gates.some((g) => g.hit) || plan != null && !plan.ok || late;
  const state = active ? blocked ? "blocked" : "setup" : "wait";
  const firstGate = gates.find((g) => g.hit);
  const headline = state === "setup" ? `\u0110\u1EE7 \u0111i\u1EC1u ki\u1EC7n m\xF4 t\u1EA3: ${SETUP_LABEL[active]}` : state === "blocked" ? `C\xF3 thi\u1EBFt l\u1EADp nh\u01B0ng KH\xD4NG n\xEAn v\xE0o: ${firstGate ? firstGate.label : late ? "\u0111\xE3 qu\xE1 mu\u1ED9n (> 1,5 ATR kh\u1ECFi \u0111i\u1EC3m k\xEDch ho\u1EA1t)" : `R:R ${plan?.rr1 ?? "\u2014"} < 2`}` : "Ch\u1EDD \u2014 ch\u01B0a c\xF3 thi\u1EBFt l\u1EADp n\xE0o";
  return { setups, gates, active, late, plan, state, headline };
}

// src/lib/quant-core/mtf3/doc.ts
function buildStructure3(daily, opts = {}) {
  const win2 = opts.window ?? 260;
  const a = analyze3(daily), r3 = a.ribbon, t = daily.length - 1;
  let ew = null;
  if (opts.elliott !== false) {
    try {
      ew = elliott3(daily, a, { alive: opts.elliottAlive });
    } catch (e) {
      ew = { error: e.message };
    }
  }
  const target = ew && !("error" in ew) && ew.day?.dir === "up" ? ew.targets[0]?.price ?? null : null;
  return {
    version: MTF3_VERSION,
    asOf: daily[t].date,
    bars: { D: r3.D.bars.length, W: r3.W.bars.length, M: r3.M.bars.length },
    ribbon: compactRibbon3(r3, { window: win2 }),
    structure: compactStructure3(a, { window: win2 }),
    elliott: ew,
    bases: compactBases3(a),
    decision: decisionAt(a, t, target, { orderedTargets: opts.elliottAlive })
  };
}

// src/lib/quant-core/base-map/clean.ts
var px4 = (x) => Number.isFinite(x) && x > 0;
function cleanBars(input) {
  const badDates = [], unsortedDates = [], kept = [];
  let maxSeen = "", newest = "";
  for (let i = 0; i < input.length; i++) {
    const b = input[i], date = typeof b?.date === "string" && /^\d{4}-\d{2}-\d{2}/.test(b.date) ? b.date : "";
    if (date > newest) newest = date;
    if (!date || !px4(b.open) || !px4(b.high) || !px4(b.low) || !px4(b.close) || b.high < b.low) {
      badDates.push(date || `n\u1EBFn th\u1EE9 ${i + 1}`);
      continue;
    }
    if (date <= maxSeen) unsortedDates.push(date);
    else maxSeen = date;
    kept.push(i);
  }
  if (unsortedDates.length) kept.sort((x, y) => input[x].date < input[y].date ? -1 : input[x].date > input[y].date ? 1 : x - y);
  const source = kept.filter((i, k) => k === kept.length - 1 || input[kept[k + 1]].date !== input[i].date);
  const bars = source.map((i) => {
    const b = input[i];
    return { date: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: Number.isFinite(b.volume) && b.volume > 0 ? b.volume : 0 };
  });
  return { bars, source, badDates, unsortedDates, lastKept: bars.length > 0 && bars[bars.length - 1].date === newest };
}

// src/lib/quant-core/base-map/steps.ts
var STEPS_VERSION = "bm-steps-1.0";
var STEP_RULE = Object.freeze({
  /** Bước 1: đóng cửa hôm trước ≤ phần này của đỉnh 252 phiên. */
  lowPart: 0.75,
  highBars: 252,
  lowBars: 60,
  lowAge: 10,
  up: 1.02,
  ma: 50,
  belowIn: 5,
  vol1: 2,
  volAvg: 50,
  /** Bước 2: 10 phiên trước nằm trong biên độ này. */
  boxPct: 0.1,
  boxBars: 10,
  vol2: 1.4,
  /** Bước 3: đóng cửa trên đỉnh số phiên này. */
  breakBars: 120,
  /** Bước 4: lùi khỏi đỉnh rồi vượt lại. */
  backMin: 0.05,
  backMax: 0.2,
  backBarsMin: 5,
  backBarsMax: 40,
  /** Quá số phiên này chưa sang bước kế thì ngừng xét bước mới. */
  waitBars: 120,
  maxBars: 250,
  /** Giá hỏng: bước 1 cách 20%, từ bước 2 cách 8%, từ bước 3 thêm đáy 20 phiên; chỉ nâng. */
  stop1: 0.2,
  stop: 0.08,
  trailBars: 20,
  minBars: 260,
  minValue: 1e10,
  valueBars: 20,
  jumpSlack: 0.035,
  jumpBars: 252
});
var STEP_PART = Object.freeze([5, 10, 25, 50]);
var most = (a, f, from, to) => {
  if (from < 0 || to < from) return NaN;
  let x = a[from];
  for (let j = from + 1; j <= to; j++) x = f(x, a[j]);
  return x;
};
var hiBefore = (d, i, k) => most(d.h, Math.max, i - k, i - 1);
var loBefore = (d, i, k) => most(d.l, Math.min, i - k, i - 1);
var mean = (a, from, to) => {
  if (from < 0 || to < from) return NaN;
  let s2 = 0;
  for (let j = from; j <= to; j++) s2 += a[j];
  return s2 / (to - from + 1);
};
var colsCache = /* @__PURE__ */ new WeakMap();
var colsOf = (doc) => {
  let c = colsCache.get(doc);
  if (!c) {
    c = { h: doc.bars.map((b) => b.high), l: doc.bars.map((b) => b.low), c: doc.bars.map((b) => b.close), value: doc.value };
    colsCache.set(doc, c);
  }
  return c;
};
function buildSteps(input, opts = {}) {
  const cleaned = cleanBars(input).bars, bars = opts.lastClosed === false ? cleaned.slice(0, -1) : cleaned, n = bars.length, R3 = STEP_RULE;
  const limitAt = typeof opts.limit === "function" ? opts.limit : () => typeof opts.limit === "number" ? opts.limit : 0.15;
  const d = { h: bars.map((b) => b.high), l: bars.map((b) => b.low), c: bars.map((b) => b.close), value: bars.map((b) => b.close * b.volume) };
  const ma = d.c.map((_, i) => mean(d.c, i - R3.ma + 1, i)), days = [], chains = [], jumps = [];
  let s2 = null, jump = -Infinity;
  for (let i = 0; i < n; i++) {
    const c = d.c[i], before = i ? d.c[i - 1] : NaN;
    if (i && Math.abs(c / before - 1) > limitAt(bars[i].date) + R3.jumpSlack) {
      jump = i;
      jumps.push(i);
    }
    const avg3 = mean(d.value, i - R3.volAvg, i - 1);
    let ended = null;
    if (s2) {
      if (s2.stage >= 3) s2.stop = Math.max(s2.stop, loBefore(d, i, R3.trailBars));
      ended = c < s2.stop ? "stop" : i - s2.start >= R3.maxBars ? "time" : null;
      if (ended) {
        chains.push({ start: s2.start, end: i, at: s2.at, stop: s2.stop, why: ended });
        s2 = null;
      } else {
        const cur = s2, go = (k) => {
          cur.stage = k;
          cur.last = i;
          cur.at = [...cur.at, i];
          cur.stop = Math.max(cur.stop, (1 - R3.stop) * c);
        };
        let justBroke = false;
        if (cur.stage === 1 && i - cur.last <= R3.waitBars && i - cur.start > R3.boxBars) {
          const hi = hiBefore(d, i, R3.boxBars), lo = loBefore(d, i, R3.boxBars);
          if (hi / lo - 1 <= R3.boxPct && c > hi && d.value[i] >= R3.vol2 * avg3) go(2);
        }
        if (cur.stage === 2 && i - cur.last <= R3.waitBars && c > hiBefore(d, i, R3.breakBars)) {
          go(3);
          cur.peak = i;
          justBroke = true;
        }
        if (cur.stage === 3 && !justBroke && i - cur.last <= R3.waitBars) {
          const top = d.h[cur.peak], k = i - cur.peak;
          if (c > top) {
            const dep = 1 - most(d.l, Math.min, cur.peak, i - 1) / top;
            if (k >= R3.backBarsMin && k <= R3.backBarsMax && dep >= R3.backMin && dep <= R3.backMax) go(4);
          }
          if (d.h[i] > d.h[cur.peak]) cur.peak = i;
        }
      }
    } else if (mean(d.value, i - R3.valueBars + 1, i) >= R3.minValue && i >= R3.minBars && i - jump >= R3.jumpBars) {
      const near2 = lowestAt(d, i, R3.lowBars);
      let below = false;
      for (let j = i - R3.belowIn; j < i; j++) if (d.c[j] <= ma[j]) below = true;
      if (before <= R3.lowPart * hiBefore(d, i, R3.highBars) && i - near2 >= R3.lowAge && c >= R3.up * before && c > ma[i] && below && d.value[i] >= R3.vol1 * avg3) s2 = { start: i, stage: 1, last: i, at: [i], stop: (1 - R3.stop1) * c, peak: -1 };
    }
    days.push(s2 ? { stage: s2.stage, stop: s2.stage >= 3 ? Math.max(s2.stop, loBefore(d, i + 1, R3.trailBars)) : s2.stop, at: s2.at, last: s2.last, peak: s2.peak, ended: null } : { stage: 0, stop: null, at: [], last: -1, peak: -1, ended });
  }
  if (s2) chains.push({ start: s2.start, end: n - 1, at: s2.at, stop: days[n - 1].stop, why: "open" });
  return { version: STEPS_VERSION, dates: bars.map((b) => b.date), bars, value: d.value, days, chains, jumps };
}
function lowestAt(d, i, k) {
  let at = i - k;
  for (let j = at + 1; j < i; j++) if (d.l[j] < d.l[at]) at = j;
  return at;
}
var lastEnded = (doc, i) => {
  for (let k = doc.chains.length - 1; k >= 0; k--) if (doc.chains[k].why !== "open" && doc.chains[k].end <= i) return doc.chains[k];
  return null;
};
function nextStep(doc, i) {
  const R3 = STEP_RULE, day5 = doc.days[i], d = colsOf(doc), j = i + 1, none = (need) => ({ level: null, value: null, need });
  if (!day5?.stage) return null;
  if (day5.stage === 4) return none({ code: "full" });
  if (j - day5.last > R3.waitBars) return none({ code: "waited" });
  if (day5.stage === 1) {
    if (j - day5.at[0] <= R3.boxBars) return none({ code: "young", more: R3.boxBars + 1 - (j - day5.at[0]) });
    const hi = hiBefore(d, j, R3.boxBars), width = hi / loBefore(d, j, R3.boxBars) - 1;
    return width <= R3.boxPct ? { level: hi, value: R3.vol2 * mean(d.value, j - R3.volAvg, j - 1), need: { code: "tight", width } } : none({ code: "wide", width });
  }
  if (day5.stage === 2) return { level: hiBefore(d, j, R3.breakBars), value: null, need: { code: "break" } };
  const top = d.h[day5.peak], k = j - day5.peak, depth = 1 - most(d.l, Math.min, day5.peak, i) / top;
  if (depth > R3.backMax || k > R3.backBarsMax) return none({ code: "spoiled" });
  if (depth < R3.backMin) return none({ code: "shallow", depth });
  return k < R3.backBarsMin ? none({ code: "short", bars: k - 1, more: R3.backBarsMin - k }) : { level: top, value: null, need: { code: "ready", depth } };
}
function stepRow(doc) {
  const i = doc.days.length - 1, day5 = doc.days[i];
  return day5?.stage ? { k: day5.stage, d: doc.dates[day5.last], n: i - day5.last, s: day5.stop, c: doc.bars[i].close, x: nextStep(doc, i)?.level ?? null } : null;
}
function stepEvents(doc, i) {
  const day5 = doc.days[i], out = [];
  if (!day5) return out;
  const d = doc.dates[i], c = doc.bars[i].close;
  if (day5.ended) {
    const ch = lastEnded(doc, i);
    out.push({ d, type: day5.ended, k: ch.at.length, c, s: ch.stop });
  }
  day5.at.forEach((x, k) => {
    if (x === i) out.push({ d, type: "step", k: k + 1, c, s: day5.stop });
  });
  return out;
}

// src/lib/quant-core/wyckoffPro/engine.ts
var WY_PRO_VERSION = "wy-pro-1.0";
var PRO_PARAMS = {
  D: { zigK: 3.5, lookback: 40, minLegAtr: 4, arMinShare: 0.25, climaxVol: 1.8, breakAtr: 0, confirmBars: 1, reclaimBars: 3, minBBars: 15, failBars: 10, eShare: 0.25, bRetrace: 0.5, earlyA: 1, eExitAtr: 1.5 },
  W: { zigK: 3.5, lookback: 26, minLegAtr: 4, arMinShare: 0.25, climaxVol: 1.6, breakAtr: 0, confirmBars: 1, reclaimBars: 2, minBBars: 6, failBars: 4, eShare: 0.25, bRetrace: 0.5, earlyA: 0, eExitAtr: 2 }
};
var WY_PRO_V11_VERSION = "wy-pro-1.1";
var PRO_PARAMS_V11 = { D: { ...PRO_PARAMS.D, g3Week: 2 }, W: { ...PRO_PARAMS.W } };
var kindOf = (stopped, side2) => side2 === "long" ? stopped === "down" ? "accumulation" : "re-accumulation" : side2 === "short" ? stopped === "up" ? "distribution" : "re-distribution" : "undetermined";
function wyckoffPro(bars, tf, params = {}, ctx = {}) {
  const p = { ...PRO_PARAMS[tf], ...params };
  const n = bars.length;
  const atr4 = atrSeries(bars, 14);
  const out = [];
  const at = (i) => atr4[i] || bars[i].high - bars[i].low || 1;
  const medVol = (i) => {
    const w = bars.slice(Math.max(0, i - 50), i).map((b) => b.volume).sort((x, y) => x - y);
    return w.length ? w[w.length >> 1] : 0;
  };
  const makeZig = (kMul) => {
    let dir = 0, hiI = 0, loI = 0;
    return (i) => {
      const b = bars[i];
      if (b.high >= bars[hiI].high && dir >= 0) hiI = i;
      if (b.low <= bars[loI].low && dir <= 0) loI = i;
      const k = kMul * at(i);
      if (dir >= 0 && hiI < i && bars[hiI].high - b.low >= k && (dir === 1 || hiI > loI)) {
        const pv = { kind: "H", index: hiI, price: bars[hiI].high };
        dir = -1;
        loI = hiI + 1;
        for (let j = hiI + 1; j <= i; j++) if (bars[j].low <= bars[loI].low) loI = j;
        return pv;
      }
      if (dir <= 0 && loI < i && b.high - bars[loI].low >= k && (dir === -1 || loI > hiI)) {
        const pv = { kind: "L", index: loI, price: bars[loI].low };
        dir = 1;
        hiI = loI + 1;
        for (let j = loI + 1; j <= i; j++) if (bars[j].high >= bars[hiI].high) hiI = j;
        return pv;
      }
      return null;
    };
  };
  const zig = makeZig(p.zigK);
  const u1 = (p.u1MinorK ?? 0) > 0 && (p.u1MinorK ?? 0) < p.zigK;
  const zigMinor = u1 ? makeZig(p.u1MinorK) : null;
  const g3j = p.g3Jac ?? 0;
  const zigCreek = g3j ? makeZig(p.g3MinorK ?? 1.5) : null;
  const counter = (i, side2) => {
    if (!p.g3Week || !ctx.weekSide) return false;
    const w = ctx.weekSide(i);
    return !!w && w !== side2;
  };
  let cand = null;
  let S = null;
  let arIdx = -1, bFrom = -1, cType = null, sosIdx = -1, eMax = 0, eMaxIdx = -1, reached = false;
  let arProv = null, stDone = false;
  let exc = null;
  let brk = null;
  let lastEnd = -1, lastStart = -1;
  let cExt = -1, testDone = false;
  let creekPts = [], icePts = [];
  const ev = (type, index, price, conf) => S.events.push({ type, index, date: bars[index].date, price, confirmedIndex: conf, confirmedDate: bars[conf].date });
  const setPhase = (ph, idx2) => {
    if (S.phase === ph) return;
    S.phase = ph;
    S.phases.push({ phase: ph, fromIndex: idx2, from: bars[idx2].date });
  };
  let cur = 0;
  const close = (status, idx2) => {
    S.status = status;
    S.endIndex = idx2;
    S.end = bars[idx2].date;
    S.closedIndex = cur;
    lastEnd = idx2;
    lastStart = S.startIndex;
    S = null;
    exc = null;
    brk = null;
  };
  const qualify = (pv) => {
    if (pv.index < lastEnd) return null;
    const from = Math.max(0, pv.index - p.lookback, lastStart + 1);
    let ext = pv.price;
    for (let j = from; j <= pv.index; j++) {
      if (pv.kind === "L") {
        if (bars[j].low < pv.price) return null;
        ext = Math.max(ext, bars[j].high);
      } else {
        if (bars[j].high > pv.price) return null;
        ext = Math.min(ext, bars[j].low);
      }
    }
    const leg = Math.abs(ext - pv.price);
    if (leg < p.minLegAtr * at(pv.index)) return null;
    const vEnd = Math.min(pv.index + 2, cur + 1);
    const vmax = Math.max(...bars.slice(Math.max(0, pv.index - 1), vEnd).map((b) => b.volume));
    let climax = vmax >= p.climaxVol * medVol(pv.index);
    if (!climax && p.u6Vn && tf === "D") {
      const lo = Math.max(1, pv.index - 3);
      let limit = 0;
      for (let j = lo; j <= pv.index; j++) if (Math.abs(bars[j].close / bars[j - 1].close - 1) >= 0.065) limit++;
      const v3 = bars.slice(Math.max(0, pv.index - 1), vEnd).reduce((a, b) => a + b.volume, 0);
      climax = limit >= 2 || v3 >= 1.5 * p.climaxVol * medVol(pv.index);
    }
    return { pv, leg, climax };
  };
  const open = (c, arPv, i) => {
    const down = c.pv.kind === "L";
    let arPrice = arPv?.price ?? c.pv.price;
    if (!arPv) for (let j = c.pv.index + 1; j <= i; j++) arPrice = down ? Math.max(arPrice, bars[j].high) : Math.min(arPrice, bars[j].low);
    S = {
      id: `${tf}-${bars[c.pv.index].date}`,
      stopped: down ? "down" : "up",
      climax: c.climax,
      kind: "undetermined",
      side: null,
      schematic: null,
      startIndex: c.pv.index,
      start: bars[c.pv.index].date,
      createdIndex: i,
      endIndex: null,
      end: null,
      closedIndex: null,
      status: "active",
      support: down ? c.pv.price : arPrice,
      resistance: down ? arPrice : c.pv.price,
      phase: "A",
      phases: [{ phase: "A", fromIndex: c.pv.index, from: bars[c.pv.index].date }],
      events: []
    };
    out.push(S);
    ev(down ? "SC" : "BC", c.pv.index, c.pv.price, i);
    if (arPv) ev("AR", arPv.index, arPv.price, i);
    arIdx = arPv ? arPv.index : -1;
    arProv = arPv ? null : { leg: c.leg };
    bFrom = -1;
    stDone = false;
    cExt = -1;
    testDone = false;
    creekPts = [];
    icePts = [];
    cType = null;
    sosIdx = -1;
    eMax = 0;
    eMaxIdx = -1;
    reached = false;
    exc = null;
    brk = null;
    cand = null;
  };
  if (p.g3Week && !ctx.weekSide) throw new Error("wyckoffPro: g3Week c\u1EA7n ctx.weekSide (b\u1ED1i c\u1EA3nh Tu\u1EA7n) \u2014 kh\xF4ng ch\u1EA1y \xE2m th\u1EA7m nh\u01B0 1.0.");
  for (let i = 0; i < n; i++) {
    cur = i;
    const b = bars[i];
    const pv = zig(i);
    const pm = zigMinor ? zigMinor(i) : null;
    const pvs = u1 ? pm : pv;
    const pc = zigCreek ? zigCreek(i) : null;
    const a = at(i);
    if (!S) {
      if (cand && pv && pv.kind !== cand.pv.kind && pv.index > cand.pv.index && Math.abs(pv.price - cand.pv.price) >= p.arMinShare * cand.leg) {
        open(cand, pv, i);
        continue;
      }
      if (u1 && cand && pm && pm.kind !== cand.pv.kind && pm.index > cand.pv.index && Math.abs(pm.price - cand.pv.price) >= p.arMinShare * cand.leg) {
        open(cand, pm, i);
        continue;
      }
      if (pv) cand = qualify(pv);
      if (cand && cand.climax && p.earlyA && pv === cand.pv) open(cand, null, i);
      continue;
    }
    const s2 = S;
    const down = s2.stopped === "down";
    if (arProv) {
      if (down) s2.resistance = Math.max(s2.resistance, b.high);
      else s2.support = Math.min(s2.support, b.low);
      if (down ? b.close < s2.support : b.close > s2.resistance) {
        close("failed", i);
        arProv = null;
        if (pv) cand = qualify(pv);
        continue;
      }
      const arPv = pv && pv.kind === (down ? "H" : "L") && pv.index > s2.startIndex ? pv : u1 && pm && pm.kind === (down ? "H" : "L") && pm.index > s2.startIndex ? pm : null;
      if (arPv) {
        if (Math.abs(arPv.price - (down ? s2.support : s2.resistance)) < p.arMinShare * arProv.leg) {
          if (arPv === pv) {
            close("failed", i);
            arProv = null;
            cand = qualify(pv);
            continue;
          }
        } else {
          if (down) s2.resistance = arPv.price;
          else s2.support = arPv.price;
          ev("AR", arPv.index, arPv.price, i);
          arIdx = arPv.index;
          arProv = null;
        }
      }
      continue;
    }
    const sup = s2.support, res = s2.resistance, h = res - sup;
    if (s2.phase === "E") {
      const long = s2.side === "long";
      if (long ? b.high > eMax : b.low < eMax) {
        eMax = long ? b.high : b.low;
        eMaxIdx = i;
      }
      if (long ? eMax >= res + h : eMax <= sup - h) reached = true;
      if (reached && p.eExitAtr > 0 && (long ? b.close <= eMax - p.eExitAtr * a : b.close >= eMax + p.eExitAtr * a)) {
        const top = { kind: long ? "H" : "L", index: eMaxIdx, price: eMax };
        close("done", eMaxIdx);
        cand = qualify(top);
        if (cand && cand.climax && p.earlyA) open(cand, null, i);
        continue;
      }
      if (long ? b.close < res : b.close > sup) {
        if (reached) close("done", i);
        else if (p.g3NoFrag) {
          ev(long ? "SOS-fail" : "SOW-fail", i, b.close, i);
          if (!cType) {
            s2.side = null;
            s2.kind = "undetermined";
            s2.schematic = null;
            bFrom = i;
          }
          setPhase(cType ? "C" : "B", i);
          sosIdx = -1;
          eMax = 0;
          eMaxIdx = -1;
        } else {
          ev(long ? "SOS-fail" : "SOW-fail", i, b.close, i);
          close("failed", i);
        }
        continue;
      }
      if (pv && pv.kind === (long ? "H" : "L") && pv.index > sosIdx) {
        const q = qualify(pv);
        if (reached || q) {
          close("done", pv.index);
          cand = q;
        }
      }
      continue;
    }
    if (!stDone && (s2.phase === "A" || s2.phase === "B") && pvs && pvs.kind === (down ? "L" : "H") && pvs.index > arIdx) {
      ev("ST", pvs.index, pvs.price, i);
      stDone = true;
      if (s2.phase === "A") {
        bFrom = pvs.index;
        setPhase("B", pvs.index);
      }
    }
    if (s2.phase === "A" && p.bRetrace > 0 && (down ? b.low <= res - p.bRetrace * h : b.high >= sup + p.bRetrace * h)) {
      bFrom = i;
      setPhase("B", i);
    }
    const ctrUp = !s2.side && counter(i, "long"), ctrDn = !s2.side && counter(i, "short");
    const upOut = b.close > res + (p.breakAtr + (ctrUp ? 0.5 : 0)) * a, dnOut = b.close < sup - (p.breakAtr + (ctrDn ? 0.5 : 0)) * a;
    if (upOut || dnOut) {
      if (brk && brk.up === upOut) brk.count++;
      else brk = { up: upOut, first: i, count: 1 };
    } else brk = null;
    if (brk && brk.count >= p.confirmBars + ((brk.up ? ctrUp : ctrDn) ? 1 : 0)) {
      const up = brk.up, first = brk.first;
      brk = null;
      exc = null;
      if (s2.phase === "D" && s2.side === (up ? "long" : "short")) {
        if (sosIdx < 0) {
          ev(up ? "SOS" : "SOW", first, up ? bars[first].high : bars[first].low, i);
          sosIdx = first;
        }
      } else if (s2.side === (up ? "short" : "long")) {
        ev(cType && s2.phase === "C" ? up ? "UT-fail" : "Spring-fail" : up ? "SOW-fail" : "SOS-fail", first, up ? bars[first].high : bars[first].low, i);
        close("failed", i);
        continue;
      } else {
        s2.side = up ? "long" : "short";
        s2.kind = kindOf(s2.stopped, s2.side);
        s2.schematic = cType ? 1 : 2;
        if (s2.phase === "A" && bFrom < 0) setPhase("B", first);
        ev(up ? "SOS" : "SOW", first, up ? bars[first].high : bars[first].low, i);
        sosIdx = first;
        setPhase("D", first);
      }
    }
    if (!S) continue;
    if (s2.phase === "D") {
      const long = s2.side === "long";
      if (i - sosIdx <= p.failBars && (long ? b.close < res - p.breakAtr * a : b.close > sup + p.breakAtr * a)) {
        ev(long ? "SOS-fail" : "SOW-fail", i, b.close, i);
        if (!cType) {
          s2.side = null;
          s2.kind = "undetermined";
          s2.schematic = null;
        }
        setPhase(cType ? "C" : "B", i);
        sosIdx = -1;
        continue;
      }
      if (pvs && pvs.kind === (long ? "L" : "H") && pvs.index > sosIdx && (long ? pvs.price >= res - 0.5 * h : pvs.price <= sup + 0.5 * h)) ev(long ? "LPS" : "LPSY", pvs.index, pvs.price, i);
      if (sosIdx >= 0 && (long ? b.close >= res + p.eShare * h : b.close <= sup - p.eShare * h)) {
        setPhase("E", i);
        eMax = long ? b.high : b.low;
        eMaxIdx = i;
        reached = false;
      }
      continue;
    }
    if (g3j && (s2.phase === "B" || s2.phase === "C")) {
      if (pc && pc.index > Math.max(s2.startIndex, bFrom)) {
        if (pc.kind === "H" && pc.price <= res && pc.price >= sup + 0.5 * h) creekPts = [...creekPts, pc.price].slice(-3);
        if (pc.kind === "L" && pc.price >= sup && pc.price <= sup + 0.5 * h) icePts = [...icePts, pc.price].slice(-3);
      }
      const med = (xs) => {
        const t = [...xs].sort((x, y) => x - y);
        return t[t.length >> 1];
      };
      const volOk = b.volume >= (p.g3JacVol ?? 1.2) * medVol(i);
      const canLong = s2.phase === "C" ? s2.side === "long" : g3j >= 2 && !s2.side && !counter(i, "long");
      const canShort = s2.phase === "C" ? s2.side === "short" : g3j >= 2 && !s2.side && !counter(i, "short");
      const pc0 = bars[i - 1]?.close ?? b.close;
      const jac = creekPts.length >= 2 && canLong && volOk && b.close > med(creekPts) && pc0 <= med(creekPts) && b.close <= res;
      const ice = !jac && icePts.length >= 2 && canShort && volOk && b.close < med(icePts) && pc0 >= med(icePts) && b.close >= sup;
      if (jac || ice) {
        if (!s2.side) {
          s2.side = jac ? "long" : "short";
          s2.kind = kindOf(s2.stopped, s2.side);
        }
        s2.schematic = cType ? 1 : 2;
        ev(jac ? "JAC" : "ICE-break", i, b.close, i);
        setPhase("D", i);
        sosIdx = -1;
        exc = null;
        continue;
      }
    }
    if (s2.phase === "C" && cType) {
      const long = s2.side === "long";
      if (p.u5SpringVol && !testDone && pvs && pvs.kind === (long ? "L" : "H") && pvs.index > cExt && (long ? pvs.price > bars[cExt].low : pvs.price < bars[cExt].high) && bars[pvs.index].volume < medVol(pvs.index)) {
        ev("Test", pvs.index, pvs.price, i);
        testDone = true;
      }
      if (p.u2DShare && (long ? b.close >= sup + p.u2DShare * h : b.close <= res - p.u2DShare * h)) {
        setPhase("D", i);
        sosIdx = -1;
        continue;
      }
    }
    if (s2.phase === "B" || s2.phase === "C") {
      if (!exc) {
        if (b.low < sup) exc = { up: false, ext: i };
        else if (b.high > res) exc = { up: true, ext: i };
      } else if (exc.up ? b.high > bars[exc.ext].high : b.low < bars[exc.ext].low) exc.ext = i;
      if (exc && (exc.up ? b.close <= res : b.close >= sup)) {
        const x = exc.ext, up = exc.up;
        exc = null;
        const volOk = !p.u5SpringVol || bars[x].volume <= p.u5SpringVol * medVol(x);
        const asC = !cType && s2.phase === "B" && i - x <= p.reclaimBars && x - bFrom >= p.minBBars && volOk && !((p.g3Week ?? 0) >= 2 && counter(i, up ? "short" : "long"));
        if (up) {
          if (asC && s2.stopped === "up") {
            cType = "UTAD";
            cExt = x;
            ev("UTAD", x, bars[x].high, i);
            s2.side = "short";
            s2.kind = kindOf(s2.stopped, "short");
            setPhase("C", x);
          } else {
            ev(s2.stopped === "up" ? "UT" : "UA", x, bars[x].high, i);
            if (p.u3Expand && s2.phase === "B" && !cType) s2.resistance = Math.max(s2.resistance, bars[x].high);
          }
        } else if (asC) {
          cType = "Spring";
          cExt = x;
          ev("Spring", x, bars[x].low, i);
          s2.side = "long";
          s2.kind = kindOf(s2.stopped, "long");
          setPhase("C", x);
        } else {
          ev("ST-B", x, bars[x].low, i);
          if (p.u3Expand && s2.phase === "B" && !cType) s2.support = Math.min(s2.support, bars[x].low);
        }
      }
    }
  }
  const current = out.length && out[out.length - 1].status === "active" ? out[out.length - 1] : null;
  const g3 = !!(p.g3NoFrag || p.g3Jac || p.g3Week);
  return { version: !g3 ? WY_PRO_VERSION : p.g3Week && !p.g3NoFrag && !p.g3Jac ? WY_PRO_V11_VERSION : "wy-pro-g3-thu", tf, params: p, structures: out, current };
}

// src/lib/quant-core/wyckoffPro/dw.ts
function weekKey2(d) {
  const t = /* @__PURE__ */ new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7);
  return t.toISOString().slice(0, 10);
}
function closedWeeks(week, lastDay) {
  const last = week[week.length - 1];
  return last && weekKey2(last.date) === weekKey2(lastDay) && (/* @__PURE__ */ new Date(`${lastDay}T00:00:00Z`)).getUTCDay() !== 5 ? week.slice(0, -1) : week;
}
function linkDayWeek(day5, week, weekBars) {
  const wk = weekBars.map((b) => weekKey2(b.date));
  return day5.structures.map((d) => {
    const k = weekKey2(d.start);
    const w = [...week.structures].reverse().find((s2) => wk[s2.startIndex] <= k && (s2.endIndex == null || k <= wk[s2.endIndex]));
    if (!w) return { dayId: d.id, week: null, relation: "none", knownFrom: null };
    let phaseAtStart = "A";
    for (const p of w.phases) if (wk[p.fromIndex] <= k) phaseAtStart = p.phase;
    const relation = !d.side || !w.side ? "open" : d.side === w.side ? "same" : "opposite";
    return {
      dayId: d.id,
      relation,
      knownFrom: weekBars[w.createdIndex].date > d.start ? weekBars[w.createdIndex].date : d.start,
      week: { id: w.id, kind: w.kind, side: w.side, phaseAtStart, phaseNow: w.phase, status: w.status, support: w.support, resistance: w.resistance, start: w.start, end: w.end }
    };
  });
}
function weekSideFn(week, weekBars, dayBars) {
  const wk = weekBars.map((b) => weekKey2(b.date));
  const memo = /* @__PURE__ */ new Map();
  const atWeek = (k2) => {
    if (memo.has(k2)) return memo.get(k2);
    let side2 = null;
    const closedAt = (x) => x.closedIndex ?? x.endIndex;
    const s2 = [...week.structures].reverse().find((x) => x.createdIndex <= k2 && x.startIndex <= k2 && (closedAt(x) == null || closedAt(x) > k2));
    if (s2) {
      let hadC = false;
      for (const e of [...s2.events].filter((x) => x.confirmedIndex <= k2).sort((a, b) => a.confirmedIndex - b.confirmedIndex)) {
        if (e.type === "Spring" || e.type === "UTAD") {
          hadC = true;
          side2 = e.type === "Spring" ? "long" : "short";
        } else if (e.type === "SOS" || e.type === "JAC") side2 = "long";
        else if (e.type === "SOW" || e.type === "ICE-break") side2 = "short";
        else if (e.type === "Spring-fail" || e.type === "UT-fail") side2 = null;
        else if ((e.type === "SOS-fail" || e.type === "SOW-fail") && !hadC) side2 = null;
      }
    }
    memo.set(k2, side2);
    return side2;
  };
  const kOf = [];
  let k = -1;
  for (const d of dayBars) {
    const dk = weekKey2(d.date);
    while (k + 1 < wk.length && wk[k + 1] < dk) k++;
    kOf.push(k);
  }
  return (i) => kOf[i] != null && kOf[i] >= 0 ? atWeek(kOf[i]) : null;
}

// src/lib/quant-core/wyckoffPro/schematics.ts
var s = (type, label, phase, level, optional) => ({ type, label, phase, level, ...optional ? { optional } : {} });
var WYCKOFF_SCHEMATICS = [
  {
    id: "acc-1",
    name: "T\xEDch lu\u1EF9 #1 (c\xF3 Spring)",
    short: "T\xEDch lu\u1EF9 #1",
    kind: "accumulation",
    side: "long",
    schematic: 1,
    stopped: "down",
    steps: [
      s("PS", "PS", "A", 0.15),
      s("SC", "SC", "A", 0),
      s("AR", "AR", "A", 1),
      s("ST", "ST", "A", 0.08),
      s("UA", "UA trong B", "B", 1.05, true),
      s("ST-B", "ST trong B", "B", -0.04, true),
      s("Spring", "Spring", "C", -0.12),
      s("Test", "Test", "C", 0.05, true),
      s("Creek", "Creek", "D", 0.85),
      s("SOS", "SOS", "D", 1.12),
      s("LPS", "LPS", "D", 0.9),
      s("BU", "BU/LPS", "E", 1.02, true)
    ],
    note: "Sau nh\u1ECBp gi\u1EA3m: SC \u2192 AR \u2192 ST t\u1EA1o range; Phase B k\xE9o d\xE0i; Spring th\u1EE7ng h\u1ED7 tr\u1EE3 r\u1ED3i \u0111\xF3ng c\u1EEDa l\u1EA1i trong range; SOS v\u01B0\u1EE3t kh\xE1ng c\u1EF1, LPS ki\u1EC3m l\u1EA1i."
  },
  {
    id: "acc-2",
    name: "T\xEDch lu\u1EF9 #2 (kh\xF4ng Spring)",
    short: "T\xEDch lu\u1EF9 #2",
    kind: "accumulation",
    side: "long",
    schematic: 2,
    stopped: "down",
    steps: [
      s("PS", "PS", "A", 0.2),
      s("SC", "SC", "A", 0),
      s("AR", "AR", "A", 1),
      s("ST", "ST", "A", 0.1),
      s("ST-B", "ST trong B (\u0111\xE1y th\u1EA5p h\u01A1n)", "B", -0.08, true),
      s("UA", "UA trong B", "B", 1.06, true),
      s("LPS", "LPS (Phase C, \u0111\xE1y cao d\u1EA7n)", "C", 0.25, true),
      s("SOS", "SOS", "D", 1.1),
      s("LPS", "BU/LPS", "D", 0.95)
    ],
    note: "Kh\xF4ng c\xF3 Spring: Phase C l\xE0 LPS v\u1EDBi \u0111\xE1y cao d\u1EA7n; SOS v\u01B0\u1EE3t kh\xE1ng c\u1EF1, BU/LPS ki\u1EC3m l\u1EA1i bi\xEAn tr\xEAn."
  },
  {
    id: "dist-1",
    name: "Ph\xE2n ph\u1ED1i #1 (c\xF3 UTAD)",
    short: "Ph\xE2n ph\u1ED1i #1",
    kind: "distribution",
    side: "short",
    schematic: 1,
    stopped: "up",
    steps: [
      s("PSY", "PSY", "A", 0.85),
      s("BC", "BC", "A", 1),
      s("AR", "AR", "A", 0),
      s("ST", "ST", "A", 0.92),
      s("ST-B", "SOW trong B", "B", -0.05, true),
      s("UT", "UT trong B", "B", 1.06, true),
      s("UTAD", "UTAD", "C", 1.12),
      s("LPSY", "LPSY", "D", 0.45, true),
      s("SOW", "SOW", "D", -0.1),
      s("LPSY", "LPSY", "D", 0.05)
    ],
    note: "Sau nh\u1ECBp t\u0103ng: BC \u2192 AR \u2192 ST t\u1EA1o range; UTAD v\u01B0\u1EE3t kh\xE1ng c\u1EF1 r\u1ED3i \u0111\xF3ng c\u1EEDa l\u1EA1i trong range; SOW th\u1EE7ng h\u1ED7 tr\u1EE3, LPSY h\u1ED3i y\u1EBFu."
  },
  {
    id: "dist-2",
    name: "Ph\xE2n ph\u1ED1i #2 (kh\xF4ng UTAD)",
    short: "Ph\xE2n ph\u1ED1i #2",
    kind: "distribution",
    side: "short",
    schematic: 2,
    stopped: "up",
    steps: [
      s("PSY", "PSY", "A", 0.85),
      s("BC", "BC", "A", 1),
      s("AR", "AR", "A", 0),
      s("ST", "ST", "A", 0.92),
      s("ST-B", "SOW trong B", "B", -0.05, true),
      s("UT", "UT trong B", "B", 1.08, true),
      s("LPSY", "LPSY (Phase C, \u0111\u1EC9nh th\u1EA5p d\u1EA7n)", "C", 0.95, true),
      s("SOW", "SOW", "D", -0.1),
      s("LPSY", "LPSY", "D", 0.05)
    ],
    note: "Kh\xF4ng c\xF3 UTAD: Phase C l\xE0 LPSY \u0111\u1EC9nh th\u1EA5p d\u1EA7n s\xE1t kh\xE1ng c\u1EF1; SOW th\u1EE7ng h\u1ED7 tr\u1EE3, LPSY h\u1ED3i y\u1EBFu d\u01B0\u1EDBi bi\xEAn d\u01B0\u1EDBi."
  },
  {
    id: "reacc-1",
    name: "T\xE1i t\xEDch lu\u1EF9 \xB7 sau ph\xE2n ph\u1ED1i nh\u1ECF (SC \u0111\u1ECBa ph\u01B0\u01A1ng)",
    short: "T\xE1i t\xEDch lu\u1EF9 (SC \u0111\u1ECBa ph\u01B0\u01A1ng)",
    kind: "re-accumulation",
    side: "long",
    schematic: 2,
    stopped: "up",
    steps: [
      s("PSY", "PSY", "A", 0.7),
      s("BC", "BC", "A", 1),
      s("AR", "AR", "A", 0.55),
      s("ST", "ST", "A", 0.95),
      s("Local-SC", "SC \u0111\u1ECBa ph\u01B0\u01A1ng", "B", -0.6),
      s("ST-B", "V\xF9ng ST", "B", -0.55, true),
      s("Creek", "Creek", "C", -0.1),
      s("SOS", "Nh\u1EA3y qua Creek (SOS)", "D", 0.05),
      s("LPS", "LPS", "D", -0.05),
      s("SOS", "SOS", "E", 0.6, true)
    ],
    note: "\u0110\u1EC9nh ph\xE2n ph\u1ED1i nh\u1ECF r\u1ED3i r\u01A1i v\xE0o SC \u0111\u1ECBa ph\u01B0\u01A1ng, t\xEDch lu\u1EF9 \u1EDF m\u1EE9c th\u1EA5p h\u01A1n r\u1ED3i v\u01B0\u1EE3t l\xEAn. wy-pro-1.0 t\xE1ch th\xE0nh 2 c\u1EA5u tr\xFAc (ph\xE2n ph\u1ED1i nh\u1ECF \u2192 t\xEDch lu\u1EF9)."
  },
  {
    id: "reacc-2",
    name: "T\xE1i t\xEDch lu\u1EF9 \xB7 Shakeout + Spring",
    short: "T\xE1i t\xEDch lu\u1EF9 (Spring)",
    kind: "re-accumulation",
    side: "long",
    schematic: 1,
    stopped: "up",
    steps: [
      s("PSY", "PSY", "A", 0.3),
      s("BC", "BC", "A", 1),
      s("AR", "AR", "A", 0.35),
      s("ST-B", "Shakeout", "B", -0.05),
      s("ST", "V\xF9ng ST", "B", 0.1, true),
      s("Creek", "Creek", "C", 0.75),
      s("Spring", "Spring", "C", -0.05),
      s("SOS", "Nh\u1EA3y qua Creek (SOS)", "D", 1.05),
      s("LPS", "LPS", "D", 0.95),
      s("SOS", "SoS", "E", 1.5, true)
    ],
    note: "Nh\u1ECBp t\u0103ng d\u1EEBng \u1EDF BC, r\u0169 b\u1ECF (Shakeout) d\u01B0\u1EDBi PSY, \u0111i ngang; Spring cu\u1ED1i range r\u1ED3i v\u01B0\u1EE3t Creek."
  },
  {
    id: "reacc-3",
    name: "T\xE1i t\xEDch lu\u1EF9 \xB7 Shakeout, kh\xF4ng Spring",
    short: "T\xE1i t\xEDch lu\u1EF9 (kh\xF4ng Spring)",
    kind: "re-accumulation",
    side: "long",
    schematic: 2,
    stopped: "up",
    steps: [
      s("PSY", "PSY", "A", 0.2),
      s("BC", "BC", "A", 1),
      s("AR", "AR", "A", 0.3),
      s("ST-B", "Shakeout", "B", -0.05, true),
      s("ST", "V\xF9ng ST", "B", 0.1, true),
      s("Creek", "Creek", "C", 0.7),
      s("SOS", "Nh\u1EA3y qua Creek (SOS)", "D", 1.05),
      s("LPS", "LPS", "D", 0.95),
      s("SOS", "SoS", "E", 1.5, true)
    ],
    note: "Nh\u01B0 d\u1EA1ng Spring nh\u01B0ng kh\xF4ng th\u1EE7ng \u0111\xE1y cu\u1ED1i range: \u0111\xE1y cao d\u1EA7n r\u1ED3i nh\u1EA3y qua Creek."
  },
  {
    id: "reacc-4",
    name: "T\xE1i t\xEDch lu\u1EF9 \xB7 SOS trong range, hai b\u1EADc",
    short: "T\xE1i t\xEDch lu\u1EF9 (hai b\u1EADc)",
    kind: "re-accumulation",
    side: "long",
    schematic: 2,
    stopped: "up",
    steps: [
      s("PSY", "PSY", "A", 0.2),
      s("BC", "BC", "A", 1),
      s("AR", "AR", "A", 0.3),
      s("ST-B", "Shakeout", "B", -0.05, true),
      s("LPS", "LPS", "C", 0.35),
      s("SOS", "SoS", "D", 1.25),
      s("LPS", "LPS", "D", 1.05),
      s("SOS", "SoS", "E", 1.6, true)
    ],
    note: "SOS \u0111\u1EA7u ti\xEAn t\u1EA1o b\u1EADc ngh\u1EC9 th\u1EE9 hai ngay tr\xEAn kh\xE1ng c\u1EF1; LPS b\u1EADc hai r\u1ED3i \u0111i ti\u1EBFp."
  },
  {
    id: "redist-1",
    name: "T\xE1i ph\xE2n ph\u1ED1i (sau nh\u1ECBp gi\u1EA3m)",
    short: "T\xE1i ph\xE2n ph\u1ED1i",
    kind: "re-distribution",
    side: "short",
    schematic: 2,
    stopped: "down",
    steps: [
      s("PS", "PS", "A", 0.4),
      s("SC", "SC", "A", 0),
      s("AR", "AR", "A", 1),
      s("ST", "ST", "B", 0.3),
      s("UA", "UT trong B", "B", 1.03, true),
      s("LPSY", "LPSY", "C", 0.95, true),
      s("SOW", "SOW (ph\xE1 Ice)", "D", -0.1),
      s("LPSY", "LPSY", "D", 0.05, true)
    ],
    note: "Nh\u1ECBp gi\u1EA3m d\u1EEBng \u1EDF SC, h\u1ED3i ngang v\u1EDBi \u0111\u1EC9nh th\u1EA5p d\u1EA7n r\u1ED3i ph\xE1 Ice (\u0111\u01B0\u1EDDng h\u1ED7 tr\u1EE3) \u0111i ti\u1EBFp xu\u1ED1ng."
  }
];
var ENGINE_EVENTS = /* @__PURE__ */ new Set(["SC", "BC", "AR", "ST", "ST-B", "UA", "UT", "Spring", "UTAD", "SOS", "SOW", "LPS", "LPSY", "Test"]);
var isEngineStep = (st) => ENGINE_EVENTS.has(st.type);
var lcs = (a, b) => {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  return dp[a.length][b.length];
};
function eventSeq(events) {
  const UNDO = { "SOS-fail": "SOS", "SOW-fail": "SOW", "Spring-fail": "Spring", "UT-fail": "UTAD" };
  const seq = [];
  for (const e of [...events].sort((x, y) => x.index - y.index)) {
    const undo = UNDO[e.type];
    if (undo) {
      const j = seq.lastIndexOf(undo);
      if (j >= 0) seq.splice(j, 1);
      continue;
    }
    if (!e.type.endsWith("-fail")) seq.push(e.type);
  }
  return seq;
}
function rankSchematics(st) {
  const seq = eventSeq(st.events);
  return WYCKOFF_SCHEMATICS.filter((t) => t.stopped === st.stopped && (!st.side || t.side === st.side) && (!st.schematic || t.schematic === st.schematic)).map((t) => {
    const reqSteps = t.steps.filter((x) => !x.optional && isEngineStep(x));
    const req = reqSteps.map((x) => x.type);
    const matched = lcs(req, seq);
    const decisive = lcs(reqSteps.filter((x) => x.phase !== "A" && x.phase !== "B").map((x) => x.type), seq);
    return { id: t.id, name: t.name, short: t.short, matched, total: req.length, score: req.length ? matched / req.length : 0, decisive };
  }).sort((x, y) => y.score - x.score || y.matched - x.matched);
}

// src/lib/quant-core/wyckoffPro/screen.ts
var WY_SCREEN_ENGINE = "1.0";
var WY_SCREEN_VERSION = "wy-screen-1";
var LIMIT = 750;
var RECENT = { D: 10, W: 4 };
var MIN_SCORE = 0.5;
function nextRequiredIndex(req, seq) {
  const n = req.length, m = seq.length;
  const f = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  const g = Array.from({ length: n + 2 }, () => new Array(m + 2).fill(0));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) f[i][j] = req[i - 1] === seq[j - 1] ? f[i - 1][j - 1] + 1 : Math.max(f[i - 1][j], f[i][j - 1]);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) g[i][j] = req[i] === seq[j] ? g[i + 1][j + 1] + 1 : Math.max(g[i + 1][j], g[i][j + 1]);
  const L = f[n][m];
  let far = -1;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (req[i] === seq[j] && f[i][j] + 1 + g[i + 1][j + 1] === L) {
    far = Math.max(far, i);
    break;
  }
  return far + 1 < n ? far + 1 : null;
}
function bestMatch(s2) {
  const m = rankSchematics(s2).filter((x) => x.decisive > 0)[0];
  if (!m || m.score < MIN_SCORE) return null;
  const steps = WYCKOFF_SCHEMATICS.find((x) => x.id === m.id).steps.filter((x) => !x.optional && isEngineStep(x));
  const k = nextRequiredIndex(steps.map((x) => x.type), eventSeq(s2.events));
  return { id: m.id, short: m.short, matched: m.matched, total: m.total, next: k == null ? null : steps[k].label };
}
function frameOf2(r3, n, tf) {
  const s2 = r3.current ?? [...r3.structures].reverse().find((x) => (x.closedIndex ?? x.endIndex ?? -1) >= n - 1 - RECENT[tf]) ?? null;
  if (!s2) return null;
  const evs = s2.events.filter((e) => e.confirmedIndex <= n - 1).sort((a, b) => a.index - b.index);
  const ev = evs[evs.length - 1];
  return {
    s: s2,
    f: {
      kind: s2.kind,
      side: s2.side,
      phase: s2.phase,
      status: s2.status,
      start: s2.start,
      end: s2.end,
      support: s2.support,
      resistance: s2.resistance,
      last: ev ? { type: ev.type, date: ev.date } : null,
      match: bestMatch(s2)
    }
  };
}
function wyckoffProScreen(daily, engine = WY_SCREEN_ENGINE) {
  if (daily.length < 60) return null;
  const d = daily.slice(-LIMIT);
  const asOf = d[d.length - 1].date;
  const wAll = closedWeeks(toWeekly(daily), asOf).slice(-LIMIT);
  const wr = wAll.length >= 30 ? wyckoffPro(wAll, "W", PRO_PARAMS.W) : null;
  const dr = engine === "1.1" ? wyckoffPro(d, "D", PRO_PARAMS_V11.D, { weekSide: wr ? weekSideFn(wr, wAll, d) : () => null }) : wyckoffPro(d, "D", PRO_PARAMS.D);
  const D = frameOf2(dr, d.length, "D"), W2 = wr ? frameOf2(wr, wAll.length, "W") : null;
  let dw = "none";
  if (D && wr) {
    const l = linkDayWeek({ ...dr, structures: [D.s] }, wr, wAll)[0];
    dw = l?.relation ?? "none";
  }
  return { version: WY_SCREEN_VERSION, engine: dr.version, asOf, D: D?.f ?? null, W: W2?.f ?? null, dw, weeks: wAll.length };
}

// src/lib/quant-core/obNear.ts
var OB_NEAR_VERSION = "ob-near-1";
var LIMIT2 = 750;
function obNearScreen(input) {
  const bars = input.slice(-LIMIT2);
  if (bars.length < 30) return null;
  const close = bars[bars.length - 1].close;
  const atr4 = atrSeries(bars, 14)[bars.length - 1];
  if (!(atr4 > 0) || !Number.isFinite(close)) return null;
  const st = computeStructure(bars);
  const live = detectOrderBlocks(bars, st.events, st.atr).filter((z) => z.status === "ACTIVE" || z.status === "MITIGATED");
  let best = null;
  let bestConfirmed = -1;
  for (const z of live) {
    const position = close > z.top ? "below" : close < z.bottom ? "above" : "inside";
    const distAtr = (position === "below" ? close - z.top : position === "above" ? z.bottom - close : 0) / atr4;
    if (best && (distAtr > best.distAtr || distAtr === best.distAtr && z.confirmedIndex <= bestConfirmed)) continue;
    best = {
      dir: z.dir,
      top: z.top,
      bottom: z.bottom,
      date: z.date,
      confirmedDate: bars[z.confirmedIndex].date,
      status: z.status,
      position,
      distAtr,
      activeCount: live.length,
      version: OB_NEAR_VERSION
    };
    bestConfirmed = z.confirmedIndex;
  }
  return best;
}

// src/lib/quant-core/cong0/hash.ts
var K = new Uint32Array([
  1116352408,
  1899447441,
  3049323471,
  3921009573,
  961987163,
  1508970993,
  2453635748,
  2870763221,
  3624381080,
  310598401,
  607225278,
  1426881987,
  1925078388,
  2162078206,
  2614888103,
  3248222580,
  3835390401,
  4022224774,
  264347078,
  604807628,
  770255983,
  1249150122,
  1555081692,
  1996064986,
  2554220882,
  2821834349,
  2952996808,
  3210313671,
  3336571891,
  3584528711,
  113926993,
  338241895,
  666307205,
  773529912,
  1294757372,
  1396182291,
  1695183700,
  1986661051,
  2177026350,
  2456956037,
  2730485921,
  2820302411,
  3259730800,
  3345764771,
  3516065817,
  3600352804,
  4094571909,
  275423344,
  430227734,
  506948616,
  659060556,
  883997877,
  958139571,
  1322822218,
  1537002063,
  1747873779,
  1955562222,
  2024104815,
  2227730452,
  2361852424,
  2428436474,
  2756734187,
  3204031479,
  3329325298
]);
function utf8(s2) {
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(s2);
  const out = [];
  for (const ch of s2) {
    let c = ch.codePointAt(0);
    if (c < 128) out.push(c);
    else if (c < 2048) out.push(192 | c >> 6, 128 | c & 63);
    else if (c < 65536) out.push(224 | c >> 12, 128 | c >> 6 & 63, 128 | c & 63);
    else {
      out.push(240 | c >> 18, 128 | c >> 12 & 63, 128 | c >> 6 & 63, 128 | c & 63);
      c = 0;
    }
  }
  return Uint8Array.from(out);
}
function sha256Hex(input) {
  const msg = utf8(input), len3 = msg.length, bitLenHi = Math.floor(len3 * 8 / 2 ** 32), bitLenLo = len3 * 8 >>> 0;
  const padded = new Uint8Array(len3 + 9 + 63 >> 6 << 6);
  padded.set(msg);
  padded[len3] = 128;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, bitLenHi);
  dv.setUint32(padded.length - 4, bitLenLo);
  const H = new Uint32Array([1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225]);
  const W2 = new Uint32Array(64);
  const rotr = (x, n) => x >>> n | x << 32 - n;
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) W2[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W2[i - 15], 7) ^ rotr(W2[i - 15], 18) ^ W2[i - 15] >>> 3, s1 = rotr(W2[i - 2], 17) ^ rotr(W2[i - 2], 19) ^ W2[i - 2] >>> 10;
      W2[i] = W2[i - 16] + s0 + W2[i - 7] + s1 >>> 0;
    }
    let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25), ch = e & f ^ ~e & g, t1 = h + S1 + ch + K[i] + W2[i] >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22), mj = a & b ^ a & c ^ b & c, t2 = S0 + mj >>> 0;
      h = g;
      g = f;
      f = e;
      e = d + t1 >>> 0;
      d = c;
      c = b;
      b = a;
      a = t1 + t2 >>> 0;
    }
    H[0] = H[0] + a >>> 0;
    H[1] = H[1] + b >>> 0;
    H[2] = H[2] + c >>> 0;
    H[3] = H[3] + d >>> 0;
    H[4] = H[4] + e >>> 0;
    H[5] = H[5] + f >>> 0;
    H[6] = H[6] + g >>> 0;
    H[7] = H[7] + h >>> 0;
  }
  return Array.from(H, (x) => x.toString(16).padStart(8, "0")).join("");
}
function stableStringify(v) {
  if (v === null || v === void 0) return "null";
  if (typeof v === "number") return Number.isFinite(v) ? JSON.stringify(v) : "null";
  if (typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(",")}]`;
  const o = v;
  return `{${Object.keys(o).sort().filter((k) => o[k] !== void 0).map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`).join(",")}}`;
}

// src/lib/quant-core/cong0/config.ts
var CONG0_RULE_VERSION = "0.4";
var CAU_HINH_V04 = Object.freeze({
  MA_N: 20,
  ATR_N: 14,
  SLOPE_K_D1: 5,
  SLOPE_K_W1: 5,
  SLOPE_K_MN: 3,
  SLOPE_EPS: 0.05,
  DEV_THETA: 2,
  TOUCH_TOL: 0.3,
  DIP_LOOKBACK: 10,
  TOL_TEST: 1e-6,
  L_TURN: 10,
  N_ABOVE: 3,
  PEN_MAX: 0.1,
  COOLDOWN: 5,
  CONFIRM_BARS: 2,
  MIN_HOLD: 3,
  SWING_K: 2,
  INIT_LOOKBACK_W1: 13,
  ROOM_MIN: 1.5,
  SPREAD_MAX: 3,
  NZ_DEV: 2,
  HEAD_MIN: 0.5,
  SZ_TOL: 0.5,
  BREAK_BUF: 0.2,
  COST_RT: 35e-4,
  HORIZON: 20,
  LOCK_START: "2025-01-01",
  ADV_MIN: 1e10,
  PRICE_MIN: 5e3,
  ZONE_SHALLOW: 1.5,
  ZONE_DEEP: 3
});
var CAU_HINH_RANGE = {
  MA_N: [10, 30],
  ATR_N: [14, 14],
  SLOPE_K_D1: [3, 10],
  SLOPE_K_W1: [3, 10],
  SLOPE_K_MN: [2, 6],
  SLOPE_EPS: [0.03, 0.1],
  DEV_THETA: [1.5, 3],
  TOUCH_TOL: [0.2, 0.5],
  DIP_LOOKBACK: [5, 20],
  TOL_TEST: null,
  L_TURN: [5, 20],
  N_ABOVE: [2, 5],
  PEN_MAX: [0, 0.3],
  COOLDOWN: [3, 10],
  CONFIRM_BARS: [1, 3],
  MIN_HOLD: [2, 6],
  SWING_K: [2, 3],
  INIT_LOOKBACK_W1: [8, 26],
  ROOM_MIN: [1, 3],
  SPREAD_MAX: [2, 4],
  NZ_DEV: [1.5, 3],
  HEAD_MIN: [0.3, 1],
  SZ_TOL: [0.2, 0.6],
  BREAK_BUF: [0.1, 0.5],
  COST_RT: [2e-3, 6e-3],
  HORIZON: [10, 60],
  LOCK_START: null,
  ADV_MIN: [5e9, 2e10],
  PRICE_MIN: null,
  ZONE_SHALLOW: [1, 2],
  ZONE_DEEP: [2.5, 4]
};
var SWITCHES_CONG1 = Object.freeze({
  NZ_MODE: "flag",
  PHA_LECH_MODE: "flag",
  WEINSTEIN_FRAME: "D",
  LIMIT_PCT: Object.freeze({ HOSE: 0.07, HNX: 0.1, UPCOM: 0.15 }),
  LIMIT_ROUND_TOL: 2e-3,
  P3_P5_KIND: "H",
  DEFAULT_EXCHANGE: "HOSE",
  ZONE_OPEN_MIN: 0
});
function validateConfig(cfg) {
  const out = [];
  for (const k of Object.keys(CAU_HINH_V04)) {
    const v = cfg[k];
    if (v === void 0 || v === null) {
      out.push({ key: k, value: v, problem: "thi\u1EBFu" });
      continue;
    }
    if (k === "LOCK_START") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v))) out.push({ key: k, value: v, problem: "ph\u1EA3i d\u1EA1ng YYYY-MM-DD" });
      continue;
    }
    if (typeof v !== "number" || !Number.isFinite(v)) {
      out.push({ key: k, value: v, problem: "kh\xF4ng ph\u1EA3i s\u1ED1" });
      continue;
    }
    const r3 = CAU_HINH_RANGE[k];
    if (r3 && (v < r3[0] - 1e-12 || v > r3[1] + 1e-12)) out.push({ key: k, value: v, problem: `ngo\xE0i mi\u1EC1n ${r3[0]}\u2013${r3[1]}` });
  }
  const ints = ["MA_N", "ATR_N", "SLOPE_K_D1", "SLOPE_K_W1", "SLOPE_K_MN", "DIP_LOOKBACK", "L_TURN", "N_ABOVE", "COOLDOWN", "CONFIRM_BARS", "MIN_HOLD", "SWING_K", "INIT_LOOKBACK_W1", "HORIZON"];
  for (const k of ints) if (Number.isFinite(cfg[k]) && !Number.isInteger(cfg[k])) out.push({ key: k, value: cfg[k], problem: "ph\u1EA3i l\xE0 s\u1ED1 nguy\xEAn" });
  if (cfg.ZONE_SHALLOW >= cfg.ZONE_DEEP) out.push({ key: "ZONE_SHALLOW", value: cfg.ZONE_SHALLOW, problem: "ph\u1EA3i nh\u1ECF h\u01A1n ZONE_DEEP" });
  return out;
}
var configHash = (cfg, sw = SWITCHES_CONG1) => `sha256:${sha256Hex(stableStringify({ cfg, sw, rule: CONG0_RULE_VERSION }))}`;

// src/lib/quant-core/cong0/types.ts
var BUY_SIGNALS = ["M3", "M2", "M1", "M4"];
var SELL_SIGNALS = ["B3", "B2", "B1", "B4"];
var ALL_SIGNALS = ["M1", "M2", "M3", "M4", "B1", "B2", "B3", "B4"];
var SUIT_ORDER = ["RAT_PHU_HOP", "PHU_HOP", "CO_DIEU_KIEN", "CHI_DE_THOAT", "KHONG_PHU_HOP"];

// src/lib/quant-core/cong0/granville04.ts
var ok = (x) => Number.isFinite(x);
var gt = (a, b) => ok(a) && ok(b) && a > b;
var lt = (a, b) => ok(a) && ok(b) && a < b;
function granvilleConditions(s2, t, cfg) {
  const C2 = (i) => s2.bars[i].close, O = (i) => s2.bars[i].open, H = (i) => s2.bars[i].high, L = (i) => s2.bars[i].low;
  const MA = s2.ma, ATR = s2.atr, DEV = s2.dev, T = s2.trend;
  const win2 = T.slice(Math.max(0, t - cfg.L_TURN), t);
  const dip = [];
  for (let j = Math.max(0, t - cfg.DIP_LOOKBACK); j < t; j++) dip.push(j);
  const na = t >= cfg.N_ABOVE ? Array.from({ length: cfg.N_ABOVE }, (_, i) => t - cfg.N_ABOVE + i) : null;
  const tt = T[t];
  return {
    M1: { cat_len: lt(C2(t - 1), MA[t - 1]) && gt(C2(t), MA[t]), ma_ngang_tang: tt === "NGANG" || tt === "TANG", co_giam_truoc: win2.includes("GIAM") },
    M2: { xh_tang: tt === "TANG", khong_giam_truoc: !win2.includes("GIAM"), cat_len: !gt(C2(t - 1), MA[t - 1]) && gt(C2(t), MA[t]), co_dong_duoi_ma: dip.some((j) => lt(C2(j), MA[j])) },
    M3: {
      xh_tang: tt === "TANG",
      n_phien_tren_ma: na !== null && na.every((j) => gt(C2(j), MA[j])),
      dong_tren_ma: gt(C2(t), MA[t]),
      nen_tang: C2(t) > O(t),
      thap_cham_ma: ok(MA[t]) && MA[t] - cfg.PEN_MAX * ATR[t] <= L(t) && L(t) <= MA[t] + cfg.TOUCH_TOL * ATR[t]
    },
    M4: { xh_giam_ngang: tt === "GIAM" || tt === "NGANG", lech_lon: ok(DEV[t]) && DEV[t] <= -cfg.DEV_THETA, vuot_dinh_truoc: C2(t) > H(t - 1) },
    B1: { cat_xuong: gt(C2(t - 1), MA[t - 1]) && lt(C2(t), MA[t]), ma_ngang_giam: tt === "NGANG" || tt === "GIAM", co_tang_truoc: win2.includes("TANG") },
    B2: { xh_giam: tt === "GIAM", khong_tang_truoc: !win2.includes("TANG"), cat_xuong: !lt(C2(t - 1), MA[t - 1]) && lt(C2(t), MA[t]), co_dong_tren_ma: dip.some((j) => gt(C2(j), MA[j])) },
    B3: {
      xh_giam: tt === "GIAM",
      n_phien_duoi_ma: na !== null && na.every((j) => lt(C2(j), MA[j])),
      dong_duoi_ma: lt(C2(t), MA[t]),
      nen_giam: C2(t) < O(t),
      cao_cham_ma: ok(MA[t]) && MA[t] - cfg.TOUCH_TOL * ATR[t] <= H(t) && H(t) <= MA[t] + cfg.PEN_MAX * ATR[t]
    },
    B4: { xh_tang_ngang: tt === "TANG" || tt === "NGANG", lech_lon: ok(DEV[t]) && DEV[t] >= cfg.DEV_THETA, thung_day_truoc: C2(t) < L(t - 1) }
  };
}
function granville04(s2, cfg, blocked) {
  const n = s2.bars.length;
  const thoa = Array.from({ length: n }, () => []);
  for (let t = 1; t < n; t++) {
    if (s2.trend[t] === null || !ok(s2.ma[t - 1])) continue;
    if (blocked?.[t]) continue;
    const c = granvilleConditions(s2, t, cfg);
    for (const k of ALL_SIGNALS) if (Object.values(c[k]).every(Boolean)) thoa[t].push(k);
  }
  const buy = thoa.map((x) => BUY_SIGNALS.find((k) => x.includes(k)) ?? null);
  const sell = thoa.map((x) => SELL_SIGNALS.find((k) => x.includes(k)) ?? null);
  const label = buy.map((b, t) => b && sell[t] ? "XUNG_DOT" : b ?? sell[t]);
  const event = new Array(n).fill(null);
  for (let t = 0; t < n; t++) {
    const l = label[t];
    if (!l || l === "XUNG_DOT") continue;
    const side2 = l[0] === "M" ? buy : sell;
    let prior = false;
    for (let j = Math.max(0, t - cfg.COOLDOWN); j < t; j++) if (side2[j]) {
      prior = true;
      break;
    }
    if (!prior) event[t] = l;
  }
  return { thoa, buy, sell, label, event };
}

// src/lib/quant-core/cong0/indicators.ts
function slopeK(cfg, tf) {
  return tf === "D" ? cfg.SLOPE_K_D1 : tf === "W" ? cfg.SLOPE_K_W1 : cfg.SLOPE_K_MN;
}
var fin2 = (x) => Number.isFinite(x);
function frameSeries(bars, cfg, tf) {
  const n = bars.length, k = slopeK(cfg, tf);
  const close = bars.map((b) => b.close);
  const ma = sma(close, cfg.MA_N), atr4 = atr2(bars, cfg.ATR_N);
  const slope2 = new Array(n).fill(NaN), dev = new Array(n).fill(NaN);
  const trend = new Array(n).fill(null), dir = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    if (fin2(ma[i]) && fin2(atr4[i]) && atr4[i] > 0) dev[i] = (close[i] - ma[i]) / atr4[i];
    if (i < k || !fin2(ma[i]) || !fin2(ma[i - k]) || !fin2(atr4[i]) || !(atr4[i] > 0)) continue;
    const s2 = (ma[i] - ma[i - k]) / k / atr4[i];
    slope2[i] = s2;
    const tr = s2 > cfg.SLOPE_EPS ? "TANG" : s2 < -cfg.SLOPE_EPS ? "GIAM" : "NGANG";
    trend[i] = tr;
    dir[i] = tr === "TANG" && close[i] > ma[i] ? "TANG" : tr === "GIAM" && close[i] < ma[i] ? "GIAM" : "NGANG";
  }
  return { bars, ma, atr: atr4, slope: slope2, dev, trend, dir };
}
function buildFrames(daily, cfg) {
  const wBars = aggregate2(daily, "W"), mBars = aggregate2(daily, "M");
  const wIdx = closedIndex(daily, wBars, "W"), mIdx = closedIndex(daily, mBars, "M");
  const wOfD = wIdx.map((j) => j + 1);
  const wLastD = new Array(wBars.length).fill(-1);
  wOfD.forEach((w, t) => {
    if (w >= 0 && w < wBars.length) wLastD[w] = t;
  });
  return { d1: frameSeries(daily, cfg, "D"), w1: frameSeries(wBars, cfg, "W"), mn: frameSeries(mBars, cfg, "M"), wIdx, mIdx, wLastD, wOfD };
}

// src/lib/quant-core/cong0/labels.ts
var SUIT_VI = {
  RAT_PHU_HOP: "R\u1EA5t ph\xF9 h\u1EE3p",
  PHU_HOP: "Ph\xF9 h\u1EE3p",
  CO_DIEU_KIEN: "C\xF3 \u0111i\u1EC1u ki\u1EC7n",
  CHI_DE_THOAT: "Ch\u1EC9 \u0111\u1EC3 tho\xE1t",
  KHONG_PHU_HOP: "Kh\xF4ng ph\xF9 h\u1EE3p"
};
var TUYEN_BO = "M\u1EE9c ph\xF9 h\u1EE3p c\u1EA5u tr\xFAc m\xF4 t\u1EA3 m\u1EE9c \u0111\u1ED9 t\xEDn hi\u1EC7u kh\u1EDBp v\u1EDBi c\u1EA5u tr\xFAc gi\xE1 theo quy t\u1EAFc \u0111\xE3 c\xF4ng b\u1ED1. \u0110\xE2y kh\xF4ng ph\u1EA3i khuy\u1EBFn ngh\u1ECB mua, b\xE1n hay n\u1EAFm gi\u1EEF, kh\xF4ng t\xEDnh \u0111\u1EBFn t\xECnh h\xECnh t\xE0i ch\xEDnh c\u1EE7a ng\u01B0\u1EDDi d\xF9ng, v\xE0 k\u1EBFt qu\u1EA3 qu\xE1 kh\u1EE9 kh\xF4ng b\u1EA3o \u0111\u1EA3m k\u1EBFt qu\u1EA3 t\u01B0\u01A1ng lai. Tr\u01B0\u1EDBc khi qua C\u1ED5ng 1, m\u1ECDi th\u1ED1ng k\xEA ch\u1EC9 c\xF3 t\xEDnh m\xF4 t\u1EA3.";

// src/lib/quant-core/cong0/mtfAgree.ts
function agreeLabel(m, w, d) {
  if (!m || !w || !d) return "CHUA_DU_DU_LIEU";
  if (m === "NGANG") return "THANG_DI_NGANG";
  if (m === "TANG") {
    if (w === "TANG") return d === "TANG" ? "DONG_THUAN_TANG" : "DIEU_CHINH_TRONG_XU_HUONG_TANG";
    if (w === "NGANG") return "TUAN_CHUNG_THANG_TANG";
    return "NGUOC_KHUNG_TUAN_GIAM_THANG_TANG";
  }
  if (w === "GIAM") return d === "GIAM" ? "DONG_THUAN_GIAM" : "HOI_TRONG_XU_HUONG_GIAM";
  if (w === "NGANG") return "TUAN_CHUNG_THANG_GIAM";
  return "NGUOC_KHUNG_TUAN_TANG_THANG_GIAM";
}
function agreeAt(f, t) {
  const wIdx = f.wIdx[t], mIdx = f.mIdx[t];
  const d = f.d1.dir[t] ?? null, w = wIdx >= 0 ? f.w1.dir[wIdx] : null, m = mIdx >= 0 ? f.mn.dir[mIdx] : null;
  return { d, w, m, wIdx, mIdx, code: agreeLabel(m, w, d) };
}
function agreeSeries(f) {
  return f.d1.bars.map((_, t) => agreeAt(f, t));
}

// src/lib/quant-core/cong0/swings.ts
function fractalSwings(bars, k) {
  const out = [];
  for (let i = k; i + k < bars.length; i++) {
    let hi = true, lo = true;
    for (let j = 1; j <= k; j++) {
      if (!(bars[i].high > bars[i - j].high && bars[i].high >= bars[i + j].high)) hi = false;
      if (!(bars[i].low < bars[i - j].low && bars[i].low <= bars[i + j].low)) lo = false;
    }
    if (hi) out.push({ kind: "H", index: i, confirmedIndex: i + k, price: bars[i].high });
    if (lo) out.push({ kind: "L", index: i, confirmedIndex: i + k, price: bars[i].low });
  }
  return out.sort((a, b) => a.confirmedIndex - b.confirmedIndex || a.index - b.index);
}
function lastKnown(sw, t, kind) {
  let best = null;
  for (const s2 of sw) {
    if (s2.confirmedIndex > t) break;
    if (s2.kind === kind && (!best || s2.index > best.index)) best = s2;
  }
  return best;
}

// src/lib/quant-core/cong0/patterns.ts
var lineAt2 = (i1, p1, i2, p2, t) => i2 === i1 ? p2 : p1 + (p2 - p1) * (t - i1) / (i2 - i1);
function detectPatterns2(d1, cfg, swings) {
  const sw = swings ?? fractalSwings(d1.bars, cfg.SWING_K);
  const hits = [];
  const scan = (kind) => {
    const peaks = sw.filter((s2) => s2.kind === kind).sort((a, b) => a.index - b.index);
    const troughs = sw.filter((s2) => s2.kind !== kind).sort((a, b) => a.index - b.index);
    const top = kind === "H";
    for (let i = 0; i + 2 < peaks.length; i++) {
      const [a, h, c] = [peaks[i], peaks[i + 1], peaks[i + 2]];
      const t1 = troughs.filter((x) => x.index > a.index && x.index < h.index), t2 = troughs.filter((x) => x.index > h.index && x.index < c.index);
      if (!t1.length || !t2.length) continue;
      const n12 = top ? t1.reduce((m, x) => x.price < m.price ? x : m) : t1.reduce((m, x) => x.price > m.price ? x : m);
      const n22 = top ? t2.reduce((m, x) => x.price < m.price ? x : m) : t2.reduce((m, x) => x.price > m.price ? x : m);
      const atr4 = d1.atr[c.index];
      if (!Number.isFinite(atr4) || !(atr4 > 0)) continue;
      const sgn = top ? 1 : -1;
      const head = sgn * (h.price - (top ? Math.max(a.price, c.price) : Math.min(a.price, c.price))) / atr4;
      const shoulders = Math.abs(a.price - c.price) / atr4;
      const equal3 = (Math.max(a.price, h.price, c.price) - Math.min(a.price, h.price, c.price)) / atr4 <= cfg.SZ_TOL;
      const vdv = head >= cfg.HEAD_MIN && shoulders <= cfg.SZ_TOL;
      if (!vdv && !equal3) continue;
      const stop = peaks[i + 3]?.confirmedIndex ?? d1.bars.length;
      for (let t = c.confirmedIndex; t < Math.min(d1.bars.length, stop); t++) {
        const neck = lineAt2(n12.index, n12.price, n22.index, n22.price, t), at = d1.atr[t];
        if (!Number.isFinite(at)) continue;
        const broke = top ? d1.bars[t].close < neck - cfg.BREAK_BUF * at : d1.bars[t].close > neck + cfg.BREAK_BUF * at;
        if (!broke) continue;
        const base = { points: [a.index, h.index, c.index], neckAt: neck, confirmIndex: t, date: d1.bars[t].date };
        if (vdv) hits.push({ flag: top ? "MH-VDV-DINH" : "MH-VDV-DAY", ...base });
        if (equal3) hits.push({ flag: top ? "MH-3D-DINH" : "MH-3D-DAY", ...base });
        break;
      }
    }
  };
  scan("H");
  scan("L");
  return hits.sort((x, y) => x.confirmIndex - y.confirmIndex);
}
function patternFlagsAt(hits, t, cfg) {
  const s2 = /* @__PURE__ */ new Set();
  for (const h of hits) if (h.confirmIndex <= t && t - h.confirmIndex < cfg.HORIZON) s2.add(h.flag);
  return [...s2];
}

// src/lib/quant-core/cong0/phase.ts
var p45 = (o) => o.belowMa && o.breakLow && o.trend !== null && o.trend !== "TANG";
function allowedRules(sw) {
  return [
    { from: "P1", to: "P2", kind: "T", bars: "CB", test: (o) => o.trend === "TANG" && o.aboveMa && o.breakHigh },
    { from: "P2", to: "P3", kind: "T", bars: "D1", test: (o) => o.trend === "TANG" && o.d1Weak },
    { from: "P2", to: "P4", kind: "T", bars: "CB", test: (o) => o.trend === "NGANG" },
    { from: "P3", to: "P4", kind: "T", bars: "CB", test: (o) => o.trend === "NGANG" },
    { from: "P3", to: "P2", kind: "T", bars: "D1", test: (o) => o.d1Strong },
    { from: "P4", to: "P5", kind: "T", bars: "CB", test: p45 },
    { from: "P5", to: "P6", kind: "T", bars: "CB", test: (o) => o.trend === "GIAM" },
    { from: "P6", to: "P1", kind: "T", bars: "CB", test: (o) => o.trend === "NGANG" },
    { from: "P1", to: "P6", kind: "H", bars: "CB", test: (o) => o.trend === "GIAM" },
    sw.P3_P5_KIND === "E" ? { from: "P3", to: "P5", kind: "E", bars: "2CB", test: p45 } : { from: "P3", to: "P5", kind: "H", bars: "CB", test: p45 },
    { from: "P4", to: "P2", kind: "H", bars: "CB", test: (o) => o.trend === "TANG" && o.aboveMa },
    { from: "P5", to: "P4", kind: "H", bars: "CB", test: (o) => o.aboveMa && o.trend !== null && o.trend !== "GIAM" },
    { from: "P2", to: "P5", kind: "E", bars: "2CB", test: p45 },
    { from: "P6", to: "P2", kind: "E", bars: "2CB", test: (o) => o.aboveMa && o.trend !== null && o.trend !== "GIAM" && o.breakHigh }
  ];
}
function barCharacter(o, prevNonFlat) {
  if (o.trend === null) return null;
  if (o.trend === "GIAM") return "P6";
  if (o.trend !== "TANG" && o.belowMa && o.breakLow) return "P5";
  if (o.trend === "TANG" && o.d1Weak) return "P3";
  if (o.trend === "TANG" && o.aboveMa) return "P2";
  if (o.trend === "NGANG") return prevNonFlat === "GIAM" ? "P1" : prevNonFlat === "TANG" ? "P4" : null;
  return null;
}
function heldW(obs, w, n, test) {
  let got = 0;
  for (let j = w; j >= 0 && got < n; j--) {
    if (obs[j].stuck) continue;
    if (!test(obs[j])) return false;
    got++;
  }
  return got === n;
}
function initialPhase(obs, w, cfg) {
  const o = obs[w];
  if (o.trend === "TANG" && o.aboveMa) return "P2";
  if (o.trend === "GIAM") return "P6";
  const xs = [];
  for (let j = Math.max(0, w - cfg.INIT_LOOKBACK_W1 + 1); j <= w; j++) if (Number.isFinite(obs[j].slope)) xs.push(obs[j].slope);
  const mean2 = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
  return mean2 > 0 ? "P4" : "P1";
}
function stepPhase(state, obs, w, cfg, rules) {
  const o = obs[w];
  const mk = (phase, entryW, transition, batThuong = false, forbidden = null) => ({ w, phase, entryW, soNen: phase === "P0" ? 0 : w - entryW + 1, transition, batThuong, forbidden });
  if (state.phase === "P0") {
    if (o.trend === null || o.stuck) return mk("P0", -1, null);
    const p = initialPhase(obs, w, cfg);
    return mk(p, w, { from: "P0", to: p, kind: "INIT", wIndex: w, date: o.date });
  }
  if (o.stuck || o.trend === null) return mk(state.phase, state.entryW, null);
  const hold = w - state.entryW;
  for (const kind of ["E", "H", "T"]) {
    for (const r3 of rules) {
      if (r3.from !== state.phase || r3.kind !== kind) continue;
      if (kind === "H" && hold < cfg.MIN_HOLD) continue;
      const ok2 = r3.bars === "D1" ? r3.test(o) : heldW(obs, w, r3.bars === "2CB" ? 2 * cfg.CONFIRM_BARS : cfg.CONFIRM_BARS, r3.test);
      if (ok2) return mk(r3.to, w, { from: r3.from, to: r3.to, kind, wIndex: w, date: o.date });
    }
  }
  const ch = barCharacter(o, state.prevNonFlat);
  if (ch && ch !== state.phase) {
    const cell = `${state.phase}>${ch}`;
    if (!rules.some((r3) => r3.from === state.phase && r3.to === ch)) return mk(state.phase, state.entryW, null, true, cell);
  }
  return mk(state.phase, state.entryW, null);
}
function runPhaseMachine(obs, cfg, sw) {
  const rules = allowedRules(sw);
  const steps = [], transitions = [], anomalies = [];
  const st = { phase: "P0", entryW: -1, prevNonFlat: null };
  for (let w = 0; w < obs.length; w++) {
    const s2 = stepPhase(st, obs, w, cfg, rules);
    steps.push(s2);
    if (s2.transition) transitions.push(s2.transition);
    if (s2.batThuong && s2.forbidden) anomalies.push({ w, cell: s2.forbidden });
    st.phase = s2.phase;
    st.entryW = s2.entryW;
    const t = obs[w].trend;
    if (!obs[w].stuck && (t === "TANG" || t === "GIAM")) st.prevNonFlat = t;
  }
  return { steps, transitions, anomalies };
}
function buildWObs(f, cfg, d1Blocked, swingsW) {
  const w1 = f.w1, d1 = f.d1;
  const sw = swingsW ?? fractalSwings(w1.bars, cfg.SWING_K);
  const lastValidD = (end, n) => {
    const out = [];
    for (let t = end; t >= 0 && out.length < n; t--) if (!d1Blocked[t]) out.push(t);
    return out.length === n ? out : [];
  };
  return w1.bars.map((b, w) => {
    const ma = w1.ma[w];
    const hasMa = Number.isFinite(ma);
    const hi = lastKnown(sw, w - 1, "H"), lo = lastKnown(sw, w - 1, "L");
    const end = f.wLastD[w];
    const ds = end >= 0 ? lastValidD(end, cfg.CONFIRM_BARS) : [];
    const d1Weak = ds.length > 0 && ds.every((t) => d1.trend[t] !== null && d1.trend[t] !== "TANG" && Number.isFinite(d1.ma[t]) && d1.bars[t].close < d1.ma[t]);
    const d1Strong = ds.length > 0 && ds.every((t) => d1.trend[t] === "TANG" && Number.isFinite(d1.ma[t]) && d1.bars[t].close > d1.ma[t]);
    return {
      date: b.date,
      trend: w1.trend[w],
      slope: w1.slope[w],
      aboveMa: hasMa && b.close > ma,
      belowMa: hasMa && b.close < ma,
      breakHigh: !!hi && b.close > hi.price,
      breakLow: !!lo && b.close < lo.price,
      d1Weak,
      d1Strong,
      stuck: end >= 0 && !!d1Blocked[end]
    };
  });
}

// src/lib/quant-core/cong0/quality.ts
function limitFlags(bars, exchange, sw) {
  const tol = sw.LIMIT_ROUND_TOL;
  const ketTran = new Array(bars.length).fill(false), ketSan = new Array(bars.length).fill(false), known = new Array(bars.length).fill(false);
  bars.forEach((b, i) => {
    const ref = b.refPrice, c = b.closeNominal;
    if (!(ref && ref > 0) || !(c && c > 0)) return;
    known[i] = true;
    const lim = sw.LIMIT_PCT[b.exchange ?? exchange];
    const hi = b.highNominal ?? c, lo = b.lowNominal ?? c;
    const tran = ref * (1 + lim), san = ref * (1 - lim);
    ketTran[i] = c >= tran * (1 - tol) && Math.abs(hi - c) <= c * tol;
    ketSan[i] = c <= san * (1 + tol) && Math.abs(lo - c) <= c * tol;
  });
  return { ketTran, ketSan, known };
}
function liquidityFlags(bars, cfg, window = 20) {
  const out = new Array(bars.length).fill(false);
  let s2 = 0;
  const val = bars.map((b) => (b.closeNominal ?? b.close) * b.volume);
  for (let i = 0; i < bars.length; i++) {
    s2 += val[i];
    if (i >= window) s2 -= val[i - window];
    const n = Math.min(i + 1, window);
    const adv = s2 / n;
    out[i] = adv < cfg.ADV_MIN || (bars[i].closeNominal ?? bars[i].close) < cfg.PRICE_MIN;
  }
  return out;
}

// src/lib/quant-core/cong0/weinstein.ts
var EXPECTED_STAGE = { P1: "S1", P2: "S2", P3: "S2", P4: "S3", P5: "S4", P6: "S4" };
function weinsteinStages(daily, sw) {
  const r3 = ribbon3(daily);
  if (sw.WEINSTEIN_FRAME === "D") return stageSeries(r3.D).stage;
  const w = stageSeries(r3.W).stage;
  return r3.wIdx.map((j) => j >= 0 ? w[j] : "NA");
}
function phaLech(phase, stage) {
  if (phase === "P0" || stage === "NA") return false;
  return EXPECTED_STAGE[phase] !== stage;
}
var stageNumber = (s2) => s2 === "NA" ? null : Number(s2[1]);

// src/lib/quant-core/cong0/suit.ts
var R2 = "RAT_PHU_HOP";
var P = "PHU_HOP";
var C = "CO_DIEU_KIEN";
var K2 = "KHONG_PHU_HOP";
var SUIT_TABLE = Object.freeze({
  P1: [C, C, C, K2],
  P2: [P, R2, R2, C],
  P3: [R2, P, P, C],
  P4: [K2, K2, K2, K2],
  P5: [K2, K2, K2, K2],
  P6: [K2, K2, K2, C]
});
function baseSuit(phase, sig) {
  if (phase === "P0") return null;
  if (sig[0] === "B") return "CHI_DE_THOAT";
  return SUIT_TABLE[phase][Number(sig[1]) - 1];
}
var lower = (a, b) => SUIT_ORDER.indexOf(a) >= SUIT_ORDER.indexOf(b) ? a : b;
var downOne = (a) => SUIT_ORDER[Math.min(SUIT_ORDER.length - 1, SUIT_ORDER.indexOf(a) + 1)];
function nzFlags(x, cfg) {
  const out = [];
  const ok2 = (v) => Number.isFinite(v);
  if (x.swingHighW !== null && ok2(x.atrD) && x.atrD > 0 && x.swingHighW > x.close && (x.swingHighW - x.close) / x.atrD < cfg.ROOM_MIN) out.push("NZ-1");
  if ([x.maD, x.maW, x.atrD, x.maDPrev, x.maWPrev, x.atrDPrev].every(ok2) && x.atrD > 0 && x.atrDPrev > 0) {
    const s2 = Math.abs(x.maD - x.maW) / x.atrD, sPrev = Math.abs(x.maDPrev - x.maWPrev) / x.atrDPrev;
    if (s2 > cfg.SPREAD_MAX && s2 > sPrev) out.push("NZ-2");
  }
  if (ok2(x.devD) && x.devD > cfg.NZ_DEV) out.push("NZ-3");
  return out;
}
function suitability(phase, sig, stage, nz3, sw) {
  const goc = baseSuit(phase, sig);
  if (!goc) return null;
  const lech = phaLech(phase, stage);
  const isBuy = sig[0] === "M";
  const s4 = isBuy && stage === "S4" && (phase === "P2" || phase === "P3");
  let cuoi = goc;
  const ly = [];
  if (isBuy && sw.NZ_MODE === "downgrade" && nz3.length) {
    const n = lower(cuoi, "KHONG_PHU_HOP");
    if (n !== cuoi) {
      cuoi = n;
      ly.push(...nz3);
    }
  }
  if (isBuy && sw.PHA_LECH_MODE === "downgrade") {
    if (lech) {
      const n = downOne(cuoi);
      if (n !== cuoi) {
        cuoi = n;
        ly.push("PHA-LECH");
      }
    }
    if (s4) {
      const n = lower(cuoi, "CO_DIEU_KIEN");
      if (n !== cuoi) {
        cuoi = n;
        ly.push("PHA-LECH-S4");
      }
    }
  }
  return { goc, cuoi, ly_do_ha_bac: ly, co_nz: isBuy ? nz3 : [], pha_lech: lech, pha_lech_s4: s4 };
}
var isPositiveSuit = (s2) => s2 === "RAT_PHU_HOP" || s2 === "PHU_HOP";

// src/lib/quant-core/cong0/zone.ts
function zoneDepthClass(depth, belowSwingLowW, cfg) {
  if (belowSwingLowW || depth > cfg.ZONE_DEEP) return "SAU";
  return depth < cfg.ZONE_SHALLOW ? "NONG" : "VUA";
}
function zoneSeries(f, phaseD, events, swingsW, cfg, openMin = 0) {
  const d1 = f.d1, n = d1.bars.length, out = new Array(n).fill(null);
  let epStartW = -1, runHi = -Infinity, runHiDate = "", zoneStart = -1, endedFor = NaN;
  for (let t = 0; t < n; t++) {
    const p = phaseD[t];
    if (p !== "P2" && p !== "P3") {
      epStartW = -1;
      runHi = -Infinity;
      zoneStart = -1;
      endedFor = NaN;
      continue;
    }
    if (epStartW < 0) {
      epStartW = f.wIdx[t];
      runHi = -Infinity;
      zoneStart = -1;
      endedFor = NaN;
    }
    const b = d1.bars[t];
    let conf = null;
    for (const s2 of swingsW) {
      if (s2.confirmedIndex > f.wIdx[t]) break;
      if (s2.kind === "H" && s2.index >= epStartW && (!conf || s2.index > conf.index)) conf = s2;
    }
    const prevHi = runHi;
    if (b.high > runHi) {
      runHi = b.high;
      runHiDate = b.date;
    }
    const useTam = !conf || runHi > conf.price;
    const goc = useTam ? runHi : conf.price;
    const gocNgay = useTam ? runHiDate : f.w1.bars[conf.index].date;
    const atr4 = d1.atr[t];
    if (b.high > prevHi) {
      zoneStart = -1;
      endedFor = NaN;
      continue;
    }
    if (b.close > goc || !Number.isFinite(atr4) || !(atr4 > 0)) {
      zoneStart = -1;
      continue;
    }
    if (endedFor === goc) continue;
    if (b.close >= goc) continue;
    if (zoneStart < 0 && (goc - b.close) / atr4 < openMin) continue;
    if (zoneStart < 0) zoneStart = t;
    if (events[t] === "M2" || events[t] === "M3") {
      endedFor = goc;
      zoneStart = -1;
      continue;
    }
    const lo = lastKnown(swingsW, f.wIdx[t], "L");
    const depth = (goc - b.close) / atr4;
    out[t] = { goc, gocNgay, tam: useTam, doSau: depth, muc: zoneDepthClass(depth, !!lo && b.close < lo.price, cfg), tuoi: t - zoneStart + 1, batDau: d1.bars[zoneStart].date };
  }
  return out;
}

// src/lib/quant-core/cong0/join.ts
var part1FromSummary = (r3) => r3 ? { ma: r3.ma, asOf: r3.asOf, pha: r3.pha, vung: r3.vung, suKienMuaGanDay: r3.suKienMuaGanDay, suKienMuaPhuHop: r3.suKienMuaPhuHop, co: { nz: r3.co.nz, phaLech: r3.phaLech } } : null;
function waitingForPattern(row, anyHit) {
  return !!row && row.pha !== null && row.suKienMuaPhuHop && !anyHit;
}

// src/lib/quant-core/cong0/analyze.ts
function dataHashOf(bars) {
  return `sha256:${sha256Hex(bars.map((b) => `${b.date.slice(0, 10)},${b.open},${b.high},${b.low},${b.close},${b.volume}`).join("\n"))}`;
}
var nn = (x) => Number.isFinite(x) ? x : null;
function analyzeCong0(input, opts = {}) {
  const cfg = opts.cfg ?? CAU_HINH_V04, sw = opts.sw ?? SWITCHES_CONG1;
  const issues = validateConfig(cfg);
  if (issues.length) throw new Error(`C\u1EA5u h\xECnh C\u1ED5ng 0 kh\xF4ng h\u1EE3p l\u1EC7: ${issues.map((i) => `${i.key} ${i.problem}`).join("; ")}`);
  const bars = input.slice();
  const ma = opts.ma ?? "?";
  const exchange = opts.exchange ?? sw.DEFAULT_EXCHANGE;
  const frames = buildFrames(bars, cfg);
  const limits = limitFlags(bars, exchange, sw);
  const blocked = bars.map((_, t) => limits.ketTran[t] || limits.ketSan[t]);
  const granville2 = granville04(frames.d1, cfg, blocked);
  const lowLiq = liquidityFlags(bars, cfg);
  const swingsW = fractalSwings(frames.w1.bars, cfg.SWING_K);
  const wobs = buildWObs(frames, cfg, blocked, swingsW);
  const phaseRun = runPhaseMachine(wobs, cfg, sw);
  const phaseD = frames.wIdx.map((w) => w >= 0 ? phaseRun.steps[w].phase : "P0");
  const agree = agreeSeries(frames);
  const stages = opts.stages && opts.stages.length === bars.length ? opts.stages : bars.length ? weinsteinStages(bars, sw) : [];
  const d1 = frames.d1, w1 = frames.w1;
  const suit = bars.map((b, t) => {
    const ev = granville2.event[t];
    if (!ev) return null;
    const w = frames.wIdx[t], wp = t > 0 ? frames.wIdx[t - 1] : -1;
    const hi = w >= 0 ? lastKnown(swingsW, w, "H") : null;
    const nz3 = ev[0] === "M" ? nzFlags({
      close: b.close,
      atrD: d1.atr[t],
      devD: d1.dev[t],
      swingHighW: hi ? hi.price : null,
      maD: d1.ma[t],
      maW: w >= 0 ? w1.ma[w] : NaN,
      maDPrev: t > 0 ? d1.ma[t - 1] : NaN,
      maWPrev: wp >= 0 ? w1.ma[wp] : NaN,
      atrDPrev: t > 0 ? d1.atr[t - 1] : NaN
    }, cfg) : [];
    return suitability(phaseD[t], ev, stages[t] ?? "NA", nz3, sw);
  });
  const zones = zoneSeries(frames, phaseD, granville2.event, swingsW, cfg, sw.ZONE_OPEN_MIN);
  const patterns = detectPatterns2(d1, cfg);
  const cfgHash = configHash(cfg, sw);
  const dataHash = opts.dataHash === void 0 ? dataHashOf(bars) : opts.dataHash;
  const agreeAge = [];
  agree.forEach((a, t) => agreeAge.push(t > 0 && agree[t - 1].code === a.code ? agreeAge[t - 1] + 1 : 1));
  const frameOut = (s2, i, tam) => ({
    huong: i >= 0 ? s2.dir[i] : null,
    do_doc: i >= 0 ? nn(s2.slope[i]) : null,
    tren_ma: i >= 0 && Number.isFinite(s2.ma[i]) ? s2.bars[i].close > s2.ma[i] : null,
    tam
  });
  function record(t) {
    const b = bars[t], w = frames.wIdx[t], m = frames.mIdx[t];
    const step = w >= 0 ? phaseRun.steps[w] : null;
    const past = phaseRun.transitions.filter((x) => x.wIndex <= w);
    const last = past.length ? past[past.length - 1] : null;
    const isLast = t === bars.length - 1;
    const runW = frames.wOfD[t];
    const phaTam = isLast && runW > w && runW < phaseRun.steps.length ? phaseRun.steps[runW].phase : null;
    const lab = granville2.label[t];
    const s2 = suit[t];
    const z = zones[t];
    const lech = phaLech(phaseD[t], stages[t] ?? "NA");
    const rec = {
      ma,
      ngay: b.date.slice(0, 10),
      as_of: opts.asOf ?? `${b.date.slice(0, 10)}T15:00:00+07:00`,
      phien_ban: { quy_tac: CONG0_RULE_VERSION, cau_hinh: cfgHash, du_lieu: dataHash },
      chi_bao: {
        d1: { ma: nn(d1.ma[t]), atr: nn(d1.atr[t]), do_doc: nn(d1.slope[t]), xu_huong: d1.trend[t], do_lech: nn(d1.dev[t]) },
        w1: { ma: w >= 0 ? nn(w1.ma[w]) : null, atr: w >= 0 ? nn(w1.atr[w]) : null, do_doc: w >= 0 ? nn(w1.slope[w]) : null, xu_huong: w >= 0 ? w1.trend[w] : null, do_lech: w >= 0 ? nn(w1.dev[w]) : null, tam: false }
      },
      tin_hieu: { nhan: lab === "XUNG_DOT" ? null : lab, thoa: granville2.thoa[t], su_kien: !!granville2.event[t], xung_dot: lab === "XUNG_DOT" },
      pha: {
        ma: phaseD[t],
        so_nen_o_pha: step ? step.soNen : 0,
        chuyen_gan_nhat: last ? { tu: last.from, kieu: last.kind, ngay: last.date.slice(0, 10) } : null,
        bat_thuong: !!step?.batThuong,
        tam: false,
        pha_tam: phaTam
      },
      weinstein: { giai_doan: stageNumber(stages[t] ?? "NA"), pha_lech: lech },
      muc_phu_hop: s2 ? { goc: SUIT_VI[s2.goc], cuoi: SUIT_VI[s2.cuoi], ly_do_ha_bac: s2.ly_do_ha_bac } : null,
      co: {
        ket_tran: limits.known[t] ? limits.ketTran[t] : null,
        ket_san: limits.known[t] ? limits.ketSan[t] : null,
        thanh_khoan_thap: lowLiq[t],
        mau_hinh: patternFlagsAt(patterns, t, cfg),
        nz: s2?.co_nz ?? [],
        pha_lech_s4: !!s2?.pha_lech_s4
      },
      vung_dieu_chinh: z ? { muc: z.muc, do_sau: z.doSau, goc: z.goc, goc_ngay: z.gocNgay.slice(0, 10), tam: z.tam, tuoi: z.tuoi, bat_dau: z.batDau.slice(0, 10) } : null,
      khung: { thang: frameOut(frames.mn, m, false), tuan: frameOut(w1, w, false), ngay: frameOut(d1, t, false), dong_thuan: agree[t].code, tuoi_phien: agreeAge[t] },
      nhan_bang_chung: "MO_TA",
      tuyen_bo: TUYEN_BO
    };
    return rec;
  }
  function summaryAt(t) {
    if (!bars.length || t < 0 || t >= bars.length) return null;
    const r3 = record(t);
    let evT = -1;
    for (let j = t; j >= 0 && t - j < cfg.HORIZON; j--) if (granville2.event[j]) {
      evT = j;
      break;
    }
    let buyRecent = false, buyPos = false;
    for (let j = t; j >= 0 && t - j < cfg.HORIZON; j--) {
      const e = granville2.event[j];
      if (e && e[0] === "M") {
        buyRecent = true;
        if (isPositiveSuit(suit[j]?.goc)) buyPos = true;
      }
    }
    const z = zones[t];
    return {
      ma,
      asOf: r3.ngay,
      pha: r3.pha.ma,
      phaTam: r3.pha.pha_tam,
      soNen: r3.pha.so_nen_o_pha,
      batThuong: r3.pha.bat_thuong,
      giaiDoan: stages[t] ?? "NA",
      phaLech: r3.weinstein.pha_lech,
      vung: z ? { muc: z.muc, doSau: Math.round(z.doSau * 100) / 100, tuoi: z.tuoi, tam: z.tam } : null,
      suKien: evT >= 0 ? { nhan: granville2.event[evT], ngay: bars[evT].date.slice(0, 10), cachPhien: t - evT, goc: suit[evT] ? SUIT_VI[suit[evT].goc] : null, cuoi: suit[evT] ? SUIT_VI[suit[evT].cuoi] : null } : null,
      suKienMuaGanDay: buyRecent,
      suKienMuaPhuHop: buyPos,
      co: { nz: evT >= 0 ? suit[evT]?.co_nz ?? [] : [], mauHinh: r3.co.mau_hinh, thanhKhoanThap: r3.co.thanh_khoan_thap, ketGia: !!(r3.co.ket_tran || r3.co.ket_san) },
      khung: { m: r3.khung.thang.huong, w: r3.khung.tuan.huong, d: r3.khung.ngay.huong, dongThuan: r3.khung.dong_thuan }
    };
  }
  return {
    ma,
    cfg,
    sw,
    cfgHash,
    dataHash,
    bars,
    frames,
    granville: granville2,
    blocked,
    limits,
    lowLiq,
    swingsW,
    wobs,
    phaseRun,
    phaseD,
    agree,
    stages,
    suit,
    zones,
    patterns,
    record,
    latest: () => bars.length ? record(bars.length - 1) : null,
    summary: () => summaryAt(bars.length - 1),
    summaryAt
  };
}

// src/lib/quant-core/cong0/gate1/hjoin.ts
var LEDGER_PREFIX = [
  ["SCR_CS_", "camslim"],
  ["SCR_BB_", "base-breakout"],
  ["SCR_CV_BUY_", "convergence"],
  ["SCR_SEPA_", "sepa"],
  ["SCR_PAT_BUY", "pattern"],
  ["SCR_PAT_W_BUY", "pattern"]
];
function filterOfSignal(signal, direction) {
  if (direction != null && direction < 0) return null;
  const hit = LEDGER_PREFIX.find(([p]) => signal.startsWith(p));
  return hit ? hit[1] : null;
}
function part2FromLedger(rows) {
  const out = [];
  for (const r3 of rows) {
    const f = filterOfSignal(String(r3.signal ?? ""), r3.direction);
    if (!f || !r3.symbol || !r3.signal_date) continue;
    out.push({ ma: String(r3.symbol).toUpperCase(), date: String(r3.signal_date).slice(0, 10), filter: f, signal: r3.signal });
  }
  return out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.ma < b.ma ? -1 : a.ma > b.ma ? 1 : 0);
}

// src/lib/quant-core/cycle3d/core/contract.ts
var VOTERS = ["weinstein", "cong0", "wyckoff", "timeCycle"];

// src/lib/quant-core/cycle3d/core/selected.json
var selected_default = {
  ruleVersion: "c3d-1.3.0",
  status: "TAM",
  note: "Ch\u01B0a ch\u1ECDn tr\xEAn dev. Sau khi ch\u1EA1y scripts/cycle3d-dev-run.ts, ch\xE9p selected.candidate.json v\xE0o \u0111\xE2y r\u1ED3i commit TR\u01AF\u1EDAC khi l\u1EADp t\u1EC7p \u0111\u0103ng k\xFD tr\u01B0\u1EDBc.",
  values: {}
};

// src/lib/quant-core/cycle3d/core/config.ts
var CYCLE3D_RULE_VERSION = "c3d-1.3.0";
var ENT_GRID = Object.freeze({ L: [8, 13, 20], W: [5, 10, 15], b: [0.01, 0.02, 0.03] });
var BASE_CONFIG = Object.freeze({
  groups: [["weinstein", "cong0"]],
  weinsteinMedianAge: { M: 12, W: 26, D: 60 },
  weinsteinW: "ma30",
  timeCycle: {
    // W: maxPeriod 40, windowMult 1,5 -> khởi động 100 tuần, vừa kho 1096 ngày của Gateway (bản nguyên mẫu 60 × 2 cần 180 tuần).
    W: { minPeriod: 10, maxPeriod: 40, windowMult: 1.5, minStrength: 0.55, minCv: 0.1 },
    D: { minPeriod: 8, maxPeriod: 50, windowMult: 2, minStrength: 0.55, minCv: 0.1 }
  },
  wyckoffZWindow: 5,
  maLechNhieu: { lookbackW: 52, share: 0.3 },
  // weinsteinW = "ma30" và W30 (MA30, dốc 4 tuần, phẳng 1%, xác nhận 2) CỐ ĐỊNH theo quy tắc cổ điển, vì Gateway chỉ có ≈ 156 tuần (MA200 tuần
  // của mtf3 cần ≈ 4 năm). Chu kỳ W maxPeriod 40 / windowMult 1,5 cũng cố định vì cùng lý do. Cả ba ghi vào tệp đăng ký trước như độ lệch
  // so với đặc tả mục 5, suy từ độ sâu dữ liệu, không từ lợi suất. Chỉ các khóa dưới đây chọn trên dev (core/selected.json).
  tam: ["groups", "weinsteinMedianAge", "cong0MedianAgeW", "timeCycle.W", "timeCycle.D.minStrength", "timeCycleWindowProb", "entry"]
});
var SCHOOL_NAMES = ["weinstein", "cong0", "wyckoff", "timeCycle", "elliott"];
var posInt = (x) => typeof x === "number" && Number.isInteger(x) && x > 0;
var unit = (x) => typeof x === "number" && x > 0 && x < 1;
function validateSelected(f) {
  const out = [];
  if (!f || typeof f !== "object") return ["t\u1EC7p ch\u1ECDn kh\xF4ng ph\u1EA3i \u0111\u1ED1i t\u01B0\u1EE3ng"];
  if (f.status !== "TAM" && f.status !== "DA_CHON") out.push("status ph\u1EA3i l\xE0 TAM ho\u1EB7c DA_CHON");
  if (f.ruleVersion !== CYCLE3D_RULE_VERSION) out.push(`ruleVersion ${String(f.ruleVersion)} kh\xE1c ${CYCLE3D_RULE_VERSION}`);
  const v = f.values ?? {};
  if (v.groups !== void 0) {
    const flat = Array.isArray(v.groups) ? v.groups.flat() : [];
    if (!(Array.isArray(v.groups) && v.groups.every((g) => Array.isArray(g) && g.length >= 2 && g.every((s2) => SCHOOL_NAMES.includes(s2) && s2 !== "elliott"))))
      out.push("groups ph\u1EA3i l\xE0 danh s\xE1ch nh\xF3m \u2265 2 tr\u01B0\u1EDDng ph\xE1i b\u1ECF phi\u1EBFu");
    else if (new Set(flat).size !== flat.length) out.push("m\u1ED9t tr\u01B0\u1EDDng ph\xE1i ch\u1EC9 \u0111\u01B0\u1EE3c n\u1EB1m trong m\u1ED9t nh\xF3m");
  }
  if (v.weinsteinMedianAge !== void 0 && !["M", "W", "D"].every((k) => posInt(v.weinsteinMedianAge?.[k]))) out.push("weinsteinMedianAge c\u1EA7n M, W, D nguy\xEAn d\u01B0\u01A1ng");
  if (v.cong0MedianAgeW !== void 0 && !posInt(v.cong0MedianAgeW)) out.push("cong0MedianAgeW ph\u1EA3i nguy\xEAn d\u01B0\u01A1ng");
  if (v.timeCycleMinStrength !== void 0 && !Object.values(v.timeCycleMinStrength).every(unit)) out.push("timeCycleMinStrength ph\u1EA3i trong (0; 1)");
  const wp = v.timeCycleWindowProb;
  if (wp !== void 0) {
    const okEdges = Array.isArray(wp.edges) && wp.edges.length >= 1 && wp.edges.every((x, i) => typeof x === "number" && x >= 0 && x < 1 && (i === 0 || x > wp.edges[i - 1]));
    const okP = Array.isArray(wp.p) && wp.p.length === (wp.edges?.length ?? -1) && wp.p.every((x) => x === null || typeof x === "number" && x >= 0 && x <= 1);
    if (!okEdges || !okP) out.push("timeCycleWindowProb c\u1EA7n edges t\u0103ng d\u1EA7n trong [0; 1) v\xE0 p c\xF9ng \u0111\u1ED9 d\xE0i, m\u1ED7i ph\u1EA7n t\u1EED trong [0; 1] ho\u1EB7c null");
  }
  const en = v.entry;
  if (en !== void 0 && !(en && ENT_GRID.L.includes(en.L) && ENT_GRID.W.includes(en.W) && ENT_GRID.b.includes(en.b) && ENT_GRID.W.includes(en.w2)))
    out.push("entry ph\u1EA3i n\u1EB1m tr\xEAn l\u01B0\u1EDBi ENT_GRID (L 8/13/20, W 5/10/15, b 1/2/3%, w2 5/10/15)");
  return out;
}
function withSelected(base, f) {
  const issues = validateSelected(f);
  if (issues.length) throw new Error(`core/selected.json kh\xF4ng h\u1EE3p l\u1EC7: ${issues.join("; ")}`);
  const v = f.values ?? {};
  const tam = new Set(base.tam);
  const cfg = { ...base, timeCycle: { W: { ...base.timeCycle.W }, D: { ...base.timeCycle.D } }, weinsteinMedianAge: { ...base.weinsteinMedianAge }, groups: base.groups.map((g) => [...g]) };
  if (v.groups) {
    cfg.groups = v.groups.map((g) => [...g].sort());
    tam.delete("groups");
  }
  if (v.weinsteinMedianAge) {
    cfg.weinsteinMedianAge = { ...v.weinsteinMedianAge };
    tam.delete("weinsteinMedianAge");
  }
  if (v.cong0MedianAgeW) {
    cfg.cong0MedianAgeW = v.cong0MedianAgeW;
    tam.delete("cong0MedianAgeW");
  }
  if (v.timeCycleMinStrength?.W) {
    cfg.timeCycle.W.minStrength = v.timeCycleMinStrength.W;
    tam.delete("timeCycle.W");
  }
  if (v.timeCycleMinStrength?.D) {
    cfg.timeCycle.D.minStrength = v.timeCycleMinStrength.D;
    tam.delete("timeCycle.D.minStrength");
  }
  if (v.timeCycleWindowProb) {
    cfg.timeCycleWindowProb = { edges: [...v.timeCycleWindowProb.edges], p: [...v.timeCycleWindowProb.p] };
    tam.delete("timeCycleWindowProb");
  }
  if (v.entry) {
    cfg.entry = { ...v.entry };
    tam.delete("entry");
  }
  cfg.tam = [...tam];
  return cfg;
}
function windowProbOf(cfg, strength) {
  const t = cfg.timeCycleWindowProb;
  if (!t || strength == null || !Number.isFinite(strength)) return null;
  let k = -1;
  for (let i = 0; i < t.edges.length; i++) if (strength >= t.edges[i]) k = i;
  return k < 0 ? null : t.p[k] ?? null;
}
var CYCLE3D_SELECTED = selected_default;
var CYCLE3D_CONFIG = Object.freeze(withSelected(BASE_CONFIG, CYCLE3D_SELECTED));
var cycle3dConfigHash = (cfg = CYCLE3D_CONFIG) => `sha256:${sha256Hex(stableStringify({ v: CYCLE3D_RULE_VERSION, cfg }))}`;

// src/lib/quant-core/validation/runs-c3d.json
var runs_c3d_default = {
  ruleVersion: "c3d-1.3.0",
  note: 'Ch\u01B0a c\xF3 l\u1EA7n ch\u1EA1y. scripts/cycle3d-lock-run.ts ghi runs-c3d.json sau l\u1EA7n ch\u1EA1y t\u1EADp kh\xF3a DUY NH\u1EA4T; ch\xE9p t\u1EC7p \u0111\xF3 v\xE0o \u0111\xE2y v\xE0 commit. L\u1EA7n ch\u1EA1y dev ch\u1EC9 ghi dataset "dev" (THU_NGHIEM).',
  runs: []
};

// src/lib/quant-core/validation/registry.ts
var MTF = "backend/src/market/structure/MTF-v3-prereg.md";
var CG = "backend/src/market/cashGate/CG-prereg.md";
var RON = "backend/src/market/riskOnValidation/RON-results.md";
var C0 = "docs/cong0/Cong0-v0.4-prereg (ch\u01B0a commit)";
var C3D = "docs/cycle3d/v1.3-prereg (ch\u01B0a commit; \u0111\u1EB7c t\u1EA3 v1.3 m\u1EE5c 7)";
var HYPOTHESES = [
  ...["H1", "H2", "H3", "H4", "H5", "H6"].map((h) => ({
    id: `MTF3/${h}`,
    system: "MTF v3",
    family: "mtf3",
    primary: false,
    statement: `MTF v3 ${h} (xem t\u1EC7p \u0111\u0103ng k\xFD tr\u01B0\u1EDBc)`,
    criterion: "BH q 0,1 tr\xEAn h\u1ECD H1\u2013H6, l\u1EE3i su\u1EA5t v\u01B0\u1EE3t sau ph\xED",
    prereg: MTF
  })),
  ...["H1", "H1b", "H2", "H3"].map((h) => ({
    id: `CG/${h}`,
    system: "cashGate CG-r1",
    family: "cashGate",
    primary: false,
    statement: `cashGate ${h}: gi\u1EA3m t\u1EF7 tr\u1ECDng theo quy t\u1EAFc ${h}`,
    criterion: "nh\u01B0 CG-prereg.md",
    prereg: CG
  })),
  { id: "RON/IC", system: "Risk-On Index", family: "ron", primary: true, statement: "RON d\u1EF1 b\xE1o l\u1EE3i su\u1EA5t VN-Index", criterion: "IC c\xF3 KTC95 kh\xF4ng ch\u1EE9a 0, c\xF9ng d\u1EA5u hai n\u1EEDa", prereg: RON },
  { id: "C0/TC-1", system: "C\u1ED5ng 0 v0.4", family: "cong0", primary: true, statement: "S\u1EF1 ki\u1EC7n mua ph\xF9 h\u1EE3p c\u1EE7a C\u1ED5ng 0 c\xF3 l\u1EE3i su\u1EA5t v\u01B0\u1EE3t d\u01B0\u01A1ng sau ph\xED", criterion: "TC-1: hi\u1EC7u \u1EE9ng \u2265 0,5%, n \u2265 200, c\u1EADn d\u01B0\u1EDBi KTC90 > 0, hai n\u1EEDa c\xF9ng d\u1EA5u", prereg: C0, gates: "Nh\xE3n mua C\u1ED5ng 0 l\xEAn \u0110\xC3 KI\u1EC2M \u0110\u1ECANH" },
  { id: "C0/TC-2", system: "C\u1ED5ng 0 v0.4", family: "cong0", primary: true, statement: "M\xE1y pha \u1ED5n \u0111\u1ECBnh: \u2264 8 l\u1EA7n \u0111\u1ED5i pha / n\u0103m, \u2264 25% h\u1EE7y, tr\u1EC5 \u2264 3 tu\u1EA7n", criterion: "TC-2", prereg: C0 },
  { id: "C3D/H-ENS-1", system: "cycle3d v1.3", family: "cycle3d-ens", primary: true, statement: "L\u1EA7n \u0111\u1EA7u \u0111\u1ED3ng thu\u1EADn TANG (k \u2265 3) c\xF3 l\u1EE3i su\u1EA5t v\u01B0\u1EE3t 20 phi\xEAn d\u01B0\u01A1ng sau ph\xED", criterion: "TC-1 v\xE0 BH q 0,1 c\xF9ng H-ENS-1B (hai bi\u1EBFn th\u1EC3 \u0111\u1ED3ng thu\u1EADn)", prereg: C3D, gates: "Nh\xE3n \u0111\u1ED3ng thu\u1EADn TANG l\xEAn \u0110\xC3 KI\u1EC2M \u0110\u1ECANH" },
  { id: "C3D/H-ENS-1B", system: "cycle3d v1.3", family: "cycle3d-ens", primary: true, statement: "Bi\u1EBFn th\u1EC3 ch\u1EC9 theo h\u01B0\u1EDBng: l\u1EA7n \u0111\u1EA7u \u2265 2 phi\u1EBFu TANG, kh\xF4ng phi\u1EBFu GIAM, n \u2265 3 c\xF3 l\u1EE3i su\u1EA5t v\u01B0\u1EE3t 20 phi\xEAn d\u01B0\u01A1ng sau ph\xED", criterion: "TC-1 v\xE0 BH q 0,1 c\xF9ng H-ENS-1", prereg: C3D, gates: "Nh\xE3n h\u01B0\u1EDBng TANG l\xEAn \u0110\xC3 KI\u1EC2M \u0110\u1ECANH" },
  { id: "C3D/H-ENS-2", system: "cycle3d v1.3", family: "cycle3d-ens", primary: true, statement: "T\xEDn hi\u1EC7u mua C\u1ED5ng 0 khi \u0111\u1ED3ng thu\u1EADn cao t\u1ED1t h\u01A1n khi \u0111\u1ED3ng thu\u1EADn th\u1EA5p", criterion: "ch\xEAnh l\u1EC7ch cao \u2212 th\u1EA5p, c\u1EADn d\u01B0\u1EDBi KTC90 > 0", prereg: C3D, gates: "B\u1EADt quy t\u1EAFc h\u1EA1 LECH_NGUOC (buyCap CO_DIEU_KIEN)" },
  { id: "C3D/H-ENS-3", system: "cycle3d v1.3", family: "cycle3d-ens", primary: true, statement: "C\u1EEDa s\u1ED5 th\u1EDDi gian tr\xFAng \u0111\xE1y nhi\u1EC1u h\u01A1n placebo th\u1EDDi gian", criterion: "lift \u2265 1,2 v\xE0 c\u1EADn d\u01B0\u1EDBi KTC90 > 1", prereg: C3D, gates: "Hi\u1EC7n c\u1EEDa s\u1ED5 th\u1EDDi gian; kh\xF4ng \u0111\u1EA1t th\xEC \u1EA9n" },
  { id: "C3D/H-ENS-4", system: "cycle3d v1.3", family: "cycle3d-ens", primary: true, statement: "L\u1EA7n \u0111\u1EA7u \u0111\u1ED3ng thu\u1EADn GIAM (k \u2265 3) c\xF3 l\u1EE3i su\u1EA5t v\u01B0\u1EE3t 20 phi\xEAn \xE2m", criterion: "c\u1EADn tr\xEAn KTC90 < 0", prereg: C3D, gates: "Nh\xE3n \u0111\u1ED3ng thu\u1EADn GIAM d\xF9ng l\xE0m c\u1EA3nh b\xE1o tho\xE1t" },
  { id: "C3D/H-ENT-1", system: "cycle3d v1.3", family: "cycle3d-entry", primary: false, statement: "Mua nh\u1ECBp ki\u1EC3m tra l\u1EA1i pivot t\u1ED1t h\u01A1n mua m\u1EDF c\u1EEDa tu\u1EA7n sau", criterion: "so c\u1EB7p ITT, c\u1EADn d\u01B0\u1EDBi KTC90 > 0, t\u1EF7 l\u1EC7 kh\u1EDBp \u2265 40%, BH q 0,1", prereg: C3D },
  { id: "C3D/H-ENT-2", system: "cycle3d v1.3", family: "cycle3d-entry", primary: false, statement: "Mua theo t\xEDn hi\u1EC7u ng\xE0y c\u1EE7a C\u1ED5ng 0 trong c\u1EEDa s\u1ED5 W phi\xEAn t\u1ED1t h\u01A1n", criterion: "so c\u1EB7p ITT, c\u1EADn d\u01B0\u1EDBi KTC90 > 0, t\u1EF7 l\u1EC7 kh\u1EDBp \u2265 40%, BH q 0,1", prereg: C3D },
  { id: "C3D/H-REG-1", system: "cycle3d v1.3", family: "cycle3d-entry", primary: false, statement: "L\u1ECDc theo ch\u1EBF \u0111\u1ED9 HMM gi\u1EEF l\u1EA1i nh\xF3m t\u1ED1t h\u01A1n nh\xF3m b\u1ECF", criterion: "gi\u1EEF \u2212 b\u1ECF c\u1EADn d\u01B0\u1EDBi KTC90 > 0 v\xE0 TB nh\xF3m gi\u1EEF > 0, BH q 0,1", prereg: C3D, gates: "HMM thay regime.js l\xE0m c\u1ED5ng th\u1ECB tr\u01B0\u1EDDng" }
];
function parseRunsFile(f) {
  const o = f;
  if (!o || !Array.isArray(o.runs)) throw new Error("runs-c3d.json: thi\u1EBFu m\u1EA3ng runs");
  const ids = new Set(HYPOTHESES.map((h) => h.id));
  return o.runs.map((r3, i) => {
    const x = r3;
    const bad = !x || typeof x.id !== "string" || !ids.has(x.id) || !/^\d{4}-\d{2}-\d{2}$/.test(String(x.date)) || !["dev", "lock", "legacy"].includes(x.dataset) || !["DAT", "KHONG_DAT", "KHONG_KET_LUAN"].includes(x.verdict) || x.p !== null && typeof x.p !== "number" || typeof x.summary !== "string" || typeof x.source !== "string" || x.dataset === "lock" && (typeof x.specCommit !== "string" || !/^[0-9a-f]{7,40}$/.test(x.specCommit));
    if (bad) throw new Error(`runs-c3d.json: d\xF2ng ${i} sai khu\xF4n (${JSON.stringify(r3).slice(0, 120)})`);
    return { id: x.id, date: x.date, dataset: x.dataset, verdict: x.verdict, universe: x.universe ?? null, specCommit: x.specCommit ?? null, p: x.p ?? null, summary: x.summary, source: x.source };
  });
}
var LEGACY_RUNS = [
  { id: "MTF3/H1", date: "2026-10-30", dataset: "legacy", verdict: "KHONG_DAT", universe: 546, specCommit: null, p: 0.093, summary: "+1,03% [\u22120,47%; +2,64%] n 845, q 0,558", source: MTF },
  { id: "MTF3/H2", date: "2026-10-30", dataset: "legacy", verdict: "KHONG_DAT", universe: 546, specCommit: null, p: 0.857, summary: "\u22121,81% n 47, q 0,989", source: MTF },
  { id: "MTF3/H3", date: "2026-10-30", dataset: "legacy", verdict: "KHONG_DAT", universe: 546, specCommit: null, p: 0.989, summary: "\u22122,80% n 76, q 0,989", source: MTF },
  { id: "MTF3/H4", date: "2026-10-30", dataset: "legacy", verdict: "KHONG_DAT", universe: 546, specCommit: null, p: 0.405, summary: "+0,08% n 1058, q 0,989", source: MTF },
  { id: "MTF3/H5", date: "2026-10-30", dataset: "legacy", verdict: "KHONG_DAT", universe: 546, specCommit: null, p: null, summary: "nh\xF3m b\u1ECB c\u1EA5m \u2212 \u0111\u01B0\u1EE3c ph\xE9p +0,86% (c\u1ED5ng c\u1EA5m kh\xF4ng gi\xFAp)", source: MTF },
  { id: "MTF3/H6", date: "2026-10-30", dataset: "legacy", verdict: "KHONG_DAT", universe: 546, specCommit: null, p: 0.962, summary: "\u22122,61% n 45, q 0,989", source: MTF },
  ...["H1", "H1b", "H2", "H3"].map((h) => ({ id: `CG/${h}`, date: "2026-11-05", dataset: "legacy", verdict: "KHONG_DAT", universe: null, specCommit: null, p: null, summary: "pass = false (cg-r1-report.json)", source: "backend/src/market/cashGate/cg-r1-report.json" })),
  { id: "RON/IC", date: "2026-10-16", dataset: "legacy", verdict: "KHONG_DAT", universe: null, specCommit: null, p: null, summary: "IC +0,049, KTC95 ch\u1EE9a 0, \u0111\u1ED5i d\u1EA5u gi\u1EEFa hai n\u1EEDa", source: RON }
];
var RUNS = [...LEGACY_RUNS, ...parseRunsFile(runs_c3d_default)];
function statusOf(id, runs = RUNS) {
  const mine = runs.filter((r3) => r3.id === id).sort((a, b) => a.date.localeCompare(b.date));
  const final = [...mine].reverse().find((r3) => r3.dataset === "lock" || r3.dataset === "legacy");
  if (final) {
    if (final.dataset === "lock" && !final.specCommit) return "KHONG_KET_LUAN";
    return final.verdict === "DAT" ? "DA_KIEM_DINH" : final.verdict === "KHONG_DAT" ? "KHONG_DAT" : "KHONG_KET_LUAN";
  }
  return mine.some((r3) => r3.dataset === "dev") ? "THU_NGHIEM" : "MO_TA";
}

// src/lib/quant-core/phaseCore/canonical.ts
var STAGE = { S1: "TICH_LUY", S2: "TANG", S3: "PHAN_PHOI", S4: "GIAM", NA: "KHONG_RO" };
var fromStage4 = (s2) => STAGE[s2] ?? "KHONG_RO";
var CONG0 = {
  P0: { state: "KHONG_RO", sub: null },
  P1: { state: "TICH_LUY", sub: null },
  P2: { state: "TANG", sub: null },
  P3: { state: "TANG", sub: "DIEU_CHINH" },
  P4: { state: "PHAN_PHOI", sub: null },
  P5: { state: "GIAM", sub: "BAT_DAU" },
  P6: { state: "GIAM", sub: null }
};
var fromCong0Phase = (p) => CONG0[p] ?? { state: "KHONG_RO", sub: null };
var fromTrend3 = (t) => t === "TANG" ? "TANG" : t === "GIAM" ? "GIAM" : "KHONG_RO";
function fromWyckoff(kind, phase) {
  if (!kind || !phase) return "KHONG_RO";
  const up = kind === "accumulation" || kind === "re-accumulation";
  const down = kind === "distribution" || kind === "re-distribution";
  if (!up && !down) return "KHONG_RO";
  if (phase === "E") return up ? "TANG" : "GIAM";
  return up ? "TICH_LUY" : "PHAN_PHOI";
}
var fromElliottDir = (dir) => dir === 1 ? "TANG" : dir === -1 ? "GIAM" : "KHONG_RO";
var opposite = (a, b) => a === "TANG" && b === "GIAM" || a === "GIAM" && b === "TANG";

// src/lib/quant-core/phaseCore/weinstein.ts
function stagesOnDaily(daily, frame, r3 = ribbon3(daily)) {
  if (frame === "D") {
    const s3 = stageSeries(r3.D);
    return { stage: s3.stage, age: s3.stageAge, state: s3.stage.map(fromStage4) };
  }
  const s2 = stageSeries(frame === "W" ? r3.W : r3.M), idx2 = frame === "W" ? r3.wIdx : r3.mIdx;
  const stage = idx2.map((j) => j >= 0 ? s2.stage[j] : "NA");
  return { stage, age: idx2.map((j) => j >= 0 ? s2.stageAge[j] : 0), state: stage.map(fromStage4) };
}
var W30 = Object.freeze({ ma: 30, slopeLen: 4, flat: 0.01, confirm: 2, version: "w30-1.0" });
function stagesMa30(weekly, p = W30) {
  const n = weekly.length, ma = new Array(n).fill(NaN), stage = new Array(n).fill("NA"), age = new Array(n).fill(0);
  let sum = 0;
  for (let j = 0; j < n; j++) {
    sum += weekly[j].close;
    if (j >= p.ma) sum -= weekly[j - p.ma].close;
    if (j >= p.ma - 1) ma[j] = sum / p.ma;
  }
  let cur = "NA", a = 0, cand = null, candN = 0, lastTrend = "NA";
  for (let j = 0; j < n; j++) {
    const m = ma[j], mp = j >= p.slopeLen ? ma[j - p.slopeLen] : NaN, c = weekly[j].close;
    let raw = "NA";
    if (Number.isFinite(m) && Number.isFinite(mp) && mp > 0) {
      const slope2 = (m - mp) / mp;
      if (slope2 > p.flat && c > m) raw = "S2";
      else if (slope2 < -p.flat && c < m) raw = "S4";
      else {
        const lt2 = lastTrend;
        raw = lt2 === "S2" || lt2 === "S3" ? "S3" : lt2 === "S4" || lt2 === "S1" ? "S1" : c >= m ? "S1" : "S3";
      }
    }
    if (raw === "NA") {
      stage[j] = cur;
      age[j] = a;
      continue;
    }
    if (cur === "NA") {
      cur = raw;
      a = 1;
      cand = null;
      candN = 0;
    } else if (raw === cur) {
      a++;
      cand = null;
      candN = 0;
    } else {
      if (raw === cand) candN++;
      else {
        cand = raw;
        candN = 1;
      }
      if (candN >= p.confirm) {
        cur = raw;
        a = candN;
        cand = null;
        candN = 0;
      } else a++;
    }
    if (cur === "S2" || cur === "S4") lastTrend = cur;
    else if (cur === "S1" || cur === "S3") lastTrend = cur;
    stage[j] = cur;
    age[j] = a;
  }
  return { stage, age, ma };
}

// src/lib/quant-core/cycle3d/schools/common.ts
var clip = (x, lo, hi) => Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : NaN;
var nz = (x) => x == null || !Number.isFinite(x) ? null : Math.round(x * 1e6) / 1e6;
function unclear(school, ruleVersion, frame, warning, votes = true) {
  return {
    school,
    ruleVersion,
    frame,
    barIndex: -1,
    barDate: null,
    x: null,
    y: null,
    z: null,
    state: "KHONG_RO",
    nativeLabel: "\u2014",
    window: null,
    invalidation: null,
    confidence: 0,
    status: "MO_TA",
    votes,
    warnings: [warning]
  };
}

// src/lib/quant-core/cycle3d/schools/weinstein.ts
function weinsteinViews(input, cfg) {
  const r3 = ribbon3(input.daily), t = input.daily.length - 1;
  const ma30w = sma(input.weekly.map((b) => b.close), 30);
  const inval = input.wClosed >= 0 ? nz(ma30w[input.wClosed]) : null;
  const wk = input.weekly.slice(0, input.wClosed + 1), w30 = cfg.weinsteinW === "ma30" ? stagesMa30(wk) : null;
  return ["M", "W", "D"].map((frame) => {
    if (frame === "W" && w30) {
      const j = input.wClosed, stage2 = j >= 0 ? w30.stage[j] : "NA", m = j >= 0 ? w30.ma[j] : NaN, atr5 = j >= 0 ? r3.W.atr[j] : NaN;
      const close2 = j >= 0 ? wk[j].close : NaN;
      return {
        school: "weinstein",
        ruleVersion: W30.version,
        frame,
        barIndex: j,
        barDate: j >= 0 ? wk[j].date : null,
        x: stage2 === "NA" ? null : nz(clip(w30.age[j] / cfg.weinsteinMedianAge.W, 0, 1)),
        y: Number.isFinite(close2) && Number.isFinite(m) && atr5 > 0 ? nz(clip((close2 - m) / (3 * atr5), -1, 1)) : null,
        z: null,
        state: fromStage4(stage2),
        nativeLabel: stage2,
        window: null,
        invalidation: nz(m),
        confidence: stage2 === "NA" ? 0 : 1,
        status: "MO_TA",
        votes: true,
        warnings: stage2 === "NA" ? ["CHUA_CO_BANG_KM", "CHUA_DU_DU_LIEU"] : ["CHUA_CO_BANG_KM"]
      };
    }
    const s2 = stagesOnDaily(input.daily, frame, r3);
    const stage = s2.stage[t] ?? "NA", age = s2.age[t] ?? 0;
    const series = frame === "D" ? r3.D : frame === "W" ? r3.W : r3.M;
    const bi = frame === "D" ? t : frame === "W" ? r3.wIdx[t] : r3.mIdx[t];
    const close = bi >= 0 ? series.bars[bi].close : NaN, ma200 = bi >= 0 ? series.ma200[bi] : NaN, atr4 = bi >= 0 ? series.atr[bi] : NaN;
    const warnings = ["CHUA_CO_BANG_KM"];
    if (stage === "NA") warnings.push("CHUA_DU_DU_LIEU");
    return {
      school: "weinstein",
      ruleVersion: `mtf3-${MTF3_VERSION}`,
      frame,
      barIndex: bi,
      barDate: bi >= 0 ? series.bars[bi].date : null,
      x: stage === "NA" ? null : nz(clip(age / cfg.weinsteinMedianAge[frame], 0, 1)),
      y: Number.isFinite(close) && Number.isFinite(ma200) && atr4 > 0 ? nz(clip((close - ma200) / (3 * atr4), -1, 1)) : null,
      z: null,
      state: s2.state[t] ?? "KHONG_RO",
      nativeLabel: stage,
      window: null,
      invalidation: frame === "W" ? inval : null,
      confidence: stage === "NA" ? 0 : 1,
      status: "MO_TA",
      votes: true,
      warnings
    };
  });
}

// src/lib/quant-core/cycle3d/schools/cong0.ts
function cong0Views(a, cfg, at) {
  if (!a || !a.bars.length) return ["M", "W", "D"].map((f) => unclear("cong0", CONG0_RULE_VERSION, f, "KHONG_CO_DU_LIEU"));
  const t = at ?? a.bars.length - 1;
  if (t < 0 || t >= a.bars.length) throw new Error(`cong0Views: ch\u1EC9 s\u1ED1 ${t} ngo\xE0i chu\u1ED7i (${a.bars.length} phi\xEAn)`);
  const r3 = a.record(t);
  const lab = r3.tin_hieu.nhan;
  const z = lab ? lab[0] === "M" ? 1 : lab[0] === "B" ? -1 : 0 : null;
  const base = { school: "cong0", ruleVersion: CONG0_RULE_VERSION, window: null, status: "MO_TA", votes: true };
  const w = a.frames.wIdx[t], m = a.frames.mIdx[t];
  const c = fromCong0Phase(r3.pha.ma);
  const warnW = [];
  if (r3.pha.tam) warnW.push("PHA_TAM");
  if (r3.pha.pha_tam && r3.pha.pha_tam !== r3.pha.ma) warnW.push(`TUAN_DANG_CHAY:${r3.pha.pha_tam}`);
  if (r3.pha.bat_thuong) warnW.push("CHUYEN_PHA_BAT_THUONG");
  if (r3.co.pha_lech_s4) warnW.push("PHA_LECH_S4");
  if (c.sub) warnW.push(`NHAN_PHU:${c.sub}`);
  const W2 = {
    ...base,
    frame: "W",
    barIndex: w,
    barDate: w >= 0 ? a.frames.w1.bars[w].date : null,
    x: r3.pha.ma === "P0" ? null : nz(clip(r3.pha.so_nen_o_pha / (cfg.cong0MedianAgeW ?? cfg.weinsteinMedianAge.W), 0, 1)),
    y: r3.chi_bao.w1.do_lech == null ? null : nz(clip(r3.chi_bao.w1.do_lech / 3, -1, 1)),
    z,
    state: c.state,
    nativeLabel: r3.pha.ma,
    invalidation: nz(r3.chi_bao.w1.ma ?? NaN),
    confidence: r3.pha.ma === "P0" ? 0 : 1,
    warnings: warnW
  };
  const trendView = (frame, huong, bi, date) => ({
    ...base,
    frame,
    barIndex: bi,
    barDate: date,
    x: null,
    y: null,
    z,
    state: fromTrend3(huong),
    nativeLabel: huong ?? "\u2014",
    invalidation: null,
    confidence: huong ? 1 : 0,
    warnings: huong ? [] : ["CHUA_DU_DU_LIEU"]
  });
  return [
    trendView("M", r3.khung.thang.huong, m, m >= 0 ? a.frames.mn.bars[m].date : null),
    W2,
    trendView("D", r3.khung.ngay.huong, t, a.bars[t].date.slice(0, 10))
  ];
}

// src/lib/quant-core/cycle3d/schools/wyckoff.ts
var VERSION = "wy-pro-1.1";
var X_OF = { A: 0, B: 0.25, C: 0.5, D: 0.75, E: 1 };
var SHORT = { accumulation: "acc", "re-accumulation": "reacc", distribution: "dist", "re-distribution": "redist", undetermined: "und" };
function median(xs) {
  const s2 = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return s2.length ? s2[Math.floor(s2.length / 2)] : NaN;
}
function effortResult(bars, dir, win2) {
  const n = bars.length;
  if (n < 25) return null;
  const vals = [];
  for (let i = n - win2; i < n; i++) {
    const past = bars.slice(Math.max(0, i - 20), i);
    const mr = median(past.map((b) => b.high - b.low)), mv = median(past.map((b) => b.volume));
    const rng2 = bars[i].high - bars[i].low, vol = bars[i].volume;
    if (!(mr > 0) || !(mv > 0) || !(rng2 > 0) || !(vol > 0)) continue;
    vals.push(Math.log(rng2 / mr) - Math.log(vol / mv));
  }
  if (!vals.length) return null;
  return nz(clip(dir * vals.reduce((s2, v) => s2 + v, 0) / vals.length, -1, 1));
}
var LIMIT3 = 750;
function view(bars, frame, cfg, res) {
  if (!res) return unclear("wyckoff", VERSION, frame, "CHUA_DU_DU_LIEU");
  const s2 = res.current, i = bars.length - 1;
  if (!s2) return { ...unclear("wyckoff", res.version, frame, "KHONG_CO_CAU_TRUC"), barIndex: i, barDate: bars[i].date };
  const state = fromWyckoff(s2.kind, s2.phase);
  const h = s2.resistance - s2.support, c = bars[i].close;
  const dir = s2.side === "short" ? -1 : 1;
  const warnings = s2.kind === "undetermined" ? ["CHUA_PHAN_LOAI"] : [];
  return {
    school: "wyckoff",
    ruleVersion: res.version,
    frame,
    barIndex: i,
    barDate: bars[i].date,
    x: X_OF[s2.phase],
    y: h > 0 ? nz(clip(2 * (c - s2.support) / h - 1, -1, 1)) : null,
    z: effortResult(bars, dir, cfg.wyckoffZWindow),
    state,
    nativeLabel: `${SHORT[s2.kind] ?? s2.kind}-${s2.phase}`,
    window: null,
    invalidation: nz(s2.side === "short" ? s2.resistance : s2.support),
    confidence: s2.kind === "undetermined" ? 0.3 : 1,
    status: "MO_TA",
    votes: true,
    warnings
  };
}
function wyckoffViews(input, cfg, opts = {}) {
  const wk = input.weekly.slice(0, input.wClosed + 1).slice(-LIMIT3), d = input.daily.slice(-LIMIT3);
  const wr = wk.length >= 30 ? wyckoffPro(wk, "W", PRO_PARAMS_V11.W) : null;
  if (opts.skipD) {
    const W3 = view(wk, "W", cfg, wr);
    if (W3.barIndex >= 0) W3.barIndex = input.wClosed;
    return [unclear("wyckoff", VERSION, "M", "KHUNG_KHONG_HO_TRO"), W3, unclear("wyckoff", VERSION, "D", "BO_QUA_KHUNG_D")];
  }
  const dr = d.length >= 60 ? wyckoffPro(d, "D", PRO_PARAMS_V11.D, { weekSide: wr ? weekSideFn(wr, wk, d) : () => null }) : null;
  const W2 = view(wk, "W", cfg, wr), D = view(d, "D", cfg, dr);
  if (W2.barIndex >= 0) W2.barIndex = input.wClosed;
  if (D.barIndex >= 0) D.barIndex = input.daily.length - 1;
  return [unclear("wyckoff", VERSION, "M", "KHUNG_KHONG_HO_TRO"), W2, D];
}

// src/lib/quant-core/cycle3d/schools/timeCycleCore.ts
var TIME_CYCLE_W1 = { minPeriod: 10, maxPeriod: 60, windowMult: 2, minStrength: 0.55, minCv: 0.1 };
var TAU = Math.PI * 2;
function highPass(x, period) {
  const w = 0.707 * TAU / period;
  const a = (Math.cos(w) + Math.sin(w) - 1) / Math.cos(w);
  const out = new Array(x.length).fill(0);
  for (let i = 2; i < x.length; i++) {
    out[i] = (1 - a / 2) ** 2 * (x[i] - 2 * x[i - 1] + x[i - 2]) + 2 * (1 - a) * out[i - 1] - (1 - a) ** 2 * out[i - 2];
  }
  return out;
}
function superSmoother(x, period) {
  const a1 = Math.exp(-1.414 * Math.PI / period);
  const c2 = 2 * a1 * Math.cos(1.414 * Math.PI / period);
  const c3 = -a1 * a1;
  const c1 = 1 - c2 - c3;
  const out = new Array(x.length).fill(0);
  for (let i = 2; i < x.length; i++) out[i] = c1 * (x[i] + x[i - 1]) / 2 + c2 * out[i - 1] + c3 * out[i - 2];
  return out;
}
var TABLES = /* @__PURE__ */ new Map();
function dftTables(p) {
  const win2 = Math.round(p.windowMult * p.maxPeriod), key = `${win2}|${p.minPeriod}|${p.maxPeriod}`;
  const hit = TABLES.get(key);
  if (hit) return hit;
  const hann = new Float64Array(win2), cos = [], sin = [];
  for (let m = 0; m < win2; m++) hann[m] = 0.5 - 0.5 * Math.cos(TAU * (m + 0.5) / win2);
  for (let P2 = p.minPeriod; P2 <= p.maxPeriod; P2++) {
    const w = TAU / P2, c = new Float64Array(win2), s2 = new Float64Array(win2);
    for (let m = 0; m < win2; m++) {
      const t = m - (win2 - 1);
      c[m] = Math.cos(w * t);
      s2[m] = Math.sin(w * t);
    }
    cos.push(c);
    sin.push(s2);
  }
  const tb = { win: win2, hann, cos, sin };
  TABLES.set(key, tb);
  return tb;
}
function analyzeAt(filt, i, p, periodHist) {
  const tb = dftTables(p), win2 = tb.win;
  const empty = { index: i, period: null, strength: 0, phaseDeg: null, x: null, y: null, z: 0, state: "KHONG_RO", nextTrough: null };
  const warm = win2 + p.maxPeriod;
  if (i < warm) return empty;
  const start = i - win2 + 1;
  let best = -1, bestP = 0, total = 0, bestA = 0, bestB = 0;
  const powers = [];
  for (let P2 = p.minPeriod; P2 <= p.maxPeriod; P2++) {
    const cs = tb.cos[P2 - p.minPeriod], sn = tb.sin[P2 - p.minPeriod];
    let re = 0, im = 0;
    for (let m = 0; m < win2; m++) {
      const hf = tb.hann[m] * filt[start + m];
      re += hf * cs[m];
      im += hf * sn[m];
    }
    const pw = re * re + im * im;
    powers.push(pw);
    total += pw;
    if (pw > best) {
      best = pw;
      bestP = P2;
      bestA = re;
      bestB = im;
    }
  }
  if (total <= 0) return empty;
  let band = 0;
  for (let P2 = p.minPeriod; P2 <= p.maxPeriod; P2++) if (Math.abs(P2 - bestP) <= 0.15 * bestP) band += powers[P2 - p.minPeriod];
  const strength = band / total;
  periodHist.push(bestP);
  const theta = Math.atan2(bestB, bestA);
  const psi0 = -theta - filterPhase(TAU / bestP, p);
  let phase = (psi0 + Math.PI) % TAU;
  if (phase < 0) phase += TAU;
  const phaseDeg = phase * 360 / TAU;
  const state = strength < p.minStrength ? "KHONG_RO" : stateFromPhase(phaseDeg);
  let nextTrough = null;
  if (state !== "KHONG_RO") {
    const recent = periodHist.slice(-Math.max(3, Math.round(3 * bestP / 1)));
    const mean2 = recent.reduce((s2, v) => s2 + v, 0) / recent.length;
    const sd = Math.sqrt(recent.reduce((s2, v) => s2 + (v - mean2) ** 2, 0) / recent.length);
    const cv = Math.max(p.minCv, sd / mean2);
    const ahead = bestP * (1 - phaseDeg / 360);
    const half = bestP * cv;
    nextTrough = { fromIndex: Math.max(i + 1, Math.round(i + ahead - half)), toIndex: Math.round(i + ahead + half) };
  }
  return { index: i, period: bestP, strength, phaseDeg, x: phaseDeg / 360, y: Math.cos(psi0), z: strength, state, nextTrough };
}
function filterPhase(w, p) {
  const cx = (re, im) => ({ re, im });
  const mul = (a2, b) => cx(a2.re * b.re - a2.im * b.im, a2.re * b.im + a2.im * b.re);
  const zinv = cx(Math.cos(w), -Math.sin(w));
  const zinv2 = mul(zinv, zinv);
  const wc = 0.707 * TAU / p.maxPeriod;
  const a = (Math.cos(wc) + Math.sin(wc) - 1) / Math.cos(wc);
  const one = cx(1, 0);
  const omz = cx(1 - zinv.re, -zinv.im);
  const numHp = mul(omz, omz);
  const denHp = cx(1 - 2 * (1 - a) * zinv.re + (1 - a) ** 2 * zinv2.re, -2 * (1 - a) * zinv.im + (1 - a) ** 2 * zinv2.im);
  const a1 = Math.exp(-1.414 * Math.PI / p.minPeriod);
  const c2 = 2 * a1 * Math.cos(1.414 * Math.PI / p.minPeriod), c3 = -a1 * a1;
  const numSs = cx(one.re + zinv.re, zinv.im);
  const denSs = cx(1 - c2 * zinv.re - c3 * zinv2.re, -c2 * zinv.im - c3 * zinv2.im);
  const arg = (z) => Math.atan2(z.im, z.re);
  return arg(numHp) - arg(denHp) + arg(numSs) - arg(denSs);
}
function stateFromPhase(deg) {
  if (deg >= 315 || deg < 45) return "TICH_LUY";
  if (deg < 135) return "TANG";
  if (deg < 225) return "PHAN_PHOI";
  return "GIAM";
}
function timeCycleLast(close, p = TIME_CYCLE_W1) {
  if (!close.length) return null;
  const lx = close.map((c) => Math.log(c));
  const filt = superSmoother(highPass(lx, p.maxPeriod), p.minPeriod);
  const hist = [];
  const from = Math.max(0, close.length - 3 * p.maxPeriod - 1);
  let last = null;
  for (let i = from; i < close.length; i++) last = analyzeAt(filt, i, p, hist);
  return last;
}

// src/lib/quant-core/cycle3d/schools/timeCycle.ts
var VERSION2 = "tc-1.3.0";
function view2(bars, frame, p, windowStatus, cfg, trace) {
  if (!bars.length) {
    if (trace && frame === "W") trace.W = null;
    return unclear("timeCycle", VERSION2, frame, "CHUA_DU_DU_LIEU");
  }
  const i = bars.length - 1, b = timeCycleLast(bars.map((x) => x.close), p);
  if (trace && frame === "W") trace.W = b;
  const warnings = [];
  if (b.period == null) warnings.push("CHUA_DU_DU_LIEU");
  else if (b.state === "KHONG_RO") warnings.push("CHU_KY_YEU");
  let window = null;
  if (b.nextTrough) {
    if (windowStatus === "DA_KIEM_DINH" && frame === "W") {
      const step = frame === "W" ? 7 : 1.4;
      const d0 = Date.parse(`${bars[i].date.slice(0, 10)}T00:00:00Z`);
      const at = (k) => new Date(d0 + Math.round((k - i) * step) * 864e5).toISOString().slice(0, 10);
      window = { from: at(b.nextTrough.fromIndex), to: at(b.nextTrough.toIndex), prob: windowProbOf(cfg, b.strength) };
    } else warnings.push(frame === "W" ? "CUA_SO_AN_CHUA_KIEM_DINH" : "CUA_SO_D_KHONG_KIEM_DINH");
  }
  return {
    school: "timeCycle",
    ruleVersion: VERSION2,
    frame,
    barIndex: i,
    barDate: bars[i].date,
    x: nz(b.x ?? NaN),
    y: nz(b.y ?? NaN),
    z: nz(b.z),
    state: b.state,
    nativeLabel: b.phaseDeg == null ? "\u2014" : `\u03C6=${Math.round(b.phaseDeg)}\xB0 P=${b.period}`,
    window,
    invalidation: null,
    confidence: nz(b.strength) ?? 0,
    status: "MO_TA",
    votes: true,
    warnings
  };
}
function timeCycleViews(input, cfg, windowStatus, opts = {}) {
  return [
    unclear("timeCycle", VERSION2, "M", "KHUNG_KHONG_HO_TRO"),
    view2(input.weekly.slice(0, input.wClosed + 1), "W", cfg.timeCycle.W, windowStatus, cfg, opts.trace),
    opts.skipD ? unclear("timeCycle", VERSION2, "D", "BO_QUA_KHUNG_D") : view2(input.daily, "D", cfg.timeCycle.D, windowStatus, cfg)
  ];
}

// src/lib/quant-core/cycle3d/schools/elliott.ts
function elliottViews(symbol, daily) {
  let snap = null;
  try {
    snap = snapshotFromDaily(symbol, daily.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume })));
  } catch {
    snap = null;
  }
  const ver = snap?.version ?? "ew-v4";
  const pick = (frame) => {
    const rows = (snap?.rows ?? []).filter((r4) => r4.frame === (frame === "W" ? "Tu\u1EA7n" : "Ng\xE0y") && r4.token);
    const r3 = frame === "W" ? rows[0] : rows[rows.length - 1];
    if (!r3) return unclear("elliott", ver, frame, "KHONG_CO_DEM_SONG", false);
    return {
      school: "elliott",
      ruleVersion: ver,
      frame,
      barIndex: daily.length - 1,
      barDate: daily[daily.length - 1].date,
      x: null,
      y: null,
      z: null,
      state: fromElliottDir(r3.dir),
      nativeLabel: `${r3.degree} ${r3.token}`,
      window: null,
      invalidation: nz(r3.invalidation ?? NaN),
      confidence: snap?.guide ? snap.guide.ok / Math.max(1, snap.guide.total) : 0.5,
      status: "MO_TA",
      votes: false,
      warnings: ["CHI_HIEN_THI"]
    };
  };
  return [unclear("elliott", ver, "M", "KHUNG_KHONG_HO_TRO", false), pick("W"), pick("D")];
}

// src/lib/quant-core/cycle3d/ensemble/consensus.ts
var isTemp = (v) => v.warnings.some((w) => w.startsWith("PHA_TAM"));
var validBallot = (v) => v.votes && v.frame === "W" && v.state !== "KHONG_RO" && !isTemp(v);
function mergeByGroup(valid, groups) {
  const out = [];
  const used = /* @__PURE__ */ new Set();
  for (const g of groups) {
    const members = valid.filter((v) => g.includes(v.school));
    members.forEach((m) => used.add(m.school));
    if (!members.length) continue;
    const states = new Set(members.map((m) => m.state));
    if (states.size === 1) out.push({ schools: members.map((m) => m.school), state: members[0].state });
  }
  for (const v of valid) if (!used.has(v.school)) out.push({ schools: [v.school], state: v.state });
  return out;
}
function timeCycleDisagrees(views) {
  const s2 = (sc) => views.find((v) => v.school === sc && v.frame === "W")?.state ?? "KHONG_RO";
  const tc = s2("timeCycle"), wn = s2("weinstein"), c0 = s2("cong0");
  if (tc === "KHONG_RO" || wn === "KHONG_RO" || c0 === "KHONG_RO") return false;
  return tc !== wn && tc !== c0;
}
function consensus(views, groups, ctx) {
  const voters = views.filter((v) => v.votes && v.frame === "W");
  const valid = voters.filter(validBallot);
  const ballots = mergeByGroup(valid, groups);
  const n = ballots.length;
  const counts = /* @__PURE__ */ new Map();
  for (const b of ballots) counts.set(b.state, (counts.get(b.state) ?? 0) + 1);
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const tie = sorted.length > 1 && sorted[0][1] === sorted[1][1];
  const majority = sorted.length && !tie ? sorted[0][0] : null;
  const k = sorted.length ? sorted[0][1] : 0;
  const flags = [];
  if (ballots.some((a) => ballots.some((b) => opposite(a.state, b.state)))) flags.push("LECH_NGUOC");
  if (timeCycleDisagrees(views)) flags.push("CK_LECH_XU_HUONG");
  if (ctx.phaLechS4) flags.push("PHA_LECH_S4");
  if (ctx.maLechNhieu) flags.push("MA_LECH_NHIEU");
  const unclear2 = voters.length - valid.length;
  const label = unclear2 >= 2 ? "THIEU_TIN_HIEU" : flags.includes("LECH_NGUOC") ? "LECH_NGUOC" : majority && k === n && n >= 3 ? n >= 4 ? "DONG_THUAN_4" : "DONG_THUAN_3" : majority && k >= 3 ? "DONG_THUAN_3" : "CHUA_RO";
  const buyCap = flags.includes("PHA_LECH_S4") ? "CO_DIEU_KIEN" : flags.includes("LECH_NGUOC") && ctx.ens2Status === "DA_KIEM_DINH" ? "CO_DIEU_KIEN" : "KHONG_DOI";
  return { frame: "W", majority, k, n, label, flags, buyCap, huong: directionOnly(ballots, n) };
}
function directionOnly(ballots, n = ballots.length) {
  if (n < 3) return null;
  const up = ballots.filter((b) => b.state === "TANG").length, dn = ballots.filter((b) => b.state === "GIAM").length;
  if (up >= 2 && dn === 0) return "TANG";
  if (dn >= 2 && up === 0) return "GIAM";
  return null;
}
function maLechNhieu(history, lookbackW, share) {
  const h = history.slice(-lookbackW);
  return h.length >= Math.min(lookbackW, 26) && h.filter(Boolean).length / h.length > share;
}

// src/lib/quant-core/cycle3d/analyze.ts
var ENSEMBLE_HYPS = ["C3D/H-ENS-1", "C3D/H-ENS-1B", "C3D/H-ENS-2", "C3D/H-ENS-3", "C3D/H-ENS-4"];
var cycle3dStatuses = (runs = RUNS) => Object.fromEntries(ENSEMBLE_HYPS.map((h) => [h, statusOf(h, runs)]));
function analyzeCycle3d(input) {
  const cfg = input.cfg ?? CYCLE3D_CONFIG, runs = input.runs ?? RUNS, ev = input.evaluation ?? {};
  const on = new Set(input.schools ?? ["weinstein", "cong0", "wyckoff", "timeCycle", "elliott"]);
  const daily = input.asOf ? input.daily.filter((b) => b.date.slice(0, 10) <= input.asOf) : input.daily.slice();
  const statuses = cycle3dStatuses(runs);
  const cfgHash = cycle3dConfigHash(cfg);
  const inputHash = ev.skipHash ? "sha256:bo-qua" : `sha256:${sha256Hex(stableStringify({ d: daily.map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume]), cfgHash, v: CYCLE3D_RULE_VERSION }))}`;
  const empty = { M: [], W: [], D: [] };
  if (!daily.length) return {
    symbol: input.symbol,
    asOf: null,
    ruleVersion: CYCLE3D_RULE_VERSION,
    cfgHash,
    inputHash,
    views: empty,
    statuses,
    ensemble: { frame: "W", majority: null, k: 0, n: 0, label: "THIEU_TIN_HIEU", flags: [], buyCap: "KHONG_DOI", huong: null }
  };
  const weekly = aggregate2(daily, "W"), monthly = aggregate2(daily, "M");
  const wIdx = closedIndex(daily, weekly, "W"), mIdx = closedIndex(daily, monthly, "M");
  const last = daily.length - 1;
  const si = { symbol: input.symbol, daily, weekly, monthly, wClosed: wIdx[last], mClosed: mIdx[last] };
  const timings = {};
  const timed = (s2, f) => {
    if (!on.has(s2)) return [];
    const t0 = performance.now();
    const r3 = f();
    timings[s2] = Math.round(performance.now() - t0);
    return r3;
  };
  let c0 = input.cong0 ?? null;
  let c0At = last;
  if (c0 && (c0.bars.length <= last || c0.bars[last].date.slice(0, 10) !== daily[last].date.slice(0, 10) || c0.bars[0].date.slice(0, 10) !== daily[0].date.slice(0, 10))) c0 = null;
  const trace = {};
  const all = [
    ...timed("weinstein", () => weinsteinViews(si, cfg)),
    ...timed("cong0", () => {
      if (!c0) {
        try {
          c0 = analyzeCong0(daily, { ma: input.symbol, exchange: input.exchange });
          c0At = last;
        } catch {
          c0 = null;
        }
      }
      return cong0Views(c0, cfg, c0 ? c0At : void 0);
    }),
    ...timed("wyckoff", () => wyckoffViews(si, cfg, { skipD: ev.wOnly })),
    ...timed("timeCycle", () => timeCycleViews(si, cfg, statuses["C3D/H-ENS-3"], { skipD: ev.wOnly, trace: ev.trace ? trace : void 0 })),
    ...timed("elliott", () => elliottViews(input.symbol, daily))
  ];
  const c0a = c0;
  const phaLechS4 = !!(c0a && c0a.bars.length > c0At && c0a.record(c0At)?.co.pha_lech_s4);
  const ens = consensus(all, cfg.groups, { phaLechS4, ens2Status: statuses["C3D/H-ENS-2"] });
  if (input.lechHistory && maLechNhieu([...input.lechHistory, ens.flags.includes("LECH_NGUOC")], cfg.maLechNhieu.lookbackW, cfg.maLechNhieu.share)) ens.flags.push("MA_LECH_NHIEU");
  if (ens.flags.includes("CK_LECH_XU_HUONG")) {
    for (const v of all) if (v.school === "timeCycle") v.window = null;
  }
  const views = { M: all.filter((v) => v.frame === "M"), W: all.filter((v) => v.frame === "W"), D: all.filter((v) => v.frame === "D") };
  return {
    symbol: input.symbol,
    asOf: daily[last].date.slice(0, 10),
    ruleVersion: CYCLE3D_RULE_VERSION,
    cfgHash,
    inputHash,
    views,
    ensemble: ens,
    statuses,
    timingsMs: timings,
    ...ev.trace ? { trace: { wClosed: si.wClosed, tcW: trace.W ?? null, phaLechS4 } } : {}
  };
}
function labelEvidence(e, statuses) {
  if (!e.label.startsWith("DONG_THUAN")) return "MO_TA";
  if (e.majority === "TANG") return statuses["C3D/H-ENS-1"] ?? "MO_TA";
  if (e.majority === "GIAM") return statuses["C3D/H-ENS-4"] ?? "MO_TA";
  return "MO_TA";
}
var C3D_UNCLEAR_CODES = /* @__PURE__ */ new Set(["KHONG_CO_CAU_TRUC", "CHUA_PHAN_LOAI", "CHU_KY_YEU", "CHUA_DU_DU_LIEU", "KHUNG_KHONG_HO_TRO", "TUAN_DANG_CHAY", "CHUYEN_PHA_BAT_THUONG"]);
var unclearReason = (warnings) => warnings?.find((w) => C3D_UNCLEAR_CODES.has(w.split(":")[0])) ?? null;
function summaryRow(r3) {
  const huong = r3.ensemble.huong ?? null;
  return {
    ma: r3.symbol,
    asOf: r3.asOf,
    nhan: r3.ensemble.label,
    da_so: r3.ensemble.majority,
    k: r3.ensemble.k,
    n: r3.ensemble.n,
    co: r3.ensemble.flags,
    buyCap: r3.ensemble.buyCap,
    w: Object.fromEntries(r3.views.W.map((v) => [v.school, v.nativeLabel])),
    trang_thai_bang_chung: labelEvidence(r3.ensemble, r3.statuses),
    huong,
    trang_thai_huong: huong ? r3.statuses["C3D/H-ENS-1B"] ?? "MO_TA" : "MO_TA",
    khong_ro: r3.views.W.filter((v) => v.votes && v.state === "KHONG_RO").map((v) => ({ s: v.school, ly_do: unclearReason(v.warnings) }))
  };
}

// src/lib/quant-core/cycle3d/trajectory.ts
var r = (x, k) => Math.round(x * 10 ** k) / 10 ** k;
function trajectory3d(daily, o = {}) {
  const weeks = o.weeks ?? 104, L = o.maLen ?? 30, S = o.slopeLen ?? 10;
  if (!daily.length) return { weeks, lastClosed: null, points: [] };
  const wk = aggregate2(daily, "W"), wIdx = closedIndex(daily, wk, "W");
  const last = wIdx[daily.length - 1];
  if (last < 0) return { weeks, lastClosed: null, points: [] };
  const ma = new Array(last + 1).fill(null);
  let sum = 0;
  for (let i = 0; i <= last; i++) {
    sum += wk[i].close;
    if (i >= L) sum -= wk[i - L].close;
    if (i >= L - 1) ma[i] = sum / L;
  }
  const pts3 = [];
  for (let i = Math.max(0, last - weeks + 1); i <= last; i++) {
    const m = ma[i], m0 = i - S >= 0 ? ma[i - S] : null;
    if (m == null || m0 == null || !(m > 0) || !(m0 > 0)) continue;
    const y = (wk[i].close / m - 1) * 100, z = (m / m0 - 1) / S * 100;
    pts3.push({ date: wk[i].date.slice(0, 10), open: wk[i].open, high: wk[i].high, low: wk[i].low, close: wk[i].close, ma30: r(m, 4), y: r(y, 3), z: r(z, 4), q: y >= 0 ? z >= 0 ? "TREN_LEN" : "TREN_XUONG" : z >= 0 ? "DUOI_LEN" : "DUOI_XUONG" });
  }
  return { weeks, lastClosed: wk[last].date.slice(0, 10), points: pts3 };
}

// src/lib/quant-core/cycle3d/history.ts
var TRAJ_FIRST_W = 39;
function* cycle3dHistoryIter(daily, o) {
  const weeks = o.weeks ?? 104, cfg = o.cfg ?? CYCLE3D_CONFIG;
  if (!daily.length) return;
  const d = daily;
  const wk = aggregate2(d, "W"), wIdx = closedIndex(d, wk, "W");
  const first = /* @__PURE__ */ new Map();
  for (let t = 0; t < d.length; t++) if (wIdx[t] >= 0 && !first.has(wIdx[t])) first.set(wIdx[t], t);
  const last = wIdx[d.length - 1];
  if (last < 0) return;
  let c0 = o.cong0 ?? null;
  if (!c0) {
    try {
      c0 = analyzeCong0(d, { ma: o.symbol, exchange: o.exchange });
    } catch {
      c0 = null;
    }
  }
  const schools = (o.schools ?? VOTERS).filter((s2) => s2 !== "elliott");
  for (let i = Math.max(TRAJ_FIRST_W, last - weeks + 1); i <= last; i++) {
    const t = first.get(i);
    if (t == null) continue;
    const asOf = d[t].date.slice(0, 10);
    const rec = analyzeCycle3d({ symbol: o.symbol, daily: d, asOf, cong0: c0, exchange: o.exchange, cfg, runs: [], schools, evaluation: { skipHash: true, wOnly: true } });
    const votes = {};
    for (const v of rec.views.W) if (v.votes) votes[v.school] = v.state;
    const e = rec.ensemble;
    yield { date: wk[i].date.slice(0, 10), asOf, votes, label: e.label, majority: e.majority, k: e.k, n: e.n, flags: e.flags.slice() };
  }
}
function cycle3dHistory(daily, o) {
  return [...cycle3dHistoryIter(daily, o)];
}

// src/lib/quant-core/cycle3d/structure/version.ts
var STRUCTURE_VERSION = "c3d-st-1.2.0";
var STRUCTURE_EVIDENCE = "M\xD4 T\u1EA2";

// src/lib/quant-core/cycle3d/structure/params.ts
var DEFAULT_PARAMS = Object.freeze({
  neutral: 0.15,
  confirmWeeks: 2,
  slopeUp: 0.5,
  warmupDays: 200,
  warmupWeeks: 30,
  rankWindow: 756,
  rankMin: 200,
  zAtrK: 1.5,
  zRsK: 8,
  zShort: 6,
  zLong: 13,
  rsWeeks: 52,
  zoneMaxDepth: 0.35,
  zoneMaxDepthFirst: 0.5,
  zoneMinWeeks: 8,
  zoneMaxWeeks: 65,
  zoneMaxDrift: 0.5,
  zoneMargin: 0.03,
  horizon: 13,
  box3dPad: 0.05,
  tightDays: 15,
  tightRange: 0.12,
  contractionRatio: 0.75,
  suspendDays: 20
});
var withParams = (p) => ({ ...DEFAULT_PARAMS, ...p ?? {} });

// src/lib/quant-core/cycle3d/structure/series.ts
function sma2(values, period) {
  const n = values.length, out = new Array(n).fill(NaN);
  let s2 = 0, run = 0;
  for (let i = 0; i < n; i++) {
    const v = values[i];
    if (!Number.isFinite(v)) {
      s2 = 0;
      run = 0;
      continue;
    }
    s2 += v;
    run++;
    if (run > period) s2 -= values[i - period];
    if (run >= period) out[i] = s2 / period;
  }
  return out;
}
function ema2(values, period) {
  const n = values.length, out = new Array(n).fill(NaN), k = 2 / (period + 1);
  let e = NaN, run = 0, s2 = 0;
  for (let i = 0; i < n; i++) {
    const v = values[i];
    if (!Number.isFinite(v)) {
      e = NaN;
      run = 0;
      s2 = 0;
      continue;
    }
    if (run < period) {
      s2 += v;
      run++;
      if (run === period) {
        e = s2 / period;
        out[i] = e;
      }
      continue;
    }
    e = v * k + e * (1 - k);
    out[i] = e;
  }
  return out;
}
function atr3(bars, period = 14) {
  const n = bars.length, out = new Array(n).fill(NaN);
  if (n < period) return out;
  const tr = bars.map((b, i) => i === 0 ? b.high - b.low : Math.max(b.high - b.low, Math.abs(b.high - bars[i - 1].close), Math.abs(b.low - bars[i - 1].close)));
  let a = 0;
  for (let i = 0; i < period; i++) a += tr[i];
  a /= period;
  out[period - 1] = a;
  for (let i = period; i < n; i++) {
    a = (a * (period - 1) + tr[i]) / period;
    out[i] = a;
  }
  return out;
}
function rollingMax(values, period, minPeriods = period) {
  return values.map((_, i) => {
    let m = -Infinity, c = 0;
    for (let j = Math.max(0, i - period + 1); j <= i; j++) if (Number.isFinite(values[j])) {
      c++;
      if (values[j] > m) m = values[j];
    }
    return c >= minPeriods ? m : NaN;
  });
}
function rollingMin(values, period, minPeriods = period) {
  return values.map((_, i) => {
    let m = Infinity, c = 0;
    for (let j = Math.max(0, i - period + 1); j <= i; j++) if (Number.isFinite(values[j])) {
      c++;
      if (values[j] < m) m = values[j];
    }
    return c >= minPeriods ? m : NaN;
  });
}
function rankPct(values, window, minPeriods) {
  return values.map((x, i) => {
    if (!Number.isFinite(x)) return NaN;
    let le = 0, c = 0;
    for (let j = Math.max(0, i - window + 1); j <= i; j++) {
      const v = values[j];
      if (!Number.isFinite(v)) continue;
      c++;
      if (v <= x) le++;
    }
    return c >= minPeriods ? 2 * le / c - 1 : NaN;
  });
}
function isoWeekKey(date) {
  const d = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)));
  const day5 = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day5 + 3);
  const year = d.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const week = 1 + Math.round(((d.getTime() - jan4.getTime()) / 864e5 - 3 + (jan4.getUTCDay() + 6) % 7) / 7);
  return `${year}-W${String(week).padStart(2, "0")}`;
}
function weeklyBars(daily) {
  const bars = [], lastDay = [], nDays = [];
  let cur = "";
  daily.forEach((b, i) => {
    const k = isoWeekKey(b.date), last = bars[bars.length - 1];
    if (k !== cur || !last) {
      bars.push({ ...b });
      lastDay.push(i);
      nDays.push(1);
      cur = k;
      return;
    }
    last.high = Math.max(last.high, b.high);
    last.low = Math.min(last.low, b.low);
    last.close = b.close;
    last.volume += b.volume;
    last.date = b.date;
    lastDay[lastDay.length - 1] = i;
    nDays[nDays.length - 1]++;
  });
  return { bars, lastDay, nDays };
}
function daysBetween(a, b) {
  const t = (s2) => Date.UTC(+s2.slice(0, 4), +s2.slice(5, 7) - 1, +s2.slice(8, 10));
  return Math.round((t(b) - t(a)) / 864e5);
}
var finite = (...xs) => xs.every((x) => Number.isFinite(x));

// src/lib/quant-core/cycle3d/structure/indicators.ts
function alignmentSeries(mas) {
  const n = mas[0].length, out = new Array(n).fill(NaN);
  for (let t = 0; t < n; t++) {
    let s2 = 0, ok2 = true;
    for (let a = 0; a < mas.length && ok2; a++) for (let b = a + 1; b < mas.length; b++) {
      const x = mas[a][t], y = mas[b][t];
      if (!finite(x, y)) {
        ok2 = false;
        break;
      }
      s2 += x > y ? 1 : x < y ? -1 : 0;
    }
    if (ok2) out[t] = s2 / 10;
  }
  return out;
}
function trendTemplateCount(c, ma50, ma150, ma200, ma200Prev, hi52, lo52) {
  if (!finite(c, ma50, ma150, ma200, ma200Prev, hi52, lo52)) return NaN;
  return [c > ma150 && c > ma200, ma150 > ma200, ma200 > ma200Prev, ma50 > ma150 && ma50 > ma200, c > ma50, c >= 1.3 * lo52, c >= 0.75 * hi52].filter(Boolean).length;
}
function dailySeries(bars, p) {
  const c = bars.map((b) => b.close), v = bars.map((b) => b.volume);
  const ema10 = ema2(c, 10), sma20 = sma2(c, 20), sma50 = sma2(c, 50), sma100 = sma2(c, 100), sma150 = sma2(c, 150), sma200 = sma2(c, 200);
  const atr14 = atr3(bars, 14), volMa50 = sma2(v, 50);
  const vr = v.map((x, i) => volMa50[i] > 0 ? x / volMa50[i] : NaN);
  const alignment = alignmentSeries([ema10, sma20, sma50, sma100, sma200]);
  const ext = c.map((x, i) => sma150[i] > 0 ? x / sma150[i] - 1 : NaN);
  const pp = rankPct(ext, p.rankWindow, p.rankMin);
  const y = alignment.map((a, i) => finite(a, pp[i]) ? 0.5 * a + 0.5 * pp[i] : NaN);
  const hi52 = rollingMax(bars.map((b) => b.high), 252, 200), lo52 = rollingMin(bars.map((b) => b.low), 252, 200);
  const tt = c.map((x, i) => trendTemplateCount(x, sma50[i], sma150[i], sma200[i], i >= 20 ? sma200[i - 20] : NaN, hi52[i], lo52[i]));
  return { ema10, sma20, sma50, sma100, sma150, sma200, atr14, volMa50, vr, alignment, p: pp, y, hi52, lo52, tt };
}
function alignIndexCloses(dates, index) {
  const out = new Array(dates.length).fill(NaN);
  let j = -1;
  for (let i = 0; i < dates.length; i++) {
    while (j + 1 < index.length && index[j + 1].date.slice(0, 10) <= dates[i].slice(0, 10)) j++;
    if (j >= 0 && index[j].close > 0) out[i] = index[j].close;
  }
  return out;
}
function signedVolume(bars, t, n) {
  if (t - n < 0) return NaN;
  let up = 0, dn = 0, tot = 0;
  for (let k = t - n + 1; k <= t; k++) {
    const d = bars[k].close - bars[k - 1].close, vol = bars[k].volume;
    tot += vol;
    if (d > 0) up += vol;
    else if (d < 0) dn += vol;
  }
  return tot > 0 ? (up - dn) / tot : NaN;
}
function zComponent(wb, atr14w, rs, t, n, p) {
  if (t - n < 0) return NaN;
  const k = Math.sqrt(n / 6);
  const a = atr14w[t];
  if (!(a > 0)) return NaN;
  const price = Math.tanh((wb[t].close - wb[t - n].close) / (p.zAtrK * k * a));
  const vpm = signedVolume(wb, t, n);
  if (!finite(price, vpm)) return NaN;
  if (finite(rs[t], rs[t - n])) return (price + Math.tanh((rs[t] - rs[t - n]) / (p.zRsK * k)) + vpm) / 3;
  return (price + vpm) / 2;
}
function buildWeeks(bars, daily, p, index, asOf) {
  const { bars: wb, lastDay, nDays } = weeklyBars(bars);
  const wc = wb.map((b) => b.close), wv = wb.map((b) => b.volume);
  const ma10w = sma2(wc, 10), ma30w = sma2(wc, 30), ma40w = sma2(wc, 40), atr14w = atr3(wb, 14), volMa10w = sma2(wv, 10);
  let rs = new Array(wb.length).fill(NaN);
  if (index && index.length) {
    const ix = alignIndexCloses(wb.map((b) => b.date), index);
    const ratio = wc.map((x, i) => ix[i] > 0 ? x / ix[i] : NaN);
    const rAvg = sma2(ratio, p.rsWeeks);
    rs = ratio.map((r3, i) => finite(r3, rAvg[i]) && rAvg[i] > 0 ? (r3 / rAvg[i] - 1) * 100 : NaN);
  }
  const s30 = ma30w.map((m, i) => i >= 4 && finite(m, ma30w[i - 4]) && atr14w[i] > 0 ? (m - ma30w[i - 4]) / atr14w[i] : NaN);
  const lastDate = bars.length ? bars[bars.length - 1].date : "";
  return wb.map((b, i) => {
    const d = lastDay[i], first = d - nDays[i] + 1;
    let vrMaxDay = NaN, vrMaxDayRet = NaN;
    for (let j = first; j <= d; j++) {
      const vr = daily.vr[j];
      if (Number.isFinite(vr) && !(vr <= vrMaxDay)) {
        vrMaxDay = vr;
        vrMaxDayRet = j > 0 ? bars[j].close / bars[j - 1].close - 1 : NaN;
      }
    }
    const isLast = i === wb.length - 1;
    const dow = (/* @__PURE__ */ new Date(b.date.slice(0, 10) + "T00:00:00Z")).getUTCDay();
    const closed = !isLast || dow === 5 || (asOf ? daysBetween(lastDate.slice(0, 10), asOf.slice(0, 10)) >= 3 : false);
    const z6 = zComponent(wb, atr14w, rs, i, p.zShort, p), z13 = zComponent(wb, atr14w, rs, i, p.zLong, p);
    return {
      i,
      date: b.date,
      closed,
      dayIndex: d,
      nDays: nDays[i],
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      volume: b.volume,
      ma10w: ma10w[i],
      ma30w: ma30w[i],
      ma40w: ma40w[i],
      atr14w: atr14w[i],
      s30: s30[i],
      rs: rs[i],
      vrW: volMa10w[i] > 0 ? b.volume / volMa10w[i] : NaN,
      vrMaxDay,
      vrMaxDayRet,
      y: daily.y[d],
      z6,
      z13,
      z: finite(z6, z13) ? 0.5 * (z6 + z13) : NaN,
      alignment: daily.alignment[d],
      p: daily.p[d],
      tt: daily.tt[d],
      hi52: daily.hi52[d],
      lo52: daily.lo52[d],
      ma50: daily.sma50[d],
      ma150: daily.sma150[d],
      ma200: daily.sma200[d]
    };
  });
}

// src/lib/quant-core/cycle3d/structure/quadrant.ts
function rawQuadrant(y, z) {
  if (!Number.isFinite(y) || !Number.isFinite(z)) return 0;
  if (y >= 0) return z >= 0 ? 2 : 3;
  return z >= 0 ? 1 : 4;
}
function confirmQuadrants(ys, zs, p) {
  const raw = [], confirmed = [];
  let cur = 0, cand = 0, run = 0;
  for (let t = 0; t < ys.length; t++) {
    const y = ys[t], z = zs[t];
    let r3 = rawQuadrant(y, z);
    if (r3 !== 0 && Math.abs(y) < p.neutral && Math.abs(z) < p.neutral && cur !== 0) r3 = cur;
    raw.push(r3);
    if (r3 === 0 || r3 === cur) {
      cand = 0;
      run = 0;
    } else if (cur === 0) {
      cur = r3;
      cand = 0;
      run = 0;
    } else {
      if (r3 === cand) run++;
      else {
        cand = r3;
        run = 1;
      }
      if (run >= p.confirmWeeks) {
        cur = r3;
        cand = 0;
        run = 0;
      }
    }
    confirmed.push(cur);
  }
  return { raw, confirmed };
}

// src/lib/quant-core/cycle3d/structure/stage.ts
var SUB_STAGE = { "1A": 1, "1B": 1, "1C": 1, "2A": 2, "2B": 2, "2C": 2, "3A": 3, "3B": 3, "4A": 4, "4B": 4, "4C": 4 };
var PRIORITY = { 4: 0, 2: 1, 3: 2, 1: 3 };
var ALLOWED = /* @__PURE__ */ new Set(["1>2", "2>3", "3>4", "4>1", "3>2", "1>4"]);
var chk = (name, v) => v === null ? null : { name, ok: v };
var nz2 = (x) => Number.isFinite(x) ? true : null;
function rule(sub, list) {
  const checks = list.filter((c) => c !== null);
  const hits = checks.filter((c) => c.ok).length;
  return { sub, stage: SUB_STAGE[sub], ok: checks.length > 0 && hits === checks.length, confidence: checks.length ? hits / checks.length : 0, checks };
}
var win = (w, t, n) => w.slice(Math.max(0, t - n + 1), t + 1);
var maxHigh = (ws) => Math.max(...ws.map((x) => x.high));
var minLow = (ws) => Math.min(...ws.map((x) => x.low));
function crossCount(w, t, n) {
  let c = 0, side2 = 0;
  for (const x of win(w, t, n + 1)) {
    if (!finite(x.close, x.ma30w)) continue;
    const s2 = Math.sign(x.close - x.ma30w);
    if (s2 !== 0 && side2 !== 0 && s2 !== side2) c++;
    if (s2 !== 0) side2 = s2;
  }
  return c;
}
function monotone(w, t, k, key, dir) {
  if (t - k < 0) return null;
  for (let j = t - k + 1; j <= t; j++) {
    const a = w[j - 1][key], b = w[j][key];
    if (!finite(a, b)) return null;
    if (!(dir > 0 ? b > a : b < a)) return false;
  }
  return true;
}
var rangePct = (ws) => {
  const h = maxHigh(ws), l = minLow(ws);
  return h > 0 ? (h - l) / h : NaN;
};
function springAt(bars, d, look = 10, baseDays = 40) {
  if (d - look - baseDays < 0) return false;
  let baseLow = Infinity;
  for (let j = d - look - baseDays + 1; j <= d - look; j++) baseLow = Math.min(baseLow, bars[j].low);
  for (let j = d - look + 1; j <= d; j++) {
    if (bars[j].low >= baseLow) continue;
    for (let k = j; k <= Math.min(d, j + 3); k++) if (bars[k].close > baseLow) return true;
  }
  return false;
}
function evaluateRules(c) {
  const { w, t, prev, prevSub, p } = c, x = w[t];
  const C2 = x.close, s30 = x.s30, rs = x.rs, rsOk = Number.isFinite(rs);
  const prior13 = win(w, t - 1, 13), last8 = win(w, t, 8), last4 = win(w, t, 4);
  const rsRising = t >= 4 && rsOk && Number.isFinite(w[t - 4].rs) ? rs > w[t - 4].rs : null;
  const climaxWk = last4.find((q) => q.vrMaxDay >= 3 && q.low <= minLow(win(w, q.i, 13)));
  const atrD = c.daily.atr14[x.dayIndex];
  const r1A = rule("1A", [
    chk("tr\u01B0\u1EDBc l\xE0 giai \u0111o\u1EA1n 4", prev === 4 || prev === 1 && prevSub === "1A"),
    chk("phi\xEAn VR \u2265 3 \u1EDF \u0111\xE1y m\u1EDBi (4 tu\u1EA7n)", !!climaxWk),
    chk("h\u1ED3i \u2265 2 ATR t\u1EEB \u0111\xE1y cao tr\xE0o", climaxWk ? C2 - climaxWk.low >= 2 * atrD : false),
    chk("S30 > \u22120,5", nz2(s30) && s30 > -p.slopeUp)
  ]);
  const volNow = last4.reduce((s2, q) => s2 + q.volume, 0) / last4.length;
  const volBefore = win(w, t - 4, 8);
  const volPrev = volBefore.length ? volBefore.reduce((s2, q) => s2 + q.volume, 0) / volBefore.length : NaN;
  const after4 = prev === 4 || prev === 1;
  const r1B = rule("1B", [
    chk("tr\u01B0\u1EDBc l\xE0 giai \u0111o\u1EA1n 4 ho\u1EB7c 1", after4),
    chk("bi\xEAn \u0111\u1ED9 8 tu\u1EA7n \u2264 25%", t >= 7 ? rangePct(last8) <= 0.25 : false),
    chk("|S30| \u2264 0,5", nz2(s30) && Math.abs(s30) <= p.slopeUp),
    chk("c\u1EAFt MA30w \u2265 2 l\u1EA7n (13 tu\u1EA7n)", crossCount(w, t, 13) >= 2),
    chk("KL trung b\xECnh gi\u1EA3m", Number.isFinite(volPrev) ? volNow < volPrev : null)
  ]);
  const baseLow = t >= 12 ? minLow(w.slice(t - 12, t - 3)) : NaN;
  const higherLow = Number.isFinite(baseLow) && minLow(last4) > baseLow && x.vrW < 0.7;
  const r1C = rule("1C", [
    chk("tr\u01B0\u1EDBc l\xE0 giai \u0111o\u1EA1n 4 ho\u1EB7c 1", after4),
    chk("spring ho\u1EB7c \u0111\xE1y cao d\u1EA7n v\u1EDBi VR < 0,7", springAt(c.bars, x.dayIndex) || higherLow),
    chk("RS t\u0103ng (4 tu\u1EA7n)", rsRising),
    chk("v\u1EABn trong v\xF9ng n\u1EC1n (13 tu\u1EA7n \u2264 35%)", t >= 12 ? rangePct(win(w, t, 13)) <= 0.35 : false),
    chk("C quanh/ tr\xEAn MA30w ho\u1EB7c S30 > \u22120,5", nz2(s30) && s30 > -p.slopeUp)
  ]);
  let breakout = false;
  for (let b = Math.max(9, t - 12); b <= t; b++) {
    const box = w.slice(b - 8, b);
    if (rangePct(box) <= p.zoneMaxDepth && w[b].close > maxHigh(box) && w[b].vrW >= 2) {
      breakout = true;
      break;
    }
  }
  const r2A = rule("2A", [
    chk("ph\xE1 \u0111\u1EC9nh n\u1EC1n v\u1EDBi VR tu\u1EA7n \u2265 2 (\u2264 13 tu\u1EA7n)", breakout),
    chk("C > MA30w", nz2(x.ma30w) && C2 > x.ma30w),
    chk("S30 > 0", nz2(s30) && s30 > 0),
    chk("RS > 0", rsOk ? rs > 0 : null)
  ]);
  const r2B = rule("2B", [
    chk("Trend Template 7/7", nz2(x.tt) && x.tt >= 7),
    chk("S30 > 0,5", nz2(s30) && s30 > p.slopeUp),
    chk("RS > 0", rsOk ? rs > 0 : null)
  ]);
  const r2C = rule("2C", [
    chk("\u0111ang giai \u0111o\u1EA1n 2", prev === 2),
    chk("C > MA30w + 25% ho\u1EB7c + 4 ATR tu\u1EA7n", finite(x.ma30w, x.atr14w) && (C2 > 1.25 * x.ma30w || C2 - x.ma30w > 4 * x.atr14w)),
    chk("S30 gi\u1EA3m 3 tu\u1EA7n li\u1EC1n", monotone(w, t, 3, "s30", -1))
  ]);
  const churn = last4.some((q) => q.vrMaxDay >= 2 && q.vrMaxDayRet < 0.01);
  const r3A = rule("3A", [
    chk("tr\u01B0\u1EDBc l\xE0 giai \u0111o\u1EA1n 2 ho\u1EB7c 3", prev === 2 || prev === 3),
    chk("C < MA10w", nz2(x.ma10w) && C2 < x.ma10w),
    chk("S30 < 0,5 v\xE0 gi\u1EA3m", t >= 1 && finite(s30, w[t - 1].s30) ? s30 < p.slopeUp && s30 < w[t - 1].s30 : null),
    chk("phi\xEAn VR \u2265 2 m\xE0 gi\xE1 t\u0103ng < 1%", churn)
  ]);
  let upthrust = false;
  for (let b = Math.max(13, t - 7); b <= t; b++) {
    const ref = maxHigh(w.slice(b - 13, b));
    if (w[b].high > ref && w[b].close < ref) {
      upthrust = true;
      break;
    }
  }
  const r3B = rule("3B", [
    chk("tr\u01B0\u1EDBc l\xE0 giai \u0111o\u1EA1n 2 ho\u1EB7c 3", prev === 2 || prev === 3),
    chk("c\u1EAFt MA30w \u2265 2 l\u1EA7n trong 10 tu\u1EA7n", crossCount(w, t, 10) >= 2),
    chk("RS gi\u1EA3m 4 tu\u1EA7n li\u1EC1n", monotone(w, t, 4, "rs", -1)),
    chk("upthrust / UTAD (8 tu\u1EA7n)", upthrust)
  ]);
  const r4A = rule("4A", [
    chk("\u0111\xF3ng d\u01B0\u1EDBi \u0111\xE1y v\xF9ng 13 tu\u1EA7n tr\u01B0\u1EDBc", prior13.length >= 8 && C2 < minLow(prior13)),
    chk("C < MA30w", nz2(x.ma30w) && C2 < x.ma30w),
    chk("S30 < 0", nz2(s30) && s30 < 0),
    chk("RS < 0", rsOk ? rs < 0 : null)
  ]);
  const r4B = rule("4B", [
    chk("C < MA10w < MA30w", finite(x.ma10w, x.ma30w) && C2 < x.ma10w && x.ma10w < x.ma30w),
    chk("S30 < \u22120,5", nz2(s30) && s30 < -p.slopeUp),
    chk("MA50 < MA150 < MA200", finite(x.ma50, x.ma150, x.ma200) && x.ma50 < x.ma150 && x.ma150 < x.ma200)
  ]);
  const r4C = rule("4C", [
    chk("C < MA30w \u2212 25%", nz2(x.ma30w) && C2 < 0.75 * x.ma30w),
    chk("S30 \xE2m nh\u01B0ng b\u1EDBt \xE2m 3 tu\u1EA7n", nz2(s30) ? s30 < 0 && monotone(w, t, 3, "s30", 1) === true : null),
    chk("phi\xEAn VR \u2265 3 (2 tu\u1EA7n)", win(w, t, 2).some((q) => q.vrMaxDay >= 3))
  ]);
  return [r1A, r1B, r1C, r2A, r2B, r2C, r3A, r3B, r4A, r4B, r4C];
}
function pickCandidate(evals, x, prev) {
  const ok2 = evals.filter((e) => e.ok).sort((a, b) => PRIORITY[a.stage] - PRIORITY[b.stage] || b.confidence - a.confidence);
  if (ok2.length) return { stage: ok2[0].stage, best: ok2[0], fallback: false };
  let stage;
  if (finite(x.ma30w, x.s30) && x.close > x.ma30w && x.s30 > 0) stage = 2;
  else if (finite(x.ma30w, x.s30) && x.close < x.ma30w && x.s30 < 0) stage = 4;
  else stage = prev === 2 || prev === 3 ? 3 : 1;
  return { stage, best: bestOf(evals, stage), fallback: true };
}
var bestOf = (evals, stage) => evals.filter((e) => e.stage === stage).sort((a, b) => b.confidence - a.confidence)[0] ?? null;
function runStages(w, bars, daily, p, opt = {}) {
  const rows = [], allEvals = [];
  const q = confirmQuadrants(w.map((x) => x.y), w.map((x) => x.z), p);
  let cur = 0, sub = null, cand = 0, run = 0;
  for (let t = 0; t < w.length; t++) {
    const x = w[t];
    const warm = x.dayIndex + 1 >= p.warmupDays && t + 1 >= p.warmupWeeks && finite(x.ma30w, x.s30);
    if (!warm) {
      rows.push({ i: t, date: x.date, stage: 0, candidate: 0, sub: null, confidence: 0, flags: ["warmup"], quadrant: q.confirmed[t], quadrantRaw: q.raw[t] });
      allEvals.push([]);
      continue;
    }
    const evals = evaluateRules({ w, t, prev: cur, prevSub: sub, bars, daily, p });
    allEvals.push(evals);
    const pick = pickCandidate(evals, x, cur);
    const flags = pick.fallback ? ["fallback"] : [];
    if (cur === 0) {
      cur = pick.stage;
      cand = 0;
      run = 0;
    } else if (pick.stage === cur) {
      cand = 0;
      run = 0;
    } else {
      if (pick.stage === cand) run++;
      else {
        cand = pick.stage;
        run = 1;
      }
      if (run >= p.confirmWeeks) {
        let next = pick.stage;
        const key = `${cur}>${next}`;
        if (cur === 4 && next === 2) {
          flags.push("blocked:4\u21922");
          next = 1;
        } else if (!ALLOWED.has(key)) flags.push(`jump:${cur}\u2192${next}`);
        cur = next;
        cand = 0;
        run = 0;
      }
    }
    const st = cur;
    const keep = pick.fallback && sub !== null && SUB_STAGE[sub] === st ? evals.find((e) => e.sub === sub) ?? null : null;
    const chosen = keep ?? (pick.stage === st && pick.best ? pick.best : bestOf(evals, st));
    sub = chosen ? chosen.sub : null;
    rows.push({ i: t, date: x.date, stage: cur, candidate: pick.stage, sub, confidence: chosen ? chosen.confidence : 0, flags, quadrant: q.confirmed[t], quadrantRaw: q.raw[t] });
  }
  const last = rows[rows.length - 1];
  if (last && bars.length) {
    const gap = opt.asOf ? daysBetween(bars[bars.length - 1].date.slice(0, 10), opt.asOf.slice(0, 10)) : 0;
    if (opt.delisted || gap > p.suspendDays * 7 / 5) {
      last.stage = "D";
      last.sub = null;
      last.flags.push(opt.delisted ? "delisted" : "suspended");
    }
  }
  return { rows, evals: allEvals };
}

// src/lib/quant-core/cycle3d/structure/regime.ts
function regimeAt(rows, date) {
  const k = isoWeekKey(date);
  let lo = 0, hi = rows.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = lo + hi >> 1;
    if (rows[mid].week <= k) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans >= 0 ? rows[ans].regime : 1;
}

// src/lib/quant-core/cycle3d/structure/zones.ts
function classifyZone(stages, start, t, s30 = NaN, z = NaN, slopeUp = 0.5) {
  const st = stages[t];
  const prior = stages.slice(Math.max(0, start - 26), start), last8 = prior.slice(-8);
  if (st === 4) {
    const longDecline = prior.filter((v) => v === 4).length >= 13;
    return longDecline && (Number.isFinite(s30) && s30 >= -slopeUp || Number.isFinite(z) && z >= 0) ? "A" : "F";
  }
  if (st === 3) return "T";
  if (st === 2) return "R";
  if (prior.includes(4) && !last8.includes(2)) return "A";
  if (last8.includes(2)) return "R";
  if (prior.includes(3)) return "T";
  return "A";
}
function contractionsOf(w, start, t) {
  const peaks = [];
  for (let j = start; j < t; j++) {
    const left = j === start ? -Infinity : w[j - 1].high;
    if (w[j].high >= left && w[j].high >= w[j + 1].high) peaks.push(j);
  }
  const depths = [];
  let lastPeak = NaN;
  peaks.forEach((k, idx2) => {
    const end = idx2 + 1 < peaks.length ? peaks[idx2 + 1] : t + 1;
    let lo = Infinity;
    for (let j = k; j < end; j++) lo = Math.min(lo, w[j].low);
    const d = (w[k].high - lo) / w[k].high;
    if (d >= 0.02) {
      depths.push(d);
      lastPeak = w[k].high;
    }
  });
  return { depths, lastPeak };
}
function isContracting(depths, ratio) {
  if (depths.length < 2) return false;
  for (let k = 1; k < depths.length; k++) if (depths[k] > ratio * depths[k - 1]) return false;
  return true;
}
function tightAt(bars, d, days, range) {
  if (d - days + 1 < 0) return false;
  let h = -Infinity, l = Infinity;
  for (let j = d - days + 1; j <= d; j++) {
    h = Math.max(h, bars[j].high);
    l = Math.min(l, bars[j].low);
  }
  return h > 0 && (h - l) / h <= range;
}
function outcomeAfter(w, t, top, bottom, p, ended) {
  for (let k = 1; k <= p.horizon; k++) {
    if (t + k >= w.length) return { outcome: ended ? "D" : "CENS", k };
    const c = w[t + k].close;
    if (c > top * (1 + p.zoneMargin)) return { outcome: "UP", k };
    if (c < bottom * (1 - p.zoneMargin)) return { outcome: "DN", k };
  }
  return { outcome: "HOLD", k: p.horizon };
}
function detectZones(w, stageRows, bars, p, opt = {}) {
  const n = w.length, zones = [], ledger = [];
  const stages = stageRows.map((r3) => r3.stage);
  const wb = w.map((x) => ({ date: x.date, open: x.open, high: x.high, low: x.low, close: x.close, volume: x.volume }));
  const atr4 = atr3(wb, 4), atr20 = atr3(wb, 20);
  const symbol = opt.symbol ?? "";
  let open = null, searchFrom = 0;
  const depthLimit = (t) => stages[t] === 1 && stages.slice(Math.max(0, t - 52), t).includes(4) ? p.zoneMaxDepthFirst : p.zoneMaxDepth;
  const finish2 = (z, t, status) => {
    z.status = status;
    z.exitWeek = t;
  };
  const findStart = (t) => {
    const lim = depthLimit(t), from = Math.max(searchFrom, t - p.zoneMaxWeeks + 1);
    let hi = -Infinity, lo = Infinity, best = -1;
    for (let s2 = t; s2 >= from; s2--) {
      hi = Math.max(hi, w[s2].high);
      lo = Math.min(lo, w[s2].low);
      if ((hi - lo) / hi > lim) break;
      if (t - s2 + 1 >= p.zoneMinWeeks && Math.abs(w[t].close - w[s2].close) <= p.zoneMaxDrift * (hi - lo)) best = s2;
    }
    return best;
  };
  for (let t = 0; t < n; t++) {
    if (stages[t] === 0 || stages[t] === "D") {
      if (open) {
        finish2(open, t, "expired");
        open = null;
      }
      searchFrom = t + 1;
      continue;
    }
    const x = w[t];
    if (open) {
      if (x.close > open.top * (1 + p.zoneMargin)) {
        finish2(open, t, "broke_up");
        open = null;
        searchFrom = t;
      } else if (x.close < open.bottom * (1 - p.zoneMargin)) {
        finish2(open, t, "broke_down");
        open = null;
        searchFrom = t;
      } else if (t - open.startWeek + 1 > p.zoneMaxWeeks) {
        finish2(open, t, "expired");
        open = null;
        searchFrom = t + 1;
        continue;
      } else {
        if (x.low < open.bottom) open.springLow = Number.isFinite(open.springLow) ? Math.min(open.springLow, x.low) : x.low;
        if (x.high > open.top) open.upthrustHigh = Number.isFinite(open.upthrustHigh) ? Math.max(open.upthrustHigh, x.high) : x.high;
        if (open.type === "R" && stages[t] === 3) open.type = "T";
        if (open.type === "F" && stages[t] === 1) open.type = "A";
      }
    }
    if (!open) {
      const s2 = findStart(t);
      if (s2 < 0) continue;
      let hi2 = -Infinity, lo2 = Infinity;
      for (let j = s2; j <= t; j++) {
        hi2 = Math.max(hi2, w[j].high);
        lo2 = Math.min(lo2, w[j].low);
      }
      open = {
        id: `${symbol}:${w[s2].date.slice(0, 10)}`,
        type: classifyZone(stages, s2, t, x.s30, x.z, p.slopeUp),
        openedWeek: t,
        startWeek: s2,
        endWeek: t,
        startDate: w[s2].date,
        endDate: x.date,
        top: hi2,
        bottom: lo2,
        springLow: NaN,
        upthrustHigh: NaN,
        pivot: hi2,
        depth: (hi2 - lo2) / hi2,
        weeks: 0,
        contractions: [],
        contracting: false,
        tight: false,
        volDry: NaN,
        box3d: { yMin: 0, yMax: 0, zMin: 0, zMax: 0 },
        stageAtStart: stages[s2],
        subAtStart: stageRows[s2].sub,
        status: "open",
        exitWeek: null
      };
      zones.push(open);
    }
    const z = open, start = z.startWeek, age = t - start + 1, hi = z.top, lo = z.bottom;
    let yMin = Infinity, yMax = -Infinity, zMin = Infinity, zMax = -Infinity;
    for (let j = start; j <= t; j++) {
      if (Number.isFinite(w[j].y)) {
        yMin = Math.min(yMin, w[j].y);
        yMax = Math.max(yMax, w[j].y);
      }
      if (Number.isFinite(w[j].z)) {
        zMin = Math.min(zMin, w[j].z);
        zMax = Math.max(zMax, w[j].z);
      }
    }
    const { depths, lastPeak } = contractionsOf(w, start, t);
    const v4 = w.slice(Math.max(0, t - 3), t + 1), v26 = w.slice(Math.max(0, t - 25), t + 1);
    const volDry = v4.reduce((s2, q) => s2 + q.volume, 0) / v4.length / Math.max(1e-9, v26.reduce((s2, q) => s2 + q.volume, 0) / v26.length);
    const pad = p.box3dPad;
    Object.assign(z, {
      endWeek: t,
      endDate: x.date,
      pivot: z.type === "R" && Number.isFinite(lastPeak) ? Math.min(lastPeak, hi) : hi,
      weeks: age,
      contractions: depths,
      contracting: isContracting(depths, p.contractionRatio),
      tight: tightAt(bars, x.dayIndex, p.tightDays, p.tightRange),
      volDry,
      box3d: Number.isFinite(yMin) && Number.isFinite(zMin) ? { yMin: yMin - pad, yMax: yMax + pad, zMin: zMin - pad, zMax: zMax + pad } : z.box3d
    });
    const { outcome, k } = outcomeAfter(w, t, hi, lo, p, !!opt.ended);
    ledger.push({
      symbol,
      zoneId: z.id,
      type: z.type,
      t,
      date: x.date,
      top: hi,
      bottom: lo,
      pivot: z.pivot,
      age,
      depth: (hi - lo) / hi,
      pos: (x.close - lo) / Math.max(hi - lo, 1e-9),
      contr: finite(atr4[t], atr20[t]) && atr20[t] > 0 ? atr4[t] / atr20[t] : NaN,
      volDry,
      rs13: t >= 13 && finite(x.rs, w[t - 13].rs) ? x.rs - w[t - 13].rs : NaN,
      y: x.y,
      z: x.z,
      s30: x.s30,
      d52h: x.hi52 > 0 ? x.close / x.hi52 - 1 : NaN,
      regime: opt.regime ? regimeAt(opt.regime, x.date) : 1,
      stage: stages[t],
      quadrant: stageRows[t].quadrant,
      outcome,
      weeksToOutcome: k,
      fwdRet: t + p.horizon < n ? w[t + p.horizon].close / w[t + 1].open - 1 : NaN
    });
  }
  return { zones, ledger };
}

// src/lib/quant-core/cycle3d/structure/model.ts
function featureValue(r3, f) {
  switch (f) {
    case "reg2":
      return r3.regime === 2 ? 1 : 0;
    case "reg4":
      return r3.regime === 4 ? 1 : 0;
    case "typeA":
      return r3.type === "A" ? 1 : 0;
    case "typeR":
      return r3.type === "R" ? 1 : 0;
    default: {
      const v = r3[f];
      return Number.isFinite(v) ? v : 0;
    }
  }
}
var rowsX = (rows, feats) => rows.map((r3) => feats.map((f) => featureValue(r3, f)));
function standardize(X, mu, sd) {
  const d = X[0]?.length ?? 0;
  if (!mu || !sd) {
    mu = new Array(d).fill(0);
    sd = new Array(d).fill(0);
    for (const x of X) x.forEach((v, j) => mu[j] += v / X.length);
    for (const x of X) x.forEach((v, j) => sd[j] += (v - mu[j]) ** 2 / X.length);
    sd = sd.map((s3) => Math.sqrt(s3) + 1e-9);
  }
  const m = mu, s2 = sd;
  return { Z: X.map((x) => [1, ...x.map((v, j) => (v - m[j]) / s2[j])]), mu: m, sd: s2 };
}
function softmaxRow(z) {
  const m = Math.max(...z), e = z.map((v) => Math.exp(v - m)), s2 = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s2);
}
function predict(model, rows) {
  if (!rows.length) return [];
  const { Z } = standardize(rowsX(rows, model.features), model.mu, model.sd);
  return Z.map((z) => softmaxRow(model.classes.map((_, c) => z.reduce((s2, v, j) => s2 + v * model.W[j][c], 0))));
}
function predictOne(model, row) {
  const p = predict(model, [row])[0];
  return { UP: p[0], DN: p[1], HOLD: p[2], D: p[3], CENS: 0 };
}

// src/lib/quant-core/cycle3d/structure/scenarios.ts
var r24 = (x) => Math.round(x * 100) / 100;
function zoneScenario(zone, x, p, probs) {
  const up = zone.top * (1 + p.zoneMargin), dn = zone.bottom * (1 - p.zoneMargin);
  const pr = (o) => probs ? probs[o] : void 0;
  let branches;
  switch (zone.type) {
    case "A":
      branches = [
        {
          name: "Spring r\u1ED3i b\u1EE9t n\u1EC1n",
          kind: "forward",
          transition: "1C \u2192 2A",
          trigger: ["\u0110\xF3ng c\u1EEDa l\u1EA1i trong n\u1EC1n \u2264 3 phi\xEAn sau khi th\u1EE7ng", "Tu\u1EA7n v\u01B0\u1EE3t \u0111\u1EC9nh n\u1EC1n v\u1EDBi VR tu\u1EA7n \u2265 2", "RS c\u1EAFt l\xEAn 0"],
          invalidation: ["Tu\u1EA7n \u0111\xF3ng d\u01B0\u1EDBi \u0111\xE1y spring"],
          triggerPrice: r24(up),
          invalidationPrice: r24(dn),
          probability: pr("UP")
        },
        {
          name: "N\u1EC1n k\xE9o d\xE0i",
          kind: "extend",
          transition: "Gi\u1EEF 1B",
          trigger: ["S30 trong kho\u1EA3ng \xB10,5", "Ch\u01B0a c\xF3 tu\u1EA7n VR \u2265 2"],
          invalidation: ["M\u1ED9t nh\xE1nh kh\xE1c k\xEDch ho\u1EA1t"],
          probability: pr("HOLD")
        },
        {
          name: "N\u1EC1n th\u1EA5t b\u1EA1i",
          kind: "reverse",
          transition: "1 \u2192 4",
          trigger: ["Tu\u1EA7n \u0111\xF3ng d\u01B0\u1EDBi \u0111\xE1y n\u1EC1n, kh\xF4ng l\u1EA5y l\u1EA1i trong 3 phi\xEAn", "RS l\u1EADp \u0111\xE1y m\u1EDBi"],
          invalidation: ["\u0110\xF3ng c\u1EEDa tr\u1EDF l\u1EA1i trong n\u1EC1n v\u1EDBi VR \u2265 1,5"],
          triggerPrice: r24(dn),
          probability: pr("DN")
        }
      ];
      break;
    case "R":
      branches = [
        {
          name: "VCP b\u1EE9t pivot",
          kind: "forward",
          transition: "Gi\u1EEF 2B",
          trigger: ["M\u1ED7i nh\u1ECBp \u0111i\u1EC1u ch\u1EC9nh n\xF4ng h\u01A1n", "Tu\u1EA7n v\u01B0\u1EE3t pivot v\u1EDBi VR \u2265 1,5", "Trend Template 7/7"],
          invalidation: ["Tu\u1EA7n \u0111\xF3ng d\u01B0\u1EDBi \u0111\xE1y nh\u1ECBp co h\u1EB9p cu\u1ED1i"],
          triggerPrice: r24(zone.pivot),
          invalidationPrice: r24(dn),
          probability: pr("UP")
        },
        {
          name: "C\u1ED1c tay c\u1EA7m, n\u1EC1n s\xE2u",
          kind: "extend",
          transition: "Gi\u1EEF 2B",
          trigger: ["\u0110i\u1EC1u ch\u1EC9nh 12\u201320%, gi\u1EEF tr\xEAn MA30w", "Tay c\u1EA7m \u1EDF n\u1EEDa tr\xEAn c\u1ED1c, kh\u1ED1i l\u01B0\u1EE3ng th\u1EA5p"],
          invalidation: ["\u0110\xF3ng d\u01B0\u1EDBi MA30w hai tu\u1EA7n li\u1EC1n"],
          invalidationPrice: Number.isFinite(x.ma30w) ? r24(x.ma30w) : void 0,
          probability: pr("HOLD")
        },
        {
          name: "G\xE3y n\u1EC1n, ph\xE2n ph\u1ED1i s\u1EDBm",
          kind: "reverse",
          transition: "2 \u2192 3",
          trigger: ["Tu\u1EA7n \u0111\xF3ng d\u01B0\u1EDBi MA10w", "S30 gi\u1EA3m 3 tu\u1EA7n", "RS gi\u1EA3m 4 tu\u1EA7n"],
          invalidation: ["L\u1EA5y l\u1EA1i \u0111\u1EC9nh n\u1EC1n v\u1EDBi VR \u2265 2"],
          triggerPrice: r24(dn),
          probability: pr("DN")
        }
      ];
      break;
    case "T":
      branches = [
        {
          name: "UTAD r\u1ED3i th\u1EE7ng v\xF9ng \u0111\u1EC9nh",
          kind: "forward",
          transition: "3B \u2192 4A",
          trigger: ["V\u01B0\u1EE3t \u0111\u1EC9nh r\u1ED3i \u0111\xF3ng l\u1EA1i d\u01B0\u1EDBi \u0111\u1EC9nh", "Tu\u1EA7n \u0111\xF3ng d\u01B0\u1EDBi \u0111\xE1y v\xF9ng v\u1EDBi VR \u2265 2"],
          invalidation: ["Tu\u1EA7n \u0111\xF3ng tr\xEAn \u0111\u1EC9nh UTAD"],
          triggerPrice: r24(dn),
          invalidationPrice: r24(up),
          probability: pr("DN")
        },
        {
          name: "\u0110i ngang m\u1EDF r\u1ED9ng",
          kind: "extend",
          transition: "Gi\u1EEF 3B",
          trigger: ["C c\u1EAFt MA30w \u2265 2 l\u1EA7n trong 10 tu\u1EA7n", "S30 quanh 0"],
          invalidation: ["M\u1ED9t nh\xE1nh kh\xE1c k\xEDch ho\u1EA1t"],
          probability: pr("HOLD")
        },
        {
          name: "T\xE1i t\xEDch lu\u1EF9, t\u0103ng ti\u1EBFp",
          kind: "reverse",
          transition: "3 \u2192 2",
          trigger: ["Tu\u1EA7n v\u01B0\u1EE3t \u0111\u1EC9nh v\xF9ng v\u1EDBi VR \u2265 2", "S30 t\u0103ng l\u1EA1i", "RS > 0"],
          invalidation: ["\u0110\xF3ng l\u1EA1i d\u01B0\u1EDBi \u0111\u1EC9nh v\xF9ng trong 2 tu\u1EA7n"],
          triggerPrice: r24(up),
          probability: pr("UP")
        }
      ];
      break;
    default:
      branches = [
        {
          name: "G\xE3y c\u1EDD, gi\u1EA3m ti\u1EBFp",
          kind: "forward",
          transition: "Gi\u1EEF 4B",
          trigger: ["Tu\u1EA7n \u0111\xF3ng d\u01B0\u1EDBi \u0111\xE1y c\u1EDD", "C < MA10w < MA30w"],
          invalidation: ["Tu\u1EA7n \u0111\xF3ng tr\xEAn MA30w"],
          triggerPrice: r24(dn),
          invalidationPrice: Number.isFinite(x.ma30w) ? r24(x.ma30w) : void 0,
          probability: pr("DN")
        },
        {
          name: "C\u1EDD k\xE9o d\xE0i",
          kind: "extend",
          transition: "Gi\u1EEF 4B",
          trigger: ["Gi\xE1 \u0111i trong k\xEAnh h\u1ED3i nh\u1EB9 d\u01B0\u1EDBi MA30w"],
          invalidation: ["M\u1ED9t nh\xE1nh kh\xE1c k\xEDch ho\u1EA1t"],
          probability: pr("HOLD")
        },
        {
          name: "H\u1ED3i ch\u1EEF V",
          kind: "reverse",
          transition: "4 \u2192 1",
          trigger: ["C v\u01B0\u1EE3t MA30w nh\u01B0ng S30 < 0 v\xE0 MA x\u1EBFp gi\u1EA3m"],
          invalidation: ["Gi\xE1 quay l\u1EA1i d\u01B0\u1EDBi \u0111\xE1y ch\u1EEF V"],
          triggerPrice: r24(up),
          probability: pr("UP")
        },
        {
          name: "Ki\u1EC7t s\u1EE9c, b\xE1n th\xE1o cao tr\xE0o (s\u1EF1 ki\u1EC7n, kh\xF4ng c\xF3 x\xE1c su\u1EA5t ri\xEAng)",
          kind: "forward",
          transition: "4C \u2192 1A",
          trigger: ["C c\xE1ch MA30w > 25% ph\xEDa d\u01B0\u1EDBi", "Phi\xEAn VR \u2265 3", "S30 b\u1EDBt \xE2m 3 tu\u1EA7n"],
          invalidation: ["\u0110\xE1y cao tr\xE0o b\u1ECB th\u1EE7ng v\u1EDBi kh\u1ED1i l\u01B0\u1EE3ng l\u1EDBn h\u01A1n"]
        }
      ];
  }
  return {
    checkpoint: `${zone.type === "A" ? "N\u1EC1n t\xEDch lu\u1EF9 1B\u20131C" : zone.type === "R" ? "N\u1EC1n t\xE1i t\xEDch lu\u1EF9 2B" : zone.type === "T" ? "V\xF9ng \u0111\u1EC9nh 3A\u20133B" : "C\u1EDD gi\u1EA3m 4B"} \xB7 ${x.date.slice(0, 10)}`,
    zoneId: zone.id,
    branches,
    pSuspend: probs?.D
  };
}

// src/lib/quant-core/cycle3d/structure/engine.ts
function sanitizeBars2(bars) {
  const byDate = /* @__PURE__ */ new Map();
  let dropped = 0;
  for (const b of bars) {
    const ok2 = b && typeof b.date === "string" && [b.open, b.high, b.low, b.close, b.volume].every(Number.isFinite) && b.close > 0 && b.high >= b.low && b.volume >= 0;
    if (!ok2) {
      dropped++;
      continue;
    }
    const k = b.date.slice(0, 10);
    if (byDate.has(k)) dropped++;
    byDate.set(k, { ...b, date: k, high: Math.max(b.high, b.open, b.close), low: Math.min(b.low, b.open, b.close) });
  }
  return { bars: [...byDate.values()].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0), dropped };
}
function analyzeStructure(input) {
  const p = withParams(input.params);
  const warnings = [];
  const cut = (b) => input.asOf ? b.filter((x) => x.date <= input.asOf.slice(0, 10)) : b;
  const clean = sanitizeBars2(input.bars ?? []), dropped = clean.dropped;
  const bars = cut(clean.bars);
  if (dropped) warnings.push(`b\u1ECF ${dropped} n\u1EBFn kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c tr\xF9ng ng\xE0y`);
  if (bars.length < clean.bars.length) warnings.push(`b\u1ECF ${clean.bars.length - bars.length} phi\xEAn sau ng\xE0y \u0111\xE1nh gi\xE1 ${input.asOf}`);
  const index = input.index ? cut(sanitizeBars2(input.index).bars) : void 0;
  if (!index || !index.length) warnings.push("kh\xF4ng c\xF3 ch\u1EC9 s\u1ED1 so s\xE1nh: RS b\u1ECB b\u1ECF, Z ch\u1EC9 d\xF9ng gi\xE1 v\xE0 kh\u1ED1i l\u01B0\u1EE3ng");
  if (bars.length < p.warmupDays) warnings.push(`ch\u01B0a \u0111\u1EE7 ${p.warmupDays} phi\xEAn: giai \u0111o\u1EA1n = 0 (kh\u1EDFi \u0111\u1ED9ng)`);
  const daily = dailySeries(bars, p);
  const weeks = buildWeeks(bars, daily, p, index, input.asOf);
  const { rows: stages, evals } = runStages(weeks, bars, daily, p, { asOf: input.asOf, delisted: input.delisted });
  const ended = stages.length > 0 && stages[stages.length - 1].stage === "D";
  const { zones, ledger } = detectZones(weeks, stages, bars, p, { symbol: input.symbol, regime: input.regime, ended });
  const lastW = weeks.length ? weeks[weeks.length - 1] : null;
  const lastS = stages.length ? stages[stages.length - 1] : null;
  const openZone = zones.length && zones[zones.length - 1].status === "open" && lastW && zones[zones.length - 1].endWeek === lastW.i ? zones[zones.length - 1] : null;
  const lastL = openZone && ledger.length && ledger[ledger.length - 1].t === lastW.i ? ledger[ledger.length - 1] : null;
  const probabilities = input.model && lastL ? predictOne(input.model, lastL) : null;
  if (lastW && !lastW.closed) warnings.push("tu\u1EA7n cu\u1ED1i ch\u01B0a \u0111\xF3ng: nh\xE3n tu\u1EA7n n\xE0y c\xF3 th\u1EC3 \u0111\u1ED5i");
  const scenarios2 = openZone && lastW ? [zoneScenario(openZone, lastW, p, probabilities ?? void 0)] : [];
  return {
    version: STRUCTURE_VERSION,
    evidence: STRUCTURE_EVIDENCE,
    symbol: input.symbol,
    exchange: input.exchange,
    params: p,
    bars,
    daily,
    weeks,
    stages,
    evals,
    zones,
    ledger,
    latest: { week: lastW, stage: lastS, rules: evals.length ? evals[evals.length - 1] : [], openZone, ledger: lastL, probabilities },
    scenarios: scenarios2,
    warnings
  };
}

// src/lib/quant-core/cycle3d/structure/compact.ts
var fin3 = (x, k = 4) => Number.isFinite(x) ? Math.round(x * 10 ** k) / 10 ** k : null;
var day4 = (s2) => s2.slice(0, 10);
function compactStructure2(r3, o = {}) {
  const n = o.weeks ?? 104;
  const cut = o.lastClosed ?? null;
  const closed = r3.weeks.filter((w) => w.closed && (cut == null || day4(w.date) <= cut));
  const ages = [];
  r3.stages.forEach((s2, i) => {
    const prev = i > 0 ? r3.stages[i - 1] : null;
    ages.push(s2.stage === 0 ? 0 : prev && prev.stage === s2.stage ? ages[i - 1] + 1 : 1);
  });
  const keep = closed.slice(-n);
  const weeks = keep.map((w) => {
    const s2 = r3.stages[w.i];
    return {
      date: day4(w.date),
      stage: s2.stage,
      sub: s2.sub,
      conf: fin3(s2.confidence, 3) ?? 0,
      age: ages[w.i],
      quad: s2.quadrant,
      quadRaw: s2.quadrantRaw,
      y: fin3(w.y),
      z: fin3(w.z),
      rs: fin3(w.rs, 3),
      vr: fin3(w.vrW, 3),
      s30: fin3(w.s30, 4),
      flags: s2.flags.slice()
    };
  });
  const first = keep.length ? keep[0].i : Infinity, lastI = keep.length ? keep[keep.length - 1].i : -1;
  const dateOf = (i) => i >= 0 && i < r3.weeks.length ? day4(r3.weeks[i].date) : "";
  const zones = r3.zones.filter((z) => z.openedWeek <= lastI && z.endWeek >= first).map((z) => ({
    id: z.id,
    type: z.type,
    openedDate: dateOf(z.openedWeek),
    startDate: day4(z.startDate),
    endDate: day4(z.endDate),
    top: fin3(z.top) ?? 0,
    bottom: fin3(z.bottom) ?? 0,
    pivot: fin3(z.pivot) ?? 0,
    springLow: fin3(z.springLow),
    upthrustHigh: fin3(z.upthrustHigh),
    status: z.exitWeek != null && z.exitWeek > lastI ? "open" : z.status,
    exitDate: z.exitWeek != null && z.exitWeek <= lastI ? dateOf(z.exitWeek) : null
  }));
  let latest = null, scenario = null;
  const lw = keep[keep.length - 1];
  if (lw) {
    const s2 = r3.stages[lw.i];
    const chosen = s2.sub ? ruleOf(r3, lw.i, s2.sub) ?? [] : [];
    latest = { date: day4(lw.date), stage: s2.stage, sub: s2.sub, conf: fin3(s2.confidence, 3) ?? 0, age: ages[lw.i], checks: chosen };
    const last = r3.weeks[r3.weeks.length - 1];
    if (r3.scenarios.length && last && last.i === lw.i) scenario = r3.scenarios[0];
  }
  return {
    version: STRUCTURE_VERSION,
    evidence: STRUCTURE_EVIDENCE,
    asOf: r3.bars.length ? day4(r3.bars[r3.bars.length - 1].date) : null,
    hasIndex: r3.weeks.some((w) => Number.isFinite(w.rs)),
    weeks,
    zones,
    latest,
    scenario,
    warnings: r3.warnings.slice()
  };
}
function ruleOf(r3, i, sub) {
  return r3.evals[i]?.find((e) => e.sub === sub)?.checks.map((c) => ({ ...c })) ?? null;
}
function structureView(input) {
  const a = { symbol: input.symbol, bars: input.daily, index: input.index, exchange: input.exchange, asOf: input.asOf };
  const r3 = analyzeStructure(a);
  return compactStructure2(r3, { weeks: input.weeks, lastClosed: input.lastClosed });
}
export {
  BANDS_V1,
  BANDS_V1_HASH,
  CAU_HINH_V04 as CONG0_CONFIG,
  CONG0_RULE_VERSION,
  TUYEN_BO as CONG0_TUYEN_BO,
  CONVERGENCE,
  CONVERGENCE_VERSION,
  CYCLE3D_CONFIG,
  CYCLE3D_RULE_VERSION,
  STRUCTURE_VERSION as CYCLE3D_STRUCTURE_VERSION,
  ELLIOTT_V5_VERSION,
  ENGINE_VERSION,
  EP2_PREREG,
  EW6_PREREG,
  STATE_LABEL as EW_STATE_LABEL,
  TEMPLATE_TITLE as EW_TEMPLATE_TITLE,
  MTF3_VERSION,
  MTF_STRUCTURE_VERSION,
  OBP_ENGINE,
  OBP_HP,
  OBP_SPLIT,
  OB_NEAR_VERSION,
  PATTERN_CONTEXT_TEXT,
  PATTERN_NAME,
  SCENARIO_ENGINE_VERSION,
  SIGNAL_TEXT,
  STAGE_LABEL,
  STAGE_TEXT,
  STEPS_VERSION,
  V4_LEDGER_VERSION,
  VERDICT_DESCRIPTIVE,
  WAVE_TREE_VERSION,
  WYCKOFF_DEFAULT_ENGINE,
  WY_SCREEN_ENGINE,
  WY_SCREEN_VERSION,
  alignMatrix,
  analyzeCong0,
  analyzeCycle3d,
  analyze3 as analyzeMtf3,
  analyzeStructureMtf,
  analyzeTf as analyzeStructureTf,
  analyzeTfSeries as analyzeStructureTfSeries,
  baseAt2 as base3At,
  baseRates,
  buildElliottMap,
  buildObRecords,
  buildSteps,
  buildStructure3,
  buildWaveTree,
  closedHtfIndex,
  clusterLevels,
  compactBases3,
  compactRibbon3,
  compactStructure3,
  context3At,
  convergenceAt,
  cycle3dConfigHash,
  cycle3dHistory,
  cycle3dHistoryIter,
  cycle3dStatuses,
  structureView as cycle3dStructureView,
  summaryRow as cycle3dSummaryRow,
  decisionAt as decision3At,
  elliott3,
  empiricalBands,
  evaluateLifecycle,
  filterOfSignal,
  lenOf,
  liveStability,
  minutesToH1,
  mtfTriggerAt as mtf3TriggerAt,
  nextWaveSpec,
  obNearScreen,
  obOutcome,
  obProbability,
  part1FromSummary,
  part2FromLedger,
  patternStatusAt,
  positionPath,
  priorRate,
  randomWalkHitProb,
  recentBuy,
  ribbon3,
  contextAt as ribbonContextAt,
  ribbonSeries,
  scenariosForCount,
  scenariosFromTree,
  scoreLedger,
  scoreObp,
  scoreTwoBaselines,
  scoreV4Ledger,
  snapshotFromDaily,
  stepEvents,
  stepRow,
  rrNowAt as structureRrNowAt,
  gateway_exports as study51,
  toWeekly,
  trajectory3d,
  outcomeOf as v4OutcomeOf,
  scenarioOf as v4ScenarioOf,
  verdictLabel,
  waitingForPattern,
  waveSpec,
  wyckoffProScreen
};
