// Ánh xạ chuyển trạng thái nghiệp vụ -> bản ghi nhật ký (audit) + thông báo gửi đúng vai trò.
// Bảng ánh xạ này chính là "Luồng tạo thông báo trong workflow" ở mục 5.9 tài liệu kiến trúc
// và quy tắc số 9 trong congvan_workflows: mọi thao tác đều phải để lại dấu vết.

import type { InboundDoc, InboundStatus, OutboundDoc, OutboundStatus } from "../context/DocumentContext";
import type { AuditStatus, NotificationType } from "../context/ActivityContext";
import type { UserRole } from "../context/RoleContext";

export interface WorkflowEventPlan {
  action: string;
  status: AuditStatus;
  detail: string;
  notification?: {
    recipientRole: UserRole;
    recipientName?: string;
    /** Phòng nhận — thông báo của phòng A không được gửi cho văn thư phòng B */
    recipientDept?: string;
    type: NotificationType;
    title: string;
    description: string;
    target: string;
  };
}

const incomingPath = (role: UserRole, id: string) => `/${role}/documents/incoming/${id}`;
const outgoingPath = (role: UserRole, id: string) => `/${role}/documents/outgoing/${id}`;

/**
 * @param previousStatus trạng thái NGAY TRƯỚC bước này. DANG_XU_LY tới được từ bốn
 *   ngả — chuyên viên nhận nhiệm vụ, tiếp tục sau phối hợp, bị trả kết quả, trưởng
 *   phòng tự nhận — mỗi ngả là một sự kiện khác và người cần được báo cũng khác.
 */
