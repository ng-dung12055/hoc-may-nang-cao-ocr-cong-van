// Dịch vụ OCR thật chạy hoàn toàn phía trình duyệt.
// Engine: tesseract.js (Tesseract WASM) với dữ liệu ngôn ngữ tiếng Việt "vie".
// PDF được render trang đầu thành ảnh bằng pdfjs-dist trước khi đưa vào OCR.
// Lưu ý: lần OCR đầu tiên cần internet để tải vie.traineddata (~vài MB) từ CDN;
// các lần sau dùng cache của trình duyệt.

import { createWorker } from "tesseract.js";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { extractDocumentFields, type OcrExtractedFields } from "./ocrFieldExtractor";
import { lopChuTuManh, type LopChuTrang, type ManhChu } from "./lopChuPdf";
import { dongTuTesseract } from "./dongTrenAnh";
import type { DongTrenAnh } from "./ocrTypes";

/**
 * Thêm đuôi truy vấn để ÉP TRÌNH DUYỆT TẢI LẠI worker của pdfjs.
 *
 * Vì sao cần: nginx từng trả tệp .mjs với kiểu application/octet-stream, mà trình
 * duyệt thì từ chối thực thi ES module có kiểu nội dung không phải JavaScript.
 * Lỗi đã chữa ở tầng máy chủ, NHƯNG thư mục assets được phục vụ kèm
 * `Cache-Control: immutable, max-age=1 năm` — nên trình duyệt nào đã trót lưu bản
 * hỏng sẽ không hỏi lại máy chủ suốt một năm, và người dùng vẫn thấy y nguyên câu
 * "Failed to fetch dynamically imported module" dù máy chủ đã đúng từ lâu.
 *
 * Tên tệp do Vite đặt theo VÂN TAY NỘI DUNG, mà nội dung worker không hề đổi, nên
 * dựng lại bao nhiêu lần cũng ra đúng cái tên cũ và cache vẫn trúng. Đổi đuôi truy
 * vấn là cách rẻ nhất để có một địa chỉ khác: cache cũ không khớp, trình duyệt tải
 * lại một lần, và từ đó nhận đúng kiểu nội dung.
 *
 * Tăng số này nếu sau này lại gặp một lần hỏng cache tương tự.
 */
pdfjsLib.GlobalWorkerOptions.workerSrc = `${pdfWorkerUrl}?v=2`;

/**
 * Thư mục chứa bộ giải nén ảnh dạng WebAssembly của pdfjs.
 *
 * PHẢI khai báo, nếu không thì BA kiểu nén ảnh sau KHÔNG GIẢI NÉN ĐƯỢC:
 *
 *   CCITTFax G3/G4  máy quét văn phòng để chế độ đen trắng — phổ biến nhất
 *   JBIG2           máy quét đời mới
 *   JPEG2000        ảnh nén cao
 *
 * Từ phiên bản 6, pdfjs bỏ bộ giải mã viết bằng JavaScript của cả ba và chuyển hẳn
 * sang wasm nạp lúc chạy (CCITTFax dùng chung module với JBIG2 — xem lớp
 * `JBig2CCITTFaxImage` trong pdf.worker.mjs, nên ảnh CCITT hỏng lại báo "Jbig2Error"
 * khá khó hiểu). Thiếu tham số này thì pdfjs thử nạp địa chỉ "null…" rồi bỏ cuộc.
 * JPEG và Flate không ảnh hưởng vì vẫn giải bằng JavaScript.
 *
 * Hỏng theo kiểu IM LẶNG và rất dễ tưởng là lỗi OCR: trang vẫn dựng ra ảnh, vẫn
 * đủ kích thước, chỉ là TRẮNG TRƠN vì lớp ảnh quét bị bỏ qua. Phần vẽ bằng vector
 * — con dấu chữ ký số chẳng hạn — vẫn hiện, nên OCR vẫn trả về vài chữ, vẫn báo
 * độ tin cậy cao và vẫn coi như thành công.
 *
 * Đường dẫn phải là THƯ MỤC có gạch chéo cuối: pdfjs tự ghép tên tệp vào sau.
 * Thư mục do plugin `pdfjsWasmAssets` trong vite.config.ts đặt vào.
 *
 * Neo vào GỐC SITE, tuyệt đối không dùng document.baseURI: baseURI là địa chỉ màn
 * hình đang mở, nên ở /vtdv/receive nó cho ra /vtdv/pdfjs-wasm/ — không có thật.
 * Và vì đây là ứng dụng một trang, mọi địa chỉ lạ đều rơi vào try_files ...
 * /index.html, tức máy chủ trả về HTTP 200 kèm trang HTML chứ không phải 404. Nếu
 * chỉ kiểm response.ok thì lỗi này lọt qua trót lọt; phải nhìn cả kiểu nội dung.
 */
