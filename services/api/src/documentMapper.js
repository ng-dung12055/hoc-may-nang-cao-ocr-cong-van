// Ánh xạ giữa mô hình công văn của ứng dụng (InboundDoc/OutboundDoc) và bảng
// `documents` trong PostgreSQL. Giữ nguyên hình dạng dữ liệu mà frontend đang dùng
// để không phải sửa lại toàn bộ màn hình khi chuyển từ localStorage sang database.

const asDate = (text) => {
  if (!text) return null;
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(text).trim());
  if (!match) return null;
  const [, day, month, year] = match;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
};

/** Công văn đến/đi (JS) -> hàng trong bảng documents */
export function toRow(doc, direction) {
  const isInbound = direction === "INBOUND";
  return {
    app_id: doc.id,
    code_number: doc.refNo,
    title_summary: doc.title,
    // Công văn đi: nội dung do người soạn gõ (doc.content).
    // Công văn đến: toàn văn do OCR nhận dạng (doc.contentText). Trước đây chỉ
    // đọc doc.content nên mỗi lần ghi sổ/phân công là cột này bị đặt lại null —
    // toàn văn OCR ghi xong liền bị xóa ở thao tác nghiệp vụ kế tiếp.
    content_text: doc.content ?? doc.contentText ?? null,
    // Khối thể thức do OCR phân vùng theo toạ độ — dựng lại đúng hình công văn
    // mà không phải đoán bố cục từ chữ, vốn sập khi OCR đọc trượt chữ mốc.
    content_layout: doc.contentLayout ? JSON.stringify(doc.contentLayout) : null,
    // Nội dung vào hệ thống bằng đường nào: lấy thẳng lớp chữ, OCR, hay gõ tay.
    // Ba đường cho ba mức tin cậy khác hẳn nhau mà nhìn bản ghi thì không phân biệt
    // được — xem chú thích ở 02_nang_cap.sql.
    processing_method: doc.processingMethod ?? null,
    pages_direct_text: doc.pagesDirectText ?? null,
    pages_total: doc.pagesTotal ?? null,
    // Kết quả xác minh chữ ký số của tệp đến, chốt tại lúc tiếp nhận
    pades_status: doc.padesStatus ?? null,
    pades_signer: doc.padesSigner ?? null,
    pades_ca: doc.padesCa ?? null,
    pades_note: doc.padesNote ?? null,
    // Bản OCR THÔ giữ nguyên như máy đọc ra; content_text là bản văn thư đã sửa
    content_text_raw: doc.contentTextRaw ?? null,
    content_edited_by: doc.contentEditedBy ?? null,
    content_edited_at: doc.contentEditedAt ?? null,
    // Đích danh: gửi cho ĐÚNG một người, khác với độ mật của nội dung
    is_addressee_only: doc.isAddresseeOnly ?? false,
    addressee_name: doc.addresseeName ?? null,
    addressee_user_id: doc.addresseeUserId ?? null,
    envelope_no: doc.envelopeNo ?? null,
    seal_status: doc.sealStatus ?? null,
    delivered_by: doc.deliveredBy ?? null,
    document_direction: direction,
    current_status: doc.current_status,
    doc_type_name: doc.type ?? null,
    priority_code: doc.priority ?? null,
    confidentiality_code: doc.confidentiality ?? null,
    sender_name: isInbound ? doc.from ?? null : null,
    author_name: isInbound ? null : doc.author ?? null,
    recipient_name: isInbound ? null : doc.recipient ?? null,
    summary_text: doc.summary ?? null,
    issue_date: asDate(doc.issueDate || doc.date),
    received_date: asDate(doc.receivedDate),
    date_text: doc.date ?? null,
    received_date_text: doc.receivedDate ?? null,
    issue_date_text: doc.issueDate ?? null,
    deadline_text: doc.deadline ?? null,
    book_entry_no: doc.bookEntryNo ?? null,
    dept_book_entry_no: doc.deptBookEntryNo ?? null,
    assigned_dept_name: doc.assignedDept ?? null,
    assigned_staff_name: doc.assignedStaff ?? null,
    drafting_dept_name: doc.draftingDept ?? null,
    specialist_result: doc.specialistResult ?? null,
    tp_note: doc.tpNote ?? null,
    ld_note: doc.ldNote ?? null,
    intake_mode: doc.intakeMode ?? null,
    sign_method: doc.signMethod ?? null,
    signer_name: doc.signer ?? null,
    signed_at_text: doc.signedAt ?? null,
    certificate_serial: doc.certificateSerial ?? null,
    signature_status: doc.signatureStatus ?? null,
    signer_role_code: doc.assignedSignerRole ?? null,
    signer_app_user_id: doc.assignedSignerId ?? null,
    signing_authority: doc.signingAuthority ? doc.signingAuthority.toUpperCase() : null,
    draft_version: doc.draftVersion ?? null,
    ocr_confidence: doc.ocrConfidence ?? null,
    ocr_fields: doc.ocrFields ? JSON.stringify(doc.ocrFields) : null,
    file_name: doc.fileName ?? null,
    file_size: doc.fileSize ?? null,
    original_file_id: doc.fileId ?? null,
    digital_signature: doc.digitalSignature ? JSON.stringify(doc.digitalSignature) : null,
    signature_verification: doc.lastSignatureVerification ? JSON.stringify(doc.lastSignatureVerification) : null,
    signing_delegation: doc.signingDelegation ? JSON.stringify(doc.signingDelegation) : null,
    attachments: doc.attachments ? JSON.stringify(doc.attachments) : null,
    extra_flags: JSON.stringify({
      digitalSignatureVerified: doc.digitalSignatureVerified ?? null,
      electronicSealApplied: doc.electronicSealApplied ?? null,
      paperOriginalVerified: doc.paperOriginalVerified ?? null,
    }),
  };
}

