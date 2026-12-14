import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  AlertCircle,
  AtSign,
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Clock3,
  Info,
  KeyRound,
  LockKeyhole,
  Mail,
  Phone,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router";
import { ROLE_LABELS, type UserProfile, useRole } from "../../context/RoleContext";
import { useSettings } from "../../context/SettingsContext";
import { api, updateOwnProfile, type StoredCertificate } from "../../services/apiClient";
import { peopleInDepartment, useDirectory } from "../../services/directory";
import { moveTabFocusByArrowKey } from "../../utils/tabKeyboard";
import { AVATAR_ACCEPT, prepareAvatarFile } from "../../utils/avatar";

type ProfileTab = "profile" | "security";

/**
 * Những gì người dùng thật sự sửa được ở đây.
 *
 * Chỉ email và số điện thoại đi lên máy chủ (PATCH /auth/me → bảng `users`); ảnh
 * đại diện là tùy chọn hiển thị lưu trên trình duyệt này.
 *
 * Form cũ còn có Họ tên, Ngày sinh, Giới tính, Địa chỉ. Bảng `users` không có cột
 * nào cho bốn trường đó nên giá trị nhập vào chỉ nằm trong localStorage của một
 * máy — trong khi banner báo "Hồ sơ đã được cập nhật và đồng bộ...". Họ tên còn là
 * căn cứ phân công và đối chiếu người ký nên chỉ quản trị viên được đặt.
 */
type ProfileForm = Pick<UserProfile, "email" | "phone" | "avatar">;
type FormErrors = Partial<Record<keyof ProfileForm, string>>;

const EMPTY_FORM: ProfileForm = { email: "", phone: "", avatar: undefined };

function formFromUser(user: UserProfile | null): ProfileForm {
  if (!user) return EMPTY_FORM;
  return { email: user.email, phone: user.phone, avatar: user.avatar };
}

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.slice(-2).map((word) => word.charAt(0).toUpperCase()).join("") || "U";
}

function ReadOnlyField({ icon: Icon, label, value }: Readonly<{ icon: LucideIcon; label: string; value: string }>) {
  return (
    <div>
      <span className="mb-1.5 block text-xs font-medium text-gray-500">{label}</span>
      <div className="flex min-h-11 items-center gap-2.5 rounded-xl border border-gray-200 bg-gray-50 px-3.5 text-sm text-gray-700">
        <Icon className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
        <span className="min-w-0 truncate font-medium">{value || "—"}</span>
        <LockKeyhole className="ml-auto h-3.5 w-3.5 shrink-0 text-gray-300" aria-label="Chỉ đọc" />
      </div>
    </div>
  );
}

function RequiredMark() {
  return <span className="text-red-500" aria-hidden="true"> *</span>;
}

function FieldError({ message }: Readonly<{ message?: string }>) {
  if (!message) return null;
  return <p className="mt-1.5 flex items-center gap-1 text-[11px] text-red-600"><AlertCircle className="h-3 w-3" />{message}</p>;
}

