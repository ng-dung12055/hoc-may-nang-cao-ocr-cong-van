import { createContext, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { useActivity } from "./ActivityContext";
import {
  SU_KIEN_PHIEN_HET_HAN,
  THONG_BAO_PHIEN_HET_HAN,
  ganTaiKhoanChoTab,
  gomPhienVeKhoChung,
  nguoiTrongThe,
  phienKhongNhoDaQuaLanDongTrinhDuyet,
  setToken,
  sessionStore,
  taiKhoanLechVoiTab,
  theConHan,
  vaiTroTuThe,
} from "../services/apiClient";

export type UserRole = "admin" | "vtdv" | "vtpb" | "tp" | "ld" | "cv";

/**
 * Hồ sơ người dùng trong phiên làm việc.
 *
 * CHỈ chứa những gì bảng `users` thật sự có (id, username, họ tên, email, điện
 * thoại, phòng ban, vai trò, mốc đăng nhập trước) cộng với `position` suy ra từ
 * vai trò và `avatar` là tùy chọn hiển thị lưu trên máy.
 *
 * Trước đây ở đây có 6 hồ sơ viết cứng theo vai trò: mã cán bộ "TP-004", ngày sinh
 * "1983-05-08", quản lý trực tiếp "Nguyễn Văn A", phương thức xác thực "Mật khẩu +
 * USB Token" (hệ thống không có USB Token) và cả hạn chứng thư "hiệu lực đến
 * 18/05/2027". Đăng nhập chỉ ghi đè vài trường, phần còn lại giữ nguyên giá trị
 * bịa cho MỌI tài khoản cùng vai trò — người dùng thật nhìn thấy hồ sơ của người
 * không tồn tại.
 */
export interface UserProfile {
  id: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  dept: string;
  /** Chức danh nghiệp vụ suy ra từ vai trò — không phải chức vụ trong hồ sơ cán bộ */
  position: string;
  role: UserRole;
  /** Ảnh đại diện: tùy chọn hiển thị, chỉ lưu trên trình duyệt này */
  avatar?: string;
  /** Mốc đăng nhập TRƯỚC đó do máy chủ trả về; rỗng nghĩa là lần đầu */
  lastLogin: string;
}

/** Chức danh nghiệp vụ tương ứng mỗi vai trò trong luồng công văn */
const ROLE_POSITION: Record<UserRole, string> = {
  admin: "Quản trị viên hệ thống",
  vtdv: "Văn thư đơn vị",
  vtpb: "Văn thư phòng ban",
  tp: "Trưởng phòng",
  ld: "Lãnh đạo đơn vị",
  cv: "Chuyên viên",
};

export function positionForRole(role: UserRole): string {
  return ROLE_POSITION[role];
}

/**
 * Những gì người dùng tự sửa được ở màn Hồ sơ cá nhân.
 *
 * `email`/`phone` đã được `PATCH /auth/me` ghi vào bảng `users` trước khi gọi vào
 * đây — chép lại vào bản ghi phiên chỉ để lần tải trang sau không dựng hồ sơ từ
 * giá trị cũ. Ảnh đại diện là thứ DUY NHẤT chỉ tồn tại cục bộ.
 */
type EditableProfile = Pick<UserProfile, "avatar" | "email" | "phone">;
/** Khóa theo tài khoản (username), không theo vai trò — hai chuyên viên khác nhau
 *  dùng chung một máy không được thấy ảnh của nhau */
type StoredAvatars = Record<string, string>;

const AVATAR_STORAGE_KEY = "eoffice.avatar.v1";

function loadStoredAvatars(): StoredAvatars {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(AVATAR_STORAGE_KEY) || "{}") as StoredAvatars;
  } catch {
    return {};
  }
}