export function describeInboundEvent(
  doc: InboundDoc,
  status: InboundStatus,
  note?: string,
  previousStatus?: InboundStatus,
): WorkflowEventPlan {
  const label = `${doc.refNo} — ${doc.title}`;
  switch (status) {
    case "MOI_TIEP_NHAN":
      return { action: "RECEIVE_DOC", status: "success", detail: note || `Tiếp nhận công văn đến ${label}` };
    case "CHO_NHAP_CHI_TIET":
      return { action: "UPDATE_DOC", status: "success", detail: note || `Cập nhật thông tin công văn ${doc.refNo}` };
    case "CHO_OCR":
      return { action: "OCR_REQUEST", status: "success", detail: note || `Đưa ${doc.refNo} vào hàng đợi OCR` };
    case "DA_OCR":
      return { action: "OCR_PROCESS", status: "success", detail: note || `OCR hoàn tất cho ${doc.refNo}` };
    case "DA_CHUYEN_XU_LY":
      return {
        action: "BOOK_ENTRY_L1",
        status: "success",
        detail: note || `Ghi sổ cấp 1 và chuyển ${doc.assignedDept || "phòng ban"}`,
        notification: {
          recipientRole: "vtpb",
          recipientDept: doc.assignedDept,
          type: "document",
          title: `Công văn đến mới cần ghi sổ cấp 2: ${doc.refNo}`,
          description: `${doc.title} — Văn thư đơn vị đã ghi sổ cấp 1 và chuyển về ${doc.assignedDept || "phòng ban"}.`,
          target: incomingPath("vtpb", doc.id),
        },
      };
    case "CHO_PHAN_CONG":
      return {
        action: "BOOK_ENTRY_L2",
        status: "success",
        detail: note || `Ghi sổ cấp 2 và chuyển Trưởng phòng phân công`,
        notification: {
          recipientRole: "tp",
          recipientDept: doc.assignedDept,
          type: "document",
          title: `Công văn chờ phân công: ${doc.refNo}`,
          description: `${doc.title} — Văn thư phòng ban đã ghi sổ cấp 2, cần phân công chuyên viên xử lý.`,
          target: incomingPath("tp", doc.id),
        },
      };
    case "DA_GIAO":
      // Giao việc chưa phải là nhận việc: chuyên viên phải bấm "Nhận nhiệm vụ" thì hồ
      // sơ mới sang "đang xử lý" — đúng bước CV-04 của quy trình (List bug P2 #10).
      return {
        action: "ASSIGN",
        status: "success",
        detail: note || `Phân công ${doc.assignedStaff || "chuyên viên"} xử lý ${doc.refNo}`,
        notification: {
          recipientRole: "cv",
          recipientName: doc.assignedStaff,
          type: "deadline",
          title: `Bạn được giao xử lý công văn ${doc.refNo} — hãy bấm Nhận nhiệm vụ`,
          description: `${doc.title}${doc.deadline ? ` — Hạn xử lý: ${doc.deadline}` : ""}`,
          target: incomingPath("cv", doc.id),
        },
      };
    case "DANG_XU_LY": {
      if (previousStatus === "DA_GIAO") {
        return {
          action: "ACCEPT_TASK",
          status: "success",
          detail: note || `${doc.assignedStaff || "Chuyên viên"} đã nhận nhiệm vụ ${doc.refNo}`,
          notification: {
            recipientRole: "tp",
            recipientDept: doc.assignedDept,
            type: "document",
            title: `${doc.assignedStaff || "Chuyên viên"} đã nhận nhiệm vụ: ${doc.refNo}`,
            description: doc.title,
            target: incomingPath("tp", doc.id),
          },
        };
      }
      if (previousStatus === "CHO_PHOI_HOP") {
        return {
          action: "RESUME_TASK",
          status: "success",
          detail: note || `Tiếp tục xử lý ${doc.refNo} sau phối hợp`,
          notification: {
            recipientRole: "tp",
            recipientDept: doc.assignedDept,
            type: "document",
            title: `Tiếp tục xử lý sau phối hợp: ${doc.refNo}`,
            description: doc.title,
            target: incomingPath("tp", doc.id),
          },
        };
      }
      if (previousStatus === "CHO_DUYET_KET_QUA" || previousStatus === "CHO_DUYET_LD") {
        return {
          action: "RETURN_RESULT",
          status: "warning",
          detail: note || `Trả lại kết quả xử lý ${doc.refNo} để bổ sung`,
          notification: {
            recipientRole: "cv",
            recipientName: doc.assignedStaff,
            type: "document",
            title: `Kết quả xử lý bị trả lại: ${doc.refNo}`,
            description: `${doc.title} — ${note || "Cần bổ sung và gửi lại."}`,
            target: incomingPath("cv", doc.id),
          },
        };
      }
      if (previousStatus === "CHO_PHAN_CONG") {
        // Trưởng phòng tự nhận xử lý (List bug P2 #5): không giao cho ai nên không báo ai
        return { action: "ASSIGN_SELF", status: "success", detail: note || `Trưởng phòng tự xử lý ${doc.refNo}` };
      }
      // Dữ liệu cũ (giao thẳng vào DANG_XU_LY, chưa có bước DA_GIAO): giữ nghĩa "được giao"
      return {
        action: "ASSIGN",
        status: "success",
        detail: note || `Phân công ${doc.assignedStaff || "chuyên viên"} xử lý ${doc.refNo}`,
        notification: {
          recipientRole: "cv",
          recipientName: doc.assignedStaff,
          type: "deadline",
          title: `Bạn được giao xử lý công văn ${doc.refNo}`,
          description: `${doc.title}${doc.deadline ? ` — Hạn xử lý: ${doc.deadline}` : ""}`,
          target: incomingPath("cv", doc.id),
        },
      };
    }
    case "CHO_PHOI_HOP":
      // Hồ sơ tạm dừng chờ đơn vị khác (List bug P2 #8). Lý do là bắt buộc và đi thẳng
      // tới Trưởng phòng — người phải biết hồ sơ của phòng mình đang dừng vì ai.
      return {
        action: "WAIT_COORDINATION",
        status: "warning",
        detail: note || `Chờ phối hợp: ${doc.refNo}`,
        notification: {
          recipientRole: "tp",
          recipientDept: doc.assignedDept,
          type: "document",
          title: `Chờ phối hợp: ${doc.refNo}`,
          description: `${doc.assignedStaff || "Người xử lý"}: ${note || "đang chờ đơn vị khác phối hợp"}`,
          target: incomingPath("tp", doc.id),
        },
      };
    case "CHO_DUYET_KET_QUA":
      return {
        action: "SUBMIT_RESULT",
        status: "success",
        detail: note || `Chuyên viên gửi kết quả xử lý ${doc.refNo}`,
        notification: {
          recipientRole: "tp",
          type: "document",
          title: `Kết quả xử lý chờ duyệt: ${doc.refNo}`,
          description: `${doc.assignedStaff || "Chuyên viên"} đã gửi kết quả xử lý công văn ${doc.title}.`,
          target: incomingPath("tp", doc.id),
        },
      };
    case "CHO_DUYET_LD":
      return {
        action: "ESCALATE",
        status: "success",
        detail: note || `Trình Lãnh đạo duyệt kết quả ${doc.refNo}`,
        notification: {
          recipientRole: "ld",
          type: "document",
          title: `Kết quả xử lý trình Lãnh đạo: ${doc.refNo}`,
          description: previousStatus === "DANG_XU_LY"
            ? `${doc.title} — Trưởng phòng ${doc.assignedStaff || ""} tự xử lý và trình kết quả.`
            : `${doc.title} — Trưởng phòng đã duyệt và trình Lãnh đạo đơn vị xem xét.`,
          target: incomingPath("ld", doc.id),
        },
      };
    case "HOAN_TAT":
      return { action: "APPROVE", status: "success", detail: note || `Hoàn tất xử lý công văn ${doc.refNo}` };
    case "LUU_TRU":
      return { action: "ARCHIVE", status: "success", detail: note || `Lưu trữ hồ sơ công văn đến ${doc.refNo}` };
    case "TU_CHOI":
      return { action: "REJECT", status: "warning", detail: note || `Từ chối xử lý công văn ${doc.refNo}` };
    default:
      return { action: "UPDATE_DOC", status: "success", detail: note || `Cập nhật công văn ${doc.refNo}` };
  }
}

