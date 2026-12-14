# Workflow hệ thống quản lý công văn đến và công văn đi

Tài liệu này mô tả lại workflow theo đúng cấu trúc hệ thống hiện tại trong `src/app`: vai trò, route, màn hình thao tác và trạng thái nghiệp vụ trong `DocumentContext`.

---

## 1. Đối tượng tham gia trong hệ thống

| Đối tượng | Route chính | Vai trò nghiệp vụ |
| --- | --- | --- |
| Admin | `/admin/*` | Quản trị người dùng, phân quyền, phòng ban, OCR, chứng thư số, nhật ký, cấu hình hệ thống. Không trực tiếp xử lý công văn nghiệp vụ. |
| Văn thư đơn vị | `/vtdv/*` | Tiếp nhận công văn đến cấp đơn vị, chạy OCR, đối soát metadata, ghi sổ cấp 1, quản lý phát hành công văn đi. |
| Văn thư phòng ban | `/vtpb/*` | Nhận công văn đã có bản ghi gốc cấp 1, ghi sổ cấp 2 của phòng ban và chuyển trưởng phòng. Không phân công chuyên viên. |
| Trưởng phòng | `/tp/*` | Duyệt công văn đến phòng, phân công chuyên viên, duyệt công văn đi cấp phòng, theo dõi tiến độ, dùng AI tóm tắt. |
| Lãnh đạo đơn vị | `/ld/*` | Duyệt kết quả công văn đến khi trưởng phòng trình, duyệt công văn đi, chọn ký số điện tử hoặc phát hành bản giấy. |
| Chuyên viên | `/cv/*` | Chỉ xử lý nhiệm vụ do trưởng phòng giao, cập nhật kết quả, soạn công văn đi và trình trưởng phòng; không ghi sổ cấp 1/cấp 2 và không tự phân công. |
| Hệ thống/OCR/Ký số | Context + dịch vụ mô phỏng | Lưu trạng thái, workflow history, OCR metadata và mô phỏng các bước ký số. Bản mẫu hiện chưa sinh hoặc xác minh PDF ký thật. |

---

## 2. Trạng thái nghiệp vụ đang dùng trong code

### 2.1. Công văn đến

| Mã trạng thái | Nhãn hiển thị | Ý nghĩa |
| --- | --- | --- |
| `MOI_TIEP_NHAN` | Mới tiếp nhận | Văn bản mới vào hệ thống, chưa xử lý chi tiết. |
| `CHO_NHAP_CHI_TIET` | Chờ nhập chi tiết | Văn thư đã tiếp nhận và cần bổ sung thông tin/metadata. |
| `CHO_OCR` | Chờ OCR | Văn bản đang chờ OCR AI xử lý. |
| `DA_OCR` | Đã OCR | OCR hoàn tất, cần văn thư đối soát metadata. |
| `DA_CHUYEN_XU_LY` | Chờ ghi sổ cấp 2 | Văn thư đơn vị đã ghi sổ cấp 1 và chuyển đúng phòng ban. |
| `CHO_PHAN_CONG` | Chờ Trưởng phòng phân công | Văn thư phòng ban đã ghi sổ cấp 2 và chuyển trưởng phòng. |
| `DANG_XU_LY` | Chuyên viên đang xử lý | Trưởng phòng đã phân công; chuyên viên đang thực hiện nhiệm vụ. |
| `CHO_DUYET_KET_QUA` | Chờ Trưởng phòng duyệt kết quả | Chuyên viên đã gửi kết quả xử lý. |
| `CHO_DUYET_LD` | Chờ Lãnh đạo duyệt kết quả | Trưởng phòng đã trình kết quả lên lãnh đạo khi cần. |
| `HOAN_TAT` | Hoàn tất | Đã hoàn thành xử lý nghiệp vụ. |
| `LUU_TRU` | Lưu trữ | Đã đóng hồ sơ/lưu trữ. |
| `TU_CHOI` | Từ chối | Lãnh đạo không tiếp nhận hoặc từ chối xử lý. |

### 2.2. Công văn đi

