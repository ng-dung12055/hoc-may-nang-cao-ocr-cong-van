// Bộ tách câu lệnh của tệp nâng cấp lược đồ.
//
// Có bài kiểm thử riêng vì đây là chỗ đã làm SẬP API trên máy chủ: cùng một mã, máy
// phát triển chạy tốt còn máy chủ khởi động lại vòng vòng, chỉ vì tệp .sql tới nơi
// dưới dạng CRLF. Nhập trực tiếp mã nguồn thật (tệp thuần ESM, không phụ thuộc gì)
// nên không cần đóng gói trước.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { tachCauLenh } from "../../services/api/src/sqlNangCap.js";

const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
let failures = 0;
const check = (name, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}: ${name} — nhận: ${JSON.stringify(actual)}${ok ? "" : ` (mong đợi: ${JSON.stringify(expected)})`}`);
};

console.log("=== Bỏ chú thích, cắt theo dấu chấm phẩy ===");
check("Nhiều câu trên nhiều dòng", tachCauLenh("ALTER TABLE a ADD COLUMN b int;\nDELETE FROM c WHERE d = 'e';"),
  ["ALTER TABLE a ADD COLUMN b int", "DELETE FROM c WHERE d = 'e'"]);
check("Chú thích cả dòng bị bỏ", tachCauLenh("-- ghi chú\nSELECT 1;"), ["SELECT 1"]);
check("Chú thích cuối dòng bị bỏ", tachCauLenh("SELECT 1; -- ghi chú"), ["SELECT 1"]);
check("Tệp chỉ có chú thích cho mảng rỗng", tachCauLenh("-- không có gì\n-- cũng không\n"), []);
check("Dấu chấm phẩy thừa không sinh câu rỗng", tachCauLenh("SELECT 1;;\n\n;"), ["SELECT 1"]);

// --- Đúng ca đã làm sập máy chủ.
//     `.` trong biểu thức chính quy KHÔNG khớp \r, nên trên bản CRLF thì `--.*$`
//     không khớp dòng nào: chú thích còn nguyên, và $$ trong chú thích làm hàm ném
//     lỗi -> API không khởi động nổi. Máy phát triển không lộ vì tệp ở đó là LF.
console.log("=== Xuống dòng kiểu Windows (ca đã làm sập API trên máy chủ) ===");
check("CRLF: chú thích vẫn bị bỏ", tachCauLenh("-- ghi chú\r\nSELECT 1;\r\n"), ["SELECT 1"]);
check("CRLF: câu lệnh không dính \\r", tachCauLenh("ALTER TABLE a ADD COLUMN b int;\r\nSELECT 2;\r\n"),
  ["ALTER TABLE a ADD COLUMN b int", "SELECT 2"]);
check("CR đơn (kiểu Mac cũ) cũng đọc được", tachCauLenh("-- ghi chú\rSELECT 1;"), ["SELECT 1"]);

console.log("=== Khối $$ bị từ chối thẳng, không đoán ===");
let daNem = false;
try { tachCauLenh("CREATE FUNCTION f() RETURNS int AS $$ BEGIN RETURN 1; END $$ LANGUAGE plpgsql;"); }
catch { daNem = true; }
check("Gặp $$ thì ném lỗi chứ không tách sai", daNem, true);
// Nhưng chính dòng chú thích ghi quy tắc "đừng dùng $$" thì KHÔNG được tính
check("$$ nằm trong chú thích thì bỏ qua", tachCauLenh("-- đừng dùng khối $$ ... $$ ở đây\nSELECT 1;"), ["SELECT 1"]);

// --- Tệp thật phải đọc được, và mọi câu phải chạy lại được nhiều lần.
console.log("=== Thân hàm trong chuỗi nháy đơn ===");
// Trigger chống sửa nhật ký cần một hàm PL/pgSQL, mà thân hàm nằm trong chuỗi nháy
// đơn và chứa đầy dấu chấm phẩy. Cắt bừa theo `;` sẽ băm nó thành những mảnh SQL vô
// nghĩa, còn lỗi database báo về lại trỏ vào chỗ khác hẳn.
const hamMau = `CREATE FUNCTION f() RETURNS trigger AS '
BEGIN
  PERFORM 1;
  NEW.x := ''a;b'';
  RETURN NEW;
