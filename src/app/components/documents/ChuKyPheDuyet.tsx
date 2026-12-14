// Chữ ký số của Lãnh đạo trên quyết định phê duyệt kết quả công văn ĐẾN.
//
// VÌ SAO CÓ THẺ NÀY: công văn đi có cả một quy trình ký số, còn công văn đến thì
// Lãnh đạo bấm "Phê duyệt" là xong — một cái bấm nút, không có gì chứng minh ai
// đã duyệt và duyệt cái gì. Bên kiểm thử ghi "Công văn đến không có chỗ ký" và xếp
// Critical (List bug P2 #25). Nay quyết định phê duyệt được ký bằng chính khóa và
// chứng thư dùng cho công văn đi; máy chủ tự dựng lại nội dung ký và xác minh trước
// khi ghi, nên bản ghi ở đây là thứ máy chủ đã kiểm, không phải thứ trình duyệt khai.
//
// Đọc từ bảng chữ ký (chỉ ghi thêm) qua tuyến riêng, không đọc từ cột chữ ký của
// hồ sơ: cột đó thuộc công văn đi và bị ghi đè mỗi lần lưu.
import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { api, type ChuKyPheDuyetTraVe } from "../../services/apiClient";

export default function ChuKyPheDuyet({ appId, lamMoi }: Readonly<{ appId: string; lamMoi: number }>) {
  const [chuKy, setChuKy] = useState<ChuKyPheDuyetTraVe | null>(null);

  useEffect(() => {
    let con = true;
    api.fetchChuKyPheDuyet(appId)
      .then((kq) => { if (con) setChuKy(kq); })
      .catch(() => { /* chưa nối được máy chủ hoặc ngoài phạm vi xem thì ẩn thẻ */ });
    return () => { con = false; };
  }, [appId, lamMoi]);

  if (!chuKy) return null;
  const luc = new Date(chuKy.luc);
  const lucChu = Number.isNaN(luc.getTime()) ? chuKy.luc : luc.toLocaleString("vi-VN");
  return (
    <div className="rounded-2xl border border-green-200 bg-green-50 p-4 text-xs text-green-900">
      <p className="flex items-center gap-2 font-bold">
        <ShieldCheck className="h-4 w-4 text-green-700" /> Quyết định phê duyệt đã ký số
      </p>
      <div className="mt-2 space-y-1">
        <div className="flex justify-between gap-3"><span className="text-green-700">Người ký</span><span className="font-medium text-right">{chuKy.nguoiKy || "—"}</span></div>
        <div className="flex justify-between gap-3"><span className="text-green-700">Thời điểm</span><span className="font-medium text-right">{lucChu}</span></div>
        {chuKy.serial && (
          <div className="flex justify-between gap-3"><span className="text-green-700">Chứng thư</span><span className="font-mono text-right break-all">{chuKy.serial}</span></div>
        )}
        {chuKy.maBam && (
          <div className="flex justify-between gap-3"><span className="text-green-700">Mã băm nội dung</span><span className="font-mono text-right">{chuKy.maBam.slice(0, 16)}…</span></div>
        )}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-green-700">
        Máy chủ đã dựng lại nội dung phê duyệt và xác minh chữ ký RSA trước khi ghi vào sổ chữ ký.
      </p>
    </div>
  );
}
