import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useModalDialog } from "../../hooks/useModalDialog";
import {
  Building2,
  Download,
  Edit2,
  Eye,
  FileCheck2,
  Filter,
  Mail,
  Plus,
  Save,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useNavigate } from "react-router";
import {
  type Department,
  getDepartmentHead,
  useDepartments,
  normalizeDepartmentSearch,
} from "../shared/departmentData";
import { useDocuments } from "../../context/DocumentContext";
import { api, type DepartmentOption, type DirectoryEntry } from "../../services/apiClient";
import { peopleInDepartment, useDirectory } from "../../services/directory";
import { departmentPublishedDocuments } from "../../utils/departmentStats";
import OChon from "../shared/OChon";

type DepartmentFormValue = Pick<
  Department,
  | "name"
  | "code"
  | "type"
  | "active"
  | "description"
  | "email"
  | "phone"
  | "extension"
  | "address"
> & {
  /**
   * id cán bộ được chỉ định làm trưởng phòng, ghi vào `departments.manager_user_id`.
   * Trước đây đây là ô nhập tự do `headName`: tên nhập vào không nằm trong payload
   * gửi lên, PATCH /departments cũng không nhận, nên lưu xong là biến mất và màn
   * hình lại suy ngược trưởng phòng từ người có vai trò `tp`.
   */
  managerUserId: string;
};

function formValue(department?: Department): DepartmentFormValue {
  return {
    name: department?.name || "",
    code: department?.code || "",
    type: department?.type || "Chuyên môn",
    active: department?.active ?? true,
    description: department?.description || "",
    email: department?.email || "",
    phone: department?.phone || "",
    extension: department?.extension || "",
    address: department?.address || "",
    managerUserId: department?.headId || "",
  };
}

function DepartmentForm({
  department,
  candidates,
  onSave,
  onClose,
}: Readonly<{
  department?: Department;
  /** Cán bộ có thể chọn làm trưởng phòng — danh bạ thật của phòng này */
  candidates: DirectoryEntry[];
  onSave: (value: DepartmentFormValue) => void;
  onClose: () => void;
}>) {
  const [form, setForm] = useState<DepartmentFormValue>(() => formValue(department));
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalDialog(dialogRef, onClose);

  const update = <K extends keyof DepartmentFormValue>(key: K, value: DepartmentFormValue[K]) => {
    setForm(current => ({ ...current, [key]: value }));
  };

  const submit = () => {
    if (!form.name.trim() || !form.code.trim()) {
      setError("Tên và mã phòng ban là thông tin bắt buộc.");
      return;
    }
    onSave({ ...form, name: form.name.trim(), code: form.code.trim().toUpperCase() });
  };

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="department-form-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-gray-200 bg-white shadow-2xl"
        initial={{ scale: 0.96, y: 14 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.96, y: 10 }}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-100 bg-white px-5 py-4">
          <div>
            <h2 id="department-form-title" className="text-base font-bold text-gray-900">
              {department ? "Chỉnh sửa phòng ban" : "Thêm phòng ban"}
            </h2>
            <p className="mt-0.5 text-xs text-gray-400">Cập nhật hồ sơ tổ chức và thông tin liên hệ</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            aria-label="Đóng biểu mẫu"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_160px]">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-gray-600">
                Tên phòng ban <span className="text-red-500">*</span>
              </span>
              <input
                autoFocus
                value={form.name}
                onChange={event => update("name", event.target.value)}
                className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-gray-600">
                Mã phòng ban <span className="text-red-500">*</span>
              </span>
              <input
                value={form.code}
                onChange={event => update("code", event.target.value.toUpperCase())}
                className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 font-mono text-sm font-semibold text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-gray-600">Loại đơn vị</span>
              <OChon
                value={form.type}
                onChange={event => update("type", event.target.value as Department["type"])}
                className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-blue-400"
              >
                <option>Chuyên môn</option>
                <option>Hành chính</option>
                <option>Tham mưu</option>
                <option>Hỗ trợ</option>
              </OChon>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-gray-600">Trưởng phòng</span>
              <OChon
                value={form.managerUserId}
                onChange={event => update("managerUserId", event.target.value)}
                className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="">— Chưa chỉ định —</option>
                {candidates.map(person => (
                  <option key={person.id} value={person.id}>{person.name} ({person.username})</option>
                ))}
              </OChon>
              <span className="mt-1 block text-[11px] text-gray-400">
                Chọn từ danh bạ cán bộ thật; lựa chọn được ghi vào cột manager_user_id của phòng ban.
              </span>
            </label>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-gray-600">Chức năng chính</span>
            <textarea
              value={form.description}
              onChange={event => update("description", event.target.value)}
              rows={3}
              placeholder="Mô tả ngắn chức năng, nhiệm vụ của phòng ban"
              className="w-full resize-none rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm leading-5 text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
            />
          </label>

          <div>
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-400">Thông tin liên hệ</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-gray-600">Email phòng ban</span>
                <input
                  type="email"
                  value={form.email}
                  onChange={event => update("email", event.target.value)}
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                />
              </label>
              <div className="grid grid-cols-[minmax(0,1fr)_100px] gap-3">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-gray-600">Điện thoại</span>
                  <input
                    value={form.phone}
                    onChange={event => update("phone", event.target.value)}
                    className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-gray-600">Máy lẻ</span>
                  <input
                    value={form.extension}
                    onChange={event => update("extension", event.target.value)}
                    className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                  />
                </label>
              </div>
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-xs font-semibold text-gray-600">Vị trí làm việc</span>
                <input
                  value={form.address}
                  onChange={event => update("address", event.target.value)}
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                />
              </label>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
            <span>
              <span className="block text-sm font-semibold text-gray-700">Trạng thái hoạt động</span>
              <span className="mt-0.5 block text-xs text-gray-400">Phòng ban ngừng hoạt động vẫn được giữ trong hồ sơ</span>
            </span>
            <input
              type="checkbox"
              checked={form.active}
              onChange={event => update("active", event.target.checked)}
              className="h-4 w-4 accent-blue-600"
            />
          </label>

          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{error}</p>}
        </div>

        <div className="sticky bottom-0 flex justify-end gap-3 border-t border-gray-100 bg-white px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={submit}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            Lưu phòng ban
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function csvCell(value: string | number) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

