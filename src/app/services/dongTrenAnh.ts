// Chuyển kết quả nhận dạng về một dạng chung "dòng chữ + toạ độ trên ảnh", và tính
// khung của một đoạn chữ bất kỳ trong dòng — để tô đỏ đúng chữ sai trên ảnh trang.
import type { DongTrenAnh, OcrLayout } from "./ocrTypes";

type Khung = [number, number, number, number];

interface BboxPx { x0: number; y0: number; x1: number; y1: number }
interface DongTesseract { bbox: BboxPx; words: { text: string; confidence: number; bbox: BboxPx }[] }
interface KhoiTesseract { paragraphs: { lines: DongTesseract[] }[] }

const chuan = (b: BboxPx, w: number, h: number): Khung => [b.x0 / w, b.y0 / h, b.x1 / w, b.y1 / h];

/** Từ khối kết quả của tesseract.js (toạ độ pixel) — có toạ độ thật từng từ */
export function dongTuTesseract(blocks: KhoiTesseract[] | null | undefined, rong: number, cao: number): DongTrenAnh[] {
  const ra: DongTrenAnh[] = [];
  if (!rong || !cao) return ra;
  for (const khoi of blocks ?? []) {
    for (const doan of khoi.paragraphs ?? []) {
      for (const dong of doan.lines ?? []) {
        let text = "";
        const tu: NonNullable<DongTrenAnh["tu"]> = [];
        for (const w of dong.words ?? []) {
          if (!w.text.trim()) continue;
          if (text) text += " ";
          const batDau = text.length;
          text += w.text;
          tu.push({ batDau, ketThuc: text.length, bbox: chuan(w.bbox, rong, cao), conf: w.confidence });
        }
        if (text) ra.push({ text, bbox: chuan(dong.bbox, rong, cao), tu });
      }
    }
  }
  return ra;
}

/** Từ bố cục máy chủ (PaddleOCR + VietOCR) — chỉ có khung dòng */
export function dongTuLayout(layout: OcrLayout | undefined): DongTrenAnh[] {
  if (!layout) return [];
  return layout.blocks.flatMap(b => b.lines.map(l => ({ text: l.text, bbox: l.bbox })));
}

/**
 * Khung của đoạn [batDau, ketThuc) trong một dòng.
 * Có toạ độ từng từ thì lấy hợp các từ chạm vào đoạn; không có thì chia bề ngang
 * dòng theo số ký tự — với chữ in công văn (cỡ chữ đều) lệch không quá nửa chữ.
 */
export function khungDoan(dong: DongTrenAnh, batDau: number, ketThuc: number): Khung {
  const cham = dong.tu?.filter(t => t.batDau < ketThuc && batDau < t.ketThuc) ?? [];
  if (cham.length) {
    return [
      Math.min(...cham.map(t => t.bbox[0])), Math.min(...cham.map(t => t.bbox[1])),
      Math.max(...cham.map(t => t.bbox[2])), Math.max(...cham.map(t => t.bbox[3])),
    ];
  }
  const [x0, y0, x1, y1] = dong.bbox;
  const n = Math.max(1, dong.text.length);
  return [x0 + (x1 - x0) * batDau / n, y0, x0 + (x1 - x0) * ketThuc / n, y1];
}