| Mã trạng thái | Nhãn hiển thị | Ý nghĩa |
| --- | --- | --- |
| `DU_THAO` | Dự thảo | Văn bản đang soạn hoặc bị trả về chỉnh sửa. |
| `CHO_DUYET_PHONG` | Chờ duyệt phòng | Chuyên viên đã trình trưởng phòng. |
| `CHO_DUYET_DON_VI` | Chờ duyệt đơn vị | Trưởng phòng đã duyệt và trình lãnh đạo đơn vị. |
| `CHO_KY_SO` | Chờ ký số | Lãnh đạo duyệt theo nhánh điện tử và chuyển sang ký số. |
| `CHO_PHAT_HANH_GIAY` | Chờ phát hành giấy | Lãnh đạo duyệt theo nhánh bản giấy. |
| `DA_KY_SO` | Đã ký số | Trạng thái nghiệp vụ sau bước ký số. Trong bản mẫu, đây là kết quả mô phỏng có gắn cờ `signatureStatus`; production chỉ được cập nhật sau khi file ký thật được xác minh. |
| `DA_PHAT_HANH` | Đã phát hành | Văn thư đơn vị đã phát hành chính thức. |
| `DA_GUI` | Đã gửi | Văn thư đơn vị đã gửi ra ngoài đơn vị. |
| `LUU_TRU` | Lưu trữ | Văn bản đi đã được đóng hồ sơ/lưu trữ. |

---

## 3. Workflow tổng quan toàn hệ thống

```mermaid
flowchart TB
    subgraph "Thiết lập hệ thống"
        A1["Admin quản lý người dùng, vai trò, phòng ban"]
        A2["Admin quản lý OCR, chứng thư số, nhật ký"]
    end

    subgraph "Công văn đến"
        I1["Văn thư đơn vị tiếp nhận"]
        I2["OCR AI và đối soát metadata"]
        I3["Ghi sổ cấp 1 và chuyển phòng"]
        I5["Văn thư phòng ban ghi sổ cấp 2"]
        I6["Trưởng phòng phân công"]
        I7["Chuyên viên xử lý và gửi kết quả"]
        I8["Trưởng phòng duyệt; trình Lãnh đạo khi cần"]
    end

    subgraph "Công văn đi"
        O1["Chuyên viên soạn thảo"]
        O2["Trưởng phòng duyệt cấp phòng"]
        O3["Lãnh đạo đơn vị duyệt"]
        O4["Ký số điện tử hoặc phát hành giấy"]
        O5["Văn thư đơn vị phát hành, gửi, lưu trữ"]
    end

    A1 --> I1
    A2 --> I2
    I1 --> I2 --> I3 --> I5 --> I6 --> I7 --> I8
    I8 -->|"Nếu cần phản hồi"| O1
    A1 --> O1
    A2 --> O4
    O1 --> O2 --> O3 --> O4 --> O5
```

---

## 4. Workflow công văn đến chi tiết

### 4.1. Công văn đến dạng PDF/scan hoặc giấy không mật

Workflow này tương ứng với các màn:

- Văn thư đơn vị: `/vtdv/receive`, `/vtdv/documents?direction=incoming`
- Văn thư phòng ban: `/vtpb/documents?direction=incoming`
- Trưởng phòng: `/tp/approve-incoming`, `/tp/team`
- Chuyên viên: `/cv/tasks`
- Lãnh đạo đơn vị khi cần duyệt kết quả: `/ld/approve`
- Tra cứu theo vai trò: `/{role}/search`

