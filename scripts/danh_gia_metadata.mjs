// Đánh giá theo trường trên nhãn thật; không sinh kết quả khi chưa đủ dữ liệu.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { build } from "esbuild";

const FIELDS = ["so_ky_hieu", "ngay_ban_hanh", "co_quan_ban_hanh", "trich_yeu",
  "loai_van_ban", "nguoi_ky"];
const HEADERS = ["ma_van_ban", ...FIELDS, "ghi_chu"];
const SOURCE_KEYS = { so_ky_hieu: "docNo", ngay_ban_hanh: "issueDate",
  co_quan_ban_hanh: "from", trich_yeu: "subject", loai_van_ban: "type" };

export function parseCsv(source) {
  // Đọc cả ô có dấu phẩy/xuống dòng và dấu nháy kép theo chuẩn CSV.
  const text = source.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [], cell = "", quote = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quote = false;
      else cell += ch;
    } else if (ch === '"') quote = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (quote) throw new Error("CSV có dấu nháy kép chưa đóng");
  if (cell || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  const headers = rows.shift() || [];
  if (new Set(headers).size !== headers.length) throw new Error("CSV có tên cột trùng");
  return { headers, rows: rows.filter(r => r.some(v => v.trim())).map((r, i) => {
    if (r.length !== headers.length) throw new Error(`CSV dòng ${i + 2}: sai số cột`);
    return Object.fromEntries(headers.map((h, j) => [h, r[j]]));
  }) };
}

export function normalize(value) {
  return String(value ?? "").normalize("NFKC").replace(/\s+/g, " ").trim().toLocaleLowerCase("vi");
}

function distance(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1,
        previous[j - 1] + Number(a[i - 1] !== b[j - 1]));
    }
    previous = current;
  }
  return previous[b.length];
}

function ratio(n, d) { return d ? n / d : null; }

export function evaluate(records) {
  const fields = {};
  for (const field of FIELDS) {
    let tp = 0, fp = 0, fn = 0, tn = 0, edits = 0, chars = 0;
    for (const { gold, predicted } of records) {
      const expected = normalize(gold[field]);
      const actual = normalize(predicted[field]);
      if (!expected && !actual) tn++;
      else if (expected && actual === expected) tp++;
      else {
        // Giá trị sai vừa là một dự đoán sai (FP), vừa bỏ lỡ nhãn thật (FN).
        if (actual) fp++;
        if (expected) fn++;
      }
      if (field === "trich_yeu" && expected) {
        edits += distance(expected, actual);
        chars += expected.length;
      }
    }
    const precision = ratio(tp, tp + fp);
    const recall = ratio(tp, tp + fn);
    fields[field] = {
      n: records.length, n_gold_present: tp + fn, tp, fp, fn, tn,
      exact_accuracy: ratio(tp + tn, records.length),
      precision, recall,
      f1: precision === null || recall === null || precision + recall === 0
        ? (precision === null && recall === null ? null : 0)
        : 2 * precision * recall / (precision + recall),
      ...(field === "trich_yeu" ? { cer: ratio(edits, chars), edits, characters: chars } : {}),
      ...(field === "nguoi_ky" ? { supported_by_extractor: false } : {}),
    };
  }
  const exactRecords = records.filter(({ gold, predicted }) =>
    FIELDS.every(field => normalize(gold[field]) === normalize(predicted[field]))).length;
  return { n: records.length, fields, record_exact_match: ratio(exactRecords, records.length),
    record_exact_count: exactRecords };
}

function annotations(csv, source) {
  for (const key of HEADERS) if (!csv.headers.includes(key)) throw new Error(`${source}: thiếu cột ${key}`);
  const seen = new Set();
  for (const row of csv.rows) {
    const id = row.ma_van_ban;
    if (!/^[\p{L}\p{N}_-]+$/u.test(id)) throw new Error(`${source}: mã văn bản không hợp lệ: ${id}`);
    if (seen.has(id)) throw new Error(`${source}: mã văn bản lặp: ${id}`);
    seen.add(id);
    if (row.ngay_ban_hanh && !/^\d{2}\/\d{2}\/\d{4}$/.test(row.ngay_ban_hanh)) {
      throw new Error(`${source}: ${id} có ngày không ở dạng dd/mm/yyyy`);
    }
  }
  return csv.rows;
}

function groups(csv) {
  for (const key of ["ma_van_ban", "muc_suy_giam", "cach_thu_nhan"])
    if (!csv.headers.includes(key)) throw new Error(`phan_nhom.csv thiếu cột ${key}`);
  const byId = new Map();
  for (const row of csv.rows) {
    if (byId.has(row.ma_van_ban)) throw new Error(`phan_nhom.csv lặp mã ${row.ma_van_ban}`);
    const level = Number(row.muc_suy_giam);
    if (!Number.isInteger(level) || level < 0 || level > 5 ||
        !["scan", "ảnh chụp"].includes(row.cach_thu_nhan)) {
      throw new Error(`phan_nhom.csv: thông tin nhóm sai tại ${row.ma_van_ban}`);
    }
    byId.set(row.ma_van_ban, row.cach_thu_nhan === "ảnh chụp" ? "anh_chup"
      : level > 0 ? "suy_giam" : "sach");
  }
  return byId;
}

