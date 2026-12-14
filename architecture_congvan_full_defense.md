# Architecture & Design Document  
## Hệ thống thông tin hỗ trợ quản lý công văn đi và đến tích hợp OCR và chữ ký số

> **Phạm vi và nguồn chuẩn:** `congvan_workflows.md` là nguồn chuẩn duy nhất về vai trò, RBAC, route, trạng thái và chuyển trạng thái của prototype hiện tại. Tài liệu này không định nghĩa một workflow khác; nó mô tả kiến trúc backend, database, API, bảo mật và phương án triển khai để hiện thực hóa workflow chuẩn đó. Khi nội dung nghiệp vụ bị lặp hoặc diễn giải khác nhau, phải ưu tiên `congvan_workflows.md`.



# 1. Giới thiệu chung

## 1.1. Bài toán đặt ra

Trong nhiều cơ quan, đơn vị, quy trình quản lý công văn đi và công văn đến vẫn còn phụ thuộc nhiều vào văn bản giấy, thao tác nhập tay và lưu trữ phân tán. Điều đó dẫn đến các hạn chế:

- Thời gian tiếp nhận và xử lý công văn kéo dài.
- Dễ sai sót khi nhập thủ công.
- Việc tra cứu nội dung công văn còn chậm.
- Công văn giấy và công văn điện tử đang được xử lý tách rời.
- Chữ ký số mới thường được chú trọng ở công văn đi, trong khi công văn đến điện tử lại thiếu bước xác thực đồng bộ.

Đề tài hướng đến việc xây dựng **một hệ thống thông tin hỗ trợ quản lý công văn đi và đến**, trong đó:

- **OCR** được dùng để bóc tách thông tin từ file scan/ảnh công văn.
- **Chữ ký số** được dùng để ký số công văn đi và xác thực công văn điện tử.
- **Dữ liệu được quản lý tập trung về mặt nghiệp vụ nhưng phân quyền sở hữu theo microservice**; bản demo dùng một cụm PostgreSQL với database/schema tách biệt.

---

## 1.2. Mục tiêu của hệ thống

Hệ thống được đề xuất nhằm đạt các mục tiêu sau:

1. Tự động hóa một phần quy trình tiếp nhận, nhập liệu và lưu trữ công văn.
2. Hỗ trợ quản lý đồng thời cả **công văn giấy** và **công văn điện tử**.
3. Tăng tốc độ tra cứu công văn theo metadata và theo nội dung.
4. Tích hợp chức năng OCR cho công văn scan/ảnh.
5. Tích hợp chức năng ký số và kiểm tra chữ ký số.
6. Xây dựng kiến trúc phần mềm rõ ràng, nhẹ, dễ triển khai, phù hợp phạm vi đề tài.
7. Tạo ra một mô hình có thể mở rộng về sau thành hệ thống document intelligence.

---

## 1.3. Phạm vi của hệ thống thử nghiệm

Trong phạm vi đề tài, hệ thống tập trung vào:

- Quản lý danh mục nền tảng:
  - Phòng ban
  - Đơn vị/cơ quan/tổ chức
  - Loại công văn
  - Sổ công văn cấp 1 và cấp 2
- Quản lý công văn đến:
  - Tiếp nhận
  - Kiểm tra mức độ mật
  - Nhập metadata
  - Scan/lưu trữ
  - Chuyển tiếp/phê duyệt
- Quản lý công văn đi:
  - Soạn và nhập thông tin
  - Trình phê duyệt
  - Ký số hoặc đóng dấu
  - Ghi sổ
  - Phát hành/lưu trữ
- Hỗ trợ OCR:
  - Tách text
  - Bóc tách các trường thông tin quan trọng
- Hỗ trợ ký số:
  - Ký số văn bản PDF
  - Kiểm tra hợp lệ chữ ký số
- Tìm kiếm:
  - Theo metadata
  - Theo nội dung OCR/full-text

---

## 1.4. Hướng tiếp cận kiến trúc



- Về mặt logic và triển khai backend mục tiêu: chia thành các **microservice độc lập theo bounded context**.
- Frontend chỉ giao tiếp qua **API Gateway**; không gọi trực tiếp database hoặc endpoint nội bộ của service.
- OCR, ký số và thông báo chạy bất đồng bộ qua message broker; Document và Workflow service giữ đúng workflow chuẩn trong `congvan_workflows.md`.
- Mỗi service sở hữu dữ liệu của mình. Bản demo có thể dùng chung một cụm PostgreSQL nhưng phải tách database/schema, tài khoản kết nối và quyền ghi theo service.

Cách tiếp cận này giúp:
- Nhóm dễ chia việc.
- Thầy cô dễ đọc, dễ chấm, dễ thấy ranh giới chức năng.
- Có thể triển khai, mở rộng và giám sát từng service độc lập.
- Cô lập lỗi OCR/ký số khỏi luồng HTTP chính và giữ được lịch sử xử lý qua sự kiện.

---

## 1.5. Use Case Diagram tổng quan

> Để dễ đọc, sơ đồ Use Case được chia thành 3 nhóm chức năng.

### 1.5.1. Quản lý công văn đến

```mermaid
flowchart LR
    VT(["Văn thư đơn vị"]) --- UC1["Tiếp nhận công văn đến"]
    VT --- UC2["Nhập metadata bìa ngoài"]
    VT --- UC3["Upload file scan/PDF"]
    VT --- UC4["Gọi OCR bóc tách"]
    VT --- UC5["Xác nhận metadata OCR"]
    VT --- UC6["Ghi sổ cấp 1"]
    VT --- UC7["Chuyển tiếp công văn"]

    VT4(["Văn thư phòng/ban"]) --- UC8["Ghi sổ cấp 2"]
    TP(["Trưởng phòng/ban"]) --- UC9["Phân công Chuyên viên"]
    CV(["Chuyên viên"]) --- UC10["Xử lý và gửi kết quả"]
    TP --- UC11["Duyệt kết quả"]
    LD(["Lãnh đạo đơn vị"]) --- UC12["Duyệt kết quả khi được trình"]
```

**Mô tả:** **Văn thư đơn vị** tiếp nhận, kiểm tra mức mật, OCR khi được phép, đối soát metadata, ghi sổ cấp 1 và chuyển đúng phòng ban. **Văn thư phòng/ban** đối chiếu bản ghi cấp 1, ghi sổ cấp 2 và chuyển **Trưởng phòng**. Trưởng phòng phân công **Chuyên viên**, duyệt kết quả và chỉ trình **Lãnh đạo đơn vị** khi cần. VTPB không xác nhận OCR và không phân công Chuyên viên.

### 1.5.2. Quản lý công văn đi

```mermaid
flowchart LR
    CV(["Chuyên viên"]) --- UC8["Tạo dự thảo công văn đi"]
    CV --- UC9["Trình phê duyệt"]

    TP(["Trưởng phòng/ban"]) --- UC10["Phê duyệt / Từ chối"]

    LD(["Lãnh đạo đơn vị"]) --- UC10
    LD --- UC11["Ký trực tiếp hoặc ủy quyền ký"]
    TP --- UC14["Ký khi có ủy quyền hợp lệ"]

    VT(["Văn thư đơn vị"]) --- UC12["Phát hành công văn"]
    VT --- UC13["Ghi sổ công văn"]
```

**Mô tả:** **Chuyên viên** khởi tạo dự thảo và trình phê duyệt. **Trưởng phòng** duyệt cấp phòng; **Lãnh đạo đơn vị** duyệt cấp đơn vị và chọn tự ký số, ủy quyền đích danh Trưởng phòng ký trong phạm vi một văn bản, hoặc phát hành giấy. Sau khi có bản ký hợp lệ/bản giấy đã ký, **Văn thư đơn vị** kiểm tra, cấp số, ghi sổ cấp 1, đóng dấu, phát hành, gửi và lưu trữ. Công văn đi không có bước VTPB ghi sổ cấp 2 trong workflow chuẩn của prototype.

### 1.5.3. Chức năng hỗ trợ và quản trị

```mermaid
flowchart LR
    AD(["Quản trị hệ thống"]) --- UC16["Xem nhật ký hệ thống"]
    AD --- UC17["Quản lý danh mục"]
    AD --- UC18["Quản lý tài khoản/phân quyền"]

    VT(["Văn thư đơn vị"]) --- UC14["Tìm kiếm công văn"]
    VT --- UC15["Xác minh chữ ký số"]

    LD(["Lãnh đạo đơn vị"]) --- UC14
    LD --- UC15

    VTPB(["Văn thư phòng/ban"]) --- UC14
    TP(["Trưởng phòng/ban"]) --- UC14
    CV(["Chuyên viên"]) --- UC14
    AD --- UC14
```

**Mô tả:** Sơ đồ thể hiện các chức năng hỗ trợ và quản trị hệ thống. **Quản trị hệ thống** quản lý tài khoản/phân quyền, danh mục dùng chung và xem nhật ký hoạt động. Chức năng **tìm kiếm công văn** được cung cấp cho mọi vai trò nhưng backend phải giới hạn kết quả theo đúng phạm vi trong `congvan_workflows.md`: VTDV theo đơn vị, VTPB/TP theo phòng ban, Chuyên viên theo nhiệm vụ được giao hoặc văn bản đi do mình soạn. Chức năng **xác minh chữ ký số** là thao tác nghiệp vụ của Văn thư đơn vị và Lãnh đạo; các vai trò khác chỉ xem kết quả xác minh nếu có quyền xem văn bản.

---

# 2. Tác nhân tham gia hệ thống

## 2.1. Vai trò người dùng chính

### 1. Quản trị hệ thống
- Quản lý tài khoản
- Phân quyền
- Quản lý cấu hình dùng chung
- Theo dõi nhật ký hoạt động

### 2. Văn thư đơn vị
- Tiếp nhận công văn đến
- Ghi sổ công văn cấp 1
- Lưu file scan
- Chuyển tiếp công văn
- Phát hành công văn đi ở cấp đơn vị

### 3. Lãnh đạo đơn vị
- Duyệt hoặc trả lại kết quả công văn đến khi Trưởng phòng trình
- Duyệt công văn đi cấp đơn vị
- Chọn tự ký số, ủy quyền đúng Trưởng phòng hoặc phát hành giấy

### 4. Văn thư phòng/ban
- Ghi sổ công văn cấp 2
- Đối chiếu số cấp 1 và thông tin phòng/ban
- Chuyển Trưởng phòng phân công
- Theo dõi công văn được phân tới phòng/ban

### 5. Trưởng phòng/ban
- Nhận công văn được chuyển đến
- Phân công người xử lý
- Theo dõi tiến độ xử lý
- Duyệt/trả lại kết quả của Chuyên viên và trình Lãnh đạo khi cần
- Duyệt dự thảo công văn đi cấp phòng
- Chỉ ký số khi có ủy quyền hợp lệ, đúng người, đúng phòng và đúng văn bản

### 6. Chuyên viên/nhân sự xử lý
- Xem công văn được giao
- Cập nhật và gửi kết quả xử lý cho Trưởng phòng
- Tạo, chỉnh sửa và trình dự thảo công văn đi

---

## 2.2. Quy tắc phân quyền mức cao

| Vai trò | Xem công văn | Tạo công văn đi | Tiếp nhận công văn đến | OCR | Ký số | Phê duyệt | Quản trị danh mục |
|---|---|---:|---:|---:|---:|---:|---:|
| Quản trị hệ thống | Có theo quyền tra cứu | Không | Không | Không | Không | Không | Có |
| Văn thư đơn vị | Có trong phạm vi đơn vị | Không | Có | Có | Không | Không | Một phần |
| Lãnh đạo đơn vị | Có trong phạm vi đơn vị | Không | Có xem khi được trình | Không | Có, khi được gán đúng ID | Có cấp đơn vị/kết quả được trình | Không |
| Văn thư phòng/ban | Có trong phạm vi phòng | Không | Ghi sổ cấp 2 | Không | Không | Không | Không |
| Trưởng phòng/ban | Có trong phạm vi phòng | Không | Có xem | Không | Chỉ khi có ủy quyền hợp lệ | Có cấp phòng | Không |
| Chuyên viên | Chỉ văn bản được giao/do mình soạn | Có dự thảo | Không | Không | Không | Không | Không |

Ma trận trên là bản tóm tắt. Điều kiện chi tiết về dữ liệu được xem, người ký và trạng thái được phép thao tác phải tuân theo ma trận RBAC trong `congvan_workflows.md`.

---

# 3. Nghiệp vụ cốt lõi của hệ thống

## 3.1. Thông tin chính của một công văn

Mỗi công văn về bản chất cần quản lý các thuộc tính chính sau:

- Đơn vị gửi / người gửi
- Đơn vị nhận / người nhận
- Ngày gửi
- Ngày hết hạn / deadline
- Số hiệu công văn
- Loại công văn
- Nội dung tóm tắt (trích yếu)
- Nội dung chính
- Mức độ mật
- Mức độ khẩn / truyền tải
- File đính kèm (scan, PDF, bản điện tử)
- Tình trạng ký số
- Trạng thái xử lý

---

## 3.2. Các nguyên tắc nghiệp vụ bắt buộc

1. **Công văn mật/tối mật/tuyệt mật**
   - Không được mở phong bì tùy tiện.
   - Chỉ được ghi nhận metadata bìa ngoài theo đúng thẩm quyền.
   - Luồng xử lý phải hạn chế người truy cập.

