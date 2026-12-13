import React, { useState, useRef, useEffect } from 'react';
import {
  FileText,
  Upload,
  BookOpen,
  Layers,
  ArrowRight,
  ArrowLeft,
  Download,
  CheckCircle2,
  AlertTriangle,
  Play,
  RotateCcw,
  Sparkles,
  BookmarkCheck,
  Stethoscope,
  ChevronRight,
  ChevronLeft,
  AlertCircle,
  X,
  ZoomIn,
  ZoomOut,
  Eye,
  Type,
  HardDrive,
  Image as ImageIcon,
  ScanSearch,
  Volume2,
  BookCheck,
  Pause,
  Database,
  Share2,
  FolderOpen,
  RefreshCw
} from 'lucide-react';
import { AppConnectivityMode, ImageAnnotationBox } from '../types';
import { translationEngine } from '../core/translation/TranslationEngine';
import { medicalTranslationEngine, WordTranslationToken, SentenceTranslationResult } from '../core/translation/MedicalTranslationEngine';
import { documentOCRProcessor } from '../core/ocr/DocumentOCRProcessor';
import { realOCRService, OCRWordResult } from '../core/ocr/RealOCRService';
import { extractPdfPageVisualAndWords, mergeVectorAndDiagramWords } from '../core/ocr/pdfPageWordExtractor';
import { generateUntranslatedMedicalSamplePdf, downloadUntranslatedMedicalSamplePdf } from '../core/ocr/sampleMedicalPdfGenerator';
import { translationLayoutEngine, PlacedCallout } from '../core/layout/TranslationLayoutEngine';
import {
  buildPageInterlinearBands,
  layoutArabicBandSlots,
  PageHorizontalBandSlice
} from '../core/layout/PdfInterlinearBandLayout';
import {
  ExportManager,
  SmartDownloadResult,
  SavedExportRecord,
  formatFileSizeArabic
} from '../core/export/ExportManager';
import { libraryStorage } from '../core/storage/LibraryStorage';
import { largeDocumentBatchDB, StoredDocumentJob } from '../core/storage/LargeDocumentBatchDB';
import { deviceCapabilityManager } from '../core/device/DeviceCapabilityManager';
import { memoryManager } from '../core/device/MemoryManager';
import { InterlinearWordView } from '../components/InterlinearWordView';
import { ArabicTranslationAppearanceControls } from '../components/ArabicTranslationAppearanceControls';
import { cleanExtractedMedicalLines, cleanExtractedMedicalText } from '../core/translation/textCleaner';
import { aiSettingsService, getArabicContrastStyle, TranslationPreferences } from '../core/ai/AISettingsService';
import { pdfjsLib, ensurePdfWorker } from '../core/pdf/pdfWorkerSetup';
import mammoth from 'mammoth';

const PDF_BATCH_SIZE = 15;
const MAX_SUPPORTED_PDF_PAGES = 500;

// Configure PDF.js worker bound directly to installed pdfjs-dist version
ensurePdfWorker();

interface DocumentTranslateScreenProps {
  connectivity: AppConnectivityMode;
  initialFileId?: string;
  initialFileName?: string;
  initialFileType?: 'pdf' | 'docx' | 'text';
  initialRawContent?: string;
  initialRawBuffer?: ArrayBuffer;
  autoLoadSamplePdf?: boolean;
  jobId?: string;
  onNavigateTo: (screenKey: string, payload?: any) => void;
}

interface DocumentPage {
  pageNumber: number;
  originalText: string;
  translatedText: string;
  explanation: string;
  isTranslated: boolean;
  sentences?: SentenceTranslationResult[];
  wordTokens?: WordTranslationToken[];
  placedCallouts?: PlacedCallout[];
  imageDataUrl?: string;
  renderWidth?: number;
  renderHeight?: number;
  vectorWords?: OCRWordResult[];
  arabicBoxes?: Array<{ x: number; y: number; width: number; height: number }>;
  isArabicPage?: boolean;
  diagramScanned?: boolean;
  annotations?: ImageAnnotationBox[];
}

