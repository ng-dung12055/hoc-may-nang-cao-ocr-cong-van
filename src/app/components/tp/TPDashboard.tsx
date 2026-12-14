import { motion } from "motion/react";
import { useNavigate } from "react-router";
import { CheckCircle, Clock, AlertTriangle, ArrowRight, FileCheck } from "lucide-react";
import { CountUp, PulseDot } from "../shared/animations";
import { INBOUND_STATUS_LABELS, useDocuments, PRIORITY_LABELS } from "../../context/DocumentContext";
import { useRole } from "../../context/RoleContext";
import { isSameDepartment } from "../../utils/departmentIdentity";
import { parseTimestamp } from "../../utils/datetime";
import ChoToiNhan from "../shared/ChoToiNhan";

const priorityColor: Record<string, string> = {
  khan: "bg-red-100 text-red-600",
  quan_trong: "bg-orange-100 text-orange-600",
  thuong: "bg-gray-100 text-gray-500",
};

export default function TPDashboard() {
  const navigate = useNavigate();
  const { inbound, outbound } = useDocuments();
  const { user } = useRole();

  const departmentInbound = inbound.filter(document => isSameDepartment(document.assignedDept, user?.dept));
  const waitAssign = departmentInbound.filter(document => document.current_status === "CHO_PHAN_CONG").length;
  const waitResultReview = departmentInbound.filter(document => document.current_status === "CHO_DUYET_KET_QUA").length;
  const waitApproveIn = waitAssign + waitResultReview;
  const waitApproveOut = outbound.filter(document => isSameDepartment(document.draftingDept, user?.dept) && document.current_status === "CHO_DUYET_PHONG").length;
  const processing = departmentInbound.filter(document => ["DA_GIAO", "DANG_XU_LY", "CHO_PHOI_HOP"].includes(document.current_status)).length;

  // Đếm hồ sơ quá hạn thật thay vì gán cứng 0
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const overdue = departmentInbound.filter(doc => {
    if (!doc.deadline || ["HOAN_TAT", "LUU_TRU", "TU_CHOI"].includes(doc.current_status)) return false;
    const due = parseTimestamp(doc.deadline);
    return Boolean(due && due.getTime() < today.getTime());
  }).length;

  const kpis = [
    { label: "Chờ phân công / duyệt KQ", numericValue: waitApproveIn, urgent: waitApproveIn > 0, icon: <FileCheck className="w-5 h-5" />, to: "/tp/approve-incoming" },
    { label: "CV đi chờ duyệt", numericValue: waitApproveOut, urgent: waitApproveOut > 0, icon: <CheckCircle className="w-5 h-5" />, to: "/tp/approve-outgoing" },
    { label: "Đang xử lý", numericValue: processing, urgent: false, icon: <Clock className="w-5 h-5" />, to: "/tp/team" },
    { label: "Quá hạn", numericValue: overdue, urgent: overdue > 0, icon: <AlertTriangle className="w-5 h-5" />, to: "/tp/team" },
  ];

  const pendingDocs = departmentInbound
    .filter(document => ["CHO_PHAN_CONG", "CHO_DUYET_KET_QUA"].includes(document.current_status))
    .slice(0, 5);

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <ChoToiNhan />
      <motion.div className="mb-6" initial={{ y: -15, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <h1 className="text-xl font-bold text-gray-900">Dashboard — Trưởng phòng</h1>
        <p className="text-gray-500 text-sm mt-0.5">Duyệt công văn · Phân công xử lý</p>
      </motion.div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        {kpis.map((k) => (
          <motion.div key={k.label}
            className={`rounded-xl border p-5 cursor-pointer hover:shadow-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${k.urgent ? "bg-red-50 border-red-200" : "bg-white border-gray-200"}`}
            initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 400, damping: 25 }}
            whileHover={{ y: -3, boxShadow: "0 8px 24px rgba(0,0,0,0.09)" }} whileTap={{ scale: 0.97 }}
            role="button" tabIndex={0} aria-label={`${k.label}: mở danh sách`}
            onClick={() => navigate(k.to)}
            onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); navigate(k.to); } }}>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${k.urgent ? "bg-red-100 text-red-600" : "bg-blue-100 text-blue-600"}`}>{k.icon}</div>
            <div className={`text-2xl font-bold ${k.urgent ? "text-red-600" : "text-gray-900"}`}><CountUp to={k.numericValue} /></div>
            <div className="text-sm text-gray-600 mt-0.5">{k.label}</div>
            {k.urgent && <div className="text-xs text-red-500 font-medium mt-1 flex items-center gap-1"><Clock className="w-3 h-3" /> Cần xử lý</div>}
          </motion.div>
        ))}
      </div>

      <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5"
        initial={{ x: 0, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.35 }}>
        {[
          { label: "Phân công & duyệt kết quả", desc: `${waitAssign} chờ phân công · ${waitResultReview} chờ duyệt`, to: "/tp/approve-incoming", color: "bg-blue-600", urgent: waitApproveIn > 0 },
          { label: "Duyệt công văn đi", desc: `${waitApproveOut} văn bản cần phê duyệt`, to: "/tp/approve-outgoing", color: "bg-indigo-600", urgent: waitApproveOut > 0 },
          { label: "Phân công & Tiến độ", desc: "Xem & phân công chuyên viên", to: "/tp/team", color: "bg-teal-600", urgent: false },
          { label: "Văn bản phòng ban", desc: "Quản lý, lọc và xem chi tiết", to: "/tp/documents?queue=all", color: "bg-gray-600", urgent: false },
        ].map((a, i) => (
          <button key={i} onClick={() => navigate(a.to)}
            className={`w-full ${a.color} text-white rounded-xl px-4 py-3.5 text-left hover:opacity-90 transition-opacity shadow-sm flex items-center gap-3 ${a.urgent ? "ring-2 ring-red-300 ring-offset-2" : ""}`}>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">{a.label}</span>
                {a.urgent && <span className="text-xs bg-white/20 px-1.5 py-0.5 rounded-full">Khẩn</span>}
              </div>
              <p className="text-xs text-white/70 mt-0.5">{a.desc}</p>
            </div>
            <ArrowRight className="w-4 h-4 flex-shrink-0 opacity-70" />
          </button>
        ))}
      </motion.div>

      <motion.div className="bg-white rounded-xl border border-gray-200 overflow-hidden"
        initial={{ y: 15, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.45 }}>
        <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {pendingDocs.length > 0 && <PulseDot />}
            <h3 className="font-semibold text-gray-800 text-sm">Công văn đến cần Trưởng phòng xử lý ({pendingDocs.length})</h3>
          </div>
          <button onClick={() => navigate("/tp/approve-incoming")} className="text-xs text-blue-600 hover:underline flex items-center gap-1">
            Xem tất cả <ArrowRight className="w-3 h-3" />
          </button>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 text-gray-500 text-xs">
              <th className="text-left px-5 py-2.5 font-medium">Số hiệu</th>
              <th className="text-left px-4 py-2.5 font-medium">Tiêu đề</th>
              <th className="text-left px-4 py-2.5 font-medium">Nơi gửi</th>
              <th className="text-left px-4 py-2.5 font-medium">Ưu tiên</th>
              <th className="text-left px-4 py-2.5 font-medium">Trạng thái</th>
              <th className="text-left px-4 py-2.5 font-medium">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {pendingDocs.length === 0 ? (
              <tr><td colSpan={6} className="px-5 py-8 text-center text-gray-400 text-xs">Không có văn bản chờ phân công hoặc duyệt kết quả</td></tr>
            ) : pendingDocs.map((d, index) => (
              <motion.tr key={d.id} className="border-t border-gray-50 hover:bg-gray-50"
                initial={{ opacity: 0, x: -8 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: index * 0.04, duration: 0.3 }}>
                <td className="px-5 py-3 font-mono text-xs text-blue-600 font-semibold">{d.refNo}</td>
                <td className="px-4 py-3 text-gray-800 text-xs max-w-xs truncate">{d.title}</td>
                <td className="px-4 py-3 text-xs text-gray-500">{d.from}</td>
                <td className="px-4 py-3">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${priorityColor[d.priority]}`}>{PRIORITY_LABELS[d.priority]}</span>
                </td>
                <td className="px-4 py-3 text-xs text-gray-600">{INBOUND_STATUS_LABELS[d.current_status]}</td>
                <td className="px-4 py-3">
                  <button onClick={() => navigate(`/tp/documents/incoming/${d.id}`)}
                    className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700">
                    {d.current_status === "CHO_PHAN_CONG" ? "Phân công" : "Duyệt kết quả"}
                  </button>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </motion.div>
    </div>
  );
}