2. **Sổ công văn**
   - Có 2 cấp:
     - Cấp 1: sổ công văn của đơn vị
     - Cấp 2: sổ công văn của phòng/ban
   - Số công văn đi/đến được đánh tăng dần **trong phạm vi từng sổ và từng năm**.
   - Chu kỳ đánh số được tính lại theo năm.
   - Cấp số phải được thực hiện trong **transaction** và có ràng buộc unique để không trùng số khi nhiều người thao tác đồng thời.
   - Số đã cấp chính thức **không tái sử dụng**. Nếu hồ sơ bị hủy sau khi đã cấp số thì đánh dấu trạng thái số là `CANCELLED` để phục vụ audit.

3. **Công văn mật ghi đích danh người nhận**
   - Văn thư chỉ ghi metadata ngoài bì, ghi sổ tiếp nhận cấp 1 và chuyển nguyên phong bì cho đúng người nhận theo `congvan_workflows.md`.
   - Không mở, không OCR và không lưu nội dung khi không có thẩm quyền.

4. **Công văn đi**
   - Phải được phê duyệt trước khi phát hành.
   - Phiên bản nào được phê duyệt thì phải **khóa phiên bản đó**; chỉ đúng phiên bản đã duyệt mới được ký số hoặc phát hành.
   - Lãnh đạo quyết định tự ký số, ủy quyền đích danh Trưởng phòng ký trong phạm vi một văn bản, hoặc phát hành giấy.
   - Hàng đợi ký phải khớp đồng thời `assignedSignerRole` và `assignedSignerId`; Trưởng phòng còn phải có bản ghi ủy quyền `active`, đúng phòng soạn thảo và đúng văn bản.
   - Văn bản ký xong chưa phải văn bản đã phát hành. Văn thư đơn vị phải kiểm tra bản ký, cấp số, ghi sổ cấp 1, đóng dấu rồi mới phát hành và gửi chính thức.

5. **OCR**
   - Chỉ là công cụ hỗ trợ bóc tách thông tin.
   - Kết quả OCR phải có bước kiểm tra/hiệu chỉnh lại trước khi chốt lưu dữ liệu chính thức.
   - Mỗi lần OCR lại phải tạo job mới; chỉ **kết quả đã được người dùng chấp nhận** mới được dùng làm dữ liệu chính thức cho tìm kiếm/hiển thị.

6. **Ký số**
   - Không thay thế hoàn toàn nghiệp vụ phê duyệt.
   - Là bước tăng cường tính xác thực, toàn vẹn và chống chối bỏ cho văn bản điện tử.
   - Private key không được lưu thường trú trên server; server chỉ lưu certificate/public key và metadata xác minh.

---

# 4. Kiến trúc tổng thể hệ thống

## 4.1. Quan điểm thiết kế

Kiến trúc đề xuất cần thỏa các yêu cầu:

- Rõ nghiệp vụ, dễ đọc, dễ bảo trì
- Có thể chia việc theo module
- Tách được phần OCR và chữ ký số khỏi phần quản lý công văn
- Dễ nâng cấp về sau
- Phù hợp quy mô một hệ thống thử nghiệm trên nền Web

---

## 4.2. Sơ đồ kiến trúc tổng thể (Component Diagram)

```mermaid
graph TD
    subgraph "Presentation Layer"
        FE["Frontend Web\nReact"]
    end

    subgraph "Edge Layer"
        GW["API Gateway\nAuth validation + Routing"]
    end

    subgraph "Microservices"
        IAM["Identity & Access\nService"]
        DOC["Document Registry\nService"]
        WF["Workflow & Approval\nService"]
        OCR["OCR\nService"]
        SIG["Digital Signature\nService"]
        SEARCH["Search\nService"]
        NOTI["Notification & Audit\nService"]
    end

    subgraph "Messaging & Storage"
        BUS["Message Broker\nRabbitMQ / Kafka"]
        IAMDB[("IAM DB/Schema")]
        DOCDB[("Document DB/Schema")]
        WFDB[("Workflow DB/Schema")]
        OCRDB[("OCR DB/Schema")]
        SIGDB[("Signature DB/Schema")]
        SUPPORTDB[("Search / Audit DB")]
        FS["Object Storage\nMinIO / S3"]
    end

    FE --> GW
    GW --> IAM
    GW --> DOC
    GW --> WF
    GW --> SEARCH

    DOC <--> WF
    DOC --> BUS
    WF --> BUS
    BUS --> OCR
    BUS --> SIG
    BUS --> SEARCH
    BUS --> NOTI
    OCR --> BUS
    SIG --> BUS

    IAM --> IAMDB
    DOC --> DOCDB
    WF --> WFDB
    OCR --> OCRDB
    SIG --> SIGDB
    SEARCH --> SUPPORTDB
    NOTI --> SUPPORTDB

    DOC --> FS
    OCR --> FS
    SIG --> FS
```

**Chú thích:**
- Luồng đồng bộ dùng HTTPS/REST qua Gateway hoặc service-to-service có xác thực.
- Luồng OCR, ký số, search projection và thông báo dùng event bất đồng bộ qua message broker.
- Các khối DB/Schema thể hiện quyền sở hữu dữ liệu; service không ghi trực tiếp vào database của service khác.

---

## 4.3. Mô tả các tầng chính

### 1. Frontend
Chịu trách nhiệm:
- Giao diện nhập liệu
- Hiển thị danh sách công văn
- Xem chi tiết
- Theo dõi trạng thái
- Thực hiện OCR/ký số thông qua API
- Tìm kiếm và báo cáo

### 2. API Gateway
Chịu trách nhiệm:
- Tiếp nhận request từ frontend
- Kiểm tra token và chuyển request đến đúng microservice
- Rate limit, correlation ID và chuẩn hóa lỗi ở biên hệ thống
- Chuẩn hóa response

### 3. Microservices nghiệp vụ
- **Identity & Access Service:** tài khoản, phòng ban, vai trò và RBAC.
- **Document Registry Service:** metadata, file, phiên bản, sổ công văn và danh mục.
- **Workflow & Approval Service:** trạng thái chuẩn, phân công, phê duyệt và ủy quyền ký.
- **OCR Service:** job OCR và kết quả bóc tách.
- **Digital Signature Service:** chứng thư, ký, file ký và xác minh.
- **Search Service:** read model phục vụ tra cứu theo phạm vi quyền.
- **Notification & Audit Service:** thông báo và nhật ký sự kiện bất biến.

### 4. Data Layer
- Mỗi service sở hữu database/schema PostgreSQL và tài khoản kết nối riêng.
- **Object Storage** lưu file scan, PDF, file gốc và file đã ký; database chỉ lưu object key/hash/metadata.
- **Message Broker** truyền domain event giữa các service.

## 4.4. Quyết định kiến trúc backend mục tiêu

Prototype giao diện hiện tại dùng React Context và dịch vụ mô phỏng để kiểm chứng nghiệp vụ như mô tả trong `congvan_workflows.md`. Kiến trúc backend mục tiêu được chốt là **microservices**; đây là cách triển khai kỹ thuật, không làm thay đổi workflow chuẩn.

- Mỗi service là một tiến trình/container triển khai độc lập và có API nội bộ rõ ràng.
- API Gateway là điểm vào duy nhất của frontend.
- Workflow Service là nguồn chuẩn của trạng thái và quyền chuyển trạng thái; các service khác không tự phát minh trạng thái mới.
- Document Service sở hữu hồ sơ, phiên bản, sổ công văn và tham chiếu file.
- OCR, Signature, Search và Notification/Audit xử lý qua event để không chặn request chính.
- Bản demo có thể đặt nhiều database/schema trên cùng một PostgreSQL instance để giảm tài nguyên, nhưng không dùng bảng chung và không cho phép ghi chéo dữ liệu.

### Quy tắc nhất quán dữ liệu cốt lõi

1. **Workflow Service là nguồn trạng thái hiện tại**
   - `workflow_instances.current_status`, assignment đang hiệu lực và quyền chuyển trạng thái được ghi trong database của Workflow Service.
   - `documents.current_status`, Search index và dashboard chỉ là projection/read model để query nhanh; không được dùng để tự quyết định một transition.

2. **Transaction chỉ nằm trong phạm vi một service**
   - Ví dụ: khi duyệt công văn đi, Workflow Service ghi `approval`, `workflow_step`, trạng thái mới và `outbox_event` trong cùng local transaction.
   - Document, Search và Audit service nhận event rồi cập nhật dữ liệu của mình theo kiểu eventual consistency; không dùng distributed transaction trên nhiều database.

3. **Tác vụ bất đồng bộ không được ghi đè mù**
   - Mọi event phải có `event_id`, `correlation_id`, `aggregate_id`, `aggregate_version` và consumer xử lý idempotent.
   - OCR/ký số chỉ được chấp nhận nếu file/version trong kết quả vẫn khớp workflow hiện tại; kết quả cũ chỉ lưu lịch sử, không phát transition.

4. **Lịch sử xử lý là append-only**
   - Không sửa record workflow/approval cũ để “chữa dữ liệu”.
   - Nếu có thay đổi, tạo record/event mới; projection được dựng lại từ sự kiện có thẩm quyền.

### Domain event tối thiểu

| Event | Service phát | Consumer chính |
|---|---|---|
| `DocumentCreated`, `DocumentVersionSubmitted` | Document Registry | Workflow, Search, Audit |
| `OcrRequested` | Document Registry | OCR |
| `OcrCompleted`, `OcrFailed`, `OcrResultAccepted` | OCR | Document Registry, Workflow, Notification/Audit |
| `WorkflowTransitioned`, `ApprovalDecided`, `AssignmentChanged` | Workflow | Document Registry, Search, Notification/Audit |
| `SigningRequested` | Workflow | Digital Signature |
| `SigningCompleted`, `SigningRejected`, `SigningFailed` | Digital Signature | Workflow, Document Registry, Notification/Audit |
| `DocumentIssued`, `DocumentDispatched`, `DocumentArchived` | Document Registry | Workflow, Search, Notification/Audit |

Event contract phải có version và tương thích ngược. Message lỗi được retry có backoff; quá số lần cho phép thì chuyển dead-letter queue để xử lý, không tự ý bỏ qua hoặc chuyển trạng thái nghiệp vụ.

---

# 5. Các microservice và năng lực nghiệp vụ

## 5.1. Identity & Access Service

### Chức năng
- Đăng nhập
- Đăng xuất
- Quản lý người dùng
- Phân quyền
- Gắn người dùng với phòng/ban

### Dữ liệu quản lý
- users
- roles
- user_roles
- departments

### Vai trò
Đây là service nền tảng để toàn bộ luồng nghiệp vụ xác định:
- ai được xem
- ai được sửa
- ai được phê duyệt
- ai được ký số

---

## 5.2. Document Registry Service — Master Data

### Chức năng
- Quản lý danh mục phòng ban
- Quản lý danh mục đơn vị/cơ quan/tổ chức
- Quản lý loại công văn
- Quản lý mức độ mật
- Quản lý mức độ khẩn
- Quản lý sổ công văn

### Ý nghĩa
Đây là năng lực thuộc Document Registry Service, cung cấp dữ liệu chuẩn hóa cho toàn hệ thống và tránh nhập liệu tự do gây sai lệch.

---

## 5.3. Document Registry Service — Công văn đến

### Chức năng chính
- Tiếp nhận công văn đến
- Nhập metadata từ bìa ngoài
- Kiểm tra mức độ mật
- Nếu phù hợp, mở file/scan để OCR
- Đối soát metadata và ghi sổ cấp 1
- Chuyển đúng phòng/ban xử lý
- Ghi sổ cấp 2 tại Văn thư phòng/ban
- Phân công Chuyên viên tại Trưởng phòng
- Nhận kết quả Chuyên viên, duyệt tại Trưởng phòng và trình Lãnh đạo khi cần
- Lưu trạng thái xử lý

### Trạng thái tiêu biểu
- mới tiếp nhận
- chờ nhập chi tiết
- chờ OCR
- đã OCR
- chờ ghi sổ cấp 2 (`DA_CHUYEN_XU_LY`)
- chờ Trưởng phòng phân công (`CHO_PHAN_CONG`)
- Chuyên viên đang xử lý (`DANG_XU_LY`)
- chờ Trưởng phòng duyệt kết quả (`CHO_DUYET_KET_QUA`)
- chờ Lãnh đạo duyệt kết quả khi được trình (`CHO_DUYET_LD`)
- hoàn tất / lưu trữ

### Giá trị thực tiễn
Đây là năng lực của Document Registry Service phản ánh sát nhất quy trình văn thư thực tế.

---

## 5.4. Document Registry Service — Công văn đi

### Chức năng chính
- Tạo dự thảo công văn đi
- Nhập thông tin cơ bản
- Quản lý phiên bản dự thảo
- Trình Trưởng phòng duyệt cấp phòng
- Trình Lãnh đạo duyệt cấp đơn vị
- Lãnh đạo chọn tự ký số, ủy quyền Trưởng phòng hoặc phát hành giấy
- Khóa phiên bản đã duyệt
- Thực hiện ký số hoặc hoàn thiện bản giấy
- Văn thư đơn vị kiểm tra bản ký, cấp số và ghi sổ cấp 1
- Đóng dấu điện tử hoặc dấu trên bản giấy trước khi phát hành
- Lưu file phát hành cuối cùng
- Theo dõi trạng thái gửi

### Trạng thái tiêu biểu
- dự thảo
- chờ trưởng phòng duyệt
- chờ lãnh đạo duyệt
- chờ ký số
- chờ phát hành bản giấy
- đã ký số
- đã phát hành
- đã gửi
- đã lưu trữ

