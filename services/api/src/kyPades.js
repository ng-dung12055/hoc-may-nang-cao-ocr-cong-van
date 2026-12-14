// Ký công văn đi theo chuẩn PAdES — nhúng chữ ký vào chính cấu trúc PDF.
//
// Trước đây hệ thống ký một chuỗi JSON rồi lưu vào bảng `digital_signatures`, còn
// PDF phát hành chỉ VẼ một khối chữ ký kèm mã băm. Chữ ký ấy có thật và kiểm được,
// nhưng nó nằm NGOÀI tệp: mở PDF bằng Adobe Reader hay bất kỳ phần mềm nào khác
// đều không thấy chữ ký số nào. Với văn bản của cơ quan nhà nước gửi ra ngoài, nơi
// nhận không dùng hệ thống này thì không có cách nào kiểm.
//
// KHOÁ KHÔNG RỜI MÁY NGƯỜI KÝ. Luật giao dịch điện tử đòi khoá bí mật thuộc sự
// kiểm soát duy nhất của người ký; để khoá trên máy chủ là quản trị viên ký thay
// được lãnh đạo mà không ai phân biệt nổi. Nên luồng tách làm hai chặng:
//
//   chuanBiKy()  máy chủ dựng PDF có chỗ trống cho chữ ký, tính /ByteRange, băm
//                vùng byte ấy, gói thành signedAttrs, rồi TRẢ RA đúng chuỗi byte
//                cần ký. Không đụng tới khoá.
//   (trình duyệt ký bằng WebCrypto — hoặc về sau là USB token qua phần mềm ký)
//   hoanTatKy()  máy chủ lắp CMS SignedData và ghi vào đúng chỗ trống đó.
//
// Đổi nguồn khoá (trình duyệt → USB token) chỉ thay chặng giữa, hai chặng này giữ
// nguyên. Đó là lý do tách như vậy ngay từ đầu.
import { createHash } from "node:crypto";
import { PDFDocument, PDFName, PDFNumber, PDFHexString, PDFString, PDFArray } from "pdf-lib";
import { tlv, seq, octet, bocChungThu } from "./ocsp.js";

/** Chỗ trống dành cho khối CMS, tính bằng byte. Dư dả cho chứng thư 2048 bit. */
const CHO_TRONG = 8192;

const OID = {
  data: "1.2.840.113549.1.7.1",
  signedData: "1.2.840.113549.1.7.2",
  contentType: "1.2.840.113549.1.9.3",
  messageDigest: "1.2.840.113549.1.9.4",
  signingTime: "1.2.840.113549.1.9.5",
  sha256: "2.16.840.1.101.3.4.2.1",
  rsa: "1.2.840.113549.1.1.1",
};

/** Mã hoá OID dạng chấm thành DER. */
function oid(chuoi) {
  const p = chuoi.split(".").map(Number);
  const b = [p[0] * 40 + p[1]];
  for (const n of p.slice(2)) {
    const g = [];
    let x = n;
    do { g.unshift(x & 0x7f); x >>>= 7; } while (x > 0);
    for (let i = 0; i < g.length - 1; i++) g[i] |= 0x80;
    b.push(...g);
  }
  return tlv(0x06, Buffer.from(b));
}
const setOf = (...p) => tlv(0x31, Buffer.concat(p));
const NULL_DER = Buffer.from([0x05, 0x00]);
const algo = o => seq(oid(o), NULL_DER);
/** UTCTime "YYMMDDHHMMSSZ" — CMS dùng UTCTime cho signingTime tới năm 2049. */
const utcTime = d => tlv(0x17, Buffer.from(
  d.toISOString().replace(/^\d\d(\d\d)-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d).*$/, "$1$2$3$4$5$6") + "Z", "latin1"));

/**
 * Dựng PDF có SẴN CHỖ TRỐNG cho chữ ký, và trả ra đúng chuỗi byte cần ký.
 *
 * `pdfGoc` là PDF nội dung đã sinh sẵn (services/api/src/signedPdf.js).
 */
