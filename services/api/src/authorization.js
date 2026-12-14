// Phân quyền phía server cho công văn.
//
// Bản mã hóa của "Bảng trách nhiệm theo đối tượng" trong congvan_workflows new.md
// (mục 4.3 và 5.3). Ba lớp kiểm tra, đi lần lượt:
//
//   1. VAI TRÒ  — ai được đưa hồ sơ sang trạng thái nào.
//   2. PHÒNG BAN — chỉ phòng chủ trì (công văn đến) hoặc phòng soạn thảo (công văn
//      đi) được thao tác; văn thư đơn vị và lãnh đạo làm việc trên phạm vi toàn cơ quan.
//   3. TRƯỜNG DỮ LIỆU — mỗi nhóm trường chỉ đúng vai trò được ghi, kể cả khi lần lưu
//      đó không đổi trạng thái. Hồ sơ đã ký hoặc đã kết thúc thì khóa nội dung lại.
//
// Lớp 3 là chỗ trước đây bị hổng: hàm này từng thoát sớm khi trạng thái không đổi,
// nên bất kỳ vai trò nào cũng ghi đè được mọi trường của mọi hồ sơ.

import { isSameDepartment } from "./departmentIdentity.js";

/** Vai trò được phép đưa công văn ĐẾN sang từng trạng thái */
const INBOUND_TRANSITIONS = {
  MOI_TIEP_NHAN:     ["vtdv"],
  CHO_NHAP_CHI_TIET: ["vtdv"],
  CHO_OCR:           ["vtdv"],
  DA_OCR:            ["vtdv"],
  DA_CHUYEN_XU_LY:   ["vtdv"],              // ghi sổ cấp 1 + chuyển phòng
  CHO_PHAN_CONG:     ["vtpb"],              // ghi sổ cấp 2
  DA_GIAO:           ["tp"],                // phân công chuyên viên — chờ chuyên viên nhận (CV-04)
  DANG_XU_LY:        ["tp", "ld", "cv"],    // cv nhận việc / tiếp tục sau phối hợp; tp tự nhận hoặc trả lại; ld trả lại
  CHO_PHOI_HOP:      ["cv", "tp"],          // người xử lý tạm dừng chờ đơn vị khác — phải có lý do
  CHO_DUYET_KET_QUA: ["cv"],                // chuyên viên gửi kết quả
  CHO_DUYET_LD:      ["tp"],                // trưởng phòng trình lãnh đạo
  HOAN_TAT:          ["tp", "ld"],
  LUU_TRU:           ["vtdv", "vtpb", "tp", "ld"],
  TU_CHOI:           ["ld"],
};

/** Vai trò được phép đưa công văn ĐI sang từng trạng thái */
const OUTBOUND_TRANSITIONS = {
  DU_THAO:             ["cv", "tp", "ld"],  // soạn mới hoặc bị trả lại
  CHO_DUYET_PHONG:     ["cv"],              // chuyên viên trình trưởng phòng
  CHO_DUYET_DON_VI:    ["tp"],              // trưởng phòng duyệt cấp phòng
  CHO_KY_SO:           ["ld"],              // lãnh đạo chọn nhánh điện tử
  CHO_PHAT_HANH_GIAY:  ["ld"],              // lãnh đạo chọn nhánh bản giấy
  DA_KY_SO:            ["ld", "tp"],        // TP chỉ khi được ủy quyền (kiểm tra thêm bên dưới)
  DA_PHAT_HANH:        ["vtdv"],
  DA_GUI:              ["vtdv"],
  LUU_TRU:             ["vtdv"],
};

/** Vai trò được phép TẠO MỚI công văn theo hướng */
const CREATE_ROLES = {
  INBOUND: ["vtdv"],
  OUTBOUND: ["cv", "tp", "ld"],
};

/**
 * Ai được ghi nhóm trường nào — bất kể lần lưu đó có đổi trạng thái hay không.
 * Quy tắc 5 và 10 mục 7: sổ là bản ghi gốc, kết quả xử lý gắn với người được giao.
 */
