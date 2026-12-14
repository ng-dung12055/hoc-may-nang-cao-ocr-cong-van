// Đọc nội dung .docx ngay tại trình duyệt.
//
// Trước đây màn tiếp nhận ghi "Hỗ trợ PDF, DOCX, JPG, PNG" nhưng DOCX thì không hề
// được đọc: người dùng tải lên rồi phải gõ tay toàn bộ metadata, không hiểu vì sao.
//
// Tệp mẫu dựng ngay trong bài kiểm thử chứ không để sẵn tệp nhị phân trong kho: một
// tệp .docx thật là hộp đen, sửa được nội dung mà không ai đọc nổi diff, và không
// nói lên được ca nào đang kiểm.
import { docVanBanWord } from "../.build/vanBanWord.mjs";

let hong = 0;
const kiem = (ten, dat, them = "") => {
  if (!dat) hong++;
  console.log(`${dat ? "PASS" : "FAIL"}: ${ten}${them ? ` — ${them}` : ""}`);
};

// ---- Bộ đóng gói ZIP tối thiểu, đủ để dựng tệp mẫu ----
const soNho = n => new Uint8Array([n & 255, (n >> 8) & 255]);
const soLon = n => new Uint8Array([n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255]);
const noi = (...phan) => {
  const tong = phan.reduce((t, p) => t + p.length, 0);
  const ra = new Uint8Array(tong);
  let i = 0;
  for (const p of phan) { ra.set(p, i); i += p.length; }
  return ra;
};

async function dongZip(tep, nen) {
  const ten = new TextEncoder().encode(tep.ten);
  const goc = new TextEncoder().encode(tep.noiDung);
  let than = goc;
  if (nen) {
    const luong = new Blob([goc]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    than = new Uint8Array(await new Response(luong).arrayBuffer());
  }
  const cach = nen ? 8 : 0;
  // CRC để 0: bộ đọc không kiểm CRC, và bài kiểm thử này không kiểm tra bộ đọc CRC
  const dauCucBo = noi(soLon(0x04034b50), soNho(20), soNho(0), soNho(cach), soNho(0), soNho(0),
    soLon(0), soLon(than.length), soLon(goc.length), soNho(ten.length), soNho(0), ten);
  const viTriDau = 0;
  const mucTT = noi(soLon(0x02014b50), soNho(20), soNho(20), soNho(0), soNho(cach), soNho(0), soNho(0),
    soLon(0), soLon(than.length), soLon(goc.length), soNho(ten.length), soNho(0), soNho(0),
    soNho(0), soNho(0), soLon(0), soLon(viTriDau), ten);
  const daiTT = mucTT.length;
  const viTriTT = dauCucBo.length + than.length;
  const cuoi = noi(soLon(0x06054b50), soNho(0), soNho(0), soNho(1), soNho(1),
    soLon(daiTT), soLon(viTriTT), soNho(0));
  return noi(dauCucBo, than, mucTT, cuoi);
}

const lamTep = async (ten, noiDung, { nen = true, tenTep = "mau.docx" } = {}) =>
  new File([await dongZip({ ten, noiDung }, nen)], tenTep);

const THAN_XML = `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>
<w:p><w:r><w:t>BỘ Y TẾ</w:t></w:r></w:p>
<w:p><w:r><w:t>Số: </w:t></w:r><w:r><w:t>12/2026/TT-BYT</w:t></w:r></w:p>
<w:p><w:r><w:t>Kính gửi:</w:t></w:r><w:tab/><w:r><w:t>Các Sở Y tế</w:t></w:r></w:p>
<w:p><w:r><w:t>Dòng một</w:t></w:r><w:br/><w:r><w:t>Dòng hai</w:t></w:r></w:p>
<w:p><w:r><w:t>Ký hiệu &amp; dấu &lt;ngoặc&gt;</w:t></w:r></w:p>
</w:body></w:document>`;

console.log("=== Đọc được nội dung ===");
const kq = await docVanBanWord(await lamTep("word/document.xml", THAN_XML));
const dong = kq.chu.split("\n").filter(Boolean);
kiem("lấy đúng dòng đầu", dong[0], "BỘ Y TẾ");

// Word cắt một dòng thành nhiều mảnh <w:r>; nối lại phải liền, không chèn thêm cách
kiem("mảnh trong cùng đoạn nối liền thành một dòng", dong[1], "Số: 12/2026/TT-BYT");

// Ranh giới đoạn phải thành xuống dòng: bộ bóc tách trường dò theo TỪNG DÒNG
// ("Số:", "Kính gửi:"), dồn hết vào một dòng là hỏng hết phần nhận trường.
kiem("mỗi đoạn là một dòng riêng", dong.length >= 5, `${dong.length} dòng`);
kiem("ngắt dòng mềm w:br cũng thành dòng mới", kq.chu.includes("Dòng một\nDòng hai"));
kiem("thực thể XML được giải mã", dong.at(-1), "Ký hiệu & dấu <ngoặc>");
kiem("đếm số ký tự", kq.soKyTu > 0 && kq.soKyTu === kq.chu.replace(/\s+/g, " ").length);

console.log("\n=== Tệp lưu không nén cũng đọc được ===");
const khongNen = await docVanBanWord(await lamTep("word/document.xml", THAN_XML, { nen: false }));
kiem("nội dung giống hệt bản có nén", khongNen.chu, kq.chu);

console.log("\n=== Hỏng thì báo rõ, không trả chữ rỗng ===");
const bat = async (mo, tenCa, chua) => {
  try {
    await mo();
    kiem(tenCa, false, "không ném lỗi");
  } catch (e) {
    kiem(tenCa, e.message.includes(chua), e.message.slice(0, 80));
  }
};
// .doc đời cũ là định dạng nhị phân OLE, mở kiểu này không ra. Phải nói thẳng và
// chỉ đường làm tiếp, chứ không im lặng trả về rỗng rồi để người dùng tự đoán.
const thieuThan = await lamTep("word/khac.xml", THAN_XML);
const rong = await lamTep("word/document.xml", "<w:document></w:document>");
await bat(() => docVanBanWord(new File([new Uint8Array([1, 2, 3])], "cu.doc")), ".doc đời cũ báo lỗi có hướng dẫn", "lưu lại thành .docx");
await bat(() => docVanBanWord(new File([new Uint8Array(200)], "hong.docx")), "tệp không phải ZIP báo lỗi", "hỏng hoặc không đúng định dạng");
await bat(() => docVanBanWord(thieuThan), "ZIP thiếu document.xml báo lỗi", "thiếu word/document.xml");
await bat(() => docVanBanWord(rong), "tệp không có chữ nào báo lỗi", "không có chữ nào");

console.log(hong === 0 ? "\nTẤT CẢ TEST ĐỌC WORD PASS" : `\n${hong} TEST THẤT BẠI`);
process.exit(hong === 0 ? 0 : 1);
