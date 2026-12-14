import { motion } from "motion/react";
import { useNavigate } from "react-router";
import { BookOpenCheck, CheckCircle, Clock, FileInput, ArrowRight } from "lucide-react";
import { CountUp } from "../shared/animations";
import { useDocuments, INBOUND_STATUS_LABELS, PRIORITY_LABELS } from "../../context/DocumentContext";
import { useRole } from "../../context/RoleContext";
import { isSameDepartment } from "../../utils/departmentIdentity";
import ChoToiNhan from "../shared/ChoToiNhan";

const priorityColor: Record<string, string> = {
  khan: "bg-red-100 text-red-600",
  quan_trong: "bg-orange-100 text-orange-600",
  thuong: "bg-gray-100 text-gray-500",
};

const statusColor: Record<string, string> = {
  DA_CHUYEN_XU_LY: "bg-amber-100 text-amber-700",
  CHO_PHAN_CONG: "bg-indigo-100 text-indigo-700",
  DA_GIAO: "bg-amber-100 text-amber-800",
  DANG_XU_LY: "bg-blue-100 text-blue-700",
  CHO_PHOI_HOP: "bg-violet-100 text-violet-700",
  CHO_DUYET_KET_QUA: "bg-cyan-100 text-cyan-700",
  CHO_DUYET_LD: "bg-purple-100 text-purple-700",
  HOAN_TAT: "bg-green-100 text-green-700",
};

