// Dịch vụ chữ ký số thật bằng Web Crypto API (RSASSA-PKCS1-v1_5 2048 bit / SHA-256).
//
// - Cặp khóa được sinh trong trình duyệt; KHÓA BÍ MẬT là non-extractable và được
//   lưu trong IndexedDB dưới dạng CryptoKey — không thể xuất ra ngoài, mô phỏng
//   gần nhất hành vi của USB Token trên môi trường web thuần túy.
// - Chứng thư trong bản demo là chứng thư TỰ CẤP (self-issued) để trình diễn
//   cơ chế băm/ký/xác minh. Triển khai production phải thay bằng chứng thư do
//   CA công cộng (VNPT-CA, Viettel-CA...) cấp và ký PAdES trên file PDF.

export interface DemoCertificate {
  serial: string;
  subject: string;
  issuer: string;
  validFrom: string; // ISO
  validTo: string;   // ISO
  publicKeyPem: string;
  publicKeyFingerprint: string; // SHA-256 của SPKI, dạng AA:BB:...
}

export interface SigningIdentity {
  userId: string;
  certificate: DemoCertificate;
  privateKey: CryptoKey;
  publicKey: CryptoKey;
}

export interface DigitalSignatureRecord {
  algorithm: "RSASSA-PKCS1-v1_5";
  hashAlgorithm: "SHA-256";
  /** SHA-256 (hex) của payload đã ký */
  contentHashSha256: string;
  /** Chữ ký RSA, base64 */
  signatureB64: string;
  publicKeyPem: string;
  publicKeyFingerprint: string;
  certificateSerial: string;
  certificateSubject: string;
  certificateIssuer: string;
  certificateValidTo: string;
  signerName: string;
  signedAtIso: string;
  /** Phiên bản tập trường đã ký; thiếu nghĩa là chữ ký cũ theo phiên bản 1 */
  payloadVersion?: number;
  /**
   * Ảnh nét ký hiển thị (PNG data URL) mà người ký đã chọn ở bước "Nét ký hiển thị".
   *
   * KHÔNG nằm trong payload được ký: giá trị pháp lý thuộc về chữ ký RSA trên nội
   * dung văn bản, còn đây chỉ là hình thức in trên bản PDF phát hành. Có trường này
   * thì bốn thẻ phương thức chữ ký và bộ chọn phông mới thực sự đổi được thứ gì đó
   * trên văn bản — trước đây chúng không đi tới đâu cả.
   */
  displaySignatureImage?: string;
}

export type VerificationStatus = "VALID" | "INVALID" | "ERROR";

export interface VerificationOutcome {
  status: VerificationStatus;
  /** Hash tính lại từ nội dung hiện tại của văn bản */
  recomputedHashSha256?: string;
  note: string;
  verifiedAtIso: string;
}

const DB_NAME = "eoffice-crypto";
const DB_VERSION = 1;
const KEY_STORE = "signing-keys";

import { api } from "./apiClient";

const SIGN_ALGORITHM: RsaHashedKeyGenParams = {
  name: "RSASSA-PKCS1-v1_5",
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: "SHA-256",
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(KEY_STORE)) {
        request.result.createObjectStore(KEY_STORE, { keyPath: "userId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function idbGet<T>(db: IDBDatabase, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(KEY_STORE, "readonly").objectStore(KEY_STORE).get(key);
    request.onsuccess = () => resolve(request.result as T | undefined);
    request.onerror = () => reject(request.error);
  });
}

function idbGetAll<T>(db: IDBDatabase): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(KEY_STORE, "readonly").objectStore(KEY_STORE).getAll();
    request.onsuccess = () => resolve((request.result || []) as T[]);
    request.onerror = () => reject(request.error);
  });
}

