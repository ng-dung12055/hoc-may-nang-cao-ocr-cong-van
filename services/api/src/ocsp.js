// Tra danh sách thu hồi chứng thư qua OCSP (RFC 6960).
//
// Đây là mảnh cuối của phép xác minh chữ ký. Chuỗi tin cậy trả lời "chứng thư này do
// ai bảo chứng"; OCSP trả lời "chứng thư ấy có còn hiệu lực không". Thiếu vế sau thì
// một chứng thư đã bị thu hồi vì lộ khoá vẫn cho ra kết luận tin cậy.
//
// BA NGUYÊN TẮC, và cả ba đều là chuyện đúng/sai chứ không phải sở thích:
//
//  1. KHÔNG TRA ĐƯỢC ≠ BỊ THU HỒI. Máy chủ OCSP không trả lời, mạng hỏng, hết giờ
//     chờ — tất cả chỉ có nghĩa là CHƯA BIẾT. Coi chúng là "thu hồi" thì mất mạng
//     một lúc là cả kho công văn hợp lệ bỗng thành không hợp lệ.
//  2. Cũng KHÔNG được im lặng bỏ qua. Tra hỏng mà vẫn báo "tin cậy" trơn thì người
//     đọc hiểu là đã kiểm đủ. Trả về trạng thái riêng, và nói ra.
//  3. KHÔNG bao giờ để việc tra chặn đường tiếp nhận công văn. Có thời hạn chờ ngắn,
//     hỏng thì đi tiếp — tiếp nhận công văn là việc chính, tra thu hồi là việc phụ trợ.
import { createHash, verify, constants, X509Certificate } from "node:crypto";

// ------------------------------------------------------------------ dựng DER

const dai = n => {
  if (n < 0x80) return Buffer.from([n]);
  const b = [];
  for (let x = n; x > 0; x = Math.floor(x / 256)) b.unshift(x % 256);
  return Buffer.from([0x80 | b.length, ...b]);
};
export const tlv = (tag, than) => Buffer.concat([Buffer.from([tag]), dai(than.length), than]);
export const seq = (...phan) => tlv(0x30, Buffer.concat(phan));
export const octet = b => tlv(0x04, b);
/** SHA-1 dùng để định danh CertID/ResponderID, khác với thuật toán ký phản hồi. */
const OID_SHA1 = Buffer.from([0x06, 0x05, 0x2b, 0x0e, 0x03, 0x02, 0x1a]);
const OID_BASIC = "1.3.6.1.5.5.7.48.1.1";

// ------------------------------------------------------------------ đọc DER

function docTLV(buf, i) {
  if (!Number.isInteger(i) || i < 0 || i + 2 > buf.length) throw new Error("khối DER thiếu đầu");
  const tag = buf[i];
  if ((tag & 0x1f) === 0x1f) throw new Error("tag DER không hỗ trợ");
  let j = i + 1;
  let d = buf[j++];
  if (d & 0x80) {
    const n = d & 0x7f;
    if (n === 0 || n > 4 || j + n > buf.length || buf[j] === 0) throw new Error("độ dài DER không hợp lệ");
    d = 0;
    for (let k = 0; k < n; k++) d = d * 256 + buf[j++];
    if (d < 128) throw new Error("độ dài DER không tối giản");
  }
  if (j + d > buf.length) throw new Error("khối DER bị cắt ngắn");
  return { tag, batDau: i, dau: j, dai: d, cuoi: j + d, than: buf.subarray(j, j + d) };
}
function* conCua(buf) {
  let i = 0;
  while (i < buf.length) { const t = docTLV(buf, i); yield t; i = t.cuoi; }
}
function docOID(than) {
  if (!than.length || than.at(-1) & 0x80) throw new Error("OID không hợp lệ");
  const arcs = []; let n = 0; let dauArc = true;
  for (const byte of than) {
    if (dauArc && byte === 0x80) throw new Error("OID không tối giản");
    n = n * 128 + (byte & 0x7f);
    if (!Number.isSafeInteger(n)) throw new Error("OID vượt giới hạn");
    dauArc = !(byte & 0x80);
    if (dauArc) { arcs.push(n); n = 0; }
  }
  const first = arcs.shift(); const a = first < 40 ? 0 : first < 80 ? 1 : 2;
  return [a, first - a * 40, ...arcs].join(".");
}
/** Lấy lại nguyên khối TLV (cả đầu lẫn thân) của một phần tử con. */
function nguyenTLV(cha, con) {
  return Buffer.from(cha.subarray(con.batDau, con.cuoi));
}

