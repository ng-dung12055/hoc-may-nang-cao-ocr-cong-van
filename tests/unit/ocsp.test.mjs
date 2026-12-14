// Chứng thư và phản hồi được ký bằng khoá thật, chỉ giả lập phần truyền HTTP.
// Không gọi dịch vụ CA công cộng để kết quả không phụ thuộc mạng/thời điểm thu hồi.
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign, X509Certificate } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tlv, seq, octet, bocChungThu, xacThucTraLoiOcsp, traThuHoi } from "../../services/api/src/ocsp.js";
import { xacMinhPadesDayDu, KET_LUAN } from "../../services/api/src/pades.js";

const NULL = Buffer.from([5, 0]);
function oid(s) {
  const p = s.split(".").map(Number); const b = [p[0] * 40 + p[1]];
  for (const n of p.slice(2)) {
    const v = []; let x = n;
    do { v.unshift(x & 127); x = Math.floor(x / 128); } while (x);
    for (let i = 0; i < v.length - 1; i++) v[i] |= 128;
    b.push(...v);
  }
  return tlv(6, Buffer.from(b));
}
const integer = n => tlv(2, Buffer.from(n < 128 ? [n] : [0, n]));
const name = s => seq(tlv(0x31, seq(oid("2.5.4.3"), tlv(0x0c, Buffer.from(s)))));
const sha256RSA = () => seq(oid("1.2.840.113549.1.1.11"), NULL);
const ext = (o, v, critical = false) => seq(oid(o), ...(critical ? [tlv(1, Buffer.from([255]))] : []), octet(v));
const now = new Date(Math.floor(Date.now() / 1000) * 1000);
const ago = ms => new Date(now.getTime() - ms);
const later = ms => new Date(now.getTime() + ms);
const gt = d => tlv(0x18, Buffer.from(d.toISOString().replace(/[-:]/g, "").replace("T", "").replace(".000", "")));
const keys = () => generateKeyPairSync("rsa", { modulusLength: 2048 });
const caKeys = keys();
function cert({ cn, pair = keys(), issuer, issuerKeys = pair, serial = 1, ca = false, eku, nocheck = false,
  from = ago(86400000), to = later(172800000), usage, extra = [] }) {
  const subject = name(cn); const issuerName = issuer ? bocChungThu(issuer.raw).dnDer : subject;
  const ex = [ext("2.5.29.19", ca ? seq(tlv(1, Buffer.from([255]))) : seq(), true),
    ext("2.5.29.15", tlv(3, Buffer.from(usage ?? (ca ? [1, 0x86] : [7, 0x80]))), true),
    ext("1.3.6.1.5.5.7.1.1", seq(seq(oid("1.3.6.1.5.5.7.48.1"), tlv(0x86, Buffer.from("http://ocsp.invalid/check"))))), ...extra];
  if (eku) ex.push(ext("2.5.29.37", seq(oid(eku)), true));
  if (nocheck) ex.push(ext("1.3.6.1.5.5.7.48.1.5", NULL));
  const tbs = seq(tlv(0xa0, integer(2)), integer(serial), sha256RSA(), issuerName, seq(gt(from), gt(to)), subject,
    pair.publicKey.export({ format: "der", type: "spki" }), tlv(0xa3, seq(...ex)));
  const raw = seq(tbs, sha256RSA(), tlv(3, Buffer.concat([Buffer.from([0]), sign("sha256", tbs, issuerKeys.privateKey)])));
  return { ct: new X509Certificate(raw), pair };
}
const ca = cert({ cn: "CA thử nghiệm OCSP", pair: caKeys, ca: true, from: ago(7 * 86400000) });
const leaf = cert({ cn: "Người ký", issuer: ca.ct, issuerKeys: ca.pair, serial: 12 });
const delegate = cert({ cn: "Responder", issuer: ca.ct, issuerKeys: ca.pair, serial: 21, eku: "1.3.6.1.5.5.7.3.9", nocheck: true });
function certID(target = leaf.ct, issuer = ca.ct, hash = "sha1") {
  const c = bocChungThu(target.raw); const a = bocChungThu(issuer.raw);
  return seq(seq(oid(hash === "sha1" ? "1.3.14.3.2.26" : "2.16.840.1.101.3.4.2.1"), NULL),
    octet(createHash(hash).update(c.issuerDer).digest()), octet(createHash(hash).update(a.khoaTho).digest()), c.serial);
}
function single({ id = certID(), status = "good", thisUpdate = ago(60000), nextUpdate = later(3600000), extra,
  revocationTime = ago(120000), badGood = false } = {}) {
  const st = status === "revoked" ? tlv(0xa1, gt(revocationTime)) : tlv(status === "unknown" ? 0x82 : 0x80, badGood ? Buffer.from([0]) : Buffer.alloc(0));
  return seq(id, st, gt(thisUpdate), ...(nextUpdate ? [tlv(0xa0, gt(nextUpdate))] : []), ...(extra ? [tlv(0xa1, seq(extra))] : []));
}
function response({ signer = ca, byName = false, responder, producedAt = now, singles = [single()], embedded,
  version = false, extra, algorithm = "1.2.840.113549.1.1.11", hash = "sha256", tamper = false, sigTamper = false, unusedBits = 0 } = {}) {
  const b = bocChungThu(signer.ct.raw);
  const id = responder ?? (byName ? tlv(0xa1, b.dnDer) : tlv(0xa2, octet(createHash("sha1").update(b.khoaTho).digest())));
  const tbs = seq(...(version ? [tlv(0xa0, integer(0))] : []), id, gt(producedAt), seq(...singles), ...(extra ? [tlv(0xa1, seq(extra))] : []));
  const sig = sign(hash, tbs, signer.pair.privateKey); if (sigTamper) sig[0] ^= 1;
  const altered = Buffer.from(tbs); if (tamper) altered[altered.length - 1] ^= 1;
  const alg = seq(oid(algorithm), ...(signer.pair.publicKey.asymmetricKeyType === "rsa" ? [NULL] : []));
  const certs = embedded ?? (signer === ca ? [] : [signer.ct]);
  const basic = seq(altered, alg, tlv(3, Buffer.concat([Buffer.from([unusedBits]), sig])), ...(certs.length ? [tlv(0xa0, seq(...certs.map(c => c.raw)))] : []));
  return seq(tlv(0x0a, Buffer.from([0])), tlv(0xa0, seq(oid("1.3.6.1.5.5.7.48.1.1"), octet(basic))));
}
const validate = (der, target = leaf.ct, issuer = ca.ct, moc = now) => xacThucTraLoiOcsp(der, target, issuer, { moc });
const reject = (der, pattern, target, issuer, moc) => {
  const r = validate(der, target, issuer, moc);
  assert.equal(r.trangThai, "khong_tra_duoc", r.lyDo);
  assert.equal(r.xacThucResponder.hopLe, false);
  if (pattern) assert.match(r.lyDo, pattern);
};
const results = [];
async function test(ten, fn) {
  try { await fn(); results.push({ ten, dat: true }); console.log(`PASS: ${ten}`); }
  catch (e) { results.push({ ten, dat: false, loi: e.message }); console.error(`FAIL: ${ten}: ${e.stack}`); }
}
await test("CA ký RSA/SHA-256, không cần kèm chứng thư", () => {
  const r = validate(response()); assert.equal(r.trangThai, "con_hieu_luc", r.lyDo);
  assert.equal(r.xacThucResponder.uyQuyen, "issuer_ca");
});
await test("Delegate trực tiếp có OCSPSigning và nocheck", () => {
  const r = validate(response({ signer: delegate })); assert.equal(r.trangThai, "con_hieu_luc", r.lyDo);
  assert.equal(r.xacThucResponder.uyQuyen, "delegated_ocsp_signing");
});
await test("ResponderID byName và version v1", () => assert.equal(validate(response({ signer: delegate, byName: true, version: true })).trangThai, "con_hieu_luc"));
await test("CertID băm SHA-256", () => assert.equal(validate(response({ singles: [single({ id: certID(leaf.ct, ca.ct, "sha256") })] })).trangThai, "con_hieu_luc"));
await test("RSA/SHA-1 tương thích responder cũ", () => assert.equal(validate(response({ algorithm: "1.2.840.113549.1.1.5", hash: "sha1" })).trangThai, "con_hieu_luc"));
await test("Delegate ECDSA/SHA-256", () => {
  const ec = cert({ cn: "EC responder", pair: generateKeyPairSync("ec", { namedCurve: "prime256v1" }), issuer: ca.ct, issuerKeys: ca.pair, eku: "1.3.6.1.5.5.7.3.9", nocheck: true });
  assert.equal(validate(response({ signer: ec, algorithm: "1.2.840.10045.4.3.2" })).trangThai, "con_hieu_luc");
});
await test("Sửa byte ResponseData sau khi ký bị từ chối", () => reject(response({ tamper: true }), /chữ ký/));
await test("Sửa chính chữ ký bị từ chối", () => reject(response({ sigTamper: true }), /chữ ký/));
await test("ResponderID không khớp người ký bị từ chối", () => reject(response({ signer: delegate, responder: tlv(0xa2, octet(Buffer.alloc(20))) }), /ResponderID/));
await test("Chứng thư tự ký kèm trong phản hồi không thành CA tin cậy", () => {
  const fake = cert({ cn: "Giả mạo", eku: "1.3.6.1.5.5.7.3.9", nocheck: true });
  reject(response({ signer: fake }), /ủy quyền/);
});
await test("Cùng tên CA nhưng khoá khác không thể ủy quyền", () => {
  const fakeCa = cert({ cn: "CA thử nghiệm OCSP", ca: true });
  const fake = cert({ cn: "Responder", issuer: fakeCa.ct, issuerKeys: fakeCa.pair, eku: "1.3.6.1.5.5.7.3.9", nocheck: true });
  reject(response({ signer: fake }), /ủy quyền/);
});
await test("Có EKU nhưng cấp qua CA trung gian vẫn bị từ chối", () => {
  const intermediate = cert({ cn: "Trung gian", issuer: ca.ct, issuerKeys: ca.pair, ca: true });
  const fake = cert({ cn: "Responder gián tiếp", issuer: intermediate.ct, issuerKeys: intermediate.pair, eku: "1.3.6.1.5.5.7.3.9", nocheck: true });
  reject(response({ signer: fake }), /ủy quyền/);
});
await test("Delegate thiếu OCSPSigning bị từ chối", () => {
  const noEku = cert({ cn: "Không có EKU", issuer: ca.ct, issuerKeys: ca.pair, nocheck: true });
  reject(response({ signer: noEku }), /OCSPSigning/);
});
await test("Delegate có EKU khác bị từ chối", () => {
  const otherEku = cert({ cn: "TLS responder", issuer: ca.ct, issuerKeys: ca.pair, eku: "1.3.6.1.5.5.7.3.1", nocheck: true });
  reject(response({ signer: otherEku }), /OCSPSigning/);
});
await test("KeyUsage không cho digitalSignature bị từ chối", () => {
  const bad = cert({ cn: "Khoá chỉ mã hoá", issuer: ca.ct, issuerKeys: ca.pair, eku: "1.3.6.1.5.5.7.3.9", nocheck: true, usage: [5, 0x20] });
  reject(response({ signer: bad }), /digitalSignature/);
});
await test("Delegate thiếu bằng chứng thu hồi/nocheck bị từ chối", () => {
  const noCheck = cert({ cn: "Chưa kiểm thu hồi", issuer: ca.ct, issuerKeys: ca.pair, eku: "1.3.6.1.5.5.7.3.9" });
  reject(response({ signer: noCheck }), /nocheck/);
});
await test("Responder hết hạn hiện tại dù còn hạn khi producedAt bị từ chối", () => {
  const expired = cert({ cn: "Hết hạn", issuer: ca.ct, issuerKeys: ca.pair, eku: "1.3.6.1.5.5.7.3.9", nocheck: true, to: ago(10000) });
  reject(response({ signer: expired, producedAt: ago(20000) }), /hết hạn/);
});
await test("Responder chưa có hiệu lực khi producedAt bị từ chối", () => {
  const newCert = cert({ cn: "Mới cấp", issuer: ca.ct, issuerKeys: ca.pair, eku: "1.3.6.1.5.5.7.3.9", nocheck: true, from: ago(10000) });
  reject(response({ signer: newCert, producedAt: ago(20000) }), /chưa có hiệu lực/);
});
await test("Không tìm chứng thư delegate trong phản hồi bị từ chối", () => reject(response({ signer: delegate, embedded: [] }), /ResponderID/));
await test("Extension chứng thư critical chưa hiểu bị từ chối", () => {
  const unknown = cert({ cn: "Critical không biết", issuer: ca.ct, issuerKeys: ca.pair, eku: "1.3.6.1.5.5.7.3.9", nocheck: true, extra: [ext("1.2.3.4.5", NULL, true)] });
  reject(response({ signer: unknown }), /critical/);
});
await test("CertID serial khác dù chữ ký hợp lệ bị từ chối", () => {
  const other = cert({ cn: "Chứng thư khác", issuer: ca.ct, issuerKeys: ca.pair, serial: 13 });
  reject(response({ singles: [single({ id: certID(other.ct) })] }), /CertID/);
});
await test("CertID issuerNameHash sai bị từ chối", () => {
  const id = certID(); const bad = Buffer.from(id); const h = createHash("sha1").update(bocChungThu(leaf.ct.raw).issuerDer).digest(); bad[bad.indexOf(h)] ^= 1;
  reject(response({ singles: [single({ id: bad })] }), /CertID/);
});
await test("CertID issuerKeyHash sai bị từ chối", () => {
  const id = certID(); const bad = Buffer.from(id); const h = createHash("sha1").update(bocChungThu(ca.ct.raw).khoaTho).digest(); bad[bad.indexOf(h)] ^= 1;
  reject(response({ singles: [single({ id: bad })] }), /CertID/);
});
await test("Tìm đúng SingleResponse khi nó không đứng đầu", () => {
  const other = cert({ cn: "Khác", issuer: ca.ct, issuerKeys: ca.pair, serial: 14 });
  const r = validate(response({ singles: [single({ id: certID(other.ct) }), single({ status: "revoked" })] }));
  assert.equal(r.trangThai, "da_thu_hoi"); assert.equal(r.mocThuHoi.toISOString(), ago(120000).toISOString());
});
await test("Hai trạng thái cho cùng CertID bị từ chối", () => reject(response({ singles: [single(), single({ status: "revoked" })] }), /nhiều trạng thái/));
await test("Unknown hợp lệ được xác thực nhưng không thành good", () => {
  const r = validate(response({ singles: [single({ status: "unknown" })] })); assert.equal(r.trangThai, "khong_biet"); assert.equal(r.xacThucResponder.hopLe, true);
});
await test("Revoked giả có chữ ký sai không thể gây báo động giả", () => reject(response({ singles: [single({ status: "revoked" })], sigTamper: true }), /chữ ký/));
await test("nextUpdate đã hết hạn bị từ chối", () => reject(response({ singles: [single({ thisUpdate: ago(3600000), nextUpdate: ago(600000) })], producedAt: ago(3600000) }), /hết hạn/));
await test("thisUpdate tương lai bị từ chối", () => reject(response({ singles: [single({ thisUpdate: later(600000) })] }), /thisUpdate/));
await test("producedAt tương lai bị từ chối", () => reject(response({ producedAt: later(600000) }), /producedAt/));
await test("Thiếu nextUpdate quá 24 giờ bị từ chối", () => reject(response({ producedAt: ago(90000000), singles: [single({ thisUpdate: ago(90000000), nextUpdate: null })] }), /24 giờ/));
await test("Thiếu nextUpdate nhưng còn mới được nhận", () => assert.equal(validate(response({ singles: [single({ nextUpdate: null })] })).trangThai, "con_hieu_luc"));
await test("GeneralizedTime không phải ngày thật bị từ chối", () => {
  const bad = response(); const stamp = gt(now).subarray(2); const pos = bad.indexOf(stamp); bad.write("20260230000100Z", pos, "ascii"); reject(bad, /ngày giờ/);
});
await test("DER bị cắt ngắn hoặc có byte thừa bị từ chối", () => {
  const b = response(); reject(b.subarray(0, -1), /cắt ngắn/); reject(Buffer.concat([b, Buffer.from([0])]), /DER/);
});
await test("DER độ dài vô hạn/không tối giản bị từ chối", () => {
  reject(Buffer.from([0x30, 0x80, 0, 0]), /độ dài/); reject(Buffer.from([0x30, 0x81, 0x01, 0]), /tối giản/);
});
await test("BIT STRING chữ ký có bit thừa bị từ chối", () => reject(response({ unusedBits: 1 }), /BIT STRING/));
await test("good có nội dung khác NULL rỗng bị từ chối", () => reject(response({ singles: [single({ badGood: true })] }), /certStatus/));
await test("Extension OCSP critical chưa hiểu bị từ chối", () => reject(response({ extra: ext("1.2.3.4", NULL, true) }), /critical/));
await test("Extension SingleResponse critical chưa hiểu bị từ chối", () => reject(response({ singles: [single({ extra: ext("1.2.3.4", NULL, true) })] }), /critical/));
await test("Thuật toán chữ ký không hỗ trợ không được bỏ qua", () => reject(response({ algorithm: "1.2.3.4.5" }), /thuật toán/));
await test("Issuer sai không được dùng làm trust anchor", () => {
  const other = cert({ cn: "CA khác", ca: true }); reject(response(), /nhà phát hành/, leaf.ct, other.ct);
});
await test("Phản hồi OCSP lỗi không thành trạng thái thu hồi", () => reject(seq(tlv(0x0a, Buffer.from([6]))), /chưa được phép/));

