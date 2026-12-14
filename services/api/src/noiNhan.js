// Theo dõi nơi nhận và trạng thái phát hành của công văn đi.
//
// Nghị định 30/2020/NĐ-CP: "Nơi nhận" là một DANH SÁCH, và văn thư phải theo dõi được
// từng nơi — đã phát chưa, phát bằng đường nào, nơi nào đã xác nhận nhận được. Trước
// đây hệ thống chỉ có một ô chữ trên hàng documents: trả lời được "gửi cho ai" nhưng
// không trả lời được "nơi nào chưa nhận", mà đó mới là câu hỏi văn thư phải trả lời
// khi lãnh đạo hỏi.
//
// Dùng lại bảng document_recipients có sẵn trong lược đồ gốc (đang rỗng, không mã nào
// chạm tới) thay vì dựng bảng thứ sáu cùng nghĩa.

const KENH = {
  DIEN_TU: "Điện tử", BAN_GIAY: "Bản giấy", BUU_CHINH: "Bưu chính", TRUC_TIEP: "Trực tiếp",
};

/**
 * Trạng thái phát tới một nơi nhận.
 *
 * KHONG_GUI_DUOC có mặt vì nơi trả lại / sai địa chỉ là chuyện có thật; thiếu nó thì
 * văn thư phải để dòng ấy mãi ở "chưa gửi", và sổ không phân biệt được "chưa làm" với
 * "đã làm nhưng không tới nơi".
 */
const TRANG_THAI = ["CHUA_GUI", "DA_GUI", "DA_NHAN", "KHONG_GUI_DUOC"];

/** Vai trò được phát hành và theo dõi nơi nhận. */
const VAI_TRO_PHAT_HANH = ["vtdv", "vtpb", "ld", "admin"];

