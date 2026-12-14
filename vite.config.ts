import { defineConfig } from 'vite'
import path from 'path'
import fs from 'fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

/**
 * Đưa các thư mục tài nguyên pdfjs nạp lúc chạy ra địa chỉ cố định.
 *
 * pdfjs không gói sẵn ba thứ này vào bó mã mà đi tải khi cần, qua các tham số
 * `wasmUrl`, `standardFontDataUrl`, `cMapUrl`. Thiếu thư mục nào thì HỎNG CÂM đúng
 * theo nhóm tệp cần tới nó — không lỗi, không cảnh báo cho người dùng, chỉ là chữ
 * trên trang biến mất hoặc sai:
 *
 *   wasm            giải nén ảnh CCITT G4, JBIG2, JPEG2000 -> thiếu thì công văn
 *                   quét đen trắng dựng ra TRANG TRẮNG TRƠN
 *   standard_fonts  14 phông chuẩn PDF khi tệp không nhúng phông. Đo trên data/OCR:
 *                   42 trên 112 phông ở trang đầu là loại không nhúng
 *   cmaps           bảng mã của phông CID
 *
 * KHÔNG import thẳng bằng `?url` được: pdfjs tự ghép tên tệp vào sau thư mục, còn
 * Vite thì băm tên tệp theo nội dung. Tên băm xong không còn là "jbig2.wasm" nữa
 * nên pdfjs không tìm ra. Vì vậy phải chép nguyên tên, giữ nguyên cả thư mục.
 */
const PDFJS_TAI_NGUYEN = [
  { duoi: 'pdfjs-wasm', nguon: 'wasm', loc: /\.(wasm|js)$/ },
  { duoi: 'pdfjs-fonts', nguon: 'standard_fonts', loc: /./ },
  { duoi: 'pdfjs-cmaps', nguon: 'cmaps', loc: /./ },
]

function kieuNoiDung(tep: string) {
  if (tep.endsWith('.wasm')) return 'application/wasm'
  if (tep.endsWith('.js')) return 'text/javascript'
  return 'application/octet-stream'
}

/**
 * Khi ĐÓNG GÓI PHÁT HÀNH, thay nội dung ocrDemo.ts bằng bản rỗng.
 *
 * Chế độ OCR demo trả về một công văn dựng sẵn. Lọt lên bản chạy thật là hệ thống
 * công văn của một cơ quan nhà nước lặng lẽ ghi vào sổ những nội dung bịa, nên nó
 * phải KHÔNG TỒN TẠI trong gói phát hành, chứ không phải "có mà không chạy tới".
 *
 * Vì sao dùng `transform` chứ không dùng alias: alias khớp theo CHUỖI IMPORT chứ
 * không theo đường dẫn đã phân giải, mà chuỗi ở đây là "./ocrDemo" — đặt khoá bằng
 * đường dẫn tuyệt đối thì không bao giờ trúng (đã thử, gói dựng ra vẫn còn nguyên
 * tệp ocrDemo-*.js). `transform` nhận id đã phân giải nên khớp chắc chắn.
 *
 * Ba lớp chặn, vì cái giá của một lần lọt quá lớn:
 *   1. ocrLazy.ts gài `import.meta.env.DEV` — nhánh demo là mã chết khi dựng.
 *   2. Lớp này — nội dung công văn dựng sẵn không vào gói.
 *   3. scripts/deploy-vps.sh soi gói đã dựng, thấy dấu hiệu demo thì dừng phát hành.
 */
function thayOcrDemoBangBanRong() {
  return {
    name: 'thay-ocr-demo-ban-rong',
    apply: 'build' as const,
    enforce: 'pre' as const,
    transform(_ma: string, id: string) {
      if (!/[\\/]services[\\/]ocrDemo\.ts$/.test(id)) return null
      return fs.readFileSync(path.resolve(__dirname, 'src/app/services/ocrDemo.rong.ts'), 'utf-8')
    },
  }
}

function pdfjsRuntimeAssets() {
  const goc = (nguon: string) => path.resolve(__dirname, 'node_modules/pdfjs-dist', nguon)
  return {
    name: 'pdfjs-runtime-assets',
    // Chế độ dev: phục vụ thẳng từ node_modules, khỏi phải nhân bản vào public/
    configureServer(server: { middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void } }) {
      server.middlewares.use((req, res, next) => {
        const duongDan = (req.url || '').split('?')[0]
        const muc = PDFJS_TAI_NGUYEN.find(m => duongDan.startsWith(`/${m.duoi}/`))
        if (!muc) return next()
        // basename() chặn luôn ../ nên không ra ngoài thư mục nguồn được
        const tep = path.join(goc(muc.nguon), path.basename(duongDan))
        if (!fs.existsSync(tep)) return next()
        res.setHeader('Content-Type', kieuNoiDung(tep))
        // HEAD chỉ trả đầu, không trả thân — kiemBoGiaiNenAnh() dùng đúng phương thức này
        if (req.method === 'HEAD') return res.end()
        fs.createReadStream(tep).pipe(res)
      })
    },
    // Bản đóng gói: phát ra dist/<thư mục>/ ĐÚNG TÊN GỐC, không băm
    generateBundle(this: { emitFile: (t: { type: 'asset'; fileName: string; source: Buffer }) => void }) {
      for (const muc of PDFJS_TAI_NGUYEN) {
        for (const ten of fs.readdirSync(goc(muc.nguon)).filter(t => muc.loc.test(t))) {
          this.emitFile({
            type: 'asset',
            fileName: `${muc.duoi}/${ten}`,
            source: fs.readFileSync(path.join(goc(muc.nguon), ten)),
          })
        }
      }
    },
  }
}


function figmaAssetResolver() {
  return {
    name: 'figma-asset-resolver',
    resolveId(id) {
      if (id.startsWith('figma:asset/')) {
        const filename = id.replace('figma:asset/', '')
        return path.resolve(__dirname, 'src/assets', filename)
      }
    },
  }
}

export default defineConfig(({ command }) => ({
  plugins: [
    figmaAssetResolver(),
    thayOcrDemoBangBanRong(),
    pdfjsRuntimeAssets(),
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },

  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv'],

  build: {
    // Tách các thư viện nặng ra khỏi gói chính: trình duyệt tải song song và giữ
    // được cache giữa các lần phát hành (mã nghiệp vụ đổi không làm hỏng cache vendor).
    // Riêng tesseract/pdfjs/pdf-lib chỉ tải khi người dùng thực sự quét OCR hoặc ký số.
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return
          if (id.includes('tesseract.js')) return 'ocr-tesseract'
          if (id.includes('pdfjs-dist')) return 'pdf-render'
          if (id.includes('pdf-lib') || id.includes('fontkit')) return 'pdf-build'
          if (id.includes('recharts') || id.includes('d3-')) return 'charts'
          if (id.includes('motion') || id.includes('framer')) return 'animation'
          if (id.includes('lucide-react')) return 'icons'
          if (id.includes('react-router')) return 'router'
          if (/node_modules[\\/](react|react-dom|scheduler|use-sync-external-store)[\\/]/.test(id)) return 'react'
          return 'vendor'
        },
      },
    },
    chunkSizeWarningLimit: 900,
  },
}))
