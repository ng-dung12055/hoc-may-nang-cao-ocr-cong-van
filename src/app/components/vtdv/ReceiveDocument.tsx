import { useState, useRef, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Upload, FileText, Bot, CheckCircle, ArrowRight, X, Edit3, Eye, ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router";
import RecognisedCongVan from "../documents/RecognisedCongVan";
import { useDocuments } from "../../context/DocumentContext";
import { runOcrOnFile, nhanDangTaiLieu, docVanBanWord, type KetQuaNhanDang } from "../../services/ocrLazy";
import { checkServerOcr, runServerOcr, type ServerOcrInfo } from "../../services/ocrLazy";
import { extractDocumentFields } from "../../services/ocrFieldExtractor";
import { phanLoaiVanBan, type KetQuaPhanLoai } from "../../services/phanLoaiVanBan";
import DoiChieuVungOcr from "./DoiChieuVungOcr";
import SoatChinhTaOcr from "./SoatChinhTaOcr";
import { loiDeTo, type CauHinhSoat } from "../documents/ChuSoat";
import DanhSachDaSua from "./DanhSachDaSua";
import { doiVetTheoBanMoi, thayVaGhiVet, vetTheoDoan, type VetSua } from "../../utils/vetSuaChu";
import { napMoHinhChinhTa } from "../../services/napMoHinhChinhTa";
import type { MoHinhChinhTa } from "../../services/moHinhChinhTa";
import { dongTuLayout } from "../../services/dongTrenAnh";
import { useSettings } from "../../context/SettingsContext";
import { uploadDocumentFile, api, type PadesReport, type PadesSignature } from "../../services/apiClient";
import type { InboundDoc } from "../../context/DocumentContext";
import type { DongTrenAnh, KetQuaTrangOcr, OcrLayout, OcrOutcome } from "../../services/ocrTypes";
import { layoutThanhVanBan, layoutTuKhoi, parseCongVanLayout, type CongVanLayout } from "../../utils/congVanLayout";
import { useActivity } from "../../context/ActivityContext";
import { useRole } from "../../context/RoleContext";
import { useDirectory } from "../../services/directory";
import OChon from "../shared/OChon";
import { chuanHoaNgayViet, goNgayViet, loiNgayBanHanh, loiNgayDen } from "../../utils/ngayViet";
import { gopAnhThanhPdf } from "../../services/gopAnhThanhPdf";
import { doiViTri, gopKetQuaTrang } from "../../services/gopKetQuaOcr";
import ThuTuTrang from "./ThuTuTrang";
import { boCucGuiDuoc, catToanVan, moTaGioiHan } from "../../utils/gioiHanDuLieuGui";

type Step = "upload" | "ocr" | "metadata" | "confirm";

const TYPES = ["Công văn", "Quyết định", "Thông báo", "Báo cáo", "Kế hoạch", "Tờ trình"];
const PRIORITIES = ["Thường", "Quan trọng", "Khẩn", "Thượng khẩn"];
const CONFIDENTIALITIES = ["Thường", "Mật", "Tối mật", "Tuyệt mật"];

/**
 * Đích danh mà chưa chọn ai thì KHÔNG đi tiếp.
 *
 * Trước đây tick "Gửi đích danh" rồi bỏ trống ô người nhận vẫn tải tệp, ghi sổ
 * bình thường. Hồ sơ ra đời với cờ đích danh bật và tên người nhận trống — máy chủ
 * so tên người mở với tên người nhận, trống thì không khớp ai, nên tệp và nội dung
 * bị che với TẤT CẢ, kể cả người lẽ ra phải nhận. Một hồ sơ không ai mở được.
 */
const LOI_THIEU_NGUOI_DICH_DANH = "Đã đánh dấu gửi đích danh — chọn người nhận trước, hoặc bỏ đánh dấu.";

const emptyForm = () => ({
  docNo: "",
  type: "Công văn",
  from: "",
  date: "",
  receivedDate: new Date().toLocaleDateString("vi-VN"),
  subject: "",
  priority: "Thường",
  confidentiality: "Thường",
  bookNo: "",
  department: "",
  note: "",
});

const formatFileSize = (bytes: number) => {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

/**
 * Toàn văn công văn do OCR nhận dạng — đây mới là thứ hệ thống tạo ra thêm so
 * với tệp người dùng đã có, nên để làm khung chính ở bước đối soát.
 *
 * Giữ nguyên cách ngắt dòng của bản giấy để mắt dò theo bản gốc cho nhanh, dùng
 * chữ có chân cỡ vừa đọc thay vì monospace. Chữ ở đây chọn và Ctrl+F được —
 * điểm khác biệt thật so với việc nhìn lại tấm ảnh.
 */
function FullText({ text, confidence, engine, khoi, onSua, daSua, boQua, onChonChu, vet, onHoanTac }: Readonly<{
  text: string;
  confidence: number | null;
  engine: string;
  khoi?: OcrLayout;
  /** Có hàm này thì hiện nút sửa; không có thì chỉ đọc */
  onSua?: (chuMoi: string) => void;
  daSua?: boolean;
  /** Chữ đã bấm "Bỏ qua" ở tab Soát chính tả — không tô nữa */
  boQua: ReadonlySet<string>;
  /** Bấm vào một chữ tô màu */
  onChonChu: (tu: string) => void;
  /** Những chỗ đã sửa, vị trí tính theo `text` */
  vet: readonly VetSua[];
  onHoanTac: (vet: readonly VetSua[]) => void;
}>) {
  const [dangSua, setDangSua] = useState(false);
  const [nhap, setNhap] = useState(text);
  /**
   * Hai cách sửa. "boCuc": sửa ngay trên hình dáng công văn, từng dòng tại chỗ —
   * mặc định, vì đây là thứ bên kiểm thử đòi ("căn chỉnh lại format, căn lề tương tự
   * như Word", List bug P2 #4). "tho": ô văn bản phẳng như cũ, cho văn bản mà bộ dò
   * không nhận ra thể thức, hoặc khi cần thêm bớt cả dòng.
   */
  const [kieuSua, setKieuSua] = useState<"boCuc" | "tho">("boCuc");
  const [layoutSua, setLayoutSua] = useState<CongVanLayout | null>(null);

  // Chữ mới về (chạy lại OCR chẳng hạn) thì bỏ bản đang gõ dở, tránh cảnh người
  // dùng sửa trên một bản đã cũ mà không biết
  useEffect(() => { setNhap(text); setDangSua(false); setLayoutSua(null); }, [text]);

  /** Bố cục đang hiện — cùng một luật chọn với RecognisedCongVan. */
  const boCucHienTai = (): CongVanLayout | null =>
    ((khoi?.complete && !daSua) ? layoutTuKhoi(khoi.blocks) : null) ?? parseCongVanLayout(text);
  // Tô chữ nghi sai ngay trên bố cục. Mô hình chưa về hoặc tải hỏng thì toàn văn vẫn
  // đọc và sửa được như thường, chỉ là không có màu.
  const [mh, setMh] = useState<MoHinhChinhTa | null>(null);
  const [loiNapMh, setLoiNapMh] = useState(false);
  const [toMau, setToMau] = useState(true);
  useEffect(() => {
    if (text) napMoHinhChinhTa().then(setMh, () => setLoiNapMh(true));
  }, [text]);
  const chonChu = useRef(onChonChu);
  chonChu.current = onChonChu;
  const cacDoan = useMemo(() => {
    const bc = boCucHienTai();
    return (bc ? Object.values(bc).flat() as (string | undefined)[] : text.split("\n")).filter((d): d is string => Boolean(d));
  }, [text, khoi, daSua]); // eslint-disable-line react-hooks/exhaustive-deps
  const soat = useMemo<CauHinhSoat | undefined>(() => (mh && toMau
    ? { mh, boQua, onChon: tu => chonChu.current(tu), vet: vetTheoDoan(text, vet, cacDoan) }
    : undefined), [mh, toMau, boQua, text, vet, cacDoan]);
  // Đang sửa thì bấm vào chữ là để đặt con trỏ gõ, không phải để nhảy sang tab khác
  const soatKhiSua = useMemo(() => soat && { ...soat, onChon: undefined }, [soat]);
  const demLoi = useMemo(() => {
    if (!mh) return null;
    const loi = cacDoan.flatMap(d => loiDeTo(d, { mh, boQua }));
    const chacSai = loi.filter(l => l.mucDo === "loi").length;
    return { loi: chacSai, nghi: loi.length - chacSai };
  }, [mh, boQua, cacDoan]);
  const soMaySua = vet.filter(v => v.nguon === "may").length;

  const batDauSua = () => {
    const bc = boCucHienTai();
    setLayoutSua(bc);
    setKieuSua(bc ? "boCuc" : "tho");
    setNhap(text);
    setDangSua(true);
  };
  const doiKieuSua = () => {
    if (kieuSua === "boCuc") {
      // Sang thô: mang theo những gì đã sửa trên bố cục
      setNhap(layoutSua ? layoutThanhVanBan(layoutSua) : text);
      setKieuSua("tho");
      return;
    }
    const bc = parseCongVanLayout(nhap);
    if (!bc) return; // chữ thô chưa ra thể thức thì chưa sang bố cục được
    setLayoutSua(bc);
    setKieuSua("boCuc");
  };
  const luuSua = () => {
    onSua?.(kieuSua === "boCuc" && layoutSua ? layoutThanhVanBan(layoutSua) : nhap);
    setDangSua(false);
  };

  return (
    <div className="mx-auto min-h-[680px] w-full max-w-[760px] rounded-xl border border-gray-200 bg-white p-5 sm:p-8">
      {onSua && text && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-gray-500">
            {dangSua
              ? (kieuSua === "boCuc"
                ? "Bấm vào dòng cần sửa ngay trên bố cục. Bản OCR thô vẫn được giữ nguyên để hậu kiểm."
                : "Sửa trên văn bản phẳng, mỗi dòng một dòng của bản giấy. Bản OCR thô vẫn được giữ để hậu kiểm.")
              : daSua ? "Toàn văn đã được hiệu chỉnh thủ công." : "Đối chiếu với bản gốc; thấy chữ sai thì bấm Sửa."}
          </p>
          <div className="flex gap-2">
            {dangSua ? (
              <>
                <button type="button" onClick={luuSua}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700">
                  Lưu chỉnh sửa
                </button>
                <button type="button" onClick={doiKieuSua}
                  title={kieuSua === "boCuc" ? "Chuyển sang ô văn bản phẳng để thêm bớt cả dòng" : "Quay lại sửa ngay trên bố cục công văn"}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50">
                  {kieuSua === "boCuc" ? "Sửa dạng văn bản thô" : "Sửa trên bố cục"}
                </button>
                <button type="button" onClick={() => { setNhap(text); setLayoutSua(null); setDangSua(false); }}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50">
                  Huỷ
                </button>
              </>
            ) : (
              <button type="button" onClick={batDauSua}
                className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
                <Edit3 className="h-3.5 w-3.5" /> Sửa chữ OCR đọc sai
              </button>
            )}
          </div>
        </div>
      )}
      {dangSua && kieuSua === "tho" && (
        // Ô sửa dùng phông có chân, cùng cỡ chữ với bản đọc: mắt đang dò theo bản
        // gốc thì đổi phông giữa chừng là mất mạch.
        <textarea
          value={nhap}
          onChange={e => setNhap(e.target.value)}
          spellCheck={false}
          className="mb-4 h-[560px] w-full resize-y rounded-xl border border-blue-300 bg-blue-50/30 p-4 font-serif text-[15px] leading-8 outline-none focus:border-blue-500"
        />
      )}
      <div className="mb-4 flex flex-wrap items-center gap-1.5 border-b border-gray-200 pb-2 text-xs">
        <div className={`h-2 w-2 rounded-full ${confidence !== null ? "bg-green-500" : "bg-gray-300"}`} />
        <span className={`font-semibold ${confidence !== null ? "text-green-700" : "text-gray-500"}`}>
          {confidence !== null
            ? `Độ tin cậy OCR: ${confidence}%${engine ? ` · ${engine}` : ""}`
            : "Chưa chạy OCR cho văn bản này"}
        </span>
        {confidence !== null && (
          <span className="text-gray-400">· đối chiếu tab "Ảnh gốc" nếu có chữ ngờ ngợ</span>
        )}
      </div>
      {text && (demLoi || loiNapMh) && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-gray-600">
          {demLoi ? (
            <>
              <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700">{demLoi.loi} chữ sai</span>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">{demLoi.nghi} chữ nghi ngờ</span>
              {soMaySua > 0 && <span className="rounded-full bg-green-100 px-2 py-0.5 font-semibold text-green-800">{soMaySua} chữ máy đã sửa</span>}
              <label className="flex items-center gap-1 text-xs">
                <input type="checkbox" checked={toMau} onChange={e => setToMau(e.target.checked)} /> Tô màu
              </label>
              {!dangSua && toMau && demLoi.loi + demLoi.nghi > 0 && <span className="text-gray-400">· bấm vào chữ tô màu để sửa</span>}
            </>
          ) : "Không tải được mô hình chính tả nên chưa tô được chữ nghi sai."}
        </div>
      )}
      {!dangSua && <DanhSachDaSua text={text} vet={vet} onHoanTac={onHoanTac} />}
      {dangSua && kieuSua === "boCuc" && layoutSua ? (
        <RecognisedCongVan text={text} layoutSan={layoutSua} dangSua onDoi={setLayoutSua} soat={soatKhiSua} />
      ) : dangSua ? null : text ? (
        <RecognisedCongVan text={text} khoi={khoi} daSuaTay={daSua} soat={soat} />
      ) : (
        <p className="text-sm italic text-gray-400">
          Không có văn bản OCR — bạn đã bỏ qua bước OCR hoặc file không hỗ trợ nhận dạng.
          Mở tab "Ảnh gốc" để nhập metadata thủ công.
        </p>
      )}
    </div>
  );
}

