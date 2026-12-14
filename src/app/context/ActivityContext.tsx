import { createContext, useContext, useState, useEffect, useMemo, useCallback, ReactNode } from "react";
import type { UserRole } from "./RoleContext";
import { api, checkApi, getToken, syncQuietly } from "../services/apiClient";

// Kho hoạt động hệ thống dùng chung: nhật ký (audit_logs), thông báo (notifications)
// và hàng đợi OCR (ocr_jobs) — ba bảng đã thiết kế ở mục 7 tài liệu kiến trúc.
// Mọi bản ghi ở đây sinh ra từ thao tác thật của người dùng, không phải dữ liệu mẫu.

export type AuditStatus = "success" | "warning" | "error";

export interface AuditEntry {
  id: string;
  /** Nhãn thời gian hiển thị */
  timestamp: string;
  /** Mốc thời gian để sắp xếp (epoch ms) */
  sortKey: number;
  actor: string;
  roleLabel: string;
  action: string;
  entityType: "DOCUMENT" | "USER" | "SYSTEM" | "CERTIFICATE" | "OCR";
  entityId: string;
  detail: string;
  status: AuditStatus;
}

export type NotificationType = "document" | "ai" | "deadline" | "security" | "system";

export interface AppNotification {
  id: string;
  createdAt: number;
  timeLabel: string;
  recipientRole: UserRole;
  /** Nếu có: chỉ đúng người này nhận (chuyên viên được giao, người được giao ký) */
  recipientName?: string;
  type: NotificationType;
  title: string;
  description: string;
  target?: string;
  read: boolean;
}

export interface OcrJobRecord {
  id: string;
  createdAt: number;
  timestamp: string;
  fileName: string;
  documentRef?: string;
  engine: string;
  status: "COMPLETED" | "FAILED";
  confidence?: number;
  durationMs: number;
  extractedFieldCount: number;
  triggeredBy: string;
  error?: string;
  /** Toàn văn OCR đọc được — lưu vào `ocr_results` để tra cứu và hậu kiểm */
  rawText?: string;
  /** Các trường MÁY bóc tách, tách bạch với giá trị văn thư đã đối soát */
  extractedFields?: Record<string, string>;
  /** Công văn và tệp gắn với lượt OCR này (điền khóa ngoại trong database) */
  documentAppId?: string;
  fileId?: string;
}

interface ActivityContextValue {
  auditLogs: AuditEntry[];
  /** Tổng số bản ghi nhật ký trên máy chủ (có thể lớn hơn số đang tải) */
  auditTotal: number;
  loadMoreAuditLogs: () => Promise<void>;
  notifications: AppNotification[];
  ocrJobs: OcrJobRecord[];
  recordAudit: (entry: Omit<AuditEntry, "id" | "timestamp" | "sortKey"> & { timestamp?: string; sortKey?: number }) => void;
  pushNotification: (item: Omit<AppNotification, "id" | "createdAt" | "timeLabel" | "read">) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: (role: UserRole, name?: string) => void;
  recordOcrJob: (job: Omit<OcrJobRecord, "id" | "createdAt" | "timestamp">) => void;
  /**
   * Nạp nhật ký/thông báo suy ra từ lịch sử xử lý của bộ công văn VỪA được nạp nền.
   * Chỉ gọi ngay sau `POST /documents/bootstrap` — công văn phát sinh từ thao tác
   * thật đã có nhật ký do `emitWorkflowEvent` ghi trực tiếp, dựng lại từ lịch sử
   * chỉ tạo thêm bản sao của chính những sự kiện đó.
   */
  seedFromWorkflow: (entries: AuditEntry[], notifications: AppNotification[]) => void;
  /** Đồng bộ hai chiều với database sau khi đăng nhập (có token) */
  syncWithDatabase: () => Promise<void>;
}

const ActivityContext = createContext<ActivityContextValue | null>(null);

const AUDIT_KEY = "eoffice.audit-logs.v1";
/** Số bản ghi nhật ký nạp mỗi lượt; màn Nhật ký có nút nạp thêm trang cũ hơn. */
const AUDIT_PAGE_SIZE = 200;
const NOTIFICATION_KEY = "eoffice.notifications.v1";
const OCR_JOB_KEY = "eoffice.ocr-jobs.v1";

const MAX_AUDIT = 400;
const MAX_NOTIFICATIONS = 200;
const MAX_OCR_JOBS = 100;

