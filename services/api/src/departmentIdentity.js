// So khớp tên phòng ban giữa các nguồn dữ liệu.
//
// Dữ liệu nghiệp vụ ghi tên phòng ở dạng người dùng nhập ("Phòng CNTT", "CNTT",
// "Phòng Công nghệ thông tin") trong khi bảng `departments` dùng tên đầy đủ.
// Bản sao của `src/app/utils/departmentIdentity.ts` — hai bên PHẢI cùng quy tắc,
// nếu không giao diện và máy chủ sẽ bất đồng về việc ai được xử lý hồ sơ nào.

function normalizeDepartmentLabel(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const DEPARTMENT_ALIASES = {
  "cntt": "phong cong nghe thong tin",
  "phong cntt": "phong cong nghe thong tin",
  "phong cong nghe thong tin": "phong cong nghe thong tin",
  "van thu lt": "phong van thu luu tru",
  "vtlt": "phong van thu luu tru",
  "phong van thu luu tru": "phong van thu luu tru",
  "kh tc": "phong ke hoach tai chinh",
  "phong kh tc": "phong ke hoach tai chinh",
  "phong ke hoach tai chinh": "phong ke hoach tai chinh",
  "hcth": "phong hanh chinh tong hop",
  "phong hanh chinh tong hop": "phong hanh chinh tong hop",
  "phong hanh chinh": "phong hanh chinh tong hop",
  "ns": "phong nhan su",
  "nhan su": "phong nhan su",
  "phong nhan su": "phong nhan su",
  "bgd": "ban giam doc",
  "ban giam doc": "ban giam doc",
};

export function departmentIdentity(value) {
  if (!value) return "";
  const normalized = normalizeDepartmentLabel(value);
  return DEPARTMENT_ALIASES[normalized] ?? normalized;
}

export function isSameDepartment(left, right) {
  const leftIdentity = departmentIdentity(left);
  return Boolean(leftIdentity) && leftIdentity === departmentIdentity(right);
}
