// Kiem thu bo tom tat trich rut (src/app/utils/textSummary.ts).
//
// Diem can chung minh: ban tom tat gom cac cau NGUYEN VAN cua van ban goc,
// khong co cau nao do may sinh ra. Day la yeu cau bat buoc voi van ban hanh chinh.
import { summarize, splitSentences, extractDeadlines } from "../.build/textSummary.mjs";

const results = [];
const check = (name, ok, extra = "") => {
  results.push([name, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? ` — ${extra}` : ""}`);
};

const CONG_VAN = `Về việc tăng cường công tác bảo đảm an toàn thông tin mạng năm 2026
Thực hiện chỉ đạo của Ủy ban nhân dân thành phố về công tác chuyển đổi số, Sở Thông tin và Truyền thông đề nghị các đơn vị trực thuộc rà soát toàn bộ hệ thống thông tin đang vận hành.
Nội dung rà soát gồm: danh mục hệ thống thông tin, cấp độ an toàn đã được phê duyệt, phương án sao lưu dữ liệu và phương án ứng cứu sự cố.
Các đơn vị phân công đầu mối chịu trách nhiệm và tổ chức thực hiện theo đúng quy định hiện hành về an toàn thông tin.
Kết quả rà soát gửi về Sở Thông tin và Truyền thông trước ngày 15/09/2026 để tổng hợp báo cáo Ủy ban nhân dân thành phố.
Trong quá trình thực hiện, nếu có vướng mắc đề nghị liên hệ Phòng Công nghệ thông tin để được hướng dẫn.`;

console.log("=== Tách câu ===");
const sentences = splitSentences(CONG_VAN);
check("Tách được nhiều câu từ công văn", sentences.length >= 5, `${sentences.length} câu`);

console.log("\n=== Tóm tắt trích rút ===");
const result = summarize(CONG_VAN, 3);
check("Giữ đúng số câu yêu cầu", result.sentences.length === 3, `${result.sentences.length} câu`);

const allVerbatim = result.sentences.every(sentence => CONG_VAN.includes(sentence));
check("Mọi câu tóm tắt đều NGUYÊN VĂN trong bản gốc (không bịa nội dung)", allVerbatim);

const inOriginalOrder = result.sentences
  .map(sentence => CONG_VAN.indexOf(sentence))
  .every((position, index, list) => index === 0 || position > list[index - 1]);
check("Các câu giữ đúng thứ tự xuất hiện để đọc xuôi", inOriginalOrder);

check("Tỷ lệ nén nhỏ hơn 1 (thực sự có rút gọn)",
  result.compression < 1, `${Math.round(result.compression * 100)}% độ dài gốc`);
check("Tổng số câu được báo cáo đúng",
  result.totalSentences === sentences.length, `${result.totalSentences} câu`);

console.log("\n=== Kết quả tái lập được ===");
const again = summarize(CONG_VAN, 3);
check("Cùng đầu vào luôn cho cùng đầu ra", again.summary === result.summary);

console.log("\n=== Từ khóa ===");
check("Rút được từ khóa nổi bật", result.keywords.length > 0, result.keywords.join(", "));
check("Từ khóa không chứa từ dừng",
  !result.keywords.some(word => ["cua", "cac", "duoc", "cho"].includes(word)));

console.log("\n=== Mốc thời hạn ===");
const deadlines = extractDeadlines(CONG_VAN);
check("Nhận ra mốc thời hạn nêu trong văn bản",
  deadlines.some(item => item.includes("15/09/2026")), deadlines.join(" | "));

console.log("\n=== Trường hợp biên ===");
const empty = summarize("", 3);
check("Văn bản rỗng trả về kết quả rỗng, không lỗi",
  empty.sentences.length === 0 && empty.summary === "");

const short = summarize("Đây là một câu duy nhất trong văn bản này.", 3);
check("Văn bản ngắn hơn số câu yêu cầu vẫn trả nguyên văn",
  short.sentences.length === 1 && short.compression === 1);

const noDeadline = extractDeadlines("Văn bản này không nêu thời hạn cụ thể nào.");
check("Không có thời hạn thì trả mảng rỗng, không đoán bừa", noDeadline.length === 0);

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0
  ? "\nTẤT CẢ TEST TÓM TẮT PASS"
  : `\n${failed.length} TEST FAIL`);
process.exit(failed.length === 0 ? 0 : 1);
