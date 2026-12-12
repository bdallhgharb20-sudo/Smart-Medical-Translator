import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  FileCode,
  Copy,
  Check,
  Download,
  Terminal,
  FolderTree,
  ExternalLink,
  GitBranch,
  CheckCircle2,
  Loader2,
  PackageCheck,
  ShieldCheck,
  UploadCloud,
  RefreshCw,
  Eye,
  EyeOff,
  AlertCircle,
  Clock
} from 'lucide-react';
import { ANDROID_STUDIO_PROJECT, AndroidCodeFile } from '../core/android/androidProjectFiles';
import { ExportManager } from '../core/export/ExportManager';
import { resolveApiUrl } from '../core/api/apiUrl';

interface AndroidCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface BuildStatusPayload {
  versionName: string;
  versionCode: number;
  signingKeyAlias: string;
  webBundleSynced: boolean;
  ocrAssetsSynced: boolean;
  zipReady: boolean;
  zipSizeMB: number;
  localApkReady: boolean;
  localApkSizeMB: number;
  gofileUrl: string | null;
  workflowConfigured: boolean;
}

type CloudStepState = 'pending' | 'in_progress' | 'completed' | 'failed';

interface WorkflowStatusResponse {
  success: boolean;
  repo?: string;
  workflowPresent?: boolean;
  runId?: number;
  runStatus?: string;
  runConclusion?: string | null;
  runHtmlUrl?: string;
  releaseHtmlUrl?: string;
  apkDownloadUrl?: string | null;
  apkFileName?: string | null;
  apkSizeMB?: string | null;
  gofileUrl?: string | null;
  steps?: {
    pushAndWorkflow: CloudStepState;
    cloudSdkAndGradle: CloudStepState;
    buildAndSignApk: CloudStepState;
    apkReady: CloudStepState;
  };
  error?: string;
}

