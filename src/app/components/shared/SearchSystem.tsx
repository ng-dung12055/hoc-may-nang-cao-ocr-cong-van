import { useEffect, useMemo, useState } from "react";
import { normalize } from "../../utils/assistant";
import { motion } from "motion/react";
import { useNavigate, useSearchParams } from "react-router";
import {
  ArrowRight,
  CalendarDays,
  ChevronsDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUp,
  Download,
  FileDown,
  FileText,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  CONFIDENTIALITY_LABELS,
  INBOUND_STATUS_LABELS,
  OUTBOUND_STATUS_LABELS,
  PRIORITY_LABELS,
  useDocuments,
} from "../../context/DocumentContext";
import { ROLE_LABELS, useRole } from "../../context/RoleContext";
import type { Confidentiality, InboundDoc, OutboundDoc } from "../../context/DocumentContext";
import type { UserRole } from "../../context/RoleContext";
import { isSameDepartment } from "../../utils/departmentIdentity";
import { moveTabFocusByArrowKey } from "../../utils/tabKeyboard";
import { nhanHan, quaHan } from "../../utils/hanXuLy";
import OChon from "./OChon";
import { NGAY_LON_NHAT_O_DATE } from "../../utils/ngayViet";

type Direction = "incoming" | "outgoing";
type Queue = "all" | "actionable" | "unregistered" | "registered" | "completed" | "chu-ky-can-soi" | "qua-han";

interface RegistryRow {
  id: string;
  direction: Direction;
  registryNo: string;
  levelOneNo: string;
  date: string;
  refNo: string;
  title: string;
  partner: string;
  type: string;
  department: string;
  priority: string;
  confidentiality: string;
  handler: string;
  signer: string;
  assignedSignerRole?: "tp" | "ld";
  assignedSignerId?: string;
  signingAuthority?: "direct" | "delegated";
  signingDelegationStatus?: "active" | "consumed" | "revoked";
  statusCode: string;
  status: string;
  note: string;
  levelOneRegistered: boolean;
  levelTwoRegistered: boolean;
  /** Nội dung vào sổ bằng đường nào — xem InboundDoc.processingMethod */
  processingMethod?: string;
  pagesDirectText?: number;
  pagesTotal?: number;
  intakeMode?: string;
  /** Kết quả xác minh chữ ký số của tệp đến — xem InboundDoc.padesStatus */
  padesStatus?: string;
  padesSigner?: string;
  padesNote?: string;
  isAddresseeOnly?: boolean;
  addresseeName?: string;
  /** Hạn xử lý, dạng dd/mm/yyyy — xem utils/hanXuLy.ts */
  deadline?: string;
  /** Bản đã phát hành bị thu hồi / đính chính / thay thế */
  recallStatus?: string;
  extensionStatus?: string;
}

/**
 * Nhãn cho bản đã phát hành bị thu hồi, đính chính hoặc thay thế.
 *
 * Phải hiện NGAY TRÊN SỔ. Một văn bản đã thu hồi mà trong sổ trông y hệt văn bản
 * còn hiệu lực là chỗ dễ dẫn tới việc trích dẫn nhầm một văn bản không còn giá trị.
 */
function nhanThuHoi(row: RegistryRow): { chu: string; lop: string; tiTip: string } | null {
  const nhan: Record<string, string> = {
    DA_THU_HOI: "ĐÃ THU HỒI",
    DA_DINH_CHINH: "Đã đính chính",
    DA_THAY_THE: "Đã thay thế",
  };
  if (!row.recallStatus || !nhan[row.recallStatus]) return null;
  return {
    chu: nhan[row.recallStatus],
    lop: "bg-red-100 text-red-800 border-red-300",
    tiTip: "Bản này không còn hiệu lực như đã phát hành — xem văn bản liên quan ở màn chi tiết.",
  };
}

/** Kết luận xác minh chữ ký nào là "có vấn đề", tức cần người soi lại. */
const KY_CO_VAN_DE = new Set(["DA_SUA", "KHONG_HOP_LE", "KHONG_XAC_MINH_DUOC"]);

/**
 * Nhãn tình trạng chữ ký số của tệp đến.
 *
 * Không có chữ ký thì KHÔNG hiện gì — phần lớn công văn giấy quét vào vốn không
 * ký số, gắn nhãn "không có chữ ký" cho tất cả chỉ làm sổ đầy nhãn vô nghĩa và
 * người đọc thôi để ý tới cột này.
 */
function nhanChuKy(row: RegistryRow): { chu: string; lop: string; tiTip: string } | null {
  switch (row.padesStatus) {
    case "TIN_CAY":
      return {
        chu: "Ký số ✓",
        lop: "bg-emerald-50 text-emerald-800 border-emerald-300",
        tiTip: `Tệp còn nguyên vẹn và chứng thư truy được tới CA gốc quốc gia${row.padesSigner ? ` · ${row.padesSigner}` : ""}. Chưa tra danh sách thu hồi.`,
      };
    case "NGUYEN_VEN":
      return {
        chu: "Ký số ~",
        lop: "bg-green-50 text-green-700 border-green-200",
        tiTip: `Tệp còn nguyên vẹn như lúc ký${row.padesSigner ? ` · ${row.padesSigner}` : ""}. Chưa đối chiếu được chuỗi tin cậy tới CA gốc.`,
      };
    case "DA_SUA":
      return { chu: "Đã bị sửa", lop: "bg-red-50 text-red-700 border-red-200", tiTip: `Nội dung tệp đã đổi sau khi ký. ${row.padesNote || ""}` };
    case "KHONG_HOP_LE":
      return { chu: "Ký số ✗", lop: "bg-red-50 text-red-700 border-red-200", tiTip: `Chữ ký không khớp chứng thư. ${row.padesNote || ""}` };
    case "KHONG_XAC_MINH_DUOC":
      return { chu: "Chưa xác minh", lop: "bg-amber-50 text-amber-700 border-amber-200", tiTip: `Không đủ dữ liệu để kết luận. ${row.padesNote || ""}` };
    default:
      return null;
  }
}

/**
 * Nhãn cho biết nội dung công văn vào sổ bằng đường nào.
 *
 * Cần ngay trên DANH SÁCH chứ không chỉ ở màn chi tiết: người hậu kiểm quét mắt cả
 * sổ để chọn hồ sơ cần soi, mà chỉ có hồ sơ đi qua OCR mới có khả năng sai chữ.
 * Không có nhãn thì phải mở từng hồ sơ mới biết, nên trên thực tế là không ai soi.
 *
 * Trả về null khi bản ghi chưa có dữ liệu này — công văn tiếp nhận trước khi có cột
 * processing_method thì để trống, không đoán bừa thành "OCR".
 */
