import { motion } from "motion/react";
import { Download, TrendingUp, FileInput, FileOutput, Bot, Clock } from "lucide-react";
import { CountUp } from "../shared/animations";
import {
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip
} from "recharts";
import { GroupedBarChart, LineChart } from "../shared/SVGCharts";
import { useDocuments } from "../../context/DocumentContext";
import { useActivity } from "../../context/ActivityContext";
import {
  inboundStatusDistribution,
  documentsByMonth,
  documentsByWeekday,
  ocrSeriesByMonth,
  buildDocumentReportRows,
  exportCsv,
} from "../../utils/reportData";

export default function VTDVReports() {
  const { inbound, outbound } = useDocuments();
  const { ocrJobs } = useActivity();
  const totalIn = inbound.length;
  const totalOut = outbound.length;
  const done = inbound.filter(d => d.current_status === "HOAN_TAT" || d.current_status === "LUU_TRU").length;
  const ocrDone = inbound.filter(d => d.ocrConfidence).length;

  // Toàn bộ số liệu biểu đồ suy ra từ dữ liệu công văn và hàng đợi OCR thật
  const statusDist = inboundStatusDistribution(inbound);
  const monthlyData = documentsByMonth(inbound, outbound);
  const weekData = documentsByWeekday(inbound, outbound);
  const ocrStats = ocrSeriesByMonth(ocrJobs);

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <motion.div className="mb-6" initial={{ y: -15, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Báo cáo — Văn thư đơn vị</h1>
            <p className="text-gray-500 text-sm mt-0.5">Thống kê công văn đến/đi · OCR · Tiến độ xử lý</p>
          </div>
          <button
            type="button"
            onClick={() => exportCsv(
              `bao-cao-van-thu-${new Date().toISOString().slice(0, 10)}.csv`,
              buildDocumentReportRows(inbound, outbound),
            )}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700"
          >
            <Download className="w-4 h-4" /> Xuất báo cáo CSV
          </button>
        </div>
      </motion.div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Tổng CV đến", value: totalIn, icon: <FileInput className="w-5 h-5" />, color: "bg-blue-100 text-blue-600", change: `${monthlyData.at(-1)?.den ?? 0} trong tháng này` },
          { label: "Tổng CV đi", value: totalOut, icon: <FileOutput className="w-5 h-5" />, color: "bg-green-100 text-green-600", change: `${monthlyData.at(-1)?.di ?? 0} trong tháng này` },
          { label: "CV đã qua OCR", value: ocrDone, icon: <Bot className="w-5 h-5" />, color: "bg-purple-100 text-purple-600", change: `${ocrJobs.length} lượt chạy OCR` },
          { label: "Hoàn tất xử lý", value: done, icon: <Clock className="w-5 h-5" />, color: "bg-amber-100 text-amber-600", change: `${totalIn ? Math.round(done / totalIn * 100) : 0}% tổng CV đến` },
        ].map((k, i) => (
          <motion.div key={k.label} className="bg-white rounded-xl border border-gray-200 p-4"
            initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.07 }}
            whileHover={{ y: -3, boxShadow: "0 8px 24px rgba(0,0,0,0.09)" }} whileTap={{ scale: 0.97 }}>
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${k.color}`}>{k.icon}</div>
            <div className="text-2xl font-bold text-gray-900"><CountUp to={k.value} /></div>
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
          <h3 className="font-semibold text-gray-800 mb-4 text-sm">Công văn đến - đi theo tháng (6 tháng gần nhất)</h3>
          <div className="flex items-center gap-3 text-xs text-gray-500 mb-2">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: "#3b82f6" }} />CV đến</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: "#10b981" }} />CV đi</span>
          </div>
          <GroupedBarChart
            data={monthlyData}
            series={[
              { key: "den", label: "CV đến", color: "#3b82f6" },
              { key: "di", label: "CV đi", color: "#10b981" },
            ]}
            height={260}
          />
        </motion.div>
        <motion.div className="bg-white rounded-xl border border-gray-200 p-5"
          initial={{ x: 15, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.4 }}>
          <h3 className="font-semibold text-gray-800 mb-4 text-sm">Phân bổ trạng thái CV đến</h3>
          <ResponsiveContainer width="100%" height={170}>
            <PieChart>
              <Pie data={statusDist} cx="50%" cy="50%" outerRadius={60} dataKey="value" paddingAngle={2}>
                {statusDist.map(e => <Cell key={e.name} fill={e.color} />)}
              </Pie>
              <Tooltip contentStyle={{ borderRadius: 8, fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="space-y-1 mt-1">
            {statusDist.map(d => (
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
          <h3 className="font-semibold text-gray-800 mb-4 text-sm">Công văn theo ngày trong tuần</h3>
          <GroupedBarChart
            data={weekData}
            series={[
              { key: "den", label: "Đến", color: "#3b82f6" },
              { key: "di", label: "Đi", color: "#10b981" },
            ]}
            height={210}
            xKey="day"
          />
        </motion.div>
        <motion.div className="bg-white rounded-xl border border-gray-200 p-5"
          initial={{ y: 15, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }}>
          <h3 className="font-semibold text-gray-800 mb-4 text-sm">OCR — Số lượt chạy & Độ tin cậy thực tế</h3>
          <div className="flex items-center gap-3 text-xs text-gray-500 mb-2">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: "#8b5cf6" }} />Lượt OCR</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: "#10b981" }} />Độ tin cậy TB</span>
          </div>
          {ocrJobs.length === 0 ? (
            <p className="py-16 text-center text-xs text-gray-400">
              Chưa có lượt OCR nào được ghi nhận. Biểu đồ cập nhật ngay sau khi chạy OCR ở màn Tiếp nhận công văn.
            </p>
          ) : (
            <LineChart
              data={ocrStats}
              series={[
                { key: "jobs", label: "Lượt OCR", color: "#8b5cf6" },
                { key: "acc", label: "Độ tin cậy TB", color: "#10b981" },
              ]}
              height={210}
            />
          )}
        </motion.div>
      </div>
    </div>
  );
}