```mermaid
flowchart TB
    Start(["Công văn đến từ cơ quan bên ngoài"])

    subgraph "Văn thư đơn vị"
        V1["Nhận văn bản giấy/PDF/scan"]
        V2{"Kiểm tra mức mật và người nhận"}
        V3["Tải file lên hệ thống"]
        V4["Chạy OCR AI"]
        V5["Xem văn bản gốc bên trái"]
        V6["Đối soát metadata bên phải"]
        V7["Sửa số hiệu, ngày, cơ quan gửi, loại, trích yếu, độ khẩn"]
        V8["Xác nhận metadata"]
        V9["Cấp số đến và ghi sổ cấp 1"]
        V10["Chọn và chuyển phòng ban xử lý"]
    end

    subgraph "Hệ thống / OCR"
        S1["Lưu file đính kèm"]
        S2["OCR bóc tách text và metadata"]
        S3["Lưu workflow history"]
    end

    subgraph "Văn thư phòng ban"
        PB1["Nhận công văn đã có bản ghi cấp 1"]
        PB2["Đối chiếu số cấp 1 và thông tin phòng"]
        PB3["Ghi sổ công văn cấp 2"]
        PB4["Chuyển Trưởng phòng phân công"]
    end

    subgraph "Trưởng phòng"
        TP1["Tiếp nhận công văn phòng"]
        TP2["Xem sổ cấp 1, cấp 2 và lịch sử"]
        TP3["Phân công chuyên viên"]
        TP4["Theo dõi tiến độ"]
        TP5["Duyệt kết quả chuyên viên"]
        TP6{"Cần Lãnh đạo duyệt?"}
    end

    subgraph "Chuyên viên"
        CV1["Nhận nhiệm vụ"]
        CV2["Xem chỉ đạo, hạn xử lý, độ ưu tiên"]
        CV3["Nghiên cứu và xử lý"]
        CV4["Nhập kết quả hoặc dự thảo phản hồi"]
        CV5["Gửi kết quả Trưởng phòng"]
    end

    subgraph "Lãnh đạo đơn vị khi được trình"
        L1["Xem kết quả và lịch sử xử lý"]
        L2{"Duyệt kết quả?"}
        L3["Phê duyệt hoàn tất"]
        L4["Trả lại Chuyên viên qua Trưởng phòng"]
    end

    End1(["Hoàn tất và lưu trữ hồ sơ đến"])
    ToOutbound(["Chuyển sang workflow công văn đi"])

    Start --> V1 --> V2
    V2 -- "Không mật hoặc được phép xử lý điện tử" --> V3
    V3 --> S1 --> V4 --> S2 --> V5 --> V6 --> V7 --> V8 --> V9 --> S3 --> V10 --> PB1
    PB1 --> PB2 --> PB3 --> PB4 --> TP1
    TP1 --> TP2 --> TP3 --> CV1
    CV1 --> CV2 --> CV3 --> CV4 --> CV5 --> TP4 --> TP5 --> TP6
    TP6 -- "Không" --> End1
    TP6 -- "Có" --> L1 --> L2
    L2 -- "Duyệt" --> L3 --> End1
    L2 -- "Trả lại" --> L4 --> CV3
    TP5 -->|"Có văn bản phản hồi"| ToOutbound
```

### 4.2. Công văn đến giấy mật/tối mật/tuyệt mật

Nguyên tắc: văn thư không mở phong bì, không OCR nội dung, không làm thay đổi văn bản gốc của đơn vị phát hành. Hệ thống chỉ ghi nhận metadata ngoài bì và lịch sử chuyển giao.

```mermaid
flowchart TB
    Start(["Công văn giấy có dấu Mật/Tối mật/Tuyệt mật"])

    subgraph "Văn thư đơn vị"
        V1["Tiếp nhận phong bì nguyên trạng"]
        V2["Không mở phong bì"]
        V3["Ghi metadata ngoài bì: nơi gửi, người nhận, ngày nhận, mức mật"]
        V4["Ghi sổ tiếp nhận cấp 1 dạng hồ sơ mật"]
        V5{"Bì ghi người nhận trực tiếp?"}
        V6["Chuyển nguyên phong bì cho người nhận"]
        V7["Chuyển nguyên phong bì cho lãnh đạo đơn vị"]
    end

    subgraph "Lãnh đạo đơn vị / Người nhận được phép"
        L1["Mở/xử lý theo thẩm quyền bảo mật"]
        L2["Đưa chỉ đạo hoặc chuyển phòng ban theo kênh bảo mật"]
    end

    subgraph "Phòng ban được giao"
        P1["Tiếp nhận bản giấy mật"]
        P2["Ghi nhận sổ cấp 2 nếu được phép"]
        P3["Xử lý và báo cáo theo quy định bảo mật"]
    end

    End(["Lưu dấu vết chuyển giao, không lưu nội dung mật trái thẩm quyền"])

    Start --> V1 --> V2 --> V3 --> V4 --> V5
    V5 -- "Có" --> V6 --> L1
    V5 -- "Không" --> V7 --> L1
    L1 --> L2 --> P1 --> P2 --> P3 --> End
```

### 4.3. Bảng trách nhiệm theo đối tượng cho công văn đến

