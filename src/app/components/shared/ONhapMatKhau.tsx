// Ô nhập mật khẩu có nút con mắt ẩn/hiện.
//
// VÌ SAO CẦN MỘT Ô DÙNG CHUNG: mật khẩu do quản trị viên cấp phải được BÀN GIAO —
// đọc cho người nhận, chép ra giấy, hay dán vào tin nhắn — mà một dãy chấm thì không
// bàn giao được. Người đổi mật khẩu cũng cần nhìn lại thứ mình vừa gõ, vì gõ lệch một
// ký tự ở ô "nhập lại" là bị từ chối mà không biết lệch ở đâu. Trước đây chỉ màn đăng
// nhập có con mắt, ba màn còn lại mỗi nơi một kiểu hoặc không có gì (List bug P2:
// "Thêm tính năng xem mật khẩu khi đăng nhập hoặc đổi mật khẩu").
//
// Nút con mắt nằm TRONG tab order, không tabIndex=-1: người dùng bàn phím cũng cần
// kiểm tra được thứ mình vừa gõ.
import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  /** Tên ô dùng trong nhãn của nút, ví dụ "mật khẩu mới" → "Hiện mật khẩu mới". */
  tenO?: string;
};

export default function ONhapMatKhau({ tenO = "mật khẩu", className = "", ...rest }: Readonly<Props>) {
  const [hien, setHien] = useState(false);
  return (
    <div className="relative">
      {/* pr-10 chừa chỗ cho nút; đặt sau className của nơi gọi để thắng px-* */}
      <input {...rest} type={hien ? "text" : "password"} className={`${className} pr-10`} />
      <button
        type="button"
        onClick={() => setHien((h) => !h)}
        aria-label={hien ? `Ẩn ${tenO}` : `Hiện ${tenO}`}
        aria-pressed={hien}
        title={hien ? `Ẩn ${tenO}` : `Hiện ${tenO}`}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-400 hover:text-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
      >
        {hien ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  );
}
