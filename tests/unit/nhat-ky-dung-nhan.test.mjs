// Thao tac THANH CONG khong duoc ghi vao nhat ky thanh "tu choi truy cap".
//
// LOI THAT (nhat ky production 18/10/2026): "Ky so PAdES va luu ban phat hanh", "Ghi
// danh chung thu X.509" nam o muc ACCESS_DENIED · Loi. recordSecurityAudit tung chi
// ghi dung dang tu choi, ma nhieu tuyen dung no de ghi ca viec da lam xong (ky so,
// ket thuc va nop luu ho so, duyet tieu huy, thu hoi chung thu...). Nguoi quan tri di
// tim mot vu xam nhap khong co; vu tu choi that thi chim giua hang gia.
//
// Kiem tren MA NGUON: moi loi goi ma cau ghi khong phai tu choi (Tu choi, Chan, that
// bai) phai khai `action:` rieng; loi goi tu choi thi khong duoc doi nhan.
import { readFileSync, readdirSync } from "node:fs";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

const THU_MUC = "services/api/src";
const goi = [];
for (const tep of readdirSync(THU_MUC).filter(t => t.endsWith(".js"))) {
  const nguon = readFileSync(`${THU_MUC}/${tep}`, "utf8");
  for (const m of nguon.matchAll(/await recordSecurityAudit\(([\s\S]*?)\);/g)) {
    const thamSo = m[1].replace(/\s+/g, " ");
    const cau = (thamSo.match(/[`"]([^`"]*)/) || [, ""])[1];
    const nhan = (thamSo.match(/action: "(\w+)"/) || [, null])[1];
    goi.push({ tep, cau, nhan });
  }
}
check("Tim thay cac loi goi recordSecurityAudit", goi.length >= 20, String(goi.length));

const laTuChoi = cau => /^(Từ chối|Chặn)|thất bại/.test(cau);
const thanhCongKhongNhan = goi.filter(g => !laTuChoi(g.cau) && !g.nhan);
check("Moi su kien khong phai tu choi deu khai nhan rieng", thanhCongKhongNhan.length === 0,
  thanhCongKhongNhan.map(g => `${g.tep}: ${g.cau.slice(0, 40)}`).join(" | "));
const tuChoiDoiNhan = goi.filter(g => laTuChoi(g.cau) && g.nhan && g.nhan !== "ACCESS_DENIED");
check("Su kien tu choi giu nhan ACCESS_DENIED", tuChoiDoiNhan.length === 0,
  tuChoiDoiNhan.map(g => `${g.tep}: ${g.nhan}`).join(" | "));
check("Ky so PAdES ghi la SIGN", goi.some(g => /Ký số PAdES/.test(g.cau) && g.nhan === "SIGN"));

const hong = results.filter(([, ok]) => !ok);
console.log(`\n${results.length - hong.length}/${results.length} PASS`);
process.exitCode = hong.length ? 1 : 0;
