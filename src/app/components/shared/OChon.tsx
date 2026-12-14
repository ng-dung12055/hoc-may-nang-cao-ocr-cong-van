// Ô chọn tự dựng — thay <select> để tạo dáng được CẢ DANH SÁCH KHI BUNG RA.
//
// VÌ SAO PHẢI TỰ DỰNG: với <select> gốc, trình duyệt chỉ cho tạo dáng phần ô khi
// đóng. Danh sách bung ra do hệ điều hành vẽ — góc vuông, dòng bôi xanh hệ thống,
// phông chữ hệ thống — và CSS không với tới. Muốn nó khớp với phần còn lại của giao
// diện thì không có đường nào khác ngoài tự dựng.
//
// CÁI GIÁ, và vì sao tệp này dài hơn vẻ ngoài của nó: <select> gốc miễn phí cho ta
// bàn phím, trình đọc màn hình, và bộ chọn quen tay trên điện thoại. Tự dựng là mất
// sạch, phải làm lại từng thứ. Bỏ qua phần đó thì được một ô chọn đẹp mà người dùng
// bàn phím không thao tác nổi — đánh đổi sai, vì đây là hệ thống cơ quan nhà nước.
//
// Làm lại đủ:
//   - Mũi tên lên/xuống, Home/End di chuyển; Enter/Space chọn; Esc đóng
//   - Gõ chữ để nhảy tới mục bắt đầu bằng chữ đó (như <select> gốc)
//   - Vai trò ARIA combobox/listbox/option để trình đọc màn hình hiểu
//   - Bấm ra ngoài thì đóng, và trả tiêu điểm về đúng nút
//
// DÙNG position: fixed CHỨ KHÔNG absolute: nhiều ô nằm trong thẻ có overflow-hidden
// hoặc trong hộp thoại, dùng absolute là danh sách bị cắt cụt. Toạ độ tính từ vị trí
// thật của nút, và đóng lại khi trang cuộn để không trôi lệch khỏi nút.
import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

type Muc = { value: string; nhan: string; disabled: boolean };

export type OChonProps = Readonly<{
  value?: string | number;
  onChange?: (e: { target: { value: string } }) => void;
  children?: ReactNode;
  className?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  required?: boolean;
  title?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}>;

/** Đọc các <option> con thành danh sách phẳng. */
function docCacMuc(children: ReactNode): Muc[] {
  const ra: Muc[] = [];
  for (const con of Children.toArray(children)) {
    if (!isValidElement(con)) continue;
    const p = con.props as { value?: unknown; children?: ReactNode; disabled?: boolean };
    const nhan = typeof p.children === "string" || typeof p.children === "number"
      ? String(p.children)
      : Children.toArray(p.children).filter(c => typeof c === "string" || typeof c === "number").join("");
    // value không khai thì <select> gốc lấy chính nhãn làm giá trị — giữ đúng nếp đó,
    // nếu không thì mấy chỗ viết <option>Thường</option> sẽ im lặng gửi lên chuỗi rỗng.
    ra.push({
      value: p.value === undefined ? nhan : String(p.value),
      nhan,
      disabled: p.disabled === true,
    });
  }
  return ra;
}

