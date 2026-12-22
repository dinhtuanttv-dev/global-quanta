// SN5-D: chuỗi nến THẬT cố định (ta-series Gateway, tới 15/12/2026, 420 phiên đã đóng) cho kiểm thử "bảng Hợp lưu = chart".
import raw from "./convergenceFixtures.json";
import type { OhlcvBar } from "../types";

type Row = [string, number, number, number, number, number];
const bars = (t: keyof typeof raw): OhlcvBar[] => (raw[t] as Row[]).map(([date, open, high, low, close, volume]) => ({ date, open, high, low, close, volume }));
export const BENCH = bars("VNINDEX");
/** HCM, VJC: phía mua (spring); VCI: phía bán (decline) — theo lần quét Gateway 15/12/2026. */
export const CONV_CASES = { HCM: { bars: bars("HCM"), buy: true }, VCI: { bars: bars("VCI"), buy: false }, VJC: { bars: bars("VJC"), buy: true } } as const;
