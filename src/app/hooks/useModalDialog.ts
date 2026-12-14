import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

/**
 * Hành vi bắt buộc của một hộp thoại chặn (modal): bẫy Tab bên trong hộp thoại,
 * Esc đóng, khóa cuộn nền và trả tiêu điểm về nơi vừa rời đi.
 *
 * Tách ra dùng chung vì trước đây chỉ hộp thoại quên mật khẩu làm đúng, còn các
 * hộp thoại soạn công văn / người dùng / phòng ban / nhật ký / trình ký thì Tab
 * vài lần là tiêu điểm trôi ra thanh điều hướng phía sau lớp phủ tối — người
 * dùng bàn phím thao tác vào phần giao diện họ không nhìn thấy.
 *
 * @param dialogRef phần tử bọc ngoài cùng của hộp thoại (nơi mang role="dialog")
 * @param onClose hàm đóng hộp thoại, dùng cho phím Esc
 * @param enabled đặt false khi hộp thoại đang đóng, dành cho nơi dựng hộp thoại
 *        ngay trong JSX của trang chứ không tách thành component riêng
 */
export function useModalDialog(
  dialogRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  enabled = true,
) {
  // Giữ hàm đóng trong ref để hiệu ứng không phải gắn lại mỗi lần cha vẽ lại:
  // gắn lại nghĩa là chạy phần dọn dẹp, mà phần dọn dẹp trả tiêu điểm về chỗ cũ —
  // người dùng đang gõ dở trong hộp thoại sẽ bị nhảy tiêu điểm ra ngoài.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!enabled) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? [])
        .filter(element => element.getAttribute("aria-hidden") !== "true");
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const outside = !dialogRef.current?.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || outside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || outside)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = originalOverflow;
      previouslyFocused?.focus();
    };
  }, [dialogRef, enabled]);
}
