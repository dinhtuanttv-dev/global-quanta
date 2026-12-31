// EW-51 — bước giá theo sàn và THEO NGÀY (T49/T61: thử độ nhạy bằng bước giá đúng ngày). Giá quy về đồng.
//   HOSE từ 12/09/2016: dưới 10.000 là 10 đồng, 10.000–49.950 là 50, từ 50.000 là 100. Trước đó: dưới 50.000 là 100, 50.000–99.500 là 500, từ 100.000 là 1.000.
//   HNX, UPCoM: 100 đồng. Chỉ số: 0,01 điểm. Giá điều chỉnh không còn nằm trên lưới giao dịch thật, nên đây là bước THỬ, không phải giá đặt được.
export function tickAt(price: number, date: string, exchange: string | null | undefined, isIndex = false): number | null {
  if (!(price > 0) || !Number.isFinite(price)) return null;
  if (isIndex) return 0.01;
  const ex = String(exchange ?? "").toUpperCase();
  if (ex === "HNX" || ex === "UPCOM") return 100;
  if (ex !== "HOSE" && ex !== "HSX") return null;
  if (date < "2016-09-12") return price < 50_000 ? 100 : price < 100_000 ? 500 : 1000;
  return price < 10_000 ? 10 : price < 50_000 ? 50 : 100;
}
/** Lịch sử Gateway ghi giá cổ phiếu theo NGHÌN đồng, chỉ số theo điểm. */
export function historyTick(price: number, date: string, exchange: string | null | undefined, isIndex: boolean) {
  const t = tickAt(isIndex ? price : price * 1000, date, exchange, isIndex);
  return t == null ? null : isIndex ? t : t / 1000;
}
