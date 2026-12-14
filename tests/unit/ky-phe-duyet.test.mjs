// Lanh dao ky so quyet dinh phe duyet ket qua cong van DEN (List bug P2 #25, Critical).
//
// Cong van di co ca quy trinh ky so; cong van den thi Lanh dao bam "Phe duyet" la
// xong — khong co gi chung minh ai da duyet va duyet cai gi. Nay quyet dinh phe duyet
// duoc ky RSA; may chu tu dung lai payload tu hang cua minh va kiem truoc khi ghi.
//
// Bai kiem do ba dieu:
//   1. Payload trinh duyet dung (cryptoService.ts, qua bundle) va payload may chu dung
//      (chuKySo.js) TRUNG TUNG KY TU — lech mot dau phay la chu ky hop le bi coi la gia.
//   2. Chu ky RSA that (node:crypto) tren payload do qua duoc kiemMotLanKyPheDuyet;
//      doi y kien, doi quyet dinh, doi ket qua xu ly, hay dung chung thu nguoi khac
//      thi truot — va noi ro truot o buoc nao.
//   3. server.js co tuyen ky (chi ld) va tuyen doc chu ky.
import { readFileSync } from "node:fs";
import { generateKeyPairSync, createSign } from "node:crypto";
import { buildApprovalSigningPayload } from "../.build/cryptoService.mjs";
import { dungPayloadPheDuyet, kiemMotLanKyPheDuyet } from "../../services/api/src/chuKySo.js";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

const doc = {
  id: "ib-1", refNo: "123/UBND-VP", title: "Về việc kiểm tra",
  specialistResult: "Đã rà soát, kiến nghị ban hành kế hoạch.", assignedStaff: "Chuyên viên B",
};
const NGUOI_KY = "Lãnh đạo D";
const LUC = "2026-09-06T02:00:00.000Z";
const Y_KIEN = "Đồng ý, triển khai trong tháng 9";

// ---- 1. Hai ben dung cung mot chuoi ----
const cuaTrinhDuyet = buildApprovalSigningPayload(doc, NGUOI_KY, LUC, Y_KIEN, "HOAN_TAT");
const cuaMayChu = dungPayloadPheDuyet(doc, NGUOI_KY, LUC, Y_KIEN, "HOAN_TAT");
check("Payload phe duyet cua trinh duyet va may chu trung tung ky tu", cuaTrinhDuyet === cuaMayChu,
  cuaTrinhDuyet === cuaMayChu ? "" : `${cuaTrinhDuyet}\n   vs ${cuaMayChu}`);
check("Payload mang ket qua xu ly va nguoi xu ly (thu duoc phe duyet)",
  /ketQuaXuLy/.test(cuaMayChu) && /nguoiXuLy/.test(cuaMayChu) && /quyetDinh/.test(cuaMayChu));
check("Thieu ket qua xu ly thi ghi chuoi rong, khong ghi undefined",
  !/undefined/.test(dungPayloadPheDuyet({ id: "x", refNo: "r", title: "t" }, NGUOI_KY, LUC, "", "HOAN_TAT")));

// ---- 2. Chu ky RSA that ----
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = publicKey.export({ type: "spki", format: "pem" });
const ky = (payload, khoa = privateKey) => {
  const bo = createSign("RSA-SHA256");
  bo.update(Buffer.from(payload, "utf8"));
  bo.end();
  return bo.sign(khoa).toString("base64");
};
const chungThu = {
  id: "c1", user_id: "u-ld", certificate_serial: "SERIAL-LD", public_key_pem: pem,
  is_revoked: false, valid_from: "2026-01-01T00:00:00Z", valid_to: "2027-01-01T00:00:00Z",
};
const chuKyHopLe = {
  algorithm: "RSASSA-PKCS1-v1_5", hashAlgorithm: "SHA-256",
  signatureB64: ky(cuaMayChu), signerName: NGUOI_KY, signedAtIso: LUC, certificateSerial: "SERIAL-LD",
};
const kiem = (them = {}) => kiemMotLanKyPheDuyet({
  doc, chuKy: chuKyHopLe, hangChungThu: chungThu, nguoiKyId: "u-ld", yKien: Y_KIEN, quyetDinh: "HOAN_TAT", ...them,
});
check("Chu ky dung tren dung payload -> dat", kiem().dat === true, JSON.stringify(kiem()));
const doiYKien = kiem({ yKien: "Không đồng ý" });
check("Doi y kien sau khi ky -> truot o buoc chu ky", !doiYKien.dat && doiYKien.buoc === "chữ ký", JSON.stringify(doiYKien));
const doiQuyetDinh = kiem({ quyetDinh: "DANG_XU_LY" });
check("Doi quyet dinh (duyet -> tra lai) -> truot", !doiQuyetDinh.dat, JSON.stringify(doiQuyetDinh));
const doiKetQua = kiem({ doc: { ...doc, specialistResult: "Kết quả khác" } });
check("Ket qua xu ly bi sua sau khi ky -> truot", !doiKetQua.dat, JSON.stringify(doiKetQua));
const nguoiKhac = kiem({ nguoiKyId: "u-khac" });
check("Chung thu cua nguoi khac -> truot o buoc chung thu", !nguoiKhac.dat && nguoiKhac.buoc === "chứng thư", JSON.stringify(nguoiKhac));
const khongChungThu = kiem({ hangChungThu: null });
check("Chung thu chua co tren may chu -> truot", !khongChungThu.dat, JSON.stringify(khongChungThu));
const { privateKey: khoaLa } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const chuKyLa = kiem({ chuKy: { ...chuKyHopLe, signatureB64: ky(cuaMayChu, khoaLa) } });
check("Ky bang khoa khac voi chung thu -> truot", !chuKyLa.dat, JSON.stringify(chuKyLa));
const thuHoi = kiem({ hangChungThu: { ...chungThu, is_revoked: true, revoked_at: "2026-06-01T00:00:00Z" } });
check("Chung thu da thu hoi truoc luc ky -> truot", !thuHoi.dat, JSON.stringify(thuHoi));

// ---- 3. Tuyen tren may chu ----
const server = readFileSync("services/api/src/server.js", "utf-8");
const tuyenKy = server.match(/app\.post\("\/documents\/:appId\/ky-phe-duyet",[^\n]*/);
check("Co tuyen POST /documents/:appId/ky-phe-duyet", Boolean(tuyenKy));
check("...chi Lanh dao goi duoc", Boolean(tuyenKy) && /requireRole\("ld"\)/.test(tuyenKy[0]), tuyenKy ? tuyenKy[0] : "");
check("...goi kiemMotLanKyPheDuyet truoc khi INSERT", (() => {
  const than = server.slice(server.indexOf('"/documents/:appId/ky-phe-duyet"'));
  const kiemO = than.indexOf("kiemMotLanKyPheDuyet(");
  const ghiO = than.indexOf("INSERT INTO digital_signatures");
  return kiemO >= 0 && ghiO > kiemO;
})());
check("Co tuyen GET /documents/:appId/chu-ky-phe-duyet", /app\.get\("\/documents\/:appId\/chu-ky-phe-duyet"/.test(server));

const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA KY PHE DUYET TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
