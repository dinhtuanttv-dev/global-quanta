// FILE SINH TỰ ĐỘNG — KHÔNG SỬA TAY. Nguồn: src/lib/price-action (gateway.ts). Tạo lại: npm run bundle:price-action

// src/lib/price-action/math.ts
function trueRange(bars, index) {
  const bar = bars[index];
  if (index === 0) return bar.high - bar.low;
  const previousClose = bars[index - 1].close;
  return Math.max(
    bar.high - bar.low,
    Math.abs(bar.high - previousClose),
    Math.abs(bar.low - previousClose)
  );
}
function atrSeries(bars, period) {
  const result = Array(bars.length).fill(null);
  if (!Number.isInteger(period) || period < 1) return result;
  let seed = 0;
  let atr = 0;
  for (let i = 0; i < bars.length; i++) {
    const tr = trueRange(bars, i);
    if (i < period) {
      seed += tr;
      if (i === period - 1) {
        atr = seed / period;
        result[i] = atr;
      }
      continue;
    }
    atr = (atr * (period - 1) + tr) / period;
    result[i] = atr;
  }
  return result;
}
function tickAt(price, custom) {
  const size = custom ? custom(price) : 0;
  return Number.isFinite(size) && size > 0 ? size : 0;
}
function candleCloseLocation(high, low, close) {
  const range = high - low;
  return range > 0 ? (close - low) / range : null;
}
function roundPrice(value) {
  return Math.round(value * 1e10) / 1e10;
}
function isLimitLocked(bars, index, limitPct) {
  if (!limitPct || index <= 0) return false;
  const previousClose = bars[index - 1].close;
  if (!(previousClose > 0)) return false;
  const bar = bars[index];
  const move = Math.abs(bar.close / previousClose - 1);
  return move >= limitPct - 3e-3 && (bar.close === bar.high || bar.close === bar.low);
}

// src/lib/price-action/candleFeatures.ts
function computeCandleFeatures(bars, atrPeriod, isClosed) {
  const atr = atrSeries(bars, atrPeriod);
  return bars.map((bar, index) => {
    const range = bar.high - bar.low;
    const body = Math.abs(bar.close - bar.open);
    const upperWick = bar.high - Math.max(bar.open, bar.close);
    const lowerWick = Math.min(bar.open, bar.close) - bar.low;
    const currentAtr = atr[index];
    return {
      index,
      range,
      atr: currentAtr,
      body,
      upperWick,
      lowerWick,
      bodyToRange: range > 0 ? body / range : null,
      closeLocation: range > 0 ? (bar.close - bar.low) / range : null,
      rangeAtr: currentAtr !== null && currentAtr > 0 ? range / currentAtr : null,
      bodyAtr: currentAtr !== null && currentAtr > 0 ? body / currentAtr : null,
      direction: bar.close > bar.open ? "bullish" : bar.close < bar.open ? "bearish" : "neutral",
      complete: isClosed || index < bars.length - 1
    };
  });
}

