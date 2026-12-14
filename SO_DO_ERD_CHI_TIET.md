# TÀI LIỆU THIẾT KẾ CƠ SỞ DỮ LIỆU & SƠ ĐỒ ERD TỔNG QUÁT
## Hệ thống thông tin hỗ trợ quản lý công văn đi và đến tích hợp OCR và chữ ký số

---

### 1. DANH SÁCH CÁC TỆP SƠ ĐỒ ĐÃ XUẤT RA DỰ ÁN

Tất cả các tệp sơ đồ chất lượng cao đã được tạo sẵn tại thư mục gốc của dự án để bạn tải về, chèn vào Word, PowerPoint hoặc in ấn:

| Tên tệp | Định dạng | Mục đích sử dụng |
| :--- | :---: | :--- |
| **`so_do_erd_tong_quat.png`** | Hình ảnh PNG | Chèn trực tiếp vào Báo cáo NCKH / Đồ án / Word / Slide thuyết trình |
| **`so_do_erd_tong_quat.svg`** | Vector SVG | In ấn khổ lớn, phóng to vô hạn không vỡ nét |
| **`so_do_erd_tong_quat.html`** | Trang Web HTML | Nhấp đúp mở bằng trình duyệt (Chrome, Edge, Cốc Cốc) để xem tương tác, chuyển tab và tải ảnh |
| **`so_do_erd_van_ban_va_so.png`** | Hình ảnh PNG | Sơ đồ phân hệ chuyên sâu: Quản lý Văn bản, Hồ sơ công việc & Sổ công văn |
| **`so_do_erd_ocr_va_chu_ky_so.png`** | Hình ảnh PNG | Sơ đồ phân hệ chuyên sâu: Nhận dạng OCR & Ký số PAdES / PKI X.509 |

---

### 2. SƠ ĐỒ ERD TỔNG QUÁT TOÀN HỆ THỐNG (MERMAID)

