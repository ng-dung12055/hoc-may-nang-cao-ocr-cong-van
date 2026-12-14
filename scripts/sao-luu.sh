#!/usr/bin/env bash
# Sao lưu toàn bộ dữ liệu nghiệp vụ: database + kho tệp gốc.
#
#   ./scripts/sao-luu.sh                 # sao lưu bản đang chạy trên máy này
#   VPS=1 ./scripts/sao-luu.sh           # sao lưu bản trên máy chủ production
#   ./scripts/sao-luu.sh --kiem <thư mục>  # KIỂM một bản sao lưu có khôi phục được không
#
# HAI THỨ PHẢI ĐI CÙNG NHAU, và đây là chỗ hay sai nhất: chỉ dump database thì mọi
# hồ sơ vẫn còn nhưng bấm vào tệp gốc là trắng, vì tệp nằm trong volume Docker chứ
# không nằm trong database. Ngược lại, chỉ chép tệp thì không biết tệp nào của công
# văn nào. Bản sao lưu chỉ có giá trị khi có ĐỦ CẢ HAI, chụp gần cùng một lúc.
#
# BẢN SAO LƯU KHÔNG KIỂM LẠI THÌ KHÔNG PHẢI BẢN SAO LƯU. Chế độ --kiem dựng một
# database tạm, nạp bản dump vào, đếm lại số bản ghi và kiểm chuỗi nhật ký — rồi
# xoá database tạm đi. Chạy nó định kỳ, đừng đợi tới lúc cần khôi phục thật.
set -euo pipefail

cd "$(dirname "$0")/.."
NGAY="$(date +%Y%m%d-%H%M%S)"
DICH="${DICH:-sao-luu}"

# Ba chế độ, khác nhau ở HAI thứ: có phải đi qua SSH không, và tên container là gì.
#
#   (mặc định)      máy phát triển  — không SSH, container qlcv_*
#   VPS=1           từ máy phát triển sang production — có SSH, container qlcv_prod_*
#   TAI_CHO=1       CHẠY NGAY TRÊN máy chủ (lịch cron) — không SSH, container qlcv_prod_*
#
# Thiếu chế độ thứ ba là lỗi đã dính: lịch cron trên máy chủ chạy ở chế độ mặc định
# nên tìm container `qlcv_postgres` không tồn tại, và thất bại lặng lẽ mỗi đêm.
if [ "${VPS:-}" = "1" ]; then
  HOST="${VPS_HOST:-dia-chi-may-chu}"
  CHAY="ssh -o ConnectTimeout=20 root@$HOST"
  TEN_PG="qlcv_prod_postgres"
  TEN_API="qlcv_prod_api"
elif [ "${TAI_CHO:-}" = "1" ]; then
  CHAY="bash -c"
  TEN_PG="${TEN_PG:-qlcv_prod_postgres}"
  TEN_API="${TEN_API:-qlcv_prod_api}"
  VPS=""
else
  CHAY="bash -c"
  TEN_PG="${TEN_PG:-qlcv_postgres}"
  TEN_API="${TEN_API:-qlcv_api}"
fi

