import React, { useState, useRef, useEffect } from 'react';
import {
  ScanLine,
  Upload,
  Camera,
  FileText,
  Copy,
  Check,
  Sparkles,
  Sliders,
  Download,
  Languages,
  ArrowRight,
  Eye,
  CheckCircle2,
  AlertTriangle,
  Send,
  Layers,
  GraduationCap,
  RotateCcw,
  X,
  FlipHorizontal,
  Target,
  Code2,
  Crosshair,
  Activity,
  RefreshCw,
  Share2,
  ShieldCheck,
  HelpCircle,
  Server,
  Crop,
  Radio,
  Pause,
  Play
} from 'lucide-react';
import { AppConnectivityMode, DictionaryTerm, ImageAnnotationBox } from '../types';
import { realOCRService, OCRProcessingResult, OCROptions, OCRLineResult, OCRWordResult, OCRRawDiagnostics } from '../core/ocr/RealOCRService';
import { localOCRService, OCRValidationReport } from '../core/ocr/LocalOCRService';
import { dictionaryService } from '../core/dictionary/DictionaryService';
import { ExportManager } from '../core/export/ExportManager';
import { libraryStorage } from '../core/storage/LibraryStorage';
import { memoryManager } from '../core/device/MemoryManager';
import { aiSettingsService, getArabicContrastStyle, TranslationPreferences } from '../core/ai/AISettingsService';
import { ServerTextViewerModal } from '../components/ServerTextViewerModal';
import { ImageCropModal } from '../components/ImageCropModal';
import * as pdfjsLib from 'pdfjs-dist';

// Configure PDF.js worker with local offline asset (avoids CDN fetch & HTTP error)
if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
}

interface OCRScannerScreenProps {
  connectivity: AppConnectivityMode;
  initialImage?: string;
  onNavigateTo: (screenKey: string, payload?: any) => void;
}