const FIELD_OWNERS = {
  // Công văn đến
  bookEntryNo:      { roles: ["vtdv"],       label: "Số sổ cấp 1" },
  deptBookEntryNo:  { roles: ["vtpb"],       label: "Số sổ cấp 2" },
  assignedDept:     { roles: ["vtdv"],       label: "Phòng chủ trì" },
  assignedStaff:    { roles: ["tp"],         label: "Cán bộ được giao" },
  deadline:         { roles: ["tp"],         label: "Hạn xử lý" },
  specialistResult: { roles: ["cv", "tp"],   label: "Kết quả xử lý" }, // tp khi tự xử lý
  ldNote:           { roles: ["ld"],         label: "Ý kiến lãnh đạo" },
  tpNote:           { roles: ["tp"],         label: "Ý kiến trưởng phòng" },
  // Công văn đi
  signer:              { roles: ["ld"],      label: "Người ký" },
  assignedSignerRole:  { roles: ["ld"],      label: "Vai trò người ký" },
  assignedSignerId:    { roles: ["ld"],      label: "Tài khoản người ký" },
  signingAuthority:    { roles: ["ld"],      label: "Thẩm quyền ký" },
  signingDelegation:   { roles: ["ld"],      label: "Bản ghi ủy quyền" },
  signMethod:          { roles: ["ld"],      label: "Hình thức phát hành" },
};

/** Trạng thái mà nội dung hồ sơ trở thành bất biến */
const SEALED_STATUSES = new Set([
  "DA_KY_SO", "DA_PHAT_HANH", "DA_GUI", "LUU_TRU", "HOAN_TAT", "TU_CHOI",
]);

/** Trường thuộc về nội dung văn bản — thứ mà chữ ký số bảo vệ */
const CONTENT_FIELDS = {
  refNo: "Số hiệu",
  title: "Trích yếu",
  content: "Nội dung",
  summary: "Tóm tắt",
  recipient: "Nơi nhận",
  type: "Loại văn bản",
  date: "Ngày ban hành",
  from: "Cơ quan gửi",
  draftVersion: "Phiên bản dự thảo",
};

/** Vai trò làm việc trên phạm vi toàn cơ quan, không giới hạn theo phòng */
const ORGANISATION_WIDE_ROLES = new Set(["vtdv", "ld"]);

/**
 * CÂU TỪ CHỐI NÓI BẰNG CHỮ CỦA MÀN HÌNH, không bằng mã nội bộ.
 *
 * Bản cũ in "Vai trò ld không có quyền chuyển công văn sang trạng thái
 * CHO_DUYET_DON_VI (chỉ tp)" — người dùng không biết ld, tp hay CHO_DUYET_DON_VI là
 * gì. Tên vai trò và nhãn trạng thái ở đây trùng với giao diện (RoleContext,
 * DocumentContext *_STATUS_LABELS), để câu lỗi và màn hình nói cùng một thứ tiếng.
 */
const TEN_VAI_TRO = {
  admin: "Quản trị viên",
  vtdv: "Văn thư đơn vị",
  vtpb: "Văn thư phòng ban",
  tp: "Trưởng phòng",
  ld: "Lãnh đạo đơn vị",
  cv: "Chuyên viên",
};

