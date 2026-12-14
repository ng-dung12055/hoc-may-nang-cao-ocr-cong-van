#!/usr/bin/env bash
# Mở đường hầm SSH tới PostgreSQL production để soi dữ liệu từ máy phát triển:
#
#     ./scripts/tunnel-db-vps.sh
#     psql postgresql://qlcv_user@127.0.0.1:5433/qlcv_ocr_cks   # mật khẩu ở deploy/.env.prod
#
# Máy chủ KHÔNG mở cổng 5432 ra Internet (xem deploy/docker-compose.prod.yml), nên
# đây là đường duy nhất vào database production — và cũng là lý do phải giữ nguyên
# việc không mở cổng ấy ra ngoài.
#
# XÁC THỰC BẰNG KHOÁ SSH, không có mật khẩu nào trong tệp này. Bản trước của script
# nhúng thẳng mật khẩu root vào mã nguồn; máy chủ nay đã tắt hẳn đăng nhập bằng mật
# khẩu (PasswordAuthentication no) nên cách cũ vừa không an toàn vừa không chạy nổi.
set -euo pipefail

VPS_HOST="${VPS_HOST:-dia-chi-may-chu}"
VPS_USER="${VPS_USER:-root}"
CONG_NOI_BO="${CONG_NOI_BO:-5433}"

echo "Đường hầm: 127.0.0.1:${CONG_NOI_BO} -> ${VPS_HOST} (PostgreSQL 5432 trong máy chủ)"
echo "Ctrl+C để đóng."
exec ssh -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 \
  -L "${CONG_NOI_BO}:127.0.0.1:5432" "${VPS_USER}@${VPS_HOST}"