# ---------------------------------------------------------------- kiểm lại
if [ "${1:-}" = "--kiem" ]; then
  THU_MUC="${2:?Thiếu đường dẫn thư mục sao lưu cần kiểm}"
  DUMP="$THU_MUC/database.sql.gz"
  [ -f "$DUMP" ] || { echo "KHÔNG THẤY $DUMP"; exit 1; }

  echo "==> Dựng database tạm để thử khôi phục (không đụng bản đang chạy)"
  TAM="qlcv_kiem_khoi_phuc_$$"
  docker run -d --name "$TAM" -e POSTGRES_PASSWORD=kiemthu -e POSTGRES_USER=qlcv_user \
    -e POSTGRES_DB=qlcv_ocr_cks postgres:16-alpine >/dev/null
  don() { docker rm -f "$TAM" >/dev/null 2>&1 || true; }
  trap don EXIT

  for _ in $(seq 1 40); do
    docker exec "$TAM" pg_isready -U qlcv_user >/dev/null 2>&1 && break
    sleep 2
  done

  echo "==> Nạp bản dump vào database tạm"
  gunzip -c "$DUMP" | docker exec -i "$TAM" psql -U qlcv_user -d qlcv_ocr_cks >/dev/null 2>&1

  echo "==> Đếm lại dữ liệu sau khi khôi phục"
  docker exec "$TAM" psql -U qlcv_user -d qlcv_ocr_cks -t -c "
    SELECT 'công văn: ' || (SELECT count(*) FROM qlcv.documents)
        || ' · người dùng: ' || (SELECT count(*) FROM qlcv.users)
        || ' · tệp: ' || (SELECT count(*) FROM qlcv.document_files)
        || ' · nhật ký: ' || (SELECT count(*) FROM qlcv.audit_logs);"

  # TÍNH LẠI CẢ CHUỖI trên dữ liệu vừa khôi phục, đúng công thức của trigger.
  #
  # Bản đầu chỉ so `audit_chain_head` trong dump với con số đã chốt ra ngoài. Cả hai
  # giá trị ấy đến từ CÙNG bản dump, nên nó so một giá trị với chính nó: đã thử sửa
  # một dòng nhật ký trong bản dump và phép kiểm vẫn báo "khớp". Một phép kiểm luôn
  # báo đạt thì chỉ là trang trí, và tệ hơn là nó khiến không ai kiểm lại nữa.
  echo "==> Tính lại chuỗi băm nhật ký trên dữ liệu vừa khôi phục"
  KET_QUA="$(docker exec "$TAM" psql -U qlcv_user -d qlcv_ocr_cks -t -A -c "
    WITH sap AS (
      SELECT entry_hash,
             encode(sha256(convert_to(
               COALESCE(prev_hash,'') || '|' || COALESCE(app_id,'') || '|' ||
               COALESCE(sort_key::text,'') || '|' || COALESCE(actor_name,'') || '|' ||
               COALESCE(action,'') || '|' || COALESCE(entity_type,'') || '|' ||
               COALESCE(entity_id,'') || '|' || COALESCE(detail,'') || '|' ||
               COALESCE(status,'') || '|' || COALESCE(user_id::text,'') || '|' ||
               COALESCE(ip_address::text,''), 'UTF8')), 'hex') AS tinh_lai
        FROM qlcv.audit_logs WHERE entry_hash IS NOT NULL
    )
    SELECT count(*) FILTER (WHERE tinh_lai <> entry_hash) || '/' || count(*) FROM sap;" \
    2>/dev/null || echo "?/?")"
  SAI="${KET_QUA%%/*}"
  TONG="${KET_QUA##*/}"
  if [ "$SAI" = "0" ]; then
    echo "    $TONG dòng trong chuỗi, không dòng nào lệch mã băm"
  else
    echo "==> CẢNH BÁO: $SAI trong $TONG dòng nhật ký KHÔNG khớp mã băm tính lại"
    echo "    Bản sao lưu này đã bị sửa, hoặc hỏng trong lúc lưu/truyền."
    THAT_BAI=1
  fi

  # Mốc chốt NGOÀI database vẫn có giá trị riêng: nó chống được cả trường hợp kẻ sửa
  # tính lại toàn bộ chuỗi cho khớp — con số nằm trong bản sao lưu hôm trước thì
  # không sửa được nữa.
  if [ -f "$THU_MUC/mat-xich-cuoi.txt" ]; then
    TRONG_DUMP="$(docker exec "$TAM" psql -U qlcv_user -d qlcv_ocr_cks -t -A -c \
      "SELECT entry_hash FROM qlcv.audit_chain_head WHERE id=1;" 2>/dev/null || echo "")"
    DA_CHOT="$(cat "$THU_MUC/mat-xich-cuoi.txt")"
    if [ "$TRONG_DUMP" = "$DA_CHOT" ]; then
      echo "    Mắt xích cuối khớp mốc đã chốt: ${DA_CHOT:0:16}..."
    else
      echo "==> CẢNH BÁO: mắt xích nhật ký KHÔNG khớp mốc đã chốt"
      echo "    trong dump: ${TRONG_DUMP:0:16}...  ·  đã chốt: ${DA_CHOT:0:16}..."
      THAT_BAI=1
    fi
  fi

  # Mã thoát phải khác 0 khi kiểm thất bại — lịch chạy định kỳ đọc mã thoát để biết
  # có phải báo động hay không; luôn trả 0 thì lịch ấy chỉ tốn điện.
  if [ "${THAT_BAI:-0}" = "1" ]; then
    echo "==> KIỂM THẤT BẠI — bản sao lưu này KHÔNG dùng được để khôi phục"
    exit 1
  fi
  echo "==> Kiểm xong, đã xoá database tạm"
  exit 0
