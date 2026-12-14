import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  Bell,
  Bot,
  CheckCheck,
  Clock3,
  FileCheck2,
  FileText,
  ShieldAlert,
} from "lucide-react";
import { useNavigate } from "react-router";
import { useRole } from "../../context/RoleContext";
import {
  useActivity,
  notificationsForUser,
  relativeTime,
  type AppNotification,
  type NotificationType,
} from "../../context/ActivityContext";

const typeConfig: Record<NotificationType, { label: string; color: string; icon: typeof Bell }> = {
  document: { label: "Công văn", color: "bg-blue-100 text-blue-600", icon: FileText },
  ai: { label: "AI & OCR", color: "bg-purple-100 text-purple-600", icon: Bot },
  deadline: { label: "Tiến độ", color: "bg-orange-100 text-orange-600", icon: Clock3 },
  security: { label: "Chữ ký số", color: "bg-red-100 text-red-600", icon: ShieldAlert },
  system: { label: "Hệ thống", color: "bg-gray-100 text-gray-600", icon: AlertTriangle },
};

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { user } = useRole();
  const { notifications, markNotificationRead, markAllNotificationsRead } = useActivity();
  const [filter, setFilter] = useState<"all" | "unread">("all");

  // Thông báo sinh ra từ chính các bước workflow đã diễn ra, lọc theo vai trò người đăng nhập
  const eligible = useMemo(
    () => notificationsForUser(notifications, user?.role, user?.name),
    [notifications, user],
  );
  const visible = filter === "all" ? eligible : eligible.filter(item => !item.read);
  const unreadCount = eligible.filter(item => !item.read).length;

  const openNotification = (item: AppNotification) => {
    markNotificationRead(item.id);
    if (item.target) navigate(item.target);
  };

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <motion.div initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mb-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Tất cả thông báo</h1>
            <p className="text-sm text-gray-500 mt-1">
              Sinh tự động từ luồng xử lý công văn, dành cho {user?.position.toLowerCase()}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => user && markAllNotificationsRead(user.role, user.name)}
            className="flex items-center gap-2 px-4 py-2 border border-gray-200 rounded-xl text-sm text-gray-600 hover:bg-gray-50"
          >
            <CheckCheck className="w-4 h-4" /> Đánh dấu tất cả đã đọc
          </button>
        </div>
      </motion.div>

      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-gray-100 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${filter === "all" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600"}`}
          >
            Tất cả ({eligible.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("unread")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${filter === "unread" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600"}`}
          >
            Chưa đọc ({unreadCount})
          </button>
        </div>

        {visible.length === 0 ? (
          <div className="py-20 text-center">
            <div className="w-14 h-14 bg-green-100 text-green-600 rounded-2xl mx-auto flex items-center justify-center">
              <FileCheck2 className="w-7 h-7" />
            </div>
            <p className="text-sm font-semibold text-gray-700 mt-4">
              {filter === "unread" ? "Không có thông báo chưa đọc" : "Chưa có thông báo nào"}
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Thông báo mới xuất hiện khi có công văn được chuyển đến bạn xử lý.
            </p>
          </div>
        ) : (
          <div>
            {visible.map((item, index) => {
              const config = typeConfig[item.type];
              const Icon = config.icon;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.035 }}
                  onClick={() => openNotification(item)}
                  className={`w-full px-4 sm:px-5 py-4 border-b border-gray-100 last:border-b-0 flex items-start gap-3 text-left hover:bg-gray-50 transition-colors ${
                    item.read ? "" : "bg-blue-50/40"
                  }`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${config.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`text-sm ${item.read ? "font-medium text-gray-800" : "font-bold text-gray-900"}`}>{item.title}</p>
                      {!item.read && <span className="w-2 h-2 bg-blue-500 rounded-full" />}
                    </div>
                    <p className="text-xs text-gray-500 leading-relaxed mt-1">{item.description}</p>
                    <div className="flex items-center gap-2 mt-2 text-[11px]">
                      <span className="text-gray-400">{relativeTime(item.createdAt)}</span>
                      <span className={`px-2 py-0.5 rounded-full ${config.color}`}>{config.label}</span>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
