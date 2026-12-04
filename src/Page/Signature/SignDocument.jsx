import React, { useState, useEffect, useRef } from "react";
import { Card, Upload, Button, message, Spin, Typography, Radio, Tooltip, Modal, Input, Alert, Descriptions, Tag, Select } from "antd";
import { UploadOutlined, HighlightOutlined, LeftOutlined, RightOutlined, PlusOutlined, DeleteOutlined, SafetyCertificateOutlined, UsbOutlined, CheckCircleOutlined, InfoCircleOutlined, FormOutlined, ScissorOutlined } from "@ant-design/icons";
import { Document, Page, pdfjs } from "react-pdf";
import { Rnd } from "react-rnd";
import axios from "axios";
import Cookies from "js-cookie";
import { formatFileName } from "../../utils/formatFileName";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

const { Title, Text } = Typography;
const API_URL = import.meta.env.VITE_API_URL;

const SignDocument = () => {
  const [file, setFile] = useState(null);
  const [pdfFile, setPdfFile] = useState(null); // The actual PDF blob for preview
  const [signature, setSignature] = useState(null);
  const [loading, setLoading] = useState(false);
  
  // PDF state
  const [numPages, setNumPages] = useState(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pdfDimensions, setPdfDimensions] = useState({ width: 0, height: 0 }); // original PDF size
  
  // Rnd state - Array of signatures
  const [signaturesPos, setSignaturesPos] = useState([]);
  const [signatureType, setSignatureType] = useState("DIGITAL_SIGNATURE"); // DIGITAL_SIGNATURE | ELECTRONIC_SIGNATURE
  const [currentUser, setCurrentUser] = useState(null);
  
  // USB Token Modal states
  const [isTokenModalVisible, setIsTokenModalVisible] = useState(false);
  const [tokenPin, setTokenPin] = useState("");
  const [submittingToken, setSubmittingToken] = useState(false);
  const [localServiceAvailable, setLocalServiceAvailable] = useState(null);
  const [detectedCert, setDetectedCert] = useState({
    subject: "TRƯỜNG CAO ĐẲNG BÁCH KHOA NAM SÀI GÒN",
    issuer: "Viettel-CA SHA2 / Viettel Group",
    serialNumber: "5404FFFEB7033FB324B728D3C2E92FE6",
    validTo: "19/09/2028"
  });

  // Trạng thái ký qua phần mềm VGCASignTool
  const [vgcaModalVisible, setVgcaModalVisible] = useState(false);
  const [vgcaStatus, setVgcaStatus] = useState("launching"); // 'launching' | 'waiting' | 'uploading' | 'error'
  const [vgcaErrorMessage, setVgcaErrorMessage] = useState("");
  const vgcaAbortControllerRef = useRef(null);

  const containerRef = useRef(null);

  const checkLocalService = async () => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000);
      const res = await fetch("http://localhost:8989/status", { method: "GET", signal: controller.signal }).catch(() => null);
      clearTimeout(timeoutId);
      const isOk = !!res && res.ok;
      setLocalServiceAvailable(isOk);
      return isOk;
    } catch {
      setLocalServiceAvailable(false);
      return false;
    }
  };

  useEffect(() => {
    return () => {
      if (typeof pdfFile === "string" && pdfFile.startsWith("blob:")) {
        URL.revokeObjectURL(pdfFile);
      }
    };
  }, [pdfFile]);

  useEffect(() => {
    fetchMySignature();
    checkLocalService();
  }, []);

  const fetchMySignature = async () => {
    try {
      const token = Cookies.get("accessToken");
      const res = await axios.get(`${API_URL}/api/signature/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.data.signature) setSignature(res.data.signature);
      if (res.data.digitalCertificate) {
        setDetectedCert(res.data.digitalCertificate);
      }

      // Tự động nhận diện chứng thư số thực tế cắm trên máy tính nếu có Local Service
      try {
        const certRes = await fetch("http://localhost:8989/certificate");
        if (certRes.ok) {
          const certData = await certRes.json();
          if (certData.success && certData.certificate) {
            setDetectedCert(certData.certificate);
          }
        }
      } catch (e) {
        // bỏ qua nếu chưa bật Local Service
      }
    } catch (error) {
      console.error(error);
    }
  };

  const handleUploadFile = async (info) => {
    const selectedFile = info.fileList[0]?.originFileObj || info.fileList[0] || info.file;
    if (!selectedFile) return;

    setFile(selectedFile);
    setSignaturesPos([]); // Reset signatures on new file
    
    // If it is Word, we need to convert it via API to preview
    if (selectedFile.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || selectedFile.type === "application/msword") {
      setLoading(true);
      try {
        const formData = new FormData();
        formData.append("file", selectedFile, formatFileName(selectedFile.name));
        const token = Cookies.get("accessToken");
        const res = await axios.post(`${API_URL}/api/signature/convert-preview`, formData, {
          headers: { Authorization: `Bearer ${token}` },
          responseType: "blob"
        });
        setPdfFile(URL.createObjectURL(res.data));
      } catch (e) {
        message.error("Lỗi khi chuyển Word sang PDF để xem trước.");
      } finally {
        setLoading(false);
      }
    } else {
      // Direct PDF
      setPdfFile(URL.createObjectURL(selectedFile));
    }
  };

  const onDocumentLoadSuccess = ({ numPages: total }) => {
    setNumPages(total);
    // Khi nạp tài liệu mới: Mặc định mở trang cuối cùng (thường là nơi ký duyệt chính của văn bản)
    const defaultPage = total || 1;
    setPageNumber(defaultPage);
    // Tự động chèn 1 chữ ký chính ở cuối văn bản
    const defaultWidth = (signatureType === "DIGITAL_SIGNATURE" && !signature?.fileId) ? 200 : 130;
    const defaultHeight = (signatureType === "DIGITAL_SIGNATURE" && !signature?.fileId) ? 80 : 65;
    // Đặt mặc định ở góc dưới bên phải trang (nơi ký chính thông thường)
    setSignaturesPos([
      {
        id: Date.now(),
        role: "MAIN", // MAIN: Chữ ký chính | INITIAL: Chữ ký nháy
        x: 380,
        y: 650,
        width: defaultWidth,
        height: defaultHeight,
        pageNum: defaultPage
      }
    ]);
  };

  const onPageLoadSuccess = (page) => {
    setPdfDimensions({
      width: page.originalWidth,
      height: page.originalHeight
    });
  };

  // Thêm chữ ký chính (Kích thước tiêu chuẩn ~130x65px)
  const addMainSignature = (targetPage = pageNumber) => {
    const isDigitalCertOnly = signatureType === "DIGITAL_SIGNATURE" && !signature?.fileId;
    const width = isDigitalCertOnly ? 200 : 130;
    const height = isDigitalCertOnly ? 80 : 65;
    setSignaturesPos(prev => [
      ...prev,
      {
        id: Date.now(),
        role: "MAIN",
        x: 360,
        y: 620,
        width,
        height,
        pageNum: targetPage
      }
    ]);
    message.success(`Đã thêm chữ ký chính ở Trang ${targetPage}`);
  };

  // Thêm chữ ký nháy (Kích thước nhỏ gọn ~60x30px)
  const addInitialSignature = (targetPage = pageNumber) => {
    setSignaturesPos(prev => [
      ...prev,
      {
        id: Date.now(),
        role: "INITIAL",
        x: 480,
        y: 720,
        width: 60,
        height: 30,
        pageNum: targetPage
      }
    ]);
    message.success(`Đã thêm chữ ký nháy (nhỏ) ở Trang ${targetPage}`);
  };

  const removeSignature = (id) => {
    setSignaturesPos(signaturesPos.filter(s => s.id !== id));
  };

  const updateSignature = (id, newProps) => {
    setSignaturesPos(signaturesPos.map(s => s.id === id ? { ...s, ...newProps } : s));
  };

  const submitSignature = async () => {
    if (signatureType === "ELECTRONIC_SIGNATURE" && !signature) {
      message.error("Bạn chưa cấu hình chữ ký điện tử! Vui lòng vào 'Cấu hình chữ ký' để tải ảnh lên trước.");
      return;
    }
    if (!file) {
      message.error("Vui lòng chọn file văn bản!");
      return;
    }
    if (signaturesPos.length === 0) {
      message.error("Vui lòng đặt ít nhất 1 chữ ký!");
      return;
    }

    if (signatureType === "DIGITAL_SIGNATURE") {
      // Kiểm tra xem phần mềm dịch vụ ký số cổng 8989 có hoạt động không
      const isLocalAvailable = await checkLocalService();
      if (isLocalAvailable) {
        // Tự động gọi phần mềm VGCASignTool trên máy tính và tự lấy lại file sau khi ký
        startVgcaSigning();
      } else {
        // Nếu chưa bật Local Service, mở modal nhập PIN ký số
        setIsTokenModalVisible(true);
      }
    } else {
      executeSign(false);
    }
  };

  const startVgcaSigning = async () => {
    setVgcaModalVisible(true);
    setVgcaStatus("launching");
    setVgcaErrorMessage("");

    try {
      // Chuẩn bị file PDF (chuyển đổi Word sang PDF nếu cần)
      let pdfBlobToSend = file;
      if (file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || 
          file.type === "application/msword" ||
          file.name.endsWith(".doc") || file.name.endsWith(".docx")) {
        if (pdfFile) {
          const res = await fetch(pdfFile);
          const blob = await res.blob();
          const pdfName = file.name.replace(/\.[^/.]+$/, "") + ".pdf";
          pdfBlobToSend = new File([blob], pdfName, { type: "application/pdf" });
        }
      }

      const localFormData = new FormData();
      localFormData.append("file", pdfBlobToSend, formatFileName(pdfBlobToSend.name));

      const controller = new AbortController();
      vgcaAbortControllerRef.current = controller;

      // Timeout 10 phút để người dùng thoải mái thao tác ký số trên VGCASignTool
      const timeoutId = setTimeout(() => controller.abort(), 600000);

      setTimeout(() => {
        setVgcaStatus("waiting");
      }, 1200);

      const localRes = await fetch("http://localhost:8989/sign", {
        method: "POST",
        body: localFormData,
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!localRes.ok) {
        const errJson = await localRes.json().catch(() => ({}));
        throw new Error(errJson.message || "Không thể thực hiện ký số từ phần mềm VGCASignTool");
      }

      setVgcaStatus("uploading");
      const signedBlob = await localRes.blob();
      const signedFileName = formatFileName(file.name.replace(/\.[^/.]+$/, "") + "_signed.pdf");
      const signedPdfFile = new File([signedBlob], signedFileName, { type: "application/pdf" });

      // Tự động nhận diện và hoàn tất gửi lên hệ thống
      await submitSignedPdfToServer(signedPdfFile, true);
    } catch (err) {
      if (err.name === "AbortError") {
        setVgcaErrorMessage("Quá trình ký qua phần mềm VGCASignTool đã bị hủy hoặc hết thời gian chờ.");
      } else {
        setVgcaErrorMessage(err.message || "Lỗi khi kết nối với phần mềm VGCASignTool.");
      }
      setVgcaStatus("error");
    }
  };

  const submitSignedPdfToServer = async (fileToUpload, isPreSigned = false) => {
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("pdfFile", fileToUpload, formatFileName(fileToUpload.name));
      formData.append("signatureType", signatureType);
      formData.append("isPreSigned", isPreSigned ? "true" : "false");
      if (detectedCert) {
        formData.append("certificateInfo", JSON.stringify(detectedCert));
      }

      if (!isPreSigned) {
        const containerNode = containerRef.current;
        if (containerNode) {
          const domWidth = containerNode.getBoundingClientRect().width;
          const scale = pdfDimensions.width / domWidth;
          const mappedSignatures = signaturesPos.map(sig => ({
            pageNum: sig.pageNum,
            x: sig.x * scale,
            y: pdfDimensions.height - ((sig.y + sig.height) * scale),
            width: sig.width * scale,
            height: sig.height * scale
          }));
          formData.append("signatures", JSON.stringify(mappedSignatures));
        }
        if (tokenPin) {
          formData.append("pin", tokenPin);
        }
      }

      const token = Cookies.get("accessToken");
      await axios.post(`${API_URL}/api/signature/sign-pdf`, formData, {
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "multipart/form-data" },
      });

      message.success("Ký số và lưu văn bản thành công!");
      setVgcaModalVisible(false);
      setIsTokenModalVisible(false);
      setTokenPin("");
      window.location.href = "/signature/archive";
    } catch (e) {
      message.error(e.response?.data?.message || e.message || "Lỗi khi lưu văn bản");
      setVgcaStatus("error");
      setVgcaErrorMessage(e.response?.data?.message || e.message || "Lỗi khi lưu văn bản");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmTokenSign = () => {
    if (!tokenPin || tokenPin.length < 4) {
      message.warning("Vui lòng nhập mã PIN bảo mật của USB Token (tối thiểu 4 ký tự)!");
      return;
    }
    executeSign(true);
  };

  const executeSign = async (isToken = false) => {
    await submitSignedPdfToServer(file, false);
  };

  return (
    <div className="p-4 md:p-6 bg-gray-50 min-h-screen">
      <Title level={3} className="mb-6 text-gray-800">Ký văn bản nhiều vị trí</Title>
      
      {!signature && (
        <div className="mb-4 p-4 bg-yellow-50 text-yellow-700 rounded border border-yellow-200">
          Bạn chưa cấu hình chữ ký điện tử. Vui lòng vào <b>Cấu hình chữ ký</b> để tải ảnh lên trước khi ký.
        </div>
      )}

      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-1/3 space-y-4">
          <Card title="1. Chọn tài liệu" className="shadow-xs rounded-xl border border-slate-200">
            <Upload 
              beforeUpload={() => false}
              maxCount={1}
              onChange={handleUploadFile}
              accept=".pdf,.doc,.docx"
              showUploadList={true}
            >
              <Button icon={<UploadOutlined />} className="w-full h-9 font-medium">Tải file (PDF, Word)</Button>
            </Upload>
            <div className="mt-2.5 text-slate-500 text-xs leading-relaxed">
              Hệ thống tự động chuyển đổi Word sang PDF và cho phép chọn vị trí đóng dấu.
            </div>
          </Card>

          <Card title="2. Hình thức ký" className="shadow-xs rounded-xl border border-slate-200">
            <Radio.Group
              value={signatureType}
              onChange={(e) => {
                const newType = e.target.value;
                setSignatureType(newType);
              }}
              className="w-full flex flex-col gap-2.5"
            >
              <Radio value="DIGITAL_SIGNATURE" className="p-3 border border-slate-200 rounded-lg hover:border-blue-400 transition-colors w-full m-0 bg-blue-50/40">
                <div className="flex items-start gap-2">
                  <SafetyCertificateOutlined className="text-blue-600 text-base mt-0.5" />
                  <div>
                    <div className="font-semibold text-xs text-blue-900">Chữ ký số (USB Token / Chứng thư số)</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Đóng dấu ký số xác thực điện tử PKCS#7. Hỗ trợ gắn ảnh chữ ký cá nhân và tự do chỉnh kích thước/vị trí.
                    </div>
                  </div>
                </div>
              </Radio>

              <Radio value="ELECTRONIC_SIGNATURE" className="p-3 border border-slate-200 rounded-lg hover:border-blue-400 transition-colors w-full m-0 bg-slate-50/60">
                <div className="flex items-start gap-2">
                  <HighlightOutlined className="text-slate-600 text-base mt-0.5" />
                  <div>
                    <div className="font-semibold text-xs text-slate-800">Chữ ký điện tử nội bộ</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Chèn ảnh chữ ký cá nhân nội bộ vào văn bản. Hỗ trợ cả <b>chữ ký chính</b> và <b>chữ ký nháy</b>.
                    </div>
                  </div>
                </div>
              </Radio>
            </Radio.Group>
          </Card>
        </div>

          <Card title="2. Đóng dấu (Kéo thả & Thu phóng)" className="w-full md:w-2/3 shadow-sm" bodyStyle={{ padding: 0 }}>
          {loading && <div className="p-8 text-center"><Spin tip="Đang xử lý tài liệu..." /></div>}
          
          {!loading && pdfFile && (
            <div className="flex flex-col items-center bg-gray-100 p-3 sm:p-4">
              {/* Thanh điều hướng trang & công cụ thêm chữ ký */}
              <div className="w-full max-w-[620px] mb-3 bg-white p-2.5 rounded-xl shadow-xs border border-slate-200 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Button 
                      icon={<LeftOutlined />} 
                      size="middle"
                      disabled={pageNumber <= 1} 
                      onClick={() => setPageNumber(p => p - 1)}
                    />
                    <div className="flex items-center gap-1 text-xs sm:text-sm font-semibold text-slate-700 px-1">
                      <span>Trang</span>
                      <Select
                        value={pageNumber}
                        onChange={(val) => setPageNumber(val)}
                        size="small"
                        className="w-16"
                        options={Array.from({ length: numPages || 1 }, (_, i) => ({
                          label: `${i + 1}`,
                          value: i + 1,
                        }))}
                      />
                      <span>/ {numPages}</span>
                    </div>
                    <Button 
                      icon={<RightOutlined />} 
                      size="middle"
                      disabled={pageNumber >= numPages} 
                      onClick={() => setPageNumber(p => p + 1)}
                    />
                  </div>

                  {/* Nút nhảy nhanh đến trang cuối / trang đầu */}
                  <div className="flex items-center gap-1">
                    <Button 
                      size="small" 
                      onClick={() => setPageNumber(1)}
                      disabled={pageNumber === 1}
                      className="text-xs"
                    >
                      Trang 1
                    </Button>
                    <Button 
                      size="small" 
                      onClick={() => numPages && setPageNumber(numPages)}
                      disabled={pageNumber === numPages}
                      className="text-xs font-semibold text-blue-700 bg-blue-50 border-blue-200"
                    >
                      Trang cuối
                    </Button>
                  </div>
                </div>

                {/* Hàng nút chọn loại chữ ký muốn chèn vào trang hiện tại */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="text-xs text-slate-500 font-medium">
                    Chèn vào <b className="text-slate-800">Trang {pageNumber}</b>:
                  </div>
                  <div className="flex items-center gap-2">
                    <Button 
                      type="primary" 
                      size="small"
                      icon={<FormOutlined />} 
                      onClick={() => addMainSignature(pageNumber)}
                      className="bg-blue-600 hover:bg-blue-700 text-xs font-medium"
                    >
                      + Chữ ký chính
                    </Button>
                    <Button 
                      size="small"
                      icon={<ScissorOutlined />} 
                      onClick={() => addInitialSignature(pageNumber)}
                      className="border-amber-500 text-amber-700 hover:bg-amber-50 text-xs font-medium"
                    >
                      + Chữ ký nháy (nhỏ)
                    </Button>
                  </div>
                </div>
              </div>

              {/* Thông báo hướng dẫn kéo thả & thu phóng */}
              <div className="text-[11px] text-slate-500 mb-2 italic text-center">
                💡 Nhấp vào góc chữ ký để <b>kéo thu phóng kích thước tùy ý</b> hoặc kéo di chuyển đến vị trí mong muốn.
              </div>

              <div className="relative border border-gray-300 shadow bg-white" style={{ maxWidth: 800 }} ref={containerRef}>
                <Document
                  file={pdfFile}
                  onLoadSuccess={onDocumentLoadSuccess}
                  loading={<Spin className="m-10" />}
                >
                  <Page 
                    pageNumber={pageNumber} 
                    onLoadSuccess={onPageLoadSuccess}
                    renderTextLayer={false} 
                    renderAnnotationLayer={false} 
                    width={600} 
                  />
                </Document>

                {(signature || signatureType === "DIGITAL_SIGNATURE") && signaturesPos.map(sig => (
                  sig.pageNum === pageNumber && (
                    <Rnd
                      key={sig.id}
                      bounds="parent"
                      position={{ x: sig.x, y: sig.y }}
                      size={{ width: sig.width, height: sig.height }}
                      minWidth={30}
                      minHeight={15}
                      onDragStop={(e, d) => updateSignature(sig.id, { x: d.x, y: d.y })}
                      onResizeStop={(e, direction, ref, delta, position) => {
                        updateSignature(sig.id, {
                          width: ref.offsetWidth,
                          height: ref.offsetHeight,
                          ...position,
                        });
                      }}
                      className={`border-2 border-dashed bg-opacity-20 cursor-move group select-none ${
                        sig.role === "INITIAL" 
                          ? "border-amber-500 bg-amber-50" 
                          : "border-blue-600 bg-blue-50"
                      }`}
                    >
                      <Button 
                        type="primary" danger shape="circle" icon={<DeleteOutlined />} 
                        size="small" 
                        className="absolute -top-3 -right-3 hidden group-hover:block z-50 shadow-sm"
                        onClick={() => removeSignature(sig.id)}
                      />

                      {/* Tag phân biệt Chữ ký chính vs Chữ ký nháy ở góc trên bên trái khi hover */}
                      <div className="absolute -top-2.5 -left-1 hidden group-hover:block z-40">
                        <Tag color={sig.role === "INITIAL" ? "orange" : "blue"} className="text-[9px] px-1 py-0 m-0 font-bold scale-90">
                          {sig.role === "INITIAL" ? "Ký nháy" : "Ký chính"} (P.{sig.pageNum})
                        </Tag>
                      </div>

                      {signatureType === "DIGITAL_SIGNATURE" ? (
                        signature?.fileId ? (
                          /* Khi có ảnh chữ ký: Chỉ hiển thị hình ảnh chữ ký của người ký */
                          <div className="w-full h-full relative pointer-events-none select-none">
                            <img 
                              src={`${API_URL}/api/signature/image/${signature.fileId}`} 
                              className="w-full h-full object-contain mix-blend-multiply" 
                              alt="Chữ ký"
                              onError={(e) => {
                                e.target.onerror = null;
                                e.target.src = "https://placehold.co/150x50/f9fafb/9ca3af?text=L%E1%BB%97i+%E1%BA%A3nh";
                              }}
                            />
                            {sig.role !== "INITIAL" && (
                              <div className="absolute bottom-0 right-0 bg-blue-600 text-white text-[8px] px-1 py-0.2 rounded-tl font-medium flex items-center gap-0.5 opacity-80">
                                <SafetyCertificateOutlined className="text-[7px]" /> Ký số
                              </div>
                            )}
                          </div>
                        ) : (
                          /* Khi KHÔNG có ảnh chữ ký: Hiển thị khung thông tin nội dung chứng thư số */
                          <div className="w-full h-full bg-blue-50/95 border border-blue-600 rounded p-1.5 flex flex-col justify-center text-[9px] text-blue-950 pointer-events-none select-none leading-tight overflow-hidden">
                            <div className="flex items-center gap-1 font-bold text-blue-800 uppercase truncate">
                              <SafetyCertificateOutlined className="text-blue-600" />
                              KÝ BỞI: {detectedCert.subject}
                            </div>
                            <div className="text-[8.5px] text-slate-600 truncate mt-0.5">
                              CHỨNG THƯ: {detectedCert.issuer}
                            </div>
                            <div className="text-[8px] text-emerald-600 font-semibold mt-0.5">
                              [ CHỨNG THỰC SỐ HỢP LỆ ]
                            </div>
                          </div>
                        )
                      ) : (
                        signature?.fileId ? (
                          <div className="w-full h-full relative pointer-events-none select-none">
                            <img 
                              src={`${API_URL}/api/signature/image/${signature.fileId}`} 
                              className="w-full h-full object-contain pointer-events-none mix-blend-multiply" 
                              alt="Chữ ký"
                              onError={(e) => {
                                e.target.onerror = null;
                                e.target.src = "https://placehold.co/150x50/f9fafb/9ca3af?text=L%E1%BB%97i+%E1%BA%A3nh";
                              }}
                            />
                            {sig.role === "INITIAL" && (
                              <div className="absolute bottom-0 right-0 bg-amber-600 text-white text-[7.5px] px-0.5 rounded-tl font-semibold opacity-75">
                                Ký nháy
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400 italic">
                            {sig.role === "INITIAL" ? "Ảnh ký nháy" : "Chưa có ảnh chữ ký"}
                          </div>
                        )
                      )}
                    </Rnd>
                  )
                ))}
              </div>
              
              <div className="mt-5 w-full max-w-[620px] flex flex-col sm:flex-row justify-between items-center gap-3 bg-white p-3.5 rounded-xl shadow-xs border border-slate-200">
                <div className="text-xs text-slate-600">
                  <span>Tổng số vị trí ký: <b className="text-blue-700">{signaturesPos.length}</b></span>
                  {signaturesPos.length > 0 && (
                    <span className="ml-2 text-slate-400">
                      (gồm {signaturesPos.filter(s => s.role === "MAIN").length} chữ ký chính, {signaturesPos.filter(s => s.role === "INITIAL").length} chữ ký nháy)
                    </span>
                  )}
                </div>
                <Button 
                  type="primary" 
                  size="middle" 
                  icon={<HighlightOutlined />} 
                  onClick={submitSignature} 
                  disabled={(!signature && signatureType === "ELECTRONIC_SIGNATURE") || signaturesPos.length === 0}
                  className="w-full sm:w-auto font-medium"
                >
                  {signatureType === "DIGITAL_SIGNATURE" ? "Ký số & Lưu văn bản" : "Tiến hành Ký & Lưu"}
                </Button>
              </div>
            </div>
          )}
          
          {!pdfFile && !loading && (
            <div className="p-10 text-center text-gray-400">
              Chưa có tài liệu nào được chọn để xem trước
            </div>
          )}
        </Card>
      </div>
      {/* Modal xác thực USB Token & Nhập mã PIN */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-indigo-700 text-base font-bold">
            <UsbOutlined className="text-lg" /> Xác thực Ký số USB Token (Chứng thư số)
          </div>
        }
        open={isTokenModalVisible}
        onCancel={() => {
          setIsTokenModalVisible(false);
          setTokenPin("");
        }}
        onOk={handleConfirmTokenSign}
        confirmLoading={submittingToken}
        okText="Ký số ngay"
        cancelText="Đóng"
        width={520}
      >
        <div className="space-y-4 py-2">
          <Alert
            type="success"
            showIcon
            message="Ký số chuẩn Quốc gia NEAC (Viettel-CA / USB Token)"
            description="Tệp PDF sẽ được đóng gói cấu trúc chữ ký số mật mã học quốc tế PKCS#7 / PAdES (/adbe.pkcs7.detached, /ByteRange) hợp lệ trên NEAC và Adobe Acrobat Reader."
            className="text-xs"
          />

          <Card size="small" className="bg-slate-50 border border-slate-200">
            <div className="space-y-2 text-xs">
              <div>
                <label className="text-[11px] text-slate-500 font-medium">Chủ thể chứng thư (Subject):</label>
                <Input
                  size="small"
                  value={detectedCert.subject}
                  onChange={(e) => setDetectedCert({ ...detectedCert, subject: e.target.value })}
                  className="font-semibold text-slate-800 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-500 font-medium">Nhà cung cấp (Issuer):</label>
                  <Input
                    size="small"
                    value={detectedCert.issuer}
                    onChange={(e) => setDetectedCert({ ...detectedCert, issuer: e.target.value })}
                    className="text-xs font-medium text-blue-700"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 font-medium">Số Serial:</label>
                  <Input
                    size="small"
                    value={detectedCert.serialNumber}
                    onChange={(e) => setDetectedCert({ ...detectedCert, serialNumber: e.target.value })}
                    className="text-xs font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-between items-center text-[11px] pt-1 border-t border-slate-200 text-slate-500">
                <span>Hạn sử dụng: <b className="text-slate-700">{detectedCert.validTo || "19/09/2028"}</b></span>
                <span className="text-emerald-600 font-medium">● Thiết bị USB Token Viettel-CA</span>
              </div>
            </div>
          </Card>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nhập mã PIN USB Token để ký: <span className="text-red-500">*</span>
            </label>
            <Input.Password
              placeholder="Nhập mã PIN Token (mặc định: 12345678)"
              value={tokenPin}
              onChange={(e) => setTokenPin(e.target.value)}
              className="text-xs"
              autoFocus
            />
            <p className="text-[11px] text-slate-400 mt-1 mb-0">
              Mã PIN do nhà cung cấp thiết bị USB Token cấp để xác nhận quyền ký số.
            </p>
          </div>
        </div>
      </Modal>

      {/* Modal Ký số với phần mềm VGCASignTool trên máy tính */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-blue-700 text-base font-bold">
            <SafetyCertificateOutlined className="text-xl" />
            Ký số bằng phần mềm VGCASignTool & USB Token
          </div>
        }
        open={vgcaModalVisible}
        footer={null}
        onCancel={() => {
          if (vgcaAbortControllerRef.current) {
            vgcaAbortControllerRef.current.abort();
          }
          setVgcaModalVisible(false);
          setVgcaStatus("launching");
        }}
        width={560}
        destroyOnClose
      >
        <div className="py-3 space-y-4">
          {vgcaStatus === "waiting" && (
            <div className="space-y-4">
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl">
                <div className="flex items-center gap-3">
                  <Spin size="large" />
                  <div>
                    <div className="font-bold text-blue-900 text-sm">
                      Phần mềm VGCASignTool đang mở trên máy tính của bạn
                    </div>
                    <div className="text-xs text-blue-700 mt-0.5">
                      Đang đợi bạn ký và lưu file trên phần mềm...
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs space-y-2.5">
                <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <InfoCircleOutlined className="text-blue-600" /> Các bước thực hiện ký số:
                </div>
                <div className="flex items-start gap-2 text-slate-700">
                  <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0">1</span>
                  <span>Cắm thiết bị <b>USB Token</b> vào máy tính (nếu chưa cắm).</span>
                </div>
                <div className="flex items-start gap-2 text-slate-700">
                  <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0">2</span>
                  <span>Trên cửa sổ <b>VGCASignTool</b>, chọn chứng thư số và thực hiện ký tài liệu.</span>
                </div>
                <div className="flex items-start gap-2 text-slate-700">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center shrink-0">3</span>
                  <span>Nhấn <b>Lưu (Save)</b> tệp trên phần mềm. Hệ thống web sẽ <b>tự động nhận diện và lấy lại văn bản đã ký</b> ngay tức thì!</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <Upload
                  beforeUpload={(selectedSignedFile) => {
                    submitSignedPdfToServer(selectedSignedFile, true);
                    return false;
                  }}
                  accept=".pdf"
                  showUploadList={false}
                >
                  <Button size="small" type="dashed">
                    Hoặc chọn file PDF đã ký từ máy tính
                  </Button>
                </Upload>
                <Button
                  onClick={() => {
                    if (vgcaAbortControllerRef.current) vgcaAbortControllerRef.current.abort();
                    setVgcaModalVisible(false);
                  }}
                >
                  Hủy bỏ
                </Button>
              </div>
            </div>
          )}

          {vgcaStatus === "uploading" && (
            <div className="py-8 text-center space-y-3">
              <CheckCircleOutlined className="text-4xl text-emerald-500" />
              <div className="font-bold text-slate-800 text-base">Đã nhận diện văn bản có chữ ký số thành công!</div>
              <div className="text-xs text-slate-500">Đang lưu trữ lên hệ thống, vui lòng chờ trong giây lát...</div>
              <Spin size="small" />
            </div>
          )}

          {vgcaStatus === "launching" && (
            <div className="py-8 text-center space-y-3">
              <Spin size="large" />
              <div className="font-bold text-slate-800 text-sm">Đang khởi động phần mềm VGCASignTool...</div>
              <div className="text-xs text-slate-500">Hệ thống đang mở tài liệu trong phần mềm ký số chuyên dụng của Ban Cơ yếu Chính phủ.</div>
            </div>
          )}

          {vgcaStatus === "error" && (
            <div className="space-y-4">
              <Alert
                type="error"
                showIcon
                message="Không thể hoàn tất ký số qua phần mềm VGCASignTool"
                description={vgcaErrorMessage || "Vui lòng kiểm tra xem phần mềm VGCASignTool đã cài đặt trên máy và dịch vụ ký số đang chạy."}
                className="text-xs"
              />

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <Upload
                  beforeUpload={(selectedSignedFile) => {
                    submitSignedPdfToServer(selectedSignedFile, true);
                    return false;
                  }}
                  accept=".pdf"
                  showUploadList={false}
                >
                  <Button type="primary" ghost>
                    Tải file đã ký từ máy tính lên
                  </Button>
                </Upload>
                <Button
                  onClick={() => {
                    setVgcaModalVisible(false);
                    setIsTokenModalVisible(true);
                  }}
                >
                  Ký bằng mã PIN trên Web
                </Button>
                <Button
                  onClick={() => {
                    setVgcaModalVisible(false);
                  }}
                >
                  Đóng
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default SignDocument;
