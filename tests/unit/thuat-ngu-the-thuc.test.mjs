// Unit test cho bộ sửa cụm từ cố định của thể thức văn bản hành chính.
// Mọi chuỗi sai ở đây là KẾT QUẢ OCR THẬT, chép nguyên từ 7 công văn mẫu.
import { suaQuocHieu, suaTieuNgu, suaNhanMoDau, suaQuyenHanKy } from "../.build/thuatNguTheThuc.mjs";

let failures = 0;
const check = (name, actual, expected) => {
  const ok = actual === expected;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}: ${name} — nhận: ${JSON.stringify(actual)}${ok ? "" : ` (mong đợi: ${JSON.stringify(expected)})`}`);
};

const QUOC_HIEU = "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM";
const QUOC_HIEU_OA = "CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM";

console.log("=== Quốc hiệu: 4/5 công văn mẫu bị OCR đọc sai ===");
check("Thừa chữ và thừa số cuối dòng", suaQuocHieu("CỘNG HÒA XÃ HAi HỘI CHỦ NGHĨA VIỆT NAM 20"), QUOC_HIEU);
check("Đọc HỘI thành HỌ NỘI", suaQuocHieu("CỘNG HOÀ XÃ HỌ NỘI CHỦ NGHĨA VIỆT NAM"), QUOC_HIEU_OA);
check("Thừa chữ NỘI và số 19", suaQuocHieu("CỘNG HOÀ XÃ HỘI NỘI CHỦ NGHĨA VIỆT NAM 19"), QUOC_HIEU_OA);
check("Thừa chữ HỌ", suaQuocHieu("CỘNG HÒA XÃ HỌ HỘI CHỦ NGHĨA VIỆT NAM"), QUOC_HIEU);
check("Đọc đúng thì giữ nguyên", suaQuocHieu(QUOC_HIEU_OA), QUOC_HIEU_OA);
// "CỘNG HOÀ" là biến thể chính tả hợp lệ trên bản giấy, không phải lỗi máy —
// ghép về dạng GẦN NHẤT nên nó không bị đổi sang dạng kia.
check("Không đổi biến thể chính tả hợp lệ", suaQuocHieu("CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM"), QUOC_HIEU_OA);
check("Văn bản của Đảng dùng tiêu đề riêng", suaQuocHieu("ĐẢNG CỘNG SẢN VIỆT NAM"), "ĐẢNG CỘNG SẢN VIỆT NAM");

console.log("=== Không được sửa bừa vào chuỗi không phải quốc hiệu ===");
// Công văn của Đảng không có tiêu ngữ nên dòng địa danh bị xếp vào ô tiêu ngữ.
// Nó phải được giữ nguyên, sửa thành "Độc lập - Tự do - Hạnh phúc" là bịa nội dung.
check("Địa danh ngày tháng bị xếp nhầm ô", suaTieuNgu("Hà Nội, ngày 18tháng 3 năm 2021"), "Hà Nội, ngày 18tháng 3 năm 2021");
check("Tên cơ quan không bị nắn thành quốc hiệu", suaQuocHieu("ỦY BAN CHỨNG KHOÁN NHÀ NƯỚC"), "ỦY BAN CHỨNG KHOÁN NHÀ NƯỚC");
check("Trích yếu giữ nguyên", suaTieuNgu("V/v tăng cường thực hiện công tác"), "V/v tăng cường thực hiện công tác");

console.log("=== Tiêu ngữ ===");
check("Thừa chữ cuối dòng", suaTieuNgu("Độc lập - Tự do - Hạnh phúc núch"), "Độc lập - Tự do - Hạnh phúc");
check("Thừa chữ trị", suaTieuNgu("Độc lập - Tự do - Hạnh phúc trị"), "Độc lập - Tự do - Hạnh phúc");
check("Đọc đúng thì giữ nguyên", suaTieuNgu("Độc lập - Tự do - Hạnh phúc"), "Độc lập - Tự do - Hạnh phúc");

console.log("=== Nhãn mở đầu: chỉ nắn nhãn, giữ nguyên nội dung riêng ===");
check("Chấm phẩy thành hai chấm", suaNhanMoDau("Kính gửi; Ủy ban nhân dân thành phố Đà Nằng"), "Kính gửi: Ủy ban nhân dân thành phố Đà Nằng");
check("Bỏ gạch đầu dòng thừa trước Số", suaNhanMoDau("- Số: 60VPCP-KGVX"), "Số: 60VPCP-KGVX");
check("Thiếu hai chấm sau Số", suaNhanMoDau("Số 73-CV/BTGDUK"), "Số: 73-CV/BTGDUK");
check("Nơi nhận thiếu hai chấm", suaNhanMoDau("Nơi nhận"), "Nơi nhận:");
check("Nội dung sau nhãn không bị đụng", suaNhanMoDau("Kính gửi: Công Tỷ cố phần Kỹ Nghệ Lạnh"), "Kính gửi: Công Tỷ cố phần Kỹ Nghệ Lạnh");
check("Dòng không có nhãn thì giữ nguyên", suaNhanMoDau("Trương Lê Quốc Công"), "Trương Lê Quốc Công");

console.log("=== Quyền hạn ký ===");
check("Gạch chéo thành dấu chấm", suaQuyenHanKy("K/T TRƯỞNG BAN"), "KT. TRƯỞNG BAN");
check("Đọc đúng thì giữ nguyên", suaQuyenHanKy("TL. CHỦ TỊCH"), "TL. CHỦ TỊCH");
check("Không đụng dòng không có ký hiệu", suaQuyenHanKy("VỤ TRƯỞNG VỤ QUẢN LÝ"), "VỤ TRƯỞNG VỤ QUẢN LÝ");

console.log(failures === 0 ? "\nTẤT CẢ TEST THUẬT NGỮ PASS" : `\n${failures} TEST THẤT BẠI`);
process.exit(failures === 0 ? 0 : 1);
