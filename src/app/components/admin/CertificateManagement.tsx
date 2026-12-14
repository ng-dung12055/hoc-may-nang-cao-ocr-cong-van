// Sổ đăng ký chứng thư số của hệ thống.
//
// Nguồn sự thật là bảng `certificates` trên máy chủ (`GET /certificates`), nơi mỗi
// người ký đăng ký khóa CÔNG KHAI của mình ở lần ký đầu tiên. Bản trước của màn này
// đọc IndexedDB (`listStoredCertificates`) nên quản trị viên chỉ thấy chứng thư sinh
// ra trên CHÍNH trình duyệt mình đang ngồi, và:
//   - "Cấp chứng thư" hiển thị một serial NGẪU NHIÊN khác hẳn serial thật được cấp;
//   - ô "Nhà cung cấp CA" (VNPT-CA/Viettel-CA/BKAV-CA) và "Thời hạn hiệu lực" chọn
//     xong bị handleSubmit bỏ qua hoàn toàn — nhà cấp phát luôn là EPU Demo CA;
//   - danh sách phòng ban là 8 tên viết cứng, không khớp bảng `departments`;
//   - "Gia hạn" chỉ đổi state React, tải lại trang là mất;
//   - "Khóa chứng thư" chỉ ghi localStorage của một máy và không chỗ nào kiểm tra,
//     nên chứng thư "đã khóa" vẫn ký được bình thường.
//
// Chứng thư ở đây do hệ thống tự cấp (EPU Demo CA) và sinh tự động ở lần ký đầu tiên
// của mỗi người, nên màn hình này là sổ theo dõi + thu hồi, không phải nơi phát hành
// thủ công. Gia hạn cũng không có: chứng thư tự cấp được sinh lại kèm cặp khóa mới
// trong trình duyệt của chủ thể, máy chủ không có đường nào kéo dài hạn một chứng
// thư đã phát hành.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Award, Search, AlertTriangle, CheckCircle, Clock, X, Eye, LockKeyhole, ShieldCheck, KeyRound, RefreshCw } from "lucide-react";
import { api, type StoredCertificate, type MocChungThu } from "../../services/apiClient";
import { useSettings } from "../../context/SettingsContext";
import { useModalDialog } from "../../hooks/useModalDialog";

type CertificateStatus = "active" | "expiring" | "expired" | "revoked";

interface CertificateRow {
  id: string;
  serial: string;
  owner: string;
  ownerUsername: string;
  subject: string;
  issuer: string;
  issuedDate: string;
  expiryDate: string;
  status: CertificateStatus;
  /** Số lần chứng thư đã thực sự dùng để ký, máy chủ đếm từ bảng digital_signatures */
  usageCount: number;
  trustLevel: "SELF_SIGNED" | "TRUSTED" | "UNTRUSTED";
  coChuoiChungThu: boolean;
  revokeReason?: string | null;
}

/**
 * Mức tin cậy — phân biệt chứng thư TỰ CẤP với chứng thư do CA tin cậy cấp.
 *
 * Không phân biệt thì màn xác minh nói "hợp lệ" cho cả hai, và người đọc hiểu thành
 * "có giá trị pháp lý" cho cả hai. Một chữ ký bằng chứng thư tự cấp chứng minh được
 * tệp không bị sửa, nhưng không chứng minh được người ký là ai theo pháp luật.
 */
const NHAN_MOC: Record<string, string> = {
  CAP_MOI: "Cấp mới", GIA_HAN: "Gia hạn", THAY_KHOA: "Thay khóa",
  THU_HOI: "Thu hồi", DOI_TIN_CAY: "Đổi mức tin cậy",
};

const NHAN_TIN_CAY: Record<string, { chu: string; lop: string; giaiThich: string }> = {
  SELF_SIGNED: {
    chu: "Tự cấp", lop: "bg-amber-50 text-amber-800 border-amber-300",
    giaiThich: "Chứng thư do hệ thống tự cấp — chứng minh tệp không bị sửa, chưa phải giá trị pháp lý.",
  },
  TRUSTED: {
    chu: "Tin cậy", lop: "bg-green-50 text-green-700 border-green-300",
    giaiThich: "Đã được quản trị viên đối chiếu với CA tin cậy.",
  },
  UNTRUSTED: {
    chu: "Không tin cậy", lop: "bg-red-50 text-red-700 border-red-300",
    giaiThich: "Đã bị đánh dấu không tin cậy — không dùng để ký.",
  },
};