const thuMucPdfjs = (ten: string) =>
  new URL(`${import.meta.env.BASE_URL}${ten}/`, window.location.origin).href;

const PDFJS_WASM_URL = thuMucPdfjs("pdfjs-wasm");

/**
 * Dữ liệu 14 phông chuẩn của PDF, dùng khi tệp KHÔNG NHÚNG phông.
 *
 * Không phải chuyện hiếm: đo trên bộ data/OCR, 42 trên 112 phông ở trang đầu là
 * loại không nhúng. Thiếu thư mục này thì pdfjs thay bằng phông khác, chữ dựng ra
 * sai bề rộng và sai mặt chữ — mà OCR thì đọc đúng cái ảnh sai ấy.
 */
const PDFJS_FONT_URL = thuMucPdfjs("pdfjs-fonts");

/** Bảng mã của phông CID. Ít gặp trong công văn nhưng thiếu thì chữ ra ô vuông. */
const PDFJS_CMAP_URL = thuMucPdfjs("pdfjs-cmaps");

/** Dưới ngưỡng này thì coi trang là trắng. Một trang chữ bình thường khoảng 7%. */
const TI_LE_MUC_COI_LA_TRANG = 0.005;

let ketQuaKiemWasm: Promise<string | null> | null = null;

/**
 * Kiểm bộ giải nén ảnh có lấy được không. Trả về null nếu ổn, câu tả lỗi nếu không.
 *
 * KHÔNG ném lỗi và KHÔNG chặn OCR: phần lớn công văn nén JPEG hay Flate, pdfjs giải
 * bằng JavaScript nên chạy tốt kể cả khi thiếu wasm. Chặn hết là làm hỏng những ca
 * vốn đang chạy được. Kết quả ở đây chỉ dùng để GIẢI THÍCH khi có trang trắng.
 *
 * Kiểm cả kiểu nội dung chứ không chỉ mã 200: WebAssembly từ chối mọi kiểu khác
 * application/wasm, mà nginx thiếu khai báo mime thì vẫn trả 200 kèm
 * application/octet-stream — đúng cái bẫy đã dính một lần với tệp .mjs.
 */
function kiemBoGiaiNenAnh(): Promise<string | null> {
  ketQuaKiemWasm ??= (async () => {
    const dia = `${PDFJS_WASM_URL}jbig2.wasm`;
    let phanHoi: Response;
    try {
      phanHoi = await fetch(dia, { method: "HEAD" });
    } catch (e) {
      // Hỏng mạng thì đừng nhớ kết quả, lần sau còn thử lại được
      ketQuaKiemWasm = null;
      return `không gọi được ${dia} (${e instanceof Error ? e.message : e}).`;
    }
    if (!phanHoi.ok) return `máy chủ trả HTTP ${phanHoi.status} cho ${dia}.`;
    const kieu = phanHoi.headers.get("content-type") ?? "(không có)";
    if (!kieu.includes("wasm")) return `${dia} trả kiểu nội dung "${kieu}" thay vì application/wasm.`;
    return null;
  })();
  return ketQuaKiemWasm;
}

/** Tỉ lệ điểm ảnh tối trên canvas. Lấy mẫu thưa cho rẻ — chỉ cần biết trắng hay không. */
function tiLeMuc(context: CanvasRenderingContext2D, canvas: HTMLCanvasElement): number {
  const d = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const BUOC = 16 * 4; // xét 1 trên 16 điểm ảnh
  let toi = 0;
  let xet = 0;
  for (let p = 0; p < d.length; p += BUOC) {
    xet++;
    if (d[p + 3] !== 0 && d[p] < 128) toi++;
  }
  return xet ? toi / xet : 0;
}

