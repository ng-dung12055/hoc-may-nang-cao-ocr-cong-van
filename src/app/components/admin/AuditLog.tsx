import { useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Search, Activity, Shield, AlertTriangle, User, Download, Eye, X, FileClock } from "lucide-react";
import { isToday } from "../../utils/datetime";
import { useActivity, type AuditEntry } from "../../context/ActivityContext";
import { useModalDialog } from "../../hooks/useModalDialog";
import { api } from "../../services/apiClient";

// Nhật ký lấy trực tiếp từ ActivityContext: mỗi thao tác nghiệp vụ (ghi sổ, phân công,
// duyệt, ký số, xác minh chữ ký, đăng nhập...) đều ghi một bản ghi tại đây.
type LogEntry = AuditEntry;

const statusConfig = {
  success: { label: "Thành công", color: "bg-green-100 text-green-700" },
  warning: { label: "Cảnh báo", color: "bg-amber-100 text-amber-700" },
  error: { label: "Lỗi", color: "bg-red-100 text-red-700" },
};

const actionIcon = (action: string) => {
  if (action.includes("LOGIN")) return <User className="w-3.5 h-3.5" />;
  if (action.includes("SIGN") || action.includes("APPROVE")) return <Shield className="w-3.5 h-3.5" />;
  if (action.includes("DELETE") || action.includes("FAIL")) return <AlertTriangle className="w-3.5 h-3.5" />;
  return <Activity className="w-3.5 h-3.5" />;
};

