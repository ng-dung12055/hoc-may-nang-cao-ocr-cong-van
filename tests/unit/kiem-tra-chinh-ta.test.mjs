// Kiểm thử bộ soát chính tả OCR (src/app/services/kiemTraChinhTa.ts + amTietTiengViet.ts).
//
// Dùng mô hình THẬT ở public/models/chinh-ta-vi.json — chạy
// `python training/chinh_ta/huan_luyen_chinh_ta.py` trước nếu chưa có.
import { readFile } from "node:fs/promises";
import { kiemAmTiet, khoaAmTiet } from "../.build/amTietTiengViet.mjs";
import { kiemTraVanBan, apDungSua } from "../.build/kiemTraChinhTa.mjs";
import { MoHinhChinhTa, khoangCach } from "../.build/moHinhChinhTa.mjs";

const results = [];
const check = (name, ok, extra = "") => {
  results.push([name, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? ` — ${extra}` : ""}`);
};

// ---- Luật âm tiết
const DUNG = ["Việt", "nghiêng", "giữa", "quốc", "khuya", "thuở", "người", "được", "gìn", "kỹ", "xoong", "khuỷu", "uống", "yêu", "CỘNG", "HÒA"];
const SAI = ["Mớc", "nghành", "cẹ", "kan", "ghà", "ngiệp", "lónǵ", "tiêt", "hoát̀", "bàc"];
for (const t of DUNG) check(`"${t}" là âm tiết hợp lệ`, kiemAmTiet(t).hopLe);
for (const t of SAI) check(`"${t}" KHÔNG hợp lệ`, !kiemAmTiet(t).hopLe, kiemAmTiet(t).lyDo);
check("vần tắc chỉ đi với sắc/nặng: 'tàc' sai", !kiemAmTiet("tàc").hopLe);
check("vị trí dấu kiểu cũ/mới cùng khoá: hoà = hòa", khoaAmTiet("hoà") === khoaAmTiet("hòa"));
check("khoá không phân biệt hoa thường", khoaAmTiet("VIỆT") === khoaAmTiet("việt"));

// ---- Mô hình lỗi: đổi dấu rẻ hơn đổi chữ
const ts = { chiPhiMu: 0.5, chiPhiNet: 0.7 };
check("a→â rẻ hơn a→x", khoangCach("tan", "tân", ts) < khoangCach("tan", "txn", ts));
check("nhầm nét rn→m rẻ hơn 2 lần sửa", khoangCach("rnôt", "môt", ts) < 2);

// ---- Bộ soát trên mô hình thật
const mh = new MoHinhChinhTa(JSON.parse(await readFile("public/models/chinh-ta-vi.json", "utf8")));
const tim = (text, tu) => kiemTraVanBan(text, mh).find(l => l.tu === tu);

const cau = "Căn cứ Luật Tổ chức Chính phủ; theo đề nghị của Bộ trưởng Bộ Nội vụ, Chính phủ ban hành Nghị định.";
check("câu đúng không bị báo lỗi đỏ", !kiemTraVanBan(cau, mh).some(l => l.mucDo === "loi"),
  JSON.stringify(kiemTraVanBan(cau, mh).map(l => l.tu)));

const l1 = tim("Ủy ban nhân dân thành phố đề nghị các đơn vị thực hiẹn nghiêm túc.", "hiẹn");
check("'hiẹn' bị báo đỏ", l1?.mucDo === "loi");
check("gợi ý cho 'hiẹn' có 'hiện'", l1?.goiY.includes("hiện"), l1?.goiY.join(","));

const l2 = tim("Căn cứ Luật Tổ chúc Chính phủ ngày 19 tháng 6 năm 2015", "chúc");
check("từ có thật sai ngữ cảnh 'Tổ chúc' bị báo", Boolean(l2), JSON.stringify(l2));
check("gợi ý đầu cho 'chúc' là 'chức'", l2?.goiY[0] === "chức", l2?.goiY.join(","));

const l3 = tim("Báo cáo kết quả công tác phòng ch0ng tham nhũng", "ch0ng");
check("số lẫn trong chữ 'ch0ng' bị báo ký tự sai", l3?.loai === "ky_tu_la");
check("gợi ý 'chong' cho 'ch0ng'", l3?.goiY[0] === "chong", l3?.goiY.join(","));

check("ký hiệu rác '|' bị báo", kiemTraVanBan("đề nghị | các đơn vị", mh).some(l => l.tu === "|" && l.loai === "ky_tu_la"));
check("năm '2O21' (chữ O) bị báo", Boolean(tim("ngày 12 tháng 5 năm 2O21", "2O21")));

const maSo = kiemTraVanBan("Số: 2653/UBCK-QLCB về việc UBND tỉnh, HĐND huyện", mh);
check("bỏ qua số hiệu và chữ viết tắt", maSo.length === 0, JSON.stringify(maSo.map(l => l.tu)));

const ten = kiemTraVanBan("Kính gửi ông Nguyễn Văn Thịnh, quận Hoàng Mai", mh);
check("tên riêng viết hoa không bị tô đỏ", !ten.some(l => l.mucDo === "loi"), JSON.stringify(ten.map(l => [l.tu, l.mucDo])));

const hoa = tim("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM, Độc lập - Tự do - Hạnh phức", "phức");
check("chữ hoa vẫn được soát: 'Hạnh phức'", Boolean(hoa), JSON.stringify(hoa));

const goc = "thực hiẹn nghiêm";
const l4 = tim(goc, "hiẹn");
check("áp dụng sửa đúng vị trí", l4 && apDungSua(goc, l4, "hiện") === "thực hiện nghiêm");
const boQua = kiemTraVanBan(goc, mh, { boQua: new Set(["hiẹn"]) });
check("bỏ qua chữ người dùng đã chọn", !boQua.some(l => l.tu === "hiẹn"));

const giuHoa = tim("ĐỀ NGHỊ THỰC HIẸN NGAY", "HIẸN");
check("gợi ý giữ kiểu chữ hoa", giuHoa?.goiY[0] === "HIỆN", giuHoa?.goiY.join(","));

const failed = results.filter(([, ok]) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} kiểm thử đạt`);
if (failed) process.exit(1);
