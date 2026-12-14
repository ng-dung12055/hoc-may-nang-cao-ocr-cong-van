import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import type { DigitalSignatureRecord, VerificationOutcome } from "../services/cryptoService";
import type { OcrLayout } from "../services/ocrTypes";
import { useActivity, type AuditEntry, type AppNotification } from "./ActivityContext";
import { useRole } from "./RoleContext";
import {
  describeInboundEvent,
  describeOutboundEvent,
  parseWorkflowTimestamp,
  roleLabelFromActor,
} from "../utils/workflowEvents";
import { LoiPhienHetHan, api, checkApi, getToken, ngoaiTuyen } from "../services/apiClient";

export type InboundStatus =
  | "MOI_TIEP_NHAN"
  | "CHO_NHAP_CHI_TIET"
  | "CHO_OCR"
  | "DA_OCR"
  | "DA_CHUYEN_XU_LY"
  | "CHO_PHAN_CONG"
  | "DA_GIAO"
  | "DANG_XU_LY"
  | "CHO_PHOI_HOP"
  | "CHO_DUYET_KET_QUA"
  | "CHO_DUYET_LD"
  | "HOAN_TAT"
  | "LUU_TRU"
  | "TU_CHOI";

export type OutboundStatus =
  | "DU_THAO"
  | "CHO_DUYET_PHONG"
  | "CHO_DUYET_DON_VI"
  | "CHO_KY_SO"
  | "CHO_PHAT_HANH_GIAY"
  | "DA_KY_SO"
  | "DA_PHAT_HANH"
  | "DA_GUI"
  | "LUU_TRU";

export const INBOUND_STATUS_LABELS: Record<InboundStatus, string> = {
  MOI_TIEP_NHAN: "Mới tiếp nhận",
  CHO_NHAP_CHI_TIET: "Chờ nhập chi tiết",
  CHO_OCR: "Chờ OCR",
  DA_OCR: "Đã OCR",
  DA_CHUYEN_XU_LY: "Chờ ghi sổ cấp 2",
  CHO_PHAN_CONG: "Chờ Trưởng phòng phân công",
  DA_GIAO: "Đã giao, chờ Chuyên viên nhận",
  DANG_XU_LY: "Đang xử lý",
  CHO_PHOI_HOP: "Chờ phối hợp",
  CHO_DUYET_KET_QUA: "Chờ Trưởng phòng duyệt kết quả",
  CHO_DUYET_LD: "Chờ Lãnh đạo duyệt kết quả",
  HOAN_TAT: "Hoàn tất",
  LUU_TRU: "Lưu trữ",
  TU_CHOI: "Từ chối",
};

/**
 * Ở mỗi trạng thái, AI đang phải làm gì tiếp — để màn hình nói được "công văn đang ở
 * bước nào" thay vì chỉ "không có thao tác". Lãnh đạo mở một công văn đang chờ ghi
 * sổ cấp 2 rồi đi tìm chỗ ký (List bug P2 #25) là vì màn không nói hồ sơ chưa tới
 * lượt mình.
 */
export const BUOC_TIEP_THEO_DEN: Record<InboundStatus, string> = {
  MOI_TIEP_NHAN: "Văn thư đơn vị nhập chi tiết và chạy OCR",
  CHO_NHAP_CHI_TIET: "Văn thư đơn vị nhập chi tiết",
  CHO_OCR: "Văn thư đơn vị chạy OCR",
  DA_OCR: "Văn thư đơn vị ghi sổ cấp 1 và chuyển phòng",
  DA_CHUYEN_XU_LY: "Văn thư phòng ban ghi sổ cấp 2",
  CHO_PHAN_CONG: "Trưởng phòng phân công",
  DA_GIAO: "Chuyên viên nhận nhiệm vụ",
  DANG_XU_LY: "Người xử lý gửi kết quả",
  CHO_PHOI_HOP: "Chờ đơn vị khác phối hợp",
  CHO_DUYET_KET_QUA: "Trưởng phòng duyệt kết quả",
  CHO_DUYET_LD: "Lãnh đạo phê duyệt và ký số",
  HOAN_TAT: "Đã hoàn tất",
  LUU_TRU: "Đã lưu trữ",
  TU_CHOI: "Đã từ chối",
};