function agreement(primary, second) {
  const a = new Map(primary.map(row => [row.ma_van_ban, row]));
  const matched = second.filter(row => a.has(row.ma_van_ban));
  const perField = Object.fromEntries(FIELDS.map(field => [field,
    ratio(matched.filter(row => normalize(row[field]) === normalize(a.get(row.ma_van_ban)[field])).length,
      matched.length)]));
  return { n_double_annotated: matched.length, fraction: matched.length / primary.length,
    per_field_agreement: perField };
}

function args(argv) {
  const options = { labels: "data/metadata_nhan/nhan_truong.csv",
    groups: "data/metadata_nhan/phan_nhom.csv", ocr: "data/metadata_nhan/ocr",
    second: "data/metadata_nhan/nhan_truong_nguoi_2.csv",
    out: "database/moc-do/metadata-theo-truong.json" };
  const keys = { "--nhan": "labels", "--phan-nhom": "groups", "--ocr": "ocr",
    "--nhan-nguoi-2": "second", "--ra": "out" };
  for (let i = 0; i < argv.length; i += 2) {
    const key = keys[argv[i]];
    if (!key || !argv[i + 1]) throw new Error(`Tham số không hợp lệ: ${argv[i]}`);
    options[key] = argv[i + 1];
  }
  return options;
}

async function main() {
  const opt = args(process.argv.slice(2));
  const primary = annotations(parseCsv(await readFile(opt.labels, "utf8")), opt.labels);
  if (primary.length < 50) {
    throw new Error(`Chưa đủ nhãn: ${primary.length}/50 văn bản. Chưa ghi JSON kết quả.`);
  }
  const byGroup = groups(parseCsv(await readFile(opt.groups, "utf8")));
  for (const row of primary) {
    if (!byGroup.has(row.ma_van_ban)) throw new Error(`Thiếu phân nhóm: ${row.ma_van_ban}`);
    if (!existsSync(join(opt.ocr, `${row.ma_van_ban}.txt`))) {
      throw new Error(`Thiếu đầu ra OCR: ${join(opt.ocr, `${row.ma_van_ban}.txt`)}`);
    }
  }
  const second = existsSync(opt.second)
    ? annotations(parseCsv(await readFile(opt.second, "utf8")), opt.second) : [];
  const agree = second.length ? agreement(primary, second) : null;
  if (agree && agree.fraction < 0.2) {
    console.warn(`Mới có ${agree.n_double_annotated}/${primary.length} bản gán nhãn đôi; chưa báo độ đồng thuận.`);
  }
  const bundle = join(tmpdir(), `ocr-field-extractor-${process.pid}.mjs`);
  try {
    await build({ entryPoints: ["src/app/services/ocrFieldExtractor.ts"], outfile: bundle,
      bundle: true, format: "esm", platform: "node", logLevel: "silent" });
    const { extractDocumentFields } = await import(pathToFileURL(bundle).href);
    const records = [];
    const hashes = {};
    for (const gold of primary) {
      const file = join(opt.ocr, `${gold.ma_van_ban}.txt`);
      const source = await readFile(file, "utf8");
      hashes[gold.ma_van_ban] = createHash("sha256").update(source).digest("hex");
      const result = extractDocumentFields(source);
      const predicted = Object.fromEntries(FIELDS.map(field =>
        [field, SOURCE_KEYS[field] ? result[SOURCE_KEYS[field]] || "" : ""]));
      records.push({ gold, predicted, group: byGroup.get(gold.ma_van_ban) });
    }
    const output = {
      generated_at: new Date().toISOString(),
      commit: (() => { try { return execFileSync("git", ["rev-parse", "HEAD"],
        { encoding: "utf8" }).trim(); } catch { return null; } })(),
      method: "NFKC + gộp khoảng trắng + không phân biệt hoa/thường; giữ dấu tiếng Việt. "
        + "Dự đoán sai khi nhãn có giá trị tính cả FP và FN. Nhóm ảnh chụp được ưu tiên "
        + "trước mức suy giảm để ba nhóm không giao nhau.",
      input: { labels: opt.labels, groups: opt.groups, ocr_dir: opt.ocr,
        labels_sha256: createHash("sha256").update(await readFile(opt.labels)).digest("hex"),
        groups_sha256: createHash("sha256").update(await readFile(opt.groups)).digest("hex"),
        extractor_sha256: createHash("sha256").update(
          await readFile("src/app/services/ocrFieldExtractor.ts")).digest("hex"),
        ocr_sha256: hashes },
      overall: evaluate(records),
      by_group: Object.fromEntries(["sach", "suy_giam", "anh_chup"].map(group =>
        [group, evaluate(records.filter(r => r.group === group))])),
      inter_annotator: agree?.fraction >= 0.2 ? agree : null,
      unsupported_fields: ["nguoi_ky"],
    };
    await mkdir(dirname(resolve(opt.out)), { recursive: true });
    await writeFile(opt.out, JSON.stringify(output, null, 2) + "\n", "utf8");
    console.log(`Đã đánh giá ${records.length} văn bản -> ${opt.out}`);
  } finally {
    const { rm } = await import("node:fs/promises");
    await rm(bundle, { force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
