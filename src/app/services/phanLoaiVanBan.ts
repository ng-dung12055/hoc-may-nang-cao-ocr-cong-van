// Phân loại tên loại văn bản từ SỐ HIỆU, theo Nghị định 30/2020/NĐ-CP Phụ lục I.
//
// Trước đây hệ thống chỉ đoán loại bằng cách tìm một DÒNG TIÊU ĐỀ như "QUYẾT ĐỊNH"
// hay "THÔNG BÁO" ở đầu văn bản. Cách ấy hụt đúng loại phổ biến nhất: công văn hành
// chính KHÔNG có dòng tiêu đề tên loại nào cả — theo thể thức, chỗ đó bỏ trống và
// thay bằng dòng "V/v ...". Nên mọi công văn đến đều rơi vào "không nhận ra loại",
// và văn thư phải tự chọn lại từ đầu ở mọi hồ sơ.
//
// Dấu hiệu chắc chắn hơn nhiều nằm ở chính SỐ HIỆU. Nghị định 30 quy định:
//
//   Công văn      Số: 123/STTTT-CĐS      <số>/<cơ quan ban hành>-<đơn vị soạn>
//   Loại khác     Số: 212/QĐ-UBND        <số>/<MÃ LOẠI>-<cơ quan ban hành>
//
// Tức là: đoạn ngay sau dấu gạch chéo là MÃ LOẠI nếu nó nằm trong bảng viết tắt,
// còn không thì văn bản ấy là công văn. Đối chiếu trên số hiệu thật trong database:
// 212/QĐ-UBND → Quyết định; 123/UBND-VP, 77/STTTT-CĐS, 94/STC-HCSN → công văn.
//
// KHÔNG suy từ mã loại sang "cơ quan ban hành" và ngược lại: hai vị trí ấy hoán đổi
// nhau giữa hai kiểu số hiệu, đoán nhầm là gán sai cả loại lẫn nơi gửi.

/** Bảng viết tắt tên loại văn bản — Nghị định 30/2020/NĐ-CP, Phụ lục I, Bảng chữ viết tắt. */
export const MA_LOAI: Record<string, string> = {
  NQ: "Nghị quyết",
  QD: "Quyết định",
  CT: "Chỉ thị",
  QC: "Quy chế",
  QyD: "Quy định",
  TB: "Thông báo",
  TT: "Thông tư",
  HD: "Hướng dẫn",
  CTr: "Chương trình",
  KH: "Kế hoạch",
  PA: "Phương án",
  DA: "Đề án",
  DAn: "Dự án",
  BC: "Báo cáo",
  BB: "Biên bản",
  TTr: "Tờ trình",
  HDo: "Hợp đồng",
  CV: "Công văn",
  CD: "Công điện",
  GM: "Giấy mời",
  GUQ: "Giấy uỷ quyền",
  GBN: "Giấy biên nhận",
  GGT: "Giấy giới thiệu",
  GNP: "Giấy nghỉ phép",
  PC: "Phiếu chuyển",
  PG: "Phiếu gửi",
  PB: "Phiếu báo",
  ND: "Nghị định",
  L: "Luật",
};

/** Bỏ dấu để so khớp: OCR hay đọc "QĐ" thành "QD", "TTr" thành "TTR". */
function boDau(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d");
}

/**
 * Bảng tra không dấu, chữ hoa. Dựng một lần.
 *
 * Có va chạm cần xử lý tay: "QD" là viết tắt của cả "Quyết định" (QĐ) lẫn "Quy định"
 * (QyĐ) sau khi bỏ dấu. Quyết định phổ biến hơn hẳn trong công văn hành chính nên ưu
 * tiên nó, và ghi rõ đây là một lựa chọn chứ không phải suy luận.
 */
const TRA_KHONG_DAU: Record<string, string> = (() => {
  const b: Record<string, string> = {};
  for (const [ma, ten] of Object.entries(MA_LOAI)) {
    const k = boDau(ma).toUpperCase();
    if (!(k in b)) b[k] = ten;
  }
  b.QD = "Quyết định";
  b.DA = "Đề án";
  return b;
})();

export interface KetQuaPhanLoai {
  /** Tên loại đọc được, hoặc null nếu không đủ căn cứ. */
  loai: string | null;
  /** Vì sao lại kết luận như vậy — hiện ra giao diện, không giấu trong mã. */
  canCu: string;
  /** soHieu | tieuDe | khongRo — để giao diện biết nên tin tới đâu. */
  nguon: "soHieu" | "tieuDe" | "khongRo";
}

