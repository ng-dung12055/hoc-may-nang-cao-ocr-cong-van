import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useNavigate } from "react-router";
import { Users, Building2, FileText, Bot, Shield, AlertTriangle, Activity, Download, TrendingUp, BarChart2 } from "lucide-react";
import { GroupedBarChart, AreaChart, LineChart } from "../shared/SVGCharts";
import { CountUp } from "../shared/animations";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import { useDocuments } from "../../context/DocumentContext";
import { useActivity } from "../../context/ActivityContext";
import { isToday } from "../../utils/datetime";
import { ROLES } from "../../utils/rbac";
import { useDepartments } from "../shared/departmentData";
import {
  documentsByMonth,
  ocrSeriesByMonth,
  inboundStatusDistribution,
  signaturesByMonth,
  activityByHour,
  buildDocumentReportRows,
  exportCsv,
} from "../../utils/reportData";

/** Số vai trò nghiệp vụ có tài khoản trong hệ thống */

const DEPT_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444", "#14b8a6", "#ec4899"];

const colorMap: Record<string, string> = {
  blue: "bg-blue-100 text-blue-600",
  teal: "bg-teal-100 text-teal-600",
  green: "bg-green-100 text-green-600",
  purple: "bg-purple-100 text-purple-600",
  indigo: "bg-indigo-100 text-indigo-600",
  amber: "bg-amber-100 text-amber-600",
};

