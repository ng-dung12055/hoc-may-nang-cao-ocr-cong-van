// Định dạng và đọc mốc thời gian dùng chung.
//
// Trước đây mỗi màn tự định dạng một kiểu: bước workflow mới ghi "19:15 09-08"
// (giờ trước, gạch nối) còn dữ liệu nền là "31/07 08:10". Hệ quả dây chuyền:
//   · "Tỷ lệ đúng hạn" của mọi phòng ban luôn 0% vì không phân tích được mốc hoàn tất
//   · "Sự kiện hôm nay" và "Lượt OCR hôm nay" luôn 0 vì so tiền tố ngày với chuỗi
//     bắt đầu bằng giờ
//
// Từ nay: GHI theo một định dạng duy nhất, ĐỌC thì chấp nhận cả các định dạng cũ
// đang nằm trong database để dữ liệu lịch sử vẫn tính được.

/** Định dạng chuẩn cho mọi mốc thời gian mới ghi vào lịch sử xử lý */
export function formatTimestamp(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} `
    + `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Ngày hiện tại theo định dạng chuẩn dd/MM/yyyy */
export function formatDate(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/**
 * Đọc một mốc thời gian về Date, chấp nhận mọi định dạng đang có trong dữ liệu:
 *   "09/08/2026 19:15"  · định dạng chuẩn hiện nay
 *   "31/07 08:10"       · dữ liệu nền cũ (thiếu năm → lấy năm hiện tại)
 *   "19:15 09-08"       · bước workflow sinh bởi bản cũ (giờ đứng trước)
 *   "19:24:17 9/8/2026" · nhật ký hệ thống
 *   ISO 8601            · mốc do máy chủ trả về
 */
export function parseTimestamp(value?: string | number | null): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    const fromEpoch = new Date(value);
    return Number.isNaN(fromEpoch.getTime()) ? null : fromEpoch;
  }

  const text = value.trim();
  const currentYear = new Date().getFullYear();

  // ISO 8601 — "2026-08-09T19:15:00Z"
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    const iso = new Date(text);
    return Number.isNaN(iso.getTime()) ? null : iso;
  }

  // "HH:mm[:ss] dd/MM[/yyyy]" hoặc "HH:mm[:ss] dd-MM[-yyyy]" — giờ đứng trước
  const timeFirst = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s+(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?/.exec(text);
  if (timeFirst) {
    const [, hour, minute, second, day, month, year] = timeFirst;
    return build(year, month, day, hour, minute, second, currentYear);
  }

  // "dd/MM[/yyyy][ HH:mm[:ss]]" hoặc "dd-MM[-yyyy][ HH:mm]" — ngày đứng trước
  const dateFirst = /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(text);
  if (dateFirst) {
    const [, day, month, year, hour, minute, second] = dateFirst;
    return build(year, month, day, hour, minute, second, currentYear);
  }

  return null;
}

function build(
  year: string | undefined, month: string, day: string,
  hour: string | undefined, minute: string | undefined, second: string | undefined,
  fallbackYear: number,
): Date | null {
  const parsed = new Date(
    year ? Number(year) : fallbackYear,
    Number(month) - 1,
    Number(day),
    hour ? Number(hour) : 0,
    minute ? Number(minute) : 0,
    second ? Number(second) : 0,
  );
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Mốc thời gian này có rơi vào hôm nay không */
export function isToday(value?: string | number | null): boolean {
  const parsed = parseTimestamp(value);
  if (!parsed) return false;
  const now = new Date();
  return parsed.getFullYear() === now.getFullYear()
    && parsed.getMonth() === now.getMonth()
    && parsed.getDate() === now.getDate();
}
