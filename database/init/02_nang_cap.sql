-- ===========================================================================
-- NÂNG CẤP LƯỢC ĐỒ — chạy được nhiều lần, không hỏng gì
-- ===========================================================================
-- Tệp này có HAI nơi gọi, và đó là chủ đích:
--
--   1. Database SẠCH — Postgres tự chạy cả thư mục /docker-entrypoint-initdb.d
--      theo thứ tự tên tệp, nên 01_schema.sql xong thì tới tệp này.
--   2. Database ĐÃ CÓ DỮ LIỆU — API đọc và chạy tệp này mỗi lần khởi động
--      (chayMigration trong services/api/src/server.js).
--
-- VÌ SAO PHẢI LÀM VẬY. Postgres CHỈ chạy thư mục init khi thư mục dữ liệu còn
-- rỗng. Trước đây các câu ALTER này nằm ở cuối 01_schema.sql, nên máy nào cài mới
-- thì có cột, còn bản đang chạy thì KHÔNG BAO GIỜ có — mà không báo lỗi gì lúc
-- triển khai. Nó chỉ lộ ra khi người dùng bấm vào màn hình liên quan và nhận HTTP
-- 500. Đúng cách đó đã làm hỏng thật trên bản chạy: `GET /api/notifications` trả
-- "column recipient_dept does not exist" ở MỌI trang, và `GET /api/departments`
-- trả "column d.description does not exist".
--
-- QUY TẮC KHI SỬA TỆP NÀY:
--   · Mỗi câu lệnh phải chạy lại được nhiều lần mà không hỏng (IF NOT EXISTS,
--     ON CONFLICT DO NOTHING, DELETE ... WHERE). API chạy nó ở MỌI lần khởi động.
--   · Không dùng khối $$ ... $$ (hàm, DO block): bộ tách câu lệnh phía API tách
--     theo dấu chấm phẩy, gặp $$ nó sẽ dừng và báo lỗi thay vì tách sai.
--   · Thêm cột mới thì viết vào ĐÂY, đừng viết vào 01_schema.sql — tệp kia chỉ
--     dành cho database sạch.

SET search_path TO qlcv, public;

-- Số sổ là bản ghi gốc: không được trùng trong cùng năm (quy tắc 5 và 10 mục 7).
-- Chỉ tạo được trên database sạch; database đã có dữ liệu trùng cần dọn trước.
ALTER TABLE document_book_counters ADD COLUMN IF NOT EXISTS counter_key varchar(32);
ALTER TABLE document_book_counters ALTER COLUMN document_book_id DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_book_counter_key
    ON document_book_counters (year, counter_key) WHERE counter_key IS NOT NULL;

-- Phòng ban là nguồn sự thật duy nhất cho cơ cấu tổ chức (thay danh sách localStorage)
ALTER TABLE departments ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE departments ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE departments ADD COLUMN IF NOT EXISTS dept_type varchar(32);
ALTER TABLE departments ADD COLUMN IF NOT EXISTS email varchar(160);
ALTER TABLE departments ADD COLUMN IF NOT EXISTS phone varchar(40);
ALTER TABLE departments ADD COLUMN IF NOT EXISTS extension varchar(16);
ALTER TABLE departments ADD COLUMN IF NOT EXISTS address varchar(240);
ALTER TABLE departments ADD COLUMN IF NOT EXISTS established_date varchar(20);
ALTER TABLE departments ADD COLUMN IF NOT EXISTS functions text[];

-- Thông báo mang thêm phòng nhận: văn thư phòng A không nhận thông báo của phòng B
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS recipient_dept varchar(160);

-- Khối thể thức công văn do OCR phân vùng theo toạ độ khung chữ
ALTER TABLE documents ADD COLUMN IF NOT EXISTS content_layout jsonb;

-- Nội dung công văn đến vào hệ thống bằng đường nào. Ba đường cho ra ba mức tin cậy
-- KHÁC HẲN nhau, mà khi đã vào sổ rồi thì nhìn bản ghi không phân biệt được nữa:
--
--   DIRECT_TEXT  lấy thẳng lớp chữ trong PDF/DOCX — đúng từng ký tự, không có sai số
--   HYBRID       tệp nhiều trang, phần lấy thẳng phần phải nhận dạng
--   OCR          máy đoán chữ từ ảnh — luôn có xác suất sai
--   MANUAL       văn thư gõ tay, không qua máy
--
-- Thiếu cột này thì hậu kiểm không trả lời được câu quan trọng nhất: một chỗ sai
-- trong sổ là do OCR đọc trượt, hay do người gõ nhầm. Cũng không tách được mẫu để
-- đo CER cho đúng — trộn cả bản lấy thẳng vào thì con số đẹp lên một cách vô nghĩa.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS processing_method varchar(20);
ALTER TABLE documents ADD COLUMN IF NOT EXISTS pages_direct_text integer;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS pages_total integer;