| Đối tượng | Việc phải làm | Dữ liệu tạo/cập nhật | Trạng thái liên quan |
| --- | --- | --- | --- |
| Văn thư đơn vị | Nhận văn bản, upload file, chạy OCR, đối soát metadata, cấp số đến, ghi sổ cấp 1 và chuyển phòng ban. | `fileUrl`, `ocrFields`, `ocrConfidence`, `bookEntryNo`, `receivedDate`, `assignedDept`, metadata văn bản. | `MOI_TIEP_NHAN`, `CHO_NHAP_CHI_TIET`, `CHO_OCR`, `DA_OCR`, `DA_CHUYEN_XU_LY` |
| OCR AI | Bóc tách nội dung và gợi ý metadata. | Text OCR, metadata gợi ý, độ chính xác. | `CHO_OCR` -> `DA_OCR` |
| Văn thư phòng ban | Nhận công văn về đúng phòng, đối chiếu bản ghi cấp 1, ghi sổ cấp 2 và chuyển trưởng phòng. Không chọn chuyên viên. | `deptBookEntryNo`, workflow step ghi sổ cấp 2. | `DA_CHUYEN_XU_LY` -> `CHO_PHAN_CONG` |
| Trưởng phòng | Phân công chuyên viên, theo dõi tiến độ, duyệt kết quả; trình lãnh đạo khi cần. | `assignedStaff`, ghi chú phân công, quyết định duyệt/trình. | `CHO_PHAN_CONG` -> `DANG_XU_LY`; `CHO_DUYET_KET_QUA` -> `HOAN_TAT`/`CHO_DUYET_LD` |
| Chuyên viên | Chỉ nhận nhiệm vụ đã được giao, nghiên cứu, nhập và gửi kết quả hoặc dự thảo phản hồi. Không ghi sổ và không tự phân công. | `specialistResult`, workflow step gửi kết quả. | `DANG_XU_LY` -> `CHO_DUYET_KET_QUA` |
| Lãnh đạo đơn vị | Duyệt hoặc trả lại kết quả công văn đến khi trưởng phòng trình. | `ldNote`, workflow step duyệt/trả lại. | `CHO_DUYET_LD` -> `HOAN_TAT` hoặc `DANG_XU_LY` |
| Hệ thống | Lưu lịch sử workflow, phục vụ tra cứu và báo cáo. | `workflow[]`, audit trail, dữ liệu tìm kiếm. | Mọi trạng thái |

---

## 5. Workflow công văn đi chi tiết

### 5.1. Công văn đi điện tử có ký số

Workflow này tương ứng với các màn:

- Chuyên viên: `/cv/draft`
- Trưởng phòng: `/tp/approve-outgoing`
- Lãnh đạo đơn vị: `/ld/approve`, `/ld/sign`
- Văn thư đơn vị: `/vtdv/documents?direction=outgoing`

> Sơ đồ dưới đây là luồng nghiệp vụ đích. UI hiện chỉ mô phỏng xác thực Token và chưa có backend ký, hash tài liệu, file ký thật hoặc dịch vụ kiểm tra chữ ký.

```mermaid
flowchart TB
    Start(["Nhu cầu ban hành công văn đi"])

    subgraph "Chuyên viên"
        CV1["Soạn văn bản mới"]
        CV2["Nhập metadata: tiêu đề, loại, ngày, nơi nhận"]
        CV3["Nhập nội dung chính"]
        CV4["Xem trước văn bản"]
        CV5{"Lưu nháp hay trình duyệt?"}
        CV6["Lưu nháp"]
        CV7["Trình trưởng phòng"]
        CV8["Nhận yêu cầu chỉnh sửa"]
        CV9["Tạo version mới và trình lại"]
    end

    subgraph "Trưởng phòng"
        TP1["Mở danh sách chờ duyệt cấp phòng"]
        TP2["Xem nội dung, metadata, tóm tắt"]
        TP3["Nhập ý kiến trưởng phòng"]
        TP4{"Phê duyệt cấp phòng?"}
        TP5["Trả lại chuyên viên chỉnh sửa"]
        TP6["Duyệt và trình lãnh đạo đơn vị"]
    end

    subgraph "Lãnh đạo đơn vị"
        LD1["Mở công văn chờ duyệt đơn vị"]
        LD2["Xem ý kiến trưởng phòng và lịch sử"]
        LD3["Nhập ý kiến lãnh đạo"]
        LD4{"Phê duyệt?"}
        LD5["Trả lại dự thảo"]
        LD6{"Chọn phương thức phát hành"}
        LD7["Duyệt và chuyển sang ký số"]
    end

    subgraph "Ký số điện tử"
        K1["Mở màn ký số với đúng văn bản vừa duyệt"]
        K2["Đặt vị trí hiển thị chữ ký trên PDF"]
        K3["Xác thực đúng người ký và chứng thư số"]
        K4["Dịch vụ ký hash của đúng phiên bản đã khóa"]
        K5["Kiểm tra chữ ký và file đầu ra"]
        K6["Sinh file đã ký hợp lệ"]
    end

    subgraph "Văn thư đơn vị"
        VT1["Nhận văn bản đã ký"]
        VT2["Cấp số và ghi sổ công văn đi cấp 1"]
        VT3["Đóng dấu điện tử trên bản phát hành cuối"]
        VT4["Phát hành và gửi đến đơn vị nhận"]
        VT5["Lưu trữ hồ sơ phát hành"]
    end

    End(["Công văn đi đã gửi và lưu trữ"])

    Start --> CV1 --> CV2 --> CV3 --> CV4 --> CV5
    CV5 -- "Lưu nháp" --> CV6
    CV6 --> CV1
    CV5 -- "Trình duyệt" --> CV7 --> TP1
    TP1 --> TP2 --> TP3 --> TP4
    TP4 -- "Không duyệt" --> TP5 --> CV8 --> CV9 --> TP1
    TP4 -- "Duyệt" --> TP6 --> LD1
    LD1 --> LD2 --> LD3 --> LD4
    LD4 -- "Không duyệt" --> LD5 --> CV8
    LD4 -- "Duyệt" --> LD6
    LD6 -- "Điện tử" --> LD7 --> K1 --> K2 --> K3 --> K4 --> K5 --> K6
    K6 --> VT1 --> VT2 --> VT3 --> VT4 --> VT5 --> End
```

