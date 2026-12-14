// Cấu hình hệ thống — đọc và ghi thẳng vào bảng `system_settings` của PostgreSQL.
//
// Danh sách tham số do máy chủ trả về, không viết cứng ở đây: mỗi tham số kèm nhãn,
// mô tả, khoảng hợp lệ và **nơi trong hệ thống thực sự đọc nó**. Nhờ vậy màn hình này
// không chứa công tắc nào không nối vào đâu — đổi giá trị là hành vi hệ thống đổi theo.

import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { Settings, Save, Bell, Shield, Database, ScanLine, Loader2, AlertCircle, Trash2, Link2 } from "lucide-react";
import { useSettings } from "../../context/SettingsContext";
import { api } from "../../services/apiClient";
import { useActivity } from "../../context/ActivityContext";
import OChon from "../shared/OChon";

const GROUP_META: Record<string, { label: string; icon: React.ReactNode }> = {
  general: { label: "Cài đặt chung", icon: <Settings className="w-4 h-4" /> },
  security: { label: "Bảo mật & nhật ký", icon: <Shield className="w-4 h-4" /> },
  ocr: { label: "Nhận dạng OCR", icon: <ScanLine className="w-4 h-4" /> },
  notify: { label: "Cảnh báo", icon: <Bell className="w-4 h-4" /> },
  storage: { label: "Lưu trữ tệp", icon: <Database className="w-4 h-4" /> },
};

type SettingValue = string | number | boolean;