export const ROLE_LABELS: Record<UserRole, { label: string; color: string; bg: string }> = {
  admin: { label: "Quản trị viên", color: "text-red-700", bg: "bg-red-100" },
  vtdv: { label: "Văn thư đơn vị", color: "text-green-700", bg: "bg-green-100" },
  vtpb: { label: "Văn thư phòng ban", color: "text-teal-700", bg: "bg-teal-100" },
  tp: { label: "Trưởng phòng ban", color: "text-blue-700", bg: "bg-blue-100" },
  ld: { label: "Lãnh đạo đơn vị", color: "text-purple-700", bg: "bg-purple-100" },
  cv: { label: "Chuyên viên", color: "text-orange-700", bg: "bg-orange-100" },
};

/** Thông tin tài khoản thật lấy từ API khi đăng nhập (bảng `users`) */
export interface AccountOverride {
  id?: string;
  username?: string;
  name?: string;
  email?: string;
  phone?: string;
  dept?: string | null;
  /** Mốc đăng nhập TRƯỚC đó, do máy chủ trả về (bảng users.last_login_at) */
  lastLogin?: string | null;
}

interface RoleContextType {
  user: UserProfile | null;
  /**
   * Vì sao người dùng đang đứng ở màn đăng nhập dù không tự bấm đăng xuất — hiện
   * tại chỉ có một lý do: phiên hết hạn. Màn đăng nhập hiện câu này; đăng nhập
   * xong thì xóa.
   */
  thongBaoPhien: string | null;
  setRole: (role: UserRole, account?: AccountOverride) => void;
  updateProfile: (changes: Partial<EditableProfile>) => void;
  logout: () => void;
}

const RoleContext = createContext<RoleContextType>({
  user: null,
  thongBaoPhien: null,
  setRole: () => {},
  updateProfile: () => {},
  logout: () => {},
});

const SESSION_STORAGE_KEY = "eoffice.session.v1";
const ACCOUNT_STORAGE_KEY = "eoffice.session-account.v1";
/**
 * Câu báo mang qua lần tải lại khi tab đi theo phiên mới của trình duyệt. Nằm trong
 * sessionStorage vì chỉ tab vừa bị chuyển mới cần đọc nó.
 */
const THONG_BAO_CHUYEN_PHIEN_KEY = "eoffice.thong-bao-chuyen-phien.v1";

/** Đọc một khóa phiên — mỗi trình duyệt một phiên, nằm ở kho chung của mọi tab. */
function readSessionItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function docThongBaoChuyenPhien(): string | null {
  try {
    return window.sessionStorage.getItem(THONG_BAO_CHUYEN_PHIEN_KEY);
  } catch {
    return null;
  }
}

function buildProfile(role: UserRole, account: AccountOverride | undefined): UserProfile {
  const username = account?.username || "";
  return {
    id: account?.id || "",
    username,
    name: account?.name || username,
    email: account?.email || "",
    phone: account?.phone || "",
    dept: account?.dept || "",
    position: ROLE_POSITION[role],
    role,
    avatar: username ? loadStoredAvatars()[username] : undefined,
    lastLogin: account?.lastLogin ? new Date(account.lastLogin).toLocaleString("vi-VN") : "",
  };
}

/**
 * Dựng lại phiên đã lưu — VAI TRÒ LẤY TỪ THẺ TRƯỚC, kho phiên chỉ là bản dự phòng.
 *
 * Trước đây hàm này tin hẳn vai trò trong kho phiên. Mà vai trò ấy và thẻ JWT là hai
 * giá trị rời nhau, ghi ở hai chỗ, đọc theo hai đường khác nhau — nên lệch được, và
 * khi lệch thì màn hình bày ra đúng menu của một vai trò mà máy chủ không công nhận.
 *
 * Đo được trên hệ thống thật: giao diện hiện "Văn thư đơn vị", còn thẻ mang vai trò
 * cv. Người dùng đi hết quy trình — tải ảnh, chờ OCR gần hai phút, nhập metadata —
 * rồi mới nhận 403 ở bước ghi sổ. Mất trắng công sức vì một chuyện lẽ ra biết ngay
 * từ lúc mở màn hình.
 *
 * Thẻ là thứ máy chủ thật sự xét quyền, nên thẻ thắng. Lệch thì GHI ĐÈ kho phiên cho
 * khớp, không để lần mở sau lại lệch tiếp.
 *
 * Không có thẻ thì vẫn dùng kho phiên: chế độ trình diễn cục bộ chạy không có máy
 * chủ, và ở đó chẳng có gì để lệch.
 */
