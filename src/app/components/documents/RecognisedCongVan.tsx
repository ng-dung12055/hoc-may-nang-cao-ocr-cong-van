import type { ReactNode } from "react";
import { layoutTuKhoi, parseCongVanLayout, type CongVanLayout } from "../../utils/congVanLayout";
import type { OcrLayout } from "../../services/ocrTypes";
import ChuSoat, { type CauHinhSoat } from "./ChuSoat";

/**
 * Times New Roman đúng như Nghị định 30/2020/NĐ-CP quy định cho văn bản hành chính.
 *
 * Cũng là lý do kỹ thuật: `font-serif` của Tailwind rơi vào Georgia trước, mà
 * Georgia thiếu phần lớn ký tự tiếng Việt dựng sẵn nên trình duyệt phải ghép chữ
 * nền với dấu lấy từ font khác — chữ hiện ra thành "phiê´u", "phâ`n", "Sô´".
 */
const FONT_VAN_BAN = '"Times New Roman", Times, "Liberation Serif", "Nimbus Roman", serif';

/** Gạch chân ngắn dưới tên cơ quan ban hành và dưới tiêu ngữ, theo mẫu thể thức */
function GachChan({ width }: Readonly<{ width: string }>) {
  return <div className="mx-auto mt-1 h-px bg-gray-800" style={{ width }} />;
}

/**
 * Một dòng chữ của thể thức; khi đang sửa thì gõ được ngay tại chỗ.
 *
 * SỬA NGAY TRÊN BỐ CỤC, không đưa văn thư sang một ô textarea phẳng: ô phẳng mất
 * hết hình dáng công văn — hai cột thể thức, thụt đầu dòng, khối chữ ký — nên
 * người sửa phải tự hình dung chữ nào đang ở đâu (List bug P2 #4). Ở đây chữ sai
 * nằm đúng chỗ nó hiện, bấm vào là sửa.
 *
 * Ghi nhận khi RỜI Ô (onBlur), không theo từng phím: contentEditable mà bị React
 * dựng lại mỗi phím là mất con trỏ. Ô để trống thì dòng đó bị bỏ khi lưu.
 *
 * `key={chu}` ở ô gõ được: chữ tô màu tách dòng thành nhiều nút, mà người gõ có thể
 * đã xoá mất vài nút trong số đó. Chữ đổi thì dựng ô mới hẳn, không để React vá vào
 * những nút không còn trên trang (vá là sập màn hình).
 */
function DongChu({ chu, className, style, dangSua, onDoi, soat }: Readonly<{
  chu: string;
  className?: string;
  style?: React.CSSProperties;
  dangSua?: boolean;
  onDoi?: (moi: string) => void;
  soat?: CauHinhSoat;
}>) {
  if (!dangSua || !onDoi) return <p className={className} style={style}><ChuSoat chu={chu} soat={soat} /></p>;
  return (
    <p
      key={chu}
      className={`${className ?? ""} -mx-1 rounded px-1 outline-dashed outline-1 outline-blue-300 focus:bg-blue-50/60 focus:outline-blue-500`}
      style={style}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      onBlur={(event) => onDoi((event.currentTarget.textContent || "").replace(/\s+/g, " ").trim())}
    >
      <ChuSoat chu={chu} soat={soat} />
    </p>
  );
}

/**
 * Dựng lại toàn văn OCR theo bố cục thể thức công văn hành chính.
 *
 * Khi không nhận ra đủ dấu mốc thể thức (văn bản lạ, OCR quá xấu) thì in nguyên
 * văn theo dòng — thà thô còn hơn dựng sai hình dáng một văn bản hành chính.
 */
