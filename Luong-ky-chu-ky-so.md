# Luồng ký chữ ký số công văn đi

Tài liệu mô tả toàn bộ quy trình ký số một công văn đi trong hệ thống QLCV-OCR-CKS, từ lúc Lãnh đạo phê duyệt đến khi Văn thư phát hành và các lần xác minh về sau. Mọi mô tả đều bám theo mã nguồn đang chạy; mỗi bước có ghi tệp và hàm tương ứng để đối chiếu.

Cập nhật: 25/09/2026, theo nhánh `develop`.

---

## 1. Tổng quan

### 1.1. Chuỗi trạng thái của công văn đi

```
DU_THAO → CHO_DUYET_PHONG → CHO_DUYET_DON_VI → CHO_KY_SO → DA_KY_SO → DA_PHAT_HANH → DA_GUI → LUU_TRU
                                                   ↑            │
                                                   └── từ chối ký ──→ DU_THAO
```

| Trạng thái | Nhãn | Ai xử lý |
|---|---|---|
| `DU_THAO` | Dự thảo | Chuyên viên soạn và trình |
| `CHO_DUYET_PHONG` | Chờ duyệt phòng | Trưởng phòng duyệt cấp phòng |
| `CHO_DUYET_DON_VI` | Chờ duyệt đơn vị | Lãnh đạo duyệt cấp đơn vị, chọn cách ký |
| `CHO_KY_SO` | Chờ ký số | Người được giao ký số |
| `DA_KY_SO` | Đã ký số | Văn thư đơn vị cấp số, ghi sổ, phát hành |
| `DA_PHAT_HANH` | Đã phát hành | Văn thư gửi đi |

Định nghĩa: `src/app/context/DocumentContext.tsx`.

### 1.2. Các vai trò tham gia

| Vai trò | Mã | Việc trong luồng ký |
|---|---|---|
| Lãnh đạo đơn vị | `ld` | Phê duyệt cấp đơn vị; ký trực tiếp hoặc ủy quyền cho Trưởng phòng |
| Trưởng phòng | `tp` | Ký theo ủy quyền, chỉ trong phạm vi một văn bản |
| Văn thư đơn vị | `vtdv` | Kiểm chữ ký, đóng dấu điện tử, cấp số, ghi sổ, phát hành |
| Quản trị viên | `admin` | Thu hồi chứng thư, đặt mức tin cậy |

### 1.3. Nguyên tắc thiết kế

1. **Khóa bí mật không rời máy người ký.** Cặp khóa RSA-2048 sinh bằng Web Crypto ngay trong trình duyệt, khóa bí mật đặt cờ non-extractable và lưu trong IndexedDB. Máy chủ chỉ giữ khóa công khai.
2. **Máy chủ tự xác minh trước khi ghi.** Máy chủ dựng lại chuỗi nội dung đã ký từ dữ liệu của chính nó, không tin chuỗi trình duyệt gửi lên. Chữ ký chỉ được ghi sổ khi kiểm đạt.
3. **Mỗi văn bản ký đúng một lần**, và chỉ ở trạng thái `CHO_KY_SO`.
4. **Ghi chữ ký và đổi trạng thái trong cùng một giao dịch CSDL.** Hoặc cả hai, hoặc không gì cả.
5. **Nét ký hiển thị không có giá trị pháp lý.** Giá trị pháp lý thuộc về chữ ký RSA trên nội dung; ảnh nét ký chỉ để in lên PDF.
6. **Thu hồi và hết hạn chứng thư so theo thời điểm ký**, không phải thời điểm kiểm. Chữ ký hợp lệ tạo trước mốc thu hồi vẫn giữ giá trị.

---

## 2. Thành phần mã nguồn

### 2.1. Phía trình duyệt

