// Sinh file PDF của công văn đã ký số.
//
// Trước đây bản "đã ký" chỉ là khối HTML trên màn hình — không phải hiện vật lưu trữ.
// Ở đây máy chủ tạo PDF thật, nhúng khối chữ ký gồm: người ký, thời điểm, serial
// chứng thư, thuật toán, giá trị băm SHA-256 của nội dung và chữ ký RSA (base64).
// File PDF được lưu vào document_files với file_role = 'SIGNED' và trở thành bản
// phát hành chính thức (documents.issued_file_id).
//
// Giới hạn đã biết: đây là chữ ký "hiển thị + đối chứng" (visible signature) chứ chưa
// phải chữ ký PAdES nhúng trong cấu trúc PDF. Nâng cấp PAdES cần chứng thư do CA
// công cộng cấp và thư viện ký PDF chuyên dụng — xem README mục hạn chế.

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import fs from "node:fs/promises";

const FONT_REGULAR = process.env.PDF_FONT_REGULAR || "/usr/share/fonts/dejavu/DejaVuSerif.ttf";
const FONT_BOLD = process.env.PDF_FONT_BOLD || "/usr/share/fonts/dejavu/DejaVuSerif-Bold.ttf";

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 56;
const BODY_SIZE = 11.5;
const LINE_HEIGHT = 17;

