/**
 * MemoryManager - إدارة شؤون الذاكرة والموارد المؤقتة
 * 
 * وحدة متخصصة ومستقلة مسؤولة عن:
 * 1. رصد ومراقبة استهلاك الذاكرة العشوائية (JS Heap / RAM) أثناء ترجمة المستندات الضخمة.
 * 2. التسجيل والإلغاء الفوري لروابط الملفات المؤقتة (URL.revokeObjectURL) لمنع تراكم الذاكرة.
 * 3. تحرير وتصفير أسطح الكانفاس (HTML5 Canvases) ومصفوفات بكسلات OCR فور انتهاء المعالجة.
 * 4. تحرير موارد صفحات PDF.js المستخرجة (page.cleanup() & pdfDoc.destroy()).
 * 5. تصفير الذاكرة المؤقتة (Purge Transient Cache) لحماية الهواتف محدودة الموارد من الانهيار.
 */

export interface MemorySnapshot {
  usedJSHeapMB: number;
  totalJSHeapMB: number;
  jsHeapLimitMB: number;
  pressurePercent: number;
  status: 'safe' | 'warning' | 'critical';
  trackedUrlsCount: number;
  activeCanvasesCount: number;
  isMemoryApiSupported: boolean;
  timestamp: number;
}

export class MemoryManager {
  private static instance: MemoryManager;

  // Tracked Blob URLs to prevent memory leakage
  private trackedBlobUrls: Set<string> = new Set();

  // Tracked Active Canvases
  private trackedCanvases: Set<HTMLCanvasElement> = new Set();

  // Listeners for memory status updates
  private listeners: ((snapshot: MemorySnapshot) => void)[] = [];

