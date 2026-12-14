#!/usr/bin/env bash
# Khởi chạy hệ thống trên một máy mới (Linux/macOS). Bản Windows: run.bat
#
# Kiểm tra điều kiện TRƯỚC khi làm gì, và khi thiếu thì nói rõ thiếu cái gì, tải ở
# đâu. Cứ chạy bừa rồi để người dùng tự đoán qua một bãi lỗi của Docker hay npm là
# cách nhanh nhất để họ bỏ cuộc.
set -euo pipefail
cd "$(dirname "$0")"

echo
echo "============================================================"
echo "  HỆ THỐNG QUẢN LÝ CÔNG VĂN — OCR và CHỮ KÝ SỐ"
echo "============================================================"
echo

command -v docker >/dev/null || { echo "[THIẾU] Chưa cài Docker — https://docs.docker.com/get-docker/"; exit 1; }
docker info >/dev/null 2>&1 || { echo "[CHƯA CHẠY] Docker đã cài nhưng chưa khởi động. Bật Docker rồi chạy lại."; exit 1; }
echo "[OK] Docker đang chạy"

command -v node >/dev/null || { echo "[THIẾU] Chưa cài Node.js — https://nodejs.org/"; exit 1; }
echo "[OK] Node.js $(node --version)"

if [ ! -f .env ]; then
  echo "[TẠO] Chưa có .env — dùng .env.example làm mẫu"
  cp .env.example .env
  # Giá trị mẫu trong .env.example ai cũng biết; để nguyên thì bất kỳ ai cũng tự ký
  # được thẻ đăng nhập hợp lệ.
  bi_mat=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  [ -n "$bi_mat" ] || { echo "[LỖI] Không sinh được JWT_SECRET."; exit 1; }
  # -i cần hậu tố rỗng trên macOS (BSD sed) nhưng KHÔNG được có trên Linux (GNU sed)
  if sed --version >/dev/null 2>&1; then
    sed -i "s|^JWT_SECRET=.*|JWT_SECRET=${bi_mat}|" .env
  else
    sed -i '' "s|^JWT_SECRET=.*|JWT_SECRET=${bi_mat}|" .env
  fi
  grep -q "^JWT_SECRET=${bi_mat}$" .env || { echo "[LỖI] Ghi JWT_SECRET vào .env thất bại."; exit 1; }
  echo "[OK] Đã tạo .env với JWT_SECRET ngẫu nhiên"
else
  echo "[OK] Đã có .env"
fi

if [ ! -d node_modules ]; then
  echo
  echo "[ĐANG CÀI] Thư viện Node — lần đầu mất vài phút..."
  npm install
fi
echo "[OK] Thư viện Node sẵn sàng"

echo
echo "[ĐANG KHỞI ĐỘNG] PostgreSQL và API trong Docker..."
# DỰNG LẠI ẢNH API TRƯỚC KHI CHẠY — bước quyết định sau mỗi lần git pull.
#
# "docker compose up -d api" KHÔNG dựng lại ảnh nếu ảnh đã có. Nên sau khi tải bản
# mới về, mã nguồn trên đĩa thì mới còn container vẫn chạy bản CŨ — và vì giao diện
# (npm run dev) luôn dùng mã mới, hai bên lệch nhau. Đo được trên một máy thật: giao
# diện không còn ô mã xác nhận, nhưng máy chủ vẫn trả "Thiếu mã xác nhận" nên không
# ai đăng nhập được. Triệu chứng nhìn như lỗi giao diện, còn nguyên nhân nằm ở chính
# cái ảnh không được dựng lại.
#
# Có sẵn lớp cache thì bước này tốn chưa tới một giây khi không có gì đổi.
echo "[ĐANG DỰNG] Ảnh API..."
docker compose build api

# Gọi đích danh dịch vụ chứ không "docker compose up -d" trần: chạy trần kéo theo
# cả những dịch vụ sau hồ sơ có profile riêng, ví dụ bộ quét virus.
docker compose up -d postgres api

echo "[ĐANG ĐỢI] API sẵn sàng..."
for i in $(seq 1 60); do
  if curl -sf http://localhost:4000/health >/dev/null 2>&1; then
    echo "[OK] API sẵn sàng tại http://localhost:4000"
    break
  fi
  [ "$i" -eq 60 ] && { echo "[LỖI] API không lên sau 120 giây. Xem: docker compose logs api"; exit 1; }
  sleep 2
done