const TEN_TRANG_THAI = {
  INBOUND: {
    MOI_TIEP_NHAN: "Mới tiếp nhận",
    CHO_NHAP_CHI_TIET: "Chờ nhập chi tiết",
    CHO_OCR: "Chờ OCR",
    DA_OCR: "Đã OCR",
    DA_CHUYEN_XU_LY: "Chờ ghi sổ cấp 2",
    CHO_PHAN_CONG: "Chờ Trưởng phòng phân công",
    DA_GIAO: "Đã giao, chờ Chuyên viên nhận",
    DANG_XU_LY: "Đang xử lý",
    CHO_PHOI_HOP: "Chờ phối hợp",
    CHO_DUYET_KET_QUA: "Chờ Trưởng phòng duyệt kết quả",
    CHO_DUYET_LD: "Chờ Lãnh đạo duyệt kết quả",
    HOAN_TAT: "Hoàn tất",
    LUU_TRU: "Lưu trữ",
    TU_CHOI: "Từ chối",
  },
  OUTBOUND: {
    DU_THAO: "Dự thảo",
    CHO_DUYET_PHONG: "Chờ duyệt phòng",
    CHO_DUYET_DON_VI: "Chờ duyệt đơn vị",
    CHO_KY_SO: "Chờ ký số",
    CHO_PHAT_HANH_GIAY: "Chờ phát hành giấy",
    DA_KY_SO: "Đã ký số",
    DA_PHAT_HANH: "Đã phát hành",
    DA_GUI: "Đã gửi",
    LUU_TRU: "Lưu trữ",
  },
};

const tenVaiTro = role => TEN_VAI_TRO[role] || role;
const cacVaiTro = roles => roles.map(tenVaiTro).join(", ");
export const tenTrangThai = (direction, status) => TEN_TRANG_THAI[direction]?.[status] || status;
const loaiCongVan = direction => (direction === "INBOUND" ? "công văn đến" : "công văn đi");

/**
 * Ai đang gửi yêu cầu — TÊN TÀI KHOẢN kèm vai trò, lấy từ thẻ.
 *
 * Có tên thì lỗi "thẻ của người này đi trên màn hình của người kia" nhìn câu là
 * thấy: màn hình Trưởng phòng mà câu báo "Tài khoản Nguyễn Văn A (Lãnh đạo đơn
 * vị)" thì không phải lỗi phân quyền, mà là trình duyệt đang giữ phiên khác.
 */
export function nguoiGoi(user) {
  const ten = user?.name || user?.username;
  return ten ? `Tài khoản ${ten} (${tenVaiTro(user.role)})` : tenVaiTro(user?.role);
}

export class AuthorizationError extends Error {
  constructor(message) {
    super(message);
    this.name = "AuthorizationError";
  }
}

/** So sánh hai giá trị đến từ database và từ request, coi rỗng/null/undefined là như nhau */
function sameValue(left, right) {
  if (typeof left === "string" && typeof right === "string") {
    return left.toLowerCase() === right.toLowerCase();
  }
  if (left === null || left === undefined || left === "") {
    return right === null || right === undefined || right === "";
  }
  if (typeof left === "object" || typeof right === "object") {
    return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
  }
  return String(left) === String(right);
}

/** Đọc giá trị hiện tại của một trường nghiệp vụ từ hàng database */
function currentValue(existingRow, field) {
  const COLUMN = {
    bookEntryNo: "book_entry_no",
    deptBookEntryNo: "dept_book_entry_no",
    assignedDept: "assigned_dept_name",
    assignedStaff: "assigned_staff_name",
    deadline: "deadline_text",
    specialistResult: "specialist_result",
    ldNote: "ld_note",
    tpNote: "tp_note",
    signer: "signer_name",
    assignedSignerRole: "signer_role_code",
    assignedSignerId: "signer_app_user_id",
    signingAuthority: "signing_authority",
    signingDelegation: "signing_delegation",
    signMethod: "sign_method",
    refNo: "code_number",
    title: "title_summary",
    content: "content_text",
    summary: "summary_text",
    recipient: "recipient_name",
    type: "doc_type_name",
    date: "date_text",
    from: "sender_name",
    draftVersion: "draft_version",
  };
  const value = existingRow[COLUMN[field]];
  // `signing_authority` được lưu viết hoa; đưa về cùng dạng để so sánh không báo
  // thay đổi giả khi giao diện gửi lại đúng giá trị cũ
  if (field === "signingAuthority" && typeof value === "string") return value.toLowerCase();
  return value;
}