// src/lib/price-action/candlePatterns.ts
function makePattern(bars, id, direction, role, originIndex, confirmedIndex, evidence, caveats = [], levels = {}) {
  const span = bars.slice(originIndex, confirmedIndex + 1);
  const priceLow = Math.min(...span.map((bar) => bar.low));
  const priceHigh = Math.max(...span.map((bar) => bar.high));
  const trigger = levels.trigger !== void 0 ? levels.trigger : direction === "bullish" ? priceHigh : direction === "bearish" ? priceLow : null;
  const stop = levels.stop !== void 0 ? levels.stop : direction === "bullish" ? priceLow : direction === "bearish" ? priceHigh : null;
  return {
    id,
    direction,
    role,
    state: "confirmed",
    originIndex,
    confirmedIndex,
    originDate: bars[originIndex].date,
    confirmedDate: bars[confirmedIndex].date,
    priceLow,
    priceHigh,
    triggerLevel: trigger,
    stopLevel: stop,
    evidence,
    source: "DERIVED",
    caveats
  };
}
function pinDirection(feature, params) {
  if (!(feature.range > 0)) return null;
  if (feature.rangeAtr !== null && feature.rangeAtr < params.pinBar.minRangeAtr) return null;
  const lower = feature.lowerWick / feature.range, upper = feature.upperWick / feature.range;
  const bull = lower >= params.pinBar.minDominantWickRange && upper <= params.pinBar.maxOppositeWickRange;
  const bear = upper >= params.pinBar.minDominantWickRange && lower <= params.pinBar.maxOppositeWickRange;
  if (bull === bear) return null;
  return bull ? "bullish" : "bearish";
}
var dirOf = (bar) => bar.close > bar.open ? "bullish" : bar.close < bar.open ? "bearish" : "neutral";
function detectCandlePatterns(bars, features, params) {
  const patterns = [];
  const strong = (f) => f.bodyToRange !== null && f.bodyToRange >= params.bars.strongBodyRange;
  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    const f = features[i];
    if (!f.complete) continue;
    if (f.bodyToRange !== null && f.closeLocation !== null && f.rangeAtr !== null && f.bodyToRange >= params.trendBar.minBodyRange && f.rangeAtr >= params.trendBar.minRangeAtr) {
      if (f.direction === "bullish" && f.closeLocation >= params.trendBar.bullCloseLoc)
        patterns.push(makePattern(bars, "TREND_BAR", "bullish", "context", i, i, { bodyToRange: f.bodyToRange, rangeAtr: f.rangeAtr, closeLocation: f.closeLocation }));
      else if (f.direction === "bearish" && f.closeLocation <= params.trendBar.bearCloseLoc)
        patterns.push(makePattern(bars, "TREND_BAR", "bearish", "context", i, i, { bodyToRange: f.bodyToRange, rangeAtr: f.rangeAtr, closeLocation: f.closeLocation }));
    }
    const pin = pinDirection(f, params);
    if (pin) {
      patterns.push(makePattern(bars, "PIN_BAR", pin, "reversal", i, i, {
        lowerWickToRange: f.lowerWick / f.range,
        upperWickToRange: f.upperWick / f.range,
        rangeAtr: f.rangeAtr,
        definition: "pin-book-v2"
      }, ["H\xECnh d\u1EA1ng n\u1EBFn; ch\u1EC9 c\xF3 ngh\u0129a t\u1EA1i h\u1ED7 tr\u1EE3/kh\xE1ng c\u1EF1 v\xE0 theo xu h\u01B0\u1EDBng"]));
    }
    if (i >= 1) {
      const prev = bars[i - 1];
      const pf = features[i - 1];
      if (bar.low < prev.low && bar.close > prev.close)
        patterns.push(makePattern(bars, "REVERSAL_BAR", "bullish", "reversal", i, i, { priorLow: prev.low, priorClose: prev.close, definition: "reversal-bar-book-v2" }));
      else if (bar.high > prev.high && bar.close < prev.close)
        patterns.push(makePattern(bars, "REVERSAL_BAR", "bearish", "reversal", i, i, { priorHigh: prev.high, priorClose: prev.close, definition: "reversal-bar-book-v2" }));
      const pTop = Math.max(prev.open, prev.close), pBot = Math.min(prev.open, prev.close);
      if (bar.open < prev.open && bar.close > prev.close && bar.close > bar.open && bar.open <= pBot && bar.close >= pTop && bar.close - bar.open > pTop - pBot)
        patterns.push(makePattern(bars, "KEY_REVERSAL_BAR", "bullish", "reversal", i, i, { priorOpen: prev.open, priorClose: prev.close, definition: "key-reversal-book-v2" }));
      else if (bar.open > prev.open && bar.close < prev.close && bar.close < bar.open && bar.open >= pTop && bar.close <= pBot && bar.open - bar.close > pTop - pBot)
        patterns.push(makePattern(bars, "KEY_REVERSAL_BAR", "bearish", "reversal", i, i, { priorOpen: prev.open, priorClose: prev.close, definition: "key-reversal-book-v2" }));
      if (bar.open < prev.low && bar.close > bar.open && bar.high < prev.low)
        patterns.push(makePattern(
          bars,
          "EXHAUSTION_CANDIDATE",
          "bullish",
          "reversal",
          i,
          i,
          { gapTop: prev.low, definition: "exhaustion-book-v2" },
          ["S\xE1ch: th\u01B0\u1EDDng k\xE8m kh\u1ED1i l\u01B0\u1EE3ng t\u0103ng v\u1ECDt \u2014 xem RVOL c\u1EE7a phi\xEAn"]
        ));
      else if (bar.open > prev.high && bar.close < bar.open && bar.low > prev.high)
        patterns.push(makePattern(
          bars,
          "EXHAUSTION_CANDIDATE",
          "bearish",
          "reversal",
          i,
          i,
          { gapBottom: prev.high, definition: "exhaustion-book-v2" },
          ["S\xE1ch: th\u01B0\u1EDDng k\xE8m kh\u1ED1i l\u01B0\u1EE3ng t\u0103ng v\u1ECDt \u2014 xem RVOL c\u1EE7a phi\xEAn"]
        ));
      if (dirOf(prev) === "bearish" && dirOf(bar) === "bullish" && strong(pf) && strong(f) && bar.close >= prev.open)
        patterns.push(makePattern(bars, "TWO_BAR_REVERSAL", "bullish", "reversal", i - 1, i, { definition: "two-bar-book-v2" }));
      else if (dirOf(prev) === "bullish" && dirOf(bar) === "bearish" && strong(pf) && strong(f) && bar.close <= prev.open)
        patterns.push(makePattern(bars, "TWO_BAR_REVERSAL", "bearish", "reversal", i - 1, i, { definition: "two-bar-book-v2" }));
      if (bar.high < prev.high && bar.low > prev.low)
        patterns.push(makePattern(
          bars,
          "INSIDE_BAR",
          "two_sided",
          "continuation",
          i - 1,
          i,
          { motherHigh: prev.high, motherLow: prev.low, definition: "inside-book-v2" },
          ["T\u1EA1m ng\u01B0ng, kh\xF4ng ph\u1EA3i \u0111\u1EA3o chi\u1EC1u; h\u01B0\u1EDBng do xu h\u01B0\u1EDBng quy\u1EBFt \u0111\u1ECBnh"],
          { trigger: prev.high, stop: prev.low }
        ));
      if (bar.high > prev.high && bar.low < prev.low)
        patterns.push(makePattern(
          bars,
          "OUTSIDE_BAR",
          f.closeLocation !== null && f.closeLocation >= 0.75 ? "bullish" : f.closeLocation !== null && f.closeLocation <= 0.25 ? "bearish" : "two_sided",
          "context",
          i,
          i,
          { closeLocation: f.closeLocation, definition: "outside-book-v2" },
          ["Bi\u1EBFn \u0111\u1ED9ng m\u1EDF r\u1ED9ng hai ph\xEDa \u2014 ch\u1EC9 m\xF4 t\u1EA3"]
        ));
    }
    if (i >= 2) {
      const a = bars[i - 2], b = bars[i - 1];
      if (dirOf(a) === "bearish" && b.high < a.high && b.low < a.low && dirOf(bar) === "bullish" && bar.low > b.low && bar.close > b.high)
        patterns.push(makePattern(bars, "THREE_BAR_REVERSAL", "bullish", "reversal", i - 2, i, { definition: "three-bar-book-v2" }));
      else if (dirOf(a) === "bullish" && b.high > a.high && b.low > a.low && dirOf(bar) === "bearish" && bar.high < b.high && bar.close < b.low)
        patterns.push(makePattern(bars, "THREE_BAR_REVERSAL", "bearish", "reversal", i - 2, i, { definition: "three-bar-book-v2" }));
    }
    if (i >= 3) {
      const three = [i - 3, i - 2, i - 1];
      const small = (k) => features[k].rangeAtr !== null && features[k].rangeAtr < params.bars.smallRangeAtr;
      if (three.every((k) => dirOf(bars[k]) === "bearish" && small(k)) && dirOf(bar) === "bullish")
        patterns.push(makePattern(
          bars,
          "THREE_BAR_PULLBACK",
          "bullish",
          "continuation",
          i - 3,
          i,
          { definition: "three-bar-pullback-book-v2" },
          [],
          { trigger: bar.high, stop: Math.min(...three.map((k) => bars[k].low), bar.low) }
        ));
      else if (three.every((k) => dirOf(bars[k]) === "bullish" && small(k)) && dirOf(bar) === "bearish")
        patterns.push(makePattern(
          bars,
          "THREE_BAR_PULLBACK",
          "bearish",
          "continuation",
          i - 3,
          i,
          { definition: "three-bar-pullback-book-v2" },
          [],
          { trigger: bar.low, stop: Math.max(...three.map((k) => bars[k].high), bar.high) }
        ));
    }
    if (i >= 6) {
      const window = features.slice(i - 6, i + 1).map((item) => item.range);
      const minRange = Math.min(...window);
      if (f.range === minRange && f.range > 0) {
        patterns.push(makePattern(bars, "NR7", "two_sided", "continuation", i, i, {
          windowBars: 7,
          range: f.range,
          tie: window.filter((value) => value === minRange).length > 1,
          definition: "nr7-book-v2"
        }, ["N\xE9n bi\u1EBFn \u0111\u1ED9ng; h\u01B0\u1EDBng do xu h\u01B0\u1EDBng quy\u1EBFt \u0111\u1ECBnh"], { trigger: bar.high, stop: bar.low }));
      }
    }
  }
  return patterns.sort((a, b) => a.confirmedIndex - b.confirmedIndex || a.originIndex - b.originIndex || a.id.localeCompare(b.id));
}

