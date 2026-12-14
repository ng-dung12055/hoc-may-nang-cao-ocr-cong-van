-- ===========================================================================
-- HỆ THỐNG QUẢN LÝ CÔNG VĂN ĐI/ĐẾN TÍCH HỢP OCR VÀ CHỮ KÝ SỐ
-- Lược đồ PostgreSQL đầy đủ — tệp khởi tạo duy nhất.
--
-- Bám theo thiết kế mục 7 của architecture_congvan_full_defense.md.
-- Chạy tự động khi container PostgreSQL khởi tạo lần đầu (docker-entrypoint-initdb.d),
-- hoặc chạy tay:  psql -U qlcv_user -d qlcv_ocr_cks -f 01_schema.sql
--
-- Các phần bên dưới phải giữ nguyên thứ tự: phần sau tham chiếu bảng của phần trước.
-- ===========================================================================

-- Mọi đối tượng nằm trong schema riêng `qlcv`, không đụng schema public.
SET search_path TO qlcv, public;

-- ===========================================================================
-- PHẦN 1 — LƯỢC ĐỒ NGHIỆP VỤ CỐT LÕI
-- Người dùng/tổ chức, danh mục, công văn, workflow, OCR, chữ ký số, thông báo, audit log, outbox.
-- ===========================================================================

-- PostgreSQL 13+ có sẵn gen_random_uuid() trong lõi (pgcrypto không bắt buộc)
-- Giữ uuid-ossp để tương thích ngược nếu triển khai trên bản cũ hơn.
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;

CREATE SCHEMA IF NOT EXISTS qlcv;

COMMENT ON SCHEMA qlcv IS 'Schema for document management, OCR, and digital signature modules.';

-- =============================================================================
-- NHÓM 1: NGƯỜI DÙNG VÀ TỔ CHỨC
-- =============================================================================

