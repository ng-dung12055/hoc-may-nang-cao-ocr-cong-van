import { motion } from "motion/react";
import { useNavigate } from "react-router";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle,
  ClipboardList,
  Clock,
  FileSearch,
  Send,
} from "lucide-react";
import { CountUp, PulseDot } from "../shared/animations";
import {
  INBOUND_STATUS_LABELS,
  OUTBOUND_STATUS_LABELS,
  PRIORITY_LABELS,
  useDocuments,
} from "../../context/DocumentContext";
import { useRole } from "../../context/RoleContext";
import ChoToiNhan from "../shared/ChoToiNhan";

const priorityBadge: Record<string, string> = {
  khan: "bg-red-100 text-red-700",
  quan_trong: "bg-orange-100 text-orange-700",
  thuong: "bg-gray-100 text-gray-600",
};

const statusBadge: Record<string, string> = {
  DA_GIAO: "bg-amber-100 text-amber-800",
  DANG_XU_LY: "bg-blue-100 text-blue-700",
  CHO_PHOI_HOP: "bg-violet-100 text-violet-700",
  CHO_DUYET_KET_QUA: "bg-amber-100 text-amber-700",
  CHO_DUYET_LD: "bg-purple-100 text-purple-700",
  HOAN_TAT: "bg-green-100 text-green-700",
  LUU_TRU: "bg-gray-100 text-gray-600",
  DU_THAO: "bg-gray-100 text-gray-600",
  CHO_DUYET_PHONG: "bg-amber-100 text-amber-700",
  CHO_DUYET_DON_VI: "bg-blue-100 text-blue-700",
  DA_KY_SO: "bg-purple-100 text-purple-700",
  DA_PHAT_HANH: "bg-green-100 text-green-700",
  DA_GUI: "bg-green-100 text-green-700",
};