/**
 * Lớp 2 — phạm vi phòng ban.
 * Văn thư đơn vị và Lãnh đạo làm việc trên toàn cơ quan. Các vai trò còn lại chỉ
 * được thao tác trên hồ sơ đã chuyển về phòng mình (đến) hoặc do phòng mình soạn (đi).
 */
function assertDepartmentScope(user, direction, existingRow) {
  if (ORGANISATION_WIDE_ROLES.has(user.role)) return;

  const documentDept = direction === "INBOUND"
    ? existingRow.assigned_dept_name
    : existingRow.drafting_dept_name;

  // Hồ sơ chưa gắn phòng nào thì chưa thuộc phạm vi của vai trò cấp phòng
  if (!documentDept) {
    throw new AuthorizationError("Công văn chưa được chuyển về phòng ban nào");
  }
  if (!isSameDepartment(documentDept, user.dept)) {
    throw new AuthorizationError(
      `Công văn thuộc ${documentDept}, không thuộc phạm vi xử lý của ${user.dept || "tài khoản này"}`,
    );
  }
}

/**
 * Lớp 3 — quyền ghi theo từng trường.
 * Chạy cho MỌI lần lưu, kể cả khi trạng thái không đổi.
 */
function assertFieldPermissions(user, direction, existingRow, incoming) {
  const isSealed = SEALED_STATUSES.has(existingRow.current_status);

  // Hồ sơ đã ký/đã kết thúc: nội dung văn bản là bất biến
  if (isSealed) {
    for (const [field, label] of Object.entries(CONTENT_FIELDS)) {
      if (field in incoming && !sameValue(currentValue(existingRow, field), incoming[field])) {
        throw new AuthorizationError(
          `Không được sửa "${label}" của văn bản đã ở trạng thái "${tenTrangThai(direction, existingRow.current_status)}"`,
        );
      }
    }
  }

  // Chữ ký số chỉ được đặt bởi chính người ký ở bước ký, không bao giờ được xoá qua API
  const hadSignature = Boolean(existingRow.digital_signature);
  const keepsSignature = Boolean(incoming.digitalSignature);
  if (hadSignature && !keepsSignature) {
    throw new AuthorizationError("Không được xoá chữ ký số của văn bản đã ký");
  }
  if (hadSignature && keepsSignature
      && !sameValue(existingRow.digital_signature, incoming.digitalSignature)) {
    throw new AuthorizationError("Không được thay đổi bản ghi chữ ký số đã có");
  }

  // Từng nhóm trường nghiệp vụ chỉ đúng vai trò sở hữu mới ghi được
  for (const [field, owner] of Object.entries(FIELD_OWNERS)) {
    if (!(field in incoming)) continue;
    if (sameValue(currentValue(existingRow, field), incoming[field])) continue;
    if (!owner.roles.includes(user.role)) {
      throw new AuthorizationError(
        `${nguoiGoi(user)} không được ghi "${owner.label}" — trường này dành cho ${cacVaiTro(owner.roles)}`,
      );
    }
  }
}

/**
 * Kiểm tra quyền thực hiện một thay đổi trên công văn.
 * @param {{role: string, name: string, dept?: string}} user người dùng lấy từ JWT
 * @param {"INBOUND"|"OUTBOUND"} direction
 * @param {object|null} existing hàng hiện tại trong database (null nếu tạo mới)
 * @param {object} incoming công văn frontend gửi lên
 * @throws {AuthorizationError} khi không đủ thẩm quyền
 */
