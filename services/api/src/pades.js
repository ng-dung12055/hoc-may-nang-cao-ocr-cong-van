// Xác minh chữ ký số PAdES nhúng trong PDF công văn ĐẾN.
//
// Khác hẳn phần ký công văn ĐI: ở đó hệ thống tự sinh khoá nên biết trước mọi thứ.
// Ở đây tệp do cơ quan khác gửi tới, chữ ký do phần mềm khác tạo, và câu hỏi phải
// trả lời là: tệp này còn nguyên như lúc ký không, ai ký, ký lúc nào.
//
// PHẠM VI — nói rõ để không ai hiểu nhầm là đã đủ:
//
//   LÀM   toàn vẹn tài liệu: băm lại đúng vùng byte được ký rồi so với mã băm
//         trong chữ ký; chữ ký RSA trên tập thuộc tính đã ký; hiệu lực chứng thư
//         tại thời điểm ký; phát hiện sửa đổi thêm vào sau khi ký.
//   CHƯA  đối chiếu chuỗi tin cậy tới một CA gốc được công nhận, và tra danh sách
//         thu hồi (CRL/OCSP). Chưa có kho CA quốc gia trong hệ thống.
//
// Vì thiếu hai thứ sau, kết luận cao nhất trả về là "chưa xác định được tin cậy"
// chứ KHÔNG BAO GIỜ là "hợp lệ" trơn. Một màn hình báo "Hợp lệ" mà không thật sự
// kiểm chuỗi chứng thư còn nguy hiểm hơn hẳn dòng "chưa xác minh".
import { createHash, createVerify, X509Certificate } from "node:crypto";
import { dungChuoiTinCay, timCaCua } from "./khoCA.js";
import { traThuHoi } from "./ocsp.js";

// ---------------------------------------------------------------- đọc DER
// Chỉ đủ để bóc lớp bọc CMS. Chứng thư X.509 giao cho X509Certificate của Node,
// vốn đã được kiểm nghiệm kỹ hơn bất cứ thứ gì viết tay ở đây.

/** Đọc một khối TLV tại vị trí `i`. Trả về {tag, dau, dai, cuoi, than}. */
function docTLV(buf, i) {
  const tag = buf[i];
  let j = i + 1;
  let dai = buf[j++];
  if (dai & 0x80) {
    const soByte = dai & 0x7f;
    if (soByte === 0 || soByte > 4) throw new Error("độ dài DER không hỗ trợ");
    dai = 0;
    for (let k = 0; k < soByte; k++) dai = dai * 256 + buf[j++];
  }
  const dau = j;
  const cuoi = dau + dai;
  if (cuoi > buf.length) throw new Error("khối DER vượt quá kích thước dữ liệu");
  return { tag, dau, dai, cuoi, than: buf.subarray(dau, cuoi) };
}

/** Duyệt các phần tử con của một khối dựng (SEQUENCE/SET/[n]). */
function* conCua(buf) {
  let i = 0;
  while (i < buf.length) {
    const t = docTLV(buf, i);
    yield t;
    i = t.cuoi;
  }
}

const laDung = tag => (tag & 0x20) !== 0;

/** OID dạng chấm, ví dụ "1.2.840.113549.1.7.2". */
function docOID(than) {
  const phan = [Math.floor(than[0] / 40), than[0] % 40];
  let n = 0;
  for (let i = 1; i < than.length; i++) {
    n = n * 128 + (than[i] & 0x7f);
    if (!(than[i] & 0x80)) { phan.push(n); n = 0; }
  }
  return phan.join(".");
}

/** Tìm khối con đầu tiên khớp `hop(khoi)`, đệ quy vào các khối dựng. */
function timSau(buf, hop, sau = 0) {
  for (const k of conCua(buf)) {
    if (hop(k)) return k;
    if (laDung(k.tag) && sau < 8) {
      try {
        const trong = timSau(k.than, hop, sau + 1);
        if (trong) return trong;
      } catch { /* nhánh không phải DER hợp lệ thì bỏ qua, không làm hỏng cả phép tìm */ }
    }
  }
  return null;
}

const OID_SIGNED_DATA = "1.2.840.113549.1.7.2";
const OID_MESSAGE_DIGEST = "1.2.840.113549.1.9.4";
const OID_SIGNING_TIME = "1.2.840.113549.1.9.5";