function nhanPhuongPhap(row: RegistryRow): { chu: string; lop: string; tiTip: string } | null {
  // Đích danh đứng trước độ mật vì nó quyết định AI ĐƯỢC BÓC — thông tin cần nhất
  // khi nhìn một dòng trong sổ. Một công văn vừa mật vừa đích danh thì nhãn đích
  // danh nói được nhiều hơn.
  if (row.isAddresseeOnly) {
    return {
      chu: row.addresseeName ? `Đích danh · ${row.addresseeName}` : "Đích danh",
      lop: "bg-purple-50 text-purple-700 border-purple-200",
      tiTip: `Chỉ ${row.addresseeName || "người được ghi tên"} mới đọc được nội dung và mở được tệp.`,
    };
  }
  if (row.intakeMode === "sealed_envelope") {
    return { chu: "Phong bì mật", lop: "bg-rose-50 text-rose-700 border-rose-200", tiTip: "Giữ nguyên phong bì, không quét nội dung." };
  }
  switch (row.processingMethod) {
    case "DIRECT_TEXT":
      return { chu: "Lấy thẳng", lop: "bg-green-50 text-green-700 border-green-200", tiTip: "Chữ lấy thẳng từ lớp văn bản của tệp — đúng từng ký tự, không qua nhận dạng." };
    case "HYBRID":
      return {
        chu: row.pagesTotal ? `Lai ${row.pagesDirectText}/${row.pagesTotal}` : "Lai",
        lop: "bg-amber-50 text-amber-700 border-amber-200",
        tiTip: `${row.pagesDirectText}/${row.pagesTotal} trang lấy thẳng, phần còn lại do OCR nhận dạng nên có thể sai chữ.`,
      };
    case "OCR":
      return { chu: "OCR", lop: "bg-blue-50 text-blue-700 border-blue-200", tiTip: "Toàn bộ nội dung do máy nhận dạng từ ảnh — luôn có xác suất đọc trượt." };
    case "MANUAL":
      return { chu: "Nhập tay", lop: "bg-slate-100 text-slate-600 border-slate-200", tiTip: "Văn thư nhập tay, không qua nhận dạng tự động." };
    default:
      return null;
  }
}

interface RoleRegistryConfig {
  title: string;
  description: string;
  scope: string;
  incomingTab: string;
  outgoingTab: string;
  registryLabel: string;
  accent: string;
}

const ROLE_CONFIG: Record<UserRole, RoleRegistryConfig> = {
  admin: {
    title: "QUẢN LÝ & SỔ VĂN BẢN",
    description: "Một nơi theo dõi công văn đến, công văn đi và dữ liệu đăng ký toàn hệ thống",
    scope: "Toàn hệ thống",
    incomingTab: "Công văn đến",
    outgoingTab: "Công văn đi",
    registryLabel: "Số sổ",
    accent: "text-red-700 bg-red-50 border-red-200",
  },
  vtdv: {
    title: "QUẢN LÝ & SỔ VĂN BẢN CẤP 1",
    description: "Theo dõi xuyên suốt công văn đến, công văn đi và thực hiện nghiệp vụ cấp 1",
    scope: "Toàn đơn vị · Có quyền ghi sổ cấp 1",
    incomingTab: "Công văn đến",
    outgoingTab: "Công văn đi",
    registryLabel: "Số đến",
    accent: "text-green-700 bg-green-50 border-green-200",
  },
  vtpb: {
    title: "QUẢN LÝ & SỔ PHÒNG BAN · CẤP 2",
    description: "Theo dõi văn bản của phòng và sổ nghiệp vụ cấp 2 tham chiếu bản ghi cấp 1",
    scope: "Đúng phòng ban · Có quyền ghi sổ cấp 2",
    incomingTab: "Văn bản đến phòng",
    outgoingTab: "Văn bản đi của phòng",
    registryLabel: "Số sổ cấp 2",
    accent: "text-teal-700 bg-teal-50 border-teal-200",
  },
  tp: {
    title: "VĂN BẢN PHÒNG BAN",
    description: "Quản lý văn bản của phòng, chuyên viên được giao và tiến độ xử lý",
    scope: "Phạm vi phòng ban · Chỉ xem",
    incomingTab: "Văn bản đến phòng",
    outgoingTab: "Văn bản đi của phòng",
    registryLabel: "Số sổ",
    accent: "text-blue-700 bg-blue-50 border-blue-200",
  },
  ld: {
    title: "VĂN BẢN TOÀN ĐƠN VỊ",
    description: "Theo dõi tổng thể công văn đến, công văn đi và trạng thái phê duyệt",
    scope: "Toàn đơn vị · Chỉ xem",
    incomingTab: "Công văn đến",
    outgoingTab: "Công văn đi",
    registryLabel: "Số sổ",
    accent: "text-purple-700 bg-purple-50 border-purple-200",
  },
  cv: {
    title: "VĂN BẢN LIÊN QUAN ĐẾN TÔI",
    description: "Chỉ gồm văn bản được Trưởng phòng giao và văn bản do tôi soạn",
    scope: "Cá nhân · Không thực hiện ghi sổ",
    incomingTab: "Văn bản được giao",
    outgoingTab: "Văn bản tôi soạn",
    registryLabel: "Số sổ tham chiếu",
    accent: "text-orange-700 bg-orange-50 border-orange-200",
  },
};

const priorityClass: Record<string, string> = {
  khan: "bg-red-50 text-red-700 border-red-200",
  quan_trong: "bg-amber-50 text-amber-700 border-amber-200",
  thuong: "bg-gray-50 text-gray-600 border-gray-200",
};

const confidentialityClass: Record<string, string> = {
  thuong: "bg-blue-50 text-blue-700 border-blue-200",
  mat: "bg-rose-50 text-rose-700 border-rose-200",
  toi_mat: "bg-red-50 text-red-700 border-red-200",
  tuyet_mat: "bg-red-100 text-red-800 border-red-300",
};

function normalizeDate(value: string) {
  const parts = value.split("/");
  if (parts.length !== 3) return value;
  return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
}

function latestNote(document: InboundDoc | OutboundDoc) {
  return [...document.workflow].reverse().find(step => step.note)?.note || "—";
}

