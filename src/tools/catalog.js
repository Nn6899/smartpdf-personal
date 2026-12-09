// Complete catalog of all 20 SmartPDF Personal tools

export const CATEGORIES = [
  { id: 'all', label: 'Tất cả (20)' },
  { id: '3d', label: 'Sách Lật 3D' },
  { id: 'organize', label: 'Chỉnh sửa & Tổ chức' },
  { id: 'convert', label: 'Chuyển đổi & OCR' },
  { id: 'security', label: 'Bảo mật & Ký số' },
];

export const TOOLS = [
  {
    id: 'flipbook',
    category: '3d',
    title: 'Sách Lật 3D (Profile)',
    desc: 'Biến PDF thành sách lật 3D có chiều sâu, bóng gáy, tiếng lật giấy, chế độ Profile & xuất HTML.',
    badge: '3D',
    icon: 'book',
  },
  {
    id: 'merge-pdf',
    category: 'organize',
    title: 'Ghép PDF',
    desc: 'Kết hợp nhiều file PDF thành một tài liệu duy nhất, kéo sắp xếp thứ tự tùy ý.',
    icon: 'merge',
  },
  {
    id: 'split-pdf',
    category: 'organize',
    title: 'Tách PDF',
    desc: 'Tách theo khoảng trang, mỗi N trang hoặc tách rời từng trang tải về dạng ZIP.',
    icon: 'split',
  },
  {
    id: 'compress-pdf',
    category: 'organize',
    title: 'Nén PDF',
    desc: 'Giảm dung lượng PDF nhanh với 3 mức nén và hiển thị tỉ lệ tiết kiệm dung lượng.',
    icon: 'compress',
  },
  {
    id: 'rotate-pdf',
    category: 'organize',
    title: 'Xoay PDF',
    desc: 'Xoay từng trang hoặc toàn bộ tài liệu 90°, 180°, 270° với xem trước trực quan.',
    icon: 'rotate',
  },
  {
    id: 'delete-pages',
    category: 'organize',
    title: 'Xóa Trang PDF',
    desc: 'Chọn trực tiếp các trang cần loại bỏ trên lưới thumbnail và xuất PDF mới.',
    icon: 'trash',
  },
  {
    id: 'crop-pdf',
    category: 'organize',
    title: 'Cắt Trang PDF (Crop)',
    desc: 'Cắt gọn lề trên, dưới, trái, phải trực quan trên khung xem trước.',
    icon: 'crop',
  },
  {
    id: 'brighten-pdf',
    category: 'organize',
    title: 'Làm Sáng Nền PDF (Scan)',
    desc: 'Tẩy nền xám, bóng tối ảnh chụp hoặc bản scan về trắng sạch như bản in mà vẫn giữ nguyên cấu trúc & lớp chữ.',
    badge: 'MỚI',
    icon: 'brighten',
  },
  {
    id: 'watermark-pdf',
    category: 'organize',
    title: 'Đóng Dấu Chữ Mờ',
    desc: 'Chèn watermark tiếng Việt có dấu (giữa trang hoặc lát chéo) với độ mờ & góc xoay.',
    icon: 'watermark',
  },
  {
    id: 'stamp-pdf',
    category: 'organize',
    title: 'Đóng Dấu Mộc & Số Trang',
    desc: 'Đóng dấu mộc tròn/vuông (ĐÃ DUYỆT, BẢO MẬT...) và đánh số trang tự động.',
    icon: 'stamp',
  },
  {
    id: 'images-to-pdf',
    category: 'convert',
    title: 'Ảnh sang PDF',
    desc: 'Chuyển nhiều ảnh JPG, PNG, WebP thành một file PDF chuẩn A4 hoặc khớp ảnh.',
    icon: 'img2pdf',
  },
  {
    id: 'pdf-to-images',
    category: 'convert',
    title: 'PDF sang Ảnh',
    desc: 'Xuất từng trang PDF thành ảnh PNG/JPG độ phân giải 72 - 300 DPI, tải lẻ hoặc ZIP.',
    icon: 'pdf2img',
  },
  {
    id: 'pdf-to-word',
    category: 'convert',
    title: 'PDF sang Word (.docx)',
    desc: 'Trích xuất nội dung văn bản theo từng trang PDF và xuất file Word .docx mở trực tiếp.',
    icon: 'word',
  },
  {
    id: 'pdf-to-excel',
    category: 'convert',
    title: 'PDF sang Excel (.xlsx)',
    desc: 'Phân tích tọa độ hàng/cột từ PDF thành bảng dữ liệu, xuất .xlsx hoặc .csv chuẩn UTF-8.',
    icon: 'excel',
  },
  {
    id: 'grayscale-pdf',
    category: 'convert',
    title: 'PDF Đen Trắng',
    desc: 'Chuyển PDF màu sang thang độ xám sắc nét phục vụ in ấn tiết kiệm mực.',
    icon: 'grayscale',
  },
  {
    id: 'ocr-pdf',
    category: 'convert',
    title: 'OCR PDF (Nhận diện chữ)',
    desc: 'Nhận diện văn bản Tiếng Việt & Tiếng Anh từ PDF scan ngay trên trình duyệt.',
    icon: 'ocr',
  },
  {
    id: 'sign-pdf',
    category: 'security',
    title: 'Ký Tên PDF',
    desc: 'Vẽ chữ ký tay, gõ chữ ký thư pháp hoặc tải ảnh chữ ký đặt trực tiếp lên trang PDF.',
    icon: 'sign',
  },
  {
    id: 'protect-pdf',
    category: 'security',
    title: 'Đặt Mật Khẩu PDF',
    desc: 'Mã hóa PDF bằng mật khẩu mở tệp và thiết lập quyền in, sao chép, chỉnh sửa.',
    icon: 'lock',
  },
  {
    id: 'unlock-pdf',
    category: 'security',
    title: 'Mở Khóa PDF',
    desc: 'Gỡ bỏ mật khẩu bảo vệ khỏi file PDF (khi bạn cung cấp đúng mật khẩu hiện tại).',
    icon: 'unlock',
  },
  {
    id: 'redact-pdf',
    category: 'security',
    title: 'Che Thông Tin (Redact)',
    desc: 'Khoanh vùng che đen vĩnh viễn thông tin nhạy cảm, không thể sao chép lại.',
    icon: 'redact',
  },
];

export function getToolById(id) {
  return TOOLS.find((t) => t.id === id) || null;
}