---

## 5.5. Workflow & Approval Service

### Chức năng
- Quản lý luồng xử lý công văn
- Ghi nhận từng bước chuyển tiếp
- Ghi nhận ý kiến phê duyệt
- Gán người xử lý
- Theo dõi deadline
- Duy trì đúng **một assignment đang hiệu lực** tại mỗi thời điểm cho luồng chính

### Tại sao cần tách riêng
Nếu không tách Workflow Service thì dữ liệu công văn chỉ cho biết “có công văn”, nhưng không phản ánh được:
- ai đã nhận
- ai đã duyệt
- duyệt lúc nào
- đã chuyển cho ai
- bị từ chối vì lý do gì

Service này là xương sống của quá trình điều phối.

### Nguyên tắc triển khai
- `workflow_steps` là lịch sử append-only.
- `assignments` lưu lịch sử giao việc; chỉ một bản ghi có trạng thái `ACTIVE` cho mỗi công văn tại một thời điểm.
- `documents.current_department_id` và `documents.current_assignee_user_id` là ảnh chụp hiện tại để query nhanh.

---

## 5.6. OCR Service

### Chức năng
- Nhận file scan/ảnh/PDF ảnh
- Tiền xử lý ảnh
- Chạy OCR
- Sinh text thô
- Bóc tách metadata
- Trả kết quả cho người dùng xác nhận

### Chuỗi xử lý
```text
File scan/PDF -> Tiền xử lý ảnh -> OCR text -> Bóc tách trường -> Người dùng kiểm tra -> Lưu DB
```

### Các trường cần bóc tách ưu tiên
- số ký hiệu
- ngày văn bản
- trích yếu
- nơi gửi
- nơi nhận
- loại văn bản
- mức độ khẩn (nếu có)
- mức độ mật (nếu có)

### Ghi chú
Trong hệ thống thử nghiệm, nên coi OCR là **hỗ trợ bán tự động**, không nên mô tả là hoàn toàn chính xác 100%.

### Xử lý lỗi và cơ chế retry

OCR là bước có xác suất lỗi cao nhất trong hệ thống, do phụ thuộc vào chất lượng file đầu vào. Cần xử lý:

| Tình huống lỗi | Cách xử lý |
|---|---|
| File ảnh mờ, nghiêng, nhiễu | Tiền xử lý (deskew, denoise, binarization) trước khi OCR |
| OCR engine timeout (file quá lớn) | Đặt timeout tối đa (ví dụ 60s), trả về trạng thái `OCR_TIMEOUT` |
| OCR engine trả kết quả rỗng | Đánh dấu `OCR_FAILED`, cho phép người dùng nhập metadata thủ công |
| Confidence score quá thấp (< ngưỡng) | Cảnh báo người dùng kiểm tra lại, không tự động chấp nhận |
| OCR engine không khả dụng | Retry tối đa 3 lần, sau đó đánh dấu `OCR_SERVICE_UNAVAILABLE` |

Các trạng thái của `ocr_jobs.status`:
```text
PENDING -> PROCESSING -> COMPLETED / FAILED / TIMEOUT / SERVICE_UNAVAILABLE
```

Nguyên tắc quan trọng:
- OCR thất bại **không được chặn luồng nghiệp vụ chính**. Người dùng luôn có thể nhập thủ công.
- Mỗi lần retry phải tạo `ocr_job` mới, không ghi đè job cũ, để giữ lịch sử.

### Xử lý OCR hàng loạt (Batch OCR)

Khi đơn vị tiếp nhận nhiều công văn cùng lúc (ví dụ 20–50 công văn trong một buổi sáng), cần hỗ trợ OCR hàng loạt:

**Chiến lược xử lý:**
- Sử dụng **hàng đợi (queue)** để xếp hàng các OCR job, tránh quá tải OCR engine.
- Giới hạn số job OCR chạy đồng thời (concurrency limit), ví dụ tối đa 3–5 job cùng lúc.
- Mỗi job OCR vẫn là một `ocr_job` riêng biệt, xử lý bất đồng bộ.
- Frontend hiển thị trạng thái từng job: `PENDING → PROCESSING → COMPLETED/FAILED`.

**Luồng Batch OCR:**
```text
Văn thư upload N file → Hệ thống tạo N ocr_jobs (status = PENDING)
→ Queue worker lấy từng job → Chạy OCR → Cập nhật kết quả
→ Văn thư xem trạng thái từng file và xác nhận metadata
```

**Giao diện gợi ý:**
- Màn hình danh sách OCR jobs với bộ lọc theo trạng thái.
- Nút "OCR tất cả file chưa xử lý" để batch submit.
- Progress indicator cho từng job.

---

## 5.7. Digital Signature Service

### Chức năng
- Ký số PDF
- Xác minh chữ ký số
- Kiểm tra tính toàn vẹn của văn bản
- Lưu thông tin ký số và kết quả xác minh

### Chuỗi xử lý khái quát
```text
Phiên bản đã duyệt -> Hash nội dung -> Ký bằng private key -> Sinh chữ ký số -> Gắn vào PDF / lưu kết quả
```

### Ý nghĩa
- Bảo đảm người ký là người đã được cấp chứng thư số
- Nếu nội dung bị sửa sau khi ký, việc xác minh sẽ thất bại
- Hỗ trợ chống chối bỏ

### Quản lý chứng thư số (Certificate)

Hệ thống cần quản lý vòng đời certificate:

1. **Ai upload certificate?**
   - Quản trị hệ thống upload certificate cho lãnh đạo/người có thẩm quyền ký.
   - Hoặc người dùng tự upload certificate cá nhân (tùy chính sách đơn vị).

2. **Lưu trữ:**
   - Certificate (public key) lưu trong bảng `certificates`.
   - Private key **không lưu trên server** — ký số thực hiện qua trình duyệt plugin, USB Token, hoặc HSM.
   - Trong bản demo: có thể mô phỏng bằng file `.pem`/`.pfx` lưu local.

3. **Kiểm tra hợp lệ khi ký:**
   - Certificate còn hạn không? (`valid_from`, `valid_to`)
   - Certificate đã bị thu hồi chưa? (`is_revoked`)
   - Certificate có khớp với user đang đăng nhập không?
   - File cần ký có đúng là file thuộc `approved_version_id` hiện tại không?
   - `assigned_signer_role` và `assigned_signer_user_id` có khớp chính xác với người đăng nhập không?
   - Nếu người ký là TP: ủy quyền có đang `ACTIVE`, đúng phòng soạn, đúng document/version và đúng phạm vi `SINGLE_DOCUMENT` không?

4. **Xử lý lỗi ký số:**

| Tình huống | Cách xử lý |
|---|---|
| Certificate hết hạn | Từ chối ký, thông báo gia hạn |
| Certificate bị thu hồi | Từ chối ký, thông báo quản trị |
| File PDF bị lỗi khi gắn chữ ký | Rollback trạng thái về "Chờ ký số" |
| Hash mismatch (file bị sửa sau duyệt) | Từ chối ký, yêu cầu duyệt lại |

### Quy tắc bắt buộc khi code
- Khi lãnh đạo duyệt cấp cuối, hệ thống chốt `documents.approved_version_id`.
- Đồng thời gán rõ `assigned_signer_role`, `assigned_signer_user_id`, `signing_authority`; thiếu một trong hai thông tin người ký thì không tạo hàng đợi ký.
- Từ thời điểm đó, nếu nội dung/file thay đổi thì phải tạo `document_version` mới và quay lại luồng duyệt.
- `digital_signatures` phải ghi nhận cả file nguồn trước ký và file đã ký sau ký để truy vết.
- Khi nhận event ký thành công, Workflow Service xử lý idempotent và chuyển `signing_delegations.status` sang `CONSUMED` cùng transition `DA_KY_SO` trong local transaction. Từ chối ký chuyển ủy quyền sang `REVOKED` và trả văn bản về `DU_THAO`.

---

## 5.8. Search Service

### Chức năng
- Tìm kiếm theo metadata
- Tìm kiếm theo nội dung OCR
- Lọc theo thời gian, loại công văn, đơn vị gửi/nhận, mức độ mật, trạng thái

### Cách triển khai
- Giai đoạn demo: dùng PostgreSQL full-text search hoặc LIKE + index
- Giai đoạn nâng cao: có thể dùng Elasticsearch/OpenSearch

---

## 5.9. Notification & Audit Service

### Chức năng
- Ghi log hành động quan trọng
- Theo dõi ai sửa gì, lúc nào
- Gửi thông báo khi:
  - có công văn mới
  - có yêu cầu phê duyệt
  - sắp đến hạn xử lý
  - OCR/ký số thất bại

### Vai trò
Đây là service giúp hệ thống có tính quản trị và dễ kiểm tra khi bảo vệ.

### Cơ chế gửi thông báo

**Kênh gửi:**
- In-app notification (hiển thị trên giao diện Web) — **bắt buộc**
- Email notification — tùy chọn, nếu cấu hình SMTP

**Cách triển khai:**
- Giai đoạn demo: polling định kỳ (frontend gọi API mỗi 15–30 giây)
- Giai đoạn nâng cao: WebSocket hoặc Server-Sent Events (SSE) cho real-time

**Phân loại thông báo:**

| Loại | Ví dụ | Mức ưu tiên |
|---|---|---|
| `ASSIGNMENT` | Bạn được phân công xử lý công văn #123 | Cao |
| `APPROVAL_REQUEST` | Công văn #456 cần bạn phê duyệt | Cao |
| `DEADLINE_WARNING` | Công văn #789 sắp đến hạn xử lý (còn 1 ngày) | Cao |
| `STATUS_CHANGE` | Công văn #123 đã được phát hành | Trung bình |
| `SYSTEM_ERROR` | OCR thất bại cho công văn #321 | Trung bình |
| `INFO` | Công văn mới được tiếp nhận | Thấp |

### Luồng tạo thông báo trong workflow

Sequence diagram dưới đây mô tả **khi nào** hệ thống tự động tạo notification trong quá trình xử lý công văn:

```mermaid
sequenceDiagram
    participant SVC as Service Layer
    participant WF as Workflow Service
    participant NTF as Notification Service
    participant DB as Database

    Note over SVC: Sự kiện nghiệp vụ xảy ra

    alt Công văn đến được chuyển tiếp
        SVC->>WF: Tạo workflow_step (FORWARD)
        WF->>NTF: Gửi event ASSIGNMENT
        NTF->>DB: Lưu notification cho người nhận
    end

    alt Công văn đi trình duyệt
        SVC->>WF: Tạo workflow_step (APPROVE request)
        WF->>NTF: Gửi event APPROVAL_REQUEST
        NTF->>DB: Lưu notification cho người duyệt
    end

    alt Phê duyệt / Từ chối
        SVC->>WF: Cập nhật approval decision
        WF->>NTF: Gửi event STATUS_CHANGE
        NTF->>DB: Lưu notification cho người tạo CV
    end

    alt OCR thất bại
        SVC->>NTF: Gửi event SYSTEM_ERROR
        NTF->>DB: Lưu notification cho văn thư
    end

    alt Sắp đến deadline
        Note over NTF: Scheduled job kiểm tra định kỳ
        NTF->>DB: Tìm CV có due_date <= now + 1 ngày
        NTF->>DB: Lưu notification DEADLINE_WARNING
    end
```

**Quy tắc tạo notification:**

| Sự kiện | Loại notification | Người nhận |
|---|---|---|
| Công văn đến chuyển tiếp | `ASSIGNMENT` | Người/phòng ban được chuyển đến |
| Trình duyệt công văn đi | `APPROVAL_REQUEST` | Trưởng phòng / Lãnh đạo |
| Phê duyệt / Từ chối | `STATUS_CHANGE` | Người tạo dự thảo |
| Ký số thành công | `STATUS_CHANGE` | Văn thư đơn vị |
| OCR / Ký số thất bại | `SYSTEM_ERROR` | Người đã trigger hành động |
| Công văn sắp hết hạn | `DEADLINE_WARNING` | Người đang xử lý |
| Công văn mới tiếp nhận | `INFO` | Lãnh đạo đơn vị |

---

# 6. Luồng hoạt động nghiệp vụ chi tiết

> Phần này là ánh xạ kỹ thuật để backend biết phải cập nhật transaction, assignment, approval và audit log ở bước nào. Nội dung nghiệp vụ, thứ tự thao tác và quyền quyết định vẫn lấy duy nhất từ `congvan_workflows.md`; sơ đồ dưới đây không phải một định nghĩa workflow độc lập.

# 6.1. Luồng công văn đến

## 6.1.1. Mô tả bằng lời

1. Văn thư đơn vị tiếp nhận công văn đến.
2. Nhập thông tin bìa ngoài:
   - nơi gửi
   - nơi nhận
   - ngày gửi
   - mức độ mật
3. Nếu công văn là mật/tối mật/tuyệt mật:
   - không mở bìa nếu không đúng thẩm quyền
   - chỉ ghi nhận thông tin cần thiết
   - chuyển trực tiếp theo luồng bảo mật
4. Nếu công văn không mật:
   - mở để xem thông tin bên trong
   - scan hoặc upload file
   - OCR bóc tách metadata
   - người dùng xác nhận/chỉnh sửa
   - ghi sổ công văn cấp 1
