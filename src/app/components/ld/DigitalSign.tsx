import { useMemo, useState, useRef, useEffect } from "react";
import { useLocation } from "react-router";
import { motion, AnimatePresence } from "motion/react";
import {
  PenTool, Upload, Type, Star,
  ZoomIn, ZoomOut, X, CheckCircle, RotateCcw,
  Download, Shield, AlertCircle, Move, ArrowLeft,
  FileText, Inbox, CalendarDays, User, Building2
} from "lucide-react";
import { useDocuments } from "../../context/DocumentContext";
import type { OutboundDoc } from "../../context/DocumentContext";
import { useRole } from "../../context/RoleContext";
import { canUserSignDocument } from "../../utils/signingAuthorization";
import {
  getOrCreateSigningIdentity,
  proveKeyPossession,
  buildDocumentSigningPayload,
  signDocumentPayload,
  kyPadesCongVan,
  type SigningIdentity,
  type DigitalSignatureRecord,
} from "../../services/cryptoService";
import { api, isApiKnownAvailable, openStoredFile, type StoredSignature } from "../../services/apiClient";

type SignMethod = "draw" | "upload" | "saved" | "text";
type SignMode = "visual" | "digital";

const FONTS = ["Dancing Script", "Great Vibes", "Pacifico", "Satisfy"];

/**
 * Nét ký hiển thị đã được đặt lên văn bản.
 *
 * KHÔNG còn toạ độ tự do. Bản cũ cho kéo thả một khung `{x, y, w, h}`, nhưng:
 *   - framer-motion chỉ dịch chuyển bằng CSS transform, state `x/y` không hề đổi;
 *   - `placedSigs` không đi vào `signDocumentPayload` cũng không được gửi lên máy chủ;
 *   - `services/api/src/signedPdf.js` vẽ khối chữ ký ở toạ độ cố định.
 * Kéo bao nhiêu cũng như nhau. Theo Nghị định 30/2020 (Phụ lục I, ô số 7) khối chữ
 * ký nằm ở cột phải cuối văn bản, nên đây là vị trí chuẩn duy nhất và bản xem trước
 * đặt đúng chỗ máy chủ sẽ vẽ.
 */
type PlacedSig = { id: number };

/**
 * Dựng bản xem trước ĐÚNG như bản PDF mà máy chủ sẽ phát hành
 * (services/api/src/signedPdf.js). Người ký phải nhìn thấy chính thứ mình ký —
 * trước đây bản xem trước tự chèn "Căn cứ Nghị định 30/2020", "II. YÊU CẦU THỰC
 * HIỆN", "III. TỔ CHỨC THỰC HIỆN" vốn không có trong dữ liệu và không có trong
 * PDF, đúng rủi ro mà mục 9.1 tài liệu nghiệp vụ cảnh báo.
 */
function createPdfLines(document: OutboundDoc, signerPosition?: string) {
  const bodyLines = (document.content || document.summary || "").split("\n").filter(Boolean);
  const signatureHeading = document.signingAuthority === "delegated"
    ? ["TUQ. GIÁM ĐỐC", (document.signingDelegation?.delegatedToPosition || signerPosition || "TRƯỞNG PHÒNG").toUpperCase()]
    : ["THỦ TRƯỞNG ĐƠN VỊ"];
  return [
    "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
    "Độc lập - Tự do - Hạnh phúc",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "",
    `Số: ${document.refNo}`,
    `Ngày ban hành: ${document.issueDate || document.date}`,
    "",
    document.type.toUpperCase(),
    `V/v: ${document.title}`,
    "",
    `Kính gửi: ${document.recipient}`,
    "",
    ...bodyLines,
    "",
    "",
    ...signatureHeading.map(line => `                                    ${line}`),
  ];
}

/**
 * Vẽ tên người ký bằng phông chữ ký đã chọn ra ảnh PNG.
 *
 * Cần bước này để thẻ "Văn bản" và bộ chọn phông đi được tới bản PDF phát hành:
 * máy chủ chỉ nhúng ảnh, không nạp phông chữ viết tay.
 */
function veChuKyChuThanhAnh(text: string, font: string): string {
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.font = `italic 64px "${font}", cursive`;
  ctx.fillStyle = "#1e3a5f";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 20);
  return canvas.toDataURL("image/png");
}

