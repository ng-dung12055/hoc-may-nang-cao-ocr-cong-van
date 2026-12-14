// Thu hồi / đính chính / thay thế một công văn đi ĐÃ PHÁT HÀNH.
//
// Bản đã phát hành không sửa và không xoá: nó đã ra khỏi đơn vị và đang nằm ở nơi
// khác rồi, xoá trong sổ chỉ làm sổ không khớp thực tế. Thu hồi là ghi thêm một sự
// kiện lên trên, và Nghị định 30/2020/NĐ-CP đòi phải có lý do — nên ô lý do là bắt
// buộc chứ không phải tùy chọn.
import { useState } from "react";
import { Undo2 } from "lucide-react";
import { api } from "../../services/apiClient";
import { useRole } from "../../context/RoleContext";
import type { OutboundDoc } from "../../context/DocumentContext";

const LOAI = [
  { ma: "DA_THU_HOI", chu: "Thu hồi" },
  { ma: "DA_DINH_CHINH", chu: "Đính chính" },
  { ma: "DA_THAY_THE", chu: "Thay thế" },
];

const NHAN: Record<string, string> = {
  DA_THU_HOI: "ĐÃ THU HỒI",
  DA_DINH_CHINH: "ĐÃ ĐÍNH CHÍNH",
  DA_THAY_THE: "ĐÃ THAY THẾ",
};

export default function ThuHoiCongVan({ doc, onXong }: Readonly<{ doc: OutboundDoc; onXong: () => void }>) {
  const { user } = useRole();
  const [mo, setMo] = useState(false);
  const [loai, setLoai] = useState("DA_THU_HOI");
  const [lyDo, setLyDo] = useState("");
  const [dangGui, setDangGui] = useState(false);
  const [loi, setLoi] = useState("");

  const daPhatHanh = ["DA_PHAT_HANH", "DA_GUI", "LUU_TRU"].includes(doc.current_status);
  const duocThuHoi = ["vtdv", "ld", "admin"].includes(user?.role || "") && daPhatHanh;

  if (doc.recallStatus) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-3">
        <p className="text-xs font-semibold text-red-800">{NHAN[doc.recallStatus] || doc.recallStatus}</p>
        {doc.recallReason && <p className="mt-1 text-xs text-red-700">Lý do: {doc.recallReason}</p>}
        {doc.recalledBy && <p className="mt-0.5 text-xs text-red-600">Người thực hiện: {doc.recalledBy}</p>}
        <p className="mt-1 text-[11px] italic text-red-600">
          Bản đã phát hành vẫn giữ nguyên trong sổ — văn bản đã ra khỏi đơn vị nên sổ phải phản ánh đúng việc đó.
        </p>
      </div>
    );
  }

  if (!duocThuHoi) return null;

  const gui = async () => {
    setDangGui(true);
    setLoi("");
    try {
      await api.thuHoiCongVan(doc.id, loai, lyDo.trim());
      setMo(false);
      setLyDo("");
      onXong();
    } catch (e) {
      setLoi(e instanceof Error ? e.message : "Máy chủ từ chối yêu cầu này");
    } finally {
      setDangGui(false);
    }
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3">
      <div className="mb-2 flex items-center gap-2">
        <Undo2 className="h-4 w-4 text-gray-500" />
        <p className="text-xs font-semibold text-gray-700">Thu hồi văn bản đã phát hành</p>
      </div>
      {!mo && (
        <button
          type="button"
          onClick={() => setMo(true)}
          className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
        >
          Thu hồi / đính chính / thay thế
        </button>
      )}
      {mo && (
        <div className="space-y-2">
          <div className="flex gap-2">
            {LOAI.map(l => (
              <button
                key={l.ma}
                type="button"
                onClick={() => setLoai(l.ma)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  loai === l.ma ? "border-red-400 bg-red-50 text-red-700" : "border-gray-300 text-gray-600"
                }`}
              >
                {l.chu}
              </button>
            ))}
          </div>
          <label className="block text-xs text-gray-600" htmlFor="thu-hoi-ly-do">
            Lý do (bắt buộc theo Nghị định 30)
            <textarea
              id="thu-hoi-ly-do"
              value={lyDo}
              onChange={e => setLyDo(e.target.value)}
              rows={2}
              placeholder="Ví dụ: sai căn cứ pháp lý"
              className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={dangGui || !lyDo.trim()}
              onClick={gui}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              Xác nhận
            </button>
            <button
              type="button"
              onClick={() => { setMo(false); setLoi(""); }}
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
