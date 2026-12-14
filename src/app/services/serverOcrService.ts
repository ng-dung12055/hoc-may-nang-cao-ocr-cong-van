// Client gọi OCR Service (PaddleOCR detect + VietOCR recognize) chạy trong Docker.
// Engine server chính xác hơn Tesseract trình duyệt với ảnh chụp; dữ liệu vẫn ở
// trong hạ tầng của đơn vị (self-host), không gửi lên dịch vụ đám mây bên thứ ba.
//
// Khởi động service:  docker compose up -d ocr-service

import { thuNhoAnhNeuQuaLon } from "./thuNhoAnh";
import { moTaiLieuPdf, thaCanvas } from "./ocrService";
import { dungDuocKhong, type LopChuTrang } from "./lopChuPdf";
import type { KetQuaTrangOcr, OcrLayout, OcrOutcome, OcrProgress, ServerOcrInfo } from "./ocrTypes";
import { gopKetQuaTrang } from "./gopKetQuaOcr";

const OCR_SERVICE_URL: string = import.meta.env.VITE_OCR_SERVICE_URL || "http://localhost:8000";

export type { ServerOcrInfo };

/** Kiểm tra OCR Service có đang chạy không (timeout ngắn để không chặn UI) */
export async function checkServerOcr(): Promise<ServerOcrInfo> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const response = await fetch(`${OCR_SERVICE_URL}/health`, { signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) return { available: false };
    const body = await response.json();
    return { available: true, detector: body.detector, recognizer: body.recognizer };
  } catch {
    return { available: false };
  }
}

async function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error("Không chuyển được trang PDF thành ảnh."))), "image/png");
  });
}

interface ServerOcrResponse {
  text: string;
  confidence: number | null;
  engine: string;
  durationMs: number;
  /** Khối thể thức do máy chủ phân vùng theo hình học; thiếu thì giao diện tự lùi */
  layout?: OcrLayout;
}

/**
 * Phân vùng thể thức cho một trang đọc thẳng, bằng ĐÚNG bộ luật mà đường ảnh dùng.
 *
 * Trường nghiệp vụ được bóc từ KHỐI chứ không từ chuỗi mốc, nên trang đọc thẳng vẫn
 * cần phân vùng. Mà phân vùng vốn chỉ ăn toạ độ dòng — chưa bao giờ cần tới ảnh.
 * Gửi toạ độ lên để máy chủ chạy cùng một hàm, thay vì viết bản sao thứ hai của
 * luật thể thức ở trình duyệt rồi hai bên trôi khỏi nhau.
 *
 * Hỏng thì trả undefined chứ không ném: mất bố cục chỉ làm giao diện lùi về cách dò
 * theo mốc chữ, còn chữ đọc thẳng thì vẫn nguyên vẹn và vẫn dùng được.
 */
async function layBoCucTuLopChu(lop: LopChuTrang): Promise<OcrLayout | undefined> {
  try {
    const response = await fetch(`${OCR_SERVICE_URL}/bo-cuc`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pageWidth: lop.rongTrang, pageHeight: lop.caoTrang, lines: lop.dong }),
    });
    if (!response.ok) return undefined;
    return (await response.json()).layout ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Nhịp báo tiến trình trong lúc chờ máy chủ nhận dạng một trang.
 *
 * VÌ SAO CẦN: một trang là MỘT lời gọi HTTP duy nhất, máy chủ không báo gì giữa
 * chừng. Với tài liệu một trang thì công thức cũ cho ra đúng 20% rồi đứng im suốt
 * 60-120 giây. Người dùng kết luận là treo — và họ bấm lại, mà mỗi lần bấm lại là
 * thêm một việc vào hàng đợi của máy chủ vốn chỉ chạy được một lượt một lúc.
 *
 * Thứ chứng minh hệ thống còn sống là SỐ GIÂY ĐÃ CHẠY, không phải phần trăm. Phần
 * trăm ở đây là ước lượng và chỉ bò tiệm cận, không bao giờ chạm đích — thà bò chậm
 * còn hơn nhảy tới 99% rồi đứng đó, vì cái sau lại giống treo y như cũ.
 */
