import * as pdfjsLib from 'pdfjs-dist';
import type { OCRWordResult } from './RealOCRService';
import { cleanExtractedMedicalText } from '../translation/textCleaner';
import { memoryManager } from '../device/MemoryManager';

export interface NormalizedBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfExtractedPageData {
  pageNumber: number;
  imageDataUrl: string;
  renderWidth: number;
  renderHeight: number;
  originalText: string;
  vectorWords: OCRWordResult[];
  arabicBoxes: NormalizedBox[];
  totalTextItems: number;
  arabicCharCount: number;
  isArabicPage: boolean;
}

function isOverlapWord(a: OCRWordResult, b: OCRWordResult): boolean {
  const padX = 0.6;
  const padY = 0.6;
  const ax2 = a.x + a.width + padX;
  const ay2 = a.y + a.height + padY;
  const bx2 = b.x + b.width + padX;
  const by2 = b.y + b.height + padY;

  const ix1 = Math.max(a.x - padX, b.x - padX);
  const iy1 = Math.max(a.y - padY, b.y - padY);
  const ix2 = Math.min(ax2, bx2);
  const iy2 = Math.min(ay2, by2);

  if (ix2 > ix1 && iy2 > iy1) {
    const interArea = (ix2 - ix1) * (iy2 - iy1);
    const minArea = Math.max(0.01, Math.min(a.width * a.height, b.width * b.height));
    if (interArea / minArea > 0.15) return true;
  }

  const aCy = a.y + a.height / 2;
  const bCy = b.y + b.height / 2;
  const sameRow = Math.abs(aCy - bCy) <= Math.max(a.height, b.height, 1.8);
  if (sameRow) {
    const aText = (a.text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const bText = (b.text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (
      aText.length >= 3 &&
      bText.length >= 2 &&
      (aText.includes(bText) || bText.includes(aText)) &&
      Math.abs(a.x - b.x) < Math.max(a.width, b.width, 8) + 3
    ) {
      return true;
    }
  }

  return Math.abs(a.x - b.x) < 1.8 && Math.abs(a.y - b.y) < 1.8;
}

/**
 * يستخرج صورة الصفحة الأصلية بدقة عالية (دون تغيير أي رسم أو تخطيط) مع إحداثيات كل كلمة إنجليزية/لاتينية من طبقة النص في PDF
 */
export async function extractPdfPageVisualAndWords(
  page: any,
  pageNumber: number,
  options?: { renderScaleMax?: number; jpegQuality?: number }
): Promise<PdfExtractedPageData> {
  const baseViewport = page.getViewport({ scale: 1.0 });
  const maxBaseDim = Math.max(baseViewport.width || 1, baseViewport.height || 1);
  const maxScale = options?.renderScaleMax ?? 2.2;
  const targetPixels = options?.renderScaleMax && options.renderScaleMax < 1.8 ? 1200 : 1650;
  const renderScale = Math.min(maxScale, Math.max(1.2, targetPixels / maxBaseDim));
  const renderViewport = page.getViewport({ scale: renderScale });

  let canvas: HTMLCanvasElement | null = null;
  let imageDataUrl = '';
  const renderWidth = Math.max(100, Math.round(renderViewport.width));
  const renderHeight = Math.max(100, Math.round(renderViewport.height));

  try {
    canvas = document.createElement('canvas');
    canvas.width = renderWidth;
    canvas.height = renderHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, renderWidth, renderHeight);
      await page.render({ canvasContext: ctx, viewport: renderViewport, canvas }).promise;
      imageDataUrl = canvas.toDataURL('image/jpeg', options?.jpegQuality ?? 0.91);
    }
  } finally {
    if (canvas) {
      memoryManager.releaseCanvas(canvas);
    }
  }

  const textContent = await page.getTextContent();
  const items: any[] = Array.isArray(textContent?.items) ? textContent.items : [];

  const vectorWords: OCRWordResult[] = [];
  const arabicBoxes: NormalizedBox[] = [];
  const lineBuckets: { y: number; parts: { x: number; text: string }[] }[] = [];
  let wordId = 1;
  let arabicCharCount = 0;
  let totalNonEmptyItems = 0;

  const optionLetterMap: Record<string, string> = { a: 'أ', b: 'ب', c: 'ج', d: 'د' };

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const rawStr = typeof item?.str === 'string' ? item.str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '') : '';
    if (!rawStr || !rawStr.trim()) continue;
    totalNonEmptyItems++;

    // تجاهل معرفات العارض المؤقتة فقط مع الحفاظ التام على الكسور والأرقام والمعادلات مثل 1/2
    const trimmedItem = rawStr.trim();
    if (/^<?DOC-[A-Za-z0-9_.-]+>?$/i.test(trimmedItem)) {
      continue;
    }

    const tx = pdfjsLib.Util.transform(baseViewport.transform, item.transform);
    const originX = tx[4];
    const baselineY = tx[5];
    const unitScale = Math.hypot(baseViewport.transform[0], baseViewport.transform[1]) || 1;
    const fontHeight = Math.max(
      7,
      Math.hypot(tx[2], tx[3]) || Math.abs(item.height || 0) * unitScale || 12
    );
    const itemWidth = Math.max(4, Math.abs(item.width || 0) * unitScale || trimmedItem.length * fontHeight * 0.48);
    const topY = baselineY - fontHeight * 0.85;

    const pctItemX = Math.max(0, Math.min(99, (originX / baseViewport.width) * 100));
    const pctItemW = Math.max(0.8, Math.min(100 - pctItemX, (itemWidth / baseViewport.width) * 100));
    const pctItemY = Math.max(0, Math.min(98.5, (topY / baseViewport.height) * 100));
    const pctItemH = Math.max(1.0, Math.min(14, ((fontHeight * 1.1) / baseViewport.height) * 100));

    // تتبع مربعات النصوص العربية والعلامات المائية حتى لا يقرأها OCR الإنجليزي كحروف لاتينية مشوهة
    const arMatches = rawStr.match(/[\u0600-\u06FF\uFB50-\uFEFC]/g);
    if (arMatches && arMatches.length > 0) {
      arabicCharCount += arMatches.length;
      arabicBoxes.push({
        x: Math.max(0, pctItemX - 1.2),
        y: Math.max(0, pctItemY - 1.0),
        width: Math.min(100, pctItemW + 2.4),
        height: Math.min(100, pctItemH + 2.0)
      });
    }

    // تجميع الأسطر وفق الإحداثي الرأسي للحفاظ على الترتيب الطبيعي للنص
    let bucket = lineBuckets.find(b => Math.abs(b.y - pctItemY) < Math.max(1.1, pctItemH * 0.65));
    if (!bucket) {
      bucket = { y: pctItemY, parts: [] };
      lineBuckets.push(bucket);
    }
    bucket.parts.push({ x: originX, text: rawStr });

    // تفكيك العنصر إلى كلمات إنجليزية/لاتينية ورموز حسابية مع الحفاظ التام على الأصل حرفياً
    const tokenRegex = /([A-Za-z][A-Za-z0-9'’\-]*|<=|>=|!=|==|=>|->|<->|[=+×÷<>≤≥≠≈±%°√∑∞−])/g;
    const totalLen = Math.max(1, rawStr.length);
    let match: RegExpExecArray | null;

    while ((match = tokenRegex.exec(rawStr)) !== null) {
      const tokenStr = match[1];
      if (!tokenStr) continue;
      if (/^DOC-/i.test(tokenStr)) continue;

      const startRatio = match.index / totalLen;
      const lenRatio = tokenStr.length / totalLen;

      const wordX = originX + startRatio * itemWidth;
      const wordW = Math.max(4, lenRatio * itemWidth);

      const pctX = Math.max(0, Math.min(99, (wordX / baseViewport.width) * 100));
      const pctW = Math.max(0.6, Math.min(99 - pctX, (wordW / baseViewport.width) * 100));

      const displayWord = tokenStr;

      // تمييز رموز الخيارات (a) / b) / c) / d)) أو الإجابات (2. b / 4. a) عن أداة النكرة 'a'
      let overrideArabic: string | undefined;
      if (tokenStr.length === 1 && /^[a-dA-D]$/.test(tokenStr)) {
        const nextChar = rawStr[match.index + 1] || '';
        const beforeSlice = rawStr.slice(Math.max(0, match.index - 6), match.index);
        const prevItemStr = idx > 0 && typeof items[idx - 1]?.str === 'string' ? items[idx - 1].str.trim() : '';
        const isChoice =
          nextChar === ')' ||
          /\d+\.\s*$/.test(beforeSlice) ||
          (/^\d+\.?$/.test(prevItemStr) && trimmedItem === tokenStr);
        if (isChoice) {
          overrideArabic = optionLetterMap[tokenStr.toLowerCase()];
        }
      }

      vectorWords.push({
        id: wordId++,
        text: displayWord,
        confidence: 99,
        x: pctX,
        y: pctItemY,
        width: pctW,
        height: pctItemH,
        pixelX: Math.round((pctX / 100) * renderWidth),
        pixelY: Math.round((pctItemY / 100) * renderHeight),
        pixelWidth: Math.round((pctW / 100) * renderWidth),
        pixelHeight: Math.round((pctHFrom(pctItemH) / 100) * renderHeight),
        overrideArabic,
        passSource: 'PDF Vector Text Layer'
      });
    }
  }

  lineBuckets.sort((a, b) => a.y - b.y);
  const rawJoinedLines = lineBuckets
    .map(b =>
      b.parts
        .sort((p1, p2) => p1.x - p2.x)
        .map(p => p.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .join('\n');

  const isArabicPage = vectorWords.length <= 3 && (arabicCharCount >= 12 || totalNonEmptyItems >= 15);
  const cleanedEn = cleanExtractedMedicalText(rawJoinedLines, 'en');
  const cleanedAr = cleanExtractedMedicalText(rawJoinedLines, 'ar');
  const originalText =
    cleanedEn ||
    (isArabicPage
      ? cleanedAr || `[الصفحة ${pageNumber}: صفحة غلاف/محتوى عربي محفوظة كما هي دون تغيير الأصل]`
      : `[الصفحة ${pageNumber}]`);

  return {
    pageNumber,
    imageDataUrl,
    renderWidth,
    renderHeight,
    originalText,
    vectorWords,
    arabicBoxes,
    totalTextItems: totalNonEmptyItems,
    arabicCharCount,
    isArabicPage
  };
}

function pctHFrom(val: number): number {
  return val;
}

/**
 * يدمج الكلمات المكتشفة بواسطة OCR (مثل التسميات داخل الرسومات والصور التوضيحية) مع كلمات طبقة النص دون تكرار أو طمس
 */
export function mergeVectorAndDiagramWords(
  vectorWords: OCRWordResult[],
  ocrWords: OCRWordResult[]
): OCRWordResult[] {
  if (!vectorWords || vectorWords.length === 0) return ocrWords || [];
  if (!ocrWords || ocrWords.length === 0) return vectorWords;

  const merged: OCRWordResult[] = [...vectorWords];
  let nextId = vectorWords.length + 1;

  for (const ow of ocrWords) {
    const clean = (ow.text || '').trim();
    if (!clean || !(/[A-Za-z]{2,}|^[aAIxX]$/.test(clean) || /^(<=|>=|!=|==|=>|->|<->|[=+×÷<>≤≥≠≈±%^√∑∞−])$/.test(clean))) continue;
    if (/^DOC-/i.test(clean)) continue;

    const overlapsVector = vectorWords.some(vw => isOverlapWord(vw, ow));
    if (!overlapsVector) {
      merged.push({
        ...ow,
        id: nextId++,
        passSource: ow.passSource || 'Diagram OCR Layer'
      });
    }
  }

  return merged.sort((a, b) => a.y - b.y || a.x - b.x);
}
