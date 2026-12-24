# Thần đèn nhân vật — số đo F6 (T-229)

Ngày đo: 24/12/2026. Bản dựng cục bộ của main sau F5 (#789) cộng hai sửa của F6. Gateway production thật, chỉ đọc.
Cờ `genieFigure` chỉ được bật hay tắt trong trình duyệt kiểm thử (sửa phản hồi `/api/market/features`). Không đặt biến nào trên Gateway.

## Môi trường

- Chromium headless (Playwright 1243), WebGL chạy bằng phần mềm SwiftShader, trên một máy Windows cá nhân.
- **Không đại diện cho máy thật.** GPU giả lập nên khung hình thấp ngay cả khi cờ tắt.
  Bảng dưới chỉ dùng để **so cờ bật với cờ tắt** trên cùng máy. Không dùng làm số tuyệt đối.
- Bậc máy giả lập bằng `navigator.deviceMemory` / `hardwareConcurrency` và khổ màn hình (`pickQuality`).
- Mỗi cấu hình đo hai lượt, mỗi lượt 5 giây, sau khi bảng đã mở hẳn 3 giây (qua lượt dò hạ bậc 2,5 s).
- CPU luồng chính lấy từ CDP `Performance.getMetrics` (TaskDuration / giây).
- Chưa đo trên Safari: máy không có WebKit của Playwright và không cài thêm.
- Chưa đo trên máy thật.

## Khung hình

| Bậc máy | Cờ genieFigure | Khung/giây (lượt 1 / 2) | CPU luồng chính |
|---|---|---|---|
| Cao (8 GB, 8 nhân, 1440×900) | chưa mở bảng | 51 / 59,8 | 16–26% |
| Cao | tắt | 5,3 / 5,5 | 3% |
| Cao | bật | 5,1 / 5,1 | 4–5% |
| Trung bình (4 GB, 4 nhân, 1440×900) | chưa mở bảng | 59 / 59,8 | 12–16% |
| Trung bình | tắt | 7,0 / 6,2 | 3% |
| Trung bình | bật | 7,1 / 6,2 | 4% |
| Thấp (điện thoại 390×844, ×3) | chưa mở bảng | 56,4 / 55,8 | 27–29% |
| Thấp | tắt | 16,3 / 18,2 | 9–10% |
| Thấp | bật | 15,6 / 16,1 | 8–9% |

Đọc kết quả:
- Mở bảng thì khung hình tụt mạnh **cả khi cờ tắt**, trong khi CPU luồng chính chỉ 3–10%. Vậy nút thắt là khói WebGL vẽ bằng GPU giả lập, đã có từ trước T-229.
- Máy tính: cờ bật và tắt ngang nhau.
- Điện thoại: lần đo đầu, cờ bật thấp hơn khoảng 20% (14,1 / 14,4 so với 16,9 / 18,3).
  F6 bỏ lớp góc tối (tô gradient phủ cả cảnh mỗi khung) ở bậc thấp. Sau đó còn thấp hơn khoảng 4–12% (bảng trên).

## Kiểm khác

| Kiểm | Kết quả |
|---|---|
| Giảm chuyển động (`reducedMotion: reduce`) | Có nhân vật, 0 lỗi trang. So hai ảnh cách 1,5 s, vùng nhân vật đổi 535 / 39 195 điểm ảnh (1,4%). Cờ tắt thì vùng đó đổi 18%, do đám mây hạt vẫn trôi chậm, như trên main. Phần đổi còn lại khi cờ bật là khói và tia sẵn có quanh đèn. |
| Mất GPU (`WEBGL_lose_context`) | Cảnh về 2D (`data-renderer=2d`), nhân vật vẫn vẽ, 0 lỗi trang |
| Lỗi trang, mọi cấu hình trên | 0 |

## Sửa trong F6

1. Giảm chuyển động: nhân vật dùng một mốc thời gian cố định, nên không có chuyển động tự chạy. Đuôi khói, lửa tóc, chớp mắt, đốm, sao, tia và "z" đều đứng yên. Nhân vật vẫn đổi dáng theo trạng thái và nhìn theo con trỏ. Test: hai khung cách 3 s vẽ y hệt nhau; test này lỗi trên main.
2. Bậc thấp bỏ góc tối của giọng Giảm (cùng nhóm với bỏ tia sáng và viền sáng).

## Còn lại trước khi bật cờ

- Xem trên máy thật, đặc biệt khoảnh khắc đường bay hoà vào nhân vật. Headless vẽ thưa nên không chụp được khoảnh khắc này.
- Bật cờ cần câu cho phép đích danh: `railway up` Gateway (nếu cần) và đặt `FEATURE_GENIE_FIGURE=1`.
