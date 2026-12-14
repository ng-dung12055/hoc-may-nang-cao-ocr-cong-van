import { motion } from "motion/react";
import {
  ArrowLeft,
  Award,
  Building2,
  CalendarDays,
  CheckCircle2,
  FileCheck2,
  FileText,
  ListChecks,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import { useNavigate, useParams } from "react-router";
import { useRole } from "../../context/RoleContext";
import { getDepartmentHead, useDepartments } from "./departmentData";
import { useDocuments } from "../../context/DocumentContext";
import { departmentStatistics, departmentPublishedDocuments } from "../../utils/departmentStats";

function routeRole(role?: string) {
  if (role === "admin" || role === "ld" || role === "vtdv") return role;
  return "admin";
}

const documentTypeColor: Record<string, string> = {
  "Công văn": "bg-blue-100 text-blue-700",
  "Quyết định": "bg-purple-100 text-purple-700",
  "Kế hoạch": "bg-amber-100 text-amber-700",
  "Báo cáo": "bg-emerald-100 text-emerald-700",
  "Thông báo": "bg-cyan-100 text-cyan-700",
};

function initials(name: string) {
  const words = name.trim().split(/\s+/);
  return `${words.at(-2)?.charAt(0) || ""}${words.at(-1)?.charAt(0) || ""}`.toUpperCase();
}

export default function DepartmentDetail() {
  const navigate = useNavigate();
  const params = useParams<{ role?: string; id?: string; departmentId?: string }>();
  const { user } = useRole();
  const prefix = routeRole(params.role || user?.role);
  const { inbound, outbound } = useDocuments();
  const departmentId = params.id || params.departmentId;
  // Tải thật từ máy chủ thay vì đọc bộ nhớ đệm đồng bộ (vào thẳng đường dẫn hoặc
  // F5 sẽ luôn rơi vào nhánh "Không tìm thấy phòng ban").
  const { departments, loading: loadingDepartments } = useDepartments();
  const department = departments.find(item => item.id === departmentId);

  const goBack = () => navigate(`/${prefix}/departments`);

  if (loadingDepartments && !department) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <p className="text-sm text-gray-500">Đang tải hồ sơ phòng ban...</p>
      </div>
    );
  }

  if (!department) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <Building2 className="mx-auto h-10 w-10 text-gray-300" aria-hidden="true" />
          <h1 className="mt-4 text-lg font-bold text-gray-900">Không tìm thấy phòng ban</h1>
          <p className="mt-2 text-sm text-gray-500">
            Hồ sơ có thể đã được cập nhật hoặc đường dẫn không còn hợp lệ.
          </p>
          <button
            type="button"
            onClick={goBack}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Quay lại danh sách
          </button>
        </div>
      </div>
    );
  }

  const head = getDepartmentHead(department);
  const activeMembers = department.members.filter(member => member.status === "active").length;
  // Chỉ số hoạt động đếm thẳng từ công văn trong hệ thống, không lấy số viết sẵn
  const statistics = departmentStatistics(department.name, inbound, outbound);
  const publishedDocuments = departmentPublishedDocuments(department.name, outbound);

  const stats = [
    {
      label: "Nhân sự hoạt động",
      value: `${activeMembers}/${department.members.length}`,
      helper: "Theo hồ sơ phòng ban",
      icon: Users,
      color: "bg-blue-100 text-blue-600",
    },
    {
      label: "Văn bản đến đã xử lý",
      value: statistics.incomingProcessed,
      helper: "Đếm từ công văn trong hệ thống",
      icon: ListChecks,
      color: "bg-cyan-100 text-cyan-600",
    },
    {
      label: "Văn bản đã phát hành",
      value: statistics.outgoingIssued,
      helper: "Công văn đi do phòng soạn thảo",
      icon: FileCheck2,
      color: "bg-purple-100 text-purple-600",
    },
    {
      label: "Đúng hạn",
      value: statistics.onTimeRate === null ? "—" : `${statistics.onTimeRate}%`,
      helper: statistics.onTimeRate === null
        ? `${statistics.activeTasks} nhiệm vụ đang xử lý · chưa hồ sơ nào ghi thời hạn`
        : `${statistics.activeTasks} đang xử lý · trên ${statistics.onTimeSampleSize} hồ sơ có thời hạn`,
      icon: CheckCircle2,
      color: "bg-emerald-100 text-emerald-600",
    },
  ];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <motion.button
        type="button"
        onClick={goBack}
        initial={{ x: -8, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        className="mb-4 inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Danh sách phòng ban
      </motion.button>

      <motion.header
        className="mb-5 overflow-hidden rounded-2xl border border-gray-200 bg-white"
        initial={{ y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
      >
        <div className="h-1.5 bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-500" />
        <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
              <Building2 className="h-7 w-7" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-blue-100 px-2 py-1 font-mono text-xs font-bold text-blue-700">
                  {department.code}
                </span>
                <span className="rounded-md bg-gray-100 px-2 py-1 text-xs font-medium text-gray-600">
                  {department.type}
                </span>
                <span
                  className={`rounded-md px-2 py-1 text-xs font-semibold ${
                    department.active
                      ? "bg-green-100 text-green-700"
                      : "bg-gray-100 text-gray-500"
                  }`}
                >
                  {department.active ? "Đang hoạt động" : "Ngừng hoạt động"}
                </span>
              </div>
              <h1 className="mt-2 text-xl font-bold text-gray-900 sm:text-2xl">
                {department.name}
              </h1>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-400">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                Thành lập ngày {department.establishedDate}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2 lg:w-[420px]">
            <a
              href={`mailto:${department.email}`}
              className="flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2.5 text-gray-600 transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
            >
              <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{department.email}</span>
            </a>
            <a
              href={`tel:${department.phone.replace(/\s/g, "")}`}
              className="flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2.5 text-gray-600 transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
            >
              <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
              {department.phone} · {department.extension}
            </a>
          </div>
        </div>
      </motion.header>

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <motion.div
              key={stat.label}
              className="rounded-xl border border-gray-200 bg-white p-4"
              initial={{ y: 10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.06 + index * 0.04 }}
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

      <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.8fr)]">
        <motion.section
          className="rounded-xl border border-gray-200 bg-white p-5"
          initial={{ x: -10, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ delay: 0.13 }}
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-blue-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-gray-900">Chức năng và nhiệm vụ</h2>
          </div>
          <p className="mt-4 text-sm leading-6 text-gray-600">{department.description}</p>
          <ul className="mt-4 space-y-2.5">
            {department.functions.map((item, index) => (
              <li key={item} className="flex gap-3 rounded-lg bg-gray-50 px-3 py-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">
                  {index + 1}
                </span>
                <span className="text-sm leading-5 text-gray-700">{item}</span>
              </li>
            ))}
          </ul>
        </motion.section>

        <motion.aside
          className="rounded-xl border border-gray-200 bg-white p-5"
          initial={{ x: 10, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ delay: 0.16 }}
        >
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-purple-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-gray-900">Lãnh đạo và liên hệ</h2>
          </div>

          {head && (
            <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/60 p-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                  {initials(head.name)}
                </span>
                <div>
                  <p className="font-semibold text-gray-900">{head.name}</p>
                  <p className="mt-0.5 text-xs text-blue-700">{head.position}</p>
                </div>
              </div>
              <div className="mt-3 space-y-1.5 border-t border-blue-100 pt-3 text-xs text-gray-600">
                <p className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
                  {head.email}
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
                  {head.phone}
                </p>
              </div>
            </div>
          )}

          <dl className="mt-4 space-y-3 border-t border-gray-100 pt-4">
            <div className="flex gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
              <div>
                <dt className="text-xs text-gray-400">Vị trí làm việc</dt>
                <dd className="mt-0.5 text-sm font-medium text-gray-700">{department.address}</dd>
              </div>
            </div>
            <div className="flex gap-3">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
              <div>
                <dt className="text-xs text-gray-400">Điện thoại phòng ban</dt>
                <dd className="mt-0.5 text-sm font-medium text-gray-700">
                  {department.phone} · máy lẻ {department.extension}
                </dd>
              </div>
            </div>
          </dl>
        </motion.aside>
      </div>

      <motion.section
        className="mb-5 overflow-hidden rounded-xl border border-gray-200 bg-white"
        initial={{ y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.2 }}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-blue-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-gray-900">Thành viên phòng ban</h2>
          </div>
          <span className="text-xs text-gray-400">{department.members.length} hồ sơ</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50 text-xs text-gray-500">
                <th className="px-5 py-3 text-left font-semibold">Họ và tên</th>
                <th className="px-4 py-3 text-left font-semibold">Vị trí công tác</th>
                <th className="px-4 py-3 text-left font-semibold">Vai trò hệ thống</th>
                <th className="px-4 py-3 text-left font-semibold">Email</th>
                <th className="px-4 py-3 text-left font-semibold">Điện thoại</th>
                <th className="px-4 py-3 text-left font-semibold">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {department.members.map(member => (
                <tr key={member.id} className="border-t border-gray-100 hover:bg-gray-50/70">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
                        {initials(member.name)}
                      </span>
                      <div>
                        <p className="font-semibold text-gray-800">{member.name}</p>
                        {member.id === department.headId && (
                          <p className="mt-0.5 text-[11px] font-medium text-blue-600">Lãnh đạo phòng</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{member.position}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-md bg-gray-100 px-2 py-1 text-xs font-medium text-gray-600">
                      {member.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <a className="text-xs text-blue-600 hover:underline" href={`mailto:${member.email}`}>
                      {member.email}
                    </a>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600">{member.phone}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-semibold ${
                        member.status === "active"
                          ? "bg-green-100 text-green-700"
                          : "bg-gray-100 text-gray-500"
                      }`}
                    >
                      {member.status === "active" ? "Đang làm việc" : "Tạm ngừng"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </motion.section>

      <motion.section
        className="overflow-hidden rounded-xl border border-gray-200 bg-white"
        initial={{ y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.24 }}
      >
        <div className="flex flex-col gap-1 border-b border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-purple-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-gray-900">Văn bản phòng ban đã phát hành</h2>
          </div>
          <span className="text-xs text-gray-400">
            {publishedDocuments.length} văn bản đã phát hành gần nhất
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[930px] text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50 text-xs text-gray-500">
                <th className="px-5 py-3 text-left font-semibold">Số, ký hiệu</th>
                <th className="px-4 py-3 text-left font-semibold">Trích yếu</th>
                <th className="px-4 py-3 text-left font-semibold">Loại văn bản</th>
                <th className="px-4 py-3 text-left font-semibold">Ngày phát hành</th>
                <th className="px-4 py-3 text-left font-semibold">Người ký</th>
              </tr>
            </thead>
            <tbody>
              {publishedDocuments.map(document => (
                <tr key={document.id} className="border-t border-gray-100 hover:bg-gray-50/70">
                  <td className="px-5 py-3 font-mono text-xs font-bold text-blue-700">
                    {document.documentNo}
                  </td>
                  <td className="max-w-md px-4 py-3 font-medium text-gray-800">{document.title}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-md px-2 py-1 text-xs font-semibold ${
                        documentTypeColor[document.type] || "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {document.type}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600">{document.issuedDate}</td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-gray-700">
                      <UserRound className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
                      {document.signer}
                    </span>
                  </td>
                </tr>
              ))}
              {publishedDocuments.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-gray-400">
                    Phòng này chưa có văn bản nào được phát hành.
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