// src/lib/price-action/params.ts
var DEFAULT_PA_PARAMS = Object.freeze({
  atrPeriod: 14,
  trendBar: Object.freeze({ minBodyRange: 0.6, minRangeAtr: 1, bullCloseLoc: 0.75, bearCloseLoc: 0.25 }),
  pinBar: Object.freeze({ minDominantWickRange: 0.6, maxOppositeWickRange: 0.15, minRangeAtr: 0.5 }),
  bars: Object.freeze({ strongBodyRange: 0.5, smallRangeAtr: 1 }),
  zone: Object.freeze({ atrTolerance: 0.25, minTouches: 2, maxAgeBars: 120, rejectionCloseLoc: 0.65 }),
  swing: Object.freeze({ left: 5, right: 5 }),
  setup: Object.freeze({ maxAgeBars: 5, breakoutBufferTicks: 1, minRewardRisk: 1.5 }),
  volume: Object.freeze({ lookback: 20, breakoutRvol: 1.5, trendRatioMin: 1 })
});
function mergeParams(overrides = {}) {
  return {
    atrPeriod: overrides.atrPeriod ?? DEFAULT_PA_PARAMS.atrPeriod,
    trendBar: { ...DEFAULT_PA_PARAMS.trendBar, ...overrides.trendBar },
    pinBar: { ...DEFAULT_PA_PARAMS.pinBar, ...overrides.pinBar },
    bars: { ...DEFAULT_PA_PARAMS.bars, ...overrides.bars },
    zone: { ...DEFAULT_PA_PARAMS.zone, ...overrides.zone },
    swing: { ...DEFAULT_PA_PARAMS.swing, ...overrides.swing },
    setup: { ...DEFAULT_PA_PARAMS.setup, ...overrides.setup },
    volume: { ...DEFAULT_PA_PARAMS.volume, ...overrides.volume }
  };
}
function validateParams(p) {
  const errors = [];
  const group = (name, o) => Object.entries(o).map(([k, v]) => [`${name}.${k}`, v]);
  const all = [
    ["atrPeriod", p.atrPeriod],
    ...group("trendBar", p.trendBar),
    ...group("pinBar", p.pinBar),
    ...group("bars", p.bars),
    ...group("zone", p.zone),
    ...group("swing", p.swing),
    ...group("setup", p.setup),
    ...group("volume", p.volume)
  ];
  for (const [name, value] of all) if (!Number.isFinite(value)) errors.push(`${name} must be finite`);
  const posInt = [
    ["atrPeriod", p.atrPeriod],
    ["swing.left", p.swing.left],
    ["swing.right", p.swing.right],
    ["zone.maxAgeBars", p.zone.maxAgeBars],
    ["setup.maxAgeBars", p.setup.maxAgeBars],
    ["volume.lookback", p.volume.lookback]
  ];
  for (const [name, value] of posInt) if (!Number.isInteger(value) || value < 1) errors.push(`${name} must be a positive integer`);
  if (!Number.isInteger(p.zone.minTouches) || p.zone.minTouches < 2) errors.push("zone.minTouches must be an integer >= 2");
  if (!Number.isInteger(p.setup.breakoutBufferTicks) || p.setup.breakoutBufferTicks < 0) errors.push("setup.breakoutBufferTicks must be a non-negative integer");
  const unit = [
    ["trendBar.minBodyRange", p.trendBar.minBodyRange],
    ["trendBar.bullCloseLoc", p.trendBar.bullCloseLoc],
    ["trendBar.bearCloseLoc", p.trendBar.bearCloseLoc],
    ["pinBar.minDominantWickRange", p.pinBar.minDominantWickRange],
    ["pinBar.maxOppositeWickRange", p.pinBar.maxOppositeWickRange],
    ["bars.strongBodyRange", p.bars.strongBodyRange],
    ["zone.rejectionCloseLoc", p.zone.rejectionCloseLoc]
  ];
  for (const [name, value] of unit) if (value < 0 || value > 1) errors.push(`${name} must be in [0, 1]`);
  if (p.pinBar.minDominantWickRange + p.pinBar.maxOppositeWickRange > 1) errors.push("pinBar wick ratios must sum to <= 1");
  for (const [name, value] of [
    ["zone.atrTolerance", p.zone.atrTolerance],
    ["trendBar.minRangeAtr", p.trendBar.minRangeAtr],
    ["bars.smallRangeAtr", p.bars.smallRangeAtr],
    ["volume.breakoutRvol", p.volume.breakoutRvol]
  ]) {
    if (!(value > 0)) errors.push(`${name} must be > 0`);
  }
  if (p.pinBar.minRangeAtr < 0) errors.push("pinBar.minRangeAtr must be >= 0");
  if (p.setup.minRewardRisk < 0) errors.push("setup.minRewardRisk must be >= 0");
  if (p.volume.trendRatioMin < 0) errors.push("volume.trendRatioMin must be >= 0");
  return errors;
}
function stableParamsHash(params) {
  const canonical = JSON.stringify(params);
  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

// src/lib/price-action/structure.ts
function detectConfirmedSwings(bars, features, left, right, customTickSize) {
  const candidates = [];
  for (let i = left; i + right < bars.length; i++) {
    let high = true;
    let low = true;
    for (let j = i - left; j < i && (high || low); j++) {
      if (bars[j].high >= bars[i].high) high = false;
      if (bars[j].low <= bars[i].low) low = false;
    }
    for (let j = i + 1; j <= i + right && (high || low); j++) {
      if (bars[j].high > bars[i].high) high = false;
      if (bars[j].low < bars[i].low) low = false;
    }
    if (high) candidates.push({ index: i, confirmedIndex: i + right, kind: "high", price: bars[i].high });
    if (low) candidates.push({ index: i, confirmedIndex: i + right, kind: "low", price: bars[i].low });
  }
  candidates.sort((a, b) => a.confirmedIndex - b.confirmedIndex || a.index - b.index);
  const swings = [];
  let priorHigh = null;
  let priorLow = null;
  for (const pivot of candidates) {
    const atr = features[pivot.confirmedIndex]?.atr ?? 0;
    const tolerance = Math.max(2 * tickAt(pivot.price, customTickSize), 0.05 * atr);
    const prior = pivot.kind === "high" ? priorHigh : priorLow;
    let label = "unclassified";
    if (prior) {
      const delta = pivot.price - prior.price;
      if (Math.abs(delta) <= tolerance) label = "equal";
      else if (pivot.kind === "high") label = delta > 0 ? "HH" : "LH";
      else label = delta > 0 ? "HL" : "LL";
    }
    const swing = {
      kind: pivot.kind,
      price: pivot.price,
      label,
      originIndex: pivot.index,
      confirmedIndex: pivot.confirmedIndex,
      originDate: bars[pivot.index].date,
      confirmedDate: bars[pivot.confirmedIndex].date
    };
    swings.push(swing);
    if (pivot.kind === "high") priorHigh = pivot;
    else priorLow = pivot;
  }
  return swings;
}
function trendSeries(swings, bars) {
  const byConfirm = /* @__PURE__ */ new Map();
  for (const sw of swings) {
    const l = byConfirm.get(sw.confirmedIndex) ?? [];
    l.push(sw);
    byConfirm.set(sw.confirmedIndex, l);
  }
  let hi = null, lo = null, brokeLow = false, brokeHigh = false;
  return bars.map((bar, i) => {
    for (const sw of byConfirm.get(i) ?? []) {
      if (sw.kind === "high") {
        hi = sw;
        brokeHigh = false;
      } else {
        lo = sw;
        brokeLow = false;
      }
    }
    if (lo && i > lo.confirmedIndex && bar.close < lo.price) brokeLow = true;
    if (hi && i > hi.confirmedIndex && bar.close > hi.price) brokeHigh = true;
    const h = hi?.label, l = lo?.label;
    let state = "undetermined", broken = false;
    if (!h || !l || h === "unclassified" || l === "unclassified") state = "undetermined";
    else if (h === "HH" && l === "HL") {
      state = brokeLow ? "mixed" : "bullish";
      broken = brokeLow;
    } else if (h === "LH" && l === "LL") {
      state = brokeHigh ? "mixed" : "bearish";
      broken = brokeHigh;
    } else state = "mixed";
    return { state, broken };
  });
}
function latestLabel(swings, kind) {
  const recent = swings.filter((swing) => swing.kind === kind).slice(-1)[0];
  return recent && recent.label !== "unclassified" ? recent.label : null;
}
function classifyTrend(swings, bars) {
  const asOfIndex = bars.length - 1;
  const last = asOfIndex >= 0 ? trendSeries(swings, bars)[asOfIndex] : { state: "undetermined", broken: false };
  const known = swings.filter((sw) => sw.confirmedIndex <= asOfIndex);
  const high = latestLabel(known, "high"), low = latestLabel(known, "low");
  return {
    state: last.state,
    broken: last.broken,
    latestHighLabel: high === "HH" || high === "LH" || high === "equal" ? high : null,
    latestLowLabel: low === "HL" || low === "LL" || low === "equal" ? low : null,
    asOfIndex,
    asOfDate: bars[asOfIndex]?.date ?? null
  };
}

// src/lib/price-action/zones.ts
function setState(zone, index, date, state, role, reason) {
  if (zone.state === state && zone.role === role) return;
  zone.state = state;
  zone.role = role;
  zone.kind = role;
  zone.stateIndex = index;
  zone.stateEvents.push({ index, date, state, role, reason });
}
function updateStrength(zone, currentIndex, maxAgeBars) {
  zone.strengthComponents = {
    touches: Math.min(1, zone.touches / 5),
    recency: Math.max(0, 1 - (currentIndex - zone.lastTouchIndex) / maxAgeBars),
    rejection: Math.min(1, zone.rejections / Math.max(1, zone.touches)),
    confluence: 0
  };
}
function atrOf(feature) {
  return feature.atr !== null && feature.atr > 0 ? feature.atr : 0;
}
function buildPriceActionZones(bars, features, swings, options) {
  const zones = [];
  const pivotsByConfirmation = /* @__PURE__ */ new Map();
  for (const swing of swings) {
    const list = pivotsByConfirmation.get(swing.confirmedIndex) ?? [];
    list.push(swing);
    pivotsByConfirmation.set(swing.confirmedIndex, list);
  }
  const inside = /* @__PURE__ */ new Map();
  const touchStart = /* @__PURE__ */ new Map();
  const flipRetestPending = /* @__PURE__ */ new Set();
  let sequence = 0;
  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    const atr = atrOf(features[i]);
    const tick = tickAt(bar.close, options.customTickSize);
    const breakBuffer = Math.max(2 * tick, 0.1 * atr);
    const locked = isLimitLocked(bars, i, options.limitPct);
    for (const zone of zones) {
      const overlap = bar.low <= zone.high && bar.high >= zone.low;
      if (zone.state === "broken" && flipRetestPending.has(zone.id)) {
        const flippedClose = zone.role === "resistance" ? bar.close > zone.high : bar.close < zone.low;
        if (overlap && flippedClose) {
          const newRole = zone.role === "resistance" ? "support" : "resistance";
          setState(zone, i, bar.date, "flipped", newRole, "Retest v\xE0 \u0111\xF3ng c\u1EEDa \u1EDF ph\xEDa m\u1EDBi c\u1EE7a v\xF9ng");
          flipRetestPending.delete(zone.id);
          zone.lastTouchIndex = i;
          inside.set(zone.id, true);
          continue;
        }
      }
      if (zone.state === "broken" || zone.state === "expired") {
        inside.set(zone.id, overlap);
        continue;
      }
      const wasInside = inside.get(zone.id) ?? false;
      const newTouch = overlap && !wasInside && i > zone.confirmedIndex;
      inside.set(zone.id, overlap);
      if (newTouch) {
        zone.touches++;
        zone.lastTouchIndex = i;
        touchStart.set(zone.id, i);
        const closeLoc = candleCloseLocation(bar.high, bar.low, bar.close);
        const rejection = zone.role === "support" ? bar.close > zone.high && closeLoc !== null && closeLoc >= options.rejectionCloseLoc : bar.close < zone.low && closeLoc !== null && closeLoc <= 1 - options.rejectionCloseLoc;
        if (rejection) zone.rejections++;
        if (zone.touches >= options.minTouches && zone.state === "developing") {
          setState(zone, i, bar.date, "active", zone.role, "\u0110\u1EE7 s\u1ED1 l\u1EA7n ch\u1EA1m \u0111\u1ED9c l\u1EADp t\u1ED1i thi\u1EC3u");
        }
      } else if (overlap) zone.lastTouchIndex = i;
      if (!locked) {
        const broke = zone.role === "support" ? bar.close < zone.low - breakBuffer : bar.close > zone.high + breakBuffer;
        if (broke) {
          zone.breaks++;
          setState(zone, i, bar.date, "broken", zone.role, "\u0110\xF3ng c\u1EEDa v\u01B0\u1EE3t bi\xEAn v\xF9ng k\xE8m \u0111\u1EC7m");
          flipRetestPending.add(zone.id);
          continue;
        }
      }
      if (i - zone.lastTouchIndex > options.maxAgeBars) {
        setState(zone, i, bar.date, "expired", zone.role, "Kh\xF4ng \u0111\u01B0\u1EE3c ch\u1EA1m l\u1EA1i trong th\u1EDDi h\u1EA1n c\u1EE7a v\xF9ng");
        continue;
      }
      updateStrength(zone, i, options.maxAgeBars);
    }
    for (const swing of pivotsByConfirmation.get(i) ?? []) {
      const role = swing.kind === "low" ? "support" : "resistance";
      const tol = Math.max(options.atrTolerance * atr, 2 * tickAt(swing.price, options.customTickSize));
      const target = zones.filter((zone) => zone.role === role && zone.state !== "broken" && zone.state !== "expired" && Math.abs(swing.price - zone.mid) <= tol).map((zone) => ({ zone, distance: Math.abs(swing.price - zone.mid) })).sort((a, b) => a.distance - b.distance || a.zone.confirmedIndex - b.zone.confirmedIndex)[0]?.zone;
      if (target) {
        const low = roundPrice(Math.min(target.low, swing.price)), high = roundPrice(Math.max(target.high, swing.price));
        if (low !== target.low || high !== target.high) {
          target.low = low;
          target.high = high;
          target.mid = roundPrice((low + high) / 2);
          target.boundsEvents.push({ index: i, low, high });
        }
        const start = touchStart.get(target.id);
        if (start === void 0 || start > swing.originIndex) {
          target.touches++;
          touchStart.set(target.id, swing.originIndex);
        }
        target.lastTouchIndex = Math.max(target.lastTouchIndex, i);
        if (target.touches >= options.minTouches && target.state === "developing") {
          setState(target, i, bar.date, "active", target.role, "C\xF3 \u0111\u1EE7 pivot \u0111\u1ED9c l\u1EADp trong dung sai v\xF9ng");
        }
        updateStrength(target, i, options.maxAgeBars);
      } else {
        const zone = {
          id: `pa-zone-${++sequence}`,
          kind: role,
          role,
          low: swing.price,
          high: swing.price,
          mid: swing.price,
          touches: 1,
          rejections: 0,
          breaks: 0,
          state: "developing",
          stateIndex: null,
          originIndex: swing.originIndex,
          confirmedIndex: swing.confirmedIndex,
          originDate: swing.originDate,
          confirmedDate: swing.confirmedDate,
          strengthComponents: { touches: 0.2, recency: 1, rejection: 0, confluence: 0 },
          stateEvents: [{ index: i, date: bar.date, state: "developing", role, reason: "Pivot \u0111\u1EA7u ti\xEAn c\u1EE7a v\xF9ng" }],
          boundsEvents: [{ index: i, low: swing.price, high: swing.price }],
          lastTouchIndex: i
        };
        zones.push(zone);
        touchStart.set(zone.id, swing.originIndex);
        inside.set(zone.id, bar.low <= zone.high && bar.high >= zone.low);
      }
    }
  }
  return zones;
}
function zoneStateAt(zone, index) {
  let state = null;
  for (const event of zone.stateEvents) {
    if (event.index > index) break;
    state = event.state;
  }
  return state;
}
function zoneRoleAt(zone, index) {
  let role = zone.stateEvents[0]?.role ?? zone.role;
  for (const event of zone.stateEvents) {
    if (event.index > index) break;
    role = event.role;
  }
  return role;
}
function zoneBoundsAt(zone, index) {
  let b = null;
  for (const event of zone.boundsEvents) {
    if (event.index > index) break;
    b = event;
  }
  return b ? { low: b.low, high: b.high, mid: (b.low + b.high) / 2 } : null;
}
function liveZonesAt(zones, index, role) {
  const out = [];
  for (const zone of zones) {
    if (zone.confirmedIndex > index) continue;
    const st = zoneStateAt(zone, index);
    if (st !== "active" && st !== "flipped" || zoneRoleAt(zone, index) !== role) continue;
    const b = zoneBoundsAt(zone, index);
    if (b) out.push({ zone, ...b });
  }
  return out;
}
function zoneOverlapsBar(bounds, bar) {
  return bar.low <= bounds.high && bar.high >= bounds.low;
}

