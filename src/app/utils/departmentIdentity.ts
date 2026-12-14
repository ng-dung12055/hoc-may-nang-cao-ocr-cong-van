function normalizeDepartmentLabel(value: string) {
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

const DEPARTMENT_ALIASES: Record<string, string> = {
  "cntt": "phong cong nghe thong tin",
  "phong cntt": "phong cong nghe thong tin",
  "phong cong nghe thong tin": "phong cong nghe thong tin",
  "van thu lt": "phong van thu luu tru",
  "vtlt": "phong van thu luu tru",
  "phong van thu luu tru": "phong van thu luu tru",
  "kh tc": "phong ke hoach tai chinh",
  "phong kh tc": "phong ke hoach tai chinh",
  "phong ke hoach tai chinh": "phong ke hoach tai chinh",
};

export function departmentIdentity(value?: string | null) {
  if (!value) return "";
  const normalized = normalizeDepartmentLabel(value);
  return DEPARTMENT_ALIASES[normalized] ?? normalized;
}

export function isSameDepartment(left?: string | null, right?: string | null) {
  const leftIdentity = departmentIdentity(left);
  return Boolean(leftIdentity) && leftIdentity === departmentIdentity(right);
}
