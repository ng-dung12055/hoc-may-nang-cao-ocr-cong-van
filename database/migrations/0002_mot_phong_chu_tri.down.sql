-- Gỡ chỉ mục duy nhất. Những dòng CHU_TRI thừa đã xoá thì không dựng lại được —
-- và cũng không nên: chúng là dữ liệu hỏng, không phải dữ liệu bị mất.
DROP INDEX IF EXISTS document_departments_mot_chu_tri;
