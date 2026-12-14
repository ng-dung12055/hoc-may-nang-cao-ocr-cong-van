import type { OutboundDoc } from "../context/DocumentContext";
import type { UserProfile } from "../context/RoleContext";
import { isSameDepartment } from "./departmentIdentity";

/**
 * Định danh người ký được so khớp bằng nhiều khóa để bền vững khi hệ thống chuyển
 * từ hồ sơ cục bộ (id dạng "5") sang tài khoản thật trong database (id dạng UUID).
 * Tên đăng nhập là khóa ổn định nhất giữa hai giai đoạn.
 */
function isSamePerson(assignedId: string | undefined, user: UserProfile) {
  if (!assignedId) return false;
  const candidates = [user.id, user.username, user.name]
    .filter(Boolean)
    .map(value => String(value).toLocaleLowerCase("vi"));
  return candidates.includes(String(assignedId).toLocaleLowerCase("vi"));
}

export function canUserSignDocument(document: OutboundDoc, user: UserProfile | null | undefined) {
  if (!user || (user.role !== "ld" && user.role !== "tp")) return false;
  if (document.current_status !== "CHO_KY_SO") return false;
  // Quy tắc số 8: phải có đồng thời vai trò và người ký, và cả hai phải khớp
  if (document.assignedSignerRole !== user.role || !isSamePerson(document.assignedSignerId, user)) return false;

  if (user.role === "ld") {
    return document.signingAuthority === "direct";
  }

  const delegation = document.signingDelegation;
  return Boolean(
    document.signingAuthority === "delegated" &&
    isSameDepartment(document.draftingDept, user.dept) &&
    delegation &&
    delegation.status === "active" &&
    delegation.scope === "single_document" &&
    delegation.documentId === document.id &&
    isSameDepartment(delegation.draftingDept, user.dept) &&
    isSamePerson(delegation.delegatedToId, user),
  );
}
