import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { useNavigate } from "react-router";
import { CheckCircle, FileText } from "lucide-react";
import {
  useDocuments, INBOUND_STATUS_LABELS, OUTBOUND_STATUS_LABELS, PRIORITY_LABELS,
  BUOC_TIEP_THEO_DEN, BUOC_TIEP_THEO_DI, TRANG_THAI_DA_XONG,
} from "../../context/DocumentContext";
import { parseTimestamp } from "../../utils/datetime";

/** Mốc của bước xử lý gần nhất — thứ quyết định hồ sơ nào "mới" với người duyệt. */
function mocMoiNhat(doc: { workflow: { timestamp: string }[] }): number {
  const cuoi = doc.workflow[doc.workflow.length - 1];
  return parseTimestamp(cuoi?.timestamp)?.getTime() ?? 0;
}

/**
 * Chờ duyệt lên đầu, trong mỗi nhóm thì mới nhất trước.
 *
 * Trước đây bảng giữ nguyên thứ tự máy chủ trả về, nên công văn Trưởng phòng vừa
 * trình nằm lẫn đâu đó giữa những hồ sơ đã xong từ tuần trước — Lãnh đạo mở màn phê
 * duyệt ra không thấy gì mới (List bug P2 #24).
 */
function sapXepChoDuyet<T extends { current_status: string; workflow: { timestamp: string }[] }>(
  ds: T[],
  trangThaiCho: string,
): T[] {
  return [...ds].sort((a, b) => {
    const choA = a.current_status === trangThaiCho ? 0 : 1;
    const choB = b.current_status === trangThaiCho ? 0 : 1;
    if (choA !== choB) return choA - choB;
    return mocMoiNhat(b) - mocMoiNhat(a);
  });
}

const priorityColor: Record<string, string> = {
  khan: "bg-red-100 text-red-600",
  quan_trong: "bg-orange-100 text-orange-600",
  thuong: "bg-gray-100 text-gray-500",
};

