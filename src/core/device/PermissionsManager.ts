export type PermissionStateStatus = 'granted' | 'denied' | 'prompt' | 'unsupported';

export interface AppPermissionInfo {
  id: 'camera' | 'storage' | 'notifications' | 'speech';
  name: string;
  nameAr: string;
  descriptionAr: string;
  status: PermissionStateStatus;
  isReal: boolean;
  details?: string;
}

type PermissionsListener = (permissions: AppPermissionInfo[]) => void;

class PermissionsManager {
  private listeners: PermissionsListener[] = [];
  private permissionsState: Record<string, AppPermissionInfo> = {
    camera: {
      id: 'camera',
      name: 'Camera',
      nameAr: 'إذن الكاميرا الحقيقي',
      descriptionAr: 'لتصوير الملازم، فحص التقارير الطبية، واستخراج النصوص عبر OCR المباشر.',
      status: 'prompt',
      isReal: true
    },
    storage: {
      id: 'storage',
      name: 'Persistent Storage',
      nameAr: 'إذن التخزين الدائم (Storage Quota)',
      descriptionAr: 'لحفظ القواميس الطبية الكبيرة، نماذج الأوفلاين 50MB، وسجلات الترجمة في IndexedDB دون حذفها من قبل النظام.',
      status: 'prompt',
      isReal: true
    },
    notifications: {
      id: 'notifications',
      name: 'Notifications',
      nameAr: 'إذن التنبيهات والمنبه',
      descriptionAr: 'لإرسال تذكيرات مواعيد مذاكرة المحاضرات الطبية ومراجعة بطاقات الفلاش.',
      status: 'prompt',
      isReal: true
    },
    speech: {
      id: 'speech',
      name: 'Speech & Audio',
      nameAr: 'نظام النطق الصوتي للمصطلحات',
      descriptionAr: 'لنطق المصطلحات الطبية بالإنجليزية واللاتينية والعربية بدقة سريرية.',
      status: 'granted',
      isReal: true
    }
  };

  constructor() {
    this.refreshAllPermissions();
  }

  public subscribe(listener: PermissionsListener): () => void {
    this.listeners.push(listener);
    listener(this.getAll());
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify() {
    const list = this.getAll();
    this.listeners.forEach(fn => {
      try {
        fn(list);
      } catch (e) {
        console.warn('Listener error in PermissionsManager:', e);
      }
    });
  }

  public getAll(): AppPermissionInfo[] {
    return Object.values(this.permissionsState);
  }

  public get(id: string): AppPermissionInfo | undefined {
    return this.permissionsState[id];
  }

  /**
   * Refreshes status of all device permissions from browser/hardware APIs
   */
  public async refreshAllPermissions(): Promise<AppPermissionInfo[]> {
    if (typeof window === 'undefined') return this.getAll();

    // 1. Check Camera
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const camQuery = await navigator.permissions.query({ name: 'camera' as any });
        this.permissionsState.camera.status = camQuery.state as PermissionStateStatus;
        this.permissionsState.camera.details =
          camQuery.state === 'granted'
            ? 'مفعل وجاهز لالتقاط الصور والمسح المباشر'
            : camQuery.state === 'denied'
            ? 'تم حظر الإذن من إعدادات المتصفح'
            : 'بانتظار طلب الإذن';
        
        camQuery.onchange = () => {
          this.permissionsState.camera.status = camQuery.state as PermissionStateStatus;
          this.notify();
        };
      }
    } catch {
      // Browser might not support querying camera permission directly without prompt
    }

    // 2. Check Storage (HTML5 Persistent Storage Quota)
    try {
      if (navigator.storage && navigator.storage.persisted) {
        const isPersisted = await navigator.storage.persisted();
        let quotaText = '';
        if (navigator.storage.estimate) {
          const estimate = await navigator.storage.estimate();
          const usedMb = ((estimate.usage || 0) / 1024 / 1024).toFixed(1);
          const totalMb = ((estimate.quota || 0) / 1024 / 1024).toFixed(0);
          quotaText = ` (مستخدم: ${usedMb} MB من ${totalMb} MB)`;
        }

        this.permissionsState.storage.status = isPersisted ? 'granted' : 'prompt';
        this.permissionsState.storage.details = isPersisted
          ? `التخزين الدائم مفعل بالكامل${quotaText}`
          : `التخزين قابل للإخلاء عند امتلاء الذاكرة${quotaText}`;
      } else {
        this.permissionsState.storage.status = 'granted';
        this.permissionsState.storage.details = 'تخزين IndexedDB المحلي مدعوم ومتاح';
      }
    } catch {
      this.permissionsState.storage.status = 'granted';
    }