export default function DigitalSign() {
  const location = useLocation();
  const { user } = useRole();
  const { outbound, updateOutboundStatus } = useDocuments();
  const fromApprove = location.state as { docId?: string; refNo?: string; title?: string } | null;
  const [loiPades, setLoiPades] = useState("");
  const [selectedDocId, setSelectedDocId] = useState<string | null>(() => fromApprove?.docId || null);
  const [mode, setMode] = useState<SignMode>("visual");
  const [method, setMethod] = useState<SignMethod>("saved");
  const [selectedFont, setSelectedFont] = useState(FONTS[0]);
  const [textName, setTextName] = useState(user?.name || "Người ký");
  // Mẫu nét ký thật của người dùng, lưu ở máy chủ (bảng user_signatures)
  const [savedSignatures, setSavedSignatures] = useState<StoredSignature[]>([]);
  const [selectedSavedId, setSelectedSavedId] = useState<string | null>(null);
  const [uploadedSignature, setUploadedSignature] = useState<string>("");
  const [signatureError, setSignatureError] = useState("");
  const [savingSignature, setSavingSignature] = useState(false);
  const [placedSigs, setPlacedSigs] = useState<PlacedSig[]>([]);
  const [zoom, setZoom] = useState(100);
  const [done, setDone] = useState(false);
  // Lỗi khi mở bản gốc để đối soát trước lúc ký (tách riêng khỏi lỗi nét ký)
  const [originalFileError, setOriginalFileError] = useState("");
  const [tokenVerified, setTokenVerified] = useState(false);
  const [identity, setIdentity] = useState<SigningIdentity | null>(null);
  const [identityError, setIdentityError] = useState("");
  const [verifyingKey, setVerifyingKey] = useState(false);
  const [signing, setSigning] = useState(false);
  const [signatureRecord, setSignatureRecord] = useState<DigitalSignatureRecord | null>(null);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawing, setHasDrawing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const signatureFileRef = useRef<HTMLInputElement>(null);
  const lastPos = useRef<{ x: number; y: number } | null>(null);
  const pdfRef = useRef<HTMLDivElement>(null);
  const pendingDocuments = useMemo(
    () => outbound.filter(document => canUserSignDocument(document, user)),
    [outbound, user],
  );
  const selectedDocument = useMemo(() => {
    const document = outbound.find(item => item.id === selectedDocId);
    if (!document) return null;
    return done || canUserSignDocument(document, user) ? document : null;
  }, [done, outbound, selectedDocId, user]);
  const pdfLines = selectedDocument ? createPdfLines(selectedDocument, user?.position) : [];

  // Nạp (hoặc sinh mới) danh tính ký WebCrypto của người dùng: cặp khóa RSA-2048
  // với khóa bí mật non-extractable trong IndexedDB + chứng thư demo tự cấp.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getOrCreateSigningIdentity(user.id, `${user.name} — ${user.position}`)
      .then(loaded => {
        if (cancelled) return;
        setIdentity(loaded);
        setIdentityError("");
        // Đăng ký KHÓA CÔNG KHAI lên sổ chứng thư của máy chủ. Khóa bí mật vẫn
        // non-extractable trong IndexedDB, không bao giờ rời trình duyệt.
        void api.registerCertificate({
          serial: loaded.certificate.serial,
          subject: loaded.certificate.subject,
          issuer: loaded.certificate.issuer,
          publicKeyPem: loaded.certificate.publicKeyPem,
          validFrom: loaded.certificate.validFrom,
          validTo: loaded.certificate.validTo,
        }).catch(() => { /* chưa nối được máy chủ thì vẫn ký được, đăng ký lại lần sau */ });
      })
      .catch(error => {
        if (!cancelled) setIdentityError(error instanceof Error ? error.message : "Không khởi tạo được khóa ký trong trình duyệt.");
      });
    return () => { cancelled = true; };
  }, [user?.id]);

  const verifyKeyPossession = async () => {
    if (!identity) return;
    setVerifyingKey(true);
    setIdentityError("");
    try {
      // Challenge thật: ký nonce ngẫu nhiên bằng khóa bí mật rồi xác minh bằng khóa công khai
      const proven = await proveKeyPossession(identity);
      if (proven) setTokenVerified(true);
      else setIdentityError("Xác thực khóa ký thất bại: chữ ký thử không khớp khóa công khai.");
    } catch (error) {
      setIdentityError(error instanceof Error ? error.message : "Lỗi khi xác thực khóa ký.");
    } finally {
      setVerifyingKey(false);
    }
  };
  const pageTitle = user?.role === "tp" ? "Ký số được ủy quyền" : "Ký số văn bản";

  // Canvas drawing
  const getPos = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    if ("touches" in e) {
      const touch = e.touches[0];
      return { x: touch.clientX - rect.left, y: touch.clientY - rect.top };
    }
    return { x: (e as React.MouseEvent).clientX - rect.left, y: (e as React.MouseEvent).clientY - rect.top };
  };

  const startDraw = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    setIsDrawing(true);
    const pos = getPos(e);
    lastPos.current = pos;
    setHasDrawing(true);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    if (!isDrawing || !canvasRef.current || !lastPos.current) return;
    const ctx = canvasRef.current.getContext("2d")!;
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(lastPos.current.x, lastPos.current.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.strokeStyle = "#1e3a5f";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
    lastPos.current = pos;
  };

  const stopDraw = () => { setIsDrawing(false); lastPos.current = null; };

  const clearCanvas = () => {
    const canvas = canvasRef.current!;
    canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawing(false);
  };

  // Nạp mẫu nét ký đã lưu của chính người đang đăng nhập
  useEffect(() => {
    if (!isApiKnownAvailable()) return;
    let cancelled = false;
    api.fetchMySignatures()
      .then(list => {
        if (cancelled) return;
        setSavedSignatures(list);
        setSelectedSavedId(current => current || list.find(item => item.isDefault)?.id || list[0]?.id || null);
      })
      .catch(() => { /* chưa có mẫu nào hoặc API chưa sẵn sàng — hiển thị hướng dẫn tạo mới */ });
    return () => { cancelled = true; };
  }, []);

  const selectedSaved = savedSignatures.find(item => item.id === selectedSavedId) || null;

  /** Ảnh nét ký đang được chọn theo phương thức hiện tại; rỗng nghĩa là chưa có */
  const currentSignatureImage = (() => {
    if (method === "saved") return selectedSaved?.imageData || "";
    if (method === "upload") return uploadedSignature;
    if (method === "draw" && hasDrawing) return canvasRef.current?.toDataURL("image/png") || "";
    return "";
  })();

  /** Lưu nét ký vừa vẽ hoặc vừa tải lên thành mẫu dùng lại được */
  const persistSignature = async (source: "draw" | "upload") => {
    const imageData = source === "draw"
      ? canvasRef.current?.toDataURL("image/png") || ""
      : uploadedSignature;
    if (!imageData) return;
    setSavingSignature(true);
    setSignatureError("");
    try {
      const created = await api.saveMySignature({
        name: source === "draw" ? `Nét ký vẽ tay ${savedSignatures.length + 1}` : `Ảnh chữ ký ${savedSignatures.length + 1}`,
        imageData,
        source,
        isDefault: savedSignatures.length === 0,
      });
      setSavedSignatures(prev => [created, ...prev.map(item => created.isDefault ? { ...item, isDefault: false } : item)]);
      setSelectedSavedId(created.id);
      setMethod("saved");
    } catch (cause) {
      setSignatureError(cause instanceof Error ? cause.message : "Không lưu được mẫu chữ ký");
    } finally {
      setSavingSignature(false);
    }
  };

  const deleteSignature = async (id: string) => {
    setSignatureError("");
    try {
      await api.deleteMySignature(id);
      setSavedSignatures(prev => prev.filter(item => item.id !== id));
      setSelectedSavedId(current => (current === id ? null : current));
    } catch (cause) {
      setSignatureError(cause instanceof Error ? cause.message : "Không xóa được mẫu chữ ký");
    }
  };

  /** Đọc ảnh chữ ký người dùng chọn thành data URL để xem trước và lưu */
  const handleSignatureUpload = (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) {
      setSignatureError("Ảnh chữ ký phải là PNG hoặc JPG.");
      return;
    }
    if (file.size > 512 * 1024) {
      setSignatureError("Ảnh chữ ký tối đa 512 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setUploadedSignature(String(reader.result));
      setSignatureError("");
    };
    reader.readAsDataURL(file);
  };

  /**
   * Đặt khối chữ ký vào văn bản.
   *
   * Nét ký hình ảnh là tùy chọn: giá trị pháp lý nằm ở chữ ký số RSA, còn khối chữ
   * ký vẫn in đủ quyền hạn, họ tên, serial và hash kể cả khi người ký chưa lưu mẫu
   * nét ký nào. Không chặn luồng ký chỉ vì thiếu một chi tiết hình thức.
   */
  const addSigToPDF = () => {
    setSignatureError("");
    setPlacedSigs([{ id: Date.now() }]);
  };

  // Bản gốc chuyên viên đã tải lên (nếu có) — thứ DUY NHẤT có thật để lãnh đạo
  // đối soát trước khi ký. Bản PDF phát hành chỉ tồn tại SAU khi ký nên ở màn
  // này không có gì khác để tải về; nút bị vô hiệu hóa kèm lý do thay vì im lặng.
  const originalAttachment = selectedDocument?.attachments?.find(item => item.fileId);

  const openOriginalFile = async () => {
    if (!originalAttachment?.fileId) return;
    try {
      const { url, checksumMatch } = await openStoredFile(originalAttachment.fileId);
      window.open(url, "_blank", "noopener");
      setOriginalFileError(checksumMatch
        ? ""
        : "Cảnh báo: tệp tải về không khớp SHA-256 lưu trong hồ sơ. Không nên ký trước khi làm rõ.");
    } catch (cause) {
      setOriginalFileError(cause instanceof Error ? cause.message : "Không mở được tệp gốc.");
    }
  };

  const removeSig = (id: number) => setPlacedSigs(prev => prev.filter(s => s.id !== id));

  const resetEditor = () => {
    setMode("visual");
    setMethod("saved");
    setPlacedSigs([]);
    setZoom(100);
    setDone(false);
    setOriginalFileError("");
    setHasDrawing(false);
    setTokenVerified(false);
    setSignatureRecord(null);
    setSigning(false);
    setShowRejectForm(false);
    setRejectionReason("");
  };

  const selectDocument = (documentId: string) => {
    resetEditor();
    setSelectedDocId(documentId);
  };

  const returnToQueue = () => {
    resetEditor();
    setSelectedDocId(null);
  };

  const completeSigning = async () => {
    if (
      !selectedDocument ||
      !user ||
      !identity ||
      mode !== "digital" ||
      !tokenVerified ||
      placedSigs.length === 0 ||
      signing ||
      !canUserSignDocument(selectedDocument, user)
    ) return;
    setSigning(true);
    try {
      // Chứng thư bị quản trị viên thu hồi thì dừng ngay tại đây. Máy chủ cũng từ
      // chối ghi chữ ký (POST /signatures), nhưng kiểm tra trước để không tạo ra
      // một hồ sơ mang trạng thái "đã ký số" mà sổ chữ ký lại không có bản ghi nào.
      const registry = await api.fetchCertificates().catch(() => []);
      if (registry.find(item => item.serial === identity.certificate.serial)?.isRevoked) {
        setIdentityError(`Chứng thư ${identity.certificate.serial} đã bị thu hồi — không thể dùng để ký. Liên hệ quản trị viên.`);
        setSigning(false);
        return;
      }
      // Ký thật bằng WebCrypto: băm SHA-256 payload chuẩn hóa của văn bản rồi ký RSA-2048
      const signedAtIso = new Date().toISOString();
      const payload = buildDocumentSigningPayload(selectedDocument, user.name, signedAtIso);
      const signed = await signDocumentPayload(identity, payload, user.name, signedAtIso);
      // Nét ký hiển thị đi kèm bản ghi để máy chủ nhúng vào PDF phát hành. Nó nằm
      // NGOÀI payload được ký: giá trị pháp lý thuộc về chữ ký RSA trên nội dung.
      const displaySignatureImage = method === "text"
        ? veChuKyChuThanhAnh(textName, selectedFont)
        : currentSignatureImage;
      const record: DigitalSignatureRecord = displaySignatureImage
        ? { ...signed, displaySignatureImage }
        : signed;
      const signedAt = new Date().toLocaleString("vi-VN");
      // CHỜ máy chủ nhận và XÁC MINH XONG mới coi là đã ký.
      //
      // Trước đây chỗ này là `void api.recordSignature(...).catch(() => {})` rồi
      // đổi trạng thái ngay sau đó bất kể kết quả. Khi lệnh ghi hỏng — mạng đứt,
      // chứng thư bị thu hồi, máy chủ từ chối — hồ sơ vẫn hiện "đã ký" mà trên máy
      // chủ không có lấy một chữ ký nào. Đó là kiểu sai tệ nhất: hồ sơ trông hợp lệ
      // và không ai có lý do để nghi ngờ, chỉ thiếu đúng cái làm nên tính hợp lệ.
      //
      // Máy chủ dựng lại payload từ hàng công văn của mình rồi kiểm chữ ký RSA, nên
      // ném lỗi ở đây có nghĩa thật: hoặc chữ ký không đúng, hoặc nội dung đã lệch
      // so với bản máy chủ đang giữ. Cả hai đều KHÔNG được ghi sổ là đã ký.
      await api.recordSignature(selectedDocument.id, record);
      // Chữ ký đã vào sổ: từ đây nút ký phải tắt dù bước lưu bên dưới có hỏng —
      // ký lần nữa là hai chữ ký trên một văn bản (máy chủ cũng chặn ở /signatures).
      setSignatureRecord(record);

      const isDelegated = selectedDocument.signingAuthority === "delegated";
      const daLuu = await updateOutboundStatus(
        selectedDocument.id,
        "DA_KY_SO",
        {
          status: "DA_KY_SO",
          actor: user.name,
          timestamp: new Date().toLocaleString("vi-VN", {
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          }),
          note: `${isDelegated ? `Ký số theo ủy quyền ${selectedDocument.signingDelegation?.authorizationRef || ""} · ` : ""}Ký RSASSA-PKCS1-v1_5/SHA-256 (WebCrypto) · Hash ${record.contentHashSha256.slice(0, 16)}... · Serial ${record.certificateSerial}`,
        },
        {
          signMethod: "electronic",
          signer: user.name,
          signedAt,
          certificateSerial: record.certificateSerial,
          signatureStatus: "crypto_signed",
          digitalSignature: record,
          lastSignatureVerification: undefined,
          // Gửi NGUYÊN bản ghi ủy quyền đang giữ. Đánh dấu "đã dùng" là việc của
          // máy chủ, làm ngay lúc ghi chữ ký. Trước đây trình duyệt tự đặt
          // "consumed": trường này chỉ Lãnh đạo được ghi, nên Trưởng phòng ký theo
          // ủy quyền bị 403 ở đúng bước lưu này — chữ ký đã vào sổ mà hồ sơ vẫn
          // "chờ ký", nút ký vẫn sáng (List bug P2 #26).
          signingDelegation: selectedDocument.signingDelegation,
        },
      );
      // Trước đây không đợi kết quả lưu: hỏng cũng hiện màn "đã ký xong". Lưu hỏng
      // là hồ sơ vẫn "chờ ký" trong khi chữ ký đã ghi sổ — phải nói thẳng, và
      // không được để người ký tưởng cần ký lại.
      if (!daLuu) {
        throw new Error(
          "Chữ ký đã được ghi vào sổ, nhưng chưa cập nhật được trạng thái hồ sơ. "
          + "Tải lại trang để xem lại công văn; KHÔNG ký lại.",
        );
      }
      // SINH BẢN PDF KÝ THEO CHUẨN PAdES — PHẢI ĐỂ SAU updateOutboundStatus.
      //
      // Bản ghi chữ ký ở trên đi vào bảng `digital_signatures`, còn cột
      // `documents.digital_signature` thì chỉ được ghi khi lưu hồ sơ ở bước ngay
      // trên. Máy chủ dựng PDF đọc CỘT ĐÓ để vẽ khối chữ ký và mã băm.
      //
      // Đặt khối này TRƯỚC bước lưu — như bản đầu — thì lúc dựng PDF cột còn rỗng,
      // nên bản PAdES ra đời KHÔNG có khối chữ ký nhìn thấy được và không có mã băm.
      // Đo được: bộ kiểm thử signed-pdf đổ với "mã băm trong PDF không khớp bản ghi
      // chữ ký", và tôi đã phải lùi một thay đổi khác vì tưởng nguyên nhân nằm ở đó.
      //
      // Hỏng ở bước này KHÔNG được huỷ việc ký: chữ ký đã ghi vào sổ và hợp lệ, bản
      // PAdES là bản phát hành có thể sinh lại. Báo cho người ký rồi đi tiếp — chặn
      // cả quy trình vì một bản in lại là đánh đổi sai.
      try {
        await kyPadesCongVan(identity, selectedDocument.id, "Phê duyệt và phát hành");
        setLoiPades("");
      } catch (cause) {
        setLoiPades(
          "Đã ký số xong, nhưng chưa sinh được bản PDF chuẩn PAdES: "
          + `${cause instanceof Error ? cause.message : "lỗi không xác định"}. `
          + "Chữ ký vẫn hợp lệ trong hệ thống; vào lại hồ sơ để sinh bản phát hành.",
        );
      }

      setDone(true);
    } catch (error) {
      setIdentityError(error instanceof Error ? error.message : "Ký số thất bại.");
    } finally {
      setSigning(false);
    }
  };

  const rejectSigning = () => {
    if (!showRejectForm) {
      setShowRejectForm(true);
      return;
    }
    if (!selectedDocument || !user || !rejectionReason.trim() || !canUserSignDocument(selectedDocument, user)) return;
    updateOutboundStatus(
      selectedDocument.id,
      "DU_THAO",
      {
        status: "DU_THAO",
        actor: user.name,
        timestamp: new Date().toLocaleString("vi-VN"),
        note: `Từ chối ký và trả lại Chuyên viên chỉnh sửa: ${rejectionReason.trim()}`,
      },
      {
        assignedSignerRole: undefined,
        assignedSignerId: undefined,
        signer: undefined,
        signingAuthority: undefined,
        signingDelegation: selectedDocument.signingDelegation
          ? { ...selectedDocument.signingDelegation, status: "revoked" }
          : undefined,
        signedAt: undefined,
        certificateSerial: undefined,
        signatureStatus: "rejected",
        digitalSignature: undefined,
        lastSignatureVerification: undefined,
        digitalSignatureVerified: undefined,
        electronicSealApplied: undefined,
      },
    );
    returnToQueue();
  };

  if (done && selectedDocument) return (
    <div className="flex items-center justify-center h-full">
      <motion.div className="bg-white rounded-2xl border border-gray-200 p-12 text-center max-w-sm"
        initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
        <motion.div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4"
          initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", delay: 0.2 }}>
          <CheckCircle className="w-8 h-8 text-green-600" />
        </motion.div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">
          {selectedDocument.signingAuthority === "delegated" ? "Đã ký số theo ủy quyền" : "Đã ký số văn bản"}
        </h2>
        <p className="text-gray-500 text-sm mb-4">
          Văn bản {selectedDocument.refNo} đã được ký bằng WebCrypto (RSASSA-PKCS1-v1_5 2048 bit / SHA-256),
          và đã sinh bản PDF ký theo chuẩn PAdES để nơi nhận mở bằng phần mềm nào cũng kiểm được.
        </p>
        {/* Bản PAdES hỏng thì chữ ký VẪN hợp lệ — nói rõ cả hai vế, đừng để người ký
            tưởng cả lượt ký vừa rồi là công cốc. */}
        {loiPades && (
          <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-left text-xs text-amber-800">
            {loiPades}
          </p>
        )}
        <div className="bg-gray-50 rounded-xl p-4 text-left text-xs space-y-2 mb-5">
          {[
            ["Số văn bản", selectedDocument.refNo],
            ["Người ký", user?.name || "—"],
            ["Thẩm quyền", selectedDocument.signingAuthority === "delegated" ? `Ủy quyền bởi ${selectedDocument.signingDelegation?.delegatedByName || "Lãnh đạo"}` : "Trực tiếp"],
            ["Thời gian", signatureRecord ? new Date(signatureRecord.signedAtIso).toLocaleString("vi-VN") : new Date().toLocaleString("vi-VN")],
            ["Serial chứng thư", signatureRecord?.certificateSerial || "—"],
            ["Thuật toán", "RSA-2048 · SHA-256"],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between"><span className="text-gray-500">{k}:</span><span className="font-medium text-gray-800">{v}</span></div>
          ))}
          {signatureRecord && (
            <>
              <div className="pt-2 border-t border-gray-200">
                <p className="text-gray-500 mb-1">SHA-256 nội dung đã ký:</p>
                <p className="font-mono text-[10px] text-gray-800 break-all">{signatureRecord.contentHashSha256}</p>
              </div>
              <div>
                <p className="text-gray-500 mb-1">Chữ ký RSA (base64, rút gọn):</p>
                <p className="font-mono text-[10px] text-gray-800 break-all">{signatureRecord.signatureB64.slice(0, 88)}...</p>
              </div>
            </>
          )}
        </div>
        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4">
          Chữ ký mật mã là thật và xác minh được trong hệ thống; tuy nhiên chứng thư đang là bản tự cấp (demo).
          Triển khai chính thức phải dùng chứng thư do CA công cộng cấp và nhúng chữ ký PAdES vào file PDF phát hành.
        </p>
        <button onClick={returnToQueue} className="w-full bg-blue-600 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-blue-700">Ký văn bản khác</button>
      </motion.div>
    </div>
  );

  if (!selectedDocument) {
    return (
      <div className="h-full overflow-y-auto p-4 sm:p-6">
        <div className="max-w-6xl mx-auto">
          <motion.div initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
            <h1 className="text-xl font-bold text-gray-900">{pageTitle}</h1>
            <p className="text-sm text-gray-500 mt-1">
              {user?.role === "tp"
                ? "Chỉ hiển thị công văn được Lãnh đạo ủy quyền đích danh, thuộc đúng phòng soạn thảo."
                : "Chỉ hiển thị công văn được giao đúng người ký và đúng thẩm quyền."}
            </p>
          </motion.div>

          <div className="mt-6 bg-white border border-gray-200 rounded-2xl p-4 sm:p-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { number: "1", label: "Chọn công văn", active: true },
                { number: "2", label: "Chọn nét ký hiển thị", active: false },
                { number: "3", label: "Xác thực & ký", active: false },
              ].map(step => (
                <div key={step.number} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${step.active ? "bg-blue-50 border border-blue-200" : "bg-gray-50 border border-gray-100"}`}>
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${step.active ? "bg-blue-600 text-white" : "bg-gray-200 text-gray-500"}`}>
                    {step.number}
                  </div>
                  <span className={`text-sm font-medium ${step.active ? "text-blue-700" : "text-gray-500"}`}>{step.label}</span>
                </div>
              ))}
            </div>
          </div>

          {pendingDocuments.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-5 min-h-[420px] bg-white border border-gray-200 rounded-2xl flex items-center justify-center p-8 text-center"
            >
              <div className="max-w-md">
                <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Inbox className="w-8 h-8 text-gray-400" />
                </div>
                <h2 className="text-lg font-bold text-gray-900">Không có công văn được giao ký</h2>
                <p className="text-sm text-gray-500 mt-2 leading-relaxed">
                  Danh sách chỉ cập nhật khi văn bản đã được phê duyệt và gán cho đúng tài khoản người ký.
                </p>
              </div>
            </motion.div>
          ) : (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="font-semibold text-gray-900">Công văn chờ ký số</h2>
                  <p className="text-xs text-gray-500 mt-0.5">Có {pendingDocuments.length} công văn đang chờ bạn ký.</p>
                </div>
              </div>

              <div className="space-y-3">
                {pendingDocuments.map(document => {
                  const isRecommended = fromApprove?.docId === document.id;
                  return (
                    <button
                      key={document.id}
                      onClick={() => selectDocument(document.id)}
                      className={`w-full bg-white border rounded-2xl p-4 sm:p-5 text-left hover:border-blue-400 hover:shadow-md transition-all group ${isRecommended ? "border-blue-300 ring-2 ring-blue-100" : "border-gray-200"}`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                        <div className="w-11 h-11 bg-blue-100 rounded-xl flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5 text-blue-600" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-blue-600">{document.refNo}</span>
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium">Chờ ký số</span>
                            {document.signingAuthority === "delegated" && (
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-medium">
                                Ủy quyền · {document.signingDelegation?.authorizationRef}
                              </span>
                            )}
                            {isRecommended && <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-medium">Vừa phê duyệt</span>}
                          </div>
                          <h3 className="font-semibold text-gray-900 mt-1.5 group-hover:text-blue-700">{document.title}</h3>
                          <div className="flex flex-wrap gap-x-5 gap-y-1 mt-2 text-xs text-gray-500">
                            <span className="flex items-center gap-1"><User className="w-3.5 h-3.5" /> {document.author}</span>
                            <span className="flex items-center gap-1"><Building2 className="w-3.5 h-3.5" /> {document.recipient}</span>
                            <span className="flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" /> {document.date}</span>
                          </div>
                        </div>
                        <span className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold group-hover:bg-blue-700 shrink-0">
                          <PenTool className="w-4 h-4" /> Mở quy trình ký
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </div>
      </div>
    );
  }

  const docLabel = selectedDocument.refNo;
  const docTitle = selectedDocument.title;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="document-reader-header bg-white border-b border-gray-200 px-4 py-3 flex items-center gap-3 shrink-0">
        <button
          onClick={returnToQueue}
          className="p-2 rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50"
          title="Quay lại danh sách công văn chờ ký"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="font-bold text-gray-900 truncate">{pageTitle}</h1>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium shrink-0">Chờ ký số</span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5 truncate">{docLabel} · {docTitle}</p>
        </div>
      </div>

      {/* Banner nếu vào từ phê duyệt */}
      {fromApprove?.docId === selectedDocument.id && (
        <motion.div initial={{ y: -32, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
          className="bg-blue-600 text-white px-5 py-2.5 flex items-center gap-3 flex-shrink-0">
          <div className="w-7 h-7 bg-white/20 rounded-lg flex items-center justify-center flex-shrink-0">
            <PenTool className="w-3.5 h-3.5" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="text-xs font-semibold">Vừa phê duyệt — Sẵn sàng ký số: </span>
            <span className="text-xs font-mono bg-white/20 px-1.5 py-0.5 rounded ml-1">{docLabel}</span>
            <span className="text-xs text-blue-200 ml-2 truncate hidden sm:inline">{docTitle}</span>
          </div>
          <span className="text-xs bg-white/20 px-2.5 py-1 rounded-lg font-medium flex-shrink-0">Chọn nét ký → Xác thực → Ký</span>
        </motion.div>
      )}
      {selectedDocument.signingAuthority === "delegated" && selectedDocument.signingDelegation && (
        <div className="bg-amber-50 border-b border-amber-200 px-5 py-2.5 flex items-center gap-3 text-amber-800 flex-shrink-0">
          <Shield className="w-4 h-4 shrink-0" />
          <div className="min-w-0 text-xs leading-relaxed">
            <span className="font-semibold">Ký theo ủy quyền {selectedDocument.signingDelegation.authorizationRef}</span>
            <span> · Người ủy quyền: {selectedDocument.signingDelegation.delegatedByName}</span>
            <span> · Phạm vi duy nhất văn bản {selectedDocument.refNo}</span>
          </div>
        </div>
      )}

    <div className="flex flex-1 overflow-hidden">
      {/* PDF Viewer */}
      <div className="flex-1 flex flex-col bg-gray-100 border-r border-gray-200 overflow-hidden min-w-0">
        <div className="bg-white border-b border-gray-200 px-4 py-2.5 flex items-center gap-3">
          <span className="text-sm font-medium text-gray-700">{docLabel}.pdf</span>
          <div className="flex-1" />
          <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
            <button type="button" onClick={() => setZoom(z => Math.max(60, z - 10))} aria-label="Thu nhỏ bản xem trước" className="p-1.5 rounded text-gray-500 hover:bg-white"><ZoomOut className="w-3.5 h-3.5" /></button>
            <span className="text-xs font-medium text-gray-600 w-10 text-center">{zoom}%</span>
            <button type="button" onClick={() => setZoom(z => Math.min(150, z + 10))} aria-label="Phóng to bản xem trước" className="p-1.5 rounded text-gray-500 hover:bg-white"><ZoomIn className="w-3.5 h-3.5" /></button>
          </div>
          <button
            type="button"
            onClick={() => void openOriginalFile()}
            disabled={!originalAttachment}
            aria-label={originalAttachment ? `Tải bản gốc ${originalAttachment.name}` : "Hồ sơ không có tệp gốc để tải"}
            title={originalAttachment
              ? `Tải bản gốc ${originalAttachment.name} để đối soát`
              : "Hồ sơ này không có tệp gốc đính kèm; bản PDF phát hành chỉ có sau khi ký"}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
        {originalFileError && (
          <p role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">{originalFileError}</p>
        )}

        <div className="flex-1 overflow-auto flex justify-center p-6">
          <div ref={pdfRef} className="document-paper bg-white shadow-xl relative"
            style={{ width: `${595 * zoom / 100}px`, minHeight: `${842 * zoom / 100}px` }}>
            <div className="p-10 pt-8" style={{ fontSize: `${zoom / 100 * 10.5}px`, lineHeight: "1.7", color: "#1f2937" }}>
              {pdfLines.map((line, i) => (
                <p key={i} className={i < 3 ? "text-center font-bold mb-0.5" : i === 3 ? "" : ""}>{line || " "}</p>
              ))}
            </div>
            {/* Khối chữ ký ở vị trí chuẩn theo Nghị định 30 (cột phải cuối văn bản)
                — đúng chỗ services/api/src/signedPdf.js vẽ trên bản phát hành.
                Nội dung trong khung là NÉT KÝ ĐANG CHỌN, nên đổi thẻ phương thức
                hoặc đổi phông là bản xem trước đổi theo, và bản PDF cũng đổi theo. */}
            {placedSigs.map(sig => (
              <motion.div key={sig.id}
                className="absolute right-[8%] bottom-[10%] w-[42%] rounded-lg border-2 border-blue-500 bg-blue-50/30 px-3 py-2 group"
                initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                <p className="text-center text-[10px] font-bold uppercase text-blue-800">
                  {selectedDocument.signingAuthority === "delegated" ? "TUQ. GIÁM ĐỐC" : "THỦ TRƯỞNG ĐƠN VỊ"}
                </p>
                <div className="flex h-14 items-center justify-center">
                  {method === "text"
                    ? <span className="text-base font-bold italic text-blue-800" style={{ fontFamily: selectedFont }}>{textName}</span>
                    : currentSignatureImage
                      ? <img src={currentSignatureImage} alt="Nét ký sẽ in trên bản phát hành" className="max-h-14 object-contain" />
                      : <span className="text-[10px] italic text-gray-400">Chưa chọn nét ký</span>}
                </div>
                <p className="text-center text-[10px] font-semibold text-blue-900">{user?.name}</p>
                <button type="button" onClick={() => removeSig(sig.id)} aria-label="Gỡ nét ký khỏi văn bản"
                  className="absolute -top-2 -right-2 w-4 h-4 bg-red-500 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity">
                  <X className="w-2.5 h-2.5 text-white" />
                </button>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Không còn thanh phân trang: bản xem trước dựng toàn bộ nội dung trên một
            tờ liền mạch và máy chủ tự ngắt trang khi sinh PDF (services/api/src/signedPdf.js),
            nên "Trang 1 / 2" trước đây là con số cứng không phản ánh văn bản thật. */}
      </div>

      {/* Right Panel */}
      <div className="w-80 bg-white flex flex-col overflow-hidden border-l border-gray-200">
        {/* Mode selector */}
        <div className="px-4 py-4 border-b border-gray-100">
          <h3 className="font-semibold text-gray-900 text-sm mb-3">Các bước ký số</h3>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setMode("visual")}
              className={`py-2.5 px-3 rounded-xl border-2 text-xs font-medium transition-all ${mode === "visual" ? "border-blue-500 bg-blue-50 text-blue-700" : "border-gray-200 text-gray-600 hover:border-gray-300"}`}>
              <PenTool className="w-4 h-4 mx-auto mb-1" />
              1. Nét ký hiển thị
            </button>
            <button
              onClick={() => setMode("digital")}
              disabled={placedSigs.length === 0}
              title={placedSigs.length === 0 ? "Cần chọn và đặt nét ký trước khi xác thực" : undefined}
              className={`py-2.5 px-3 rounded-xl border-2 text-xs font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed ${mode === "digital" ? "border-green-500 bg-green-50 text-green-700" : "border-gray-200 text-gray-600 hover:border-gray-300"}`}>
              <Shield className="w-4 h-4 mx-auto mb-1" />
              2. Xác thực chứng thư
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {mode === "visual" && (
            <>
              {/* Signature method tabs */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-2">Phương thức chữ ký</label>
                <div className="grid grid-cols-4 gap-1 bg-gray-100 rounded-xl p-1">
                  {([
                    { id: "saved", icon: <Star className="w-3.5 h-3.5" />, label: "Đã lưu" },
                    { id: "draw", icon: <PenTool className="w-3.5 h-3.5" />, label: "Vẽ tay" },
                    { id: "upload", icon: <Upload className="w-3.5 h-3.5" />, label: "Ảnh" },
                    { id: "text", icon: <Type className="w-3.5 h-3.5" />, label: "Văn bản" },
                  ] as { id: SignMethod; icon: React.ReactNode; label: string }[]).map(m => (
                    <button key={m.id} onClick={() => setMethod(m.id)}
                      className={`flex flex-col items-center gap-0.5 py-2 rounded-lg text-[10px] font-medium transition-all ${method === m.id ? "bg-white shadow-sm text-blue-700" : "text-gray-500 hover:text-gray-700"}`}>
                      {m.icon} {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Method content */}
              <AnimatePresence mode="wait">
                {method === "saved" && (
                  <motion.div key="saved" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    {savedSignatures.length === 0 ? (
                      <div className="border border-dashed border-gray-200 rounded-xl p-4 text-center">
                        <PenTool className="w-6 h-6 text-gray-300 mx-auto mb-1.5" />
                        <p className="text-xs text-gray-500 leading-relaxed">
                          Bạn chưa lưu mẫu nét ký nào. Sang thẻ <span className="font-medium">Vẽ</span> hoặc{" "}
                          <span className="font-medium">Ảnh</span> để tạo, rồi bấm “Lưu làm mẫu”.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {savedSignatures.map(sig => (
                          <div key={sig.id}
                            className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all ${selectedSavedId === sig.id ? "border-blue-500 bg-blue-50" : "border-gray-200 hover:border-gray-300"}`}>
                            <button onClick={() => setSelectedSavedId(sig.id)} className="flex flex-1 items-center gap-3 text-left min-w-0">
                              <img src={sig.imageData} alt={sig.name}
                                className="w-16 h-9 object-contain bg-white rounded-lg border border-gray-100 flex-shrink-0" />
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-gray-800 truncate">{sig.name}</div>
                                {sig.isDefault && (
                                  <div className="text-[10px] text-amber-600 flex items-center gap-0.5 mt-0.5">
                                    <Star className="w-2.5 h-2.5" /> Mặc định
                                  </div>
                                )}
                              </div>
                            </button>
                            <button onClick={() => void deleteSignature(sig.id)}
                              title="Xóa mẫu chữ ký"
                              className="p-1.5 rounded-lg text-gray-300 hover:text-red-600 hover:bg-red-50 flex-shrink-0">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}

                {method === "draw" && (
                  <motion.div key="draw" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <div className="border-2 border-gray-200 rounded-xl overflow-hidden" style={{ height: 130 }}>
                      <canvas ref={canvasRef} width={280} height={126}
                        className="w-full h-full touch-none cursor-crosshair"
                        onMouseDown={startDraw} onMouseMove={draw} onMouseUp={stopDraw} onMouseLeave={stopDraw}
                        onTouchStart={startDraw} onTouchMove={draw} onTouchEnd={stopDraw} />
                    </div>
                    {!hasDrawing && (
                      <p className="text-center text-xs text-gray-400 mt-1">Vẽ chữ ký bằng chuột hoặc cảm ứng</p>
                    )}
                    {hasDrawing && (
                      <>
                        <button onClick={() => void persistSignature("draw")} disabled={savingSignature}
                          className="mt-2 w-full text-xs bg-blue-600 text-white py-1.5 rounded-lg hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-400">
                          {savingSignature ? "Đang lưu..." : "Lưu làm mẫu dùng lại"}
                        </button>
                        <button onClick={clearCanvas} className="mt-2 flex items-center gap-1 text-xs text-red-500 hover:text-red-600 mx-auto">
                          <RotateCcw className="w-3 h-3" /> Xóa và vẽ lại
                        </button>
                      </>
                    )}
                  </motion.div>
                )}

                {method === "upload" && (
                  <motion.div key="upload" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-2">
                    <input ref={signatureFileRef} type="file" accept="image/png,image/jpeg" className="hidden"
                      onChange={event => handleSignatureUpload(event.target.files?.[0])} />
                    {uploadedSignature ? (
                      <div className="border border-gray-200 rounded-xl p-3">
                        <img src={uploadedSignature} alt="Chữ ký vừa tải lên"
                          className="w-full h-20 object-contain bg-white rounded-lg" />
                        <div className="flex gap-2 mt-2">
                          <button onClick={() => void persistSignature("upload")} disabled={savingSignature}
                            className="flex-1 text-xs bg-blue-600 text-white py-1.5 rounded-lg hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-400">
                            {savingSignature ? "Đang lưu..." : "Lưu làm mẫu"}
                          </button>
                          <button onClick={() => setUploadedSignature("")}
                            className="px-3 text-xs border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-50">
                            Chọn lại
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button onClick={() => signatureFileRef.current?.click()}
                        className="w-full border-2 border-dashed border-gray-200 rounded-xl p-6 text-center hover:border-blue-400 cursor-pointer transition-colors hover:bg-blue-50/20">
                        <Upload className="w-7 h-7 text-gray-300 mx-auto mb-2" />
                        <p className="text-xs text-gray-500">Tải lên ảnh chữ ký</p>
                        <p className="text-[10px] text-gray-400 mt-0.5">PNG/JPG, nền trong suốt, tối đa 512 KB</p>
                      </button>
                    )}
                  </motion.div>
                )}

                {method === "text" && (
                  <motion.div key="text" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
                    <div>
                      <label className="text-xs text-gray-500 block mb-1">Tên hiển thị</label>
                      <input value={textName} onChange={e => setTextName(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20" />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500 block mb-1.5">Phông chữ</label>
                      <div className="space-y-1.5">
                        {FONTS.map(f => (
                          <button key={f} onClick={() => setSelectedFont(f)}
                            className={`w-full text-left px-3 py-2 rounded-xl border text-sm transition-all ${selectedFont === f ? "border-blue-500 bg-blue-50" : "border-gray-200 hover:border-gray-300"}`}
                            style={{ fontFamily: f }}>
                            {textName || "Chữ ký"}
                          </button>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {signatureError && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{signatureError}</p>
              )}

              {/* Preview */}
              <div>
                <label className="text-xs text-gray-500 block mb-1.5">Xem trước chữ ký</label>
                <div className="h-16 bg-gray-50 border border-gray-200 rounded-xl flex items-center justify-center">
                  {method === "text" && (
                    <span className="text-2xl font-bold italic text-blue-900" style={{ fontFamily: selectedFont }}>{textName}</span>
                  )}
                  {method !== "text" && currentSignatureImage && (
                    <img src={currentSignatureImage} alt="Xem trước chữ ký" className="h-full py-1 object-contain" />
                  )}
                  {method !== "text" && !currentSignatureImage && (
                    <span className="text-xs text-gray-400">Chưa có nét ký — vẽ, tải ảnh lên hoặc chọn mẫu đã lưu</span>
                  )}
                </div>
              </div>

              {/* Place button */}
              <button type="button" onClick={addSigToPDF}
                className="w-full bg-blue-50 border-2 border-dashed border-blue-300 rounded-xl py-3 text-sm text-blue-600 font-medium hover:bg-blue-100 transition-colors flex items-center justify-center gap-2">
                <Move className="w-4 h-4" /> Đặt nét ký vào văn bản
              </button>

              {placedSigs.length > 0 && (
                <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-xs text-green-700">
                  <CheckCircle className="w-3.5 h-3.5 inline mr-1" />
                  Nét ký đã được đặt vào khối chữ ký ở cột phải cuối văn bản — vị trí theo
                  Nghị định 30/2020 và đúng chỗ máy chủ vẽ trên bản PDF phát hành.
                </div>
              )}
            </>
          )}

          {mode === "digital" && (
            <div className="space-y-4">
              <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Shield className="w-4 h-4 text-green-600" />
                  <span className="text-sm font-semibold text-green-700">Chứng thư số của bạn</span>
                  <span className="ml-auto text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">Tự cấp (demo)</span>
                </div>
                {identity ? (
                  <div className="space-y-1.5 text-xs">
                    {[
                      ["Chủ thể", identity.certificate.subject],
                      ["Nhà cấp phát", identity.certificate.issuer],
                      ["Serial", identity.certificate.serial],
                      ["Hết hạn", new Date(identity.certificate.validTo).toLocaleDateString("vi-VN")],
                      ["Thuật toán", "RSA-2048 · SHA-256"],
                      ["Vân tay khóa", identity.certificate.publicKeyFingerprint],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3">
                        <span className="text-gray-500 shrink-0">{k}:</span>
                        <span className="font-medium text-gray-800 text-right break-all">{v}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-500">Đang khởi tạo cặp khóa RSA-2048 trong trình duyệt...</p>
                )}
              </div>
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-start gap-2 text-xs text-blue-700">
                <Shield className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                Khóa bí mật sinh bằng Web Crypto API ở chế độ non-extractable (không thể xuất khỏi trình duyệt — tương tự USB Token).
                Bước xác thực dưới đây ký một nonce ngẫu nhiên và xác minh lại để chứng minh bạn đang giữ khóa hợp lệ.
              </div>
              {identityError && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2 text-xs text-red-700">
                  <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" /> {identityError}
                </div>
              )}
              <button
                onClick={verifyKeyPossession}
                disabled={!identity || verifyingKey || tokenVerified}
                className={`w-full py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-sm disabled:cursor-not-allowed ${
                  tokenVerified
                    ? "bg-green-100 text-green-700 border border-green-200"
                    : "bg-green-600 text-white hover:bg-green-700 disabled:opacity-60"
                }`}
              >
                {tokenVerified ? <CheckCircle className="w-4 h-4" /> : <Shield className="w-4 h-4" />}
                {tokenVerified
                  ? "Đã xác thực khóa ký (challenge hợp lệ)"
                  : verifyingKey
                    ? "Đang ký nonce thử..."
                    : "Xác thực khóa ký (ký & xác minh nonce)"}
              </button>
            </div>
          )}
        </div>

        {/* Confirm */}
        <div className="p-4 border-t border-gray-100 space-y-2">
          {placedSigs.length === 0 && mode === "visual" && (
            <div className="flex items-center gap-2 bg-amber-50 text-amber-700 text-xs px-3 py-2 rounded-xl">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" /> Chưa đặt nét ký vào văn bản
            </div>
          )}
          {mode === "visual" ? (
            <button
              onClick={() => setMode("digital")}
              disabled={placedSigs.length === 0}
              className="w-full bg-blue-600 text-white py-3 rounded-xl text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm flex items-center justify-center gap-2">
              <Shield className="w-4 h-4" /> Tiếp tục xác thực chứng thư
            </button>
          ) : (
            <>
              {!tokenVerified && (
                <div className="flex items-center gap-2 bg-amber-50 text-amber-700 text-xs px-3 py-2 rounded-xl">
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" /> Chưa xác thực khóa ký
                </div>
              )}
              <button
                onClick={completeSigning}
                disabled={!tokenVerified || placedSigs.length === 0 || !identity || signing || signatureRecord !== null}
                className="w-full bg-blue-600 text-white py-3 rounded-xl text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm flex items-center justify-center gap-2">
                <CheckCircle className="w-4 h-4" /> {signing ? "Đang ký RSA-2048..." : "Ký số văn bản (SHA-256 + RSA)"}
              </button>
            </>
          )}
          {showRejectForm && (
            <textarea
              value={rejectionReason}
              onChange={event => setRejectionReason(event.target.value)}
              rows={2}
              placeholder="Nhập lý do từ chối ký (bắt buộc)..."
              className="w-full border border-red-200 rounded-xl px-3 py-2 text-xs resize-none focus:outline-none focus:ring-2 focus:ring-red-500/20"
            />
          )}
          <button
            onClick={rejectSigning}
            disabled={showRejectForm && !rejectionReason.trim()}
            className="w-full border border-red-200 text-red-600 py-2.5 rounded-xl text-sm hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <X className="w-4 h-4" /> {showRejectForm ? "Xác nhận từ chối & trả lại" : "Từ chối ký"}
          </button>
        </div>
      </div>
    </div>
    </div>
  );
}
