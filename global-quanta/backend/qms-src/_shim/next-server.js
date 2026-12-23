// Giả lập tối thiểu next/server cho mã Project A chạy ngoài Next.js (Gateway/Railway). Chỉ có các phần mã đang dùng:
// NextResponse.json (45 chỗ) và `x instanceof NextResponse` (parseTickerQuarter...). Vì vậy NextResponse PHẢI là class và
// json()/redirect()/next() phải trả thể hiện của nó. Mọi thứ khác ném lỗi rõ ràng để không chạy sai âm thầm.
export class NextResponse extends Response {
  static json(body, init) { return Object.setPrototypeOf(Response.json(body, init), NextResponse.prototype); }
  static redirect(url, status = 307) { return Object.setPrototypeOf(Response.redirect(String(url), status), NextResponse.prototype); }
  static next() { return new NextResponse(null, { status: 200 }); }
}
export class NextRequest extends Request {}
export function after() { throw new Error("after() không có ngoài Next.js"); }
