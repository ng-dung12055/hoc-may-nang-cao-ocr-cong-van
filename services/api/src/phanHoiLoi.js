// Phản hồi lỗi của API: ghi lại mọi lần trả lỗi, và nói lỗi đọc body bằng câu của
// người dùng. Tách khỏi server.js để kiểm được trên một app Express trần, không cần
// database (tests/unit/phan-hoi-loi.test.mjs).

/**
 * GHI LẠI MỌI PHẢN HỒI LỖI, kèm lý do.
 *
 * Kiểm "máy chủ đang lỗi gì" trước đây phải ghép tay log nginx (chỉ có mã) với log
 * API (gần như trống): 22 lần 400 ở tuyến lưu công văn mà không lần nào biết vì
 * sao. Một dòng mỗi lỗi — mã, tuyến, kích thước body, câu trả về — đủ để trả lời.
 * Bỏ 401 (hết phiên là chuyện thường) và 404 không kèm câu nào (bot dò /.env, /.git).
 * Không ghi nội dung body: trong đó là công văn.
 */
export function ghiLogPhanHoiLoi(ghi = console.warn) {
  return (req, res, next) => {
    const json = res.json.bind(res);
    res.json = body => {
      if (res.statusCode >= 400 && body?.error) res.locals.loiTraVe = String(body.error).slice(0, 300);
      return json(body);
    };
    res.on("finish", () => {
      const ma = res.statusCode;
      if (ma < 400 || ma === 401 || (ma === 404 && !res.locals.loiTraVe)) return;
      const kichThuoc = Number(req.headers["content-length"]) || 0;
      ghi(`[api] ${ma} ${req.method} ${req.path}`
        + (kichThuoc > 1024 * 1024 ? ` · body ${(kichThuoc / 1024 / 1024).toFixed(1)} MB` : "")
        + (res.locals.loiTraVe ? ` · ${res.locals.loiTraVe}` : ""));
    });
    next();
  };
}

/**
 * LỖI ĐỌC BODY NÓI BẰNG CÂU CỦA NGƯỜI DÙNG. Gắn ngay sau express.json.
 *
 * Không có khối này thì Express trả trang lỗi HTML mặc định; giao diện đọc không
 * ra JSON nên rơi về statusText — văn thư ghi sổ và nhận đúng hai chữ "Payload Too
 * Large", không biết là gì, cũng không biết phải làm gì.
 *
 * @param {number} gioiHanMb trần đã đặt cho express.json, để câu báo nêu đúng số
 */
export function xuLyLoiDocBody(gioiHanMb) {
  return (error, _req, res, next) => {
    if (!error?.type) return next(error);
    const kichThuoc = n => (n >= 1024 * 1024
      ? `${(n / 1024 / 1024).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB`
      : `${Math.ceil(n / 1024)} KB`);
    if (error.type === "entity.too.large") {
      return res.status(413).json({
        // Body gửi kiểu chunked thì không có độ dài để báo — chỉ nêu giới hạn
        error: `Dữ liệu gửi lên quá lớn (${error.length ? `${kichThuoc(Number(error.length))}, ` : ""}giới hạn ${gioiHanMb} MB) — thao tác chưa được lưu. `
          + "Thường do toàn văn hoặc bố cục OCR của tệp rất nhiều trang; tệp gốc vẫn lưu được bình thường.",
      });
    }
    if (error.type === "request.aborted") {
      return res.status(400).json({ error: "Kết nối bị ngắt khi đang gửi dữ liệu — thao tác chưa được lưu, vui lòng thử lại." });
    }
    if (error.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Dữ liệu gửi lên không đọc được — thao tác chưa được lưu." });
    }
    return next(error);
  };
}
