FROM node:20-alpine

# Font DejaVu (giấy phép mở, có đủ dấu tiếng Việt) để nhúng vào PDF công văn đã ký
RUN apk add --no-cache font-dejavu

WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY src ./src

# Kho chứng thư CA gốc — PHẢI vào ảnh, không thì mọi chữ ký của cơ quan nhà nước
# đều tụt về "chưa xác định tin cậy" trên bản chạy thật trong khi ở máy phát triển
# vẫn xanh. Đây đúng kiểu hỏng chỉ lộ ra sau khi phát hành: gói tar có mang thư mục
# này lên máy chủ, nhưng ảnh Docker thì không chép vào nên container không thấy.
COPY kho-ca ./kho-ca

EXPOSE 4000
CMD ["node", "src/server.js"]
