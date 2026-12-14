// Hồ sơ công việc: lập hồ sơ theo vụ việc, kết thúc, nộp lưu, và tiêu hủy khi hết
// thời hạn bảo quản.
//
// Nghị định 30/2020/NĐ-CP điều 28-31: công văn không đứng lẻ mà phải được lập thành
// hồ sơ. Trước màn này, hệ thống chỉ có từng công văn rời — trả lời được "công văn
// 123 đang ở đâu" nhưng không trả lời được "vụ việc ấy gồm những gì, giữ đến bao giờ".
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { FolderClosed, FolderOpen, Archive, Trash2, Plus, ChevronRight } from "lucide-react";
import { api } from "../../services/apiClient";
import type { HoSoCongViec as HoSo, VanBanTrongHoSo } from "../../services/apiClient";
import { useRole } from "../../context/RoleContext";
import OChon from "./OChon";

const NHAN_HAN: Record<string, string> = {
  VINH_VIEN: "Vĩnh viễn", NAM_70: "70 năm", NAM_20: "20 năm", NAM_10: "10 năm", NAM_05: "05 năm",
};

const NHAN_TRANG_THAI: Record<string, { chu: string; lop: string }> = {
  DANG_MO: { chu: "Đang mở", lop: "bg-blue-50 text-blue-700 border-blue-200" },
  KET_THUC: { chu: "Đã kết thúc", lop: "bg-gray-100 text-gray-700 border-gray-300" },
  DA_NOP_LUU: { chu: "Đã nộp lưu", lop: "bg-green-50 text-green-700 border-green-200" },
  CHO_TIEU_HUY: { chu: "Chờ duyệt tiêu hủy", lop: "bg-amber-50 text-amber-800 border-amber-300" },
  DA_TIEU_HUY: { chu: "Đã tiêu hủy", lop: "bg-red-50 text-red-700 border-red-200" },
};

const ngay = (s?: string | null) => (s ? new Date(s).toLocaleDateString("vi-VN") : "—");

