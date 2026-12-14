# Xác thực OCSP responder — RFC 6960

## Hành vi đã bổ sung

`src/ocsp.js` xác thực phản hồi trước khi trả trạng thái `con_hieu_luc`,
`da_thu_hoi` hoặc `khong_biet`. Phản hồi không vượt qua kiểm tra trả
`khong_tra_duoc`, kèm lý do; không được lưu vào cache.

- Kiểm chữ ký trên **nguyên byte DER của ResponseData**, bằng `node:crypto`.
- Đối chiếu ResponderID byName/byKey với chứng thư thực sự xác minh chữ ký.
  Hỗ trợ tên thông dụng dùng UTF8String, PrintableString, IA5String, BMPString;
  chuẩn hoá RDN thay vì so byte giữa các cách mã hoá tên tương đương.
- Chấp nhận CA phát hành ký trực tiếp, hoặc responder do **chính khoá CA đó**
  cấp trực tiếp, có EKU `id-kp-OCSPSigning`. Delegate có KeyUsage phải cho
  `digitalSignature`; chứng thư còn hạn tại lúc kiểm tra và `producedAt`.
- Chính sách thu hồi responder: delegate phải có extension
  `id-pkix-ocsp-nocheck` do CA ký, giá trị DER NULL. Chưa triển khai CRL/OCSP
  đệ quy cho delegate thiếu nocheck; trường hợp đó báo không xác minh được.
- Khớp CertID theo issuerNameHash, issuerKeyHash và serial. Tìm đúng
  SingleResponse, kể cả khi không đứng đầu; từ chối trạng thái trùng cho một CertID.
- Kiểm `producedAt`, `thisUpdate`, `nextUpdate`. Độ lệch đồng hồ cho phép:
  5 phút. Nếu thiếu nextUpdate, thisUpdate phải trong 24 giờ. Đây là chính sách
  cục bộ, không phải các hằng số bắt buộc của RFC.
- Chặn DER bị cắt ngắn, byte thừa, độ dài vô hạn/không tối giản, chữ ký có bit
  thừa, extension critical chưa hỗ trợ. Body HTTP tối đa 1 MiB.
- Cache gắn với URL và fingerprint của **cả người ký và CA**. Chỉ lưu good/revoked
  đã xác thực, tối đa 6 giờ và không quá nextUpdate/hiệu lực chứng thư. Kiểm lại
  DER lúc dùng cache, không chia sẻ đối tượng kết quả có thể bị sửa.

Thuật toán ký hỗ trợ: RSA PKCS#1 v1.5 với SHA-1/256/384/512,
ECDSA với SHA-256/384/512 và DSA/SHA-1. SHA-1 ở đây dùng cho tương thích responder
cũ, không phải thuật toán được chọn cho chữ ký PDF mới. CertID hỗ trợ SHA-1/SHA-256;
ResponderID byKey dùng SHA-1 theo RFC. Thuật toán khác, kể cả RSA-PSS, bị từ chối
rõ ràng, không chuyển sang chế độ bỏ kiểm chữ ký.

## Tích hợp

API `traThuHoi(certNguoiKy, certCa, { hanCho })` và bốn trạng thái cũ giữ nguyên.
CA phải là nhà phát hành của chứng thư được hỏi; ứng dụng lấy CA từ kho tin cậy
qua `timCaCua`, không lấy CA tin cậy từ phản hồi mạng.

`pades.js` đưa thông tin responder và các mốc thời gian vào `thuHoi` để API trả
ra được bằng JSON. Trạng thái mạng/xác thực thất bại vẫn giữ kết luận toàn vẹn/
chuỗi chứng thư hiện có **kèm cảnh báo chưa kiểm được thu hồi**; nhãn Trusted của
PDF không có nghĩa trạng thái thu hồi chắc chắn đã được kiểm tra. Không biến lỗi
OCSP thành bằng chứng chứng thư bị thu hồi. Đường tiếp nhận công văn giữ timeout.

