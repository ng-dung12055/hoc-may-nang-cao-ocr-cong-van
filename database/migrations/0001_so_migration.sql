-- Bước đầu tiên của sổ migration.
--
-- Bước này KHÔNG đổi lược đồ. Nó chỉ đánh mốc: mọi thứ có trước nó nằm trong
-- 01_schema.sql và 02_nang_cap.sql, hai tệp đó vẫn chạy và vẫn lũy đẳng. Từ đây trở
-- đi, mỗi thay đổi lược đồ là một tệp đánh số, có mã băm và có đường lùi.
--
-- Đánh mốc bằng một bảng ghi chú thay vì để bước rỗng: một migration không làm gì
-- nhìn giống hệt một migration bị quên viết nội dung.
CREATE TABLE IF NOT EXISTS schema_baseline (
  id         integer PRIMARY KEY DEFAULT 1,
  ghi_chu    text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT schema_baseline_mot_dong CHECK (id = 1)
);
INSERT INTO schema_baseline (id, ghi_chu)
VALUES (1, 'Mốc nền: 01_schema.sql + 02_nang_cap.sql. Từ 0002 trở đi dùng sổ migration.')
ON CONFLICT (id) DO NOTHING;
