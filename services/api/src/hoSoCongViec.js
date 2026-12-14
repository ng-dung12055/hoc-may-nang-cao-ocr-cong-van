// Hồ sơ công việc: lập hồ sơ, nộp lưu, và tiêu hủy khi hết thời hạn bảo quản.
//
// Nghị định 30/2020/NĐ-CP điều 28-31 và Luật Lưu trữ: công văn không đứng lẻ mà được
// LẬP THÀNH HỒ SƠ theo vụ việc — một hồ sơ gom công văn đến, các bản trả lời, quyết
// định liên quan, rồi đóng lại, nộp lưu, và cuối cùng là tiêu hủy khi hết hạn.
//
// Tách khỏi server.js vì đây là một vòng đời riêng có năm trạng thái và ba chốt chặn
// tiêu hủy — nhét thêm vào tệp đã hơn hai nghìn dòng thì không ai đọc nổi nữa.

/** Thời hạn bảo quản theo Thông tư 10/2022/TT-BNV. VINH_VIEN không bao giờ tiêu hủy. */
export const HAN_BAO_QUAN = {
  VINH_VIEN: { nhan: "Vĩnh viễn", nam: null },
  NAM_70: { nhan: "70 năm", nam: 70 },
  NAM_20: { nhan: "20 năm", nam: 20 },
  NAM_10: { nhan: "10 năm", nam: 10 },
  NAM_05: { nhan: "05 năm", nam: 5 },
};

/** Vai trò được lập và quản hồ sơ. Quản trị viên không làm nghiệp vụ. */
const VAI_TRO_HO_SO = ["cv", "tp", "vtpb", "vtdv", "ld"];

/** Vai trò nhìn được hồ sơ của toàn cơ quan. */
const TOAN_CO_QUAN = ["vtdv", "ld", "admin"];

/** Nhãn trạng thái hồ sơ, trùng với giao diện (HoSoCongViec.tsx) — câu lỗi không in mã. */
const NHAN_TRANG_THAI_HO_SO = {
  DANG_MO: "Đang mở",
  KET_THUC: "Đã kết thúc",
  DA_NOP_LUU: "Đã nộp lưu",
  CHO_TIEU_HUY: "Chờ duyệt tiêu hủy",
  DA_TIEU_HUY: "Đã tiêu hủy",
};

/** Ngày hết thời hạn bảo quản, tính từ ngày kết thúc hồ sơ. */
export function hetHanBaoQuan(hs) {
  const nam = HAN_BAO_QUAN[hs.retention]?.nam;
  if (nam == null || !hs.closed_at) return null;
  const d = new Date(hs.closed_at);
  return new Date(d.getFullYear() + nam, d.getMonth(), d.getDate());
}

/**
 * Người đề nghị tiêu hủy, tách từ `destroy_reason` (lưu dạng "Tên: lý do").
 *
 * Tên người có thể chứa dấu hai chấm, nên chỉ cắt ở dấu ĐẦU TIÊN và so khớp phần
 * trước nó — cắt bằng split rồi lấy phần tử đầu là đúng, nhưng ghi rõ ra đây vì chỗ
 * này quyết định ai được duyệt.
 */
function nguoiDeNghi(hs) {
  const s = hs.destroy_reason || "";
  const i = s.indexOf(":");
  return i < 0 ? "" : s.slice(0, i).trim();
}

/**
 * Đăng ký các tuyến hồ sơ công việc.
 *
 * Nhận sẵn các phụ thuộc từ server.js thay vì tự nhập: `query`, `authenticate`,
 * `requireRole`... đều gắn với thể hiện app đang chạy.
 */