/** Một phần tử DER duy nhất, không nhận byte thừa sau khối. */
function motKhoi(buf, tag) {
  const t = docTLV(buf, 0);
  if (t.cuoi !== buf.length || t.tag !== tag) throw new Error("cấu trúc DER không hợp lệ");
  return t;
}

/**
 * Bóc DN chủ thể và khoá công khai (dạng thô) từ DER của một chứng thư.
 *
 * OCSP băm hai thứ này để chỉ đích danh nhà phát hành, nên phải lấy ĐÚNG BYTE như
 * trong chứng thư — không dựng lại từ chuỗi tên, vì cùng một tên có nhiều cách mã hoá.
 */
export function bocChungThu(der) {
  const cert = docTLV(der, 0);
  const tbs = docTLV(cert.than, 0);
  const phan = [...conCua(tbs.than)];
  // TBSCertificate ::= SEQUENCE { version [0] OPTIONAL, serialNumber, signature,
  //                                issuer, validity, subject, subjectPublicKeyInfo, ... }
  //
  // `version` là tuỳ chọn nên mọi vị trí sau nó dịch đi một. Đếm lệch một chỗ là lấy
  // nhầm `validity` làm tên chủ thể — đo được: bản đầu lấy nhầm và OCSP đổ ngay với
  // "Cannot read properties of undefined", một câu chẳng chỉ ra được gì.
  const lech = phan[0]?.tag === 0xa0 ? 1 : 0;
  const issuer = phan[2 + lech];
  const subject = phan[4 + lech];
  const spki = phan[5 + lech];
  const bitKhoa = [...conCua(spki.than)].find(x => x.tag === 0x03);
  return {
    dnDer: nguyenTLV(tbs.than, subject),
    // BIT STRING: byte đầu là số bit thừa, OCSP băm phần SAU nó.
    khoaTho: Buffer.from(bitKhoa.than.subarray(1)),
    serial: nguyenTLV(tbs.than, phan[0 + lech]),
    issuerDer: nguyenTLV(tbs.than, issuer),
  };
}

// ------------------------------------------------------------------ yêu cầu

function dungYeuCau(certNguoiKy, certCa) {
  const ca = bocChungThu(certCa.raw);
  const nguoiKy = bocChungThu(certNguoiKy.raw);
  const certID = seq(
    seq(OID_SHA1, Buffer.from([0x05, 0x00])),
    octet(createHash("sha1").update(nguoiKy.issuerDer).digest()),
    octet(createHash("sha1").update(ca.khoaTho).digest()),
    nguoiKy.serial,
  );
  return seq(seq(seq(seq(certID))));   // OCSPRequest > tbsRequest > requestList > Request
}

/** GeneralizedTime "YYYYMMDDHHMMSSZ" -> Date. */
function docThoiGianGT(chuoi) {
  if (!/^\d{14}Z$/.test(chuoi)) throw new Error("GeneralizedTime không hợp lệ");
  const d = new Date(`${chuoi.slice(0, 4)}-${chuoi.slice(4, 6)}-${chuoi.slice(6, 8)}T${chuoi.slice(8, 10)}:${chuoi.slice(10, 12)}:${chuoi.slice(12, 14)}Z`);
  if (!Number.isFinite(d.getTime()) || d.toISOString().replace(/[-:]/g, "").replace("T", "").replace(".000", "") !== chuoi) {
    throw new Error("ngày giờ OCSP không hợp lệ");
  }
  return d;
}

const TRANG_THAI = { 0: "thành công", 1: "yêu cầu sai", 2: "lỗi máy chủ", 3: "cần thử lại", 5: "cần chữ ký", 6: "chưa được phép" };

const OID_OCSP_SIGNING = "1.3.6.1.5.5.7.3.9";
const OID_NOCHECK = "1.3.6.1.5.5.7.48.1.5";
const LECH_DONG_HO_MS = 5 * 60 * 1000;
const HAN_KHONG_NEXT_UPDATE_MS = 24 * 60 * 60 * 1000;
const GIOI_HAN_DER = 1024 * 1024;