const TEN_BAM = {
  "1.3.14.3.2.26": "SHA-1",
  "2.16.840.1.101.3.4.2.1": "SHA-256",
  "2.16.840.1.101.3.4.2.2": "SHA-384",
  "2.16.840.1.101.3.4.2.3": "SHA-512",
};
// SHA-1 vẫn gặp ở chữ ký cũ. Không từ chối thẳng — công văn ký năm 2019 vẫn phải
// đọc được — nhưng phải nói rõ trong kết quả để người dùng biết mà cân nhắc.
const BAM_YEU = new Set(["SHA-1"]);

// -------------------------------------------------- bóc chữ ký khỏi tệp PDF


/**
 * Lấy khối chữ ký từ `/Contents<...>` của chính từ điển chữ ký, không đi qua
 * /ByteRange.
 *
 * Dùng khi /ByteRange đã lệch: chuỗi hex vẫn nằm nguyên trong tệp, chỉ là toạ độ
 * ghi trong chữ ký không còn trỏ đúng vào nó nữa. Tìm trong một quãng hẹp quanh
 * /ByteRange vì hai khoá này luôn nằm cùng một từ điển chữ ký.
 */
function cmsTuTuDien(buf, chuoi, viTriByteRange) {
  const dau = Math.max(0, viTriByteRange - 4000);
  const doan = chuoi.slice(dau, viTriByteRange + 4000);
  const k = doan.indexOf("/Contents");
  if (k < 0) return null;
  const mo = doan.indexOf("<", k);
  if (mo < 0 || mo - k > 20) return null;
  const dong = chuoi.indexOf(">", dau + mo);
  if (dong < 0) return null;
  const hex = chuoi.slice(dau + mo + 1, dong).replace(/\s/g, "");
  if (!hex || !/^[0-9A-Fa-f]+$/.test(hex)) return null;
  return Buffer.from(hex, "hex");
}

/**
 * Tìm mọi chữ ký trong tệp: mỗi chữ ký là một cặp /ByteRange + /Contents.
 *
 * Đọc thẳng byte thô chứ không dựng cây đối tượng PDF: /ByteRange trỏ tới các
 * khoảng byte TRONG CHÍNH TỆP, nên phải làm việc trên tệp nguyên vẹn. Dựng lại tệp
 * qua một thư viện là đã đổi byte, và mọi chữ ký đều hỏng.
 */
export function timChuKyTrongPdf(buf) {
  const ra = [];
  const chuoi = buf.toString("latin1");
  const re = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g;
  let m;
  while ((m = re.exec(chuoi)) !== null) {
    const vung = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
    const [a, b, c] = vung;
    if (!(a === 0 && b > 0 && c > b && c <= buf.length)) continue;

    // Khối chữ ký nằm ĐÚNG trong khoảng trống mà /ByteRange chừa lại: từ byte a+b
    // tới byte c là chuỗi "<...hex...>". Lấy theo toạ độ thay vì dò bằng biểu thức
    // chính quy — chuỗi hex dài hàng chục nghìn ký tự, dò bằng regex thì phải quét
    // cả tệp và rất dễ trượt vì bộ ký nào cũng đệm thêm khoảng trắng khác nhau.
    const oHex = buf.subarray(a + b, c).toString("latin1").trim();

    // KHOẢNG TRỐNG PHẢI THẬT SỰ LÀ "<...hex...>" — kiểm, chứ không lọc bừa.
    //
    // Bản đầu lọc sạch mọi ký tự không phải hex rồi coi phần còn lại là khối chữ ký.
    // Với một tệp mà /ByteRange KHÔNG còn khớp — tệp đã bị lưu lại bằng phần mềm khác
    // sau khi ký, một chuyện rất hay gặp với văn bản tải từ cổng thông tin — khoảng
    // trống ấy rơi vào giữa nội dung PDF bình thường. Lọc xong vẫn ra một chuỗi
    // "hex" dài ngoằng, và bộ đọc CMS báo về những câu vô nghĩa như "độ dài DER không
    // hỗ trợ". Đo được trên dữ liệu thật: 29/84 chữ ký rơi vào đường này.
    //
    // Hậu quả không phải chỉ là thông báo khó hiểu. Nó nói SAI ai đang hỏng: văn thư
    // đọc "không bóc được khối chữ ký" thì tưởng phần mềm của mình kém, trong khi sự
    // thật cần báo là TỆP NÀY KHÔNG CÒN LÀ TỆP ĐÃ ĐƯỢC KÝ.
    const khopHex = /^<[0-9A-Fa-f\s]*>$/.test(oHex);
    const quanh = chuoi.slice(Math.max(0, m.index - 800), m.index + 400);
    const moTa = {
      vung,
      subFilter: /\/SubFilter\s*\/([A-Za-z0-9.]+)/.exec(quanh)?.[1] || "",
      tenTruong: /\/Name\s*\(([^)]*)\)/.exec(quanh)?.[1] || "",
      viTri: m.index,
    };

    if (khopHex) {
      const hex = oHex.slice(1, -1).replace(/\s/g, "");
      if (!hex) continue;
      ra.push({ ...moTa, cms: Buffer.from(hex, "hex"), vungKhopTep: true });
      continue;
    }

    // /ByteRange không khớp. Vẫn cố lấy khối chữ ký từ chính từ điển này để còn nói
    // được AI ký và KÝ LÚC NÀO — thông tin đó vẫn đúng và vẫn có ích, chỉ có điều nó
    // không còn bảo chứng cho tệp đang cầm trên tay.
    ra.push({ ...moTa, cms: cmsTuTuDien(buf, chuoi, m.index), vungKhopTep: false });
  }
  return ra;
}