export function assertCanSaveDocument(user, direction, existing, incoming) {
  const role = user.role;

  // Quản trị viên không xử lý công văn nghiệp vụ (quy tắc mục 1 tài liệu workflow)
  if (role === "admin") {
    throw new AuthorizationError("Quản trị viên không trực tiếp xử lý công văn nghiệp vụ");
  }

  if (!existing) {
    if (!CREATE_ROLES[direction].includes(role)) {
      throw new AuthorizationError(`${nguoiGoi(user)} không được tạo ${loaiCongVan(direction)}`);
    }
    return;
  }

  assertDepartmentScope(user, direction, existing);

  // KIỂM BƯỚC CHUYỂN TRƯỚC, kiểm từng trường sau.
  //
  // Bản cũ làm ngược lại, nên CÙNG MỘT nút ra HAI câu lỗi tuỳ người dùng có gõ ý
  // kiến hay không: gõ thì vấp "không được ghi Ý kiến trưởng phòng", để trống thì
  // vấp "không có quyền chuyển sang CHO_DUYET_DON_VI". Bên kiểm thử ghi nhận là
  // thông báo lỗi không thống nhất — và đúng là vậy. Người bấm nút muốn làm một
  // BƯỚC; không được làm bước đó thì câu trả lời phải nói về bước đó, trước tiên.
  const targetStatus = incoming.current_status;
  const doiTrangThai = targetStatus !== existing.current_status;
  if (doiTrangThai) {
    const table = direction === "INBOUND" ? INBOUND_TRANSITIONS : OUTBOUND_TRANSITIONS;
    const allowed = table[targetStatus];
    if (!allowed) {
      throw new AuthorizationError(`Trạng thái không hợp lệ: ${targetStatus}`);
    }
    if (!allowed.includes(role)) {
      throw new AuthorizationError(
        `${nguoiGoi(user)} không được chuyển ${loaiCongVan(direction)} sang "${tenTrangThai(direction, targetStatus)}" — bước này dành cho ${cacVaiTro(allowed)}`,
      );
    }
  }

  assertFieldPermissions(user, direction, existing, incoming);

  // Không đổi trạng thái: đã qua kiểm tra phòng ban và quyền ghi từng trường ở trên
  if (!doiTrangThai) return;

  // Chuyên viên chỉ đụng được hồ sơ giao cho CHÍNH MÌNH, và chỉ vào "đang xử lý" theo
  // hai ngả: nhận việc vừa giao, hoặc tiếp tục sau phối hợp. Giao diện đã lọc, nhưng
  // gọi thẳng API thì một chuyên viên cùng phòng vẫn nhận được việc của người khác.
  if (direction === "INBOUND" && role === "cv") {
    if (existing.assigned_staff_name && existing.assigned_staff_name !== user.name) {
      throw new AuthorizationError(`Hồ sơ này giao cho ${existing.assigned_staff_name}, không phải bạn`);
    }
    if (targetStatus === "DANG_XU_LY" && !["DA_GIAO", "CHO_PHOI_HOP"].includes(existing.current_status)) {
      throw new AuthorizationError("Chuyên viên chỉ nhận nhiệm vụ đã được giao, hoặc tiếp tục sau khi phối hợp");
    }
  }
  // Trưởng phòng trình thẳng Lãnh đạo từ "đang xử lý" chỉ khi chính mình là người xử
  // lý; việc của chuyên viên phải qua bước duyệt kết quả ở cấp phòng.
  if (direction === "INBOUND" && role === "tp" && targetStatus === "CHO_DUYET_LD"
      && existing.current_status === "DANG_XU_LY" && existing.assigned_staff_name !== user.name) {
    throw new AuthorizationError("Kết quả do chuyên viên xử lý phải qua bước duyệt kết quả trước khi trình Lãnh đạo");
  }

  // Quy tắc số 5: sổ cấp 2 tham chiếu sổ cấp 1, không thể ghi trước
  if (direction === "INBOUND" && targetStatus === "CHO_PHAN_CONG" && !existing.book_entry_no) {
    throw new AuthorizationError("Chưa có số sổ cấp 1 để tham chiếu — không thể ghi sổ cấp 2");
  }

  // Quy tắc số 8: chỉ đúng người được giao mới được ký.
  // Thiếu một trong hai trường vai trò/người ký thì không ai được ký.
  if (direction === "OUTBOUND" && targetStatus === "DA_KY_SO") {
    const assignedRole = existing.signer_role_code;
    const assignedSigner = existing.signer_name;
    if (!assignedRole || !assignedSigner) {
      throw new AuthorizationError("Văn bản chưa được giao người ký cụ thể — không thể ký");
    }
    if (assignedRole !== role) {
      throw new AuthorizationError(`Văn bản được giao cho ${tenVaiTro(assignedRole)} ký, không phải ${tenVaiTro(role)}`);
    }
    if (assignedSigner !== user.name) {
      throw new AuthorizationError(`Văn bản được giao cho ${assignedSigner} ký, không phải ${user.name}`);
    }
    // Trưởng phòng chỉ ký khi có bản ghi ủy quyền còn hiệu lực (quy tắc số 13)
    if (role === "tp") {
      const delegation = existing.signing_delegation;
      if (!delegation || delegation.status !== "active") {
        throw new AuthorizationError("Trưởng phòng chỉ được ký khi có ủy quyền đang hiệu lực");
      }
    }
  }
}

