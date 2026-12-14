// Gộp bố cục nhiều trang thành một văn bản.
//
// Có bài kiểm thử riêng vì lỗi nó chữa RẤT KHÓ THẤY: công văn PDF nhiều trang OCR
// xong vẫn báo thành công, toàn văn vẫn lưu đủ vào hồ sơ, chỉ MÀN HÌNH ĐỐI SOÁT
// hiện mỗi nội dung trang đầu. Nhìn qua thì tưởng OCR đọc sót, mà thật ra chỗ hỏng
// nằm ở bước gộp: `layouts.find(l => l?.complete)` lấy trang đầu rồi bỏ hết phần
// còn lại. Không có bài kiểm thử thì lần sau ai sửa lại chỗ này cũng không biết.
import { gopBoCucNhieuTrang } from "../.build/gopBoCuc.mjs";

let failures = 0;
const check = (name, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}: ${name} — nhận: ${JSON.stringify(actual)}${ok ? "" : ` (mong đợi: ${JSON.stringify(expected)})`}`);
};

const khoi = (role, text) => ({
  role, column: "toanTrang", bbox: [0, 0, 1, 1], conf: 0.9, text,
  lines: [{ text, conf: 0.9, bbox: [0, 0, 1, 1] }],
});
const trang = (complete, ...blocks) => ({
  schema: 1, pageWidth: 960, pageHeight: 1221, lineHeight: 20, skewDegrees: 0,
  complete, reason: "", blocks,
});

const vaiTro = bo => bo.blocks.map(b => b.role);
const chu = bo => bo.blocks.map(b => b.text);

console.log("=== Một trang thì giữ nguyên ===");
const motTrang = trang(true, khoi("quocHieu", "CỘNG HÒA..."), khoi("noiDung", "Thân bài."));
check("Một trang: không đụng gì", gopBoCucNhieuTrang([motTrang]).blocks.length, 2);

console.log("=== Nhiều trang: thân bài phải nối đủ ===");
// Đúng dáng một công văn PDF thật: trang đầu có thể thức, trang giữa chỉ thân bài
// (nên complete = false), trang cuối có nơi nhận và khối ký.
const gop = gopBoCucNhieuTrang([
  trang(true,
    khoi("quocHieu", "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM"),
    khoi("soKyHieu", "Số: 26/2023/QĐ-TTg"),
    khoi("kinhGui", "Kính gửi: Các Bộ"),
    khoi("noiDung", "Thân bài trang 1.")),
  trang(false, khoi("noiDung", "Thân bài trang 2.")),
  trang(false,
    khoi("noiDung", "Thân bài trang 3."),
    khoi("noiNhan", "Nơi nhận: - Như trên;"),
    khoi("chucVuKy", "THỦ TƯỚNG"),
    khoi("hoTenKy", "Phạm Minh Chính")),
]);

check("Thân bài của CẢ BA trang đều còn", chu(gop).filter(t => t.startsWith("Thân bài")),
  ["Thân bài trang 1.", "Thân bài trang 2.", "Thân bài trang 3."]);
check("Ô đầu văn bản chỉ lấy một lần", vaiTro(gop).filter(v => v === "quocHieu").length, 1);
check("Nơi nhận lấy từ trang cuối", chu(gop).includes("Nơi nhận: - Như trên;"), true);
check("Khối ký lấy từ trang cuối", chu(gop).filter(t => t === "THỦ TƯỚNG" || t === "Phạm Minh Chính").length, 2);
check("Thứ tự: thể thức đầu, rồi thân bài, rồi nơi nhận và khối ký", vaiTro(gop),
  ["quocHieu", "soKyHieu", "kinhGui", "noiDung", "noiDung", "noiDung", "noiNhan", "chucVuKy", "hoTenKy"]);

console.log("=== Các trường hợp suy biến ===");
check("Không trang nào dựng đủ thể thức thì trả undefined",
  gopBoCucNhieuTrang([trang(false, khoi("noiDung", "a")), undefined]), undefined);
check("Danh sách rỗng trả undefined", gopBoCucNhieuTrang([]), undefined);
check("Toàn undefined trả undefined", gopBoCucNhieuTrang([undefined, undefined]), undefined);

// Trang sau cũng dựng đủ thể thức (văn bản đính kèm nhiều quyết định): vẫn chỉ lấy
// ô đầu văn bản MỘT LẦN, không nhân đôi quốc hiệu giữa bài.
const haiTrangDayDu = gopBoCucNhieuTrang([
  trang(true, khoi("quocHieu", "CỘNG HÒA 1"), khoi("noiDung", "A")),
  trang(true, khoi("quocHieu", "CỘNG HÒA 2"), khoi("noiDung", "B")),
]);
// Trang 2 cũng có quốc hiệu (một văn bản kèm theo): ô thể thức chỉ lấy MỘT lần từ
// trang đầu, còn chữ của trang 2 — kể cả dòng quốc hiệu của nó — vẫn giữ trong thân
// bài. Bản cũ bỏ hẳn, tức mất chữ trên màn hình đối soát.
check("Hai trang cùng đủ thể thức: quốc hiệu vẫn chỉ một, chữ trang 2 không mất", vaiTro(haiTrangDayDu),
  ["quocHieu", "noiDung", "noiDung", "noiDung"]);
check("...dòng quốc hiệu của trang 2 nằm trong thân bài", chu(haiTrangDayDu).includes("CỘNG HÒA 2"), true);

console.log("=== Công văn kèm mẫu ở trang 2 (ảnh chụp hai trang) ===");
// Đúng ca đã gặp: trang 1 là công văn có chữ ký, trang 2 là mẫu đơn kèm theo. Máy
// chủ phân vùng trang 2 theo hình học nên xếp phần đầu vào "khac", phần cuối vào
// "noiNhan". Bản gộp cũ: vứt "khac", lấy "noiNhan" của trang 2 làm nơi nhận, đặt
// cạnh chữ ký của trang 1 — người dùng thấy "nội dung hai trang không nối với nhau".
const khoiNhieuDong = (role, ...dong) => ({
  role, column: "toanTrang", bbox: [0, 0, 1, 1], conf: 0.9, text: dong.join(" "),
  lines: dong.map(text => ({ text, conf: 0.9, bbox: [0, 0, 1, 1] })),
});
const kemMau = gopBoCucNhieuTrang([
  trang(true,
    khoi("quocHieu", "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM"),
    khoi("soKyHieu", "Số: 5139/BCT-TTTN"),
    khoi("noiDung", "Bộ Công Thương đề nghị."),
    khoi("noiNhan", "Nơi nhận: - Như trên;"),
    khoi("chucVuKy", "TL. BỘ TRƯỞNG"),
    khoi("hoTenKy", "Trần Duy Đông")),
  trang(false,
    khoiNhieuDong("khac", "Theo Quy định tiêu chuẩn doanh nghiệp.", "Công ty xin gửi kèm hồ sơ", "và đề nghị xác nhận."),
    khoiNhieuDong("noiNhan", "Công ty tự chịu trách nhiệm.", "GIÁM ĐỐC CÔNG TY")),
]);
check("Khối ký lấy từ trang CÓ chữ ký (trang 1), không phải trang cuối",
  chu(kemMau).slice(-3), ["Nơi nhận: - Như trên;", "TL. BỘ TRƯỞNG", "Trần Duy Đông"]);
check("Phần 'khac' của trang 2 KHÔNG mất, và được gom thành đoạn theo dấu câu",
  chu(kemMau).filter(t => t.startsWith("Theo Quy định") || t.startsWith("Công ty xin")),
  ["Theo Quy định tiêu chuẩn doanh nghiệp.", "Công ty xin gửi kèm hồ sơ và đề nghị xác nhận."]);
check("'noiNhan' của trang mẫu thành thân bài, không thành nơi nhận của công văn",
  kemMau.blocks.filter(b => b.role === "noiNhan").map(b => b.text), ["Nơi nhận: - Như trên;"]);
check("Thứ tự đọc: thể thức, thân bài trang 1, toàn bộ trang 2, rồi chân văn bản", vaiTro(kemMau),
  ["quocHieu", "soKyHieu", "noiDung", "noiDung", "noiDung", "noiDung", "noiDung", "noiNhan", "chucVuKy", "hoTenKy"]);

console.log("=== Không trang nào có chữ ký thì không bịa chân văn bản ===");
const khongKy = gopBoCucNhieuTrang([
  trang(true, khoi("quocHieu", "CỘNG HÒA"), khoi("noiDung", "A")),
  trang(false, khoi("noiNhan", "Nơi nhận: - Lưu.")),
]);
check("Nơi nhận không đi kèm chữ ký thì nằm ở thân bài", vaiTro(khongKy), ["quocHieu", "noiDung", "noiDung"]);

console.log(failures === 0 ? "\nTẤT CẢ TEST GỘP BỐ CỤC PASS" : `\n${failures} TEST THẤT BẠI`);
process.exit(failures === 0 ? 0 : 1);
