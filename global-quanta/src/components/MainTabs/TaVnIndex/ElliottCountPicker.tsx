// EW-56 — chọn và GHIM cách đếm ngay trên biểu đồ. Bấm 1 / 2 / 3 = chỉ xem (mọi thẻ và lớp chart đổi theo). Ghim = giữ nguyên các điểm sóng đã chốt
//   cho tới khi giá phá mốc vô hiệu, lưu theo tài khoản; mỗi mã một ghim, ghim mới thay ghim cũ.
import { useCallback, useState } from "react";
import { Eye, EyeOff, Pin, PinOff } from "lucide-react";
import { setElliottPick, useElliottV4 } from "../../../hooks/useElliottV4";
import { authCall, useElliottMapUser, type UserMap } from "../../../hooks/useElliottMapUser";
import { MarketApiError } from "../../../services/marketDataClient";
import { snapOf, type PinSnap } from "../../../lib/quant-core/elliott/v52/pin";
import { useMarketFeatures } from "../../../hooks/useMarketFeatures";
import { tieNote, type OfficialCount } from "../../../lib/quant-core/elliott/v52/panel";
import type { WaveCount } from "../../../lib/quant-core/elliott/v5";

/** Ghi ghim kèm phiên bản gốc; thiết bị khác vừa lưu thì đọc lại rồi ghi lần nữa, giữ phương án chiếu của bản mới nhất. Lỗi thì báo, không im lặng. */
export async function writePin(ticker: string, base: UserMap | null | undefined, pin: { id: string; snap: PinSnap } | null): Promise<UserMap> {
  const url = `/api/market/elliott/map/library?symbol=${encodeURIComponent(ticker)}`;
  const put = (doc: UserMap | null | undefined) => authCall<UserMap>(url, { method: "PUT", body: JSON.stringify({ pins: pin ? [pin.id] : [], snap: pin?.snap ?? null, projections: doc?.projections ?? [], baseUpdatedAt: doc?.updatedAt ?? null }) });
  let r: UserMap | null;
  try { r = await put(base ?? await authCall<UserMap>(url)); } catch (e) {
    if (!(e instanceof MarketApiError) || e.status !== 409) throw e;
    r = await put(await authCall<UserMap>(url));
  }
  if (!r) throw new Error("phiên đăng nhập đã hết hạn");
  return r;
}

export function useElliottPin(ticker: string) {
  const user = useElliottMapUser(ticker), [busy, setBusy] = useState(false), [error, setError] = useState<{ ticker: string; text: string } | null>(null);
  const write = useCallback(async (c: WaveCount | null, asOf: string) => {
    setBusy(true); setError(null);
    try { await user.mutate(await writePin(ticker, user.data, c ? { id: c.id, snap: snapOf(c, asOf) } : null), false); setElliottPick(ticker, null); }
    catch (e) { setError({ ticker, text: `Chưa lưu được ghim: ${((e as Error).message || "máy chủ không phản hồi").replace(/\.+$/, "")}.` }); }
    setBusy(false);
  }, [ticker, user]);
  return { pinned: user.data?.pins?.[0] ?? null, hasPin: !!user.data?.pins?.length, busy, error: error?.ticker === ticker ? error.text : null, write };
}

/** Một câu về bản ghim: máy có còn đếm giống không, hay đã mất vì sao. */
export function pinNote(o: OfficialCount | null): string | null {
  const p = o?.pin;
  if (!p) return null;
  if (!p.ok) return `Ghim không còn hiệu lực: ${p.reason}. Đang hiện cách đếm hạng 1.`;
  if (p.same) return null;
  return p.by === "extend" ? "Máy nay đếm khác bản ghim. Các sóng đã chốt được giữ nguyên, sóng đang chạy chỉ kéo tới đỉnh đáy mới." : "Các sóng đã chốt giữ theo bản ghim; phần sau đó máy đếm tiếp.";
}

export default function ElliottCountPicker({ ticker, full = false, lines }: { ticker: string; /** Trong bảng: thêm câu giải thích. */ full?: boolean; /** EW-66: ẩn/hiện đường nối sóng; không truyền = không có nút. */ lines?: { on: boolean; toggle: () => void } }) {
  const { official, model } = useElliottV4(ticker, true), pin = useElliottPin(ticker), clear = useMarketFeatures().elliottClear;
  const ids = model?.cards.map((c) => c.countId).filter((x): x is string => !!x) ?? [];
  if (!official || !model || !ids.length) return null;
  // Thứ tự nút cố định theo hạng của máy, không theo cách đếm đang xem, để bấm qua lại không nhảy chỗ.
  const list = official.map.counts.filter((c) => c.rank != null || c.pinned).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)), cur = list.find((c) => c.id === ids[0]) ?? null;
  const name = (c: WaveCount) => (c.rank != null ? String(c.rank) : "ghim"), note = pinNote(official), isPinned = !!cur?.pinned;
  return (
    <div className="ew56-pick" data-testid={full ? "ew56-pick-panel" : "ew56-pick"}>
      <span className="ew56-row" role="group" aria-label="Chọn cách đếm sóng">
        <span className="ew56-label">Cách đếm</span>
        {list.map((c) => <button key={c.id} type="button" aria-pressed={c.id === cur?.id} data-testid={`ew56-count-${name(c)}`} title={`${c.rank != null ? `Hạng ${c.rank}` : "Bản ghim"}${c.pinned ? ", đang ghim" : ""}: ${c.title}, từ ${c.structure.start.time}`} onClick={() => setElliottPick(ticker, c.id)}>{name(c)}{c.pinned ? <Pin aria-hidden="true" /> : null}</button>)}
        {cur ? <button type="button" disabled={pin.busy} aria-pressed={isPinned} data-testid="ew56-pin" title={isPinned ? "Bỏ ghim: trở về cách đếm hạng 1 của máy" : "Ghim cách đếm đang xem: giữ nguyên các sóng đã chốt cho tới khi giá phá mốc vô hiệu"}
          onClick={() => void pin.write(isPinned ? null : cur, official.map.asOf)}>{isPinned ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}{isPinned ? "Bỏ ghim" : "Ghim"}</button> : null}
        {lines ? <button type="button" aria-pressed={lines.on} data-testid="ew66-lines" title={lines.on ? "Ẩn đường nối các đỉnh, đáy sóng (nhãn sóng vẫn giữ)" : "Hiện lại đường nối các đỉnh, đáy sóng"} onClick={lines.toggle}>{lines.on ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}Đường nối</button> : null}
      </span>
      {full && clear && tieNote(official.map.counts) ? <span className="ew56-note" data-testid="ew59-tie">{tieNote(official.map.counts)}</span> : null}
      {pin.error ? <span role="alert" className="ew56-note" data-testid="ew56-pin-error">{pin.error}</span> : null}
      {note && (full || !official.pin?.ok) ? <span role="status" className="ew56-note" data-testid="ew56-pin-note">{note}</span> : null}
    </div>
  );
}
