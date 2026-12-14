import { useMemo, useRef, useState } from "react";
import {
  Building2,
  CalendarDays,
  ChevronsDown,
  ChevronsUp,
  CheckCircle2,
  CircleDashed,
  Clock3,
  Eye,
  FileCheck2,
  FileText,
  KeyRound,
  ListFilter,
  Search,
  ShieldCheck,
  UserRound,
  UsersRound,
  X,
  XCircle,
} from "lucide-react";
import {
  OUTBOUND_STATUS_LABELS,
  type OutboundDoc,
  type OutboundStatus,
  useDocuments,
} from "../../context/DocumentContext";
import { useModalDialog } from "../../hooks/useModalDialog";
import OChon from "./OChon";

type SigningFilter = "all" | "approval" | "signing" | "signed" | "issued" | "rejected";

// CHO_PHAT_HANH_GIAY KHÔNG thuộc nhóm "đã ký": lãnh đạo mới chọn nhánh bản giấy,
// văn thư còn phải in, trình ký tay, đóng dấu và scan lưu chiểu (mục 5.2).
const SIGNED_STATUSES = new Set<OutboundStatus>(["DA_KY_SO", "DA_PHAT_HANH", "DA_GUI", "LUU_TRU"]);
const PAPER_PENDING_STATUSES = new Set<OutboundStatus>(["CHO_PHAT_HANH_GIAY"]);
const ISSUED_STATUSES = new Set<OutboundStatus>(["DA_PHAT_HANH", "DA_GUI", "LUU_TRU"]);

const FILTERS: Array<{ value: SigningFilter; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "approval", label: "Đang duyệt" },
  { value: "signing", label: "Đang chờ ký" },
  { value: "signed", label: "Đã ký" },
  { value: "issued", label: "Đã phát hành" },
  { value: "rejected", label: "Bị từ chối" },
];

const STATUS_STYLE: Record<OutboundStatus, string> = {
  DU_THAO: "border-gray-200 bg-gray-100 text-gray-600",
  CHO_DUYET_PHONG: "border-amber-200 bg-amber-50 text-amber-700",
  CHO_DUYET_DON_VI: "border-blue-200 bg-blue-50 text-blue-700",
  CHO_KY_SO: "border-orange-200 bg-orange-50 text-orange-700",
  CHO_PHAT_HANH_GIAY: "border-violet-200 bg-violet-50 text-violet-700",
  DA_KY_SO: "border-emerald-200 bg-emerald-50 text-emerald-700",
  DA_PHAT_HANH: "border-green-200 bg-green-50 text-green-700",
  DA_GUI: "border-teal-200 bg-teal-50 text-teal-700",
  LUU_TRU: "border-slate-200 bg-slate-50 text-slate-700",
};

const WORKFLOW_STAGES = ["Soạn thảo", "Duyệt phòng", "Duyệt đơn vị", "Ký văn bản", "Phát hành"];

function hasEnteredSubmissionFlow(document: OutboundDoc) {
  return document.current_status !== "DU_THAO" || document.workflow.some((step) => step.status !== "DU_THAO");
}

function progressIndex(document: OutboundDoc) {
  if (ISSUED_STATUSES.has(document.current_status)) return 4;
  if (document.current_status === "CHO_KY_SO" || document.current_status === "CHO_PHAT_HANH_GIAY" || document.current_status === "DA_KY_SO") return 3;
  if (document.current_status === "CHO_DUYET_DON_VI") return 2;
  if (document.current_status === "CHO_DUYET_PHONG") return 1;
  return 0;
}

function signingFilterFor(document: OutboundDoc, filter: SigningFilter) {
  if (filter === "all") return true;
  if (filter === "approval") return document.current_status === "CHO_DUYET_PHONG" || document.current_status === "CHO_DUYET_DON_VI";
  if (filter === "signing") return document.current_status === "CHO_KY_SO";
  if (filter === "signed") return SIGNED_STATUSES.has(document.current_status) || document.signatureStatus === "crypto_signed" || document.signatureStatus === "simulated_verified";
  if (filter === "issued") return ISSUED_STATUSES.has(document.current_status);
  return document.signatureStatus === "rejected";
}

function signingState(document: OutboundDoc) {
  if (document.signatureStatus === "rejected") {
    return { label: "Bị từ chối ký", icon: XCircle, className: "border-red-200 bg-red-50 text-red-700" };
  }
  if (PAPER_PENDING_STATUSES.has(document.current_status)) {
    return { label: "Chờ ký bản giấy", icon: Clock3, className: "border-violet-200 bg-violet-50 text-violet-700" };
  }
  if (SIGNED_STATUSES.has(document.current_status) || document.signatureStatus === "crypto_signed" || document.signatureStatus === "simulated_verified") {
    return { label: "Đã ký", icon: CheckCircle2, className: "border-emerald-200 bg-emerald-50 text-emerald-700" };
  }
  if (document.current_status === "CHO_KY_SO") {
    return { label: "Đang chờ ký", icon: Clock3, className: "border-orange-200 bg-orange-50 text-orange-700" };
  }
  return { label: "Chưa đến bước ký", icon: CircleDashed, className: "border-gray-200 bg-gray-50 text-gray-600" };
}

