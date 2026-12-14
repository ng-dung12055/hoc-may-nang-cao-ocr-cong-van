/**
 * Tách tệp nâng cấp lược đồ (database/init/02_nang_cap.sql) thành từng câu lệnh.
 *
 * Để riêng một tệp không phụ thuộc gì, vì hai lý do: kiểm thử được mà không phải
 * dựng cả Express lẫn database, và vì đây là chỗ đã gãy một lần trên máy chủ theo
 * kiểu rất khó đoán (xem ghi chú về xuống dòng bên dưới).
 */

/**
 * Bỏ chú thích rồi cắt theo dấu chấm phẩy, NHƯNG không cắt bên trong chuỗi nháy
 * đơn — và vẫn TỪ CHỐI thẳng khi gặp khối `$$ ... $$`.
 *
 * Vì sao phải hiểu chuỗi nháy đơn: thân hàm PL/pgSQL viết theo lối cổ nằm trong
 * một chuỗi nháy đơn và chứa đầy dấu chấm phẩy. Cắt bừa theo `;` sẽ băm nó thành
 * những mảnh SQL vô nghĩa, mà lỗi database báo về lại trỏ vào chỗ khác hẳn.
 *
 * Vẫn từ chối `$$` chứ không cố hiểu: nháy đơn có quy tắc thoát rõ ràng (`''`),
 * còn `$tag$` thì thẻ tự đặt được nên phải dò cả thẻ — phức tạp hơn nhiều mà chẳng
 * để làm gì, vì lối nháy đơn đủ dùng.
 */
export function tachCauLenh(sql) {
  // Nắn xuống dòng về \n TRƯỚC MỌI THỨ. Kho này để git tự đổi \n thành \r\n trên
  // Windows, nên cùng một tệp có thể tới đây ở hai dạng. Mà `.` trong biểu thức
  // chính quy KHÔNG khớp \r: trên bản CRLF thì `--.*$` không khớp được dòng nào,
  // chú thích không bị bỏ, và `$$` nằm trong chú thích làm hàm này ném lỗi. Đã xảy
  // ra thật: API trên máy chủ khởi động lại vòng vòng ngay sau khi phát hành, trong
  // khi cùng mã đó chạy tốt trên máy phát triển vì tệp ở đó còn là LF.
  const nan = sql.replace(/\r\n?/g, "\n");

  // Bỏ chú thích `--` nhưng KHÔNG bỏ khi nó nằm trong chuỗi nháy đơn: thân hàm
  // hoàn toàn có thể chứa hai gạch ngang trong một câu thông báo lỗi.
  let than = "";
  let trongChuoi = false;
  for (let i = 0; i < nan.length; i++) {
    const c = nan[i];
    if (trongChuoi) {
      than += c;
      if (c === "'") trongChuoi = nan[i + 1] === "'" ? (than += nan[++i], true) : false;
      continue;
    }
    if (c === "'") { trongChuoi = true; than += c; continue; }
    if (c === "-" && nan[i + 1] === "-") {
      while (i < nan.length && nan[i] !== "\n") i++;
      than += "\n";
      continue;
    }
    than += c;
  }

  // Soi `$$` SAU khi bỏ chú thích: chính dòng ghi quy tắc "không dùng khối $$" cũng
  // chứa hai ký tự đó, soi trên văn bản thô là tự chặn mình.
  if (than.includes("$$")) {
    throw new Error("02_nang_cap.sql chứa khối $$ — bộ tách này không đọc được. "
      + "Dùng thân hàm trong chuỗi nháy đơn, hoặc xem quy tắc ghi ở đầu tệp đó.");
  }

  const cau = [];
  let hienTai = "";
  trongChuoi = false;
  for (let i = 0; i < than.length; i++) {
    const c = than[i];
    if (trongChuoi) {
      hienTai += c;
      if (c === "'") trongChuoi = than[i + 1] === "'" ? (hienTai += than[++i], true) : false;
      continue;
    }
    if (c === "'") { trongChuoi = true; hienTai += c; continue; }
    if (c === ";") { cau.push(hienTai); hienTai = ""; continue; }
    hienTai += c;
  }
  cau.push(hienTai);

  if (trongChuoi) {
    throw new Error("02_nang_cap.sql có chuỗi nháy đơn không đóng — kiểm lại tệp.");
  }
  return cau.map(x => x.trim()).filter(Boolean);
}
