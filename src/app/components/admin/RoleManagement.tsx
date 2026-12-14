import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Check,
  Filter,
  Info,
  LockKeyhole,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  GROUPS,
  PERMISSIONS,
  ROLES,
  createDefaultMatrix,
  isMandatoryPermission,
  loadPermissionMatrix,
  savePermissionMatrix,
  syncPermissionMatrix,
  type Permission,
  type PermissionGroup,
  type PermissionMatrix,
  type RbacRole,
} from "../../utils/rbac";
import OChon from "../shared/OChon";

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export default function RoleManagement() {
  const [matrix, setMatrix] = useState<PermissionMatrix>(loadPermissionMatrix);

  // Đọc ma trận thật từ máy chủ thay vì tin vào bộ đệm trình duyệt
  useEffect(() => {
    void syncPermissionMatrix().then(fresh => { if (fresh) setMatrix(fresh); });
  }, []);
  const [roleSearch, setRoleSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState<"all" | PermissionGroup>("all");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");

  const visibleRoles = useMemo(() => {
    const query = normalizeText(roleSearch);
    if (!query) return ROLES;
    return ROLES.filter(role =>
      normalizeText(`${role.code} ${role.label} ${role.summary}`).includes(query),
    );
  }, [roleSearch]);

  const visiblePermissions = useMemo(
    () => PERMISSIONS.filter(permission => groupFilter === "all" || permission.group === groupFilter),
    [groupFilter],
  );

  const toggle = (role: RbacRole, permission: Permission) => {
    const definition = PERMISSIONS.find(item => item.id === permission);
    if (!definition?.allowedRoles.includes(role) || isMandatoryPermission(role, permission)) return;

    setMatrix(previous => ({
      ...previous,
      [role]: {
        ...previous[role],
        [permission]: !previous[role][permission],
      },
    }));
    setSaveState("idle");
  };

  const reset = () => {
    setMatrix(createDefaultMatrix());
    setSaveState("idle");
  };

  const [saveError, setSaveError] = useState("");

  const handleSave = async () => {
    setSaveState("saving");
    setSaveError("");
    try {
      // Ghi lên bảng role_permissions của máy chủ; bộ đệm cục bộ chỉ đồng bộ theo sau
      await savePermissionMatrix(matrix);
      setSaveState("saved");
      window.setTimeout(() => setSaveState("idle"), 1800);
    } catch (cause) {
      setSaveState("idle");
      setSaveError(cause instanceof Error ? cause.message : "Không lưu được phân quyền lên máy chủ");
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto">
      <motion.div
        className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between mb-6"
        initial={{ y: -15, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
      >
        <div>
          <h1 className="text-xl font-bold text-gray-900">Phân quyền hệ thống (RBAC)</h1>
          <p className="text-gray-500 text-sm mt-1">
            Sáu vai trò được giới hạn theo đúng trách nhiệm trong quy trình văn bản.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white text-gray-600 text-sm font-medium hover:bg-gray-50"
          >
            <RotateCcw className="w-4 h-4" />
            Khôi phục chuẩn
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saveState === "saving"}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold shadow-sm transition-colors disabled:opacity-70 ${
              saveState === "saved" ? "bg-green-600 text-white" : "bg-blue-600 text-white hover:bg-blue-700"
            }`}
          >
            {saveState === "saved" ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            {saveState === "saving" ? "Đang lưu..." : saveState === "saved" ? "Đã lưu cấu hình" : "Lưu cấu hình"}
          </button>
        </div>
        {saveError && (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {saveError}
          </p>
        )}
      </motion.div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 mb-5">
        {ROLES.map((role, index) => (
          <motion.div
            key={role.id}
            className="bg-white border border-gray-200 rounded-xl p-4"
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: index * 0.04 }}
          >
            <div className="flex items-center justify-between gap-3 mb-2">
              <span className={`inline-flex text-xs font-semibold px-2.5 py-1 rounded-full ${role.color}`}>
                {role.label}
              </span>
              <span className="font-mono text-[11px] text-gray-400">{role.code}</span>
            </div>
            <p className="text-xs leading-5 text-gray-500">{role.summary}</p>
          </motion.div>
        ))}
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex items-start gap-2 mb-5 text-sm text-blue-700">
        <Info className="w-4 h-4 mt-0.5 flex-shrink-0" />
        <span>
          Ô có biểu tượng khóa nằm ngoài phạm vi vai trò và không thể cấp chéo. Ví dụ: Admin không được ký/duyệt,
          Trưởng phòng chỉ ký khi có ủy quyền còn hiệu lực, Văn thư đơn vị mới được ghi sổ cấp 1 và phát hành.
        </span>
      </div>

      <motion.div
        className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm"
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.15 }}
      >
        <div className="p-4 border-b border-gray-100 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={roleSearch}
              onChange={event => setRoleSearch(event.target.value)}
              placeholder="Tìm vai trò, mã hoặc trách nhiệm..."
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
          <div className="flex items-center gap-2 sm:ml-auto">
            <Filter className="w-4 h-4 text-gray-400" />
            <OChon
              value={groupFilter}
              onChange={event => setGroupFilter(event.target.value as "all" | PermissionGroup)}
              className="min-w-52 border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-600 focus:outline-none"
            >
              {GROUPS.map(group => <option key={group.id} value={group.id}>{group.label}</option>)}
            </OChon>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-max">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="sticky left-0 z-10 bg-gray-50 text-left px-5 py-4 text-sm font-semibold text-gray-700 w-64 min-w-64">
                  Vai trò / Quyền hạn
                </th>
                {visiblePermissions.map(permission => (
                  <th key={permission.id} className="px-3 py-4 text-center w-32 min-w-32">
                    <div className="text-xs font-semibold text-gray-700 leading-4">{permission.label}</div>
                    <div className="text-[10px] text-gray-400 font-normal mt-1 leading-4">{permission.description}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRoles.length === 0 ? (
                <tr>
                  <td colSpan={visiblePermissions.length + 1} className="px-5 py-12 text-center text-sm text-gray-400">
                    Không tìm thấy vai trò phù hợp.
                  </td>
                </tr>
              ) : visibleRoles.map((role, roleIndex) => (
                <motion.tr
                  key={role.id}
                  className="border-b border-gray-100 hover:bg-gray-50/50 transition-colors"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: roleIndex * 0.04 }}
                >
                  <td className="sticky left-0 z-[5] bg-white px-5 py-4 border-r border-gray-100">
                    <span className={`inline-flex text-xs font-semibold px-2.5 py-1 rounded-full ${role.color}`}>
                      {role.label}
                    </span>
                    <p className="text-[11px] text-gray-400 mt-1.5 leading-4 max-w-56">{role.summary}</p>
                  </td>
                  {visiblePermissions.map(permission => {
                    const eligible = permission.allowedRoles.includes(role.id);
                    const mandatory = isMandatoryPermission(role.id, permission.id);
                    const enabled = matrix[role.id][permission.id];
                    return (
                      <td key={permission.id} className="px-3 py-4 text-center">
                        <button
                          type="button"
                          onClick={() => toggle(role.id, permission.id)}
                          disabled={!eligible || mandatory}
                          aria-label={mandatory ? `Quyền bắt buộc ${permission.label} cho ${role.label}` : `${enabled ? "Tắt" : "Bật"} quyền ${permission.label} cho ${role.label}`}
                          title={mandatory ? "Quyền quản trị RBAC bắt buộc để tránh tự khóa hệ thống" : eligible ? "Bật/tắt trong phạm vi vai trò" : "Không thuộc phạm vi nghiệp vụ của vai trò"}
                          className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors ${
                            !eligible
                              ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                              : mandatory
                                ? "bg-blue-600 text-white cursor-not-allowed shadow-sm"
                              : enabled
                                ? "bg-green-500 text-white hover:bg-green-600 shadow-sm"
                                : "bg-red-50 text-red-500 hover:bg-red-100"
                          }`}
                        >
                          {!eligible
                            ? <LockKeyhole className="w-3.5 h-3.5" />
                            : enabled
                              ? <Check className="w-4 h-4" />
                              : <X className="w-3.5 h-3.5" />}
                        </button>
                      </td>
                    );
                  })}
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t border-gray-100 bg-gray-50 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-gray-500">
          <span className="inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-green-600" /> Đang cấp</span>
          <span className="inline-flex items-center gap-1.5"><X className="w-3.5 h-3.5 text-red-500" /> Có thể cấp nhưng đang tắt</span>
          <span className="inline-flex items-center gap-1.5"><LockKeyhole className="w-3.5 h-3.5" /> Bị khóa ngoài phạm vi</span>
          <span className="inline-flex items-center gap-1.5 ml-auto"><ShieldCheck className="w-3.5 h-3.5 text-blue-600" /> Phân tách trách nhiệm theo workflow</span>
        </div>
      </motion.div>
    </div>
  );
}
