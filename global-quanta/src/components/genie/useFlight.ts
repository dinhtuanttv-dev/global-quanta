// T-222 — điều phối đường bay cho đèn nổi (nhẹ, nằm trong gói chính; bộ vẽ ở stage/flightFx tải lười). Cờ tắt -> hook không làm gì.
// Một nguồn sự thật: phase. Bấm / phím G / Esc / nút X / dẫn đường đều quy về launch() hoặc land(); đang bay thì chỉ đổi chiều.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flightTier, type Tint } from "./core/flight";
import type { FlightDirector } from "./stage/flightFx";

export type FlightPhase = "landed" | "opening" | "open" | "closing";
/** Phần sân khấu cần biết. Không truyền (cờ tắt) -> GenieStage chạy y như cũ. */
export interface StageFlight {
  /** Người dùng đang muốn mở hay thu. */
  open: boolean;
  /** Đã mở hẳn: lúc này mới tải khói 3D và đưa con trỏ vào ô hỏi, để đường bay không giật. */
  settled: Promise<void>;
  attach: (el: HTMLElement | null) => void;
  /** Sân khấu tự khép (nút X, Esc, dẫn đường, 10 phút không dùng). */
  onReturning: () => void;
  /** Màu khói đang hiện trong bảng (xám khi mất dữ liệu): lúc thu về, Thần đèn tan ra đúng màu này. */
  onTint: (t: Tint) => void;
  /**
   * T-229 F5 (cờ genieFigure): bảng đăng ký nhận mức hạ cánh 0..1 (0 = Thần đèn còn ở đường bay, 1 = đã nhập vào nhân vật trong bảng).
   * Có người nghe thì đường bay hạ vào nhân vật thay cho đám mây hạt. null = huỷ đăng ký.
   */
  onLand?: (cb: ((k: number) => void) | null) => void;
}

const PREF = "gq:genie:prefs"; // cùng khoá với GenieStage: nút "Tắt hoạt ảnh"
const wantsStill = () => {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return true;
  try { return JSON.parse(localStorage.getItem(PREF) ?? "{}")?.still === true; } catch { return false; }
};
const loadFx = () => import("./stage/flightFx");
const deferred = () => { let resolve = () => {}; const promise = new Promise<void>((r) => { resolve = r; }); return { promise, resolve }; };

export function useFlight(on: boolean, lamp: { current: HTMLElement | null }, hue: number, onLanded: () => void) {
  const [phase, setPhase] = useState<FlightPhase>("landed");
  const want = useRef(false), el = useRef<HTMLElement | null>(null), dir = useRef<FlightDirector | null>(null), gate = useRef(deferred());
  const hueRef = useRef(hue), tint = useRef<Tint | null>(null); hueRef.current = hue; // chưa có màu của bảng -> màu lửa đèn (cùng công thức)
  const landedCb = useRef(onLanded); landedCb.current = onLanded;
  // F5: mức hạ cánh cho nhân vật trong bảng. Nhớ số gần nhất: bảng đăng ký muộn (vd. giảm chuyển động mở ngay) vẫn nhận đúng trạng thái.
  const landCb = useRef<((k: number) => void) | null>(null), landK = useRef(0);
  const report = useCallback((k: number) => { landK.current = k; landCb.current?.(k); }, []);

  const settle = useCallback(() => { setPhase("open"); gate.current.resolve(); report(1); }, [report]);
  const rest = useCallback(() => { report(0); want.current = false; tint.current = null; dir.current?.dispose(); dir.current = null; setPhase("landed"); landedCb.current(); }, [report]);

  const launch = useCallback(() => {
    if (!on || want.current) return;
    want.current = true;
    if (dir.current) { setPhase("opening"); dir.current.play(1); return; } // đang thu về: quay lại từ chỗ đang bay
    gate.current = deferred(); landK.current = 0;
    const tier = flightTier(navigator as never, wantsStill());
    if (tier === "off") { settle(); return; }
    setPhase("opening");
    const plain = () => { if (el.current) el.current.style.visibility = ""; if (want.current) settle(); };
    loadFx().then((m) => {
      if (!want.current || dir.current) return;
      dir.current = new m.FlightDirector({ lamp: () => lamp.current, tint: () => tint.current ?? { hue: hueRef.current, grey: false }, tier, onSettled: settle, onLanded: rest,
        figure: () => landCb.current != null, land: report });
      dir.current.setStage(el.current); dir.current.play(1);
    }).catch(plain); // tải lỗi -> mở bảng ngay như cũ
  }, [on, lamp, settle, rest, report]);

  const land = useCallback(() => {
    if (!want.current) return;
    want.current = false;
    if (!dir.current || wantsStill()) { rest(); return; }
    setPhase("closing"); dir.current.play(-1);
  }, [rest]);

  const attach = useCallback((node: HTMLElement | null) => {
    el.current = node;
    if (dir.current) dir.current.setStage(node);
    else if (node && want.current && flightTier(navigator as never, wantsStill()) !== "off") node.style.visibility = "hidden"; // chờ bộ vẽ, tránh chớp bảng
  }, []);

  const onTint = useCallback((t: Tint) => { tint.current = t; }, []);
  const onLand = useCallback((cb: ((k: number) => void) | null) => { landCb.current = cb; cb?.(landK.current); }, []);
  useEffect(() => () => { dir.current?.dispose(); dir.current = null; }, []);
  const open = phase === "opening" || phase === "open";
  const settled = gate.current.promise;
  const stage = useMemo<StageFlight>(() => ({ open, settled, attach, onReturning: land, onTint, onLand }), [open, settled, attach, land, onTint, onLand]);
  const toggle = useCallback(() => (want.current ? land() : launch()), [land, launch]);
  return { phase, open, stage, launch, land, toggle, rest, warm: loadFx };
}
