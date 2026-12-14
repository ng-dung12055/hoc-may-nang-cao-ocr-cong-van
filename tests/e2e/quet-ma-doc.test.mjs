// Quet ma doc va danh so phien ban tep.
//
// NGUYEN TAC QUAN TRONG NHAT: khong bao gio noi "sach" khi chua quet. Mot he thong
// bao "da quet virus — an toan" trong khi khong co bo quet nao chay thi nguy hiem hon
// han mot he thong noi thang "chua quet": nguoi dung se mo tep voi niem tin sai.
//
// Bo kiem chay duoc o ca hai che do:
//   CLAMAV_HOST chua dat -> moi tep phai la CHUA_QUET, tuyet doi khong duoc la SACH
//   CLAMAV_HOST da dat   -> tep nhiem phai bi chan, tep sach phai qua
//
// EICAR khong phai ma doc that — la chuoi 68 byte do EICAR cong bo de thu bo quet.
// KHONG nhet EICAR vao giua mot PDF: chu ky cua ClamAV khop CA TEP nen kieu do bao
// sach, va do la tinh chat cua chinh tep thu chu khong phai loi san pham (da doi
// chieu: quet thang 68 byte thi ra "Eicar-Test-Signature"). Dat trong ZIP thi ClamAV
// giai nen roi khop — ma DOCX chinh la ZIP, nen day vua la duong that vua qua duoc
// lop kiem magic byte.
import { execSync } from "node:child_process";

const API = "http://localhost:4000";
const results = [];
const check = (name, ok, extra = "") => {
  results.push([name, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`);
};

const login = async (username, password) => (await (await fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username, password }),
})).json());
const sql = q => execSync(
  `docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc "${q}"`,
  { encoding: "utf-8" },
).trim();

/** Dung mot DOCX (ZIP "store", khong nen) chua tep EICAR — khong them phu thuoc. */
function docxChuaEicar(eicar) {
  const muc = [
    ["[Content_Types].xml", Buffer.from('<?xml version="1.0"?><Types/>')],
    ["word/document.xml", Buffer.from("<w:document/>")],
    ["eicar.txt", eicar],
  ];
  const bang = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = buf => {
    let c = 0xFFFFFFFF;
    for (const byte of buf) c = bang[(c ^ byte) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  };
  const phan = [];
  const trungTam = [];
  let viTri = 0;
  for (const [ten, dulieu] of muc) {
    const tenB = Buffer.from(ten, "utf8");
    const crc = crc32(dulieu);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(dulieu.length, 18);
    lh.writeUInt32LE(dulieu.length, 22); lh.writeUInt16LE(tenB.length, 26);
    phan.push(lh, tenB, dulieu);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6);
    cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(dulieu.length, 20);
    cd.writeUInt32LE(dulieu.length, 24); cd.writeUInt16LE(tenB.length, 28);
    cd.writeUInt32LE(viTri, 42);
    trungTam.push(cd, tenB);
    viTri += lh.length + tenB.length + dulieu.length;
  }
  const than = Buffer.concat(phan);
  const tt = Buffer.concat(trungTam);
  const cuoi = Buffer.alloc(22);
  cuoi.writeUInt32LE(0x06054b50, 0); cuoi.writeUInt16LE(muc.length, 8);
  cuoi.writeUInt16LE(muc.length, 10); cuoi.writeUInt32LE(tt.length, 12);
  cuoi.writeUInt32LE(than.length, 16);
  return Buffer.concat([than, tt, cuoi]);
}

const vtdv = await login("vtdv", "vtdv123");
const rieng = Date.now() % 1000000;
const ID = `qmd-${rieng}`;
const homNay = new Date().toLocaleDateString("vi-VN");

await fetch(`${API}/documents/inbound/${ID}`, {
  method: "PUT",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${vtdv.token}` },
  body: JSON.stringify({
    id: ID, refNo: `QMD/${rieng}`, title: "Kiem quet ma doc", from: "So X", summary: "S",
    date: homNay, receivedDate: homNay, type: "Cong van",
    current_status: "MOI_TIEP_NHAN", workflow: [],
  }),
});

const EICAR = Buffer.from(
  "WDVPIVAlQEFQWzRcUFpYNTQoUF4pN0NDKTd9JEVJQ0FSLVNUQU5EQVJELUFOVElWSVJVUy1URVNULUZJTEUhJEgrSCo=",
  "base64");
