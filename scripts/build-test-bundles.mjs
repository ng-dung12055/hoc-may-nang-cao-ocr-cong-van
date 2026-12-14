// Đóng gói các module TypeScript thuần logic sang JavaScript để unit test chạy
// trực tiếp trên MÃ NGUỒN THẬT (không sao chép lại logic vào file test).
import { build } from "esbuild";
import { mkdir } from "node:fs/promises";

const OUT_DIR = "tests/.build";

const MODULES = [
  { in: "src/app/services/ocrFieldExtractor.ts", out: `${OUT_DIR}/ocrFieldExtractor.mjs` },
  { in: "src/app/utils/workflowEvents.ts", out: `${OUT_DIR}/workflowEvents.mjs` },
  { in: "src/app/utils/signingAuthorization.ts", out: `${OUT_DIR}/signingAuthorization.mjs` },
  { in: "src/app/utils/textSummary.ts", out: `${OUT_DIR}/textSummary.mjs` },
  { in: "src/app/utils/congVanLayout.ts", out: `${OUT_DIR}/congVanLayout.mjs` },
  { in: "src/app/utils/thuatNguTheThuc.ts", out: `${OUT_DIR}/thuatNguTheThuc.mjs` },
  { in: "src/app/utils/gopBoCuc.ts", out: `${OUT_DIR}/gopBoCuc.mjs` },
  { in: "src/app/services/lopChuPdf.ts", out: `${OUT_DIR}/lopChuPdf.mjs` },
  { in: "src/app/services/phanLoaiVanBan.ts", out: `${OUT_DIR}/phanLoaiVanBan.mjs` },
  { in: "src/app/services/vungTruongOcr.ts", out: `${OUT_DIR}/vungTruongOcr.mjs` },
  { in: "src/app/services/vanBanWord.ts", out: `${OUT_DIR}/vanBanWord.mjs` },
  { in: "src/app/services/cryptoService.ts", out: `${OUT_DIR}/cryptoService.mjs` },
  { in: "src/app/utils/hanXuLy.ts", out: `${OUT_DIR}/hanXuLy.mjs` },
  { in: "src/app/utils/rbac.ts", out: `${OUT_DIR}/rbac.mjs` },
  { in: "src/app/services/apiClient.ts", out: `${OUT_DIR}/apiClient.mjs` },
  { in: "src/app/utils/ngayViet.ts", out: `${OUT_DIR}/ngayViet.mjs` },
  { in: "src/app/utils/gioiHanDuLieuGui.ts", out: `${OUT_DIR}/gioiHanDuLieuGui.mjs` },
  // Đo trích xuất trường trên tập kiểm tra độc lập (scripts/danh-gia-truong.mjs) phải
  // chạy ĐÚNG hàm ghép kết quả mà serverOcrService.ts gọi, không phải bản chép lại.
  { in: "src/app/services/gopKetQuaOcr.ts", out: `${OUT_DIR}/gopKetQuaOcr.mjs` },
  // Soát chính tả OCR — scripts/danh-gia-chinh-ta.mjs cũng đo trên đúng các module này
  { in: "src/app/services/amTietTiengViet.ts", out: `${OUT_DIR}/amTietTiengViet.mjs` },
  { in: "src/app/services/moHinhChinhTa.ts", out: `${OUT_DIR}/moHinhChinhTa.mjs` },
  { in: "src/app/services/kiemTraChinhTa.ts", out: `${OUT_DIR}/kiemTraChinhTa.mjs` },
  { in: "src/app/utils/vetSuaChu.ts", out: `${OUT_DIR}/vetSuaChu.mjs` },
];

await mkdir(OUT_DIR, { recursive: true });
for (const item of MODULES) {
  await build({
    entryPoints: [item.in],
    outfile: item.out,
    bundle: true,
    format: "esm",
    platform: "neutral",
    logLevel: "warning",
  });
}
console.log(`Đã đóng gói ${MODULES.length} module vào ${OUT_DIR}/`);