function canTag(t, tag) {
  if (t?.tag !== tag) throw new Error("tag ASN.1 không hợp lệ");
  return t;
}
function thoiGian(t) { return docThoiGianGT(canTag(t, 0x18).than.toString("latin1")); }
function soDuong(t) {
  const b = canTag(t, 0x02).than;
  if (!b.length || b[0] & 0x80 || (b.length > 1 && b[0] === 0 && !(b[1] & 0x80))) {
    throw new Error("serial INTEGER không hợp lệ");
  }
  return b[0] === 0 && b.length > 1 ? b.subarray(1) : b;
}
function docThuatToan(t) {
  const p = [...conCua(canTag(t, 0x30).than)];
  if (!p.length || p.length > 2) throw new Error("AlgorithmIdentifier không hợp lệ");
  return { oid: docOID(canTag(p[0], 0x06).than), thamSo: p[1] };
}
function thamSoNullHoacVang(t) {
  if (t && (t.tag !== 0x05 || t.dai !== 0)) throw new Error("tham số thuật toán không hỗ trợ");
}

/** Không bỏ qua extension critical chưa hiểu; không nhận OID trùng lặp. */
function docExtensions(t, tag) {
  const m = new Map();
  if (!t) return m;
  canTag(t, tag);
  for (const e of conCua(motKhoi(t.than, 0x30).than)) {
    const p = [...conCua(canTag(e, 0x30).than)];
    if (p.length < 2 || p.length > 3) throw new Error("extension không hợp lệ");
    const oid = docOID(canTag(p[0], 0x06).than);
    const critical = p.length === 3;
    if (critical && (p[1].tag !== 0x01 || p[1].dai !== 1 || p[1].than[0] !== 0xff)) {
      throw new Error("cờ critical DER không hợp lệ");
    }
    if (m.has(oid)) throw new Error("extension trùng lặp");
    m.set(oid, { critical, giaTri: canTag(p.at(-1), 0x04).than });
  }
  return m;
}
function extensionsChungThu(ct) {
  const tbs = docTLV(motKhoi(ct.raw, 0x30).than, 0);
  const p = [...conCua(tbs.than)];
  return docExtensions(p.find(t => t.tag === 0xa3), 0xa3);
}
function kiemCriticalOcsp(t, tag) {
  for (const [oid, e] of docExtensions(t, tag)) {
    if (e.critical) throw new Error(`extension OCSP critical chưa hỗ trợ: ${oid}`);
  }
}
function kiemHieuLuc(ct, moc) {
  if (moc < new Date(ct.validFrom) || moc > new Date(ct.validTo)) throw new Error("chứng thư responder/CA hết hạn hoặc chưa có hiệu lực");
}

/** So tên X.509 theo RDN; không coi UTF8String/PrintableString khác nhau là khác tên. */
function tenChuan(der) {
  const khongPhanBietHoa = new Set(["2.5.4.3", "2.5.4.6", "2.5.4.7", "2.5.4.8", "2.5.4.9", "2.5.4.10", "2.5.4.11", "0.9.2342.19200300.100.1.25", "1.2.840.113549.1.9.1"]);
  return JSON.stringify([...conCua(motKhoi(der, 0x30).than)].map(rdn => [...conCua(canTag(rdn, 0x31).than)].map(ava => {
    const p = [...conCua(canTag(ava, 0x30).than)];
    if (p.length !== 2) throw new Error("tên X.509 không hợp lệ");
    const o = docOID(canTag(p[0], 0x06).than); const v = p[1]; let text;
    if (v.tag === 0x0c) text = new TextDecoder("utf-8", { fatal: true }).decode(v.than);
    else if (v.tag === 0x13 || v.tag === 0x16) {
      if ([...v.than].some(x => x > 127)) throw new Error("tên ASCII không hợp lệ");
      text = v.than.toString("ascii");
    } else if (v.tag === 0x1e && v.dai % 2 === 0) text = new TextDecoder("utf-16le", { fatal: true }).decode(Buffer.from(v.than).swap16());
    else return [o, v.tag, v.than.toString("hex")];
    if (khongPhanBietHoa.has(o)) text = text.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
    return [o, text];
  }).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))));
}

