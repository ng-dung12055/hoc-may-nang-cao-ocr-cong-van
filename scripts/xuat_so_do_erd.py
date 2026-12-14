import os
import json
import zlib
import base64
import urllib.request
import sys

# Đảm bảo UTF-8 cho console Windows
if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    except Exception:
        pass

# Thiết lập thư mục gốc
ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ASSETS_DIR = os.path.join(ROOT_DIR, "assets", "erd")
os.makedirs(ASSETS_DIR, exist_ok=True)

# 1. MÃ MERMAID ERD TỔNG QUÁT (ĐẦY ĐỦ THỰC THỂ VÀ CÁC THUỘC TÍNH CHÍNH)
FULL_ERD = """erDiagram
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
"""

# 2. SƠ ĐỒ PHÂN HỆ VĂN BẢN, HỒ SƠ & SỔ CÔNG VĂN
ERD_DOCS = """erDiagram
    ORGANIZATIONS {
        uuid id PK
        varchar code UK
        varchar name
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
        boolean is_addressee_only
        varchar processing_method
        text content_text
        text content_text_raw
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

    DOCUMENT_BOOKS {
        uuid id PK
        varchar name
        smallint level
        integer year
    }

    DOCUMENT_BOOK_COUNTERS {
        uuid id PK
        uuid document_book_id FK
        integer year
        integer next_number
    }

    DOCUMENT_BOOK_ENTRIES {
        uuid id PK
        uuid document_id FK
        uuid document_book_id FK
        integer entry_year
        integer entry_number
        varchar entry_status
    }

    WORK_FILES {
        uuid id PK
        varchar file_code
        varchar title
        varchar dept_name
        varchar retention
        varchar status
    }

    WORK_FILE_DOCUMENTS {
        uuid work_file_id PK,FK
        uuid document_id PK,FK
        timestamptz added_at
    }

    ORGANIZATIONS ||--o{ DOCUMENTS : "co_quan_gui"
    DOCUMENT_TYPES ||--o{ DOCUMENTS : "loai_van_ban"
    CONFIDENTIALITY_LEVELS ||--o{ DOCUMENTS : "muc_do_mat"
    PRIORITY_LEVELS ||--o{ DOCUMENTS : "muc_do_khan"

    DOCUMENTS ||--o{ DOCUMENT_VERSIONS : "cac_ban_thao"
    DOCUMENTS ||--o{ DOCUMENT_FILES : "tep_dinh_kem"
    DOCUMENT_VERSIONS ||--o{ DOCUMENT_FILES : "tep_theo_version"
    DOCUMENTS ||--o{ DOCUMENT_RECIPIENTS : "danh_sach_nhan"
    DOCUMENTS ||--o{ DOCUMENT_RELATIONS : "lien_ket_van_ban"

    DOCUMENT_BOOKS ||--o{ DOCUMENT_BOOK_ENTRIES : "so_chua_dong_so"
    DOCUMENTS ||--o{ DOCUMENT_BOOK_ENTRIES : "ghi_vao_so"
    DOCUMENT_BOOKS ||--|| DOCUMENT_BOOK_COUNTERS : "bo_dem_cap_so"

    WORK_FILES ||--o{ WORK_FILE_DOCUMENTS : "tap_hop_van_ban"
    DOCUMENTS ||--o{ WORK_FILE_DOCUMENTS : "thuoc_ho_so"
"""