function idbPut(db: IDBDatabase, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(KEY_STORE, "readwrite").objectStore(KEY_STORE).put(value);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function bufferToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

function bufferToColonHex(buffer: ArrayBuffer, bytes: number): string {
  return Array.from(new Uint8Array(buffer).slice(0, bytes))
    .map(byte => byte.toString(16).padStart(2, "0").toUpperCase())
    .join(":");
}

export async function sha256Hex(input: string | ArrayBuffer): Promise<string> {
  const data = typeof input === "string" ? new TextEncoder().encode(input) : input;
  return bufferToHex(await crypto.subtle.digest("SHA-256", data));
}

async function exportPublicKeyPem(publicKey: CryptoKey): Promise<{ pem: string; fingerprint: string; spki: ArrayBuffer }> {
  const spki = await crypto.subtle.exportKey("spki", publicKey);
  const base64 = bufferToBase64(spki);
  const lines = base64.match(/.{1,64}/g) || [base64];
  const pem = `-----BEGIN PUBLIC KEY-----\n${lines.join("\n")}\n-----END PUBLIC KEY-----`;
  const digest = await crypto.subtle.digest("SHA-256", spki);
  return { pem, fingerprint: bufferToColonHex(digest, 8), spki };
}

/**
 * Lấy (hoặc sinh mới nếu chưa có) danh tính ký của người dùng: cặp khóa RSA 2048
 * với khóa bí mật non-extractable trong IndexedDB + chứng thư demo tự cấp.
 */
export async function getOrCreateSigningIdentity(userId: string, subjectName: string): Promise<SigningIdentity> {
  const db = await openDatabase();
  try {
    const stored = await idbGet<{ userId: string; privateKey: CryptoKey; publicKey: CryptoKey; certificate: DemoCertificate }>(db, userId);
    if (stored) {
      return { userId, certificate: stored.certificate, privateKey: stored.privateKey, publicKey: stored.publicKey };
    }

    const keyPair = await crypto.subtle.generateKey(SIGN_ALGORITHM, false, ["sign", "verify"]);
    const { pem, fingerprint } = await exportPublicKeyPem(keyPair.publicKey);
    const serialBytes = crypto.getRandomValues(new Uint8Array(8));
    const validFrom = new Date();
    const validTo = new Date(validFrom);
    validTo.setFullYear(validTo.getFullYear() + 2);

    const certificate: DemoCertificate = {
      serial: bufferToColonHex(serialBytes.buffer, 8),
      subject: subjectName,
      issuer: "EPU Demo CA (chứng thư tự cấp — chỉ dùng trình diễn)",
      validFrom: validFrom.toISOString(),
      validTo: validTo.toISOString(),
      publicKeyPem: pem,
      publicKeyFingerprint: fingerprint,
    };

    await idbPut(db, { userId, privateKey: keyPair.privateKey, publicKey: keyPair.publicKey, certificate });
    return { userId, certificate, privateKey: keyPair.privateKey, publicKey: keyPair.publicKey };
  } finally {
    db.close();
  }
}

/**
 * Chứng thư có trong IndexedDB CỦA TRÌNH DUYỆT NÀY.
 *
 * Chỉ dùng để chẩn đoán tại chỗ. Sổ đăng ký của hệ thống nằm ở bảng `certificates`
 * trên máy chủ (`GET /certificates`) — màn Quản lý chứng thư số đọc từ đó, vì đọc
 * IndexedDB thì quản trị viên chỉ thấy chứng thư sinh ra trên chính máy mình.
 */
export async function listStoredCertificates(): Promise<{ userId: string; certificate: DemoCertificate }[]> {
  if (typeof indexedDB === "undefined") return [];
  try {
    const db = await openDatabase();
    try {
      const rows = await idbGetAll<{ userId: string; certificate: DemoCertificate }>(db);
      return rows.map(row => ({ userId: row.userId, certificate: row.certificate }));
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

/**
 * Tự kiểm tra khả năng ký ("challenge") — ký một nonce ngẫu nhiên rồi xác minh
 * ngay bằng khóa công khai. Chứng minh người dùng đang giữ khóa bí mật hợp lệ,
 * tương tự bước xác thực PIN của USB Token.
 */
export async function proveKeyPossession(identity: SigningIdentity): Promise<boolean> {
  const nonce = crypto.getRandomValues(new Uint8Array(32));
  const signature = await crypto.subtle.sign(SIGN_ALGORITHM.name, identity.privateKey, nonce);
  return crypto.subtle.verify(SIGN_ALGORITHM.name, identity.publicKey, signature, nonce);
}

/**
 * Payload chuẩn hóa đem ký.
 *
 * Nguyên tắc: MỌI trường xuất hiện trên bản phát hành đều phải nằm trong payload.
 * Trước đây payload thiếu nơi nhận, ngày ban hành và loại văn bản, nên có thể sửa
 * ba trường đó rồi sinh lại PDF: bản in ra mang nội dung khác mà chữ ký, hash và
 * serial vẫn y nguyên, xác minh vẫn báo hợp lệ.
 *
 * Phiên bản payload (`v`) tăng khi tập trường đổi. Chữ ký cũ ký theo v1 vẫn xác
 * minh được nhờ hàm dựng lại payload theo đúng phiên bản đã ghi trong bản ghi ký.
 */
export interface SignablePayloadFields {
  id: string;
  refNo: string;
  title: string;
  content?: string;
  summary?: string;
  draftVersion?: number;
  recipient?: string;
  type?: string;
  date?: string;
  draftingDept?: string;
}

export const SIGNING_PAYLOAD_VERSION = 2;

export function buildDocumentSigningPayload(
  document: SignablePayloadFields,
  signerName: string,
  signedAtIso: string,
  version: number = SIGNING_PAYLOAD_VERSION,
): string {
  const base = {
    v: version,
    docId: document.id,
    refNo: document.refNo,
    title: document.title,
    content: document.content ?? document.summary ?? "",
    draftVersion: document.draftVersion ?? 1,
    signer: signerName,
    signedAt: signedAtIso,
  };
  // v1: giữ nguyên tập trường cũ để xác minh lại được các chữ ký đã tạo trước đây
  if (version <= 1) return JSON.stringify(base);

  return JSON.stringify({
    ...base,
    // Các trường in trên bản phát hành — thiếu chúng là giả mạo được bản in
    recipient: document.recipient ?? "",
    type: document.type ?? "",
    // NGÀY VĂN BẢN trên dự thảo (`date`), KHÔNG phải ngày phát hành (`issueDate`).
    //
    // Văn thư cấp số và phát hành SAU khi Lãnh đạo ký, và chỉ lúc đó mới ghi
    // issueDate. Bản trước lấy `issueDate ?? date`: lúc ký chưa có issueDate nên
    // chuỗi ký chứa `date`; phát hành xong có issueDate thì máy chủ dựng lại chuỗi
    // bằng issueDate — mã băm lệch, và MỌI công văn đã phát hành đều bị báo "nội
    // dung đã thay đổi sau thời điểm ký" (List bug P2 #28). Trường ra đời sau chữ
    // ký thì không thể nằm trong nội dung đã ký. Giữ tên khoá issueDate để chữ ký
    // v2 đã có vẫn xác minh được: với chúng, lúc ký `issueDate ?? date` cũng chính
    // là `date`.
    issueDate: document.date ?? "",
    draftingDept: document.draftingDept ?? "",
    summary: document.summary ?? "",
  });
}

/**
 * Nội dung ký của QUYẾT ĐỊNH PHÊ DUYỆT kết quả công văn đến (List bug P2 #25).
 *
 * KHÓA VÀ THỨ TỰ KHÓA phải trùng từng ký tự với dungPayloadPheDuyet ở
 * services/api/src/chuKySo.js — máy chủ dựng lại chuỗi này từ hàng của mình để kiểm
 * chữ ký, lệch một dấu phẩy là chữ ký hợp lệ bị coi là giả. Bài kiểm ky-phe-duyet
 * so hai bên với nhau.
 */
export const APPROVAL_PAYLOAD_VERSION = 1;

export interface ApprovalSignableFields {
  id: string;
  refNo: string;
  title: string;
  specialistResult?: string;
  assignedStaff?: string;
}

export function buildApprovalSigningPayload(
  document: ApprovalSignableFields,
  signerName: string,
  signedAtIso: string,
  yKien: string,
  quyetDinh: "HOAN_TAT" | "DANG_XU_LY",
): string {
  return JSON.stringify({
    v: APPROVAL_PAYLOAD_VERSION,
    loai: "PHE_DUYET_CONG_VAN_DEN",
    docId: document.id,
    refNo: document.refNo,
    title: document.title,
    ketQuaXuLy: document.specialistResult ?? "",
    nguoiXuLy: document.assignedStaff ?? "",
    quyetDinh,
    yKien: yKien ?? "",
    signer: signerName,
    signedAt: signedAtIso,
  });
}

/**
 * Ký một chuỗi BYTE THÔ do máy chủ đưa xuống — nền của cả chứng thư lẫn PAdES.
 *
 * Khác `signDocumentPayload` ở chỗ không tự dựng nội dung: máy chủ đã tính sẵn phần
 * cần ký (thân chứng thư, hoặc signedAttrs của PAdES) và ta chỉ ký đúng chuỗi ấy.
 * Khoá vẫn là khoá non-extractable trong IndexedDB — nó không rời máy này, và đó là
 * điều kiện để chữ ký có giá trị chống chối bỏ.
 */
export async function kyChuoiByte(identity: SigningIdentity, b64: string): Promise<string> {
  const tho = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const chuKy = await crypto.subtle.sign(SIGN_ALGORITHM.name, identity.privateKey, tho);
  return bufferToBase64(chuKy);
}

/**
 * Lấy chứng thư X.509 THẬT của người ký, tự ghi danh ở lần đầu.
 *
 * `DemoCertificate` trong IndexedDB chỉ là MÔ TẢ (serial, tên, khoá công khai) —
 * không phải X.509, nên không lắp vào CMS của chữ ký PAdES được. Chứng thư thật do
 * máy chủ dựng thân rồi CHÍNH NGƯỜI KÝ ký lên: vừa tạo ra nó, vừa chứng minh họ
 * đang giữ khoá riêng khớp với khoá công khai ghi trong đó.
 *
 * Nhớ theo VÂN TAY KHOÁ: ghi danh lại mỗi lần ký thì cùng một khoá sinh ra hàng
 * loạt chứng thư khác nhau, và sổ chứng thư đầy bản trùng vô nghĩa.
 */
export async function layChungThuX509(identity: SigningIdentity): Promise<string> {
  const khoa = `qlcv.x509.${identity.certificate.publicKeyFingerprint}`;
  const daCo = localStorage.getItem(khoa);
  if (daCo) return daCo;
  const cb = await api.chungThuChuanBi(identity.certificate.publicKeyPem);
  const ht = await api.chungThuHoanTat(cb.phienId, await kyChuoiByte(identity, cb.canKyB64));
  localStorage.setItem(khoa, ht.chungThuDerB64);
  return ht.chungThuDerB64;
}

/**
 * Ký một công văn đi theo chuẩn PAdES và lưu bản PDF đã ký lên máy chủ.
 *
 * Ba chặng: máy chủ chuẩn bị → người ký ký → máy chủ hoàn tất. Máy chủ không hề
 * thấy khoá riêng ở chặng nào.
 */
export async function kyPadesCongVan(
  identity: SigningIdentity,
  documentAppId: string,
  lyDo?: string,
): Promise<{ fileId: string; tenTep: string }> {
  const chungThuDerB64 = await layChungThuX509(identity);
  const cb = await api.padesChuanBi(documentAppId, lyDo);
  const ht = await api.padesHoanTat(cb.phienId, await kyChuoiByte(identity, cb.duLieuCanKyB64), chungThuDerB64);
  return { fileId: ht.fileId, tenTep: ht.tenTep };
}

export async function signDocumentPayload(
  identity: SigningIdentity,
  payload: string,
  signerName: string,
  signedAtIso: string,
): Promise<DigitalSignatureRecord> {
  const payloadBytes = new TextEncoder().encode(payload);
  const signature = await crypto.subtle.sign(SIGN_ALGORITHM.name, identity.privateKey, payloadBytes);
  return {
    algorithm: "RSASSA-PKCS1-v1_5",
    hashAlgorithm: "SHA-256",
    contentHashSha256: await sha256Hex(payload),
    signatureB64: bufferToBase64(signature),
    publicKeyPem: identity.certificate.publicKeyPem,
    publicKeyFingerprint: identity.certificate.publicKeyFingerprint,
    certificateSerial: identity.certificate.serial,
    certificateSubject: identity.certificate.subject,
    certificateIssuer: identity.certificate.issuer,
    certificateValidTo: identity.certificate.validTo,
    signerName,
    signedAtIso,
    payloadVersion: SIGNING_PAYLOAD_VERSION,
  };
}

async function importPublicKeyFromPem(pem: string): Promise<CryptoKey> {
  const base64 = pem.replace(/-----(BEGIN|END) PUBLIC KEY-----/g, "").replace(/\s+/g, "");
  return crypto.subtle.importKey(
    "spki",
    base64ToBuffer(base64),
    { name: SIGN_ALGORITHM.name, hash: SIGN_ALGORITHM.hash },
    true,
    ["verify"],
  );
}

/**
 * Xác minh chữ ký: dựng lại payload từ nội dung HIỆN TẠI của văn bản và kiểm tra
 * bằng khóa công khai kèm trong bản ghi chữ ký. Văn bản bị sửa sau khi ký sẽ cho
 * kết quả INVALID — thể hiện tính toàn vẹn và chống chối bỏ (RQ2).
 */
export async function verifyDocumentSignature(
  record: DigitalSignatureRecord,
  document: SignablePayloadFields,
): Promise<VerificationOutcome> {
  const verifiedAtIso = new Date().toISOString();
  try {
    // Dựng lại đúng tập trường của phiên bản đã ký, để chữ ký cũ vẫn xác minh được
    const payload = buildDocumentSigningPayload(
      document, record.signerName, record.signedAtIso, record.payloadVersion ?? 1,
    );
    const recomputedHash = await sha256Hex(payload);
    const publicKey = await importPublicKeyFromPem(record.publicKeyPem);
    const isValid = await crypto.subtle.verify(
      SIGN_ALGORITHM.name,
      publicKey,
      base64ToBuffer(record.signatureB64),
      new TextEncoder().encode(payload),
    );
    if (isValid) {
      return {
        status: "VALID",
        recomputedHashSha256: recomputedHash,
        note: "Chữ ký hợp lệ. Nội dung văn bản khớp với thời điểm ký, khóa công khai xác thực đúng chữ ký.",
        verifiedAtIso,
      };
    }
    return {
      status: "INVALID",
      recomputedHashSha256: recomputedHash,
      note: recomputedHash === record.contentHashSha256
        ? "Chữ ký không khớp khóa công khai — chữ ký có thể bị giả mạo."
        : "Nội dung văn bản đã thay đổi sau thời điểm ký (hash không khớp).",
      verifiedAtIso,
    };
  } catch (error) {
    return {
      status: "ERROR",
      note: `Không xác minh được chữ ký: ${error instanceof Error ? error.message : String(error)}`,
      verifiedAtIso,
    };
  }
}
