// Client gọi API service (Express + PostgreSQL).
//
// Nguyên tắc: API là nguồn dữ liệu chính. Khi API chưa chạy (chưa `docker compose up -d api`),
// ứng dụng tự chuyển về localStorage để vẫn demo được — không chặn người dùng.

// `import.meta.env` chỉ có khi chạy qua Vite. Bộ kiểm thử đơn vị gói mã này rồi
// chạy bằng Node, ở đó nó là undefined — đọc thẳng là đổ với "Cannot read
// properties of undefined", và cả bộ unit hỏng vì một dòng chẳng liên quan gì
// tới thứ đang kiểm.
const API_URL: string = import.meta.env?.VITE_API_URL || "http://localhost:4000";
const TOKEN_KEY = "eoffice.api-token.v1";

/**
 * Máy chủ nói "phải đăng nhập lại" — và giao diện phải nghe ra đúng câu đó.
 *
 * Trước đây 401 đi chung một đường với mọi lỗi khác. Thẻ hết hạn sau 8 giờ, người
 * dùng bấm "Ghi sổ", và câu "Token không hợp lệ hoặc đã hết hạn" bị nhét vào dải đỏ
 * "Máy chủ không lưu thay đổi này" ở màn công văn. Họ đọc thành lỗi ghi sổ, bấm lại,
 * lại 401 — thẻ đã chết thì bấm bao nhiêu cũng thế. Bên kiểm thử ghi nhận thành
 * nhiều bug ở nhiều màn, trong khi chỉ có MỘT chuyện: phiên hết mà không ai nói.
 *
 * Nhận diện bằng MÃ máy chủ gửi kèm, không đoán theo câu chữ: /auth/login sai mật
 * khẩu cũng là 401 mà không phải hết phiên. Máy chủ bản cũ chưa gửi mã thì còn so
 * đúng hai câu cũ, để giao diện mới không hiểu nhầm máy chủ cũ.
 *
 * Dọn thẻ và PHÁT SỰ KIỆN ngay tại đây, không đợi nơi gọi: nhiều chỗ nuốt lỗi
 * (`syncQuietly`, các catch rỗng), mà hết phiên thì phải về màn đăng nhập bất kể ai
 * gọi. RoleContext lắng nghe sự kiện này.
 */
export const SU_KIEN_PHIEN_HET_HAN = "eoffice:phien-het-han";
export const THONG_BAO_PHIEN_HET_HAN = "Phiên làm việc đã hết hạn, vui lòng đăng nhập lại.";
const MA_LOI_PHIEN_HET_HAN = "PHIEN_HET_HAN";
const CAU_CU_PHIEN_HET_HAN = /^(Thiếu token xác thực|Token không hợp lệ hoặc đã hết hạn)$/;

/** Lỗi riêng để nơi hiển thị phân biệt "hết phiên" với "máy chủ từ chối thao tác". */
export class LoiPhienHetHan extends Error {
  constructor() {
    super(THONG_BAO_PHIEN_HET_HAN);
    this.name = "LoiPhienHetHan";
  }
}

/**
 * Đã báo hết phiên cho thẻ hiện tại chưa. Một màn hình thường bắn vài lời gọi cùng
 * lúc; cả loạt cùng 401 thì chỉ được phát MỘT sự kiện. Đặt lại khi có thẻ mới.
 */
let daBaoHetPhien = false;

function laPhanHoiHetPhien(status: number, body: { error?: unknown; maLoi?: unknown }): boolean {
  if (status !== 401) return false;
  if (body.maLoi === MA_LOI_PHIEN_HET_HAN) return true;
  return typeof body.error === "string" && CAU_CU_PHIEN_HET_HAN.test(body.error);
}

/**
 * Kết thúc phiên vì máy chủ không còn nhận thẻ.
 *
 * `theDaGui` là thẻ lời gọi vừa mang đi. Nếu nó không còn là thẻ hiện tại — người
 * dùng đã đăng nhập lại trong lúc lời gọi còn bay — thì 401 này là của phiên CŨ,
 * không được đá phiên mới ra.
 */
function ketThucPhienHetHan(theDaGui: string | null) {
  if (daBaoHetPhien || theDaGui !== getToken()) return;
  daBaoHetPhien = true;
  setToken(null);
  try {
    window.dispatchEvent(new Event(SU_KIEN_PHIEN_HET_HAN));
  } catch {
    // Không có window (chạy trong Node): không có ai để báo
  }
}

/**
 * Đọc lỗi từ phản hồi không ok rồi ném ra. Hết phiên thì dọn dẹp TRƯỚC khi ném.
 */
async function nemLoiPhanHoi(response: Response, theDaGui: string | null, macDinh: string): Promise<never> {
  const body = (await response.json().catch(() => ({ error: response.statusText }))) as {
    error?: unknown;
    maLoi?: unknown;
  };
  // CHỈ lời gọi có MANG THẺ mà bị 401 mới là hết phiên. Không mang thẻ mà 401 thì
  // đơn giản là chưa đăng nhập — hoặc vừa đăng xuất mà một lời gọi nền còn chạy —
  // và bày câu "phiên đã hết hạn" ở màn đăng nhập cho người chưa từng có phiên là
  // nói sai (List bug P2 #21). Lỗi vẫn ném ra với đúng câu của máy chủ.
  if (theDaGui && laPhanHoiHetPhien(response.status, body)) {
    ketThucPhienHetHan(theDaGui);
    throw new LoiPhienHetHan();
  }
  throw new Error(typeof body.error === "string" && body.error ? body.error : macDinh);
}

export interface ApiUser {
  /** true = mật khẩu hiện tại do quản trị viên đặt, phải đổi trước khi dùng tiếp */
  mustChangePassword?: boolean;
  id: string;
  username: string;
  role: string;
  name: string;
  email?: string;
  phone?: string;
  dept?: string;
}

let apiAvailable: boolean | null = null;

/**
 * Máy chủ có nối kênh gửi mã OTP (SMS/email) hay không — đọc từ `/health`.
 * Chưa nối thì luồng "Quên mật khẩu" không thể hoàn thành, nên giao diện phải nói
 * thẳng thay vì mở ba bước rồi kẹt ở ô nhập mã.
 */
let passwordResetOtpAvailable = false;

export function isPasswordResetOtpAvailable(): boolean {
  return passwordResetOtpAvailable;
}

