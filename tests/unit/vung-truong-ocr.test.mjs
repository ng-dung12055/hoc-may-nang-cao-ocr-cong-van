// Anh xa tung truong metadata sang VUNG TREN ANH.
//
// Van thu nhin o "So hieu: 212/QD-UBND" thi khong biet may lay con so ay o dau tren
// trang. Muon kiem phai tu do bang mat giua anh goc va o nhap — dung viec may nen lam ho.
//
// NGUYEN TAC: tha KHONG chi con hon chi nham. Mot khung ve sai cho khien van thu doi
// chieu nham dong roi xac nhan mot gia tri sai — te hon han viec khong co khung nao
// va ho tu do. Nen phan lon bai kiem duoi day la ve chieu "khong chac thi tra null".
import { timVungChoTruong, khungCss } from "../.build/vungTruongOcr.mjs";

let hong = 0;
const kiem = (ten, dat, them = "") => {
  if (!dat) hong += 1;
  console.log(`${dat ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

/** Bố cục giống thật: khối thể thức đầu văn bản, mỗi khối vài dòng có khung bao. */
const boCuc = {
  schema: 1, pageWidth: 1200, pageHeight: 1700, lineHeight: 30, skewDegrees: 0,
  complete: true, reason: "",
  blocks: [
    {
      role: "coQuanBanHanh", column: "trai", bbox: [0.05, 0.04, 0.45, 0.08], conf: 0.97,
      text: "UỶ BAN NHÂN DÂN TỈNH X",
      lines: [{ text: "UỶ BAN NHÂN DÂN TỈNH X", conf: 0.97, bbox: [0.05, 0.04, 0.45, 0.08] }],
    },
    {
      role: "soKyHieu", column: "trai", bbox: [0.05, 0.12, 0.35, 0.15], conf: 0.95,
      text: "Số: 212/QĐ-UBND",
      lines: [{ text: "Số: 212/QĐ-UBND", conf: 0.95, bbox: [0.05, 0.12, 0.35, 0.15] }],
    },
    {
      role: "diaDanhNgayThang", column: "phai", bbox: [0.55, 0.12, 0.95, 0.15], conf: 0.93,
      text: "X, ngày 05 tháng 8 năm 2026",
      lines: [{ text: "X, ngày 05 tháng 8 năm 2026", conf: 0.93, bbox: [0.55, 0.12, 0.95, 0.15] }],
    },
    {
      role: "trichYeu", column: "toanTrang", bbox: [0.15, 0.2, 0.85, 0.25], conf: 0.91,
      text: "V/v triển khai công tác văn thư lưu trữ năm 2026",
      lines: [{ text: "V/v triển khai công tác văn thư lưu trữ năm 2026", conf: 0.91, bbox: [0.15, 0.2, 0.85, 0.25] }],
    },
    {
      // Noi dung cung nhac lai so hieu — day la cho de khop nham nhat
      role: "noiDung", column: "toanTrang", bbox: [0.05, 0.3, 0.95, 0.7], conf: 0.9,
      text: "Căn cứ Quyết định số 212/QĐ-UBND ngày 05 tháng 8 năm 2026 của Uỷ ban nhân dân tỉnh X về việc ...",
      lines: [{
        text: "Căn cứ Quyết định số 212/QĐ-UBND ngày 05 tháng 8 năm 2026 của Uỷ ban nhân dân tỉnh X về việc ...",
        conf: 0.9, bbox: [0.05, 0.3, 0.95, 0.34],
      }],
    },
  ],
};

console.log("=== Tim dung vung cho tung truong ===");
{
  const v = timVungChoTruong({
    docNo: "212/QĐ-UBND",
    issueDate: "05/08/2026",
    subject: "V/v triển khai công tác văn thư lưu trữ năm 2026",
    from: "UỶ BAN NHÂN DÂN TỈNH X",
  }, boCuc);

  kiem("Tim duoc vung cho so hieu", Boolean(v.docNo), v.docNo?.dong || "(khong co)");
  // Day la khang dinh quan trong nhat cua bo nay: so hieu xuat hien o CA hai cho —
  // khoi soKyHieu va giua noi dung ("Can cu Quyet dinh so 212/QD-UBND..."). Chi dung
  // cho thu hai la van thu doi chieu nham dong.
  kiem("So hieu tro ve khoi SO KY HIEU, khong phai dong trong noi dung",
    v.docNo?.vaiTro === "soKyHieu", `${v.docNo?.vaiTro} · ${v.docNo?.dong?.slice(0, 40)}`);
  kiem("Khung so hieu dung toa do khoi soKyHieu",
    JSON.stringify(v.docNo?.bbox) === JSON.stringify([0.05, 0.12, 0.35, 0.15]),
    JSON.stringify(v.docNo?.bbox));

  kiem("Tim duoc vung cho trich yeu", v.subject?.vaiTro === "trichYeu", v.subject?.vaiTro || "");
  kiem("Tim duoc vung cho co quan ban hanh", v.from?.vaiTro === "coQuanBanHanh", v.from?.vaiTro || "");
}

console.log("\n=== Khong chac thi KHONG chi ===");
{
  const v = timVungChoTruong({
    docNo: "999/KHONG-CO-THAT",
    subject: "Một trích yếu không hề có trên trang này",
  }, boCuc);
  // Ve mot khung mac dinh o dau do con te hon khong ve gi: van thu tuong may da chi
  // dung cho va xac nhan theo.
  kiem("Gia tri khong co tren trang -> khong co trong ket qua", !v.docNo && !v.subject,
    JSON.stringify(Object.keys(v)));

  kiem("Truong rong -> bo qua", Object.keys(timVungChoTruong({ docNo: "", subject: "   " }, boCuc)).length === 0);
  kiem("Gia tri qua ngan -> bo qua (de khop bua)",
    Object.keys(timVungChoTruong({ docNo: "12" }, boCuc)).length === 0);
  kiem("Khong co bo cuc -> tra ve rong, khong no",
    Object.keys(timVungChoTruong({ docNo: "212/QĐ-UBND" }, undefined)).length === 0);
  kiem("Bo cuc rong khoi -> tra ve rong",
    Object.keys(timVungChoTruong({ docNo: "212/QĐ-UBND" }, { ...boCuc, blocks: [] })).length === 0);
}

console.log("\n=== OCR doc mat dau van khop duoc ===");
{
  // Bo tach truong chuan hoa so hieu, nen gia tri trong o co the co dau day du trong
  // khi dong tren anh bi OCR doc mat dau — va nguoc lai.
  const v = timVungChoTruong({ docNo: "212/QD-UBND" }, boCuc);
  kiem("Gia tri mat dau van tim duoc dong co dau", Boolean(v.docNo), v.docNo?.dong || "(khong co)");

  const boCucMatDau = {
    ...boCuc,
    blocks: boCuc.blocks.map(b => (b.role === "soKyHieu"
      ? { ...b, lines: [{ ...b.lines[0], text: "So: 212/QD-UBND" }] }
      : b)),
  };
  const v2 = timVungChoTruong({ docNo: "212/QĐ-UBND" }, boCucMatDau);
  kiem("Dong mat dau van khop gia tri co dau", Boolean(v2.docNo), v2.docNo?.dong || "(khong co)");
}

console.log("\n=== Khung CSS phu dung ty le ===");
{
  const css = khungCss([0.05, 0.12, 0.35, 0.15]);
  kiem("Doi sang phan tram dung", css.left === "5%" && css.top === "12%",
    `${css.left} ${css.top} ${css.width} ${css.height}`);
  // Rong = x1 - x0, khong phai x1. Nham cho nay thi khung phu ra ngoai trang.
  kiem("Chieu rong la hieu hai canh, khong phai canh phai",
    css.width === "30%", css.width);
  kiem("Chieu cao la hieu hai canh",
    Math.abs(parseFloat(css.height) - 3) < 0.001, css.height);
  const am = khungCss([0.5, 0.5, 0.4, 0.4]);
  kiem("Khung nguoc -> kep ve 0, khong ra so am", am.width === "0%" && am.height === "0%",
    `${am.width} ${am.height}`);
}

console.log(hong === 0 ? "\nTẤT CẢ TEST VÙNG TRƯỜNG OCR PASS" : `\n${hong} TEST THẤT BẠI`);
process.exit(hong === 0 ? 0 : 1);
