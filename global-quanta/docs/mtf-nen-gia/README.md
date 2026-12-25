# T-238 · Lớp "Nền giá" riêng trên chart (phương án B)

Trạng thái: **PR nháp, chưa gộp**. Cờ `FEATURE_MTF_BASE_MAP` (`mtfBaseMap`), mặc định TẮT. Nhãn hiển thị: **MÔ TẢ · chưa kiểm định**.

Quy tắc suy ra từ MỘT ảnh mẫu (MRNA, khung Ngày) và đối chiếu với các số đọc được trên ảnh. Mã gốc của chỉ báo trong ảnh không công khai, nên không nói là trùng công thức. Không dùng tên hay logo của bên khác.

## 1. Luồng dữ liệu

```
/api/market/ta-series (750 nến D đã điều chỉnh, đã có sẵn trên chart)
  -> buildBaseMaps(bars) = { D, W }     src/lib/quant-core/base-map (thuần hàm, không DOM); giai đoạn theo MA150, đổi được sang MTF v3
  -> baseMapSceneItems / OverlayLines / PriceLevels   chart/baseMapScene.ts
  -> structureBesideBaseMap             chart/baseMapBeside.ts, chỉ khi Cấu trúc MTF cũng bật
  -> TVChartManager.setScene / setOverlayLines / setPriceLevels
```

0 route mới, không đổi Gateway ngoài một dòng đăng ký cờ. Thẻ kết quả kinh doanh dùng `useKqkdTicker` đã có, chỉ gọi khi lớp này đang bật.

## 2. Tệp

| Phần | Tệp |
|---|---|
| Bộ tính | `src/lib/quant-core/base-map/` (`engine`, `weekly`, `frames`, `clean`, `config`, `params`, `earnings`, `types`) |
| Lớp vẽ | `src/lib/ta-command-center/chart/baseMapScene.ts`; `baseMapBeside.ts` khi bật cùng Cấu trúc MTF |
| Hook | `src/hooks/useBaseMap.ts`, `src/components/MainTabs/TaVnIndex/baseMap/useBaseMapLayer.tsx` |
| Giao diện | `src/components/MainTabs/TaVnIndex/baseMap/` (`BaseMapPanel`, `BaseMapLayerChips`, `BaseMapEarnings`, `baseMapPrefs`, `baseMap.css`) |
| Kết quả kinh doanh | `src/lib/kqkd-base-map/earningsFromKqkd.ts` |
| Lớp và tab | `LayerManager.ts`, `LayerToggleBar.tsx`, `workspace/{LayerMenu,IndicatorPicker}.tsx`, `workspace/workspaceModel.ts` |
| Bộ vẽ chung | `chart/scene.ts`, `chart/OverlayPrimitive.ts` (`strip`: dải màu thu thành vạch ở đáy) |
| Nối dây | `TVChartPanel.tsx`, `TVChartManager.ts` (`lineVisible` tuỳ chọn), `useMarketFeatures.ts`, `backend/src/market/featureFlags.js` |

## 3. Quy tắc (ngưỡng ở `config.ts`)

| Mục | Khung Ngày | Khung Tuần (quy đổi, chưa có mẫu đối chiếu) |
|---|---|---|
| Giai đoạn | SMA150 như ảnh mẫu (chọn được MTF v3): dốc 20 phiên > +0,5% và giá trên MA là GĐ2; dốc < −2% và giá dưới MA là GĐ4; vùng giữa là GĐ3 (sau khi đã tăng) hoặc GĐ1 | SMA30 tuần, dốc 4 tuần |
| Nền | Chỉ trong GĐ2/3. Pivot = đỉnh kể từ lần vượt gần nhất; dài ≥ 4 tuần; sâu ≤ 50%; dưới 6 tuần ghi "(ngắn)" và không tăng số thứ tự; về GĐ1/4 đếm lại | như bên, đơn vị nến tuần |
| Phá vỡ | Đóng cửa trên pivot | Đóng cửa cả tuần trên pivot |
| HV / LV | Khối lượng ≥ 1,4 × trung bình 50 phiên TRƯỚC nến phá vỡ (cùng cách với MTF v3) | trung bình 10 tuần trước |
| Mốc +20% / +30% | Tính từ pivot, ghi ngày giá chạm | như bên |
| Cắt lỗ tham chiếu | Đáy nến − 0,5 × ATR14, chỉ nâng; đóng cửa dưới mức hôm trước thì tính một lần chạm và đặt lại. Hệ số chỉnh được | ATR 14 tuần |
| VCP | ≥ 2 nhịp và MỌI nhịp ≤ 0,8 × nhịp trước (như MTF v3); đảo chiều nhịp = 2 × ATR | như bên |
| Đáy W | Hai đáy liền nhau lệch ≤ 6%, cách ≥ 7 phiên, giữa hồi ≥ 10% | cách ≥ 2 tuần |
| RT | 5 phiên hẹp nhất trong nền | 3 tuần |
| LCP | GĐ2, SMA10 / EMA21 / SMA50 chụm ≤ 4%, giá trên cả ba | chiếu từ khung Ngày |
| Nền IPO | Cần ngày niêm yết. Hiện trình duyệt không có dữ liệu này nên lớp không vẽ | như bên |
| Đỉnh / đáy quan trọng | Cực trị ± 20 phiên, chỉ biết sau 20 phiên | ± 4 tuần |
| 52 tuần | 252 phiên | 52 tuần |