const oldFetch = globalThis.fetch;
let calls = 0; let httpDer = response();
globalThis.fetch = async () => { calls++; return new Response(httpDer, { headers: { "Content-Type": "application/ocsp-response" } }); };
try {
  await test("HTTP: phản hồi giả không được cache; lần sau vẫn hỏi lại", async () => {
    httpDer = response({ sigTamper: true }); calls = 0;
    assert.equal((await traThuHoi(leaf.ct, ca.ct)).trangThai, "khong_tra_duoc");
    httpDer = response(); const good = await traThuHoi(leaf.ct, ca.ct); assert.equal(good.trangThai, "con_hieu_luc", good.lyDo); assert.equal(calls, 2);
  });
  await test("Cache chỉ trả DER đã xác thực và không chia sẻ đối tượng có thể sửa", async () => {
    const first = await traThuHoi(leaf.ct, ca.ct); first.trangThai = "da_thu_hoi"; first.hetHan.setFullYear(2000);
    const second = await traThuHoi(leaf.ct, ca.ct); assert.equal(second.trangThai, "con_hieu_luc"); assert.equal(calls, 2);
  });
  await test("Cache tách cùng URL/serial dưới CA khác", async () => {
    const otherCa = cert({ cn: "CA thử nghiệm OCSP", ca: true }); const other = cert({ cn: "Khác CA", issuer: otherCa.ct, issuerKeys: otherCa.pair, serial: 12 });
    httpDer = response({ signer: otherCa, singles: [single({ id: certID(other.ct, otherCa.ct) })] });
    const before = calls; const r = await traThuHoi(other.ct, otherCa.ct); assert.equal(r.trangThai, "con_hieu_luc", r.lyDo); assert.equal(calls, before + 1);
  });
  await test("Cache không tồn tại quá nextUpdate", async () => {
    const short = cert({ cn: "Cache ngắn", issuer: ca.ct, issuerKeys: ca.pair, serial: 71 });
    httpDer = response({ singles: [single({ id: certID(short.ct), nextUpdate: new Date(Math.ceil(Date.now() / 1000) * 1000) })] });
    await traThuHoi(short.ct, ca.ct); const before = calls;
    await new Promise(r => setTimeout(r, 1100)); httpDer = response({ singles: [single({ id: certID(short.ct) })] });
    await traThuHoi(short.ct, ca.ct); assert.equal(calls, before + 1);
  });
  await test("HTTP body vượt 1 MiB bị từ chối", async () => {
    const large = cert({ cn: "Body lớn", issuer: ca.ct, issuerKeys: ca.pair, serial: 72 }); httpDer = Buffer.alloc(1024 * 1024 + 1);
    const r = await traThuHoi(large.ct, ca.ct); assert.equal(r.trangThai, "khong_tra_duoc"); assert.match(r.lyDo, /quá lớn/);
  });
  await test("PDF có phản hồi OCSP giả: cảnh báo rõ, không báo đã kiểm thu hồi", async () => {
    httpDer = response({ sigTamper: true });
    const path = resolve(fileURLToPath(new URL("../fixtures/pdf/co-chu-ky-pades.pdf", import.meta.url)));
    const [r] = await xacMinhPadesDayDu(readFileSync(path));
    assert.equal(r.ketLuan, KET_LUAN.TIN_CAY); assert.equal(r.thuHoi.trangThai, "khong_tra_duoc");
    assert.match(r.canhBao.join(" "), /chưa tra được.*không xác thực/);
  });
} finally { globalThis.fetch = oldFetch; }

