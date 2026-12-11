/**
 * DocumentOCRProcessor - معالج استخراج النصوص وتحديد مواقعها للمستندات الكبيرة
 * 
 * وحدة مستقلة مسؤولة عن:
 * 1. استخراج النصوص الأصلية مع إحداثياتها المكانية الدقيقة (Bounding Boxes) من PDF والصور وWord.
 * 2. المعالجة التدريجية صفحة بصفحة (Streaming Page-by-Page) لمنع انهيار الذاكرة.
 * 3. التبديل الذكي: استخراج رقمي مباشر للنصوص الرقمية، مع OCR محلي للصفحات الممسوحة ضوئياً.
 * 4. إدارة المهام بمعرّفات فريدة وعزل نتائج الملفات السابقة.
 */

import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';
import { realOCRService, OCRWordResult } from './RealOCRService';
import { medicalTranslationEngine, WordTranslationToken, SentenceTranslationResult } from '../translation/MedicalTranslationEngine';
import { translationLayoutEngine, PlacedCallout } from '../layout/TranslationLayoutEngine';
import { memoryManager } from '../device/MemoryManager';
import { AppConnectivityMode } from '../../types';

// تهيئة مسار عامل تشغيل PDF المحلي
if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
}

export interface ExtractedPageItem {
  pageNumber: number;
  originalText: string;
  translatedText: string;
  isScannedImage: boolean;
  sentences: SentenceTranslationResult[];
  wordTokens: WordTranslationToken[];
  placedCallouts: PlacedCallout[];
  status: 'pending' | 'processing' | 'completed' | 'error';
  errorMessage?: string;
  timestamp: number;
}

export interface DocumentProcessingProgress {
  currentPage: number;
  totalPages: number;
  progressPercent: number;
  statusText: string;
  jobId: string;
}

export class DocumentOCRProcessor {
  private static instance: DocumentOCRProcessor;
  private activeJobId: string = '';

  private constructor() {}

  public static getInstance(): DocumentOCRProcessor {
    if (!DocumentOCRProcessor.instance) {
      DocumentOCRProcessor.instance = new DocumentOCRProcessor();
    }
    return DocumentOCRProcessor.instance;
  }

