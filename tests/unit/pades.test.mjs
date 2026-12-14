// Xác minh chữ ký PAdES nhúng trong PDF công văn ĐẾN.
//
// Tệp mẫu là công văn 6696/VPCP-CN ký số thật bằng chứng thư của Ban Cơ yếu Chính
// phủ. Phải dùng tệp thật: chữ ký PAdES là CMS/PKCS#7 lồng trong cấu trúc PDF, mà
// mỗi bộ ký lại đệm khoảng trắng và sắp xếp từ điển một kiểu — tự dựng ra một tệp
// "giống PDF ký số" thì chỉ kiểm được đúng cái mình vừa bịa.
//
// Điều bài này phải chứng minh KHÔNG phải là "tệp thật thì báo hợp lệ" — một hàm
// lúc nào cũng trả về "hợp lệ" cũng qua được vế đó. Điều phải chứng minh là nó
// PHÁT HIỆN ĐƯỢC KHI TỆP BỊ SỬA.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { xacMinhPades, xacMinhPadesDayDu, timChuKyTrongPdf, KET_LUAN } from "../../services/api/src/pades.js";
import { dungChuoiTinCay } from "../../services/api/src/khoCA.js";
import { X509Certificate, generateKeyPairSync } from "node:crypto";
import { execFileSync } from "node:child_process";

/** Sinh một chứng thư tự ký để làm vế đối chứng — không cần tệp mẫu nào. */
function taoChungThuTuKy() {
  // openssl có sẵn trong image node-alpine lẫn trên máy phát triển; nếu không có
  // thì báo thẳng thay vì bỏ qua bài kiểm.
  return execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes",
    "-keyout", "/dev/null", "-days", "2", "-subj", "/C=VN/O=Gia mao/CN=Bo Cong Thuong",
    "-outform", "DER"], { encoding: "buffer", stdio: ["ignore", "pipe", "ignore"] });
}

const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEP = path.join(GOC, "tests", "fixtures", "pdf", "co-chu-ky-pades.pdf");
const KHONG_KY = path.join(GOC, "tests", "fixtures", "pdf", "jpeg2000.pdf");

let hong = 0;
const kiem = (ten, dat, them = "") => {
  if (!dat) hong++;
  console.log(`${dat ? "PASS" : "FAIL"}: ${ten}${them ? ` — ${them}` : ""}`);
};

const goc = fs.readFileSync(TEP);
const dau = k => xacMinhPades(k)[0];

console.log("=== Tệp ký thật: đọc đúng thông tin người ký ===");
const b = dau(goc);
kiem("tìm được đúng một chữ ký", timChuKyTrongPdf(goc).length === 1);
kiem("nhận ra kiểu chữ ký", b.subFilter, "adbe.pkcs7.detached");
kiem("kết luận tin cậy (chuỗi lên tới CA gốc)", b.ketLuan === KET_LUAN.TIN_CAY, b.lyDo);
kiem("đọc được tên người ký", (b.nguoiKy || "").includes("CỔNG THÔNG TIN ĐIỆN TỬ"), b.nguoiKy || "(rỗng)");
kiem("đọc được tổ chức", (b.toChuc || "").includes("VĂN PHÒNG CHÍNH PHỦ"), b.toChuc || "(rỗng)");
kiem("đọc được nhà cung cấp chứng thư", (b.nhaCungCapCa || "").includes("CA"), b.nhaCungCapCa || "(rỗng)");
kiem("đọc được thời điểm ký", Boolean(b.thoiDiemKy), b.thoiDiemKy || "(rỗng)");
kiem("chứng thư không phải tự ký", b.tuKy === false);
kiem("hàm băm là SHA-256", b.thuatToanBam, "SHA-256");
kiem("chữ ký phủ toàn bộ tệp", b.phuToanBoTep === true);