/** Ngắt dòng theo bề rộng thực đo bằng font đã nhúng */
function wrapText(text, font, size, maxWidth) {
  const lines = [];
  for (const paragraph of String(text ?? "").split("\n")) {
    if (!paragraph.trim()) { lines.push(""); continue; }
    let current = "";
    for (const word of paragraph.split(/\s+/)) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

/**
 * @param {object} doc công văn đi (refNo, title, recipient, content/summary, author...)
 * @param {object} signature bản ghi chữ ký số (contentHashSha256, signatureB64, ...)
 * @returns {Promise<Uint8Array>} nội dung file PDF
 */
/**
 * Thời điểm ký in trên bản phát hành.
 * Bắt buộc ép múi giờ Việt Nam: container chạy giờ UTC nên `toLocaleString("vi-VN")`
 * trần in ra sớm 7 tiếng — sai lệch trên một hiện vật pháp lý là không chấp nhận được.
 */
function formatSignedAt(signature, doc) {
  if (!signature?.signedAtIso) return doc.signedAt || "—";
  return new Date(signature.signedAtIso).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
}

/**
 * @param {object} doc công văn đi
 * @param {object} signature bản ghi chữ ký số
 * @param {{ orgName?: string }} [options] tham số vận hành đọc từ `system_settings`
 */
export async function buildSignedPdf(doc, signature, options = {}) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);

  let regular;
  let bold;
  try {
    regular = await pdf.embedFont(await fs.readFile(FONT_REGULAR), { subset: true });
    bold = await pdf.embedFont(await fs.readFile(FONT_BOLD), { subset: true });
  } catch {
    // Thiếu font hệ thống: quay về font chuẩn (mất dấu tiếng Việt) thay vì hỏng hoàn toàn
    regular = await pdf.embedFont(StandardFonts.TimesRoman);
    bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  }

  pdf.setTitle(`${doc.refNo} — ${doc.title}`);
  pdf.setSubject(doc.summary || doc.title);
  pdf.setAuthor(signature?.signerName || doc.author || "");
  pdf.setProducer("Hệ thống quản lý công văn (QLCV-OCR-CKS)");
  pdf.setCreationDate(new Date());

  let page = pdf.addPage([A4.width, A4.height]);
  let cursorY = A4.height - MARGIN;
  const contentWidth = A4.width - MARGIN * 2;

  const newPageIfNeeded = (needed) => {
    if (cursorY - needed < MARGIN + 40) {
      page = pdf.addPage([A4.width, A4.height]);
      cursorY = A4.height - MARGIN;
    }
  };

  const drawLine = (text, { font = regular, size = BODY_SIZE, align = "left", color = rgb(0.1, 0.1, 0.1), gap = LINE_HEIGHT } = {}) => {
    newPageIfNeeded(gap);
    const width = font.widthOfTextAtSize(text, size);
    let x = MARGIN;
    if (align === "center") x = (A4.width - width) / 2;
    if (align === "right") x = A4.width - MARGIN - width;
    page.drawText(text, { x, y: cursorY, size, font, color });
    cursorY -= gap;
  };

  const drawParagraph = (text, options = {}) => {
    const font = options.font || regular;
    const size = options.size || BODY_SIZE;
    for (const line of wrapText(text, font, size, options.maxWidth || contentWidth)) {
      if (!line) { cursorY -= LINE_HEIGHT * 0.5; continue; }
      drawLine(line, { ...options, font, size });
    }
  };

  // ------------------------------------------------ Thể thức văn bản hành chính
  // Ô số 1 (Nghị định 30/2020, Phụ lục I): tên cơ quan ban hành. Trước đây bản PDF
  // bỏ hẳn khối này nên văn bản phát hành ra không cho biết ai ban hành; tên lấy từ
  // tham số `org_name` để đơn vị khác triển khai không phải sửa mã.
  const orgName = String(options.orgName || "").trim();
  if (orgName) {
    drawLine(orgName.toUpperCase(), { font: bold, size: 11, gap: 14 });
    page.drawLine({
      start: { x: MARGIN, y: cursorY + 8 },
      end: { x: MARGIN + Math.min(190, bold.widthOfTextAtSize(orgName.toUpperCase(), 11)), y: cursorY + 8 },
      thickness: 0.8,
      color: rgb(0.1, 0.1, 0.1),
    });
    cursorY -= 6;
  }
  drawLine("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", { font: bold, size: 12, align: "center" });
  drawLine("Độc lập - Tự do - Hạnh phúc", { font: bold, size: 12, align: "center" });
  page.drawLine({
    start: { x: A4.width / 2 - 90, y: cursorY + 6 },
    end: { x: A4.width / 2 + 90, y: cursorY + 6 },
    thickness: 0.8,
    color: rgb(0.1, 0.1, 0.1),
  });
  cursorY -= 12;

  drawLine(`Số: ${doc.refNo}`, { size: 11 });
  if (doc.issueDate || doc.date) drawLine(`Ngày ban hành: ${doc.issueDate || doc.date}`, { size: 11 });
  cursorY -= 8;

  drawLine((doc.type || "CÔNG VĂN").toUpperCase(), { font: bold, size: 14, align: "center", gap: 20 });
  drawParagraph(`V/v: ${doc.title}`, { font: bold, size: 12, align: "center" });
  cursorY -= 10;

  if (doc.recipient) {
    drawParagraph(`Kính gửi: ${doc.recipient}`, { size: BODY_SIZE });
    cursorY -= 6;
  }

  drawParagraph(doc.content || doc.summary || "", { size: BODY_SIZE });
  cursorY -= 18;

  /**
   * Nét ký hiển thị người ký đã chọn ở giao diện (PNG data URL).
   *
   * Trước đây bốn thẻ phương thức chữ ký và bộ chọn phông ở màn ký số không đổi
   * được thứ gì trên bản phát hành — khối chữ ký in ra luôn giống nhau. Nay ảnh
   * người ký chọn được nhúng thật vào PDF; nếu thiếu thì khối chữ ký vẫn đầy đủ
   * thông tin đối chứng như cũ.
   */
  let netKy = null;
  const netKyDataUrl = signature?.displaySignatureImage;
  if (typeof netKyDataUrl === "string" && netKyDataUrl.startsWith("data:image/")) {
    try {
      const base64 = netKyDataUrl.slice(netKyDataUrl.indexOf(",") + 1);
      const bytes = Buffer.from(base64, "base64");
      netKy = netKyDataUrl.startsWith("data:image/png")
        ? await pdf.embedPng(bytes)
        : await pdf.embedJpg(bytes);
    } catch {
      netKy = null; // ảnh hỏng thì bỏ qua, không làm hỏng cả bản phát hành
    }
  }


  // Khổ nét ký trên bản in: rộng cố định, cao theo tỉ lệ ảnh NHƯNG có trần. Ảnh
  // vuông hoặc dọc (người ký được phép tải lên tới 512 KB bất kỳ tỉ lệ nào) mà giữ
  // nguyên tỉ lệ sẽ cao gấp ba lần chỗ dành cho nó, đẩy các dòng đối chứng (serial,
  // hash, chữ ký base64) tràn xuống dưới viền khung.
  const NET_KY_MAX_WIDTH = 150;
  const NET_KY_MAX_HEIGHT = 60;
  let netKyWidth = 0;
  let netKyHeight = 0;
  if (netKy) {
    const tiLe = netKy.height / netKy.width;
    netKyWidth = NET_KY_MAX_WIDTH;
    netKyHeight = tiLe * NET_KY_MAX_WIDTH;
    if (netKyHeight > NET_KY_MAX_HEIGHT) {
      netKyHeight = NET_KY_MAX_HEIGHT;
      netKyWidth = NET_KY_MAX_HEIGHT / tiLe;
    }
  }

  // ------------------------------------------------------------ Khối chữ ký số
  const boxHeight = 168 + (netKy ? netKyHeight + 8 : 0);
  newPageIfNeeded(boxHeight + 22);
  const boxTop = cursorY;
  const boxX = A4.width - MARGIN - 250;
  page.drawRectangle({
    x: boxX, y: boxTop - boxHeight, width: 250, height: boxHeight,
    borderColor: rgb(0.13, 0.42, 0.25), borderWidth: 1, color: rgb(0.94, 0.98, 0.95),
  });

  let signY = boxTop - 18;
  const drawSignLine = (text, { font = regular, size = 8.5, gap = 12, color = rgb(0.1, 0.25, 0.15) } = {}) => {
    page.drawText(text, { x: boxX + 12, y: signY, size, font, color });
    signY -= gap;
  };

  const heading = doc.signingAuthority === "delegated" ? "TUQ. GIÁM ĐỐC" : "THỦ TRƯỞNG ĐƠN VỊ";
  const subHeading = doc.signingAuthority === "delegated"
    ? (doc.signingDelegation?.delegatedToPosition || "TRƯỞNG PHÒNG").toUpperCase()
    : null;
  drawSignLine(heading, { font: bold, size: 10, gap: subHeading ? 12 : 14 });
  if (subHeading) drawSignLine(subHeading, { font: bold, size: 9.5, gap: 14 });
  drawSignLine("ĐÃ KÝ SỐ", { font: bold, size: 10, gap: 16 });
  if (netKy) {
    page.drawImage(netKy, {
      x: boxX + (250 - netKyWidth) / 2,
      y: signY - netKyHeight + 6,
      width: netKyWidth,
      height: netKyHeight,
    });
    signY -= netKyHeight + 8;
  }
  drawSignLine(`Người ký: ${signature?.signerName || doc.signer || "—"}`, { gap: 13 });
  drawSignLine(`Thời điểm: ${formatSignedAt(signature, doc)}`, { gap: 13 });
  drawSignLine(`Chứng thư: ${signature?.certificateSerial || doc.certificateSerial || "—"}`, { gap: 13 });
  drawSignLine(`Thuật toán: ${signature?.algorithm || "RSASSA-PKCS1-v1_5"} / ${signature?.hashAlgorithm || "SHA-256"}`, { gap: 13 });
  drawSignLine("SHA-256 nội dung đã ký:", { font: bold, gap: 11 });
  const hash = signature?.contentHashSha256 || "";
  drawSignLine(hash.slice(0, 32), { size: 7.5, gap: 10 });
  drawSignLine(hash.slice(32), { size: 7.5, gap: 13 });
  drawSignLine("Chữ ký (base64, rút gọn):", { font: bold, gap: 11 });
  drawSignLine((signature?.signatureB64 || "").slice(0, 40) + "...", { size: 7.5, gap: 10 });

  cursorY = boxTop - boxHeight - 24;

  // Ghi chú xác minh ở chân trang cuối
  page.drawText(
    "Văn bản được ký số trên hệ thống quản lý công văn. Kiểm tra tính toàn vẹn bằng chức năng",
    { x: MARGIN, y: MARGIN + 14, size: 7.5, font: regular, color: rgb(0.42, 0.42, 0.42) },
  );
  page.drawText(
    `"Xác minh chữ ký" trên hồ sơ ${doc.refNo}. Mọi thay đổi nội dung sau thời điểm ký đều bị phát hiện.`,
    { x: MARGIN, y: MARGIN + 4, size: 7.5, font: regular, color: rgb(0.42, 0.42, 0.42) },
  );

  return pdf.save();
}
