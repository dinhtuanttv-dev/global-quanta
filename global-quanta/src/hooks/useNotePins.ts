// SN-PIN (FEATURE_SN_PIN) — mô hình Smart Note đã ghim theo TÀI KHOẢN: lưu ngay trên máy (khoá theo tài khoản, dùng được khi offline),
// đã đăng nhập thì đồng bộ Gateway /api/market/note-pins có phiên bản máy chủ. 409 (thiết bị khác vừa lưu) -> lấy bản máy chủ, áp lại các
// thao tác chưa đồng bộ của máy này (thao tác cuối mỗi mã thắng) rồi lưu lại — không mất ghim của thiết bị nào. Cờ tắt: không đọc / không gọi.
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchMarketJson, isMarketGatewayEnabled, MarketApiError } from "../services/marketDataClient";
import { getAccessToken } from "../services/api";
import { readScoped, userScope, writeScoped } from "../lib/ta-command-center/userScope";
import { applyOps, pinOf, pushOp, sanitizePins, type NotePin, type NotePins, type PinOp } from "../lib/ta-command-center/patternNotes/notePins";
import type { NoteModel } from "./usePatternNotes";

const KEY = "gq.ta.notePins.v1";
const PATH = "/api/market/note-pins";
interface Saved { pins: NotePins; updatedAt: string | null; ops: PinOp[] }
const EMPTY: Saved = { pins: {}, updatedAt: null, ops: [] };

function readLocal(scope: string): Saved {
  try {
    const raw = JSON.parse(readScoped(KEY, scope) ?? "null") as { pins?: unknown; updatedAt?: string | null; ops?: unknown } | null;
    if (!raw) return EMPTY;
    const ops = (Array.isArray(raw.ops) ? raw.ops : []).flatMap((o) => {
      const sym = typeof o?.sym === "string" ? o.sym.toUpperCase() : "";
      if (!sym) return [];
      const pin = o.pin == null ? null : sanitizePins({ [sym]: o.pin })[sym] ?? undefined;
      return pin === undefined ? [] : [{ sym, pin }];
    });
    return { pins: sanitizePins(raw.pins), updatedAt: raw.updatedAt ?? null, ops };
  } catch { return EMPTY; }
}
const token = async () => (isMarketGatewayEnabled() ? getAccessToken().catch(() => null) : null);

export function useNotePins(enabled: boolean) {
  // M4: đăng nhập / đăng xuất giữa phiên -> phạm vi đổi theo, không giữ tài khoản lúc mở trang.
  const current = typeof window === "undefined" ? "guest" : userScope();
  const scope = useRef(current);
  scope.current = current;
  const [saved, setSaved] = useState<Saved>(() => (enabled ? readLocal(scope.current) : EMPTY));
  const ref = useRef(saved); ref.current = saved;
  const busy = useRef(false);

  const persist = (s: Saved) => { ref.current = s; setSaved(s); writeScoped(KEY, JSON.stringify(s), scope.current); };

  // Đẩy tuần tự (một lượt chạy một lúc): thành công mà còn thao tác mới phát sinh -> đẩy tiếp; 409 -> gộp vào bản máy chủ rồi thử lại. Tối đa 3 lượt.
  const push = useCallback(async (): Promise<void> => {
    if (busy.current) return; // lượt đang chạy sẽ thấy thao tác mới ở vòng sau
    busy.current = true;
    try {
      for (let i = 0; i < 3; i++) {
        const tk = await token();
        if (!tk) return;
        const sent = ref.current;
        if (!sent.ops.length) return;
        try {
          const r = await fetchMarketJson<{ updatedAt: string }>(PATH, {}, {
            method: "PUT", body: JSON.stringify({ pins: sent.pins, baseUpdatedAt: sent.updatedAt }), headers: { authorization: `Bearer ${tk}`, "content-type": "application/json" },
          });
          persist({ ...ref.current, updatedAt: r.updatedAt, ops: ref.current.ops.filter((o) => !sent.ops.includes(o)) });
        } catch (e) {
          if (!(e instanceof MarketApiError && e.status === 409)) return; // mất mạng: giữ thao tác, lần sau đẩy
          const cur = e.body.current as { pins?: unknown; updatedAt?: string | null } | undefined;
          persist({ pins: applyOps(sanitizePins(cur?.pins), ref.current.ops), updatedAt: cur?.updatedAt ?? null, ops: ref.current.ops });
        }
      }
    } finally { busy.current = false; }
  }, []);

  // Nạp bản đám mây một lần (cờ bật): có thao tác chưa đồng bộ -> áp lên bản đám mây rồi đẩy; không -> dùng bản đám mây.
  useEffect(() => {
    if (!enabled) return;
    persist(readLocal(scope.current));
    let off = false;
    (async () => {
      const tk = await token();
      if (!tk) return;
      const r = await fetchMarketJson<{ pins: unknown; updatedAt: string | null }>(PATH, {}, { headers: { authorization: `Bearer ${tk}` } }).catch(() => null);
      if (off || !r) return;
      const cloud = sanitizePins(r.pins);
      if (ref.current.ops.length) { persist({ pins: applyOps(cloud, ref.current.ops), updatedAt: r.updatedAt ?? null, ops: ref.current.ops }); void push(); }
      else persist({ pins: cloud, updatedAt: r.updatedAt ?? null, ops: [] });
    })();
    return () => { off = true; };
  }, [enabled, push, current]);

  const set = useCallback((sym: string, pin: NotePin | null) => {
    const op: PinOp = { sym: sym.toUpperCase(), pin };
    persist({ ...ref.current, pins: applyOps(ref.current.pins, [op]), ops: pushOp(ref.current.ops, op) });
    void push();
  }, [push]);

  const pin = useCallback((sym: string, m: NoteModel) => set(sym, pinOf(m)), [set]);
  const unpin = useCallback((sym: string) => set(sym, null), [set]);
  const pinFor = useCallback((sym: string | null | undefined): NotePin | null => (enabled && sym ? saved.pins[sym.toUpperCase()] ?? null : null), [enabled, saved]);

  const patch = useCallback((sym: string, fields: Partial<NotePin>) => {
    const prev = ref.current.pins[sym.toUpperCase()];
    if (!prev) return;
    const next = { ...prev, ...fields };
    for (const k of Object.keys(next) as (keyof NotePin)[]) if (next[k] === undefined) delete next[k];
    set(sym, next);
  }, [set]);

  return { pinFor, pin, unpin, patch };
}
