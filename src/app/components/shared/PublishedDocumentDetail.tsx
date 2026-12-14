import { useState } from "react";
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  CheckCircle2,
  Download,
  FileText,
  Printer,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useNavigate, useParams } from "react-router";
import {
  OUTBOUND_STATUS_LABELS,
  type OutboundDoc,
  type OutboundStatus,
  useDocuments,
} from "../../context/DocumentContext";
import { useRole } from "../../context/RoleContext";
import { useSettings } from "../../context/SettingsContext";
import { api, openStoredFile } from "../../services/apiClient";

const PUBLISHED_STATUSES = new Set<OutboundStatus>(["DA_PHAT_HANH", "DA_GUI", "LUU_TRU"]);

function workflowLabel(status: string) {
  return OUTBOUND_STATUS_LABELS[status as OutboundStatus] || status;
}

function issuedAt(document: OutboundDoc) {
  const issueStep = [...document.workflow].reverse().find((step) => step.status === "DA_PHAT_HANH");
  return document.issueDate || issueStep?.timestamp || document.date;
}

function DetailField({ icon: Icon, label, value }: { icon: typeof FileText; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-gray-400">{label}</p>
        <p className="mt-0.5 break-words text-xs font-medium text-gray-700">{value}</p>
      </div>
    </div>
  );
}

