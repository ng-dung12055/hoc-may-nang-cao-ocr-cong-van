-- Khôi phục các bản sao tên cũ không còn khóa ngoại để nối về bảng danh mục.
-- Chỉ thay đúng những chuỗi hỏng đã quan sát được; không sửa dấu hỏi trong nội dung tự do.

UPDATE documents
SET assigned_dept_name = CASE assigned_dept_name
  WHEN 'Ph?ng C?ng ngh? th?ng tin'  THEN 'Phòng Công nghệ thông tin'
  WHEN 'Ph?ng K? ho?ch - T?i ch?nh' THEN 'Phòng Kế hoạch - Tài chính'
  WHEN 'Ph?ng V?n th? - L?u tr?'     THEN 'Phòng Văn thư - Lưu trữ'
  WHEN 'Ph?ng Nh?n s?'               THEN 'Phòng Nhân sự'
  WHEN 'Ph?ng H?nh ch?nh - T?ng h?p' THEN 'Phòng Hành chính - Tổng hợp'
  WHEN 'Ban Gi?m ??c'                THEN 'Ban Giám đốc'
  ELSE assigned_dept_name
END
WHERE assigned_dept_name IN (
  'Ph?ng C?ng ngh? th?ng tin', 'Ph?ng K? ho?ch - T?i ch?nh',
  'Ph?ng V?n th? - L?u tr?', 'Ph?ng Nh?n s?',
  'Ph?ng H?nh ch?nh - T?ng h?p', 'Ban Gi?m ??c'
);

UPDATE notifications
SET recipient_dept = CASE recipient_dept
  WHEN 'Ph?ng C?ng ngh? th?ng tin'  THEN 'Phòng Công nghệ thông tin'
  WHEN 'Ph?ng K? ho?ch - T?i ch?nh' THEN 'Phòng Kế hoạch - Tài chính'
  WHEN 'Ph?ng V?n th? - L?u tr?'     THEN 'Phòng Văn thư - Lưu trữ'
  WHEN 'Ph?ng Nh?n s?'               THEN 'Phòng Nhân sự'
  WHEN 'Ph?ng H?nh ch?nh - T?ng h?p' THEN 'Phòng Hành chính - Tổng hợp'
  WHEN 'Ban Gi?m ??c'                THEN 'Ban Giám đốc'
  ELSE recipient_dept
END
WHERE recipient_dept IN (
  'Ph?ng C?ng ngh? th?ng tin', 'Ph?ng K? ho?ch - T?i ch?nh',
  'Ph?ng V?n th? - L?u tr?', 'Ph?ng Nh?n s?',
  'Ph?ng H?nh ch?nh - T?ng h?p', 'Ban Gi?m ??c'
);

UPDATE document_workflow_history
SET actor = CASE actor
  WHEN 'V? Th? F'     THEN 'Vũ Thị F'
  WHEN 'Tr?n Th? B'   THEN 'Trần Thị B'
  WHEN 'Nguy?n Th? C' THEN 'Nguyễn Thị C'
  WHEN 'L? V?n C'     THEN 'Lê Văn C'
  WHEN 'Nguy?n V?n A' THEN 'Nguyễn Văn A'
  WHEN 'Ph?m Th? D'   THEN 'Phạm Thị D'
  ELSE actor
END
WHERE actor IN ('V? Th? F', 'Tr?n Th? B', 'Nguy?n Th? C', 'L? V?n C', 'Nguy?n V?n A', 'Ph?m Th? D');
