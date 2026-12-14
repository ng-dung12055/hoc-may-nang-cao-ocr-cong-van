// Cài đặt tài khoản.
//
// Nguyên tắc: màn này chỉ giữ những gì hệ thống THỰC SỰ làm được. Bản trước có
// đổi mật khẩu báo "Đã lưu" mà không gọi API nào, chọn giao diện Tối không đổi gì,
// sáu công tắc thông báo và 2FA không nối vào đâu, và "Lịch sử đăng nhập" là dữ
// liệu viết cứng trong mã. Những mục không thực thi được đã được gỡ bỏ thay vì để
// đó gây hiểu nhầm.

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  Save, Shield, Palette, CheckCircle, Moon, Sun,
  History, AlertCircle, Loader2, KeyRound,
} from "lucide-react";
import ONhapMatKhau from "./ONhapMatKhau";
import { useRole } from "../../context/RoleContext";
import { changeOwnPassword, fetchOwnLoginHistory, type LoginAttempt } from "../../services/apiClient";

type Tab = "security" | "appearance" | "sessions";

const DARK_MODE_KEY = "eoffice-dark-mode";

export default function UserSettings() {
  const { user } = useRole();
  const [tab, setTab] = useState<Tab>("security");

  // ── Đổi mật khẩu ───────────────────────────────────────────────────────────
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordDone, setPasswordDone] = useState("");
  const [changing, setChanging] = useState(false);

  // ── Giao diện: chỉ chế độ sáng/tối, vì đây là thứ duy nhất áp dụng được thật ──
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem(DARK_MODE_KEY) === "true");
  useEffect(() => {
    localStorage.setItem(DARK_MODE_KEY, String(darkMode));
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  // ── Lịch sử đăng nhập thật từ bảng login_attempts ──────────────────────────
  const [history, setHistory] = useState<LoginAttempt[]>([]);
  const [historyError, setHistoryError] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    if (tab !== "sessions") return;
    setLoadingHistory(true);
    fetchOwnLoginHistory()
      .then(setHistory)
      .catch(cause => setHistoryError(cause instanceof Error ? cause.message : "Không đọc được lịch sử đăng nhập"))
      .finally(() => setLoadingHistory(false));
  }, [tab]);

  const submitPasswordChange = async () => {
    setPasswordError("");
    setPasswordDone("");
    if (!currentPassword || !newPassword) {
      setPasswordError("Vui lòng nhập mật khẩu hiện tại và mật khẩu mới.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Mật khẩu xác nhận không khớp.");
      return;
    }
    setChanging(true);
    try {
      const result = await changeOwnPassword(currentPassword, newPassword);
      setPasswordDone(result.message);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (cause) {
      setPasswordError(cause instanceof Error ? cause.message : "Đổi mật khẩu thất bại");
    } finally {
      setChanging(false);
    }
  };

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: "security", label: "Mật khẩu", icon: <Shield className="w-4 h-4" /> },
    { key: "appearance", label: "Giao diện", icon: <Palette className="w-4 h-4" /> },
    { key: "sessions", label: "Lịch sử đăng nhập", icon: <History className="w-4 h-4" /> },
  ];


  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      <motion.div className="mb-6" initial={{ y: -15, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <h1 className="text-xl font-bold text-gray-900">Cài đặt tài khoản</h1>
        <p className="text-gray-500 text-sm mt-0.5">
          {user?.name} · {user?.position || user?.role}
        </p>
      </motion.div>

      <div className="flex flex-col sm:flex-row gap-5">
        <nav aria-label="Mục cài đặt" className="sm:w-52 flex-shrink-0">
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            {tabs.map(item => (
              <button key={item.key} onClick={() => setTab(item.key)}
                className={`w-full flex items-center gap-2.5 px-4 py-3 text-sm transition-colors border-b border-gray-50 last:border-0 ${
                  tab === item.key ? "bg-blue-600 text-white" : "text-gray-600 hover:bg-gray-50"
                }`}>
                {item.icon} <span className="text-left">{item.label}</span>
              </button>
            ))}
          </div>
        </nav>

        <motion.div key={tab} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}
          className="flex-1 min-w-0 bg-white rounded-xl border border-gray-200 overflow-hidden">

          {tab === "security" && (
            <div className="p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="font-semibold text-gray-900 flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-blue-600" /> Đổi mật khẩu
                </h2>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                  Phải nhập đúng mật khẩu hiện tại — người mượn được máy khi bạn đang
                  đăng nhập cũng không đổi được mật khẩu của bạn.
                </p>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-gray-700">Mật khẩu hiện tại</span>
                <div className="mt-1">
                  <ONhapMatKhau tenO="mật khẩu hiện tại" autoComplete="current-password" value={currentPassword}
                    onChange={event => setCurrentPassword(event.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-400" />
                </div>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-gray-700">Mật khẩu mới</span>
                <div className="mt-1">
                  <ONhapMatKhau tenO="mật khẩu mới" autoComplete="new-password" value={newPassword}
                    onChange={event => setNewPassword(event.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-400" />
                </div>
                <span className="text-[11px] text-gray-400 mt-1 block">
                  Tối thiểu 8 ký tự, có ít nhất một chữ cái và một chữ số.
                </span>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-gray-700">Xác nhận mật khẩu mới</span>
                {/* Ô nhập lại cũng có con mắt: gõ lệch một ký tự ở đây là bị từ chối
                    mà không biết lệch ở đâu nếu không nhìn lại được. */}
                <div className="mt-1">
                  <ONhapMatKhau tenO="mật khẩu nhập lại" autoComplete="new-password" value={confirmPassword}
                    onChange={event => setConfirmPassword(event.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-400" />
                </div>
              </label>

              {passwordError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{passwordError}</p>
              )}
              {passwordDone && (
                <p className="text-xs text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
                  <CheckCircle className="w-3.5 h-3.5" /> {passwordDone}
                </p>
              )}

              <button onClick={() => void submitPasswordChange()} disabled={changing}
                className="flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-400">
                {changing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {changing ? "Đang đổi..." : "Đổi mật khẩu"}
              </button>

              <div className="pt-4 border-t border-gray-100 text-xs text-gray-500 leading-relaxed">
                Phiên đăng nhập hết hạn sau 8 giờ kể từ lúc đăng nhập (thời hạn của phiếu
                truy cập). Hệ thống không tự đăng xuất khi bạn ngừng thao tác.
              </div>
            </div>
          )}

          {tab === "appearance" && (
            <div className="p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="font-semibold text-gray-900">Giao diện</h2>
                <p className="text-xs text-gray-500 mt-1">Lựa chọn được ghi nhớ trên thiết bị này.</p>
              </div>

              <div className="grid grid-cols-2 gap-3 max-w-sm">
                <button onClick={() => setDarkMode(false)}
                  className={`flex flex-col items-center gap-2 rounded-xl border-2 px-4 py-5 transition-all ${
                    darkMode ? "border-gray-200 hover:border-gray-300" : "border-blue-500 bg-blue-50"
                  }`}>
                  <Sun className="w-5 h-5 text-amber-500" />
                  <span className="text-sm font-medium text-gray-800">Sáng</span>
                </button>
                <button onClick={() => setDarkMode(true)}
                  className={`flex flex-col items-center gap-2 rounded-xl border-2 px-4 py-5 transition-all ${
                    darkMode ? "border-blue-500 bg-blue-50" : "border-gray-200 hover:border-gray-300"
                  }`}>
                  <Moon className="w-5 h-5 text-indigo-500" />
                  <span className="text-sm font-medium text-gray-800">Tối</span>
                </button>
              </div>

              <p className="text-xs text-gray-400 leading-relaxed">
                Cỡ chữ, chế độ gọn và tuỳ chọn thông báo qua email chưa được triển khai nên
                không hiển thị ở đây — hệ thống không đặt sẵn công tắc cho chức năng chưa có.
              </p>
            </div>
          )}

          {tab === "sessions" && (
            <div className="p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-semibold text-gray-900">Lịch sử đăng nhập</h2>
                <p className="text-xs text-gray-500 mt-1">
                  20 lần gần nhất của tài khoản <strong>{user?.username}</strong>, đọc từ nhật ký đăng nhập trên máy chủ.
                </p>
              </div>

              {loadingHistory && (
                <p className="text-sm text-gray-500 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Đang đọc…
                </p>
              )}
              {historyError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" /> {historyError}
                </p>
              )}

              {!loadingHistory && !historyError && history.length === 0 && (
                <p className="text-sm text-gray-400">Chưa có bản ghi đăng nhập nào.</p>
              )}

              {history.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm min-w-[420px]">
                    <thead>
                      <tr className="text-xs text-gray-400 border-b border-gray-200">
                        <th className="text-left font-semibold py-2 pr-4">Thời điểm</th>
                        <th className="text-left font-semibold py-2 pr-4">Địa chỉ IP</th>
                        <th className="text-left font-semibold py-2">Kết quả</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map(item => (
                        <tr key={`${item.at}-${item.ip}`} className="border-b border-gray-50">
                          <td className="py-2.5 pr-4 text-gray-700 whitespace-nowrap">
                            {new Date(item.at).toLocaleString("vi-VN")}
                          </td>
                          <td className="py-2.5 pr-4 text-gray-500 font-mono text-xs">{item.ip || "—"}</td>
                          <td className="py-2.5">
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                              item.success ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                            }`}>
                              {item.success ? "Thành công" : item.reason || "Thất bại"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