export const OCRScannerScreen: React.FC<OCRScannerScreenProps> = ({
  connectivity,
  initialImage,
  onNavigateTo
}) => {
  const samplePresets = localOCRService.getSampleDiagrams();

  // Active Image
  const [imageSrc, setImageSrc] = useState<string>(
    initialImage || samplePresets[0].svgDataUri
  );
  const [fileName, setFileName] = useState<string>('CBC_Laboratory_Scan.png');

  // OCR Settings
  const [ocrLang, setOcrLang] = useState<'eng' | 'ara' | 'eng+ara'>('eng');
  const [contrastBoost, setContrastBoost] = useState<boolean>(true);
  const [binarize, setBinarize] = useState<boolean>(false);
  const [showBoundingBoxes, setShowBoundingBoxes] = useState<boolean>(true);

  // Scan State & Real-Time Raw Diagnostic Telemetry (Emitted before translation starts)
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [statusText, setStatusText] = useState<string>('');
  const [rawDiagnostic, setRawDiagnostic] = useState<OCRRawDiagnostics | null>(null);
  const [result, setResult] = useState<OCRProcessingResult | null>(null);

  // Diagnostics & Raw Text Modals
  const [showDiagnosticsModal, setShowDiagnosticsModal] = useState<boolean>(false);
  const [showRawTextModal, setShowRawTextModal] = useState<boolean>(false);
  const [showServerTextViewer, setShowServerTextViewer] = useState<boolean>(false);
  const [showEnhanceModal, setShowEnhanceModal] = useState<boolean>(false);
  const [isCropModalOpen, setIsCropModalOpen] = useState<boolean>(false);
  const [pendingCropSrc, setPendingCropSrc] = useState<string>('');

  // Coordinates View & Selection
  const [selectedItemIndex, setSelectedItemIndex] = useState<number | null>(0);
  const [coordinatesViewMode, setCoordinatesViewMode] = useState<'lines' | 'words' | 'json'>('lines');
  const [copiedCoordsIndex, setCopiedCoordsIndex] = useState<number | null>(null);
  const [arabicPrefs, setArabicPrefs] = useState<TranslationPreferences>(() => aiSettingsService.getPreferences());

  useEffect(() => {
    return aiSettingsService.subscribePreferences((p) => setArabicPrefs(p));
  }, []);

  // Live Camera Viewfinder State
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string>('');
  const [isShutterFlashing, setIsShutterFlashing] = useState<boolean>(false);

  // Continuous Live Camera AR Red-Layer State
  const [isLiveAREnabled, setIsLiveAREnabled] = useState<boolean>(true);
  const [isLiveARFrozen, setIsLiveARFrozen] = useState<boolean>(false);
  const [liveARFrozenFrame, setLiveARFrozenFrame] = useState<string | null>(null);
  const [liveARAnnotations, setLiveARAnnotations] = useState<ImageAnnotationBox[]>([]);
  const [liveARStats, setLiveARStats] = useState<{
    scanning: boolean;
    wordsCount: number;
    confidence: number;
    latencyMs: number;
  }>({ scanning: false, wordsCount: 0, confidence: 0, latencyMs: 0 });

  // Extracted Text Editing & Analysis
  const [editableText, setEditableText] = useState<string>('');
  const [extractedTerms, setExtractedTerms] = useState<DictionaryTerm[]>([]);
  const [validationReport, setValidationReport] = useState<OCRValidationReport | null>(null);
  const [showValidationReview, setShowValidationReview] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [copiedModalText, setCopiedModalText] = useState<boolean>(false);
  const [savedToast, setSavedToast] = useState<boolean>(false);

  // Multi-Page PDF Handling
  const [pdfDocInstance, setPdfDocInstance] = useState<any>(null);
  const [pdfTotalPages, setPdfTotalPages] = useState<number>(0);
  const [pdfCurrentPage, setPdfCurrentPage] = useState<number>(1);

  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const liveARLoopTimerRef = useRef<number | null>(null);
  const liveARInFlightRef = useRef<boolean>(false);
  const liveARCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Initial Scan on Mount & Sync if initialImage prop changes
  useEffect(() => {
    if (initialImage) {
      setImageSrc(initialImage);
      executeOCR(initialImage, false);
    } else {
      executeOCR(imageSrc, false);
    }
  }, [initialImage]);

  // Cleanup camera stream and active PDF document on unmount
  useEffect(() => {
    return () => {
      stopCameraStream();
      if (pdfDocInstance) {
        memoryManager.cleanupPdfDoc(pdfDocInstance);
      }
    };
  }, [pdfDocInstance]);

  const stopLiveARLoop = () => {
    if (liveARLoopTimerRef.current !== null) {
      window.clearTimeout(liveARLoopTimerRef.current);
      liveARLoopTimerRef.current = null;
    }
    liveARInFlightRef.current = false;
  };

  const stopCameraStream = () => {
    stopLiveARLoop();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
  };

  // Continuous AR Live camera translation sampling loop
  useEffect(() => {
    if (!isCameraActive || !isLiveAREnabled || isLiveARFrozen || Boolean(cameraError)) {
      stopLiveARLoop();
      return;
    }

    let cancelled = false;

    const sampleLiveFrame = async () => {
      if (cancelled || !isCameraActive || !isLiveAREnabled || isLiveARFrozen) return;

      const video = videoRef.current;
      if (video && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0 && !liveARInFlightRef.current) {
        liveARInFlightRef.current = true;
        setLiveARStats((prev) => ({ ...prev, scanning: true }));
        const startedAt = performance.now();

        try {
          if (!liveARCanvasRef.current) {
            liveARCanvasRef.current = document.createElement('canvas');
          }
          const canvas = liveARCanvasRef.current;
          const maxW = 860;
          const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
          canvas.width = Math.max(320, Math.round(video.videoWidth * scale));
          canvas.height = Math.max(240, Math.round(video.videoHeight * scale));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const frameDataUrl = canvas.toDataURL('image/jpeg', 0.85);
            const liveRes = await realOCRService.recognizeImage(
              frameDataUrl,
              'educational',
              undefined,
              {
                lang: ocrLang,
                contrastBoost: true,
                binarize: false,
                forceMultiPass: false,
                connectivity
              }
            );
            if (!cancelled && isCameraActive && !isLiveARFrozen) {
              setLiveARAnnotations((liveRes.annotations || []).slice(0, 75));
              setLiveARStats({
                scanning: false,
                wordsCount: liveRes.annotations?.length || 0,
                confidence: liveRes.avgConfidence || 0,
                latencyMs: Math.round(performance.now() - startedAt)
              });
            }
          }
        } catch (err) {
          console.warn('Live AR OCR sampling warning:', err);
          if (!cancelled) {
            setLiveARStats((prev) => ({ ...prev, scanning: false }));
          }
        } finally {
          liveARInFlightRef.current = false;
        }
      }

      if (!cancelled && isCameraActive && isLiveAREnabled && !isLiveARFrozen) {
        liveARLoopTimerRef.current = window.setTimeout(sampleLiveFrame, 1250);
      }
    };

    liveARLoopTimerRef.current = window.setTimeout(sampleLiveFrame, 600);

    return () => {
      cancelled = true;
      stopLiveARLoop();
    };
  }, [isCameraActive, isLiveAREnabled, isLiveARFrozen, cameraError, ocrLang, connectivity]);

  const handleToggleFreezeLiveFrame = () => {
    if (isLiveARFrozen) {
      setLiveARFrozenFrame(null);
      setIsLiveARFrozen(false);
      return;
    }
    const video = videoRef.current;
    if (video && video.videoWidth > 0 && video.videoHeight > 0) {
      const c = document.createElement('canvas');
      c.width = video.videoWidth;
      c.height = video.videoHeight;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, c.width, c.height);
        setLiveARFrozenFrame(c.toDataURL('image/jpeg', 0.92));
      }
      memoryManager.releaseCanvas(c);
    }
    setIsLiveARFrozen(true);
  };

  /**
   * Opens live camera stream
   */
  const handleOpenLiveCamera = async () => {
    setCameraError('');
    setIsLiveARFrozen(false);
    setLiveARFrozenFrame(null);
    setLiveARAnnotations([]);
    setIsCameraActive(true);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('المتصفح لا يدعم الوصول المباشر لكاميرا الويب. يمكنك استخدام كاميرا الهاتف عبر زر الاستيراد.');
      }

      stopCameraStream();

      let stream: MediaStream | null = null;
      try {
        const constraints: MediaStreamConstraints = {
          video: {
            facingMode: { ideal: cameraFacing },
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          }
        };
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (constraintErr) {
        console.warn('High-res camera constraints failed, falling back to standard mobile video:', constraintErr);
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: cameraFacing } },
            audio: false
          });
        } catch (basicErr) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false
          });
        }
      }

      streamRef.current = stream;
      if (videoRef.current && stream) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        videoRef.current.play().catch(e => console.warn('Video play error:', e));
      }
    } catch (err: any) {
      console.warn('Camera access error:', err);
      setCameraError(err.message || 'تعذر تشغيل الكاميرا المباشرة داخل التطبيق.');
    }
  };

  const setVideoRefCallback = (node: HTMLVideoElement | null) => {
    (videoRef as any).current = node;
    if (node && streamRef.current) {
      node.srcObject = streamRef.current;
      node.setAttribute('playsinline', 'true');
      node.play().catch(e => console.warn('Video play error:', e));
    }
  };

  /**
   * Captures snapshot from live camera stream
   */
  const handleCaptureSnapshot = () => {
    if (!videoRef.current) return;

    // Flash animation
    setIsShutterFlashing(true);
    setTimeout(() => setIsShutterFlashing(false), 300);

    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      memoryManager.releaseCanvas(canvas);
      return;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const capturedDataUrl = canvas.toDataURL('image/jpeg', 0.95);
    memoryManager.releaseCanvas(canvas);

    // Stop camera and open crop/full-scan choice
    stopCameraStream();
    setIsCameraActive(false);

    const newName = `Mobile_Camera_Scan_${Date.now()}.jpg`;
    setFileName(newName);
    setPendingCropSrc(capturedDataUrl);
    setIsCropModalOpen(true);
  };

  /**
   * Switch between front and back camera
   */
  const handleSwitchCameraFacing = () => {
    const nextFacing = cameraFacing === 'environment' ? 'user' : 'environment';
    setCameraFacing(nextFacing);
    stopCameraStream();
    setTimeout(() => {
      handleOpenLiveCamera();
    }, 150);
  };

  /**
   * Core OCR execution pipeline
   */
  const executeOCR = async (src: string, forceMultiPass = false) => {
    setIsScanning(true);
    setProgress(15);
    setStatusText('جاري إعداد المرشحات البصرية وتشغيل محرك OCR...');
    setRawDiagnostic(null); // Reset pre-translation diagnostic display

    try {
      const options: OCROptions = {
        lang: ocrLang,
        contrastBoost,
        binarize,
        forceMultiPass,
        onRawDiagnostic: (diagnosticStats: OCRRawDiagnostics) => {
          // Output raw ML Kit detected block count, line count, and average confidence directly to UI when processing starts, before translation begins
          setRawDiagnostic(diagnosticStats);
        }
      };

      const ocrRes = await realOCRService.recognizeImage(
        src,
        'words',
        (prog, text) => {
          setProgress(prog);
          setStatusText(text);
        },
        options
      );

      setResult(ocrRes);
      if (ocrRes.rawDiagnostics) {
        setRawDiagnostic(ocrRes.rawDiagnostics);
      }
      setEditableText(ocrRes.rawText);
      setSelectedItemIndex(ocrRes.lines.length > 0 ? 0 : null);

      // Validate extracted text to flag unclear or noisy items for doctor review
      const valReport = localOCRService.validateExtractedText(
        ocrRes.rawText,
        ocrRes.avgConfidence,
        ocrRes.words
      );
      setValidationReport(valReport);

      // Extract known clinical terms from the detected text
      const foundTerms = dictionaryService.extractTermsFromText(ocrRes.rawText);
      setExtractedTerms(foundTerms);
    } catch (err) {
      console.warn('OCR Scanning error:', err);
    } finally {
      setIsScanning(false);
      setProgress(100);
    }
  };

  const renderPdfPage = async (doc: any, pageNumber: number) => {
    let canvas: HTMLCanvasElement | null = null;
    let page: any = null;
    try {
      setIsScanning(true);
      setProgress(20);
      setStatusText(`جاري تحويل وقراءة صفحة PDF رقم ${pageNumber} من ${doc.numPages}...`);

      page = await doc.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 2.0 });
      canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      canvas.height = viewport.height;
      canvas.width = viewport.width;

      if (!context) throw new Error('تعذر تهيئة عنصر الرسم Canvas للـ PDF');

      await page.render({ canvasContext: context, viewport, canvas }).promise;
      const pdfImageUri = canvas.toDataURL('image/png', 0.95);
      memoryManager.releaseCanvas(canvas);
      canvas = null;

      setImageSrc(pdfImageUri);
      setPdfCurrentPage(pageNumber);

      // Execute OCR on the rendered PDF page image
      await executeOCR(pdfImageUri, false);
    } catch (err: any) {
      console.warn('PDF page rendering error:', err);
      setStatusText(`خطأ في معالجة صفحة PDF: ${err.message || 'خطأ غير معروف'}`);
      setIsScanning(false);
    } finally {
      if (canvas) memoryManager.releaseCanvas(canvas);
      if (page) memoryManager.cleanupPdfPage(page);
    }
  };

  const handlePdfFile = async (file: File) => {
    try {
      setIsScanning(true);
      setProgress(15);
      setStatusText('جاري فتح ملف PDF وفحص عدد الصفحات...');

      if (pdfDocInstance) {
        memoryManager.cleanupPdfDoc(pdfDocInstance);
      }

      const arrayBuffer = await file.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
      const pdfDoc = await loadingTask.promise;

      if (pdfDoc.numPages < 1) {
        memoryManager.cleanupPdfDoc(pdfDoc);
        throw new Error('ملف PDF فارغ أو غير صالح.');
      }

      setPdfDocInstance(pdfDoc);
      setPdfTotalPages(pdfDoc.numPages);
      setFileName(file.name);

      await renderPdfPage(pdfDoc, 1);
    } catch (err: any) {
      console.warn('PDF processing error:', err);
      setStatusText(`خطأ في معالجة ملف PDF: ${err.message || 'خطأ غير معروف'}`);
      setIsScanning(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileName(file.name);

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      handlePdfFile(file);
      return;
    }

    if (pdfDocInstance) {
      memoryManager.cleanupPdfDoc(pdfDocInstance);
      setPdfDocInstance(null);
      setPdfTotalPages(0);
    }

    const reader = new FileReader();
    reader.onload = () => {
      const data = reader.result as string;
      setPendingCropSrc(data);
      setIsCropModalOpen(true);
    };
    reader.readAsDataURL(file);
  };

  const handleSelectPreset = (preset: any) => {
    setFileName(preset.title);
    setImageSrc(preset.svgDataUri);
    executeOCR(preset.svgDataUri, false);
  };

  const handleCopyText = () => {
    navigator.clipboard.writeText(editableText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleCopyModalRawText = () => {
    const textToCopy = result?.rawText || editableText;
    navigator.clipboard.writeText(textToCopy);
    setCopiedModalText(true);
    setTimeout(() => setCopiedModalText(false), 2000);
  };

  const handleExportTextFile = () => {
    ExportManager.exportTextFile(editableText, `${fileName.replace(/\.[^/.]+$/, '')}_OCR_text.txt`);
  };

  const handleCopyItemCoordinatesJson = (item: any, idx: number) => {
    const jsonStr = JSON.stringify(item, null, 2);
    navigator.clipboard.writeText(jsonStr);
    setCopiedCoordsIndex(idx);
    setTimeout(() => setCopiedCoordsIndex(null), 2000);
  };

  const handleSaveToLibrary = () => {
    libraryStorage.addItem({
      title: `نص ممسوح ضوئياً: ${fileName}`,
      type: 'image',
      sourceLang: ocrLang === 'ara' ? 'ar' : 'en',
      status: 'completed',
      progressPercent: 100,
      category: 'فحص ضوئي OCR',
      originalContent: editableText,
      translatedContent: '',
      summary: `مستند تم استخراج نصوصه بواسطة OCR بدقة ${result?.avgConfidence || 95}%.`,
      isFavorite: true
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 3000);
  };

  const isDetectionSuccessful = result && result.words.length > 0;

  return (
    <div className="pb-24 pt-4 px-3 sm:px-6 max-w-7xl mx-auto animate-fadeIn text-right">
      
      {/* Hidden file inputs: One for Gallery / Files, and One Native Camera */}
      <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept="image/*,.pdf" className="hidden" />
      <input type="file" ref={nativeCameraInputRef} onChange={handleFileUpload} accept="image/*" capture="environment" className="hidden" />

      {/* Interactive Crop / Full-Image Scan Modal */}
      <ImageCropModal
        isOpen={isCropModalOpen}
        imageSrc={pendingCropSrc || imageSrc}
        onClose={() => {
          setIsCropModalOpen(false);
          setPendingCropSrc('');
        }}
        onConfirm={(finalDataUrl) => {
          setIsCropModalOpen(false);
          setPendingCropSrc('');
          setImageSrc(finalDataUrl);
          executeOCR(finalDataUrl, false);
        }}
      />

      {/* Multi-page PDF Page Navigator */}
      {pdfTotalPages > 1 && (
        <div className="bg-gradient-to-r from-cyan-500/10 to-blue-500/10 border border-cyan-200 dark:border-cyan-800 rounded-2xl p-3.5 mb-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-cyan-600 text-white flex items-center justify-center font-bold text-xs">
              PDF
            </div>
            <div>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                ملزمة متعددة الصفحات: صفحة {pdfCurrentPage} من أصل {pdfTotalPages}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                يمكنك التبديل بين صفحات الملزمة لمسح وترجمة كل صفحة ضوئياً
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => renderPdfPage(pdfDocInstance, Math.max(1, pdfCurrentPage - 1))}
              disabled={pdfCurrentPage <= 1 || isScanning}
              className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl disabled:opacity-40 hover:bg-slate-50 transition-colors shadow-xs"
            >
              السابقة
            </button>
            <span className="text-xs font-mono font-bold px-2">
              {pdfCurrentPage} / {pdfTotalPages}
            </span>
            <button
              onClick={() => renderPdfPage(pdfDocInstance, Math.min(pdfTotalPages, pdfCurrentPage + 1))}
              disabled={pdfCurrentPage >= pdfTotalPages || isScanning}
              className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold rounded-xl disabled:opacity-40 transition-colors shadow-xs"
            >
              التالية
            </button>
          </div>
        </div>
      )}

      {/* Screen Header */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs mb-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-50 dark:bg-cyan-950 text-cyan-700 dark:text-cyan-300 text-xs font-bold mb-1.5 border border-cyan-200 dark:border-cyan-900">
            <ScanLine className="w-3.5 h-3.5 text-cyan-600" />
            <span>نظام التعرف الضوئي على الحروف ومربعات Bounding Boxes</span>
          </div>
          <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
            ماسح OCR الطبي واستخراج النصوص مع الإحداثيات
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
            التقاط مباشر عبر كاميرا الهاتف، استخراج النصوص ومربعات Bounding Boxes الدقيقة مع نسب الثقة ومحاذاة نقاط ارتكاز الأسهم.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={handleOpenLiveCamera}
            className="px-4 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white rounded-xl font-bold text-xs shadow-md shadow-cyan-600/20 flex items-center gap-1.5 transition-all scale-102"
          >
            <Camera className="w-4 h-4" />
            <span>تشغيل كاميرا الهاتف (Live Scanner)</span>
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors border border-slate-200 dark:border-slate-700"
          >
            <Upload className="w-4 h-4 text-slate-500" />
            <span>رفع ملف / صورة</span>
          </button>

          <button
            onClick={() => {
              setPendingCropSrc(imageSrc);
              setIsCropModalOpen(true);
            }}
            className="px-3.5 py-2.5 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 text-red-700 dark:text-red-300 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors border border-red-200 dark:border-red-900"
          >
            <Crop className="w-4 h-4 text-red-600" />
            <span>قص وتحديد النص</span>
          </button>

          <button
            onClick={() => setShowEnhanceModal(true)}
            className="px-3.5 py-2.5 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-violet-600/25"
          >
            <Sliders className="w-4 h-4" />
            <span>معالجة وتباين الصور (Enhance)</span>
          </button>

          <button
            onClick={() => setShowServerTextViewer(true)}
            className="px-3.5 py-2.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-blue-600/25"
          >
            <Server className="w-4 h-4" />
            <span>عارض نصوص الخادم والتشخيص</span>
          </button>

          <button
            onClick={() => setShowRawTextModal(true)}
            className="px-3.5 py-2.5 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors border border-emerald-200 dark:border-emerald-800"
          >
            <FileText className="w-4 h-4 text-emerald-600" />
            <span>عرض النص المستخرج</span>
          </button>
        </div>
      </div>

      {/* Live Pre-Translation & Raw ML Kit Diagnostic HUD (عرض تشخيص ML Kit المباشر قبل الترجمة) */}
      {(rawDiagnostic || result) && (
        <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950 text-white p-5 rounded-3xl mb-5 border border-cyan-500/30 shadow-xl animate-fadeIn">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <span className="p-2 rounded-2xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 shadow-inner">
                <ShieldCheck className="w-5 h-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-extrabold text-white">
                    تشخيص محرك ML Kit للكشف الضوئي (Raw Detection Telemetry):
                  </h3>
                  <span className="text-[10px] px-2.5 py-0.5 rounded-full font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    قبل بدء الترجمة (Pre-Translation)
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  تم استخراج الكتل والأسطر ونسب الثقة الخام من مكتبة التعرف على الحروف مباشرة دون تعديل.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={() => setShowServerTextViewer(true)}
                className="px-3.5 py-2 rounded-xl font-bold text-xs bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30 flex items-center gap-1.5 transition-all"
              >
                <Server className="w-4 h-4" />
                <span>عارض الخادم والتشخيص</span>
              </button>

              <button
                onClick={() => setShowRawTextModal(true)}
                className="px-3.5 py-2 rounded-xl font-bold text-xs bg-cyan-600 hover:bg-cyan-500 text-white shadow-md shadow-cyan-600/30 flex items-center gap-1.5 transition-all"
              >
                <FileText className="w-4 h-4" />
                <span>عرض النص المستخرج (Raw Text)</span>
              </button>

              <button
                onClick={() => executeOCR(imageSrc, true)}
                disabled={isScanning}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors border border-slate-700"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                <span>إعادة الفحص العميق</span>
              </button>

              <button
                onClick={() => setShowDiagnosticsModal(true)}
                className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl font-bold text-xs flex items-center gap-1 transition-colors"
                title="عرض سجل العمليات الكامل"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>السجل الكامل</span>
              </button>
            </div>
          </div>

          {/* 4-Metric Diagnostic Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {/* Metric 1: Block Count */}
            <div className="p-3 bg-slate-950/60 rounded-2xl border border-slate-800/80 flex flex-col justify-between">
              <span className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                <span>كتل النصوص (Blocks)</span>
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-black font-mono text-cyan-300">
                  {rawDiagnostic?.blockCount ?? (result ? Math.max(1, Math.ceil(result.lines.length / 2)) : 0)}
                </span>
                <span className="text-[10px] text-slate-500 font-bold">ML Kit Block</span>
              </div>
            </div>

            {/* Metric 2: Line Count */}
            <div className="p-3 bg-slate-950/60 rounded-2xl border border-slate-800/80 flex flex-col justify-between">
              <span className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5">
                <ScanLine className="w-3.5 h-3.5 text-emerald-400" />
                <span>عدد الأسطر (Lines)</span>
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-black font-mono text-emerald-300">
                  {rawDiagnostic?.lineCount ?? (result?.lines.length || 0)}
                </span>
                <span className="text-[10px] text-slate-500 font-bold">Text Line</span>
              </div>
            </div>

            {/* Metric 3: Word Count */}
            <div className="p-3 bg-slate-950/60 rounded-2xl border border-slate-800/80 flex flex-col justify-between">
              <span className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-blue-400" />
                <span>إجمالي الكلمات (Words)</span>
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-black font-mono text-blue-300">
                  {rawDiagnostic?.wordCount ?? (result?.words.length || 0)}
                </span>
                <span className="text-[10px] text-slate-500 font-bold">Raw Tokens</span>
              </div>
            </div>

            {/* Metric 4: Average Confidence Score */}
            <div className="p-3 bg-slate-950/60 rounded-2xl border border-slate-800/80 flex flex-col justify-between">
              <span className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-amber-400" />
                <span>متوسط الثقة (Confidence)</span>
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-black font-mono text-amber-300">
                  {rawDiagnostic?.avgConfidence ?? (result?.avgConfidence || 0)}%
                </span>
                <span className="text-[10px] text-emerald-400 font-bold">عالي الدقة</span>
              </div>
            </div>
          </div>

          {/* Real-time Telemetry Message Banner */}
          {rawDiagnostic?.message && (
            <div className="mt-3.5 px-3 py-2 bg-cyan-950/40 border border-cyan-800/40 rounded-xl text-xs text-cyan-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="font-mono text-[11px] leading-relaxed">{rawDiagnostic.message}</span>
              </div>
              <span className="text-[10px] text-slate-400 font-mono shrink-0">{rawDiagnostic.timestamp}</span>
            </div>
          )}
        </div>
      )}

      {/* Live Camera Viewfinder Modal */}
      {isCameraActive && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
          <div className="bg-slate-900 rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl border border-slate-700 flex flex-col relative text-white">
            
            {/* Camera Header */}
            <div className="p-4 bg-slate-950/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-cyan-400" />
                <span className="font-bold text-xs sm:text-sm">كاميرا المسح والترجمة المباشرة (Live AR)</span>
                {isLiveAREnabled && !cameraError && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-red-600/20 border border-red-500/40 text-[10px] font-bold text-red-300">
                    <Radio className={`w-3 h-3 text-red-400 ${!isLiveARFrozen ? 'animate-pulse' : ''}`} />
                    <span>
                      {isLiveARFrozen
                        ? 'مجمّد للقراءة'
                        : liveARStats.scanning
                        ? 'جاري المسح الحي...'
                        : `${liveARStats.wordsCount} كلمة مترجمة`}
                    </span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = !isLiveAREnabled;
                    setIsLiveAREnabled(next);
                    if (!next) {
                      setIsLiveARFrozen(false);
                      setLiveARFrozenFrame(null);
                      setLiveARAnnotations([]);
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors ${
                    isLiveAREnabled
                      ? 'bg-red-600/25 border-red-500/60 text-red-200 hover:bg-red-600/35'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                  title="تفعيل أو إيقاف البث الحي للترجمة الفورية باللون الأحمر"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>البث الحي المستمر (AR Live)</span>
                </button>
                {isLiveAREnabled && !cameraError && (
                  <button
                    type="button"
                    onClick={handleToggleFreezeLiveFrame}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 border transition-colors ${
                      isLiveARFrozen
                        ? 'bg-amber-600 text-white border-amber-500'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                    }`}
                  >
                    {isLiveARFrozen ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    <span>{isLiveARFrozen ? 'استئناف البث' : 'تجميد الإطار'}</span>
                  </button>
                )}
                <button
                  onClick={handleSwitchCameraFacing}
                  className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1"
                  title="تبديل الكاميرا الخلفية / الأمامية"
                >
                  <FlipHorizontal className="w-4 h-4" />
                  <span className="hidden sm:inline">تبديل العدسة</span>
                </button>
                <button
                  onClick={() => {
                    stopCameraStream();
                    setIsLiveARFrozen(false);
                    setLiveARFrozenFrame(null);
                    setIsCameraActive(false);
                  }}
                  className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Video Viewfinder Area */}
            <div className="relative bg-black flex items-center justify-center min-h-[380px] max-h-[65vh] overflow-hidden">
              {isShutterFlashing && (
                <div className="absolute inset-0 bg-white z-40 animate-pulse pointer-events-none" />
              )}

              {cameraError ? (
                <div className="p-6 text-center space-y-3">
                  <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
                  <div className="flex flex-col sm:flex-row gap-2 justify-center">
                    <button
                      onClick={handleOpenLiveCamera}
                      className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl font-bold text-xs"
                    >
                      إعادة المحاولة
                    </button>
                    <button
                      onClick={() => {
                        stopCameraStream();
                        setIsCameraActive(false);
                        fileInputRef.current?.click();
                      }}
                      className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-bold text-xs"
                    >
                      اختيار صورة من المعرض
                    </button>
                  </div>
                </div>
              ) : (
                <div className="relative inline-flex items-center justify-center max-w-full max-h-[65vh]">
                  <video
                    ref={setVideoRefCallback}
                    autoPlay
                    playsInline
                    muted
                    className={`max-w-full max-h-[65vh] object-contain ${isLiveARFrozen && liveARFrozenFrame ? 'hidden' : 'block'}`}
                  />

                  {isLiveARFrozen && liveARFrozenFrame && (
                    <img
                      src={liveARFrozenFrame}
                      alt="إطار مجمّد للترجمة المباشرة"
                      className="max-w-full max-h-[65vh] object-contain block"
                    />
                  )}

                  {/* Continuous AR Live Translation Layer */}
                  {isLiveAREnabled && liveARAnnotations.length > 0 && (
                    <div
                      className="absolute inset-0 pointer-events-none overflow-hidden z-20"
                      aria-live="polite"
                    >
                      {liveARAnnotations.map((ann) => {
                        const topPct = Math.min(94, Math.max(2, ann.box.y + ann.box.height + 0.4));
                        const leftPct = Math.min(88, Math.max(1, ann.box.x));
                        const contrast = getArabicContrastStyle(arabicPrefs.arabicColor, true);
                        const livePx = Math.max(10, Math.round(arabicPrefs.arabicFontSize * 0.65));
                        return (
                          <div
                            key={ann.id}
                            style={{
                              top: `${topPct}%`,
                              left: `${leftPct}%`,
                              maxWidth: `${Math.max(16, ann.box.width + 10)}%`,
                              backgroundColor: contrast.isLight ? 'rgba(15, 23, 42, 0.9)' : 'rgba(255, 255, 255, 0.94)',
                              borderColor: arabicPrefs.arabicColor
                            }}
                            className="absolute border rounded px-1.5 py-0.5 shadow-sm leading-none"
                            dir="rtl"
                          >
                            <span
                              className="arabic-translation-text block font-extrabold whitespace-nowrap truncate"
                              style={{
                                color: arabicPrefs.arabicColor,
                                fontSize: `${livePx}px`,
                                textShadow: contrast.textShadow
                              }}
                            >
                              {ann.arabicText}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Medical Document Scanning Frame Target */}
                  <div className="absolute inset-6 sm:inset-10 border-2 border-dashed border-cyan-400/60 rounded-2xl pointer-events-none flex flex-col justify-between p-3 z-10">
                    <div className="flex justify-between items-center text-[10px] text-cyan-300 font-mono bg-black/50 px-2 py-0.5 rounded-md self-start">
                      <span>{isLiveAREnabled ? 'LIVE AR TRANSLATION ACTIVE' : 'ALIGN DOCUMENT HERE'}</span>
                    </div>
                    <div className="flex justify-center items-center text-xs text-white/85 font-bold bg-black/55 px-3 py-1 rounded-lg mx-auto">
                      <span>
                        {isLiveAREnabled
                          ? 'تظهر الترجمة الحمراء تلقائياً أسفل الكلمات الإنجليزية واللاتينية'
                          : 'وجه الكاميرا نحو التقرير الطبي أو صفحة الملزمة'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Camera Footer Controls */}
            <div className="p-4 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-slate-400">
                {isLiveAREnabled
                  ? `معالجة حية فورية (${liveARStats.wordsCount} كلمة • ${liveARStats.latencyMs || '—'} ms) — ويمكنك التقاط إطار كامل للتصدير`
                  : 'سيتم استخراج النصوص والإحداثيات تلقائياً فور التقاط الصورة'}
              </span>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    stopCameraStream();
                    setIsLiveARFrozen(false);
                    setLiveARFrozenFrame(null);
                    setIsCameraActive(false);
                  }}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold"
                >
                  إلغاء
                </button>
                <button
                  onClick={handleCaptureSnapshot}
                  disabled={Boolean(cameraError)}
                  className="px-6 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 disabled:opacity-50 text-white rounded-xl font-extrabold text-xs shadow-lg shadow-cyan-600/30 flex items-center gap-2"
                >
                  <Target className="w-4 h-4" />
                  <span>التقاط الصورة ومعالجتها بـ OCR</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Preset Test Case Selector */}
      <div className="bg-slate-50 dark:bg-slate-900/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 mb-5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
            <span>نماذج جاهزة للاختبار الفوري:</span>
          </span>
          <span className="text-[11px] text-slate-400">انقر للتجربة السريعة أو التقط صورة بالكاميرا</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {samplePresets.map(preset => (
            <button
              key={preset.id}
              onClick={() => handleSelectPreset(preset)}
              className="p-2.5 rounded-xl border text-right transition-all text-xs font-bold bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-cyan-500"
            >
              <span className="block truncate">{preset.title}</span>
              <span className="text-[10px] text-slate-400 block mt-0.5">{preset.category}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Settings Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs mb-5 flex flex-wrap items-center justify-between gap-4 text-xs">
        
        {/* Language Selection */}
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
            <Languages className="w-3.5 h-3.5 text-cyan-600" />
            <span>لغة التعرف:</span>
          </span>
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              onClick={() => {
                setOcrLang('eng');
                executeOCR(imageSrc, false);
              }}
              className={`px-3 py-1 rounded-lg font-bold transition-all ${
                ocrLang === 'eng' ? 'bg-cyan-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              الإنجليزية واللاتينية
            </button>
            <button
              onClick={() => {
                setOcrLang('ara');
                executeOCR(imageSrc, false);
              }}
              className={`px-3 py-1 rounded-lg font-bold transition-all ${
                ocrLang === 'ara' ? 'bg-cyan-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              العربية
            </button>
          </div>
        </div>

        {/* Filters Toggles */}
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={contrastBoost}
              onChange={(e) => {
                setContrastBoost(e.target.checked);
                executeOCR(imageSrc, false);
              }}
              className="w-4 h-4 accent-cyan-600 rounded"
            />
            <span>مرشح زيادة التباين (Contrast Boost)</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={binarize}
              onChange={(e) => {
                setBinarize(e.target.checked);
                executeOCR(imageSrc, false);
              }}
              className="w-4 h-4 accent-cyan-600 rounded"
            />
            <span>تنقية بالأبيض والأسود (Binarization)</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={showBoundingBoxes}
              onChange={(e) => setShowBoundingBoxes(e.target.checked)}
              className="w-4 h-4 accent-cyan-600 rounded"
            />
            <span>إظهار مربعات الإحاطة (Bounding Boxes)</span>
          </label>
        </div>

        {/* Rescan button */}
        <button
          onClick={() => executeOCR(imageSrc, false)}
          disabled={isScanning}
          className="px-3.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded-xl font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
        >
          <RotateCcw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
          <span>إعادة المسح الضوئي</span>
        </button>

      </div>

      {/* Progress Bar */}
      {isScanning && (
        <div className="mb-5 p-4 rounded-2xl bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-200 dark:border-cyan-900 animate-fadeIn">
          <div className="flex items-center justify-between text-xs font-bold text-cyan-900 dark:text-cyan-200 mb-2">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-cyan-600 animate-spin" />
              <span>{statusText}</span>
            </span>
            <span>{progress}%</span>
          </div>
          <div className="w-full bg-cyan-200 dark:bg-cyan-900 h-2 rounded-full overflow-hidden">
            <div
              className="bg-cyan-600 h-full transition-all duration-300 rounded-full"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Main 2-Column Split: Image Visualizer vs Extracted Text */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
        
        {/* Left Column: Image with Bounding Boxes */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Eye className="w-4 h-4 text-cyan-600" />
              <span>معاينة الصورة الممسوحة ضوئياً ({fileName})</span>
            </h2>
            {result && (
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/70 px-2.5 py-1 rounded-xl">
                دقة التعرف: {result.avgConfidence}%
              </span>
            )}
          </div>

          <div className="bg-slate-950 rounded-2xl p-2 border border-slate-800 relative flex items-center justify-center min-h-[400px] max-h-[550px] overflow-hidden">
            <div className="relative max-w-full max-h-[500px]">
              <img
                src={imageSrc}
                alt={fileName}
                className="max-w-full h-auto max-h-[500px] object-contain rounded-xl"
              />

              {/* Bounding Boxes Overlay */}
              {showBoundingBoxes && result && (
                <svg className="absolute inset-0 w-full h-full pointer-events-none">
                  {result.lines.map((line, idx) => {
                    const isSelected = selectedItemIndex === idx;
                    return (
                      <g key={idx}>
                        <rect
                          x={`${line.x}%`}
                          y={`${line.y}%`}
                          width={`${line.width}%`}
                          height={`${line.height}%`}
                          fill={isSelected ? 'rgba(6, 182, 212, 0.35)' : 'rgba(6, 182, 212, 0.12)'}
                          stroke={isSelected ? '#38bdf8' : line.confidence >= 75 ? '#10b981' : line.confidence >= 50 ? '#06b6d4' : '#f59e0b'}
                          strokeWidth={isSelected ? '2.5' : '1.5'}
                          rx="3"
                          className="transition-all"
                        />
                        {/* Anchor point circle at center */}
                        {isSelected && (
                          <circle
                            cx={`${line.x + line.width / 2}%`}
                            cy={`${line.y + line.height / 2}%`}
                            r="4"
                            fill="#38bdf8"
                          />
                        )}
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>
          </div>

          {/* Quick Stats Bar */}
          {result && (
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 font-bold block">الأسطر المقروءة:</span>
                <span className="text-base font-black text-cyan-600">{result.lines.length}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 font-bold block">إجمالي الكلمات:</span>
                <span className="text-base font-black text-blue-600">{result.words.length}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 font-bold block">المصطلحات المكتشفة:</span>
                <span className="text-base font-black text-violet-600">{extractedTerms.length}</span>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Extracted Raw Text & Actions */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-cyan-600" />
              <span>النص الكامل المستخرج بـ OCR (قابل للتعديل)</span>
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                onClick={handleCopyText}
                className="px-3 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs flex items-center gap-1 transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'تم النسخ' : 'نسخ النص'}</span>
              </button>
              <button
                onClick={handleExportTextFile}
                className="px-3 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs flex items-center gap-1 transition-colors"
                title="تصدير كملف نصي"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تصدير .txt</span>
              </button>
            </div>
          </div>

          {/* Validation Status & Unclear Tokens Alert */}
          {validationReport && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs p-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-2">
                  <ShieldCheck className={`w-4 h-4 ${validationReport.clarityScore >= 80 ? 'text-emerald-500' : 'text-amber-500'}`} />
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    مؤشر وضوح الاستخراج: <span className="font-mono text-cyan-600 dark:text-cyan-400">{validationReport.clarityScore}%</span>
                  </span>
                </div>
                {validationReport.unclearCount > 0 ? (
                  <button
                    onClick={() => setShowValidationReview(!showValidationReview)}
                    className="px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-xl font-bold text-[11px] flex items-center gap-1 transition-colors"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{validationReport.unclearCount} كلمة غير واضحة (مراجعة)</span>
                  </button>
                ) : (
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-lg flex items-center gap-1">
                    <Check className="w-3 h-3" />
                    <span>نص نقي وخالي من التشويش</span>
                  </span>
                )}
              </div>

              {/* Collapsible Unclear Words Review Panel */}
              {showValidationReview && validationReport.unclearCount > 0 && (
                <div className="p-3 bg-amber-500/5 border border-amber-500/30 rounded-2xl space-y-2 animate-fadeIn text-xs">
                  <div className="flex items-center justify-between text-amber-700 dark:text-amber-300 font-bold">
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                      <span>الكلمات المرشحة للمراجعة اليدوية والتعديل:</span>
                    </span>
                    <button
                      onClick={() => setShowValidationReview(false)}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                    {validationReport.flaggedItems.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/50 text-[11px]"
                      >
                        <div className="flex items-center gap-2">
                          <code className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded font-mono font-bold text-rose-500">
                            {item.text}
                          </code>
                          <span className="text-slate-500 dark:text-slate-400">{item.flagReason}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {item.confidence > 0 ? `${item.confidence}% ثقة` : 'تشويش'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <textarea
            value={editableText}
            onChange={(e) => setEditableText(e.target.value)}
            placeholder="سيظهر النص المستخرج هنا فور اكتمال المسح..."
            rows={10}
            className="w-full flex-1 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-mono leading-relaxed outline-none focus:border-cyan-500 transition-colors resize-none select-all"
          />

          {/* Action Dispatcher Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
            <button
              onClick={() => onNavigateTo('image_translate', { customImage: imageSrc, fileName })}
              className="py-2.5 px-4 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white rounded-xl font-bold text-xs shadow-md shadow-cyan-600/20 flex items-center justify-center gap-1.5 transition-all"
            >
              <Layers className="w-4 h-4" />
              <span>فتح في مترجم الصور بالأسهم</span>
            </button>

            <button
              onClick={() => onNavigateTo('translate', { initialText: editableText })}
              className="py-2.5 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
            >
              <Languages className="w-4 h-4" />
              <span>إرسال للترجمة الطبية الفورية</span>
            </button>
          </div>

          <button
            onClick={handleSaveToLibrary}
            className="w-full py-2 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 text-slate-600 dark:text-slate-300 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors border border-slate-200 dark:border-slate-700"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            <span>حفظ المستند المستخرج في المكتبة</span>
          </button>

          {savedToast && (
            <div className="p-2 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs font-bold text-emerald-800 dark:text-emerald-200 text-center animate-fadeIn">
              ✅ تم حفظ المستند المستخرج في مكتبتك بنجاح!
            </div>
          )}
        </div>

      </div>

      {/* Extracted Medical Terms Cloud & Quick Lookup */}
      {extractedTerms.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs mb-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-violet-600" />
              <span>المصطلحات الطبية المعترف بها في هذا المستند ({extractedTerms.length}):</span>
            </h3>
            <span className="text-[11px] text-slate-400">انقر على أي مصطلح لعرض تعريفه وتفاصيله</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {extractedTerms.map((term, i) => (
              <div
                key={i}
                onClick={() => onNavigateTo('dictionary', { searchQuery: term.english })}
                className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 hover:bg-violet-50 dark:hover:bg-violet-950/40 border border-slate-200 dark:border-slate-800 hover:border-violet-300 transition-all cursor-pointer flex items-center justify-between"
              >
                <div>
                  <span className="font-bold text-slate-900 dark:text-white block font-mono text-xs">
                    {term.english}
                  </span>
                  <span className="text-[11px] text-violet-600 dark:text-violet-400 font-bold">
                    {term.arabic}
                  </span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium">
                  {term.domain}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Raw Extracted Text Modal (نافذة منبثقة مخصصة لعرض الـ raw text) */}
      {showRawTextModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs text-right animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    النص المستخرج من ML Kit (Raw Extracted Text)
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    النص الإنجليزي الكامل كما قرأه محرك التعرف الضوئي من الصورة بدقة
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowRawTextModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              
              {/* Quick Summary Pill */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200">
                <div className="flex items-center gap-3">
                  <span>عدد الكلمات: <strong>{result?.words.length || 0}</strong></span>
                  <span>•</span>
                  <span>السطور: <strong>{result?.lines.length || 0}</strong></span>
                  <span>•</span>
                  <span>نسبة الثقة: <strong>{result?.avgConfidence || 0}%</strong></span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-200 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200">
                  ML Kit Engine
                </span>
              </div>

              {/* Text Area */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    محتوى النص الكامل المستخرج (جاهز للنسخ):
                  </label>
                  <button
                    onClick={handleCopyModalRawText}
                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition-colors shadow-xs"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedModalText ? 'تم النسخ بنجاح!' : 'نسخ النص بالكامل'}</span>
                  </button>
                </div>
                <textarea
                  readOnly
                  value={result?.rawText || editableText || 'لا يوجد نص مستخرج في هذه الصورة.'}
                  rows={10}
                  className="w-full p-4 bg-slate-950 text-emerald-400 font-mono text-xs rounded-2xl border border-slate-800 focus:outline-none resize-none leading-relaxed select-all"
                />
              </div>

            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between">
              <button
                onClick={handleCopyModalRawText}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedModalText ? 'تم النسخ!' : 'نسخ إلى الحافظة'}</span>
              </button>

              <button
                onClick={() => setShowRawTextModal(false)}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs transition-colors"
              >
                إغلاق النافذة
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Full Diagnostics Modal (نافذة تفصيلية لتقرير مراحل المعالجة) */}
      {showDiagnosticsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs text-right animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <Activity className="w-5 h-5 text-cyan-600" />
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  سجل ومراحل تشخيص التعرف الضوئي (OCR Diagnostics Log)
                </h3>
              </div>
              <button
                onClick={() => setShowDiagnosticsModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-3 rounded-2xl bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-900">
                  <span className="text-[11px] text-cyan-600 font-bold block">إجمالي الكلمات:</span>
                  <span className="text-xl font-black text-cyan-900 dark:text-cyan-200 font-mono">{result?.words.length || 0}</span>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900">
                  <span className="text-[11px] text-emerald-600 font-bold block">السطور المكتشفة:</span>
                  <span className="text-xl font-black text-emerald-900 dark:text-emerald-200 font-mono">{result?.lines.length || 0}</span>
                </div>
                <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900">
                  <span className="text-[11px] text-amber-600 font-bold block">متوسط الثقة:</span>
                  <span className="text-xl font-black text-amber-900 dark:text-amber-200 font-mono">{result?.avgConfidence || 0}%</span>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  سجل المراحل التفصيلي:
                </label>
                <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  {result?.diagnosticLog?.map((log, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="text-cyan-500 font-bold">›</span>
                      <span>{log}</span>
                    </div>
                  )) || <div>لا توجد سجلات مسجلة بعد.</div>}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex justify-end">
              <button
                onClick={() => setShowDiagnosticsModal(false)}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs"
              >
                إغلاق
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Server Text & Diagnostic Viewer Modal (عارض نصوص الخادم ومنطق التشخيص) */}
      <ServerTextViewerModal
        isOpen={showServerTextViewer}
        onClose={() => setShowServerTextViewer(false)}
        result={result}
        rawDiagnostics={rawDiagnostic}
        imageSrc={imageSrc}
        onReRunServerOCR={() => executeOCR(imageSrc, true)}
        isProcessing={isScanning}
      />

      {/* Smart Image Enhancement Modal (فلتر معالجة الصور الذكي) */}
      {showEnhanceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-fadeIn text-right">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col relative text-slate-800 dark:text-slate-100">
            
            <div className="p-4 sm:p-5 bg-gradient-to-r from-violet-900 via-purple-900 to-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-violet-500/20 text-violet-300 border border-violet-500/30">
                  <Sliders className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-base font-black">فلتر معالجة الصور الذكي (Smart Image Enhancement)</h3>
                  <p className="text-xs text-violet-200">تحسين تباين الصور الطبية والملازم الممسوحة ضوئياً قبل مسح النصوص.</p>
                </div>
              </div>
              <button onClick={() => setShowEnhanceModal(false)} className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Toggle 1: Contrast & Sharpen */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">زيادة التباين وشحذ الحروف (Contrast & Sharpening)</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">يزيد وضوح الحروف الباهتة ويفصل النصوص عن الخلفية.</div>
                </div>
                <button
                  onClick={() => setContrastBoost(!contrastBoost)}
                  className={`w-12 h-7 rounded-full transition-colors relative p-1 ${contrastBoost ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-700'}`}
                >
                  <div className={`w-5 h-5 rounded-full bg-white transition-transform ${contrastBoost ? 'translate-x-0' : '-translate-x-5'}`} />
                </button>
              </div>

              {/* Toggle 2: Binarize / Otsu Thresholding */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">التجزئة الثنائية التكيفية (Adaptive Thresholding)</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">تحويل المستند إلى أبيض وأسود عالي النقاء لإزالة الشوائب والظلال.</div>
                </div>
                <button
                  onClick={() => setBinarize(!binarize)}
                  className={`w-12 h-7 rounded-full transition-colors relative p-1 ${binarize ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-700'}`}
                >
                  <div className={`w-5 h-5 rounded-full bg-white transition-transform ${binarize ? 'translate-x-0' : '-translate-x-5'}`} />
                </button>
              </div>

              {/* Image Preview Thumbnail */}
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 text-center space-y-2">
                <div className="text-[11px] text-slate-400 font-bold">معاينة الصورة الحالية:</div>
                <div className="relative h-44 rounded-xl overflow-hidden bg-black flex items-center justify-center">
                  <img src={imageSrc} alt="Preview" className="max-h-full max-w-full object-contain filter contrast-125" />
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <button
                onClick={() => {
                  setShowEnhanceModal(false);
                  executeOCR(imageSrc, true);
                }}
                className="flex-1 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-bold text-xs shadow-md shadow-violet-600/30 flex items-center justify-center gap-1.5 transition-all"
              >
                <RefreshCw className="w-4 h-4" />
                <span>تطبيق الفلتر وإعادة مسح النصوص (Apply & Re-Scan)</span>
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
