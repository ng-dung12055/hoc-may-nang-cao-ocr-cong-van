// Trợ lý tra cứu nội bộ — trả lời bằng dữ liệu thật trong hệ thống.
//
// KHÔNG dùng mô hình ngôn ngữ. Cách làm là so khớp ý định bằng từ khóa tiếng Việt
// (đã bỏ dấu để chịu được cách gõ khác nhau), rồi truy vấn thẳng danh sách công văn,
// nhật ký và hàng đợi OCR đang có. Nhờ vậy câu trả lời luôn kiểm chứng được: mỗi con
// số đều đếm từ bản ghi cụ thể và kèm đường dẫn để người dùng mở ra đối chiếu.

import {
  INBOUND_STATUS_LABELS,
  OUTBOUND_STATUS_LABELS,
  type InboundDoc,
  type OutboundDoc,
} from "../context/DocumentContext";
import type { AuditEntry, OcrJobRecord } from "../context/ActivityContext";
import { parseVietnameseDate } from "./reportData";

export interface AssistantLink {
  label: string;
  to: string;
}

export interface AssistantAnswer {
  /** Câu trả lời chính, viết thành câu hoàn chỉnh */
  text: string;
  /** Các dòng chi tiết (mỗi dòng một bản ghi thật) */
  lines?: string[];
  /** Đường dẫn để mở màn hình liên quan */
  links?: AssistantLink[];
}

export interface AssistantContext {
  role: string;
  userName: string;
  department?: string;
  inbound: InboundDoc[];
  outbound: OutboundDoc[];
  auditLogs: AuditEntry[];
  ocrJobs: OcrJobRecord[];
}

/** Bỏ dấu tiếng Việt và hạ chữ thường để so khớp không phụ thuộc cách gõ */
export function normalize(value: string): string {
  return value
    .toLocaleLowerCase("vi-VN")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .replace(/\s+/g, " ")
    .trim();
}

const startOfToday = () => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};

const isSameDay = (raw: string | undefined, day: Date) => {
  const parsed = parseVietnameseDate(raw);
  if (!parsed) return false;
  return parsed.getFullYear() === day.getFullYear()
    && parsed.getMonth() === day.getMonth()
    && parsed.getDate() === day.getDate();
};

/** Đường dẫn màn hình danh sách công văn theo vai trò đang đăng nhập */
const documentsPath = (role: string) => `/${role}/documents`;
const detailPath = (role: string, direction: "incoming" | "outgoing", id: string) =>
  `/${role}/documents/${direction}/${id}`;

// ─────────────────────────────────────────────────────────────────────────────
// Các ý định trả lời được. Mỗi mục gồm từ khóa nhận biết và hàm dựng câu trả lời.
// ─────────────────────────────────────────────────────────────────────────────

interface Intent {
  id: string;
  /** Câu gợi ý hiển thị cho người dùng bấm nhanh */
  suggestion: string;
  keywords: string[][];
  answer: (context: AssistantContext) => AssistantAnswer;
}