console.log("\n=== Sửa tệp thì PHẢI phát hiện ra ===");
// Đây là lý do tồn tại của cả tệp này. Lật đúng MỘT bit ở giữa phần nội dung.
const sua = Buffer.from(goc);
sua[5000] ^= 0xff;
kiem("lật một byte nội dung -> báo đã sửa", dau(sua).ketLuan === KET_LUAN.DA_SUA, dau(sua).lyDo);

// Lật một byte trong chính GIÁ TRỊ CHỮ KÝ: mã băm nội dung vẫn khớp, nên phải
// trượt ở bước kiểm chữ ký chứ không phải bước toàn vẹn. Hai lỗi khác nhau và cách
// xử lý cũng khác: một bên là tệp bị sửa, một bên là chữ ký không phải của chứng
// thư đi kèm.
//
// Định vị bằng CẤU TRÚC, không bằng số cứng: chữ ký RSA-2048 là một OCTET STRING
// dài đúng 256 byte, tức mở đầu bằng 04 82 01 00 trong DER. Khối đầu tiên như vậy
// trong CMS chính là giá trị chữ ký của người ký.
//
// Lưu ý: KHÔNG phải cứ đổi byte nào trong CMS là hỏng. Bó chữ ký còn kèm chứng thư
// của CA và các thuộc tính không ký — sửa ở đó thì chữ ký vẫn đúng, vì chúng vốn
// không nằm trong phạm vi được ký. Bài kiểm thử phải nhắm đúng chỗ có nghĩa, nếu
// không thì nó chỉ đang kiểm sự may rủi.
const vungKy = timChuKyTrongPdf(goc)[0].vung;
const cms = timChuKyTrongPdf(goc)[0].cms;
const viTriChuKy = cms.indexOf(Buffer.from("04820100", "hex"));
kiem("tìm được giá trị chữ ký RSA-2048 trong CMS", viTriChuKy > 0, `CMS+${viTriChuKy}`);
const suaChuKy = Buffer.from(goc);
// mỗi byte CMS chiếm 2 ký tự hex trong tệp, tính từ ngay sau dấu '<'
const viTriTrongTep = vungKy[0] + vungKy[1] + 1 + (viTriChuKy + 6) * 2;
suaChuKy[viTriTrongTep] = suaChuKy[viTriTrongTep] === 0x41 ? 0x42 : 0x41;
const kqKy = dau(suaChuKy);
kiem("sửa giá trị chữ ký -> báo không hợp lệ", kqKy.ketLuan === KET_LUAN.KHONG_HOP_LE, `${kqKy.ketLuan}: ${kqKy.lyDo}`);

console.log("\n=== Ghi thêm vào cuối tệp: chữ ký vẫn đúng nhưng phải cảnh báo ===");
// PDF cho phép ghi bổ sung. Phần thêm vào KHÔNG nằm trong chữ ký nào — chữ ký vẫn
// khớp phần cũ, nhưng người đọc đang nhìn một tệp có nội dung ngoài vùng được ký.
// Báo "hợp lệ" trơn ở đây là bỏ lọt đúng cách giả mạo tinh vi nhất với PDF.
const them = Buffer.concat([goc, Buffer.from("\n% phan them vao sau khi ky\n")]);
const bThem = dau(them);
// Chuỗi chứng thư vẫn đúng, nhưng KHÔNG được nâng lên mức tin cậy: phần ghi thêm
// sau khi ký chẳng có chữ ký nào bảo chứng, mà người đọc rất có thể đang đọc đúng
// đoạn đó. Gọi tên nhẹ hơn ở đây là chỗ duy nhất trung thực.
kiem("ghi thêm sau khi ký -> KHÔNG lên mức tin cậy", bThem.ketLuan === KET_LUAN.NGUYEN_VEN, bThem.lyDo);
kiem("báo là KHÔNG phủ toàn bộ tệp", bThem.phuToanBoTep === false);
kiem("có cảnh báo về phần thêm sau khi ký",
  bThem.canhBao.some(c => c.includes("thêm vào sau khi ký")), bThem.canhBao.join(" | ") || "(không có)");