    // 3. Check Notifications
    try {
      if ('Notification' in window) {
        const notifPerm = Notification.permission;
        this.permissionsState.notifications.status = notifPerm as PermissionStateStatus;
        this.permissionsState.notifications.details =
          notifPerm === 'granted'
            ? 'تنبيهات المذاكرة والمنبه مفعلة'
            : notifPerm === 'denied'
            ? 'التنبيهات محظورة في هذا الجهاز'
            : 'بانتظار تفعيل المنبه';
      } else {
        this.permissionsState.notifications.status = 'unsupported';
        this.permissionsState.notifications.details = 'غير مدعوم في هذا المتصفح';
      }
    } catch {
      this.permissionsState.notifications.status = 'unsupported';
    }

    // 4. Check Speech Synthesis
    if ('speechSynthesis' in window) {
      this.permissionsState.speech.status = 'granted';
      this.permissionsState.speech.details = 'محرك النطق الصوتي الطبي مدعوم ومفعل 100%';
    } else {
      this.permissionsState.speech.status = 'unsupported';
      this.permissionsState.speech.details = 'محرك النطق الصوتي غير متاح في متصفحك';
    }

    this.notify();
    return this.getAll();
  }

  /**
   * Request real camera hardware access
   */
  public async requestCameraPermission(): Promise<{ success: boolean; message: string }> {
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return { success: false, message: 'واجهة الكاميرا غير مدعومة مباشرة في متصفحك.' };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } }
      });
      // Stop stream immediately after acquiring permission
      stream.getTracks().forEach(t => t.stop());

      this.permissionsState.camera.status = 'granted';
      this.permissionsState.camera.details = 'تم منح إذن الكاميرا الحقيقي بنجاح!';
      this.notify();
      return { success: true, message: 'تم تفعيل إذن الكاميرا الحقيقي بنجاح!' };
    } catch (err: any) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        this.permissionsState.camera.status = 'denied';
        this.permissionsState.camera.details = 'تم رفض الإذن. يمكنك السماح به من إعدادات المتصفح أو التطبيق.';
        this.notify();
        return { success: false, message: 'تم رفض إذن الكاميرا. يرجى تفعيله من إعدادات المتصفح.' };
      }
      return { success: false, message: `تعذر الوصول للكاميرا: ${err.message || 'خطأ غير معروف'}` };
    }
  }

  /**
   * Request persistent storage permission (prevents OS from clearing offline medical data)
   */
  public async requestStoragePermission(): Promise<{ success: boolean; message: string }> {
    if (typeof window === 'undefined' || !navigator.storage?.persist) {
      this.permissionsState.storage.status = 'granted';
      this.notify();
      return { success: true, message: 'تخزين IndexedDB متاح ومدعوم بالكامل على جهازك.' };
    }

    try {
      const isPersisted = await navigator.storage.persist();
      this.permissionsState.storage.status = isPersisted ? 'granted' : 'prompt';
      this.permissionsState.storage.details = isPersisted
        ? 'تم منح إذن التخزين الدائم! النماذج والقواميس محمية من الحذف التلقائي.'
        : 'تم تفعيل التخزين المحلي القياسي (حسب سعة المتصفح).';
      this.notify();
      return {
        success: isPersisted,
        message: isPersisted
          ? 'تم تفعيل إذن التخزين الدائم بنجاح! التطبيق محمي من حذف النماذج.'
          : 'التخزين المحلي يعمل، ولكن النظام لم يمنح صفة التخزين الدائم غير القابل للإخلاء.'
      };
    } catch (err: any) {
      return { success: false, message: `خطأ في طلب إذن التخزين: ${err.message}` };
    }
  }

  /**
   * Request notification permission for study planner
   */
  public async requestNotificationPermission(): Promise<{ success: boolean; message: string }> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return { success: false, message: 'التنبيهات غير مدعومة في بيئة هذا الجهاز.' };
    }

    try {
      const result = await Notification.requestPermission();
      this.permissionsState.notifications.status = result as PermissionStateStatus;
      this.permissionsState.notifications.details =
        result === 'granted'
          ? 'تم تفعيل منبه وإشعارات المذاكرة بنجاح!'
          : 'تم رفض إذن التنبيهات.';
      this.notify();
      return {
        success: result === 'granted',
        message: result === 'granted' ? 'تم تفعيل التنبيهات بنجاح!' : 'تم رفض إذن التنبيهات.'
      };
    } catch (err: any) {
      return { success: false, message: `تعذر طلب إذن التنبيهات: ${err.message}` };
    }
  }
}

export const permissionsManager = new PermissionsManager();