const TIEU_DE: [RegExp, string][] = [
  [/^\s*NGH[ỊI] QUY[ẾE]T\b/im, "Nghị quyết"],
  [/^\s*QUY[ẾE]T [ĐD][ỊI]NH\b/im, "Quyết định"],
  [/^\s*CH[ỈI] TH[ỊI]\b/im, "Chỉ thị"],
  [/^\s*TH[ÔO]NG B[ÁA]O\b/im, "Thông báo"],
  [/^\s*TH[ÔO]NG T[ƯU]\b/im, "Thông tư"],
  [/^\s*B[ÁA]O C[ÁA]O\b/im, "Báo cáo"],
  [/^\s*K[ẾE] HO[ẠA]CH\b/im, "Kế hoạch"],
  [/^\s*T[ỜO] TR[ÌI]NH\b/im, "Tờ trình"],
  [/^\s*GI[ẤA]Y M[ỜO]I\b/im, "Giấy mời"],
  [/^\s*BI[ÊE]N B[ẢA]N\b/im, "Biên bản"],
  [/^\s*H[ƯU][ỚO]NG D[ẪA]N\b/im, "Hướng dẫn"],
  [/^\s*C[ÔO]NG [ĐD]I[ỆE]N\b/im, "Công điện"],
];

/**
 * Phân loại từ số hiệu.
 *
 * `soHieu` là chuỗi kiểu "123/STTTT-CĐS" hoặc "Số: 212/QĐ-UBND".
 */
export function phanLoaiTuSoHieu(soHieu: string): KetQuaPhanLoai {
  const sach = (soHieu || "").replace(/^\s*S[ốô]\s*:?\s*/i, "").trim();
  const cheo = sach.indexOf("/");
  if (cheo < 0) return { loai: null, canCu: "Số hiệu không có dấu gạch chéo", nguon: "khongRo" };

  // Đoạn sau dấu chéo, cắt tới dấu gạch ngang đầu tiên.
  //
  // Văn bản quy phạm pháp luật có thêm NĂM chen vào giữa: 30/2020/NĐ-CP. Bỏ qua
  // đoạn năm ấy, nếu không thì mã loại nằm ở đoạn thứ ba và phép tra trượt hết —
  // đúng ca đã hụt: 30/2020/NĐ-CP không nhận ra là Nghị định.
  let sauCheo = sach.slice(cheo + 1).trim();
  const namODau = /^(\d{4})\//.exec(sauCheo);
  if (namODau) sauCheo = sauCheo.slice(namODau[0].length).trim();
  const doan = sauCheo.split(/[-–—]/)[0].trim();
  if (!doan) return { loai: null, canCu: "Số hiệu thiếu phần sau dấu gạch chéo", nguon: "khongRo" };

  const key = boDau(doan).toUpperCase();
  const ten = TRA_KHONG_DAU[key];
  if (ten) {
    return { loai: ten, canCu: `Mã loại "${doan}" trong số hiệu ${sach}`, nguon: "soHieu" };
  }
  // Không khớp mã loại nào: theo thể thức thì đây là công văn, và đoạn ấy là tên
  // viết tắt cơ quan ban hành.
  //
  // Chỉ kết luận khi đoạn ấy trông đúng là viết tắt cơ quan (chữ cái, có thể kèm số).
  // Một chuỗi rác do OCR đọc hỏng thì không đủ căn cứ để khẳng định điều gì.
  if (/^[A-Za-zÀ-ỹĐđ][A-Za-zÀ-ỹĐđ0-9.]{1,15}$/.test(doan)) {
    return {
      loai: "Công văn",
      canCu: `Số hiệu ${sach} không mang mã loại — theo Nghị định 30 thì "${doan}" là tên `
        + "viết tắt cơ quan ban hành, và văn bản không có tên loại chính là công văn",
      nguon: "soHieu",
    };
  }
  return { loai: null, canCu: `Không nhận ra "${doan}" là mã loại hay tên cơ quan`, nguon: "khongRo" };
}

/**
 * Phân loại một văn bản: ưu tiên số hiệu, sau đó tới dòng tiêu đề.
 *
 * Thứ tự này quan trọng. Dòng tiêu đề dễ bị OCR đọc hỏng và cũng dễ trùng với nội
 * dung bên trong ("...ban hành kèm theo Quyết định số..."), còn số hiệu có cấu trúc
 * chặt nên sai thì thường sai hẳn chứ không sai lệch.
 */
export function phanLoaiVanBan(soHieu: string | undefined, toanVan: string | undefined): KetQuaPhanLoai {
  if (soHieu) {
    const theoSo = phanLoaiTuSoHieu(soHieu);
    if (theoSo.loai) return theoSo;
  }
  const van = toanVan || "";
  for (const [mau, ten] of TIEU_DE) {
    if (mau.test(van)) {
      return { loai: ten, canCu: `Dòng tiêu đề "${ten.toUpperCase()}" ở đầu văn bản`, nguon: "tieuDe" };
    }
  }
  return {
    loai: null,
    canCu: soHieu ? "Số hiệu không cho biết loại, và không thấy dòng tiêu đề tên loại"
      : "Chưa đọc được số hiệu, và không thấy dòng tiêu đề tên loại",
    nguon: "khongRo",
  };
}
