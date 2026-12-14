// Phan loai ten loai van ban tu SO HIEU, theo Nghi dinh 30/2020/ND-CP Phu luc I.
//
// Cach cu chi tim mot DONG TIEU DE nhu "QUYET DINH" o dau van ban. Cach ay hut dung
// loai pho bien nhat: cong van hanh chinh KHONG co dong tieu de ten loai nao ca —
// theo the thuc, cho do bo trong va thay bang dong "V/v ...". Nen moi cong van den
// deu roi vao "khong nhan ra loai", va van thu phai tu chon lai o moi ho so.
//
// So hieu that lay tu database cua he thong, khong phai chuoi bia ra.
import { phanLoaiTuSoHieu, phanLoaiVanBan } from "../.build/phanLoaiVanBan.mjs";

let hong = 0;
const kiem = (ten, dat, them = "") => {
  if (!dat) hong += 1;
  console.log(`${dat ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

console.log("=== So hieu THAT trong database ===");
{
  // Ba so hieu dau la cong van (khong mang ma loai), cai cuoi la quyet dinh.
  const ca = [
    ["123/UBND-VP", "Công văn"],
    ["77/STTTT-CĐS", "Công văn"],
    ["94/STC-HCSN", "Công văn"],
    ["61/SNV-CCHC", "Công văn"],
    ["212/QĐ-UBND", "Quyết định"],
  ];
  for (const [so, mong] of ca) {
    const r = phanLoaiTuSoHieu(so);
    kiem(`${so} -> ${mong}`, r.loai === mong, `${r.loai} · ${r.canCu.slice(0, 60)}`);
  }
}

console.log("\n=== Cac ma loai khac ===");
{
  for (const [so, mong] of [
    ["45/TTr-SNV", "Tờ trình"],
    ["09/BC-UBND", "Báo cáo"],
    ["112/TB-VPCP", "Thông báo"],
    // Van ban quy pham phap luat co NAM chen giua: <so>/<nam>/<ma loai>-<co quan>
    ["30/2020/NĐ-CP", "Nghị định"],
    ["10/2022/TT-BNV", "Thông tư"],
    ["01/2021/QĐ-UBND", "Quyết định"],
    ["07/KH-STTTT", "Kế hoạch"],
    ["02/GM-UBND", "Giấy mời"],
    ["15/CT-TTg", "Chỉ thị"],
  ]) {
    const r = phanLoaiTuSoHieu(so);
    kiem(`${so} -> ${mong}`, r.loai === mong, r.loai || "(null)");
  }
}

console.log("\n=== OCR doc mat dau van phai nhan ra ===");
{
  // OCR hay tra ve "QD" thay vi "QĐ", "TTr" thanh "TTR".
  kiem("212/QD-UBND (mat dau) -> Quyết định", phanLoaiTuSoHieu("212/QD-UBND").loai === "Quyết định");
  kiem("45/TTR-SNV (hoa het) -> Tờ trình", phanLoaiTuSoHieu("45/TTR-SNV").loai === "Tờ trình");
  kiem("Co tien to 'Số:' van doc duoc", phanLoaiTuSoHieu("Số: 212/QĐ-UBND").loai === "Quyết định");
}

console.log("\n=== Khong du can cu thi noi KHONG BIET, khong doan bua ===");
{
  // Day la chieu quan trong nhat. Mot bo phan loai doan bua thi van thu tin theo va
  // ghi sai so — con mot bo noi "khong ro" thi ho tu chon, va so van dung.
  const r1 = phanLoaiTuSoHieu("123456");
  kiem("So hieu khong co dau cheo -> null", r1.loai === null, r1.canCu);
  const r2 = phanLoaiTuSoHieu("12/");
  kiem("Thieu phan sau dau cheo -> null", r2.loai === null, r2.canCu);
  const r3 = phanLoaiTuSoHieu("12/###");
  kiem("Doan rac do OCR -> null, khong goi la cong van", r3.loai === null, r3.canCu);
  kiem("Moi ket qua deu co can cu bang chu", [r1, r2, r3].every(r => r.canCu.length > 10));
}

console.log("\n=== Uu tien so hieu hon dong tieu de ===");
{
  // Dong tieu de de bi trung voi noi dung ben trong: mot cong van co the nhac
  // "...ban hanh kem theo Quyet dinh so...". So hieu co cau truc chat hon.
  const van = "QUYẾT ĐỊNH\nVề việc ban hành quy chế";
  const r = phanLoaiVanBan("77/STTTT-CĐS", van);
  kiem("So hieu la cong van thi khong bi dong tieu de keo sang Quyet dinh",
    r.loai === "Công văn" && r.nguon === "soHieu", `${r.loai} · nguon ${r.nguon}`);

  const r2 = phanLoaiVanBan(undefined, van);
  kiem("Khong co so hieu thi moi dung dong tieu de",
    r2.loai === "Quyết định" && r2.nguon === "tieuDe", `${r2.loai} · nguon ${r2.nguon}`);

  const r3 = phanLoaiVanBan(undefined, "Kinh gửi: Quý cơ quan");
  kiem("Khong co gi thi tra null va noi ro vi sao", r3.loai === null && r3.nguon === "khongRo", r3.canCu);
}

console.log(hong === 0 ? "\nTẤT CẢ TEST PHÂN LOẠI VĂN BẢN PASS" : `\n${hong} TEST THẤT BẠI`);
process.exit(hong === 0 ? 0 : 1);
