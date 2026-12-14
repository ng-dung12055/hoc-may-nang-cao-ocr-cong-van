import { useEffect, useMemo, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { useNavigate, useParams } from "react-router";
import {
  ArrowLeft,
  Archive,
  Bot,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  FileCheck2,
  FileText,
  PenTool,
  Printer,
  Eye,
  RotateCcw,
  Save,
  Send,
  UserPlus,
} from "lucide-react";
import {
  BUOC_TIEP_THEO_DEN,
  BUOC_TIEP_THEO_DI,
  INBOUND_STATUS_LABELS,
  OUTBOUND_STATUS_LABELS,
  PRIORITY_LABELS,
  TRANG_THAI_DA_XONG,
  useDocuments,
} from "../../context/DocumentContext";
import SignatureVerificationCard from "./SignatureVerificationCard";
import { runOcrOnFile } from "../../services/ocrLazy";
import { openStoredFile, uploadDocumentFile, api } from "../../services/apiClient";
import { buildApprovalSigningPayload, getOrCreateSigningIdentity, signDocumentPayload } from "../../services/cryptoService";
import type {
  InboundDoc,
  InboundStatus,
  OutboundDoc,
  OutboundStatus,
} from "../../context/DocumentContext";
import { useRole } from "../../context/RoleContext";
import { isSameDepartment } from "../../utils/departmentIdentity";
import { useDirectory, peopleInDepartment } from "../../services/directory";
import { formatTimestamp } from "../../utils/datetime";
import { canUserSignDocument } from "../../utils/signingAuthorization";
import RecognisedCongVan from "./RecognisedCongVan";
import ChuoiBanGiao from "./ChuoiBanGiao";
import VanBanLienQuan from "./VanBanLienQuan";
import PhongXuLy from "./PhongXuLy";
import ChuKyTrongTep from "./ChuKyTrongTep";
import ChuKyPheDuyet from "./ChuKyPheDuyet";
import GiaHanXuLy from "./GiaHanXuLy";
import ThuHoiCongVan from "./ThuHoiCongVan";
import DuaVaoHoSo from "./DuaVaoHoSo";
import TheoDoiNoiNhan from "./TheoDoiNoiNhan";
import PhienBanDuThao from "./PhienBanDuThao";
import OChon from "../shared/OChon";
import { NGAY_LON_NHAT_O_DATE } from "../../utils/ngayViet";

/** Nhãn tiếng Việt của tình trạng niêm phong ghi lúc nhận phong bì. */
const NHAN_NIEM_PHONG: Record<string, string> = {
  NGUYEN_VEN: "còn nguyên",
  RACH: "ĐÃ RÁCH — cần báo người có thẩm quyền",
  KHONG_NIEM_PHONG: "không niêm phong",
};


const inboundStatusColor: Record<InboundStatus, string> = {
  MOI_TIEP_NHAN: "bg-blue-100 text-blue-700",
  CHO_NHAP_CHI_TIET: "bg-yellow-100 text-yellow-700",
  CHO_OCR: "bg-purple-100 text-purple-700",
  DA_OCR: "bg-indigo-100 text-indigo-700",
  DA_CHUYEN_XU_LY: "bg-teal-100 text-teal-700",
  CHO_PHAN_CONG: "bg-amber-100 text-amber-700",
  DA_GIAO: "bg-amber-100 text-amber-800",
  DANG_XU_LY: "bg-cyan-100 text-cyan-700",
  CHO_PHOI_HOP: "bg-violet-100 text-violet-700",
  CHO_DUYET_KET_QUA: "bg-blue-100 text-blue-700",
  CHO_DUYET_LD: "bg-orange-100 text-orange-700",
  HOAN_TAT: "bg-green-100 text-green-700",
  LUU_TRU: "bg-gray-100 text-gray-600",
  TU_CHOI: "bg-red-100 text-red-700",
};

const outboundStatusColor: Record<OutboundStatus, string> = {
  DU_THAO: "bg-gray-100 text-gray-600",
  CHO_DUYET_PHONG: "bg-yellow-100 text-yellow-700",
  CHO_DUYET_DON_VI: "bg-blue-100 text-blue-700",
  CHO_KY_SO: "bg-indigo-100 text-indigo-700",
  CHO_PHAT_HANH_GIAY: "bg-teal-100 text-teal-700",
  DA_KY_SO: "bg-purple-100 text-purple-700",
  DA_PHAT_HANH: "bg-orange-100 text-orange-700",
  DA_GUI: "bg-green-100 text-green-700",
  LUU_TRU: "bg-gray-100 text-gray-600",
};

/** Mốc thời gian cho bước workflow — một định dạng duy nhất toàn hệ thống */
function now() {
  return formatTimestamp();
}

function formatDeadlineForStorage(value: string) {
  const [year, month, day] = value.split("-");
  return year && month && day ? `${day}/${month}/${year}` : value;
}

/** Hôm nay theo giờ máy người dùng, dạng yyyy-mm-dd để so với ô <input type="date">. */
function homNayISO() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Nhãn cho ô nhập ở thẻ "Xử lý công văn".
 *
 * Các ô này vốn chỉ có placeholder: gõ vào là mất chữ, và không ô nào nói mình bắt
 * buộc dù nút bên dưới từ chối khi để trống. Bên kiểm thử ghi hai bug cho cùng một
 * chuyện: "Những textbox bắt buộc chưa có dấu *" và "Chờ ghi sổ cấp 2 không có dấu *
 * hay notice cần điền Số sổ phòng ban".
 */
function NhanO({ chu, batBuoc, goiY, children }: Readonly<{
  chu: string;
  batBuoc?: boolean;
  goiY?: string;
  children: ReactNode;
}>) {
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-gray-700">
        {chu} {batBuoc && <span className="text-red-500">*</span>}
      </p>
      {children}
      {goiY && <p className="mt-1 text-[11px] leading-relaxed text-gray-400">{goiY}</p>}
    </div>
  );
}