function SecurityRow({ icon: Icon, label, value, status }: Readonly<{ icon: LucideIcon; label: string; value: string; status?: "good" | "neutral" }>) {
  return (
    <div className="flex items-start gap-3 py-4 first:pt-0 last:pb-0">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${status === "good" ? "bg-emerald-50 text-emerald-600" : "bg-blue-50 text-blue-600"}`}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-gray-400">{label}</p>
        <p className="mt-1 break-words text-sm font-semibold text-gray-800">{value}</p>
      </div>
      {status === "good" && <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-emerald-500" aria-label="Đạt yêu cầu" />}
    </div>
  );
}

function validateProfile(form: ProfileForm): FormErrors {
  const errors: FormErrors = {};
  const phoneDigits = form.phone.replace(/\D/g, "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = "Email công vụ chưa đúng định dạng.";
  if (phoneDigits.length < 9 || phoneDigits.length > 11) errors.phone = "Số điện thoại cần có từ 9 đến 11 chữ số.";
  return errors;
}

/**
 * Tình trạng chứng thư số của chính người đang đăng nhập, đọc từ sổ chứng thư trên
 * máy chủ (`GET /certificates` — vai trò thường chỉ thấy chứng thư của mình).
 *
 * Trước đây dòng này là chuỗi viết cứng theo vai trò, kèm cả ngày hết hạn bịa
 * ("Cá nhân - hiệu lực đến 18/05/2027") cho mọi tài khoản cùng vai trò.
 */
function certificateSummary(certificates: StoredCertificate[] | null): { text: string; good: boolean } {
  if (certificates === null) return { text: "Đang đọc sổ chứng thư...", good: false };
  const usable = certificates.filter(item => !item.isRevoked);
  if (usable.length === 0) {
    return {
      text: certificates.length > 0
        ? "Chứng thư đã bị thu hồi"
        : "Chưa có chứng thư — sinh tự động ở lần ký số đầu tiên",
      good: false,
    };
  }
  const newest = [...usable].sort(
    (left, right) => new Date(right.validTo || 0).getTime() - new Date(left.validTo || 0).getTime(),
  )[0];
  const expiry = newest.validTo ? new Date(newest.validTo) : null;
  const expired = expiry ? expiry.getTime() < Date.now() : false;
  const expiryLabel = expiry ? expiry.toLocaleDateString("vi-VN") : "không rõ";
  return {
    text: `${newest.serial} · ${expired ? "đã hết hạn" : "hiệu lực"} đến ${expiryLabel}`,
    good: !expired,
  };
}

export default function Profile() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, updateProfile } = useRole();
  const directory = useDirectory();
  // Tên cơ quan là tham số vận hành thật (`system_settings.org_name`), không phải
  // chuỗi "Sở Thông tin và Truyền thông" nằm sẵn trong hồ sơ mẫu theo vai trò.
  const orgName = useSettings().text("org_name");
  const [activeTab, setActiveTab] = useState<ProfileTab>("profile");
  const [form, setForm] = useState<ProfileForm>(() => formFromUser(user));
  const [errors, setErrors] = useState<FormErrors>({});
  const [saved, setSaved] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarMessage, setAvatarMessage] = useState("");
  const [avatarError, setAvatarError] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [certificates, setCertificates] = useState<StoredCertificate[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const avatarButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (user) setForm(formFromUser(user));
  }, [user?.id]);

  useEffect(() => {
    if (searchParams.get("focus") === "avatar") avatarButtonRef.current?.focus();
  }, [searchParams]);

  useEffect(() => {
    let huy = false;
    api.fetchCertificates()
      .then(list => { if (!huy) setCertificates(list); })
      .catch(() => { if (!huy) setCertificates([]); });
    return () => { huy = true; };
  }, [user?.id]);

  const dirty = useMemo(() => {
    if (!user) return false;
    return (Object.keys(form) as (keyof ProfileForm)[]).some((key) => form[key] !== formFromUser(user)[key]);
  }, [form, user]);

  // Trưởng phòng phụ trách suy ra từ danh bạ thật (bảng `users`) thay cho cái tên
  // "Nguyễn Văn A" vốn được gán cho mọi tài khoản.
  const departmentHead = useMemo(() => {
    if (!user || user.role === "tp" || user.role === "ld") return "";
    return peopleInDepartment(directory.people, user.dept, "tp")[0]?.name || "";
  }, [directory.people, user]);

  if (!user) return null;

  const role = ROLE_LABELS[user.role];
  const certificate = certificateSummary(certificates);

  const updateField = <Key extends keyof ProfileForm>(key: Key, value: ProfileForm[Key]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
    setSaved(false);
  };

  const chooseAvatar = async (file?: File) => {
    if (!file) return;
    setAvatarBusy(true);
    setAvatarMessage("");
    setAvatarError(false);
    try {
      const avatar = await prepareAvatarFile(file);
      updateField("avatar", avatar);
      setAvatarMessage("Ảnh đã được căn giữa. Hãy lưu thay đổi để áp dụng.");
    } catch (error) {
      setAvatarError(true);
      setAvatarMessage(error instanceof Error ? error.message : "Không thể xử lý ảnh đã chọn.");
    } finally {
      setAvatarBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const resetForm = () => {
    setForm(formFromUser(user));
    setErrors({});
    setSaved(false);
    setAvatarMessage("");
    setAvatarError(false);
  };

  const save = async () => {
    const nextErrors = validateProfile(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaveError("");
    // Email và số điện thoại ghi thẳng vào bảng `users` để không mất sau khi tải lại
    // trang. Họ tên, vai trò và phòng ban do quản trị viên đặt vì chúng quyết định
    // thẩm quyền nghiệp vụ, người dùng không tự sửa được.
    let luuDuoc: { email?: string; phone?: string };
    try {
      luuDuoc = await updateOwnProfile({ email: form.email.trim(), phone: form.phone.trim() });
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "Không lưu được lên máy chủ");
      return;
    }
    // Lấy đúng giá trị máy chủ đã ghi (không phải giá trị vừa gõ) để phiên hiện tại
    // và lần tải trang sau đều hiện thứ thật sự nằm trong bảng `users`.
    updateProfile({
      avatar: form.avatar,
      email: luuDuoc.email ?? form.email.trim(),
      phone: luuDuoc.phone ?? form.phone.trim(),
    });
    setSaved(true);
    setAvatarMessage("");
  };

  return (
    <div className="mx-auto max-w-[1320px] p-4 sm:p-6">
      <motion.header initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">Hồ sơ cá nhân</h1>
        <p className="mt-1 text-sm text-gray-500">Thông tin liên hệ công vụ và tình trạng bảo mật tài khoản</p>
      </motion.header>

      {saved && (
        // Banner nói đúng thứ đã lưu và lưu ở đâu; bản cũ hứa "đồng bộ" cả những
        // trường chỉ nằm trong localStorage của một máy.
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} role="status" className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          <CheckCircle2 className="h-4 w-4" /> Đã lưu email và số điện thoại vào hồ sơ trên máy chủ. Ảnh đại diện chỉ lưu trên trình duyệt này.
        </motion.div>
      )}

      <div className="grid gap-5 lg:grid-cols-[290px_minmax(0,1fr)] lg:items-start">
        <motion.aside initial={{ x: -12, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="space-y-4">
          <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="text-center">
              <div className="relative mx-auto h-28 w-28">
                {form.avatar ? (
                  <img src={form.avatar} alt={`Ảnh đại diện ${user.name}`} className="h-28 w-28 rounded-full border-4 border-white object-cover shadow-md ring-1 ring-gray-200" />
                ) : (
                  <div className="flex h-28 w-28 items-center justify-center rounded-full bg-blue-600 text-3xl font-bold text-white shadow-md ring-4 ring-blue-50">{initials(user.name)}</div>
                )}
                <button type="button" onClick={() => fileRef.current?.click()} aria-label="Chọn ảnh đại diện mới" className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full border-4 border-white bg-blue-600 text-white shadow-sm hover:bg-blue-700">
                  <Camera className="h-4 w-4" />
                </button>
              </div>
              <input ref={fileRef} type="file" accept={AVATAR_ACCEPT} className="hidden" onChange={(event) => chooseAvatar(event.target.files?.[0])} />
              <button ref={avatarButtonRef} type="button" disabled={avatarBusy} onClick={() => fileRef.current?.click()} className="mt-4 inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-60">
                <Camera className="h-4 w-4" /> {avatarBusy ? "Đang xử lý ảnh..." : "Đổi ảnh đại diện"}
              </button>
              {form.avatar && <button type="button" onClick={() => { updateField("avatar", undefined); setAvatarError(false); setAvatarMessage("Ảnh sẽ được xóa sau khi bạn lưu thay đổi."); }} className="ml-2 inline-flex h-9 w-9 items-center justify-center rounded-xl text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label="Xóa ảnh đại diện"><Trash2 className="h-4 w-4" /></button>}
              <p className={`mx-auto mt-2 min-h-8 max-w-56 text-[11px] leading-4 ${avatarError ? "text-red-600" : "text-gray-400"}`}>{avatarMessage || "JPG, PNG hoặc WebP; tối đa 5 MB. Ảnh chỉ lưu trên trình duyệt này."}</p>
              <h2 className="mt-3 text-xl font-bold text-gray-900">{user.name}</h2>
              <p className="mt-1 text-sm font-medium text-gray-600">{user.position}</p>
            </div>

            <div className="mt-5 space-y-3 border-t border-gray-100 pt-4 text-sm">
              <div className="flex items-center gap-2.5 text-gray-600"><Building2 className="h-4 w-4 text-gray-400" /><span className="min-w-0 truncate">{user.dept || "Chưa được gán phòng ban"}</span></div>
              <div className="flex items-center gap-2.5"><BadgeCheck className="h-4 w-4 text-gray-400" /><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${role.bg} ${role.color}`}>{role.label}</span></div>
            </div>
          </section>
        </motion.aside>

        {/* <section> chứ không phải <main>: AppLayout đã bọc toàn bộ trang trong
            <main> duy nhất, lồng thêm một mốc "nội dung chính" nữa khiến lệnh
            "bỏ qua đến nội dung chính" của trình đọc màn hình nhảy sai chỗ. */}
        <motion.section aria-label="Nội dung hồ sơ cá nhân" initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.05 }} className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="flex border-b border-gray-200 px-4 sm:px-6" role="tablist" aria-label="Nội dung hồ sơ" onKeyDown={moveTabFocusByArrowKey}>
            <button type="button" role="tab" id="profile-tab-profile" aria-controls="profile-panel-profile" aria-selected={activeTab === "profile"} tabIndex={activeTab === "profile" ? 0 : -1} onClick={() => setActiveTab("profile")} className={`border-b-2 px-3 py-4 text-sm font-semibold transition-colors ${activeTab === "profile" ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-gray-800"}`}>Thông tin hồ sơ</button>
            <button type="button" role="tab" id="profile-tab-security" aria-controls="profile-panel-security" aria-selected={activeTab === "security"} tabIndex={activeTab === "security" ? 0 : -1} onClick={() => setActiveTab("security")} className={`border-b-2 px-3 py-4 text-sm font-semibold transition-colors ${activeTab === "security" ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-gray-800"}`}>Tài khoản & bảo mật</button>
          </div>

          {activeTab === "profile" ? (
            <div id="profile-panel-profile" role="tabpanel" aria-labelledby="profile-tab-profile">
              <section className="p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-base font-bold text-gray-900">Thông tin công vụ</h2><p className="mt-1 text-xs text-gray-400">Dữ liệu phục vụ phân quyền và luân chuyển văn bản</p></div><span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-gray-400"><LockKeyhole className="h-3.5 w-3.5" /> Quản trị viên đặt</span></div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <ReadOnlyField icon={UserRound} label="Họ và tên" value={user.name} />
                  <ReadOnlyField icon={AtSign} label="Tài khoản" value={user.username} />
                  <ReadOnlyField icon={Building2} label="Cơ quan" value={orgName} />
                  <ReadOnlyField icon={Building2} label="Đơn vị" value={user.dept} />
                  <ReadOnlyField icon={BriefcaseBusiness} label="Vai trò nghiệp vụ" value={user.position} />
                  {departmentHead && <ReadOnlyField icon={UserRound} label="Trưởng phòng phụ trách" value={departmentHead} />}
                </div>
                <p className="mt-4 flex items-start gap-2 text-[11px] leading-5 text-gray-400"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />Họ tên, phòng ban và vai trò quyết định thẩm quyền nghiệp vụ nên chỉ quản trị viên sửa được. Nếu thông tin chưa chính xác, hãy gửi yêu cầu cho quản trị viên.</p>
              </section>

              <section className="border-t border-gray-100 p-5 sm:p-6">
                <div className="mb-4"><h2 className="text-base font-bold text-gray-900">Thông tin liên hệ</h2><p className="mt-1 text-xs text-gray-400">Hai trường dưới đây ghi thẳng vào hồ sơ tài khoản trên máy chủ<RequiredMark /></p></div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label htmlFor="profile-email" className="mb-1.5 block text-xs font-medium text-gray-600">Email công vụ<RequiredMark /></label>
                    <div className="relative"><Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" /><input id="profile-email" type="email" required value={form.email} onChange={(event) => updateField("email", event.target.value)} aria-invalid={Boolean(errors.email)} className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-3 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15" /></div>
                    <FieldError message={errors.email} />
                  </div>
                  <div>
                    <label htmlFor="profile-phone" className="mb-1.5 block text-xs font-medium text-gray-600">Số điện thoại<RequiredMark /></label>
                    <div className="relative"><Phone className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" /><input id="profile-phone" inputMode="tel" required value={form.phone} onChange={(event) => updateField("phone", event.target.value)} aria-invalid={Boolean(errors.phone)} className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-3 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15" /></div>
                    <FieldError message={errors.phone} />
                  </div>
                </div>
                <p className="mt-4 flex items-start gap-2 rounded-xl bg-blue-50 px-4 py-3 text-[11px] leading-5 text-blue-700"><LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0" />Hệ thống chỉ giữ những thông tin cần cho vận hành eOffice. Hồ sơ cán bộ đầy đủ do hệ thống tổ chức cán bộ quản lý.</p>
              </section>

              <div className="flex flex-col-reverse gap-2 border-t border-gray-200 bg-gray-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-end sm:px-6">
                <button type="button" onClick={resetForm} disabled={!dirty} className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"><RotateCcw className="h-4 w-4" />Hủy thay đổi</button>
                {saveError && (
                  <p className="mr-auto rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{saveError}</p>
                )}
                <button type="button" onClick={() => void save()} disabled={!dirty} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{saved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}{saved ? "Đã lưu" : "Lưu thay đổi"}</button>
              </div>
            </div>
          ) : (
            <section className="p-5 sm:p-6" id="profile-panel-security" role="tabpanel" aria-labelledby="profile-tab-security">
              <div className="mb-5"><h2 className="text-base font-bold text-gray-900">Tài khoản & bảo mật</h2><p className="mt-1 text-xs text-gray-400">Phương thức xác thực và tình trạng chứng thư số của bạn</p></div>
              <div className="grid gap-x-8 md:grid-cols-2 md:divide-x md:divide-gray-100">
                <div className="divide-y divide-gray-100 md:pr-8">
                  <SecurityRow icon={AtSign} label="Tên tài khoản" value={user.username} />
                  {/* Nói đúng phương thức đang dùng: mật khẩu băm bcrypt + mã xác
                      nhận trên trang đăng nhập. Hệ thống không có USB Token, cũng
                      không có OTP khi đăng nhập như dòng chữ cũ khẳng định. */}
                  <SecurityRow icon={KeyRound} label="Phương thức xác thực" value="Mật khẩu (bcrypt) + mã xác nhận" status="good" />
                  <SecurityRow icon={Clock3} label="Đăng nhập gần nhất" value={user.lastLogin || "Đây là lần đăng nhập đầu tiên"} />
                </div>
                <div className="divide-y divide-gray-100 md:pl-8">
                  <SecurityRow icon={ShieldCheck} label="Chứng thư số" value={certificate.text} status={certificate.good ? "good" : "neutral"} />
                  <SecurityRow icon={LockKeyhole} label="Phạm vi truy cập" value={role.label} />
                </div>
              </div>
              <div className="mt-6 flex flex-col gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" /><div><p className="text-sm font-semibold text-blue-900">Bảo vệ tài khoản công vụ</p><p className="mt-1 text-xs leading-5 text-blue-700">Không chia sẻ mật khẩu hoặc thiết bị lưu khóa ký số. Hãy đổi mật khẩu ngay khi phát hiện dấu hiệu bất thường.</p></div></div>
                <button type="button" onClick={() => navigate(user.role === "admin" ? "/admin/settings" : "/settings")} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"><KeyRound className="h-4 w-4" />Quản lý bảo mật</button>
              </div>
              <p className="mt-5 text-[11px] leading-5 text-gray-400">Trang này chỉ hiển thị dữ liệu cần thiết cho vận hành eOffice. Hồ sơ cán bộ đầy đủ được quản lý tại hệ thống chuyên ngành và phân quyền của cơ quan.</p>
            </section>
          )}
        </motion.section>
      </div>

    </div>
  );
}