### 5.2. Công văn đi bản giấy

Nhánh bản giấy dùng khi lãnh đạo chọn `Duyệt -> Phát hành giấy`. Khi đó trạng thái chuyển sang `CHO_PHAT_HANH_GIAY`; văn thư đơn vị hoàn thiện bản giấy, đóng dấu, scan lưu chiểu rồi phát hành.

```mermaid
flowchart TB
    Start(["Dự thảo đã qua trưởng phòng"])

    subgraph "Lãnh đạo đơn vị"
        L1["Xem công văn chờ duyệt đơn vị"]
        L2["Nhập ý kiến lãnh đạo"]
        L3{"Phê duyệt?"}
        L4["Trả lại chỉnh sửa"]
        L5["Duyệt phát hành bản giấy"]
    end

    subgraph "Văn thư đơn vị"
        V1["Nhận yêu cầu phát hành giấy"]
        V2["In/hoàn thiện thể thức văn bản"]
        V3["Trình ký tay nếu quy trình yêu cầu"]
        V4["Đóng dấu"]
        V5["Scan bản cuối cùng để lưu chiểu"]
        V6["Phát hành chính thức"]
        V7["Ghi sổ công văn đi cấp 1"]
        V8["Gửi bưu chính/trực tiếp/email theo quy định"]
        V9["Lưu trữ hồ sơ"]
    end

    End(["Công văn giấy đã phát hành và lưu trữ"])

    Start --> L1 --> L2 --> L3
    L3 -- "Không duyệt" --> L4
    L3 -- "Duyệt bản giấy" --> L5 --> V1 --> V2 --> V3 --> V4 --> V5 --> V6 --> V7 --> V8 --> V9 --> End
```

### 5.3. Bảng trách nhiệm theo đối tượng cho công văn đi

