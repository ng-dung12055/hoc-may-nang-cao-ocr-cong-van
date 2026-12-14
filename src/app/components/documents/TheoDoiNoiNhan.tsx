// Theo dõi từng nơi nhận của một công văn đi đã phát hành.
//
// Nghị định 30/2020/NĐ-CP: "Nơi nhận" là một danh sách, và văn thư phải trả lời được
// "nơi nào chưa nhận". Ô chữ `recipient` trên hồ sơ chỉ trả lời được "gửi cho ai".
//
// Chỉ hiện với công văn ĐÃ phát hành: theo dõi phát hành cho một bản còn trong quy
// trình duyệt là mời người dùng ghi vào sổ một việc chưa được phép làm.
import { useEffect, useState } from "react";
import { Send, Check, X, Plus } from "lucide-react";
import { api } from "../../services/apiClient";
import type { NoiNhanItem } from "../../services/apiClient";
import { useRole } from "../../context/RoleContext";
import OChon from "../shared/OChon";

const KENH: Record<string, string> = {
  DIEN_TU: "Điện tử", BAN_GIAY: "Bản giấy", BUU_CHINH: "Bưu chính", TRUC_TIEP: "Trực tiếp",
};

const TRANG_THAI: Record<string, { chu: string; lop: string }> = {
  CHUA_GUI: { chu: "Chưa gửi", lop: "bg-gray-100 text-gray-600 border-gray-300" },
  DA_GUI: { chu: "Đã gửi", lop: "bg-blue-50 text-blue-700 border-blue-200" },
  DA_NHAN: { chu: "Đã nhận", lop: "bg-green-50 text-green-700 border-green-200" },
  KHONG_GUI_DUOC: { chu: "Không gửi được", lop: "bg-red-50 text-red-700 border-red-200" },
};

const gio = (s?: string | null) => (s ? new Date(s).toLocaleString("vi-VN") : "");

