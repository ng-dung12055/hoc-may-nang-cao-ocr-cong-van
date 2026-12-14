// Chuỗi bàn giao của một công văn: ai giao cho ai, lúc nào, người nhận xác nhận
// chưa.
//
// Với phong bì mật đây là thứ DUY NHẤT chứng minh công văn tới đúng người — nội
// dung không được quét nên không còn gì khác để đối chiếu. Hiện đủ MỌI chặng chứ
// không chỉ chặng cuối: tranh cãi thường nằm ở khúc giữa.
//
// Không có chặng nào thì không hiện gì. Phần lớn công văn thường không đi qua bàn
// giao tay, thêm một khối "chưa có dữ liệu" vào mọi hồ sơ chỉ làm loãng màn hình.
import { useEffect, useState } from "react";
import { api } from "../../services/apiClient";
import type { ChangBanGiao } from "../../services/apiClient";

const NHAN_TRANG_THAI: Record<string, { chu: string; lop: string }> = {
  CHO_NHAN: { chu: "chờ xác nhận", lop: "bg-amber-100 text-amber-800" },
  DA_NHAN: { chu: "đã nhận", lop: "bg-green-100 text-green-800" },
  TU_CHOI: { chu: "TỪ CHỐI", lop: "bg-red-100 text-red-800" },
};

const gio = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("vi-VN") : "—");

export default function ChuoiBanGiao({ appId }: Readonly<{ appId: string }>) {
  const [ds, setDs] = useState<ChangBanGiao[]>([]);

  useEffect(() => {
    let con = true;
    api.fetchChuoiBanGiao(appId)
      .then(kq => { if (con) setDs(kq); })
      .catch(() => { /* ngoài phạm vi xem hoặc chưa nối được máy chủ thì ẩn khối này */ });
    return () => { con = false; };
  }, [appId]);

  if (!ds.length) return null;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3">
      <p className="mb-2 text-xs font-semibold text-gray-700">Chuỗi bàn giao ({ds.length} chặng)</p>
      <ol className="space-y-2">
        {ds.map(c => {
          const nhan = NHAN_TRANG_THAI[c.status || ""] || { chu: c.status || "—", lop: "bg-gray-100 text-gray-700" };
          return (
            <li key={c.id} className="border-l-2 border-gray-200 pl-3 text-xs">
              <p className="font-medium text-gray-800">
                {c.from_name} → {c.to_name}
                <span className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-semibold ${nhan.lop}`}>{nhan.chu}</span>
              </p>
              <p className="text-gray-500">Giao lúc {gio(c.handed_at)}</p>
              {c.received_at && <p className="text-gray-500">Xác nhận lúc {gio(c.received_at)}</p>}
              {c.note && <p className="italic text-gray-500">{c.note}</p>}
              {c.received_note && <p className="italic text-gray-600">Người nhận ghi: {c.received_note}</p>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