export async function chuanBiKy(pdfGoc, { tenNguoiKy, lyDo, diaDiem, thoiDiem = new Date() } = {}) {
  const tài = await PDFDocument.load(pdfGoc);
  const ctx = tài.context;

  // /ByteRange phải giữ NGUYÊN ĐỘ DÀI sau khi điền số thật, nếu không mọi toạ độ
  // phía sau dịch đi và chính /ByteRange vừa ghi lại trỏ sai. Dựng sẵn bốn số đủ
  // rộng rồi ghi đè bằng số thật có đệm khoảng trắng cho vừa đúng chỗ.
  const vungGia = PDFArray.withContext(ctx);
  for (const n of [0, 9999999999, 9999999999, 9999999999]) vungGia.push(PDFNumber.of(n));

  const tuDien = ctx.obj({
    Type: "Sig",
    Filter: "Adobe.PPKLite",
    SubFilter: "adbe.pkcs7.detached",
    ByteRange: vungGia,
    Contents: PDFHexString.of("0".repeat(CHO_TRONG * 2)),
    M: PDFString.fromDate(thoiDiem),
    ...(tenNguoiKy ? { Name: PDFString.of(tenNguoiKy) } : {}),
    ...(lyDo ? { Reason: PDFString.of(lyDo) } : {}),
    ...(diaDiem ? { Location: PDFString.of(diaDiem) } : {}),
  });
  const refChuKy = ctx.register(tuDien);

  const trang = tài.getPage(0);
  const oKy = ctx.obj({
    Type: "Annot",
    Subtype: "Widget",
    FT: "Sig",
    Rect: [0, 0, 0, 0],
    V: refChuKy,
    T: PDFString.of("ChuKySo1"),
    F: 132,                        // in ra được + không hiện trên màn: ô ký ẩn
    P: trang.ref,
  });
  const refO = ctx.register(oKy);
  trang.node.set(PDFName.of("Annots"), ctx.obj([refO]));
  tài.catalog.set(PDFName.of("AcroForm"), ctx.obj({ SigFlags: 3, Fields: [refO] }));

  // useObjectStreams: false — chữ ký PDF làm việc trên byte thô, nén đối tượng vào
  // luồng thì không còn định vị được /Contents để ghi đè.
  const byte = Buffer.from(await tài.save({ useObjectStreams: false }));

  // Định vị chuỗi hex rỗng vừa ghi ra.
  const dauHex = byte.indexOf(Buffer.from("/Contents <", "latin1")) >= 0
    ? byte.indexOf(Buffer.from("/Contents <", "latin1")) + "/Contents ".length
    : byte.indexOf(Buffer.from("/Contents<", "latin1")) + "/Contents".length;
  if (dauHex < 10) throw new Error("không tìm thấy chỗ trống chữ ký trong PDF vừa dựng");
  const cuoiHex = byte.indexOf(0x3e, dauHex);   // '>'
  if (cuoiHex < 0) throw new Error("chỗ trống chữ ký không đóng đúng");

  // /ByteRange thật: [0, tới trước '<', từ sau '>', phần còn lại]
  const vung = [0, dauHex, cuoiHex + 1, byte.length - (cuoiHex + 1)];
  const dauVung = byte.indexOf(Buffer.from("/ByteRange", "latin1"));
  const dauNgoac = byte.indexOf(0x5b, dauVung);          // '['
  const cuoiNgoac = byte.indexOf(0x5d, dauNgoac);        // ']'
  const chuoiMoi = `[${vung.join(" ")}`.padEnd(cuoiNgoac - dauNgoac, " ");
  if (chuoiMoi.length !== cuoiNgoac - dauNgoac) {
    throw new Error("số /ByteRange thật dài hơn chỗ dành sẵn — không ghi đè được");
  }
  byte.write(chuoiMoi, dauNgoac, "latin1");

  // Băm đúng vùng byte được ký.
  const bam = createHash("sha256")
    .update(byte.subarray(vung[0], vung[0] + vung[1]))
    .update(byte.subarray(vung[2], vung[2] + vung[3]))
    .digest();

  // signedAttrs: contentType + signingTime + messageDigest.
  //
  // Trong CMS chúng mang tag [0] IMPLICIT (0xA0), nhưng khi ĐEM KÝ phải mã hoá lại
  // thành SET OF (0x31). Quên đổi tag là mọi chữ ký đều báo sai — đúng cái bẫy đã
  // ghi trong chuKySo.js, nên ở đây dựng thẳng bằng SET rồi lúc lắp CMS mới đổi
  // ngược lại thành 0xA0.
  const thuocTinh = setOf(
    seq(oid(OID.contentType), setOf(oid(OID.data))),
    seq(oid(OID.signingTime), setOf(utcTime(thoiDiem))),
    seq(oid(OID.messageDigest), setOf(octet(bam))),
  );

  return {
    pdf: byte,
    vung,
    viTriHex: { dau: dauHex + 1, cuoi: cuoiHex },   // trong dấu < >
    thuocTinhDaKy: thuocTinh,
    duLieuCanKy: thuocTinh,                          // chính chuỗi này đem ký
    bamNoiDung: bam,
    thoiDiem: thoiDiem.toISOString(),
  };
}

/**
 * Lắp CMS SignedData rồi ghi vào chỗ trống, cho ra PDF PAdES hoàn chỉnh.
 *
 * `chuKy` là chữ ký RSA trên `duLieuCanKy` do người ký tạo — máy chủ không hề biết
 * khoá riêng, chỉ nhận lại kết quả.
 */
export function hoanTatKy({ pdf, viTriHex, thuocTinhDaKy, certDer, chuKy }) {
  const ct = bocChungThu(certDer);

  // signedAttrs trong CMS mang tag [0] IMPLICIT: đổi 0x31 -> 0xA0.
  const attrsTrongCms = Buffer.from(thuocTinhDaKy);
  attrsTrongCms[0] = 0xa0;

  const signerInfo = seq(
    tlv(0x02, Buffer.from([1])),                       // version 1
    seq(ct.issuerDer, ct.serial),                      // issuerAndSerialNumber
    algo(OID.sha256),
    attrsTrongCms,
    algo(OID.rsa),
    octet(chuKy),
  );

  const signedData = seq(
    tlv(0x02, Buffer.from([1])),
    setOf(algo(OID.sha256)),
    seq(oid(OID.data)),                                // encapContentInfo, không kèm nội dung
    tlv(0xa0, certDer),                                // certificates [0]
    setOf(signerInfo),
  );
  const cms = seq(oid(OID.signedData), tlv(0xa0, signedData));

  const hex = cms.toString("hex").toUpperCase();
  const cho = viTriHex.cuoi - viTriHex.dau;
  if (hex.length > cho) {
    throw new Error(`khối chữ ký ${cms.length} byte, vượt chỗ dành sẵn ${cho / 2} byte`);
  }
  const ra = Buffer.from(pdf);
  ra.write(hex.padEnd(cho, "0"), viTriHex.dau, "latin1");
  return ra;
}
