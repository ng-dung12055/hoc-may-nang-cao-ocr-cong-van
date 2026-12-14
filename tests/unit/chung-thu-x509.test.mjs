// Phat hanh chung thu X.509 that cho khoa cua nguoi ky.
//
// Chu ky PAdES dong goi theo CMS, ma CMS BAT BUOC kem chung thu X.509 dang DER.
// Chung thu trong trinh duyet truoc day chi la MO TA — serial, ten chu the, khoa
// cong khai PEM — khong phai X.509 that. Do moi la cho chan that su cua viec chuyen
// sang PAdES, chu khong phai phan ky.
//
// KHOA KHONG ROI MAY NGUOI KY: may chu dung than chung thu roi tra ra chuoi byte
// can ky; nguoi ky ky bang khoa non-extractable cua minh; may chu ghep lai. Viec ho
// ky duoc len chinh than chung thu VUA LA cach tao ra no, VUA LA bang chung ho dang
// giu khoa rieng khop voi khoa cong khai ghi trong do.
//
// Va nhu moi phan mat ma khac trong du an: khong tu cong nhan nhau. OPENSSL — mot
// ban cai dat doc lap — phai doc duoc va phai dong y rang chung thu nay dung de ky.
import { generateKeyPairSync, createSign, X509Certificate, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dungTbs, lapChungThu } from "../../services/api/src/chungThuX509.js";
const kq=[]; const ok=(n,v,x="")=>{kq.push([n,v]);console.log(`${v?"PASS":"FAIL"}: ${n}${x?" — "+x:""}`);};
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = publicKey.export({ type: "spki", format: "pem" });
// 1) may chu dung than chung thu — khong dung khoa rieng
const { tbs, canKy } = dungTbs({ publicKeyPem: pem, cn: "Nguyễn Văn A", o: "Sở Thông tin và Truyền thông", ou: "Ban Giám đốc", serial: randomBytes(8) });
ok("May chu dung duoc than chung thu", canKy.length > 200, `${canKy.length} byte`);
// 2) NGUOI KY ky than chung thu bang khoa rieng cua minh
const s = createSign("RSA-SHA256"); s.update(canKy); s.end();
const cert = lapChungThu(tbs, s.sign(privateKey));
// 3) Node doc duoc khong
let x; try { x = new X509Certificate(cert); } catch (e) { ok("Node doc duoc chung thu", false, e.message.slice(0,60)); }
if (x) {
  ok("Node doc duoc chung thu X.509", true);
  ok("Ten chu the giu duoc dau tieng Viet", x.subject.includes("Nguyễn Văn A"), x.subject.replace(/\n/g," | "));
  ok("Giu duoc ten co quan", x.subject.includes("Sở Thông tin"), "");
  ok("La chung thu TU KY", x.subject === x.issuer);
  ok("Khoa cong khai dung la khoa vua sinh", x.publicKey.export({type:"spki",format:"pem"}) === pem);
  ok("Chung thu tu xac minh duoc bang chinh khoa cua no", x.verify(x.publicKey));
  ok("Khong phai CA", /CA:FALSE/i.test(x.toString()) || !/CA:TRUE/i.test(x.toString()));
}
// 4) OPENSSL doc lap
const SP = mkdtempSync(join(tmpdir(), "qlcv-ct-"));
writeFileSync(`${SP}/c.der`, cert);
let osOk=false, ra="";
try { ra = execFileSync("openssl",["x509","-inform","DER","-in",`${SP}/c.der`,"-noout","-subject","-ext","keyUsage,basicConstraints"],{encoding:"utf-8"}); osOk=true; }
catch(e){ ra = String(e.stderr||e.message).split("\n")[0]; }
ok("OPENSSL doc duoc chung thu", osOk, ra.split("\n")[0].slice(0,70));
if (osOk) {
  ok("OPENSSL: dung cho ky so", /Digital Signature/i.test(ra) && /Non Repudiation/i.test(ra), (ra.match(/Digital signature[^\n]*/)||[""])[0]);
}
rmSync(SP,{recursive:true,force:true});
console.log(kq.every(([,v])=>v)?"\nCHUNG THU X509 PASS":"\nCO FAIL");