Phép kiểm offline `xacThucTraLoiOcsp(der, cert, ca, { moc })` phục vụ test.
Đường mạng luôn dùng đồng hồ máy chủ, không nhận mốc thời gian do client khai.

## Chạy kiểm thử

Từ thư mục gốc repo, khi Node và OpenSSL có trong PATH:

```powershell
npm run test:ocsp
```

Trên máy Windows hiện tại, nếu chưa tìm thấy OpenSSL:

```powershell
$env:PATH = 'C:\Program Files\Git\usr\bin;' + $env:PATH
npm run test:ocsp
```

`npm run test:unit` đã bao gồm bộ OCSP mới. Muốn lưu kết quả thực chạy ra JSON:

```powershell
$env:OCSP_TEST_REPORT = Join-Path $env:TEMP 'ocsp_tests.json'
npm run test:ocsp
```

Kết quả chạy đã xác nhận: **51/51 ca đạt**. Chứng thư, khoá và phản hồi được
sinh/ký thật cho kiểm thử; chỉ giả lập truyền HTTP. Ca hợp lệ gồm CA/delegate,
RSA/ECDSA, tên tương đương và CA chỉ có keyCertSign/cRLSign. Ca giả mạo gồm sửa
ResponseData/chữ ký, tự ký, cùng tên CA nhưng khác khoá, cấp qua trung gian,
thiếu EKU/quyền ký/nocheck, sai CertID/ResponderID, phản hồi cũ và DER hỏng.
Có kiểm tra cache và tích hợp cảnh báo trên PDF thật. OpenSSL độc lập chấp nhận
các phản hồi hợp lệ được dùng làm đối chứng tương thích.

Hồ sơ kết quả thực chạy: `ocsp_tests.json` (lưu cục bộ, không kèm trong kho).
Trong cùng thư mục có `reproduction.json`, các phản hồi DER và log kiểm tra.
`npm run test:unit` (29 file ứng dụng, gồm OCSP) và `npm run typecheck`
đã chạy thành công. Typecheck ban đầu thiếu gói `@types/react-dom` trong
node_modules; đã cài đúng phiên bản được khai báo sẵn rồi kiểm tra lại đạt.

Đã sửa trực tiếp `C:\Users\nguoi-dung\Downloads\Article_Title_hoan_thien.tex`,
bổ sung mục OCSP responder-validation tests, mô tả Methods, RQ2, Limitations
và Conclusion. PDF đã biên dịch lại thành công bằng Tectonic với BibTeX;
không có trích dẫn `[?]`; các trang có nội dung OCSP mới đã được xem trực quan.

## Giới hạn và cách báo cáo trong bài

- Đây là kiểm thử xác thực mật mã bằng chứng thư thử nghiệm, **không phải**
  thử nghiệm tích hợp thành công với mọi CA sản xuất hoặc kiểm định toàn bộ RFC.
- Chưa có validated CRL, RSA-PSS, quản lý responder pinning hay nonce. Không
  tuyên bố chống mọi replay: phản hồi ký sẵn vẫn có thể được dùng trong cửa sổ
  hiệu lực đã kiểm tra. Cache không vượt cửa sổ này.
- Không suy ra tính hợp lệ lịch sử của chữ ký chỉ từ OCSP hiện tại hoặc thời
  điểm CMS do bên ký khai; đánh giá dài hạn cần dấu thời gian tin cậy/chính sách riêng.
- Kết quả này giải quyết hạng mục OCSP, không thay cho hai benchmark OCR độc lập
  và metadata đang chờ dữ liệu/huấn luyện.

Nguồn chuẩn: [RFC 6960 §§3.2, 4.2.1, 4.2.2.2–3](https://www.rfc-editor.org/rfc/rfc6960.html),
[Node crypto.verify](https://nodejs.org/api/crypto.html#cryptoverifyalgorithm-data-key-signature-callback).