# 3. SƠ ĐỒ PHÂN HỆ OCR & CHỮ KÝ SỐ
ERD_OCR_CKS = """erDiagram
    USERS {
        uuid id PK
        varchar username
        varchar full_name
    }

    DOCUMENTS {
        uuid id PK
        varchar code_number
        varchar title_summary
        varchar pades_status
    }

    DOCUMENT_VERSIONS {
        uuid id PK
        uuid document_id FK
        integer version_number
    }

    DOCUMENT_FILES {
        uuid id PK
        uuid document_id FK
        varchar file_name
        varchar file_role
        char checksum_sha256
        varchar malware_status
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

    USER_SIGNATURES {
        uuid id PK
        uuid user_id FK
        varchar name
        text image_data
        varchar source
        boolean is_default
    }

    DOCUMENTS ||--o{ OCR_JOBS : "yeu_cau_ocr"
    DOCUMENT_FILES ||--o{ OCR_JOBS : "file_can_ocr"
    OCR_JOBS ||--|| OCR_RESULTS : "sinh_ket_qua"
    OCR_RESULTS ||--o{ OCR_EXTRACTED_FIELDS : "cac_truong_boc_tach"
    USERS ||--o{ OCR_RESULTS : "can_bo_trang_soat"

    USERS ||--o{ CERTIFICATES : "so_huu_chung_thu"
    CERTIFICATES ||--o{ CERTIFICATE_EVENTS : "lich_su_vong_doi"
    DOCUMENTS ||--o{ DIGITAL_SIGNATURES : "ban_ghi_ky_so"
    DOCUMENT_VERSIONS ||--o{ DIGITAL_SIGNATURES : "ky_tren_version"
    CERTIFICATES ||--o{ DIGITAL_SIGNATURES : "dung_chung_thu"
    USERS ||--o{ DIGITAL_SIGNATURES : "nguoi_ky"
    DIGITAL_SIGNATURES ||--o{ SIGNATURE_VERIFICATIONS : "cac_lan_xac_minh"
    USERS ||--o{ USER_SIGNATURES : "mau_net_ky_hien_thi"
"""

def generate_mermaid_url(mermaid_code, format_type='svg'):
    state = json.dumps({'code': mermaid_code, 'mermaid': {'theme': 'default'}})
    compressed = zlib.compress(state.encode('utf-8'))
    b64 = base64.urlsafe_b64encode(compressed).decode('utf-8').replace('=', '')
    return f"https://mermaid.ink/{format_type}/pako:{b64}"

def download_file(url, target_path, label=""):
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'})
        with urllib.request.urlopen(req, timeout=30) as resp:
            content = resp.read()
            with open(target_path, "wb") as f:
                f.write(content)
            print(f"[OK] {label} -> {target_path} ({len(content):,} bytes)")
            return content
    except Exception as e:
        print(f"[WARN] Khong the tai {label}: {e}")
        return None

print("=== BẮT ĐẦU XUẤT CÁC TỆP SƠ ĐỒ ERD ===")

# Danh sách xuất ảnh
configs = [
    ("so_do_erd_tong_quat", FULL_ERD, "Sơ đồ ERD Tổng quát"),
    ("so_do_erd_van_ban_va_so", ERD_DOCS, "Sơ đồ ERD Văn bản & Sổ"),
    ("so_do_erd_ocr_va_chu_ky_so", ERD_OCR_CKS, "Sơ đồ ERD OCR & Chữ ký số")
]

svg_data_map = {}

for filename, code, title in configs:
    # 1. Tải SVG
    svg_url = generate_mermaid_url(code, 'svg')
    svg_path = os.path.join(ROOT_DIR, f"{filename}.svg")
    content = download_file(svg_url, svg_path, f"{title} (SVG)")
    if content:
        svg_data_map[filename] = content.decode('utf-8', errors='ignore')

    # 2. Tải PNG
    png_url = generate_mermaid_url(code, 'img')
    png_path = os.path.join(ROOT_DIR, f"{filename}.png")
    download_file(png_url, png_path, f"{title} (PNG)")