export { extractDocumentFields };
export type { OcrExtractedFields };
export type { OcrProgress, OcrOutcome } from "./ocrTypes";

import type { OcrProgress, OcrOutcome } from "./ocrTypes";

const STAGE_LABELS: Record<string, string> = {
  "loading tesseract core": "Đang nạp lõi Tesseract WASM",
  "initializing tesseract": "Đang khởi tạo Tesseract",
  "loading language traineddata": "Đang tải dữ liệu tiếng Việt",
  "initializing api": "Đang chuẩn bị bộ nhận dạng",
  "recognizing text": "Đang nhận dạng văn bản",
};

/**
 * Trần số trang OCR cho một tệp PDF.
 *
 * TRƯỚC ĐÂY LÀ 2, VÀ CẮT ÂM THẦM. Công văn 4 trang tải lên chỉ được đọc 2 trang
 * đầu, không một lời nào báo cho văn thư — màn đối soát hiện ra một văn bản trông
 * hoàn chỉnh, thiếu hẳn phần cuối gồm cả nơi nhận và khối ký. Với văn bản quy phạm
 * thì đó là mất nội dung có giá trị pháp lý mà không ai biết.
 *
 * 20 trang phủ gần hết công văn hành chính thật (bộ mẫu 30 văn bản: trung vị 9
 * trang). Vẫn phải có trần, vì có tệp lên tới 284 trang phụ lục biểu mẫu — ở 117
 * giây một trang trên máy chủ thì hết chín tiếng.
 *
 * Quan trọng hơn con số: khi có cắt bớt thì PHẢI NÓI RA. Xem pageCountTotal.
 */

/** Chiều rộng tối thiểu (px) sau tiền xử lý cho lượt OCR toàn trang */
const FULL_PASS_MIN_WIDTH = 1600;
/** Chiều rộng mục tiêu cho lượt OCR phóng to vùng tiêu đề */
const HEADER_PASS_WIDTH = 2400;
/** Tỷ lệ chiều cao phía trên của trang được coi là vùng tiêu đề */
const HEADER_CROP_RATIO = 0.35;

async function fileToCanvas(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas;
}

/**
 * Tiền xử lý ảnh trước khi OCR (kỹ thuật nêu trong thuyết minh đề tài):
 * phóng to đủ dpi, chuyển ảnh xám và kéo giãn tương phản theo percentile 2–98.
 * Giúp Tesseract đọc tốt hơn nhiều với ảnh chụp điện thoại có nền màu/dấu đỏ.
 */
function preprocessCanvas(source: HTMLCanvasElement, cropTopRatio = 1, targetWidth = FULL_PASS_MIN_WIDTH): HTMLCanvasElement {
  const cropHeight = Math.max(1, Math.round(source.height * cropTopRatio));
  const scale = Math.max(1, targetWidth / source.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(cropHeight * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, source.width, cropHeight, 0, 0, canvas.width, canvas.height);

  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  const histogram = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) {
    const gray = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) | 0;
    data[i] = gray;
    histogram[gray]++;
  }
  const totalPixels = data.length / 4;
  let low = 0;
  let high = 255;
  let cumulative = 0;
  for (let value = 0; value < 256; value++) {
    cumulative += histogram[value];
    if (cumulative >= totalPixels * 0.02) { low = value; break; }
  }
  cumulative = 0;
  for (let value = 0; value < 256; value++) {
    cumulative += histogram[value];
    if (cumulative >= totalPixels * 0.98) { high = value; break; }
  }
  const range = Math.max(1, high - low);
  for (let i = 0; i < data.length; i += 4) {
    const stretched = Math.max(0, Math.min(255, Math.round((data[i] - low) * 255 / range)));
    data[i] = stretched;
    data[i + 1] = stretched;
    data[i + 2] = stretched;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/**
 * Ước lượng góc nghiêng của ảnh chụp (độ) bằng phương pháp projection profile:
 * thử các góc trong khoảng ±4°, góc nào cho phương sai tổng độ tối theo hàng
 * lớn nhất (các dòng chữ thẳng hàng nhất) là góc nghiêng cần bù.
 */
function estimateSkewDegrees(source: HTMLCanvasElement): number {
  const targetWidth = 700;
  const scale = Math.min(1, targetWidth / source.width);
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));

  const rotated = document.createElement("canvas");
  rotated.width = width;
  rotated.height = height;
  const context = rotated.getContext("2d", { willReadFrequently: true })!;

  const rowVarianceAt = (degrees: number): number => {
    context.save();
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.translate(width / 2, height / 2);
    context.rotate(degrees * Math.PI / 180);
    context.drawImage(source, 0, 0, source.width, source.height, -width / 2, -height / 2, width, height);
    context.restore();
    const data = context.getImageData(0, 0, width, height).data;
    const rowDarkness = new Float64Array(height);
    for (let y = 0; y < height; y++) {
      let sum = 0;
      const rowStart = y * width * 4;
      for (let x = 0; x < width; x++) {
        const i = rowStart + x * 4;
        const gray = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
        if (gray < 140) sum++;
      }
      rowDarkness[y] = sum;
    }
    const mean = rowDarkness.reduce((a, b) => a + b, 0) / height;
    let variance = 0;
    for (let y = 0; y < height; y++) variance += (rowDarkness[y] - mean) ** 2;
    return variance / height;
  };

  let bestAngle = 0;
  let bestScore = -1;
  for (let degrees = -4; degrees <= 4; degrees += 0.5) {
    const score = rowVarianceAt(degrees);
    if (score > bestScore) {
      bestScore = score;
      bestAngle = degrees;
    }
  }
  return bestAngle;
}

