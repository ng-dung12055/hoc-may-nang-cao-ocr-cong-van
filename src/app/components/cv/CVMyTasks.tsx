import { useState } from "react";
import { motion } from "motion/react";
import {
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileEdit,
  FileText,
  Send,
  ShieldCheck,
} from "lucide-react";
import { useNavigate } from "react-router";
import { INBOUND_STATUS_LABELS, PRIORITY_LABELS, useDocuments } from "../../context/DocumentContext";
import type { InboundDoc, InboundStatus } from "../../context/DocumentContext";
import { useRole } from "../../context/RoleContext";
import { formatTimestamp } from "../../utils/datetime";

type TaskFilter = "all" | "DA_GIAO" | "DANG_XU_LY" | "CHO_DUYET_KET_QUA" | "HOAN_TAT";

const taskStatusClass: Record<string, string> = {
  DA_GIAO: "bg-amber-100 text-amber-800",
  DANG_XU_LY: "bg-blue-100 text-blue-700",
  CHO_PHOI_HOP: "bg-violet-100 text-violet-700",
  CHO_DUYET_KET_QUA: "bg-amber-100 text-amber-700",
  CHO_DUYET_LD: "bg-purple-100 text-purple-700",
  HOAN_TAT: "bg-green-100 text-green-700",
};

const priorityClass: Record<string, string> = {
  khan: "bg-red-100 text-red-700",
  quan_trong: "bg-orange-100 text-orange-700",
  thuong: "bg-gray-100 text-gray-600",
};

const SPECIALIST_STATUSES: InboundStatus[] = [
  "DA_GIAO",
  "DANG_XU_LY",
  "CHO_PHOI_HOP",
  "CHO_DUYET_KET_QUA",
  "CHO_DUYET_LD",
  "HOAN_TAT",
  "LUU_TRU",
];

const PROCESS_STEPS = [
  { label: "Được giao", icon: ClipboardCheck },
  { label: "Nhận nhiệm vụ", icon: CheckCircle2 },
  { label: "Nghiên cứu & xử lý", icon: FileText },
  { label: "Gửi kết quả / Dự thảo", icon: Send },
  { label: "Trưởng phòng duyệt", icon: ShieldCheck },
];