/**
 * Hồ sơ này có thuộc phạm vi được đọc của người dùng không.
 *
 * Lọc bằng JavaScript thay vì mệnh đề SQL vì tên phòng ban trong dữ liệu nghiệp vụ
 * là chuỗi người dùng nhập ("Phòng CNTT", "CNTT", "Phòng Công nghệ thông tin") —
 * cần đi qua bộ chuẩn hóa bí danh mới so khớp đúng. Với quy mô một đơn vị thì chi
 * phí không đáng kể; nếu sau này dữ liệu lớn lên thì nên chuẩn hóa phòng ban thành
 * khóa ngoại rồi lọc thẳng trong SQL.
 *
 * @param {{role: string, name: string, dept?: string}} user
 * @param {object} doc công văn đã ánh xạ sang mô hình ứng dụng
 * @param {"inbound"|"outbound"} direction
 */
export function canReadDocument(user, doc, direction) {
  // Người được gửi ĐÍCH DANH luôn thấy hồ sơ của mình, không phụ thuộc phòng ban
  // hay việc có được phân công hay không.
  //
  // Thiếu nhánh này thì công văn đích danh gửi cho một chuyên viên rơi vào đúng
  // nghịch cảnh: mọi người khác đều thấy (dù nội dung bị che), riêng người được gửi
  // thì không — vì luật cũ xét chuyên viên theo `assignedStaff`, mà phong bì đích
  // danh thì không đi qua bước phân công nào cả.
  if (direction === "inbound" && doc.isAddresseeOnly && laNguoiNhanDichDanh(user, doc)) return true;

  // Quản trị viên xem được toàn hệ thống để tra cứu và hậu kiểm, nhưng không thao tác
  if (user.role === "admin" || ORGANISATION_WIDE_ROLES.has(user.role)) return true;

  if (user.role === "cv") {
    // Chuyên viên: việc được giao, và công văn đi do chính mình soạn
    if (direction === "inbound") return doc.assignedStaff === user.name;
    return doc.author === user.name || isSameDepartment(doc.draftingDept, user.dept);
  }

  // Văn thư phòng ban và trưởng phòng: phạm vi phòng mình
  const documentDept = direction === "inbound" ? doc.assignedDept : doc.draftingDept;
  return isSameDepartment(documentDept, user.dept);
}

/**
 * Người này có phải người được gửi ĐÍCH DANH không.
 *
 * So bằng id người dùng là chính; chỉ lùi về so tên khi hồ sơ chưa gắn được id —
 * công văn đích danh có thể gửi cho người chưa có tài khoản, văn thư nhập tên tay.
 * So tên là cách yếu hơn (trùng tên là có thật) nên chỉ dùng khi không còn cách nào,
 * và phải so sau khi chuẩn hoá khoảng trắng lẫn chữ hoa thường.
 */
