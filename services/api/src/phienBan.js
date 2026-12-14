// Phiên bản dự thảo: xem lại từng bản đã lưu và so sánh hai bản với nhau.
//
// Bảng `document_versions` đã được ghi từ lâu — 79 bản trong database lúc viết tệp
// này — nhưng chưa có tuyến nào đọc ra, nên với người dùng thì lịch sử dự thảo coi
// như không tồn tại. Chuyên viên sửa đi sửa lại một công văn không xem lại được bản
// trước, và trưởng phòng duyệt bản thứ tư không biết nó khác bản thứ ba chỗ nào.
//
// So sánh tính Ở MÁY CHỦ chứ không gửi hai bản đầy đủ về trình duyệt rồi so ở đó:
// nội dung công văn có thể rất dài, và quan trọng hơn là mọi màn hình phải thấy
// cùng một kết quả so sánh.

/**
 * So sánh hai đoạn văn ở mức TỪ, bằng thuật toán dãy con chung dài nhất.
 *
 * Mức từ chứ không mức dòng: sửa một chữ trong đoạn dài mà báo "cả dòng đã đổi" thì
 * người đọc vẫn phải tự dò bằng mắt — đúng việc mà màn so sánh sinh ra để khỏi phải làm.
 *
 * Bảng LCS là O(n·m) ô. Với văn bản rất dài thì tốn bộ nhớ, nên có trần: vượt trần
 * thì trả về so sánh mức DÒNG kèm cờ `mucDo` để giao diện nói rõ, chứ không âm thầm
 * đưa ra một kết quả thô hơn mà người đọc tưởng là mức từ.
 */
const TRAN_O_LCS = 4_000_000;

function tachTu(s) {
  return (s || "").split(/(\s+)/).filter(x => x !== "");
}

function lcsDiff(a, b) {
  const n = a.length;
  const m = b.length;
  const bang = new Int32Array((n + 1) * (m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      bang[i * (m + 1) + j] = a[i] === b[j]
        ? bang[(i + 1) * (m + 1) + (j + 1)] + 1
        : Math.max(bang[(i + 1) * (m + 1) + j], bang[i * (m + 1) + (j + 1)]);
    }
  }
  const ra = [];
  let i = 0;
  let j = 0;
  const day = (loai, chu) => {
    const cuoi = ra[ra.length - 1];
    if (cuoi && cuoi.loai === loai) cuoi.chu += chu;
    else ra.push({ loai, chu });
  };
  while (i < n && j < m) {
    if (a[i] === b[j]) { day("giu", a[i]); i += 1; j += 1; }
    else if (bang[(i + 1) * (m + 1) + j] >= bang[i * (m + 1) + (j + 1)]) { day("bo", a[i]); i += 1; }
    else { day("them", b[j]); j += 1; }
  }
  while (i < n) { day("bo", a[i]); i += 1; }
  while (j < m) { day("them", b[j]); j += 1; }
  return ra;
}

/**
 * Cắt phần ĐẦU và CUỐI giống hệt nhau trước khi chạy LCS.
 *
 * Sửa thật gần như luôn là "một đoạn nhỏ đổi trong một văn bản dài", nên phần chung
 * ở hai đầu thường chiếm gần hết. Không cắt thì bảng LCS phình theo cả độ dài văn
 * bản, và một công văn 2600 dòng đã vượt trần — mà đó là cỡ tài liệu bình thường,
 * nên "quá dài để so sánh" sẽ bật ra đúng lúc người dùng cần nhất.
 */
function catPhanChung(a, b) {
  let dau = 0;
  while (dau < a.length && dau < b.length && a[dau] === b[dau]) dau += 1;
  let cuoi = 0;
  while (cuoi < a.length - dau && cuoi < b.length - dau
         && a.at(-1 - cuoi) === b.at(-1 - cuoi)) cuoi += 1;
  return {
    dau: a.slice(0, dau),
    giuaA: a.slice(dau, a.length - cuoi),
    giuaB: b.slice(dau, b.length - cuoi),
    cuoi: cuoi ? a.slice(a.length - cuoi) : [],
  };
}

/** Ghép các mảnh thành dãy đoạn, gộp các đoạn cùng loại nằm cạnh nhau. */
function ghepDoan(...manh) {
  const ra = [];
  for (const m of manh.flat()) {
    if (!m.chu) continue;
    const cuoi = ra[ra.length - 1];
    if (cuoi && cuoi.loai === m.loai) cuoi.chu += m.chu;
    else ra.push({ ...m });
  }
  return ra;
}

/**
 * Đếm TỪ trong các đoạn thuộc một loại (thêm/bỏ).
 *
 * tachTu giữ lại cả khoảng trắng làm phần tử riêng để ghép lại không mất chữ, nên
 * đếm thẳng độ dài mảng là đếm cả khoảng trắng: sửa "hai." thành "hai đã sửa." mà
 * báo "thêm 5 từ · bỏ 1 từ" — người đọc đếm được 3, và không còn tin con số nào
 * trên màn so sánh (List bug P2 #27).
 */