```mermaid
erDiagram
    ORGANIZATIONS {
        uuid id PK
        varchar code UK
        varchar name
        varchar phone
        varchar email
    }

    DEPARTMENTS {
        uuid id PK
        varchar code UK
        varchar name
        uuid parent_department_id FK
        uuid manager_user_id FK
        boolean is_active
    }

    USERS {
        uuid id PK
        varchar username UK
        varchar password_hash
        varchar full_name
        varchar email UK
        uuid department_id FK
        boolean is_active
        boolean must_change_password
    }

    ROLES {
        uuid id PK
        varchar code UK
        varchar name
        varchar description
    }

    USER_ROLES {
        uuid user_id PK,FK
        uuid role_id PK,FK
        timestamptz granted_at
    }

    ROLE_PERMISSIONS {
        varchar role_code PK
        varchar permission PK
        boolean enabled
    }

    USER_SIGNATURES {
        uuid id PK
        uuid user_id FK
        varchar name
        text image_data
        varchar source
        boolean is_default
    }

    DOCUMENT_TYPES {
        uuid id PK
        varchar code UK
        varchar name
    }

    CONFIDENTIALITY_LEVELS {
        uuid id PK
        varchar code UK
        varchar name
        smallint rank
        boolean allows_ocr
    }

    PRIORITY_LEVELS {
        uuid id PK
        varchar code UK
        varchar name
        smallint rank
    }

    DOCUMENT_BOOKS {
        uuid id PK
        varchar name
        smallint level
        uuid department_id FK
        integer year
    }

    DOCUMENT_BOOK_COUNTERS {
        uuid id PK
        uuid document_book_id FK
        integer year
        integer next_number
        varchar counter_key
    }

    DOCUMENT_BOOK_ENTRIES {
        uuid id PK
        uuid document_id FK
        uuid document_book_id FK
        integer entry_year
        integer entry_number
        varchar entry_status
        date entry_date
    }

    DOCUMENTS {
        uuid id PK
        varchar code_number
        varchar title_summary
        varchar document_direction
        varchar issue_mode
        varchar current_status
        uuid sender_org_id FK
        uuid document_type_id FK
        uuid confidentiality_level_id FK
        uuid priority_level_id FK
        uuid current_department_id FK
        uuid current_assignee_user_id FK
        uuid approved_version_id FK
        uuid issued_file_id FK
        boolean is_addressee_only
        uuid addressee_user_id FK
        varchar processing_method
        text content_text
        text content_text_raw
        varchar pades_status
    }

    DOCUMENT_VERSIONS {
        uuid id PK
        uuid document_id FK
        integer version_number
        text content_snapshot
        char checksum_sha256
        varchar version_status
    }

    DOCUMENT_FILES {
        uuid id PK
        uuid document_id FK
        uuid version_id FK
        varchar file_name
        varchar file_role
        bigint file_size
        char checksum_sha256
        varchar scan_status
        varchar malware_status
        integer version_no
    }

    DOCUMENT_RECIPIENTS {
        uuid id PK
        uuid document_id FK
        varchar recipient_name
        uuid recipient_org_id FK
        uuid recipient_department_id FK
        uuid recipient_user_id FK
        varchar channel
        varchar delivery_status
        timestamptz sent_at
    }

    DOCUMENT_RELATIONS {
        uuid id PK
        uuid from_doc_id FK
        uuid to_doc_id FK
        varchar relation
        text note
    }

    DOCUMENT_WORKFLOW_HISTORY {
        bigint id PK
        uuid document_id FK
        integer step_order
        varchar status
        varchar actor
        varchar timestamp_text
        text note
    }

    DOCUMENT_DEPARTMENTS {
        uuid id PK
        uuid document_id FK
        varchar dept_name
        varchar vai_tro
        text note
    }

    DOCUMENT_TRANSFERS {
        uuid id PK
        uuid document_id FK
        varchar tu_phong
        varchar den_phong
        text ly_do
        varchar nguoi_chuyen
    }

    DOCUMENT_HANDOVERS {
        uuid id PK
        uuid document_id FK
        uuid from_user_id FK
        uuid to_user_id FK
        varchar status
        timestamptz handed_at
        timestamptz received_at
    }

    APPROVALS {
        uuid id PK
        uuid document_id FK
        uuid document_version_id FK
        uuid approver_user_id FK
        varchar approval_level
        varchar decision
        text note
    }

    ASSIGNMENTS {
        uuid id PK
        uuid document_id FK
        uuid assigned_by_user_id FK
        uuid assigned_to_department_id FK
        uuid assigned_to_user_id FK
        date due_date
        varchar assignment_status
    }

    SIGNING_DELEGATIONS {
        uuid id PK
        varchar authorization_ref UK
        uuid document_id FK
        uuid document_version_id FK
        uuid delegated_by_user_id FK
        uuid delegated_to_user_id FK
        uuid drafting_department_id FK
        varchar status
    }

    WORK_FILES {
        uuid id PK
        varchar file_code
        varchar title
        varchar dept_name
        uuid owner_user_id FK
        varchar retention
        varchar status
        date opened_at
        date closed_at
    }

    WORK_FILE_DOCUMENTS {
        uuid work_file_id PK,FK
        uuid document_id PK,FK
        timestamptz added_at
        uuid added_by FK
    }

    OCR_JOBS {
        uuid id PK
        uuid document_id FK
        uuid file_id FK
        varchar engine_name
        varchar status
        uuid retry_of_job_id FK
        numeric confidence
    }

    OCR_RESULTS {
        uuid id PK
        uuid ocr_job_id UK,FK
        text raw_text
        numeric confidence_score
        boolean is_accepted
        uuid reviewed_by FK
    }

    OCR_EXTRACTED_FIELDS {
        uuid id PK
        uuid ocr_result_id FK
        varchar field_name
        text field_value
        numeric confidence_score
    }

    CERTIFICATES {
        uuid id PK
        uuid user_id FK
        varchar certificate_serial UK
        varchar issuer_name
        varchar subject_name
        timestamptz valid_from
        timestamptz valid_to
        boolean is_revoked
        varchar trust_level
    }

    CERTIFICATE_EVENTS {
        uuid id PK
        uuid certificate_id FK
        varchar event_type
        uuid actor_user_id FK
        timestamptz created_at
    }

    DIGITAL_SIGNATURES {
        uuid id PK
        uuid document_id FK
        uuid document_version_id FK
        uuid source_file_id FK
        uuid signed_file_id FK
        uuid signer_user_id FK
        uuid certificate_id FK
        varchar signature_algorithm
        char source_file_hash_sha256
        varchar signature_status
    }

    SIGNATURE_VERIFICATIONS {
        uuid id PK
        uuid signature_id FK
        uuid verified_by FK
        varchar verification_result
        text verification_note
    }

    AUDIT_LOGS {
        bigint id PK
        uuid user_id FK
        varchar entity_type
        varchar entity_id
        varchar action
        text prev_hash
        text entry_hash
        timestamptz created_at
    }

    NOTIFICATIONS {
        uuid id PK
        uuid recipient_user_id FK
        varchar recipient_dept
        varchar notification_type
        varchar title
        varchar priority
        boolean is_read
    }

    DEPARTMENTS ||--o{ USERS : "thuoc_ve"
    DEPARTMENTS ||--o{ DEPARTMENTS : "phong_truc_thuoc"
    USERS ||--o{ USER_ROLES : "so_huu"
    ROLES ||--o{ USER_ROLES : "gan_cho"
    USERS ||--o{ USER_SIGNATURES : "mau_net_ky"

    ORGANIZATIONS ||--o{ DOCUMENTS : "co_quan_gui"
    DEPARTMENTS ||--o{ DOCUMENTS : "phong_thu_ly"
    USERS ||--o{ DOCUMENTS : "nguoi_thu_ly"
    DOCUMENT_TYPES ||--o{ DOCUMENTS : "phan_loai"
    CONFIDENTIALITY_LEVELS ||--o{ DOCUMENTS : "do_mat"
    PRIORITY_LEVELS ||--o{ DOCUMENTS : "do_khan"

    DOCUMENTS ||--o{ DOCUMENT_VERSIONS : "cac_ban_du_thao"
    DOCUMENTS ||--o{ DOCUMENT_FILES : "dinh_kem_file"
    DOCUMENT_VERSIONS ||--o{ DOCUMENT_FILES : "file_theo_version"
    DOCUMENTS ||--o{ DOCUMENT_RECIPIENTS : "danh_sach_nhan"
    DOCUMENTS ||--o{ DOCUMENT_RELATIONS : "lien_ket_van_ban"

    DOCUMENT_BOOKS ||--o{ DOCUMENT_BOOK_ENTRIES : "ghi_vao_so"
    DOCUMENTS ||--o{ DOCUMENT_BOOK_ENTRIES : "so_hieu_so"
    DEPARTMENTS ||--o{ DOCUMENT_BOOKS : "so_cap_2_phong"
    DOCUMENT_BOOKS ||--|| DOCUMENT_BOOK_COUNTERS : "bo_dem_nhay_so"

    DOCUMENTS ||--o{ DOCUMENT_WORKFLOW_HISTORY : "lich_su_luong"
    DOCUMENTS ||--o{ DOCUMENT_DEPARTMENTS : "phong_chu_tri_phoi_hop"
    DOCUMENTS ||--o{ DOCUMENT_TRANSFERS : "lich_su_chuyen_phong"
    DOCUMENTS ||--o{ DOCUMENT_HANDOVERS : "chuoi_ban_giao_vat_ly"
    DOCUMENTS ||--o{ APPROVALS : "phe_duyet"
    DOCUMENT_VERSIONS ||--o{ APPROVALS : "duyet_theo_version"
    DOCUMENTS ||--o{ ASSIGNMENTS : "phan_cong_giao_viec"
    DOCUMENTS ||--o{ SIGNING_DELEGATIONS : "uy_quyen_ky"

    WORK_FILES ||--o{ WORK_FILE_DOCUMENTS : "ho_so_gom"
    DOCUMENTS ||--o{ WORK_FILE_DOCUMENTS : "thuoc_ho_so"
    USERS ||--o{ WORK_FILES : "can_bo_lap_ho_so"

    DOCUMENTS ||--o{ OCR_JOBS : "yeu_cau_ocr"
    DOCUMENT_FILES ||--o{ OCR_JOBS : "file_quet"
    OCR_JOBS ||--|| OCR_RESULTS : "ket_qua_ocr"
    OCR_RESULTS ||--o{ OCR_EXTRACTED_FIELDS : "truong_boc_tach"

    USERS ||--o{ CERTIFICATES : "so_huu_chung_thu"
    CERTIFICATES ||--o{ CERTIFICATE_EVENTS : "vong_doi_chung_thu"
    DOCUMENTS ||--o{ DIGITAL_SIGNATURES : "ky_so"
    CERTIFICATES ||--o{ DIGITAL_SIGNATURES : "chung_thu_ky"
    DIGITAL_SIGNATURES ||--o{ SIGNATURE_VERIFICATIONS : "xac_minh_ky"

    USERS ||--o{ AUDIT_LOGS : "nguoi_thao_tac"
    USERS ||--o{ NOTIFICATIONS : "nhan_thong_bao"
```

