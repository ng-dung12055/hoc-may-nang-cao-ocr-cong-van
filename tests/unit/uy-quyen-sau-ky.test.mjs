// Truong phong ky theo uy quyen: luot luu ho so SAU khi ky khong duoc bi 403 (List bug P2 #26).
//
// LOI THAT: tuyen /signatures ghi chu ky va chuyen hang sang DA_KY_SO xong, trinh duyet
// luu ho so voi ban ghi uy quyen tu dat "consumed". Truong nay chi Lanh dao duoc ghi,
// nen kiem quyen tung truong tu choi 403 — chu ky da vao so ma ho so tren man hinh van
// "cho ky", nut ky van sang, bam lai thi may chu tu choi. Trang thai cua ban ghi uy
// quyen la cua MAY CHU: cung so giay thi lay dung ban may chu dang giu.
import { readFileSync } from "node:fs";
import {
  assertCanSaveDocument,
  AuthorizationError,
  dongBoUyQuyen,
} from "../../services/api/src/authorization.js";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

const TP = { role: "tp", name: "Trưởng A", dept: "Phòng CNTT" };
const LD = { role: "ld", name: "Lãnh đạo D", dept: "Ban Giám đốc" };

const UY_QUYEN = {
  authorizationRef: "UQ-2026/07", status: "active", scope: "single_document", documentId: "ob-1",
  delegatedById: "lanhdao", delegatedByName: LD.name, delegatedToId: "truongphong", delegatedToName: TP.name,
  draftingDept: "Phòng CNTT",
};
const DA_DUNG = { ...UY_QUYEN, status: "consumed", consumedAt: "2026-09-06T02:00:00.000Z" };

/** Hang cong van DI da qua /signatures: trang thai DA_KY_SO, uy quyen theo tham so. */
const hang = (signing_delegation, current_status = "DA_KY_SO") => ({
  current_status, drafting_dept_name: "Phòng CNTT", signing_delegation, digital_signature: null,
  signer_name: TP.name, signer_role_code: "tp", signer_app_user_id: "truongphong",
  signing_authority: "DELEGATED", sign_method: "electronic", book_entry_no: null, dept_book_entry_no: null,
});

/** Dung nhung gi man ky so gui len sau khi ky, voi ban ghi uy quyen cho truoc. */
const luuSauKy = signingDelegation => ({
  current_status: "DA_KY_SO", signMethod: "electronic", signer: TP.name, signatureStatus: "crypto_signed",
  signer_role_code: "tp", assignedSignerRole: "tp", assignedSignerId: "truongphong", signingAuthority: "delegated",
  digitalSignature: { signatureB64: "abc", certificateSerial: "AA:BB" },
  signingDelegation,
});

/** Tra ve null neu duoc phep, hoac cau loi. */
const thu = (user, existing, incoming, dongBo = true) => {
  try {
    assertCanSaveDocument(user, "OUTBOUND", existing, dongBo ? dongBoUyQuyen(existing, incoming) : incoming);
    return null;
  } catch (e) {
    if (e instanceof AuthorizationError) return e.message;
    throw e;
  }
};

console.log("=== Chinh loi nguoi kiem thu gap ===");
const truocKhiSua = thu(TP, hang(UY_QUYEN), luuSauKy({ ...UY_QUYEN, status: "consumed" }), false);
check("KHONG dong bo: TP gui 'consumed' bi 403 dung nhu loi da bao",
  typeof truocKhiSua === "string" && /ủy quyền/.test(truocKhiSua), String(truocKhiSua));
check("Dong bo: TP gui 'consumed' (giao dien cu) -> duoc luu",
  thu(TP, hang(UY_QUYEN), luuSauKy({ ...UY_QUYEN, status: "consumed" })) === null);
check("Dong bo: TP gui 'active' (chua tai lai) khi may chu da danh dau da dung -> duoc luu",
  thu(TP, hang(DA_DUNG), luuSauKy(UY_QUYEN)) === null);

