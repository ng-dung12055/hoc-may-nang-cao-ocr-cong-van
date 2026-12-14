// Ca đo bằng dữ liệu giả lập: phát hiện sai định nghĩa FP/FN và lỗi đọc CSV.
import assert from "node:assert/strict";
import { parseCsv, normalize, evaluate } from "../../scripts/danh_gia_metadata.mjs";

const csv = parseCsv('ma_van_ban,trich_yeu\r\nA,"Nội dung, bổ sung"\r\nB,"hai\r\ndòng"\r\n');
assert.equal(csv.rows.length, 2);
assert.equal(csv.rows[0].trich_yeu, "Nội dung, bổ sung");
assert.equal(csv.rows[1].trich_yeu, "hai\r\ndòng");
assert.equal(normalize("  HÒA   Bình "), "hòa bình");
assert.notEqual(normalize("hòa"), normalize("hoa"));

const records = [
  { gold: { so_ky_hieu: "1/CV" }, predicted: { so_ky_hieu: "1/cv" } },
  { gold: { so_ky_hieu: "2/CV" }, predicted: { so_ky_hieu: "3/CV" } },
  { gold: { so_ky_hieu: "4/CV" }, predicted: {} },
  { gold: {}, predicted: {} },
];
const result = evaluate(records).fields.so_ky_hieu;
assert.deepEqual([result.tp, result.fp, result.fn, result.tn], [1, 1, 2, 1]);
assert.equal(result.exact_accuracy, 0.5);
assert.equal(result.precision, 0.5);
assert.equal(result.recall, 1 / 3);
console.log("Đánh giá metadata: CSV, chuẩn hóa và FP/FN PASS");
