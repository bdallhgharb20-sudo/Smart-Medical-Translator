/**
 * LocalOCRService - خدمة التعرف الضوئي على الحروف الطبية المحلية
 * 
 * تتيح معالجة الصور والمستندات والملفات الممسوحة ضوئياً (Scanned PDFs) أوفلاين
 * مع استخراج النصوص الإنجليزية والعربية (English & Arabic)
 * والتحقق من جودة النصوص وإبراز الكلمات غير الواضحة (Unclear Extractions) للمراجعة.
 */

import * as pdfjsLib from 'pdfjs-dist';
import { ImageAnnotationBox } from '../../types';
import { realOCRService, OCRProcessingResult } from './RealOCRService';
import { medicalDictionaryService } from '../dictionary/MedicalDictionaryService';
import { dictionaryService } from '../dictionary/DictionaryService';

// Ensure PDF.js worker is configured locally
if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
}

export interface SampleMedicalImage {
  id: string;
  title: string;
  category: string;
  description: string;
  svgDataUri: string;
}

export interface OCRValidationItem {
  id: string | number;
  text: string;
  confidence: number;
  isUnclear: boolean;
  flagReason?: string;
  suggestedCorrection?: string;
  box?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface OCRValidationReport {
  totalItems: number;
  unclearCount: number;
  validCount: number;
  clarityScore: number; // 0 - 100%
  needsReview: boolean;
  warnings: string[];
  flaggedItems: OCRValidationItem[];
}

export interface LocalOCRWord {
  id: number;
  text: string;
  confidence: number;
  x: number;
  y: number;
  width: number;
  height: number;
  needsReview?: boolean;
  flagReason?: string;
}

export interface LocalOCRLine {
  id: number;
  text: string;
  confidence: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LocalOCRPageResult {
  pageNumber: number;
  rawText: string;
  confidence: number;
  wordsCount: number;
  unclearCount: number;
  lines: LocalOCRLine[];
  words: LocalOCRWord[];
  annotations?: ImageAnnotationBox[];
}

export interface LocalOCRResult {
  rawText: string;
  language: 'eng' | 'ara' | 'eng+ara';
  words: LocalOCRWord[];
  lines: LocalOCRLine[];
  annotations?: ImageAnnotationBox[];
  pages?: LocalOCRPageResult[];
  totalPages?: number;
  avgConfidence: number;
  validationReport: OCRValidationReport;
  processingTimeMs: number;
  offlineEngine: string;
}

export interface LocalOCROptions {
  lang?: 'eng' | 'ara' | 'eng+ara';
  onProgress?: (progress: number, status: string) => void;
  unclearThreshold?: number; // default 50
  multiPass?: boolean;
  contrastBoost?: boolean;
  maxPdfPages?: number; // default all or up to 25
}

/**
 * Interface for LocalOCRService
 */
export interface LocalOCRService {
  processImage(
    imageSource: string | HTMLCanvasElement | HTMLImageElement | Blob | File,
    options?: LocalOCROptions
  ): Promise<LocalOCRResult>;

  processScannedPdf(
    pdfBuffer: ArrayBuffer | Uint8Array | Blob | File,
    options?: LocalOCROptions
  ): Promise<LocalOCRResult>;

  validateExtractedText(
    text: string,
    confidence?: number,
    words?: Array<{ text: string; confidence: number; x?: number; y?: number; width?: number; height?: number }>
  ): OCRValidationReport;

  getSampleDiagrams(): SampleMedicalImage[];
}

/**
 * Implementation of LocalOCRService
 */
export class LocalOCRServiceImpl implements LocalOCRService {
  private static instance: LocalOCRServiceImpl;
  private tesseractWorker: any = null;
  private activeLang: string = '';
  private isInitializing: boolean = false;

  public static getInstance(): LocalOCRServiceImpl {
    if (!LocalOCRServiceImpl.instance) {
      LocalOCRServiceImpl.instance = new LocalOCRServiceImpl();
    }
    return LocalOCRServiceImpl.instance;
  }

