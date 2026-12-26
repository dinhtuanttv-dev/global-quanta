// T-247 — CHẠM KHI ĐANG VẼ (hàm thuần, không DOM): ngón đầu không đặt điểm ngay mà chờ nhấc lên; ngón thứ hai chạm xuống = đang chụm để
// phóng to -> huỷ cả cử chỉ. Trước đây mỗi ngón chạm là một điểm nên chụm hai ngón với công cụ Tia tạo ra một tia.
// Chuột và bút: đặt điểm ngay như cũ.
export interface GatePointer { pointerId: number; pointerType: string; clientX: number; clientY: number }
/** Ngón tay dời quá chừng này (px) thì là vuốt, không phải chạm. */
export const TAP_SLOP = 10;

export class TouchGate {
  private down = new Map<number, { x: number; y: number; moved: boolean }>();
  /** Đang có cử chỉ nhiều ngón: mọi ngón phải nhấc hết mới nhận chạm mới. */
  private multi = false;

  /** Ngón / chuột ấn xuống. "now" = xử lý ngay (chuột, bút); "wait" = chờ nhấc ngón; "multi" = nhiều ngón, bỏ cử chỉ. */
  press(e: GatePointer): "now" | "wait" | "multi" {
    if (e.pointerType !== "touch") return "now";
    this.down.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: false });
    if (this.down.size > 1) this.multi = true;
    return this.multi ? "multi" : "wait";
  }
  move(e: GatePointer): void {
    const d = this.down.get(e.pointerId);
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_SLOP) d.moved = true;
  }
  /** Nhấc ngón: true = đúng một cú chạm (một ngón, không vuốt). */
  release(e: GatePointer): boolean {
    this.move(e);
    const d = this.down.get(e.pointerId);
    if (!d) return false;
    this.down.delete(e.pointerId);
    const tap = !this.multi && !d.moved;
    if (!this.down.size) this.multi = false;
    return tap;
  }
  /** Trình duyệt giành cử chỉ (cuộn trang) hoặc mất con trỏ. */
  cancel(pointerId: number): void {
    this.down.delete(pointerId);
    if (!this.down.size) this.multi = false;
  }
  get multiTouch(): boolean { return this.multi; }
}
