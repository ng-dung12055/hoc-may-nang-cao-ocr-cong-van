// Tóm tắt văn bản bằng thuật toán trích rút chạy tại chỗ (utils/textSummary.ts).
//
// Không gọi mô hình ngôn ngữ và không sinh câu mới: bản tóm tắt gồm các câu NGUYÊN VĂN
// chọn từ chính nội dung hồ sơ, kèm số liệu để người đọc tự kiểm chứng (giữ mấy câu
// trên tổng bao nhiêu). Nhờ vậy không có nguy cơ máy bịa nội dung — điều tối kỵ với
// văn bản hành chính.

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlignLeft,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileSearch,
  FileText,
  PanelRightClose,
  PanelRightOpen,
  Search,
  Tag,
} from "lucide-react";
import { useDocuments } from "../../context/DocumentContext";
import { useRole } from "../../context/RoleContext";
import { summarize, extractDeadlines } from "../../utils/textSummary";
import OChon from "../shared/OChon";

type SortMode = "newest" | "oldest" | "priority";

interface SummaryDocument {
  id: string;
  direction: "incoming" | "outgoing";
  refNo: string;
  title: string;
  origin: string;
  date: string;
  type: string;
  priority: number;
  priorityLabel: string;
  /** Toàn văn thật của hồ sơ — đầu vào cho bộ tóm tắt trích rút */
  fullText: string;
  /** Thông tin hành chính lấy thẳng từ bản ghi, không suy đoán */
  facts: string[];
}

function parseDate(value: string) {
  const [day, month, year] = value.split("/").map(Number);
  return new Date(year, month - 1, day).getTime();
}

/** Hiển thị toàn văn đúng như dữ liệu đang có; không chèn đoạn văn mẫu */
function FullDocument({ document, rong }: { document: SummaryDocument; rong?: boolean }) {
  const paragraphs = document.fullText.split("\n").map(line => line.trim()).filter(Boolean);
  return (
    <div className="bg-gray-100 p-3 sm:p-5 min-h-[680px] overflow-auto">
      <motion.article
        key={document.id}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        /* Gập khung mà trang giấy vẫn kẹt ở 720px thì chỗ trống thu được chỉ thành
           lề trắng hai bên — người đọc chẳng được thêm chữ nào, và nút thu gọn trở
           thành vô nghĩa. Nới bề rộng theo đúng chỗ vừa nhường ra. */
        className={`document-paper bg-white border border-gray-200 shadow-sm mx-auto min-h-[860px] px-8 sm:px-12 py-10 text-gray-800 ${
          rong ? "max-w-[1040px]" : "max-w-[720px]"}`}
      >
        <div className="grid grid-cols-2 gap-6 text-center text-[11px] leading-relaxed">
          <div>
            <p className="font-bold uppercase">{document.origin}</p>
            <p className="mt-1">Số: {document.refNo}</p>
          </div>
          <div>
            <p className="font-bold uppercase">Cộng hòa xã hội chủ nghĩa Việt Nam</p>
            <p className="font-semibold">Độc lập - Tự do - Hạnh phúc</p>
            <div className="w-28 h-px bg-gray-500 mx-auto mt-2" />
            <p className="mt-2 italic">Ngày {document.date}</p>
          </div>
        </div>

        <div className="text-center mt-12">
          <p className="font-bold uppercase">{document.type}</p>
          <h3 className="text-lg font-bold mt-2 leading-relaxed">Về việc: {document.title}</h3>
        </div>

        <div className="mt-10 space-y-4 text-sm leading-8 text-justify">
          {paragraphs.length > 1 ? (
            paragraphs.slice(1).map(paragraph => <p key={paragraph.slice(0, 40)}>{paragraph}</p>)
          ) : (
            <p className="text-gray-400 italic leading-relaxed">
              Hồ sơ này mới có phần trích yếu, chưa nhập hoặc chưa quét nội dung toàn văn.
              Bản tóm tắt bên cạnh vì vậy chỉ dựa trên các thông tin hiện có.
            </p>
          )}
        </div>

        <div className="mt-14 text-xs border-t border-gray-200 pt-4 space-y-1 text-gray-500">
          {document.facts.map(fact => <p key={fact}>{fact}</p>)}
        </div>
      </motion.article>
    </div>
  );
}