function batDauDemGio(
  nhan: string,
  tu: number,
  den: number,
  onProgress?: (p: { label: string; percent: number }) => void,
) {
  const batDau = Date.now();
  const bao = () => {
    const giay = Math.round((Date.now() - batDau) / 1000);
    // Tiệm cận: sau ~45 giây đi được khoảng 2/3 quãng, và không bao giờ tới `den`.
    const phan = 1 - Math.exp(-giay / 45);
    onProgress?.({
      label: `${nhan} · đã chạy ${giay} giây`,
      percent: Math.min(den - 1, Math.round(tu + (den - tu) * phan)),
    });
  };
  bao();
  const dinhKy = setInterval(bao, 1000);
  return () => clearInterval(dinhKy);
}
async function postImage(blob: Blob, fileName: string, signal?: AbortSignal): Promise<ServerOcrResponse> {
  const form = new FormData();
  form.append("file", blob, fileName);
  const response = await fetch(`${OCR_SERVICE_URL}/ocr`, { method: "POST", body: form, signal });
  if (!response.ok) {
    // 503 là máy chủ ĐANG BẬN, không phải hỏng — và nó gửi kèm câu giải thích cho
    // người dùng. Nuốt câu đó rồi in "lỗi HTTP 503, xem log container" là biến một
    // lời nhắn hiểu được thành một câu chỉ lập trình viên đọc nổi, ngay lúc người
    // dùng chỉ cần biết "đợi vài phút rồi thử lại".
    if (response.status === 503) {
      const chiTiet = await response.json().catch(() => null);
      throw new Error(chiTiet?.detail || "Dịch vụ OCR đang bận, vui lòng thử lại sau ít phút.");
    }
    if (response.status === 504) {
      throw new Error(
        "Máy chủ OCR xử lý quá lâu nên kết nối bị ngắt. Thường là do máy chủ đang "
        + "nhiều việc. Đợi vài phút rồi thử lại, hoặc chọn Tesseract để nhận dạng "
        + "ngay trên máy bạn.",
      );
    }
    // Mã lỗi và gợi ý soi log là chuyện của người vận hành — đưa ra console, không
    // đưa lên màn hình văn thư (List bug P2 #12). Người dùng cần biết làm gì tiếp.
    console.warn(`[ocr] OCR Service trả HTTP ${response.status}. Kiểm tra container: docker compose logs ocr-service`);
    throw new Error(
      "Dịch vụ nhận dạng đang gặp sự cố, chưa đọc được văn bản này. Thử lại sau ít phút, "
      + "chọn Tesseract để nhận dạng ngay trên máy bạn, hoặc nhập metadata thủ công. "
      + "Nếu lặp lại, báo quản trị viên.",
    );
  }
  return response.json();
}


/**
 * Chạy OCR qua service PaddleOCR + VietOCR. PDF được dựng ảnh từng trang ngay
 * tại trình duyệt (pdfjs) rồi gửi lên; các trường nghiệp vụ bóc tách bằng cùng
 * bộ ocrFieldExtractor với engine Tesseract để so sánh công bằng (RQ4).
 */
/**
 * `signal` để BỎ TỆP GIỮA CHỪNG là dừng thật.
 *
 * Không có nó thì bấm X chỉ giấu kết quả đi: lượt OCR vẫn chạy hết, vẫn chiếm dịch
 * vụ OCR hàng phút, và tệp người dùng vừa chọn phải xếp hàng sau một việc không ai
 * còn cần. Với PDF nhiều trang thì mỗi trang là một lượt gọi riêng, nên ngoài việc
 * cắt lượt đang bay còn phải dừng luôn vòng lặp — nếu không nó vẫn gửi tiếp các
 * trang còn lại.
 */
