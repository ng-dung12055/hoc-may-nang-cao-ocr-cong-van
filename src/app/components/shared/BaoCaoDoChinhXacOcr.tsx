// Báo cáo độ chính xác OCR.
//
// Phép đo đã có từ lâu trong services/ocr-service/tests/ nhưng chỉ chạy được bằng
// script — người dùng hệ thống không xem được, nên với họ thì con số ấy không tồn tại.
//
// Màn này để HAI phần TÁCH BẠCH, không gộp thành một con số:
//
//   MỐC CHUẨN — đo trên bộ dữ liệu nghiên cứu có bản gõ tay đối chiếu.
//   DÙNG THẬT — tỉ lệ văn thư phải sửa trên chính công văn đã vào hệ thống.
//
// Gộp lại là nói dối cả hai chiều: mốc chuẩn đo trên bộ dữ liệu chọn lọc nên đẹp hơn
// thực tế, còn tỉ lệ phải sửa lại tính cả những lần sửa vì lý do ngoài OCR.
import { useEffect, useState } from "react";
import { Gauge, FlaskConical, Activity } from "lucide-react";
import { api } from "../../services/apiClient";
import type { BaoCaoOcr } from "../../services/apiClient";

const phanTram = (x?: number | null, so = 2) =>
  (x === null || x === undefined ? "—" : `${(x * 100).toFixed(so)}%`);

