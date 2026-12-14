import { parseTimestamp } from "./datetime";

// Tính số liệu báo cáo/dashboard trực tiếp từ dữ liệu công văn và hàng đợi OCR thật.
// Không còn mảng số liệu viết sẵn — mọi biểu đồ đổi theo thao tác nghiệp vụ.

import {
  INBOUND_STATUS_LABELS,
  OUTBOUND_STATUS_LABELS,
  type InboundDoc,
  type OutboundDoc,
} from "../context/DocumentContext";
import type { OcrJobRecord } from "../context/ActivityContext";

/**
 * Phân tích mốc thời gian của công văn thành Date.
 * Chuyển tiếp sang bộ đọc dùng chung ở `utils/datetime.ts` — bản cũ chỉ đọc được
 * "dd/MM[/yyyy]" ở đầu chuỗi nên trả null với mốc workflow dạng "19:15 09-08",
 * khiến tỷ lệ đúng hạn của mọi phòng ban luôn bằng 0%.
 */
export function parseVietnameseDate(value?: string): Date | null {
  return parseTimestamp(value);
}

const STATUS_COLORS = [
  "#10b981", "#3b82f6", "#f59e0b", "#8b5cf6", "#6b7280",
  "#ef4444", "#14b8a6", "#ec4899", "#eab308", "#64748b",
];

export interface DistributionSlice {
  name: string;
  value: number;
  color: string;
}

