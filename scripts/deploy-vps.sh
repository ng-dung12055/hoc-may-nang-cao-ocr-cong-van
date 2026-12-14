#!/usr/bin/env bash
# Phát hành hệ thống lên VPS.
#
#   ./scripts/deploy-vps.sh            # phát hành cả giao diện và API
#   ./scripts/deploy-vps.sh web        # chỉ giao diện (nhanh, không khởi động lại API)
#   ./scripts/deploy-vps.sh api        # chỉ API + schema database
#
# Yêu cầu: đã cấu hình đăng nhập SSH tới máy chủ (khóa hoặc biến VPS_PASSWORD).
#
# NÊN DÙNG KHOÁ, không dùng mật khẩu. Dùng mật khẩu thì mật khẩu root phải nằm
# trong biến môi trường của mọi lệnh triển khai — dễ lọt vào lịch sử shell, vào log
# CI, vào ảnh chụp màn hình. Dựng khoá một lần:
#
#     ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -N ""
#     ssh-copy-id root@dia-chi-may-chu          # hoặc chép tay vào authorized_keys
#     ssh root@dia-chi-may-chu "echo OK"        # phải vào được, không hỏi mật khẩu
#
# Xong thì chạy thẳng ./scripts/deploy-vps.sh, không cần VPS_PASSWORD nữa.
# Bí mật production nằm ở deploy/.env.prod trên máy phát triển và /root/<...>/.env
# trên máy chủ — tệp này KHÔNG chứa mật khẩu nào.
set -euo pipefail

VPS_HOST="${VPS_HOST:-dia-chi-may-chu}"
VPS_USER="${VPS_USER:-root}"
DOMAIN="${DEPLOY_DOMAIN:-ocr.example.com}"
REMOTE_DIR="${REMOTE_DIR:-/root/qlcv-ocr-cks}"
WEB_ROOT="${WEB_ROOT:-/var/www/ocr-qlcv}"
TARGET="${1:-all}"

cd "$(dirname "$0")/.."

# Đăng nhập bằng mật khẩu chỉ khi được cung cấp qua biến môi trường; ưu tiên khóa SSH.
SSH_OPTS=(-o StrictHostKeyChecking=no -o ConnectTimeout=20)
if [ -n "${VPS_PASSWORD:-}" ]; then
	ASKPASS="$(mktemp)"
	printf '#!/bin/sh\nprintf "%%s\\n" "$VPS_PASSWORD"\n' > "$ASKPASS"
	chmod +x "$ASKPASS"
	export SSH_ASKPASS="$ASKPASS" SSH_ASKPASS_REQUIRE=force DISPLAY="${DISPLAY:-:0}" VPS_PASSWORD
	SSH_OPTS+=(-o PreferredAuthentications=password -o PubkeyAuthentication=no)
	trap 'rm -f "$ASKPASS"' EXIT
fi

remote() { ssh "${SSH_OPTS[@]}" "$VPS_USER@$VPS_HOST" "$@"; }
upload() { scp "${SSH_OPTS[@]}" "$@"; }

STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

echo "==> Máy chủ: $VPS_USER@$VPS_HOST   ·   tên miền: $DOMAIN"