  /**
   * Initializes or reuses the offline Tesseract worker with English/Arabic assets
   */
  private async getWorker(lang: 'eng' | 'ara' | 'eng+ara' = 'eng') {
    if (this.tesseractWorker && this.activeLang === lang) {
      return this.tesseractWorker;
    }

    if (this.isInitializing) {
      while (this.isInitializing) {
        await new Promise(r => setTimeout(r, 80));
      }
      if (this.tesseractWorker && this.activeLang === lang) {
        return this.tesseractWorker;
      }
    }

    this.isInitializing = true;
    try {
      if (this.tesseractWorker) {
        try { await this.tesseractWorker.terminate(); } catch {}
        this.tesseractWorker = null;
      }

      const Tesseract = await import('tesseract.js');
      // Create worker pointing to local bundled tessdata
      const worker = await Tesseract.createWorker(lang, 1, {
        langPath: '/tessdata',
        workerPath: '/tesseract/worker.min.js',
        corePath: '/tesseract',
        gzip: false,
        cacheMethod: 'readOnly'
      });

      this.tesseractWorker = worker;
      this.activeLang = lang;
      this.isInitializing = false;
      return this.tesseractWorker;
    } catch (err) {
      this.isInitializing = false;
      console.warn('Local OCR worker initialization notice, using unified engine pipeline:', err);
      return null;
    }
  }

  /**
   * Processes a medical image and extracts English and Arabic text
   */
  public async processImage(
    imageSource: string | HTMLCanvasElement | HTMLImageElement | Blob | File,
    options: LocalOCROptions = {}
  ): Promise<LocalOCRResult> {
    const startTime = Date.now();
    const lang = options.lang || 'eng';
    const unclearThreshold = options.unclearThreshold || 50;

    options.onProgress?.(10, 'جاري تهيئة محرك OCR المحلي وفحص أبعاد الصورة...');

    // Convert source to DataURL or Canvas if needed
    let dataUrl = '';
    if (typeof imageSource === 'string') {
      dataUrl = imageSource;
    } else if (imageSource instanceof HTMLCanvasElement) {
      dataUrl = imageSource.toDataURL('image/png');
    } else if (imageSource instanceof HTMLImageElement) {
      dataUrl = imageSource.src;
    } else if (imageSource instanceof Blob) {
      dataUrl = await this.blobToDataUrl(imageSource);
    }

    options.onProgress?.(30, `تنفيذ التعرف الضوئي باللغة (${lang === 'ara' ? 'العربية' : lang === 'eng+ara' ? 'الإنجليزية والعربية' : 'الإنجليزية'})...`);

    // Run RealOCRService recognition pipeline with multi-pass filters
    const ocrResult: OCRProcessingResult = await realOCRService.recognizeImage(
      dataUrl,
      'words',
      (prog, status) => {
        const mappedProg = Math.round(30 + (prog * 0.55));
        options.onProgress?.(mappedProg, status);
      },
      {
        lang,
        forceMultiPass: options.multiPass,
        contrastBoost: options.contrastBoost
      }
    );

    options.onProgress?.(90, 'فحص الجودة والتحقق من وضوح الكلمات المستخرجة...');

    // Extract word tokens and lines
    const words: LocalOCRWord[] = ocrResult.words.map(w => ({
      id: w.id,
      text: w.text,
      confidence: w.confidence,
      x: w.x,
      y: w.y,
      width: w.width,
      height: w.height
    }));

    const lines: LocalOCRLine[] = ocrResult.lines.map(l => ({
      id: l.id,
      text: l.text,
      confidence: l.confidence,
      x: l.x,
      y: l.y,
      width: l.width,
      height: l.height
    }));

    // Perform clinical text validation and flag unclear extractions
    const validationReport = this.validateExtractedText(ocrResult.rawText, ocrResult.avgConfidence, words);

    // Attach validation flags to words
    words.forEach(w => {
      const flagged = validationReport.flaggedItems.find(f => f.text.toLowerCase().trim() === w.text.toLowerCase().trim());
      if (flagged) {
        w.needsReview = true;
        w.flagReason = flagged.flagReason;
      } else if (w.confidence < unclearThreshold) {
        w.needsReview = true;
        w.flagReason = 'ثقة استخراج منخفضة (< 50%)';
      }
    });

    options.onProgress?.(100, `تم استخراج ${words.length} كلمة بنجاح (درجة الوضوح: ${validationReport.clarityScore}%).`);

    return {
      rawText: ocrResult.rawText,
      language: lang,
      words,
      lines,
      annotations: ocrResult.annotations,
      avgConfidence: ocrResult.avgConfidence,
      validationReport,
      processingTimeMs: Date.now() - startTime,
      offlineEngine: 'SmartMed_Local_OCR_Engine_v2'
    };
  }

