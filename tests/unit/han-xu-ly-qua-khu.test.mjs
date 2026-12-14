// Han xu ly MOI khong duoc nam trong qua khu — chan o may chu, khong chi o giao dien.
//
// LOI THAT (nguoi kiem thu bao, List bug P2 #14): Truong phong phan cong chuyen vien
// co the chon deadline trong qua khu. O ngay khong co `min`, may chu luu chuoi ngay
// nguyen trang, nen ho so ra doi da qua han tu luc giao.
//
// NHUNG chi chan khi han DOI tren ho so DA CO. Ho so qua han van phai duoc chuyen
// vien gui ket qua, truong phong duyet — moi lan luu giao dien gui lai ca han cu;
// chan moi lan luu mang han qua khu la khoa cung ho so dung luc can xu ly nhat. Luc
// tao moi cung khong chan: do la duong nhap ton tu so giay (va la cach cac bai e2e
// dung ho so qua han de kiem nhac han).
//
// Bai kiem nhap thang authorization.js, "hom nay" truyen vao de khong doi theo ngay chay.
import { readFileSync } from "node:fs";
import { loiHanXuLy } from "../../services/api/src/authorization.js";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

const HOM_NAY = new Date(2026, 8, 5); // 05/09/2026
const hang = (deadline_text) => ({ deadline_text, current_status: "CHO_PHAN_CONG" });

// ---- Khong dung toi ----
check("Tao moi (chua co hang) voi han qua khu -> KHONG chan (nhap ton tu so giay)",
  loiHanXuLy({ deadline: "01/01/2020" }, null, HOM_NAY) === null);
check("Luu khong mang truong deadline -> khong chan", loiHanXuLy({ title: "x" }, hang("01/01/2020"), HOM_NAY) === null);
check("Han giu nguyen (ho so qua han van luu duoc) -> khong chan",
  loiHanXuLy({ deadline: "01/01/2020" }, hang("01/01/2020"), HOM_NAY) === null);
check("Xoa han (rong) -> khong chan", loiHanXuLy({ deadline: "" }, hang("01/01/2020"), HOM_NAY) === null);

// ---- Han moi ----
check("Han moi = hom nay -> on", loiHanXuLy({ deadline: "05/09/2026" }, hang(null), HOM_NAY) === null);
check("Han moi = ngay mai -> on", loiHanXuLy({ deadline: "06/09/2026" }, hang(null), HOM_NAY) === null);
check("Han moi khong dem 0 (6/9/2026) -> on", loiHanXuLy({ deadline: "6/9/2026" }, hang(null), HOM_NAY) === null);
const quaKhu = loiHanXuLy({ deadline: "04/09/2026" }, hang(null), HOM_NAY);
check("Han moi = hom qua -> chan", typeof quaKhu === "string", String(quaKhu));
check("Cau loi nhac ro han da qua va phai tu hom nay", /đã qua/.test(quaKhu || "") && /hôm nay/.test(quaKhu || ""), String(quaKhu));
check("Doi tu han cu sang han qua khu khac -> chan",
  typeof loiHanXuLy({ deadline: "01/01/2020" }, hang("20/09/2026"), HOM_NAY) === "string");
const saiDang = loiHanXuLy({ deadline: "2026-09-10" }, hang(null), HOM_NAY);
check("Han sai dang (ISO thay vi dd/mm/yyyy) -> chan va noi dang dung", /dd\/mm\/yyyy/.test(saiDang || ""), String(saiDang));
check("Han khong co trong lich (31/02) -> chan", typeof loiHanXuLy({ deadline: "31/02/2027" }, hang(null), HOM_NAY) === "string");

// ---- Tuyen PUT /documents phai goi ham nay TRUOC khi luu ----
const server = readFileSync("services/api/src/server.js", "utf-8");
const tuyen = server.match(/app\.put\("\/documents\/:direction\/:appId"[\s\S]*?\n\}\);/);
check("Tim thay tuyen PUT /documents/:direction/:appId", Boolean(tuyen));
if (tuyen) {
  const than = tuyen[0];
  const goi = than.indexOf("loiHanXuLy(");
  const luu = than.indexOf("saveDocument(");
  check("Tuyen PUT goi loiHanXuLy truoc saveDocument", goi >= 0 && luu > goi, `${goi} / ${luu}`);
  check("...tra 400", /loiHanXuLy\([\s\S]{0,200}status\(400\)/.test(than));
}
check("server.js nhap loiHanXuLy tu authorization.js",
  /import \{[^}]*loiHanXuLy[^}]*\} from "\.\/authorization\.js"/.test(server));

const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA HAN XU LY QUA KHU TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
