// T-066 PR0b: MỘT lần nạp chuỗi giá cho mọi việc trong CÙNG một yêu cầu.
// Đo 19/12 (Server-Timing): `prepare` ≈ 1,1–1,4 s mỗi lần; route Pring Insight nạp hai lần (Insight + patternDetail qua đồng thuận) -> ~85% của ~2,8 s.
// Chia sẻ một Promise trong phạm vi yêu cầu. KHÔNG đệm giữa các yêu cầu (tránh giữ chuỗi giá trong bộ nhớ Gateway). Lỗi cũng được chia sẻ (cùng yêu cầu).
/**
 * @param prepare () => Promise<loadSeries>  (VD createScreenerSeries(...).prepare([symbol]))
 * @param tm bộ đo Server-Timing (tuỳ chọn): ghi "prepare" và "series"
 * @returns () => Promise<series>
 */
export function onceSeries(prepare, symbol, tm = null) {
  let p = null;
  const timed = (name, fn) => (tm ? tm.time(name, fn) : fn());
  return () => (p ??= (async () => {
    const loadSeries = await timed("prepare", prepare);
    return timed("series", () => loadSeries(symbol));
  })());
}
