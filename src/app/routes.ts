// Bảng định tuyến. Mỗi màn hình nghiệp vụ được nạp trễ (code splitting):
// tài khoản Văn thư không phải tải mã của màn hình Ký số, Lãnh đạo không phải tải
// mã của màn hình Quản trị. Chỉ Trang đăng nhập và Khung ứng dụng là nạp ngay,
// vì luôn cần đến ở lần vẽ đầu tiên.
import type { ComponentType } from "react";
import { createBrowserRouter, redirect } from "react-router";
import LoginPage from "./components/auth/LoginPage";
import AppLayout from "./components/layout/AppLayout";

const KHOA_NAP_LAI = "eoffice.dang-nap-lai-sau-phat-hanh";

/**
 * Bọc một import động thành thuộc tính `lazy` mà react-router hiểu được.
 *
 * Kèm xử lý một tình huống chỉ xảy ra trên bản chạy thật: người dùng mở tab từ
 * trước, quản trị phát hành bản mới, tên tệp tài nguyên đổi theo vân tay nội
 * dung. Tab cũ vẫn giữ index.html cũ nên khi chuyển sang màn hình nạp trễ, nó
 * đi tìm một tệp không còn tồn tại và cả ứng dụng chết với "Failed to fetch
 * dynamically imported module". Người dùng chẳng làm gì sai mà mất việc đang làm.
 *
 * Gặp lỗi nạp mô-đun thì nạp lại trang một lần để lấy index.html mới. Cờ trong
 * sessionStorage chặn vòng lặp nạp lại vô tận nếu nguyên nhân là chuyện khác
 * (mất mạng, máy chủ hỏng) — lần thứ hai sẽ để lỗi nổi lên như bình thường.
 */
const page = (load: () => Promise<{ default: ComponentType }>) => async () => {
  try {
    const nap = await load();
    sessionStorage.removeItem(KHOA_NAP_LAI);
    return { Component: nap.default };
  } catch (loi) {
    if (!sessionStorage.getItem(KHOA_NAP_LAI)) {
      sessionStorage.setItem(KHOA_NAP_LAI, "1");
      window.location.reload();
      // Treo lời hứa để react-router không kịp vẽ màn hình lỗi trước khi nạp lại
      return new Promise<never>(() => {});
    }
    throw loi;
  }
};

// Admin
const AdminDashboard = page(() => import("./components/admin/AdminDashboard"));
const AdminUserManagement = page(() => import("./components/admin/UserManagement"));
const RoleManagement = page(() => import("./components/admin/RoleManagement"));
const OCRManagement = page(() => import("./components/admin/OCRManagement"));
const DepartmentManagement = page(() => import("./components/admin/DepartmentManagement"));
const CertificateManagement = page(() => import("./components/admin/CertificateManagement"));
const AuditLog = page(() => import("./components/admin/AuditLog"));
const SystemSettings = page(() => import("./components/admin/SystemSettings"));

// Văn thư đơn vị
const VTDVDashboard = page(() => import("./components/vtdv/VTDVDashboard"));
const ReceiveDocument = page(() => import("./components/vtdv/ReceiveDocument"));
const VTDVReports = page(() => import("./components/vtdv/VTDVReports"));

// Văn thư phòng ban
const VTPBDashboard = page(() => import("./components/vtpb/VTPBDashboard"));

// Trưởng phòng
const TPDashboard = page(() => import("./components/tp/TPDashboard"));
const ApproveIncoming = page(() => import("./components/tp/ApproveIncoming"));
const ApproveOutgoing = page(() => import("./components/tp/ApproveOutgoing"));
const TeamManagement = page(() => import("./components/tp/TeamManagement"));

// Lãnh đạo
const LDDashboard = page(() => import("./components/ld/LDDashboard"));
const ApproveDocuments = page(() => import("./components/ld/ApproveDocuments"));
const DigitalSign = page(() => import("./components/ld/DigitalSign"));
const AISummary = page(() => import("./components/ld/AISummary"));

// Chuyên viên
const CVDashboard = page(() => import("./components/cv/CVDashboard"));
const CVMyTasks = page(() => import("./components/cv/CVMyTasks"));
const CVDraftDoc = page(() => import("./components/cv/CVDraftDoc"));

// Dùng chung
const SearchSystem = page(() => import("./components/shared/SearchSystem"));
const Profile = page(() => import("./components/shared/Profile"));
const UserSettings = page(() => import("./components/shared/UserSettings"));
const NotificationsPage = page(() => import("./components/shared/NotificationsPage"));
const SigningTracker = page(() => import("./components/shared/SigningTracker"));
const HoSoCongViec = page(() => import("./components/shared/HoSoCongViec"));
const BaoCaoDoChinhXacOcr = page(() => import("./components/shared/BaoCaoDoChinhXacOcr"));
const PublishedDocuments = page(() => import("./components/shared/PublishedDocuments"));
const PublishedDocumentDetail = page(() => import("./components/shared/PublishedDocumentDetail"));
const DepartmentDirectory = page(() => import("./components/shared/DepartmentDirectory"));
const DepartmentDetail = page(() => import("./components/shared/DepartmentDetail"));
const DocumentDetailPage = page(() => import("./components/documents/DocumentDetailPage"));
const NotFoundPage = page(() => import("./components/shared/NotFoundPage"));

