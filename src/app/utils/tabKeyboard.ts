import type { KeyboardEvent } from "react";

/**
 * Điều hướng giữa các tab bằng phím mũi tên / Home / End theo chuẩn ARIA Tabs.
 * Gắn vào phần tử `role="tablist"`; các nút con phải mang `role="tab"`.
 *
 * Lý do tách ra dùng chung: các bộ tab trong dự án đã khai báo `role="tablist"`
 * và `aria-selected` nhưng không xử lý phím, nên trình đọc màn hình thông báo
 * "tab 1 / 2 đã chọn" rồi người dùng bấm mũi tên theo thói quen mà không có gì
 * xảy ra — khai báo vai trò tab nhưng không cư xử như tab còn khó dùng hơn là
 * để chúng làm nút thường.
 */
export function moveTabFocusByArrowKey(event: KeyboardEvent<HTMLElement>) {
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'));
  const current = tabs.indexOf(event.target as HTMLElement);
  if (tabs.length === 0 || current < 0) return;

  let target: HTMLElement | undefined;
  if (event.key === "ArrowRight") target = tabs[(current + 1) % tabs.length];
  else if (event.key === "ArrowLeft") target = tabs[(current - 1 + tabs.length) % tabs.length];
  else if (event.key === "Home") target = tabs[0];
  else if (event.key === "End") target = tabs[tabs.length - 1];
  if (!target) return;

  event.preventDefault();
  target.focus();
  // Mô hình "tự động chọn" của ARIA: chuyển tiêu điểm là chuyển luôn nội dung,
  // đúng như khi bấm chuột vào tab đó.
  target.click();
}
