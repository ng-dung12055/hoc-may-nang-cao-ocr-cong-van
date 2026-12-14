// Đưa công văn đang xem vào một hồ sơ công việc.
//
// Đặt ở màn chi tiết vì đây là lúc người dùng đang cầm đúng văn bản cần xếp. Bắt họ
// nhớ số hiệu rồi sang màn hồ sơ tìm lại là thêm một chỗ để chọn nhầm văn bản.
//
// Chỉ liệt kê hồ sơ ĐANG MỞ: hồ sơ đã kết thúc không nhận thêm văn bản (máy chủ trả
// 409), nên bày chúng ra chỉ để người dùng bấm vào rồi nhận lỗi.
import { useEffect, useState } from "react";
import { FolderPlus } from "lucide-react";
import { api } from "../../services/apiClient";
import type { HoSoCongViec } from "../../services/apiClient";
import OChon from "../shared/OChon";

export default function DuaVaoHoSo({ appId }: Readonly<{ appId: string }>) {
  const [ds, setDs] = useState<HoSoCongViec[]>([]);
  const [mo, setMo] = useState(false);
  const [chon, setChon] = useState("");
  const [loi, setLoi] = useState("");
  const [xong, setXong] = useState("");

  useEffect(() => {
    let con = true;
    api.fetchHoSo()
      .then(kq => { if (con) setDs(kq.filter(h => h.status === "DANG_MO")); })
      .catch(() => { /* chưa nối được máy chủ hoặc ngoài phạm vi thì ẩn khối này */ });
    return () => { con = false; };
  }, []);

  if (!ds.length) return null;

  const dua = async () => {
    setLoi(""); setXong("");
    try {
      await api.themVanBanVaoHoSo(chon, appId);
      setXong(`Đã đưa vào hồ sơ ${ds.find(h => h.id === chon)?.file_code || ""}`);
      setMo(false);
    } catch (e) {
      setLoi(e instanceof Error ? e.message : "Máy chủ từ chối thao tác này");
    }
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3">
      {!mo && (
        <button
          type="button"
          onClick={() => { setMo(true); setXong(""); }}
          className="flex items-center gap-1.5 rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          <FolderPlus className="h-3.5 w-3.5" /> Đưa vào hồ sơ công việc
        </button>
      )}
      {mo && (
        <div className="space-y-2">
          <label className="block text-xs text-gray-600" htmlFor="dua-vao-ho-so">
            Hồ sơ đang mở
            <OChon
              id="dua-vao-ho-so"
              value={chon}
              onChange={e => setChon(e.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs"
            >
              <option value="">— Chọn hồ sơ —</option>
              {ds.map(h => (
                <option key={h.id} value={h.id}>{h.file_code} · {h.title.slice(0, 60)}</option>
              ))}
            </OChon>
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={!chon} onClick={dua}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50">
              Đưa vào
            </button>
            <button type="button" onClick={() => { setMo(false); setLoi(""); }}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
              Hủy
            </button>
          </div>
        </div>
      )}
      {xong && <p className="mt-2 rounded-lg bg-green-50 px-2.5 py-2 text-xs text-green-700">{xong}</p>}
      {loi && <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-2 text-xs text-red-700">{loi}</p>}
    </div>
  );
}
