// An toan tep tai len: goi thang API.
//
// `req.file.mimetype` ma multer dua ra chinh la header Content-Type do phia gui
// dat — tuc do nguoi tai len tu khai. Dat ten "bao-cao.pdf" va khai
// "application/pdf" cho mot tep bat ky la chuyen go vai dong, nen may chu phai kiem
// bang NOI DUNG THAT.
//
// Bai nay chung minh hai chieu: tep that van tai len duoc (khong chan nham), va tep
// doi lot bi tu choi.
const API = "http://localhost:4000";
const results = [];
const check = (name, ok, extra = "") => { results.push([name, ok]); console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`); };

const login = async (username, password) => {
  const r = await fetch(`${API}/auth/login`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return r.json();
};
const vtdv = await login("vtdv", "vtdv123");

// Tao mot cong van de gan tep vao
const APP = `antoan-e2e-${Date.now()}`;
const soRieng = Date.now() % 1000000;
await fetch(`${API}/documents/inbound/${APP}`, {
  method: "PUT",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${vtdv.token}` },
  body: JSON.stringify({
    id: APP, refNo: `AT-E2E/${soRieng}`, title: "Ho so thu an toan tep",
    from: "So Noi vu", date: "12/08/2026", receivedDate: "12/08/2026",
    type: "Cong van", priority: "thuong", current_status: "MOI_TIEP_NHAN",
    bookEntryNo: `VT/AT/${soRieng}`, workflow: [],
  }),
});

/** Tai mot tep len, tra ve { status, body }. */
const taiLen = async (buf, ten, kieuKhai) => {
  const form = new FormData();
  form.append("file", new Blob([buf], { type: kieuKhai }), ten);
  const r = await fetch(`${API}/documents/inbound/${APP}/files`, {
    method: "POST", headers: { Authorization: `Bearer ${vtdv.token}` }, body: form,
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};

const pdfThat = Buffer.concat([
  Buffer.from("%PDF-1.7\n"), Buffer.alloc(400, 0x20), Buffer.from("\n%%EOF"),
]);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(300)]);
const exe = Buffer.concat([Buffer.from("MZ\x90\x00\x03\x00\x00\x00", "latin1"), Buffer.alloc(500)]);

// ---------- 1. Tep that phai qua ----------
let r = await taiLen(pdfThat, "cong-van.pdf", "application/pdf");
check("PDF that tai len duoc", r.status === 200, `${r.status} ${r.body.error || ""}`);
// May chu luu mime SUY RA TU NOI DUNG, khong luu loi khai cua trinh duyet
check("mime luu la kieu suy ra tu noi dung", r.body.mimeType === "application/pdf", r.body.mimeType);

r = await taiLen(png, "anh-scan.png", "image/png");
check("PNG that tai len duoc", r.status === 200, String(r.status));

// ---------- 2. Doi lot phai bi chan ----------
// Ca dang chan nhat: tep mang mot thu nhung doi ten mot thu khac. Kiem bang duoi
// tep bo lot hoan toan.
r = await taiLen(exe, "bao-cao.pdf", "application/pdf");
check("Tep thuc thi doi ten .pdf -> tu choi", r.status === 415, `${r.status} ${String(r.body.error || "").slice(0, 60)}`);

r = await taiLen(png, "van-ban.pdf", "application/pdf");
check("PNG doi ten .pdf -> tu choi", r.status === 415, String(r.status));
check("  ly do noi ro noi dung that la gi", /PNG/i.test(r.body.error || ""), String(r.body.error || "").slice(0, 70));

r = await taiLen(pdfThat, "cong-van.exe", "application/pdf");
check("Duoi tep khong ho tro -> tu choi", r.status === 415, String(r.status));

// PDF cut: nhan vao thi OCR se hong o tan buoc sau voi mot thong bao chang lien
// quan gi toi nguyen nhan.
r = await taiLen(Buffer.from("%PDF-1.7\nchi co the thoi"), "cut.pdf", "application/pdf");
check("PDF cut (thieu %%EOF) -> tu choi", r.status === 415, String(r.status));

// ---------- 3. Tep dang ngo: van luu nhung cach ly ----------
// /Launch mo chuong trinh khac tren may nguoi doc — cong van hanh chinh khong co
// ly do chinh dang nao can toi. Cach ly KHONG phai la xoa: van giu ban goc.
const pdfLaunch = Buffer.concat([
  Buffer.from("%PDF-1.7\n/Launch 1 0 R\n"), Buffer.alloc(300, 0x20), Buffer.from("\n%%EOF"),
]);
r = await taiLen(pdfLaunch, "co-launch.pdf", "application/pdf");
check("PDF chua /Launch -> van luu", r.status === 200, String(r.status));
check("  nhung danh dau cach ly", r.body.ketLuanKiem === "NGHI_NGO", r.body.ketLuanKiem || "(khong co)");

// Tai xuong tep bi cach ly phai bi chan — cach ly ma van cho mo thang thi vo nghia
if (r.body.id) {
  const tai = await fetch(`${API}/files/${r.body.id}`, { headers: { Authorization: `Bearer ${vtdv.token}` } });
  check("  tai xuong tep bi cach ly -> chan", tai.status === 423, String(tai.status));
}

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA AN TOAN TEP TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
