// Phát hành chứng thư X.509 thật cho khoá của người ký.
//
// VÌ SAO CẦN: chữ ký PAdES đóng gói theo CMS, mà CMS bắt buộc kèm chứng thư X.509
// dạng DER. Chứng thư trong trình duyệt hiện chỉ là MÔ TẢ — serial, tên chủ thể,
// khoá công khai PEM — không phải X.509 thật, nên không lắp vào CMS được. Đây là
// chỗ chặn thật sự của việc chuyển sang PAdES, chứ không phải phần ký.
//
// KHOÁ VẪN KHÔNG RỜI MÁY NGƯỜI KÝ — dùng lại đúng khuôn của việc ký PAdES:
//
//   dungTbs()      máy chủ dựng phần thân chứng thư (TBSCertificate) rồi trả ra
//                  đúng chuỗi byte cần ký. Không đụng tới khoá riêng.
//   (người ký ký bằng khoá non-extractable của mình)
//   lapChungThu()  máy chủ ghép chữ ký vào, thành chứng thư hoàn chỉnh.
//
// Chứng thư TỰ KÝ: người ký ký lên chính thân chứng thư của mình. Việc đó vừa tạo
// ra chứng thư, vừa CHỨNG MINH họ đang giữ khoá riêng khớp với khoá công khai ghi
// trong đó — nếu không giữ thì không ký nổi. Ghi danh và chứng minh sở hữu gộp làm
// một bước.
//
// Đây vẫn là chứng thư tự cấp, KHÔNG thay được chứng thư chuyên dùng công vụ do Ban
// Cơ yếu Chính phủ cấp. Nó làm cho luồng PAdES chạy được đầu-cuối và đúng chuẩn;
// giá trị pháp lý thì vẫn phải chờ chứng thư thật.
import { createPublicKey } from "node:crypto";
import { tlv, seq } from "./ocsp.js";

const OID = {
  sha256RSA: "1.2.840.113549.1.1.11",
  cn: "2.5.4.3",
  o: "2.5.4.10",
  ou: "2.5.4.11",
  c: "2.5.4.6",
  basicConstraints: "2.5.29.19",
  keyUsage: "2.5.29.15",
};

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
const utf8 = s => tlv(0x0c, Buffer.from(s, "utf8"));
const printable = s => tlv(0x13, Buffer.from(s, "latin1"));
const NULL_DER = Buffer.from([0x05, 0x00]);
const algoSha256Rsa = () => seq(oid(OID.sha256RSA), NULL_DER);
const utcTime = d => tlv(0x17, Buffer.from(
  d.toISOString().replace(/^\d\d(\d\d)-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d).*$/, "$1$2$3$4$5$6") + "Z", "latin1"));

/** RDNSequence: mỗi thành phần là một SET chứa SEQUENCE { OID, giá trị }. */
function dungTen({ cn, o, ou, c }) {
  const phan = [];
  // Mã quốc gia dùng PrintableString theo đúng thông lệ; phần còn lại UTF8String
  // để giữ được dấu tiếng Việt trong tên người và tên cơ quan.
  if (c) phan.push(setOf(seq(oid(OID.c), printable(c))));
  if (o) phan.push(setOf(seq(oid(OID.o), utf8(o))));
  if (ou) phan.push(setOf(seq(oid(OID.ou), utf8(ou))));
  if (cn) phan.push(setOf(seq(oid(OID.cn), utf8(cn))));
  return seq(...phan);
}

/** INTEGER dương: thêm byte 0x00 nếu bit cao nhất bật, nếu không sẽ thành số âm. */
function soNguyen(buf) {
  let b = Buffer.from(buf);
  let i = 0;
  while (i < b.length - 1 && b[i] === 0) i += 1;   // bỏ số 0 thừa đầu
  b = b.subarray(i);
  if (b[0] & 0x80) b = Buffer.concat([Buffer.from([0]), b]);
  return tlv(0x02, b);
}

/**
 * Dựng phần thân chứng thư và trả ra đúng chuỗi byte cần ký.
 *
 * `publicKeyPem` là khoá công khai của người ký (khoá riêng ở lại máy họ).
 */
export function dungTbs({ publicKeyPem, cn, o, ou, c = "VN", serial, tuNgay = new Date(), soNam = 3 }) {
  if (!publicKeyPem) throw new Error("thiếu khoá công khai của người ký");
  if (!cn) throw new Error("thiếu tên chủ thể chứng thư");
  // SubjectPublicKeyInfo lấy nguyên DER từ chính khoá — không dựng lại, vì dựng lại
  // là mở đường cho một khoá khác lọt vào chứng thư mang tên người này.
  const spki = createPublicKey(publicKeyPem).export({ type: "spki", format: "der" });

  const denNgay = new Date(tuNgay);
  denNgay.setFullYear(denNgay.getFullYear() + soNam);
  const ten = dungTen({ cn, o, ou, c });

  const tbs = seq(
    tlv(0xa0, tlv(0x02, Buffer.from([2]))),      // version v3
    soNguyen(serial),
    algoSha256Rsa(),
    ten,                                          // issuer — tự ký nên trùng subject
    seq(utcTime(tuNgay), utcTime(denNgay)),
    ten,                                          // subject
    spki,
    // Ràng buộc tối thiểu: KHÔNG phải CA, và khoá chỉ dùng để ký / chống chối bỏ.
    // Thiếu chúng thì một chứng thư người dùng lại có thể bị coi là CA cấp tiếp cho
    // người khác — phần mềm đọc chứng thư nghiêm ngặt sẽ từ chối.
    tlv(0xa3, seq(
      seq(oid(OID.basicConstraints), tlv(0x01, Buffer.from([0xff])), tlv(0x04, seq())),
      seq(oid(OID.keyUsage), tlv(0x01, Buffer.from([0xff])),
        tlv(0x04, tlv(0x03, Buffer.from([0x06, 0xc0])))),
        // digitalSignature + nonRepudiation = hai bit cao nhat (0xC0), nên còn SÁU bit
        // thừa chứ không phải năm. Ghi sai số bit thừa là BIT STRING sai chuẩn — có bộ
        // đọc bỏ qua, có bộ từ chối, và cái từ chối thường là bộ của cơ quan tiếp nhận.
    )),
  );
  return { tbs, denNgay, canKy: tbs };
}

/** Ghép chữ ký của người ký vào phần thân, thành chứng thư X.509 hoàn chỉnh. */
export function lapChungThu(tbs, chuKy) {
  // BIT STRING: byte đầu là số bit thừa — chữ ký RSA luôn tròn byte nên là 0.
  return seq(tbs, algoSha256Rsa(), tlv(0x03, Buffer.concat([Buffer.from([0]), chuKy])));
}
