import { type FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  Inbox,
  LockKeyhole,
  PenTool,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
  UsersRound,
  Workflow,
} from "lucide-react";
import { ROLE_HOME, ROLE_LABELS, type UserRole, useRole } from "../../context/RoleContext";
import ForgotPasswordDialog from "./ForgotPasswordDialog";
import { checkApi, isPasswordResetOtpAvailable, login as apiLogin, setRememberSession, theConHan } from "../../services/apiClient";
import "./LoginPage.css";

/**
 * Chế độ trình diễn: chỉ bật khi VITE_ENABLE_DEMO_LOGIN=true (môi trường phát triển).
 * Bản production build với cờ này tắt sẽ loại bỏ hoàn toàn danh sách tài khoản mẫu.
 */
const DEMO_LOGIN_ENABLED = import.meta.env.VITE_ENABLE_DEMO_LOGIN === "true";

const DEMO_ACCOUNTS: {
  role: UserRole;
  user: string;
  label: string;
  desc: string;
}[] = [
  { role: "admin", user: "admin", label: "Quản trị viên", desc: "Quản trị tài khoản, phân quyền và cấu hình" },
  { role: "vtdv", user: "vtdv", label: "Văn thư đơn vị", desc: "Tiếp nhận, OCR, phát hành" },
  { role: "vtpb", user: "vtpb", label: "Văn thư phòng ban", desc: "Ghi sổ cấp 2, chuyển Trưởng phòng" },
  { role: "tp", user: "truongphong", label: "Trưởng phòng ban", desc: "Duyệt, phân công, ký số được ủy quyền" },
  { role: "ld", user: "lanhdao", label: "Lãnh đạo đơn vị", desc: "Phê duyệt, ký số, báo cáo" },
  { role: "cv", user: "chuyenvien", label: "Chuyên viên", desc: "Nhiệm vụ, soạn thảo văn bản" },
];

/**
 * Mật khẩu tài khoản trình diễn — CHỈ tồn tại khi bật cờ phát triển.
 * Khi build production (cờ tắt), nhánh này được loại bỏ hoàn toàn khỏi bundle.
 */
const DEMO_PASSWORDS: Record<string, string> = DEMO_LOGIN_ENABLED
  ? {
      admin: "admin123",
      vtdv: "vtdv123",
      vtpb: "vtpb123",
      truongphong: "tp123",
      lanhdao: "ld123",
      chuyenvien: "cv123",
    }
  : {};

const DOCUMENT_FLOW = [
  { icon: Inbox, label: "Tiếp nhận" },
  { icon: Workflow, label: "Xử lý" },
  { icon: PenTool, label: "Ký số" },
  { icon: Send, label: "Phát hành" },
];

function GovernmentDocumentHero({ reduceMotion }: { reduceMotion: boolean | null }) {
  return (
    <section className="login-hero" aria-labelledby="login-portal-title">
      <motion.img
        src="/assets/eoffice-government-document-hero.jpg"
        alt=""
        aria-hidden="true"
        className="login-hero__image"
        initial={reduceMotion ? false : { scale: 1.035, opacity: 0 }}
        animate={reduceMotion ? { opacity: 1 } : { scale: [1.035, 1.075, 1.035], opacity: 1 }}
        transition={reduceMotion ? { duration: 0.2 } : { opacity: { duration: 0.8 }, scale: { duration: 18, repeat: Infinity, ease: "easeInOut" } }}
      />
      <div className="login-hero__shade" aria-hidden="true" />
      <div className="login-hero__grid" aria-hidden="true" />
      <div className="login-hero__scan login-motion" aria-hidden="true" />

      <motion.header
        className="login-brand"
        initial={reduceMotion ? false : { y: -14, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.12 }}
      >
        <span className="login-brand__mark" aria-hidden="true">
          <FileText />
          <Sparkles />
        </span>
        <span>
          <strong><i>e</i>Office</strong>
          <small>Quản lý và điều hành văn bản</small>
        </span>
      </motion.header>

      <motion.div
        className="login-hero__content"
        initial={reduceMotion ? false : { x: -28, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.62, delay: 0.24 }}
      >
        <div className="login-hero__eyebrow">
          <ShieldCheck aria-hidden="true" />
          Nền tảng điều hành văn bản
        </div>
        <h1 id="login-portal-title">Cổng Công văn<br />Điện tử</h1>
        <p>
          Một luồng xuyên suốt từ tiếp nhận, xử lý, ký số đến phát hành và lưu trữ văn bản.
        </p>
        <div className="login-hero__status">
          <span aria-hidden="true" />
          Hệ thống sẵn sàng phục vụ
        </div>
      </motion.div>

      <motion.div
        className="login-flow"
        initial={reduceMotion ? false : { y: 18, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.55, delay: 0.48 }}
        aria-label="Quy trình công văn điện tử"
      >
        {DOCUMENT_FLOW.map((step, index) => {
          const Icon = step.icon;
          return (
            <div className="login-flow__item" key={step.label}>
              <span className="login-flow__icon"><Icon aria-hidden="true" /></span>
              <span>{step.label}</span>
              {index < DOCUMENT_FLOW.length - 1 && <ChevronRight className="login-flow__arrow" aria-hidden="true" />}
            </div>
          );
        })}
      </motion.div>
    </section>
  );
}