export default function OChon({
  value,
  onChange,
  children,
  className = "",
  disabled = false,
  id,
  name,
  required,
  title,
  ...aria
}: OChonProps) {
  const cacMuc = useMemo(() => docCacMuc(children), [children]);
  const giaTri = value === undefined || value === null ? "" : String(value);
  const dangChon = cacMuc.find(m => m.value === giaTri);

  const [mo, datMo] = useState(false);
  const [toSang, datToSang] = useState(0);
  const [oViTri, datViTri] = useState<
    { top: number; left: number; width: number; lenTren: boolean; boGoc: number } | null
  >(null);
  const nutRef = useRef<HTMLButtonElement>(null);
  const bangRef = useRef<HTMLDivElement>(null);
  const goTimRef = useRef<{ chu: string; luc: number }>({ chu: "", luc: 0 });
  const maBang = useId();

  const dong = useCallback((traTieuDiem = true) => {
    datMo(false);
    if (traTieuDiem) nutRef.current?.focus();
  }, []);

  const chon = useCallback((m: Muc) => {
    if (m.disabled) return;
    onChange?.({ target: { value: m.value } });
    dong();
  }, [onChange, dong]);

  // Tính chỗ đặt bảng: ưu tiên bung xuống, không đủ chỗ thì lật lên trên. Bung xuống
  // mù quáng thì ở cuối trang danh sách chạy ra ngoài khung nhìn và không ai với tới.
  const tinhViTri = useCallback(() => {
    const n = nutRef.current;
    if (!n) return;
    const r = n.getBoundingClientRect();
    const caoUocLuong = Math.min(cacMuc.length * 42 + 10, 320);
    const conLaiDuoi = window.innerHeight - r.bottom;
    const lenTren = conLaiDuoi < caoUocLuong + 12 && r.top > conLaiDuoi;
    // ĐỘ BO ĐỌC TỪ CHÍNH Ô, không ghim một con số.
    //
    // Mỗi chỗ gọi lại đặt độ bo riêng — ngay trong một màn hình đã có cả rounded-lg
    // lẫn rounded-xl. Ghim cứng một mức thì chỗ khớp chỗ lệch, mà lệch thì nhìn ra
    // ngay: bảng và ô rõ ràng là một cặp nên mắt so sánh chúng với nhau lập tức.
    const boGoc = parseFloat(getComputedStyle(n).borderTopLeftRadius) || 12;
    datViTri({
      top: lenTren ? r.top - 6 : r.bottom + 6,
      left: r.left,
      width: r.width,
      lenTren,
      boGoc,
    });
  }, [cacMuc.length]);

  useLayoutEffect(() => {
    if (mo) tinhViTri();
  }, [mo, tinhViTri]);

  // Mở ra thì đưa vệt sáng về đúng mục đang chọn, để mũi tên đi tiếp từ đó chứ không
  // nhảy về đầu danh sách.
  useEffect(() => {
    if (!mo) return;
    const i = cacMuc.findIndex(m => m.value === giaTri);
    datToSang(i >= 0 ? i : 0);
  }, [mo, cacMuc, giaTri]);

  // Cuộn trang thì đóng: bảng dùng toạ độ cố định nên cuộn sẽ làm nó trôi khỏi nút.
  useEffect(() => {
    if (!mo) return;
    // Chỉ đóng khi cuộn TRANG. Sự kiện scroll bắt ở pha capture nên cuộn NGAY
    // TRONG bảng chọn cũng lọt vào đây: danh sách dài (người nhận đích danh là cả
    // danh bạ) vừa lăn chuột đã đóng, chọn mãi không được (List bug P2 #29). Đi
    // bằng bàn phím cũng vậy — scrollIntoView bắn scroll trên chính bảng.
    const dongNgay = (e?: Event) => {
      if (e && bangRef.current?.contains(e.target as Node)) return;
      datMo(false);
    };
    const ngoai = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!nutRef.current?.contains(t) && !bangRef.current?.contains(t)) datMo(false);
    };
    window.addEventListener("scroll", dongNgay, true);
    window.addEventListener("resize", dongNgay);
    document.addEventListener("mousedown", ngoai);
    return () => {
      window.removeEventListener("scroll", dongNgay, true);
      window.removeEventListener("resize", dongNgay);
      document.removeEventListener("mousedown", ngoai);
    };
  }, [mo]);

  // Kéo vệt sáng vào tầm nhìn khi đi bằng bàn phím.
  useEffect(() => {
    if (!mo) return;
    bangRef.current?.querySelector<HTMLElement>(`[data-i="${toSang}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [mo, toSang]);

  const diToi = (buoc: number) => {
    datToSang(cu => {
      let i = cu;
      for (let n = 0; n < cacMuc.length; n++) {
        i = (i + buoc + cacMuc.length) % cacMuc.length;
        if (!cacMuc[i].disabled) return i;
      }
      return cu;
    });
  };

  const banPhim = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!mo) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        datMo(true);
      }
      return;
    }
    switch (e.key) {
      case "Escape": e.preventDefault(); dong(); break;
      case "ArrowDown": e.preventDefault(); diToi(1); break;
      case "ArrowUp": e.preventDefault(); diToi(-1); break;
      case "Home": e.preventDefault(); datToSang(cacMuc.findIndex(m => !m.disabled)); break;
      case "End": {
        e.preventDefault();
        for (let i = cacMuc.length - 1; i >= 0; i--) if (!cacMuc[i].disabled) { datToSang(i); break; }
        break;
      }
      case "Enter":
      case " ": {
        e.preventDefault();
        const m = cacMuc[toSang];
        if (m) chon(m);
        break;
      }
      case "Tab": dong(false); break;
      default: {
        // Gõ chữ để nhảy tới mục — <select> gốc có, mất đi là người quen tay thấy hụt.
        if (e.key.length !== 1) return;
        const nay = Date.now();
        const g = goTimRef.current;
        g.chu = nay - g.luc > 800 ? e.key : g.chu + e.key;
        g.luc = nay;
        const tim = g.chu.toLowerCase();
        const i = cacMuc.findIndex(m => !m.disabled && m.nhan.toLowerCase().startsWith(tim));
        if (i >= 0) datToSang(i);
      }
    }
  };

  // ĐỆM CỦA BẢNG và ĐỘ BO CỦA TỪNG MỤC suy ra từ độ bo của ô.
  //
  // Quy tắc bo lồng nhau: mục bên trong phải bo bằng bảng TRỪ ĐI phần đệm. Bo bằng
  // nhau thì góc mục đâm ra ngoài đường cong của bảng; bo tuỳ tiện thì hai đường
  // cong không đồng tâm và nhìn lệch — đây đúng chỗ mắt bắt lỗi nhanh nhất, vì bảng
  // và ô luôn được nhìn cùng nhau.
  const dem = 4;
  const boBang = oViTri?.boGoc ?? 12;
  const boMuc = Math.max(4, boBang - dem);

  const bang = mo && oViTri ? createPortal(
    <div
      ref={bangRef}
      id={maBang}
      role="listbox"
      aria-labelledby={id}
      style={{
        position: "fixed",
        top: oViTri.lenTren ? undefined : oViTri.top,
        bottom: oViTri.lenTren ? window.innerHeight - oViTri.top : undefined,
        left: oViTri.left,
        // Rộng ÍT NHẤT bằng ô, và nở theo nhãn dài nhất tới sát mép phải màn hình.
        // Ghim đúng bề ngang ô thì ở cột hẹp mọi mục đều thành "Bản OC…", người dùng
        // phải chọn mò. Ô hẹp là chuyện của bố cục màn hình, bảng chọn không phải
        // chịu theo.
        width: "max-content",
        minWidth: oViTri.width,
        maxWidth: Math.max(oViTri.width, window.innerWidth - oViTri.left - 8),
        zIndex: 9999,
        borderRadius: boBang,
        padding: dem,
      }}
      className="max-h-[19rem] overflow-y-auto border border-gray-200 bg-white shadow-[0_10px_30px_-10px_rgba(15,23,42,.30),0_2px_8px_-3px_rgba(15,23,42,.12)] dark:border-slate-600 dark:bg-slate-800"
    >
      {cacMuc.map((m, i) => {
        const daChon = m.value === giaTri;
        return (
          <button
            key={`${m.value}-${m.nhan}`}
            type="button"
            data-i={i}
            role="option"
            aria-selected={daChon}
            disabled={m.disabled}
            onMouseEnter={() => !m.disabled && datToSang(i)}
            onClick={() => chon(m)}
            style={{ borderRadius: boMuc }}
            className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm leading-snug transition-colors duration-100
              ${m.disabled ? "cursor-not-allowed text-gray-300 dark:text-slate-600" : "cursor-pointer"}
              ${!m.disabled && i === toSang ? "bg-blue-50 text-blue-900 dark:bg-slate-700 dark:text-white" : "text-gray-700 dark:text-slate-200"}
              ${daChon ? "font-semibold" : ""}`}
          >
            <span className="flex-1 truncate">{m.nhan}</span>
            {/* Dấu tích chỉ chiếm chỗ khi cần: chừa sẵn một ô trống cho nó ở mọi dòng
                thì chữ của các dòng không thẳng hàng với chữ trong ô đang đóng. */}
            {daChon && <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-300" />}
          </button>
        );
      })}
    </div>,
    document.body,
  ) : null;

  return (
    <>
      <button
        ref={nutRef}
        id={id}
        type="button"
        disabled={disabled}
        title={title}
        role="combobox"
        aria-expanded={mo}
        aria-haspopup="listbox"
        aria-controls={mo ? maBang : undefined}
        aria-required={required}
        {...aria}
        onClick={() => !disabled && datMo(v => !v)}
        onKeyDown={banPhim}
        className={`${className} flex items-center justify-between gap-2 text-left ${
          disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
        }`}
      >
        <span className={`flex-1 truncate ${dangChon ? "" : "text-gray-400 dark:text-slate-500"}`}>
          {dangChon ? dangChon.nhan : (cacMuc[0]?.nhan ?? "")}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-gray-400 transition-transform dark:text-slate-400 ${mo ? "rotate-180" : ""}`}
        />
      </button>
      {/* Ô ẩn giữ đúng tên trường: vài chỗ đọc dữ liệu bằng FormData thay vì state, bỏ
          đi là những chỗ đó im lặng gửi lên thiếu trường. */}
      {name && <input type="hidden" name={name} value={giaTri} />}
      {bang}
    </>
  );
}