function loadStored<T>(key: string, fallback: T[]): T[] {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function persist(key: string, value: unknown[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Hết quota hoặc chế độ riêng tư: giữ dữ liệu in-memory
  }
}

export function formatTimestamp(date: Date): string {
  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function relativeTime(createdAt: number): string {
  const diffMinutes = Math.floor((Date.now() - createdAt) / 60000);
  if (diffMinutes < 1) return "Vừa xong";
  if (diffMinutes < 60) return `${diffMinutes} phút trước`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Hôm qua";
  if (diffDays < 30) return `${diffDays} ngày trước`;
  return new Date(createdAt).toLocaleDateString("vi-VN");
}

let sequence = 0;
const nextId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(sequence++).toString(36)}`;

export function ActivityProvider({ children }: { readonly children: ReactNode }) {
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>(() => loadStored<AuditEntry>(AUDIT_KEY, []));
  // Tổng số bản ghi trên máy chủ — dùng để biết còn trang sau hay không
  const [auditTotal, setAuditTotal] = useState(0);
  const [notifications, setNotifications] = useState<AppNotification[]>(() => loadStored<AppNotification>(NOTIFICATION_KEY, []));
  const [ocrJobs, setOcrJobs] = useState<OcrJobRecord[]>(() => loadStored<OcrJobRecord>(OCR_JOB_KEY, []));

  useEffect(() => persist(AUDIT_KEY, auditLogs), [auditLogs]);
  useEffect(() => persist(NOTIFICATION_KEY, notifications), [notifications]);
  useEffect(() => persist(OCR_JOB_KEY, ocrJobs), [ocrJobs]);

  // Việc đồng bộ với database do syncWithDatabase() thực hiện sau khi đăng nhập
  // (khi đã có JWT) — xem DocumentProvider.

  const recordAudit = useCallback<ActivityContextValue["recordAudit"]>((entry) => {
    const now = new Date();
    const full: AuditEntry = {
      id: nextId("audit"),
      timestamp: entry.timestamp ?? formatTimestamp(now),
      sortKey: entry.sortKey ?? now.getTime(),
      ...entry,
    };
    setAuditLogs(current => [full, ...current].slice(0, MAX_AUDIT));
    syncQuietly(() => api.saveAuditLogs([full]));
  }, []);

  const pushNotification = useCallback<ActivityContextValue["pushNotification"]>((item) => {
    const createdAt = Date.now();
    const full: AppNotification = {
      id: nextId("notif"),
      createdAt,
      timeLabel: formatTimestamp(new Date(createdAt)),
      read: false,
      ...item,
    };
    setNotifications(current => [full, ...current].slice(0, MAX_NOTIFICATIONS));
    syncQuietly(() => api.saveNotifications([full]));
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications(current => current.map(item => (item.id === id ? { ...item, read: true } : item)));
    syncQuietly(() => api.markNotificationsRead([id]));
  }, []);

  const markAllNotificationsRead = useCallback((role: UserRole, name?: string) => {
    setNotifications(current => {
      const affected = current
        .filter(item => item.recipientRole === role && (!item.recipientName || item.recipientName === name) && !item.read)
        .map(item => item.id);
      if (affected.length > 0) syncQuietly(() => api.markNotificationsRead(affected));
      return current.map(item =>
        item.recipientRole === role && (!item.recipientName || item.recipientName === name)
          ? { ...item, read: true }
          : item,
      );
    });
  }, []);

  const recordOcrJob = useCallback<ActivityContextValue["recordOcrJob"]>((job) => {
    const createdAt = Date.now();
    const full: OcrJobRecord = {
      id: nextId("ocr"),
      createdAt,
      timestamp: formatTimestamp(new Date(createdAt)),
      ...job,
    };
    setOcrJobs(current => [full, ...current].slice(0, MAX_OCR_JOBS));
    syncQuietly(() => api.saveOcrJob(full));
  }, []);

  const seedFromWorkflow = useCallback<ActivityContextValue["seedFromWorkflow"]>((entries, seedNotifications) => {
    // Hợp nhất với những bản ghi đã phát sinh trước đó (ví dụ sự kiện đăng nhập)
    // thay vì bỏ qua — nếu bỏ qua thì toàn bộ lịch sử nền sẽ không được ghi.
    setAuditLogs(current => {
      const existing = new Set(current.map(item => item.id));
      const fresh = entries.filter(item => !existing.has(item.id));
      if (fresh.length === 0) return current;
      syncQuietly(() => api.saveAuditLogs(fresh));
      return [...current, ...fresh].sort((left, right) => right.sortKey - left.sortKey).slice(0, MAX_AUDIT);
    });
    setNotifications(current => {
      const existing = new Set(current.map(item => item.id));
      const fresh = seedNotifications.filter(item => !existing.has(item.id));
      if (fresh.length === 0) return current;
      syncQuietly(() => api.saveNotifications(fresh));
      return [...current, ...fresh].sort((left, right) => right.createdAt - left.createdAt).slice(0, MAX_NOTIFICATIONS);
    });
  }, []);

  /** Vai trò của phiên hiện tại, đọc từ bộ nhớ phiên (context vai trò nằm ngoài provider này) */
  function readSessionRole(): string | null {
    try {
      // Mỗi trình duyệt một phiên, nằm ở kho chung (xem apiClient.sessionStore).
      // Đọc sai kho thì hàm này trả null — quản trị viên bị coi là không phải quản
      // trị viên nên nhật ký hệ thống không bao giờ được tải về, màn Nhật ký hiện
      // đúng một dòng dù database có hàng nghìn bản ghi.
      return window.localStorage.getItem("eoffice.session.v1");
    } catch {
      return null;
    }
  }

  /**
   * Đồng bộ với database sau khi đăng nhập: lấy nhật ký, thông báo và phiên OCR
   * của người đang đăng nhập về làm nguồn chính.
   */
  const syncWithDatabase = useCallback(async () => {
    if (!(await checkApi()) || !getToken()) return;
    try {
      // Nhật ký hệ thống chỉ quản trị viên đọc được. Kiểm tra vai trò TRƯỚC khi gọi
      // thay vì gọi rồi nuốt lỗi — cách cũ sinh một lỗi 403 đỏ trên console ở mọi
      // lần đăng nhập của năm vai trò còn lại, làm nhiễu khi soi lỗi thật.
      const isAdmin = readSessionRole() === "admin";
      const [auditResult, notificationResult, jobResult] = await Promise.allSettled([
        isAdmin ? api.fetchAuditLogs({ limit: AUDIT_PAGE_SIZE }) : Promise.resolve({ items: [], total: 0 }),
        api.fetchNotifications(),
        api.fetchOcrJobs(),
      ]);
      if (jobResult.status === "fulfilled") setOcrJobs(jobResult.value as OcrJobRecord[]);
      if (auditResult.status === "fulfilled") {
        const { items, total } = auditResult.value as { items: AuditEntry[]; total: number };
        if (items.length > 0) setAuditLogs(items);
        setAuditTotal(total);
      }
      const remoteNotifications = notificationResult.status === "fulfilled"
        ? (notificationResult.value as AppNotification[])
        : [];
      // Danh sách rỗng KHÔNG có nghĩa là "database còn trống": /notifications lọc theo
      // vai trò và tên người nhận, nên một chuyên viên vừa xử lý hết việc cũng nhận về
      // mảng rỗng. Trước đây chỗ này suy ra "chưa seed" rồi bắt DocumentProvider dựng
      // lại nhật ký từ lịch sử công văn — mỗi bước workflow đã được emitWorkflowEvent
      // ghi trực tiếp lại có thêm một bản sao audit-seed-*, tức nhật ký kiểm toán tự
      // nhân đôi sau mỗi lần đăng nhập của người đang rảnh việc.
      if (remoteNotifications.length > 0) setNotifications(remoteNotifications);
    } catch (error) {
      console.warn("[activity] Đồng bộ database thất bại:", error);
    }
  }, []);

  /** Chỉ lấy thông báo — cho nạp định kỳ, nhẹ hơn syncWithDatabase. */
  const dongBoThongBao = useCallback(async () => {
    if (!getToken() || !(await checkApi())) return;
    try {
      const moi = (await api.fetchNotifications()) as AppNotification[];
      if (moi.length > 0) setNotifications(moi);
    } catch {
      // Mạng chập chờn thì 45 giây sau nạp tiếp
    }
  }, []);

  // Chuông thông báo trước đây chỉ đổ đầy lúc đăng nhập; công văn trình lên sau đó
  // thì người nhận không biết cho tới khi tải lại trang (List bug P2 #24, #20).
  useEffect(() => {
    const nap = () => { if (document.visibilityState === "visible") void dongBoThongBao(); };
    const dinhKy = window.setInterval(nap, 45_000);
    document.addEventListener("visibilitychange", nap);
    return () => {
      window.clearInterval(dinhKy);
      document.removeEventListener("visibilitychange", nap);
    };
  }, [dongBoThongBao]);

  /** Nạp thêm một trang nhật ký cũ hơn và nối vào cuối danh sách. */
  const loadMoreAuditLogs = useCallback(async () => {
    const { items, total } = await api.fetchAuditLogs({ limit: AUDIT_PAGE_SIZE, offset: auditLogs.length });
    setAuditTotal(total);
    setAuditLogs(current => {
      const daCo = new Set(current.map(entry => entry.id));
      return [...current, ...(items as AuditEntry[]).filter(entry => !daCo.has(entry.id))];
    });
  }, [auditLogs.length]);

  const value = useMemo(
    () => ({
      auditLogs,
      auditTotal,
      loadMoreAuditLogs,
      notifications,
      ocrJobs,
      syncWithDatabase,
      recordAudit,
      pushNotification,
      markNotificationRead,
      markAllNotificationsRead,
      recordOcrJob,
      seedFromWorkflow,
    }),
    [auditLogs, auditTotal, loadMoreAuditLogs, notifications, ocrJobs, recordAudit, pushNotification, markNotificationRead, markAllNotificationsRead, recordOcrJob, seedFromWorkflow, syncWithDatabase],
  );

  return <ActivityContext.Provider value={value}>{children}</ActivityContext.Provider>;
}

export function useActivity() {
  const context = useContext(ActivityContext);
  if (!context) throw new Error("useActivity must be used within ActivityProvider");
  return context;
}

/** Thông báo mà người dùng hiện tại được phép nhận */
export function notificationsForUser(items: AppNotification[], role?: UserRole, name?: string) {
  if (!role) return [];
  return items.filter(item => item.recipientRole === role && (!item.recipientName || item.recipientName === name));
}