# ---------- Dịch vụ OCR thật ----------
# CHỌN OCR THẬT LÀ PHẢI CHẠY THẬT.
#
# Ban đầu bước này không tồn tại: script chỉ khởi động postgres và api để tránh kéo
# theo ảnh ~5GB. Nhưng người dùng chọn OCR THẬT chính là để có dịch vụ đó. Bỏ qua
# nó thì lựa chọn ấy là một lời hứa suông — trên máy đã từng chạy thì nó vẫn lên
# nhờ container cũ nên không ai thấy gì, còn trên MÁY MỚI thì không có gì cả và hệ
# thống lặng lẽ tụt về Tesseract trong trình duyệt, nhận dạng xấu hơn hẳn mà không
# báo một câu.
#
# Không dùng "--build": có ảnh rồi thì dùng lại, không dựng lại từ đầu mỗi lần mở.
if [ -z "${VITE_OCR_DEMO:-}" ]; then
  echo
  echo "[ĐANG KHỞI ĐỘNG] Dịch vụ OCR thật (PaddleOCR + VietOCR)..."
  # Hỏi chính compose xem ảnh đã dựng chưa, thay vì đoán tên ảnh: tên ảnh sinh từ
  # TÊN THƯ MỤC dự án, nên đoán cứng là sai ngay khi ai đó tải về với tên khác.
  if [ -z "$(docker compose images -q ocr-service 2>/dev/null)" ]; then
    echo "  Lần đầu trên máy này: Docker phải tải và dựng ảnh khoảng 5 GB."
    echo "  Việc này có thể mất 10-30 phút tuỳ đường truyền. Cứ để cửa sổ này chạy."
  fi
  # DỰNG ẢNH LÀ MỘT BƯỚC RIÊNG, không gộp vào "up -d". Gộp lại thì khi dựng ảnh
  # hỏng, "up" trả về lỗi rỗng không và người dùng không biết hỏng ở đâu. Tách ra
  # thì lỗi thật của apt hay pip hiện thẳng ra màn hình họ đang nhìn.
  if ! docker compose build ocr-service; then
    echo
    echo "[CẢNH BÁO] Không dựng được ảnh Docker cho dịch vụ OCR thật."
    echo "           Lỗi thật nằm ngay phía trên dòng này."
    echo
    echo "           Nếu thấy nhiều dòng \"Tried to start delayed item deb.debian.org\""
    echo "           thì là máy không tải được gói hệ thống. Thử đổi mạng khác, hoặc"
    echo "           đặt DNS cho Docker: thêm  \"dns\": [\"8.8.8.8\", \"1.1.1.1\"]  vào"
    echo "           /etc/docker/daemon.json rồi khởi động lại Docker."
    echo
    echo "           Hệ thống vẫn chạy được. Trong lúc đó OCR dùng Tesseract trong"
    echo "           trình duyệt — độ chính xác thấp hơn hẳn PaddleOCR + VietOCR."
  elif docker compose up -d ocr-service; then
    echo "[ĐANG ĐỢI] Dịch vụ OCR nạp mô hình — lần đầu mất 1-3 phút..."
    ocr_len=""
    for i in $(seq 1 150); do
      if curl -sf http://localhost:8000/health >/dev/null 2>&1; then ocr_len=1; break; fi
      sleep 2
    done
    if [ -n "$ocr_len" ]; then
      echo "[OK] Dịch vụ OCR thật sẵn sàng tại http://localhost:8000"
    else
      echo "[CẢNH BÁO] Dịch vụ OCR chưa sẵn sàng sau 5 phút."
      echo "           Giao diện vẫn mở được, nhưng phần OCR sẽ hiện \"Chưa chạy\" và tạm"
      echo "           dùng Tesseract trong trình duyệt — độ chính xác thấp hơn hẳn."
      echo "           Xem lỗi: docker compose logs ocr-service"
    fi
  else
    echo "[CẢNH BÁO] Không khởi động được dịch vụ OCR thật."
    echo "           Hệ thống vẫn chạy, nhưng sẽ nhận dạng bằng Tesseract trong trình"
    echo "           duyệt — độ chính xác thấp hơn hẳn PaddleOCR + VietOCR."
    echo "           Xem lỗi: docker compose logs ocr-service"
  fi
fi

[ -n "${QLCV_CHI_KIEM_TRA:-}" ] && { echo; echo "[KIỂM TRA XONG] Bỏ qua bước mở giao diện."; exit 0; }

echo
echo "============================================================"
echo "  Mở giao diện tại http://localhost:5173"
echo
echo "  Đăng nhập: bấm \"Tài khoản demo — đăng nhập nhanh\""
echo "  Ctrl+C để tắt."
echo "============================================================"
# Chế độ OCR: dịch vụ thật là ảnh Docker ~5 GB và mỗi trang tốn 30-80 giây CPU.
# Chỉ muốn xem luồng nghiệp vụ thì dùng demo — trả về công văn dựng sẵn, và giao
# diện ghi rõ đó là nội dung dựng sẵn.
#   ./run.sh demo    hoặc    VITE_OCR_DEMO=true ./run.sh
# Cổng riêng cho chế độ demo: Vite tự nhảy cổng khi 5173 đang bận, còn script vẫn
# mở 5173 — tức mở đúng bản OCR thật đang chạy. Tách cổng thì hai bản chạy song
# song được, và địa chỉ mở lên luôn đúng bản vừa bật.
CONG=5173
if [ "${1:-}" = "demo" ]; then
  export VITE_OCR_DEMO=true
  CONG=5174
  echo "[CHẾ ĐỘ DEMO] OCR trả về nội dung dựng sẵn, không nhận dạng thật."
  echo "              Chạy ở cổng 5174 để không đụng bản OCR thật ở 5173."
fi

echo
(command -v xdg-open >/dev/null && xdg-open "http://localhost:$CONG" || open "http://localhost:$CONG") 2>/dev/null &
# --strictPort: hỏng thì báo thẳng thay vì lặng lẽ nhảy cổng, rồi địa chỉ vừa mở
# lại trỏ tới một bản khác hẳn.
exec npm run dev -- --port "$CONG" --strictPort
