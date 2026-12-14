// Hai cặp tuyến cho chữ ký số theo chuẩn PAdES.
//
// Mỗi việc chia làm HAI CHẶNG, vì khoá riêng ở lại máy người ký và máy chủ không bao
// giờ được thấy nó:
//
//   /chung-thu/chuan-bi  -> /chung-thu/hoan-tat   phát hành chứng thư X.509
//   /pades/chuan-bi      -> /pades/hoan-tat       ký công văn, nhúng vào PDF
//
// Chặng "chuẩn bị" dựng phần cần ký rồi trả ra đúng chuỗi byte đó. Trình duyệt ký
// bằng khoá non-extractable của mình. Chặng "hoàn tất" ghép chữ ký vào.
//
// Về sau thay trình duyệt bằng USB token thì HAI TUYẾN NÀY GIỮ NGUYÊN — chỉ đổi chỗ
// tạo ra chữ ký. Đó là lý do tách như vậy ngay từ đầu.
import { randomBytes, randomUUID, X509Certificate } from "node:crypto";
import { dungTbs, lapChungThu } from "./chungThuX509.js";
import { chuanBiKy, hoanTatKy } from "./kyPades.js";
import { xacMinhPadesDayDu } from "./pades.js";

/**
 * Phiên ký đang dở, giữ trong bộ nhớ.
 *
 * KHÔNG lưu xuống database: đây là dữ liệu sống vài giây giữa hai lần gọi, và phần
 * lớn là PDF vài trăm KB. Có hạn 10 phút và tự dọn — phiên treo lại mà không dọn thì
 * một người bấm ký rồi bỏ đi sẽ giữ bộ nhớ mãi.
 */
const PHIEN = new Map();
const HAN_PHIEN_MS = 10 * 60 * 1000;

function luuPhien(du) {
  const id = randomUUID();
  PHIEN.set(id, { ...du, luc: Date.now() });
  return id;
}
function layPhien(id, nguoiDung) {
  const p = PHIEN.get(id);
  if (!p) return null;
  if (Date.now() - p.luc > HAN_PHIEN_MS) { PHIEN.delete(id); return null; }
  // Phiên của người khác thì coi như không có: thiếu chốt này thì ai đó đoán được
  // mã phiên là ghép chữ ký của mình vào công văn người khác đang ký dở.
  if (p.nguoiDung !== nguoiDung) return null;
  return p;
}
setInterval(() => {
  const nay = Date.now();
  for (const [id, p] of PHIEN) if (nay - p.luc > HAN_PHIEN_MS) PHIEN.delete(id);
}, 60 * 1000).unref();