export default function AuditLog() {
  const { auditLogs, auditTotal, loadMoreAuditLogs } = useActivity();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "success" | "warning" | "error">("all");
  const [selectedLog, setSelectedLog] = useState<LogEntry | null>(null);
  // Kết quả kiểm chuỗi băm. Trước đây tuyến này chỉ gọi được bằng curl — một cơ chế
  // chống sửa mà người vận hành không bấm được thì trên thực tế không ai chạy.
  const [chuoi, setChuoi] = useState<Awaited<ReturnType<typeof api.kiemChuoiNhatKy>> | null>(null);
  const [dangKiem, setDangKiem] = useState(false);
  const [loiKiem, setLoiKiem] = useState("");

  const kiemChuoi = async () => {
    setDangKiem(true); setLoiKiem(""); setChuoi(null);
    try {
      setChuoi(await api.kiemChuoiNhatKy());
    } catch (e) {
      setLoiKiem(e instanceof Error ? e.message : "Không kiểm được chuỗi nhật ký");
    } finally {
      setDangKiem(false);
    }
  };
  const detailDialogRef = useRef<HTMLElement>(null);
  useModalDialog(detailDialogRef, () => setSelectedLog(null), Boolean(selectedLog));
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");

  const filtered = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase("vi");
    return auditLogs
      .filter(log => statusFilter === "all" || log.status === statusFilter)
      .filter(log =>
        !keyword ||
        log.actor.toLocaleLowerCase("vi").includes(keyword) ||
        log.action.toLocaleLowerCase("vi").includes(keyword) ||
        log.entityId.toLocaleLowerCase("vi").includes(keyword) ||
        log.detail.toLocaleLowerCase("vi").includes(keyword),
      );
  }, [auditLogs, search, statusFilter]);

  // Đếm theo mốc epoch, không so tiền tố chuỗi: nhãn thời gian có dạng
  // "20:27:55 09/08/2026" (giờ đứng trước) nên tiền tố ngày không bao giờ khớp
  // và ô này luôn hiện 0 dù nhật ký có hàng trăm bản ghi của hôm nay.
  const todayCount = auditLogs.filter(log => isToday(log.sortKey || log.timestamp)).length;
  const alertCount = auditLogs.filter(log => log.status !== "success").length;
  const signatureCount = auditLogs.filter(log => log.action === "SIGN" || log.action === "VERIFY_SIGNATURE").length;

  const exportLogs = () => {
    const escape = (value: string) => `"${value.replaceAll('"', '""')}"`;
    const rows = [
      ["Thời gian", "Người dùng", "Vai trò", "Hành động", "Đối tượng", "Loại", "Kết quả", "Mô tả"],
      ...filtered.map(log => [log.timestamp, log.actor, log.roleLabel, log.action, log.entityId, log.entityType, statusConfig[log.status].label, log.detail]),
    ];
    const csv = "\uFEFF" + rows.map(row => row.map(escape).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "nhat-ky-he-thong.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <motion.div className="mb-6" initial={{ y: -15, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <h1 className="text-xl font-bold text-gray-900">Nhật ký Hệ thống</h1>
        <p className="text-gray-500 text-sm mt-0.5">
          Audit log ghi tự động từ mọi thao tác nghiệp vụ · đang xem {auditLogs.length}
          {auditTotal > auditLogs.length ? ` trên tổng ${auditTotal}` : ""} bản ghi
        </p>
      </motion.div>

      <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-gray-800">Kiểm toàn vẹn nhật ký</p>
            <p className="mt-0.5 text-xs text-gray-500">
              Mỗi dòng được băm nối vào dòng trước. Sửa hay xoá một dòng ở giữa sẽ làm đứt mắt xích.
            </p>
          </div>
          <button
            type="button"
            onClick={kiemChuoi}
            disabled={dangKiem}
            className="rounded-lg bg-gray-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {dangKiem ? "Đang kiểm…" : "Kiểm chuỗi ngay"}
          </button>
        </div>

        {loiKiem && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{loiKiem}</p>}

        {chuoi && (
          <div className="mt-3 space-y-2">
            <div className={`rounded-lg px-3 py-2 text-xs ${chuoi.nguyenVen ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
              <p className="font-semibold">
                {chuoi.nguyenVen ? "Chuỗi nguyên vẹn" : "CHUỖI ĐÃ ĐỨT — nhật ký bị can thiệp"}
              </p>
              <p className="mt-0.5">{chuoi.soDongCoChuoi} dòng nằm trong chuỗi</p>
              {chuoi.gay && (
                <p className="mt-1">
                  Đứt tại dòng {chuoi.gay.id} · {chuoi.gay.luc} · {chuoi.gay.hanhDong} · {chuoi.gay.nguoi} — {chuoi.gay.lyDo}
                </p>
              )}
            </div>
            {/* Nói ra phần KHÔNG được canh. Người đọc thấy "nguyên vẹn" rất dễ hiểu là
                cả quyển sổ đều an toàn, trong khi các dòng ghi trước lúc bật cơ chế
                thì sửa vẫn không ai biết. */}
            {chuoi.soDongNgoaiChuoi > 0 && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{chuoi.phamVi}</p>
            )}
            {chuoi.matXichCuoi && (
              <p className="break-all font-mono text-[11px] text-gray-500">Mắt xích cuối: {chuoi.matXichCuoi}</p>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Tổng sự kiện", value: auditLogs.length, icon: <Activity className="w-5 h-5" />, color: "bg-blue-100 text-blue-600" },
          { label: "Sự kiện hôm nay", value: todayCount, icon: <FileClock className="w-5 h-5" />, color: "bg-indigo-100 text-indigo-600" },
          { label: "Cảnh báo / lỗi", value: alertCount, icon: <AlertTriangle className="w-5 h-5" />, color: "bg-amber-100 text-amber-600" },
          { label: "Ký & xác minh chữ ký", value: signatureCount, icon: <Shield className="w-5 h-5" />, color: "bg-green-100 text-green-600" },
        ].map((s, i) => (
          <motion.div key={s.label} className="bg-white rounded-xl border border-gray-200 p-4"
            initial={{ y: 15, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.06 }}>
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${s.color}`}>{s.icon}</div>
            <div className="text-2xl font-bold text-gray-900">{s.value}</div>
            <div className="text-xs text-gray-500">{s.label}</div>
          </motion.div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3 flex-wrap">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Tìm kiếm..."
              className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20" />
          </div>
          <div className="flex gap-1">
            {(["all", "success", "warning", "error"] as const).map(key => (
              <button key={key} onClick={() => setStatusFilter(key)}
                className={`text-xs px-3 py-1.5 rounded-lg font-medium ${statusFilter === key ? "bg-gray-800 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>
                {key === "all" ? "Tất cả" : statusConfig[key].label}
              </button>
            ))}
          </div>
          <button type="button" onClick={exportLogs} className="flex items-center gap-2 bg-gray-700 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-gray-800 ml-auto">
            <Download className="w-4 h-4" /> Xuất log
          </button>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 text-gray-500 text-xs">
              <th className="text-left px-5 py-3 font-medium">Thời gian</th>
              <th className="text-left px-4 py-3 font-medium">Người dùng</th>
              <th className="text-left px-4 py-3 font-medium">Hành động</th>
              <th className="text-left px-4 py-3 font-medium">Đối tượng</th>
              <th className="text-left px-4 py-3 font-medium">Loại</th>
              <th className="text-left px-4 py-3 font-medium">Mô tả</th>
              <th className="text-left px-4 py-3 font-medium">Kết quả</th>
              <th className="px-4 py-3 font-medium text-center">Xem</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(log => (
              <tr
                key={log.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedLog(log)}
                onKeyDown={event => {
                  if (event.key === "Enter" || event.key === " ") setSelectedLog(log);
                }}
                className={`border-t border-gray-50 cursor-pointer hover:bg-blue-50/50 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-400 ${log.status === "error" ? "bg-red-50/20" : log.status === "warning" ? "bg-amber-50/20" : ""}`}
              >
                <td className="px-5 py-3 font-mono text-xs text-gray-500">{log.timestamp}</td>
                <td className="px-4 py-3">
                  <div className="text-xs font-medium text-gray-800">{log.actor}</div>
                  <div className="text-[10px] text-gray-400">{log.roleLabel}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5 text-xs font-mono font-semibold text-indigo-600">
                    {actionIcon(log.action)} {log.action}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs text-gray-600">{log.entityId}</td>
                <td className="px-4 py-3 font-mono text-[10px] text-gray-400">{log.entityType}</td>
                <td className="px-4 py-3 text-xs text-gray-500 max-w-xs truncate">{log.detail}</td>
                <td className="px-4 py-3">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusConfig[log.status].color}`}>
                    {statusConfig[log.status].label}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <button
                    type="button"
                    onClick={event => { event.stopPropagation(); setSelectedLog(log); }}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                    aria-label={`Xem chi tiết sự kiện ${log.action}`}
                    title="Xem chi tiết"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Nhật ký nạp theo trang: máy chủ chỉ trả 200 bản ghi mới nhất mỗi lượt để
          không kéo cả nghìn dòng về trình duyệt, còn lại nạp thêm khi cần tra cứu. */}
      {auditTotal > auditLogs.length && (
        <div className="mt-4 flex flex-col items-center gap-2">
          <button
            type="button"
            disabled={loadingMore}
            onClick={async () => {
              setLoadingMore(true);
              setLoadError("");
              try {
                await loadMoreAuditLogs();
              } catch (error) {
                setLoadError(error instanceof Error ? error.message : "Không nạp được nhật ký cũ hơn.");
              } finally {
                setLoadingMore(false);
              }
            }}
            className="rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-60"
          >
            {loadingMore ? "Đang nạp..." : `Nạp thêm bản ghi cũ hơn (còn ${auditTotal - auditLogs.length})`}
          </button>
          {loadError && <p className="text-xs text-red-600">{loadError}</p>}
        </div>
      )}

      {selectedLog && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/45 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          onMouseDown={event => event.target === event.currentTarget && setSelectedLog(null)}
        >
          <motion.section
            ref={detailDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-detail-title"
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
          >
            <div className="flex items-start justify-between border-b border-gray-100 px-5 py-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Sự kiện {selectedLog.action}</p>
                <h2 id="audit-detail-title" className="mt-1 text-base font-bold text-gray-900">Chi tiết nhật ký hệ thống</h2>
              </div>
              <button type="button" onClick={() => setSelectedLog(null)} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100" aria-label="Đóng">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
              {[
                ["Thời gian", selectedLog.timestamp],
                ["Người dùng", `${selectedLog.actor} · ${selectedLog.roleLabel}`],
                ["Hành động", selectedLog.action],
                ["Đối tượng", selectedLog.entityId],
                ["Loại đối tượng", selectedLog.entityType],
                ["Kết quả", statusConfig[selectedLog.status].label],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{label}</p>
                  <p className="mt-1 break-words text-sm font-medium text-gray-800">{value}</p>
                </div>
              ))}
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 sm:col-span-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Mô tả đầy đủ</p>
                <p className="mt-1 text-sm leading-6 text-gray-800">{selectedLog.detail}</p>
              </div>
            </div>
          </motion.section>
        </motion.div>
      )}
    </div>
  );
}
