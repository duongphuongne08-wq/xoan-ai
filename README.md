# XOAN AI · By Phương Xoăn

Bản Node.js độc lập, kèm mã nguồn React và kiểm thử ngoại tuyến. Không kèm khóa API hay lịch sử trò chuyện.

## Dùng trên điện thoại

1. Mở bản web đang chạy bằng Safari. Nhấn **Kết nối Fosta** ở dưới khung chat.
2. Nhập khóa mới của bạn. Nếu khóa cũ từng xuất hiện trong chat, hãy thu hồi nó qua Fosta. Nên dùng khóa con có giới hạn riêng. Không dùng khóa OpenAI hoặc Anthropic tại đây.
3. Chạm tên mô hình phía trên, thử GPT 6.2 Sol trước. Trong bảng kết nối, chọn **Thử model này** nếu muốn kiểm tra bằng một yêu cầu ngắn có thể tốn token. Chỉ đổi model sẽ không gửi tin nhắn.
4. Vào **☰ → Thư viện câu hỏi → Xem hội thoại mẫu** để xem giao diện không cần kết nối. Dùng biểu tượng đánh dấu để lưu, biểu tượng sao chép để lấy code và nút dừng để ngắt câu trả lời.
5. Nếu Fosta không hỗ trợ Responses cho model đã chọn, vào **☰ → Phương Xoăn → Giao thức API → Chat Completions**. Nếu không đủ quyền, kiểm tra số dư và gói tại [Fosta](https://dashboard.fosta.app/). Fosta công bố cần nạp tiền để dùng Claude.

## Chạy trên Linux hoặc máy cá nhân

Dùng Node.js 24. Chạy các lệnh sau trong thư mục dự án.

```bash
npm ci
npm test
npm run build
npm start
```

Mở http://127.0.0.1:3000 trên chính máy đó.

## Chạy bằng Render Web Service

- Kết nối kho GitHub này với Render, dùng nhánh main.
- Chọn runtime Node, Build Command `npm ci && npm test && npm run build`, Start Command `npm start`, Health Check Path `/healthz`.
- Render cấp PORT. Khi mở kết nối từ bên ngoài, máy chủ cần HTTPS qua proxy chuyển tiếp x-forwarded-proto.
- Nếu cần giữ phiên đăng nhập khi máy chủ khởi động lại, cấu hình biến bí mật XOAN_SESSION_SECRET với một giá trị ngẫu nhiên riêng có ít nhất 32 ký tự. Nếu bỏ trống, ứng dụng tự sinh khi khởi động. Có thể sinh giá trị bằng `openssl rand -hex 32`.
- Mặc định mỗi trình duyệt tự nhập khóa Fosta. Chỉ khi chạy cục bộ với HOST là 127.0.0.1, localhost hoặc ::1 mới có thể tùy chọn đặt FOSTA_API_KEY qua biến môi trường. Không thêm khóa vào mã nguồn. Bản cá nhân có giới hạn yêu cầu theo kết nối, chưa có tài khoản thành viên. Nên giữ riêng tư.

## Luồng dữ liệu

Giao diện gửi yêu cầu cùng nguồn tới /api/xoan. Máy chủ chuyển nội dung và khóa tới https://codex.fosta.app/v1 qua HTTPS. Khóa phiên nằm trong cookie HttpOnly mã hóa, tối đa 12 giờ. Nhấn Ngắt kết nối để xóa cookie. Trình duyệt lưu tối đa 100 cuộc trò chuyện gồm các tệp văn bản đính kèm. Xóa chúng ở Cài đặt nếu cần. Không gửi dữ liệu nhạy cảm.

Mỗi yêu cầu chuyển tối đa 32 tin gần nhất, tối đa 90.000 ký tự. Mỗi tệp tối đa 32 KB. Web ưu tiên /responses và chỉ tự thử /chat/completions nếu đường dẫn trả 404, 405 hoặc 501. /models có thể trả thêm model. Danh mục dự phòng theo [bảng model](https://codex.fosta.app/?lang=vi) và [trạng thái](https://dashboard.fosta.app/status). Tên model không chứng minh tài khoản có quyền dùng.

Các bài kiểm thử trong api.test.mjs dùng dữ liệu giả lập. Trang không tự chạy code, truy cập GitHub, tìm kiếm Internet hoặc tạo ảnh.