export default function VTPBDashboard() {
  const navigate = useNavigate();
  const { inbound } = useDocuments();
  const { user } = useRole();

  const departmentDocs = inbound.filter(document => isSameDepartment(document.assignedDept, user?.dept));
  const newDocs = departmentDocs.filter(document => document.current_status === "DA_CHUYEN_XU_LY").length;
  const registered = departmentDocs.filter(document => Boolean(document.deptBookEntryNo)).length;
  const processing = departmentDocs.filter(document =>
    ["CHO_PHAN_CONG", "DA_GIAO", "DANG_XU_LY", "CHO_PHOI_HOP", "CHO_DUYET_KET_QUA", "CHO_DUYET_LD"].includes(document.current_status)
  ).length;
  const completed = departmentDocs.filter(document => document.current_status === "HOAN_TAT").length;

  const kpis = [
    { label: "Công văn mới", numericValue: newDocs, desc: "Chờ ghi sổ cấp 2", icon: <FileInput className="w-5 h-5" />, color: "bg-blue-100 text-blue-600", to: "/vtpb/documents?direction=incoming&queue=actionable" },
    { label: "Đã ghi sổ cấp 2", numericValue: registered, desc: "Sổ nghiệp vụ phòng", icon: <BookOpenCheck className="w-5 h-5" />, color: "bg-teal-100 text-teal-600", to: "/vtpb/documents?direction=incoming&queue=registered" },
    { label: "Đang xử lý", numericValue: processing, desc: "Đã chuyển Trưởng phòng", icon: <Clock className="w-5 h-5" />, color: "bg-amber-100 text-amber-600", to: "/vtpb/documents?direction=incoming&queue=all" },
    { label: "Hoàn thành", numericValue: completed, desc: "Đã xử lý xong", icon: <CheckCircle className="w-5 h-5" />, color: "bg-green-100 text-green-600", to: "/vtpb/documents?direction=incoming&queue=completed" },
  ];

  const recentDocs = departmentDocs
    .filter(document => [
      "DA_CHUYEN_XU_LY",
      "CHO_PHAN_CONG",
      "DA_GIAO",
      "DANG_XU_LY",
      "CHO_PHOI_HOP",
      "CHO_DUYET_KET_QUA",
      "CHO_DUYET_LD",
      "HOAN_TAT",
    ].includes(document.current_status))
    .slice(0, 4);

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <ChoToiNhan />
      <motion.div className="mb-6" initial={{ y: -15, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <h1 className="text-xl font-bold text-gray-900">Dashboard — Văn thư phòng ban</h1>
        <p className="text-gray-500 text-sm mt-0.5">Ghi sổ cấp 2 · Chuyển Trưởng phòng · Theo dõi xử lý</p>
      </motion.div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {kpis.map((k) => (
          <motion.div key={k.label} className={`bg-white rounded-xl border border-gray-200 p-5 cursor-pointer hover:shadow-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`}
            initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 400, damping: 25 }}
            whileHover={{ y: -3, boxShadow: "0 8px 24px rgba(0,0,0,0.09)" }} whileTap={{ scale: 0.97 }}
            role="button" tabIndex={0} aria-label={`${k.label}: mở danh sách`}
            onClick={() => navigate(k.to)}
            onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); navigate(k.to); } }}>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${k.color}`}>{k.icon}</div>
            <div className="text-2xl font-bold text-gray-900"><CountUp to={k.numericValue} /></div>
            <div className="text-sm font-medium text-gray-700 mt-0.5">{k.label}</div>
            <div className="text-xs text-gray-400">{k.desc}</div>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <motion.div className="bg-gradient-to-br from-teal-600 to-cyan-700 rounded-xl p-5 text-white cursor-pointer hover:shadow-lg transition-all"
          initial={{ x: -15, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.35 }}
          role="button" tabIndex={0} aria-label="Mở sổ văn bản phòng ban đã ghi sổ"
          onClick={() => navigate("/vtpb/documents?direction=incoming&queue=registered")}
          onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); navigate("/vtpb/documents?direction=incoming&queue=registered"); } }}>
          <div className="flex items-start justify-between mb-4">
            <BookOpenCheck className="w-8 h-8 text-teal-100" />
            <ArrowRight className="w-5 h-5 text-teal-100" />
          </div>
          <h3 className="font-bold text-lg">Sổ văn bản phòng ban · Cấp 2</h3>
          <p className="text-teal-100 text-sm mt-1">Tra cứu sổ nghiệp vụ của {user?.dept} và đối chiếu số sổ gốc cấp 1</p>
          <div className="mt-3 flex items-center gap-3 text-sm">
            <span className="bg-white/20 px-2 py-1 rounded-lg">{registered} Đã ghi sổ</span>
            <span className="bg-white/20 px-2 py-1 rounded-lg">{newDocs} Chờ ghi</span>
          </div>
        </motion.div>

        <motion.div className="bg-white rounded-xl border border-gray-200 overflow-hidden"
          initial={{ x: 15, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.4 }}>
          <div className="px-4 py-3.5 border-b border-gray-100 flex items-center justify-between">
            <h3 className="font-semibold text-gray-800 text-sm">Công văn cần xử lý</h3>
            <button onClick={() => navigate("/vtpb/documents?direction=incoming&queue=all")} className="text-xs text-blue-600">Xem tất cả</button>
          </div>
          <div className="divide-y divide-gray-50">
            {recentDocs.length === 0 ? (
              <div className="px-4 py-8 text-center text-gray-400 text-xs">Chưa có công văn</div>
            ) : recentDocs.map((d) => (
              <div key={d.id} role="button" tabIndex={0}
                className="px-4 py-3 hover:bg-gray-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                onClick={() => navigate(`/vtpb/documents/incoming/${d.id}`)}
                onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); navigate(`/vtpb/documents/incoming/${d.id}`); } }}>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-mono text-blue-600 font-semibold">{d.refNo}</div>
                    <div className="text-xs text-gray-800 mt-0.5 truncate max-w-[200px]">{d.title}</div>
                    <div className="text-[10px] text-gray-400 mt-0.5">
                      {d.from} · {d.date}
                      {d.assignedStaff && <span className="ml-1">· {d.assignedStaff}</span>}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${statusColor[d.current_status] || "bg-gray-100 text-gray-500"}`}>
                      {INBOUND_STATUS_LABELS[d.current_status]}
                    </span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${priorityColor[d.priority]}`}>
                      {PRIORITY_LABELS[d.priority]}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
