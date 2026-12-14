import { useMemo, useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Bot, AlertCircle, CheckCircle, Zap, Eye, X, Calendar, Timer, Inbox } from "lucide-react";
import { useActivity, type OcrJobRecord } from "../../context/ActivityContext";
import { checkServerOcr, type ServerOcrInfo } from "../../services/ocrLazy";

// Hàng đợi OCR lấy từ ActivityContext: mỗi lần văn thư chạy OCR (Tesseract trình duyệt
// hoặc PaddleOCR + VietOCR trên server) đều tạo một bản ghi job thật tại đây.

const statusConf: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  COMPLETED: { label: "Hoàn thành", color: "bg-green-100 text-green-700", icon: <CheckCircle className="w-3.5 h-3.5" /> },
  FAILED: { label: "Lỗi", color: "bg-red-100 text-red-700", icon: <AlertCircle className="w-3.5 h-3.5" /> },
};

function OCRDetailPanel({ job, onClose }: { readonly job: OcrJobRecord; readonly onClose: () => void }) {
  const sc = statusConf[job.status];
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-purple-100 rounded-xl flex items-center justify-center">
              <Bot className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 text-sm">{job.fileName}</h3>
              <p className="text-xs text-gray-400 font-mono">{job.id}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng hộp thoại" className="p-1.5 rounded-lg hover:bg-gray-100"><X className="w-4 h-4 text-gray-500" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-400 mb-1">Trạng thái</p>
              <span className={`flex items-center gap-1.5 w-fit text-xs font-medium px-2 py-0.5 rounded-full ${sc.color}`}>
                {sc.icon} {sc.label}
              </span>
            </div>
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-400 mb-0.5 flex items-center gap-1"><Timer className="w-3 h-3" /> Thời gian xử lý</p>
              <p className="text-sm font-medium text-gray-800 font-mono">{(job.durationMs / 1000).toFixed(1)}s</p>
            </div>
            <div className="bg-gray-50 rounded-xl p-3 col-span-2">
              <p className="text-xs text-gray-400 mb-0.5">Engine</p>
              <p className="text-sm font-medium text-gray-800">{job.engine}</p>
            </div>
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-400 mb-0.5 flex items-center gap-1"><Calendar className="w-3 h-3" /> Thời điểm chạy</p>
              <p className="text-sm font-medium text-gray-800 font-mono">{job.timestamp}</p>
            </div>
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-400 mb-0.5">Người thực hiện</p>
              <p className="text-sm font-medium text-gray-800">{job.triggeredBy}</p>
            </div>
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-400 mb-0.5">Công văn liên quan</p>
              <p className="text-sm font-medium text-gray-800">{job.documentRef || "—"}</p>
            </div>
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-400 mb-0.5">Trường bóc tách được</p>
              <p className="text-sm font-medium text-gray-800">{job.extractedFieldCount} / 5 trường</p>
            </div>
          </div>

          {job.confidence !== undefined && job.confidence > 0 && (
            <div className="bg-green-50 border border-green-100 rounded-xl p-3">
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-xs font-semibold text-green-700">Độ tin cậy OCR (engine trả về)</p>
                <span className="text-sm font-bold text-green-700">{job.confidence}%</span>
              </div>
              <div className="h-2 bg-green-100 rounded-full overflow-hidden">
                <motion.div className="h-full bg-green-500 rounded-full"
                  initial={{ width: 0 }} animate={{ width: `${job.confidence}%` }} transition={{ duration: 0.8 }} />
              </div>
            </div>
          )}

          {job.error && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0" />
              <p className="text-xs text-red-700">{job.error}</p>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-gray-100 flex items-center">
          <button type="button" onClick={onClose} className="ml-auto border border-gray-200 text-gray-600 px-4 py-2 rounded-xl text-sm font-medium hover:bg-gray-50">Đóng</button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function OCRManagement() {
  const { ocrJobs } = useActivity();
  const [filter, setFilter] = useState<"all" | "COMPLETED" | "FAILED">("all");
  const [detailJob, setDetailJob] = useState<OcrJobRecord | null>(null);
  const [serverOcr, setServerOcr] = useState<ServerOcrInfo>({ available: false });

  useEffect(() => {
    let cancelled = false;
    checkServerOcr().then(info => !cancelled && setServerOcr(info));
    return () => { cancelled = true; };
  }, []);

  const filtered = useMemo(
    () => ocrJobs.filter(job => filter === "all" || job.status === filter),
    [ocrJobs, filter],
  );

  const completed = ocrJobs.filter(job => job.status === "COMPLETED");
  const stats = {
    total: ocrJobs.length,
    completed: completed.length,
    error: ocrJobs.filter(job => job.status === "FAILED").length,
    avgConfidence: completed.length
      ? Math.round(completed.reduce((sum, job) => sum + (job.confidence || 0), 0) / completed.length * 10) / 10
      : 0,
    avgDuration: completed.length
      ? Math.round(completed.reduce((sum, job) => sum + job.durationMs, 0) / completed.length / 100) / 10
      : 0,
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <motion.div className="mb-6" initial={{ y: -15, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <h1 className="text-xl font-bold text-gray-900">Quản lý OCR</h1>
        <p className="text-gray-500 text-sm mt-0.5">Lịch sử các lần nhận dạng thật · độ tin cậy · thời gian xử lý</p>
      </motion.div>

      {/* Trạng thái engine */}
      <motion.div className="bg-white rounded-xl border border-gray-200 p-4 mb-5 flex flex-wrap items-center gap-4"
        initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 }}>
        <div className="w-10 h-10 bg-green-100 rounded-xl flex items-center justify-center">
          <Zap className="w-5 h-5 text-green-600" />
        </div>
        <div className="min-w-0">
          <div className="font-semibold text-gray-900 text-sm">Engine khả dụng</div>
          <div className="text-xs text-gray-600 mt-0.5 leading-relaxed">
            <span className="inline-flex items-center gap-1 mr-3">
              <span className="w-2 h-2 bg-green-500 rounded-full" /> Tesseract WASM (trình duyệt, tiếng Việt)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className={`w-2 h-2 rounded-full ${serverOcr.available ? "bg-green-500" : "bg-gray-300"}`} />
              {serverOcr.available
                ? `${serverOcr.detector} + ${serverOcr.recognizer}`
                : "OCR Service (PaddleOCR + VietOCR) — chưa chạy"}
            </span>
          </div>
        </div>
        <div className="ml-auto text-right">
          <div className="text-xs text-gray-500">Độ tin cậy trung bình thực tế</div>
          <div className="font-bold text-gray-900">{stats.avgConfidence ? `${stats.avgConfidence}%` : "—"}</div>
        </div>
      </motion.div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-5">
        {[
          { label: "Tổng lượt OCR", v: stats.total, c: "text-gray-800" },
          { label: "Thành công", v: stats.completed, c: "text-green-600" },
          { label: "Lỗi", v: stats.error, c: "text-red-600" },
          { label: "Độ tin cậy TB", v: stats.avgConfidence ? `${stats.avgConfidence}%` : "—", c: "text-blue-600" },
          { label: "Thời gian TB", v: stats.avgDuration ? `${stats.avgDuration}s` : "—", c: "text-indigo-600" },
        ].map((s, i) => (
          <motion.div key={s.label} className="bg-white rounded-xl border border-gray-200 p-3.5 text-center"
            initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.06 }}>
            <div className={`text-2xl font-bold ${s.c}`}>{s.v}</div>
            <div className="text-xs text-gray-500 mt-0.5">{s.label}</div>
          </motion.div>
        ))}
      </div>

      <motion.div className="bg-white rounded-xl border border-gray-200 overflow-hidden"
        initial={{ y: 15, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 }}>
        <div className="px-5 py-3.5 border-b border-gray-100 flex items-center gap-3">
          <h3 className="font-semibold text-gray-900 text-sm">Lịch sử OCR</h3>
          <div className="flex items-center gap-1 ml-2 bg-gray-50 border border-gray-200 rounded-xl p-1">
            {(["all", "COMPLETED", "FAILED"] as const).map(f => (
              <button key={f} type="button" onClick={() => setFilter(f)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${filter === f ? "bg-white shadow-sm text-gray-800" : "text-gray-500 hover:text-gray-700"}`}>
                {f === "all" ? "Tất cả" : statusConf[f].label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-16 text-center">
            <div className="w-14 h-14 bg-gray-100 rounded-2xl mx-auto flex items-center justify-center">
              <Inbox className="w-7 h-7 text-gray-400" />
            </div>
            <p className="text-sm font-semibold text-gray-700 mt-4">Chưa có lượt OCR nào</p>
            <p className="text-xs text-gray-400 mt-1">
              Bản ghi xuất hiện sau khi văn thư chạy OCR ở màn “Tiếp nhận công văn”.
            </p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs">
                <th className="text-left px-5 py-3 font-medium">Thời điểm</th>
                <th className="text-left px-4 py-3 font-medium">Tệp</th>
                <th className="text-left px-4 py-3 font-medium">Engine</th>
                <th className="text-left px-4 py-3 font-medium">Độ tin cậy</th>
                <th className="text-left px-4 py-3 font-medium">Trường bóc tách</th>
                <th className="text-left px-4 py-3 font-medium">Thời gian</th>
                <th className="text-left px-4 py-3 font-medium">Trạng thái</th>
                <th className="text-left px-4 py-3 font-medium">Người dùng</th>
                <th className="text-left px-4 py-3 font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((job, i) => {
                const sc = statusConf[job.status];
                return (
                  <motion.tr key={job.id} role="button" tabIndex={0}
                    className="border-t border-gray-50 hover:bg-gray-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.04 }}
                    onClick={() => setDetailJob(job)}
                    onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setDetailJob(job); } }}>
                    <td className="px-5 py-3 font-mono text-xs text-gray-500">{job.timestamp}</td>
                    <td className="px-4 py-3 font-medium text-gray-800 max-w-[180px] truncate">{job.fileName}</td>
                    <td className="px-4 py-3 text-xs text-gray-600 max-w-[220px] truncate">{job.engine}</td>
                    <td className="px-4 py-3 w-32">
                      {job.confidence ? (
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                            <motion.div className="h-full rounded-full bg-green-500"
                              initial={{ width: 0 }} animate={{ width: `${job.confidence}%` }} transition={{ duration: 0.8 }} />
                          </div>
                          <span className="text-xs text-gray-600 w-10">{job.confidence}%</span>
                        </div>
                      ) : <span className="text-xs text-gray-400">—</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600">{job.extractedFieldCount}/5</td>
                    <td className="px-4 py-3 text-xs text-gray-500 font-mono">{(job.durationMs / 1000).toFixed(1)}s</td>
                    <td className="px-4 py-3">
                      <span className={`flex items-center gap-1.5 w-fit text-xs font-medium px-2 py-0.5 rounded-full ${sc.color}`}>
                        {sc.icon} {sc.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600">{job.triggeredBy}</td>
                    <td className="px-4 py-3">
                      <button type="button" onClick={event => { event.stopPropagation(); setDetailJob(job); }}
                        className="text-xs text-blue-600 flex items-center gap-1 hover:underline">
                        <Eye className="w-3 h-3" /> Chi tiết
                      </button>
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        )}
      </motion.div>

      <AnimatePresence>
        {detailJob && <OCRDetailPanel job={detailJob} onClose={() => setDetailJob(null)} />}
      </AnimatePresence>
    </div>
  );
}
