/**
 * Vết sửa trên toàn văn OCR: chỗ nào đã bị thay, chữ cũ là gì, máy hay người thay.
 *
 * Mỗi vết giữ vị trí của nó trong toàn văn HIỆN TẠI, nên mọi lần đổi chữ đều phải đi
 * qua các hàm ở đây để vị trí được dời theo. Sai một ký tự là bôi xanh nhầm chữ bên
 * cạnh — tệ hơn không bôi, vì văn thư sẽ soi lại đúng cái chữ không hề bị đổi.
 */
export interface VetSua {
  /** Vị trí của `moi` trong toàn văn hiện tại, [batDau, ketThuc) */
  batDau: number;
  ketThuc: number;
  /** Chữ máy đọc ra lúc OCR */
  cu: string;
  moi: string;
  /** "may": nút Sửa nhanh tự thay. "nguoi": văn thư chọn gợi ý hoặc gõ tay */
  nguon: "may" | "nguoi";
}

export interface ThayChu { batDau: number; ketThuc: number; moi: string }

/**
 * Thay nhiều chỗ một lượt. Chỗ chồng lên nhau thì giữ chỗ đứng trước.
 * Sửa đè lên đúng một vết cũ thì vết mới vẫn nhớ chữ OCR gốc; sửa về lại đúng chữ gốc
 * thì coi như chưa từng sửa — đó cũng chính là cách hoàn tác.
 */
export function thayVaGhiVet(
  text: string, vet: readonly VetSua[], thay: readonly ThayChu[], nguon: VetSua["nguon"],
): { text: string; vet: VetSua[] } {
  const ds: ThayChu[] = [];
  for (const t of [...thay].sort((a, b) => a.batDau - b.batDau)) {
    if (!ds.length || t.batDau >= ds[ds.length - 1].ketThuc) ds.push(t);
  }
  let moiText = "", con = 0;
  const ra: VetSua[] = [];
  for (const t of ds) {
    moiText += text.slice(con, t.batDau);
    const goc = vet.find(v => v.batDau === t.batDau && v.ketThuc === t.ketThuc)?.cu ?? text.slice(t.batDau, t.ketThuc);
    if (t.moi !== goc) {
      ra.push({ batDau: moiText.length, ketThuc: moiText.length + t.moi.length, cu: goc, moi: t.moi, nguon });
    }
    moiText += t.moi;
    con = t.ketThuc;
  }
  moiText += text.slice(con);

  for (const v of vet) {
    if (ds.some(t => t.batDau < v.ketThuc && v.batDau < t.ketThuc)) continue; // đã bị sửa đè
    const lech = ds.reduce((s, t) => (t.ketThuc <= v.batDau ? s + t.moi.length - (t.ketThuc - t.batDau) : s), 0);
    ra.push({ ...v, batDau: v.batDau + lech, ketThuc: v.ketThuc + lech });
  }
  return { text: moiText, vet: ra.sort((a, b) => a.batDau - b.batDau) };
}

interface Cum { chu: string; dau: number }
const tachCum = (s: string): Cum[] => [...s.matchAll(/\S+/g)].map(m => ({ chu: m[0], dau: m.index ?? 0 }));

/**
 * Toàn văn vừa bị viết lại cả khối (sửa ở tab Toàn văn): dò xem từng vết nay nằm đâu.
 * So hai bản theo cụm chữ (dãy con chung dài nhất); cụm nào không còn thì bỏ vết.
 */
export function doiVetTheoBanMoi(cu: string, vet: readonly VetSua[], moi: string): VetSua[] {
  if (!vet.length || cu === moi) return [...vet];
  const a = tachCum(cu), b = tachCum(moi);
  let dau = 0;
  while (dau < a.length && dau < b.length && a[dau].chu === b[dau].chu) dau++;
  let duoi = 0;
  while (duoi < a.length - dau && duoi < b.length - dau
    && a[a.length - 1 - duoi].chu === b[b.length - 1 - duoi].chu) duoi++;
  const noi = new Map<number, number>(); // cụm cũ → cụm mới
  for (let i = 0; i < dau; i++) noi.set(i, i);
  for (let i = 1; i <= duoi; i++) noi.set(a.length - i, b.length - i);

  const m = a.length - dau - duoi, n = b.length - dau - duoi;
  if (m > 0 && n > 0 && m * n <= 16_000_000) { // quá cỡ đó thì thà mất vết còn hơn treo trang
    const L = new Uint32Array((m + 1) * (n + 1));
    const o = (i: number, j: number) => i * (n + 1) + j;
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        L[o(i, j)] = a[dau + i].chu === b[dau + j].chu
          ? L[o(i + 1, j + 1)] + 1
          : Math.max(L[o(i + 1, j)], L[o(i, j + 1)]);
      }
    }
    for (let i = 0, j = 0; i < m && j < n;) {
      if (a[dau + i].chu === b[dau + j].chu) { noi.set(dau + i, dau + j); i++; j++; }
      else if (L[o(i + 1, j)] >= L[o(i, j + 1)]) i++;
      else j++;
    }
  }

  const ra: VetSua[] = [];
  for (const v of vet) {
    const i = a.findIndex(c => c.dau <= v.batDau && v.batDau < c.dau + c.chu.length);
    const j = noi.get(i);
    if (i < 0 || j === undefined) continue;
    const batDau = b[j].dau + (v.batDau - a[i].dau);
    const ketThuc = batDau + v.moi.length;
    if (moi.slice(batDau, ketThuc) === v.moi) ra.push({ ...v, batDau, ketThuc });
  }
  return ra;
}

