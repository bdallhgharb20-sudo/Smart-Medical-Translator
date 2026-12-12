import jsPDF from 'jspdf';
import JSZip from 'jszip';
import { TranslationResult, WordByWordBreakdown, LectureExplanation, LectureSummary, ImageAnnotationBox } from '../../types';
import { aiSettingsService, getArabicContrastStyle } from '../ai/AISettingsService';
import {
  buildPageInterlinearBands,
  layoutArabicBandSlots,
  loadImageElementAsync
} from '../layout/PdfInterlinearBandLayout';

import { isAndroidAppMode } from '../api/apiUrl';

export async function downloadBlobSmart(blob: Blob, filename: string): Promise<void> {
  if (typeof window !== 'undefined' && isAndroidAppMode()) {
    const saveNative = (window as any).AndroidNative?.saveBase64File;
    if (typeof saveNative === 'function' && typeof FileReader !== 'undefined') {
      try {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const res = String(reader.result || '');
            resolve(res.includes(',') ? res.split(',')[1] : res);
          };
          reader.onerror = () => reject(new Error('FileReader error'));
          reader.readAsDataURL(blob);
        });
        saveNative(filename, blob.type || 'application/octet-stream', base64);
        return;
      } catch {
        // Fallback to standard browser download below
      }
    }
  }
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export class ExportManager {
  /**
   * Export text as a downloadable .txt file
   */
  public static exportTextFile(content: string, filename: string = 'medical_translation.txt') {
    const safeName = filename.endsWith('.txt') ? filename : `${filename}.txt`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    void downloadBlobSmart(blob, safeName);
  }

  /**
   * Export annotated canvas to PNG / JPG
   */
  public static exportCanvasImage(canvas: HTMLCanvasElement, filename: string = 'annotated_medical_diagram.png', format: 'image/png' | 'image/jpeg' = 'image/png') {
    const dataUrl = canvas.toDataURL(format, 0.95);
    if (typeof window !== 'undefined' && isAndroidAppMode() && typeof (window as any).AndroidNative?.saveBase64File === 'function') {
      const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      (window as any).AndroidNative.saveBase64File(filename, format, b64);
      return;
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  /**
   * Generates a clinical educational PDF document with full Arabic RTL support via high-DPI Canvas rendering
   */
  public static exportEducationalPDF({
    title,
    originalText,
    translatedText,
    extractedTerms,
    explanation,
    summary
  }: {
    title: string;
    originalText?: string;
    translatedText?: string;
    extractedTerms?: { term: string; arabic: string; domain?: string }[];
    explanation?: string;
    summary?: string;
  }) {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    const safeFilename = `${(title || 'medical_document').replace(/[\\/:*?"<>|\s]+/g, '_')}_translation.pdf`;

    // Fallback for non-DOM environments
    if (typeof document === 'undefined') {
      doc.setFontSize(14);
      doc.text(title || 'Smart Medical Translator', 15, 20);
      if (originalText) doc.text(doc.splitTextToSize(originalText, 175), 15, 35);
      doc.save(safeFilename);
      return;
    }

    const PAGE_W = 1240;
    const PAGE_H = 1754;
    const MARGIN = 72;
    const CONTENT_W = PAGE_W - MARGIN * 2;

    const wrapParagraphLines = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] => {
      const lines: string[] = [];
      const paragraphs = text.split(/\r?\n/);
      for (const para of paragraphs) {
        const words = para.trim().split(/\s+/).filter(Boolean);
        if (words.length === 0) {
          lines.push('');
          continue;
        }
        let current = words[0];
        for (let i = 1; i < words.length; i++) {
          const candidate = `${current} ${words[i]}`;
          if (ctx.measureText(candidate).width <= maxWidth) {
            current = candidate;
          } else {
            lines.push(current);
            current = words[i];
          }
        }
        lines.push(current);
      }
      return lines;
    };

    const canvases: HTMLCanvasElement[] = [];

    const createPageCanvas = (pageNum: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; y: number } => {
      const canvas = document.createElement('canvas');
      canvas.width = PAGE_W;
      canvas.height = PAGE_H;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);

      // Top medical banner
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(0, 0, PAGE_W, 128);
      ctx.fillStyle = '#ffffff';
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.font = 'bold 34px Cairo, Arial, sans-serif';
      ctx.fillText('المترجم الطبي الذكي | Smart Medical Translator', PAGE_W - MARGIN, 62);
      ctx.font = '20px Cairo, Arial, sans-serif';
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(`تقرير تعليمي سريري • صفحة ${pageNum}`, PAGE_W - MARGIN, 102);

      canvases.push(canvas);
      return { canvas, ctx, y: 175 };
    };

    let pageState = createPageCanvas(1);

    const ensureSpace = (neededHeight: number) => {
      if (pageState.y + neededHeight > PAGE_H - 95) {
        pageState = createPageCanvas(canvases.length + 1);
      }
    };

    // Document Title & Date
    pageState.ctx.direction = 'rtl';
    pageState.ctx.textAlign = 'right';
    pageState.ctx.fillStyle = '#0f172a';
    pageState.ctx.font = 'bold 30px Cairo, Arial, sans-serif';
    for (const line of wrapParagraphLines(pageState.ctx, title || 'مستند طبي', CONTENT_W)) {
      ensureSpace(42);
      pageState.ctx.fillText(line, PAGE_W - MARGIN, pageState.y);
      pageState.y += 42;
    }

    pageState.ctx.fillStyle = '#64748b';
    pageState.ctx.font = '20px Cairo, Arial, sans-serif';
    pageState.ctx.fillText(`تاريخ التصدير: ${new Date().toLocaleDateString('ar-EG')}`, PAGE_W - MARGIN, pageState.y);
    pageState.y += 45;

    const renderSection = (
      heading: string,
      body: string,
      opts: { bg: string; headingColor: string; rtl: boolean }
    ) => {
      if (!body || !body.trim()) return;
      ensureSpace(95);

      // Section bar
      pageState.ctx.fillStyle = opts.bg;
      pageState.ctx.fillRect(MARGIN, pageState.y - 34, CONTENT_W, 48);
      pageState.ctx.fillStyle = opts.headingColor;
      pageState.ctx.direction = 'rtl';
      pageState.ctx.textAlign = 'right';
      pageState.ctx.font = 'bold 24px Cairo, Arial, sans-serif';
      pageState.ctx.fillText(heading, PAGE_W - MARGIN - 16, pageState.y);
      pageState.y += 46;

      // Body lines
      pageState.ctx.fillStyle = '#1e293b';
      pageState.ctx.direction = opts.rtl ? 'rtl' : 'ltr';
      pageState.ctx.textAlign = opts.rtl ? 'right' : 'left';
      pageState.ctx.font = '23px Cairo, Arial, sans-serif';
      const lines = wrapParagraphLines(pageState.ctx, body, CONTENT_W - 24);
      const xPos = opts.rtl ? PAGE_W - MARGIN - 12 : MARGIN + 12;

      for (const line of lines) {
        ensureSpace(38);
        pageState.ctx.direction = opts.rtl ? 'rtl' : 'ltr';
        pageState.ctx.textAlign = opts.rtl ? 'right' : 'left';
        pageState.ctx.fillStyle = '#1e293b';
        pageState.ctx.font = '23px Cairo, Arial, sans-serif';
        pageState.ctx.fillText(line, xPos, pageState.y);
        pageState.y += 36;
      }
      pageState.y += 26;
    };

    if (summary) {
      renderSection('الخلاصة السريرية (Summary)', summary, {
        bg: '#f0f9ff',
        headingColor: '#0369a1',
        rtl: true
      });
    }

    if (originalText) {
      renderSection('النص الطبي الأصلي (Original Source)', originalText, {
        bg: '#f1f5f9',
        headingColor: '#0f172a',
        rtl: /[\u0600-\u06FF]/.test(originalText.slice(0, 60))
      });
    }

    if (translatedText) {
      renderSection('الترجمة الطبية المعتمدة (Arabic Translation)', translatedText, {
        bg: '#eff6ff',
        headingColor: '#1d4ed8',
        rtl: true
      });
    }

    if (extractedTerms && extractedTerms.length > 0) {
      ensureSpace(95);
      pageState.ctx.fillStyle = '#fef2f2';
      pageState.ctx.fillRect(MARGIN, pageState.y - 34, CONTENT_W, 48);
      pageState.ctx.fillStyle = '#dc2626';
      pageState.ctx.direction = 'rtl';
      pageState.ctx.textAlign = 'right';
      pageState.ctx.font = 'bold 24px Cairo, Arial, sans-serif';
      pageState.ctx.fillText('أهم المصطلحات الطبية (Key Terminology)', PAGE_W - MARGIN - 16, pageState.y);
      pageState.y += 46;

      for (const t of extractedTerms) {
        const lineText = `• ${t.term}  ←  ${t.arabic}${t.domain ? ` [${t.domain}]` : ''}`;
        pageState.ctx.font = '22px Cairo, Arial, sans-serif';
        const wrapped = wrapParagraphLines(pageState.ctx, lineText, CONTENT_W - 24);
        for (const wl of wrapped) {
          ensureSpace(36);
          pageState.ctx.direction = 'rtl';
          pageState.ctx.textAlign = 'right';
          pageState.ctx.fillStyle = '#0f172a';
          pageState.ctx.font = '22px Cairo, Arial, sans-serif';
          pageState.ctx.fillText(wl, PAGE_W - MARGIN - 12, pageState.y);
          pageState.y += 34;
        }
      }
      pageState.y += 24;
    }

    if (explanation) {
      renderSection('الشرح العلمي والسريري (Clinical Explanation)', explanation, {
        bg: '#f0fdf4',
        headingColor: '#15803d',
        rtl: true
      });
    }

    // Add pages and footers to PDF
    canvases.forEach((canvas, idx) => {
      const ctx = canvas.getContext('2d')!;
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '18px Cairo, Arial, sans-serif';
      ctx.fillText(`المترجم الطبي الذكي • صفحة ${idx + 1} من ${canvases.length}`, PAGE_W / 2, PAGE_H - 36);

      if (idx > 0) doc.addPage();
      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      doc.addImage(dataUrl, 'JPEG', 0, 0, 210, 297);
      canvas.width = 0;
      canvas.height = 0;
    });

    void downloadBlobSmart(doc.output('blob'), safeFilename);
  }

  /**
   * Generates and downloads the complete Android Studio project as a .zip file
   */
  public static async exportAndroidProjectZip(files: { path: string; content: string }[], zipFilename: string = 'SmartMedicalTranslator_Android_Project.zip') {
    const zip = new JSZip();

    // Add each project file in its proper relative path
    files.forEach(file => {
      // Clean path if it has notes in parentheses like "(Project)"
      const cleanPath = file.path.replace(/\s*\(.*?\)/, '').trim();
      zip.file(cleanPath, file.content);
    });

    // Add settings.gradle.kts
    zip.file('settings.gradle.kts', `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "SmartMedicalTranslator"
include(":app")
`);

    // Add gradle.properties
    zip.file('gradle.properties', `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
android.enableJetifier=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`);

    // Add build instructions
    zip.file('README_HOW_TO_BUILD_APK.md', `# كيفية تجميع ملف الـ APK (Build APK Guide)

## الخطوة 1: فك ضغط هذا المجلد
قم بفك ضغط ملف الـ ZIP في أي مجلد على جهازك.

## الخطوة 2: الفتح في Android Studio
1. افتح برنامج Android Studio.
2. اختر Open واختر هذا المجلد.
3. انتظر انتهاء الـ Gradle Sync التلقائي.

## الخطوة 3: تجميع ملف APK بنقرة واحدة
من القائمة العلوية في Android Studio:
- اضغط على: Build > Build Bundle(s) / APK(s) > Build APK(s)
- سيتم إنشاء ملف الـ APK النهائي في المسار:
  app/build/outputs/apk/debug/app-debug.apk

## تجميع مباشر عبر سطر الأوامر (Terminal):
./gradlew assembleRelease
أو
./gradlew assembleDebug
`);

    const blob = await zip.generateAsync({ type: 'blob' });
    await downloadBlobSmart(blob, zipFilename);
  }

  /**
   * Export JSON data as a downloadable .json file
   */
  public static exportJsonFile(data: any, filename: string = 'diagnostic_report.json') {
    const jsonStr = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    const safeName = filename.endsWith('.json') ? filename : `${filename}.json`;
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    void downloadBlobSmart(blob, safeName);
  }

  private static loadImageElement(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('تعذر تحميل طبقة الصورة الأصلية للتصدير'));
      img.src = src;
    });
  }

  /**
   * Composites an original page/diagram image with its independent Red Interlinear / Arrow Translation Overlay Layer
   * while preserving the Original Image Layer 100% untouched.
   * Note: In Web runtime this generates multi-layer PDFs via jsPDF + Canvas; Android native uses iText 7 (PdfInterlinearTranslator.kt).
   */
  public static async exportLayeredPagesPDF({
    title,
    pages,
    includeAppendix = false,
    defaultColor,
    arabicFontSize,
    includeWordUnderlines = false,
    pageLoader,
    onExportProgress
  }: {
    title: string;
    pages: Array<{
      pageNumber: number;
      imageDataUrl?: string;
      annotations?: ImageAnnotationBox[];
      originalText?: string;
      translatedText?: string;
      explanation?: string;
      wordTokens?: { english: string; arabic: string; isMedicalTerm?: boolean }[];
    }>;
    includeAppendix?: boolean;
    defaultColor?: string;
    arabicFontSize?: number;
    includeWordUnderlines?: boolean;
    pageLoader?: (pageNumber: number) => Promise<{
      imageDataUrl?: string;
      annotations?: ImageAnnotationBox[];
      originalText?: string;
      translatedText?: string;
      explanation?: string;
      wordTokens?: { english: string; arabic: string; isMedicalTerm?: boolean }[];
    } | null>;
    onExportProgress?: (exported: number, total: number) => void;
  }): Promise<{ success: boolean; filename: string; pagesExported: number }> {
    const activePrefs = aiSettingsService.getPreferences();
    const resolvedColor = defaultColor || activePrefs.arabicColor || '#FF0000';
    const resolvedFontSize = arabicFontSize || activePrefs.arabicFontSize || 20;
    const safeFilename = `${(title || 'medical_layered').replace(/[\\/:*?"<>|\s]+/g, '_')}_layered.pdf`;
    const firstOrient: 'portrait' | 'landscape' = 'portrait';
    const doc = new jsPDF({
      orientation: firstOrient,
      unit: 'mm',
      format: 'a4'
    });

    if (typeof document === 'undefined' || !pages || pages.length === 0) {
      doc.setFontSize(13);
      doc.text(title || 'Smart Medical Translator - Layered Export', 15, 20);
      doc.save(safeFilename);
      return { success: true, filename: safeFilename, pagesExported: 1 };
    }

    let docHasFirstPage = false;

    const pushCanvasPageToPdf = (canvas: HTMLCanvasElement) => {
      const w = canvas.width;
      const h = canvas.height;
      const isLandscape = w > h;
      const longSideMm = 297;
      const pdfW = isLandscape ? longSideMm : Math.max(80, Math.round((w / h) * longSideMm * 10) / 10);
      const pdfH = isLandscape ? Math.max(80, Math.round((h / w) * longSideMm * 10) / 10) : longSideMm;

      if (!docHasFirstPage) {
        doc.deletePage(1);
        docHasFirstPage = true;
      }
      doc.addPage([pdfW, pdfH], isLandscape ? 'landscape' : 'portrait');
      const jpegData = canvas.toDataURL('image/jpeg', pages.length > 60 ? 0.82 : 0.93);
      doc.addImage(jpegData, 'JPEG', 0, 0, pdfW, pdfH);

      canvas.width = 0;
      canvas.height = 0;
    };

    for (let idx = 0; idx < pages.length; idx++) {
      let pageItem = pages[idx];
      if (!pageItem.imageDataUrl && pageLoader) {
        try {
          const hydrated = await pageLoader(pageItem.pageNumber);
          if (hydrated) {
            pageItem = { ...pageItem, ...hydrated };
          }
        } catch {
          // fall back to text layer if page image missing
        }
      }
      if (idx > 0 && idx % 4 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
      onExportProgress?.(idx + 1, pages.length);

      if (pageItem.imageDataUrl) {
        const baseImg = await loadImageElementAsync(pageItem.imageDataUrl);
        const natW = baseImg.naturalWidth || 1600;
        const natH = baseImg.naturalHeight || 1200;
        const visibleAnns = (pageItem.annotations || []).filter(a => a.visible !== false);

        const targetW = pages.length > 60 ? 1240 : 1480;
        const isLandscape = natW > natH;
        const maxOutPageH = isLandscape
          ? Math.max(800, Math.round(targetW * (natH / natW) * 1.45))
          : Math.round(targetW * 1.414);

        const hasCalloutStyle = visibleAnns.some(a => a.displayStyle === 'callout' || a.needsLeaderLine);

        if (!hasCalloutStyle && visibleAnns.length > 0) {
          // Adaptive Inter-Line Expansion Mode: preserve untouched original English row slices
          // and inject dedicated expanding whitespace strips underneath for collision-free Arabic translation.
          const { bands } = await buildPageInterlinearBands(pageItem.imageDataUrl, visibleAnns, {
            generateSliceDataUrls: false
          });

          const measureCanvas = document.createElement('canvas');
          const measureCtx = measureCanvas.getContext('2d');

          const createExpandedOutPage = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; y: number } => {
            const c = document.createElement('canvas');
            c.width = targetW;
            c.height = maxOutPageH;
            const cx = c.getContext('2d')!;
            cx.fillStyle = '#ffffff';
            cx.fillRect(0, 0, targetW, maxOutPageH);
            return { canvas: c, ctx: cx, y: 12 };
          };

          let outPage = createExpandedOutPage();

          for (const band of bands) {
            const destSliceH = Math.max(4, Math.round((band.srcHeight / natW) * targetW));
            const estimatedWordPxH = Math.max(
              11,
              Math.round(((band.avgWordHeightPct / 100) * natH / natW) * targetW)
            );

            const safeOverlayItems = band.isProtectedRegion
              ? band.items.filter(a => a.fitsInOriginalGap === true)
              : [];
            const safeOverlayIds = new Set(safeOverlayItems.map(a => a.id));
            const belowStripItems = band.isProtectedRegion
              ? band.items.filter(a => !safeOverlayIds.has(a.id))
              : band.items;

            const bandLayout = layoutArabicBandSlots(
              belowStripItems,
              targetW,
              resolvedFontSize,
              estimatedWordPxH,
              measureCtx
            );

            const neededTotalH = destSliceH + bandLayout.totalBandHeightPx;
            if (outPage.y > 24 && outPage.y + neededTotalH > maxOutPageH - 18) {
              pushCanvasPageToPdf(outPage.canvas);
              outPage = createExpandedOutPage();
            }

            // If an oversized protected figure is taller than an empty page, scale height proportionally to fit safely
            if (neededTotalH > maxOutPageH - 28 && outPage.y <= 24) {
              const singleCanvas = document.createElement('canvas');
              singleCanvas.width = targetW;
              singleCanvas.height = neededTotalH + 24;
              const sCtx = singleCanvas.getContext('2d')!;
              sCtx.fillStyle = '#ffffff';
              sCtx.fillRect(0, 0, singleCanvas.width, singleCanvas.height);
              outPage.canvas.width = 0;
              outPage.canvas.height = 0;
              outPage = { canvas: singleCanvas, ctx: sCtx, y: 12 };
            }

            const sliceTopY = outPage.y;
            const ctx = outPage.ctx;

            // 1. Draw untouched original PDF slice
            ctx.drawImage(baseImg, 0, band.srcY, natW, band.srcHeight, 0, sliceTopY, targetW, destSliceH);

            // 2. Render strictly smaller non-overlapping fixed labels only inside verified blank gaps of diagrams
            for (const ann of safeOverlayItems) {
              const gloss = (ann.arabicText || '').trim();
              if (!gloss) continue;
              ctx.save();
              const color = ann.color || resolvedColor;
              const contrast = getArabicContrastStyle(color, true);
              const wordPxH = ((ann.box.height / 100) * natH / natW) * targetW;
              const fontPx = Math.max(
                9,
                Math.min(Math.floor(wordPxH * 0.72), Math.round(resolvedFontSize * 0.58))
              );
              const calloutGlobalY = (ann.calloutPos.y / 100) * natH;
              const relY = sliceTopY + ((calloutGlobalY - band.srcY) / Math.max(1, band.srcHeight)) * destSliceH;
              const cx = (ann.calloutPos.x / 100) * targetW;
              ctx.font = `bold ${fontPx}px "Noto Sans Arabic", Cairo, Arial, sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.direction = 'rtl';
              if (contrast.isLight) {
                const w = ctx.measureText(gloss).width + 8;
                ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
                ctx.fillRect(cx - w / 2, relY - fontPx * 0.6, w, fontPx * 1.2);
              }
              ctx.fillStyle = color;
              ctx.fillText(gloss, cx, relY);
              ctx.restore();
            }

            outPage.y += destSliceH;

            // 3. Draw dedicated white strip directly below the English slice with expanded Arabic translations
            if (bandLayout.slots.length > 0 && bandLayout.totalBandHeightPx > 0) {
              const bandTopY = outPage.y;
              ctx.save();
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, bandTopY, targetW, bandLayout.totalBandHeightPx);

              // Subtle bottom separator line for clean row scanning
              ctx.strokeStyle = '#f1f5f9';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(24, bandTopY + bandLayout.totalBandHeightPx - 1);
              ctx.lineTo(targetW - 24, bandTopY + bandLayout.totalBandHeightPx - 1);
              ctx.stroke();

              const uiScale = targetW / 1240;
              for (const slot of bandLayout.slots) {
                const color = slot.ann.color || resolvedColor;
                const contrast = getArabicContrastStyle(color, false);
                const cx = (slot.centerXPct / 100) * targetW;
                const anchorX = (slot.anchorXPct / 100) * targetW;
                const cy =
                  bandTopY +
                  2 +
                  slot.subRow * bandLayout.subRowHeightPx +
                  bandLayout.subRowHeightPx / 2;

                // Subtle dotted leader guide tick only if wrapped to subRow > 0 or nudged
                if (slot.subRow > 0 || Math.abs(slot.centerXPct - slot.anchorXPct) > 2.8) {
                  ctx.save();
                  ctx.strokeStyle = color;
                  ctx.globalAlpha = 0.28;
                  ctx.lineWidth = Math.max(1, 1.2 * uiScale);
                  ctx.setLineDash([3, 3]);
                  ctx.beginPath();
                  ctx.moveTo(anchorX, bandTopY);
                  ctx.lineTo(cx, cy - bandLayout.effectiveFontPx * 0.55);
                  ctx.stroke();
                  ctx.restore();
                }

                ctx.font = `bold ${bandLayout.effectiveFontPx}px "Noto Sans Arabic", Cairo, Arial, sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.direction = 'rtl';

                if (contrast.isLight) {
                  const tw = ctx.measureText(slot.displayText).width + 12;
                  const th = Math.round(bandLayout.effectiveFontPx * 1.32);
                  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
                  ctx.beginPath();
                  ctx.roundRect(cx - tw / 2, cy - th / 2, tw, th, 4);
                  ctx.fill();
                }

                ctx.fillStyle = color;
                ctx.fillText(slot.displayText, cx, cy);
              }
              ctx.restore();
              outPage.y += bandLayout.totalBandHeightPx;
            }
          }

          measureCanvas.width = 0;
          measureCanvas.height = 0;
          pushCanvasPageToPdf(outPage.canvas);
        } else {
          // Fixed Diagram Callout Overlay Mode (leader lines + badges outside diagram boxes, fixed gaps kept smaller than original)
          const maxDim = pages.length > 60 ? 1500 : 2200;
          const scale = Math.min(maxDim / Math.max(natW, natH), Math.max(1, 1600 / Math.max(natW, natH)));
          const scaledW = Math.max(600, Math.round(natW * scale));
          const scaledH = Math.max(400, Math.round(natH * scale));

          const canvas = document.createElement('canvas');
          canvas.width = scaledW;
          canvas.height = scaledH;
          const ctx = canvas.getContext('2d')!;
          ctx.drawImage(baseImg, 0, 0, scaledW, scaledH);

          const uiScale = scaledW / 1100;

          for (const ann of visibleAnns) {
            const gloss = (ann.arabicText || '').trim();
            if (!gloss || gloss === ann.text.trim()) continue;

            const isInterlinear = ann.displayStyle === 'interlinear' && !ann.needsLeaderLine;
            if (isInterlinear && ann.fitsInOriginalGap === false) continue;

            ctx.save();
            const color = ann.color || resolvedColor;
            const contrast = getArabicContrastStyle(color, true);
            const bx = (ann.box.x / 100) * scaledW;
            const by = (ann.box.y / 100) * scaledH;
            const bw = (ann.box.width / 100) * scaledW;
            const bh = (ann.box.height / 100) * scaledH;
            const underlineY = by + bh;

            if (!isInterlinear || includeWordUnderlines) {
              ctx.strokeStyle = color;
              ctx.lineWidth = Math.max(1.8, 2.2 * uiScale);
              ctx.beginPath();
              ctx.moveTo(bx, underlineY);
              ctx.lineTo(bx + bw, underlineY);
              ctx.stroke();
            }

            let calloutX = (ann.calloutPos.x / 100) * scaledW;
            const calloutY = Math.max(10, Math.min(scaledH - 10, (ann.calloutPos.y / 100) * scaledH));

            if (isInterlinear) {
              const fontPx = Math.max(9, Math.min(Math.floor(bh * 0.72), Math.round(resolvedFontSize * 0.58 * uiScale)));
              ctx.font = `bold ${fontPx}px "Noto Sans Arabic", Cairo, Arial, sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.direction = 'rtl';
              const halfW = Math.min(scaledW * 0.18, ctx.measureText(gloss).width / 2 + 6);
              calloutX = Math.max(halfW + 4, Math.min(scaledW - halfW - 4, calloutX));

              if (contrast.isLight) {
                const bgW = ctx.measureText(gloss).width + 8;
                ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
                ctx.fillRect(calloutX - bgW / 2, calloutY - fontPx * 0.6, bgW, fontPx * 1.2);
              }
              ctx.fillStyle = color;
              ctx.fillText(gloss, calloutX, calloutY);
            } else {
              const originX = bx + bw / 2;
              const originY = by + bh / 2;
              ctx.strokeStyle = color;
              ctx.lineWidth = Math.max(1.8, 2.4 * uiScale);
              ctx.beginPath();
              ctx.moveTo(originX, originY);
              ctx.lineTo(calloutX, calloutY);
              ctx.stroke();

              ctx.fillStyle = color;
              ctx.beginPath();
              ctx.arc(originX, originY, Math.max(3, 4.2 * uiScale), 0, Math.PI * 2);
              ctx.fill();

              const fontPx = Math.max(12, Math.round(resolvedFontSize * 0.85 * uiScale));
              ctx.font = `bold ${fontPx}px "Noto Sans Arabic", Cairo, Arial, sans-serif`;
              ctx.direction = 'rtl';
              const metrics = ctx.measureText(gloss);
              const badgeW = metrics.width + Math.round(22 * uiScale);
              const badgeH = Math.round(fontPx * 1.7);

              ctx.fillStyle = contrast.isLight ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)';
              ctx.beginPath();
              ctx.roundRect(calloutX - badgeW / 2, calloutY - badgeH / 2, badgeW, badgeH, 6);
              ctx.fill();
              ctx.strokeStyle = color;
              ctx.lineWidth = Math.max(1.5, 1.8 * uiScale);
              ctx.stroke();

              ctx.fillStyle = color;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(gloss, calloutX, calloutY);
            }
            ctx.restore();
          }

          pushCanvasPageToPdf(canvas);
        }
      } else {
        // Digital text / DOCX / digital PDF: render Original Word Layer + Red Underline + Red Interlinear Arabic below each word
        const PAGE_W = 1240;
        const PAGE_H = 1754;
        const MARGIN = 68;
        const CONTENT_W = PAGE_W - MARGIN * 2;

        const createTextCanvas = (subLabel: string): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; y: number } => {
          const canvas = document.createElement('canvas');
          canvas.width = PAGE_W;
          canvas.height = PAGE_H;
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, PAGE_W, PAGE_H);

          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, PAGE_W, 84);
          ctx.fillStyle = '#ffffff';
          ctx.direction = 'rtl';
          ctx.textAlign = 'right';
          ctx.font = 'bold 26px Cairo, Arial, sans-serif';
          ctx.fillText(`${title || 'مستند طبي'} • ${subLabel}`, PAGE_W - MARGIN, 52);
          return { canvas, ctx, y: 140 };
        };

        let pageState = createTextCanvas(`صفحة ${pageItem.pageNumber} (الأصل + الترجمة الحمراء)`);

        const tokens =
          pageItem.wordTokens && pageItem.wordTokens.length > 0
            ? pageItem.wordTokens
            : (pageItem.originalText || '')
                .split(/\s+/)
                .filter(Boolean)
                .map(w => ({ english: w, arabic: w, isMedicalTerm: false }));

        // Render word-by-word LTR interlinear flow with automatic vertical step scaling for 14-32px
        const textArabicPx = Math.max(14, Math.min(30, Math.round(resolvedFontSize * 0.95)));
        const textContrast = getArabicContrastStyle(resolvedColor, true);
        let cursorX = MARGIN;
        const ROW_STEP_Y = Math.max(82, Math.round(textArabicPx * 2.1) + 38);

        for (const tok of tokens) {
          pageState.ctx.font = 'bold 21px "Courier New", Arial, sans-serif';
          const enW = pageState.ctx.measureText(tok.english).width;
          pageState.ctx.font = `bold ${textArabicPx}px "Noto Sans Arabic", Cairo, Arial, sans-serif`;
          const arText = tok.arabic || '';
          const arW = pageState.ctx.measureText(arText).width;
          const slotW = Math.max(enW, arW) + 26;

          if (cursorX + slotW > PAGE_W - MARGIN) {
            cursorX = MARGIN;
            pageState.y += ROW_STEP_Y;
            if (pageState.y > PAGE_H - 220) {
              pushCanvasPageToPdf(pageState.canvas);
              pageState = createTextCanvas(`صفحة ${pageItem.pageNumber} (تابع)`);
            }
          }

          const centerX = cursorX + slotW / 2;

          // English word layer
          pageState.ctx.direction = 'ltr';
          pageState.ctx.textAlign = 'center';
          pageState.ctx.fillStyle = '#0f172a';
          pageState.ctx.font = 'bold 21px Arial, sans-serif';
          pageState.ctx.fillText(tok.english, centerX, pageState.y);

          // Underline directly beneath the English word (only if explicitly enabled)
          if (includeWordUnderlines) {
            pageState.ctx.strokeStyle = resolvedColor;
            pageState.ctx.lineWidth = 2.4;
            pageState.ctx.beginPath();
            pageState.ctx.moveTo(centerX - enW / 2 - 2, pageState.y + 8);
            pageState.ctx.lineTo(centerX + enW / 2 + 2, pageState.y + 8);
            pageState.ctx.stroke();
          }

          // Arabic gloss directly beneath English word without intersecting baseline
          if (arText && arText !== tok.english) {
            pageState.ctx.direction = 'rtl';
            pageState.ctx.textAlign = 'center';
            pageState.ctx.font = `bold ${textArabicPx}px "Noto Sans Arabic", Cairo, Arial, sans-serif`;
            const arY = pageState.y + Math.round(textArabicPx * 0.65) + (includeWordUnderlines ? 22 : 16);
            if (textContrast.isLight) {
              const bgW = arW + 12;
              const bgH = Math.round(textArabicPx * 1.3);
              pageState.ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
              pageState.ctx.fillRect(centerX - bgW / 2, arY - bgH * 0.72, bgW, bgH);
            }
            pageState.ctx.fillStyle = resolvedColor;
            pageState.ctx.fillText(arText, centerX, arY);
          }

          cursorX += slotW + 8;
        }

        pageState.y += ROW_STEP_Y + 18;

        // Sentence translation & Explanation on same page if space permits
        const writeRtlBlock = (heading: string, text: string, bg: string, headingColor: string) => {
          if (!text || !text.trim()) return;
          if (pageState.y > PAGE_H - 180) {
            pushCanvasPageToPdf(pageState.canvas);
            pageState = createTextCanvas(`صفحة ${pageItem.pageNumber} (الترجمة والشرح)`);
          }
          pageState.ctx.fillStyle = bg;
          pageState.ctx.fillRect(MARGIN, pageState.y - 30, CONTENT_W, 42);
          pageState.ctx.direction = 'rtl';
          pageState.ctx.textAlign = 'right';
          pageState.ctx.fillStyle = headingColor;
          pageState.ctx.font = 'bold 22px Cairo, Arial, sans-serif';
          pageState.ctx.fillText(heading, PAGE_W - MARGIN - 14, pageState.y);
          pageState.y += 42;

          pageState.ctx.fillStyle = '#1e293b';
          pageState.ctx.font = '20px Cairo, Arial, sans-serif';
          const words = text.trim().split(/\s+/);
          let line = words[0] || '';
          for (let i = 1; i < words.length; i++) {
            const test = `${line} ${words[i]}`;
            if (pageState.ctx.measureText(test).width <= CONTENT_W - 24) {
              line = test;
            } else {
              if (pageState.y > PAGE_H - 90) {
                pushCanvasPageToPdf(pageState.canvas);
                pageState = createTextCanvas(`صفحة ${pageItem.pageNumber} (تابع)`);
              }
              pageState.ctx.direction = 'rtl';
              pageState.ctx.textAlign = 'right';
              pageState.ctx.fillStyle = '#1e293b';
              pageState.ctx.font = '20px Cairo, Arial, sans-serif';
              pageState.ctx.fillText(line, PAGE_W - MARGIN - 12, pageState.y);
              pageState.y += 32;
              line = words[i];
            }
          }
          if (line) {
            pageState.ctx.direction = 'rtl';
            pageState.ctx.textAlign = 'right';
            pageState.ctx.fillStyle = '#1e293b';
            pageState.ctx.font = '20px Cairo, Arial, sans-serif';
            pageState.ctx.fillText(line, PAGE_W - MARGIN - 12, pageState.y);
            pageState.y += 40;
          }
        };

        if (includeAppendix) {
          if (pageItem.translatedText) {
            writeRtlBlock('الترجمة العربية الكاملة (Sentence-by-Sentence)', pageItem.translatedText, '#eff6ff', '#1d4ed8');
          }
          if (pageItem.explanation) {
            writeRtlBlock('الشرح الطبي المبسط (Medical Explanation)', pageItem.explanation, '#f0fdf4', '#15803d');
          }
        }

        pushCanvasPageToPdf(pageState.canvas);
      }
    }

    // Optional appendix for image pages that also carry full sentence translations/explanations
    if (includeAppendix) {
      const imageSummaryPages = pages.filter(p => p.imageDataUrl && (p.translatedText || p.explanation));
      for (const sp of imageSummaryPages) {
        const PAGE_W = 1240;
        const PAGE_H = 1754;
        const MARGIN = 72;
        const CONTENT_W = PAGE_W - MARGIN * 2;
        const canvas = document.createElement('canvas');
        canvas.width = PAGE_W;
        canvas.height = PAGE_H;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, PAGE_W, PAGE_H);
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(0, 0, PAGE_W, 96);
        ctx.fillStyle = '#ffffff';
        ctx.direction = 'rtl';
        ctx.textAlign = 'right';
        ctx.font = 'bold 28px Cairo, Arial, sans-serif';
        ctx.fillText(`ملحق الترجمة والشرح الطبي • صفحة ${sp.pageNumber}`, PAGE_W - MARGIN, 60);

        let y = 160;
        const drawBlock = (label: string, body?: string, color = '#1e293b') => {
          if (!body) return;
          ctx.fillStyle = '#dc2626';
          ctx.font = 'bold 24px Cairo, Arial, sans-serif';
          ctx.fillText(label, PAGE_W - MARGIN, y);
          y += 40;
          ctx.fillStyle = color;
          ctx.font = '21px Cairo, Arial, sans-serif';
          const words = body.split(/\s+/);
          let curr = words[0] || '';
          for (let i = 1; i < words.length; i++) {
            const next = `${curr} ${words[i]}`;
            if (ctx.measureText(next).width <= CONTENT_W) curr = next;
            else {
              ctx.fillText(curr, PAGE_W - MARGIN, y);
              y += 34;
              curr = words[i];
            }
          }
          if (curr) {
            ctx.fillText(curr, PAGE_W - MARGIN, y);
            y += 46;
          }
        };

        drawBlock('النص الأصلي المستخرج:', sp.originalText);
        drawBlock('الترجمة العربية الكاملة:', sp.translatedText, '#1d4ed8');
        drawBlock('الشرح الطبي التعليمي:', sp.explanation, '#15803d');
        pushCanvasPageToPdf(canvas);
      }
    }

    await downloadBlobSmart(doc.output('blob'), safeFilename);
    return {
      success: true,
      filename: safeFilename,
      pagesExported: pages.length
    };
  }
}