---

### 3. TÓM TẮT CÁC ĐẶC TÍNH NGHIỆP VỤ NỔI BẬT

1. **Sổ công văn 2 cấp (Two-Level Books)**:
   - Sổ cấp 1 (Văn thư đơn vị dùng chung toàn cơ quan).
   - Sổ cấp 2 (Văn thư phòng ban dùng riêng cho từng phòng).
   - Cấp số tự động qua `document_book_counters` có khóa giao dịch chống trùng số.

2. **Cơ chế Phối hợp phòng ban (1 Chủ trì - Nhiều Phối hợp)**:
   - Bảng `document_departments` có chỉ mục ràng buộc duy nhất 1 phòng mang vai trò `CHU_TRI`.
   - Lịch sử chuyển phòng được bảo lưu tại `document_transfers`.

3. **Bàn giao vật lý văn bản Mật & Đích danh (`document_handovers`)**:
   - Theo dõi từng chặng: Bưu tá $\rightarrow$ Văn thư đơn vị $\rightarrow$ Văn thư phòng $\rightarrow$ Người nhận.
   - Ghi nhận trạng thái niêm phong phong bì (`seal_status`) và xác nhận nhận văn bản.

4. **Chữ ký số PAdES & Ủy quyền ký số (`signing_delegations`)**:
   - Lãnh đạo ủy quyền đích danh cho Trưởng phòng ký trong phạm vi 1 văn bản cụ thể.
   - Trạng thái ủy quyền tự động chuyển `CONSUMED` ngay sau khi ký xong.

5. **Phân tách dữ liệu OCR (Raw Text vs. Edited Text)**:
   - Giữ nguyên `content_text_raw` phục vụ đo lường tỷ lệ lỗi ký tự (CER).
   - Bản đối soát lưu tại `content_text`.

6. **Nhật ký kiểm toán chuỗi băm chống sửa lén (Audit Hash Chain)**:
   - Từng bản ghi log mang `prev_hash` và `entry_hash` (SHA-256) được tính tự động ở Trigger PostgreSQL.
   - Ngăn chặn triệt để hành vi can thiệp trái phép vào database.
