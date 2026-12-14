// Thống kê hoạt động của từng phòng ban, tính trực tiếp từ công văn đang có
// trong hệ thống thay vì các con số viết sẵn trong hồ sơ phòng ban.
//
// Mọi chỉ số ở đây đều đếm được lại bằng tay từ danh sách công văn, nên khi bảo vệ
// có thể mở màn hình tra cứu ra đối chiếu từng bản ghi.

import type { InboundDoc, OutboundDoc } from "../context/DocumentContext";
import { isSameDepartment } from "./departmentIdentity";
import { parseVietnameseDate } from "./reportData";
import { parseTimestamp } from "./datetime";

export interface DepartmentStatistics {
  /** Công văn đến do phòng chủ trì đã xử lý xong */
  incomingProcessed: number;
  /** Công văn đi do phòng soạn thảo đã phát hành */
  outgoingIssued: number;
  /** Công văn đến đang trong quá trình xử lý tại phòng */
  activeTasks: number;
  /**
   * Tỷ lệ hoàn thành đúng hạn (%), tính trên các hồ sơ CÓ ghi thời hạn.
   * Trả về null khi chưa hồ sơ nào của phòng có thời hạn — thà bỏ trống còn hơn
   * hiển thị một con số không dựa trên gì.
   */
  onTimeRate: number | null;
  /** Số hồ sơ có thời hạn dùng để tính tỷ lệ trên */
  onTimeSampleSize: number;
}

const COMPLETED_INBOUND = ["HOAN_TAT", "LUU_TRU"];
const ACTIVE_INBOUND = ["CHO_PHAN_CONG", "DA_GIAO", "DANG_XU_LY", "CHO_PHOI_HOP", "CHO_DUYET_KET_QUA", "CHO_DUYET_LD"];
const PUBLISHED_OUTBOUND = ["DA_PHAT_HANH", "DA_GUI", "LUU_TRU"];

/** Bước workflow cuối cùng đưa hồ sơ về trạng thái hoàn tất, dùng để đối chiếu thời hạn */
function completionDate(doc: InboundDoc): Date | null {
  const step = [...doc.workflow].reverse().find(item => COMPLETED_INBOUND.includes(item.status));
  return step ? parseTimestamp(step.timestamp) : null;
}

/** Tính các chỉ số hoạt động của một phòng ban từ toàn bộ công văn hiện có */
export function departmentStatistics(
  departmentName: string,
  inbound: InboundDoc[],
  outbound: OutboundDoc[],
): DepartmentStatistics {
  const owned = inbound.filter(doc => isSameDepartment(doc.assignedDept, departmentName));
  const drafted = outbound.filter(doc => isSameDepartment(doc.draftingDept, departmentName));

  const completed = owned.filter(doc => COMPLETED_INBOUND.includes(doc.current_status));
  const withDeadline = completed.filter(doc => doc.deadline);
  const onTime = withDeadline.filter(doc => {
    const deadline = parseVietnameseDate(doc.deadline);
    const finished = completionDate(doc);
    return deadline && finished && finished.getTime() <= deadline.getTime();
  });

  return {
    incomingProcessed: completed.length,
    outgoingIssued: drafted.filter(doc => PUBLISHED_OUTBOUND.includes(doc.current_status)).length,
    activeTasks: owned.filter(doc => ACTIVE_INBOUND.includes(doc.current_status)).length,
    onTimeRate: withDeadline.length === 0 ? null : Math.round((onTime.length / withDeadline.length) * 100),
    onTimeSampleSize: withDeadline.length,
  };
}

export interface DepartmentPublishedDocument {
  id: string;
  documentNo: string;
  title: string;
  type: string;
  issuedDate: string;
  signer: string;
}

/** Danh sách công văn đi đã phát hành của một phòng ban, mới nhất trước */
export function departmentPublishedDocuments(
  departmentName: string,
  outbound: OutboundDoc[],
  limit = 20,
): DepartmentPublishedDocument[] {
  return outbound
    .filter(doc => isSameDepartment(doc.draftingDept, departmentName)
      && PUBLISHED_OUTBOUND.includes(doc.current_status))
    .sort((left, right) => {
      const leftDate = parseVietnameseDate(left.issueDate || left.date)?.getTime() || 0;
      const rightDate = parseVietnameseDate(right.issueDate || right.date)?.getTime() || 0;
      return rightDate - leftDate;
    })
    .slice(0, limit)
    .map(doc => ({
      id: doc.id,
      documentNo: doc.refNo,
      title: doc.title,
      type: doc.type,
      issuedDate: doc.issueDate || doc.date,
      signer: doc.signer || doc.author,
    }));
}
