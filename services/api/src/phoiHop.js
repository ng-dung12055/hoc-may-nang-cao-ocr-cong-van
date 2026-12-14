// Chuyển xử lý sang phòng khác, và phối hợp nhiều phòng trên cùng một công văn.
//
// Nghị định 30: một công văn có phòng CHỦ TRÌ và có thể có nhiều phòng PHỐI HỢP.
// Trước đây hệ thống chỉ có `assigned_dept_name` — một ô chữ, một phòng. Việc cần ba
// phòng cùng làm thì văn thư chọn một phòng rồi báo miệng cho hai phòng kia, và sổ
// không ghi lại gì.

// AI ĐƯỢC ĐỔI PHÒNG XỬ LÝ — cố ý KHÔNG có "vtpb".
//
// Văn thư PHÒNG BAN ghi sổ cấp 2 trong phạm vi phòng mình; quyết định công văn
// thuộc phòng nào là việc ở cấp đơn vị. Cho họ đổi phòng chủ trì là cho một phòng
// tự đẩy việc sang phòng khác mà cấp đơn vị không biết — và vì tuyến này đồng thời
// xoá phòng chủ trì cũ, hồ sơ rời khỏi tầm nhìn của chính người vừa đẩy nó đi.
//
// Chặn ở ĐÂY chứ không chỉ ẩn nút: ẩn nút chỉ là giấu, gọi thẳng API vẫn đi lọt.
const VAI_TRO_CHUYEN = ["vtdv", "tp", "ld", "admin"];

import { tenTrangThai } from "./authorization.js";

