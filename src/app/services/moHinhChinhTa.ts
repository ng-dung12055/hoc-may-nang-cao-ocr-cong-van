// Mô hình kênh nhiễu cho chữ OCR tiếng Việt:
//
//   từ đúng ĉ = argmax_c  log P(c | ngữ cảnh)  −  γ · chiPhí(chữ OCR, c)
//               └─ mô hình ngôn ngữ ─┘     └─ mô hình lỗi OCR ─┘
//
// Mô hình ngôn ngữ (bigram âm tiết, nội suy Jelinek-Mercer) được học bằng
// training/chinh_ta/huan_luyen_chinh_ta.py; γ và ngưỡng θ được tinh chỉnh trên tập
// val bằng scripts/danh-gia-chinh-ta.mjs. Tệp này chỉ NẠP và DÙNG, không học gì.
import { boDau, khoaAmTiet, tachThanh } from "./amTietTiengViet";

export interface SieuThamSoChinhTa {
  /** Trọng số nội suy bigram/unigram — chọn theo perplexity trên val */
  lambda: number;
  /** Trọng số mô hình lỗi so với mô hình ngôn ngữ */
  gamma: number;
  /** Ngưỡng chênh điểm (log) để coi một từ CÓ THẬT là đặt sai chỗ */
  theta: number;
  chiPhiThanh: number;
  chiPhiMu: number;
  chiPhiNet: number;
}

/** Dạng JSON ở public/models/chinh-ta-vi.json */
export interface MoHinhChinhTaTho {
  phienBan: number;
  soLuot: number;
  /** [khoá, dạng viết hay gặp nhất, số lần] — xếp theo tần suất giảm dần */
  tu: [string, string, number][];
  /** Mảng phẳng [i, j, số lần, i, j, số lần, ...] — chỉ số trỏ vào `tu` */
  bigram: number[];
  sieuThamSo: SieuThamSoChinhTa;
}

// Nhầm nét hay gặp của OCR. Lấy theo bộ khung không dấu nên "rn"→"m" khớp cả
// "rnột"→"một". Chiều nào cũng tính.
const NHAM_NET: [string, string][] = [
  ["rn", "m"], ["n", "u"], ["c", "e"], ["h", "b"], ["l", "i"], ["t", "f"], ["o", "c"],
  ["cl", "d"], ["n", "h"], ["a", "o"], ["y", "v"], ["g", "q"], ["ii", "u"], ["nh", "rh"],
  ["i", "t"], ["in", "m"], ["ri", "n"], ["l", "1"],
];
const NHAM_1 = new Set<string>();
const NHAM_2: [string, string][] = [];
for (const [a, b] of NHAM_NET) {
  if (a.length === 1 && b.length === 1) { NHAM_1.add(a + b); NHAM_1.add(b + a); }
  else { NHAM_2.push([a, b], [b, a]); }
}

export interface UngVien {
  chiSo: number;
  chiPhi: number;
  diem: number;
}

export class MoHinhChinhTa {
  readonly ts: SieuThamSoChinhTa;
  private readonly khoa: string[];
  private readonly beMat: string[];
  private readonly dem: number[];
  private readonly goc: string[];
  private readonly thanh: number[];
  private readonly khung: string[];
  private readonly theoKhoa = new Map<string, number>();
  private readonly bigram = new Map<number, number>();
  /** Chỉ mục kiểu SymSpell: bộ khung và các biến thể xoá 1 ký tự → các từ */
  private readonly theoKhung = new Map<string, number[]>();
  /** Văn bản lặp chữ rất nhiều — nhớ ứng viên đã tính theo từng chữ */
  private readonly boNho = new Map<string, { chiSo: number; chiPhi: number }[]>();
  private readonly N: number;
  private readonly V: number;

  constructor(tho: MoHinhChinhTaTho) {
    this.ts = { ...tho.sieuThamSo };
    this.khoa = tho.tu.map(t => t[0]);
    this.beMat = tho.tu.map(t => t[1]);
    this.dem = tho.tu.map(t => t[2]);
    this.goc = this.khoa.map(k => k.slice(0, -1));
    this.thanh = this.khoa.map(k => Number(k.slice(-1)));
    this.khung = this.goc.map(g => boDau(g));
    this.V = this.khoa.length;
    this.N = this.dem.reduce((a, b) => a + b, 0);
    this.khoa.forEach((k, i) => this.theoKhoa.set(k, i));
    for (let x = 0; x + 2 < tho.bigram.length; x += 3) {
      this.bigram.set(tho.bigram[x] * this.V + tho.bigram[x + 1], tho.bigram[x + 2]);
    }
    this.khung.forEach((k, i) => {
      for (const bien of [k, ...xoaMot(k)]) {
        const ds = this.theoKhung.get(bien);
        if (ds) { if (ds[ds.length - 1] !== i) ds.push(i); } else this.theoKhung.set(bien, [i]);
      }
    });
  }

  get soTu() { return this.V; }

  /** Chỉ số của một chữ trong từ điển, -1 nếu không có */
  tra(tu: string): number {
    const k = khoaAmTiet(tu);
    return k === null ? -1 : (this.theoKhoa.get(k) ?? -1);
  }

  beMatCua(i: number) { return this.beMat[i]; }
  demCua(i: number) { return this.dem[i]; }
  demBigram(p: number, w: number) { return this.bigram.get(p * this.V + w) ?? 0; }

