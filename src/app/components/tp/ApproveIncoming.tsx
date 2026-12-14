import { useState } from "react";
import { motion } from "motion/react";
import { CheckCircle, Eye, FileText, UserPlus } from "lucide-react";
import { useNavigate } from "react-router";
import { INBOUND_STATUS_LABELS, PRIORITY_LABELS, useDocuments } from "../../context/DocumentContext";
import type { InboundStatus } from "../../context/DocumentContext";
import { useRole } from "../../context/RoleContext";
import { isSameDepartment } from "../../utils/departmentIdentity";

const priorityColor: Record<string, string> = {
  khan: "bg-red-100 text-red-700",
  quan_trong: "bg-orange-100 text-orange-700",
  thuong: "bg-gray-100 text-gray-600",
};

const statusColor: Record<string, string> = {
  CHO_PHAN_CONG: "bg-amber-100 text-amber-700",
  DA_GIAO: "bg-amber-100 text-amber-800",
  DANG_XU_LY: "bg-blue-100 text-blue-700",
  CHO_PHOI_HOP: "bg-violet-100 text-violet-700",
  CHO_DUYET_KET_QUA: "bg-cyan-100 text-cyan-700",
  CHO_DUYET_LD: "bg-purple-100 text-purple-700",
  HOAN_TAT: "bg-green-100 text-green-700",
};

const FILTER_OPTIONS: { key: InboundStatus | "all"; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "CHO_PHAN_CONG", label: "Chờ phân công" },
  { key: "DA_GIAO", label: "Chờ CV nhận" },
  { key: "DANG_XU_LY", label: "Đang xử lý" },
  { key: "CHO_PHOI_HOP", label: "Chờ phối hợp" },
  { key: "CHO_DUYET_KET_QUA", label: "Chờ duyệt kết quả" },
  { key: "CHO_DUYET_LD", label: "Đã trình Lãnh đạo" },
  { key: "HOAN_TAT", label: "Hoàn tất" },
];

const TRACKED_STATUSES: InboundStatus[] = [
  "CHO_PHAN_CONG",
  "DA_GIAO",
  "DANG_XU_LY",
  "CHO_PHOI_HOP",
  "CHO_DUYET_KET_QUA",
  "CHO_DUYET_LD",
  "HOAN_TAT",
  "LUU_TRU",
];

export default function ApproveIncoming() {
  const navigate = useNavigate();
  const { inbound } = useDocuments();
  const { user } = useRole();
  const [filter, setFilter] = useState<InboundStatus | "all">("all");

  const relevantDocs = inbound.filter(document =>
    isSameDepartment(document.assignedDept, user?.dept) &&
    TRACKED_STATUSES.includes(document.current_status)
  );
  const filtered = filter === "all"
    ? relevantDocs
    : relevantDocs.filter(document => document.current_status === filter);

  const actionLabel = (status: InboundStatus) => {
    if (status === "CHO_PHAN_CONG") return "Phân công Chuyên viên";
    if (status === "CHO_DUYET_KET_QUA") return "Duyệt kết quả";
    if (status === "CHO_PHOI_HOP") return "Xem lý do phối hợp";
    return "Xem chi tiết";
  };

  return (
    <div className="flex h-full overflow-hidden">
      <div className="flex-1 flex flex-col min-w-0">
        <div className="px-4 sm:px-6 py-4 bg-white border-b border-gray-200">
          <h1 className="text-lg font-bold text-gray-900">Công văn đến · Trưởng phòng</h1>
          <p className="text-gray-500 text-xs mt-0.5">
            Nhận sau ghi sổ cấp 2 → Phân công Chuyên viên → Duyệt kết quả → Trình Lãnh đạo khi cần
          </p>
        </div>

        <div className="flex gap-1 px-4 sm:px-6 py-3 bg-white border-b border-gray-100 flex-wrap">
          {FILTER_OPTIONS.map(({ key, label }) => {
            const count = key === "all"
              ? relevantDocs.length
              : relevantDocs.filter(document => document.current_status === key).length;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  filter === key ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {label} <span className={`ml-1 text-[10px] ${filter === key ? "text-white/70" : "text-gray-400"}`}>{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-auto">
          {filtered.length === 0 ? (
            <div className="text-center py-20 text-gray-400">
              <FileText className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">Không có công văn nào trong phạm vi {user?.dept}</p>
            </div>
          ) : (
            <table className="w-full min-w-[1000px] text-sm">
              <thead>
                <tr className="bg-gray-50 text-gray-500 text-xs border-b border-gray-100 sticky top-0">
                  <th className="text-left px-5 py-3 font-medium">Số ký hiệu</th>
                  <th className="text-left px-4 py-3 font-medium">Trích yếu</th>
                  <th className="text-left px-4 py-3 font-medium">Sổ cấp 2</th>
                  <th className="text-left px-4 py-3 font-medium">Chuyên viên</th>
                  <th className="text-left px-4 py-3 font-medium">Độ khẩn</th>
                  <th className="text-left px-4 py-3 font-medium">Kết quả</th>
                  <th className="text-left px-4 py-3 font-medium">Trạng thái</th>
                  <th className="text-left px-4 py-3 font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((document, index) => (
                  <motion.tr
                    key={document.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.03 }}
                    onClick={() => navigate(`/tp/documents/incoming/${document.id}`)}
                    className="border-t border-gray-50 hover:bg-blue-50/40 cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-3 font-mono text-xs text-blue-700 font-semibold">{document.refNo}</td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-gray-800 max-w-[250px]">{document.title}</p>
                      <p className="text-[10px] text-gray-400 mt-0.5">{document.from} · {document.receivedDate || document.date}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-indigo-700">{document.deptBookEntryNo || "—"}</td>
                    <td className="px-4 py-3 text-xs text-gray-600">{document.assignedStaff || "Chưa phân công"}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${priorityColor[document.priority]}`}>
                        {PRIORITY_LABELS[document.priority]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500 max-w-[220px]">
                      <p className="truncate">{document.specialistResult || "Chưa có kết quả"}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColor[document.current_status] || "bg-gray-100 text-gray-600"}`}>
                        {INBOUND_STATUS_LABELS[document.current_status]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={event => {
                          event.stopPropagation();
                          navigate(`/tp/documents/incoming/${document.id}`);
                        }}
                        className={`text-xs px-3 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium ${
                          document.current_status === "CHO_PHAN_CONG" || document.current_status === "CHO_DUYET_KET_QUA"
                            ? "bg-blue-600 text-white hover:bg-blue-700"
                            : "border border-gray-200 text-gray-600 hover:bg-gray-50"
                        }`}
                      >
                        {document.current_status === "CHO_PHAN_CONG"
                          ? <UserPlus className="w-3 h-3" />
                          : document.current_status === "CHO_DUYET_KET_QUA"
                            ? <CheckCircle className="w-3 h-3" />
                            : <Eye className="w-3 h-3" />
                        }
                        {actionLabel(document.current_status)}
                      </button>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