/**
 * @param previousStatus trạng thái NGAY TRƯỚC bước này. Cần để đọc đúng nghĩa của
 *   DU_THAO: về DU_THAO từ một bước duyệt là "bị trả lại", còn tạo mới hay lưu nháp
 *   thì cũng là DU_THAO mà không ai trả lại ai cả. Thiếu tham số này, bản cũ coi mọi
 *   DU_THAO là trả lại: vừa bấm "Tạo dự thảo" xong đã nhận thông báo "Dự thảo bị trả
 *   lại: DT-2026/005" (List bug P2 #23).
 */
export function describeOutboundEvent(
  doc: OutboundDoc,
  status: OutboundStatus,
  note?: string,
  previousStatus?: OutboundStatus,
): WorkflowEventPlan {
  switch (status) {
    case "DU_THAO": {
      const biTraLai = previousStatus === "CHO_DUYET_PHONG" || previousStatus === "CHO_DUYET_DON_VI";
      if (!biTraLai) {
        return previousStatus
          ? { action: "SAVE_DRAFT", status: "success", detail: note || `Lưu dự thảo ${doc.refNo}` }
          : { action: "CREATE_DRAFT", status: "success", detail: note || `Tạo dự thảo ${doc.refNo}` };
      }
      return {
        action: "RETURN_DRAFT",
        status: "warning",
        detail: note || `Trả lại dự thảo ${doc.refNo} để chỉnh sửa`,
        notification: {
          recipientRole: "cv",
          recipientName: doc.author,
          type: "document",
          title: `Dự thảo bị trả lại: ${doc.refNo}`,
          description: `${doc.title} — ${note || "Cần chỉnh sửa và trình lại."}`,
          target: outgoingPath("cv", doc.id),
        },
      };
    }
    case "CHO_DUYET_PHONG":
      return {
        action: "SUBMIT_DRAFT",
        status: "success",
        detail: note || `Trình Trưởng phòng duyệt dự thảo ${doc.refNo}`,
        notification: {
          recipientRole: "tp",
          type: "document",
          title: `Dự thảo chờ duyệt cấp phòng: ${doc.refNo}`,
          description: `${doc.author} đã trình dự thảo "${doc.title}".`,
          target: outgoingPath("tp", doc.id),
        },
      };
    case "CHO_DUYET_DON_VI":
      return {
        action: "APPROVE_DEPT",
        status: "success",
        detail: note || `Trưởng phòng duyệt và trình Lãnh đạo ${doc.refNo}`,
        notification: {
          recipientRole: "ld",
          type: "document",
          title: `Công văn chờ duyệt cấp đơn vị: ${doc.refNo}`,
          description: `${doc.title} — Trưởng phòng đã duyệt cấp phòng và trình Lãnh đạo.`,
          target: outgoingPath("ld", doc.id),
        },
      };
    case "CHO_KY_SO":
      return {
        action: "ASSIGN_SIGNER",
        status: "success",
        detail: note || `Chuyển ${doc.refNo} sang hàng đợi ký số (${doc.signer || "người ký"})`,
        notification: {
          recipientRole: doc.assignedSignerRole ?? "ld",
          recipientName: doc.signer,
          type: "security",
          title: `Văn bản chờ bạn ký số: ${doc.refNo}`,
          description: `${doc.title}${doc.signingAuthority === "delegated" ? ` — Ký theo ủy quyền ${doc.signingDelegation?.authorizationRef || ""}` : ""}`,
          target: `/${doc.assignedSignerRole ?? "ld"}/sign`,
        },
      };
    case "CHO_PHAT_HANH_GIAY":
      return {
        action: "APPROVE_PAPER",
        status: "success",
        detail: note || `Lãnh đạo duyệt phát hành bản giấy ${doc.refNo}`,
        notification: {
          recipientRole: "vtdv",
          type: "document",
          title: `Công văn chờ phát hành bản giấy: ${doc.refNo}`,
          description: `${doc.title} — Lãnh đạo đã duyệt theo nhánh bản giấy.`,
          target: outgoingPath("vtdv", doc.id),
        },
      };
    case "DA_KY_SO":
      return {
        action: "SIGN",
        status: "success",
        detail: note || `Ký số thành công văn bản ${doc.refNo}`,
        notification: {
          recipientRole: "vtdv",
          type: "security",
          title: `Văn bản đã ký số, chờ phát hành: ${doc.refNo}`,
          description: `${doc.title} — Người ký: ${doc.signer || "—"}. Cần kiểm tra chữ ký, cấp số và phát hành.`,
          target: outgoingPath("vtdv", doc.id),
        },
      };
    case "DA_PHAT_HANH":
      return { action: "ISSUE", status: "success", detail: note || `Cấp số, ghi sổ và phát hành ${doc.refNo}` };
    case "DA_GUI":
      return { action: "SEND", status: "success", detail: note || `Gửi công văn ${doc.refNo} đến ${doc.recipient}` };
    case "LUU_TRU":
      return { action: "ARCHIVE", status: "success", detail: note || `Lưu trữ hồ sơ công văn đi ${doc.refNo}` };
    default:
      return { action: "UPDATE_DOC", status: "success", detail: note || `Cập nhật công văn đi ${doc.refNo}` };
  }
}