export async function runServerOcr(
  file: File,
  onProgress?: (p: OcrProgress) => void,
  signal?: AbortSignal,
): Promise<OcrOutcome> {
  const startedAt = performance.now();
  const isPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
  const isImage = /\.(jpe?g|png)$/i.test(file.name) || /^image\/(jpeg|png)$/.test(file.type);
  if (!isPdf && !isImage) {
    throw new Error("OCR chỉ hỗ trợ file ảnh (JPG/PNG) hoặc PDF scan. Với DOC/DOCX vui lòng nhập metadata thủ công.");
  }

  onProgress?.({ label: "Đang chuẩn bị ảnh gửi OCR Service", percent: 10 });
  // TỪNG TRANG MỘT: dựng ảnh, gửi đi, thả bộ nhớ, rồi mới sang trang sau. Dựng sẵn
  // cả tệp vào mảng như trước là lý do thật khiến phải chặn cứng số trang — một
  // trang A4 chiếm gần 8 MB, vài trăm trang là sập tab. Làm theo lối này thì bộ nhớ
  // chỉ giữ một trang, và không còn giới hạn số trang nào nữa.
  const taiLieu = isPdf ? await moTaiLieuPdf(file) : null;
  const tongSoTrang = taiLieu?.tongSoTrang ?? 1;

  // Giữ kết quả TỪNG TRANG: màn tiếp nhận cần ghép lại theo thứ tự mới khi văn thư
  // đổi thứ tự trang sau khi OCR xong, không phải chạy lại hàng phút trên máy chủ.
  const trang: KetQuaTrangOcr[] = [];
  let engine = "PaddleOCR (det) + VietOCR (rec)";
  let soTrangDocThang = 0;
  for (let i = 0; i < tongSoTrang; i++) {
    if (signal?.aborted) throw new DOMException("Đã bỏ tệp", "AbortError");
    // ĐỌC THẲNG TRƯỚC, OCR SAU. Trang nào mang sẵn lớp chữ gốc thì lấy thẳng: đúng
    // từng ký tự tác giả đã gõ, xong tức thì, không tốn CPU máy chủ. Nhưng phải qua
    // cổng chặn của lopChuPdf.ts — nhiều bản quét có lớp chữ RÁC do máy quét OCR sẵn
    // rồi nhét vào, tin nó thì sai gấp ba lần so với tự OCR lại.
    if (taiLieu) {
      onProgress?.({
        label: `Đang đọc lớp chữ có sẵn trong PDF (trang ${i + 1}/${tongSoTrang})`,
        percent: 20 + Math.round((i / tongSoTrang) * 70),
      });
      const lop = await taiLieu.docLopChu(i + 1);
      const cong = dungDuocKhong(lop);
      if (cong.dungDuoc) {
        // Đọc thẳng thì không có chuyện nhận dạng sai, độ tin cậy đúng nghĩa là 100
        trang.push({ text: lop.chu, layout: await layBoCucTuLopChu(lop), confidence: 100, docThang: true });
        soTrangDocThang++;
        continue;
      }
    }

    // Mốc phần trăm của riêng trang này: đồng hồ sẽ bò trong khoảng đó, nên tài liệu
    // nhiều trang vẫn thấy thanh nhích đều qua từng trang.
    const tuDay = 20 + Math.round((i / tongSoTrang) * 70);
    const denDay = 20 + Math.round(((i + 1) / tongSoTrang) * 70);
    let blob: Blob;
    let ten: string;
    if (taiLieu) {
      const canvas = await taiLieu.dungAnhTrang(i + 1);
      blob = await canvasToBlob(canvas);
      thaCanvas(canvas);
      ten = `page-${i + 1}.png`;
    } else {
      // Ảnh điện thoại 48MP thì thu về cỡ đã đo CER trước khi gửi; ảnh nhỏ hơn gửi
      // nguyên (List bug P2 #11 — xem thuNhoAnh.ts).
      blob = await thuNhoAnhNeuQuaLon(file);
      ten = file.name;
    }
    // Đồng hồ chạy SUỐT lời gọi, và dừng dù thành công hay hỏng — quên dừng thì nó
    // đẩy tiến trình của một trang đã xong, và người dùng thấy phần trăm tự bò trong
    // khi chẳng có gì đang chạy.
    const dungDemGio = batDauDemGio(
      `PaddleOCR đang phát hiện vùng chữ, VietOCR đang nhận dạng (trang ${i + 1}/${tongSoTrang})`,
      tuDay, denDay, onProgress,
    );
    let result: ServerOcrResponse;
    try {
      result = await postImage(blob, ten, signal);
    } finally {
      dungDemGio();
    }
    trang.push({
      text: result.text,
      layout: result.layout,
      confidence: result.confidence === null || result.confidence === undefined ? undefined : result.confidence,
    });
    engine = result.engine || engine;
  }
  // Nói rõ trang nào đọc thẳng, trang nào OCR: người đối soát cần biết mình đang
  // xem chữ gốc chính xác tuyệt đối hay kết quả nhận dạng có thể sai.
  if (soTrangDocThang === tongSoTrang) engine = "Lớp chữ gốc trong PDF (đọc thẳng, không qua OCR)";
  else if (soTrangDocThang > 0) engine = `${soTrangDocThang}/${tongSoTrang} trang đọc thẳng lớp chữ gốc · còn lại ${engine}`;
  onProgress?.({ label: "Đang bóc tách trường nghiệp vụ", percent: 95 });

  const gop = gopKetQuaTrang(trang);
  return {
    text: gop.text,
    layout: gop.layout,
    confidence: gop.confidence,
    fields: gop.fields,
    trang,
    engine,
    pageCount: tongSoTrang,
    pageCountTotal: tongSoTrang,
    soTrangDocThang,
    durationMs: Math.round(performance.now() - startedAt),
  };
}