type Tab = "overview" | "reports";

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("overview");
  const { inbound, outbound } = useDocuments();
  const { auditLogs, ocrJobs } = useActivity();

  // Toàn bộ chỉ số suy ra từ dữ liệu vận hành thật của hệ thống
  // Đọc thật từ máy chủ: bản cũ lấy bộ nhớ đệm đồng bộ nên ô KPI "Phòng ban"
  // hiển thị 0 mỗi lần tải lại trang.
  const { departments } = useDepartments();
  const signedCount = outbound.filter(doc => doc.digitalSignature || doc.signatureStatus === "crypto_signed").length;
  // `createdAt` là epoch nên đếm chính xác; nhãn `timestamp` có giờ đứng trước
  // nên so tiền tố ngày luôn trượt (ô này từng luôn hiện 0).
  const ocrToday = ocrJobs.filter(job => isToday(job.createdAt)).length;

  const kpis = [
    { label: "Vai trò nghiệp vụ", value: String(ROLES.length), numericValue: ROLES.length, change: "theo ma trận phân quyền", icon: <Users className="w-5 h-5" />, color: "blue", to: "/admin/roles" },
    { label: "Phòng ban", value: String(departments.length), numericValue: departments.length, change: "đang hoạt động", icon: <Building2 className="w-5 h-5" />, color: "teal", to: "/admin/departments" },
    { label: "Tổng văn bản", value: String(inbound.length + outbound.length), numericValue: inbound.length + outbound.length, change: `${inbound.length} đến · ${outbound.length} đi`, icon: <FileText className="w-5 h-5" />, color: "green", to: "/admin/documents" },
    { label: "Lượt OCR hôm nay", value: String(ocrToday), numericValue: ocrToday, change: `${ocrJobs.length} tổng lượt`, icon: <Bot className="w-5 h-5" />, color: "purple", to: "/admin/ocr" },
    { label: "Văn bản đã ký số", value: String(signedCount), numericValue: signedCount, change: "chữ ký RSA-2048", icon: <Shield className="w-5 h-5" />, color: "indigo", to: "/admin/certificates" },
    { label: "Sự kiện nhật ký", value: String(auditLogs.length), numericValue: auditLogs.length, change: `${auditLogs.filter(log => log.status !== "success").length} cảnh báo`, icon: <AlertTriangle className="w-5 h-5" />, color: "amber", to: "/admin/audit" },
  ];

  const monthly = documentsByMonth(inbound, outbound);
  const ocrByMonth = ocrSeriesByMonth(ocrJobs);
  const signsByMonth = signaturesByMonth(auditLogs);
  const systemUsage = activityByHour(auditLogs);
  const monthlyDocs = monthly.map((point, index) => ({
    m: point.m,
    docs: point.den + point.di,
    ocr: ocrByMonth[index]?.jobs ?? 0,
    signs: signsByMonth[index] ?? 0,
  }));
  const monthlyInOut = monthly.map((point, index) => ({
    m: point.m,
    inbound: point.den,
    outbound: point.di,
    ocr: ocrByMonth[index]?.jobs ?? 0,
  }));
  const ocrAccuracy = ocrByMonth.map(point => ({ m: point.m, acc: point.acc }));

  // Số văn bản theo phòng ban xử lý (công văn đến) — dữ liệu thật
  const deptCounts = new Map<string, number>();
  for (const doc of inbound) {
    if (doc.assignedDept) deptCounts.set(doc.assignedDept, (deptCounts.get(doc.assignedDept) || 0) + 1);
  }
  const deptDocs = [...deptCounts.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([name, value], index) => ({ name, value, color: DEPT_COLORS[index % DEPT_COLORS.length] }));

  const statusDist = inboundStatusDistribution(inbound);

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <motion.div className="mb-6" initial={{ y: -15, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Tổng quan Hệ thống — Admin</h1>
            <p className="text-gray-500 text-sm mt-0.5">Giám sát toàn diện: Người dùng · Văn bản · OCR · Chữ ký số</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 bg-gray-100 rounded-xl p-1">
              <button onClick={() => setTab("overview")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${tab === "overview" ? "bg-white shadow-sm text-gray-800" : "text-gray-500 hover:text-gray-700"}`}>
                <Activity className="w-3.5 h-3.5" /> Tổng quan
              </button>
              <button onClick={() => setTab("reports")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${tab === "reports" ? "bg-white shadow-sm text-gray-800" : "text-gray-500 hover:text-gray-700"}`}>
                <BarChart2 className="w-3.5 h-3.5" /> Báo cáo thống kê
              </button>
            </div>
            {tab === "reports" && (
              <button
                type="button"
                onClick={() => exportCsv(
                  `bao-cao-he-thong-${new Date().toISOString().slice(0, 10)}.csv`,
                  buildDocumentReportRows(inbound, outbound),
                )}
                className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-blue-700"
              >
                <Download className="w-4 h-4" /> Xuất báo cáo CSV
              </button>
            )}
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 mb-6">
        {kpis.map((k, i) => (
          <motion.div key={k.label} className={`bg-white rounded-xl border border-gray-200 p-4 cursor-pointer hover:shadow-md transition-all group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`}
            initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.06, type: "spring", stiffness: 400, damping: 25 }}
            whileHover={{ y: -3, boxShadow: "0 8px 24px rgba(0,0,0,0.09)" }} whileTap={{ scale: 0.97 }}
            role="button" tabIndex={0} aria-label={`${k.label}: mở danh sách`}
            onClick={() => navigate(k.to)}
            onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); navigate(k.to); } }}>
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${colorMap[k.color]}`}>{k.icon}</div>
            <div className="text-xl font-bold text-gray-900">{k.numericValue !== null ? <CountUp to={k.numericValue!} /> : k.value}</div>
            <div className="text-xs text-gray-500 mt-0.5 leading-tight">{k.label}</div>
            <div className="text-xs text-gray-500 font-medium mt-1">{k.change}</div>
          </motion.div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {tab === "overview" && (
          <motion.div key="overview" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
              <motion.div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-5"
                initial={{ x: -15, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.4 }}>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold text-gray-800">Thống kê văn bản - OCR - Chữ ký số (6 tháng)</h3>
                  <div className="flex items-center gap-3 text-xs text-gray-500">
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-blue-500 rounded-sm inline-block" /> Văn bản</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-purple-500 rounded-sm inline-block" /> OCR</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-emerald-500 rounded-sm inline-block" /> Chữ ký số</span>
                  </div>
                </div>
                <GroupedBarChart data={monthlyDocs} xKey="m" series={[
                  { key: "docs", label: "Văn bản", color: "#3b82f6" },
                  { key: "ocr", label: "OCR", color: "#8b5cf6" },
                  { key: "signs", label: "Chữ ký số", color: "#10b981" },
                ]} height={260} />
              </motion.div>
              <motion.div className="bg-white rounded-xl border border-gray-200 p-5"
                initial={{ x: 15, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.45 }}>
                <h3 className="font-semibold text-gray-800 mb-4">Phân bổ trạng thái công văn đến</h3>
                {statusDist.length === 0 ? (
                  <p className="py-20 text-center text-xs text-gray-400">Chưa có công văn đến nào.</p>
                ) : (
                  <>
                    <ResponsiveContainer width="100%" height={170}>
                      <PieChart>
                        <Pie data={statusDist} cx="50%" cy="50%" outerRadius={60} dataKey="value" paddingAngle={2}>
                          {statusDist.map(slice => <Cell key={slice.name} fill={slice.color} />)}
                        </Pie>
                        <Tooltip contentStyle={{ borderRadius: 8, fontSize: 11 }} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="space-y-1 mt-1 max-h-[70px] overflow-y-auto">
                      {statusDist.map(slice => (
                        <div key={slice.name} className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: slice.color }} />
                            <span className="text-gray-600 truncate">{slice.name}</span>
                          </div>
                          <span className="font-medium text-gray-700">{slice.value}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </motion.div>
            </div>
            <motion.div className="bg-white rounded-xl border border-gray-200 p-5"
              initial={{ y: 15, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }}>
              <div className="flex items-center gap-2 mb-4">
                <Activity className="w-4 h-4 text-gray-500" />
                <h3 className="font-semibold text-gray-800">Hoạt động hệ thống theo giờ (hôm nay)</h3>
                <div className="ml-auto flex items-center gap-3 text-xs text-gray-500">
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2 bg-blue-500 rounded-sm inline-block" /> Tổng sự kiện</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2 bg-green-500 rounded-sm inline-block" /> Thao tác công văn</span>
                </div>
              </div>
              <LineChart data={systemUsage} xKey="t"
                series={[{ key: "events", label: "Tổng sự kiện", color: "#3b82f6" }, { key: "documents", label: "Thao tác công văn", color: "#10b981" }]}
                height={160} />
            </motion.div>
          </motion.div>
        )}

        {tab === "reports" && (
          <motion.div key="reports" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              {[
                { label: "Văn bản tháng này", value: "", numVal: (monthly.at(-1)?.den ?? 0) + (monthly.at(-1)?.di ?? 0), change: `${monthly.at(-1)?.den ?? 0} đến · ${monthly.at(-1)?.di ?? 0} đi`, icon: <FileText className="w-5 h-5" />, color: "bg-blue-100 text-blue-600" },
                { label: "Lượt OCR tháng này", value: "", numVal: ocrByMonth.at(-1)?.jobs ?? 0, change: `độ tin cậy TB ${ocrByMonth.at(-1)?.acc ?? 0}%`, icon: <Bot className="w-5 h-5" />, color: "bg-purple-100 text-purple-600" },
                { label: "Ký số tháng này", value: "", numVal: signsByMonth.at(-1) ?? 0, change: `${signedCount} văn bản đã ký`, icon: <Shield className="w-5 h-5" />, color: "bg-green-100 text-green-600" },
                { label: "Phòng ban có việc", value: "", numVal: deptDocs.length, change: `trên ${departments.length} phòng ban`, icon: <Users className="w-5 h-5" />, color: "bg-amber-100 text-amber-600" },
              ].map((k, i) => (
                <motion.div key={k.label} className="bg-white rounded-xl border border-gray-200 p-4"
                  initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.07 }}
                  whileHover={{ y: -3, boxShadow: "0 8px 24px rgba(0,0,0,0.09)" }}>
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${k.color}`}>{k.icon}</div>
                  <div className="text-2xl font-bold text-gray-900">{k.numVal !== null ? <CountUp to={k.numVal} /> : k.value}</div>
                  <div className="text-xs text-gray-500 mt-0.5">{k.label}</div>
                  <div className="text-xs text-gray-500 font-medium mt-1 flex items-center gap-1">
                    <TrendingUp className="w-3 h-3 text-green-600" /> {k.change}
                  </div>
                </motion.div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
              <motion.div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-5"
                initial={{ x: -15, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.35 }}>
                <h3 className="font-semibold text-gray-800 mb-3 text-sm">Văn bản đến / đi theo tháng</h3>
                <div className="flex items-center gap-3 text-xs text-gray-500 mb-2">
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: "#3b82f6" }} />Văn bản đến</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: "#10b981" }} />Văn bản đi</span>
                </div>
                <GroupedBarChart data={monthlyInOut} series={[
                  { key: "inbound", label: "Văn bản đến", color: "#3b82f6" },
                  { key: "outbound", label: "Văn bản đi", color: "#10b981" },
                ]} height={260} />
              </motion.div>
              <motion.div className="bg-white rounded-xl border border-gray-200 p-5"
                initial={{ x: 15, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.4 }}>
                <h3 className="font-semibold text-gray-800 mb-3 text-sm">Phân bổ theo phòng ban</h3>
                <ResponsiveContainer width="100%" height={170}>
                  <PieChart>
                    <Pie data={deptDocs} cx="50%" cy="50%" outerRadius={60} dataKey="value" paddingAngle={2}>
                      {deptDocs.map(e => <Cell key={e.name} fill={e.color} />)}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 8, fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-1 mt-2">
                  {deptDocs.map(d => (
                    <div key={d.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5">
                        <div className="w-2 h-2 rounded-sm" style={{ backgroundColor: d.color }} />
                        <span className="text-gray-600">{d.name}</span>
                      </div>
                      <span className="font-medium text-gray-700">{d.value}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <motion.div className="bg-white rounded-xl border border-gray-200 p-5"
                initial={{ y: 15, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.45 }}>
                <h3 className="font-semibold text-gray-800 mb-3 text-sm">Khối lượng văn bản theo tháng</h3>
                <AreaChart
                  data={monthlyDocs}
                  series={[{ key: "docs", label: "Tổng văn bản", color: "#3b82f6" }]}
                  height={210}
                />
              </motion.div>
              <motion.div className="bg-white rounded-xl border border-gray-200 p-5"
                initial={{ y: 15, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }}>
                <h3 className="font-semibold text-gray-800 mb-3 text-sm">Độ chính xác OCR theo tháng (%)</h3>
                <LineChart data={ocrAccuracy} series={[{ key: "acc", label: "Độ chính xác", color: "#8b5cf6" }]}
                  height={210} yMin={80} yMax={100} yUnit="%" />
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
