// Soát chính tả chữ OCR, kiểu "OCR suspects" của Adobe Scan: chữ nào máy đọc sai
// thì khoanh đỏ ngay trên ẢNH trang và gạch đỏ trong TOÀN VĂN; bấm vào là thấy vì
// sao sai, gợi ý sửa, sửa một chạm.
//
// Đỏ  = chắc là sai (ký tự lạ, không ghép thành âm tiết, không có trong từ điển).
// Cam = nên soi lại (từ có thật nhưng ngữ cảnh chuộng từ khác; OCR không chắc chắn).
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, SpellCheck, X } from "lucide-react";
import { moTaiLieuPdf } from "../../services/ocrLazy";
import { napMoHinhChinhTa } from "../../services/napMoHinhChinhTa";
import { kiemTraVanBan, type LoiChinhTa } from "../../services/kiemTraChinhTa";
import { khungDoan } from "../../services/dongTrenAnh";
import { khungCss } from "../../services/vungTruongOcr";
import type { MoHinhChinhTa } from "../../services/moHinhChinhTa";
import type { DongTrenAnh } from "../../services/ocrTypes";
import { thayVaGhiVet, type VetSua } from "../../utils/vetSuaChu";
import { LOP_MAY_SUA, moTaVet } from "../documents/ChuSoat";
import DanhSachDaSua from "./DanhSachDaSua";

/** Dưới ngưỡng này (Tesseract, 0..100) thì khoanh cam dù chữ đúng chính tả */
const NGUONG_TIN_CAY_TU = 60;

const TEN_LOAI: Record<LoiChinhTa["loai"], string> = {
  ky_tu_la: "Ký tự sai",
  sai_am_tiet: "Sai chính tả",
  ngoai_tu_dien: "Không có trong từ điển",
  ngu_canh: "Nghi sai theo ngữ cảnh",
};

interface KhungAnh { bbox: [number, number, number, number]; tu: string; mucDo: "loi" | "nghi" | "may"; lyDo: string }

/** Ảnh trang đầu: tệp ảnh dùng thẳng, PDF dựng trang 1 bằng pdf.js */
function useAnhTrangDau(tep: File | null, can: boolean) {
  const [anh, setAnh] = useState("");
  const [loi, setLoi] = useState("");
  useEffect(() => {
    let huy = false;
    setAnh(""); setLoi("");
    if (!tep || !can) return;
    if (/^image\//.test(tep.type) || /\.(jpe?g|png)$/i.test(tep.name)) {
      const url = URL.createObjectURL(tep);
      setAnh(url);
      return () => { URL.revokeObjectURL(url); };
    }
    (async () => {
      try {
        const tl = await moTaiLieuPdf(tep);
        const canvas = await tl.dungAnhTrang(1); // pdf.js đếm trang từ 1
        if (!huy) setAnh(canvas.toDataURL("image/png"));
      } catch (e) {
        if (!huy) setLoi(e instanceof Error ? e.message : "Không dựng được ảnh trang");
      }
    })();
    return () => { huy = true; };
  }, [tep, can]);
  return { anh, loi };
}