fi

# ---------------------------------------------------------------- sao lưu
THU_MUC="$DICH/$NGAY"
mkdir -p "$THU_MUC"
echo "==> Sao lưu vào $THU_MUC"

echo "    database..."
if [ "${VPS:-}" = "1" ]; then
  $CHAY "docker exec $TEN_PG pg_dump -U qlcv_user -d qlcv_ocr_cks --clean --if-exists" | gzip > "$THU_MUC/database.sql.gz"
else
  docker exec "$TEN_PG" pg_dump -U qlcv_user -d qlcv_ocr_cks --clean --if-exists | gzip > "$THU_MUC/database.sql.gz"
fi

echo "    kho tệp gốc..."
# MSYS_NO_PATHCONV: Git Bash trên Windows tự bẻ mọi tham số trông giống đường dẫn
# Unix thành đường dẫn Windows, nên "-C /app/data" bên trong container biến thành
# "C:/Program Files/Git/app/data" và tar báo không có thư mục.
if [ "${VPS:-}" = "1" ]; then
  $CHAY "docker exec $TEN_API tar czf - -C /app/data files" > "$THU_MUC/tep-goc.tar.gz"
else
  MSYS_NO_PATHCONV=1 docker exec "$TEN_API" tar czf - -C /app/data files > "$THU_MUC/tep-goc.tar.gz"
fi

# Chốt mắt xích cuối của nhật ký RA NGOÀI database. Đây là thứ làm chuỗi băm có
# giá trị thật: người sửa được database thì tính lại được cả chuỗi, nhưng không sửa
# được con số đã nằm trong bản sao lưu của ngày hôm trước.
if [ "${VPS:-}" = "1" ]; then
  $CHAY "docker exec $TEN_PG psql -U qlcv_user -d qlcv_ocr_cks -t -A -c \"SELECT entry_hash FROM qlcv.audit_chain_head WHERE id=1;\"" > "$THU_MUC/mat-xich-cuoi.txt" 2>/dev/null || true
else
  docker exec "$TEN_PG" psql -U qlcv_user -d qlcv_ocr_cks -t -A -c "SELECT entry_hash FROM qlcv.audit_chain_head WHERE id=1;" > "$THU_MUC/mat-xich-cuoi.txt" 2>/dev/null || true
fi

{
  echo "Sao lưu lúc: $(date '+%H:%M:%S %d/%m/%Y')"
  echo "Nguồn: $([ "${VPS:-}" = "1" ] && echo production || echo "máy này")"
  echo "database.sql.gz: $(du -h "$THU_MUC/database.sql.gz" | cut -f1)"
  echo "tep-goc.tar.gz:  $(du -h "$THU_MUC/tep-goc.tar.gz" | cut -f1)"
  echo "Mắt xích nhật ký cuối: $(cat "$THU_MUC/mat-xich-cuoi.txt" 2>/dev/null || echo '(không lấy được)')"
} > "$THU_MUC/thong-tin.txt"

cat "$THU_MUC/thong-tin.txt"
echo
echo "==> Xong. KIỂM LẠI NGAY bằng:"
echo "    ./scripts/sao-luu.sh --kiem $THU_MUC"
