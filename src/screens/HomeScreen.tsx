import React, { useRef, useState } from 'react';
import { LiveCameraModal } from '../components/LiveCameraModal';
import {
  FileText,
  Image as ImageIcon,
  Camera,
  Languages,
  FileSpreadsheet,
  GraduationCap,
  Sparkles,
  Scissors,
  BookOpen,
  Wifi,
  WifiOff,
  UploadCloud,
  DownloadCloud,
  Clock,
  ChevronLeft,
  BookCheck,
  Stethoscope,
  Brain,
  Layers,
  Target,
  ScanLine,
  Key,
  FolderOpen
} from 'lucide-react';
import { AppConnectivityMode, LibraryItem } from '../types';
import { libraryStorage } from '../core/storage/LibraryStorage';
import { SupportChannels } from '../components/SupportChannels';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { aiSettingsService, AIConfig } from '../core/ai/AISettingsService';

interface HomeScreenProps {
  connectivity: AppConnectivityMode;
  onNavigateTo: (screenKey: string, payload?: any) => void;
  onOpenSettings: () => void;
  onOpenAIKeyModal?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  connectivity,
  onNavigateTo,
  onOpenAIKeyModal
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const splitterFileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [isLiveCameraOpen, setIsLiveCameraOpen] = useState<boolean>(false);
  const [aiConfig, setAiConfig] = useState<AIConfig>(aiSettingsService.getConfig());

  React.useEffect(() => {
    return aiSettingsService.subscribe(c => setAiConfig(c));
  }, []);