-- Kết quả xác minh chữ ký số PAdES của tệp công văn ĐẾN, chốt tại lúc tiếp nhận.
--
--   NGUYEN_VEN           tệp còn nguyên như lúc ký
--   DA_SUA               nội dung đã bị sửa sau khi ký
--   KHONG_HOP_LE         chữ ký không khớp chứng thư
--   KHONG_XAC_MINH_DUOC  không đủ dữ liệu để kết luận
--   NULL                 tệp không có chữ ký nhúng
--
-- Lưu lại chứ không chỉ hiện lên màn tiếp nhận rồi thôi. Hai lý do: hàng đợi "chữ
-- ký có vấn đề" phải lọc được trên cả sổ, và kết quả xác minh là bằng chứng tại
-- thời điểm tiếp nhận — về sau tệp có bị thay thì vẫn còn cái để đối chiếu.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS pades_status varchar(24);
ALTER TABLE documents ADD COLUMN IF NOT EXISTS pades_signer varchar(255);
ALTER TABLE documents ADD COLUMN IF NOT EXISTS pades_ca varchar(255);
ALTER TABLE documents ADD COLUMN IF NOT EXISTS pades_note text;

-- ------------------------------------------------------------------
-- Công văn MẬT và công văn ĐÍCH DANH
-- ------------------------------------------------------------------
-- Hai thứ khác nhau và trước đây bị gộp làm một ("phong bì mật"):
--
--   MẬT       độ mật của NỘI DUNG. Ai được đọc phụ thuộc quyền tiếp cận độ mật.
--             Có thể mật mà vẫn gửi cho cả một phòng.
--   ĐÍCH DANH gửi cho ĐÚNG MỘT NGƯỜI. Không liên quan gì tới độ mật — một giấy
--             mời họp không mật vẫn có thể đích danh, và chỉ người đó được bóc.
--
-- Gộp lại thì không diễn đạt được "mật nhưng gửi cả phòng", cũng không chặn được
-- người khác mở phong bì đích danh không mật.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS is_addressee_only boolean NOT NULL DEFAULT false;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS addressee_name varchar(160);
ALTER TABLE documents ADD COLUMN IF NOT EXISTS addressee_user_id uuid REFERENCES users (id);

-- Phong bì còn niêm phong là bằng chứng nội dung chưa ai xem. Ghi lại tình trạng
-- lúc nhận: rách niêm phong mà vẫn ghi sổ bình thường thì mất luôn dấu vết.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS envelope_no varchar(60);
ALTER TABLE documents ADD COLUMN IF NOT EXISTS seal_status varchar(24);
ALTER TABLE documents ADD COLUMN IF NOT EXISTS delivered_by varchar(160);

