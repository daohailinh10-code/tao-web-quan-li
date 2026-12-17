# PinkBook Manager — Nhóm 33

Ứng dụng quản lý cửa hàng sách, xây dựng bằng **Node.js + Express + React + Vite**. Dữ liệu chạy mặc định trên **PGlite (PostgreSQL nhúng)**; khi triển khai có thể kết nối PostgreSQL bên ngoài bằng `DATABASE_URL`.

## 1. Yêu cầu

- Node.js **22.12.0 trở lên** và npm.
- Windows, macOS hoặc Linux.
- Trình duyệt hiện đại.
- Không cần cài XAMPP, MySQL hay DBeaver để chạy ứng dụng.

## 2. Cài đặt và chạy local

Tại thư mục chứa `package.json`:

```bash
npm ci
npm run dev
```

Mở [http://localhost:5173](http://localhost:5173). Lệnh `npm run dev` khởi động backend tại cổng 3001 và Vite tại cổng 5173; Vite proxy các request `/api/*` về backend.

Chạy bản production local:

```bash
npm run build
npm start
```

Ứng dụng phục vụ frontend đã build và API trên cổng `PORT` (mặc định 3001).

## 3. Cấu hình dữ liệu

Không cần tạo database thủ công. Nếu không khai báo `DATABASE_URL`, ứng dụng dùng PGlite và lưu dữ liệu tại `DATA_DIR/db` (mặc định `./data/db`).

Tạo file `.env` tùy chọn từ mẫu `.env.example`:

```env
PORT=3001
HOST=127.0.0.1
DATA_DIR=./data
DATABASE_URL=
COOKIE_SECURE=0
# OWNER_PASSWORD=MatKhauRiengItNhat10KyTu
# APP_ORIGIN=https://ten-mien-frontend-cua-ban
```

Khi dùng PostgreSQL bên ngoài, đặt `DATABASE_URL` thành connection string được cấp bởi nhà cung cấp. Không commit `.env`, mật khẩu, connection string hoặc thư mục `data/` lên Git.

## 4. Tài khoản chủ cửa hàng lần đầu

Lần khởi tạo đầu tiên, hệ thống tạo chủ cửa hàng với số điện thoại **0901234567**. Nếu không đặt `OWNER_PASSWORD`, mật khẩu ngẫu nhiên đủ mạnh được tạo và ghi vào `data/first-login.txt`. Đọc file này để đăng nhập lần đầu, sau đó đổi mật khẩu trong ứng dụng.

Nếu đã có tài khoản chủ cửa hàng, mật khẩu hiện có được giữ nguyên khi khởi động lại. Không chia sẻ `data/first-login.txt`.

## 5. Vai trò và giao diện thực tế

Đây là ứng dụng quản lý nội bộ, gồm hai vai trò đăng nhập:

- **Chủ cửa hàng (owner):** quản trị tài khoản, phân quyền, giá bán, dữ liệu, thống kê và sao lưu.
- **Nhân viên (employee):** chỉ sử dụng các chức năng được cấp trong `users.permissions`. Quyền bị thu hồi có hiệu lực ở backend, không chỉ ẩn menu.

Hồ sơ khách hàng và thành viên được quản lý trong phân hệ Khách hàng; tài khoản customer không đăng nhập vào giao diện quản lý.

Các màn hình chính: Trang chủ, Quản lý sách, Bán hàng, Nhập hàng, Sơ đồ kệ sách, Khách hàng, Nhân viên, Chấm công, Thống kê và Đổi mật khẩu.

## 6. Kiểm thử

```bash
npm test
```

Lệnh chạy kiểm thử runtime trên PGlite tạm thời, sau đó build frontend. Kiểm thử cần chạy trên môi trường CI hoặc máy local với Node.js tương thích; không coi kết quả cũ trong tài liệu là bằng chứng cho commit mới.

## 7. Sao lưu và khôi phục

- Chủ cửa hàng có thể tải workbook Excel thật tại **Sao lưu Excel**; định dạng file là `.xlsx`.
- Có thể dùng `npm run backup` và `npm run restore` cho bản sao lưu dữ liệu JSON.
- Bản sao lưu loại trừ bảng `sessions` để không mang token đăng nhập sang nơi khác.
- Không khôi phục đè lên database đang có dữ liệu.

## 8. Triển khai

Frontend có thể build trên Vercel. Cấu hình `vercel.json` chuyển tiếp `/api/*` tới backend Render đã cấu hình cho dự án. Trên backend cần đặt `APP_ORIGIN` là domain frontend chính thức và `COOKIE_SECURE=1` khi chạy HTTPS. Nếu thay backend/domain, cập nhật đích rewrite trong `vercel.json` và biến môi trường tương ứng.

Không nên dùng filesystem ephemeral của dịch vụ hosting làm nơi lưu PGlite lâu dài; triển khai production nên cấu hình PostgreSQL managed qua `DATABASE_URL`.

## 9. Di chuyển dữ liệu local

Khi cần chuyển thư mục dữ liệu local sang vị trí khác, dừng toàn bộ tiến trình PinkBook trước, sau đó chạy:

```bash
npm run migrate:data-local
```

Có thể chỉ định thư mục đích bằng biến `PINKBOOK_DATA_TARGET`. Script từ chối ghi đè `.env` hoặc thư mục đích đã có dữ liệu, sao chép nguyên trạng và đối chiếu SHA-256 trước khi cập nhật cấu hình.