export const BUOC_TIEP_THEO_DI: Record<OutboundStatus, string> = {
  DU_THAO: "Chuyên viên soạn và trình",
  CHO_DUYET_PHONG: "Trưởng phòng duyệt cấp phòng",
  CHO_DUYET_DON_VI: "Lãnh đạo duyệt cấp đơn vị",
  CHO_KY_SO: "Người được giao ký số",
  CHO_PHAT_HANH_GIAY: "Văn thư đơn vị phát hành bản giấy",
  DA_KY_SO: "Văn thư đơn vị cấp số, ghi sổ, phát hành",
  DA_PHAT_HANH: "Văn thư đơn vị gửi văn bản",
  DA_GUI: "Đã gửi",
  LUU_TRU: "Đã lưu trữ",
};

/** Trạng thái đã kết thúc — không còn ai phải làm gì. */
export const TRANG_THAI_DA_XONG = new Set<string>(["HOAN_TAT", "LUU_TRU", "TU_CHOI", "DA_GUI"]);

export const OUTBOUND_STATUS_LABELS: Record<OutboundStatus, string> = {
  DU_THAO: "Dự thảo",
  CHO_DUYET_PHONG: "Chờ duyệt phòng",
  CHO_DUYET_DON_VI: "Chờ duyệt đơn vị",
  CHO_KY_SO: "Chờ ký số",
  CHO_PHAT_HANH_GIAY: "Chờ phát hành giấy",
  DA_KY_SO: "Đã ký số",
  DA_PHAT_HANH: "Đã phát hành",
  DA_GUI: "Đã gửi",
  LUU_TRU: "Lưu trữ",
};

export const PRIORITY_LABELS: Record<string, string> = {
  khan: "Khẩn",
  quan_trong: "Quan trọng",
  thuong: "Thường",
};

export type Confidentiality = "thuong" | "mat" | "toi_mat" | "tuyet_mat";

export const CONFIDENTIALITY_LABELS: Record<Confidentiality, string> = {
  thuong: "Thường",
  mat: "Mật",
  toi_mat: "Tối mật",
  tuyet_mat: "Tuyệt mật",
};

export interface WorkflowStep {
  status: string;
  actor: string;
  timestamp: string;
  note?: string;
}

export interface DocumentAttachment {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  extension: "pdf" | "doc" | "docx";
  uploadedAt: string;
  /** Mã tệp trên máy chủ (bảng document_files) — có thì mới mở lại được bản gốc */
  fileId?: string;
  /** SHA-256 do máy chủ tính, dùng đối chiếu toàn vẹn khi tải về */
  checksum?: string;
}

export interface SigningDelegation {
  authorizationRef: string;
  delegatedById: string;
  delegatedByName: string;
  delegatedToId: string;
  delegatedToName: string;
  delegatedToPosition: string;
  documentId: string;
  draftingDept: string;
  scope: "single_document";
  createdAt: string;
  status: "active" | "consumed" | "revoked";
}