export default function SystemSettings() {
  const { definitions, loading, error, save, reload } = useSettings();
  const { syncWithDatabase } = useActivity();
  const [draft, setDraft] = useState<Record<string, SettingValue>>({});
  const [activeTab, setActiveTab] = useState("general");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [pruning, setPruning] = useState(false);

  // Nạp giá trị máy chủ vào bản nháp mỗi khi danh sách tham số thay đổi
  useEffect(() => {
    setDraft(Object.fromEntries(definitions.map(item => [item.key, item.value])));
  }, [definitions]);

  const groups = useMemo(() => {
    const order = Object.keys(GROUP_META);
    const seen = [...new Set(definitions.map(item => item.group))];
    return seen.sort((left, right) => order.indexOf(left) - order.indexOf(right));
  }, [definitions]);

  useEffect(() => {
    if (groups.length > 0 && !groups.includes(activeTab)) setActiveTab(groups[0]);
  }, [groups, activeTab]);

  const activeSettings = definitions.filter(item => item.group === activeTab);
  const changedKeys = definitions.filter(item => draft[item.key] !== undefined && draft[item.key] !== item.value);

  const handleSave = async () => {
    if (changedKeys.length === 0) return;
    setSaving(true);
    setFailure("");
    try {
      const payload = Object.fromEntries(changedKeys.map(item => [item.key, draft[item.key]]));
      const changed = await save(payload);
      setMessage(`Đã lưu ${changed} thay đổi vào database`);
      // Không tự ghi nhật ký ở đây: PUT /settings đã ghi SETTINGS_UPDATE trong cùng
      // giao dịch với lệnh cập nhật, và bản của máy chủ đầy đủ hơn (có cả giá trị cũ).
      // Chỉ đồng bộ lại để quản trị viên thấy ngay hàng vừa ghi thay vì hàng thứ hai.
      await syncWithDatabase();
      setTimeout(() => setMessage(""), 3000);
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Lưu cấu hình thất bại");
    } finally {
      setSaving(false);
    }
  };

  const handlePrune = async () => {
    setPruning(true);
    setFailure("");
    try {
      const result = await api.pruneAuditLogs();
      setMessage(`Đã xóa ${result.deleted} bản ghi nhật ký cũ hơn ${result.retentionDays} ngày`);
      setTimeout(() => setMessage(""), 4000);
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Dọn nhật ký thất bại");
    } finally {
      setPruning(false);
    }
  };

  if (loading && definitions.length === 0) {
    return (
      <div className="p-6 flex items-center gap-2 text-sm text-gray-500">
        <Loader2 className="w-4 h-4 animate-spin" /> Đang đọc cấu hình từ máy chủ…
      </div>
    );
  }

  if (definitions.length === 0) {
    return (
      <div className="p-6 max-w-3xl">
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 text-sm text-amber-800">
          <div className="flex items-center gap-2 font-semibold mb-1">
            <AlertCircle className="w-4 h-4" /> Chưa đọc được cấu hình hệ thống
          </div>
          {/* Người dùng cuối không gõ lệnh docker, cũng không có quyền gõ. Bày lệnh
              ra đây chỉ khiến họ bế tắc; nói việc họ LÀM ĐƯỢC thì hơn. */}
          <p className="leading-relaxed">
            {error || "Chưa kết nối được máy chủ."} Vui lòng thử lại; nếu vẫn không được,
            báo quản trị hệ thống.
          </p>
          <button onClick={() => void reload()} className="mt-3 text-xs font-semibold text-amber-900 underline">
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <motion.div className="mb-6" initial={{ y: -15, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <h1 className="text-xl font-bold text-gray-900">Cấu hình hệ thống</h1>
        <p className="text-gray-500 text-sm mt-0.5">
          Lưu trong bảng <code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded">system_settings</code> · mỗi tham số đều được hệ thống đọc và tuân theo
        </p>
      </motion.div>

      <div className="flex flex-col lg:flex-row gap-5">
        <div className="lg:w-52 flex-shrink-0">
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            {groups.map(group => (
              <button key={group} onClick={() => setActiveTab(group)}
                className={`w-full flex items-center gap-2.5 px-4 py-3 text-sm transition-colors border-b border-gray-50 last:border-0 ${activeTab === group ? "bg-blue-600 text-white" : "text-gray-600 hover:bg-gray-50"}`}>
                {GROUP_META[group]?.icon || <Settings className="w-4 h-4" />}
                <span className="text-left">{GROUP_META[group]?.label || group}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 min-w-0">
          <motion.div key={activeTab} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}
            className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
              <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center text-blue-600">
                {GROUP_META[activeTab]?.icon || <Settings className="w-4 h-4" />}
              </div>
              <h3 className="font-semibold text-gray-800">{GROUP_META[activeTab]?.label || activeTab}</h3>
            </div>

            <div className="p-5 space-y-5">
              {activeSettings.map(item => {
                const current = draft[item.key] ?? item.value;
                const isChanged = current !== item.value;
                return (
                  <div key={item.key} className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-gray-800 flex items-center gap-2">
                        {item.label}
                        {isChanged && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold">chưa lưu</span>}
                      </div>
                      <div className="text-xs text-gray-400 mt-0.5 leading-relaxed">{item.description}</div>
                      <div className="text-[11px] text-gray-400 mt-1 flex items-start gap-1">
                        <Link2 className="w-3 h-3 mt-0.5 flex-shrink-0" />
                        <span className="font-mono break-all">{item.appliesTo}</span>
                      </div>
                    </div>

                    <div className="flex-shrink-0">
                      {item.type === "boolean" && (
                        <button onClick={() => setDraft(prev => ({ ...prev, [item.key]: !current }))}
                          aria-label={item.label}
                          className={`relative w-10 h-5 rounded-full transition-colors ${current ? "bg-blue-600" : "bg-gray-300"}`}>
                          <span className="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all"
                            style={{ left: current ? "22px" : "2px" }} />
                        </button>
                      )}
                      {item.type === "enum" && (
                        <OChon value={String(current)} aria-label={item.label}
                          onChange={event => setDraft(prev => ({ ...prev, [item.key]: event.target.value }))}
                          className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-blue-400 min-w-[160px]">
                          {item.options?.map(option => <option key={option} value={option}>{option}</option>)}
                        </OChon>
                      )}
                      {item.type === "number" && (
                        <input type="number" value={String(current)} aria-label={item.label}
                          min={item.min ?? undefined} max={item.max ?? undefined}
                          onChange={event => setDraft(prev => ({ ...prev, [item.key]: Number(event.target.value) }))}
                          className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-blue-400 w-[160px]" />
                      )}
                      {item.type === "string" && (
                        <input value={String(current)} aria-label={item.label}
                          onChange={event => setDraft(prev => ({ ...prev, [item.key]: event.target.value }))}
                          className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-blue-400 min-w-[220px]" />
                      )}
                      {item.type === "number" && (item.min !== null || item.max !== null) && (
                        <div className="text-[11px] text-gray-400 mt-1 text-right">
                          Cho phép {item.min ?? "—"} – {item.max ?? "—"}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-5 pb-5 space-y-3">
              {failure && (
                <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{failure}</div>
              )}
              {message && (
                <div className="text-xs text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2">{message}</div>
              )}
              <div className="flex flex-wrap gap-3">
                <button onClick={() => void handleSave()} disabled={saving || changedKeys.length === 0}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-400">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {changedKeys.length > 0 ? `Lưu ${changedKeys.length} thay đổi` : "Không có thay đổi"}
                </button>
                <button onClick={() => setDraft(Object.fromEntries(definitions.map(item => [item.key, item.value])))}
                  disabled={changedKeys.length === 0}
                  className="flex items-center gap-2 px-4 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-600 hover:bg-gray-50 disabled:text-gray-300">
                  Hoàn tác
                </button>
                {activeTab === "security" && (
                  <button onClick={() => void handlePrune()} disabled={pruning}
                    className="flex items-center gap-2 px-4 py-2.5 border border-red-200 text-red-600 rounded-xl text-sm hover:bg-red-50 disabled:text-red-300">
                    {pruning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                    Dọn nhật ký cũ
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