check("Chuoi EICAR dung 68 byte", EICAR.length === 68, String(EICAR.length));

const PDF_SACH = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF");

const taiLen = async (ten, noiDung) => {
  const fd = new FormData();
  const loai = ten.endsWith(".docx")
    ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    : "application/pdf";
  fd.append("file", new Blob([noiDung], { type: loai }), ten);
  const r = await fetch(`${API}/documents/inbound/${ID}/files`, {
    method: "POST", headers: { Authorization: `Bearer ${vtdv.token}` }, body: fd,
  });
  return { status: r.status, than: await r.text() };
};

const dbTruong = (ten, cot) => sql(
  `SELECT COALESCE(f.${cot}::text,'') FROM qlcv.document_files f `
  + `JOIN qlcv.documents d ON d.id = f.document_id `
  + `WHERE d.app_id = '${ID}' AND f.file_name = '${ten}'`);

// ---------- Tep sach luon phai qua ----------
const a = await taiLen("sach-1.pdf", PDF_SACH);
check("Tep sach tai len duoc", a.status === 200, `${a.status} ${a.than.slice(0, 70)}`);

const trangThai = dbTruong("sach-1.pdf", "malware_status");
const coBoQuet = trangThai !== "CHUA_QUET";
console.log(`  (che do: ${coBoQuet ? "CO bo quet" : "CHUA cau hinh bo quet"})`);

if (coBoQuet) {
  check("Co bo quet -> tep sach duoc danh dau SACH", trangThai === "SACH", trangThai);

  const b = await taiLen("nhiem.docx", docxChuaEicar(EICAR));
  check("Tep nhiem bi chan", b.status === 415, `${b.status} ${b.than.slice(0, 90)}`);
  check("Thong bao noi ro la do ma doc", /mã độc/i.test(b.than), b.than.slice(0, 90));

  const daLuu = sql(
    `SELECT count(*) FROM qlcv.document_files f JOIN qlcv.documents d ON d.id = f.document_id `
    + `WHERE d.app_id = '${ID}' AND f.file_name = 'nhiem.docx'`);
  check("Tep nhiem KHONG duoc luu vao kho", daLuu === "0", `${daLuu} ban ghi`);

  const nhatKy = sql("SELECT count(*) FROM qlcv.audit_logs WHERE detail LIKE '%nhiễm mã độc%'");
  check("Lan chan duoc ghi nhat ky an ninh", Number(nhatKy) > 0, `${nhatKy} dong`);
} else {
  // Chua cau hinh thi phai noi thang la CHUA QUET — tuyet doi khong duoc ghi SACH.
  check("Chua co bo quet -> ghi CHUA_QUET, KHONG ghi SACH", trangThai === "CHUA_QUET", trangThai);
  const ghiChu = dbTruong("sach-1.pdf", "malware_note");
  check("Ghi chu noi ro tep CHUA duoc quet", ghiChu.includes("CHƯA"), ghiChu);
}

// ---------- Danh so phien ban: tai len lan hai KHONG ghi de ----------
const b2 = await taiLen("sach-2.pdf", Buffer.concat([PDF_SACH, Buffer.from(" ban hai")]));
check("Tai len ban thu hai", b2.status === 200, String(b2.status));

const cacBan = sql(
  `SELECT string_agg(f.file_name || ':v' || COALESCE(f.version_no::text,'-'), ',' ORDER BY f.version_no) `
  + `FROM qlcv.document_files f JOIN qlcv.documents d ON d.id = f.document_id `
  + `WHERE d.app_id = '${ID}' AND f.file_role = 'ORIGINAL'`);
check("Ca hai ban deu con, co so phien ban", cacBan === "sach-1.pdf:v1,sach-2.pdf:v2", cacBan);

const thayThe = sql(
  `SELECT count(*) FROM qlcv.document_files f JOIN qlcv.documents d ON d.id = f.document_id `
  + `WHERE d.app_id = '${ID}' AND f.superseded_by IS NOT NULL`);
check("Ban cu duoc tro toi ban moi, KHONG bi xoa", thayThe === "1", `${thayThe} ban da bi thay`);

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA QUET MA DOC TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