export default function HoSoCongViec() {
  const { user } = useRole();
  const navigate = useNavigate();
  const [ds, setDs] = useState<HoSo[]>([]);
  const [dangXem, setDangXem] = useState<(HoSo & { vanBan: VanBanTrongHoSo[] }) | null>(null);
  const [moLap, setMoLap] = useState(false);
  const [maHoSo, setMaHoSo] = useState("");
  const [tieuDe, setTieuDe] = useState("");
  const [han, setHan] = useState("NAM_05");
  const [lyDoHuy, setLyDoHuy] = useState("");
  const [loi, setLoi] = useState("");
  const [dangTai, setDangTai] = useState(true);

  const tai = async () => {
    setDangTai(true);
    try {
      setDs(await api.fetchHoSo());
    } catch (e) {
      setLoi(e instanceof Error ? e.message : "Không tải được danh sách hồ sơ");
    } finally {
      setDangTai(false);
    }
  };
  useEffect(() => { void tai(); }, []);

  const chay = async (viec: () => Promise<unknown>) => {
    setLoi("");
    try {
      await viec();
      await tai();
      if (dangXem) setDangXem(await api.fetchMotHoSo(dangXem.id));
    } catch (e) {
      setLoi(e instanceof Error ? e.message : "Máy chủ từ chối thao tác này");
    }
  };

  const vaiTro = user?.role || "";
  const duocLap = ["cv", "tp", "vtpb", "vtdv", "ld"].includes(vaiTro);
  const duocNopLuu = ["vtdv", "vtpb", "ld", "admin"].includes(vaiTro);
  const duocDuyetHuy = ["ld", "admin"].includes(vaiTro);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Hồ sơ công việc</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            Gom công văn theo vụ việc, giữ theo thời hạn bảo quản rồi nộp lưu — Nghị định 30/2020/NĐ-CP
          </p>
        </div>
        {duocLap && (
          <button
            type="button"
            onClick={() => setMoLap(v => !v)}
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Lập hồ sơ mới
          </button>
        )}
      </div>

      {loi && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{loi}</p>}

      {moLap && (
        <div className="mb-5 space-y-3 rounded-2xl border border-gray-200 bg-white p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-gray-600" htmlFor="hs-ma">
              Mã hồ sơ *
              <input id="hs-ma" value={maHoSo} onChange={e => setMaHoSo(e.target.value)}
                placeholder="VD: HS.CNTT.01" className="mt-1 w-full rounded-lg border border-gray-300 px-2.5 py-2 text-sm" />
            </label>
            <label className="text-xs text-gray-600" htmlFor="hs-han">
              Thời hạn bảo quản
              <OChon id="hs-han" value={han} onChange={e => setHan(e.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-300 px-2.5 py-2 text-sm">
                {Object.entries(NHAN_HAN).map(([ma, chu]) => <option key={ma} value={ma}>{chu}</option>)}
              </OChon>
            </label>
          </div>
          <label className="block text-xs text-gray-600" htmlFor="hs-tieu-de">
            Tiêu đề hồ sơ *
            <input id="hs-tieu-de" value={tieuDe} onChange={e => setTieuDe(e.target.value)}
              placeholder="Nội dung vụ việc" className="mt-1 w-full rounded-lg border border-gray-300 px-2.5 py-2 text-sm" />
          </label>
          {/* Nói trước hệ quả: chọn "Vĩnh viễn" là chọn giữ mãi mãi, không có đường lùi
              qua tiêu hủy — người lập cần biết điều đó lúc chọn, không phải 5 năm sau. */}
          {han === "VINH_VIEN" && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Hồ sơ bảo quản vĩnh viễn sẽ không bao giờ tiêu hủy được.
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" disabled={!maHoSo.trim() || !tieuDe.trim()}
              onClick={() => chay(async () => {
                await api.lapHoSo({ fileCode: maHoSo.trim(), title: tieuDe.trim(), retention: han });
                setMaHoSo(""); setTieuDe(""); setMoLap(false);
              })}
              className="rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
              Lập hồ sơ
            </button>
            <button type="button" onClick={() => { setMoLap(false); setLoi(""); }}
              className="rounded-lg border border-gray-300 px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
              Hủy
            </button>
          </div>
        </div>
      )}

      {dangTai && <p className="text-sm text-gray-500">Đang tải…</p>}
      {!dangTai && ds.length === 0 && (
        <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
          Chưa có hồ sơ nào. Lập hồ sơ rồi đưa công văn vào từ màn chi tiết văn bản.
        </div>
      )}

      <div className="space-y-3">
        {ds.map(h => {
          const nhan = NHAN_TRANG_THAI[h.status];
          const mo = dangXem?.id === h.id;
          return (
            <div key={h.id} className="rounded-2xl border border-gray-200 bg-white p-4">
              <button type="button" className="flex w-full items-start justify-between gap-3 text-left"
                onClick={() => chay(async () => { setDangXem(mo ? null : await api.fetchMotHoSo(h.id)); })}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {h.status === "DANG_MO"
                      ? <FolderOpen className="h-4 w-4 shrink-0 text-blue-600" />
                      : <FolderClosed className="h-4 w-4 shrink-0 text-gray-500" />}
                    <span className="font-mono text-sm font-semibold text-gray-800">{h.file_code}</span>
                    <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${nhan.lop}`}>{nhan.chu}</span>
                    <span className="rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[10px] text-gray-600">
                      Bảo quản {NHAN_HAN[h.retention]}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-gray-700">{h.title}</p>
                  <p className="mt-0.5 text-xs text-gray-500">
                    {h.dept_name || "—"} · {h.owner_name || "—"} · mở {ngay(h.opened_at)}
                    {h.closed_at ? ` · kết thúc ${ngay(h.closed_at)}` : ""}
                    {h.so_van_ban != null ? ` · ${h.so_van_ban} văn bản` : ""}
                  </p>
                  {h.hetHanBaoQuan && h.status !== "DA_TIEU_HUY" && (
                    <p className="mt-0.5 text-xs text-gray-500">Hết hạn bảo quản: {ngay(h.hetHanBaoQuan)}</p>
                  )}
                </div>
              </button>

              {mo && dangXem && (
                <div className="mt-3 border-t border-gray-100 pt-3">
                  <p className="mb-2 text-xs font-semibold text-gray-700">
                    Văn bản trong hồ sơ ({dangXem.vanBan.length})
                  </p>
                  {dangXem.vanBan.length === 0 && (
                    <p className="text-xs italic text-gray-500">
                      Chưa có văn bản nào — mở màn chi tiết một công văn để đưa vào hồ sơ này.
                    </p>
                  )}
                  <ul className="space-y-1.5">
                    {dangXem.vanBan.map(v => (
                      <li key={v.app_id} className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 px-2.5 py-2 text-xs">
                        {/* BẤM VÀO ĐƯỢC ĐỂ MỞ CHÍNH CÔNG VĂN ĐÓ.
                            Trước đây đây chỉ là chữ chết: hồ sơ công việc gom công văn
                            lại theo việc, nhưng muốn đọc một cái thì phải nhớ số hiệu rồi
                            sang màn khác tìm lại — tức gom xong lại phải tự đi tìm.
                            Đường dẫn là `:role/documents/:direction/:id`, thiếu tiền tố
                            vai trò thì rơi vào trang "không tìm thấy". */}
                        <button
                          type="button"
                          onClick={() => navigate(
                            `/${user?.role}/documents/${v.document_direction === "INBOUND" ? "incoming" : "outgoing"}/${v.app_id}`)}
                          className="group flex min-w-0 flex-1 items-center gap-1.5 text-left hover:underline"
                          title="Mở công văn này"
                        >
                          <span className="min-w-0">
                            <span className="font-mono font-medium text-gray-800 group-hover:text-blue-700">
                              {v.code_number || "(chưa có số)"}
                            </span>
                            <span className="ml-2 text-gray-600">{v.title_summary}</span>
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-gray-400 group-hover:text-blue-700" />
                        </button>
                        {dangXem.status === "DANG_MO" && (
                          <button type="button" className="shrink-0 text-red-600 hover:underline"
                            onClick={() => chay(() => api.boVanBanKhoiHoSo(dangXem.id, v.app_id))}>
                            Bỏ ra
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>

                  {dangXem.destroy_reason && (
                    <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-800">
                      Đề nghị tiêu hủy — {dangXem.destroy_reason}
                    </p>
                  )}
                  {dangXem.status === "DA_TIEU_HUY" && (
                    <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-2 text-xs text-red-700">
                      Đã tiêu hủy {ngay(dangXem.destroyed_at)} · người duyệt {dangXem.destroy_decided_by || "—"}.
                      {" "}Hồ sơ vẫn giữ trong sổ để còn truy được dấu vết.
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2">
                    {dangXem.status === "DANG_MO" && duocLap && (
                      <button type="button" onClick={() => chay(() => api.ketThucHoSo(dangXem.id))}
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
                        Kết thúc hồ sơ
                      </button>
                    )}
                    {dangXem.status === "KET_THUC" && duocNopLuu && (
                      <button type="button" onClick={() => chay(() => api.nopLuuHoSo(dangXem.id))}
                        className="flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-700">
                        <Archive className="h-3.5 w-3.5" /> Nộp lưu
                      </button>
                    )}
                    {dangXem.status === "DA_NOP_LUU" && duocNopLuu && dangXem.retention !== "VINH_VIEN" && (
                      <>
                        <input value={lyDoHuy} onChange={e => setLyDoHuy(e.target.value)}
                          placeholder="Lý do đề nghị tiêu hủy"
                          className="w-56 rounded-lg border border-gray-300 px-2 py-1.5 text-xs" />
                        <button type="button" disabled={!lyDoHuy.trim()}
                          onClick={() => chay(async () => { await api.deNghiTieuHuy(dangXem.id, lyDoHuy.trim()); setLyDoHuy(""); })}
                          className="flex items-center gap-1.5 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">
                          <Trash2 className="h-3.5 w-3.5" /> Đề nghị tiêu hủy
                        </button>
                      </>
                    )}
                    {dangXem.status === "CHO_TIEU_HUY" && duocDuyetHuy && (
                      <button type="button" onClick={() => chay(() => api.duyetTieuHuy(dangXem.id, true))}
                        className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700">
                        Duyệt tiêu hủy
                      </button>
                    )}
                    {/* Rút lại đề nghị KHÁC tự duyệt: máy chủ chặn tự duyệt nhưng cho tự
                        rút, nếu không thì người đề nghị làm hồ sơ kẹt vĩnh viễn. */}
                    {dangXem.status === "CHO_TIEU_HUY" && duocDuyetHuy && (
                      <button type="button" onClick={() => chay(() => api.duyetTieuHuy(dangXem.id, false))}
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
                        Không duyệt
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