/** Phân bổ trạng thái thực tế của công văn đến (chỉ trạng thái đang có văn bản) */
export function inboundStatusDistribution(inbound: InboundDoc[]): DistributionSlice[] {
  const counts = new Map<string, number>();
  for (const doc of inbound) {
    counts.set(doc.current_status, (counts.get(doc.current_status) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([status, value], index) => ({
      name: INBOUND_STATUS_LABELS[status as keyof typeof INBOUND_STATUS_LABELS] || status,
      value,
      color: STATUS_COLORS[index % STATUS_COLORS.length],
    }));
}

export function outboundStatusDistribution(outbound: OutboundDoc[]): DistributionSlice[] {
  const counts = new Map<string, number>();
  for (const doc of outbound) {
    counts.set(doc.current_status, (counts.get(doc.current_status) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([status, value], index) => ({
      name: OUTBOUND_STATUS_LABELS[status as keyof typeof OUTBOUND_STATUS_LABELS] || status,
      value,
      color: STATUS_COLORS[index % STATUS_COLORS.length],
    }));
}

export interface MonthlyPoint {
  [key: string]: number | string;
  m: string;
  den: number;
  di: number;
}

/** Số công văn đến/đi theo tháng, lấy `monthCount` tháng gần nhất tính từ hôm nay */
export function documentsByMonth(inbound: InboundDoc[], outbound: OutboundDoc[], monthCount = 6): MonthlyPoint[] {
  const now = new Date();
  const buckets: MonthlyPoint[] = [];
  const index = new Map<string, MonthlyPoint>();

  for (let offset = monthCount - 1; offset >= 0; offset--) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    const point: MonthlyPoint = { m: `T${date.getMonth() + 1}`, den: 0, di: 0 };
    buckets.push(point);
    index.set(key, point);
  }

  const add = (raw: string | undefined, field: "den" | "di") => {
    const date = parseVietnameseDate(raw);
    if (!date) return;
    const point = index.get(`${date.getFullYear()}-${date.getMonth()}`);
    if (point) point[field] += 1;
  };

  for (const doc of inbound) add(doc.receivedDate || doc.date, "den");
  for (const doc of outbound) add(doc.issueDate || doc.date, "di");
  return buckets;
}

export interface WeekdayPoint {
  [key: string]: number | string;
  day: string;
  den: number;
  di: number;
}

const WEEKDAY_LABELS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** Số công văn theo thứ trong tuần (dựa trên ngày đến / ngày phát hành thật) */
export function documentsByWeekday(inbound: InboundDoc[], outbound: OutboundDoc[]): WeekdayPoint[] {
  const points: WeekdayPoint[] = WEEKDAY_LABELS.slice(1).map(day => ({ day, den: 0, di: 0 }));
  const bump = (raw: string | undefined, field: "den" | "di") => {
    const date = parseVietnameseDate(raw);
    if (!date) return;
    const weekday = date.getDay();
    if (weekday === 0) return; // bỏ Chủ nhật khỏi biểu đồ ngày làm việc
    points[weekday - 1][field] += 1;
  };
  for (const doc of inbound) bump(doc.receivedDate || doc.date, "den");
  for (const doc of outbound) bump(doc.issueDate || doc.date, "di");
  return points;
}

export interface OcrPoint {
  [key: string]: number | string;
  m: string;
  jobs: number;
  acc: number;
}

/** Số lượt OCR và độ tin cậy trung bình theo tháng, tính từ hàng đợi OCR thật */
export function ocrSeriesByMonth(jobs: OcrJobRecord[], monthCount = 6): OcrPoint[] {
  const now = new Date();
  const points: OcrPoint[] = [];
  const sums = new Map<string, { total: number; confidenceSum: number; confidenceCount: number; point: OcrPoint }>();

  for (let offset = monthCount - 1; offset >= 0; offset--) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const point: OcrPoint = { m: `T${date.getMonth() + 1}`, jobs: 0, acc: 0 };
    points.push(point);
    sums.set(`${date.getFullYear()}-${date.getMonth()}`, { total: 0, confidenceSum: 0, confidenceCount: 0, point });
  }

  for (const job of jobs) {
    const date = new Date(job.createdAt);
    const bucket = sums.get(`${date.getFullYear()}-${date.getMonth()}`);
    if (!bucket) continue;
    bucket.total += 1;
    if (job.confidence) {
      bucket.confidenceSum += job.confidence;
      bucket.confidenceCount += 1;
    }
  }

  for (const bucket of sums.values()) {
    bucket.point.jobs = bucket.total;
    bucket.point.acc = bucket.confidenceCount ? Math.round(bucket.confidenceSum / bucket.confidenceCount) : 0;
  }
  return points;
}

export interface HourlyActivityPoint {
  [key: string]: number | string;
  t: string;
  events: number;
  documents: number;
}

/** Số sự kiện nhật ký theo khung giờ trong ngày hôm nay (dữ liệu vận hành thật) */
export function activityByHour(logs: { sortKey: number; entityType: string }[]): HourlyActivityPoint[] {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const buckets: HourlyActivityPoint[] = [];
  for (let hour = 0; hour < 24; hour += 4) {
    buckets.push({ t: `${String(hour).padStart(2, "0")}:00`, events: 0, documents: 0 });
  }
  for (const log of logs) {
    if (log.sortKey < startOfDay.getTime()) continue;
    const hour = new Date(log.sortKey).getHours();
    const bucket = buckets[Math.floor(hour / 4)];
    if (!bucket) continue;
    bucket.events += 1;
    if (log.entityType === "DOCUMENT") bucket.documents += 1;
  }
  return buckets;
}

/** Số lần ký số theo tháng, đếm từ nhật ký hành động SIGN */
export function signaturesByMonth(logs: { sortKey: number; action: string }[], monthCount = 6): number[] {
  const now = new Date();
  const counts = new Array(monthCount).fill(0);
  for (const log of logs) {
    if (log.action !== "SIGN") continue;
    const date = new Date(log.sortKey);
    const offset = (now.getFullYear() - date.getFullYear()) * 12 + (now.getMonth() - date.getMonth());
    const index = monthCount - 1 - offset;
    if (index >= 0 && index < monthCount) counts[index] += 1;
  }
  return counts;
}

export interface ApprovalPoint {
  approved: number;
  rejected: number;
  paper: number;
}

/** Thống kê phê duyệt / trả lại / phát hành giấy theo tháng, đếm từ nhật ký thật */
export function approvalsSeriesByMonth(
  logs: { sortKey: number; action: string }[],
  monthCount = 6,
): ApprovalPoint[] {
  const now = new Date();
  const points: ApprovalPoint[] = Array.from({ length: monthCount }, () => ({ approved: 0, rejected: 0, paper: 0 }));
  for (const log of logs) {
    const date = new Date(log.sortKey);
    const offset = (now.getFullYear() - date.getFullYear()) * 12 + (now.getMonth() - date.getMonth());
    const index = monthCount - 1 - offset;
    if (index < 0 || index >= monthCount) continue;
    if (log.action === "APPROVE" || log.action === "APPROVE_DEPT") points[index].approved += 1;
    else if (log.action === "RETURN_DRAFT" || log.action === "REJECT") points[index].rejected += 1;
    else if (log.action === "APPROVE_PAPER") points[index].paper += 1;
  }
  return points;
}

/** Xuất bảng dữ liệu ra file CSV (kèm BOM để Excel đọc đúng tiếng Việt) */
export function exportCsv(fileName: string, rows: (string | number)[][]) {
  const escape = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
  const csv = "﻿" + rows.map(row => row.map(escape).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Bảng dữ liệu công văn dùng chung cho các nút "Xuất báo cáo" */
export function buildDocumentReportRows(inbound: InboundDoc[], outbound: OutboundDoc[]): (string | number)[][] {
  return [
    ["Loại", "Số hiệu", "Trích yếu", "Cơ quan/Người soạn", "Ngày", "Trạng thái", "Sổ cấp 1", "Phòng xử lý", "Người xử lý"],
    ...inbound.map(doc => [
      "Đến", doc.refNo, doc.title, doc.from, doc.receivedDate || doc.date,
      INBOUND_STATUS_LABELS[doc.current_status], doc.bookEntryNo || "", doc.assignedDept || "", doc.assignedStaff || "",
    ]),
    ...outbound.map(doc => [
      "Đi", doc.refNo, doc.title, doc.author, doc.issueDate || doc.date,
      OUTBOUND_STATUS_LABELS[doc.current_status], doc.bookEntryNo || "", doc.draftingDept || "", doc.signer || "",
    ]),
  ];
}
