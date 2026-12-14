// API service — Document + Workflow + Audit + Notification + OCR job
// Kiến trúc: Express (tầng route) -> repository (tầng truy cập dữ liệu) -> PostgreSQL.
// Xác thực bằng bcrypt + JWT; dữ liệu lưu THẬT trong database, không còn localStorage.

import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { query, withTransaction, waitForDatabase } from "./db.js";
import { toRow, fromRow, buildUpsert } from "./documentMapper.js";
import {
  assertCanSaveDocument, AuthorizationError, requireRole, canReadDocument, dongBoUyQuyen,
  cheNoiDungDichDanh, laNguoiNhanDichDanh, loiDichDanh, loiHanXuLy, loiChuyenTrangThai, nguoiGoi, tenTrangThai } from "./authorization.js";
import { kiemMotLanKy, kiemMotLanKyPheDuyet } from "./chuKySo.js";
import { xacMinhPades, xacMinhPadesDayDu } from "./pades.js";
import { kiemTepTaiLen, KET_LUAN as KET_LUAN_TEP } from "./kiemTep.js";
import { isSameDepartment } from "./departmentIdentity.js";
import multer from "multer";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import {
  clientIp, recordLoginAttempt, lockRemainingMinutes, registerFailedLogin, clearFailedLogins,
  createPasswordResetToken, verifyPasswordResetToken, validatePassword, OTP_TTL_MINUTES,
} from "./security.js";
import { quetTep, TRANG_THAI_QUET } from "./quetMaDoc.js";
import { ghiLogPhanHoiLoi, xuLyLoiDocBody } from "./phanHoiLoi.js";
import { dangKyTuyenHoSo } from "./hoSoCongViec.js";
import { dangKyTuyenNoiNhan } from "./noiNhan.js";
import { dangKyTuyenPhienBan } from "./phienBan.js";
import { dangKyTuyenPhoiHop } from "./phoiHop.js";
import { dangKyTuyenPades } from "./tuyenPades.js";
import { moTaKho } from "./khoCA.js";
import { dangKyTuyenBaoCaoOcr } from "./baoCaoOcr.js";
import { batNhacHan, quetVaNhacHan } from "./nhacHan.js";
import { readFile as readFileBuffer } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomUUID } from "node:crypto";
import { writeFile, ensureStorage, readFileStreamPath } from "./files.js";
import { buildSignedPdf } from "./signedPdf.js";
import { tachCauLenh } from "./sqlNangCap.js";
import { apCacBuoc, banDangChay } from "./soMigration.js";

const app = express();
const IS_PRODUCTION = process.env.NODE_ENV === "production";

// Bắt buộc cấu hình khóa ký JWT khi chạy thật — không cho phép dùng giá trị mặc định
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  if (IS_PRODUCTION) {
    console.error("[api] JWT_SECRET bắt buộc phải đặt và dài tối thiểu 32 ký tự khi NODE_ENV=production");
    process.exit(1);
  }
  console.warn("[api] Cảnh báo: JWT_SECRET chưa đặt hoặc quá ngắn — chỉ chấp nhận ở môi trường phát triển");
}
const TOKEN_TTL = process.env.TOKEN_TTL || "8h";

/**
 * Kênh gửi mã OTP khôi phục mật khẩu.
 *
 * Hệ thống KHÔNG kèm sẵn cổng SMS/email nào. Trước đây máy chủ vẫn sinh mã rồi chỉ
 * `console.log`, còn giao diện thì báo "mã xác thực đã được gửi tới số điện thoại/
 * email đã đăng ký" — người dùng thật không có cách nào nhận được mã, tức là một
 * luồng không thể hoàn thành. Nay chỉ mở luồng OTP khi đơn vị đã nối một kênh gửi
 * thật và khai báo ở đây; chưa nối thì nói thẳng và hướng người dùng sang đường
 * "quản trị viên đặt lại mật khẩu" (PATCH /users/:id) vốn có thật.
 *
 * Giá trị hợp lệ: "none" (mặc định) | "console" (chỉ dùng khi phát triển) | tên kênh
 * mà đơn vị tự nối thêm vào chỗ đánh dấu trong POST /auth/password-reset/request.
 */
const OTP_DELIVERY = (process.env.OTP_DELIVERY || (IS_PRODUCTION ? "none" : "console")).trim();
const OTP_DELIVERY_ENABLED = OTP_DELIVERY !== "none";

// Chặn các header lộ thông tin và bật các header bảo mật tiêu chuẩn
app.disable("x-powered-by");
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

// CORS theo danh sách cho phép thay vì mở cho mọi nguồn
// 5174 là cổng của chế độ OCR demo (run.bat/run.sh tách cổng để chạy song song với
// bản OCR thật ở 5173). Thiếu nó thì mọi lời gọi API từ bản demo bị CORS chặn, và
// triệu chứng nhìn ra chẳng liên quan gì tới CORS: ô chọn người nhận và phòng ban
// TRỐNG TRƠN, không lỗi nào hiện lên, nên trông hệt như hệ thống chưa có dữ liệu.
//
// 127.0.0.1 khai riêng vì trình duyệt coi nó là nguồn KHÁC với localhost.
const ALLOWED_ORIGINS = new Set(
  (process.env.CORS_ORIGINS
    || "http://localhost:5173,http://localhost:5174,http://localhost:4173,"
     + "http://127.0.0.1:5173,http://127.0.0.1:5174,http://127.0.0.1:4173")
    .split(",").map(origin => origin.trim()).filter(Boolean),
);
app.use(cors({
  origin(origin, callback) {
    if (!origin || ALLOWED_ORIGINS.has(origin)) return callback(null, true);
    callback(new Error(`Nguồn không được phép: ${origin}`));
  },
  credentials: true,
  // Mặc định CORS chỉ cho JavaScript đọc vài header cơ bản; hai header dưới đây
  // mang dữ liệu nghiệp vụ (tổng số bản ghi để phân trang, kết quả đối chiếu
  // checksum tệp) nên phải khai báo, nếu không trình duyệt trả về null im lặng.
  exposedHeaders: ["X-Total-Count", "X-Checksum-Match"],
}));
// Nguồn không nằm trong allowlist: trả 403 rõ ràng thay vì lỗi 500
app.use((error, _req, res, next) => {
  if (error?.message?.startsWith("Nguồn không được phép")) {
    return res.status(403).json({ error: error.message });
  }
  next(error);
});
// Công văn đi kèm toàn văn OCR, bản thô, và bố cục chi tiết (toạ độ từng khối,
// từng dòng cho nhiều trang). Trên tệp PDF nhiều trang, phần bố cục OcrLayout
// một mình có thể vượt 10 MB vì mỗi trang mang hàng chục khối có text + bbox +
// mảng lines[]. Giới hạn 10 MB cũ khiến Express trả 413 "Payload Too Large" —
// và ở giao diện hiện lên cùng lúc hai lỗi mâu thuẫn: "Không ghi được vào sổ"
// và "Payload Too Large", trong khi dữ liệu hoàn toàn hợp lệ.
//
// 50 MB đủ cho tệp scan hành chính dày nhất (thường dưới 30 trang), vẫn nhỏ hơn
// trần multer (200 MB) và nginx (210 MB). Giới hạn thật cho tệp đính kèm nằm ở
// multer và cấu hình `max_file_size_mb` bên dưới; chỗ này chỉ cần chứa JSON
// metadata + toàn văn + bố cục.
const GIOI_HAN_JSON_MB = 50;
// Ghi mọi phản hồi lỗi kèm lý do, và trả lỗi đọc body bằng câu tiếng Việt —
// xem phanHoiLoi.js.
app.use(ghiLogPhanHoiLoi());
app.use(express.json({ limit: `${GIOI_HAN_JSON_MB}mb` }));
app.use(xuLyLoiDocBody(GIOI_HAN_JSON_MB));

// Chỉ tin header X-Forwarded-For khi thực sự có proxy tin cậy đứng trước (nginx ở
// bản triển khai). Chạy trực tiếp mà vẫn tin header thì ai cũng đổi được IP giả để
// vượt giới hạn tần suất — đã tái hiện: 8 yêu cầu OTP với 8 IP giả đều lọt.
const TRUST_PROXY = process.env.TRUST_PROXY ?? (IS_PRODUCTION ? "1" : "false");
app.set("trust proxy", TRUST_PROXY === "false" ? false : Number(TRUST_PROXY) || TRUST_PROXY);

// Giới hạn tần suất: chặn dò mật khẩu và spam yêu cầu OTP
// Ngưỡng nới được qua biến môi trường để bộ kiểm thử đầu-cuối (nhiều lượt đăng nhập
// từ cùng một IP) không tự chặn chính nó. Mặc định vẫn là mức chặt của production.
// Trần số lần đăng nhập theo địa chỉ IP.
//
// Sau khi bỏ mã xác nhận tự viết, đây là MỘT TRONG HAI lớp còn lại chặn dò tài
// khoản — lớp kia là khoá tài khoản theo `failed_login_count`/`locked_until` ở
// tuyến đăng nhập bên dưới. Trần theo IP chặn quét rộng nhiều tài khoản từ một
// máy; khoá tài khoản chặn dò dai một tài khoản từ nhiều máy. Thiếu một trong hai
// là hở một hướng, nên đừng nới cái nào mà không nhìn cái kia.
//
// Nâng trần để chạy bộ kiểm thử thì đặt biến môi trường, đừng sửa số này.
// ĐẶT 0 ĐỂ TẮT HẲN TRẦN — chỉ dùng cho máy phát triển.
//
// Khi phát triển, một người tự thử đi thử lại vài chục lần là chuyện bình thường,
// và bị khoá 15 phút giữa lúc đang sửa thì mất cả mạch việc. Trên máy đó, thứ chặn
// dò tài khoản vẫn còn nguyên một lớp: khoá tài khoản theo failed_login_count.
//
// `Number(...) || 20` KHÔNG dùng được ở đây: 0 là giá trị giả nên nó âm thầm nhảy
// về 20, tức đặt 0 xong vẫn bị chặn mà không hiểu vì sao. Phải phân biệt "không đặt"
// với "đặt bằng 0".
const LOGIN_RATE_LIMIT = process.env.LOGIN_RATE_LIMIT === undefined || process.env.LOGIN_RATE_LIMIT === ""
  ? 20
  : Number(process.env.LOGIN_RATE_LIMIT);

/** Khóa đếm tần suất: IP đã được Express giải theo cấu hình trust proxy ở trên */
const rateKey = req => req.ip || req.socket?.remoteAddress || "unknown";

// Tắt trần thì KHÔNG gắn bộ đếm nào cả, và nói to lên một câu lúc khởi động. Một
// lớp bảo vệ bị tắt mà im lặng thì đến lúc nó vắng mặt trên bản chạy thật cũng
// chẳng ai nhận ra.
const loginLimiter = LOGIN_RATE_LIMIT > 0
  ? rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: LOGIN_RATE_LIMIT,
    keyGenerator: rateKey,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Quá nhiều lần thử đăng nhập từ địa chỉ này. Vui lòng thử lại sau 15 phút." },
  })
  : (req, res, next) => next();
if (LOGIN_RATE_LIMIT <= 0) {
  console.warn("[api] LOGIN_RATE_LIMIT=0 — ĐÃ TẮT trần đăng nhập theo địa chỉ IP.");
  console.warn("[api] Chỉ dùng cho máy phát triển. Bản chạy thật phải để giá trị dương.");
}
const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  keyGenerator: rateKey,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Quá nhiều yêu cầu mã xác thực. Vui lòng thử lại sau." },
});
const apiLimiter = rateLimit({ windowMs: 60 * 1000, limit: 600, keyGenerator: rateKey, standardHeaders: "draft-7", legacyHeaders: false });
app.use("/documents", apiLimiter);
app.use("/audit-logs", apiLimiter);

const ROLE_BY_USERNAME = {
  admin: "admin",
  vtdv: "vtdv",
  vtpb: "vtpb",
  truongphong: "tp",
  lanhdao: "ld",
  chuyenvien: "cv",
};

/**
 * Sinh `app_id` cho một hàng nhật ký.
 *
 * `audit_logs.app_id` là UNIQUE, nên khóa chỉ gồm mốc mili-giây là không đủ: hai
 * thao tác rơi vào cùng mili-giây sẽ đụng khóa. Với những câu INSERT nằm trong
 * giao dịch nghiệp vụ (xóa dự thảo, đổi cấu hình, đổi phân quyền) thì đụng khóa
 * kéo theo rollback cả thao tác — người dùng mất việc chỉ vì trùng nhật ký.
 * Phần ngẫu nhiên phía sau khử va chạm đó; giữ mốc thời gian ở đầu để id vẫn đọc
 * được và vẫn sắp xếp thô theo thời gian khi soi trực tiếp trong database.
 */
/**
 * Địa chỉ IP thật của người gọi.
 *
 * Máy chủ chạy sau nginx nên req.ip là địa chỉ của chính nginx; IP gốc nằm ở
 * X-Forwarded-For, phần tử ĐẦU TIÊN (các phần tử sau là chuỗi proxy trung gian
 * và do bên ngoài đặt nên không tin được).
 */
function diaChiIp(req) {
  if (!req) return null;
  const chuyenTiep = req.headers?.["x-forwarded-for"];
  const dau = typeof chuyenTiep === "string" ? chuyenTiep.split(",")[0].trim() : "";
  return dau || req.ip || null;
}

function maAuditMoi(prefix) {
  return `audit-${prefix}-${Date.now()}-${randomUUID().slice(0, 8)}`;
}

/**
 * Ghi một thông báo TỪ MÁY CHỦ, cùng hình dạng với thông báo giao diện gửi qua
 * POST /notifications, để GET /notifications trả về như nhau.
 *
 * VÌ SAO CẦN: các tuyến nghiệp vụ chạy trọn ở máy chủ (gia hạn, chuyển phòng...) không
 * đi qua bộ sinh thông báo của trình duyệt, nên người liên quan không hề biết. Đo
 * được: chuyên viên xin gia hạn, trưởng phòng duyệt, chuyên viên không nhận được gì
 * (List bug P2 #20). Lỗi ghi thông báo không được làm hỏng nghiệp vụ chính, nên nuốt.
 */
async function ghiThongBao({ recipientRole, recipientName, recipientDept, type = "system", title, message, target }) {
  const luc = Date.now();
  try {
    await query(
      `INSERT INTO notifications (app_id, created_at, time_label, recipient_role, recipient_name,
                                  recipient_dept, notification_type, app_type, title, message,
                                  target_path, is_read)
       VALUES ($1, to_timestamp($2 / 1000.0),
               to_char(to_timestamp($2 / 1000.0) AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI'),
               $3, $4, $5, $6, $7, $8, $9, $10, false)`,
      [`notif-${luc}-${randomUUID().slice(0, 8)}`, luc, recipientRole, recipientName || null,
       recipientDept || null, NOTIFICATION_TYPE_MAP[type] || "INFO", type, title, message || null, target || null],
    );
  } catch (error) {
    console.warn("[notifications] Không ghi được thông báo:", error.message);
  }
}

/** Vai trò ứng dụng của một người theo họ tên; không tìm thấy thì null. */
async function vaiTroTheoTen(hoTen) {
  if (!hoTen) return null;
  const kq = await query(
    `SELECT r.code FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id
      WHERE u.full_name = $1 AND u.is_active LIMIT 1`, [hoTen]).catch(() => ({ rows: [] }));
  return kq.rows[0] ? (APP_ROLE_BY_ROLE_CODE[kq.rows[0].code] || null) : null;
}

// ---------------------------------------------------------------- Xác thực
/**
 * Các tuyến vẫn mở khi tài khoản đang nợ việc đổi mật khẩu.
 *
 * Đúng ba tuyến, không hơn: xem mình là ai, đổi mật khẩu, đăng xuất. Thêm bất kỳ
 * tuyến nào vào đây là mở lại đúng lỗ vừa bịt.
 */
const TUYEN_MO_KHI_NO_MAT_KHAU = new Set(["/auth/me", "/auth/change-password", "/auth/logout"]);

/**
 * Mã đi kèm mọi 401 "phải đăng nhập lại", để giao diện KHÔNG phải đoán theo câu chữ.
 *
 * 401 không đồng nghĩa hết phiên: đăng nhập sai mật khẩu và đổi mật khẩu sai mật
 * khẩu hiện tại cũng trả 401, mà hai chỗ đó người dùng đang ngồi ngay trước ô nhập,
 * đá họ ra màn đăng nhập là sai. Chỉ hai nhánh trong `authenticate` mới mang mã này.
 */
const MA_LOI_PHIEN_HET_HAN = "PHIEN_HET_HAN";

function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: "Chưa đăng nhập", maLoi: MA_LOI_PHIEN_HET_HAN });
  }
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    // CHỐT Ở MÁY CHỦ, không chỉ ở giao diện.
    //
    // Tài khoản còn nợ việc đổi mật khẩu thì mọi tuyến đều đóng, trừ đúng ba tuyến
    // cần để đổi. Chặn bằng cách giấu màn hình thì gọi thẳng API là lách được — mà
    // mật khẩu đang nợ chính là mật khẩu người khác đã biết, nên lách được nghĩa là
    // chốt này không tồn tại.
    if (req.user.mustChangePassword && !TUYEN_MO_KHI_NO_MAT_KHAU.has(req.path)) {
      return res.status(403).json({
        error: "Phải đổi mật khẩu trước khi dùng tiếp",
        maLoi: "PHAI_DOI_MAT_KHAU",
      });
    }
    next();
  } catch {
    // Câu này có thể hiện nguyên trên màn hình người dùng, nên nói bằng lời của họ:
    // "phiên" chứ không phải "token" — họ không cầm token nào cả.
    res.status(401).json({
      error: "Phiên làm việc đã hết hạn, vui lòng đăng nhập lại",
      maLoi: MA_LOI_PHIEN_HET_HAN,
    });
  }
}

/**
 * Bản lược đồ đang chạy, đọc một lần lúc khởi động.
 *
 * Không tra database ở mỗi lần gọi /health: tuyến này được bộ theo dõi gọi liên
 * tục, và một truy vấn thừa mỗi lần chỉ để đọc một giá trị không đổi là lãng phí.
 */
let banLuocDo = null;

app.get("/health", async (_req, res) => {
  try {
    const result = await query("SELECT count(*)::int AS documents FROM documents");
    res.json({
      status: "ok",
      database: "connected",
      documents: result.rows[0].documents,
      // Giao diện đọc cờ này để không mở một luồng khôi phục mật khẩu mà bản cài
      // hiện tại không thể hoàn thành (chưa nối cổng SMS/email nào).
      passwordResetOtp: OTP_DELIVERY_ENABLED,
      // Bản lược đồ đang chạy. Có nó thì đối chiếu được giữa máy phát triển và máy
      // thật mà không phải đọc từng bảng ra rồi đoán — đúng câu hỏi đầu tiên khi
      // một lỗi chỉ xảy ra ở một nơi.
      luocDo: banLuocDo,
      // Kho CA gốc: vận hành phải NHÌN ĐƯỢC nó có nạp không. Kho rỗng thì mọi chữ
      // ký của cơ quan nhà nước tụt về "chưa xác định tin cậy" mà không báo lỗi gì —
      // một sự thoái lui âm thầm, đúng kiểu không ai phát hiện cho tới khi có người
      // hỏi vì sao công văn thật lại không hiện là tin cậy.
      khoCA: moTaKho(),
    });
  } catch (error) {
    res.status(503).json({ status: "error", message: error.message });
  }
});

