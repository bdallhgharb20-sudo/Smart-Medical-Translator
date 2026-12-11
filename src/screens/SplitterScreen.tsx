import React, { useState, useRef, useEffect } from 'react';
import {
  Scissors,
  Layers,
  FileText,
  FolderPlus,
  Play,
  Download,
  UploadCloud,
  FolderOpen,
  CheckCircle2,
  AlertCircle,
  FileUp,
  FileCheck,
  RefreshCw,
  Archive,
  BookOpen,
  Sparkles,
  ChevronLeft,
  Info
} from 'lucide-react';
import { DocumentSplitPart } from '../types';
import { libraryStorage } from '../core/storage/LibraryStorage';
import { memoryManager } from '../core/device/MemoryManager';
import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import { jsPDF } from 'jspdf';

// Configure local offline PDF.js worker
if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
}

interface SplitterScreenProps {
  initialFileName?: string;
  initialFileType?: string;
  initialRawBuffer?: ArrayBuffer;
  initialRawContent?: string;
  onNavigateTo: (screenKey: string, payload?: any) => void;
}

interface PageData {
  pageNumber: number;
  text: string;
  wordCount: number;
}

export const SplitterScreen: React.FC<SplitterScreenProps> = ({
  initialFileName,
  initialFileType,
  initialRawBuffer,
  initialRawContent,
  onNavigateTo
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // File state
  const [docTitle, setDocTitle] = useState<string>(initialFileName || 'ملزمة طبية غير معنونة');
  const [loadedFileName, setLoadedFileName] = useState<string>(initialFileName || '');
  const [loadedFileType, setLoadedFileType] = useState<string>(initialFileType || '');
  const [pagesData, setPagesData] = useState<PageData[]>([]);
  const [totalWords, setTotalWords] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingProgress, setLoadingProgress] = useState<number>(0);
  const [loadingStatus, setLoadingStatus] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  // Split settings
  const [splitMethod, setSplitMethod] = useState<'pages' | 'headings' | 'words'>('pages');
  const [pagesPerPart, setPagesPerPart] = useState<number>(5);
  const [wordsPerPart, setWordsPerPart] = useState<number>(1000);
  const [customPageCount, setCustomPageCount] = useState<string>('');

  // Parts state
  const [parts, setParts] = useState<DocumentSplitPart[]>([]);
  const [savedToast, setSavedToast] = useState<boolean>(false);
  const [downloadZipLoading, setDownloadZipLoading] = useState<boolean>(false);

  // Process initial file payload from navigation if provided
  useEffect(() => {
    if (initialRawBuffer && initialRawBuffer.byteLength > 0) {
      processBuffer(initialRawBuffer, initialFileName || 'document.pdf', initialFileType || 'pdf');
    } else if (initialRawContent) {
      if (initialFileName) {
        setLoadedFileName(initialFileName);
        setDocTitle(initialFileName.replace(/\.[^/.]+$/, ''));
      }
      processPlainText(initialRawContent, initialFileName || 'medical_lecture.txt');
    }
  }, [initialRawBuffer, initialRawContent, initialFileName, initialFileType]);

  // Recalculate parts whenever pagesData or split settings change
  useEffect(() => {
    if (pagesData.length > 0) {
      recomputeParts(pagesData, splitMethod, pagesPerPart, wordsPerPart);
    }
  }, [pagesData, splitMethod, pagesPerPart, wordsPerPart, docTitle]);

  // Handle file input change
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMessage('');
    setIsLoading(true);
    setLoadingProgress(10);
    setLoadingStatus(`جاري قراءة واستيراد الملف: ${file.name}...`);

    try {
      const fileName = file.name;
      const isPdf = fileName.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
      const isDocx = fileName.toLowerCase().endsWith('.docx') || fileName.toLowerCase().endsWith('.doc');

      setLoadedFileName(fileName);
      setDocTitle(fileName.replace(/\.[^/.]+$/, ''));
      setLoadedFileType(isPdf ? 'pdf' : isDocx ? 'docx' : 'text');

      if (isPdf) {
        setLoadingStatus('جاري استخراج صفحات وتنسيق ملف PDF...');
        const buffer = await file.arrayBuffer();
        await parsePdfBuffer(buffer, fileName);
      } else if (isDocx) {
        setLoadingStatus('جاري استخراج نصوص وفقرات مستند Word...');
        const buffer = await file.arrayBuffer();
        await parseDocxBuffer(buffer, fileName);
      } else {
        setLoadingStatus('جاري قراءة ملف النصوص...');
        const text = await file.text();
        processPlainText(text, fileName);
      }
    } catch (err: any) {
      console.error('File parsing error:', err);
      setErrorMessage(err.message || 'فشل استيراد وتحليل الملف. يرجى التأكد من أن الملف سليم.');
    } finally {
      setIsLoading(false);
      setLoadingProgress(100);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const processBuffer = async (buffer: ArrayBuffer, fileName: string, fileType: string) => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      setLoadedFileName(fileName);
      setDocTitle(fileName.replace(/\.[^/.]+$/, ''));
      setLoadedFileType(fileType);

      if (fileType === 'pdf') {
        await parsePdfBuffer(buffer, fileName);
      } else if (fileType === 'docx') {
        await parseDocxBuffer(buffer, fileName);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'فشل تحليل المستند.');
    } finally {
      setIsLoading(false);
    }
  };

  // Parse PDF with pdfjs-dist and guaranteed page/doc cleanup
  const parsePdfBuffer = async (buffer: ArrayBuffer, name: string) => {
    setLoadingStatus('جاري فحص وتفكيك صفحات PDF...');
    const loadingTask = pdfjsLib.getDocument({ data: buffer });
    const pdfDoc = await loadingTask.promise;
    try {
      const numPages = pdfDoc.numPages;
      const extractedPages: PageData[] = [];
      let runningWords = 0;

      for (let pNum = 1; pNum <= numPages; pNum++) {
        setLoadingProgress(Math.round((pNum / numPages) * 85) + 10);
        setLoadingStatus(`استخراج نصوص الصفحة ${pNum} من أصل ${numPages}...`);

        const page = await pdfDoc.getPage(pNum);
        try {
          const content = await page.getTextContent();
          const strings = content.items.map((item: any) => item.str || '');
          const pageText = strings.join(' ').replace(/\s+/g, ' ').trim();
          const wordsCount = pageText ? pageText.split(/\s+/).length : 0;
          runningWords += wordsCount;

          extractedPages.push({
            pageNumber: pNum,
            text: pageText || `[صفحة ${pNum} - تحتوي رسومات ومخططات]`,
            wordCount: wordsCount
          });
        } finally {
          memoryManager.cleanupPdfPage(page);
        }
      }

      setPagesData(extractedPages);
      setTotalWords(runningWords);
    } finally {
      memoryManager.cleanupPdfDoc(pdfDoc);
    }
  };

  // Parse DOCX with mammoth
  const parseDocxBuffer = async (buffer: ArrayBuffer, name: string) => {
    setLoadingStatus('استخراج محتوى Word...');
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    const fullText = (result.value || '').trim();
    processPlainText(fullText, name);
  };

  // Process plain text or Word raw text into simulated pages (~350 words per page)
  const processPlainText = (fullText: string, name: string) => {
    const words = fullText.split(/\s+/).filter(Boolean);
    const wordsPerPage = 350;
    const estimatedPages = Math.max(1, Math.ceil(words.length / wordsPerPage));
    const extractedPages: PageData[] = [];

    for (let i = 0; i < estimatedPages; i++) {
      const start = i * wordsPerPage;
      const end = Math.min(words.length, (i + 1) * wordsPerPage);
      const pageWords = words.slice(start, end);
      extractedPages.push({
        pageNumber: i + 1,
        text: pageWords.join(' '),
        wordCount: pageWords.length
      });
    }

    setPagesData(extractedPages);
    setTotalWords(words.length);
  };

  // Recompute split parts dynamically
  const recomputeParts = (
    pages: PageData[],
    method: 'pages' | 'headings' | 'words',
    pgCount: number,
    wdCount: number
  ) => {
    const newParts: DocumentSplitPart[] = [];

    if (method === 'pages') {
      const step = Math.max(1, pgCount);
      let partIdx = 1;

      for (let i = 0; i < pages.length; i += step) {
        const slice = pages.slice(i, i + step);
        const startPg = slice[0].pageNumber;
        const endPg = slice[slice.length - 1].pageNumber;
        const combinedText = slice.map(s => `--- [صفحة ${s.pageNumber}] ---\n${s.text}`).join('\n\n');
        const partWordCount = slice.reduce((sum, s) => sum + s.wordCount, 0);

        newParts.push({
          id: `part-${partIdx}`,
          title: `الجزء ${partIdx}: الصفحات (${startPg} - ${endPg})`,
          pageRange: `الصفحات ${startPg} - ${endPg} (${slice.length} ص)`,
          wordCount: partWordCount,
          status: 'pending',
          contentPreview: combinedText.substring(0, 160) + '...',
          content: combinedText,
          pages: slice.map(s => s.pageNumber)
        });
        partIdx++;
      }
    } else if (method === 'headings') {
      // Split by chapter/heading keywords
      const headingRegex = /^(?:Chapter|Lecture|Unit|Section|Part|المحاضرة|الفصل|الوحدة|المبحث|الموضوع|الدرس)\s*[\dIVXLCDMivxlcdm\.:\-]/im;
      let currentPartPages: PageData[] = [];
      let currentTitle = `الجزء 1: مقدمة الملزمة`;
      let partIdx = 1;

      pages.forEach((pg) => {
        const lines = pg.text.split('\n');
        const matchedHeading = lines.find(l => headingRegex.test(l.trim()));

        if (matchedHeading && currentPartPages.length > 0) {
          const startPg = currentPartPages[0].pageNumber;
          const endPg = currentPartPages[currentPartPages.length - 1].pageNumber;
          const combined = currentPartPages.map(s => `--- [صفحة ${s.pageNumber}] ---\n${s.text}`).join('\n\n');
          newParts.push({
            id: `part-${partIdx}`,
            title: currentTitle,
            pageRange: `الصفحات ${startPg} - ${endPg}`,
            wordCount: currentPartPages.reduce((s, p) => s + p.wordCount, 0),
            status: 'pending',
            contentPreview: combined.substring(0, 160) + '...',
            content: combined,
            pages: currentPartPages.map(s => s.pageNumber)
          });
          partIdx++;
          currentPartPages = [];
          currentTitle = `الجزء ${partIdx}: ${matchedHeading.trim().substring(0, 45)}`;
        }
        currentPartPages.push(pg);
      });

      if (currentPartPages.length > 0) {
        const startPg = currentPartPages[0].pageNumber;
        const endPg = currentPartPages[currentPartPages.length - 1].pageNumber;
        const combined = currentPartPages.map(s => `--- [صفحة ${s.pageNumber}] ---\n${s.text}`).join('\n\n');
        newParts.push({
          id: `part-${partIdx}`,
          title: currentTitle,
          pageRange: `الصفحات ${startPg} - ${endPg}`,
          wordCount: currentPartPages.reduce((s, p) => s + p.wordCount, 0),
          status: 'pending',
          contentPreview: combined.substring(0, 160) + '...',
          content: combined,
          pages: currentPartPages.map(s => s.pageNumber)
        });
      }
    } else {
      // Split by words limit
      const allText = pages.map(s => s.text).join(' ');
      const words = allText.split(/\s+/).filter(Boolean);
      const limit = Math.max(300, wdCount);
      let partIdx = 1;

      for (let i = 0; i < words.length; i += limit) {
        const chunk = words.slice(i, i + limit);
        const chunkText = chunk.join(' ');
        newParts.push({
          id: `part-${partIdx}`,
          title: `الجزء ${partIdx}: (${chunk.length} كلمة)`,
          pageRange: `المقطع ${partIdx}`,
          wordCount: chunk.length,
          status: 'pending',
          contentPreview: chunkText.substring(0, 160) + '...',
          content: chunkText
        });
        partIdx++;
      }
    }

    setParts(newParts);
  };

  // Save all split parts to Library
  const handleSaveToLibrary = () => {
    parts.forEach(p => {
      libraryStorage.addItem({
        title: `${docTitle} - ${p.title}`,
        type: 'lecture',
        sourceLang: 'en',
        status: 'new',
        progressPercent: 0,
        category: 'ملزمة مقسمة',
        originalContent: p.content || p.contentPreview,
        isFavorite: false
      });
    });
    setSavedToast(true);
    setTimeout(() => {
      setSavedToast(false);
      onNavigateTo('library');
    }, 1200);
  };

  // Download individual part as Text file
  const handleDownloadPart = (part: DocumentSplitPart) => {
    const textContent = part.content || part.contentPreview;
    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${docTitle}_${part.title.replace(/[^a-zA-Z0-9\u0600-\u06FF_-]/g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Download all parts as ZIP archive
  const handleDownloadAllZip = async () => {
    if (parts.length === 0) return;
    setDownloadZipLoading(true);

    try {
      const zip = new JSZip();
      const folder = zip.folder(docTitle.replace(/[^a-zA-Z0-9\u0600-\u06FF_-]/g, '_')) || zip;

      parts.forEach((p, idx) => {
        const cleanTitle = p.title.replace(/[^a-zA-Z0-9\u0600-\u06FF_-]/g, '_');
        const fileContent = `=== ${docTitle} ===\n${p.title}\nنطاق الصفحات: ${p.pageRange}\nعدد الكلمات: ${p.wordCount}\n=====================================\n\n${p.content || p.contentPreview}`;
        folder.file(`${idx + 1}_${cleanTitle}.txt`, fileContent);
      });

      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${docTitle}_مقسم_بالكامل_${parts.length}_أجزاء.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('ZIP generation error:', err);
    } finally {
      setDownloadZipLoading(false);
    }
  };

  // Demo Fallback loader if user wants sample
  const handleLoadSample = () => {
    setLoadedFileName('Robbins_Pathology_Chapter3.pdf');
    setDocTitle('ملزمة علم الأمراض العام - Robbins Pathology');
    setLoadedFileType('pdf');

    const samplePages: PageData[] = [
      { pageNumber: 1, text: 'Cellular adaptations to stress: Hypertrophy is an increase in the size of cells resulting in an overall increase in the size of the organ. Hyperplasia is an increase in the number of cells.', wordCount: 380 },
      { pageNumber: 2, text: 'Atrophy is a reduction in the size of an organ or tissue resulting from a decrease in cell size and number. Causes of atrophy include decreased workload, loss of innervation, diminished blood supply, inadequate nutrition.', wordCount: 420 },
      { pageNumber: 3, text: 'Metaplasia is a reversible change in which one adult cell type is replaced by another adult cell type. The most common epithelial metaplasia is columnar to squamous, as occurs in the respiratory tract in response to chronic irritation.', wordCount: 395 },
      { pageNumber: 4, text: 'Mechanisms of cell injury: ATP depletion, mitochondrial damage, influx of calcium and loss of calcium homeostasis, accumulation of oxygen-derived free radicals (oxidative stress), and defects in membrane permeability.', wordCount: 450 },
      { pageNumber: 5, text: 'Reversible injury vs necrosis: Cellular swelling and fatty change are the two principal hallmarks of reversible cell injury. Necrosis is characterized by denaturation of cellular proteins and enzymatic digestion of the lethally injured cell.', wordCount: 410 },
      { pageNumber: 6, text: 'Patterns of tissue necrosis: Coagulative necrosis is characteristic of infarcts in all solid organs except the brain. Liquefactive necrosis is seen in focal bacterial or fungal infections and hypoxic death of cells within the central nervous system.', wordCount: 430 },
      { pageNumber: 7, text: 'Gangrenous necrosis is not a distinct pattern of cell death, but the term is commonly used in clinical practice. Caseous necrosis is encountered most often in foci of tuberculous infection.', wordCount: 390 },
      { pageNumber: 8, text: 'Fat necrosis refers to focal areas of fat destruction, typically resulting from release of activated pancreatic lipases into the substance of the pancreas and the peritoneal cavity.', wordCount: 370 },
      { pageNumber: 9, text: 'Fibrinoid necrosis is a special form of necrosis usually seen in immune reactions involving blood vessels. Complexes of antigens and antibodies are deposited in the walls of arteries.', wordCount: 385 },
      { pageNumber: 10, text: 'Apoptosis: A pathway of cell death in which cells activate enzymes that degrade the cells own nuclear DNA and nuclear and cytoplasmic proteins. Apoptotic cells break up into fragments, called apoptotic bodies.', wordCount: 415 },
      { pageNumber: 11, text: 'Acute inflammation: A rapid host response that serves to deliver leukocytes and plasma proteins to sites of infection or tissue breakdown. Key components: vascular changes and cellular events.', wordCount: 440 },
      { pageNumber: 12, text: 'Vascular changes in acute inflammation: Vasodilation is induced by the action of several mediators, notably histamine. Increased permeability of the microvasculature allows protein-rich exudate to leave circulation.', wordCount: 410 }
    ];

    setPagesData(samplePages);
    setTotalWords(samplePages.reduce((s, p) => s + p.wordCount, 0));
  };

  return (
    <div className="pb-24 pt-4 px-3 sm:px-6 max-w-4xl mx-auto animate-fadeIn">
      
      {/* Hidden File Input for Native Android / Device Storage Picker */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".pdf,.docx,.doc,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
        className="hidden"
      />

      {/* Header */}
      <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-100 dark:bg-cyan-950/70 text-cyan-800 dark:text-cyan-300 text-xs font-bold mb-2">
            <Scissors className="w-3.5 h-3.5" />
            <span>تجزئة وتقسيم الملازم الطبية (Document Splitter)</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
            قسّم الملزمة والمحاضرات الكبيرة
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xl">
            قسّم الكتب والملازم الطبية الضخمة من هاتفك إلى أجزاء ووحدات صغيرة ومريحة لحماية ذاكرة الهاتف وتسهيل المذاكرة والترجمة جزءاً بجزء.
          </p>
        </div>

        {/* Primary Phone File Picker Button */}
        <button
          onClick={() => fileInputRef.current?.click()}
          className="px-5 py-3 bg-gradient-to-r from-cyan-600 via-teal-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white font-extrabold text-sm rounded-2xl shadow-lg shadow-cyan-600/25 flex items-center justify-center gap-2 transition-all transform hover:scale-102 shrink-0"
        >
          <FolderOpen className="w-5 h-5" />
          <span>فتح ملفات الهاتف لاختيار ملزمة</span>
        </button>
      </div>

      {/* Notifications */}
      {savedToast && (
        <div className="mb-4 p-4 bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-800 rounded-2xl text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-2.5 animate-fadeIn shadow-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>تم حفظ كافة الأجزاء المقسمة في مكتبتك بنجاح! جاري الانتقال للمكتبة...</span>
        </div>
      )}

      {errorMessage && (
        <div className="mb-4 p-4 bg-rose-50 dark:bg-rose-950/80 border border-rose-300 dark:border-rose-800 rounded-2xl text-xs font-bold text-rose-900 dark:text-rose-200 flex items-center gap-2.5 animate-fadeIn">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Loading Progress Bar */}
      {isLoading && (
        <div className="mb-5 p-4 rounded-2xl bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-200 dark:border-cyan-800 animate-fadeIn">
          <div className="flex items-center justify-between text-xs font-bold text-cyan-900 dark:text-cyan-200 mb-2">
            <span className="flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-cyan-600 animate-spin" />
              <span>{loadingStatus}</span>
            </span>
            <span>{loadingProgress}%</span>
          </div>
          <div className="w-full bg-cyan-200 dark:bg-cyan-900 h-2 rounded-full overflow-hidden">
            <div
              className="bg-cyan-600 h-full transition-all duration-300 rounded-full"
              style={{ width: `${loadingProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Upload & Import Hero Card */}
      {pagesData.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border-2 border-dashed border-cyan-300 dark:border-cyan-800 text-center mb-6 shadow-sm">
          <div className="w-16 h-16 rounded-3xl bg-cyan-50 dark:bg-cyan-950/70 text-cyan-600 dark:text-cyan-400 flex items-center justify-center mx-auto mb-4 shadow-inner">
            <UploadCloud className="w-8 h-8" />
          </div>
          <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mb-2">
            اختر ملزمة من هاتفك لبدء التجزئة
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-5 leading-relaxed">
            يدعم ملفات <strong>PDF الطبية</strong>، مستندات <strong>Word (docx)</strong>، والملفات النصية. سيتم تفكيك الصفحات وتوزيعها حسب اختيارك.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-6 py-3.5 bg-cyan-600 hover:bg-cyan-700 text-white font-extrabold text-xs sm:text-sm rounded-2xl shadow-md shadow-cyan-600/20 flex items-center gap-2 transition-all transform hover:scale-105"
            >
              <FolderOpen className="w-4 h-4" />
              <span>استيراد ملف من ذاكرة الهاتف</span>
            </button>

            <button
              onClick={handleLoadSample}
              className="px-5 py-3.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-2xl transition-colors"
            >
              تجربة نموذج ملزمة جاهزة (12 صفحة)
            </button>
          </div>
        </div>
      ) : (
        /* Loaded File Information Card */
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 mb-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-cyan-100 dark:bg-cyan-950/70 text-cyan-600 dark:text-cyan-400 shrink-0">
              <FileCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm text-slate-900 dark:text-white block truncate max-w-xs sm:max-w-md">
                  {loadedFileName || docTitle}
                </span>
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-md bg-cyan-100 dark:bg-cyan-950 text-cyan-700 dark:text-cyan-300 font-bold">
                  {loadedFileType || 'PDF'}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1">
                <span>إجمالي الصفحات: <strong className="text-cyan-600 dark:text-cyan-400 font-mono">{pagesData.length}</strong></span>
                <span>•</span>
                <span>الكلمات: <strong className="font-mono">{totalWords.toLocaleString()}</strong></span>
                <span>•</span>
                <span>الأجزاء الناتجة: <strong className="text-emerald-600 dark:text-emerald-400 font-mono">{parts.length}</strong></span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors"
            >
              <FolderOpen className="w-4 h-4 text-cyan-600" />
              <span>استيراد ملف آخر</span>
            </button>
          </div>
        </div>
      )}

      {/* Splitting Controls and Settings */}
      {pagesData.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 mb-6 shadow-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                عنوان الملزمة:
              </label>
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="أدخل عنواناً للملزمة..."
                className="w-full text-xs font-bold px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 outline-none focus:border-cyan-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                طريقة التجزئة المطلوبة:
              </label>
              <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs">
                {[
                  { id: 'pages' as const, label: 'عدد الصفحات' },
                  { id: 'headings' as const, label: 'الفصول والعناوين' },
                  { id: 'words' as const, label: 'عدد الكلمات' }
                ].map(m => (
                  <button
                    key={m.id}
                    onClick={() => setSplitMethod(m.id)}
                    className={`flex-1 py-1.5 rounded-lg font-bold transition-all text-xs ${
                      splitMethod === m.id
                        ? 'bg-cyan-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Configuration sub-panel depending on split method */}
          {splitMethod === 'pages' && (
            <div className="p-3.5 bg-cyan-50/60 dark:bg-cyan-950/30 rounded-xl border border-cyan-200 dark:border-cyan-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <span className="font-bold text-cyan-950 dark:text-cyan-200">
                اختر عدد الصفحات لكل جزء مقسم:
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {[2, 3, 5, 10, 15].map(cnt => (
                  <button
                    key={cnt}
                    onClick={() => {
                      setPagesPerPart(cnt);
                      setCustomPageCount('');
                    }}
                    className={`px-3 py-1.5 rounded-lg font-bold transition-all text-xs ${
                      pagesPerPart === cnt && !customPageCount
                        ? 'bg-cyan-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {cnt} صفحات
                  </button>
                ))}
                
                {/* Custom page input */}
                <div className="flex items-center gap-1 bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] text-slate-400">مخصص:</span>
                  <input
                    type="number"
                    min="1"
                    max={pagesData.length || 50}
                    value={customPageCount}
                    placeholder="عدد"
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setCustomPageCount(e.target.value);
                      if (val > 0) setPagesPerPart(val);
                    }}
                    className="w-12 text-xs font-bold text-center bg-transparent outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {splitMethod === 'words' && (
            <div className="p-3.5 bg-cyan-50/60 dark:bg-cyan-950/30 rounded-xl border border-cyan-200 dark:border-cyan-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <span className="font-bold text-cyan-950 dark:text-cyan-200">
                الحد الأقصى للكلمات في كل جزء:
              </span>
              <div className="flex items-center gap-2">
                {[500, 1000, 1500, 2500].map(cnt => (
                  <button
                    key={cnt}
                    onClick={() => setWordsPerPart(cnt)}
                    className={`px-3 py-1.5 rounded-lg font-bold transition-all text-xs ${
                      wordsPerPart === cnt
                        ? 'bg-cyan-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {cnt} كلمة
                  </button>
                ))}
              </div>
            </div>
          )}

          {splitMethod === 'headings' && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <Info className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                يقوم التطبيق بالتعرف الذكي على بداية الفصول والمحاضرات (مثل Chapter 1, Lecture, Unit) وفصل كل موضوع في جزء مستقل تلقائياً.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Generated Parts Preview & Actions */}
      {parts.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4 gap-3">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-cyan-600" />
              <span>الأجزاء الناتجة ({parts.length} أجزاء جاهزة للدراسة والترجمة):</span>
            </h3>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleSaveToLibrary}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition-colors"
                title="حفظ جميع الأجزاء في مكتبتي"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>حفظ الكل في مكتبتي</span>
              </button>

              <button
                onClick={handleDownloadAllZip}
                disabled={downloadZipLoading}
                className="px-3.5 py-1.5 bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition-colors"
                title="تنزيل كافة الأجزاء في أرشيف مضغوط ZIP"
              >
                <Archive className={`w-3.5 h-3.5 ${downloadZipLoading ? 'animate-spin' : ''}`} />
                <span>تنزيل الكل (ZIP)</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {parts.map((p, idx) => (
              <div
                key={p.id}
                className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:border-cyan-400 transition-colors"
              >
                <div className="flex-1">
                  <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-1">
                    <span className="w-6 h-6 rounded-full bg-cyan-100 dark:bg-cyan-950 text-cyan-700 dark:text-cyan-300 text-xs font-black flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="text-xs sm:text-sm font-bold">{p.title}</span>
                  </div>

                  <div className="flex items-center gap-2.5 text-[11px] text-slate-400 mt-1">
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-700 font-mono font-bold text-slate-600 dark:text-slate-300">
                      {p.pageRange}
                    </span>
                    <span>•</span>
                    <span className="font-mono">{p.wordCount.toLocaleString()} كلمة</span>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 font-sans line-clamp-2 bg-white/60 dark:bg-slate-900/40 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                    {p.contentPreview}
                  </p>
                </div>

                {/* Part Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200 dark:border-slate-700">
                  <button
                    onClick={() => onNavigateTo('document_translate', {
                      fileName: `${docTitle} - ${p.title}`,
                      fileType: 'text',
                      rawContent: p.content || p.contentPreview,
                      initialRawContent: p.content || p.contentPreview
                    })}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5"
                    title="ترجمة هذا الجزء بكلمة بكلمة ومصطلحات حتي"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>ترجمة الجزء</span>
                  </button>

                  <button
                    onClick={() => onNavigateTo('lecture_explainer', {
                      initialText: p.content || p.contentPreview
                    })}
                    className="px-2.5 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-bold transition-colors border border-indigo-200 dark:border-indigo-800"
                    title="شرح ومذاكرة هذا الجزء"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>شرح</span>
                  </button>

                  <button
                    onClick={() => onNavigateTo('summarizer', {
                      initialText: p.content || p.contentPreview
                    })}
                    className="px-2.5 py-1.5 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 text-teal-700 dark:text-teal-300 rounded-xl text-xs font-bold transition-colors border border-teal-200 dark:border-teal-800"
                    title="تلخيص هذا الجزء"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>تلخيص</span>
                  </button>

                  <button
                    onClick={() => handleDownloadPart(p)}
                    className="p-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl transition-colors"
                    title="تحميل هذا الجزء كملف نصي مستقل"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  );
};