| Tệp | Vai trò |
|---|---|
| `src/app/components/ld/DigitalSign.tsx` | Màn "Ký số văn bản" / "Ký số được ủy quyền": hàng đợi, chọn nét ký, xác thực khóa, ký, từ chối |
| `src/app/services/cryptoService.ts` | Sinh khóa, dựng payload, ký, xác minh, cấp chứng thư X.509, ký PAdES |
| `src/app/utils/signingAuthorization.ts` | Hàm `canUserSignDocument`: ai được ký văn bản nào |
| `src/app/components/documents/DocumentDetailPage.tsx` | Lãnh đạo giao người ký (`assignElectronicSigner`); Văn thư phát hành |
| `src/app/services/apiClient.ts` | Gọi các tuyến API bên dưới |
| `src/app/components/shared/SigningTracker.tsx` | Theo dõi tiến trình ký |

### 2.2. Phía máy chủ (`services/api/src/`)

| Tệp | Vai trò |
|---|---|
| `server.js` | Các tuyến `/certificates`, `/signatures`, `/chung-thu/*`, `/pades/*` |
| `chuKySo.js` | `dungPayloadKy`, `kiemChuKyRsa`, `kiemChungThu`, `kiemMotLanKy` |
| `kyPades.js` | `chuanBiKy`, `hoanTatKy`: ký PDF chuẩn PAdES hai chặng |
| `pades.js` | Đọc và xác minh chữ ký trong tệp PDF |
| `ocsp.js` | Tra thu hồi chứng thư qua OCSP (RFC 6960) |
| `authorization.js` | `assertCanSaveDocument`: quy tắc chuyển trạng thái theo vai trò |

### 2.3. Các tuyến API

| Tuyến | Ai gọi | Việc |
|---|---|---|
| `POST /certificates` | Người ký, khi mở màn ký | Đăng ký khóa công khai vào sổ chứng thư |
| `GET /certificates` | Người ký, trước khi ký | Kiểm chứng thư của mình còn hiệu lực |
| `POST /certificates/:serial/revoke` | Admin | Thu hồi chứng thư |
| `POST /signatures` | Người ký | Ghi chữ ký sau khi máy chủ xác minh; chuyển `DA_KY_SO` |
| `POST /chung-thu/chuan-bi` | Người ký, lần đầu | Máy chủ dựng thân chứng thư X.509, trả byte cần ký |
| `POST /chung-thu/hoan-tat` | Người ký, lần đầu | Máy chủ lắp chữ ký, trả chứng thư DER |
| `POST /pades/chuan-bi` | Người ký | Máy chủ dựng PDF có chỗ trống chữ ký, trả byte cần ký |
| `POST /pades/hoan-tat` | Người ký | Máy chủ lắp CMS SignedData vào PDF, lưu tệp |
| `POST /pades/verify` | Bất kỳ người dùng | Xác minh chữ ký trong một tệp PDF tải lên |
| `GET/POST/DELETE /me/signatures` | Người ký | Quản lý mẫu nét ký hiển thị |

### 2.4. Bảng dữ liệu liên quan

| Bảng | Nội dung |
|---|---|
| `documents` | Hàng công văn; các cột `current_status`, `signature_status`, `signer_name`, `signed_at_text`, `signing_delegation`, `digital_signature` |
| `digital_signatures` | Sổ chữ ký chỉ ghi thêm: người ký, chứng thư, thuật toán, mã băm, giá trị chữ ký, thời điểm |
| `certificates` | Sổ chứng thư: serial, chủ thể, khóa công khai PEM, hiệu lực, cờ thu hồi và mốc thu hồi |
| `signing_delegations` | Giấy ủy quyền ký: `ACTIVE` → `CONSUMED` / `REVOKED` |
| `user_signatures` | Mẫu nét ký hiển thị của từng người |

---

## 3. Luồng chi tiết

### Bước 1. Lãnh đạo phê duyệt và giao người ký

Vị trí: `assignElectronicSigner(signerRole)` trong `DocumentDetailPage.tsx`.

Khi công văn ở `CHO_DUYET_DON_VI`, Lãnh đạo chọn một trong hai:

**a) Ký trực tiếp** (`signerRole = "ld"`)

- `current_status` → `CHO_KY_SO`
- `assignedSignerRole = "ld"`, `assignedSignerId = <username Lãnh đạo>`
- `signingAuthority = "direct"`, `signatureStatus = "pending"`
- Chuyển ngay sang màn `/ld/sign` với văn bản đã chọn sẵn.

**b) Ủy quyền cho Trưởng phòng** (`signerRole = "tp"`)