function loadStoredSession(): UserProfile | null {
  if (typeof window === "undefined") return null;
  try {
    gomPhienVeKhoChung([SESSION_STORAGE_KEY, ACCOUNT_STORAGE_KEY]);
    // Không tick "Nhớ đăng nhập" mà trình duyệt đã đóng hẳn từ lúc đăng nhập: phiên
    // đó phải kết thúc — dọn như đăng xuất, không chỉ bỏ qua.
    if (phienKhongNhoDaQuaLanDongTrinhDuyet()) {
      donPhienTrenMay();
      return null;
    }
    ganTaiKhoanChoTab();
    const luuTru = readSessionItem(SESSION_STORAGE_KEY) as UserRole | null;
    const tuThe = vaiTroTuThe() as UserRole | null;
    const role = tuThe && tuThe in ROLE_LABELS ? tuThe : luuTru;
    if (!role || !(role in ROLE_LABELS)) return null;
    if (tuThe && luuTru && tuThe !== luuTru) {
      try {
        sessionStore().setItem(SESSION_STORAGE_KEY, tuThe);
      } catch {
        // Kho không ghi được: phiên này vẫn đúng vì đã lấy vai trò từ thẻ
      }
    }
    let account = JSON.parse(readSessionItem(ACCOUNT_STORAGE_KEY) || "{}") as AccountOverride;
    // Hồ sơ tài khoản cũng phải là của người trong thẻ, không chỉ vai trò. Tab khác
    // đăng nhập ghi thẻ trước, hồ sơ sau; tải trang đúng giữa hai lần ghi thì kho còn
    // hồ sơ người cũ — màn hình sẽ hiện tên người này với vai trò người kia.
    const nguoi = nguoiTrongThe();
    if (nguoi?.username && account.username !== nguoi.username) account = nguoi;
    return buildProfile(role, account);
  } catch {
    return null;
  }
}

/**
 * Dọn sạch phiên trên máy này: thẻ và mọi bộ đệm nghiệp vụ.
 *
 * Xóa cả bộ đệm chứ không chỉ thẻ: công văn (kể cả hồ sơ mật), thông báo, nhật ký
 * và hồ sơ cá nhân không được để lại trên máy dùng chung sau khi người dùng rời đi.
 * Dùng chung cho hai lối ra — tự bấm đăng xuất, và bị máy chủ báo hết phiên — để
 * không có lối nào dọn thiếu.
 */
function donPhienTrenMay() {
  setToken(null);
  try {
    for (const store of [window.localStorage, window.sessionStorage]) {
      for (const key of Object.keys(store)) {
        if (key.startsWith("eoffice.")) store.removeItem(key);
      }
    }
  } catch {
    // Bỏ qua nếu storage không khả dụng
  }
}