/** ResponderID dùng Name hoặc SHA-1 của chính BIT STRING khoá công khai. */
function khopResponder(id, ct) {
  const b = bocChungThu(ct.raw);
  if (id.tag === 0xa1) return tenChuan(id.than) === tenChuan(b.dnDer);
  if (id.tag === 0xa2) {
    const h = motKhoi(id.than, 0x04).than;
    return h.equals(createHash("sha1").update(b.khoaTho).digest());
  }
  throw new Error("ResponderID không hỗ trợ");
}

/** Chỉ CA cấp chứng thư hoặc responder được chính khoá CA đó ủy quyền trực tiếp. */
function kiemUyQuyen(ct, ca, moc, producedAt) {
  kiemHieuLuc(ct, moc); kiemHieuLuc(ct, producedAt);
  const exts = extensionsChungThu(ct);
  const hieu = new Set(["2.5.29.15", "2.5.29.19", "2.5.29.37", OID_NOCHECK]);
  for (const [oid, e] of exts) {
    if (e.critical && !hieu.has(oid)) throw new Error(`extension chứng thư critical chưa hỗ trợ: ${oid}`);
  }
  // RFC 6960 cho phép chính CA phát hành ký OCSP; không đòi EKU/KU của delegate.
  if (ct.raw.equals(ca.raw)) return { uyQuyen: "issuer_ca", thuHoiResponder: "issuer_ca" };
  const ku = exts.get("2.5.29.15");
  if (ku) {
    const b = motKhoi(ku.giaTri, 0x03).than;
    if (b.length < 2 || b[0] > 7 || !(b[1] & 0x80) || (b.at(-1) & ((1 << b[0]) - 1))) {
      throw new Error("KeyUsage responder không cho phép digitalSignature");
    }
  }
  const bc = exts.get("2.5.29.19");
  if (bc) {
    const p = [...conCua(motKhoi(bc.giaTri, 0x30).than)];
    if (p.length > 2 || (p[0] && (p[0].tag !== 0x01 || p[0].dai !== 1 || p[0].than[0] !== 0xff)) || (p[1] && p[1].tag !== 0x02)) {
      throw new Error("BasicConstraints không hợp lệ");
    }
  }
  if (!ct.checkIssued(ca) || !ct.verify(ca.publicKey)) throw new Error("responder không được chính CA cấp chứng thư ủy quyền trực tiếp");
  const eku = exts.get("2.5.29.37");
  if (!eku || ![...conCua(motKhoi(eku.giaTri, 0x30).than)].map(x => docOID(canTag(x, 0x06).than)).includes(OID_OCSP_SIGNING)) {
    throw new Error("responder thiếu EKU id-kp-OCSPSigning");
  }
  // Chính sách mặc định: không bỏ qua thu hồi chứng thư responder một cách ngầm định.
  // Chưa có CRL/OCSP đệ quy; chỉ nhận delegate có nocheck hợp lệ do CA ký (4.2.2.2.1).
  const nocheck = exts.get(OID_NOCHECK);
  if (!nocheck) throw new Error("chưa có bằng chứng thu hồi responder: thiếu id-pkix-ocsp-nocheck");
  motKhoi(nocheck.giaTri, 0x05);
  if (nocheck.giaTri.length !== 2) throw new Error("ocsp-nocheck phải là NULL");
  return { uyQuyen: "delegated_ocsp_signing", thuHoiResponder: "ocsp_nocheck" };
}

/** Node/OpenSSL thực hiện mật mã; không tự cài RSA/ECDSA/DSA. */
function kiemChuKy(algo, data, chuKy, ct) {
  const bang = {
    "1.2.840.113549.1.1.5": ["sha1", "rsa"],
    "1.2.840.113549.1.1.11": ["sha256", "rsa"],
    "1.2.840.113549.1.1.12": ["sha384", "rsa"],
    "1.2.840.113549.1.1.13": ["sha512", "rsa"],
    "1.2.840.10045.4.3.2": ["sha256", "ec"],
    "1.2.840.10045.4.3.3": ["sha384", "ec"],
    "1.2.840.10045.4.3.4": ["sha512", "ec"],
    "1.2.840.10040.4.3": ["sha1", "dsa"],
  };
  const a = bang[algo.oid];
  if (!a) throw new Error(`thuật toán chữ ký OCSP chưa hỗ trợ: ${algo.oid}`);
  if (a[1] === "rsa") thamSoNullHoacVang(algo.thamSo);
  else if (algo.thamSo) throw new Error("tham số ECDSA/DSA phải vắng mặt");
  if (ct.publicKey.asymmetricKeyType !== a[1]) throw new Error("thuật toán không khớp loại khoá responder");
  const key = a[1] === "rsa" ? { key: ct.publicKey, padding: constants.RSA_PKCS1_PADDING } : ct.publicKey;
  if (!verify(a[0], data, key, chuKy)) throw new Error("chữ ký phản hồi OCSP không hợp lệ");
}

