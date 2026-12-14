// Đối chiếu từng trường metadata với VÙNG TƯƠNG ỨNG trên ảnh trang.
//
// Văn thư nhìn ô "Số hiệu: 212/QĐ-UBND" thì không biết máy lấy con số ấy ở đâu trên
// trang. Muốn kiểm phải tự dò bằng mắt giữa ảnh gốc và ô nhập — đúng việc mà máy nên
// làm hộ. Bấm vào một trường ở đây là khung sáng lên đúng chỗ nó đọc ra.
//
// Dùng ảnh trang DỰNG LẠI bằng pdf.js chứ không dùng khung xem PDF của trình duyệt:
// khung ấy tự cuộn và tự phóng to theo ý nó, nên khung phủ lên sẽ trôi khỏi chữ. Ảnh
// dựng lại thì toạ độ 0..1 phủ đúng ở mọi cỡ.
import { useEffect, useRef, useState } from "react";
import { ScanSearch } from "lucide-react";
import { moTaiLieuPdf } from "../../services/ocrLazy";
import { timVungChoTruong, khungCss, type VungTruong } from "../../services/vungTruongOcr";
import type { OcrLayout } from "../../services/ocrTypes";

const NHAN: Record<string, string> = {
  docNo: "Số hiệu",
  issueDate: "Ngày ban hành",
  from: "Nơi gửi",
  subject: "Trích yếu",
};

export default function DoiChieuVungOcr({
  tep, layout, truong,
}: Readonly<{
  tep: File | null;
  layout: OcrLayout | undefined;
  truong: Record<string, string | undefined>;
}>) {
  const [anh, setAnh] = useState("");
  const [dangDung, setDangDung] = useState(false);
  const [chon, setChon] = useState<string | null>(null);
  const [loi, setLoi] = useState("");
  const huy = useRef(false);

  const vung: Record<string, VungTruong> = timVungChoTruong(truong, layout);
  const coVung = Object.keys(vung);

  useEffect(() => {
    huy.current = false;
    setAnh("");
    setLoi("");
    if (!tep || !layout) return () => { huy.current = true; };

    const laAnh = /^image\//.test(tep.type) || /\.(jpe?g|png)$/i.test(tep.name);
    if (laAnh) {
      const url = URL.createObjectURL(tep);
      setAnh(url);
      return () => { huy.current = true; URL.revokeObjectURL(url); };
    }

    setDangDung(true);
    (async () => {
      try {
        const taiLieu = await moTaiLieuPdf(tep);
        // Chỉ trang ĐẦU: bộ phân vùng cũng chỉ trả bố cục thể thức của trang đầu, và
        // mọi trường metadata đều nằm ở đó. Dựng cả tệp trăm trang chỉ để phủ bốn
        // cái khung là phí bộ nhớ trình duyệt.
        // pdf.js đánh số trang từ 1, không phải 0. Gọi 0 thì `pdf.getPage` ném
        // "Invalid page request." và khối này chỉ hiện một ô lỗi — không ảnh, không
        // khung nào — trong khi phần nối trường vẫn chạy nên nhìn như đã hoạt động.
        // Mọi nơi khác trong dự án đều gọi từ 1; đây từng là chỗ duy nhất đếm từ 0.
        const canvas = await taiLieu.dungAnhTrang(1);
        if (huy.current) return;
        setAnh(canvas.toDataURL("image/png"));
      } catch (e) {
        if (!huy.current) setLoi(e instanceof Error ? e.message : "Không dựng được ảnh trang");
      } finally {
        if (!huy.current) setDangDung(false);
      }
    })();
    return () => { huy.current = true; };
  }, [tep, layout]);

  // Không có bố cục (đường Tesseract không trả) hoặc không nối được trường nào thì
  // ẩn hẳn, thay vì hiện một khung rỗng khiến người dùng tưởng tính năng hỏng.
  if (!layout || coVung.length === 0) return null;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3">
      <div className="mb-2 flex items-center gap-2">
        <ScanSearch className="h-4 w-4 text-gray-500" />
        <p className="text-xs font-semibold text-gray-700">Đối chiếu với ảnh gốc</p>
        <span className="text-[11px] text-gray-500">bấm một trường để soi đúng chỗ trên trang</span>
      </div>

      <div className="mb-2 flex flex-wrap gap-1.5">
        {coVung.map(ten => (
          <button
            key={ten}
            type="button"
            onClick={() => setChon(chon === ten ? null : ten)}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
              chon === ten
                ? "border-blue-500 bg-blue-50 text-blue-700"
                : "border-gray-300 text-gray-700 hover:bg-gray-50"}`}
          >
            {NHAN[ten] || ten}
          </button>
        ))}
      </div>

      {chon && vung[chon] && (
        <p className="mb-2 rounded-lg bg-gray-50 px-2.5 py-2 text-xs text-gray-700">
          Dòng trên ảnh: <span className="font-medium">{vung[chon].dong}</span>
        </p>
      )}

      {dangDung && <p className="text-xs text-gray-500">Đang dựng ảnh trang…</p>}
      {loi && <p className="rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-800">{loi}</p>}

      {/* HAI thẻ lồng nhau, và phải tách bạch:
            ngoài — thẻ CUỘN, bị kẹp chiều cao
            trong — thẻ ĐỊNH VỊ, cao đúng bằng ảnh
          Gộp làm một là khung phủ lấy thẻ bị kẹp làm gốc toạ độ: đo được ảnh cao
          855,8px trong thẻ kẹp 520px, nên mọi khung bị nén còn 60,8% và trôi lên
          trên chừng một dòng rưỡi — vẫn nằm trên trang nên nhìn qua tưởng đúng, mà
          đó mới là kiểu sai tệ nhất ở màn đối chiếu: văn thư soi nhầm dòng rồi xác
          nhận một giá trị sai. */}
      {anh && (
        <div className="max-h-[520px] overflow-auto rounded-lg border border-gray-200">
          <div className="relative">
            {/* `block` để ảnh không có khoảng trắng dưới đáy, nếu không thẻ định vị
                cao hơn ảnh vài pixel và khung lệch theo. */}
            <img src={anh} alt="Trang đầu tài liệu" className="block w-full" />
            {coVung.map(ten => (
              <div
                key={ten}
                style={khungCss(vung[ten].bbox)}
                className={`pointer-events-none absolute rounded-sm border-2 transition-colors ${
                  chon === ten
                    ? "border-blue-500 bg-blue-500/20"
                    : chon
                      ? "border-transparent"
                      : "border-amber-400/70"}`}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