function rotateCanvas(source: HTMLCanvasElement, degrees: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(degrees * Math.PI / 180);
  context.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

/**
 * Nhị phân hóa thích ứng Sauvola (cửa sổ trượt qua integral image) — tách chữ
 * khỏi nền khi ánh sáng không đều, bóng đổ, nền màu: T = m·(1 + k·(s/R − 1)).
 * Đầu vào nên là canvas đã qua preprocessCanvas (ảnh xám, đã phóng to).
 */
function adaptiveBinarizeCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const width = source.width;
  const height = source.height;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(source, 0, 0);
  const image = context.getImageData(0, 0, width, height);
  const data = image.data;

  // Integral image của mức xám và bình phương mức xám
  const integral = new Float64Array((width + 1) * (height + 1));
  const integralSq = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    let rowSumSq = 0;
    for (let x = 0; x < width; x++) {
      const gray = data[(y * width + x) * 4];
      rowSum += gray;
      rowSumSq += gray * gray;
      const idx = (y + 1) * (width + 1) + (x + 1);
      integral[idx] = integral[idx - (width + 1)] + rowSum;
      integralSq[idx] = integralSq[idx - (width + 1)] + rowSumSq;
    }
  }

  const HALF_WINDOW = 16;
  const K = 0.25;
  const R = 128;
  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - HALF_WINDOW);
    const y2 = Math.min(height - 1, y + HALF_WINDOW);
    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - HALF_WINDOW);
      const x2 = Math.min(width - 1, x + HALF_WINDOW);
      const area = (x2 - x1 + 1) * (y2 - y1 + 1);
      const a = (y2 + 1) * (width + 1) + (x2 + 1);
      const b = y1 * (width + 1) + (x2 + 1);
      const c = (y2 + 1) * (width + 1) + x1;
      const d = y1 * (width + 1) + x1;
      const sum = integral[a] - integral[b] - integral[c] + integral[d];
      const sumSq = integralSq[a] - integralSq[b] - integralSq[c] + integralSq[d];
      const mean = sum / area;
      const std = Math.sqrt(Math.max(0, sumSq / area - mean * mean));
      const threshold = mean * (1 + K * (std / R - 1));
      const i = (y * width + x) * 4;
      const value = data[i] < threshold ? 0 : 255;
      data[i] = value;
      data[i + 1] = value;
      data[i + 2] = value;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/**
 * Mở tệp PDF và dựng ảnh TỪNG TRANG MỘT theo yêu cầu.
 *
 * TRƯỚC ĐÂY DỰNG HẾT MỌI TRANG VÀO MẢNG rồi mới trả về, và đó mới là lý do thật
 * khiến phải chặn cứng ở 2 trang. Một trang A4 dựng ở scale 2 chiếm khoảng 1184 x
 * 1668 x 4 byte ≈ 7,9 MB trong bộ nhớ; giữ cả 284 trang của tệp phụ lục dài nhất
 * trong bộ mẫu là 2,2 GB — tab trình duyệt chết trước khi OCR xong trang đầu.
 *
 * Dựng từng trang rồi thả ngay sau khi gửi đi thì bộ nhớ chỉ giữ MỘT trang, và
 * không còn lý do gì phải giới hạn số trang nữa.
 */