// src/lib/price-action/setups.ts
var REVERSAL_PRIORITY = ["KEY_REVERSAL_BAR", "THREE_BAR_REVERSAL", "TWO_BAR_REVERSAL", "PIN_BAR", "EXHAUSTION_CANDIDATE", "REVERSAL_BAR"];
var CONTINUATION_PRIORITY = ["THREE_BAR_PULLBACK", "INSIDE_BAR", "NR7"];
function buildSetups(bars, features, volumes, patterns, zones, swings, trend, options) {
  const setups = [];
  const byIndex = /* @__PURE__ */ new Map();
  for (const p of patterns) {
    if (p.role === "context") continue;
    const l = byIndex.get(p.confirmedIndex) ?? [];
    l.push(p);
    byIndex.set(p.confirmedIndex, l);
  }
  let sequence = 0;
  const buffer = (i) => Math.max(2 * tickAt(bars[i].close, options.customTickSize), 0.1 * atrOf(features[i]));
  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    for (const s of setups) {
      if (s.state !== "forming" || i <= s.confirmedIndex) continue;
      if (s.zoneId) {
        const zone = zones.find((z) => z.id === s.zoneId);
        const st = zoneStateAt(zone, i);
        if (st === "broken" || st === "expired") {
          transition(s, i, bar.date, "invalidated", st === "broken" ? "V\xF9ng b\u1ECB ph\xE1 tr\u01B0\u1EDBc khi k\xEDch ho\u1EA1t" : "V\xF9ng h\u1EBFt hi\u1EC7u l\u1EF1c");
          continue;
        }
      }
      const stop = s.invalidationLevel;
      if (s.direction === "bullish" ? bar.close < stop : bar.close > stop) {
        transition(s, i, bar.date, "invalidated", "\u0110\xF3ng c\u1EEDa v\u01B0\u1EE3t m\u1EE9c v\xF4 hi\u1EC7u tr\u01B0\u1EDBc khi k\xEDch ho\u1EA1t");
        continue;
      }
      const trig = s.entryReference;
      if (s.direction === "bullish" ? bar.close > trig : bar.close < trig) {
        const target = targetAt(s.direction, bar.close, zones, swings, i);
        s.targetReferences = target ? [target] : [];
        rr(s, options.minRewardRisk);
        s.trendAtTrigger = trend[i]?.state ?? null;
        const v = volumes[i];
        s.volume.triggerRvol = v?.rvol ?? null;
        s.volume.upDownRatio = v?.upDownRatio ?? null;
        s.volume.confirmed = v?.rvol == null || v.upDownRatio == null ? null : s.direction === "bullish" ? v.rvol >= options.breakoutRvol && v.upDownRatio >= options.trendRatioMin : v.rvol >= options.breakoutRvol && v.upDownRatio <= 1 / Math.max(options.trendRatioMin, 1e-9);
        s.missingConditions = [];
        transition(s, i, bar.date, "triggered", "\u0110\xF3ng c\u1EEDa v\u01B0\u1EE3t m\u1EE9c k\xEDch ho\u1EA1t c\u1EE7a m\u1EABu h\xECnh");
        continue;
      }
      if (i - s.confirmedIndex >= options.maxAgeBars) transition(s, i, bar.date, "expired", "Kh\xF4ng k\xEDch ho\u1EA1t trong th\u1EDDi h\u1EA1n setup");
    }
    const list = byIndex.get(i);
    if (!list || isLimitLocked(bars, i, options.limitPct)) continue;
    const t = trend[i]?.state ?? "undetermined";
    for (const direction of ["bullish", "bearish"]) {
      let make2 = function(ps, kind, zoneId, where) {
        const p = ps[0];
        const twoSidedBear = p.direction === "two_sided" && direction === "bearish";
        const trigLevel = twoSidedBear ? p.priceLow : p.triggerLevel;
        const stopLevel = twoSidedBear ? p.priceHigh : p.stopLevel;
        const ticks = options.breakoutBufferTicks * tickAt(trigLevel ?? bar.close, options.customTickSize);
        const entry = direction === "bullish" ? (trigLevel ?? p.priceHigh) + ticks : (trigLevel ?? p.priceLow) - ticks;
        const stop = direction === "bullish" ? (stopLevel ?? p.priceLow) - buffer(i) : (stopLevel ?? p.priceHigh) + buffer(i);
        const target = targetAt(direction, entry, zones, swings, i);
        const s = {
          id: `pa-setup-${++sequence}`,
          kind,
          patternId: p.id,
          direction,
          state: "forming",
          originIndex: p.originIndex,
          confirmedIndex: i,
          originDate: p.originDate,
          confirmedDate: p.confirmedDate,
          stateIndex: i,
          stateDate: bar.date,
          stateReason: `${p.id} t\u1EA1i ${where}`,
          entryReference: entry,
          invalidationLevel: stop,
          targetReferences: target ? [target] : [],
          riskDistance: null,
          rewardRisk: null,
          rewardRiskOk: null,
          trendAtTrigger: null,
          volume: { patternRvol: volumes[i]?.rvol ?? null, triggerRvol: null, upDownRatio: null, confirmed: null },
          zoneId,
          evidence: [...new Set(ps.map((x) => `${x.id}:${String(x.evidence.definition ?? "")}`))],
          missingConditions: [
            `Ch\u1EDD gi\xE1 \u0111\xF3ng c\u1EEDa ${direction === "bullish" ? "tr\xEAn" : "d\u01B0\u1EDBi"} m\u1EE9c k\xEDch ho\u1EA1t trong ${options.maxAgeBars} phi\xEAn`,
            ...!options.customTickSize ? ["Ch\u01B0a c\xF3 b\u01B0\u1EDBc gi\xE1 theo s\xE0n: \u0111\u1EC7m k\xEDch ho\u1EA1t = 0"] : []
          ],
          provenance: "INFERRED"
        };
        rr(s, options.minRewardRisk);
        return s;
      };
      var make = make2;
      const rev = REVERSAL_PRIORITY.flatMap((id) => list.filter((p) => p.id === id && p.role === "reversal" && p.direction === direction));
      if (rev.length) {
        const role = direction === "bullish" ? "support" : "resistance";
        const span = { low: Math.min(...rev.map((p) => p.priceLow)), high: Math.max(...rev.map((p) => p.priceHigh)) };
        const zone = liveZonesAt(zones, i, role).filter((z) => zoneOverlapsBar(z, { ...bar, low: span.low, high: span.high })).sort((a, b) => Math.abs(a.mid - bar.close) - Math.abs(b.mid - bar.close) || a.zone.confirmedIndex - b.zone.confirmedIndex)[0];
        if (zone) setups.push(make2(rev, direction === "bullish" ? "REVERSAL_AT_SUPPORT" : "REVERSAL_AT_RESISTANCE", zone.zone.id, `v\xF9ng ${role === "support" ? "h\u1ED7 tr\u1EE3" : "kh\xE1ng c\u1EF1"} ${zone.zone.id}`));
      }
      const trendDir = t === "bullish" ? "bullish" : t === "bearish" ? "bearish" : null;
      if (trendDir === direction) {
        const cont = CONTINUATION_PRIORITY.flatMap((id) => list.filter((p) => p.id === id && p.role === "continuation" && (p.direction === direction || p.direction === "two_sided")));
        if (cont.length) setups.push(make2(cont, "CONTINUATION_IN_TREND", null, `xu h\u01B0\u1EDBng ${direction === "bullish" ? "t\u0103ng" : "gi\u1EA3m"}`));
      }
    }
  }
  return setups;
}
function rr(s, minRewardRisk) {
  const entry = s.entryReference, stop = s.invalidationLevel, target = s.targetReferences[0]?.price;
  s.riskDistance = entry != null && stop != null && entry !== stop ? Math.abs(entry - stop) : null;
  s.rewardRisk = s.riskDistance && target != null ? (s.direction === "bullish" ? target - entry : entry - target) / s.riskDistance : null;
  s.rewardRiskOk = s.rewardRisk == null ? null : s.rewardRisk >= minRewardRisk;
}
function transition(setup, index, date, state, reason) {
  setup.state = state;
  setup.stateIndex = index;
  setup.stateDate = date;
  setup.stateReason = reason;
}
function targetAt(direction, from, zones, swings, index) {
  const role = direction === "bullish" ? "resistance" : "support";
  const z = liveZonesAt(zones, index, role).map((x) => ({ edge: direction === "bullish" ? x.low : x.high, x })).filter(({ edge }) => direction === "bullish" ? edge > from : edge < from).sort((a, b) => Math.abs(a.edge - from) - Math.abs(b.edge - from))[0];
  if (z) return { price: z.edge, basis: `v\xF9ng ${role === "resistance" ? "kh\xE1ng c\u1EF1" : "h\u1ED7 tr\u1EE3"} ${z.x.zone.id}` };
  const sw = swings.filter((c) => c.confirmedIndex <= index && c.kind === (direction === "bullish" ? "high" : "low") && (direction === "bullish" ? c.price > from : c.price < from)).sort((a, b) => Math.abs(a.price - from) - Math.abs(b.price - from))[0];
  return sw ? { price: sw.price, basis: "swing \u0111\xE3 x\xE1c nh\u1EADn g\u1EA7n nh\u1EA5t" } : null;
}

