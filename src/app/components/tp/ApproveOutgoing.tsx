import { useState } from "react";
import { CheckCircle, FileText } from "lucide-react";
import { useNavigate } from "react-router";
import { useDocuments, OUTBOUND_STATUS_LABELS } from "../../context/DocumentContext";
import type { OutboundStatus } from "../../context/DocumentContext";

const statusColor: Record<string, string> = {
  DU_THAO: "bg-gray-100 text-gray-500",
  CHO_DUYET_PHONG: "bg-amber-100 text-amber-700",
  CHO_DUYET_DON_VI: "bg-blue-100 text-blue-700",
};

const FILTER_OPTIONS: { key: OutboundStatus | "all"; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "CHO_DUYET_PHONG", label: "Chờ duyệt" },
  { key: "CHO_DUYET_DON_VI", label: "Đã trình LD" },
  { key: "DU_THAO", label: "Dự thảo" },
];

export default function ApproveOutgoing() {
  const navigate = useNavigate();
  const { outbound } = useDocuments();
  const [filter, setFilter] = useState<OutboundStatus | "all">("all");

  const relevantDocs = outbound.filter(d =>
    d.current_status === "CHO_DUYET_PHONG" ||
    d.current_status === "CHO_DUYET_DON_VI" ||
    d.current_status === "DU_THAO"
  );

  const filtered = filter === "all" ? relevantDocs : relevantDocs.filter(d => d.current_status === filter);
  const pendingCount = relevantDocs.filter(d => d.current_status === "CHO_DUYET_PHONG").length;

  return (
    <div className="flex h-full overflow-hidden">
      <div className="flex-1 flex flex-col min-w-0">
        <div className="px-6 py-4 bg-white border-b border-gray-200">
          <h1 className="text-lg font-bold text-gray-900">Duyệt công văn đi — Trưởng phòng</h1>
          <p className="text-gray-500 text-xs mt-0.5">Kiểm tra nội dung · Phê duyệt cấp phòng · Trình Lãnh đạo ký</p>
        </div>

        <div className="flex gap-1 px-6 py-3 bg-white border-b border-gray-100 flex-wrap">
          {FILTER_OPTIONS.map(({ key, label }) => {
            const count = key === "all" ? relevantDocs.length : relevantDocs.filter(d => d.current_status === key).length;
            return (
              <button key={key} onClick={() => setFilter(key)}
                className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${filter === key ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>
                {label}
                {key === "CHO_DUYET_PHONG" && pendingCount > 0
                  ? <span className="ml-1 bg-red-500 text-white rounded-full text-[10px] px-1.5">{pendingCount}</span>
                  : <span className={`ml-1 text-[10px] ${filter === key ? "text-white/70" : "text-gray-400"}`}>{count}</span>
                }
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="text-center py-20 text-gray-400">
              <FileText className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">Không có văn bản nào</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-gray-500 text-xs border-b border-gray-100 sticky top-0">
                  <th className="text-left px-5 py-3 font-medium">Số hiệu</th>
                  <th className="text-left px-4 py-3 font-medium">Tiêu đề</th>
                  <th className="text-left px-4 py-3 font-medium">Người soạn</th>
                  <th className="text-left px-4 py-3 font-medium">Loại</th>
                  <th className="text-left px-4 py-3 font-medium">Nơi nhận</th>
                  <th className="text-left px-4 py-3 font-medium">Trạng thái</th>
                  <th className="text-left px-4 py-3 font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(doc => (
                  <tr key={doc.id}
                    onClick={() => navigate(`/tp/documents/outgoing/${doc.id}`)}
                    className="border-t border-gray-50 hover:bg-blue-50/30 cursor-pointer transition-colors">
                    <td className="px-5 py-3 font-mono text-xs text-green-600 font-semibold">{doc.refNo}</td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-gray-800 truncate max-w-[180px]">{doc.title}</p>
                      <p className="text-[10px] text-gray-400">{doc.author} · {doc.date}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500">{doc.author}</td>
                    <td className="px-4 py-3">
                      <span className="text-xs px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium">{doc.type}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500">{doc.recipient}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColor[doc.current_status] || "bg-gray-100 text-gray-500"}`}>
                        {OUTBOUND_STATUS_LABELS[doc.current_status]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button onClick={event => { event.stopPropagation(); navigate(`/tp/documents/outgoing/${doc.id}`); }}
                        className={`text-xs px-3 py-1.5 rounded-lg flex items-center gap-1 ${doc.current_status === "CHO_DUYET_PHONG" ? "bg-blue-600 text-white hover:bg-blue-700" : "border border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
                        <CheckCircle className="w-3 h-3" /> {doc.current_status === "CHO_DUYET_PHONG" ? "Đọc & xem xét" : "Xem chi tiết"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

    </div>
  );
}
