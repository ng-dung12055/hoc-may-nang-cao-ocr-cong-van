import { useCallback, useEffect, useState } from "react";
import { api, type DirectoryEntry } from "../../services/apiClient";

/** Hàng phòng ban do máy chủ trả về */
interface DepartmentRow {
  id: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  type: string;
  email: string;
  phone: string;
  extension: string;
  address: string;
  establishedDate: string;
  functions: string[];
  managerUserId: string;
  memberCount: number;
}

export interface DepartmentMember {
  id: string;
  name: string;
  position: string;
  role: string;
  email: string;
  phone: string;
  status: "active" | "inactive";
}

export interface Department {
  id: string;
  name: string;
  code: string;
  type: "Chuyên môn" | "Hành chính" | "Tham mưu" | "Hỗ trợ";
  active: boolean;
  establishedDate: string;
  description: string;
  functions: string[];
  email: string;
  phone: string;
  extension: string;
  address: string;
  headId: string;
  deputyIds: string[];
  members: DepartmentMember[];
}

// Số liệu hoạt động và danh sách văn bản đã phát hành KHÔNG lưu ở đây nữa:
// chúng được tính trực tiếp từ công văn trong hệ thống (utils/departmentStats.ts),
// nên luôn khớp với dữ liệu thật thay vì là những con số cố định.

export function getDepartmentHead(department: Department) {
  return department.members.find(member => member.id === department.headId);
}

export function normalizeDepartmentSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

/**
 * Danh sách phòng ban — nguồn sự thật là bảng `departments` trên máy chủ.
 *
 * Trước đây danh sách nằm trong localStorage của riêng máy quản trị viên: thêm phòng
 * xong thì form tạo tài khoản không thấy, và ba nơi trong hệ thống dùng ba bộ tên
 * khác nhau. Thành viên phòng cũng lấy từ bảng `users` thật thay vì mảng viết sẵn.
 */
let departmentCache: Department[] = [];

function toDepartment(row: DepartmentRow, people: DirectoryEntry[]): Department {
  const members: DepartmentMember[] = people
    .filter(person => person.dept === row.name)
    .map(person => ({
      id: person.id,
      name: person.name,
      position: ROLE_POSITION[person.role || ""] || "Cán bộ",
      role: ROLE_POSITION[person.role || ""] || "Cán bộ",
      // Liên hệ thật từ `GET /directory`; trước đây hai trường này luôn là chuỗi
      // rỗng nên bảng thành viên phòng ban có hai cột trống vĩnh viễn và thẻ liên
      // hệ lãnh đạo phòng có `mailto:` rỗng.
      email: person.email || "",
      phone: person.phone || "",
      status: "active",
    }));
  return {
    id: row.code.toLowerCase(),
    name: row.name,
    code: row.code,
    type: (row.type as Department["type"]) || "Chuyên môn",
    active: row.isActive,
    establishedDate: row.establishedDate || "",
    description: row.description || "",
    functions: row.functions || [],
    email: row.email || "",
    phone: row.phone || "",
    extension: row.extension || "",
    address: row.address || "",
    // Trưởng phòng do quản trị viên chỉ định (departments.manager_user_id); nếu
    // chưa chỉ định thì suy ra từ người có vai trò `tp` trong phòng.
    headId: (row.managerUserId && members.some(member => member.id === row.managerUserId)
      ? row.managerUserId
      : members.find(member => member.role.includes("Trưởng phòng"))?.id) || "",
    deputyIds: [],
    members,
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

/** Đọc danh sách phòng ban từ máy chủ và nhớ lại cho các lần vẽ sau */
export async function fetchDepartments(): Promise<Department[]> {
  try {
    const [rows, people] = await Promise.all([
      api.fetchDepartments() as Promise<DepartmentRow[]>,
      api.fetchDirectory().catch(() => [] as DirectoryEntry[]),
    ]);
    departmentCache = rows.map(row => toDepartment(row, people));
  } catch {
    // Chưa nối được máy chủ thì giữ nguyên bộ nhớ đệm hiện có
  }
  return departmentCache;
}

/** Danh sách đang có trong bộ nhớ (rỗng cho tới khi `fetchDepartments` chạy xong) */
export function loadDepartments(): Department[] {
  return departmentCache;
}

/** Hook dùng trong component: tự tải và vẽ lại khi có dữ liệu */
export function useDepartments(): { departments: Department[]; loading: boolean; reload: () => Promise<void> } {
  const [departments, setDepartments] = useState<Department[]>(departmentCache);
  const [loading, setLoading] = useState(departmentCache.length === 0);

  const reload = useCallback(async () => {
    setLoading(true);
    const loaded = await fetchDepartments();
    setDepartments([...loaded]);
    setLoading(false);
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  return { departments, loading, reload };
}