export default function PublishedDocumentDetail() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { user } = useRole();
  const { outbound } = useDocuments();
  // Tên cơ quan ban hành là tham số vận hành (`system_settings.org_name`), không
  // phải chuỗi viết cứng: bản đọc và bản PDF máy chủ sinh ra phải in cùng một tên.
  const orgName = useSettings().text("org_name");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfMessage, setPdfMessage] = useState("");
  const document = outbound.find((item) => item.id === id && PUBLISHED_STATUSES.has(item.current_status));

  if (!document || !user) {
    return (
      <div className="flex min-h-[65vh] items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <FileText className="mx-auto h-10 w-10 text-gray-300" />
          <h1 className="mt-4 text-lg font-bold text-gray-900">Không tìm thấy văn bản phát hành</h1>
          <p className="mt-2 text-sm text-gray-500">Văn bản không tồn tại hoặc chưa được phát hành chính thức.</p>
          <button type="button" onClick={() => navigate(-1)} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"><ArrowLeft className="h-4 w-4" /> Quay lại</button>
        </div>
      </div>
    );
  }

  const verified = document.signatureStatus === "crypto_signed" || document.signatureStatus === "simulated_verified" || document.digitalSignatureVerified === true;

  /**
   * Thân bài in ra đúng bằng nội dung có trong hồ sơ.
   * Trước đây trang này chèn thêm một câu "Đơn vị đề nghị các cơ quan, đơn vị có
   * liên quan phối hợp triển khai..." vào MỌI văn bản đã phát hành — câu đó không
   * có trong `content`, không có trong `summary`, và cũng không có trong bản PDF
   * do máy chủ sinh. Bản đọc và bản phát hành phải là một.
   */
  const bodyParagraphs = (document.content || document.summary || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  /** Tải bản PDF phát hành thật do máy chủ sinh (nhúng khối chữ ký + hash SHA-256) */
  const downloadSignedPdf = async () => {
    setPdfBusy(true);
    setPdfMessage("");
    try {
      const generated = await api.generateSignedPdf(document.id);
      const { url } = await openStoredFile(generated.id);
      window.open(url, "_blank", "noopener");
    } catch (error) {
      setPdfMessage(error instanceof Error ? error.message : "Không tạo được bản PDF phát hành.");
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="document-reader-shell min-h-full bg-gray-100">
      <header className="document-reader-header sticky top-0 z-20 border-b border-gray-200 bg-white px-4 py-3 shadow-sm sm:px-6">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-3">
          <button type="button" onClick={() => navigate(`/${user.role}/published`)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50" aria-label="Quay lại danh sách"><ArrowLeft className="h-4 w-4" /></button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-bold text-gray-900 sm:text-base">{document.title}</h1>
            <p className="mt-0.5 font-mono text-xs text-gray-500">{document.refNo} · Đã phát hành {issuedAt(document)}</p>
          </div>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50"><Printer className="h-4 w-4" /> In trang văn bản</button>
          {/* "Lưu PDF" trước đây gọi đúng window.print() như nút In — hai nút khác
              nhãn làm cùng một việc. Bản PDF chính thức do máy chủ sinh, có khối
              chữ ký số và hash, nên phải tải về từ đó. */}
          {document.digitalSignature && (
            <button type="button" disabled={pdfBusy} onClick={() => void downloadSignedPdf()} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"><Download className="h-4 w-4" /> {pdfBusy ? "Đang tạo PDF..." : "Tải bản PDF đã ký"}</button>
          )}
        </div>
        {pdfMessage && <p className="mx-auto mt-2 max-w-[1500px] text-xs text-red-600">{pdfMessage}</p>}
      </header>

      <div className="mx-auto grid max-w-[1500px] grid-cols-1 gap-5 p-4 sm:p-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
        <section aria-label="Toàn văn công văn đã phát hành" className="document-print-area overflow-x-auto rounded-xl bg-gray-200 p-3 sm:p-6">
          <article className="document-paper mx-auto min-h-[980px] w-full max-w-[820px] bg-white px-8 py-12 text-gray-900 shadow-lg sm:px-16 sm:py-16">
            <div className="grid grid-cols-2 gap-8 text-center text-sm font-semibold leading-6">
              <div>
                <p className="uppercase">{orgName}</p>
                <div className="mx-auto mt-2 h-px w-32 bg-gray-900" />
                <p className="mt-2 font-normal">Số: {document.refNo}</p>
              </div>
              <div>
                <p>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
                <p>Độc lập - Tự do - Hạnh phúc</p>
                <div className="mx-auto mt-2 h-px w-40 bg-gray-900" />
                <p className="mt-2 font-normal">Ngày {issuedAt(document)}</p>
              </div>
            </div>

            <div className="mx-auto mt-14 max-w-2xl text-center">
              <p className="text-base font-bold uppercase tracking-wide">{document.type}</p>
              <h2 className="mt-3 text-xl font-bold leading-8">{document.title}</h2>
            </div>

            <div className="mt-12 space-y-5 text-[15px] leading-8">
              {document.recipient && <p><strong>Kính gửi:</strong> {document.recipient}</p>}
              {bodyParagraphs.length > 0
                ? bodyParagraphs.map((paragraph, index) => <p key={`${index}-${paragraph.slice(0, 24)}`} className="text-justify">{paragraph}</p>)
                : <p className="italic text-gray-400">Hồ sơ không có toàn văn được lưu; xem bản PDF phát hành để đối chiếu.</p>}
            </div>

            <div className="mt-16 grid grid-cols-2 gap-10 text-sm">
              <div>
                <p className="font-semibold">Nơi nhận:</p>
                <div className="mt-2 leading-6">
                  {document.recipient && <p>- {document.recipient};</p>}
                  <p>- Lưu: VT{document.draftingDept ? `, ${document.draftingDept}` : ""}.</p>
                </div>
              </div>
              <div className="text-center">
                <p className="font-bold uppercase">
                  {document.signingAuthority === "delegated" ? "TUQ. THỦ TRƯỞNG ĐƠN VỊ" : "THỦ TRƯỞNG ĐƠN VỊ"}
                </p>
                {verified && <div className="mx-auto mt-4 max-w-56 rounded-lg border-2 border-blue-600 px-4 py-3 text-blue-700"><p className="text-xs font-bold uppercase">Đã ký số</p><p className="mt-1 text-sm font-semibold">{document.signer}</p><p className="mt-1 text-[10px]">{document.signedAt}</p></div>}
                {!verified && <p className="mt-16 font-semibold">{document.signer || "Chưa cập nhật"}</p>}
              </div>
            </div>
          </article>
        </section>

        <aside className="space-y-4 xl:sticky xl:top-20">
          <section className="rounded-xl border border-gray-200 bg-white p-5">
            <div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-blue-600" /><h2 className="text-sm font-bold text-gray-900">Thông tin phát hành</h2></div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-1">
              <DetailField icon={FileText} label="Loại văn bản" value={document.type} />
              <DetailField icon={CalendarDays} label="Ngày phát hành" value={issuedAt(document)} />
              <DetailField icon={Building2} label="Đơn vị soạn thảo" value={document.draftingDept || "Chưa xác định"} />
              <DetailField icon={UserRound} label="Người soạn" value={document.author} />
              <DetailField icon={UserRound} label="Người ký" value={document.signer || "Chưa cập nhật"} />
              <DetailField icon={Building2} label="Nơi nhận" value={document.recipient} />
            </div>
            <div className={`mt-5 rounded-xl border p-3.5 ${verified ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`}>
              <p className={`text-xs font-bold ${verified ? "text-emerald-800" : "text-amber-800"}`}>{verified ? "Đã xác nhận chữ ký điện tử" : "Phát hành theo bản giấy"}</p>
              <p className={`mt-1 text-[11px] leading-5 ${verified ? "text-emerald-700" : "text-amber-700"}`}>{verified ? `Ký bởi ${document.signer}${document.signedAt ? ` lúc ${document.signedAt}` : ""}.` : "Bản gốc được Văn thư đơn vị đối soát khi phát hành."}</p>
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-5">
            <div className="flex items-center justify-between"><h2 className="text-sm font-bold text-gray-900">Lịch sử phát hành</h2><span className="text-[11px] text-gray-400">{document.workflow.length} bước</span></div>
            <ol className="mt-4 space-y-0">
              {document.workflow.map((step, index) => {
                const isLast = index === document.workflow.length - 1;
                return <li key={`${step.status}-${step.timestamp}-${index}`} className="flex gap-3"><div className="flex flex-col items-center"><span className={`flex h-7 w-7 items-center justify-center rounded-full ${isLast ? "bg-green-600 text-white" : "bg-green-50 text-green-700"}`}>{isLast ? <CheckCircle2 className="h-4 w-4" /> : <span className="text-[11px] font-bold">{index + 1}</span>}</span>{!isLast && <span className="my-1 min-h-9 w-px flex-1 bg-gray-200" />}</div><div className="min-w-0 pb-5"><p className="text-xs font-semibold text-gray-800">{workflowLabel(step.status)}</p><p className="mt-0.5 text-[11px] text-gray-500">{step.actor} · {step.timestamp}</p>{step.note && <p className="mt-1 text-[11px] leading-5 text-gray-500">{step.note}</p>}</div></li>;
              })}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
