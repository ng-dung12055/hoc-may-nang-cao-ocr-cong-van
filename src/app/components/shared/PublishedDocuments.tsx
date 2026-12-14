import { useMemo, useState } from "react";
import {
  Archive,
  ChevronsDown,
  ChevronsUp,
  Eye,
  FileBadge,
  ListFilter,
  Search,
} from "lucide-react";
import { useNavigate } from "react-router";
import {
  OUTBOUND_STATUS_LABELS,
  type OutboundDoc,
  type OutboundStatus,
  useDocuments,
} from "../../context/DocumentContext";
import { useRole } from "../../context/RoleContext";
import OChon from "./OChon";

const PUBLISHED_STATUSES = new Set<OutboundStatus>(["DA_PHAT_HANH", "DA_GUI", "LUU_TRU"]);

const STATUS_STYLE: Partial<Record<OutboundStatus, string>> = {
  DA_PHAT_HANH: "border-green-200 bg-green-50 text-green-700",
  DA_GUI: "border-teal-200 bg-teal-50 text-teal-700",
  LUU_TRU: "border-slate-200 bg-slate-50 text-slate-700",
};

function issuedAt(document: OutboundDoc) {
  const issueStep = [...document.workflow].reverse().find((step) => step.status === "DA_PHAT_HANH");
  return document.issueDate || issueStep?.timestamp || document.date;
}