/**
 * MỖI TRÌNH DUYỆT MỘT PHIÊN.
 *
 * Phiên (thẻ, vai trò, hồ sơ tài khoản) luôn nằm trong localStorage — kho mọi tab
 * dùng chung. Đăng nhập ở tab nào thì cả trình duyệt là phiên đó; đăng xuất ở tab
 * nào thì mọi tab cùng ra (RoleContext lắng nghe và đưa các tab khác theo).
 *
 * Bản trước cất phiên theo ô "Nhớ đăng nhập": không tick ⇒ sessionStorage, MỖI TAB
 * MỘT KHO; tick ⇒ localStorage, MỌI TAB CHUNG KHO. Hai kiểu sống chung trong một
 * trình duyệt: không tick thì ba tab đăng nhập được ba vai trò; tick thì tab đăng
 * nhập sau đè thẻ của tab trước, và tab trước — vẫn hiện Trưởng phòng — gửi lời gọi
 * bằng thẻ Lãnh đạo ("Vai trò ld không được ghi Ý kiến trưởng phòng").
 *
 * Ô "Nhớ đăng nhập" nay chỉ quyết định phiên có SỐNG QUA LẦN ĐÓNG TRÌNH DUYỆT hay
 * không. Không tick thì đặt kèm một cookie phiên (không hạn): trình duyệt tự xoá nó
 * khi đóng hẳn, và lần mở sau thấy thẻ còn mà cookie mất là biết phiên đã phải kết
 * thúc. Cookie chỉ là dấu hiệu, không chứa thẻ, không gửi tới API (khác nguồn).
 * Chrome bật "Tiếp tục từ nơi bạn đã dừng" thì giữ cả cookie phiên — khi đó phiên
 * không tick cũng sống qua lần mở lại, đúng như mọi trang dùng cookie phiên khác.
 */
const REMEMBER_KEY = "eoffice.remember-session.v1";
const COOKIE_PHIEN_TRINH_DUYET = "eoffice_phien_trinh_duyet";

function datDauPhienTrinhDuyet(con: boolean) {
  try {
    document.cookie = con
      ? `${COOKIE_PHIEN_TRINH_DUYET}=1; path=/; SameSite=Strict`
      : `${COOKIE_PHIEN_TRINH_DUYET}=; path=/; max-age=0; SameSite=Strict`;
  } catch {
    // Không có document (chạy trong Node)
  }
}

function coDauPhienTrinhDuyet(): boolean {
  try {
    return document.cookie.split(";").some(muc => muc.trim() === `${COOKIE_PHIEN_TRINH_DUYET}=1`);
  } catch {
    return true;
  }
}

/**
 * Phiên "không nhớ" mà trình duyệt đã đóng hẳn kể từ lúc đăng nhập — phải kết thúc.
 * RoleContext hỏi câu này trước khi dựng lại phiên.
 */
export function phienKhongNhoDaQuaLanDongTrinhDuyet(): boolean {
  return Boolean(getToken()) && !isRememberSession() && !coDauPhienTrinhDuyet();
}

export function isRememberSession(): boolean {
  try {
    return window.localStorage.getItem(REMEMBER_KEY) !== "false";
  } catch {
    return true;
  }
}

export function setRememberSession(remember: boolean) {
  try {
    window.localStorage.setItem(REMEMBER_KEY, remember ? "true" : "false");
  } catch {
    // Bỏ qua nếu storage không khả dụng
  }
}

/** Kho của phiên (thẻ, vai trò, hồ sơ tài khoản): kho chung của mọi tab. */
export function sessionStore(): Storage {
  return window.localStorage;
}

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  // Thẻ mới là một phiên mới: phiên đó hết hạn thì phải được báo, dù phiên trước
  // đã báo rồi.
  if (token) daBaoHetPhien = false;
  // Chính tab này đăng nhập (hoặc đăng xuất): tab nhận tài khoản mới làm của mình.
  taiKhoanCuaTab = danhTinhThe(token);
  datDauPhienTrinhDuyet(Boolean(token) && !isRememberSession());
  try {
    window.sessionStorage.removeItem(TOKEN_KEY);  // thẻ theo tab của bản cũ, nếu còn
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Bỏ qua nếu storage không khả dụng
  }
}

/**
 * Gom phiên theo tab của bản cũ về kho chung — chạy một lần lúc dựng lại phiên.
 *
 * Tab mở từ trước khi cập nhật có thể còn thẻ trong sessionStorage. Kho chung chưa
 * có phiên nào thì phiên của tab này trở thành phiên của trình duyệt; đã có rồi thì
 * phiên chung thắng. Cách nào thì bản theo tab cũng bị xoá — để lại là để lại đúng
 * cái kho riêng gây lệch.
 *
 * @param khoaKhac các khoá phiên khác cần đi cùng thẻ (vai trò, hồ sơ tài khoản)
 */
export function gomPhienVeKhoChung(khoaKhac: readonly string[]) {
  try {
    const rieng = window.sessionStorage;
    const chung = window.localStorage;
    const cacKhoa = [TOKEN_KEY, ...khoaKhac];
    if (rieng.getItem(TOKEN_KEY) && !chung.getItem(TOKEN_KEY)) {
      for (const khoa of cacKhoa) {
        const giaTri = rieng.getItem(khoa);
        if (giaTri !== null) chung.setItem(khoa, giaTri);
      }
      // Phiên cũ không tick "Nhớ": vẫn phải kết thúc khi đóng trình duyệt
      if (!isRememberSession()) datDauPhienTrinhDuyet(true);
    }
    for (const khoa of cacKhoa) rieng.removeItem(khoa);
  } catch {
    // Storage không khả dụng: không có gì để gom
  }
}

/**
 * Đọc phần payload của thẻ đang giữ. KHÔNG kiểm chữ ký — việc đó là của máy chủ.
 *
 * Ở đây chỉ cần biết thẻ đang tự nhận là gì, để khỏi bày ra một màn hình mâu thuẫn
 * với thứ máy chủ sắp trả lời. Hỏng thì trả null: đoán bừa chính là cách dựng lại
 * lỗi "màn hình một đằng máy chủ một nẻo" mà hệ thống vừa phải sửa.
 */
function docPayloadThe(): Record<string, unknown> | null {
  return docPayload(getToken());
}

