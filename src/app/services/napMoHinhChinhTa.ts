// Nạp mô hình chính tả (~0,7 MB) đúng lúc người dùng mở màn soát — không ai phải tải
// nó ở lần mở trang đầu. Nạp một lần, các lần sau dùng lại.
import { MoHinhChinhTa, type MoHinhChinhTaTho } from "./moHinhChinhTa";

let dangNap: Promise<MoHinhChinhTa> | null = null;

export function napMoHinhChinhTa(): Promise<MoHinhChinhTa> {
  dangNap ??= fetch(`${import.meta.env.BASE_URL}models/chinh-ta-vi.json`)
    .then(r => {
      if (!r.ok) throw new Error(`Không tải được mô hình chính tả (HTTP ${r.status})`);
      return r.json() as Promise<MoHinhChinhTaTho>;
    })
    .then(tho => new MoHinhChinhTa(tho))
    .catch(e => { dangNap = null; throw e; }); // lỗi mạng thì lần sau thử lại
  return dangNap;
}