5. Văn thư đơn vị chọn và chuyển đúng phòng/ban xử lý; hệ thống cập nhật `current_department_id`.
6. Văn thư phòng/ban đối chiếu số cấp 1, ghi sổ cấp 2 và chuyển Trưởng phòng. VTPB không phân công Chuyên viên.
7. Trưởng phòng chọn Chuyên viên, hạn xử lý và phân công; hệ thống cập nhật `current_assignee_user_id`.
8. Chuyên viên xử lý và gửi kết quả cho Trưởng phòng.
9. Trưởng phòng trả lại, duyệt hoàn tất hoặc trình Lãnh đạo khi cần.
10. Nếu được trình, Lãnh đạo duyệt hoàn tất hoặc trả lại Chuyên viên qua Trưởng phòng.
11. Kết thúc ở trạng thái hoàn tất hoặc lưu trữ.

---

## 6.1.2. Sequence diagram công văn đến thường

```mermaid
sequenceDiagram
    participant VT as Văn thư đơn vị
    participant SYS as Hệ thống
    participant OCR as OCR Service
    participant VTPB as Văn thư phòng/ban
    participant TP as Trưởng phòng
    participant CV as Chuyên viên
    participant LD as Lãnh đạo (khi cần)

    VT->>SYS: Tạo hồ sơ công văn đến
    VT->>SYS: Upload file scan/PDF
    SYS->>OCR: Gửi file để OCR
    OCR-->>SYS: Trả text + metadata gợi ý
    SYS-->>VT: Hiển thị kết quả OCR để xác nhận
    VT->>SYS: Chỉnh sửa/Xác nhận metadata
    SYS->>SYS: Ghi sổ cấp 1 + lưu hồ sơ
    VT->>SYS: Chọn và chuyển phòng/ban
    SYS->>VTPB: Chuyển hồ sơ đã có sổ cấp 1
    VTPB->>SYS: Ghi sổ cấp 2 và chuyển Trưởng phòng
    SYS->>TP: Yêu cầu phân công
    TP->>SYS: Chọn Chuyên viên + hạn xử lý
    SYS->>CV: Giao nhiệm vụ
    CV->>SYS: Gửi kết quả xử lý
    SYS->>TP: Yêu cầu duyệt kết quả
    alt Trưởng phòng hoàn tất
        TP->>SYS: Duyệt hoàn tất
    else Cần Lãnh đạo duyệt
        TP->>SYS: Trình Lãnh đạo
        SYS->>LD: Yêu cầu duyệt kết quả
        LD->>SYS: Duyệt hoặc trả lại
    else Trả lại Chuyên viên
        TP->>SYS: Trả lại bổ sung
        SYS->>CV: Mở lại nhiệm vụ
    end
```

**Mô tả luồng:** Văn thư đơn vị tạo hồ sơ, OCR và đối soát metadata, ghi sổ cấp 1 rồi chuyển đúng phòng/ban. Văn thư phòng/ban ghi sổ cấp 2; Trưởng phòng phân công Chuyên viên và duyệt kết quả. Lãnh đạo chỉ tham gia khi Trưởng phòng trình kết quả cần phê duyệt cấp đơn vị. Ở backend microservices, Workflow Service ghi trạng thái/workflow step/assignment trong local transaction và phát event qua outbox; Document, Search và Audit cập nhật projection theo event đó.

---

## 6.1.3. Sequence diagram công văn mật

```mermaid
sequenceDiagram
    participant VT as Văn thư đơn vị
    participant SYS as Hệ thống
    participant AUTH as Lãnh đạo/Người nhận thẩm quyền
    participant PB as Phòng ban được giao

    VT->>SYS: Nhập metadata bìa ngoài
    VT->>SYS: Đánh dấu mức độ mật
    SYS->>SYS: Hạn chế quyền truy cập
    VT->>AUTH: Chuyển nguyên phong bì theo thẩm quyền
    AUTH->>SYS: Ghi nhận tiếp nhận/chỉ đạo theo phạm vi được phép
    opt Chuyển phòng ban theo kênh bảo mật
        AUTH->>PB: Bàn giao bản giấy mật
        PB->>SYS: Ghi sổ cấp 2 nếu được phép
    end
```

**Mô tả luồng:** Văn thư đơn vị chỉ nhập metadata ngoài bì, không mở, không OCR và không lưu nội dung mật trái thẩm quyền. Nếu bì ghi đích danh người nhận thì chuyển nguyên phong bì cho người đó; nếu không thì chuyển Lãnh đạo đơn vị. Việc chuyển tiếp xuống phòng ban chỉ thực hiện theo kênh bảo mật và VTPB chỉ ghi sổ cấp 2 khi được phép.

---

# 6.2. Luồng công văn đi

## 6.2.1. Mô tả bằng lời

1. Chuyên viên tạo dự thảo công văn đi.
2. Nhập:
   - nơi gửi
   - nơi nhận
   - ngày gửi
   - ngày hết hạn
   - loại công văn
   - số hiệu
   - nội dung tóm tắt
   - nội dung chính
3. Hệ thống tạo `document_version` hiện tại.
4. Trình Trưởng phòng duyệt cấp phòng; nếu trả lại, Chuyên viên chỉnh sửa trên version mới rồi trình lại.
5. Trưởng phòng duyệt và trình Lãnh đạo đơn vị.
6. Khi Lãnh đạo đơn vị duyệt cấp cuối:
   - hệ thống chốt `approved_version_id`
   - khóa version đã duyệt
   - chọn tự ký số, ủy quyền đúng Trưởng phòng ký trong phạm vi một văn bản, hoặc phát hành giấy
7. Nếu ký điện tử:
   - hàng đợi chỉ hiển thị cho đúng `assignedSignerRole` và `assignedSignerId`
   - chuyển ký số trên đúng file của version đã duyệt
   - Trưởng phòng chỉ ký khi ủy quyền còn `active`, đúng phòng và đúng văn bản
8. Nếu phát hành giấy:
   - văn thư hoàn thiện bản giấy và trình ký tay nếu quy trình yêu cầu
9. Văn thư đơn vị kiểm tra bản ký/bản gốc, cấp số, ghi sổ cấp 1, đóng dấu và tạo/lưu bản phát hành cuối cùng.
10. Phát hành, gửi, lưu file cuối cùng và lưu trữ hồ sơ.

---

## 6.2.2. Sequence diagram công văn đi

```mermaid
sequenceDiagram
    participant CV as Chuyên viên
    participant SYS as Hệ thống
    participant TP as Trưởng phòng
    participant LD as Lãnh đạo đơn vị
    participant SIGNER as Người ký được giao
    participant SIG as Signature Service
    participant VT as Văn thư đơn vị

    CV->>SYS: Tạo dự thảo công văn đi
    CV->>SYS: Nhập nội dung và metadata
    SYS->>SYS: Tạo document_version hiện tại
    SYS->>TP: Gửi duyệt cấp phòng
    alt Trưởng phòng trả lại
        TP->>SYS: Trả lại chỉnh sửa
        SYS->>CV: Yêu cầu tạo version mới và trình lại
    else Trưởng phòng duyệt
        TP->>SYS: Duyệt/ghi chú
        SYS->>LD: Trình lãnh đạo đơn vị
        alt Lãnh đạo trả lại
            LD->>SYS: Trả lại dự thảo kèm lý do
            SYS->>CV: Yêu cầu tạo version mới và trình lại
        else Lãnh đạo duyệt
            LD->>SYS: Chọn người/phương thức ký
            SYS->>SYS: Chốt approved_version_id
            alt Tự ký hoặc ủy quyền ký điện tử
                SYS->>SIGNER: Giao đúng người ký
                SIGNER->>SIG: Xác thực và ký đúng file đã duyệt
                SIG-->>SYS: Trả file đã ký + kết quả
                SYS->>VT: Chuyển bản đã ký để kiểm tra/phát hành
            else Phát hành giấy
                SYS->>VT: Yêu cầu hoàn thiện bản giấy và lấy chữ ký tay
            end
            VT->>SYS: Kiểm tra bản ký, cấp số, ghi sổ cấp 1 và đóng dấu
            VT->>SYS: Tạo/upload bản phát hành cuối cùng
            SYS->>SYS: Cập nhật trạng thái đã phát hành
            VT->>SYS: Gửi và lưu trữ hồ sơ
        end
    end
```

**Mô tả luồng:** Chuyên viên tạo dự thảo; Trưởng phòng duyệt cấp phòng; Lãnh đạo duyệt cấp đơn vị và chọn nhánh ký/phát hành. Chỉ đúng người được gán mới thấy văn bản trong hàng đợi ký; TP cần thêm ủy quyền hợp lệ. Văn thư đơn vị kiểm tra bản ký, cấp số, ghi sổ cấp 1, đóng dấu rồi mới phát hành, gửi và lưu trữ. Nếu TP/LĐ trả lại, bản đã trình được giữ nguyên để truy vết và Chuyên viên tạo version mới khi chỉnh sửa trước lần trình tiếp theo.

---

# 7. Thiết kế dữ liệu và cơ sở dữ liệu

## 7.1. Mục tiêu thiết kế dữ liệu

Thiết kế dữ liệu phải đảm bảo:

- Lưu được cả metadata và file đính kèm
- Lưu được lịch sử xử lý
- Lưu được dữ liệu OCR
- Lưu được thông tin ký số/xác minh
- Tách rõ danh mục và dữ liệu nghiệp vụ
- Tối ưu truy vấn tìm kiếm và báo cáo

### Quyền sở hữu dữ liệu theo service

| Service | Dữ liệu sở hữu |
|---|---|
| Identity & Access | `users`, `roles`, `user_roles`, `departments` |
| Document Registry | `organizations`, danh mục văn bản, `documents`, recipients, files, versions, books và book entries |
| Workflow & Approval | `workflow_instances`, `workflow_steps`, `approvals`, `assignments`, `signing_delegations` |
| OCR | `ocr_jobs`, `ocr_results`, `ocr_extracted_fields` |
| Digital Signature | `digital_signatures`, `signature_verifications`, `certificates` |
| Search | `search_index` hoặc search document/read model |
| Notification & Audit | `notifications`, `audit_logs` |

Danh sách bảng và ERD dưới đây là **mô hình logic toàn hệ thống**, không phải yêu cầu đặt tất cả bảng trong một database vật lý. Quan hệ giữa hai service dùng UUID/reference và kiểm tra qua API/event; không tạo foreign key hoặc truy vấn JOIN trực tiếp xuyên database. Với bản demo, các database/schema có thể cùng nằm trên một PostgreSQL instance nhưng mỗi service chỉ có quyền đọc/ghi schema của mình. Mỗi service phát/nhận event có bảng `outbox_events` và `processed_messages` riêng.

---

## 7.2. Danh sách bảng lõi đề xuất

## Nhóm bảng người dùng và tổ chức
- `users`
- `roles`
- `user_roles`
- `departments`
- `organizations`

## Nhóm bảng danh mục
- `document_types`
- `confidentiality_levels`
- `priority_levels`
- `document_books`
- `document_book_counters`

## Nhóm bảng công văn
- `documents`
- `document_recipients`
- `document_files`
- `document_versions`
- `document_book_entries`

## Nhóm bảng xử lý luồng
- `workflow_instances`
- `workflow_steps`
- `approvals`
- `assignments`
- `signing_delegations`

## Nhóm bảng OCR
- `ocr_jobs`
- `ocr_results`
- `ocr_extracted_fields`

## Nhóm bảng chữ ký số
- `digital_signatures`
- `signature_verifications`
- `certificates`

## Nhóm bảng hỗ trợ
- `search_index` (nếu tự làm search table)
- `notifications`
- `audit_logs`
- `outbox_events` và `processed_messages` trong từng service cần messaging

---

## 7.3. Giải thích một số bảng quan trọng

### `users`
Lưu thông tin tài khoản người dùng hệ thống.

Các cột gợi ý:
- id
- username
- password_hash
- full_name
- email
- department_id
- is_active
- created_at
- updated_at

---

### `departments`
Lưu thông tin phòng/ban trong đơn vị.

Các cột gợi ý:
- id
- code
- name
- parent_department_id (nếu có phân cấp)
- manager_user_id
- created_at
- updated_at

---

### `organizations`
Lưu các đơn vị/cơ quan/tổ chức gửi hoặc nhận công văn.

Các cột gợi ý:
- id
- code
- name
- address
- contact_person
- phone
- email

---

### `document_types`
Lưu loại công văn.

Ví dụ:
- thông báo
- quyết định
- công văn hành chính
- giấy mời
- báo cáo

---

### `document_books`
Lưu sổ công văn.

Các cột gợi ý:
- id
- name
- level (1 hoặc 2)
- department_id (nullable, với cấp 1 có thể null hoặc gắn đơn vị)
- year
- description

---

### `document_book_counters`
Lưu bộ đếm cấp số cho từng sổ công văn theo năm.

Các cột gợi ý:
- id
- document_book_id
- year
- next_number
- updated_at

> Ghi chú triển khai: khi cấp số mới, backend khóa dòng counter bằng `SELECT ... FOR UPDATE` hoặc cơ chế tương đương để tránh trùng số khi nhiều request đồng thời.

---

### `documents`
Đây là bảng trung tâm của hệ thống.

Các cột quan trọng:
- id
- code_number
- title_summary
- content_text
- document_direction (`INBOUND` / `OUTBOUND`)
- issue_mode (`PAPER` / `ELECTRONIC`, nullable cho đến khi Lãnh đạo duyệt công văn đi)
- sender_org_id
- sender_user_id
- issue_date
- due_date
- document_type_id
- confidentiality_level_id
- priority_level_id
- current_status
- current_department_id
- current_assignee_user_id
- active_workflow_instance_id
- accepted_ocr_result_id
- approved_version_id
- assigned_signer_role (nullable, `LD` / `TP`)
- assigned_signer_user_id (nullable, UUID tham chiếu user ở Identity Service)
- signing_authority (nullable, `DIRECT` / `DELEGATED`)
- issued_file_id
- created_by
- created_at
- updated_at

