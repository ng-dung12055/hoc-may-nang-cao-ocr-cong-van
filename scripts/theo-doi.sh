#!/usr/bin/env bash
# Theo dõi sức khoẻ hệ thống và báo khi có thứ chết.
#
#   ./scripts/theo-doi.sh              # kiểm bản đang chạy trên máy này
#   VPS=1 ./scripts/theo-doi.sh        # kiểm bản production
#   VPS=1 ./scripts/theo-doi.sh --lap  # chạy liên tục, 5 phút một lượt
#
# Mã thoát 0 khi mọi thứ khoẻ, 1 khi có vấn đề — để cắm thẳng vào cron hay Task
# Scheduler mà không phải viết thêm gì:
#
#   */5 * * * * cd /root/qlcv-ocr-cks && ./scripts/theo-doi.sh || \
#               mail -s "QLCV có sự cố" ban@donvi.gov.vn < /tmp/qlcv-theo-doi.log
#
# KHÔNG tự gửi email/Telegram trong script này. Mỗi đơn vị một cách báo khác nhau,
# và nhét một cách cứng vào đây thì nơi nào cũng phải sửa. Việc của script là trả
# lời đúng một câu hỏi — hệ thống có khoẻ không — rồi để chỗ gọi nó quyết định báo
# cho ai.
set -uo pipefail

cd "$(dirname "$0")/.."

if [ "${VPS:-}" = "1" ]; then
  HOST="${VPS_HOST:-dia-chi-may-chu}"
  # Trên production hai dịch vụ nằm sau cùng một nginx; ở máy phát triển chúng là
  # hai cổng khác nhau. Khai riêng thay vì cắt ghép đường dẫn — cắt ghép là chỗ tôi
  # vừa sai, và nó cho ra 404 trông y như dịch vụ chết.
  DIA_API="${DOMAIN:-https://ocr.example.com}/api/health"
  DIA_OCR="${DOMAIN:-https://ocr.example.com}/ocr/health"
  CHAY() { ssh -o ConnectTimeout=15 "root@$HOST" "$@"; }
  PG=qlcv_prod_postgres; API=qlcv_prod_api; OCR=qlcv_prod_ocr
else
  DIA_API="http://localhost:4000/health"
  DIA_OCR="http://localhost:8000/health"
  CHAY() { bash -c "$*"; }
  PG=qlcv_postgres; API=qlcv_api; OCR=qlcv_ocr_service
fi

VAN_DE=0
bao() { echo "  [$1] $2"; [ "$1" = "LỖI" ] && VAN_DE=$((VAN_DE + 1)); return 0; }

mot_luot() {
  VAN_DE=0
  echo "===== $(date '+%H:%M:%S %d/%m/%Y') · $([ "${VPS:-}" = "1" ] && echo production || echo "máy này") ====="

  # 1. Container còn sống không
  for ten in "$PG" "$API" "$OCR"; do
    trang_thai="$(CHAY "docker inspect -f '{{.State.Status}}' $ten 2>/dev/null" || echo "")"
    case "$trang_thai" in
      running) bao "OK " "$ten đang chạy" ;;
      "")      bao "LỖI" "$ten KHÔNG TỒN TẠI hoặc không hỏi được Docker" ;;
      *)       bao "LỖI" "$ten ở trạng thái $trang_thai" ;;
    esac
  done

  # 2. Điểm cuối trả lời được không. Container "running" mà API treo trong vòng lặp
  #    thì vẫn running — nên phải hỏi thật, đừng tin trạng thái container.
  for cap in "API:$DIA_API" "OCR:$DIA_OCR"; do
    ten="${cap%%:*}"; dia="${cap#*:}"
    ma="$(curl -s -o /dev/null -m 15 -w '%{http_code}' "$dia" 2>/dev/null || echo 000)"
    if [ "$ma" = "200" ]; then bao "OK " "$ten trả 200"; else bao "LỖI" "$ten ($dia) trả $ma"; fi
  done

  # 3. Dung lượng đĩa. Hết đĩa thì Postgres dừng ghi và mọi thao tác đều hỏng, mà
  #    triệu chứng nhìn ra thì chẳng liên quan gì tới đĩa.
  # Bắt theo Ô CÓ DẤU % thay vì theo số thứ tự cột. Vị trí cột của df khác nhau
  # giữa các hệ: lấy cứng cột 5 thì trên Git Bash ở Windows nó vớ phải số khối và
  # báo "đĩa đã dùng 435259976%" — một cảnh báo sai đủ để người ta tắt luôn theo dõi.
  con="$(CHAY "df -P / | awk 'NR==2 {for (i=1;i<=NF;i++) if (\$i ~ /%\$/) {gsub(/%/,\"\",\$i); print \$i}}'" 2>/dev/null || echo "")"
  case "$con" in (''|*[!0-9]*) con="" ;; esac
  if [ -n "$con" ] && [ "$con" -ge 90 ]; then
    bao "LỖI" "đĩa đã dùng $con% — dọn bớt trước khi Postgres dừng ghi"
  elif [ -n "$con" ]; then
    bao "OK " "đĩa dùng $con%"
  fi

  # 4. Chuỗi nhật ký kiểm toán còn nguyên không
  gay="$(CHAY "docker exec $PG psql -U qlcv_user -d qlcv_ocr_cks -t -A -c \
    \"SELECT count(*) FROM qlcv.audit_logs WHERE entry_hash IS NOT NULL;\"" 2>/dev/null || echo "")"
  [ -n "$gay" ] && bao "OK " "nhật ký có $gay dòng đã nối chuỗi"

  if [ "$VAN_DE" -eq 0 ]; then echo "  => Hệ thống khoẻ"; else echo "  => $VAN_DE vấn đề"; fi
  return "$VAN_DE"
}

if [ "${1:-}" = "--lap" ]; then
  while true; do
    mot_luot || true
    echo
    sleep "${GIAY:-300}"
  done
fi

mot_luot
exit $?