-- Chuỗi bàn giao: ai giao cho ai, lúc nào, người nhận đã xác nhận chưa.
--
-- Bảng riêng chứ không phải vài cột trên documents, vì một phong bì có thể qua
-- nhiều chặng (bưu tá -> văn thư đơn vị -> văn thư phòng -> người nhận) và mỗi
-- chặng đều phải giữ được. Nhét vào cột thì chỉ còn chặng cuối, tức mất đúng cái
-- mà "chuỗi bàn giao" sinh ra để chứng minh.
CREATE TABLE IF NOT EXISTS document_handovers (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id    uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    from_user_id   uuid REFERENCES users (id),
    from_name      varchar(160) NOT NULL,
    to_user_id     uuid REFERENCES users (id),
    to_name        varchar(160) NOT NULL,
    handed_at      timestamptz NOT NULL DEFAULT now(),
    received_at    timestamptz,
    received_note  text,
    -- CHO_NHAN: đã giao, người nhận chưa xác nhận. DA_NHAN: đã xác nhận.
    -- TU_CHOI: người nhận từ chối (sai người, phong bì rách...).
    status         varchar(16) NOT NULL DEFAULT 'CHO_NHAN'
                   CHECK (status IN ('CHO_NHAN', 'DA_NHAN', 'TU_CHOI')),
    note           text,
    created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_handovers_document ON document_handovers (document_id);
-- Hàng đợi "chờ bàn giao" lọc theo đúng hai cột này nên đánh chỉ mục cùng nhau
CREATE INDEX IF NOT EXISTS idx_handovers_cho_nhan ON document_handovers (to_user_id, status)
    WHERE status = 'CHO_NHAN';

-- Bỏ chức năng tự đăng xuất khi không thao tác. Giữ lại dòng cấu hình này thì màn
-- Cấu hình hệ thống có một ô chỉnh được mà không điều khiển gì — đúng loại công tắc
-- trang trí đã dọn đi trước đó. Phiên vẫn hết hạn sau 8 giờ theo thời hạn của JWT.
DELETE FROM system_settings WHERE key = 'session_timeout';

-- Màn Cấu hình hệ thống in chính cột applies_to để chứng minh "công tắc này nối vào
-- đâu". Hai khoá dưới đây từng khai sai chỗ dùng (LoginPage không hề đọc chúng),
-- nên nắn lại cho khớp mã nguồn thật.
UPDATE system_settings
   SET applies_to  = 'src/app/components/layout/AppLayout.tsx',
       description = 'Tên hiển thị trên thanh tiêu đề của ứng dụng.'
 WHERE key = 'sys_name';

UPDATE system_settings
   SET applies_to  = 'services/api/src/signedPdf.js, AppLayout, PublishedDocumentDetail',
       description = 'Tên cơ quan ban hành, in trên bản PDF công văn đã ký và trên bản đọc văn bản đã phát hành.'
 WHERE key = 'org_name';

-- Kết quả kiểm tệp lúc tải lên. Kiểu tệp lấy từ NỘI DUNG THẬT chứ không từ đuôi
-- tệp hay từ Content-Type do trình duyệt khai — cả hai thứ đó đều do người tải lên
-- tự đặt. Tệp NGHI_NGO vẫn lưu để không mất bản gốc, nhưng không cho mở thẳng.
ALTER TABLE document_files ADD COLUMN IF NOT EXISTS scan_status varchar(16);
ALTER TABLE document_files ADD COLUMN IF NOT EXISTS scan_note text;
ALTER TABLE document_files ADD COLUMN IF NOT EXISTS detected_type varchar(24);

-- ------------------------------------------------------------------
-- NHẬT KÝ KIỂM TOÁN CHỐNG SỬA — chuỗi băm nối tiếp
-- ------------------------------------------------------------------
-- Mỗi dòng mang mã băm của dòng trước, nên sửa hay xoá một dòng ở giữa là làm gãy
-- chuỗi từ chỗ đó trở đi và phép kiểm chỉ ra ngay dòng đầu tiên bị gãy.
--
-- NÓI RÕ GIỚI HẠN, vì đây là chỗ rất dễ tưởng nhầm là đã an toàn tuyệt đối:
-- người có quyền ghi vào database VẪN có thể tính lại toàn bộ chuỗi sau khi sửa.
-- Chuỗi băm chỉ biến việc sửa lén thành việc phải sửa TẤT CẢ các dòng sau đó, và
-- chỉ thật sự phát hiện được nếu mã băm của dòng cuối được chốt định kỳ ra NGOÀI
-- database (xem scripts/sao-luu.sh — bản sao lưu có ghi lại mốc này).
--
-- Đặt ở tầng TRIGGER chứ không ở tầng ứng dụng: mối đe doạ ở đây chính là người
-- sửa thẳng vào database, mà cách đó thì bỏ qua toàn bộ mã Node.
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS prev_hash text;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS entry_hash text;

-- Mắt xích cuối giữ ở BẢNG RIÊNG chứ không dò lại bảng nhật ký, vì hai lý do:
--
--   1. Dòng cũ có trước khi bật chuỗi thì entry_hash rỗng — dò "dòng mới nhất" sẽ
--      vớ phải chúng và chuỗi khởi động lại từ GOC mỗi lần.
--   2. Chèn nhiều dòng trong MỘT câu lệnh thì trigger BEFORE INSERT của dòng sau
--      không nhìn thấy dòng trước (cùng ảnh chụp dữ liệu), nên cả loạt cùng nối
--      vào một mắt xích. Đã đo đúng như vậy: ba dòng chèn một lần thì cả ba đều
--      mang prev_hash = GOC. Bảng riêng thì mỗi lần ghi là một lệnh UPDATE, và
--      lệnh sau nhìn thấy lệnh trước.
CREATE TABLE IF NOT EXISTS audit_chain_head (
    id         integer PRIMARY KEY CHECK (id = 1),
    entry_hash text NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO audit_chain_head (id, entry_hash) VALUES (1, 'GOC') ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION qlcv.noi_chuoi_audit() RETURNS trigger AS '
DECLARE
  bam_truoc text;
BEGIN
  -- Khoá theo giao dịch để hai lượt ghi cùng lúc không cùng đọc ra một mắt xích
  -- rồi cùng nối vào đó, tạo ra hai nhánh mà phép kiểm sẽ báo là gãy.
  PERFORM pg_advisory_xact_lock(918273645);
  SELECT entry_hash INTO bam_truoc FROM qlcv.audit_chain_head WHERE id = 1;
  NEW.prev_hash := COALESCE(bam_truoc, ''GOC'');
  NEW.entry_hash := encode(sha256(convert_to(
      COALESCE(NEW.prev_hash, '''') || ''|'' || COALESCE(NEW.app_id, '''') || ''|'' ||
      COALESCE(NEW.sort_key::text, '''') || ''|'' || COALESCE(NEW.actor_name, '''') || ''|'' ||
      COALESCE(NEW.action, '''') || ''|'' || COALESCE(NEW.entity_type, '''') || ''|'' ||
      COALESCE(NEW.entity_id, '''') || ''|'' || COALESCE(NEW.detail, '''') || ''|'' ||
      COALESCE(NEW.status, '''') || ''|'' || COALESCE(NEW.user_id::text, '''') || ''|'' ||
      COALESCE(NEW.ip_address::text, ''''), ''UTF8'')), ''hex'');
  UPDATE qlcv.audit_chain_head SET entry_hash = NEW.entry_hash, updated_at = now() WHERE id = 1;
  RETURN NEW;
END;
' LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_noi_chuoi_audit ON audit_logs;
CREATE TRIGGER trg_noi_chuoi_audit BEFORE INSERT ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION qlcv.noi_chuoi_audit();

-- Toàn văn OCR THÔ, giữ nguyên như máy đọc ra, tách khỏi bản văn thư đã sửa.
--
-- Sửa đè lên bản gốc thì mất hai thứ cùng lúc: không hậu kiểm được máy đọc sai chỗ
-- nào, và không đo được CER nữa vì "bản chuẩn" đã bị trộn với bản người sửa. Giữ cả
-- hai thì con số chất lượng OCR vẫn đo được sau nhiều năm vận hành.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS content_text_raw text;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS content_edited_by varchar(160);
ALTER TABLE documents ADD COLUMN IF NOT EXISTS content_edited_at timestamptz;

-- ------------------------------------------------------------------
-- QUAN HỆ GIỮA CÁC VĂN BẢN
-- ------------------------------------------------------------------
-- Một bảng chung thay vì rải cột trên documents, vì các quan hệ này đều cùng hình
-- dạng "văn bản A ứng với văn bản B vì lý do X", và số loại quan hệ còn tăng.
-- Rải cột thì mỗi loại mới lại phải ALTER TABLE, mà truy vấn "hồ sơ này liên quan
-- tới những văn bản nào" phải hợp nhất hàng chục cột.
--
--   TRA_LOI     công văn đi này trả lời công văn đến kia
--   THU_HOI     văn bản này là thông báo thu hồi văn bản kia
--   DINH_CHINH  văn bản này đính chính văn bản kia
--   THAY_THE    văn bản này thay thế văn bản kia
--   LIEN_QUAN   liên quan chung, không thuộc ba loại trên
CREATE TABLE IF NOT EXISTS document_relations (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    from_doc_id  uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    to_doc_id    uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    relation     varchar(16) NOT NULL
                 CHECK (relation IN ('TRA_LOI', 'THU_HOI', 'DINH_CHINH', 'THAY_THE', 'LIEN_QUAN')),
    note         text,
    created_by   uuid REFERENCES users (id),
    created_at   timestamptz NOT NULL DEFAULT now(),
    -- Cùng một cặp và cùng một loại thì chỉ ghi một lần
    CONSTRAINT uq_relation UNIQUE (from_doc_id, to_doc_id, relation),
    -- Văn bản không tự liên quan tới chính nó
    CONSTRAINT chk_khac_nhau CHECK (from_doc_id <> to_doc_id)
);
CREATE INDEX IF NOT EXISTS idx_relations_from ON document_relations (from_doc_id);
CREATE INDEX IF NOT EXISTS idx_relations_to ON document_relations (to_doc_id);

-- THU HỒI công văn đã phát hành.
--
-- Theo Nghị định 30/2020/NĐ-CP, thu hồi phải có văn bản thông báo thu hồi — nên hệ
-- thống KHÔNG cho thu hồi bằng một cú bấm rồi thôi: phải ghi lý do, và chỗ trỏ tới
-- văn bản thông báo nằm ở bảng quan hệ trên (loại THU_HOI).
--
-- Bản đã phát hành KHÔNG bị xoá hay sửa. Thu hồi là ghi thêm một sự kiện lên trên,
-- vì bản gốc đã ra khỏi đơn vị và tồn tại ở nơi khác rồi — xoá nó trong sổ chỉ làm
-- sổ không khớp thực tế.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS recall_status varchar(16)
    CHECK (recall_status IS NULL OR recall_status IN ('DA_THU_HOI', 'DA_DINH_CHINH', 'DA_THAY_THE'));
ALTER TABLE documents ADD COLUMN IF NOT EXISTS recall_reason text;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS recalled_at timestamptz;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS recalled_by varchar(160);

-- XIN GIA HẠN xử lý.
--
-- Giả định (ghi rõ vì chưa biết quy trình thật của đơn vị): người xử lý xin, TRƯỞNG
-- PHÒNG duyệt — cùng cấp đã giao việc thì cũng là cấp cho thêm hạn. Nếu đơn vị bạn
-- để Lãnh đạo duyệt thì đổi ở assertCanSaveDocument, dữ liệu không phải đổi.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS extension_status varchar(16)
    CHECK (extension_status IS NULL OR extension_status IN ('CHO_DUYET', 'DA_DUYET', 'TU_CHOI'));
ALTER TABLE documents ADD COLUMN IF NOT EXISTS extension_days integer;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS extension_reason text;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS extension_requested_by varchar(160);
ALTER TABLE documents ADD COLUMN IF NOT EXISTS extension_decided_by varchar(160);

-- ============================================================ HỒ SƠ CÔNG VIỆC
--
-- Nghị định 30/2020/NĐ-CP điều 28-31 và Luật Lưu trữ: công văn không đứng lẻ mà
-- được LẬP THÀNH HỒ SƠ theo vụ việc — một hồ sơ gom công văn đến, các bản trả lời,
-- quyết định liên quan, rồi đóng lại và nộp lưu.
--
-- Không dùng lại bảng document_relations cho việc này. Quan hệ là cạnh giữa hai văn
-- bản; hồ sơ là một THỰC THỂ có vòng đời riêng (mở → kết thúc → nộp lưu → hết hạn →
-- tiêu hủy), có thời hạn bảo quản và có người chịu trách nhiệm. Nhồi nó vào bảng
-- quan hệ thì không có chỗ nào treo được thời hạn bảo quản.
CREATE TABLE IF NOT EXISTS work_files (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_code     varchar(100) NOT NULL,
  title         varchar(500) NOT NULL,
  note          text,
  dept_name     varchar(200),
  owner_name    varchar(160),
  owner_user_id uuid REFERENCES users(id),
  opened_at     date NOT NULL DEFAULT CURRENT_DATE,
  closed_at     date,

  -- Thời hạn bảo quản theo Thông tư 10/2022/TT-BNV. VINH_VIEN không bao giờ tiêu hủy.
  retention     varchar(16) NOT NULL DEFAULT 'NAM_05'
    CHECK (retention IN ('VINH_VIEN', 'NAM_70', 'NAM_20', 'NAM_10', 'NAM_05')),

  -- Vòng đời. Tiêu hủy KHÔNG xoá hàng: quyển sổ phải trả lời được "hồ sơ ấy đâu
  -- rồi" kể cả sau khi tài liệu giấy đã hủy, nếu không thì mất dấu hoàn toàn.
  status        varchar(16) NOT NULL DEFAULT 'DANG_MO'
    CHECK (status IN ('DANG_MO', 'KET_THUC', 'DA_NOP_LUU', 'CHO_TIEU_HUY', 'DA_TIEU_HUY')),

  destroy_reason   text,
  destroy_decided_by varchar(160),
  destroyed_at     timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Mã hồ sơ duy nhất trong cùng năm mở, giống cách sổ công văn đánh số.
CREATE UNIQUE INDEX IF NOT EXISTS work_files_ma_theo_nam
  ON work_files (file_code, EXTRACT(YEAR FROM opened_at));

-- Một văn bản nằm được trong nhiều hồ sơ (công văn đến có thể vừa thuộc vụ việc
-- vừa thuộc hồ sơ theo dõi chuyên đề), nên là quan hệ nhiều-nhiều.
CREATE TABLE IF NOT EXISTS work_file_documents (
  work_file_id uuid NOT NULL REFERENCES work_files(id) ON DELETE CASCADE,
  document_id  uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  added_at     timestamptz NOT NULL DEFAULT now(),
  added_by     uuid REFERENCES users(id),
  PRIMARY KEY (work_file_id, document_id)
);
CREATE INDEX IF NOT EXISTS work_file_documents_theo_van_ban ON work_file_documents (document_id);
-- ============================================ THEO DÕI NƠI NHẬN VÀ PHÁT HÀNH
--
-- Nghị định 30/2020/NĐ-CP: "Nơi nhận" là một DANH SÁCH, và văn thư phải theo dõi
-- được từng nơi đã phát chưa, phát bằng đường nào, nơi nào đã xác nhận nhận được.
-- Trước đây hệ thống chỉ có một ô chữ `recipient_name` trên hàng documents — trả lời
-- được "gửi cho ai" nhưng không trả lời được "nơi nào chưa nhận".
--
-- Dùng lại bảng document_recipients có sẵn trong lược đồ gốc thay vì dựng bảng thứ
-- sáu. Bảng ấy đang RỖNG và không mã nào chạm tới, nhưng đúng là khái niệm này —
-- để nó chết rồi đặt cạnh một bảng mới cùng nghĩa là cách chắc chắn nhất để sau này
-- có người ghi vào nhầm bảng.
--
-- Hình dạng cũ chỉ chứa được nơi nhận NỘI BỘ (theo khoá ngoại org/phòng/người), mà
-- nơi nhận công văn đi phần lớn là cơ quan ngoài, chỉ có tên. Nên nới ràng buộc:
-- hoặc trỏ tới một thực thể trong hệ thống, hoặc ghi tên tự do — nhưng phải có một
-- trong hai, không cho dòng trống.

ALTER TABLE document_recipients ADD COLUMN IF NOT EXISTS recipient_name varchar(300);
ALTER TABLE document_recipients ADD COLUMN IF NOT EXISTS channel varchar(16)
    NOT NULL DEFAULT 'DIEN_TU';
ALTER TABLE document_recipients ADD COLUMN IF NOT EXISTS delivery_status varchar(16)
    NOT NULL DEFAULT 'CHUA_GUI';
ALTER TABLE document_recipients ADD COLUMN IF NOT EXISTS sent_at timestamptz;
ALTER TABLE document_recipients ADD COLUMN IF NOT EXISTS sent_by varchar(160);
ALTER TABLE document_recipients ADD COLUMN IF NOT EXISTS confirmed_by varchar(160);

-- recipient_type cũ bắt buộc là ORGANIZATION/DEPARTMENT/USER; thêm EXTERNAL cho cơ
-- quan ngoài hệ thống, và cho phép để trống khi chỉ có tên.
ALTER TABLE document_recipients DROP CONSTRAINT IF EXISTS document_recipients_recipient_type_check;
ALTER TABLE document_recipients ALTER COLUMN recipient_type DROP NOT NULL;
ALTER TABLE document_recipients ADD CONSTRAINT document_recipients_recipient_type_check
    CHECK (recipient_type IS NULL OR recipient_type IN ('ORGANIZATION', 'DEPARTMENT', 'USER', 'EXTERNAL'));

-- Ràng buộc cũ đòi ĐÚNG MỘT khoá ngoại khác NULL, nên không ghi được nơi nhận ngoài.
-- Thay bằng: có tên, hoặc có đúng một khoá ngoại.
-- Tên thật của ràng buộc trong lược đồ gốc là chk_recipient_exactly_one. Bản đầu
-- tôi đoán tên là chk_recipient_single_target nên lệnh drop không làm gì, và mọi
-- lần ghi nơi nhận ngoài đều vỡ ở tầng database — sai kiểu im lặng cho tới lúc chạy.
ALTER TABLE document_recipients DROP CONSTRAINT IF EXISTS chk_recipient_exactly_one;
ALTER TABLE document_recipients DROP CONSTRAINT IF EXISTS chk_recipient_single_target;
ALTER TABLE document_recipients DROP CONSTRAINT IF EXISTS chk_noi_nhan_co_dinh_danh;
ALTER TABLE document_recipients ADD CONSTRAINT chk_noi_nhan_co_dinh_danh CHECK (
  recipient_name IS NOT NULL
  OR (((recipient_org_id IS NOT NULL)::integer
     + (recipient_department_id IS NOT NULL)::integer
     + (recipient_user_id IS NOT NULL)::integer) = 1)
);

ALTER TABLE document_recipients DROP CONSTRAINT IF EXISTS document_recipients_channel_check;
ALTER TABLE document_recipients ADD CONSTRAINT document_recipients_channel_check
    CHECK (channel IN ('DIEN_TU', 'BAN_GIAY', 'BUU_CHINH', 'TRUC_TIEP'));

-- CHUA_GUI -> DA_GUI -> DA_NHAN. Thêm KHONG_GUI_DUOC cho nơi trả lại / sai địa chỉ:
-- bỏ trạng thái này thì văn thư phải để nó mãi ở "chưa gửi", và sổ không phân biệt
-- được "chưa làm" với "đã làm nhưng không tới nơi".
ALTER TABLE document_recipients DROP CONSTRAINT IF EXISTS document_recipients_delivery_status_check;
ALTER TABLE document_recipients ADD CONSTRAINT document_recipients_delivery_status_check
    CHECK (delivery_status IN ('CHUA_GUI', 'DA_GUI', 'DA_NHAN', 'KHONG_GUI_DUOC'));

CREATE INDEX IF NOT EXISTS document_recipients_theo_van_ban ON document_recipients (document_id);

-- ================================================== THU HỒI CHỨNG THƯ SỐ
--
-- Phép kiểm lúc ký đã chặn chứng thư bị thu hồi từ trước (chuKySo.js), nhưng không
-- có tuyến nào đặt được `is_revoked`, và cũng không có chỗ ghi VÌ SAO. Thu hồi mà
-- không ghi lý do thì sổ chứng thư không trả lời được câu quan trọng nhất: khoá bị
-- lộ, hay người ký nghỉ việc, hay chỉ là đổi máy.
ALTER TABLE certificates ADD COLUMN IF NOT EXISTS revoke_reason text;

-- ============================================== BỎ CÁC BẢNG CHƯA BAO GIỜ DÙNG
--
-- Bốn bảng này có trong lược đồ gốc nhưng chưa từng có một dòng nào và không mã nào
-- tham chiếu tới — đã kiểm cả `services/` lẫn `src/`, và không ràng buộc khoá ngoại
-- nào trỏ tới hay trỏ đi.
--
-- Để lại thì tệ hơn là bỏ: người đọc lược đồ sau này thấy `workflow_instances` sẽ
-- tưởng quy trình chạy bằng máy trạng thái, rồi đi tìm mã vận hành nó — mã ấy không
-- tồn tại. Quy trình thật nằm ở `documents.current_status` cùng bảng
-- `document_workflow_history`.
--
-- `outbox_events` và `processed_messages` là khuôn mẫu outbox cho hàng đợi thông
-- điệp; hệ thống này chạy một tiến trình, không có hàng đợi nào.
-- Hai bảng ĐANG SỐNG (approvals, assignments) mang cột workflow_step_id trỏ tới
-- workflow_steps. Đã đo trước khi bỏ: 42 hàng approvals và 24 hàng assignments, và
-- CẢ HAI cột đều 0 giá trị — chưa từng có ai ghi vào. Bỏ cột trước, rồi mới bỏ bảng.
--
-- Không dùng DROP ... CASCADE: cascade sẽ tự gỡ mọi thứ phụ thuộc mà không nói ra
-- nó vừa gỡ những gì, nên nếu một cột nào đó thật sự có dữ liệu thì mất luôn mà
-- không ai biết. Gỡ tay từng cái là cách duy nhất để nhìn thấy phạm vi.
ALTER TABLE approvals DROP COLUMN IF EXISTS workflow_step_id;
ALTER TABLE assignments DROP COLUMN IF EXISTS workflow_step_id;

DROP TABLE IF EXISTS workflow_steps;
DROP TABLE IF EXISTS workflow_instances;
DROP TABLE IF EXISTS outbox_events;
DROP TABLE IF EXISTS processed_messages;

-- ================================================ HOÀN THIỆN CHỨNG THƯ SỐ
--
-- Mức tin cậy. Hệ thống hiện phát chứng thư TỰ CẤP cho mục đích trình diễn; một
-- chứng thư do CA nhà nước cấp và một chứng thư tự ký có giá trị pháp lý khác hẳn
-- nhau, nên sổ phải phân biệt được. Không phân biệt thì màn xác minh nói "hợp lệ"
-- cho cả hai, và người đọc hiểu thành "có giá trị pháp lý" cho cả hai.
ALTER TABLE certificates ADD COLUMN IF NOT EXISTS trust_level varchar(16)
    NOT NULL DEFAULT 'SELF_SIGNED';
ALTER TABLE certificates DROP CONSTRAINT IF EXISTS certificates_trust_level_check;
ALTER TABLE certificates ADD CONSTRAINT certificates_trust_level_check
    CHECK (trust_level IN ('SELF_SIGNED', 'TRUSTED', 'UNTRUSTED'));

-- Chuỗi chứng thư (PEM nối tiếp, từ chứng thư con lên CA gốc). Lưu nguyên văn chứ
-- không tách sẵn: đối chiếu chuỗi tin cậy là việc về sau, còn mất bản gốc thì không
-- dựng lại được.
ALTER TABLE certificates ADD COLUMN IF NOT EXISTS chain_pem text;

-- Lịch sử vòng đời chứng thư: cấp, gia hạn, thay khóa, thu hồi.
--
-- Tách bảng riêng chứ không thêm cột: một chứng thư có thể gia hạn nhiều lần và
-- thay khóa nhiều lần, nhồi vào cột thì chỉ giữ được lần cuối — mà câu hỏi cần trả
-- lời khi có tranh chấp là "lúc ký văn bản đó, chứng thư đang ở tình trạng nào".
CREATE TABLE IF NOT EXISTS certificate_events (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_id uuid NOT NULL REFERENCES certificates(id) ON DELETE CASCADE,
  event_type     varchar(16) NOT NULL,
  detail         text,
  actor_name     varchar(160),
  actor_user_id  uuid REFERENCES users(id),
  created_at     timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE certificate_events DROP CONSTRAINT IF EXISTS certificate_events_type_check;
ALTER TABLE certificate_events ADD CONSTRAINT certificate_events_type_check
    CHECK (event_type IN ('CAP_MOI', 'GIA_HAN', 'THAY_KHOA', 'THU_HOI', 'DOI_TIN_CAY'));
CREATE INDEX IF NOT EXISTS certificate_events_theo_chung_thu
    ON certificate_events (certificate_id, created_at);

-- ======================================== PHIÊN BẢN TỆP VÀ QUÉT MÃ ĐỘC
--
-- Tệp vốn đã KHÔNG bị ghi đè: tên trên đĩa là uuid, và mỗi lần tải lên chèn một hàng
-- mới. Nhưng không có số phiên bản thì hai hàng cùng vai trò ORIGINAL nhìn như nhau,
-- và không ai nói được bản nào thay bản nào.
ALTER TABLE document_files ADD COLUMN IF NOT EXISTS version_no integer;
ALTER TABLE document_files ADD COLUMN IF NOT EXISTS superseded_by uuid REFERENCES document_files(id);

-- Kết quả quét mã độc. CHUA_QUET là một kết quả HỢP LỆ và phải hiện ra giao diện:
-- báo "an toàn" khi chưa có bộ quét nào chạy thì nguy hơn hẳn nói thẳng là chưa quét.
ALTER TABLE document_files ADD COLUMN IF NOT EXISTS malware_status varchar(16)
    NOT NULL DEFAULT 'CHUA_QUET';
ALTER TABLE document_files ADD COLUMN IF NOT EXISTS malware_note text;
ALTER TABLE document_files DROP CONSTRAINT IF EXISTS document_files_malware_status_check;
ALTER TABLE document_files ADD CONSTRAINT document_files_malware_status_check
    CHECK (malware_status IN ('CHUA_QUET', 'SACH', 'NHIEM', 'LOI_QUET'));

-- ============================ CHUYỂN XỬ LÝ VÀ PHỐI HỢP NHIỀU PHÒNG BAN
--
-- Nghị định 30: một công văn có phòng CHỦ TRÌ và có thể có nhiều phòng PHỐI HỢP.
-- Trước đây hệ thống chỉ có `assigned_dept_name` — một ô chữ, một phòng. Việc cần
-- ba phòng cùng làm thì văn thư phải chọn một phòng rồi báo miệng cho hai phòng kia,
-- và sổ không ghi lại gì.
CREATE TABLE IF NOT EXISTS document_departments (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id  uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  dept_name    varchar(200) NOT NULL,
  vai_tro      varchar(12) NOT NULL DEFAULT 'PHOI_HOP',
  note         text,
  added_by     varchar(160),
  created_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE document_departments DROP CONSTRAINT IF EXISTS document_departments_vai_tro_check;
ALTER TABLE document_departments ADD CONSTRAINT document_departments_vai_tro_check
    CHECK (vai_tro IN ('CHU_TRI', 'PHOI_HOP'));
CREATE UNIQUE INDEX IF NOT EXISTS document_departments_khong_trung
    ON document_departments (document_id, dept_name);
CREATE INDEX IF NOT EXISTS document_departments_theo_phong
    ON document_departments (dept_name);

-- Lịch sử chuyển xử lý giữa các phòng. Giữ riêng chứ không sửa đè
-- `assigned_dept_name`: câu hỏi "vì sao hồ sơ này lại sang phòng tôi" chỉ trả lời
-- được nếu còn dấu vết nó đã đi qua đâu và ai chuyển.
CREATE TABLE IF NOT EXISTS document_transfers (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id  uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  tu_phong     varchar(200),
  den_phong    varchar(200) NOT NULL,
  ly_do        text NOT NULL,
  nguoi_chuyen varchar(160),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS document_transfers_theo_van_ban
    ON document_transfers (document_id, created_at);
