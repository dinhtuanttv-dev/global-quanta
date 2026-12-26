# T-238 · Lớp "Nền giá" riêng trên chart (phương án B)

Trạng thái (26/12): đã gộp #827, #830, #831, #832; cờ `FEATURE_MTF_BASE_MAP` (`mtfBaseMap`) mặc định TẮT trong mã, **đã bật trên production** ngày 26/12. Đợt rà T-239 (mục 10) ở PR riêng. Nhãn hiển thị: **MÔ TẢ · chưa kiểm định**.

Quy tắc suy ra từ MỘT ảnh mẫu (MRNA, khung Ngày) và đối chiếu với các số đọc được trên ảnh. Mã gốc của chỉ báo trong ảnh không công khai, nên không nói là trùng công thức. Không dùng tên hay logo của bên khác.

Thang mua 4 bước và "Của bạn" (T-258, cờ riêng, mặc định tắt): [thang-4-buoc.md](thang-4-buoc.md).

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
| Nền | Chỉ trong GĐ2/3. Pivot = đỉnh kể từ lần vượt gần nhất; dài ≥ 4 tuần; sâu ≤ 50%; nền **nông** (không nến nào có đáy dưới SMA50; chú giải ảnh: shallow = "short") ghi "(nông)", không tăng số thứ tự, dưới 5 tuần chỉ gọi "Pivot"; về GĐ1/4 đếm lại | như bên, đơn vị nến tuần |
| Đường cổ đáy W (gạch xanh ngọc) | Đáy ±20; đáy sau thấp hơn tối đa 6%; đỉnh giữa cao hơn ≥ 10%; chỉ vẽ khi đóng cửa đã vượt đỉnh giữa | không vẽ |
| Phá vỡ | Đóng cửa trên pivot | Đóng cửa cả tuần trên pivot |
| HV / LV | Khối lượng ≥ 1,4 × trung bình 50 phiên TRƯỚC nến phá vỡ (cùng cách với MTF v3) | trung bình 10 tuần trước |
| Mốc +20% / +30% | Tính từ pivot; chart chỉ vẽ mốc chưa chạm, bảng ghi mốc đã chạm | như bên |
| Cắt lỗ tham chiếu | Đáy nến − 0,5 × ATR14, chỉ nâng; đóng cửa dưới mức hôm trước thì tính một lần chạm và đặt lại; phiên chưa đóng không làm mức đổi. Hệ số chỉnh được | ATR 14 tuần |
| VCP | ≥ 2 nhịp và MỌI nhịp ≤ 0,8 × nhịp trước (như MTF v3); đảo chiều nhịp = 2 × ATR | như bên |
| Đáy W | Hai đáy liền nhau lệch ≤ 6%, cách ≥ 7 phiên, giữa hồi ≥ 10% | cách ≥ 2 tuần |
| RT | 5 phiên hẹp nhất trong nền | 3 tuần |
| LCP | GĐ2, SMA10 / EMA21 / SMA50 chụm ≤ 5%, giá trên cả ba | chiếu từ khung Ngày |
| Nền IPO | Cần sự kiện niêm yết sớm nhất của mã (`/api/corp-events/ticker/:t`) và nến từ ngày đó; thiếu thì không vẽ | như bên |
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

## 6. Kiểm thử (26/12, giờ Việt Nam)

| Kiểm | Kết quả |
|---|---|
| `npx tsc --noEmit` | 0 lỗi |
| `npm run build` | đạt; gói `index-*.js` 1.429 KB gzip (main trước đó 1.426) |
| `npx vitest run` | 4.452 đạt, 0 lỗi |
| `node scripts/ui-lint.mjs` | trong trần |

Không nhìn trước: 30.199 tiền tố của 162 chuỗi, 0 lệch. Bộ vẽ chung: 3.000 cảnh không dùng trường mới, 0 lời gọi canvas khác main. Khoảng trống bên phải đã chạy với lightweight-charts 5.2.1 thật trong happy-dom. Backend không đổi.

**Chưa làm:** xem trên trình duyệt thật. Bản xem trước Vercel không hiện lớp này vì cờ do Gateway quyết định.

## 7. Giới hạn đã biết

- Cờ tắt vẫn thêm khoảng 18 KB (gzip) vào gói tĩnh của tab Kỹ thuật và một lần đọc bộ nhớ trình duyệt.
- Kết quả kinh doanh không có dự báo cho mã VN nên không có dòng ước tính.
- Ảnh mẫu dùng trục log; chart của ứng dụng mặc định trục thường. Lớp không tự đổi (trục là lựa chọn chung), bảng có nút "Chuyển sang trục log".
- Cảnh báo: chỉ hai mức cố định (đóng cửa trên pivot, dưới cắt lỗ), cần đăng nhập. Chưa có cảnh báo HV, LCP, nền mới hay cắt lỗ tự dời: cần thêm ở Gateway.
- Có từ trước, ngoài phạm vi: `TaCommandCenterTab.tsx` gộp nến trực tiếp tối đa 60 giây một lần và không gộp bù, nên giá ATC có thể tới muộn.
- Mã chuyển HNX sang HOSE từ 28/12/2026: nến cũ hở 9–12% bị xét theo biên độ HOSE (câu cảnh báo có nói ngoại lệ này).

## 8. Rà ngược từ ảnh (26/12)

