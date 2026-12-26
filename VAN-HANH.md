# XOAN AI · By Phương Xoăn

## Mở ứng dụng trên iPhone

Các đường dẫn dưới đây chỉ có tính năng mới **sau khi phát hành bản sửa**.

1. Mở [Fosta](https://xoan-ai.onrender.com/?provider=fosta) trong Safari. Nếu dùng khóa đã cấu hình ở máy chủ, vào [Đăng nhập chủ trang](https://xoan-ai.onrender.com/owner/start) trước. Với khóa phiên, nhập ở màn hình Kết nối. Không nhập khóa vào tin nhắn hoặc tệp.
2. Chạm tên model, chọn **GPT 6 Luna** và **Nhanh**. Chọn giao thức ở thanh bên → Cài đặt. Ở chế độ tự động, Fosta mặc định dùng Responses và nhớ đường đã trả văn bản tối đa 10 phút cho từng thiết bị, khóa và model.
3. Gửi “hi” một lần. Dòng “Đã nhận câu hỏi” xác nhận XOAN AI đã nhận việc. Chỉ từ khi bắt đầu gọi Fosta mới tính 10 giây cảnh báo và 30 giây chờ chữ. Sau chữ đầu, hạn im lặng là 45 giây. Chạm thông tin bên dưới câu trả lời để xem số lượt gọi, headers, model do API báo và thời gian đã đo.
4. Bấm **Dừng** khi cần hủy. Để theo dõi tiếp, rời trang sau khi máy chủ nhận việc rồi mở lại cùng trình duyệt, cùng phiên. Chọn đúng chat trong Lịch sử nếu cần. **Nối lại** chỉ đọc công việc cũ. **Thử lại** tạo công việc mới, có thể phát sinh phí. Sau sự cố mạng, chờ kiểm tra mã cũ trước khi chọn gửi lại.
5. Sửa tin bằng biểu tượng bút chì. Bản cũ vẫn còn trong Lịch sử. Dùng **Về cuối** khi đang đọc lại đoạn phía trên. Tệp tối đa 32.000 byte, phải là UTF‑8 hợp lệ. Bỏ cấu hình và thông tin xác thực trước khi gửi.
6. [Chat công khai](https://xoan-ai.onrender.com/?free=1) dùng Nhanh. [Hội đồng công khai](https://xoan-ai.onrender.com/?council=1) dùng Kilo. Chỉ gửi nội dung có thể công khai. Dịch vụ và máy tình nguyện có thể đọc hoặc lưu nội dung. Tính khả dụng và hạn mức có thể thay đổi.

## Năm vai trò

Chủ trang mở **Hội đồng riêng** từ thanh bên hoặc bộ chọn chế độ. Chọn dịch vụ đã kết nối và ID model cho từng vai. Riêng Fosta có thêm giao thức. Kiểm tra nơi nhận, phạm vi dữ liệu, khả năng phát sinh phí, đánh dấu đồng ý rồi chọn **Lưu và mở Hội đồng riêng**. Tùy chọn tắt mặc định. Thiếu một kết nối thì dừng trước lần gọi đầu tiên. Một ví dụ cho hai kết nối là chọn Fosta cho Trưởng nhóm, Biên soạn và Kiểm định, SakaRouter cho hai vai còn lại. Không tự kích hoạt ví dụ này.

Một lượt Hội đồng thường có 7 lần gọi ban đầu, tối đa 20 lần bao gồm thử tương thích và dự phòng. Nhóm 5 AI dùng một model, thường 5–15 lần. Kiểm tra kỹ dùng một model, thường 2–6 lần. Năm vai có thể trùng model. Phòng họp tính ID do dịch vụ trả về lần thành công gần nhất của từng vai, bỏ qua mã định tuyến và phản hồi thiếu metadata. Điểm của Kiểm định chỉ là đánh giá của AI. Kiểm chứng độc lập giới hạn ở một số phép tính số nguyên và cú pháp JSON.

Mỗi cấu hình riêng có ID và phiên bản. Máy chủ chụp cấu hình và xác nhận khóa khi nhận lượt mới. Thay đổi cho lượt sau không đổi các nhánh đang chạy. Chỉ chủ đã xác thực có thể xem hoặc sửa cấu hình trên trình duyệt đó. Cấu hình gần nhất nằm trong RAM, hoặc trong bộ đệm mã hóa đến 30 ngày khi ghi được. Mở lại trang có thể cần xác nhận lại đội hình trước khi **gửi mới**. Xem lại bản tạm không gửi yêu cầu mới. Đề xuất tuần theo giờ Việt Nam chỉ dùng số đếm và chỉ dẫn có sẵn. Chủ duyệt trong bảng Hội đồng. Sở thích cá nhân được lưu riêng khi người dùng chọn Lưu ghi nhớ, có thể sửa hoặc quên trong Cài đặt.

## Khởi động trên máy phát triển

Dùng Node.js 24.x. Từ thư mục mã nguồn chạy lần lượt các lệnh sau.

~~~sh
npm ci
npm test
npm run build
npm start
~~~

Mở http://127.0.0.1:3000 và kiểm tra /healthz trả HTTP 200 với nội dung ok. Theo cấu hình gốc, loopback chỉ dành cho máy phát triển riêng và mặc định có quyền chủ. Có thể chạy XOAN_LOCAL_GUEST=1 npm start để thử khách. Không đưa cổng loopback ra Internet. Khai báo XOAN_SESSION_SECRET ổn định từ 32 ký tự nếu muốn thử khôi phục lịch sử chủ qua các lần khởi động. Khi không cấu hình, bí mật ngẫu nhiên theo tiến trình chỉ phù hợp cho thử nghiệm tạm.

Dữ liệu ở trình duyệt được tách theo vai trò. Lịch sử chủ được mã hóa bằng Web Crypto với khóa riêng cho mục đích này, chỉ cấp cho chủ đã xác thực. Bản cũ xoan.2.threads được đối chiếu và tạo bản sao trước khi chuyển. Khi có đầu đăng nhập, khách chưa đăng nhập không tự nhập chung bản cũ chưa phân loại. Giữ bí mật phiên ổn định. Mất khóa giải mã có thể khiến lịch sử cũ không mở được. Khi lỗi đọc, ứng dụng giữ nguyên dữ liệu thay vì ghi đè. Đăng xuất trên Render xóa cookie chủ và các khóa nhập tay của trình duyệt đó. Đăng xuất không thu hồi khóa tại nhà cung cấp.

Công việc trực tiếp tối đa 315 giây. Nhóm tối đa 300 giây. Giới hạn theo dõi là 330 giây, kèm thời hạn chờ web và giám sát nhịp truyền riêng. Bộ đệm chỉ chứa kết quả đã kết thúc tối đa 24 giờ. RAM có giới hạn dung lượng và có thể thu hồi sớm. Khởi động lại giữa chừng làm mất công việc đang chạy. Ứng dụng cố lưu phần văn bản đầu tiên và cập nhật khi có chữ mới cách lần lưu trước ít nhất 2 giây. Khi trang đóng quá nhanh hoặc thiết bị hết chỗ lưu, phần mới nhận có thể mất. Đổi máy, xóa cookie, chế độ riêng tư hoặc mất dữ liệu cục bộ có thể làm mất khả năng khôi phục. Khi Redis ngắt, không bảo đảm xóa bản tạm từ xa cho đến khi kết nối lại hoặc bản ghi hết hạn.

## Kiểm tra lặp lại

Bộ Node mặc định chạy tất cả tệp *.test.mjs và khóa truy cập mạng trong tiến trình kiểm thử. Các bài bổ sung dùng dịch vụ giả tại máy, dữ liệu mẫu và cổng loopback. Chỉ dùng thư mục thử nghiệm sạch.

~~~sh
node --test --test-reporter=spec qa/reproduce.mjs
node qa/identity.mjs
node qa/redis.mjs
python3 qa/smoke.py
python3 qa/quick.py
python3 qa/browser.py
python3 qa/network.py
python3 qa/return_check.py
python3 qa/deadline.py
python3 qa/measure.py after
~~~

Bài Redis cần redis-server trong PATH và tự tạo máy chủ tạm trên loopback. Bài trình duyệt cần Python 3, Playwright, Chromium và WebKit. Có thể chỉ định CHROMIUM_BIN. Thiết lập QA_DIR trỏ tới một thư mục đã tạo để lưu ảnh và số đo, mặc định là ../evidence. Playwright và Redis thử nghiệm không nằm trong phụ thuộc triển khai. Bộ mô phỏng nạp qa/mock-gateway.mjs chỉ bằng lệnh thử, không nạp vào npm start. Tái hiện bản gốc bằng cách sao chép thư mục qa vào một bản sạch của 9816e0e, chạy npm ci, npm run build, lệnh reproduce và python3 qa/measure.py before. Các dấu kiểm trong reproduce chỉ xác nhận đã lấy dấu vết, điều kiện chấp nhận được kiểm trong fast.test.mjs.

Để hiển thị công thức, bản sửa thêm remark-math, rehype-katex và katex cùng phiên bản đã khóa. Chỉ tải phần công thức khi cần. Không bật HTML thô hay lệnh KaTeX cần quyền tin cậy. Tệp khóa được cập nhật. Trình biên dịch có thể cảnh báo về kích thước gói chính và chỉ thị use client của lucide-react.

## Phát hành và hoàn tác

- Ghi nhận SHA đang chạy, mã deploy ổn định, tên dịch vụ và bản sao cấu hình trước khi thay đổi. Dùng một tiến trình Node. Giữ nguyên XOAN_SESSION_SECRET, XOAN_CACHE_URL, XOAN_BRIDGE_SECRET, XOAN_SIGN_IN_URL, XOAN_DEFAULT_PROVIDER và quy tắc XOAN_OWNER_EMAIL tại đầu đăng nhập. Kiểm tra XOAN_CHECK_SAKA_COMMIT để tránh kích hoạt thử tích hợp có tính phí khi trùng SHA. Chỉ đặt biến đã có quyền sử dụng. Không đưa bí mật vào VITE_*, Git hoặc dist.
- Render dùng Build Command `npm ci && npm test && npm run build`, Start Command `npm start`, Health Check Path `/healthz`. Xác nhận lại commit, tài nguyên tĩnh, đường vào công khai, đăng nhập và phân quyền. Chỉ thử API thật khi đã xác nhận quyền và mức phí. Không suy ra kết quả chat từ trạng thái HTTP của trang chính.
- Nếu xảy ra lỗi nghiêm trọng, dừng phát hành và dùng Rollback về đúng deploy ổn định đã ghi. Khi cần hoàn tác mã, dùng git revert các commit đã áp dụng theo thứ tự mới nhất trước trên nhánh riêng. Giữ bí mật, Redis và dữ liệu trình duyệt. Không dùng reset cứng hoặc ghi đè lịch sử Git.
- Bản cũ không đọc được định dạng lịch sử đã mã hóa mới. Giữ nguyên dữ liệu để mở lại bằng phiên bản tương thích. Không giải mã dữ liệu riêng ra vùng dùng chung. Khi chuyển phiên bản, chờ các tác vụ đang chạy hoàn tất nếu điều kiện cho phép.
