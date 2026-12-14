import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Building2,
  CheckCircle2,
  Eye,
  FileCheck2,
  Filter,
  Mail,
  Search,
  Users,
} from "lucide-react";
import { useNavigate } from "react-router";
import { useRole } from "../../context/RoleContext";
import { useDocuments } from "../../context/DocumentContext";
import { departmentPublishedDocuments } from "../../utils/departmentStats";
import {
  getDepartmentHead,
  useDepartments,
  normalizeDepartmentSearch,
} from "./departmentData";
import OChon from "./OChon";

function routeRole(role?: string) {
  if (role === "admin" || role === "ld" || role === "vtdv") return role;
  return "admin";
}

export default function DepartmentDirectory() {
  const { outbound } = useDocuments();
  // Số văn bản đã phát hành đếm từ công văn đi thật, theo phòng soạn thảo
  const publishedByDepartment = (name: string) => departmentPublishedDocuments(name, outbound).length;
  const navigate = useNavigate();
  const { user } = useRole();
  // `loadDepartments()` chỉ đọc bộ nhớ đệm đồng bộ: vào thẳng đường dẫn này hoặc
  // F5 thì đệm còn rỗng và trang báo "Không tìm thấy phòng ban" dù database có đủ.
  const { departments, loading: loadingDepartments } = useDepartments();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("Tất cả");
  const [statusFilter, setStatusFilter] = useState("Tất cả");
  const prefix = routeRole(user?.role);

  const filtered = useMemo(() => {
    const query = normalizeDepartmentSearch(search);
    return departments.filter(department => {
      const head = getDepartmentHead(department);
      const searchable = normalizeDepartmentSearch(
        [
          department.name,
          department.code,
          department.email,
          head?.name,
          ...department.members.map(member => member.name),
        ]
          .filter(Boolean)
          .join(" "),
      );
      const matchesSearch = !query || searchable.includes(query);
      const matchesType = typeFilter === "Tất cả" || department.type === typeFilter;
      const matchesStatus =
        statusFilter === "Tất cả" ||
        (statusFilter === "Hoạt động" ? department.active : !department.active);
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [departments, search, statusFilter, typeFilter]);

  const openDepartment = (departmentId: string) => {
    navigate(`/${prefix}/departments/${departmentId}`);
  };

  const stats = [
    {
      label: "Tổng phòng ban",
      value: departments.length,
      helper: "Trong cơ cấu tổ chức",
      icon: Building2,
      color: "bg-blue-100 text-blue-600",
    },
    {
      label: "Đang hoạt động",
      value: departments.filter(department => department.active).length,
      helper: "Đơn vị đang vận hành",
      icon: CheckCircle2,
      color: "bg-emerald-100 text-emerald-600",
    },
    {
      label: "Tổng nhân sự",
      value: departments.reduce((total, department) => total + department.members.length, 0),
      helper: "Theo hồ sơ phòng ban",
      icon: Users,
      color: "bg-purple-100 text-purple-600",
    },
    {
      label: "Văn bản đã phát hành",
      value: departments.reduce(
        (total, department) => total + publishedByDepartment(department.name),
        0,
      ),
      helper: "Công văn đi đã phát hành",
      icon: FileCheck2,
      color: "bg-amber-100 text-amber-600",
    },
  ];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <motion.header
        className="mb-6"
        initial={{ y: -12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
      >
        <h1 className="text-xl font-bold text-gray-900">Danh bạ phòng ban</h1>
        <p className="mt-1 text-sm text-gray-500">
          Tra cứu cơ cấu, nhân sự phụ trách, thông tin liên hệ và văn bản đã phát hành
        </p>
      </motion.header>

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
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                  <p className="mt-0.5 text-sm font-semibold text-gray-700">{stat.label}</p>
                  <p className="mt-1 text-xs text-gray-400">{stat.helper}</p>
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
        aria-label="Danh sách phòng ban"
      >
        <div className="flex flex-col gap-3 border-b border-gray-100 p-4 lg:flex-row lg:items-center">
          <label className="relative block min-w-0 flex-1 lg:max-w-md">
            <span className="sr-only">Tìm kiếm phòng ban</span>
            <Search
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
              aria-hidden="true"
            />
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Tìm tên, mã, lãnh đạo hoặc thành viên..."
              className="h-10 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-sm text-gray-700 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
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
              <span className="sr-only">Lọc theo trạng thái phòng ban</span>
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

          <p className="text-xs text-gray-400 lg:ml-auto" aria-live="polite">
            {filtered.length} kết quả
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50 text-xs text-gray-500">
                <th className="px-5 py-3 text-left font-semibold">Phòng ban</th>
                <th className="px-4 py-3 text-left font-semibold">Lãnh đạo phòng</th>
                <th className="px-4 py-3 text-left font-semibold">Liên hệ</th>
                <th className="px-4 py-3 text-left font-semibold">Nhân sự</th>
                <th className="px-4 py-3 text-left font-semibold">Đã phát hành</th>
                <th className="px-4 py-3 text-left font-semibold">Trạng thái</th>
                <th className="px-4 py-3 text-center font-semibold">Xem</th>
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
                    onClick={() => openDepartment(department.id)}
                    onKeyDown={event => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openDepartment(department.id);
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
                        <div className="min-w-0">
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
                        {department.email}
                      </p>
                      <p className="mt-1 text-xs text-gray-400">
                        {department.phone} · máy lẻ {department.extension}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-gray-700">
                        <Users className="h-4 w-4 text-gray-400" aria-hidden="true" />
                        {department.members.length}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-semibold text-gray-700">
                        {publishedByDepartment(department.name)}
                      </span>
                      <p className="mt-0.5 text-xs text-gray-400">đã phát hành</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                          department.active
                            ? "bg-green-100 text-green-700"
                            : "bg-gray-100 text-gray-500"
                        }`}
                      >
                        {department.active ? "Hoạt động" : "Ngừng hoạt động"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <button
                        type="button"
                        onClick={event => {
                          event.stopPropagation();
                          openDepartment(department.id);
                        }}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-blue-100 hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        aria-label={`Xem chi tiết ${department.name}`}
                        title="Xem chi tiết"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </td>
                  </motion.tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-14 text-center">
                    <Building2 className="mx-auto h-9 w-9 text-gray-300" aria-hidden="true" />
                    <p className="mt-3 text-sm font-medium text-gray-600">
                      {loadingDepartments ? "Đang tải danh sách phòng ban..." : "Không tìm thấy phòng ban phù hợp"}
                    </p>
                    <p className="mt-1 text-xs text-gray-400">
                      {loadingDepartments ? "Đọc từ bảng departments trên máy chủ." : "Thử thay đổi từ khóa hoặc điều kiện lọc."}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </motion.section>
    </div>
  );
}