const INTENTS: Intent[] = [
  {
    id: "inbound-today",
    suggestion: "Công văn đến hôm nay",
    keywords: [["cong van den", "van ban den", "den hom nay"], ["hom nay", "trong ngay", "ngay nay"]],
    answer: ({ inbound, role }) => {
      const today = new Date();
      const matched = inbound.filter(doc => isSameDay(doc.receivedDate || doc.date, today));
      if (matched.length === 0) {
        return { text: "Hôm nay chưa có công văn đến nào được tiếp nhận vào hệ thống." };
      }
      return {
        text: `Hôm nay có ${matched.length} công văn đến.`,
        lines: matched.slice(0, 8).map(doc =>
          `${doc.refNo} — ${doc.title} (${doc.from}) · ${INBOUND_STATUS_LABELS[doc.current_status]}`),
        links: [{ label: "Mở danh sách công văn đến", to: `${documentsPath(role)}?direction=incoming` }],
      };
    },
  },
  {
    id: "urgent",
    suggestion: "Việc cần xử lý gấp",
    keywords: [["gap", "khan", "uu tien", "can xu ly"]],
    answer: ({ inbound, role }) => {
      const urgent = inbound.filter(doc =>
        doc.priority === "khan" && !["HOAN_TAT", "LUU_TRU", "TU_CHOI"].includes(doc.current_status));
      if (urgent.length === 0) {
        return { text: "Không có công văn khẩn nào đang chờ xử lý." };
      }
      return {
        text: `Có ${urgent.length} công văn khẩn chưa xử lý xong.`,
        lines: urgent.slice(0, 8).map(doc =>
          `${doc.refNo} — ${doc.title} · ${INBOUND_STATUS_LABELS[doc.current_status]}${doc.assignedStaff ? ` · ${doc.assignedStaff}` : ""}`),
        links: urgent.slice(0, 3).map(doc => ({
          label: `Mở ${doc.refNo}`,
          to: detailPath(role, "incoming", doc.id),
        })),
      };
    },
  },
  {
    id: "my-tasks",
    suggestion: "Việc đang giao cho tôi",
    keywords: [["cua toi", "giao cho toi", "toi phai lam", "viec cua toi"]],
    answer: ({ inbound, outbound, userName, role }) => {
      const mine = inbound.filter(doc =>
        doc.assignedStaff === userName && !["HOAN_TAT", "LUU_TRU"].includes(doc.current_status));
      const toSign = outbound.filter(doc => doc.signer === userName && doc.current_status === "CHO_KY_SO");
      if (mine.length === 0 && toSign.length === 0) {
        return { text: `Hiện không có công văn nào đang chờ ${userName} xử lý.` };
      }
      const lines = [
        ...mine.map(doc => `Đến · ${doc.refNo} — ${doc.title} · ${INBOUND_STATUS_LABELS[doc.current_status]}`),
        ...toSign.map(doc => `Đi · ${doc.refNo} — ${doc.title} · chờ ký số`),
      ];
      return {
        text: `${userName} đang có ${mine.length} công văn đến cần xử lý và ${toSign.length} công văn chờ ký.`,
        lines: lines.slice(0, 8),
        links: toSign.length > 0 ? [{ label: "Mở màn hình ký số", to: `/${role}/sign` }] : undefined,
      };
    },
  },
  {
    id: "ocr-stats",
    suggestion: "Thống kê OCR tuần này",
    keywords: [["ocr", "nhan dang", "quet"], ["thong ke", "tuan", "bao nhieu", "so luot"]],
    answer: ({ ocrJobs }) => {
      const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const recent = ocrJobs.filter(job => job.createdAt >= weekAgo);
      if (recent.length === 0) {
        return { text: "Bảy ngày qua chưa có lượt OCR nào được thực hiện." };
      }
      const withConfidence = recent.filter(job => job.confidence);
      const average = withConfidence.length > 0
        ? Math.round(withConfidence.reduce((sum, job) => sum + (job.confidence || 0), 0) / withConfidence.length)
        : 0;
      const failed = recent.filter(job => job.status === "FAILED").length;
      return {
        text: `Bảy ngày qua có ${recent.length} lượt OCR, độ tin cậy trung bình ${average}%${failed > 0 ? `, ${failed} lượt thất bại` : ""}.`,
        lines: recent.slice(0, 6).map(job =>
          `${job.fileName} · ${job.engine} · ${job.confidence ? `${job.confidence}%` : "—"} · ${(job.durationMs / 1000).toFixed(1)}s`),
        links: [{ label: "Mở quản lý OCR", to: "/admin/ocr" }],
      };
    },
  },
  {
    id: "pending-approval",
    suggestion: "Công văn đang chờ duyệt",
    keywords: [["cho duyet", "chua duyet", "phe duyet", "cho ky"]],
    answer: ({ inbound, outbound, role }) => {
      const waitingIn = inbound.filter(doc => ["CHO_DUYET_LD", "CHO_DUYET_KET_QUA"].includes(doc.current_status));
      const waitingOut = outbound.filter(doc =>
        ["CHO_DUYET_PHONG", "CHO_DUYET_DON_VI", "CHO_KY_SO"].includes(doc.current_status));
      if (waitingIn.length === 0 && waitingOut.length === 0) {
        return { text: "Không còn công văn nào đang chờ duyệt hoặc chờ ký." };
      }
      return {
        text: `Đang chờ xử lý: ${waitingIn.length} công văn đến và ${waitingOut.length} công văn đi.`,
        lines: [
          ...waitingIn.map(doc => `Đến · ${doc.refNo} · ${INBOUND_STATUS_LABELS[doc.current_status]}`),
          ...waitingOut.map(doc => `Đi · ${doc.refNo} · ${OUTBOUND_STATUS_LABELS[doc.current_status]}`),
        ].slice(0, 8),
        links: [{ label: "Mở danh sách công văn", to: documentsPath(role) }],
      };
    },
  },
  {
    id: "activity-today",
    suggestion: "Hoạt động hôm nay trên hệ thống",
    keywords: [["hoat dong", "nhat ky", "audit", "ai vua"], ["hom nay", "gan day", "vua roi"]],
    answer: ({ auditLogs }) => {
      const since = startOfToday();
      const today = auditLogs.filter(log => log.sortKey >= since);
      if (today.length === 0) {
        return { text: "Hôm nay chưa có thao tác nghiệp vụ nào được ghi nhật ký." };
      }
      const byActor = new Map<string, number>();
      for (const log of today) byActor.set(log.actor, (byActor.get(log.actor) || 0) + 1);
      const top = [...byActor.entries()].sort((left, right) => right[1] - left[1]).slice(0, 5);
      return {
        text: `Hôm nay hệ thống ghi nhận ${today.length} thao tác.`,
        lines: top.map(([actor, count]) => `${actor}: ${count} thao tác`),
        links: [{ label: "Mở nhật ký hệ thống", to: "/admin/audit" }],
      };
    },
  },
  {
    id: "signed-count",
    suggestion: "Đã ký số bao nhiêu văn bản",
    keywords: [["ky so", "da ky", "chu ky so"], ["bao nhieu", "thong ke", "so luong", "danh sach"]],
    answer: ({ outbound, role }) => {
      const signed = outbound.filter(doc => doc.digitalSignature);
      if (signed.length === 0) {
        return { text: "Chưa có văn bản nào được ký số trong hệ thống." };
      }
      return {
        text: `Đã có ${signed.length} văn bản được ký số bằng chữ ký RSA-2048.`,
        lines: signed.slice(0, 8).map(doc =>
          `${doc.refNo} — ${doc.title} · người ký ${doc.signer || "—"}`),
        links: [{ label: "Mở sổ theo dõi ký số", to: `/${role}/signing-tracker` }],
      };
    },
  },
];