- Người được ủy quyền phải là **tài khoản thật** trong danh bạ, có vai trò `tp` và **cùng phòng soạn thảo** với công văn. Không có tài khoản phù hợp thì báo lỗi và không chuyển trạng thái.
- `current_status` → `CHO_KY_SO`, `assignedSignerRole = "tp"`, `signingAuthority = "delegated"`
- Sinh giấy ủy quyền `signingDelegation`:

```json
{
  "authorizationRef": "UQ-<MÃ HỒ SƠ>-<6 số cuối timestamp>",
  "delegatedById": "<id Lãnh đạo>",
  "delegatedByName": "<tên Lãnh đạo>",
  "delegatedToId": "<username Trưởng phòng>",
  "delegatedToName": "<tên Trưởng phòng>",
  "delegatedToPosition": "Trưởng phòng",
  "documentId": "<id hồ sơ>",
  "draftingDept": "<phòng soạn thảo>",
  "scope": "single_document",
  "createdAt": "<dd/mm/yyyy hh:mm:ss>",
  "status": "active"
}
```

Phạm vi luôn là **một văn bản**. Trưởng phòng không dùng được giấy này cho văn bản khác.

### Bước 2. Xác định ai được ký

Vị trí: `canUserSignDocument(document, user)` trong `signingAuthorization.ts`. Hàm này lọc hàng đợi trên màn ký, và máy chủ kiểm lại cùng bộ quy tắc ở `assertCanSaveDocument` khi ghi chữ ký.

Điều kiện chung:

1. Người dùng có vai trò `ld` hoặc `tp`.
2. Công văn đang ở `CHO_KY_SO`.
3. `assignedSignerRole` trùng vai trò người dùng **và** `assignedSignerId` trùng người dùng. So khớp theo cả `id`, `username`, `name` (không phân biệt hoa thường) để bền khi hệ thống chuyển từ hồ sơ cục bộ sang tài khoản trong CSDL.

Điều kiện riêng:

- **Lãnh đạo**: `signingAuthority === "direct"`.
- **Trưởng phòng**: `signingAuthority === "delegated"`, cùng phòng soạn thảo, và giấy ủy quyền phải: `status === "active"`, `scope === "single_document"`, `documentId` trùng hồ sơ này, `draftingDept` trùng phòng, `delegatedToId` trùng người dùng.

Thiếu bất kỳ điều kiện nào thì văn bản không hiện trong hàng đợi, và gọi thẳng API cũng bị 403.

### Bước 3. Khởi tạo danh tính ký trong trình duyệt

Vị trí: `useEffect` đầu tiên trong `DigitalSign.tsx`, gọi `getOrCreateSigningIdentity(userId, subjectName)` ở `cryptoService.ts`.

- Lần đầu: sinh cặp khóa `RSASSA-PKCS1-v1_5`, 2048 bit, hash SHA-256, `extractable = false`. Xuất khóa công khai dạng SPKI → PEM, tính vân tay SHA-256 dạng `AA:BB:...`. Tạo mô tả chứng thư (`DemoCertificate`: serial, subject, issuer, hiệu lực). Lưu tất cả vào IndexedDB.
- Lần sau: nạp lại từ IndexedDB.
- Sau khi có danh tính, gọi `POST /certificates` để đăng ký **khóa công khai** vào sổ chứng thư máy chủ. Không nối được máy chủ thì vẫn cho thao tác tiếp, sẽ đăng ký lại lần sau. Tuy nhiên bước ghi chữ ký (bước 6) sẽ trượt nếu máy chủ không có chứng thư, nên thực tế phải đăng ký thành công mới ký được.

Tiêu đề màn: Lãnh đạo thấy "Ký số văn bản", Trưởng phòng thấy "Ký số được ủy quyền".

### Bước 4. Chuẩn bị trên màn ký