/** Nối đúng những byte mà /ByteRange nói là đã được ký. */
function byteDuocKy(buf, vung) {
  const [a, b, c, d] = vung;
  return Buffer.concat([buf.subarray(a, a + b), buf.subarray(c, c + d)]);
}

// ------------------------------------------------------------ bóc CMS

/** Lấy ra những thành phần cần cho việc kiểm từ khối CMS SignedData. */
function bocCms(cms) {
  const goc = docTLV(cms, 0);
  const trong = [...conCua(goc.than)];
  const oid = trong[0] && trong[0].tag === 0x06 ? docOID(trong[0].than) : "";
  if (oid !== OID_SIGNED_DATA) throw new Error(`khối chữ ký không phải CMS SignedData (${oid || "không đọc được"})`);

  const boc = trong[1];
  if (!boc) throw new Error("CMS thiếu phần nội dung");
  const signedData = docTLV(boc.than, 0);
  const phan = [...conCua(signedData.than)];

  // certificates là [0] IMPLICIT, tức tag 0xA0 trong SignedData
  const khoiChungThu = phan.find(p => p.tag === 0xa0);
  const chungThu = [];
  if (khoiChungThu) {
    for (const c of conCua(khoiChungThu.than)) {
      // X509Certificate cần DER ĐẦY ĐỦ gồm cả phần đầu TLV, không riêng phần thân
      try {
        chungThu.push(new X509Certificate(layNguyenTLVTuKhoi(c)));
      } catch { /* một chứng thư hỏng trong bó thì bỏ nó, không làm hỏng cả phép kiểm */ }
    }
  }

  // signerInfos là SET cuối cùng
  const setCuoi = [...phan].reverse().find(p => p.tag === 0x31);
  if (!setCuoi) throw new Error("CMS thiếu signerInfos");
  const signerInfo = docTLV(setCuoi.than, 0);
  const si = [...conCua(signerInfo.than)];

  const digestAlgOid = si.find(x => x.tag === 0x30 && x.dai > 0 && [...conCua(x.than)][0]?.tag === 0x06);
  const tenBam = digestAlgOid ? TEN_BAM[docOID([...conCua(digestAlgOid.than)][0].than)] : null;

  const signedAttrs = si.find(x => x.tag === 0xa0);
  const chuKy = [...si].reverse().find(x => x.tag === 0x04);

  let messageDigest = null;
  let signingTime = null;
  if (signedAttrs) {
    for (const attr of conCua(signedAttrs.than)) {
      const con = [...conCua(attr.than)];
      if (!con[0] || con[0].tag !== 0x06) continue;
      const key = docOID(con[0].than);
      const giaTri = con[1] ? [...conCua(con[1].than)][0] : null;
      if (key === OID_MESSAGE_DIGEST && giaTri) messageDigest = Buffer.from(giaTri.than);
      if (key === OID_SIGNING_TIME && giaTri) signingTime = docThoiGian(giaTri);
    }
  }

  return { chungThu, tenBam, signedAttrs, chuKy: chuKy ? Buffer.from(chuKy.than) : null, messageDigest, signingTime };
}

