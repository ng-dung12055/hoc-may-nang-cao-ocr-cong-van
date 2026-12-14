import { useState } from "react";
import { ShieldCheck, ShieldAlert, ShieldQuestion, Loader2 } from "lucide-react";
import { useDocuments, type OutboundDoc } from "../../context/DocumentContext";
import { api } from "../../services/apiClient";
import { formatTimestamp } from "../../utils/datetime";
import { verifyDocumentSignature, type VerificationOutcome } from "../../services/cryptoService";

// Panel xác minh chữ ký số thật: dựng lại payload từ nội dung hiện tại của văn bản,
// kiểm tra bằng khóa công khai lưu kèm bản ghi chữ ký (WebCrypto verify).
// Văn bản bị sửa sau khi ký sẽ cho kết quả KHÔNG HỢP LỆ.
export default function SignatureVerificationCard({ document, verifierName }: {
  readonly document: OutboundDoc;
  readonly verifierName: string;
}) {
  const { updateOutboundStatus } = useDocuments();
  const [checking, setChecking] = useState(false);
  const [outcome, setOutcome] = useState<VerificationOutcome | null>(document.lastSignatureVerification || null);

  const record = document.digitalSignature;
  if (!record) return null;

  const runVerification = async () => {
    setChecking(true);
    try {
      const result = await verifyDocumentSignature(record, document);
      setOutcome(result);
      const label = result.status === "VALID" ? "hợp lệ" : result.status === "INVALID" ? "KHÔNG hợp lệ" : "lỗi";
      updateOutboundStatus(
        document.id,
        document.current_status,
        {
          status: document.current_status,
          actor: verifierName,
          timestamp: formatTimestamp(),
          note: `Xác minh chữ ký số: ${label} · ${result.note}`,
        },
        { lastSignatureVerification: result },
      );
      // Ghi thành LỊCH SỬ xác minh trên máy chủ. Cột jsonb trên hồ sơ chỉ giữ lần
      // gần nhất nên không dùng làm bằng chứng hậu kiểm được.
      void api.recordVerification(document.id, result.status, result.note).catch(() => {});
    } finally {
      setChecking(false);
    }
  };

  const statusView = outcome?.status === "VALID"
    ? { icon: <ShieldCheck className="w-4 h-4" />, cls: "bg-green-50 border-green-200 text-green-700", label: "Chữ ký HỢP LỆ" }
    : outcome?.status === "INVALID"
      ? { icon: <ShieldAlert className="w-4 h-4" />, cls: "bg-red-50 border-red-200 text-red-700", label: "Chữ ký KHÔNG HỢP LỆ" }
      : outcome
        ? { icon: <ShieldQuestion className="w-4 h-4" />, cls: "bg-amber-50 border-amber-200 text-amber-700", label: "Không xác minh được" }
        : null;

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-5">
      <h2 className="font-bold text-gray-900 text-sm mb-4 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-blue-600" /> Chữ ký số của văn bản
      </h2>
      <div className="space-y-2 text-xs">
        {[
          ["Người ký", record.signerName],
          ["Thời điểm ký", new Date(record.signedAtIso).toLocaleString("vi-VN")],
          ["Thuật toán", `${record.algorithm} · ${record.hashAlgorithm}`],
          ["Serial chứng thư", record.certificateSerial],
          ["Nhà cấp phát", record.certificateIssuer],
          ["Vân tay khóa", record.publicKeyFingerprint],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3">
            <span className="text-gray-400 shrink-0">{k}</span>
            <span className="font-medium text-gray-800 text-right break-all">{v}</span>
          </div>
        ))}
        <div className="pt-2 border-t border-gray-100">
          <p className="text-gray-400 mb-1">SHA-256 nội dung tại thời điểm ký</p>
          <p className="font-mono text-[10px] text-gray-700 break-all">{record.contentHashSha256}</p>
        </div>
      </div>

      {statusView && outcome && (
        <div className={`mt-4 rounded-xl border p-3 text-xs ${statusView.cls}`}>
          <p className="font-semibold flex items-center gap-1.5">{statusView.icon} {statusView.label}</p>
          <p className="mt-1 leading-relaxed">{outcome.note}</p>
          <p className="mt-1 text-[10px] opacity-70">Xác minh lúc {new Date(outcome.verifiedAtIso).toLocaleString("vi-VN")}</p>
        </div>
      )}

      <button
        onClick={runVerification}
        disabled={checking}
        className="mt-4 w-full bg-blue-600 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 flex items-center justify-center gap-2"
      >
        {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
        {checking ? "Đang xác minh..." : outcome ? "Xác minh lại chữ ký" : "Xác minh chữ ký (WebCrypto verify)"}
      </button>
    </div>
  );
}