1. **Chọn văn bản** trong hàng đợi (`pendingDocuments`). Có thể mở tệp gốc để đối soát (`openOriginalFile`).
2. **Chọn nét ký hiển thị** (`method`): mẫu đã lưu trên máy chủ (`saved`), vẽ tay trên canvas (`draw`), tải ảnh (`upload`), hoặc gõ tên theo phông (`text`, được vẽ thành ảnh bằng `veChuKyChuThanhAnh`). Mẫu vẽ hoặc tải có thể lưu lại qua `POST /me/signatures`.
3. **Chuyển sang chế độ ký số** (`mode = "digital"`).
4. **Xác thực khóa** (`verifyKeyPossession`): trình duyệt ký một nonce ngẫu nhiên bằng khóa bí mật rồi tự xác minh bằng khóa công khai (`proveKeyPossession`). Đạt thì `tokenVerified = true`. Đây là bằng chứng người dùng đang giữ khóa bí mật khớp với khóa công khai đã đăng ký.
5. **Đặt chữ ký lên trang** (`addSigToPDF`): phải có ít nhất một vị trí (`placedSigs.length > 0`). Vị trí đặt chỉ phục vụ hiển thị, không gửi lên máy chủ.

Nút "Ký" chỉ sáng khi: có văn bản, có danh tính, chế độ `digital`, đã xác thực khóa, đã đặt chữ ký, không đang ký, và `canUserSignDocument` đạt.

### Bước 5. Ký trong trình duyệt

Vị trí: `completeSigning` trong `DigitalSign.tsx`.

**5.1. Kiểm chứng thư chưa bị thu hồi.** Gọi `GET /certificates`, tìm theo serial. Bị thu hồi thì dừng ngay với thông báo "Chứng thư ... đã bị thu hồi". Kiểm ở trình duyệt trước để không tạo ra hồ sơ "đã ký" mà sổ chữ ký trống.

**5.2. Dựng payload ký.** `buildDocumentSigningPayload(document, signerName, signedAtIso)` với `SIGNING_PAYLOAD_VERSION = 2`. Chuỗi JSON, **đúng thứ tự khóa** sau:

```json
{
  "v": 2,
  "docId": "...",
  "refNo": "...",
  "title": "...",
  "content": "<content, thiếu thì summary, thiếu nữa thì rỗng>",
  "draftVersion": 1,
  "signer": "<tên người ký>",
  "signedAt": "<ISO 8601>",
  "recipient": "...",
  "type": "...",
  "issueDate": "<document.date — NGÀY VĂN BẢN trên dự thảo>",
  "draftingDept": "...",
  "summary": "..."
}
```

Lưu ý quan trọng:

- Khóa `issueDate` trong payload lấy giá trị `document.date`, **không** phải ngày phát hành. Ngày phát hành chỉ có sau khi Văn thư cấp số, nên không thể nằm trong nội dung đã ký. Giữ tên khóa `issueDate` để chữ ký v2 đã tạo trước đó vẫn xác minh được.
- Máy chủ có bản sao chính xác của hàm này (`dungPayloadKy` trong `chuKySo.js`). Hai bên so nhau bằng chuỗi JSON, nên lệch một khóa hay một dấu phẩy là mọi chữ ký hợp lệ bị báo sai. Bài kiểm `tests/ky-so.test.mjs` canh đúng chỗ đó.
- Payload v1 (chỉ có 8 trường đầu) vẫn được dựng lại khi xác minh chữ ký cũ.

**5.3. Ký.** `signDocumentPayload`: mã hóa payload UTF-8, ký bằng `crypto.subtle.sign` RSASSA-PKCS1-v1_5/SHA-256. Kết quả là bản ghi `DigitalSignatureRecord`:

| Trường | Ý nghĩa |
|---|---|
| `algorithm` | `RSASSA-PKCS1-v1_5` |
| `hashAlgorithm` | `SHA-256` |
| `contentHashSha256` | SHA-256 hex của payload |
| `signatureB64` | Chữ ký RSA, base64 |
| `publicKeyPem`, `publicKeyFingerprint` | Khóa công khai người ký |
| `certificateSerial`, `certificateSubject`, `certificateIssuer`, `certificateValidTo` | Mô tả chứng thư |
| `signerName`, `signedAtIso` | Người và thời điểm ký |
| `payloadVersion` | 2 |
| `displaySignatureImage` | Ảnh nét ký (PNG data URL), **ngoài payload**, chỉ để in lên PDF |