  const recentFiles: LibraryItem[] = libraryStorage.getItems().slice(0, 4);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, targetTool: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isPdf = file.name.toLowerCase().endsWith('.pdf');
    const isDocx = file.name.toLowerCase().endsWith('.docx') || file.name.toLowerCase().endsWith('.doc');
    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);
    const jobId = `job_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

    const reader = new FileReader();

    if (isImage) {
      reader.onload = () => {
        onNavigateTo('image_translate', {
          customImage: reader.result as string,
          imageSrc: reader.result as string,
          fileName: file.name,
          jobId
        });
      };
      reader.readAsDataURL(file);
    } else if (isPdf || isDocx) {
      reader.onload = () => {
        onNavigateTo(targetTool || 'document_translate', {
          fileName: file.name,
          fileType: isPdf ? 'pdf' : 'docx',
          rawBuffer: reader.result as ArrayBuffer,
          jobId
        });
      };
      reader.readAsArrayBuffer(file);
    } else {
      reader.onload = () => {
        const textContent = typeof reader.result === 'string' ? reader.result : 'محتوى المستند المستورد';
        onNavigateTo(targetTool || 'document_translate', {
          fileName: file.name,
          fileType: 'text',
          rawContent: textContent,
          jobId
        });
      };
      reader.readAsText(file);
    }

    e.target.value = '';
  };

  return (
    <div className="pb-24 pt-5 px-4 sm:px-6 max-w-6xl mx-auto animate-fadeIn">
      {/* Hidden file inputs for device access */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => handleFileUpload(e, 'document_translate')}
        accept=".pdf,.docx,.doc,.txt"
        className="hidden"
      />
      <input
        type="file"
        ref={splitterFileInputRef}
        onChange={(e) => handleFileUpload(e, 'splitter')}
        accept=".pdf,.docx,.doc,.txt,application/pdf"
        className="hidden"
      />
      <input
        type="file"
        ref={imageInputRef}
        onChange={(e) => handleFileUpload(e, 'image_translate')}
        accept="image/*"
        className="hidden"
      />
      <input
        type="file"
        ref={cameraInputRef}
        onChange={(e) => handleFileUpload(e, 'image_translate')}
        accept="image/*"
        capture="environment"
        className="hidden"
      />

      {/* In-App Live Camera Viewfinder */}
      <LiveCameraModal
        isOpen={isLiveCameraOpen}
        onClose={() => setIsLiveCameraOpen(false)}
        onCapture={(dataUrl) => onNavigateTo('image_translate', {
          customImage: dataUrl,
          imageSrc: dataUrl,
          fileName: `Camera_Scan_${Date.now()}.jpg`,
          jobId: `cam_${Date.now()}`
        })}
        title="كاميرا ترجمة المحاضرات والصور المباشرة"
      />

      {/* Clinical Hero Banner */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-400 mb-3">
              <Stethoscope className="w-4 h-4 shrink-0" />
              <span>المنصة التعليمية السريرية لطلبة الطب والعلوم الصحية</span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                {connectivity === 'offline' ? (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>وضع محلي أوفلاين</span>
                  </>
                ) : (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>وضع متصل AI</span>
                  </>
                )}
              </span>
            </div>

            <div className="flex items-center gap-3.5 mb-3">
              <img
                src="/app-icon.png"
                alt="أيقونة المترجم الطبي الذكي"
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                referrerPolicy="no-referrer"
              />
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  المترجم الطبي الذكي
                </h2>
                <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                  إعداد عبدالله غارب · معجم حتّي الطبي المدمج · يدعم الوضع الفاتح والداكن
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5">
              ترجمة المحاضرات والملازم الطبية كلمة بكلمة باللون الأحمر أسفل كل كلمة، ومسح النصوص فوق الصور والرسومات التوضيحية دون تغيير الأصل أو تصغير الرسم، وتحويل ملفات PDF إلى نسخ مترجمة.
            </p>

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigateTo('image_translate')}
                className="min-h-[44px] px-5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-xl text-xs sm:text-sm transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <ImageIcon className="w-4 h-4 shrink-0" />
                <span>ترجمة الصور والرسومات كلمة بكلمة</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTo('document_translate', { defaultType: 'pdf', autoLoadSamplePdf: true, jobId: `pdf_sample_${Date.now()}` })}
                className="min-h-[44px] px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold rounded-xl text-xs sm:text-sm border border-slate-200 dark:border-slate-700 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <FileText className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                <span>ترجمة ملزمة PDF جاهزة</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTo('translate')}
                className="min-h-[44px] px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold rounded-xl text-xs sm:text-sm border border-slate-200 dark:border-slate-700 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <Languages className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <span>الترجمة الطبية الثنائية</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTo('ocr_scanner')}
                className="min-h-[44px] px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold rounded-xl text-xs sm:text-sm border border-slate-200 dark:border-slate-700 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <ScanLine className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                <span>ماسح OCR أوفلاين</span>
              </button>
            </div>
          </div>

          {/* Quick Install & APK Strip */}
          <div className="lg:w-80 shrink-0 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <div>
              <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                تثبيت التطبيق والعمل أوفلاين (APK / PWA)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                متاح للتثبيت المباشر كـ WebAPK من المتصفح أو عبر حزمة الأندرويد.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <a
                href="https://gofile.io/d/zX8c1lwx"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] w-full px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <DownloadCloud className="w-4 h-4 shrink-0" />
                <span>تحميل حزمة APK عبر GoFile</span>
              </a>
              <div className="flex items-center gap-2">
                <PWAInstallButton className="flex-1 min-h-[40px] justify-center" />
                <button
                  type="button"
                  onClick={() => onNavigateTo('offline_models')}
                  className="min-h-[40px] px-3 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl border border-slate-200 dark:border-slate-700 transition-colors whitespace-nowrap"
                >
                  النماذج
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* AI Engine & Offline Lexicon Bar */}
      <div className="mb-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className={`p-2.5 rounded-xl text-white shrink-0 ${
            aiConfig.serverAvailable && !aiConfig.preferOffline
              ? 'bg-emerald-600'
              : 'bg-sky-600'
          }`}>
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              <span>
                {aiConfig.serverAvailable && !aiConfig.preferOffline
                  ? `الذكاء الاصطناعي متصل (${aiConfig.model})`
                  : 'محرك الترجمة الطبية المحلي والذكي'}
              </span>
              <span className="text-slate-300 dark:text-slate-700 font-normal" aria-hidden="true">·</span>
              <span className={`text-xs font-semibold ${
                aiConfig.serverAvailable && !aiConfig.preferOffline
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-sky-600 dark:text-sky-400'
              }`}>
                {aiConfig.serverAvailable && !aiConfig.preferOffline ? 'خادم وسيط آمن' : 'يعمل أوفلاين بالكامل'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-2xl leading-relaxed">
              {aiConfig.serverAvailable && !aiConfig.preferOffline
                ? 'الخادم الوسيط الآمن مفعّل عبر Gemini أو OpenAI (اختياري) للترجمة السريرية وشرح المحاضرات.'
                : 'يعمل المحرك المحلي ومعجم حتّي الطبي بالكامل دون إنترنت أو مفاتيح؛ ويمكنك إضافة مفتاح Gemini أو OpenAI لاحقاً من الإعدادات.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenAIKeyModal}
          className="min-h-[44px] px-4 py-2 bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white text-xs font-bold rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 shrink-0 self-start sm:self-auto whitespace-nowrap"
        >
          <Key className="w-4 h-4 shrink-0" />
          <span>اختيار نموذج AI</span>
        </button>
      </div>

      {/* Main Clinical Tools Grid */}
      <section className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            الأدوات والخدمات الطبية
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            اضغط مطوّلاً على أي نص للبحث الفوري في القاموس
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
          {/* 1. Pick File */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 hover:shadow-sm transition-all text-right group"
          >
            <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 mb-3">
              <UploadCloud className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">اختيار ملف</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">استيراد PDF أو Word أو TXT</span>
          </button>

          {/* 2. Import Image */}
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 hover:shadow-sm transition-all text-right group"
          >
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 mb-3">
              <ImageIcon className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">استيراد صورة</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">صفحة ملزمة أو مخطط تشريحي</span>
          </button>

          {/* 3. Camera Capture */}
          <button
            type="button"
            onClick={() => setIsLiveCameraOpen(true)}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 hover:shadow-sm transition-all text-right group"
          >
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 mb-3">
              <Camera className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">تصوير بالكاميرا</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">التقاط سريع عبر كاميرا الجهاز</span>
          </button>

          {/* 4. Text Translation */}
          <button
            type="button"
            onClick={() => onNavigateTo('translate')}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 hover:shadow-sm transition-all text-right group"
          >
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 mb-3">
              <Languages className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">ترجمة النص</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">ترجمة طبية وأكاديمية ثنائية</span>
          </button>

          {/* 5. Translate PDF */}
          <button
            type="button"
            onClick={() => onNavigateTo('document_translate', { defaultType: 'pdf', autoLoadSamplePdf: true, jobId: `pdf_sample_${Date.now()}` })}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 hover:shadow-sm transition-all text-right group"
          >
            <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 mb-3">
              <FileText className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">ترجمة وتحويل ملف PDF</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">تحويل الملازم لـ PDF مترجم كلمة بكلمة</span>
          </button>

          {/* 6. Translate Word */}
          <button
            type="button"
            onClick={() => onNavigateTo('document_translate', { defaultType: 'docx' })}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 hover:shadow-sm transition-all text-right group"
          >
            <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 mb-3">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">ترجمة Word والمستندات</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">دعم ملفات DOCX و TXT</span>
          </button>

          {/* 7. Image Translation with Arrows */}
          <button
            type="button"
            onClick={() => onNavigateTo('image_translate')}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-700 hover:border-sky-500 hover:shadow-sm transition-all text-right group"
          >
            <div className="p-2.5 rounded-xl bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 mb-3">
              <ImageIcon className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-sky-700 dark:text-sky-300">ترجمة الصور والرسومات</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">كلمة بكلمة فوق الصور والمخططات دون تغيير الأصل</span>
          </button>

          {/* 8. OCR Scanner */}
          <button
            type="button"
            onClick={() => onNavigateTo('ocr_scanner')}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-cyan-300 dark:border-cyan-800 hover:border-cyan-500 hover:shadow-sm transition-all text-right group"
          >
            <div className="p-2.5 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 mb-3">
              <ScanLine className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-cyan-700 dark:text-cyan-300">التعرف الضوئي (OCR)</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">مسح الصور وملفات PDF أوفلاين</span>
          </button>

          {/* 9. Word-by-Word */}
          <button
            type="button"
            onClick={() => onNavigateTo('word_by_word')}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 hover:shadow-sm transition-all text-right group"
          >
            <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 mb-3">
              <BookCheck className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">ترجمة كلمة بكلمة</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">تحليل تركيبي وسياقي للجملة</span>
          </button>

          {/* 10. Explain Lecture */}
          <button
            type="button"
            onClick={() => onNavigateTo('lecture_explainer')}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 hover:shadow-sm transition-all text-right group"
          >
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 mb-3">
              <GraduationCap className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">اشرح لي المحاضرة</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">تفكيك المحاور وأسئلة مراجعة</span>
          </button>

          {/* 11. Summarize Lecture */}
          <button
            type="button"
            onClick={() => onNavigateTo('summarizer')}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 hover:shadow-sm transition-all text-right group"
          >
            <div className="p-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 mb-3">
              <Sparkles className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">لخّص لي الملزمة</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">مراجعة سريعة ومقارنات وامتحانات</span>
          </button>

          {/* 12. Split Document */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => onNavigateTo('splitter')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onNavigateTo('splitter');
              }
            }}
            className="min-h-[120px] cursor-pointer flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-cyan-400 dark:hover:border-cyan-600 hover:shadow-sm transition-all text-right group relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <div className="w-full flex items-center justify-between mb-3 gap-2">
              <div className="p-2.5 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400">
                <Scissors className="w-5 h-5" />
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  splitterFileInputRef.current?.click();
                }}
                className="min-h-[32px] px-2.5 py-1 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                title="فتح ملفات الهاتف مباشرة لاختيار ملزمة وتقسيمها"
              >
                <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                <span>اختر ملفاً</span>
              </button>
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">قسّم الملزمة</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">تجزئة الملازم الكبيرة للمذاكرة والترجمة</span>
          </div>

          {/* 13. Medical Dictionary */}
          <button
            type="button"
            onClick={() => onNavigateTo('dictionary')}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 hover:shadow-sm transition-all text-right group"
          >
            <div className="p-2.5 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 mb-3">
              <BookOpen className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">معجم حتّي والقاموس</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">قاعدة IndexedDB وتخصصات سريرية</span>
          </button>

          {/* 14. Offline Medical Models */}
          <button
            type="button"
            onClick={() => onNavigateTo('offline_models')}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 hover:shadow-sm transition-all text-right group"
          >
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 mb-3">
              <DownloadCloud className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">نماذج الترجمة أوفلاين</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">حزم ومعاجم مدمجة بدون إنترنت</span>
          </button>

          {/* 15. Clinical Flashcards */}
          <button
            type="button"
            onClick={() => onNavigateTo('flashcards')}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 hover:shadow-sm transition-all text-right group"
          >
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 mb-3">
              <Layers className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">بطاقات الفلاش (Flashcards)</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">تكرار متباعد ونسبة إتقان</span>
          </button>

          {/* 16. Clinical Quiz */}
          <button
            type="button"
            onClick={() => onNavigateTo('quiz')}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 hover:shadow-sm transition-all text-right group"
          >
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 mb-3">
              <Brain className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">اختبارات ذاتية (Quiz)</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">أسئلة MCQs وشروحات سريرية</span>
          </button>

          {/* 17. Study Planner */}
          <button
            type="button"
            onClick={() => onNavigateTo('study_planner')}
            className="min-h-[120px] flex flex-col items-start p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-purple-400 dark:hover:border-purple-600 hover:shadow-sm transition-all text-right group col-span-2 sm:col-span-1"
          >
            <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 mb-3">
              <Target className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-purple-700 dark:text-purple-300">تنظيم وإحصائيات المذاكرة</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">الجدول، المؤقت، ومنبه المراجعة</span>
          </button>
        </div>
      </section>

      {/* Recent Files Section */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs mb-8">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              سجل آخر الملفات
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTo('library')}
            className="min-h-[36px] text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 whitespace-nowrap"
          >
            <span>عرض كل مكتبتي ({libraryStorage.getItems().length})</span>
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {recentFiles.map(file => (
            <div
              key={file.id}
              onClick={() => {
                if (file.type === 'image') {
                  onNavigateTo('image_translate', { customImage: file.imageUrl, fileName: file.title });
                } else {
                  onNavigateTo('document_translate', { fileId: file.id });
                }
              }}
              className="py-3 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 rounded-xl transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`p-2 rounded-xl text-white shrink-0 ${
                  file.type === 'pdf' ? 'bg-red-500' : file.type === 'docx' ? 'bg-sky-600' : 'bg-emerald-600'
                }`}>
                  {file.type === 'image' ? <ImageIcon className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors truncate">
                    {file.title}
                  </h4>
                  <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{file.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{file.dateAdded}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums hidden sm:inline">
                  {file.progressPercent}% مكتمل
                </span>
                <ChevronLeft className="w-4 h-4 text-slate-400 group-hover:-translate-x-0.5 transition-transform" />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Support Channels */}
      <SupportChannels className="mb-4" />
    </div>
  );
};