  /**
   * Processes a scanned PDF document page by page using local OCR
   */
  public async processScannedPdf(
    pdfBuffer: ArrayBuffer | Uint8Array | Blob | File,
    options: LocalOCROptions = {}
  ): Promise<LocalOCRResult> {
    const startTime = Date.now();
    const lang = options.lang || 'eng';
    const unclearThreshold = options.unclearThreshold || 50;

    options.onProgress?.(5, 'جاري فحص وتفكيك مستند PDF الممسوح ضوئياً...');

    let arrayBuffer: ArrayBuffer;
    if (pdfBuffer instanceof Blob) {
      arrayBuffer = await pdfBuffer.arrayBuffer();
    } else if (pdfBuffer instanceof Uint8Array) {
      const copy = new Uint8Array(pdfBuffer.byteLength);
      copy.set(pdfBuffer);
      arrayBuffer = copy.buffer;
    } else {
      arrayBuffer = pdfBuffer;
    }

    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdfDoc = await loadingTask.promise;
    const numPages = Math.min(pdfDoc.numPages, options.maxPdfPages || 30);

    const pageResults: LocalOCRPageResult[] = [];
    const allWords: LocalOCRWord[] = [];
    const allLines: LocalOCRLine[] = [];
    let fullTextAcc = '';
    let totalConfidenceSum = 0;

    for (let pNum = 1; pNum <= numPages; pNum++) {
      const pageProgStart = Math.round(10 + ((pNum - 1) / numPages) * 75);
      options.onProgress?.(pageProgStart, `معالجة الصفحة ${pNum} من أصل ${numPages}...`);

      const page = await pdfDoc.getPage(pNum);
      const viewport = page.getViewport({ scale: 2.0 }); // High-DPI rasterization for crisp OCR

      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

      await (page.render as any)({ canvasContext: ctx, viewport }).promise;

      // Run OCR on this rasterized scanned page
      const pageDataUrl = canvas.toDataURL('image/png');
      const pageOcr = await realOCRService.recognizeImage(
        pageDataUrl,
        'words',
        undefined,
        { lang, forceMultiPass: options.multiPass }
      );

      const pageWords: LocalOCRWord[] = pageOcr.words.map(w => ({
        id: allWords.length + w.id,
        text: w.text,
        confidence: w.confidence,
        x: w.x,
        y: w.y,
        width: w.width,
        height: w.height,
        needsReview: w.confidence < unclearThreshold
      }));

      const pageLines: LocalOCRLine[] = pageOcr.lines.map(l => ({
        id: allLines.length + l.id,
        text: l.text,
        confidence: l.confidence,
        x: l.x,
        y: l.y,
        width: l.width,
        height: l.height
      }));

      allWords.push(...pageWords);
      allLines.push(...pageLines);
      fullTextAcc += (fullTextAcc ? '\n\n' : '') + `--- [صفحة ${pNum}] ---\n` + pageOcr.rawText;
      totalConfidenceSum += pageOcr.avgConfidence;

      pageResults.push({
        pageNumber: pNum,
        rawText: pageOcr.rawText,
        confidence: pageOcr.avgConfidence,
        wordsCount: pageWords.length,
        unclearCount: pageWords.filter(w => w.needsReview).length,
        lines: pageLines,
        words: pageWords,
        annotations: pageOcr.annotations
      });
    }

    const overallAvgConf = numPages > 0 ? Math.round(totalConfidenceSum / numPages) : 0;
    const validationReport = this.validateExtractedText(fullTextAcc, overallAvgConf, allWords);

    options.onProgress?.(100, `اكتمل مسح PDF: تم استخراج ${allWords.length} كلمة عبر ${numPages} صفحة.`);

    return {
      rawText: fullTextAcc,
      language: lang,
      words: allWords,
      lines: allLines,
      annotations: pageResults.flatMap(p => p.annotations || []),
      pages: pageResults,
      totalPages: numPages,
      avgConfidence: overallAvgConf,
      validationReport,
      processingTimeMs: Date.now() - startTime,
      offlineEngine: 'SmartMed_Scanned_PDF_Engine_v2'
    };
  }