### Bước 6. Máy chủ xác minh và ghi sổ

Vị trí: `POST /signatures` trong `server.js`; kiểm bằng `kiemMotLanKy` trong `chuKySo.js`. Trình duyệt **chờ** tuyến này trả về thành công mới coi là đã ký.

Toàn bộ chạy trong một giao dịch, hàng công văn bị khóa `FOR UPDATE` để hai lượt ký đồng thời không cùng đọc trạng thái cũ.

Thứ tự kiểm:

1. **Trạng thái**: phải là `CHO_KY_SO`. Đang `DA_KY_SO` → 409 "đã được ký số — không ký lại được". Trạng thái khác → 409.
2. **Quyền ký**: `assertCanSaveDocument` với đích `DA_KY_SO`. Trượt → ghi nhật ký an ninh, trả 403.
3. **Chứng thư** (`kiemChungThu`): tìm theo `certificateSerial` trong bảng `certificates`.
   - Không có trên máy chủ → trượt.
   - `user_id` của chứng thư khác người đang ký → trượt (không ký thay được dù gọi thẳng API).
   - Bị thu hồi và thời điểm ký ≥ mốc thu hồi → trượt. Thu hồi mà không có mốc → coi như thu hồi từ đầu.
   - Thời điểm ký ngoài `[valid_from, valid_to]` → trượt.
4. **Chữ ký RSA** (`kiemChuKyRsa`): máy chủ **tự dựng payload từ hàng của mình** rồi kiểm bằng `public_key_pem` lưu trong bảng chứng thư (không dùng khóa trình duyệt gửi kèm). Trượt thì thử lại trên chuỗi trình duyệt nói là đã ký; nếu chuỗi đó lại đạt thì kết luận "chữ ký đúng nhưng ký trên nội dung KHÁC với văn bản đang lưu" để phân biệt giả mạo với sửa sau ký.
5. **Mã băm**: `contentHashSha256` phải bằng SHA-256 của payload máy chủ dựng.

Trượt ở bất kỳ bước nào: ghi nhật ký an ninh với bước trượt (`chứng thư` / `chữ ký` / `nội dung` / `mã băm`) và trả 400.

Đạt: trong cùng giao dịch,

- `INSERT` vào `digital_signatures` với `signature_status = 'SUCCESS'`;
- `UPDATE documents SET current_status = 'DA_KY_SO', signature_status = 'SUCCESS', signer_name, signed_at_text`;
- nếu `signing_delegation.status = "active"` → đổi thành `"consumed"` kèm `consumedAt`, và `signing_delegations` → `CONSUMED`. Việc đánh dấu "đã dùng" là của máy chủ, không đợi lượt lưu từ trình duyệt.

### Bước 7. Trình duyệt lưu hồ sơ

Sau khi `POST /signatures` thành công, `setSignatureRecord(record)` tắt nút ký ngay (dù bước sau hỏng cũng không ký lại được). Rồi gọi `updateOutboundStatus(id, "DA_KY_SO", ...)` với:

- Dòng lịch sử: `Ký RSASSA-PKCS1-v1_5/SHA-256 (WebCrypto) · Hash <16 ký tự đầu>... · Serial <serial>`; nếu ký theo ủy quyền thì thêm tiền tố `Ký số theo ủy quyền UQ-...`.
- Trường hồ sơ: `signMethod = "electronic"`, `signer`, `signedAt`, `certificateSerial`, `signatureStatus = "crypto_signed"`, `digitalSignature = record`, `signingDelegation` giữ nguyên bản đang có (máy chủ đã tự đổi sang consumed).

Lưu hỏng thì báo rõ: "Chữ ký đã được ghi vào sổ, nhưng chưa cập nhật được trạng thái hồ sơ. Tải lại trang để xem lại công văn; KHÔNG ký lại."

### Bước 8. Sinh bản PDF ký chuẩn PAdES

Vị trí: `kyPadesCongVan` trong `cryptoService.ts`; máy chủ `kyPades.js`. **Phải chạy sau bước 7**, vì máy chủ dựng PDF đọc cột `documents.digital_signature` để vẽ khối chữ ký và mã băm; chạy trước thì cột còn rỗng và PDF ra đời không có khối chữ ký.

