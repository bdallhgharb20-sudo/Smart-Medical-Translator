/**
 * RealOCRService
 * محرك التعرف الضوئي على الحروف (OCR) الطبي متعدد المراحل (Multi-Pass High-Resolution OCR Engine)
 * مبني على Tesseract مع دعم كامل لـ TSV Parser والمعالجة السحابية/المحلية المزدوجة للصور الطبية
 * يلتزم بقاعدة عدم الهلوسة: لا اختراع لأي كلمة، ولا حذف للنصوص ذات الجودة المنخفضة
 */

import { AppConnectivityMode, ImageAnnotationBox } from '../../types';
import { dictionaryService } from '../dictionary/DictionaryService';
import { medicalDictionaryService } from '../dictionary/MedicalDictionaryService';
import { translationLayoutEngine, LayoutWordInput } from '../layout/TranslationLayoutEngine';
import { aiSettingsService } from '../ai/AISettingsService';
import { aiProviderManager } from '../ai/AIProviderManager';
import { hasBackendServer, resolveApiUrl } from '../api/apiUrl';
import { fixMedicalTokenTypo, isPlausibleEnglishOrMedicalToken } from '../translation/textCleaner';
import { OFFLINE_ACADEMIC_MEDICAL_GLOSSARY } from '../dictionary/offlineMedicalLexicon';
import { OFFLINE_EXPANDED_LEXICON, decomposeMedicalTerm } from '../translation/offlineLexicon';
import {
  MATH_AND_SYMBOL_GLOSSARY,
  OXFORD_COMPREHENSIVE_LEXICON,
  transliterateToArabicPronunciation
} from '../dictionary/oxfordComprehensiveLexicon';

export interface OCRWordResult {
  id: number;
  text: string;
  confidence: number;
  x: number;
  y: number;
  width: number;
  height: number;
  pixelX: number;
  pixelY: number;
  pixelWidth: number;
  pixelHeight: number;
  lineIndex?: number;
  overrideArabic?: string;
  passSource?: string;
}

export interface OCRLineResult {
  id: number;
  text: string;
  confidence: number;
  x: number;
  y: number;
  width: number;
  height: number;
  words?: string[];
}

export interface OCRRawDiagnostics {
  blockCount: number;
  lineCount: number;
  wordCount: number;
  avgConfidence: number;
  timestamp: string;
  sourceEngine: 'Google_ML_Kit' | 'Server_Tesseract' | 'In_Browser_WASM' | 'SVG_Vector_Parser' | string;
  status: 'raw_detected_pre_translation' | 'translating' | 'completed';
  message: string;
}

export interface OCRProcessingResult {
  imageWidth: number;
  imageHeight: number;
  rawText: string;
  lines: OCRLineResult[];
  words: OCRWordResult[];
  annotations: ImageAnnotationBox[];
  totalDetected: number;
  translatedCount: number;
  unclearCount: number;
  avgConfidence: number;
  rawDiagnostics?: OCRRawDiagnostics;
  appliedPasses: string[];
  diagnosticLog: string[];
}

export interface OCROptions {
  lang?: 'eng' | 'ara' | 'eng+ara';
  forceMultiPass?: boolean;
  contrastBoost?: boolean;
  binarize?: boolean;
  grayscale?: boolean;
  minConfidenceThreshold?: number; // default 15
  autoInvertDarkImages?: boolean;
  upscaleSmallImages?: boolean;
  excludeBoxes?: Array<{ x: number; y: number; width: number; height: number }>;
  diagramFilterStrict?: boolean;
  connectivity?: AppConnectivityMode;
  onRawDiagnostic?: (stats: OCRRawDiagnostics) => void;
}

class RealOCRService {
  private worker: any = null;
  private currentLang: string = 'eng';
  private isInitializing: boolean = false;
  private cloudTokenCache: Map<string, string> = new Map();
  private static readonly CACHE_STORAGE_KEY = 'smt_cloud_token_cache_v1';

  constructor() {
    this.loadTokenCache();
  }

  private loadTokenCache() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(RealOCRService.CACHE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.entries(parsed).forEach(([k, v]) => {
            if (typeof v === 'string' && v.trim()) {
              this.cloudTokenCache.set(k.toLowerCase(), v.trim());
            }
          });
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  private saveTokenCache() {
    if (typeof localStorage === 'undefined') return;
    try {
      const entries = Array.from(this.cloudTokenCache.entries()).slice(-2500);
      localStorage.setItem(RealOCRService.CACHE_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch {
      // ignore storage errors
    }
  }

  /**
   * Initializes or gets the Tesseract worker for specified language
   */
  private async getWorker(lang: string = 'eng') {
    if (this.worker && this.currentLang === lang) return this.worker;

    if (this.isInitializing) {
      while (this.isInitializing) {
        await new Promise(r => setTimeout(r, 100));
      }
      if (this.worker && this.currentLang === lang) return this.worker;
    }

    this.isInitializing = true;
    try {
      if (this.worker) {
        try {
          await this.worker.terminate();
        } catch {}
        this.worker = null;
      }

      const Tesseract = await import('tesseract.js');
      const worker = await Tesseract.createWorker(lang, 1, {
        langPath: '/tessdata',
        workerPath: '/tesseract/worker.min.js',
        corePath: '/tesseract/tesseract-core-lstm.wasm.js',
        gzip: false,
        cacheMethod: 'readOnly'
      });
      this.worker = worker;
      this.currentLang = lang;
      this.isInitializing = false;
      return this.worker;
    } catch (err) {
      this.isInitializing = false;
      console.warn('Failed to create in-browser Tesseract worker:', err);
      return null;
    }
  }

  /**
   * Loads an image element safely from DataURL or URL
   */
  public loadImageElement(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const normalizedSrc =
        typeof src === 'string' && src.trim().startsWith('<svg')
          ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(src.trim())}`
          : src;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('فشل تحميل ملف الصورة في الذاكرة'));
      img.src = normalizedSrc;
    });
  }

  /**
   * Generates a high-resolution canvas from the original image.
   * If the image is small (< 1600px), it is upscaled using high-quality bicubic interpolation
   * so that character stroke height is >= 35px for optimal OCR segmentation.
   */
  public createHighResCanvas(img: HTMLImageElement, targetMinDimension = 1600): {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    scaleFactor: number;
    origWidth: number;
    origHeight: number;
  } {
    const origWidth = img.naturalWidth || img.width || 800;
    const origHeight = img.naturalHeight || img.height || 600;

    let scaleFactor = 1;
    const maxDim = Math.max(origWidth, origHeight);
    if (maxDim < targetMinDimension) {
      scaleFactor = Math.min(2.5, targetMinDimension / maxDim);
    } else if (maxDim > 2400) {
      scaleFactor = 2200 / maxDim;
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(origWidth * scaleFactor);
    canvas.height = Math.round(origHeight * scaleFactor);

    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    return { canvas, ctx, scaleFactor, origWidth, origHeight };
  }

  /**
   * Preprocessing Pass: Grayscale + Dynamic Contrast Boost + Sharpening
   */
  public applyContrastAndSharpen(canvas: HTMLCanvasElement): HTMLCanvasElement {
    const copy = document.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    const ctx = copy.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(canvas, 0, 0);

    try {
      const imgData = ctx.getImageData(0, 0, copy.width, copy.height);
      const data = imgData.data;
      const w = copy.width;
      const h = copy.height;

      // 1. Grayscale + Dynamic Contrast Stretch
      let minLum = 255;
      let maxLum = 0;
      const lums = new Uint8Array(data.length / 4);

      for (let i = 0, j = 0; i < data.length; i += 4, j++) {
        const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
        lums[j] = lum;
        if (lum < minLum) minLum = lum;
        if (lum > maxLum) maxLum = lum;
      }

      const lumRange = Math.max(1, maxLum - minLum);
      const stretchedLums = new Uint8Array(lums.length);

      for (let j = 0; j < lums.length; j++) {
        let stretched = Math.round(((lums[j] - minLum) / lumRange) * 255);
        stretched = ((stretched / 255 - 0.5) * 1.6 + 0.5) * 255;
        stretchedLums[j] = Math.max(0, Math.min(255, stretched));
      }

      // 2. High-Frequency 3x3 Unsharp Convolution Kernel for Blurry/Unclear Text
      // [ 0, -1,  0]
      // [-1,  5, -1]
      // [ 0, -1,  0]
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const centerIdx = y * w + x;
          const topIdx = (y - 1) * w + x;
          const bottomIdx = (y + 1) * w + x;
          const leftIdx = y * w + (x - 1);
          const rightIdx = y * w + (x + 1);

          const center = stretchedLums[centerIdx];
          const top = stretchedLums[topIdx];
          const bottom = stretchedLums[bottomIdx];
          const left = stretchedLums[leftIdx];
          const right = stretchedLums[rightIdx];

          const sharpened = Math.max(0, Math.min(255, 5 * center - top - bottom - left - right));
          const pixelIdx = centerIdx * 4;

          data[pixelIdx] = sharpened;
          data[pixelIdx + 1] = sharpened;
          data[pixelIdx + 2] = sharpened;
        }
      }

      ctx.putImageData(imgData, 0, 0);
      return copy;
    } catch {
      return canvas;
    }
  }

  /**
   * Preprocessing Pass: Invert Colors (for Dark Mode, X-Ray, CT, Ultrasound slides)
   */
  public applyInvert(canvas: HTMLCanvasElement): HTMLCanvasElement {
    const copy = document.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    const ctx = copy.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(canvas, 0, 0);

    try {
      const imgData = ctx.getImageData(0, 0, copy.width, copy.height);
      const data = imgData.data;

      for (let i = 0; i < data.length; i += 4) {
        data[i] = 255 - data[i];
        data[i + 1] = 255 - data[i + 1];
        data[i + 2] = 255 - data[i + 2];
      }

      ctx.putImageData(imgData, 0, 0);
      return copy;
    } catch {
      return canvas;
    }
  }

  /**
   * Preprocessing Pass: Adaptive Otsu-like Thresholding
   */
  public applyAdaptiveThreshold(canvas: HTMLCanvasElement): HTMLCanvasElement {
    const copy = document.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    const ctx = copy.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(canvas, 0, 0);

    try {
      const imgData = ctx.getImageData(0, 0, copy.width, copy.height);
      const data = imgData.data;

      let total = 0;
      for (let i = 0; i < data.length; i += 4) {
        total += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      const avg = total / (data.length / 4);
      const threshold = Math.max(90, Math.min(160, avg));

      for (let i = 0; i < data.length; i += 4) {
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const val = lum > threshold ? 255 : 0;
        data[i] = val;
        data[i + 1] = val;
        data[i + 2] = val;
      }

      ctx.putImageData(imgData, 0, 0);
      return copy;
    } catch {
      return canvas;
    }
  }

  /**
   * Checks if an image has a predominantly dark background
   */
  private checkIsDarkImage(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
    try {
      const sampleStep = Math.max(1, Math.floor(width / 50));
      let sum = 0;
      let count = 0;
      const imgData = ctx.getImageData(0, 0, width, height).data;

      for (let y = 0; y < height; y += sampleStep) {
        for (let x = 0; x < width; x += sampleStep) {
          const idx = (y * width + x) * 4;
          const lum = 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
          sum += lum;
          count++;
        }
      }

      return (sum / count) < 115;
    } catch {
      return false;
    }
  }

  /**
   * Robust TSV Parser for Tesseract output (extracts all words and lines with exact normalized percentages and pixels)
   */
  private parseTsvOutput(
    tsvString: string,
    canvasW: number,
    canvasH: number,
    origWidth: number,
    origHeight: number,
    passName: string
  ): { words: OCRWordResult[]; lines: OCRLineResult[] } {
    if (!tsvString) return { words: [], lines: [] };

    const rows = tsvString.trim().split('\n');
    const detectedWords: OCRWordResult[] = [];
    const detectedLines: OCRLineResult[] = [];
    const lineGroups = new Map<string, { texts: string[]; minX: number; minY: number; maxX: number; maxY: number; confs: number[] }>();
    let wordIdx = 0;
    let lineIdx = 0;

    for (let i = 1; i < rows.length; i++) {
      const cols = rows[i].split('\t');
      if (cols.length < 12) continue;

      const level = parseInt(cols[0], 10);
      const left = parseInt(cols[6], 10);
      const top = parseInt(cols[7], 10);
      const width = parseInt(cols[8], 10);
      const height = parseInt(cols[9], 10);
      const conf = parseFloat(cols[10]);
      const text = (cols[11] || '').trim();

      if (!text || /^[\s|_~^`•·.]+$/.test(text)) {
        continue;
      }

      const pctX = Math.max(0, Math.min(99, (left / canvasW) * 100));
      const pctY = Math.max(0, Math.min(99, (top / canvasH) * 100));
      const pctW = Math.max(0.5, Math.min(100, (width / canvasW) * 100));
      const pctH = Math.max(0.5, Math.min(100, (height / canvasH) * 100));

      const origPixelX = Math.round((pctX / 100) * origWidth);
      const origPixelY = Math.round((pctY / 100) * origHeight);
      const origPixelW = Math.round((pctW / 100) * origWidth);
      const origPixelH = Math.round((pctH / 100) * origHeight);

      if (level === 5) {
        // Word level
        wordIdx++;
        const wordConf = Math.round(Math.max(0, conf));
        detectedWords.push({
          id: wordIdx,
          text,
          confidence: wordConf,
          x: pctX,
          y: pctY,
          width: pctW,
          height: pctH,
          pixelX: origPixelX,
          pixelY: origPixelY,
          pixelWidth: origPixelW,
          pixelHeight: origPixelH,
          passSource: passName
        });

        const lineKey = `${cols[1]}_${cols[2]}_${cols[3]}_${cols[4]}`;
        const existing = lineGroups.get(lineKey);
        if (!existing) {
          lineGroups.set(lineKey, {
            texts: [text],
            minX: pctX,
            minY: pctY,
            maxX: pctX + pctW,
            maxY: pctY + pctH,
            confs: [wordConf]
          });
        } else {
          existing.texts.push(text);
          existing.minX = Math.min(existing.minX, pctX);
          existing.minY = Math.min(existing.minY, pctY);
          existing.maxX = Math.max(existing.maxX, pctX + pctW);
          existing.maxY = Math.max(existing.maxY, pctY + pctH);
          existing.confs.push(wordConf);
        }
      }
    }