export function dangKyTuyenPhoiHop(app, phuThuoc) {
  const { query, withTransaction, authenticate, requireRole, timHoSoChoPhep, recordSecurityAudit, isSameDepartment } = phuThuoc;

  /** Các phòng đang tham gia hồ sơ, kèm lịch sử chuyển xử lý. */
  app.get("/documents/:appId/phoi-hop", authenticate, async (req, res) => {
    try {
      const { hang, loi } = await timHoSoChoPhep(req.user, req.params.appId, "inbound");
      if (loi) return res.status(loi.ma).json({ error: loi.text });
      const phong = await query(
        `SELECT id, dept_name, vai_tro, note, added_by, created_at
           FROM document_departments WHERE document_id = $1
          ORDER BY vai_tro DESC, created_at`,
        [hang.id]);
      const chuyen = await query(
        `SELECT tu_phong, den_phong, ly_do, nguoi_chuyen, created_at
           FROM document_transfers WHERE document_id = $1 ORDER BY created_at`,
        [hang.id]);
      res.json({
        // Phòng chủ trì lấy từ chính hồ sơ nếu bảng chưa có dòng nào — hồ sơ cũ
        // được giao trước khi có bảng này vẫn phải hiện đúng phòng đang giữ.
        chuTri: phong.rows.find(p => p.vai_tro === "CHU_TRI")?.dept_name || hang.assigned_dept_name || null,
        phoiHop: phong.rows.filter(p => p.vai_tro === "PHOI_HOP"),
        lichSuChuyen: chuyen.rows,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  /**
   * Chuyển xử lý sang phòng khác.
   *
   * Đổi phòng chủ trì VÀ ghi lại chặng đã đi. Sửa đè `assigned_dept_name` mà không
   * ghi gì thì câu hỏi "vì sao hồ sơ này lại sang phòng tôi" không ai trả lời được.
   */
  app.post("/documents/:appId/chuyen-xu-ly", authenticate, requireRole(...VAI_TRO_CHUYEN), async (req, res) => {
    const { denPhong, lyDo } = req.body || {};
    if (!denPhong?.trim()) return res.status(400).json({ error: "Thiếu phòng nhận" });
    if (!lyDo?.trim()) return res.status(400).json({ error: "Phải ghi lý do chuyển xử lý" });
    try {
      const { hang, loi } = await timHoSoChoPhep(req.user, req.params.appId, "inbound");
      if (loi) return res.status(loi.ma).json({ error: loi.text });
      const tuPhong = hang.assigned_dept_name || null;
      if (tuPhong && isSameDepartment(tuPhong, denPhong)) {
        return res.status(409).json({ error: "Hồ sơ đã thuộc phòng này rồi" });
      }
      // Hồ sơ đã xong thì không chuyển: chuyển một việc đã kết thúc chỉ làm phòng
      // nhận tưởng còn phải làm gì đó.
      if (["HOAN_TAT", "LUU_TRU"].includes(hang.current_status)) {
        return res.status(409).json({
          error: `Hồ sơ đã ở trạng thái "${tenTrangThai("INBOUND", hang.current_status)}" — không chuyển xử lý nữa`,
        });
      }
      // BA lệnh ghi phải cùng đứng hoặc cùng đổ. Chạy rời nhau thì một lần đứt
      // giữa chừng để lại hồ sơ đã đổi phòng mà không có dòng lịch sử nào giải
      // thích — đúng thứ mà tuyến này sinh ra để tránh.
      await withTransaction(async client => {
        await client.query(
          `UPDATE documents SET assigned_dept_name = $2,
                  -- Người xử lý cũ thuộc phòng cũ nên phải bỏ, không thì phòng mới
                  -- thấy một cái tên không thuộc phòng mình đang "được giao".
                  assigned_staff_name = NULL, updated_at = now()
            WHERE id = $1`,
          [hang.id, denPhong.trim()]);
        await client.query(
          `INSERT INTO document_transfers (document_id, tu_phong, den_phong, ly_do, nguoi_chuyen)
           VALUES ($1, $2, $3, $4, $5)`,
          [hang.id, tuPhong, denPhong.trim(), lyDo.trim(), req.user.name || req.user.username]);
        // HẠ phòng chủ trì cũ TRƯỚC khi dựng phòng mới.
        //
        // Thiếu bước này thì chuyển A→B rồi B→C để lại HAI dòng CHU_TRI cùng lúc,
        // và câu `find(p => p.vai_tro === "CHU_TRI")` ở tuyến đọc bên trên nhặt
        // đúng dòng nào tuỳ thứ tự trả về — nghĩa là hồ sơ có thể báo phòng B vẫn
        // đang chủ trì trong khi việc đã sang phòng C. Đo được trên database thật:
        // 3 hồ sơ đang có 2 phòng chủ trì.
        //
        // XOÁ chứ không hạ xuống PHOI_HOP: phòng đã chuyển việc đi thì không còn
        // phối hợp gì nữa, gắn nhãn ấy là nói sai. Dấu vết "hồ sơ từng qua phòng
        // nào" không mất — nó nằm ở document_transfers, đúng chỗ của nó.
        await client.query(
          "DELETE FROM document_departments WHERE document_id = $1 AND vai_tro = 'CHU_TRI' AND dept_name <> $2",
          [hang.id, denPhong.trim()]);
        await client.query(
          `INSERT INTO document_departments (document_id, dept_name, vai_tro, added_by)
           VALUES ($1, $2, 'CHU_TRI', $3)
           ON CONFLICT (document_id, dept_name) DO UPDATE SET vai_tro = 'CHU_TRI'`,
          [hang.id, denPhong.trim(), req.user.name || req.user.username]);
      });
      await recordSecurityAudit(req.user, hang.code_number || req.params.appId,
        `Chuyển xử lý ${tuPhong || "(chưa giao)"} → ${denPhong.trim()}: ${lyDo.trim()}`, req, { action: "TRANSFER_DEPT", status: "success" });
      res.json({ ok: true, tuPhong, denPhong: denPhong.trim() });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  /** Thêm một phòng phối hợp. */
  app.post("/documents/:appId/phoi-hop", authenticate, requireRole(...VAI_TRO_CHUYEN), async (req, res) => {
    const { phong, ghiChu } = req.body || {};
    if (!phong?.trim()) return res.status(400).json({ error: "Thiếu tên phòng phối hợp" });
    try {
      const { hang, loi } = await timHoSoChoPhep(req.user, req.params.appId, "inbound");
      if (loi) return res.status(loi.ma).json({ error: loi.text });
      if (hang.assigned_dept_name && isSameDepartment(hang.assigned_dept_name, phong)) {
        return res.status(409).json({ error: "Phòng này đang chủ trì, không thêm làm phòng phối hợp" });
      }
      await query(
        `INSERT INTO document_departments (document_id, dept_name, vai_tro, note, added_by)
         VALUES ($1, $2, 'PHOI_HOP', $3, $4)
         ON CONFLICT (document_id, dept_name) DO UPDATE SET note = EXCLUDED.note`,
        [hang.id, phong.trim(), ghiChu || null, req.user.name || req.user.username]);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.delete("/documents/:appId/phoi-hop/:id", authenticate, requireRole(...VAI_TRO_CHUYEN), async (req, res) => {
    try {
      const { hang, loi } = await timHoSoChoPhep(req.user, req.params.appId, "inbound");
      if (loi) return res.status(loi.ma).json({ error: loi.text });
      await query(
        "DELETE FROM document_departments WHERE id = $1 AND document_id = $2 AND vai_tro = 'PHOI_HOP'",
        [req.params.id, hang.id]);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
}
