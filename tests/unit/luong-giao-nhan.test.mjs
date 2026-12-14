// Luong giao viec moi: giao -> NHAN -> xu ly -> (cho phoi hop ->) gui ket qua; truong
// phong tu xu ly thi trinh thang lanh dao. Kiem o MAY CHU, vi giao dien chi la lop bay.
//
// BA BUG TRONG LIST BUG P2 cung nam o luong nay:
//   #10 Thieu nut "Nhan" (CV-04): truong phong giao la viec nhay thang vao "dang xu
//       ly", chuyen vien chua he xac nhan. Nay giao dung o DA_GIAO, chuyen vien bam
//       Nhan moi sang DANG_XU_LY.
//   #8  Chua co trang thai "Cho phoi hop" va truong nhap ly do. Nay co CHO_PHOI_HOP,
//       ly do bat buoc (loiChuyenTrangThai).
//   #5  Truong phong khong tu xu ly duoc. Nay tu nhan -> DANG_XU_LY, gui ket qua ->
//       trinh thang CHO_DUYET_LD (khong ai o cap phong duyet cho chinh minh).
//
// Kem hai chot cu the chua tung co: chuyen vien chi dung duoc ho so giao cho CHINH
// MINH, va chi vao "dang xu ly" theo hai nga (nhan viec, tiep tuc sau phoi hop).
import {
  assertCanSaveDocument,
  AuthorizationError,
  loiChuyenTrangThai,
} from "../../services/api/src/authorization.js";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

const TP = { role: "tp", name: "Trưởng A", dept: "Phòng CNTT" };
const CV_B = { role: "cv", name: "Chuyên viên B", dept: "Phòng CNTT" };
const CV_C = { role: "cv", name: "Chuyên viên C", dept: "Phòng CNTT" };
const LD = { role: "ld", name: "Lãnh đạo D", dept: "Ban Giám đốc" };

/** Hang database toi thieu cho mot cong van den dang o phong CNTT. */
const hang = (current_status, assigned_staff_name = null) => ({
  current_status, assigned_staff_name, assigned_dept_name: "Phòng CNTT",
  book_entry_no: "12", dept_book_entry_no: "3", digital_signature: null,
});
const buoc = (status, note) => ({ status, actor: "x", timestamp: "06/09/2026 09:00", note });

/** Tra ve null neu duoc phep, hoac cau loi. */
const thu = (user, existing, incoming) => {
  try {
    assertCanSaveDocument(user, "INBOUND", existing, incoming);
    return null;
  } catch (e) {
    if (e instanceof AuthorizationError) return e.message;
    throw e;
  }
};

// ---- #10: giao -> DA_GIAO, chuyen vien NHAN -> DANG_XU_LY ----
check("TP phan cong: CHO_PHAN_CONG -> DA_GIAO",
  thu(TP, hang("CHO_PHAN_CONG"), { current_status: "DA_GIAO", assignedStaff: CV_B.name, deadline: "20/09/2026" }) === null);
check("CV duoc giao bam Nhan: DA_GIAO -> DANG_XU_LY",
  thu(CV_B, hang("DA_GIAO", CV_B.name), { current_status: "DANG_XU_LY" }) === null);
const nguoiKhac = thu(CV_C, hang("DA_GIAO", CV_B.name), { current_status: "DANG_XU_LY" });
check("CV KHAC cung phong khong nhan duoc viec cua nguoi khac", typeof nguoiKhac === "string", String(nguoiKhac));
check("...cau loi noi ro ho so giao cho ai", /Chuyên viên B/.test(nguoiKhac || ""), String(nguoiKhac));
const nhayCoc = thu(CV_B, hang("CHO_PHAN_CONG"), { current_status: "DANG_XU_LY" });
check("CV khong tu nhay vao DANG_XU_LY khi chua duoc giao", typeof nhayCoc === "string", String(nhayCoc));
check("CV gui ket qua: DANG_XU_LY -> CHO_DUYET_KET_QUA (nhu cu)",
  thu(CV_B, hang("DANG_XU_LY", CV_B.name), { current_status: "CHO_DUYET_KET_QUA", specialistResult: "xong" }) === null);