await test("OpenSSL độc lập chấp nhận chữ ký và quyền responder hợp lệ", () => {
  const dir = mkdtempSync(join(tmpdir(), "qlcv-ocsp-test-"));
  try {
    writeFileSync(join(dir, "ca.crt"), ca.ct.toString()); writeFileSync(join(dir, "leaf.crt"), leaf.ct.toString()); writeFileSync(join(dir, "response.der"), response({ signer: delegate }));
    const out = execFileSync("openssl", ["ocsp", "-respin", join(dir, "response.der"), "-issuer", join(dir, "ca.crt"), "-cert", join(dir, "leaf.crt"), "-CAfile", join(dir, "ca.crt"), "-no_nonce"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    assert.match(out, /good/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

async function kiemCaVaOpenSSL(der, target, issuer) {
  const r = validate(der, target, issuer); assert.equal(r.trangThai, "con_hieu_luc", r.lyDo);
  const dir = mkdtempSync(join(tmpdir(), "qlcv-ocsp-interop-"));
  try {
    writeFileSync(join(dir, "ca.crt"), issuer.toString()); writeFileSync(join(dir, "leaf.crt"), target.toString()); writeFileSync(join(dir, "response.der"), der);
    const out = execFileSync("openssl", ["ocsp", "-respin", join(dir, "response.der"), "-issuer", join(dir, "ca.crt"), "-cert", join(dir, "leaf.crt"), "-CAfile", join(dir, "ca.crt"), "-no_nonce"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    assert.match(out, /good/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
await test("Tên tương đương PrintableString/UTF8String được cả Node và OpenSSL nhận", async () => {
  const id = tlv(0xa1, seq(tlv(0x31, seq(oid("2.5.4.3"), tlv(0x13, Buffer.from("Responder"))))));
  await kiemCaVaOpenSSL(response({ signer: delegate, responder: id }), leaf.ct, ca.ct);
});
await test("CA chỉ có keyCertSign/cRLSign vẫn ký OCSP trực tiếp được", async () => {
  const issuer = cert({ cn: "CA chỉ ký chứng thư", ca: true, usage: [1, 0x06] });
  const target = cert({ cn: "Người ký của CA", issuer: issuer.ct, issuerKeys: issuer.pair });
  await kiemCaVaOpenSSL(response({ signer: issuer, singles: [single({ id: certID(target.ct, issuer.ct) })] }), target.ct, issuer.ct);
});

const report = { ngayChay: new Date().toISOString(), node: process.version, loai: "deterministic_cryptographic_tests_with_mocked_HTTP", tong: results.length, dat: results.filter(x => x.dat).length, thatBai: results.filter(x => !x.dat).length, cases: results };
if (process.env.OCSP_TEST_REPORT) writeFileSync(process.env.OCSP_TEST_REPORT, JSON.stringify(report, null, 2) + "\n");
// Chỉ xuất chứng thư công khai/phản hồi phục vụ tái hiện; không xuất khoá riêng.
if (process.env.OCSP_REPRO_DIR) {
  const d = process.env.OCSP_REPRO_DIR;
  writeFileSync(join(d, "ca.crt"), ca.ct.toString()); writeFileSync(join(d, "leaf.crt"), leaf.ct.toString());
  writeFileSync(join(d, "good.der"), response()); writeFileSync(join(d, "bad_signature.der"), response({ sigTamper: true }));
  const other = cert({ cn: "Sai chứng thư", issuer: ca.ct, issuerKeys: ca.pair, serial: 33 });
  writeFileSync(join(d, "wrong_target.der"), response({ singles: [single({ id: certID(other.ct) })] }));
}
console.log(`\nOCSP: ${report.dat}/${report.tong} PASS`);
process.exitCode = report.thatBai ? 1 : 0;
