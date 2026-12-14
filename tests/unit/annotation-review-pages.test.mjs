// Kiểm tra luồng sửa/đánh dấu/xuất của HTML thật, không ghi nhãn nghiên cứu.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.value = ''; this.checked = false; }
  append(...children) { this.children.push(...children); }
  click() { this.clicked = true; }
}

function descendants(node) {
  return [node, ...node.children.flatMap(child => typeof child === 'object' ? descendants(child) : [])];
}

function loadPage(file) {
  const html = fs.readFileSync(file, 'utf8');
  const source = html.match(/<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  const code = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(source && code, 'Trang có dữ liệu nguồn và mã tương tác');
  const elements = new Map([['source', Object.assign(new Element('script'), { textContent: source })]]);
  const alerts = [], urls = [];
  const local = new Map();
  const context = vm.createContext({
    document: { getElementById(id) { if (!elements.has(id)) elements.set(id, new Element('div')); return elements.get(id); },
      createElement: tag => new Element(tag), createTextNode: value => value },
    localStorage: { getItem: key => local.get(key), setItem: (key, value) => local.set(key, value) },
    structuredClone, alert: message => alerts.push(message), setTimeout: callback => callback(),
    Blob: class { constructor(parts) { this.text = parts.join(''); } },
    URL: { createObjectURL(blob) { urls.push(blob); return 'blob:test'; }, revokeObjectURL() {} },
  });
  vm.runInContext(code, context);
  return { elements, context, alerts, urls };
}

const metadata = loadPage('data/metadata_nhan/soat_metadata.html');
const metadataCard = metadata.elements.get('cards').children[0];
const metadataNodes = descendants(metadataCard);
const check = metadataNodes.find(n => n.tag === 'input' && n.type === 'checkbox');
check.checked = true;
check.onchange();
assert.equal(check.checked, false, 'Không xác nhận khi chưa có phân nhóm');
const selects = metadataNodes.filter(n => n.tag === 'select');
selects[0].value = '2'; selects[0].onchange();
selects[1].value = 'scan'; selects[1].onchange();
check.checked = true; check.onchange();
assert.equal(check.checked, true);
const area = metadataNodes.find(n => n.tag === 'textarea');
area.value += ' chỉnh sửa'; area.oninput();
assert.equal(check.checked, false, 'Sửa nhãn hủy xác nhận cũ');
metadata.elements.get('reviewer').value = 'Test-only reviewer';
metadata.elements.get('reviewer').oninput();
metadata.elements.get('download').onclick();
const exported = JSON.parse(metadata.urls.at(-1).text);
assert.equal(exported.schema, 'metadata-review-export-v1');
assert.equal(exported.records[0].reviewed, false);
assert.ok(exported.bundle_sha256);

const lines = loadPage('data/test_ung_vien/nhan_dong_ung_vien/soat_dong.html');
const nodes = descendants(lines.elements.get('rows').children[0]);
const lineCheck = nodes.find(n => n.tag === 'input' && n.type === 'checkbox');
const lineArea = nodes.find(n => n.tag === 'textarea');
lineArea.value = ''; lineArea.oninput();
lineCheck.checked = true; lineCheck.onchange();
assert.equal(lineCheck.checked, false, 'Không xác nhận dòng nhãn rỗng');
lines.elements.get('reviewer').value = 'Test-only reviewer';
lines.elements.get('reviewer').oninput();
lines.elements.get('export').onclick();
assert.equal(JSON.parse(lines.urls.at(-1).text).schema, 'line-review-export-v1');
console.log('PASS: HTML metadata/dòng giữ cờ soát, chặn thiếu nhãn/nhóm và xuất JSON có phiên bản nguồn.');