console.log("\n=== Ban ghi lay tu may chu, khong tu trinh duyet ===");
const ra = dongBoUyQuyen(hang(DA_DUNG), luuSauKy(UY_QUYEN));
check("Trang thai sau dong bo la cua may chu (consumed)", ra.signingDelegation.status === "consumed");
check("Giu nguyen consumedAt cua may chu", ra.signingDelegation.consumedAt === DA_DUNG.consumedAt);
check("Cac truong khac cua luot luu khong bi dung toi", ra.current_status === "DA_KY_SO" && ra.signer === TP.name);
// Khoa JSONB trong Postgres tra ve theo thu tu khac trinh duyet gui — so tung ky tu
// thi mot ban ghi KHONG doi cung bao "da doi". Lay dung doi tuong cua hang thi het.
const daoKhoa = Object.fromEntries(Object.entries(UY_QUYEN).reverse());
check("Cung noi dung, khac thu tu khoa -> khong con bi coi la thay doi",
  thu(TP, hang(UY_QUYEN), luuSauKy(daoKhoa)) === null);

console.log("\n=== Thay doi THAT van qua kiem quyen ===");
const thuHoi = dongBoUyQuyen(hang(UY_QUYEN), luuSauKy({ ...UY_QUYEN, status: "revoked" }));
check("Thu hoi (revoked) khong bi ghi de -> van la thay doi", thuHoi.signingDelegation.status === "revoked");
check("...va Lanh dao thu hoi duoc", thu(LD, hang(UY_QUYEN, "CHO_KY_SO"), { current_status: "CHO_KY_SO", signingDelegation: { ...UY_QUYEN, status: "revoked" } }) === null);
const giayKhac = { ...UY_QUYEN, authorizationRef: "UQ-2026/08" };
check("Giay uy quyen KHAC so -> giu nguyen ban gui len", dongBoUyQuyen(hang(UY_QUYEN), luuSauKy(giayKhac)).signingDelegation === giayKhac);
const tpDoiGiay = thu(TP, hang(UY_QUYEN), luuSauKy(giayKhac));
check("...va Truong phong khong tu doi sang giay khac duoc", typeof tpDoiGiay === "string", String(tpDoiGiay));
check("Hang chua co uy quyen -> giu nguyen ban gui len", dongBoUyQuyen(hang(null), luuSauKy(UY_QUYEN)).signingDelegation === UY_QUYEN);
check("Luot luu khong mang uy quyen -> giu nguyen", dongBoUyQuyen(hang(UY_QUYEN), { current_status: "DA_KY_SO" }).signingDelegation === undefined);

console.log("\n=== May chu phai NOI vao dung cho ===");
const server = readFileSync(new URL("../../services/api/src/server.js", import.meta.url), "utf8");
const viTriDongBo = server.indexOf("req.body = dongBoUyQuyen(existing, req.body)");
const viTriKiemQuyen = server.indexOf("assertCanSaveDocument(req.user, direction, existing, req.body)");
check("PUT /documents dong bo uy quyen TRUOC khi kiem quyen",
  viTriDongBo > 0 && viTriKiemQuyen > viTriDongBo, `${viTriDongBo} / ${viTriKiemQuyen}`);
check("/signatures tu choi ky lai van ban khong o buoc cho ky",
  /hang\.current_status !== "CHO_KY_SO"/.test(server) && /không ký lại được/.test(server));
check("/signatures danh dau giay uy quyen da dung ngay trong giao dich",
  /UPDATE signing_delegations SET status = 'CONSUMED', consumed_at = now\(\) WHERE document_id = \$1 AND status = 'ACTIVE'/.test(server));
check("Buoc danh dau da dung o PUT khong con doi hang cu khac DA_KY_SO",
  !/existing\?\.current_status !== "DA_KY_SO"\s*&&\s*payload\.signingDelegation/.test(server));

const failed = results.filter(([, ok]) => !ok);
console.log(`\n${results.length - failed.length}/${results.length} PASS`);
if (failed.length) process.exit(1);