  /** P1(w) = (c(w)+1)/(N+V+1) — cùng công thức với bên Python */
  p1(w: number): number {
    return ((w >= 0 ? this.dem[w] : 0) + 1) / (this.N + this.V + 1);
  }

  /** P(w|p) = λ·c(p,w)/c(p) + (1−λ)·P1(w) */
  p2(p: number, w: number): number {
    const cp = this.dem[p];
    const bi = cp && w >= 0 ? this.demBigram(p, w) / cp : 0;
    return this.ts.lambda * bi + (1 - this.ts.lambda) * this.p1(w);
  }

  /**
   * Điểm ngữ cảnh của việc đặt từ `w` giữa `truoc` và `sau` (−1 = không có):
   * log P(w|trước) + log P(sau|w). Thiếu cả hai bên thì rơi về unigram.
   */
  diemNguCanh(w: number, truoc: number, sau: number): number {
    if (truoc < 0 && sau < 0) return Math.log(this.p1(w));
    return (truoc >= 0 ? Math.log(this.p2(truoc, w)) : 0) + (sau >= 0 && w >= 0 ? Math.log(this.p2(w, sau)) : 0);
  }

  /**
   * Chi phí để OCR biến từ đúng `c` thành chữ `tu`: khoảng cách sửa có trọng số.
   * Đổi dấu thanh, đổi mũ/móc (a↔â, o↔ơ, d↔đ) và nhầm nét quen thuộc (rn↔m) rẻ hơn
   * thay một chữ cái bất kỳ — đúng kiểu sai của máy đọc chữ.
   */
  chiPhi(tu: string, c: number): number {
    const t = tachThanh(tu.toLowerCase());
    if (!t) return Infinity;
    return khoangCach(t.goc, this.goc[c], this.ts) + (t.thanh === this.thanh[c] ? 0 : this.ts.chiPhiThanh);
  }

  /** Ứng viên có bộ khung cách bộ khung của `tu` không quá 1 lần sửa (tra chỉ mục, nhanh) */
  ungVienGan(tu: string, chiPhiToiDa: number): { chiSo: number; chiPhi: number }[] {
    const nho = `g|${chiPhiToiDa}|${tu.toLowerCase()}`;
    const daCo = this.boNho.get(nho);
    if (daCo) return daCo;
    const k = boDau(tu);
    const thay = new Set<number>();
    for (const bien of [k, ...xoaMot(k)]) for (const i of this.theoKhung.get(bien) ?? []) thay.add(i);
    const ra: { chiSo: number; chiPhi: number }[] = [];
    for (const i of thay) {
      const cp = this.chiPhi(tu, i);
      if (cp > 0 && cp <= chiPhiToiDa) ra.push({ chiSo: i, chiPhi: cp });
    }
    this.boNho.set(nho, ra);
    return ra;
  }

  /** Quét cả từ điển — chỉ dùng cho chữ đã chắc là sai, để có gợi ý xa hơn 1 lần sửa */
  ungVienXa(tu: string, chiPhiToiDa: number): { chiSo: number; chiPhi: number }[] {
    const nho = `x|${chiPhiToiDa}|${tu.toLowerCase()}`;
    const daCo = this.boNho.get(nho);
    if (daCo) return daCo;
    const k = boDau(tu);
    const ra: { chiSo: number; chiPhi: number }[] = [];
    for (let i = 0; i < this.V; i++) {
      if (Math.abs(this.khung[i].length - k.length) > 2) continue;
      const cp = this.chiPhi(tu, i);
      if (cp > 0 && cp <= chiPhiToiDa) ra.push({ chiSo: i, chiPhi: cp });
    }
    this.boNho.set(nho, ra);
    return ra;
  }

  /** Xếp hạng ứng viên theo điểm kênh nhiễu: ngữ cảnh − γ·chi phí */
  xepHang(ung: { chiSo: number; chiPhi: number }[], truoc: number, sau: number): UngVien[] {
    return ung
      .map(u => ({ ...u, diem: this.diemNguCanh(u.chiSo, truoc, sau) - this.ts.gamma * u.chiPhi }))
      .sort((a, b) => b.diem - a.diem);
  }
}

function xoaMot(s: string): string[] {
  const ra: string[] = [];
  for (let i = 0; i < s.length; i++) ra.push(s.slice(0, i) + s.slice(i + 1));
  return ra;
}

/** Levenshtein có trọng số trên chuỗi gốc (đã bỏ thanh, còn mũ/móc) */
export function khoangCach(a: string, b: string, ts: Pick<SieuThamSoChinhTa, "chiPhiMu" | "chiPhiNet">): number {
  const A = [...a], B = [...b];
  const kA = A.map(boDau), kB = B.map(boDau);
  const m = A.length, n = B.length;
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => [i, ...new Array<number>(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      let thay = 1;
      if (A[i - 1] === B[j - 1]) thay = 0;
      else if (kA[i - 1] === kB[j - 1]) thay = ts.chiPhiMu;
      else if (NHAM_1.has(kA[i - 1] + kB[j - 1])) thay = ts.chiPhiNet;
      let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + thay);
      // Nhầm nét nhiều ký tự: "rn" ↔ "m", "cl" ↔ "d"...
      for (const [x, y] of NHAM_2) {
        if (i >= x.length && j >= y.length &&
            kA.slice(i - x.length, i).join("") === x && kB.slice(j - y.length, j).join("") === y) {
          v = Math.min(v, d[i - x.length][j - y.length] + ts.chiPhiNet);
        }
      }
      d[i][j] = v;
    }
  }
  return d[m][n];
}