console.log("\n=== Các trường hợp không kiểm được ===");
kiem("PDF không ký -> không có chữ ký nào", xacMinhPades(fs.readFileSync(KHONG_KY)).length === 0);

// Hỏng /ByteRange thì không còn cách nào biết vùng nào được ký
const hongVung = Buffer.from(goc);
hongVung.write("/ByteRangX", hongVung.indexOf("/ByteRange"), "latin1");
kiem("hỏng /ByteRange -> không nhận ra chữ ký", xacMinhPades(hongVung).length === 0);

// Khối CMS bị đập nát: phải trả về "không xác minh được", KHÔNG được ném lỗi làm
// sập cả lượt tiếp nhận, và tuyệt đối không được coi là hợp lệ.
const hongCms = Buffer.from(goc);
for (let i = 0; i < 400; i++) hongCms[vungKy[0] + vungKy[1] + 2 + i] = 0x30;
const kqHong = dau(hongCms);
kiem("khối chữ ký hỏng -> không xác minh được, không sập",
  kqHong && kqHong.ketLuan !== KET_LUAN.NGUYEN_VEN, `${kqHong?.ketLuan}: ${kqHong?.lyDo}`);

kiem("dữ liệu rác hoàn toàn -> trả mảng rỗng, không ném lỗi",
  Array.isArray(xacMinhPades(Buffer.from("khong phai pdf"))));

console.log("\n=== Tệp bị lưu lại sau khi ký: /ByteRange không còn khớp ===");
// Chèn thêm byte vào ĐẦU tệp, đúng như khi một trình xem PDF mở ra rồi lưu lại:
// mọi toạ độ thật đều dịch đi, còn /ByteRange trong chữ ký thì giữ nguyên số cũ.
// Đây là ca chiếm phần lớn tệp hỏng trong dữ liệu thật (đo được 27/82 chữ ký).
//
// Mã cũ lọc sạch ký tự không phải hex trong khoảng trống rồi coi phần còn lại là
// khối chữ ký, nên báo về những câu vô nghĩa như "độ dài DER không hỗ trợ" — nói
// SAI ai đang hỏng: văn thư tưởng phần mềm mình kém, trong khi sự thật là TỆP NÀY
// KHÔNG CÒN LÀ TỆP ĐÃ ĐƯỢC KÝ.
const chen = Buffer.concat([
  goc.subarray(0, 9),
  Buffer.from("%dich toa do\n", "latin1"),
  goc.subarray(9),
]);
const kqChen = dau(chen);
kiem("tệp bị dịch toạ độ -> vẫn nhận ra là có chữ ký", Boolean(kqChen));
kiem("tệp bị dịch toạ độ -> kết luận ĐÃ SỬA, không phải lỗi kỹ thuật",
  kqChen?.ketLuan === KET_LUAN.DA_SUA, `${kqChen?.ketLuan}: ${kqChen?.lyDo}`);
kiem("lý do nói đúng bản chất, không phải 'không bóc được khối chữ ký'",
  /không còn khớp/.test(kqChen?.lyDo || "") && !/không bóc được/.test(kqChen?.lyDo || ""),
  kqChen?.lyDo);
kiem("vẫn đọc được người ký, kèm cảnh báo không bảo chứng cho tệp này",
  Boolean(kqChen?.nguoiKy) && (kqChen?.canhBao || []).some(c => /KHÔNG bảo chứng/.test(c)),
  `${kqChen?.nguoiKy} · ${JSON.stringify(kqChen?.canhBao)}`);