export default function SoatChinhTaOcr({ text, vet, onSua, onHoanTac, tep, dong, boQua, onBoQua, chuDau }: Readonly<{
  text: string;
  /** Những chỗ đã sửa, vị trí tính theo `text` */
  vet: readonly VetSua[];
  onSua: (chuMoi: string, vet: VetSua[]) => void;
  onHoanTac: (vet: readonly VetSua[]) => void;
  tep: File | null;
  /** Dòng chữ kèm toạ độ trên trang đầu; rỗng thì chỉ soát trên toàn văn */
  dong: DongTrenAnh[];
  /** Chữ đã bỏ qua — nơi gọi giữ, để tab Toàn văn cũng thôi tô những chữ này */
  boQua: ReadonlySet<string>;
  onBoQua: (tu: string) => void;
  /** Mở sẵn ở chữ này (bấm từ tab Toàn văn sang) */
  chuDau?: string;
}>) {
  const [mh, setMh] = useState<MoHinhChinhTa | null>(null);
  const [loiNap, setLoiNap] = useState("");
  const [hienNghi, setHienNghi] = useState(true);
  const [viTri, setViTri] = useState<number | null>(null);
  const [chuSuaTay, setSuaTay] = useState("");
  const vungChu = useRef<HTMLDivElement>(null);
  const { anh, loi: loiAnh } = useAnhTrangDau(tep, dong.length > 0);

  useEffect(() => {
    napMoHinhChinhTa().then(setMh, e => setLoiNap(e instanceof Error ? e.message : String(e)));
  }, []);

  const tatCa = useMemo(() => (mh ? kiemTraVanBan(text, mh, { boQua }) : []), [text, mh, boQua]);
  const ds = useMemo(() => (hienNghi ? tatCa : tatCa.filter(l => l.mucDo === "loi")), [tatCa, hienNghi]);
  const soDo = tatCa.filter(l => l.mucDo === "loi").length;
  const chon = viTri === null ? null : ds.find(l => l.batDau >= viTri) ?? null;

  // Khung trên ảnh: soát lại từng dòng (đúng chữ máy đọc ở chỗ đó), nhưng chỉ giữ
  // khung nào chữ của nó CÒN là lỗi trong toàn văn — sửa xong thì khung đỏ tự tắt.
  const khung = useMemo<KhungAnh[]>(() => {
    if (!mh || !dong.length) return [];
    const conLoi = new Set(ds.map(l => l.tu.toLowerCase()));
    const ra: KhungAnh[] = [];
    // Chữ trên ảnh là chữ OCR gốc, nên dò vết máy sửa theo chữ CŨ
    const mayDaSua = new Map(vet.filter(v => v.nguon === "may").map(v => [v.cu.toLowerCase(), v]));
    for (const d of dong) {
      const loiDong = kiemTraVanBan(d.text, mh, { boQua });
      for (const l of loiDong) {
        const v = mayDaSua.get(l.tu.toLowerCase());
        if (v && !conLoi.has(l.tu.toLowerCase())) {
          ra.push({ bbox: khungDoan(d, l.batDau, l.ketThuc), tu: l.tu, mucDo: "may", lyDo: moTaVet(v) });
          continue;
        }
        if (!conLoi.has(l.tu.toLowerCase())) continue;
        ra.push({ bbox: khungDoan(d, l.batDau, l.ketThuc), tu: l.tu, mucDo: l.mucDo, lyDo: l.lyDo });
      }
      if (!hienNghi) continue;
      for (const t of d.tu ?? []) {
        const chu = d.text.slice(t.batDau, t.ketThuc);
        if (t.conf === null || t.conf >= NGUONG_TIN_CAY_TU || loiDong.some(l => l.batDau < t.ketThuc && t.batDau < l.ketThuc)) continue;
        if (boQua.has(chu.toLowerCase())) continue;
        ra.push({ bbox: t.bbox, tu: chu, mucDo: "nghi", lyDo: `OCR không chắc chắn (độ tin cậy ${Math.round(t.conf)}%)` });
      }
    }
    return ra;
  }, [mh, dong, ds, boQua, hienNghi, vet]);

  useEffect(() => {
    setSuaTay(chon ? (chon.goiY[0] ?? chon.tu) : "");
    if (chon) vungChu.current?.querySelector(`[data-vt="${chon.batDau}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [chon?.batDau, chon?.tu]); // eslint-disable-line react-hooks/exhaustive-deps

  const sua = (l: LoiChinhTa, chuMoi: string) => {
    if (!chuMoi || chuMoi === l.tu) return;
    const kq = thayVaGhiVet(text, vet, [{ batDau: l.batDau, ketThuc: l.ketThuc, moi: chuMoi }], "nguoi");
    onSua(kq.text, kq.vet);
    setViTri(l.batDau + chuMoi.length);
  };
  const boQuaTu = (l: LoiChinhTa) => {
    onBoQua(l.tu.toLowerCase());
    setViTri(l.ketThuc);
  };
  const suaNhanh = () => {
    const kq = thayVaGhiVet(text, vet, tatCa
      .filter(l => l.mucDo === "loi" && l.goiY[0])
      .map(l => ({ batDau: l.batDau, ketThuc: l.ketThuc, moi: l.goiY[0] })), "may");
    if (kq.text !== text) onSua(kq.text, kq.vet);
  };
  const diChuyen = (buoc: 1 | -1) => {
    if (!ds.length) return;
    const i = chon ? ds.indexOf(chon) : -1;
    const k = i < 0 ? (buoc > 0 ? 0 : ds.length - 1) : (i + buoc + ds.length) % ds.length;
    setViTri(ds[k].batDau);
  };
  const chonTheoChu = (tu: string) => {
    const l = ds.find(x => x.tu.toLowerCase() === tu.toLowerCase() && (!chon || x.batDau > chon.batDau))
      ?? ds.find(x => x.tu.toLowerCase() === tu.toLowerCase());
    if (l) setViTri(l.batDau);
  };

  // Từ tab Toàn văn sang: mở ngay chữ vừa bấm, một lần duy nhất khi mô hình nạp xong
  useEffect(() => { if (mh && chuDau) chonTheoChu(chuDau); }, [mh]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!text) {
    return <p className="text-sm italic text-gray-500">Chưa có văn bản OCR để soát.</p>;
  }

  // Cắt toàn văn thành đoạn thường / đoạn lỗi để tô màu
  // Chữ đã sửa đứng trước chữ lỗi: máy sửa rồi thì luôn hiện xanh, dù mô hình còn ngờ
  const cham = (a: { batDau: number; ketThuc: number }, b: { batDau: number; ketThuc: number }) =>
    a.batDau < b.ketThuc && b.batDau < a.ketThuc;
  const oMau: { batDau: number; ketThuc: number; l?: LoiChinhTa; v?: VetSua }[] = [
    ...vet.map(v => ({ batDau: v.batDau, ketThuc: v.ketThuc, v, l: ds.find(l => cham(l, v)) })),
    ...ds.filter(l => !vet.some(v => cham(l, v))).map(l => ({ batDau: l.batDau, ketThuc: l.ketThuc, l })),
  ].sort((a, b) => a.batDau - b.batDau);
  const doan: { chu: string; l?: LoiChinhTa; v?: VetSua }[] = [];
  let con = 0;
  for (const o of oMau) {
    if (o.batDau < con) continue; // hai lỗi chồng nhau thì giữ cái đầu
    if (o.batDau > con) doan.push({ chu: text.slice(con, o.batDau) });
    doan.push({ chu: text.slice(o.batDau, o.ketThuc), l: o.l, v: o.v });
    con = o.ketThuc;
  }
  doan.push({ chu: text.slice(con) });

  const soMaySua = vet.filter(v => v.nguon === "may").length;
  const soNhanhDuoc = tatCa.filter(l => l.mucDo === "loi" && l.goiY[0]).length;

  return (
    <div className="mx-auto w-full max-w-[860px] space-y-3">
      {/* Thanh điều khiển — dính trên cùng khi cuộn */}
      <div className="sticky top-0 z-20 rounded-xl border border-gray-200 bg-white/95 p-3 shadow-sm backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <SpellCheck className="h-4 w-4 text-gray-600" />
          <span className="text-sm font-semibold text-gray-800">Soát chính tả OCR</span>
          {mh && (
            <>
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">{soDo} lỗi</span>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">{tatCa.length - soDo} nghi ngờ</span>
              {soMaySua > 0 && <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">{soMaySua} máy đã sửa</span>}
            </>
          )}
          <label className="ml-1 flex items-center gap-1 text-xs text-gray-600">
            <input type="checkbox" checked={hienNghi} onChange={e => setHienNghi(e.target.checked)} />
            Hiện nghi ngờ
          </label>
          <div className="ml-auto flex items-center gap-1">
            <button type="button" onClick={() => diChuyen(-1)} disabled={!ds.length} title="Lỗi trước"
              className="rounded-lg border border-gray-300 p-1.5 text-gray-700 hover:bg-gray-50 disabled:opacity-40">
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => diChuyen(1)} disabled={!ds.length} title="Lỗi sau"
              className="rounded-lg border border-gray-300 p-1.5 text-gray-700 hover:bg-gray-50 disabled:opacity-40">
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            {soNhanhDuoc > 0 && (
              <button type="button" onClick={suaNhanh}
                title="Thay mọi chữ tô đỏ bằng gợi ý đầu tiên. Chữ tô cam giữ nguyên."
                className="ml-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700">
                Sửa nhanh {soNhanhDuoc} lỗi đỏ
              </button>
            )}
          </div>
        </div>

        {!mh && !loiNap && <p className="mt-2 text-xs text-gray-500">Đang nạp mô hình chính tả…</p>}
        {loiNap && <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-800">{loiNap}</p>}
        {mh && !tatCa.length && (
          <p className="mt-2 flex items-center gap-1 text-xs text-green-700">
            <Check className="h-3.5 w-3.5" /> Không phát hiện chữ nào nghi sai.
          </p>
        )}

        {chon && (
          <div className={`mt-3 rounded-lg border p-3 ${chon.mucDo === "loi" ? "border-red-200 bg-red-50/60" : "border-amber-200 bg-amber-50/60"}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {TEN_LOAI[chon.loai]} · {ds.indexOf(chon) + 1}/{ds.length}
                </p>
                <p className="mt-0.5 font-['Times_New_Roman',serif] text-lg">
                  <span className={chon.mucDo === "loi" ? "text-red-700 line-through decoration-red-400" : "text-amber-800"}>{chon.tu}</span>
                </p>
                <p className="text-xs text-gray-600">{chon.lyDo}</p>
              </div>
              <button type="button" onClick={() => setViTri(null)} title="Đóng" className="rounded p-1 text-gray-500 hover:bg-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {chon.goiY.map(g => (
                <button key={g} type="button" onClick={() => sua(chon, g)}
                  className="rounded-lg border border-green-300 bg-white px-2.5 py-1 font-['Times_New_Roman',serif] text-sm font-medium text-green-800 hover:bg-green-50">
                  {g}
                </button>
              ))}
              <form className="flex items-center gap-1" onSubmit={e => { e.preventDefault(); sua(chon, chuSuaTay.trim()); }}>
                <input value={chuSuaTay} onChange={e => setSuaTay(e.target.value)} aria-label="Sửa tay"
                  className="w-32 rounded-lg border border-gray-300 bg-white px-2 py-1 font-['Times_New_Roman',serif] text-sm outline-none focus:border-blue-500" />
                <button type="submit" className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700">Sửa</button>
              </form>
              <button type="button" onClick={() => boQuaTu(chon)}
                className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50">
                Bỏ qua chữ này
              </button>
            </div>
          </div>
        )}
      </div>

      <DanhSachDaSua text={text} vet={vet} onHoanTac={onHoanTac} moSan />

      {/* Ảnh trang đầu với chữ sai được khoanh */}
      {dong.length > 0 && (
        <div className="rounded-xl border border-gray-200 bg-white p-3">
          <p className="mb-2 text-xs font-semibold text-gray-700">
            Trên ảnh trang 1 <span className="font-normal text-gray-500">— bấm vào ô đỏ để xem chữ đó trong toàn văn; ô xanh là chữ máy đã sửa</span>
          </p>
          {loiAnh && <p className="rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-800">{loiAnh}</p>}
          {!anh && !loiAnh && <p className="text-xs text-gray-500">Đang dựng ảnh trang…</p>}
          {anh && (
            // Thẻ ngoài cuộn, thẻ trong định vị cao đúng bằng ảnh — xem DoiChieuVungOcr
            <div className="max-h-[560px] overflow-auto rounded-lg border border-gray-200">
              <div className="relative">
                <img src={anh} alt="Trang 1 của tài liệu" className="block w-full" />
                {khung.map((k, i) => {
                  const dangChon = chon && chon.tu.toLowerCase() === k.tu.toLowerCase();
                  return (
                    <button key={i} type="button" title={`${k.tu} — ${k.lyDo}`} onClick={() => { if (k.mucDo !== "may") chonTheoChu(k.tu); }}
                      style={khungCss([k.bbox[0] - 0.003, k.bbox[1] - 0.003, k.bbox[2] + 0.003, k.bbox[3] + 0.003])}
                      className={`absolute rounded-sm border-2 transition-colors ${
                        k.mucDo === "may" ? "border-green-600 bg-green-500/15 hover:bg-green-500/30"
                          : k.mucDo === "loi" ? "border-red-500 bg-red-500/15 hover:bg-red-500/30" : "border-amber-400 bg-amber-300/15 hover:bg-amber-300/30"
                      } ${dangChon ? "ring-4 ring-blue-400/70" : ""}`} />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Toàn văn với chữ sai được gạch */}
      <div ref={vungChu} className="rounded-xl border border-gray-200 bg-white p-5 sm:p-8">
        <p className="mb-3 border-b border-gray-200 pb-2 text-xs text-gray-500">
          Bấm vào chữ gạch đỏ/cam để xem gợi ý. Chữ nền xanh là máy đã sửa. Bản OCR thô vẫn được giữ để hậu kiểm.
        </p>
        <div className="whitespace-pre-wrap font-['Times_New_Roman',serif] text-[15px] leading-8 text-gray-900">
          {doan.map((d, i) => d.v && (d.v.nguon === "may" || !d.l) ? (
            <span key={i} data-vt={d.l?.batDau} data-sua={d.v.batDau} title={moTaVet(d.v)}
              onClick={() => { if (d.l) setViTri(d.l.batDau); }}
              className={`${d.v.nguon === "may" ? LOP_MAY_SUA : ""} ${d.l ? "cursor-pointer" : ""} ${
                d.l && chon?.batDau === d.l.batDau ? "ring-2 ring-blue-500" : ""}`}>
              {d.chu}
            </span>
          ) : d.l ? (
            <span key={i} data-vt={d.l.batDau} data-sua={d.v?.batDau} role="button" tabIndex={0} title={d.l.lyDo}
              onClick={() => setViTri(d.l!.batDau)}
              onKeyDown={e => { if (e.key === "Enter") setViTri(d.l!.batDau); }}
              className={`cursor-pointer rounded-sm px-px underline underline-offset-4 ${
                d.l.mucDo === "loi"
                  ? "bg-red-100 text-red-700 decoration-red-500 decoration-wavy"
                  : "bg-amber-50 decoration-amber-500 decoration-dotted"
              } ${chon?.batDau === d.l.batDau ? "ring-2 ring-blue-500" : ""}`}>
              {d.chu}
            </span>
          ) : <span key={i}>{d.chu}</span>)}
        </div>
      </div>
    </div>
  );
}