**8.1. Chứng thư X.509 thật** (`layChungThuX509`, chỉ lần đầu cho mỗi khóa, nhớ theo vân tay khóa trong `localStorage`):

1. `POST /chung-thu/chuan-bi` với khóa công khai PEM → máy chủ dựng thân chứng thư (TBSCertificate), trả `phienId` và byte cần ký.
2. Trình duyệt ký byte đó bằng khóa bí mật (`kyChuoiByte`).
3. `POST /chung-thu/hoan-tat` → máy chủ lắp chữ ký, trả chứng thư DER base64.

Chính người ký ký lên chứng thư của mình: vừa tạo ra nó, vừa chứng minh đang giữ khóa riêng khớp khóa công khai trong đó.

**8.2. Ký PDF ba chặng:**

1. `POST /pades/chuan-bi` (`chuanBiKy`): máy chủ dựng PDF phát hành có chỗ trống 8192 byte cho khối CMS, tính `/ByteRange`, băm SHA-256 vùng byte được ký, gói thành `signedAttrs` (contentType, messageDigest, signingTime), trả về `phienId` và đúng chuỗi byte cần ký. Máy chủ không đụng tới khóa.
2. Trình duyệt ký `signedAttrs` bằng WebCrypto.
3. `POST /pades/hoan-tat` (`hoanTatKy`): máy chủ lắp CMS SignedData (chứng thư + signedAttrs + chữ ký) vào chỗ trống, lưu tệp, trả `fileId` và tên tệp.

Tách chặng như vậy để sau này đổi nguồn khóa từ trình duyệt sang USB token chỉ thay chặng giữa.

Bước này hỏng **không hủy việc ký**: chữ ký đã ghi sổ và hợp lệ, bản PAdES có thể sinh lại. Màn hiện: "Đã ký số xong, nhưng chưa sinh được bản PDF chuẩn PAdES ... vào lại hồ sơ để sinh bản phát hành."

### Bước 9. Từ chối ký

Vị trí: `rejectSigning` trong `DigitalSign.tsx`. Bấm lần đầu mở ô lý do; bấm lần hai với lý do không rỗng thì:

- `current_status` → `DU_THAO`, lịch sử ghi "Từ chối ký và trả lại Chuyên viên chỉnh sửa: <lý do>".
- Xóa `assignedSignerRole`, `assignedSignerId`, `signer`, `signingAuthority`, `signedAt`, `certificateSerial`, `digitalSignature`, các cờ xác minh và đóng dấu.
- `signatureStatus = "rejected"`; giấy ủy quyền (nếu có) → `status: "revoked"`.

Chuyên viên sửa rồi trình lại từ đầu; lượt duyệt mới sinh giấy ủy quyền mới.

### Bước 10. Văn thư cấp số, đóng dấu điện tử, phát hành

Vị trí: nút "Cấp số, ghi sổ & Phát hành" trong `DocumentDetailPage.tsx` (nhánh `DA_KY_SO`), vai trò `vtdv`.

- Khi mở hồ sơ ở `DA_KY_SO`, máy chủ cấp sẵn số sổ đi qua `POST /documents/book-number` (level 1). Xin được số là cấp phát thật, nên chỉ xin khi ô số còn trống.
- Văn thư phải xác nhận: (1) đã kiểm tra chữ ký số của người ký, (2) đã đóng dấu điện tử. Thiếu một trong hai thì bị chặn kèm thông báo.
- Bấm phát hành: `current_status` → `DA_PHAT_HANH`, `bookEntryNo = <số sổ>`, `issueDate = <ngày hôm nay>`, `digitalSignatureVerified = true`, `electronicSealApplied = true`. Lịch sử: "Cấp số N · Đóng dấu điện tử · Ghi sổ cấp 1 · Phát hành".

Vì `issueDate` không nằm trong payload đã ký (xem bước 5.2), chữ ký vẫn xác minh đạt sau khi cấp số.

Nhánh song song: văn bản ký tay đi qua `CHO_PHAT_HANH_GIAY`, Văn thư xác nhận đã nhận bản ký tay, đóng dấu, scan lưu chiểu, rồi phát hành với `paperOriginalVerified = true`.