export function demTu(doan, loai) {
  return doan
    .filter(d => d.loai === loai)
    .reduce((t, d) => t + tachTu(d.chu).filter(x => x.trim() !== "").length, 0);
}

export function soSanh(cu, moi) {
  const aDay = tachTu(cu);
  const bDay = tachTu(moi);
  const { dau, giuaA, giuaB, cuoi } = catPhanChung(aDay, bDay);
  const a = giuaA;
  const b = giuaB;
  const bocDau = dau.length ? [{ loai: "giu", chu: dau.join("") }] : [];
  const bocCuoi = cuoi.length ? [{ loai: "giu", chu: cuoi.join("") }] : [];
  if ((a.length + 1) * (b.length + 1) > TRAN_O_LCS) {
    // Phần giữa vẫn quá dài sau khi cắt: lùi về mức DÒNG, và cũng cắt phần chung.
    const ad = a.join("").split("\n");
    const bd = b.join("").split("\n");
    const d = catPhanChung(ad, bd);
    if ((d.giuaA.length + 1) * (d.giuaB.length + 1) > TRAN_O_LCS) {
      return { mucDo: "khongSoSanhDuoc", doan: [], ghiChu: "Hai bản quá dài để so sánh chi tiết" };
    }
    const giua = lcsDiff(d.giuaA, d.giuaB).map(x => ({ ...x, chu: `${x.chu}\n` }));
    return {
      mucDo: "dong",
      doan: ghepDoan(
        bocDau,
        d.dau.length ? [{ loai: "giu", chu: `${d.dau.join("\n")}\n` }] : [],
        giua,
        d.cuoi.length ? [{ loai: "giu", chu: d.cuoi.join("\n") }] : [],
        bocCuoi,
      ),
      ghiChu: "Phần khác nhau quá dài — chỉ so sánh được ở mức DÒNG",
    };
  }
  return { mucDo: "tu", doan: ghepDoan(bocDau, lcsDiff(a, b), bocCuoi), ghiChu: null };
}

export function dangKyTuyenPhienBan(app, phuThuoc) {
  const { query, authenticate, timHoSoChoPhep } = phuThuoc;

  /** Danh sách phiên bản dự thảo, mới nhất trước. Không kèm nội dung — có thể rất dài. */
  app.get("/documents/:appId/phien-ban", authenticate, async (req, res) => {
    try {
      const { hang, loi } = await timHoSoChoPhep(req.user, req.params.appId);
      if (loi) return res.status(loi.ma).json({ error: loi.text });
      const ds = await query(
        `SELECT v.id, v.version_number, v.version_status, v.change_note, v.created_at,
                length(v.content_snapshot) AS so_ky_tu, u.full_name AS nguoi_tao
           FROM document_versions v
           LEFT JOIN users u ON u.id = v.created_by
          WHERE v.document_id = $1 AND v.is_deleted = false
          ORDER BY v.version_number DESC`,
        [hang.id],
      );
      // Bản OCR thô là một "phiên bản" đặc biệt: nó không nằm trong document_versions
      // nhưng người dùng cần so được bản máy đọc với bản văn thư đã sửa.
      res.json({
        danhSach: ds.rows,
        coBanOcrTho: Boolean(hang.content_text_raw),
        nguoiSuaOcr: hang.content_edited_by || null,
        suaOcrLuc: hang.content_edited_at || null,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  /**
   * So sánh hai bản.
   *
   * `tu` và `den` nhận số phiên bản, hoặc từ khoá `ocr-tho` (bản máy đọc trước khi
   * văn thư sửa) và `hien-tai` (nội dung đang lưu trên hồ sơ).
   */
  app.get("/documents/:appId/phien-ban/so-sanh", authenticate, async (req, res) => {
    const { tu, den } = req.query;
    if (!tu || !den) return res.status(400).json({ error: "Thiếu hai bản cần so sánh (tu, den)" });
    try {
      const { hang, loi } = await timHoSoChoPhep(req.user, req.params.appId);
      if (loi) return res.status(loi.ma).json({ error: loi.text });

      const layNoiDung = async khoa => {
        if (khoa === "ocr-tho") return hang.content_text_raw ?? null;
        if (khoa === "hien-tai") return hang.content_text ?? "";
        const so = Number(khoa);
        if (!Number.isInteger(so)) return null;
        const r = await query(
          "SELECT content_snapshot FROM document_versions WHERE document_id = $1 AND version_number = $2",
          [hang.id, so]);
        return r.rows[0]?.content_snapshot ?? null;
      };

      const a = await layNoiDung(String(tu));
      const b = await layNoiDung(String(den));
      if (a === null) return res.status(404).json({ error: `Không tìm thấy bản "${tu}"` });
      if (b === null) return res.status(404).json({ error: `Không tìm thấy bản "${den}"` });

      const kq = soSanh(a, b);
      res.json({
        ...kq,
        // Đếm sẵn để giao diện khỏi tự cộng — hai chỗ đếm khác nhau là hai con số
        // khác nhau, và đã có tiền lệ trong hệ thống này.
        soTuThem: demTu(kq.doan, "them"),
        soTuBo: demTu(kq.doan, "bo"),
        giongNhau: kq.doan.every(d => d.loai === "giu"),
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
}