/**
 * Phân tích nhãn thời gian trong lịch sử workflow của dữ liệu nền
 * ("05/06/2024 10:00", "30/07 08:30") thành epoch để sắp xếp nhật ký.
 */
export function parseWorkflowTimestamp(value: string, fallbackIndex: number): number {
  const match = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?:[ ,]+(\d{1,2}):(\d{2}))?/.exec(value.trim());
  if (!match) return fallbackIndex;
  const [, day, month, year, hour, minute] = match;
  const parsed = new Date(
    year ? Number(year) : new Date().getFullYear(),
    Number(month) - 1,
    Number(day),
    hour ? Number(hour) : 0,
    minute ? Number(minute) : 0,
  );
  return Number.isNaN(parsed.getTime()) ? fallbackIndex : parsed.getTime();
}

/** Suy vai trò từ tên người thực hiện ghi trong lịch sử workflow */
export function roleLabelFromActor(actor: string): string {
  const normalized = actor.toLocaleLowerCase("vi");
  if (normalized.includes("văn thư đơn vị")) return "Văn thư đơn vị";
  if (normalized.includes("văn thư phòng")) return "Văn thư phòng ban";
  if (normalized.includes("trưởng phòng")) return "Trưởng phòng";
  if (normalized.includes("lãnh đạo")) return "Lãnh đạo đơn vị";
  if (normalized.includes("chuyên viên")) return "Chuyên viên";
  if (normalized.includes("ocr") || normalized.includes("hệ thống")) return "Hệ thống";
  return "Người dùng";
}