export default function AISummary() {
  const { inbound, outbound } = useDocuments();
  const { user } = useRole();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortMode>("newest");
  const [selected, setSelected] = useState<SummaryDocument | null>(null);
  const [sentenceCount, setSentenceCount] = useState(3);
  const [goNhoDanhSach, setGoNhoDanhSach] = useState(false);
  const [goNhoTomTat, setGoNhoTomTat] = useState(false);
  const [copied, setCopied] = useState(false);

  const documents = useMemo<SummaryDocument[]>(() => {
    const priorityWeight = { khan: 3, quan_trong: 2, thuong: 1 };
    const priorityLabel = { khan: "Khẩn", quan_trong: "Quan trọng", thuong: "Thường" };

    const incomingDocuments = inbound.map((doc): SummaryDocument => ({
      id: `incoming-${doc.id}`,
      direction: "incoming",
      refNo: doc.refNo,
      title: doc.title,
      origin: doc.from,
      date: doc.date,
      type: doc.type,
      priority: priorityWeight[doc.priority],
      priorityLabel: priorityLabel[doc.priority],
      // Công văn đến: toàn văn là những gì OCR đọc được cộng ý kiến xử lý đã ghi
      fullText: [doc.title, doc.ocrFields?.subject, doc.specialistResult, doc.ldNote]
        .filter(Boolean).join("\n"),
      facts: [
        `Cơ quan ban hành: ${doc.from}`,
        doc.assignedDept ? `Đơn vị chủ trì: ${doc.assignedDept}` : "Chưa xác định đơn vị chủ trì",
        doc.assignedStaff ? `Cán bộ xử lý: ${doc.assignedStaff}` : "Chưa phân công cán bộ xử lý",
        doc.bookEntryNo ? `Sổ cấp 1: ${doc.bookEntryNo}` : "Chưa ghi sổ cấp 1",
        doc.ocrConfidence ? `Độ tin cậy OCR: ${doc.ocrConfidence}%` : "Chưa qua OCR",
      ],
    }));

    const outgoingDocuments = outbound.map((doc): SummaryDocument => ({
      id: `outgoing-${doc.id}`,
      direction: "outgoing",
      refNo: doc.refNo,
      title: doc.title,
      origin: doc.author,
      date: doc.date,
      type: doc.type,
      priority: 1,
      priorityLabel: "Thường",
      fullText: [doc.title, doc.summary, doc.content].filter(Boolean).join("\n"),
      facts: [
        `Người soạn: ${doc.author}`,
        `Nơi nhận: ${doc.recipient}`,
        doc.signer ? `Người ký: ${doc.signer}` : "Chưa giao người ký",
        doc.digitalSignature ? "Đã ký số (RSA-2048 / SHA-256)" : "Chưa ký số",
      ],
    }));

    if (user?.role === "tp") {
      return [
        ...incomingDocuments.filter(doc => !doc.title.toLowerCase().includes("lịch họp")),
        ...outgoingDocuments,
      ];
    }
    return [...incomingDocuments, ...outgoingDocuments];
  }, [inbound, outbound, user?.role]);

  const visibleDocuments = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = documents.filter(doc =>
      !normalizedQuery
      || doc.refNo.toLowerCase().includes(normalizedQuery)
      || doc.title.toLowerCase().includes(normalizedQuery)
      || doc.origin.toLowerCase().includes(normalizedQuery));
    return [...filtered].sort((a, b) => {
      if (sort === "priority") return b.priority - a.priority || parseDate(b.date) - parseDate(a.date);
      if (sort === "oldest") return parseDate(a.date) - parseDate(b.date);
      return parseDate(b.date) - parseDate(a.date);
    });
  }, [documents, query, sort]);

  // Tóm tắt tính ngay tại chỗ, mất vài mili-giây nên không cần màn hình chờ giả
  const analysis = useMemo(() => {
    if (!selected) return null;
    return {
      ...summarize(selected.fullText, sentenceCount),
      deadlines: extractDeadlines(selected.fullText),
    };
  }, [selected, sentenceCount]);

  useEffect(() => setCopied(false), [selected]);

  const copySummary = async () => {
    if (!analysis?.summary) return;
    await navigator.clipboard?.writeText(analysis.summary);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex h-[calc(100vh-65px)] min-h-[620px] overflow-hidden">
      {/* THU GỌN ĐƯỢC HAI KHUNG.
          Màn này chia ba phần cố định: danh sách bên trái, toàn văn ở giữa, tóm tắt
          bên phải. Đọc một công văn dài thì phần toàn văn bị bóp còn hơn nửa màn
          hình, mà lúc đang đọc thì hai khung kia không dùng tới. Cho gập lại để
          nhường chỗ, và gập rồi vẫn còn một dải hẹp để mở lại — không giấu mất lối
          quay về. */}
      {goNhoDanhSach ? (
        <div className="w-11 bg-white border-r border-gray-200 flex flex-col items-center pt-4 shrink-0">
          <button
            type="button"
            onClick={() => setGoNhoDanhSach(false)}
            aria-label="Mở lại danh sách công văn"
            title="Mở lại danh sách công văn"
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="mt-3 text-[10px] font-medium tracking-wide text-gray-400 [writing-mode:vertical-rl]">
            Danh sách ({documents.length})
          </span>
        </div>
      ) : (
      <aside className="w-80 bg-white border-r border-gray-200 flex flex-col shrink-0">
        <div className="p-4 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-blue-100 flex items-center justify-center">
              <AlignLeft className="w-4 h-4 text-blue-600" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-bold text-sm text-gray-900">Tóm tắt văn bản</h1>
              <p className="text-[11px] text-gray-400">{documents.length} công văn bạn được phép xem</p>
            </div>
            <button
              type="button"
              onClick={() => setGoNhoDanhSach(true)}
              aria-label="Thu gọn danh sách công văn"
              title="Thu gọn danh sách công văn"
              className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="relative mt-4">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Tìm số hiệu, tiêu đề..."
              className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div className="relative mt-2">
            <OChon
              value={sort}
              onChange={event => setSort(event.target.value as SortMode)}
              aria-label="Sắp xếp danh sách công văn"
              className="w-full appearance-none border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-600 focus:outline-none"
            >
              <option value="newest">Mới nhất → Cũ nhất</option>
              <option value="oldest">Cũ nhất → Mới nhất</option>
              <option value="priority">Khẩn → Bình thường</option>
            </OChon>
            <ChevronDown className="w-3.5 h-3.5 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
          {visibleDocuments.map(document => (
            <button
              key={document.id}
              onClick={() => setSelected(document)}
              className={`w-full text-left p-3 rounded-xl border transition-all ${
                selected?.id === document.id ? "bg-blue-50 border-blue-200 shadow-sm" : "border-transparent hover:bg-gray-50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-blue-600 font-semibold">{document.refNo}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                  document.priority === 3 ? "bg-red-100 text-red-600"
                    : document.priority === 2 ? "bg-orange-100 text-orange-600"
                    : "bg-gray-100 text-gray-500"
                }`}>
                  {document.priorityLabel}
                </span>
              </div>
              <p className="text-xs font-medium text-gray-800 mt-1 line-clamp-2 leading-relaxed">{document.title}</p>
              <p className="text-[10px] text-gray-400 mt-1">
                {document.direction === "incoming" ? "Đến" : "Đi"} · {document.origin} · {document.date}
              </p>
            </button>
          ))}
          {visibleDocuments.length === 0 && (
            <p className="text-xs text-gray-400 text-center py-10">Không có công văn nào khớp tìm kiếm.</p>
          )}
        </div>
      </aside>
      )}

      <section aria-label="Nội dung và bản tóm tắt công văn" className="flex-1 min-w-0 bg-gray-50">
        {!selected ? (
          <div className="h-full flex items-center justify-center p-6">
            <div className="text-center max-w-sm">
              <div className="w-16 h-16 bg-blue-100 rounded-2xl flex items-center justify-center mx-auto">
                <FileText className="w-8 h-8 text-blue-600" />
              </div>
              <h2 className="font-bold text-gray-900 mt-4">Chọn công văn cần tóm tắt</h2>
              <p className="text-sm text-gray-500 mt-2 leading-relaxed">
                Chọn một văn bản ở danh sách bên trái. Toàn văn hiện ra để đọc soát, kèm bản
                tóm tắt gồm các câu trích nguyên văn từ chính hồ sơ đó.
              </p>
            </div>
          </div>
        ) : (
          <div className="h-full flex flex-col">
            <div className="bg-white border-b border-gray-200 px-5 py-3 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-0">
                <h2 className="text-sm font-bold text-gray-900 truncate">{selected.title}</h2>
                <p className="text-[11px] text-gray-400 mt-0.5">{selected.refNo} · {selected.origin} · {selected.date}</p>
              </div>
              <label className="flex items-center gap-2 text-xs text-gray-500">
                Độ dài
                <OChon
                  value={sentenceCount}
                  onChange={event => setSentenceCount(Number(event.target.value))}
                  className="border border-gray-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none"
                >
                  <option value={2}>2 câu</option>
                  <option value={3}>3 câu</option>
                  <option value={5}>5 câu</option>
                </OChon>
              </label>
              <button
                type="button"
                onClick={() => setGoNhoTomTat(v => !v)}
                aria-label={goNhoTomTat ? "Mở lại khung tóm tắt" : "Thu gọn khung tóm tắt"}
                title={goNhoTomTat ? "Mở lại khung tóm tắt" : "Thu gọn khung tóm tắt để đọc toàn văn"}
                className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
              >
                {goNhoTomTat ? <PanelRightOpen className="w-3.5 h-3.5" /> : <PanelRightClose className="w-3.5 h-3.5" />}
                {goNhoTomTat ? "Hiện tóm tắt" : "Ẩn tóm tắt"}
              </button>
            </div>

            <div className={`flex-1 overflow-hidden grid grid-cols-1 ${
              goNhoTomTat
                ? "grid-rows-1"
                : "grid-rows-[minmax(0,1.15fr)_minmax(300px,0.85fr)] 2xl:grid-cols-[minmax(520px,1.45fr)_minmax(360px,0.8fr)] 2xl:grid-rows-1"}`}>
              <div className="overflow-y-auto border-r border-gray-200">
                <FullDocument document={selected} rong={goNhoTomTat || goNhoDanhSach} />
              </div>

              <div className={`overflow-y-auto p-4 sm:p-5 ${goNhoTomTat ? "hidden" : ""}`}>
                <AnimatePresence mode="wait">
                  <motion.div key={`${selected.id}-${sentenceCount}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
                    <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
                      <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <FileSearch className="w-4 h-4 text-blue-600" />
                          <h3 className="font-bold text-sm text-gray-900">Tóm tắt trích rút</h3>
                        </div>
                        <button onClick={copySummary} disabled={!analysis?.summary}
                          className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] ${copied ? "bg-green-100 text-green-600" : "bg-gray-100 text-gray-500"} disabled:opacity-40`}>
                          {copied ? <CheckCircle2 className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copied ? "Đã sao chép" : "Sao chép"}
                        </button>
                      </div>

                      <div className="p-4 space-y-5">
                        {analysis && analysis.sentences.length > 0 ? (
                          <>
                            <div>
                              <p className="summary-label">Các câu mang nhiều thông tin nhất</p>
                              <ul className="space-y-2.5">
                                {analysis.sentences.map(sentence => (
                                  <li key={sentence.slice(0, 50)} className="flex gap-2 text-sm text-gray-700 leading-relaxed">
                                    <span className="w-1.5 h-1.5 bg-blue-500 rounded-full mt-2 shrink-0" />
                                    {sentence}
                                  </li>
                                ))}
                              </ul>
                            </div>

                            {analysis.keywords.length > 0 && (
                              <div>
                                <p className="summary-label flex items-center gap-1.5"><Tag className="w-3 h-3" /> Từ khóa nổi bật</p>
                                <div className="flex flex-wrap gap-1.5">
                                  {analysis.keywords.map(keyword => (
                                    <span key={keyword} className="text-[11px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">{keyword}</span>
                                  ))}
                                </div>
                              </div>
                            )}

                            {analysis.deadlines.length > 0 && (
                              <div className="bg-amber-50 border border-amber-100 rounded-xl p-3">
                                <p className="text-xs font-bold text-amber-700 flex items-center gap-1.5">
                                  <CalendarClock className="w-3 h-3" /> Mốc thời hạn nêu trong văn bản
                                </p>
                                <ul className="mt-1.5 space-y-1">
                                  {analysis.deadlines.map(deadline => (
                                    <li key={deadline} className="text-sm text-amber-800">{deadline}</li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            <div className="pt-3 border-t border-gray-100 text-xs text-gray-400 leading-relaxed">
                              Giữ lại <strong className="text-blue-600">{analysis.sentences.length}</strong> trong{" "}
                              <strong className="text-blue-600">{analysis.totalSentences}</strong> câu
                              ({Math.round(analysis.compression * 100)}% độ dài gốc). Các câu được trích nguyên văn,
                              không có câu nào do máy tự sinh.
                            </div>
                          </>
                        ) : (
                          <p className="text-sm text-gray-400 leading-relaxed">
                            Hồ sơ chưa có nội dung toàn văn để tóm tắt. Với công văn đến, nội dung lấy từ kết quả
                            OCR và ý kiến xử lý đã ghi; với công văn đi là phần trích yếu và nội dung soạn thảo.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="bg-white border border-gray-200 rounded-2xl p-4">
                      <p className="summary-label">Thông tin hành chính</p>
                      <ul className="space-y-1.5">
                        {selected.facts.map(fact => (
                          <li key={fact} className="text-sm text-gray-600 leading-relaxed">· {fact}</li>
                        ))}
                      </ul>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
