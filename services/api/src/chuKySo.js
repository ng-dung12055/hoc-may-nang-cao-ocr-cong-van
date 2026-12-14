// Xác minh chữ ký số NGAY TRÊN MÁY CHỦ, không tin kết quả trình duyệt gửi lên.
//
// Trước đây máy chủ chỉ chép lại những gì client đưa: gửi lên chuỗi base64 bất kỳ
// kèm certificateSerial của người khác thì bản ghi vẫn vào bảng digital_signatures
// với signature_status = 'SUCCESS'. Chữ ký số mà không ai kiểm thì không còn là
// bằng chứng chống chối bỏ, chỉ còn là một ô dữ liệu.
//
// Ở đây kiểm HAI việc tách bạch, và phải qua cả hai:
//
//   1. Chữ ký RSA có đúng là do khoá riêng của chứng thư ấy tạo ra trên payload này
//      không — chứng minh "ai ký".
//   2. Payload ấy có đúng là văn bản đang lưu trong database không — chứng minh
//      "ký cái gì". Máy chủ TỰ DỰNG LẠI payload từ hàng của mình rồi so từng ký tự.
//
// Thiếu (1) thì ai cũng ký thay được. Thiếu (2) thì ký một payload bịa rồi gắn vào
// hồ sơ khác: chữ ký thật, khoá thật, mà nội dung được ký chẳng liên quan gì tới
// công văn đang hiển thị.
import { createVerify, createHash } from "node:crypto";

/** Phiên bản payload hiện hành. Phải khớp SIGNING_PAYLOAD_VERSION ở cryptoService.ts. */
export const PHIEN_BAN_PAYLOAD = 2;

/**
 * Dựng lại chuỗi payload đã ký.
 *
 * BẢN SAO CHÍNH XÁC của buildDocumentSigningPayload() trong
 * src/app/services/cryptoService.ts — kể cả THỨ TỰ KHOÁ, vì hai bên so với nhau
 * bằng chuỗi JSON chứ không phải bằng đối tượng. Đổi một bên mà quên bên kia là
 * mọi chữ ký hợp lệ đều bị báo sai; bài kiểm thử ky-so.test.mjs canh đúng chỗ đó.
 *
 * Không gộp được thành một tệp dùng chung vì phía trình duyệt là TypeScript trong
 * gói Vite, còn phía này là ESM chạy trên Node — nên cách giữ hai bên đồng bộ là
 * bài kiểm thử, không phải sự cẩn thận.
 */
export function dungPayloadKy(doc, signerName, signedAtIso, version = PHIEN_BAN_PAYLOAD) {
  const base = {
    v: version,
    docId: doc.id,
    refNo: doc.refNo,
    title: doc.title,
    content: doc.content ?? doc.summary ?? "",
    draftVersion: doc.draftVersion ?? 1,
    signer: signerName,
    signedAt: signedAtIso,
  };
  if (version <= 1) return JSON.stringify(base);
  return JSON.stringify({
    ...base,
    recipient: doc.recipient ?? "",
    type: doc.type ?? "",
    // Ngày VĂN BẢN, không phải ngày phát hành — xem chú thích ở cryptoService.ts:
    // issueDate chỉ có sau khi ký, đưa nó vào là mọi bản đã phát hành đều "sai".
    issueDate: doc.date ?? "",
    draftingDept: doc.draftingDept ?? "",
    summary: doc.summary ?? "",
  });
}

/**
 * Nội dung ký của QUYẾT ĐỊNH PHÊ DUYỆT kết quả công văn đến (List bug P2 #25).
 *
 * KHÓA VÀ THỨ TỰ KHÓA trùng từng ký tự với buildApprovalSigningPayload ở
 * src/app/services/cryptoService.ts. Máy chủ dựng lại chuỗi này từ hàng của MÌNH
 * (kết quả xử lý, người xử lý, ý kiến, quyết định) rồi kiểm chữ ký: nội dung bị đổi
 * sau khi ký thì chữ ký không còn khớp — đúng cái mà một chữ ký sinh ra để làm.
 */
export const PHIEN_BAN_PAYLOAD_PHE_DUYET = 1;

export function dungPayloadPheDuyet(doc, signerName, signedAtIso, yKien, quyetDinh, version = PHIEN_BAN_PAYLOAD_PHE_DUYET) {
  return JSON.stringify({
    v: version,
    loai: "PHE_DUYET_CONG_VAN_DEN",
    docId: doc.id,
    refNo: doc.refNo,
    title: doc.title,
    ketQuaXuLy: doc.specialistResult ?? "",
    nguoiXuLy: doc.assignedStaff ?? "",
    quyetDinh,
    yKien: yKien ?? "",
    signer: signerName,
    signedAt: signedAtIso,
  });
}

