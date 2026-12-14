// Những văn bản liên quan tới hồ sơ này: công văn trả lời, văn bản thu hồi, đính
// chính, thay thế.
//
// Đặt ở màn chi tiết vì đây là lúc người dùng đang đọc một văn bản cụ thể và cần
// biết nó đứng ở đâu trong mạch việc — công văn đến này đã trả lời chưa, quyết định
// này còn hiệu lực không.
//
// Chưa có quan hệ nào thì chỉ còn nút nối — không vẽ khối "chưa có dữ liệu": phần lớn
// công văn đứng một mình, và một dòng trống trên mọi hồ sơ chỉ làm loãng màn hình.
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Link2 } from "lucide-react";
import { api } from "../../services/apiClient";
import { useDocuments } from "../../context/DocumentContext";
import type { VanBanLienQuanItem } from "../../services/apiClient";
import OChon from "../shared/OChon";

/**
 * Bỏ dấu để tìm kiếm chịu được cách gõ.
 *
 * Văn thư gõ "cong van" phải ra "công văn": phần lớn lần tìm là gõ nhanh không dấu,
 * và một ô tìm kiếm bắt gõ đúng dấu thì gần như không ai dùng tới.
 */
function boDauTiengViet(s: string) {
  return (s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();
}

const NHAN_QUAN_HE: Record<string, { di: string; ve: string; lop: string }> = {
  TRA_LOI: { di: "Trả lời văn bản", ve: "Được trả lời bởi", lop: "bg-blue-50 text-blue-700 border-blue-200" },
  THU_HOI: { di: "Thu hồi văn bản", ve: "Bị thu hồi bởi", lop: "bg-red-50 text-red-700 border-red-200" },
  DINH_CHINH: { di: "Đính chính văn bản", ve: "Được đính chính bởi", lop: "bg-amber-50 text-amber-700 border-amber-200" },
  THAY_THE: { di: "Thay thế văn bản", ve: "Bị thay thế bởi", lop: "bg-amber-50 text-amber-700 border-amber-200" },
  LIEN_QUAN: { di: "Liên quan tới", ve: "Liên quan tới", lop: "bg-gray-50 text-gray-700 border-gray-200" },
};

export default function VanBanLienQuan({ appId }: Readonly<{ appId: string }>) {
  const navigate = useNavigate();
  // Đường dẫn văn bản là `:role/documents/:direction/:id` — thiếu tiền tố vai trò thì
  // rơi vào nhánh "không tìm thấy trang". Lấy từ chính route đang mở chứ không đoán
  // theo user: màn chi tiết đã bắt buộc hai thứ đó khớp nhau.
  const { role } = useParams<{ role?: string }>();
  const { inbound, outbound } = useDocuments();
  const [ds, setDs] = useState<VanBanLienQuanItem[]>([]);
  const [mo, setMo] = useState(false);
  const [dich, setDich] = useState("");
  const [tim, setTim] = useState("");
  const [quanHe, setQuanHe] = useState("TRA_LOI");
  const [ghiChu, setGhiChu] = useState("");
  const [loi, setLoi] = useState("");
  const [dangGui, setDangGui] = useState(false);

  const tai = () => {
    api.fetchVanBanLienQuan(appId)
      .then(setDs)
      .catch(() => { /* ngoài phạm vi xem hoặc chưa nối được máy chủ thì bỏ qua */ });
  };

  useEffect(() => {
    let con = true;
    api.fetchVanBanLienQuan(appId)
      .then(kq => { if (con) setDs(kq); })
      .catch(() => { /* ngoài phạm vi xem hoặc chưa nối được máy chủ thì ẩn khối này */ });
    return () => { con = false; };
  }, [appId]);

  // Danh sách chọn lấy từ chính những hồ sơ người dùng được xem. Cho gõ tay một mã tùy
  // ý thì phần lớn lần nhập sẽ trỏ vào hồ sơ không tồn tại hoặc ngoài phạm vi, và
  // người dùng chỉ nhận lại một lỗi khó hiểu.
  //
  // LỌC TRƯỚC, CẮT SAU. Bản đầu cắt thẳng 300 hồ sơ đầu rồi mới bày ra: sổ vài nghìn
  // công văn thì thứ cần nối gần như chắc chắn nằm ngoài 300 cái ấy, và người dùng
  // không có cách nào biết vì sao không tìm thấy. Nay gõ để lọc trên TOÀN BỘ hồ sơ
  // trong phạm vi xem, chỉ giới hạn số dòng HIỂN THỊ.
  const dauMoc = boDauTiengViet(tim);
  const khopHet = [...inbound, ...outbound]
    .filter(d => d.id !== appId && !ds.some(v => v.app_id === d.id))
    .filter(d => !dauMoc || boDauTiengViet(
      `${d.bookEntryNo || ""} ${d.refNo || ""} ${d.title || ""} `
      + `${"from" in d ? d.from || "" : ""} ${"recipient" in d ? d.recipient || "" : ""}`,
    ).includes(dauMoc));
  const chonDuoc = khopHet.slice(0, 50);

  const noi = async () => {
    setDangGui(true);
    setLoi("");
    try {
      await api.noiVanBan(appId, dich, quanHe, ghiChu.trim() || undefined);
      setMo(false); setDich(""); setGhiChu("");
      tai();
    } catch (e) {
      setLoi(e instanceof Error ? e.message : "Máy chủ từ chối yêu cầu này");
    } finally {
      setDangGui(false);
    }
  };

  const themDuoc = (
    <div className="mt-2">
      {!mo && (
        <button
          type="button"
          onClick={() => setMo(true)}
          className="flex items-center gap-1.5 rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          <Link2 className="h-3.5 w-3.5" /> Nối với văn bản khác
        </button>
      )}
      {mo && (
        <div className="space-y-2">
          <label className="block text-xs text-gray-600" htmlFor="lien-quan-tim">
            Tìm văn bản cần nối
            <input
              id="lien-quan-tim"
              value={tim}
              onChange={e => setTim(e.target.value)}
              placeholder="Số sổ, số hiệu, trích yếu, nơi gửi/nhận…"
              className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs"
            />
          </label>
          {/* Nói ra CẢ hai con số: tìm thấy bao nhiêu, và đang hiện bao nhiêu. Chỉ hiện
              50 dòng mà không nói gì thì người dùng tưởng hệ thống không có hồ sơ kia. */}
          <p className="text-[11px] text-gray-500">
            {khopHet.length === 0
              ? (tim ? "Không có văn bản nào khớp — thử từ khoá khác" : "Không có văn bản nào để nối")
              : `${khopHet.length} văn bản khớp`
                + (khopHet.length > chonDuoc.length ? ` · đang hiện ${chonDuoc.length}, gõ thêm để thu hẹp` : "")}
          </p>
          {chonDuoc.length > 0 && (
            <ul className="max-h-48 space-y-1 overflow-auto rounded-lg border border-gray-200 p-1">
              {chonDuoc.map(d => (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => setDich(dich === d.id ? "" : d.id)}
                    className={`w-full rounded-md px-2 py-1.5 text-left text-xs ${
                      dich === d.id ? "bg-blue-50 ring-1 ring-blue-400" : "hover:bg-gray-50"}`}
                  >
                    <span className="font-mono font-medium text-gray-800">
                      {d.bookEntryNo || d.refNo || d.id}
                    </span>
                    <span className="ml-2 text-gray-500">
                      {"from" in d ? "đến" : "đi"}
                    </span>
                    <p className="mt-0.5 text-gray-600">{d.title || "(không có trích yếu)"}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <label className="block text-xs text-gray-600" htmlFor="lien-quan-loai">
            Quan hệ
            <OChon
              id="lien-quan-loai"
              value={quanHe}
              onChange={e => setQuanHe(e.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs"
            >
              {Object.entries(NHAN_QUAN_HE).map(([ma, n]) => (
                <option key={ma} value={ma}>{n.di}</option>
              ))}
            </OChon>
          </label>
          <input
            value={ghiChu}
            onChange={e => setGhiChu(e.target.value)}
            placeholder="Ghi chú (không bắt buộc)"
            className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={dangGui || !dich}
              onClick={noi}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Nối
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

  // Chưa có quan hệ nào thì chỉ hiện nút nối, không hiện khối rỗng: phần lớn công văn
  // đứng một mình, thêm một dòng "chưa có dữ liệu" vào mọi hồ sơ chỉ làm loãng màn hình.
  if (!ds.length) {
    return <div className="rounded-xl border border-gray-200 bg-white p-3">{themDuoc}</div>;
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3">
      <p className="mb-2 text-xs font-semibold text-gray-700">Văn bản liên quan ({ds.length})</p>
      <ul className="space-y-2">
        {ds.map(v => {
          const nhan = NHAN_QUAN_HE[v.relation] || NHAN_QUAN_HE.LIEN_QUAN;
          // `chieu` cho biết hồ sơ đang xem là bên chủ động hay bên bị tác động —
          // "thu hồi văn bản kia" và "bị văn bản kia thu hồi" là hai chuyện ngược
          // hẳn nhau, hiện chung một chữ là đọc sai nghĩa.
          const chu = v.chieu === "di" ? nhan.di : nhan.ve;
          return (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => navigate(`/${role}/documents/${v.document_direction === "INBOUND" ? "incoming" : "outgoing"}/${v.app_id}`)}
                className="w-full rounded-lg border border-gray-200 p-2 text-left text-xs hover:bg-gray-50"
              >
                <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-medium ${nhan.lop}`}>{chu}</span>
                <span className="ml-2 font-mono font-medium text-gray-800">{v.code_number || "(chưa có số)"}</span>
                <p className="mt-0.5 text-gray-600">{v.title_summary}</p>
                {v.note && <p className="mt-0.5 italic text-gray-500">{v.note}</p>}
              </button>
            </li>
          );
        })}
      </ul>
      {themDuoc}
    </div>
  );
}
