// Chữ ký số NẰM TRONG TỆP của một công văn — đọc từ chính bản gốc máy chủ đang giữ.
//
// Khác hẳn khối "Chữ ký số của văn bản" ở màn công văn đi: khối kia là chữ ký do hệ
// thống này tạo và lưu trong database. Khối này soi CHÍNH TỆP — thứ mà nơi nhận sẽ
// mở ra và kiểm bằng phần mềm của họ.
//
// Xác minh LẠI mỗi lần mở, không đọc kết quả chốt lúc tiếp nhận: trạng thái thu hồi
// đổi theo thời gian, kết quả chốt từ tháng trước có thể đã cũ.
//
// Không có chữ ký thì ẩn hẳn. Phần lớn công văn giấy quét vào vốn không ký số; gắn
// nhãn "không có chữ ký" cho tất cả chỉ làm màn hình đầy nhãn vô nghĩa và người đọc
// thôi để ý tới khối này.
import { useEffect, useState } from "react";
import { ShieldCheck, ShieldAlert, ShieldQuestion, RefreshCw } from "lucide-react";
import { api } from "../../services/apiClient";
import type { PadesSignature } from "../../services/apiClient";

const KIEU: Record<string, { chu: string; lop: string; Icon: typeof ShieldCheck }> = {
  TIN_CAY: {
    chu: "Tin cậy — truy được tới CA gốc quốc gia",
    lop: "border-emerald-300 bg-emerald-50 text-emerald-900",
    Icon: ShieldCheck,
  },
  NGUYEN_VEN: {
    chu: "Tệp còn nguyên vẹn — chữ ký khớp chứng thư",
    lop: "border-green-200 bg-green-50 text-green-800",
    Icon: ShieldCheck,
  },
  DA_SUA: {
    chu: "TỆP ĐÃ BỊ ĐỔI SAU KHI KÝ",
    lop: "border-red-200 bg-red-50 text-red-800",
    Icon: ShieldAlert,
  },
  KHONG_HOP_LE: {
    chu: "Chữ ký không hợp lệ",
    lop: "border-red-200 bg-red-50 text-red-800",
    Icon: ShieldAlert,
  },
  KHONG_XAC_MINH_DUOC: {
    chu: "Chưa xác minh được chữ ký",
    lop: "border-amber-200 bg-amber-50 text-amber-800",
    Icon: ShieldQuestion,
  },
};

const NHAN_THU_HOI: Record<string, string> = {
  con_hieu_luc: "còn hiệu lực (đã tra OCSP)",
  da_thu_hoi: "ĐÃ BỊ THU HỒI",
  khong_biet: "máy chủ CA không biết chứng thư này",
  khong_tra_duoc: "chưa tra được",
};

export default function ChuKyTrongTep({ appId }: Readonly<{ appId: string }>) {
  const [ds, setDs] = useState<PadesSignature[] | null>(null);
  const [dangTai, setDangTai] = useState(false);

  const tai = () => {
    setDangTai(true);
    api.chuKyTrongTep(appId)
      .then(kq => setDs(kq.chuKy || []))
      .catch(() => setDs([]))
      .finally(() => setDangTai(false));
  };

  useEffect(() => {
    let con = true;
    api.chuKyTrongTep(appId)
      .then(kq => { if (con) setDs(kq.chuKy || []); })
      .catch(() => { if (con) setDs([]); });
    return () => { con = false; };
  }, [appId]);

  if (!ds || ds.length === 0) return null;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3">
      <div className="mb-2 flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-gray-500" />
        <p className="text-xs font-semibold text-gray-700">Chữ ký số trong tệp</p>
        <button
          type="button"
          onClick={tai}
          disabled={dangTai}
          className="ml-auto flex items-center gap-1 rounded-lg border border-gray-300 px-2 py-1 text-[11px] text-gray-600 hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${dangTai ? "animate-spin" : ""}`} /> Kiểm lại
        </button>
      </div>

      <div className="space-y-2">
        {ds.map(ck => {
          const k = KIEU[ck.ketLuan] || KIEU.KHONG_XAC_MINH_DUOC;
          return (
            <div key={`${ck.thuTu}-${ck.serial}`} className={`rounded-lg border px-2.5 py-2 text-[12px] leading-relaxed ${k.lop}`}>
              <p className="flex items-center gap-1.5 font-semibold">
                <k.Icon className="h-3.5 w-3.5 shrink-0" /> {k.chu}
              </p>
              <p className="mt-0.5 opacity-90">{ck.lyDo}</p>
              {(ck.nguoiKy || ck.toChuc) && (
                <p className="mt-1">
                  <span className="opacity-70">Người ký:</span> {ck.nguoiKy || "—"}
                  {ck.toChuc ? ` · ${ck.toChuc}` : ""}
                </p>
              )}
              {ck.thoiDiemKy && (
                <p><span className="opacity-70">Ký lúc:</span> {new Date(ck.thoiDiemKy).toLocaleString("vi-VN")}</p>
              )}
              {/* Chuỗi tin cậy là thứ trả lời câu "văn bản này có đúng của cơ quan ấy
                  không". Bày ra để người đọc tự thấy, chứ không bắt tin một chữ. */}
              {ck.chuoiTinCay && ck.chuoiTinCay.length > 1 && (
                <p className="mt-1">
                  <span className="opacity-70">Chuỗi tin cậy:</span> {ck.chuoiTinCay.join(" ← ")}
                </p>
              )}
              {ck.thuHoi && (
                <p>
                  <span className="opacity-70">Tình trạng chứng thư:</span>{" "}
                  {NHAN_THU_HOI[ck.thuHoi.trangThai] || ck.thuHoi.trangThai}
                  {ck.thuHoi.mocThuHoi ? ` từ ${new Date(ck.thuHoi.mocThuHoi).toLocaleDateString("vi-VN")}` : ""}
                </p>
              )}
              {ck.canhBao?.map(c => <p key={c} className="mt-1 font-medium">⚠ {c}</p>)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