/**
 * Bản scan gốc để văn thư đối soát metadata.
 *
 * Phải là chính tệp người dùng tải lên — mọi cách "dựng lại" văn bản từ kết quả
 * OCR đều biến bước đối soát thành so sánh máy với chính máy, tức là vô nghĩa.
 * Có nút phóng to vì chữ trên ảnh chụp điện thoại thường nhỏ hơn khung xem.
 */
function ScanPreview({ fileUrl, isPdf, fileName }: { fileUrl: string; isPdf: boolean; fileName: string }) {
  const [zoom, setZoom] = useState(1);

  if (!fileUrl) {
    return (
      <div className="flex h-full min-h-[400px] items-center justify-center text-sm text-gray-500">
        Không còn giữ tệp gốc trong phiên này — chuyển sang tab "Văn bản OCR" để đối soát.
      </div>
    );
  }

  if (isPdf) {
    return <iframe src={fileUrl} title={`Bản gốc ${fileName}`} className="h-full min-h-[680px] w-full rounded-xl border border-gray-200 bg-white" />;
  }

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center gap-1 self-end rounded-lg bg-white/80 p-0.5 shadow-sm">
        {([1, 1.5, 2.5] as const).map(level => (
          <button
            key={level}
            onClick={() => setZoom(level)}
            className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${zoom === level ? "bg-blue-600 text-white" : "text-gray-600 hover:bg-gray-100"}`}
          >
            {level === 1 ? "Vừa khung" : `${level}×`}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-auto rounded-xl border border-gray-200 bg-white p-2">
        <img
          src={fileUrl}
          alt={`Bản gốc ${fileName}`}
          className="mx-auto block h-auto"
          style={{ width: `${zoom * 100}%`, maxWidth: zoom === 1 ? "100%" : "none" }}
        />
      </div>
    </div>
  );
}

/**
 * Kết quả xác minh một chữ ký số nhúng trong tệp, do MÁY CHỦ kết luận.
 *
 * Bốn kết luận, và không được gộp lại thành "hợp lệ / không hợp lệ":
 *
 *   NGUYEN_VEN            tệp còn nguyên như lúc ký, chữ ký khớp chứng thư kèm theo
 *   DA_SUA                nội dung đã bị sửa sau khi ký
 *   KHONG_HOP_LE          chữ ký không khớp chứng thư
 *   KHONG_XAC_MINH_DUOC   không đủ dữ liệu để kết luận
 *
 * "Không xác minh được" KHÁC HẲN "không hợp lệ", và người tiếp nhận cần phân biệt:
 * một bên là phải tra lại bằng cách khác, một bên là có cơ sở để từ chối.
 *
 * Chú ý dòng cuối: NGUYEN_VEN vẫn CHƯA phải là "hợp lệ" theo nghĩa pháp lý, vì hệ
 * thống chưa đối chiếu chuỗi tin cậy tới CA gốc và chưa tra danh sách thu hồi. Nói
 * rõ chỗ này quan trọng hơn là để giao diện trông gọn.
 */
function TheChuKy({ ck }: Readonly<{ ck: PadesSignature }>) {
  const mau = {
    TIN_CAY: "bg-emerald-50 border-emerald-300 text-emerald-900",
    NGUYEN_VEN: "bg-green-50 border-green-200 text-green-800",
    DA_SUA: "bg-red-50 border-red-200 text-red-800",
    KHONG_HOP_LE: "bg-red-50 border-red-200 text-red-800",
    KHONG_XAC_MINH_DUOC: "bg-amber-50 border-amber-200 text-amber-800",
  }[ck.ketLuan] || "bg-gray-50 border-gray-200 text-gray-700";
  const tieuDe = {
    TIN_CAY: "Tin cậy — chứng thư truy được tới CA gốc quốc gia",
    NGUYEN_VEN: "Tệp còn nguyên vẹn — chữ ký khớp chứng thư",
    DA_SUA: "TỆP ĐÃ BỊ SỬA SAU KHI KÝ",
    KHONG_HOP_LE: "Chữ ký không hợp lệ",
    KHONG_XAC_MINH_DUOC: "Không xác minh được chữ ký",
  }[ck.ketLuan] || ck.ketLuan;

  return (
    <div className={`rounded-lg border px-2.5 py-2 text-[12px] leading-relaxed ${mau}`}>
      <p className="font-semibold">Chữ ký #{ck.thuTu}: {tieuDe}</p>
      <p className="mt-0.5 opacity-90">{ck.lyDo}</p>
      {(ck.nguoiKy || ck.toChuc) && (
        <p className="mt-1">
          <span className="opacity-70">Người ký:</span> {ck.nguoiKy || "—"}
          {ck.toChuc ? ` · ${ck.toChuc}` : ""}
        </p>
      )}
      {ck.nhaCungCapCa && <p><span className="opacity-70">Chứng thư do:</span> {ck.nhaCungCapCa}</p>}
      {ck.thoiDiemKy && (
        <p><span className="opacity-70">Ký lúc:</span> {new Date(ck.thoiDiemKy).toLocaleString("vi-VN")}</p>
      )}
      {/* Chuỗi tin cậy là thứ trả lời câu "văn bản này có đúng của cơ quan ấy
          không". Hiện ra để người đọc tự thấy, chứ không bắt tin một chữ "tin cậy". */}
      {ck.chuoiTinCay && ck.chuoiTinCay.length > 1 && (
        <p className="mt-1">
          <span className="opacity-70">Chuỗi tin cậy:</span> {ck.chuoiTinCay.join(" ← ")}
        </p>
      )}
      {ck.canhBao?.map(c => <p key={c} className="mt-1 font-medium">⚠ {c}</p>)}
      {ck.ketLuan === "NGUYEN_VEN" && (
        <p className="mt-1 opacity-75">
          Chưa đối chiếu chuỗi tin cậy tới CA gốc và chưa tra danh sách thu hồi — kết luận này
          nói tệp không bị sửa, chưa phải là xác nhận giá trị pháp lý của chữ ký.
        </p>
      )}
    </div>
  );
}

export default function ReceiveDocument() {
  const navigate = useNavigate();
  const { addInbound, updateInboundStatus } = useDocuments();
  // Kết quả phân loại tên loại văn bản, kèm CĂN CỨ — hiện ra cho văn thư đối chiếu
  // chứ không âm thầm điền vào ô rồi thôi.
  const [phanLoai, setPhanLoai] = useState<KetQuaPhanLoai | null>(null);
  const { recordOcrJob, recordAudit } = useActivity();
  const { user } = useRole();
  // Phòng ban lấy từ bảng `departments` trên máy chủ. Trước đây là mảng 5 tên viết
  // cứng: phòng do quản trị viên tạo không bao giờ hiện ra, còn tên viết cứng lại
  // có thể không tồn tại trong DB — khi đó hồ sơ chuyển đi rồi biến mất khỏi mọi
  // hàng đợi vì không phòng nào khớp tên.
  const directory = useDirectory();
  const fileRef = useRef<HTMLInputElement>(null);
  // Tham số vận hành do quản trị viên đặt ở màn Cấu hình hệ thống (bảng system_settings)
  const settings = useSettings();
  const maxFileSizeMb = settings.number("max_file_size_mb");
  const ocrLanguage = settings.text("ocr_lang");
  const ocrThreshold = settings.number("ocr_threshold");

  const [step, setStep] = useState<Step>("upload");
  const [fileName, setFileName] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [intakeConfidentiality, setIntakeConfidentiality] = useState("Thường");
  // Đích danh tách hẳn khỏi độ mật: gửi cho ĐÚNG một người, không phụ thuộc nội
  // dung mật hay không. Xem chú thích ở ô nhập.
  const [laDichDanh, setLaDichDanh] = useState(false);
  const [nguoiNhanId, setNguoiNhanId] = useState("");
  const thieuNguoiDichDanh = laDichDanh && !nguoiNhanId;
  const [soPhongBi, setSoPhongBi] = useState("");
  const [niemPhong, setNiemPhong] = useState("NGUYEN_VEN");
  const [nguoiGiao, setNguoiGiao] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [ocrRunning, setOcrRunning] = useState(false);
  // Số lượt OCR. Tăng mỗi lần đổi/bỏ tệp; lượt cũ về sau thì tự rút lui.
  const luotOcr = useRef(0);
  // Cần cắt để DỪNG THẬT, không chỉ bỏ qua kết quả. Bỏ qua thôi thì lượt cũ vẫn
  // chiếm dịch vụ OCR hàng phút, và tệp vừa chọn phải xếp hàng sau một việc không
  // ai còn cần.
  const catOcr = useRef<AbortController | null>(null);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStageLabel, setOcrStageLabel] = useState("");

  /**
   * Dừng hẳn lượt OCR đang chạy.
   *
   * Ba việc phải đi LIỀN nhau, thiếu một là hỏng:
   *   - tăng số lượt  → kết quả về sau bị coi là của tệp cũ, không ghi đè tệp mới
   *   - cắt yêu cầu   → máy chủ OCR thôi làm, không đốt CPU cho tệp không ai cần
   *   - hạ cờ đang chạy → nếu không, khối `finally` của lượt bị huỷ sẽ bỏ qua việc
   *     hạ cờ (vì nó đã hết hiệu lực), màn hình treo vĩnh viễn ở "đang nhận dạng…
   *     0%" và tệp vừa chọn KHÔNG BAO GIỜ hiện được nút "Bắt đầu OCR". Đo được:
   *     bấm X rồi chọn tệp khác, chờ 60 giây vẫn kẹt ở 0%.
   */
  const dungOcr = () => {
    luotOcr.current += 1;
    catOcr.current?.abort();
    catOcr.current = null;
    setOcrRunning(false);
    setOcrProgress(0);
    setOcrStageLabel("");
  };
  const [ocrDone, setOcrDone] = useState(false);
  const [ocrText, setOcrText] = useState("");
  // Bản OCR thô, chỉ đặt ở LẦN SỬA ĐẦU TIÊN — xem chú thích chỗ onSua
  const [ocrTextThô, setOcrTextThô] = useState("");
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null);
  const [ocrMissingFields, setOcrMissingFields] = useState<string[]>([]);
  const [ocrError, setOcrError] = useState("");
  const [ocrEngine, setOcrEngine] = useState<"browser" | "server">("browser");
  const [ocrEngineUsed, setOcrEngineUsed] = useState("");
  // Khối thể thức do máy chủ phân vùng theo toạ độ; đường Tesseract không có
  const [ocrLayout, setOcrLayout] = useState<OcrLayout | undefined>();
  /** Toạ độ từng từ trang đầu (Tesseract) — để soát chính tả tô lỗi lên ảnh */
  const [ocrDongTrangDau, setOcrDongTrangDau] = useState<DongTrenAnh[] | undefined>();
  /** Chữ văn thư đã "Bỏ qua" khi soát — dùng chung cho tab Toàn văn và Soát chính tả */
  const [chuBoQua, setChuBoQua] = useState<ReadonlySet<string>>(new Set());
  /** Chỗ đã sửa trên toàn văn — để bôi xanh chữ máy sửa và liệt kê cũ → mới */
  const [vetGhi, setVetGhi] = useState<VetSua[]>([]);
  // Toàn văn bị thay ngoài đường sửa chữ (xoá, OCR lại) thì vết không khớp tự rơi ra
  const vetSua = useMemo(() => vetGhi.filter(v => ocrText.slice(v.batDau, v.ketThuc) === v.moi), [vetGhi, ocrText]);
  const hoanTacSua = (ds: readonly VetSua[]) => {
    const kq = thayVaGhiVet(ocrText, vetSua, ds.map(v => ({ batDau: v.batDau, ketThuc: v.ketThuc, moi: v.cu })), "nguoi");
    setOcrText(kq.text);
    setVetGhi(kq.vet);
  };
  /** Chữ vừa bấm ở Toàn văn, để tab Soát chính tả mở đúng chỗ */
  const [chuCanSoat, setChuCanSoat] = useState("");
  const dongSoatChinhTa = useMemo(() => ocrDongTrangDau ?? dongTuLayout(ocrLayout), [ocrDongTrangDau, ocrLayout]);
  // Phần toàn văn/bố cục sẽ đi cùng hồ sơ, đã qua trần (gioiHanDuLieuGui.ts). Tính
  // một lần mỗi khi kết quả OCR đổi: JSON hoá một bố cục lớn không rẻ.
  const gioiHanGui = useMemo(() => {
    const toanVan = catToanVan(ocrText);
    const boCuc = boCucGuiDuoc(ocrLayout);
    return { toanVan, toanVanTho: catToanVan(ocrTextThô), boCuc, canhBao: moTaGioiHan(toanVan, boCuc.daBo) };
  }, [ocrText, ocrTextThô, ocrLayout]);
  const [nhanDang, setNhanDang] = useState<KetQuaNhanDang | null>(null);
  const [dangSoi, setDangSoi] = useState(false);
  const [chuKyPdf, setChuKyPdf] = useState<PadesReport | null>(null);
  const [dangXacMinhKy, setDangXacMinhKy] = useState(false);
  // Bao nhiêu trang lấy chữ thẳng từ lớp văn bản, không qua nhận dạng
  const [soTrangDocThang, setSoTrangDocThang] = useState<number | null>(null);
  const [soTrangDaXuLy, setSoTrangDaXuLy] = useState<number | null>(null);
  const [serverOcr, setServerOcr] = useState<ServerOcrInfo>({ available: false });

  // Ảnh/PDF thật của bản scan để văn thư đối soát metadata. Trước đây chỗ này dựng
  // một trang giấy mô phỏng từ chính các trường vừa bóc tách — nhìn thì giống công
  // văn nhưng phần "Nơi nhận", "Nơi ký" là mẫu cứng, không phải nội dung bản gốc,
  // nên người đối soát thực chất đang so kết quả OCR với chính nó.
  const [fileUrl, setFileUrl] = useState("");
  useEffect(() => {
    if (!selectedFile) { setFileUrl(""); return; }
    const url = URL.createObjectURL(selectedFile);
    setFileUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);
  const isPdf = /\.pdf$/i.test(fileName) || selectedFile?.type === "application/pdf";

  // Dò OCR Service (PaddleOCR + VietOCR); nếu đang chạy thì mặc định chọn vì chính xác hơn
  useEffect(() => {
    let cancelled = false;
    checkServerOcr().then(info => {
      if (cancelled) return;
      setServerOcr(info);
      if (info.available) setOcrEngine("server");
    });
    return () => { cancelled = true; };
  }, []);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [previewTab, setPreviewTab] = useState<"fulltext" | "scan" | "chinhTa">("fulltext");
  const isSealedEnvelope = intakeConfidentiality !== "Thường";

  /**
   * Những gì còn sai ở bước metadata — chặn nút "Xác nhận metadata" và NÓI RÕ.
   *
   * Trước đây nút này cho đi tiếp vô điều kiện. Thiếu Số hiệu hay Trích yếu thì vẫn
   * qua được, và mãi tới lúc bấm "Ghi sổ cấp 1" mới báo — lúc đó màn hình đã ở trang
   * khác, người dùng không còn thấy ô nào trống, cũng không có đường lùi về sửa.
   * Nút mở mà không nói lý do thì người dùng bấm mãi không hiểu vì sao không đi tiếp.
   *
   * Nơi gửi bắt buộc ở CẢ HAI luồng: văn bản điện tử đọc được từ tiêu đề, phong bì
   * mật thì ghi ngoài bì (Nghị định 30: nơi gửi, người nhận, ngày nhận, mức mật).
   * Để trống thì trước đây hồ sơ mang chữ "Chưa xác định" vào sổ — một dòng sổ không
   * biết ai gửi thì tra cứu không ra và về sau không ai sửa.
   *
   * Ngày ban hành chỉ bắt buộc với văn bản điện tử — ngoài bì mật có thể không ghi.
   * Có nhập thì phải đúng lịch và không ở tương lai, ở luồng nào cũng vậy.
   *
   * PHONG BÌ MẬT KHÔNG CÓ SỐ HIỆU VÀ TRÍCH YẾU ĐỂ MÀ BẮT. Văn thư không mở bì, nên
   * hai thứ đó chỉ có khi ngoài bì ghi sẵn. Bắt buộc như văn bản điện tử là ép người
   * ta bịa ra một số hiệu để qua được nút — và số bịa đi thẳng vào sổ. Với phong bì,
   * thứ bắt buộc là SỐ PHONG BÌ: nó thay số hiệu làm số ghi sổ, trích yếu thì dựng
   * từ độ mật và nơi gửi. Bên kiểm thử ghi nhận: "MSG chưa thật sự hợp lý trong
   * trường hợp không có Số hiệu, Trích yếu ... khi chọn CV mật".
   */
  const thieuMetaBatBuoc = [
    !isSealedEnvelope && !form.docNo.trim() && "Số hiệu văn bản",
    !isSealedEnvelope && !form.subject.trim() && "Trích yếu nội dung",
    isSealedEnvelope && !soPhongBi.trim() && "Số phong bì",
    !form.from.trim() && "Nơi gửi",
    !isSealedEnvelope && !form.date.trim() && "Ngày ban hành",
  ].filter(Boolean) as string[];
  /** Số và trích yếu THẬT SỰ ghi vào sổ: phong bì mật lấy số phong bì và dựng trích yếu từ bì. */
  const soHieuGhiSo = form.docNo.trim() || (isSealedEnvelope ? soPhongBi.trim() : "");
  const trichYeuGhiSo = form.subject.trim()
    || (isSealedEnvelope && form.from.trim() ? `Phong bì ${form.confidentiality} từ ${form.from.trim()}` : "");
  const loiNgayBanHanhHienTai = loiNgayBanHanh(form.date);
  const chanXacNhanMeta = thieuMetaBatBuoc.length > 0 || Boolean(loiNgayBanHanhHienTai);
  /** Ngày đến ở bước xác nhận: định dạng, không ở tương lai, không sớm hơn ngày ban hành. */
  const loiNgayDenHienTai = loiNgayDen(form.receivedDate, form.date);
  // Dưới ngưỡng cấu hình thì bắt buộc đối soát thủ công — quy tắc do quản trị viên đặt
  const belowOcrThreshold = ocrConfidence !== null && ocrConfidence < ocrThreshold;

  /** Xin số đến tiếp theo từ máy chủ; lỗi thì để trống cho văn thư tự nhập */
  const requestBookNumber = async () => {
    // Đã có số thì KHÔNG gọi máy chủ. `nextBookNumber` cấp phát thật — gọi rồi vứt
    // kết quả đi là thủng một số trong sổ cấp 1, mà sổ công văn thì phải liên tục.
    if (form.bookNo) return;
    try {
      const allocated = await api.nextBookNumber(1);
      setForm(current => (current.bookNo ? current : { ...current, bookNo: String(allocated.number) }));
    } catch {
      // Không xin được số thì để trống — văn thư nhập tay, tốt hơn là điền số trùng
    }
  };

  /**
   * Vào bước nhập metadata — LỐI VÀO DUY NHẤT, và luôn xin số đến trước.
   *
   * Trước đây chỉ nhánh "Bỏ qua OCR" xin số; hai nhánh còn lại (OCR xong, và phong bì
   * mật) nhảy thẳng `setStep("metadata")` nên ô "Số đến / Số sổ cấp 1" hiện ra TRỐNG.
   * Văn thư gõ tay "1", đụng số đã dùng, máy chủ trả 409 — đó chính là lỗi trùng số
   * sổ trong ảnh chụp màn hình, và cũng là lý do "Số đến trống sau khi OCR".
   */
  const vaoBuocMetadata = () => {
    void requestBookNumber();
    setStep("metadata");
  };

  const handleFileSelect = () => {
    if (thieuNguoiDichDanh) {
      setError(LOI_THIEU_NGUOI_DICH_DANH);
      return;
    }
    fileRef.current?.click();
  };

  const acceptFile = (file: File) => {
    // Kéo thả không đi qua nút "Chọn file", nên chặn ở đây mới chặn được mọi đường.
    if (thieuNguoiDichDanh) {
      setError(LOI_THIEU_NGUOI_DICH_DANH);
      return;
    }
    if (!/\.(pdf|doc|docx|jpe?g|png)$/i.test(file.name)) {
      setError("Định dạng không được hỗ trợ. Vui lòng chọn PDF, DOC, DOCX, JPG hoặc PNG.");
      return;
    }
    if (file.size > maxFileSizeMb * 1024 * 1024) {
      setError(`Tệp ${(file.size / 1024 / 1024).toFixed(1)} MB vượt quá dung lượng tối đa ${maxFileSizeMb} MB do hệ thống quy định.`);
      return;
    }
    dungOcr(); setSelectedFile(file);
    setFileName(file.name);
    setError("");
    setStep("ocr");
    void soiTaiLieu(file);
  };

  /**
   * Soi tệp ngay khi nhận, để văn thư biết nó sắp đi vào luồng nào và vì sao.
   *
   * Lỗi ở đây KHÔNG chặn luồng: nhận dạng chỉ là thông tin báo trước, còn quyết
   * định đọc thẳng hay OCR vẫn được xét lại cho từng trang lúc chạy thật.
   */
  const soiTaiLieu = async (file: File) => {
    setNhanDang(null);
    setSoTrangDocThang(null);
    setSoTrangDaXuLy(null);
    setChuKyPdf(null);
    setDangSoi(true);
    try {
      const kq = await nhanDangTaiLieu(file);
      setNhanDang(kq);
      // Có chữ ký nhúng thì nhờ MÁY CHỦ xác minh. Không kiểm ở trình duyệt: kết
      // luận "tệp còn nguyên vẹn" do chính trang web tự tuyên bố thì không dùng làm
      // căn cứ tiếp nhận được.
      if (kq.coChuKyNhung) {
        setDangXacMinhKy(true);
        try {
          setChuKyPdf(await api.verifyPades(file));
        } catch {
          // Không gọi được máy chủ thì giữ nguyên trạng "chưa xác minh" — thà không
          // biết còn hơn hiện một kết luận không có gì bảo đảm.
        } finally {
          setDangXacMinhKy(false);
        }
      }
    } catch {
      // Không soi được thì thôi, không làm phiền người dùng bằng lỗi không cần thiết
    } finally {
      setDangSoi(false);
    }
  };

  /**
   * Nhiều ảnh thì gộp thành MỘT PDF rồi mới đi tiếp, một tệp thì đi thẳng.
   *
   * Công văn ba trang chụp bằng điện thoại là ba ảnh; trước đây ô chọn chỉ nhận một,
   * văn thư phải tự ghép hoặc chỉ tiếp nhận được trang đầu (List bug P2 #18). Gộp ở
   * đây thì mọi thứ phía sau — OCR từng trang, lưu bản gốc, mã băm — chạy như với
   * bản scan nhiều trang.
   */
  const [dangGopAnh, setDangGopAnh] = useState("");
  /**
   * Các ảnh gốc khi văn thư chọn nhiều ảnh, theo THỨ TỰ TRANG hiện tại. Giữ lại để
   * đổi thứ tự được: hộp thoại chọn tệp trả ảnh theo thứ tự bấm hay theo tên, không
   * theo trang, mà tên "IMG_2031.jpg" thì không ai biết là trang mấy.
   */
  const [anhNguon, setAnhNguon] = useState<File[]>([]);
  const [anhUrl, setAnhUrl] = useState<string[]>([]);
  useEffect(() => {
    const urls = anhNguon.map((f) => URL.createObjectURL(f));
    setAnhUrl(urls);
    return () => { urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [anhNguon]);
  /** Kết quả OCR từng trang (đường máy chủ) — để ghép lại khi đổi thứ tự, khỏi chạy lại. */
  const [ketQuaTrang, setKetQuaTrang] = useState<KetQuaTrangOcr[] | null>(null);

  const nhanTep = async (danhSach: File[]) => {
    if (danhSach.length === 0) return;
    if (danhSach.length === 1) {
      setAnhNguon([]);
      acceptFile(danhSach[0]);
      return;
    }
    setError("");
    setDangGopAnh(`Đang gộp ${danhSach.length} ảnh thành một PDF…`);
    try {
      const pdf = await gopAnhThanhPdf(danhSach, (xong, tong) => setDangGopAnh(`Đang gộp ảnh ${xong}/${tong}…`));
      acceptFile(pdf);
      setAnhNguon(danhSach);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không gộp được các ảnh đã chọn.");
    } finally {
      setDangGopAnh("");
    }
  };

  /**
   * Đổi thứ tự hai trang ảnh.
   *
   * Chưa OCR: chỉ gộp lại PDF theo thứ tự mới. Đã OCR bằng máy chủ: ghép lại kết quả
   * từng trang theo thứ tự mới — chữ, bố cục, trường nghiệp vụ — không nhận dạng lại
   * (mỗi trang mất hàng phút trên máy chủ). Đã OCR bằng Tesseract thì không có kết
   * quả từng trang, chạy lại ngay trên máy.
   */
  const doiThuTuTrang = async (tu: number, den: number) => {
    if (ocrRunning || dangGopAnh) return;
    const moi = doiViTri(anhNguon, tu, den);
    if (moi === anhNguon) return;
    setAnhNguon(moi);
    setDangGopAnh("Đang gộp lại PDF theo thứ tự mới…");
    try {
      const pdf = await gopAnhThanhPdf(moi);
      setSelectedFile(pdf);
      setFileName(pdf.name);
      void soiTaiLieu(pdf);
      if (!ocrDone) return;
      if (ketQuaTrang && ketQuaTrang.length === moi.length) {
        const trangMoi = doiViTri(ketQuaTrang, tu, den);
        setKetQuaTrang(trangMoi);
        const gop = gopKetQuaTrang(trangMoi);
        setOcrText(gop.text);
        setOcrTextThô("");
        setVetGhi([]);
        setOcrLayout(gop.layout);
        setOcrDongTrangDau(undefined);
        setOcrConfidence(gop.confidence);
        // Trường còn trống thì điền lại từ trang đầu mới; trường đã có chữ giữ nguyên,
        // vì văn thư có thể đã sửa tay.
        setForm((f) => ({
          ...f,
          docNo: f.docNo || gop.fields.docNo || "",
          from: f.from || gop.fields.from || "",
          date: f.date || gop.fields.issueDate || "",
          subject: f.subject || gop.fields.subject || "",
        }));
      } else {
        setOcrDone(false);
        void runOCR(pdf);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không đổi được thứ tự trang.");
    } finally {
      setDangGopAnh("");
    }
  };

  const handleFileInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    const danhSach = Array.from(event.target.files ?? []);
    // Xóa lựa chọn để chọn lại đúng bộ ảnh đó vẫn kích hoạt onChange
    event.target.value = "";
    void nhanTep(danhSach);
  };

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    void nhanTep(Array.from(e.dataTransfer.files));
  };

  /**
   * Đường mà nội dung đi vào sổ, kèm số trang của từng cách.
   *
   * Suy ra từ những gì thực sự đã chạy chứ không từ loại tệp đoán được lúc đầu:
   * một PDF nhìn có lớp văn bản vẫn có thể rơi về OCR ở vài trang, và cổng chặn
   * lớp chữ mới là chỗ quyết định. Bỏ qua OCR để nhập tay thì là MANUAL.
   */
  const phuongPhapXuLy = (): Pick<InboundDoc, "processingMethod" | "pagesDirectText" | "pagesTotal"> => {
    if (isSealedEnvelope) return {};
    if (!ocrDone) return { processingMethod: "MANUAL" };
    const tong = soTrangDaXuLy ?? 0;
    const thang = soTrangDocThang ?? 0;
    if (tong <= 0) return { processingMethod: "OCR" };
    let cach: InboundDoc["processingMethod"] = "OCR";
    if (thang === tong) cach = "DIRECT_TEXT";
    else if (thang > 0) cach = "HYBRID";
    return { processingMethod: cach, pagesDirectText: thang, pagesTotal: tong };
  };

  /**
   * Kết quả xác minh chữ ký để lưu cùng hồ sơ.
   *
   * Nhiều chữ ký trong một tệp thì lấy kết luận XẤU NHẤT làm kết luận chung: một
   * chữ ký hỏng giữa ba chữ ký tốt vẫn là hồ sơ cần soi lại, mà nếu lấy cái tốt
   * nhất thì hàng đợi "chữ ký có vấn đề" sẽ không bao giờ thấy nó.
   */
  const ketQuaXacMinhKy = (): Pick<InboundDoc, "padesStatus" | "padesSigner" | "padesCa" | "padesNote"> => {
    const ds = chuKyPdf?.chuKy;
    if (isSealedEnvelope || !ds?.length) return {};
    const THU_TU = ["DA_SUA", "KHONG_HOP_LE", "KHONG_XAC_MINH_DUOC", "NGUYEN_VEN"];
    const xauNhat = [...ds].sort((a, b) => THU_TU.indexOf(a.ketLuan) - THU_TU.indexOf(b.ketLuan))[0];
    const canhBao = ds.flatMap(c => c.canhBao || []);
    return {
      padesStatus: xauNhat.ketLuan as InboundDoc["padesStatus"],
      padesSigner: xauNhat.nguoiKy || undefined,
      padesCa: xauNhat.nhaCungCapCa || undefined,
      padesNote: [
        ds.length > 1 ? `${ds.length} chữ ký` : null,
        xauNhat.lyDo,
        ...canhBao,
      ].filter(Boolean).join(" · ") || undefined,
    };
  };

  /**
   * Thông tin đích danh và phong bì để lưu cùng hồ sơ.
   *
   * Gắn cả id NGƯỜI NHẬN chứ không chỉ tên: phân quyền đọc so bằng id, so tên chỉ
   * là đường lùi cho trường hợp người nhận chưa có tài khoản. Trùng tên là chuyện
   * có thật, mà ở đây so nhầm một cái là lộ công văn mật.
   */
  const thongTinPhongBi = (): Pick<InboundDoc, "isAddresseeOnly" | "addresseeName" | "addresseeUserId" | "envelopeNo" | "sealStatus" | "deliveredBy"> => {
    const nguoi = directory.people.find(u => u.id === nguoiNhanId);
    return {
      isAddresseeOnly: laDichDanh || undefined,
      addresseeName: laDichDanh ? nguoi?.name : undefined,
      addresseeUserId: laDichDanh ? nguoiNhanId || undefined : undefined,
      envelopeNo: isSealedEnvelope ? soPhongBi.trim() || undefined : undefined,
      sealStatus: isSealedEnvelope ? niemPhong : undefined,
      deliveredBy: isSealedEnvelope ? nguoiGiao.trim() || undefined : undefined,
    };
  };

  /** Lấy nội dung .docx, đóng gói cho giống kết quả OCR để phần sau dùng chung. */
  const layChuTuWord = async (
    file: File,
    bao: (p: { label: string; percent: number }) => void,
  ): Promise<OcrOutcome> => {
    const batDau = performance.now();
    bao({ label: "Đang lấy nội dung thẳng từ tệp Word", percent: 30 });
    const { chu, soKyTu } = await docVanBanWord(file);
    bao({ label: "Đang bóc tách trường nghiệp vụ", percent: 90 });
    return {
      text: chu,
      // Không có bước đoán chữ nào nên không có sai số nhận dạng. Đây là 100% theo
      // đúng nghĩa, khác hẳn 100% của một lượt OCR tự chấm điểm mình.
      confidence: 100,
      fields: extractDocumentFields(chu),
      engine: `Lấy thẳng từ tệp Word — ${soKyTu.toLocaleString("vi-VN")} ký tự, không qua OCR`,
      pageCount: 1,
      pageCountTotal: 1,
      soTrangDocThang: 1,
      durationMs: Math.round(performance.now() - batDau),
    };
  };

  const runOCR = async (tepTruyen?: File) => {
    const tepDung = tepTruyen ?? selectedFile;
    if (!tepDung) return;
    // Ghi lại tệp và LƯỢT của lần chạy này.
    //
    // Bỏ tệp giữa chừng rồi chọn tệp khác thì lượt OCR cũ VẪN chạy tiếp — không có
    // cách nào huỷ một lượt đã gửi đi. Khi nó xong, nó ghi kết quả vào đúng những ô
    // state mà tệp mới đang dùng, nên công văn B vào sổ với NỘI DUNG CỦA CÔNG VĂN A.
    // Không có thông báo lỗi nào, và hai tệp đều là công văn thật nên nhìn qua không
    // ai thấy sai — đây là kiểu hỏng tệ nhất ở khâu tiếp nhận.
    //
    // Nay cắt THẬT: mỗi lần đổi tệp vừa tăng số lượt (kết quả về muộn bị bỏ) vừa
    // abort yêu cầu đang bay, để máy chủ OCR thôi làm việc cho tệp không ai cần.
    dungOcr();
    const cat = new AbortController();
    catOcr.current = cat;
    const luotNay = luotOcr.current;
    const tepNay = tepDung;
    const conHieuLuc = () => luotOcr.current === luotNay;
    setKetQuaTrang(null);
    setOcrRunning(true);
    setOcrProgress(0);
    setOcrError("");
    setOcrStageLabel("Đang chuẩn bị OCR...");
    try {
      const reportProgress = ({ label, percent }: { label: string; percent: number }) => {
        // Lượt cũ cũng phải thôi đẩy thanh tiến trình, nếu không người dùng thấy tệp
        // mới "đang chạy" trong khi thật ra đó là tiến trình của tệp đã bỏ.
        if (!conHieuLuc()) return;
        setOcrStageLabel(label);
        setOcrProgress(percent);
      };
      // Tệp Word có chữ nằm sẵn bên trong, chính xác từng ký tự. Dựng nó thành ảnh
      // rồi OCR là tự chuốc sai số vào một thứ vốn đã đúng.
      const outcome = /\.docx?$/i.test(tepNay.name)
        ? await layChuTuWord(tepNay, reportProgress)
        : ocrEngine === "server"
          ? await runServerOcr(tepNay, reportProgress, cat.signal)
          : await runOcrOnFile(tepNay, reportProgress, ocrLanguage);
      // Người dùng đã bỏ tệp hoặc chọn tệp khác trong lúc chạy: kết quả này thuộc về
      // một tệp không còn trên màn hình nữa.
      if (!conHieuLuc()) return;
      setSoTrangDocThang(outcome.soTrangDocThang ?? null);
      setSoTrangDaXuLy(outcome.pageCountTotal ?? null);
      setOcrEngineUsed(outcome.engine);
      setOcrLayout(outcome.layout);
      setOcrDongTrangDau(outcome.dongTrangDau);
      setChuBoQua(new Set());
      setVetGhi([]);
      setOcrProgress(100);
      setOcrText(outcome.text);
      setOcrConfidence(outcome.confidence);
      // Báo rõ trường tiêu đề nào OCR không đọc được (thường do viết tay/ảnh mờ)
      const missing: string[] = [];
      if (!outcome.fields.docNo) missing.push("Số hiệu");
      if (!outcome.fields.issueDate) missing.push("Ngày ban hành");
      if (!outcome.fields.from) missing.push("Cơ quan gửi");
      setOcrMissingFields(missing);
      setKetQuaTrang(outcome.trang ?? null);
      setOcrDone(true);

      // Ghi bản ghi job OCR thật vào hàng đợi quản trị (bảng ocr_jobs)
      const extractedCount = Object.values(outcome.fields).filter(Boolean).length;
      recordOcrJob({
        fileName: tepNay.name,
        engine: outcome.engine,
        status: "COMPLETED",
        confidence: outcome.confidence || undefined,
        durationMs: outcome.durationMs,
        extractedFieldCount: extractedCount,
        triggeredBy: user?.name || "Văn thư đơn vị",
        // Text thô và trường máy bóc tách được lưu riêng, KHÔNG lẫn với giá trị
        // văn thư sửa lại — có vậy mới hậu kiểm được máy đọc đúng tới đâu
        // Cùng trần với toàn văn lưu trong hồ sơ — lượt lưu này từng nhận 413 riêng
        rawText: catToanVan(outcome.text).text,
        extractedFields: {
          docNo: outcome.fields.docNo || "",
          issueDate: outcome.fields.issueDate || "",
          from: outcome.fields.from || "",
          subject: outcome.fields.subject || "",
          type: outcome.fields.type || "",
        },
      });
      recordAudit({
        actor: user?.name || "Văn thư đơn vị",
        roleLabel: user?.position || "Văn thư đơn vị",
        action: "OCR_PROCESS",
        entityType: "OCR",
        entityId: tepNay.name,
        detail: `Nhận dạng ${outcome.engine} · độ tin cậy ${outcome.confidence}% · bóc tách ${extractedCount}/5 trường · ${(outcome.durationMs / 1000).toFixed(1)}s`
          + (outcome.confidence && outcome.confidence < ocrThreshold ? ` · DƯỚI NGƯỠNG ${ocrThreshold}% — bắt buộc đối soát thủ công` : ""),
        status: missing.length > 0 || (outcome.confidence > 0 && outcome.confidence < ocrThreshold) ? "warning" : "success",
      });
      // Điền các trường OCR bóc tách được; trường không nhận dạng được giữ nguyên để văn thư nhập tay
      // Phân loại tên loại văn bản từ SỐ HIỆU theo Nghị định 30, không chỉ từ dòng
      // tiêu đề. Công văn hành chính không có dòng tiêu đề tên loại nào, nên cách cũ
      // bỏ sót đúng loại phổ biến nhất và văn thư phải tự chọn ở mọi hồ sơ.
      const loai = phanLoaiVanBan(outcome.fields.docNo, outcome.text);
      setPhanLoai(loai);
      setForm(f => ({
        ...f,
        docNo: outcome.fields.docNo || f.docNo,
        type: loai.loai || outcome.fields.type || f.type,
        from: outcome.fields.from || f.from,
        date: outcome.fields.issueDate || f.date,
        subject: outcome.fields.subject || f.subject,
      }));
    } catch (err) {
      // Người dùng CHỦ ĐỘNG bỏ tệp thì không phải lỗi: không báo đỏ, không ghi vào
      // sổ nhật ký OCR như một lượt thất bại. Ghi vào là sau này nhìn số liệu tưởng
      // dịch vụ hay hỏng, trong khi thật ra chỉ là người dùng đổi ý.
      if ((err instanceof DOMException && err.name === "AbortError") || !conHieuLuc()) return;
      const message = err instanceof Error ? err.message : "OCR thất bại. Vui lòng thử lại hoặc nhập metadata thủ công.";
      setOcrError(message);
      recordOcrJob({
        fileName: tepNay.name,
        engine: ocrEngine === "server" ? "PaddleOCR + VietOCR (server)" : "Tesseract WASM (trình duyệt)",
        status: "FAILED",
        durationMs: 0,
        extractedFieldCount: 0,
        triggeredBy: user?.name || "Văn thư đơn vị",
        error: message,
      });
    } finally {
      // Chỉ lượt ĐANG hiệu lực mới được tắt cờ đang chạy. Lượt cũ tắt hộ thì tệp mới
      // đang OCR bỗng hiện như đã xong.
      if (conHieuLuc()) setOcrRunning(false);
    }
  };

  const skipOCR = () => {
    setOcrDone(true);
    setOcrText("");
    setOcrConfidence(null);
    setOcrMissingFields([]);
    // Số đến do MÁY CHỦ cấp, có khóa tranh chấp — hai văn thư làm cùng lúc không
    // thể nhận cùng một số, và số đã dùng không cấp lại.
    vaoBuocMetadata();
  };

  const registerInbound = async () => {
    // Nói đúng cái còn thiếu. Câu cũ liệt kê cả bốn trường dù chỉ trống một, người
    // dùng phải tự dò xem thiếu cái nào.
    const conThieu = [
      ...thieuMetaBatBuoc,
      !form.bookNo.trim() && "Số đến cấp 1",
      !form.department && "Phòng ban xử lý",
    ].filter(Boolean) as string[];
    const loiNgay = loiNgayBanHanhHienTai || loiNgayDenHienTai;
    if (conThieu.length > 0 || loiNgay) {
      setError([
        conThieu.length > 0 ? `Còn thiếu: ${conThieu.join(", ")}.` : "",
        loiNgay,
      ].filter(Boolean).join(" "));
      return;
    }
    // Chốt cuối cho đích danh: các nút ở bước tiếp nhận đã chặn, nhưng đây là nơi
    // hồ sơ thật sự được ghi, nên phải tự kiểm chứ không tin bước trước.
    if (thieuNguoiDichDanh) {
      setError(LOI_THIEU_NGUOI_DICH_DANH);
      return;
    }

    const priority = form.priority.includes("Khẩn")
      ? "khan"
      : form.priority === "Quan trọng"
        ? "quan_trong"
        : "thuong";
    const confidentiality = form.confidentiality === "Mật"
      ? "mat"
      : form.confidentiality === "Tối mật"
        ? "toi_mat"
        : form.confidentiality === "Tuyệt mật"
          ? "tuyet_mat"
          : "thuong";
    const timestamp = new Date().toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

    const documentId = `ib-${Date.now()}`;
    const newDocument: InboundDoc = {
      id: documentId,
      refNo: soHieuGhiSo,
      title: trichYeuGhiSo,
      from: form.from.trim(),
      // Ghi vào sổ ở dạng chuẩn dd/mm/yyyy: "5/9/2026" gõ tay và "05/09/2026" OCR
      // đọc phải là cùng một ngày khi tra cứu và tính hạn.
      date: chuanHoaNgayViet(form.date) || chuanHoaNgayViet(form.receivedDate),
      receivedDate: chuanHoaNgayViet(form.receivedDate),
      type: form.type,
      priority,
      confidentiality,
      current_status: "DA_CHUYEN_XU_LY",
      bookEntryNo: form.bookNo.trim(),
      assignedDept: form.department,
      intakeMode: isSealedEnvelope ? "sealed_envelope" : "electronic",
      fileUrl: !isSealedEnvelope && selectedFile ? URL.createObjectURL(selectedFile) : undefined,
      fileName: !isSealedEnvelope ? fileName || undefined : undefined,
      fileSize: !isSealedEnvelope ? selectedFile?.size : undefined,
      ocrConfidence: !isSealedEnvelope && ocrConfidence !== null ? ocrConfidence : undefined,
      // Toàn văn đi cùng hồ sơ ngay từ lúc tiếp nhận. Phong bì mật giữ nguyên
      // trạng thì không có gì để lưu — đúng nguyên tắc không OCR văn bản mật.
      contentText: !isSealedEnvelope && gioiHanGui.toanVan.text ? gioiHanGui.toanVan.text : undefined,
      // Bản thô đi kèm để hậu kiểm và để đo CER về sau; chỉ có khi văn thư đã sửa
      contentTextRaw: !isSealedEnvelope && gioiHanGui.toanVanTho.text ? gioiHanGui.toanVanTho.text : undefined,
      contentEditedBy: ocrTextThô ? (user?.name || "Văn thư đơn vị") : undefined,
      contentEditedAt: ocrTextThô ? new Date().toISOString() : undefined,
      contentLayout: !isSealedEnvelope ? gioiHanGui.boCuc.layout : undefined,
      // Ghi lại nội dung vào sổ bằng đường nào. Khi hậu kiểm phát hiện một chỗ sai,
      // đây là thứ trả lời được câu đầu tiên: máy đọc trượt hay người gõ nhầm.
      ...phuongPhapXuLy(),
      ...ketQuaXacMinhKy(),
      ...thongTinPhongBi(),
      ocrFields: isSealedEnvelope ? undefined : {
        "Số hiệu": soHieuGhiSo,
        "Ngày ban hành": chuanHoaNgayViet(form.date),
        "Cơ quan gửi": form.from.trim(),
      },
      workflow: [
        {
          status: "MOI_TIEP_NHAN",
          actor: "Văn thư đơn vị",
          timestamp,
          note: isSealedEnvelope
            ? `Tiếp nhận phong bì ${form.confidentiality} nguyên trạng; không mở, không OCR`
            : `Tiếp nhận ${fileName}`,
        },
        ...(!isSealedEnvelope ? [
          { status: "CHO_NHAP_CHI_TIET", actor: "Văn thư đơn vị", timestamp, note: "Đã kiểm tra tệp và nhập thông tin ban đầu" },
          ...(ocrConfidence !== null ? [
            { status: "CHO_OCR", actor: "Văn thư đơn vị", timestamp, note: "Đưa văn bản vào hàng đợi OCR" },
            // Tên máy nhận dạng lấy từ engine ĐÃ CHẠY, không đoán theo cấu hình:
            // chạy bằng PaddleOCR+VietOCR trên máy chủ mà ghi "Tesseract" là sai
            // dấu vết xử lý của một hồ sơ hành chính.
            { status: "DA_OCR", actor: `OCR ${ocrEngineUsed || `Tesseract (${ocrLanguage})`}`, timestamp, note: `Nhận dạng hoàn tất · Độ tin cậy ${ocrConfidence}% · Văn thư đã đối soát metadata${gioiHanGui.canhBao ? ` · ${gioiHanGui.canhBao}` : ""}` },
          ] : [
            { status: "CHO_NHAP_CHI_TIET", actor: "Văn thư đơn vị", timestamp, note: "Bỏ qua OCR — nhập metadata thủ công" },
          ]),
        ] : []),
        {
          status: "DA_CHUYEN_XU_LY",
          actor: "Văn thư đơn vị",
          timestamp,
          note: `Ghi sổ cấp 1: ${form.bookNo.trim()} · Chuyển ${form.department}`,
        },
      ],
    };
    // ĐỢI máy chủ trả lời rồi mới dám báo thành công.
    //
    // Bản cũ gọi `addInbound(newDocument);` trần rồi `setDone(true)` ngay dòng sau,
    // nên màn xanh "Tiếp nhận thành công!" được vẽ TRƯỚC khi máy chủ kịp từ chối.
    // Kết quả là ba thông báo mâu thuẫn cùng hiện một lúc: màn xanh báo đã ghi sổ,
    // toast đỏ báo "Máy chủ không lưu thay đổi này", dải vàng báo mất bản gốc. Văn
    // thư tin màn xanh và đi làm việc khác, trong khi công văn KHÔNG hề vào sổ.
    if (!await addInbound(newDocument)) {
      // KHÔNG ĐOÁN NGUYÊN NHÂN.
      //
      // Bản cũ mở đầu bằng "Thường gặp nhất là Số đến cấp 1 đã dùng cho công văn
      // khác trong năm". Đo được một ca máy chủ từ chối vì LÝ DO KHÁC HẲN — "Vai trò
      // cv không được tạo công văn đến" — mà màn hình vẫn dẫn người đọc đi sửa số
      // đến. Một câu đoán sai đặt ở chỗ dễ thấy nhất còn tệ hơn không nói gì: nó
      // khiến người ta sửa nhầm chỗ rồi thử lại, và lần nào cũng hỏng y như cũ.
      //
      // Lý do thật máy chủ trả về đang nằm ở thông báo đỏ. Chừng nào syncDocument
      // còn chỉ trả true/false thì chỗ này chưa cầm được lý do đó — nên việc đúng
      // đắn là chỉ sang nơi có nó, không bịa ra một nguyên nhân nghe hợp lý.
      setError(
        "Không ghi được vào sổ — máy chủ từ chối lưu công văn này. "
        + "Lý do cụ thể nằm ở thông báo đỏ vừa hiện; đọc đúng lý do đó rồi sửa, "
        + "vì mỗi lý do cần sửa một chỗ khác nhau.",
      );
      return;
    }
    setError("");
    setDone(true);

    // Tải bản gốc lên máy chủ: file được lưu vào volume và ghi metadata + checksum
    // SHA-256 vào bảng document_files, tồn tại độc lập với trình duyệt.
    if (!isSealedEnvelope && selectedFile) {
      try {
        // KHÔNG lưu hồ sơ lần nữa ở đây. `await addInbound(...)` phía trên đã ghi
        // xong vào database rồi mới tới được dòng này, nên lần PUT thứ hai vừa thừa
        // vừa tai hại: nó ném 409 trùng số sổ NGAY TRONG khối try này, khiến lỗi
        // "trùng số sổ" bị dán nhãn "không lưu được bản gốc" ở phần catch — trong
        // khi tệp còn chưa được thử tải lên lần nào.
        const stored = await uploadDocumentFile("inbound", documentId, selectedFile);
        const fileStep = {
          status: "DA_CHUYEN_XU_LY",
          actor: user?.name || "Văn thư đơn vị",
          timestamp,
          note: `Lưu bản gốc "${stored.fileName}" (${Math.round(stored.size / 1024)} KB) · SHA-256 ${stored.checksum.slice(0, 16)}...`,
        };
        // Ghi thẳng bản đã đính tệp lên database (state cục bộ chưa kịp cập nhật ở nhánh này)
        await api.saveDocument("inbound", documentId, {
          ...newDocument,
          fileId: stored.id,
          workflow: [...newDocument.workflow, fileStep],
        });
        if (!await updateInboundStatus(documentId, "DA_CHUYEN_XU_LY", fileStep, { fileId: stored.id })) {
          setError(
            `Đã lưu bản gốc "${stored.fileName}" lên máy chủ nhưng chưa gắn được vào hồ sơ. `
            + "Vui lòng mở lại công văn để kiểm tra phần tệp đính kèm.",
          );
        }
      } catch (uploadError) {
        const message = uploadError instanceof Error ? uploadError.message : "lỗi không xác định";
        setError(
          `Đã tiếp nhận công văn nhưng KHÔNG lưu được bản gốc lên máy chủ: ${message}. `
          + "Hồ sơ hiện thiếu bản gốc — vui lòng mở lại công văn và đính kèm tệp một lần nữa.",
        );
      }
    }
  };

  const STEPS: { id: Step; label: string }[] = [
    { id: "upload", label: isSealedEnvelope ? "Tiếp nhận" : "Tải lên" },
    ...(!isSealedEnvelope ? [{ id: "ocr" as Step, label: "OCR AI" }] : []),
    { id: "metadata", label: "Metadata" },
    { id: "confirm", label: "Xác nhận" },
  ];
  const stepIdx = STEPS.findIndex(s => s.id === step);

  if (done) {
    return (
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="flex flex-col items-center justify-center h-full p-10">
        <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
          <CheckCircle className="w-8 h-8 text-green-600" />
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">Tiếp nhận thành công!</h2>
          <p className="text-gray-500 text-sm mb-6">Đã ghi sổ cấp 1 và chuyển Văn thư phòng ban ghi sổ cấp 2</p>
          {error && (
            <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-left text-xs leading-relaxed text-amber-900">
              {error}
            </div>
          )}
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-xs text-center mb-6">
          <p className="font-mono font-bold text-blue-600 text-base">{soHieuGhiSo}</p>
          <p className="text-gray-700 mt-1">{trichYeuGhiSo}</p>
          <p className="text-gray-500 mt-2">Số đến: <span className="font-mono font-semibold">{form.bookNo}</span> · {form.department}</p>
        </div>
        <div className="flex gap-3">
          <button onClick={() => { setStep("upload"); setFileName(""); dungOcr(); setSelectedFile(null); setIntakeConfidentiality("Thường"); setOcrDone(false); setDone(false); setOcrProgress(0); setOcrText(""); setOcrTextThô(""); setOcrConfidence(null); setOcrMissingFields([]); setOcrEngineUsed(""); setOcrLayout(undefined); setOcrDongTrangDau(undefined); setOcrError(""); setOcrStageLabel(""); setError(""); setForm(emptyForm()); setLaDichDanh(false); setNguoiNhanId(""); setAnhNguon([]); setKetQuaTrang(null); }}
            className="border border-gray-200 text-gray-600 px-5 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50">
            Tiếp nhận mới
          </button>
          <button onClick={() => navigate("/vtdv/documents?direction=incoming&queue=actionable")}
            className="bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700">
            Xem danh sách công văn đến
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="receive-document-page p-4 sm:p-6 max-w-[1500px] mx-auto">
      <motion.div className="mb-6 text-center max-w-2xl mx-auto" initial={{ y: -15, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <h1 className="text-xl font-bold text-gray-900">Tiếp nhận công văn</h1>
        <p className="text-gray-500 text-sm mt-0.5">
          {isSealedEnvelope ? "Tiếp nhận phong bì nguyên trạng → Metadata ngoài bì → Ghi sổ" : "Tải lên → OCR AI → Nhập metadata → Ghi sổ"}
        </p>
      </motion.div>

      {/* Step indicator */}
      <div className="flex items-center mb-8 max-w-3xl mx-auto">
        {STEPS.map((s, i) => (
          <div key={s.id} className="flex items-center flex-1">
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${i < stepIdx ? "bg-green-500 text-white" : i === stepIdx ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-400"}`}>
              {i < stepIdx ? <CheckCircle className="w-4 h-4" /> : i + 1}
            </div>
            <span className={`ml-1.5 text-xs font-medium whitespace-nowrap ${i === stepIdx ? "text-blue-600" : i < stepIdx ? "text-green-600" : "text-gray-400"}`}>{s.label}</span>
            {i < STEPS.length - 1 && <div className={`flex-1 h-px mx-3 ${i < stepIdx ? "bg-green-300" : "bg-gray-200"}`} />}
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {/* STEP 1: Upload */}
        {step === "upload" && (
          <motion.div key="upload" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="max-w-2xl mx-auto">
            <div className="mb-4 rounded-2xl border border-gray-200 bg-white p-5">
              <label className="mb-2 block text-sm font-semibold text-gray-800">Mức độ bảo mật khi tiếp nhận</label>
              <OChon
                value={intakeConfidentiality}
                onChange={(event) => {
                  const value = event.target.value;
                  setIntakeConfidentiality(value);
                  setForm(current => ({ ...current, confidentiality: value }));
                  // Nâng lên mức mật: hủy mọi thứ đã nạp để nội dung không rời khỏi bì
                  if (value !== "Thường") {
                    dungOcr(); setSelectedFile(null);
                    setFileName("");
                    setOcrText("");
                    setOcrDone(false);
                    setOcrConfidence(null);
                    setOcrMissingFields([]);
                    setOcrEngineUsed("");
                    setOcrLayout(undefined);
                    setOcrDongTrangDau(undefined);
                  }
                }}
                className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm"
              >
                {CONFIDENTIALITIES.map(level => <option key={level}>{level}</option>)}
              </OChon>
              {/* Đích danh KHÁC độ mật, nên hỏi riêng và hỏi cho mọi mức. Một giấy
                  mời họp không mật vẫn có thể gửi đích danh, và khi đó vẫn chỉ
                  người được ghi tên mới được bóc. Gộp hai thứ này lại là vừa không
                  diễn đạt được "mật nhưng gửi cả phòng", vừa không chặn được người
                  khác mở phong bì đích danh không mật. */}
              <label className="mt-4 flex items-start gap-2.5 text-sm text-gray-800">
                <input
                  type="checkbox"
                  checked={laDichDanh}
                  onChange={e => { setLaDichDanh(e.target.checked); setError(""); }}
                  className="mt-0.5 h-4 w-4"
                />
                <span>
                  Gửi <strong>đích danh</strong> một người
                  <span className="block text-xs font-normal text-gray-500">
                    Chỉ người được ghi tên mới đọc được nội dung và mở được tệp. Không phụ thuộc độ mật.
                  </span>
                </span>
              </label>

              {laDichDanh && (
                <div className="mt-3">
                  <label htmlFor="nguoi-nhan-dich-danh" className="mb-1 block text-xs font-semibold text-gray-700">
                    Người nhận đích danh
                  </label>
                  <OChon
                    id="nguoi-nhan-dich-danh"
                    value={nguoiNhanId}
                    onChange={e => { setNguoiNhanId(e.target.value); setError(""); }}
                    className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm"
                  >
                    <option value="">— Chọn người nhận —</option>
                    {directory.people.map(u => (
                      <option key={u.id} value={u.id}>{u.name}{u.dept ? ` · ${u.dept}` : ""}</option>
                    ))}
                  </OChon>
                  {thieuNguoiDichDanh && (
                    <p className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-800">
                      Chọn người nhận trước khi tải tệp hoặc đi tiếp. Hồ sơ đích danh không có tên
                      người nhận thì không ai mở được — kể cả người lẽ ra phải nhận.
                    </p>
                  )}
                </div>
              )}

              {isSealedEnvelope && (
                <>
                  <p className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-relaxed text-red-700">
                    Không mở phong bì, không tải nội dung và không OCR. Chỉ nhập metadata ngoài bì và lưu dấu vết chuyển giao.
                  </p>
                  {/* Ba thứ ghi ngoài bì. Phong bì còn niêm phong là bằng chứng nội
                      dung chưa ai xem — nhận một bì đã rách mà vẫn ghi sổ như bình
                      thường là mất luôn dấu vết của chuyện đáng lần nhất. */}
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="so-phong-bi" className="mb-1 block text-xs font-semibold text-gray-700">Số phong bì <span className="text-red-500">*</span></label>
                      {/* Bắt buộc vì đây là số ghi sổ của phong bì: không mở bì thì
                          không có số hiệu văn bản, sổ cấp 1 vẫn cần một số để tra. */}
                      <input id="so-phong-bi" value={soPhongBi} onChange={e => { setSoPhongBi(e.target.value); setError(""); }}
                        placeholder="PB-2026-045" className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label htmlFor="niem-phong" className="mb-1 block text-xs font-semibold text-gray-700">Tình trạng niêm phong</label>
                      <OChon id="niem-phong" value={niemPhong} onChange={e => setNiemPhong(e.target.value)}
                        className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm">
                        <option value="NGUYEN_VEN">Còn nguyên</option>
                        <option value="RACH">Đã rách / có dấu bóc</option>
                        <option value="KHONG_NIEM_PHONG">Không niêm phong</option>
                      </OChon>
                    </div>
                    <div>
                      <label htmlFor="nguoi-giao" className="mb-1 block text-xs font-semibold text-gray-700">Người giao</label>
                      <input id="nguoi-giao" value={nguoiGiao} onChange={e => setNguoiGiao(e.target.value)}
                        placeholder="Bưu tá, cán bộ giao..." className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" />
                    </div>
                  </div>
                  {niemPhong === "RACH" && (
                    <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-800">
                      Niêm phong đã rách — ghi rõ vào sổ và báo người có thẩm quyền trước khi chuyển tiếp.
                    </p>
                  )}
                </>
              )}
            </div>
            {!isSealedEnvelope ? (
            <div className="receive-panel bg-white border-2 border-dashed border-gray-300 rounded-2xl p-12 text-center hover:border-blue-400 transition-colors"
              onDragOver={e => e.preventDefault()} onDrop={handleFileDrop}>
              <input ref={fileRef} type="file" multiple accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" onChange={handleFileInput} className="hidden" />
              <div className="w-14 h-14 bg-blue-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Upload className="w-7 h-7 text-blue-600" />
              </div>
              <p className="font-semibold text-gray-800 mb-1">Kéo thả file hoặc click để tải lên</p>
              {/* Nói đúng những gì hệ thống LÀM ĐƯỢC. Dòng cũ ghi gọn "Hỗ trợ PDF,
                  DOCX, JPG, PNG" khiến người dùng tải .doc lên rồi phải gõ tay toàn
                  bộ mà không hiểu vì sao — .doc đời cũ là định dạng nhị phân khác
                  hẳn .docx, không đọc được nội dung. */}
              <p className="text-sm text-gray-400 mb-1">PDF, DOCX, JPG, PNG · Tối đa {maxFileSizeMb}MB</p>
              <p className="text-xs text-gray-400 mb-1">
                PDF có lớp văn bản và DOCX được lấy chữ thẳng; bản scan và ảnh thì nhận dạng bằng OCR.
                Tệp .doc đời cũ cần lưu lại thành .docx hoặc PDF.
              </p>
              <p className="text-xs text-gray-400 mb-4">
                Công văn nhiều trang chụp bằng điện thoại: chọn cùng lúc 2 hoặc 3 ảnh theo đúng thứ tự trang,
                hệ thống tự gộp thành một PDF.
              </p>
              {dangGopAnh && (
                <p className="mb-3 text-xs font-medium text-blue-700" role="status">{dangGopAnh}</p>
              )}
              <button type="button" onClick={handleFileSelect} disabled={thieuNguoiDichDanh}
                title={thieuNguoiDichDanh ? LOI_THIEU_NGUOI_DICH_DANH : undefined}
                className="bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300">Chọn file</button>
            </div>
            ) : (
              <>
                {!soPhongBi.trim() && !thieuNguoiDichDanh && (
                  <p className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Cần nhập <strong>Số phong bì</strong> — với phong bì mật, đây là số dùng để ghi sổ thay cho số hiệu văn bản.
                  </p>
                )}
                <button
                  type="button"
                  onClick={vaoBuocMetadata}
                  disabled={thieuNguoiDichDanh || !soPhongBi.trim()}
                  title={thieuNguoiDichDanh ? LOI_THIEU_NGUOI_DICH_DANH : !soPhongBi.trim() ? "Cần nhập Số phong bì" : undefined}
                  className="w-full rounded-xl bg-red-700 px-5 py-3 text-sm font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:bg-gray-300"
                >
                  Tiếp tục nhập metadata ngoài bì
                </button>
              </>
            )}
            {error && <p className="mt-3 text-center text-xs font-medium text-red-600">{error}</p>}
          </motion.div>
        )}

        {/* STEP 2: OCR AI */}
        {step === "ocr" && (
          <motion.div key="ocr" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="max-w-2xl mx-auto">
            <div className="receive-panel bg-white rounded-2xl border border-gray-200 p-6">
              <div className="flex items-center gap-3 mb-5 p-3 bg-gray-50 rounded-xl">
                <FileText className="w-5 h-5 shrink-0 text-blue-600" />
                <div className="min-w-0 flex-1">
                  <p className="break-all text-sm font-medium text-gray-800">{fileName}</p>
                  <p className="text-xs text-gray-400">
                    {(fileName.split(".").pop() || "").toUpperCase()}
                    {selectedFile ? ` · ${formatFileSize(selectedFile.size)}` : ""} · Đã tải lên thành công
                  </p>
                </div>
                <button onClick={() => { setFileName(""); dungOcr(); setSelectedFile(null); setAnhNguon([]); setKetQuaTrang(null); setOcrDone(false); setOcrText(""); setOcrTextThô(""); setOcrConfidence(null); setOcrMissingFields([]); setOcrEngineUsed(""); setOcrError(""); setOcrProgress(0); setStep("upload"); }} type="button" aria-label="Bỏ tệp đã chọn và quay lại bước tải lên" className="ml-auto shrink-0 p-1 hover:bg-gray-200 rounded text-gray-400"><X className="w-4 h-4" /></button>
              </div>

              <ThuTuTrang
                anhUrl={anhUrl}
                khoa={ocrRunning || Boolean(dangGopAnh)}
                onDoi={(tu, den) => void doiThuTuTrang(tu, den)}
                ghiChu={dangGopAnh || (ocrDone ? "Đổi thứ tự sau OCR sẽ ghép lại kết quả, không phải nhận dạng lại." : undefined)}
              />

              <div className="flex items-center gap-2 mb-4">
                <Bot className="w-5 h-5 text-purple-600" />
                <h3 className="font-semibold text-gray-900">OCR AI — Nhận dạng văn bản tự động</h3>
              </div>

              {/* Loại tài liệu phát hiện được. Đặt TRƯỚC nút bắt đầu vì đây là thứ
                  quyết định tệp đi vào luồng nào — biết trước thì mới đối soát đúng
                  chỗ, và khi kết quả có chỗ sai cũng biết nên ngờ khâu nào. */}
              {!ocrRunning && (dangSoi || nhanDang) && (
                <div className="mb-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
                  <p className="text-xs font-semibold text-gray-700 mb-2">Loại tài liệu được phát hiện</p>
                  {dangSoi && <p className="text-sm text-gray-500">Đang soi tệp…</p>}
                  {nhanDang && (
                    <>
                      <p className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                        <CheckCircle className="w-4 h-4 text-green-600 shrink-0" />
                        {nhanDang.ten}
                      </p>
                      <p className="text-[12px] text-gray-600 mt-1 leading-relaxed">{nhanDang.lyDo}</p>

                      {/* Chỉ liệt kê dấu hiệu THẬT SỰ có, không bày cả bảng bốn
                          loại rồi tích chọn: người dùng cần biết tệp này là gì, còn
                          những loại nó không phải thì bày ra chỉ làm nhiễu. Dòng
                          `lyDo` ngay trên đã nói vì sao xếp vào loại này. */}
                      {(() => {
                        const dauHieu: string[] = [];
                        if (nhanDang.soKyTuLopChu > 0) {
                          dauHieu.push(
                            `Lớp văn bản ${nhanDang.soKyTuLopChu.toLocaleString("vi-VN")} ký tự`
                            + ` trên ${nhanDang.soTrangDaSoi} trang đã soi`);
                        }
                        if (nhanDang.loai === "pdfHonHop") {
                          dauHieu.push(
                            `${nhanDang.soTrangDocThang} trang đọc thẳng, `
                            + `${nhanDang.soTrang - nhanDang.soTrangDocThang} trang phải nhận dạng`);
                        }
                        if (nhanDang.coChuKyNhung) {
                          dauHieu.push(`${nhanDang.soChuKyNhung} chữ ký số nhúng — chưa kết luận hợp lệ`);
                        }
                        if (intakeConfidentiality !== "Thường") {
                          dauHieu.push(`Độ mật ${intakeConfidentiality} — không mở, không OCR`);
                        } else if (laDichDanh) {
                          dauHieu.push("Gửi đích danh một người");
                        }
                        if (!dauHieu.length) return null;
                        return (
                          <ul className="mt-2 space-y-0.5">
                            {dauHieu.map(d => (
                              <li key={d} className="text-[12px] text-gray-600">· {d}</li>
                            ))}
                          </ul>
                        );
                      })()}
                      {nhanDang.soTrang > 0 && (
                        <p className="text-[11px] text-gray-500 mt-2">{nhanDang.soTrang} trang</p>
                      )}
                      {/* Chỉ nói CÓ chữ ký, tuyệt đối không nói chữ ký ĐÚNG. Hệ thống
                          chưa kiểm toàn vẹn tài liệu, chứng thư, thời hạn hay chuỗi
                          tin cậy — để người dùng ngầm hiểu là đã xác minh thì nguy
                          hiểm hơn hẳn việc không hiện gì. */}
                      {nhanDang.coChuKyNhung && (
                        <div className="mt-2 space-y-2">
                          {dangXacMinhKy && (
                            <p className="text-[12px] text-gray-600">Máy chủ đang xác minh chữ ký số…</p>
                          )}
                          {!dangXacMinhKy && !chuKyPdf?.chuKy?.length && (
                            <p className="text-[12px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2 leading-relaxed">
                              Phát hiện chữ ký số nhúng nhưng <strong>chưa xác minh được</strong> — không gọi được máy chủ.
                              Chưa thể kết luận tệp còn nguyên vẹn hay không.
                            </p>
                          )}
                          {chuKyPdf?.chuKy?.map(ck => <TheChuKy key={ck.thuTu} ck={ck} />)}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {!ocrRunning && !ocrDone && (
                <div className="py-6">
                  {nhanDang?.loai === "vanBanWord" ? (
                    <p className="text-xs text-gray-600 mb-5 leading-relaxed">
                      Tệp Word có chữ nằm sẵn bên trong nên lấy thẳng, không cần chọn engine OCR.
                    </p>
                  ) : (
                  <>
                  <p className="text-xs font-semibold text-gray-700 mb-2">Chọn engine OCR</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-5">
                    <button
                      type="button"
                      onClick={() => setOcrEngine("browser")}
                      className={`rounded-xl border-2 p-3 text-left transition-all ${ocrEngine === "browser" ? "border-purple-500 bg-purple-50" : "border-gray-200 hover:border-gray-300"}`}
                    >
                      <p className="text-sm font-semibold text-gray-800">Tesseract</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => serverOcr.available && setOcrEngine("server")}
                      disabled={!serverOcr.available}
                      className={`rounded-xl border-2 p-3 text-left transition-all disabled:cursor-not-allowed ${ocrEngine === "server" ? "border-purple-500 bg-purple-50" : serverOcr.available ? "border-gray-200 hover:border-gray-300" : "border-gray-100 bg-gray-50 opacity-70"}`}
                    >
                      <p className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                        PaddleOCR + VietOCR
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${serverOcr.available ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-500"}`}>
                          {serverOcr.available ? "Đang chạy" : "Chưa chạy"}
                        </span>
                      </p>
                      <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">
                        {serverOcr.available
                          ? "Độ chính xác cao với ảnh chụp; dữ liệu không rời đơn vị."
                          : "Máy chủ nhận dạng chưa sẵn sàng — chọn Tesseract để nhận dạng ngay trên máy bạn."}
                      </p>
                    </button>
                  </div>
                  </>
                  )}
                  <div className="w-16 h-16 bg-purple-50 rounded-2xl flex items-center justify-center mx-auto mb-3">
                    <Bot className="w-8 h-8 text-purple-600" />
                  </div>
                  <p className="text-gray-500 text-sm mb-2 text-center">
                    {nhanDang?.loai === "vanBanWord"
                      ? "Nội dung được lấy thẳng từ tệp Word, chính xác từng ký tự"
                      : ocrEngine === "server"
                        ? "PaddleOCR phát hiện vùng chữ, VietOCR nhận dạng tiếng Việt trên OCR Service"
                        : "Tesseract OCR (tiếng Việt) sẽ nhận dạng nội dung ngay trong trình duyệt"}
                  </p>
                  <p className="text-xs text-gray-400 mb-5 text-center">Các trường Số hiệu, Ngày, Cơ quan gửi, Trích yếu được bóc tách tự động để bạn đối soát và hiệu chỉnh</p>
                  {ocrError && (
                    <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2.5 text-xs mb-4 text-left">
                      {ocrError}
                    </div>
                  )}
                  <div className="flex items-center justify-center gap-3">
                    <button onClick={() => runOCR()} className="bg-purple-600 text-white px-6 py-2.5 rounded-xl text-sm font-semibold hover:bg-purple-700 flex items-center gap-2">
                      <Bot className="w-4 h-4" />
                      {nhanDang?.loai === "vanBanWord" ? "Lấy nội dung" : "Bắt đầu OCR"}
                    </button>
                    <button onClick={skipOCR} className="border border-gray-200 text-gray-600 px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50">
                      Bỏ qua OCR, nhập tay
                    </button>
                  </div>
                  <p className="text-[11px] text-gray-400 mt-4">
                    Lần chạy đầu cần internet để tải dữ liệu ngôn ngữ tiếng Việt; các lần sau dùng cache trình duyệt.
                  </p>
                </div>
              )}

              {ocrRunning && (
                <div className="py-8">
                  <motion.div className="w-12 h-12 border-4 border-purple-100 border-t-purple-600 rounded-full mx-auto mb-4"
                    animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} />
                  <p className="text-center text-sm text-gray-600 mb-3">{ocrStageLabel || "Đang nhận dạng văn bản..."}</p>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden mx-4 mb-1.5">
                    <motion.div className="h-full bg-purple-500 rounded-full" style={{ width: `${ocrProgress}%` }} transition={{ duration: 0.1 }} />
                  </div>
                  <p className="text-center text-xs text-gray-400">{ocrProgress}%</p>
                </div>
              )}

              {ocrDone && (
                <div>
                  <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-xl px-3 py-2.5 text-xs text-green-700 mb-4">
                    <CheckCircle className="w-4 h-4" />
                    OCR hoàn thành{ocrConfidence ? ` — Độ tin cậy: ${ocrConfidence}%` : ""}{ocrEngineUsed ? ` · ${ocrEngineUsed}` : ""}. Vui lòng đối soát metadata với văn bản gốc.
                  </div>
                  {/* Nói rõ trang nào lấy chữ thẳng, trang nào do máy đoán ra. Không
                      có dòng này thì "độ tin cậy 99%" của một tệp hỗn hợp che mất
                      việc vẫn còn trang phải soi kỹ — và văn thư không biết là trang
                      nào. Chữ đọc thẳng thì đúng từng ký tự, không cần đối soát. */}
                  {soTrangDocThang !== null && soTrangDaXuLy !== null && soTrangDaXuLy > 0 && (
                    <div className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-xs text-gray-700 mb-4 leading-relaxed">
                      <span className="font-semibold">Phương pháp xử lý:</span>{" "}
                      {soTrangDocThang === soTrangDaXuLy
                        ? `lấy chữ thẳng từ tệp cho toàn bộ ${soTrangDaXuLy} trang — không qua nhận dạng nên không có sai số OCR.`
                        : soTrangDocThang === 0
                          ? `nhận dạng OCR toàn bộ ${soTrangDaXuLy} trang — cần đối soát với bản gốc.`
                          : `${soTrangDocThang}/${soTrangDaXuLy} trang lấy chữ thẳng, ${soTrangDaXuLy - soTrangDocThang} trang phải nhận dạng OCR. Hãy soi kỹ phần OCR.`}
                    </div>
                  )}
                  {belowOcrThreshold && (
                    <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2.5 text-xs text-red-700 mb-4 leading-relaxed">
                      Độ tin cậy <span className="font-semibold">{ocrConfidence}%</span> thấp hơn ngưỡng{" "}
                      <span className="font-semibold">{ocrThreshold}%</span> mà quản trị viên đặt cho hệ thống.
                      Bắt buộc đối soát thủ công từng trường với bản gốc trước khi lưu; kết quả này được
                      đánh dấu trong nhật ký để hậu kiểm.
                    </div>
                  )}
                  {gioiHanGui.canhBao && (
                    <div role="status" className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5 text-xs text-amber-700 mb-4 leading-relaxed">
                      {gioiHanGui.canhBao}
                    </div>
                  )}
                  {ocrMissingFields.length > 0 && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5 text-xs text-amber-700 mb-4 leading-relaxed">
                      Không nhận dạng được: <span className="font-semibold">{ocrMissingFields.join(", ")}</span> — thường do
                      chữ viết tay hoặc ảnh chụp mờ/nghiêng. Hệ thống không tự đoán để tránh điền sai;
                      vui lòng nhập tay các trường này khi đối soát với bản gốc.
                    </div>
                  )}
                  <button onClick={vaoBuocMetadata}
                    className="w-full bg-blue-600 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 flex items-center justify-center gap-2">
                    Kiểm tra & Nhập metadata <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* STEP 3: Metadata with side-by-side preview */}
        {step === "metadata" && (
          <motion.div key="metadata" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(420px,0.85fr)] gap-5 items-start">
              {/* Left: Document preview */}
              <div className="receive-panel bg-white rounded-2xl border border-gray-200 overflow-hidden flex flex-col min-w-0 xl:h-[780px]">
                <div className="px-4 py-3 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Eye className="w-4 h-4 text-gray-500" />
                    <span className="font-semibold text-gray-800 text-sm shrink-0">{isSealedEnvelope ? "Metadata ngoài bì" : "Nội dung công văn"}</span>
                    {fileName && <span className="text-xs text-gray-400 truncate">({fileName})</span>}
                  </div>
                  {!isSealedEnvelope && <div className="receive-tab-bar flex items-center gap-1 bg-gray-100 rounded-lg p-0.5 shrink-0">
                    <button type="button" onClick={() => setPreviewTab("fulltext")}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${previewTab === "fulltext" ? "bg-white shadow-sm text-gray-800" : "text-gray-500"}`}>
                      Toàn văn
                    </button>
                    <button type="button" onClick={() => setPreviewTab("scan")}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${previewTab === "scan" ? "bg-white shadow-sm text-gray-800" : "text-gray-500"}`}>
                      Ảnh gốc
                    </button>
                    <button type="button" onClick={() => { setChuCanSoat(""); setPreviewTab("chinhTa"); }}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${previewTab === "chinhTa" ? "bg-white shadow-sm text-gray-800" : "text-gray-500"}`}>
                      Soát chính tả
                    </button>
                  </div>}
                </div>
                {anhUrl.length > 1 && (
                  <div className="border-b border-gray-100 px-4 pt-3">
                    <ThuTuTrang
                      anhUrl={anhUrl}
                      khoa={ocrRunning || Boolean(dangGopAnh)}
                      onDoi={(tu, den) => void doiThuTuTrang(tu, den)}
                      ghiChu={dangGopAnh || "Đổi thứ tự sẽ ghép lại toàn văn theo trang mới; các ô đã sửa tay giữ nguyên."}
                    />
                  </div>
                )}
                <div className="receive-document-viewer flex-1 p-3 sm:p-5 overflow-auto bg-gray-100 min-h-[720px] xl:min-h-0">
                  {isSealedEnvelope ? (
                    <div className="mx-auto max-w-xl rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
                      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50">
                        <FileText className="h-7 w-7 text-red-700" />
                      </div>
                      <h3 className="font-bold text-gray-900">Phong bì {form.confidentiality} được giữ nguyên trạng</h3>
                      <p className="mt-2 text-sm leading-relaxed text-gray-600">
                        Hệ thống không lưu file nội dung và không thực hiện OCR. Văn thư chỉ nhập thông tin nhìn thấy bên ngoài phong bì.
                      </p>
                    </div>
                  ) : previewTab === "chinhTa" ? (
                    <SoatChinhTaOcr
                      text={ocrText}
                      tep={selectedFile}
                      dong={dongSoatChinhTa}
                      boQua={chuBoQua}
                      onBoQua={tu => setChuBoQua(cu => new Set(cu).add(tu))}
                      chuDau={chuCanSoat}
                      vet={vetSua}
                      onHoanTac={hoanTacSua}
                      onSua={(chuMoi, vetMoi) => {
                        // Cùng quy tắc với nút Sửa ở tab Toàn văn: giữ bản THÔ lần đầu
                        setOcrTextThô(cu => cu || ocrText);
                        setOcrText(chuMoi);
                        setVetGhi(vetMoi);
                      }}
                    />
                  ) : previewTab === "scan" ? (
                    <>
                      <ScanPreview fileUrl={fileUrl} isPdf={isPdf} fileName={fileName} />
                      {/* Đối chiếu từng trường với đúng vùng trên trang — chỉ hiện khi
                          bộ phân vùng của máy chủ trả về bố cục và nối được ít nhất một
                          trường; đường Tesseract không có toạ độ nên khối này tự ẩn. */}
                      <div className="mt-3">
                        <DoiChieuVungOcr
                          tep={selectedFile}
                          layout={ocrLayout}
                          truong={{
                            docNo: form.docNo,
                            issueDate: form.date,
                            from: form.from,
                            subject: form.subject,
                          }}
                        />
                      </div>
                    </>
                  ) : (
                    <FullText
                      text={ocrText}
                      confidence={ocrConfidence}
                      engine={ocrEngineUsed}
                      khoi={ocrLayout}
                      daSua={Boolean(ocrTextThô && ocrTextThô !== ocrText)}
                      boQua={chuBoQua}
                      vet={vetSua}
                      onHoanTac={hoanTacSua}
                      onChonChu={tu => { setChuCanSoat(tu); setPreviewTab("chinhTa"); }}
                      onSua={chuMoi => {
                        // Giữ bản THÔ ở lần sửa đầu tiên. Lần sau đè lên bản thô là
                        // mất luôn cái để đối chiếu, mà mất rồi thì không lấy lại
                        // được — OCR chạy lại cho ra kết quả khác.
                        setOcrTextThô(cu => cu || ocrText);
                        setVetGhi(doiVetTheoBanMoi(ocrText, vetSua, chuMoi));
                        setOcrText(chuMoi);
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Right: Metadata form */}
              <div className="receive-panel bg-white rounded-2xl border border-gray-200 overflow-hidden flex flex-col xl:sticky xl:top-4 xl:h-[780px]">
                <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-blue-600" />
                  <span className="font-semibold text-gray-800 text-sm">Kiểm tra & Chỉnh sửa Metadata</span>
                  <span className="ml-auto text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full font-medium">AI đã điền</span>
                </div>
                <div className="receive-metadata-form flex-1 p-5 overflow-y-auto space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1.5 block">
                      Số hiệu văn bản {isSealedEnvelope
                        ? <span className="font-normal text-gray-400">(nếu ghi ngoài bì; trống thì ghi sổ theo số phong bì {soPhongBi.trim() || "—"})</span>
                        : <span className="text-red-500">*</span>}
                    </label>
                    <input value={form.docNo} onChange={e => setForm(f => ({ ...f, docNo: e.target.value }))}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-mono" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-gray-700 mb-1.5 block">
                        Ngày ban hành {!isSealedEnvelope && <span className="text-red-500">*</span>}
                      </label>
                      {/* Giữ ô chữ, không đổi sang ô lịch: OCR điền sẵn chuỗi đọc từ bản
                          gốc, kể cả khi đọc lệch một chữ số — người đối soát cần THẤY máy
                          đọc ra gì để sửa, ô lịch thì nuốt mất và hiện trống. Đúng lịch
                          hay không kiểm ngay bên dưới, rời ô thì đưa về dạng chuẩn. */}
                      <input value={form.date} onChange={e => setForm(f => ({ ...f, date: goNgayViet(e.target.value) }))}
                        onBlur={e => { const chuan = chuanHoaNgayViet(e.target.value); if (chuan !== form.date) setForm(f => ({ ...f, date: chuan })); }}
                        placeholder="dd/mm/yyyy" inputMode="numeric" maxLength={10} aria-invalid={Boolean(loiNgayBanHanhHienTai)}
                        className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 ${loiNgayBanHanhHienTai ? "border-red-300 focus:ring-red-500/20" : "border-gray-200 focus:ring-blue-500/20"}`} />
                      {loiNgayBanHanhHienTai && (
                        <p className="mt-1 text-[11px] leading-relaxed text-red-600">{loiNgayBanHanhHienTai}</p>
                      )}
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-700 mb-1.5 block">Loại văn bản</label>
                      <OChon value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none">
                        {TYPES.map(t => <option key={t}>{t}</option>)}
                        {/* Loại đọc được ngoài danh sách cố định (Nghị định, Thông tư,
                            Chỉ thị...) vẫn phải chọn được — nếu không thì máy nhận ra
                            đúng rồi mà văn thư buộc phải ghi sai. */}
                        {phanLoai?.loai && !TYPES.includes(phanLoai.loai) && (
                          <option key={phanLoai.loai}>{phanLoai.loai}</option>
                        )}
                      </OChon>
                      {/* Hiện CĂN CỨ chứ không chỉ hiện kết quả: văn thư phải đối chiếu
                          được, và khi máy đoán sai thì thấy ngay nó dựa vào đâu. */}
                      {phanLoai && (
                        <p className={`mt-1 rounded-lg px-2 py-1.5 text-[11px] leading-relaxed ${
                          phanLoai.nguon === "soHieu" ? "bg-green-50 text-green-800"
                            : phanLoai.nguon === "tieuDe" ? "bg-blue-50 text-blue-800"
                              : "bg-amber-50 text-amber-800"}`}>
                          {phanLoai.loai
                            ? <><strong>Máy đọc ra: {phanLoai.loai}</strong> — {phanLoai.canCu}</>
                            : <><strong>Chưa xác định được loại</strong> — {phanLoai.canCu}. Hãy tự chọn.</>}
                        </p>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1.5 block">Nơi gửi / Cơ quan ban hành <span className="text-red-500">*</span></label>
                    <input value={form.from} onChange={e => setForm(f => ({ ...f, from: e.target.value }))}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1.5 block">
                      Trích yếu nội dung {isSealedEnvelope
                        ? <span className="font-normal text-gray-400">(nếu ghi ngoài bì; trống thì ghi "Phong bì {form.confidentiality} từ nơi gửi")</span>
                        : <span className="text-red-500">*</span>}
                    </label>
                    <textarea value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))} rows={2}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/20" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1.5 block">Độ khẩn</label>
                    <div className="grid grid-cols-4 gap-2">
                      {PRIORITIES.map(p => (
                        <button key={p} type="button" onClick={() => setForm(f => ({ ...f, priority: p }))}
                          className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition-all ${form.priority === p ? "bg-blue-600 text-white border-blue-600" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1.5 block">Độ mật</label>
                    {/* Độ mật quyết định có được tải nội dung lên hay không, nên chỉ đặt
                        được ở bước 1. Cho sửa ở đây thì văn bản "Thường" đã upload + OCR
                        xong vẫn nâng lên "Tối mật" được, mà nội dung thì đã nằm trên máy chủ. */}
                    <input value={form.confidentiality} disabled readOnly
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-gray-100 text-gray-600" />
                    <p className="mt-1 text-[11px] leading-relaxed text-gray-400">
                      Độ mật được chốt ở bước tiếp nhận. Cần đổi thì quay lại bước đầu — hệ thống
                      sẽ hủy tệp và kết quả OCR đã nạp để nội dung văn bản mật không bị lưu.
                    </p>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1.5 block">Ghi chú</label>
                    <input value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} placeholder="Ghi chú thêm..."
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20" />
                  </div>
                </div>
                <div className="p-4 border-t border-gray-100">
                  {/* Thiếu trường nào thì NÓI RA NGAY, ngay trên nút bị chặn — không
                      để người dùng bấm rồi tự đoán vì sao không đi tiếp. */}
                  {chanXacNhanMeta && (
                    <p className="mb-2.5 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                      {thieuMetaBatBuoc.length > 0 && (
                        <>Cần nhập <strong>{thieuMetaBatBuoc.join(", ")}</strong> trước khi sang bước xác nhận.</>
                      )}
                      {thieuMetaBatBuoc.length > 0 && loiNgayBanHanhHienTai && " "}
                      {loiNgayBanHanhHienTai}
                    </p>
                  )}
                  <div className="flex gap-3">
                    {/* Lùi về bước OCR. Trước đây từ đây chỉ đi tiếp được, muốn xem
                        lại bản OCR thì phải bỏ tệp và làm lại từ đầu — tức chờ OCR
                        thêm một lượt nữa. */}
                    <button onClick={() => setStep("ocr")} type="button"
                      className="flex-1 border border-gray-200 text-gray-600 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50 flex items-center justify-center gap-2">
                      <ArrowLeft className="w-4 h-4" /> Quay lại OCR AI
                    </button>
                    <button onClick={() => setStep("confirm")} type="button"
                      disabled={chanXacNhanMeta}
                      title={chanXacNhanMeta
                        ? [thieuMetaBatBuoc.length > 0 ? `Còn thiếu: ${thieuMetaBatBuoc.join(", ")}` : "", loiNgayBanHanhHienTai].filter(Boolean).join(" · ")
                        : undefined}
                      className="flex-1 bg-blue-600 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2">
                      Xác nhận metadata <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* STEP 4: Confirm */}
        {step === "confirm" && (
          <motion.div key="confirm" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="max-w-2xl mx-auto">
            <div className="receive-panel bg-white rounded-2xl border border-gray-200 p-6">
              <h3 className="font-semibold text-gray-900 mb-4">Xác nhận & Ghi sổ tiếp nhận</h3>
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 mb-4 space-y-2">
                {[
                  ...(isSealedEnvelope ? [["Số phong bì", soPhongBi.trim() || "—"]] : []),
                  ["Số hiệu văn bản", form.docNo.trim() || (isSealedEnvelope && soPhongBi.trim() ? `${soPhongBi.trim()} (theo số phong bì)` : "—")],
                  ["Ngày ban hành", form.date || "—"],
                  ["Loại văn bản", form.type],
                  ["Nơi gửi", form.from || "—"],
                  ["Độ khẩn", form.priority],
                  ["Độ mật", form.confidentiality],
                  ["Trích yếu", trichYeuGhiSo || "—"],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between text-xs">
                    <span className="text-blue-600 font-medium">{k}</span>
                    <span className="text-blue-900 font-semibold text-right max-w-[60%]">{v}</span>
                  </div>
                ))}
              </div>
              {form.note && (
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 mb-4 text-xs text-gray-600">
                  <span className="font-medium text-gray-700">Ghi chú: </span>{form.note}
                </div>
              )}
              <div className="border border-green-200 bg-green-50/60 rounded-xl p-4 mb-4">
                <p className="text-xs font-bold text-green-800 mb-3">Ghi sổ cấp 1 & chuyển phòng ban</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1.5 block">Số đến / Số sổ cấp 1 <span className="text-red-500">*</span></label>
                    <input value={form.bookNo} onChange={event => setForm(current => ({ ...current, bookNo: event.target.value }))}
                      className="w-full border border-green-200 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-green-500/20" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1.5 block">Ngày đến <span className="text-red-500">*</span></label>
                    <input value={form.receivedDate} onChange={event => setForm(current => ({ ...current, receivedDate: goNgayViet(event.target.value) }))}
                      onBlur={event => { const chuan = chuanHoaNgayViet(event.target.value); if (chuan !== form.receivedDate) setForm(current => ({ ...current, receivedDate: chuan })); }}
                      placeholder="dd/mm/yyyy" inputMode="numeric" maxLength={10} aria-invalid={Boolean(loiNgayDenHienTai)}
                      className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 ${loiNgayDenHienTai ? "border-red-300 focus:ring-red-500/20" : "border-green-200 focus:ring-green-500/20"}`} />
                    {loiNgayDenHienTai && (
                      <p className="mt-1 text-[11px] leading-relaxed text-red-600">{loiNgayDenHienTai}</p>
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold text-gray-700 mb-1.5 block">Phòng ban xử lý <span className="text-red-500">*</span></label>
                    <OChon value={form.department} onChange={event => setForm(current => ({ ...current, department: event.target.value }))}
                      className="w-full border border-green-200 rounded-lg px-3 py-2 text-sm focus:outline-none">
                      <option value="">— Chọn phòng ban —</option>
                      {directory.departments
                        .filter(department => department.isActive !== false)
                        .map(department => <option key={department.id}>{department.name}</option>)}
                    </OChon>
                    {directory.departments.length === 0 && (
                      <p className="mt-1 text-[11px] text-amber-700">
                        Chưa đọc được danh sách phòng ban từ máy chủ. Không thể chuyển xử lý cho tới khi kết nối lại.
                      </p>
                    )}
                  </div>
                </div>
              </div>
              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2.5 text-xs mb-4">
                  {error}
                </div>
              )}
              <div className="flex gap-3">
                <button onClick={() => setStep("metadata")}
                  className="flex-1 border border-gray-200 text-gray-600 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50">
                  Quay lại
                </button>
                <button onClick={registerInbound}
                  className="flex-1 bg-green-600 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-green-700 flex items-center justify-center gap-2">
                  <CheckCircle className="w-4 h-4" /> Ghi sổ cấp 1 & Chuyển phòng
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
