import { useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  AlertCircle,
  CheckCircle,
  Clock,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  FileUp,
  Paperclip,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { useDocuments } from "../../context/DocumentContext";
import { api, uploadDocumentFile } from "../../services/apiClient";
import type { DocumentAttachment, OutboundDoc, OutboundStatus } from "../../context/DocumentContext";
import { useRole } from "../../context/RoleContext";
import { useSettings } from "../../context/SettingsContext";
import { useModalDialog } from "../../hooks/useModalDialog";
import OChon from "../shared/OChon";
import { chuanHoaNgayViet, goNgayViet } from "../../utils/ngayViet";

type DraftEntryMode = "form" | "upload";

interface Draft {
  id: string;
  contextId?: string;
  docNo: string;
  title: string;
  type: string;
  to: string;
  content: string;
  note: string;
  status: "DU_THAO" | "CHO_DUYET_PHONG" | "CHO_DUYET_DON_VI" | "CHO_KY_SO" | "DA_KY_SO"
    | "CHO_PHAT_HANH_GIAY" | "DA_PHAT_HANH" | "TRA_LAI";
  /** Bản nháp bị trả lại để sửa — hiển thị khác hẳn nháp mới */
  returned?: boolean;
  date: string;
  version: number;
  feedback?: string;
  testLabel?: string;
  attachment?: DocumentAttachment;
  creationMode?: DraftEntryMode;
}

const DRAFT_FILE_ACCEPT = ".doc,.docx,.pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf";
const SUPPORTED_FILE_TYPES = {
  doc: ["application/msword"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  pdf: ["application/pdf"],
} as const;

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB`;
}

function fileExtension(fileName: string): DocumentAttachment["extension"] | null {
  const extension = fileName.split(".").pop()?.toLowerCase();
  return extension === "doc" || extension === "docx" || extension === "pdf" ? extension : null;
}

function validateDraftFile(file: File, maxSizeMb: number) {
  const extension = fileExtension(file.name);
  if (!extension) return "Định dạng không được hỗ trợ. Vui lòng chọn tệp DOC, DOCX hoặc PDF.";
  const allowedMimeTypes: readonly string[] = SUPPORTED_FILE_TYPES[extension];
  if (file.type && !allowedMimeTypes.includes(file.type)) {
    return "Loại tệp không khớp với phần mở rộng. Vui lòng kiểm tra lại tệp trước khi tải lên.";
  }
  if (file.size === 0) return "Tệp đang trống. Vui lòng chọn tệp có nội dung.";
  if (file.size > maxSizeMb * 1024 * 1024) {
    return `Tệp ${(file.size / 1024 / 1024).toFixed(1)} MB vượt quá dung lượng tối đa ${maxSizeMb} MB do hệ thống quy định.`;
  }
  return "";
}

function titleFromFileName(fileName: string) {
  const baseName = fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return baseName ? `${baseName.charAt(0).toLocaleUpperCase("vi-VN")}${baseName.slice(1)}` : "";
}

function inferDocumentType(fileName: string) {
  const normalized = titleFromFileName(fileName)
    .toLocaleLowerCase("vi-VN")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d");
  if (normalized.includes("quyet dinh")) return "Quyết định";
  if (normalized.includes("thong bao")) return "Thông báo";
  if (normalized.includes("bao cao")) return "Báo cáo";
  if (normalized.includes("ke hoach")) return "Kế hoạch";
  if (normalized.includes("to trinh")) return "Tờ trình";
  return "Công văn";
}


/**
 * Giữ nguyên trạng thái thật của state machine (mục 6.2) thay vì gộp
 * CHO_KY_SO / DA_KY_SO / CHO_PHAT_HANH_GIAY vào một nhãn "Đã phê duyệt" —
 * chuyên viên cần phân biệt được văn bản đang chờ ký với văn bản đã phát hành.
 */
function draftStatusFromDocument(status: OutboundStatus): Draft["status"] {
  if (status === "DA_GUI" || status === "LUU_TRU") return "DA_PHAT_HANH";
  const known: Draft["status"][] = [
    "DU_THAO", "CHO_DUYET_PHONG", "CHO_DUYET_DON_VI",
    "CHO_KY_SO", "DA_KY_SO", "CHO_PHAT_HANH_GIAY", "DA_PHAT_HANH",
  ];
  return known.includes(status as Draft["status"]) ? (status as Draft["status"]) : "DU_THAO";
}

function draftFromDocument(document: OutboundDoc): Draft {
  const returnStep = document.current_status === "DU_THAO"
    ? [...document.workflow].reverse().find(step => step.status === "DU_THAO" && step.actor !== document.author)
    : undefined;
  return {
    id: document.id,
    contextId: document.id,
    docNo: document.refNo,
    title: document.title,
    type: document.type,
    to: document.recipient,
    content: document.content || document.summary,
    // Ô ghi chú là lời CỦA NGƯỜI SOẠN cho lượt gửi này, nên mở ra luôn trống. Bản cũ
    // điền sẵn ý kiến của Trưởng phòng/Lãnh đạo vào đây — nhận xét đó đã hiện ở khung
    // "Nhận xét từ Trưởng phòng" phía trên.
    note: "",
    status: draftStatusFromDocument(document.current_status),
    date: document.date,
    version: document.draftVersion || 1,
    feedback: returnStep?.note,
    returned: Boolean(returnStep),
    attachment: document.attachments?.[0],
    creationMode: document.attachments?.length ? "upload" : "form",
  };
}

const TYPES = ["Công văn", "Quyết định", "Thông báo", "Báo cáo", "Kế hoạch", "Tờ trình"];

const statusConf: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
  DU_THAO: { label: "Bản nháp", cls: "bg-gray-100 text-gray-600", icon: <Edit3 className="w-3 h-3" /> },
  CHO_DUYET_PHONG: { label: "Chờ duyệt TP", cls: "bg-amber-100 text-amber-700", icon: <Clock className="w-3 h-3" /> },
  CHO_DUYET_DON_VI: { label: "Chờ duyệt LD", cls: "bg-blue-100 text-blue-700", icon: <Clock className="w-3 h-3" /> },
  CHO_KY_SO: { label: "Chờ ký số", cls: "bg-blue-100 text-blue-700", icon: <Clock className="w-3 h-3" /> },
  DA_KY_SO: { label: "Đã ký số", cls: "bg-green-100 text-green-700", icon: <CheckCircle className="w-3 h-3" /> },
  CHO_PHAT_HANH_GIAY: { label: "Chờ phát hành bản giấy", cls: "bg-violet-100 text-violet-700", icon: <Clock className="w-3 h-3" /> },
  TRA_LAI: { label: "Trả lại", cls: "bg-red-100 text-red-700", icon: <RotateCcw className="w-3 h-3" /> },
  DA_PHAT_HANH: { label: "Đã phát hành", cls: "bg-indigo-100 text-indigo-700", icon: <Send className="w-3 h-3" /> },
};

function DraftEditor({ draft, onSave, onClose, isNew, entryMode, maxFileSizeMb }: {
  draft: Draft;
  onSave: (d: Draft, file: File | null) => Promise<void> | void;
  onClose: () => void;
  isNew: boolean;
  entryMode: DraftEntryMode;
  /** Giới hạn dung lượng tệp do quản trị viên đặt (`max_file_size_mb`) */
  maxFileSizeMb: number;
}) {
  const [form, setForm] = useState(draft);
  const [activeTab, setActiveTab] = useState<"edit" | "preview">("edit");
  // LỖI THIẾU TRƯỜNG TÍNH TỪ FORM, không cất thành chuỗi.
  //
  // Bản cũ cất câu lỗi vào state và chỉ xoá khi chọn tệp: người soạn điền nốt ô còn
  // thiếu mà dải đỏ vẫn nằm đó, nên họ điền thêm cả ô không bắt buộc rồi tưởng ô ấy
  // cũng bắt buộc. Nay chỉ nhớ "đã bấm hay chưa"; thiếu gì thì đọc thẳng từ form, điền
  // đủ là dải đỏ tự tắt.
  const [daBamTrinh, setDaBamTrinh] = useState(false);
  const [daBamLuuNhap, setDaBamLuuNhap] = useState(false);
  const thieuKhiTrinh = [
    !form.title.trim() && "tiêu đề",
    !form.to.trim() && "nơi nhận (Kính gửi)",
    !form.content.trim() && "nội dung",
  ].filter((ten): ten is string => Boolean(ten));
  const thieuKhiLuuNhap = !form.title.trim() && !form.attachment;
  let validationError = "";
  if (daBamTrinh && thieuKhiTrinh.length) {
    validationError = `Vui lòng nhập ${thieuKhiTrinh.join(", ")} trước khi trình duyệt.`;
  } else if (daBamLuuNhap && thieuKhiLuuNhap) {
    validationError = "Cần ít nhất tiêu đề hoặc tệp dự thảo trước khi lưu nháp.";
  }
  const thieuTieuDe = (daBamTrinh || (daBamLuuNhap && !form.attachment)) && !form.title.trim();
  const thieuNoiNhan = daBamTrinh && !form.to.trim();
  const thieuNoiDung = daBamTrinh && !form.content.trim();
  const vienO = (thieu: boolean) => (thieu ? "border-red-300 bg-red-50/40" : "border-gray-200");
  const [attachmentError, setAttachmentError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalDialog(dialogRef, onClose);
  // Giữ lại chính File để lúc lưu còn đẩy nội dung lên máy chủ.
  // Trước đây chỉ lưu tên/kích thước vào cột JSON nên Trưởng phòng và Lãnh đạo
  // duyệt một văn bản mà không mở được bản gốc.
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [dangLuu, setDangLuu] = useState(false);

  const selectFile = (file?: File) => {
    if (!file) return;
    const error = validateDraftFile(file, maxFileSizeMb);
    if (error) {
      setAttachmentError(error);
      return;
    }

    const extension = fileExtension(file.name)!;
    const attachment: DocumentAttachment = {
      id: `ATT-${Date.now()}`,
      name: file.name,
      size: file.size,
      mimeType: file.type || SUPPORTED_FILE_TYPES[extension][0],
      extension,
      uploadedAt: new Date().toLocaleString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    setPendingFile(file);
    setForm(current => {
      const mayPrefillFromFile = !current.attachment && !current.title.trim();
      return {
        ...current,
        attachment,
        title: mayPrefillFromFile ? titleFromFileName(file.name) : current.title,
        type: mayPrefillFromFile ? inferDocumentType(file.name) : current.type,
      };
    });
    setAttachmentError("");
  };

  const removeAttachment = () => {
    setPendingFile(null);
    setForm(current => ({ ...current, attachment: undefined }));
    setAttachmentError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // KHOÁ NÚT TRONG LÚC ĐANG GỬI.
  //
  // `onSave` là hàm async mà bản cũ gọi trần rồi trả về ngay, nên bấm ba lần thật
  // nhanh là ba lượt lưu cùng chạy. Đo được trên hệ thống thật: 3 lượt PUT cùng một
  // app_id, database chỉ có 1 dòng nhưng MÀN HÌNH HIỆN 3 DÒNG giống hệt nhau — người
  // soạn tưởng mình lỡ tạo ba công văn và đi tìm cách xoá hai cái không tồn tại.
  const ensureUploadEntryHasFile = () => {
    if (entryMode === "upload" && !form.attachment) {
      setAttachmentError("Vui lòng tải lên tệp văn bản trước khi tiếp tục theo luồng này.");
      setActiveTab("edit");
      return false;
    }
    return true;
  };

  const saveAsDraft = async () => {
    if (dangLuu) return;
    if (!ensureUploadEntryHasFile()) return;
    // Bản nháp không cần đủ ba trường như lúc trình duyệt, nhưng một bản ghi hoàn
    // toàn rỗng chỉ tạo hồ sơ ma trong sổ công văn đi mà chuyên viên phải tự dọn.
    if (thieuKhiLuuNhap) {
      setDaBamLuuNhap(true);
      setActiveTab("edit");
      return;
    }
    setDangLuu(true);
    // Lưu xong thì KHÔNG mở khoá lại. Hộp thoại đóng bằng hoạt ảnh, và trong lúc
    // nó còn đang trượt ra thì các nút vẫn bấm được — mở khoá ở đây là mời thêm
    // một lượt lưu nữa cho đúng hồ sơ vừa lưu xong. Đo được: ba cú bấm liên tiếp
    // đều ăn, vì mỗi lượt lưu kết thúc trước cú bấm sau.
    try {
      await onSave({ ...form, status: "DU_THAO", version: form.version }, pendingFile);
    } catch (cause) {
      setDangLuu(false);
      throw cause;
    }
  };

  const submitForReview = async () => {
    if (dangLuu) return;
    if (!ensureUploadEntryHasFile()) return;
    if (thieuKhiTrinh.length) {
      setDaBamTrinh(true);
      setActiveTab("edit");
      return;
    }
    setDangLuu(true);
    // Lưu xong thì KHÔNG mở khoá lại. Hộp thoại đóng bằng hoạt ảnh, và trong lúc
    // nó còn đang trượt ra thì các nút vẫn bấm được — mở khoá ở đây là mời thêm
    // một lượt lưu nữa cho đúng hồ sơ vừa lưu xong. Đo được: ba cú bấm liên tiếp
    // đều ăn, vì mỗi lượt lưu kết thúc trước cú bấm sau.
    try {
      await onSave({ ...form, status: "CHO_DUYET_PHONG", version: form.version + (form.feedback ? 1 : 0) }, pendingFile);
    } catch (cause) {
      setDangLuu(false);
      throw cause;
    }
  };

  return (
    <motion.div ref={dialogRef} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-labelledby="draft-editor-title">
      <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
              <FileText className="w-4 h-4 text-blue-600" />
            </div>
            <div>
              <h3 id="draft-editor-title" className="font-semibold text-gray-900">
                {isNew ? (entryMode === "upload" ? "Tạo dự thảo từ tệp" : "Soạn văn bản mới") : `Chỉnh sửa — ${draft.docNo}`}
              </h3>
              <p className="text-xs text-gray-400">Version {form.version}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-0.5">
              <button type="button" onClick={() => setActiveTab("edit")}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${activeTab === "edit" ? "bg-white shadow-sm text-gray-800" : "text-gray-500"}`}>
                <Edit3 className="w-3 h-3 inline mr-1" />Soạn thảo
              </button>
              <button type="button" onClick={() => setActiveTab("preview")}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${activeTab === "preview" ? "bg-white shadow-sm text-gray-800" : "text-gray-500"}`}>
                <Eye className="w-3 h-3 inline mr-1" />Xem trước
              </button>
            </div>
            <button type="button" onClick={onClose} aria-label="Đóng cửa sổ soạn thảo" className="rounded-lg p-1.5 hover:bg-gray-100">
              <X className="w-4 h-4 text-gray-400" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {activeTab === "edit" ? (
            <div className="p-6 space-y-4">
              {form.feedback && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2">
                  <RotateCcw className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-amber-700">Nhận xét từ Trưởng phòng:</p>
                    <p className="text-xs text-amber-800 mt-0.5">{form.feedback}</p>
                  </div>
                </div>
              )}

              <section aria-labelledby="draft-attachment-heading">
                <div className="mb-1.5 flex items-center justify-between gap-3">
                  <label id="draft-attachment-heading" className="text-xs font-semibold text-gray-700">
                    Tệp dự thảo {entryMode === "upload" ? <span className="text-red-500">*</span> : <span className="font-normal text-gray-400">(không bắt buộc)</span>}
                  </label>
                  <span className="text-[11px] text-gray-400">DOC, DOCX, PDF · Tối đa {maxFileSizeMb} MB</span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={DRAFT_FILE_ACCEPT}
                  className="sr-only"
                  aria-label="Chọn tệp dự thảo DOC, DOCX hoặc PDF"
                  onChange={event => {
                    selectFile(event.currentTarget.files?.[0]);
                    event.currentTarget.value = "";
                  }}
                />

                {form.attachment ? (
                  <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-600 shadow-sm">
                        <FileCheck2 className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-gray-800">{form.attachment.name}</p>
                        <p className="mt-0.5 text-xs text-gray-500">
                          {form.attachment.extension.toUpperCase()} · {formatFileSize(form.attachment.size)} · Đã tải lên {form.attachment.uploadedAt}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 sm:shrink-0">
                      <button type="button" onClick={() => fileInputRef.current?.click()}
                        className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50">
                        Thay tệp
                      </button>
                      <button type="button" onClick={removeAttachment} aria-label={`Xóa tệp ${form.attachment.name}`}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50">
                        <Trash2 className="h-3.5 w-3.5" /> Xóa
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    onDragEnter={event => { event.preventDefault(); setIsDragging(true); }}
                    onDragOver={event => { event.preventDefault(); setIsDragging(true); }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={event => {
                      event.preventDefault();
                      setIsDragging(false);
                      if (event.dataTransfer.files.length > 1) {
                        setAttachmentError("Mỗi dự thảo chỉ nhận một tệp gốc. Vui lòng chọn một tệp.");
                        return;
                      }
                      selectFile(event.dataTransfer.files[0]);
                    }}
                    className={`flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
                      isDragging ? "border-blue-500 bg-blue-50" : "border-gray-300 bg-gray-50 hover:border-blue-400 hover:bg-blue-50"
                    }`}
                  >
                    <UploadCloud className={`mb-2 h-7 w-7 ${isDragging ? "text-blue-600" : "text-gray-400"}`} />
                    <span className="text-sm font-semibold text-gray-700">Kéo thả tệp vào đây hoặc bấm để chọn</span>
                    <span className="mt-1 text-xs text-gray-400">Tên tệp sẽ được dùng để gợi ý tiêu đề và loại văn bản; bạn vẫn có thể chỉnh sửa.</span>
                  </button>
                )}

                {attachmentError && (
                  <div role="alert" className="mt-2 flex items-start gap-1.5 text-xs text-red-600">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{attachmentError}</span>
                  </div>
                )}
              </section>

              <div>
                <label htmlFor="du-thao-tieu-de" className="text-xs font-semibold text-gray-700 mb-1.5 block">Tiêu đề văn bản <span className="text-red-500">*</span></label>
                <input id="du-thao-tieu-de" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  required aria-invalid={thieuTieuDe}
                  className={`w-full border ${vienO(thieuTieuDe)} rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20`} />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-semibold text-gray-700 mb-1.5 block">Loại văn bản</label>
                  <OChon value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none">
                    {TYPES.map(t => <option key={t}>{t}</option>)}
                  </OChon>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-700 mb-1.5 block">Ngày soạn</label>
                  <input value={form.date} onChange={e => setForm(f => ({ ...f, date: goNgayViet(e.target.value) }))}
                    onBlur={e => { const chuan = chuanHoaNgayViet(e.target.value); if (chuan !== form.date) setForm(f => ({ ...f, date: chuan })); }}
                    placeholder="dd/mm/yyyy" inputMode="numeric" maxLength={10}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20" />
                </div>
                <div>
                  <label htmlFor="du-thao-kinh-gui" className="text-xs font-semibold text-gray-700 mb-1.5 block">Kính gửi <span className="text-red-500">*</span></label>
                  <input id="du-thao-kinh-gui" value={form.to} onChange={e => setForm(f => ({ ...f, to: e.target.value }))}
                    required aria-invalid={thieuNoiNhan}
                    className={`w-full border ${vienO(thieuNoiNhan)} rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20`} />
                </div>
              </div>

              <div>
                <label htmlFor="du-thao-noi-dung" className="text-xs font-semibold text-gray-700 mb-1.5 block">Nội dung văn bản <span className="text-red-500">*</span></label>
                <textarea id="du-thao-noi-dung" value={form.content} onChange={e => setForm(f => ({ ...f, content: e.target.value }))} rows={12}
                  required aria-invalid={thieuNoiDung}
                  placeholder={form.attachment ? "Tóm tắt hoặc nhập nội dung chính của văn bản trong tệp đính kèm..." : "Nhập nội dung văn bản..."}
                  className={`w-full border ${vienO(thieuNoiDung)} rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-mono leading-relaxed`} />
              </div>

              <div>
                <label htmlFor="du-thao-ghi-chu" className="text-xs font-semibold text-gray-700 mb-1.5 block">
                  Ghi chú / Lý do chỉnh sửa <span className="font-normal text-gray-400">(không bắt buộc)</span>
                </label>
                <input id="du-thao-ghi-chu" value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))}
                  placeholder="Ghi chú gửi kèm, hiện trong lịch sử xử lý"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20" />
              </div>

              {validationError && (
                <div role="alert" className="bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 text-xs text-red-700">
                  {validationError}
                </div>
              )}
            </div>
          ) : (
            <div className="p-6 bg-gray-50 min-h-full">
              <div className="bg-white border border-gray-200 shadow-sm rounded-xl p-8 max-w-2xl mx-auto">
                <div className="text-center mb-6 space-y-1">
                  <p className="text-xs font-bold">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
                  <p className="text-xs">Độc lập - Tự do - Hạnh phúc</p>
                  <div className="w-24 h-px bg-gray-400 mx-auto mt-1" />
                </div>
                <div className="flex justify-between text-xs mb-4">
                  <div>
                    <p className="font-bold">SỞ TT&TT — PHÒNG CNTT</p>
                    <p className="text-gray-500">Số: {form.docNo}</p>
                  </div>
                  <div className="text-right text-gray-500">
                    <p>Ngày {form.date}</p>
                  </div>
                </div>
                <div className="text-center mb-4">
                  <p className="font-bold text-sm">{form.type.toUpperCase()}</p>
                  <p className="text-xs font-medium mt-0.5">{form.title}</p>
                </div>
                <p className="text-xs text-gray-600 mb-3">Kính gửi: {form.to}</p>
                <p className="text-xs text-gray-700 whitespace-pre-line leading-relaxed">{form.content}</p>
                {form.attachment && (
                  <div className="mt-6 flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3 text-left">
                    <Paperclip className="h-4 w-4 shrink-0 text-blue-600" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-gray-800">{form.attachment.name}</p>
                      <p className="mt-0.5 text-[11px] text-gray-400">
                        Tệp dự thảo gốc · {form.attachment.extension.toUpperCase()} · {formatFileSize(form.attachment.size)}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-gray-100 flex gap-3">
          <button type="button" onClick={onClose} disabled={dangLuu}
            className="border border-gray-200 text-gray-600 px-4 py-2 rounded-xl text-sm font-medium hover:bg-gray-50 disabled:opacity-50">Hủy</button>
          <button type="button" onClick={saveAsDraft} disabled={dangLuu}
            className="flex items-center gap-1.5 border border-gray-200 text-gray-600 px-4 py-2 rounded-xl text-sm font-medium hover:bg-gray-50 disabled:opacity-50">
            <Save className="w-3.5 h-3.5" /> {dangLuu ? "Đang lưu…" : "Lưu nháp"}
          </button>
          <button type="button" onClick={submitForReview} disabled={dangLuu}
            className="ml-auto flex items-center gap-1.5 bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-blue-700 disabled:opacity-60">
            <Send className="w-3.5 h-3.5" /> {dangLuu ? "Đang gửi…" : "Trình duyệt Trưởng phòng"}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

/**
 * Nhãn tạm của bản dự thảo. Đây KHÔNG phải số hiệu chính thức — Văn thư đơn vị
 * mới là nơi cấp số (ghi vào `bookEntryNo`) sau khi văn bản được ký.
 *
 * Trước đây nhãn là số ngẫu nhiên 100–999 kèm năm cứng "2026": chỉ có 900 giá
 * trị, không kiểm tra trùng nên hai hồ sơ khác nhau có thể mang cùng nhãn, và
 * sang năm sau thì năm in ra là sai. Nay đánh số tăng dần theo năm hiện tại và
 * bỏ qua mọi nhãn đã tồn tại trong sổ công văn đi mà người soạn nhìn thấy.
 */
function nextDraftLabel(usedRefNos: readonly string[]): string {
  const prefix = `DT-${new Date().getFullYear()}/`;
  const used = new Set(usedRefNos);
  let ordinal = 1;
  while (used.has(`${prefix}${String(ordinal).padStart(3, "0")}`)) ordinal += 1;
  return `${prefix}${String(ordinal).padStart(3, "0")}`;
}

const newDraft = (creationMode: DraftEntryMode, docNo: string): Draft => ({
  id: Date.now().toString(), docNo,
  title: "", type: "Công văn", to: "", content: "", note: "", status: "DU_THAO",
  date: new Date().toLocaleDateString("vi-VN"), version: 1, creationMode,
});

export default function CVDraftDoc() {
  const { addOutbound, outbound, updateOutboundStatus, removeOutbound } = useDocuments();
  const { user } = useRole();
  const [editing, setEditing] = useState<Draft | null>(null);
  const maxFileSizeMb = useSettings().number("max_file_size_mb");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [isNew, setIsNew] = useState(false);
  /** Những hồ sơ đang có một lượt lưu chạy dở — chặn bấm dồn. */
  const dangLuuRef = useRef<Set<string>>(new Set());
  const [entryMode, setEntryMode] = useState<DraftEntryMode>("form");
  // Nguồn dữ liệu duy nhất là công văn đi trong PostgreSQL, lọc theo người soạn.
  // Không còn kho bản nháp cục bộ song song với database.
  const visibleDrafts = useMemo(
    () => outbound.filter(document => document.author === user?.name).map(draftFromDocument),
    [outbound, user?.name],
  );

  const handleDelete = async (draft: Draft) => {
    if (!draft.contextId) return;
    if (!window.confirm(`Xóa bản dự thảo "${draft.title || draft.docNo}"? Thao tác này không hoàn tác được.`)) return;
    setDeletingId(draft.contextId);
    setDeleteError("");
    try {
      await removeOutbound(draft.contextId);
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Không xóa được bản dự thảo");
    } finally {
      setDeletingId(null);
    }
  };

  const openNewDraft = (mode: DraftEntryMode) => {
    setEntryMode(mode);
    setEditing(newDraft(mode, nextDraftLabel(outbound.map(document => document.refNo))));
    setIsNew(true);
  };

  const saveDraft = async (d: Draft, file: File | null) => {
    const contextId = d.contextId || `cv-${d.id}`;
    // CHỐT THEO HỒ SƠ, không theo nhịp render.
    //
    // Nút trong hộp thoại đã tự khoá lúc đang gửi, nhưng cờ ấy là state React nên
    // khi máy chủ trả lời trong vài chục mili-giây, nó kịp mở lại trước cú bấm sau.
    // Đo được: bấm ba lần thì cả ba đều ăn và gửi ba lượt lưu cho CÙNG một hồ sơ.
    // Ref thì đổi ngay trong cùng một nhịp, nên chốt được cả những cú bấm dồn dập.
    if (dangLuuRef.current.has(contextId)) return;
    dangLuuRef.current.add(contextId);
    try {
    const contextStatus: OutboundStatus =
      d.status === "CHO_DUYET_PHONG"
        ? "CHO_DUYET_PHONG"
        : d.status === "CHO_DUYET_DON_VI"
          ? "CHO_DUYET_DON_VI"
          : d.status === "DA_PHAT_HANH"
            ? "DA_PHAT_HANH"
            : "DU_THAO";
    const timestamp = new Date().toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    const existing = outbound.find(document => document.id === contextId);
    // Ghi chú / lý do chỉnh sửa đi theo bước workflow của lượt lưu này, nên người
    // duyệt đọc được trong lịch sử xử lý. Bản cũ có ô nhập nhưng không ghi đi đâu cả.
    const ghiChu = d.note.trim();
    const kemGhiChu = (moTa: string) => (ghiChu ? `${moTa}: ${ghiChu}` : moTa);

    // Đẩy NỘI DUNG tệp lên máy chủ (bảng document_files + volume), không chỉ lưu tên.
    // Phải chạy TRƯỚC khi cập nhật state để `fileId`/`checksum` vào thẳng attachment
    // duy nhất được ghi xuống: `outbound` trong closure là ảnh chụp lúc render, nên
    // cách cũ (tìm lại bản ghi vừa tạo trong `outbound`) luôn trả về undefined và
    // mã ghi fileId không bao giờ chạy — người duyệt mở hồ sơ ra không có bản gốc.
    let attachment = d.attachment;
    if (file && d.attachment) {
      try {
        // Endpoint tải tệp gắn theo app_id nên hồ sơ phải tồn tại trên máy chủ trước;
        // addOutbound/updateOutboundStatus đồng bộ kiểu bắn-và-quên, không chờ được.
        const draftedDocument: OutboundDoc = {
          ...existing,
          id: contextId,
          refNo: d.docNo,
          title: d.title,
          author: existing?.author || user?.name || "Chuyên viên",
          date: d.date,
          type: d.type,
          recipient: d.to,
          summary: d.content.slice(0, 240),
          content: d.content,
          draftVersion: d.version,
          draftingDept: user?.dept,
          priority: existing?.priority || "thuong",
          confidentiality: existing?.confidentiality || "thuong",
          current_status: contextStatus,
          workflow: existing?.workflow || [],
        };
        await api.saveDocument("outbound", contextId, draftedDocument);
        const stored = await uploadDocumentFile("outbound", contextId, file);
        attachment = { ...d.attachment, fileId: stored.id, checksum: stored.checksum };
        setUploadError("");
      } catch (cause) {
        setUploadError(
          `Đã lưu bản dự thảo nhưng KHÔNG tải được tệp lên máy chủ: ${cause instanceof Error ? cause.message : "lỗi không xác định"}. `
          + "Người duyệt sẽ không mở được bản gốc — vui lòng mở lại và tải tệp lần nữa.",
        );
      }
    }

    if (existing) {
      updateOutboundStatus(
        contextId,
        contextStatus,
        {
          status: contextStatus,
          actor: user?.name || "Chuyên viên",
          timestamp,
          note: kemGhiChu(contextStatus === "CHO_DUYET_PHONG" ? "Trình Trưởng phòng duyệt" : "Cập nhật bản dự thảo"),
        },
        {
          refNo: d.docNo,
          title: d.title,
          type: d.type,
          recipient: d.to,
          summary: d.content.slice(0, 240),
          attachments: attachment ? [attachment] : [],
          content: d.content,
          draftVersion: d.version,
          date: d.date,
          draftingDept: user?.dept,
        },
      );
    } else {
      addOutbound({
        id: contextId,
        refNo: d.docNo,
        title: d.title,
        author: user?.name || "Chuyên viên",
        date: d.date,
        type: d.type,
        recipient: d.to,
        summary: d.content.slice(0, 240),
        attachments: attachment ? [attachment] : undefined,
        content: d.content,
        draftVersion: d.version,
        draftingDept: user?.dept,
        priority: "thuong",
        confidentiality: "thuong",
        current_status: contextStatus,
        workflow: [{
          status: contextStatus,
          actor: user?.name || "Chuyên viên",
          timestamp,
          note: kemGhiChu(contextStatus === "CHO_DUYET_PHONG" ? "Trình Trưởng phòng duyệt" : "Lưu bản dự thảo"),
        }],
      });
    }
      setEditing(null);
    } finally {
      dangLuuRef.current.delete(contextId);
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <motion.div className="mb-6" initial={{ y: -15, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Soạn thảo công văn đi</h1>
            <p className="text-gray-500 text-sm mt-0.5">Soạn thảo → Trình duyệt Trưởng phòng → Lãnh đạo phê duyệt → Phát hành</p>
            <p className="text-orange-700 text-xs mt-1">Chuyên viên soạn và trình duyệt; Văn thư đơn vị cấp số, ghi sổ cấp 1 sau khi văn bản được ký.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <button type="button" onClick={() => openNewDraft("upload")}
              className="flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50">
              <FileUp className="w-4 h-4" /> Tải tệp để soạn
            </button>
            <button type="button" onClick={() => openNewDraft("form")}
              className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700">
              <Plus className="w-4 h-4" /> Soạn văn bản mới
            </button>
          </div>
        </div>
      </motion.div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 mb-5 sm:grid-cols-4">
        {[
          { label: "Bản nháp", count: visibleDrafts.filter(d => d.status === "DU_THAO").length, cls: "text-gray-800" },
          { label: "Đang chờ duyệt", count: visibleDrafts.filter(d => d.status === "CHO_DUYET_PHONG" || d.status === "CHO_DUYET_DON_VI").length, cls: "text-amber-700" },
          { label: "Chờ ký / chờ phát hành", count: visibleDrafts.filter(d => ["CHO_KY_SO", "DA_KY_SO", "CHO_PHAT_HANH_GIAY"].includes(d.status)).length, cls: "text-blue-700" },
          { label: "Đã phát hành", count: visibleDrafts.filter(d => d.status === "DA_PHAT_HANH").length, cls: "text-green-700" },
        ].map(s => (
          <motion.div key={s.label} className="bg-white rounded-xl border border-gray-200 p-3.5 text-center"
            initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
            <div className={`text-2xl font-bold ${s.cls}`}>{s.count}</div>
            <div className="text-xs text-gray-500 mt-0.5">{s.label}</div>
          </motion.div>
        ))}
      </div>

      {/* Draft list */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100">
          <h3 className="font-semibold text-gray-900 text-sm">Danh sách văn bản đang soạn thảo</h3>
          {deleteError && (
            <p className="mt-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{deleteError}</p>
          )}
          {uploadError && (
            <p className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{uploadError}</p>
          )}
        </div>
        <div className="divide-y divide-gray-50">
          {visibleDrafts.map((d, i) => {
            const sc = statusConf[d.status];
            return (
              <motion.div key={d.id} className="px-5 py-4 hover:bg-gray-50 cursor-pointer transition-colors"
                initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                      <span className="font-mono text-xs text-blue-600 font-semibold">{d.docNo}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex items-center gap-1 ${sc.cls}`}>
                        {sc.icon} {sc.label}
                      </span>
                      {d.testLabel && (
                        <span className="text-xs text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full font-medium">
                          {d.testLabel}
                        </span>
                      )}
                      <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{d.type}</span>
                      {d.version > 1 && <span className="text-xs text-purple-600 bg-purple-50 px-2 py-0.5 rounded-full">v{d.version}</span>}
                    </div>
                    <p className="font-medium text-gray-900 text-sm">{d.title}</p>
                    <p className="text-xs text-gray-400 mt-0.5">Kính gửi: {d.to} · {d.date}</p>
                    {d.attachment && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-blue-600">
                        <Paperclip className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{d.attachment.name}</span>
                        <span className="shrink-0 text-gray-400">· {formatFileSize(d.attachment.size)}</span>
                      </p>
                    )}
                    {d.feedback && (
                      <p className="text-xs text-amber-700 mt-1.5 bg-amber-50 px-2.5 py-1.5 rounded-lg truncate">
                        <span className="font-medium">Nhận xét:</span> {d.feedback}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {(d.status === "DU_THAO" || d.status === "TRA_LAI") && (
                      <button onClick={() => { setEntryMode(d.creationMode || "form"); setEditing(d); setIsNew(false); }}
                        className="flex items-center gap-1 text-xs text-blue-600 hover:underline">
                        <Edit3 className="w-3.5 h-3.5" /> Chỉnh sửa
                      </button>
                    )}
                    {d.status === "DU_THAO" && (
                      <button onClick={() => void handleDelete(d)} disabled={deletingId === d.contextId}
                        title="Xóa bản dự thảo khỏi hệ thống"
                        className="p-1.5 rounded-lg hover:bg-red-50 text-gray-400 hover:text-red-600 disabled:text-gray-200">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {d.status !== "DU_THAO" && d.status !== "TRA_LAI" && (
                      <span className="text-xs text-gray-400 flex items-center gap-1">
                        <Eye className="w-3.5 h-3.5" /> Đang xử lý
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
          {visibleDrafts.length === 0 && (
            <div className="text-center py-16">
              <FileText className="w-10 h-10 text-gray-200 mx-auto mb-3" />
              <p className="text-gray-400 text-sm">Chưa có văn bản nào</p>
              <button onClick={() => openNewDraft("form")}
                className="mt-3 text-xs text-blue-600 hover:underline">Soạn văn bản đầu tiên →</button>
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {editing && (
          <DraftEditor
            draft={editing}
            onSave={saveDraft}
            onClose={() => setEditing(null)}
            isNew={isNew}
            entryMode={entryMode}
            maxFileSizeMb={maxFileSizeMb}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
