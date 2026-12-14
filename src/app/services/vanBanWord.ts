// Lấy nội dung từ tệp .docx ngay tại trình duyệt.
//
// Màn tiếp nhận vẫn ghi "Hỗ trợ PDF, DOCX, JPG, PNG" nhưng DOCX thì không hề được
// đọc — người dùng tải lên rồi phải gõ tay toàn bộ metadata mà không hiểu vì sao.
// Trong khi .docx là tệp nén ZIP chứa XML, chữ nằm sẵn ở đó, chính xác từng ký tự.
//
// KHÔNG cần thêm thư viện: .docx nén bằng deflate, mà trình duyệt có sẵn
// DecompressionStream("deflate-raw"). Kéo về một bộ giải nén ZIP chỉ để đọc đúng
// một tệp XML là không đáng, nhất là khi gói tải lần đầu vốn đã nặng.
//
// Chỉ đọc được .docx. Tệp .doc đời cũ là định dạng nhị phân OLE hoàn toàn khác,
// không mở bằng cách này — giao diện phải nói rõ chứ không được hứa suông.

/** Số byte tối đa dò ngược tìm bản ghi cuối thư mục ZIP (chú thích ZIP tối đa 64KB). */
const DO_DAI_DUOI_ZIP = 66_000;

const CHU_KY_CUOI_TT = 0x06054b50; // End of central directory
const CHU_KY_MUC_TT = 0x02014b50;  // Central directory file header

interface MucZip {
  ten: string;
  cachNen: number;
  viTriDau: number;
  coNen: number;
}

/** Đọc mục lục ZIP. Trả về mảng rỗng nếu tệp không phải ZIP hợp lệ. */
function docMucLucZip(dv: DataView): MucZip[] {
  let cuoi = -1;
  const tuDau = Math.max(0, dv.byteLength - DO_DAI_DUOI_ZIP);
  for (let i = dv.byteLength - 22; i >= tuDau; i--) {
    if (dv.getUint32(i, true) === CHU_KY_CUOI_TT) { cuoi = i; break; }
  }
  if (cuoi < 0) return [];

  const soMuc = dv.getUint16(cuoi + 10, true);
  let vt = dv.getUint32(cuoi + 16, true);
  const muc: MucZip[] = [];
  for (let i = 0; i < soMuc; i++) {
    if (vt + 46 > dv.byteLength || dv.getUint32(vt, true) !== CHU_KY_MUC_TT) break;
    const cachNen = dv.getUint16(vt + 10, true);
    const coNen = dv.getUint32(vt + 20, true);
    const daiTen = dv.getUint16(vt + 28, true);
    const daiPhu = dv.getUint16(vt + 30, true);
    const daiChuThich = dv.getUint16(vt + 32, true);
    const viTriDau = dv.getUint32(vt + 42, true);
    const ten = new TextDecoder().decode(new Uint8Array(dv.buffer, dv.byteOffset + vt + 46, daiTen));
    muc.push({ ten, cachNen, viTriDau, coNen });
    vt += 46 + daiTen + daiPhu + daiChuThich;
  }
  return muc;
}

/** Lấy byte đã giải nén của một mục trong ZIP. */
async function docMuc(byte: Uint8Array, dv: DataView, muc: MucZip): Promise<Uint8Array> {
  // Độ dài tên và phần phụ ở ĐẦU TỆP CỤC BỘ có thể khác ở mục lục, phải đọc lại
  const daiTen = dv.getUint16(muc.viTriDau + 26, true);
  const daiPhu = dv.getUint16(muc.viTriDau + 28, true);
  const dau = muc.viTriDau + 30 + daiTen + daiPhu;
  const tho = byte.subarray(dau, dau + muc.coNen);
  if (muc.cachNen === 0) return tho;
  if (muc.cachNen !== 8) throw new Error(`Tệp DOCX dùng cách nén ${muc.cachNen} chưa hỗ trợ.`);
  const luong = new Blob([tho]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(luong).arrayBuffer());
}

/**
 * Chuyển XML thân bài của Word thành chữ thường.
 *
 * Giữ ranh giới đoạn (`w:p`) thành xuống dòng và ngắt dòng mềm (`w:br`) cũng vậy —
 * phần bóc tách trường nghiệp vụ dò theo từng dòng ("Số:", "Kính gửi:"), dồn hết
 * vào một dòng là hỏng.
 */
function chuTuXml(xml: string): string {
  return xml
    .replace(/<w:tab\b[^>]*\/>/g, "\t")
    .replace(/<w:br\b[^>]*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .split("\n").map(d => d.replace(/[ \t]+/g, " ").trim()).join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface KetQuaWord {
  chu: string;
  soKyTu: number;
}

/** Đọc nội dung .docx. Ném lỗi có thông báo rõ nếu không đọc được. */
export async function docVanBanWord(file: File): Promise<KetQuaWord> {
  if (/\.doc$/i.test(file.name)) {
    throw new Error(
      "Tệp .doc đời cũ không đọc được nội dung tự động. Hãy lưu lại thành .docx hoặc .pdf, " +
      "hoặc bấm \"Bỏ qua OCR, nhập tay\" để nhập metadata thủ công.",
    );
  }
  const byte = new Uint8Array(await file.arrayBuffer());
  const dv = new DataView(byte.buffer, byte.byteOffset, byte.byteLength);
  const muc = docMucLucZip(dv);
  if (!muc.length) throw new Error("Tệp DOCX hỏng hoặc không đúng định dạng — không đọc được mục lục bên trong.");

  const than = muc.find(m => m.ten === "word/document.xml");
  if (!than) throw new Error("Tệp DOCX thiếu word/document.xml — không phải văn bản Word hợp lệ.");

  const xml = new TextDecoder().decode(await docMuc(byte, dv, than));
  const chu = chuTuXml(xml);
  if (!chu) throw new Error("Tệp DOCX không có chữ nào để lấy.");
  return { chu, soKyTu: chu.replace(/\s+/g, " ").length };
}
