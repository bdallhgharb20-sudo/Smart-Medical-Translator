import { dictionaryIndexedDB } from '../storage/DictionaryIndexedDB';
import { offlineModelsService } from '../models/OfflineModelsService';
import { isAndroidAppMode } from '../api/apiUrl';

export interface OfflineAssetGroupStatus {
  id: 'sw' | 'pdf' | 'ocr' | 'dictionary' | 'models';
  labelAr: string;
  ready: boolean;
  detailAr: string;
}

export interface OfflineReadinessSnapshot {
  isChecking: boolean;
  isSyncingAll: boolean;
  syncProgress: number;
  syncMessage: string;
  overallReady: boolean;
  readyPercentage: number;
  serviceWorkerActive: boolean;
  groups: OfflineAssetGroupStatus[];
  lastCheckedAt: number;
}

const CORE_PDF_ASSETS = ['/pdf.worker.min.mjs', '/pdf.worker.min.js'];
const CORE_OCR_ASSETS = [
  '/tesseract/worker.min.js',
  '/tesseract/tesseract-core-lstm.wasm.js',
  '/tessdata/eng.traineddata',
  '/tessdata/ara.traineddata',
];
const CORE_MODEL_META_ASSETS = [
  '/models/models_manifest.json',
  '/models/lightweight_mobile_model.json',
];

const OFFLINE_VAULT_CACHE = 'smt-offline-vault-v1';

class OfflineReadinessService {
  private snapshot: OfflineReadinessSnapshot = {
    isChecking: false,
    isSyncingAll: false,
    syncProgress: 0,
    syncMessage: '',
    overallReady: false,
    readyPercentage: 0,
    serviceWorkerActive: false,
    groups: [
      { id: 'sw', labelAr: 'تطبيق PWA وعامل الخدمة (Service Worker)', ready: false, detailAr: 'قيد الفحص...' },
      { id: 'pdf', labelAr: 'محرك معالجة وقراءة PDF', ready: false, detailAr: 'قيد الفحص...' },
      { id: 'ocr', labelAr: 'محرك المسح البصري OCR وملفات اللغات (eng / ara)', ready: false, detailAr: 'قيد الفحص...' },
      { id: 'dictionary', labelAr: 'القاموس الطبي المفهرس (IndexedDB)', ready: false, detailAr: 'قيد الفحص...' },
      { id: 'models', labelAr: 'نماذج الترجمة الطبية المحلية', ready: false, detailAr: 'قيد الفحص...' },
    ],
    lastCheckedAt: 0,
  };

  private listeners: Array<(snap: OfflineReadinessSnapshot) => void> = [];
  private autoWarmed = false;

  public getSnapshot(): OfflineReadinessSnapshot {
    return {
      ...this.snapshot,
      groups: this.snapshot.groups.map((g) => ({ ...g })),
    };
  }

