# Kết quả kiểm thử — PinkBook Manager

## Trạng thái

Kết quả CI: GitHub Actions workflow `PinkBook test` lần chạy **#71** đã hoàn tất thành công trên commit `64bb9935fe3e82a4fcb98805789474573b63f594` (Node.js 22.12.0, Ubuntu). Job `npm test` thành công; runtime có 2 test case pass và production build hoàn tất.

## Môi trường và lệnh

```bash
node --version
npm ci
npm test
```

Script `npm test` chạy `node --test tests/runtime.test.js` và tiếp đó `npm run build`. Runtime test khởi tạo PGlite tạm thời, chạy API qua HTTP loopback và xóa thư mục dữ liệu kiểm thử sau khi hoàn tất.

## Phạm vi kiểm thử runtime

- Khởi tạo database và tài khoản owner.
- Đăng ký, duyệt, đăng nhập và đăng xuất nhân viên.
- Kiểm tra session, trạng thái khóa tài khoản và quyền theo `users.permissions`, bao gồm thu hồi quyền ngay khi session đang mở.
- Phân công ca, chấm công, xem lịch.
- Xuất workbook Excel: MIME chính xác, tên file `.xlsx`, chữ ký ZIP.
- Quản lý khách hàng và sách.
- Nhập nhanh, bán POS, tích/đổi điểm, hủy hóa đơn.
- Idempotency key POS: gửi lại cùng key/payload không tạo hóa đơn mới; tái sử dụng key với payload khác bị từ chối.
- Lịch sử movements có cả biến động không gắn voucher.
- Chặn request thay đổi dữ liệu thiếu JSON content type hoặc có Origin không đáng tin.
- Thông báo đăng nhập chung cho số điện thoại không tồn tại và mật khẩu sai.
- Build frontend.

Lưu ý: bước `npm ci` ghi nhận 1 cảnh báo lỗ hổng mức Critical từ dependency audit. Cần chạy `npm audit` riêng để xác định package và đánh giá cập nhật; cảnh báo này không làm job test/build thất bại.

## Lưu ý về kết quả

Không dùng các con số 31/31 hoặc mô tả luồng mua hàng customer-facing từ tài liệu cũ làm kết quả của bản hiện tại. Giao diện đang là workspace nội bộ owner/employee. Hãy đính kèm link workflow và commit SHA sau lần chạy CI kế tiếp.