/**
 * Hồ sơ đích danh mà không có người nhận là hồ sơ KHÔNG AI MỞ ĐƯỢC.
 *
 * `laNguoiNhanDichDanh` trả false với mọi người khi thiếu cả id lẫn tên; cộng với cờ
 * đích danh, tệp và nội dung bị che với tất cả — kể cả người lẽ ra phải nhận. Giao
 * diện đã chặn ở màn tiếp nhận, nhưng gọi thẳng API vẫn tạo ra được, nên chốt ở đây.
 *
 * @returns câu lỗi cho người dùng, hoặc null nếu hợp lệ
 */
export function loiDichDanh(doc) {
  if (!doc?.isAddresseeOnly) return null;
  if (doc.addresseeUserId) return null;
  if (typeof doc.addresseeName === "string" && doc.addresseeName.trim()) return null;
  return "Công văn đánh dấu gửi đích danh nhưng chưa có người nhận — chọn người nhận hoặc bỏ đánh dấu đích danh";
}

/**
 * Hạn xử lý MỚI không được nằm trong quá khứ.
 *
 * CHỈ kiểm khi hạn ĐỔI so với hàng đang có, và chỉ với hồ sơ đã tồn tại. Hồ sơ quá
 * hạn vẫn phải được chuyên viên gửi kết quả, trưởng phòng duyệt — mà mỗi lần lưu
 * giao diện gửi lại cả hạn cũ; chặn mọi lần lưu mang hạn quá khứ là khóa cứng hồ sơ
 * đúng lúc nó cần được xử lý nhất. Lúc tạo mới không kiểm: đó là đường nhập tồn từ
 * sổ giấy, hạn trong đó có thể đã qua từ lâu.
 *
 * `homNay` truyền vào được để kiểm thử không phụ thuộc ngày chạy.
 * @returns câu lỗi cho người dùng, hoặc null nếu hợp lệ
 */
export function loiHanXuLy(incoming, existingRow, homNay = new Date()) {
  if (!existingRow || !incoming || !("deadline" in incoming)) return null;
  const moi = incoming.deadline;
  if (moi === null || moi === undefined || moi === "") return null;
  if (sameValue(existingRow.deadline_text, moi)) return null;
  const ngay = docNgayDdMmYyyy(String(moi));
  if (!ngay) return `Hạn xử lý "${moi}" phải theo dạng dd/mm/yyyy và có trong lịch`;
  const dauHomNay = new Date(homNay.getFullYear(), homNay.getMonth(), homNay.getDate()).getTime();
  if (ngay.getTime() < dauHomNay) {
    return `Hạn xử lý ${moi} đã qua — hạn mới phải từ hôm nay trở đi`;
  }
  return null;
}

/** Đọc dd/mm/yyyy khắt khe: đúng lịch, đủ bốn chữ số năm. Sai thì null, không đoán. */
function docNgayDdMmYyyy(chuoi) {
  const m = /^\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})\s*$/.exec(chuoi);
  if (!m) return null;
  const ngay = Number(m[1]);
  const thang = Number(m[2]);
  const nam = Number(m[3]);
  if (thang < 1 || thang > 12 || ngay < 1 || ngay > new Date(nam, thang, 0).getDate()) return null;
  return new Date(nam, thang - 1, ngay);
}

/**
 * Lỗi NGHIỆP VỤ của một lần đổi trạng thái (không phải quyền): câu lỗi hoặc null.
 *
 * Chờ phối hợp phải có lý do — Trưởng phòng cần biết hồ sơ của phòng mình dừng vì
 * ai. Lý do nằm ở ghi chú của bước workflow vừa thêm (List bug P2 #8).
 */
export function loiChuyenTrangThai(incoming, existingRow) {
  if (!incoming || !existingRow) return null;
  if (incoming.current_status === "CHO_PHOI_HOP" && existingRow.current_status !== "CHO_PHOI_HOP") {
    const buoc = Array.isArray(incoming.workflow) ? incoming.workflow[incoming.workflow.length - 1] : null;
    if (!buoc || typeof buoc.note !== "string" || !buoc.note.trim()) {
      return "Chuyển Chờ phối hợp phải ghi lý do — Trưởng phòng cần biết hồ sơ dừng vì ai";
    }
  }
  return null;
}