END;
' LANGUAGE plpgsql;
SELECT 2;`;
const tachHam = tachCauLenh(hamMau);
check("Thân hàm KHÔNG bị cắt theo dấu chấm phẩy bên trong", tachHam.length, 2);
check("Câu tạo hàm còn đủ END và LANGUAGE",
  tachHam[0].includes("END;") && tachHam[0].includes("LANGUAGE plpgsql"), true);
check("Câu sau hàm vẫn tách đúng", tachHam[1], "SELECT 2");

// Hai nháy liền là cách thoát dấu nháy trong SQL; hiểu sai chỗ này thì bộ tách
// tưởng chuỗi đã đóng và cắt nhầm từ đó trở đi.
const thoat = tachCauLenh("SELECT 'a''b;c'; SELECT 3;");
check("Nháy đơn thoát bằng hai nháy không làm đóng chuỗi sớm", thoat.length, 2);

// Hai gạch ngang bên trong chuỗi là nội dung, không phải chú thích
const gachTrongChuoi = tachCauLenh("SELECT 'a -- khong phai chu thich'; SELECT 4;");
check("Dấu -- trong chuỗi không bị coi là chú thích", gachTrongChuoi[0], "SELECT 'a -- khong phai chu thich'");

let nemLoi = false;
try { tachCauLenh("SELECT 'chuoi khong dong;"); } catch { nemLoi = true; }
check("Chuỗi nháy đơn không đóng thì ném lỗi chứ không tách bừa", nemLoi, true);

console.log("=== Tệp 02_nang_cap.sql thật trong kho ===");
const that = readFileSync(path.join(GOC, "database/init/02_nang_cap.sql"), "utf8");
const cau = tachCauLenh(that);
check("Tách được ít nhất 15 câu lệnh", cau.length >= 15, true);
// API chạy tệp này ở MỌI lần khởi động, nên câu nào không chạy lại được là hỏng
// ngay lần khởi động thứ hai.
const KHONG_AN_TOAN = cau.filter(c => {
  const t = c.toUpperCase();
  if (t.startsWith("SET ") || t.startsWith("DELETE ") || t.startsWith("UPDATE ")) return false;
  if (t.startsWith("ALTER TABLE") && (t.includes("IF NOT EXISTS") || t.includes("DROP NOT NULL"))) return false;
  if (t.startsWith("CREATE") && t.includes("IF NOT EXISTS")) return false;
  if (t.startsWith("INSERT") && t.includes("ON CONFLICT")) return false;
  // CREATE OR REPLACE FUNCTION ghi đè bản cũ, chạy lại bao nhiêu lần cũng được
  if (t.startsWith("CREATE OR REPLACE FUNCTION")) return false;
  if (t.startsWith("DROP TRIGGER IF EXISTS")) return false;
  // CREATE TRIGGER một mình thì KHÔNG chạy lại được — nó chỉ an toàn nhờ luôn đi
  // ngay sau một DROP TRIGGER IF EXISTS. Kiểm đúng cặp đó thay vì cho qua cả họ
  // CREATE TRIGGER, nếu không thì lần sau ai thêm một trigger không có DROP đi kèm
  // là API hỏng ở lần khởi động thứ hai mà bài kiểm thử này vẫn xanh.
  // Postgres KHÔNG có `ADD CONSTRAINT IF NOT EXISTS`, nên cách duy nhất viết được
  // câu chạy lại nhiều lần là DROP CONSTRAINT IF EXISTS <tên> rồi ADD lại. Kiểm
  // đúng cặp theo TÊN, giống cách làm với trigger — cho qua cả họ ADD CONSTRAINT
  // thì lần sau ai thêm một ràng buộc không có DROP đi kèm là API hỏng ở lần khởi
  // động thứ hai mà bài kiểm thử này vẫn xanh.
  if (t.startsWith("ALTER TABLE") && t.includes("DROP CONSTRAINT IF EXISTS")) return false;
  // `IF EXISTS` làm hai câu này luỹ đẳng theo đúng định nghĩa: lần chạy thứ hai
  // không tìm thấy đối tượng thì bỏ qua, không báo lỗi.
  if (t.startsWith("ALTER TABLE") && t.includes("DROP COLUMN IF EXISTS")) return false;
  if (t.startsWith("DROP TABLE IF EXISTS")) return false;
  if (t.startsWith("ALTER TABLE") && t.includes("ADD CONSTRAINT")) {
    const ten = /ADD CONSTRAINT\s+(\w+)/i.exec(c)?.[1] || "";
    const coDropTruoc = cau.some(x => new RegExp(`DROP CONSTRAINT IF EXISTS\\s+${ten}\\b`, "i").test(x));
    return !coDropTruoc;
  }
  if (t.startsWith("CREATE TRIGGER")) {
    const ten = /CREATE TRIGGER\s+(\w+)/i.exec(c)?.[1] || "";
    const coDropTruoc = cau.some(x => new RegExp(`DROP TRIGGER IF EXISTS\\s+${ten}\\b`, "i").test(x));
    return !coDropTruoc;
  }
  return true;
});
check("Mọi câu đều chạy lại được nhiều lần", KHONG_AN_TOAN, []);

console.log(failures === 0 ? "\nTẤT CẢ TEST NÂNG CẤP LƯỢC ĐỒ PASS" : `\n${failures} TEST THẤT BẠI`);
process.exit(failures === 0 ? 0 : 1);