function workflowLabel(status: string) {
  return OUTBOUND_STATUS_LABELS[status as OutboundStatus] || status;
}

function latestSubmissionTime(document: OutboundDoc) {
  const step = document.workflow.find((item) => item.status === "CHO_DUYET_PHONG");
  return step?.timestamp || document.date;
}

function SigningProgress({ document }: { document: OutboundDoc }) {
  const currentIndex = progressIndex(document);
  const rejected = document.signatureStatus === "rejected";

  return (
    <div className="min-w-[170px]" aria-label={`Tiến độ hiện tại: ${WORKFLOW_STAGES[currentIndex]}`}>
      <div className="flex items-center gap-1">
        {WORKFLOW_STAGES.map((stage, index) => (
          <div
            key={stage}
            title={stage}
            className={`h-1.5 min-w-4 flex-1 rounded-full ${
              rejected && index === currentIndex
                ? "bg-red-400"
                : index <= currentIndex
                  ? "bg-blue-500"
                  : "bg-gray-200"
            }`}
          />
        ))}
      </div>
      <p className={`mt-1.5 text-[11px] font-medium ${rejected ? "text-red-600" : "text-gray-500"}`}>
        {rejected ? "Đã trả lại chỉnh sửa" : WORKFLOW_STAGES[currentIndex]}
      </p>
    </div>
  );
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

function SigningInspector({ document, onClose }: { document: OutboundDoc; onClose: () => void }) {
  const state = signingState(document);
  const StateIcon = state.icon;
  const delegation = document.signingDelegation;

  return (
    <aside className="h-full overflow-y-auto bg-white" aria-label="Chi tiết công văn trình ký">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-100 bg-white px-5 py-4">
        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Chi tiết công văn</p>
        <button type="button" onClick={onClose} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100" aria-label="Đóng chi tiết trình ký">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-5 p-5">
        <div>
          <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold ${state.className}`}>
            <StateIcon className="h-3.5 w-3.5" /> {state.label}
          </span>
          <h2 className="mt-3 font-mono text-lg font-bold text-gray-900">{document.refNo}</h2>
          <p className="mt-1 text-sm font-semibold leading-6 text-gray-800">{document.title}</p>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-1">
          <DetailField icon={FileText} label="Loại văn bản" value={document.type} />
          <DetailField icon={CalendarDays} label="Ngày trình" value={latestSubmissionTime(document)} />
          <DetailField icon={UserRound} label="Người trình" value={document.author} />
          <DetailField icon={Building2} label="Phòng soạn thảo" value={document.draftingDept || "Chưa xác định"} />
          <DetailField icon={UsersRound} label="Nơi nhận" value={document.recipient} />
          <DetailField icon={UserRound} label="Người ký" value={document.signer || (document.assignedSignerId ? "Đã chỉ định, chưa ký" : "Chưa chỉ định")} />
        </div>

        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-blue-600" />
            <p className="text-xs font-bold text-gray-800">Thông tin ký</p>
          </div>
          <dl className="mt-3 space-y-2 text-xs">
            <div className="flex items-start justify-between gap-4">
              <dt className="text-gray-500">Hình thức</dt>
              <dd className="text-right font-medium text-gray-800">{document.signMethod === "paper" ? "Ký bản giấy" : "Ký số điện tử"}</dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-gray-500">Thẩm quyền</dt>
              <dd className="text-right font-medium text-gray-800">{document.signingAuthority === "delegated" ? "Ký theo ủy quyền" : "Ký trực tiếp"}</dd>
            </div>
            {delegation && (
              <>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-gray-500">Người ủy quyền</dt>
                  <dd className="text-right font-medium text-gray-800">{delegation.delegatedByName}</dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-gray-500">Số ủy quyền</dt>
                  <dd className="break-all text-right font-mono font-medium text-indigo-700">{delegation.authorizationRef}</dd>
                </div>
              </>
            )}
            <div className="flex items-start justify-between gap-4">
              <dt className="text-gray-500">Thời gian ký</dt>
              <dd className="text-right font-medium text-gray-800">
                {document.signedAt || (document.signMethod === "paper" && document.paperOriginalVerified ? document.workflow[document.workflow.length - 1]?.timestamp || "Đã ký" : "Chưa ký")}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-gray-200 p-3.5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50">
              <FileCheck2 className="h-4 w-4 text-red-600" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-gray-800">{document.refNo.replaceAll("/", "-")}.pdf</p>
              <p className="mt-0.5 text-[11px] text-gray-400">Bản điện tử đính kèm hồ sơ trình ký</p>
            </div>
          </div>
        </div>

        <section>
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-900">Quy trình ký</h3>
            <span className="text-[11px] text-gray-400">{document.workflow.length} cập nhật</span>
          </div>
          <ol className="space-y-0">
            {document.workflow.map((step, index) => {
              const isLast = index === document.workflow.length - 1;
              return (
                <li key={`${step.status}-${step.timestamp}-${index}`} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      isLast ? "bg-blue-600 text-white" : "bg-blue-50 text-blue-700"
                    }`}>
                      {index + 1}
                    </span>
                    {!isLast && <span className="my-1 min-h-9 w-px flex-1 bg-gray-200" />}
                  </div>
                  <div className="min-w-0 pb-5">
                    <p className="text-xs font-semibold text-gray-800">{workflowLabel(step.status)}</p>
                    <p className="mt-0.5 text-[11px] text-gray-500">{step.actor} · {step.timestamp}</p>
                    {step.note && <p className="mt-1 text-[11px] leading-5 text-gray-500">{step.note}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </aside>
  );
}

export default function SigningTracker() {
  const { outbound } = useDocuments();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SigningFilter>("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [toolbarCollapsed, setToolbarCollapsed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const inspectorRef = useRef<HTMLDivElement>(null);

  const submittedDocuments = useMemo(() => outbound.filter(hasEnteredSubmissionFlow), [outbound]);
  const types = useMemo(() => Array.from(new Set(submittedDocuments.map((document) => document.type))).sort(), [submittedDocuments]);
  const counts = useMemo(() => ({
    all: submittedDocuments.length,
    approval: submittedDocuments.filter((document) => signingFilterFor(document, "approval")).length,
    signing: submittedDocuments.filter((document) => signingFilterFor(document, "signing")).length,
    signed: submittedDocuments.filter((document) => signingFilterFor(document, "signed")).length,
    issued: submittedDocuments.filter((document) => signingFilterFor(document, "issued")).length,
    rejected: submittedDocuments.filter((document) => signingFilterFor(document, "rejected")).length,
  }), [submittedDocuments]);

  const filteredDocuments = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("vi");
    return submittedDocuments.filter((document) => {
      const matchesQuery = !normalizedQuery || [
        document.refNo,
        document.title,
        document.author,
        document.signer,
        document.recipient,
        document.draftingDept,
      ].some((value) => value?.toLocaleLowerCase("vi").includes(normalizedQuery));
      return matchesQuery && signingFilterFor(document, filter) && (typeFilter === "all" || document.type === typeFilter);
    });
  }, [filter, query, submittedDocuments, typeFilter]);

  const selectedDocument = useMemo(
    () => filteredDocuments.find((document) => document.id === selectedId) || null,
    [filteredDocuments, selectedId],
  );

  useModalDialog(inspectorRef, () => setSelectedId(null), Boolean(selectedDocument));

  const selectDocument = (id: string) => setSelectedId(id);

  return (
    <div className="min-h-full bg-gray-50 p-3 sm:p-5 lg:p-6">
      <div className="mx-auto max-w-[1600px] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <header className="border-b border-gray-200 px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h1 className="text-lg font-bold uppercase tracking-wide text-gray-900">Danh sách công văn trình ký</h1>
              <p className="mt-1 text-sm text-gray-500">Theo dõi văn bản đã đi đến đâu trong quy trình và tình trạng chữ ký.</p>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:flex">
              {[
                { label: "Đang duyệt", value: counts.approval, className: "text-blue-700 bg-blue-50 border-blue-200" },
                { label: "Chờ ký", value: counts.signing, className: "text-orange-700 bg-orange-50 border-orange-200" },
                { label: "Đã ký", value: counts.signed, className: "text-emerald-700 bg-emerald-50 border-emerald-200" },
              ].map((item) => (
                <div key={item.label} className={`min-w-24 rounded-xl border px-3 py-2 ${item.className}`}>
                  <p className="text-lg font-bold leading-none">{item.value}</p>
                  <p className="mt-1 text-[11px] font-medium">{item.label}</p>
                </div>
              ))}
            </div>
          </div>
        </header>

        <section aria-label="Theo dõi tiến độ ký số" className="min-h-[680px] min-w-0">
            <div className="border-b border-gray-200 bg-gray-50/70 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-gray-500">Hiển thị {filteredDocuments.length} hồ sơ trình ký</p>
                <button
                  type="button"
                  onClick={() => setToolbarCollapsed((collapsed) => !collapsed)}
                  aria-expanded={!toolbarCollapsed}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                >
                  {toolbarCollapsed ? <ChevronsDown className="h-4 w-4" /> : <ChevronsUp className="h-4 w-4" />}
                  {toolbarCollapsed ? "Mở chức năng" : "Thu gọn"}
                </button>
              </div>

              {!toolbarCollapsed && <div className="mt-3 space-y-3">
              <div className="flex gap-2 overflow-x-auto pb-0.5">
                {FILTERS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setFilter(option.value)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      filter === option.value
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    {option.label}
                    <span className={filter === option.value ? "text-blue-100" : "text-gray-400"}>{counts[option.value]}</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <label className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Tìm số ký hiệu, trích yếu, người trình, người ký..."
                    className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm text-gray-700 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/10"
                  />
                </label>
                <label className="relative sm:w-48">
                  <ListFilter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <OChon
                    value={typeFilter}
                    onChange={(event) => setTypeFilter(event.target.value)}
                    className="h-10 w-full appearance-none rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-xs text-gray-700 outline-none focus:border-blue-400"
                    aria-label="Lọc theo loại văn bản"
                  >
                    <option value="all">Tất cả loại văn bản</option>
                    {types.map((type) => <option key={type} value={type}>{type}</option>)}
                  </OChon>
                </label>
              </div>
              </div>}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-xs">
                <thead className="border-b border-gray-200 bg-slate-50 uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="w-12 px-4 py-3 text-center font-semibold">STT</th>
                    <th className="px-3 py-3 font-semibold">Số ký hiệu</th>
                    <th className="min-w-52 px-3 py-3 font-semibold">Trích yếu</th>
                    <th className="px-3 py-3 font-semibold">Người ký</th>
                    <th className="px-3 py-3 font-semibold">Ngày trình</th>
                    <th className="min-w-36 px-3 py-3 font-semibold">Tiến độ</th>
                    <th className="px-3 py-3 font-semibold">Trạng thái</th>
                    <th className="w-20 px-3 py-3 text-center font-semibold">Xem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredDocuments.map((document, index) => {
                    return (
                      <tr
                        key={document.id}
                        onClick={() => selectDocument(document.id)}
                        className="cursor-pointer transition-colors hover:bg-blue-50/60"
                      >
                        <td className="px-4 py-3 text-center text-gray-400">{index + 1}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-mono font-bold text-blue-700">{document.refNo}</p>
                          <p className="mt-0.5 text-[11px] text-gray-400">{document.type}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-medium leading-5 text-gray-800">{document.title}</p>
                          <p className="mt-1 line-clamp-1 text-[11px] text-gray-400">Người trình: {document.author}</p>
                        </td>
                        <td className="px-3 py-2.5 text-gray-600">
                          <p className="font-medium">{document.signer || (document.assignedSignerId ? "Đã chỉ định" : "Chưa chỉ định")}</p>
                          {document.signingAuthority === "delegated" && <p className="mt-0.5 text-[11px] text-indigo-600">Ký theo ủy quyền</p>}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-gray-600">{latestSubmissionTime(document)}</td>
                        <td className="px-3 py-2.5"><SigningProgress document={document} /></td>
                        <td className="px-3 py-2.5">
                          <span className={`inline-flex whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold ${STATUS_STYLE[document.current_status]}`}>
                            {OUTBOUND_STATUS_LABELS[document.current_status]}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              selectDocument(document.id);
                            }}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                            aria-label={`Xem chi tiết ${document.refNo}`}
                            title="Xem chi tiết"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {filteredDocuments.length === 0 && (
              <div className="flex min-h-72 flex-col items-center justify-center px-6 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100">
                  <KeyRound className="h-5 w-5 text-gray-400" />
                </div>
                <p className="mt-3 text-sm font-semibold text-gray-800">Không có công văn phù hợp</p>
                <p className="mt-1 text-xs text-gray-500">Hãy thay đổi từ khóa hoặc bộ lọc trạng thái.</p>
              </div>
            )}
        </section>
      </div>

      {selectedDocument && (
        <div ref={inspectorRef} className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={`Chi tiết trình ký ${selectedDocument.refNo}`}>
          <button type="button" onClick={() => setSelectedId(null)} className="absolute inset-0 bg-gray-950/45 backdrop-blur-[1px]" aria-label="Đóng lớp chi tiết trình ký" />
          <div className="relative h-full w-full max-w-md border-l border-gray-200 bg-white shadow-2xl">
            <SigningInspector document={selectedDocument} onClose={() => setSelectedId(null)} />
          </div>
        </div>
      )}
    </div>
  );
}