function khopCertID(t, cert, ca) {
  const p = [...conCua(canTag(t, 0x30).than)];
  if (p.length !== 4) throw new Error("CertID không hợp lệ");
  const algo = docThuatToan(p[0]); thamSoNullHoacVang(algo.thamSo);
  const hash = { "1.3.14.3.2.26": "sha1", "2.16.840.1.101.3.4.2.1": "sha256" }[algo.oid];
  if (!hash) throw new Error("thuật toán băm CertID chưa hỗ trợ");
  const c = bocChungThu(cert.raw); const i = bocChungThu(ca.raw);
  return canTag(p[1], 0x04).than.equals(createHash(hash).update(c.issuerDer).digest())
    && canTag(p[2], 0x04).than.equals(createHash(hash).update(i.khoaTho).digest())
    && soDuong(p[3]).equals(soDuong(motKhoi(c.serial, 0x02)));
}

/**
 * Xác thực phản hồi trước khi công nhận good/revoked/unknown. `moc` chỉ phục vụ
 * phép kiểm ngoại tuyến; tuyến mạng luôn dùng đồng hồ máy chủ, không nhận thời gian client.
 */
export function xacThucTraLoiOcsp(der, cert, ca, { moc = new Date() } = {}) {
  try {
    if (!Buffer.isBuffer(der) || der.length > GIOI_HAN_DER) throw new Error("phản hồi OCSP vượt giới hạn");
    if (!(cert instanceof X509Certificate) || !(ca instanceof X509Certificate) || !ca.ca || !cert.checkIssued(ca) || !cert.verify(ca.publicKey)) {
      throw new Error("CA không phải nhà phát hành đã xác minh của chứng thư được hỏi");
    }
    if (!Number.isFinite(moc.getTime())) throw new Error("mốc kiểm tra không hợp lệ");
    kiemHieuLuc(ca, moc);
    const p = [...conCua(motKhoi(der, 0x30).than)];
    const ma = canTag(p[0], 0x0a).than;
    if (ma.length !== 1) throw new Error("responseStatus không hợp lệ");
    if (ma[0] !== 0) throw new Error(`máy chủ OCSP trả mã ${ma[0]} (${TRANG_THAI[ma[0]] || "không rõ"})`);
    if (p.length !== 2) throw new Error("OCSPResponse thiếu hoặc thừa nội dung");
    const rb = [...conCua(motKhoi(canTag(p[1], 0xa0).than, 0x30).than)];
    if (rb.length !== 2 || docOID(canTag(rb[0], 0x06).than) !== OID_BASIC) throw new Error("kiểu phản hồi OCSP không hỗ trợ");
    const basic = motKhoi(canTag(rb[1], 0x04).than, 0x30);
    const b = [...conCua(basic.than)];
    if (b.length < 3 || b.length > 4) throw new Error("BasicOCSPResponse không hợp lệ");
    const tbs = canTag(b[0], 0x30); const algo = docThuatToan(b[1]);
    const sig = canTag(b[2], 0x03).than;
    if (sig.length < 2 || sig[0] !== 0) throw new Error("BIT STRING chữ ký không hợp lệ");
    const r = [...conCua(tbs.than)];
    let n = 0;
    if (r[0]?.tag === 0xa0) {
      const v = motKhoi(r[n++].than, 0x02);
      if (v.dai !== 1 || v.than[0] !== 0) throw new Error("phiên bản OCSP không hỗ trợ");
    }
    if (r.length - n < 3 || r.length - n > 4) throw new Error("ResponseData không hợp lệ");
    const id = r[n++]; const producedAt = thoiGian(r[n++]);
    const responses = canTag(r[n++], 0x30);
    kiemCriticalOcsp(r[n], 0xa1);
    if (producedAt.getTime() > moc.getTime() + LECH_DONG_HO_MS) throw new Error("producedAt ở tương lai");
    kiemHieuLuc(ca, producedAt);
    const candidates = [ca];
    if (b[3]) {
      const certs = [...conCua(motKhoi(canTag(b[3], 0xa0).than, 0x30).than)];
      if (certs.length > 16) throw new Error("quá nhiều chứng thư responder");
      for (const c of certs) candidates.push(new X509Certificate(nguyenTLV(motKhoi(b[3].than, 0x30).than, canTag(c, 0x30))));
    }
    let signer = null; let quyen; let loi = "không tìm được chứng thư khớp ResponderID";
    for (const ct of candidates) {
      if (!khopResponder(id, ct)) continue;
      try {
        const q = kiemUyQuyen(ct, ca, moc, producedAt);
        kiemChuKy(algo, nguyenTLV(basic.than, tbs), sig.subarray(1), ct);
        signer = ct; quyen = q; break;
      } catch (e) { loi = e.message; }
    }
    if (!signer) throw new Error(loi);
    // Có thể có nhiều SingleResponse; tuyệt đối không lấy trạng thái đầu tiên.
    const ds = [...conCua(responses.than)].map(s => [...conCua(canTag(s, 0x30).than)]);
    const khop = ds.filter(s => khopCertID(s[0], cert, ca));
    if (khop.length !== 1) throw new Error("CertID không khớp hoặc có nhiều trạng thái cho cùng chứng thư");
    const s = khop[0];
    if (s.length < 3 || s.length > 5) throw new Error("SingleResponse không hợp lệ");
    const thisUpdate = thoiGian(s[2]); let nextUpdate = null; let j = 3;
    if (s[j]?.tag === 0xa0) nextUpdate = thoiGian(motKhoi(s[j++].than, 0x18));
    if (s[j]) kiemCriticalOcsp(s[j++], 0xa1);
    if (j !== s.length) throw new Error("SingleResponse thừa nội dung");
    if (thisUpdate.getTime() > moc.getTime() + LECH_DONG_HO_MS || thisUpdate.getTime() > producedAt.getTime() + LECH_DONG_HO_MS) throw new Error("thisUpdate ở tương lai hoặc sau producedAt");
    if (nextUpdate && (nextUpdate <= thisUpdate || nextUpdate.getTime() < moc.getTime() - LECH_DONG_HO_MS || producedAt.getTime() > nextUpdate.getTime() + LECH_DONG_HO_MS)) throw new Error("phản hồi OCSP hết hạn hoặc khoảng hiệu lực sai");
    if (!nextUpdate && moc.getTime() - thisUpdate.getTime() > HAN_KHONG_NEXT_UPDATE_MS) throw new Error("phản hồi OCSP thiếu nextUpdate và quá cũ (24 giờ)");
    let trangThai; let mocThuHoi = null; let lyDo = "";
    if (s[1]?.tag === 0x80 && s[1].dai === 0) trangThai = "con_hieu_luc";
    else if (s[1]?.tag === 0x82 && s[1].dai === 0) { trangThai = "khong_biet"; lyDo = "máy chủ OCSP không biết chứng thư này"; }
    else if (s[1]?.tag === 0xa1) {
      const rev = [...conCua(s[1].than)];
      if (!rev.length || rev.length > 2) throw new Error("RevokedInfo không hợp lệ");
      mocThuHoi = thoiGian(rev[0]);
      if (rev[1]) {
        const reason = motKhoi(canTag(rev[1], 0xa0).than, 0x0a);
        if (reason.dai !== 1 || ![0, 1, 2, 3, 4, 5, 6, 8, 9, 10].includes(reason.than[0])) throw new Error("revocationReason không hợp lệ");
      }
      if (mocThuHoi.getTime() > thisUpdate.getTime() + LECH_DONG_HO_MS) throw new Error("mốc thu hồi sau thisUpdate");
      trangThai = "da_thu_hoi"; lyDo = `chứng thư đã bị thu hồi lúc ${mocThuHoi.toISOString()}`;
    } else throw new Error("certStatus không hợp lệ");
    return {
      trangThai, lyDo, mocThuHoi,
      xacThucResponder: { hopLe: true, chuThe: signer.subject, serial: signer.serialNumber, ...quyen, thuatToan: algo.oid },
      producedAt, thisUpdate, nextUpdate,
      hetHan: new Date(Math.min(nextUpdate?.getTime() ?? thisUpdate.getTime() + HAN_KHONG_NEXT_UPDATE_MS, new Date(signer.validTo).getTime(), new Date(ca.validTo).getTime())),
    };
  } catch (e) {
    return { trangThai: "khong_tra_duoc", lyDo: `không xác thực được phản hồi OCSP: ${e.message}`, xacThucResponder: { hopLe: false } };
  }
}