/** Lấy lại nguyên khối TLV (cả đầu lẫn thân) của một phần tử con. */
function layNguyenTLV(cha, con) {
  // Vị trí đầu TLV = vị trí thân trừ đi độ dài phần đầu; tính lại từ đầu cho chắc
  let i = 0;
  while (i < cha.length) {
    const t = docTLV(cha, i);
    if (t.dau === con.dau && t.dai === con.dai) return cha.subarray(i, t.cuoi);
    i = t.cuoi;
  }
  throw new Error("không tìm lại được khối DER");
}

/** UTCTime "260710031110Z" hoặc GeneralizedTime "20260710031110Z". */
function docThoiGian(khoi) {
  const s = khoi.than.toString("latin1");
  const m = khoi.tag === 0x18
    ? /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(s)
    : /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(s);
  if (!m) return null;
  const nam = khoi.tag === 0x18 ? Number(m[1]) : (Number(m[1]) < 50 ? 2000 + Number(m[1]) : 1900 + Number(m[1]));
  return new Date(Date.UTC(nam, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])));
}

// ------------------------------------------------------------ kiểm

const KET_LUAN = {
  TIN_CAY: "TIN_CAY",             // toàn vẹn + chữ ký đúng + chuỗi lên tới CA gốc trong kho
  NGUYEN_VEN: "NGUYEN_VEN",       // toàn vẹn + chữ ký đúng, nhưng chưa kiểm được chuỗi tin cậy
  DA_SUA: "DA_SUA",               // tệp đã đổi sau khi ký
  KHONG_HOP_LE: "KHONG_HOP_LE",   // chữ ký sai
  KHONG_XAC_MINH_DUOC: "KHONG_XAC_MINH_DUOC",
};

/**
 * Xác minh mọi chữ ký trong một tệp PDF.
 *
 * Trả về mảng báo cáo, mỗi chữ ký một mục. Không ném lỗi cho tệp hỏng — trả về
 * kết luận KHONG_XAC_MINH_DUOC kèm lý do, vì "không kiểm được" là một câu trả lời
 * khác hẳn "không hợp lệ" và người dùng cần phân biệt.
 */
export function xacMinhPades(buf) {
  let chuKy;
  try {
    chuKy = timChuKyTrongPdf(buf);
  } catch (e) {
    return [{ ketLuan: KET_LUAN.KHONG_XAC_MINH_DUOC, lyDo: `không đọc được cấu trúc chữ ký: ${e.message}` }];
  }
  return chuKy.map((ck, i) => xacMinhMotChuKy(buf, ck, i + 1));
}

/** Điền thông tin người ký từ một chứng thư X.509 vào báo cáo. */
function moTaChungThu(bao, ct) {
  if (!ct) return;
  bao.nguoiKy = layTruongTen(ct.subject, "CN");
  bao.toChuc = layTruongTen(ct.subject, "O");
  bao.nhaCungCapCa = layTruongTen(ct.issuer, "CN") || ct.issuer?.split("\n")[0] || null;
  bao.serial = ct.serialNumber;
  bao.hieuLucTu = new Date(ct.validFrom).toISOString();
  bao.hieuLucDen = new Date(ct.validTo).toISOString();
  bao.tuKy = ct.subject === ct.issuer;
}

/**
 * Xác minh ĐẦY ĐỦ: phần đồng bộ như trên, rồi tra thu hồi qua OCSP.
 *
 * Tách làm hai vì tra thu hồi phải gọi ra ngoài mạng. Đường tiếp nhận công văn dùng
 * bản đầy đủ; chỗ nào cần kết quả tức thì thì cứ dùng `xacMinhPades` đồng bộ và nhận
 * lấy cảnh báo "chưa tra thu hồi" — nói ra chứ không giấu.
 */
export async function xacMinhPadesDayDu(buf, tuyChon = {}) {
  const bao = xacMinhPades(buf);
  await Promise.all(bao.map(b => napThuHoi(b, tuyChon)));
  // Dọn hai trường nội bộ trước khi trả ra ngoài: chúng là đối tượng chứng thư, không
  // phải dữ liệu để gửi qua JSON.
  for (const b of bao) { delete b._cert; delete b._mocKy; }
  return bao;
}

