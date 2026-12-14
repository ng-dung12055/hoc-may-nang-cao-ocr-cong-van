// Xác minh chữ ký số phía máy chủ.
//
// Trước đây máy chủ chỉ chép lại những gì trình duyệt gửi: một chuỗi base64 bất kỳ
// kèm certificateSerial của người khác vẫn vào bảng digital_signatures với trạng
// thái SUCCESS. Chữ ký số mà không ai kiểm thì không còn là bằng chứng chống chối
// bỏ, chỉ còn là một ô dữ liệu trông có vẻ nghiêm túc.
import { generateKeyPairSync, createSign } from "node:crypto";
import {
  dungPayloadKy, kiemChuKyRsa, kiemChungThu, kiemMotLanKy, bamSha256Hex, PHIEN_BAN_PAYLOAD,
} from "../../services/api/src/chuKySo.js";
import { buildDocumentSigningPayload, SIGNING_PAYLOAD_VERSION } from "../.build/cryptoService.mjs";

let hong = 0;
const kiem = (ten, dat, them = "") => {
  if (!dat) hong++;
  console.log(`${dat ? "PASS" : "FAIL"}: ${ten}${them ? ` — ${them}` : ""}`);
};

const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const { publicKey: khoaLa } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

const kyThat = payload => {
  const s = createSign("RSA-SHA256");
  s.update(Buffer.from(payload, "utf8"));
  s.end();
  return s.sign(privateKey).toString("base64");
};

const VAN_BAN = {
  id: "doc-001", refNo: "12/2026/QĐ-UBND", title: "Quyết định ban hành quy chế",
  content: "Điều 1. Ban hành kèm theo Quyết định này...", summary: "Ban hành quy chế",
  draftVersion: 3, recipient: "Các Sở, ban, ngành", type: "Quyết định",
  date: "10/07/2026", draftingDept: "Phòng Công nghệ thông tin",
};
const NGUOI_KY = "Nguyễn Văn A";
const LUC_KY = "2026-07-10T03:11:10.000Z";

console.log("=== Hai bản dựng payload phải giống HỆT nhau ===");
// Đây là bài quan trọng nhất của tệp này. Trình duyệt dựng payload bằng TypeScript,
// máy chủ dựng lại bằng ESM trên Node — hai bản mã riêng, so với nhau bằng CHUỖI
// JSON nên lệch một khoảng trắng hay đảo một khoá là mọi chữ ký hợp lệ đều bị báo
// sai. Không gộp được thành một tệp dùng chung, nên chỗ giữ chúng đồng bộ là đây.
kiem("số phiên bản payload khớp nhau", PHIEN_BAN_PAYLOAD === SIGNING_PAYLOAD_VERSION,
  `máy chủ v${PHIEN_BAN_PAYLOAD} · trình duyệt v${SIGNING_PAYLOAD_VERSION}`);
for (const v of [1, 2]) {
  const may = dungPayloadKy(VAN_BAN, NGUOI_KY, LUC_KY, v);
  const trinhDuyet = buildDocumentSigningPayload(VAN_BAN, NGUOI_KY, LUC_KY, v);
  kiem(`payload v${v} giống nhau từng ký tự`, may === trinhDuyet,
    may === trinhDuyet ? `${may.length} ký tự` : `\n    máy chủ:     ${may}\n    trình duyệt: ${trinhDuyet}`);
}
// Văn bản thiếu trường tuỳ chọn: hai bên phải cùng điền mặc định như nhau
const toiThieu = { id: "d2", refNo: "01/CV", title: "Không có gì thêm" };
kiem("payload của văn bản thiếu trường vẫn giống nhau",
  dungPayloadKy(toiThieu, NGUOI_KY, LUC_KY) === buildDocumentSigningPayload(toiThieu, NGUOI_KY, LUC_KY));

console.log("\n=== Chữ ký thật thì đạt ===");
const payload = dungPayloadKy(VAN_BAN, NGUOI_KY, LUC_KY);
const chuKy = {
  signatureB64: kyThat(payload), algorithm: "RSASSA-PKCS1-v1_5", hashAlgorithm: "SHA-256",
  signerName: NGUOI_KY, signedAtIso: LUC_KY, payloadVersion: PHIEN_BAN_PAYLOAD,
  contentHashSha256: bamSha256Hex(payload), payload,
};
const CHUNG_THU = {
  certificate_serial: "AA:BB", user_id: "u1", public_key_pem: publicKey, is_revoked: false,
  valid_from: "2026-01-01T00:00:00Z", valid_to: "2027-01-01T00:00:00Z",
};
const okKy = kiemMotLanKy({ doc: VAN_BAN, chuKy, hangChungThu: CHUNG_THU, nguoiKyId: "u1" });
kiem("chữ ký hợp lệ được chấp nhận", okKy.dat, okKy.lyDo);

// List bug P2 #28: Văn thư cấp số và phát hành SAU khi ký, lúc đó mới ghi ngày phát
// hành và số sổ. Hai trường ra đời sau chữ ký nên không được làm chữ ký sai — bản
// trước đưa issueDate vào chuỗi ký, và mọi công văn đã phát hành đều bị báo "nội
// dung đã thay đổi sau thời điểm ký". Đo được trên máy chủ thật: date "06/09/2026",
// issueDate "6/9/2026" ghi lúc phát hành, xác minh INVALID.
const daPhatHanh = { ...VAN_BAN, issueDate: "6/9/2026", bookEntryNo: "123/QĐ-UBND", current_status: "DA_PHAT_HANH" };
const okPhatHanh = kiemMotLanKy({ doc: daPhatHanh, chuKy, hangChungThu: CHUNG_THU, nguoiKyId: "u1" });
kiem("phát hành sau khi ký (thêm ngày phát hành, số sổ) -> chữ ký VẪN hợp lệ", okPhatHanh.dat, okPhatHanh.lyDo);

