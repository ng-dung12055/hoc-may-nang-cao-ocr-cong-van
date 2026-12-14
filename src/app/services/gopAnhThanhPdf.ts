// Gộp nhiều ảnh chụp thành MỘT tệp PDF ngay trên trình duyệt.
//
// VÌ SAO GỘP THÀNH PDF thay vì cho luồng OCR nhận nhiều ảnh: hồ sơ trong sổ giữ
// MỘT bản gốc (một fileId, một mã băm SHA-256). Công văn ba trang chụp bằng điện
// thoại là ba tệp JPG; lưu ba tệp là ba bản gốc rời cho một công văn, tra cứu và
// kiểm toàn vẹn đều rối. Gộp lại thành PDF thì phần còn lại của hệ thống — nhận
// dạng từng trang, lưu tệp, mở bản gốc, xác minh mã băm — chạy y như với bản scan
// nhiều trang, không phải sửa gì (List bug P2 #18).
//
// KÍCH THƯỚC TRANG = SỐ ĐIỂM ẢNH / 2. Bộ dựng ảnh trang PDF cho OCR (ocrService.
// dungAnhTrang) vẽ ở scale 2, nên trang rộng w/2 điểm sẽ được dựng lại thành đúng w
// điểm ảnh: OCR nhận lại ảnh ở độ phân giải gốc, không mất nét, không phình to.
//
// Ảnh đi qua canvas trước khi nhúng: điện thoại lưu ảnh dọc dưới dạng ngang kèm cờ
// xoay EXIF; nhúng thẳng byte gốc thì trang PDF nằm ngang. createImageBitmap áp
// cờ xoay đó, canvas xuất lại JPEG đã đứng thẳng. Trình duyệt cũ không có
// createImageBitmap thì dùng byte gốc — máy chủ OCR còn một lớp tự xoay trang.

import { thuNhoAnhNeuQuaLon } from "./thuNhoAnh";

const CHAT_LUONG_JPEG = 0.92;

function laPng(f: File) {
  return f.type === "image/png" || /\.png$/i.test(f.name);
}

export function laAnh(f: File) {
  return /^image\/(jpeg|png)$/.test(f.type) || /\.(jpe?g|png)$/i.test(f.name);
}

/** Đọc ảnh, áp cờ xoay EXIF, trả về JPEG đã đứng thẳng cùng kích thước. */
async function dungThangAnh(f: File): Promise<{ bytes: Uint8Array; png: boolean }> {
  if (typeof createImageBitmap !== "function") {
    return { bytes: new Uint8Array(await f.arrayBuffer()), png: laPng(f) };
  }
  let bitmap: ImageBitmap;
  try {
    // Thu ảnh quá lớn về cỡ đã đo trước khi nhúng: trang PDF đặt bằng nửa số điểm
    // ảnh, ảnh 48MP sẽ thành trang 4000pt và bị dựng lại thành canvas 8000px khi OCR.
    bitmap = await createImageBitmap(await thuNhoAnhNeuQuaLon(f), { imageOrientation: "from-image" });
  } catch {
    return { bytes: new Uint8Array(await f.arrayBuffer()), png: laPng(f) };
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Không dựng được canvas");
    // Nền trắng: PNG có vùng trong suốt mà nhúng JPEG thì vùng đó thành đen
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", CHAT_LUONG_JPEG));
    if (!blob) throw new Error("Không xuất được ảnh");
    return { bytes: new Uint8Array(await blob.arrayBuffer()), png: false };
  } finally {
    bitmap.close();
  }
}

/**
 * Gộp các ảnh (theo đúng thứ tự người dùng chọn) thành một tệp PDF.
 * Tên tệp lấy theo ảnh đầu, để văn thư còn nhận ra bộ ảnh nào.
 */
export async function gopAnhThanhPdf(anh: File[], baoTienDo?: (daXong: number, tong: number) => void): Promise<File> {
  if (anh.length === 0) throw new Error("Chưa có ảnh nào để gộp");
  const khongPhaiAnh = anh.find((f) => !laAnh(f));
  if (khongPhaiAnh) {
    throw new Error(`"${khongPhaiAnh.name}" không phải ảnh JPG/PNG — chọn nhiều tệp chỉ áp dụng cho ảnh chụp.`);
  }
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  for (let i = 0; i < anh.length; i += 1) {
    const { bytes, png } = await dungThangAnh(anh[i]);
    const hinh = png ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
    const rong = hinh.width / 2;
    const cao = hinh.height / 2;
    const trang = pdf.addPage([rong, cao]);
    trang.drawImage(hinh, { x: 0, y: 0, width: rong, height: cao });
    baoTienDo?.(i + 1, anh.length);
  }
  const bytes = await pdf.save();
  const goc = anh[0].name.replace(/\.[^.]+$/, "");
  return new File([bytes], `${goc}-${anh.length}-anh.pdf`, { type: "application/pdf" });
}