export async function moTaiLieuPdf(file: File) {
  const data = await file.arrayBuffer();
  // Hỏi trước, để lúc một trang dựng ra trắng trơn thì đã biết vì sao
  const boGiaiNen = kiemBoGiaiNenAnh();
  const loadingTask = pdfjsLib.getDocument({
    data,
    wasmUrl: PDFJS_WASM_URL,
    standardFontDataUrl: PDFJS_FONT_URL,
    cMapUrl: PDFJS_CMAP_URL,
    cMapPacked: true,
  });
  const pdf = await loadingTask.promise;

  return {
    tongSoTrang: pdf.numPages,
    /**
     * Lớp chữ có sẵn của trang kèm toạ độ từng dòng, nếu tệp mang theo.
     *
     * Toạ độ quy về hệ của ẢNH TRANG — gốc ở góc trên trái, y hướng xuống — chứ
     * không giữ hệ của PDF vốn có gốc ở góc dưới trái. Nhờ vậy dòng lấy từ lớp chữ
     * và khung chữ do OCR dò ra nằm chung một hệ quy chiếu, và phần phân vùng thể
     * thức trên máy chủ dùng lại được y nguyên cho cả hai đường.
     *
     * Việc xét có tin lớp chữ này hay không nằm ở lopChuPdf.ts.
     */
    async docLopChu(chiSo: number): Promise<LopChuTrang> {
      const page = await pdf.getPage(chiSo);
      const viewport = page.getViewport({ scale: 1 });
      const noiDung = await page.getTextContent();

      const manh: ManhChu[] = [];
      for (const it of noiDung.items) {
        if (!("str" in it) || !it.str.trim()) continue;
        const m = pdfjsLib.Util.transform(viewport.transform, it.transform);
        // Chiều cao chữ lấy từ ma trận đã biến đổi, không lấy it.height: một số tệp
        // để height bằng 0 và khi đó mọi dòng dồn hết vào một hàng.
        const cao = Math.hypot(m[1], m[3]) || it.height || 1;
        manh.push({ text: it.str, x0: m[4], y0: m[5] - cao, x1: m[4] + (it.width || 0), y1: m[5] });
      }
      page.cleanup();
      return lopChuTuManh(manh, viewport.width, viewport.height);
    },
    async dungAnhTrang(chiSo: number): Promise<HTMLCanvasElement> {
      const page = await pdf.getPage(chiSo);
      // Scale ~2 cho đủ dpi để đọc chữ cỡ 12-14pt
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d")!;
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      // Thả tài nguyên của trang ngay: pdfjs giữ bộ đệm ảnh gốc cho tới khi được bảo bỏ
      page.cleanup();

      // Trang trắng KHÔNG tự nó là lỗi — công văn quét hai mặt thường có mặt sau
      // trắng. Chỉ kết luận là hỏng khi trắng ĐỒNG THỜI với việc bộ giải nén không
      // lấy được; hai điều kiện cùng lúc thì gần như chắc chắn là ảnh không giải
      // nén ra được chứ không phải tờ giấy trắng.
      const loiBoGiaiNen = await boGiaiNen;
      if (loiBoGiaiNen && tiLeMuc(context, canvas) < TI_LE_MUC_COI_LA_TRANG) {
        throw new Error(
          `Trang ${chiSo} dựng ra trắng trơn vì không nạp được bộ giải nén ảnh của pdfjs: ${loiBoGiaiNen} ` +
            `Ảnh quét nén CCITT G4, JBIG2 hay JPEG2000 đều cần bộ này. ` +
            `Kiểm tra thư mục ${PDFJS_WASM_URL} trên máy chủ web.`,
        );
      }
      return canvas;
    },
    async dong() {
      await loadingTask.destroy();
    },
  };
}

/**
 * Thả bộ nhớ của một canvas đã dùng xong.
 *
 * Đặt kích thước về 0 là cách duy nhất buộc trình duyệt thu hồi vùng đệm ảnh ngay;
 * chỉ bỏ tham chiếu thì phải chờ bộ dọn rác, mà với hàng trăm trang thì bộ nhớ đã
 * chạm trần từ lâu trước lúc nó chạy.
 */
