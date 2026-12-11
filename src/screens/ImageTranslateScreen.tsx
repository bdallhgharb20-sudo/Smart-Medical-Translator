import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  Camera,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Eye,
  EyeOff,
  Palette,
  Type,
  Download,
  Share2,
  Sparkles,
  Move,
  PlusCircle,
  Trash2,
  Check,
  Stethoscope,
  Maximize2,
  Layers,
  AlertTriangle,
  FileText,
  Sliders,
  CheckCircle2,
  ArrowRight,
  Info,
  Activity,
  Terminal,
  Copy,
  RefreshCw,
  Plus,
  HelpCircle,
  X,
  Server,
  Crop
} from 'lucide-react';
import { ImageAnnotationBox, AppConnectivityMode } from '../types';
import { localOCRService, SampleMedicalImage } from '../core/ocr/LocalOCRService';
import { realOCRService, OCRProcessingResult, OCRWordResult, OCRRawDiagnostics } from '../core/ocr/RealOCRService';
import { ExportManager } from '../core/export/ExportManager';
import { libraryStorage } from '../core/storage/LibraryStorage';
import { dictionaryService } from '../core/dictionary/DictionaryService';
import { translationLayoutEngine } from '../core/layout/TranslationLayoutEngine';
import {
  aiSettingsService,
  ARABIC_TRANSLATION_COLORS,
  getArabicContrastStyle
} from '../core/ai/AISettingsService';
import { aiProviderManager } from '../core/ai/AIProviderManager';
import { ArabicTranslationAppearanceControls } from '../components/ArabicTranslationAppearanceControls';
import { memoryManager } from '../core/device/MemoryManager';
import { ServerTextViewerModal } from '../components/ServerTextViewerModal';
import { LiveCameraModal } from '../components/LiveCameraModal';
import { ImageCropModal } from '../components/ImageCropModal';
import { extractPdfPageVisualAndWords, mergeVectorAndDiagramWords } from '../core/ocr/pdfPageWordExtractor';
import { layoutArabicBandSlots } from '../core/layout/PdfInterlinearBandLayout';
import * as pdfjsLib from 'pdfjs-dist';

if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
}

interface ImageTranslateScreenProps {
  connectivity: AppConnectivityMode;
  initialCustomImage?: string;
  initialFileName?: string;
  jobId?: string;
  onNavigateTo: (screenKey: string, payload?: any) => void;
}

