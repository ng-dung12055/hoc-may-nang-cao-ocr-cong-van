-- Khôi phục dữ liệu nền tiếng Việt từng bị lưu thành dấu hỏi trong volume PostgreSQL cũ.
--
-- Database và kết nối hiện đều dùng UTF-8; lỗi nằm trong chính giá trị đã lưu từ một bản seed
-- cũ. 01_schema.sql hiện đã đúng nhưng dùng ON CONFLICT DO NOTHING, nên chỉ cập nhật mã nguồn
-- không thể sửa những hàng đã tồn tại. Mọi câu lệnh dưới đây chỉ đụng tới hàng đang chứa "?"
-- và dựa trên khóa ổn định (code/username/key), không ghi đè dữ liệu người dùng đã sửa đúng.

UPDATE roles
SET name = CASE code
  WHEN 'ADMIN' THEN 'Quản trị hệ thống'
  WHEN 'VTDV'  THEN 'Văn thư đơn vị'
  WHEN 'VTPB'  THEN 'Văn thư phòng ban'
  WHEN 'TP'    THEN 'Trưởng phòng'
  WHEN 'LD'    THEN 'Lãnh đạo đơn vị'
  WHEN 'CV'    THEN 'Chuyên viên'
  ELSE name
END,
description = CASE code
  WHEN 'ADMIN' THEN 'Quản trị người dùng, phân quyền, danh mục, nhật ký; không xử lý công văn nghiệp vụ'
  WHEN 'VTDV'  THEN 'Tiếp nhận công văn đến, OCR, ghi sổ cấp 1, phát hành công văn đi'
  WHEN 'VTPB'  THEN 'Ghi sổ cấp 2 của phòng ban và chuyển trưởng phòng'
  WHEN 'TP'    THEN 'Phân công chuyên viên, duyệt cấp phòng, ký theo ủy quyền'
  WHEN 'LD'    THEN 'Duyệt cấp đơn vị, ký số hoặc chọn phát hành giấy'
  WHEN 'CV'    THEN 'Xử lý nhiệm vụ được giao, soạn công văn đi'
  ELSE description
END
WHERE code IN ('ADMIN', 'VTDV', 'VTPB', 'TP', 'LD', 'CV')
  AND (name LIKE '%?%' OR description LIKE '%?%');

UPDATE departments
SET name = CASE code
  WHEN 'BGD'  THEN 'Ban Giám đốc'
  WHEN 'CNTT' THEN 'Phòng Công nghệ thông tin'
  WHEN 'VTLT' THEN 'Phòng Văn thư - Lưu trữ'
  WHEN 'KHTC' THEN 'Phòng Kế hoạch - Tài chính'
  WHEN 'NS'   THEN 'Phòng Nhân sự'
  WHEN 'HCTH' THEN 'Phòng Hành chính - Tổng hợp'
  ELSE name
END
WHERE code IN ('BGD', 'CNTT', 'VTLT', 'KHTC', 'NS', 'HCTH')
  AND name LIKE '%?%';

UPDATE organizations
SET name = CASE code
  WHEN 'BTTTT' THEN 'Bộ Thông tin và Truyền thông'
  WHEN 'UBND'  THEN 'Ủy ban nhân dân Tỉnh'
  WHEN 'SKHCN' THEN 'Sở Khoa học và Công nghệ'
  WHEN 'VPCP'  THEN 'Văn phòng Chính phủ'
  ELSE name
END
WHERE code IN ('BTTTT', 'UBND', 'SKHCN', 'VPCP')
  AND name LIKE '%?%';

UPDATE users
SET full_name = CASE username
  WHEN 'admin'       THEN 'Vũ Thị F'
  WHEN 'vtdv'        THEN 'Trần Thị B'
  WHEN 'vtpb'        THEN 'Nguyễn Thị C'
  WHEN 'truongphong' THEN 'Lê Văn C'
  WHEN 'lanhdao'     THEN 'Nguyễn Văn A'
  WHEN 'chuyenvien'  THEN 'Phạm Thị D'
  ELSE full_name
END
WHERE username IN ('admin', 'vtdv', 'vtpb', 'truongphong', 'lanhdao', 'chuyenvien')
  AND full_name LIKE '%?%';

UPDATE document_types
SET name = CASE code
  WHEN 'CONG_VAN'   THEN 'Công văn'
  WHEN 'QUYET_DINH' THEN 'Quyết định'
  WHEN 'THONG_BAO'  THEN 'Thông báo'
  WHEN 'BAO_CAO'    THEN 'Báo cáo'
  WHEN 'KE_HOACH'   THEN 'Kế hoạch'
  WHEN 'TO_TRINH'   THEN 'Tờ trình'
  WHEN 'GIAY_MOI'   THEN 'Giấy mời'
  ELSE name
END
WHERE code IN ('CONG_VAN', 'QUYET_DINH', 'THONG_BAO', 'BAO_CAO', 'KE_HOACH', 'TO_TRINH', 'GIAY_MOI')
  AND name LIKE '%?%';

UPDATE confidentiality_levels
SET name = CASE code
  WHEN 'THUONG'    THEN 'Thường'
  WHEN 'MAT'       THEN 'Mật'
  WHEN 'TOI_MAT'   THEN 'Tối mật'
  WHEN 'TUYET_MAT' THEN 'Tuyệt mật'
  ELSE name
