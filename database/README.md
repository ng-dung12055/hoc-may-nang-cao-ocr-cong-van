# Database local bằng Docker

Project dùng PostgreSQL chạy bằng Docker Compose để các thành viên trong team có cùng môi trường database.

## 1. Chuẩn bị

Cài Docker Desktop, sau đó tạo file `.env` từ file mẫu:

```bash
copy .env.example .env
```

Nếu dùng macOS/Linux:

```bash
cp .env.example .env
```

Có thể đổi mật khẩu trong `.env` nếu cần. Không commit file `.env` lên GitHub.

## 2. Chạy database

```bash
docker compose up -d
```

Kiểm tra container:

```bash
docker compose ps
```

## 3. Truy cập database

PostgreSQL:

```text
Host: localhost
Port: 5432
Database: qlcv_ocr_cks
User: qlcv_user
Password: qlcv_password
```

Connection string:

```text
postgresql://qlcv_user:qlcv_password@localhost:5432/qlcv_ocr_cks
```

pgAdmin:

```text
URL: http://localhost:5050
Email: admin@example.com
Password: admin123
```

Khi thêm server trong pgAdmin, dùng:

```text
Host name/address: postgres
Port: 5432
Maintenance database: qlcv_ocr_cks
Username: qlcv_user
Password: qlcv_password
```

## 4. Dừng database

```bash
docker compose down
```

Dữ liệu vẫn được giữ trong Docker volume.

Nếu muốn xóa sạch database local và tạo lại từ đầu:

```bash
docker compose down -v
docker compose up -d
```

## 5. Ghi chú cho team

- Commit `docker-compose.yml`, `.env.example`, và thư mục `database/`.
- Không commit `.env`.
- Không commit dữ liệu thật, file backup database, hoặc mật khẩu thật.
- Khi có backend, dùng `DATABASE_URL` trong `.env` để kết nối database.