| Đối tượng | Việc phải làm | Dữ liệu tạo/cập nhật | Trạng thái liên quan |
| --- | --- | --- | --- |
| Chuyên viên | Soạn văn bản, nhập metadata, xem trước, lưu nháp, trình duyệt, sửa theo phản hồi. | Nội dung dự thảo, version, nơi nhận, loại văn bản, ghi chú. | `DU_THAO`, `CHO_DUYET_PHONG` |
| Trưởng phòng | Kiểm tra nội dung, nhập ý kiến, duyệt cấp phòng hoặc trả lại. | `tpNote`, workflow step duyệt/trả lại. | `CHO_DUYET_PHONG` -> `CHO_DUYET_DON_VI` hoặc `DU_THAO` |
| Lãnh đạo đơn vị | Duyệt cấp đơn vị, chọn ký số điện tử hoặc phát hành giấy, trả lại nếu cần. | `ldNote`, `signMethod`, workflow step lãnh đạo. | `CHO_DUYET_DON_VI` -> `CHO_KY_SO`, `CHO_PHAT_HANH_GIAY` hoặc `DU_THAO` |
| Người ký được giao đúng thẩm quyền | Đặt vị trí hiển thị, xác thực chứng thư, ký đúng phiên bản, kiểm tra file ký. Trưởng phòng chỉ thấy văn bản được ủy quyền; Lãnh đạo chỉ thấy văn bản được giao cho mình. | Người ký, phiên bản/hash, serial chứng thư, thời điểm, file ký và kết quả kiểm tra. | `CHO_KY_SO` -> `DA_KY_SO` |
| Văn thư đơn vị | Kiểm tra bản đã ký, cấp số, ghi sổ cấp 1, đóng dấu điện tử/đóng dấu giấy, phát hành, gửi và lưu trữ. | Số phát hành, bằng chứng kiểm tra chữ ký/bản gốc, dấu cơ quan, thông tin gửi, hồ sơ lưu. | `DA_KY_SO`/`CHO_PHAT_HANH_GIAY` -> `DA_PHAT_HANH` -> `DA_GUI` -> `LUU_TRU` |
| Admin | Duy trì tài khoản, vai trò, chứng thư số, OCR, nhật ký. | Dữ liệu nền và audit. | Không trực tiếp đổi trạng thái công văn nghiệp vụ. |

---

## 6. State machine tóm tắt

### 6.1. Công văn đến

```mermaid
stateDiagram-v2
    [*] --> MOI_TIEP_NHAN
    MOI_TIEP_NHAN --> CHO_NHAP_CHI_TIET: "Văn thư tiếp nhận"
    CHO_NHAP_CHI_TIET --> CHO_OCR: "Gửi OCR"
    CHO_OCR --> DA_OCR: "OCR hoàn tất"
    DA_OCR --> DA_CHUYEN_XU_LY: "Văn thư đơn vị ghi sổ cấp 1 và chuyển phòng"
    DA_CHUYEN_XU_LY --> CHO_PHAN_CONG: "Văn thư phòng ban ghi sổ cấp 2"
    CHO_PHAN_CONG --> DANG_XU_LY: "Trưởng phòng phân công Chuyên viên"
    DANG_XU_LY --> CHO_DUYET_KET_QUA: "Chuyên viên gửi kết quả"
    CHO_DUYET_KET_QUA --> DANG_XU_LY: "Trưởng phòng trả lại"
    CHO_DUYET_KET_QUA --> HOAN_TAT: "Trưởng phòng duyệt hoàn tất"
    CHO_DUYET_KET_QUA --> CHO_DUYET_LD: "Trưởng phòng trình Lãnh đạo"
    CHO_DUYET_LD --> DANG_XU_LY: "Lãnh đạo trả lại"
    CHO_DUYET_LD --> HOAN_TAT: "Lãnh đạo duyệt kết quả"
    HOAN_TAT --> LUU_TRU: "Lưu trữ hồ sơ"
    TU_CHOI --> LUU_TRU: "Lưu hồ sơ từ chối"
    LUU_TRU --> [*]
```

### 6.2. Công văn đi

```mermaid
stateDiagram-v2
    [*] --> DU_THAO
    DU_THAO --> CHO_DUYET_PHONG: "Chuyên viên trình duyệt"
    CHO_DUYET_PHONG --> DU_THAO: "Trưởng phòng trả lại"
    CHO_DUYET_PHONG --> CHO_DUYET_DON_VI: "Trưởng phòng duyệt"
    CHO_DUYET_DON_VI --> DU_THAO: "Lãnh đạo trả lại"
    CHO_DUYET_DON_VI --> CHO_KY_SO: "Lãnh đạo chọn điện tử"
    CHO_DUYET_DON_VI --> CHO_PHAT_HANH_GIAY: "Lãnh đạo chọn bản giấy"
    CHO_KY_SO --> DA_KY_SO: "Đúng người ký; chứng thư và file ký được xác minh"
    DA_KY_SO --> DA_PHAT_HANH: "Văn thư phát hành"
    CHO_PHAT_HANH_GIAY --> DA_PHAT_HANH: "Văn thư phát hành giấy"
    DA_PHAT_HANH --> DA_GUI: "Gửi đi"
    DA_GUI --> LUU_TRU: "Lưu trữ"
    LUU_TRU --> [*]
```