export function RoleProvider({ children }: { readonly children: ReactNode }) {
  // Đọc trước khi dựng phiên: dựng phiên có thể dọn kho (phiên không nhớ đã qua lần
  // đóng trình duyệt). Không xoá ở đây — StrictMode gọi hàm khởi tạo hai lần.
  const [thongBaoChuyenPhien, setThongBaoChuyenPhien] = useState<string | null>(docThongBaoChuyenPhien);
  const [user, setUser] = useState<UserProfile | null>(loadStoredSession);
  // Tab bị đưa ra màn đăng nhập thì câu báo hiện ở đó; còn phiên thì hiện thành dải báo
  const [thongBaoPhien, setThongBaoPhien] = useState<string | null>(() => (user ? null : thongBaoChuyenPhien));
  useEffect(() => {
    try {
      window.sessionStorage.removeItem(THONG_BAO_CHUYEN_PHIEN_KEY);
    } catch {
      // Kho không khả dụng: câu báo chỉ hiện một lần trong bộ nhớ
    }
  }, []);
  const { recordAudit } = useActivity();
  // Bản sao của `user` cho hàm lắng nghe sự kiện (gắn một lần, không thấy state mới)
  const userRef = useRef(user);
  userRef.current = user;

  // HẾT PHIÊN THÌ RA MÀN ĐĂNG NHẬP, và nói vì sao.
  //
  // apiClient phát sự kiện này khi máy chủ trả 401 kèm mã hết phiên. Không ghi nhật
  // ký LOGOUT ở đây: thẻ đã chết nên máy chủ không nhận bản ghi nào nữa, và người
  // dùng cũng không hề bấm đăng xuất — ghi một dòng "đăng xuất thành công" là bịa.
  // Đặt user về null là đủ để AppLayout đưa về "/", nơi câu báo được hiện lên.
  useEffect(() => {
    const khiHetPhien = () => {
      // Không có phiên thì không có gì để hết. Một lời gọi nền 401 sau khi đã đăng
      // xuất, hay lúc chưa đăng nhập, không được bày câu "hết hạn" cho người đang
      // đứng ở màn đăng nhập (List bug P2 #21).
      if (!userRef.current) return;
      donPhienTrenMay();
      setThongBaoPhien(THONG_BAO_PHIEN_HET_HAN);
      setUser(null);
    };
    window.addEventListener(SU_KIEN_PHIEN_HET_HAN, khiHetPhien);
    return () => window.removeEventListener(SU_KIEN_PHIEN_HET_HAN, khiHetPhien);
  }, []);

  // MỌI TAB ĐI THEO MỘT PHIÊN.
  //
  // Đăng nhập hay đăng xuất ở tab khác là đổi phiên của cả trình duyệt. Tab này
  // không giữ lại màn hình của phiên cũ: công văn của người trước còn bày trên máy
  // dùng chung là lộ, và mọi thao tác ở đó cũng không gửi đi được (apiClient chặn).
  // Tải lại về "/" là đường chắc nhất: mọi bộ đệm trong bộ nhớ dựng lại từ kho chung,
  // và trang chủ đưa thẳng vào khu vực của phiên mới, hoặc ra màn đăng nhập.
  //
  // Chờ một nhịp: tab kia ghi thẻ trước, vai trò và hồ sơ sau. Gom các lần ghi liền
  // nhau lại để tải lại khi kho đã đủ.
  useEffect(() => {
    let hen: number | undefined;
    const khiKhoDoi = (event: StorageEvent) => {
      if (event.storageArea && event.storageArea !== window.localStorage) return;
      window.clearTimeout(hen);
      hen = window.setTimeout(() => {
        const lech = taiKhoanLechVoiTab();
        // Tab đang đứng ở màn đăng nhập mà tab khác vừa đăng nhập: vào luôn phiên đó
        const vuaCoPhien = !userRef.current && theConHan();
        if (!lech && !vuaCoPhien) return;
        let cau: string | null = null;
        if (lech?.daDangXuat) {
          cau = "Phiên đăng nhập đã kết thúc ở một tab khác của trình duyệt này.";
        } else if (lech) {
          const chucDanh = lech.vaiTro && lech.vaiTro in ROLE_POSITION ? ` (${ROLE_POSITION[lech.vaiTro as UserRole]})` : "";
          cau = `Trình duyệt đã chuyển sang tài khoản ${lech.ten || "khác"}${chucDanh} vì tài khoản này vừa đăng nhập ở một tab khác. `
            + "Mỗi trình duyệt chỉ giữ một phiên đăng nhập — cần làm song song nhiều tài khoản thì mở mỗi tài khoản trong một hồ sơ (profile) trình duyệt riêng.";
        }
        try {
          if (cau) window.sessionStorage.setItem(THONG_BAO_CHUYEN_PHIEN_KEY, cau);
        } catch {
          // Không ghi được câu báo thì vẫn phải chuyển phiên
        }
        window.location.assign("/");
      }, 300);
    };
    window.addEventListener("storage", khiKhoDoi);
    return () => {
      window.clearTimeout(hen);
      window.removeEventListener("storage", khiKhoDoi);
    };
  }, []);

  const setRole = (role: UserRole, account?: AccountOverride) => {
    const profile = buildProfile(role, account);
    try {
      // Mỗi trình duyệt một phiên: ghi vào kho chung (ghi đè, không xoá trước —
      // xoá rồi ghi là hai lần đổi kho, các tab khác thấy một nhịp "đã đăng xuất").
      // Dọn bản theo tab của phiên bản cũ nếu còn sót.
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      window.sessionStorage.removeItem(ACCOUNT_STORAGE_KEY);
      const store = sessionStore();
      store.setItem(SESSION_STORAGE_KEY, role);
      store.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(account || {}));
    } catch {
      // Bộ nhớ trình duyệt không khả dụng: phiên chỉ tồn tại in-memory
    }
    setUser(profile);
    setThongBaoPhien(null);
    setThongBaoChuyenPhien(null);
    recordAudit({
      actor: profile.name,
      roleLabel: profile.position,
      action: "LOGIN",
      entityType: "SYSTEM",
      entityId: profile.username,
      detail: `Đăng nhập hệ thống với vai trò ${profile.position}`,
      status: "success",
    });
  };

  const updateProfile = (changes: Partial<EditableProfile>) => {
    setUser((current) => {
      if (!current) return current;
      const next = { ...current, ...changes };
      const stored = loadStoredAvatars();
      if (next.avatar) stored[current.username] = next.avatar;
      else delete stored[current.username];
      try {
        window.localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify(stored));
        // Bản ghi phiên là nguồn dựng lại hồ sơ sau khi tải lại trang; không cập
        // nhật ở đây thì email/điện thoại vừa lưu lên máy chủ vẫn hiện giá trị cũ
        // cho tới lần đăng nhập kế tiếp, trông y như lưu không ăn.
        if (changes.email !== undefined || changes.phone !== undefined) {
          const account = JSON.parse(readSessionItem(ACCOUNT_STORAGE_KEY) || "{}") as AccountOverride;
          sessionStore().setItem(
            ACCOUNT_STORAGE_KEY,
            JSON.stringify({ ...account, email: next.email, phone: next.phone }),
          );
        }
      } catch {
        // Giữ thay đổi in-memory kể cả khi trình duyệt hết dung lượng lưu trữ
      }
      return next;
    });
  };

  const logout = () => {
    // GHI NHẬT KÝ TRƯỚC, DỌN THẺ SAU. Dọn trước thì lời gọi ghi nhật ký đi không
    // thẻ, máy chủ trả 401 — bản ghi LOGOUT chưa bao giờ tới sổ, còn giao diện nghe
    // 401 ấy thành "hết phiên" và bày câu đó ở màn đăng nhập ngay sau khi người ta
    // CHỦ ĐỘNG đăng xuất (List bug P2 #21). `request` đọc thẻ đồng bộ lúc gọi, nên
    // gọi xong mới dọn là đủ.
    if (user) {
      recordAudit({
        actor: user.name,
        roleLabel: user.position,
        action: "LOGOUT",
        entityType: "SYSTEM",
        entityId: user.username,
        detail: "Đăng xuất khỏi hệ thống",
        status: "success",
      });
    }
    donPhienTrenMay();
    setThongBaoPhien(null);
    setUser(null);
  };

  return (
    <RoleContext.Provider value={{ user, thongBaoPhien, setRole, updateProfile, logout }}>
      {children}
      {user && thongBaoChuyenPhien && (
        <div className="fixed inset-x-0 top-0 z-[110] flex justify-center p-4" role="status">
          <div className="flex max-w-2xl items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-lg">
            <p className="flex-1">{thongBaoChuyenPhien}</p>
            <button
              type="button"
              onClick={() => setThongBaoChuyenPhien(null)}
              className="rounded-lg px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </RoleContext.Provider>
  );
}

export const useRole = () => useContext(RoleContext);

export const ROLE_HOME: Record<UserRole, string> = {
  admin: "/admin/dashboard",
  vtdv: "/vtdv/dashboard",
  vtpb: "/vtpb/dashboard",
  tp: "/tp/dashboard",
  ld: "/ld/dashboard",
  cv: "/cv/dashboard",
};