export interface InboundDoc {
  id: string;
  refNo: string;
  title: string;
  from: string;
  date: string;
  receivedDate?: string;
  type: string;
  priority: "khan" | "quan_trong" | "thuong";
  confidentiality?: Confidentiality;
  current_status: InboundStatus;
  workflow: WorkflowStep[];
  bookEntryNo?: string;
  deptBookEntryNo?: string;
  assignedDept?: string;
  assignedStaff?: string;
  deadline?: string;
  specialistResult?: string;
  ldNote?: string;
  ocrConfidence?: number;
  ocrFields?: Record<string, string>;
  /** Toàn văn do OCR nhận dạng — nguồn cho tab "Toàn văn" và tra cứu toàn văn */
  contentText?: string;
  /** Khối thể thức máy chủ phân vùng theo toạ độ, để dựng lại đúng hình công văn */
  contentLayout?: OcrLayout;
  /**
   * Toàn văn OCR THÔ, giữ nguyên như máy đọc ra.
   *
   * Tách khỏi contentText (bản văn thư đã sửa) vì sửa đè lên bản gốc thì mất hai
   * thứ cùng lúc: không hậu kiểm được máy đọc sai chỗ nào, và không đo được CER nữa
   * vì bản chuẩn đã bị trộn với bản người sửa.
   */
  contentTextRaw?: string;
  contentEditedBy?: string;
  contentEditedAt?: string;
  /** Xin gia hạn xử lý: CHO_DUYET | DA_DUYET | TU_CHOI */
  extensionStatus?: "CHO_DUYET" | "DA_DUYET" | "TU_CHOI";
  extensionDays?: number;
  extensionReason?: string;
  extensionRequestedBy?: string;
  extensionDecidedBy?: string;
  /**
   * Nội dung vào hệ thống bằng đường nào — quyết định phải tin nó tới đâu.
   *
   *   DIRECT_TEXT  lấy thẳng lớp chữ trong PDF/DOCX, đúng từng ký tự
   *   HYBRID       tệp nhiều trang, phần lấy thẳng phần phải nhận dạng
   *   OCR          máy đoán chữ từ ảnh, luôn có xác suất sai
   *   MANUAL       văn thư gõ tay
   */
  processingMethod?: "DIRECT_TEXT" | "HYBRID" | "OCR" | "MANUAL";
  pagesDirectText?: number;
  pagesTotal?: number;
  /**
   * Kết quả máy chủ xác minh chữ ký số nhúng trong tệp, chốt lúc tiếp nhận.
   * Rỗng nghĩa là tệp không mang chữ ký nào — khác hẳn với "xác minh không đạt".
   */
  padesStatus?: "NGUYEN_VEN" | "DA_SUA" | "KHONG_HOP_LE" | "KHONG_XAC_MINH_DUOC";
  padesSigner?: string;
  padesCa?: string;
  padesNote?: string;
  /**
   * Gửi ĐÍCH DANH một người — khác hẳn độ mật của nội dung.
   *
   * Mật nói nội dung nhạy cảm tới đâu; đích danh nói ai được bóc phong bì. Một giấy
   * mời họp không mật vẫn có thể đích danh. Máy chủ che nội dung và chặn tải tệp với
   * mọi người trừ người được ghi tên ở đây.
   */
  isAddresseeOnly?: boolean;
  addresseeName?: string;
  addresseeUserId?: string;
  /** Máy chủ đặt cờ này khi đã che nội dung — để giao diện nói rõ vì sao trống */
  noiDungBiChe?: boolean;
  /** Ghi ngoài phong bì, cho công văn mật không được bóc */
  envelopeNo?: string;
  /** NGUYEN_VEN | RACH | KHONG_NIEM_PHONG */
  sealStatus?: string;
  deliveredBy?: string;
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
  /** Id tệp gốc lưu trên máy chủ (bảng document_files) — sống độc lập với trình duyệt */
  fileId?: string;
  intakeMode?: "electronic" | "sealed_envelope";
}

export interface OutboundDoc {
  id: string;
  refNo: string;
  title: string;
  author: string;
  date: string;
  type: string;
  recipient: string;
  summary: string;
  attachments?: DocumentAttachment[];
  content?: string;
  draftVersion?: number;
  draftingDept?: string;
  bookEntryNo?: string;
  issueDate?: string;
  signer?: string;
  assignedSignerRole?: "tp" | "ld";
  assignedSignerId?: string;
  signingAuthority?: "direct" | "delegated";
  signingDelegation?: SigningDelegation;
  signedAt?: string;
  certificateSerial?: string;
  signatureStatus?: "pending" | "simulated_verified" | "crypto_signed" | "rejected";
  /** Bản ghi chữ ký số thật (WebCrypto RSASSA-PKCS1-v1_5 / SHA-256) */
  digitalSignature?: DigitalSignatureRecord;
  /** Kết quả lần xác minh chữ ký gần nhất */
  lastSignatureVerification?: VerificationOutcome;
  digitalSignatureVerified?: boolean;
  paperOriginalVerified?: boolean;
  electronicSealApplied?: boolean;
  priority?: "khan" | "quan_trong" | "thuong";
  confidentiality?: Confidentiality;
  current_status: OutboundStatus;
  workflow: WorkflowStep[];
  tpNote?: string;
  ldNote?: string;
  signMethod?: "electronic" | "paper";
  /**
   * Bản đã phát hành bị thu hồi / đính chính / thay thế.
   *
   * KHÔNG xoá và KHÔNG sửa bản gốc: nó đã ra khỏi đơn vị và tồn tại ở nơi khác rồi,
   * xoá trong sổ chỉ làm sổ không khớp thực tế. Đây là một sự kiện ghi thêm lên trên.
   */
  recallStatus?: "DA_THU_HOI" | "DA_DINH_CHINH" | "DA_THAY_THE";
  recallReason?: string;
  recalledAt?: string;
  recalledBy?: string;
}

