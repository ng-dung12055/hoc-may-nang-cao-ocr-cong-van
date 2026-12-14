// Cổng chặn quyết định: tin lớp chữ có sẵn trong PDF, hay dựng ảnh ra rồi OCR?
//
// Quyết sai theo chiều "tin nhầm" thì hỏng nặng và hỏng lặng lẽ — công văn vào sổ
// với nội dung sai một phần ba mà giao diện vẫn báo độ tin cậy 100%. Đo trên 16 cặp
// PDF ↔ bản gõ tay trong data/OCR: 5 tệp có lớp chữ, 3 trong số đó là lớp chữ RÁC
// do máy quét OCR sẵn rồi nhét vào. Tin hết thì CER 31,61%, tự OCR lại thì 9,06%.
//
// Các mẫu chữ dưới đây chép nguyên từ những tệp đó, không phải chữ bịa ra.
import { matDoDau, dungDuocKhong, gomThanhDong, lopChuTuManh } from "../.build/lopChuPdf.mjs";

let hong = 0;
const kiem = (ten, dat, them = "") => {
  if (!dat) hong++;
  console.log(`${dat ? "PASS" : "FAIL"}: ${ten}${them ? ` — ${them}` : ""}`);
};

// Dựng một trang giả: `soDong` dòng chữ trải đều theo chiều dọc trang A4 842pt
const trang = (chuMoiDong, soDong, { tuY = 60, denY = 780 } = {}) => {
  const manh = [];
  for (let i = 0; i < soDong; i++) {
    const y = tuY + ((denY - tuY) * i) / Math.max(soDong - 1, 1);
    manh.push({ text: chuMoiDong, x0: 70, y0: y, x1: 520, y1: y + 12 });
  }
  return lopChuTuManh(manh, 595, 842);
};

console.log("=== Mật độ dấu tách được chữ gốc khỏi rác ===");
// Nguyên văn từ 2026_277_20_2026_QĐ-TTg.pdf — PDF born-digital thật
const GOC = "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM Độc lập - Tự do - Hạnh phúc THỦ TƯỚNG CHÍNH PHỦ";
// Nguyên văn từ Thông tư 15-2026-TT-NHNN.pdf — máy quét OCR sẵn rồi nhét vào
const RAC = "NGAN HANG NHA NIXOC CQNG HOA XA HOI CHU NGHIA VIVI' NAM DO 14p - Tir do - Hunh phtic";
// Nguyên văn từ Thông tư 10-2026-TT-NHNN.pdf — rác nặng hơn nữa
const RAC_NANG = "NGAIIEAIYG NEA NT'dC vtrlN4!r{ sii:4/tzozern-NHNN cQrc nd.l, xA uQr cu0 xcdl vET NAM";

kiem("chữ gốc có mật độ dấu cao", matDoDau(GOC) > 0.2, `${(matDoDau(GOC) * 100).toFixed(1)}%`);
kiem("lớp chữ rác gần như không có dấu", matDoDau(RAC) < 0.02, `${(matDoDau(RAC) * 100).toFixed(1)}%`);
kiem("lớp chữ rác nặng cũng vậy", matDoDau(RAC_NANG) < 0.02, `${(matDoDau(RAC_NANG) * 100).toFixed(1)}%`);
kiem("chuỗi rỗng không chia cho 0", matDoDau("") === 0);
kiem("chuỗi toàn số và dấu câu không chia cho 0", matDoDau("123 --- 456") === 0);

console.log("\n=== Quyết định của cổng chặn ===");
kiem("PDF born-digital: đọc thẳng", dungDuocKhong(trang(GOC, 30)).dungDuoc, "");
const racKQ = dungDuocKhong(trang(RAC, 30));
kiem("lớp chữ rác: PHẢI OCR lại", !racKQ.dungDuoc, racKQ.lyDo);
const racNangKQ = dungDuocKhong(trang(RAC_NANG, 30));
kiem("lớp chữ rác nặng: PHẢI OCR lại", !racNangKQ.dungDuoc, racNangKQ.lyDo);

console.log("\n=== Con dấu chữ ký số không được nhận nhầm là nội dung ===");
// Đây là ca đã gặp thật: công văn 6696/VPCP-CN là bản quét thuần, nhưng mang một
// lớp chữ 148 ký tự vẽ chồng lên — chính là con dấu chữ ký số. Nó ĐỦ DẤU TIẾNG
// VIỆT nên mật độ dấu một mình không chặn nổi; phải có thêm ngưỡng độ dài và ngưỡng
// phủ dọc trang. Tin nhầm thì toàn văn công văn chỉ còn đúng dòng "Thời gian ký".
const CON_DAU = [
  { text: "Người ký: CỔNG THÔNG TIN ĐIỆN TỬ CHÍNH PHỦ", x0: 70, y0: 20, x1: 300, y1: 30 },
  { text: "Email: thongtinchinhphu@chinhphu.vn", x0: 70, y0: 31, x1: 300, y1: 41 },
  { text: "Cơ quan: VĂN PHÒNG CHÍNH PHỦ", x0: 70, y0: 42, x1: 300, y1: 52 },
  { text: "Thời gian ký: 13.07.2026 09:11:10 +07:00", x0: 70, y0: 53, x1: 300, y1: 63 },
];
const dau = lopChuTuManh(CON_DAU, 595, 842);
kiem("con dấu có mật độ dấu cao — một mình nó không chặn được", matDoDau(dau.chu) > 0.08);
const dauKQ = dungDuocKhong(dau);
kiem("con dấu chữ ký số: PHẢI OCR lại", !dauKQ.dungDuoc, dauKQ.lyDo);

