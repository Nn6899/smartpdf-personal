# SmartPDF Personal (3D Flipbook & 19 Công Cụ PDF Trực Tuyến + AI Token Hub)

Ứng dụng web xử lý PDF **100% phía trình duyệt (client-side)** — giao diện nền **xanh nhẹ / trắng tối giản**, **không quảng cáo**, **không đăng nhập**, **không mời cà phê**, sẵn sàng triển khai lên **GitHub + Vercel**.

## Điểm nổi bật
- **Đầy đủ 19 công cụ PDF**: Sách Lật 3D (Profile), Ghép, Tách, Nén, Xoay, Xóa trang, Cắt trang (Crop), Đóng dấu chữ mờ, Đóng dấu mộc & Số trang, Ảnh → PDF, PDF → Ảnh, PDF → Word (`.docx`), PDF → Excel (`.xlsx`/`.csv`), PDF Đen Trắng, OCR PDF, Ký tên PDF, Đặt mật khẩu PDF, Mở khóa PDF, Che thông tin nhạy cảm (Redact).
- **Khung nhập API Key AI (ChatGPT, Google Gemini, DeepSeek)**:
  - Nhấn nút **API Key AI** trên thanh tiêu đề để nhập và lưu key cục bộ trong `localStorage`.
  - Hỗ trợ Vercel Serverless Proxy (`/api/ai`) tránh lỗi CORS khi gọi OpenAI/DeepSeek/Gemini trên Vercel.
  - Kết nối token AI trực tiếp vào **Trợ lý AI PDF** (tóm tắt, dịch Anh↔Việt, hỏi đáp PDF), **AI Vision OCR** (Gemini/ChatGPT đọc chữ viết tay & công thức), **AI chuẩn hóa Word**, **AI tách bảng thông minh Excel**, và **AI gợi ý Tiêu đề/Profile Sách Lật 3D**.

## Chạy thử trên máy
```bash
cd D:\Downloads\cover_app
python -m http.server 4173
# Mở http://localhost:4173
```

## Đưa lên GitHub & Deploy lên Vercel
1. Đẩy toàn bộ thư mục `D:\Downloads\cover_app` lên repository GitHub mới (nhánh `main`).
2. Vào [Vercel](https://vercel.com) → **Add New Project** → Chọn repo GitHub vừa tạo.
3. Giữ nguyên Framework Preset **Other**, Root Directory `./` (đã có `vercel.json` và `/api/ai.js`) → bấm **Deploy**.
