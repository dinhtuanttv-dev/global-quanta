// VOL-SMART (T-330): phần dữ liệu khối lượng mà nến ngày không có (thoả thuận, khoá trần / sàn, KL toàn sàn, nhịp cùng giờ) —
// Gateway GET /api/market/volume-context. Lỗi / 404 -> null: chỉ báo vẫn chạy bằng nến, bỏ các phần đó.
import useSWR from "swr";
import { isMarketGatewayEnabled, marketUrl } from "../services/marketDataClient";
import type { VolumeContext } from "../lib/ta-command-center/volumeSmart/compute";

const pos = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v > 0;
const isDay = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Đọc phản hồi (không tin dữ liệu): dòng sai dạng bị bỏ. */
export function parseVolumeContext(body: unknown): VolumeContext {
  const b = body as { days?: unknown; pace?: Record<string, unknown> | null } | null;
  if (!b || !Array.isArray(b.days)) throw new Error("Dữ liệu khối lượng không hợp lệ.");
  const days = (b.days as Record<string, unknown>[]).filter((d) => d && isDay(d.date)).map((d) => ({
    date: d.date as string,
    dealRatio: pos(d.dealRatio) ? (d.dealRatio as number) : 0,
    locked: (d.locked === "CEIL" || d.locked === "FLOOR" ? d.locked : null) as "CEIL" | "FLOOR" | null,
    marketVolume: pos(d.marketVolume) ? (d.marketVolume as number) : null,
  }));
  const p = b.pace;
  const pace = p && isDay(p.date) && pos(p.ratio) && pos(p.median) && pos(p.traded)
    ? { date: p.date as string, ratio: p.ratio as number, median: p.median as number, traded: p.traded as number, asOfTime: String(p.asOfTime ?? ""), sessions: Number(p.sessions) || 0 }
    : null;
  return { days, pace };
}

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`API lỗi ${res.status}`);
  return parseVolumeContext(await res.json());
};

export function useVolumeContext(ticker: string | null, enabled: boolean): VolumeContext | null {
  const url = ticker && enabled && isMarketGatewayEnabled() ? marketUrl("/api/market/volume-context", { ticker }) : null;
  const { data } = useSWR<VolumeContext>(url, fetcher, { revalidateOnFocus: false, shouldRetryOnError: false, refreshInterval: 60_000, dedupingInterval: 10_000 });
  return url ? data ?? null : null;
}