// ------------------------------------------------------------------ tuyến gọi

/** Nhớ kết quả trong 6 giờ để không hỏi lại máy chủ OCSP cho mỗi lần mở một hồ sơ. */
const NHO = new Map();
const HAN_NHO_MS = 6 * 60 * 60 * 1000;

/** Lấy URL OCSP ghi trong chứng thư người ký. */
export function diemOcsp(cert) {
  return /OCSP - URI:(\S+)/.exec(cert?.infoAccess || "")?.[1] || null;
}

/**
 * Hỏi máy chủ OCSP xem chứng thư còn hiệu lực không.
 *
 * Trả về { trangThai, lyDo } với trangThai là một trong:
 *   con_hieu_luc · da_thu_hoi · khong_biet · khong_tra_duoc
 *
 * KHÔNG bao giờ ném lỗi: mọi trục trặc đều quy về "khong_tra_duoc". Tuyến gọi là
 * đường tiếp nhận công văn, không được phép chết vì một máy chủ bên ngoài.
 */
export async function traThuHoi(certNguoiKy, certCa, { hanCho = 5000 } = {}) {
  const url = diemOcsp(certNguoiKy);
  if (!url) return { trangThai: "khong_tra_duoc", lyDo: "chứng thư không ghi điểm OCSP" };
  if (!certCa) return { trangThai: "khong_tra_duoc", lyDo: "chưa có chứng thư CA để dựng câu hỏi" };

  const khoa = `${url}|${certNguoiKy.fingerprint256}|${certCa.fingerprint256}`;
  const cu = NHO.get(khoa);
  if (cu && Date.now() < cu.hetHan) {
    // Xác thực lại DER để kiểm tra hiệu lực hiện tại; không trả đối tượng có thể bị sửa.
    const kq = xacThucTraLoiOcsp(cu.der, certNguoiKy, certCa);
    if (kq.trangThai !== "khong_tra_duoc") return kq;
  }
  NHO.delete(khoa);

  let kq; let der;
  try {
    const than = dungYeuCau(certNguoiKy, certCa);
    const tra = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/ocsp-request", Accept: "application/ocsp-response" },
      body: than,
      signal: AbortSignal.timeout(hanCho),
    });
    if (!tra.ok) kq = { trangThai: "khong_tra_duoc", lyDo: `máy chủ OCSP trả HTTP ${tra.status}` };
    else {
      if (Number(tra.headers.get("content-length")) > GIOI_HAN_DER) throw new Error("phản hồi OCSP quá lớn");
      const reader = tra.body?.getReader();
      if (!reader) throw new Error("phản hồi OCSP không có nội dung");
      const phan = []; let tong = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        tong += value.length;
        if (tong > GIOI_HAN_DER) { await reader.cancel(); throw new Error("phản hồi OCSP quá lớn"); }
        phan.push(Buffer.from(value));
      }
      der = Buffer.concat(phan);
      kq = xacThucTraLoiOcsp(der, certNguoiKy, certCa);
    }
  } catch (e) {
    kq = { trangThai: "khong_tra_duoc", lyDo: `không hỏi được máy chủ OCSP: ${e.message}` };
  }

  // Chỉ nhớ những câu trả lời DỨT KHOÁT. Nhớ cả "không tra được" thì một lần rớt
  // mạng khoá kết quả sai suốt sáu tiếng.
  if (kq.trangThai === "con_hieu_luc" || kq.trangThai === "da_thu_hoi") {
    if (NHO.size >= 1000) NHO.delete(NHO.keys().next().value);
    NHO.set(khoa, { der, hetHan: Math.min(Date.now() + HAN_NHO_MS, kq.hetHan.getTime()) });
  }
  return kq;
}

export { X509Certificate };
