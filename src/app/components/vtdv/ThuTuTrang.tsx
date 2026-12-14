// Dải thu nhỏ các trang ảnh chụp, đổi thứ tự bằng nút.
//
// VÌ SAO: chọn nhiều ảnh trong hộp thoại của hệ điều hành thì thứ tự nhận về là
// thứ tự người dùng bấm hoặc thứ tự tên tệp — không phải thứ tự trang. Ảnh điện
// thoại tên "IMG_2031.jpg" thì không ai nhìn tên mà biết trang nào. Bày thu nhỏ ra
// để nhìn thấy, và cho đổi ngay tại chỗ: trước khi OCR thì chỉ gộp lại PDF, sau khi
// OCR thì ghép lại kết quả từng trang, không phải nhận dạng lại hàng phút.
//
// Nút mũi tên chứ không kéo thả: kéo thả trên màn cảm ứng và với người dùng bàn
// phím là chuyện khác hẳn, còn hai nút thì ai cũng bấm được.
import { ArrowLeft, ArrowRight } from "lucide-react";

export default function ThuTuTrang({ anhUrl, khoa, onDoi, ghiChu }: Readonly<{
  anhUrl: string[];
  /** Đang OCR hay đang gộp lại thì không cho đổi giữa chừng */
  khoa?: boolean;
  onDoi: (tu: number, den: number) => void;
  ghiChu?: string;
}>) {
  if (anhUrl.length < 2) return null;
  return (
    <div className="mb-4 rounded-xl border border-gray-200 bg-white p-3">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs font-semibold text-gray-700">Thứ tự trang ({anhUrl.length} ảnh)</p>
        <p className="text-[11px] text-gray-500">{ghiChu || "Sai thứ tự thì bấm mũi tên để đổi; không cần chọn lại ảnh."}</p>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {anhUrl.map((url, i) => (
          <div key={url} className="flex w-[104px] shrink-0 flex-col items-center gap-1.5">
            <div className="relative h-32 w-[104px] overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
              <img src={url} alt={`Trang ${i + 1}`} className="h-full w-full object-contain" />
              <span className="absolute left-1 top-1 rounded bg-gray-900/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                Trang {i + 1}
              </span>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => onDoi(i, i - 1)}
                disabled={khoa || i === 0}
                aria-label={`Chuyển trang ${i + 1} lên trước`}
                className="rounded-md border border-gray-200 p-1 text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDoi(i, i + 1)}
                disabled={khoa || i === anhUrl.length - 1}
                aria-label={`Chuyển trang ${i + 1} ra sau`}
                className="rounded-md border border-gray-200 p-1 text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