  private constructor() {
    // Periodically log memory warning if critical
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => {
        this.revokeAllBlobUrls();
      });
    }
  }

  public static getInstance(): MemoryManager {
    if (!MemoryManager.instance) {
      MemoryManager.instance = new MemoryManager();
    }
    return MemoryManager.instance;
  }

  /**
   * فحص واستخراج تقرير فوري دقيق عن حالة الذاكرة
   */
  public getMemorySnapshot(): MemorySnapshot {
    let usedMB = 0;
    let totalMB = 0;
    let limitMB = 1024; // Default baseline estimate 1GB
    let isSupported = false;

    if (typeof window !== 'undefined' && (performance as any)?.memory) {
      const mem = (performance as any).memory;
      usedMB = Math.round(mem.usedJSHeapSize / (1024 * 1024));
      totalMB = Math.round(mem.totalJSHeapSize / (1024 * 1024));
      limitMB = Math.round(mem.jsHeapSizeLimit / (1024 * 1024));
      isSupported = true;
    } else {
      // Estimate based on tracked URLs and DOM elements
      usedMB = Math.round(this.trackedBlobUrls.size * 8 + this.trackedCanvases.size * 12 + 45);
      totalMB = Math.round(usedMB * 1.4);
      limitMB = 1024;
    }

    const pressurePercent = Math.min(100, Math.round((usedMB / limitMB) * 100));

    let status: 'safe' | 'warning' | 'critical' = 'safe';
    if (pressurePercent > 80 || usedMB > 750) {
      status = 'critical';
    } else if (pressurePercent > 60 || usedMB > 450) {
      status = 'warning';
    }

    return {
      usedJSHeapMB: usedMB,
      totalJSHeapMB: totalMB,
      jsHeapLimitMB: limitMB,
      pressurePercent,
      status,
      trackedUrlsCount: this.trackedBlobUrls.size,
      activeCanvasesCount: this.trackedCanvases.size,
      isMemoryApiSupported: isSupported,
      timestamp: Date.now()
    };
  }

  /**
   * إنشاء رابط Blob URL وتسجيله للتخلص منه لاحقاً
   */
  public createAndTrackBlobUrl(blob: Blob): string {
    if (typeof window === 'undefined') return '';
    const url = URL.createObjectURL(blob);
    this.trackedBlobUrls.add(url);
    this.notify();
    return url;
  }

  /**
   * تسجيل رابط موجود للمتابعة
   */
  public trackBlobUrl(url: string): void {
    if (url && url.startsWith('blob:')) {
      this.trackedBlobUrls.add(url);
    }
  }

  /**
   * إبطال رابط Blob محدد وتحرير مساحته من الذاكرة
   */
  public revokeBlobUrl(url: string): void {
    if (typeof window === 'undefined' || !url) return;
    if (this.trackedBlobUrls.has(url)) {
      try {
        URL.revokeObjectURL(url);
      } catch (e) {
        console.warn('[MemoryManager] Error revoking blob URL:', e);
      }
      this.trackedBlobUrls.delete(url);
      this.notify();
    }
  }

  /**
   * إبطال كافة روابط Blob المسجلة دفعة واحدة
   */
  public revokeAllBlobUrls(): number {
    if (typeof window === 'undefined') return 0;
    let count = 0;
    this.trackedBlobUrls.forEach(url => {
      try {
        URL.revokeObjectURL(url);
        count++;
      } catch (e) {
        console.warn('[MemoryManager] Error revoking blob URL:', e);
      }
    });
    this.trackedBlobUrls.clear();
    this.notify();
    return count;
  }

  /**
   * تسجيل سطح كانفاس وتتبعه
   */
  public registerCanvas(canvas: HTMLCanvasElement): void {
    if (canvas) {
      this.trackedCanvases.add(canvas);
    }
  }

  /**
   * تفريغ وتحرير سطح الكانفاس من الذاكرة الرسومية فوراً (GPU & Framebuffer deallocation)
   */
  public releaseCanvas(canvas: HTMLCanvasElement | null): void {
    if (!canvas) return;
    try {
      // Clear dimensions to zero to deallocate GPU buffer immediately
      canvas.width = 0;
      canvas.height = 0;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, 0, 0);
      }
    } catch (e) {
      console.warn('[MemoryManager] Error releasing canvas:', e);
    }
    this.trackedCanvases.delete(canvas);
    this.notify();
  }

  /**
   * تحرير صفحة PDF.js
   */
  public cleanupPdfPage(page: any): void {
    if (!page) return;
    try {
      if (typeof page.cleanup === 'function') {
        page.cleanup();
      }
    } catch (e) {
      console.warn('[MemoryManager] Error cleaning up PDF page:', e);
    }
  }

  /**
   * تحرير مستند PDF.js كامل
   */
  public cleanupPdfDoc(pdfDoc: any): void {
    if (!pdfDoc) return;
    try {
      if (typeof pdfDoc.cleanup === 'function') {
        pdfDoc.cleanup();
      }
      if (typeof pdfDoc.destroy === 'function') {
        pdfDoc.destroy();
      }
    } catch (e) {
      console.warn('[MemoryManager] Error destroying PDF doc:', e);
    }
  }

  /**
   * تفريغ شامل للذاكرة المؤقتة (Purge All Transient Caches)
   */
  public purgeAllTransientMemory(): {
    freedUrls: number;
    freedCanvases: number;
    statusText: string;
  } {
    const urlsCount = this.revokeAllBlobUrls();

    let canvasesCount = 0;
    this.trackedCanvases.forEach(c => {
      this.releaseCanvas(c);
      canvasesCount++;
    });
    this.trackedCanvases.clear();

    // Trigger GC if available in dev environment
    if (typeof window !== 'undefined' && (window as any).gc) {
      try {
        (window as any).gc();
      } catch {}
    }

    this.notify();

    return {
      freedUrls: urlsCount,
      freedCanvases: canvasesCount,
      statusText: `تم تحرير ${urlsCount} رابط تخزين مؤقت و ${canvasesCount} سطح كانفاس رسومي بنجاح.`
    };
  }

  public subscribe(listener: (snapshot: MemorySnapshot) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify(): void {
    const snap = this.getMemorySnapshot();
    this.listeners.forEach(l => l(snap));
  }
}

export const memoryManager = MemoryManager.getInstance();