function docPayload(token: string | null): Record<string, unknown> | null {
  if (!token) return null;
  try {
    const phan = token.split(".");
    if (phan.length !== 3) return null;
    const p = phan[1].replace(/-/g, "+").replace(/_/g, "/");
    const day = atob(p.padEnd(p.length + ((4 - (p.length % 4)) % 4), "="));
    const json = decodeURIComponent(
      Array.from(day, (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join(""),
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/**
 * Vai trò lấy từ thẻ — nguồn duy nhất, vì máy chủ cũng xét theo thẻ.
 *
 * Giữ vai trò ở một kho riêng rồi tin kho đó chính là lỗi đã gây ra cảnh màn hình
 * hiện "Văn thư đơn vị" trong khi máy chủ xét vai trò cv.
 */
export function vaiTroTuThe(): string | null {
  const role = docPayloadThe()?.role;
  return typeof role === "string" && role ? role : null;
}

/** Tài khoản có đang nợ việc đổi mật khẩu không — cũng đọc từ thẻ. */
export function phaiDoiMatKhau(): boolean {
  return docPayloadThe()?.mustChangePassword === true;
}

/** Chủ của một thẻ, dạng `sub|vai trò`. Thẻ không đọc được thì null. */
function danhTinhThe(token: string | null): string | null {
  const p = docPayload(token);
  const sub = p?.sub;
  if ((typeof sub !== "string" && typeof sub !== "number") || typeof p?.role !== "string") return null;
  return `${sub}|${p.role}`;
}

/**
 * TÀI KHOẢN CỦA TAB NÀY — tài khoản mà màn hình đang hiện.
 *
 * Mọi tab dùng chung một thẻ, nên đăng nhập ở tab khác là đổi thẻ của cả tab này.
 * Đo được trên hệ thống thật: tab A hiện Trưởng phòng, tab B đăng nhập Lãnh đạo;
 * tab A bấm "Duyệt & Trình lãnh đạo" thì lời gọi mang thẻ Lãnh đạo, máy chủ trả
 * "Vai trò ld không được ghi Ý kiến trưởng phòng". Lần đó máy chủ chặn được; một
 * thao tác cả hai vai trò cùng được làm thì sẽ lọt, và sổ ghi việc của người này
 * dưới tên người kia.
 *
 * RoleContext đưa tab theo phiên mới ngay khi kho đổi; đây là chốt chặn cho khoảng
 * hở trước lúc đó: thẻ trong kho không còn là của tài khoản tab đang hiện thì tab
 * KHÔNG gửi gì. Tab nhận tài khoản lúc dựng lại phiên (`ganTaiKhoanChoTab`) và mỗi
 * lần chính tab đăng nhập hay đăng xuất (`setToken`).
 */
let taiKhoanCuaTab: string | null = danhTinhThe(getToken());

/** Tab nhận phiên đang có trong kho làm của mình — gọi khi dựng lại phiên lúc tải trang. */
export function ganTaiKhoanChoTab() {
  taiKhoanCuaTab = danhTinhThe(getToken());
}

/** Người mà thẻ đang giữ nói mình là — để dựng hồ sơ khi kho tài khoản chưa khớp thẻ. */
export function nguoiTrongThe(): { id: string; username: string; name: string; dept: string } | null {
  const p = docPayloadThe();
  if (!p || (typeof p.sub !== "string" && typeof p.sub !== "number")) return null;
  const chuoi = (v: unknown) => (typeof v === "string" ? v : "");
  return { id: String(p.sub), username: chuoi(p.username), name: chuoi(p.name), dept: chuoi(p.dept) };
}

/** Thẻ trong trình duyệt đã sang tài khoản khác với tài khoản tab này đang hiện. */
export class LoiDoiTaiKhoan extends Error {
  constructor(daDangXuat: boolean) {
    super(
      daDangXuat
        ? "Phiên đăng nhập đã kết thúc ở một tab khác của trình duyệt. Thao tác này chưa được gửi đi."
        : "Một tài khoản khác vừa đăng nhập ở tab khác của trình duyệt. Thao tác này chưa được gửi đi, để không bị ghi dưới tên người khác.",
    );
    this.name = "LoiDoiTaiKhoan";
  }
}

/** Thẻ để gửi kèm lời gọi — nếu nó còn là của tài khoản tab này đang hiện. */
function theChoLoiGoi(): string | null {
  const token = getToken();
  if (taiKhoanCuaTab && danhTinhThe(token) !== taiKhoanCuaTab) throw new LoiDoiTaiKhoan(!danhTinhThe(token));
  return token;
}

/**
 * Tab này có đang lệch với phiên của trình duyệt không. Không lệch thì null; lệch
 * thì cho biết thẻ hiện thuộc về ai (`daDangXuat` khi trình duyệt không còn thẻ nào).
 */
export function taiKhoanLechVoiTab(): { daDangXuat: boolean; ten: string | null; vaiTro: string | null } | null {
  const token = getToken();
  if (!taiKhoanCuaTab || danhTinhThe(token) === taiKhoanCuaTab) return null;
  const p = docPayload(token);
  return {
    // Thẻ không đọc được cũng tính là hết phiên: tab không có tài khoản nào để theo
    daDangXuat: !danhTinhThe(token),
    ten: typeof p?.name === "string" ? p.name : null,
    vaiTro: typeof p?.role === "string" ? p.role : null,
  };
}

/**
 * Thẻ còn hạn không.
 *
 * Dùng để quyết định có đưa thẳng người dùng vào hệ thống hay bắt đăng nhập lại.
 * Thiếu phép kiểm này thì phiên đã hết hạn vẫn được đưa vào trong, rồi mọi lời gọi
 * đều 401 — người dùng thấy một hệ thống hỏng thay vì một màn đăng nhập.
 *
 * Trừ hao 30 giây: thẻ sắp hết hạn ngay trong lúc trang đang tải thì thà bắt đăng
 * nhập lại còn hơn để họ vào rồi bị đá ra giữa chừng.
 */
export function theConHan(): boolean {
  const exp = docPayloadThe()?.exp;
  if (typeof exp !== "number") return false;
  return exp * 1000 > Date.now() + 30_000;
}
/** API service có đang chạy không (kết quả được nhớ trong phiên) */
export async function checkApi(force = false): Promise<boolean> {
  if (apiAvailable !== null && !force) return apiAvailable;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const response = await fetch(`${API_URL}/health`, { signal: controller.signal });
    clearTimeout(timer);
    apiAvailable = response.ok;
    if (response.ok) {
      const body = await response.json().catch(() => ({}));
      passwordResetOtpAvailable = body?.passwordResetOtp === true;
    }
  } catch {
    apiAvailable = false;
  }
  return apiAvailable;
}

export function isApiKnownAvailable(): boolean {
  return apiAvailable === true;
}

/**
 * Trần JSON của API (express.json ở server.js) — 50 MB, để chừa phần dư.
 *
 * Body vượt trần thì máy chủ trả 413 — nhưng chỉ SAU KHI đã nhận trọn nó. Trên mạng
 * văn phòng, gửi 60 MB mất vài phút; nhiều lần còn hết giờ giữa chừng thành 408 hay
 * "request aborted", và người dùng chờ lâu chỉ để nhận một lỗi biết trước được.
 */
const BODY_JSON_TOI_DA_BYTE = 48 * 1024 * 1024;

function kiemKichThuocBody(body: RequestInit["body"]) {
  if (typeof body !== "string" || body.length < 4 * 1024 * 1024) return;
  const byte = new Blob([body]).size;
  if (byte > BODY_JSON_TOI_DA_BYTE) {
    const mb = (n: number) => (n / 1024 / 1024).toLocaleString("vi-VN", { maximumFractionDigits: 1 });
    throw new Error(`Dữ liệu cần gửi quá lớn (${mb(byte)} MB, giới hạn ${mb(BODY_JSON_TOI_DA_BYTE)} MB) — thao tác chưa được gửi đi.`);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  kiemKichThuocBody(options.body);
  const token = theChoLoiGoi();
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  if (!response.ok) await nemLoiPhanHoi(response, token, `Lỗi API ${response.status}`);
  return response.json() as Promise<T>;
}

/** Như `request` nhưng giữ lại `Response` để đọc header (ví dụ X-Total-Count). */
async function requestWithResponse<T>(path: string, options: RequestInit = {}): Promise<{ data: T; response: Response }> {
  kiemKichThuocBody(options.body);
  const token = theChoLoiGoi();
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  if (!response.ok) await nemLoiPhanHoi(response, token, `Lỗi API ${response.status}`);
  return { data: (await response.json()) as T, response };
}

export async function login(
  username: string,
  password: string,
): Promise<{ token: string; user: ApiUser }> {
  const result = await request<{ token: string; user: ApiUser }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  setToken(result.token);
  return result;
}

/** Bước 1 khôi phục mật khẩu: máy chủ sinh OTP và gửi qua kênh riêng */
export async function requestPasswordReset(username: string): Promise<{ message: string }> {
  return request<{ message: string }>("/auth/password-reset/request", {
    method: "POST",
    body: JSON.stringify({ username }),
  });
}

/** Người đang đăng nhập tự đổi mật khẩu (phải nhập đúng mật khẩu hiện tại) */
export async function changeOwnPassword(currentPassword: string, newPassword: string) {
  const ketQua = await request<{ ok: boolean; message: string; token?: string }>(
    "/auth/change-password",
    { method: "POST", body: JSON.stringify({ currentPassword, newPassword }) },
  );
  // CẤT NGAY THẺ MỚI.
  //
  // Cờ "phải đổi mật khẩu" nằm trong thẻ, nên thẻ đang cầm vẫn mang giá trị cũ.
  // Giữ thẻ cũ thì người vừa đổi xong vẫn bị máy chủ chặn ở mọi tuyến — đổi đúng
  // rồi mà hệ thống vẫn bảo phải đổi, không có đường ra.
  if (ketQua.token) setToken(ketQua.token);
  return ketQua;
}

/** Người dùng tự cập nhật email và số điện thoại của mình */
export async function updateOwnProfile(changes: { email?: string; phone?: string }) {
  return request<{ username: string; name: string; email?: string; phone?: string }>("/auth/me", {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

/** Lịch sử đăng nhập gần đây của chính mình, đọc từ bảng login_attempts */
export interface LoginAttempt {
  at: string;
  ip: string | null;
  success: boolean;
  reason: string | null;
}
export async function fetchOwnLoginHistory() {
  return request<LoginAttempt[]>("/auth/login-history");
}

/** Bước 2: xác thực OTP và đặt mật khẩu mới — toàn bộ kiểm tra ở máy chủ */
export async function confirmPasswordReset(username: string, otp: string, newPassword: string) {
  return request<{ message: string }>("/auth/password-reset/confirm", {
    method: "POST",
    body: JSON.stringify({ username, otp, newPassword }),
  });
}

export interface StoredFileInfo {
  id: string;
  fileName: string;
  size: number;
  checksum: string;
  mimeType?: string;
}

/**
 * Một chặng trong chuỗi bàn giao phong bì mật / công văn đích danh.
 *
 * Tên trường giữ nguyên như cột trong database vì đây là dữ liệu đọc thuần, đổi
 * tên ở tầng này chỉ thêm một chỗ nữa để lệch.
 */
export interface ChangBanGiao {
  id: string;
  from_name: string;
  to_name?: string;
  handed_at: string;
  received_at?: string | null;
  received_note?: string | null;
  /** CHO_NHAN | DA_NHAN | TU_CHOI */
  status?: string;
  note?: string | null;
  /** Có khi lấy từ hàng đợi /toi/cho-nhan — kèm thông tin công văn để hiện thẳng */
  app_id?: string;
  code_number?: string;
  title_summary?: string;
  sender_name?: string;
  envelope_no?: string;
  seal_status?: string;
}

/** Báo cáo độ chính xác OCR: mốc chuẩn và số đo từ dùng thật. */
export interface BaoCaoOcr {
  moc: {
    doLuc: string;
    moHinh: string;
    gioiHan?: string;
    mucDong?: { cer: number; wer: number; dongDungNguyenVen: number; soDong: number };
    moHinhNen?: { cer: number };
    banQuetSach?: { cerMucDong: number; cerMucTrang: number; soTrang: number };
    mucTrang?: { cerTheoChuoi: number; cerBoThuTu: number; ghiChu: string };
    theoMucNhieu?: { vanBan: string; nhieu: number; soDong: number; cer: number }[];
  } | null;
  thucTe: {
    soHoSoDaSua: number;
    tongKyTu: number;
    tiLeKyTuPhaiSua: number | null;
    tiLeTuPhaiSua: number | null;
    ghiChu: string;
    hoSo: { appId: string; soHieu: string | null; soKyTu: number; tiLeSua: number; doTinCay: number | null }[];
  };
  doTinCay: { soHoSo: number; trungBinh: number | null; soHoSoDuoi80: number };
}

/** Một phiên bản dự thảo đã lưu. */
export interface PhienBanItem {
  id: string;
  version_number: number;
  version_status: string;
  change_note?: string | null;
  created_at: string;
  so_ky_tu: number;
  nguoi_tao?: string | null;
}

/** Kết quả so sánh hai bản, tính ở máy chủ để mọi màn hình thấy cùng một thứ. */
export interface KetQuaSoSanh {
  mucDo: "tu" | "dong" | "khongSoSanhDuoc";
  doan: { loai: "giu" | "them" | "bo"; chu: string }[];
  ghiChu: string | null;
  soTuThem: number;
  soTuBo: number;
  giongNhau: boolean;
}

/** Một nơi nhận của công văn đi, kèm trạng thái phát hành. */
export interface NoiNhanItem {
  id: string;
  recipient_name: string;
  channel: string;
  delivery_status: "CHUA_GUI" | "DA_GUI" | "DA_NHAN" | "KHONG_GUI_DUOC";
  is_primary: boolean;
  routing_order?: number | null;
  sent_at?: string | null;
  sent_by?: string | null;
  received_at?: string | null;
  confirmed_by?: string | null;
  note?: string | null;
}

/** Một hồ sơ công việc: gom công văn theo vụ việc, có thời hạn bảo quản riêng. */
export interface HoSoCongViec {
  id: string;
  file_code: string;
  title: string;
  note?: string | null;
  dept_name?: string | null;
  owner_name?: string | null;
  opened_at: string;
  closed_at?: string | null;
  retention: "VINH_VIEN" | "NAM_70" | "NAM_20" | "NAM_10" | "NAM_05";
  status: "DANG_MO" | "KET_THUC" | "DA_NOP_LUU" | "CHO_TIEU_HUY" | "DA_TIEU_HUY";
  destroy_reason?: string | null;
  destroy_decided_by?: string | null;
  destroyed_at?: string | null;
  hetHanBaoQuan?: string | null;
  so_van_ban?: number;
}

export interface VanBanTrongHoSo {
  app_id: string;
  code_number?: string | null;
  title_summary: string;
  document_direction: string;
  current_status: string;
  added_at: string;
}

/** Một văn bản liên quan tới hồ sơ đang xem. Xem services/api/src/server.js. */
export interface VanBanLienQuanItem {
  id: string;
  /** TRA_LOI | THU_HOI | DINH_CHINH | THAY_THE | LIEN_QUAN */
  relation: string;
  /** "di" = hồ sơ đang xem là bên chủ động; "ve" = bên bị tác động */
  chieu: "di" | "ve";
  note?: string | null;
  app_id: string;
  code_number?: string;
  title_summary?: string;
  document_direction?: string;
  current_status?: string;
  recall_status?: string;
}

/** Một chữ ký PAdES máy chủ đã xác minh. Xem services/api/src/pades.js. */
export interface PadesSignature {
  thuTu: number;
  /** TIN_CAY | NGUYEN_VEN | DA_SUA | KHONG_HOP_LE | KHONG_XAC_MINH_DUOC */
  ketLuan: string;
  lyDo: string;
  nguoiKy: string | null;
  toChuc: string | null;
  nhaCungCapCa: string | null;
  serial: string | null;
  thoiDiemKy: string | null;
  hieuLucDen: string | null;
  thuatToanBam: string | null;
  tuKy: boolean | null;
  /** Chữ ký có phủ hết tệp không; false nghĩa là có phần thêm vào sau khi ký */
  phuToanBoTep: boolean | null;
  canhBao: string[];
  /** Tình trạng thu hồi tra qua OCSP; rỗng nghĩa là chưa tra. */
  thuHoi?: {
    trangThai: string; lyDo: string; mocThuHoi: string | null;
    xacThucResponder?: {
      hopLe: boolean; chuThe?: string; serial?: string;
      uyQuyen?: "issuer_ca" | "delegated_ocsp_signing";
      thuHoiResponder?: "issuer_ca" | "ocsp_nocheck"; thuatToan?: string;
    };
    producedAt?: string | null; thisUpdate?: string | null; nextUpdate?: string | null;
  };
  /** Chuỗi chứng thư từ người ký lên tới CA gốc, để người đọc tự thấy. */
  chuoiTinCay?: string[];
}

export interface PadesReport {
  soChuKy: number;
  chuKy: PadesSignature[];
  loi?: string;
}

/** Tải file đính kèm lên server (lưu vào volume + bảng document_files) */
export async function uploadDocumentFile(
  direction: "inbound" | "outbound",
  appId: string,
  file: File,
): Promise<StoredFileInfo> {
  const form = new FormData();
  form.append("file", file);
  const token = theChoLoiGoi();
  const response = await fetch(`${API_URL}/documents/${direction}/${encodeURIComponent(appId)}/files`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: form,
  });
  if (!response.ok) await nemLoiPhanHoi(response, token, "Tải tệp lên thất bại");
  return response.json();
}

/**
 * Mở file đã lưu trên server. Phải tải qua fetch kèm token (không dùng thẻ <a> trực tiếp)
 * vì endpoint yêu cầu xác thực; đồng thời đọc header kiểm tra checksum.
 */
export async function openStoredFile(fileId: string): Promise<{ url: string; checksumMatch: boolean }> {
  const token = theChoLoiGoi();
  const response = await fetch(`${API_URL}/files/${fileId}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!response.ok) await nemLoiPhanHoi(response, token, "Không mở được tệp trên máy chủ");
  const checksumMatch = response.headers.get("X-Checksum-Match") !== "false";
  const blob = await response.blob();
  return { url: URL.createObjectURL(blob), checksumMatch };
}

/** Bản ghi chữ ký phê duyệt công văn đến mà máy chủ trả về. */
export interface ChuKyPheDuyetTraVe {
  nguoiKy: string | null;
  luc: string;
  serial?: string | null;
  chuThe?: string | null;
  maBam?: string | null;
}

export interface ManagedUser {
  id: string;
  username: string;
  name: string;
  email?: string;
  phone?: string;
  dept?: string | null;
  departmentId?: string | null;
  role: string;
  isActive: boolean;
  createdAt?: string;
  /** Mốc đăng nhập thành công gần nhất (users.last_login_at); null nếu chưa từng */
  lastLoginAt?: string | null;
}

export type PhoiHopPhong = {
  id: string;
  dept_name: string;
  vai_tro: "CHU_TRI" | "PHOI_HOP";
  note: string | null;
  added_by: string | null;
  created_at: string;
};

export type PhoiHopChuyen = {
  tu_phong: string | null;
  den_phong: string;
  ly_do: string;
  nguoi_chuyen: string | null;
  created_at: string;
};

export type PhoiHopTraVe = {
  chuTri: string | null;
  phoiHop: PhoiHopPhong[];
  lichSuChuyen: PhoiHopChuyen[];
};

export interface DepartmentOption {
  id: string;
  code: string;
  name: string;
  description?: string;
  isActive?: boolean;
  type?: string;
  email?: string;
  phone?: string;
  extension?: string;
  address?: string;
  establishedDate?: string;
  functions?: string[];
  /** id cán bộ được chỉ định làm trưởng phòng (departments.manager_user_id) */
  managerUserId?: string;
  memberCount?: number;
}

/**
 * Mẫu nét ký hiển thị của người dùng (bảng `user_signatures`).
 * Chỉ là hình thức trên bản PDF — giá trị pháp lý thuộc về chữ ký số RSA.
 */
export interface StoredSignature {
  id: string;
  name: string;
  /** Ảnh PNG/JPG dạng data URL */
  imageData: string;
  source: "draw" | "upload";
  isDefault: boolean;
  createdAt: string;
}

/** Một cán bộ trong danh bạ nghiệp vụ (đủ để phân công và chọn người ký) */
export interface DirectoryEntry {
  id: string;
  username: string;
  name: string;
  role: string | null;
  dept: string | null;
  /** Liên hệ công vụ, dùng cho bảng thành viên phòng ban */
  email?: string | null;
  phone?: string | null;
}

/** Chứng thư số trong sổ đăng ký trên máy chủ (bảng `certificates`) */
export interface StoredCertificate {
  id: string;
  serial: string;
  issuer: string;
  subject: string;
  validFrom: string | null;
  validTo: string | null;
  isRevoked: boolean;
  revokedAt: string | null;
  ownerName: string | null;
  ownerUsername: string | null;
  usageCount: number;
  revokeReason?: string | null;
  /** SELF_SIGNED tự cấp · TRUSTED do CA tin cậy · UNTRUSTED đã bị đánh dấu không tin */
  trustLevel?: "SELF_SIGNED" | "TRUSTED" | "UNTRUSTED";
  coChuoiChungThu?: boolean;
}

/** Một mốc trong vòng đời chứng thư: cấp mới, gia hạn, thay khóa, thu hồi, đổi tin cậy. */
export interface MocChungThu {
  event_type: "CAP_MOI" | "GIA_HAN" | "THAY_KHOA" | "THU_HOI" | "DOI_TIN_CAY";
  detail: string | null;
  actor_name: string | null;
  created_at: string;
}

/** Một ô trong ma trận phân quyền (bảng `role_permissions`) */
export interface RolePermission {
  role: string;
  permission: string;
  enabled: boolean;
}

/** Một tham số vận hành do quản trị viên đặt, lưu trong bảng `system_settings` */
export interface SystemSetting {
  key: string;
  value: string | number | boolean;
  type: "string" | "number" | "boolean" | "enum";
  group: string;
  label: string;
  description: string;
  /** Nơi trong mã nguồn thực sự đọc giá trị này — hiển thị để cấu hình không thành công tắc rỗng */
  appliesTo: string;
  options: string[] | null;
  min: number | null;
  max: number | null;
  updatedAt: string;
}

export const api = {
  fetchDocumentFiles: (direction: "inbound" | "outbound", appId: string) =>
    request<StoredFileInfo[]>(`/documents/${direction}/${encodeURIComponent(appId)}/files`),

  /** Yêu cầu máy chủ sinh bản PDF chính thức của công văn đã ký số */
  generateSignedPdf: (appId: string) =>
    request<StoredFileInfo>(`/documents/outbound/${encodeURIComponent(appId)}/signed-pdf`, { method: "POST" }),

  // Quản lý người dùng — dùng chung bảng `users` với luồng đăng nhập
  fetchUsers: () => request<ManagedUser[]>("/users"),
  fetchDepartments: () => request<DepartmentOption[]>("/departments"),
  createDepartment: (payload: Record<string, unknown>) =>
    request<{ id: string; code: string; name: string }>("/departments", {
      method: "POST", body: JSON.stringify(payload),
    }),
  updateDepartment: (id: string, payload: Record<string, unknown>) =>
    request<{ id: string }>(`/departments/${encodeURIComponent(id)}`, {
      method: "PATCH", body: JSON.stringify(payload),
    }),
  /** Vô hiệu hóa phòng ban (không xóa cứng vì hồ sơ cũ còn tham chiếu tên phòng) */
  deleteDepartment: (id: string) =>
    request<{ ok: boolean }>(`/departments/${encodeURIComponent(id)}`, { method: "DELETE" }),
  /** Danh bạ cán bộ cho phân công và chọn người ký — mọi vai trò nghiệp vụ đọc được */
  fetchDirectory: () => request<DirectoryEntry[]>("/directory"),
  createUser: (payload: Record<string, unknown>) =>
    request<ManagedUser>("/users", { method: "POST", body: JSON.stringify(payload) }),
  updateUser: (id: string, payload: Record<string, unknown>) =>
    request<ManagedUser>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deactivateUser: (id: string) => request(`/users/${id}`, { method: "DELETE" }),
  fetchDocuments: () => request<{ inbound: unknown[]; outbound: unknown[] }>("/documents"),
  saveDocument: (direction: "inbound" | "outbound", appId: string, doc: unknown) =>
    request(`/documents/${direction}/${encodeURIComponent(appId)}`, { method: "PUT", body: JSON.stringify(doc) }),
  /**
   * Xin số sổ tiếp theo từ máy chủ (có khóa tranh chấp).
   * Trước đây trình duyệt tự đoán bằng `126 + số bản ghi đã ghi sổ`, nên hai văn thư
   * làm cùng lúc nhận cùng một số và nhập trùng cũng không bị chặn.
   */
  nextBookNumber: (level: 1 | 2, bookCode = "VT") =>
    request<{ number: number; year: number; formatted: string }>("/documents/book-number", {
      method: "POST", body: JSON.stringify({ level, bookCode }),
    }),

  /** Xóa bản dự thảo — máy chủ chỉ chấp nhận với công văn đi còn ở trạng thái DU_THAO */
  deleteDocument: (direction: "inbound" | "outbound", appId: string) =>
    request<{ ok: boolean }>(`/documents/${direction}/${encodeURIComponent(appId)}`, { method: "DELETE" }),
  bootstrapDocuments: (inbound: unknown[], outbound: unknown[]) =>
    request<{ seeded: boolean }>("/documents/bootstrap", { method: "POST", body: JSON.stringify({ inbound, outbound }) }),

  /**
   * Nhật ký hệ thống theo trang. `total` là tổng số bản ghi khớp bộ lọc, đọc từ
   * header X-Total-Count — cần nó để biết còn trang sau hay không.
   */
  /**
   * `actor` lọc theo cột `audit_logs.actor_name`, `q` lọc theo `detail`/`entity_id`.
   * Phân biệt rõ vì nhật ký chỉ định danh người thao tác bằng TÊN HIỂN THỊ — tìm tên
   * đăng nhập trong `q` gần như luôn ra rỗng dù tài khoản đó thao tác liên tục.
   */
  fetchAuditLogs: async (params: { limit?: number; offset?: number; action?: string; q?: string; actor?: string } = {}) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") search.set(key, String(value));
    }
    const suffix = search.toString() ? `?${search}` : "";
    const { data, response } = await requestWithResponse<unknown[]>(`/audit-logs${suffix}`);
    return { items: data, total: Number(response.headers.get("X-Total-Count") ?? data.length) };
  },
  saveAuditLogs: (entries: unknown[]) => request("/audit-logs", { method: "POST", body: JSON.stringify(entries) }),
  /** Xóa nhật ký cũ hơn số ngày cấu hình ở `retention_days` (chỉ quản trị viên) */
  pruneAuditLogs: () =>
    request<{ deleted: number; retentionDays: number }>("/audit-logs/prune", { method: "POST" }),

  // Sổ chứng thư số và bản ghi chữ ký — bằng chứng chống chối bỏ lưu ở máy chủ,
  // không chỉ trong IndexedDB của một trình duyệt
  registerCertificate: (payload: {
    serial: string; subject: string; issuer: string;
    publicKeyPem: string; validFrom?: string; validTo?: string;
  }) => request<{ id: string; certificate_serial: string }>("/certificates", {
    method: "POST", body: JSON.stringify(payload),
  }),
  fetchCertificates: () => request<StoredCertificate[]>("/certificates"),
  /** Lịch sử vòng đời một chứng thư — chủ chứng thư hoặc quản trị viên. */
  fetchLichSuChungThu: (serial: string) =>
    request<MocChungThu[]>(`/certificates/${encodeURIComponent(serial)}/lich-su`),
  doiMucTinCay: (serial: string, mucTinCay: string, lyDo: string) =>
    request<{ ok: boolean; mucTinCay: string }>(
      `/certificates/${encodeURIComponent(serial)}/muc-tin-cay`,
      { method: "POST", body: JSON.stringify({ mucTinCay, lyDo }) }),
  /** Thu hồi chứng thư. Lý do bắt buộc: sổ phải trả lời được vì sao, không chỉ là khi nào. */
  revokeCertificate: (serial: string, lyDo: string) =>
    request<{ ok: boolean; soChuKyDaKy: number }>(
      `/certificates/${encodeURIComponent(serial)}/revoke`,
      { method: "POST", body: JSON.stringify({ lyDo }) }),
  /** Lãnh đạo ký số quyết định phê duyệt kết quả công văn đến; máy chủ xác minh rồi ghi sổ chữ ký. */
  kyPheDuyet: (appId: string, body: { signature: unknown; quyetDinh: "HOAN_TAT" | "DANG_XU_LY"; yKien: string }) =>
    request<{ id: string }>(`/documents/${encodeURIComponent(appId)}/ky-phe-duyet`, {
      method: "POST", body: JSON.stringify(body),
    }),
  /** Chữ ký phê duyệt gần nhất của một công văn đến, hoặc null nếu chưa ký. */
  fetchChuKyPheDuyet: (appId: string) =>
    request<ChuKyPheDuyetTraVe | null>(`/documents/${encodeURIComponent(appId)}/chu-ky-phe-duyet`),
  recordSignature: (documentAppId: string, signature: unknown) =>
    request<{ id: string }>("/signatures", {
      method: "POST", body: JSON.stringify({ documentAppId, signature }),
    }),
  recordVerification: (documentAppId: string, result: string, note?: string) =>
    request<{ ok: boolean }>("/signature-verifications", {
      method: "POST", body: JSON.stringify({ documentAppId, result, note }),
    }),

  // Mẫu nét ký hiển thị của chính người đang đăng nhập
  /**
   * Xác minh chữ ký PAdES của một tệp PDF công văn đến.
   *
   * Gửi nguyên tệp lên máy chủ chứ không kiểm tại trình duyệt: một kết luận "tệp
   * còn nguyên vẹn" do chính trang web tự tuyên bố thì không dùng làm căn cứ tiếp
   * nhận được.
   */
  verifyPades: async (file: File): Promise<PadesReport> => {
    const form = new FormData();
    form.append("file", file, file.name);
    const token = theChoLoiGoi();
    const response = await fetch(`${API_URL}/pades/verify`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: form,
    });
    if (!response.ok) {
      await nemLoiPhanHoi(response, token, `Máy chủ trả lỗi HTTP ${response.status} khi xác minh chữ ký`);
    }
    return response.json();
  },

  /** Các chặng bàn giao đang chờ chính người đang đăng nhập xác nhận. */
  fetchChoToiNhan: () => request<ChangBanGiao[]>("/toi/cho-nhan"),
  /** Xác nhận đã nhận hoặc từ chối một chặng bàn giao. */
  xacNhanBanGiao: (id: string, ketQua: "DA_NHAN" | "TU_CHOI", ghiChu?: string) =>
    request<{ ok: boolean }>(`/ban-giao/${encodeURIComponent(id)}/xac-nhan`, {
      method: "POST", body: JSON.stringify({ ketQua, ghiChu }),
    }),
  /** Chuỗi bàn giao của một công văn, cũ trước mới sau. */
  fetchChuoiBanGiao: (appId: string) =>
    request<ChangBanGiao[]>(`/documents/${encodeURIComponent(appId)}/ban-giao`),

  /** Văn bản liên quan tới một hồ sơ (trả lời, thu hồi, đính chính, thay thế). */
  fetchVanBanLienQuan: (appId: string) =>
    request<VanBanLienQuanItem[]>(`/documents/${encodeURIComponent(appId)}/lien-quan`),
  /** Nối hồ sơ này với một văn bản khác. */
  noiVanBan: (appId: string, toAppId: string, relation: string, note?: string) =>
    request<{ id: string }>(`/documents/${encodeURIComponent(appId)}/lien-quan`, {
      method: "POST", body: JSON.stringify({ toAppId, relation, note }),
    }),
  /** Các phòng đang tham gia hồ sơ: chủ trì, phối hợp, và lịch sử chuyển xử lý. */
  fetchPhoiHop: (appId: string) =>
    request<PhoiHopTraVe>(`/documents/${encodeURIComponent(appId)}/phoi-hop`),
  /** Chuyển hồ sơ sang phòng khác. Lý do là bắt buộc — máy chủ từ chối nếu để trống. */
  chuyenXuLy: (appId: string, denPhong: string, lyDo: string) =>
    request<{ ok: boolean; tuPhong: string | null; denPhong: string }>(
      `/documents/${encodeURIComponent(appId)}/chuyen-xu-ly`,
      { method: "POST", body: JSON.stringify({ denPhong, lyDo }) }),
  /** Thêm một phòng phối hợp (không đổi phòng chủ trì). */
  themPhoiHop: (appId: string, phong: string, ghiChu?: string) =>
    request<{ ok: boolean }>(`/documents/${encodeURIComponent(appId)}/phoi-hop`, {
      method: "POST", body: JSON.stringify({ phong, ghiChu }),
    }),
  /** Bỏ một phòng phối hợp. */
  boPhoiHop: (appId: string, id: string) =>
    request<{ ok: boolean }>(
      `/documents/${encodeURIComponent(appId)}/phoi-hop/${encodeURIComponent(id)}`,
      { method: "DELETE" }),

  /** Xác minh lại chữ ký trong bản gốc máy chủ đang giữ của một công văn. */
  chuKyTrongTep: (appId: string) =>
    request<{ coTep: boolean; tenTep?: string; soChuKy: number; chuKy: PadesSignature[] }>(
      `/documents/${encodeURIComponent(appId)}/chu-ky-trong-tep`),

  /** Bước 1 ghi danh chứng thư: máy chủ dựng thân chứng thư, trả ra chuỗi byte cần ký. */
  chungThuChuanBi: (publicKeyPem: string) =>
    request<{ phienId: string; canKyB64: string; hetHan: string }>("/chung-thu/chuan-bi", {
      method: "POST", body: JSON.stringify({ publicKeyPem }),
    }),
  /** Bước 2: gửi chữ ký lên, nhận về chứng thư X.509 hoàn chỉnh. */
  chungThuHoanTat: (phienId: string, chuKyB64: string) =>
    request<{ chungThuDerB64: string; serial: string; chuThe: string; hieuLucDen: string }>(
      "/chung-thu/hoan-tat", { method: "POST", body: JSON.stringify({ phienId, chuKyB64 }) }),
  /** Bước 1 ký PAdES: máy chủ dựng PDF có chỗ trống, trả ra chuỗi byte cần ký. */
  padesChuanBi: (documentAppId: string, lyDo?: string) =>
    request<{ phienId: string; duLieuCanKyB64: string; thoiDiem: string }>("/pades/chuan-bi", {
      method: "POST", body: JSON.stringify({ documentAppId, lyDo }),
    }),
  /** Bước 2: gửi chữ ký + chứng thư, máy chủ lắp CMS và lưu bản PDF đã ký. */
  padesHoanTat: (phienId: string, chuKyB64: string, chungThuDerB64: string) =>
    request<{ fileId: string; tenTep: string; kichThuoc: number; checksum: string }>(
      "/pades/hoan-tat", { method: "POST", body: JSON.stringify({ phienId, chuKyB64, chungThuDerB64 }) }),

  /** Thu hồi / đính chính / thay thế một công văn đã phát hành. */
  thuHoiCongVan: (appId: string, loai: string, lyDo: string, thongBaoAppId?: string) =>
    request<{ ok: boolean }>(`/documents/${encodeURIComponent(appId)}/thu-hoi`, {
      method: "POST", body: JSON.stringify({ loai, lyDo, thongBaoAppId }),
    }),
  /** Xin gia hạn xử lý công văn đến. */
  xinGiaHan: (appId: string, soNgay: number, lyDo: string) =>
    request<{ ok: boolean }>(`/documents/${encodeURIComponent(appId)}/gia-han`, {
      method: "POST", body: JSON.stringify({ soNgay, lyDo }),
    }),
  /** Trưởng phòng duyệt hoặc từ chối yêu cầu gia hạn. */
  duyetGiaHan: (appId: string, dongY: boolean) =>
    request<{ ok: boolean; hanMoi?: string; trangThai?: string }>(`/documents/${encodeURIComponent(appId)}/gia-han/duyet`, {
      method: "POST", body: JSON.stringify({ dongY }),
    }),

  fetchMySignatures: () => request<StoredSignature[]>("/me/signatures"),
  saveMySignature: (payload: { name: string; imageData: string; source: "draw" | "upload"; isDefault: boolean }) =>
    request<StoredSignature>("/me/signatures", { method: "POST", body: JSON.stringify(payload) }),
  deleteMySignature: (id: string) =>
    request<{ ok: boolean }>(`/me/signatures/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // Ma trận phân quyền — nguồn sự thật nằm ở bảng role_permissions trên máy chủ
  fetchPermissions: () => request<RolePermission[]>("/permissions"),
  savePermissions: (entries: RolePermission[]) =>
    request<{ ok: boolean; changed: number }>("/permissions", { method: "PUT", body: JSON.stringify(entries) }),

  // Cấu hình hệ thống — đọc được với mọi vai trò, chỉ quản trị viên ghi được
  fetchSettings: () => request<SystemSetting[]>("/settings"),
  saveSettings: (values: Record<string, string | number | boolean>) =>
    request<{ ok: boolean; changed: number }>("/settings", { method: "PUT", body: JSON.stringify(values) }),

  fetchNotifications: () => request<unknown[]>("/notifications"),
  saveNotifications: (items: unknown[]) => request("/notifications", { method: "POST", body: JSON.stringify(items) }),
  markNotificationsRead: (ids: string[]) =>
    request("/notifications/read", { method: "PATCH", body: JSON.stringify({ ids }) }),

  /** Kiểm toàn vẹn chuỗi băm của nhật ký (chỉ quản trị viên). */
  kiemChuoiNhatKy: () => request<{
    soDongCoChuoi: number; soDongNgoaiChuoi: number; phamVi: string;
    nguyenVen: boolean; matXichCuoi: string | null; capNhatLuc: string | null;
    gay: { id: string; appId: string; luc: string; hanhDong: string; nguoi: string; lyDo: string } | null;
  }>("/audit/kiem-chuoi"),

  /** Báo cáo độ chính xác nhận dạng chữ. */
  fetchBaoCaoOcr: () => request<BaoCaoOcr>("/bao-cao/do-chinh-xac-ocr"),

  // ----- Phiên bản dự thảo
  fetchPhienBan: (appId: string) =>
    request<{ danhSach: PhienBanItem[]; coBanOcrTho: boolean; nguoiSuaOcr: string | null; suaOcrLuc: string | null }>(
      `/documents/${encodeURIComponent(appId)}/phien-ban`),
  soSanhPhienBan: (appId: string, tu: string, den: string) =>
    request<KetQuaSoSanh>(
      `/documents/${encodeURIComponent(appId)}/phien-ban/so-sanh`
      + `?tu=${encodeURIComponent(tu)}&den=${encodeURIComponent(den)}`),

  // ----- Nơi nhận và trạng thái phát hành
  fetchNoiNhan: (appId: string) =>
    request<{ danhSach: NoiNhanItem[]; tong: number; daGui: number; daNhan: number; khongGuiDuoc: number }>(
      `/documents/${encodeURIComponent(appId)}/noi-nhan`),
  // POST chu khong PUT: `PUT /documents/:direction/:appId` cung hai doan sau
  // /documents nen no khop truoc va nuot moi loi goi.
  datDanhSachNoiNhan: (
    appId: string,
    danhSach: { ten: string; kenh?: string; chinh?: boolean; ghiChu?: string }[],
  ) =>
    request<{ ok: boolean; tong: number; giuLaiTrangThai: number }>(
      `/documents/${encodeURIComponent(appId)}/noi-nhan/dat-danh-sach`, {
        method: "POST", body: JSON.stringify({ danhSach }),
      }),
  danhDauNoiNhan: (appId: string, id: string, trangThai: string, ghiChu?: string) =>
    request<{ ok: boolean }>(`/documents/${encodeURIComponent(appId)}/noi-nhan/${id}`, {
      method: "POST", body: JSON.stringify({ trangThai, ghiChu }),
    }),

  // ----- Hồ sơ công việc (Nghị định 30, điều 28-31)
  fetchHoSo: () => request<HoSoCongViec[]>("/ho-so"),
  fetchMotHoSo: (id: string) => request<HoSoCongViec & { vanBan: VanBanTrongHoSo[] }>(`/ho-so/${id}`),
  lapHoSo: (than: { fileCode: string; title: string; note?: string; retention?: string }) =>
    request<HoSoCongViec>("/ho-so", { method: "POST", body: JSON.stringify(than) }),
  themVanBanVaoHoSo: (id: string, appId: string) =>
    request<{ ok: boolean }>(`/ho-so/${id}/van-ban`, { method: "POST", body: JSON.stringify({ appId }) }),
  boVanBanKhoiHoSo: (id: string, appId: string) =>
    request<{ ok: boolean }>(`/ho-so/${id}/van-ban/${encodeURIComponent(appId)}`, { method: "DELETE" }),
  ketThucHoSo: (id: string) => request<{ ok: boolean; soVanBan: number }>(`/ho-so/${id}/ket-thuc`, { method: "POST" }),
  nopLuuHoSo: (id: string) => request<{ ok: boolean }>(`/ho-so/${id}/nop-luu`, { method: "POST" }),
  deNghiTieuHuy: (id: string, lyDo: string) =>
    request<{ ok: boolean }>(`/ho-so/${id}/de-nghi-tieu-huy`, { method: "POST", body: JSON.stringify({ lyDo }) }),
  duyetTieuHuy: (id: string, dongY: boolean) =>
    request<{ ok: boolean; trangThai: string }>(`/ho-so/${id}/duyet-tieu-huy`, { method: "POST", body: JSON.stringify({ dongY }) }),

  fetchOcrJobs: () => request<unknown[]>("/ocr-jobs"),
  saveOcrJob: (job: unknown) => request("/ocr-jobs", { method: "POST", body: JSON.stringify(job) }),
};

/**
 * Đã xác định được là KHÔNG có máy chủ (bản chạy ngoại tuyến / demo).
 *
 * Khác với "chưa biết" (`null`): chỉ khi chắc chắn ngoại tuyến thì việc lưu thất bại
 * mới là chuyện bình thường, còn lại phải coi là lỗi và báo cho người dùng.
 */
export function ngoaiTuyen() {
  return apiAvailable === false;
}

/** Gọi API nhưng không làm hỏng luồng nếu lỗi — dùng cho ghi nền (fire-and-forget) */
export function syncQuietly(action: () => Promise<unknown>) {
  if (apiAvailable === false) return;
  action().catch(error => console.warn("[api] Đồng bộ thất bại:", error.message));
}
