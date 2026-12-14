// Phong bì mật / công văn đích danh đang chờ CHÍNH NGƯỜI ĐANG ĐĂNG NHẬP xác nhận.
//
// Đặt trên đầu bảng điều khiển của mọi vai trò, vì người được gửi đích danh có thể
// là bất kỳ ai — chuyên viên, trưởng phòng, lãnh đạo. Nếu chỉ để trong một màn
// riêng thì người nhận phải nhớ vào đó xem, mà chuỗi bàn giao đứt ở chặng cuối là
// hỏng đúng thứ nó sinh ra để chứng minh.
//
// Không có chặng nào chờ thì component KHÔNG hiện gì — bảng điều khiển không nên
// có một khối trống thường trực.
import { useEffect, useState } from "react";
import { ShieldAlert, Check, X } from "lucide-react";
import { api } from "../../services/apiClient";
import type { ChangBanGiao } from "../../services/apiClient";

const NHAN_NIEM_PHONG: Record<string, string> = {
  NGUYEN_VEN: "còn nguyên",
  RACH: "ĐÃ RÁCH",
  KHONG_NIEM_PHONG: "không niêm phong",
};

export default function ChoToiNhan() {
  const [ds, setDs] = useState<ChangBanGiao[]>([]);
  const [dangGui, setDangGui] = useState("");
  const [loi, setLoi] = useState("");

  const nap = () => {
    api.fetchChoToiNhan().then(setDs).catch(() => { /* chưa nối được máy chủ thì ẩn khối này */ });
  };
  useEffect(nap, []);

  const xacNhan = async (id: string, ketQua: "DA_NHAN" | "TU_CHOI") => {
    setDangGui(id);
    setLoi("");
    try {
      await api.xacNhanBanGiao(id, ketQua);
      setDs(current => current.filter(c => c.id !== id));
    } catch (e) {
      setLoi(e instanceof Error ? e.message : "Không xác nhận được.");
    } finally {
      setDangGui("");
    }
  };

  if (!ds.length) return null;

  return (
    <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 p-4">
      <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-rose-800">
        <ShieldAlert className="h-4 w-4" />
        {ds.length} phong bì đang chờ bạn xác nhận đã nhận
      </p>
      {loi && <p className="mb-2 rounded-lg bg-white px-2.5 py-2 text-xs text-red-700">{loi}</p>}
      <ul className="space-y-2">
        {ds.map(c => (
          <li key={c.id} className="rounded-xl border border-rose-200 bg-white p-3">
            <p className="text-sm font-medium text-gray-900">
              {c.code_number || "(chưa có số)"} — {c.title_summary}
            </p>
            <p className="mt-0.5 text-xs text-gray-600">
              Từ {c.sender_name || "—"} · người giao: {c.from_name}
              {c.envelope_no ? ` · phong bì ${c.envelope_no}` : ""}
              {c.seal_status ? ` · niêm phong ${NHAN_NIEM_PHONG[c.seal_status] || c.seal_status}` : ""}
            </p>
            {c.note && <p className="mt-0.5 text-xs italic text-gray-500">{c.note}</p>}
            {/* Từ chối cũng phải ghi được: nhận nhầm người hay phong bì rách là
                chuyện có thật, và ép người nhận bấm "đã nhận" cho xong thì sổ bàn
                giao ghi lại một điều không đúng. */}
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                disabled={dangGui === c.id}
                onClick={() => xacNhan(c.id, "DA_NHAN")}
                className="flex items-center gap-1 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" /> Xác nhận đã nhận
              </button>
              <button
                type="button"
                disabled={dangGui === c.id}
                onClick={() => xacNhan(c.id, "TU_CHOI")}
                className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
              >
                <X className="h-3.5 w-3.5" /> Từ chối
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