export default function TheoDoiNoiNhan({ appId, daPhatHanh }: Readonly<{ appId: string; daPhatHanh: boolean }>) {
  const { user } = useRole();
  const [ds, setDs] = useState<NoiNhanItem[]>([]);
  const [tomTat, setTomTat] = useState({ tong: 0, daGui: 0, daNhan: 0, khongGuiDuoc: 0 });
  const [moThem, setMoThem] = useState(false);
  const [tenMoi, setTenMoi] = useState("");
  const [kenhMoi, setKenhMoi] = useState("DIEN_TU");
  const [loi, setLoi] = useState("");

  const duocSua = ["vtdv", "vtpb", "ld", "admin"].includes(user?.role || "");

  const tai = async () => {
    try {
      const kq = await api.fetchNoiNhan(appId);
      setDs(kq.danhSach);
      setTomTat({ tong: kq.tong, daGui: kq.daGui, daNhan: kq.daNhan, khongGuiDuoc: kq.khongGuiDuoc });
    } catch {
      /* ngoài phạm vi xem hoặc chưa nối được máy chủ thì ẩn khối này */
    }
  };
  useEffect(() => { void tai(); }, [appId]);

  const chay = async (viec: () => Promise<unknown>) => {
    setLoi("");
    try {
      await viec();
      await tai();
    } catch (e) {
      setLoi(e instanceof Error ? e.message : "Máy chủ từ chối thao tác này");
    }
  };

  const them = () => chay(async () => {
    // Gửi lại CẢ danh sách kèm nơi mới. Máy chủ giữ nguyên trạng thái phát của những
    // nơi đã có tên, nên thêm một nơi thứ mười không xoá dấu "nơi này đã nhận rồi".
    await api.datDanhSachNoiNhan(appId, [
      ...ds.map(x => ({ ten: x.recipient_name, kenh: x.channel, chinh: x.is_primary })),
      { ten: tenMoi.trim(), kenh: kenhMoi },
    ]);
    setTenMoi(""); setMoThem(false);
  });

  const bo = (ten: string) => chay(() => api.datDanhSachNoiNhan(appId,
    ds.filter(x => x.recipient_name !== ten)
      .map(x => ({ ten: x.recipient_name, kenh: x.channel, chinh: x.is_primary }))));

  if (!daPhatHanh && ds.length === 0) return null;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Send className="h-4 w-4 text-gray-500" />
        <p className="text-xs font-semibold text-gray-700">Nơi nhận &amp; trạng thái phát hành</p>
        {tomTat.tong > 0 && (
          <span className="text-[11px] text-gray-500">
            {tomTat.daNhan}/{tomTat.tong} đã nhận
            {tomTat.khongGuiDuoc > 0 && ` · ${tomTat.khongGuiDuoc} không gửi được`}
          </span>
        )}
      </div>

      {ds.length === 0 && (
        <p className="text-xs italic text-gray-500">Chưa lập danh sách nơi nhận.</p>
      )}

      <ul className="space-y-1.5">
        {ds.map(x => {
          const tt = TRANG_THAI[x.delivery_status] || TRANG_THAI.CHUA_GUI;
          return (
            <li key={x.id} className="rounded-lg bg-gray-50 px-2.5 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-gray-800">{x.recipient_name}</span>
                {x.is_primary && <span className="text-[10px] text-gray-500">(chính)</span>}
                <span className="rounded border border-gray-200 bg-white px-1.5 py-0.5 text-[10px] text-gray-600">
                  {KENH[x.channel] || x.channel}
                </span>
                <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${tt.lop}`}>{tt.chu}</span>
              </div>
              {(x.sent_at || x.received_at) && (
                <p className="mt-0.5 text-[11px] text-gray-500">
                  {x.sent_at && `Gửi ${gio(x.sent_at)}${x.sent_by ? ` · ${x.sent_by}` : ""}`}
                  {x.received_at && ` — nhận ${gio(x.received_at)}${x.confirmed_by ? ` · ${x.confirmed_by}` : ""}`}
                </p>
              )}
              {x.note && <p className="mt-0.5 text-[11px] italic text-gray-500">{x.note}</p>}
              {duocSua && daPhatHanh && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {x.delivery_status !== "DA_GUI" && x.delivery_status !== "DA_NHAN" && (
                    <button type="button" onClick={() => chay(() => api.danhDauNoiNhan(appId, x.id, "DA_GUI"))}
                      className="rounded border border-blue-300 px-2 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50">
                      Đánh dấu đã gửi
                    </button>
                  )}
                  {x.delivery_status !== "DA_NHAN" && (
                    <button type="button" onClick={() => chay(() => api.danhDauNoiNhan(appId, x.id, "DA_NHAN"))}
                      className="flex items-center gap-1 rounded border border-green-300 px-2 py-0.5 text-[11px] font-medium text-green-700 hover:bg-green-50">
                      <Check className="h-3 w-3" /> Xác nhận đã nhận
                    </button>
                  )}
                  {x.delivery_status !== "KHONG_GUI_DUOC" && (
                    <button type="button" onClick={() => chay(() => api.danhDauNoiNhan(appId, x.id, "KHONG_GUI_DUOC"))}
                      className="flex items-center gap-1 rounded border border-red-300 px-2 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-50">
                      <X className="h-3 w-3" /> Không gửi được
                    </button>
                  )}
                  <button type="button" onClick={() => bo(x.recipient_name)}
                    className="ml-auto text-[11px] text-gray-500 hover:underline">
                    Bỏ khỏi danh sách
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {duocSua && !moThem && (
        <button type="button" onClick={() => setMoThem(true)}
          className="mt-2 flex items-center gap-1.5 rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
          <Plus className="h-3.5 w-3.5" /> Thêm nơi nhận
        </button>
      )}
      {moThem && (
        <div className="mt-2 space-y-2">
          <input value={tenMoi} onChange={e => setTenMoi(e.target.value)}
            placeholder="Tên cơ quan / đơn vị nhận"
            className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs" />
          <label className="block text-xs text-gray-600" htmlFor="noi-nhan-kenh">
            Đường phát
            <OChon id="noi-nhan-kenh" value={kenhMoi} onChange={e => setKenhMoi(e.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs">
              {Object.entries(KENH).map(([ma, chu]) => <option key={ma} value={ma}>{chu}</option>)}
            </OChon>
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={!tenMoi.trim()} onClick={them}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50">
              Thêm
            </button>
            <button type="button" onClick={() => { setMoThem(false); setLoi(""); }}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
              Hủy
            </button>
          </div>
        </div>
      )}
      {loi && <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-2 text-xs text-red-700">{loi}</p>}
    </div>
  );
}
