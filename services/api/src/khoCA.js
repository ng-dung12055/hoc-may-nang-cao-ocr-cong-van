// Kho chứng thư CA gốc, và phép dựng chuỗi tin cậy từ một chứng thư người ký lên tới gốc.
//
// VÌ SAO CẦN: mọi chữ ký trong dữ liệu thật chỉ kèm ĐÚNG MỘT chứng thư — của người
// ký, không có CA trung gian lẫn CA gốc (đo được: 57/57 chữ ký). Không có kho riêng
// thì không có cách nào biết chứng thư ấy do ai bảo chứng, nên kết luận cao nhất chỉ
// có thể là "nguyên vẹn, chưa xác định tin cậy" — đúng nhưng chưa đủ dùng: văn thư
// vẫn phải tự phán đoán xem cơ quan gửi có thật hay không.
//
// Kho này là chứng thư CÔNG KHAI của Ban Cơ yếu Chính phủ, tải từ ca.gov.vn (chính
// các chứng thư người ký chỉ đường tới đó qua trường Authority Information Access).
// Chúng là dữ liệu công khai, không phải bí mật, nên nằm thẳng trong kho mã được —
// và PHẢI nằm trong kho mã chứ không tải lúc chạy: một hệ thống công văn không được
// phụ thuộc vào việc ca.gov.vn có đang sống hay không để kết luận một chữ ký.
//
// PHẠM VI — nói rõ để không ai hiểu nhầm là đã đủ:
//   LÀM   dựng chuỗi từ chứng thư người ký lên tới một CA gốc trong kho, kiểm chữ ký
//         của từng chặng, và kiểm hiệu lực từng chứng thư tại THỜI ĐIỂM KÝ.
//   CHƯA  tra danh sách thu hồi (CRL/OCSP). Chứng thư bị thu hồi giữa chừng thì phép
//         kiểm này vẫn nói là tin cậy — nên kết luận trả về gọi đúng tên là
//         "tin cậy tới CA gốc", không phải "chắc chắn còn hiệu lực".
import { X509Certificate } from "node:crypto";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const NOI_TIM = [
  "/app/kho-ca",
  resolve(process.cwd(), "services/api/kho-ca"),
  resolve(process.cwd(), "kho-ca"),
  resolve(dirname(fileURLToPath(import.meta.url)), "../kho-ca"),
];

/** Nạp một lần lúc khởi động; kho chỉ vài chục KB nên giữ luôn trong bộ nhớ. */
function napKho() {
  const thuMuc = NOI_TIM.find(existsSync);
  if (!thuMuc) return { thuMuc: null, chungThu: [] };
  const chungThu = [];
  for (const ten of readdirSync(thuMuc)) {
    if (!/\.(crt|cer|pem)$/i.test(ten)) continue;
    try {
      chungThu.push({ ten, ct: new X509Certificate(readFileSync(join(thuMuc, ten))) });
    } catch {
      // Một tệp hỏng trong kho thì bỏ tệp đó, không làm hỏng cả kho. Nhưng nói ra:
      // im lặng bỏ qua thì một CA gốc hỏng sẽ biến thành "không tin cậy" hàng loạt
      // mà không ai hiểu vì sao.
      console.warn(`[kho-ca] Bỏ qua tệp không đọc được: ${ten}`);
    }
  }
  return { thuMuc, chungThu };
}

const KHO = napKho();

/** Mô tả kho để đưa vào /health — vận hành phải nhìn được kho có thật sự nạp không. */
export function moTaKho() {
  return {
    thuMuc: KHO.thuMuc,
    soChungThu: KHO.chungThu.length,
    goc: KHO.chungThu.filter(x => x.ct.subject === x.ct.issuer).length,
  };
}

const tenCN = dn => /CN=([^\n]*)/.exec(dn || "")?.[1]?.trim() || (dn || "").split("\n")[0] || "";

/**
 * Dựng chuỗi tin cậy từ `ct` lên tới một CA gốc trong kho.
 *
 * Trả về { tinCay, chuoi, lyDo }:
 *   tinCay = true  → lên tới đúng một CA gốc tự ký nằm trong kho
 *   chuoi          → tên các chặng, từ người ký lên gốc, để hiện cho người đọc
 *
 * `moc` là THỜI ĐIỂM KÝ, không phải lúc kiểm: chứng thư hết hạn sau khi ký vẫn phải
 * cho ra chuỗi hợp lệ, nếu không thì mọi công văn cũ đều hoá ra không tin cậy.
 */
export function dungChuoiTinCay(ct, moc = new Date()) {
  if (!ct) return { tinCay: false, chuoi: [], lyDo: "không có chứng thư người ký" };
  if (KHO.chungThu.length === 0) {
    return { tinCay: false, chuoi: [tenCN(ct.subject)], lyDo: "chưa có kho CA gốc trên máy chủ" };
  }

  const chuoi = [tenCN(ct.subject)];
  let hienTai = ct;
  // Tối đa 8 chặng: chuỗi thật dài 2-3 chặng. Có trần thì một kho bị cài chứng thư
  // vòng tròn không làm treo tiến trình.
  for (let sau = 0; sau < 8; sau += 1) {
    if (hienTai.subject === hienTai.issuer) {
      // Đã tới một chứng thư tự ký. Chỉ tin nếu CHÍNH NÓ nằm trong kho — tự ký mà
      // không có trong kho thì đó là bất kỳ ai cũng tự tạo được.
      const trongKho = KHO.chungThu.some(x => x.ct.raw.equals(hienTai.raw));
      return trongKho
        ? { tinCay: true, chuoi, lyDo: "" }
        : { tinCay: false, chuoi, lyDo: `chứng thư gốc "${tenCN(hienTai.subject)}" không có trong kho CA` };
    }

    const cha = KHO.chungThu.find(x => {
      try {
        // checkIssued so tên; verify mới thật sự kiểm chữ ký. Thiếu vế thứ hai thì
        // ai đặt tên CA trùng là chuỗi coi như hợp lệ.
        return x.ct.subject === hienTai.issuer && hienTai.verify(x.ct.publicKey);
      } catch {
        return false;
      }
    });
    if (!cha) {
      return {
        tinCay: false,
        chuoi,
        lyDo: `không tìm thấy CA "${tenCN(hienTai.issuer)}" trong kho, hoặc chữ ký của CA đó không khớp`,
      };
    }

    // Hiệu lực của CHÍNH CHẶNG NÀY tại thời điểm ký.
    const tu = new Date(cha.ct.validFrom);
    const den = new Date(cha.ct.validTo);
    if (moc < tu || moc > den) {
      return {
        tinCay: false,
        chuoi,
        lyDo: `CA "${tenCN(cha.ct.subject)}" không còn hiệu lực tại thời điểm ký`,
      };
    }

    chuoi.push(tenCN(cha.ct.subject));
    hienTai = cha.ct;
  }
  return { tinCay: false, chuoi, lyDo: "chuỗi chứng thư dài bất thường — dừng lại để an toàn" };
}

/** Tìm chứng thư CA đã cấp cho `ct` trong kho — dùng để dựng câu hỏi OCSP. */
export function timCaCua(ct) {
  if (!ct) return null;
  return KHO.chungThu.find(x => {
    try { return x.ct.subject === ct.issuer && ct.verify(x.ct.publicKey); } catch { return false; }
  })?.ct || null;
}
