import { useMemo, useRef, useState, useEffect } from "react";
import { api, checkApi, getToken, type ManagedUser, type DepartmentOption, type StoredCertificate } from "../../services/apiClient";
import { AnimatePresence, motion } from "motion/react";
import { useModalDialog } from "../../hooks/useModalDialog";
import {
  Activity,
  BadgeCheck,
  BriefcaseBusiness,
  CheckCircle2,
  Clock3,
  Edit2,
  Eye,
  Filter,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  Plus,
  Save,
  Search,
  Shield,
  Trash2,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import OChon from "../shared/OChon";
import ONhapMatKhau from "../shared/ONhapMatKhau";

type Role = "admin" | "vtdv" | "vtpb" | "tp" | "ld" | "cv";

/**
 * Mô hình hiển thị của màn quản trị — CHỈ gồm những cột bảng `users` thật sự có.
 *
 * Bản cũ còn `employeeCode`, `dateOfBirth`, `gender`, `manager`, `joinedAt`: không
 * cột nào tồn tại trong schema. "Mã cán bộ *" và "Chức vụ *" thậm chí bị bắt buộc
 * nhập nhưng không nằm trong payload gửi lên, lưu xong là mất; `lastLogin` thì
 * viết cứng "—" dù cột `users.last_login_at` có dữ liệu thật.
 */
interface User {
  id: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  role: Role;
  dept: string;
  /** Chức danh nghiệp vụ suy ra từ vai trò (không phải chức vụ trong hồ sơ cán bộ) */
  position: string;
  status: "active" | "inactive";
  lastLogin: string;
  createdAt: string;
}

interface RoleMeta {
  label: string;
  color: string;
  summary: string;
  scopes: string[];
}

const ROLE_META: Record<Role, RoleMeta> = {
  admin: {
    label: "Quản trị viên",
    color: "bg-red-100 text-red-700",
    summary: "Quản trị hệ thống, không tham gia duyệt, ký hoặc phát hành văn bản.",
    scopes: ["Quản lý người dùng và RBAC", "Quản lý phòng ban", "Cấu hình và nhật ký hệ thống"],
  },
  vtdv: {
    label: "Văn thư đơn vị",
    color: "bg-green-100 text-green-700",
    summary: "Tiếp nhận, đăng ký sổ cấp 1 và phát hành văn bản đã ký.",
    scopes: ["Ghi sổ văn bản đến/đi cấp 1", "Cấp số văn bản", "Phát hành và theo dõi nơi nhận"],
  },
  vtpb: {
    label: "Văn thư phòng ban",
    color: "bg-teal-100 text-teal-700",
    summary: "Đăng ký sổ cấp 2 và theo dõi văn bản trong phạm vi phòng ban.",
    scopes: ["Ghi sổ phòng ban/chuyên ngành", "Phân loại hồ sơ nội bộ", "Theo dõi chuyển xử lý trong phòng"],
  },
  tp: {
    label: "Trưởng phòng ban",
    color: "bg-blue-100 text-blue-700",
    summary: "Phân công, duyệt cấp phòng và ký khi có ủy quyền còn hiệu lực.",
    scopes: ["Phân công chuyên viên", "Duyệt và trình lãnh đạo", "Ký số được ủy quyền"],
  },
  ld: {
    label: "Lãnh đạo đơn vị",
    color: "bg-purple-100 text-purple-700",
    summary: "Phê duyệt cuối và ký số theo thẩm quyền của đơn vị.",
    scopes: ["Phê duyệt cấp đơn vị", "Ký số theo thẩm quyền", "Thiết lập ủy quyền ký"],
  },
  cv: {
    label: "Chuyên viên",
    color: "bg-orange-100 text-orange-700",
    summary: "Xử lý công việc được giao, soạn dự thảo và trình cấp phòng.",
    scopes: ["Xử lý văn bản được giao", "Soạn thảo văn bản đi", "Trình Trưởng phòng duyệt"],
  },
};

/** Quy đổi bản ghi từ bảng `users` sang mô hình hiển thị của màn quản trị */
function toDisplayUser(row: ManagedUser): User {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    email: row.email || "",
    phone: row.phone || "",
    role: row.role as Role,
    dept: row.dept || "",
    position: ROLE_POSITION[row.role] || "",
    status: row.isActive ? "active" : "inactive",
    lastLogin: row.lastLoginAt ? new Date(row.lastLoginAt).toLocaleString("vi-VN") : "Chưa đăng nhập lần nào",
    createdAt: row.createdAt ? new Date(row.createdAt).toLocaleDateString("vi-VN") : "",
  };
}