function isIncomingVisible(document: InboundDoc, role: UserRole, department: string, userName: string) {
  if (role === "admin" || role === "ld" || role === "vtdv") return true;
  if (role === "vtpb") return isSameDepartment(document.assignedDept, department);
  if (role === "tp") return isSameDepartment(document.assignedDept, department);
  return document.assignedStaff === userName;
}

function isOutgoingVisible(document: OutboundDoc, role: UserRole, department: string, userName: string) {
  if (role === "admin" || role === "ld" || role === "vtdv") return true;
  if (role === "vtpb" || role === "tp") return isSameDepartment(document.draftingDept, department);
  return document.author === userName;
}

function toInboundRow(document: InboundDoc, role: UserRole): RegistryRow {
  return {
    id: document.id,
    direction: "incoming",
    registryNo: role === "vtpb"
      ? document.deptBookEntryNo || "—"
      : role === "vtdv"
        ? document.bookEntryNo || "—"
        : document.deptBookEntryNo || document.bookEntryNo || "—",
    levelOneNo: document.bookEntryNo || "—",
    date: document.receivedDate || document.date,
    refNo: document.refNo,
    title: document.title,
    partner: document.from,
    type: document.type,
    department: document.assignedDept || "Chưa phân phòng",
    priority: document.priority,
    confidentiality: document.confidentiality || "thuong",
    handler: document.assignedStaff || "Chưa phân công",
    signer: "—",
    assignedSignerRole: undefined,
    assignedSignerId: undefined,
    signingAuthority: undefined,
    signingDelegationStatus: undefined,
    statusCode: document.current_status,
    status: INBOUND_STATUS_LABELS[document.current_status],
    note: latestNote(document),
    levelOneRegistered: Boolean(document.bookEntryNo),
    levelTwoRegistered: Boolean(document.deptBookEntryNo),
    processingMethod: document.processingMethod,
    pagesDirectText: document.pagesDirectText,
    pagesTotal: document.pagesTotal,
    intakeMode: document.intakeMode,
    padesStatus: document.padesStatus,
    padesSigner: document.padesSigner,
    padesNote: document.padesNote,
    isAddresseeOnly: document.isAddresseeOnly,
    addresseeName: document.addresseeName,
    deadline: document.deadline,
    extensionStatus: document.extensionStatus,
  };
}

function toOutgoingRow(document: OutboundDoc): RegistryRow {
  return {
    id: document.id,
    direction: "outgoing",
    registryNo: document.bookEntryNo || "—",
    levelOneNo: document.bookEntryNo || "—",
    date: document.issueDate || document.date,
    refNo: document.refNo,
    title: document.title,
    partner: document.recipient,
    type: document.type,
    department: document.draftingDept || "Chưa xác định",
    priority: document.priority || "thuong",
    confidentiality: document.confidentiality || "thuong",
    handler: document.author,
    signer: document.signer || "Chưa ký",
    assignedSignerRole: document.assignedSignerRole,
    assignedSignerId: document.assignedSignerId,
    signingAuthority: document.signingAuthority,
    signingDelegationStatus: document.signingDelegation?.status,
    recallStatus: document.recallStatus,
    statusCode: document.current_status,
    status: OUTBOUND_STATUS_LABELS[document.current_status],
    note: latestNote(document),
    levelOneRegistered: Boolean(document.bookEntryNo),
    levelTwoRegistered: false,
  };
}

const ACTIONABLE_STATUS: Record<UserRole, Record<Direction, Set<string>>> = {
  admin: { incoming: new Set(), outgoing: new Set() },
  vtdv: {
    incoming: new Set(["MOI_TIEP_NHAN", "CHO_NHAP_CHI_TIET", "CHO_OCR", "DA_OCR"]),
    outgoing: new Set(["DA_KY_SO", "CHO_PHAT_HANH_GIAY", "DA_PHAT_HANH", "DA_GUI"]),
  },
  vtpb: {
    incoming: new Set(["DA_CHUYEN_XU_LY"]),
    outgoing: new Set(),
  },
  tp: {
    incoming: new Set(["CHO_PHAN_CONG", "CHO_DUYET_KET_QUA"]),
    outgoing: new Set(["CHO_DUYET_PHONG", "CHO_KY_SO"]),
  },
  ld: {
    incoming: new Set(["CHO_DUYET_LD"]),
    outgoing: new Set(["CHO_DUYET_DON_VI", "CHO_KY_SO"]),
  },
  cv: {
    incoming: new Set(["DA_GIAO", "DANG_XU_LY", "CHO_PHOI_HOP"]),
    outgoing: new Set(["DU_THAO"]),
  },
};

const COMPLETED_STATUS: Record<Direction, Set<string>> = {
  incoming: new Set(["HOAN_TAT", "LUU_TRU"]),
  outgoing: new Set(["DA_GUI", "LUU_TRU"]),
};
const OUTGOING_REGISTRATION_STATUS = new Set(["DA_KY_SO", "CHO_PHAT_HANH_GIAY"]);

function isAwaitingRegistration(row: RegistryRow, role: UserRole) {
  if (role === "vtdv" && row.direction === "incoming") return !row.levelOneRegistered;
  if (role === "vtdv" && row.direction === "outgoing") {
    return !row.levelOneRegistered && OUTGOING_REGISTRATION_STATUS.has(row.statusCode);
  }
  return role === "vtpb" && row.direction === "incoming" && !row.levelTwoRegistered;
}

function isRegistered(row: RegistryRow, role: UserRole) {
  if (role === "vtpb" && row.direction === "incoming") return row.levelTwoRegistered;
  return row.levelOneRegistered;
}

function isAssignedSigningAction(row: RegistryRow, role: UserRole, userId?: string) {
  if (row.statusCode !== "CHO_KY_SO") return false;
  if (!userId || row.assignedSignerRole !== role || row.assignedSignerId !== userId) return false;
  if (role === "ld") return row.signingAuthority === "direct";
  if (role === "tp") {
    return row.signingAuthority === "delegated" && row.signingDelegationStatus === "active";
  }
  return false;
}

