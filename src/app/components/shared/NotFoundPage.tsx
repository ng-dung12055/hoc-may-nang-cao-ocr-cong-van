// Trang cho đường dẫn không tồn tại.
//
// Không có route "*" thì React Router hiện màn lỗi mặc định bằng tiếng Anh
// ("Unexpected Application Error! … Hey developer 👋") — thông điệp dành cho lập
// trình viên, không phải cho cán bộ đang dùng hệ thống.

import { motion } from "motion/react";
import { useNavigate } from "react-router";
import { FileQuestion, ArrowLeft } from "lucide-react";
import { useRole, ROLE_HOME } from "../../context/RoleContext";

export default function NotFoundPage() {
  const navigate = useNavigate();
  const { user } = useRole();
  const home = user ? ROLE_HOME[user.role] : "/";

  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-100">
          <FileQuestion className="h-7 w-7 text-gray-400" />
        </div>
        <h1 className="mt-5 text-lg font-bold text-gray-900">Không tìm thấy trang</h1>
        <p className="mt-2 text-sm leading-6 text-gray-500">
          Đường dẫn bạn vừa mở không tồn tại hoặc đã được đổi. Kiểm tra lại địa chỉ,
          hoặc quay về màn hình làm việc của bạn.
        </p>
        <p className="mt-3 rounded-lg bg-gray-50 px-3 py-2 font-mono text-xs break-all text-gray-400">
          {window.location.pathname}
        </p>
        <button
          onClick={() => navigate(home)}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          {user ? "Về trang làm việc" : "Về trang đăng nhập"}
        </button>
      </motion.div>
    </div>
  );
}
