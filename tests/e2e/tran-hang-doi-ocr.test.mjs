// Hang doi day thi may chu TU CHOI NGAY, khong nhan roi de day.
//
// Bai unit hang-doi-ocr.test.mjs chi DOC MA NGUON. Bai nay do HANH VI THAT: ban
// nhieu yeu cau cung luc va xem may chu co tra 503 ngay khong. Doc ma nguon ma khong
// do hanh vi thi mot loi lap trinh trong chinh doan do van lot qua.
//
// Can bien OCR_TRAN_HANG_DOI thap de do nhanh:
//   OCR_TRAN_HANG_DOI=1 docker compose up -d ocr-service
import { existsSync } from "node:fs";
import { execSync } from "node:child_process";

const OCR = process.env.OCR_URL || "http://localhost:8000";
const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

// ĐIỀU KIỆN CHẠY — thiếu thì BỎ QUA, không để CI đỏ vì lý do chẳng liên quan.
const TEP = "data/congvan/2021_01_25_so_139_nop-bao-cao-kq-cong-tac.jpg";
if (!existsSync(TEP)) {
  console.log(`BỎ QUA: không có ảnh mẫu ${TEP} (data/ là dữ liệu riêng, ngoài kho mã)`);
  process.exit(0);
}
const song = await fetch(`${OCR}/health`, { signal: AbortSignal.timeout(4000) })
  .then(r => r.ok).catch(() => false);
if (!song) {
  console.log("BỎ QUA: dịch vụ OCR không chạy — bài này cần nhận dạng thật");
  console.log("        Khởi động: OCR_TRAN_HANG_DOI=1 docker compose up -d ocr-service");
  process.exit(0);
}

let tran = 3;
try {
  tran = Number(execSync(
    'docker compose exec -T ocr-service sh -c "echo $OCR_TRAN_HANG_DOI"',
    { encoding: "utf-8" },
  ).trim()) || 3;
} catch { /* dung mac dinh */ }
console.log(`  trần hàng đợi đang đặt: ${tran}`);

const anh = new Blob([execSync(`cat "${TEP}"`, { encoding: "buffer" })]);
const banMot = async () => {
  const form = new FormData();
  form.append("file", anh, "kt.jpg");
  const t0 = Date.now();
  try {
    const r = await fetch(`${OCR}/ocr`, { method: "POST", body: form });
    return { ma: r.status, giay: (Date.now() - t0) / 1000, than: await r.json().catch(() => ({})) };
  } catch (e) {
    return { ma: 0, giay: (Date.now() - t0) / 1000, loi: String(e).slice(0, 60) };
  }
};

// Ban DU de vuot tran: tran + 2 yeu cau cung luc.
const soLuot = tran + 2;
console.log(`  bắn ${soLuot} yêu cầu cùng lúc...`);
const ra = await Promise.all(Array.from({ length: soLuot }, banMot));

const bi503 = ra.filter(r => r.ma === 503);
const thanhCong = ra.filter(r => r.ma === 200);
console.log("  kết quả: " + ra.map(r => `${r.ma}(${r.giay.toFixed(1)}s)`).join(" "));

check("Vuot tran thi CO yeu cau bi tu choi bang 503", bi503.length > 0,
  `${bi503.length}/${soLuot} bi tu choi`);
check("Van co yeu cau chay duoc, khong tu choi tat ca", thanhCong.length > 0,
  `${thanhCong.length}/${soLuot} thanh cong`);

// TU CHOI PHAI NHANH. Do la ca gia tri cua ban sua: neu 503 cung mat mot phut moi
// tra ve thi nguoi dung van ngoi cho, va vong xoay bam-lai van con nguyen.
if (bi503.length > 0) {
  const chamNhat = Math.max(...bi503.map(r => r.giay));
  check("Tu choi TRA VE NGAY, khong bat cho", chamNhat < 10, `cham nhat ${chamNhat.toFixed(1)}s`);
  const loi = bi503[0].than?.detail || "";
  check("Cau tu choi noi duoc cho nguoi dung", /thử lại sau/.test(loi), loi.slice(0, 70));
}

const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA TRAN HANG DOI TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