if [ "$TARGET" = "all" ] || [ "$TARGET" = "web" ]; then
	echo "==> Kiểm tra kiểu và đóng gói giao diện (API https://$DOMAIN/api · OCR https://$DOMAIN/ocr)"
	VITE_API_URL="https://$DOMAIN/api" VITE_OCR_SERVICE_URL="https://$DOMAIN/ocr" npm run build

	# Chặn phát hành nếu bí mật hoặc dữ liệu trình diễn lọt vào gói
	if grep -rqE "admin123|vtdv123|ld123|SNV-CCHC" dist/assets/*.js; then
		echo "LỖI: gói phát hành chứa mật khẩu mẫu hoặc công văn dựng sẵn — dừng lại." >&2
		exit 1
	fi

	# Chế độ OCR demo TUYỆT ĐỐI không được lên production. Nó trả về một công văn
	# dựng sẵn thay vì nhận dạng thật; lọt lên bản chạy thật là hệ thống công văn của
	# một cơ quan nhà nước lặng lẽ ghi vào sổ những nội dung bịa.
	#
	# ocrDemo.ts đã gài `import.meta.env.DEV` nên Vite loại hẳn nhánh đó khi đóng
	# gói. Đây là lớp thứ hai: soi chính gói vừa dựng. Hai lớp vì một lớp dựa vào
	# hành vi của công cụ dựng, mà công cụ thì có ngày đổi.
	if grep -rq "CHẾ ĐỘ DEMO" dist/assets/*.js; then
		echo "LỖI: gói phát hành chứa chế độ OCR DEMO — dừng lại." >&2
		echo "      Kiểm biến môi trường VITE_OCR_DEMO rồi dựng lại." >&2
		exit 1
	fi

	tar czf "$STAGE/web.tgz" -C dist .
	upload "$STAGE/web.tgz" "$VPS_USER@$VPS_HOST:/tmp/qlcv-web.tgz"
	# KHÔNG xoá sạch thư mục web trước khi giải nén. Tên tệp tài nguyên có vân tay
	# nội dung nên bản cũ và bản mới sống chung vô hại, còn xoá sạch thì mọi tab
	# đang mở sẽ vỡ ngay khi người dùng chuyển sang một màn hình nạp trễ: index.html
	# trong tab vẫn trỏ tới tên tệp cũ, mà tệp đó đã bị xoá -> "Failed to fetch
	# dynamically imported module". Giữ bản cũ một tuần rồi mới dọn.
	remote "mkdir -p $WEB_ROOT && tar xzf /tmp/qlcv-web.tgz -C $WEB_ROOT && rm /tmp/qlcv-web.tgz 		&& find $WEB_ROOT/assets -type f -mtime +7 -delete 2>/dev/null || true 		&& chown -R www-data:www-data $WEB_ROOT"
	echo "    giao diện đã cập nhật"
fi

if [ "$TARGET" = "all" ] || [ "$TARGET" = "api" ]; then
	echo "==> Đẩy mã API và lược đồ database"
	tar czf "$STAGE/api.tgz" --exclude='services/api/node_modules' \
		services/api database/init database/migrations database/moc-do scripts deploy/docker-compose.prod.yml
	upload "$STAGE/api.tgz" "$VPS_USER@$VPS_HOST:/tmp/qlcv-api.tgz"
	# GIẢI NÉN RỒI TRÁO, không giải đè.
	#
	# Gói tar chỉ THÊM tệp, không bao giờ bỏ tệp đã xoá ở máy phát triển. Đo được:
	# gỡ hẳn mã xác nhận khỏi mã nguồn, phát hành xong, `services/api/src/maXacNhan.js`
	# vẫn nằm nguyên trên máy chủ và vẫn được COPY vào ảnh Docker. Lần này nó vô hại
	# vì không còn ai import; nhưng một mô-đun xác thực đã bị gỡ mà vẫn sống trong bản
	# chạy thật là đúng thứ không được phép xảy ra lặng lẽ.
	#
	# Giải nén ra chỗ khác TRƯỚC rồi mới tráo: giải nén hỏng giữa chừng thì bản đang
	# chạy còn nguyên, thay vì bị xoá mất mã nguồn.
	remote "set -e
		cd $REMOTE_DIR
		rm -rf /tmp/qlcv-api-moi && mkdir -p /tmp/qlcv-api-moi
		tar xzf /tmp/qlcv-api.tgz -C /tmp/qlcv-api-moi && rm /tmp/qlcv-api.tgz
		for d in services/api/src database/migrations database/init database/moc-do scripts; do
			[ -d /tmp/qlcv-api-moi/\$d ] || continue
			rm -rf \$d && mkdir -p \$(dirname \$d) && mv /tmp/qlcv-api-moi/\$d \$d
		done
		cp -r /tmp/qlcv-api-moi/. . 2>/dev/null || true
		rm -rf /tmp/qlcv-api-moi
		mv -f deploy/docker-compose.prod.yml ./docker-compose.yml && rmdir deploy 2>/dev/null || true
		docker compose up -d --build"
	echo "    API đã khởi động lại"
fi

if [ "$TARGET" = "ocr" ]; then
	echo "==> Xây và khởi động dịch vụ OCR (PaddleOCR + VietOCR) — mất khá lâu ở lần đầu"
	tar czf "$STAGE/ocr.tgz" services/ocr-service deploy/docker-compose.prod.yml
	upload "$STAGE/ocr.tgz" "$VPS_USER@$VPS_HOST:/tmp/qlcv-ocr.tgz"
	remote "set -e
		cd $REMOTE_DIR
		tar xzf /tmp/qlcv-ocr.tgz && rm /tmp/qlcv-ocr.tgz
		mv -f deploy/docker-compose.prod.yml ./docker-compose.yml && rmdir deploy 2>/dev/null || true
		docker compose --profile ocr up -d --build ocr-service"
	echo "    OCR service đã khởi động"
fi

echo "==> Kiểm tra sau phát hành"
sleep 5
curl -fsS -m 20 "https://$DOMAIN/api/health" && echo
curl -fsS -o /dev/null -m 20 -w "    giao diện: HTTP %{http_code}\n" "https://$DOMAIN/"
echo "Xong. Mở https://$DOMAIN"