export default function LoginPage() {
  const navigate = useNavigate();
  const { user: phienDaCo, thongBaoPhien } = useRole();

  // ĐÃ ĐĂNG NHẬP THÌ VÀO THẲNG, không bắt đăng nhập lại.
  //
  // Tuyến "/" trước đây luôn dựng màn đăng nhập, không hề hỏi xem đã có phiên chưa.
  // Nên ô "Nhớ đăng nhập" có giữ phiên thật, nhưng mở lại trang chủ vẫn thấy màn
  // đăng nhập — người dùng kết luận là tính năng ghi nhớ hỏng, và họ nói đúng ở chỗ
  // kết quả nhìn thấy được, dù phiên vẫn còn nguyên trong máy.
  //
  // PHẢI XÉT CẢ HẠN CỦA THẺ, không chỉ xét còn hồ sơ trong kho. Hồ sơ còn mà thẻ đã
  // hết hạn thì đưa vào trong là đưa vào một hệ thống mà mọi lời gọi đều 401 —
  // người dùng thấy phần mềm hỏng thay vì thấy màn đăng nhập.
  const vaoThang = Boolean(phienDaCo) && theConHan();
  useEffect(() => {
    if (vaoThang && phienDaCo) navigate(ROLE_HOME[phienDaCo.role], { replace: true });
  }, [vaoThang, phienDaCo, navigate]);
  const { setRole } = useRole();
  const reduceMotion = useReducedMotion();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showDemo, setShowDemo] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetSuccess, setResetSuccess] = useState("");
  // Máy chủ cho biết đã nối cổng gửi mã (SMS/email) hay chưa. Chưa nối thì luồng
  // OTP không thể hoàn thành, nên không mở hộp thoại ba bước mà nói thẳng đường đi.
  const [otpDeliveryReady, setOtpDeliveryReady] = useState(false);
  useEffect(() => {
    let huy = false;
    void checkApi().then(() => { if (!huy) setOtpDeliveryReady(isPasswordResetOtpAvailable()); });
    return () => { huy = true; };
  }, []);

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setResetSuccess("");

    if (!username || !password) {
      setError("Vui lòng nhập đầy đủ thông tin.");
      return;
    }

    setLoading(true);
    // Ghi lựa chọn TRƯỚC khi đăng nhập: `setToken` bên dưới đọc nó để biết phiên có
    // phải kết thúc khi đóng trình duyệt hay không (không nhớ ⇒ đặt dấu cookie phiên).
    setRememberSession(remember);
    const normalizedUsername = username.trim();

    // Ưu tiên xác thực THẬT phía server: mật khẩu so khớp bằng bcrypt trong PostgreSQL,
    // trả về JWT. Chỉ khi API chưa chạy mới dùng chế độ demo cục bộ.
    if (await checkApi()) {
      try {
        const result = await apiLogin(normalizedUsername, password);
        const role = result.user.role as UserRole;
        // Dùng hồ sơ thật của tài khoản trong database (tên, email, phòng ban)
        setRole(role, result.user);
        navigate(ROLE_HOME[role]);
        return;
      } catch (loginError) {
        setLoading(false);
        setError(loginError instanceof Error ? loginError.message : "Đăng nhập thất bại.");
        return;
      }
    }

    // Không có backend: chỉ cho phép chế độ trình diễn cục bộ khi được bật rõ ràng
    if (!DEMO_LOGIN_ENABLED) {
      setLoading(false);
      setError("Không kết nối được máy chủ xác thực. Vui lòng thử lại sau.");
      return;
    }
    const account = DEMO_ACCOUNTS.find((item) => item.user.toLowerCase() === normalizedUsername.toLowerCase());
    if (!account || DEMO_PASSWORDS[account.user] !== password) {
      setLoading(false);
      setError("Tên đăng nhập hoặc mật khẩu không đúng.");
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 600));
    // Không có backend thì chỉ biết tên đăng nhập — không dựng hồ sơ giả thay vào
    setRole(account.role, { username: account.user });
    navigate(ROLE_HOME[account.role]);
  };

  const handleDemoLogin = async (role: UserRole) => {
    setLoading(true);
    setRememberSession(remember);
    // Đăng nhập nhanh vẫn đi qua API để lấy JWT thật khi backend đang chạy
    const account = DEMO_ACCOUNTS.find((item) => item.role === role);
    let apiUser;
    if (account && (await checkApi())) {
      try {
        apiUser = (await apiLogin(account.user, DEMO_PASSWORDS[account.user])).user;
      } catch (loi) {
        // MÁY CHỦ ĐANG CHẠY MÀ TỪ CHỐI thì DỪNG HẲN, không cho vào.
        //
        // Bản cũ nuốt lỗi rồi vẫn gọi setRole — nên màn hình vào được, menu mở đủ,
        // trong khi KHÔNG hề có thẻ mới. Ứng dụng khi ấy đi tiếp bằng thẻ cũ còn sót
        // của người đăng nhập trước, tức vai trò hiển thị một đằng còn vai trò máy
        // chủ xét một nẻo. Người dùng chỉ phát hiện ở bước cuối, sau khi đã chờ OCR
        // gần hai phút và nhập xong metadata.
        //
        // Đây đúng nghĩa là đăng nhập hỏng. Bày ra một màn hình như đã vào được là
        // nói dối người dùng, và cái giá phải trả rơi vào lúc muộn nhất có thể.
        setLoading(false);
        setError(
          loi instanceof Error && loi.message
            ? `Không đăng nhập được tài khoản mẫu: ${loi.message}`
            : "Không đăng nhập được tài khoản mẫu — mật khẩu trên máy chủ đã đổi.",
        );
        return;
      }
    }
    setRole(role, apiUser ?? (account ? { username: account.user } : undefined));
    navigate(ROLE_HOME[role]);
  };

  const handlePasswordResetComplete = (resetUsername: string) => {
    setUsername(resetUsername);
    setPassword("");
    setShowDemo(false);
    setShowForgotPassword(false);
    setError("");
    setResetSuccess(`Đặt lại mật khẩu thành công cho tài khoản ${resetUsername}. Hãy đăng nhập bằng mật khẩu mới.`);
  };

  // Đang chuyển vào trong thì KHÔNG vẽ màn đăng nhập.
  //
  // Vẽ rồi mới chuyển thì người dùng thấy form loé lên một nhịp — trông y như bị
  // đăng xuất rồi tự vào lại, đủ để họ nghi phiên có vấn đề.
  if (vaoThang) return null;

  return (
    <MotionConfig reducedMotion="user">
      <main className="login-page">
        <GovernmentDocumentHero reduceMotion={reduceMotion} />

        <section className="login-form-panel" aria-labelledby="login-form-title">
          <motion.div
            className="login-card"
            initial={reduceMotion ? false : { x: 34, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 0.58, delay: 0.12 }}
          >
            <div className="login-card__header">
              <div className="login-card__icon" aria-hidden="true"><FileCheck2 /></div>
              <div>
                <span className="login-card__eyebrow">Truy cập hệ thống</span>
                <h2 id="login-form-title">Đăng nhập</h2>
                <p>Tiếp tục xử lý công việc của bạn trên eOffice.</p>
              </div>
            </div>

            <form onSubmit={handleLogin} className="login-form" aria-busy={loading}>
              <div className="login-field">
                <label htmlFor="login-username">Tên đăng nhập</label>
                <div className="login-field__control">
                  <UserRound aria-hidden="true" />
                  <input
                    id="login-username"
                    type="text"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    autoComplete="username"
                    placeholder="Nhập tên đăng nhập"
                  />
                </div>
              </div>

              <div className="login-field">
                <label htmlFor="login-password">Mật khẩu</label>
                <div className="login-field__control">
                  <LockKeyhole aria-hidden="true" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    placeholder="Nhập mật khẩu"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    className="login-field__action"
                  >
                    {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {resetSuccess && (
                  <motion.div
                    initial={reduceMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="login-feedback login-feedback--success"
                    role="status"
                    aria-live="polite"
                  >
                    <CheckCircle2 aria-hidden="true" />
                    <span>{resetSuccess}</span>
                  </motion.div>
                )}
                {/* Bị đưa về đây vì hết phiên thì phải nói ra — nếu không, người vừa
                    bấm "Ghi sổ" ở màn công văn chỉ thấy mình bỗng dưng ở màn đăng nhập
                    và không biết thao tác vừa rồi có được ghi hay không (chưa). Nhường
                    chỗ cho lỗi đăng nhập khi có, vì lỗi đó mới là thứ đang cần sửa. */}
                {thongBaoPhien && !error && (
                  <motion.div
                    initial={reduceMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="login-feedback login-feedback--info"
                    role="status"
                    aria-live="polite"
                  >
                    <span className="login-feedback__mark login-feedback__mark--info" aria-hidden="true">i</span>
                    <span>{thongBaoPhien} Thao tác đang làm dở chưa được lưu.</span>
                  </motion.div>
                )}
                {error && (
                  <motion.div
                    initial={reduceMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="login-feedback login-feedback--error"
                    role="alert"
                    aria-live="assertive"
                  >
                    <span className="login-feedback__mark" aria-hidden="true">!</span>
                    <span>{error}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="login-options">
                <label className="login-remember">
                  <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
                  <span title="Bỏ tick: phiên chỉ tồn tại tới khi đóng trình duyệt">Nhớ đăng nhập</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setResetSuccess("");
                    if (otpDeliveryReady) {
                      setShowForgotPassword(true);
                      setError("");
                      return;
                    }
                    setError(
                      "Bản cài này chưa nối cổng gửi SMS/email nên không tự đặt lại mật khẩu được. "
                      + "Liên hệ quản trị viên để được đặt lại mật khẩu cho tài khoản của bạn.",
                    );
                  }}
                  className="login-forgot"
                >
                  Quên mật khẩu?
                </button>
              </div>

              <motion.button
                type="submit"
                disabled={loading}
                className="login-submit"
                whileHover={reduceMotion ? undefined : { y: -1 }}
                whileTap={reduceMotion ? undefined : { scale: 0.985 }}
              >
                {loading ? (
                  <>
                    <span className="login-submit__spinner login-motion" aria-hidden="true" />
                    Đang đăng nhập…
                  </>
                ) : (
                  <>
                    <ShieldCheck aria-hidden="true" />
                    Đăng nhập
                    <ArrowRight className="login-submit__arrow" aria-hidden="true" />
                  </>
                )}
              </motion.button>
            </form>

            {/* Khối đăng nhập nhanh chỉ tồn tại khi bật VITE_ENABLE_DEMO_LOGIN — bản
                production build ra sẽ không chứa danh sách tài khoản/mật khẩu nào. */}
            {DEMO_LOGIN_ENABLED && <div className="login-demo">
              <button
                type="button"
                onClick={() => setShowDemo((current) => !current)}
                className="login-demo__toggle"
                aria-expanded={showDemo}
                aria-controls="demo-account-list"
              >
                <span><UsersRound aria-hidden="true" /> Tài khoản demo — đăng nhập nhanh</span>
                <ChevronRight className={showDemo ? "is-open" : ""} aria-hidden="true" />
              </button>

              <AnimatePresence initial={false}>
                {showDemo && (
                  <motion.div
                    id="demo-account-list"
                    initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="login-demo__list-wrap"
                  >
                    <div className="login-demo__list">
                      {DEMO_ACCOUNTS.map((account) => {
                        const roleLabel = ROLE_LABELS[account.role];
                        return (
                          <button
                            type="button"
                            key={account.role}
                            onClick={() => handleDemoLogin(account.role)}
                            disabled={loading}
                            className="login-demo__account"
                          >
                            <span className="login-demo__avatar">{account.label.charAt(0)}</span>
                            <span className="login-demo__identity">
                              <strong>{account.label}</strong>
                              <small>{account.desc}</small>
                            </span>
                            <span className={`login-demo__role ${roleLabel.bg} ${roleLabel.color}`}>{roleLabel.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>}

            <div className="login-security-note">
              <LockKeyhole aria-hidden="true" />
              <span>Không chia sẻ mật khẩu và mã OTP với người khác.</span>
            </div>
          </motion.div>
        </section>

        <AnimatePresence>
          {showForgotPassword && (
            <ForgotPasswordDialog
              initialIdentifier={username}
              onClose={() => setShowForgotPassword(false)}
              onComplete={handlePasswordResetComplete}
            />
          )}
        </AnimatePresence>
      </main>
    </MotionConfig>
  );
}