  /**
   * إنشاء معرّف وظيفة جديد وتصفير أي حالة معالجة سابقة لمنع التكرار
   */
  public startNewJob(customId?: string): string {
    const newId = customId || `doc_job_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
    this.activeJobId = newId;
    return newId;
  }

  public getActiveJobId(): string {
    return this.activeJobId;
  }

  public isJobCurrent(jobId: string): boolean {
    return this.activeJobId === jobId;
  }

  /**
   * معالجة مستند PDF تدريجياً صفحة بصفحة دون تحميل الملف كاملاً في الذاكرة
   */
  public async *processPDFStream(
    buffer: ArrayBuffer,
    jobId: string,
    options: {
      onProgress?: (progress: DocumentProcessingProgress) => void;
      maxPagesLimit?: number;
      connectivity?: AppConnectivityMode;
    } = {}
  ): AsyncGenerator<ExtractedPageItem, void, unknown> {
    this.activeJobId = jobId;

    const loadingTask = pdfjsLib.getDocument({ data: buffer });
    const pdfDoc = await loadingTask.promise;
    const totalPages = options.maxPagesLimit 
      ? Math.min(pdfDoc.numPages, options.maxPagesLimit)
      : pdfDoc.numPages;

    try {
      for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
        // التحقق من أن المهمة لم يتم استبدالها بملف جديد
        if (!this.isJobCurrent(jobId)) {
          console.log(`[DocumentOCRProcessor] Discarding job ${jobId} superseded by ${this.activeJobId}`);
          return;
        }

        options.onProgress?.({
          currentPage: pageNum,
          totalPages,
          progressPercent: Math.round(((pageNum - 1) / totalPages) * 100),
          statusText: `جاري قراءة وتحليل الصفحة ${pageNum} من ${totalPages}...`,
          jobId
        });

        let pageItem: ExtractedPageItem;
        try {
          pageItem = await this.processSinglePDFPage(pdfDoc, pageNum, jobId, options.connectivity || 'offline');
        } catch (pageErr: any) {
          pageItem = {
            pageNumber: pageNum,
            originalText: `[خطأ في معالجة الصفحة ${pageNum}]`,
            translatedText: '',
            isScannedImage: false,
            sentences: [],
            wordTokens: [],
            placedCallouts: [],
            status: 'error',
            errorMessage: pageErr.message || 'فشلت معالجة الصفحة',
            timestamp: Date.now()
          };
        }

        yield pageItem;
      }
    } finally {
      memoryManager.cleanupPdfDoc(pdfDoc);
    }

    options.onProgress?.({
      currentPage: totalPages,
      totalPages,
      progressPercent: 100,
      statusText: `اكتملت معالجة جميع صفحات المستند بنجاح (${totalPages} صفحة)!`,
      jobId
    });
  }

  /**
   * معالجة صفحة PDF واحدة واستخراج نصوصها وإحداثياتها
   */
  public async processSinglePDFPage(
    pdfDoc: any,
    pageNum: number,
    jobId: string,
    connectivity: AppConnectivityMode = 'offline'
  ): Promise<ExtractedPageItem> {
    const page = await pdfDoc.getPage(pageNum);
    try {
      const viewport = page.getViewport({ scale: 1.5 });
      const textContent = await page.getTextContent();

      const wordCoordinates: Array<{ word: string; x: number; y: number; width: number; height: number }> = [];
      let extractedText = '';

      // 1. استخراج النص الرقمي الأصلي المباشر إن وُجد
      if (textContent.items && textContent.items.length > 0) {
        for (const item of textContent.items) {
          const str = (item.str || '').trim();
          if (!str) continue;

          extractedText += str + ' ';

          // حساب الإحداثيات بالنسبة المئوية للصفحة
          const tx = item.transform[4];
          const ty = item.transform[5];
          const itemWidth = item.width || (str.length * 8);
          const itemHeight = item.height || 12;

          const normX = Math.max(0, Math.min(100, (tx / viewport.width) * 100));
          const normY = Math.max(0, Math.min(100, ((viewport.height - ty - itemHeight) / viewport.height) * 100));
          const normW = Math.max(1, (itemWidth / viewport.width) * 100);
          const normH = Math.max(1, (itemHeight / viewport.height) * 100);

          // تقسيم النص إلى كلمات
          const words = str.split(/\s+/);
          const wordW = normW / Math.max(1, words.length);
          words.forEach((w: string, wIdx: number) => {
            if (w.trim()) {
              wordCoordinates.push({
                word: w.trim(),
                x: normX + wIdx * wordW,
                y: normY,
                width: wordW,
                height: normH
              });
            }
          });
        }
      }

      let isScanned = false;
      extractedText = extractedText.trim();

      // 2. إذا كانت الصفحة ممسوحة ضوئياً أو خالية من النصوص الرقمية، نشغل محرك OCR البصري
      if (extractedText.length < 20) {
        isScanned = true;
        let canvas: HTMLCanvasElement | null = null;
        try {
          canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            await page.render({ canvasContext: ctx, viewport, canvas }).promise;
            const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
            const ocrRes = await realOCRService.recognizeImage(dataUrl, 'words');

            extractedText = ocrRes.rawText || '';
            ocrRes.words.forEach(w => {
              wordCoordinates.push({
                word: w.text,
                x: w.x,
                y: w.y,
                width: w.width,
                height: w.height
              });
            });
          }
        } catch (ocrErr) {
          console.warn(`[DocumentOCRProcessor] Scanned page OCR failed for page ${pageNum}:`, ocrErr);
        } finally {
          if (canvas) {
            memoryManager.releaseCanvas(canvas);
          }
        }
      }

      if (!extractedText) {
        extractedText = `[صفحة ${pageNum}: رسم توضيحي أو مخطط طبي بدون نص]`;
      }

    // 3. الترجمة الطبية المتكاملة كلمة بكلمة وجملة بجملة
    const translationOutput = await medicalTranslationEngine.translateText(extractedText, {
      connectivity,
      mode: 'medical',
      jobId,
      skipOnlineSentenceRefinement: true,
      wordCoordinates
    });

    // 4. تطبيق محرك التنسيق لمنع تداخل الكلمات العربية (TranslationLayoutEngine)
    const layoutInput = translationOutput.allWords
      .filter(w => w.box && w.arabic && w.arabic !== w.english)
      .map(w => ({
        id: `pg-${pageNum}-w-${w.index}`,
        text: w.english,
        arabicText: w.arabic,
        box: w.box!,
        domain: w.domain,
        explanation: w.definition
      }));

    const placedCallouts = translationLayoutEngine.computeCollisionFreeLayout(layoutInput, {
      preferredPlacement: 'auto',
      collisionPadding: 1.0
    });

      return {
        pageNumber: pageNum,
        originalText: extractedText,
        translatedText: translationOutput.fullArabicText,
        isScannedImage: isScanned,
        sentences: translationOutput.sentences,
        wordTokens: translationOutput.allWords,
        placedCallouts,
        status: 'completed',
        timestamp: Date.now()
      };
    } finally {
      memoryManager.cleanupPdfPage(page);
    }
  }

  /**
   * معالجة مستندات Word (DOCX)
   */
  public async processWordDocument(
    buffer: ArrayBuffer,
    jobId: string,
    connectivity: AppConnectivityMode = 'offline'
  ): Promise<ExtractedPageItem[]> {
    this.activeJobId = jobId;
    const res = await mammoth.extractRawText({ arrayBuffer: buffer });
    const rawText = res.value || '';

    const paragraphs = rawText
      .split(/\n\s*\n/)
      .map(p => p.trim())
      .filter(p => p.length > 5);

    const slices = paragraphs.length > 0 ? paragraphs : [rawText || 'مستند Word فارغ'];
    const pages: ExtractedPageItem[] = [];

    for (let i = 0; i < slices.length; i++) {
      if (!this.isJobCurrent(jobId)) return [];

      const pText = slices[i];
      const translation = await medicalTranslationEngine.translateText(pText, {
        connectivity,
        mode: 'medical',
        jobId,
        skipOnlineSentenceRefinement: true
      });

      pages.push({
        pageNumber: i + 1,
        originalText: pText,
        translatedText: translation.fullArabicText,
        isScannedImage: false,
        sentences: translation.sentences,
        wordTokens: translation.allWords,
        placedCallouts: [],
        status: 'completed',
        timestamp: Date.now()
      });
    }

    return pages;
  }

  /**
   * معالجة صورة طبية أو ملزمة مصورة فردية مع كشف إحداثيات الكلمات بدقة
   */
  public async processImageDocument(
    imageSrc: string,
    jobId: string,
    connectivity: AppConnectivityMode = 'offline'
  ): Promise<ExtractedPageItem> {
    this.activeJobId = jobId;

    const ocrResult = await realOCRService.recognizeImage(imageSrc, 'words');
    const wordCoordinates = ocrResult.words.map(w => ({
      word: w.text,
      x: w.x,
      y: w.y,
      width: w.width,
      height: w.height
    }));

    const translation = await medicalTranslationEngine.translateText(ocrResult.rawText, {
      connectivity,
      mode: 'medical',
      jobId,
      skipOnlineSentenceRefinement: true,
      wordCoordinates
    });

    const layoutInput = translation.allWords
      .filter(w => w.box && w.arabic && w.arabic !== w.english)
      .map(w => ({
        id: `img-w-${w.index}`,
        text: w.english,
        arabicText: w.arabic,
        box: w.box!,
        domain: w.domain,
        explanation: w.definition
      }));

    const placedCallouts = translationLayoutEngine.computeCollisionFreeLayout(layoutInput, {
      preferredPlacement: 'auto',
      collisionPadding: 1.2
    });

    return {
      pageNumber: 1,
      originalText: ocrResult.rawText,
      translatedText: translation.fullArabicText,
      isScannedImage: true,
      sentences: translation.sentences,
      wordTokens: translation.allWords,
      placedCallouts,
      status: 'completed',
      timestamp: Date.now()
    };
  }
}

export const documentOCRProcessor = DocumentOCRProcessor.getInstance();