END
WHERE code IN ('THUONG', 'MAT', 'TOI_MAT', 'TUYET_MAT')
  AND name LIKE '%?%';

UPDATE priority_levels
SET name = CASE code
  WHEN 'THUONG'      THEN 'Thường'
  WHEN 'QUAN_TRONG'  THEN 'Quan trọng'
  WHEN 'KHAN'        THEN 'Khẩn'
  WHEN 'THUONG_KHAN' THEN 'Thượng khẩn'
  ELSE name
END
WHERE code IN ('THUONG', 'QUAN_TRONG', 'KHAN', 'THUONG_KHAN')
  AND name LIKE '%?%';

-- Tên sổ cấp 2 phụ thuộc tên phòng ban, nên dựng lại sau khi departments đã được sửa.
UPDATE document_books b
SET name = CASE
  WHEN b.level = 1 THEN 'Sổ công văn đơn vị'
  WHEN b.level = 2 AND b.department_id IS NOT NULL THEN 'Sổ công văn ' || d.name
  ELSE b.name
END
FROM departments d
WHERE b.name LIKE '%?%'
  AND ((b.level = 1 AND d.code = 'BGD') OR (b.level = 2 AND d.id = b.department_id));

UPDATE system_settings
SET value = CASE key
  WHEN 'sys_name' THEN 'Hệ thống quản lý công văn'
  WHEN 'org_name' THEN 'Sở Thông tin và Truyền thông'
  ELSE value
END,
label = CASE key
  WHEN 'sys_name'          THEN 'Tên hệ thống'
  WHEN 'org_name'          THEN 'Tên đơn vị'
  WHEN 'audit_log'         THEN 'Ghi nhật ký kiểm toán'
  WHEN 'retention_days'    THEN 'Thời gian giữ nhật ký (ngày)'
  WHEN 'ocr_lang'          THEN 'Ngôn ngữ nhận dạng'
  WHEN 'ocr_threshold'     THEN 'Ngưỡng độ tin cậy (%)'
  WHEN 'cert_warning_days' THEN 'Cảnh báo chứng thư hết hạn (ngày)'
  WHEN 'max_file_size_mb'  THEN 'Dung lượng tệp tối đa (MB)'
  ELSE label
END,
description = CASE key
  WHEN 'sys_name'          THEN 'Tên hiển thị trên thanh tiêu đề của ứng dụng.'
  WHEN 'org_name'          THEN 'Tên cơ quan ban hành, in trên bản PDF công văn đã ký và trên bản đọc văn bản đã phát hành.'
  WHEN 'audit_log'         THEN 'Tắt sẽ ngừng ghi nhật ký thao tác nghiệp vụ. Nhật ký an ninh (từ chối quyền, đăng nhập sai) luôn được ghi.'
  WHEN 'retention_days'    THEN 'Nhật ký cũ hơn số ngày này sẽ bị xóa khi quản trị viên bấm "Dọn nhật ký cũ".'
  WHEN 'ocr_lang'          THEN 'Bộ dữ liệu ngôn ngữ nạp vào Tesseract khi quét trên trình duyệt.'
  WHEN 'ocr_threshold'     THEN 'Kết quả OCR thấp hơn ngưỡng sẽ bị đánh dấu bắt buộc đối soát thủ công trước khi lưu.'
  WHEN 'cert_warning_days' THEN 'Hiển thị cảnh báo khi chứng thư số còn hạn ít hơn số ngày này.'
  WHEN 'max_file_size_mb'  THEN 'Giới hạn kích thước tệp đính kèm; máy chủ từ chối tệp vượt ngưỡng này.'
  ELSE description
END,
applies_to = CASE key
  WHEN 'audit_log'        THEN 'services/api/src/server.js — POST /audit-logs'
  WHEN 'retention_days'   THEN 'services/api/src/server.js — POST /audit-logs/prune'
  WHEN 'max_file_size_mb' THEN 'services/api/src/server.js — multer, CVDraftDoc, ReceiveDocument'
  ELSE applies_to
END
WHERE key IN ('sys_name', 'org_name', 'audit_log', 'retention_days', 'ocr_lang',
              'ocr_threshold', 'cert_warning_days', 'max_file_size_mb')
  AND concat_ws('|', value, label, description, applies_to) LIKE '%?%';

-- Các cột tên phòng được sao chép vào hồ sơ để hiển thị nhanh: lấy lại từ khóa ngoại.
UPDATE documents d
SET assigned_dept_name = p.name
FROM departments p
WHERE d.current_department_id = p.id
  AND d.assigned_dept_name LIKE '%?%';

-- Tên người chạy OCR có khóa ngoại rõ ràng, có thể phục hồi mà không đoán nội dung OCR.
UPDATE ocr_jobs j
SET triggered_by_name = u.full_name
FROM users u
WHERE j.triggered_by = u.id
  AND j.triggered_by_name LIKE '%?%';

-- Phòng nhận thông báo lấy từ hồ sơ người nhận. Không sửa nội dung thông báo tự do.
UPDATE notifications n
SET recipient_dept = d.name
FROM users u
JOIN departments d ON d.id = u.department_id
WHERE n.recipient_user_id = u.id
  AND n.recipient_dept LIKE '%?%';