export default function BaoCaoDoChinhXacOcr() {
  const [kq, setKq] = useState<BaoCaoOcr | null>(null);
  const [loi, setLoi] = useState("");

  useEffect(() => {
    api.fetchBaoCaoOcr().then(setKq).catch(e => setLoi(e instanceof Error ? e.message : "Không tải được báo cáo"));
  }, []);

  if (loi) return <div className="p-6"><p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{loi}</p></div>;
  if (!kq) return <div className="p-6 text-sm text-gray-500">Đang tải…</div>;

  const m = kq.moc;

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="mb-5">
        <h1 className="text-xl font-bold text-gray-900">Độ chính xác nhận dạng chữ</h1>
        <p className="mt-0.5 text-sm text-gray-500">
          Số đo trên bộ dữ liệu nghiên cứu, và số đo từ công văn thật đã vào hệ thống
        </p>
      </div>

      {/* ---------- Mốc chuẩn ---------- */}
      <div className="mb-5 rounded-2xl border border-gray-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-semibold text-gray-800">Mốc chuẩn — bộ dữ liệu nghiên cứu</h2>
        </div>
        {!m && (
          <p className="text-sm italic text-gray-500">
            Chưa có kết quả đo. Chạy <span className="font-mono">services/ocr-service/tests/do_moc.py</span> để sinh.
          </p>
        )}
        {m && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                { nhan: "CER mức dòng", gia: phanTram(m.mucDong?.cer), phu: `${m.mucDong?.soDong} dòng để riêng` },
                { nhan: "WER mức dòng", gia: phanTram(m.mucDong?.wer), phu: "sai ở mức từ" },
                { nhan: "Dòng đúng nguyên vẹn", gia: phanTram(m.mucDong?.dongDungNguyenVen, 1), phu: "không sai ký tự nào" },
              ].map(o => (
                <div key={o.nhan} className="rounded-xl bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">{o.nhan}</p>
                  <p className="mt-0.5 text-2xl font-bold text-gray-900">{o.gia}</p>
                  <p className="text-xs text-gray-500">{o.phu}</p>
                </div>
              ))}
            </div>

            {m.banQuetSach && (
              <p className="mt-3 rounded-xl bg-green-50 px-3 py-2 text-xs text-green-800">
                Trên bản quét sạch: CER mức dòng {phanTram(m.banQuetSach.cerMucDong)} ·
                mức trang {phanTram(m.banQuetSach.cerMucTrang)} ({m.banQuetSach.soTrang} trang)
              </p>
            )}

            {/* Chênh lệch giữa hai cách đo mức trang là thông tin quan trọng nhất ở
                đây: nó nói lỗi nằm ở TRÌNH TỰ ĐỌC hay ở việc đọc sai chữ. */}
            {m.mucTrang && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
                <p className="text-xs font-semibold text-amber-900">
                  Mức trang: {phanTram(m.mucTrang.cerTheoChuoi)} theo chuỗi ·
                  {" "}{phanTram(m.mucTrang.cerBoThuTu)} khi bỏ thứ tự
                </p>
                <p className="mt-1 text-xs leading-relaxed text-amber-800">{m.mucTrang.ghiChu}</p>
              </div>
            )}

            {(m.theoMucNhieu?.length ?? 0) > 0 && (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-gray-500">
                      <th className="py-1.5">Văn bản</th><th>Mức nhiễu</th><th>Số dòng</th><th className="text-right">CER</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(m.theoMucNhieu ?? []).map(v => (
                      <tr key={v.vanBan} className="border-b border-gray-100">
                        <td className="py-1.5 font-mono">{v.vanBan}</td>
                        <td>{v.nhieu}</td>
                        <td>{v.soDong}</td>
                        <td className="text-right font-semibold">{phanTram(v.cer)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <p className="mt-3 text-xs italic text-gray-500">
              Đo ngày {m.doLuc} · {m.moHinh}
              {m.moHinhNen ? ` · mô hình nền ${phanTram(m.moHinhNen.cer)}` : ""}
            </p>
            {/* Giới hạn của bộ dữ liệu phải hiện cùng con số, không nằm ở chú thích
                cuối trang: người đọc lấy con số đi báo cáo thường không kéo xuống. */}
            {m.gioiHan && (
              <p className="mt-1 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">Giới hạn: {m.gioiHan}</p>
            )}
          </>
        )}
      </div>

      {/* ---------- Dùng thật ---------- */}
      <div className="mb-5 rounded-2xl border border-gray-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2">
          <Activity className="h-4 w-4 text-blue-600" />
          <h2 className="text-sm font-semibold text-gray-800">Trên công văn thật của hệ thống</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-gray-50 p-3">
            <p className="text-xs text-gray-500">Hồ sơ văn thư đã hiệu chỉnh</p>
            <p className="mt-0.5 text-2xl font-bold text-gray-900">{kq.thucTe.soHoSoDaSua}</p>
          </div>
          <div className="rounded-xl bg-gray-50 p-3">
            <p className="text-xs text-gray-500">Tỉ lệ ký tự phải sửa</p>
            <p className="mt-0.5 text-2xl font-bold text-gray-900">{phanTram(kq.thucTe.tiLeKyTuPhaiSua)}</p>
          </div>
          <div className="rounded-xl bg-gray-50 p-3">
            <p className="text-xs text-gray-500">Tỉ lệ từ phải sửa</p>
            <p className="mt-0.5 text-2xl font-bold text-gray-900">{phanTram(kq.thucTe.tiLeTuPhaiSua)}</p>
          </div>
        </div>
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
          {kq.thucTe.ghiChu}
        </p>

        {kq.thucTe.hoSo.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-left text-gray-500">
                  <th className="py-1.5">Công văn</th><th>Ký tự</th><th>Độ tin cậy OCR</th>
                  <th className="text-right">Phải sửa</th>
                </tr>
              </thead>
              <tbody>
                {kq.thucTe.hoSo.map(h => (
                  <tr key={h.appId} className="border-b border-gray-100">
                    <td className="py-1.5 font-mono">{h.soHieu || h.appId}</td>
                    <td>{h.soKyTu}</td>
                    <td>{h.doTinCay ? `${h.doTinCay}%` : "—"}</td>
                    <td className="text-right font-semibold">{phanTram(h.tiLeSua)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ---------- Độ tin cậy máy tự báo ---------- */}
      <div className="rounded-2xl border border-gray-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2">
          <Gauge className="h-4 w-4 text-gray-500" />
          <h2 className="text-sm font-semibold text-gray-800">Độ tin cậy máy tự báo</h2>
        </div>
        <p className="text-sm text-gray-700">
          Trung bình <strong>{kq.doTinCay.trungBinh ?? "—"}%</strong> trên {kq.doTinCay.soHoSo} hồ sơ đã OCR
          {kq.doTinCay.soHoSoDuoi80 > 0
            ? <> · <strong className="text-amber-700">{kq.doTinCay.soHoSoDuoi80}</strong> hồ sơ dưới 80% — nên đối soát kỹ</>
            : " · không hồ sơ nào dưới 80%"}
        </p>
        {/* Độ tin cậy là máy TỰ CHẤM, không phải phép đo độc lập — nói rõ để không ai
            dùng nó thay cho CER. */}
        <p className="mt-2 text-xs italic text-gray-500">
          Đây là điểm mô hình tự chấm cho chính kết quả của nó, không phải phép đo độc lập.
          Một trang đọc sai đều đặn vẫn có thể được chấm điểm cao.
        </p>
      </div>
    </div>
  );
}