### Bước 11. Xác minh về sau

**a) Xác minh bản ghi trong hệ thống** (`verifyDocumentSignature` trong `cryptoService.ts`, và `kiemMotLanKy` phía máy chủ):

- Dựng lại payload từ nội dung **hiện tại** của văn bản, đúng `payloadVersion` đã ký.
- Kiểm chữ ký bằng khóa công khai trong bản ghi.
- Kết quả `VALID`: nội dung khớp thời điểm ký. `INVALID` với hai thông điệp phân biệt: mã băm trùng mà chữ ký sai → "chữ ký có thể bị giả mạo"; mã băm khác → "Nội dung văn bản đã thay đổi sau thời điểm ký". `ERROR`: không xác minh được (khóa hỏng, dữ liệu thiếu).
- Chứng thư thu hồi hoặc hết hạn **sau** thời điểm ký không làm chữ ký cũ mất giá trị. Chứng thư thu hồi trước thời điểm ký thì chữ ký không hợp lệ.

**b) Xác minh tệp PDF** (`POST /pades/verify`, `pades.js`, `ocsp.js`):

- Đọc `/ByteRange` và khối CMS trong chính tệp, kiểm mã băm vùng byte, kiểm chữ ký trên `signedAttrs`, đọc chứng thư và thời điểm ký.
- Kiểm chuỗi tin cậy của chứng thư và tra thu hồi qua OCSP với thời hạn chờ ngắn.
- Ba nguyên tắc OCSP: không tra được **không** đồng nghĩa bị thu hồi (trả trạng thái "chưa biết" và nói rõ); không im lặng bỏ qua; không để việc tra chặn tiếp nhận công văn.

Tệp PAdES mở bằng Adobe Reader hay phần mềm khác đều thấy chữ ký, nên nơi nhận không dùng hệ thống này vẫn kiểm được.

---

## 4. Sơ đồ tuần tự

```mermaid
sequenceDiagram
    participant LD as Lãnh đạo / Trưởng phòng
    participant TD as Trình duyệt (DigitalSign)
    participant WC as WebCrypto + IndexedDB
    participant API as Máy chủ API
    participant DB as PostgreSQL
    participant VT as Văn thư đơn vị

    LD->>TD: Phê duyệt, chọn ký trực tiếp / ủy quyền
    TD->>API: PUT hồ sơ → CHO_KY_SO (+ signingDelegation nếu ủy quyền)
    TD->>WC: getOrCreateSigningIdentity (RSA-2048, non-extractable)
    TD->>API: POST /certificates (khóa công khai)
    LD->>TD: Chọn văn bản, nét ký, xác thực khóa, đặt chữ ký
    TD->>WC: proveKeyPossession (ký nonce, tự xác minh)
    TD->>API: GET /certificates (kiểm chưa thu hồi)
    TD->>WC: sign(payload v2) → DigitalSignatureRecord
    TD->>API: POST /signatures
    API->>DB: SELECT ... FOR UPDATE
    API->>API: kiểm trạng thái, quyền, chứng thư, RSA, mã băm
    API->>DB: INSERT digital_signatures; UPDATE documents → DA_KY_SO; ủy quyền → consumed
    API-->>TD: 200
    TD->>API: PUT hồ sơ (digitalSignature, signatureStatus = crypto_signed)
    TD->>API: POST /chung-thu/chuan-bi → ký → /chung-thu/hoan-tat (lần đầu)
    TD->>API: POST /pades/chuan-bi
    API-->>TD: byte cần ký (signedAttrs)
    TD->>WC: sign(signedAttrs)
    TD->>API: POST /pades/hoan-tat (chữ ký + chứng thư DER)
    API->>DB: lưu PDF đã ký PAdES
    VT->>API: Cấp số, đóng dấu điện tử, phát hành → DA_PHAT_HANH
```

---

## 5. Các tình huống lỗi và cách hệ thống xử lý