function matchesQueue(row: RegistryRow, role: UserRole, queue: Queue, userId?: string) {
  if (queue === "all") return true;
  if (queue === "actionable") {
    if (row.statusCode === "CHO_KY_SO" && !isAssignedSigningAction(row, role, userId)) return false;
    return ACTIONABLE_STATUS[role][row.direction].has(row.statusCode);
  }
  if (queue === "unregistered") return isAwaitingRegistration(row, role);
  if (queue === "registered") return isRegistered(row, role);
  // Hồ sơ có tệp ký số mà máy chủ KHÔNG kết luận được là nguyên vẹn. Gộp cả ba ca
  // "đã bị sửa", "chữ ký sai" và "chưa xác minh được" vào một hàng đợi: cả ba đều
  // cần người mở ra xem, chỉ khác nhau ở việc xem xong làm gì.
  if (queue === "chu-ky-can-soi") return KY_CO_VAN_DE.has(row.padesStatus || "");
  // Quá hạn xử lý mà hồ sơ chưa đóng. Luật nằm ở utils/hanXuLy.ts để bảng điều
  // khiển và sổ công văn không đếm ra hai con số khác nhau.
  if (queue === "qua-han") return quaHan({ deadline: row.deadline, current_status: row.statusCode });
  return COMPLETED_STATUS[row.direction].has(row.statusCode);
}

function getActionLabel(row: RegistryRow, role: UserRole, userId?: string) {
  if (role === "vtdv" && row.direction === "incoming") {
    if (row.statusCode === "MOI_TIEP_NHAN") return "Tiếp nhận";
    if (row.statusCode === "CHO_NHAP_CHI_TIET") return "Gửi OCR";
    if (row.statusCode === "CHO_OCR") return "Theo dõi OCR";
    if (row.statusCode === "DA_OCR") return "Ghi sổ cấp 1";
  }
  if (role === "vtdv" && row.direction === "outgoing") {
    if (row.statusCode === "DA_KY_SO" || row.statusCode === "CHO_PHAT_HANH_GIAY") return "Cấp số & phát hành";
    if (row.statusCode === "DA_PHAT_HANH") return "Gửi văn bản";
    if (row.statusCode === "DA_GUI") return "Lưu trữ";
  }
  if (role === "vtpb" && row.direction === "incoming" && row.statusCode === "DA_CHUYEN_XU_LY") return "Ghi sổ cấp 2";
  if (role === "tp") {
    if (row.statusCode === "CHO_PHAN_CONG") return "Phân công";
    if (row.statusCode === "CHO_DUYET_KET_QUA" || row.statusCode === "CHO_DUYET_PHONG") return "Duyệt";
    if (isAssignedSigningAction(row, role, userId)) return "Ký theo ủy quyền";
  }
  if (role === "ld" && (row.statusCode === "CHO_DUYET_LD" || row.statusCode === "CHO_DUYET_DON_VI")) return "Phê duyệt";
  if (role === "ld" && isAssignedSigningAction(row, role, userId)) return "Ký số";
  if (role === "cv" && row.direction === "incoming" && row.statusCode === "DA_GIAO") return "Nhận nhiệm vụ";
  if (role === "cv" && row.direction === "incoming" && row.statusCode === "CHO_PHOI_HOP") return "Tiếp tục xử lý";
  if (role === "cv" && row.direction === "incoming" && row.statusCode === "DANG_XU_LY") return "Cập nhật kết quả";
  if (role === "cv" && row.direction === "outgoing" && row.statusCode === "DU_THAO") return "Xem dự thảo";
  return "Xem chi tiết";
}

function unique(values: string[]) {
  return Array.from(new Set(values)).sort((a, b) => a.localeCompare(b, "vi"));
}

const QUEUE_LABELS: Record<Queue, string> = {
  all: "Tất cả",
  actionable: "Cần tôi xử lý",
  unregistered: "Chưa ghi sổ",
  registered: "Đã ghi sổ",
  completed: "Hoàn tất",
  "chu-ky-can-soi": "Chữ ký cần soi",
  "qua-han": "Quá hạn",
};

/** Mọi khoá hàng đợi hợp lệ, suy ra từ bảng nhãn nên không bao giờ lệch với kiểu. */
const QUEUE_KEYS = Object.keys(QUEUE_LABELS) as Queue[];

/**
 * Hàng đợi hợp lệ của một chiều công văn. Tách riêng để lúc đổi chiều còn biết
 * hàng đợi đang xem có tồn tại ở chiều mới không — "Chưa/Đã ghi sổ" chỉ có ở nơi
 * thật sự ghi sổ (Văn thư đơn vị, hoặc Văn thư phòng ban với công văn đến).
 */
function queueKeysFor(role: UserRole, direction: Direction): Queue[] {
  const canRegister = role === "vtdv" || (role === "vtpb" && direction === "incoming");
  const co: Queue[] = canRegister
    ? ["all", "actionable", "unregistered", "registered", "completed"]
    : ["all", "actionable", "completed"];
  // Hàng đợi chữ ký chỉ có nghĩa ở chiều ĐẾN: công văn đi do chính hệ thống ký,
  // đã kiểm ngay lúc ký nên không có gì để soi lại ở đây.
  if (direction === "incoming") co.push("chu-ky-can-soi", "qua-han");
  return co;
}

function escapeCsv(value: string | number) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

