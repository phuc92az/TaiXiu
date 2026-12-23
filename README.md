# Golden Luck – Tài Xỉu điểm ảo

## Yêu cầu
- Node.js 20+
- MongoDB Atlas hoặc MongoDB local

## Cài đặt
1. Giải nén thư mục dự án.
2. Chạy `npm install`.
3. Sao chép `.env.example` thành `.env.local`.
4. Điền `MONGODB_URI` của MongoDB vào `.env.local`.
5. Chạy `npm run dev` và mở http://localhost:3000.

## Hiện có
- Giao diện casino responsive.
- Chọn Tài/Xỉu và đặt điểm ảo.
- Tung 3 xúc xắc ngẫu nhiên ở API server.
- Lưu kết quả phiên vào MongoDB.
- API có chế độ TEST để kiểm thử kết quả; không sử dụng chế độ này cho phiên chơi thực tế.

## Lưu ý quan trọng
Đây là bản khởi tạo để phát triển tiếp, chưa phải hệ thống production. Số dư hiện tại nằm ở giao diện trình duyệt để demo; trước khi triển khai thật cần bổ sung đăng ký/đăng nhập, xác thực phiên, ví điểm lưu trong MongoDB, giao dịch nguyên tử, giới hạn chống spam, phân quyền Admin và nhật ký kiểm toán. Không dùng cho cá cược tiền thật hoặc quy đổi điểm thành tiền.
