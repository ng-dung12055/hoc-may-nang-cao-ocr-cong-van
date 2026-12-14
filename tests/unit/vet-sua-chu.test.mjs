// Vết sửa chữ OCR: vị trí phải bám đúng chữ qua mọi lần sửa — lệch là bôi xanh nhầm chữ.
import { thayVaGhiVet, doiVetTheoBanMoi, vetTheoDoan } from "../.build/vetSuaChu.mjs";
import { layoutThanhVanBan, parseCongVanLayout } from "../.build/congVanLayout.mjs";

let hong = 0, tong = 0;
const check = (ten, dat, them = "") => { tong++; if (!dat) hong++; console.log(`${dat ? "PASS" : "FAIL"}: ${ten}${them ? ` — ${them}` : ""}`); };
const dung = (text, vet) => vet.every(v => text.slice(v.batDau, v.ketThuc) === v.moi);
const thay = (text, cu, moi, tu = 0) => { const i = text.indexOf(cu, tu); return { batDau: i, ketThuc: i + cu.length, moi }; };

const goc = "Triên khai công tác, chuân bị nội dung, triên khai tiếp";
const a = thayVaGhiVet(goc, [], [thay(goc, "chuân", "chuẩn"), thay(goc, "Triên", "Triểnnn")], "may");
check("thay nhiều chỗ một lượt", a.text === "Triểnnn khai công tác, chuẩn bị nội dung, triên khai tiếp", a.text);
check("vị trí đúng dù chữ mới dài hơn", a.vet.length === 2 && dung(a.text, a.vet));
const b = thayVaGhiVet(a.text, a.vet, [thay(a.text, "Triểnnn", "Triển")], "nguoi");
check("sửa đè: vẫn nhớ chữ OCR gốc, đổi nguồn", b.vet[0].cu === "Triên" && b.vet[0].nguon === "nguoi" && b.vet.length === 2);
check("vết phía sau được dời theo", dung(b.text, b.vet) && b.vet[1].moi === "chuẩn" && b.vet[1].nguon === "may");
const c = thayVaGhiVet(b.text, b.vet, b.vet.map(v => ({ batDau: v.batDau, ketThuc: v.ketThuc, moi: v.cu })), "nguoi");
check("hoàn tác tất cả: về đúng bản OCR, hết vết", c.text === goc && c.vet.length === 0);
const d = thayVaGhiVet("ph0ng hoc", [], [{ batDau: 0, ketThuc: 5, moi: "phong" }, { batDau: 3, ketThuc: 9, moi: "x" }], "may");
check("hai chỗ chồng nhau: giữ chỗ đứng trước", d.text === "phong hoc" && d.vet.length === 1);

// Cùng một chữ ở hai nơi, chỉ một nơi do máy sửa
const van = ["BỘ TÀI CHÍNH CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", "Độc lập - Tự do - Hạnh phúc",
  "Số: 12/BTC-VP Hà Nội, ngày 12 tháng 5 năm 2026", "V/v phổ biến pháp luật", "Kính gửi: Các đơn vị",
  "Các đơn vị phổ biến pháp luật cho cán bộ.", "Các đơn vị phô biến pháp luật cho người dân.",
  "Nơi nhận:", "- Như trên;", "- Lưu: VT.", "KT. BỘ TRƯỞNG", "Nguyễn Văn An"].join("\n");
const e = thayVaGhiVet(van, [], [thay(van, "phô", "phổ")], "may");
const bc = parseCongVanLayout(e.text);
const doan = Object.values(bc).flat().filter(Boolean);
const m = vetTheoDoan(e.text, e.vet, doan);
const [[chu, v]] = [...m];
check("bố cục: chỉ một đoạn có vết, đúng đoạn", m.size === 1 && v.length === 1 && chu.includes("người dân"), chu);
check("bố cục: đúng lần xuất hiện đã sửa", chu.slice(v[0].batDau, v[0].ketThuc) === "phổ" && chu.slice(v[0].batDau).startsWith("phổ biến pháp luật cho người"));

const viet = layoutThanhVanBan({ ...bc, noiDung: ["Thêm một câu mới phổ biến.", ...bc.noiDung] });
const f = doiVetTheoBanMoi(e.text, e.vet, viet);
check("viết lại cả toàn văn: vết theo đúng chữ", f.length === 1 && dung(viet, f) && viet.slice(f[0].batDau).startsWith("phổ biến pháp luật cho người"));
check("chữ đã sửa bị xoá thì vết mất theo", doiVetTheoBanMoi(e.text, e.vet, e.text.replace("Các đơn vị phổ biến pháp luật cho người dân.", "")).length === 0);

// Cột bên phải chen vào giữa một đoạn của cột trái
const chen = "Căn cứ Kế hoạch của xã về CỘNG HÒA XÃ HỘI\nTriển khai công tác phổ biến pháp luật năm nay";
const g = vetTheoDoan(chen, [
  { batDau: chen.indexOf("về"), ketThuc: chen.indexOf("về") + 2, cu: "vê", moi: "về", nguon: "may" },
  { batDau: chen.indexOf("Triển"), ketThuc: chen.indexOf("Triển") + 5, cu: "Triên", moi: "Triển", nguon: "may" },
], ["CỘNG HÒA XÃ HỘI", "Căn cứ Kế hoạch của xã về Triển khai công tác phổ biến pháp luật năm nay"]);
const [[gc, gv]] = [...g];
check("đoạn bị cột kia chen giữa: đủ cả hai vết, đúng chữ",
  g.size === 1 && gv.map(x => gc.slice(x.batDau, x.ketThuc)).join(",") === "về,Triển");

const lon = Array.from({ length: 400 }, (_, i) => `Đoạn ${i} nêu rõ các cơ quan đơn vị phải tổ chức thực hiện nghiêm việc phổ biến pháp luật lần ${i}.`);
const t0 = performance.now();
const hn = vetTheoDoan(lon.join("\n"), [{ batDau: 0, ketThuc: 4, cu: "Đoan", moi: "Đoạn", nguon: "may" }], lon);
check("văn bản dài 400 đoạn giống nhau: đúng một vết, đúng đoạn", hn.size === 1 && hn.has(lon[0]), `${Math.round(performance.now() - t0)} ms`);

console.log(`\n${tong - hong}/${tong} kiểm thử đạt`);
if (hong) process.exit(1);