---

## 7. Quy tắc pháp lý và kiểm soát cần thể hiện trong hệ thống

1. Công văn gốc do đơn vị khác phát hành không được sửa, ký lại hoặc ghi đè.
2. OCR chỉ là công cụ hỗ trợ bóc tách; văn thư phải đối soát metadata với bản gốc trước khi ghi sổ.
3. Ý kiến chỉ đạo của lãnh đạo đối với công văn đến là bản ghi nghiệp vụ riêng trong workflow, không phải chữ ký lại lên công văn gốc.
4. Với công văn mật/tối mật/tuyệt mật dạng giấy, văn thư chỉ ghi thông tin ngoài bì và chuyển nguyên trạng theo thẩm quyền.
5. Ghi sổ cấp 1 là bản ghi gốc do Văn thư đơn vị thực hiện; ghi sổ cấp 2 là bản ghi nghiệp vụ của phòng ban và phải tham chiếu số cấp 1.
6. Văn thư phòng ban không phân công chuyên viên. Quyền phân công và duyệt kết quả thuộc Trưởng phòng; Chuyên viên chỉ xử lý văn bản được giao.
7. Ký số chỉ áp dụng cho văn bản đi thuộc thẩm quyền phát hành; ảnh chữ ký hoặc vị trí hiển thị không phải chữ ký số.
8. Hàng đợi ký phải yêu cầu đồng thời `assignedSignerRole` và `assignedSignerId` khớp chính xác; thiếu một trong hai trường thì không ai được ký.
9. Mọi thao tác phê duyệt, trả lại, ký, phát hành, gửi, lưu trữ phải ghi vào `workflow[]` hoặc audit log để tra cứu trách nhiệm.
10. Sổ công văn cấp 1 thuộc văn thư đơn vị; sổ cấp 2 thuộc phòng ban. Hai sổ không thay thế nhau.
11. Khi văn bản bị trả lại, người soạn phải chỉnh sửa tạo version mới trước khi trình lại.
12. Màn ký số hiện đang mô phỏng thao tác trên UI; production chỉ chuyển `CHO_KY_SO` sang `DA_KY_SO` sau khi backend trả file ký và kết quả xác minh hợp lệ.
13. Trưởng phòng chỉ được ký khi có bản ghi ủy quyền đang hiệu lực, đúng người, đúng phòng soạn thảo và đúng phạm vi văn bản; sau khi ký bản ghi ủy quyền chuyển sang trạng thái đã sử dụng.

---

## 8. Mapping nhanh theo màn hình

| Màn hình | Đối tượng | Workflow liên quan |
| --- | --- | --- |
| `/vtdv/receive` | Văn thư đơn vị | Tải lên -> OCR -> đối soát metadata -> cấp số đến -> ghi sổ cấp 1 -> chuyển phòng. |
| `/vtdv/documents` | Văn thư đơn vị | Workspace hợp nhất công văn đến/đi, hàng đợi cần xử lý, ghi sổ cấp 1, phát hành và tra cứu. |
| `/ld/approve` | Lãnh đạo đơn vị | Duyệt kết quả công văn đến được trưởng phòng trình; duyệt công văn đi, chọn tự ký số, ủy quyền đúng Trưởng phòng hoặc phát hành giấy. |
| `/vtpb/documents` | Văn thư phòng ban | Workspace văn bản phòng ban; đối chiếu số cấp 1 -> ghi sổ cấp 2 -> chuyển trưởng phòng; không phân công chuyên viên. |
| `/tp/approve-incoming` | Trưởng phòng | Phân công chuyên viên, duyệt/trả lại kết quả, trình lãnh đạo khi cần. |
| `/cv/tasks` | Chuyên viên | Xử lý đúng nhiệm vụ được giao và gửi kết quả/dự thảo cho trưởng phòng; không ghi sổ. |
| `/cv/draft` | Chuyên viên | Soạn công văn đi, lưu nháp, trình trưởng phòng. |
| `/tp/approve-outgoing` | Trưởng phòng | Duyệt công văn đi cấp phòng, trả lại hoặc trình lãnh đạo. |
| `/ld/sign`, `/tp/sign` | Người ký được giao | Đặt vị trí hiển thị, mô phỏng xác thực Token và xác nhận ký; hàng đợi yêu cầu đúng role, đúng ID và ủy quyền còn hiệu lực đối với Trưởng phòng. |
| `/{role}/documents` | Tất cả vai trò được cấp quyền | Màn hợp nhất Đến/Đi. VTDV quản lý sổ cấp 1; VTPB quản lý sổ cấp 2; TP/LD xem đúng phạm vi; CV chỉ xem văn bản được giao hoặc do mình soạn. |