# Tạo file HTML tương tác độc lập (Có nhúng sẵn cả Mermaid JS + SVG offline fallback + nút tải PNG/SVG/PDF)
html_content = f"""<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Sơ đồ ERD Tổng Quát - Hệ Thống Quản Lý Công Văn Đi & Đến (OCR + CKS)</title>
    <style>
        :root {{
            --primary: #1e40af;
            --primary-hover: #1d4ed8;
            --bg-color: #f8fafc;
            --card-bg: #ffffff;
            --text-main: #0f172a;
            --text-muted: #475569;
            --border: #e2e8f0;
            --accent: #0284c7;
        }}
        * {{
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        }}
        body {{
            background-color: var(--bg-color);
            color: var(--text-main);
            line-height: 1.6;
            padding: 24px;
        }}
        .header {{
            background: linear-gradient(135deg, #1e3a8a 0%, #0369a1 100%);
            color: white;
            padding: 30px;
            border-radius: 16px;
            margin-bottom: 24px;
            box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1);
        }}
        .header h1 {{
            font-size: 26px;
            font-weight: 700;
            margin-bottom: 8px;
        }}
        .header p {{
            font-size: 15px;
            opacity: 0.9;
        }}
        .badge-list {{
            margin-top: 14px;
            display: flex;
            gap: 10px;
            flex-wrap: wrap;
        }}
        .badge {{
            background: rgba(255, 255, 255, 0.2);
            backdrop-filter: blur(8px);
            padding: 5px 12px;
            border-radius: 20px;
            font-size: 13px;
            font-weight: 500;
        }}
        .toolbar {{
            background: var(--card-bg);
            padding: 16px 20px;
            border-radius: 12px;
            border: 1px solid var(--border);
            margin-bottom: 20px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            flex-wrap: wrap;
            gap: 12px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.02);
        }}
        .tab-group {{
            display: flex;
            gap: 8px;
        }}
        .tab-btn {{
            background: #f1f5f9;
            border: 1px solid var(--border);
            color: var(--text-muted);
            padding: 8px 16px;
            border-radius: 8px;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.2s;
        }}
        .tab-btn.active {{
            background: var(--primary);
            color: white;
            border-color: var(--primary);
        }}
        .actions {{
            display: flex;
            gap: 10px;
        }}
        .btn {{
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 8px 16px;
            border-radius: 8px;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            text-decoration: none;
            transition: all 0.2s;
            border: none;
        }}
        .btn-download-png {{
            background: #059669;
            color: white;
        }}
        .btn-download-png:hover {{
            background: #047857;
        }}
        .btn-download-svg {{
            background: #0284c7;
            color: white;
        }}
        .btn-download-svg:hover {{
            background: #0369a1;
        }}
        .btn-print {{
            background: #475569;
            color: white;
        }}
        .btn-print:hover {{
            background: #334155;
        }}
        .diagram-container {{
            background: var(--card-bg);
            border-radius: 16px;
            border: 1px solid var(--border);
            padding: 30px;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
            margin-bottom: 24px;
            overflow: auto;
            min-height: 500px;
            text-align: center;
        }}
        .diagram-container svg {{
            max-width: 100%;
            height: auto;
            border-radius: 8px;
        }}
        .diagram-view {{
            display: none;
        }}
        .diagram-view.active {{
            display: block;
        }}
        .legend-card {{
            background: var(--card-bg);
            border-radius: 16px;
            border: 1px solid var(--border);
            padding: 24px;
            margin-bottom: 24px;
        }}
        .legend-card h2 {{
            font-size: 18px;
            color: var(--primary);
            margin-bottom: 16px;
            border-bottom: 2px solid #e2e8f0;
            padding-bottom: 8px;
        }}
        .grid-3 {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
            gap: 16px;
        }}
        .module-box {{
            background: #f8fafc;
            border: 1px solid var(--border);
            border-radius: 10px;
            padding: 14px 18px;
        }}
        .module-box h3 {{
            font-size: 15px;
            color: #0f172a;
            margin-bottom: 6px;
            display: flex;
            align-items: center;
            gap: 8px;
        }}
        .module-box ul {{
            list-style: none;
            padding-left: 0;
            font-size: 13px;
            color: var(--text-muted);
        }}
        .module-box li {{
            margin-bottom: 4px;
        }}
        .module-box code {{
            background: #e2e8f0;
            padding: 2px 6px;
            border-radius: 4px;
            font-size: 12px;
            color: #1e293b;
            font-weight: 600;
        }}
        @media print {{
            .toolbar, .header p, .badge-list, .btn {{
                display: none !important;
            }}
            body {{
                padding: 0;
                background: white;
            }}
            .diagram-container {{
                border: none;
                box-shadow: none;
                padding: 0;
            }}
        }}
    </style>
</head>
<body>

    <div class="header">
        <h1>SƠ ĐỒ THỰC THỂ LIÊN KẾT (ERD) TỔNG QUÁT</h1>
        <p>Hệ thống Quản lý Công văn Đi & Đến tích hợp Nhận dạng ký tự quang học (OCR) và Chữ ký số (PAdES)</p>
        <div class="badge-list">
            <span class="badge">Nghị định 30/2020/NĐ-CP</span>
            <span class="badge">Thông tư 10/2022/TT-BNV</span>
            <span class="badge">Chữ ký số PAdES / PKI X.509</span>
            <span class="badge">Layout OCR + CER Audit</span>
            <span class="badge">Tamper-evident Hash Chain</span>
        </div>
    </div>

    <div class="toolbar">
        <div class="tab-group">
            <button class="tab-btn active" onclick="switchTab('full')">Toàn bộ hệ thống</button>
            <button class="tab-btn" onclick="switchTab('docs')">Phân hệ Văn bản & Sổ</button>
            <button class="tab-btn" onclick="switchTab('ocr_cks')">Phân hệ OCR & Chữ ký số</button>
        </div>
        <div class="actions">
            <a id="btnPng" class="btn btn-download-png" href="so_do_erd_tong_quat.png" download="so_do_erd_tong_quat.png">
                📥 Tải ảnh PNG (Chèn Word/Báo cáo)
            </a>
            <a id="btnSvg" class="btn btn-download-svg" href="so_do_erd_tong_quat.svg" download="so_do_erd_tong_quat.svg">
                📥 Tải vector SVG (In ấn)
            </a>
            <button class="btn btn-print" onclick="window.print()">
                🖨️ In / Lưu PDF
            </button>
        </div>
    </div>

    <div class="diagram-container">
        <div id="view-full" class="diagram-view active">
            {svg_data_map.get("so_do_erd_tong_quat", "<p>Đang tải hình ảnh...</p>")}
        </div>
        <div id="view-docs" class="diagram-view">
            {svg_data_map.get("so_do_erd_van_ban_va_so", "<p>Đang tải hình ảnh...</p>")}
        </div>
        <div id="view-ocr_cks" class="diagram-view">
            {svg_data_map.get("so_do_erd_ocr_va_chu_ky_so", "<p>Đang tải hình ảnh...</p>")}
        </div>
    </div>

    <div class="legend-card">
        <h2>Ý NGHĨA CÁC PHÂN HỆ VÀ THỰC THỂ DỮ LIỆU CỐT LÕI</h2>
        <div class="grid-3">
            <div class="module-box">
                <h3>🏛️ 1. Văn bản cốt lõi & Phiên bản</h3>
                <ul>
                    <li><code>documents</code>: Thực thể trung tâm lưu thông tin công văn đi/đến.</li>
                    <li><code>document_versions</code>: Snapshot bất biến của từng lần dự thảo.</li>
                    <li><code>document_files</code>: Quản lý file vật lý (scan, PDF gốc, đã ký, malware check).</li>
                    <li><code>document_relations</code>: Quan hệ Trả lời, Thu hồi, Đính chính, Thay thế.</li>
                </ul>
            </div>
            <div class="module-box">
                <h3>📖 2. Sổ công văn 2 cấp & Hồ sơ</h3>
                <ul>
                    <li><code>document_books</code>: Sổ cấp 1 (đơn vị) & sổ cấp 2 (phòng ban).</li>
                    <li><code>document_book_counters</code>: Bộ đếm nhảy số tự động (chống race condition).</li>
                    <li><code>document_book_entries</code>: Dòng ghi sổ chính thức của từng văn bản.</li>
                    <li><code>work_files</code>: Hồ sơ công việc theo vụ việc (Thông tư 10/2022).</li>
                </ul>
            </div>
            <div class="module-box">
                <h3>🔏 3. Chữ ký số PAdES & Chứng thư</h3>
                <ul>
                    <li><code>certificates</code>: Chứng thư số X.509 (hỗ trợ CA & Self-signed).</li>
                    <li><code>digital_signatures</code>: Lưu trữ bản ghi ký PAdES, SHA-256 hash tệp gốc.</li>
                    <li><code>signature_verifications</code>: Nhật ký kiểm tra tính toàn vẹn chữ ký.</li>
                    <li><code>signing_delegations</code>: Giấy ủy quyền Lãnh đạo cho Trưởng phòng ký.</li>
                </ul>
            </div>
            <div class="module-box">
                <h3>👁️ 4. Phân hệ OCR & Bóc tách</h3>
                <ul>
                    <li><code>ocr_jobs</code>: Tiến trình nhận dạng văn bản (Tesseract / VietOCR).</li>
                    <li><code>ocr_results</code>: Lưu trữ song song văn bản thô (raw) và đối soát.</li>
                    <li><code>ocr_extracted_fields</code>: Bóc tách Số hiệu, Ngày, Nơi gửi, Trích yếu.</li>
                </ul>
            </div>
            <div class="module-box">
                <h3>🤝 5. Điều phối & Phối hợp phòng ban</h3>
                <ul>
                    <li><code>document_departments</code>: Phân định duy nhất 1 phòng Chủ trì & nhiều Phối hợp.</li>
                    <li><code>document_transfers</code>: Lịch sử luân chuyển thụ lý giữa các phòng.</li>
                    <li><code>document_handovers</code>: Chuỗi bàn giao vật lý cho công văn Mật/Đích danh.</li>
                    <li><code>approvals</code>: Phê duyệt theo cấp bậc (Trưởng phòng, Lãnh đạo).</li>
                </ul>
            </div>
            <div class="module-box">
                <h3>🛡️ 6. An ninh & Kiểm toán chuỗi băm</h3>
                <ul>
                    <li><code>audit_logs</code>: Nhật ký thao tác có <code>prev_hash</code> & <code>entry_hash</code> chống sửa lén.</li>
                    <li><code>role_permissions</code>: Ma trận phân quyền RBAC quản trị động.</li>
                    <li><code>user_signatures</code>: Mẫu nét ký trực quan của người dùng.</li>
                </ul>
            </div>
        </div>
    </div>

    <script>
        function switchTab(tabKey) {{
            // Cập nhật nút tab
            document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
            event.target.classList.add('active');

            // Cập nhật khung hiển thị
            document.querySelectorAll('.diagram-view').forEach(view => view.classList.remove('active'));
            document.getElementById('view-' + tabKey).classList.add('active');

            // Cập nhật đường link tải về
            const pngBtn = document.getElementById('btnPng');
            const svgBtn = document.getElementById('btnSvg');

            let baseName = 'so_do_erd_tong_quat';
            if (tabKey === 'docs') baseName = 'so_do_erd_van_ban_va_so';
            if (tabKey === 'ocr_cks') baseName = 'so_do_erd_ocr_va_chu_ky_so';

            pngBtn.href = baseName + '.png';
            pngBtn.download = baseName + '.png';
            svgBtn.href = baseName + '.svg';
            svgBtn.download = baseName + '.svg';
        }}
    </script>
</body>
</html>
"""

html_path = os.path.join(ROOT_DIR, "so_do_erd_tong_quat.html")
with open(html_path, "w", encoding="utf-8") as f:
    f.write(html_content)
print(f"[OK] Đã tạo file HTML tương tác: {html_path}")

print("=== HOÀN TẤT TẤT CẢ CÁC TỆP ERD ===")