export const AndroidCodeModal: React.FC<AndroidCodeModalProps> = ({ isOpen, onClose }) => {
  const [selectedFile, setSelectedFile] = useState<AndroidCodeFile>(ANDROID_STUDIO_PROJECT[0]);
  const [copied, setCopied] = useState<boolean>(false);
  const [buildStatus, setBuildStatus] = useState<BuildStatusPayload | null>(null);

  // Cloud GitHub & APK Build Pipeline State
  const [repoSlug, setRepoSlug] = useState<string>(() => {
    if (typeof localStorage === 'undefined') return '';
    return localStorage.getItem('smt_github_repo') || '';
  });
  const [branch, setBranch] = useState<string>('main');
  const [githubToken, setGithubToken] = useState<string>('');
  const [showToken, setShowToken] = useState<boolean>(false);
  const [createIfMissing, setCreateIfMissing] = useState<boolean>(true);
  const [isPrivateRepo, setIsPrivateRepo] = useState<boolean>(false);

  const [isPushing, setIsPushing] = useState<boolean>(false);
  const [pushMessage, setPushMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [checkingWorkflow, setCheckingWorkflow] = useState<boolean>(false);
  const [workflowStatus, setWorkflowStatus] = useState<WorkflowStatusResponse | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    fetch(resolveApiUrl('/api/android/build-status'))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.success) setBuildStatus(data);
      })
      .catch(() => {});

    return () => {
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [isOpen]);

  const fetchWorkflowStatus = async (targetRepo: string, silent = false) => {
    const clean = targetRepo.trim();
    if (!clean) return;
    if (!silent) setCheckingWorkflow(true);
    try {
      const headers: Record<string, string> = {};
      if (githubToken.trim()) {
        headers.Authorization = `Bearer ${githubToken.trim()}`;
      }
      const res = await fetch(
        resolveApiUrl(`/api/github/workflow-status?repo=${encodeURIComponent(clean)}`),
        { headers }
      );
      const data: WorkflowStatusResponse = await res.json();
      setWorkflowStatus(data);

      // Auto-stop polling once finished or failed
      if (
        data.steps?.apkReady === 'completed' ||
        data.runConclusion === 'failure' ||
        data.runConclusion === 'cancelled'
      ) {
        if (pollTimerRef.current) {
          window.clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
        }
      }
    } catch {
      if (!silent) {
        setWorkflowStatus({
          success: false,
          error: 'تعذر الاستعلام عن حالة البناء السحابي في GitHub.'
        });
      }
    } finally {
      if (!silent) setCheckingWorkflow(false);
    }
  };

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(selectedFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadCurrent = () => {
    ExportManager.exportTextFile(selectedFile.content, selectedFile.name);
  };

  const handleDownloadAll = () => {
    let bundle = `// Smart Medical Translator (com.smartmedicaltranslator.app)\n`;
    bundle += `// Kotlin & Jetpack Compose Android Studio Complete Architecture (v2.0.0)\n`;
    bundle += `// ==========================================================\n\n`;

    ANDROID_STUDIO_PROJECT.forEach((f) => {
      bundle += `\n/* =======================================================\n`;
      bundle += ` * FILE: ${f.path}\n`;
      bundle += ` * DESCRIPTION: ${f.description}\n`;
      bundle += ` * ======================================================= */\n\n`;
      bundle += f.content;
      bundle += `\n\n`;
    });

    ExportManager.exportTextFile(bundle, 'SmartMedicalTranslator_AndroidStudio_Project.txt');
  };

  const handlePushAndBuildApk = async () => {
    const cleanRepo = repoSlug.trim();
    if (!cleanRepo) {
      setPushMessage({ type: 'error', text: 'أدخل اسم مستودع GitHub بصيغة owner/repo أولاً.' });
      return;
    }
    if (!githubToken.trim()) {
      setPushMessage({
        type: 'error',
        text: 'أدخل رمز GitHub Personal Access Token (بصلاحيتي repo و workflow) لرفع المشروع وتشغيل build_android.yml.'
      });
      return;
    }

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('smt_github_repo', cleanRepo);
    }

    setIsPushing(true);
    setPushMessage(null);
    if (pollTimerRef.current) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    try {
      const res = await fetch(resolveApiUrl('/api/github/push-and-build'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerRepo: cleanRepo,
          branch: branch.trim() || 'main',
          githubToken: githubToken.trim(),
          createRepoIfMissing: createIfMissing,
          isPrivate: isPrivateRepo,
          forcePush: true
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setPushMessage({
          type: 'error',
          text: data.error || 'تعذر رفع المشروع إلى GitHub.'
        });
        return;
      }

      setPushMessage({
        type: 'success',
        text: data.message || `تم رفع المشروع وملف build_android.yml إلى ${data.repo}.`
      });

      await fetchWorkflowStatus(cleanRepo);
      pollTimerRef.current = window.setInterval(() => {
        fetchWorkflowStatus(cleanRepo, true);
      }, 8000);
    } catch {
      setPushMessage({
        type: 'error',
        text: 'حدث خطأ في الشبكة أثناء الاتصال بالخادم.'
      });
    } finally {
      setIsPushing(false);
    }
  };

  const handleCheckOnly = async () => {
    const cleanRepo = repoSlug.trim();
    if (!cleanRepo) {
      setWorkflowStatus({ success: false, error: 'أدخل اسم المستودع بصيغة owner/repo للفحص.' });
      return;
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('smt_github_repo', cleanRepo);
    }
    await fetchWorkflowStatus(cleanRepo);
  };

  const renderStepIcon = (state: CloudStepState | undefined) => {
    if (state === 'completed') return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />;
    if (state === 'in_progress') return <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />;
    if (state === 'failed') return <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />;
    return <Clock className="w-4 h-4 text-slate-500 shrink-0" />;
  };

  const gofileHref =
    workflowStatus?.gofileUrl ||
    buildStatus?.gofileUrl ||
    'https://github.com/bdallhgharb20-sudo/Smart-Medical-Translator/releases/latest';
  const steps = workflowStatus?.steps;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/70 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-5xl w-full h-[92vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 shrink-0">
              <FolderTree className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                بناء حزمة Android APK السحابي ومشروع Android Studio
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                <span className="font-mono">com.smartmedicaltranslator.app</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">v{buildStatus?.versionName || '2.0.0'}</span>
                <span aria-hidden="true">·</span>
                <span>توقيع Keystore ({buildStatus?.signingKeyAlias || 'gharb_release_key'})</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cloud APK Build & GitHub Actions Pipeline Strip */}
        <div className="bg-slate-900 dark:bg-slate-950 text-white p-4 shrink-0 border-b border-slate-800 space-y-3 overflow-y-auto max-h-[48vh]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-300">
                <PackageCheck className="w-4 h-4 shrink-0" />
                <span>سير عمل بناء APK الحقيقي الموقّع (build_android.yml)</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className={`w-3.5 h-3.5 ${buildStatus?.webBundleSynced ? 'text-emerald-400' : 'text-amber-400'}`} />
                  واجهة الويب مدمجة
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className={`w-3.5 h-3.5 ${buildStatus?.ocrAssetsSynced ? 'text-emerald-400' : 'text-amber-400'}`} />
                  OCR أوفلاين (eng + ara)
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className={`w-3.5 h-3.5 ${buildStatus?.workflowConfigured ? 'text-sky-400' : 'text-amber-400'}`} />
                  Gradle 8.4 + Android SDK 34 + Keystore
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href="/SmartMedicalTranslator.zip"
                download="SmartMedicalTranslator_AndroidStudio.zip"
                className="min-h-[40px] px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span className="tabular-nums">
                  تنزيل Android Studio ({buildStatus?.zipSizeMB ? `${buildStatus.zipSizeMB} MB` : 'ZIP'})
                </span>
              </a>
              <button
                type="button"
                onClick={() => {
                  const nav = document.querySelector('[data-pwa-install="true"]') as HTMLButtonElement;
                  if (nav) nav.click();
                  onClose();
                }}
                className="min-h-[40px] px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-xl font-bold text-xs border border-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <span>تثبيت فوري (WebAPK)</span>
              </button>
            </div>
          </div>

          {/* 1-Click Push to GitHub + Trigger Cloud Build Form */}
          <div className="pt-3 border-t border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-200 font-bold">
                <UploadCloud className="w-4 h-4 text-sky-400 shrink-0" />
                <span>الرفع المباشر إلى GitHub وتشغيل بناء APK السحابي:</span>
              </div>
              <a
                href="https://github.com/settings/tokens/new?scopes=repo,workflow&description=SmartMedicalTranslator-APK-Builder"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-sky-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>إنشاء GitHub Token (صلاحية repo + workflow)</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                dir="ltr"
                value={repoSlug}
                onChange={(e) => setRepoSlug(e.target.value)}
                placeholder="username/smart-medical-translator"
                className="sm:col-span-4 min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <input
                type="text"
                dir="ltr"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="main"
                className="sm:col-span-2 min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <div className="sm:col-span-3 relative flex items-center">
                <input
                  type={showToken ? 'text' : 'password'}
                  dir="ltr"
                  value={githubToken}
                  onChange={(e) => setGithubToken(e.target.value)}
                  placeholder="ghp_... (GitHub Token)"
                  className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  aria-label={showToken ? 'إخفاء الرمز' : 'إظهار الرمز'}
                  className="absolute left-2 text-slate-400 hover:text-slate-200"
                >
                  {showToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="sm:col-span-3 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePushAndBuildApk}
                  disabled={isPushing}
                  className="flex-1 min-h-[38px] px-3 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  {isPushing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
                  <span>{isPushing ? 'جاري الرفع...' : 'رفع وبناء APK'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCheckOnly}
                  disabled={checkingWorkflow}
                  title="تحديث وفحص حالة البناء السحابي"
                  className="min-h-[38px] min-w-[38px] px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-lg text-xs font-bold inline-flex items-center justify-center transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingWorkflow ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createIfMissing}
                  onChange={(e) => setCreateIfMissing(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-800 text-sky-500"
                />
                <span>إنشاء المستودع تلقائياً إن لم يكن موجوداً</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrivateRepo}
                  onChange={(e) => setIsPrivateRepo(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-800 text-sky-500"
                />
                <span>مستودع خاص (Private)</span>
              </label>
              <span>يُستخدم الرمز لعملية الرفع فقط ولا يُخزّن على الخادم أو المتصفح.</span>
            </div>

            {pushMessage && (
              <div
                className={`p-2.5 rounded-lg text-xs border ${
                  pushMessage.type === 'success'
                    ? 'bg-emerald-950/50 border-emerald-700 text-emerald-200'
                    : 'bg-rose-950/50 border-rose-700 text-rose-200'
                }`}
              >
                {pushMessage.text}
              </div>
            )}

            {/* 4-Stage Cloud Pipeline Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
              <div className="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/80 flex items-center gap-2 text-xs">
                {renderStepIcon(steps?.pushAndWorkflow)}
                <div className="min-w-0">
                  <div className="font-bold text-slate-200 truncate">1. رفع المشروع و build_android.yml</div>
                  <div className="text-[11px] text-slate-400">
                    {steps?.pushAndWorkflow === 'completed' ? 'مكتمل على GitHub' : 'في انتظار الرفع'}
                  </div>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/80 flex items-center gap-2 text-xs">
                {renderStepIcon(steps?.cloudSdkAndGradle)}
                <div className="min-w-0">
                  <div className="font-bold text-slate-200 truncate">2. تهيئة Gradle و Android SDK</div>
                  <div className="text-[11px] text-slate-400">
                    {steps?.cloudSdkAndGradle === 'completed'
                      ? 'JDK 17 + SDK 34 جاهز'
                      : steps?.cloudSdkAndGradle === 'in_progress'
                        ? 'قيد التهيئة في السحابة...'
                        : steps?.cloudSdkAndGradle === 'failed'
                          ? 'فشل الإعداد'
                          : 'قيد الانتظار'}
                  </div>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/80 flex items-center gap-2 text-xs">
                {renderStepIcon(steps?.buildAndSignApk)}
                <div className="min-w-0">
                  <div className="font-bold text-slate-200 truncate">3. تجميع وتوقيع APK بـ Keystore</div>
                  <div className="text-[11px] text-slate-400">
                    {steps?.buildAndSignApk === 'completed'
                      ? 'تم التوقيع والتحقق'
                      : steps?.buildAndSignApk === 'in_progress'
                        ? 'جاري التجميع والتوقيع...'
                        : steps?.buildAndSignApk === 'failed'
                          ? 'تعذر التجميع'
                          : 'قيد الانتظار'}
                  </div>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/80 flex items-center gap-2 text-xs">
                {renderStepIcon(steps?.apkReady)}
                <div className="min-w-0">
                  <div className="font-bold text-slate-200 truncate">4. جاهزية APK للتحميل والتثبيت</div>
                  <div className="text-[11px] text-slate-400">
                    {workflowStatus?.apkDownloadUrl
                      ? `متاح (${workflowStatus.apkSizeMB} MB)`
                      : steps?.apkReady === 'completed'
                        ? 'مكتمل في Actions'
                        : 'في انتظار الإصدار'}
                  </div>
                </div>
              </div>
            </div>

            {workflowStatus && (
              <div className="p-2.5 rounded-xl bg-slate-800/90 border border-slate-700 text-xs flex flex-wrap items-center justify-between gap-2">
                {workflowStatus.success ? (
                  <>
                    <div className="text-slate-300">
                      <span>المستودع: </span>
                      <span className="font-mono font-bold text-sky-300">{workflowStatus.repo}</span>
                      {workflowStatus.runStatus ? (
                        <span className="text-slate-400 mr-2">· الحالة: {workflowStatus.runStatus}</span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {workflowStatus.apkDownloadUrl && (
                        <a
                          href={workflowStatus.apkDownloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span className="tabular-nums">
                            تحميل {workflowStatus.apkFileName || 'APK الموقّع'} ({workflowStatus.apkSizeMB} MB)
                          </span>
                        </a>
                      )}
                      {workflowStatus.runHtmlUrl && (
                        <a
                          href={workflowStatus.runHtmlUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-100 rounded-lg font-bold inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <GitBranch className="w-3.5 h-3.5" />
                          <span>سجل بناء GitHub Actions</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </>
                ) : (
                  <span className="text-amber-300">{workflowStatus.error}</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Content body: File tree + Code viewer */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* File Explorer Sidebar */}
          <div className="w-full md:w-64 border-b md:border-b-0 md:border-l border-slate-200 dark:border-slate-800 p-3 overflow-y-auto shrink-0 bg-slate-50/50 dark:bg-slate-900/50">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">
              ملفات المشروع (Gradle &amp; Kotlin)
            </div>
            <div className="space-y-1">
              {ANDROID_STUDIO_PROJECT.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setSelectedFile(f)}
                  className={`w-full text-right p-2 rounded-lg text-xs flex items-center gap-2 transition-colors ${
                    selectedFile.path === f.path
                      ? 'bg-sky-600 text-white font-bold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                  }`}
                >
                  <FileCode className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{f.name}</span>
                </button>
              ))}
            </div>

            {/* Android Studio Build Guide */}
            <div className="mt-4 p-3 bg-sky-50 dark:bg-sky-950/40 rounded-xl border border-sky-200 dark:border-sky-900 text-xs">
              <div className="font-bold text-sky-900 dark:text-sky-200 mb-1 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5" />
                <span>خطوات البناء السحابي</span>
              </div>
              <ol className="text-[11px] text-sky-800 dark:text-sky-300 space-y-1 list-decimal list-inside leading-relaxed">
                <li>أدخل المستودع ورمز GitHub ثم اضغط «رفع وبناء APK».</li>
                <li>يرفع الخادم المشروع وملف <code className="font-mono">build_android.yml</code>.</li>
                <li>يهيئ GitHub بيئة Gradle 8.4 وAndroid SDK 34.</li>
                <li>يُوقَّع ملف APK بشهادة Keystore ويظهر زر التحميل أعلاه.</li>
              </ol>
            </div>
          </div>

          {/* Code Viewer Panel */}
          <div className="flex-1 flex flex-col overflow-hidden bg-slate-950 text-slate-100">
            <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <span className="text-xs font-mono font-bold text-sky-400">{selectedFile.path}</span>
                <span className="text-[11px] text-slate-400 mr-2 hidden sm:inline">({selectedFile.description})</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="min-h-[34px] px-2.5 py-1 text-xs rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? 'تم النسخ' : 'نسخ الكود'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCurrent}
                  className="min-h-[34px] px-2.5 py-1 text-xs rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3 h-3" />
                  <span>تنزيل الملف</span>
                </button>
              </div>
            </div>

            <pre className="flex-1 p-4 overflow-auto text-xs font-mono text-emerald-300 leading-relaxed select-text">
              <code>{selectedFile.content}</code>
            </pre>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-col sm:flex-row items-center justify-between gap-2 shrink-0">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            يدعم البناء التلقائي عبر GitHub Actions وملفات Android Studio الكاملة.
          </span>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {buildStatus?.localApkReady && (
              <a
                href="/SmartMedicalTranslator.apk"
                download="SmartMedicalTranslator.apk"
                className="min-h-[38px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تحميل APK المحلي</span>
              </a>
            )}
            <a
              href={gofileHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>نسخة APK السحابية (GoFile)</span>
            </a>
            <button
              type="button"
              onClick={handleDownloadAll}
              className="min-h-[38px] px-3 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl transition-colors whitespace-nowrap"
            >
              <span>تصدير الأكواد (TXT)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
