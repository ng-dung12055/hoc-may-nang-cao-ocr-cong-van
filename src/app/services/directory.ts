// Danh bạ cán bộ và phòng ban, đọc từ máy chủ.
//
// Trước đây các màn nghiệp vụ dùng mảng tên viết cứng — 4 trên 5 tên chuyên viên
// không tồn tại trong bảng `users`, và bản ghi ủy quyền ký ghi id tĩnh "4" nên
// văn bản được ủy quyền không bao giờ tới được hàng đợi của người thật.
//
// Kết quả được nhớ trong phiên vì danh bạ đổi rất ít; gọi `refreshDirectory()`
// sau khi quản trị viên thêm/sửa tài khoản.

import { useEffect, useState } from "react";
import { api, checkApi, getToken, type DepartmentOption, type DirectoryEntry } from "./apiClient";

export type { DirectoryEntry };

interface Directory {
  people: DirectoryEntry[];
  departments: DepartmentOption[];
}

const EMPTY: Directory = { people: [], departments: [] };

let cache: Directory | null = null;
let inflight: Promise<Directory> | null = null;
const listeners = new Set<(value: Directory) => void>();

async function fetchDirectory(): Promise<Directory> {
  if (!getToken() || !(await checkApi())) return EMPTY;
  const [people, departments] = await Promise.all([
    api.fetchDirectory().catch(() => [] as DirectoryEntry[]),
    api.fetchDepartments().catch(() => [] as DepartmentOption[]),
  ]);
  return { people, departments };
}

export async function loadDirectory(): Promise<Directory> {
  if (cache) return cache;
  inflight ??= fetchDirectory().then(value => {
    // CHỈ nhớ khi thật sự lấy được dữ liệu.
    //
    // Trước đây nhớ cả kết quả rỗng, và đó là một cái bẫy im lặng: lần gọi đầu tiên
    // có thể rơi vào lúc chưa có token (component dựng trước khi đăng nhập xong)
    // hoặc lúc API chưa kịp lên. Khi đó danh bạ rỗng bị đóng băng cho CẢ PHIÊN —
    // mọi ô chọn người nhận và phòng ban trống suốt, mà không có lỗi nào hiện ra,
    // nên trông hệt như hệ thống chưa có dữ liệu.
    //
    // Không nhớ kết quả rỗng thì lần dựng component sau tự thử lại, và tới lúc có
    // token là dữ liệu hiện ra.
    if (value.people.length || value.departments.length) cache = value;
    inflight = null;
    listeners.forEach(listener => listener(value));
    return value;
  });
  return inflight;
}

/** Buộc đọc lại danh bạ (sau khi tài khoản hoặc phòng ban thay đổi) */
export async function refreshDirectory(): Promise<Directory> {
  cache = null;
  inflight = null;
  return loadDirectory();
}

/** Danh bạ dùng trong component; trả về danh sách rỗng cho tới khi tải xong */
export function useDirectory(): Directory {
  const [value, setValue] = useState<Directory>(cache ?? EMPTY);

  useEffect(() => {
    let active = true;
    listeners.add(setValue);
    void loadDirectory().then(loaded => { if (active) setValue(loaded); });
    return () => {
      active = false;
      listeners.delete(setValue);
    };
  }, []);

  return value;
}

/** Cán bộ của một phòng, lọc theo vai trò nếu cần */
export function peopleInDepartment(
  people: DirectoryEntry[],
  departmentName: string | undefined,
  role?: string,
): DirectoryEntry[] {
  return people.filter(person =>
    (!role || person.role === role)
    && (!departmentName || sameDepartment(person.dept, departmentName)));
}

function sameDepartment(left?: string | null, right?: string | null) {
  if (!left || !right) return false;
  const clean = (value: string) => value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const a = clean(left);
  const b = clean(right);
  return a === b || a.includes(b) || b.includes(a);
}
