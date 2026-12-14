// Tóm tắt trích rút (extractive summarization) cho văn bản hành chính tiếng Việt.
//
// Không dùng mô hình ngôn ngữ. Thuật toán là TF-ISF kết hợp trọng số vị trí — họ
// phương pháp thống kê cổ điển, chạy hoàn toàn trên máy người dùng và cho kết quả
// tái lập được (cùng đầu vào luôn ra cùng đầu ra), nên có thể kiểm chứng khi bảo vệ:
//
//   1. Tách văn bản thành câu.
//   2. Tính tần suất từ sau khi bỏ từ dừng tiếng Việt.
//   3. Điểm mỗi câu = trung bình trọng số từ trong câu, cộng thưởng cho câu mở đầu
//      (văn bản hành chính thường nêu mục đích ngay đoạn đầu) và câu chứa từ khóa
//      chỉ yêu cầu hành động ("đề nghị", "yêu cầu", "trước ngày"...).
//   4. Lấy N câu điểm cao nhất, sắp lại theo thứ tự xuất hiện để đoạn tóm tắt đọc xuôi.
//
// Câu tóm tắt là câu NGUYÊN VĂN trích từ văn bản, không phải câu do máy sinh ra —
// nên không có nguy cơ bịa nội dung.

/** Từ dừng tiếng Việt: xuất hiện dày ở mọi văn bản nên không mang thông tin phân biệt */
const STOP_WORDS = new Set([
  "và", "của", "có", "các", "được", "cho", "trong", "là", "với", "để", "này", "đó",
  "khi", "tại", "về", "từ", "đến", "theo", "như", "một", "những", "đã", "sẽ", "còn",
  "nếu", "thì", "mà", "nên", "vì", "do", "bởi", "cũng", "rất", "không", "phải", "hay",
  "hoặc", "trên", "dưới", "sau", "trước", "ra", "vào", "lên", "xuống", "đang", "bị",
  "tôi", "chúng", "ta", "họ", "nó", "ông", "bà", "anh", "chị", "ngày", "tháng", "năm",
]);

/** Từ khóa cho thấy câu chứa yêu cầu/nhiệm vụ — đáng được ưu tiên trong bản tóm tắt */
const ACTION_HINTS = [
  "đề nghị", "yêu cầu", "giao", "chủ trì", "phối hợp", "báo cáo", "hoàn thành",
  "trước ngày", "chậm nhất", "triển khai", "thực hiện", "kiểm tra", "rà soát",
];

/** Bỏ dấu và hạ chữ thường để so khớp từ không phụ thuộc cách gõ */
function normalizeWord(word: string): string {
  return word
    .toLocaleLowerCase("vi-VN")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d");
}

/**
 * Tách văn bản thành câu.
 * Ngắt ở dấu chấm/hỏi/than có khoảng trắng theo sau, ở xuống dòng, và ở đầu mục
 * đánh số kiểu "1." / "a)" — vốn rất phổ biến trong công văn.
 */
export function splitSentences(text: string): string[] {
  return text
    .replace(/\r/g, "")
    .split(/\n+|(?<=[.!?])\s+(?=[A-ZĐÀ-Ỹ0-9])/)
    .flatMap(block => block.split(/(?=(?:^|\s)(?:\d{1,2}[.)]|[a-z][.)])\s+[A-ZĐÀ-Ỹ])/))
    .map(sentence => sentence.trim())
    .filter(sentence => sentence.length >= 15);
}

