#!/usr/bin/env bash
# Cài lịch sao lưu và KIỂM KHÔI PHỤC định kỳ trên máy chủ.
#
#   ./scripts/lich-sao-luu.sh cai      # cài vào crontab của root trên VPS
#   ./scripts/lich-sao-luu.sh xem      # xem lịch đang cài
#   ./scripts/lich-sao-luu.sh go       # gỡ lịch
#
# HAI VIỆC, KHÔNG PHẢI MỘT. Sao lưu hằng ngày mà không bao giờ thử khôi phục là
# cách phổ biến nhất để phát hiện bản sao lưu hỏng đúng vào hôm cần nó. Nên lịch này
# đặt hai mục:
#
#   03:00 mỗi ngày  — sao lưu
#   03:30 CHỦ NHẬT  — dựng database tạm, nạp bản mới nhất vào, TÍNH LẠI chuỗi băm
#
# Phép kiểm trả mã thoát khác 0 khi hỏng, và cron gửi thư cho root khi lệnh thất
# bại — nên "im lặng" nghĩa là đạt, còn hỏng thì có tiếng. Nếu máy chủ không gửi
# được thư thì đọc nhật ký ở /var/log/qlcv-sao-luu.log.
set -euo pipefail

cd "$(dirname "$0")/.."
HOST="${VPS_HOST:-dia-chi-may-chu}"
# Mặc định TRÙNG với deploy-vps.sh. Đặt sai thì cron chạy `cd` vào thư mục không
# tồn tại và thất bại lặng lẽ mỗi ngày — đã dính đúng lỗi này lúc cài lần đầu.
THU_MUC_XA="${REMOTE_DIR:-/root/qlcv-ocr-cks}"
SSH="ssh -o ConnectTimeout=20 root@$HOST"

LICH="# QLCV — sao lưu và kiểm khôi phục (cài bởi scripts/lich-sao-luu.sh)
0 3 * * * cd $THU_MUC_XA && TAI_CHO=1 ./scripts/sao-luu.sh >> /var/log/qlcv-sao-luu.log 2>&1
30 3 * * 0 cd $THU_MUC_XA && TAI_CHO=1 ./scripts/sao-luu.sh --kiem \"\$(ls -1d sao-luu/*/ | tail -1)\" >> /var/log/qlcv-sao-luu.log 2>&1
# Giữ 14 bản gần nhất — đủ để lùi lại hai tuần, không làm đầy đĩa
15 4 * * * cd $THU_MUC_XA && ls -1dt sao-luu/*/ | tail -n +15 | xargs -r rm -rf"

case "${1:-xem}" in
  cai)
    echo "==> Cài lịch vào crontab của root trên $HOST"
    # Gỡ các dòng cũ của chính script này trước, để cài lại không sinh trùng
    $SSH "crontab -l 2>/dev/null | grep -v 'qlcv-sao-luu.log' | grep -v 'lich-sao-luu.sh' \
          | grep -v 'sao-luu/\\*/' > /tmp/cron.moi || true
          printf '%s\n' \"\$(cat /tmp/cron.moi)\" > /tmp/cron.moi
          cat >> /tmp/cron.moi <<'CRON'
$LICH
CRON
          crontab /tmp/cron.moi && rm /tmp/cron.moi"
    echo "==> Đã cài. Lịch hiện tại:"
    $SSH "crontab -l | grep -A3 QLCV"
    ;;
  xem)
    $SSH "crontab -l 2>/dev/null | grep -B1 -A3 QLCV || echo '(chưa cài lịch nào)'"
    ;;
  go)
    $SSH "crontab -l 2>/dev/null | grep -v 'qlcv-sao-luu.log' | grep -v 'QLCV —' \
          | grep -v 'sao-luu/\\*/' | crontab -"
    echo "==> Đã gỡ lịch"
    ;;
  *)
    echo "Dùng: $0 cai | xem | go"
    exit 1
    ;;
esac
