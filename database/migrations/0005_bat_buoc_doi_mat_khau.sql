-- Tài khoản do quản trị viên tạo phải đổi mật khẩu ở lần đăng nhập đầu.
--
-- VÌ SAO CẦN CỜ RIÊNG: quản trị viên tạo tài khoản cho phòng ban thì phải đặt sẵn
-- một mật khẩu để bàn giao, nghĩa là có một khoảng thời gian mật khẩu ấy nằm ngoài
-- tầm kiểm soát của chủ tài khoản — trong tin nhắn, trên giấy, trong đầu người khác.
-- Chừng nào chủ tài khoản chưa đổi thì mọi thao tác ký số, ghi sổ, chuyển xử lý dưới
-- tên họ đều không quy trách nhiệm được cho ai.
--
-- KHÔNG DÙNG password_changed_at THAY THẾ: cột đó nói mật khẩu đổi LÚC NÀO, không
-- nói mật khẩu hiện tại do AI đặt. Tài khoản admin tạo xong rồi tự đổi mật khẩu hộ
-- vẫn có password_changed_at mới tinh mà chủ tài khoản chưa hề chạm vào. Suy ra từ
-- mốc thời gian là suy sai; ghi thẳng ý định thì không sai được.
--
-- MẶC ĐỊNH false CHO NGƯỜI DÙNG CŨ: các tài khoản đang chạy đều đã tự đặt mật khẩu
-- riêng. Bật cờ cho tất cả sẽ khoá toàn bộ hệ thống ngay khi phát hành bản này —
-- một bản di trú không bao giờ được tự ý chặn người đang dùng.

ALTER TABLE qlcv.users
    ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN qlcv.users.must_change_password IS
    'true = mật khẩu hiện tại do quản trị viên đặt, chủ tài khoản phải đổi trước khi dùng tiếp';
