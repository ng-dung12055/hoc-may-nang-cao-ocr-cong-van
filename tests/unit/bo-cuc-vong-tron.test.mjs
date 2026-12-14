// Sua tren bo cuc roi luu ve van ban phang: dung nguoc phai doc lai ra DUNG bo cuc do.
//
// List bug P2 #4: o sua chu OCR la mot textarea phang, mat het hinh dang cong van.
// Nay sua ngay tren bo cuc; luc luu, layoutThanhVanBan dung lai van ban phang de
// contentText van la nguon su that (moi noi khac doc contentText, khong doc bo cuc).
// Nen dieu kien song con: parse(serialize(L)) == L. Bai kiem nay do dung dieu do
// tren van ban OCR that va tren mot bo cuc gui nhieu noi.
import { layoutThanhVanBan, parseCongVanLayout } from "../.build/congVanLayout.mjs";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};
const giong = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- 1. Van ban OCR that (UBCKNN, anh chup dien thoai, hai cot bi gop dong) ----
const UBCK = [
  "BỘ TÀI CHÍNH CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM",
  "ỦY BAN CHỨNG KHOÁN NHÀ NƯỚC Độc lập - Tự do - Hạnh phúc",
  "Số: 2653/UBCK-QLCB Hà Nội, ngày 12 tháng 5 năm 2017",
  "V/v tài liệu báo cáo phát hành cổ phiếu để",
  "tăng vốn cổ phần từ nguồn vốn chủ sở hữu",
  "của CTCP Kỹ Nghệ Lạnh",
  "Kính gửi: Công ty cổ phần Kỹ Nghệ Lạnh",
  "Ủy ban chứng khoán Nhà nước (UBCKNN) đã nhận được Tài liệu báo",
  "cáo phát hành cổ phiếu để tăng vốn cổ phần từ nguồn vốn chủ sở hữu theo nội.",
  "UBCKNN thông báo để Công ty được biết và thực hiện.k",
  "Nơi nhận: ph - Như trên; TL. CHỦ TỊCH",
  "- HSX; VỤ TRƯỞNG VỤ QUẢN LÝ CHÀO BÁN CHỨNG KHOÁN",
  "- VSD;",
  "- Lưu: VT, QLCB, (05b). TAI CA",
  "Trương Lê Quốc Công",
].join("\n");
const L1 = parseCongVanLayout(UBCK);
check("Doc duoc bo cuc tu van ban OCR that", Boolean(L1));
const chu2 = layoutThanhVanBan(L1);
const L2 = parseCongVanLayout(chu2);
check("Dung nguoc roi doc lai -> van ra bo cuc", Boolean(L2));
for (const truong of ["coQuanChuQuan", "coQuanBanHanh", "quocHieu", "tieuNgu", "soKyHieu", "diaDanhNgayThang", "trichYeu", "kinhGui", "noiDung", "noiNhan", "khoiKy"]) {
  check(`Vong tron giu nguyen: ${truong}`, giong(L1?.[truong], L2?.[truong]),
    giong(L1?.[truong], L2?.[truong]) ? "" : `${JSON.stringify(L1?.[truong])} -> ${JSON.stringify(L2?.[truong])}`);
}
check("Dung nguoc lan hai giong lan mot (on dinh)", layoutThanhVanBan(L2) === chu2);

// ---- 2. Sua mot chu tren bo cuc roi dung nguoc: chu moi nam dung cho ----
const L1sua = { ...L1, noiDung: L1.noiDung.map((d, i) => (i === 0 ? d.replace("theo nội.", "theo nội dung sau.") : d)) };
const L3 = parseCongVanLayout(layoutThanhVanBan(L1sua));
check("Chu da sua o than bai giu nguyen sau khi luu", /theo nội dung sau\./.test(L3?.noiDung?.[0] || ""), L3?.noiDung?.[0]);
check("Cac phan khac khong doi theo", giong(L3?.khoiKy, L1.khoiKy) && giong(L3?.soKyHieu, L1.soKyHieu));

// ---- 3. Gui nhieu noi: nhan rieng mot dong, moi noi nhan mot dong ----
const nhieuNoi = {
  coQuanChuQuan: "UBND TỈNH QUẢNG NINH",
  coQuanBanHanh: "SỞ GIAO THÔNG VẬN TẢI",
  quocHieu: "CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM",
  tieuNgu: "Độc lập - Tự do - Hạnh phúc",
  soKyHieu: "Số: 12/SGTVT-VP",
  diaDanhNgayThang: "Quảng Ninh, ngày 1 tháng 9 năm 2026",
  trichYeu: ["V/v phối hợp kiểm tra"],
  kinhGui: ["Kính gửi:", "- UBND huyện Vân Đồn;", "- UBND thành phố Cẩm Phả."],
  noiDung: ["Căn cứ kế hoạch kiểm tra năm 2026.", "Sở đề nghị các đơn vị phối hợp cử cán bộ tham gia."],
  noiNhan: ["Nơi nhận:", "- Như trên;", "- Lưu: VT."],
  khoiKy: ["KT. GIÁM ĐỐC", "PHÓ GIÁM ĐỐC", "Nguyễn Văn An"],
};
const chuNhieuNoi = layoutThanhVanBan(nhieuNoi);
const L4 = parseCongVanLayout(chuNhieuNoi);
check("Gui nhieu noi: nhan + tung noi nhan doc lai dung", giong(L4?.kinhGui, nhieuNoi.kinhGui), JSON.stringify(L4?.kinhGui));
check("Than bai hai doan van giu hai doan", giong(L4?.noiDung, nhieuNoi.noiDung), JSON.stringify(L4?.noiDung));
check("Khoi ky ba dong: quyen han, chuc vu, ho ten", giong(L4?.khoiKy, nhieuNoi.khoiKy), JSON.stringify(L4?.khoiKy));
check("Noi nhan ba muc", giong(L4?.noiNhan, nhieuNoi.noiNhan), JSON.stringify(L4?.noiNhan));
check("Hai co quan o cot trai", L4?.coQuanChuQuan === nhieuNoi.coQuanChuQuan && L4?.coQuanBanHanh === nhieuNoi.coQuanBanHanh,
  `${L4?.coQuanChuQuan} / ${L4?.coQuanBanHanh}`);

// ---- 4. "Kinh gui: X" mot dong roi than bai bat dau bang gach dau dong: KHONG nuot than bai ----
const motNoi = parseCongVanLayout([
  "SỞ GIAO THÔNG VẬN TẢI CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM",
  "Số: 5/SGTVT-VP Quảng Ninh, ngày 1 tháng 9 năm 2026",
  "V/v thử",
  "Kính gửi: UBND tỉnh Quảng Ninh",
  "- Căn cứ Luật Giao thông đường bộ;",
  "- Căn cứ kế hoạch năm 2026.",
  "Sở kính đề nghị UBND tỉnh xem xét.",
  "Nơi nhận:",
  "- Như trên;",
  "GIÁM ĐỐC",
  "Trần Văn Ba",
].join("\n"));
check("Gui mot noi viet lien nhan: gach dau dong sau do la THAN BAI", motNoi?.kinhGui?.length === 1 && motNoi?.noiDung?.length === 3,
  `${JSON.stringify(motNoi?.kinhGui)} / ${motNoi?.noiDung?.length} đoạn`);

const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA BO CUC VONG TRON TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
