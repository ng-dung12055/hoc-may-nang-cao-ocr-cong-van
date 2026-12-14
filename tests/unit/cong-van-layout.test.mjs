// Unit test cho bộ tách bố cục thể thức công văn (Nghị định 30/2020/NĐ-CP).
// Chạy trực tiếp trên mã nguồn thật thông qua bundle esbuild — xem tests/README.md.
import { layoutTuKhoi, parseCongVanLayout } from "../.build/congVanLayout.mjs";

let failures = 0;
const check = (name, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}: ${name} — nhận: ${JSON.stringify(actual)}${ok ? "" : ` (mong đợi: ${JSON.stringify(expected)})`}`);
};

// --- Văn bản OCR THẬT từ ảnh chụp điện thoại công văn 2653/UBCK-QLCB.
//     Giữ nguyên cả lỗi nhận dạng ("Công tỷ", "Mớc", "thuận") để test bám thực tế.
console.log("=== Công văn UBCKNN — ảnh chụp điện thoại, hai cột bị OCR gộp dòng ===");
const UBCK = [
  "BỘ TÀI CHÍNH CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM",
  "ỦY BAN CHỨNG KHOÁN NHÀ NƯỚC Độc lập - Tự do - Hạnh phúc",
  "Số: 2653/UBCK-QLCB Hà Nội, ngày 12 tháng 5 năm 2017",
  "V/v tài liệu báo cáo phát hành cổ phiếu để",
  "tăng vốn cổ phần từ nguồn vốn chủ sở hữu",
  "của CTCP Kỹ Nghệ Lạnh",
  "Kính gửi: Công ty cổ phần Kỹ Nghệ Lạnh",
  "Ủy ban chứng khoán Nhà nước (UBCKNN) đã nhận được Tài liệu báo",
  "cáo phát hành cổ phiếu để tăng vốn cổ phần từ nguồn vốn chủ sở hữu theo nội.",
  "UBCKNN thông báo để Công ty được biết và thực hiện.k",
  "Nơi nhận: ph - Như trên; TL. CHỦ TỊCH",
  "- HSX; VỤ TRƯỞNG VỤ QUẢN LÝ CHÀO BÁN CHỨNG KHOÁN",
  "- VSD;",
  "- Lưu: VT, QLCB, (05b). TAI CA",
  "Trương Lê Quốc Công",
].join("\n");
const ubck = parseCongVanLayout(UBCK);

check("Cơ quan chủ quản tách khỏi quốc hiệu cùng dòng", ubck.coQuanChuQuan, "BỘ TÀI CHÍNH");
check("Cơ quan ban hành tách khỏi tiêu ngữ cùng dòng", ubck.coQuanBanHanh, "ỦY BAN CHỨNG KHOÁN NHÀ NƯỚC");
check("Quốc hiệu", ubck.quocHieu, "CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM");
check("Tiêu ngữ", ubck.tieuNgu, "Độc lập - Tự do - Hạnh phúc");
// Ranh giới khó nhất: "QLCB Hà Nội" trông y hệt một địa danh hợp lệ
check("Số ký hiệu không bị địa danh nuốt mất", ubck.soKyHieu, "Số: 2653/UBCK-QLCB");
check("Địa danh và ngày tháng", ubck.diaDanhNgayThang, "Hà Nội, ngày 12 tháng 5 năm 2017");
check("Trích yếu giữ đủ 3 dòng", ubck.trichYeu.length, 3);
// Gửi MỘT nơi thì thể thức viết liền sau nhãn, không bóc nhãn ra dòng riêng
check("Kính gửi một nơi giữ nguyên một dòng", ubck.kinhGui, ["Kính gửi: Công ty cổ phần Kỹ Nghệ Lạnh"]);
// Hai dòng vật lý của cùng một đoạn phải được nối lại làm một
check("Dòng thân bài gom thành đoạn văn", ubck.noiDung[0],
  "Ủy ban chứng khoán Nhà nước (UBCKNN) đã nhận được Tài liệu báo cáo phát hành cổ phiếu để tăng vốn cổ phần từ nguồn vốn chủ sở hữu theo nội.");
// Dấu kết thúc "./." viết liền nét nên OCR đọc thành một chữ cái đơn dính sau dấu chấm
check("Trả lại dấu kết thúc văn bản", ubck.noiDung.at(-1),
  "UBCKNN thông báo để Công ty được biết và thực hiện./.");
// Ba việc cùng lúc: tách "Nơi nhận:" khỏi mục đầu tiên, bỏ nét bút của văn thư
// cạnh nhãn, và cắt chữ trên con dấu bị kéo sang từ cột chữ ký ("TAI CA")
check("Nơi nhận tách dòng và sạch ghi chú viết tay", ubck.noiNhan,
  ["Nơi nhận:", "- Như trên;", "- HSX;", "- VSD;", "- Lưu: VT, QLCB, (05b)."]);
check("Khối ký gồm quyền hạn, chức vụ, họ tên", ubck.khoiKy,
  ["TL. CHỦ TỊCH", "VỤ TRƯỞNG VỤ QUẢN LÝ CHÀO BÁN CHỨNG KHOÁN", "Trương Lê Quốc Công"]);

// --- Địa danh nhiều chữ và có viết tắt
console.log("=== Địa danh viết tắt nhiều chữ ===");
const HCM = parseCongVanLayout([
  "ỦY BAN NHÂN DÂN CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
  "THÀNH PHỐ HỒ CHÍ MINH Độc lập - Tự do - Hạnh phúc",
  "Số: 88/UBND-VX TP. Hồ Chí Minh, ngày 03 tháng 4 năm 2025",
  "V/v triển khai kế hoạch chuyển đổi số",
  "Kính gửi: Các sở, ban, ngành",
  "Nội dung triển khai như sau.",
].join("\n"));
check("Số ký hiệu khi địa danh có viết tắt", HCM.soKyHieu, "Số: 88/UBND-VX");
check("Địa danh viết tắt giữ nguyên", HCM.diaDanhNgayThang, "TP. Hồ Chí Minh, ngày 03 tháng 4 năm 2025");

// --- Không phải thể thức công văn thì phải trả null để nơi gọi in nguyên văn,
//     thà hiển thị thô còn hơn dựng sai hình dáng một văn bản hành chính.
console.log("=== Văn bản không theo thể thức ===");
check("Ghi chú thường trả về null", parseCongVanLayout(
  "Biên bản họp giao ban\nThời gian: 8h00 ngày 12/5\nThành phần: các phòng\nNội dung: rà soát tiến độ"), null);
check("Văn bản quá ngắn trả về null", parseCongVanLayout("Một dòng\nHai dòng"), null);

// --- Đường ưu tiên: dựng từ khối máy chủ đã phân vùng theo toạ độ.
//     Máy chủ trả kèm `text` (đã nối sẵn các dòng bằng dấu cách) và `lines`
//     (từng khung chữ). Chỉ `lines` giữ được ranh giới giữa các nơi nhận.
console.log("=== Kính gửi dựng từ khối toạ độ ===");
const khoi = (role, dongs) => ({
  role,
  column: "toanTrang",
  bbox: [0, 0, 1, 1],
  conf: 0.9,
  text: dongs.join(" "),
  lines: dongs.map(text => ({ text, conf: 0.9, bbox: [0, 0, 1, 1] })),
});

// Toạ độ và chữ thật của công văn 60/VPCP-KGVX (ảnh 960x1221), khối kinhGui gồm
// 5 khung chữ. Trước khi sửa, cả 5 bị `text` nối thành một dòng chạy dài.
const vpcp = layoutTuKhoi([
  khoi("soKyHieu", ["Số: 60VPCP-KGVX"]),
  khoi("kinhGui", [
    "Kính gửi;",
    "Ủy ban nhân dân thành phố Đà Nằng;",
    "- Bộ Thông tin và truyền thông;",
    "Bộ Khoa học và công nghệ",
    "- Bộ Y tế.",
  ]),
]);
check("Gửi nhiều nơi: nhãn tách riêng, mỗi nơi nhận một dòng", vpcp.kinhGui, [
  "Kính gửi:",
  "Ủy ban nhân dân thành phố Đà Nằng;",
  "- Bộ Thông tin và truyền thông;",
  "Bộ Khoa học và công nghệ",
  "- Bộ Y tế.",
]);

// Chữ thật của công văn Vân Đồn: bộ dò vùng gộp nhãn với nơi nhận đầu vào cùng
// MỘT khung. Phải cắt theo độ dài nhãn — cắt theo gạch đầu dòng sẽ xé đôi
// "Cẩm Phả - Vân Đồn", một địa danh chứ không phải hai mục.
const vanDon = layoutTuKhoi([
  khoi("soKyHieu", ["Số: 1234/UBND-VP"]),
  khoi("kinhGui", [
    "Kính gửi: - công an huyện",
    "- Đại diện cg vụ khu vực Cẩm Phả - Vân Đồn;",
    "- Công ty TNHH Vận tải Ka Long.",
  ]),
]);
check("Nhãn bị gộp chung khung thì bóc ra, địa danh có gạch nối không bị xé", vanDon.kinhGui, [
  "Kính gửi:",
  "- công an huyện",
  "- Đại diện cg vụ khu vực Cẩm Phả - Vân Đồn;",
  "- Công ty TNHH Vận tải Ka Long.",
]);

// Khối một khung thì giữ nguyên thể thức gửi một nơi, chỉ nắn nhãn
const motNoi = layoutTuKhoi([
  khoi("soKyHieu", ["Số: 2653/UBCK-QLCB"]),
  khoi("kinhGui", ["Kính gửi; Công Tỷ cố phần Kỹ Nghệ Lạnh"]),
]);
check("Khối một khung vẫn viết liền sau nhãn", motNoi.kinhGui, ["Kính gửi: Công Tỷ cố phần Kỹ Nghệ Lạnh"]);

check("Không có khối kính gửi thì trả mảng rỗng",
  layoutTuKhoi([khoi("soKyHieu", ["Số: 88/UBND-VX"])]).kinhGui, []);

// --- Bộ nhận dạng thỉnh thoảng trả chữ hoa lẫn chữ thường trên đúng những dòng mà
//     Nghị định 30 quy định viết HOA TOÀN BỘ. Trên khung toàn văn không nhìn ra vì
//     CSS đã in hoa sẵn, nhưng ô "Cơ quan gửi" lấy thẳng chuỗi nên hiện nguyên xi.
//     Ca thật: ảnh ghi "HỌC VIỆN NÔNG NGHIỆP VIỆT NAM", mô hình đọc ra
//     "Học Viện Nông NGHIỆP Việt Nam".
console.log("=== Nắn chữ hoa cho các ô thể thức bắt buộc viết hoa ===");
const hoaLan = layoutTuKhoi([
  khoi("soKyHieu", ["Số: 139/HVN-TCCB"]),
  khoi("coQuanChuQuan", ["BỘ NÔNG NGHIỆP VÀ PTNT"]),
  khoi("coQuanBanHanh", ["Học Viện Nông NGHIỆP Việt Nam"]),
  khoi("chucVuKy", ["KT. GIÁM Đốc"]),
  khoi("hoTenKy", ["Phạm Văn Cường"]),
]);
check("Tên cơ quan ban hành nắn về chữ hoa", hoaLan.coQuanBanHanh, "HỌC VIỆN NÔNG NGHIỆP VIỆT NAM");
check("Cơ quan chủ quản vốn đã đúng thì giữ nguyên", hoaLan.coQuanChuQuan, "BỘ NÔNG NGHIỆP VÀ PTNT");
check("Chức vụ ký cũng nắn về chữ hoa", hoaLan.khoiKy[0], "KT. GIÁM ĐỐC");
// Họ tên người ký viết hoa đầu từ, KHÔNG hoa toàn bộ — nắn hết là sai thể thức
check("Họ tên người ký giữ nguyên chữ hoa đầu từ", hoaLan.khoiKy[1], "Phạm Văn Cường");

// Đọc sai hẳn thành chữ thường thì ĐỪNG nắn: hoá thành chữ hoa trông rất tự tin sẽ
// che mất lỗi thật thay vì phơi nó ra cho văn thư đối soát.
// Không phải dạng viết hoa toàn bộ thì về dạng hợp lệ còn lại: hoa chữ đầu mỗi từ.
// Chỉ đụng chữ hoa chữ thường, không đụng bản thân các chữ cái — chữ nào bộ nhận
// dạng đọc sai thì vẫn sai nguyên để văn thư đối soát.
check("Đọc ra chữ thường thì về dạng hoa chữ đầu mỗi từ",
  layoutTuKhoi([khoi("soKyHieu", ["Số: 139/HVN-TCCB"]),
    khoi("coQuanBanHanh", ["học viện nông nghiệp việt nam"])]).coQuanBanHanh,
  "Học Viện Nông Nghiệp Việt Nam");
check("Chữ đọc sai vẫn sai nguyên, chỉ nắn hoa thường",
  layoutTuKhoi([khoi("soKyHieu", ["Số: 1/X"]),
    khoi("coQuanBanHanh", ["học viện nông nghlệp việt nam"])]).coQuanBanHanh,
  "Học Viện Nông Nghlệp Việt Nam");

console.log(failures === 0 ? "\nTẤT CẢ TEST BỐ CỤC PASS" : `\n${failures} TEST THẤT BẠI`);
process.exit(failures === 0 ? 0 : 1);