export function thaCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Chạy OCR thật trên file người dùng tải lên (ảnh JPG/PNG hoặc PDF).
 * DOC/DOCX không phải ảnh nên không OCR được — hàm sẽ ném lỗi có thông báo rõ.
 */
export async function runOcrOnFile(
  file: File,
  onProgress?: (p: OcrProgress) => void,
  /** Bộ dữ liệu ngôn ngữ Tesseract; lấy từ cấu hình `ocr_lang` của hệ thống */
  language = "vie",
): Promise<OcrOutcome> {
  const startedAt = performance.now();
  const isPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
  const isImage = /\.(jpe?g|png)$/i.test(file.name) || /^image\/(jpeg|png)$/.test(file.type);
  if (!isPdf && !isImage) {
    throw new Error("OCR chỉ hỗ trợ file ảnh (JPG/PNG) hoặc PDF scan. Với DOC/DOCX vui lòng nhập metadata thủ công.");
  }

  // Đường Tesseract chạy trong trình duyệt, chậm hơn máy chủ nhiều lần, nên vẫn
  // dựng sẵn các trang vào mảng — nhưng KHÔNG còn chặn số trang. Ai chọn engine này
  // cho tệp hàng trăm trang thì sẽ chờ rất lâu, đó là lựa chọn của họ, miễn là hệ
  // thống không âm thầm bỏ bớt nội dung.
  let tongSoTrangPdf = 1;
  let pdfSources: HTMLCanvasElement[] | null = null;
  if (isPdf) {
    const taiLieu = await moTaiLieuPdf(file);
    tongSoTrangPdf = taiLieu.tongSoTrang;
    pdfSources = [];
    for (let i = 1; i <= taiLieu.tongSoTrang; i++) {
      onProgress?.({ label: `Đang dựng ảnh trang ${i}/${taiLieu.tongSoTrang} từ PDF`,
                     percent: Math.round((i - 1) / taiLieu.tongSoTrang * 15) });
      pdfSources.push(await taiLieu.dungAnhTrang(i));
    }
    await taiLieu.dong();
    if (pdfSources.length === 0) throw new Error("Không đọc được trang nào từ file PDF.");
  }

  // Chiến lược thích ứng 3 lượt: (1) ảnh gốc — Tesseract tự nhị phân hóa thường
  // cho kết quả tốt nhất; (2) nếu thiếu trường tiêu đề: ảnh tiền xử lý; (3) vẫn
  // thiếu: cắt vùng tiêu đề, phóng to và nhận dạng riêng.
  type OcrPhase = "full" | "enhanced" | "header" | "binarized";
  let phase: OcrPhase = "full";
  const PHASE_LABELS: Record<OcrPhase, string> = {
    full: "Đang nhận dạng văn bản",
    enhanced: "Đang khử nghiêng, tiền xử lý ảnh và nhận dạng lại",
    header: "Đang nhận dạng kỹ vùng tiêu đề (số hiệu, ngày, cơ quan)",
    binarized: "Đang tách chữ khỏi nền (nhị phân hóa thích ứng) và thử lần cuối",
  };
  const worker = await createWorker(language, 1, {
    logger: (message: { status?: string; progress?: number }) => {
      if (!message.status) return;
      const stageProgress = Math.round((message.progress ?? 0) * 100);
      let label: string;
      let percent: number;
      if (message.status !== "recognizing text") {
        label = STAGE_LABELS[message.status] || message.status;
        percent = Math.min(29, 15 + Math.round(stageProgress * 0.14));
      } else {
        label = PHASE_LABELS[phase];
        if (phase === "full") percent = 30 + Math.round(stageProgress * 0.3);
        else if (phase === "enhanced") percent = 60 + Math.round(stageProgress * 0.15);
        else if (phase === "header") percent = 75 + Math.round(stageProgress * 0.12);
        else percent = 87 + Math.round(stageProgress * 0.12);
      }
      onProgress?.({ label, percent });
    },
  });

  try {
    // Lượt 1: ảnh gốc (PDF đã render sẵn thành canvas)
    const primaryInputs: (HTMLCanvasElement | File)[] = pdfSources ?? [file];
    const pageTexts: string[] = [];
    let confidenceSum = 0;
    let dongTrangDau: DongTrenAnh[] | undefined;
    for (const [i, input] of primaryInputs.entries()) {
      // Trang đầu xin thêm toạ độ từng từ cho màn soát chính tả (tô chữ sai lên ảnh)
      const { data } = await worker.recognize(input, {}, i === 0 ? { text: true, blocks: true } : undefined);
      pageTexts.push(data.text);
      confidenceSum += data.confidence;
      if (i === 0) {
        let rong = 0, cao = 0;
        if (input instanceof HTMLCanvasElement) { rong = input.width; cao = input.height; }
        else { const bm = await createImageBitmap(input); rong = bm.width; cao = bm.height; bm.close(); }
        dongTrangDau = dongTuTesseract(data.blocks, rong, cao);
      }
    }
    let text = pageTexts.join("\n\n").trim();
    let confidence = Math.round((confidenceSum / primaryInputs.length) * 10) / 10;
    const fields = extractDocumentFields(text);
    const missingHeaderFields = () => !fields.docNo || !fields.issueDate || !fields.from;
    const mergeMissing = (extra: OcrExtractedFields) => {
      fields.docNo = fields.docNo || extra.docNo;
      fields.issueDate = fields.issueDate || extra.issueDate;
      fields.from = fields.from || extra.from;
      fields.subject = fields.subject || extra.subject;
      fields.type = fields.type || extra.type;
    };

    let sourceCanvas: HTMLCanvasElement | null = pdfSources?.[0] ?? null;
    let deskewedCanvas: HTMLCanvasElement | null = null;

    // Ảnh chụp thường bị nghiêng vài độ — bù nghiêng trước khi chạy các lượt sau
    const getDeskewed = async (): Promise<HTMLCanvasElement> => {
      if (!deskewedCanvas) {
        sourceCanvas = sourceCanvas || await fileToCanvas(file);
        const angle = estimateSkewDegrees(sourceCanvas);
        deskewedCanvas = Math.abs(angle) >= 0.5 ? rotateCanvas(sourceCanvas, -angle) : sourceCanvas;
      }
      return deskewedCanvas;
    };

    // Lượt 2: khử nghiêng + tiền xử lý (ảnh xám, kéo giãn tương phản, phóng to)
    if (missingHeaderFields()) {
      phase = "enhanced";
      onProgress?.({ label: PHASE_LABELS.enhanced, percent: 60 });
      const { data } = await worker.recognize(preprocessCanvas(await getDeskewed()));
      mergeMissing(extractDocumentFields(data.text));
      if (data.confidence > confidence) {
        text = data.text.trim();
        confidence = Math.round(data.confidence * 10) / 10;
      }
    }

    // Lượt 3: cắt vùng tiêu đề, phóng to gấp đôi — cho số/ngày viết tay cơ hội tốt nhất
    if (missingHeaderFields()) {
      phase = "header";
      onProgress?.({ label: PHASE_LABELS.header, percent: 75 });
      const { data } = await worker.recognize(preprocessCanvas(await getDeskewed(), HEADER_CROP_RATIO, HEADER_PASS_WIDTH));
      mergeMissing(extractDocumentFields(data.text));
    }

    // Lượt 4: nhị phân hóa thích ứng Sauvola trên vùng tiêu đề — tách chữ khỏi
    // nền màu/bóng đổ khi ánh sáng không đều (ảnh chụp điện thoại)
    if (missingHeaderFields()) {
      phase = "binarized";
      onProgress?.({ label: PHASE_LABELS.binarized, percent: 87 });
      const headerCrop = preprocessCanvas(await getDeskewed(), HEADER_CROP_RATIO, HEADER_PASS_WIDTH);
      const { data } = await worker.recognize(adaptiveBinarizeCanvas(headerCrop));
      mergeMissing(extractDocumentFields(data.text));
    }

    return {
      text,
      confidence,
      fields,
      engine: "Tesseract WASM (tesseract.js) · vie · nhận dạng thích ứng đa lượt",
      pageCount: primaryInputs.length,
      pageCountTotal: tongSoTrangPdf,
      durationMs: Math.round(performance.now() - startedAt),
      dongTrangDau,
    };
  } finally {
    await worker.terminate();
  }
}