Giải thích:
- `document_direction` giúp phân biệt công văn đến và công văn đi.
- `issue_mode` do Lãnh đạo chọn khi duyệt cấp đơn vị; trường này phải còn nullable trong giai đoạn dự thảo/duyệt cấp phòng và trở thành bắt buộc trước khi chuyển sang ký số hoặc phát hành giấy.
- `current_status` là projection do Document Service cập nhật từ event của Workflow Service để trả API nhanh; nguồn trạng thái có thẩm quyền là `workflow_instances.current_status`.
- `content_text` có thể là nội dung chính hoặc phần đã được chuẩn hóa.
- Nội dung OCR và file sẽ tách bảng riêng để dễ quản lý.
- **Nơi nhận** không lưu trực tiếp trong bảng `documents` mà được quản lý qua bảng `document_recipients`, cho phép gửi công văn cho **nhiều nơi nhận** mà không bị giới hạn.
- `current_department_id` và `current_assignee_user_id` là projection cho biết hồ sơ đang ở đâu.
- `active_workflow_instance_id` là UUID tham chiếu workflow đang hiệu lực ở Workflow Service, không phải foreign key xuyên database.
- `accepted_ocr_result_id` là UUID tham chiếu kết quả OCR đã được con người xác nhận ở OCR Service.
- `approved_version_id` khóa đúng version đã được duyệt để ký/phát hành.
- Ba trường `assigned_signer_role`, `assigned_signer_user_id`, `signing_authority` là ảnh chụp người/thẩm quyền ký hiện tại; thiếu role hoặc user thì không tạo hàng đợi ký.
- `issued_file_id` trỏ tới file phát hành cuối cùng đang có hiệu lực.

---

### `document_files`
Lưu các file liên quan đến công văn.

Các cột gợi ý:
- id
- document_id
- version_id (nullable, FK → `document_versions.id`)
- file_name
- mime_type
- file_path
- file_size
- checksum_sha256
- file_role (`ORIGINAL`, `SCAN`, `DRAFT_PDF`, `FINAL_PDF`, `SIGNED`, `ATTACHMENT`)
- is_encrypted
- uploaded_by
- uploaded_at

> Ghi chú: Với công văn đi, file phát hành cuối cùng phải được trỏ bởi `documents.issued_file_id`; không suy luận bằng cách “lấy file mới nhất”.

---

### `document_book_entries`
Lưu việc ghi sổ công văn.

Các cột gợi ý:
- id
- document_id
- document_book_id
- entry_year
- entry_number
- entry_status (`OFFICIAL`, `CANCELLED`)
- entry_date
- summary
- note
- created_by

Một công văn có thể được ghi vào:
- sổ cấp 1 của Văn thư đơn vị (công văn đến và công văn đi)
- sổ cấp 2 của Văn thư phòng/ban đối với công văn đến được chuyển về phòng

Ràng buộc quan trọng:
- Unique: (`document_book_id`, `entry_year`, `entry_number`)
- Số `OFFICIAL` không tái sử dụng
- Workflow prototype không cấp số tạm; khi đúng vai trò ghi sổ, Document Registry Service tạo bản ghi `OFFICIAL` và tăng counter trong cùng local transaction. Nếu hồ sơ bị hủy sau đó, chỉ chuyển `CANCELLED`, không xóa và không tái sử dụng số.

---

### `document_recipients`
Lưu danh sách đơn vị/người nhận công văn. Tách bảng riêng vì một công văn có thể gửi cho nhiều nơi nhận.

Các cột gợi ý:
- id
- document_id
- recipient_type (`ORGANIZATION` / `DEPARTMENT` / `USER`)
- recipient_org_id (nullable)
- recipient_department_id (nullable)
- recipient_user_id (nullable)
- is_primary (đánh dấu nơi nhận chính)
- routing_order
- received_at
- note

> Ghi chú:
> - Bảng này là nơi duy nhất quản lý danh sách nơi nhận công văn. Bảng `documents` không lưu `receiver_org_id` hay `receiver_user_id`.
> - Phải có **CHECK constraint** bảo đảm đúng **một** trong ba cột `recipient_org_id`, `recipient_department_id`, `recipient_user_id` được phép khác `NULL`.
> - Có thể bổ sung unique phù hợp để tránh nhập trùng nơi nhận.

---

### `document_versions`
Lưu lịch sử phiên bản của công văn đi khi dự thảo bị trả lại và chỉnh sửa.

Các cột gợi ý:
- id
- document_id
- version_number
- content_snapshot (nội dung tại thời điểm lưu version)
- checksum_sha256
- version_status (`WORKING`, `SUBMITTED`, `APPROVED`, `SUPERSEDED`)
- change_note (ghi chú thay đổi)
- created_by
- created_at

> Ghi chú:
> - Mỗi khi dự thảo bị reject và chỉnh sửa lại, hệ thống tự tạo version mới. Điều này giúp truy vết "ai sửa gì, lúc nào" khi bảo vệ.
> - Version là **immutable snapshot**; không sửa trực tiếp version đã submit/approved.
> - Các file thuộc version nào thì gắn qua `document_files.version_id` để tránh vòng tham chiếu giữa hai bảng.
> - `documents.approved_version_id` phải luôn trỏ tới version đang được duyệt/phát hành hiện hành.

---

### `workflow_instances`
Mỗi công văn có thể có một hoặc nhiều luồng xử lý.

Các cột:
- id
- document_id
- workflow_type
- current_status
- aggregate_version
- started_by
- started_at
- ended_at
- status

> Ghi chú: `workflow_instances.current_status` là nguồn trạng thái có thẩm quyền. `documents.active_workflow_instance_id` chỉ lưu UUID tham chiếu và các workflow cũ vẫn được giữ để truy vết.

---

### `workflow_steps`
Lưu từng bước chuyển tiếp.

Các cột:
- id
- workflow_instance_id
- step_order
- from_user_id
- to_user_id
- from_department_id
- to_department_id
- action_type (`FORWARD`, `APPROVE`, `REJECT`, `RETURN`, `ASSIGN`, `SIGN`, `ISSUE`, `ARCHIVE`)
- action_note
- action_time
- result_status (`PENDING`, `COMPLETED`, `CANCELLED`)

Giải thích các `action_type`:

| Giá trị | Ý nghĩa |
|---|---|
| `FORWARD` | Chuyển tiếp công văn cho người/phòng ban khác |
| `APPROVE` | Phê duyệt công văn |
| `REJECT` | Từ chối công văn |
| `RETURN` | Trả lại công văn để chỉnh sửa |
| `ASSIGN` | Phân công người xử lý |
| `SIGN` | Ký số văn bản |
| `ISSUE` | Phát hành công văn |
| `ARCHIVE` | Lưu trữ hồ sơ |

---

### `approvals`
Lưu các lần phê duyệt hoặc từ chối.

Các cột:
- id
- document_id
- workflow_step_id (liên kết với bước workflow tương ứng, tránh mất đồng bộ)
- document_version_id
- approver_user_id
- approval_level (`DEPARTMENT_HEAD` / `UNIT_LEADER`)
- decision (`APPROVED`, `REJECTED`, `RETURNED`)
- note
- approved_at

> Ghi chú quan trọng:
> - `workflow_step_id` là khóa ngoại liên kết phê duyệt với bước workflow cụ thể, giúp giảm nguy cơ mất đồng bộ.
> - `document_version_id` cho biết **chính xác version nào đã được duyệt/từ chối/trả lại**.
> - Tính nhất quán cuối cùng vẫn phải được bảo đảm bằng transaction ở service layer, không chỉ bằng khóa ngoại.

---

### `assignments`
Lưu lịch sử giao việc và người đang xử lý công văn.

Các cột:
- id
- document_id
- workflow_step_id
- assigned_by_user_id
- assigned_to_department_id (nullable)
- assigned_to_user_id (nullable)
- assigned_at
- due_date
- assignment_status (`ACTIVE`, `COMPLETED`, `CANCELLED`, `REASSIGNED`)
- note

> Ghi chú:
> - Có thể giao cho **phòng/ban** hoặc **cá nhân**, tùy bước workflow.
> - Tối thiểu một trong hai cột `assigned_to_department_id`, `assigned_to_user_id` phải khác `NULL`.
> - Tại một thời điểm chỉ nên có **một assignment `ACTIVE`** cho luồng xử lý chính của công văn.
> - `documents.current_department_id` và `documents.current_assignee_user_id` là ảnh chụp hiện tại suy ra từ assignment đang hiệu lực.

---

### `ocr_jobs`
Lưu lịch sử chạy OCR. Mỗi lần retry tạo `ocr_job` mới, không ghi đè job cũ.

Các cột:
- id
- document_id (UUID tham chiếu document ở Document Registry Service)
- file_id (UUID tham chiếu file scan/ảnh ở Document Registry Service)
- engine_name (ví dụ: `TESSERACT`, `EASYOCR`, `PADDLEOCR`)
- status (`PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`, `TIMEOUT`, `SERVICE_UNAVAILABLE`)
- retry_of_job_id (nullable, FK → `ocr_jobs.id` — nếu đây là lần retry, trỏ về job gốc)
- started_at
- ended_at
- triggered_by (UUID tham chiếu user ở Identity Service)

---

### `ocr_results`
Lưu kết quả text OCR. Mỗi `ocr_job` thành công sẽ tạo đúng một `ocr_result`. Khi retry OCR, job mới sẽ tạo result mới — các result cũ vẫn được giữ nguyên để truy vết.

Các cột:
- id
- ocr_job_id (FK → `ocr_jobs.id`)
- raw_text
- confidence_score
- reviewed_by (UUID tham chiếu user ở Identity Service, nullable)
- reviewed_at
- is_accepted (boolean — chỉ `true` khi người dùng xác nhận kết quả đủ chính xác)

> Ghi chú: Chỉ một `ocr_result` được phép là kết quả chính thức tại một thời điểm; `documents.accepted_ocr_result_id` sẽ trỏ tới bản đã chấp nhận.

---

### `ocr_extracted_fields`
Lưu các trường bóc tách được.

Các cột:
- id
- ocr_result_id
- field_name
- field_value
- confidence_score

Ví dụ:
- `field_name = "code_number"`
- `field_name = "issue_date"`
- `field_name = "title_summary"`

---

### `digital_signatures`
Lưu thông tin ký số.

Các cột:
- id
- document_id
- document_version_id
- source_file_id
- signed_file_id
- signer_user_id
- certificate_id
- signature_algorithm
- hash_algorithm
- source_file_hash_sha256
- signed_at
- signature_status (`PENDING`, `SUCCESS`, `FAILED`, `INVALIDATED`)

---

### `signing_delegations`
Lưu ủy quyền ký đích danh của Lãnh đạo cho Trưởng phòng trong phạm vi một văn bản.

Các cột:
- id
- authorization_ref (unique)
- document_id
- document_version_id
- delegated_by_user_id
- delegated_to_user_id
- drafting_department_id
- scope (`SINGLE_DOCUMENT`)
- status (`ACTIVE`, `CONSUMED`, `REVOKED`)
- created_at
- consumed_at (nullable)
- revoked_at (nullable)

Backend chỉ cho TP ký khi bản ghi đang `ACTIVE`, đúng người, đúng phòng soạn thảo, đúng document/version. Ký thành công chuyển sang `CONSUMED`; từ chối ký hoặc trả lại dự thảo chuyển sang `REVOKED`.

---

### `signature_verifications`
Lưu kết quả xác minh chữ ký số.

Các cột:
- id
- signature_id
- verified_by
- verification_time
- verification_result
- verification_note

---

### `audit_logs`
Lưu nhật ký thao tác hệ thống.

Các cột:
- id
- user_id
- entity_type
- entity_id
- action
- old_value
- new_value
- ip_address
- created_at

---

### `certificates`
Lưu thông tin chứng thư số của người dùng.

Các cột:
- id
- user_id
- certificate_serial
- issuer_name
- subject_name
- valid_from
- valid_to
- is_revoked
- certificate_file_path
- uploaded_by
- uploaded_at

---

### `notifications`
Lưu thông báo gửi đến người dùng.

Các cột:
- id
- recipient_user_id
- notification_type (`ASSIGNMENT`, `APPROVAL_REQUEST`, `DEADLINE_WARNING`, `STATUS_CHANGE`, `SYSTEM_ERROR`, `INFO`)
- title
- message
- reference_entity_type (ví dụ: `DOCUMENT`, `APPROVAL`)
- reference_entity_id
- priority (`HIGH`, `MEDIUM`, `LOW`)
- is_read
- read_at
- created_at

---

### Chiến lược xóa dữ liệu (Soft Delete)

Với hệ thống quản lý văn bản chính thức, **không bao giờ xóa cứng** dữ liệu công văn. Các bảng chính (`documents`, `document_files`, `document_versions`) cần bổ sung:

- `is_deleted` (boolean, mặc định `false`)
- `deleted_at` (timestamp, nullable)
- `deleted_by` (user_id, nullable)

Khi "xóa", chỉ đánh dấu `is_deleted = true` và ghi `audit_log`. Dữ liệu vẫn tồn tại để truy vết khi cần.

---

