# VOL-SMART (T-330): chỉ báo "Khối lượng thông minh" — thiết kế viết mã

Người dùng giao 02/01/2027: hiện tất cả ý (B, E, A, K, L, M) TRONG khung khối lượng, **không vẽ lên chart giá**. Sau công tắc `FEATURE_TA_VOLUME_SMART` (mặc định tắt; tắt thì y như main). Lớp chỉ báo mới `volSmart` trong nhóm "Khối lượng & dòng tiền"; chỉ khung Ngày. Mô tả, chưa kiểm định: không chữ mua/bán, không điểm số.

## Phần tính (thuần, `src/lib/ta-command-center/volumeSmart/compute.ts`)
Đầu vào: `bars: OhlcvBar[]` (ngày, điều chỉnh, tăng dần; kiểu trong `../types`), `ctx?: VolumeContext` (dưới), `opts?: { forming?: boolean }` (nến cuối chưa đóng). Mọi giá trị tại i chỉ dùng bars[0..i] (không nhìn trước); nền thống kê chỉ dùng các nến TRƯỚC i.

```ts
export interface ContextDay { date: string; dealRatio: number; locked: "CEIL" | "FLOOR" | null; marketVolume: number | null } // dealRatio = KL thoả thuận / KL khớp (danh nghĩa)
export interface VolumePace { date: string; ratio: number; median: number; traded: number; asOfTime: string; sessions: number }
export interface VolumeContext { days: ContextDay[]; pace: VolumePace | null }

export interface VsBar {
  date: string; volume: number;
  usual: number | null;   // exp(trung vị ln V của 60 nến trước, bỏ nến khoá và V<=0); cần >= 40 giá trị
  z: number | null;       // (ln V - trung vị) / (1.4826*MAD); MAD=0 → null
  level: "NONE" | "HIGH" | "EXTREME"; // z>=2 HIGH, z>=4 EXTREME; nến khoá → NONE
  dry: boolean;           // z<=-1.5, không khoá
  deal: number;           // volume * dealRatio (0 nếu không có)
  locked: "CEIL" | "FLOOR" | null;
  tide: number | null;    // usual * marketVolume_i / trung vị marketVolume 60 nến trước (>=40 giá trị)
}
export interface VsBox { kind: "STALL" | "THIN"; from: number; to: number; /** chỉ số nến đầu/cuối của cửa sổ (gộp cửa sổ chồng nhau cùng loại) */ lo: number; hi: number; /** giá thấp/cao nhất cửa sổ, CỐ ĐỊNH */ state: "OPEN" | "UP" | "DOWN" | "EXPIRED"; endedAt: number | null }
export interface VsRetest { anchor: number; at: number; side: "HIGH" | "LOW"; ratio: number } // ratio = RVOL(at)/RVOL(anchor), RVOL = V/usual của chính nến đó
export interface VsResult { bars: VsBar[]; boxes: VsBox[]; retest: VsRetest | null; pace: (VolumePace & { expectedDay: number | null }) | null; status: { code: "LOCKED" | "RETEST" | "STALL" | "THIN" | "EXTREME" | "HIGH" | "NONE" | "NODATA"; text: string } }
export function computeVolumeSmart(bars, ctx?, opts?): VsResult
```
Luật K (hộp): với mỗi nến cuối t và w ∈ {1,2,3}; ATR20 tính tới t−w. STALL: trung bình z cửa sổ >= 1, |C_t − C_{t−w}| / (ATR·√w) <= 0.5, và (max H − min L) cửa sổ <= trung vị biên cùng độ dài của 60 nến trước. THIN: trung bình z <= −0.5 và tỷ số giá >= 1.2. Không xét cửa sổ có nến khoá. Hộp cùng loại chồng/liền nhau thì gộp, mép lo/hi giữ theo cửa sổ ĐẦU TIÊN. STALL đóng khi close > hi (UP) hoặc < lo (DOWN) sau `to`; quá 10 nến → EXPIRED. THIN không cần phân xử: state "OPEN" tối đa 5 nến rồi EXPIRED. Nến chưa đóng (forming) không mở hộp.
Luật L: đỉnh/đáy swing 5 nến mỗi bên (chỉ dùng từ nến xác nhận thứ 5). Lần chạm ĐẦU sau xác nhận: đỉnh: High >= swingHigh − 0.5*ATR20; đáy: Low <= swingLow + 0.5*ATR20. Trả `retest` của lần chạm gần nhất trong 5 nến cuối, null nếu không có.
status.text tiếng Việt, ngắn, trung tính, theo thứ tự ưu tiên LOCKED (nến cuối khoá: "Phiên khoá trần: không đọc khối lượng"), RETEST ("Thử lại đỉnh cũ: mức đột biến bằng 59% lần đầu"), STALL (hộp OPEN: "Khối lượng lớn, giá đứng: chưa ngã ngũ"), THIN ("Giá đi, khối lượng cạn"), EXTREME ("Khối lượng cực lớn so với nền"), HIGH, NONE ("Không có gì đáng chú ý"), NODATA (chưa đủ 40 nến).

## Gateway (`GET /api/market/volume-context?ticker=FPT`)
Cờ tắt → 404. Trả `VolumeContext`: `days` theo phiên có trong `market_daily` (tối đa 300): dealRatio, locked (high==low==ceiling → CEIL; ==floor → FLOOR), marketVolume = tổng KL khớp mọi cổ phiếu cả ba sàn TRỪ mã đang xem (không đổi khi mã chuyển sàn). `pace` = mẫu RVOL cùng phút trong phiên nếu có (dùng hàm sẵn trong `scanner/intradayService.js`), không thì null. Thiếu dữ liệu → mảng rỗng, không lỗi.

## Vẽ (chỉ trong khung KL)
Cột xám; phần vượt `usual` tô xanh lơ (đậm hơn khi EXTREME); thoả thuận là khung rỗng chồng trên; khoá trần/sàn có chấm trắng; vạch trắng mực triều; K là hộp ôm các cột (viền liền STALL, viền đứt THIN) kèm nhãn; L là khung rỗng bằng mức tương đương lần đầu trên cột hiện tại + tỷ lệ %; E trên nến đang chạy: khung đứt = mức thường cả ngày, vạch = mức thường tới giờ này. Một dòng trạng thái + số liệu nến đang trỏ nằm ở chú giải khung KL.

## Giới hạn đã biết (02/01/2027)
- Nến cũ hơn 300 phiên không có dữ liệu khoá trần / sàn và thoả thuận (bối cảnh Gateway chỉ tới đó).
- Thoả thuận quy đổi bằng tỷ lệ danh nghĩa × khối lượng khớp điều chỉnh. Đã kiểm MSN, SSI 04/12/2026: khối lượng chart bằng đúng khối lượng khớp.
- Nhịp cùng giờ (E) và nến khoá chưa được thử bằng dữ liệu thật trên giao diện.
- Một nến nền bình thường ngay sau nến đột biến vẫn có thể thuộc cửa sổ "chưa ngã ngũ".
- Mọi ngưỡng (z 2 / 4, hộp 0,5 và 1,2 ATR, chạm 0,5 ATR) là TẠM, chưa kiểm định và không được chỉnh bằng dữ liệu từ 2025.