export default function CVMyTasks() {
  const navigate = useNavigate();
  const { inbound, updateInboundStatus } = useDocuments();
  const { user } = useRole();
  const [filter, setFilter] = useState<TaskFilter>("all");
  const [dangNhan, setDangNhan] = useState<string | null>(null);

  /**
   * "Nhận nhiệm vụ" ngay trong danh sách — bước CV-04 mà quy trình đòi và hệ thống
   * bỏ qua (List bug P2 #10): trước đây Trưởng phòng giao là việc nhảy thẳng vào
   * "đang xử lý", chuyên viên chưa hề xác nhận đã thấy mình có việc.
   */
  const nhanNhiemVu = async (task: InboundDoc) => {
    setDangNhan(task.id);
    try {
      await updateInboundStatus(task.id, "DANG_XU_LY", {
        status: "DANG_XU_LY",
        actor: user?.name || "Chuyên viên",
        timestamp: formatTimestamp(),
        note: "Chuyên viên đã nhận nhiệm vụ",
      });
    } finally {
      setDangNhan(null);
    }
  };

  const tasks = inbound.filter(document =>
    document.assignedStaff === user?.name &&
    SPECIALIST_STATUSES.includes(document.current_status)
  );
  const filtered = filter === "all"
    ? tasks
    : filter === "DANG_XU_LY"
      ? tasks.filter(document => document.current_status === "DANG_XU_LY" || document.current_status === "CHO_PHOI_HOP")
      : tasks.filter(document => document.current_status === filter);

  const stats = {
    all: tasks.length,
    DA_GIAO: tasks.filter(document => document.current_status === "DA_GIAO").length,
    DANG_XU_LY: tasks.filter(document => document.current_status === "DANG_XU_LY" || document.current_status === "CHO_PHOI_HOP").length,
    CHO_DUYET_KET_QUA: tasks.filter(document => document.current_status === "CHO_DUYET_KET_QUA" || document.current_status === "CHO_DUYET_LD").length,
    HOAN_TAT: tasks.filter(document => document.current_status === "HOAN_TAT" || document.current_status === "LUU_TRU").length,
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <motion.div className="mb-5" initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <h1 className="text-xl font-bold text-gray-900">Nhiệm vụ được giao</h1>
        <p className="text-gray-500 text-sm mt-0.5">Công việc chỉ xuất hiện sau khi Trưởng phòng phân công cho {user?.name}</p>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-4 mb-5">
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          className="border border-orange-200 bg-orange-50 rounded-xl p-4"
        >
          <div className="flex gap-3">
            <div className="w-9 h-9 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-orange-900">Phạm vi của Chuyên viên</p>
              <p className="text-xs text-orange-800 leading-relaxed mt-1">
                Nhận nhiệm vụ, nghiên cứu văn bản, cập nhật kết quả, soạn dự thảo và gửi Trưởng phòng.
                Chuyên viên không ghi sổ cấp 1, không ghi sổ cấp 2 và không tự phân công công việc.
              </p>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          className="bg-white border border-gray-200 rounded-xl p-4"
        >
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Luồng xử lý của bạn</p>
          <div className="flex items-start">
            {PROCESS_STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <div key={step.label} className="flex items-start flex-1 min-w-0">
                  <div className="min-w-0 text-center flex-1">
                    <div className="w-8 h-8 mx-auto rounded-full bg-blue-50 text-blue-700 flex items-center justify-center">
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <p className="text-[10px] text-gray-600 mt-1 leading-tight">{step.label}</p>
                  </div>
                  {index < PROCESS_STEPS.length - 1 && <ChevronRight className="w-3.5 h-3.5 text-gray-300 mt-2 shrink-0" />}
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
        {[
          { key: "all" as const, label: "Tổng nhiệm vụ", count: stats.all, color: "text-gray-900" },
          { key: "DA_GIAO" as const, label: "Chờ nhận", count: stats.DA_GIAO, color: "text-amber-700" },
          { key: "DANG_XU_LY" as const, label: "Đang xử lý", count: stats.DANG_XU_LY, color: "text-blue-700" },
          { key: "CHO_DUYET_KET_QUA" as const, label: "Đã gửi duyệt", count: stats.CHO_DUYET_KET_QUA, color: "text-amber-700" },
          { key: "HOAN_TAT" as const, label: "Hoàn thành", count: stats.HOAN_TAT, color: "text-green-700" },
        ].map(item => (
          <button
            key={item.key}
            type="button"
            onClick={() => setFilter(item.key)}
            className={`bg-white rounded-xl border p-3.5 text-center transition-all ${
              filter === item.key ? "border-blue-400 ring-2 ring-blue-100 shadow-sm" : "border-gray-200 hover:border-gray-300"
            }`}
          >
            <div className={`text-2xl font-bold ${item.color}`}>{item.count}</div>
            <div className="text-xs text-gray-500 mt-0.5">{item.label}</div>
          </button>
        ))}
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-900">Văn bản đến cần xử lý</h2>
          <button type="button" onClick={() => navigate("/cv/documents?direction=incoming&queue=all")} className="text-xs text-blue-600 hover:underline">
            Tra cứu văn bản liên quan
          </button>
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-16">
            <ClipboardCheck className="w-10 h-10 text-gray-200 mx-auto mb-3" />
            <p className="text-sm text-gray-400">Không có nhiệm vụ trong nhóm này</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {filtered.map((task, index) => (
              <motion.div
                key={task.id}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => { if (event.key === "Enter") navigate(`/cv/documents/incoming/${task.id}`); }}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.03 }}
                onClick={() => navigate(`/cv/documents/incoming/${task.id}`)}
                className="w-full text-left px-4 sm:px-5 py-4 hover:bg-blue-50/40 transition-colors"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-semibold text-blue-700">{task.refNo}</span>
                      <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${priorityClass[task.priority]}`}>
                        {PRIORITY_LABELS[task.priority]}
                      </span>
                      <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${taskStatusClass[task.current_status] || "bg-gray-100 text-gray-600"}`}>
                        {INBOUND_STATUS_LABELS[task.current_status]}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-gray-900 mt-2">{task.title}</p>
                    <p className="text-xs text-gray-500 mt-1">
                      {task.from} · Sổ cấp 2: <span className="font-mono">{task.deptBookEntryNo || "—"}</span>
                    </p>
                    {task.specialistResult && (
                      <p className="text-xs text-gray-600 bg-gray-50 rounded-lg px-3 py-2 mt-2 line-clamp-2">
                        <span className="font-semibold">Kết quả đã gửi:</span> {task.specialistResult}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    {task.deadline && (
                      <p className="text-xs text-amber-700 inline-flex items-center gap-1">
                        <Clock3 className="w-3.5 h-3.5" /> Hạn {task.deadline}
                      </p>
                    )}
                    {task.current_status === "DA_GIAO" ? (
                      <button
                        type="button"
                        onClick={(event) => { event.stopPropagation(); void nhanNhiemVu(task); }}
                        disabled={dangNhan === task.id}
                        className="mt-2 inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" /> {dangNhan === task.id ? "Đang nhận…" : "Nhận nhiệm vụ"}
                      </button>
                    ) : (
                      <div className="mt-2 text-xs font-semibold text-blue-600 inline-flex items-center gap-1">
                        {task.current_status === "DANG_XU_LY"
                          ? <><FileEdit className="w-3.5 h-3.5" /> Cập nhật kết quả</>
                          : task.current_status === "CHO_PHOI_HOP"
                            ? <><Clock3 className="w-3.5 h-3.5" /> Tiếp tục xử lý</>
                            : <><CheckCircle2 className="w-3.5 h-3.5" /> Xem chi tiết</>
                        }
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