/** Danh sách gợi ý hiển thị khi mở trợ lý — đúng những gì trợ lý trả lời được */
export const ASSISTANT_SUGGESTIONS = INTENTS.map(intent => intent.suggestion);

/**
 * Tìm công văn theo số hiệu hoặc từ khóa trong trích yếu.
 * Đây là nhánh dự phòng khi câu hỏi không khớp ý định nào ở trên.
 */
function searchDocuments(question: string, context: AssistantContext): AssistantAnswer | null {
  const needle = normalize(question);
  if (needle.length < 3) return null;

  const inboundHits = context.inbound.filter(doc =>
    normalize(doc.refNo).includes(needle) || normalize(doc.title).includes(needle));
  const outboundHits = context.outbound.filter(doc =>
    normalize(doc.refNo).includes(needle) || normalize(doc.title).includes(needle));
  const total = inboundHits.length + outboundHits.length;
  if (total === 0) return null;

  return {
    text: `Tìm thấy ${total} công văn khớp với “${question.trim()}”.`,
    lines: [
      ...inboundHits.map(doc => `Đến · ${doc.refNo} — ${doc.title}`),
      ...outboundHits.map(doc => `Đi · ${doc.refNo} — ${doc.title}`),
    ].slice(0, 8),
    links: [
      ...inboundHits.slice(0, 2).map(doc => ({
        label: `Mở ${doc.refNo}`,
        to: detailPath(context.role, "incoming", doc.id),
      })),
      ...outboundHits.slice(0, 2).map(doc => ({
        label: `Mở ${doc.refNo}`,
        to: detailPath(context.role, "outgoing", doc.id),
      })),
    ],
  };
}

/**
 * Trả lời một câu hỏi bằng dữ liệu thật đang có trong hệ thống.
 *
 * Ý định được chọn theo số nhóm từ khóa khớp được: mỗi ý định khai báo nhiều nhóm,
 * câu hỏi phải chạm ít nhất một từ trong mỗi nhóm thì mới tính là khớp trọn vẹn.
 */
export function answerQuestion(question: string, context: AssistantContext): AssistantAnswer {
  const needle = normalize(question);
  if (!needle) {
    return { text: "Bạn muốn tra cứu điều gì? Có thể chọn một gợi ý bên dưới." };
  }

  let best: { intent: Intent; score: number } | null = null;
  for (const intent of INTENTS) {
    const matchedGroups = intent.keywords.filter(group => group.some(word => needle.includes(word))).length;
    if (matchedGroups < intent.keywords.length) continue;
    const score = matchedGroups * 10 + intent.keywords.flat().filter(word => needle.includes(word)).length;
    if (!best || score > best.score) best = { intent, score };
  }

  if (best) return best.intent.answer(context);

  const found = searchDocuments(question, context);
  if (found) return found;

  return {
    text: "Chưa hiểu câu hỏi này. Trợ lý tra cứu trực tiếp trên dữ liệu công văn của đơn vị, "
      + "nên hãy hỏi về công văn đến/đi, việc cần xử lý, thống kê OCR, ký số hoặc gõ số hiệu văn bản.",
    lines: ASSISTANT_SUGGESTIONS,
  };
}
