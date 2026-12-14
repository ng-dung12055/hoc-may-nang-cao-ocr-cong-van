// Quét mã độc tệp tải lên, qua clamd (ClamAV) nói giao thức INSTREAM.
//
// NGUYÊN TẮC QUAN TRỌNG NHẤT Ở TỆP NÀY: không bao giờ nói "sạch" khi chưa quét.
//
// Một hệ thống báo "đã quét virus — an toàn" trong khi thật ra không có bộ quét nào
// chạy thì nguy hiểm hơn hẳn một hệ thống nói thẳng "chưa quét": người dùng sẽ mở tệp
// với niềm tin sai. Nên trạng thái CHUA_QUET là một kết quả hợp lệ và được hiển thị
// ra giao diện, chứ không âm thầm quy về "sạch".
//
// clamd không bật mặc định. Ảnh ClamAV nặng khoảng 1 GB và giữ toàn bộ cơ sở dữ liệu
// mẫu trong RAM (~1,5 GB) — máy chủ này còn chạy bốn trang khác, nên bật hay không là
// quyết định vận hành, khai bằng biến CLAMAV_HOST.
import net from "node:net";

const HOST = process.env.CLAMAV_HOST || "";
const PORT = Number(process.env.CLAMAV_PORT) || 3310;
const HET_GIO_MS = Number(process.env.CLAMAV_TIMEOUT_MS) || 20000;

/** Trạng thái quét. Lưu thẳng vào document_files.scan_status. */
export const TRANG_THAI_QUET = {
  CHUA_QUET: "CHUA_QUET",
  SACH: "SACH",
  NHIEM: "NHIEM",
  LOI_QUET: "LOI_QUET",
};

export function coBoQuet() {
  return Boolean(HOST);
}

/**
 * Gửi tệp cho clamd bằng lệnh INSTREAM.
 *
 * Giao thức: `zINSTREAM\0` rồi từng khối `<độ dài 4 byte big-endian><dữ liệu>`, kết
 * thúc bằng khối độ dài 0. clamd trả về một dòng, kết thúc bằng "OK" hoặc "FOUND".
 */
function goiClamd(buffer) {
  return new Promise((giaiQuyet, tuChoi) => {
    const soc = net.createConnection({ host: HOST, port: PORT });
    let traLoi = "";
    let xong = false;
    const dong = (loi, ketQua) => {
      if (xong) return;
      xong = true;
      soc.destroy();
      if (loi) tuChoi(loi); else giaiQuyet(ketQua);
    };
    soc.setTimeout(HET_GIO_MS, () => dong(new Error(`clamd không trả lời trong ${HET_GIO_MS}ms`)));
    soc.on("error", err => dong(err));
    soc.on("data", d => { traLoi += d.toString("utf8"); });
    // Lệnh dạng `z` thì clamd kết thúc PHẢN HỒI bằng một byte NUL. Không cắt nó đi
    // thì `/OK$/` không khớp, kết quả rơi vào LOI_QUET, và chuỗi mang NUL bị Postgres
    // từ chối ("invalid byte sequence for encoding UTF8: 0x00") — một tệp hoàn toàn
    // sạch làm hỏng cả lần tải lên.
    soc.on("end", () => dong(null, traLoi.split("\u0000").join("").trim()));
    soc.on("connect", () => {
      soc.write("zINSTREAM\0");
      // Khối 64 KB: clamd mặc định giới hạn StreamMaxLength, gửi cả tệp một lần dễ vượt.
      const KHOI = 64 * 1024;
      for (let i = 0; i < buffer.length; i += KHOI) {
        const phan = buffer.subarray(i, i + KHOI);
        const dauDo = Buffer.alloc(4);
        dauDo.writeUInt32BE(phan.length, 0);
        soc.write(dauDo);
        soc.write(phan);
      }
      soc.write(Buffer.from([0, 0, 0, 0]));
    });
  });
}

/**
 * Quét một tệp. KHÔNG bao giờ ném lỗi ra ngoài — lỗi quét là một kết quả, không phải
 * lý do làm hỏng cả lần tải lên; nhưng lỗi ấy phải hiện ra chứ không bị nuốt thành
 * "sạch".
 */
export async function quetTep(buffer) {
  if (!coBoQuet()) {
    return {
      trangThai: TRANG_THAI_QUET.CHUA_QUET,
      ghiChu: "Chưa cấu hình bộ quét mã độc (CLAMAV_HOST) — tệp CHƯA được quét",
    };
  }
  try {
    const traLoi = await goiClamd(buffer);
    if (/\bOK\s*$/.test(traLoi)) {
      return { trangThai: TRANG_THAI_QUET.SACH, ghiChu: null };
    }
    if (/FOUND\s*$/.test(traLoi)) {
      const ten = /stream:\s*(.+?)\s+FOUND/.exec(traLoi)?.[1] || "(không rõ)";
      return { trangThai: TRANG_THAI_QUET.NHIEM, ghiChu: `Phát hiện mã độc: ${ten}` };
    }
    return { trangThai: TRANG_THAI_QUET.LOI_QUET, ghiChu: `clamd trả lời lạ: ${traLoi.slice(0, 200)}` };
  } catch (loi) {
    return { trangThai: TRANG_THAI_QUET.LOI_QUET, ghiChu: `Không quét được: ${loi.message}` };
  }
}
