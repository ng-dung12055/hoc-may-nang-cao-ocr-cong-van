// Phòng chủ trì, phòng phối hợp, và chuỗi chuyển xử lý của một công văn đến.
//
// Nghị định 30: một công văn có MỘT phòng chủ trì và có thể có nhiều phòng phối hợp.
// Toàn bộ tuyến máy chủ cho việc này đã có từ trước — đổi phòng chủ trì, thêm/bỏ phòng
// phối hợp, đọc lịch sử chuyển — nhưng không màn nào gọi tới. Việc cần ba phòng cùng
// làm thì văn thư chọn một phòng rồi báo miệng cho hai phòng kia, và sổ không ghi gì.
// Một tính năng chỉ chạy được bằng curl thì với người dùng là chưa tồn tại.
//
// Đặt ở màn chi tiết công văn đến vì cả ba việc đều gắn với một hồ sơ cụ thể: người
// chuyển đang đọc đúng công văn mình định chuyển, và người đọc cần thấy phòng đang
// giữ nằm ngay cạnh lý do nó tới đó.
import { useCallback, useEffect, useState } from "react";
import { Building2, ArrowRightLeft, Plus, X } from "lucide-react";
import { api } from "../../services/apiClient";
import { useRole } from "../../context/RoleContext";
import type { PhoiHopTraVe, DepartmentOption } from "../../services/apiClient";
import OChon from "../shared/OChon";

/**
 * Vai trò được đổi phòng xử lý. Máy chủ chặn thật, đây chỉ là ẩn nút cho gọn —
 * phải giữ KHỚP với VAI_TRO_CHUYEN trong services/api/src/phoiHop.js.
 *
 * Cố ý không có "vtpb": văn thư phòng ban ghi sổ cấp 2 trong phạm vi phòng mình,
 * còn quyết định công văn thuộc phòng nào là việc ở cấp đơn vị.
 */
const VAI_TRO_CHUYEN = ["vtdv", "tp", "ld", "admin"];

const gio = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("vi-VN", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
};