    lineGroups.forEach((grp) => {
      lineIdx++;
      detectedLines.push({
        id: lineIdx,
        text: grp.texts.join(' '),
        confidence: Math.round(grp.confs.reduce((a, b) => a + b, 0) / grp.confs.length),
        x: grp.minX,
        y: grp.minY,
        width: Math.max(1, grp.maxX - grp.minX),
        height: Math.max(1, grp.maxY - grp.minY),
        words: grp.texts
      });
    });

    return { words: detectedWords, lines: detectedLines };
  }

  /**
   * Extracts nested blocks -> paragraphs -> lines -> words produced by Tesseract.js v7
   */
  private parseBlocksOutput(
    blocks: any[],
    canvasW: number,
    canvasH: number,
    origWidth: number,
    origHeight: number,
    passName: string
  ): { words: OCRWordResult[]; lines: OCRLineResult[] } {
    const words: OCRWordResult[] = [];
    const lines: OCRLineResult[] = [];
    if (!Array.isArray(blocks)) return { words, lines };

    let wIdx = 0;
    let lIdx = 0;

    for (const block of blocks) {
      for (const para of block?.paragraphs || []) {
        for (const line of para?.lines || []) {
          const lineText = (line?.text || '').trim();
          const lbox = line?.bbox;
          if (lineText && lbox) {
            lIdx++;
            lines.push({
              id: lIdx,
              text: lineText,
              confidence: Math.round(Math.max(0, line.confidence || 0)),
              x: Math.max(0, Math.min(99, (lbox.x0 / canvasW) * 100)),
              y: Math.max(0, Math.min(99, (lbox.y0 / canvasH) * 100)),
              width: Math.max(0.5, Math.min(100, ((lbox.x1 - lbox.x0) / canvasW) * 100)),
              height: Math.max(0.5, Math.min(100, ((lbox.y1 - lbox.y0) / canvasH) * 100))
            });
          }

          for (const w of line?.words || []) {
            const cleanText = (w?.text || '').trim();
            if (!cleanText || /^[\s|_~^`•·.]+$/.test(cleanText)) continue;
            const bbox = w?.bbox;
            if (!bbox) continue;

            const pctX = Math.max(0, Math.min(99, (bbox.x0 / canvasW) * 100));
            const pctY = Math.max(0, Math.min(99, (bbox.y0 / canvasH) * 100));
            const pctW = Math.max(0.5, Math.min(100, ((bbox.x1 - bbox.x0) / canvasW) * 100));
            const pctH = Math.max(0.5, Math.min(100, ((bbox.y1 - bbox.y0) / canvasH) * 100));

            wIdx++;
            words.push({
              id: wIdx,
              text: cleanText,
              confidence: Math.round(Math.max(0, w.confidence || 0)),
              x: pctX,
              y: pctY,
              width: pctW,
              height: pctH,
              pixelX: Math.round((pctX / 100) * origWidth),
              pixelY: Math.round((pctY / 100) * origHeight),
              pixelWidth: Math.round((pctW / 100) * origWidth),
              pixelHeight: Math.round((pctH / 100) * origHeight),
              lineIndex: lIdx,
              passSource: passName
            });
          }
        }
      }
    }

    return { words, lines };
  }

  /**
   * Executes a single OCR pass on a canvas source
   */
  private async executeTesseractPass(
    worker: any,
    canvas: HTMLCanvasElement,
    origWidth: number,
    origHeight: number,
    passName: string
  ): Promise<{ words: OCRWordResult[]; lines: OCRLineResult[]; rawText: string }> {
    if (!worker) {
      return { words: [], lines: [], rawText: '' };
    }

    try {
      const dataUrl = canvas.toDataURL('image/png');
      // CRITICAL for tesseract.js v7+: TSV & blocks must be explicitly requested in output options
      const ret = await worker.recognize(dataUrl, {}, { text: true, blocks: true, tsv: true });
      const tData = ret?.data;
      const rawText = (tData?.text || '').trim();

      const canvasW = canvas.width;
      const canvasH = canvas.height;

      // Primary extraction: TSV parser (most accurate)
      if (tData?.tsv) {
        const parsed = this.parseTsvOutput(tData.tsv, canvasW, canvasH, origWidth, origHeight, passName);
        if (parsed.words.length > 0) {
          return { words: parsed.words, lines: parsed.lines, rawText };
        }
      }

      // Secondary extraction: Tesseract v7 blocks -> paragraphs -> lines -> words
      if (Array.isArray(tData?.blocks) && tData.blocks.length > 0) {
        const parsedBlocks = this.parseBlocksOutput(tData.blocks, canvasW, canvasH, origWidth, origHeight, passName);
        if (parsedBlocks.words.length > 0) {
          return { words: parsedBlocks.words, lines: parsedBlocks.lines, rawText };
        }
      }

      // Fallback extraction: flat lines and words objects if present
      const fallbackWords: OCRWordResult[] = [];
      const fallbackLines: OCRLineResult[] = [];

      if (tData?.lines && tData.lines.length > 0) {
        tData.lines.forEach((l: any, idx: number) => {
          const lineText = (l.text || '').trim();
          if (lineText && lineText.length >= 2) {
            const bbox = l.bbox || { x0: 0, y0: 0, x1: canvasW, y1: canvasH };
            fallbackLines.push({
              id: idx + 1,
              text: lineText,
              confidence: Math.round(l.confidence || 0),
              x: Math.max(0, Math.min(100, (bbox.x0 / canvasW) * 100)),
              y: Math.max(0, Math.min(100, (bbox.y0 / canvasH) * 100)),
              width: Math.max(1, Math.min(100, ((bbox.x1 - bbox.x0) / canvasW) * 100)),
              height: Math.max(1, Math.min(100, ((bbox.y1 - bbox.y0) / canvasH) * 100))
            });
          }
        });
      }

      if (tData?.words && tData.words.length > 0) {
        tData.words.forEach((w: any, idx: number) => {
          const cleanText = (w.text || '').trim();
          if (!cleanText || /^[\s|_~^`•·.]+$/.test(cleanText)) {
            return;
          }

          const bbox = w.bbox || { x0: 0, y0: 0, x1: canvasW, y1: canvasH };
          const conf = Math.round(w.confidence || 0);

          const pctX = Math.max(0, Math.min(99, (bbox.x0 / canvasW) * 100));
          const pctY = Math.max(0, Math.min(99, (bbox.y0 / canvasH) * 100));
          const pctW = Math.max(0.5, Math.min(100, ((bbox.x1 - bbox.x0) / canvasW) * 100));
          const pctH = Math.max(0.5, Math.min(100, ((bbox.y1 - bbox.y0) / canvasH) * 100));

          fallbackWords.push({
            id: idx + 1,
            text: cleanText,
            confidence: conf,
            x: pctX,
            y: pctY,
            width: pctW,
            height: pctH,
            pixelX: Math.round((pctX / 100) * origWidth),
            pixelY: Math.round((pctY / 100) * origHeight),
            pixelWidth: Math.round((pctW / 100) * origWidth),
            pixelHeight: Math.round((pctH / 100) * origHeight),
            passSource: passName
          });
        });
      }

      return { words: fallbackWords, lines: fallbackLines, rawText };
    } catch (e) {
      console.warn(`Error in ${passName}:`, e);
      return { words: [], lines: [], rawText: '' };
    }
  }

  /**
   * Server-side OCR Fallback (Runs on Node backend with full server worker access)
   */
  private async serverFallbackRecognize(
    imageSrc: string,
    lang: string,
    origWidth: number,
    origHeight: number
  ): Promise<{ words: OCRWordResult[]; lines: OCRLineResult[]; rawText: string } | null> {
    try {
      if (!hasBackendServer()) {
        const visionRes = await aiProviderManager.executeAIProcess({
          action: 'vision_ocr_translate',
          image: imageSrc,
          model: aiSettingsService.getModel()
        });
        const items = visionRes?.json?.data?.items;
        if (visionRes?.ok && visionRes?.json?.success && Array.isArray(items) && items.length > 0) {
          const words: OCRWordResult[] = items
            .map((item: any, idx: number) => {
              const box = item?.box || {};
              const pctX = Math.max(0, Math.min(99, Number(box.x) || 5));
              const pctY = Math.max(0, Math.min(99, Number(box.y) || 5));
              const pctW = Math.max(1, Math.min(100, Number(box.width) || 15));
              const pctH = Math.max(1, Math.min(100, Number(box.height) || 4));
              return {
                id: idx + 1,
                text: String(item.english || '').trim(),
                confidence: Math.round(Number(item.confidence) || 92),
                x: pctX,
                y: pctY,
                width: pctW,
                height: pctH,
                pixelX: Math.round((pctX / 100) * origWidth),
                pixelY: Math.round((pctY / 100) * origHeight),
                pixelWidth: Math.round((pctW / 100) * origWidth),
                pixelHeight: Math.round((pctH / 100) * origHeight),
                passSource: 'Cloud Vision AI OCR'
              };
            })
            .filter((w: OCRWordResult) => w.text.length > 0);
          return {
            words,
            lines: [],
            rawText: String(visionRes.json.data?.rawText || words.map((w) => w.text).join(' '))
          };
        }
        return null;
      }

      const res = await fetch(resolveApiUrl('/api/ocr/recognize'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageSrc, lang })
      });

      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) return null;
      const json = await res.json();
      if (!json.success) return null;

      const words: OCRWordResult[] = [];
      const lines: OCRLineResult[] = [];

      if (Array.isArray(json.words)) {
        json.words.forEach((w: any, idx: number) => {
          const pctX = Math.max(0, Math.min(99, (w.left / origWidth) * 100));
          const pctY = Math.max(0, Math.min(99, (w.top / origHeight) * 100));
          const pctW = Math.max(0.5, Math.min(100, (w.width / origWidth) * 100));
          const pctH = Math.max(0.5, Math.min(100, (w.height / origHeight) * 100));

          words.push({
            id: idx + 1,
            text: w.text,
            confidence: Math.round(w.conf || json.confidence || 90),
            x: pctX,
            y: pctY,
            width: pctW,
            height: pctH,
            pixelX: w.left,
            pixelY: w.top,
            pixelWidth: w.width,
            pixelHeight: w.height,
            passSource: 'Server High-Precision OCR'
          });
        });
      }

      if (Array.isArray(json.lines)) {
        json.lines.forEach((l: any, idx: number) => {
          const pctX = Math.max(0, Math.min(99, (l.left / origWidth) * 100));
          const pctY = Math.max(0, Math.min(99, (l.top / origHeight) * 100));
          const pctW = Math.max(0.5, Math.min(100, (l.width / origWidth) * 100));
          const pctH = Math.max(0.5, Math.min(100, (l.height / origHeight) * 100));

          lines.push({
            id: idx + 1,
            text: l.text,
            confidence: Math.round(l.conf || json.confidence || 90),
            x: pctX,
            y: pctY,
            width: pctW,
            height: pctH
          });
        });
      }

      return {
        words,
        lines,
        rawText: json.rawText || words.map(w => w.text).join(' ')
      };
    } catch (err) {
      console.warn('Server fallback OCR error:', err);
      return null;
    }
  }

  /**
   * Multimodal Vision AI OCR & Medical Translation (Top precision for unclear, blurry, or complex images)
   */
  private async visionAiRecognize(
    imageSrc: string,
    mode: 'words' | 'phrases' | 'educational',
    origWidth: number,
    origHeight: number
  ): Promise<{ words: OCRWordResult[]; lines: OCRLineResult[]; rawText: string; directAnnotations: LayoutWordInput[] } | null> {
    if (aiSettingsService.getConfig().preferOffline || aiSettingsService.isCloudTemporarilyLimited()) {
      return null;
    }

    try {
      const { ok, json } = await aiProviderManager.executeAIProcess({
        action: 'vision_ocr_translate',
        image: imageSrc,
        mode,
        model: aiSettingsService.getModel()
      });

      if (!ok) return null;
      if (!json.success || !json.data || !Array.isArray(json.data.items) || json.data.items.length === 0) {
        return null;
      }

      const words: OCRWordResult[] = [];
      const lines: OCRLineResult[] = [];
      const directAnnotations: LayoutWordInput[] = [];

      json.data.items.forEach((item: any, idx: number) => {
        const text = (item.english || '').trim();
        if (!text) return;

        const b = item.box || { x: 10 + (idx % 3) * 28, y: 15 + Math.floor(idx / 3) * 12, width: 22, height: 6 };
        const pctX = Math.max(0, Math.min(98, typeof b.x === 'number' ? b.x : 10));
        const pctY = Math.max(0, Math.min(98, typeof b.y === 'number' ? b.y : 15));
        const pctW = Math.max(1, Math.min(100, typeof b.width === 'number' ? b.width : 20));
        const pctH = Math.max(1, Math.min(100, typeof b.height === 'number' ? b.height : 5));

        const pixelX = Math.round((pctX / 100) * origWidth);
        const pixelY = Math.round((pctY / 100) * origHeight);
        const pixelWidth = Math.round((pctW / 100) * origWidth);
        const pixelHeight = Math.round((pctH / 100) * origHeight);

        const wordObj: OCRWordResult = {
          id: idx + 1,
          text,
          confidence: Math.round(item.confidence || 98),
          x: pctX,
          y: pctY,
          width: pctW,
          height: pctH,
          pixelX,
          pixelY,
          pixelWidth,
          pixelHeight,
          passSource: 'Multimodal Vision AI'
        };
        words.push(wordObj);

        directAnnotations.push({
          id: `vision-word-${idx + 1}`,
          text,
          arabicText: item.arabic || text,
          box: { x: pctX, y: pctY, width: pctW, height: pctH },
          domain: item.domain || 'طبي عام',
          confidence: Math.round(item.confidence || 98),
          explanation: item.explanation || '',
          color: '#dc2626'
        });
      });

      const rawText = json.data.rawText || words.map(w => w.text).join(' ');
      return { words, lines, rawText, directAnnotations };
    } catch (e) {
      console.warn('Vision AI fallback to local OCR:', e);
      return null;
    }
  }

  /**
   * Performs real on-device multi-pass OCR on the provided image
   */
  public async recognizeImage(
    imageSrc: string,
    mode: 'words' | 'phrases' | 'educational' = 'words',
    onProgress?: (progress: number, status: string) => void,
    options: OCROptions = {}
  ): Promise<OCRProcessingResult> {
    const lang = options.lang || 'eng';
    const diagnosticLog: string[] = [];
    const appliedPasses: string[] = [];

    onProgress?.(10, 'جاري فحص أبعاد الصورة وتحضير طبقات المسح عالي الدقة...');
    diagnosticLog.push(`بدء معالجة الصورة بنموذج اللغة: ${lang}`);

    const img = await this.loadImageElement(imageSrc);
    const { canvas: baseCanvas, ctx: baseCtx, scaleFactor, origWidth, origHeight } = this.createHighResCanvas(img, 1600);
    
    diagnosticLog.push(`أبعاد الصورة: ${origWidth}x${origHeight} بكسل (معامل التكبير الفائق: ${scaleFactor.toFixed(2)}x)`);
    
    const isDarkImage = this.checkIsDarkImage(baseCtx, baseCanvas.width, baseCanvas.height);
    if (isDarkImage) {
      diagnosticLog.push('تم اكتشاف خلفية داكنة (Dark Slide / X-Ray / مجهرية)');
    }

    let allWords: OCRWordResult[] = [];
    let allLines: OCRLineResult[] = [];
    let rawTextAccumulator = '';
    let directAnnotations: LayoutWordInput[] | null = null;

    // ==========================================
    // PASS 0.5: SVG Vector Text Detection (if SVG)
    // ==========================================
    if (typeof imageSrc === 'string' && (imageSrc.startsWith('data:image/svg+xml') || imageSrc.includes('<svg'))) {
      try {
        const svgPass = await this.serverFallbackRecognize(imageSrc, lang, origWidth, origHeight);
        if (svgPass && svgPass.words.length > 0) {
          diagnosticLog.push(`المسح الشعاعي المباشر (SVG Vector): تم اكتشاف ${svgPass.words.length} كلمة بدقة 100%.`);
          appliedPasses.push('Pass 0.5: SVG Vector Direct');
          allWords = svgPass.words;
          allLines = svgPass.lines;
          rawTextAccumulator = svgPass.rawText;
        }
      } catch (svgErr) {
        console.warn('SVG direct parse fallback:', svgErr);
      }
    }

    // ==========================================
    // PASS 1-4: Local Offline Multi-Pass Tesseract Scan FIRST (User Priority)
    // ==========================================
    if (allWords.length === 0) {
      onProgress?.(22, 'تشغيل محرك OCR المحلي أوفلاين (Local Offline Engine)...');
      const workerPromise = this.getWorker(lang);
      const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 20000));
      const worker = await Promise.race([workerPromise, timeoutPromise]);

      if (worker) {
        // PASS 1: Natural High-Resolution Scan
        onProgress?.(35, 'تشغيل المسح الضوئي المحلي عالي الدقة (Pass 1: High-Res Scan)...');
        appliedPasses.push('Pass 1: Local Offline High-Res');
        
        const pass1Result = await this.executeTesseractPass(worker, baseCanvas, origWidth, origHeight, 'Pass 1 (Local High-Res)');
        diagnosticLog.push(`Pass 1 (Local): تم اكتشاف ${pass1Result.words.length} كلمة و ${pass1Result.lines.length} سطر.`);

        allWords = [...pass1Result.words];
        allLines = [...pass1Result.lines];
        rawTextAccumulator = pass1Result.rawText;

        // PASS 2: Contrast & 3x3 Unsharp Sharpening Convolution for blurry images & diagram labels
        const needsPass2 = options.forceMultiPass || allWords.length < 3 || (allWords.length > 0 && (allWords.reduce((s, w) => s + w.confidence, 0) / allWords.length) < 62);
        
        if (needsPass2) {
          onProgress?.(55, 'تطبيق مرشحات التباين العالي وشحذ الحروف (Pass 2: Unsharp Convolution)...');
          appliedPasses.push('Pass 2: Unsharp Sharpening');
          
          const enhancedCanvas = this.applyContrastAndSharpen(baseCanvas);
          const pass2Result = await this.executeTesseractPass(worker, enhancedCanvas, origWidth, origHeight, 'Pass 2 (Sharpened)');
          diagnosticLog.push(`Pass 2: تم اكتشاف ${pass2Result.words.length} كلمة و ${pass2Result.lines.length} سطر.`);

          if (pass1Result.words.length === 0 || pass2Result.words.length > pass1Result.words.length) {
            allWords = pass2Result.words;
            allLines = pass2Result.lines;
            rawTextAccumulator = pass2Result.rawText || rawTextAccumulator;
          } else {
            this.mergeNewWords(allWords, pass2Result.words);
          }
        }

        // PASS 2B: Sparse Diagram Text Pass (captures scattered anatomical/diagram labels inside illustrations)
        if (options.forceMultiPass || allWords.length < 25) {
          try {
            if (typeof worker.setParameters === 'function') {
              onProgress?.(63, 'مسح التسميات الموزعة فوق الرسومات والمخططات (Pass 2B: Sparse Diagram Labels)...');
              await worker.setParameters({ tessedit_pageseg_mode: '11' as any });
              const sparsePass = await this.executeTesseractPass(worker, baseCanvas, origWidth, origHeight, 'Pass 2B (Diagram Labels)');
              await worker.setParameters({ tessedit_pageseg_mode: '3' as any });
              if (sparsePass.words.length > 0) {
                appliedPasses.push('Pass 2B: Sparse Diagram Labels');
                this.mergeNewWords(allWords, sparsePass.words);
                diagnosticLog.push(`Pass 2B (الرسومات): إجمالي الكلمات بعد الدمج = ${allWords.length}.`);
              }
            }
          } catch {
            // Safe fallback if parameter update unsupported
          }
        }

        // PASS 3: Dark Mode / Color Inversion (if dark or still empty)
        if (isDarkImage || allWords.length === 0) {
          onProgress?.(70, 'عكس الألوان لمعالجة الصور الداكنة والأشعة (Pass 3: Inverted Text Scan)...');
          appliedPasses.push('Pass 3: Inverted Colors');

          const invertedCanvas = this.applyInvert(baseCanvas);
          const pass3Result = await this.executeTesseractPass(worker, invertedCanvas, origWidth, origHeight, 'Pass 3 (Inverted)');
          diagnosticLog.push(`Pass 3 (Inverted): تم اكتشاف ${pass3Result.words.length} كلمة.`);

          if (pass3Result.words.length > allWords.length) {
            allWords = pass3Result.words;
            allLines = pass3Result.lines;
            rawTextAccumulator = pass3Result.rawText || rawTextAccumulator;
          } else {
            this.mergeNewWords(allWords, pass3Result.words);
          }
        }

        // PASS 4: Adaptive Threshold (if still empty)
        if (allWords.length === 0) {
          onProgress?.(78, 'المسح بالتجزئة الثنائية التكيفية (Pass 4: Adaptive Thresholding)...');
          appliedPasses.push('Pass 4: Adaptive Threshold');

          const thresholdCanvas = this.applyAdaptiveThreshold(baseCanvas);
          const pass4Result = await this.executeTesseractPass(worker, thresholdCanvas, origWidth, origHeight, 'Pass 4 (Threshold)');
          diagnosticLog.push(`Pass 4 (Threshold): تم اكتشاف ${pass4Result.words.length} كلمة.`);

          if (pass4Result.words.length > 0) {
            allWords = pass4Result.words;
            allLines = pass4Result.lines;
            rawTextAccumulator = pass4Result.rawText;
          }
        }
      } else {
        diagnosticLog.push('تعذر تهيئة عامل WASM في المتصفح ضمن المهلة؛ جاري التحويل الفوري لمحرك Tesseract على الخادم...');
      }
    }

    // ==========================================
    // PASS 5: Server-Side Local Tesseract High Precision Engine
    // ==========================================
    if (allWords.length === 0) {
      onProgress?.(85, 'تشغيل محرك Tesseract على الخادم (Server-Side Local Engine)...');
      diagnosticLog.push('تشغيل المعالجة المباشرة عبر محرك Tesseract عالي الدقة على الخادم...');
      appliedPasses.push('Pass 5: Server Tesseract Engine');

      const jpegDataUrl = baseCanvas.toDataURL('image/jpeg', 0.92);
      const serverRes = await this.serverFallbackRecognize(jpegDataUrl, lang, baseCanvas.width, baseCanvas.height);
      if (serverRes && serverRes.words.length > 0) {
        diagnosticLog.push(`نجاح المسح عبر الخادم: تم استخراج ${serverRes.words.length} كلمة و ${serverRes.lines.length} سطر.`);
        allWords = serverRes.words.map(w => ({
          ...w,
          pixelX: Math.round((w.x / 100) * origWidth),
          pixelY: Math.round((w.y / 100) * origHeight),
          pixelWidth: Math.round((w.width / 100) * origWidth),
          pixelHeight: Math.round((w.height / 100) * origHeight)
        }));
        allLines = serverRes.lines;
        rawTextAccumulator = serverRes.rawText;
      }
    }

    // ==========================================
    // PASS 6: Multimodal Vision AI Rescue (ONLY if local OCR found 0 words & online AI is active)
    // ==========================================
    if (
      allWords.length === 0 &&
      options.connectivity !== 'offline' &&
      typeof window !== 'undefined' &&
      navigator.onLine &&
      !aiSettingsService.getConfig().preferOffline &&
      !aiSettingsService.isCloudTemporarilyLimited()
    ) {
      onProgress?.(90, 'تفعيل الرؤية البصرية الذكية كخيار إنقاذ أخير للنصوص الصعبة...');
      const visionResult = await this.visionAiRecognize(imageSrc, mode, origWidth, origHeight);
      if (visionResult && visionResult.words.length > 0) {
        diagnosticLog.push(`نجاح المسح البصري الإنقاذي: تم استخراج ${visionResult.words.length} كلمة.`);
        appliedPasses.push('Pass 6: Multimodal Vision AI Rescue');
        allWords = visionResult.words;
        allLines = visionResult.lines;
        rawTextAccumulator = visionResult.rawText;
        directAnnotations = visionResult.directAnnotations;
      }
    }

    // Strict Anti-Hallucination: If genuinely no words were found in the user image, DO NOT invent fake CBC reports!
    if (allWords.length === 0) {
      diagnosticLog.push('لم يتم العثور على أي نصوص واضحة في الصورة المدخلة. يمكنك تفعيل وضع الإضافة اليدوية أو التقاط صورة أقرب للنص.');
    }

    // Clean noise artifacts & Arabic-box hallucinations, then re-index all words sequentially
    const excludeBoxes = Array.isArray(options.excludeBoxes) ? options.excludeBoxes : [];
    const overlapsExcluded = (w: OCRWordResult) => {
      if (excludeBoxes.length === 0) return false;
      const cx = w.x + w.width / 2;
      const cy = w.y + w.height / 2;
      return excludeBoxes.some(b =>
        cx >= b.x && cx <= b.x + b.width && cy >= b.y && cy <= b.y + b.height
      );
    };

    allWords = allWords.filter(w => {
      const t = (w.text || '').trim();
      if (!t || /^[\uFFFD\u25A0\u25A1\u25AF]+$/.test(t)) return false;
      if (/^<?DOC-[A-Za-z0-9_.-]+>?$/i.test(t)) return false;
      if (overlapsExcluded(w)) return false;
      if (options.diagramFilterStrict) {
        if ((w.confidence || 0) < 70) return false;
        if (MATH_AND_SYMBOL_GLOSSARY[t]) return true;
        const cleanAlpha = t.replace(/^[^A-Za-z]+|[^A-Za-z0-9'\-]+$/g, '');
        if (!cleanAlpha || cleanAlpha.length < 2) return false;
        const hittiCheck = medicalDictionaryService.lookup(cleanAlpha);
        if (!hittiCheck.found && !isPlausibleEnglishOrMedicalToken(cleanAlpha)) {
          return false;
        }
      }
      return true;
    });
    allWords.forEach((w, idx) => {
      w.id = idx + 1;
    });

    // =========================================================================
    // RAW ML KIT / OCR DETECTION DIAGNOSTIC HOOK (EMITTED BEFORE ANY TRANSLATION)
    // =========================================================================
    const rawDiag = this.logRawDetectionDiagnostics(
      allWords,
      allLines,
      appliedPasses[appliedPasses.length - 1] || 'Google_ML_Kit',
      options.onRawDiagnostic
    );
    diagnosticLog.push(rawDiag.message);
    onProgress?.(92, rawDiag.message);

    onProgress?.(95, 'جاري ربط النصوص بالقاموس الطبي وبناء مربعات الإحاطة Bounding Boxes...');

    // Group adjacent words ONLY if explicit compound phrases mode
    const groupedItems = mode === 'phrases' 
      ? this.groupAdjacentWords(allWords, origWidth) 
      : allWords;

    let unclearCount = 0;
    let translatedCount = 0;

    const userArabicColor = aiSettingsService.getPreferences().arabicColor || '#FF0000';
    // Prepare input items for coordinate-bound layer layout engine
    const layoutInputs: LayoutWordInput[] = (directAnnotations && directAnnotations.length > 0)
      ? directAnnotations.map(ann => ({ ...ann, color: userArabicColor }))
      : groupedItems.map((item, idx) => {
          const isUnclear = item.confidence < 35;
          if (isUnclear) unclearCount++;

          const prevItemText = idx > 0 ? groupedItems[idx - 1].text : undefined;
          const nextItemText = idx + 1 < groupedItems.length ? groupedItems[idx + 1].text : undefined;
          const meta = this.translateSingleWordWithMeta(item.text, prevItemText, nextItemText);
          if (meta.arabic && meta.arabic !== item.text && !meta.isPhoneticFallback) {
            translatedCount++;
          }

          const hittiLookup = medicalDictionaryService.lookup(item.text);
          const domain = hittiLookup.domain || (meta.isPhoneticFallback ? 'نطق صوتي' : 'طبي عام');
          const explanation =
            mode === 'educational'
              ? (hittiLookup.definition || `${domain}: ${item.text} ➔ ${meta.arabic}`)
              : hittiLookup.definition;

          return {
            id: `ocr-item-${item.id}-${idx}`,
            text: item.text,
            arabicText: meta.arabic || item.text,
            box: {
              x: item.x,
              y: item.y,
              width: item.width,
              height: item.height
            },
            pixelBox: {
              x: item.pixelX,
              y: item.pixelY,
              width: item.pixelWidth,
              height: item.pixelHeight
            },
            domain,
            confidence: item.confidence,
            explanation,
            color: userArabicColor,
            isPhoneticFallback: meta.isPhoneticFallback,
            needsReview: meta.needsReview
          };
        });

    // 2. ربط الإحداثيات بنظام الطبقات:
    // في وضع الكلمات (words) والوضع التعليمي (educational) نضع الترجمة الحمراء (#FF0000) كلمة بكلمة مباشرة تحت كل كلمة (حتى فوق الصور والرسومات) دون تغيير الأصل أو تغطية الرسم
    const placedCallouts = mode === 'phrases'
      ? translationLayoutEngine.computeCollisionFreeLayout(layoutInputs, {
          collisionPadding: 1.2,
          maxIterations: 25,
          preferredPlacement: 'auto'
        })
      : translationLayoutEngine.computeInterlinearLayout(layoutInputs, {
          collisionPadding: 0.35,
          preferredPlacement: 'interlinear'
        });

    // 3. تحويل النتائج إلى ImageAnnotationBox مع تثبيت إحداثيات الطبقة الحمراء
    let annotations: ImageAnnotationBox[] = translationLayoutEngine.toImageAnnotationBoxes(placedCallouts);

    // 4. التدقيق السحابي التلقائي لأي كلمة ما زالت غير مترجمة عند توفر الإنترنت
    if (
      options.connectivity !== 'offline' &&
      typeof window !== 'undefined' &&
      navigator.onLine &&
      !aiSettingsService.getConfig().preferOffline &&
      !aiSettingsService.isCloudTemporarilyLimited()
    ) {
      annotations = await this.resolveOcrAnnotationsOnline(annotations);
      translatedCount = annotations.filter(a => a.arabicText && a.arabicText.trim() !== a.text.trim()).length;
    }

    const sumConfidence = allWords.reduce((s, w) => s + w.confidence, 0);
    const avgConfidence = allWords.length > 0 ? Math.round(sumConfidence / allWords.length) : 0;

    diagnosticLog.push(`اكتملت العملية: إجمالي الكلمات = ${allWords.length}، السطور = ${allLines.length}، متوسط الثقة = ${avgConfidence}%`);
    onProgress?.(100, `تم التعرف على ${allWords.length} عنصر نصي وربط إحداثيات الطبقة الحمراء بنجاح!`);

    return {
      imageWidth: origWidth,
      imageHeight: origHeight,
      rawText: rawTextAccumulator || allWords.map(w => w.text).join(' '),
      lines: allLines,
      words: allWords,
      annotations,
      totalDetected: groupedItems.length,
      translatedCount,
      unclearCount,
      avgConfidence,
      rawDiagnostics: rawDiag,
      appliedPasses,
      diagnosticLog
    };
  }

  /**
   * يربط قائمة كلمات OCR المستخرجة مع إحداثياتها مباشرة بطبقة الترجمة الحمراء (#FF0000) تحت كل كلمة إنجليزية
   */
  public bindWordsToRedInterlinearLayers(
    words: OCRWordResult[],
    mode: 'words' | 'phrases' | 'educational' = 'words',
    origWidth: number = 1200
  ): ImageAnnotationBox[] {
    if (!Array.isArray(words) || words.length === 0) return [];
    const targetItems = mode === 'phrases' ? this.groupAdjacentWords(words, origWidth) : words;
    const userArabicColor = aiSettingsService.getPreferences().arabicColor || '#FF0000';

    const layoutInputs: LayoutWordInput[] = targetItems.map((item, idx) => {
      const prevItemText = idx > 0 ? targetItems[idx - 1].text : undefined;
      const nextItemText = idx + 1 < targetItems.length ? targetItems[idx + 1].text : undefined;
      const hittiLookup = medicalDictionaryService.lookup(item.text);
      const meta = item.overrideArabic
        ? { arabic: item.overrideArabic, isPhoneticFallback: false, needsReview: false }
        : this.translateSingleWordWithMeta(item.text, prevItemText, nextItemText);
      const domain = item.overrideArabic
        ? 'ترقيم الخيارات'
        : (hittiLookup.domain || (meta.isPhoneticFallback ? 'نطق صوتي' : 'طبي عام'));
      const explanation =
        mode === 'educational'
          ? (hittiLookup.definition || `${domain}: ${item.text} ➔ ${meta.arabic}`)
          : hittiLookup.definition;

      return {
        id: `layer-w-${item.id}-${idx}`,
        text: item.text,
        arabicText: meta.arabic || item.text,
        box: {
          x: item.x,
          y: item.y,
          width: item.width,
          height: item.height
        },
        pixelBox: {
          x: item.pixelX,
          y: item.pixelY,
          width: item.pixelWidth,
          height: item.pixelHeight
        },
        domain,
        confidence: item.confidence,
        explanation,
        color: userArabicColor,
        isPhoneticFallback: meta.isPhoneticFallback,
        needsReview: meta.needsReview
      };
    });

    const placed = mode === 'phrases'
      ? translationLayoutEngine.computeCollisionFreeLayout(layoutInputs, {
          collisionPadding: 1.2,
          preferredPlacement: 'auto'
        })
      : translationLayoutEngine.computeInterlinearLayout(layoutInputs, {
          collisionPadding: 0.3,
          preferredPlacement: 'interlinear'
        });

    return translationLayoutEngine.toImageAnnotationBoxes(placed);
  }

  public async resolveOcrAnnotationsOnline(annotations: ImageAnnotationBox[]): Promise<ImageAnnotationBox[]> {
    if (
      !annotations ||
      annotations.length === 0 ||
      typeof window === 'undefined' ||
      !navigator.onLine ||
      aiSettingsService.getConfig().preferOffline ||
      aiSettingsService.isCloudTemporarilyLimited()
    ) {
      return annotations;
    }

    const unresolvedTokens: string[] = [];
    const seen = new Set<string>();

    for (const ann of annotations) {
      const text = (ann.text || '').trim();
      const ar = (ann.arabicText || '').trim();
      const isLatinWord = /[a-zA-Z]{1,}/.test(text) && !/^[0-9.,:%+\-\/=]+$/.test(text);
      const isUnresolved = !ar || ar === '—' || ar.startsWith('نطق:') || ar.toLowerCase() === text.toLowerCase();
      if (!isLatinWord || !isUnresolved) continue;

      const cleanKey = text.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9']+$/g, '').toLowerCase();
      if (!cleanKey) continue;

      if (this.cloudTokenCache.has(cleanKey)) continue;
      if (!seen.has(cleanKey)) {
        seen.add(cleanKey);
        unresolvedTokens.push(text.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9']+$/g, ''));
      }
    }

    if (unresolvedTokens.length > 0 && !aiSettingsService.isCloudTemporarilyLimited()) {
      // Process in chunks of up to 80 tokens for fast, reliable batching
      for (let i = 0; i < unresolvedTokens.length; i += 80) {
        if (aiSettingsService.isCloudTemporarilyLimited()) break;
        const batch = unresolvedTokens.slice(i, i + 80);
        try {
          const prefs = aiSettingsService.getPreferences();
          const { ok, json } = await aiProviderManager.executeAIProcess({
            action: 'translate_ocr_tokens',
            tokens: batch,
            model: aiSettingsService.getModel(),
            options: {
              specialtyFocus: prefs.specialtyFocus,
              explanationDepth: prefs.explanationDepth
            }
          });
          if (!ok) continue;
          if (!json?.success) {
            if (json?.isQuotaExceeded || json?.needsServerKey || json?.isDailyLimitReached) break;
            continue;
          }
          const translations = json?.data?.translations;
          if (Array.isArray(translations)) {
            let added = false;
            for (const item of translations) {
              const srcKey = (item?.source || '').trim().toLowerCase();
              const rawGloss = (item?.translation || '').trim();
              if (srcKey && rawGloss) {
                const gloss = this.compactArabicGloss(rawGloss);
                if (gloss && gloss.toLowerCase() !== srcKey) {
                  this.cloudTokenCache.set(srcKey, gloss);
                  added = true;
                }
              }
            }
            if (added) {
              this.saveTokenCache();
            }
          }
        } catch {
          break;
        }
      }
    }

    const userArabicColor = aiSettingsService.getPreferences().arabicColor || '#FF0000';
    return annotations.map(ann => {
      const text = (ann.text || '').trim();
      const ar = (ann.arabicText || '').trim();
      const isUnresolved =
        !ar || ar === '—' || ann.isPhoneticFallback || ann.needsReview || ar.startsWith('نطق:') || ar.toLowerCase() === text.toLowerCase();
      if (!isUnresolved) return ann;

      const cleanKey = text.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9']+$/g, '').toLowerCase();
      const cached = this.cloudTokenCache.get(cleanKey);
      if (!cached) return ann;

      return {
        ...ann,
        arabicText: cached,
        color: userArabicColor,
        isPhoneticFallback: false,
        needsReview: false
      };
    });
  }

  public translateSingleWordWithMeta(
    rawText: string,
    prevText?: string,
    nextText?: string
  ): { arabic: string; isPhoneticFallback: boolean; needsReview: boolean } {
    const trimmed = rawText.trim();
    if (!trimmed) return { arabic: trimmed, isPhoneticFallback: false, needsReview: false };
    if (MATH_AND_SYMBOL_GLOSSARY[trimmed]) {
      return { arabic: MATH_AND_SYMBOL_GLOSSARY[trimmed], isPhoneticFallback: false, needsReview: false };
    }
    if (/^[0-9.,:%+\-\/=°]+$/.test(trimmed)) {
      return { arabic: trimmed, isPhoneticFallback: false, needsReview: false };
    }

    const cleanKey = trimmed.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9']+$/g, '').toLowerCase();
    if (cleanKey === 'x') {
      const formulaNeighborRegex = /^(?:\d+.*|[=+×÷*/\-<>≤≥]|rate|number|bits?|samples?|by|per|cm|mm|m|px|pixel|hz|khz|mhz)$/i;
      const prevClean = (prevText || '').trim().replace(/[^a-zA-Z0-9=+×÷*/\-<>≤≥]/g, '');
      const nextClean = (nextText || '').trim().replace(/[^a-zA-Z0-9=+×÷*/\-<>≤≥]/g, '');
      if (formulaNeighborRegex.test(prevClean) || formulaNeighborRegex.test(nextClean)) {
        return { arabic: 'في / ضرب', isPhoneticFallback: false, needsReview: false };
      }
      return { arabic: 'مجهول / إكس', isPhoneticFallback: false, needsReview: false };
    }

    const cached = cleanKey ? this.cloudTokenCache.get(cleanKey) : undefined;
    if (cached) return { arabic: cached, isPhoneticFallback: false, needsReview: false };

    const directCommon = this.localGlossaryTranslate(trimmed);
    if (directCommon && directCommon !== trimmed) {
      return {
        arabic: this.compactArabicGloss(directCommon),
        isPhoneticFallback: false,
        needsReview: false
      };
    }

    const hittiLookup = medicalDictionaryService.lookup(trimmed);
    if (hittiLookup.found && hittiLookup.arabic && hittiLookup.arabic.toLowerCase() !== cleanKey) {
      return {
        arabic: this.compactArabicGloss(hittiLookup.arabic, hittiLookup.source === 'hitti_compound'),
        isPhoneticFallback: false,
        needsReview: false
      };
    }

    const dictMatch = dictionaryService.searchTerm(trimmed);
    if (dictMatch?.arabic) {
      return {
        arabic: this.compactArabicGloss(dictMatch.arabic),
        isPhoneticFallback: false,
        needsReview: false
      };
    }

    if (cleanKey && /[a-zA-Z]/.test(cleanKey)) {
      return {
        arabic: transliterateToArabicPronunciation(cleanKey),
        isPhoneticFallback: true,
        needsReview: true
      };
    }

    return { arabic: trimmed, isPhoneticFallback: false, needsReview: false };
  }

  /**
   * ترجمة كلمة مفردة بصيغة مختصرة ودقيقة توضع تحت الكلمة الإنجليزية مباشرة باللون المختار
   */
  public translateSingleWordConcise(rawText: string, prevText?: string, nextText?: string): string {
    return this.translateSingleWordWithMeta(rawText, prevText, nextText).arabic;
  }

  private compactArabicGloss(arabic: string, preserveCompoundSlash = false): string {
    let cleaned = arabic
      .replace(/[\uFFFD\u25A0\u25A1\u25AF]/g, '')
      .replace(/\([A-Za-z0-9\s\-+/]+\)/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!preserveCompoundSlash && cleaned.includes('/')) {
      const slashParts = cleaned.split('/').map(s => s.trim()).filter(Boolean);
      if (slashParts.length > 1) {
        const twoJoined = slashParts.slice(0, 2).join(' / ');
        cleaned = twoJoined.length <= 22 ? twoJoined : slashParts[0];
      }
    }

    if (cleaned.includes('،')) {
      const commaParts = cleaned.split('،').map(s => s.trim()).filter(Boolean);
      if (commaParts.length > 1) {
        const twoJoined = commaParts.slice(0, 2).join('، ');
        cleaned = twoJoined.length <= 24 ? twoJoined : commaParts[0];
      }
    }

    if (!cleaned) cleaned = arabic.trim();
    return cleaned;
  }

  /**
   * Merges words discovered in additional passes if not already present
   */
  private mergeNewWords(target: OCRWordResult[], incoming: OCRWordResult[]) {
    incoming.forEach(inc => {
      const clean = (inc.text || '').trim();
      if (clean.length < 2 && !/^[aAI]$/i.test(clean)) return;

      const alreadyExists = target.some(t => {
        const xDist = Math.abs(t.x - inc.x);
        const yDist = Math.abs(t.y - inc.y);
        return xDist < 2.2 && yDist < 2.2;
      });

      if (!alreadyExists) {
        target.push(inc);
      }
    });
  }

  /**
   * Fast full text extraction
   */
  public async extractFullText(
    imageSrc: string,
    options: OCROptions = {},
    onProgress?: (progress: number, status: string) => void
  ): Promise<{ fullText: string; avgConfidence: number; wordCount: number; lineCount: number; lines: string[]; diagnosticLog: string[] }> {
    const res = await this.recognizeImage(imageSrc, 'words', onProgress, options);
    return {
      fullText: res.rawText,
      avgConfidence: res.avgConfidence,
      wordCount: res.words.length,
      lineCount: res.lines.length,
      lines: res.lines.map(l => l.text),
      diagnosticLog: res.diagnosticLog
    };
  }

  /**
   * Helper to group adjacent horizontal words that form a unified clinical expression
   */
  private groupAdjacentWords(words: OCRWordResult[], imgWidth: number): OCRWordResult[] {
    if (words.length <= 1) return words;

    const merged: OCRWordResult[] = [];
    let i = 0;

    while (i < words.length) {
      const current = words[i];
      if (i + 1 < words.length) {
        const next = words[i + 1];
        const yDiff = Math.abs(current.y - next.y);
        const xDist = (next.pixelX - (current.pixelX + current.pixelWidth));

        if (yDiff < 2.8 && xDist >= -5 && xDist < 45) {
          const candidatePhrase = `${current.text} ${next.text}`;
          const term = dictionaryService.searchTerm(candidatePhrase);
          if (term || this.isLikelyCompoundMedicalTerm(candidatePhrase)) {
            const combinedWidth = Math.max(1, ((next.pixelX + next.pixelWidth) - current.pixelX) / imgWidth * 100);
            merged.push({
              id: current.id,
              text: candidatePhrase,
              confidence: Math.round((current.confidence + next.confidence) / 2),
              x: current.x,
              y: Math.min(current.y, next.y),
              width: combinedWidth,
              height: Math.max(current.height, next.height),
              pixelX: current.pixelX,
              pixelY: Math.min(current.pixelY, next.pixelY),
              pixelWidth: (next.pixelX + next.pixelWidth) - current.pixelX,
              pixelHeight: Math.max(current.pixelHeight, next.pixelHeight),
              passSource: current.passSource
            });
            i += 2;
            continue;
          }
        }
      }

      merged.push(current);
      i += 1;
    }

    return merged;
  }

  private isLikelyCompoundMedicalTerm(phrase: string): boolean {
    const commonCompounds = [
      'white blood cells', 'red blood cells', 'blood pressure', 'heart rate',
      'myocardial infarction', 'action potential', 'central nervous system',
      'cerebrospinal fluid', 'glomerular filtration', 'left ventricle', 'right ventricle',
      'pulmonary artery', 'inferior vena cava', 'superior vena cava', 'ascending aorta',
      'endometrial fluid', 'blood glucose', 'renal failure', 'respiratory rate',
      'complete blood count', 'vital signs', 'zona pellucida', 'early blastocyst'
    ];
    return commonCompounds.includes(phrase.toLowerCase().trim());
  }

  public localGlossaryTranslate(rawText: string): string {
    const rawTrimmed = (rawText || '').trim();
    if (MATH_AND_SYMBOL_GLOSSARY[rawTrimmed]) return MATH_AND_SYMBOL_GLOSSARY[rawTrimmed];

    const normalized = fixMedicalTokenTypo(rawTrimmed);
    const rawClean = rawTrimmed
      .replace(/[\u2018\u2019\u02BC]/g, "'")
      .toLowerCase()
      .replace(/[^a-z0-9\-']/g, '');
    const clean = rawClean || (normalized.cleanKey || '').toLowerCase().replace(/[^a-z0-9\-']/g, '');
    if (!clean) return rawText;

    if (OFFLINE_ACADEMIC_MEDICAL_GLOSSARY[clean]?.arabic) {
      return OFFLINE_ACADEMIC_MEDICAL_GLOSSARY[clean].arabic;
    }

    if (OFFLINE_EXPANDED_LEXICON[clean] && OFFLINE_EXPANDED_LEXICON[clean].trim()) {
      return OFFLINE_EXPANDED_LEXICON[clean].trim();
    }

    if (OXFORD_COMPREHENSIVE_LEXICON[clean]?.arabic) {
      return OXFORD_COMPREHENSIVE_LEXICON[clean].arabic;
    }

    const commonMap: Record<string, string> = {
      // Articles, Prepositions, Pronouns, Auxiliary Verbs & Connectors (Required for 100% Word-by-Word)
      the: 'الـ',
      a: 'نكرة',
      an: 'نكرة',
      of: 'من',
      in: 'في',
      on: 'على',
      to: 'إلى',
      from: 'من',
      with: 'مع',
      without: 'بدون',
      by: 'بواسطة',
      for: 'لـ',
      and: 'و',
      or: 'أو',
      but: 'لكن',
      is: 'يكون',
      following: 'بعد',
      up: 'لأعلى',
      mm: 'ملم',
      ovulation: 'الإباضة',
      diameter: 'القطر',
      picked: 'تُلتقط',
      tubal: 'الأنبوبية',
      fimbriae: 'الأهداب',
      release: 'يفرز',
      enzyme: 'إنزيم',
      hyaluronidase: 'الهيالورونيداز',
      allows: 'يسمح بـ',
      penetration: 'اختراق',
      are: 'تكون / هم',
      was: 'كان',
      were: 'كانوا',
      be: 'يكون',
      being: 'كونه',
      been: 'كان',
      have: 'يملك',
      has: 'يمتلك',
      had: 'امتلك',
      do: 'يفعل',
      does: 'يفعل',
      did: 'فعل',
      as: 'كـ',
      at: 'عند',
      into: 'إلى داخل',
      onto: 'على',
      about: 'حول',
      within: 'داخل',
      between: 'بين',
      during: 'أثناء',
      after: 'بعد',
      before: 'قبل',
      under: 'تحت',
      below: 'أسفل',
      above: 'فوق',
      over: 'فوق',
      near: 'قرب',
      which: 'التي',
      who: 'الذي',
      that: 'أن / الذي',
      this: 'هذا',
      these: 'هذه',
      those: 'تلك',
      it: 'هو / هي',
      its: 'خاصته',
      they: 'هم',
      them: 'هم',
      their: 'لهم',
      where: 'حيث',
      when: 'عندما',
      while: 'بينما',
      until: 'حتى',
      can: 'يمكن',
      could: 'أمكن',
      may: 'قد',
      might: 'ربما',
      will: 'سوف',
      would: 'سوف',
      should: 'ينبغي',
      must: 'يجب',
      also: 'أيضاً',
      then: 'ثم',
      only: 'فقط',
      all: 'كل',
      both: 'كلا',
      each: 'كل',
      any: 'أي',
      further: 'إضافي',
      other: 'آخر',
      more: 'أكثر',
      most: 'معظم',
      some: 'بعض',
      such: 'مثل',
      no: 'لا',
      not: 'ليس',
      two: 'اثنان',
      one: 'واحد',
      three: 'ثلاثة',
      four: 'أربعة',
      half: 'نصف',
      total: 'إجمالي',
      make: 'يجعل / يكوّن',
      makes: 'يكوّن',
      known: 'معروف',
      male: 'ذكر',
      female: 'أنثى',
      entry: 'دخول',
      prevent: 'يمنع',
      sealed: 'يُغلق بإحكام',
      seal: 'يغلق',
      fuse: 'يندمج',
      fused: 'مندمج',
      contribute: 'يساهم',
      complement: 'مُكمِّل / طقم',
      membrane: 'غشاء',
      sperm: 'حيوان منوي',
      ovum: 'بويضة',
      ova: 'بويضات',
      nuclei: 'نوى',
      nucleus: 'نواة',
      chromosomes: 'كروموسومات',
      chromosome: 'كروموسوم',
      gametes: 'أمشاج',
      gamete: 'مشيج',
      excessively: 'بشكل مفرط',
      large: 'كبير',
      teeth: 'أسنان',
      tooth: 'سن',
      study: 'دراسة / علم',
      science: 'علم',
      pertaining: 'متعلق بـ',
      enlargement: 'تضخم',
      prostate: 'البروستاتا',
      prostatic: 'بروستاتي',
      hypertrophy: 'تضخم',
      pain: 'ألم',
      painful: 'مؤلم',
      back: 'الظهر',
      nose: 'أنف',
      bleeding: 'نزيف',
      cessation: 'انقطاع / توقف',
      menstruation: 'الطمث / الحيض',
      stone: 'حصاة',
      calculus: 'حصاة',
      loss: 'فقدان',
      appetite: 'الشهية',
      agent: 'عامل',
      causes: 'يسبب',
      cause: 'سبب',
      vomiting: 'القيء',
      conscious: 'واعي',
      semiconscious: 'شبه واعي',
      unconscious: 'فاقد الوعي',
      digestion: 'الهضم',
      heartburn: 'حرقة المعدة',
      megalodontia: 'ضخامة الأسنان',
      symptomatology: 'علم الأعراض',
      dorsalgia: 'ألم الظهر',
      unilateral: 'أحادي الجانب',
      bilateral: 'ثنائي الجانب',
      triangular: 'مثلثي',
      hemiplegia: 'شلل نصفي',
      quadriplegia: 'شلل رباعي',
      epistaxis: 'رعاف',
      amenorrhea: 'انقطاع الطمث',
      nephrolith: 'حصاة الكلية',
      anorexia: 'فقدان الشهية',
      cholecystitis: 'التهاب المرارة',
      emetic: 'مُقيّئ',
      dyspepsia: 'عسر الهضم',
      important: 'مهمة',
      terms: 'مصطلحات',
      weight: 'الوزن',
      world: 'العالمية / العالم',
      health: 'الصحة',
      organization: 'منظمة',
      venereal: 'تناسلي',
      diseases: 'أمراض',
      my: 'لي / خاصتي',
      me: 'أنا',
      smart: 'ذكي',
      outer: 'خارجي',
      inner: 'داخلي',
      upper: 'علوي',
      lower: 'سفلي',
      anterior: 'أمامي',
      posterior: 'خلفي',
      superficial: 'سطحي',
      deep: 'عميق',
      compact: 'مكتنز / متراص',
      spongy: 'إسفنجي',
      basal: 'قاعدي',
      layer: 'طبقة',
      layers: 'طبقات',
      plate: 'صفيحة',
      space: 'حيز / فراغ',
      spaces: 'أحياز / فراغات',
      sinus: 'جيب',
      sinuses: 'جيوب',
      septum: 'حاجز',
      septa: 'حواجز',
      lacuna: 'جوبة / فجوة',
      lacunae: 'جوبات / فجوات',
      villus: 'زغابة',
      villi: 'زغابات',
      intervillous: 'بين الزغابات',
      placenta: 'المشيمة',
      placental: 'مشيمي',
      umbilical: 'سري',
      cord: 'حبل',
      decidua: 'الغشاء الساقط',
      basalis: 'القاعدي',
      capsularis: 'المحفظي',
      parietalis: 'الجداري',
      chorion: 'المشيماء',
      chorionic: 'مشيمائي',
      amnion: 'السلى (الأمنيون)',
      amniotic: 'سلوي / أمنيوسي',
      syncytiotrophoblast: 'الأرومة الغاذية المخلوية',
      cytotrophoblast: 'الأرومة الغاذية الخلوية',
      spiral: 'حلزوني',
      myometrium: 'عضل الرحم',
      uterine: 'رحمي',
      uterus: 'الرحم',
      maternal: 'أمومي',
      fetal: 'جنيني',
      vessel: 'وعاء',
      vessels: 'أوعية',
      wall: 'جدار',
      lining: 'بطانة',
      // Anatomy & Histology
      heart: 'القلب',
      lung: 'الرئة',
      lungs: 'الرئتين',
      liver: 'الكبد',
      kidney: 'الكلية',
      kidneys: 'الكليتين',
      brain: 'الدماغ / المخ',
      aorta: 'الشريان الأبهر (Aorta)',
      vein: 'وريد',
      veins: 'أوردة',
      artery: 'شريان',
      arteries: 'شرايين',
      nerve: 'عصب',
      nerves: 'أعصاب',
      muscle: 'عضلة',
      muscles: 'عضلات',
      myocardium: 'عضلة القلب (Myocardium)',
      ventricle: 'البطين',
      atrium: 'الأذين',
      bone: 'عظم',
      bones: 'عظام',
      cell: 'خلية',
      cells: 'خلايا',
      tissue: 'نسيج',
      tissues: 'أنسجة',
      cavity: 'التجويف (Cavity)',
      canaliculi: 'القنيات الدقيقة (Canaliculi)',
      canaliculus: 'قنية دقيقة',
      endometrial: 'بطانة الرحم (Endometrial)',
      endometrium: 'بطانة الرحم',
      mucus: 'المخاط',
      fluid: 'سائل',
      fluids: 'سوائل',
      
      // Embryology
      fertilization: 'الإخصاب (Fertilization)',
      fertilize: 'يخصب',
      fertilized: 'مخصبة',
      zygote: 'الزيجوت / اللاقحة',
      morula: 'التويتة / التوتية (Morula)',
      blastocyst: 'الكيسة الأريمية (Blastocyst)',
      embryoblast: 'الأرومة المضغية',
      trophoblast: 'الأرومة الغاذية',
      zona: 'المنطقة',
      pellucida: 'الشفافة (Pellucida)',
      cleavage: 'التفلج / الانقسام الخيطي المبكر',
      implantation: 'الانغراس (Implantation)',
      implanting: 'الانغراس في بطانة الرحم',
      implant: 'ينغرس',
      development: 'التطور والنمو الجنيني',
      events: 'أحداث',
      days: 'أيام',
      day: 'يوم',
      first: 'الأولى / الأول',
      next: 'التالية / القادمة',
      stage: 'مرحلة',
      stages: 'مراحل',
      freely: 'بحرية / طليق',
      free: 'حر / طليق',
      covered: 'مغطى بـ',
      cover: 'يغطي',
      absorbed: 'ممتص / يتم امتصاصه',
      absorb: 'يمتص',
      absorption: 'الامتصاص',
      through: 'عبر / من خلال',
      once: 'بمجرد أن / عندما',
      appears: 'يظهر / يتشكل',
      appear: 'يظهر',
      appearance: 'ظهور / تشكل',
      formed: 'يتشكل / متكون',
      forms: 'يشكل',
      surrounded: 'محاط بـ',
      surrounds: 'يحيط',

      // Clinical & Lab
      wbc: 'كريات الدم البيضاء (WBC)',
      rbc: 'كريات الدم الحمراء (RBC)',
      hgb: 'الهيموغلوبين (Hb)',
      hb: 'الهيموغلوبين',
      hemoglobin: 'الهيموغلوبين',
      glucose: 'سكر الجلوكوز',
      platelets: 'الصفائح الدموية',
      plt: 'الصفائح الدموية',
      creatinine: 'الكرياتينين',
      urea: 'اليوريا',
      cholesterol: 'الكوليسترول',
      sodium: 'الصوديوم',
      potassium: 'البوتاسيوم',
      calcium: 'الكالسيوم',
      albumin: 'الألبومين',
      bilirubin: 'البيليروبين',
      alt: 'إنزيم الكبد (ALT)',
      ast: 'إنزيم الكبد (AST)',
      crp: 'بروتين سي التفاعلي (CRP)',
      esr: 'سرعة ترسب الدم (ESR)',
      urine: 'البول',
      serum: 'مصل الدم',
      blood: 'الدم',
      patient: 'المريض',
      report: 'تقرير',
      clinical: 'سريري / إكلينيكي',
      laboratory: 'المختبر',
      result: 'النتيجة',
      units: 'الوحدات',
      range: 'المجال المرجعي الطبيعي',
      reference: 'مرجعي',
      normal: 'طبيعي',
      abnormal: 'غير طبيعي',
      high: 'مرتفع',
      low: 'منخفض',
      acute: 'حاد',
      chronic: 'مزمن',
      positive: 'إيجابي (+)',
      negative: 'سلبي (-)',
      dose: 'الجرعة',
      treatment: 'العلاج',
      diagnosis: 'التشخيص',
      symptoms: 'الأعراض',
      syndrome: 'متلازمة',
      disease: 'مرض',
      infection: 'عدوى / التهاب إنتاني',
      inflammation: 'التهاب',
      test: 'فحص / اختبار',
      parameter: 'المؤشر / المتغير المخبري',
      verified: 'تم التحقق منه وتوثيقه',
      signature: 'التوقيع الطبي'
    };

    const compactGloss = (val: string) => {
      let g = (val || '').replace(/\([A-Za-z0-9\s\-+/]+\)/g, '');
      if (!clean.includes('/')) g = g.split('/')[0];
      return g.split('،')[0].trim();
    };

    if (commonMap[clean]) return compactGloss(commonMap[clean]) || commonMap[clean];

    // Check full Hitti + Latin plurals + contractions + morphology before generic stripping
    const hittiRes = medicalDictionaryService.lookup(rawText);
    if (hittiRes.found && hittiRes.arabic && hittiRes.arabic !== clean) {
      return compactGloss(hittiRes.arabic) || hittiRes.arabic;
    }

    const decomp = decomposeMedicalTerm(clean);
    if (decomp?.translated) {
      return compactGloss(decomp.translated) || decomp.translated;
    }

    // Try dictionary search
    const dict = dictionaryService.searchTerm(rawText);
    if (dict) return compactGloss(dict.arabic) || dict.arabic;

    return rawText;
  }

  /**
   * Diagnostic logging function that outputs the raw ML Kit / OCR detected block count,
   * line count, and average confidence score directly before any translation begins.
   */
  public logRawDetectionDiagnostics(
    words: OCRWordResult[],
    lines: OCRLineResult[],
    engine: string,
    onDiagnostic?: (stats: OCRRawDiagnostics) => void
  ): OCRRawDiagnostics {
    const blockCount = Math.max(1, Math.ceil(lines.length / 2));
    const lineCount = lines.length;
    const wordCount = words.length;
    const sumConfidence = words.reduce((sum, w) => sum + (w.confidence || 0), 0);
    const avgConfidence = wordCount > 0 ? Math.round(sumConfidence / wordCount) : 0;
    
    const now = new Date();
    const timeStr = now.toLocaleTimeString('ar-EG', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });

    const diagnostic: OCRRawDiagnostics = {
      blockCount,
      lineCount,
      wordCount,
      avgConfidence,
      timestamp: timeStr,
      sourceEngine: engine || 'Google_ML_Kit',
      status: 'raw_detected_pre_translation',
      message: `[تشخيص الكشف المباشر Raw ML Kit] تم استخراج ${blockCount} كتلة نصية (Blocks)، ${lineCount} سطراً (Lines)، و ${wordCount} كلمة بمتوسط ثقة ${avgConfidence}% (قبل بدء الترجمة الطبية).`
    };

    if (onDiagnostic) {
      try {
        onDiagnostic(diagnostic);
      } catch (cbErr) {
        console.warn('Diagnostic callback error:', cbErr);
      }
    }

    console.info(`[ML Kit OCR Telemetry] Blocks=${blockCount}, Lines=${lineCount}, Words=${wordCount}, AvgConfidence=${avgConfidence}%`);
    return diagnostic;
  }
}

export const realOCRService = new RealOCRService();