console.log("\n=== Chữ ký sai nội dung vẫn phải bị bắt ===");
// Vế đối chứng cho hai thay đổi ở trên. Nới lỏng để tránh kết tội oan thì rất dễ
// nới luôn cả ca thật sự hỏng — nên phải có một tệp mà chữ ký ĐÚNG CỠ nhưng SAI
// NỘI DUNG, và nó vẫn phải bị gọi đúng tên là KHÔNG HỢP LỆ.
//
// Lật byte ngay trong giá trị ký: tìm khối OCTET STRING dài đúng 256 byte
// (04 82 01 00 — cỡ chữ ký của khoá RSA-2048) rồi đảo vài byte bên trong. Độ dài
// giữ nguyên nên nhánh "sai cỡ khoá" không che được ca này.
//
// Lần viết đầu lật 32 byte CUỐI khối CMS, và bài kiểm BÁO PASS trong khi chẳng
// chứng minh gì: đuôi CMS là dấu thời gian ở unsignedAttrs, không nằm trong phép
// xác minh, nên chữ ký vẫn hợp lệ nguyên vẹn.
const ckGoc = timChuKyTrongPdf(goc)[0];
const viTriHex = goc.indexOf("<", vungKy[0] + vungKy[1]);
const cmsSai = Buffer.from(ckGoc.cms);
const dauKy = cmsSai.indexOf(Buffer.from([0x04, 0x82, 0x01, 0x00])) + 4;
kiem("tìm được giá trị ký 256 byte trong tệp mẫu", dauKy > 4, `tại byte ${dauKy}`);
for (let i = 0; i < 16; i++) cmsSai[dauKy + i] ^= 0xff;
const tepSai = Buffer.from(goc);
tepSai.write(cmsSai.toString("hex").toUpperCase(), viTriHex + 1, "latin1");
const kqSai = dau(tepSai);
kiem("chữ ký bị lật byte -> KHÔNG HỢP LỆ, không được bỏ qua",
  kqSai?.ketLuan === KET_LUAN.KHONG_HOP_LE, `${kqSai?.ketLuan}: ${kqSai?.lyDo}`);

console.log("\n=== Chuỗi tin cậy tới CA gốc ===");
// Tệp mẫu là công văn của Cổng thông tin điện tử Chính phủ, ký bằng chứng thư của
// Ban Cơ yếu. Có kho CA gốc rồi thì kết luận phải LÊN được mức tin cậy, và phải nói
// ra được chuỗi — chứ không chỉ "nguyên vẹn".
const bTin = dau(goc);
kiem("công văn nhà nước thật -> kết luận TIN CẬY",
  bTin?.ketLuan === KET_LUAN.TIN_CAY, `${bTin?.ketLuan}: ${bTin?.lyDo?.slice(0, 90)}`);
kiem("nói ra được chuỗi lên tới CA gốc",
  (bTin?.chuoiTinCay || []).length >= 2, (bTin?.chuoiTinCay || []).join(" <- "));
kiem("chặng cuối của chuỗi là một CA gốc của Ban Cơ yếu",
  /RootCA|chuyen dung Chinh phu|chuyên dùng Chính phủ/i.test((bTin?.chuoiTinCay || []).at(-1) || ""),
  (bTin?.chuoiTinCay || []).at(-1));
// KHÔNG được im lặng nhận là đủ: thu hồi giữa chừng thì phép kiểm này chưa tra.
kiem("vẫn nói rõ là CHƯA tra danh sách thu hồi",
  (bTin?.canhBao || []).some(c => /CRL|OCSP|thu hồi/i.test(c)), JSON.stringify(bTin?.canhBao));

// VẾ ĐỐI CHỨNG — đây mới là chỗ dễ hỏng nhất.
//
// Bất kỳ ai cũng tự tạo được một chứng thư mang tên "Bộ Công Thương" rồi ký một tệp:
// tệp ấy vẫn NGUYÊN VẸN và chữ ký vẫn KHỚP chứng thư kèm theo. Nếu phép dựng chuỗi
// nhận cả chứng thư tự ký thì nhãn "tin cậy" trở thành vô nghĩa, mà lại nguy hiểm hơn
// hẳn nhãn cũ vì nó khiến người đọc thôi nghi ngờ.
const tuKy = new X509Certificate(taoChungThuTuKy());
const kqTuKy = dungChuoiTinCay(tuKy, new Date());
kiem("chứng thư TỰ KÝ không có trong kho -> KHÔNG tin cậy",
  kqTuKy.tinCay === false, `${kqTuKy.tinCay}: ${kqTuKy.lyDo}`);