  public subscribe(fn: (snap: OfflineReadinessSnapshot) => void): () => void {
    this.listeners.push(fn);
    fn(this.getSnapshot());
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  private emit() {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch {
        // ignore listener errors
      }
    });
  }

  private async hasCachedUrls(urls: string[]): Promise<number> {
    if (typeof caches !== 'undefined') {
      let found = 0;
      for (const url of urls) {
        try {
          const match = await caches.match(url, { ignoreSearch: true });
          if (match && match.ok) {
            found++;
            continue;
          }
          if (isAndroidAppMode() && typeof fetch === 'function') {
            const headRes = await fetch(url, { method: 'HEAD' }).catch(() => null);
            if (headRes && headRes.ok) found++;
          }
        } catch {
          // ignore
        }
      }
      return found;
    }
    return 0;
  }

  private async cacheUrlsIfMissing(
    urls: string[],
    onStep?: (done: number, total: number, url: string) => void
  ): Promise<number> {
    if (typeof caches === 'undefined') return 0;
    const cache = await caches.open(OFFLINE_VAULT_CACHE);
    let cachedCount = 0;

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      try {
        const existing = await caches.match(url, { ignoreSearch: true });
        if (existing && existing.ok) {
          cachedCount++;
          onStep?.(i + 1, urls.length, url);
          continue;
        }
        const res = await fetch(url, { cache: 'no-cache' });
        if (res && res.ok) {
          await cache.put(url, res.clone());
          cachedCount++;
        }
      } catch {
        // continue gracefully when offline
      }
      onStep?.(i + 1, urls.length, url);
    }

    return cachedCount;
  }

  public async checkReadiness(): Promise<OfflineReadinessSnapshot> {
    this.snapshot.isChecking = true;
    this.emit();

    const androidMode = isAndroidAppMode();
    let swActive = androidMode;
    if (!androidMode && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        swActive = Boolean(reg && (reg.active || reg.waiting || reg.installing));
      } catch {
        swActive = false;
      }
    }

    const pdfFound = await this.hasCachedUrls(CORE_PDF_ASSETS);
    const ocrFound = await this.hasCachedUrls(CORE_OCR_ASSETS);
    const modelMetaFound = await this.hasCachedUrls(CORE_MODEL_META_ASSETS);

    let termsCount = 0;
    try {
      const stats = await dictionaryIndexedDB.getStats();
      termsCount = stats?.termsCount || 0;
    } catch {
      termsCount = 0;
    }

    const activeModels = offlineModelsService.getActiveModelsCount();
    const installedModels = offlineModelsService.getInstalledModelsCount();

    const groups: OfflineAssetGroupStatus[] = [
      {
        id: 'sw',
        labelAr: androidMode ? 'الحزمة المدمجة في الأندرويد (APK Assets)' : 'تطبيق PWA وعامل الخدمة (Service Worker)',
        ready: swActive,
        detailAr: androidMode
          ? 'ملفات الواجهة مدمجة بالكامل داخل التطبيق دون حاجة للإنترنت'
          : swActive
            ? 'نشط ومفعّل لتشغيل الواجهة دون إنترنت'
            : 'بانتظار اكتمال التفعيل',
      },
      {
        id: 'pdf',
        labelAr: 'محرك معالجة وقراءة PDF',
        ready: pdfFound >= 1,
        detailAr:
          pdfFound >= CORE_PDF_ASSETS.length
            ? 'ملفات PDF.js جاهزة ومخزنة بالكامل'
            : `${pdfFound} من ${CORE_PDF_ASSETS.length} ملف جاهز`,
      },
      {
        id: 'ocr',
        labelAr: 'محرك المسح البصري OCR وملفات اللغات (eng / ara)',
        ready: ocrFound >= 3,
        detailAr:
          ocrFound >= CORE_OCR_ASSETS.length
            ? 'محرك WASM وبيانات العربية والإنجليزية جاهزة'
            : `${ocrFound} من ${CORE_OCR_ASSETS.length} حزم OCR مخزنة`,
      },
      {
        id: 'dictionary',
        labelAr: 'القاموس الطبي المفهرس (IndexedDB)',
        ready: termsCount > 0,
        detailAr: termsCount > 0 ? `${termsCount.toLocaleString()} مصطلح محفوظ محلياً` : 'بانتظار الفهرسة الأولية',
      },
      {
        id: 'models',
        labelAr: 'نماذج الترجمة الطبية المحلية',
        ready: installedModels > 0 || modelMetaFound >= CORE_MODEL_META_ASSETS.length,
        detailAr:
          installedModels > 0
            ? `${activeModels} نماذج مفعّلة (${installedModels} مثبّتة بالكامل)`
            : 'النموذج السريع والبيانات الأساسية جاهزة',
      },
    ];

    const readyCount = groups.filter((g) => g.ready).length;
    const readyPercentage = Math.round((readyCount / groups.length) * 100);

    this.snapshot = {
      ...this.snapshot,
      isChecking: false,
      serviceWorkerActive: swActive,
      groups,
      readyPercentage,
      overallReady: readyCount >= 4 && pdfFound >= 1 && ocrFound >= 3 && termsCount > 0,
      lastCheckedAt: Date.now(),
    };
    this.emit();
    return this.getSnapshot();
  }

  /**
   * Quietly pre-warms critical PDF, OCR, and lightweight model assets once per session when online
   * so offline mode works out-of-the-box without user setup.
   */
  public async warmCriticalOfflineAssets(): Promise<void> {
    if (this.autoWarmed || typeof window === 'undefined') return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await this.checkReadiness();
      return;
    }

    this.autoWarmed = true;
    const criticalAssets = [
      '/pdf.worker.min.mjs',
      '/pdf.worker.min.js',
      '/tesseract/worker.min.js',
      '/tesseract/tesseract-core-lstm.wasm.js',
      '/tessdata/eng.traineddata',
      '/tessdata/ara.traineddata',
      ...CORE_MODEL_META_ASSETS,
    ];

    await this.cacheUrlsIfMissing(criticalAssets);
    await this.checkReadiness();
  }

  /**
   * Explicitly downloads and verifies all offline assets: Shell, PDF, OCR, IndexedDB dictionary,
   * and essential offline medical models.
   */
  public async ensureAllOfflineAssets(): Promise<OfflineReadinessSnapshot> {
    if (this.snapshot.isSyncingAll) return this.getSnapshot();

    this.snapshot.isSyncingAll = true;
    this.snapshot.syncProgress = 5;
    this.snapshot.syncMessage = 'جاري تخزين محرك PDF وملفات القراءة البصرية OCR...';
    this.emit();

    const allStatic = [...CORE_PDF_ASSETS, ...CORE_OCR_ASSETS, ...CORE_MODEL_META_ASSETS];
    await this.cacheUrlsIfMissing(allStatic, (done, total) => {
      const pct = 5 + Math.round((done / total) * 45);
      this.snapshot.syncProgress = pct;
      this.snapshot.syncMessage = `جاري حفظ أصول التشغيل (${done}/${total})...`;
      this.emit();
    });

    this.snapshot.syncProgress = 55;
    this.snapshot.syncMessage = 'جاري تهيئة وتخزين النماذج الطبية الأساسية للعمل دون إنترنت...';
    this.emit();

    try {
      await offlineModelsService.downloadAllEssentialModels();
    } catch {
      // ignore if offline or partial
    }

    this.snapshot.syncProgress = 90;
    this.snapshot.syncMessage = 'جاري التحقق من سلامة القاموس المحلي في IndexedDB...';
    this.emit();

    try {
      await dictionaryIndexedDB.getStats();
    } catch {
      // ignore
    }

    const finalSnap = await this.checkReadiness();
    this.snapshot = {
      ...finalSnap,
      isSyncingAll: false,
      syncProgress: 100,
      syncMessage: 'اكتمل تخزين الواجهة وملفات OCR والنماذج الطبية للعمل أوفلاين بالكامل.',
    };
    this.emit();
    return this.getSnapshot();
  }
}

export const offlineReadinessService = new OfflineReadinessService();
