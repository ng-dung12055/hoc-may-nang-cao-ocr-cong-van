// O ngay nhap tay o man tiep nhan phai KHAT KHE: dung lich, du nam, khong o tuong lai.
//
// LOI THAT (nguoi kiem thu bao: "Validation tai buoc 2 khi Metadata"): o "Ngay ban
// hanh" va "Ngay den" la o chu tu do. Go "31/02/2026" hay "05/09/2062" deu duoc nhan
// nguyen xi va di thang vao so cap 1 — ma so la ban ghi goc, sai roi khong ai sua.
//
// Bai kiem chay tren chinh src/app/utils/ngayViet.ts (dong goi bang esbuild), voi
// "hom nay" truyen vao de ket qua khong doi theo ngay chay.
import { chuanHoaNgayViet, docNgayViet, goNgayViet, loiNgayBanHanh, loiNgayDen } from "../.build/ngayViet.mjs";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

const HOM_NAY = new Date(2026, 8, 5); // 05/09/2026

// ---- Doc ngay ----
const doc = (s) => JSON.stringify(docNgayViet(s));
check("Doc dd/mm/yyyy chuan", doc("05/09/2026") === '{"ngay":5,"thang":9,"nam":2026}', doc("05/09/2026"));
check("Doc d/m/yyyy khong dem 0", doc("5/9/2026") === '{"ngay":5,"thang":9,"nam":2026}', doc("5/9/2026"));
check("Chap nhan dau . va -", doc("05.09.2026") === doc("05-09-2026") && doc("05.09.2026") !== "null");
check("Chap nhan khoang trang thua", doc(" 05 / 09 / 2026 ") !== "null");
check("29/02 nam nhuan la ngay that", doc("29/02/2024") !== "null");

for (const [ten, s] of [
  ["31/02 khong co trong lich", "31/02/2026"],
  ["29/02 nam khong nhuan", "29/02/2026"],
  ["thang 13", "05/13/2026"],
  ["ngay 0", "00/09/2026"],
  ["nam hai chu so", "05/09/26"],
  ["nam gan chac go nham", "05/09/0026"],
  ["chu thay vi so", "nam/chin/2026"],
  ["ISO yyyy-mm-dd khong phai kieu Viet", "2026-09-05"],
  ["chuoi rong", ""],
]) {
  check(`Tu choi: ${ten}`, docNgayViet(s) === null, doc(s));
}

// ---- Chuan hoa ----
check("Chuan hoa 5/9/2026 -> 05/09/2026", chuanHoaNgayViet("5/9/2026") === "05/09/2026", chuanHoaNgayViet("5/9/2026"));
check("Chuan hoa 05.09.2026 -> 05/09/2026", chuanHoaNgayViet("05.09.2026") === "05/09/2026");
check("Khong doc duoc thi giu nguyen de nguoi dung thay minh go gi", chuanHoaNgayViet("31/02/2026") === "31/02/2026");

// ---- Ngay ban hanh ----
check("Ngay ban hanh rong -> khong loi (bat buoc hay khong do noi goi quyet)", loiNgayBanHanh("", HOM_NAY) === "");
check("Ngay ban hanh hom nay -> on", loiNgayBanHanh("05/09/2026", HOM_NAY) === "", loiNgayBanHanh("05/09/2026", HOM_NAY));
check("Ngay ban hanh qua khu -> on", loiNgayBanHanh("01/01/2020", HOM_NAY) === "");
check("Ngay ban hanh ngay mai -> bao tuong lai",
  /tương lai/.test(loiNgayBanHanh("06/09/2026", HOM_NAY)), loiNgayBanHanh("06/09/2026", HOM_NAY));
check("Ngay ban hanh 2062 -> bao tuong lai", /tương lai/.test(loiNgayBanHanh("05/09/2062", HOM_NAY)));
check("Ngay ban hanh sai lich -> bao dinh dang, kem vi du hom nay",
  /dd\/mm\/yyyy/.test(loiNgayBanHanh("31/02/2026", HOM_NAY)) && /05\/09\/2026/.test(loiNgayBanHanh("31/02/2026", HOM_NAY)),
  loiNgayBanHanh("31/02/2026", HOM_NAY));