Bốn tác tử rà, hai tác tử phản biện, một tác tử chấm lại trên bản đã sửa. Kiểm kê 74 chi tiết đọc được từ hai ảnh: **khớp 64, lệch cố ý 6, thiếu 1, không thể biết 3**.

- Lệch cố ý: chữ tiếng Việt; phải bật lớp lần đầu; đường 200 màu trắng vì nền tối; thẻ tự dời để không đè nhau; không tự bật trục log; số "3,2" với đơn vị ở tiêu đề.
- Thiếu: dòng dự báo EPS (nguồn Việt Nam không có).
- Không thể biết: chữ bị che ở dòng "Cảnh báo"; máy chủ có sự kiện niêm yết cho mã nào; quy tắc chấm xanh / cam (năm quy tắc cùng khớp ảnh).

Ảnh xác định công thức tới đâu (quét tham số trên MRNA 18/12/2026):

| Quy tắc | Ảnh cho biết |
|---|---|
| SMA150, SMA200, SMA50, EMA21 | xác định chặt (EMA21 lệch 0,44 px, EMA20 và 22 gần gấp đôi) |
| Cắt lỗ 0,5 × ATR14 của nến 17/12 | hệ số xác định chặt; cách giữ mức thì không |
| Độ dốc giai đoạn | nhiều dạng: 21 tổ hợp cho đúng ngày |
| Nền ngắn nhất | 11 tới 22 nến |
| HV | ngưỡng 1,33 tới 1,86; bài đăng ghi 1,4 |
| Đỉnh / đáy quan trọng | 17 tới 20 nến mỗi bên |
| 52 tuần | 244 tới 253 nến |
| "short" | độ sâu %: không ngưỡng nào tách đúng; SMA50: tách đúng cả 5 nền, nhưng 302 / 1.064 biến thể cũng khớp |
| LCP | nhiều bộ đường khớp; với 10 / 21 / 50 thì ngưỡng phải ≥ 4,8% |
| Đường xanh ngọc | hợp nhất với đường cổ đáy W, chưa chứng minh |

Vì vậy chỉ nói được là khớp những gì ảnh cho thấy, không nói trùng công thức gốc.

## 9. Nhãn né nhau (26/12, sau khi xem trên web thật)

Khi lớp bật, scene mang cờ `keepClear`: mọi nhãn lớp phủ né hai thứ do nơi khác vẽ.

- Nhãn "Cao" / "Thấp" (`HighLowPrimitive`): thẻ Đỉnh / Đáy 52T dời thân lên hoặc xuống, mũi vẫn chỉ đúng giá. Số có nền mờ để vạch 52T không gạch ngang.
- Bảng kết quả và chip (HTML nằm trên canvas, báo vị trí qua `setLabelBlocks`): nhãn dời tới mép gần nhất, tối đa 40 px. Xa hơn, hoặc thẻ có mũi nằm dưới bảng (LCP cũ), thì bỏ.

Số "nhãn ẩn" ở chú giải không tính phần né bảng: chú giải dài thêm dòng sẽ đẩy bảng xuống, bảng lại đổi số nhãn, màn hình nháy.
Trên màn chạm, bảng đang gấp cao 26 px, vùng chạm vẫn 44 px. Lớp tắt: không né gì, vẽ như cũ.

## 10. Rà soát T-239 (26/12): 3 tác tử rà + 1 phản biện

Bố cục sau #830–#832 và đợt này: đủ chỗ thì thẻ mức giá nằm bên phải nến cuối (chart chừa tối đa 35% bề rộng); chữ giai đoạn sát đáy khung; chú giải, hàng chip, bảng kết quả xếp dọc; nhãn né chú giải (né nếu được), chip và bảng (vùng đặc) kể cả khi không có bảng kết quả (`BaseMapCover`); tắt lớp trả đúng lề phải cũ.

Đã sửa ở đợt này: mất nhãn pivot trên điện thoại; nhãn chui dưới dòng OHLC; vùng né cũ khi chip đổi chữ; VNINDEX / tắt lớp Kết quả không né chip; khung Tuần ghi ngày dữ liệu là thứ Hai; số lẻ giá trong bảng lệch chart; gợi ý chu kỳ đường TB.

Còn lại, chưa sửa:
- Cảnh báo "Đóng cửa trên pivot" dùng `>=` (bộ tính phá vỡ dùng `>`), cắt lỗ `<=` (bộ tính `<`); mã UPCoM bị kiểm từ 14:45 khi còn khớp tới 15:00. Dùng chung với cảnh báo khác, cần chủ dự án chốt và triển khai Gateway.
- Chế độ "Giai đoạn theo MTF v3" tính trên số nến đang tải (750): khoảng 219 phiên đầu chưa có giai đoạn, số nền có thể khác máy chủ (FPT: 0 so với 4).
- Cửa sổ 750 nến trượt làm vài nền cũ ở đầu cửa sổ đổi pivot hoặc số thứ tự theo thời gian.
- Sau giờ đóng, nến hôm nay có thể còn là giá trước ATC nếu không có bản tin mới (mục 7).
- Nhãn "Cao" có thể bị nút / bảng Kết quả che một phần; "+N nhãn ẩn" vẫn còn khi chật.
- Chưa xem lại trên trình duyệt: phát lại, khung trong ngày sau đợt này.