interface DocumentContextType {
  inbound: InboundDoc[];
  outbound: OutboundDoc[];
  // Trả về Promise: máy chủ mới là nơi quyết định thao tác có thật hay không, nên nơi
  // gọi có thể chờ nếu cần biết kết quả trước khi đi tiếp.
  updateInboundStatus: (id: string, status: InboundStatus, step: WorkflowStep, extra?: Partial<InboundDoc>) => Promise<boolean>;
  updateOutboundStatus: (id: string, status: OutboundStatus, step: WorkflowStep, extra?: Partial<OutboundDoc>) => Promise<boolean>;
  addInbound: (doc: InboundDoc) => Promise<boolean>;
  addOutbound: (doc: OutboundDoc) => Promise<boolean>;
  /** Nạp lại danh sách từ máy chủ — dùng sau các thao tác đổi hồ sơ ngoài đường PUT thường (gia hạn, thu hồi). */
  taiLaiTuMayChu: (imLang?: boolean) => Promise<void>;
  /** Xóa một bản dự thảo công văn đi; máy chủ chỉ chấp nhận khi còn ở trạng thái DU_THAO */
  removeOutbound: (id: string) => Promise<void>;
}

const DocumentContext = createContext<DocumentContextType | null>(null);



const INBOUND_STORAGE_KEY = "eoffice.documents.inbound.v1";
const OUTBOUND_STORAGE_KEY = "eoffice.documents.outbound.v1";

function loadStoredDocs<T>(storageKey: string, seed: T[]): T[] {
  if (typeof window === "undefined") return seed;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return seed;
    const parsed = JSON.parse(raw) as T[];
    if (!Array.isArray(parsed) || parsed.length === 0) return seed;
    // blob: URL chỉ sống trong phiên tab đã tạo ra nó — loại bỏ khi khôi phục
    return parsed.map(doc => {
      const withFile = doc as T & { fileUrl?: string };
      return withFile.fileUrl?.startsWith("blob:") ? { ...withFile, fileUrl: undefined } : doc;
    });
  } catch {
    return seed;
  }
}

function persistDocs(storageKey: string, docs: unknown[]) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(docs));
  } catch {
    // Hết quota hoặc chế độ riêng tư: giữ dữ liệu in-memory, không chặn thao tác
  }
}

/** Dựng nhật ký + thông báo khởi tạo từ chính lịch sử xử lý của các công văn nền */
function buildActivityFromHistory(inboundDocs: InboundDoc[], outboundDocs: OutboundDoc[]) {
  const auditEntries: AuditEntry[] = [];
  const notifications: AppNotification[] = [];
  let counter = 0;

  const collect = <T extends InboundDoc | OutboundDoc>(
    docs: T[],
    describe: (doc: T, status: string, note?: string, previousStatus?: string) => ReturnType<typeof describeInboundEvent>,
  ) => {
    for (const doc of docs) {
      doc.workflow.forEach((step, index) => {
        const plan = describe(doc, step.status, step.note, doc.workflow[index - 1]?.status);
        const sortKey = parseWorkflowTimestamp(step.timestamp, counter++);
        auditEntries.push({
          id: `audit-seed-${doc.id}-${index}`,
          timestamp: step.timestamp,
          sortKey,
          actor: step.actor,
          roleLabel: roleLabelFromActor(step.actor),
          action: plan.action,
          entityType: "DOCUMENT",
          entityId: doc.refNo,
          detail: plan.detail,
          status: plan.status,
        });

        // Bước cuối cùng quyết định ai đang phải xử lý tiếp -> tạo thông báo chờ xử lý
        const isLastStep = index === doc.workflow.length - 1;
        if (isLastStep && plan.notification) {
          notifications.push({
            id: `notif-seed-${doc.id}`,
            createdAt: sortKey,
            timeLabel: step.timestamp,
            read: false,
            ...plan.notification,
          });
        }
      });
    }
  };

  collect(inboundDocs, (doc, status, note, truoc) =>
    describeInboundEvent(doc, status as InboundStatus, note, truoc as InboundStatus | undefined));
  collect(outboundDocs, (doc, status, note, truoc) =>
    describeOutboundEvent(doc as OutboundDoc, status as OutboundStatus, note, truoc as OutboundStatus | undefined));

  auditEntries.sort((left, right) => right.sortKey - left.sortKey);
  notifications.sort((left, right) => right.createdAt - left.createdAt);
  return { auditEntries, notifications };
}

