# Phân Tích & Phân Tách Kiến Trúc (Phương Pháp REA - Reverse Engineer Anything)

- **Nguồn tham chiếu hành vi**: `https://www.smartpdf.site/`
- **Phương pháp**: Áp dụng quy trình phân tích dựa trên bằng chứng (`morluto/rea`):
  1. Thu thập danh mục định tuyến công khai (`/tools/*` & `sitemap.xml`) và hành vi giao diện thực tế.
  2. Tách bạch **19 năng lực cốt lõi** khỏi các thành phần tiếp thị/tài khoản (`Sign up`, `Pricing`, `Tip`, `Blog`, quảng cáo).
  3. Tái kiến trúc sạch (**Clean-Room Implementation**) thuần ES Modules + thư viện mã nguồn mở đóng gói cục bộ trong `vendor/`:
     - `pdf-lib` v1.17.1: Thao tác cấu trúc PDF (Ghép, Tách, Xoay, Xóa, Cắt, Watermark, Đóng dấu, Ký tên, Ảnh→PDF).
     - `pdfjs-dist` v4.4.168: Kết xuất Canvas độ nét cao, trích xuất văn bản có tọa độ (X, Y) cho Word/Excel, giải mã PDF có mật khẩu.
     - `jspdf` v2.5.2: Tạo PDF mã hóa mật khẩu & phân quyền chuẩn (`protect-pdf`).
     - `jszip` v3.10.1: Đóng gói đa tệp ZIP và tạo trực tiếp tệp OpenXML `.docx` & `.xlsx` chuẩn Microsoft Office.
     - `tesseract.js` v5.1.1: OCR Tiếng Việt / Tiếng Anh phía client.
     - Web Audio API + CSS 3D Perspective: Động cơ Sách Lật 3D (Profile) có bóng gáy, lật trang 3D và tiếng lật giấy 48kHz.