const statusConfig: Record<CertificateStatus, { label: string; color: string; icon: React.ReactNode }> = {
  active: { label: "Còn hiệu lực", color: "bg-green-100 text-green-700", icon: <CheckCircle className="w-3 h-3" /> },
  expiring: { label: "Sắp hết hạn", color: "bg-amber-100 text-amber-700", icon: <AlertTriangle className="w-3 h-3" /> },
  expired: { label: "Đã hết hạn", color: "bg-red-100 text-red-700", icon: <Clock className="w-3 h-3" /> },
  revoked: { label: "Đã thu hồi", color: "bg-gray-100 text-gray-600", icon: <LockKeyhole className="w-3 h-3" /> },
};

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("vi-VN");
}

/** @param warningDays số ngày trước hạn thì báo "sắp hết hạn" — tham số `cert_warning_days` */
function toRow(entry: StoredCertificate, warningDays: number): CertificateRow {
  const validTo = entry.validTo ? new Date(entry.validTo) : null;
  const daysLeft = validTo ? Math.round((validTo.getTime() - Date.now()) / 86400000) : Number.POSITIVE_INFINITY;
  let status: CertificateStatus;
  if (entry.isRevoked) status = "revoked";
  else if (daysLeft < 0) status = "expired";
  else if (daysLeft <= warningDays) status = "expiring";
  else status = "active";

  return {
    id: entry.id,
    serial: entry.serial,
    owner: entry.ownerName || entry.subject || entry.ownerUsername || "—",
    ownerUsername: entry.ownerUsername || "",
    subject: entry.subject || "",
    issuer: entry.issuer || "—",
    issuedDate: formatDate(entry.validFrom),
    expiryDate: formatDate(entry.validTo),
    status,
    usageCount: entry.usageCount,
    trustLevel: entry.trustLevel || "SELF_SIGNED",
    coChuoiChungThu: Boolean(entry.coChuoiChungThu),
    revokeReason: entry.revokeReason,
  };
}

