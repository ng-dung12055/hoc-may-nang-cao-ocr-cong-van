// Xin gia hạn xử lý công văn đến, và duyệt yêu cầu đó.
//
// Tuyến máy chủ có sẵn từ trước nhưng không màn nào gọi tới — nghĩa là chuyên viên
// sắp trễ hạn không có cách nào xin thêm, còn trưởng phòng không biết có ai đang xin.
// Một tính năng chỉ chạy được bằng curl thì với người dùng là chưa tồn tại.
//
// Đặt ở màn chi tiết vì gia hạn luôn gắn với một hồ sơ cụ thể: người xin đang đọc
// đúng công văn mình sắp trễ, và người duyệt cần thấy hạn cũ cùng lý do ngay cạnh nhau.
import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { api } from "../../services/apiClient";
import { useRole } from "../../context/RoleContext";
import type { InboundDoc } from "../../context/DocumentContext";

const NHAN_TRANG_THAI: Record<string, { chu: string; lop: string }> = {
  CHO_DUYET: { chu: "Đang chờ duyệt", lop: "bg-amber-50 text-amber-700 border-amber-200" },
  DA_DUYET: { chu: "Đã được duyệt", lop: "bg-green-50 text-green-700 border-green-200" },
  TU_CHOI: { chu: "Đã bị từ chối", lop: "bg-red-50 text-red-700 border-red-200" },
};

export default function GiaHanXuLy({ doc, onXong }: Readonly<{ doc: InboundDoc; onXong: () => void }>) {
  const { user } = useRole();
  const [moForm, setMoForm] = useState(false);
  const [soNgay, setSoNgay] = useState("7");
  const [lyDo, setLyDo] = useState("");
  const [dangGui, setDangGui] = useState(false);
  const [loi, setLoi] = useState("");

  const toi = user?.name || "";
  const dangCho = doc.extensionStatus === "CHO_DUYET";
  // Người xin là người đang xử lý hồ sơ. Trưởng phòng cũng xin được — họ có việc của
  // họ — nhưng khi ấy phải người khác duyệt, và máy chủ chặn thật chứ không chỉ ẩn nút.
  const laNguoiXuLy = doc.assignedStaff === toi;
  const duocDuyet = ["tp", "ld", "admin"].includes(user?.role || "")
    && dangCho && doc.extensionRequestedBy !== toi;
  const xinDuoc = (laNguoiXuLy || ["tp", "cv"].includes(user?.role || "")) && !dangCho;

  if (!dangCho && !xinDuoc && !doc.extensionStatus) return null;

  const chay = async (viec: () => Promise<unknown>) => {
    setDangGui(true);
    setLoi("");
    try {
      await viec();
      setMoForm(false);
      setLyDo("");
      onXong();
    } catch (e) {
      setLoi(e instanceof Error ? e.message : "Máy chủ từ chối yêu cầu này");
    } finally {
      setDangGui(false);
    }
  };

  const nhan = doc.extensionStatus ? NHAN_TRANG_THAI[doc.extensionStatus] : null;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3">
      <div className="mb-2 flex items-center gap-2">
        <CalendarClock className="h-4 w-4 text-gray-500" />
        <p className="text-xs font-semibold text-gray-700">Gia hạn xử lý</p>
        {nhan && (
          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${nhan.lop}`}>{nhan.chu}</span>
        )}
      </div>

      <p className="text-xs text-gray-600">
        Hạn hiện tại: <strong className="font-mono">{doc.deadline || "(chưa đặt)"}</strong>
      </p>

      {doc.extensionStatus && (
        <div className="mt-1.5 rounded-lg bg-gray-50 px-2.5 py-2 text-xs text-gray-700">
          <p>
            {doc.extensionRequestedBy || "(không rõ)"} xin thêm <strong>{doc.extensionDays} ngày</strong>
          </p>
          {doc.extensionReason && <p className="mt-0.5 italic text-gray-500">Lý do: {doc.extensionReason}</p>}
          {doc.extensionDecidedBy && (
            <p className="mt-0.5 text-gray-500">
              {doc.extensionStatus === "DA_DUYET" ? "Đã duyệt" : "Đã từ chối"} bởi {doc.extensionDecidedBy}
            </p>
          )}
        </div>
      )}

      {/* Người xin không thấy nút duyệt — nhưng đó chỉ là để đỡ nhầm, chốt chặn thật
          nằm ở máy chủ: gọi thẳng API cũng bị trả 403. */}
      {duocDuyet && (
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            disabled={dangGui}
            onClick={() => chay(() => api.duyetGiaHan(doc.id, true))}
            className="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-700 disabled:opacity-50"
          >
            Duyệt · cộng {doc.extensionDays} ngày
          </button>
          <button
            type="button"
            disabled={dangGui}
            onClick={() => chay(() => api.duyetGiaHan(doc.id, false))}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Từ chối
          </button>
        </div>
      )}

      {dangCho && doc.extensionRequestedBy === toi && (
        <p className="mt-2 text-xs italic text-gray-500">
          Yêu cầu của bạn đang chờ Trưởng phòng duyệt — bạn không tự duyệt cho mình được.
        </p>
      )}

      {xinDuoc && !moForm && (
        <button
          type="button"
          onClick={() => setMoForm(true)}
          className="mt-2 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          Xin gia hạn
        </button>
      )}

      {moForm && (
        <div className="mt-2 space-y-2">
          <label className="block text-xs text-gray-600" htmlFor="gia-han-so-ngay">
            Số ngày xin thêm (1–90)
            <input
              id="gia-han-so-ngay"
              type="number"
              min={1}
              max={90}
              value={soNgay}
              onChange={e => setSoNgay(e.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs"
            />
          </label>
          <label className="block text-xs text-gray-600" htmlFor="gia-han-ly-do">
            Lý do
            <textarea
              id="gia-han-ly-do"
              value={lyDo}
              onChange={e => setLyDo(e.target.value)}
              rows={2}
              placeholder="Vì sao cần thêm thời gian?"
              className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={dangGui || !lyDo.trim()}
              onClick={() => chay(() => api.xinGiaHan(doc.id, Number(soNgay), lyDo.trim()))}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Gửi yêu cầu
            </button>
            <button
              type="button"
              onClick={() => { setMoForm(false); setLoi(""); }}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              Hủy
            </button>
          </div>
        </div>
      )}

      {loi && <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-2 text-xs text-red-700">{loi}</p>}
    </div>
  );
}