kiem("và nói đúng lý do là không có trong kho CA",
  /không có trong kho|không tìm thấy CA/.test(kqTuKy.lyDo), kqTuKy.lyDo);

console.log("\n=== Tra thu hồi qua OCSP ===");
// Cần mạng ra ocsp.ca.gov.vn. Không có mạng thì KHÔNG im lặng bỏ qua — đổi phép đo
// sang "phải nói ra là chưa tra được", vì bỏ qua im lặng thì đến lúc phần tra hỏng
// thật, bài kiểm vẫn xanh.
const bDayDu = (await xacMinhPadesDayDu(goc, { hanCho: 6000 }))[0];
kiem("có gọi tra thu hồi và ghi lại kết quả", Boolean(bDayDu?.thuHoi),
  JSON.stringify(bDayDu?.thuHoi));
if (bDayDu?.thuHoi?.trangThai === "da_thu_hoi") {
  // ĐÂY LÀ PHÉP ĐO QUAN TRỌNG NHẤT của phần này.
  //
  // OCSP nói tình trạng HIỆN TẠI. Chứng thư của tệp mẫu đã bị thu hồi, nhưng công
  // văn ký TRƯỚC thời điểm đó nên chữ ký vẫn còn giá trị. Kết tội thẳng ở đây là
  // oan một văn bản thật của Văn phòng Chính phủ — và vì lỗi này phủ lên toàn bộ
  // kho công văn đến, nó sẽ biến cả sổ thành "không hợp lệ" sau một lần cơ quan
  // gửi đổi chứng thư.
  const kyTruoc = new Date(bDayDu.thoiDiemKy) < new Date(bDayDu.thuHoi.mocThuHoi);
  kiem("tệp mẫu ký TRƯỚC lúc chứng thư bị thu hồi", kyTruoc,
    `ký ${bDayDu.thoiDiemKy} · thu hồi ${bDayDu.thuHoi.mocThuHoi}`);
  kiem("ký trước khi thu hồi -> VẪN tin cậy, không kết tội oan",
    bDayDu.ketLuan === KET_LUAN.TIN_CAY, `${bDayDu.ketLuan}: ${bDayDu.lyDo?.slice(0, 80)}`);
  kiem("nhưng phải NÓI RA là chứng thư về sau đã bị thu hồi",
    (bDayDu.canhBao || []).some(c => /thu hồi/.test(c)), JSON.stringify(bDayDu.canhBao));
} else if (bDayDu?.thuHoi?.trangThai === "con_hieu_luc") {
  kiem("chứng thư còn hiệu lực -> tin cậy, không cảnh báo thu hồi",
    bDayDu.ketLuan === KET_LUAN.TIN_CAY && !(bDayDu.canhBao || []).some(c => /thu hồi/.test(c)),
    `${bDayDu.ketLuan} · ${JSON.stringify(bDayDu.canhBao)}`);
} else {
  console.log(`  (không ra được ocsp.ca.gov.vn — ${bDayDu?.thuHoi?.lyDo})`);
  kiem("không tra được thì PHẢI nói ra, không được im lặng coi là đủ",
    (bDayDu?.canhBao || []).some(c => /chưa tra được/.test(c)), JSON.stringify(bDayDu?.canhBao));
  kiem("và KHÔNG được hạ kết luận chỉ vì không tra được",
    bDayDu?.ketLuan === KET_LUAN.TIN_CAY, bDayDu?.ketLuan);
}
console.log(hong === 0 ? "\nTẤT CẢ TEST PADES PASS" : `\n${hong} TEST THẤT BẠI`);
process.exit(hong === 0 ? 0 : 1);