export function dangKyTuyenPades(app, phuThuoc) {
  const { query, authenticate, buildSignedPdf, getSetting, fromRow, writeFile, recordSecurityAudit,
    docTep, docDuongTep } = phuThuoc;

  // ---------------------------------------------------------- chứng thư X.509

  app.post("/chung-thu/chuan-bi", authenticate, async (req, res) => {
    const { publicKeyPem } = req.body || {};
    if (!publicKeyPem) return res.status(400).json({ error: "Thiếu khoá công khai" });
    try {
      const serial = randomBytes(8);
      const { tbs, canKy, denNgay } = dungTbs({
        publicKeyPem,
        cn: req.user.name || req.user.username,
        o: await getSetting("org_name", "Sở Thông tin và Truyền thông"),
        ou: req.user.department || undefined,
        serial,
      });
      const phienId = luuPhien({ loai: "chung-thu", nguoiDung: req.user.sub, tbs, publicKeyPem, serial, denNgay });
      res.json({ phienId, canKyB64: canKy.toString("base64"), hetHan: denNgay.toISOString() });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/chung-thu/hoan-tat", authenticate, async (req, res) => {
    const { phienId, chuKyB64 } = req.body || {};
    const p = layPhien(phienId, req.user.sub);
    if (!p || p.loai !== "chung-thu") return res.status(400).json({ error: "Phiên ghi danh không còn hiệu lực — vui lòng làm lại" });
    try {
      const der = lapChungThu(p.tbs, Buffer.from(chuKyB64 || "", "base64"));
      // KIỂM NGAY: chứng thư phải tự xác minh được bằng chính khoá công khai trong
      // nó. Ký sai (khoá khác, thuật toán khác) thì hỏng ở đây chứ không phải lúc
      // gửi công văn đi — và lúc ấy mới hỏng thì rất khó lần ra vì sao.
      const x = new X509Certificate(der);
      if (!x.verify(x.publicKey)) {
        return res.status(400).json({ error: "Chữ ký không khớp khoá công khai — chứng thư không hợp lệ" });
      }
      PHIEN.delete(phienId);

      await query(
        `INSERT INTO certificates (user_id, certificate_serial, subject_name, issuer_name,
                                   public_key_pem, valid_from, valid_to, is_revoked)
         VALUES ($1, $2, $3, $4, $5, $6, $7, false)
         ON CONFLICT (certificate_serial) DO UPDATE
           SET public_key_pem = EXCLUDED.public_key_pem, valid_to = EXCLUDED.valid_to`,
        [req.user.sub, x.serialNumber, x.subject.replace(/\n/g, ", "), x.issuer.replace(/\n/g, ", "),
          p.publicKeyPem, new Date(x.validFrom), new Date(x.validTo)],
      );
      await recordSecurityAudit(req.user, x.serialNumber, `Ghi danh chứng thư X.509 tự cấp: ${x.subject.replace(/\n/g, ", ")}`, req,
        { action: "REGISTER_CERTIFICATE", status: "success", entityType: "CERTIFICATE" });

      res.json({
        chungThuDerB64: der.toString("base64"),
        serial: x.serialNumber,
        chuThe: x.subject.replace(/\n/g, ", "),
        hieuLucDen: new Date(x.validTo).toISOString(),
      });
    } catch (error) {
      res.status(400).json({ error: `Không lập được chứng thư: ${error.message}` });
    }
  });

  // ------------------------------------------------- xác minh tệp ĐÃ LƯU

  /**
   * Xác minh lại chữ ký trong bản gốc đang lưu của một công văn.
   *
   * Khác với /pades/verify (nhận tệp tải lên): tuyến này đọc TỆP MÁY CHỦ ĐANG GIỮ,
   * nên trả lời đúng câu văn thư cần hỏi — "cái đang nằm trong sổ có còn nguyên
   * không", chứ không phải "cái tôi vừa chọn trên máy tôi có nguyên không".
   *
   * Và xác minh LẠI chứ không đọc kết quả cũ: trạng thái thu hồi đổi theo thời gian,
   * kết quả chốt lúc tiếp nhận có thể đã cũ hàng tháng.
   */
  app.get("/documents/:appId/chu-ky-trong-tep", authenticate, async (req, res) => {
    try {
      const kq = await query(
        `SELECT f.file_path, f.file_name FROM document_files f
           JOIN documents d ON d.id = f.document_id
          WHERE d.app_id = $1 AND f.superseded_by IS NULL
          ORDER BY CASE f.file_role WHEN 'SIGNED' THEN 0 WHEN 'ORIGINAL' THEN 1 ELSE 2 END,
                   f.uploaded_at DESC
          LIMIT 5`, [req.params.appId]);
      if (kq.rows.length === 0) return res.json({ coTep: false, soChuKy: 0, chuKy: [] });

      // THỬ TỪNG TỆP CHO TỚI KHI TÌM RA BẢN THẬT SỰ MANG CHỮ KÝ.
      //
      // Một hồ sơ thường có nhiều tệp: bản gốc, bản dựng lại, bản phát hành. Chọn
      // theo thời gian là vớ phải bất kỳ cái nào — đo được: công văn đi có hai bản
      // 'SIGNED', một bản PAdES thật và một bản chỉ VẼ khối chữ ký, và bản vẽ lại
      // mới hơn. Kết luận ra "không có chữ ký nào" trong khi hồ sơ có chữ ký thật.
      //
      // Không tệp nào có chữ ký thì trả kết quả rỗng của tệp đầu — "tệp này không
      // mang chữ ký" là câu trả lời đúng, khác hẳn "chữ ký không hợp lệ".
      let dau = null;
      for (const tep of kq.rows) {
        let bao;
        try {
          bao = await xacMinhPadesDayDu(await docTep(docDuongTep(tep.file_path)), { hanCho: 4000 });
        } catch { continue; }
        if (!dau) dau = { coTep: true, tenTep: tep.file_name, soChuKy: 0, chuKy: [] };
        if (bao.length > 0) {
          return res.json({ coTep: true, tenTep: tep.file_name, soChuKy: bao.length, chuKy: bao });
        }
      }
      return res.json(dau || { coTep: false, soChuKy: 0, chuKy: [] });
    } catch (error) {
      // Không đọc được tệp KHÔNG phải là "chữ ký không hợp lệ" — hai chuyện khác hẳn.
      res.json({ coTep: false, soChuKy: 0, chuKy: [], loi: error.message });
    }
  });

  // ---------------------------------------------------------- ký PAdES

  app.post("/pades/chuan-bi", authenticate, async (req, res) => {
    const { documentAppId, lyDo } = req.body || {};
    if (!documentAppId) return res.status(400).json({ error: "Thiếu công văn cần ký" });
    try {
      const kq = await query(
        "SELECT * FROM documents WHERE app_id = $1 AND document_direction = 'OUTBOUND'", [documentAppId]);
      const hang = kq.rows[0];
      if (!hang) return res.status(404).json({ error: "Không tìm thấy công văn đi" });

      // TRUYỀN CẢ BẢN GHI CHỮ KÝ vào bộ dựng PDF.
      //
      // Bản đầu truyền `null` nên PDF ra không có khối chữ ký nhìn thấy được — mà đó
      // là bản PHÁT HÀNH, thứ người ta in ra và đọc bằng mắt. Chữ ký PAdES nhúng bên
      // trong chỉ máy đọc được; con dấu và dòng "(Đã ký số)" mới là thứ người đọc
      // thấy. Bản phát hành phải có CẢ HAI, không phải chọn một.
      const pdfGoc = Buffer.from(await buildSignedPdf(fromRow(hang, []), hang.digital_signature, {
        orgName: await getSetting("org_name", ""),
      }));
      const cb = await chuanBiKy(pdfGoc, {
        tenNguoiKy: req.user.name || req.user.username,
        lyDo: lyDo || "Phê duyệt và phát hành",
        diaDiem: await getSetting("org_address", "Việt Nam"),
      });
      const phienId = luuPhien({
        loai: "pades", nguoiDung: req.user.sub, documentAppId, docId: hang.id,
        maSo: hang.code_number, pdf: cb.pdf, viTriHex: cb.viTriHex, thuocTinhDaKy: cb.thuocTinhDaKy,
      });
      res.json({ phienId, duLieuCanKyB64: cb.duLieuCanKy.toString("base64"), thoiDiem: cb.thoiDiem });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/pades/hoan-tat", authenticate, async (req, res) => {
    const { phienId, chuKyB64, chungThuDerB64 } = req.body || {};
    const p = layPhien(phienId, req.user.sub);
    if (!p || p.loai !== "pades") return res.status(400).json({ error: "Phiên ký không còn hiệu lực — vui lòng ký lại" });
    if (!chuKyB64 || !chungThuDerB64) return res.status(400).json({ error: "Thiếu chữ ký hoặc chứng thư" });
    try {
      const pdfKy = hoanTatKy({
        pdf: p.pdf,
        viTriHex: p.viTriHex,
        thuocTinhDaKy: p.thuocTinhDaKy,
        certDer: Buffer.from(chungThuDerB64, "base64"),
        chuKy: Buffer.from(chuKyB64, "base64"),
      });
      PHIEN.delete(phienId);

      const luu = await writeFile(pdfKy, `${String(p.maSo || p.documentAppId).replace(/[^\w.-]/g, "_")}-pades.pdf`);
      const them = await query(
        `INSERT INTO document_files (document_id, file_name, mime_type, file_path, file_size,
                                     checksum_sha256, file_role, uploaded_by, uploaded_at)
         VALUES ($1, $2, 'application/pdf', $3, $4, $5, 'SIGNED', $6, now())
         RETURNING id`,
        // uploaded_by là cột UUID, không phải tên — truyền tên vào là Postgres từ chối
        // với "invalid input syntax for type uuid". Dùng `req.user.sub` như mọi tuyến
        // ghi tệp khác trong dự án.
        // TÊN HIỂN THỊ theo số hiệu công văn, không phải chuỗi UUID trên đĩa. Người
        // tải về nhận một tệp tên "3f2a...-9c.pdf" thì không biết nó là công văn nào,
        // và lưu vài cái là lẫn hết.
        [p.docId, `${String(p.maSo || p.documentAppId).replace(/[^\w.-]/g, "_")} - PAdES.pdf`,
          luu.relativePath ?? luu.filePath, luu.size, luu.checksum, req.user.sub]);
      await recordSecurityAudit(req.user, p.maSo || p.documentAppId, "Ký số PAdES và lưu bản phát hành", req,
        { action: "SIGN", status: "success" });

      res.json({ fileId: them.rows[0].id, tenTep: `${p.maSo || p.documentAppId} - PAdES.pdf`, kichThuoc: luu.size, checksum: luu.checksum });
    } catch (error) {
      res.status(400).json({ error: `Không hoàn tất được chữ ký: ${error.message}` });
    }
  });
}
