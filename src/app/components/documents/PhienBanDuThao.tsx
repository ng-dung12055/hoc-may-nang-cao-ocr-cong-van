// Phiên bản dự thảo và màn so sánh hai bản.
//
// Bảng `document_versions` đã được ghi từ lâu nhưng chưa có lối xem, nên với người
// dùng thì lịch sử dự thảo coi như không tồn tại: chuyên viên sửa đi sửa lại không
// xem lại được bản trước, và trưởng phòng duyệt bản thứ tư không biết nó khác bản
// thứ ba chỗ nào.
//
// Phép so sánh tính Ở MÁY CHỦ để mọi màn hình thấy cùng một kết quả.
import { useEffect, useState } from "react";
import { History, ArrowRight } from "lucide-react";
import { api } from "../../services/apiClient";
import type { PhienBanItem, KetQuaSoSanh } from "../../services/apiClient";
import OChon from "../shared/OChon";

const NHAN_TRANG_THAI: Record<string, string> = {
  WORKING: "Đang soạn", SUBMITTED: "Đã trình", APPROVED: "Đã duyệt", SUPERSEDED: "Đã thay",
};

const gio = (s?: string | null) => (s ? new Date(s).toLocaleString("vi-VN") : "—");

export default function PhienBanDuThao({ appId }: Readonly<{ appId: string }>) {
  const [ds, setDs] = useState<PhienBanItem[]>([]);
  const [coOcrTho, setCoOcrTho] = useState(false);
  const [tu, setTu] = useState("");
  const [den, setDen] = useState("");
  const [kq, setKq] = useState<KetQuaSoSanh | null>(null);
  const [loi, setLoi] = useState("");
  const [dangSo, setDangSo] = useState(false);

  useEffect(() => {
    let con = true;
    api.fetchPhienBan(appId)
      .then(r => {
        if (!con) return;
        setDs(r.danhSach);
        setCoOcrTho(r.coBanOcrTho);
        // Mặc định chọn sẵn HAI BẢN KHÁC NHAU gần nhất — thứ người dùng muốn xem
        // hầu hết các lần. Trước đây chỉ đặt khi có từ hai bản trở lên hoặc có bản
        // OCR thô; hồ sơ mới có MỘT bản (mọi công văn đi đang có trên máy chủ thật)
        // thì hai ô để trống: ô chọn hiện mờ tên bản đầu như thể đã chọn, còn nút
        // "So sánh" khoá vì giá trị rỗng — người dùng thấy "so sánh không hoạt
        // động" mà không có gì nói vì sao (List bug P2 #27).
        if (r.danhSach.length >= 2) {
          setTu(String(r.danhSach[1].version_number));
          setDen(String(r.danhSach[0].version_number));
        } else if (r.danhSach.length === 1) {
          setTu(String(r.danhSach[0].version_number));
          setDen("hien-tai");
        } else if (r.coBanOcrTho) {
          setTu("ocr-tho");
          setDen("hien-tai");
        }
      })
      .catch(() => { /* ngoài phạm vi xem hoặc chưa nối được máy chủ thì ẩn khối này */ });
    return () => { con = false; };
  }, [appId]);

  if (!ds.length && !coOcrTho) return null;

  const soSanh = async () => {
    setDangSo(true);
    setLoi("");
    setKq(null);
    try {
      setKq(await api.soSanhPhienBan(appId, tu, den));
    } catch (e) {
      setLoi(e instanceof Error ? e.message : "Không so sánh được hai bản này");
    } finally {
      setDangSo(false);
    }
  };

  const luaChon = [
    ...(coOcrTho ? [{ ma: "ocr-tho", chu: "Bản OCR thô (máy đọc, chưa sửa)" }] : []),
    ...ds.map(v => ({
      ma: String(v.version_number),
      chu: `Bản ${v.version_number} · ${NHAN_TRANG_THAI[v.version_status] || v.version_status}`
        + ` · ${gio(v.created_at)}`,
    })),
    { ma: "hien-tai", chu: "Nội dung hiện tại trên hồ sơ" },
  ];

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3">
      <div className="mb-2 flex items-center gap-2">
        <History className="h-4 w-4 text-gray-500" />
        <p className="text-xs font-semibold text-gray-700">Phiên bản dự thảo ({ds.length})</p>
      </div>

      <ul className="mb-3 space-y-1">
        {ds.slice(0, 5).map(v => (
          <li key={v.id} className="rounded-lg bg-gray-50 px-2.5 py-1.5 text-xs">
            <span className="font-semibold text-gray-800">Bản {v.version_number}</span>
            <span className="ml-2 text-gray-500">
              {NHAN_TRANG_THAI[v.version_status] || v.version_status} · {gio(v.created_at)}
              {v.nguoi_tao ? ` · ${v.nguoi_tao}` : ""} · {v.so_ky_tu} ký tự
            </span>
            {v.change_note && <p className="mt-0.5 italic text-gray-500">{v.change_note}</p>}
          </li>
        ))}
      </ul>
      {/* Nói rõ vì sao mới có một bản, kẻo tưởng lịch sử bị mất hay so sánh hỏng. */}
      {ds.length === 1 && !coOcrTho && (
        <p className="mb-3 text-[11px] leading-relaxed text-gray-500">
          Mỗi lần nội dung được sửa và lưu, hệ thống chụp thêm một bản. Hồ sơ này mới có một
          bản, nên chỉ so được bản đó với nội dung hiện tại.
        </p>
      )}

      {/* Xếp DỌC, mỗi ô chiếm trọn bề ngang. Thẻ này nằm ở cột phải hẹp; xếp hai ô
          cùng mũi tên và nút trên một hàng thì mỗi ô còn chừng 90px, nhãn "Bản OCR
          thô (máy đọc, chưa sửa)" thành "Bản OC…" — người dùng không biết mình đang
          so bản nào với bản nào. */}
      <div className="space-y-2">
        <label className="block text-[11px] font-medium text-gray-500">
          Bản gốc
          <OChon value={tu} onChange={e => setTu(e.target.value)} aria-label="Bản gốc để so sánh"
            className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs text-gray-800">
            {luaChon.map(x => <option key={x.ma} value={x.ma}>{x.chu}</option>)}
          </OChon>
        </label>
        <label className="block text-[11px] font-medium text-gray-500">
          <span className="inline-flex items-center gap-1">So với bản mới <ArrowRight className="h-3 w-3 text-gray-400" /></span>
          <OChon value={den} onChange={e => setDen(e.target.value)} aria-label="Bản mới để so sánh"
            className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs text-gray-800">
            {luaChon.map(x => <option key={x.ma} value={x.ma}>{x.chu}</option>)}
          </OChon>
        </label>
        <button type="button" onClick={soSanh} disabled={dangSo || !tu || !den || tu === den}
          className="w-full rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50">
          {dangSo ? "Đang so…" : "So sánh hai bản"}
        </button>
        {/* Nút khoá mà không nói lý do là "không hoạt động" trong mắt người dùng. */}
        {tu === den && (
          <p className="text-[11px] text-amber-700">Hai ô đang cùng một bản — chọn hai bản khác nhau để so sánh.</p>
        )}
      </div>

      {loi && <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-2 text-xs text-red-700">{loi}</p>}

      {kq && (
        <div className="mt-3">
          <p className="mb-1.5 text-xs text-gray-600">
            {kq.giongNhau
              ? "Hai bản giống hệt nhau."
              : <>Thêm <strong className="text-green-700">{kq.soTuThem}</strong> từ · bỏ{" "}
                <strong className="text-red-700">{kq.soTuBo}</strong> từ</>}
          </p>
          {/* Nói rõ khi chỉ so được ở mức thô hơn, thay vì lặng lẽ đưa ra kết quả
              kém chi tiết mà người đọc tưởng là mức từ. */}
          {kq.ghiChu && (
            <p className="mb-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">{kq.ghiChu}</p>
          )}
          {!kq.giongNhau && (
            <div className="max-h-72 overflow-auto rounded-lg border border-gray-200 bg-gray-50 p-2.5 text-xs leading-relaxed">
              {kq.doan.map((d, i) => {
                if (d.loai === "giu") return <span key={`${d.loai}-${i}`} className="text-gray-700">{d.chu}</span>;
                if (d.loai === "them") {
                  return <span key={`${d.loai}-${i}`} className="rounded bg-green-100 text-green-900">{d.chu}</span>;
                }
                return (
                  <span key={`${d.loai}-${i}`} className="rounded bg-red-100 text-red-900 line-through">{d.chu}</span>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