export function dangKyTuyenNoiNhan(app, phuThuoc) {
  const { query, authenticate, requireRole, timHoSoChoPhep, recordSecurityAudit } = phuThuoc;

  const docDanhSach = async documentId => {
    const r = await query(
      `SELECT id, recipient_name, recipient_type, channel, delivery_status,
              is_primary, routing_order, sent_at, sent_by, received_at, confirmed_by, note
         FROM document_recipients WHERE document_id = $1
        ORDER BY COALESCE(routing_order, 9999), recipient_name`,
      [documentId],
    );
    return r.rows;
  };

  app.get("/documents/:appId/noi-nhan", authenticate, async (req, res) => {
    try {
      const { hang, loi } = await timHoSoChoPhep(req.user, req.params.appId, "outbound");
      if (loi) return res.status(loi.ma).json({ error: loi.text });
      const ds = await docDanhSach(hang.id);
      res.json({
        danhSach: ds,
        // Tóm tắt tính ở máy chủ để mọi màn hình đọc cùng một con số. Trước đây các
        // ô đếm trên giao diện tự cộng lấy, và hai chỗ đếm khác nhau đã từng lệch.
        tong: ds.length,
        daGui: ds.filter(x => x.delivery_status !== "CHUA_GUI").length,
        daNhan: ds.filter(x => x.delivery_status === "DA_NHAN").length,
        khongGuiDuoc: ds.filter(x => x.delivery_status === "KHONG_GUI_DUOC").length,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  /**
   * Đặt lại toàn bộ danh sách nơi nhận.
   *
   * GIỮ NGUYÊN trạng thái phát của những nơi đã có tên trong danh sách cũ. Xoá sạch
   * rồi chép lại là mất dấu "nơi này đã nhận rồi" chỉ vì văn thư thêm một nơi thứ
   * mười — đúng loại mất mát không ai nhìn ra cho tới khi cần đối chiếu.
   */
  // POST chứ không PUT: tuyến lưu công văn là `PUT /documents/:direction/:appId`,
  // cũng hai đoạn sau /documents, nên một PUT ở đây bị nó khớp trước và mọi lời gọi
  // rơi vào đường lưu văn bản — trả 403 "vai trò không được ghi ..." rất khó lần ra.
  app.post("/documents/:appId/noi-nhan/dat-danh-sach", authenticate, requireRole(...VAI_TRO_PHAT_HANH), async (req, res) => {
    const { danhSach } = req.body || {};
    if (!Array.isArray(danhSach)) return res.status(400).json({ error: "Thiếu danh sách nơi nhận" });
    const ten = danhSach.map(x => String(x?.ten || "").trim()).filter(Boolean);
    if (ten.length !== danhSach.length) {
      return res.status(400).json({ error: "Mọi nơi nhận đều phải có tên" });
    }
    if (new Set(ten).size !== ten.length) {
      return res.status(400).json({ error: "Danh sách nơi nhận có tên trùng nhau" });
    }
    try {
      const { hang, loi } = await timHoSoChoPhep(req.user, req.params.appId, "outbound");
      if (loi) return res.status(loi.ma).json({ error: loi.text });

      const cu = await docDanhSach(hang.id);
      const giu = new Map(cu.map(x => [x.recipient_name, x]));
      await query("DELETE FROM document_recipients WHERE document_id = $1", [hang.id]);
      for (const [i, x] of danhSach.entries()) {
        const t = String(x.ten).trim();
        const truoc = giu.get(t);
        await query(
          `INSERT INTO document_recipients
             (document_id, recipient_name, recipient_type, channel, delivery_status,
              is_primary, routing_order, sent_at, sent_by, received_at, confirmed_by, note)
           VALUES ($1, $2, 'EXTERNAL', $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [hang.id, t, x.kenh || truoc?.channel || "DIEN_TU",
           truoc?.delivery_status || "CHUA_GUI", Boolean(x.chinh),
           i, truoc?.sent_at || null, truoc?.sent_by || null,
           truoc?.received_at || null, truoc?.confirmed_by || null, x.ghiChu || truoc?.note || null],
        );
      }
      res.json({ ok: true, tong: danhSach.length, giuLaiTrangThai: [...giu.keys()].filter(k => ten.includes(k)).length });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  /** Đánh dấu một nơi nhận đã phát / đã nhận / không gửi được. */
  app.post("/documents/:appId/noi-nhan/:id", authenticate, requireRole(...VAI_TRO_PHAT_HANH), async (req, res) => {
    const { trangThai, ghiChu } = req.body || {};
    if (!TRANG_THAI.includes(trangThai)) {
      return res.status(400).json({ error: `Trạng thái phải là một trong ${TRANG_THAI.join(", ")}` });
    }
    try {
      const { hang, loi } = await timHoSoChoPhep(req.user, req.params.appId, "outbound");
      if (loi) return res.status(loi.ma).json({ error: loi.text });
      // Chỉ theo dõi phát hành sau khi văn bản ĐÃ phát hành. Đánh dấu "đã gửi" cho
      // một bản còn trong quy trình duyệt là ghi vào sổ một việc chưa được phép làm.
      if (!["DA_PHAT_HANH", "DA_GUI", "LUU_TRU"].includes(hang.current_status)) {
        return res.status(409).json({
          error: `Văn bản chưa phát hành (đang ở ${hang.current_status}) — chưa theo dõi nơi nhận được`,
        });
      }
      const nguoi = req.user.name || req.user.username;
      const r = await query(
        // Ép kiểu tường minh cho $3 và $4: cùng một tham số dùng ở nhiều nhánh CASE
        // khiến Postgres không suy được kiểu ("inconsistent types deduced for
        // parameter $3") và cả tuyến trả 500.
        `UPDATE document_recipients
            SET delivery_status = $3::varchar,
                sent_at = CASE WHEN $3::varchar IN ('DA_GUI', 'DA_NHAN') AND sent_at IS NULL
                               THEN now() ELSE sent_at END,
                sent_by = CASE WHEN $3::varchar IN ('DA_GUI', 'DA_NHAN') AND sent_by IS NULL
                               THEN $4::varchar ELSE sent_by END,
                received_at = CASE WHEN $3::varchar = 'DA_NHAN' THEN now() ELSE NULL END,
                confirmed_by = CASE WHEN $3::varchar = 'DA_NHAN' THEN $4::varchar ELSE NULL END,
                note = COALESCE($5::varchar, note)
          WHERE id = $2 AND document_id = $1
        RETURNING recipient_name`,
        [hang.id, req.params.id, trangThai, nguoi, ghiChu || null],
      );
      if (!r.rows[0]) return res.status(404).json({ error: "Không tìm thấy nơi nhận này trong văn bản" });
      if (trangThai === "KHONG_GUI_DUOC") {
        await recordSecurityAudit(req.user, hang.code_number || req.params.appId,
          `Không gửi được tới ${r.rows[0].recipient_name}${ghiChu ? `: ${ghiChu}` : ""}`, req, { action: "DELIVERY_FAILED", status: "warning" });
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  return { KENH, TRANG_THAI };
}
