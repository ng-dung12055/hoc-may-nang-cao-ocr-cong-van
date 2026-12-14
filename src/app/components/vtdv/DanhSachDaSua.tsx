// Danh sách những chỗ đã sửa trên toàn văn OCR: chữ cũ → chữ mới, nằm trong câu nào,
// máy hay người sửa. "Xem" cuộn tới đúng chữ đó, "Hoàn tác" trả lại chữ OCR đọc ra.
import type { VetSua } from "../../utils/vetSuaChu";

/** Vài chữ hai bên để nhận ra chỗ sửa mà không phải cuộn đi tìm */
function quanh(text: string, v: VetSua): [string, string] {
  const truoc = text.slice(Math.max(0, v.batDau - 60), v.batDau).split("\n").pop() ?? "";
  const sau = text.slice(v.ketThuc, v.ketThuc + 60).split("\n")[0];
  return [truoc.split(/(?<=\s)/).slice(-4).join(""), sau.split(/(?=\s)/).slice(0, 5).join("")];
}

export default function DanhSachDaSua({ text, vet, onHoanTac, moSan }: Readonly<{
  text: string;
  vet: readonly VetSua[];
  onHoanTac: (vet: readonly VetSua[]) => void;
  moSan?: boolean;
}>) {
  if (!vet.length) return null;
  const soMay = vet.filter(v => v.nguon === "may").length;
  const xem = (v: VetSua) => {
    const o = document.querySelector<HTMLElement>(`[data-sua="${v.batDau}"]`);
    o?.scrollIntoView({ block: "center", behavior: "smooth" });
    o?.animate([{ outline: "3px solid #2563eb" }, { outline: "3px solid transparent" }], { duration: 1800 });
  };
  return (
    <details open={moSan} className="mb-4 rounded-xl border border-green-200 bg-white text-xs">
      <summary className="cursor-pointer px-3 py-2 font-semibold text-gray-800">
        Những chỗ đã sửa ({vet.length})
        <span className="ml-1 font-normal text-gray-500">— máy {soMay}, bạn {vet.length - soMay}</span>
      </summary>
      <ul className="max-h-56 divide-y divide-gray-100 overflow-auto border-t border-gray-100">
        {vet.map(v => {
          const [truoc, sau] = quanh(text, v);
          return (
            <li key={v.batDau} className="flex items-center gap-2 px-3 py-1.5">
              <span className={`w-9 shrink-0 rounded-full py-0.5 text-center font-semibold ${
                v.nguon === "may" ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-700"}`}>
                {v.nguon === "may" ? "Máy" : "Bạn"}
              </span>
              <span className="min-w-0 flex-1 font-['Times_New_Roman',serif] text-sm text-gray-600">
                {truoc}
                <del className="text-red-700">{v.cu}</del>
                {" → "}
                <strong className="text-green-800">{v.moi}</strong>
                {sau}
              </span>
              <button type="button" onClick={() => xem(v)}
                className="shrink-0 rounded-lg border border-gray-300 px-2 py-1 text-xs text-gray-700 hover:bg-gray-50">Xem</button>
              <button type="button" onClick={() => onHoanTac([v])}
                className="shrink-0 rounded-lg border border-gray-300 px-2 py-1 text-xs text-gray-700 hover:bg-gray-50">Hoàn tác</button>
            </li>
          );
        })}
      </ul>
      {vet.length > 1 && (
        <div className="border-t border-gray-100 px-3 py-2 text-right">
          <button type="button" onClick={() => onHoanTac(vet)}
            className="rounded-lg border border-gray-300 px-2 py-1 text-xs text-gray-700 hover:bg-gray-50">Hoàn tác tất cả</button>
        </div>
      )}
    </details>
  );
}
