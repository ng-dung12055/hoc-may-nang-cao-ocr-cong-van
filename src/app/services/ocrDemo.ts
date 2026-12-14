// Chế độ OCR DEMO: trả về một công văn dựng sẵn thay vì nhận dạng thật.
//
// Vì sao cần. Dịch vụ OCR thật là ảnh Docker khoảng 5 GB (PaddleOCR + VietOCR +
// PyTorch), lần đầu dựng mất rất lâu và chạy mỗi trang tốn 30-80 giây CPU. Người
// muốn xem thử LUỒNG NGHIỆP VỤ — tiếp nhận, ghi sổ, phân công, trình ký, phát hành
// — thì không cần tới ngần ấy: họ cần một kết quả OCR hợp lý để bấm tiếp.
//
// Bật bằng biến môi trường VITE_OCR_DEMO=true (run.bat có tuỳ chọn sẵn).
//
// PHẢI NÓI RÕ ĐANG Ở CHẾ ĐỘ DEMO ở mọi chỗ hiển thị. Một hệ thống lặng lẽ trả về
// nội dung bịa mà trông y như nhận dạng thật là thứ nguy hiểm: người dùng thử vài
// tệp thấy "chính xác 100%" rồi kết luận sai về chất lượng OCR. Nhãn engine, độ tin
// cậy và chính nội dung đều mang dấu hiệu nhận biết.
import type { OcrOutcome, OcrProgress } from "./ocrTypes";
import { extractDocumentFields } from "./ocrFieldExtractor";

/**
 * Chế độ demo CHỈ tồn tại ở máy phát triển.
 *
 * Điều kiện `import.meta.env.DEV` là thứ quyết định, không phải biến VITE_OCR_DEMO.
 * Vite thay `import.meta.env.DEV` bằng hằng `false` khi đóng gói, nên cả nhánh demo
 * bị loại khỏi gói phát hành lúc rút gọn mã — trong bản production KHÔNG CÓ đường
 * nào dẫn tới nội dung dựng sẵn, kể cả khi ai đó lỡ đặt VITE_OCR_DEMO=true trong
 * môi trường lúc phát hành.
 *
 * Chỉ dựa vào biến môi trường thì an toàn nhờ tình cờ: quên tắt một lần là hệ thống
 * công văn của một cơ quan nhà nước lặng lẽ trả về nội dung bịa. Cái giá của nhầm
 * lẫn đó quá lớn so với việc mất một dòng cấu hình linh hoạt.
 *
 * scripts/deploy-vps.sh còn chặn thêm một lớp nữa: soi gói đã dựng, thấy dấu hiệu
 * chế độ demo thì dừng phát hành.
 */
export const OCR_DEMO_BAT = import.meta.env.DEV && import.meta.env.VITE_OCR_DEMO === "true";

export const NHAN_ENGINE_DEMO = "CHẾ ĐỘ DEMO — nội dung dựng sẵn, KHÔNG nhận dạng thật";

/**
 * Công văn mẫu đúng thể thức Nghị định 30/2020/NĐ-CP.
 *
 * Có đủ các mốc mà bộ bóc tách trường cần (số hiệu, ngày, cơ quan, trích yếu, kính
 * gửi, nơi nhận, khối ký) để phần metadata tự điền như thật — đó mới là thứ người
 * xem thử luồng cần thấy.
 */
const CONG_VAN_MAU = `ỦY BAN NHÂN DÂN TỈNH
SỞ THÔNG TIN VÀ TRUYỀN THÔNG

CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Độc lập - Tự do - Hạnh phúc

Số: 128/STTTT-CNTT
V/v triển khai thử nghiệm hệ thống quản lý công văn

Hà Nội, ngày 12 tháng 8 năm 2026

Kính gửi:
- Các phòng, ban thuộc Sở;
- Các đơn vị trực thuộc.

Thực hiện Kế hoạch chuyển đổi số của tỉnh, Sở Thông tin và Truyền thông đề nghị
các phòng, ban và đơn vị trực thuộc phối hợp triển khai thử nghiệm hệ thống quản
lý công văn đi và đến, cụ thể như sau:

1. Rà soát quy trình tiếp nhận, ghi sổ và phân công xử lý công văn hiện hành.

2. Cử cán bộ đầu mối tham gia tập huấn sử dụng hệ thống, bảo đảm mỗi phòng có ít
nhất một cán bộ nắm được toàn bộ luồng nghiệp vụ.

3. Báo cáo kết quả thử nghiệm và các vướng mắc phát sinh về Sở trước ngày 30
tháng 9 năm 2026 để tổng hợp, hoàn thiện trước khi triển khai chính thức.

Sở Thông tin và Truyền thông đề nghị các đơn vị nghiêm túc triển khai thực hiện./.

Nơi nhận:
- Như trên;
- Giám đốc Sở (để b/c);
- Lưu: VT, CNTT.

GIÁM ĐỐC

Nguyễn Văn A

--- ĐÂY LÀ NỘI DUNG DỰNG SẴN CỦA CHẾ ĐỘ DEMO, KHÔNG PHẢI KẾT QUẢ NHẬN DẠNG ---`;

/**
 * Giả lập một lượt OCR: có tiến trình chạy dần cho giống thật, nhưng nhanh.
 *
 * Giữ lại các bước tiến trình vì màn hình tiếp nhận hiển thị chúng — bỏ đi thì
 * người xem thử không thấy được phần giao diện báo tiến độ vốn cũng là một phần
 * của luồng.
 */
export async function chayOcrDemo(file: File, onProgress?: (p: OcrProgress) => void): Promise<OcrOutcome> {
  // Ghim tên tệp thật vào cuối nội dung: người xem thử phải phân biệt được đây là
  // bản dựng sẵn chứ không phải chữ đọc ra từ tệp họ vừa chọn.
  const batDau = performance.now();
  const buoc: [string, number][] = [
    ["Chế độ DEMO — đang giả lập dựng ảnh trang", 25],
    ["Chế độ DEMO — đang giả lập nhận dạng", 60],
    ["Chế độ DEMO — đang bóc tách trường nghiệp vụ", 90],
  ];
  for (const [nhan, phanTram] of buoc) {
    onProgress?.({ label: nhan, percent: phanTram });
    await new Promise(nghi => setTimeout(nghi, 260));
  }
  onProgress?.({ label: "Chế độ DEMO — xong", percent: 100 });

  const noiDung = `${CONG_VAN_MAU}
(Tệp đã chọn: ${file.name} — nội dung trên KHÔNG lấy từ tệp này)`;

  return {
    text: noiDung,
    // KHÔNG trả 100: con số đó dễ bị đọc thành "OCR chính xác tuyệt đối". Một giá
    // trị lạ mắt kèm nhãn engine nói rõ demo thì khó hiểu nhầm hơn.
    confidence: 88.8,
    fields: extractDocumentFields(noiDung),
    engine: NHAN_ENGINE_DEMO,
    pageCount: 1,
    pageCountTotal: 1,
    durationMs: Math.round(performance.now() - batDau),
  };
}
