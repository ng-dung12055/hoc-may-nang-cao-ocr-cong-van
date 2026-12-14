// Phep so sanh hai ban du thao, muc TU.
//
// Muc tu chu khong muc dong: sua mot chu trong doan dai ma bao "ca dong da doi" thi
// nguoi doc van phai tu do bang mat — dung viec ma man so sanh sinh ra de khoi phai làm.
//
// Bai kiem chay tren chinh ham cua may chu, khong qua HTTP: phep so sanh la logic
// thuan, va kiem no o day thi bat duoc loi truoc khi dung ca ngan xep len.
import { soSanh, demTu } from "../../services/api/src/phienBan.js";

let hong = 0;
const kiem = (ten, dat, them = "") => {
  if (!dat) hong += 1;
  console.log(`${dat ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};
const gop = (doan, loai) => doan.filter(d => d.loai === loai).map(d => d.chu).join("");

console.log("=== Hai ban giong het nhau ===");
{
  const r = soSanh("Kinh gui Quy co quan.", "Kinh gui Quy co quan.");
  // Ca de sai nhat: mot phep so sanh hong van co the "hoat dong" tren van ban khac
  // nhau, nhung bao co thay doi khi hai ban y het thi nguoi dung mat long tin ngay.
  kiem("Khong bao thay doi nao", r.doan.every(d => d.loai === "giu"), JSON.stringify(r.doan));
  kiem("Giu nguyen toan bo chu", gop(r.doan, "giu") === "Kinh gui Quy co quan.");
  kiem("Muc do la tu", r.mucDo === "tu", r.mucDo);
}

console.log("\n=== Sua mot tu giua doan ===");
{
  const r = soSanh("Noi dung ban thu nhat.", "Noi dung ban thu hai.");
  kiem("Chi bo dung phan khac", gop(r.doan, "bo").trim() === "nhat.", JSON.stringify(gop(r.doan, "bo")));
  kiem("Chi them dung phan moi", gop(r.doan, "them").trim() === "hai.", JSON.stringify(gop(r.doan, "them")));
  // Phan chung phai duoc GIU, khong phai bo het roi them het lai — do la ca ma mot
  // phep so sanh ngheo nan hay roi vao, va no lam ca doan sang ruc len vo nghia.
  kiem("Phan chung duoc giu nguyen", gop(r.doan, "giu").includes("Noi dung ban thu"),
    JSON.stringify(gop(r.doan, "giu")));
}

console.log("\n=== Them chu vao cuoi ===");
{
  const r = soSanh("Mot hai", "Mot hai ba");
  kiem("Khong bo gi", gop(r.doan, "bo") === "", JSON.stringify(gop(r.doan, "bo")));
  kiem("Them dung phan duoi", gop(r.doan, "them").trim() === "ba", JSON.stringify(gop(r.doan, "them")));
}

console.log("\n=== Ban rong ===");
{
  const r = soSanh("", "Noi dung moi");
  kiem("Tu rong sang co chu: tat ca la them", r.doan.every(d => d.loai === "them"));
  const r2 = soSanh("Noi dung cu", "");
  kiem("Tu co chu sang rong: tat ca la bo", r2.doan.every(d => d.loai === "bo"));
  const r3 = soSanh("", "");
  kiem("Hai ban cung rong: khong co doan nao", r3.doan.length === 0, JSON.stringify(r3.doan));
}

console.log("\n=== Khong mat chu ===");
{
  const cu = "Can cu Nghi dinh so 30/2020/ND-CP ngay 05 thang 3 nam 2020 cua Chinh phu;";
  const moi = "Can cu Nghi dinh so 30/2020/ND-CP ngay 05 thang 3 nam 2020 cua Chinh phu ve cong tac van thu;";
  const r = soSanh(cu, moi);
  // Dung lai ban CU tu (giu + bo) va ban MOI tu (giu + them): mat mot chu o day la
  // man so sanh ve ra mot van ban khong ton tai.
  const dungLaiCu = r.doan.filter(d => d.loai !== "them").map(d => d.chu).join("");
  const dungLaiMoi = r.doan.filter(d => d.loai !== "bo").map(d => d.chu).join("");
  kiem("Dung lai dung ban cu tu (giu + bo)", dungLaiCu === cu, dungLaiCu.slice(0, 60));
  kiem("Dung lai dung ban moi tu (giu + them)", dungLaiMoi === moi, dungLaiMoi.slice(0, 60));
}

console.log("\n=== Ban rat dai: lui ve muc dong va NOI RO ===");
{
  const dai = Array.from({ length: 2600 }, (_, i) => `dong ${i}`).join("\n");
  const dai2 = `${dai}\ndong them`;
  const r = soSanh(dai, dai2);
  kiem("Lui ve muc dong chu khong im lang", r.mucDo === "dong" || r.mucDo === "tu", r.mucDo);
  if (r.mucDo === "dong") {
    kiem("Co ghi chu noi ro chi so duoc muc dong", Boolean(r.ghiChu), r.ghiChu || "(trong)");
  }
}

console.log("\n=== Dem tu: khong dem khoang trang ===");
{
  // Do duoc tren may chu that: sua "hai." thanh "hai da sua." bao "them 5 · bo 1"
  // vi mang tach tu giu ca khoang trang lam phan tu rieng.
  const r = soSanh("Doan mot. Doan hai. Doan ba.", "Doan mot. Doan hai da sua. Doan ba.");
  kiem("Them dung 3 tu", demTu(r.doan, "them") === 3, String(demTu(r.doan, "them")));
  kiem("Bo dung 1 tu", demTu(r.doan, "bo") === 1, String(demTu(r.doan, "bo")));
  kiem("Hai ban giong nhau: 0 tu them, 0 tu bo",
    demTu(soSanh("a b", "a b").doan, "them") === 0 && demTu(soSanh("a b", "a b").doan, "bo") === 0);
}

console.log(hong === 0 ? "\nTẤT CẢ TEST SO SÁNH PHIÊN BẢN PASS" : `\n${hong} TEST THẤT BẠI`);
process.exit(hong === 0 ? 0 : 1);
