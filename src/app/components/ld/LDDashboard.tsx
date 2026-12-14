import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useNavigate } from "react-router";
import { CheckSquare, PenTool, Send, Archive, Clock, Download, TrendingUp, FileText, BarChart2, Activity } from "lucide-react";
import { CountUp, PulseDot } from "../shared/animations";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import { GroupedBarChart, AreaChart, HorizontalGroupedBarChart } from "../shared/SVGCharts";
import { useDocuments, PRIORITY_LABELS } from "../../context/DocumentContext";
import { useActivity } from "../../context/ActivityContext";
import {
  documentsByMonth,
  signaturesByMonth,
  approvalsSeriesByMonth,
  parseVietnameseDate,
  buildDocumentReportRows,
  exportCsv,
} from "../../utils/reportData";
import ChoToiNhan from "../shared/ChoToiNhan";

const TYPE_COLORS = ["#3b82f6", "#8b5cf6", "#10b981", "#f59e0b", "#ef4444", "#14b8a6", "#ec4899"];

/**
 * Biến động so với tháng trước, tính từ chính hai điểm dữ liệu liền kề.
 *
 * Trước đây ba ô KPI của báo cáo điều hành in cứng "+15%", "+8%", "+12%" kèm mũi
 * tên xanh và dòng "so với tháng trước" — ba con số không đến từ đâu cả. Tháng
 * trước bằng 0 thì không có tỷ lệ phần trăm nào đúng, nên hiện "—".
 */
function bienDongThang(hienTai: number, thangTruoc: number): { text: string; up: boolean } | null {
  if (thangTruoc === 0) return hienTai === 0 ? null : { text: "mới phát sinh", up: true };
  const delta = Math.round(((hienTai - thangTruoc) / thangTruoc) * 100);
  if (delta === 0) return { text: "không đổi", up: true };
  return { text: `${delta > 0 ? "+" : ""}${delta}%`, up: delta > 0 };
}

const priorityColor: Record<string, string> = {
  khan: "bg-red-100 text-red-600",
  quan_trong: "bg-orange-100 text-orange-600",
  thuong: "bg-gray-100 text-gray-500",
};

type Tab = "dashboard" | "reports";

