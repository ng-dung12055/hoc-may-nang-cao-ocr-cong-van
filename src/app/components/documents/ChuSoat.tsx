// Một đoạn chữ OCR với các chữ nghi sai được tô màu tại chỗ — dùng trong bố cục toàn
// văn. Cùng hàm soát và cùng bảng màu với tab "Soát chính tả" (SoatChinhTaOcr.tsx):
// đỏ = sai, cam = nghi ngờ, xanh = máy đã sửa.
import { useMemo, type ReactNode } from "react";
import { kiemTraVanBan, type LoiChinhTa } from "../../services/kiemTraChinhTa";
import type { MoHinhChinhTa } from "../../services/moHinhChinhTa";
import type { VetSua, VetTrongDoan } from "../../utils/vetSuaChu";

export const LOP_MAY_SUA = "rounded-sm px-px bg-green-100 text-green-800 underline underline-offset-4 decoration-green-600";
export const moTaVet = (v: VetSua) => `${v.nguon === "may" ? "Máy đã sửa" : "Bạn đã sửa"}: ${v.cu} → ${v.moi}`;

export interface CauHinhSoat {
  mh: MoHinhChinhTa;
  /** Chữ (viết thường) văn thư đã bấm "Bỏ qua" */
  boQua?: ReadonlySet<string>;
  /** Bấm vào chữ tô màu — không có thì chữ chỉ được tô, không bấm được */
  onChon?: (tu: string) => void;
  /** Vết sửa của từng đoạn, khoá là chính nội dung đoạn (vetTheoDoan) */
  vet?: ReadonlyMap<string, VetTrongDoan[]>;
}

/** Các lỗi không chồng nhau, theo đúng thứ tự xuất hiện trong chuỗi */
export function loiDeTo(chu: string, soat: CauHinhSoat): LoiChinhTa[] {
  const ra: LoiChinhTa[] = [];
  for (const l of kiemTraVanBan(chu, soat.mh, { boQua: soat.boQua })) {
    if (!ra.length || l.batDau >= ra[ra.length - 1].ketThuc) ra.push(l);
  }
  return ra;
}

export default function ChuSoat({ chu, soat }: Readonly<{ chu: string; soat?: CauHinhSoat }>) {
  const { loi, vet } = useMemo(() => (soat
    ? { loi: loiDeTo(chu, soat), vet: soat.vet?.get(chu) ?? [] }
    : { loi: [], vet: [] }), [chu, soat]);
  if (!loi.length && !vet.length) return <>{chu}</>;

  // Chữ máy đã sửa luôn xanh, kể cả khi mô hình vẫn còn ngờ nó: câu hỏi của người soát
  // lúc này là "máy đã đụng vào đâu". Chữ người sửa không tô, chỉ gắn mốc để "Xem".
  const o: { dau: number; cuoi: number; l?: LoiChinhTa; v?: VetSua }[] = vet
    .map(x => ({ dau: x.batDau, cuoi: x.ketThuc, v: x.vet, l: loi.find(l => l.batDau < x.ketThuc && x.batDau < l.ketThuc) }));
  for (const l of loi) {
    if (!vet.some(x => l.batDau < x.ketThuc && x.batDau < l.ketThuc)) o.push({ dau: l.batDau, cuoi: l.ketThuc, l });
  }
  o.sort((a, b) => a.dau - b.dau);

  const manh: ReactNode[] = [];
  let con = 0;
  for (const { dau, cuoi, l, v } of o) {
    if (dau > con) manh.push(chu.slice(con, dau));
    const bam = l && soat?.onChon;
    const laMay = v?.nguon === "may";
    const mau = laMay ? LOP_MAY_SUA
      : l?.mucDo === "loi" ? "rounded-sm px-px underline underline-offset-4 bg-red-100 text-red-700 decoration-red-500 decoration-wavy"
      : l ? "rounded-sm px-px underline underline-offset-4 bg-amber-100 decoration-amber-500 decoration-dotted" : "";
    const ghiChu = [
      v && moTaVet(v),
      l && `${l.lyDo}${l.goiY.length ? ` · Gợi ý: ${l.goiY.join(", ")}` : ""}${bam ? " · Bấm để sửa" : ""}`,
    ].filter(Boolean).join(" · ");
    manh.push(
      <span
        key={dau}
        data-soat={laMay ? "may" : l?.mucDo}
        data-sua={v?.batDau}
        title={ghiChu}
        {...(bam && {
          role: "button",
          tabIndex: 0,
          onClick: () => bam(l.tu),
          onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter") bam(l.tu); },
        })}
        className={`${mau} ${bam ? "cursor-pointer" : ""}`}
      >
        {chu.slice(dau, cuoi)}
      </span>,
    );
    con = cuoi;
  }
  manh.push(chu.slice(con));
  return <>{manh}</>;
}