export default function PhongXuLy({ appId, onXong }: Readonly<{ appId: string; onXong: () => void }>) {
  const { user } = useRole();
  const [dl, setDl] = useState<PhoiHopTraVe | null>(null);
  const [phongBan, setPhongBan] = useState<DepartmentOption[]>([]);
  const [moChuyen, setMoChuyen] = useState(false);
  const [moThem, setMoThem] = useState(false);
  const [denPhong, setDenPhong] = useState("");
  const [lyDo, setLyDo] = useState("");
  const [phongThem, setPhongThem] = useState("");
  const [ghiChu, setGhiChu] = useState("");
  const [dangGui, setDangGui] = useState(false);
  const [loi, setLoi] = useState("");

  const tai = useCallback(() => {
    api.fetchPhoiHop(appId)
      .then(setDl)
      .catch(() => { /* ngoài phạm vi xem hoặc chưa nối được máy chủ thì ẩn khối này */ });
  }, [appId]);

  useEffect(() => {
    let con = true;
    api.fetchPhoiHop(appId).then(kq => { if (con) setDl(kq); }).catch(() => {});
    api.fetchDepartments().then(kq => { if (con) setPhongBan(kq); }).catch(() => {});
    return () => { con = false; };
  }, [appId]);

  if (!dl) return null;

  const duocSua = VAI_TRO_CHUYEN.includes(user?.role || "");
  // Không mời chọn lại chính phòng đang giữ, cũng không mời phòng đã có tên trong
  // hồ sơ: cả hai đều bị máy chủ trả 409, mà một lựa chọn chắc chắn hỏng thì không
  // nên bày ra để người dùng bấm vào.
  const daCoTen = new Set([dl.chuTri, ...dl.phoiHop.map(p => p.dept_name)].filter(Boolean) as string[]);
  const chonDuoc = phongBan.filter(p => !daCoTen.has(p.name));

  const chay = async (viec: () => Promise<unknown>, dong: () => void) => {
    setDangGui(true);
    setLoi("");
    try {
      await viec();
      dong();
      tai();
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
        <Building2 className="h-4 w-4 text-gray-500" />
        <p className="text-xs font-semibold text-gray-700">Phòng xử lý</p>
      </div>

      <div className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-2">
        <p className="text-[10px] font-medium uppercase tracking-wide text-blue-700">Chủ trì</p>
        <p className="mt-0.5 text-xs font-semibold text-blue-900">{dl.chuTri || "Chưa giao phòng nào"}</p>
      </div>

      {dl.phoiHop.length > 0 && (
        <ul className="mt-2 space-y-1">
          {dl.phoiHop.map(p => (
            <li key={p.id} className="flex items-start gap-2 rounded-lg border border-gray-200 px-2.5 py-1.5">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-medium uppercase tracking-wide text-gray-500">Phối hợp</p>
                <p className="text-xs font-medium text-gray-800">{p.dept_name}</p>
                {p.note && <p className="mt-0.5 text-[11px] italic text-gray-500">{p.note}</p>}
              </div>
              {duocSua && (
                <button
                  type="button"
                  disabled={dangGui}
                  aria-label={`Bỏ phòng phối hợp ${p.dept_name}`}
                  onClick={() => chay(() => api.boPhoiHop(appId, p.id), () => {})}
                  className="rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* LỊCH SỬ CHUYỂN là nửa còn lại của tính năng. Đổi phòng mà không nói được vì
          sao thì câu hỏi "sao hồ sơ này lại sang phòng tôi" không ai trả lời được —
          đúng thứ mà tuyến máy chủ sinh ra để tránh, và trước đây không ai đọc được. */}
      {dl.lichSuChuyen.length > 0 && (
        <ol className="mt-2 space-y-1 border-t border-gray-100 pt-2">
          {dl.lichSuChuyen.map(c => (
            <li key={`${c.created_at}-${c.den_phong}`} className="text-[11px] leading-snug text-gray-600">
              <span className="font-medium text-gray-800">{c.tu_phong || "(chưa giao)"}</span>
              <ArrowRightLeft className="mx-1 inline h-3 w-3 text-gray-400" />
              <span className="font-medium text-gray-800">{c.den_phong}</span>
              <span className="text-gray-400"> · {gio(c.created_at)}</span>
              {c.nguoi_chuyen && <span className="text-gray-400"> · {c.nguoi_chuyen}</span>}
              <p className="italic text-gray-500">{c.ly_do}</p>
            </li>
          ))}
        </ol>
      )}

      {duocSua && !moChuyen && !moThem && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => { setMoChuyen(true); setLoi(""); }}
            className="flex items-center gap-1.5 rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" /> Chuyển sang phòng khác
          </button>
          <button
            type="button"
            onClick={() => { setMoThem(true); setLoi(""); }}
            className="flex items-center gap-1.5 rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            <Plus className="h-3.5 w-3.5" /> Thêm phòng phối hợp
          </button>
        </div>
      )}

      {moChuyen && (
        <div className="mt-2 space-y-2">
          <label className="block text-xs text-gray-600" htmlFor="chuyen-den-phong">
            Chuyển tới phòng
            <OChon
              id="chuyen-den-phong"
              value={denPhong}
              onChange={e => setDenPhong(e.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs"
            >
              <option value="">— Chọn phòng —</option>
              {chonDuoc.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
            </OChon>
          </label>
          {/* Lý do BẮT BUỘC, và nói rõ ngay tại ô nhập chứ không đợi máy chủ trả lỗi:
              đây là dòng duy nhất trả lời được "vì sao hồ sơ sang phòng tôi". */}
          <label className="block text-xs text-gray-600" htmlFor="chuyen-ly-do">
            Lý do chuyển <span className="text-red-500">*</span>
            <input
              id="chuyen-ly-do"
              value={lyDo}
              onChange={e => setLyDo(e.target.value)}
              placeholder="Ví dụ: nội dung thuộc chuyên môn của phòng nhận"
              className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={dangGui || !denPhong || !lyDo.trim()}
              onClick={() => chay(
                () => api.chuyenXuLy(appId, denPhong, lyDo.trim()),
                () => { setMoChuyen(false); setDenPhong(""); setLyDo(""); },
              )}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Chuyển
            </button>
            <button
              type="button"
              onClick={() => { setMoChuyen(false); setLoi(""); }}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              Hủy
            </button>
          </div>
        </div>
      )}

      {moThem && (
        <div className="mt-2 space-y-2">
          <label className="block text-xs text-gray-600" htmlFor="them-phoi-hop">
            Phòng phối hợp
            <OChon
              id="them-phoi-hop"
              value={phongThem}
              onChange={e => setPhongThem(e.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs"
            >
              <option value="">— Chọn phòng —</option>
              {chonDuoc.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
            </OChon>
          </label>
          <input
            value={ghiChu}
            onChange={e => setGhiChu(e.target.value)}
            placeholder="Nội dung phối hợp (không bắt buộc)"
            className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={dangGui || !phongThem}
              onClick={() => chay(
                () => api.themPhoiHop(appId, phongThem, ghiChu.trim() || undefined),
                () => { setMoThem(false); setPhongThem(""); setGhiChu(""); },
              )}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Thêm
            </button>
            <button
              type="button"
              onClick={() => { setMoThem(false); setLoi(""); }}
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