// src/lib/price-action/volume.ts
var barVolume = (bar) => Number.isFinite(bar.volume) && bar.volume >= 0 ? bar.volume : null;
function computeVolumeFeatures(bars, lookback) {
  const vols = bars.map(barVolume);
  return bars.map((bar, i) => {
    let rvol = null;
    if (i >= lookback) {
      const prior = vols.slice(i - lookback, i);
      if (prior.every((v) => v !== null)) {
        const mean = prior.reduce((a, v2) => a + v2, 0) / lookback;
        const v = vols[i];
        rvol = mean > 0 && v !== null ? v / mean : null;
      }
    }
    let upDownRatio = null;
    if (i >= lookback) {
      let up = 0, down = 0, ok = true;
      for (let j = i - lookback + 1; j <= i; j++) {
        const v = vols[j];
        if (v === null) {
          ok = false;
          break;
        }
        if (bars[j].close > bars[j - 1].close) up += v;
        else if (bars[j].close < bars[j - 1].close) down += v;
      }
      if (ok) upDownRatio = down > 0 ? up / down : up > 0 ? lookback : null;
    }
    return { index: i, volume: vols[i], rvol, upDownRatio };
  });
}

// src/lib/price-action/index.ts
var PRICE_ACTION_ENGINE_VERSION = "pa-book-2.0.1";
function validateBars(bars) {
  const errors = [];
  let priorDate = null;
  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    for (const field of ["open", "high", "low", "close"]) {
      if (!Number.isFinite(bar[field])) errors.push({ index: i, field, message: "Gi\xE1 tr\u1ECB ph\u1EA3i h\u1EEFu h\u1EA1n" });
    }
    if (bar.volume !== null && bar.volume < 0) errors.push({ index: i, field: "volume", message: "Volume kh\xF4ng \u0111\u01B0\u1EE3c \xE2m" });
    if (bar.high < Math.max(bar.open, bar.close)) errors.push({ index: i, field: "high", message: "High ph\u1EA3i >= open v\xE0 close" });
    if (bar.low > Math.min(bar.open, bar.close)) errors.push({ index: i, field: "low", message: "Low ph\u1EA3i <= open v\xE0 close" });
    if (bar.high < bar.low) errors.push({ index: i, field: "high/low", message: "High ph\u1EA3i >= low" });
    if (!bar.date || typeof bar.date !== "string") errors.push({ index: i, field: "date", message: "Date b\u1EAFt bu\u1ED9c l\xE0 chu\u1ED7i" });
    if (priorDate !== null && bar.date <= priorDate) {
      errors.push({ index: i, field: "date", message: "Timestamp ph\u1EA3i t\u0103ng nghi\xEAm ng\u1EB7t, kh\xF4ng tr\xF9ng" });
    }
    priorDate = bar.date;
  }
  return errors;
}
function validateContext(context) {
  const errors = [];
  for (const field of ["symbol", "timeframe", "priceBasis", "source", "asOf"]) {
    if (!context[field] || typeof context[field] !== "string") errors.push(`context.${field} b\u1EAFt bu\u1ED9c`);
  }
  if (context.limitPct !== null && (!Number.isFinite(context.limitPct) || context.limitPct <= 0)) {
    errors.push("context.limitPct ph\u1EA3i d\u01B0\u01A1ng ho\u1EB7c null");
  }
  if (typeof context.isIndex !== "boolean") errors.push("context.isIndex ph\u1EA3i l\xE0 boolean");
  if (context.isClosed !== void 0 && typeof context.isClosed !== "boolean") errors.push("context.isClosed ph\u1EA3i l\xE0 boolean");
  if (context.tickSize !== void 0 && typeof context.tickSize !== "function") errors.push("context.tickSize ph\u1EA3i l\xE0 function(price) => tickSize");
  return errors;
}
function analyzePriceAction(bars, context, overrides = {}) {
  const params = mergeParams(overrides);
  const { tickSize: customTickSize, ...safeContext } = context;
  const paramErrors = validateParams(params);
  const barErrors = validateBars(bars);
  const contextErrors = validateContext(context);
  const errors = [
    ...barErrors,
    ...contextErrors.map((message) => ({ index: -1, field: "context", message })),
    ...paramErrors.map((message) => ({ index: -1, field: "params", message }))
  ];
  const paramsHash = stableParamsHash(params);
  if (errors.length > 0) {
    return {
      status: "invalid",
      engineVersion: PRICE_ACTION_ENGINE_VERSION,
      paramsHash,
      context: safeContext,
      candleFeatures: [],
      volumeFeatures: [],
      patterns: [],
      swings: [],
      trend: { state: "undetermined", broken: false, latestHighLabel: null, latestLowLabel: null, asOfIndex: -1, asOfDate: null },
      zones: [],
      setups: [],
      latestSummary: null,
      warnings: [],
      errors
    };
  }
  const closed = context.isClosed !== false;
  const features = computeCandleFeatures(bars, params.atrPeriod, closed);
  const analysisBars = closed ? bars : bars.slice(0, -1);
  const analysisFeatures = features.slice(0, analysisBars.length);
  const patterns = detectCandlePatterns(analysisBars, analysisFeatures, params);
  const swings = detectConfirmedSwings(
    analysisBars,
    analysisFeatures,
    params.swing.left,
    params.swing.right,
    customTickSize
  );
  const trend = classifyTrend(swings, analysisBars);
  const trends = trendSeries(swings, analysisBars);
  const volumeFeatures = computeVolumeFeatures(bars, params.volume.lookback);
  const zones = buildPriceActionZones(analysisBars, analysisFeatures, swings, {
    atrTolerance: params.zone.atrTolerance,
    minTouches: params.zone.minTouches,
    maxAgeBars: params.zone.maxAgeBars,
    rejectionCloseLoc: params.zone.rejectionCloseLoc,
    limitPct: context.limitPct,
    customTickSize
  });
  const setups = buildSetups(analysisBars, analysisFeatures, volumeFeatures.slice(0, analysisBars.length), patterns, zones, swings, trends, {
    limitPct: context.limitPct,
    maxAgeBars: params.setup.maxAgeBars,
    breakoutBufferTicks: params.setup.breakoutBufferTicks,
    minRewardRisk: params.setup.minRewardRisk,
    breakoutRvol: params.volume.breakoutRvol,
    trendRatioMin: params.volume.trendRatioMin,
    customTickSize
  });
  const visibleIndex = analysisBars.length - 1;
  const visiblePatterns = patterns.filter((pattern) => pattern.confirmedIndex <= visibleIndex);
  const visibleZones = zones.filter((zone) => zone.confirmedIndex <= visibleIndex);
  const visibleSetups = setups.filter((setup) => setup.confirmedIndex <= visibleIndex);
  const warnings = [];
  if (!customTickSize) warnings.push("Ch\u01B0a c\u1EA5u h\xECnh tick size theo th\u1ECB tr\u01B0\u1EDDng; c\xE1c buffer theo tick b\u1EB1ng 0");
  if (!closed && bars.length > 0) warnings.push("Bar cu\u1ED1i ch\u01B0a \u0111\xF3ng: kh\xF4ng ph\xE1t pattern ho\u1EB7c setup x\xE1c nh\u1EADn tr\xEAn bar n\xE0y");
  if (analysisBars.length < params.atrPeriod) warnings.push(`Ch\u01B0a \u0111\u1EE7 ${params.atrPeriod} bar \u0111\u1EC3 t\xEDnh ATR; feature ATR-dependent l\xE0 null`);
  if (analysisBars.length < params.swing.left + params.swing.right + 1) warnings.push("Ch\u01B0a \u0111\u1EE7 d\u1EEF li\u1EC7u \u0111\u1EC3 x\xE1c nh\u1EADn pivot theo c\u1EA5u h\xECnh swing");
  const activeZones = visibleZones.filter((zone) => zone.state === "active" || zone.state === "flipped").length;
  const formingSetups = visibleSetups.filter((setup) => setup.state === "forming").length;
  const triggeredSetups = visibleSetups.filter((setup) => setup.state === "triggered").length;
  const enough = analysisBars.length > 0 && analysisBars.length >= params.swing.left + params.swing.right + 1;
  return {
    status: enough ? "ready" : "insufficient",
    engineVersion: PRICE_ACTION_ENGINE_VERSION,
    paramsHash,
    context: safeContext,
    candleFeatures: features,
    volumeFeatures,
    patterns: visiblePatterns,
    swings: swings.filter((swing) => swing.confirmedIndex <= visibleIndex),
    trend,
    zones: visibleZones,
    setups: visibleSetups,
    latestSummary: visibleIndex >= 0 ? {
      trend: trend.state,
      latestPatterns: visiblePatterns.filter((pattern) => pattern.confirmedIndex === visibleIndex).map((pattern) => pattern.id),
      activeZones,
      formingSetups,
      triggeredSetups
    } : null,
    warnings,
    errors: []
  };
}