export const DocumentTranslateScreen: React.FC<DocumentTranslateScreenProps> = ({
  connectivity,
  initialFileId,
  initialFileName,
  initialFileType = 'pdf',
  initialRawContent,
  initialRawBuffer,
  autoLoadSamplePdf = false,
  jobId,
  onNavigateTo
}) => {
  const [fileName, setFileName] = useState<string>(
    initialFileName || 'Sample_Medical_Lecture_Untranslated.pdf'
  );
  const [fileType, setFileType] = useState<'pdf' | 'docx' | 'text'>(initialFileType);
  const [viewMode, setViewMode] = useState<'original' | 'educational'>('educational');
  const [educationalTab, setEducationalTab] = useState<'visual_interlinear' | 'word_by_word' | 'sentences' | 'full_text'>('visual_interlinear');
  const [visualDisplayView, setVisualDisplayView] = useState<'overlay' | 'original' | 'split'>('overlay');
  const [splitSliderPos, setSplitSliderPos] = useState<number>(50);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [includeDiagramOcr, setIncludeDiagramOcr] = useState<boolean>(true);
  const [includeExportAppendix, setIncludeExportAppendix] = useState<boolean>(false);
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [currentPageIndex, setCurrentPageIndex] = useState<number>(0);
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [loadingStatus, setLoadingStatus] = useState<string>('');
  const [progress, setProgress] = useState<number>(0);
  const [docError, setDocError] = useState<string>('');
  const [memoryPurgedMessage, setMemoryPurgedMessage] = useState<string>('');
  const [exportNotice, setExportNotice] = useState<string>('');
  const [lastExportResult, setLastExportResult] = useState<SmartDownloadResult | null>(null);
  const [savedExports, setSavedExports] = useState<SavedExportRecord[]>(() => ExportManager.listSavedExports());
  const [showSavedExportsDrawer, setShowSavedExportsDrawer] = useState<boolean>(false);
  const [autoReadyForPdfExport, setAutoReadyForPdfExport] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [batchProgressInfo, setBatchProgressInfo] = useState<{
    currentBatch: number;
    totalBatches: number;
    completedPages: number;
    totalPages: number;
  } | null>(null);
  const [resumableSavedJob, setResumableSavedJob] = useState<StoredDocumentJob | null>(null);
  const [pageJumpInput, setPageJumpInput] = useState<string>('1');
  const [arabicPrefs, setArabicPrefs] = useState<TranslationPreferences>(() => aiSettingsService.getPreferences());
  const [expandedBands, setExpandedBands] = useState<PageHorizontalBandSlice[]>([]);
  const [visualContainerWidth, setVisualContainerWidth] = useState<number>(880);
  const visualSheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return aiSettingsService.subscribePreferences((next) => setArabicPrefs(next));
  }, []);

  useEffect(() => {
    const el = visualSheetRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateW = () => {
      const w = el.clientWidth;
      if (w > 120) setVisualContainerWidth(w);
    };
    updateW();
    const ro = new ResizeObserver(updateW);
    ro.observe(el);
    return () => ro.disconnect();
  }, [educationalTab, visualDisplayView, zoomScale, expandedBands.length]);

  const includeDiagramOcrRef = useRef<boolean>(includeDiagramOcr);
  useEffect(() => {
    includeDiagramOcrRef.current = includeDiagramOcr;
  }, [includeDiagramOcr]);

  const isPausedRef = useRef<boolean>(false);
  const activePdfDocRef = useRef<any>(null);
  const activeBatchStateRef = useRef<{
    jobId: string;
    fileName: string;
    totalPages: number;
    nextStartPage: number;
  } | null>(null);

  const handlePurgeMemory = () => {
    const res = memoryManager.purgeAllTransientMemory();
    setMemoryPurgedMessage(res.statusText);
    setTimeout(() => setMemoryPurgedMessage(''), 3500);
  };

  // Initial placeholder while built-in untranslated medical PDF loads automatically
  const [pages, setPages] = useState<DocumentPage[]>([
    {
      pageNumber: 1,
      originalText: 'Preparing untranslated medical PDF handout...',
      translatedText: '',
      explanation: '',
      isTranslated: false
    }
  ]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const docJobIdRef = useRef<string>(jobId || `doc_${Date.now()}`);

  // Check IndexedDB for any previously saved multi-batch job (> 1 page) for quick restore/resume
  useEffect(() => {
    let mounted = true;
    largeDocumentBatchDB.getLatestSavedJob().then((saved) => {
      if (mounted && saved && saved.totalPages >= 2 && saved.completedPages > 0 && saved.jobId !== docJobIdRef.current) {
        setResumableSavedJob(saved);
      }
    }).catch(() => {});
    return () => {
      mounted = false;
      if (activePdfDocRef.current) {
        memoryManager.cleanupPdfDoc(activePdfDocRef.current);
        activePdfDocRef.current = null;
      }
    };
  }, []);

  // Dynamic file loader when props change: automatically parses & translates all pages on open/upload
  useEffect(() => {
    const currentJob = jobId || `doc_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    docJobIdRef.current = currentJob;
    setAutoReadyForPdfExport(false);

    if (initialFileId) {
      const item = libraryStorage.getItemById(initialFileId);
      if (item) {
        setFileName(item.title);
        const content = item.originalContent || '';
        const paragraphs = content.split(/\n\s*\n/).filter((p: string) => p.trim().length > 5);
        const transParagraphs = item.translatedContent ? item.translatedContent.split(/\n\s*\n/) : [];
        const newPages: DocumentPage[] = (paragraphs.length > 0 ? paragraphs : [content]).map((para: string, i: number) => ({
          pageNumber: i + 1,
          originalText: para.trim(),
          translatedText: transParagraphs[i]?.trim() || '',
          explanation: item.summary || '',
          isTranslated: Boolean(transParagraphs[i]?.trim())
        }));
        setPages(newPages);
        setCurrentPageIndex(0);
        setProgress(item.progressPercent || 100);
        if (newPages.some(p => !p.isTranslated)) {
          runAutoTranslationPipeline(newPages, currentJob);
        }
      }
    } else if (initialRawBuffer) {
      loadBufferData(initialRawBuffer, initialFileType, initialFileName, currentJob);
    } else if (initialRawContent) {
      if (initialFileName) setFileName(initialFileName);
      setFileType('text');
      const paragraphs = initialRawContent.split(/\n\s*\n/).filter(p => p.trim().length > 10);
      const slices = paragraphs.length > 0 ? paragraphs : [initialRawContent];
      const newPages: DocumentPage[] = slices.map((p, i) => ({
        pageNumber: i + 1,
        originalText: p.trim(),
        translatedText: '',
        explanation: '',
        isTranslated: false
      }));
      setPages(newPages);
      setCurrentPageIndex(0);
      setProgress(0);
      runAutoTranslationPipeline(newPages, currentJob);
    } else {
      // Automatically generate & translate the built-in untranslated multi-page medical PDF handout
      const sample = generateUntranslatedMedicalSamplePdf();
      loadBufferData(sample.buffer, 'pdf', sample.fileName, currentJob);
    }
  }, [initialFileId, initialRawBuffer, initialRawContent, initialFileName, initialFileType, autoLoadSamplePdf, jobId]);

  /**
   * معالجة PDF بدفعات ذكية (15 صفحة لكل دفعة حتى 500 صفحة) مع حفظ تلقائي في IndexedDB
   * وتحرير الذاكرة بين الدفعات وإمكانية الإيقاف المؤقت والاستئناف.
   */
  const processPdfInBatches = async (
    pdfDoc: any,
    totalRawPages: number,
    docName: string,
    jobTag: string,
    startFromPage: number = 1,
    seedPages?: DocumentPage[]
  ) => {
    const total = Math.min(totalRawPages, MAX_SUPPORTED_PDF_PAGES);
    if (totalRawPages > MAX_SUPPORTED_PDF_PAGES) {
      setExportNotice(`الملف يحتوي ${totalRawPages} صفحة؛ تم ضبط الحد الأقصى الآمن للمعالجة الموحدة عند ${MAX_SUPPORTED_PDF_PAGES} صفحة.`);
    }

    const totalBatches = Math.ceil(total / PDF_BATCH_SIZE);
    const isMassiveDoc = total > 45;
    activePdfDocRef.current = pdfDoc;
    isPausedRef.current = false;
    setIsPaused(false);

    let workingPages: DocumentPage[] = seedPages
      ? [...seedPages]
      : Array.from({ length: total }, (_, idx) => ({
          pageNumber: idx + 1,
          originalText: `[جاري انتظار الدفعة للصفحة ${idx + 1} من ${total}...]`,
          translatedText: '',
          explanation: '',
          isTranslated: false
        }));

    if (startFromPage === 1) {
      setPages(workingPages);
      setCurrentPageIndex(0);
      setProgress(0);
      setViewMode('educational');
      setEducationalTab('word_by_word');
    }

    await largeDocumentBatchDB.saveJob({
      jobId: jobTag,
      fileName: docName,
      fileType: 'pdf',
      totalPages: total,
      completedPages: startFromPage - 1,
      batchSize: PDF_BATCH_SIZE,
      status: 'in_progress',
      createdAt: Date.now(),
      updatedAt: Date.now()
    });

    let completedCount = startFromPage - 1;
    let firstVisualSwitched = workingPages.some((p) => Boolean(p.imageDataUrl));

    try {
      for (let bStart = startFromPage; bStart <= total; bStart += PDF_BATCH_SIZE) {
        if (docJobIdRef.current !== jobTag) return;

        if (isPausedRef.current) {
          activeBatchStateRef.current = {
            jobId: jobTag,
            fileName: docName,
            totalPages: total,
            nextStartPage: bStart
          };
          await largeDocumentBatchDB.saveJob({
            jobId: jobTag,
            fileName: docName,
            fileType: 'pdf',
            totalPages: total,
            completedPages: completedCount,
            batchSize: PDF_BATCH_SIZE,
            status: 'paused',
            createdAt: Date.now(),
            updatedAt: Date.now()
          });
          setLoadingStatus(`تم إيقاف المعالجة مؤقتاً بعد ${completedCount} من ${total} صفحة — اضغط "استئناف الدفعات" للمتابعة.`);
          return;
        }

        const bEnd = Math.min(total, bStart + PDF_BATCH_SIZE - 1);
        const currentBatchNum = Math.ceil(bStart / PDF_BATCH_SIZE);
        setBatchProgressInfo({
          currentBatch: currentBatchNum,
          totalBatches,
          completedPages: completedCount,
          totalPages: total
        });

        const batchDbPayload: Array<Omit<DocumentPage, 'imageDataUrl'> & { imageDataUrl?: string }> = [];

        for (let i = bStart; i <= bEnd; i++) {
          if (docJobIdRef.current !== jobTag) return;

          if (isPausedRef.current) {
            if (batchDbPayload.length > 0) {
              await largeDocumentBatchDB.savePagesBatch(jobTag, batchDbPayload);
            }
            activeBatchStateRef.current = {
              jobId: jobTag,
              fileName: docName,
              totalPages: total,
              nextStartPage: i
            };
            await largeDocumentBatchDB.saveJob({
              jobId: jobTag,
              fileName: docName,
              fileType: 'pdf',
              totalPages: total,
              completedPages: completedCount,
              batchSize: PDF_BATCH_SIZE,
              status: 'paused',
              createdAt: Date.now(),
              updatedAt: Date.now()
            });
            setLoadingStatus(`تم إيقاف المعالجة مؤقتاً عند الصفحة ${i} من ${total} — البيانات محفوظة تلقائياً في IndexedDB.`);
            return;
          }

          setLoadingStatus(
            `الدفعة ${currentBatchNum} من ${totalBatches} · جاري استخراج وترجمة الصفحة ${i} من ${total} (كلمة بكلمة + الرسومات)...`
          );

          let processedPage: DocumentPage;
          try {
            const pdfPage = await pdfDoc.getPage(i);
            try {
              const extracted = await extractPdfPageVisualAndWords(
                pdfPage,
                i,
                isMassiveDoc ? { renderScaleMax: 1.55, jpegQuality: 0.76 } : undefined
              );
              let pageText = extracted.originalText;
              let pageWords: OCRWordResult[] = extracted.vectorWords;
              let pageAnnotations: ImageAnnotationBox[] = [];
              let diagramScanned = Boolean(extracted.isArabicPage);

              if (pageWords.length < 6 && !extracted.isArabicPage && extracted.imageDataUrl) {
                try {
                  const ocrRes = await realOCRService.recognizeImage(
                    extracted.imageDataUrl,
                    'educational',
                    undefined,
                    { forceMultiPass: !isMassiveDoc, excludeBoxes: extracted.arabicBoxes, connectivity }
                  );
                  if (ocrRes.rawText && ocrRes.rawText.trim().length > pageText.length) {
                    const cleanedOcr = cleanExtractedMedicalText(ocrRes.rawText, 'en');
                    pageText = cleanedOcr || ocrRes.rawText.trim();
                  }
                  if (ocrRes.words && ocrRes.words.length > 0) {
                    pageWords = ocrRes.words;
                  }
                  pageAnnotations = ocrRes.annotations || [];
                  diagramScanned = true;
                } catch (ocrErr) {
                  console.warn(`Scanned PDF OCR failed on page ${i}:`, ocrErr);
                }
              } else if (pageWords.length > 0) {
                pageAnnotations = realOCRService.bindWordsToRedInterlinearLayers(
                  pageWords,
                  'educational',
                  extracted.renderWidth
                );
              }

              const basePage: DocumentPage = {
                pageNumber: i,
                originalText: pageText && pageText.length > 3 ? pageText : `[الصفحة ${i}: مستند أو رسم توضيحي طبي]`,
                translatedText: '',
                explanation: '',
                isTranslated: Boolean(diagramScanned && (pageAnnotations.length > 0 || extracted.isArabicPage)),
                imageDataUrl: extracted.imageDataUrl || undefined,
                renderWidth: extracted.renderWidth,
                renderHeight: extracted.renderHeight,
                vectorWords: pageWords,
                arabicBoxes: extracted.arabicBoxes,
                isArabicPage: extracted.isArabicPage,
                diagramScanned,
                annotations: pageAnnotations
              };

              processedPage = await enrichPageForEducationalLayer(basePage, false);
            } finally {
              memoryManager.cleanupPdfPage(pdfPage);
            }
          } catch (pageErr: any) {
            console.warn(`Batch page ${i} fallback:`, pageErr);
            processedPage = {
              pageNumber: i,
              originalText: `[الصفحة ${i}]`,
              translatedText: 'تعذر استخراج هذه الصفحة، تم تجاوزها بأمان.',
              explanation: '',
              isTranslated: true
            };
          }

          if (docJobIdRef.current !== jobTag) return;

          batchDbPayload.push(processedPage);

          // For huge 60-500 page PDFs, retain full imageDataUrl in React only near the active viewport (pages <= 15 or near current page) to protect RAM
          const keepImageInState = !isMassiveDoc || i <= 15 || Math.abs(i - 1 - currentPageIndex) <= 6;
          workingPages[i - 1] = keepImageInState
            ? processedPage
            : { ...processedPage, imageDataUrl: undefined };

          completedCount = i;
          setPages([...workingPages]);
          setProgress(Math.round((completedCount / total) * 100));
          setBatchProgressInfo({
            currentBatch: currentBatchNum,
            totalBatches,
            completedPages: completedCount,
            totalPages: total
          });

          if (!firstVisualSwitched && processedPage.imageDataUrl) {
            firstVisualSwitched = true;
            setEducationalTab('visual_interlinear');
            setVisualDisplayView('overlay');
          }

          if (i % 3 === 0) {
            await new Promise((r) => setTimeout(r, 0));
          }
        }

        // Commit batch of 15 pages atomically into IndexedDB
        await largeDocumentBatchDB.savePagesBatch(jobTag, batchDbPayload);
        await largeDocumentBatchDB.saveJob({
          jobId: jobTag,
          fileName: docName,
          fileType: 'pdf',
          totalPages: total,
          completedPages: completedCount,
          batchSize: PDF_BATCH_SIZE,
          status: completedCount >= total ? 'completed' : 'in_progress',
          createdAt: Date.now(),
          updatedAt: Date.now()
        });

        // Yield between batches so browser GC can reclaim decoded page memory
        await new Promise((r) => setTimeout(r, 20));
      }

      if (docJobIdRef.current === jobTag) {
        activeBatchStateRef.current = null;
        setAutoReadyForPdfExport(true);
        if (activePdfDocRef.current === pdfDoc) {
          memoryManager.cleanupPdfDoc(pdfDoc);
          activePdfDocRef.current = null;
        }
      }
    } catch (err) {
      if (activePdfDocRef.current === pdfDoc) {
        memoryManager.cleanupPdfDoc(pdfDoc);
        activePdfDocRef.current = null;
      }
      throw err;
    }
  };

  const loadBufferData = async (buffer: ArrayBuffer, type: 'pdf' | 'docx' | 'text', name?: string, jobTag?: string) => {
    const resolvedJob = jobTag || `doc_${Date.now()}`;
    const resolvedName = name || fileName || 'document.pdf';
    if (activePdfDocRef.current) {
      memoryManager.cleanupPdfDoc(activePdfDocRef.current);
      activePdfDocRef.current = null;
    }
    setIsTranslating(true);
    setLoadingStatus('جاري تحليل ملف المستند المحدد...');
    setDocError('');
    setBatchProgressInfo(null);
    if (name) setFileName(name);
    setFileType(type);

    try {
      if (type === 'pdf') {
        const loadingTask = pdfjsLib.getDocument({ data: buffer });
        const pdfDoc = await loadingTask.promise;
        const total = pdfDoc.numPages;
        if (total === 0) {
          memoryManager.cleanupPdfDoc(pdfDoc);
          throw new Error('ملف الـ PDF لا يحتوي على أي صفحات.');
        }
        await processPdfInBatches(pdfDoc, total, resolvedName, resolvedJob, 1);
      } else if (type === 'docx') {
        const res = await mammoth.extractRawText({ arrayBuffer: buffer });
        const rawText = res.value || '';
        const paragraphs = rawText
          .split(/\n\s*\n/)
          .map(p => p.trim())
          .filter(p => p.length > 0);
        const slices = paragraphs.length > 0 ? paragraphs : [rawText.trim() || 'محتوى مستند Word'];
        const newPages: DocumentPage[] = slices.map((p, i) => ({
          pageNumber: i + 1,
          originalText: p.trim(),
          translatedText: '',
          explanation: '',
          isTranslated: false
        }));

        if (docJobIdRef.current === resolvedJob) {
          setPages(newPages);
          setCurrentPageIndex(0);
          setProgress(0);
          setViewMode('educational');
          setEducationalTab('word_by_word');
          await runAutoTranslationPipeline(newPages, resolvedJob);
        }
      }
    } catch (err: any) {
      if (docJobIdRef.current === resolvedJob) {
        setDocError(`خطأ في معالجة المستند: ${err.message || 'حدث خطأ'}`);
      }
    } finally {
      if (docJobIdRef.current === resolvedJob && !isPausedRef.current) {
        setIsTranslating(false);
        setLoadingStatus('');
      }
    }
  };

  const activePage = pages[currentPageIndex] || pages[0];

  // Hydrate heavy page image/annotations lazily from IndexedDB when navigating in large (500-page) docs
  useEffect(() => {
    setPageJumpInput(String((currentPageIndex || 0) + 1));
    setSelectedAnnotationId(null);
    if (!activePage) return;

    if (activePage.isTranslated && !activePage.imageDataUrl) {
      largeDocumentBatchDB.getPage(docJobIdRef.current, activePage.pageNumber).then((stored) => {
        if (stored?.imageDataUrl) {
          setPages((prev) =>
            prev.map((pg, idx) =>
              idx === currentPageIndex
                ? {
                    ...pg,
                    imageDataUrl: stored.imageDataUrl,
                    annotations: stored.annotations || pg.annotations,
                    vectorWords: stored.vectorWords || pg.vectorWords,
                    sentences: stored.sentences || pg.sentences,
                    wordTokens: stored.wordTokens || pg.wordTokens
                  }
                : pg
            )
          );
          setEducationalTab('visual_interlinear');
        }
      }).catch(() => {});
    }

    if (educationalTab === 'visual_interlinear' && !activePage.imageDataUrl) {
      setEducationalTab('word_by_word');
    }
  }, [currentPageIndex, activePage?.imageDataUrl, activePage?.isTranslated]);

  // Slice rendered page along clean horizontal whitespace lines for zero-overlap interlinear display
  useEffect(() => {
    let cancelled = false;
    if (
      educationalTab !== 'visual_interlinear' ||
      !activePage?.imageDataUrl ||
      !activePage.annotations ||
      activePage.annotations.length === 0
    ) {
      setExpandedBands([]);
      return;
    }

    buildPageInterlinearBands(activePage.imageDataUrl, activePage.annotations, {
      generateSliceDataUrls: true
    })
      .then((res) => {
        if (!cancelled) {
          setExpandedBands(res.bands);
        }
      })
      .catch(() => {
        if (!cancelled) setExpandedBands([]);
      });

    return () => {
      cancelled = true;
    };
  }, [educationalTab, activePage?.pageNumber, activePage?.imageDataUrl, activePage?.annotations]);

  const enrichPageForEducationalLayer = async (
    targetPage: DocumentPage,
    forceDiagramScan = false
  ): Promise<DocumentPage> => {
    let updatedWords = targetPage.vectorWords ? [...targetPage.vectorWords] : [];
    let updatedAnnotations = targetPage.annotations ? [...targetPage.annotations] : [];
    let updatedOriginalText = targetPage.originalText;
    let diagramScanned = Boolean(targetPage.diagramScanned);

    // إذا كان PDF يحتوي صورة/رسم ولم تُمسح التسميات داخل الرسم بعد، ندمج نصوص الرسومات عبر OCR دون طمس طبقة النص أو قراءة النصوص العربية
    if (
      targetPage.imageDataUrl &&
      (forceDiagramScan || (!diagramScanned && includeDiagramOcrRef.current && !targetPage.isArabicPage))
    ) {
      try {
        const hasRichVectorText = updatedWords.length >= 25;
        const ocrRes = await realOCRService.recognizeImage(
          targetPage.imageDataUrl,
          'educational',
          undefined,
          {
            forceMultiPass: forceDiagramScan || !hasRichVectorText,
            excludeBoxes: targetPage.arabicBoxes,
            diagramFilterStrict: hasRichVectorText || Boolean(targetPage.arabicBoxes?.length),
            connectivity
          }
        );
        if (ocrRes.words && ocrRes.words.length > 0) {
          updatedWords = mergeVectorAndDiagramWords(updatedWords, ocrRes.words);
          updatedAnnotations = realOCRService.bindWordsToRedInterlinearLayers(
            updatedWords,
            'educational',
            targetPage.renderWidth || 1200
          );
          if (
            (!updatedOriginalText || updatedOriginalText.startsWith('[الصفحة')) &&
            ocrRes.rawText &&
            ocrRes.rawText.trim().length > 3
          ) {
            updatedOriginalText = cleanExtractedMedicalText(ocrRes.rawText, 'en') || ocrRes.rawText.trim();
          }
        }
        diagramScanned = true;
      } catch (err) {
        console.warn(`Diagram OCR enrich notice on page ${targetPage.pageNumber}:`, err);
      }
    } else if (updatedWords.length > 0 && updatedAnnotations.length === 0) {
      updatedAnnotations = realOCRService.bindWordsToRedInterlinearLayers(
        updatedWords,
        'educational',
        targetPage.renderWidth || 1200
      );
    }

    if (
      connectivity === 'online' &&
      !aiSettingsService.getConfig().preferOffline &&
      !aiSettingsService.isCloudTemporarilyLimited() &&
      updatedAnnotations.length > 0
    ) {
      updatedAnnotations = await realOCRService.resolveOcrAnnotationsOnline(updatedAnnotations);
    }

    if (targetPage.isArabicPage && updatedWords.length <= 3) {
      // صفحات الغلاف العربية (أو الصفحات التي تحوي كلمة إنجليزية مفردة مثل subscribe) تبقى أصلية مع ترجمة أي كلمة إنجليزية فيها
      const tokenRes = updatedWords.length > 0
        ? await medicalTranslationEngine.translateText(updatedWords.map(w => w.text).join(' '), {
            connectivity,
            mode: 'medical',
            jobId: docJobIdRef.current,
            skipOnlineSentenceRefinement: true
          })
        : null;
      return {
        ...targetPage,
        originalText: updatedOriginalText,
        translatedText: tokenRes?.fullArabicText || updatedOriginalText,
        explanation: 'صفحة عربية محفوظة بأصلها وتخطيطها دون تغيير مع ترجمة أي كلمة إنجليزية واردة فيها.',
        isTranslated: true,
        sentences: tokenRes?.sentences || [],
        wordTokens: tokenRes?.allWords || [],
        vectorWords: updatedWords,
        annotations: updatedAnnotations,
        diagramScanned: true
      };
    }

    const transResult = await medicalTranslationEngine.translateText(updatedOriginalText, {
      connectivity,
      mode: 'medical',
      jobId: docJobIdRef.current,
      skipOnlineSentenceRefinement: true
    });

    return {
      ...targetPage,
      originalText: updatedOriginalText,
      translatedText: transResult.fullArabicText,
      explanation: 'تمت ترجمة الصفحة كلمة بكلمة (بما في ذلك نصوص الرسومات والمخططات) مع الحفاظ الكامل على الأصل.',
      isTranslated: true,
      sentences: transResult.sentences,
      wordTokens: transResult.allWords,
      vectorWords: updatedWords,
      annotations: updatedAnnotations,
      diagramScanned
    };
  };

  /**
   * مسار الترجمة التعليمية التلقائي: يترجم جميع الصفحات ونصوص الرسومات بالتتابع فور رفع أو فتح الملزمة
   */
  const runAutoTranslationPipeline = async (initialPages: DocumentPage[], jobTag: string) => {
    if (!initialPages || initialPages.length === 0) return;
    setIsTranslating(true);
    setAutoReadyForPdfExport(false);
    const updated = [...initialPages];

    try {
      for (let i = 0; i < updated.length; i++) {
        if (docJobIdRef.current !== jobTag) return;
        setLoadingStatus(`جاري الترجمة التعليمية التلقائية للصفحة ${i + 1} من ${updated.length} (النصوص + الرسومات)...`);
        try {
          const enriched = await enrichPageForEducationalLayer(updated[i], false);
          if (docJobIdRef.current !== jobTag) return;
          updated[i] = enriched;
        } catch (pageErr) {
          console.warn(`Auto-translate fallback on page ${i + 1}:`, pageErr);
          const fallbackRes = await medicalTranslationEngine.translateText(updated[i].originalText, {
            connectivity: 'offline',
            mode: 'medical',
            jobId: jobTag
          });
          if (docJobIdRef.current !== jobTag) return;
          updated[i] = {
            ...updated[i],
            translatedText: fallbackRes.fullArabicText,
            explanation: 'تمت الترجمة بالمحرك الطبي المحلي دون إنترنت.',
            isTranslated: true,
            sentences: fallbackRes.sentences,
            wordTokens: fallbackRes.allWords
          };
        }

        if (docJobIdRef.current !== jobTag) return;
        setPages([...updated]);
        setProgress(Math.round(((i + 1) / updated.length) * 100));
      }

      if (docJobIdRef.current === jobTag) {
        setAutoReadyForPdfExport(true);
      }
    } finally {
      if (docJobIdRef.current === jobTag) {
        setIsTranslating(false);
        setLoadingStatus('');
      }
    }
  };

  const handleLoadBuiltInSamplePdf = async () => {
    const jobTag = `sample_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    docJobIdRef.current = jobTag;
    setAutoReadyForPdfExport(false);
    setDocError('');
    setExportNotice('');
    const sample = generateUntranslatedMedicalSamplePdf();
    await loadBufferData(sample.buffer, 'pdf', sample.fileName, jobTag);
  };

  const refreshSavedExports = () => {
    setSavedExports(ExportManager.listSavedExports());
  };

  const handleOpenSavedRecord = async (rec: SavedExportRecord) => {
    const res = await ExportManager.openSavedExport(rec);
    if (!res.ok && res.error) {
      setDocError(res.error);
    }
  };

  const handleShareSavedRecord = async (rec: SavedExportRecord) => {
    const res = await ExportManager.shareSavedExport(rec);
    if (!res.ok && res.error) {
      setDocError(res.error);
    }
  };

  const handleRedownloadSavedRecord = async (rec: SavedExportRecord) => {
    const res = await ExportManager.redownloadSavedExport(rec);
    refreshSavedExports();
    if (res.ok) {
      setLastExportResult(res);
      setExportNotice(`تم إعادة تنزيل الملف في: ${res.displayPath} (${formatFileSizeArabic(res.sizeBytes)})`);
    } else if (res.error) {
      setDocError(res.error);
    }
  };

  const handleDownloadRawSamplePdf = async () => {
    setDocError('');
    const res = await downloadUntranslatedMedicalSamplePdf();
    refreshSavedExports();
    if (res.ok) {
      setLastExportResult(res);
      setExportNotice(
        `تم تنزيل الملزمة التجريبية الأصلية (${formatFileSizeArabic(res.sizeBytes)}) في: ${res.displayPath}`
      );
    } else {
      setDocError(res.error || 'تعذر تنزيل الملزمة التجريبية على وحدة التخزين.');
    }
  };

  // Process current page safely (including diagram OCR + educational word-by-word layers)
  const handleTranslatePage = async (pageIdx: number, forceDiagramScan = false) => {
    if (!pages[pageIdx]) return;
    const currentJob = docJobIdRef.current;
    setIsTranslating(true);
    setLoadingStatus(
      forceDiagramScan
        ? `جاري مسح نصوص الرسومات والصور في الصفحة ${pageIdx + 1}...`
        : `جاري ترجمة الصفحة ${pageIdx + 1} كلمة بكلمة مع فحص الرسومات...`
    );
    try {
      const targetPage = pages[pageIdx];
      setPages(prev =>
        prev.map((pg, idx) =>
          idx === pageIdx
            ? { ...pg, translatedText: '', wordTokens: undefined, sentences: undefined }
            : pg
        )
      );

      const enriched = await enrichPageForEducationalLayer(targetPage, forceDiagramScan);
      if (docJobIdRef.current !== currentJob) return;

      setPages(prev => {
        const updated = [...prev];
        updated[pageIdx] = enriched;
        return updated;
      });
      setProgress(Math.round(((pageIdx + 1) / pages.length) * 100));
    } finally {
      if (docJobIdRef.current === currentJob) {
        setIsTranslating(false);
        setLoadingStatus('');
      }
    }
  };

  const handleTranslateAll = async () => {
    const jobTag = docJobIdRef.current;
    setIsTranslating(true);
    setLoadingStatus('جاري ترجمة كافة صفحات الملزمة والرسومات كلمة بكلمة بالتتابع...');
    try {
      const updated = [...pages];
      for (let i = 0; i < updated.length; i++) {
        if (docJobIdRef.current !== jobTag) return;
        if (!updated[i].isTranslated || (updated[i].imageDataUrl && !updated[i].diagramScanned && includeDiagramOcr) || !updated[i].wordTokens) {
          setLoadingStatus(`جاري ترجمة الصفحة ${i + 1} من إجمالي ${updated.length} صفحة (مع الرسومات)...`);
          try {
            updated[i] = await enrichPageForEducationalLayer(updated[i], false);
          } catch (pageErr) {
            console.warn(`Fallback offline translation on page ${i + 1}:`, pageErr);
            const fallbackRes = await medicalTranslationEngine.translateText(updated[i].originalText, {
              connectivity: 'offline',
              mode: 'medical',
              jobId: docJobIdRef.current
            });
            updated[i].translatedText = fallbackRes.fullArabicText;
            updated[i].explanation = 'تمت الترجمة بالمحرك الطبي المحلي دون إنترنت.';
            updated[i].isTranslated = true;
            updated[i].sentences = fallbackRes.sentences;
            updated[i].wordTokens = fallbackRes.allWords;
          }
          setPages([...updated]);
          setProgress(Math.round(((i + 1) / updated.length) * 100));
        }
      }
      if (docJobIdRef.current === jobTag) {
        setAutoReadyForPdfExport(true);
      }
    } finally {
      if (docJobIdRef.current === jobTag) {
        setIsTranslating(false);
        setLoadingStatus('');
      }
    }
  };

  const handlePauseOrResumeBatches = async () => {
    if (!isPaused) {
      isPausedRef.current = true;
      setIsPaused(true);
      setLoadingStatus('جاري إيقاف الدفعات بأمان وحفظ التقدم في IndexedDB...');
      return;
    }

    const state = activeBatchStateRef.current;
    const pdfDoc = activePdfDocRef.current;
    if (state && pdfDoc) {
      isPausedRef.current = false;
      setIsPaused(false);
      setIsTranslating(true);
      try {
        await processPdfInBatches(
          pdfDoc,
          state.totalPages,
          state.fileName,
          state.jobId,
          state.nextStartPage,
          pages
        );
      } finally {
        if (docJobIdRef.current === state.jobId && !isPausedRef.current) {
          setIsTranslating(false);
          setLoadingStatus('');
        }
      }
    }
  };

  const handleRestoreSavedJob = async (savedJob: StoredDocumentJob) => {
    try {
      setIsTranslating(true);
      setLoadingStatus(`جاري استرجاع ${savedJob.completedPages} صفحة محفوظة من IndexedDB...`);
      const storedPages = await largeDocumentBatchDB.getAllJobPages(savedJob.jobId);
      if (storedPages.length === 0) {
        setResumableSavedJob(null);
        setIsTranslating(false);
        return;
      }

      docJobIdRef.current = savedJob.jobId;
      setFileName(savedJob.fileName);
      setFileType(savedJob.fileType);

      const pageMap = new Map(storedPages.map((p) => [p.pageNumber, p]));
      const isMassive = savedJob.totalPages > 45;
      const assembled: DocumentPage[] = Array.from({ length: savedJob.totalPages }, (_, idx) => {
        const pNum = idx + 1;
        const found = pageMap.get(pNum);
        if (found) {
          return {
            pageNumber: found.pageNumber,
            originalText: found.originalText,
            translatedText: found.translatedText,
            explanation: found.explanation,
            isTranslated: found.isTranslated,
            sentences: found.sentences,
            wordTokens: found.wordTokens,
            placedCallouts: found.placedCallouts,
            imageDataUrl: !isMassive || pNum <= 15 ? found.imageDataUrl : undefined,
            renderWidth: found.renderWidth,
            renderHeight: found.renderHeight,
            vectorWords: found.vectorWords,
            arabicBoxes: found.arabicBoxes,
            isArabicPage: found.isArabicPage,
            diagramScanned: found.diagramScanned,
            annotations: found.annotations
          };
        }
        return {
          pageNumber: pNum,
          originalText: `[الصفحة ${pNum} لم تُعالج بعد — أعد اختيار الملف أو اضغط ترجمة هذه الصفحة]`,
          translatedText: '',
          explanation: '',
          isTranslated: false
        };
      });

      setPages(assembled);
      setCurrentPageIndex(0);
      setProgress(Math.round((storedPages.length / savedJob.totalPages) * 100));
      setResumableSavedJob(null);
      setViewMode('educational');
      if (assembled[0]?.imageDataUrl) {
        setEducationalTab('visual_interlinear');
        setVisualDisplayView('overlay');
      } else {
        setEducationalTab('word_by_word');
      }
      setAutoReadyForPdfExport(storedPages.length > 0);
      setExportNotice(`تم استرجاع ${storedPages.length} من ${savedJob.totalPages} صفحة من الذاكرة المحلية الدائمة (IndexedDB).`);
    } finally {
      setIsTranslating(false);
      setLoadingStatus('');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (activePdfDocRef.current) {
      memoryManager.cleanupPdfDoc(activePdfDocRef.current);
      activePdfDocRef.current = null;
    }
    const jobTag = `doc_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    docJobIdRef.current = jobTag;
    setFileName(file.name);
    const isPdf = file.name.toLowerCase().endsWith('.pdf');
    const isDocx = file.name.toLowerCase().endsWith('.docx') || file.name.toLowerCase().endsWith('.doc');
    setFileType(isPdf ? 'pdf' : isDocx ? 'docx' : 'text');
    setIsTranslating(true);
    setAutoReadyForPdfExport(false);
    setBatchProgressInfo(null);
    setDocError('');
    setExportNotice('');
    setResumableSavedJob(null);
    setLoadingStatus('جاري فحص وقراءة محتويات الملف...');

    try {
      if (isPdf) {
        setLoadingStatus('جاري فحص ملف الـ PDF وتجهيز المعالجة بالدفعات (15 صفحة/دفعة حتى 500 صفحة)...');
        const arrayBuffer = await file.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
        const pdfDoc = await loadingTask.promise;
        const totalPages = pdfDoc.numPages;

        if (totalPages === 0) {
          memoryManager.cleanupPdfDoc(pdfDoc);
          throw new Error('ملف الـ PDF لا يحتوي على أي صفحات.');
        }

        await processPdfInBatches(pdfDoc, totalPages, file.name, jobTag, 1);
      } else if (isDocx) {
        setLoadingStatus('جاري استخراج نصوص مستند Word...');
        const arrayBuffer = await file.arrayBuffer();
        const res = await mammoth.extractRawText({ arrayBuffer });
        const rawText = res.value || '';
        const paragraphs = rawText
          .split(/\n\s*\n/)
          .map(p => p.trim())
          .filter(p => p.length > 0);
        const slices = paragraphs.length > 0 ? paragraphs : [rawText.trim() || 'محتوى مستند Word'];

        const newPages: DocumentPage[] = slices.map((para, i) => ({
          pageNumber: i + 1,
          originalText: para.trim(),
          translatedText: '',
          explanation: '',
          isTranslated: false
        }));

        setPages(newPages);
        setCurrentPageIndex(0);
        setProgress(0);
        setViewMode('educational');
        setEducationalTab('word_by_word');
        await runAutoTranslationPipeline(newPages, jobTag);
      } else {
        // Plain text
        const text = await file.text();
        const paragraphs = text
          .split(/\n\s*\n/)
          .map(p => p.trim())
          .filter(p => p.length > 0);
        const slices = paragraphs.length > 0 ? paragraphs : [text.trim() || 'محتوى نصي'];

        const newPages: DocumentPage[] = slices.map((para, i) => ({
          pageNumber: i + 1,
          originalText: para.trim(),
          translatedText: '',
          explanation: '',
          isTranslated: false
        }));

        setPages(newPages);
        setCurrentPageIndex(0);
        setProgress(0);
        setViewMode('educational');
        setEducationalTab('word_by_word');
        await runAutoTranslationPipeline(newPages, jobTag);
      }
    } catch (err: any) {
      console.warn('Document parse error:', err);
      setDocError(`تعذر قراءة ملف الـ PDF أو المستند: ${err.message || 'حدث خطأ أثناء فحص الصفحات'}. إذا كان ملف الـ PDF يحتوي صوراً ممسوحة ضوئياً، يمكنك مسحها عبر قسم "التعرف الضوئي (OCR)" أو "ترجمة الصور والرسومات".`);
    } finally {
      if (docJobIdRef.current === jobTag && !isPausedRef.current) {
        setIsTranslating(false);
        setLoadingStatus('');
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleExportPDF = async () => {
    setIsTranslating(true);
    setExportNotice('');
    setDocError('');
    try {
      const preparedPages = [...pages];
      for (let i = 0; i < preparedPages.length; i++) {
        const pg = preparedPages[i];
        const needsDiagramScan = Boolean(pg.imageDataUrl && !pg.diagramScanned && includeDiagramOcr);
        const needsTextTrans = !pg.wordTokens || pg.wordTokens.length === 0;
        if (!pg.isTranslated || needsDiagramScan || needsTextTrans) {
          setLoadingStatus(`جاري تجهيز وتحويل الصفحة ${i + 1} من ${preparedPages.length} إلى PDF مترجم كلمة بكلمة...`);
          preparedPages[i] = await enrichPageForEducationalLayer(pg, false);
          setPages([...preparedPages]);
          setProgress(Math.round(((i + 1) / preparedPages.length) * 100));
        }
      }

      setLoadingStatus('جاري بناء وتجميع جميع الدفعات في ملف PDF واحد مع الحفاظ على الأصل والرسومات...');
      const activeId = docJobIdRef.current;
      const res = await ExportManager.exportLayeredPagesPDF({
        title: `${fileName.replace(/\.[^/.]+$/, '')}_translated_word_by_word`,
        pages: preparedPages.map(p => ({
          pageNumber: p.pageNumber,
          imageDataUrl: p.imageDataUrl,
          annotations: p.annotations,
          originalText: p.originalText,
          translatedText: p.translatedText,
          explanation: p.explanation,
          wordTokens:
            p.wordTokens && p.wordTokens.length > 0
              ? p.wordTokens
              : medicalTranslationEngine.tokenizeSentence(p.originalText, 0)
        })),
        pageLoader: async (pageNumber) => {
          const rec = await largeDocumentBatchDB.getPage(activeId, pageNumber);
          return rec || null;
        },
        onExportProgress: (done, total) => {
          if (total > 15) {
            setLoadingStatus(`جاري تجميع ملف PDF الموحد: صفحة ${done} من ${total}...`);
          }
        },
        includeAppendix: includeExportAppendix,
        defaultColor: arabicPrefs.arabicColor || '#FF0000',
        arabicFontSize: arabicPrefs.arabicFontSize || 20,
        includeWordUnderlines: false
      });

      refreshSavedExports();

      if (res.success && res.sizeBytes > 0) {
        const verifiedResult: SmartDownloadResult = {
          ok: true,
          filename: res.filename,
          sizeBytes: res.sizeBytes,
          displayPath: res.displayPath,
          savedPath: res.savedPath,
          uri: res.uri,
          mimeType: 'application/pdf',
          storageKind: res.storageKind
        };
        setLastExportResult(verifiedResult);
        setExportNotice(
          `تم تحويل وحفظ ${res.pagesExported} صفحة مترجمة (${formatFileSizeArabic(res.sizeBytes)}) في: ${res.displayPath}`
        );
      } else {
        setLastExportResult(null);
        setDocError(
          res.error || 'تعذر حفظ ملف PDF المترجم على وحدة التخزين المحلية. تأكد من صلاحيات التخزين وحاول مرة أخرى.'
        );
      }
    } catch (err: any) {
      setLastExportResult(null);
      setDocError(err?.message || 'حدث خطأ أثناء تحويل أو حفظ ملف PDF المترجم.');
    } finally {
      setIsTranslating(false);
      setLoadingStatus('');
    }
  };

  return (
    <div className="pb-24 pt-4 px-3 sm:px-6 max-w-6xl mx-auto animate-fadeIn overflow-x-hidden">
      
      <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept=".pdf,.docx,.doc,.txt" className="hidden" />

      {/* Screen Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-red-500" />
            <span>تحويل وترجمة ملازم PDF والمستندات كلمة بكلمة</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ترجمة تعليمية كلمة بكلمة باللون الأحمر فوق النصوص والرسومات دون تغيير الأصل أو المساس بالصور، وتحويلها إلى PDF مترجم
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLoadBuiltInSamplePdf}
            disabled={isTranslating}
            className="min-h-[40px] px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-800 dark:text-slate-100 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            title="رفع وترجمة ملزمة PDF طبية تجريبية غير مترجمة تلقائياً"
          >
            <BookCheck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>تشغيل ملزمة تجريبية</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadRawSamplePdf}
            className="min-h-[40px] px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            title="تنزيل نسخة PDF الأصلية غير المترجمة على جهازك لمعاينتها"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>تنزيل الأصل غير المترجم</span>
          </button>

          <button
            type="button"
            onClick={handlePurgeMemory}
            className="min-h-[40px] px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            title="تحرير الذاكرة وتفريغ الرسوميات والصفحات المؤقتة"
          >
            <HardDrive className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span>تحرير الذاكرة</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span>استيراد ملزمة PDF / Word</span>
          </button>

          <button
            type="button"
            onClick={handleExportPDF}
            disabled={isTranslating}
            className="min-h-[40px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            title="تحويل الملزمة بالكامل إلى PDF مترجم كلمة بكلمة دون تغيير الأصل أو الرسومات"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>تحويل إلى PDF مترجم</span>
          </button>
        </div>
      </div>

      {/* Export Options Bar */}
      <div className="mb-3 flex flex-wrap items-center gap-4 px-4 py-2.5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs">
        <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300 font-semibold">
          <input
            type="checkbox"
            checked={includeDiagramOcr}
            onChange={(e) => setIncludeDiagramOcr(e.target.checked)}
            className="rounded accent-red-600"
          />
          <span>اكتشاف وترجمة النصوص داخل الصور والرسومات بـ OCR تلقائياً</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300 font-semibold">
          <input
            type="checkbox"
            checked={includeExportAppendix}
            onChange={(e) => setIncludeExportAppendix(e.target.checked)}
            className="rounded accent-blue-600"
          />
          <span>إرفاق ملحق الشرح التعليمي والملخصات في نهاية PDF</span>
        </label>
      </div>

      {autoReadyForPdfExport && !isTranslating && !lastExportResult && !exportNotice && (
        <div className="mb-4 p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-bold">
              تمت الترجمة التعليمية التلقائية لـ {pages.length} صفحة مع الرسومات كلمة بكلمة باللون الأحمر، وملف PDF المترجم جاهز للتنزيل.
            </span>
          </div>
          <button
            type="button"
            onClick={handleExportPDF}
            className="min-h-[38px] px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>تنزيل PDF المترجم الآن</span>
          </button>
        </div>
      )}

      {(exportNotice || lastExportResult) && (
        <div
          data-testid="verified-export-banner"
          className="mb-4 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100 text-xs space-y-2.5 animate-fadeIn overflow-hidden"
        >
          <div className="flex items-start justify-between gap-2 min-w-0">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0 flex-1">
                <p className="font-extrabold break-words">
                  {exportNotice || `تم حفظ الملف: ${lastExportResult?.filename}`}
                </p>
                {lastExportResult && (
                  <p className="text-[11px] text-emerald-800 dark:text-emerald-200 flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                    <span className="inline-flex items-start gap-1 font-bold break-all min-w-0">
                      <FolderOpen className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span className="break-all">مكان الحفظ: {lastExportResult.displayPath}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums shrink-0">
                      الحجم: {formatFileSizeArabic(lastExportResult.sizeBytes)}
                    </span>
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setExportNotice('');
                setLastExportResult(null);
              }}
              className="p-1 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900 text-emerald-700 dark:text-emerald-300 shrink-0"
              aria-label="إغلاق إشعار التنزيل"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {lastExportResult && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  handleOpenSavedRecord({
                    id: 'latest',
                    fileName: lastExportResult.filename,
                    savedPath: lastExportResult.savedPath,
                    displayPath: lastExportResult.displayPath,
                    uri: lastExportResult.uri,
                    sizeBytes: lastExportResult.sizeBytes,
                    mimeType: lastExportResult.mimeType,
                    savedAt: Date.now(),
                    storageKind: lastExportResult.storageKind
                  })
                }
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>فتح الملف</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  handleShareSavedRecord({
                    id: 'latest',
                    fileName: lastExportResult.filename,
                    savedPath: lastExportResult.savedPath,
                    displayPath: lastExportResult.displayPath,
                    uri: lastExportResult.uri,
                    sizeBytes: lastExportResult.sizeBytes,
                    mimeType: lastExportResult.mimeType,
                    savedAt: Date.now(),
                    storageKind: lastExportResult.storageKind
                  })
                }
                className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-slate-700 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-700 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>مشاركة PDF</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  handleRedownloadSavedRecord({
                    id: 'latest',
                    fileName: lastExportResult.filename,
                    savedPath: lastExportResult.savedPath,
                    displayPath: lastExportResult.displayPath,
                    uri: lastExportResult.uri,
                    sizeBytes: lastExportResult.sizeBytes,
                    mimeType: lastExportResult.mimeType,
                    savedAt: Date.now(),
                    storageKind: lastExportResult.storageKind
                  })
                }
                className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>إعادة التنزيل</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Offline Saved Exports History */}
      {savedExports.length > 0 && (
        <div
          data-testid="saved-exports-panel"
          className="mb-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 px-4 py-3 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowSavedExportsDrawer((prev) => !prev)}
              className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100"
            >
              <FolderOpen className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <span>الملفات المترجمة المحفوظة أوفلاين ({savedExports.length})</span>
              <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                — Downloads / SmartMedicalTranslator
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowSavedExportsDrawer((prev) => !prev)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold whitespace-nowrap shrink-0"
            >
              {showSavedExportsDrawer ? 'إخفاء' : 'عرض الكل'}
            </button>
          </div>

          {showSavedExportsDrawer && (
            <div className="mt-3 space-y-2 border-t border-slate-100 dark:border-slate-800 pt-2.5">
              {savedExports.slice(0, 6).map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white truncate">{rec.fileName}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {rec.displayPath || rec.savedPath} · {formatFileSizeArabic(rec.sizeBytes)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenSavedRecord(rec)}
                      className="px-2.5 py-1 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-[11px] font-bold"
                    >
                      فتح
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShareSavedRecord(rec)}
                      className="px-2.5 py-1 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-100 border border-slate-200 dark:border-slate-600 rounded-lg text-[11px] font-bold"
                    >
                      مشاركة
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRedownloadSavedRecord(rec)}
                      className="px-2.5 py-1 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-100 border border-slate-200 dark:border-slate-600 rounded-lg text-[11px] font-bold"
                    >
                      إعادة تنزيل
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Memory Purged Notice */}
      {memoryPurgedMessage && (
        <div className="mb-4 p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-2.5 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-bold">{memoryPurgedMessage}</span>
        </div>
      )}

      {/* Parsing Error Notice */}
      {docError && (
        <div className="mb-4 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-start justify-between gap-3 animate-fadeIn">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{docError}</p>
          </div>
          <button
            onClick={() => setDocError('')}
            className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900 text-rose-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Document Meta Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 mb-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl text-white ${
              fileType === 'pdf' ? 'bg-red-500' : fileType === 'docx' ? 'bg-sky-600' : 'bg-slate-700'
            }`}>
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate max-w-sm sm:max-w-md">
                {fileName}
              </h3>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                <span>الصيغة: {fileType.toUpperCase()}</span>
                <span aria-hidden="true">·</span>
                <span>الصفحات: {pages.length}</span>
                <span aria-hidden="true">·</span>
                <span>الإنجاز: {progress}%</span>
              </div>
            </div>
          </div>

          {/* Unboxed clean metadata notice */}
          <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-bold">
            <Stethoscope className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>معجم حتّي الطبي المدمج</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span>يعمل أوفلاين</span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-3">
          <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
            <div
              className="bg-blue-600 h-full rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      {/* IndexedDB Resumable / Saved Multi-Batch Document Banner */}
      {resumableSavedJob && !isTranslating && (
        <div className="mb-4 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="font-bold">
              يوجد مستند محفوظ في قاعدة البيانات المحلية (IndexedDB): {resumableSavedJob.fileName} ({resumableSavedJob.completedPages} من {resumableSavedJob.totalPages} صفحة)
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleRestoreSavedJob(resumableSavedJob)}
              className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors"
            >
              استرجاع المحفوظ
            </button>
            <button
              type="button"
              onClick={() => setResumableSavedJob(null)}
              className="px-2.5 py-1.5 bg-white/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold"
            >
              تجاهل
            </button>
          </div>
        </div>
      )}

      {/* Loading Status Indicator with Pause/Resume for Batch Jobs */}
      {loadingStatus && (
        <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs text-blue-800 dark:text-blue-200">
          <div className="flex items-center gap-3">
            {!isPaused && <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin shrink-0" />}
            <span className="font-bold">{loadingStatus}</span>
            {batchProgressInfo && (
              <span className="text-[11px] font-mono opacity-80 tabular-nums">
                (الدفعة {batchProgressInfo.currentBatch}/{batchProgressInfo.totalBatches})
              </span>
            )}
          </div>
          {activePdfDocRef.current && (
            <button
              type="button"
              onClick={handlePauseOrResumeBatches}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 transition-colors ${
                isPaused ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{isPaused ? 'استئناف الدفعات' : 'إيقاف مؤقت'}</span>
            </button>
          )}
        </div>
      )}

      {/* Page Navigation & Batch Controls */}
      <div className="flex flex-col sm:flex-row items-center justify-between bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 mb-4 shadow-xs gap-3">
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
          <button
            onClick={() => setCurrentPageIndex(prev => Math.max(0, prev - 1))}
            disabled={currentPageIndex === 0}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            title="الصفحة السابقة"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          {/* Jump to Page selector */}
          <select
            value={currentPageIndex}
            onChange={(e) => setCurrentPageIndex(Number(e.target.value))}
            className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 max-w-[200px]"
          >
            {pages.map((p, idx) => (
              <option key={idx} value={idx}>
                صفحة {p.pageNumber} {p.isTranslated ? '✓ (مترجمة)' : '(غير مترجمة)'}
              </option>
            ))}
          </select>

          {pages.length > 15 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const target = Math.max(1, Math.min(pages.length, Number(pageJumpInput) || 1));
                setCurrentPageIndex(target - 1);
              }}
              className="flex items-center gap-1"
            >
              <input
                type="number"
                min={1}
                max={pages.length}
                value={pageJumpInput}
                onChange={(e) => setPageJumpInput(e.target.value)}
                aria-label="الانتقال إلى رقم صفحة"
                className="w-16 px-2 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-center text-slate-800 dark:text-slate-100 tabular-nums"
              />
              <button
                type="submit"
                className="px-2 py-1 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-800 dark:text-slate-100 rounded-lg text-[11px] font-bold"
              >
                انتقال
              </button>
            </form>
          )}

          <span className="text-xs text-slate-400 font-medium tabular-nums">
            من إجمالي {pages.length}
          </span>

          <button
            onClick={() => setCurrentPageIndex(prev => Math.min(pages.length - 1, prev + 1))}
            disabled={currentPageIndex === pages.length - 1}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            title="الصفحة التالية"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <button
            onClick={() => handleTranslatePage(currentPageIndex)}
            disabled={isTranslating}
            className="px-3.5 py-2 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-xl text-xs font-bold hover:bg-blue-100 transition-colors flex items-center gap-1.5 disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            <span>ترجمة هذه الصفحة</span>
          </button>

          <button
            onClick={handleTranslateAll}
            disabled={isTranslating}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>ترجمة كافة الصفحات بالتتابع</span>
          </button>
        </div>
      </div>

      {/* View Options & Zoom Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 mb-4 shadow-xs">
        {/* Mode Switch: Educational vs Original Alone vs Side-by-Side */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs">
          <button
            onClick={() => setViewMode('educational')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
              viewMode === 'educational'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>الوضع التعليمي الشامل</span>
          </button>
          <button
            onClick={() => setViewMode('original')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
              viewMode === 'original'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>عرض النص الأصلي والترجمة جنباً لجنب</span>
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-xl text-xs">
          <span className="text-[11px] text-slate-500 font-bold ml-1">حجم العرض:</span>
          <button
            onClick={() => setZoomScale(prev => Math.max(0.75, Number((prev - 0.15).toFixed(2))))}
            className="p-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
            title="تصغير"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400 px-1">
            {Math.round(zoomScale * 100)}%
          </span>
          <button
            onClick={() => setZoomScale(prev => Math.min(2.0, Number((prev + 0.15).toFixed(2))))}
            className="p-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
            title="تكبير"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={() => setZoomScale(1)}
            className="p-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
            title="الحجم الافتراضي"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Quick Arabic Font Size & Color Control */}
        <ArabicTranslationAppearanceControls variant="popover" />
      </div>

      {/* Main Content Area with Responsive Zoom */}
      <div
        className={educationalTab === 'visual_interlinear' ? undefined : 'overflow-x-auto'}
        style={
          educationalTab !== 'visual_interlinear' && zoomScale !== 1
            ? { zoom: zoomScale }
            : undefined
        }
      >
        {viewMode === 'educational' ? (
          /* Educational Mode (النص الإنجليزي -> كلمة بكلمة -> ترجمة الجمل -> الشرح) */
          <div className="space-y-4">
            {/* Sub-view toggle inside Educational Mode */}
            <div className="flex flex-wrap items-center gap-2 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl w-fit">
              {activePage.imageDataUrl && (
                <button
                  onClick={() => setEducationalTab('visual_interlinear')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                    educationalTab === 'visual_interlinear'
                      ? 'bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5 text-red-500" />
                  <span>الصفحة الأصلية والرسومات (كلمة بكلمة)</span>
                </button>
              )}
              <button
                onClick={() => setEducationalTab('word_by_word')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  educationalTab === 'word_by_word'
                    ? 'bg-white dark:bg-slate-900 text-purple-700 dark:text-purple-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Type className="w-3.5 h-3.5 text-purple-500" />
                <span>النص كلمة بكلمة (بدون تداخل)</span>
              </button>
              <button
                onClick={() => setEducationalTab('sentences')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  educationalTab === 'sentences'
                    ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-blue-500" />
                <span>جملة بجملة</span>
              </button>
              <button
                onClick={() => setEducationalTab('full_text')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  educationalTab === 'full_text'
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                <span>الفقرة الكاملة والشرح</span>
              </button>
            </div>

            {/* 0. Visual Original-Preserved PDF Page + Non-Overlapping Expanded Arabic Layer */}
            {educationalTab === 'visual_interlinear' && activePage.imageDataUrl && (
              <div className="space-y-3">
                <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                    <button
                      onClick={() => setVisualDisplayView('overlay')}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                        visualDisplayView === 'overlay'
                          ? 'bg-red-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      الأصل + كلمة بكلمة
                    </button>
                    <button
                      onClick={() => setVisualDisplayView('original')}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                        visualDisplayView === 'original'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      الأصل فقط
                    </button>
                    <button
                      onClick={() => setVisualDisplayView('split')}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                        visualDisplayView === 'split'
                          ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      مقارنة منقسمة
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleTranslatePage(currentPageIndex, true)}
                      disabled={isTranslating}
                      className="px-3 py-1.5 bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 rounded-xl font-bold flex items-center gap-1.5 disabled:opacity-50"
                      title="تشغيل مسح OCR إضافي لاكتشاف وترجمة النصوص المرسومة داخل الصور والمخططات بهذه الصفحة"
                    >
                      <ScanSearch className="w-3.5 h-3.5" />
                      <span>مسح نصوص الرسومات بالصفحة (OCR)</span>
                    </button>
                  </div>
                </div>

                <div className="bg-slate-900 rounded-3xl p-2 sm:p-4 border border-slate-200 dark:border-slate-800 shadow-md overflow-auto">
                  {(visualDisplayView === 'overlay' || visualDisplayView === 'split') && expandedBands.length > 0 ? (
                    <div
                      ref={visualSheetRef}
                      data-testid="pdf-expanded-interlinear-sheet"
                      style={{ width: `${Math.round(zoomScale * 100)}%` }}
                      className="relative mx-auto bg-white rounded-xl overflow-hidden shadow-lg select-none transition-[width] duration-150"
                    >
                      {visualDisplayView === 'split' && (
                        <div
                          className="absolute inset-y-0 z-30 w-0.5 bg-amber-400 pointer-events-none shadow-md"
                          style={{ left: `${splitSliderPos}%` }}
                        />
                      )}

                      {expandedBands.map((band) => {
                        const effectiveSheetW = Math.max(320, visualContainerWidth);
                        const estimatedSliceRenderH = Math.max(12, Math.round((band.srcHeight / band.natWidth) * effectiveSheetW));
                        const estimatedWordPxH = Math.max(
                          11,
                          Math.round(((band.avgWordHeightPct / 100) * band.natHeight / band.natWidth) * effectiveSheetW)
                        );
                        const contrast = getArabicContrastStyle(arabicPrefs.arabicColor, false);
                        const splitClipStyle =
                          visualDisplayView === 'split'
                            ? { clipPath: `inset(0 0 0 ${splitSliderPos}%)` }
                            : undefined;

                        // If protected multi-line region (diagram/table): allow safe non-overlapping small labels inside free gaps only,
                        // and place any remaining dense labels safely in an independent strip underneath the figure.
                        const safeOverlayItems = band.isProtectedRegion
                          ? band.items.filter((a) => a.fitsInOriginalGap === true)
                          : [];
                        const safeOverlayIds = new Set(safeOverlayItems.map((a) => a.id));
                        const belowStripItems = band.isProtectedRegion
                          ? band.items.filter((a) => !safeOverlayIds.has(a.id))
                          : band.items;

                        const bandLayout = layoutArabicBandSlots(
                          belowStripItems,
                          effectiveSheetW,
                          arabicPrefs.arabicFontSize,
                          estimatedWordPxH
                        );

                        return (
                          <div key={band.bandIndex} className="w-full">
                            {/* Untouched Original English Line / Diagram Slice */}
                            <div className="relative w-full">
                              <img
                                src={band.sliceDataUrl}
                                alt={`Page ${activePage.pageNumber} line ${band.bandIndex + 1}`}
                                className="w-full h-auto block pointer-events-none"
                              />
                              {safeOverlayItems.length > 0 && (
                                <div className="absolute inset-0" style={splitClipStyle}>
                                  {safeOverlayItems.map((ann) => {
                                    const gloss = (ann.arabicText || '').trim();
                                    const isPhonetic = Boolean(ann.isPhoneticFallback || ann.needsReview || gloss.startsWith('نطق:'));
                                    const displayText = isPhonetic && !gloss.startsWith('نطق:') ? `نطق: ${gloss}` : gloss;
                                    const isSelected = selectedAnnotationId === ann.id;
                                    const wordHeightPx = ((ann.box.height / 100) * band.natHeight / band.natWidth) * effectiveSheetW;
                                    // Strictly smaller than original English height on fixed graphics
                                    const fixedFontPx = Math.max(
                                      8,
                                      Math.min(
                                        Math.floor(wordHeightPx * 0.72),
                                        Math.round(arabicPrefs.arabicFontSize * 0.56)
                                      )
                                    );
                                    const calloutGlobalY = (ann.calloutPos.y / 100) * band.natHeight;
                                    const relTopPct = Math.max(2, Math.min(96, ((calloutGlobalY - band.srcY) / Math.max(1, band.srcHeight)) * 100));
                                    const fixedContrast = getArabicContrastStyle(arabicPrefs.arabicColor, true);

                                    return (
                                      <button
                                        key={ann.id}
                                        type="button"
                                        onClick={() => setSelectedAnnotationId(ann.id)}
                                        style={{
                                          left: `${ann.calloutPos.x}%`,
                                          top: `${relTopPct}%`,
                                          transform: 'translate(-50%, -50%)',
                                          color: arabicPrefs.arabicColor,
                                          fontSize: `${fixedFontPx}px`,
                                          textShadow: fixedContrast.textShadow,
                                          backgroundColor: fixedContrast.backdropBg !== 'transparent' ? fixedContrast.backdropBg : undefined,
                                          borderRadius: fixedContrast.backdropBg !== 'transparent' ? '3px' : undefined
                                        }}
                                        title={`${ann.text} ➔ ${displayText}`}
                                        className={`arabic-translation-text absolute px-0.5 leading-none font-bold whitespace-nowrap inline-flex items-center gap-0.5 cursor-pointer ${
                                          isSelected ? 'scale-110 z-30 underline' : 'z-20 hover:scale-105'
                                        }`}
                                        dir="rtl"
                                      >
                                        <span>{displayText}</span>
                                        {isPhonetic && <AlertTriangle className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            {/* Dedicated Non-Overlapping Interlinear Arabic Strip Directly Below Slice */}
                            {bandLayout.slots.length > 0 && (
                              <div
                                data-testid="expanded-arabic-band"
                                style={{
                                  height: `${bandLayout.totalBandHeightPx}px`,
                                  minHeight: `${Math.max(20, estimatedSliceRenderH > 0 ? bandLayout.totalBandHeightPx : 20)}px`,
                                  ...splitClipStyle
                                }}
                                className="relative w-full bg-white border-b border-slate-100"
                              >
                                {/* Light vertical leader tick indicators only when wrapped or shifted */}
                                <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-30">
                                  {bandLayout.slots.map((slot) => {
                                    const needGuide = slot.subRow > 0 || Math.abs(slot.centerXPct - slot.anchorXPct) > 2.8;
                                    if (!needGuide) return null;
                                    const targetY = Math.max(2, slot.subRow * bandLayout.subRowHeightPx + 3);
                                    return (
                                      <line
                                        key={`g-${slot.ann.id}`}
                                        x1={`${slot.anchorXPct}%`}
                                        y1="0"
                                        x2={`${slot.centerXPct}%`}
                                        y2={`${targetY}`}
                                        stroke={arabicPrefs.arabicColor}
                                        strokeWidth="1"
                                        strokeDasharray="2 2"
                                      />
                                    );
                                  })}
                                </svg>

                                {bandLayout.slots.map((slot) => {
                                  const isSelected = selectedAnnotationId === slot.ann.id;
                                  const topPx = 2 + slot.subRow * bandLayout.subRowHeightPx + Math.round(bandLayout.subRowHeightPx / 2);
                                  return (
                                    <button
                                      key={slot.ann.id}
                                      type="button"
                                      onClick={() => setSelectedAnnotationId(slot.ann.id)}
                                      style={{
                                        left: `${slot.centerXPct}%`,
                                        top: `${topPx}px`,
                                        transform: 'translate(-50%, -50%)',
                                        color: arabicPrefs.arabicColor,
                                        fontSize: `${bandLayout.effectiveFontPx}px`,
                                        textShadow: contrast.textShadow,
                                        backgroundColor: contrast.backdropBg !== 'transparent' ? contrast.backdropBg : undefined,
                                        borderRadius: contrast.backdropBg !== 'transparent' ? '4px' : undefined
                                      }}
                                      title={slot.isPhonetic ? `${slot.ann.text} ➔ ${slot.displayText} (نطق تقريبي)` : `${slot.ann.text} ➔ ${slot.displayText}`}
                                      className={`arabic-translation-text absolute px-1 py-0.5 leading-none font-bold whitespace-nowrap inline-flex items-center gap-0.5 cursor-pointer transition-transform ${
                                        isSelected ? 'scale-110 z-30 underline' : 'z-20 hover:scale-105'
                                      }`}
                                      dir="rtl"
                                    >
                                      <span>{slot.displayText}</span>
                                      {slot.isPhonetic && <AlertTriangle className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      ref={visualSheetRef}
                      style={{ width: `${Math.round(zoomScale * 100)}%` }}
                      className="relative mx-auto select-none transition-[width] duration-150"
                    >
                      <img
                        src={activePage.imageDataUrl}
                        alt={`Page ${activePage.pageNumber}`}
                        className="w-full h-auto rounded-xl block pointer-events-none"
                      />

                      {visualDisplayView === 'split' && (
                        <div
                          className="absolute inset-y-0 z-30 w-0.5 bg-amber-400 pointer-events-none shadow-md"
                          style={{ left: `${splitSliderPos}%` }}
                        />
                      )}

                      {visualDisplayView !== 'original' && (
                        <div
                          className="absolute inset-0"
                          style={visualDisplayView === 'split' ? { clipPath: `inset(0 0 0 ${splitSliderPos}%)` } : undefined}
                        >
                          {(activePage.annotations || []).map(ann => {
                            if (ann.visible === false || ann.fitsInOriginalGap === false) return null;
                            const gloss = (ann.arabicText || '').trim();
                            if (!gloss || (gloss === ann.text.trim() && !ann.needsReview && !ann.isPhoneticFallback)) return null;
                            const isSelected = selectedAnnotationId === ann.id;
                            const isPhonetic = Boolean(ann.isPhoneticFallback || ann.needsReview || gloss.startsWith('نطق:'));
                            const displayText = isPhonetic && !gloss.startsWith('نطق:') ? `نطق: ${gloss}` : gloss;
                            const contrast = getArabicContrastStyle(arabicPrefs.arabicColor, true);
                            const sheetW = Math.max(320, visualContainerWidth);
                            const natW = activePage.renderWidth || 1200;
                            const natH = activePage.renderHeight || 1600;
                            const wordHeightPx = ((ann.box.height / 100) * natH / natW) * sheetW;
                            // Strict rule: fixed image overlay MUST remain smaller than original English word height
                            const scaledOverlayPx = Math.max(
                              8,
                              Math.min(
                                Math.floor(wordHeightPx * 0.72),
                                Math.round(arabicPrefs.arabicFontSize * 0.54)
                              )
                            );
                            return (
                              <button
                                key={ann.id}
                                type="button"
                                onClick={() => setSelectedAnnotationId(ann.id)}
                                style={{
                                  left: `${ann.calloutPos.x}%`,
                                  top: `${ann.calloutPos.y}%`,
                                  transform: 'translate(-50%, -50%)',
                                  color: arabicPrefs.arabicColor,
                                  fontSize: `${scaledOverlayPx}px`,
                                  textShadow: contrast.textShadow,
                                  backgroundColor: contrast.backdropBg !== 'transparent' ? contrast.backdropBg : undefined,
                                  borderRadius: contrast.backdropBg !== 'transparent' ? '4px' : undefined
                                }}
                                title={isPhonetic ? `${ann.text} ➔ ${displayText} (نطق تقريبي)` : `${ann.text} ➔ ${displayText}`}
                                className={`arabic-translation-text absolute px-1 py-0.5 leading-none font-bold whitespace-nowrap inline-flex items-center gap-0.5 cursor-pointer transition-transform ${
                                  isSelected ? 'scale-125 z-30 underline' : 'z-20 hover:scale-110'
                                }`}
                                dir="rtl"
                              >
                                <span>{displayText}</span>
                                {isPhonetic && <AlertTriangle className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {visualDisplayView === 'split' && (
                  <div className="bg-slate-900 p-2.5 rounded-2xl flex items-center gap-3 text-xs">
                    <span className="text-white font-bold">الصفحة الأصلية</span>
                    <input
                      type="range"
                      min="5"
                      max="95"
                      value={splitSliderPos}
                      onChange={(e) => setSplitSliderPos(parseInt(e.target.value, 10))}
                      className="flex-1 accent-amber-400 cursor-ew-resize"
                    />
                    <span className="text-white font-bold">المترجمة كلمة بكلمة</span>
                  </div>
                )}

                {(() => {
                  const isFallbackOnly =
                    (visualDisplayView === 'overlay' || visualDisplayView === 'split') &&
                    expandedBands.length === 0;
                  if (!isFallbackOnly) return null;
                  const overflowItems = (activePage.annotations || []).filter((ann) => {
                    if (ann.visible === false || ann.fitsInOriginalGap !== false) return false;
                    const gloss = (ann.arabicText || '').trim();
                    const isPhonetic = Boolean(ann.isPhoneticFallback || ann.needsReview || gloss.startsWith('نطق:'));
                    return Boolean(gloss && (gloss !== ann.text.trim() || isPhonetic));
                  });
                  if (overflowItems.length === 0) return null;
                  const contrast = getArabicContrastStyle(arabicPrefs.arabicColor, false);

                  return (
                    <div
                      data-testid="pdf-overflow-interlinear-strip"
                      className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5"
                    >
                      <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                        كلمات الأسطر المتقاربة في مساحة مستقلة دون تغطية النص الأصلي ({overflowItems.length}):
                      </div>
                      <div className="flex flex-wrap gap-2" dir="rtl">
                        {overflowItems.map((ann) => {
                          const gloss = (ann.arabicText || '').trim();
                          const isPhonetic = Boolean(ann.isPhoneticFallback || ann.needsReview || gloss.startsWith('نطق:'));
                          const displayText = isPhonetic && !gloss.startsWith('نطق:') ? `نطق: ${gloss}` : gloss;
                          const isSelected = selectedAnnotationId === ann.id;
                          return (
                            <button
                              key={`pdf-ov-${ann.id}`}
                              type="button"
                              onClick={() => setSelectedAnnotationId(ann.id)}
                              className={`px-2.5 py-1.5 rounded-xl border text-right transition-all flex items-center gap-2 ${
                                isSelected
                                  ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400'
                                  : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-blue-300'
                              }`}
                            >
                              <span
                                className="arabic-translation-text font-bold leading-snug inline-flex items-center gap-1"
                                style={{
                                  color: arabicPrefs.arabicColor,
                                  fontSize: `${arabicPrefs.arabicFontSize}px`,
                                  textShadow: contrast.textShadow,
                                  backgroundColor: contrast.backdropBg !== 'transparent' ? contrast.backdropBg : undefined,
                                  borderRadius: contrast.backdropBg !== 'transparent' ? '4px' : undefined,
                                  padding: contrast.backdropBg !== 'transparent' ? '1px 5px' : undefined
                                }}
                              >
                                <span>{displayText}</span>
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

                {/* Selected Word / Diagram Label Educational Inspector */}
                {(() => {
                  const selectedAnn = (activePage.annotations || []).find(a => a.id === selectedAnnotationId);
                  if (!selectedAnn) {
                    return (
                      <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 text-center">
                        انقر على أي ترجمة حمراء فوق النص أو الرسومات لعرض الشرح الطبي والتفصيل التعليمي للكلمة ونطقها.
                      </div>
                    );
                  }
                  return (
                    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold font-mono text-slate-900 dark:text-white" dir="ltr">
                            {selectedAnn.text}
                          </span>
                          <span
                            className="arabic-translation-text text-sm font-extrabold"
                            style={{
                              color: arabicPrefs.arabicColor,
                              textShadow: getArabicContrastStyle(arabicPrefs.arabicColor, false).textShadow
                            }}
                          >
                            ➔ {selectedAnn.arabicText}
                          </span>
                          {(selectedAnn.isPhoneticFallback || selectedAnn.needsReview) && (
                            <span className="text-[11px] px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              <span>نطق عربي تقريبي (كلمة نادرة)</span>
                            </span>
                          )}
                          {selectedAnn.domain && (
                            <span className="text-[11px] px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-bold">
                              {selectedAnn.domain}
                            </span>
                          )}
                        </div>
                        {selectedAnn.explanation && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {selectedAnn.explanation}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                              window.speechSynthesis.cancel();
                              const u = new SpeechSynthesisUtterance(selectedAnn.text);
                              u.lang = 'en-US';
                              window.speechSynthesis.speak(u);
                            }
                          }}
                          className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>نطق</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigateTo('dictionary', { searchQuery: selectedAnn.text })}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold"
                        >
                          في القاموس الطبي
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* 1. Word-by-Word Interlinear View (Pristine Interlinear Flow) */}
            {educationalTab === 'word_by_word' && (
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
                <InterlinearWordView
                  tokens={
                    activePage.wordTokens && activePage.wordTokens.length > 0
                      ? activePage.wordTokens.map(t => ({
                          english: t.english,
                          arabic: t.arabic,
                          cleanText: t.cleanText,
                          isMedicalTerm: t.isMedicalTerm,
                          domain: t.domain,
                          definition: t.definition,
                          lineIndex: t.lineIndex,
                          needsReview: t.needsReview,
                          isPhoneticFallback: t.isPhoneticFallback
                        }))
                      : (() => {
                          const lines = cleanExtractedMedicalLines(activePage.originalText, 'en');
                          const effectiveLines = lines.length > 0 ? lines : [activePage.originalText];
                          let offset = 0;
                          return effectiveLines.flatMap((lineStr, lineIdx) => {
                            const lineToks = medicalTranslationEngine.tokenizeSentence(
                              lineStr,
                              offset,
                              undefined,
                              lineIdx
                            );
                            offset += lineToks.length;
                            return lineToks.map(t => ({
                              english: t.english,
                              arabic: t.arabic,
                              cleanText: t.cleanText,
                              isMedicalTerm: t.isMedicalTerm,
                              domain: t.domain,
                              definition: t.definition,
                              lineIndex: t.lineIndex,
                              needsReview: t.needsReview,
                              isPhoneticFallback: t.isPhoneticFallback
                            }));
                          });
                        })()
                  }
                  originalText={activePage.originalText}
                  fullTranslation={activePage.translatedText}
                  explanation={activePage.explanation}
                  showToolbar={true}
                  onTermClick={(term) => onNavigateTo('dictionary', { searchQuery: term })}
                />
              </div>
            )}

            {/* 2. Sentence-by-Sentence View */}
            {educationalTab === 'sentences' && (
              <div className="space-y-3">
                {(activePage.sentences && activePage.sentences.length > 0
                  ? activePage.sentences
                  : medicalTranslationEngine.splitIntoSentences(activePage.originalText).map((s, idx) => ({
                      sentenceIndex: idx + 1,
                      originalSentence: s,
                      fullTranslation: activePage.isTranslated ? activePage.translatedText : '',
                      words: [],
                      confidence: 90,
                      medicalTermsCount: 0,
                      engineUsed: 'offline_medical_model' as const
                    }))
                ).map((sent, sIdx) => (
                  <div key={sIdx} className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-400 font-bold border-b border-slate-100 dark:border-slate-800 pb-1.5">
                      <span>الجملة {sent.sentenceIndex}</span>
                      <span className="font-mono text-[10px]">Medical Sentence Unit</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 font-medium select-text" dir="ltr">
                      {sent.originalSentence}
                    </p>
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/60 text-xs sm:text-sm font-bold text-blue-700 dark:text-blue-300 select-text" dir="rtl">
                      {sent.fullTranslation || activePage.translatedText || 'اضغط على زر الترجمة أعلى الصفحة لمعالجة الجملة.'}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 3. Full Text & Clinical Explanation View */}
            {educationalTab === 'full_text' && (
              <div className="space-y-4">
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 mb-3">
                    <span className="text-xs font-bold text-slate-500">1. النص الإنجليزي من الصفحة:</span>
                    <span className="text-[11px] font-mono text-slate-400">Page {activePage.pageNumber}</span>
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed font-sans select-text">
                    {activePage.originalText}
                  </p>
                </div>

                <div className="bg-blue-50/70 dark:bg-blue-950/30 rounded-2xl p-5 border border-blue-200 dark:border-blue-900 shadow-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-blue-200/50 dark:border-blue-800 mb-3">
                    <span className="text-xs font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>2. الترجمة الطبية المعتمدة للفقرة:</span>
                    </span>
                  </div>
                  {activePage.isTranslated ? (
                    <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed font-medium select-text">
                      {activePage.translatedText}
                    </p>
                  ) : (
                    <div className="py-4 text-center text-xs text-slate-400 italic">
                      لم تتم ترجمة هذه الصفحة بعد. اضغط على زر "ترجمة هذه الصفحة" أعلاه.
                    </div>
                  )}
                </div>

                {activePage.explanation && (
                  <div className="bg-emerald-50/70 dark:bg-emerald-950/30 rounded-2xl p-5 border border-emerald-200 dark:border-emerald-900 shadow-xs">
                    <div className="flex items-center justify-between pb-2 border-b border-emerald-200/50 dark:border-emerald-800 mb-3">
                      <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                        <Stethoscope className="w-4 h-4 text-emerald-600" />
                        <span>3. الشرح العلمي والسياق الإكلينيكي:</span>
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                      {activePage.explanation}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Original Side-by-side View */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="pb-2 border-b border-slate-100 dark:border-slate-800 mb-3 text-xs font-bold text-slate-500">
                الصفحة الأصلية (Original Layout)
              </div>
              <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed font-mono">
                {activePage.originalText}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="pb-2 border-b border-slate-100 dark:border-slate-800 mb-3 text-xs font-bold text-blue-600 dark:text-blue-400">
                الترجمة المقابلة (Translated Layout)
              </div>
              {activePage.isTranslated ? (
                <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed font-medium">
                  {activePage.translatedText}
                </p>
              ) : (
                <div className="py-8 text-center text-xs text-slate-400 italic">
                  اضغط على زر الترجمة لعرض النص المترجم في التخطيط المقابل
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Tool Bar */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
        <span className="text-xs text-slate-500">
          يمكنك تفكيك أي جملة من الصفحة إلى ترجمة كلمة بكلمة أو شرح المحاضرة كاملة
        </span>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigateTo('word_by_word', { initialText: activePage.originalText })}
            className="px-3 py-1.5 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 rounded-xl text-xs font-bold border border-purple-200 dark:border-purple-800 hover:bg-purple-100 transition-colors"
          >
            تفكيك كلمة بكلمة
          </button>
          <button
            onClick={() => onNavigateTo('lecture_explainer', { initialText: activePage.originalText })}
            className="px-3 py-1.5 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 rounded-xl text-xs font-bold border border-amber-200 dark:border-amber-800 hover:bg-amber-100 transition-colors"
          >
            شرح وتلخيص المحاضرة
          </button>
        </div>
      </div>

    </div>
  );
};