| Tình huống | Chặn ở đâu | Kết quả |
|---|---|---|
| Người không được giao mở màn ký | `canUserSignDocument` | Văn bản không hiện trong hàng đợi |
| Gọi thẳng `POST /signatures` bằng tài khoản khác | `assertCanSaveDocument` | 403, ghi nhật ký an ninh |
| Trưởng phòng ký khi ủy quyền đã dùng / thu hồi / khác văn bản | Cả hai phía | Không hiện trong hàng đợi; API 403 |
| Ký lần hai cùng văn bản | `POST /signatures` kiểm trạng thái | 409 "đã được ký số" |
| Chứng thư bị thu hồi trước khi ký | Trình duyệt (`GET /certificates`) và máy chủ (`kiemChungThu`) | Dừng, báo liên hệ quản trị viên |
| Chứng thư chưa đăng ký trên máy chủ | `kiemChungThu` | 400 "chứng thư không có trên máy chủ" |
| Nội dung trình duyệt lệch nội dung máy chủ | `kiemChuKyRsa` + thử lại trên chuỗi client | 400 "ký trên nội dung KHÁC với văn bản đang lưu" |
| Mất mạng ngay sau `POST /signatures` | Bước 7 | Chữ ký đã ghi sổ; báo tải lại trang, KHÔNG ký lại |
| Sinh PAdES hỏng | Bước 8 | Chữ ký vẫn hợp lệ; báo sinh lại bản phát hành sau |
| Văn thư chưa kiểm chữ ký / chưa đóng dấu | Nút phát hành | Chặn kèm thông báo |
| Nội dung bị sửa sau khi ký | `verifyDocumentSignature` | `INVALID`, "Nội dung văn bản đã thay đổi sau thời điểm ký" |
| Chứng thư thu hồi sau khi ký | `kiemChungThu` so theo thời điểm ký | Chữ ký cũ vẫn `VALID` |
| OCSP không trả lời | `ocsp.js` | Trạng thái "chưa biết", nêu rõ, không chặn |

---

## 6. Bài kiểm thử liên quan

| Tệp | Kiểm gì |
|---|---|
| `tests/ky-so.test.mjs` | Payload hai bên trùng từng ký tự; kiểm chữ ký, chứng thư, mã băm |
| `tests/ky-phe-duyet.test.mjs` | Ký số quyết định phê duyệt công văn đến (cùng khuôn) |
| `tests/uy-quyen-sau-ky.test.mjs` | Giấy ủy quyền chuyển consumed ngay trong giao dịch ghi chữ ký |
| `tests/ky-pades.test.mjs`, `tests/ky-pades-tuyen.test.mjs` | Ký PDF hai chặng, tuyến chuẩn bị / hoàn tất |
| `tests/pades.test.mjs` | Đọc và xác minh chữ ký trong tệp PDF |
| `tests/signed-pdf.test.mjs` | PDF phát hành có khối chữ ký và mã băm khớp bản ghi |
| `tests/settings-and-signature.test.mjs` | Mẫu nét ký hiển thị |
| `tests/cong-van-da-ky.pdf` | Mẫu PDF đã ký dùng cho kiểm thử |

---

## 7. Cách thử nhanh trên môi trường thật

1. Đăng nhập tài khoản Lãnh đạo (`lanhdao`), vào "Phê duyệt công văn", tab "Công văn đi", mở một công văn "Chờ duyệt đơn vị", chọn "Ký trực tiếp" hoặc "Ủy quyền cho Trưởng phòng".
2. Vào "Ký số văn bản" (hoặc Trưởng phòng vào "Ký số được ủy quyền"). Chọn văn bản, chọn nét ký, bấm xác thực khóa, đặt chữ ký lên trang, bấm ký.
3. Kiểm ở "Phê duyệt công văn": trạng thái "Đã ký số", lịch sử có dòng `Ký RSASSA-PKCS1-v1_5/SHA-256 ... Serial ...`.
4. Đăng nhập Văn thư đơn vị, mở công văn, xác nhận kiểm chữ ký và đóng dấu điện tử, bấm "Cấp số, ghi sổ & Phát hành".
5. Tải bản PDF phát hành, mở bằng Adobe Reader để thấy chữ ký, hoặc tải lên "Xác minh PDF" trong hệ thống.