export default function PublishedDocuments() {
  const navigate = useNavigate();
  const { user } = useRole();
  const { outbound } = useDocuments();
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [toolbarCollapsed, setToolbarCollapsed] = useState(false);

  const publishedDocuments = useMemo(
    () => outbound.filter((document) => PUBLISHED_STATUSES.has(document.current_status)),
    [outbound],
  );
  const types = useMemo(() => Array.from(new Set(publishedDocuments.map((document) => document.type))).sort(), [publishedDocuments]);
  const departments = useMemo(
    () => Array.from(new Set(publishedDocuments.map((document) => document.draftingDept).filter(Boolean) as string[])).sort(),
    [publishedDocuments],
  );

  const filteredDocuments = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("vi");
    return publishedDocuments.filter((document) => {
      const matchesQuery = !normalizedQuery || [
        document.refNo,
        document.title,
        document.summary,
        document.author,
        document.signer,
        document.recipient,
      ].some((value) => value?.toLocaleLowerCase("vi").includes(normalizedQuery));
      return matchesQuery
        && (typeFilter === "all" || document.type === typeFilter)
        && (statusFilter === "all" || document.current_status === statusFilter)
        && (departmentFilter === "all" || document.draftingDept === departmentFilter);
    });
  }, [departmentFilter, publishedDocuments, query, statusFilter, typeFilter]);

  const clearFilters = () => {
    setQuery("");
    setTypeFilter("all");
    setStatusFilter("all");
    setDepartmentFilter("all");
  };

  const openDocument = (document: OutboundDoc) => {
    if (!user) return;
    navigate(`/${user.role}/published/${document.id}`);
  };

  return (
    <div className="min-h-full bg-gray-50 p-3 sm:p-5 lg:p-6">
      <div className="mx-auto max-w-[1600px] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <header className="border-b border-gray-200 px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h1 className="text-lg font-bold uppercase tracking-wide text-gray-900">Văn bản đã phát hành</h1>
              <p className="mt-1 text-sm text-gray-500">Chọn một văn bản trong danh sách để mở trang đọc riêng.</p>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:flex">
              {[
                { label: "Tổng văn bản", value: publishedDocuments.length, className: "border-blue-200 bg-blue-50 text-blue-700" },
                { label: "Quyết định", value: publishedDocuments.filter((document) => document.type === "Quyết định").length, className: "border-purple-200 bg-purple-50 text-purple-700" },
                { label: "Đã gửi", value: publishedDocuments.filter((document) => document.current_status === "DA_GUI" || document.current_status === "LUU_TRU").length, className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
              ].map((item) => (
                <div key={item.label} className={`min-w-24 rounded-xl border px-3 py-2 ${item.className}`}>
                  <p className="text-lg font-bold leading-none">{item.value}</p>
                  <p className="mt-1 text-[11px] font-medium">{item.label}</p>
                </div>
              ))}
            </div>
          </div>
        </header>

        <section aria-label="Danh sách công văn đã phát hành" className="min-h-[680px]">
          <div className="border-b border-gray-200 bg-gray-50/70 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-gray-500">Hiển thị {filteredDocuments.length} văn bản chính thức</p>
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

            {!toolbarCollapsed && (
              <div className="mt-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm số ký hiệu, trích yếu, người ký..." className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm text-gray-700 outline-none focus:border-blue-400" />
                  </label>
                  <label className="relative">
                    <ListFilter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <OChon value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="h-10 w-full appearance-none rounded-xl border border-gray-200 bg-white pl-9 pr-2 text-xs text-gray-700 outline-none focus:border-blue-400" aria-label="Lọc loại văn bản">
                      <option value="all">Tất cả loại</option>
                      {types.map((type) => <option key={type} value={type}>{type}</option>)}
                    </OChon>
                  </label>
                  <OChon value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs text-gray-700 outline-none focus:border-blue-400" aria-label="Lọc trạng thái phát hành">
                    <option value="all">Tất cả trạng thái</option>
                    <option value="DA_PHAT_HANH">Đã phát hành</option>
                    <option value="DA_GUI">Đã gửi</option>
                    <option value="LUU_TRU">Lưu trữ</option>
                  </OChon>
                  <OChon value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs text-gray-700 outline-none focus:border-blue-400" aria-label="Lọc phòng ban phát hành">
                    <option value="all">Tất cả phòng ban</option>
                    {departments.map((department) => <option key={department} value={department}>{department}</option>)}
                  </OChon>
                </div>
                {(query || typeFilter !== "all" || statusFilter !== "all" || departmentFilter !== "all") && (
                  <button type="button" onClick={clearFilters} className="mt-3 text-xs font-semibold text-blue-600 hover:text-blue-700">Xóa toàn bộ bộ lọc</button>
                )}
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="border-b border-gray-200 bg-slate-50 uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="w-12 px-4 py-3 text-center font-semibold">STT</th>
                  <th className="px-3 py-3 font-semibold">Số ký hiệu</th>
                  <th className="px-3 py-3 font-semibold">Ngày phát hành</th>
                  <th className="min-w-72 px-3 py-3 font-semibold">Trích yếu</th>
                  <th className="px-3 py-3 font-semibold">Đơn vị soạn</th>
                  <th className="px-3 py-3 font-semibold">Người ký</th>
                  <th className="px-3 py-3 font-semibold">Trạng thái</th>
                  <th className="w-20 px-3 py-3 text-center font-semibold">Đọc</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredDocuments.map((document, index) => (
                  <tr key={document.id} onClick={() => openDocument(document)} className="cursor-pointer transition-colors hover:bg-blue-50/60">
                    <td className="px-4 py-3 text-center text-gray-400">{index + 1}</td>
                    <td className="px-3 py-3">
                      <p className="font-mono font-bold text-blue-700">{document.refNo}</p>
                      <p className="mt-0.5 text-[11px] text-gray-400">{document.type}</p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-gray-600">{issuedAt(document)}</td>
                    <td className="px-3 py-3">
                      <p className="font-medium leading-5 text-gray-800">{document.title}</p>
                      <p className="mt-1 line-clamp-1 text-[11px] text-gray-400">Nơi nhận: {document.recipient}</p>
                    </td>
                    <td className="px-3 py-3 text-gray-600">{document.draftingDept || "Chưa xác định"}</td>
                    <td className="px-3 py-3 text-gray-600">{document.signer || "Chưa cập nhật"}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold ${STATUS_STYLE[document.current_status] || STATUS_STYLE.DA_PHAT_HANH}`}>
                        {OUTBOUND_STATUS_LABELS[document.current_status]}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <button type="button" onClick={(event) => { event.stopPropagation(); openDocument(document); }} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700" aria-label={`Đọc văn bản ${document.refNo}`} title="Mở trang đọc văn bản">
                        <Eye className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {filteredDocuments.length === 0 && (
            <div className="flex min-h-72 flex-col items-center justify-center px-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100"><Archive className="h-5 w-5 text-gray-400" /></div>
              <p className="mt-3 text-sm font-semibold text-gray-800">Không tìm thấy văn bản đã phát hành</p>
              <p className="mt-1 text-xs text-gray-500">Hãy thay đổi từ khóa hoặc xóa bộ lọc hiện tại.</p>
            </div>
          )}

          {filteredDocuments.length > 0 && (
            <div className="flex items-center gap-2 border-t border-gray-100 px-5 py-3 text-xs text-gray-400">
              <FileBadge className="h-4 w-4" /> Bấm vào một dòng để mở trang đọc văn bản.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