/** Hàng trong bảng documents (+ lịch sử) -> công văn đến/đi cho frontend */
export function fromRow(row, workflow) {
  const flags = row.extra_flags || {};
  const base = {
    id: row.app_id,
    refNo: row.code_number,
    title: row.title_summary,
    date: row.date_text || "",
    type: row.doc_type_name || "Công văn",
    current_status: row.current_status,
    workflow: workflow || [],
    confidentiality: row.confidentiality_code || undefined,
  };

  if (row.document_direction === "INBOUND") {
    return {
      ...base,
      from: row.sender_name || "",
      receivedDate: row.received_date_text || undefined,
      priority: row.priority_code || "thuong",
      bookEntryNo: row.book_entry_no || undefined,
      deptBookEntryNo: row.dept_book_entry_no || undefined,
      assignedDept: row.assigned_dept_name || undefined,
      assignedStaff: row.assigned_staff_name || undefined,
      deadline: row.deadline_text || undefined,
      specialistResult: row.specialist_result || undefined,
      ldNote: row.ld_note || undefined,
      ocrConfidence: row.ocr_confidence !== null && row.ocr_confidence !== undefined ? Number(row.ocr_confidence) : undefined,
      ocrFields: row.ocr_fields || undefined,
      contentText: row.content_text || undefined,
      contentLayout: row.content_layout || undefined,
      processingMethod: row.processing_method || undefined,
      pagesDirectText: row.pages_direct_text !== null && row.pages_direct_text !== undefined ? Number(row.pages_direct_text) : undefined,
      pagesTotal: row.pages_total !== null && row.pages_total !== undefined ? Number(row.pages_total) : undefined,
      padesStatus: row.pades_status || undefined,
      padesSigner: row.pades_signer || undefined,
      padesCa: row.pades_ca || undefined,
      padesNote: row.pades_note || undefined,
      contentTextRaw: row.content_text_raw || undefined,
      contentEditedBy: row.content_edited_by || undefined,
      contentEditedAt: row.content_edited_at || undefined,
      extensionStatus: row.extension_status || undefined,
      extensionDays: row.extension_days ?? undefined,
      extensionReason: row.extension_reason || undefined,
      // Ai xin — giao diện cần biết để KHÔNG hiện nút duyệt cho chính người xin.
      extensionRequestedBy: row.extension_requested_by || undefined,
      extensionDecidedBy: row.extension_decided_by || undefined,
      isAddresseeOnly: row.is_addressee_only || undefined,
      addresseeName: row.addressee_name || undefined,
      addresseeUserId: row.addressee_user_id || undefined,
      envelopeNo: row.envelope_no || undefined,
      sealStatus: row.seal_status || undefined,
      deliveredBy: row.delivered_by || undefined,
      handovers: row.handovers || undefined,
      fileName: row.file_name || undefined,
      fileSize: row.file_size ? Number(row.file_size) : undefined,
      fileId: row.original_file_id || undefined,
      intakeMode: row.intake_mode || undefined,
    };
  }

  return {
    ...base,
    author: row.author_name || "",
    recipient: row.recipient_name || "",
    summary: row.summary_text || "",
    content: row.content_text || undefined,
    attachments: row.attachments || undefined,
    draftVersion: row.draft_version || undefined,
    draftingDept: row.drafting_dept_name || undefined,
    bookEntryNo: row.book_entry_no || undefined,
    issueDate: row.issue_date_text || undefined,
    signer: row.signer_name || undefined,
    assignedSignerRole: row.signer_role_code || undefined,
    assignedSignerId: row.signer_app_user_id || undefined,
    signingAuthority: row.signing_authority ? row.signing_authority.toLowerCase() : undefined,
    signingDelegation: row.signing_delegation || undefined,
    signedAt: row.signed_at_text || undefined,
    certificateSerial: row.certificate_serial || undefined,
    signatureStatus: row.signature_status || undefined,
    // Thu hồi / đính chính / thay thế bản đã phát hành
    recallStatus: row.recall_status || undefined,
    recallReason: row.recall_reason || undefined,
    recalledAt: row.recalled_at || undefined,
    recalledBy: row.recalled_by || undefined,
    digitalSignature: row.digital_signature || undefined,
    lastSignatureVerification: row.signature_verification || undefined,
    digitalSignatureVerified: flags.digitalSignatureVerified ?? undefined,
    paperOriginalVerified: flags.paperOriginalVerified ?? undefined,
    electronicSealApplied: flags.electronicSealApplied ?? undefined,
    priority: row.priority_code || undefined,
    tpNote: row.tp_note || undefined,
    ldNote: row.ld_note || undefined,
    signMethod: row.sign_method || undefined,
  };
}

/** Sinh câu INSERT ... ON CONFLICT (app_id) DO UPDATE cho một hàng */
export function buildUpsert(row) {
  const columns = Object.keys(row);
  const values = columns.map(column => row[column]);
  const placeholders = columns.map((_, index) => `$${index + 1}`);
  const updates = columns
    .filter(column => column !== "app_id")
    .map(column => `${column} = EXCLUDED.${column}`);
  const sql = `
    INSERT INTO documents (${columns.join(", ")})
    VALUES (${placeholders.join(", ")})
    ON CONFLICT (app_id) DO UPDATE SET ${updates.join(", ")}, updated_at = now()
    RETURNING id`;
  return { sql, values };
}