async function napThuHoi(bao, tuyChon) {
  if (!bao.chuaTraThuHoi || !bao._cert) return;
  const ca = timCaCua(bao._cert);
  const kq = await traThuHoi(bao._cert, ca, tuyChon);
  bao.thuHoi = {
    trangThai: kq.trangThai, lyDo: kq.lyDo, mocThuHoi: kq.mocThuHoi?.toISOString() || null,
    xacThucResponder: kq.xacThucResponder || { hopLe: false },
    producedAt: kq.producedAt?.toISOString() || null,
    thisUpdate: kq.thisUpdate?.toISOString() || null,
    nextUpdate: kq.nextUpdate?.toISOString() || null,
  };
  // Bỏ câu "chưa tra" — đã tra rồi, dù kết quả là gì.
  bao.canhBao = bao.canhBao.filter(c => !/chưa tra danh sách thu hồi/.test(c));
  delete bao.chuaTraThuHoi;

  if (kq.trangThai === "con_hieu_luc") return;

  if (kq.trangThai === "da_thu_hoi") {
    // SO THEO THỜI ĐIỂM KÝ, không phải lúc kiểm.
    //
    // OCSP nói tình trạng HIỆN TẠI. Cơ quan đổi chứng thư mới, hoặc thu hồi vì bất kỳ
    // lý do gì, đều làm mọi công văn họ từng ký hợp lệ trước đó hiện ra là không hợp
    // lệ — trong khi chữ ký tạo TRƯỚC lúc thu hồi vẫn còn nguyên giá trị. Đo được
    // trên tệp mẫu: chứng thư thu hồi 31/7/2026, công văn ký từ 2021 — kết tội thẳng
    // là oan một văn bản thật của Văn phòng Chính phủ.
    //
    // Không đọc được mốc thu hồi thì chọn phía an toàn: coi như thu hồi từ đầu.
    const truocThuHoi = kq.mocThuHoi && bao._mocKy && bao._mocKy < kq.mocThuHoi;
    if (truocThuHoi) {
      bao.canhBao.push(
        `chứng thư về sau đã bị thu hồi (${kq.mocThuHoi.toLocaleDateString("vi-VN")}), `
        + "nhưng văn bản này ký TRƯỚC thời điểm đó nên chữ ký vẫn còn giá trị");
      return;
    }
    bao.ketLuan = KET_LUAN.KHONG_HOP_LE;
    bao.lyDo = `chứng thư của người ký đã bị thu hồi tại thời điểm ký — ${kq.lyDo}`;
    return;
  }

  // khong_biet / khong_tra_duoc: KHÔNG hạ kết luận, nhưng phải nói ra. Không tra được
  // chỉ có nghĩa là chưa biết; coi đó là thu hồi thì mất mạng một lúc là cả kho công
  // văn hợp lệ bỗng thành không hợp lệ.
  bao.canhBao.push(`chưa tra được danh sách thu hồi — ${kq.lyDo}`);
}

