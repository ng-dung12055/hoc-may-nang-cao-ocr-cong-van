# Quy trình làm việc với Git

Tài liệu này quy định cách các thành viên trong team làm việc với repository
`NCKH-PROJECT2-QLCV-OCR-CKS`.

## 1. Cấu trúc nhánh

Repository sử dụng các nhánh chính sau:

```text
main        Chứa phiên bản ổn định, dùng để nộp/demo/release
develop     Chứa code đang phát triển, nơi gom code của team
feature/*   Nhánh làm chức năng mới
bugfix/*    Nhánh sửa lỗi trong quá trình phát triển
hotfix/*    Nhánh sửa lỗi khẩn cấp trên main
```

Quy tắc:

```text
Không code trực tiếp trên main.
Không push trực tiếp lên main nếu chưa thông qua team lead.
Mỗi task nên có một branch riêng được tạo từ develop.
Code xong phải tạo Pull Request vào develop.
```

## 2. Clone project lần đầu

Thành viên mới clone project về máy:

```bash
git clone https://github.com/ng-dung12055/NCKH-PROJECT2-QLCV-OCR-CKS.git
cd NCKH-PROJECT2-QLCV-OCR-CKS
git checkout develop
git pull origin develop
```

## 3. Tạo branch để làm task

Trước khi làm task mới, luôn cập nhật code mới nhất:

```bash
git checkout develop
git pull origin develop
```

Tạo branch riêng:

```bash
git checkout -b feature/ten-chuc-nang
```

Ví dụ:

```bash
git checkout -b feature/ocr-upload
git checkout -b feature/digital-signature
git checkout -b bugfix/login-validation
```

## 4. Quy tắc đặt tên branch

Đặt tên ngắn gọn, rõ nghĩa, viết thường, dùng dấu gạch ngang:

```text
feature/ocr-upload
feature/document-management
feature/digital-signature
bugfix/fix-login-validation
bugfix/fix-document-filter
hotfix/fix-critical-error
```

Không đặt tên branch kiểu:

```text
test
abc
code-moi
sua-loi
branch-cua-dung
```

## 5. Commit code

Kiểm tra file thay đổi:

```bash
git status
```

Thêm file cần commit:

```bash
git add .
```

Commit theo chuẩn:

```bash
git commit -m "feat: add OCR upload"
```

Loại commit nên dùng:

```text
feat:     Thêm chức năng mới
fix:      Sửa lỗi
docs:     Cập nhật tài liệu
style:    Chỉnh format, không đổi logic
refactor: Tái cấu trúc code
test:     Thêm hoặc sửa test
chore:    Cấu hình, thư viện, công việc phụ
```

Ví dụ:

```bash
git commit -m "feat: add document upload"
git commit -m "fix: validate empty document title"
git commit -m "docs: update setup guide"
git commit -m "refactor: split OCR service"
```

## 6. Push branch lên GitHub

Sau khi commit:

```bash
git push -u origin feature/ten-chuc-nang
```

Ví dụ:

```bash
git push -u origin feature/ocr-upload
```

## 7. Tạo Pull Request

Lên GitHub tạo Pull Request:

```text
base: develop
compare: feature/ten-chuc-nang
```

Nội dung Pull Request nên có:

```md
## Mô tả
Mô tả ngắn gọn thay đổi trong PR.

## Đã làm
- Thêm/sửa chức năng nào
- Ảnh hưởng đến màn hình/module nào

## Cách kiểm tra
1. Chạy project
2. Vào màn hình ...
3. Kiểm tra ...

## Ghi chú
Thông tin thêm nếu có.
```

Chỉ merge PR khi:

```text
Code chạy được.
Không còn conflict.
Đã tự test phần mình làm.
Team lead hoặc người review đã kiểm tra.
```

## 8. Cập nhật code trong khi đang làm

Nếu đang làm branch riêng và muốn lấy code mới từ develop:

```bash
git checkout develop
git pull origin develop
git checkout feature/ten-chuc-nang
git merge develop
```

Nếu có conflict, sửa conflict trong file, sau đó:

```bash
git add .
git commit -m "fix: resolve merge conflict"
git push
```

## 9. Xử lý conflict

Khi Git báo conflict:

1. Mở các file bị conflict.
2. Tìm các đoạn có ký hiệu:

```text
<<<<<<< HEAD
Code của branch hiện tại
=======
Code của branch được merge vào
>>>>>>> develop
```

3. Chọn nội dung đúng, xóa các ký hiệu conflict.
4. Chạy lại project để kiểm tra.
5. Commit lại:

```bash
git add .
git commit -m "fix: resolve conflict"
```

## 10. Cập nhật main khi có bản ổn định

Khi `develop` đã ổn định và sẵn sàng nộp/demo, team lead tạo Pull Request:

```text
develop -> main
```

Sau khi merge vào `main`, có thể tạo tag phiên bản:

```bash
git checkout main
git pull origin main
git tag v1.0.0
git push origin v1.0.0
```

## 11. Những file không được commit

Không đưa các file sau lên GitHub:

```text
.env
node_modules/
vendor/
.venv/
__pycache__/
*.log
file tạm
file chứa mật khẩu/API key
```

Nếu cần chia sẻ cấu hình môi trường, tạo file mẫu:

```text
.env.example
```

## 12. Tóm tắt quy trình mỗi ngày

Mỗi thành viên làm theo flow:

```bash
git checkout develop
git pull origin develop
git checkout -b feature/ten-task

# code và test

git status
git add .
git commit -m "feat: mo ta ngan gon"
git push -u origin feature/ten-task
```

Sau đó tạo Pull Request trên GitHub vào `develop`.
