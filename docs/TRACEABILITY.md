# Traceability — PinkBook Manager (Nhóm 33)

## Phạm vi sản phẩm hiện tại

Ứng dụng là hệ thống **quản lý nội bộ cửa hàng sách**. Frontend đang được khởi tạo từ `frontend/src/app.jsx`; không có các màn hình đăng nhập/mua hàng công khai dành cho vai trò customer. Khách hàng là hồ sơ do nhân viên/chủ cửa hàng quản lý và được dùng cho tính điểm tại POS.

## Vai trò và phân quyền

| Vai trò | Phạm vi |
|---|---|
| `owner` | Quyền quản trị; được phép xem và thao tác toàn bộ chức năng được bảo vệ. |
| `employee` | Chỉ được phép thao tác các permission được lưu trong `users.permissions`. Backend kiểm tra tại `server/security.js` và `server/service.js`; ẩn menu frontend không thay thế kiểm tra backend. |
| `customer` | Bản ghi khách hàng/thành viên; không được đăng nhập vào workspace quản lý. |

Danh sách permission hợp lệ được định nghĩa trong `server/security.js`: `products`, `categories`, `suppliers`, `inventory`, `receiving`, `shipping`, `orders`, `customers`.

## Màn hình frontend hiện tại

| Màn hình | Thành phần |
|---|---|
| Đăng nhập / đăng ký nhân viên | `frontend/src/app.jsx` |
| Trang chủ | `HomeWorkspace` trong `frontend/src/app.jsx` |
| Quản lý sách | `frontend/src/book_workspace.jsx` |
| Bán hàng POS, hóa đơn, tích điểm | `frontend/src/sales_workspace.jsx` |
| Nhập hàng | `frontend/src/receiving_workspace.jsx` |
| Sơ đồ kệ sách | `frontend/src/shelf_workspace.jsx` |
| Khách hàng | `frontend/src/quan_li_khach_hang.jsx` |
| Nhân viên / ca làm / chấm công | `frontend/src/staff_workspace.jsx` |
| Thống kê | `frontend/src/thong_ke.jsx` |
| API client | `frontend/src/store_api.js` |

Không mô tả `Catalog.jsx`, `Customer.jsx`, `Manage.jsx` hoặc các trang mua hàng công khai là giao diện đang hoạt động nếu chúng không được import từ entrypoint hiện tại.

## Backend và dữ liệu

- `server/app.js`: HTTP API, session, đăng nhập, xác thực origin, tải Excel.
- `server/security.js`: băm mật khẩu, session digest, kiểm tra permission.
- `server/service.js`: nghiệp vụ sách, POS, khách hàng, kho, nhân viên, thống kê và audit.
- `server/db.js`: PGlite mặc định hoặc PostgreSQL qua `DATABASE_URL`.
- `server/backup.js` + `server/xlsx.js`: backup JSON và workbook XLSX.

Schema hiện tại có **16 bảng**: `users`, `sessions`, `categories`, `suppliers`, `locations`, `products`, `stock`, `carts`, `boms`, `orders`, `vouchers`, `movements`, `audit`, `settings`, `work_shifts`, `customer_points`. File backup nghiệp vụ xuất 15 bảng, cố ý loại `sessions` vì bảng này chứa token phiên đăng nhập.

## Quy tắc nghiệp vụ cần được kiểm thử

1. Nhân viên chỉ được thực hiện action có permission tương ứng trong `users.permissions`.
2. Mật khẩu lưu bằng scrypt với salt ngẫu nhiên; session lưu digest, không lưu token thô.
3. POS nhận idempotency key do client tạo; key đã dùng với payload khác phải bị từ chối.
4. Biến động kho phải hiển thị kể cả khi không gắn phiếu (`voucher_id IS NULL`).
5. Giao dịch bán, hủy bán và nhập nhanh phải nằm trong transaction để số dư, điểm và audit không lệch nhau.
6. Đăng nhập sai dùng thông báo chung, không tiết lộ số điện thoại có tồn tại hay không.
7. Các request thay đổi dữ liệu phải là JSON, cùng origin và không mang Fetch Metadata cross-site; cookie session dùng `SameSite=Strict`.
8. Chủ cửa hàng có thể xuất workbook XLSX; response phải có MIME XLSX và tên file `.xlsx`.

## Kiểm thử

Chạy `npm test` trên Node.js >=22.12.0. Bộ test runtime hiện nằm tại `tests/runtime.test.js`; thư mục `test/` cũ không phải nơi chứa test hiện hành và đã được loại khỏi repository. Chỉ cập nhật trạng thái pass/fail của tài liệu kết quả sau khi CI chạy thành công trên commit tương ứng.