/**
 * Bật/tắt bộ công văn trình diễn.
 *
 * Mặc định TẮT: hệ thống khởi động rỗng, dữ liệu hình thành từ thao tác thật.
 * Chỉ bật khi cần trình diễn (VITE_SEED_DEMO_DATA=true trong .env phát triển).
 */
const DEMO_SEED_ENABLED = import.meta.env.VITE_SEED_DEMO_DATA === "true";

/** Nạp bộ dữ liệu trình diễn — import động nên bản phát hành không mang theo mã này */
async function loadDemoSeed(): Promise<{ inbound: InboundDoc[]; outbound: OutboundDoc[] }> {
  if (!DEMO_SEED_ENABLED) return { inbound: [], outbound: [] };
  const module = await import("./demoSeedData");
  return { inbound: module.SEED_INBOUND, outbound: module.SEED_OUTBOUND };
}

export function DocumentProvider({ children }: { readonly children: ReactNode }) {
  // Khởi động rỗng; dữ liệu đến từ database (hoặc bộ đệm localStorage của phiên trước)
  const [inbound, setInbound] = useState<InboundDoc[]>(() => loadStoredDocs(INBOUND_STORAGE_KEY, []));
  const [outbound, setOutbound] = useState<OutboundDoc[]>(() => loadStoredDocs(OUTBOUND_STORAGE_KEY, []));
  // Lời từ chối của máy chủ, hiện cho tới khi người dùng đóng. Không tự tắt sau vài
  // giây: người vừa bấm lưu có thể đã rời mắt khỏi màn hình, và họ cần biết thao tác
  // KHÔNG thành công chứ không phải đoán.
  const [loiLuu, setLoiLuu] = useState<string | null>(null);
  const { recordAudit, pushNotification, seedFromWorkflow, syncWithDatabase } = useActivity();
  const { user } = useRole();

  // Lời từ chối thuộc về NGƯỜI vừa bấm. Provider này nằm trên cả router nên sống
  // qua đăng xuất và đăng nhập; không dọn thì người đăng nhập sau — có khi là người
  // khác, trên máy dùng chung — mở lên đã thấy dải đỏ về một thao tác họ chưa từng
  // làm. Đo được: hết phiên mà chưa bấm Đóng, đăng nhập lại vẫn còn nguyên dải.
  useEffect(() => {
    setLoiLuu(null);
  }, [user?.id]);

  // Nguồn dữ liệu chính là PostgreSQL qua API. Lần đầu chạy, đẩy dữ liệu nền lên
  // database; các lần sau đọc thẳng từ database (localStorage chỉ còn là bộ đệm).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!(await checkApi()) || !getToken()) return;
      try {
        const remote = await api.fetchDocuments();
        if (cancelled) return;
        // Database rỗng: chỉ nạp bộ trình diễn khi được bật rõ ràng, còn lại để trống
        if (remote.inbound.length === 0 && remote.outbound.length === 0 && DEMO_SEED_ENABLED) {
          const seed = await loadDemoSeed();
          await api.bootstrapDocuments(seed.inbound, seed.outbound);
          const seededData = await api.fetchDocuments();
          if (cancelled) return;
          setInbound(seededData.inbound as InboundDoc[]);
          setOutbound(seededData.outbound as OutboundDoc[]);
          // Chỉ bộ công văn nạp nền mới cần dựng nhật ký từ lịch sử xử lý: chúng đi
          // thẳng vào database qua /documents/bootstrap nên chưa từng đi qua
          // emitWorkflowEvent. Công văn sinh từ thao tác thật đã có nhật ký của
          // chính thao tác đó — dựng lại chỉ tạo bản sao.
          const seedActivity = buildActivityFromHistory(seededData.inbound as InboundDoc[], seededData.outbound as OutboundDoc[]);
          seedFromWorkflow(seedActivity.auditEntries, seedActivity.notifications);
        } else {
          setInbound(remote.inbound as InboundDoc[]);
          setOutbound(remote.outbound as OutboundDoc[]);
        }
        // Nhật ký/thông báo được dựng ở màn đăng nhập khi chưa có token — đồng bộ lại ngay sau khi vào hệ thống
        if (!cancelled) await syncWithDatabase();
      } catch (error) {
        console.warn("[documents] Không tải được từ database, dùng dữ liệu cục bộ:", error);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => persistDocs(INBOUND_STORAGE_KEY, inbound), [inbound]);
  useEffect(() => persistDocs(OUTBOUND_STORAGE_KEY, outbound), [outbound]);

  /**
   * Ghi công văn lên database và TRẢ VỀ kết quả thật.
   *
   * Trước đây hàm này bắn-và-quên qua `syncQuietly`: máy chủ từ chối 403/409 thì lỗi
   * chỉ vào `console.warn`, còn màn hình đã đổi nhãn trạng thái từ trước và giữ nguyên
   * như thế. Văn thư nhập trùng số sổ sẽ thấy "Chờ Trưởng phòng phân công" trong khi
   * sổ vẫn trống — và tệ hơn, nhật ký vẫn nhận một dòng "thành công" cho việc chưa hề
   * xảy ra, rồi dòng đó được băm nối vào chuỗi chống sửa y như dòng thật. Một quyển sổ
   * chống sửa chép lại chuyện không có thật thì còn hại hơn không có sổ.
   *
   * Nên đường lưu công văn đi theo đúng lối `removeOutbound` đã làm: máy chủ quyết
   * định trước, giao diện và nhật ký chạy theo sau.
   */
  const syncDocument = async (direction: "inbound" | "outbound", doc: InboundDoc | OutboundDoc) => {
    if (ngoaiTuyen()) return true;  // chế độ ngoại tuyến: không có máy chủ để đối chiếu
    try {
      await api.saveDocument(direction, doc.id, doc);
      return true;
    } catch (error) {
      // Hết phiên thì KHÔNG bày dải đỏ: nó nói "máy chủ không lưu", đúng nhưng
      // lạc đề — máy chủ không lưu vì không biết người bấm là ai. apiClient đã phát
      // sự kiện đưa về màn đăng nhập, và màn đó nói đúng chuyện cần nói.
      if (error instanceof LoiPhienHetHan) return false;
      setLoiLuu(error instanceof Error ? error.message : "Máy chủ từ chối lưu thay đổi này");
      return false;
    }
  };

  /** Ghi nhật ký + phát thông báo cho một lần chuyển trạng thái */
  const emitWorkflowEvent = (
    plan: ReturnType<typeof describeInboundEvent>,
    entityId: string,
    actor: string,
  ) => {
    recordAudit({
      actor: user?.name || actor,
      roleLabel: user?.position || roleLabelFromActor(actor),
      action: plan.action,
      entityType: "DOCUMENT",
      entityId,
      detail: plan.detail,
      status: plan.status,
    });
    if (plan.notification) pushNotification(plan.notification);
  };

  const updateInboundStatus = async (id: string, status: InboundStatus, step: WorkflowStep, extra?: Partial<InboundDoc>) => {
    setInbound(prev => prev.map(d => d.id === id
      ? { ...d, ...extra, current_status: status, workflow: [...d.workflow, step] }
      : d
    ));
    // Ghi nhật ký ngoài hàm cập nhật state để không bị gọi hai lần ở StrictMode
    const target = inbound.find(d => d.id === id);
    if (target) {
      const updated = { ...target, ...extra, current_status: status, workflow: [...target.workflow, step] };
      // Máy chủ từ chối thì trả màn hình về đúng hiện trạng và KHÔNG ghi nhật ký:
      // nhãn trạng thái mới cùng dòng nhật ký "thành công" đều là lời nói dối nếu
      // database không đổi.
      if (!await syncDocument("inbound", updated)) {
        setInbound(prev => prev.map(d => d.id === id ? target : d));
        return false;
      }
      emitWorkflowEvent(describeInboundEvent(updated, status, step.note, target.current_status), updated.refNo, step.actor);
    }
    return true;
  };

  const updateOutboundStatus = async (id: string, status: OutboundStatus, step: WorkflowStep, extra?: Partial<OutboundDoc>) => {
    setOutbound(prev => prev.map(d => d.id === id
      ? { ...d, ...extra, current_status: status, workflow: [...d.workflow, step] }
      : d
    ));
    const target = outbound.find(d => d.id === id);
    if (!target) return false;
    const updated = { ...target, ...extra, current_status: status, workflow: [...target.workflow, step] };
    if (!await syncDocument("outbound", updated)) {
      setOutbound(prev => prev.map(d => d.id === id ? target : d));
      return false;
    }

    // Xác minh chữ ký không đổi trạng thái nghiệp vụ — ghi nhật ký riêng, không phát lại sự kiện ký
    if (extra?.lastSignatureVerification) {
      const outcome = extra.lastSignatureVerification;
      recordAudit({
        actor: step.actor,
        roleLabel: user?.position || roleLabelFromActor(step.actor),
        action: "VERIFY_SIGNATURE",
        entityType: "CERTIFICATE",
        entityId: updated.refNo,
        detail: outcome.note,
        status: outcome.status === "VALID" ? "success" : "error",
      });
      return true;
    }
    emitWorkflowEvent(describeOutboundEvent(updated, status, step.note, target.current_status), updated.refNo, step.actor);
    return true;
  };

/**
 * Thêm hồ sơ vào danh sách, nhưng KHÔNG BAO GIỜ để hai bản ghi cùng `id`.
 *
 * Bản cũ prepend thẳng. Bấm nút trình duyệt ba lần thật nhanh thì `addOutbound`
 * chạy ba lượt trong cùng một nhịp, và vì cả ba dùng chung một `id` nên màn hình
 * hiện ĐÚNG MỘT công văn thành BA dòng giống hệt nhau. Đo được trên hệ thống chạy
 * thật: 3 lượt PUT cùng một app_id — database chỉ có 1 dòng, còn màn hình 3 dòng.
 *
 * Khoá nút lúc đang gửi đã chặn nguyên nhân; đây là lớp thứ hai, chặn HỆ QUẢ. Sổ
 * công văn mà hiện trùng bản ghi thì người dùng không còn tin con số nào trên đó.
 */
function themVaoDanhSach<T extends { id: string }>(ds: T[], moi: T) {
  const viTri = ds.findIndex(d => d.id === moi.id);
  if (viTri < 0) return [moi, ...ds];
  const ra = [...ds];
  ra[viTri] = moi;
  return ra;
}

  const addInbound = async (doc: InboundDoc) => {
    setInbound(prev => themVaoDanhSach(prev, doc));
    if (!await syncDocument("inbound", doc)) {
      setInbound(prev => prev.filter(d => d.id !== doc.id));
      return false;
    }
    emitWorkflowEvent(describeInboundEvent(doc, doc.current_status), doc.refNo, "Văn thư đơn vị");
    return true;
  };

  const addOutbound = async (doc: OutboundDoc) => {
    setOutbound(prev => themVaoDanhSach(prev, doc));
    if (!await syncDocument("outbound", doc)) {
      setOutbound(prev => prev.filter(d => d.id !== doc.id));
      return false;
    }
    recordAudit({
      actor: user?.name || doc.author,
      roleLabel: user?.position || "Chuyên viên",
      action: "CREATE_DOC",
      entityType: "DOCUMENT",
      entityId: doc.refNo,
      detail: `Soạn công văn đi mới: ${doc.title}`,
      status: "success",
    });
    // Tạo mới: không có trạng thái trước, nên DU_THAO ở đây là "tạo dự thảo", không
    // phải "bị trả lại" — và không sinh thông báo nào cho chính người vừa tạo.
    const plan = describeOutboundEvent(doc, doc.current_status, undefined, undefined);
    if (plan.notification) pushNotification(plan.notification);
    return true;
  };

  /**
   * Nạp lại từ máy chủ.
   *
   * Gia hạn và thu hồi đi bằng tuyến riêng chứ không qua PUT /documents, nên state
   * trong trình duyệt không tự biết chúng đã đổi gì. Đọc lại là cách chắc chắn nhất:
   * đoán xem máy chủ vừa sửa những cột nào rồi tự vá vào state là chỗ dễ lệch dần.
   */
  const taiLaiTuMayChu = async (imLang = false) => {
    if (ngoaiTuyen() || !getToken()) return;
    try {
      const moi = await api.fetchDocuments();
      setInbound(moi.inbound as InboundDoc[]);
      setOutbound(moi.outbound as OutboundDoc[]);
    } catch (error) {
      if (error instanceof LoiPhienHetHan) return;
      // Nạp nền mà mạng chập chờn thì lần sau nạp tiếp, không bày dải đỏ mỗi 45 giây.
      if (imLang) return;
      setLoiLuu(error instanceof Error ? error.message : "Không tải lại được danh sách công văn");
    }
  };

  // NẠP LẠI ĐỊNH KỲ. Danh sách công văn chỉ được đọc lúc đăng nhập, nên Lãnh đạo mở
  // màn phê duyệt rồi ngồi đợi thì công văn Trưởng phòng vừa trình không bao giờ tự
  // hiện ra (List bug P2 #24). 45 giây đủ nhanh cho luồng hành chính và đủ thưa để
  // mọi tab đang mở không làm máy chủ bận. Chỉ nạp khi tab đang nhìn thấy, và nạp
  // ngay khi người dùng quay lại tab.
  useEffect(() => {
    if (!user) return;
    const nap = () => { if (document.visibilityState === "visible") void taiLaiTuMayChu(true); };
    const dinhKy = window.setInterval(nap, 45_000);
    document.addEventListener("visibilitychange", nap);
    return () => {
      window.clearInterval(dinhKy);
      document.removeEventListener("visibilitychange", nap);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  /**
   * Xóa bản dự thảo. Máy chủ là nơi quyết định: chỉ người soạn mới xóa được và chỉ khi
   * văn bản chưa trình duyệt — nên gọi API trước, xóa khỏi giao diện sau khi thành công.
   */
  const removeOutbound = async (id: string) => {
    await api.deleteDocument("outbound", id);
    setOutbound(prev => prev.filter(document => document.id !== id));
    // Không ghi nhật ký ở đây: máy chủ đã ghi DELETE_DRAFT trong CÙNG giao dịch với
    // lệnh xóa (DELETE /documents/:direction/:appId), nên không thể có lần xóa nào
    // thiếu vết. Ghi thêm ở trình duyệt chỉ sinh hàng thứ hai cho một thao tác —
    // hai app_id khác nhau nên ON CONFLICT phía máy chủ cũng không gộp lại được.
  };

  return (
    <DocumentContext.Provider value={{ inbound, outbound, updateInboundStatus, updateOutboundStatus, addInbound, addOutbound, removeOutbound, taiLaiTuMayChu }}>
      {children}
      {loiLuu && (
        <div className="fixed inset-x-0 bottom-0 z-[100] flex justify-center p-4" role="alert">
          <div className="flex max-w-2xl items-start gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 shadow-lg">
            <div className="flex-1 text-sm text-red-800">
              <p className="font-semibold">Máy chủ không lưu thay đổi này</p>
              <p className="mt-0.5">{loiLuu}</p>
              <p className="mt-1 text-xs text-red-600">Màn hình đã trả về hiện trạng trước đó — thao tác chưa được ghi vào sổ.</p>
            </div>
            <button
              type="button"
              onClick={() => setLoiLuu(null)}
              className="rounded-lg px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </DocumentContext.Provider>
  );
}

export function useDocuments() {
  const ctx = useContext(DocumentContext);
  if (!ctx) throw new Error("useDocuments must be used within DocumentProvider");
  return ctx;
}