console.log("\n=== Giả mạo phải bị chặn, và báo đúng lý do ===");
const thu = (ten, sua, buocMongDoi) => {
  // `chungThu: null` phải truyền xuống nguyên là null (ca "không có chứng thư trên
  // máy chủ"), không được gộp thành {} rồi trải CHUNG_THU đè lên — làm vậy là bài
  // kiểm thử tự dựng cho mình một chứng thư hợp lệ rồi báo PASS nhầm.
  const coDoiChungThu = Object.hasOwn(sua, "chungThu");
  const kq = kiemMotLanKy({
    doc: sua.doc ?? VAN_BAN,
    chuKy: { ...chuKy, ...(sua.chuKy || {}) },
    hangChungThu: coDoiChungThu && sua.chungThu === null ? null : { ...CHUNG_THU, ...(sua.chungThu || {}) },
    nguoiKyId: sua.nguoiKyId ?? "u1",
  });
  kiem(ten, !kq.dat && (!buocMongDoi || kq.buoc === buocMongDoi), `${kq.buoc || "—"}: ${kq.lyDo || "(được chấp nhận!)"}`);
};

// Nội dung bị sửa SAU khi ký: chữ ký vẫn thật, khoá vẫn thật, chỉ là nó không nói
// gì về văn bản hiện tại nữa. Phải phân biệt được với chữ ký giả.
thu("sửa nội dung sau khi ký -> chặn, và chỉ rõ là nội dung đổi",
  { doc: { ...VAN_BAN, content: "Điều 1. Nội dung đã bị thay" } }, "nội dung");
thu("sửa nơi nhận sau khi ký -> chặn",
  { doc: { ...VAN_BAN, recipient: "Một nơi khác hẳn" } }, "nội dung");
thu("sửa số hiệu sau khi ký -> chặn",
  { doc: { ...VAN_BAN, refNo: "99/2026/QĐ-UBND" } }, "nội dung");
// Ngày VĂN BẢN thì vẫn nằm trong chuỗi ký — nó in trên bản phát hành
thu("sửa ngày văn bản sau khi ký -> chặn",
  { doc: { ...VAN_BAN, date: "11/07/2026" } }, "nội dung");

// Chữ ký bịa: không có khoá riêng thì không tạo được giá trị nào qua được bước này
thu("chữ ký bịa -> chặn", { chuKy: { signatureB64: Buffer.from("khong-phai-chu-ky").toString("base64") } }, "chữ ký");
thu("chữ ký rỗng -> chặn", { chuKy: { signatureB64: "" } }, "chữ ký");
thu("khoá công khai của người khác -> chặn", { chungThu: { public_key_pem: khoaLa } }, "chữ ký");
thu("chứng thư chưa có khoá công khai -> chặn, KHÔNG mặc nhiên cho qua", { chungThu: { public_key_pem: null } }, "chữ ký");

thu("chứng thư đã thu hồi -> chặn", { chungThu: { is_revoked: true } }, "chứng thư");
thu("chứng thư của người khác -> chặn", { nguoiKyId: "u2" }, "chứng thư");
thu("chứng thư không có trên máy chủ -> chặn", { chungThu: null }, "chứng thư");
thu("ký khi chứng thư đã hết hạn -> chặn", { chungThu: { valid_to: "2026-06-01T00:00:00Z" } }, "chứng thư");
thu("ký trước khi chứng thư có hiệu lực -> chặn", { chungThu: { valid_from: "2026-08-01T00:00:00Z" } }, "chứng thư");

// Thuật toán yếu hoặc lạ: từ chối thẳng thay vì thử kiểm rồi đoán
thu("thuật toán ký lạ -> chặn", { chuKy: { algorithm: "HMAC" } }, "chữ ký");
thu("hàm băm yếu -> chặn", { chuKy: { hashAlgorithm: "SHA-1" } }, "chữ ký");
thu("mã băm nội dung không khớp -> chặn", { chuKy: { contentHashSha256: "0".repeat(64) } }, "mã băm");

console.log("\n=== Chứng thư hết hạn SAU khi ký thì chữ ký cũ vẫn còn giá trị ===");
// Nếu xét theo lúc kiểm thay vì lúc ký thì mọi hồ sơ ký năm ngoái đều hỏng khi
// chứng thư đáo hạn — sai hoàn toàn về nghiệp vụ lưu trữ.
const daHetHan = kiemChungThu(
  { ...CHUNG_THU, valid_to: "2026-07-20T00:00:00Z" },
  { nguoiKyId: "u1", thoiDiemKy: LUC_KY },
);
kiem("ký lúc còn hạn, nay chứng thư đã hết hạn -> vẫn đạt", daHetHan.dat, daHetHan.lyDo);

console.log("\n=== Kiểm chữ ký RSA đơn lẻ ===");
kiem("payload đúng -> đạt", kiemChuKyRsa({ payload, signatureB64: chuKy.signatureB64, publicKeyPem: publicKey }).dat);
kiem("payload lệch một ký tự -> trượt",
  !kiemChuKyRsa({ payload: payload + " ", signatureB64: chuKy.signatureB64, publicKeyPem: publicKey }).dat);
kiem("khoá công khai hỏng -> trượt chứ không ném lỗi",
  !kiemChuKyRsa({ payload, signatureB64: chuKy.signatureB64, publicKeyPem: "-----BEGIN PUBLIC KEY-----\nrac\n-----END PUBLIC KEY-----" }).dat);

console.log(hong === 0 ? "\nTẤT CẢ TEST KÝ SỐ PASS" : `\n${hong} TEST THẤT BẠI`);
process.exit(hong === 0 ? 0 : 1);
