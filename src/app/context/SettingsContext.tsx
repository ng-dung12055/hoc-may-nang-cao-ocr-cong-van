// Cấu hình vận hành đọc từ bảng `system_settings` trong PostgreSQL.
//
// Mọi nơi cần một tham số (ngưỡng OCR, dung lượng tệp tối đa, thời gian hết phiên...)
// đều lấy qua context này thay vì viết hằng số vào mã, để quản trị viên đổi trên giao
// diện là toàn hệ thống đổi theo — không có công tắc nào chỉ để cho đẹp.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, checkApi, getToken, type SystemSetting } from "../services/apiClient";
import { useRole } from "./RoleContext";

/** Giá trị dùng khi chưa nối được API — trùng với mặc định trong `05_settings.sql` */
const FALLBACK: Record<string, string | number | boolean> = {
  sys_name: "Hệ thống quản lý công văn",
  org_name: "Sở Thông tin và Truyền thông",
  audit_log: true,
  retention_days: 365,
  ocr_lang: "vie",
  ocr_threshold: 80,
  cert_warning_days: 30,
  max_file_size_mb: 20,
};

interface SettingsContextValue {
  /** Danh sách đầy đủ kèm nhãn, mô tả, khoảng hợp lệ — dùng cho màn Cấu hình */
  definitions: SystemSetting[];
  loading: boolean;
  error: string;
  /** Đọc một tham số theo kiểu chuỗi */
  text: (key: string) => string;
  /** Đọc một tham số theo kiểu số */
  number: (key: string) => number;
  /** Đọc một tham số theo kiểu bật/tắt */
  flag: (key: string) => boolean;
  reload: () => Promise<void>;
  save: (values: Record<string, string | number | boolean>) => Promise<number>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { readonly children: ReactNode }) {
  const { user } = useRole();
  const [definitions, setDefinitions] = useState<SystemSetting[]>([]);
  const [values, setValues] = useState<Record<string, string | number | boolean>>(FALLBACK);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    // Endpoint /settings yêu cầu xác thực, nên chỉ gọi khi đã có phiên đăng nhập
    if (!getToken() || !(await checkApi())) {
      setError("Chưa kết nối được máy chủ — đang dùng giá trị mặc định");
      return;
    }
    setLoading(true);
    try {
      const rows = await api.fetchSettings();
      setDefinitions(rows);
      setValues({ ...FALLBACK, ...Object.fromEntries(rows.map(row => [row.key, row.value])) });
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không đọc được cấu hình hệ thống");
    } finally {
      setLoading(false);
    }
  }, []);

  // Nạp lại mỗi khi phiên đăng nhập đổi: lần đầu vào trang chưa có token nên
  // phải chờ đăng nhập xong mới đọc được cấu hình.
  useEffect(() => {
    void reload();
  }, [reload, user?.id]);

  const save = useCallback(async (next: Record<string, string | number | boolean>) => {
    const result = await api.saveSettings(next);
    await reload();
    return result.changed;
  }, [reload]);

  const value = useMemo<SettingsContextValue>(() => ({
    definitions,
    loading,
    error,
    text: key => String(values[key] ?? FALLBACK[key] ?? ""),
    number: key => Number(values[key] ?? FALLBACK[key] ?? 0),
    flag: key => Boolean(values[key] ?? FALLBACK[key] ?? false),
    reload,
    save,
  }), [definitions, loading, error, values, reload, save]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) throw new Error("useSettings phải được dùng bên trong SettingsProvider");
  return context;
}