Khung Tháng chiếu nền từ khung Tuần. Trong ngày chỉ vẽ mức giá từ khung Ngày đã đóng.

## 4. Bật cùng Cấu trúc MTF

Hai lớp tính giai đoạn và pivot theo quy tắc khác nhau nên có thể lệch. Cách phân biệt:

| Phần | Nền giá | Cấu trúc MTF |
|---|---|---|
| Giai đoạn | nền màu toàn khung, nhãn "GĐ2 nền giá" | vạch 7 px ở đáy khung giá, nhãn "MTF · GĐ2 tăng" |
| Pivot, cắt lỗ | "Pivot nền giá", "Cắt lỗ nền giá" | "MTF · Pivot", "MTF · Cắt lỗ" |
| Mức khác | tên riêng, không có chữ MTF | mọi nhãn có tiền tố "MTF" |
| Hai mức lệch ≤ 0,3% | vẽ một đường, nhãn ghi "= pivot MTF", "= đáy bảo vệ MTF" | không vẽ lại |

Chỉ một lớp bật thì mỗi lớp vẽ y như khi đứng riêng. Phát lại dùng chung một thanh kéo.

Đo trên hai mã mẫu: tỉ lệ cùng nhãn giai đoạn là 92% ở MRNA (415/450 phiên), 80% ở FPT (499/627 phiên); danh sách nền không đổi khi dùng giai đoạn của MTF v3. Hai mã chưa đủ để kết luận chung.

## 5. Bằng chứng về tín hiệu

Lớp này không phải khuyến nghị. Kiểm định đã có của MTF v3: H3 (phá vỡ nền trong GĐ2) ngoài mẫu **−2,80%** [−5,31; −0,46], n = 76, KHÔNG ĐẠT. H1–H6 đều không đạt. Muốn dùng làm tín hiệu phải kiểm định riêng.

## 6. Kiểm thử (25/12, so với main `1f70876` trong cùng môi trường)

| Kiểm | Nhánh này | main |
|---|---|---|
| `npx tsc --noEmit` | 0 lỗi | |
| `npx vite build` | đạt | đạt |
| `npx vitest run`, múi giờ Việt Nam | 4.416 đạt, 1 quá giờ (`world-contract.test.ts`, giới hạn 5 giây) | tệp đó chạy riêng 4,3 giây |
| `node --test` (backend) | 2.141 đạt, 0 lỗi, 8 bị huỷ | 2.140 đạt, 0 lỗi, cùng 8 bị huỷ |
| `node scripts/ui-lint.mjs` | trong trần | |
| Gói `index-*.js` (gzip) | 1.426 KB | 1.408 KB |

`world-contract.test.ts` chạy riêng thì đạt ở cả hai nhánh (4,2 và 4,3 giây), nên lần quá giờ là do máy chậm khi chạy cả bộ. Chạy ở múi giờ UTC có thêm 2 lỗi `EliteHlBoard.board-fingerprint.test.tsx` vì tệp nền ghi giờ Việt Nam; main cũng vậy.

Riêng phần mới: không nhìn trước (chạy trên tiền tố, 460 chuỗi ngẫu nhiên, không lệch); tính và dựng hình khoảng 7 ms với 750 nến, 13 ms với 1.300 nến.

**Chưa làm:** xem trên trình duyệt thật. Bản xem trước Vercel không hiện lớp này vì cờ do Gateway quyết định.

## 7. Giới hạn đã biết

- Cờ tắt vẫn thêm khoảng 18 KB (gzip) vào gói tĩnh của tab Kỹ thuật và một lần đọc bộ nhớ trình duyệt.
- Kết quả kinh doanh không có dự báo cho mã VN nên không có dòng ước tính.
- Nhãn dải giai đoạn mất khi điểm đầu dải nằm ngoài khung nhìn.
- Ảnh mẫu dùng trục log; chart của ứng dụng mặc định trục thường (đã có nút đổi).