export default function LDDashboard() {
  const navigate = useNavigate();
  const { inbound, outbound } = useDocuments();
  const [tab, setTab] = useState<Tab>("dashboard");

  const { auditLogs } = useActivity();

  // Số liệu biểu đồ suy ra từ công văn và nhật ký thật
  const monthly = documentsByMonth(inbound, outbound);
  const signsByMonth = signaturesByMonth(auditLogs);
  const approvalsByMonth = approvalsSeriesByMonth(auditLogs);
  const monthlyApprovals = monthly.map((point, index) => ({
    m: point.m,
    approved: approvalsByMonth[index]?.approved ?? 0,
    rejected: approvalsByMonth[index]?.rejected ?? 0,
    signed: signsByMonth[index] ?? 0,
  }));
  const signTrend = monthly.map((point, index) => ({
    m: point.m,
    digital: signsByMonth[index] ?? 0,
    paper: approvalsByMonth[index]?.paper ?? 0,
  }));

  // Phân bổ theo loại văn bản thật — giá trị là SỐ LƯỢNG văn bản (không phải %),
  // và gộp cả công văn đến lẫn công văn đi nên nhãn phải nói đúng như vậy.
  const typeCounts = new Map<string, number>();
  for (const doc of [...inbound, ...outbound]) {
    typeCounts.set(doc.type, (typeCounts.get(doc.type) || 0) + 1);
  }
  const docTypeDist = [...typeCounts.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([name, value], index) => ({ name, value, color: TYPE_COLORS[index % TYPE_COLORS.length] }));

  // Tiến độ theo phòng ban: đúng hạn vs quá hạn (so hạn xử lý với hôm nay)
  const deptStats = new Map<string, { ontime: number; late: number }>();
  for (const doc of inbound) {
    if (!doc.assignedDept) continue;
    const bucket = deptStats.get(doc.assignedDept) || { ontime: 0, late: 0 };
    const deadline = parseVietnameseDate(doc.deadline);
    const finished = doc.current_status === "HOAN_TAT" || doc.current_status === "LUU_TRU";
    if (!finished && deadline && deadline.getTime() < Date.now()) bucket.late += 1;
    else bucket.ontime += 1;
    deptStats.set(doc.assignedDept, bucket);
  }
  const deptPerformance = [...deptStats.entries()].map(([dept, stat]) => {
    const total = stat.ontime + stat.late || 1;
    return {
      dept,
      ontime: Math.round(stat.ontime / total * 100),
      late: Math.round(stat.late / total * 100),
    };
  });

  const waitApproveIn = inbound.filter(d => d.current_status === "CHO_DUYET_LD").length;
  const waitApproveOut = outbound.filter(d => d.current_status === "CHO_DUYET_DON_VI").length;
  const waitSign = outbound.filter(d => d.current_status === "CHO_KY_SO").length;
  // Nhãn nói "tổng" vì phép đếm này là theo TRẠNG THÁI hiện tại, không lọc tháng
  const totalSigned = outbound.filter(d => d.current_status === "DA_KY_SO" || d.current_status === "DA_PHAT_HANH" || d.current_status === "DA_GUI").length;
  const pendingApprove = inbound.filter(d => d.current_status === "CHO_DUYET_LD").length;

  // Số liệu THEO THÁNG lấy từ chuỗi thời gian thật trong utils/reportData.ts
  const approvedThisMonth = approvalsByMonth.at(-1)?.approved ?? 0;
  const approvedLastMonth = approvalsByMonth.at(-2)?.approved ?? 0;
  const signedThisMonth = signsByMonth.at(-1) ?? 0;
  const signedLastMonth = signsByMonth.at(-2) ?? 0;
  const inboundThisMonth = Number(monthly.at(-1)?.den ?? 0);
  const inboundLastMonth = Number(monthly.at(-2)?.den ?? 0);

  const kpis = [
    { label: "Kết quả CV đến chờ duyệt", numericValue: waitApproveIn, urgent: waitApproveIn > 0, icon: <CheckSquare className="w-5 h-5" />, to: "/ld/approve" },
    { label: "CV đi chờ duyệt", numericValue: waitApproveOut, urgent: waitApproveOut > 0, icon: <Send className="w-5 h-5" />, to: "/ld/approve" },
    { label: "Chờ ký số", numericValue: waitSign, urgent: waitSign > 0, icon: <PenTool className="w-5 h-5" />, to: "/ld/sign" },
    { label: "Đã ký số (tổng)", numericValue: totalSigned, urgent: false, icon: <Archive className="w-5 h-5" />, to: "/ld/sign" },
  ];

  const pendingIn = inbound.filter(d => d.current_status === "CHO_DUYET_LD").slice(0, 5);

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <ChoToiNhan />
      <motion.div className="mb-6" initial={{ y: -15, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Executive Dashboard — Lãnh đạo đơn vị</h1>
            <p className="text-gray-500 text-sm mt-0.5">Phê duyệt · Ký số · Báo cáo điều hành</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 bg-gray-100 rounded-xl p-1">
              <button onClick={() => setTab("dashboard")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${tab === "dashboard" ? "bg-white shadow-sm text-gray-800" : "text-gray-500 hover:text-gray-700"}`}>
                <Activity className="w-3.5 h-3.5" /> Dashboard
              </button>
              <button onClick={() => setTab("reports")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${tab === "reports" ? "bg-white shadow-sm text-gray-800" : "text-gray-500 hover:text-gray-700"}`}>
                <BarChart2 className="w-3.5 h-3.5" /> Báo cáo điều hành
              </button>
            </div>
            {tab === "reports" && (
              <button
                type="button"
                onClick={() => exportCsv(
                  `bao-cao-lanh-dao-${new Date().toISOString().slice(0, 10)}.csv`,
                  buildDocumentReportRows(inbound, outbound),
                )}
                className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-indigo-700"
              >
                <Download className="w-4 h-4" /> Xuất báo cáo CSV
              </button>
            )}
          </div>
        </div>
      </motion.div>

      {/* KPIs always shown */}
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

      <AnimatePresence mode="wait">
        {tab === "dashboard" && (
          <motion.div key="dashboard" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-5">
              <motion.div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-5"
                initial={{ x: -15, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.35 }}>
                <h3 className="font-semibold text-gray-800 mb-4 text-sm">Hiệu suất xử lý theo phòng ban (toàn bộ hồ sơ đang có)</h3>
                <div className="flex items-center gap-3 text-xs text-gray-500 mb-2">
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: "#10b981" }} />Hoàn thành</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: "#ef4444" }} />Quá hạn</span>
                </div>
                <HorizontalGroupedBarChart
                  data={deptPerformance}
                  series={[
                    { key: "ontime", label: "Đúng hạn", color: "#10b981" },
                    { key: "late", label: "Trễ hạn", color: "#ef4444" },
                  ]}
                  height={235}
                  yKey="dept"
                />
              </motion.div>
              <motion.div className="bg-white rounded-xl border border-gray-200 p-5"
                initial={{ x: 15, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.4 }}>
                <h3 className="font-semibold text-gray-800 mb-4 text-sm">Phân loại văn bản (đến và đi)</h3>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={docTypeDist} cx="50%" cy="50%" outerRadius={60} dataKey="value" paddingAngle={2}>
                      {docTypeDist.map((e) => <Cell key={e.name} fill={e.color} />)}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: 8,
                        fontSize: 11,
                        backgroundColor: "var(--chart-tooltip-bg)",
                        borderColor: "var(--chart-tooltip-border)",
                        color: "var(--chart-tooltip-text)",
                      }}
                      labelStyle={{ color: "var(--chart-tooltip-text)" }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-1 mt-1">
                  {docTypeDist.map((d) => (
                    <div key={d.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: d.color }} /><span className="text-gray-600">{d.name}</span></div>
                      <span className="font-medium">{d.value} văn bản</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            </div>

            <motion.div className="bg-white rounded-xl border border-gray-200 overflow-hidden"
              initial={{ y: 15, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.45 }}>
              <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {pendingIn.length > 0 && <PulseDot />}
                  <h3 className="font-semibold text-gray-800 text-sm">Kết quả công văn đến chờ phê duyệt ({pendingIn.length})</h3>
                </div>
                <button onClick={() => navigate("/ld/approve")} className="text-xs text-blue-600 hover:underline">Xem tất cả</button>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-500 text-xs">
                    <th className="text-left px-5 py-2.5 font-medium">Số hiệu</th>
                    <th className="text-left px-4 py-2.5 font-medium">Tiêu đề</th>
                    <th className="text-left px-4 py-2.5 font-medium">Nơi gửi</th>
                    <th className="text-left px-4 py-2.5 font-medium">Ưu tiên</th>
                    <th className="text-left px-4 py-2.5 font-medium">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingIn.length === 0 ? (
                    <tr><td colSpan={5} className="px-5 py-8 text-center text-gray-400 text-xs">Không có văn bản chờ phê duyệt</td></tr>
                  ) : pendingIn.map((d, index) => (
                    <motion.tr key={d.id} className="border-t border-gray-50 hover:bg-gray-50"
                      initial={{ opacity: 0, x: -8 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: index * 0.04, duration: 0.3 }}>
                      <td className="px-5 py-3 font-mono text-xs text-blue-600 font-semibold">{d.refNo}</td>
                      <td className="px-4 py-3 text-gray-800 text-xs max-w-xs truncate">{d.title}</td>
                      <td className="px-4 py-3 text-xs text-gray-500">{d.from}</td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${priorityColor[d.priority]}`}>{PRIORITY_LABELS[d.priority]}</span>
                      </td>
                      <td className="px-4 py-3">
                        <button onClick={() => navigate(`/ld/documents/incoming/${d.id}`)} className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700">Duyệt kết quả</button>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </motion.div>
          </motion.div>
        )}

        {tab === "reports" && (
          <motion.div key="reports" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            {/* Reports KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              {[
                { label: "Đã phê duyệt (tháng này)", value: approvedThisMonth, icon: <CheckSquare className="w-5 h-5" />, color: "bg-green-100 text-green-600", change: bienDongThang(approvedThisMonth, approvedLastMonth) },
                { label: "Chữ ký số (tháng này)", value: signedThisMonth, icon: <PenTool className="w-5 h-5" />, color: "bg-indigo-100 text-indigo-600", change: bienDongThang(signedThisMonth, signedLastMonth) },
                { label: "Chờ phê duyệt hiện tại", value: pendingApprove, icon: <Clock className="w-5 h-5" />, color: "bg-amber-100 text-amber-600", change: null },
                { label: "Công văn đến (tháng này)", value: inboundThisMonth, icon: <FileText className="w-5 h-5" />, color: "bg-blue-100 text-blue-600", change: bienDongThang(inboundThisMonth, inboundLastMonth) },
              ].map((k, i) => (
                <motion.div key={k.label} className="bg-white rounded-xl border border-gray-200 p-4"
                  initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.07 }}
                  whileHover={{ y: -3, boxShadow: "0 8px 24px rgba(0,0,0,0.09)" }}>
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${k.color}`}>{k.icon}</div>
                  <div className="text-2xl font-bold text-gray-900"><CountUp to={k.value} /></div>
                  <div className="text-xs text-gray-500 mt-0.5">{k.label}</div>
                  {k.change ? (
                    <div className={`text-xs font-medium mt-1 flex items-center gap-1 ${k.change.up ? "text-green-600" : "text-red-600"}`}>
                      <TrendingUp className={`w-3 h-3 ${k.change.up ? "" : "rotate-180"}`} /> {k.change.text} so với tháng trước
                    </div>
                  ) : (
                    <div className="text-xs text-gray-400 mt-1">— chưa đủ dữ liệu tháng trước</div>
                  )}
                </motion.div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
              <motion.div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-5"
                initial={{ x: -15, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.35 }}>
                <h3 className="font-semibold text-gray-800 mb-3 text-sm">Phê duyệt / Từ chối / Ký số theo tháng</h3>
                <div className="flex items-center gap-3 text-xs text-gray-500 mb-2">
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: "#10b981" }} />Phê duyệt</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: "#ef4444" }} />Từ chối</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: "#6366f1" }} />Ký số</span>
                </div>
                <GroupedBarChart data={monthlyApprovals} series={[
                  { key: "approved", label: "Phê duyệt", color: "#10b981" },
                  { key: "rejected", label: "Từ chối", color: "#ef4444" },
                  { key: "signed", label: "Ký số", color: "#6366f1" },
                ]} height={260} />
              </motion.div>
              <motion.div className="bg-white rounded-xl border border-gray-200 p-5"
                initial={{ x: 15, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.4 }}>
                <h3 className="font-semibold text-gray-800 mb-3 text-sm">Cơ cấu loại văn bản (đến và đi)</h3>
                <ResponsiveContainer width="100%" height={170}>
                  <PieChart>
                    <Pie data={docTypeDist} cx="50%" cy="50%" outerRadius={60} dataKey="value" paddingAngle={2}>
                      {docTypeDist.map(e => <Cell key={e.name} fill={e.color} />)}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: 8,
                        fontSize: 11,
                        backgroundColor: "var(--chart-tooltip-bg)",
                        borderColor: "var(--chart-tooltip-border)",
                        color: "var(--chart-tooltip-text)",
                      }}
                      labelStyle={{ color: "var(--chart-tooltip-text)" }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-1 mt-2">
                  {docTypeDist.map(d => (
                    <div key={d.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5">
                        <div className="w-2 h-2 rounded-sm" style={{ backgroundColor: d.color }} />
                        <span className="text-gray-600">{d.name}</span>
                      </div>
                      <span className="font-medium text-gray-700">{d.value} văn bản</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <motion.div className="bg-white rounded-xl border border-gray-200 p-5"
                initial={{ y: 15, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.45 }}>
                <h3 className="font-semibold text-gray-800 mb-3 text-sm">Xu hướng ký số vs ký giấy</h3>
                <div className="flex items-center gap-3 text-xs text-gray-500 mb-2">
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: "#6366f1" }} />Ký số điện tử</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: "#f59e0b" }} />Ký giấy</span>
                </div>
                <AreaChart data={signTrend} series={[
                  { key: "digital", label: "Ký số điện tử", color: "#6366f1" },
                  { key: "paper", label: "Ký giấy", color: "#f59e0b" },
                ]} height={220} />
              </motion.div>
              <motion.div className="bg-white rounded-xl border border-gray-200 p-5"
                initial={{ y: 15, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }}>
                <h3 className="font-semibold text-gray-800 mb-3 text-sm">Tỷ lệ xử lý đúng hạn theo phòng ban (%)</h3>
                <div className="flex items-center gap-3 text-xs text-gray-500 mb-2">
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: "#10b981" }} />Đúng hạn</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: "#ef4444" }} />Trễ hạn</span>
                </div>
                <HorizontalGroupedBarChart data={deptPerformance} series={[
                  { key: "ontime", label: "Đúng hạn", color: "#10b981" },
                  { key: "late", label: "Trễ hạn", color: "#ef4444" },
                ]} height={220} yKey="dept" />
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
