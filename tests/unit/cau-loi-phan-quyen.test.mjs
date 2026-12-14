// Cung mot thao tac bi tu choi thi phai ra CUNG MOT cau, viet bang chu cua man hinh.
//
// LOI THAT (bao cao kiem thu): Truong phong bam "Duyet & Trinh lanh dao" trong khi
// trinh duyet dang giu the Lanh dao. Go y kien thi may chu tra "Vai tro ld khong
// duoc ghi 'Y kien truong phong' (chi tp)"; de trong thi tra "Vai tro ld khong co
// quyen chuyen cong van sang trang thai CHO_DUYET_DON_VI (chi tp)". Cung mot nut, hai
// cau, va ca hai lo ma noi bo (ld, tp, CHO_DUYET_DON_VI).
//
// Do: (1) co va khong co y kien -> cung mot cau; (2) cau noi ve BUOC dang lam, kem
// ten tai khoan va ten vai tro; (3) khong con ma vai tro / ma trang thai tran trui;
// (4) luong hop le van di qua; (5) tao moi va ghi truong sai vai tro cung noi bang ten.
import { assertCanSaveDocument, AuthorizationError } from "../../services/api/src/authorization.js";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

const TP = { role: "tp", name: "Lê Văn C", dept: "Phòng CNTT" };
const LD = { role: "ld", name: "Nguyễn Văn A", dept: "Ban Giám đốc" };
const CV = { role: "cv", name: "Phạm Thị D", dept: "Phòng CNTT" };

/** Hang database toi thieu cho mot cong van di dang cho truong phong duyet. */
const hangDi = (current_status = "CHO_DUYET_PHONG") => ({
  current_status, drafting_dept_name: "Phòng CNTT", tp_note: null, digital_signature: null,
});

const thu = (user, direction, existing, incoming) => {
  try {
    assertCanSaveDocument(user, direction, existing, incoming);
    return null;
  } catch (e) {
    if (e instanceof AuthorizationError) return e.message;
    throw e;
  }
};

// (1)(2) Dung kich ban tester: the Lanh dao, bam Duyet & Trinh lanh dao
const coYKien = thu(LD, "OUTBOUND", hangDi(), { current_status: "CHO_DUYET_DON_VI", tpNote: "Đồng ý trình" });
const khongYKien = thu(LD, "OUTBOUND", hangDi(), { current_status: "CHO_DUYET_DON_VI" });
check("Co va khong co y kien: CUNG MOT cau loi", coYKien !== null && coYKien === khongYKien, `${coYKien} | ${khongYKien}`);
check("Cau noi ve buoc dang lam, bang nhan trang thai cua man hinh",
  /không được chuyển công văn đi sang "Chờ duyệt đơn vị"/.test(coYKien || ""), String(coYKien));
check("Cau noi ro tai khoan nao gui yeu cau",
  /Tài khoản Nguyễn Văn A \(Lãnh đạo đơn vị\)/.test(coYKien || ""), String(coYKien));
check("Cau noi buoc nay danh cho ai", /dành cho Trưởng phòng/.test(coYKien || ""), String(coYKien));

// (3) Khong lo ma noi bo
const maTho = /\b(ld|tp|cv|vtdv|vtpb)\b|CHO_[A-Z_]+|DA_[A-Z_]+/;
check("Khong con ma vai tro / ma trang thai tran trui", !maTho.test(coYKien || ""), String(coYKien));

// (4) Truong phong that van duyet duoc, co hay khong co y kien
check("Truong phong duyet co y kien: duoc",
  thu(TP, "OUTBOUND", hangDi(), { current_status: "CHO_DUYET_DON_VI", tpNote: "Đồng ý trình" }) === null);
check("Truong phong duyet khong y kien: duoc",
  thu(TP, "OUTBOUND", hangDi(), { current_status: "CHO_DUYET_DON_VI" }) === null);

// (5) Cac cau con lai cung noi bang ten
const ghiTruong = thu(CV, "OUTBOUND", hangDi("DU_THAO"), { current_status: "DU_THAO", tpNote: "tự ghi" });
check("Ghi truong sai vai tro: noi bang ten truong va ten vai tro",
  /Tài khoản Phạm Thị D \(Chuyên viên\) không được ghi "Ý kiến trưởng phòng" — trường này dành cho Trưởng phòng/.test(ghiTruong || "")
    && !maTho.test(ghiTruong || ""), String(ghiTruong));
const taoMoi = thu(CV, "INBOUND", null, { current_status: "MOI_TIEP_NHAN" });
check("Tao moi sai vai tro: noi bang ten",
  taoMoi === "Tài khoản Phạm Thị D (Chuyên viên) không được tạo công văn đến", String(taoMoi));

const hong = results.filter(([, ok]) => !ok);
console.log(`\n${results.length - hong.length}/${results.length} PASS`);
process.exitCode = hong.length ? 1 : 0;