const THUAT_TOAN_CHO_PHEP = "RSASSA-PKCS1-v1_5";
const HAM_BAM_CHO_PHEP = "SHA-256";

/** Kết quả kiểm: { dat, ly_do } — ly_do luôn nói được vì sao trượt. */
const dat = () => ({ dat: true, lyDo: "" });
const truot = lyDo => ({ dat: false, lyDo });

/**
 * Kiểm chữ ký RSA trên đúng chuỗi payload.
 *
 * RSASSA-PKCS1-v1_5 + SHA-256 của WebCrypto tương đương "RSA-SHA256" của Node.
 */
export function kiemChuKyRsa({ payload, signatureB64, publicKeyPem, algorithm, hashAlgorithm }) {
  if (algorithm && algorithm !== THUAT_TOAN_CHO_PHEP) return truot(`thuật toán ký "${algorithm}" không được chấp nhận`);
  if (hashAlgorithm && hashAlgorithm !== HAM_BAM_CHO_PHEP) return truot(`hàm băm "${hashAlgorithm}" không được chấp nhận`);
  if (!publicKeyPem) return truot("chứng thư chưa có khoá công khai trên máy chủ nên không kiểm được chữ ký");
  if (!signatureB64) return truot("thiếu giá trị chữ ký");
  try {
    const bo = createVerify("RSA-SHA256");
    bo.update(Buffer.from(payload, "utf8"));
    bo.end();
    return bo.verify(publicKeyPem, Buffer.from(signatureB64, "base64"))
      ? dat()
      : truot("chữ ký RSA không khớp với khoá công khai của chứng thư");
  } catch (e) {
    // Khoá hỏng hoặc base64 sai định dạng đều rơi vào đây. KHÔNG được coi là hợp lệ.
    return truot(`không kiểm được chữ ký: ${e.message}`);
  }
}

/**
 * Kiểm chứng thư: đúng người ký, còn hạn, chưa thu hồi.
 *
 * `hang` là một hàng của bảng certificates. Không có chứng thư trên máy chủ cũng
 * là trượt — chứng thư chỉ tồn tại trong trình duyệt người ký thì máy chủ không có
 * cách nào kiểm, mà không kiểm được thì không được ghi nhận là thành công.
 */
export function kiemChungThu(hang, { nguoiKyId, thoiDiemKy }) {
  if (!hang) return truot("chứng thư không có trên máy chủ");
  // Chứng thư của người khác: chặn ở đây thì không ký thay được dù có gọi thẳng API
  if (nguoiKyId && hang.user_id && String(hang.user_id) !== String(nguoiKyId)) {
    return truot("chứng thư không thuộc về người đang ký");
  }
  const moc = thoiDiemKy ? new Date(thoiDiemKy) : new Date();
  if (Number.isNaN(moc.getTime())) return truot("thời điểm ký không hợp lệ");

  // THU HỒI SO THEO THỜI ĐIỂM KÝ, y như thời hạn hiệu lực bên dưới.
  //
  // Bản đầu chặn vô điều kiện khi `is_revoked`. Hàm này dùng chung cho cả lần ký MỚI
  // lẫn lần XÁC MINH LẠI về sau, nên thu hồi một chứng thư vì lộ khoá đồng thời phá
  // huỷ giá trị chống chối bỏ của MỌI văn bản người đó từng ký hợp lệ trước đó — đo
  // được: ba chữ ký VALID chuyển hết thành INVALID ngay sau khi thu hồi, và VALID trở
  // lại khi gỡ cờ. Hệ quả thật là người vận hành sẽ không dám thu hồi khoá đã lộ.
  //
  // Ba chỗ trong hệ thống đều HỨA điều ngược lại: chú thích tuyến thu hồi, hộp thoại
  // trên giao diện ("Chữ ký đã tạo trước đó vẫn giữ nguyên giá trị đối chứng"), và
  // mốc ghi trong lịch sử chứng thư. Nay mã làm đúng lời hứa ấy.
  //
  // Lần ký MỚI vẫn bị chặn vì đường ký truyền thời điểm là hiện tại, luôn sau mốc
  // thu hồi. Chứng thư thu hồi mà KHÔNG ghi được mốc thời gian thì coi như thu hồi
  // từ đầu — thiếu dữ liệu thì chọn phía an toàn.
  if (hang.is_revoked) {
    const mocThuHoi = hang.revoked_at ? new Date(hang.revoked_at) : null;
    if (!mocThuHoi || Number.isNaN(mocThuHoi.getTime()) || moc >= mocThuHoi) {
      return truot(`chứng thư ${hang.certificate_serial} đã bị thu hồi`);
    }
  }
  // So theo THỜI ĐIỂM KÝ chứ không phải lúc kiểm: chữ ký tạo hợp lệ năm ngoái vẫn
  // phải còn giá trị sau khi chứng thư hết hạn, nếu không thì mọi hồ sơ cũ đều hỏng.
  if (hang.valid_from && moc < new Date(hang.valid_from)) return truot("chứng thư chưa có hiệu lực tại thời điểm ký");
  if (hang.valid_to && moc > new Date(hang.valid_to)) return truot("chứng thư đã hết hạn tại thời điểm ký");
  return dat();
}

