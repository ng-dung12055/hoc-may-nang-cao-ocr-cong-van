// Ho so dich danh ma khong co nguoi nhan la ho so KHONG AI MO DUOC — phai chan o may chu.
//
// LOI THAT (nguoi kiem thu bao): tick "Gui dich danh mot nguoi" nhung khong chon ai,
// van tao duoc cong van binh thuong. Hau qua nang hon mot loi validation: co dich
// danh bat, ten nguoi nhan trong, nen laNguoiNhanDichDanh tra false voi MOI nguoi —
// tep va noi dung bi che voi tat ca, ke ca nguoi le ra phai nhan. Giao dien da chan,
// nhung goi thang API van tao ra duoc, nen chot phai nam o may chu.
//
// Bai kiem nay nhap thang services/api/src/authorization.js (ma may chu that) va doc
// server.js de chac tuyen PUT /documents co goi ham chan.
import { readFileSync } from "node:fs";
import { loiDichDanh, laNguoiNhanDichDanh } from "../../services/api/src/authorization.js";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

// ---- Ham chan ----
check("Khong dich danh -> khong loi", loiDichDanh({ isAddresseeOnly: false }) === null);
check("Khong co truong dich danh -> khong loi", loiDichDanh({}) === null && loiDichDanh(undefined) === null);
check("Dich danh co id nguoi nhan -> khong loi",
  loiDichDanh({ isAddresseeOnly: true, addresseeUserId: "u7" }) === null);
check("Dich danh chi co ten (du lieu cu) -> van chap nhan",
  loiDichDanh({ isAddresseeOnly: true, addresseeName: "Trần Thị B" }) === null);
const loi = loiDichDanh({ isAddresseeOnly: true });
check("Dich danh KHONG co ai -> loi", typeof loi === "string" && loi.length > 0, String(loi));
check("Loi noi ro cach sua (chon nguoi hoac bo danh dau)", /chọn người nhận/i.test(loi) && /bỏ/i.test(loi), loi);
check("Ten rong toan khoang trang cung la khong co ai",
  typeof loiDichDanh({ isAddresseeOnly: true, addresseeName: "   " }) === "string");

// ---- Vi sao phai chan: ho so nhu the thi khong ai mo duoc ----
const hoSoMoCoi = { isAddresseeOnly: true };
check("Ho so dich danh khong nguoi nhan: chinh chuyen vien cung KHONG mo duoc",
  laNguoiNhanDichDanh({ sub: "u7", name: "Trần Thị B" }, hoSoMoCoi) === false);

// ---- Tuyen PUT /documents phai goi ham chan TRUOC khi luu ----
const server = readFileSync("services/api/src/server.js", "utf-8");
const tuyen = server.match(/app\.put\("\/documents\/:direction\/:appId"[\s\S]*?\n\}\);/);
check("Tim thay tuyen PUT /documents/:direction/:appId", Boolean(tuyen));
if (tuyen) {
  const than = tuyen[0];
  const viTriChan = than.indexOf("loiDichDanh(");
  const viTriLuu = than.indexOf("saveDocument(");
  check("Tuyen PUT goi loiDichDanh", viTriChan >= 0);
  check("...va goi TRUOC saveDocument", viTriChan >= 0 && viTriLuu > viTriChan, `${viTriChan} / ${viTriLuu}`);
  check("...tra 400, khong phai 500", /loiDichDanh\([\s\S]{0,200}status\(400\)/.test(than));
}
check("server.js nhap loiDichDanh tu authorization.js",
  /import \{[^}]*loiDichDanh[^}]*\} from "\.\/authorization\.js"/.test(server));

const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA DICH DANH THIEU NGUOI TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
