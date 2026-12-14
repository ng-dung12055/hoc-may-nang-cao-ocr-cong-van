// Unit test cho bộ bóc tách trường nghiệp vụ từ text OCR (RQ1).
// Chạy trực tiếp trên mã nguồn thật thông qua bundle esbuild — xem tests/README.md.
import { extractDocumentFields } from "../.build/ocrFieldExtractor.mjs";

let failures = 0;
const check = (name, actual, expected) => {
  const ok = actual === expected;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}: ${name} — nhận: ${JSON.stringify(actual)} (mong đợi: ${JSON.stringify(expected)})`);
};

// --- Công văn VPCP: bố cục 2 cột bị OCR gộp dòng, có số văn bản tham chiếu trong nội dung
const VPCP = `VĂN PHÒNG CHÍNH PHỦ CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Độc lập - Tự do - Hạnh phúc
Số: 6082/VPCP-KGVX Hà Nội, ngày 26 tháng 7 năm 2020
V/v tăng cường thực hiện công tác
phòng, chống dịch Covid-19
Kính gửi:
- Ủy ban nhân dân thành phố Đà Nẵng;
(Thông báo số 253/TB-VPCP ngày 25 tháng 7 năm 2020).
Căn cứ Nghị định số 30/2020/NĐ-CP ngày 05 tháng 3 năm 2020.`;
console.log("=== Công văn VPCP (ảnh scan thực tế) ===");
const vpcp = extractDocumentFields(VPCP);
check("Số hiệu lấy đúng của chính văn bản", vpcp.docNo, "6082/VPCP-KGVX");
check("Cơ quan ban hành tách khỏi quốc hiệu", vpcp.from, "Văn Phòng Chính Phủ");
check("Ngày ban hành không lấy nhầm ngày tham chiếu", vpcp.issueDate, "26/07/2020");
check("Trích yếu viết hoa chữ đầu", vpcp.subject, "Tăng cường thực hiện công tác phòng, chống dịch Covid-19");

// --- Số viết tay bị OCR nhầm ký tự
console.log("=== Chuẩn hóa ký tự OCR nhầm ===");
check("6O8l -> 6081", extractDocumentFields(`VĂN PHÒNG CHÍNH PHỦ CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Số: 6O8l/VPCP-KGVX Hà Nội, ngày 26 tháng 7 năm 2020`).docNo, "6081/VPCP-KGVX");
check("GO82 -> 6082", extractDocumentFields(`VĂN PHÒNG CHÍNH PHỦ CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Số: GO82/VPCP-KGVX Hà Nội, ngày 26 tháng 7 năm 2020`).docNo, "6082/VPCP-KGVX");
check("Dấu chấm thay gạch nối trong ký hiệu", extractDocumentFields(`VĂN PHÒNG CHÍNH PHỦ CỌNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Số: 6082/VPCP.KGVX Hà Nội, ngày 26 tháng 7 năm 2020`).docNo, "6082/VPCP-KGVX");
check("Ngày 2l/O3 -> 21/03", extractDocumentFields(`SỞ NỘI VỤ CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Số: 45/SNV-VP Hà Nội, ngày 2l tháng O3 năm 2025`).issueDate, "21/03/2025");

// --- Không đọc được thì để trống, tuyệt đối không lấy dữ liệu của văn bản khác
console.log("=== Không nhận dạng được thì bỏ trống ===");
const unreadable = extractDocumentFields(`VĂN PHÒNG CHÍNH PHỦ CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Số: ..…/VPCP-KGVX Hà Nội, ngày %% tháng 7 năm 2020
Kính gửi: Các cơ quan liên quan
(Thông báo số 253/TB-VPCP ngày 25 tháng 7 năm 2020).`);
check("Số hiệu bỏ trống, không lấy số tham chiếu", unreadable.docNo, undefined);
check("Ngày bỏ trống, không lấy ngày tham chiếu", unreadable.issueDate, undefined);

const afterKinhGui = extractDocumentFields(`VĂN PHÒNG CHÍNH PHỦ CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Số: ..…/VPCP-KGVX
Kính gửi: Bộ Y tế
Căn cứ Thông báo số
253/TB-VPCP ngày 25 tháng 7 năm 2020 của Văn phòng Chính phủ.`);
check("Tham chiếu sau 'Kính gửi' vẫn bị loại (số hiệu)", afterKinhGui.docNo, undefined);
check("Tham chiếu sau 'Kính gửi' vẫn bị loại (ngày)", afterKinhGui.issueDate, undefined);

// --- Mẫu công văn in sạch, bố cục chuẩn
console.log("=== Công văn in sạch ===");
const clean = extractDocumentFields(`SỞ KHOA HỌC VÀ CÔNG NGHỆ CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Số: 128/2026/CV-SKHCN Độc lập - Tự do - Hạnh phúc
Hà Nội, ngày 08 tháng 08 năm 2026
CÔNG VĂN
V/v: Nghiệm thu đề tài nghiên cứu khoa học sinh viên năm 2026
Kính gửi: Trường Đại học Điện lực
Căn cứ Nghị định số 30/2020/NĐ-CP ngày 05 tháng 3 năm 2020.`);
check("Số hiệu", clean.docNo, "128/2026/CV-SKHCN");
check("Cơ quan ban hành", clean.from, "Sở Khoa Học và Công Nghệ");
check("Ngày ban hành", clean.issueDate, "08/08/2026");
check("Loại văn bản", clean.type, "Công văn");
check("Trích yếu không lấn sang dòng Kính gửi", clean.subject,
  "Nghiệm thu đề tài nghiên cứu khoa học sinh viên năm 2026");

console.log("\n=== Bien the OCR cua chu So ===");
for (const bienThe of ["Sô", "Sổ", "Sỗ", "Số"]) {
  const fields = extractDocumentFields([
    "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
    "BỘ GIÁO DỤC VÀ ĐÀO TẠO",
    bienThe + ": 4521/BGDĐT-KHCN",
    "Hà Nội, ngày 15 tháng 03 năm 2026",
    "V/v hướng dẫn triển khai đề tài",
    "Kính gửi: Các cơ sở giáo dục đại học",
  ].join("\n"));
  check("Nhận được số hiệu khi OCR đọc \"" + bienThe + "\"", fields.docNo, "4521/BGDĐT-KHCN");
}

console.log("\n=== Trich yeu ===");
const dinhLien = extractDocumentFields([
  "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
  "SỞ Y TẾ",
  "Số: 88/SYT-VP",
  "Hà Nội, ngày 02 tháng 04 năm 2026",
  "V/vhướng dẫn công tác phòng chống dịch",
  "Kính gửi: Các đơn vị trực thuộc",
].join("\n"));
check("Đọc được trích yếu khi thiếu khoảng trắng sau V/v",
  Boolean(dinhLien.subject && dinhLien.subject.includes("ướng dẫn công tác phòng chống dịch")), true);

const kyTuLa = extractDocumentFields([
  "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
  "SỞ NỘI VỤ",
  "Số: 12/SNV-VP",
  "Hà Nội, ngày 05 tháng 05 năm 2026",
  "V/v rà soát biên chế năm 2026",
  "\"Kính gửi: Các phòng ban trực thuộc",
].join("\n"));
check("Trích yếu không nuốt dòng Kính gửi khi OCR chèn dấu nháy",
  /K[íi]nh g[ửu]i/i.test(kyTuLa.subject || ""), false);

console.log("\n=== Khong lay so hieu cua van ban duoc nhac trong than ===");
for (const tuDan of ["Căn cứ Biên bản số 12/BB-HĐ", "Thực hiện Hợp đồng số 88/HĐ-KT", "Theo Giấy mời số 45/GM-UBND", "Xem tại số 777/BC-TTr"]) {
  const fields = extractDocumentFields([
    "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
    "SỞ KHOA HỌC VÀ CÔNG NGHỆ",
    "Hà Nội, ngày 20 tháng 06 năm 2026",
    "V/v nghiệm thu đề tài",
    "Kính gửi: Các đơn vị",
    tuDan + " ngày 10 tháng 5 năm 2025.",
  ].join("\n"));
  check("Không lấy nhầm số hiệu từ \"" + tuDan.split(" số ")[0] + "\"", fields.docNo, undefined);
}

// --- Công văn UBCKNN: cơ quan chủ quản nằm TRÊN cơ quan ban hành, trích yếu 3 dòng.
//     Văn bản OCR thật từ ảnh chụp điện thoại (SRF-CV-chap-thuan-UBCKNN.jpg).
console.log("=== Công văn UBCKNN (cơ quan chủ quản + cơ quan ban hành) ===");
const UBCK = `BỘ TÀI CHÍNH CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
ỦY BAN CHỨNG KHOÁN NHÀ NƯỚC Độc lập - Tự do - Hạnh phúc
Số: 2653/UBCK-QLCB Hà Nội, ngày 12 tháng 5 năm 2017
V/v tài liệu báo cáo phát hành cổ phiếu để
tăng vốn cổ phần từ nguồn vốn chủ sở hữu
của CTCP Kỹ Nghệ Lạnh
Kính gửi: Công ty cổ phần Kỹ Nghệ Lạnh
Ủy ban chứng khoán Nhà nước (UBCKNN) đã nhận được Tài liệu báo`;
const ubck = extractDocumentFields(UBCK);
check("Lấy cơ quan BAN HÀNH chứ không phải cơ quan chủ quản", ubck.from, "Ủy Ban Chứng Khoán Nhà Nước");
check("Số hiệu công văn UBCKNN", ubck.docNo, "2653/UBCK-QLCB");
check("Trích yếu gộp đủ 3 dòng", ubck.subject,
  "Tài liệu báo cáo phát hành cổ phiếu để tăng vốn cổ phần từ nguồn vốn chủ sở hữu của CTCP Kỹ Nghệ Lạnh");

// --- Tên cơ quan bị xuống dòng giữa chừng thì phải ghép lại
console.log("=== Tên cơ quan xuống dòng ===");
const UBND = `ỦY BAN NHÂN DÂN CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
THÀNH PHỐ HÀ NỘI Độc lập - Tự do - Hạnh phúc
Số: 120/UBND-VP Hà Nội, ngày 03 tháng 4 năm 2025
V/v triển khai kế hoạch chuyển đổi số
Kính gửi: Các sở, ban, ngành`;
check("Ghép lại tên cơ quan bị xuống dòng", extractDocumentFields(UBND).from, "Ủy Ban Nhân Dân Thành Phố Hà Nội");

console.log(failures === 0 ? "\nTẤT CẢ UNIT TEST PASS" : `\n${failures} TEST THẤT BẠI`);
process.exit(failures === 0 ? 0 : 1);