## 7.4. Quan hệ dữ liệu tổng quát (ERD mức logic)

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : assigns
    DEPARTMENTS ||--o{ USERS : contains
    ORGANIZATIONS ||--o{ DOCUMENTS : sends
    DOCUMENT_TYPES ||--o{ DOCUMENTS : classifies
    CONFIDENTIALITY_LEVELS ||--o{ DOCUMENTS : labels
    PRIORITY_LEVELS ||--o{ DOCUMENTS : prioritizes

    DOCUMENTS ||--o{ DOCUMENT_RECIPIENTS : "gửi cho"
    DOCUMENT_RECIPIENTS }o--|| ORGANIZATIONS : "nhận bởi"
    DOCUMENT_RECIPIENTS }o--|| DEPARTMENTS : "nhận bởi"
    DOCUMENT_RECIPIENTS }o--|| USERS : "nhận bởi"
    DOCUMENTS ||--o{ DOCUMENT_FILES : has
    DOCUMENTS ||--o{ DOCUMENT_VERSIONS : versions
    DOCUMENTS }o--|| DOCUMENT_VERSIONS : approved_version
    DOCUMENTS }o--|| OCR_RESULTS : accepted_ocr
    DOCUMENTS }o--|| DOCUMENT_FILES : issued_file
    DOCUMENTS ||--o{ DOCUMENT_BOOK_ENTRIES : records
    DOCUMENT_BOOKS ||--o{ DOCUMENT_BOOK_ENTRIES : contains
    DOCUMENT_BOOKS ||--|| DOCUMENT_BOOK_COUNTERS : owns

    DOCUMENTS ||--o{ WORKFLOW_INSTANCES : owns
    DOCUMENTS }o--|| WORKFLOW_INSTANCES : active_workflow
    WORKFLOW_INSTANCES ||--o{ WORKFLOW_STEPS : includes
    WORKFLOW_STEPS ||--o| APPROVALS : "liên kết"
    WORKFLOW_STEPS ||--o{ ASSIGNMENTS : creates
    DOCUMENTS ||--o{ APPROVALS : gets
    DOCUMENTS ||--o{ ASSIGNMENTS : assigns

    DOCUMENTS ||--o{ OCR_JOBS : triggers
    OCR_JOBS ||--|| OCR_RESULTS : produces
    OCR_RESULTS ||--o{ OCR_EXTRACTED_FIELDS : extracts

    DOCUMENTS ||--o{ DIGITAL_SIGNATURES : signs
    DIGITAL_SIGNATURES ||--o{ SIGNATURE_VERIFICATIONS : verifies
    USERS ||--o{ CERTIFICATES : owns

    USERS ||--o{ APPROVALS : approves
    USERS ||--o{ AUDIT_LOGS : performs
    USERS ||--o{ NOTIFICATIONS : receives
```

---

## 7.5. Giải thích mối quan hệ quan trọng

### Quan hệ 1: `documents` với `document_files`
- Một công văn có thể có nhiều file:
  - file scan
  - file PDF gốc
  - file đã ký số
  - file đính kèm khác

=> Quan hệ **1 - nhiều**

Ngoài ra, `documents.issued_file_id` trỏ ngược lại **một file phát hành chính thức duy nhất** đang có hiệu lực.

---

### Quan hệ 2: `documents` với `document_book_entries`
- Một công văn có thể được ghi vào nhiều sổ:
  - sổ cấp 1
  - sổ cấp 2

=> Quan hệ **1 - nhiều**

Việc cấp `entry_number` không lấy bằng `MAX + 1` trong code ứng dụng, mà phải đi qua counter/transaction để tránh race condition.

---

### Quan hệ 3: `documents` với `workflow_instances` và `workflow_steps`
- Một công văn có thể có một luồng xử lý chính.
- Mỗi luồng có nhiều bước.

=> `documents` -> `workflow_instances`: **1 - nhiều**  
=> `workflow_instances` -> `workflow_steps`: **1 - nhiều**

`workflow_instances.current_status` và assignment `ACTIVE` thuộc Workflow Service là nguồn có thẩm quyền. `documents.current_status`, `current_department_id`, `current_assignee_user_id` chỉ là projection được cập nhật bằng event; `workflow_steps` là lịch sử chi tiết để truy vết.

---

### Quan hệ 4: `documents` với `ocr_jobs`
- Một công văn có thể OCR nhiều lần nếu:
  - upload lại file
  - đổi engine OCR
  - chạy lại khi kết quả chưa tốt

=> Quan hệ **1 - nhiều**

Tuy nhiên chỉ **một** kết quả OCR được chấp nhận chính thức tại một thời điểm, được trỏ bởi `documents.accepted_ocr_result_id`.

---

### Quan hệ 5: `ocr_results` với `ocr_extracted_fields`
- Một lần OCR cho ra một khối text thô.
- Từ text đó bóc tách nhiều trường.

=> Quan hệ **1 - nhiều**

---

### Quan hệ 6: `documents` với `digital_signatures`
- Một công văn có thể có nhiều lần ký hoặc nhiều trạng thái ký.
- Tuy nhiên trong bản demo, có thể giới hạn 1 file phát hành cuối cùng tương ứng 1 bản ký chính.

=> Quan hệ **1 - nhiều** ở mức thiết kế, nhưng có thể áp dụng quy tắc nghiệp vụ giới hạn khi demo.

`digital_signatures.document_version_id` giúp chứng minh chữ ký đang gắn với đúng version đã được duyệt.

---

### Quan hệ 7: `documents` với `assignments`
- Một công văn có thể được phân công nhiều lần trong suốt vòng đời xử lý.
- Nhưng tại một thời điểm chỉ nên có **một assignment `ACTIVE`** cho luồng chính.

=> Quan hệ **1 - nhiều**

---

# 8. Trạng thái và vòng đời công văn

> Các trạng thái dưới đây sao chép tên mã và chuyển trạng thái từ `congvan_workflows.md` để thiết kế database/API. Không được tự thêm đường chuyển trạng thái tại backend chỉ vì sơ đồ kiến trúc chưa thể hiện hết điều kiện nghiệp vụ; mọi thay đổi workflow phải sửa tài liệu chuẩn trước.

## 8.1. Vòng đời công văn đến

```text
Mới tiếp nhận
-> Chờ nhập chi tiết
-> Chờ OCR / Đã OCR
-> Chờ ghi sổ cấp 2
-> Chờ Trưởng phòng phân công
-> Chuyên viên đang xử lý
-> Chờ Trưởng phòng duyệt kết quả
-> Chờ Lãnh đạo duyệt kết quả (nếu được trình)
-> Hoàn tất / Lưu trữ
```

### State Diagram công văn đến

```mermaid
stateDiagram-v2
    [*] --> MoiTiepNhan
    MoiTiepNhan --> ChoNhapChiTiet: VT nhập metadata
    ChoNhapChiTiet --> ChoOCR: Upload file scan
    ChoOCR --> DaOCR: OCR thành công
    ChoOCR --> ChoNhapChiTiet: OCR thất bại
    DaOCR --> DaChuyenXuLy: VTDV đối soát, ghi sổ cấp 1 và chuyển phòng
    ChoNhapChiTiet --> DaChuyenXuLy: VTDV nhập thủ công, ghi sổ cấp 1 và chuyển phòng
    DaChuyenXuLy --> ChoPhanCong: VTPB ghi sổ cấp 2, chuyển TP
    ChoPhanCong --> DangXuLy: TP phân công Chuyên viên
    DangXuLy --> ChoDuyetKetQua: CV gửi kết quả
    ChoDuyetKetQua --> DangXuLy: TP trả lại
    ChoDuyetKetQua --> HoanTat: TP duyệt hoàn tất
    ChoDuyetKetQua --> ChoDuyetLD: TP trình LĐ
    ChoDuyetLD --> DangXuLy: LĐ trả lại
    ChoDuyetLD --> HoanTat: LĐ duyệt kết quả
    HoanTat --> LuuTru: Lưu hồ sơ
    LuuTru --> [*]
```

### Bảng quy tắc chuyển trạng thái công văn đến

| Trạng thái hiện tại | Hành động | Trạng thái tiếp theo | Ai thực hiện |
|---|---|---|---|
| Mới tiếp nhận | Nhập metadata bìa ngoài | Chờ nhập chi tiết | Văn thư đơn vị |
| Chờ nhập chi tiết | Upload file để OCR | Chờ OCR | Văn thư đơn vị |
| Chờ nhập chi tiết | Nhập thủ công, ghi sổ cấp 1 và chuyển phòng | Đã chuyển xử lý | Văn thư đơn vị |
| Chờ OCR | OCR thành công | Đã OCR | Hệ thống |
| Chờ OCR | OCR thất bại | Chờ nhập chi tiết | Hệ thống |
| Đã OCR | Đối soát, ghi sổ cấp 1 và chuyển phòng | Đã chuyển xử lý | Văn thư đơn vị |
| Đã chuyển xử lý | Ghi sổ cấp 2 và chuyển TP | Chờ phân công | Văn thư phòng/ban |
| Chờ phân công | Chọn Chuyên viên và hạn xử lý | Đang xử lý | Trưởng phòng |
| Đang xử lý | Gửi kết quả | Chờ duyệt kết quả | Chuyên viên |
| Chờ duyệt kết quả | Trả lại | Đang xử lý | Trưởng phòng |
| Chờ duyệt kết quả | Duyệt hoàn tất | Hoàn tất | Trưởng phòng |
| Chờ duyệt kết quả | Trình Lãnh đạo | Chờ Lãnh đạo duyệt | Trưởng phòng |
| Chờ Lãnh đạo duyệt | Trả lại | Đang xử lý | Lãnh đạo |
| Chờ Lãnh đạo duyệt | Duyệt kết quả | Hoàn tất | Lãnh đạo |
| Hoàn tất | Lưu hồ sơ | Lưu trữ | Văn thư |

Tên mã tương ứng lần lượt là `MOI_TIEP_NHAN`, `CHO_NHAP_CHI_TIET`, `CHO_OCR`, `DA_OCR`, `DA_CHUYEN_XU_LY`, `CHO_PHAN_CONG`, `DANG_XU_LY`, `CHO_DUYET_KET_QUA`, `CHO_DUYET_LD`, `HOAN_TAT`, `LUU_TRU`.

---

## 8.2. Vòng đời công văn đi

```text
Dự thảo
-> Chờ duyệt cấp phòng
-> Chờ duyệt cấp đơn vị
-> Chờ ký số hoặc chờ phát hành bản giấy
-> Đã ký số (nếu điện tử)
-> Đã phát hành
-> Đã gửi
-> Lưu trữ
```

### State Diagram công văn đi

```mermaid
stateDiagram-v2
    [*] --> DuThao
    DuThao --> ChoDuyetPhong: Trình duyệt
    ChoDuyetPhong --> ChoDuyetDonVi: TP duyệt
    ChoDuyetPhong --> DuThao: TP trả lại
    ChoDuyetDonVi --> ChoKySo: LĐ duyệt & issue_mode = ELECTRONIC
    ChoDuyetDonVi --> ChoPhatHanhGiay: LĐ duyệt & issue_mode = PAPER
    ChoDuyetDonVi --> DuThao: LĐ trả lại
    ChoKySo --> DaKySo: Đúng người được giao ký thành công
    ChoKySo --> ChoKySo: Lỗi kỹ thuật, cho phép thử lại
    ChoKySo --> DuThao: Người ký từ chối và nêu lý do
    DaKySo --> DaPhatHanh: VT kiểm tra, cấp số, ghi sổ, đóng dấu và phát hành
    ChoPhatHanhGiay --> DaPhatHanh: VT kiểm tra bản gốc, cấp số, ghi sổ, đóng dấu và phát hành
    DaPhatHanh --> DaGui: Gửi thành công
    DaGui --> LuuTru: Lưu hồ sơ
    LuuTru --> [*]
```

### Bảng quy tắc chuyển trạng thái công văn đi

| Trạng thái hiện tại | Hành động | Trạng thái tiếp theo | Ai thực hiện |
|---|---|---|---|
| Dự thảo | Trình duyệt | Chờ duyệt cấp phòng | Chuyên viên |
| Chờ duyệt cấp phòng | TP duyệt | Chờ duyệt cấp đơn vị | Trưởng phòng |
| Chờ duyệt cấp phòng | TP trả lại | Dự thảo | Trưởng phòng |
| Chờ duyệt cấp đơn vị | LĐ duyệt + phát hành điện tử | Chờ ký số | Lãnh đạo |
| Chờ duyệt cấp đơn vị | LĐ duyệt + phát hành giấy | Chờ phát hành bản giấy | Lãnh đạo |
| Chờ duyệt cấp đơn vị | LĐ trả lại | Dự thảo | Lãnh đạo |
| Chờ ký số | Ký thành công | Đã ký số | Người ký được giao đúng role/ID và thẩm quyền |
| Chờ ký số | Lỗi kỹ thuật | Chờ ký số | Hệ thống |
| Chờ ký số | Từ chối ký có lý do | Dự thảo | Người ký được giao |
| Chờ phát hành bản giấy | Kiểm tra bản gốc, cấp số, ghi sổ, đóng dấu và phát hành | Đã phát hành | Văn thư đơn vị |
| Đã ký số | Kiểm tra chữ ký, cấp số, ghi sổ, đóng dấu điện tử và phát hành | Đã phát hành | Văn thư đơn vị |
| Đã phát hành | Gửi thành công | Đã gửi | Văn thư đơn vị |
| Đã gửi | Lưu hồ sơ | Lưu trữ | Văn thư |

> Lưu ý:
> - Khi TP hoặc LĐ trả lại, version đã trình được giữ nguyên để truy vết. Khi Chuyên viên bắt đầu chỉnh sửa, hệ thống clone thành version mới; chỉ version mới được trình lại.
> - Khi LĐ duyệt cấp cuối, Workflow Service lưu `approval`, `approved_version_id` tham chiếu, trạng thái mới và outbox event trong cùng local transaction. Document Service consume event idempotent để đánh dấu version tương ứng là `APPROVED`.

---

# 9. Thiết kế API mức khái quát

> Đây là contract bên ngoài qua API Gateway. Gateway định tuyến CRUD hồ sơ/file/sổ đến Document Registry; các action làm đổi trạng thái như forward, assign, submit approval, sign, issue và dispatch đến Workflow Service để điều phối Saga; `/auth` và `/users` đến Identity; các nhóm `/ocr`, `/signatures`, `/search`, `/notifications` đến service chuyên trách. Frontend không gọi địa chỉ nội bộ của service.

## 9.1. Auth & User
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `GET /api/v1/users/me`
- `GET /api/v1/users`
- `POST /api/v1/users`
- `PATCH /api/v1/users/{id}`

## 9.2. Danh mục
- `GET /api/v1/departments`
- `POST /api/v1/departments`
- `GET /api/v1/organizations`
- `POST /api/v1/organizations`
- `GET /api/v1/document-types`
- `GET /api/v1/document-books`

## 9.3. Công văn đến
- `POST /api/v1/inbound-documents`
- `GET /api/v1/inbound-documents`
- `GET /api/v1/inbound-documents/{id}`
- `PATCH /api/v1/inbound-documents/{id}`
- `POST /api/v1/inbound-documents/{id}/forward` — VTDV chuyển đúng phòng; VTPB chuyển hồ sơ đã ghi sổ cấp 2 cho TP
- `POST /api/v1/inbound-documents/{id}/ocr`
- `POST /api/v1/inbound-documents/{id}/assign` — Chỉ TP phân công Chuyên viên trong đúng phòng

## 9.4. Công văn đi
- `POST /api/v1/outbound-documents`
- `GET /api/v1/outbound-documents`
- `GET /api/v1/outbound-documents/{id}`
- `PATCH /api/v1/outbound-documents/{id}`
- `POST /api/v1/outbound-documents/{id}/submit-approval` — CV trình TP hoặc TP trình LĐ tùy trạng thái hiện tại
- `POST /api/v1/outbound-documents/{id}/sign` — Chỉ đúng role/ID người ký được giao; TP cần ủy quyền `ACTIVE`
- `POST /api/v1/outbound-documents/{id}/issue` — Chỉ VTDV sau khi kiểm tra bản ký, cấp số, ghi sổ cấp 1 và đóng dấu
- `POST /api/v1/outbound-documents/{id}/dispatch` — Chỉ VTDV gửi văn bản đã phát hành
- `GET /api/v1/outbound-documents/{id}/versions`

## 9.5. OCR
- `POST /api/v1/ocr/jobs`
- `GET /api/v1/ocr/jobs/{id}`
- `GET /api/v1/ocr/results/{id}`
- `POST /api/v1/ocr/results/{id}/accept`

## 9.6. Chữ ký số
- `POST /api/v1/signatures/sign`
- `POST /api/v1/signatures/verify`
- `GET /api/v1/signatures/document/{documentId}`
- `GET /api/v1/signatures/my-queue` — Chỉ trả văn bản khớp role, user ID và thẩm quyền ký
- `POST /api/v1/signatures/{documentId}/reject` — Từ chối ký có lý do, thu hồi ủy quyền nếu có và trả về dự thảo
- `POST /api/v1/signing-delegations` — Lãnh đạo tạo ủy quyền một văn bản cho đúng Trưởng phòng
- `POST /api/v1/signing-delegations/{id}/revoke` — Thu hồi ủy quyền còn hiệu lực

## 9.7. Search
- `GET /api/v1/search/documents`
- `GET /api/v1/search/fulltext`

## 9.8. Workflow & Phê duyệt
- `POST /api/v1/approvals` — Tạo yêu cầu phê duyệt
- `GET /api/v1/approvals/pending` — Danh sách chờ duyệt của người dùng hiện tại
- `POST /api/v1/approvals/{id}/decide` — Duyệt / Từ chối / Trả lại
- `GET /api/v1/documents/{id}/workflow-history` — Lịch sử luồng xử lý
- `POST /api/v1/workflow/assign` — Phân công người xử lý
- `GET /api/v1/documents/{id}/assignments` — Lịch sử phân công

## 9.9. File & Sổ công văn
- `POST /api/v1/documents/{id}/files` — Upload file đính kèm
- `GET /api/v1/documents/{id}/files` — Danh sách file của công văn
- `GET /api/v1/documents/{id}/files/{fileId}/download` — Tải file
- `POST /api/v1/document-books/entries` — VTDV ghi sổ cấp 1; VTPB chỉ ghi sổ cấp 2 cho công văn đến thuộc phòng mình
- `GET /api/v1/document-books/{id}/entries` — Xem sổ công văn

## 9.10. Thông báo & Nhật ký
- `GET /api/v1/notifications` — Danh sách thông báo của người dùng
- `PATCH /api/v1/notifications/{id}/read` — Đánh dấu đã đọc
- `GET /api/v1/notifications/unread-count` — Số thông báo chưa đọc
- `GET /api/v1/audit-logs` — Xem nhật ký (chỉ admin)

## 9.11. Dashboard
- `GET /api/v1/dashboard/stats` — Thống kê tổng quan (số công văn theo trạng thái, theo tháng, etc.)
- `GET /api/v1/dashboard/my-tasks` — Công việc cần xử lý của người dùng hiện tại

## 9.12. Quy tắc chung cho API

- Mọi request phải có hoặc được Gateway gán `X-Correlation-Id`.
- Các lệnh có thể retry như submit, ký, cấp số và phát hành phải nhận `Idempotency-Key` và trả lại cùng kết quả cho cùng key.
- API bất đồng bộ trả `202 Accepted` kèm `jobId`/`operationId`; frontend theo dõi qua polling, SSE hoặc notification.
- Service nội bộ không tin mù claim từ client; phải kiểm tra lại resource scope và trạng thái có thẩm quyền.

**Pagination:** Tất cả API GET danh sách đều hỗ trợ:
```
?page=1&size=20&sort=created_at&order=desc
```

**Response chuẩn:**
```json
{
  "data": [...],
  "pagination": {
    "page": 1,
    "size": 20,
    "total": 150,
    "totalPages": 8
  }
}
```

**Error response chuẩn:**
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Due date must be after issue date",
    "field": "due_date"
  }
}
```

---

# 10. Kiến trúc backend bên trong

## 10.1. Mô hình nhiều tầng

Mỗi microservice nên tổ chức nội bộ theo 4 lớp; việc tách lớp bên trong không làm mất ranh giới triển khai và sở hữu dữ liệu giữa các service:

1. **Controller / Handler Layer**
   - Nhận request/response HTTP
   - Validate dữ liệu đầu vào cơ bản
   - Gọi service

2. **Service Layer**
   - Chứa nghiệp vụ chính
   - Điều phối use case trong phạm vi service và phát domain event

3. **Repository Layer**
   - Truy cập cơ sở dữ liệu
   - Đóng gói câu truy vấn

4. **Integration Layer**
   - Gọi API nội bộ khi cần phản hồi đồng bộ
   - Publish/consume message broker
   - Tích hợp OCR engine, CA/HSM hoặc kênh gửi thông báo trong đúng service sở hữu

---

## 10.2. Ví dụ luồng xử lý ở backend

### Nguyên tắc giao dịch và nhất quán dữ liệu
- Mỗi microservice chỉ mở transaction trên database do mình sở hữu.
- Thay đổi dữ liệu nghiệp vụ và ghi `outbox_events` phải nằm trong cùng local transaction.
- Publisher chuyển outbox event lên message broker; consumer lưu `event_id` vào `processed_messages` để xử lý idempotent.
- Quy trình trải qua nhiều service dùng Saga/process manager tại Workflow Service, có bước bù trừ hoặc retry; không dùng distributed transaction/2PC.
- Event phải mang `correlation_id`, `causation_id`, `aggregate_id`, `aggregate_version` và `occurred_at` để truy vết và loại event đến sai thứ tự.
- Search, notification, audit và các trường projection trong Document Service chấp nhận eventual consistency; API cần trả trạng thái `PROCESSING` khi tác vụ OCR/ký số chưa hoàn tất.

### Khi OCR một công văn đến
- Document Service nhận file, lưu object key/hash và phát `OcrRequested` qua outbox.
- OCR Service consume event, tạo `ocr_job`, chạy engine và lưu `ocr_result`/`ocr_extracted_fields` trong database riêng.
- OCR Service phát `OcrCompleted` hoặc `OcrFailed`; Notification/Audit Service consume để thông báo và ghi dấu vết.
- Khi VTDV xác nhận kết quả, OCR Service phát `OcrResultAccepted` chứa document/file/version reference.
- Document Service chỉ cập nhật `accepted_ocr_result_id` nếu aggregate version còn hợp lệ; Workflow Service chỉ cho phép bước tiếp theo theo đúng trạng thái trong `congvan_workflows.md`.

---

## 10.3. Quy tắc validation dữ liệu

Mỗi API cần validate dữ liệu đầu vào trước khi xử lý nghiệp vụ. Các ràng buộc quan trọng:

### Validation chung
| Trường | Ràng buộc |
|---|---|
| `code_number` | Không được trống khi phát hành; format gợi ý: `SỐ/KÝ HIỆU-ĐƠN VỊ` (ví dụ: `123/QĐ-ĐHCN`) |
| `title_summary` | Bắt buộc, tối đa 500 ký tự |
| `due_date` | Phải sau `issue_date` nếu cả hai đều có giá trị |
| `issue_date` | Không được là ngày trong tương lai |
| `document_type_id` | Phải tồn tại trong bảng `document_types` |
| `confidentiality_level_id` | Phải tồn tại trong bảng `confidentiality_levels` |
| `issue_mode` | Chỉ nhận `PAPER` hoặc `ELECTRONIC`; do Lãnh đạo chọn và chỉ bắt buộc khi duyệt cấp đơn vị |
| `recipient_*` | Phải bảo đảm đúng một đích nhận trên mỗi dòng `document_recipients` |

### Validation theo trạng thái
| Trạng thái | Trường bắt buộc |
|---|---|
| Dự thảo | Chỉ cần `title_summary` |
| Trình duyệt cấp phòng | Cần đầy đủ: `title_summary`, `content_text`, `document_type_id`, `receiver`; chưa bắt buộc `issue_mode` |
| Duyệt cấp đơn vị | Cần `approved_version_id`, `issue_mode` và thông tin người ký/phương thức phát hành |
| Ký số | Phải có `approved_version_id`, file cần ký, certificate hợp lệ, `assignedSignerRole` và `assignedSignerId`; TP cần thêm ủy quyền hợp lệ |
| Phát hành điện tử | Cần tất cả + `code_number`, file đã ký số, sổ cấp 1 `OFFICIAL` |
| Phát hành bản giấy | Cần tất cả + `code_number`, file lưu chiểu cuối cùng (nếu áp dụng), sổ cấp 1 `OFFICIAL` |

### Validation file upload
| Ràng buộc | Giá trị gợi ý |
|---|---|
| Kích thước tối đa | 50 MB/file |
| Loại file cho phép | `.pdf`, `.doc`, `.docx`, `.jpg`, `.png`, `.tiff` |
| Số file tối đa / công văn | 10 file |

---

# 11. Tìm kiếm và chỉ mục dữ liệu

## 11.1. Tìm kiếm theo metadata
Cho phép tìm theo:
- số công văn
- ngày gửi
- loại công văn
- đơn vị gửi
- đơn vị nhận
- mức độ mật
- mức độ khẩn
- trạng thái

## 11.2. Tìm kiếm theo nội dung
Cho phép nhập từ khóa tự nhiên để tìm trong:
- nội dung OCR
- nội dung tóm tắt
- nội dung chính

## 11.3. Gợi ý kỹ thuật
- Giai đoạn đầu: PostgreSQL full-text search
- Giai đoạn sau: Elasticsearch/OpenSearch

---

# 12. Bảo mật và kiểm soát hệ thống

## 12.1. Xác thực
- Đăng nhập bằng tài khoản hệ thống
- Mật khẩu băm bằng thuật toán an toàn (BCrypt hoặc Argon2)
- Sử dụng JWT với access token (thời hạn ngắn, ví dụ 30 phút) + refresh token (thời hạn dài hơn)
- Refresh token lưu trong HttpOnly cookie để chống XSS
- API Gateway xác minh token ngoài biên; microservice kiểm tra chữ ký/audience của token nội bộ hoặc dùng token exchange.
- Kết nối service-to-service dùng mTLS hoặc service credential ngắn hạn; message broker phân quyền publish/consume theo topic/queue.

## 12.2. Phân quyền
- **Role-based Access Control (RBAC):** Theo đủ sáu vai trò trong `congvan_workflows.md`: Quản trị, VTDV, LD, VTPB, TP và CV
- **Resource-based Access Control:** Kiểm tra quyền trên từng công văn cụ thể
- **Department Scoping:** Văn thư phòng A không xem được sổ phòng B
- **Confidentiality Enforcement:** Kiểm tra `confidentiality_level` trước khi trả dữ liệu

### Ma trận quyền chi tiết

| Vai trò | Quy tắc truy cập công văn |
|---|---|
| Quản trị | Xem tất cả (bao gồm audit log) |
| Văn thư đơn vị | Xem tất cả công văn của đơn vị mình |
| Lãnh đạo đơn vị | Xem tất cả công văn của đơn vị mình |
| Văn thư phòng/ban | Chỉ xem công văn của phòng/ban mình |
| Trưởng phòng | Chỉ xem công văn được chuyển đến phòng/ban mình |
| Chuyên viên | Chỉ xem công văn đến được phân công trực tiếp hoặc công văn đi do mình soạn |

## 12.3. Bảo vệ file
- File công văn không lưu public URL tùy tiện
- Chỉ người có quyền mới tải được (kiểm tra JWT + quyền trước khi trả file)
- File mật cần chính sách truy cập riêng
- Đường dẫn file dùng UUID hoặc hash, không dùng tên gốc để tránh enumeration attack

### Mã hóa file mật (Encryption at Rest)

Công văn có mức độ mật (`TỐI MẬT`, `TUYỆT MẬT`) cần được bảo vệ ở tầng lưu trữ:

| Mức độ | Chính sách lưu trữ |
|---|---|
| Thường | Lưu file bình thường, kiểm soát quyền truy cập qua API |
| Mật | Mã hóa file bằng AES-256 trước khi ghi ra disk. Key quản lý tập trung |
| Tối mật / Tuyệt mật | Mã hóa AES-256 + tách thư mục riêng + audit log chi tiết mỗi lần truy cập |

**Ghi chú:**
- Trong bản demo/thử nghiệm, có thể mô phỏng mã hóa bằng cách sử dụng thư viện mã hóa có sẵn (ví dụ: `cryptography` trong Python, `javax.crypto` trong Java).
- Key mã hóa nên được lưu riêng biệt với file dữ liệu (không đặt cùng thư mục).
- Bảng `document_files` bổ sung cột `is_encrypted` (boolean) để biết file nào đã được mã hóa.

## 12.4. Nhật ký hệ thống
- Ghi log hành động quan trọng (tạo, sửa, xóa, duyệt, ký, tải file)
- Ghi `ip_address` của người thực hiện
- Hữu ích cho kiểm tra và bảo vệ đề tài
- Log không được xóa, chỉ append-only

## 12.5. Chống tấn công cơ bản
- **CSRF:** Sử dụng CSRF token cho các thao tác ghi (POST, PATCH, DELETE)
- **XSS:** Escape output, Content-Security-Policy header
- **SQL Injection:** Sử dụng parameterized queries / ORM
- **Rate Limiting:** Giới hạn số request/phút cho API login và OCR

---

# 13. Phương án triển khai thử nghiệm

## 13.1. Công nghệ gợi ý
Vì đề tài là hệ thống Web thử nghiệm theo microservices, nhóm có thể dùng cùng một stack lập trình nhưng phải đóng gói và triển khai từng service độc lập:

### Frontend
- ReactJS

### Backend
- API Gateway và các service: Node.js/NestJS hoặc stack tương đương
- Mỗi service có project/package, cấu hình, health check và Dockerfile riêng
- RabbitMQ cho domain event và tác vụ bất đồng bộ

### Database
- Một PostgreSQL cluster cho bản demo
- Database/schema và tài khoản kết nối tách theo service; không ghi chéo bảng
- Production có thể tách thành PostgreSQL instance độc lập theo nhu cầu tải và bảo mật

### OCR
- Tesseract OCR
- EasyOCR hoặc PaddleOCR để so sánh/chạy thử

### Chữ ký số
- Thư viện ký PDF hoặc mô phỏng PKI để trình diễn quy trình ký/xác minh

### File storage
- MinIO tương thích S3 trong bản demo hoặc S3-compatible object storage
- File được truy cập bằng object key/presigned URL; không chia sẻ đường dẫn filesystem giữa các service

---

## 13.2. Đề xuất môi trường triển khai demo

### Mô tả
- Frontend và API Gateway là hai container riêng.
- Identity, Document Registry, Workflow, OCR, Signature, Search và Notification/Audit là các container/service độc lập.
- RabbitMQ truyền event; từng consumer xử lý idempotent.
- PostgreSQL có database/schema riêng theo service; có thể cùng nằm trên một máy ở bản demo.
- MinIO lưu file gốc, file OCR, file đã ký và bản phát hành cuối.
- Docker Compose dùng cho demo; production có thể chuyển sang Kubernetes mà không đổi workflow.

### Deployment Diagram

```mermaid
graph TD
    subgraph "Client"
        BR["Trình duyệt Web\n(Chrome / Firefox)"]
    end

    subgraph "Edge Containers"
        FE["Frontend React\nPort 3000"]
        GW["API Gateway\nPort 8080"]
    end

    subgraph "Business Service Containers"
        IAM["Identity Service"]
        DOC["Document Registry Service"]
        WF["Workflow Service"]
        OCR_SVC["OCR Service"]
        SIG_SVC["Signature Service"]
        SEARCH["Search Service"]
        NOTI["Notification & Audit Service"]
    end

    subgraph "Infrastructure Containers"
        MQ["RabbitMQ"]
        PG[("PostgreSQL Cluster\nDB/Schema per service")]
        MINIO["MinIO Object Storage"]
    end

    BR -->|"HTTPS"| FE
    FE -->|"REST/HTTPS"| GW
    GW --> IAM
    GW --> DOC
    GW --> WF
    GW --> SEARCH
    DOC <--> WF
    DOC --> MQ
    WF --> MQ
    MQ --> OCR_SVC
    MQ --> SIG_SVC
    MQ --> SEARCH
    MQ --> NOTI
    OCR_SVC --> MQ
    SIG_SVC --> MQ
    IAM --> PG
    DOC --> PG
    WF --> PG
    OCR_SVC --> PG
    SIG_SVC --> PG
    SEARCH --> PG
    NOTI --> PG
    DOC --> MINIO
    OCR_SVC --> MINIO
    SIG_SVC --> MINIO
```

> **Ghi chú:** Việc các container cùng chạy trên một máy demo không biến hệ thống thành monolith. Ranh giới microservice vẫn được giữ bằng tiến trình/container, API, database/schema ownership và message contract độc lập. Khi triển khai thực tế, có thể phân bố container sang nhiều node mà không đổi nghiệp vụ.

---

# 14. Hướng chia việc cho nhóm

Dựa trên 8 thành viên, có thể chia như sau:

## Nhóm 1: Platform + Identity
- API Gateway, xác thực JWT và RBAC
- Identity & Access Service
- Docker Compose, RabbitMQ, PostgreSQL/MinIO và quan sát health check

## Nhóm 2: Document Registry
- Danh mục, công văn đến/đi, phiên bản và sổ công văn
- File metadata và tích hợp MinIO
- Outbox event cho OCR/workflow/phát hành

## Nhóm 3: Workflow + Integration Services
- Workflow & Approval Service theo đúng `congvan_workflows.md`
- OCR Service và Digital Signature Service
- Saga, outbox/inbox, idempotency và message contract

## Nhóm 4: Frontend + Read Services
- Form nhập liệu
- Danh sách và chi tiết công văn
- Màn hình OCR
- Màn hình ký số
- Search Service, Notification & Audit Service và kịch bản demo

---

# 15. Kịch bản demo khi bảo vệ

Một kịch bản demo tốt nên đi theo đúng luồng nghiệp vụ:

## Kịch bản 1: Công văn đến
1. VTDV tiếp nhận, kiểm tra mức mật
2. Với văn bản thường: upload, OCR và đối soát metadata
3. VTDV ghi sổ cấp 1 và chuyển đúng phòng ban
4. VTPB ghi sổ cấp 2 và chuyển Trưởng phòng
5. Trưởng phòng phân công Chuyên viên kèm hạn xử lý
6. Chuyên viên gửi kết quả; Trưởng phòng duyệt/trả lại hoặc trình Lãnh đạo
7. Lãnh đạo duyệt/trả lại khi được trình; hệ thống lưu lịch sử đầy đủ

## Kịch bản 2: Công văn đi
1. Chuyên viên tạo dự thảo và trình Trưởng phòng
2. Trưởng phòng duyệt/trả lại; nếu duyệt thì trình Lãnh đạo
3. Lãnh đạo chọn tự ký, ủy quyền TP hoặc phát hành giấy
4. Đúng người được giao ký/xử lý bản giấy
5. VTDV kiểm tra, cấp số, ghi sổ cấp 1, đóng dấu và phát hành
6. VTDV gửi, lưu trữ; người dùng tra cứu bằng số công văn hoặc nội dung

## Kịch bản 3: Tìm kiếm
1. Tìm theo số công văn
2. Tìm theo từ khóa nội dung
3. Lọc theo loại công văn, ngày, phòng ban

## Kịch bản 4: Chứng minh kiến trúc microservices
1. Hiển thị các container độc lập bằng `docker compose ps` và health endpoint của Gateway, Identity, Document, Workflow, OCR, Signature, Search và Notification/Audit.
2. Tạo yêu cầu OCR/ký số, chỉ ra `correlation_id`, message trên RabbitMQ và trạng thái `PROCESSING` thay vì chặn request HTTP.
3. Dừng OCR Service để chứng minh hồ sơ/workflow không mất; message được retry hoặc nằm trong queue.
4. Khởi động lại OCR Service, consumer xử lý idempotent và kết quả tiếp tục cập nhật qua event.

---

# 16. Điểm mạnh học thuật và thực tiễn của kiến trúc này

## 16.1. Về học thuật
- Kết hợp 2 công nghệ cốt lõi: OCR và chữ ký số
- Có workflow quản lý tài liệu thực
- Có mô hình dữ liệu rõ ràng
- Có khả năng đánh giá hiệu quả so với quy trình thủ công

## 16.2. Về thực tiễn
- Phù hợp nghiệp vụ văn thư
- Có thể dùng để số hóa quy trình công văn
- Dễ phát triển thành hệ thống thật sau đề tài

---

# 17. Những điểm cần lưu ý khi bảo vệ

1. Không nên nói OCR chính xác tuyệt đối.
   - Nên nói: hệ thống hỗ trợ bóc tách bán tự động, có bước xác nhận lại.

2. Không nên nói hệ thống thay thế toàn bộ quy trình pháp lý thực tế.
   - Nên nói: đây là hệ thống thử nghiệm phục vụ nghiên cứu và minh họa mô hình tích hợp.

3. Nên nhấn mạnh:
   - bài toán thực tế
   - khoảng trống nghiên cứu
   - luồng xử lý công văn đến và đi
   - kiến trúc microservices với quyền sở hữu dữ liệu theo service
   - API Gateway, message broker, outbox/idempotency và tính nhất quán cuối
   - vai trò của chữ ký số
   - khả năng mở rộng AI về sau

4. Cần nói đúng mức độ đã triển khai:
   - Nếu mới có frontend mô phỏng và thiết kế container/API/database thì dùng cụm “thiết kế kiến trúc microservices mục tiêu”.
   - Chỉ dùng cụm “đã triển khai microservices” khi có thể chứng minh các service chạy độc lập, có API/health check, ranh giới dữ liệu và giao tiếp REST/event thực tế.

---

# 18. Kết luận

Kiến trúc được đề xuất trong tài liệu này nhằm giải quyết đồng thời ba yêu cầu lớn của đề tài:

1. **Quản lý công văn đi và đến theo đúng hướng nghiệp vụ**
2. **Tăng mức tự động hóa nhờ OCR**
3. **Bảo đảm xác thực và toàn vẹn tài liệu điện tử nhờ chữ ký số**

Cách tổ chức hệ thống theo microservices giúp:
- ranh giới trách nhiệm và quyền sở hữu dữ liệu rõ ràng
- OCR/ký số có thể mở rộng hoặc phục hồi độc lập
- lỗi ở service tích hợp không làm mất workflow nhờ message broker, retry và idempotency
- hệ thống có thể triển khai từ Docker Compose lên nhiều node mà không đổi nghiệp vụ

Tài liệu này có thể được dùng như:
- bản định hướng kỹ thuật cho nhóm
- bản giải thích kiến trúc trong báo cáo
- cơ sở để vẽ tiếp UML, ERD và slide bảo vệ
- tài liệu tham chiếu khi code backend, frontend và cơ sở dữ liệu

---

# 19. Phụ lục: sơ đồ rút gọn để thuyết trình nhanh

## 19.1. Sơ đồ luồng giá trị hệ thống

```mermaid
flowchart LR
    A["Công văn giấy / scan / PDF"] --> B["OCR"]
    B --> C["Metadata + Nội dung"]
    C --> D["Quản lý công văn"]
    D --> E["Workflow xử lý"]
    E --> F["Tìm kiếm / Lưu trữ / Báo cáo"]

    G["Công văn điện tử"] --> H["Ký số / Xác minh"]
    H --> D
```

## 19.2. Sơ đồ microservice cốt lõi

```mermaid
graph LR
    FE[Frontend] --> GW[API Gateway]
    GW --> IAM[Identity Service]
    GW --> DOC[Document Registry Service]
    GW --> WF[Workflow Service]
    GW --> SEARCH[Search Service]
    DOC <--> WF
    DOC --> MQ[Message Broker]
    WF --> MQ
    MQ --> OCR[OCR Service]
    MQ --> SIG[Signature Service]
    MQ --> SEARCH
    MQ --> AUDIT[Notification & Audit Service]
    OCR --> MQ
    SIG --> MQ
```
