// Hạn xử lý công văn đến.
//
// Luật này quyết định màu sắc và hàng đợi ở nhiều màn hình. Trước đây mỗi nơi tự
// viết lại, và đó là kiểu lỗi rất khó thấy: bảng điều khiển đếm ra một con số, sổ
// công văn lọc ra một con số khác, không ai biết bên nào đúng.
//
// Mọi ca đều truyền NGÀY CỐ ĐỊNH vào. Bài kiểm thử dùng ngày thật sẽ đổi kết quả
// theo thời điểm chạy và hỏng vào một hôm nào đó mà không ai đụng gì tới mã.
import { tinhTrangHan, soNgayConLai, quaHan, nhanHan, SO_NGAY_SAP_DEN_HAN } from "../.build/hanXuLy.mjs";

let hong = 0;
/**
 * So GIÁ TRỊ THẬT với giá trị mong đợi.
 *
 * Bản đầu của tệp này nhận tham số thứ hai làm cờ đạt/không đạt, nên mọi giá trị
 * khác rỗng đều báo PASS mà không so gì cả — kể cả khi hàm trả về sai. Chỉ lộ ra
 * khi có một ca mong đợi `null` và nó báo FAIL trên một hàm đang chạy đúng.
 */
const kiem = (ten, thuc, mongDoi) => {
  const dat = JSON.stringify(thuc) === JSON.stringify(mongDoi);
  if (!dat) hong++;
  console.log(`${dat ? "PASS" : "FAIL"}: ${ten} — nhận ${JSON.stringify(thuc)}${dat ? "" : `, mong đợi ${JSON.stringify(mongDoi)}`}`);
};

const HOM_NAY = new Date(2026, 7, 12); // 12/08/2026
const hs = (deadline, current_status = "DANG_XU_LY") => ({ deadline, current_status });

console.log("=== Phân loại tình trạng hạn ===");
kiem("quá hạn", tinhTrangHan(hs("10/08/2026"), HOM_NAY), "quaHan");
kiem("hạn đúng hôm nay -> sắp đến hạn", tinhTrangHan(hs("12/08/2026"), HOM_NAY), "sapDenHan");
kiem("còn 3 ngày -> sắp đến hạn", tinhTrangHan(hs("15/08/2026"), HOM_NAY), "sapDenHan");
kiem("còn 4 ngày -> còn hạn", tinhTrangHan(hs("16/08/2026"), HOM_NAY), "conHan");
kiem("không có hạn", tinhTrangHan(hs(undefined), HOM_NAY), "khongCoHan");
kiem("ngưỡng sắp đến hạn là 3 ngày", SO_NGAY_SAP_DEN_HAN, 3);

console.log("\n=== Hồ sơ đã xong thì KHÔNG tính quá hạn ===");
// Chỗ này sai là hàng đợi quá hạn đầy hồ sơ đã đóng từ năm ngoái, và người dùng
// thôi nhìn tới nó — mất luôn tác dụng của cảnh báo.
for (const tt of ["HOAN_TAT", "LUU_TRU", "TU_CHOI"]) {
  kiem(`trạng thái ${tt} -> daXong dù hạn đã qua`, tinhTrangHan(hs("01/01/2026", tt), HOM_NAY), "daXong");
  kiem("  và không bị tính là quá hạn", quaHan(hs("01/01/2026", tt), HOM_NAY), false);
}

console.log("\n=== Đếm ngày ===");
kiem("quá hạn 2 ngày", soNgayConLai(hs("10/08/2026"), HOM_NAY), -2);
kiem("còn đúng 0 ngày khi hạn là hôm nay", soNgayConLai(hs("12/08/2026"), HOM_NAY), 0);
kiem("còn 5 ngày", soNgayConLai(hs("17/08/2026"), HOM_NAY), 5);
kiem("không có hạn -> null", soNgayConLai(hs(undefined), HOM_NAY), null);

// Giờ trong ngày không được ảnh hưởng: so theo NGÀY, không theo mốc thời gian.
// Không cắt giờ thì một hồ sơ hạn hôm nay sẽ nhảy sang "quá hạn" từ 00:00:01.
const chieuMuon = new Date(2026, 7, 12, 23, 59, 59);
kiem("hạn hôm nay, xét lúc 23:59 -> vẫn chưa quá hạn", quaHan(hs("12/08/2026"), chieuMuon), false);

console.log("\n=== Nhãn hiển thị ===");
kiem("quá hạn có nhãn đỏ kèm số ngày", nhanHan(hs("09/08/2026"), HOM_NAY)?.chu, "Quá hạn 3 ngày");
kiem("hạn hôm nay ghi rõ 'Hạn hôm nay'", nhanHan(hs("12/08/2026"), HOM_NAY)?.chu, "Hạn hôm nay");
kiem("sắp đến hạn ghi số ngày còn lại", nhanHan(hs("14/08/2026"), HOM_NAY)?.chu, "Còn 2 ngày");
// Còn hạn thoải mái thì không hiện nhãn: sổ nào cũng đầy nhãn xanh thì mắt thôi để
// ý, và đúng lúc cần chú ý tới hai màu kia lại không thấy.
kiem("còn hạn thoải mái -> không hiện nhãn", nhanHan(hs("30/09/2026"), HOM_NAY), null);
kiem("đã xong -> không hiện nhãn", nhanHan(hs("01/01/2026", "HOAN_TAT"), HOM_NAY), null);
kiem("không có hạn -> không hiện nhãn", nhanHan(hs(undefined), HOM_NAY), null);

console.log(hong === 0 ? "\nTẤT CẢ TEST HẠN XỬ LÝ PASS" : `\n${hong} TEST THẤT BẠI`);
process.exit(hong === 0 ? 0 : 1);