function xacMinhMotChuKy(buf, ck, thuTu) {
  const bao = {
    thuTu,
    tenTruong: ck.tenTruong || null,
    subFilter: ck.subFilter,
    phuToanBoTep: null,
    nguoiKy: null,
    toChuc: null,
    nhaCungCapCa: null,
    serial: null,
    hieuLucTu: null,
    hieuLucDen: null,
    thoiDiemKy: null,
    thuatToanBam: null,
    bamYeu: false,
    tuKy: null,
    chuoiTinCay: [],
    ketLuan: KET_LUAN.KHONG_XAC_MINH_DUOC,
    lyDo: "",
    canhBao: [],
  };

  if (ck.subFilter && !/pkcs7|ETSI\.CAdES/i.test(ck.subFilter)) {
    bao.lyDo = `kiểu chữ ký ${ck.subFilter} chưa hỗ trợ`;
    return bao;
  }

  // Vùng byte được ký có phủ hết tệp không. Thiếu phần đuôi nghĩa là có nội dung
  // được THÊM VÀO SAU khi ký — PDF cho phép ghi bổ sung, và phần bổ sung ấy không
  // nằm trong chữ ký nào cả.
  const [a, b, c, d] = ck.vung;
  const cuoiVung = c + d;
  bao.phuToanBoTep = cuoiVung >= buf.length - 2 && a === 0;
  if (!bao.phuToanBoTep) {
    bao.canhBao.push(`chữ ký chỉ phủ ${cuoiVung}/${buf.length} byte — phần còn lại được thêm vào sau khi ký`);
  }

  // /ByteRange KHÔNG khớp tệp: dừng ngay, và nói đúng bản chất.
  //
  // Toạ độ vùng byte được ký không còn trỏ vào chuỗi chữ ký trong tệp này. Nghĩa là
  // tệp đang cầm KHÔNG phải tệp đã được ký — thường do được lưu lại bằng phần mềm
  // khác sau khi ký (tải từ cổng thông tin, mở rồi lưu bằng trình xem PDF). Không
  // thể băm lại để kiểm toàn vẹn, vì không biết phải băm những byte nào.
  //
  // Vẫn bóc khối chữ ký để nói được AI ký và KÝ LÚC NÀO: thông tin ấy vẫn đúng và
  // vẫn có ích cho văn thư, chỉ có điều nó không bảo chứng cho tệp này.
  if (ck.vungKhopTep === false) {
    bao.ketLuan = KET_LUAN.DA_SUA;
    bao.lyDo = "tệp đã bị đổi sau khi ký — vùng byte ghi trong chữ ký không còn khớp "
      + "với tệp này (thường do tệp được lưu lại bằng phần mềm khác sau khi ký)";
    if (ck.cms) {
      try {
        const tam = bocCms(ck.cms);
        bao.thuatToanBam = tam.tenBam;
        bao.thoiDiemKy = tam.signingTime ? tam.signingTime.toISOString() : null;
        moTaChungThu(bao, tam.chungThu?.[0]);
        bao.canhBao.push("thông tin người ký đọc từ chữ ký nhưng KHÔNG bảo chứng cho tệp này");
      } catch { /* không đọc thêm được thì thôi — kết luận trên đã đủ và đã đúng */ }
    }
    return bao;
  }

  let cms;
  try {
    cms = bocCms(ck.cms);
  } catch (e) {
    bao.lyDo = `không bóc được khối chữ ký: ${e.message}`;
    return bao;
  }

  bao.thuatToanBam = cms.tenBam;
  bao.bamYeu = Boolean(cms.tenBam && BAM_YEU.has(cms.tenBam));
  if (bao.bamYeu) bao.canhBao.push(`ký bằng hàm băm ${cms.tenBam} đã lỗi thời`);
  bao.thoiDiemKy = cms.signingTime ? cms.signingTime.toISOString() : null;

  if (!cms.tenBam) { bao.lyDo = "không nhận ra hàm băm của chữ ký"; return bao; }
  if (!cms.chuKy) { bao.lyDo = "khối chữ ký không có giá trị ký"; return bao; }

  if (!cms.chungThu?.length) { bao.lyDo = "khối chữ ký không kèm chứng thư người ký"; return bao; }

  // 1. Toàn vẹn: băm lại đúng vùng byte được ký
  const bam = createHash(cms.tenBam.replace("-", "")).update(byteDuocKy(buf, ck.vung)).digest();
  if (cms.messageDigest && !bam.equals(cms.messageDigest)) {
    bao.ketLuan = KET_LUAN.DA_SUA;
    bao.lyDo = "nội dung tệp đã bị sửa sau khi ký — mã băm không khớp";
    return bao;
  }

  // 2. Chữ ký RSA trên tập thuộc tính đã ký.
  //    signedAttrs trong CMS mang tag [0] IMPLICIT (0xA0), nhưng khi ĐEM KÝ phải
  //    mã hoá lại thành SET OF (0x31). Quên đổi tag là mọi chữ ký đều báo sai.
  let duLieuKy;
  if (cms.signedAttrs) {
    duLieuKy = Buffer.from(layNguyenTLVTuKhoi(cms.signedAttrs));
    duLieuKy[0] = 0x31;
  } else {
    duLieuKy = byteDuocKy(buf, ck.vung);
  }
  // Thử TỪNG chứng thư trong túi, và từng hàm băm hợp lệ.
  //
  // Bản đầu luôn lấy `chungThu[0]` và dùng `cms.tenBam` — hàm băm của NỘI DUNG — làm
  // thuật toán xác minh. Hai giả định ấy đều sai với PDF thật:
  //
  //   · Túi CMS thường mang cả chuỗi CA, và chứng thư người ký KHÔNG nhất thiết
  //     đứng đầu. Lấy nhầm thì chữ ký đúng vẫn báo không khớp.
  //   · Hàm băm nội dung và hàm băm dùng khi ký là hai thứ khác nhau. Đo được trên
  //     TT 23.2026.TT-BCT.pdf: nội dung băm SHA-1 nhưng chữ ký ký bằng SHA-256.
  //
  // Hậu quả cũ là gán nhãn "KHÔNG HỢP LỆ" cho một văn bản thật của cơ quan nhà nước
  // — sai nguy hiểm hơn hẳn "không xác minh được", vì nó khiến văn thư từ chối một
  // công văn hợp lệ.
  //
  // Thử nhiều tổ hợp KHÔNG làm yếu phép kiểm: chữ ký giả vẫn không khớp tổ hợp nào.
  // Cái được thêm là biết ĐÚNG chứng thư đã ký, để báo đúng người ký.
  const BAM_THU = [cms.tenBam, "SHA-256", "SHA-384", "SHA-512", "SHA-1"]
    .filter((x, i, a) => x && a.indexOf(x) === i);
  let cert = null;
  let bamDaDung = null;
  for (const ungVien of cms.chungThu) {
    for (const ten of BAM_THU) {
      try {
        const bo = createVerify(ten.replace("-", ""));
        bo.update(duLieuKy);
        bo.end();
        if (bo.verify(ungVien.publicKey, cms.chuKy)) { cert = ungVien; bamDaDung = ten; break; }
      } catch {
        // Chứng thư dùng thuật toán khoá Node không đọc được, hoặc hàm băm không hợp
        // với khoá ấy — thử tổ hợp sau, không coi là chữ ký sai.
      }
    }
    if (cert) break;
  }

  // Mô tả người ký lấy từ chứng thư THẬT SỰ khớp, không phải cái đứng đầu túi.
  moTaChungThu(bao, cert || cms.chungThu[0]);
  if (bamDaDung && bamDaDung !== cms.tenBam) bao.thuatToanKy = bamDaDung;

  try {
    if (!cert) {
      // PHÂN BIỆT "chữ ký sai" với "chưa đọc được cấu trúc" — hai kết luận rất khác
      // nhau về hậu quả.
      //
      // Nếu giá trị ký không dài đúng bằng cỡ khoá của bất kỳ chứng thư nào kèm theo
      // thì trường ấy KHÔNG PHẢI một chữ ký RSA, nên việc nó "không khớp" chẳng nói
      // lên điều gì về tính thật giả. Đo được trên TT 23.2026.TT-BCT.pdf — một thông
      // tư thật của Bộ Công Thương: trường chữ ký dài 3246 byte trong khi khoá là
      // RSA-2048 (256 byte), vì bên trong là cả một khối CMS LỒNG do phần mềm ký
      // trong nước sinh ra. Mã cũ gán cho nó nhãn "KHÔNG HỢP LỆ" — nghĩa là "chữ ký
      // giả" — và văn thư đọc xong sẽ từ chối một văn bản quy phạm pháp luật hợp lệ.
      //
      // Sai theo hướng này tệ hơn hẳn: "chưa xác minh được" đẩy người dùng đi kiểm
      // bằng đường khác, còn "không hợp lệ" khiến họ dừng lại và kết luận sai.
      const coCoKhoaKhop = cms.chungThu.some(
        ct => ct.publicKey?.asymmetricKeyDetails?.modulusLength / 8 === cms.chuKy.length);
      if (!coCoKhoaKhop) {
        bao.lyDo = `cấu trúc chữ ký chưa hỗ trợ — giá trị ký dài ${cms.chuKy.length} byte, `
          + "không khớp cỡ khoá của chứng thư nào kèm theo (thường gặp ở khối CMS lồng "
          + "nhau do một số phần mềm ký trong nước sinh ra)";
        return bao;
      }
      bao.ketLuan = KET_LUAN.KHONG_HOP_LE;
      bao.lyDo = `chữ ký không khớp chứng thư nào trong ${cms.chungThu.length} chứng thư kèm theo`;
      return bao;
    }
  } catch (e) {
    bao.lyDo = `không kiểm được chữ ký: ${e.message}`;
    return bao;
  }

  // 3. Hiệu lực chứng thư TẠI THỜI ĐIỂM KÝ
  const luc = cms.signingTime || new Date();
  if (luc < new Date(cert.validFrom) || luc > new Date(cert.validTo)) {
    bao.canhBao.push("chứng thư không còn hiệu lực tại thời điểm ký");
  }
  if (bao.tuKy) bao.canhBao.push("chứng thư tự ký, không do một nhà cung cấp dịch vụ chứng thực cấp");

  // 4. CHUỖI TIN CẬY lên tới một CA gốc trong kho.
  //
  // Đây là chặng phân biệt "tệp không bị sửa" với "văn bản này đúng là của cơ quan
  // ấy". Hai vế rất khác nhau: bất kỳ ai cũng tự tạo được một chứng thư mang tên
  // "Bộ Công Thương" rồi ký một tệp — tệp ấy vẫn NGUYÊN VẸN và chữ ký vẫn KHỚP
  // chứng thư kèm theo, chỉ có điều chứng thư đó chẳng ai bảo chứng.
  //
  // Chuỗi dựng theo THỜI ĐIỂM KÝ, cùng mốc với phép kiểm hiệu lực ở trên.
  const chuoi = dungChuoiTinCay(cert, luc);
  bao.chuoiTinCay = chuoi.chuoi;
  // TIN CẬY chỉ khi chữ ký PHỦ TOÀN BỘ tệp.
  //
  // PDF cho phép ghi bổ sung, và phần thêm vào sau khi ký không nằm trong chữ ký
  // nào. Gọi một tệp như thế là "tin cậy" thì người đọc hiểu thành cả tệp được
  // bảo chứng, trong khi đoạn họ đang đọc có thể chính là đoạn thêm vào. Chuỗi
  // chứng thư vẫn đúng nên vẫn nói ra, chỉ không nâng lên mức tin cậy.
  if (chuoi.tinCay && bao.phuToanBoTep) {
    bao.ketLuan = KET_LUAN.TIN_CAY;
    bao.lyDo = `tệp còn nguyên vẹn, chữ ký khớp, và chứng thư truy được tới CA gốc: ${chuoi.chuoi.join(" ← ")}`;
    // Nói rõ phần CHƯA làm ngay trong kết quả. Một dòng "tin cậy" trơn dễ bị đọc
    // thành "chắc chắn còn hiệu lực", trong khi thu hồi giữa chừng thì chưa tra.
    // Phần tra thu hồi chạy ở bước sau (bất đồng bộ). Ghi lại chứng thư và mốc ký
    // để bước ấy không phải bóc lại từ đầu.
    bao.chuaTraThuHoi = true;
    bao._cert = cert;
    bao._mocKy = luc;
    bao.canhBao.push("chưa tra danh sách thu hồi (CRL/OCSP)");
    return bao;
  }

  bao.ketLuan = KET_LUAN.NGUYEN_VEN;
  bao.lyDo = chuoi.tinCay
    ? "chứng thư truy được tới CA gốc, nhưng chữ ký KHÔNG phủ toàn bộ tệp — phần thêm vào sau khi ký không được bảo chứng"
    : `tệp còn nguyên vẹn và chữ ký khớp chứng thư kèm theo, nhưng ${chuoi.lyDo}`;
  return bao;
}

/** Khối đã tách rồi nên phải dựng lại phần đầu TLV để có DER đầy đủ. */
function layNguyenTLVTuKhoi(khoi) {
  const dai = khoi.dai;
  let dau;
  if (dai < 0x80) dau = Buffer.from([khoi.tag, dai]);
  else {
    const byte = [];
    let n = dai;
    while (n > 0) { byte.unshift(n & 0xff); n >>= 8; }
    dau = Buffer.from([khoi.tag, 0x80 | byte.length, ...byte]);
  }
  return Buffer.concat([dau, khoi.than]);
}

/** "CN=Nguyễn Văn A, O=Bộ X" -> giá trị của trường cần lấy. */
function layTruongTen(dn, truong) {
  if (!dn) return null;
  const m = new RegExp(`(?:^|[,\\n])\\s*${truong}=([^,\\n]+)`).exec(dn);
  return m ? m[1].trim() : null;
}

export { KET_LUAN };