/** Tần suất từ sau khi loại từ dừng và token quá ngắn */
function termFrequencies(sentences: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const sentence of sentences) {
    for (const raw of sentence.split(/[^\p{L}\p{N}]+/u)) {
      if (raw.length < 2) continue;
      const lower = raw.toLocaleLowerCase("vi-VN");
      if (STOP_WORDS.has(lower)) continue;
      const key = normalizeWord(raw);
      if (key.length < 2) continue;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return counts;
}

export interface SummaryResult {
  /** Đoạn tóm tắt ghép từ các câu trích nguyên văn */
  summary: string;
  /** Các câu được chọn, theo thứ tự xuất hiện trong văn bản gốc */
  sentences: string[];
  /** Từ khóa nổi bật, sắp theo tần suất giảm dần */
  keywords: string[];
  /** Tỷ lệ nén: số câu giữ lại / tổng số câu */
  compression: number;
  /** Tổng số câu đọc được từ văn bản gốc */
  totalSentences: number;
}

/**
 * Tóm tắt một văn bản bằng cách trích các câu mang nhiều thông tin nhất.
 *
 * @param text nội dung văn bản
 * @param maxSentences số câu tối đa giữ lại trong bản tóm tắt
 */
export function summarize(text: string, maxSentences = 3): SummaryResult {
  const sentences = splitSentences(text || "");
  if (sentences.length === 0) {
    return { summary: "", sentences: [], keywords: [], compression: 0, totalSentences: 0 };
  }
  if (sentences.length <= maxSentences) {
    return {
      summary: sentences.join(" "),
      sentences,
      keywords: topKeywords(termFrequencies(sentences)),
      compression: 1,
      totalSentences: sentences.length,
    };
  }

  const frequencies = termFrequencies(sentences);
  const maxFrequency = Math.max(...frequencies.values());

  const scored = sentences.map((sentence, index) => {
    const words = sentence
      .split(/[^\p{L}\p{N}]+/u)
      .filter(word => word.length >= 2 && !STOP_WORDS.has(word.toLocaleLowerCase("vi-VN")))
      .map(normalizeWord)
      .filter(word => word.length >= 2);

    if (words.length === 0) return { sentence, index, score: 0 };

    // Điểm nội dung: trung bình tần suất chuẩn hóa của các từ trong câu
    const contentScore = words.reduce((sum, word) => sum + (frequencies.get(word) || 0) / maxFrequency, 0) / words.length;

    // Câu đầu văn bản thường nêu căn cứ và mục đích ban hành
    const positionBonus = index === 0 ? 0.35 : index === 1 ? 0.15 : 0;

    // Câu chứa yêu cầu hành động là phần lãnh đạo cần nắm nhất
    const lowered = sentence.toLocaleLowerCase("vi-VN");
    const actionBonus = ACTION_HINTS.some(hint => lowered.includes(hint)) ? 0.25 : 0;

    // Phạt câu quá ngắn (thường là tiêu đề mục) và câu quá dài (khó đọc khi tóm tắt)
    const lengthPenalty = sentence.length < 40 ? 0.15 : sentence.length > 320 ? 0.1 : 0;

    return { sentence, index, score: contentScore + positionBonus + actionBonus - lengthPenalty };
  });

  const selected = [...scored]
    .sort((left, right) => right.score - left.score)
    .slice(0, maxSentences)
    .sort((left, right) => left.index - right.index);

  return {
    summary: selected.map(item => item.sentence).join(" "),
    sentences: selected.map(item => item.sentence),
    keywords: topKeywords(frequencies),
    compression: selected.length / sentences.length,
    totalSentences: sentences.length,
  };
}

function topKeywords(frequencies: Map<string, number>, limit = 6): string[] {
  return [...frequencies.entries()]
    .filter(([word, count]) => count > 1 && word.length > 3)
    .sort((left, right) => right[1] - left[1])
    .slice(0, limit)
    .map(([word]) => word);
}

/**
 * Rút các mốc thời hạn nêu trong văn bản ("trước ngày 15/08/2026", "chậm nhất 30/9").
 * Dùng để nhắc hạn xử lý mà không cần người dùng đọc hết nội dung.
 */
export function extractDeadlines(text: string): string[] {
  const matches = text.matchAll(
    /(trước ngày|chậm nhất(?: là)?(?: ngày)?|hạn cuối|trong ngày)\s*([0-3]?\d[/-][0-1]?\d(?:[/-]\d{2,4})?)/gi,
  );
  return [...new Set([...matches].map(match => `${match[1]} ${match[2]}`.replace(/\s+/g, " ").trim()))];
}
