// Màn bắt buộc đổi mật khẩu, chiếm trọn trang, không có đường vòng.
//
// VÌ SAO CHIẾM TRỌN TRANG: tài khoản do quản trị viên tạo mang mật khẩu đã đi qua
// tay người khác — trong tin nhắn bàn giao, trên giấy, trong trí nhớ người tạo.
// Chừng nào chủ tài khoản chưa đổi thì mọi thao tác ký số, ghi sổ, chuyển xử lý dưới
// tên họ đều không quy được trách nhiệm cho ai. Để họ "đổi sau" là để nguyên khoảng
// đó mở vô thời hạn.
//
// Đây là lớp CHO NGƯỜI DÙNG THẤY, không phải lớp bảo vệ. Máy chủ mới là chốt thật:
// authenticate đóng mọi tuyến trừ ba tuyến cần để đổi. Giấu màn hình mà không chặn ở
// máy chủ thì gọi thẳng API là lách được.
import { useState } from "react";
import { KeyRound, ShieldAlert, LogOut } from "lucide-react";
import { changeOwnPassword } from "../../services/apiClient";
import ONhapMatKhau from "../shared/ONhapMatKhau";

export default function DoiMatKhauBatBuoc({
  tenDangNhap,
  onXong,
  onDangXuat,
}: Readonly<{ tenDangNhap: string; onXong: () => void; onDangXuat: () => void }>) {
  const [hienTai, setHienTai] = useState("");
  const [moi, setMoi] = useState("");
  const [nhacLai, setNhacLai] = useState("");
  const [loi, setLoi] = useState("");
  const [dangGui, setDangGui] = useState(false);

  // Đối chiếu ngay tại chỗ, không để máy chủ báo hộ: gõ lệch một ký tự mà phải chờ
  // một vòng mạng mới biết thì người dùng dễ tưởng mật khẩu mới của mình bị từ chối.
  const lechNhacLai = nhacLai.length > 0 && moi !== nhacLai;
  const duDieuKien = hienTai.length > 0 && moi.length > 0 && moi === nhacLai && !dangGui;

  const guiDi = async () => {
    setLoi("");
    if (moi === hienTai) {
      setLoi("Mật khẩu mới phải khác mật khẩu đang dùng — đây chính là mật khẩu cần thay.");
      return;
    }
    setDangGui(true);
    try {
      await changeOwnPassword(hienTai, moi);
      onXong();
    } catch (cause) {
      setLoi(cause instanceof Error ? cause.message : "Không đổi được mật khẩu.");
    } finally {
      setDangGui(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-start gap-3 border-b border-gray-100 p-5">
          <div className="rounded-xl bg-amber-50 p-2.5">
            <ShieldAlert className="h-5 w-5 text-amber-600" />
          </div>
          <div>
            <h1 className="text-base font-bold text-gray-900">Đổi mật khẩu trước khi dùng tiếp</h1>
            <p className="mt-1 text-[13px] leading-relaxed text-gray-500">
              Mật khẩu của tài khoản <strong className="text-gray-700">{tenDangNhap}</strong> hiện do
              quản trị viên đặt, nên đã có người khác biết. Đặt mật khẩu riêng thì từ đây mọi thao
              tác dưới tên bạn mới thực sự là của bạn.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3.5 p-5">
          {[
            { nhan: "Mật khẩu quản trị viên cấp", gt: hienTai, dat: setHienTai, ten: "current-password" },
            { nhan: "Mật khẩu mới", gt: moi, dat: setMoi, ten: "new-password" },
            { nhan: "Nhập lại mật khẩu mới", gt: nhacLai, dat: setNhacLai, ten: "new-password" },
          ].map((o) => (
            <div key={o.nhan}>
              <label className="mb-1.5 block text-xs font-semibold text-gray-700" htmlFor={`mk-${o.nhan}`}>
                {o.nhan} <span className="text-red-500">*</span>
              </label>
              <ONhapMatKhau
                id={`mk-${o.nhan}`}
                tenO={o.nhan.toLowerCase()}
                autoComplete={o.ten}
                value={o.gt}
                onChange={(e) => o.dat(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && duDieuKien) void guiDi(); }}
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          ))}

          {lechNhacLai && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Hai lần nhập mật khẩu mới chưa khớp nhau.
            </p>
          )}
          {loi && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{loi}</p>
          )}

          <button
            type="button"
            onClick={() => void guiDi()}
            disabled={!duDieuKien}
            className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300"
          >
            <KeyRound className="h-4 w-4" />
            {dangGui ? "Đang đổi..." : "Đổi mật khẩu và vào hệ thống"}
          </button>

          {/* Vẫn phải có đường ra: người ngồi nhầm máy, hoặc được cấp nhầm tài khoản,
              không được kẹt lại trong màn này. Đăng xuất thì không bỏ qua được gì —
              lần đăng nhập sau vẫn quay lại đúng đây. */}
          <button
            type="button"
            onClick={onDangXuat}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-gray-200 py-2 text-[13px] font-medium text-gray-500 hover:bg-gray-50"
          >
            <LogOut className="h-3.5 w-3.5" /> Đăng xuất
          </button>
        </div>
      </div>
    </div>
  );
}