// src/lib/price-action/market.ts
var INDEX_TICKERS = /* @__PURE__ */ new Set(["VNINDEX", "VN30", "HNXINDEX", "HNX30", "UPCOMINDEX", "VN100"]);
var isIndexTicker = (ticker) => INDEX_TICKERS.has(ticker.toUpperCase());
var PA_SERIES_SOURCE = "Market Gateway /api/market/ta-series";
function normalizeVenue(exchange) {
  const value = (exchange ?? "").trim().toUpperCase().replace(/[^A-Z]/g, "");
  if (value === "HOSE" || value === "HSX") return "HOSE";
  if (value === "HNX") return "HNX";
  if (value === "UPCOM" || value === "UPCO") return "UPCOM";
  return null;
}
var venueTickSize = (venue, price) => venue === "HOSE" ? price < 1e4 ? 10 : price < 5e4 ? 50 : 100 : 100;
var venueLimitPct = (venue) => venue === "HOSE" ? 0.07 : venue === "HNX" ? 0.1 : 0.15;
var marketClock = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23"
});
function isDailyBarClosed(date, at = /* @__PURE__ */ new Date()) {
  const observation = typeof at === "string" ? new Date(at) : at;
  if (!Number.isFinite(observation.getTime())) return false;
  const parts = Object.fromEntries(marketClock.formatToParts(observation).map(({ type, value }) => [type, value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && (date < today || date === today && Number(parts.hour) * 60 + Number(parts.minute) >= 915);
}
function analyzeMarketPriceAction({ bars, ticker, timeframe = "D", priceBasis, venue, closed, overrides }) {
  const last = bars[bars.length - 1];
  if (!last || isIndexTicker(ticker)) return null;
  return analyzePriceAction(bars, {
    symbol: ticker.toUpperCase(),
    timeframe,
    priceBasis: priceBasis ?? "unknown",
    source: PA_SERIES_SOURCE,
    asOf: last.date,
    isIndex: false,
    limitPct: venue ? venueLimitPct(venue) : null,
    isClosed: closed,
    ...venue ? { tickSize: (price) => venueTickSize(venue, price) } : {}
  }, overrides);
}
export {
  PRICE_ACTION_ENGINE_VERSION,
  analyzeMarketPriceAction,
  isDailyBarClosed,
  normalizeVenue
};
