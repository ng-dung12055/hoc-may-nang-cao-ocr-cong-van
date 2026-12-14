// Nhắc hạn xử lý và cảnh báo quá hạn — chạy tự động ở máy chủ.
//
// Trước đây hệ thống chỉ TÔ MÀU hồ sơ quá hạn trên danh sách. Nghĩa là chỉ ai mở
// đúng màn hình đó mới biết, còn chuyên viên đang làm việc khác thì không có gì
// nhắc — và người cần biết nhất lại là người ít mở màn hình đó nhất.
//
// Chạy trong tiến trình API bằng hẹn giờ, không dùng cron hệ điều hành: cron ở ngoài
// container thì mất khi đổi máy chủ, và không dùng chung được kết nối database.
//
// TÍNH LŨY ĐẲNG là điều kiện sống còn: hàm này chạy lại mỗi lần API khởi động, mà
// API khởi động lại nhiều lần mỗi ngày lúc phát hành. Không chống trùng thì một hồ
// sơ quá hạn sinh ra hàng chục thông báo giống hệt, người dùng tắt hết đi, và lần
// nhắc thật cũng chìm theo.

/** Nhắc trước hạn bao nhiêu ngày. Trùng với ngưỡng đang dùng ở giao diện. */
const SO_NGAY_NHAC_TRUOC = 3;

/** Khoảng chạy lại. Hạn tính theo NGÀY nên không cần dày hơn. */
const CHU_KY_MS = 6 * 60 * 60 * 1000;

/** Trạng thái coi như đã xong — không nhắc nữa. */
const DA_XONG = ["HOAN_TAT", "LUU_TRU", "TU_CHOI"];

/**
 * Quét một lượt và gửi thông báo cho những hồ sơ sắp đến hạn hoặc đã quá hạn.
 *
 * Trả về số thông báo THẬT SỰ tạo mới, để nơi gọi và bài kiểm thử phân biệt được
 * "chạy xong, không có gì để nhắc" với "chạy xong, đã nhắc N hồ sơ".
 */
export async function quetVaNhacHan(query) {
  // `to_date` với chuỗi sai định dạng sẽ ném lỗi và làm hỏng cả lượt quét, nên lọc
  // bằng biểu thức chính quy trước — dữ liệu cũ có hồ sơ ghi hạn kiểu khác.
  const ds = await query(
    `SELECT d.id, d.app_id, d.code_number, d.title_summary, d.deadline_text,
            d.assigned_staff_name, d.assigned_dept_name,
            to_date(d.deadline_text, 'DD/MM/YYYY') AS han,
            (to_date(d.deadline_text, 'DD/MM/YYYY') - CURRENT_DATE) AS con_lai,
            u.id AS nguoi_id
       FROM documents d
       LEFT JOIN users u ON u.full_name = d.assigned_staff_name
      -- Ép kiểu tường minh cho mọi tham số: Postgres không suy được kiểu khi cùng
      -- một tham số đứng ở nhiều ngữ cảnh, và lỗi "inconsistent types deduced for
      -- parameter" làm hỏng cả lượt quét chứ không phải một dòng.
      WHERE d.document_direction = 'INBOUND'
        AND d.deadline_text ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}$'
        AND NOT (d.current_status = ANY($1::text[]))
        AND to_date(d.deadline_text, 'DD/MM/YYYY') - CURRENT_DATE <= $2::int`,
    [DA_XONG, SO_NGAY_NHAC_TRUOC],
  );

  let daTao = 0;
  for (const h of ds.rows) {
    const quaHan = h.con_lai < 0;
    // Dùng loại DEADLINE_WARNING đã có trong lược đồ thay vì bịa loại mới: bảng
    // notifications có ràng buộc CHECK trên cột này, nên loại lạ làm vỡ cả lượt quét.
    // Phân biệt "sắp đến hạn" với "quá hạn" bằng mức ưu tiên và tiêu đề.
    const loai = "DEADLINE_WARNING";
    const uuTien = quaHan ? "HIGH" : "MEDIUM";
    const tieuDe = quaHan
      ? `Quá hạn ${Math.abs(h.con_lai)} ngày: ${h.code_number || h.app_id}`
      : `Còn ${h.con_lai} ngày: ${h.code_number || h.app_id}`;
    const loiNhan = `${h.title_summary || "(không có trích yếu)"} · hạn ${h.deadline_text}`
      + `${h.assigned_dept_name ? ` · ${h.assigned_dept_name}` : ""}`;

    // Chống trùng theo (người nhận, hồ sơ, loại, NGÀY): một hồ sơ quá hạn chỉ sinh
    // đúng một thông báo mỗi ngày, dù API khởi động lại bao nhiêu lần.
    const them = await query(
      `INSERT INTO notifications
         (recipient_user_id, notification_type, title, message,
          reference_entity_type, reference_entity_id, priority)
       SELECT $1::uuid, $2::varchar, $3::varchar, $4::varchar, 'DOCUMENT', $5::uuid, $6::varchar
        WHERE NOT EXISTS (
          SELECT 1 FROM notifications
           WHERE reference_entity_id = $5::uuid
             AND notification_type = $2::varchar
             -- Kèm cả mức ưu tiên: hồ sơ chuyển từ "sắp đến hạn" sang "quá hạn"
             -- trong cùng một ngày vẫn phải được nhắc lại ở mức cao hơn.
             AND priority = $6::varchar
             AND recipient_user_id IS NOT DISTINCT FROM $1::uuid
             AND created_at >= CURRENT_DATE
        )
       RETURNING id`,
      [h.nguoi_id || null, loai, tieuDe, loiNhan, h.id, uuTien],
    );
    daTao += them.rowCount;
  }
  return { soHoSo: ds.rows.length, soThongBaoMoi: daTao };
}

/**
 * Bật hẹn giờ nhắc hạn.
 *
 * Chạy một lượt ngay khi khởi động rồi cứ mỗi CHU_KY_MS. `unref()` để hẹn giờ không
 * giữ tiến trình sống khi cần tắt — thiếu nó thì container không dừng được đúng cách
 * và mỗi lần phát hành phải chờ hết thời gian chờ cưỡng bức.
 */
export function batNhacHan(query, ghiLog = console.log) {
  const chay = async () => {
    try {
      const kq = await quetVaNhacHan(query);
      if (kq.soThongBaoMoi > 0) {
        ghiLog(`[nhac-han] ${kq.soHoSo} hồ sơ tới hạn/quá hạn · tạo ${kq.soThongBaoMoi} thông báo mới`);
      }
    } catch (loi) {
      // Không để lượt quét hỏng làm chết tiến trình API: nhắc hạn là việc phụ trợ,
      // còn tiếp nhận công văn là việc chính.
      ghiLog(`[nhac-han] lượt quét thất bại: ${loi.message}`);
    }
  };
  void chay();
  const hen = setInterval(chay, CHU_KY_MS);
  hen.unref();
  return hen;
}