function CertificateDetailModal({
  certificate,
  onClose,
  onRevoke,
}: Readonly<{
  certificate: CertificateRow;
  onClose: () => void;
  onRevoke: () => void;
}>) {
  const config = statusConfig[certificate.status];
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalDialog(dialogRef, onClose);
  const tinCay = NHAN_TIN_CAY[certificate.trustLevel] || NHAN_TIN_CAY.SELF_SIGNED;
  const [lichSu, setLichSu] = useState<MocChungThu[] | null>(null);
  useEffect(() => {
    let con = true;
    api.fetchLichSuChungThu(certificate.serial)
      .then(kq => { if (con) setLichSu(kq); })
      .catch(() => { if (con) setLichSu([]); });
    return () => { con = false; };
  }, [certificate.serial]);
  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={`Chi tiết chứng thư số ${certificate.serial}`} className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="Đóng hộp thoại" className="absolute inset-0 cursor-default bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-indigo-100 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-indigo-600" />
          </div>
          <div className="flex-1">
            <h2 className="font-bold text-gray-900">Chi tiết chứng thư số</h2>
            <p className="text-xs text-gray-500 font-mono mt-0.5">{certificate.serial}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng hộp thoại" className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 border border-gray-100 rounded-xl p-4 mb-5">
            <div>
              <p className="font-bold text-gray-900">{certificate.owner}</p>
              <p className="text-xs text-gray-500 mt-0.5">{certificate.ownerUsername || "—"} · {certificate.issuer}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${config.color}`}>
                {config.icon} {config.label}
              </span>
              <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${tinCay.lop}`}>
                {tinCay.chu}
              </span>
            </div>
          </div>
          {/* Nói thẳng ý nghĩa của mức tin cậy ngay cạnh nhãn. Một chữ "Tự cấp" đứng
              một mình thì người đọc vẫn hiểu thành "hợp lệ" như thường. */}
          <p className="mb-4 rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-600">{tinCay.giaiThich}</p>
          {certificate.revokeReason && (
            <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
              Lý do thu hồi: {certificate.revokeReason}
            </p>
          )}
          <div className="mb-5">
            <p className="mb-1.5 text-xs font-semibold text-gray-700">Lịch sử vòng đời</p>
            {lichSu === null && <p className="text-xs text-gray-500">Đang tải…</p>}
            {lichSu?.length === 0 && (
              <p className="text-xs italic text-gray-500">
                Chưa có mốc nào — chứng thư này đăng ký trước khi hệ thống ghi lịch sử.
              </p>
            )}
            <ul className="space-y-1">
              {(lichSu || []).map(m => (
                <li key={`${m.event_type}-${m.created_at}`} className="rounded-lg bg-gray-50 px-2.5 py-1.5 text-xs">
                  <span className="font-semibold text-gray-800">{NHAN_MOC[m.event_type] || m.event_type}</span>
                  <span className="ml-2 text-gray-500">
                    {new Date(m.created_at).toLocaleString("vi-VN")}
                    {m.actor_name ? ` · ${m.actor_name}` : ""}
                  </span>
                  {m.detail && <p className="mt-0.5 text-gray-600">{m.detail}</p>}
                </li>
              ))}
            </ul>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
            {[
              ["Chủ thể", certificate.subject || certificate.owner],
              ["Tài khoản", certificate.ownerUsername || "—"],
              ["Số serial", certificate.serial],
              ["Nhà cấp phát", certificate.issuer],
              ["Có hiệu lực từ", certificate.issuedDate],
              ["Hết hạn", certificate.expiryDate],
              ["Số lần đã ký", `${certificate.usageCount} lần`],
              ["Thuật toán", "RSA-2048 · SHA-256"],
            ].map(([label, value]) => (
              <div key={label} className="border-b border-gray-100 pb-3">
                <p className="text-xs text-gray-400">{label}</p>
                <p className={`font-medium text-gray-800 mt-1 ${label === "Số serial" ? "font-mono text-indigo-600" : ""}`}>{value}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 bg-blue-50 border border-blue-100 rounded-xl p-3 text-xs text-blue-700 flex items-start gap-2">
            <KeyRound className="w-4 h-4 mt-0.5 shrink-0" />
            Khóa bí mật nằm trong trình duyệt của chủ thể ở chế độ non-extractable, không bao giờ gửi lên máy chủ;
            máy chủ chỉ giữ khóa công khai để xác minh chữ ký. Thao tác thu hồi được ghi vào nhật ký hệ thống.
          </div>
        </div>
        <div className="px-6 pb-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-200 rounded-xl text-sm text-gray-600 hover:bg-gray-50">Đóng</button>
          {certificate.status !== "revoked" && (
            <button type="button" onClick={onRevoke} className="px-4 py-2 border border-red-200 text-red-600 rounded-xl text-sm font-semibold hover:bg-red-50 flex items-center gap-2">
              <LockKeyhole className="w-4 h-4" /> Thu hồi chứng thư
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}

function RevokeCertificateModal({
  certificate,
  busy,
  onClose,
  onConfirm,
}: Readonly<{
  certificate: CertificateRow;
  busy: boolean;
  onClose: () => void;
  onConfirm: (lyDo: string) => void;
}>) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalDialog(dialogRef, onClose);
  // Lý do bắt buộc: sổ chứng thư phải trả lời được VÌ SAO thu hồi, không chỉ khi nào.
  // Khoá bị lộ, người ký nghỉ việc, hay chỉ đổi máy — ba việc khác hẳn nhau về hệ quả.
  const [lyDo, setLyDo] = useState("");
  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Xác nhận thu hồi chứng thư số" className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <button type="button" aria-label="Đóng hộp thoại" className="absolute inset-0 cursor-default bg-black/45 backdrop-blur-sm" onClick={onClose} />
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
        <div className="w-12 h-12 bg-red-100 rounded-xl flex items-center justify-center">
          <LockKeyhole className="w-6 h-6 text-red-600" />
        </div>
        <h2 className="font-bold text-gray-900 mt-4">Thu hồi chứng thư số?</h2>
        <p className="text-sm text-gray-500 mt-2 leading-relaxed">
          Chứng thư của <strong className="text-gray-800">{certificate.owner}</strong> sẽ bị đánh dấu thu hồi trong
          sổ đăng ký và máy chủ từ chối mọi lần ký mới bằng chứng thư này. Chữ ký đã tạo trước đó vẫn giữ nguyên
          giá trị đối chứng.
        </p>
        <div className="bg-red-50 border border-red-100 rounded-xl p-3 mt-4 text-xs text-red-700">
          Serial: <span className="font-mono font-semibold">{certificate.serial}</span>
        </div>
        <label className="block text-xs text-gray-600 mt-4" htmlFor="thu-hoi-ly-do-ct">
          Lý do thu hồi *
          <textarea
            id="thu-hoi-ly-do-ct"
            value={lyDo}
            onChange={event => setLyDo(event.target.value)}
            rows={2}
            placeholder="Ví dụ: khóa bí mật bị lộ / cán bộ chuyển công tác"
            className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
          />
        </label>
        <div className="flex gap-2 mt-6">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-600">Hủy</button>
          <button type="button" disabled={busy || !lyDo.trim()} onClick={() => onConfirm(lyDo.trim())} className="flex-1 py-2.5 bg-red-600 text-white rounded-xl text-sm font-semibold disabled:opacity-60">
            {busy ? "Đang thu hồi..." : "Thu hồi"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export default function CertificateManagement() {
  const certWarningDays = useSettings().number("cert_warning_days");
  const [entries, setEntries] = useState<StoredCertificate[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<CertificateStatus | "all">("all");
  const [selected, setSelected] = useState<CertificateRow | null>(null);
  const [revoking, setRevoking] = useState<CertificateRow | null>(null);
  const [revokeBusy, setRevokeBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      setEntries(await api.fetchCertificates());
      setLoadError("");
    } catch (cause) {
      setEntries([]);
      setLoadError(cause instanceof Error ? cause.message : "Không đọc được sổ chứng thư từ máy chủ");
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const certs = useMemo(
    () => (entries || []).map(entry => toRow(entry, certWarningDays)),
    [entries, certWarningDays],
  );

  const filtered = certs
    .filter(cert => filter === "all" || cert.status === filter)
    .filter(cert => {
      if (!search) return true;
      const needle = search.toLowerCase();
      return cert.owner.toLowerCase().includes(needle)
        || cert.serial.toLowerCase().includes(needle)
        || cert.ownerUsername.toLowerCase().includes(needle);
    });

  const counts = {
    active: certs.filter(c => c.status === "active").length,
    expiring: certs.filter(c => c.status === "expiring").length,
    expired: certs.filter(c => c.status === "expired").length,
    revoked: certs.filter(c => c.status === "revoked").length,
  };

  const confirmRevoke = async (lyDo: string) => {
    if (!revoking) return;
    setRevokeBusy(true);
    try {
      await api.revokeCertificate(revoking.serial, lyDo);
      await reload();
      setSelected(null);
      setRevoking(null);
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : "Thu hồi chứng thư thất bại");
    } finally {
      setRevokeBusy(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <AnimatePresence>
        {selected && (
          <CertificateDetailModal
            key={`certificate-detail-${selected.id}`}
            certificate={selected}
            onClose={() => setSelected(null)}
            onRevoke={() => setRevoking(selected)}
          />
        )}
        {revoking && (
          <RevokeCertificateModal
            key={`certificate-revoke-${revoking.id}`}
            certificate={revoking}
            busy={revokeBusy}
            onClose={() => setRevoking(null)}
            onConfirm={lyDo => void confirmRevoke(lyDo)}
          />
        )}
      </AnimatePresence>

      <motion.div className="mb-6 flex flex-wrap items-start justify-between gap-3" initial={{ y: -15, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <div>
          <h1 className="text-xl font-bold text-gray-900">Sổ chứng thư số</h1>
          <p className="text-gray-500 text-sm mt-0.5">
            Đọc từ bảng <span className="font-mono">certificates</span> trên máy chủ · RSA-2048 · khóa bí mật
            non-extractable trong trình duyệt của chủ thể
          </p>
        </div>
        <button type="button" onClick={() => void reload()} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50">
          <RefreshCw className="w-4 h-4" /> Đọc lại
        </button>
      </motion.div>

      {loadError && (
        <div role="alert" className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{loadError}</div>
      )}

      {entries !== null && certs.length === 0 && !loadError && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <p className="font-semibold">Sổ chứng thư còn trống.</p>
          <p className="mt-1 leading-relaxed text-xs">
            Chứng thư được sinh và đăng ký tự động ở lần đầu người dùng mở màn ký số (Lãnh đạo, hoặc Trưởng phòng
            được ủy quyền). Màn hình này không phát hành chứng thư thủ công.
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { key: "active", label: "Còn hiệu lực", count: counts.active, color: "bg-green-100 text-green-600" },
          { key: "expiring", label: `Sắp hết hạn (dưới ${certWarningDays} ngày)`, count: counts.expiring, color: "bg-amber-100 text-amber-600" },
          { key: "expired", label: "Đã hết hạn", count: counts.expired, color: "bg-red-100 text-red-600" },
          { key: "revoked", label: "Đã thu hồi", count: counts.revoked, color: "bg-gray-100 text-gray-600" },
        ].map((s, i) => (
          <motion.div key={s.key} className="bg-white rounded-xl border border-gray-200 p-4"
            initial={{ y: 15, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.06 }}>
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${s.color}`}><Award className="w-4 h-4" /></div>
            <div className="text-2xl font-bold text-gray-900">{s.count}</div>
            <div className="text-xs text-gray-500">{s.label}</div>
          </motion.div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3 flex-wrap">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Tìm theo chủ thể hoặc serial..."
              aria-label="Tìm chứng thư"
              className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20" />
          </div>
          <div className="flex gap-1 flex-wrap">
            {(["all", "active", "expiring", "expired", "revoked"] as const).map(key => (
              <button type="button" key={key} onClick={() => setFilter(key)}
                className={`text-xs px-3 py-1.5 rounded-lg font-medium ${filter === key ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>
                {key === "all" ? "Tất cả" : statusConfig[key].label}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs">
                <th className="text-left px-5 py-3 font-medium">Chủ thể</th>
                <th className="text-left px-4 py-3 font-medium">Số serial</th>
                <th className="text-left px-4 py-3 font-medium">Nhà cấp phát</th>
                <th className="text-left px-4 py-3 font-medium">Hiệu lực từ</th>
                <th className="text-left px-4 py-3 font-medium">Hết hạn</th>
                <th className="text-left px-4 py-3 font-medium">Số lần đã ký</th>
                <th className="text-left px-4 py-3 font-medium">Trạng thái</th>
                <th className="text-left px-4 py-3 font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {entries === null && (
                <tr><td colSpan={8} className="px-5 py-10 text-center text-sm text-gray-400">Đang đọc sổ chứng thư từ máy chủ...</td></tr>
              )}
              {filtered.map(cert => {
                const sc = statusConfig[cert.status];
                return (
                  <tr key={cert.id} className="border-t border-gray-50 hover:bg-gray-50/50">
                    <td className="px-5 py-3">
                      <div className="font-medium text-gray-800 text-sm">{cert.owner}</div>
                      <div className="text-xs text-gray-400">{cert.ownerUsername || "—"}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-indigo-600">{cert.serial}</td>
                    <td className="px-4 py-3 text-xs text-gray-600">{cert.issuer}</td>
                    <td className="px-4 py-3 text-xs text-gray-500">{cert.issuedDate}</td>
                    <td className={`px-4 py-3 text-xs font-medium ${cert.status === "expired" ? "text-red-600" : cert.status === "expiring" ? "text-amber-600" : "text-gray-600"}`}>
                      {cert.expiryDate}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600">{cert.usageCount}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${sc.color}`}>
                        {sc.icon} {sc.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => setSelected(cert)} className="p-1.5 rounded-lg hover:bg-blue-50 text-gray-400 hover:text-blue-600" title="Xem chi tiết" aria-label={`Xem chứng thư ${cert.serial}`}>
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {cert.status !== "revoked" && (
                          <button type="button" onClick={() => setRevoking(cert)} className="p-1.5 rounded-lg hover:bg-red-50 text-gray-400 hover:text-red-600" title="Thu hồi chứng thư" aria-label={`Thu hồi chứng thư ${cert.serial}`}>
                            <LockKeyhole className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