app.post("/auth/login", loginLimiter, async (req, res) => {
  const { username, password } = req.body || {};
  const ip = clientIp(req);
  if (!username || !password) return res.status(400).json({ error: "Thiếu tên đăng nhập hoặc mật khẩu" });
  try {
    const result = await query(
      `SELECT u.id, u.username, u.password_hash, u.full_name, u.email, u.phone, u.is_active,
              u.failed_login_count, u.locked_until, u.last_login_at, u.must_change_password,
              d.name AS department_name, r.code AS role_code
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id
       WHERE lower(u.username) = lower($1)`,
      [username],
    );
    const user = result.rows[0];

    // Tài khoản đang bị khóa tạm thời do dò mật khẩu
    const lockedMinutes = lockRemainingMinutes(user);
    if (lockedMinutes > 0) {
      await recordLoginAttempt(username, ip, false, "LOCKED");
      return res.status(423).json({ error: `Tài khoản đang tạm khóa. Vui lòng thử lại sau ${lockedMinutes} phút.` });
    }

    // So sánh bcrypt phía server — mật khẩu thô không bao giờ rời khỏi request
    const passwordOk = user && user.is_active && bcrypt.compareSync(password, user.password_hash);
    if (!passwordOk) {
      if (user?.is_active) {
        const state = await registerFailedLogin(user.id);
        await recordLoginAttempt(username, ip, false, "WRONG_PASSWORD");
        if (state?.locked_until && new Date(state.locked_until).getTime() > Date.now()) {
          return res.status(423).json({ error: "Sai mật khẩu quá số lần cho phép. Tài khoản đã bị tạm khóa." });
        }
      } else {
        await recordLoginAttempt(username, ip, false, user ? "INACTIVE" : "UNKNOWN_USER");
      }
      // Thông báo chung, không tiết lộ tài khoản có tồn tại hay không
      return res.status(401).json({ error: "Tên đăng nhập hoặc mật khẩu không đúng" });
    }
    await clearFailedLogins(user.id);
    await recordLoginAttempt(username, ip, true, null);
    // Ghi mốc đăng nhập thật để màn Hồ sơ không phải hiển thị ngày viết cứng
    const previousLogin = user.last_login_at;
    await query("UPDATE users SET last_login_at = now() WHERE id = $1", [user.id]).catch(() => {});
    // Vai trò lấy từ bảng user_roles — tài khoản admin tạo mới cũng đăng nhập đúng vai trò
    const role = APP_ROLE_BY_ROLE_CODE[user.role_code] || ROLE_BY_USERNAME[user.username.toLowerCase()] || "cv";
    // Phòng ban nằm trong token để mọi kiểm tra phân quyền phía server đều biết
    // người gọi thuộc phòng nào, không phải truy vấn lại ở từng endpoint
    const token = jwt.sign(
      {
        sub: user.id, username: user.username, role, name: user.full_name, dept: user.department_name,
        // Cờ nằm TRONG thẻ để authenticate chặn được ngay, khỏi phải hỏi database ở
        // mỗi lượt gọi. Đổi xong thì cấp thẻ mới — xem /auth/change-password.
        mustChangePassword: user.must_change_password === true,
      },
      JWT_SECRET,
      { expiresIn: TOKEN_TTL },
    );
    res.json({
      token,
      user: {
        id: user.id, username: user.username, role,
        name: user.full_name, email: user.email, phone: user.phone,
        dept: user.department_name,
        lastLogin: previousLogin,
        mustChangePassword: user.must_change_password === true,
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/auth/me", authenticate, (req, res) => res.json({ user: req.user }));

/**
 * Người đang đăng nhập tự đổi mật khẩu.
 * Bắt buộc nhập đúng mật khẩu hiện tại — nếu không, ai mượn được phiên đang mở là
 * chiếm luôn tài khoản. Trước đây màn Cài đặt báo "Đã lưu" mà không gọi API nào.
 */
app.post("/auth/change-password", authenticate, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: "Thiếu mật khẩu hiện tại hoặc mật khẩu mới" });
  }
  const policyError = validatePassword(newPassword);
  if (policyError) return res.status(400).json({ error: policyError });
  if (currentPassword === newPassword) {
    return res.status(400).json({ error: "Mật khẩu mới phải khác mật khẩu hiện tại" });
  }

  try {
    const found = await query("SELECT id, password_hash FROM users WHERE id = $1 AND is_active", [req.user.sub]);
    const user = found.rows[0];
    if (!user) return res.status(404).json({ error: "Không tìm thấy tài khoản" });

    if (!bcrypt.compareSync(currentPassword, user.password_hash)) {
      await recordSecurityAudit(req.user, req.user.username, "Đổi mật khẩu thất bại: sai mật khẩu hiện tại", req);
      return res.status(401).json({ error: "Mật khẩu hiện tại không đúng" });
    }

    await query(
      "UPDATE users SET password_hash = $1, password_changed_at = now(), failed_login_count = 0, "
      + "locked_until = NULL, must_change_password = false WHERE id = $2",
      [bcrypt.hashSync(newPassword, 10), user.id],
    );
    await query(
      `INSERT INTO audit_logs (app_id, timestamp_text, sort_key, actor_name, role_label, action,
                               entity_type, entity_id, detail, status, user_id, ip_address)
       VALUES ($1, to_char(now(), 'HH24:MI:SS DD/MM/YYYY'), $2, $3, $4, 'PASSWORD_CHANGE', 'USER', $5, $6, 'success', $7, $8)`,
      [maAuditMoi("pwd"), Date.now(), req.user.name || req.user.username, req.user.role,
       req.user.username, "Người dùng tự đổi mật khẩu",
       req.user?.sub || null, diaChiIp(req)],
    ).catch(() => {});

    // CẤP THẺ MỚI, không bắt đăng nhập lại.
    //
    // Cờ mustChangePassword nằm trong thẻ, nên thẻ đang cầm vẫn mang giá trị CŨ là
    // true. Không cấp thẻ mới thì người vừa đổi mật khẩu xong vẫn bị chặn ở mọi
    // tuyến — đổi đúng rồi mà hệ thống vẫn bảo phải đổi, không có đường ra.
    const theMoi = jwt.sign(
      {
        sub: req.user.sub, username: req.user.username, role: req.user.role,
        name: req.user.name, dept: req.user.dept, mustChangePassword: false,
      },
      JWT_SECRET,
      { expiresIn: TOKEN_TTL },
    );
    res.json({
      ok: true,
      token: theMoi,
      message: "Đã đổi mật khẩu. Lần đăng nhập sau dùng mật khẩu mới.",
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Người dùng tự cập nhật hồ sơ của mình.
 *
 * Chỉ cho sửa các trường liên hệ; họ tên, vai trò và phòng ban do quản trị viên đặt
 * vì chúng quyết định thẩm quyền nghiệp vụ. Trước đây màn Hồ sơ báo "đã cập nhật"
 * nhưng F5 là mất vì không có endpoint nào để ghi.
 */
app.patch("/auth/me", authenticate, async (req, res) => {
  const { email, phone } = req.body || {};
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return res.status(400).json({ error: "Email không đúng định dạng" });
  }
  if (phone && !/^[0-9\s.+-]{9,15}$/.test(phone)) {
    return res.status(400).json({ error: "Số điện thoại phải có 9–15 chữ số" });
  }
  try {
    const updated = await query(
      `UPDATE users SET email = COALESCE($1, email), phone = COALESCE($2, phone), updated_at = now()
       WHERE id = $3 RETURNING username, full_name, email, phone`,
      [email || null, phone || null, req.user.sub],
    );
    if (updated.rowCount === 0) return res.status(404).json({ error: "Không tìm thấy tài khoản" });
    const row = updated.rows[0];
    res.json({ username: row.username, name: row.full_name, email: row.email, phone: row.phone });
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ error: "Email này đã có tài khoản khác dùng" });
    res.status(500).json({ error: error.message });
  }
});

/**
 * Lịch sử đăng nhập gần đây của chính người dùng — đọc từ bảng `login_attempts`.
 * Màn Cài đặt trước đây hiển thị một danh sách viết cứng trong mã nguồn.
 */
app.get("/auth/login-history", authenticate, async (req, res) => {
  try {
    const result = await query(
      `SELECT created_at, ip_address, succeeded, reason
       FROM login_attempts WHERE lower(username) = lower($1)
       ORDER BY created_at DESC LIMIT 20`,
      [req.user.username],
    );
    res.json(result.rows.map(row => ({
      at: row.created_at,
      ip: row.ip_address ? String(row.ip_address) : null,
      success: row.succeeded,
      reason: row.reason || null,
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ------------------------------------------------- Khôi phục mật khẩu bằng OTP
/**
 * Bước 1: yêu cầu mã xác thực.
 * Trả về cùng một thông báo dù tài khoản có tồn tại hay không (chống dò tài khoản).
 * Mã OTP KHÔNG nằm trong response — được gửi qua kênh riêng (SMS/email).
 */
app.post("/auth/password-reset/request", otpLimiter, async (req, res) => {
  const { username } = req.body || {};
  const genericResponse = {
    ok: true,
    message: `Nếu tài khoản tồn tại, mã xác thực đã được gửi tới số điện thoại/email đã đăng ký. Mã có hiệu lực ${OTP_TTL_MINUTES} phút.`,
  };
  // Chưa nối kênh gửi thì không sinh mã: phát một mã mà không ai nhận được chỉ để
  // giao diện chạy tiếp sang bước sau là một luồng cụt được ngụy trang.
  if (!OTP_DELIVERY_ENABLED) {
    return res.status(503).json({
      error: "Hệ thống chưa nối cổng gửi SMS/email nên không thể phát mã xác thực. "
        + "Liên hệ quản trị viên để được đặt lại mật khẩu.",
    });
  }
  if (!username) return res.status(400).json({ error: "Thiếu tên đăng nhập" });
  try {
    const result = await query(
      "SELECT id, username, phone, email FROM users WHERE lower(username) = lower($1) AND is_active",
      [username],
    );
    const user = result.rows[0];
    if (!user) return res.json(genericResponse);

    const otp = await createPasswordResetToken(user.id, clientIp(req));
    // Điểm tích hợp cổng SMS/email của đơn vị. Ở môi trường phát triển, ghi ra log
    // máy chủ để kiểm thử; production chỉ gửi qua kênh riêng, không lộ ra client.
    if (IS_PRODUCTION) {
      console.log(`[auth] Đã phát hành OTP khôi phục mật khẩu cho ${user.username} (không ghi mã ra log)`);
    } else {
      console.log(`[auth][dev] OTP cho ${user.username}: ${otp}`);
    }
    res.json(genericResponse);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Bước 2: xác thực OTP và đặt lại mật khẩu */
app.post("/auth/password-reset/confirm", otpLimiter, async (req, res) => {
  const { username, otp, newPassword } = req.body || {};
  if (!username || !otp || !newPassword) {
    return res.status(400).json({ error: "Thiếu tên đăng nhập, mã xác thực hoặc mật khẩu mới" });
  }
  const policyError = validatePassword(newPassword);
  if (policyError) return res.status(400).json({ error: policyError });

  try {
    const result = await query(
      "SELECT id FROM users WHERE lower(username) = lower($1) AND is_active",
      [username],
    );
    const user = result.rows[0];
    if (!user) return res.status(400).json({ error: "Mã xác thực không đúng" });

    const verification = await verifyPasswordResetToken(user.id, otp);
    if (!verification.ok) return res.status(400).json({ error: verification.reason });

    await query(
      `UPDATE users SET password_hash = $2, password_changed_at = now(),
                        failed_login_count = 0, locked_until = NULL, updated_at = now()
       WHERE id = $1`,
      [user.id, bcrypt.hashSync(String(newPassword), 10)],
    );
    await recordLoginAttempt(username, clientIp(req), true, "PASSWORD_RESET");
    res.json({ ok: true, message: "Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới." });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --------------------------------------------------------- Quản lý người dùng
const ROLE_CODE_BY_APP_ROLE = { admin: "ADMIN", vtdv: "VTDV", vtpb: "VTPB", tp: "TP", ld: "LD", cv: "CV" };
const APP_ROLE_BY_ROLE_CODE = Object.fromEntries(Object.entries(ROLE_CODE_BY_APP_ROLE).map(([k, v]) => [v, k]));

function mapUserRow(row) {
  return {
    id: row.id,
    username: row.username,
    name: row.full_name,
    email: row.email,
    phone: row.phone,
    dept: row.department_name || null,
    departmentId: row.department_id,
    role: APP_ROLE_BY_ROLE_CODE[row.role_code] || "cv",
    isActive: row.is_active,
    createdAt: row.created_at,
    // Cột này vốn đã có thật (users.last_login_at, cập nhật ở clearFailedLogins)
    // nhưng không được chọn ra, nên cột "Đăng nhập gần nhất" của màn quản trị
    // hiển thị "—" cho mọi tài khoản.
    lastLoginAt: row.last_login_at,
  };
}

const USER_SELECT = `
  SELECT u.id, u.username, u.full_name, u.email, u.phone, u.is_active, u.created_at,
         u.last_login_at, u.department_id, d.name AS department_name, r.code AS role_code
  FROM users u
  LEFT JOIN departments d ON d.id = u.department_id
  LEFT JOIN user_roles ur ON ur.user_id = u.id
  LEFT JOIN roles r ON r.id = ur.role_id`;

app.get("/users", authenticate, requireRole("admin"), requirePermission("users.manage"), async (_req, res) => {
  try {
    const result = await query(`${USER_SELECT} ORDER BY u.created_at`);
    res.json(result.rows.map(mapUserRow));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Quản lý phòng ban — nguồn sự thật duy nhất là bảng `departments`.
 * Trước đây màn quản trị lưu phòng ban vào localStorage của riêng máy admin, nên
 * thêm phòng xong thì form tạo tài khoản không thấy, và ba nơi trong hệ thống dùng
 * ba danh sách tên khác nhau.
 */
app.post("/departments", authenticate, requireRole("admin"), requirePermission("departments.manage"), async (req, res) => {
  const { code, name, description, type, email, phone, extension, address, establishedDate, functions,
          managerUserId } = req.body || {};
  if (!code?.trim() || !name?.trim()) return res.status(400).json({ error: "Thiếu mã hoặc tên phòng ban" });
  try {
    const created = await query(
      `INSERT INTO departments (code, name, description, is_active, dept_type, email, phone,
                                extension, address, established_date, functions, manager_user_id)
       VALUES ($1, $2, $3, true, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id, code, name`,
      [code.trim().toUpperCase(), name.trim(), description || null, type || null, email || null,
       phone || null, extension || null, address || null, establishedDate || null,
       Array.isArray(functions) ? functions : null, managerUserId || null],
    );
    res.status(201).json(created.rows[0]);
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ error: `Mã phòng ban "${code}" đã tồn tại` });
    res.status(500).json({ error: error.message });
  }
});

app.patch("/departments/:id", authenticate, requireRole("admin"), requirePermission("departments.manage"), async (req, res) => {
  const { name, description, isActive, type, email, phone, extension, address, establishedDate, functions,
          managerUserId } = req.body || {};
  try {
    const updated = await query(
      // `manager_user_id` nhận cả chuỗi rỗng để GỠ trưởng phòng: dùng COALESCE như
      // các cột khác thì không bao giờ xóa được người phụ trách đã đặt nhầm.
      `UPDATE departments SET
         name = COALESCE($1, name),
         description = COALESCE($2, description),
         is_active = COALESCE($3, is_active),
         dept_type = COALESCE($5, dept_type),
         email = COALESCE($6, email),
         phone = COALESCE($7, phone),
         extension = COALESCE($8, extension),
         address = COALESCE($9, address),
         established_date = COALESCE($10, established_date),
         functions = COALESCE($11, functions),
         manager_user_id = CASE WHEN $12::text IS NULL THEN manager_user_id
                                WHEN $12 = '' THEN NULL ELSE $12::uuid END
       WHERE id = $4 RETURNING id, code, name, is_active`,
      [name || null, description || null, typeof isActive === "boolean" ? isActive : null, req.params.id,
       type || null, email || null, phone || null, extension || null, address || null,
       establishedDate || null, Array.isArray(functions) ? functions : null,
       // `== null` chứ không phải `=== undefined`: client gửi `managerUserId: null`
       // thì `String(null)` ra chuỗi "null", lọt xuống nhánh `$12::uuid` và làm cả
       // câu UPDATE văng lỗi cú pháp uuid. Không gửi / gửi null = giữ nguyên,
       // gửi chuỗi rỗng = gỡ trưởng phòng.
       managerUserId == null ? null : String(managerUserId)],
    );
    if (updated.rowCount === 0) return res.status(404).json({ error: "Không tìm thấy phòng ban" });
    res.json(updated.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Vô hiệu hóa phòng ban — không xóa cứng vì hồ sơ cũ còn tham chiếu tên phòng */
app.delete("/departments/:id", authenticate, requireRole("admin"), requirePermission("departments.manage"), async (req, res) => {
  try {
    const inUse = await query(
      "SELECT count(*)::int AS total FROM users WHERE department_id = $1 AND is_active", [req.params.id],
    );
    if (inUse.rows[0].total > 0) {
      return res.status(409).json({
        error: `Phòng ban còn ${inUse.rows[0].total} tài khoản đang hoạt động — chuyển họ sang phòng khác trước`,
      });
    }
    const updated = await query(
      "UPDATE departments SET is_active = false WHERE id = $1 RETURNING id", [req.params.id],
    );
    if (updated.rowCount === 0) return res.status(404).json({ error: "Không tìm thấy phòng ban" });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Danh bạ cán bộ dùng cho nghiệp vụ: phân công xử lý, chọn người ký, ủy quyền.
 *
 * Khác `/users` (chỉ quản trị viên, trả đầy đủ hồ sơ): endpoint này mở cho mọi vai
 * trò nghiệp vụ nhưng chỉ trả họ tên, vai trò và phòng ban — đúng những gì đồng
 * nghiệp vốn đã thấy trên luồng xử lý. Có endpoint này thì giao diện không phải
 * viết cứng danh sách tên nữa.
 */
app.get("/directory", authenticate, async (_req, res) => {
  try {
    const result = await query(
      `SELECT u.id, u.username, u.full_name, u.email, u.phone,
              d.name AS department_name, r.code AS role_code
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id
       WHERE u.is_active
       ORDER BY d.name NULLS LAST, u.full_name`,
    );
    res.json(result.rows.map(row => ({
      id: row.id,
      username: row.username,
      name: row.full_name,
      // Email/điện thoại công vụ: hai cột "Email"/"Điện thoại" ở bảng thành viên
      // phòng ban luôn trống vì endpoint này không trả về chúng.
      email: row.email || null,
      phone: row.phone || null,
      role: APP_ROLE_BY_ROLE_CODE[row.role_code] || null,
      dept: row.department_name || null,
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/departments", authenticate, async (_req, res) => {
  try {
    const result = await query(
      `SELECT d.id, d.code, d.name, d.description, d.is_active, d.dept_type, d.email, d.phone,
              d.extension, d.address, d.established_date, d.functions, d.manager_user_id,
              (SELECT count(*)::int FROM users u WHERE u.department_id = d.id AND u.is_active) AS member_count
       FROM departments d ORDER BY d.name`,
    );
    res.json(result.rows.map(row => ({
      id: row.id, code: row.code, name: row.name,
      description: row.description || "", isActive: row.is_active,
      type: row.dept_type || "Chuyên môn",
      email: row.email || "", phone: row.phone || "", extension: row.extension || "",
      address: row.address || "", establishedDate: row.established_date || "",
      functions: row.functions || [],
      // Trưởng phòng do quản trị viên chỉ định (cột đã có sẵn trong schema).
      // Trước đây ô "Trưởng phòng" trên giao diện nhập xong bị vứt vì payload
      // không mang trường nào cho nó.
      managerUserId: row.manager_user_id || "",
      memberCount: row.member_count,
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Tạo tài khoản mới — mật khẩu băm bcrypt, gán vai trò, dùng đăng nhập được ngay */
app.post("/users", authenticate, requireRole("admin"), requirePermission("users.manage"), async (req, res) => {
  const { username, password, name, email, phone, role, departmentId } = req.body || {};
  if (!username || !password || !name || !role) {
    return res.status(400).json({ error: "Thiếu tên đăng nhập, mật khẩu, họ tên hoặc vai trò" });
  }
  if (!ROLE_CODE_BY_APP_ROLE[role]) return res.status(400).json({ error: `Vai trò không hợp lệ: ${role}` });
  if (String(password).length < 6) return res.status(400).json({ error: "Mật khẩu tối thiểu 6 ký tự" });

  try {
    const created = await withTransaction(async client => {
      const passwordHash = bcrypt.hashSync(String(password), 10);
      const insert = await client.query(
        // must_change_password = true: mật khẩu này do quản trị viên đặt để bàn giao,
        // nên nó đã đi qua tay người khác. Chủ tài khoản phải đổi trước khi làm bất
        // cứ việc gì, nếu không mọi thao tác dưới tên họ đều không quy được trách
        // nhiệm cho ai.
        `INSERT INTO users (username, password_hash, full_name, email, phone, department_id,
                            must_change_password)
         VALUES ($1, $2, $3, $4, $5, $6, true) RETURNING id`,
        [username.trim(), passwordHash, name.trim(), email || null, phone || null, departmentId || null],
      );
      const userId = insert.rows[0].id;
      await client.query(
        `INSERT INTO user_roles (user_id, role_id, granted_by)
         VALUES ($1, (SELECT id FROM roles WHERE code = $2), $3)`,
        [userId, ROLE_CODE_BY_APP_ROLE[role], req.user.sub],
      );
      return userId;
    });
    const result = await query(`${USER_SELECT} WHERE u.id = $1`, [created]);
    res.status(201).json(mapUserRow(result.rows[0]));
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ error: "Tên đăng nhập hoặc email đã tồn tại" });
    res.status(500).json({ error: error.message });
  }
});

app.patch("/users/:id", authenticate, requireRole("admin"), requirePermission("users.manage"), async (req, res) => {
  const { name, email, phone, role, departmentId, isActive, password } = req.body || {};
  try {
    await withTransaction(async client => {
      await client.query(
        `UPDATE users SET
           full_name = COALESCE($2, full_name),
           email = COALESCE($3, email),
           phone = COALESCE($4, phone),
           department_id = COALESCE($5, department_id),
           is_active = COALESCE($6, is_active),
           password_hash = COALESCE($7, password_hash),
           -- Quản trị viên đặt lại mật khẩu hộ cũng là mật khẩu người khác biết, y
           -- hệt lúc tạo tài khoản. Đặt lại xong mà không bắt đổi thì chỉ cần một
           -- lần "quên mật khẩu" là quay về đúng cảnh cũ.
           -- Chỉ bật khi lần này CÓ đổi mật khẩu; sửa tên hay phòng ban thì không.
           must_change_password = CASE WHEN $7 IS NULL THEN must_change_password ELSE true END,
           updated_at = now()
         WHERE id = $1`,
        [req.params.id, name || null, email || null, phone || null, departmentId || null,
         typeof isActive === "boolean" ? isActive : null,
         password ? bcrypt.hashSync(String(password), 10) : null],
      );
      if (role && ROLE_CODE_BY_APP_ROLE[role]) {
        await client.query("DELETE FROM user_roles WHERE user_id = $1", [req.params.id]);
        await client.query(
          `INSERT INTO user_roles (user_id, role_id, granted_by)
           VALUES ($1, (SELECT id FROM roles WHERE code = $2), $3)`,
          [req.params.id, ROLE_CODE_BY_APP_ROLE[role], req.user.sub],
        );
      }
    });
    const result = await query(`${USER_SELECT} WHERE u.id = $1`, [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: "Không tìm thấy người dùng" });
    res.json(mapUserRow(result.rows[0]));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Khóa tài khoản (soft delete) — không xóa cứng để giữ dấu vết nghiệp vụ */
app.delete("/users/:id", authenticate, requireRole("admin"), requirePermission("users.manage"), async (req, res) => {
  try {
    if (req.params.id === req.user.sub) {
      return res.status(400).json({ error: "Không thể tự khóa tài khoản đang đăng nhập" });
    }
    await query("UPDATE users SET is_active = false, updated_at = now() WHERE id = $1", [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ---------------------------------------------------------------- Công văn
async function loadDocuments(direction) {
  const documents = await query(
    `SELECT * FROM documents WHERE document_direction = $1 AND NOT is_deleted ORDER BY created_at DESC`,
    [direction],
  );
  if (documents.rows.length === 0) return [];
  const history = await query(
    `SELECT h.document_id, h.status, h.actor, h.timestamp_text, h.note, h.step_order
     FROM document_workflow_history h
     JOIN documents d ON d.id = h.document_id
     WHERE d.document_direction = $1
     ORDER BY h.document_id, h.step_order`,
    [direction],
  );
  const byDocument = new Map();
  for (const step of history.rows) {
    const list = byDocument.get(step.document_id) || [];
    list.push({ status: step.status, actor: step.actor, timestamp: step.timestamp_text, note: step.note || undefined });
    byDocument.set(step.document_id, list);
  }
  return documents.rows.map(row => fromRow(row, byDocument.get(row.id) || []));
}

app.get("/documents", authenticate, async (req, res) => {
  try {
    const [inbound, outbound] = await Promise.all([loadDocuments("INBOUND"), loadDocuments("OUTBOUND")]);
    // Lọc phạm vi ngay tại máy chủ: trước đây mọi vai trò đều nhận toàn bộ công văn
    // của cả cơ quan (kể cả hồ sơ mật) rồi mới ẩn bớt ở trình duyệt.
    res.json({
      // Lọc phạm vi rồi CHE tiếp phần nội dung của công văn đích danh: hồ sơ vẫn
      // hiện trong sổ để văn thư theo dõi bàn giao, nhưng chỉ người được gửi mới
      // đọc được nội dung và mở được tệp.
      inbound: inbound
        .filter(doc => canReadDocument(req.user, doc, "inbound"))
        .map(doc => cheNoiDungDichDanh(req.user, doc)),
      outbound: outbound.filter(doc => canReadDocument(req.user, doc, "outbound")),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Ghi một công văn (tạo mới hoặc cập nhật) cùng toàn bộ lịch sử workflow */
/** Tra khóa ngoại người dùng từ tên đăng nhập, mã, hoặc họ tên. */
async function timNguoiDung(client, dinhDanh, hoTen) {
  const result = await client.query(
    `SELECT id FROM users
     WHERE username = $1 OR id::text = $1 OR full_name = $2
     ORDER BY (username = $1) DESC LIMIT 1`,
    [String(dinhDanh ?? ""), String(hoTen ?? "")],
  );
  return result.rows[0]?.id ?? null;
}

/**
 * Ghi bản ghi ủy quyền ký vào bảng `signing_delegations`.
 *
 * Trước đây ủy quyền chỉ tồn tại dưới dạng jsonb trong chính hàng công văn, nên
 * KHÔNG có gì ngăn một giấy ủy quyền được gắn cho nhiều văn bản — đã chứng minh
 * được bằng cách gọi API hai lần với cùng authorizationRef, cả hai đều HTTP 200.
 * Nghị định 30 quy định ủy quyền ký là theo từng văn bản, nên đó là lỗ hổng thật.
 *
 * Bảng này có sẵn ràng buộc UNIQUE trên authorization_ref và unique index "mỗi
 * văn bản một ủy quyền ACTIVE" — chỉ thiếu đường ghi. Nay chính database là nơi
 * chặn, không phải một phép kiểm trong mã ứng dụng có thể quên gọi.
 */
async function luuUyQuyenKy(client, doc, documentId) {
  const uy_quyen = doc.signingDelegation;
  if (!uy_quyen?.authorizationRef) return;

  const daCo = await client.query(
    "SELECT document_id, status FROM signing_delegations WHERE authorization_ref = $1",
    [uy_quyen.authorizationRef],
  );
  if (daCo.rows.length > 0) {
    if (daCo.rows[0].document_id !== documentId) {
      const loi = new Error(
        `Giấy ủy quyền ${uy_quyen.authorizationRef} đã dùng cho văn bản khác — mỗi giấy chỉ ủy quyền ký một văn bản`,
      );
      loi.status = 409;
      throw loi;
    }
    // Cùng văn bản: chỉ cập nhật trạng thái (ký xong thì chuyển CONSUMED)
    if (uy_quyen.status === "consumed" && daCo.rows[0].status === "ACTIVE") {
      await client.query(
        "UPDATE signing_delegations SET status = 'CONSUMED', consumed_at = now() WHERE authorization_ref = $1",
        [uy_quyen.authorizationRef],
      );
    }
    return;
  }

  const nguoiUyQuyen = await timNguoiDung(client, uy_quyen.delegatedById, uy_quyen.delegatedByName);
  const nguoiDuocUyQuyen = await timNguoiDung(client, uy_quyen.delegatedToId, uy_quyen.delegatedToName);
  if (!nguoiUyQuyen || !nguoiDuocUyQuyen) {
    // Không tra được người thật thì không ghi — thà thiếu bản ghi còn hơn ghi một
    // bản ghi ủy quyền trỏ vào hư không, vì nó sẽ được tin ở bước kiểm quyền ký.
    console.warn(`[api] Bỏ qua ủy quyền ${uy_quyen.authorizationRef}: không tra được người dùng`);
    return;
  }
  await client.query(
    `INSERT INTO signing_delegations
       (authorization_ref, document_id, delegated_by_user_id, delegated_to_user_id, status)
     VALUES ($1, $2, $3, $4, $5)`,
    [uy_quyen.authorizationRef, documentId, nguoiUyQuyen, nguoiDuocUyQuyen,
     uy_quyen.status === "consumed" ? "CONSUMED" : "ACTIVE"],
  );
}

/**
 * Chụp lại bản dự thảo mỗi khi nội dung đổi.
 *
 * Không có bảng này thì mỗi lần dự thảo bị trả lại và sửa, bản trước biến mất —
 * duyệt xong không ai trả lời được "đã duyệt BẢN NÀO". Với văn bản hành chính đó
 * là lỗ hổng pháp chứng, vì chữ ký số chỉ chứng minh nội dung tại thời điểm ký
 * chứ không kể lại đường đi tới đó.
 *
 * Chỉ chụp khi nội dung THỰC SỰ khác bản gần nhất: mỗi thao tác nghiệp vụ (ghi
 * sổ, phân công) đều gọi lưu công văn, chụp mọi lần sẽ sinh hàng loạt bản giống
 * hệt nhau và làm chính bảng lưu vết trở nên vô dụng.
 */
async function luuBanDuThao(client, doc, documentId, nguoiThucHien) {
  if (!doc.content) return null;
  const bam = createHash("sha256").update(doc.content, "utf8").digest("hex");
  const ganNhat = await client.query(
    "SELECT id, checksum_sha256, version_number FROM document_versions WHERE document_id = $1 ORDER BY version_number DESC LIMIT 1",
    [documentId],
  );
  if (ganNhat.rows[0]?.checksum_sha256 === bam) return ganNhat.rows[0].id;

  // Số bản do MÁY CHỦ đánh, không nghe số của trình duyệt.
  //
  // Trước đây ưu tiên `doc.draftVersion` do client gửi. Màn soạn thảo lại gửi
  // nguyên số cũ ở mọi lần lưu nháp (CVDraftDoc.tsx chỉ tăng khi bản bị TRẢ LẠI),
  // nên mọi lần sửa đều đánh số 1 và câu ON CONFLICT bên dưới ĐÈ LÊN chính bản
  // trước — chuyên viên sửa năm lần thì bốn bản đầu biến mất, và bảng lưu vết dựng
  // ra để trả lời "đã duyệt bản nào" thì không còn bản nào mà kể.
  //
  // Máy chủ đã biết bản gần nhất là số mấy, nên nó tự tăng là đủ và không có chỗ
  // cho hai bên lệch nhau. Phép chặn "chỉ chụp khi nội dung THỰC SỰ khác" ở ngay
  // trên vẫn giữ, nên số bản không phình vì các thao tác nghiệp vụ khác.
  const soBan = (ganNhat.rows[0]?.version_number ?? 0) + 1;
  // Bản cũ không còn là bản đang dùng nữa
  if (ganNhat.rows[0]) {
    await client.query(
      "UPDATE document_versions SET version_status = 'SUPERSEDED' WHERE document_id = $1 AND version_status IN ('WORKING','SUBMITTED')",
      [documentId],
    );
  }
  const trangThai = doc.current_status === "DU_THAO" ? "WORKING"
    : (["DA_KY_SO", "DA_PHAT_HANH", "DA_GUI", "LUU_TRU"].includes(doc.current_status) ? "APPROVED" : "SUBMITTED");
  const them = await client.query(
    `INSERT INTO document_versions
       (document_id, version_number, content_snapshot, checksum_sha256, version_status, change_note, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (document_id, version_number) DO UPDATE
       SET content_snapshot = EXCLUDED.content_snapshot, checksum_sha256 = EXCLUDED.checksum_sha256,
           version_status = EXCLUDED.version_status
     RETURNING id`,
    [documentId, soBan, doc.content, bam, trangThai,
     doc.tpNote || doc.ldNote || null, nguoiThucHien?.sub || null],
  );
  return them.rows[0]?.id ?? null;
}

/** Trạng thái nào tương ứng với một quyết định duyệt, và ở cấp nào. */
const QUYET_DINH_DUYET = {
  CHO_DUYET_DON_VI: ["DEPARTMENT_HEAD", "APPROVED"],
  CHO_KY_SO: ["UNIT_LEADER", "APPROVED"],
  CHO_PHAT_HANH_GIAY: ["UNIT_LEADER", "APPROVED"],
  DU_THAO: ["DEPARTMENT_HEAD", "RETURNED"],
  TU_CHOI: ["UNIT_LEADER", "REJECTED"],
};

/** Các chặng đã qua khâu duyệt — về lại DU_THAO từ đây mới là "trả lại". */
const DA_TRINH_DUYET = new Set(["CHO_DUYET_PHONG", "CHO_DUYET_DON_VI", "CHO_KY_SO", "CHO_PHAT_HANH_GIAY"]);

/**
 * Ghi quyết định duyệt và lịch sử phân công.
 *
 * Trước đây hai việc này chỉ nằm trong mảng workflow[] dưới dạng câu mô tả tự do
 * nên không truy vấn được: không trả lời nổi "trưởng phòng X đã duyệt bao nhiêu
 * văn bản tháng này" hay "chuyên viên Y đang giữ mấy hồ sơ quá hạn".
 */
async function luuDuyetVaPhanCong(client, doc, direction, documentId, truoc, nguoiThucHien, banDuThaoId) {
  if (direction === "OUTBOUND") {
    const chuyen = QUYET_DINH_DUYET[doc.current_status];
    // Bắt buộc phải có trạng thái TRƯỚC: văn bản mới tạo ở DU_THAO không phải là
    // một quyết định "trả lại", nó chỉ là lần soạn đầu tiên.
    const doiTrangThai = truoc && truoc.current_status !== doc.current_status;
    const laTraLai = doc.current_status !== "DU_THAO" || DA_TRINH_DUYET.has(truoc?.current_status);
    if (chuyen && doiTrangThai && laTraLai && nguoiThucHien?.sub) {
      const [cap, quyetDinh] = chuyen;
      await client.query(
        `INSERT INTO approvals (document_id, document_version_id, approver_user_id, approval_level, decision, note)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [documentId, banDuThaoId, nguoiThucHien.sub, cap, quyetDinh, doc.tpNote || doc.ldNote || null],
      );
    }
    return;
  }

  // Công văn đến: phân công chuyên viên. Unique index chỉ cho một phân công ACTIVE
  // mỗi văn bản, nên phải đóng bản cũ trước khi mở bản mới.
  const nguoiNhan = doc.assignedStaff;
  if (!nguoiNhan || nguoiNhan === truoc?.assigned_staff_name || !nguoiThucHien?.sub) return;
  const nhanId = await timNguoiDung(client, nguoiNhan, nguoiNhan);
  if (!nhanId) return;
  await client.query(
    "UPDATE assignments SET assignment_status = 'REASSIGNED' WHERE document_id = $1 AND assignment_status = 'ACTIVE'",
    [documentId],
  );
  await client.query(
    `INSERT INTO assignments (document_id, assigned_by_user_id, assigned_to_user_id, due_date, assignment_status, note)
     VALUES ($1, $2, $3, $4, 'ACTIVE', $5)`,
    [documentId, nguoiThucHien.sub, nhanId, ngayHan(doc.deadline), doc.assignedDept || null],
  );
}

/** "31/12/2026" -> Date hợp lệ cho cột due_date; không đọc được thì để trống. */
function ngayHan(chuoi) {
  const khop = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(chuoi || "").trim());
  return khop ? `${khop[3]}-${khop[2].padStart(2, "0")}-${khop[1].padStart(2, "0")}` : null;
}

async function saveDocument(client, doc, direction, nguoiThucHien = null, truoc = null) {
  const { sql, values } = buildUpsert(toRow(doc, direction));
  const result = await client.query(sql, values);
  const documentId = result.rows[0].id;
  if (direction === "OUTBOUND") await luuUyQuyenKy(client, doc, documentId);
  const banDuThaoId = direction === "OUTBOUND"
    ? await luuBanDuThao(client, doc, documentId, nguoiThucHien)
    : null;
  // Bản mới nhất phải đi theo tiến trình duyệt của văn bản, không đứng yên ở
  // trạng thái lúc soạn — nếu không thì vẫn không trả lời được "đã duyệt bản nào".
  if (banDuThaoId && ["DA_KY_SO", "DA_PHAT_HANH", "DA_GUI", "LUU_TRU"].includes(doc.current_status)) {
    await client.query(
      "UPDATE document_versions SET version_status = 'APPROVED' WHERE id = $1",
      [banDuThaoId],
    );
  }
  await luuDuyetVaPhanCong(client, doc, direction, documentId, truoc, nguoiThucHien, banDuThaoId);
  await ghiThemLichSuQuyTrinh(client, documentId, doc.workflow || [], nguoiThucHien);
  return documentId;
}

/**
 * Lịch sử quy trình CHỈ ĐƯỢC GHI THÊM.
 *
 * Trước đây tuyến lưu hồ sơ xoá sạch bảng rồi chép lại nguyên mảng `workflow` do
 * trình duyệt gửi lên. Mảng đó không nằm trong CONTENT_FIELDS nên lớp khoá nội dung
 * của văn bản đã ký không chạm tới nó: một lần PUT là đủ để thay cả mạch
 * "dự thảo → đã ký số → đã phát hành" bằng một dòng bịa, và sổ văn bản đã phát hành
 * sẽ hiện đúng ngày tháng cùng tên người mà kẻ gửi đặt ra.
 *
 * Chữ ký số không việc gì — nó nằm ở bảng khác và xác minh vẫn báo hợp lệ — nhưng
 * dấu vết quy trình mà người dùng đọc thì mất. Nên ở đây giữ nguyên các chặng đã lưu
 * và chỉ nối thêm phần đuôi.
 */
async function ghiThemLichSuQuyTrinh(client, documentId, workflow, nguoiThucHien) {
  const daCo = await client.query(
    "SELECT step_order, status, actor, timestamp_text, note FROM document_workflow_history WHERE document_id = $1 ORDER BY step_order",
    [documentId],
  );
  const cu = daCo.rows;

  // Mảng ngắn hơn, hoặc một chặng cũ bị viết khác đi: đây không phải thao tác hợp lệ
  // của giao diện (giao diện luôn gửi lịch sử cũ kèm chặng mới ở cuối). Không sửa
  // theo, và ghi lại — im lặng bỏ qua thì lần sau không ai truy được đã có người thử.
  const buocBiDoi = cu.filter((hang, i) => {
    const moi = workflow[i];
    return !moi || moi.status !== hang.status || (moi.actor || null) !== hang.actor;
  });
  if (buocBiDoi.length > 0) {
    await client.query(
      `INSERT INTO audit_logs (app_id, timestamp_text, sort_key, actor_name, role_label, action,
                               entity_type, entity_id, detail, status, user_id)
       VALUES ($1, to_char(now(), 'HH24:MI:SS DD/MM/YYYY'), $2, $3, $4, 'WORKFLOW_HISTORY_REJECTED',
               'DOCUMENT', $5, $6, 'warning', $7)`,
      [maAuditMoi("wfh"), Date.now(), nguoiThucHien?.name || nguoiThucHien?.username || "(không rõ)",
       nguoiThucHien?.role || null, String(documentId),
       `Bỏ qua yêu cầu sửa ${buocBiDoi.length} chặng lịch sử quy trình đã lưu `
       + `(gửi lên ${workflow.length} chặng, đang lưu ${cu.length}). Lịch sử cũ giữ nguyên.`,
       nguoiThucHien?.sub || null],
    );
  }

  for (let i = cu.length; i < workflow.length; i += 1) {
    const step = workflow[i];
    await client.query(
      `INSERT INTO document_workflow_history (document_id, step_order, status, actor, timestamp_text, note)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [documentId, i, step.status, step.actor, step.timestamp, step.note || null],
    );
  }
}

/**
 * Số sổ cấp 1 và cấp 2 phải duy nhất trong cùng năm.
 * Trả về thông báo lỗi nếu trùng, `null` nếu hợp lệ.
 */
async function assertBookNumbersUnique(appId, incoming) {
  const checks = [
    { column: "book_entry_no", value: incoming.bookEntryNo, label: "Số sổ cấp 1" },
    { column: "dept_book_entry_no", value: incoming.deptBookEntryNo, label: "Số sổ cấp 2" },
  ];
  for (const check of checks) {
    if (!check.value) continue;
    const clash = await query(
      `SELECT code_number FROM documents
       WHERE ${check.column} = $1 AND app_id <> $2 AND NOT is_deleted
         AND date_part('year', coalesce(received_date, issue_date, created_at::date)) = date_part('year', now())
       LIMIT 1`,
      [check.value, appId],
    );
    if (clash.rows.length > 0) {
      return `${check.label} "${check.value}" đã dùng cho công văn ${clash.rows[0].code_number} trong năm nay`;
    }
  }
  return null;
}

/**
 * Ghi một sự kiện do MÁY CHỦ chứng kiến vào nhật ký.
 *
 * Mặc định là một lần TỪ CHỐI (ACCESS_DENIED, lỗi). Hàm này từng chỉ có đúng dạng
 * đó, trong khi nhiều tuyến dùng nó để ghi cả việc ĐÃ LÀM XONG — ký số PAdES, ghi
 * danh chứng thư, kết thúc và nộp lưu hồ sơ, duyệt tiêu hủy... Màn Nhật ký vì vậy
 * hiện "từ chối truy cập · lỗi" cho những thao tác thành công: người quản trị đi
 * tìm một vụ xâm nhập không có, còn vụ từ chối thật thì chìm giữa hàng giả.
 *
 * Sự kiện thành công truyền `{ action, status: "success" }`; `entityType` khi đối
 * tượng không phải công văn (chứng thư, hồ sơ công việc).
 */
async function recordSecurityAudit(user, entityId, detail, req = null,
  { action = "ACCESS_DENIED", status = "error", entityType = "DOCUMENT" } = {}) {
  await query(
    `INSERT INTO audit_logs (app_id, timestamp_text, sort_key, actor_name, role_label, action,
                             entity_type, entity_id, detail, status, user_id, ip_address)
     VALUES ($1, to_char(now(), 'HH24:MI:SS DD/MM/YYYY'), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [maAuditMoi(action === "ACCESS_DENIED" ? "deny" : "su-kien"), Date.now(),
     user.name || user.username, user.role, action, entityType, entityId, detail, status,
     user?.sub || null, diaChiIp(req)],
  ).catch(() => {});
}

/**
 * Lịch sử bản dự thảo, quyết định duyệt và phân công của một công văn.
 *
 * Ba bảng document_versions / approvals / assignments được thiết kế từ đầu nhưng
 * trước đây không có đường ghi lẫn đường đọc, nên mọi câu hỏi hậu kiểm — "duyệt
 * bản nào", "ai trả lại và vì sao", "hồ sơ này từng qua tay ai" — chỉ trả lời
 * được bằng cách đọc mảng workflow[] dạng câu mô tả tự do.
 *
 * Chỉ trả cho người đọc được chính công văn đó, dùng lại đúng phép kiểm phạm vi
 * của danh sách công văn.
 */
app.get("/documents/:direction/:appId/lich-su", authenticate, async (req, res) => {
  try {
    const direction = req.params.direction === "inbound" ? "INBOUND" : "OUTBOUND";
    const hoSo = await query(
      "SELECT * FROM documents WHERE app_id = $1 AND document_direction = $2",
      [req.params.appId, direction],
    );
    if (hoSo.rows.length === 0) return res.status(404).json({ error: "Không thấy công văn" });
    const doc = fromRow(hoSo.rows[0], []);
    if (!canReadDocument(req.user, doc, req.params.direction === "inbound" ? "inbound" : "outbound")) {
      return res.status(403).json({ error: "Không thuộc phạm vi xem của bạn" });
    }
    const id = hoSo.rows[0].id;

    const [ban, quyetDinh, phanCong] = await Promise.all([
      query(`SELECT version_number, version_status, checksum_sha256, change_note, created_at,
                    length(content_snapshot) AS do_dai
             FROM document_versions WHERE document_id = $1 AND NOT is_deleted
             ORDER BY version_number`, [id]),
      query(`SELECT a.approval_level, a.decision, a.note, a.approved_at,
                    u.full_name AS nguoi_duyet, v.version_number
             FROM approvals a
             JOIN users u ON u.id = a.approver_user_id
             LEFT JOIN document_versions v ON v.id = a.document_version_id
             WHERE a.document_id = $1 ORDER BY a.approved_at`, [id]),
      query(`SELECT s.assigned_at, s.due_date, s.assignment_status, s.note,
                    g.full_name AS nguoi_giao, n.full_name AS nguoi_nhan
             FROM assignments s
             JOIN users g ON g.id = s.assigned_by_user_id
             LEFT JOIN users n ON n.id = s.assigned_to_user_id
             WHERE s.document_id = $1 ORDER BY s.assigned_at`, [id]),
    ]);

    res.json({
      banDuThao: ban.rows.map(r => ({
        soBan: r.version_number, trangThai: r.version_status, doDai: Number(r.do_dai),
        bam: r.checksum_sha256, ghiChu: r.change_note, luucLuc: r.created_at,
      })),
      quyetDinh: quyetDinh.rows.map(r => ({
        cap: r.approval_level, quyetDinh: r.decision, nguoiDuyet: r.nguoi_duyet,
        soBan: r.version_number, ghiChu: r.note, luc: r.approved_at,
      })),
      phanCong: phanCong.rows.map(r => ({
        nguoiGiao: r.nguoi_giao, nguoiNhan: r.nguoi_nhan, han: r.due_date,
        trangThai: r.assignment_status, phong: r.note, luc: r.assigned_at,
      })),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put("/documents/:direction/:appId", authenticate, async (req, res) => {
  const direction = req.params.direction === "inbound" ? "INBOUND" : "OUTBOUND";
  const appId = req.params.appId;
  try {
    const current = await query("SELECT * FROM documents WHERE app_id = $1", [appId]);
    const existing = current.rows[0] || null;

    // Trạng thái bản ghi ủy quyền do máy chủ giữ (xem dongBoUyQuyen). Làm TRƯỚC
    // kiểm quyền, vì kiểm quyền so từng trường với hàng đang có.
    req.body = dongBoUyQuyen(existing, req.body);

    // Phân quyền phía server: vai trò sai không thể chuyển trạng thái dù gọi thẳng API
    try {
      assertCanSaveDocument(req.user, direction, existing, req.body);
    } catch (denied) {
      if (denied instanceof AuthorizationError) {
        await recordSecurityAudit(req.user, existing?.code_number || appId, `Từ chối thao tác: ${denied.message}`, req);
        return res.status(403).json({ error: denied.message });
      }
      throw denied;
    }

    // Đích danh mà không có người nhận thì không ai mở được hồ sơ — kể cả người
    // lẽ ra phải nhận. Chặn TRƯỚC khi lưu; giao diện có chặn nhưng API thì không tin.
    if (direction === "INBOUND") {
      const loi = loiDichDanh(req.body);
      if (loi) return res.status(400).json({ error: loi });
      // Hạn xử lý mới không được ở quá khứ. Ô ngày ở giao diện có `min`, nhưng gọi
      // thẳng API thì không — và hồ sơ ra đời đã quá hạn từ lúc giao là thứ không
      // được phép xảy ra lặng lẽ.
      const loiHan = loiHanXuLy(req.body, existing);
      if (loiHan) return res.status(400).json({ error: loiHan });
      const loiChuyen = loiChuyenTrangThai(req.body, existing);
      if (loiChuyen) return res.status(400).json({ error: loiChuyen });
    }

    // Số sổ là bản ghi gốc (quy tắc 5 và 10) — không được trùng trong cùng năm.
    // Ràng buộc unique nằm trong lược đồ cho bản cài mới; kiểm ở đây để báo lỗi rõ ràng
    // và để bảo vệ cả những database đã có dữ liệu trùng từ trước.
    const duplicate = await assertBookNumbersUnique(appId, req.body);
    if (duplicate) return res.status(409).json({ error: duplicate });

    // Ủy quyền ký chỉ dùng được MỘT LẦN (quy tắc 13). Máy chủ tự đánh dấu đã dùng
    // thay vì tin vào dữ liệu client gửi lên — gọi thẳng API trước đây ký xong mà
    // bản ghi ủy quyền vẫn còn hiệu lực.
    //
    // Không đòi hàng cũ phải KHÁC DA_KY_SO: tuyến /signatures đã chuyển hàng sang
    // DA_KY_SO ngay lúc ghi chữ ký, nên tới lượt lưu này hàng luôn đã ở đó và điều
    // kiện cũ không bao giờ đúng — giấy ủy quyền ký xong vẫn "còn hiệu lực".
    const payload = { ...req.body, id: appId };
    if (direction === "OUTBOUND"
        && payload.current_status === "DA_KY_SO"
        && payload.signingDelegation?.status === "active") {
      payload.signingDelegation = {
        ...payload.signingDelegation,
        status: "consumed",
        consumedAt: new Date().toISOString(),
      };
    }

    // `existing` là hàng TRƯỚC khi lưu — cần nó để biết trạng thái vừa đổi từ đâu
    // sang đâu, tức có phải một quyết định duyệt hay một lần phân công mới không.
    await withTransaction(client => saveDocument(client, payload, direction, req.user, existing));
    res.json({ ok: true });
  } catch (error) {
    // Xung đột nghiệp vụ (giấy ủy quyền dùng lại, số sổ trùng) phải ra 409 để giao
    // diện nói được lý do; 500 chỉ dành cho lỗi ngoài dự kiến.
    res.status(error.status || 500).json({ error: error.message });
  }
});

/**
 * Cấp số sổ tiếp theo, có khóa tranh chấp.
 *
 * Trước đây số đến do trình duyệt tự đề xuất bằng `126 + số bản ghi đã ghi sổ`,
 * nên hai văn thư làm cùng lúc nhận cùng một số và nhập trùng cũng không bị chặn.
 * Bảng `document_book_counters` trong lược đồ chưa từng được dùng.
 *
 * `SELECT ... FOR UPDATE` khóa hàng bộ đếm cho tới hết giao dịch nên hai yêu cầu
 * đồng thời buộc phải nối đuôi, không thể nhận cùng một số.
 */
app.post("/documents/book-number", authenticate, async (req, res) => {
  const { bookCode = "VT", level = 1 } = req.body || {};
  const allowedRole = level === 2 ? "vtpb" : "vtdv";
  if (req.user.role !== allowedRole) {
    return res.status(403).json({ error: `Cấp số sổ cấp ${level} là việc của vai trò ${allowedRole}` });
  }

  const year = new Date().getFullYear();
  const counterKey = `${bookCode}:${level}`;
  try {
    const next = await withTransaction(async client => {
      await client.query(
        `INSERT INTO document_book_counters (document_book_id, year, next_number)
         SELECT NULL, $1, 1
         WHERE NOT EXISTS (
           SELECT 1 FROM document_book_counters WHERE year = $1 AND counter_key = $2
         )`,
        [year, counterKey],
      ).catch(() => {});
      // ĐỐI CHIẾU VỚI SỐ ĐÃ DÙNG THẬT — tính TRƯỚC, dùng cho CẢ HAI nhánh.
      //
      // Bản đầu chỉ đối chiếu ở nhánh "đã có hàng bộ đếm". Nhánh còn lại — chưa có
      // hàng nào — cấp thẳng số 1. Trên database mới tinh thì đúng, nhưng đó chính
      // là kịch bản NGUY HIỂM NHẤT: sổ vừa nhập tồn từ sổ giấy, đã có số 1..134,
      // mà bộ đếm thì chưa từng chạy. Khi ấy nó cấp số 1 — trùng chắc chắn.
      //
      // CI bắt được đúng chỗ này: database sạch, có công văn mang số 900001, và
      // tuyến cấp ra số 1.
      const daDung = await client.query(
        `SELECT COALESCE(MAX(${level === 2 ? "dept_book_entry_no" : "book_entry_no"}::int), 0) AS lon_nhat
           FROM documents
          WHERE ${level === 2 ? "dept_book_entry_no" : "book_entry_no"} ~ '^[0-9]+$'
            AND EXTRACT(year FROM created_at) = $1`, [year]);
      const toiThieu = Number(daDung.rows[0].lon_nhat) + 1;

      const row = await client.query(
        "SELECT id, next_number FROM document_book_counters WHERE year = $1 AND counter_key = $2 FOR UPDATE",
        [year, counterKey],
      );
      if (row.rows.length === 0) {
        await client.query(
          "INSERT INTO document_book_counters (year, counter_key, next_number) VALUES ($1, $2, $3)",
          [year, counterKey, toiThieu + 1],
        );
        return toiThieu;
      }
      const value = Math.max(row.rows[0].next_number, toiThieu);
      await client.query(
        "UPDATE document_book_counters SET next_number = $2, updated_at = now() WHERE id = $1",
        [row.rows[0].id, value + 1],
      );
      return value;
    });
    res.json({ number: next, year, bookCode, level, formatted: `${next}/${bookCode}-${year}` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Xóa một bản dự thảo công văn đi.
 *
 * Chỉ cho phép khi văn bản còn ở trạng thái dự thảo và người gọi chính là người soạn:
 * văn bản đã trình duyệt hoặc đã ký là hồ sơ nghiệp vụ, không được phép biến mất khỏi
 * hệ thống. Mọi lần xóa đều ghi nhật ký để hậu kiểm.
 */
app.delete("/documents/:direction/:appId", authenticate, async (req, res) => {
  try {
    const found = await query(
      "SELECT id, app_id, code_number, title_summary, current_status, author_name FROM documents WHERE app_id = $1",
      [req.params.appId],
    );
    const document = found.rows[0];
    if (!document) return res.status(404).json({ error: "Không tìm thấy công văn" });

    if (req.params.direction !== "outbound") {
      return res.status(403).json({ error: "Chỉ được xóa bản dự thảo công văn đi" });
    }
    if (document.current_status !== "DU_THAO") {
      return res.status(403).json({ error: "Chỉ xóa được văn bản còn ở trạng thái dự thảo" });
    }
    if (document.author_name && document.author_name !== req.user.name) {
      await recordSecurityAudit(req.user, document.code_number,
        `Từ chối xóa dự thảo của ${document.author_name}`, req);
      return res.status(403).json({ error: "Chỉ người soạn thảo mới được xóa bản dự thảo này" });
    }

    await withTransaction(async client => {
      await client.query("DELETE FROM document_workflow_history WHERE document_id = $1", [document.id]);
      await client.query("DELETE FROM documents WHERE id = $1", [document.id]);
      await client.query(
        `INSERT INTO audit_logs (app_id, timestamp_text, sort_key, actor_name, role_label, action,
                                 entity_type, entity_id, detail, status, user_id, ip_address)
         VALUES ($1, to_char(now(), 'HH24:MI:SS DD/MM/YYYY'), $2, $3, $4, 'DELETE_DRAFT', 'DOCUMENT', $5, $6, 'warning', $7, $8)`,
        // Kèm trích yếu vào mô tả: đây là hàng nhật ký DUY NHẤT cho lần xóa này
        // (trình duyệt không còn ghi bản thứ hai), nên nó phải nói đủ văn bản nào đã mất.
        [maAuditMoi("del"), Date.now(), req.user.name || req.user.username, req.user.role,
         document.code_number || document.app_id,
         `Xóa bản dự thảo ${document.code_number || document.app_id}: ${document.title_summary || "(không có trích yếu)"}`,
         req.user?.sub || null, diaChiIp(req)],
      );
    });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Nạp dữ liệu nền lần đầu: chỉ chạy khi database chưa có công văn nào */
app.post("/documents/bootstrap", authenticate, async (req, res) => {
  const { inbound = [], outbound = [] } = req.body || {};
  try {
    const existing = await query("SELECT count(*)::int AS total FROM documents");
    if (existing.rows[0].total > 0) {
      return res.json({ seeded: false, reason: "Database đã có dữ liệu", total: existing.rows[0].total });
    }
    await withTransaction(async client => {
      for (const doc of inbound) await saveDocument(client, doc, "INBOUND");
      for (const doc of outbound) await saveDocument(client, doc, "OUTBOUND");
    });
    res.json({ seeded: true, inbound: inbound.length, outbound: outbound.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ---------------------------------------------------- File đính kèm công văn
// Trần cứng của multer đặt rộng; giới hạn thật do quản trị viên đặt ở màn Cấu hình
// (`max_file_size_mb`) và được kiểm tra ngay bên dưới, nên đổi cấu hình là có hiệu lực
// mà không cần khởi động lại dịch vụ.
const HARD_UPLOAD_LIMIT_BYTES = 200 * 1024 * 1024;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: HARD_UPLOAD_LIMIT_BYTES } });

/**
 * Xác minh chữ ký số PAdES nhúng trong một tệp PDF công văn ĐẾN.
 *
 * Phải làm ở MÁY CHỦ, không làm ở trình duyệt: kết luận "tệp còn nguyên vẹn" mà do
 * chính trình duyệt tự tuyên bố thì không dùng làm căn cứ tiếp nhận được — ai sửa
 * được trang web cũng sửa được kết luận.
 *
 * Tệp gửi lên nguyên byte và KHÔNG được dựng lại qua bất kỳ thư viện PDF nào trước
 * khi kiểm: /ByteRange trỏ tới các khoảng byte trong chính tệp, đọc rồi ghi lại là
 * đã đổi byte và mọi chữ ký đều hỏng.
 */
app.post("/pades/verify", authenticate, upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Thiếu tệp cần xác minh" });
  try {
    // Bản ĐẦY ĐỦ: kèm tra thu hồi qua OCSP. Có thời hạn chờ ngắn và hỏng thì đi
    // tiếp, nên một máy chủ OCSP chậm không làm nghẽn đường tiếp nhận công văn.
    const baoCao = await xacMinhPadesDayDu(req.file.buffer, { hanCho: 4000 });
    res.json({ soChuKy: baoCao.length, chuKy: baoCao });
  } catch (error) {
    // Không để lỗi bóc tách làm hỏng cả lượt tiếp nhận: trả về "không xác minh
    // được" là một câu trả lời hợp lệ và khác hẳn "không hợp lệ".
    res.json({ soChuKy: 0, chuKy: [], loi: error.message });
  }
});

app.post("/documents/:direction/:appId/files", authenticate, upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Thiếu tệp tải lên" });
  try {
    const maxSizeMb = await getSetting("max_file_size_mb", 20);
    if (req.file.size > maxSizeMb * 1024 * 1024) {
      return res.status(413).json({
        error: `Tệp ${(req.file.size / 1024 / 1024).toFixed(1)} MB vượt giới hạn ${maxSizeMb} MB của hệ thống`,
      });
    }

    const document = await query("SELECT id, code_number FROM documents WHERE app_id = $1", [req.params.appId]);
    if (document.rows.length === 0) return res.status(404).json({ error: "Không tìm thấy công văn" });

    // Kiểm bằng NỘI DUNG THẬT. `req.file.mimetype` chính là header Content-Type do
    // phía gửi đặt, tức do người tải lên tự khai — không dùng làm căn cứ được.
    const kiem = kiemTepTaiLen(req.file.buffer, req.file.originalname);
    if (kiem.ketLuan === KET_LUAN_TEP.TU_CHOI) {
      await recordSecurityAudit(req.user, document.rows[0].code_number || req.params.appId,
        `Từ chối tệp "${req.file.originalname}": ${kiem.lyDo}`, req);
      return res.status(415).json({ error: kiem.lyDo });
    }

    // Quét mã độc TRƯỚC khi ghi xuống đĩa. Ghi rồi mới quét thì trong khoảng giữa
    // đã có một tệp nhiễm nằm trong kho, và nếu tiến trình chết đúng lúc đó thì nó
    // ở lại vĩnh viễn mà không mang dấu vết gì.
    const quet = await quetTep(req.file.buffer);
    if (quet.trangThai === TRANG_THAI_QUET.NHIEM) {
      await recordSecurityAudit(req.user, document.rows[0].code_number || req.params.appId,
        `Chặn tệp nhiễm mã độc "${req.file.originalname}": ${quet.ghiChu}`, req);
      return res.status(415).json({ error: `Tệp bị từ chối — ${quet.ghiChu}` });
    }

    const stored = await writeFile(req.file.buffer, req.file.originalname);
    // Số phiên bản tính theo (công văn, vai trò tệp): bản tải sau là phiên bản kế
    // tiếp của cùng vai trò, không phải của mọi tệp trong hồ sơ.
    const vaiTro = req.body.fileRole || "ORIGINAL";
    const soPb = await query(
      `SELECT COALESCE(max(version_no), 0) + 1 AS tiep
         FROM document_files WHERE document_id = $1 AND file_role = $2`,
      [document.rows[0].id, vaiTro],
    );
    const result = await query(
      `INSERT INTO document_files (document_id, file_name, mime_type, file_path, file_size,
                                   checksum_sha256, file_role, uploaded_at,
                                   scan_status, scan_note, detected_type,
                                   version_no, malware_status, malware_note)
       VALUES ($1, $2, $3, $4, $5, $6, $7, now(), $8, $9, $10, $11, $12, $13)
       RETURNING id`,
      // Lưu mime SUY RA TỪ NỘI DUNG, không lưu lời khai của trình duyệt
      [document.rows[0].id, req.file.originalname, kiem.mime || "application/octet-stream",
       stored.relativePath, stored.size, stored.checksum, vaiTro,
       kiem.ketLuan, [kiem.lyDo, ...kiem.canhBao].filter(Boolean).join(" · ") || null, kiem.kieuThat,
       soPb.rows[0].tiep, quet.trangThai, quet.ghiChu],
    );
    // Bản trước cùng vai trò được trỏ tới bản mới — KHÔNG xoá, chỉ đánh dấu đã bị
    // thay. Xoá là mất bản gốc mà hồ sơ có thể vẫn cần đối chiếu về sau.
    await query(
      `UPDATE document_files SET superseded_by = $3
        WHERE document_id = $1 AND file_role = $2 AND id <> $3 AND superseded_by IS NULL`,
      [document.rows[0].id, vaiTro, result.rows[0].id],
    );
    // Trỏ documents.issued_file_id / file gốc để tra cứu nhanh
    await query("UPDATE documents SET file_name = $1, file_size = $2 WHERE id = $3",
      [req.file.originalname, stored.size, document.rows[0].id]);

    res.json({
      id: result.rows[0].id,
      fileName: req.file.originalname,
      size: stored.size,
      checksum: stored.checksum,
      mimeType: kiem.mime,
      ketLuanKiem: kiem.ketLuan,
      canhBao: kiem.canhBao,
      lyDo: kiem.lyDo || undefined,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Sinh file PDF chính thức của công văn đã ký số và lưu vào kho hồ sơ.
 * Chỉ chấp nhận khi văn bản đã ở trạng thái DA_KY_SO và có bản ghi chữ ký.
 */
app.post("/documents/outbound/:appId/signed-pdf", authenticate, async (req, res) => {
  try {
    const result = await query("SELECT * FROM documents WHERE app_id = $1 AND document_direction = 'OUTBOUND'", [req.params.appId]);
    const row = result.rows[0];
    if (!row) return res.status(404).json({ error: "Không tìm thấy công văn đi" });
    if (row.current_status !== "DA_KY_SO" && !row.digital_signature) {
      return res.status(400).json({ error: "Văn bản chưa được ký số nên chưa thể sinh bản PDF phát hành" });
    }

    // KHÔNG gộp bản PAdES vào tuyến này.
    //
    // Đã thử cho tuyến này trả lại bản PAdES thay vì sinh bản vẽ, để hồ sơ chỉ còn
    // một bản phát hành. Bộ kiểm thử signed-pdf đổ ngay: mã băm in trong PDF không
    // khớp bản ghi chữ ký. Tôi chưa lần ra được vì sao, nên lùi lại — đẩy một thay
    // đổi mình không giải thích được vào đường phát hành công văn là việc không nên.
    //
    // Chỗ nhầm lẫn thật sự đã xử lý ở nơi đúng của nó: tuyến xác minh giờ thử từng
    // tệp cho tới khi tìm ra bản mang chữ ký, nên hai bản cùng tồn tại không còn làm
    // màn hình kết luận sai nữa.
    const document = fromRow(row, []);
    const pdfBytes = await buildSignedPdf(document, row.digital_signature, {
      orgName: await getSetting("org_name", ""),
    });
    const stored = await writeFile(Buffer.from(pdfBytes), `${row.code_number.replace(/[^\w.-]/g, "_")}-da-ky.pdf`);

    const inserted = await query(
      `INSERT INTO document_files (document_id, file_name, mime_type, file_path, file_size,
                                   checksum_sha256, file_role, uploaded_by, uploaded_at)
       VALUES ($1, $2, 'application/pdf', $3, $4, $5, 'SIGNED', $6, now())
       RETURNING id`,
      [row.id, `${row.code_number} - da ky.pdf`, stored.relativePath, stored.size, stored.checksum, req.user.sub],
    );
    // File phát hành chính thức được trỏ tường minh, không suy luận "file mới nhất"
    await query("UPDATE documents SET issued_file_id = $2, updated_at = now() WHERE id = $1", [row.id, inserted.rows[0].id]);

    res.json({
      id: inserted.rows[0].id,
      fileName: `${row.code_number} - da ky.pdf`,
      size: stored.size,
      checksum: stored.checksum,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/documents/:direction/:appId/files", authenticate, async (req, res) => {
  try {
    const result = await query(
      `SELECT f.id, f.file_name, f.mime_type, f.file_size, f.checksum_sha256, f.file_role, f.uploaded_at
       FROM document_files f JOIN documents d ON d.id = f.document_id
       WHERE d.app_id = $1 AND NOT f.is_deleted ORDER BY f.uploaded_at DESC`,
      [req.params.appId],
    );
    res.json(result.rows.map(row => ({
      id: row.id, fileName: row.file_name, mimeType: row.mime_type,
      size: Number(row.file_size), checksum: row.checksum_sha256,
      fileRole: row.file_role, uploadedAt: row.uploaded_at,
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Tải nội dung file — kiểm tra lại checksum để phát hiện file bị thay đổi trên đĩa */
app.get("/files/:fileId", authenticate, async (req, res) => {
  try {
    const result = await query(
      `SELECT f.file_name, f.mime_type, f.file_path, f.checksum_sha256,
              f.scan_status, f.scan_note, d.*
         FROM document_files f
         LEFT JOIN documents d ON d.id = f.document_id
        WHERE f.id = $1 AND NOT f.is_deleted`,
      [req.params.fileId],
    );
    const file = result.rows[0];
    if (!file) return res.status(404).json({ error: "Không tìm thấy tệp" });

    // Phân quyền theo HỒ SƠ chứa tệp. Trước đây tuyến này chỉ đòi đăng nhập: bất kỳ
    // ai có id tệp là tải được bản gốc, kể cả hồ sơ ngoài phạm vi của mình. Id là
    // uuid nên khó đoán, nhưng nó đi kèm trong dữ liệu hồ sơ mà nhiều vai trò đọc
    // được — khó đoán không phải là phân quyền.
    if (file.app_id) {
      const doc = fromRow(file, []);
      const chieu = file.document_direction === "INBOUND" ? "inbound" : "outbound";
      if (!canReadDocument(req.user, doc, chieu)) {
        await recordSecurityAudit(req.user, doc.refNo || req.params.fileId, "Từ chối tải tệp ngoài phạm vi", req);
        return res.status(403).json({ error: "Tệp này không thuộc phạm vi xem của bạn" });
      }
      // Công văn ĐÍCH DANH: chỉ người được gửi mới mở được tệp. Che nội dung trong
      // danh sách mà vẫn cho tải tệp thì lớp che kia chẳng có tác dụng gì.
      if (doc.isAddresseeOnly && !laNguoiNhanDichDanh(req.user, doc)) {
        await recordSecurityAudit(req.user, doc.refNo || req.params.fileId,
          `Từ chối mở tệp đích danh gửi cho ${doc.addresseeName || "người khác"}`, req);
        return res.status(403).json({
          error: `Công văn này gửi đích danh${doc.addresseeName ? ` cho ${doc.addresseeName}` : ""} — chỉ người được gửi mới được mở.`,
        });
      }
    }

    // Tệp bị cách ly lúc tải lên thì KHÔNG đưa thẳng cho người dùng bấm mở. Vẫn giữ
    // bản gốc trên đĩa — cách ly không phải là xoá — nhưng muốn lấy ra thì phải qua
    // quản trị viên, tức là có người chịu trách nhiệm cho quyết định đó.
    if (file.scan_status === "NGHI_NGO" && req.user.role !== "admin") {
      return res.status(423).json({
        error: `Tệp đang bị cách ly: ${file.scan_note || "phát hiện dấu hiệu bất thường"}. Liên hệ quản trị viên nếu cần mở.`,
      });
    }

    const buffer = await readFileBuffer(readFileStreamPath(file.file_path));
    const actual = createHash("sha256").update(buffer).digest("hex");
    res.setHeader("Content-Type", file.mime_type || "application/octet-stream");
    res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(file.file_name)}`);
    res.setHeader("X-Checksum-Match", actual === file.checksum_sha256 ? "true" : "false");
    res.send(buffer);
  } catch (error) {
    res.status(error.code === "ENOENT" ? 404 : 500).json({ error: error.message });
  }
});

// ------------------------------------------------- Bàn giao công văn mật/đích danh
//
// Phong bì mật và công văn đích danh không đi theo luồng số hoá: nội dung không
// được quét, nên thứ duy nhất chứng minh nó tới đúng người là CHUỖI BÀN GIAO — ai
// giao cho ai, lúc nào, người nhận xác nhận chưa.
//
// Lưu thành nhiều chặng chứ không phải hai cột "người giao/người nhận": một phong
// bì thường qua bưu tá -> văn thư đơn vị -> văn thư phòng -> người nhận, và mất
// chặng giữa là mất đúng chỗ hay xảy ra tranh cãi.

/** Chuỗi bàn giao của một công văn, cũ trước mới sau. */
app.get("/documents/:appId/ban-giao", authenticate, async (req, res) => {
  try {
    const doc = await query("SELECT * FROM documents WHERE app_id = $1", [req.params.appId]);
    if (!doc.rows.length) return res.status(404).json({ error: "Không tìm thấy công văn" });
    if (!canReadDocument(req.user, fromRow(doc.rows[0], []), "inbound")) {
      return res.status(403).json({ error: "Không thuộc phạm vi xem của bạn" });
    }
    const ds = await query(
      `SELECT id, from_name, to_name, to_user_id, handed_at, received_at, received_note, status, note
         FROM document_handovers WHERE document_id = $1 ORDER BY handed_at`,
      [doc.rows[0].id],
    );
    res.json(ds.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Ghi một chặng bàn giao mới. */
app.post("/documents/:appId/ban-giao", authenticate, async (req, res) => {
  const { toName, toUserId, note } = req.body || {};
  if (!toName?.trim()) return res.status(400).json({ error: "Thiếu người nhận" });
  try {
    const doc = await query("SELECT * FROM documents WHERE app_id = $1", [req.params.appId]);
    if (!doc.rows.length) return res.status(404).json({ error: "Không tìm thấy công văn" });
    if (!canReadDocument(req.user, fromRow(doc.rows[0], []), "inbound")) {
      return res.status(403).json({ error: "Không thuộc phạm vi xem của bạn" });
    }
    const them = await query(
      `INSERT INTO document_handovers (document_id, from_user_id, from_name, to_user_id, to_name, note)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [doc.rows[0].id, req.user.sub, req.user.name, toUserId || null, toName.trim(), note || null],
    );
    res.json({ id: them.rows[0].id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Người nhận xác nhận đã nhận, hoặc từ chối.
 *
 * CHỈ ĐÚNG NGƯỜI NHẬN được xác nhận, không ai xác nhận thay. Chữ ký nhận trong sổ
 * công văn mật sinh ra để quy trách nhiệm; cho người khác bấm hộ là xoá đúng cái
 * giá trị ấy đi.
 */
app.post("/ban-giao/:id/xac-nhan", authenticate, async (req, res) => {
  const { ketQua, ghiChu } = req.body || {};
  if (!["DA_NHAN", "TU_CHOI"].includes(ketQua)) {
    return res.status(400).json({ error: "Kết quả phải là DA_NHAN hoặc TU_CHOI" });
  }
  try {
    const bg = await query("SELECT * FROM document_handovers WHERE id = $1", [req.params.id]);
    const chang = bg.rows[0];
    if (!chang) return res.status(404).json({ error: "Không tìm thấy chặng bàn giao" });
    if (chang.status !== "CHO_NHAN") return res.status(409).json({ error: "Chặng này đã được xác nhận rồi" });

    const dungNguoi = chang.to_user_id
      ? String(chang.to_user_id) === String(req.user.sub)
      : String(chang.to_name || "").trim().toLocaleLowerCase("vi") === String(req.user.name || "").trim().toLocaleLowerCase("vi");
    if (!dungNguoi) {
      await recordSecurityAudit(req.user, req.params.id, `Từ chối xác nhận nhận thay ${chang.to_name}`, req);
      return res.status(403).json({ error: `Chặng này bàn giao cho ${chang.to_name} — chỉ người đó được xác nhận.` });
    }

    await query(
      "UPDATE document_handovers SET status = $2, received_at = now(), received_note = $3 WHERE id = $1",
      [req.params.id, ketQua, ghiChu || null],
    );
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Các chặng bàn giao QUÁ HẠN — đã giao nhưng người nhận chưa xác nhận sau N giờ.
 *
 * Đây là chỗ hay đứt nhất của công văn mật: phong bì được đưa đi rồi im lặng. Không
 * có hàng đợi này thì chẳng ai biết cho tới khi có người đi tìm, mà lúc ấy thường
 * đã muộn.
 *
 * Ngưỡng để mặc định 24 giờ, chỉnh được qua tham số ?gio= để đơn vị nào cần chặt
 * hơn thì siết lại mà không phải sửa mã.
 */
app.get("/ban-giao/qua-han", authenticate, async (req, res) => {
  const gio = Math.max(1, Math.min(720, Number(req.query.gio) || 24));
  try {
    const ds = await query(
      `SELECT h.id, h.from_name, h.to_name, h.handed_at, h.note,
              d.app_id, d.code_number, d.title_summary, d.sender_name,
              d.envelope_no, d.seal_status, d.is_addressee_only,
              EXTRACT(EPOCH FROM (now() - h.handed_at)) / 3600 AS so_gio_cho
         FROM document_handovers h
         JOIN documents d ON d.id = h.document_id
        WHERE h.status = 'CHO_NHAN' AND h.handed_at < now() - ($1 || ' hours')::interval
        ORDER BY h.handed_at`,
      [String(gio)],
    );
    // Lọc theo phạm vi xem của người gọi: hàng đợi quá hạn không được thành đường
    // vòng để nhìn thấy hồ sơ ngoài phạm vi của mình.
    const trongPhamVi = ds.rows.filter(r => canReadDocument(req.user, fromRow({ ...r, document_direction: "INBOUND" }, []), "inbound"));
    res.json({ nguong: gio, chang: trongPhamVi });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Các chặng đang chờ CHÍNH NGƯỜI ĐANG ĐĂNG NHẬP xác nhận. */
app.get("/toi/cho-nhan", authenticate, async (req, res) => {
  try {
    const ds = await query(
      `SELECT h.id, h.from_name, h.handed_at, h.note,
              d.app_id, d.code_number, d.title_summary, d.sender_name,
              d.envelope_no, d.seal_status, d.is_addressee_only, d.confidentiality_code
         FROM document_handovers h
         JOIN documents d ON d.id = h.document_id
        WHERE h.status = 'CHO_NHAN'
          AND (h.to_user_id = $1 OR (h.to_user_id IS NULL AND lower(h.to_name) = lower($2)))
        ORDER BY h.handed_at`,
      [req.user.sub, req.user.name || ""],
    );
    res.json(ds.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Kiểm chuỗi băm của nhật ký kiểm toán, tìm dòng đầu tiên bị gãy.
 *
 * Tính lại mã băm của TỪNG dòng theo đúng công thức trigger dùng, rồi so. Sửa hay
 * xoá một dòng ở giữa làm gãy chuỗi từ chỗ đó trở đi, và hàm này chỉ ra đúng dòng
 * đầu tiên không khớp.
 *
 * GIỚI HẠN, phải nói rõ: người có quyền ghi thẳng vào database VẪN có thể tính lại
 * cả chuỗi sau khi sửa. Chuỗi băm biến việc sửa lén thành việc phải sửa TẤT CẢ các
 * dòng sau đó, và chỉ thật sự phát hiện được nếu mã băm dòng cuối được chốt định
 * kỳ ra ngoài database — scripts/sao-luu.sh ghi lại mốc đó trong mỗi bản sao lưu.
 */
app.get("/audit/kiem-chuoi", authenticate, requireRole("admin"), async (req, res) => {
  try {
    const ds = await query(
      // ÉP SANG TEXT NGAY TRONG SQL, đúng như trigger làm.
      //
      // ip_address là kiểu `inet`: SQL ép sang text cho ra "::ffff:172.20.0.1/128"
      // kèm hậu tố mặt nạ, còn trình điều khiển Node trả về bản KHÔNG có hậu tố đó.
      // Hai chuỗi khác nhau thì mã băm khác nhau, và phép kiểm báo "nội dung dòng đã
      // bị sửa" cho những dòng hoàn toàn nguyên vẹn — một báo động giả đủ để người
      // vận hành thôi tin vào cả cơ chế này.
      //
      // Ép cùng một cách ở cả hai nơi thì không còn chỗ cho khác biệt kiểu dữ liệu.
      `SELECT id, app_id, sort_key::text AS sort_key, actor_name, action, entity_type,
              entity_id, detail, status, user_id::text AS user_id,
              ip_address::text AS ip_address, prev_hash, entry_hash, timestamp_text
         FROM audit_logs WHERE entry_hash IS NOT NULL ORDER BY sort_key, id`,
    );
    let truoc = "GOC";
    let gay = null;
    for (const d of ds.rows) {
      const chuoi = [
        d.prev_hash ?? "", d.app_id ?? "", d.sort_key == null ? "" : String(d.sort_key),
        d.actor_name ?? "", d.action ?? "", d.entity_type ?? "", d.entity_id ?? "",
        d.detail ?? "", d.status ?? "", d.user_id == null ? "" : String(d.user_id),
        d.ip_address == null ? "" : String(d.ip_address),
      ].join("|");
      const tinhLai = createHash("sha256").update(chuoi, "utf8").digest("hex");
      if (d.prev_hash !== truoc || tinhLai !== d.entry_hash) {
        gay = {
          id: d.id, appId: d.app_id, luc: d.timestamp_text, hanhDong: d.action, nguoi: d.actor_name,
          lyDo: d.prev_hash !== truoc ? "mắt xích trỏ sai dòng trước" : "nội dung dòng đã bị sửa",
        };
        break;
      }
      truoc = d.entry_hash;
    }
    const dau = await query("SELECT entry_hash, updated_at FROM audit_chain_head WHERE id = 1");
    // Nói ra phần KHÔNG được bảo vệ.
    //
    // Trigger nối chuỗi chỉ áp từ lúc nó được cài, nên các dòng nhật ký ghi trước đó
    // không có `entry_hash` và phép kiểm bỏ qua chúng — sửa chúng sẽ không bị phát
    // hiện. Chỉ trả về mỗi `soDongCoChuoi` thì con số ấy trông như tổng số dòng, và
    // người đọc kết luận cả quyển sổ đều được canh. Một phạm vi bảo vệ bị hiểu rộng
    // hơn thực tế thì nguy hiểm hơn là không có bảo vệ, vì không ai đi kiểm lại nữa.
    const dem = await query(
      `SELECT count(*) FILTER (WHERE entry_hash IS NOT NULL) AS co_chuoi,
              count(*) FILTER (WHERE entry_hash IS NULL) AS ngoai_chuoi
         FROM audit_logs`,
    );
    const ngoaiChuoi = Number(dem.rows[0].ngoai_chuoi);
    res.json({
      soDongCoChuoi: Number(dem.rows[0].co_chuoi),
      soDongNgoaiChuoi: ngoaiChuoi,
      phamVi: ngoaiChuoi > 0
        ? `${ngoaiChuoi} dòng ghi trước khi bật cơ chế nối chuỗi nằm NGOÀI phạm vi kiểm — sửa các dòng đó sẽ không bị phát hiện.`
        : "Toàn bộ nhật ký nằm trong chuỗi.",
      nguyenVen: !gay,
      gay,
      matXichCuoi: dau.rows[0]?.entry_hash || null,
      capNhatLuc: dau.rows[0]?.updated_at || null,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --------------------------------------------------- Quan hệ giữa các văn bản
//
// Trả lời, thu hồi, đính chính, thay thế. Bốn thứ này cùng hình dạng "văn bản A ứng
// với văn bản B vì lý do X" nên dùng chung một bảng và chung hai tuyến dưới đây.

/** Tra một hàng documents theo app_id, kèm kiểm phạm vi xem. */
async function timHoSoChoPhep(user, appId, chieu) {
  const r = await query("SELECT * FROM documents WHERE app_id = $1", [appId]);
  const hang = r.rows[0];
  if (!hang) return { loi: { ma: 404, text: "Không tìm thấy công văn" } };
  const c = chieu || (hang.document_direction === "INBOUND" ? "inbound" : "outbound");
  if (!canReadDocument(user, fromRow(hang, []), c)) {
    return { loi: { ma: 403, text: "Không thuộc phạm vi xem của bạn" } };
  }
  return { hang };
}

/** Mọi văn bản liên quan tới hồ sơ này, cả chiều đi lẫn chiều đến. */
app.get("/documents/:appId/lien-quan", authenticate, async (req, res) => {
  try {
    const { hang, loi } = await timHoSoChoPhep(req.user, req.params.appId);
    if (loi) return res.status(loi.ma).json({ error: loi.text });
    const ds = await query(
      `SELECT r.id, r.relation, r.note, r.created_at,
              d.app_id, d.code_number, d.title_summary, d.document_direction,
              d.current_status, d.recall_status,
              CASE WHEN r.from_doc_id = $1 THEN 'di' ELSE 've' END AS chieu
         FROM document_relations r
         JOIN documents d ON d.id = CASE WHEN r.from_doc_id = $1 THEN r.to_doc_id ELSE r.from_doc_id END
        WHERE r.from_doc_id = $1 OR r.to_doc_id = $1
        ORDER BY r.created_at`,
      [hang.id],
    );
    res.json(ds.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Nối hồ sơ này với một văn bản khác. */
app.post("/documents/:appId/lien-quan", authenticate, async (req, res) => {
  const { toAppId, relation, note } = req.body || {};
  const HOP_LE = ["TRA_LOI", "THU_HOI", "DINH_CHINH", "THAY_THE", "LIEN_QUAN"];
  if (!toAppId || !HOP_LE.includes(relation)) {
    return res.status(400).json({ error: `Thiếu văn bản đích hoặc loại quan hệ (${HOP_LE.join(", ")})` });
  }
  try {
    const a = await timHoSoChoPhep(req.user, req.params.appId);
    if (a.loi) return res.status(a.loi.ma).json({ error: a.loi.text });
    const b = await timHoSoChoPhep(req.user, toAppId);
    if (b.loi) return res.status(b.loi.ma).json({ error: b.loi.text });
    if (a.hang.id === b.hang.id) return res.status(400).json({ error: "Văn bản không tự liên quan tới chính nó" });

    const them = await query(
      `INSERT INTO document_relations (from_doc_id, to_doc_id, relation, note, created_by)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (from_doc_id, to_doc_id, relation) DO UPDATE SET note = EXCLUDED.note
       RETURNING id`,
      [a.hang.id, b.hang.id, relation, note || null, req.user.sub],
    );
    res.json({ id: them.rows[0].id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Thu hồi, đính chính hoặc thay thế một công văn ĐÃ PHÁT HÀNH.
 *
 * Theo Nghị định 30/2020/NĐ-CP, thu hồi phải có văn bản thông báo — nên tuyến này
 * BẮT BUỘC có lý do, và cho trỏ tới văn bản thông báo qua `thongBaoAppId`.
 *
 * KHÔNG xoá và KHÔNG sửa bản đã phát hành: nó đã ra khỏi đơn vị và tồn tại ở nơi
 * khác rồi, xoá trong sổ chỉ làm sổ không khớp thực tế. Thu hồi là ghi thêm một sự
 * kiện lên trên.
 */
app.post("/documents/:appId/thu-hoi", authenticate, requireRole("vtdv", "ld", "admin"), async (req, res) => {
  const { loai, lyDo, thongBaoAppId } = req.body || {};
  const HOP_LE = ["DA_THU_HOI", "DA_DINH_CHINH", "DA_THAY_THE"];
  if (!HOP_LE.includes(loai)) return res.status(400).json({ error: `Loại phải là một trong ${HOP_LE.join(", ")}` });
  if (!lyDo || !lyDo.trim()) return res.status(400).json({ error: "Phải ghi lý do thu hồi" });
  try {
    const { hang, loi } = await timHoSoChoPhep(req.user, req.params.appId, "outbound");
    if (loi) return res.status(loi.ma).json({ error: loi.text });
    // Chỉ thu hồi được thứ đã ra khỏi đơn vị. Bản còn trong quy trình thì sửa hoặc
    // từ chối ở đúng bước của nó, không cần tới cơ chế nặng nề này.
    if (!["DA_PHAT_HANH", "DA_GUI", "LUU_TRU"].includes(hang.current_status)) {
      return res.status(409).json({
        error: `Chỉ thu hồi được công văn đã phát hành. Văn bản này đang ở trạng thái "${tenTrangThai("OUTBOUND", hang.current_status)}".`,
      });
    }
    await withTransaction(async client => {
      await client.query(
        `UPDATE documents SET recall_status = $2, recall_reason = $3, recalled_at = now(),
                              recalled_by = $4, updated_at = now() WHERE id = $1`,
        [hang.id, loai, lyDo.trim(), req.user.name || req.user.username],
      );
      if (thongBaoAppId) {
        const tb = await client.query("SELECT id FROM documents WHERE app_id = $1", [thongBaoAppId]);
        if (tb.rows[0]) {
          const kieu = loai === "DA_THU_HOI" ? "THU_HOI" : loai === "DA_DINH_CHINH" ? "DINH_CHINH" : "THAY_THE";
          await client.query(
            `INSERT INTO document_relations (from_doc_id, to_doc_id, relation, note, created_by)
             VALUES ($1, $2, $3, $4, $5) ON CONFLICT (from_doc_id, to_doc_id, relation) DO NOTHING`,
            [tb.rows[0].id, hang.id, kieu, lyDo.trim(), req.user.sub],
          );
        }
      }
    });
    await recordSecurityAudit(req.user, hang.code_number || req.params.appId, `${loai}: ${lyDo.trim()}`, req, { action: "RECALL_DOC", status: "warning" });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Xin gia hạn xử lý, và duyệt/từ chối.
 *
 * GIẢ ĐỊNH đã ghi rõ ở 02_nang_cap.sql: người xử lý xin, TRƯỞNG PHÒNG duyệt — cùng
 * cấp đã giao việc thì cũng là cấp cho thêm hạn.
 */
app.post("/documents/:appId/gia-han", authenticate, async (req, res) => {
  const { soNgay, lyDo } = req.body || {};
  const ngay = Number(soNgay);
  if (!Number.isInteger(ngay) || ngay < 1 || ngay > 90) {
    return res.status(400).json({ error: "Số ngày xin thêm phải từ 1 đến 90" });
  }
  if (!lyDo || !lyDo.trim()) return res.status(400).json({ error: "Phải ghi lý do xin gia hạn" });
  try {
    const { hang, loi } = await timHoSoChoPhep(req.user, req.params.appId, "inbound");
    if (loi) return res.status(loi.ma).json({ error: loi.text });
    await query(
      `UPDATE documents SET extension_status = 'CHO_DUYET', extension_days = $2,
                            extension_reason = $3, extension_requested_by = $4,
                            extension_decided_by = NULL, updated_at = now() WHERE id = $1`,
      [hang.id, ngay, lyDo.trim(), req.user.name || req.user.username],
    );
    await ghiThongBao({
      recipientRole: "tp",
      recipientDept: hang.assigned_dept_name || undefined,
      type: "deadline",
      title: `Xin gia hạn ${ngay} ngày: ${hang.code_number || req.params.appId}`,
      message: `${req.user.name || req.user.username} xin thêm ${ngay} ngày — ${lyDo.trim()}`,
      target: `/tp/documents/incoming/${req.params.appId}`,
    });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/documents/:appId/gia-han/duyet", authenticate, requireRole("tp", "ld", "admin"), async (req, res) => {
  const { dongY } = req.body || {};
  try {
    const { hang, loi } = await timHoSoChoPhep(req.user, req.params.appId, "inbound");
    if (loi) return res.status(loi.ma).json({ error: loi.text });
    if (hang.extension_status !== "CHO_DUYET") {
      return res.status(409).json({ error: "Hồ sơ này không có yêu cầu gia hạn đang chờ duyệt" });
    }
    // Chuyên viên bị chặn ở lớp vai trò, nhưng trưởng phòng thì vừa xin được vừa duyệt
    // được — và chính trưởng phòng là người đặt hạn ban đầu. Tự cho mình thêm hạn thì
    // hạn xử lý thôi là một cam kết, nên phải là người khác duyệt.
    const nguoiXin = hang.extension_requested_by;
    if (nguoiXin && nguoiXin === (req.user.name || req.user.username)) {
      await recordSecurityAudit(req.user, hang.code_number || req.params.appId,
        `Từ chối tự duyệt gia hạn do chính mình xin (${hang.extension_days} ngày)`, req);
      return res.status(403).json({ error: "Người xin gia hạn không tự duyệt được — cần người khác duyệt" });
    }
    if (dongY) {
      // Cộng thẳng vào hạn xử lý. Giữ nguyên hạn cũ rồi bắt người đọc tự cộng là
      // chỗ chắc chắn có người tính nhầm.
      await query(
        `UPDATE documents
            SET deadline_text = to_char(
                  COALESCE(to_date(deadline_text, 'DD/MM/YYYY'), now()::date) + (extension_days || ' days')::interval,
                  'DD/MM/YYYY'),
                extension_status = 'DA_DUYET', extension_decided_by = $2, updated_at = now()
          WHERE id = $1`,
        [hang.id, req.user.name || req.user.username],
      );
      // Hạn trong bảng phân công phải đi theo.
      //
      // Trước đây chỉ `documents.deadline_text` được cộng, còn `assignments.due_date`
      // giữ nguyên hạn cũ — hai chỗ nói hai hạn khác nhau cho cùng một việc. Chưa lộ
      // ra vì giao diện chưa đọc tuyến lịch sử phân công, nhưng một hồ sơ đã gia hạn
      // mà bảng phân công vẫn báo quá hạn là thứ sẽ làm người dùng thôi tin cả hai.
      await query(
        `UPDATE assignments SET due_date = to_date(
             (SELECT deadline_text FROM documents WHERE id = $1), 'DD/MM/YYYY')
          WHERE document_id = $1 AND due_date IS NOT NULL`,
        [hang.id],
      );
    } else {
      await query(
        "UPDATE documents SET extension_status = 'TU_CHOI', extension_decided_by = $2, updated_at = now() WHERE id = $1",
        [hang.id, req.user.name || req.user.username],
      );
    }
    const sau = await query("SELECT deadline_text, extension_status FROM documents WHERE id = $1", [hang.id]);
    // Người xin phải biết kết quả, dù duyệt hay từ chối. Vai trò tra theo tên vì hồ sơ
    // chỉ lưu tên người xin; không tra được thì coi là chuyên viên — đúng với hầu hết.
    const vaiTroNguoiXin = (await vaiTroTheoTen(nguoiXin)) || "cv";
    await ghiThongBao({
      recipientRole: vaiTroNguoiXin,
      recipientName: nguoiXin || undefined,
      type: "deadline",
      title: dongY
        ? `Gia hạn được duyệt: ${hang.code_number || req.params.appId}`
        : `Gia hạn bị từ chối: ${hang.code_number || req.params.appId}`,
      message: dongY
        ? `${req.user.name || req.user.username} đã duyệt thêm ${hang.extension_days} ngày. Hạn xử lý mới: ${sau.rows[0].deadline_text}.`
        : `${req.user.name || req.user.username} không đồng ý gia hạn. Hạn xử lý vẫn là ${sau.rows[0].deadline_text || "chưa đặt"}.`,
      target: `/${vaiTroNguoiXin}/documents/incoming/${req.params.appId}`,
    });
    res.json({ ok: true, hanMoi: sau.rows[0].deadline_text, trangThai: sau.rows[0].extension_status });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Hồ sơ công việc, thời hạn bảo quản và tiêu hủy — xem hoSoCongViec.js
dangKyTuyenHoSo(app, {
  query, authenticate, requireRole, isSameDepartment,
  timHoSoChoPhep, recordSecurityAudit,
});

// Theo dõi nơi nhận và trạng thái phát hành — xem noiNhan.js
dangKyTuyenNoiNhan(app, { query, authenticate, requireRole, timHoSoChoPhep, recordSecurityAudit });

// Phiên bản dự thảo và so sánh hai bản — xem phienBan.js
dangKyTuyenPhienBan(app, { query, authenticate, timHoSoChoPhep });

/**
 * Chạy một lượt quét nhắc hạn ngay, không đợi hẹn giờ.
 *
 * Có tuyến này để người vận hành kiểm được cơ chế đang sống hay đã chết mà không
 * phải khởi động lại API — và để bài kiểm thử khẳng định được TÍNH LŨY ĐẲNG: gọi
 * hai lần liên tiếp thì lần hai phải tạo 0 thông báo.
 */
app.post("/admin/nhac-han/quet", authenticate, requireRole("admin"), async (req, res) => {
  try {
    res.json(await quetVaNhacHan(query));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Báo cáo độ chính xác OCR — xem baoCaoOcr.js
dangKyTuyenBaoCaoOcr(app, {
  query, authenticate,
  thuMucMoc: [
    "/app/database/moc-do",
    resolve(process.cwd(), "database/moc-do"),
    resolve(dirname(fileURLToPath(import.meta.url)), "../../../database/moc-do"),
  ].find(p => existsSync(p)),
});

// Chuyển xử lý và phối hợp nhiều phòng ban — xem phoiHop.js
dangKyTuyenPhoiHop(app, {
  query, withTransaction, authenticate, requireRole, timHoSoChoPhep, recordSecurityAudit, isSameDepartment,
});

dangKyTuyenPades(app, {
  query, authenticate, buildSignedPdf, getSetting, fromRow, writeFile, recordSecurityAudit,
  docTep: readFileBuffer, docDuongTep: readFileStreamPath,
});

// ------------------------------------------- Chứng thư số và bản ghi chữ ký
// Trước đây chứng thư chỉ nằm trong IndexedDB của từng trình duyệt: cùng một người
// ký trên hai máy ra hai serial khác nhau, xóa dữ liệu trình duyệt là mất khóa, và
// quản trị viên không thấy được chứng thư của ai. Ba bảng nghiệp vụ trong lược đồ
// (certificates, digital_signatures, signature_verifications) chưa từng có dòng nào.

/** Đăng ký chứng thư (khóa CÔNG KHAI) lên máy chủ. Khóa bí mật không bao giờ rời trình duyệt. */
app.post("/certificates", authenticate, async (req, res) => {
  const { serial, subject, issuer, publicKeyPem, validFrom, validTo, trustLevel, chainPem } = req.body || {};
  if (!serial || !publicKeyPem) {
    return res.status(400).json({ error: "Thiếu serial hoặc khóa công khai" });
  }
  if (!/-----BEGIN PUBLIC KEY-----/.test(publicKeyPem)) {
    return res.status(400).json({ error: "Khóa công khai phải ở định dạng PEM" });
  }
  // valid_from/valid_to là NOT NULL trong lược đồ, nhưng tuyến này vẫn cho truyền
  // null — thiếu là vỡ ở tầng database và trả 500 kèm nguyên văn thông báo Postgres,
  // vừa khó hiểu vừa lộ tên cột. Chứng thư không có thời hạn hiệu lực thì cũng không
  // kiểm được "còn hạn hay chưa", nên đây là dữ liệu bắt buộc chứ không phải tùy chọn.
  if (!validFrom || !validTo) {
    return res.status(400).json({ error: "Chứng thư phải có thời hạn hiệu lực (validFrom và validTo)" });
  }
  const MUC_TIN_CAY = ["SELF_SIGNED", "TRUSTED", "UNTRUSTED"];
  if (trustLevel && !MUC_TIN_CAY.includes(trustLevel)) {
    return res.status(400).json({ error: `Mức tin cậy phải là một trong ${MUC_TIN_CAY.join(", ")}` });
  }
  // Chỉ quản trị viên được khai một chứng thư là TIN CẬY. Để người dùng tự khai thì
  // mức tin cậy chẳng nói lên điều gì — ai cũng tự dán nhãn cho mình được.
  if (trustLevel === "TRUSTED" && req.user.role !== "admin") {
    return res.status(403).json({ error: "Chỉ quản trị viên được đánh dấu chứng thư là tin cậy" });
  }
  try {
    // Serial đã thuộc về NGƯỜI KHÁC thì từ chối.
    //
    // Trước đây câu lệnh là ON CONFLICT (certificate_serial) DO UPDATE SET
    // subject_name = EXCLUDED.subject_name — nên bất kỳ ai đăng nhập cũng ĐỔI ĐƯỢC
    // tên chủ thể trên chứng thư của người khác chỉ bằng cách đăng ký trùng serial,
    // và nhận về HTTP 200 như thể vừa đăng ký chứng thư của chính mình. Đã tái hiện:
    // chuyên viên đổi tên chủ thể trên chứng thư của lãnh đạo.
    const daCo = await query(
      "SELECT id, user_id, certificate_serial FROM certificates WHERE certificate_serial = $1",
      [serial],
    );
    if (daCo.rows[0] && daCo.rows[0].user_id !== req.user.sub) {
      await recordSecurityAudit(req.user, serial,
        "Từ chối đăng ký chứng thư mang serial của người khác", req);
      return res.status(409).json({ error: "Serial này đã thuộc về một tài khoản khác" });
    }

    const saved = await query(
      `INSERT INTO certificates (user_id, certificate_serial, issuer_name, subject_name,
                                 public_key_pem, valid_from, valid_to, uploaded_by, uploaded_at,
                                 trust_level, chain_pem)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $1, now(), COALESCE($8, 'SELF_SIGNED'), $9)
       ON CONFLICT (certificate_serial) DO UPDATE
         SET subject_name = EXCLUDED.subject_name,
             chain_pem = COALESCE(EXCLUDED.chain_pem, certificates.chain_pem)
       RETURNING id, certificate_serial, is_revoked, trust_level,
                 (xmax = 0) AS la_moi`,
      [req.user.sub, serial, issuer || "EPU Demo CA", subject || req.user.name,
       publicKeyPem, validFrom, validTo, trustLevel || null, chainPem || null],
    );
    const ct = saved.rows[0];
    if (ct.la_moi) {
      await query(
        `INSERT INTO certificate_events (certificate_id, event_type, detail, actor_name, actor_user_id)
         VALUES ($1, 'CAP_MOI', $2, $3, $4)`,
        [ct.id, `Đăng ký chứng thư ${serial} · hiệu lực ${validFrom} → ${validTo}`,
         req.user.name || req.user.username, req.user.sub],
      );
    }
    res.json(ct);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Thu hồi một chứng thư số.
 *
 * Phép kiểm lúc ký ĐÃ chặn chứng thư bị thu hồi (`chuKySo.js`), nhưng trước đây
 * không có tuyến nào đặt được `is_revoked` — màn quản trị hiện cột "đã thu hồi" mà
 * không có cách bật nó. Một cơ chế nửa vời như thế còn nguy hơn không có: người vận
 * hành tưởng khoá lộ thì vô hiệu hoá được, đến lúc cần mới biết là không.
 *
 * KHÔNG làm mất hiệu lực các chữ ký đã ký TRƯỚC thời điểm thu hồi — đó đúng là cách
 * PKI hoạt động, và cũng là điều kiện để chống chối bỏ còn ý nghĩa. Thu hồi chỉ chặn
 * lần ký TIẾP THEO.
 */
// Đường dẫn theo đúng chỗ giao diện đã gọi từ trước (`/certificates/:serial/revoke`).
// Nút "Thu hồi" trên màn Quản lý chứng thư số vốn đã có, nhưng tuyến này CHƯA TỪNG
// tồn tại — nên mọi lần bấm đều rơi vào 404 và hiện "Thu hồi chứng thư thất bại".
app.post("/certificates/:serial/revoke", authenticate, requireRole("admin"), async (req, res) => {
  const { lyDo } = req.body || {};
  if (!lyDo || !lyDo.trim()) return res.status(400).json({ error: "Phải ghi lý do thu hồi chứng thư" });
  try {
    const c = await query(
      "SELECT id, certificate_serial, is_revoked, user_id FROM certificates WHERE certificate_serial = $1",
      [req.params.serial],
    );
    if (!c.rows[0]) return res.status(404).json({ error: "Không tìm thấy chứng thư" });
    if (c.rows[0].is_revoked) return res.status(409).json({ error: "Chứng thư này đã bị thu hồi trước đó" });
    const dem = await query(
      "SELECT count(*)::int AS n FROM digital_signatures WHERE certificate_id = $1",
      [c.rows[0].id],
    );
    await query(
      "UPDATE certificates SET is_revoked = true, revoked_at = now(), revoke_reason = $2 WHERE id = $1",
      [c.rows[0].id, lyDo.trim()],
    );
    await query(
      `INSERT INTO certificate_events (certificate_id, event_type, detail, actor_name, actor_user_id)
       VALUES ($1, 'THU_HOI', $2, $3, $4)`,
      [c.rows[0].id, `${lyDo.trim()} (đã dùng ký ${dem.rows[0].n} văn bản)`,
       req.user.name || req.user.username, req.user.sub],
    );
    await recordSecurityAudit(req.user, c.rows[0].certificate_serial,
      `Thu hồi chứng thư số: ${lyDo.trim()} (đã dùng ký ${dem.rows[0].n} văn bản — các chữ ký đó vẫn giữ nguyên hiệu lực)`, req,
      { action: "REVOKE_CERTIFICATE", status: "warning", entityType: "CERTIFICATE" });
    res.json({ ok: true, soChuKyDaKy: dem.rows[0].n });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Lịch sử vòng đời một chứng thư: cấp mới, gia hạn, thay khóa, thu hồi, đổi tin cậy.
 *
 * Câu hỏi cần trả lời khi có tranh chấp không phải "chứng thư này hiện ra sao" mà
 * "lúc ký văn bản đó, nó đang ở tình trạng nào" — nên phải là dòng thời gian chứ
 * không phải vài cột trạng thái hiện tại.
 */
app.get("/certificates/:serial/lich-su", authenticate, async (req, res) => {
  try {
    const c = await query(
      "SELECT id, user_id FROM certificates WHERE certificate_serial = $1", [req.params.serial]);
    if (!c.rows[0]) return res.status(404).json({ error: "Không tìm thấy chứng thư" });
    // Chủ chứng thư hoặc quản trị viên. Chứng thư của người khác không phải việc của ai.
    if (req.user.role !== "admin" && c.rows[0].user_id !== req.user.sub) {
      return res.status(403).json({ error: "Chỉ chủ chứng thư hoặc quản trị viên xem được lịch sử này" });
    }
    const ds = await query(
      `SELECT event_type, detail, actor_name, created_at
         FROM certificate_events WHERE certificate_id = $1 ORDER BY created_at`,
      [c.rows[0].id]);
    res.json(ds.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Đổi mức tin cậy của một chứng thư — chỉ quản trị viên. */
app.post("/certificates/:serial/muc-tin-cay", authenticate, requireRole("admin"), async (req, res) => {
  const { mucTinCay, lyDo } = req.body || {};
  const MUC = ["SELF_SIGNED", "TRUSTED", "UNTRUSTED"];
  if (!MUC.includes(mucTinCay)) {
    return res.status(400).json({ error: `Mức tin cậy phải là một trong ${MUC.join(", ")}` });
  }
  if (!lyDo?.trim()) return res.status(400).json({ error: "Phải ghi căn cứ đổi mức tin cậy" });
  try {
    const c = await query(
      "SELECT id, trust_level FROM certificates WHERE certificate_serial = $1", [req.params.serial]);
    if (!c.rows[0]) return res.status(404).json({ error: "Không tìm thấy chứng thư" });
    await query("UPDATE certificates SET trust_level = $2 WHERE id = $1", [c.rows[0].id, mucTinCay]);
    await query(
      `INSERT INTO certificate_events (certificate_id, event_type, detail, actor_name, actor_user_id)
       VALUES ($1, 'DOI_TIN_CAY', $2, $3, $4)`,
      [c.rows[0].id, `${c.rows[0].trust_level} → ${mucTinCay}: ${lyDo.trim()}`,
       req.user.name || req.user.username, req.user.sub]);
    await recordSecurityAudit(req.user, req.params.serial,
      `Đổi mức tin cậy chứng thư ${c.rows[0].trust_level} → ${mucTinCay}: ${lyDo.trim()}`, req, { action: "CHANGE_CERT_TRUST", status: "success", entityType: "CERTIFICATE" });
    res.json({ ok: true, mucTinCay });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Sổ đăng ký chứng thư — quản trị viên thấy toàn bộ, người khác chỉ thấy của mình */
app.get("/certificates", authenticate, async (req, res) => {
  try {
    const isAdmin = req.user.role === "admin";
    const result = await query(
      `SELECT c.id, c.certificate_serial, c.issuer_name, c.subject_name, c.valid_from, c.valid_to,
              c.is_revoked, c.revoked_at, c.revoke_reason, c.trust_level,
              (c.chain_pem IS NOT NULL) AS co_chuoi,
              u.full_name AS owner_name, u.username AS owner_username,
              (SELECT count(*) FROM digital_signatures s WHERE s.certificate_id = c.id) AS usage_count
       FROM certificates c
       LEFT JOIN users u ON u.id = c.user_id
       ${isAdmin ? "" : "WHERE c.user_id = $1"}
       ORDER BY c.uploaded_at DESC`,
      isAdmin ? [] : [req.user.sub],
    );
    res.json(result.rows.map(row => ({
      id: row.id,
      serial: row.certificate_serial,
      issuer: row.issuer_name,
      subject: row.subject_name,
      validFrom: row.valid_from,
      validTo: row.valid_to,
      isRevoked: row.is_revoked,
      revokedAt: row.revoked_at,
      revokeReason: row.revoke_reason,
      trustLevel: row.trust_level,
      coChuoiChungThu: row.co_chuoi,
      ownerName: row.owner_name,
      ownerUsername: row.owner_username,
      usageCount: Number(row.usage_count),
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Thu hồi chứng thư — chỉ quản trị viên, và ghi nhật ký vì đây là hành động có hậu quả */
app.post("/certificates/:serial/revoke", authenticate, requireRole("admin"), async (req, res) => {
  try {
    const updated = await query(
      "UPDATE certificates SET is_revoked = true, revoked_at = now() WHERE certificate_serial = $1 RETURNING id",
      [req.params.serial],
    );
    if (updated.rowCount === 0) return res.status(404).json({ error: "Không tìm thấy chứng thư" });
    await query(
      `INSERT INTO audit_logs (app_id, timestamp_text, sort_key, actor_name, role_label, action,
                               entity_type, entity_id, detail, status, user_id, ip_address)
       VALUES ($1, to_char(now(), 'HH24:MI:SS DD/MM/YYYY'), $2, $3, $4, 'REVOKE_CERT', 'CERTIFICATE', $5, $6, 'warning', $7, $8)`,
      [maAuditMoi("revoke"), Date.now(), req.user.name || req.user.username, req.user.role,
       req.params.serial, `Thu hồi chứng thư ${req.params.serial}`,
       req.user?.sub || null, diaChiIp(req)],
    ).catch(() => {});
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Ghi một lần ký vào sổ chữ ký số */
/**
 * Ghi một chữ ký số. MÁY CHỦ TỰ XÁC MINH trước khi ghi.
 *
 * Trước đây tuyến này chỉ chép lại những gì trình duyệt gửi: một chuỗi base64 bất
 * kỳ kèm certificateSerial của người khác vẫn vào bảng với trạng thái SUCCESS.
 * Chữ ký số mà không ai kiểm thì không còn là bằng chứng chống chối bỏ.
 *
 * Và ghi chữ ký PHẢI đi cùng việc chuyển trạng thái trong MỘT giao dịch. Trước đây
 * trình duyệt bắn `recordSignature` đi rồi quên (`.catch(() => {})`) và đổi trạng
 * thái ngay sau đó bất kể kết quả — nên khi tuyến này hỏng, hồ sơ vẫn hiện "đã ký"
 * mà trên máy chủ không có lấy một chữ ký nào. Đó là kiểu sai tệ nhất: hồ sơ trông
 * hợp lệ, chỉ thiếu đúng cái làm nên tính hợp lệ.
 */
app.post("/signatures", authenticate, async (req, res) => {
  const { documentAppId, signature } = req.body || {};
  if (!documentAppId || !signature?.signatureB64) {
    return res.status(400).json({ error: "Thiếu công văn hoặc bản ghi chữ ký" });
  }
  try {
    const ketQua = await withTransaction(async client => {
      // FOR UPDATE: khoá hàng công văn suốt giao dịch, để hai lượt ký gửi cùng lúc
      // không cùng đọc ra trạng thái cũ rồi cùng ghi đè
      const doc = await client.query("SELECT * FROM documents WHERE app_id = $1 FOR UPDATE", [documentAppId]);
      if (doc.rows.length === 0) return { ma: 404, loi: "Không tìm thấy công văn" };
      const hang = doc.rows[0];

      // Mỗi văn bản ký MỘT lần, và chỉ ở bước chờ ký. Ghi chữ ký xong là hàng đã
      // sang DA_KY_SO; bấm ký lần nữa (nút còn sáng vì lượt lưu sau đó hỏng — #26)
      // mà ghi thêm là hai chữ ký trên một văn bản, không còn nói được bản ghi nào
      // là chữ ký thật. Kiểm quyền bên dưới không bắt được ca này: trạng thái đích
      // trùng trạng thái hiện tại thì nó bỏ qua bước xét chuyển trạng thái.
      if (hang.current_status !== "CHO_KY_SO") {
        return {
          ma: 409,
          loi: hang.current_status === "DA_KY_SO"
            ? "Công văn này đã được ký số — không ký lại được"
            : `Công văn không ở bước chờ ký số (đang ở ${hang.current_status})`,
        };
      }

      // Quy tắc 8 và 13: chỉ đúng người được giao mới ký, TP phải có ủy quyền còn
      // hiệu lực. Kiểm ở đây nữa để gọi thẳng API cũng không lách được.
      try {
        assertCanSaveDocument(req.user, hang.document_direction, hang, { ...fromRow(hang, []), current_status: "DA_KY_SO" });
      } catch (tuChoi) {
        if (tuChoi instanceof AuthorizationError) {
          await recordSecurityAudit(req.user, hang.code_number || documentAppId, `Từ chối ký: ${tuChoi.message}`, req);
          return { ma: 403, loi: tuChoi.message };
        }
        throw tuChoi;
      }

      const cert = await client.query(
        "SELECT * FROM certificates WHERE certificate_serial = $1", [signature.certificateSerial],
      );
      const kiem = kiemMotLanKy({
        doc: fromRow(hang, []),
        chuKy: signature,
        hangChungThu: cert.rows[0] || null,
        nguoiKyId: req.user.sub,
      });
      if (!kiem.dat) {
        // Ghi lại cả lần ký bị từ chối: một chữ ký không qua được kiểm là dấu hiệu
        // đáng lần, không phải chuyện im lặng bỏ qua.
        await recordSecurityAudit(req.user, hang.code_number || documentAppId,
          `Từ chối ghi chữ ký (${kiem.buoc}): ${kiem.lyDo}`, req);
        return { ma: 400, loi: `Chữ ký không hợp lệ — ${kiem.lyDo}` };
      }

      const inserted = await client.query(
        `INSERT INTO digital_signatures (document_id, signer_user_id, certificate_id, signature_algorithm,
                                         hash_algorithm, source_file_hash_sha256, signature_value,
                                         signed_at, signature_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'SUCCESS')
         RETURNING id`,
        [hang.id, req.user.sub, cert.rows[0]?.id ?? null,
         signature.algorithm, signature.hashAlgorithm, signature.contentHashSha256,
         signature.signatureB64, signature.signedAtIso],
      );

      // Chuyển trạng thái NGAY TRONG giao dịch này. Ghi được chữ ký mà không đổi
      // được trạng thái, hay ngược lại, đều là hồ sơ sai — nên hoặc cả hai, hoặc
      // không gì cả.
      await client.query(
        `UPDATE documents SET current_status = 'DA_KY_SO', signature_status = 'SUCCESS',
                              signer_name = COALESCE(signer_name, $2), signed_at_text = $3, updated_at = now()
           WHERE id = $1`,
        [hang.id, signature.signerName || null, signature.signedAtIso || null],
      );
      // Giấy ủy quyền dùng xong NGAY TRONG giao dịch ghi chữ ký — không đợi lượt
      // lưu hồ sơ từ trình duyệt, vì lượt đó có thể không bao giờ tới (#26).
      if (hang.signing_delegation?.status === "active") {
        const daDung = { ...hang.signing_delegation, status: "consumed", consumedAt: new Date().toISOString() };
        await client.query("UPDATE documents SET signing_delegation = $2 WHERE id = $1", [hang.id, JSON.stringify(daDung)]);
        await client.query(
          "UPDATE signing_delegations SET status = 'CONSUMED', consumed_at = now() WHERE document_id = $1 AND status = 'ACTIVE'",
          [hang.id],
        );
      }
      return { ma: 200, id: inserted.rows[0].id };
    });

    if (ketQua.loi) return res.status(ketQua.ma).json({ error: ketQua.loi });
    res.json({ id: ketQua.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Lãnh đạo KÝ SỐ quyết định phê duyệt kết quả công văn ĐẾN (List bug P2 #25).
 *
 * Công văn đi có cả quy trình ký số; công văn đến thì trước đây Lãnh đạo bấm "Phê
 * duyệt" là xong — không có gì chứng minh ai đã duyệt và duyệt cái gì. Tuyến này ghi
 * chữ ký RSA của Lãnh đạo trên payload phê duyệt (kết quả xử lý, người xử lý, ý kiến,
 * quyết định). MÁY CHỦ TỰ XÁC MINH trước khi ghi, y như /signatures.
 *
 * Chỉ ghi chữ ký, KHÔNG đổi trạng thái: việc đổi trạng thái đi qua PUT /documents
 * như mọi bước khác để lịch sử xử lý, nhật ký và thông báo được sinh đúng một chỗ.
 * Chữ ký nằm ở bảng chỉ-ghi-thêm digital_signatures, không đụng cột chữ ký của công
 * văn đi trên hàng documents — cột ấy bị mỗi lần lưu ghi đè.
 */
app.post("/documents/:appId/ky-phe-duyet", authenticate, requireRole("ld"), async (req, res) => {
  const { signature, quyetDinh, yKien } = req.body || {};
  if (!signature?.signatureB64 || !["HOAN_TAT", "DANG_XU_LY"].includes(quyetDinh)) {
    return res.status(400).json({ error: "Thiếu chữ ký hoặc quyết định phê duyệt" });
  }
  try {
    const ketQua = await withTransaction(async client => {
      const doc = await client.query("SELECT * FROM documents WHERE app_id = $1 FOR UPDATE", [req.params.appId]);
      if (doc.rows.length === 0) return { ma: 404, loi: "Không tìm thấy công văn" };
      const hang = doc.rows[0];
      if (hang.document_direction !== "INBOUND") return { ma: 400, loi: "Chỉ ký phê duyệt cho công văn đến" };
      if (hang.current_status !== "CHO_DUYET_LD") {
        return { ma: 409, loi: "Công văn không ở bước chờ Lãnh đạo duyệt kết quả" };
      }
      const cert = await client.query(
        "SELECT * FROM certificates WHERE certificate_serial = $1", [signature.certificateSerial],
      );
      const kiem = kiemMotLanKyPheDuyet({
        doc: fromRow(hang, []),
        chuKy: signature,
        hangChungThu: cert.rows[0] || null,
        nguoiKyId: req.user.sub,
        yKien: yKien || "",
        quyetDinh,
      });
      if (!kiem.dat) {
        await recordSecurityAudit(req.user, hang.code_number || req.params.appId,
          `Từ chối ghi chữ ký phê duyệt (${kiem.buoc}): ${kiem.lyDo}`, req);
        return { ma: 400, loi: `Chữ ký phê duyệt không hợp lệ — ${kiem.lyDo}` };
      }
      const inserted = await client.query(
        `INSERT INTO digital_signatures (document_id, signer_user_id, certificate_id, signature_algorithm,
                                         hash_algorithm, source_file_hash_sha256, signature_value,
                                         signed_at, signature_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'SUCCESS')
         RETURNING id`,
        [hang.id, req.user.sub, cert.rows[0]?.id ?? null,
         signature.algorithm, signature.hashAlgorithm, signature.contentHashSha256,
         signature.signatureB64, signature.signedAtIso],
      );
      return { ma: 200, id: inserted.rows[0].id };
    });
    if (ketQua.loi) return res.status(ketQua.ma).json({ error: ketQua.loi });
    res.json({ id: ketQua.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Chữ ký phê duyệt gần nhất của một công văn đến: ai ký, lúc nào, chứng thư nào. */
app.get("/documents/:appId/chu-ky-phe-duyet", authenticate, async (req, res) => {
  try {
    const { hang, loi } = await timHoSoChoPhep(req.user, req.params.appId, "inbound");
    if (loi) return res.status(loi.ma).json({ error: loi.text });
    const kq = await query(
      `SELECT s.signed_at, s.source_file_hash_sha256, u.full_name, c.certificate_serial, c.subject_name
         FROM digital_signatures s
         LEFT JOIN users u ON u.id = s.signer_user_id
         LEFT JOIN certificates c ON c.id = s.certificate_id
        WHERE s.document_id = $1 AND s.signature_status = 'SUCCESS'
        ORDER BY s.signed_at DESC LIMIT 1`,
      [hang.id],
    );
    if (kq.rows.length === 0) return res.json(null);
    const r = kq.rows[0];
    res.json({
      nguoiKy: r.full_name || null,
      luc: r.signed_at,
      serial: r.certificate_serial || null,
      chuThe: r.subject_name || null,
      maBam: r.source_file_hash_sha256 || null,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Ghi một lần xác minh chữ ký.
 * Lưu thành LỊCH SỬ chứ không ghi đè: cột jsonb trên `documents` chỉ giữ kết quả gần
 * nhất, không dùng làm bằng chứng chống chối bỏ được.
 */
app.post("/signature-verifications", authenticate, async (req, res) => {
  const { documentAppId, result, note } = req.body || {};
  if (!documentAppId) return res.status(400).json({ error: "Thiếu dữ liệu xác minh" });
  try {
    const signature = await query(
      `SELECT s.*, d.app_id AS doc_app_id FROM digital_signatures s
       JOIN documents d ON d.id = s.document_id
       WHERE d.app_id = $1 ORDER BY s.signed_at DESC LIMIT 1`,
      [documentAppId],
    );
    if (signature.rows.length === 0) {
      return res.status(404).json({ error: "Công văn chưa có bản ghi chữ ký trên máy chủ" });
    }
    const chuKy = signature.rows[0];

    // MÁY CHỦ TỰ XÁC MINH LẠI, không ghi phán quyết trình duyệt gửi lên.
    //
    // Một bản ghi "VALID" do client khai là vô giá trị làm bằng chứng: ai gọi được
    // API cũng khai được. Ở đây dựng lại payload từ hàng công văn HIỆN TẠI rồi kiểm
    // chữ ký đã lưu — nên nếu nội dung bị sửa sau khi ký, lần xác minh này phát
    // hiện ra, đúng cái mà việc xác minh sinh ra để làm.
    const doc = await query("SELECT * FROM documents WHERE app_id = $1", [documentAppId]);
    const cert = chuKy.certificate_id
      ? await query("SELECT * FROM certificates WHERE id = $1", [chuKy.certificate_id])
      : { rows: [] };

    const kiem = kiemMotLanKy({
      doc: fromRow(doc.rows[0], []),
      chuKy: {
        signatureB64: chuKy.signature_value,
        algorithm: chuKy.signature_algorithm,
        hashAlgorithm: chuKy.hash_algorithm,
        contentHashSha256: chuKy.source_file_hash_sha256,
        signerName: doc.rows[0].signer_name,
        signedAtIso: chuKy.signed_at instanceof Date ? chuKy.signed_at.toISOString() : chuKy.signed_at,
      },
      hangChungThu: cert.rows[0] || null,
      nguoiKyId: chuKy.signer_user_id,
    });

    const ketLuan = kiem.dat ? "VALID" : "INVALID";
    const ghiChu = [note, kiem.dat ? "" : `Máy chủ: ${kiem.lyDo}`].filter(Boolean).join(" · ") || null;
    await query(
      `INSERT INTO signature_verifications (signature_id, verified_by, verification_time,
                                            verification_result, verification_note)
       VALUES ($1, $2, now(), $3, $4)`,
      [chuKy.id, req.user.sub, ketLuan, ghiChu],
    );
    // Trả về cả kết luận của máy chủ và của client để giao diện đối chiếu: hai bên
    // lệch nhau là dấu hiệu đáng lần, không được im lặng chọn một bên.
    res.json({ ok: true, ketLuan, lyDo: kiem.lyDo, clientBao: result || null, lechVoiClient: Boolean(result) && result !== ketLuan });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ------------------------------------------------ Mẫu nét ký của người dùng
// Chỉ là phần hiển thị trên bản PDF; giá trị pháp lý nằm ở chữ ký số RSA.
const MAX_SIGNATURE_IMAGE_BYTES = 512 * 1024;

app.get("/me/signatures", authenticate, async (req, res) => {
  try {
    const result = await query(
      `SELECT id, name, image_data, source, is_default, created_at
       FROM user_signatures WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC`,
      [req.user.sub],
    );
    res.json(result.rows.map(row => ({
      id: row.id,
      name: row.name,
      imageData: row.image_data,
      source: row.source,
      isDefault: row.is_default,
      createdAt: row.created_at,
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/me/signatures", authenticate, async (req, res) => {
  const { name, imageData, source, isDefault } = req.body || {};
  if (!name?.trim()) return res.status(400).json({ error: "Thiếu tên mẫu chữ ký" });
  if (!/^data:image\/(png|jpeg);base64,/.test(imageData || "")) {
    return res.status(400).json({ error: "Ảnh chữ ký phải là PNG hoặc JPG" });
  }
  if (imageData.length > MAX_SIGNATURE_IMAGE_BYTES) {
    return res.status(413).json({ error: "Ảnh chữ ký quá lớn (tối đa 512 KB)" });
  }
  if (!["draw", "upload"].includes(source)) {
    return res.status(400).json({ error: "Nguồn chữ ký không hợp lệ" });
  }
  try {
    const created = await withTransaction(async client => {
      if (isDefault) {
        await client.query("UPDATE user_signatures SET is_default = false WHERE user_id = $1", [req.user.sub]);
      }
      const inserted = await client.query(
        `INSERT INTO user_signatures (user_id, name, image_data, source, is_default)
         VALUES ($1, $2, $3, $4, $5) RETURNING id, created_at`,
        [req.user.sub, name.trim(), imageData, source, Boolean(isDefault)],
      );
      return inserted.rows[0];
    });
    res.status(201).json({ id: created.id, name: name.trim(), imageData, source, isDefault: Boolean(isDefault), createdAt: created.created_at });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete("/me/signatures/:id", authenticate, async (req, res) => {
  try {
    const deleted = await query(
      "DELETE FROM user_signatures WHERE id = $1 AND user_id = $2",
      [req.params.id, req.user.sub],
    );
    if (deleted.rowCount === 0) return res.status(404).json({ error: "Không tìm thấy mẫu chữ ký" });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ------------------------------------------------ Ma trận phân quyền (RBAC)
// Nguồn sự thật là bảng `role_permissions`. Giao diện dùng để ẩn/hiện menu, còn
// máy chủ dùng chính bảng này để chặn — người dùng sửa localStorage không qua được.

const rbacCache = { value: null, expiresAt: 0 };

async function loadPermissionMatrix() {
  if (rbacCache.value && Date.now() < rbacCache.expiresAt) return rbacCache.value;
  const result = await query("SELECT role_code, permission, enabled FROM role_permissions");
  const matrix = {};
  for (const row of result.rows) {
    matrix[row.role_code] ??= {};
    matrix[row.role_code][row.permission] = row.enabled;
  }
  rbacCache.value = matrix;
  rbacCache.expiresAt = Date.now() + 10_000;
  return matrix;
}

/** Chặn endpoint theo quyền đã cấu hình, thay vì chỉ theo tên vai trò */
function requirePermission(permission) {
  return async (req, res, next) => {
    try {
      const matrix = await loadPermissionMatrix();
      if (matrix[req.user?.role]?.[permission]) return next();
      await recordSecurityAudit(req.user, permission, `Từ chối truy cập: thiếu quyền ${permission}`, req);
      res.status(403).json({ error: `${nguoiGoi(req.user)} chưa được cấp quyền "${permission}"` });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  };
}

app.get("/permissions", authenticate, async (_req, res) => {
  try {
    const result = await query(
      "SELECT role_code, permission, enabled FROM role_permissions ORDER BY role_code, permission",
    );
    res.json(result.rows.map(row => ({
      role: row.role_code,
      permission: row.permission,
      enabled: row.enabled,
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Ghi ma trận phân quyền — chỉ quản trị viên, và không được tự khoá mình ra ngoài */
app.put("/permissions", authenticate, requireRole("admin"), async (req, res) => {
  const entries = Array.isArray(req.body) ? req.body : [];
  if (entries.length === 0) return res.status(400).json({ error: "Không có thay đổi nào" });

  const forbidden = entries.find(
    item => item.role === "admin" && item.permission === "roles.manage" && item.enabled === false,
  );
  if (forbidden) {
    return res.status(400).json({ error: "Không thể tắt quyền quản lý phân quyền của Quản trị viên" });
  }

  try {
    await withTransaction(async client => {
      for (const item of entries) {
        await client.query(
          `INSERT INTO role_permissions (role_code, permission, enabled, updated_by, updated_at)
           VALUES ($1, $2, $3, $4, now())
           ON CONFLICT (role_code, permission)
           DO UPDATE SET enabled = EXCLUDED.enabled, updated_by = EXCLUDED.updated_by, updated_at = now()`,
          [item.role, item.permission, Boolean(item.enabled), req.user.sub],
        );
      }
      await client.query(
        `INSERT INTO audit_logs (app_id, timestamp_text, sort_key, actor_name, role_label, action,
                                 entity_type, entity_id, detail, status, user_id, ip_address)
         VALUES ($1, to_char(now(), 'HH24:MI:SS DD/MM/YYYY'), $2, $3, $4, 'RBAC_UPDATE', 'SYSTEM', 'role_permissions', $5, 'success', $6, $7)`,
        [maAuditMoi("rbac"), Date.now(), req.user.name || req.user.username, req.user.role,
         `Cập nhật ${entries.length} ô phân quyền`,
         req.user?.sub || null, diaChiIp(req)],
      );
    });
    rbacCache.expiresAt = 0;
    res.json({ ok: true, changed: entries.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --------------------------------------------------- Cấu hình hệ thống
/**
 * Đọc một tham số cấu hình, có bộ nhớ đệm ngắn để không truy vấn database
 * ở mọi lần tải tệp. Trả về `fallback` khi chưa có bản ghi hoặc database lỗi.
 */
const settingsCache = { value: null, expiresAt: 0 };

/** Đổi giá trị lưu dạng chuỗi trong database về đúng kiểu JavaScript */
function parseSettingValue(value, valueType) {
  if (valueType === "number") return Number(value);
  if (valueType === "boolean") return value === "true";
  return value;
}

async function loadSettings() {
  if (settingsCache.value && Date.now() < settingsCache.expiresAt) return settingsCache.value;
  const result = await query("SELECT key, value, value_type FROM system_settings");
  const map = {};
  for (const row of result.rows) {
    map[row.key] = parseSettingValue(row.value, row.value_type);
  }
  settingsCache.value = map;
  settingsCache.expiresAt = Date.now() + 10_000;
  return map;
}

async function getSetting(key, fallback) {
  try {
    const settings = await loadSettings();
    return settings[key] === undefined ? fallback : settings[key];
  } catch {
    return fallback;
  }
}

app.get("/settings", authenticate, async (_req, res) => {
  try {
    const result = await query(
      `SELECT key, value, value_type, group_key, label, description, applies_to, options,
              min_value, max_value, updated_at
       FROM system_settings ORDER BY group_key, key`,
    );
    res.json(result.rows.map(row => ({
      key: row.key,
      value: parseSettingValue(row.value, row.value_type),
      type: row.value_type,
      group: row.group_key,
      label: row.label,
      description: row.description,
      appliesTo: row.applies_to,
      options: row.options,
      min: row.min_value === null ? null : Number(row.min_value),
      max: row.max_value === null ? null : Number(row.max_value),
      updatedAt: row.updated_at,
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Kiểm tra và chuẩn hóa một giá trị cấu hình về chuỗi để lưu.
 * @throws {Error} khi giá trị sai kiểu hoặc ngoài khoảng cho phép
 */
function normalizeSettingValue(row, rawValue) {
  if (row.value_type === "number") {
    const numeric = Number(rawValue);
    if (!Number.isFinite(numeric)) throw new Error(`${row.label}: phải là một con số`);
    if (row.min_value !== null && numeric < Number(row.min_value)) {
      throw new Error(`${row.label}: không được nhỏ hơn ${row.min_value}`);
    }
    if (row.max_value !== null && numeric > Number(row.max_value)) {
      throw new Error(`${row.label}: không được lớn hơn ${row.max_value}`);
    }
    return String(numeric);
  }
  if (row.value_type === "boolean") {
    return rawValue === true || rawValue === "true" ? "true" : "false";
  }
  if (row.value_type === "enum") {
    if (!row.options?.includes(String(rawValue))) {
      throw new Error(`${row.label}: giá trị phải thuộc ${row.options?.join(", ")}`);
    }
    return String(rawValue);
  }
  const text = String(rawValue).trim();
  if (!text) throw new Error(`${row.label}: không được để trống`);
  return text;
}

/** Ghi cấu hình — chỉ quản trị viên, có kiểm tra kiểu và khoảng giá trị */
app.put("/settings", authenticate, requireRole("admin"), requirePermission("system.configure"), async (req, res) => {
  const updates = req.body || {};
  if (typeof updates !== "object" || Array.isArray(updates)) {
    return res.status(400).json({ error: "Dữ liệu cấu hình không hợp lệ" });
  }
  try {
    const current = await query("SELECT key, value, value_type, label, options, min_value, max_value FROM system_settings");
    const byKey = new Map(current.rows.map(row => [row.key, row]));
    const changed = [];

    for (const [key, rawValue] of Object.entries(updates)) {
      const row = byKey.get(key);
      if (!row) return res.status(400).json({ error: `Không có tham số cấu hình "${key}"` });
      let value;
      try {
        value = normalizeSettingValue(row, rawValue);
      } catch (invalid) {
        return res.status(400).json({ error: invalid.message });
      }
      if (value !== row.value) changed.push({ key, label: row.label, from: row.value, to: value });
    }

    if (changed.length === 0) return res.json({ ok: true, changed: 0 });

    await withTransaction(async client => {
      for (const change of changed) {
        await client.query(
          "UPDATE system_settings SET value = $1, updated_by = $2, updated_at = now() WHERE key = $3",
          // Token được ký với `sub` chứ không có `id` (xem jwt.sign ở /auth/login), nên
          // `req.user.id` luôn undefined và cột này luôn NULL — không truy được ai đổi cấu hình.
          [change.to, req.user.sub, change.key],
        );
      }
      // Đổi cấu hình là thao tác quản trị — luôn ghi nhật ký, không phụ thuộc công tắc audit_log
      await client.query(
        `INSERT INTO audit_logs (app_id, timestamp_text, sort_key, actor_name, role_label, action,
                                 entity_type, entity_id, detail, status, user_id, ip_address)
         VALUES ($1, to_char(now(), 'HH24:MI:SS DD/MM/YYYY'), $2, $3, $4, 'SETTINGS_UPDATE', 'SYSTEM', 'system_settings', $5, 'success', $6, $7)`,
        [maAuditMoi("settings"), Date.now(), req.user.name || req.user.username, req.user.role,
         changed.map(c => `${c.label}: ${c.from} → ${c.to}`).join(" · "),
         req.user?.sub || null, diaChiIp(req)],
      );
    });

    settingsCache.expiresAt = 0; // buộc đọc lại ở lần dùng kế tiếp
    res.json({ ok: true, changed: changed.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ------------------------------------------------------- Nhật ký hệ thống
// Nhật ký hệ thống chỉ dành cho quản trị viên (mục 1 tài liệu workflow)
// Trả về theo trang và có bộ lọc. Trước đây endpoint luôn cắt cứng 400 bản ghi
// mới nhất, nên khi nhật ký vượt con số đó thì hành động cũ biến mất khỏi màn
// hình — kiểm toán không tra lại được "ai phân công hồ sơ X hồi tháng 3".
app.get("/audit-logs", authenticate, requireRole("admin"), requirePermission("audit.view"), async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 200, 1), 1000);
    const offset = Math.max(Number.parseInt(req.query.offset, 10) || 0, 0);
    const filters = [];
    const params = [];
    if (req.query.action) {
      params.push(req.query.action);
      filters.push(`action = $${params.length}`);
    }
    if (req.query.actor) {
      params.push(`%${req.query.actor}%`);
      filters.push(`actor_name ILIKE $${params.length}`);
    }
    if (req.query.q) {
      params.push(`%${req.query.q}%`);
      filters.push(`(detail ILIKE $${params.length} OR entity_id ILIKE $${params.length})`);
    }
    const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";

    const total = await query(`SELECT count(*)::int AS n FROM audit_logs ${where}`, params);
    const result = await query(
      `SELECT app_id, timestamp_text, sort_key, actor_name, role_label, action, entity_type, entity_id, detail, status
       FROM audit_logs ${where} ORDER BY sort_key DESC NULLS LAST, id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    );
    res.set("X-Total-Count", String(total.rows[0].n));
    res.json(result.rows.map(row => ({
      id: row.app_id,
      timestamp: row.timestamp_text,
      sortKey: Number(row.sort_key),
      actor: row.actor_name,
      roleLabel: row.role_label,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      detail: row.detail,
      status: row.status,
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/audit-logs", authenticate, async (req, res) => {
  const entries = Array.isArray(req.body) ? req.body : [req.body];
  try {
    // Tôn trọng công tắc "Ghi nhật ký kiểm toán" ở màn Cấu hình hệ thống.
    // Nhật ký an ninh (ACCESS_DENIED, đăng nhập sai) đi đường khác nên không bị ảnh hưởng.
    if (!(await getSetting("audit_log", true))) {
      return res.json({ ok: true, inserted: 0, skipped: entries.length, reason: "Ghi nhật ký đang tắt trong cấu hình" });
    }
    await withTransaction(async client => {
      for (const entry of entries) {
        await client.query(
          // user_id và ip_address lấy từ NGƯỜI GỌI đã xác thực, không lấy từ dữ liệu
          // trình duyệt gửi lên — tin dữ liệu client thì ai cũng ghi được một dòng
          // nhật ký mang danh người khác.
          `INSERT INTO audit_logs (app_id, timestamp_text, sort_key, actor_name, role_label, action, entity_type, entity_id, detail, status, user_id, ip_address)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
           ON CONFLICT (app_id) DO NOTHING`,
          [entry.id, entry.timestamp, entry.sortKey, entry.actor, entry.roleLabel, entry.action,
           entry.entityType, entry.entityId, entry.detail, entry.status,
           req.user?.sub || null, diaChiIp(req)],
        );
      }
    });
    res.json({ ok: true, inserted: entries.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Dọn nhật ký cũ hơn số ngày cấu hình ở `retention_days`.
 * Đây là hành động quản trị có hậu quả, nên chỉ admin gọi được và luôn được ghi lại.
 */
app.post("/audit-logs/prune", authenticate, requireRole("admin"), async (req, res) => {
  try {
    const retentionDays = await getSetting("retention_days", 365);
    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    const deleted = await query("DELETE FROM audit_logs WHERE sort_key < $1", [cutoff]);
    await query(
      `INSERT INTO audit_logs (app_id, timestamp_text, sort_key, actor_name, role_label, action,
                               entity_type, entity_id, detail, status, user_id, ip_address)
       VALUES ($1, to_char(now(), 'HH24:MI:SS DD/MM/YYYY'), $2, $3, $4, 'AUDIT_PRUNE', 'SYSTEM', 'audit_logs', $5, 'success', $6, $7)`,
      [maAuditMoi("prune"), Date.now(), req.user.name || req.user.username, req.user.role,
       `Xóa ${deleted.rowCount} bản ghi nhật ký cũ hơn ${retentionDays} ngày`,
       req.user?.sub || null, diaChiIp(req)],
    );
    res.json({ ok: true, deleted: deleted.rowCount, retentionDays });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ------------------------------------------------------------- Thông báo
app.get("/notifications", authenticate, async (req, res) => {
  try {
    // Chỉ trả thông báo gửi cho vai trò của người gọi, và nếu thông báo chỉ đích danh
    // một người thì phải đúng người đó. Trước đây mọi tài khoản đều nhận toàn bộ
    // thông báo của cả hệ thống kèm nội dung đầy đủ.
    const result = await query(
      `SELECT app_id, created_at, time_label, recipient_role, recipient_name, recipient_dept, app_type,
              title, message, target_path, is_read
       FROM notifications
       WHERE recipient_role = $1
         AND (recipient_name IS NULL OR recipient_name = '' OR recipient_name = $2)
       ORDER BY created_at DESC LIMIT 400`,
      [req.user.role, req.user.name],
    );
    // Lọc theo phòng ban sau khi truy vấn: tên phòng trong dữ liệu nghiệp vụ là chuỗi
    // người dùng nhập nên phải đi qua bộ chuẩn hóa bí danh mới so khớp đúng.
    // Vai trò toàn cơ quan (văn thư đơn vị, lãnh đạo, quản trị viên) nhận tất cả.
    const orgWide = ["vtdv", "ld", "admin"].includes(req.user.role);
    const scoped = result.rows.filter(row =>
      orgWide || !row.recipient_dept || isSameDepartment(row.recipient_dept, req.user.dept));

    res.json(scoped.slice(0, 200).map(row => ({
      id: row.app_id,
      createdAt: new Date(row.created_at).getTime(),
      timeLabel: row.time_label,
      recipientRole: row.recipient_role,
      recipientName: row.recipient_name || undefined,
      recipientDept: row.recipient_dept || undefined,
      type: row.app_type || "system",
      title: row.title,
      description: row.message,
      target: row.target_path || undefined,
      read: row.is_read,
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

const NOTIFICATION_TYPE_MAP = {
  document: "STATUS_CHANGE",
  deadline: "DEADLINE_WARNING",
  security: "APPROVAL_REQUEST",
  ai: "INFO",
  system: "INFO",
};

app.post("/notifications", authenticate, async (req, res) => {
  const items = Array.isArray(req.body) ? req.body : [req.body];
  try {
    await withTransaction(async client => {
      for (const item of items) {
        await client.query(
          `INSERT INTO notifications (app_id, created_at, time_label, recipient_role, recipient_name,
                                      recipient_dept, notification_type, app_type, title, message,
                                      target_path, is_read)
           VALUES ($1, to_timestamp($2 / 1000.0), $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           ON CONFLICT (app_id) DO UPDATE SET is_read = EXCLUDED.is_read`,
          [item.id, item.createdAt, item.timeLabel, item.recipientRole, item.recipientName || null,
           item.recipientDept || null,
           NOTIFICATION_TYPE_MAP[item.type] || "INFO", item.type || "system",
           item.title, item.description, item.target || null, item.read || false],
        );
      }
    });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.patch("/notifications/read", authenticate, async (req, res) => {
  const { ids = [] } = req.body || {};
  try {
    // Chỉ đánh dấu được thông báo của chính mình — cùng điều kiện phạm vi với GET
    const updated = await query(
      `UPDATE notifications SET is_read = true, read_at = now()
       WHERE app_id = ANY($1::varchar[])
         AND recipient_role = $2
         AND (recipient_name IS NULL OR recipient_name = '' OR recipient_name = $3)`,
      [ids, req.user.role, req.user.name],
    );
    res.json({ ok: true, updated: updated.rowCount });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ------------------------------------------------------------ Hàng đợi OCR
app.get("/ocr-jobs", authenticate, async (_req, res) => {
  try {
    const result = await query(
      `SELECT app_id, created_at, timestamp_text, file_name, document_ref, engine_label, status,
              confidence, duration_ms, extracted_field_count, triggered_by_name, error_message
       FROM ocr_jobs ORDER BY created_at DESC LIMIT 100`,
    );
    res.json(result.rows.map(row => ({
      id: row.app_id,
      createdAt: new Date(row.created_at).getTime(),
      timestamp: row.timestamp_text,
      fileName: row.file_name,
      documentRef: row.document_ref || undefined,
      engine: row.engine_label,
      status: row.status,
      confidence: row.confidence !== null ? Number(row.confidence) : undefined,
      durationMs: row.duration_ms,
      extractedFieldCount: row.extracted_field_count,
      triggeredBy: row.triggered_by_name,
      error: row.error_message || undefined,
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/ocr-jobs", authenticate, async (req, res) => {
  const job = req.body || {};
  try {
    const saved = await withTransaction(async client => {
      // Liên kết job với công văn và người thực hiện — trước đây các khóa ngoại này
      // luôn NULL nên không truy được job OCR nào thuộc hồ sơ nào (quy tắc 9 mục 7).
      const document = job.documentAppId
        ? await client.query("SELECT id FROM documents WHERE app_id = $1", [job.documentAppId])
        : { rows: [] };
      const documentId = document.rows[0]?.id ?? null;

      const inserted = await client.query(
        `INSERT INTO ocr_jobs (app_id, document_id, file_id, created_at, timestamp_text, file_name,
                               document_ref, engine_label, engine_name, status, confidence, duration_ms,
                               extracted_field_count, triggered_by, triggered_by_name, error_message,
                               started_at, ended_at)
         VALUES ($1, $2, $3, to_timestamp($4 / 1000.0), $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
                 to_timestamp(($4 - COALESCE($12, 0)) / 1000.0), to_timestamp($4 / 1000.0))
         ON CONFLICT (app_id) DO NOTHING
         RETURNING id`,
        [job.id, documentId, job.fileId || null, job.createdAt, job.timestamp, job.fileName,
         job.documentRef || null, job.engine,
         job.engine?.includes("Paddle") ? "PADDLEOCR" : "TESSERACT", job.status,
         job.confidence ?? null, job.durationMs, job.extractedFieldCount,
         req.user.sub, job.triggeredBy, job.error || null],
      );
      const jobId = inserted.rows[0]?.id;
      if (!jobId) return null;

      // Lưu TEXT OCR THÔ và các trường máy bóc tách, tách bạch với giá trị văn thư
      // đã đối soát. Không có bảng này thì chỉ mục full-text `idx_ocr_results_fulltext`
      // (phục vụ tra cứu toàn văn) không có dữ liệu để chạy, và cũng không hậu kiểm
      // được máy đọc ra gì so với con người sửa thành gì.
      if (job.rawText) {
        // CHỈ MỤC TOÀN VĂN CÓ TRẦN 1 MB.
        //
        // `idx_ocr_results_fulltext` dựng to_tsvector trên cả cột, mà PostgreSQL từ
        // chối mọi tsvector quá 1 MB ("string is too long for tsvector", mã 54000).
        // Một toàn văn rất dài, hay nhiều "từ" lạ (chữ rác của tệp mẫu), làm hỏng CẢ
        // lượt lưu — mất luôn bản ghi lượt OCR. Gặp đúng lỗi đó thì lưu phần đầu
        // (100.000 ký tự luôn nằm dưới trần) thay vì bỏ hết.
        const tho = String(job.rawText);
        const ghiKetQua = text => client.query(
          `INSERT INTO ocr_results (ocr_job_id, raw_text, confidence_score)
           VALUES ($1, $2, $3) RETURNING id`,
          [jobId, text, job.confidence ?? null],
        );
        await client.query("SAVEPOINT luu_toan_van");
        let result;
        try {
          result = await ghiKetQua(tho);
        } catch (loi) {
          if (loi.code !== "54000") throw loi;
          await client.query("ROLLBACK TO SAVEPOINT luu_toan_van");
          console.warn(`[ocr-jobs] toàn văn ${tho.length} ký tự vượt trần chỉ mục — lưu 100.000 ký tự đầu`);
          result = await ghiKetQua(`${tho.slice(0, 100_000)}\n…[đã cắt: toàn văn dài ${tho.length.toLocaleString("vi-VN")} ký tự, vượt trần chỉ mục tìm kiếm]`);
        }
        const resultId = result.rows[0].id;
        for (const [field, value] of Object.entries(job.extractedFields || {})) {
          if (!value) continue;
          await client.query(
            `INSERT INTO ocr_extracted_fields (ocr_result_id, field_name, field_value, confidence_score)
             VALUES ($1, $2, $3, $4)`,
            [resultId, field, String(value), job.confidence ?? null],
          );
        }
        // Toàn văn cũng lưu vào chính hồ sơ để tra cứu nhanh
        if (documentId) {
          await client.query(
            // Lượt OCR mới đè lên lượt cũ, nhưng kết quả rỗng thì giữ nguyên bản đang có
            "UPDATE documents SET content_text = COALESCE(NULLIF($1, ''), content_text) WHERE id = $2",
            [job.rawText, documentId],
          );
        }
      }
      return jobId;
    });
    res.json({ ok: true, jobId: saved });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/** Nơi tìm tệp nâng cấp lược đồ: trong container, từ thư mục kho, từ services/api. */
const NOI_TIM_NANG_CAP = [
  "/app/database/init/02_nang_cap.sql",
  resolve(process.cwd(), "database/init/02_nang_cap.sql"),
  resolve(dirname(fileURLToPath(import.meta.url)), "../../../database/init/02_nang_cap.sql"),
];


/**
 * Đưa lược đồ của bản cài đã có dữ liệu bắt kịp mã nguồn.
 *
 * Postgres CHỈ chạy thư mục /docker-entrypoint-initdb.d khi thư mục dữ liệu còn
 * RỖNG. Nên cột thêm vào 01_schema.sql chỉ tới được máy cài mới, còn bản đang chạy
 * thì không — và không có tiếng động nào lúc triển khai, lỗi chỉ nổ ra dưới dạng
 * HTTP 500 khi người dùng bấm đúng màn hình đó. Đã dính thật hai lần: cột
 * content_layout làm chết mọi lệnh ghi công văn, rồi recipient_dept và
 * departments.description làm chết thông báo ở MỌI trang và màn phòng ban.
 *
 * Vì vậy các câu lệnh nâng cấp nằm ở ĐÚNG MỘT chỗ — database/init/02_nang_cap.sql
 * — và có hai nơi gọi: Postgres tự chạy khi cài mới, hàm này chạy ở mỗi lần API
 * khởi động. Chép tay sang JavaScript thì hai bản sẽ lệch nhau, đó chính là cách
 * lần trước sót cột.
 *
 * Không tìm thấy tệp thì DỪNG HẲN, không chạy tiếp. Bỏ qua âm thầm đúng bằng việc
 * tái lập lại con bọ vừa sửa.
 */
async function chayMigration() {
  const duongDan = NOI_TIM_NANG_CAP.find(p => existsSync(p));
  if (!duongDan) {
    throw new Error("Không thấy database/init/02_nang_cap.sql — đã tìm ở:\n  "
      + NOI_TIM_NANG_CAP.join("\n  ")
      + "\nTrong Docker, tệp này vào container qua volume khai trong docker-compose.");
  }
  const cauLenh = tachCauLenh(readFileSync(duongDan, "utf8"));
  for (const cau of cauLenh) await query(cau);
  console.log(`[api] Nâng cấp lược đồ: ${cauLenh.length} câu lệnh từ ${duongDan}`);

  // Sổ migration chạy SAU tệp lũy đẳng, không thay nó.
  //
  // Tệp lũy đẳng vẫn là lưới an toàn cho mọi thứ đã có; sổ này ghi mốc để trả lời
  // được "máy chủ đang chạy lược đồ bản nào" và giữ đường lùi cho từng bước mới.
  const thuMucBuoc = [
    "/app/database/migrations",
    resolve(process.cwd(), "database/migrations"),
    resolve(dirname(fileURLToPath(import.meta.url)), "../../../database/migrations"),
  ].find(p => existsSync(p));
  if (thuMucBuoc) {
    await apCacBuoc(query, thuMucBuoc);
    const ban = await banDangChay(query);
    banLuocDo = { ban: ban.banMoiNhat, ten: ban.tenBan, soBuoc: ban.soBuocDaAp };
    console.log(`[api] Lược đồ: bản ${ban.banMoiNhat || "(chưa có)"} · ${ban.soBuocDaAp} bước đã áp`);
  }
}

const PORT = process.env.PORT || 4000;
waitForDatabase()
  .then(async () => {
    await chayMigration();
    await ensureStorage();
    app.listen(PORT, () => console.log(`[api] Sẵn sàng tại cổng ${PORT}`));
    // Nhắc hạn xử lý: quét ngay một lượt rồi mỗi 6 giờ. Chạy SAU khi đã nối được
    // database, và lỗi trong lượt quét không được làm chết tiến trình — nhắc hạn là
    // việc phụ trợ, tiếp nhận công văn mới là việc chính.
    batNhacHan(query);
  })
  .catch(error => {
    console.error("[api] Không kết nối được database:", error.message);
    process.exit(1);
  });