  /**
   * Text validation to flag unclear, broken, or low-confidence extractions for user review
   */
  public validateExtractedText(
    text: string,
    confidence = 80,
    words?: Array<{ text: string; confidence: number; x?: number; y?: number; width?: number; height?: number }>
  ): OCRValidationReport {
    const flaggedItems: OCRValidationItem[] = [];
    const warnings: string[] = [];

    const tokens: Array<{ text: string; confidence: number; x?: number; y?: number; width?: number; height?: number }> =
      words && words.length > 0
        ? words
        : text.split(/\s+/).filter(Boolean).map((t) => ({
            text: t,
            confidence,
            x: undefined,
            y: undefined,
            width: undefined,
            height: undefined
          }));

    let unclearCount = 0;

    tokens.forEach((token, idx) => {
      const clean = token.text.trim();
      if (!clean) return;

      let isUnclear = false;
      let flagReason = '';

      // 1. Low confidence threshold
      if (token.confidence < 50) {
        isUnclear = true;
        flagReason = 'درجة ثقة منخفضة (< 50%) - قد تكون الأحرف مشوشة';
      }

      // 2. High ratio of special non-alphanumeric characters (OCR Noise / Scanner Dust)
      const specialCharCount = (clean.match(/[^a-zA-Z0-9\u0600-\u06FF\s.,;:()\-]/g) || []).length;
      if (clean.length > 2 && (specialCharCount / clean.length) > 0.4) {
        isUnclear = true;
        flagReason = 'رموز وتشويش بصري غير مفهوم (OCR Noise Artifact)';
      }

      // 3. Isolated non-standard single consonants (often broken letters like 'x', 'c', 'v')
      if (clean.length === 1 && !/[0-9aAI\u0600-\u06FF]/.test(clean)) {
        isUnclear = true;
        flagReason = 'حرف مفرد ناتج عن تمزق أو تقطع بالكلمة';
      }

      // 4. Repeated identical characters (e.g., 'lll', '|||', '---')
      if (clean.length >= 3 && /^([a-zA-Z|_\-])\1+$/.test(clean)) {
        isUnclear = true;
        flagReason = 'رمز متكرر غير لغوي ناتج عن خط أو حافة جدول';
      }

      // 5. Medical dictionary verification: If confidence is moderate (50-65) but term is absent
      if (!isUnclear && token.confidence < 65 && clean.length >= 4) {
        const inHitti = medicalDictionaryService.lookup(clean).found;
        const inGeneral = Boolean(dictionaryService.searchTerm(clean));
        if (!inHitti && !inGeneral && !/^[0-9]+(\.[0-9]+)?$/.test(clean)) {
          isUnclear = true;
          flagReason = 'مصطلح غير مؤكد في القاموس الطبي يحتاج مراجعة الطبيب';
        }
      }

      if (isUnclear) {
        unclearCount++;
        flaggedItems.push({
          id: `val-item-${idx}`,
          text: clean,
          confidence: token.confidence,
          isUnclear: true,
          flagReason,
          box: token.x !== undefined ? { x: token.x, y: token.y || 0, width: token.width || 0, height: token.height || 0 } : undefined
        });
      }
    });

    const totalItems = tokens.length;
    const validCount = Math.max(0, totalItems - unclearCount);
    const clarityScore = totalItems > 0 ? Math.round((validCount / totalItems) * 100) : 100;
    const needsReview = unclearCount > 0 || clarityScore < 85;

    if (clarityScore < 70) {
      warnings.push('تحتوي الصورة على نسبة عالية من النصوص غير الواضحة. ينصح بتفعيل وضع الشحذ والتباين أو التقاط صورة أقرب.');
    } else if (unclearCount > 0) {
      warnings.push(`تم رصد ${unclearCount} كلمة غير واضحة أو منخفضة الدقة يرجى مراجعتها يدوياً.`);
    }

    return {
      totalItems,
      unclearCount,
      validCount,
      clarityScore,
      needsReview,
      warnings,
      flaggedItems
    };
  }