const ROLE_POSITION: Record<string, string> = {
  admin: "Quản trị viên hệ thống",
  vtdv: "Văn thư đơn vị",
  vtpb: "Văn thư phòng ban",
  tp: "Trưởng phòng",
  ld: "Lãnh đạo đơn vị",
  cv: "Chuyên viên",
};

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function InfoItem({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-wide text-gray-400 mb-1">{label}</dt>
      <dd className="flex items-start gap-2 text-sm text-gray-700 break-words">
        {icon && <span className="text-gray-400 mt-0.5 flex-shrink-0">{icon}</span>}
        <span>{value || "—"}</span>
      </dd>
    </div>
  );
}

interface AuditEntry { id: string; timestamp: string; detail: string }

function UserDetailDrawer({ user, certificates, onClose, onEdit }: Readonly<{ user: User; certificates: StoredCertificate[] | null; onClose: () => void; onEdit: (user: User) => void }>) {
  const role = ROLE_META[user.role];
  const dialogRef = useRef<HTMLElement>(null);
  useModalDialog(dialogRef, onClose);

  // Hoạt động gần đây của chính tài khoản này, lấy từ nhật ký hệ thống thật.
  // Lọc theo `actor` (cột actor_name) chứ KHÔNG theo `q`: `q` chỉ soi `detail` và
  // `entity_id`, còn mọi hàng nhật ký đều ghi người thao tác bằng tên hiển thị —
  // tìm theo tên đăng nhập thì hồ sơ nào cũng ra "chưa có hoạt động nào".
  const actorName = user.name || user.username;
  const [activity, setActivity] = useState<AuditEntry[] | null>(null);
  useEffect(() => {
    let huy = false;
    setActivity(null);
    api.fetchAuditLogs({ actor: actorName, limit: 8 })
      .then(({ items }) => {
        if (huy) return;
        setActivity((items as Record<string, unknown>[]).map((row, index) => ({
          id: String(row.id ?? `${user.id}-${index}`),
          timestamp: String(row.timestamp ?? ""),
          detail: String(row.detail ?? row.action ?? ""),
        })));
      })
      .catch(() => { if (!huy) setActivity([]); });
    return () => { huy = true; };
  }, [user.id, actorName]);

  // Chứng thư số THẬT của tài khoản, đọc từ sổ chứng thư trên máy chủ
  const certificateLabel = (() => {
    if (certificates === null) return "Đang đọc sổ chứng thư...";
    const owned = certificates.filter(item => item.ownerUsername === user.username);
    if (owned.length === 0) return "Chưa có chứng thư — sinh tự động ở lần ký số đầu tiên";
    const usable = owned.filter(item => !item.isRevoked);
    if (usable.length === 0) return `${owned[0].serial} · đã thu hồi`;
    const expiry = usable[0].validTo ? new Date(usable[0].validTo).toLocaleDateString("vi-VN") : "không rõ";
    return `${usable[0].serial} · hiệu lực đến ${expiry}`;
  })();

  return (
    <>
      <motion.button
        type="button"
        aria-label="Đóng hồ sơ người dùng"
        className="fixed inset-0 bg-black/40 z-40 cursor-default"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.aside
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Hồ sơ người dùng ${user.name}`}
        className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-xl bg-white shadow-2xl overflow-y-auto"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", damping: 28, stiffness: 280 }}
      >
        <div className="sticky top-0 z-10 bg-white border-b border-gray-100 px-5 py-4 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-gray-900">Hồ sơ người dùng</h2>
            <p className="text-xs text-gray-400 mt-0.5">Tài khoản: {user.username}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEdit(user)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100"
            >
              <Edit2 className="w-3.5 h-3.5" /> Chỉnh sửa
            </button>
            <button type="button" onClick={onClose} className="p-2 rounded-lg text-gray-400 hover:bg-gray-100" aria-label="Đóng">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          <section className="rounded-2xl border border-gray-200 p-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center text-2xl font-bold flex-shrink-0">
                {user.name.split(" ").pop()?.charAt(0)}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-bold text-gray-900">{user.name}</h3>
                <p className="text-sm text-gray-500 mt-0.5">{user.position}</p>
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${role.color}`}>{role.label}</span>
                  <span className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full ${
                    user.status === "active" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${user.status === "active" ? "bg-green-500" : "bg-gray-400"}`} />
                    {user.status === "active" ? "Đang hoạt động" : "Tạm khóa"}
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-gray-200 p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900 mb-4">
              <UserRound className="w-4 h-4 text-blue-600" /> Thông tin cá nhân
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
              <InfoItem label="Họ và tên" value={user.name} />
              <InfoItem label="Điện thoại" value={user.phone} icon={<Phone className="w-3.5 h-3.5" />} />
              <div className="sm:col-span-2">
                <InfoItem label="Email công vụ" value={user.email} icon={<Mail className="w-3.5 h-3.5" />} />
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-gray-200 p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900 mb-4">
              <BriefcaseBusiness className="w-4 h-4 text-blue-600" /> Thông tin công tác
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
              <InfoItem label="Phòng ban" value={user.dept} icon={<MapPin className="w-3.5 h-3.5" />} />
              <InfoItem label="Vai trò nghiệp vụ" value={user.position} />
            </dl>
          </section>

          <section className="rounded-2xl border border-gray-200 p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900 mb-4">
              <KeyRound className="w-4 h-4 text-blue-600" /> Tài khoản và bảo mật
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
              <InfoItem label="Tên đăng nhập" value={user.username} />
              <InfoItem label="Ngày tạo tài khoản" value={user.createdAt} />
              <InfoItem label="Đăng nhập gần nhất" value={user.lastLogin} icon={<Clock3 className="w-3.5 h-3.5" />} />
              {/* Cả hệ thống chỉ có một phương thức đăng nhập; nói theo vai trò
                  ("Mật khẩu + USB Token") là mô tả một thứ không tồn tại. */}
              <InfoItem label="Phương thức xác thực" value="Mật khẩu (bcrypt) + mã xác nhận" />
              <div className="sm:col-span-2">
                <InfoItem label="Chứng thư số" value={certificateLabel} icon={<BadgeCheck className="w-3.5 h-3.5" />} />
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-gray-200 p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900 mb-2">
              <Shield className="w-4 h-4 text-blue-600" /> Phạm vi quyền theo vai trò
            </h3>
            <p className="text-xs leading-5 text-gray-500 mb-3">{role.summary}</p>
            <ul className="space-y-2">
              {role.scopes.map(scope => (
                <li key={scope} className="flex items-start gap-2 text-sm text-gray-700">
                  <CheckCircle2 className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                  {scope}
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border border-gray-200 p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900 mb-4">
              <Activity className="w-4 h-4 text-blue-600" /> Hoạt động gần đây
            </h3>
            {/* Đọc thật từ bảng `audit_logs` theo tên đăng nhập. Trước đây mảng
                này luôn rỗng nên mục "Hoạt động gần đây" là một tiêu đề trống. */}
            {activity === null && <p className="text-sm text-gray-400">Đang đọc nhật ký...</p>}
            {activity?.length === 0 && <p className="text-sm text-gray-400">Chưa có hoạt động nào được ghi nhận cho tài khoản này.</p>}
            <ol className="space-y-3">
              {(activity || []).map(item => (
                <li key={item.id} className="flex items-start gap-3 text-sm text-gray-600">
                  <span className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 flex-shrink-0" />
                  <span><span className="text-gray-400">{item.timestamp}</span> · {item.detail}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </motion.aside>
    </>
  );
}

export default function UserManagement() {
  // Danh sách trống cho tới khi đọc xong bảng `users` — không có dữ liệu mô phỏng đệm sẵn
  const [users, setUsers] = useState<User[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [apiConnected, setApiConnected] = useState(false);
  const [apiMessage, setApiMessage] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  // Sổ chứng thư số trên máy chủ (quản trị viên thấy toàn bộ) — dùng cho hồ sơ
  // người dùng thay cho dòng trạng thái suy ra từ vai trò bằng luật cứng.
  const [certificates, setCertificates] = useState<StoredCertificate[] | null>(null);

  // Nguồn dữ liệu là bảng `users` trong PostgreSQL — cùng bảng mà luồng đăng nhập dùng,
  // nên tài khoản tạo ở đây đăng nhập được ngay (trước đây là hai danh sách tách rời).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!(await checkApi()) || !getToken()) {
        if (!cancelled) setLoadingUsers(false);
        return;
      }
      try {
        const [remoteUsers, remoteDepartments] = await Promise.all([api.fetchUsers(), api.fetchDepartments()]);
        if (cancelled) return;
        setDepartments(remoteDepartments);
        setApiConnected(true);
        setUsers(remoteUsers.map(toDisplayUser));
        api.fetchCertificates()
          .then(list => { if (!cancelled) setCertificates(list); })
          .catch(() => { if (!cancelled) setCertificates([]); });
      } catch (error) {
        console.warn("[users] Không tải được danh sách từ database:", error);
      } finally {
        if (!cancelled) setLoadingUsers(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | Role>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | User["status"]>("all");
  const [showModal, setShowModal] = useState(false);
  const [editUser, setEditUser] = useState<Partial<User> | null>(null);
  const editDialogRef = useRef<HTMLDivElement>(null);
  const [formError, setFormError] = useState("");
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  const filtered = useMemo(() => {
    const query = normalizeText(search);
    return users.filter(user => {
      const searchable = normalizeText([
        user.name,
        user.username,
        user.email,
        user.phone,
        user.dept,
        user.position,
      ].join(" "));
      const matchesSearch = !query || searchable.includes(query);
      const matchesRole = roleFilter === "all" || user.role === roleFilter;
      const matchesStatus = statusFilter === "all" || user.status === statusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  const openNew = () => {
    setEditUser({
      name: "",
      username: "",
      email: "",
      phone: "",
      role: "cv",
      dept: departments[0]?.name || "",
      status: "active",
    });
    setNewUserPassword("");
    setFormError("");
    setShowModal(true);
  };

  const openEdit = (user: User) => {
    setEditUser({ ...user });
    setFormError("");
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditUser(null);
    setFormError("");
  };
  useModalDialog(editDialogRef, closeModal, showModal && Boolean(editUser));

  const save = () => {
    if (!editUser) return;
    const name = editUser.name?.trim() ?? "";
    const username = editUser.username?.trim() ?? "";
    const email = editUser.email?.trim() ?? "";
    const phone = editUser.phone?.trim() ?? "";
    const dept = editUser.dept?.trim() ?? "";

    // Chỉ bắt buộc những trường THẬT SỰ được gửi lên và lưu vào bảng `users`.
    // "Mã cán bộ *" và "Chức vụ *" đã bị gỡ: chúng bị kiểm tra bắt buộc nhưng
    // không có cột nào để lưu, nhập xong là mất.
    if (!name || !username || !email || !dept) {
      setFormError("Vui lòng nhập đủ họ tên, tên đăng nhập, email và phòng ban.");
      return;
    }
    // Mật khẩu mặc định "matkhau123" trước đây được dùng khi để trống ô này —
    // ai cũng đoán được, và tài khoản mới đăng nhập được ngay.
    if (!editUser.id && newUserPassword.trim().length < 6) {
      setFormError("Mật khẩu đăng nhập tối thiểu 6 ký tự — không có mật khẩu mặc định.");
      return;
    }

    const duplicated = users.find(user =>
      user.id !== editUser.id &&
      (normalizeText(user.username) === normalizeText(username) || normalizeText(user.email) === normalizeText(email)),
    );
    if (duplicated) {
      setFormError("Tên đăng nhập hoặc email đã tồn tại trong hệ thống.");
      return;
    }

    // Không có máy chủ thì không thể tạo tài khoản: bản ghi chỉ nằm trong bộ nhớ
    // trang, không đăng nhập được, và biến mất khi tải lại — đó là tài khoản giả.
    if (!apiConnected) {
      setFormError("Chưa kết nối được máy chủ nên không thể tạo hoặc sửa tài khoản.");
      return;
    }

    const role = editUser.role ?? "cv";
    const isActive = (editUser.status ?? "active") === "active";
    const departmentId = departments.find(item => item.name === dept)?.id;

    void (async () => {
      try {
        if (editUser.id) {
          const updated = await api.updateUser(editUser.id, {
            name, email, phone, role, departmentId, isActive,
          });
          setUsers(previous => previous.map(user => (user.id === updated.id ? toDisplayUser(updated) : user)));
          setSelectedUser(previous => (previous?.id === updated.id ? toDisplayUser(updated) : previous));
          setApiMessage(`Đã cập nhật tài khoản ${updated.username} trong cơ sở dữ liệu.`);
        } else {
          const created = await api.createUser({
            username, password: newUserPassword.trim(), name, email, phone, role, departmentId,
          });
          setUsers(previous => [toDisplayUser(created), ...previous]);
          setApiMessage(`Đã tạo tài khoản ${created.username} — đăng nhập được ngay với mật khẩu vừa đặt.`);
        }
        setNewUserPassword("");
        closeModal();
      } catch (error) {
        setFormError(error instanceof Error ? error.message : "Lưu tài khoản thất bại.");
      }
    })();
  };

  /**
   * Đặt lại mật khẩu thay người dùng — đường khôi phục THẬT của hệ thống này.
   * Bản cài chưa nối cổng SMS/email nên luồng OTP tự phục vụ không dùng được;
   * quản trị viên đặt lại rồi báo cho cán bộ là cách duy nhất đi tới nơi.
   */
  const resetPassword = (user: User) => {
    if (!apiConnected) {
      setApiMessage("Chưa kết nối được máy chủ nên không thể đặt lại mật khẩu.");
      return;
    }
    const newPassword = window.prompt(
      `Đặt mật khẩu mới cho tài khoản ${user.username} (tối thiểu 6 ký tự).
`
      + "Hãy chuyển mật khẩu cho cán bộ qua kênh riêng và yêu cầu đổi ngay sau khi đăng nhập.",
      "",
    );
    if (newPassword === null) return;
    if (newPassword.trim().length < 6) {
      setApiMessage("Mật khẩu tối thiểu 6 ký tự — chưa đặt lại.");
      return;
    }
    api.updateUser(user.id, { password: newPassword.trim() })
      .then(() => setApiMessage(`Đã đặt lại mật khẩu cho ${user.username}.`))
      .catch(error => setApiMessage(error instanceof Error ? error.message : "Đặt lại mật khẩu thất bại."));
  };

  const removeUser = (user: User) => {
    if (user.username === "admin") return;
    if (!apiConnected) {
      setApiMessage("Chưa kết nối máy chủ nên không thể thay đổi tài khoản.");
      return;
    }
    const question = `Khóa tài khoản ${user.username}? Tài khoản sẽ không đăng nhập được nhưng vẫn giữ dấu vết nghiệp vụ.`;
    if (!window.confirm(question)) return;

    api.deactivateUser(user.id)
      .then(() => {
        setUsers(previous => previous.map(item => (item.id === user.id ? { ...item, status: "inactive" } : item)));
        setApiMessage(`Đã khóa tài khoản ${user.username}.`);
      })
      .catch(error => setApiMessage(error.message));
    if (selectedUser?.id === user.id) setSelectedUser(null);
  };

  const hasFilters = Boolean(search || roleFilter !== "all" || statusFilter !== "all");

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto">
      {/* CHỈ HIỆN KHI CÓ CHUYỆN CẦN NÓI.

          Dải này trước đây luôn hiện, và khi mọi thứ bình thường thì nó nói "đang
          dùng bảng users trong PostgreSQL" — thông tin của người lập trình, không
          phải của văn thư hay lãnh đạo. Một dải màu thường trực báo điều hiển nhiên
          thì người dùng thôi đọc nó, và đúng lúc nó báo chuyện thật sự quan trọng
          cũng không ai nhìn.

          Câu lỗi cũ còn kèm lệnh docker — người dùng cuối không gõ lệnh đó, cũng
          không có quyền gõ. Nói việc họ làm được: báo cho quản trị hệ thống. */}
      {(!apiConnected || apiMessage) && (
        <div className={`mb-4 rounded-xl border px-4 py-3 text-xs ${apiConnected ? "border-green-200 bg-green-50 text-green-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
          {!apiConnected && (loadingUsers
            ? "Đang tải danh sách tài khoản…"
            : "Chưa kết nối được máy chủ nên chưa hiển thị được danh sách tài khoản. Vui lòng tải lại trang; nếu vẫn không được, báo quản trị hệ thống.")}
          {apiMessage && <span className={`block font-semibold ${!apiConnected ? "mt-1" : ""}`}>{apiMessage}</span>}
        </div>
      )}
      <motion.div
        className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"
        initial={{ y: -15, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
      >
        <div>
          <h1 className="text-xl font-bold text-gray-900">Quản lý người dùng</h1>
          <p className="text-gray-500 text-sm mt-1">Hồ sơ cán bộ, tài khoản đăng nhập và vai trò nghiệp vụ.</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 bg-blue-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700"
        >
          <Plus className="w-4 h-4" /> Thêm người dùng
        </button>
      </motion.div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        {[
          { label: "Tổng tài khoản", value: users.length, icon: UsersRound, color: "bg-blue-100 text-blue-700" },
          { label: "Đang hoạt động", value: users.filter(user => user.status === "active").length, icon: CheckCircle2, color: "bg-green-100 text-green-700" },
          { label: "Tạm khóa", value: users.filter(user => user.status === "inactive").length, icon: KeyRound, color: "bg-gray-100 text-gray-600" },
          { label: "Vai trò nghiệp vụ", value: Object.keys(ROLE_META).length, icon: Shield, color: "bg-purple-100 text-purple-700" },
        ].map((item, index) => (
          <motion.div
            key={item.label}
            className="bg-white border border-gray-200 rounded-xl p-4 flex items-center gap-3"
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: index * 0.05 }}
          >
            <span className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${item.color}`}>
              <item.icon className="w-5 h-5" />
            </span>
            <div>
              <div className="text-xl font-bold text-gray-900">{item.value}</div>
              <div className="text-xs text-gray-500">{item.label}</div>
            </div>
          </motion.div>
        ))}
      </div>

      <motion.div
        className="bg-white rounded-2xl border border-gray-200 overflow-hidden"
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.18 }}
      >
        <div className="p-4 border-b border-gray-100 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1 min-w-0 lg:max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            {/* Ô TÌM, KHÔNG PHẢI Ô TÊN ĐĂNG NHẬP — phải nói rõ với trình duyệt.
                Lỗi thật trên bản chạy: mở "Thêm người dùng", hộp thoại có ô mật
                khẩu, Chrome đi tìm ô chữ để điền tên tài khoản đã lưu và chọn
                đúng ô này — ô tìm kiếm bỗng có chữ "admin", danh sách lọc còn
                một dòng, quản trị viên tưởng hệ thống tự lọc. type="search" và
                autoComplete="off" loại ô này khỏi bộ đoán của trình duyệt; nút X
                sẵn của ô search bị ẩn vì đã có nút X riêng bên phải. */}
            <input
              type="search"
              name="tim-nguoi-dung"
              autoComplete="off"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Tìm họ tên, tài khoản, email, phòng ban..."
              aria-label="Tìm người dùng"
              className="w-full pl-9 pr-9 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 [&::-webkit-search-cancel-button]:hidden"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                aria-label="Xóa nội dung tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Filter className="w-4 h-4 text-gray-400" />
            <OChon
              value={roleFilter}
              onChange={event => setRoleFilter(event.target.value as "all" | Role)}
              className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-600 focus:outline-none"
              aria-label="Lọc theo vai trò"
            >
              <option value="all">Tất cả vai trò</option>
              {(Object.entries(ROLE_META) as [Role, RoleMeta][]).map(([key, value]) => (
                <option key={key} value={key}>{value.label}</option>
              ))}
            </OChon>
            <OChon
              value={statusFilter}
              onChange={event => setStatusFilter(event.target.value as "all" | User["status"])}
              className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-600 focus:outline-none"
              aria-label="Lọc theo trạng thái"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang hoạt động</option>
              <option value="inactive">Tạm khóa</option>
            </OChon>
            {hasFilters && (
              <button
                type="button"
                onClick={() => { setSearch(""); setRoleFilter("all"); setStatusFilter("all"); }}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 px-2 py-2"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
          <span className="text-xs text-gray-400 lg:ml-auto whitespace-nowrap">{filtered.length}/{users.length} tài khoản</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs border-b border-gray-100">
                <th className="text-left px-5 py-3 font-medium">Người dùng</th>
                <th className="text-left px-4 py-3 font-medium">Tài khoản</th>
                <th className="text-left px-4 py-3 font-medium">Vai trò</th>
                <th className="text-left px-4 py-3 font-medium">Phòng ban</th>
                <th className="text-left px-4 py-3 font-medium">Trạng thái</th>
                <th className="text-left px-4 py-3 font-medium">Đăng nhập gần nhất</th>
                <th className="text-center px-4 py-3 font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-14 text-center">
                    <Search className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                    <p className="text-sm text-gray-500">Không tìm thấy người dùng phù hợp.</p>
                    <button
                      type="button"
                      onClick={() => { setSearch(""); setRoleFilter("all"); setStatusFilter("all"); }}
                      className="text-xs text-blue-600 font-medium mt-2 hover:text-blue-700"
                    >
                      Xóa bộ lọc
                    </button>
                  </td>
                </tr>
              ) : filtered.map(user => {
                const role = ROLE_META[user.role];
                return (
                  <tr
                    key={user.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedUser(user)}
                    onKeyDown={event => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedUser(user);
                      }
                    }}
                    className="border-t border-gray-100 hover:bg-blue-50/50 cursor-pointer focus:outline-none focus:bg-blue-50/50"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 bg-blue-100 rounded-xl flex items-center justify-center text-blue-700 font-bold text-sm flex-shrink-0">
                          {user.name.split(" ").pop()?.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-800">{user.name}</p>
                          <p className="text-[11px] text-gray-400 truncate max-w-48">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-700">{user.username}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2.5 py-1 rounded-full font-medium whitespace-nowrap ${role.color}`}>{role.label}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500 max-w-48">{user.dept}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full font-medium whitespace-nowrap ${
                        user.status === "active" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${user.status === "active" ? "bg-green-500" : "bg-gray-400"}`} />
                        {user.status === "active" ? "Hoạt động" : "Tạm khóa"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-400 whitespace-nowrap">{user.lastLogin}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={event => { event.stopPropagation(); setSelectedUser(user); }}
                          className="p-2 hover:bg-blue-100 rounded-lg text-blue-600"
                          title="Xem toàn bộ hồ sơ"
                          aria-label={`Xem hồ sơ ${user.name}`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={event => { event.stopPropagation(); openEdit(user); }}
                          className="p-2 hover:bg-blue-100 rounded-lg text-gray-400 hover:text-blue-600"
                          title="Chỉnh sửa"
                          aria-label={`Chỉnh sửa ${user.name}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={event => { event.stopPropagation(); resetPassword(user); }}
                          className="p-2 hover:bg-amber-100 rounded-lg text-gray-400 hover:text-amber-600"
                          title="Đặt lại mật khẩu cho tài khoản này"
                          aria-label={`Đặt lại mật khẩu ${user.name}`}
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={event => { event.stopPropagation(); removeUser(user); }}
                          disabled={user.id === "1"}
                          className="p-2 hover:bg-red-100 rounded-lg text-gray-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed"
                          title={user.id === "1" ? "Không thể xóa tài khoản quản trị đang dùng" : "Xóa tài khoản"}
                          aria-label={`Xóa ${user.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 text-xs text-gray-500">
          Bấm vào một dòng hoặc biểu tượng <Eye className="w-3.5 h-3.5 inline mx-1" /> để xem toàn bộ hồ sơ người dùng.
        </div>
      </motion.div>

      <AnimatePresence>
        {selectedUser && (
          <UserDetailDrawer
            user={selectedUser}
            certificates={certificates}
            onClose={() => setSelectedUser(null)}
            onEdit={user => openEdit(user)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showModal && editUser && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/45 flex items-center justify-center z-[60] p-4"
            onClick={event => event.target === event.currentTarget && closeModal()}
          >
            <motion.div
              ref={editDialogRef}
              role="dialog"
              aria-modal="true"
              aria-label={editUser.id ? "Chỉnh sửa người dùng" : "Thêm người dùng"}
              initial={{ scale: 0.96, y: 16 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.96, y: 12 }}
              className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="sticky top-0 bg-white z-10 flex items-center justify-between px-6 py-4 border-b border-gray-100">
                <div>
                  <h3 className="font-bold text-gray-900">{editUser.id ? "Chỉnh sửa người dùng" : "Thêm người dùng mới"}</h3>
                  <p className="text-xs text-gray-400 mt-0.5">Thông tin có dấu * là bắt buộc.</p>
                </div>
                <button type="button" onClick={closeModal} className="p-2 hover:bg-gray-100 rounded-lg text-gray-400" aria-label="Đóng">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-gray-600 mb-1.5 block">Họ và tên *</label>
                  <input
                    autoComplete="off"
                    value={editUser.name ?? ""}
                    onChange={event => setEditUser(previous => ({ ...previous, name: event.target.value }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-600 mb-1.5 block">Tên đăng nhập *</label>
                  <input
                    autoComplete="off"
                    value={editUser.username ?? ""}
                    onChange={event => setEditUser(previous => ({ ...previous, username: event.target.value }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                {apiConnected && !editUser.id && (
                  <div>
                    <label className="text-xs font-medium text-gray-600 mb-1.5 block">Mật khẩu đăng nhập *</label>
                    {/* new-password: đây là mật khẩu CẤP CHO TÀI KHOẢN MỚI, không phải
                        mật khẩu của người đang ngồi máy. Thiếu chữ này, Chrome coi cả
                        hộp thoại là biểu mẫu đăng nhập: điền mật khẩu đã lưu của quản
                        trị viên vào ô này, và điền tên tài khoản của họ vào ô chữ gần
                        nhất nó tìm được — chính là ô tìm kiếm phía trên. */}
                    {/* Có con mắt: mật khẩu này phải BÀN GIAO được, mà dãy chấm thì
                        không đọc cho ai, không chép ra giấy được. */}
                    <ONhapMatKhau
                      tenO="mật khẩu cấp cho tài khoản"
                      autoComplete="new-password"
                      value={newUserPassword}
                      onChange={event => setNewUserPassword(event.target.value)}
                      placeholder="Tối thiểu 6 ký tự"
                      className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                    {/* Nói việc NGƯỜI DÙNG cần biết. "Băm bcrypt trên máy chủ" là
                        chuyện của người lập trình; quản trị viên cần biết là phải
                        bàn giao mật khẩu này, và chủ tài khoản sẽ phải đổi. */}
                    <p className="mt-1 text-[11px] text-gray-500">
                      Bàn giao mật khẩu này cho người dùng. Lần đăng nhập đầu tiên họ sẽ
                      được yêu cầu đổi sang mật khẩu riêng.
                    </p>
                  </div>
                )}
                <div>
                  <label className="text-xs font-medium text-gray-600 mb-1.5 block">Email công vụ *</label>
                  <input
                    type="email"
                    autoComplete="off"
                    value={editUser.email ?? ""}
                    onChange={event => setEditUser(previous => ({ ...previous, email: event.target.value }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-600 mb-1.5 block">Số điện thoại</label>
                  <input
                    value={editUser.phone ?? ""}
                    onChange={event => setEditUser(previous => ({ ...previous, phone: event.target.value }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-600 mb-1.5 block">Vai trò *</label>
                  <OChon
                    value={editUser.role ?? "cv"}
                    onChange={event => setEditUser(previous => ({ ...previous, role: event.target.value as Role }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none"
                  >
                    {(Object.entries(ROLE_META) as [Role, RoleMeta][]).map(([key, value]) => (
                      <option key={key} value={key}>{value.label}</option>
                    ))}
                  </OChon>
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-600 mb-1.5 block">Phòng ban *</label>
                  <OChon
                    value={editUser.dept ?? departments[0]?.name ?? ""}
                    onChange={event => setEditUser(previous => ({ ...previous, dept: event.target.value }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none"
                  >
                    {departments.map(department => <option key={department.id}>{department.name}</option>)}
                  </OChon>
                </div>
                {/* Cấu trúc bảng dữ liệu không phải việc của quản trị viên. Điều họ
                    cần biết gọn trong một câu: chức danh suy ra từ vai trò. */}
                <div className="sm:col-span-2 rounded-xl bg-gray-50 border border-gray-200 px-3 py-2.5 text-[11px] leading-5 text-gray-500">
                  Chức danh hiển thị trong hệ thống được suy ra từ vai trò đã chọn.
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-medium text-gray-600 mb-1.5 block">Trạng thái</label>
                  <div className="grid grid-cols-2 gap-3">
                    {(["active", "inactive"] as const).map(status => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setEditUser(previous => ({ ...previous, status }))}
                        className={`border rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                          (editUser.status ?? "active") === status
                            ? status === "active"
                              ? "border-green-300 bg-green-50 text-green-700"
                              : "border-gray-400 bg-gray-100 text-gray-700"
                            : "border-gray-200 text-gray-500 hover:bg-gray-50"
                        }`}
                      >
                        {status === "active" ? "Đang hoạt động" : "Tạm khóa"}
                      </button>
                    ))}
                  </div>
                </div>
                {formError && (
                  <div className="sm:col-span-2 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl px-3 py-2.5">
                    {formError}
                  </div>
                )}
              </div>

              <div className="sticky bottom-0 bg-white px-6 py-4 border-t border-gray-100 flex gap-3">
                <button type="button" onClick={closeModal} className="flex-1 border border-gray-200 text-gray-600 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50">
                  Hủy
                </button>
                <button type="button" onClick={save} className="flex-1 bg-blue-600 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 flex items-center justify-center gap-2">
                  <Save className="w-4 h-4" /> Lưu hồ sơ
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