// Con dấu dài bất thường vẫn phải trượt, nhờ ngưỡng phủ dọc trang
const dauDai = lopChuTuManh(
  Array.from({ length: 12 }, (_, i) => ({
    text: "Người ký: CỔNG THÔNG TIN ĐIỆN TỬ CHÍNH PHỦ · Thời gian ký 13.07.2026 09:11:10",
    x0: 70, y0: 20 + i * 11, x1: 300, y1: 30 + i * 11,
  })), 595, 842);
const dauDaiKQ = dungDuocKhong(dauDai);
kiem("con dấu dài nhưng dồn một góc: vẫn PHẢI OCR lại", !dauDaiKQ.dungDuoc, dauDaiKQ.lyDo);

console.log("\n=== Gom mảnh chữ thành dòng ===");
// PDF vẽ chữ theo từng mảnh nhỏ, một từ hay bị tách làm nhiều mảnh liền nhau. Chèn
// dấu cách vào giữa mọi mảnh thì "Chính phủ" thành "C h í n h  p h ủ".
const manhLienNhau = gomThanhDong([
  { text: "Chính", x0: 100, y0: 50, x1: 130, y1: 62 },
  { text: " phủ", x0: 130, y0: 50, x1: 155, y1: 62 },
]);
kiem("mảnh liền nhau không bị chèn thêm dấu cách", manhLienNhau[0].text, "Chính phủ");
kiem("gom được đúng một dòng", manhLienNhau.length === 1);

// Hai cột thể thức nằm ngang nhau phải ra HAI KHỐI, không được gộp. Gộp thì máy chủ
// mất ranh giới cột và trả về "không nhận ra dải thân bài" — đã gặp thật khi thử
// điểm cuối /bo-cuc với toạ độ dòng của một quyết định born-digital.
const haiCot = gomThanhDong([
  { text: "VĂN PHÒNG CHÍNH PHỦ", x0: 60, y0: 50, x1: 200, y1: 62 },
  { text: "CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM", x0: 300, y0: 51, x1: 540, y1: 63 },
]);
kiem("hai cột cùng hàng tách thành hai khối", haiCot.length === 2,
  haiCot.map(d => d.text.slice(0, 20)).join(" | "));
kiem("khối trái đứng trước khối phải", haiCot[0]?.text.startsWith("VĂN PHÒNG"));

// Nhưng khe giữa các từ trong một dòng thân bài thì KHÔNG được tách
const motDong = gomThanhDong([
  { text: "Xét báo cáo,", x0: 70, y0: 50, x1: 150, y1: 62 },
  { text: "kiến nghị của Bộ Xây dựng", x0: 158, y0: 50, x1: 330, y1: 62 },
]);
kiem("khe giữa từ trong cùng dòng không bị tách", motDong.length === 1, motDong[0]?.text);

// Cái bẫy khó thấy nhất của ngưỡng tách: mẫu công văn chừa sẵn chỗ trống để điền
// tay ngày tháng, nên khe rộng tới 1,56 lần chiều cao chữ mà vẫn phải nằm CÙNG một
// khối. Đo được trên 37-bgddt.pdf. Hạ ngưỡng xuống 1,2 là khối địa danh ngày tháng
// vỡ làm ba mảnh.
const ngayThang = gomThanhDong([
  { text: "Hà Nội, ngày", x0: 340, y0: 95, x1: 405, y1: 107 },
  { text: "tháng", x0: 424, y0: 95, x1: 455, y1: 107 },   // khe 1,58 lần cao chữ
  { text: "năm 2026", x0: 474, y0: 95, x1: 534, y1: 107 },
]);
kiem("chỗ trống điền tay trong ngày tháng không làm vỡ khối", ngayThang.length === 1, ngayThang[0]?.text);

// Mảnh trong cùng một từ thì tuyệt đối không được chèn cách: khe 0,05 lần cao chữ
const trongTu = gomThanhDong([
  { text: "20", x0: 100, y0: 50, x1: 112, y1: 62 },
  { text: "/2026/QĐ-TTg", x0: 112.6, y0: 50, x1: 180, y1: 62 },
]);
kiem("mảnh trong cùng một từ nối liền", trongTu[0]?.text, "20/2026/QĐ-TTg");

// Lệch dọc nhỏ hơn nửa chiều cao chữ vẫn là cùng hàng; lệch cả dòng thì không
const haiDong = gomThanhDong([
  { text: "dòng trên", x0: 60, y0: 50, x1: 150, y1: 62 },
  { text: "dòng dưới", x0: 60, y0: 80, x1: 150, y1: 92 },
]);
kiem("hai dòng cách nhau không bị gộp", haiDong.length === 2);

kiem("không có mảnh nào thì trả mảng rỗng", gomThanhDong([]).length === 0);

console.log(hong === 0 ? "\nTẤT CẢ TEST LỚP CHỮ PDF PASS" : `\n${hong} TEST THẤT BẠI`);
process.exit(hong === 0 ? 0 : 1);