function exportCSV(departments: Department[]) {
  const rows = [
    ["Tên phòng ban", "Mã", "Trưởng phòng", "Nhân sự", "Loại", "Email", "Trạng thái"],
    ...departments.map(department => [
      department.name,
      department.code,
      getDepartmentHead(department)?.name || "Chưa phân công",
      department.members.length,
      department.type,
      department.email,
      department.active ? "Hoạt động" : "Ngừng hoạt động",
    ]),
  ];
  const csv = `\uFEFF${rows.map(row => row.map(csvCell).join(",")).join("\n")}`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "danh-sach-phong-ban.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export default function DepartmentManagement() {
  const { outbound } = useDocuments();
  const navigate = useNavigate();
  // Nguồn sự thật là bảng `departments` trên máy chủ, không còn localStorage
  const { departments, loading: loadingDepartments, reload: reloadDepartments } = useDepartments();
  // Danh bạ cán bộ thật để chọn trưởng phòng (bảng `users`)
  const directory = useDirectory();
  const [saveError, setSaveError] = useState("");
  // Giữ bản ghi gốc từ máy chủ để biết id thật khi sửa/vô hiệu hóa
  const [departmentRows, setDepartmentRows] = useState<DepartmentOption[]>([]);
  const refreshDepartmentRows = useCallback(async () => {
    try {
      setDepartmentRows(await api.fetchDepartments());
    } catch {
      // Không đọc được thì giữ danh sách cũ
    }
  }, []);
  useEffect(() => { void refreshDepartmentRows(); }, [refreshDepartmentRows]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("Tất cả");
  const [statusFilter, setStatusFilter] = useState("Tất cả");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Department | undefined>();

  const filtered = useMemo(() => {
    const query = normalizeDepartmentSearch(search);
    return departments.filter(department => {
      const head = getDepartmentHead(department);
      const searchable = normalizeDepartmentSearch(
        [department.name, department.code, head?.name, department.email].filter(Boolean).join(" "),
      );
      const matchesSearch = !query || searchable.includes(query);
      const matchesType = typeFilter === "Tất cả" || department.type === typeFilter;
      const matchesStatus =
        statusFilter === "Tất cả" ||
        (statusFilter === "Hoạt động" ? department.active : !department.active);
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [departments, search, statusFilter, typeFilter]);

  const openForm = (department?: Department) => {
    setEditing(department);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditing(undefined);
  };

  const saveDepartment = async (value: DepartmentFormValue) => {
    setSaveError("");
    try {
      // Chỉ gửi đúng những gì bảng `departments` có cột để lưu; danh sách thành
      // viên và trưởng phòng đều được máy chủ trả về lại ở lần đọc kế tiếp, không
      // dựng thêm bản ghi thành viên ảo trong bộ nhớ trang như bản cũ.
      const payload = {
        code: value.code, name: value.name, description: value.description,
        type: value.type, email: value.email, phone: value.phone,
        extension: value.extension, address: value.address,
        establishedDate: editing?.establishedDate || new Date().toLocaleDateString("vi-VN"),
        functions: editing?.functions || [],
        isActive: value.active,
        managerUserId: value.managerUserId,
      };
      const existingRow = departmentRows.find(row => row.code === value.code);
      if (existingRow) await api.updateDepartment(existingRow.id, payload);
      else await api.createDepartment(payload);
      await reloadDepartments();
      await refreshDepartmentRows();
      closeForm();
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "Không lưu được phòng ban lên máy chủ");
    }
  };

  const deleteDepartment = async (department: Department) => {
    if (!window.confirm(
      `Vô hiệu hóa ${department.name}? Phòng ban sẽ không hiện ở form tạo tài khoản nữa, `
      + "nhưng hồ sơ cũ vẫn giữ nguyên tên phòng để không mất dấu vết nghiệp vụ.",
    )) return;
    setSaveError("");
    try {
      const row = departmentRows.find(item => item.code === department.code);
      if (!row) throw new Error("Không tìm thấy phòng ban trên máy chủ");
      await api.deleteDepartment(row.id);
      await reloadDepartments();
      await refreshDepartmentRows();
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "Không vô hiệu hóa được phòng ban");
    }
  };

  const stats = [
    {
      label: "Tổng phòng ban",
      value: departments.length,
      icon: Building2,
      color: "bg-blue-100 text-blue-600",
    },
    {
      label: "Đang hoạt động",
      value: departments.filter(department => department.active).length,
      icon: Building2,
      color: "bg-emerald-100 text-emerald-600",
    },
    {
      label: "Tổng nhân sự",
      value: departments.reduce((total, department) => total + department.members.length, 0),
      icon: Users,
      color: "bg-purple-100 text-purple-600",
    },
    {
      label: "Văn bản đã phát hành",
      value: departments.reduce(
        (total, department) => total + departmentPublishedDocuments(department.name, outbound).length,
        0,
      ),
      icon: FileCheck2,
      color: "bg-amber-100 text-amber-600",
    },
  ];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <motion.header
        className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        initial={{ y: -12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
      >
        <div>
          <h1 className="text-xl font-bold text-gray-900">Quản lý phòng ban</h1>
          <p className="mt-1 text-sm text-gray-500">
            Cơ cấu tổ chức, nhân sự phụ trách và dữ liệu phát hành theo phòng ban
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportCSV(filtered)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-600 hover:bg-gray-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Xuất danh sách
          </button>
          <button
            type="button"
            onClick={() => openForm()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Thêm phòng ban
          </button>
        </div>
      </motion.header>

      {saveError && (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{saveError}</p>
      )}
      {loadingDepartments && departments.length === 0 && (
        <p className="mb-4 text-sm text-gray-500">Đang đọc danh sách phòng ban từ máy chủ…</p>
      )}

      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <motion.div
              key={stat.label}
              className="rounded-xl border border-gray-200 bg-white p-4"
              initial={{ y: 12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: index * 0.05 }}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                  <p className="mt-1 text-sm font-medium text-gray-500">{stat.label}</p>
                </div>
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${stat.color}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
              </div>
            </motion.div>
          );
        })}
      </div>

      <motion.section
        className="overflow-hidden rounded-xl border border-gray-200 bg-white"
        initial={{ y: 14, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.12 }}
      >
        <div className="flex flex-col gap-3 border-b border-gray-100 p-4 lg:flex-row lg:items-center">
          <label className="relative block min-w-0 flex-1 lg:max-w-md">
            <span className="sr-only">Tìm kiếm phòng ban</span>
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Tìm tên, mã, trưởng phòng hoặc email..."
              className="h-10 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-sm text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <Filter className="h-4 w-4 text-gray-400" aria-hidden="true" />
            <label>
              <span className="sr-only">Lọc theo loại phòng ban</span>
              <OChon
                value={typeFilter}
                onChange={event => setTypeFilter(event.target.value)}
                className="h-10 rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-600 outline-none focus:border-blue-400"
              >
                <option>Tất cả</option>
                <option>Chuyên môn</option>
                <option>Hành chính</option>
                <option>Tham mưu</option>
                <option>Hỗ trợ</option>
              </OChon>
            </label>
            <label>
              <span className="sr-only">Lọc theo trạng thái</span>
              <OChon
                value={statusFilter}
                onChange={event => setStatusFilter(event.target.value)}
                className="h-10 rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-600 outline-none focus:border-blue-400"
              >
                <option>Tất cả</option>
                <option>Hoạt động</option>
                <option>Ngừng hoạt động</option>
              </OChon>
            </label>
          </div>
          <span className="text-xs text-gray-400 lg:ml-auto" aria-live="polite">
            {filtered.length} kết quả
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50 text-xs text-gray-500">
                <th className="px-5 py-3 text-left font-semibold">Phòng ban</th>
                <th className="px-4 py-3 text-left font-semibold">Trưởng phòng</th>
                <th className="px-4 py-3 text-left font-semibold">Liên hệ</th>
                <th className="px-4 py-3 text-left font-semibold">Nhân sự</th>
                <th className="px-4 py-3 text-left font-semibold">Văn bản phát hành</th>
                <th className="px-4 py-3 text-left font-semibold">Trạng thái</th>
                <th className="px-4 py-3 text-center font-semibold">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((department, index) => {
                const head = getDepartmentHead(department);
                return (
                  <motion.tr
                    key={department.id}
                    tabIndex={0}
                    role="link"
                    aria-label={`Xem chi tiết ${department.name}`}
                    onClick={() => navigate(`/admin/departments/${department.id}`)}
                    onKeyDown={event => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        navigate(`/admin/departments/${department.id}`);
                      }
                    }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: index * 0.025 }}
                    className="cursor-pointer border-t border-gray-100 outline-none transition-colors hover:bg-blue-50/40 focus-visible:bg-blue-50/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-600">
                          <Building2 className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <p className="font-semibold text-gray-800">{department.name}</p>
                          <p className="mt-0.5 text-xs text-gray-400">
                            {department.code} · {department.type}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-gray-700">{head?.name || "Chưa phân công"}</p>
                      <p className="mt-0.5 text-xs text-gray-400">{head?.position || "—"}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="flex items-center gap-1.5 text-xs text-gray-600">
                        <Mail className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
                        {department.email || "Chưa cập nhật"}
                      </p>
                      <p className="mt-1 text-xs text-gray-400">
                        {department.phone || "—"}
                        {department.extension ? ` · máy lẻ ${department.extension}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-gray-700">
                        <Users className="h-4 w-4 text-gray-400" aria-hidden="true" />
                        {department.members.length}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-semibold text-gray-700">{departmentPublishedDocuments(department.name, outbound).length}</span>
                      <p className="mt-0.5 text-xs text-gray-400">đã phát hành</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={async event => {
                          event.stopPropagation();
                          const row = departmentRows.find(item => item.code === department.code);
                          if (!row) return;
                          try {
                            await api.updateDepartment(row.id, { isActive: !department.active });
                            await reloadDepartments();
                            await refreshDepartmentRows();
                          } catch (cause) {
                            setSaveError(cause instanceof Error ? cause.message : "Không đổi được trạng thái phòng ban");
                          }
                        }}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                          department.active
                            ? "bg-green-100 text-green-700 hover:bg-green-200"
                            : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                        }`}
                        aria-label={`Chuyển trạng thái ${department.name}`}
                      >
                        {department.active ? "Hoạt động" : "Ngừng hoạt động"}
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={event => {
                            event.stopPropagation();
                            navigate(`/admin/departments/${department.id}`);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-blue-100 hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                          aria-label={`Xem chi tiết ${department.name}`}
                          title="Xem chi tiết"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={event => {
                            event.stopPropagation();
                            openForm(department);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-amber-100 hover:text-amber-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                          aria-label={`Chỉnh sửa ${department.name}`}
                          title="Chỉnh sửa"
                        >
                          <Edit2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={event => {
                            event.stopPropagation();
                            deleteDepartment(department);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-red-100 hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                          aria-label={`Xóa ${department.name}`}
                          title="Xóa"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </motion.tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-14 text-center">
                    <Building2 className="mx-auto h-9 w-9 text-gray-300" aria-hidden="true" />
                    <p className="mt-3 text-sm font-medium text-gray-600">Không tìm thấy phòng ban phù hợp</p>
                    <p className="mt-1 text-xs text-gray-400">Thử thay đổi từ khóa hoặc bộ lọc.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </motion.section>

      <AnimatePresence>
        {showForm && (
          <DepartmentForm
            department={editing}
            candidates={peopleInDepartment(directory.people, editing?.name)}
            onSave={saveDepartment}
            onClose={closeForm}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