export default function RecognisedCongVan({ text, khoi, daSuaTay, layoutSan, dangSua, onDoi, soat }: Readonly<{
  text: string;
  khoi?: OcrLayout;
  /**
   * Toàn văn đã được người sửa tay. Khi ấy các khối toạ độ là bản CŨ, không dùng nữa.
   */
  daSuaTay?: boolean;
  /** Bố cục do nơi gọi giữ (đang sửa): dùng thẳng, không dò lại từ chữ. */
  layoutSan?: CongVanLayout | null;
  /** Đang ở chế độ sửa tại chỗ — mọi dòng gõ được, mỗi lần rời ô gọi `onDoi`. */
  dangSua?: boolean;
  onDoi?: (layout: CongVanLayout) => void;
  /** Có thì tô màu chữ nghi sai chính tả ngay trên bố cục */
  soat?: CauHinhSoat;
}>) {
  // Ưu tiên bố cục máy chủ phân vùng theo toạ độ; không có thì mới dò theo mốc chữ.
  //
  // TRỪ KHI người đã sửa tay. Các khối `khoi.blocks` là chữ máy đọc ra lúc OCR và
  // KHÔNG được sửa theo — nên khi có bố cục toạ độ, màn hình dựng hoàn toàn từ khối
  // và bỏ qua hẳn `text`. Hệ quả đo được: văn thư sửa một chữ máy đọc sai, bấm "Lưu
  // chỉnh sửa", màn hình vẫn hiện y nguyên chữ cũ. Họ tin là đã sửa xong; hồ sơ mang
  // bản đã sửa trong contentText mà không ai đọc được, còn cái hiện ra vẫn là bản sai.
  //
  // Sửa tay rồi thì CHỮ là bản gốc của sự thật, toạ độ chỉ là cách bày. Dựng lại bố
  // cục từ chính chữ đã sửa: vẫn ra đúng hình dáng công văn, chỉ khác là đúng chữ.
  const dungKhoi = khoi?.complete && !daSuaTay;
  const layout = layoutSan ?? ((dungKhoi ? layoutTuKhoi(khoi.blocks) : null) ?? parseCongVanLayout(text));

  if (!layout) {
    return (
      <div className="text-[15px] leading-8 text-gray-800" style={{ fontFamily: FONT_VAN_BAN }}>
        {text.split("\n").map((line, index) => (
          <p key={`${index}-${line.slice(0, 24)}`} className={line.trim() ? "" : "h-4"}><ChuSoat chu={line} soat={soat} /></p>
        ))}
      </div>
    );
  }

  const doi = (phan: Partial<CongVanLayout>) => onDoi?.({ ...layout, ...phan });
  const doiMang = (ten: "trichYeu" | "kinhGui" | "noiDung" | "noiNhan" | "khoiKy", index: number, moi: string) =>
    doi({ [ten]: layout[ten].map((d, i) => (i === index ? moi : d)) });
  const dong = (chu: string | undefined, className: string, onDoiDong: (moi: string) => void, style?: React.CSSProperties): ReactNode =>
    chu === undefined ? null : <DongChu chu={chu} className={className} style={style} dangSua={dangSua} soat={soat} onDoi={onDoiDong} />;

  return (
    <div className="text-[15px] leading-7 text-gray-900" style={{ fontFamily: FONT_VAN_BAN }}>
      {dangSua && (
        <p className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800" style={{ fontFamily: "inherit" }}>
          Bấm vào dòng cần sửa, sửa xong bấm ra ngoài. Dòng để trống sẽ bị bỏ khi lưu.
        </p>
      )}
      {/* Ô 1-2-3-4: tên cơ quan và số ký hiệu bên trái, quốc hiệu và ngày tháng bên phải */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
        <div className="text-center">
          {dong(layout.coQuanChuQuan, "text-[13px] uppercase", (moi) => doi({ coQuanChuQuan: moi }))}
          {layout.coQuanBanHanh !== undefined && (
            <>
              {dong(layout.coQuanBanHanh, "text-[13px] font-bold uppercase", (moi) => doi({ coQuanBanHanh: moi }))}
              <GachChan width="55%" />
            </>
          )}
          {dong(layout.soKyHieu, "mt-3 text-[14px]", (moi) => doi({ soKyHieu: moi }))}
          {layout.trichYeu.length > 0 && (
            <div className="mt-1 text-[13px] italic leading-6">
              {layout.trichYeu.map((line, index) => (
                <DongChu key={`${index}-${line.slice(0, 20)}`} chu={line} dangSua={dangSua} soat={soat} onDoi={(moi) => doiMang("trichYeu", index, moi)} />
              ))}
            </div>
          )}
        </div>
        <div className="text-center">
          {dong(layout.quocHieu, "text-[13px] font-bold uppercase", (moi) => doi({ quocHieu: moi }))}
          {layout.tieuNgu !== undefined && (
            <>
              {dong(layout.tieuNgu, "text-[14px] font-bold", (moi) => doi({ tieuNgu: moi }))}
              <GachChan width="65%" />
            </>
          )}
          {dong(layout.diaDanhNgayThang, "mt-3 text-[14px] italic", (moi) => doi({ diaDanhNgayThang: moi }))}
        </div>
      </div>

      {/* Ô 6: gửi một nơi thì viết liền sau nhãn; gửi nhiều nơi thì nhãn đứng
          riêng, mỗi nơi nhận một dòng thụt vào (Nghị định 30, Phụ lục I) */}
      {layout.kinhGui.length > 0 && (
        <div className="mt-9 text-[15px]">
          {layout.kinhGui.length === 1 ? (
            <DongChu chu={layout.kinhGui[0]} className="text-center" dangSua={dangSua} soat={soat} onDoi={(moi) => doiMang("kinhGui", 0, moi)} />
          ) : (
            <>
              <DongChu chu={layout.kinhGui[0]} className="indent-10" dangSua={dangSua} soat={soat} onDoi={(moi) => doiMang("kinhGui", 0, moi)} />
              <div className="ml-16">
                {layout.kinhGui.slice(1).map((noiNhan, index) => (
                  <DongChu key={`${index}-${noiNhan.slice(0, 20)}`} chu={noiNhan} dangSua={dangSua} soat={soat} onDoi={(moi) => doiMang("kinhGui", index + 1, moi)} />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Thân bài: căn đều và thụt đầu dòng 1cm như quy định về trình bày văn bản */}
      <div className="mt-6 space-y-3 text-justify leading-8">
        {layout.noiDung.map((doan, index) => (
          <DongChu key={`${index}-${doan.slice(0, 24)}`} chu={doan} className="indent-10" dangSua={dangSua} soat={soat} onDoi={(moi) => doiMang("noiDung", index, moi)} />
        ))}
      </div>

      {/* Ô 7 và 9: nơi nhận bên trái, quyền hạn - chức vụ - họ tên người ký bên phải */}
      {(layout.noiNhan.length > 0 || layout.khoiKy.length > 0) && (
        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div className="text-[13px] leading-6">
            {layout.noiNhan.map((line, index) => (
              <DongChu key={`${index}-${line.slice(0, 20)}`} chu={line} className={index === 0 ? "font-bold italic" : ""} dangSua={dangSua} soat={soat} onDoi={(moi) => doiMang("noiNhan", index, moi)} />
            ))}
          </div>
          <div className="text-center text-[13px] leading-6">
            {layout.khoiKy.map((line, index) => (
              <DongChu
                key={`${index}-${line.slice(0, 20)}`}
                chu={line}
                // Dòng cuối khối là họ tên người ký, đặt cách ra một khoảng đúng
                // chỗ chữ ký tay và con dấu chiếm trên bản giấy
                className={index === layout.khoiKy.length - 1 && layout.khoiKy.length > 1 ? "mt-16 font-bold" : "font-bold uppercase"}
                dangSua={dangSua}
                soat={soat}
                onDoi={(moi) => doiMang("khoiKy", index, moi)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