CREATE TABLE organizations (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code            varchar(50)  NOT NULL UNIQUE,
    name            varchar(255) NOT NULL,
    address         varchar(500),
    contact_person  varchar(150),
    phone           varchar(30),
    email           varchar(150),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE organizations IS 'Đơn vị/cơ quan/tổ chức bên ngoài gửi hoặc nhận công văn.';

CREATE TABLE departments (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code                  varchar(50)  NOT NULL UNIQUE,
    name                  varchar(255) NOT NULL,
    parent_department_id  uuid REFERENCES departments (id),
    manager_user_id       uuid, -- FK bổ sung sau khi tạo bảng users (tham chiếu vòng)
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE departments IS 'Phòng/ban trong đơn vị.';

CREATE TABLE users (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username       varchar(100) NOT NULL UNIQUE,
    password_hash  varchar(255) NOT NULL,
    full_name      varchar(150) NOT NULL,
    email          varchar(150) UNIQUE,
    phone          varchar(30),
    department_id  uuid REFERENCES departments (id),
    is_active      boolean NOT NULL DEFAULT true,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN users.password_hash IS 'Chỉ lưu bcrypt/argon2 hash, tuyệt đối không lưu mật khẩu thô.';

ALTER TABLE departments
    ADD CONSTRAINT fk_departments_manager FOREIGN KEY (manager_user_id) REFERENCES users (id);

CREATE TABLE roles (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code        varchar(50)  NOT NULL UNIQUE, -- ADMIN / VTDV / VTPB / TP / LD / CV
    name        varchar(150) NOT NULL,
    description varchar(500)
);

CREATE TABLE user_roles (
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role_id     uuid NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
    granted_at  timestamptz NOT NULL DEFAULT now(),
    granted_by  uuid REFERENCES users (id),
    PRIMARY KEY (user_id, role_id)
);

-- =============================================================================
-- NHÓM 2: DANH MỤC
-- =============================================================================

CREATE TABLE document_types (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code        varchar(50)  NOT NULL UNIQUE,
    name        varchar(150) NOT NULL,
    description varchar(500)
);

CREATE TABLE confidentiality_levels (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code        varchar(30)  NOT NULL UNIQUE, -- THUONG / MAT / TOI_MAT / TUYET_MAT
    name        varchar(100) NOT NULL,
    rank        smallint     NOT NULL, -- thứ tự tăng dần theo độ mật
    allows_ocr  boolean      NOT NULL DEFAULT true -- văn bản mật giấy: không OCR nội dung
);

CREATE TABLE priority_levels (
    id    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code  varchar(30)  NOT NULL UNIQUE, -- THUONG / QUAN_TRONG / KHAN / THUONG_KHAN
    name  varchar(100) NOT NULL,
    rank  smallint     NOT NULL
);

CREATE TABLE document_books (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name           varchar(255) NOT NULL,
    level          smallint     NOT NULL CHECK (level IN (1, 2)), -- 1: văn thư đơn vị, 2: phòng/ban
    department_id  uuid REFERENCES departments (id), -- null với sổ cấp 1 của đơn vị
    year           integer      NOT NULL,
    description    varchar(500),
    UNIQUE (name, year)
);
COMMENT ON TABLE document_books IS 'Sổ công văn cấp 1 (văn thư đơn vị) và cấp 2 (phòng/ban). Hai sổ không thay thế nhau.';

CREATE TABLE document_book_counters (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_book_id  uuid    NOT NULL REFERENCES document_books (id) ON DELETE CASCADE,
    year              integer NOT NULL,
    next_number       integer NOT NULL DEFAULT 1,
    updated_at        timestamptz NOT NULL DEFAULT now(),
    UNIQUE (document_book_id, year)
);
COMMENT ON TABLE document_book_counters IS 'Bộ đếm cấp số. Khi cấp số backend phải khóa dòng bằng SELECT ... FOR UPDATE để tránh trùng số.';

-- =============================================================================
-- NHÓM 3: CÔNG VĂN
-- =============================================================================

CREATE TABLE documents (
    id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code_number                 varchar(100),
    title_summary               varchar(1000) NOT NULL,
    content_text                text,
    document_direction          varchar(10)  NOT NULL CHECK (document_direction IN ('INBOUND', 'OUTBOUND')),
    issue_mode                  varchar(15)  CHECK (issue_mode IN ('PAPER', 'ELECTRONIC')), -- nullable đến khi Lãnh đạo duyệt công văn đi
    sender_org_id               uuid REFERENCES organizations (id),
    sender_user_id              uuid REFERENCES users (id),
    issue_date                  date,
    received_date               date,
    due_date                    date,
    document_type_id            uuid REFERENCES document_types (id),
    confidentiality_level_id    uuid REFERENCES confidentiality_levels (id),
    priority_level_id           uuid REFERENCES priority_levels (id),
    current_status              varchar(40) NOT NULL,
    current_department_id       uuid REFERENCES departments (id),
    current_assignee_user_id    uuid REFERENCES users (id),
    active_workflow_instance_id uuid, -- UUID tham chiếu Workflow Service, không FK xuyên service
    accepted_ocr_result_id      uuid, -- UUID tham chiếu OCR Service, chỉ set khi người dùng xác nhận
    approved_version_id         uuid, -- FK bổ sung sau khi tạo document_versions (tham chiếu vòng)
    assigned_signer_role        varchar(5) CHECK (assigned_signer_role IN ('LD', 'TP')),
    assigned_signer_user_id     uuid REFERENCES users (id),
    signing_authority           varchar(15) CHECK (signing_authority IN ('DIRECT', 'DELEGATED')),
    issued_file_id              uuid, -- FK bổ sung sau khi tạo document_files (tham chiếu vòng)
    is_deleted                  boolean NOT NULL DEFAULT false,
    deleted_at                  timestamptz,
    deleted_by                  uuid REFERENCES users (id),
    created_by                  uuid REFERENCES users (id),
    created_at                  timestamptz NOT NULL DEFAULT now(),
    updated_at                  timestamptz NOT NULL DEFAULT now(),
    -- Hàng đợi ký phải có đủ đồng thời role và user; thiếu một trong hai thì không ai được ký
    CONSTRAINT chk_signer_pair CHECK (
        (assigned_signer_role IS NULL AND assigned_signer_user_id IS NULL)
        OR (assigned_signer_role IS NOT NULL AND assigned_signer_user_id IS NOT NULL)
    )
);
COMMENT ON TABLE documents IS 'Bảng trung tâm. current_status là projection; nguồn trạng thái có thẩm quyền là workflow_instances.current_status.';
CREATE INDEX idx_documents_direction_status ON documents (document_direction, current_status) WHERE NOT is_deleted;
CREATE INDEX idx_documents_department ON documents (current_department_id) WHERE NOT is_deleted;
CREATE INDEX idx_documents_assignee ON documents (current_assignee_user_id) WHERE NOT is_deleted;

CREATE TABLE document_versions (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id       uuid    NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    version_number    integer NOT NULL,
    content_snapshot  text    NOT NULL,
    checksum_sha256   char(64),
    version_status    varchar(15) NOT NULL DEFAULT 'WORKING'
                      CHECK (version_status IN ('WORKING', 'SUBMITTED', 'APPROVED', 'SUPERSEDED')),
    change_note       varchar(1000),
    is_deleted        boolean NOT NULL DEFAULT false,
    deleted_at        timestamptz,
    deleted_by        uuid REFERENCES users (id),
    created_by        uuid REFERENCES users (id),
    created_at        timestamptz NOT NULL DEFAULT now(),
    UNIQUE (document_id, version_number)
);
COMMENT ON TABLE document_versions IS 'Immutable snapshot mỗi lần dự thảo bị trả lại và chỉnh sửa; không sửa version đã SUBMITTED/APPROVED.';

ALTER TABLE documents
    ADD CONSTRAINT fk_documents_approved_version FOREIGN KEY (approved_version_id) REFERENCES document_versions (id);

CREATE TABLE document_files (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id      uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    version_id       uuid REFERENCES document_versions (id),
    file_name        varchar(255) NOT NULL,
    mime_type        varchar(100) NOT NULL,
    file_path        varchar(1000) NOT NULL,
    file_size        bigint NOT NULL CHECK (file_size >= 0),
    checksum_sha256  char(64) NOT NULL,
    file_role        varchar(20) NOT NULL
                     CHECK (file_role IN ('ORIGINAL', 'SCAN', 'DRAFT_PDF', 'FINAL_PDF', 'SIGNED', 'ATTACHMENT')),
    is_encrypted     boolean NOT NULL DEFAULT false,
    is_deleted       boolean NOT NULL DEFAULT false,
    deleted_at       timestamptz,
    deleted_by       uuid REFERENCES users (id),
    uploaded_by      uuid REFERENCES users (id),
    uploaded_at      timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE document_files IS 'File phát hành cuối phải được trỏ bởi documents.issued_file_id; không suy luận bằng "file mới nhất".';
CREATE INDEX idx_document_files_document ON document_files (document_id) WHERE NOT is_deleted;

ALTER TABLE documents
    ADD CONSTRAINT fk_documents_issued_file FOREIGN KEY (issued_file_id) REFERENCES document_files (id);

CREATE TABLE document_recipients (
    id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id              uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    recipient_type           varchar(15) NOT NULL CHECK (recipient_type IN ('ORGANIZATION', 'DEPARTMENT', 'USER')),
    recipient_org_id         uuid REFERENCES organizations (id),
    recipient_department_id  uuid REFERENCES departments (id),
    recipient_user_id        uuid REFERENCES users (id),
    is_primary               boolean NOT NULL DEFAULT false,
    routing_order            integer,
    received_at              timestamptz,
    note                     varchar(500),
    -- Đúng một trong ba cột nơi nhận được phép khác NULL
    CONSTRAINT chk_recipient_exactly_one CHECK (
        (recipient_org_id IS NOT NULL)::int
        + (recipient_department_id IS NOT NULL)::int
        + (recipient_user_id IS NOT NULL)::int = 1
    )
);
CREATE UNIQUE INDEX uq_recipient_org  ON document_recipients (document_id, recipient_org_id)        WHERE recipient_org_id IS NOT NULL;
CREATE UNIQUE INDEX uq_recipient_dept ON document_recipients (document_id, recipient_department_id) WHERE recipient_department_id IS NOT NULL;
CREATE UNIQUE INDEX uq_recipient_user ON document_recipients (document_id, recipient_user_id)       WHERE recipient_user_id IS NOT NULL;

CREATE TABLE document_book_entries (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id       uuid    NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    document_book_id  uuid    NOT NULL REFERENCES document_books (id),
    entry_year        integer NOT NULL,
    entry_number      integer NOT NULL,
    entry_status      varchar(15) NOT NULL DEFAULT 'OFFICIAL' CHECK (entry_status IN ('OFFICIAL', 'CANCELLED')),
    entry_date        date    NOT NULL DEFAULT CURRENT_DATE,
    summary           varchar(1000),
    note              varchar(500),
    created_by        uuid REFERENCES users (id),
    created_at        timestamptz NOT NULL DEFAULT now(),
    UNIQUE (document_book_id, entry_year, entry_number)
);
COMMENT ON TABLE document_book_entries IS 'Ghi sổ cấp 1/cấp 2. Số OFFICIAL không tái sử dụng; hủy chỉ chuyển CANCELLED, không xóa.';

-- =============================================================================
-- NHÓM 4: XỬ LÝ LUỒNG
-- =============================================================================

CREATE TABLE workflow_instances (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id        uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    workflow_type      varchar(30) NOT NULL, -- INBOUND_PROCESSING / OUTBOUND_ISSUANCE
    current_status     varchar(40) NOT NULL,
    aggregate_version  integer NOT NULL DEFAULT 0, -- optimistic locking khi xử lý đồng thời
    started_by         uuid REFERENCES users (id),
    started_at         timestamptz NOT NULL DEFAULT now(),
    ended_at           timestamptz,
    status             varchar(15) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'COMPLETED', 'CANCELLED'))
);
COMMENT ON TABLE workflow_instances IS 'Nguồn trạng thái có thẩm quyền; workflow cũ được giữ lại để truy vết.';
CREATE INDEX idx_workflow_instances_document ON workflow_instances (document_id);

CREATE TABLE workflow_steps (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_instance_id  uuid    NOT NULL REFERENCES workflow_instances (id) ON DELETE CASCADE,
    step_order            integer NOT NULL,
    from_user_id          uuid REFERENCES users (id),
    to_user_id            uuid REFERENCES users (id),
    from_department_id    uuid REFERENCES departments (id),
    to_department_id      uuid REFERENCES departments (id),
    action_type           varchar(15) NOT NULL
                          CHECK (action_type IN ('FORWARD', 'APPROVE', 'REJECT', 'RETURN', 'ASSIGN', 'SIGN', 'ISSUE', 'ARCHIVE')),
    action_note           varchar(1000),
    action_time           timestamptz NOT NULL DEFAULT now(),
    result_status         varchar(15) NOT NULL DEFAULT 'PENDING' CHECK (result_status IN ('PENDING', 'COMPLETED', 'CANCELLED')),
    UNIQUE (workflow_instance_id, step_order)
);

CREATE TABLE approvals (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id          uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    workflow_step_id     uuid REFERENCES workflow_steps (id),
    document_version_id  uuid REFERENCES document_versions (id),
    approver_user_id     uuid NOT NULL REFERENCES users (id),
    approval_level       varchar(20) NOT NULL CHECK (approval_level IN ('DEPARTMENT_HEAD', 'UNIT_LEADER')),
    decision             varchar(15) NOT NULL CHECK (decision IN ('APPROVED', 'REJECTED', 'RETURNED')),
    note                 varchar(1000),
    approved_at          timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE approvals IS 'document_version_id cho biết chính xác version nào được duyệt/từ chối/trả lại.';

CREATE TABLE assignments (
    id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id                 uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    workflow_step_id            uuid REFERENCES workflow_steps (id),
    assigned_by_user_id         uuid NOT NULL REFERENCES users (id),
    assigned_to_department_id   uuid REFERENCES departments (id),
    assigned_to_user_id         uuid REFERENCES users (id),
    assigned_at                 timestamptz NOT NULL DEFAULT now(),
    due_date                    date,
    assignment_status           varchar(15) NOT NULL DEFAULT 'ACTIVE'
                                CHECK (assignment_status IN ('ACTIVE', 'COMPLETED', 'CANCELLED', 'REASSIGNED')),
    note                        varchar(1000),
    -- Tối thiểu một trong hai đích giao việc phải khác NULL
    CONSTRAINT chk_assignment_target CHECK (assigned_to_department_id IS NOT NULL OR assigned_to_user_id IS NOT NULL)
);
-- Tại một thời điểm chỉ có một assignment ACTIVE cho luồng xử lý chính của công văn
CREATE UNIQUE INDEX uq_assignment_active_per_document ON assignments (document_id) WHERE assignment_status = 'ACTIVE';

CREATE TABLE signing_delegations (
    id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    authorization_ref        varchar(50) NOT NULL UNIQUE,
    document_id              uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    document_version_id      uuid REFERENCES document_versions (id),
    delegated_by_user_id     uuid NOT NULL REFERENCES users (id),
    delegated_to_user_id     uuid NOT NULL REFERENCES users (id),
    drafting_department_id   uuid REFERENCES departments (id),
    scope                    varchar(20) NOT NULL DEFAULT 'SINGLE_DOCUMENT' CHECK (scope = 'SINGLE_DOCUMENT'),
    status                   varchar(15) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CONSUMED', 'REVOKED')),
    created_at               timestamptz NOT NULL DEFAULT now(),
    consumed_at              timestamptz,
    revoked_at               timestamptz
);
COMMENT ON TABLE signing_delegations IS 'TP chỉ được ký khi bản ghi ACTIVE, đúng người, đúng phòng soạn thảo, đúng document/version. Ký xong chuyển CONSUMED.';
-- Mỗi văn bản chỉ có một ủy quyền đang hiệu lực
CREATE UNIQUE INDEX uq_delegation_active_per_document ON signing_delegations (document_id) WHERE status = 'ACTIVE';

-- =============================================================================
-- NHÓM 5: OCR
-- =============================================================================

CREATE TABLE ocr_jobs (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id      uuid NOT NULL, -- UUID tham chiếu Document Registry Service
    file_id          uuid NOT NULL, -- UUID tham chiếu file scan/ảnh
    engine_name      varchar(30) NOT NULL DEFAULT 'TESSERACT'
                     CHECK (engine_name IN ('TESSERACT', 'EASYOCR', 'PADDLEOCR')),
    status           varchar(25) NOT NULL DEFAULT 'PENDING'
                     CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'TIMEOUT', 'SERVICE_UNAVAILABLE')),
    retry_of_job_id  uuid REFERENCES ocr_jobs (id),
    started_at       timestamptz,
    ended_at         timestamptz,
    triggered_by     uuid,
    created_at       timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE ocr_jobs IS 'Mỗi lần retry tạo job mới trỏ về job gốc qua retry_of_job_id, không ghi đè.';
CREATE INDEX idx_ocr_jobs_document ON ocr_jobs (document_id);

CREATE TABLE ocr_results (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ocr_job_id        uuid NOT NULL UNIQUE REFERENCES ocr_jobs (id) ON DELETE CASCADE,
    raw_text          text NOT NULL,
    confidence_score  numeric(5, 2) CHECK (confidence_score BETWEEN 0 AND 100),
    reviewed_by       uuid,
    reviewed_at       timestamptz,
    is_accepted       boolean NOT NULL DEFAULT false,
    created_at        timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE ocr_results IS 'is_accepted chỉ true khi văn thư xác nhận; documents.accepted_ocr_result_id trỏ tới bản được chấp nhận.';

CREATE TABLE ocr_extracted_fields (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ocr_result_id     uuid NOT NULL REFERENCES ocr_results (id) ON DELETE CASCADE,
    field_name        varchar(50) NOT NULL, -- code_number / issue_date / title_summary / sender_org ...
    field_value       text,
    confidence_score  numeric(5, 2) CHECK (confidence_score BETWEEN 0 AND 100),
    UNIQUE (ocr_result_id, field_name)
);

-- Hỗ trợ tra cứu full-text trên nội dung OCR (RQ3)
CREATE INDEX idx_ocr_results_fulltext ON ocr_results USING gin (to_tsvector('simple', raw_text));

-- =============================================================================
-- NHÓM 6: CHỮ KÝ SỐ
-- =============================================================================

CREATE TABLE certificates (
    id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                uuid NOT NULL REFERENCES users (id),
    certificate_serial     varchar(100) NOT NULL UNIQUE,
    issuer_name            varchar(255) NOT NULL,
    subject_name           varchar(255) NOT NULL,
    public_key_pem         text,
    valid_from             timestamptz NOT NULL,
    valid_to               timestamptz NOT NULL,
    is_revoked             boolean NOT NULL DEFAULT false,
    revoked_at             timestamptz,
    certificate_file_path  varchar(1000),
    uploaded_by            uuid REFERENCES users (id),
    uploaded_at            timestamptz NOT NULL DEFAULT now(),
    CHECK (valid_to > valid_from)
);

CREATE TABLE digital_signatures (
    id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id              uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    document_version_id      uuid REFERENCES document_versions (id),
    source_file_id           uuid REFERENCES document_files (id),
    signed_file_id           uuid REFERENCES document_files (id),
    signer_user_id           uuid NOT NULL REFERENCES users (id),
    certificate_id           uuid REFERENCES certificates (id),
    signature_algorithm      varchar(50) NOT NULL DEFAULT 'RSASSA-PKCS1-v1_5',
    hash_algorithm           varchar(20) NOT NULL DEFAULT 'SHA-256',
    source_file_hash_sha256  char(64) NOT NULL,
    signature_value          text, -- chữ ký base64
    signed_at                timestamptz NOT NULL DEFAULT now(),
    signature_status         varchar(15) NOT NULL DEFAULT 'PENDING'
                             CHECK (signature_status IN ('PENDING', 'SUCCESS', 'FAILED', 'INVALIDATED'))
);
CREATE INDEX idx_digital_signatures_document ON digital_signatures (document_id);

CREATE TABLE signature_verifications (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    signature_id         uuid NOT NULL REFERENCES digital_signatures (id) ON DELETE CASCADE,
    verified_by          uuid REFERENCES users (id),
    verification_time    timestamptz NOT NULL DEFAULT now(),
    verification_result  varchar(15) NOT NULL CHECK (verification_result IN ('VALID', 'INVALID', 'ERROR')),
    verification_note    varchar(1000)
);

-- =============================================================================
-- NHÓM 7: HỖ TRỢ (THÔNG BÁO, AUDIT, MESSAGING)
-- =============================================================================

CREATE TABLE notifications (
    id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    notification_type      varchar(25) NOT NULL
                           CHECK (notification_type IN ('ASSIGNMENT', 'APPROVAL_REQUEST', 'DEADLINE_WARNING', 'STATUS_CHANGE', 'SYSTEM_ERROR', 'INFO')),
    title                  varchar(255) NOT NULL,
    message                varchar(2000),
    reference_entity_type  varchar(30), -- DOCUMENT / APPROVAL ...
    reference_entity_id    uuid,
    priority               varchar(10) NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('HIGH', 'MEDIUM', 'LOW')),
    is_read                boolean NOT NULL DEFAULT false,
    read_at                timestamptz,
    created_at             timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_recipient_unread ON notifications (recipient_user_id) WHERE NOT is_read;

CREATE TABLE audit_logs (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id      uuid REFERENCES users (id),
    entity_type  varchar(50)  NOT NULL,
    entity_id    varchar(100) NOT NULL,
    action       varchar(50)  NOT NULL,
    old_value    jsonb,
    new_value    jsonb,
    ip_address   inet,
    created_at   timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE audit_logs IS 'Append-only. Mọi thao tác phê duyệt, trả lại, ký, phát hành, gửi, lưu trữ đều phải ghi vào đây.';
CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id);
CREATE INDEX idx_audit_logs_user_time ON audit_logs (user_id, created_at);

CREATE TABLE outbox_events (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    aggregate_type varchar(50) NOT NULL,
    aggregate_id   uuid        NOT NULL,
    event_type     varchar(80) NOT NULL,
    payload        jsonb       NOT NULL,
    created_at     timestamptz NOT NULL DEFAULT now(),
    published_at   timestamptz
);
COMMENT ON TABLE outbox_events IS 'Transactional outbox: ghi event cùng transaction nghiệp vụ, relay publish bất đồng bộ.';

CREATE TABLE processed_messages (
    message_id    uuid PRIMARY KEY,
    consumer_name varchar(80) NOT NULL,
    processed_at  timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE processed_messages IS 'Idempotency: consumer bỏ qua message đã xử lý.';

-- =============================================================================
-- SEED DANH MỤC CƠ BẢN
-- =============================================================================

INSERT INTO roles (code, name, description) VALUES
    ('ADMIN', 'Quản trị hệ thống', 'Quản trị người dùng, phân quyền, danh mục, nhật ký; không xử lý công văn nghiệp vụ'),
    ('VTDV',  'Văn thư đơn vị',    'Tiếp nhận công văn đến, OCR, ghi sổ cấp 1, phát hành công văn đi'),
    ('VTPB',  'Văn thư phòng ban', 'Ghi sổ cấp 2 của phòng ban và chuyển trưởng phòng'),
    ('TP',    'Trưởng phòng',      'Phân công chuyên viên, duyệt cấp phòng, ký theo ủy quyền'),
    ('LD',    'Lãnh đạo đơn vị',   'Duyệt cấp đơn vị, ký số hoặc chọn phát hành giấy'),
    ('CV',    'Chuyên viên',       'Xử lý nhiệm vụ được giao, soạn công văn đi');

INSERT INTO document_types (code, name) VALUES
    ('CONG_VAN',   'Công văn'),
    ('QUYET_DINH', 'Quyết định'),
    ('THONG_BAO',  'Thông báo'),
    ('BAO_CAO',    'Báo cáo'),
    ('KE_HOACH',   'Kế hoạch'),
    ('TO_TRINH',   'Tờ trình'),
    ('GIAY_MOI',   'Giấy mời');

INSERT INTO confidentiality_levels (code, name, rank, allows_ocr) VALUES
    ('THUONG',    'Thường',    1, true),
    ('MAT',       'Mật',       2, false),
    ('TOI_MAT',   'Tối mật',   3, false),
    ('TUYET_MAT', 'Tuyệt mật', 4, false);

INSERT INTO priority_levels (code, name, rank) VALUES
    ('THUONG',      'Thường',      1),
    ('QUAN_TRONG',  'Quan trọng',  2),
    ('KHAN',        'Khẩn',        3),
    ('THUONG_KHAN', 'Thượng khẩn', 4);


-- ===========================================================================
-- PHẦN 2 — CỘT VÀ BẢNG PHỤC VỤ TRẠNG THÁI ỨNG DỤNG
-- Các thuộc tính nghiệp vụ ứng dụng đang lưu dạng tên gọi + lịch sử xử lý của công văn.
-- ===========================================================================

ALTER TABLE documents
    ADD COLUMN IF NOT EXISTS app_id              varchar(60) UNIQUE, -- id ứng dụng dùng (ib1, ob3, ib-1723...)
    ADD COLUMN IF NOT EXISTS doc_type_name       varchar(100),
    ADD COLUMN IF NOT EXISTS priority_code       varchar(30),
    ADD COLUMN IF NOT EXISTS confidentiality_code varchar(30),
    ADD COLUMN IF NOT EXISTS sender_name         varchar(255),  -- cơ quan gửi (công văn đến)
    ADD COLUMN IF NOT EXISTS author_name         varchar(150),  -- người soạn (công văn đi)
    ADD COLUMN IF NOT EXISTS recipient_name      varchar(500),  -- nơi nhận (công văn đi)
    ADD COLUMN IF NOT EXISTS summary_text        text,
    ADD COLUMN IF NOT EXISTS book_entry_no       varchar(60),   -- số sổ cấp 1
    ADD COLUMN IF NOT EXISTS dept_book_entry_no  varchar(60),   -- số sổ cấp 2
    ADD COLUMN IF NOT EXISTS assigned_dept_name  varchar(255),
    ADD COLUMN IF NOT EXISTS assigned_staff_name varchar(150),
    ADD COLUMN IF NOT EXISTS drafting_dept_name  varchar(255),
    ADD COLUMN IF NOT EXISTS deadline_text       varchar(40),
    ADD COLUMN IF NOT EXISTS issue_date_text     varchar(40),
    ADD COLUMN IF NOT EXISTS date_text           varchar(40),
    ADD COLUMN IF NOT EXISTS received_date_text  varchar(40),
    ADD COLUMN IF NOT EXISTS specialist_result   text,
    ADD COLUMN IF NOT EXISTS tp_note             text,
    ADD COLUMN IF NOT EXISTS ld_note             text,
    ADD COLUMN IF NOT EXISTS intake_mode         varchar(30),
    ADD COLUMN IF NOT EXISTS sign_method         varchar(20),
    ADD COLUMN IF NOT EXISTS signer_name         varchar(150),
    ADD COLUMN IF NOT EXISTS signed_at_text      varchar(60),
    ADD COLUMN IF NOT EXISTS certificate_serial  varchar(100),
    ADD COLUMN IF NOT EXISTS signature_status    varchar(30),
    ADD COLUMN IF NOT EXISTS signer_role_code    varchar(10),
    ADD COLUMN IF NOT EXISTS signer_app_user_id  varchar(60),
    ADD COLUMN IF NOT EXISTS draft_version       integer,
    ADD COLUMN IF NOT EXISTS ocr_confidence      numeric(5,2),
    ADD COLUMN IF NOT EXISTS ocr_fields          jsonb,
    ADD COLUMN IF NOT EXISTS file_name           varchar(255),
    ADD COLUMN IF NOT EXISTS file_size           bigint,
    ADD COLUMN IF NOT EXISTS original_file_id    uuid, -- tệp gốc trong document_files
    ADD COLUMN IF NOT EXISTS digital_signature   jsonb,  -- bản ghi chữ ký WebCrypto (hash, chữ ký, khóa công khai)
    ADD COLUMN IF NOT EXISTS signature_verification jsonb,
    ADD COLUMN IF NOT EXISTS signing_delegation  jsonb,
    ADD COLUMN IF NOT EXISTS attachments         jsonb,
    ADD COLUMN IF NOT EXISTS extra_flags         jsonb; -- digitalSignatureVerified, electronicSealApplied, paperOriginalVerified

CREATE INDEX IF NOT EXISTS idx_documents_app_id ON documents (app_id);

-- Lịch sử xử lý dạng ứng dụng đang dùng (song song với workflow_steps chuẩn hóa)
CREATE TABLE IF NOT EXISTS document_workflow_history (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    document_id  uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    step_order   integer NOT NULL,
    status       varchar(40) NOT NULL,
    actor        varchar(150) NOT NULL,
    timestamp_text varchar(60) NOT NULL,
    note         text,
    created_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (document_id, step_order)
);
COMMENT ON TABLE document_workflow_history IS 'Lịch sử workflow[] của ứng dụng thử nghiệm; production dùng workflow_steps.';

-- Thông báo và nhật ký của prototype dùng mã người nhận theo vai trò (chưa cần user_id)
ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS app_id             varchar(60) UNIQUE,
    ADD COLUMN IF NOT EXISTS app_type           varchar(20), -- kiểu hiển thị của ứng dụng: document/ai/deadline/security/system
    ADD COLUMN IF NOT EXISTS recipient_role     varchar(10),
    ADD COLUMN IF NOT EXISTS recipient_name     varchar(150),
    ADD COLUMN IF NOT EXISTS target_path        varchar(255),
    ADD COLUMN IF NOT EXISTS time_label         varchar(60),
    ALTER COLUMN recipient_user_id DROP NOT NULL;

ALTER TABLE audit_logs
    ADD COLUMN IF NOT EXISTS app_id        varchar(60) UNIQUE,
    ADD COLUMN IF NOT EXISTS actor_name    varchar(150),
    ADD COLUMN IF NOT EXISTS role_label    varchar(150),
    ADD COLUMN IF NOT EXISTS detail        text,
    ADD COLUMN IF NOT EXISTS status        varchar(20),
    ADD COLUMN IF NOT EXISTS timestamp_text varchar(60),
    ADD COLUMN IF NOT EXISTS sort_key      bigint;

CREATE INDEX IF NOT EXISTS idx_audit_logs_sort_key ON audit_logs (sort_key DESC);

ALTER TABLE ocr_jobs
    ADD COLUMN IF NOT EXISTS app_id                varchar(60) UNIQUE,
    ADD COLUMN IF NOT EXISTS file_name             varchar(255),
    ADD COLUMN IF NOT EXISTS document_ref          varchar(100),
    ADD COLUMN IF NOT EXISTS engine_label          varchar(255),
    ADD COLUMN IF NOT EXISTS confidence            numeric(5,2),
    ADD COLUMN IF NOT EXISTS duration_ms           integer,
    ADD COLUMN IF NOT EXISTS extracted_field_count integer,
    ADD COLUMN IF NOT EXISTS triggered_by_name     varchar(150),
    ADD COLUMN IF NOT EXISTS error_message         text,
    ADD COLUMN IF NOT EXISTS timestamp_text        varchar(60),
    ALTER COLUMN document_id DROP NOT NULL,
    ALTER COLUMN file_id DROP NOT NULL;

-- Trạng thái ocr_jobs của prototype chỉ dùng COMPLETED/FAILED — nới CHECK cho khớp
ALTER TABLE ocr_jobs DROP CONSTRAINT IF EXISTS ocr_jobs_status_check;
ALTER TABLE ocr_jobs ADD CONSTRAINT ocr_jobs_status_check
    CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'TIMEOUT', 'SERVICE_UNAVAILABLE'));

-- Engine của prototype ghi nhãn đầy đủ ở engine_label; engine_name giữ mã chuẩn
ALTER TABLE ocr_jobs ALTER COLUMN engine_name DROP NOT NULL;


-- ===========================================================================
-- PHẦN 3 — DỮ LIỆU NỀN: TỔ CHỨC, PHÒNG BAN, TÀI KHOẢN
-- Sáu tài khoản theo sáu vai trò nghiệp vụ; mật khẩu lưu dạng bcrypt hash.
-- ===========================================================================

INSERT INTO departments (code, name) VALUES
    ('BGD',  'Ban Giám đốc'),
    ('CNTT', 'Phòng Công nghệ thông tin'),
    ('VTLT', 'Phòng Văn thư - Lưu trữ'),
    ('KHTC', 'Phòng Kế hoạch - Tài chính'),
    ('NS',   'Phòng Nhân sự'),
    ('HCTH', 'Phòng Hành chính - Tổng hợp')
ON CONFLICT (code) DO NOTHING;

INSERT INTO organizations (code, name) VALUES
    ('BTTTT',  'Bộ Thông tin và Truyền thông'),
    ('UBND',   'Ủy ban nhân dân Tỉnh'),
    ('SKHCN',  'Sở Khoa học và Công nghệ'),
    ('VPCP',   'Văn phòng Chính phủ')
ON CONFLICT (code) DO NOTHING;

-- bcrypt cost 10 của các mật khẩu demo
INSERT INTO users (username, password_hash, full_name, email, phone, department_id) VALUES
    ('admin', '$2b$10$c8EKaHRQmBJns4ePp4RMieidxhORI8fIvc9Y54ae7FmUoZZiLw6RW', 'Vũ Thị F',      'admin@stttt.gov.vn', '0912 345 678', (SELECT id FROM departments WHERE code = 'CNTT')),
    ('vtdv', '$2b$10$xglUU9fB0P33mPsrHqLFneZ2a2Ek9fMpd04AnIz2/FGtE/udgwi16', 'Trần Thị B',    'tthib@stttt.gov.vn', '0923 456 789', (SELECT id FROM departments WHERE code = 'VTLT')),
    ('vtpb', '$2b$10$o42/POY0uagrmOYl3eHiHOhW9AcB2AzXnYRsd/PNxfR1fdhO8mWB2', 'Nguyễn Thị C',  'nthic@stttt.gov.vn', '0934 567 890', (SELECT id FROM departments WHERE code = 'CNTT')),
    ('truongphong', '$2b$10$S6.lBNLokbuWzbd8PdaKJ.mZPoE2gAf5r8W7ZGyWfAWBjAoyqwZau', 'Lê Văn C',      'lvanc@stttt.gov.vn', '0945 678 901', (SELECT id FROM departments WHERE code = 'CNTT')),
    ('lanhdao', '$2b$10$ARnEmzLxFiKfLoPaXXx9A.C8hTbWNrrSf5C5lkmo2OhRVmTewIdBy', 'Nguyễn Văn A',  'nvana@stttt.gov.vn', '0956 789 012', (SELECT id FROM departments WHERE code = 'BGD')),
    ('chuyenvien', '$2b$10$.yff2SVZPCWZDSkzU0/6tu42.E0ZJ.vXVdwYAs7BazAbRrUy4hi5S', 'Phạm Thị D',    'pthid@stttt.gov.vn', '0967 890 123', (SELECT id FROM departments WHERE code = 'CNTT'))
ON CONFLICT (username) DO NOTHING;

INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM users u
JOIN roles r ON r.code = CASE u.username
    WHEN 'admin'       THEN 'ADMIN'
    WHEN 'vtdv'        THEN 'VTDV'
    WHEN 'vtpb'        THEN 'VTPB'
    WHEN 'truongphong' THEN 'TP'
    WHEN 'lanhdao'     THEN 'LD'
    WHEN 'chuyenvien'  THEN 'CV'
END
ON CONFLICT DO NOTHING;

-- Sổ công văn cấp 1 (đơn vị) và cấp 2 (các phòng) cho năm hiện tại
INSERT INTO document_books (name, level, department_id, year)
VALUES ('Sổ công văn đơn vị', 1, NULL, EXTRACT(YEAR FROM now())::int)
ON CONFLICT (name, year) DO NOTHING;

INSERT INTO document_books (name, level, department_id, year)
SELECT 'Sổ công văn ' || d.name, 2, d.id, EXTRACT(YEAR FROM now())::int
FROM departments d
ON CONFLICT (name, year) DO NOTHING;

INSERT INTO document_book_counters (document_book_id, year, next_number)
SELECT id, year, 1 FROM document_books
ON CONFLICT (document_book_id, year) DO NOTHING;


-- ===========================================================================
-- PHẦN 4 — BẢO MẬT ĐĂNG NHẬP
-- OTP khôi phục mật khẩu (chỉ lưu hash), nhật ký thử đăng nhập, khóa tài khoản tạm thời.
-- ===========================================================================

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    otp_hash     varchar(255) NOT NULL,   -- bcrypt hash của mã OTP, không lưu mã thô
    expires_at   timestamptz NOT NULL,
    attempts     smallint NOT NULL DEFAULT 0,
    consumed_at  timestamptz,
    created_ip   inet,
    created_at   timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE password_reset_tokens IS 'OTP khôi phục mật khẩu: chỉ lưu hash, hết hạn sau vài phút, giới hạn số lần thử.';
CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS login_attempts (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username    varchar(100) NOT NULL,
    ip_address  inet,
    succeeded   boolean NOT NULL,
    reason      varchar(100),
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_username_time ON login_attempts (username, created_at DESC);

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS failed_login_count smallint NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS locked_until       timestamptz,
    ADD COLUMN IF NOT EXISTS last_login_at      timestamptz,
    ADD COLUMN IF NOT EXISTS password_changed_at timestamptz NOT NULL DEFAULT now();

COMMENT ON COLUMN users.locked_until IS 'Khóa tạm thời sau nhiều lần đăng nhập sai liên tiếp (chống dò mật khẩu).';


-- ===========================================================================
-- PHẦN 5 — CẤU HÌNH VẬN HÀNH
-- Tham số quản trị viên đặt được; mỗi khóa đều có chỗ trong mã nguồn thực sự đọc nó.
-- ===========================================================================

CREATE TABLE IF NOT EXISTS system_settings (
    key         varchar(64) PRIMARY KEY,
    value       text NOT NULL,
    value_type  varchar(16) NOT NULL CHECK (value_type IN ('string', 'number', 'boolean', 'enum')),
    group_key   varchar(32) NOT NULL,
    label       varchar(160) NOT NULL,
    description varchar(400) NOT NULL,
    applies_to  varchar(200) NOT NULL,          -- nơi trong hệ thống đọc giá trị này
    options     text[],                          -- danh sách lựa chọn cho value_type = 'enum'
    min_value   numeric,
    max_value   numeric,
    updated_by  uuid REFERENCES users (id) ON DELETE SET NULL,
    updated_at  timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE system_settings IS 'Tham số vận hành toàn hệ thống; mọi khóa đều được mã nguồn đọc và tuân theo.';

INSERT INTO system_settings (key, value, value_type, group_key, label, description, applies_to, options, min_value, max_value) VALUES
  ('sys_name', 'Hệ thống quản lý công văn', 'string', 'general',
   'Tên hệ thống',
   'Tên hiển thị trên thanh tiêu đề của ứng dụng.',
   'src/app/components/layout/AppLayout.tsx', NULL, NULL, NULL),

  ('org_name', 'Sở Thông tin và Truyền thông', 'string', 'general',
   'Tên đơn vị',
   'Tên cơ quan ban hành, in trên bản PDF công văn đã ký và trên bản đọc văn bản đã phát hành.',
   'services/api/src/signedPdf.js, AppLayout, PublishedDocumentDetail', NULL, NULL, NULL),

  ('audit_log', 'true', 'boolean', 'security',
   'Ghi nhật ký kiểm toán',
   'Tắt sẽ ngừng ghi nhật ký thao tác nghiệp vụ. Nhật ký an ninh (từ chối quyền, đăng nhập sai) luôn được ghi.',
   'services/api/src/server.js — POST /audit-logs', NULL, NULL, NULL),

  ('retention_days', '365', 'number', 'security',
   'Thời gian giữ nhật ký (ngày)',
   'Nhật ký cũ hơn số ngày này sẽ bị xóa khi quản trị viên bấm "Dọn nhật ký cũ".',
   'services/api/src/server.js — POST /audit-logs/prune', NULL, 30, 3650),

  ('ocr_lang', 'vie', 'enum', 'ocr',
   'Ngôn ngữ nhận dạng',
   'Bộ dữ liệu ngôn ngữ nạp vào Tesseract khi quét trên trình duyệt.',
   'src/app/services/ocrService.ts', ARRAY['vie', 'vie+eng', 'eng'], NULL, NULL),

  ('ocr_threshold', '80', 'number', 'ocr',
   'Ngưỡng độ tin cậy (%)',
   'Kết quả OCR thấp hơn ngưỡng sẽ bị đánh dấu bắt buộc đối soát thủ công trước khi lưu.',
   'src/app/components/vtdv/ReceiveDocument.tsx', NULL, 0, 100),

  ('cert_warning_days', '30', 'number', 'notify',
   'Cảnh báo chứng thư hết hạn (ngày)',
   'Hiển thị cảnh báo khi chứng thư số còn hạn ít hơn số ngày này.',
   'src/app/components/admin/CertificateManagement.tsx', NULL, 1, 365),

  ('max_file_size_mb', '20', 'number', 'storage',
   'Dung lượng tệp tối đa (MB)',
   'Giới hạn kích thước tệp đính kèm; máy chủ từ chối tệp vượt ngưỡng này.',
   'services/api/src/server.js — multer, CVDraftDoc, ReceiveDocument', NULL, 1, 200)
ON CONFLICT (key) DO NOTHING;


-- ===========================================================================
-- PHẦN 6 — MẪU NÉT KÝ CỦA NGƯỜI DÙNG
-- Phần hình thức của chữ ký; giá trị pháp lý vẫn thuộc về bảng digital_signatures.
-- ===========================================================================

CREATE TABLE IF NOT EXISTS user_signatures (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name        varchar(120) NOT NULL,
    -- Ảnh PNG/JPG dạng data URL; nét ký chỉ vài KB nên lưu thẳng trong bảng
    image_data  text NOT NULL,
    source      varchar(16) NOT NULL CHECK (source IN ('draw', 'upload')),
    is_default  boolean NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE user_signatures IS 'Mẫu nét ký hiển thị của người dùng; giá trị pháp lý thuộc về digital_signatures.';

CREATE INDEX IF NOT EXISTS idx_user_signatures_user ON user_signatures (user_id, created_at DESC);

-- Mỗi người chỉ có một mẫu mặc định
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_signatures_one_default
    ON user_signatures (user_id) WHERE is_default;

-- ===========================================================================
-- PHẦN 7 — MA TRẬN PHÂN QUYỀN THEO VAI TRÒ
-- Quản trị viên bật/tắt được từng quyền; máy chủ đọc bảng này để thực thi.
-- Trước đây ma trận nằm trong localStorage của từng máy nên người dùng tự sửa
-- được, còn thay đổi của quản trị viên thì không tới được ai khác.
-- ===========================================================================

CREATE TABLE IF NOT EXISTS role_permissions (
    role_code   varchar(16)  NOT NULL,
    permission  varchar(48)  NOT NULL,
    enabled     boolean      NOT NULL DEFAULT true,
    updated_by  uuid REFERENCES users (id) ON DELETE SET NULL,
    updated_at  timestamptz  NOT NULL DEFAULT now(),
    PRIMARY KEY (role_code, permission)
);
COMMENT ON TABLE role_permissions IS 'Ma trận RBAC; nguồn sự thật duy nhất, được kiểm tra ở cả route lẫn API.';

-- Giá trị mặc định khớp cột allowedRoles trong src/app/utils/rbac.ts
INSERT INTO role_permissions (role_code, permission, enabled) VALUES
  ('admin','users.manage',true),        ('admin','roles.manage',true),
  ('admin','departments.manage',true),  ('admin','system.configure',true),
  ('admin','audit.view',true),          ('admin','documents.lookup',true),
  ('admin','signing.track',true),       ('admin','published.view',true),

  ('vtdv','registry.level1',true),      ('vtdv','documents.issue',true),
  ('vtdv','documents.lookup',true),     ('vtdv','signing.track',true),
  ('vtdv','published.view',true),

  ('vtpb','registry.level2',true),      ('vtpb','documents.lookup',true),
  ('vtpb','signing.track',true),        ('vtpb','published.view',true),

  ('tp','documents.assign',true),       ('tp','department.approve',true),
  ('tp','signature.delegated',true),    ('tp','documents.lookup',true),
  ('tp','signing.track',true),          ('tp','published.view',true),

  ('ld','organization.approve',true),   ('ld','signature.authority',true),
  ('ld','documents.lookup',true),       ('ld','signing.track',true),
  ('ld','published.view',true),

  ('cv','documents.process',true),      ('cv','documents.draft',true),
  ('cv','documents.lookup',true),       ('cv','signing.track',true),
  ('cv','published.view',true)
ON CONFLICT (role_code, permission) DO NOTHING;

-- Các câu ALTER/UPDATE nâng cấp lược đồ đã chuyển sang 02_nang_cap.sql.
-- Đừng thêm chúng lại vào đây: Postgres chỉ chạy thư mục init khi thư mục dữ liệu
-- còn rỗng, nên cột thêm ở tệp này không bao giờ tới được bản đang chạy. Tệp 02
-- được API chạy lại ở mỗi lần khởi động nên bản đang chạy mới bắt kịp.