// ── Main component ────────────────────────────────────────────────────────────
export default function ApproveDocuments() {
  const navigate = useNavigate();
  const { inbound, outbound } = useDocuments();
  const [activeTab, setActiveTab] = useState<"incoming" | "outgoing">("incoming");
  /**
   * Mặc định chỉ hiện việc CẦN LÃNH ĐẠO. Bản cũ liệt kê mọi công văn ở mọi trạng
   * thái, dòng nào cũng có "Xem chi tiết", nên Lãnh đạo mở một công văn còn đang chờ
   * ghi sổ cấp 2 rồi đi tìm chỗ ký (List bug P2 #25). Việc chưa tới lượt mình thì
   * không nên nằm lẫn với việc đang chờ mình.
   */
  const [chiViecCuaToi, setChiViecCuaToi] = useState(true);

  const pendingIn = inbound.filter(d => d.current_status === "CHO_DUYET_LD").length;
  const pendingOut = outbound.filter(d => d.current_status === "CHO_DUYET_DON_VI").length;
  const inboundSap = useMemo(() => sapXepChoDuyet(inbound, "CHO_DUYET_LD"), [inbound]);
  const outboundSap = useMemo(() => sapXepChoDuyet(outbound, "CHO_DUYET_DON_VI"), [outbound]);
  const inboundHien = chiViecCuaToi ? inboundSap.filter(d => d.current_status === "CHO_DUYET_LD") : inboundSap;
  const outboundHien = chiViecCuaToi ? outboundSap.filter(d => d.current_status === "CHO_DUYET_DON_VI") : outboundSap;


  const inStatusColor: Record<string, string> = {
    CHO_DUYET_LD: "bg-amber-100 text-amber-700",
    DANG_XU_LY: "bg-blue-100 text-blue-700",
    HOAN_TAT: "bg-green-100 text-green-700",
  };
  const outStatusColor: Record<string, string> = {
    CHO_DUYET_DON_VI: "bg-amber-100 text-amber-700",
    CHO_KY_SO: "bg-blue-100 text-blue-700",
    CHO_PHAT_HANH_GIAY: "bg-teal-100 text-teal-700",
    DU_THAO: "bg-gray-100 text-gray-500",
  };

  return (
    <div className="flex h-full overflow-hidden">
      <div className="flex-1 flex flex-col min-w-0">
        <div className="px-6 py-4 bg-white border-b border-gray-200">
          <h1 className="text-lg font-bold text-gray-900">Phê duyệt văn bản</h1>
          <p className="text-gray-500 text-xs mt-0.5">Duyệt kết quả công văn đến khi được Trưởng phòng trình · Duyệt và ký công văn đi</p>
        </div>

        <div className="flex flex-wrap items-center gap-1 px-6 py-3 bg-white border-b border-gray-100">
          <button onClick={() => setActiveTab("incoming")}
            className={`text-xs px-4 py-1.5 rounded-lg font-medium transition-colors ${activeTab === "incoming" ? "bg-amber-500 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>
            Công văn đến {pendingIn > 0 && <span className="ml-1 bg-red-500 text-white rounded-full text-[10px] px-1.5">{pendingIn}</span>}
          </button>
          <button onClick={() => setActiveTab("outgoing")}
            className={`text-xs px-4 py-1.5 rounded-lg font-medium transition-colors ${activeTab === "outgoing" ? "bg-green-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>
            Công văn đi {pendingOut > 0 && <span className="ml-1 bg-red-500 text-white rounded-full text-[10px] px-1.5">{pendingOut}</span>}
          </button>
          <div className="ml-auto flex items-center gap-1 rounded-lg bg-gray-100 p-0.5">
            <button
              type="button"
              onClick={() => setChiViecCuaToi(true)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${chiViecCuaToi ? "bg-white text-gray-800 shadow-sm" : "text-gray-500"}`}
            >
              Cần tôi duyệt ({activeTab === "incoming" ? pendingIn : pendingOut})
            </button>
            <button
              type="button"
              onClick={() => setChiViecCuaToi(false)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${chiViecCuaToi ? "text-gray-500" : "bg-white text-gray-800 shadow-sm"}`}
            >
              Tất cả ({activeTab === "incoming" ? inbound.length : outbound.length})
            </button>
          </div>
        </div>
        {chiViecCuaToi && (activeTab === "incoming" ? pendingIn : pendingOut) === 0 && (
          <div className="mx-6 mt-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs leading-relaxed text-blue-900">
            {activeTab === "incoming"
              ? <>Chưa có công văn đến nào được Trưởng phòng trình. Công văn đến chỉ tới Lãnh đạo <strong>sau khi Trưởng phòng duyệt kết quả và bấm "Trình Lãnh đạo"</strong> — khi đó nút "Phê duyệt &amp; ký số" hiện ở màn chi tiết. Bấm "Tất cả" để xem các công văn đang ở bước khác và ai đang giữ.</>
              : <>Chưa có công văn đi nào chờ duyệt cấp đơn vị. Bấm "Tất cả" để xem các dự thảo đang ở bước khác.</>}
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          {activeTab === "incoming" ? (
            <>
              {inboundHien.length === 0 ? (
                <div className="text-center py-20 text-gray-400">
                  <FileText className="w-10 h-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">{chiViecCuaToi ? "Không có công văn đến nào đang chờ Lãnh đạo duyệt" : "Không có công văn nào"}</p>
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-gray-500 text-xs border-b border-gray-100 sticky top-0">
                      <th className="text-left px-5 py-3 font-medium">Số hiệu</th>
                      <th className="text-left px-4 py-3 font-medium">Tiêu đề</th>
                      <th className="text-left px-4 py-3 font-medium">Nơi gửi</th>
                      <th className="text-left px-4 py-3 font-medium">Ưu tiên</th>
                      <th className="text-left px-4 py-3 font-medium">Trạng thái</th>
                      <th className="text-left px-4 py-3 font-medium">Đang ở bước</th>
                      <th className="text-left px-4 py-3 font-medium">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inboundHien.map((doc, index) => (
                      <motion.tr key={doc.id}
                        initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.04, duration: 0.3 }}
                        onClick={() => navigate(`/ld/documents/incoming/${doc.id}`)}
                        className="border-t border-gray-50 hover:bg-amber-50/30 cursor-pointer transition-colors">
                        <td className="px-5 py-3 font-mono text-xs text-blue-600 font-semibold">{doc.refNo}</td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-medium text-gray-800 truncate max-w-[200px]">{doc.title}</p>
                          <p className="text-[10px] text-gray-400">{doc.from} · {doc.date}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-500">{doc.from}</td>
                        <td className="px-4 py-3">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${priorityColor[doc.priority]}`}>{PRIORITY_LABELS[doc.priority]}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${inStatusColor[doc.current_status] || "bg-gray-100 text-gray-500"}`}>
                            {INBOUND_STATUS_LABELS[doc.current_status]}
                          </span>
                        </td>
                        <td className={`px-4 py-3 text-xs ${doc.current_status === "CHO_DUYET_LD" ? "font-semibold text-amber-700" : TRANG_THAI_DA_XONG.has(doc.current_status) ? "text-gray-400" : "text-gray-600"}`}>
                          {BUOC_TIEP_THEO_DEN[doc.current_status]}
                        </td>
                        <td className="px-4 py-3">
                          <button onClick={event => { event.stopPropagation(); navigate(`/ld/documents/incoming/${doc.id}`); }}
                            className={`text-xs px-3 py-1.5 rounded-lg flex items-center gap-1 ${doc.current_status === "CHO_DUYET_LD" ? "bg-amber-500 text-white hover:bg-amber-600" : "border border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
                            <CheckCircle className="w-3 h-3" /> {doc.current_status === "CHO_DUYET_LD" ? "Phê duyệt & ký số" : "Xem chi tiết"}
                          </button>
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          ) : (
            <>
              {outboundHien.length === 0 ? (
                <div className="text-center py-20 text-gray-400">
                  <FileText className="w-10 h-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">{chiViecCuaToi ? "Không có công văn đi nào đang chờ Lãnh đạo duyệt" : "Không có công văn nào"}</p>
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-gray-500 text-xs border-b border-gray-100 sticky top-0">
                      <th className="text-left px-5 py-3 font-medium">Số hiệu</th>
                      <th className="text-left px-4 py-3 font-medium">Tiêu đề</th>
                      <th className="text-left px-4 py-3 font-medium">Người soạn</th>
                      <th className="text-left px-4 py-3 font-medium">Loại</th>
                      <th className="text-left px-4 py-3 font-medium">Trạng thái</th>
                      <th className="text-left px-4 py-3 font-medium">Đang ở bước</th>
                      <th className="text-left px-4 py-3 font-medium">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {outboundHien.map((doc, index) => (
                      <motion.tr key={doc.id}
                        initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.04, duration: 0.3 }}
                        onClick={() => navigate(`/ld/documents/outgoing/${doc.id}`)}
                        className="border-t border-gray-50 hover:bg-green-50/30 cursor-pointer transition-colors">
                        <td className="px-5 py-3 font-mono text-xs text-green-600 font-semibold">{doc.refNo}</td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-medium text-gray-800 truncate max-w-[200px]">{doc.title}</p>
                          <p className="text-[10px] text-gray-400">{doc.author} · {doc.date}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-500">{doc.author}</td>
                        <td className="px-4 py-3">
                          <span className="text-xs px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium">{doc.type}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${outStatusColor[doc.current_status] || "bg-gray-100 text-gray-500"}`}>
                            {OUTBOUND_STATUS_LABELS[doc.current_status]}
                          </span>
                        </td>
                        <td className={`px-4 py-3 text-xs ${doc.current_status === "CHO_DUYET_DON_VI" ? "font-semibold text-green-700" : TRANG_THAI_DA_XONG.has(doc.current_status) ? "text-gray-400" : "text-gray-600"}`}>
                          {BUOC_TIEP_THEO_DI[doc.current_status]}
                        </td>
                        <td className="px-4 py-3">
                          <button onClick={event => { event.stopPropagation(); navigate(`/ld/documents/outgoing/${doc.id}`); }}
                            className={`text-xs px-3 py-1.5 rounded-lg flex items-center gap-1 ${doc.current_status === "CHO_DUYET_DON_VI" ? "bg-green-600 text-white hover:bg-green-700" : "border border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
                            <CheckCircle className="w-3 h-3" /> {doc.current_status === "CHO_DUYET_DON_VI" ? "Đọc & xem xét" : "Xem chi tiết"}
                          </button>
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
        </div>
      </div>

    </div>
  );
}