export function DocumentPaper({
  refNo,
  title,
  issuer,
  date,
  type,
  summary,
  recipient,
  content,
  signatureLabel,
  signer,
  signatureHeading,
}: {
  refNo: string;
  title: string;
  issuer: string;
  date: string;
  type: string;
  summary: string;
  /** Nơi nhận thật của văn bản; để trống thì không in dòng "Kính gửi" */
  recipient?: string;
  /** Toàn văn thật; không có thì chỉ in phần trích yếu */
  content?: string;
  signatureLabel?: string;
  signer?: string;
  signatureHeading?: string[];
}) {
  return (
    <div className="document-paper mx-auto w-full max-w-[760px] min-h-[920px] bg-white border border-gray-200 shadow-sm px-8 py-10 sm:px-14 sm:py-12 text-gray-800">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-7 text-center text-xs leading-relaxed">
        <div>
          <p className="font-bold uppercase">{issuer}</p>
          <p className="mt-1">Số: {refNo}</p>
        </div>
        <div>
          <p className="font-bold uppercase">Cộng hòa xã hội chủ nghĩa Việt Nam</p>
          <p className="font-semibold">Độc lập - Tự do - Hạnh phúc</p>
          <div className="h-px w-32 bg-gray-500 mx-auto mt-2" />
          <p className="mt-3 italic">Ngày {date}</p>
        </div>
      </div>

      <div className="text-center mt-14">
        <p className="font-bold text-base uppercase">{type}</p>
        <h2 className="font-bold text-lg leading-relaxed mt-2">Về việc: {title}</h2>
      </div>

      <div className="mt-12 space-y-5 text-sm leading-8 text-justify">
        {recipient && (
          <p><span className="font-semibold">Kính gửi:</span> {recipient}</p>
        )}
        {content
          ? content.split("\n").map(line => line.trim()).filter(Boolean).map(line => <p key={line.slice(0, 40)}>{line}</p>)
          : <p className="font-medium">{summary}</p>}
        {!content && !summary && (
          <p className="italic text-gray-400">
            Hồ sơ chưa có nội dung toàn văn. Nội dung sẽ hiển thị sau khi được nhập hoặc quét OCR.
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-8 mt-14 text-xs">
        <div>
          <p className="font-semibold">Nơi nhận:</p>
          {recipient ? <p>- {recipient};</p> : null}
          <p>- Lưu: VT, hồ sơ.</p>
        </div>
        <div className="text-center">
          {(signatureHeading || ["KT. THỦ TRƯỞNG ĐƠN VỊ", "PHÓ THỦ TRƯỞNG"]).map(line => (
            <p key={line} className="font-bold">{line}</p>
          ))}
          <p className={`mt-20 italic ${signatureLabel ? "" : "text-gray-400"}`}>
            {signatureLabel ? `(${signatureLabel})` : "(Chưa ký)"}
          </p>
          {signatureLabel && signer && <p className="mt-2 font-bold">{signer}</p>}
        </div>
      </div>
    </div>
  );
}

function Timeline({
  workflow,
  direction,
}: {
  workflow: InboundDoc["workflow"];
  direction: "incoming" | "outgoing";
}) {
  return (
    <div className="space-y-0">
      {[...workflow].reverse().map((step, index) => {
        const label =
          direction === "incoming"
            ? INBOUND_STATUS_LABELS[step.status as InboundStatus] || step.status
            : OUTBOUND_STATUS_LABELS[step.status as OutboundStatus] || step.status;
        return (
          <div key={`${step.status}-${index}`} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div className="w-2.5 h-2.5 rounded-full bg-blue-500 mt-1.5 shrink-0" />
              {index < workflow.length - 1 && <div className="w-px flex-1 bg-gray-200 my-1" />}
            </div>
            <div className="pb-5 min-w-0">
              <p className="text-xs font-semibold text-gray-800">{label}</p>
              <p className="text-[11px] text-gray-400 mt-0.5">
                {step.actor} · {step.timestamp}
              </p>
              {step.note && <p className="text-xs text-gray-600 mt-1 leading-relaxed">{step.note}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function DocumentDetailPage() {
  const navigate = useNavigate();
  const { direction, id, role: routeRole } = useParams();
  const { user } = useRole();
  const { inbound, outbound, updateInboundStatus, updateOutboundStatus, taiLaiTuMayChu } = useDocuments();
  const isIncoming = direction === "incoming";
  const document = isIncoming
    ? inbound.find((item) => item.id === id)
    : outbound.find((item) => item.id === id);

  const incomingDoc = isIncoming ? (document as InboundDoc | undefined) : undefined;
  const outgoingDoc = !isIncoming ? (document as OutboundDoc | undefined) : undefined;

  // Danh bạ thật thay cho các mảng tên viết cứng trước đây
  const directory = useDirectory();
  const assignableStaff = peopleInDepartment(
    directory.people,
    incomingDoc?.assignedDept || user?.dept,
    "cv",
  );
  // Trưởng phòng của đúng phòng soạn thảo — người duy nhất được ủy quyền ký văn bản này
  const delegateCandidate = peopleInDepartment(
    directory.people,
    outgoingDoc?.draftingDept,
    "tp",
  )[0];
  const [tab, setTab] = useState<"document" | "scan" | "history" | "ocr">("document");
  const [note, setNote] = useState("");
  const [bookNo, setBookNo] = useState(incomingDoc?.bookEntryNo || "");
  const [deptBookNo, setDeptBookNo] = useState(incomingDoc?.deptBookEntryNo || "");
  const [outgoingBookNo, setOutgoingBookNo] = useState(outgoingDoc?.bookEntryNo || "");
  /** Tệp chuyên viên đính kèm cùng kết quả xử lý gửi Trưởng phòng. */
  const [tepKetQua, setTepKetQua] = useState<File | null>(null);
  const [loiTepKetQua, setLoiTepKetQua] = useState("");
  // SỐ SỔ ĐI DO MÁY CHỦ CẤP, không để văn thư tự nghĩ ra.
  //
  // Ô này vốn để trống, nên văn thư gõ tay "123" và đụng số đã dùng: máy chủ trả
  // 409 "Số sổ cấp 1 123 đã dùng cho công văn 139/HVN-TCCB trong năm nay". Đây đúng
  // là lỗi đã sửa ở khâu tiếp nhận, còn sót lại ở khâu phát hành — cùng một nguyên
  // nhân: bắt người tự nghĩ ra một con số vốn phải do sổ cấp.
  //
  // Chỉ xin khi ô đang trống và hồ sơ đã tới bước cấp số: `nextBookNumber` cấp phát
  // thật, gọi rồi vứt là thủng một số trong sổ.
  useEffect(() => {
    if (isIncoming || !outgoingDoc) return;
    if (user?.role !== "vtdv") return;
    if (outgoingBookNo.trim()) return;
    if (!["DA_KY_SO", "CHO_PHAT_HANH_GIAY"].includes(outgoingDoc.current_status)) return;
    let con = true;
    api.nextBookNumber(1)
      .then(kq => { if (con) setOutgoingBookNo(cu => (cu.trim() ? cu : String(kq.number))); })
      .catch(() => { /* không xin được thì để trống — văn thư nhập tay, hơn là điền số trùng */ });
    return () => { con = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isIncoming, outgoingDoc?.id, outgoingDoc?.current_status, user?.role]);

  // SỐ SỔ ĐẾN CŨNG DO MÁY CHỦ CẤP — cả cấp 1 lẫn cấp 2, cùng lối với sổ đi ở trên.
  //
  // Ô "Số sổ phòng ban (cấp 2)" vốn để trống cho văn thư phòng ban tự nghĩ ra một
  // con số, trong khi máy chủ đã có tuyến cấp số cấp 2 (POST /documents/book-number,
  // level 2) mà không màn nào gọi. Kết quả là số trùng, 409, và câu báo thì mất sau
  // ba giây. Chỉ xin khi ô trống và hồ sơ đúng ở bước cần số: `nextBookNumber` cấp
  // phát thật, gọi rồi vứt là thủng một số trong sổ.
  useEffect(() => {
    if (!isIncoming || !incomingDoc) return;
    const trangThai = incomingDoc.current_status;
    let cap: 1 | 2 | null = null;
    if (user?.role === "vtdv" && ["DA_OCR", "CHO_NHAP_CHI_TIET"].includes(trangThai) && !bookNo.trim()) cap = 1;
    if (user?.role === "vtpb" && trangThai === "DA_CHUYEN_XU_LY" && !deptBookNo.trim()) cap = 2;
    if (!cap) return;
    let con = true;
    const dat = cap === 1 ? setBookNo : setDeptBookNo;
    api.nextBookNumber(cap)
      .then(kq => { if (con) dat(cu => (cu.trim() ? cu : String(kq.number))); })
      .catch(() => { /* không xin được thì để trống — văn thư nhập tay, hơn là điền số trùng */ });
    return () => { con = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isIncoming, incomingDoc?.id, incomingDoc?.current_status, user?.role]);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  /**
   * Bản scan gốc của công văn ĐẾN, tải từ kho tệp trên máy chủ.
   *
   * Công văn đi do chính hệ thống soạn nên dựng lại theo thể thức là đúng, còn
   * công văn đến thì bản gốc là tệp đơn vị bạn gửi sang — dựng lại từ metadata
   * sẽ hiện ra những dòng ("Nơi nhận", "Nơi ký") mà bản gốc không hề có.
   */
  const [scanUrl, setScanUrl] = useState("");
  useEffect(() => {
    const fileId = incomingDoc?.fileId;
    if (!fileId) { setScanUrl(""); return; }
    let revoke = "";
    let huy = false;
    openStoredFile(fileId)
      .then(({ url }) => { if (huy) { URL.revokeObjectURL(url); return; } revoke = url; setScanUrl(url); })
      .catch(() => setScanUrl(""));
    return () => { huy = true; if (revoke) URL.revokeObjectURL(revoke); };
  }, [incomingDoc?.fileId]);

  /**
   * Tải bản PDF chính thức. Với công văn đi đã ký số, máy chủ sinh PDF thật
   * (nhúng khối chữ ký + hash SHA-256) rồi lưu vào hồ sơ; các trường hợp khác
   * mở bản gốc đính kèm nếu có.
   */
  const downloadOfficialPdf = async () => {
    setPdfBusy(true);
    try {
      if (outgoingDoc?.digitalSignature) {
        const generated = await api.generateSignedPdf(outgoingDoc.id);
        const { url } = await openStoredFile(generated.id);
        window.open(url, "_blank", "noopener");
        completeAction(`Đã tạo bản PDF phát hành (${Math.round(generated.size / 1024)} KB, SHA-256 ${generated.checksum.slice(0, 12)}...).`);
      } else if (incomingDoc?.fileId) {
        const { url } = await openStoredFile(incomingDoc.fileId);
        window.open(url, "_blank", "noopener");
      } else {
        baoLoi("Chưa có bản PDF chính thức: công văn đi cần được ký số, công văn đến cần có tệp gốc.");
      }
    } catch (error) {
      baoLoi(error instanceof Error ? error.message : "Không tạo được bản PDF.");
    } finally {
      setPdfBusy(false);
    }
  };
  const [department, setDepartment] = useState(incomingDoc?.assignedDept || "");
  const [staff, setStaff] = useState(incomingDoc?.assignedStaff || "");
  const [deadline, setDeadline] = useState(incomingDoc?.deadline || "");
  const [message, setMessage] = useState("");
  /**
   * Lỗi của thao tác vừa bấm — Ở LẠI cho tới khi người dùng sửa một ô, không tự tắt.
   *
   * Trước đây mọi câu báo đi chung `completeAction` và tắt sau 3 giây, kể cả câu
   * "Vui lòng nhập số sổ phòng ban" — người vừa bấm chưa kịp đọc là mất. Báo thành
   * công tắt được, vì màn hình đã đổi theo; báo thiếu thì phải ở lại, vì màn hình
   * chưa đổi gì và người dùng cần biết phải làm gì tiếp.
   */
  const [loiThaoTac, setLoiThaoTac] = useState("");
  const [signedOriginalChecked, setSignedOriginalChecked] = useState(false);
  const [electronicSealReady, setElectronicSealReady] = useState(false);

  const summary = useMemo(() => {
    if (incomingDoc) {
      return `Văn bản ${incomingDoc.priority === "khan" ? "khẩn " : ""}về ${incomingDoc.title.toLowerCase()}, do ${incomingDoc.from} gửi. Đề nghị đơn vị được phân công nghiên cứu nội dung, triển khai đúng thời hạn và báo cáo kết quả trên hệ thống.`;
    }
    return outgoingDoc?.content || outgoingDoc?.summary || "";
  }, [incomingDoc, outgoingDoc]);

  const canViewDocument = Boolean(
    document &&
    user &&
    (
      user.role === "admin" ||
      user.role === "vtdv" ||
      user.role === "ld" ||
      (
        isIncoming &&
        (
          ((user.role === "vtpb" || user.role === "tp") && isSameDepartment(incomingDoc?.assignedDept, user.dept)) ||
          (user.role === "cv" && incomingDoc?.assignedStaff === user.name)
        )
      ) ||
      (
        !isIncoming &&
        (
          ((user.role === "vtpb" || user.role === "tp") && isSameDepartment(outgoingDoc?.draftingDept, user.dept)) ||
          (user.role === "cv" && outgoingDoc?.author === user.name)
        )
      )
    )
  );

  if (!document || !user || routeRole !== user.role || !canViewDocument || (direction !== "incoming" && direction !== "outgoing")) {
    return (
      <div className="min-h-full flex items-center justify-center p-8">
        <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center max-w-md">
          <FileText className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <h1 className="font-bold text-gray-900">Không tìm thấy công văn</h1>
          <p className="text-sm text-gray-500 mt-1">Văn bản không tồn tại hoặc bạn không có quyền xem.</p>
          <button onClick={() => navigate(-1)} className="mt-5 px-4 py-2 bg-blue-600 text-white rounded-xl text-sm">
            Quay lại danh sách
          </button>
        </div>
      </div>
    );
  }

  const refNo = isIncoming ? incomingDoc!.refNo : outgoingDoc!.refNo;
  const title = isIncoming ? incomingDoc!.title : outgoingDoc!.title;
  // Công văn đi: tên cơ quan ban hành là đơn vị soạn thảo, KHÔNG phải tên người soạn
  const issuer = isIncoming
    ? incomingDoc!.from
    : outgoingDoc!.draftingDept || user?.dept || "Đơn vị ban hành";
  const date = isIncoming ? incomingDoc!.date : outgoingDoc!.date;
  const type = isIncoming ? incomingDoc!.type : outgoingDoc!.type;
  const statusLabel = isIncoming
    ? INBOUND_STATUS_LABELS[incomingDoc!.current_status]
    : OUTBOUND_STATUS_LABELS[outgoingDoc!.current_status];
  const statusClass = isIncoming
    ? inboundStatusColor[incomingDoc!.current_status]
    : outboundStatusColor[outgoingDoc!.current_status];

  const completeAction = (successMessage: string) => {
    setLoiThaoTac("");
    setMessage(successMessage);
    window.setTimeout(() => setMessage(""), 3000);
  };
  const baoLoi = (loi: string) => setLoiThaoTac(loi);

  /**
   * Lãnh đạo PHÊ DUYỆT VÀ KÝ SỐ kết quả công văn đến (List bug P2 #25).
   *
   * Ký bằng chính khóa và chứng thư đang dùng cho công văn đi. Thứ tự: đăng ký khóa
   * công khai lên sổ chứng thư (không đổi nếu đã có) → ký payload phê duyệt → máy
   * chủ xác minh và ghi vào sổ chữ ký → mới đổi trạng thái qua đường lưu thường để
   * lịch sử, nhật ký và thông báo sinh đúng một chỗ. Ghi chữ ký hỏng thì DỪNG, hồ sơ
   * vẫn ở chờ duyệt: một lần phê duyệt không có chữ ký thì không khác gì bản cũ.
   */
  const [dangKyPheDuyet, setDangKyPheDuyet] = useState(false);
  const [lanKyPheDuyet, setLanKyPheDuyet] = useState(0);
  const pheDuyetVaKy = async () => {
    if (!incomingDoc || !user) return;
    setDangKyPheDuyet(true);
    try {
      const identity = await getOrCreateSigningIdentity(user.id, `${user.name} — ${user.position}`);
      await api.registerCertificate({
        serial: identity.certificate.serial,
        subject: identity.certificate.subject,
        issuer: identity.certificate.issuer,
        publicKeyPem: identity.certificate.publicKeyPem,
        validFrom: identity.certificate.validFrom,
        validTo: identity.certificate.validTo,
      }).catch(() => { /* đã có trên sổ thì máy chủ từ chối trùng — không sao */ });
      const yKien = note.trim() || "Phê duyệt kết quả xử lý";
      const signedAtIso = new Date().toISOString();
      const payload = buildApprovalSigningPayload(incomingDoc, user.name, signedAtIso, yKien, "HOAN_TAT");
      const chuKy = await signDocumentPayload(identity, payload, user.name, signedAtIso);
      await api.kyPheDuyet(incomingDoc.id, { signature: chuKy, quyetDinh: "HOAN_TAT", yKien });
      const xong = await updateIncoming("HOAN_TAT", "Lãnh đạo đơn vị", `${yKien} · đã ký số`, { ldNote: yKien });
      if (xong) setLanKyPheDuyet((n) => n + 1);
    } catch (error) {
      baoLoi(error instanceof Error ? error.message : "Không ký được quyết định phê duyệt.");
    } finally {
      setDangKyPheDuyet(false);
    }
  };
  useEffect(() => {
    setLoiThaoTac("");
  }, [bookNo, deptBookNo, outgoingBookNo, department, staff, deadline, note, signedOriginalChecked, electronicSealReady]);

  // Chờ máy chủ rồi mới báo "đã cập nhật". Báo trước là nói thay cho một việc chưa
  // chắc xảy ra — số sổ trùng, sai vai trò, sai phạm vi phòng đều bị từ chối ở đó, và
  // lời báo thành công sai còn tai hại hơn im lặng vì người dùng sẽ không kiểm lại.
  const updateIncoming = async (
    status: InboundStatus,
    actor: string,
    actionNote: string,
    extra?: Partial<InboundDoc>,
  ) => {
    const xong = await updateInboundStatus(
      incomingDoc!.id,
      status,
      { status, actor, timestamp: now(), note: actionNote },
      extra,
    );
    if (xong) completeAction("Đã cập nhật công văn và lưu vào lịch sử xử lý.");
    return xong;
  };

  const updateOutgoing = async (
    status: OutboundStatus,
    actor: string,
    actionNote: string,
    extra?: Partial<OutboundDoc>,
  ) => {
    const xong = await updateOutboundStatus(
      outgoingDoc!.id,
      status,
      { status, actor, timestamp: now(), note: actionNote },
      extra,
    );
    if (xong) completeAction("Đã cập nhật công văn và lưu vào lịch sử xử lý.");
    return xong;
  };

  const assignElectronicSigner = (signerRole: "ld" | "tp") => {
    const doc = outgoingDoc!;
    const delegated = signerRole === "tp";
    // Người được ủy quyền phải là tài khoản THẬT trong danh bạ, đúng phòng soạn thảo.
    // Trước đây dùng hồ sơ vai trò tĩnh có id "4" nên không khớp tài khoản nào và
    // văn bản kẹt vĩnh viễn ở CHO_KY_SO, không vào được hàng đợi ký của ai.
    const targetSigner = delegated ? delegateCandidate : user;

    if (delegated && !targetSigner) {
      completeAction(`Chưa có tài khoản Trưởng phòng nào thuộc ${doc.draftingDept || "phòng soạn thảo"} để ủy quyền.`);
      return;
    }
    if (delegated && !isSameDepartment(targetSigner!.dept, doc.draftingDept)) {
      baoLoi("Vui lòng chỉ ủy quyền cho Trưởng phòng phụ trách đúng phòng soạn thảo.");
      return;
    }

    const createdAt = new Date().toLocaleString("vi-VN");
    const actionNote = delegated
      ? note || `Phê duyệt và ủy quyền ${targetSigner!.name} ký số trong phạm vi văn bản ${doc.refNo}`
      : note || "Phê duyệt và chuyển Lãnh đạo đơn vị trực tiếp ký số";

    updateOutgoing(
      "CHO_KY_SO",
      user.name,
      actionNote,
      {
        ldNote: note || undefined,
        signMethod: "electronic",
        assignedSignerRole: signerRole,
        assignedSignerId: targetSigner!.username ?? targetSigner!.id,
        signer: targetSigner!.name,
        signingAuthority: delegated ? "delegated" : "direct",
        signingDelegation: delegated
          ? {
              authorizationRef: `UQ-${doc.id.toUpperCase()}-${Date.now().toString().slice(-6)}`,
              delegatedById: user.id,
              delegatedByName: user.name,
              delegatedToId: targetSigner!.username ?? targetSigner!.id,
              delegatedToName: targetSigner!.name,
              delegatedToPosition: "Trưởng phòng",
              documentId: doc.id,
              draftingDept: doc.draftingDept || targetSigner!.dept || "",
              scope: "single_document",
              createdAt,
              status: "active",
            }
          : undefined,
        signatureStatus: "pending",
      },
    );

    if (!delegated) {
      navigate("/ld/sign", { state: { docId: doc.id, refNo: doc.refNo, title: doc.title } });
    }
  };

  const renderIncomingActions = () => {
    const doc = incomingDoc!;

    if (user.role === "vtdv") {
      if (doc.current_status === "MOI_TIEP_NHAN") {
        return (
          <button
            onClick={() => updateIncoming("CHO_NHAP_CHI_TIET", "Văn thư đơn vị", note || "Tiếp nhận và cập nhật chi tiết")}
            className="action-primary"
          >
            <CheckCircle2 className="w-4 h-4" /> Tiếp nhận công văn
          </button>
        );
      }
      if (doc.current_status === "CHO_NHAP_CHI_TIET") {
        return (
          <button
            onClick={() => updateIncoming("CHO_OCR", "Văn thư đơn vị", note || "Gửi OCR xử lý")}
            className="action-primary bg-purple-600 hover:bg-purple-700"
          >
            <Bot className="w-4 h-4" /> Gửi OCR
          </button>
        );
      }
      if (doc.current_status === "CHO_OCR") {
        return (
          <button
            disabled={ocrRunning}
            onClick={async () => {
              // Có file nguồn trong phiên hiện tại → chạy OCR Tesseract thật;
              // không có file (hồ sơ mẫu / sau reload) → chuyển sang đối soát thủ công.
              if (doc.fileUrl && doc.fileName) {
                setOcrRunning(true);
                try {
                  const blob = await fetch(doc.fileUrl).then(r => r.blob());
                  const file = new File([blob], doc.fileName, { type: blob.type });
                  const outcome = await runOcrOnFile(file);
                  updateIncoming(
                    "DA_OCR",
                    "OCR Tesseract (vie)",
                    `Nhận dạng hoàn tất · Độ tin cậy ${outcome.confidence}%`,
                    {
                      ocrConfidence: outcome.confidence,
                      ocrFields: {
                        "Số hiệu": outcome.fields.docNo || doc.refNo,
                        "Ngày ban hành": outcome.fields.issueDate || doc.date,
                        "Cơ quan gửi": outcome.fields.from || doc.from,
                        ...(outcome.fields.subject ? { "Trích yếu": outcome.fields.subject } : {}),
                      },
                    },
                  );
                } catch (err) {
                  completeAction(err instanceof Error ? err.message : "OCR thất bại. Vui lòng đối soát thủ công.");
                } finally {
                  setOcrRunning(false);
                }
              } else {
                updateIncoming(
                  "DA_OCR",
                  "Văn thư đơn vị",
                  "Không có file nguồn khả dụng trong phiên này — đối soát metadata thủ công với bản gốc",
                  {
                    ocrFields: { "Số hiệu": doc.refNo, "Ngày ban hành": doc.date, "Cơ quan gửi": doc.from },
                  },
                );
              }
            }}
            className="action-primary bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60"
          >
            <Bot className="w-4 h-4" /> {ocrRunning ? "Đang OCR..." : doc.fileUrl ? "Chạy OCR (Tesseract)" : "Đối soát thủ công (không có file)"}
          </button>
        );
      }
      if (doc.current_status === "DA_OCR") {
        return (
          <button
            onClick={() => {
              if (!bookNo || !department) {
                baoLoi("Vui lòng nhập số sổ và chọn phòng ban xử lý.");
                return;
              }
              updateIncoming(
                "DA_CHUYEN_XU_LY",
                "Văn thư đơn vị",
                note || `Ghi sổ cấp 1: ${bookNo} · Chuyển ${department}`,
                { bookEntryNo: bookNo, assignedDept: department },
              );
            }}
            disabled={chanNutChinh} title={chanNutChinh ? lyDoChan : undefined} className="action-primary bg-green-600 hover:bg-green-700 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Save className="w-4 h-4" /> Ghi sổ cấp 1 & Chuyển phòng ban
          </button>
        );
      }
    }

    if (user.role === "vtpb" && doc.current_status === "DA_CHUYEN_XU_LY") {
      return (
        <button
          onClick={() => {
            if (!deptBookNo) {
              baoLoi("Vui lòng nhập số sổ phòng ban trước khi chuyển Trưởng phòng.");
              return;
            }
            updateIncoming(
              "CHO_PHAN_CONG",
              "Văn thư phòng ban",
              note || `Ghi sổ cấp 2: ${deptBookNo} · Chuyển Trưởng phòng`,
              { deptBookEntryNo: deptBookNo },
            );
          }}
          disabled={chanNutChinh} title={chanNutChinh ? lyDoChan : undefined} className="action-primary bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <Save className="w-4 h-4" /> Ghi sổ cấp 2 & Chuyển Trưởng phòng
        </button>
      );
    }

    if (user.role === "tp") {
      if (doc.current_status === "CHO_PHAN_CONG") {
        return (
          <button
            onClick={() => {
              if (!staff || !deadline) {
                baoLoi("Vui lòng chọn chuyên viên và hạn xử lý.");
                return;
              }
              if (hanQuaKhu) {
                baoLoi(hanQuaKhu);
                return;
              }
              // Giao cho chuyên viên thì DỪNG Ở "đã giao": chuyên viên phải bấm Nhận
              // nhiệm vụ (CV-04). Trưởng phòng tự nhận thì vào thẳng "đang xử lý" —
              // chính mình giao cho mình thì không còn ai để xác nhận nữa.
              const tuXuLy = staff === user.name;
              updateIncoming(
                tuXuLy ? "DANG_XU_LY" : "DA_GIAO",
                "Trưởng phòng",
                note || (tuXuLy
                  ? `Trưởng phòng tự xử lý · Hạn ${formatDeadlineForStorage(deadline)}`
                  : `Phân công ${staff} xử lý · Hạn ${formatDeadlineForStorage(deadline)}`),
                { assignedStaff: staff, deadline: formatDeadlineForStorage(deadline) },
              );
            }}
            disabled={chanNutChinh} title={chanNutChinh ? lyDoChan : undefined} className="action-primary disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <UserPlus className="w-4 h-4" /> {staff === user.name ? "Tôi tự xử lý công văn này" : "Phân công Chuyên viên"}
          </button>
        );
      }
      if (doc.current_status === "CHO_DUYET_KET_QUA") {
        return (
          <>
            <button
              onClick={() => updateIncoming("HOAN_TAT", "Trưởng phòng", note || "Duyệt kết quả và hoàn tất xử lý")}
              className="action-primary bg-green-600 hover:bg-green-700"
            >
              <CheckCircle2 className="w-4 h-4" /> Duyệt & Hoàn tất
            </button>
            <button
              onClick={() => updateIncoming("CHO_DUYET_LD", "Trưởng phòng", note || "Duyệt kết quả, trình Lãnh đạo đơn vị")}
              className="action-secondary"
            >
              <Send className="w-4 h-4" /> Trình Lãnh đạo (nếu cần)
            </button>
            <button
              onClick={() => updateIncoming("DANG_XU_LY", "Trưởng phòng", note || "Trả lại Chuyên viên bổ sung kết quả")}
              className="action-secondary border-red-200 text-red-600 hover:bg-red-50"
            >
              <RotateCcw className="w-4 h-4" /> Trả lại Chuyên viên
            </button>
          </>
        );
      }
    }

    if (laNguoiXuLy && doc.current_status === "DA_GIAO") {
      return (
        <button
          onClick={() => updateIncoming("DANG_XU_LY", user.name, note.trim() || "Chuyên viên đã nhận nhiệm vụ")}
          className="action-primary"
        >
          <CheckCircle2 className="w-4 h-4" /> Nhận nhiệm vụ
        </button>
      );
    }
    if (doc.current_status === "CHO_PHOI_HOP" && (laNguoiXuLy || user.role === "tp")) {
      return (
        <>
          {lyDoPhoiHop && (
            <p className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs leading-relaxed text-violet-800">
              Đang chờ phối hợp: {lyDoPhoiHop}
            </p>
          )}
          <button
            onClick={() => updateIncoming(
              "DANG_XU_LY",
              user.name,
              note.trim() || (laNguoiXuLy ? "Tiếp tục xử lý sau phối hợp" : "Trưởng phòng yêu cầu tiếp tục xử lý"),
            )}
            className="action-primary"
          >
            <RotateCcw className="w-4 h-4" /> {laNguoiXuLy ? "Tiếp tục xử lý" : "Yêu cầu tiếp tục xử lý"}
          </button>
        </>
      );
    }

    if (laNguoiXuLy && doc.current_status === "DANG_XU_LY") {
      return (
        <>
        <button
          onClick={() => {
            if (!note.trim()) {
              baoLoi("Vui lòng nhập kết quả xử lý trước khi gửi.");
              return;
            }
            void (async () => {
              // TẢI TỆP LÊN TRƯỚC, rồi mới đổi trạng thái.
              //
              // Đổi trạng thái trước thì hồ sơ đã sang Trưởng phòng trong khi tệp
              // còn chưa lên tới nơi — người duyệt mở ra không thấy gì và không có
              // cách nào biết là còn phải đợi. Tệp hỏng thì dừng lại, báo rõ, và
              // GIỮ NGUYÊN trạng thái để chuyên viên thử lại.
              if (tepKetQua) {
                setLoiTepKetQua("");
                try {
                  await uploadDocumentFile("inbound", incomingDoc!.id, tepKetQua);
                } catch (cause) {
                  setLoiTepKetQua(
                    `Không tải được tệp "${tepKetQua.name}" lên máy chủ: `
                    + `${cause instanceof Error ? cause.message : "lỗi không xác định"}. `
                    + "Kết quả CHƯA được gửi — vui lòng thử lại.",
                  );
                  return;
                }
              }
              // Trưởng phòng tự xử lý thì không có ai ở cấp phòng duyệt cho mình:
              // kết quả trình thẳng Lãnh đạo (List bug P2 #5).
              const tuXuLy = user.role === "tp";
              await updateIncoming(
                tuXuLy ? "CHO_DUYET_LD" : "CHO_DUYET_KET_QUA",
                user.name,
                (tuXuLy ? "Trưởng phòng tự xử lý, trình Lãnh đạo duyệt kết quả" : "Chuyên viên đã gửi kết quả xử lý")
                  + (tepKetQua ? ` · đính kèm "${tepKetQua.name}"` : ""),
                { specialistResult: note.trim() },
              );
              setTepKetQua(null);
            })();
          }}
          disabled={chanNutChinh} title={chanNutChinh ? lyDoChan : undefined} className="action-primary bg-orange-600 hover:bg-orange-700 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <Send className="w-4 h-4" /> {user.role === "tp" ? "Trình Lãnh đạo duyệt kết quả" : "Gửi kết quả Trưởng phòng"}
        </button>
        {/* Chờ phối hợp: hồ sơ tạm dừng vì phải chờ đơn vị khác (List bug P2 #8).
            Lý do lấy từ ô kết quả và là bắt buộc — máy chủ cũng chặn nếu trống. */}
        <button
          type="button"
          onClick={() => {
            if (!note.trim()) {
              baoLoi("Ghi lý do chờ phối hợp vào ô Kết quả xử lý rồi bấm lại.");
              return;
            }
            void updateIncoming("CHO_PHOI_HOP", user.name, note.trim());
          }}
          className="action-secondary border-violet-200 text-violet-700 hover:bg-violet-50"
        >
          <Building2 className="w-4 h-4" /> Chuyển Chờ phối hợp
        </button>
        <p className="text-[11px] leading-relaxed text-gray-500">
          Chờ phối hợp: hồ sơ tạm dừng chờ đơn vị khác; lý do ghi ở ô trên và được báo cho Trưởng phòng.
        </p>
        </>
      );
    }

    if (user.role === "ld" && doc.current_status === "CHO_DUYET_LD") {
      return (
        <>
          <button
            onClick={() => void pheDuyetVaKy()}
            disabled={dangKyPheDuyet}
            className="action-primary bg-green-600 hover:bg-green-700 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <PenTool className="w-4 h-4" /> {dangKyPheDuyet ? "Đang ký số…" : "Phê duyệt & ký số"}
          </button>
          <p className="text-[11px] leading-relaxed text-gray-500">
            Quyết định phê duyệt được ký bằng chứng thư của bạn; máy chủ xác minh chữ ký trước khi ghi sổ.
            Ý kiến trong ô trên đi cùng chữ ký.
          </p>
          <button
            onClick={() =>
              updateIncoming(
                "DANG_XU_LY",
                "Lãnh đạo đơn vị",
                note || "Trả lại Chuyên viên chỉnh sửa kết quả",
                { ldNote: note || undefined },
              )
            }
            className="action-secondary border-red-200 text-red-600 hover:bg-red-50"
          >
            <RotateCcw className="w-4 h-4" /> Trả lại chỉnh sửa
          </button>
        </>
      );
    }

    // Không có việc của mình thì nói RÕ hồ sơ đang ở tay ai. "Không có thao tác" là
    // câu khiến Lãnh đạo mở công văn còn chờ ghi sổ cấp 2 rồi đi tìm chỗ ký.
    if (TRANG_THAI_DA_XONG.has(doc.current_status)) {
      return <p className="text-xs text-gray-500">Công văn đã kết thúc xử lý ({INBOUND_STATUS_LABELS[doc.current_status].toLowerCase()}).</p>;
    }
    return (
      <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs leading-relaxed text-blue-900">
        <p>Đang ở bước: <strong>{BUOC_TIEP_THEO_DEN[doc.current_status]}</strong>.</p>
        {user.role === "ld" && (
          <p className="mt-1">
            Lãnh đạo phê duyệt và ký số sau khi Trưởng phòng duyệt kết quả và bấm "Trình Lãnh đạo";
            tới lúc đó nút "Phê duyệt &amp; ký số" sẽ hiện ở đây.
          </p>
        )}
      </div>
    );
  };

  const renderOutgoingActions = () => {
    const doc = outgoingDoc!;

    if (
      (user.role === "ld" || user.role === "tp") &&
      canUserSignDocument(doc, user)
    ) {
      return (
        <button
          onClick={() => navigate(`/${user.role}/sign`, { state: { docId: doc.id, refNo: doc.refNo, title: doc.title } })}
          className="action-primary"
        >
          <PenTool className="w-4 h-4" /> Mở quy trình ký số
        </button>
      );
    }

    if (user.role === "vtdv") {
      if (doc.current_status === "DA_KY_SO" || doc.current_status === "CHO_PHAT_HANH_GIAY") {
        return (
          <button
            onClick={() => {
              if (!outgoingBookNo.trim()) {
                baoLoi("Vui lòng cấp số văn bản trước khi ghi sổ và phát hành.");
                return;
              }
              if (!signedOriginalChecked) {
                baoLoi(
                  doc.current_status === "DA_KY_SO"
                    ? "Vui lòng kiểm tra chữ ký số của người ký trước khi phát hành."
                    : "Vui lòng xác nhận đã nhận bản ký tay, đóng dấu và scan lưu chiểu.",
                );
                return;
              }
              if (doc.current_status === "DA_KY_SO" && !electronicSealReady) {
                baoLoi("Vui lòng xác nhận bước đóng dấu điện tử trước khi phát hành.");
                return;
              }
              updateOutgoing(
                "DA_PHAT_HANH",
                "Văn thư đơn vị",
                note || (
                  doc.current_status === "DA_KY_SO"
                    ? `Cấp số ${outgoingBookNo} · Đóng dấu điện tử · Ghi sổ cấp 1 · Phát hành`
                    : `Cấp số ${outgoingBookNo} · Kiểm tra bản ký tay/đóng dấu · Ghi sổ cấp 1 · Phát hành`
                ),
                {
                  bookEntryNo: outgoingBookNo.trim(),
                  issueDate: new Date().toLocaleDateString("vi-VN"),
                  digitalSignatureVerified: doc.current_status === "DA_KY_SO" ? true : undefined,
                  electronicSealApplied: doc.current_status === "DA_KY_SO" ? true : undefined,
                  paperOriginalVerified: doc.current_status === "CHO_PHAT_HANH_GIAY" ? true : undefined,
                },
              );
            }}
            disabled={chanNutChinh} title={chanNutChinh ? lyDoChan : undefined} className="action-primary bg-teal-600 hover:bg-teal-700 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <FileCheck2 className="w-4 h-4" /> Cấp số, ghi sổ & Phát hành
          </button>
        );
      }
      if (doc.current_status === "DA_PHAT_HANH") {
        return (
          <button
            onClick={() => updateOutgoing("DA_GUI", "Văn thư đơn vị", note || `Đã gửi đến ${doc.recipient}`)}
            className="action-primary"
          >
            <Send className="w-4 h-4" /> Gửi văn bản
          </button>
        );
      }
      if (doc.current_status === "DA_GUI") {
        return (
          <button
            onClick={() => updateOutgoing("LUU_TRU", "Văn thư đơn vị", note || "Đã lưu trữ văn bản")}
            className="action-secondary"
          >
            <Archive className="w-4 h-4" /> Lưu trữ
          </button>
        );
      }
    }

    if (user.role === "tp" && doc.current_status === "CHO_DUYET_PHONG") {
      return (
        <>
          <button
            onClick={() =>
              updateOutgoing(
                "CHO_DUYET_DON_VI",
                "Trưởng phòng",
                note || "Đã duyệt cấp phòng, trình Lãnh đạo đơn vị",
                { tpNote: note || undefined },
              )
            }
            className="action-primary bg-green-600 hover:bg-green-700"
          >
            <CheckCircle2 className="w-4 h-4" /> Duyệt & Trình lãnh đạo
          </button>
          <button
            onClick={() => updateOutgoing("DU_THAO", "Trưởng phòng", note || "Trả lại chỉnh sửa", { tpNote: note || undefined })}
            className="action-secondary border-red-200 text-red-600 hover:bg-red-50"
          >
            <RotateCcw className="w-4 h-4" /> Trả lại chỉnh sửa
          </button>
        </>
      );
    }

    if (user.role === "ld" && doc.current_status === "CHO_DUYET_DON_VI") {
      return (
        <>
          <button
            onClick={() => assignElectronicSigner("ld")}
            className="action-primary"
          >
            <PenTool className="w-4 h-4" /> Duyệt & Tự ký số
          </button>
          <button
            onClick={() => assignElectronicSigner("tp")}
            disabled={!delegateCandidate}
            title={delegateCandidate ? undefined : "Chưa có Trưởng phòng của phòng soạn thảo trong danh bạ"}
            className="action-secondary border-indigo-200 text-indigo-700 hover:bg-indigo-50 disabled:border-gray-200 disabled:text-gray-400"
          >
            <UserPlus className="w-4 h-4" /> Ủy quyền {delegateCandidate?.name || "Trưởng phòng"} ký số
          </button>
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-700">
            Ủy quyền chỉ áp dụng cho văn bản này, đúng Trưởng phòng của đơn vị soạn thảo và được lưu trong lịch sử xử lý.
          </p>
          <button
            onClick={() =>
              updateOutgoing(
                "CHO_PHAT_HANH_GIAY",
                "Lãnh đạo đơn vị",
                note || "Phê duyệt, phát hành bản giấy",
                { ldNote: note || undefined, signMethod: "paper" },
              )
            }
            className="action-primary bg-teal-600 hover:bg-teal-700"
          >
            <Send className="w-4 h-4" /> Duyệt → Phát hành giấy
          </button>
          <button
            onClick={() => updateOutgoing("DU_THAO", "Lãnh đạo đơn vị", note || "Trả lại chỉnh sửa", { ldNote: note || undefined })}
            className="action-secondary border-red-200 text-red-600 hover:bg-red-50"
          >
            <RotateCcw className="w-4 h-4" /> Trả lại chỉnh sửa
          </button>
        </>
      );
    }

    if (TRANG_THAI_DA_XONG.has(doc.current_status)) {
      return <p className="text-xs text-gray-500">Văn bản đã kết thúc xử lý ({OUTBOUND_STATUS_LABELS[doc.current_status].toLowerCase()}).</p>;
    }
    return (
      <p className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs leading-relaxed text-blue-900">
        Đang ở bước: <strong>{BUOC_TIEP_THEO_DI[doc.current_status]}</strong>.
      </p>
    );
  };

  const showDepartmentField =
    isIncoming &&
    user.role === "vtdv" &&
    ["DA_OCR", "CHO_NHAP_CHI_TIET"].includes(incomingDoc!.current_status);
  const showStaffField =
    isIncoming &&
    user.role === "tp" &&
    incomingDoc!.current_status === "CHO_PHAN_CONG";
  /**
   * Người đang cầm hồ sơ: chuyên viên được giao, HOẶC trưởng phòng đã tự nhận xử lý
   * (List bug P2 #5). Mọi thao tác của "người xử lý" — nhận, gửi kết quả, chờ phối
   * hợp, tiếp tục — xét theo tên người được giao, không theo vai trò.
   */
  const laNguoiXuLy = isIncoming
    && (user.role === "cv" || user.role === "tp")
    && Boolean(incomingDoc!.assignedStaff)
    && incomingDoc!.assignedStaff === user.name;
  /** Lý do của lần chuyển Chờ phối hợp gần nhất — nằm ở ghi chú bước workflow. */
  const lyDoPhoiHop = isIncoming && incomingDoc!.current_status === "CHO_PHOI_HOP"
    ? [...incomingDoc!.workflow].reverse().find((b) => b.status === "CHO_PHOI_HOP")?.note || ""
    : "";

  /**
   * Việc còn thiếu trước khi bấm nút chính ở trạng thái hiện tại — tính TRƯỚC khi
   * bấm, để khóa nút và nói rõ ngay trên nút, thay vì để bấm rồi mới báo (và báo xong
   * ba giây thì mất). Cùng một cách với màn tiếp nhận.
   */
  const conThieu: string[] = (() => {
    if (!isIncoming) {
      const o = outgoingDoc!;
      if (user.role === "vtdv" && ["DA_KY_SO", "CHO_PHAT_HANH_GIAY"].includes(o.current_status)) {
        return [
          !outgoingBookNo.trim() && "Số văn bản / Số sổ đi",
          !signedOriginalChecked && (o.current_status === "DA_KY_SO"
            ? "xác nhận đã kiểm tra chữ ký số"
            : "xác nhận đã nhận bản ký tay, đóng dấu"),
          o.current_status === "DA_KY_SO" && !electronicSealReady && "xác nhận sẵn sàng đóng dấu điện tử",
        ].filter(Boolean) as string[];
      }
      return [];
    }
    const d = incomingDoc!;
    if (user.role === "vtdv" && d.current_status === "DA_OCR") {
      return [!bookNo.trim() && "Số sổ cấp 1", !department && "Phòng ban chủ trì"].filter(Boolean) as string[];
    }
    if (user.role === "vtpb" && d.current_status === "DA_CHUYEN_XU_LY") {
      return [!deptBookNo.trim() && "Số sổ cấp 2"].filter(Boolean) as string[];
    }
    if (user.role === "tp" && d.current_status === "CHO_PHAN_CONG") {
      return [!staff && "Cán bộ xử lý", !deadline && "Hạn xử lý"].filter(Boolean) as string[];
    }
    if (laNguoiXuLy && d.current_status === "DANG_XU_LY") {
      return [!note.trim() && "Kết quả xử lý"].filter(Boolean) as string[];
    }
    return [];
  })();
  /**
   * Hạn xử lý trong quá khứ bị chặn ngay ở đây và ở máy chủ. Ô ngày vốn không có
   * `min` nên Trưởng phòng chọn được hạn đã qua, và hồ sơ ra đời đã quá hạn từ lúc
   * giao. So chuỗi yyyy-mm-dd của ô ngày là đủ; hạn cũ dạng dd/mm/yyyy của hồ sơ
   * đã giao thì không rơi vào đây (ô chỉ hiện ở bước phân công).
   *
   * Năm phải đúng bốn chữ số. Ô ngày của Chrome nhận tới sáu chữ số năm nếu không có
   * `max`; giá trị "27777-03-03" từng lọt qua phép so (vốn chỉ khớp năm bốn chữ số)
   * mà không báo gì, để rồi máy chủ từ chối ở bước lưu.
   */
  let hanQuaKhu = "";
  if (showStaffField && deadline && !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
    hanQuaKhu = "Hạn xử lý không hợp lệ — năm phải có đúng bốn chữ số.";
  } else if (showStaffField && deadline && deadline < homNayISO()) {
    hanQuaKhu = `Hạn xử lý ${formatDeadlineForStorage(deadline)} đã qua — hạn phải từ hôm nay trở đi.`;
  }
  const chanNutChinh = conThieu.length > 0 || Boolean(hanQuaKhu);
  /**
   * Vai trò này có thao tác nào ở trạng thái hiện tại không — phải KHỚP với các
   * nhánh trong renderIncomingActions / renderOutgoingActions. Không có thao tác thì
   * không bày ô nhập: chuyên viên đã gửi kết quả vẫn thấy ô "Kết quả xử lý *" mở để
   * gõ, tưởng mình còn sửa được dù hồ sơ đã sang Trưởng phòng (List bug P2 #22).
   */
  const coThaoTac = (() => {
    if (isIncoming) {
      const d = incomingDoc!;
      const st = d.current_status;
      switch (user.role) {
        case "vtdv": return st === "CHO_NHAP_CHI_TIET" || st === "DA_OCR";
        case "vtpb": return st === "DA_CHUYEN_XU_LY";
        case "tp": return st === "CHO_PHAN_CONG" || st === "CHO_DUYET_KET_QUA" || st === "CHO_PHOI_HOP"
          || (laNguoiXuLy && (st === "DA_GIAO" || st === "DANG_XU_LY"));
        case "cv": return laNguoiXuLy && (st === "DA_GIAO" || st === "DANG_XU_LY" || st === "CHO_PHOI_HOP");
        case "ld": return st === "CHO_DUYET_LD";
        default: return false;
      }
    }
    const o = outgoingDoc!;
    const st = o.current_status;
    if ((user.role === "ld" || user.role === "tp") && canUserSignDocument(o, user)) return true;
    if (user.role === "vtdv") return ["DA_KY_SO", "CHO_PHAT_HANH_GIAY", "DA_PHAT_HANH", "DA_GUI"].includes(st);
    if (user.role === "tp") return st === "CHO_DUYET_PHONG";
    if (user.role === "ld") return st === "CHO_DUYET_DON_VI";
    return false;
  })();
  const lyDoChan = [conThieu.length > 0 ? `Còn thiếu: ${conThieu.join(", ")}` : "", hanQuaKhu].filter(Boolean).join(" · ");

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="min-h-full">
      <div className="document-reader-header sticky top-0 z-10 bg-white border-b border-gray-200 px-4 sm:px-6 py-3">
        <div className="max-w-[1500px] mx-auto flex flex-wrap items-center gap-3">
          <button onClick={() => navigate(-1)} className="p-2 rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50" title="Quay lại">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-gray-900 truncate">{title}</h1>
              <span className={`hidden sm:inline-flex text-xs px-2.5 py-1 rounded-full font-medium ${statusClass}`}>{statusLabel}</span>
            </div>
            <p className="text-xs text-gray-500 mt-0.5 font-mono">{refNo} · {date}</p>
          </div>
          {/* Dùng đúng hộp thoại in của trình duyệt như trang công văn đã phát hành:
              trước đây nút này không có onClick nên văn thư bấm mà không có gì xảy ra */}
          <button
            type="button"
            onClick={() => window.print()}
            className="hidden sm:flex items-center gap-1.5 px-3 py-2 border border-gray-200 rounded-xl text-xs text-gray-600 hover:bg-gray-50"
          >
            <Printer className="w-3.5 h-3.5" /> In
          </button>
          <button
            type="button"
            disabled={pdfBusy}
            onClick={downloadOfficialPdf}
            className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" /> {pdfBusy ? "Đang tạo PDF..." : "Tải PDF"}
          </button>
        </div>
      </div>

      <div className="max-w-[1500px] mx-auto p-4 sm:p-6">
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
          <div className="min-w-0">
            <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-1">
                {[
                  { id: "document", label: "Toàn văn", icon: FileText },
                  // Ảnh gốc tách thành tab riêng: toàn văn nhận dạng mới là thứ
                  // tra cứu được, còn ảnh để đối chiếu khi chữ nào đó ngờ ngợ
                  ...(isIncoming ? [{ id: "scan", label: "Ảnh gốc", icon: Eye }] : []),
                  { id: "history", label: "Lịch sử xử lý", icon: Clock3 },
                  ...(isIncoming ? [{ id: "ocr", label: "Dữ liệu OCR", icon: Bot }] : []),
                ].map(({ id: tabId, label, icon: Icon }) => (
                  <button
                    key={tabId}
                    onClick={() => setTab(tabId as typeof tab)}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium ${
                      tab === tabId ? "bg-blue-50 text-blue-700" : "text-gray-500 hover:bg-gray-50"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {label}
                  </button>
                ))}
              </div>

              {/* `document-print-area`: khi bấm "In", quy tắc @media print chỉ giữ
                  lại khối này — trước đây không có quy tắc in nào nên máy in ra ảnh
                  chụp cả giao diện. */}
              <div className="document-print-area bg-gray-100 p-3 sm:p-6 min-h-[720px] overflow-x-auto">
                {tab === "document" && incomingDoc && (
                  <div className="mx-auto max-w-[760px] rounded-xl border border-gray-200 bg-white p-6 sm:p-9">
                    <div className="mb-5 flex flex-wrap items-center gap-1.5 border-b border-gray-200 pb-2 text-xs">
                      <div className={`h-2 w-2 rounded-full ${incomingDoc.ocrConfidence !== undefined ? "bg-green-500" : "bg-gray-300"}`} />
                      <span className={`font-semibold ${incomingDoc.ocrConfidence !== undefined ? "text-green-700" : "text-gray-500"}`}>
                        {incomingDoc.ocrConfidence !== undefined
                          ? `Toàn văn nhận dạng · độ tin cậy ${incomingDoc.ocrConfidence}%`
                          : "Hồ sơ chưa chạy OCR"}
                      </span>
                    </div>
                    {incomingDoc.contentText ? (
                      <RecognisedCongVan
                        text={incomingDoc.contentText}
                        khoi={incomingDoc.contentLayout}
                        daSuaTay={Boolean(incomingDoc.contentTextRaw)}
                      />
                    ) : (
                      <p className="text-sm italic text-gray-400">
                        Hồ sơ chưa có toàn văn nhận dạng. Chạy OCR ở thanh công cụ phía trên,
                        hoặc mở tab "Ảnh gốc" để đọc trực tiếp bản scan.
                      </p>
                    )}
                  </div>
                )}
                {tab === "scan" && incomingDoc && (
                  scanUrl ? (
                    /\.pdf$/i.test(incomingDoc.fileName || "")
                      ? <iframe src={scanUrl} title={`Ảnh gốc ${incomingDoc.fileName}`} className="h-[720px] w-full rounded-xl border border-gray-200 bg-white" />
                      : <img src={scanUrl} alt={`Ảnh gốc ${incomingDoc.fileName}`} className="mx-auto block h-auto max-w-full rounded-xl border border-gray-200 bg-white" />
                  ) : (
                    <p className="py-16 text-center text-sm italic text-gray-400">
                      Hồ sơ này không còn tệp gốc trên máy chủ.
                    </p>
                  )
                )}
                {tab === "document" && !incomingDoc && (
                  <DocumentPaper
                    refNo={refNo}
                    title={title}
                    issuer={issuer}
                    date={date}
                    type={type}
                    summary={summary}
                    recipient={outgoingDoc?.recipient}
                    content={outgoingDoc?.content}
                    signatureLabel={
                      outgoingDoc && ["DA_KY_SO", "DA_PHAT_HANH", "DA_GUI", "LUU_TRU"].includes(outgoingDoc.current_status)
                        ? outgoingDoc.signMethod === "paper" ? "Đã ký và đóng dấu" : "Đã ký số"
                        : undefined
                    }
                    signer={outgoingDoc?.signer}
                    signatureHeading={
                      outgoingDoc
                        ? outgoingDoc.signingAuthority === "delegated" || outgoingDoc.assignedSignerRole === "tp"
                          ? ["TUQ. GIÁM ĐỐC", (outgoingDoc?.signingDelegation?.delegatedToPosition || "TRƯỞNG PHÒNG").toUpperCase()]
                          : ["GIÁM ĐỐC"]
                        : undefined
                    }
                  />
                )}
                {tab === "history" && (
                  <div className="bg-white border border-gray-200 rounded-2xl p-6 max-w-2xl mx-auto">
                    <h2 className="font-bold text-gray-900 mb-5">Lịch sử xử lý công văn</h2>
                    <Timeline workflow={document.workflow} direction={isIncoming ? "incoming" : "outgoing"} />
                  </div>
                )}
                {tab === "ocr" && incomingDoc && (
                  <div className="bg-white border border-gray-200 rounded-2xl p-6 max-w-2xl mx-auto">
                    <div className="flex items-center gap-3 mb-5">
                      <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center">
                        <Bot className="w-5 h-5 text-purple-600" />
                      </div>
                      <div>
                        <h2 className="font-bold text-gray-900">Kết quả OCR AI</h2>
                        <p className="text-xs text-gray-500">Dữ liệu được phép xem theo quyền {user.position}</p>
                      </div>
                    </div>
                    {incomingDoc.ocrConfidence ? (
                      <div className="space-y-3">
                        <div className="bg-green-50 border border-green-100 rounded-xl p-3 text-sm text-green-700">
                          Đã nhận dạng với độ chính xác {incomingDoc.ocrConfidence}%
                        </div>
                        {Object.entries(incomingDoc.ocrFields || {}).map(([label, value]) => (
                          <div key={label} className="grid grid-cols-[140px_1fr] gap-3 border-b border-gray-100 py-3 text-sm">
                            <span className="text-gray-500">{label}</span>
                            <span className="font-medium text-gray-800">{value}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-gray-500">Công văn chưa có dữ liệu OCR.</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <aside className="space-y-4 xl:sticky xl:top-20">
            {message && (
              <div className={`rounded-xl border px-4 py-3 text-xs ${message.startsWith("Vui lòng") ? "bg-amber-50 border-amber-200 text-amber-700" : "bg-green-50 border-green-200 text-green-700"}`}>
                {message}
              </div>
            )}

            <div className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="font-bold text-gray-900 text-sm mb-4">Thông tin công văn</h2>
              <div className="space-y-3 text-xs">
                <div className="flex gap-2">
                  <Building2 className="w-4 h-4 text-gray-400 shrink-0" />
                  <div><p className="text-gray-400">{isIncoming ? "Cơ quan gửi" : "Người soạn"}</p><p className="font-medium text-gray-800">{issuer}</p></div>
                </div>
                <div className="flex gap-2">
                  <CalendarDays className="w-4 h-4 text-gray-400 shrink-0" />
                  <div><p className="text-gray-400">Ngày ban hành</p><p className="font-medium text-gray-800">{date}</p></div>
                </div>
                {incomingDoc && (
                  <>
                    <div className="flex justify-between gap-3"><span className="text-gray-400">Độ khẩn</span><span className="font-medium text-gray-800">{PRIORITY_LABELS[incomingDoc.priority]}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-gray-400">Sổ cấp 1</span><span className="font-mono text-gray-800">{incomingDoc.bookEntryNo || "—"}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-gray-400">Sổ cấp 2</span><span className="font-mono text-gray-800">{incomingDoc.deptBookEntryNo || "—"}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-gray-400">Phòng xử lý</span><span className="font-medium text-gray-800 text-right">{incomingDoc.assignedDept || "—"}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-gray-400">Chuyên viên</span><span className="font-medium text-gray-800 text-right">{incomingDoc.assignedStaff || "—"}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-gray-400">Hạn xử lý</span><span className="font-medium text-gray-800 text-right">{incomingDoc.deadline || "—"}</span></div>
                    {lyDoPhoiHop && (
                      <div className="rounded-xl border border-violet-200 bg-violet-50 p-3 text-violet-800">
                        <p className="font-semibold">Đang chờ phối hợp</p>
                        <p className="mt-1 leading-relaxed">{lyDoPhoiHop}</p>
                      </div>
                    )}
                    {incomingDoc.intakeMode === "sealed_envelope" && (
                      <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-700">
                        Hồ sơ phong bì mật: chỉ lưu metadata ngoài bì, không lưu nội dung và không OCR.
                        {incomingDoc.envelopeNo && <div className="mt-1">Số phong bì: <span className="font-mono">{incomingDoc.envelopeNo}</span></div>}
                        {incomingDoc.sealStatus && (
                          <div className={incomingDoc.sealStatus === "RACH" ? "mt-1 font-semibold" : "mt-1"}>
                            Niêm phong: {NHAN_NIEM_PHONG[incomingDoc.sealStatus] || incomingDoc.sealStatus}
                          </div>
                        )}
                        {incomingDoc.deliveredBy && <div className="mt-1">Người giao: {incomingDoc.deliveredBy}</div>}
                      </div>
                    )}
                    {incomingDoc.isAddresseeOnly && (
                      <div className="rounded-xl border border-purple-200 bg-purple-50 p-3 text-purple-800">
                        Công văn <strong>đích danh</strong>
                        {incomingDoc.addresseeName ? ` gửi ${incomingDoc.addresseeName}` : ""} — chỉ người được ghi tên
                        mới đọc được nội dung và mở được tệp.
                        {incomingDoc.noiDungBiChe && (
                          <div className="mt-1">Bạn không phải người nhận nên nội dung và tệp gốc đã được ẩn.</div>
                        )}
                      </div>
                    )}
                    {/* Chuỗi bàn giao: ai giao cho ai, lúc nào, đã xác nhận chưa.
                        Với phong bì mật thì đây là thứ DUY NHẤT chứng minh nó tới
                        đúng người — nội dung không được quét nên không có gì khác
                        để đối chiếu. */}
                    <ChuoiBanGiao appId={incomingDoc.id} />
                    <ChuKyTrongTep appId={incomingDoc.id} />
                    <PhongXuLy appId={incomingDoc.id} onXong={taiLaiTuMayChu} />
                    <GiaHanXuLy doc={incomingDoc} onXong={taiLaiTuMayChu} />
                    <VanBanLienQuan appId={incomingDoc.id} />
                    <PhienBanDuThao appId={incomingDoc.id} />
                    <DuaVaoHoSo appId={incomingDoc.id} />
                    {incomingDoc.fileId && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const { url, checksumMatch } = await openStoredFile(incomingDoc.fileId!);
                            if (!checksumMatch) {
                              completeAction("Cảnh báo: checksum tệp trên máy chủ không khớp — bản gốc có thể đã bị thay đổi.");
                            }
                            window.open(url, "_blank", "noopener");
                          } catch {
                            completeAction("Không mở được tệp trên máy chủ.");
                          }
                        }}
                        className="block w-full min-w-0 overflow-hidden rounded-xl border border-blue-200 bg-blue-50 p-3 text-left font-medium text-blue-700 hover:bg-blue-100"
                      >
                        Mở bản gốc trên máy chủ
                        {/* Tên tệp máy ảnh/Zalo sinh ra dài 50-60 ký tự không có chỗ
                            ngắt; để nguyên trên một dòng là tràn ra ngoài thẻ. break-all
                            cho phép gãy ở bất kỳ ký tự nào thay vì chỉ ở khoảng trắng. */}
                        <span className="mt-0.5 block break-all font-mono text-xs font-semibold text-blue-800">
                          {incomingDoc.fileName}
                        </span>
                        <span className="mt-0.5 block text-[11px] font-normal text-blue-600">
                          Lưu trong hệ thống, kiểm tra toàn vẹn bằng SHA-256
                        </span>
                      </button>
                    )}
                    {!incomingDoc.fileId && incomingDoc.fileUrl && incomingDoc.fileName && (
                      <a href={incomingDoc.fileUrl} target="_blank" rel="noreferrer" className="block min-w-0 overflow-hidden rounded-xl border border-gray-200 bg-gray-50 p-3 font-medium text-gray-700 hover:bg-gray-100">
                        Mở tệp tạm trong phiên
                        <span className="mt-0.5 block break-all font-mono text-xs font-semibold text-gray-800">{incomingDoc.fileName}</span>
                      </a>
                    )}
                    {incomingDoc.specialistResult && (
                      <div className="pt-3 border-t border-gray-100">
                        <span className="text-gray-400">Kết quả Chuyên viên</span>
                        <p className="mt-1 text-gray-700 leading-relaxed">{incomingDoc.specialistResult}</p>
                      </div>
                    )}
                  </>
                )}
                {outgoingDoc && (
                  <>
                    <div className="flex justify-between gap-3"><span className="text-gray-400">Nơi nhận</span><span className="font-medium text-gray-800 text-right">{outgoingDoc.recipient}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-gray-400">Số sổ đi cấp 1</span><span className="font-mono text-gray-800">{outgoingDoc.bookEntryNo || "—"}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-gray-400">Hình thức</span><span className="font-medium text-gray-800">{outgoingDoc.signMethod === "paper" ? "Bản giấy" : outgoingDoc.signMethod === "electronic" ? "Ký số" : "Chưa chọn"}</span></div>
                    {outgoingDoc.assignedSignerId && (
                      <div className="flex justify-between gap-3"><span className="text-gray-400">Người ký dự kiến</span><span className="font-medium text-gray-800 text-right">{outgoingDoc.signer || "—"}</span></div>
                    )}
                    {outgoingDoc.signingAuthority && (
                      <div className="flex justify-between gap-3"><span className="text-gray-400">Thẩm quyền ký</span><span className="font-medium text-gray-800 text-right">{outgoingDoc.signingAuthority === "delegated" ? "Ủy quyền theo văn bản" : "Trực tiếp"}</span></div>
                    )}
                    {outgoingDoc.signingDelegation && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-700">
                        <p className="font-semibold">Ủy quyền: {outgoingDoc.signingDelegation.authorizationRef}</p>
                        <p className="mt-1 leading-relaxed">Người ủy quyền: {outgoingDoc.signingDelegation.delegatedByName}</p>
                        <p className="leading-relaxed">Phạm vi: duy nhất văn bản {outgoingDoc.refNo}</p>
                      </div>
                    )}
                    <TheoDoiNoiNhan
                      appId={outgoingDoc.id}
                      daPhatHanh={["DA_PHAT_HANH", "DA_GUI", "LUU_TRU"].includes(outgoingDoc.current_status)}
                    />
                    <ThuHoiCongVan doc={outgoingDoc} onXong={taiLaiTuMayChu} />
                    <ChuKyTrongTep appId={outgoingDoc.id} />
                    <VanBanLienQuan appId={outgoingDoc.id} />
                    <PhienBanDuThao appId={outgoingDoc.id} />
                    <DuaVaoHoSo appId={outgoingDoc.id} />
                  </>
                )}
              </div>
            </div>

            {outgoingDoc?.digitalSignature && (
              <SignatureVerificationCard document={outgoingDoc} verifierName={user.name} />
            )}
            {incomingDoc && <ChuKyPheDuyet appId={incomingDoc.id} lamMoi={lanKyPheDuyet} />}

            <div className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="font-bold text-gray-900 text-sm mb-4">Xử lý công văn</h2>
              {isIncoming && user.role === "cv" && !coThaoTac && incomingDoc!.specialistResult && (
                <p className="mb-3 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-xs leading-relaxed text-gray-600">
                  Kết quả đã gửi Trưởng phòng và không sửa được nữa. Cần bổ sung thì đợi Trưởng
                  phòng trả lại hồ sơ.
                </p>
              )}
              {coThaoTac && (
              <div className="space-y-3 mb-4">
                {isIncoming && user.role === "vtdv" && ["DA_OCR", "CHO_NHAP_CHI_TIET"].includes(incomingDoc!.current_status) && (
                  <NhanO chu="Số sổ cấp 1" batBuoc goiY="Số do sổ cấp; sửa được nếu sổ giấy đang ở số khác.">
                    <input value={bookNo} onChange={(event) => setBookNo(event.target.value)} aria-label="Số sổ cấp 1" placeholder="Đang xin số..." className="detail-input font-mono" />
                  </NhanO>
                )}
                {isIncoming && user.role === "vtpb" && incomingDoc!.current_status === "DA_CHUYEN_XU_LY" && (
                  <NhanO chu="Số sổ cấp 2 (sổ phòng ban)" batBuoc goiY="Số do sổ cấp; sửa được nếu sổ giấy của phòng đang ở số khác.">
                    <input value={deptBookNo} onChange={(event) => setDeptBookNo(event.target.value)} aria-label="Số sổ cấp 2" placeholder="Đang xin số..." className="detail-input font-mono" />
                  </NhanO>
                )}
                {!isIncoming && user.role === "vtdv" && ["DA_KY_SO", "CHO_PHAT_HANH_GIAY"].includes(outgoingDoc!.current_status) && (
                  <>
                    <NhanO chu="Số văn bản / Số sổ đi" batBuoc>
                      <input value={outgoingBookNo} onChange={(event) => setOutgoingBookNo(event.target.value)} aria-label="Số văn bản / Số sổ đi" placeholder="Đang xin số..." className="detail-input font-mono" />
                    </NhanO>
                    <label className="flex items-start gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
                      <input
                        type="checkbox"
                        checked={signedOriginalChecked}
                        onChange={(event) => setSignedOriginalChecked(event.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        {outgoingDoc!.current_status === "DA_KY_SO"
                          ? "Đã kiểm tra đúng người ký, chứng thư và trạng thái chữ ký số."
                          : "Đã nhận bản ký tay, đóng dấu và scan bản cuối để lưu chiểu."}
                      </span>
                    </label>
                    {outgoingDoc!.current_status === "DA_KY_SO" && (
                      <label className="flex items-start gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
                        <input
                          type="checkbox"
                          checked={electronicSealReady}
                          onChange={(event) => setElectronicSealReady(event.target.checked)}
                          className="mt-0.5"
                        />
                        <span>Đã sẵn sàng đóng dấu điện tử của cơ quan trên bản phát hành cuối.</span>
                      </label>
                    )}
                  </>
                )}
                {showDepartmentField && (
                  <NhanO chu="Phòng ban chủ trì" batBuoc>
                    <OChon value={department} onChange={(event) => setDepartment(event.target.value)} className="detail-input">
                      <option value="">— Chọn phòng ban chủ trì —</option>
                      {directory.departments.map((item) => <option key={item.id}>{item.name}</option>)}
                    </OChon>
                  </NhanO>
                )}
                {showStaffField && (
                  <>
                    <NhanO
                      chu="Cán bộ xử lý"
                      batBuoc
                      goiY={assignableStaff.length === 0
                        ? `${incomingDoc!.assignedDept || "Phòng này"} chưa có tài khoản Chuyên viên đang hoạt động — chọn "Tôi tự xử lý", hoặc đề nghị quản trị viên tạo tài khoản.`
                        : "Chọn chuyên viên, hoặc tự xử lý nếu việc thuộc thẩm quyền Trưởng phòng."}
                    >
                      <OChon value={staff} onChange={(event) => setStaff(event.target.value)} className="detail-input">
                        <option value="">— Chọn cán bộ xử lý —</option>
                        <option value={user.name}>Tôi tự xử lý ({user.name})</option>
                        {assignableStaff.map((person) => <option key={person.id}>{person.name}</option>)}
                      </OChon>
                    </NhanO>
                    <NhanO chu="Hạn xử lý" batBuoc goiY="Từ hôm nay trở đi.">
                      {/* min: trình duyệt làm mờ các ngày đã qua ngay trong bảng chọn */}
                      <input
                        type="date"
                        value={deadline}
                        min={homNayISO()}
                        max={NGAY_LON_NHAT_O_DATE}
                        onChange={(event) => setDeadline(event.target.value)}
                        aria-label="Hạn xử lý"
                        aria-invalid={Boolean(hanQuaKhu)}
                        className={`detail-input ${hanQuaKhu ? "border-red-300" : ""}`}
                      />
                    </NhanO>
                  </>
                )}
                <NhanO chu={laNguoiXuLy ? "Kết quả xử lý" : "Ý kiến, ghi chú xử lý"} batBuoc={laNguoiXuLy && incomingDoc?.current_status === "DANG_XU_LY"}>
                  <textarea
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    rows={3}
                    placeholder={user.role === "cv" ? "Nhập kết quả xử lý để gửi Trưởng phòng..." : "Ý kiến, ghi chú xử lý..."}
                    className="detail-input resize-none"
                  />
                </NhanO>
                {/* Kết quả xử lý phần lớn là một văn bản đính kèm, không phải mấy dòng
                    ghi chú. Thiếu chỗ này thì chuyên viên phải gửi tệp qua kênh khác
                    và hồ sơ trong sổ không có gì để đối chiếu về sau. */}
                {laNguoiXuLy && incomingDoc!.current_status === "DANG_XU_LY" && (
                  <div className="rounded-xl border border-dashed border-gray-300 p-3">
                    <label className="block text-xs font-medium text-gray-700" htmlFor="tep-ket-qua">
                      Đính kèm tệp kết quả (không bắt buộc)
                      <input
                        id="tep-ket-qua"
                        type="file"
                        onChange={(event) => {
                          setTepKetQua(event.target.files?.[0] ?? null);
                          setLoiTepKetQua("");
                        }}
                        className="mt-1.5 block w-full text-xs text-gray-600 file:mr-2 file:rounded-lg file:border-0 file:bg-gray-100 file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-gray-700 hover:file:bg-gray-200"
                      />
                    </label>
                    {tepKetQua && (
                      <p className="mt-1.5 break-all text-[11px] text-gray-600">
                        {tepKetQua.name} · {Math.round(tepKetQua.size / 1024)} KB
                      </p>
                    )}
                    {loiTepKetQua && (
                      <p className="mt-1.5 rounded-lg bg-red-50 px-2 py-1.5 text-[11px] text-red-700">{loiTepKetQua}</p>
                    )}
                  </div>
                )}
              </div>
              )}
              {/* THÔNG BÁO PHẢI NẰM CẠNH NÚT VỪA BẤM.
                  Nó vốn chỉ hiện ở đầu cột phải, mà thẻ "Xử lý công văn" nằm cuối
                  một cột dài — bấm xong phải cuộn ngược lên mới biết máy chủ nói gì,
                  và phần lớn người dùng sẽ không cuộn. Giữ nguyên bản ở trên cho ai
                  đang nhìn lên đó, và thêm ngay đây cho ai vừa bấm. */}
              {message && (
                <div
                  className={`mb-3 rounded-xl border px-3 py-2.5 text-xs ${
                    message.startsWith("Vui lòng")
                      ? "bg-amber-50 border-amber-200 text-amber-700"
                      : "bg-green-50 border-green-200 text-green-700"}`}
                  role="status"
                >
                  {message}
                </div>
              )}
              {/* Thiếu gì thì NÓI TRƯỚC KHI BẤM, và ở lại cho tới khi hết thiếu —
                  không phải bấm rồi mới biết, biết rồi ba giây sau lại quên. */}
              {chanNutChinh && (
                <p className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-800" role="status">
                  {conThieu.length > 0 && <>Cần nhập <strong>{conThieu.join(", ")}</strong> trước khi tiếp tục.</>}
                  {conThieu.length > 0 && hanQuaKhu && " "}
                  {hanQuaKhu}
                </p>
              )}
              {loiThaoTac && (
                <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-relaxed text-red-700" role="alert">
                  {loiThaoTac}
                </p>
              )}
              <div className="space-y-2">
                {isIncoming ? renderIncomingActions() : renderOutgoingActions()}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </motion.div>
  );
}
