// Báo cáo độ chính xác OCR: số đo trên bộ chuẩn, và số đo từ dùng thật.
//
// Tài liệu yêu cầu "đo CER/WER trên bộ dữ liệu nghiên cứu và HIỂN THỊ BÁO CÁO".
// Phần đo đã có từ lâu (services/ocr-service/tests/), nhưng chỉ chạy được bằng script
// — người dùng hệ thống không xem được, nên với họ thì con số ấy không tồn tại.
//
// Báo cáo gồm HAI phần, và phải tách bạch chúng:
//
//   MỐC CHUẨN  — đo trên bộ dữ liệu nghiên cứu, có bản gõ tay đối chiếu. Con số này
//                cố định, chép từ lần đo gần nhất, kèm ngày đo.
//   DÙNG THẬT  — đo trên chính công văn đã vào hệ thống: so bản máy đọc với bản văn
//                thư đã hiệu chỉnh. Không có bản gõ tay chuẩn nên đây KHÔNG phải CER
//                thật; nó là "tỉ lệ văn thư phải sửa".
//
// Gộp hai thứ đó vào một con số là nói dối cả hai chiều: mốc chuẩn đo trên bộ dữ liệu
// chọn lọc thì đẹp hơn thực tế, còn tỉ lệ phải sửa lại tính cả những lần văn thư sửa
// vì lý do khác (viết tắt, xuống dòng) chứ không chỉ vì OCR đọc sai.

import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

/** Khoảng cách Levenshtein, chỉ giữ hai hàng — văn bản công văn có thể rất dài. */
function khoangCach(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let truoc = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const nay = [i];
    for (let j = 1; j <= b.length; j += 1) {
      nay[j] = Math.min(truoc[j] + 1, nay[j - 1] + 1, truoc[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    truoc = nay;
  }
  return truoc[b.length];
}

const chuan = s => (s || "").replace(/\s+/g, " ").trim();

export function dangKyTuyenBaoCaoOcr(app, phuThuoc) {
  const { query, authenticate, thuMucMoc } = phuThuoc;

  app.get("/bao-cao/do-chinh-xac-ocr", authenticate, async (req, res) => {
    try {
      // ----- Mốc chuẩn: đọc từ tệp kết quả đo, không tính lại ở đây.
      //
      // Đo lại cần bộ dữ liệu nghiên cứu và dịch vụ OCR chạy hàng chục phút; làm việc
      // đó trong một lời gọi HTTP là sai chỗ. Tệp kết quả do script đo sinh ra.
      let moc = null;
      const tepMoc = [
        path.join(thuMucMoc || "", "do-chinh-xac.json"),
        "/app/database/moc-do/do-chinh-xac.json",
      ].find(p => p && existsSync(p));
      if (tepMoc) {
        try {
          moc = JSON.parse(readFileSync(tepMoc, "utf8"));
        } catch {
          moc = null;
        }
      }

      // ----- Dùng thật: so bản máy đọc với bản văn thư đã hiệu chỉnh.
      const ds = await query(
        `SELECT app_id, code_number, content_text_raw, content_text, ocr_confidence,
                content_edited_by, content_edited_at
           FROM documents
          WHERE content_text_raw IS NOT NULL AND content_text IS NOT NULL
            AND length(content_text_raw) > 50`);

      let tongKyTu = 0;
      let tongSai = 0;
      let tongTu = 0;
      let tongTuSai = 0;
      const hoSo = [];
      for (const d of ds.rows) {
        const tho = chuan(d.content_text_raw);
        const sua = chuan(d.content_text);
        const sai = khoangCach(tho, sua);
        const tuTho = tho.split(" ");
        const tuSua = sua.split(" ");
        const tuSai = khoangCach(tuTho, tuSua);
        tongKyTu += tho.length;
        tongSai += sai;
        tongTu += tuTho.length;
        tongTuSai += tuSai;
        hoSo.push({
          appId: d.app_id,
          soHieu: d.code_number,
          soKyTu: tho.length,
          soKyTuSua: sai,
          tiLeSua: tho.length ? sai / tho.length : 0,
          doTinCay: d.ocr_confidence,
          nguoiSua: d.content_edited_by,
          suaLuc: d.content_edited_at,
        });
      }

      // Độ tin cậy trung bình lấy trên MỌI hồ sơ có OCR, không chỉ hồ sơ đã sửa:
      // chỉ tính trên hồ sơ đã sửa là chọn sẵn nhóm đọc kém, và con số sẽ thấp giả tạo.
      const tinCay = await query(
        `SELECT count(*)::int AS n, round(avg(ocr_confidence)::numeric, 1) AS tb,
                count(*) FILTER (WHERE ocr_confidence < 80)::int AS duoi_80
           FROM documents WHERE ocr_confidence IS NOT NULL`);

      res.json({
        moc,
        thucTe: {
          soHoSoDaSua: ds.rows.length,
          tongKyTu,
          tiLeKyTuPhaiSua: tongKyTu ? tongSai / tongKyTu : null,
          tiLeTuPhaiSua: tongTu ? tongTuSai / tongTu : null,
          hoSo: hoSo.sort((a, b) => b.tiLeSua - a.tiLeSua).slice(0, 20),
          // Nói thẳng giới hạn ngay trong dữ liệu trả về, để mọi màn hình hiện nó
          // đều phải hiện kèm — chứ không phải trông chờ người vẽ giao diện nhớ.
          ghiChu: "Đây là tỉ lệ văn thư phải sửa, KHÔNG phải CER: không có bản gõ tay "
            + "chuẩn để đối chiếu, và văn thư còn sửa vì lý do khác ngoài OCR đọc sai.",
        },
        doTinCay: {
          soHoSo: tinCay.rows[0].n,
          trungBinh: tinCay.rows[0].tb === null ? null : Number(tinCay.rows[0].tb),
          soHoSoDuoi80: tinCay.rows[0].duoi_80,
        },
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
}