export const ImageTranslateScreen: React.FC<ImageTranslateScreenProps> = ({
  connectivity,
  initialCustomImage,
  initialFileName,
  jobId,
  onNavigateTo
}) => {
  const sampleDiagrams = localOCRService.getSampleDiagrams();
  const [selectedPresetId, setSelectedPresetId] = useState<string>('');

  // Image source
  const [currentImageSrc, setCurrentImageSrc] = useState<string>(
    initialCustomImage || sampleDiagrams[0].svgDataUri
  );
  const [fileName, setFileName] = useState<string>(
    initialFileName || 'CBC_Lab_Report.png'
  );

  // Annotations & OCR result
  const [annotations, setAnnotations] = useState<ImageAnnotationBox[]>([]);
  const [rawWords, setRawWords] = useState<OCRWordResult[]>([]);
  const [rawOcrText, setRawOcrText] = useState<string>('');
  const [ocrLinesCount, setOcrLinesCount] = useState<number>(0);
  const [avgConfidence, setAvgConfidence] = useState<number>(0);
  const [appliedPasses, setAppliedPasses] = useState<string[]>([]);
  const [diagnosticLog, setDiagnosticLog] = useState<string[]>([]);

  const [stats, setStats] = useState<{ total: number; translated: number; unclear: number }>({
    total: 0,
    translated: 0,
    unclear: 0
  });

  // OCR Processing State
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [ocrProgress, setOcrProgress] = useState<number>(0);
  const [ocrStatusText, setOcrStatusText] = useState<string>('');
  const [hasScanned, setHasScanned] = useState<boolean>(false);

  // Modals & Panels
  const [showDiagnosticsModal, setShowDiagnosticsModal] = useState<boolean>(false);
  const [showManualAddModal, setShowManualAddModal] = useState<boolean>(false);
  const [showServerTextViewer, setShowServerTextViewer] = useState<boolean>(false);
  const [rawDiagnostics, setRawDiagnostics] = useState<OCRRawDiagnostics | null>(null);
  const [lastOcrResult, setLastOcrResult] = useState<OCRProcessingResult | null>(null);

  // Manual Add Form
  const [manualEnglishText, setManualEnglishText] = useState<string>('');
  const [manualArabicText, setManualArabicText] = useState<string>('');
  const [manualDomain, setManualDomain] = useState<string>('طبي عام');

  // View & Mode controls (Default to 'educational' word-by-word interlinear mode preserving original diagrams)
  const [translationMode, setTranslationMode] = useState<'words' | 'phrases' | 'educational'>('educational');
  const [displayView, setDisplayView] = useState<'overlay' | 'original' | 'split'>('overlay');
  const [splitSliderPos, setSplitSliderPos] = useState<number>(50); // percentage 0-100
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [activeColor, setActiveColor] = useState<string>(() => aiSettingsService.getPreferences().arabicColor);
  const [fontSize, setFontSize] = useState<number>(() => aiSettingsService.getPreferences().arabicFontSize);
  const [arrowThickness, setArrowThickness] = useState<number>(3);
  const [selectedBoxId, setSelectedBoxId] = useState<string | null>(null);
  const [showWordUnderlines, setShowWordUnderlines] = useState<boolean>(false);

  useEffect(() => {
    return aiSettingsService.subscribePreferences((p) => {
      setActiveColor(p.arabicColor);
      setFontSize(p.arabicFontSize);
    });
  }, []);

  // Dragging state
  const [draggingId, setDraggingId] = useState<string | null>(null);

  // Notifications
  const [savedSuccessToast, setSavedSuccessToast] = useState<boolean>(false);
  const [copiedReportToast, setCopiedReportToast] = useState<boolean>(false);
  const [copiedRawTextToast, setCopiedRawTextToast] = useState<boolean>(false);

  const [isLiveCameraOpen, setIsLiveCameraOpen] = useState<boolean>(false);
  const [isCropModalOpen, setIsCropModalOpen] = useState<boolean>(false);
  const [pendingCropSrc, setPendingCropSrc] = useState<string>('');

  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [renderedImgSize, setRenderedImgSize] = useState<{ width: number; height: number }>({ width: 800, height: 560 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setRenderedImgSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [currentImageSrc, zoomLevel]);

  // Run OCR on mount or when a new image/job is provided
  useEffect(() => {
    const targetSrc = initialCustomImage || currentImageSrc;
    if (initialCustomImage) {
      setCurrentImageSrc(initialCustomImage);
      if (initialFileName) setFileName(initialFileName);
      setSelectedPresetId('');
    }
    setAnnotations([]);
    setRawWords([]);
    setRawOcrText('');
    setRawDiagnostics(null);
    setLastOcrResult(null);
    setHasScanned(false);
    runOCR(targetSrc, translationMode, false);
  }, [initialCustomImage, jobId]);

  const runOCR = async (src: string, mode: 'words' | 'phrases' | 'educational', forceMultiPass = false) => {
    setIsProcessing(true);
    setOcrProgress(10);
    setOcrStatusText('جاري تهيئة محرك OCR وفحص أبعاد الصورة الأصلية...');
    setRawDiagnostics(null);

    try {
      const result: OCRProcessingResult = await realOCRService.recognizeImage(
        src,
        mode,
        (progress, text) => {
          setOcrProgress(progress);
          setOcrStatusText(text);
        },
        {
          forceMultiPass,
          connectivity,
          onRawDiagnostic: (diag) => setRawDiagnostics(diag)
        }
      );

      setLastOcrResult(result);
      if (result.rawDiagnostics) {
        setRawDiagnostics(result.rawDiagnostics);
      }

      // In Online mode: refine unresolved OCR tokens (or phrase mode) with strict anti-hallucination barrier & quota cooldown guard
      let finalAnnotations = result.annotations;
      if (
        connectivity === 'online' &&
        !aiSettingsService.getConfig().preferOffline &&
        !aiSettingsService.isCloudTemporarilyLimited() &&
        result.words.length > 0
      ) {
        const tokensToVerify =
          mode === 'phrases'
            ? result.annotations.map(a => a.text).slice(0, 60)
            : Array.from(
                new Set(
                  result.annotations
                    .filter(a => {
                      const t = (a.text || '').trim();
                      const ar = (a.arabicText || '').trim();
                      return /[a-zA-Z]/.test(t) && (!ar || ar === '—' || ar.toLowerCase() === t.toLowerCase());
                    })
                    .map(a => a.text)
                )
              ).slice(0, 60);

        if (tokensToVerify.length > 0) {
          setOcrStatusText('جاري التدقيق الطبي السحابي عبر الذكاء الاصطناعي مع منع الهلوسة...');
          try {
            const { ok, json } = await aiProviderManager.executeAIProcess({
              action: 'translate_ocr_tokens',
              tokens: tokensToVerify,
              model: aiSettingsService.getModel()
            });

            if (ok) {
              if (json.success && json.data?.translations && Array.isArray(json.data.translations)) {
                // STRICT ANTI-HALLUCINATION BARRIER:
                // Only keep items whose source exactly matches one of our OCR tokens
                const verifiedMap = new Map<string, any>();
                json.data.translations.forEach((t: any) => {
                  if (t.source && tokensToVerify.some(tk => tk.toLowerCase().trim() === t.source.toLowerCase().trim())) {
                    verifiedMap.set(t.source.toLowerCase().trim(), t);
                  }
                });

                // Merge verified translations into annotations (keep compact word glosses directly under words even in educational mode so drawings stay unobstructed)
                finalAnnotations = finalAnnotations.map(ann => {
                  const verified = verifiedMap.get(ann.text.toLowerCase().trim());
                  if (verified && verified.translation) {
                    const cleanTrans = mode !== 'phrases'
                      ? String(verified.translation)
                          .replace(/\([A-Za-z0-9\s\-+/]+\)/g, '')
                          .split('/')[0]
                          .split('،')[0]
                          .trim()
                      : verified.translation;
                    return {
                      ...ann,
                      arabicText: cleanTrans || ann.arabicText,
                      domain: verified.domain || ann.domain,
                      explanation: verified.explanation || ann.explanation
                    };
                  }
                  return ann;
                });
              }
            }
          } catch (aiErr) {
            console.warn('AI refinement skipped, falling back to local clinical dictionary:', aiErr);
          }
        }
      }

      setRawWords(result.words);
      setRawOcrText(result.rawText);
      setOcrLinesCount(result.lines.length);
      setAvgConfidence(result.avgConfidence);
      setAppliedPasses(result.appliedPasses);
      setDiagnosticLog(result.diagnosticLog);
      setAnnotations(finalAnnotations);
      setStats({
        total: result.totalDetected,
        translated: finalAnnotations.filter(a => a.arabicText && !a.arabicText.includes('مراجعة') && !a.arabicText.includes('غير واضح')).length,
        unclear: result.unclearCount
      });
      setHasScanned(true);

      if (finalAnnotations.length > 0) {
        setSelectedBoxId(finalAnnotations[0].id);
      } else {
        setSelectedBoxId(null);
      }
    } catch (err) {
      console.warn('OCR error:', err);
    } finally {
      setIsProcessing(false);
      setOcrProgress(100);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFileName(file.name);
    setSelectedPresetId('');
    setAnnotations([]);
    setRawWords([]);
    setRawOcrText('');
    setHasScanned(false);
    setLastOcrResult(null);

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      setIsProcessing(true);
      setOcrStatusText('جاري فحص صفحات ملف PDF وتحضير الترجمة التعليمية كلمة بكلمة...');
      try {
        const buffer = await file.arrayBuffer();
        const pdfDoc = await pdfjsLib.getDocument({ data: buffer }).promise;
        const totalPages = pdfDoc.numPages;
        try {
          if (totalPages > 1) {
            // للملازم متعددة الصفحات: الانتقال مباشرة لمحول ومترجم PDF الكامل للحفاظ على كافة الصفحات والرسومات
            memoryManager.cleanupPdfDoc(pdfDoc);
            setIsProcessing(false);
            onNavigateTo('document_translate', {
              fileName: file.name,
              fileType: 'pdf',
              rawBuffer: buffer,
              jobId: `pdf_img_${Date.now()}`
            });
            return;
          }

          const page = await pdfDoc.getPage(1);
          try {
            const extracted = await extractPdfPageVisualAndWords(page, 1);
            if (!extracted.imageDataUrl) {
              throw new Error('تعذر استخراج صورة صفحة PDF.');
            }
            setCurrentImageSrc(extracted.imageDataUrl);
            setOcrProgress(45);
            setOcrStatusText('جاري فحص التسميات داخل الرسومات والمخططات وربطها بالترجمة الحمراء...');

            const ocrResult = await realOCRService.recognizeImage(
              extracted.imageDataUrl,
              translationMode,
              (progress, text) => {
                setOcrProgress(Math.max(45, progress));
                setOcrStatusText(text);
              },
              {
                forceMultiPass: true,
                onRawDiagnostic: (diag) => setRawDiagnostics(diag)
              }
            );

            const mergedWords = extracted.vectorWords.length > 0
              ? mergeVectorAndDiagramWords(extracted.vectorWords, ocrResult.words)
              : ocrResult.words;

            const finalAnnotations = extracted.vectorWords.length > 0
              ? realOCRService.bindWordsToRedInterlinearLayers(
                  mergedWords,
                  translationMode,
                  extracted.renderWidth || 1200
                )
              : ocrResult.annotations;

            setLastOcrResult(ocrResult);
            setRawWords(mergedWords);
            setRawOcrText(extracted.originalText || ocrResult.rawText);
            setOcrLinesCount(ocrResult.lines.length);
            setAvgConfidence(extracted.vectorWords.length > 0 ? 99 : ocrResult.avgConfidence);
            setAppliedPasses(
              extracted.vectorWords.length > 0
                ? ['PDF Vector Text Layer', ...ocrResult.appliedPasses]
                : ocrResult.appliedPasses
            );
            setDiagnosticLog(ocrResult.diagnosticLog);
            setAnnotations(finalAnnotations);
            setStats({
              total: mergedWords.length || ocrResult.totalDetected,
              translated: finalAnnotations.filter(a => a.arabicText && !a.arabicText.includes('مراجعة') && !a.arabicText.includes('غير واضح')).length,
              unclear: ocrResult.unclearCount
            });
            setHasScanned(true);
            setSelectedBoxId(finalAnnotations.length > 0 ? finalAnnotations[0].id : null);
            setIsProcessing(false);
            setOcrProgress(100);
          } finally {
            memoryManager.cleanupPdfPage(page);
          }
        } finally {
          memoryManager.cleanupPdfDoc(pdfDoc);
        }
      } catch (pdfErr) {
        console.warn('PDF image extraction error:', pdfErr);
        setIsProcessing(false);
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const data = reader.result as string;
      setPendingCropSrc(data);
      setIsCropModalOpen(true);
    };
    reader.readAsDataURL(file);
  };

  const handleSelectPreset = (preset: SampleMedicalImage) => {
    setSelectedPresetId(preset.id);
    setFileName(preset.title);
    setAnnotations([]);
    setRawWords([]);
    setRawOcrText('');
    setHasScanned(false);
    setLastOcrResult(null);
    setCurrentImageSrc(preset.svgDataUri);
    runOCR(preset.svgDataUri, translationMode, false);
  };

  const handleChangeMode = (newMode: 'words' | 'phrases' | 'educational') => {
    setTranslationMode(newMode);
    runOCR(currentImageSrc, newMode, false);
  };

  const handleTriggerDeepScan = () => {
    runOCR(currentImageSrc, translationMode, true);
  };

  // Unified Pointer Dragging handling (Touch & Mouse)
  const handlePointerDown = (id: string, e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setDraggingId(id);
    setSelectedBoxId(id);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingId || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(2, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(2, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100));

    setAnnotations(prev =>
      prev.map(ann =>
        ann.id === draggingId
          ? {
              ...ann,
              calloutPos: { x, y },
              needsLeaderLine: ann.displayStyle === 'interlinear' ? false : true
            }
          : ann
      )
    );
  };

  const handlePointerUp = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (e) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {}
    }
    setDraggingId(null);
  };

  // Update annotation field
  const handleUpdateAnnotation = (id: string, updates: Partial<ImageAnnotationBox>) => {
    setAnnotations(prev => prev.map(a => (a.id === id ? { ...a, ...updates } : a)));
  };

  // Delete annotation
  const handleDeleteAnnotation = (id: string) => {
    setAnnotations(prev => prev.filter(a => a.id !== id));
    if (selectedBoxId === id) setSelectedBoxId(null);
  };

  // Add manual word annotation
  const handleAddManualAnnotation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualEnglishText.trim()) return;

    let ar = manualArabicText.trim();
    if (!ar) {
      const match = dictionaryService.searchTerm(manualEnglishText.trim());
      ar = match ? match.arabic : manualEnglishText.trim();
    }

    const newId = `manual-box-${Date.now()}`;
    const newBox: ImageAnnotationBox = {
      id: newId,
      text: manualEnglishText.trim(),
      arabicText: ar,
      box: {
        x: 35,
        y: 35,
        width: 15,
        height: 6
      },
      calloutPos: {
        x: 15,
        y: 40
      },
      domain: manualDomain,
      color: activeColor,
      visible: true,
      confidence: 100
    };

    setAnnotations(prev => [...prev, newBox]);
    setSelectedBoxId(newId);
    setManualEnglishText('');
    setManualArabicText('');
    setShowManualAddModal(false);
  };

  // Export current annotated image as PNG preserving original natural aspect ratio
  const handleExportAnnotatedImage = () => {
    if (!containerRef.current) return;
    const baseImg = new Image();
    baseImg.crossOrigin = 'anonymous';
    baseImg.onload = () => {
      const natW = baseImg.naturalWidth || 1600;
      const natH = baseImg.naturalHeight || 1200;
      const maxDim = 2000;
      const scaleUp = Math.min(maxDim / Math.max(natW, natH), Math.max(1, 1400 / Math.max(natW, natH)));
      const targetW = Math.max(400, Math.round(natW * scaleUp));
      const targetH = Math.max(300, Math.round(natH * scaleUp));
      const uiScale = targetW / 1000;

      const overflowInterlinear = displayView !== 'original'
        ? annotations.filter((ann) => {
            if (!ann.visible) return false;
            const gloss = (ann.arabicText || '').trim();
            if (!gloss || gloss === ann.text.trim()) return false;
            const isInterlinear = ann.displayStyle === 'interlinear' && !ann.needsLeaderLine;
            return isInterlinear && ann.fitsInOriginalGap === false;
          })
        : [];

      const canvas = document.createElement('canvas');
      const measureCtx = canvas.getContext('2d');
      const overflowStripLayout = overflowInterlinear.length > 0
        ? layoutArabicBandSlots(overflowInterlinear, targetW, fontSize, 18, measureCtx)
        : null;
      const stripHeaderH = overflowStripLayout && overflowStripLayout.slots.length > 0 ? Math.round(28 * uiScale) : 0;
      const extraBottomH = overflowStripLayout && overflowStripLayout.slots.length > 0
        ? stripHeaderH + overflowStripLayout.totalBandHeightPx + 14
        : 0;

      canvas.width = targetW;
      canvas.height = targetH + extraBottomH;
      const ctx = measureCtx;
      if (!ctx) return;

      // 1. Draw original base image with exact aspect ratio
      ctx.drawImage(baseImg, 0, 0, targetW, targetH);

      if (displayView !== 'original') {
        annotations.forEach(ann => {
          if (!ann.visible) return;
          const gloss = (ann.arabicText || '').trim();
          if (!gloss || gloss === ann.text.trim()) return;

          ctx.save();
          const color = ann.color || activeColor;
          const bx = (ann.box.x / 100) * targetW;
          const by = (ann.box.y / 100) * targetH;
          const bw = (ann.box.width / 100) * targetW;
          const bh = (ann.box.height / 100) * targetH;
          const underlineY = by + bh;
          const originPxX = bx + bw / 2;
          const originPxY = by + bh / 2;
          const calloutPxX = (ann.calloutPos.x / 100) * targetW;
          const calloutPxY = (ann.calloutPos.y / 100) * targetH;
          const isInterlinear = ann.displayStyle === 'interlinear' && !ann.needsLeaderLine;

          if (isInterlinear && ann.fitsInOriginalGap === false) {
            ctx.restore();
            return;
          }

          // Red underline directly below the original English word (only when explicitly toggled or not interlinear)
          if (!isInterlinear || showWordUnderlines) {
            ctx.strokeStyle = color;
            ctx.lineWidth = Math.max(1.8, 2.2 * uiScale);
            ctx.beginPath();
            ctx.moveTo(bx, underlineY);
            ctx.lineTo(bx + bw, underlineY);
            ctx.stroke();
          }

          if (isInterlinear) {
            const contrast = getArabicContrastStyle(color, true);
            const fontPx = Math.max(
              9,
              Math.min(Math.floor(bh * 0.72), Math.round(fontSize * 0.56 * uiScale))
            );
            ctx.font = `bold ${fontPx}px "Noto Sans Arabic", Cairo, Arial, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.direction = 'rtl';
            if (contrast.isLight) {
              const tm = ctx.measureText(gloss);
              const padX = Math.max(3, Math.round(fontPx * 0.25));
              const padY = Math.max(2, Math.round(fontPx * 0.2));
              ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
              ctx.beginPath();
              ctx.roundRect(
                calloutPxX - tm.width / 2 - padX,
                calloutPxY - fontPx * 0.65 - padY,
                tm.width + padX * 2,
                fontPx * 1.3 + padY * 2,
                4
              );
              ctx.fill();
            }
            ctx.fillStyle = color;
            ctx.fillText(gloss, calloutPxX, calloutPxY);
            ctx.restore();
          } else {
            ctx.strokeStyle = color;
            ctx.lineWidth = Math.max(2, arrowThickness * uiScale);
            ctx.beginPath();
            ctx.moveTo(originPxX, originPxY);
            ctx.lineTo(calloutPxX, calloutPxY);
            ctx.stroke();

            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(originPxX, originPxY, Math.max(4, 5 * uiScale), 0, Math.PI * 2);
            ctx.fill();

            const text = ann.arabicText;
            const contrast = getArabicContrastStyle(color, true);
            const fontPx = Math.max(14, Math.round(fontSize * 0.95 * uiScale));
            ctx.font = `bold ${fontPx}px "Noto Sans Arabic", Cairo, sans-serif`;
            const textMetrics = ctx.measureText(text);
            const badgeW = textMetrics.width + Math.round(28 * uiScale);
            const badgeH = Math.round(fontPx * 1.9);

            ctx.fillStyle = contrast.isLight ? '#0f172a' : '#ffffff';
            ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
            ctx.shadowBlur = 6;
            ctx.beginPath();
            ctx.roundRect(calloutPxX - badgeW / 2, calloutPxY - badgeH / 2, badgeW, badgeH, 8);
            ctx.fill();

            ctx.strokeStyle = color;
            ctx.lineWidth = Math.max(2, 2 * uiScale);
            ctx.stroke();

            ctx.shadowBlur = 0;
            ctx.fillStyle = color;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, calloutPxX, calloutPxY);
            ctx.restore();
          }
        });

        // Paint independent white bottom strip for dense/overflow interlinear items
        if (overflowStripLayout && overflowStripLayout.slots.length > 0) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, targetH, targetW, extraBottomH);
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, targetH);
          ctx.lineTo(targetW, targetH);
          ctx.stroke();

          const contrast = getArabicContrastStyle(activeColor, false);
          for (const slot of overflowStripLayout.slots) {
            const centerX = (slot.centerXPct / 100) * targetW;
            const labelText = `${slot.displayText}`;
            const topCenterY =
              targetH +
              stripHeaderH +
              2 +
              slot.subRow * overflowStripLayout.subRowHeightPx +
              Math.round(overflowStripLayout.subRowHeightPx / 2);

            ctx.save();
            ctx.font = `bold ${overflowStripLayout.effectiveFontPx}px "Noto Sans Arabic", Cairo, Arial, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.direction = 'rtl';
            if (contrast.isLight) {
              const tm = ctx.measureText(labelText);
              const px = Math.max(4, Math.round(overflowStripLayout.effectiveFontPx * 0.25));
              const py = Math.max(2, Math.round(overflowStripLayout.effectiveFontPx * 0.2));
              ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
              ctx.beginPath();
              ctx.roundRect(
                centerX - tm.width / 2 - px,
                topCenterY - overflowStripLayout.effectiveFontPx * 0.65 - py,
                tm.width + px * 2,
                overflowStripLayout.effectiveFontPx * 1.3 + py * 2,
                4
              );
              ctx.fill();
            }
            ctx.fillStyle = activeColor;
            ctx.fillText(labelText, centerX, topCenterY);
            ctx.restore();
          }
        }
      }

      const exportUrl = canvas.toDataURL('image/png');
      memoryManager.releaseCanvas(canvas);
      const link = document.createElement('a');
      link.href = exportUrl;
      link.download = `Annotated_${fileName.replace(/\.[^/.]+$/, '')}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };
    baseImg.src = currentImageSrc;
  };

  // Export printable layered PDF keeping untouched Original Image Layer + Red Translation Layer
  const handleExportLayeredPDF = async () => {
    if (!currentImageSrc) return;
    await ExportManager.exportLayeredPagesPDF({
      title: fileName.replace(/\.[^/.]+$/, ''),
      defaultColor: activeColor || '#FF0000',
      arabicFontSize: fontSize || 20,
      includeWordUnderlines: showWordUnderlines,
      pages: [
        {
          pageNumber: 1,
          imageDataUrl: currentImageSrc,
          annotations: displayView === 'original' ? [] : annotations,
          originalText: rawOcrText
        }
      ],
      includeAppendix: translationMode === 'educational' && annotations.length > 0
    });
  };

  // Save annotated diagram to Library
  const handleSaveToLibrary = () => {
    libraryStorage.addItem({
      type: 'image',
      title: fileName,
      sourceLang: 'en',
      status: 'completed',
      progressPercent: 100,
      category: 'ترجمة الصور والمخططات',
      originalContent: annotations.map(a => a.text).join(', '),
      translatedContent: annotations.map(a => `${a.text} ➔ ${a.arabicText} (${a.domain})`).join('\n'),
      summary: `تم استخراج ${annotations.length} مصطلح طبي بواسطة محرك OCR مع منع الهلوسة.`,
      isFavorite: true
    });

    setSavedSuccessToast(true);
    setTimeout(() => setSavedSuccessToast(false), 3000);
  };

  // Copy structured text report
  const handleCopyTextReport = () => {
    let report = `تقرير الترجمة الطبية للمخطط: ${fileName}\n`;
    report += `المصدر: محرك OCR الطبي مع منع الهلوسة (Anti-Hallucination)\n`;
    report += `إجمالي المصطلحات المكتشفة: ${annotations.length}\n`;
    report += `متوسط ثقة OCR: ${avgConfidence}%\n`;
    report += `=========================================\n\n`;

    annotations.forEach((ann, i) => {
      report += `${i + 1}. [${ann.text}] ➔ ${ann.arabicText}\n`;
      report += `   التخصص: ${ann.domain || 'طبي عام'}\n`;
      if (ann.confidence) report += `   مستوى دقة OCR: ${ann.confidence}%\n`;
      if (ann.explanation) report += `   الشرح: ${ann.explanation}\n`;
      report += `\n`;
    });

    if (rawOcrText) {
      report += `\nالنص الخام الكامل المستخرج بواسطة OCR:\n"""\n${rawOcrText}\n"""\n`;
    }

    navigator.clipboard.writeText(report);
    setCopiedReportToast(true);
    setTimeout(() => setCopiedReportToast(false), 2500);
  };

  const handleCopyRawText = () => {
    if (!rawOcrText) return;
    navigator.clipboard.writeText(rawOcrText);
    setCopiedRawTextToast(true);
    setTimeout(() => setCopiedRawTextToast(false), 2000);
  };

  const activeBox = annotations.find(a => a.id === selectedBoxId);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6" onPointerUp={() => handlePointerUp()}>
      
      {/* Hidden file inputs without capture="environment" to avoid mobile crash */}
      <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept="image/*,.pdf" className="hidden" />
      <input type="file" ref={cameraInputRef} onChange={handleFileUpload} accept="image/*" className="hidden" />

      {/* In-App Live Camera Modal */}
      <LiveCameraModal
        isOpen={isLiveCameraOpen}
        onClose={() => setIsLiveCameraOpen(false)}
        onCapture={(dataUrl) => {
          setFileName(`لقطة_الكاميرا_${new Date().toLocaleTimeString('ar-EG')}.png`);
          setSelectedPresetId('');
          setPendingCropSrc(dataUrl);
          setIsCropModalOpen(true);
        }}
        title="كاميرا ترجمة المخططات والصور الطبية"
      />

      {/* Interactive Crop / Full-Image Scan Modal */}
      <ImageCropModal
        isOpen={isCropModalOpen}
        imageSrc={pendingCropSrc || currentImageSrc}
        onClose={() => {
          setIsCropModalOpen(false);
          setPendingCropSrc('');
        }}
        onConfirm={(finalDataUrl) => {
          setIsCropModalOpen(false);
          setPendingCropSrc('');
          setAnnotations([]);
          setRawWords([]);
          setRawOcrText('');
          setHasScanned(false);
          setLastOcrResult(null);
          setCurrentImageSrc(finalDataUrl);
          runOCR(finalDataUrl, translationMode, false);
        }}
      />

      {/* Top Banner & Anti-Hallucination Assurance */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs mb-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-xs font-bold mb-1.5 border border-blue-200 dark:border-blue-900">
            <Stethoscope className="w-3.5 h-3.5 text-blue-600" />
            <span>نظام OCR الطبي متعدد المراحل (Multi-Pass High-Res Engine)</span>
          </div>
          <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
            ترجمة الصور والرسومات والصفحات الطبية كلمة بكلمة
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
            ترجمة تعليمية كلمة بكلمة باللون الأحمر (#FF0000) تحت كل مصطلح وفوق الرسومات والمخططات دون تغيير الأصل أو تصغير الرسم، مع منع الهلوسة.
          </p>
        </div>

        {/* Upload & Camera Buttons */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs shadow-md shadow-blue-600/20 flex items-center gap-1.5 transition-all"
          >
            <Upload className="w-4 h-4" />
            <span>رفع صورة أو ملف PDF</span>
          </button>

          <button
            onClick={() => setIsLiveCameraOpen(true)}
            className="px-3.5 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-cyan-600/20"
          >
            <Camera className="w-4 h-4" />
            <span>الكاميرا المباشرة</span>
          </button>

          <button
            onClick={() => setShowServerTextViewer(true)}
            className="px-3.5 py-2.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-blue-600/25"
          >
            <Server className="w-4 h-4" />
            <span>عارض نصوص الخادم والتشخيص</span>
          </button>

          <button
            onClick={() => setShowDiagnosticsModal(true)}
            className="px-3.5 py-2.5 bg-violet-50 dark:bg-violet-950/60 hover:bg-violet-100 text-violet-700 dark:text-violet-300 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors border border-violet-200 dark:border-violet-800"
          >
            <Activity className="w-4 h-4 text-violet-600" />
            <span>تقرير تشخيص OCR</span>
          </button>
        </div>
      </div>

      {/* Preset Test Case Selector */}
      <div className="bg-slate-50 dark:bg-slate-900/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 mb-5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-blue-500" />
            <span>نماذج اختبار حقيقية للتحقق من دقة OCR ومنع الهلوسة:</span>
          </span>
          <span className="text-[11px] text-slate-400">اختر نموذجاً أو ارفع صورتك الخاصة</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {sampleDiagrams.map(preset => (
            <button
              key={preset.id}
              onClick={() => handleSelectPreset(preset)}
              className={`p-2.5 rounded-xl border text-right transition-all text-xs font-bold ${
                selectedPresetId === preset.id
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100'
              }`}
            >
              <span className="block truncate">{preset.title}</span>
              <span className={`text-[10px] block mt-0.5 ${selectedPresetId === preset.id ? 'text-blue-100' : 'text-slate-400'}`}>
                {preset.category}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Real OCR Live Diagnostics Summary Strip */}
      <div className="bg-slate-900 text-white p-3.5 rounded-2xl shadow-sm mb-5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white/10 rounded-xl font-bold">
            <Activity className="w-4 h-4 text-sky-400" />
            <span>الكلمات: <strong className="text-sky-300 font-mono text-sm">{stats.total}</strong></span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white/10 rounded-xl font-bold">
            <FileText className="w-4 h-4 text-emerald-400" />
            <span>السطور: <strong className="text-emerald-300 font-mono text-sm">{ocrLinesCount}</strong></span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white/10 rounded-xl font-bold">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>الثقة: <strong className="text-amber-300 font-mono text-sm">{avgConfidence}%</strong></span>
          </div>
          {appliedPasses.length > 0 && (
            <span className="text-[11px] text-slate-400 hidden md:inline">
              المراحل: {appliedPasses.join(' ➔ ')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleTriggerDeepScan}
            disabled={isProcessing}
            className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-xs"
            title="إعادة فحص الصورة بتطبيق كافة المرشحات المتقدمة وشحذ الحروف"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isProcessing ? 'animate-spin' : ''}`} />
            <span>مسح عميق محسن (Deep Scan)</span>
          </button>
          <button
            onClick={() => setShowDiagnosticsModal(true)}
            className="px-3 py-1.5 bg-white/15 hover:bg-white/25 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>عرض النص المستخرج</span>
          </button>
        </div>
      </div>

      {/* OCR Progress Bar */}
      {isProcessing && (
        <div className="mb-5 p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 animate-fadeIn">
          <div className="flex items-center justify-between text-xs font-bold text-blue-900 dark:text-blue-200 mb-2">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-blue-600 animate-spin" />
              <span>{ocrStatusText}</span>
            </span>
            <span>{ocrProgress}%</span>
          </div>
          <div className="w-full bg-blue-200 dark:bg-blue-900 h-2 rounded-full overflow-hidden">
            <div
              className="bg-blue-600 h-full transition-all duration-300 rounded-full"
              style={{ width: `${ocrProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Main Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        
        {/* Left 2 Cols: Interactive Canvas & Viewer */}
        <div className="lg:col-span-2 space-y-4">
          
          {/* Controls Bar */}
          <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            
            {/* View Mode: Overlay / Original / Split */}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                onClick={() => setDisplayView('overlay')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                  displayView === 'overlay'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                الترجمة والأسهم
              </button>
              <button
                onClick={() => setDisplayView('original')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                  displayView === 'original'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                الأصل فقط
              </button>
              <button
                onClick={() => setDisplayView('split')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                  displayView === 'split'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                مقارنة منقسمة
              </button>
            </div>

            {/* Translation Granularity: Words / Phrases / Educational */}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                onClick={() => handleChangeMode('words')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                  translationMode === 'words'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                كلمات
              </button>
              <button
                onClick={() => handleChangeMode('phrases')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                  translationMode === 'phrases'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                عبارات مركبة
              </button>
              <button
                onClick={() => handleChangeMode('educational')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                  translationMode === 'educational'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
                title="ترجمة كلمة بكلمة فوق الصورة والرسم مع عرض الشرح التعليمي لكل مصطلح بالأسفل"
              >
                كلمة بكلمة تعليمي
              </button>
            </div>

            {/* Crop, Appearance Quick Popover, Underline Toggle & Zoom Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              <ArabicTranslationAppearanceControls variant="popover" />
              <button
                onClick={() => {
                  setPendingCropSrc(currentImageSrc);
                  setIsCropModalOpen(true);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/60 hover:bg-red-100 text-red-700 dark:text-red-300 font-bold flex items-center gap-1 border border-red-200 dark:border-red-900"
                title="قص وتحديد منطقة النص"
              >
                <Crop className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">قص وتحديد</span>
              </button>
              <button
                onClick={() => setShowWordUnderlines(u => !u)}
                className={`px-2 py-1.5 rounded-lg font-bold flex items-center gap-1 border text-xs transition-all ${
                  showWordUnderlines
                    ? 'bg-red-600 text-white border-red-700 shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
                }`}
                title="إظهار أو إخفاء الخط الأحمر تحت الكلمات الأصلية"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span className="hidden md:inline">خط الكلمات</span>
              </button>
              <button
                onClick={() => setZoomLevel(z => Math.max(0.6, z - 0.15))}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300"
                title="تصغير"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono text-slate-500 min-w-[36px] text-center">
                {Math.round(zoomLevel * 100)}%
              </span>
              <button
                onClick={() => setZoomLevel(z => Math.min(2.5, z + 0.15))}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300"
                title="تكبير"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

          </div>

          {/* Interactive Image Container */}
          <div className="bg-slate-950 rounded-3xl p-2 border border-slate-200 dark:border-slate-800 shadow-md overflow-hidden relative min-h-[480px] flex items-center justify-center">
            
            {/* Empty Detection State with Instant Action */}
            {hasScanned && annotations.length === 0 && !isProcessing && (
              <div className="absolute inset-x-6 top-6 z-30 p-4 rounded-2xl bg-amber-500/95 text-slate-950 font-bold text-xs shadow-xl backdrop-blur-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-fadeIn">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="w-6 h-6 shrink-0 text-slate-950" />
                  <div>
                    <span className="font-extrabold text-sm block">لم يتم اكتشاف نصوص في المسح العادي!</span>
                    <span className="font-normal opacity-90 block mt-0.5">
                      قد تكون الصورة داكنة (أشعة/مجهر) أو منخفضة التباين. اضغط لتشغيل المسح العميق أو إضافة نص يدوياً.
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={handleTriggerDeepScan}
                    className="px-3.5 py-2 bg-slate-950 text-amber-300 hover:bg-slate-900 rounded-xl font-extrabold text-xs flex items-center gap-1 shadow-md transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>تشغيل المسح العميق</span>
                  </button>
                  <button
                    onClick={() => setShowManualAddModal(true)}
                    className="px-3 py-2 bg-amber-600 text-white hover:bg-amber-700 rounded-xl font-bold text-xs flex items-center gap-1 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة يدوية</span>
                  </button>
                </div>
              </div>
            )}

            <div
              ref={containerRef}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'center center' }}
              className="relative max-w-full max-h-[72vh] select-none transition-transform duration-100"
            >
              {/* Base Original Image */}
              <img
                src={currentImageSrc}
                alt={fileName}
                onLoad={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (rect.width > 0 && rect.height > 0) {
                    setRenderedImgSize({ width: rect.width, height: rect.height });
                  }
                }}
                className="max-w-full h-auto max-h-[72vh] object-contain rounded-xl pointer-events-none"
              />

              {/* Split View Divider Line */}
              {displayView === 'split' && (
                <div
                  className="absolute inset-y-0 z-30 w-0.5 bg-amber-400 pointer-events-none shadow-md"
                  style={{ left: `${splitSliderPos}%` }}
                />
              )}

              {/* Annotations & Arrows Layer (Visible in overlay and split modes) */}
              {displayView !== 'original' && (
                <div
                  className="absolute inset-0"
                  style={displayView === 'split' ? { clipPath: `inset(0 0 0 ${splitSliderPos}%)` } : undefined}
                >
                  <svg className="absolute inset-0 w-full h-full pointer-events-none">
                    {annotations.map(ann => {
                      if (!ann.visible) return null;
                      const isSelected = ann.id === selectedBoxId;
                      const originX = ann.box.x + ann.box.width / 2;
                      const originY = ann.box.y + ann.box.height / 2;
                      const underlineY = ann.box.y + ann.box.height;
                      const color = ann.color || activeColor;
                      const isInterlinear = ann.displayStyle === 'interlinear' && !ann.needsLeaderLine;

                      return (
                        <g key={ann.id}>
                          {/* Red underline directly under the extracted English word (only if toggled or not interlinear) */}
                          {(!isInterlinear || showWordUnderlines) && (
                            <line
                              x1={`${ann.box.x}%`}
                              y1={`${underlineY}%`}
                              x2={`${ann.box.x + ann.box.width}%`}
                              y2={`${underlineY}%`}
                              stroke={color}
                              strokeWidth={isSelected ? 2.6 : 1.8}
                              opacity={0.95}
                            />
                          )}
                          {!isInterlinear && (
                            <>
                              <defs>
                                <marker
                                  id={`arrowhead-${ann.id}`}
                                  markerWidth="8"
                                  markerHeight="8"
                                  refX="6"
                                  refY="4"
                                  orient="auto"
                                >
                                  <polygon points="0 0, 8 4, 0 8" fill={color} />
                                </marker>
                              </defs>
                              <line
                                x1={`${originX}%`}
                                y1={`${originY}%`}
                                x2={`${ann.calloutPos.x}%`}
                                y2={`${ann.calloutPos.y}%`}
                                stroke={color}
                                strokeWidth={isSelected ? arrowThickness + 2 : arrowThickness + 0.8}
                                strokeDasharray={ann.confidence && ann.confidence < 45 ? '4 3' : 'none'}
                                markerEnd={`url(#arrowhead-${ann.id})`}
                                opacity={isSelected ? 1 : 0.9}
                              />
                              <circle
                                cx={`${originX}%`}
                                cy={`${originY}%`}
                                r={isSelected ? 5 : 3.5}
                                fill={color}
                              />
                            </>
                          )}
                          {isSelected && (
                            <rect
                              x={`${ann.box.x}%`}
                              y={`${ann.box.y}%`}
                              width={`${ann.box.width}%`}
                              height={`${ann.box.height}%`}
                              fill="transparent"
                              stroke={color}
                              strokeWidth={1.5}
                              strokeDasharray="2 2"
                              opacity={0.85}
                            />
                          )}
                        </g>
                      );
                    })}
                  </svg>

                  {/* Draggable Arabic Translation Layer (Interlinear Red Text directly below word OR Callout Card) */}
                  {annotations.map(ann => {
                    if (!ann.visible) return null;
                    const isSelected = ann.id === selectedBoxId;
                    const color = activeColor;
                    const contrast = getArabicContrastStyle(color, true);
                    const isInterlinear = ann.displayStyle === 'interlinear' && !ann.needsLeaderLine;
                    const isPhonetic = Boolean(ann.isPhoneticFallback || ann.needsReview || (ann.arabicText || '').startsWith('نطق:'));

                    if (isInterlinear) {
                      if (ann.fitsInOriginalGap === false) return null;
                      const gloss = (ann.arabicText || '').trim();
                      if (!gloss || (gloss === ann.text.trim() && !isPhonetic)) return null;
                      const wordHeightPx = (ann.box.height / 100) * Math.max(240, renderedImgSize.height);
                      const overlayPx = Math.max(
                        8,
                        Math.min(Math.floor(wordHeightPx * 0.72), Math.round(fontSize * 0.56))
                      );
                      return (
                        <div
                          key={ann.id}
                          data-no-dict-menu="true"
                          onPointerDown={(e) => handlePointerDown(ann.id, e)}
                          onPointerUp={handlePointerUp}
                          onPointerCancel={handlePointerUp}
                          style={{
                            left: `${ann.calloutPos.x}%`,
                            top: `${ann.calloutPos.y}%`,
                            transform: 'translate(-50%, -50%)',
                            color,
                            fontSize: `${overlayPx}px`,
                            textShadow: contrast.textShadow,
                            backgroundColor: contrast.backdropBg !== 'transparent' ? contrast.backdropBg : undefined,
                            borderRadius: contrast.backdropBg !== 'transparent' ? '4px' : undefined
                          }}
                          title={`${ann.text} ← ${gloss}`}
                          className={`arabic-translation-text absolute cursor-move select-none touch-none px-1 py-0.5 leading-none font-bold whitespace-nowrap inline-flex items-center gap-0.5 transition-transform duration-75 ${
                            isSelected ? 'scale-110 z-40 underline decoration-red-600' : 'z-20 hover:scale-105'
                          }`}
                          dir="rtl"
                        >
                          <span>{gloss}</span>
                          {isPhonetic && <AlertTriangle className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
                        </div>
                      );
                    }

                    return (
                      <div
                        key={ann.id}
                        data-no-dict-menu="true"
                        onPointerDown={(e) => handlePointerDown(ann.id, e)}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        style={{
                          left: `${ann.calloutPos.x}%`,
                          top: `${ann.calloutPos.y}%`,
                          transform: 'translate(-50%, -50%)',
                          borderColor: color,
                          fontSize: `${fontSize}px`
                        }}
                        className={`absolute cursor-move select-none touch-none px-2.5 py-1.5 rounded-xl shadow-lg border-2 transition-transform duration-75 text-center ${
                          contrast.isLight ? 'bg-slate-900 text-white' : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                        } ${
                          isSelected ? 'scale-110 z-40 ring-4 ring-blue-500/30 font-bold' : 'z-20 hover:scale-105'
                        }`}
                      >
                        <span
                          className="arabic-translation-text font-extrabold block leading-tight"
                          style={{ color, textShadow: contrast.textShadow }}
                        >
                          {ann.arabicText}
                        </span>
                        <span className="text-[10px] opacity-75 font-mono block">
                          {ann.text} {ann.confidence ? `(${ann.confidence}%)` : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Split Slider Bar Drag handle */}
            {displayView === 'split' && (
              <div className="absolute inset-x-6 bottom-4 z-30 bg-slate-900/80 backdrop-blur-md p-2 rounded-2xl flex items-center gap-3">
                <span className="text-white text-xs font-bold">الأصل</span>
                <input
                  type="range"
                  min="5"
                  max="95"
                  value={splitSliderPos}
                  onChange={(e) => setSplitSliderPos(parseInt(e.target.value, 10))}
                  className="flex-1 accent-amber-400 cursor-ew-resize"
                />
                <span className="text-white text-xs font-bold">المترجم</span>
              </div>
            )}
          </div>

          {/* Dedicated Non-Overlapping Strip for Dense Interlinear Words that did not fit safely inside image gaps */}
          {(() => {
            if (displayView === 'original') return null;
            const overflowItems = annotations.filter((ann) => {
              if (!ann.visible) return false;
              const isInterlinear = ann.displayStyle === 'interlinear' && !ann.needsLeaderLine;
              if (!isInterlinear || ann.fitsInOriginalGap !== false) return false;
              const gloss = (ann.arabicText || '').trim();
              const isPhonetic = Boolean(ann.isPhoneticFallback || ann.needsReview || gloss.startsWith('نطق:'));
              return Boolean(gloss && (gloss !== ann.text.trim() || isPhonetic));
            });
            if (overflowItems.length === 0) return null;
            const contrast = getArabicContrastStyle(activeColor, false);

            return (
              <div
                data-testid="image-overflow-interlinear-strip"
                className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-slate-700 dark:text-slate-200">
                    ترجمة الكلمات المتقاربة في مساحة مستقلة دون تغطية النص الأصلي ({overflowItems.length}):
                  </span>
                </div>
                <div className="flex flex-wrap gap-2" dir="rtl">
                  {overflowItems.map((ann) => {
                    const gloss = (ann.arabicText || '').trim();
                    const isSelected = ann.id === selectedBoxId;
                    const isPhonetic = Boolean(ann.isPhoneticFallback || ann.needsReview || gloss.startsWith('نطق:'));
                    return (
                      <button
                        key={`ov-${ann.id}`}
                        type="button"
                        onClick={() => setSelectedBoxId(ann.id)}
                        className={`px-2.5 py-1.5 rounded-xl border text-right transition-all flex items-center gap-2 ${
                          isSelected
                            ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-blue-300'
                        }`}
                      >
                        <span
                          className="arabic-translation-text font-bold leading-snug inline-flex items-center gap-1"
                          style={{
                            color: activeColor,
                            fontSize: `${fontSize}px`,
                            textShadow: contrast.textShadow,
                            backgroundColor: contrast.backdropBg !== 'transparent' ? contrast.backdropBg : undefined,
                            borderRadius: contrast.backdropBg !== 'transparent' ? '4px' : undefined,
                            padding: contrast.backdropBg !== 'transparent' ? '1px 5px' : undefined
                          }}
                        >
                          <span>{gloss}</span>
                          {isPhonetic && <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                          {ann.text}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Statistics Bar (Strict Anti-Hallucination Proof) */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs grid grid-cols-3 gap-3 text-center">
            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <span className="text-[11px] text-slate-400 font-bold block">العناصر المكتشفة بـ OCR:</span>
              <span className="text-lg font-black text-blue-600">{stats.total}</span>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <span className="text-[11px] text-slate-400 font-bold block">تمت ترجمتها طبياً:</span>
              <span className="text-lg font-black text-emerald-600">{stats.translated}</span>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <span className="text-[11px] text-slate-400 font-bold block">غير واضحة / مراجعة:</span>
              <span className="text-lg font-black text-amber-500">{stats.unclear}</span>
            </div>
          </div>

          {/* Detailed Detected Terms Table */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                <span>قائمة الكلمات والعبارات المكتشفة فعلياً ({annotations.length}):</span>
              </h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowManualAddModal(true)}
                  className="px-2.5 py-1 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 text-blue-700 dark:text-blue-300 rounded-xl font-bold text-xs flex items-center gap-1 transition-colors border border-blue-200 dark:border-blue-900"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة كلمة يدوياً</span>
                </button>
                <button
                  onClick={handleCopyTextReport}
                  className="px-3 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs flex items-center gap-1 transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>نسخ تقرير النتائج</span>
                </button>
              </div>
            </div>

            {copiedReportToast && (
              <div className="mb-3 p-2.5 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs font-bold text-emerald-800 dark:text-emerald-200 text-center animate-fadeIn">
                ✅ تم نسخ التقرير الطبي إلى الحافظة بنجاح!
              </div>
            )}

            <div className="space-y-2 max-h-52 overflow-y-auto pr-1 text-xs">
              {annotations.map((ann, idx) => (
                <div
                  key={ann.id}
                  onClick={() => setSelectedBoxId(ann.id)}
                  className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                    selectedBoxId === ann.id
                      ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800'
                      : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 flex items-center justify-center font-bold text-[10px]">
                      {idx + 1}
                    </span>
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white block font-mono">
                        {ann.text}
                      </span>
                      <span className="text-[11px] text-blue-600 dark:text-blue-400 font-bold">
                        {ann.arabicText}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                      {ann.domain || 'طبي عام'}
                    </span>
                    {ann.confidence && (
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                        ann.confidence >= 75 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {ann.confidence}%
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* Right Col: Term Inspector & Export Tools */}
        <div className="space-y-4">
          
          {/* Selected Term Details Card */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-violet-600" />
              <span>تعديل المصطلح المحدد</span>
            </h3>

            {activeBox ? (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-400 font-bold mb-1">النص الأصلي (OCR):</label>
                  <input
                    type="text"
                    value={activeBox.text}
                    onChange={(e) => handleUpdateAnnotation(activeBox.id, { text: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-white outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">الترجمة العربية:</label>
                  <input
                    type="text"
                    value={activeBox.arabicText}
                    onChange={(e) => handleUpdateAnnotation(activeBox.id, { arabicText: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">التخصص الطبي:</label>
                  <input
                    type="text"
                    value={activeBox.domain || 'التشريح'}
                    onChange={(e) => handleUpdateAnnotation(activeBox.id, { domain: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none"
                  />
                </div>

                {activeBox.explanation && (
                  <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-[11px] text-blue-800 dark:text-blue-300">
                    <strong>شرح سريري:</strong> {activeBox.explanation}
                  </div>
                )}

                <div className="pt-2 flex items-center gap-2">
                  <button
                    onClick={() => handleDeleteAnnotation(activeBox.id)}
                    className="flex-1 py-2 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 dark:text-rose-400 rounded-xl font-bold flex items-center justify-center gap-1 transition-colors border border-rose-200 dark:border-rose-900"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف المؤشر</span>
                  </button>
                  <button
                    onClick={() => handleUpdateAnnotation(activeBox.id, { visible: !activeBox.visible })}
                    className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl font-bold flex items-center justify-center transition-colors"
                    title="إخفاء / إظهار"
                  >
                    {activeBox.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-6 text-center text-slate-400 text-xs">
                <Move className="w-6 h-6 mx-auto mb-2 text-slate-300 dark:text-slate-700" />
                <p>انقر على أي مؤشر أو كلمة لتعديل ترجمتها وموقعها وسحبها بحرية.</p>
              </div>
            )}
          </div>

          {/* Color & Visual Styles */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 text-xs">
            <h3 className="font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Palette className="w-4 h-4 text-blue-600" />
              <span>خيارات الأسهم والخط واللون</span>
            </h3>

            {/* Arabic Font Size Slider (14px - 32px) */}
            <div>
              <div className="flex justify-between text-slate-500 dark:text-slate-300 mb-1">
                <span className="font-bold">حجم خط الترجمة العربية:</span>
                <span className="font-mono font-extrabold text-blue-600 dark:text-blue-400 tabular-nums">{fontSize}px</span>
              </div>
              <input
                type="range"
                min={14}
                max={32}
                step={2}
                value={fontSize}
                onChange={(e) => {
                  const nextSize = parseInt(e.target.value, 10);
                  setFontSize(nextSize);
                  aiSettingsService.setPreferences({ arabicFontSize: nextSize });
                }}
                className="w-full accent-blue-600 cursor-pointer"
              />
            </div>

            {/* All 11 Translation Colors */}
            <div>
              <label className="block text-slate-400 font-bold mb-1.5">لون الترجمة والخطوط (11 لوناً):</label>
              <div className="grid grid-cols-4 gap-1.5">
                {ARABIC_TRANSLATION_COLORS.map(c => {
                  const isActive = activeColor.toUpperCase() === c.hex.toUpperCase();
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setActiveColor(c.hex);
                        aiSettingsService.setPreferences({ arabicColor: c.hex });
                        if (selectedBoxId) handleUpdateAnnotation(selectedBoxId, { color: c.hex });
                      }}
                      title={c.labelAr}
                      className={`px-1.5 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-all ${
                        isActive
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-200 ring-1 ring-blue-500'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-600 shrink-0"
                        style={{ backgroundColor: c.hex }}
                      />
                      <span className="truncate">{c.labelAr}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Arrow Thickness */}
            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span className="font-bold">سُمك السهم:</span>
                <span className="font-mono">{arrowThickness}px</span>
              </div>
              <input
                type="range"
                min="1"
                max="6"
                value={arrowThickness}
                onChange={(e) => setArrowThickness(parseInt(e.target.value, 10))}
                className="w-full accent-blue-600"
              />
            </div>
          </div>

          {/* Action & Save Buttons */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5">
            <button
              onClick={handleExportAnnotatedImage}
              className="w-full py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-2xl font-bold text-xs shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 transition-all"
            >
              <Download className="w-4 h-4" />
              <span>تصدير الصورة المترجمة (PNG)</span>
            </button>

            <button
              onClick={handleExportLayeredPDF}
              className="w-full py-3 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white rounded-2xl font-bold text-xs shadow-md shadow-red-500/20 flex items-center justify-center gap-2 transition-all"
            >
              <FileText className="w-4 h-4" />
              <span>تصدير PDF بالطبقات (الأصل + الترجمة الحمراء)</span>
            </button>

            <button
              onClick={handleSaveToLibrary}
              className="w-full py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>حفظ في مكتبة الملازم</span>
            </button>

            {savedSuccessToast && (
              <div className="p-2 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs font-bold text-emerald-800 dark:text-emerald-200 text-center animate-fadeIn">
                ✅ تم حفظ المخطط في المكتبة بنجاح!
              </div>
            )}
          </div>

        </div>

      </div>

      {/* OCR Diagnostics & Raw Text Modal */}
      {showDiagnosticsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs text-right animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-violet-100 dark:bg-violet-950 text-violet-600 dark:text-violet-400">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    تقرير تشخيص OCR والنص المستخرج (Diagnostic Report)
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    النص الحقيقي الذي تم استخراجه بواسطة محرك التعرف الضوئي قبل الترجمة
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowDiagnosticsModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              
              {/* Stats Grid */}
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900">
                  <span className="text-[11px] text-blue-600 dark:text-blue-400 font-bold block">إجمالي الكلمات:</span>
                  <span className="text-xl font-black text-blue-900 dark:text-blue-200 font-mono">{rawWords.length}</span>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900">
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold block">إجمالي السطور:</span>
                  <span className="text-xl font-black text-emerald-900 dark:text-emerald-200 font-mono">{ocrLinesCount}</span>
                </div>
                <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900">
                  <span className="text-[11px] text-amber-600 dark:text-amber-400 font-bold block">متوسط الثقة:</span>
                  <span className="text-xl font-black text-amber-900 dark:text-amber-200 font-mono">{avgConfidence}%</span>
                </div>
              </div>

              {/* Raw OCR Text Box */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-blue-600" />
                    <span>النص الإنجليزي المستخرج (OCR Raw Text):</span>
                  </label>
                  <button
                    onClick={handleCopyRawText}
                    className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedRawTextToast ? 'تم النسخ!' : 'نسخ النص'}</span>
                  </button>
                </div>
                <textarea
                  readOnly
                  value={rawOcrText || 'لم يتم استخراج أي نص حتى الآن.'}
                  rows={6}
                  className="w-full p-3.5 bg-slate-950 text-emerald-400 font-mono text-xs rounded-2xl border border-slate-800 focus:outline-none resize-none leading-relaxed select-all"
                />
              </div>

              {/* Diagnostic Log Timeline */}
              <div>
                <label className="font-extrabold text-slate-900 dark:text-white block mb-1.5">
                  سجل مراحل المعالجة البصرية (Pipeline Timeline):
                </label>
                <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  {diagnosticLog.map((log, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="text-blue-500 font-bold">›</span>
                      <span>{log}</span>
                    </div>
                  ))}
                </div>
              </div>

            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between">
              <button
                onClick={() => {
                  setShowDiagnosticsModal(false);
                  handleTriggerDeepScan();
                }}
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>إعادة المسح الضوئي المحسن (Multi-Pass Force)</span>
              </button>

              <button
                onClick={() => setShowDiagnosticsModal(false)}
                className="px-4 py-2.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs transition-colors"
              >
                إغلاق
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Manual Word Add Modal */}
      {showManualAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs text-right animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-600" />
                <span>إضافة مؤشر ومصطلح يدوي</span>
              </h3>
              <button
                onClick={() => setShowManualAddModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddManualAnnotation} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  المصطلح باللغة الإنجليزية:
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Endometrial Cavity"
                  value={manualEnglishText}
                  onChange={(e) => setManualEnglishText(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-white outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  الترجمة الطبية بالعربية (اختياري - سيتم استخراجها تلقائياً):
                </label>
                <input
                  type="text"
                  placeholder="اتركه فارغاً للترجمة من القاموس الطبي"
                  value={manualArabicText}
                  onChange={(e) => setManualArabicText(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  التخصص الطبي:
                </label>
                <select
                  value={manualDomain}
                  onChange={(e) => setManualDomain(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none"
                >
                  <option value="طبي عام">طبي عام</option>
                  <option value="التشريح">التشريح (Anatomy)</option>
                  <option value="علم الأجنة">علم الأجنة (Embryology)</option>
                  <option value="علم وظائف الأعضاء">علم وظائف الأعضاء (Physiology)</option>
                  <option value="المختبرات والدم">المختبرات والدم (Hematology)</option>
                  <option value="علم الأدوية">علم الأدوية (Pharmacology)</option>
                </select>
              </div>

              <div className="pt-3 flex items-center gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-colors shadow-md shadow-blue-500/20"
                >
                  إضافة المؤشر إلى المخطط
                </button>
                <button
                  type="button"
                  onClick={() => setShowManualAddModal(false)}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-bold"
                >
                  إلغاء
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* Server Text & Diagnostic Viewer Modal */}
      <ServerTextViewerModal
        isOpen={showServerTextViewer}
        onClose={() => setShowServerTextViewer(false)}
        result={lastOcrResult}
        rawDiagnostics={rawDiagnostics}
        imageSrc={currentImageSrc}
        onReRunServerOCR={() => runOCR(currentImageSrc, translationMode, true)}
        isProcessing={isProcessing}
      />

    </div>
  );
};