check("Loi ke ten o dang sai, khong noi chung chung", /^Ngày ban hành/.test(loiNgayBanHanh("abc", HOM_NAY)));

// ---- Ngay den ----
check("Ngay den rong -> bat buoc", /không được để trống/.test(loiNgayDen("", "01/09/2026", HOM_NAY)));
check("Ngay den hom nay, sau ngay ban hanh -> on", loiNgayDen("05/09/2026", "01/09/2026", HOM_NAY) === "");
check("Ngay den cung ngay ban hanh -> on (cung ngay van toi duoc)", loiNgayDen("01/09/2026", "01/09/2026", HOM_NAY) === "");
check("Ngay den som hon ngay ban hanh -> bao ro ca hai ngay",
  /sớm hơn ngày ban hành 03\/09\/2026/.test(loiNgayDen("01/09/2026", "3/9/2026", HOM_NAY)),
  loiNgayDen("01/09/2026", "3/9/2026", HOM_NAY));
check("Ngay den tuong lai -> bao tuong lai", /tương lai/.test(loiNgayDen("06/09/2026", "01/09/2026", HOM_NAY)));
check("Ngay ban hanh hong thi ngay den KHONG bao them loi so sanh (mot cho sai, mot loi)",
  loiNgayDen("05/09/2026", "31/02/2026", HOM_NAY) === "", loiNgayDen("05/09/2026", "31/02/2026", HOM_NAY));
check("Ngay ban hanh rong thi ngay den van kiem duoc mot minh", loiNgayDen("05/09/2026", "", HOM_NAY) === "");

// ---- Mat na go ngay (goNgayViet) ----
// LOI THAT: phai tu go dau "/" — go "12052026" thi o giu nguyen tam chu so va bao
// sai dinh dang. Mo phong go tung phim: moi phim la mot lan onChange tren gia tri cu.
const goTungPhim = phim => [...phim].reduce((o, k) => goNgayViet(o + k), "");
check("Go lien 8 chu so -> tu chen /", goTungPhim("12052026") === "12/05/2026", goTungPhim("12052026"));
check("Nam dung o 4 chu so", goTungPhim("120520261") === "12/05/2026", goTungPhim("120520261"));
check("Nam 5 chu so khi dan vao -> cat con 4", goNgayViet("03/03/27777") === "03/03/2777", goNgayViet("03/03/27777"));
check("Van go duoc kieu co dau / va mot chu so", goTungPhim("5/9/2026") === "5/9/2026", goTungPhim("5/9/2026"));
check("... va luu thanh dang chuan", chuanHoaNgayViet(goTungPhim("5/9/2026")) === "05/09/2026");
check("Dau '.' va '-' cung chot phan dang go", goTungPhim("5.9-2026") === "5/9/2026", goTungPhim("5.9-2026"));
check("Du hai chu so: CHUA tu them / o cuoi (xoa lui duoc)", goTungPhim("12") === "12" && goNgayViet("12/".slice(0, 2)) === "12");
check("Go / sau khi du hai chu so thi hien /", goTungPhim("12/") === "12/", goTungPhim("12/"));
check("Xoa lui dau / : khong bi chen lai", goNgayViet("12/05") === "12/05" && goNgayViet("12/0") === "12/0");
check("Sua giua chung khong bi pad thanh 00", goNgayViet("12/0/2026") === "12/0/2026", goNgayViet("12/0/2026"));
check("Chu cai va ky tu la bi bo", goNgayViet("1a2b/0c5/2026x") === "12/05/2026", goNgayViet("1a2b/0c5/2026x"));
check("Dan dang yyyy-mm-dd -> dd/mm/yyyy", goNgayViet("2026-10-21") === "21/10/2026", goNgayViet("2026-10-21"));
check("Gia tri chuan go lai van giu nguyen", goNgayViet("21/10/2026") === "21/10/2026");
check("O rong van rong", goNgayViet("") === "" && goNgayViet("/") === "");

const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA NGAY VIET TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
