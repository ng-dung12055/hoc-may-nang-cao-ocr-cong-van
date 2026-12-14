-- Mỗi công văn chỉ được có MỘT phòng chủ trì.
--
-- Tuyến chuyển xử lý dựng phòng chủ trì mới mà không hạ phòng cũ, nên chuyển
-- A→B rồi B→C để lại HAI dòng CHU_TRI cùng lúc. Tuyến đọc lấy phòng chủ trì bằng
-- `find(vai_tro === 'CHU_TRI')` — nhặt đúng dòng nào là tuỳ thứ tự Postgres trả
-- về, nên hồ sơ có thể báo phòng B đang chủ trì trong khi việc đã sang phòng C.
-- Sai phòng xử lý trên một công văn đến là sai chỗ chịu trách nhiệm.
--
-- Hai việc ở đây:
--   1. Dọn những dòng thừa đã sinh ra (đo được: 3 hồ sơ có 2 phòng chủ trì).
--   2. Dựng CHỈ MỤC DUY NHẤT để lỗi này không quay lại được bằng đường nào khác —
--      quên `await`, một tuyến mới viết sau, hay sửa tay trên database.
--
-- Giữ lại dòng nào: dòng khớp `documents.assigned_dept_name`, vì đó là phòng mà cả
-- hệ thống còn lại đang coi là đang giữ hồ sơ. Không khớp dòng nào thì giữ dòng mới
-- nhất — chuyển xử lý là chuỗi nối tiếp nên dòng cuối là đích thật.
--
-- Dấu vết "hồ sơ từng qua phòng nào" KHÔNG mất khi xoá: nó nằm ở document_transfers,
-- đúng chỗ của nó.
DELETE FROM document_departments d
 WHERE d.vai_tro = 'CHU_TRI'
   AND d.id <> (
     SELECT g.id FROM document_departments g
       JOIN documents t ON t.id = g.document_id
      WHERE g.document_id = d.document_id AND g.vai_tro = 'CHU_TRI'
      ORDER BY (g.dept_name IS NOT DISTINCT FROM t.assigned_dept_name) DESC,
               g.created_at DESC, g.id DESC
      LIMIT 1);

CREATE UNIQUE INDEX IF NOT EXISTS document_departments_mot_chu_tri
    ON document_departments (document_id)
 WHERE vai_tro = 'CHU_TRI';
