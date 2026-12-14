import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Calendar, CheckCircle, Clock3, Eye, FileText, UserPlus } from "lucide-react";
import { useNavigate } from "react-router";
import {
  INBOUND_STATUS_LABELS,
  PRIORITY_LABELS,
  useDocuments,
} from "../../context/DocumentContext";
import type { InboundDoc, InboundStatus } from "../../context/DocumentContext";
import { useRole } from "../../context/RoleContext";
import { isSameDepartment } from "../../utils/departmentIdentity";
import { peopleInDepartment, useDirectory } from "../../services/directory";
import { quaHan } from "../../utils/hanXuLy";

const TEAM_STATUSES: InboundStatus[] = [
  "CHO_PHAN_CONG",
  "DA_GIAO",
  "DANG_XU_LY",
  "CHO_PHOI_HOP",
  "CHO_DUYET_KET_QUA",
  "CHO_DUYET_LD",
  "HOAN_TAT",
];

const statusColor: Partial<Record<InboundStatus, string>> = {
  CHO_PHAN_CONG: "bg-amber-100 text-amber-700",
  DA_GIAO: "bg-amber-100 text-amber-800",
  DANG_XU_LY: "bg-blue-100 text-blue-700",
  CHO_PHOI_HOP: "bg-violet-100 text-violet-700",
  CHO_DUYET_KET_QUA: "bg-cyan-100 text-cyan-700",
  CHO_DUYET_LD: "bg-purple-100 text-purple-700",
  HOAN_TAT: "bg-green-100 text-green-700",
};

const priorityColor: Record<InboundDoc["priority"], string> = {
  khan: "bg-red-100 text-red-700",
  quan_trong: "bg-orange-100 text-orange-700",
  thuong: "bg-gray-100 text-gray-600",
};

/**
 * Bước hiện tại của hồ sơ trong luồng xử lý cấp phòng, và tổng số bước.
 *
 * Cột "Tiến độ" trước đây in 15% / 55% / 80% / 90% từ một bảng tra cứng theo
 * trạng thái. Đó không phải tiến độ đo được của bất cứ thứ gì — hồ sơ vừa được
 * giao và hồ sơ sắp xong đều nhận đúng con số cố định của trạng thái mình. Nay
 * hiển thị "bước k/n" đúng theo thứ tự các trạng thái nghiệp vụ thật.
 */
function buocXuLy(status: InboundStatus): number {
  const index = TEAM_STATUSES.indexOf(status);
  return index < 0 ? 0 : index + 1;
}


// Dùng lại luật chung ở utils/hanXuLy.ts. Bản riêng ở đây thiếu trạng thái
// TU_CHOI nên hồ sơ đã từ chối vẫn bị đếm là quá hạn — và con số ở màn này lệch
// với bảng điều khiển mà không ai biết bên nào đúng.
const isOverdue = (document: InboundDoc) => quaHan(document);

function actionLabel(status: InboundStatus) {
  if (status === "CHO_PHAN_CONG") return "Phân công";
  if (status === "CHO_DUYET_KET_QUA") return "Duyệt kết quả";
  return "Xem chi tiết";
}