export default function CVDashboard() {
  const navigate = useNavigate();
  const { user } = useRole();
  const { inbound, outbound } = useDocuments();

  const myTasks = inbound.filter(document => document.assignedStaff === user?.name);
  const myDrafts = outbound.filter(document => document.author === user?.name);
  const DANG_LAM = ["DA_GIAO", "DANG_XU_LY", "CHO_PHOI_HOP"];
  const processing = myTasks.filter(document => DANG_LAM.includes(document.current_status)).length;
  const urgent = myTasks.filter(document => document.priority === "khan" && DANG_LAM.includes(document.current_status)).length;
  const waitingApproval = myTasks.filter(document =>
    document.current_status === "CHO_DUYET_KET_QUA" || document.current_status === "CHO_DUYET_LD"
  ).length;
  const done = myTasks.filter(document =>
    document.current_status === "HOAN_TAT" || document.current_status === "LUU_TRU"
  ).length;

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <ChoToiNhan />
      <motion.div className="mb-6" initial={{ y: -15, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <h1 className="text-xl font-bold text-gray-900">Dashboard · Chuyên viên</h1>
        <p className="text-gray-500 text-sm mt-0.5">
          Nhận nhiệm vụ → Xử lý → Gửi kết quả / Dự thảo → Trưởng phòng duyệt
        </p>
      </motion.div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Đang xử lý", value: processing, icon: <ClipboardList className="w-5 h-5" />, color: "bg-blue-100 text-blue-700", to: "/cv/tasks" },
          { label: "Nhiệm vụ khẩn", value: urgent, icon: <AlertCircle className="w-5 h-5" />, color: "bg-red-100 text-red-700", to: "/cv/tasks" },
          { label: "Đã gửi duyệt", value: waitingApproval, icon: <Clock className="w-5 h-5" />, color: "bg-amber-100 text-amber-700", to: "/cv/tasks" },
          { label: "Hoàn thành", value: done, icon: <CheckCircle className="w-5 h-5" />, color: "bg-green-100 text-green-700", to: "/cv/tasks" },
        ].map(card => (
          <motion.button
            key={card.label}
            type="button"
            onClick={() => navigate(card.to)}
            className="bg-white rounded-xl border border-gray-200 p-5 text-left hover:shadow-md transition-all"
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            whileHover={{ y: -2 }}
          >
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${card.color}`}>{card.icon}</div>
            <div className="text-2xl font-bold text-gray-900"><CountUp to={card.value} /></div>
            <div className="text-sm text-gray-600 mt-0.5">{card.label}</div>
          </motion.button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <motion.div
          className="lg:col-span-2 bg-white rounded-xl border border-gray-200 overflow-hidden"
          initial={{ x: -12, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
        >
          <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {urgent > 0 && <PulseDot color="bg-red-500" />}
              <h2 className="font-semibold text-gray-800 text-sm">Văn bản được Trưởng phòng giao</h2>
            </div>
            <button onClick={() => navigate("/cv/tasks")} className="text-xs text-blue-600 hover:underline flex items-center gap-1">
              Xem tất cả <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {myTasks.length === 0 ? (
            <div className="py-14 text-center text-xs text-gray-400">Chưa có nhiệm vụ được giao</div>
          ) : (
            <div className="divide-y divide-gray-50">
              {myTasks.slice(0, 5).map((task, index) => (
                <motion.button
                  key={task.id}
                  type="button"
                  onClick={() => navigate(`/cv/documents/incoming/${task.id}`)}
                  className="w-full px-5 py-3.5 text-left hover:bg-blue-50/40 transition-colors"
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.04 }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono text-xs text-blue-700 font-semibold">{task.refNo}</span>
                        <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${priorityBadge[task.priority]}`}>
                          {PRIORITY_LABELS[task.priority]}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-gray-800 truncate">{task.title}</p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {task.from}{task.deadline ? ` · Hạn ${task.deadline}` : ""}
                      </p>
                    </div>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium shrink-0 ${statusBadge[task.current_status] || "bg-gray-100 text-gray-600"}`}>
                      {INBOUND_STATUS_LABELS[task.current_status]}
                    </span>
                  </div>
                </motion.button>
              ))}
            </div>
          )}
        </motion.div>

        <div className="space-y-4">
          <motion.div
            className="bg-white rounded-xl border border-gray-200 overflow-hidden"
            initial={{ x: 12, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
          >
            <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-semibold text-gray-800 text-sm">Văn bản tôi soạn</h2>
              <button onClick={() => navigate("/cv/draft")} className="text-xs text-blue-600 hover:underline">Mở soạn thảo</button>
            </div>
            {myDrafts.length === 0 ? (
              <div className="py-10 text-center text-xs text-gray-400">Chưa có văn bản</div>
            ) : (
              <div className="divide-y divide-gray-50">
                {myDrafts.slice(0, 4).map(document => (
                  <button
                    key={document.id}
                    type="button"
                    onClick={() => navigate(`/cv/documents/outgoing/${document.id}`)}
                    className="w-full px-4 py-3 text-left hover:bg-gray-50"
                  >
                    <p className="text-xs font-medium text-gray-800 line-clamp-2">{document.title}</p>
                    <div className="flex items-center justify-between gap-2 mt-1.5">
                      <span className="text-[10px] font-mono text-gray-400">{document.refNo}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${statusBadge[document.current_status] || "bg-gray-100 text-gray-600"}`}>
                        {OUTBOUND_STATUS_LABELS[document.current_status]}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </motion.div>

          <motion.div className="space-y-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <button
              onClick={() => navigate("/cv/draft")}
              className="w-full bg-blue-600 text-white rounded-xl px-4 py-3 text-sm font-semibold hover:bg-blue-700 flex items-center gap-2"
            >
              <Send className="w-4 h-4" /> Soạn công văn mới
            </button>
            <button
              onClick={() => navigate("/cv/documents?queue=all")}
              className="w-full border border-gray-200 text-gray-600 rounded-xl px-4 py-3 text-sm font-medium hover:bg-gray-50 flex items-center gap-2"
            >
              <FileSearch className="w-4 h-4" /> Văn bản liên quan đến tôi
            </button>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
