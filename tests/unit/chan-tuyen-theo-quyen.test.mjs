// Chan tuyen theo quyen: vai tro khong duoc phep phai bi chan NGAY, khong phai o buoc cuoi.
//
// LOI THAT (nguoi kiem thu bao): dang nhap LANH DAO thi tao duoc cong van DI nhung
// khong tao duoc cong van DEN. Doc ma thi phan quyen dung nhu vay va dung nghiep vu
// — Nghi dinh 30/2020 dat viec tiep nhan cong van den cho VAN THU, khong phai lanh
// dao (services/api/src/authorization.js: CREATE_ROLES.INBOUND = ["vtdv"]).
//
// Nhung co MOT LOI THAT nam ben duoi. AppLayout co san <PermissionDenied /> va co bien
// `routeAllowed`, ma no tra quyen trong NAV_CONFIG[role] — MENU CUA CHINH VAI TRO DANG
// XEM. Tuc no chi chan duoc nhung tuyen von da nam trong menu cua nguoi ta, dung nhung
// tuyen ho von duoc phep vao. Tuyen thuoc menu vai tro khac thi khong khop muc nao,
// requiredPermission thanh undefined, va cua mo toang.
//
// Hau qua do duoc: lanh dao go thang /vtdv/receive thi man tiep nhan hien ra day du.
// Tai anh len, chay OCR het khoang hai phut CPU, nhap xong du lieu, va chi tai buoc
// ghi so cuoi cung moi nhan 403. Cong suc bo di, loi nhan hien o cho khong ai doan duoc.
//
// Mot chot chi chan duoc thu von khong can chan thi la chot khong the chan gi — dung
// hang voi mot bai kiem khong the truot.
import { readFileSync } from "node:fs";
import { quyenCanCoChoTuyen, PERMISSIONS, createDefaultMatrix } from "../.build/rbac.mjs";

const results = [];
const check = (name, ok, extra = "") => {
  results.push([name, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`);
};

// Danh sach muc menu dung lam DU LIEU VAO. Ham duoc kiem la ma nguon that
// (tests/.build/rbac.mjs dong goi tu src/app/utils/rbac.ts).
const MUC = [
  { to: "/vtdv/receive", permission: "registry.level1" },
  { to: "/vtdv/publish", permission: "documents.issue" },
  { to: "/vtpb/receive", permission: "registry.level2" },
  { to: "/ld/sign" },                                    // khong kem quyen = tuyen mo
  { to: "/ld/dashboard" },
];

const matrix = createDefaultMatrix();

// ---------- 1. Chinh cai nguoi kiem thu gap ----------
const canCo = quyenCanCoChoTuyen("/vtdv/receive", MUC);
check("Tuyen /vtdv/receive doi quyen registry.level1",
  canCo.length === 1 && canCo[0] === "registry.level1", JSON.stringify(canCo));

const lanhDaoVao = canCo.some(q => matrix.ld[q]);
check("LANH DAO bi chan khoi /vtdv/receive", lanhDaoVao === false);
const vanThuVao = canCo.some(q => matrix.vtdv[q]);
check("VAN THU van vao duoc /vtdv/receive", vanThuVao === true);

// ---------- 2. KIEM NGUOC: loi cu phai lo ra ----------
//
// Dung lai dung phep tra cua ban cu — chi trong menu cua vai tro dang xem — roi chung
// minh no de lanh dao di qua. Thieu ve nay thi cac phep do tren chi noi "ban moi chay
// duoc", chua noi "ban cu that su hong".
const MENU_RIENG = { ld: [{ to: "/ld/sign" }, { to: "/ld/dashboard" }] };
const kieuCu = MENU_RIENG.ld
  .filter(m => "/vtdv/receive" === m.to || "/vtdv/receive".startsWith(`${m.to}/`))
  .sort((a, b) => b.to.length - a.to.length)[0]?.permission;
check("KIEM NGUOC: cach tra cu KHONG thay quyen nao -> cho di qua",
  kieuCu === undefined, `requiredPermission = ${String(kieuCu)}`);

// ---------- 3. Khop tien to dai nhat ----------
check("Tuyen con /vtdv/receive/abc van doi dung quyen",
  quyenCanCoChoTuyen("/vtdv/receive/abc", MUC)[0] === "registry.level1");
check("Khong an oan tuyen chi trung tien to chuoi",
  quyenCanCoChoTuyen("/vtdv/receive-abc", MUC).length === 0);

// ---------- 4. Tuyen khong ai khai, va tuyen mo ----------
check("Tuyen khong menu nao khai thi coi la mo",
  quyenCanCoChoTuyen("/ld/ho-so", MUC).length === 0);
check("Tuyen khai ma khong kem quyen thi la tuyen mo",
  quyenCanCoChoTuyen("/ld/sign", MUC).length === 0);

// ---------- 5. Nen phan quyen co that ----------
const p = PERMISSIONS.find(x => x.id === "registry.level1");
check("registry.level1 chi cap cho van thu don vi",
  Boolean(p) && p.allowedRoles.length === 1 && p.allowedRoles[0] === "vtdv",
  p ? p.allowedRoles.join(",") : "khong thay quyen");

// ---------- 6. DAY DUOC NOI THAT trong AppLayout ----------
//
// Ham dung ma khong ai goi thi chang chan duoc gi. Hai phep do nay chot vao ma nguon
// that: neu co nguoi lui ve loi tra theo NAV_CONFIG[role] thi bai kiem phai do.
const layout = readFileSync("src/app/components/layout/AppLayout.tsx", "utf-8");
check("AppLayout tra quyen tren HOP MOI MENU (Object.values(NAV_CONFIG))",
  /Object\.values\(NAV_CONFIG\)/.test(layout) && /quyenCanCoChoTuyen\(/.test(layout));
check("AppLayout KHONG con tra rieng NAV_CONFIG[role] de doi quyen tuyen",
  !/configuredItems[\s\S]{0,200}\?\.permission/.test(layout));
check("Muc menu /vtdv/receive van khai quyen registry.level1",
  /"\/vtdv\/receive"[\s\S]{0,240}?permission: "registry\.level1"/.test(layout));
check("Man bi chan van hien <PermissionDenied>", /<PermissionDenied[\s/>]/.test(layout));
// Loi nhan phai NOI DUOC quyen nao dang thieu, nen no can nhan vao quyen do. Bao
// "chua duoc cap quyen" chung chung thi nguoi doc khong phan biet duoc "toi khong lam
// viec nay" voi "he thong dang hong" — dung cai lam nguoi kiem thu tuong la loi.
check("Loi nhan nhan duoc DUNG quyen dang thieu",
  /<PermissionDenied[^>]*quyenThieu=\{quyenCanCo\}/.test(layout));
check("Va noi duoc AI dang co quyen do (tra ma tran dang chay)",
  /matrix\[r\.id\]\?\.\[p\.id\]/.test(layout));

const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA CHAN TUYEN THEO QUYEN TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
