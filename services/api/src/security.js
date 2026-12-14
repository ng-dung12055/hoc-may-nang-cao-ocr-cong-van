// Lớp bảo mật đăng nhập cho triển khai thật.
//
// Ba cơ chế bắt buộc với hệ thống công vụ:
//   1. Chống dò mật khẩu: giới hạn tần suất theo IP + khóa tài khoản tạm thời.
//   2. OTP khôi phục mật khẩu: sinh phía server, chỉ lưu HASH, có hạn dùng ngắn,
//      giới hạn số lần nhập sai. Mã KHÔNG bao giờ trả về trong response.
//   3. Chính sách mật khẩu tối thiểu.

import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { query } from "./db.js";

/** Số lần sai liên tiếp trước khi khóa tài khoản */
export const MAX_FAILED_LOGINS = 5;
/** Thời gian khóa tài khoản (phút) */
export const LOCK_MINUTES = 15;
/** Hạn dùng của mã OTP (phút) */
export const OTP_TTL_MINUTES = 5;
/** Số lần nhập sai OTP tối đa cho mỗi mã */
export const MAX_OTP_ATTEMPTS = 5;

export function clientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  const raw = (typeof forwarded === "string" ? forwarded.split(",")[0] : null) || req.socket?.remoteAddress || "";
  // Chuẩn hóa IPv4-mapped IPv6 (::ffff:172.18.0.1) về dạng IPv4 cho cột inet
  const cleaned = raw.replace(/^::ffff:/, "").trim();
  return cleaned || null;
}

export async function recordLoginAttempt(username, ip, succeeded, reason) {
  await query(
    "INSERT INTO login_attempts (username, ip_address, succeeded, reason) VALUES ($1, $2, $3, $4)",
    [username, ip, succeeded, reason || null],
  ).catch(() => {});
}

/** Trả về số phút còn bị khóa, hoặc 0 nếu không bị khóa */
export function lockRemainingMinutes(user) {
  if (!user?.locked_until) return 0;
  const remainingMs = new Date(user.locked_until).getTime() - Date.now();
  return remainingMs > 0 ? Math.ceil(remainingMs / 60000) : 0;
}

export async function registerFailedLogin(userId) {
  const result = await query(
    `UPDATE users
     SET failed_login_count = failed_login_count + 1,
         locked_until = CASE WHEN failed_login_count + 1 >= $2
                             THEN now() + ($3 || ' minutes')::interval
                             ELSE locked_until END
     WHERE id = $1
     RETURNING failed_login_count, locked_until`,
    [userId, MAX_FAILED_LOGINS, String(LOCK_MINUTES)],
  );
  return result.rows[0];
}

export async function clearFailedLogins(userId) {
  await query(
    "UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = now() WHERE id = $1",
    [userId],
  );
}

/** Sinh mã OTP 6 chữ số bằng nguồn ngẫu nhiên mật mã (không dùng Math.random) */
export function generateOtp() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

/**
 * Tạo yêu cầu khôi phục mật khẩu. Trả về mã OTP thô để hệ thống gửi đi
 * (SMS/email); mã chỉ tồn tại trong bộ nhớ tiến trình, database chỉ giữ hash.
 */
export async function createPasswordResetToken(userId, ip) {
  // Vô hiệu hóa các mã cũ chưa dùng để mỗi lúc chỉ có một mã hợp lệ
  await query(
    "UPDATE password_reset_tokens SET consumed_at = now() WHERE user_id = $1 AND consumed_at IS NULL",
    [userId],
  );
  const otp = generateOtp();
  await query(
    `INSERT INTO password_reset_tokens (user_id, otp_hash, expires_at, created_ip)
     VALUES ($1, $2, now() + ($3 || ' minutes')::interval, $4)`,
    [userId, bcrypt.hashSync(otp, 10), String(OTP_TTL_MINUTES), ip],
  );
  return otp;
}

/**
 * Kiểm tra mã OTP người dùng nhập.
 * @returns {Promise<{ok: boolean, reason?: string}>}
 */
export async function verifyPasswordResetToken(userId, otp) {
  const result = await query(
    `SELECT id, otp_hash, expires_at, attempts
     FROM password_reset_tokens
     WHERE user_id = $1 AND consumed_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [userId],
  );
  const token = result.rows[0];
  if (!token) return { ok: false, reason: "Chưa có yêu cầu khôi phục nào đang hiệu lực" };
  if (new Date(token.expires_at).getTime() < Date.now()) {
    return { ok: false, reason: "Mã xác thực đã hết hạn, vui lòng yêu cầu mã mới" };
  }
  if (token.attempts >= MAX_OTP_ATTEMPTS) {
    return { ok: false, reason: "Đã nhập sai quá số lần cho phép, vui lòng yêu cầu mã mới" };
  }
  if (!bcrypt.compareSync(String(otp), token.otp_hash)) {
    await query("UPDATE password_reset_tokens SET attempts = attempts + 1 WHERE id = $1", [token.id]);
    return { ok: false, reason: "Mã xác thực không đúng" };
  }
  await query("UPDATE password_reset_tokens SET consumed_at = now() WHERE id = $1", [token.id]);
  return { ok: true };
}

/** Chính sách mật khẩu tối thiểu cho hệ thống công vụ */
export function validatePassword(password) {
  const value = String(password || "");
  if (value.length < 8) return "Mật khẩu phải có tối thiểu 8 ký tự";
  if (!/[a-zA-Z]/.test(value)) return "Mật khẩu phải có ít nhất một chữ cái";
  if (!/\d/.test(value)) return "Mật khẩu phải có ít nhất một chữ số";
  return null;
}
