// Thu ảnh quá lớn về cỡ đã đo trước khi gửi đi nhận dạng.
//
// VÌ SAO: bên kiểm thử báo một trang OCR mất hơn 5 phút (List bug P2 #11). Máy chủ
// đo được 18,5 giây cho ảnh chụp điện thoại 3024×4032 (README), nhưng điện thoại
// đời mới chụp 48MP ra ảnh 6000×8000 — gấp bốn lần số điểm ảnh, và bộ dò vùng chữ
// (DB) chạy trên toàn ảnh nên chậm theo. Đường truyền lên máy chủ cũng nặng gấp bốn.
//
// KHÔNG thu nhỏ ảnh đã ở mức đo hay nhỏ hơn: mọi tham số OCR trong README được chọn
// bằng đo đạc trên cỡ ấy, đụng vào là phải đo lại CER. Chỉ ảnh LỚN HƠN mức đo mới bị
// đưa về mức đo — độ phân giải còn lại vẫn là thứ đã chứng minh đọc tốt.
//
// Tiện thể áp cờ xoay EXIF: điện thoại lưu ảnh dọc dưới dạng ngang kèm cờ, gửi
// nguyên byte thì máy chủ phải tự đoán chiều trang.

/** Cạnh dài tối đa, đúng cỡ ảnh chụp điện thoại đã đo CER trong README (4032). */
export const CANH_DAI_TOI_DA = 4032;

const CHAT_LUONG_JPEG = 0.92;

/**
 * Trả về chính tệp nếu không cần thu; trả về JPEG đã thu (và đã xoay đúng chiều)
 * nếu cạnh dài vượt mức. Trình duyệt không có createImageBitmap thì gửi nguyên.
 */
export async function thuNhoAnhNeuQuaLon(tep: File | Blob, canhToiDa: number = CANH_DAI_TOI_DA): Promise<Blob> {
  if (typeof createImageBitmap !== "function") return tep;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(tep, { imageOrientation: "from-image" });
  } catch {
    return tep; // định dạng lạ thì để máy chủ tự xử
  }
  try {
    const canhDai = Math.max(bitmap.width, bitmap.height);
    if (canhDai <= canhToiDa) return tep;
    const tiLe = canhToiDa / canhDai;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * tiLe);
    canvas.height = Math.round(bitmap.height * tiLe);
    const ctx = canvas.getContext("2d");
    if (!ctx) return tep;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", CHAT_LUONG_JPEG));
    return blob ?? tep;
  } finally {
    bitmap.close();
  }
}