---

## 9. Kết quả phân tích lại chức năng ký số

### 9.1. Các lỗi đã nhận diện trong bản mẫu cũ

| Vấn đề | Rủi ro | Hướng xử lý |
| --- | --- | --- |
| “Ký mô phỏng” cũng đặt `DA_KY_SO` | Ảnh chữ ký bị hiểu sai là chữ ký số | Bỏ nhánh hoàn tất bằng ảnh; vị trí hiển thị chỉ là bước chuẩn bị trước xác thực chứng thư. |
| Nút xác thực Token không có xử lý | Có thể hoàn tất mà chưa xác thực | Bắt buộc hoàn tất bước xác thực trước nút xác nhận; production phải nhận kết quả từ dịch vụ CA. |
| TP và LD nhìn chung một hàng đợi | Ký sai người hoặc vượt thẩm quyền | Lọc theo `assignedSignerRole` và `assignedSignerId`; văn bản không được giao không xuất hiện. |
| Nội dung đầy đủ chỉ nằm ở state màn soạn | Người duyệt/ký có thể xem khác bản Chuyên viên soạn | Lưu `content` và `draftVersion` vào cùng `OutboundDoc`; production cần khóa version/hash trước ký. |
| Preview luôn hiện “Đã ký – Nguyễn Văn A” | Dự thảo chưa ký bị trình bày sai | Chỉ hiện thông tin ký sau trạng thái đã ký; văn bản trước ký hiển thị “Chưa ký”. |
| Văn thư phát hành ngay sau nhánh giấy/ký số | Thiếu kiểm tra bản ký và dấu cơ quan | Bắt buộc xác nhận bản ký; nhánh điện tử có bước đóng dấu điện tử trước phát hành. |

### 9.2. Phạm vi đã triển khai trong prototype

- Hàng đợi ký yêu cầu đúng vai trò, đúng ID người ký; không còn cơ chế cho phép mặc định khi thiếu dữ liệu gán.
- Lãnh đạo có hai lựa chọn tách biệt: tự ký số hoặc ủy quyền đích danh Trưởng phòng ký trong phạm vi duy nhất một văn bản.
- Ủy quyền lưu mã tham chiếu, người giao, người nhận, chức danh, phòng soạn thảo, thời điểm và trạng thái `active/consumed/revoked`.
- Trưởng phòng chỉ thấy văn bản thuộc đúng phòng và có ủy quyền `active`; văn bản giao Lãnh đạo hoặc ủy quyền đã sử dụng không xuất hiện.
- Văn bản vừa được Lãnh đạo duyệt được mở đúng vào màn ký.
- Vị trí hiển thị không còn tự chuyển văn bản sang `DA_KY_SO`, đồng thời không thể mở bước xác thực khi chưa đặt vị trí.
- Bắt buộc thực hiện bước xác thực Token mô phỏng trước khi hoàn tất.
- Bản xem trước khi Trưởng phòng ký hiển thị đúng tư cách `TUQ. GIÁM ĐỐC / TRƯỞNG PHÒNG CNTT`.
- Lưu người ký, thời điểm, serial chứng thư và cờ `signatureStatus: simulated_verified`.
- Nút từ chối ký bắt buộc nhập lý do, thu hồi ủy quyền, dọn metadata ký cũ, trả văn bản về Chuyên viên chỉnh sửa và ghi workflow.
- Văn thư phải xác nhận kiểm tra chữ ký/bản ký tay; nhánh điện tử phải xác nhận đóng dấu điện tử trước khi cấp số, ghi sổ và phát hành.

### 9.3. Phần bắt buộc khi triển khai production

Prototype chưa phải dịch vụ ký số pháp lý. Backend cần bổ sung: lưu file nguồn bất biến, hash/version locking, xác thực chứng thư và PIN, ký bằng CA/HSM/USB Token, sinh PDF ký thật, kiểm tra chuỗi chứng thư và dấu thời gian, lưu artifact trước/sau ký, cấp số duy nhất, đóng dấu điện tử trên bản phát hành cuối, audit log bất biến và xử lý đồng thời.