export function dangKyTuyenHoSo(app, phuThuoc) {
  const {
    query, authenticate, requireRole, isSameDepartment,
    timHoSoChoPhep, recordSecurityAudit,
  } = phuThuoc;

  /** Hồ sơ trong phạm vi xem của người dùng. */
  const loChoHoSo = user => (TOAN_CO_QUAN.includes(user.role)
    ? { dieuKien: "TRUE", tham: [] }
    : { dieuKien: "w.dept_name = $1", tham: [user.dept || ""] });

  /** Lấy hồ sơ kèm kiểm phạm vi và kiểm trạng thái cho phép thao tác. */
  async function hoSoDeSua(user, id, choPhepTrangThai) {
    const r = await query("SELECT * FROM work_files WHERE id = $1", [id]);
    const hs = r.rows[0];
    if (!hs) return { loi: { ma: 404, text: "Không tìm thấy hồ sơ" } };
    if (!TOAN_CO_QUAN.includes(user.role) && !isSameDepartment(hs.dept_name, user.dept)) {
      return { loi: { ma: 403, text: "Hồ sơ không thuộc phạm vi xử lý của bạn" } };
    }
    if (choPhepTrangThai && !choPhepTrangThai.includes(hs.status)) {
      return { loi: { ma: 409, text: `Hồ sơ đang ở trạng thái "${NHAN_TRANG_THAI_HO_SO[hs.status] || hs.status}", không làm được thao tác này` } };
    }
    return { hs };
  }

  app.get("/ho-so", authenticate, async (req, res) => {
    try {
      const { dieuKien, tham } = loChoHoSo(req.user);
      const ds = await query(
        `SELECT w.*, count(d.document_id)::int AS so_van_ban
           FROM work_files w
           LEFT JOIN work_file_documents d ON d.work_file_id = w.id
          WHERE ${dieuKien}
          GROUP BY w.id
          ORDER BY w.opened_at DESC, w.file_code`,
        tham,
      );
      res.json(ds.rows.map(h => ({ ...h, hetHanBaoQuan: hetHanBaoQuan(h) })));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/ho-so/:id", authenticate, async (req, res) => {
    try {
      const { hs, loi } = await hoSoDeSua(req.user, req.params.id, null);
      if (loi) return res.status(loi.ma).json({ error: loi.text });
      const vb = await query(
        `SELECT d.app_id, d.code_number, d.title_summary, d.document_direction,
                d.current_status, w.added_at
           FROM work_file_documents w JOIN documents d ON d.id = w.document_id
          WHERE w.work_file_id = $1 ORDER BY w.added_at`,
        [hs.id],
      );
      res.json({ ...hs, hetHanBaoQuan: hetHanBaoQuan(hs), vanBan: vb.rows });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/ho-so", authenticate, requireRole(...VAI_TRO_HO_SO), async (req, res) => {
    const { fileCode, title, note, retention, deptName } = req.body || {};
    if (!fileCode?.trim() || !title?.trim()) {
      return res.status(400).json({ error: "Phải có mã hồ sơ và tiêu đề" });
    }
    if (retention && !HAN_BAO_QUAN[retention]) {
      return res.status(400).json({
        error: `Thời hạn bảo quản phải là một trong ${Object.keys(HAN_BAO_QUAN).join(", ")}`,
      });
    }
    try {
      // Vai trò toàn cơ quan lập hồ sơ hộ phòng nào thì ghi phòng ấy; vai trò cấp
      // phòng luôn là phòng của chính mình, không cho tự khai sang phòng khác.
      const phong = ["vtdv", "ld"].includes(req.user.role)
        ? (deptName || req.user.dept || null)
        : (req.user.dept || null);
      const r = await query(
        `INSERT INTO work_files (file_code, title, note, dept_name, owner_name, owner_user_id, retention)
         VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, 'NAM_05')) RETURNING *`,
        [fileCode.trim(), title.trim(), note || null, phong,
         req.user.name || req.user.username, req.user.sub, retention || null],
      );
      res.status(201).json(r.rows[0]);
    } catch (error) {
      if (error.code === "23505") {
        return res.status(409).json({ error: `Mã hồ sơ "${fileCode}" đã dùng trong năm nay` });
      }
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/ho-so/:id/van-ban", authenticate, requireRole(...VAI_TRO_HO_SO), async (req, res) => {
    const { appId } = req.body || {};
    if (!appId) return res.status(400).json({ error: "Thiếu văn bản cần đưa vào hồ sơ" });
    try {
      // Chỉ hồ sơ ĐANG MỞ mới nhận thêm văn bản. Đã kết thúc mà vẫn nhét vào được thì
      // "kết thúc hồ sơ" không còn nghĩa gì, và bản nộp lưu khác bản đã chốt.
      const { hs, loi } = await hoSoDeSua(req.user, req.params.id, ["DANG_MO"]);
      if (loi) return res.status(loi.ma).json({ error: loi.text });
      const d = await timHoSoChoPhep(req.user, appId);
      if (d.loi) return res.status(d.loi.ma).json({ error: d.loi.text });
      await query(
        `INSERT INTO work_file_documents (work_file_id, document_id, added_by)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [hs.id, d.hang.id, req.user.sub],
      );
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.delete("/ho-so/:id/van-ban/:appId", authenticate, requireRole(...VAI_TRO_HO_SO), async (req, res) => {
    try {
      const { hs, loi } = await hoSoDeSua(req.user, req.params.id, ["DANG_MO"]);
      if (loi) return res.status(loi.ma).json({ error: loi.text });
      await query(
        `DELETE FROM work_file_documents
          WHERE work_file_id = $1
            AND document_id = (SELECT id FROM documents WHERE app_id = $2)`,
        [hs.id, req.params.appId],
      );
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  /**
   * Kết thúc hồ sơ.
   *
   * Hồ sơ rỗng không kết thúc được: hồ sơ không có văn bản nào là hồ sơ chưa từng
   * được lập; đóng nó lại chỉ tạo một dòng sổ trống mang thời hạn bảo quản.
   */
  app.post("/ho-so/:id/ket-thuc", authenticate, requireRole(...VAI_TRO_HO_SO), async (req, res) => {
    try {
      const { hs, loi } = await hoSoDeSua(req.user, req.params.id, ["DANG_MO"]);
      if (loi) return res.status(loi.ma).json({ error: loi.text });
      const dem = await query(
        "SELECT count(*)::int AS n FROM work_file_documents WHERE work_file_id = $1", [hs.id]);
      if (dem.rows[0].n === 0) {
        return res.status(409).json({ error: "Hồ sơ chưa có văn bản nào — chưa kết thúc được" });
      }
      await query(
        "UPDATE work_files SET status = 'KET_THUC', closed_at = CURRENT_DATE, updated_at = now() WHERE id = $1",
        [hs.id],
      );
      await recordSecurityAudit(req.user, hs.file_code, `Kết thúc hồ sơ (${dem.rows[0].n} văn bản)`, req, { action: "CLOSE_WORK_FILE", status: "success", entityType: "WORK_FILE" });
      res.json({ ok: true, soVanBan: dem.rows[0].n });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/ho-so/:id/nop-luu", authenticate, requireRole("vtdv", "vtpb", "ld", "admin"), async (req, res) => {
    try {
      const { hs, loi } = await hoSoDeSua(req.user, req.params.id, ["KET_THUC"]);
      if (loi) return res.status(loi.ma).json({ error: loi.text });
      await query("UPDATE work_files SET status = 'DA_NOP_LUU', updated_at = now() WHERE id = $1", [hs.id]);
      await recordSecurityAudit(req.user, hs.file_code, "Nộp lưu hồ sơ vào lưu trữ cơ quan", req, { action: "ARCHIVE_WORK_FILE", status: "success", entityType: "WORK_FILE" });
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  /**
   * Đề nghị tiêu hủy. Ba chốt chặn, vì tiêu hủy không quay lại được:
   *   1. Hồ sơ VĨNH VIỄN không bao giờ tiêu hủy.
   *   2. Chưa hết thời hạn bảo quản thì không đề nghị được.
   *   3. Người đề nghị KHÁC người duyệt (kiểm ở tuyến duyệt bên dưới) — Luật Lưu
   *      trữ đòi hội đồng xác định giá trị, tối thiểu phải là hai người.
   */
  app.post("/ho-so/:id/de-nghi-tieu-huy", authenticate,
    requireRole("vtdv", "vtpb", "ld", "admin"), async (req, res) => {
      const { lyDo } = req.body || {};
      if (!lyDo?.trim()) return res.status(400).json({ error: "Phải ghi lý do đề nghị tiêu hủy" });
      try {
        const { hs, loi } = await hoSoDeSua(req.user, req.params.id, ["DA_NOP_LUU"]);
        if (loi) return res.status(loi.ma).json({ error: loi.text });
        if (hs.retention === "VINH_VIEN") {
          return res.status(409).json({ error: "Hồ sơ bảo quản VĨNH VIỄN — không tiêu hủy" });
        }
        const het = hetHanBaoQuan(hs);
        if (!het || het > new Date()) {
          return res.status(409).json({
            error: `Chưa hết thời hạn bảo quản (${HAN_BAO_QUAN[hs.retention].nhan}`
              + `${het ? `, đến ${het.toLocaleDateString("vi-VN")}` : ""})`,
          });
        }
        await query(
          `UPDATE work_files SET status = 'CHO_TIEU_HUY', destroy_reason = $2,
                  destroy_decided_by = NULL, updated_at = now() WHERE id = $1`,
          [hs.id, `${req.user.name || req.user.username}: ${lyDo.trim()}`],
        );
        await recordSecurityAudit(req.user, hs.file_code, `Đề nghị tiêu hủy hồ sơ: ${lyDo.trim()}`, req, { action: "REQUEST_DESTROY_WORK_FILE", status: "success", entityType: "WORK_FILE" });
        res.json({ ok: true });
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });

  /**
   * Duyệt tiêu hủy.
   *
   * KHÔNG xoá hàng dữ liệu. Quyển sổ phải trả lời được "hồ sơ ấy đâu rồi" kể cả sau
   * khi tài liệu giấy đã hủy — xoá hàng là mất dấu hoàn toàn, và không còn gì chứng
   * minh việc tiêu hủy đã được ai duyệt.
   */
  app.post("/ho-so/:id/duyet-tieu-huy", authenticate, requireRole("ld", "admin"), async (req, res) => {
    const { dongY } = req.body || {};
    try {
      const { hs, loi } = await hoSoDeSua(req.user, req.params.id, ["CHO_TIEU_HUY"]);
      if (loi) return res.status(loi.ma).json({ error: loi.text });
      // Chặn TỰ DUYỆT, nhưng KHÔNG chặn tự RÚT.
      //
      // Hai việc khác hẳn nhau: tự duyệt là một người tự quyết tiêu hủy, còn tự rút
      // chỉ đưa hồ sơ về nguyên trạng. Chặn cả hai thì lãnh đạo tự đề nghị xong sẽ
      // kẹt vĩnh viễn ở CHO_TIEU_HUY — không ai duyệt được, cũng không ai huỷ được,
      // và hồ sơ nằm chết ở một trạng thái không lối ra.
      const nguoiXin = nguoiDeNghi(hs);
      if (dongY && nguoiXin && nguoiXin === (req.user.name || req.user.username)) {
        await recordSecurityAudit(req.user, hs.file_code,
          "Từ chối tự duyệt tiêu hủy hồ sơ do chính mình đề nghị", req);
        return res.status(403).json({
          error: "Người đề nghị tiêu hủy không tự duyệt được — cần người khác duyệt",
        });
      }
      if (!dongY) {
        await query(
          "UPDATE work_files SET status = 'DA_NOP_LUU', destroy_reason = NULL, updated_at = now() WHERE id = $1",
          [hs.id],
        );
        await recordSecurityAudit(req.user, hs.file_code, "Không duyệt tiêu hủy hồ sơ", req, { action: "REJECT_DESTROY_WORK_FILE", status: "success", entityType: "WORK_FILE" });
        return res.json({ ok: true, trangThai: "DA_NOP_LUU" });
      }
      await query(
        `UPDATE work_files SET status = 'DA_TIEU_HUY', destroyed_at = now(),
                destroy_decided_by = $2, updated_at = now() WHERE id = $1`,
        [hs.id, req.user.name || req.user.username],
      );
      await recordSecurityAudit(req.user, hs.file_code,
        `Duyệt tiêu hủy hồ sơ — ${hs.destroy_reason || ""}`, req, { action: "APPROVE_DESTROY_WORK_FILE", status: "warning", entityType: "WORK_FILE" });
      res.json({ ok: true, trangThai: "DA_TIEU_HUY" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
}
