import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  MessageSquareText,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserRoundSearch,
  X,
} from "lucide-react";
import { requestPasswordReset, confirmPasswordReset } from "../../services/apiClient";
import { useModalDialog } from "../../hooks/useModalDialog";

interface ForgotPasswordDialogProps {
  initialIdentifier?: string;
  onClose: () => void;
  onComplete: (username: string) => void;
}

type ResetStep = "identify" | "otp" | "password";

const STEPS: { id: ResetStep; label: string }[] = [
  { id: "identify", label: "Tài khoản" },
  { id: "otp", label: "Xác thực OTP" },
  { id: "password", label: "Mật khẩu mới" },
];

function passwordRules(password: string, username: string) {
  return [
    { label: "Ít nhất 8 ký tự", valid: password.length >= 8 },
    { label: "Có chữ hoa và chữ thường", valid: /[A-Z]/.test(password) && /[a-z]/.test(password) },
    { label: "Có ít nhất một chữ số", valid: /\d/.test(password) },
    { label: "Không có khoảng trắng", valid: Boolean(password) && !/\s/.test(password) },
    { label: "Không chứa tên đăng nhập", valid: Boolean(password) && !password.toLowerCase().includes(username.toLowerCase()) },
  ];
}

export default function ForgotPasswordDialog({ initialIdentifier = "", onClose, onComplete }: Readonly<ForgotPasswordDialogProps>) {
  const [step, setStep] = useState<ResetStep>("identify");
  const [submitting, setSubmitting] = useState(false);
  const [identifier, setIdentifier] = useState(initialIdentifier);
  // Chỉ giữ tên đăng nhập người dùng nhập. Trước đây hộp thoại nhận vào một mảng
  // tài khoản kèm SỐ ĐIỆN THOẠI viết cứng trong mã nguồn rồi che bớt và in ra
  // ("09•• ••• 678") như thể đó là số thật trong hồ sơ — số đó không đến từ bảng
  // `users`, và máy chủ cũng cố tình không trả số về (chống dò tài khoản).
  const [account, setAccount] = useState<{ username: string } | null>(null);
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const identifierRef = useRef<HTMLInputElement>(null);
  const otpRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLElement>(null);

  const currentStepIndex = STEPS.findIndex(item => item.id === step);
  const rules = useMemo(
    () => passwordRules(newPassword, account?.username ?? ""),
    [newPassword, account?.username],
  );

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (step === "identify") identifierRef.current?.focus();
      if (step === "otp") otpRef.current?.focus();
      if (step === "password") passwordRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [step]);

  // Bẫy Tab, Esc đóng, khóa cuộn nền và trả tiêu điểm — dùng chung với các hộp thoại khác
  useModalDialog(dialogRef, onClose);

  const handleIdentify = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setNotice("");

    const value = identifier.trim();
    if (!value) {
      setError("Vui lòng nhập tên đăng nhập.");
      return;
    }

    // Máy chủ trả cùng một thông báo dù tài khoản có tồn tại hay không (chống dò tài khoản),
    // nên giao diện cũng không được tiết lộ điều đó.
    setSubmitting(true);
    try {
      const response = await requestPasswordReset(value);
      setAccount({ username: value });
      setOtp("");
      setNotice(response.message);
      setStep("otp");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Không gửi được mã xác thực.");
    } finally {
      setSubmitting(false);
    }
  };

  // Mã OTP chỉ được xác thực ở máy chủ (bảng password_reset_tokens, lưu bcrypt hash,
  // hết hạn sau 5 phút, giới hạn số lần nhập sai). Trình duyệt không biết mã đúng.
  const handleVerifyOtp = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (otp.length !== 6) {
      setError("Vui lòng nhập đủ 6 chữ số mã xác thực.");
      return;
    }
    setNotice("");
    setStep("password");
  };

  const handleResetPassword = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!account) {
      setStep("identify");
      return;
    }
    if (!rules.every(rule => rule.valid)) {
      setError("Mật khẩu mới chưa đáp ứng đầy đủ các yêu cầu bảo mật.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setSubmitting(true);
    try {
      await confirmPasswordReset(account.username, otp, newPassword);
      onComplete(account.username);
    } catch (resetError) {
      const message = resetError instanceof Error ? resetError.message : "Đặt lại mật khẩu thất bại.";
      setError(message);
      // Mã sai/hết hạn: quay lại bước nhập mã để người dùng nhập lại hoặc xin mã mới
      if (/mã xác thực|hết hạn|quá số lần/i.test(message)) setStep("otp");
    } finally {
      setSubmitting(false);
    }
  };

  const goBack = () => {
    setError("");
    setNotice("");
    if (step === "password") {
      setNewPassword("");
      setConfirmPassword("");
      setStep("otp");
      return;
    }
    setAccount(null);
    setOtp("");
    setStep("identify");
  };

  return (
    <motion.div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={event => event.target === event.currentTarget && onClose()}
    >
      <motion.section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="forgot-password-title"
        aria-describedby="forgot-password-description"
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white border border-gray-200 rounded-2xl shadow-2xl"
        initial={{ y: 20, scale: 0.97 }}
        animate={{ y: 0, scale: 1 }}
        exit={{ y: 14, scale: 0.97 }}
        transition={{ type: "spring", stiffness: 300, damping: 28 }}
      >
        <div className="px-5 sm:px-6 py-4 border-b border-gray-100 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center flex-shrink-0">
              <KeyRound className="w-5 h-5" />
            </span>
            <div>
              <h2 id="forgot-password-title" className="text-lg font-bold text-gray-900">Khôi phục mật khẩu</h2>
              <p id="forgot-password-description" className="text-xs text-gray-500 mt-0.5">
                Nhập mã xác thực máy chủ gửi cho bạn, rồi đặt mật khẩu mới.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-lg text-gray-400 hover:bg-gray-100" aria-label="Đóng khôi phục mật khẩu">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 sm:px-6 pt-5">
          <ol className="grid grid-cols-3 gap-2" aria-label="Tiến trình khôi phục mật khẩu">
            {STEPS.map((item, index) => {
              const complete = index < currentStepIndex;
              const active = index === currentStepIndex;
              return (
                <li key={item.id} className="min-w-0" aria-current={active ? "step" : undefined}>
                  <div className="flex items-center gap-2">
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                      complete || active ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-400"
                    }`}>
                      {complete ? <Check className="w-3.5 h-3.5" /> : index + 1}
                    </span>
                    <span className={`sr-only sm:not-sr-only sm:block text-xs font-medium truncate ${active ? "text-blue-700" : "text-gray-400"}`}>
                      {item.label}
                    </span>
                  </div>
                  {index < STEPS.length - 1 && (
                    <div className={`h-0.5 mt-2.5 ml-7 ${index < currentStepIndex ? "bg-blue-500" : "bg-gray-100"}`} />
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <div className="p-5 sm:p-6">
          <AnimatePresence mode="wait">
            {step === "identify" && (
              <motion.form key="identify" onSubmit={handleIdentify} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }}>
                <div className="text-center mb-5">
                  <span className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto mb-3">
                    <UserRoundSearch className="w-6 h-6" />
                  </span>
                  <h3 className="font-semibold text-gray-900">Xác định tài khoản</h3>
                  <p className="text-sm text-gray-500 mt-1">Nhập tên đăng nhập của bạn.</p>
                </div>
                <label htmlFor="reset-identifier" className="block text-sm font-medium text-gray-700 mb-1.5">Tên đăng nhập</label>
                <div className="relative">
                  <UserRoundSearch className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    ref={identifierRef}
                    id="reset-identifier"
                    value={identifier}
                    onChange={event => setIdentifier(event.target.value)}
                    autoComplete="username"
                    placeholder="Ví dụ: chuyenvien"
                    className="w-full pl-10 pr-3 py-3 border border-gray-200 bg-gray-50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
                <p className="text-xs text-gray-400 mt-2">Hệ thống trả về cùng một thông báo dù tài khoản có tồn tại hay không, để không lộ danh sách tài khoản.</p>
                {error && <ErrorMessage message={error} />}
                <button type="submit" className="w-full mt-5 bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2">
                  Tiếp tục <ArrowRight className="w-4 h-4" />
                </button>
              </motion.form>
            )}

            {step === "otp" && account && (
              <motion.form key="otp" onSubmit={handleVerifyOtp} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }}>
                <div className="text-center mb-5">
                  <span className="w-12 h-12 rounded-2xl bg-green-50 text-green-700 flex items-center justify-center mx-auto mb-3">
                    <MessageSquareText className="w-6 h-6" />
                  </span>
                  <h3 className="font-semibold text-gray-900">Nhập mã OTP</h3>
                  <p className="text-sm text-gray-500 mt-1">Tài khoản: <span className="font-semibold text-gray-700">{account.username}</span></p>
                </div>

                <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-sm text-green-700 flex items-start gap-2 mb-4" role="status">
                  <Phone className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span>{notice}</span>
                </div>

                <label htmlFor="reset-otp" className="block text-sm font-medium text-gray-700 mb-1.5">Mã OTP gồm 6 chữ số</label>
                <input
                  ref={otpRef}
                  id="reset-otp"
                  value={otp}
                  onChange={event => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="••••••"
                  className="w-full px-4 py-3 border border-gray-200 bg-gray-50 rounded-xl text-center font-mono tracking-[0.45em] text-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />

                <div className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
                  <p className="text-xs leading-relaxed text-gray-600">
                    Mã gồm 6 chữ số, có hiệu lực 5 phút và chỉ được xác thực trên máy chủ.
                    Không chia sẻ mã cho bất kỳ ai, kể cả cán bộ hỗ trợ.
                  </p>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setError("");
                      setSubmitting(true);
                      try {
                        const response = await requestPasswordReset(account.username);
                        setNotice(response.message);
                      } catch (resendError) {
                        setError(resendError instanceof Error ? resendError.message : "Không gửi lại được mã.");
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="mt-0.5 inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Gửi lại mã
                  </button>
                </div>
                {error && <ErrorMessage message={error} />}
                <div className="grid grid-cols-2 gap-3 mt-5">
                  <button type="button" onClick={goBack} className="border border-gray-200 text-gray-600 py-3 rounded-xl text-sm font-medium hover:bg-gray-50 flex items-center justify-center gap-2">
                    <ArrowLeft className="w-4 h-4" /> Quay lại
                  </button>
                  <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2">
                    Xác thực <ShieldCheck className="w-4 h-4" />
                  </button>
                </div>
              </motion.form>
            )}

            {step === "password" && account && (
              <motion.form key="password" onSubmit={handleResetPassword} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }}>
                <div className="text-center mb-5">
                  <span className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto mb-3">
                    <LockKeyhole className="w-6 h-6" />
                  </span>
                  <h3 className="font-semibold text-gray-900">Tạo mật khẩu mới</h3>
                  <p className="text-sm text-gray-500 mt-1">OTP đã xác thực cho tài khoản <span className="font-semibold text-gray-700">{account.username}</span>.</p>
                </div>

                <label htmlFor="reset-new-password" className="block text-sm font-medium text-gray-700 mb-1.5">Mật khẩu mới</label>
                <div className="relative">
                  <input
                    ref={passwordRef}
                    id="reset-new-password"
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={event => setNewPassword(event.target.value)}
                    autoComplete="new-password"
                    aria-describedby="password-rules"
                    className="w-full px-4 py-3 pr-12 border border-gray-200 bg-gray-50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                  <button type="button" onClick={() => setShowNewPassword(value => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600" aria-label={showNewPassword ? "Ẩn mật khẩu mới" : "Hiện mật khẩu mới"}>
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <div id="password-rules" className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
                  {rules.map(rule => (
                    <div key={rule.label} className={`flex items-start gap-1.5 text-xs ${rule.valid ? "text-green-700" : "text-gray-400"}`}>
                      {rule.valid ? <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" /> : <span className="w-3.5 h-3.5 rounded-full border border-current mt-0.5 flex-shrink-0" />}
                      {rule.label}
                    </div>
                  ))}
                </div>

                <label htmlFor="reset-confirm-password" className="block text-sm font-medium text-gray-700 mt-4 mb-1.5">Xác nhận mật khẩu mới</label>
                <div className="relative">
                  <input
                    id="reset-confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={event => setConfirmPassword(event.target.value)}
                    autoComplete="new-password"
                    className="w-full px-4 py-3 pr-12 border border-gray-200 bg-gray-50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                  <button type="button" onClick={() => setShowConfirmPassword(value => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600" aria-label={showConfirmPassword ? "Ẩn mật khẩu xác nhận" : "Hiện mật khẩu xác nhận"}>
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmPassword && newPassword !== confirmPassword && <p className="text-xs text-red-600 mt-1.5">Mật khẩu xác nhận chưa khớp.</p>}
                {error && <ErrorMessage message={error} />}

                <div className="grid grid-cols-2 gap-3 mt-5">
                  <button type="button" onClick={goBack} className="border border-gray-200 text-gray-600 py-3 rounded-xl text-sm font-medium hover:bg-gray-50 flex items-center justify-center gap-2">
                    <ArrowLeft className="w-4 h-4" /> Quay lại
                  </button>
                  <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2">
                    Đặt lại mật khẩu <Check className="w-4 h-4" />
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </motion.section>
    </motion.div>
  );
}

function ErrorMessage({ message }: { message: string }) {
  return (
    <div className="mt-3 bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2.5 text-xs" role="alert" aria-live="assertive">
      {message}
    </div>
  );
}