  private blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('فشل قراءة ملف الصورة'));
      reader.readAsDataURL(blob);
    });
  }

  /**
   * Pre-packaged medical test images
   */
  public getSampleDiagrams(): SampleMedicalImage[] {
    return [
      {
        id: 'sample-cbc-lab',
        title: 'تقرير فحص دم ومختبر سريري (CBC Lab Report)',
        category: 'الدم والمختبرات',
        description: 'تقرير مخبري حقيقي يحتوي على قيم Hemoglobin, WBC, RBC, Platelets, Glucose لاختبار عدم الهلوسة.',
        svgDataUri: this.createLabReportSvg()
      },
      {
        id: 'sample-cardiac',
        title: 'مخطط تشريح القلب والأبهر (Cardiac Anatomy)',
        category: 'التشريح',
        description: 'مخطط تفصيلي للقلب البشري يحتوي على Aorta, Myocardium, Left Ventricle.',
        svgDataUri: this.createHeartSvg()
      },
      {
        id: 'sample-no-text',
        title: 'صورة خالية من أي نصوص (No Text Image)',
        category: 'اختبار عدم الهلوسة',
        description: 'صورة تجريبية لا تحتوي على أي كلمة لاختبار منع الذكاء الاصطناعي من اختراع أي مصطلحات.',
        svgDataUri: this.createNoTextSvg()
      }
    ];
  }

  private toSvgDataUri(svg: string): string {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
  }

  private createLabReportSvg(): string {
    return this.toSvgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
      <defs>
        <filter id="shadow" x="-5%" y="-5%" width="110%" height="110%">
          <feDropShadow dx="0" dy="4" stdDeviation="6" flood-opacity="0.08"/>
        </filter>
      </defs>
      <rect width="100%" height="100%" fill="#f1f5f9" />
      <rect x="50" y="30" width="700" height="540" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="2" filter="url(#shadow)" />
      <rect x="50" y="30" width="700" height="70" rx="8" fill="#0f172a" />
      <text x="80" y="72" font-family="Arial, sans-serif" font-size="22" font-weight="bold" fill="#ffffff">CLINICAL LABORATORY REPORT</text>
      <text x="580" y="72" font-family="Arial, sans-serif" font-size="14" fill="#94a3b8">HAEMATOLOGY</text>
      <rect x="70" y="115" width="660" height="45" rx="6" fill="#f8fafc" stroke="#e2e8f0" />
      <text x="85" y="142" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#334155">Patient: John Doe</text>
      <text x="280" y="142" font-family="Arial, sans-serif" font-size="13" fill="#64748b">Age: 28</text>
      <text x="420" y="142" font-family="Arial, sans-serif" font-size="13" fill="#64748b">Sex: Male</text>
      <text x="560" y="142" font-family="Arial, sans-serif" font-size="13" fill="#64748b">Date: 2026-10-06</text>
      <rect x="70" y="175" width="660" height="36" fill="#f1f5f9" />
      <text x="90" y="198" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#1e293b">Test Parameter</text>
      <text x="320" y="198" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#1e293b">Result</text>
      <text x="450" y="198" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#1e293b">Units</text>
      <text x="570" y="198" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#1e293b">Reference Range</text>
      <line x1="70" y1="211" x2="730" y2="211" stroke="#e2e8f0" />
      <rect x="85" y="222" width="135" height="26" fill="#fef2f2" rx="4" />
      <text x="92" y="240" font-family="Arial, sans-serif" font-size="15" font-weight="bold" fill="#b91c1c">Hemoglobin</text>
      <text x="320" y="240" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#0f172a">14.5</text>
      <text x="450" y="240" font-family="Arial, sans-serif" font-size="14" fill="#64748b">g/dL</text>
      <text x="570" y="240" font-family="Arial, sans-serif" font-size="13" fill="#64748b">13.0 - 17.5</text>
      <line x1="70" y1="260" x2="730" y2="260" stroke="#e2e8f0" />
      <rect x="85" y="271" width="75" height="26" fill="#fef2f2" rx="4" />
      <text x="92" y="289" font-family="Arial, sans-serif" font-size="15" font-weight="bold" fill="#b91c1c">WBC</text>
      <text x="320" y="289" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#0f172a">7.2</text>
      <text x="450" y="289" font-family="Arial, sans-serif" font-size="14" fill="#64748b">10^3/uL</text>
      <text x="570" y="289" font-family="Arial, sans-serif" font-size="13" fill="#64748b">4.5 - 11.0</text>
      <line x1="70" y1="310" x2="730" y2="310" stroke="#e2e8f0" />
      <rect x="85" y="321" width="105" height="26" fill="#fef2f2" rx="4" />
      <text x="92" y="339" font-family="Arial, sans-serif" font-size="15" font-weight="bold" fill="#b91c1c">Platelets</text>
      <text x="320" y="339" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#0f172a">250</text>
      <text x="450" y="339" font-family="Arial, sans-serif" font-size="14" fill="#64748b">10^3/uL</text>
      <text x="570" y="339" font-family="Arial, sans-serif" font-size="13" fill="#64748b">150 - 450</text>
    </svg>`);
  }

  private createHeartSvg(): string {
    return this.toSvgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
      <rect width="100%" height="100%" fill="#090d16" />
      <text x="250" y="50" font-family="Arial, sans-serif" font-size="20" font-weight="bold" fill="#ffffff">ANTERIOR CARDIAC ANATOMY</text>
      <path d="M 400,200 C 350,150 280,180 280,260 C 280,360 400,450 400,450 C 400,450 520,360 520,260 C 520,180 450,150 400,200 Z" fill="#991b1b" stroke="#f87171" stroke-width="4" />
      <text x="180" y="160" font-family="Arial, sans-serif" font-size="16" font-weight="bold" fill="#ef4444">Aorta</text>
      <line x1="230" y1="160" x2="380" y2="190" stroke="#ef4444" stroke-width="2" />
      <text x="550" y="280" font-family="Arial, sans-serif" font-size="16" font-weight="bold" fill="#ef4444">Myocardium</text>
      <line x1="540" y1="280" x2="480" y2="300" stroke="#ef4444" stroke-width="2" />
      <text x="180" y="380" font-family="Arial, sans-serif" font-size="16" font-weight="bold" fill="#ef4444">Left Ventricle</text>
      <line x1="280" y1="380" x2="390" y2="380" stroke="#ef4444" stroke-width="2" />
    </svg>`);
  }

  private createNoTextSvg(): string {
    return this.toSvgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
      <rect width="100%" height="100%" fill="#0f172a" />
      <circle cx="400" cy="300" r="160" fill="#1e293b" stroke="#334155" stroke-width="3" />
      <circle cx="400" cy="300" r="90" fill="#334155" />
    </svg>`);
  }
}

// Export singleton instance and type alias for interface compliance
export const localOCRService: LocalOCRService = LocalOCRServiceImpl.getInstance();