export function laNguoiNhanDichDanh(user, doc) {
  if (!user) return false;
  if (doc.addresseeUserId) return String(doc.addresseeUserId) === String(user.sub);
  if (!doc.addresseeName) return false;
  const gon = s => String(s || "").trim().toLocaleLowerCase("vi").replace(/\s+/g, " ");
  return gon(doc.addresseeName) === gon(user.name);
}

/**
 * Che nội dung công văn đích danh với người không phải người được gửi.
 *
 * KHÔNG giấu cả hồ sơ: văn thư vẫn phải thấy nó tồn tại để theo dõi chuỗi bàn giao,
 * và sổ công văn đến phải liên tục — một số đến biến mất khỏi sổ còn khó giải thích
 * hơn nhiều so với một dòng "nội dung chỉ người nhận được xem".
 *
 * Che đúng phần NỘI DUNG: toàn văn, khối thể thức, trường bóc tách, và tệp gốc.
 * Giữ lại số đến, ngày, nơi gửi, người nhận và trạng thái bàn giao — đó là phần
 * nghiệp vụ văn thư cần để làm việc, và vốn đã in trên ngoài phong bì.
 *
 * `noiDungBiChe` để giao diện nói rõ vì sao trống, thay vì hiện một hồ sơ rỗng
 * trông như lỗi dữ liệu.
 */
export function cheNoiDungDichDanh(user, doc) {
  if (!doc?.isAddresseeOnly || laNguoiNhanDichDanh(user, doc)) return doc;
  return {
    ...doc,
    contentText: undefined,
    contentLayout: undefined,
    ocrFields: undefined,
    fileId: undefined,
    fileName: undefined,
    fileSize: undefined,
    noiDungBiChe: true,
  };
}

/** Chặn truy cập theo vai trò cho các endpoint quản trị */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({ error: `Chức năng này chỉ dành cho ${cacVaiTro(roles)}` });
    }
    next();
  };
}

/**
 * Trạng thái của bản ghi ủy quyền là của MÁY CHỦ, không phải của trình duyệt.
 *
 * "Đã dùng" được đánh dấu lúc ghi chữ ký (tuyến /signatures), ngay trong giao
 * dịch ghi sổ. Lượt lưu hồ sơ đến sau đó gửi lại bản ghi trình duyệt đang giữ:
 * hoặc vẫn "còn hiệu lực" vì chưa tải lại, hoặc tự đặt "đã dùng" như bản giao
 * diện cũ. Cả hai đều không phải thay đổi mà Trưởng phòng ký theo ủy quyền được
 * ghi (trường này chỉ Lãnh đạo sở hữu), nên so từng ký tự là lượt lưu bị 403 dù
 * chữ ký đã vào sổ: hồ sơ kẹt ở "chờ ký", nút ký vẫn sáng, bấm lại thì máy chủ
 * từ chối (List bug P2 #26).
 *
 * Cùng số giấy ủy quyền và trạng thái gửi lên là còn hiệu lực/đã dùng thì lấy
 * đúng bản máy chủ đang giữ. Đổi sang trạng thái khác (thu hồi) hay đổi sang giấy
 * khác vẫn đi qua kiểm quyền như thường — đó mới là thay đổi thật.
 */
export function dongBoUyQuyen(existingRow, incoming) {
  const cu = existingRow?.signing_delegation;
  const moi = incoming?.signingDelegation;
  if (!cu?.authorizationRef || !moi || moi.authorizationRef !== cu.authorizationRef) return incoming;
  if (!["active", "consumed"].includes(moi.status)) return incoming;
  return { ...incoming, signingDelegation: cu };
}
