// Ky cong van di theo chuan PAdES — nhung chu ky vao chinh cau truc PDF.
//
// Truoc day he thong ky mot chuoi JSON roi luu vao bang digital_signatures, con PDF
// phat hanh chi VE mot khoi chu ky kem ma bam. Chu ky ay co that va kiem duoc, nhung
// no nam NGOAI tep: mo bang Adobe Reader khong thay chu ky so nao. Voi van ban co
// quan nha nuoc gui ra ngoai, noi nhan khong dung he thong nay thi khong the kiem.
//
// BAI KIEM NAY DI TRON MOT VONG: dung PDF -> may chu tra ra chuoi byte can ky ->
// nguoi ky ky (dong vai trinh duyet/USB token) -> may chu lap CMS -> roi cho CHINH
// BO XAC MINH cua ta doc lai tep vua ky.
//
// Va mot ve nua khong the thieu: OPENSSL — mot ban cai dat DOC LAP — cung phai xac
// minh duoc. Bo ky va bo xac minh deu do cung mot nguoi viet nen co the cung chia
// mot loi; chi khi mot cong cu ben ngoai chap nhan thi moi goi duoc la "dung chuan".
import { execFileSync } from "node:child_process";
import { createSign, X509Certificate, generateKeyPairSync } from "node:crypto";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { chuanBiKy, hoanTatKy } from "../../services/api/src/kyPades.js";
import { xacMinhPades } from "../../services/api/src/pades.js";
import { writeFileSync, mkdtempSync, rmSync, statSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const kq=[]; const ok=(n,v,x="")=>{kq.push([n,v]);console.log(`${v?"PASS":"FAIL"}: ${n}${x?" — "+x:""}`);};

// 1) PDF noi dung
const t=await PDFDocument.create();
const p=t.addPage([595,842]);
p.drawText("CONG VAN THU - ky so PAdES",{x:60,y:760,size:14,font:await t.embedFont(StandardFonts.Helvetica)});
const pdfGoc=Buffer.from(await t.save());

// 2) Khoa + chung thu (dong vai USB token / trinh duyet)
const SP = mkdtempSync(join(tmpdir(), "qlcv-ky-"));
execFileSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-keyout",`${SP}/k.pem`,"-out",`${SP}/c.pem`,"-days","30","-subj","/C=VN/O=So Thong tin va Truyen thong/CN=Nguyen Van A"],{stdio:"ignore"});
const certDer=new X509Certificate(execFileSync("openssl",["x509","-in",`${SP}/c.pem`,"-outform","DER"],{encoding:"buffer"})).raw;
const khoaPem=execFileSync("openssl",["pkey","-in",`${SP}/k.pem`],{encoding:"utf-8"});

// 3) CHUAN BI -> may chu tra ra chuoi byte can ky
const cb=await chuanBiKy(pdfGoc,{tenNguoiKy:"Nguyen Van A",lyDo:"Phe duyet va phat hanh",diaDiem:"Ha Noi"});
ok("May chu tra ra chuoi byte can ky", cb.duLieuCanKy?.length>0, `${cb.duLieuCanKy.length} byte`);
ok("ByteRange chua chua khoang trong", cb.vung[1]>0 && cb.vung[3]>0, JSON.stringify(cb.vung));

// 4) NGUOI KY ky (may chu khong he biet khoa rieng)
const s=createSign("RSA-SHA256"); s.update(cb.duLieuCanKy); s.end();
const chuKy=s.sign(khoaPem);
ok("Nguoi ky tao duoc chu ky", chuKy.length===256, `${chuKy.length} byte`);

// 5) HOAN TAT -> PDF PAdES
const pdfKy=hoanTatKy({pdf:cb.pdf,viTriHex:cb.viTriHex,thuocTinhDaKy:cb.thuocTinhDaKy,certDer,chuKy});
writeFileSync(`${SP}/da-ky.pdf`,pdfKy);
ok("PDF ra van dung dinh dang", pdfKy.subarray(0,5).toString()==="%PDF-", pdfKy.subarray(0,8).toString());

// 6) PHEP DO QUYET DINH: chinh bo xac minh cua ta doc tep ta vua ky
const bao=xacMinhPades(pdfKy);
ok("Bo xac minh TIM THAY chu ky trong tep", bao.length===1, `${bao.length} chu ky`);
const b=bao[0];
console.log("   ket luan:",b?.ketLuan,"|",(b?.lyDo||"").slice(0,90));
ok("Ket luan la NGUYEN_VEN (chung thu tu cap nen chua len TIN_CAY)", b?.ketLuan==="NGUYEN_VEN", `${b?.ketLuan}: ${b?.lyDo?.slice(0,70)}`);
ok("Doc dung ten nguoi ky", (b?.nguoiKy||"").includes("Nguyen Van A"), b?.nguoiKy);
ok("Nhan ra la chung thu tu ky", b?.tuKy===true);
ok("Chu ky phu TOAN BO tep", b?.phuToanBoTep===true);

// 7) Doi mot byte noi dung -> phai bat duoc
const hong=Buffer.from(pdfKy); hong[300]^=0xff;
const bh=xacMinhPades(hong)[0];
ok("Sua noi dung -> bat duoc la DA SUA", bh?.ketLuan==="DA_SUA", `${bh?.ketLuan}: ${bh?.lyDo?.slice(0,60)}`);
// ── VẾ ĐỘC LẬP: openssl phải xác minh được ──
//
// Bộ ký và bộ xác minh đều do cùng một người viết nên có thể cùng chia một lỗi:
// ký sai theo đúng cách mà bộ xác minh cũng hiểu sai. Chỉ khi một bản cài đặt
// BÊN NGOÀI chấp nhận thì mới gọi được là "đúng chuẩn".
const bb = pdfKy.toString("latin1");
const mm = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/.exec(bb);
const [va, vc, vd, ve] = [+mm[1], +mm[2], +mm[3], +mm[4]];
writeFileSync(`${SP}/noidung.bin`, Buffer.concat([pdfKy.subarray(va, va + vc), pdfKy.subarray(vd, vd + ve)]));
// Lấy khối chữ ký theo TOẠ ĐỘ /ByteRange, không dò chuỗi "/Contents": trang PDF
// cũng có khoá /Contents (trỏ luồng nội dung), dò chuỗi là bắt nhầm ngay.
// Và đọc đúng độ dài ghi trong DER, không cắt số 0 ở đuôi — số 0 cuối có thể là
// dữ liệu thật, cắt đi là hỏng khối.
const tho = Buffer.from(bb.slice(va + vc + 1, vd - 1), "hex");
let L = tho[1]; let k = 2;
if (L & 0x80) { const n = L & 0x7f; L = 0; for (let x = 0; x < n; x++) L = L * 256 + tho[k++]; }
writeFileSync(`${SP}/cms.der`, tho.subarray(0, k + L));
let opensslDat = false; let raOpenssl = "";
try {
  execFileSync("openssl", ["cms", "-verify", "-inform", "DER", "-in", `${SP}/cms.der`,
    "-content", `${SP}/noidung.bin`, "-binary", "-noverify",
    "-out", process.platform === "win32" ? "NUL" : "/dev/null"],
    { encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] });
  opensslDat = true;
} catch (e) { raOpenssl = String(e.stderr || e.message).split(String.fromCharCode(10))[0]; }
ok("OPENSSL (bản cài đặt độc lập) xác minh được chữ ký", opensslDat, raOpenssl.slice(0, 80));

rmSync(SP, { recursive: true, force: true });
const truot = kq.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA KY PADES TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