// ---- #8: cho phoi hop, bat buoc ly do ----
check("CV chuyen Cho phoi hop: DANG_XU_LY -> CHO_PHOI_HOP",
  thu(CV_B, hang("DANG_XU_LY", CV_B.name), { current_status: "CHO_PHOI_HOP" }) === null);
check("CV tiep tuc sau phoi hop: CHO_PHOI_HOP -> DANG_XU_LY",
  thu(CV_B, hang("CHO_PHOI_HOP", CV_B.name), { current_status: "DANG_XU_LY" }) === null);
check("TP cung dua ho so ve DANG_XU_LY duoc tu CHO_PHOI_HOP",
  thu(TP, hang("CHO_PHOI_HOP", CV_B.name), { current_status: "DANG_XU_LY" }) === null);
const thieuLyDo = loiChuyenTrangThai(
  { current_status: "CHO_PHOI_HOP", workflow: [buoc("DANG_XU_LY", "x"), buoc("CHO_PHOI_HOP", "   ")] },
  hang("DANG_XU_LY", CV_B.name));
check("Cho phoi hop KHONG co ly do -> bi chan", typeof thieuLyDo === "string", String(thieuLyDo));
check("Cho phoi hop co ly do -> qua",
  loiChuyenTrangThai(
    { current_status: "CHO_PHOI_HOP", workflow: [buoc("CHO_PHOI_HOP", "Chờ Sở Tài chính trả lời")] },
    hang("DANG_XU_LY", CV_B.name)) === null);
check("Luu lai ho so DANG o CHO_PHOI_HOP khong bi doi ly do lan nua",
  loiChuyenTrangThai({ current_status: "CHO_PHOI_HOP", workflow: [] }, hang("CHO_PHOI_HOP", CV_B.name)) === null);
check("Trang thai khac khong bi kiem ly do",
  loiChuyenTrangThai({ current_status: "DANG_XU_LY", workflow: [] }, hang("DA_GIAO", CV_B.name)) === null);

// ---- #5: truong phong tu xu ly ----
check("TP tu nhan: CHO_PHAN_CONG -> DANG_XU_LY voi assignedStaff la chinh minh",
  thu(TP, hang("CHO_PHAN_CONG"), { current_status: "DANG_XU_LY", assignedStaff: TP.name, deadline: "20/09/2026" }) === null);
check("TP tu xu ly ghi duoc ket qua va trinh thang Lanh dao",
  thu(TP, hang("DANG_XU_LY", TP.name), { current_status: "CHO_DUYET_LD", specialistResult: "Đã xử lý" }) === null);
const trinhHo = thu(TP, hang("DANG_XU_LY", CV_B.name), { current_status: "CHO_DUYET_LD" });
check("TP KHONG trinh thang Lanh dao viec chuyen vien dang lam do", typeof trinhHo === "string", String(trinhHo));
check("TP van duyet ket qua chuyen vien va trinh Lanh dao (duong cu)",
  thu(TP, hang("CHO_DUYET_KET_QUA", CV_B.name), { current_status: "CHO_DUYET_LD" }) === null);
check("Lanh dao tra lai: CHO_DUYET_LD -> DANG_XU_LY",
  thu(LD, hang("CHO_DUYET_LD", TP.name), { current_status: "DANG_XU_LY" }) === null);

// ---- Vai tro khac khong dung duoc trang thai moi ----
check("VTPB khong giao viec duoc (DA_GIAO chi cua tp)",
  typeof thu({ role: "vtpb", name: "V", dept: "Phòng CNTT" }, hang("CHO_PHAN_CONG"), { current_status: "DA_GIAO" }) === "string");
check("Lanh dao khong chuyen Cho phoi hop",
  typeof thu(LD, hang("DANG_XU_LY", CV_B.name), { current_status: "CHO_PHOI_HOP" }) === "string");

const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA LUONG GIAO NHAN TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