export default function TeamManagement() {
  const navigate = useNavigate();
  const { inbound } = useDocuments();
  const { user } = useRole();
  const directory = useDirectory();
  // Không có phòng ban thì KHÔNG mượn tạm "Phòng CNTT": tài khoản chưa được gán
  // phòng sẽ âm thầm xem toàn bộ hồ sơ của một phòng không phải của mình.
  const department = user?.dept || "";
  const [filterStaff, setFilterStaff] = useState("all");

  const departmentDocuments = useMemo(
    () =>
      inbound.filter(
        document =>
          isSameDepartment(document.assignedDept, department) &&
          TEAM_STATUSES.includes(document.current_status),
      ),
    [department, inbound],
  );

  /**
   * Chuyên viên của phòng, lấy từ danh bạ thật (bảng `users`) rồi bổ sung những
   * tên đang xuất hiện trên hồ sơ.
   *
   * Bản cũ chỉ suy ra từ `assignedStaff` nên chuyên viên chưa được giao việc
   * không hề xuất hiện — đúng người mà Trưởng phòng cần thấy nhất khi phân công.
   */
  const staffNames = useMemo(() => {
    const names = new Set<string>(
      peopleInDepartment(directory.people, department, "cv").map(person => person.name),
    );
    for (const document of departmentDocuments) {
      if (document.assignedStaff) names.add(document.assignedStaff);
    }
    return [...names].sort((a, b) => a.localeCompare(b, "vi"));
  }, [departmentDocuments, directory.people, department]);

  const staffStats = staffNames.map(name => {
    const documents = departmentDocuments.filter(document => document.assignedStaff === name);
    return {
      name,
      total: documents.length,
      active: documents.filter(document => document.current_status !== "HOAN_TAT").length,
      done: documents.filter(document => document.current_status === "HOAN_TAT").length,
      overdue: documents.filter(isOverdue).length,
    };
  });

  const unassigned = departmentDocuments.filter(document => !document.assignedStaff);
  const unassignedCount = unassigned.length;
  // Hồ sơ quá hạn mà chưa giao ai không thuộc thẻ chuyên viên nào, nên tổng ô "Quá hạn"
  // trên các thẻ luôn nhỏ hơn nút hàng đợi quá hạn — mà đây đúng là loại hồ sơ trưởng
  // phòng cần thấy trước nhất: chưa ai cầm mà hạn đã trôi qua.
  const unassignedOverdue = unassigned.filter(isOverdue).length;
  const filteredDocuments = departmentDocuments.filter(document => {
    if (filterStaff === "all") return true;
    if (filterStaff === "unassigned") return !document.assignedStaff;
    return document.assignedStaff === filterStaff;
  });

  const openDocument = (document: InboundDoc) => {
    navigate(`/tp/documents/incoming/${document.id}`);
  };

  if (!department) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
          <p className="font-semibold">Tài khoản của bạn chưa được gán phòng ban.</p>
          <p className="mt-1 leading-relaxed">
            Màn hình này lọc hồ sơ theo phòng, nên chưa có gì để hiển thị. Hãy đề nghị quản trị viên
            gán phòng ban cho tài khoản trong mục Quản lý người dùng.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <motion.div
        className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        initial={{ y: -15, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
      >
        <div>
          <h1 className="text-xl font-bold text-gray-900">Phân công & Theo dõi tiến độ — {department}</h1>
          <p className="text-gray-500 text-sm mt-0.5">
            Dữ liệu trực tiếp từ luồng công văn · Phân công và duyệt kết quả tại hồ sơ chi tiết
          </p>
        </div>
        <button
          onClick={() => navigate("/tp/approve-incoming")}
          className="self-start sm:self-auto bg-blue-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 flex items-center gap-2"
        >
          <FileText className="w-4 h-4" /> Mở hàng đợi xử lý
        </button>
      </motion.div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        <motion.button
          type="button"
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className={`bg-white rounded-xl border p-4 text-left transition-all hover:shadow-md ${
            filterStaff === "unassigned" ? "border-amber-400 bg-amber-50/30" : "border-gray-200"
          }`}
          onClick={() => setFilterStaff(filterStaff === "unassigned" ? "all" : "unassigned")}
        >
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 bg-amber-100 rounded-full flex items-center justify-center text-amber-600">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-800">Chờ phân công</p>
              <p className="text-xs text-gray-400">{unassignedCount} công văn chưa có Chuyên viên</p>
            </div>
          </div>
          {unassignedOverdue > 0 && (
            <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              Trong đó {unassignedOverdue} hồ sơ đã quá hạn
            </p>
          )}
          <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
            Mở hồ sơ chi tiết để phân công đúng luồng nghiệp vụ.
          </div>
        </motion.button>

        {staffStats.map((staff, index) => (
          <motion.button
            type="button"
            key={staff.name}
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: (index + 1) * 0.08 }}
            className={`bg-white rounded-xl border p-4 text-left transition-all hover:shadow-md ${
              filterStaff === staff.name ? "border-blue-400 bg-blue-50/30" : "border-gray-200"
            }`}
            onClick={() => setFilterStaff(filterStaff === staff.name ? "all" : staff.name)}
          >
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 font-bold text-sm">
                {staff.name.charAt(0)}
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-800">{staff.name}</p>
                <p className="text-xs text-gray-400">{staff.total} công văn được giao</p>
              </div>
            </div>
            <div className="flex gap-3">
              <div className="flex-1 text-center p-2 bg-blue-50 rounded-lg">
                <p className="text-lg font-bold text-blue-600">{staff.active}</p>
                <p className="text-[10px] text-gray-500">Đang theo dõi</p>
              </div>
              <div className="flex-1 text-center p-2 bg-green-50 rounded-lg">
                <p className="text-lg font-bold text-green-600">{staff.done}</p>
                <p className="text-[10px] text-gray-500">Hoàn thành</p>
              </div>
              <div className="flex-1 text-center p-2 bg-red-50 rounded-lg">
                <p className="text-lg font-bold text-red-600">{staff.overdue}</p>
                <p className="text-[10px] text-gray-500">Quá hạn</p>
              </div>
            </div>
          </motion.button>
        ))}
      </div>

      <div className="flex items-center gap-2 mb-4 overflow-x-auto pb-1">
        <span className="text-sm font-medium text-gray-700 shrink-0">Lọc:</span>
        <button
          onClick={() => setFilterStaff("all")}
          className={`text-xs px-3 py-1.5 rounded-lg font-medium shrink-0 ${
            filterStaff === "all" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600"
          }`}
        >
          Tất cả
        </button>
        {unassignedCount > 0 && (
          <button
            onClick={() => setFilterStaff("unassigned")}
            className={`text-xs px-3 py-1.5 rounded-lg font-medium shrink-0 ${
              filterStaff === "unassigned" ? "bg-amber-600 text-white" : "bg-gray-100 text-gray-600"
            }`}
          >
            Chưa phân công
          </button>
        )}
        {staffNames.map(name => (
          <button
            key={name}
            onClick={() => setFilterStaff(name)}
            className={`text-xs px-3 py-1.5 rounded-lg font-medium shrink-0 ${
              filterStaff === name ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600"
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      <motion.div
        className="bg-white rounded-xl border border-gray-200 overflow-hidden"
        initial={{ y: 15, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.35 }}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs border-b border-gray-100">
                <th className="text-left px-5 py-3 font-medium">Số hiệu</th>
                <th className="text-left px-4 py-3 font-medium">Trích yếu</th>
                <th className="text-left px-4 py-3 font-medium">Phân công</th>
                <th className="text-left px-4 py-3 font-medium">Bước xử lý</th>
                <th className="text-left px-4 py-3 font-medium">Hạn xử lý</th>
                <th className="text-left px-4 py-3 font-medium">Trạng thái</th>
                <th className="text-left px-4 py-3 font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredDocuments.map(document => {
                const buoc = buocXuLy(document.current_status);
                const overdue = isOverdue(document);
                return (
                  <tr
                    key={document.id}
                    className={`border-t border-gray-50 hover:bg-gray-50/50 ${
                      overdue ? "bg-red-50/20" : ""
                    }`}
                  >
                    <td className="px-5 py-3 font-mono text-xs text-blue-600 font-semibold">
                      {document.refNo}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs text-gray-800 max-w-xs truncate">{document.title}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] text-gray-400">{document.from}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${priorityColor[document.priority]}`}>
                          {PRIORITY_LABELS[document.priority]}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {document.assignedStaff ? (
                        <div className="flex items-center gap-1.5">
                          <div className="w-5 h-5 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 text-[10px] font-bold">
                            {document.assignedStaff.charAt(0)}
                          </div>
                          <span className="text-gray-700">{document.assignedStaff}</span>
                        </div>
                      ) : (
                        <span className="text-amber-600 font-medium">Chưa phân công</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-20 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              buoc === TEAM_STATUSES.length ? "bg-green-500" : overdue ? "bg-red-400" : "bg-blue-500"
                            }`}
                            style={{ width: `${(buoc / TEAM_STATUSES.length) * 100}%` }}
                          />
                        </div>
                        <span className="text-xs text-gray-500 whitespace-nowrap">
                          Bước {buoc}/{TEAM_STATUSES.length}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className={`flex items-center gap-1 ${overdue ? "text-red-600 font-medium" : "text-gray-500"}`}>
                        <Calendar className="w-3 h-3" />
                        {document.deadline || "Chưa đặt"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        statusColor[document.current_status] || "bg-gray-100 text-gray-600"
                      }`}>
                        {INBOUND_STATUS_LABELS[document.current_status]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => openDocument(document)}
                        className={`text-xs px-3 py-1.5 rounded-lg font-medium flex items-center gap-1 ${
                          document.current_status === "CHO_PHAN_CONG" ||
                          document.current_status === "CHO_DUYET_KET_QUA"
                            ? "bg-blue-600 text-white hover:bg-blue-700"
                            : "border border-gray-200 text-gray-600 hover:bg-gray-50"
                        }`}
                      >
                        <Eye className="w-3 h-3" /> {actionLabel(document.current_status)}
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredDocuments.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-14 text-center">
                    <CheckCircle className="w-9 h-9 text-gray-200 mx-auto mb-2" />
                    <p className="text-sm text-gray-500">Không có công văn phù hợp bộ lọc.</p>
                    <p className="text-xs text-gray-400 mt-1">Dữ liệu được lấy trực tiếp từ luồng xử lý của {department}.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 border-t border-gray-100 bg-gray-50/60 flex items-center gap-2 text-xs text-gray-500">
          <Clock3 className="w-3.5 h-3.5" />
          Mọi thay đổi phân công, thời hạn và phê duyệt được thực hiện tại hồ sơ công văn trung tâm.
        </div>
      </motion.div>
    </div>
  );
}