export default function SearchSystem() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useRole();
  const { inbound, outbound } = useDocuments();
  const role = user?.role || "cv";
  const config = ROLE_CONFIG[role];
  const isRegistryRole = role === "vtdv" || role === "vtpb";
  const queryFromUrl = searchParams.get("q") || "";
  const requestedDirection = searchParams.get("direction");
  const normalizedGlobalQuery = queryFromUrl.trim().toLocaleLowerCase("vi");
  const incomingGlobalMatch = normalizedGlobalQuery !== "" && inbound.some(document =>
    [document.refNo, document.title, document.from, document.bookEntryNo, document.assignedStaff]
      .some(value => value?.toLocaleLowerCase("vi").includes(normalizedGlobalQuery)),
  );
  const outgoingGlobalMatch = normalizedGlobalQuery !== "" && outbound.some(document =>
    [document.refNo, document.title, document.recipient, document.author, document.signer, document.bookEntryNo]
      .some(value => value?.toLocaleLowerCase("vi").includes(normalizedGlobalQuery)),
  );
  const direction: Direction = requestedDirection === "outgoing"
    ? "outgoing"
    : requestedDirection === "incoming"
      ? "incoming"
      : outgoingGlobalMatch && !incomingGlobalMatch
        ? "outgoing"
        : "incoming";
  const requestedQueue = searchParams.get("queue");
  // Danh sách hợp lệ lấy TỪ CHÍNH bảng nhãn, không chép tay lại.
  //
  // Trước đây chỗ này liệt kê năm giá trị bằng năm phép so sánh ===. Thêm một hàng
  // đợi mới vào kiểu `Queue` thì TypeScript vẫn xanh, chỉ có điều địa chỉ
  // ?queue=<mới> lặng lẽ rơi về hàng đợi mặc định — bấm vào thẻ trên dashboard ra
  // một danh sách trông vẫn hợp lý nhưng hoàn toàn không phải thứ vừa bấm.
  // Hàng đợi NGƯỜI DÙNG CHỌN — `null` nghĩa là địa chỉ không nói gì, để tự chọn.
  const queueDaChon: Queue | null = QUEUE_KEYS.includes(requestedQueue as Queue)
    ? (requestedQueue as Queue)
    : null;
  const [query, setQuery] = useState(queryFromUrl);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("Tất cả");
  const [typeFilter, setTypeFilter] = useState("Tất cả");
  const [priorityFilter, setPriorityFilter] = useState("Tất cả");
  const [confidentialityFilter, setConfidentialityFilter] = useState("Tất cả");
  const [statusFilter, setStatusFilter] = useState("Tất cả");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [toolbarCollapsed, setToolbarCollapsed] = useState(false);

  useEffect(() => {
    setQuery(queryFromUrl);
  }, [queryFromUrl]);

  const rows = useMemo(() => {
    if (!user) return [];
    if (direction === "incoming") {
      return inbound
        .filter(document => isIncomingVisible(document, role, user.dept, user.name))
        .map(document => toInboundRow(document, role));
    }
    return outbound
      .filter(document => isOutgoingVisible(document, role, user.dept, user.name))
      .map(toOutgoingRow);
  }, [direction, inbound, outbound, role, user]);

  const queueOptions = useMemo(
    () => queueKeysFor(role, direction).map(key => ({
      key,
      label: QUEUE_LABELS[key],
      count: rows.filter(row => matchesQueue(row, role, key, user?.id)).length,
    })),
    [direction, role, rows, user?.id],
  );

  /**
   * Hàng đợi mở sẵn khi địa chỉ không chỉ định — phải là hàng đợi CÓ DỮ LIỆU.
   *
   * Trước đây luôn mở "Cần tôi xử lý". Với văn thư vừa ghi sổ xong thì hàng đợi ấy
   * đúng bằng 0 (công văn đã chuyển đi, không còn việc gì của văn thư), nên trang
   * Quản lý & Sổ cấp 1 mở ra TRỐNG RỖNG kèm câu "Không có văn bản phù hợp — kiểm
   * tra phạm vi vai trò hoặc đặt lại bộ lọc". Người dùng vừa ghi sổ xong, thấy
   * trống, kết luận là ghi sổ hỏng — trong khi công văn nằm nguyên ở chip ngay bên
   * cạnh ("Đã ghi sổ 2"). Sổ trống là chuyện hệ trọng với văn thư, không được để
   * một lựa chọn mặc định của giao diện tạo ra ảo giác đó.
   *
   * Chỉ áp dụng khi địa chỉ KHÔNG nói gì. Người dùng tự bấm vào một hàng đợi rỗng
   * thì phải thấy đúng nó rỗng — im lặng nhảy sang chỗ khác còn khó hiểu hơn.
   */
  const queue: Queue = queueDaChon
    ?? (role === "admin"
      ? "all"
      : (queueOptions.find(o => o.key === "actionable")?.count ?? 0) > 0 ? "actionable" : "all");

  // Những hàng đợi KHÁC hàng đợi đang xem mà vẫn còn văn bản. Dùng để lúc bảng
  // trống còn chỉ được cho người dùng chỗ có dữ liệu, thay vì bỏ mặc họ đoán.
  const queueConDuLieu = queueOptions.filter(o => o.key !== queue && o.count > 0);

  const filterOptions = useMemo(() => ({
    departments: unique(rows.map(row => direction === "incoming" ? row.partner : row.department)),
    types: unique(rows.map(row => row.type)),
    statuses: unique(rows.map(row => row.status)),
  }), [direction, rows]);

  const filteredRows = useMemo(() => {
    // Bỏ dấu cả từ khóa lẫn dữ liệu: gõ "Cong van" phải ra được "Công văn".
    // Dùng lại đúng hàm chuẩn hóa của trợ lý tra cứu để hai nơi không lệch quy tắc.
    const normalizedQuery = normalize(query.trim());
    return rows.filter(row => {
      const searchable = [
        row.registryNo,
        row.levelOneNo,
        row.refNo,
        row.title,
        row.partner,
        row.department,
        row.handler,
        row.signer,
        row.note,
      ].join(" ");
      const searchableNormalized = normalize(searchable);
      const rowDate = normalizeDate(row.date);
      return (
        matchesQueue(row, role, queue, user?.id) &&
        (!normalizedQuery || searchableNormalized.includes(normalizedQuery)) &&
        (!dateFrom || rowDate >= dateFrom) &&
        (!dateTo || rowDate <= dateTo) &&
        (departmentFilter === "Tất cả" || (direction === "incoming" ? row.partner : row.department) === departmentFilter) &&
        (typeFilter === "Tất cả" || row.type === typeFilter) &&
        (priorityFilter === "Tất cả" || row.priority === priorityFilter) &&
        (confidentialityFilter === "Tất cả" || row.confidentiality === confidentialityFilter) &&
        (statusFilter === "Tất cả" || row.status === statusFilter)
      );
    });
  }, [
    confidentialityFilter,
    dateFrom,
    dateTo,
    departmentFilter,
    direction,
    priorityFilter,
    query,
    queue,
    role,
    rows,
    statusFilter,
    typeFilter,
    user?.id,
  ]);

  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const pageRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => {
    setPage(1);
  }, [
    confidentialityFilter,
    dateFrom,
    dateTo,
    departmentFilter,
    direction,
    priorityFilter,
    query,
    queue,
    statusFilter,
    typeFilter,
  ]);

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const clearFilters = () => {
    setQuery("");
    setDateFrom("");
    setDateTo("");
    setDepartmentFilter("Tất cả");
    setTypeFilter("Tất cả");
    setPriorityFilter("Tất cả");
    setConfidentialityFilter("Tất cả");
    setStatusFilter("Tất cả");
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("q");
    nextParams.delete("focus");
    setSearchParams(nextParams, { replace: true });
  };

  const updateWorkspaceParam = (key: "direction" | "queue", value: string) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set(key, value);
    if (key === "direction" && value !== direction) {
      // Chỉ ép hàng đợi khi hàng đợi đang xem không còn tồn tại ở chiều mới.
      // Trước đây lần nào đổi chiều cũng nhảy về "Cần tôi xử lý", nên văn thư
      // liếc sang chiều kia rồi quay lại là mất chỗ, mà không có dấu hiệu nào báo.
      // XÓA chứ không ép sang "Cần tôi xử lý": xóa đi thì phép tự chọn ở trên chạy
      // lại trên dữ liệu của CHIỀU MỚI và mở đúng một hàng đợi có văn bản. Ép cứng
      // là dựng lại đúng cái bẫy cũ — đổi chiều xong nhìn thấy bảng trống.
      if (!queueKeysFor(role, value as Direction).includes(queue)) {
        nextParams.delete("queue");
      }
      // Ngược lại, ba bộ lọc này lấy danh sách lựa chọn từ chính dữ liệu của chiều
      // đang xem. Giữ nguyên khi đổi chiều thì <OChon> không còn <option> nào khớp
      // nên hiện "Tất cả", trong khi state vẫn lọc theo giá trị cũ: bảng trống
      // rỗng mà người dùng không thể đoán ra vì sao. Độ khẩn, độ mật, khoảng ngày
      // và từ khóa có nghĩa như nhau ở cả hai chiều nên giữ lại.
      setDepartmentFilter("Tất cả");
      setTypeFilter("Tất cả");
      setStatusFilter("Tất cả");
    }
    // replace: mỗi lần bấm chip hàng đợi không đẩy thêm một mục vào lịch sử trình
    // duyệt, nếu không bấm 5 chip là phải nhấn Back 5 lần mới rời được trang.
    setSearchParams(nextParams, { replace: true });
  };

  const exportCsv = () => {
    const headers = direction === "incoming"
      ? ["STT", config.registryLabel, "Số cấp 1", "Ngày đến", "Số ký hiệu", "Trích yếu", "Nơi gửi", "Loại văn bản", "Độ khẩn", "Độ mật", "Người xử lý", "Trạng thái", "Ghi chú"]
      : ["STT", "Số sổ đi", "Ngày ban hành", "Số ký hiệu", "Trích yếu", "Nơi nhận", "Loại văn bản", "Phòng soạn", "Người ký", "Người soạn", "Trạng thái", "Ghi chú"];
    const body = filteredRows.map((row, index) => (
      direction === "incoming"
        ? [
          index + 1,
          row.registryNo,
          row.levelOneNo,
          row.date,
          row.refNo,
          row.title,
          row.partner,
          row.type,
          PRIORITY_LABELS[row.priority],
          CONFIDENTIALITY_LABELS[row.confidentiality as Confidentiality],
          row.handler,
          row.status,
          row.note,
        ]
        : [
          index + 1,
          row.registryNo,
          row.date,
          row.refNo,
          row.title,
          row.partner,
          row.type,
          row.department,
          row.signer,
          row.handler,
          row.status,
          row.note,
        ]
    ));
    const csv = "\uFEFF" + [headers, ...body].map(line => line.map(escapeCsv).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${direction === "incoming" ? "so-cong-van-den" : "so-cong-van-di"}-${role}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const openDocument = (row: RegistryRow) => {
    navigate(`/${role}/documents/${row.direction}/${row.id}`);
  };

  const startIndex = filteredRows.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(page * pageSize, filteredRows.length);
  const activeFilters = [
    query,
    dateFrom,
    dateTo,
    departmentFilter !== "Tất cả" ? departmentFilter : "",
    typeFilter !== "Tất cả" ? typeFilter : "",
    priorityFilter !== "Tất cả" ? priorityFilter : "",
    confidentialityFilter !== "Tất cả" ? confidentialityFilter : "",
    statusFilter !== "Tất cả" ? statusFilter : "",
  ].filter(Boolean).length;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-4 lg:p-6 min-h-full">
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-4 lg:px-6 pt-5 border-b border-gray-200">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-700" />
                <h1 className="text-lg font-bold text-slate-900 tracking-tight">{config.title}</h1>
              </div>
              <p className="text-xs text-gray-500 mt-1">{config.description}</p>
            </div>
            <div className={`inline-flex items-center gap-2 border rounded-lg px-3 py-2 text-xs font-semibold ${config.accent}`}>
              <ShieldCheck className="w-4 h-4" />
              <span>{ROLE_LABELS[role].label}: {config.scope}</span>
            </div>
          </div>

          {/* Bộ tab khai báo đủ theo chuẩn ARIA: tab nào điều khiển vùng nào
              (aria-controls), tiêu điểm chỉ dừng ở tab đang chọn (roving tabindex)
              và mũi tên trái/phải đổi tab — trước đây mới có role + aria-selected
              nên trình đọc màn hình báo "tab 1 / 2" mà mũi tên không làm gì. */}
          <div className="flex gap-7 mt-5" role="tablist" aria-label="Loại công văn" onKeyDown={moveTabFocusByArrowKey}>
            {(["incoming", "outgoing"] as Direction[]).map(tab => (
              <button
                key={tab}
                type="button"
                role="tab"
                id={`registry-tab-${tab}`}
                aria-controls="registry-panel"
                aria-selected={direction === tab}
                tabIndex={direction === tab ? 0 : -1}
                onClick={() => updateWorkspaceParam("direction", tab)}
                className={`pb-3 text-sm font-semibold border-b-2 transition-colors ${
                  direction === tab
                    ? "border-blue-600 text-blue-700"
                    : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
              >
                {tab === "incoming" ? config.incomingTab : config.outgoingTab}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 py-3.5 border-t border-gray-100 overflow-x-auto print:hidden">
            {queueOptions.map(option => (
              <button
                key={option.key}
                type="button"
                onClick={() => updateWorkspaceParam("queue", option.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  queue === option.key
                    ? "bg-blue-600 border-blue-600 text-white"
                    : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                }`}
              >
                {option.label}
                <span className={queue === option.key ? "text-blue-100" : "text-gray-400"}>{option.count}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="px-4 lg:px-6 py-4 border-b border-gray-200 bg-gray-50/70 print:hidden">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-gray-500">
              {filteredRows.length} văn bản · {activeFilters > 0 ? `${activeFilters} bộ lọc đang áp dụng` : "Đang hiển thị thông tin tổng quan"}
            </p>
            <button
              type="button"
              onClick={() => setToolbarCollapsed((collapsed) => !collapsed)}
              aria-expanded={!toolbarCollapsed}
              className="registry-button border-gray-200 text-gray-600 bg-white hover:bg-gray-50"
            >
              {toolbarCollapsed ? <ChevronsDown className="w-3.5 h-3.5" /> : <ChevronsUp className="w-3.5 h-3.5" />}
              {toolbarCollapsed ? "Mở chức năng" : "Thu gọn"}
            </button>
          </div>

          {!toolbarCollapsed && <div className="mt-3">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
            <label className="filter-field">
              <span>Từ ngày</span>
              <div className="relative">
                <CalendarDays className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input type="date" value={dateFrom} max={NGAY_LON_NHAT_O_DATE} onChange={event => setDateFrom(event.target.value)} className="filter-control pl-8" />
              </div>
            </label>
            <label className="filter-field">
              <span>Đến ngày</span>
              <div className="relative">
                <CalendarDays className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input type="date" value={dateTo} max={NGAY_LON_NHAT_O_DATE} onChange={event => setDateTo(event.target.value)} className="filter-control pl-8" />
              </div>
            </label>
            <label className="filter-field">
              <span>{direction === "incoming" ? "Cơ quan gửi" : "Phòng soạn"}</span>
              <OChon value={departmentFilter} onChange={event => setDepartmentFilter(event.target.value)} className="filter-control">
                <option>Tất cả</option>
                {filterOptions.departments.map(value => <option key={value}>{value}</option>)}
              </OChon>
            </label>
            <label className="filter-field">
              <span>Loại văn bản</span>
              <OChon value={typeFilter} onChange={event => setTypeFilter(event.target.value)} className="filter-control">
                <option>Tất cả</option>
                {filterOptions.types.map(value => <option key={value}>{value}</option>)}
              </OChon>
            </label>
            <label className="filter-field">
              <span>Độ khẩn</span>
              <OChon value={priorityFilter} onChange={event => setPriorityFilter(event.target.value)} className="filter-control">
                <option value="Tất cả">Tất cả</option>
                <option value="thuong">Thường</option>
                <option value="quan_trong">Quan trọng</option>
                <option value="khan">Khẩn</option>
              </OChon>
            </label>
            <label className="filter-field">
              <span>Độ mật</span>
              <OChon value={confidentialityFilter} onChange={event => setConfidentialityFilter(event.target.value)} className="filter-control">
                <option value="Tất cả">Tất cả</option>
                <option value="thuong">Thường</option>
                <option value="mat">Mật</option>
                <option value="toi_mat">Tối mật</option>
                <option value="tuyet_mat">Tuyệt mật</option>
              </OChon>
            </label>
          </div>

          <div className="mt-3 flex flex-col xl:flex-row gap-2.5 xl:items-end">
            <label className="filter-field flex-1">
              <span>Từ khóa</span>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                  placeholder="Tìm số sổ, số ký hiệu, trích yếu, nơi gửi/nhận, người xử lý..."
                  className="filter-control pl-8"
                  autoFocus={searchParams.get("focus") === "search"}
                />
              </div>
            </label>
            <label className="filter-field w-full xl:w-56">
              <span>Trạng thái xử lý</span>
              <OChon value={statusFilter} onChange={event => setStatusFilter(event.target.value)} className="filter-control">
                <option>Tất cả</option>
                {filterOptions.statuses.map(value => <option key={value}>{value}</option>)}
              </OChon>
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              <button type="button" onClick={clearFilters} className="registry-button border-gray-200 text-gray-600 bg-white hover:bg-gray-50">
                <RotateCcw className="w-3.5 h-3.5" /> Đặt lại
                {activeFilters > 0 && <span className="bg-blue-100 text-blue-700 rounded-full px-1.5">{activeFilters}</span>}
              </button>
              <button type="button" onClick={exportCsv} className="registry-button border-emerald-200 text-emerald-700 bg-emerald-50 hover:bg-emerald-100">
                <Download className="w-3.5 h-3.5" /> Xuất Excel
              </button>
              <button type="button" onClick={() => window.print()} className="registry-button border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100">
                <FileDown className="w-3.5 h-3.5" /> Xuất PDF
              </button>
              <button type="button" onClick={() => window.print()} className="registry-button border-blue-200 text-blue-700 bg-blue-50 hover:bg-blue-100">
                <Printer className="w-3.5 h-3.5" /> {isRegistryRole ? "In sổ" : "In danh sách"}
              </button>
            </div>
          </div>
          </div>}
        </div>

        <div
          id="registry-panel"
          role="tabpanel"
          aria-labelledby={`registry-tab-${direction}`}
          className="overflow-x-auto"
        >
          <table className="w-full min-w-[1320px] text-left">
            <thead className="bg-slate-50 border-b border-gray-200 text-[11px] uppercase tracking-wide text-slate-500">
              {direction === "incoming" ? (
                <tr>
                  <th className="registry-th w-14 text-center">STT</th>
                  <th className="registry-th">{config.registryLabel}</th>
                  {role === "vtpb" && <th className="registry-th">Số cấp 1</th>}
                  <th className="registry-th">Ngày đến</th>
                  <th className="registry-th">Số ký hiệu</th>
                  <th className="registry-th min-w-[280px]">Trích yếu</th>
                  <th className="registry-th">Nơi gửi</th>
                  <th className="registry-th">Loại văn bản</th>
                  <th className="registry-th">Độ khẩn</th>
                  <th className="registry-th">Độ mật</th>
                  <th className="registry-th">Người xử lý</th>
                  <th className="registry-th">Trạng thái</th>
                  <th className="registry-th min-w-[210px]">Ghi chú</th>
                  <th className="registry-th min-w-[150px] text-center">Thao tác</th>
                </tr>
              ) : (
                <tr>
                  <th className="registry-th w-14 text-center">STT</th>
                  <th className="registry-th">Số sổ đi</th>
                  <th className="registry-th">Ngày ban hành</th>
                  <th className="registry-th">Số ký hiệu</th>
                  <th className="registry-th min-w-[280px]">Trích yếu</th>
                  <th className="registry-th">Nơi nhận</th>
                  <th className="registry-th">Loại văn bản</th>
                  <th className="registry-th">Phòng soạn</th>
                  <th className="registry-th">Người ký</th>
                  <th className="registry-th">Người soạn</th>
                  <th className="registry-th">Trạng thái</th>
                  <th className="registry-th min-w-[210px]">Ghi chú</th>
                  <th className="registry-th min-w-[150px] text-center">Thao tác</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-gray-100 registry-density-compact">
              {pageRows.map((row, index) => (
                <tr
                  key={`${row.direction}-${row.id}`}
                  onClick={() => openDocument(row)}
                  className="hover:bg-blue-50/60 cursor-pointer transition-colors group"
                >
                  <td className="registry-td text-center text-gray-400">{(page - 1) * pageSize + index + 1}</td>
                  <td className="registry-td font-mono font-semibold text-blue-700">{row.registryNo}</td>
                  {direction === "incoming" && role === "vtpb" && (
                    <td className="registry-td font-mono text-slate-600">{row.levelOneNo}</td>
                  )}
                  <td className="registry-td whitespace-nowrap text-gray-600">{row.date}</td>
                  <td className="registry-td font-mono font-medium text-slate-700">{row.refNo}</td>
                  <td className="registry-td">
                    <p className="font-medium text-slate-800 leading-5">{row.title}</p>
                    {direction === "incoming" && (
                      <span className="mt-1 flex flex-wrap gap-1">
                        {[nhanHan({ deadline: row.deadline, current_status: row.statusCode }), nhanPhuongPhap(row), nhanChuKy(row)].filter(Boolean).map(nhan => (
                          <span
                            key={nhan!.chu}
                            title={nhan!.tiTip}
                            className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded border ${nhan!.lop}`}
                          >
                            {nhan!.chu}
                          </span>
                        ))}
                      </span>
                    )}
                    {direction === "outgoing" && (() => {
                      const nhan = nhanThuHoi(row);
                      return nhan ? (
                        <span title={nhan.tiTip}
                          className={`mt-1 inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${nhan.lop}`}>
                          {nhan.chu}
                        </span>
                      ) : null;
                    })()}
                    {role === "cv" && direction === "incoming" && (
                      <p className="text-[11px] text-orange-600 mt-0.5">Nhiệm vụ do Trưởng phòng phân công</p>
                    )}
                  </td>
                  <td className="registry-td text-gray-600">{row.partner}</td>
                  <td className="registry-td text-gray-600">{row.type}</td>
                  {direction === "incoming" ? (
                    <>
                      <td className="registry-td">
                        <span className={`registry-badge ${priorityClass[row.priority] || priorityClass.thuong}`}>
                          {PRIORITY_LABELS[row.priority] || row.priority}
                        </span>
                      </td>
                      <td className="registry-td">
                        <span className={`registry-badge ${confidentialityClass[row.confidentiality] || confidentialityClass.thuong}`}>
                          {CONFIDENTIALITY_LABELS[row.confidentiality as Confidentiality] || row.confidentiality}
                        </span>
                      </td>
                      <td className="registry-td text-gray-600">{row.handler}</td>
                    </>
                  ) : (
                    <>
                      <td className="registry-td text-gray-600">{row.department}</td>
                      <td className="registry-td text-gray-600">{row.signer}</td>
                      <td className="registry-td text-gray-600">{row.handler}</td>
                    </>
                  )}
                  <td className="registry-td">
                    <span className="registry-badge bg-slate-50 text-slate-700 border-slate-200">{row.status}</span>
                  </td>
                  <td className="registry-td text-gray-500 leading-5">{row.note}</td>
                  <td className="registry-td text-center">
                    <button
                      type="button"
                      onClick={event => {
                        event.stopPropagation();
                        openDocument(row);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                      title={getActionLabel(row, role, user?.id)}
                    >
                      {getActionLabel(row, role, user?.id)}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* BẢNG TRỐNG PHẢI NÓI ĐƯỢC VÌ SAO TRỐNG.
              Câu cũ ("kiểm tra phạm vi vai trò hoặc đặt lại bộ lọc") nói y hệt nhau
              trong ba tình huống khác hẳn: sổ thật sự chưa có gì, hàng đợi này rỗng
              nhưng hàng đợi bên cạnh đầy, và bộ lọc đang cắt sạch. Với văn thư vừa
              ghi sổ xong thì cả ba đều đọc ra thành "ghi sổ hỏng". */}
          {pageRows.length === 0 && (
            <div className="py-16 text-center border-t border-gray-100">
              <Search className="w-9 h-9 text-gray-200 mx-auto mb-3" />
              {rows.length === 0 ? (
                <>
                  <p className="text-sm font-medium text-gray-500">Chưa có văn bản nào trong phạm vi của bạn</p>
                  <p className="text-xs text-gray-400 mt-1">
                    {direction === "incoming" ? "Công văn đến" : "Công văn đi"} sẽ hiện ở đây sau khi được tiếp nhận và ghi sổ.
                  </p>
                </>
              ) : queueConDuLieu.length > 0 ? (
                <>
                  <p className="text-sm font-medium text-gray-500">
                    Hàng đợi &ldquo;{QUEUE_LABELS[queue]}&rdquo; đang không có văn bản nào
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    Sổ vẫn có {rows.length} văn bản — đang nằm ở hàng đợi khác:
                  </p>
                  <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                    {queueConDuLieu.map(o => (
                      <button
                        key={o.key}
                        type="button"
                        onClick={() => updateWorkspaceParam("queue", o.key)}
                        className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                      >
                        {o.label} ({o.count})
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-gray-500">Bộ lọc đang loại hết {rows.length} văn bản</p>
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Đặt lại bộ lọc
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="px-4 lg:px-6 py-3 border-t border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-gray-500 print:hidden">
          <p>Hiển thị {startIndex} - {endIndex} trong tổng số <span className="font-semibold text-gray-700">{filteredRows.length}</span> bản ghi</p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setPage(value => Math.max(1, value - 1))} disabled={page === 1}
              className="pagination-button" aria-label="Trang trước">
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            {Array.from({ length: pageCount }, (_, index) => index + 1).slice(0, 7).map(pageNumber => (
              <button
                key={pageNumber}
                type="button"
                onClick={() => setPage(pageNumber)}
                className={`pagination-button ${page === pageNumber ? "bg-blue-600 border-blue-600 text-white" : ""}`}
              >
                {pageNumber}
              </button>
            ))}
            <button type="button" onClick={() => setPage(value => Math.min(pageCount, value + 1))} disabled={page === pageCount}
              className="pagination-button" aria-label="Trang sau">
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <OChon value={pageSize} onChange={event => setPageSize(Number(event.target.value))}
              className="border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-xs">
              <option value={10}>10 / trang</option>
              <option value={20}>20 / trang</option>
              <option value={50}>50 / trang</option>
            </OChon>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