/** SHA-256 hex, dùng đối chiếu contentHashSha256 client gửi kèm. */
export const bamSha256Hex = chuoi => createHash("sha256").update(chuoi, "utf8").digest("hex");

/**
 * Kiểm trọn vẹn một lần ký. Trả về { dat, lyDo, buoc } — `buoc` cho biết trượt ở
 * chặng nào để thông báo lỗi chỉ đúng chỗ cần sửa.
 */
export function kiemMotLanKy({ doc, chuKy, hangChungThu, nguoiKyId }) {
  const ct = kiemChungThu(hangChungThu, { nguoiKyId, thoiDiemKy: chuKy.signedAtIso });
  if (!ct.dat) return { ...ct, buoc: "chứng thư" };

  // Máy chủ tự dựng payload từ hàng của MÌNH, không dùng chuỗi client gửi lên
  const payload = dungPayloadKy(doc, chuKy.signerName, chuKy.signedAtIso, chuKy.payloadVersion ?? PHIEN_BAN_PAYLOAD);

  const rsa = kiemChuKyRsa({
    payload,
    signatureB64: chuKy.signatureB64,
    publicKeyPem: hangChungThu.public_key_pem,
    algorithm: chuKy.algorithm,
    hashAlgorithm: chuKy.hashAlgorithm,
  });
  if (!rsa.dat) {
    // Chữ ký trượt trên payload máy chủ dựng ra có HAI khả năng rất khác nhau: chữ
    // ký giả, hoặc nội dung văn bản đã bị sửa sau khi ký. Phân biệt được thì thông
    // báo mới có ích, nên thử lại trên đúng chuỗi client nói là đã ký.
    if (chuKy.payload && chuKy.payload !== payload) {
      const lai = kiemChuKyRsa({
        payload: chuKy.payload,
        signatureB64: chuKy.signatureB64,
        publicKeyPem: hangChungThu.public_key_pem,
        algorithm: chuKy.algorithm,
        hashAlgorithm: chuKy.hashAlgorithm,
      });
      if (lai.dat) {
        return {
          dat: false,
          buoc: "nội dung",
          lyDo: "chữ ký đúng nhưng ký trên nội dung KHÁC với văn bản đang lưu — văn bản đã bị sửa sau khi ký, hoặc chữ ký lấy từ hồ sơ khác",
        };
      }
    }
    return { ...rsa, buoc: "chữ ký" };
  }

  if (chuKy.contentHashSha256 && chuKy.contentHashSha256 !== bamSha256Hex(payload)) {
    return { dat: false, buoc: "mã băm", lyDo: "mã băm nội dung không khớp payload máy chủ dựng lại" };
  }
  return { dat: true, lyDo: "", buoc: "" };
}

/**
 * Kiểm trọn vẹn một lần ký PHÊ DUYỆT công văn đến: chứng thư đúng người và còn hiệu
 * lực, chữ ký RSA khớp payload máy chủ dựng lại, mã băm khớp. Cùng khuôn với
 * kiemMotLanKy nhưng trên payload phê duyệt, vì công văn đến không có nội dung soạn
 * thảo để ký — thứ được ký là QUYẾT ĐỊNH và kết quả nó xác nhận.
 */
export function kiemMotLanKyPheDuyet({ doc, chuKy, hangChungThu, nguoiKyId, yKien, quyetDinh }) {
  const ct = kiemChungThu(hangChungThu, { nguoiKyId, thoiDiemKy: chuKy.signedAtIso });
  if (!ct.dat) return { ...ct, buoc: "chứng thư" };
  const payload = dungPayloadPheDuyet(doc, chuKy.signerName, chuKy.signedAtIso, yKien, quyetDinh);
  const rsa = kiemChuKyRsa({
    payload,
    signatureB64: chuKy.signatureB64,
    publicKeyPem: hangChungThu.public_key_pem,
    algorithm: chuKy.algorithm,
    hashAlgorithm: chuKy.hashAlgorithm,
  });
  if (!rsa.dat) return { ...rsa, buoc: "chữ ký" };
  if (chuKy.contentHashSha256 && chuKy.contentHashSha256 !== bamSha256Hex(payload)) {
    return { dat: false, buoc: "mã băm", lyDo: "mã băm nội dung không khớp payload máy chủ dựng lại" };
  }
  return { dat: true, lyDo: "", buoc: "" };
}