/** Một vết, tính theo vị trí bên trong một đoạn của bố cục */
export interface VetTrongDoan { batDau: number; ketThuc: number; vet: VetSua }

/**
 * Bố cục công văn cắt toàn văn thành nhiều đoạn (hai cột, nơi nhận, khối ký...) và có
 * nắn lại vài nhãn cố định, nên vị trí trong đoạn không phải vị trí trong toàn văn.
 *
 * Một đoạn cũng không chắc nằm LIỀN trong toàn văn: chữ cột bên kia có thể chen vào
 * giữa. Vì vậy tìm dãy cụm chữ giống nhau dài nhất chưa đoạn nào chiếm, đặt nó xuống,
 * rồi dò tiếp phần còn lại hai bên. Mẩu thừa dưới 3 cụm thì bỏ — quá ngắn, đặt đâu
 * cũng "khớp", thà thiếu một chữ xanh còn hơn bôi nhầm chữ khác.
 */
export function vetTheoDoan(text: string, vet: readonly VetSua[], doan: readonly string[]): Map<string, VetTrongDoan[]> {
  const ra = new Map<string, VetTrongDoan[]>();
  if (!vet.length) return ra;
  const t = tachCum(text);
  const tThap = t.map(c => c.chu.toLowerCase());
  const daDung = new Uint8Array(t.length);
  const viTri = new Map<string, number[]>();
  tThap.forEach((c, i) => { const ds = viTri.get(c); if (ds) ds.push(i); else viTri.set(c, [i]); });

  const dat = (chu: string, cum: Cum[], thap: string[], tu: number, den: number) => {
    if (den <= tu) return;
    let diem = 0, choDoan = 0, choText = 0, dai = 0;
    for (let k = tu; k < den; k++) {
      for (const i of viTri.get(thap[k]) ?? []) {
        if (daDung[i]) continue;
        if (k > tu && i > 0 && !daDung[i - 1] && thap[k - 1] === tThap[i - 1]) continue; // đã tính từ cụm trước
        let d = 0, x = 0;
        while (k + x < den && i + x < t.length && !daDung[i + x]) {
          if (thap[k + x] === tThap[i + x]) d++;
          // Lẫn đúng một cụm khác (nhãn bố cục đã nắn lại) mà cụm sau vẫn khớp thì đi tiếp
          else if (!(k + x + 1 < den && i + x + 1 < t.length && !daDung[i + x + 1] && thap[k + x + 1] === tThap[i + x + 1])) break;
          else d -= 2; // nối qua chỗ lệch phải đáng giá, kẻo dính vào chữ của cột bên
          x++;
        }
        if (d > diem) { diem = d; choDoan = k; choText = i; dai = x; }
      }
    }
    if (diem < Math.min(3, cum.length)) return;
    daDung.fill(1, choText, choText + dai);
    for (let x = 0; x < dai; x++) {
      const goc = t[choText + x];
      if (thap[choDoan + x] !== tThap[choText + x]) continue;
      for (const v of vet) {
        if (v.batDau < goc.dau || v.batDau >= goc.dau + goc.chu.length) continue;
        const batDau = cum[choDoan + x].dau + (v.batDau - goc.dau);
        const cua = ra.get(chu) ?? [];
        cua.push({ batDau, ketThuc: Math.min(batDau + v.moi.length, chu.length), vet: v });
        ra.set(chu, cua);
      }
    }
    dat(chu, cum, thap, tu, choDoan);
    dat(chu, cum, thap, choDoan + dai, den);
  };
  // Đoạn dài đặt trước: nó khó nhầm chỗ, và chiếm chỗ trước để đoạn ngắn khỏi lạc vào
  const ds = doan.map(chu => ({ chu, cum: tachCum(chu) })).sort((x, y) => y.cum.length - x.cum.length);
  for (const { chu, cum } of ds) dat(chu, cum, cum.map(c => c.chu.toLowerCase()), 0, cum.length);
  for (const cua of ra.values()) cua.sort((x, y) => x.batDau - y.batDau);
  return ra;
}