export const router = createBrowserRouter([
  { path: "/", Component: LoginPage },
  {
    path: "/",
    Component: AppLayout,
    children: [
      // Admin
      { path: "admin/dashboard", lazy: AdminDashboard },
      { path: "admin/users", lazy: AdminUserManagement },
      { path: "admin/roles", lazy: RoleManagement },
      { path: "admin/departments", lazy: DepartmentManagement },
      { path: "admin/departments/:id", lazy: DepartmentDetail },
      { path: "admin/documents", lazy: SearchSystem },
      { path: "admin/ocr", lazy: OCRManagement },
      { path: "admin/certificates", lazy: CertificateManagement },
      { path: "admin/audit", lazy: AuditLog },
      { path: "admin/settings", lazy: SystemSettings },

      // Văn thư đơn vị (OCRCenter gộp vào ReceiveDocument)
      { path: "vtdv/dashboard", lazy: VTDVDashboard },
      { path: "vtdv/receive", lazy: ReceiveDocument },
      { path: "vtdv/documents", lazy: SearchSystem },
      { path: "vtdv/incoming", loader: () => redirect("/vtdv/documents?direction=incoming&queue=actionable") },
      { path: "vtdv/outgoing", loader: () => redirect("/vtdv/documents?direction=outgoing&queue=actionable") },
      { path: "vtdv/search", loader: () => redirect("/vtdv/documents?queue=all") },
      { path: "vtdv/reports", lazy: VTDVReports },
      { path: "vtdv/departments", lazy: DepartmentDirectory },
      { path: "vtdv/departments/:id", lazy: DepartmentDetail },

      // Văn thư phòng ban
      { path: "vtpb/dashboard", lazy: VTPBDashboard },
      { path: "vtpb/documents", lazy: SearchSystem },
      { path: "vtpb/incoming", loader: () => redirect("/vtpb/documents?direction=incoming&queue=actionable") },
      { path: "vtpb/search", loader: () => redirect("/vtpb/documents?queue=all") },

      // Trưởng phòng
      { path: "tp/dashboard", lazy: TPDashboard },
      { path: "tp/approve-incoming", lazy: ApproveIncoming },
      { path: "tp/approve-outgoing", lazy: ApproveOutgoing },
      { path: "tp/team", lazy: TeamManagement },
      { path: "tp/sign", lazy: DigitalSign },
      { path: "tp/documents", lazy: SearchSystem },
      { path: "tp/search", loader: () => redirect("/tp/documents?queue=all") },
      { path: "tp/ai-summary", lazy: AISummary },

      // Lãnh đạo (Reports gộp vào Dashboard)
      { path: "ld/dashboard", lazy: LDDashboard },
      { path: "ld/approve", lazy: ApproveDocuments },
      { path: "ld/sign", lazy: DigitalSign },
      { path: "ld/ai-summary", lazy: AISummary },
      { path: "ld/documents", lazy: SearchSystem },
      { path: "ld/search", loader: () => redirect("/ld/documents?queue=all") },
      { path: "ld/departments", lazy: DepartmentDirectory },
      { path: "ld/departments/:id", lazy: DepartmentDetail },

      // Chuyên viên
      { path: "cv/dashboard", lazy: CVDashboard },
      { path: "cv/tasks", lazy: CVMyTasks },
      { path: "cv/draft", lazy: CVDraftDoc },
      { path: "cv/documents", lazy: SearchSystem },
      { path: "cv/search", loader: () => redirect("/cv/documents?queue=all") },

      // Dùng chung
      { path: "search", lazy: SearchSystem },
      { path: "profile", lazy: Profile },
      { path: "settings", lazy: UserSettings },
      { path: "notifications", lazy: NotificationsPage },
      { path: ":role/signing-tracker", lazy: SigningTracker },
      { path: ":role/ho-so", lazy: HoSoCongViec },
      { path: ":role/do-chinh-xac-ocr", lazy: BaoCaoDoChinhXacOcr },
      { path: ":role/published", lazy: PublishedDocuments },
      { path: ":role/published/:id", lazy: PublishedDocumentDetail },
      { path: ":role/documents/:direction/:id", lazy: DocumentDetailPage },

      // Đường dẫn không khớp route nào — hiện trang 404 tiếng Việt trong khung
      // ứng dụng, thay cho màn lỗi mặc định của React Router
      { path: "*", lazy: NotFoundPage },
    ],
  },
]);
