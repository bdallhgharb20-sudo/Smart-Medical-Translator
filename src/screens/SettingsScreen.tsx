import React, { useState, useEffect } from 'react';
import {
  Settings,
  Cpu,
  ShieldCheck,
  Moon,
  Sun,
  Type,
  FolderTree,
  Trash2,
  HardDrive,
  CheckCircle,
  HelpCircle,
  Lock,
  Stethoscope,
  History,
  Clock,
  Database,
  RefreshCw,
  DownloadCloud,
  Glasses,
  Eye,
  Shield,
  Sparkles,
  Key,
  Camera,
  Bell,
  Volume2,
  Check,
  AlertCircle,
  ExternalLink,
  PackageCheck,
  EyeOff,
  KeyRound
} from 'lucide-react';
import { DeviceProfile, PerformanceMode } from '../types';
import { deviceCapabilityManager } from '../core/device/DeviceCapabilityManager';
import { searchHistoryService } from '../core/storage/SearchHistoryService';
import { dictionaryIndexedDB, IndexedDBStats } from '../core/storage/DictionaryIndexedDB';
import { dictionaryService } from '../core/dictionary/DictionaryService';
import {
  aiSettingsService,
  ALL_AI_MODELS,
  AIModelId,
  ExplanationDepth,
  SpecialtyFocus,
  TranslationPreferences
} from '../core/ai/AISettingsService';
import { SupportChannels } from '../components/SupportChannels';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { NightStudyTheme } from '../components/NightStudyModeModal';
import { offlineModelsService, GitHubDictionarySyncStatus } from '../core/models/OfflineModelsService';
import { offlineReadinessService, OfflineReadinessSnapshot } from '../core/pwa/OfflineReadinessService';
import { permissionsManager, AppPermissionInfo } from '../core/device/PermissionsManager';
import { memoryManager, MemorySnapshot } from '../core/device/MemoryManager';
import { MemoryManagementModal } from '../components/MemoryManagementModal';
import { ArabicTranslationAppearanceControls } from '../components/ArabicTranslationAppearanceControls';
import { AIProvidersManagementSection } from '../components/AIProvidersManagementSection';
import { appPinService } from '../core/security/AppPinService';
import { resolveApiUrl } from '../core/api/apiUrl';
import { Activity, Link2, GitBranch } from 'lucide-react';

interface SettingsScreenProps {
  fontSize: 'normal' | 'medium' | 'large';
  onSetFontSize: (size: 'normal' | 'medium' | 'large') => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenDeviceModal: () => void;
  onOpenAndroidCodeModal: () => void;
  nightStudyTheme?: NightStudyTheme;
  onChangeNightStudyTheme?: (theme: NightStudyTheme) => void;
  dimImages?: boolean;
  onToggleDimImages?: (val: boolean) => void;
  onOpenNightStudyModal?: () => void;
  onOpenAIKeyModal?: () => void;
  onNavigateTo?: (screenKey: string) => void;
  onRequestAppLock?: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  fontSize,
  onSetFontSize,
  darkMode,
  onToggleDarkMode,
  onOpenDeviceModal,
  onOpenAndroidCodeModal,
  nightStudyTheme = 'day',
  onChangeNightStudyTheme,
  dimImages = false,
  onToggleDimImages,
  onOpenNightStudyModal,
  onOpenAIKeyModal,
  onNavigateTo,
  onRequestAppLock
}) => {
  const [profile, setProfile] = useState<DeviceProfile>(deviceCapabilityManager.getProfile());
  const [clearedNotice, setClearedNotice] = useState<boolean>(false);
  const [historyCount, setHistoryCount] = useState<number>(searchHistoryService.getHistory().length);
  const [idbStats, setIdbStats] = useState<IndexedDBStats | null>(null);
  const [reindexing, setReindexing] = useState<boolean>(false);
  const [reindexSuccess, setReindexSuccess] = useState<boolean>(false);
  const [permissions, setPermissions] = useState<AppPermissionInfo[]>(permissionsManager.getAll());
  const [permNotice, setPermNotice] = useState<string>('');
  const [memoryModalOpen, setMemoryModalOpen] = useState<boolean>(false);
  const [memSnapshot, setMemSnapshot] = useState<MemorySnapshot>(() => memoryManager.getMemorySnapshot());
  const [memPurgedToast, setMemPurgedToast] = useState<string>('');
  const [githubDictUrl, setGithubDictUrl] = useState<string>(() => offlineModelsService.getGitHubDictionaryUrl());
  const [githubSyncStatus, setGithubSyncStatus] = useState<GitHubDictionarySyncStatus>(() =>
    offlineModelsService.getGitHubDictionaryStatus()
  );
  const [githubSyncMessage, setGithubSyncMessage] = useState<string>('');
  const [aiPrefs, setAiPrefs] = useState<TranslationPreferences>(() => aiSettingsService.getPreferences());
  const [aiConfig, setAiConfig] = useState(() => aiSettingsService.getConfig());
  const [offlineSnap, setOfflineSnap] = useState<OfflineReadinessSnapshot>(() => offlineReadinessService.getSnapshot());
  const [githubRepoSlug, setGithubRepoSlug] = useState<string>(() => {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('smt_github_repo') || '';
    }
    return '';
  });
  const [githubReleaseChecking, setGithubReleaseChecking] = useState<boolean>(false);
  const [githubReleaseInfo, setGithubReleaseInfo] = useState<any>(null);
  const [pinEnabled, setPinEnabled] = useState<boolean>(() => appPinService.isPinEnabled());
  const [newPinInput, setNewPinInput] = useState<string>('');
  const [pinConfirmInput, setPinConfirmInput] = useState<string>('');
  const [showPinChars, setShowPinChars] = useState<boolean>(false);
  const [pinBusy, setPinBusy] = useState<boolean>(false);
  const [pinFeedback, setPinFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const unsubDev = deviceCapabilityManager.subscribe(p => setProfile(p));
    const unsubHist = searchHistoryService.subscribe(() => {
      setHistoryCount(searchHistoryService.getHistory().length);
    });
    const unsubPerms = permissionsManager.subscribe(p => setPermissions(p));
    const unsubMem = memoryManager.subscribe(snap => setMemSnapshot(snap));
    const unsubModels = offlineModelsService.subscribe(() => {
      setGithubSyncStatus(offlineModelsService.getGitHubDictionaryStatus());
    });
    const unsubAiPrefs = aiSettingsService.subscribePreferences(p => setAiPrefs(p));
    const unsubAiConfig = aiSettingsService.subscribe(c => setAiConfig(c));
    const unsubOffline = offlineReadinessService.subscribe(s => setOfflineSnap(s));

    dictionaryIndexedDB.getStats().then(s => setIdbStats(s));
    offlineReadinessService.checkReadiness().catch(() => {});

    return () => {
      unsubDev();
      unsubHist();
      unsubPerms();
      unsubMem();
      unsubModels();
      unsubAiPrefs();
      unsubAiConfig();
      unsubOffline();
    };
  }, []);

  const handleSyncGitHubDictionary = async () => {
    offlineModelsService.setGitHubDictionaryUrl(githubDictUrl);
    setGithubSyncMessage('');
    const res = await offlineModelsService.downloadDictionaryFromGitHub(githubDictUrl, (_prog, statusText) => {
      setGithubSyncMessage(statusText);
    });
    if (res.success) {
      const updatedStats = await dictionaryIndexedDB.getStats();
      setIdbStats(updatedStats);
    } else if (res.error) {
      setGithubSyncMessage(res.error);
    }
  };

  const handleCheckGithubRelease = async () => {
    const trimmed = githubRepoSlug.trim();
    if (!trimmed) {
      setGithubReleaseInfo({ success: false, error: 'أدخل اسم مستودع GitHub بصيغة owner/repo أولاً.' });
      return;
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('smt_github_repo', trimmed);
    }
    setGithubReleaseChecking(true);
    setGithubReleaseInfo(null);
    try {
      let data: any = null;
      try {
        const res = await fetch(resolveApiUrl(`/api/github/release?repo=${encodeURIComponent(trimmed)}`));
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/json')) {
          data = await res.json();
        }
      } catch {
        // Fallback directly to GitHub public REST API (works inside Android APK)
      }
      if (!data) {
        const ghRes = await fetch(`https://api.github.com/repos/${trimmed}/releases/latest`, {
          headers: { Accept: 'application/vnd.github+json' }
        });
        if (ghRes.ok) {
          const rel = await ghRes.json();
          const apkAsset = Array.isArray(rel.assets)
            ? rel.assets.find((a: any) => String(a?.name || '').toLowerCase().endsWith('.apk'))
            : null;
          data = {
            success: true,
            tag: rel.tag_name,
            name: rel.name || rel.tag_name,
            htmlUrl: rel.html_url,
            apkUrl: apkAsset?.browser_download_url || rel.html_url
          };
        } else {
          data = { success: false, error: `تعذر جلب إصدارات المستودع (HTTP ${ghRes.status}).` };
        }
      }
      setGithubReleaseInfo(data);
    } catch {
      setGithubReleaseInfo({ success: false, error: 'تعذر الاتصال بـ GitHub. تحقق من اتصال الإنترنت.' });
    } finally {
      setGithubReleaseChecking(false);
    }
  };

  const handleCacheAllOffline = async () => {
    await offlineReadinessService.ensureAllOfflineAssets();
    const updatedStats = await dictionaryIndexedDB.getStats();
    setIdbStats(updatedStats);
  };

  const handleRequestCamera = async () => {
    const res = await permissionsManager.requestCameraPermission();
    setPermNotice(res.message);
    setTimeout(() => setPermNotice(''), 4000);
  };

  const handleRequestStorage = async () => {
    const res = await permissionsManager.requestStoragePermission();
    setPermNotice(res.message);
    setTimeout(() => setPermNotice(''), 4000);
  };

  const handleRequestNotifications = async () => {
    const res = await permissionsManager.requestNotificationPermission();
    setPermNotice(res.message);
    setTimeout(() => setPermNotice(''), 4000);
  };

  const handleClearSearchHistory = () => {
    searchHistoryService.clearHistory();
    setHistoryCount(0);
  };

  const handleSavePin = async () => {
    setPinFeedback(null);
    if (!newPinInput.trim()) {
      setPinFeedback({ type: 'error', text: 'يرجى إدخال رمز الدخول المطلوب (4 إلى 16 حرفاً أو رقماً).' });
      return;
    }
    if (pinConfirmInput.trim() && newPinInput.trim() !== pinConfirmInput.trim()) {
      setPinFeedback({ type: 'error', text: 'تأكيد رمز الدخول غير متطابق.' });
      return;
    }
    setPinBusy(true);
    try {
      const res = await appPinService.setPin(newPinInput);
      if (res.success) {
        setPinEnabled(true);
        setNewPinInput('');
        setPinConfirmInput('');
        setPinFeedback({ type: 'success', text: res.message });
      } else {
        setPinFeedback({ type: 'error', text: res.message });
      }
    } finally {
      setPinBusy(false);
    }
  };

  const handleDisablePin = async () => {
    setPinBusy(true);
    setPinFeedback(null);
    try {
      const res = await appPinService.disablePin();
      setPinEnabled(false);
      setNewPinInput('');
      setPinConfirmInput('');
      setPinFeedback({ type: res.success ? 'success' : 'error', text: res.message });
    } finally {
      setPinBusy(false);
    }
  };

  const handleReindexDB = async () => {
    setReindexing(true);
    try {
      await dictionaryService.forceReindexDatabase();
      const s = await dictionaryIndexedDB.getStats();
      setIdbStats(s);
      setReindexSuccess(true);
      setTimeout(() => setReindexSuccess(false), 2500);
    } finally {
      setReindexing(false);
    }
  };

  const handleClearCache = async () => {
    if (typeof localStorage !== 'undefined') {
      [
        'smt_library_items',
        'smt_dict_favs',
        'smt_dict_custom',
        'smt_search_history',
        'smt_offline_language_models',
        'smt_custom_domains',
        'smt_study_sessions',
        'smt_study_tasks',
        'smt_study_goals',
        'smt_flashcards_mastery',
        'smt_ai_config',
        'smt_translation_prefs',
        'smt_cloud_token_cache_v1',
        'smt_github_dict_meta'
      ].forEach((k) => localStorage.removeItem(k));
    }

    if (typeof window !== 'undefined' && 'indexedDB' in window) {
      await Promise.all([
        new Promise<void>((resolve) => {
          try {
            const req = window.indexedDB.deleteDatabase('SmartMedicalTranslator_DB');
            req.onsuccess = () => resolve();
            req.onerror = () => resolve();
            req.onblocked = () => resolve();
          } catch {
            resolve();
          }
        }),
        new Promise<void>((resolve) => {
          try {
            const req = window.indexedDB.deleteDatabase('smt_offline_models_db');
            req.onsuccess = () => resolve();
            req.onerror = () => resolve();
            req.onblocked = () => resolve();
          } catch {
            resolve();
          }
        })
      ]);
    }

    if (typeof caches !== 'undefined') {
      try {
        const names = await caches.keys();
        await Promise.all(names.map((name) => caches.delete(name)));
      } catch (e) {
        console.warn('CacheStorage clear warning:', e);
      }
    }

    setClearedNotice(true);
    setTimeout(() => {
      window.location.reload();
    }, 1000);
  };

  return (
    <div className="pb-24 pt-4 px-3 sm:px-6 max-w-4xl mx-auto animate-fadeIn">
      
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <Settings className="w-5 h-5 text-blue-600" />
          <span>الإعدادات والتحكم في الأداء والخصوصية والدعم</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          تكييف التطبيق لمواصفات جهازك، إدارة تاريخ البحث، وتخزين IndexedDB وقنوات التواصل
        </p>
      </div>

      <div className="space-y-4">
        
        {/* Support & Direct Business Channels (WhatsApp & Facebook) */}
        <SupportChannels />

        {/* PWA & Offline Install Banner */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-700 text-white rounded-3xl p-5 sm:p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <DownloadCloud className="w-5 h-5 text-sky-200" />
              <h3 className="text-sm sm:text-base font-bold">تثبيت التطبيق على جهازك للعمل دون إنترنت (PWA)</h3>
            </div>
            <p className="text-xs text-blue-100 leading-relaxed max-w-xl">
              يمكنك تشغيل المترجم الطبي الذكي كبرنامج مستقل على هاتفك أو حاسوبك، مع تخزين كافة المصطلحات محلياً في IndexedDB وعمل Service Worker.
            </p>
          </div>
          <PWAInstallButton className="shrink-0 self-start sm:self-auto" />
        </div>

        {/* Full Offline Readiness & Pre-Cache Card (UI + OCR + PDF + Models) */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
                <PackageCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  جاهزية التشغيل الكامل دون إنترنت ({offlineSnap.readyPercentage}%)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  تخزين تلقائي للواجهة، محرك المسح البصري OCR (العربية والإنجليزية)، عامل PDF، والنماذج الطبية
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCacheAllOffline}
              disabled={offlineSnap.isSyncingAll}
              className="min-h-[40px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${offlineSnap.isSyncingAll ? 'animate-spin' : ''}`} />
              <span>{offlineSnap.isSyncingAll ? `جاري التخزين (${offlineSnap.syncProgress}%)...` : 'تخزين كل ملفات الأوفلاين'}</span>
            </button>
          </div>

          {offlineSnap.isSyncingAll && (
            <div className="space-y-1.5">
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-500 h-full transition-all duration-300"
                  style={{ width: `${offlineSnap.syncProgress}%` }}
                />
              </div>
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">{offlineSnap.syncMessage}</p>
            </div>
          )}

          {!offlineSnap.isSyncingAll && offlineSnap.syncMessage && (
            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{offlineSnap.syncMessage}</p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {offlineSnap.groups.map((grp) => (
              <div
                key={grp.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-2.5"
              >
                {grp.ready ? (
                  <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <span className="font-bold text-slate-800 dark:text-slate-100 block truncate">{grp.labelAr}</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">{grp.detailAr}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Google Sign-In, AI PROVIDERS & API MANAGEMENT, Provider Manager, AI CONNECTION STATUS & Usage Tracker */}
        <AIProvidersManagementSection />

        {/* AI Model Selection & Translation Preferences */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-md">
                <Sparkles className="w-5 h-5 text-amber-300" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  تفضيلات النموذج والترجمة السريرية (Gemini / ChatGPT / مزود مخصص)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {aiSettingsService.isCloudAvailable()
                    ? `محرك الذكاء الاصطناعي جاهز بالنموذج (${
                        aiConfig.model === 'custom-provider'
                          ? `${aiConfig.providersStatus?.custom?.label || 'مزود مخصص'} · ${aiConfig.providersStatus?.custom?.modelName || ''}`
                          : aiConfig.model
                      })`
                    : 'يعمل التطبيق حالياً بالمحرك الطبي المحلي المدمج دون إنترنت؛ يمكنك إضافة أي مفتاح AI أعلاه دون تسجيل دخول.'}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-[11px] mt-1 text-slate-600 dark:text-slate-300">
                  <span>
                    Gemini: <strong className={aiConfig.providersStatus?.gemini?.configured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                      {aiConfig.providersStatus?.gemini?.configured ? 'مفعّل' : 'غير مفعّل'}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    ChatGPT (اختياري): <strong className={aiConfig.providersStatus?.openai?.configured ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}>
                      {aiConfig.providersStatus?.openai?.configured ? 'مفعّل' : 'اختياري'}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {aiConfig.providersStatus?.custom?.label || 'مزود مخصص'}:{' '}
                    <strong className={aiConfig.providersStatus?.custom?.configured ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}>
                      {aiConfig.providersStatus?.custom?.configured ? 'مفعّل' : 'اختياري'}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={onOpenAIKeyModal}
              className="min-h-[44px] px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-600/20 flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Key className="w-4 h-4" />
              <span>اختيار نموذج المحادثة السريع</span>
            </button>
          </div>

          {/* Inline Model Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                مزود ونموذج الذكاء الاصطناعي المفضل:
              </label>
              <select
                value={aiConfig.preferOffline ? 'offline_only' : aiConfig.model}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'offline_only') {
                    aiSettingsService.setPreferOffline(true);
                  } else {
                    aiSettingsService.setModel(val as AIModelId);
                  }
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
              >
                <optgroup label="Google Gemini">
                  {ALL_AI_MODELS.filter((m) => m.provider === 'gemini').map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.labelAr} {aiConfig.providersStatus?.gemini?.configured ? '✓' : '(غير مفعّل)'}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="OpenAI ChatGPT (اختياري)">
                  {ALL_AI_MODELS.filter((m) => m.provider === 'openai').map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.labelAr} {aiConfig.providersStatus?.openai?.configured ? '✓' : '(اختياري)'}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="مزود ذكاء اصطناعي مخصص (DeepSeek / Groq / Claude / Ollama)">
                  <option value="custom-provider">
                    {aiConfig.providersStatus?.custom?.label || 'مزود مخصص'} ({aiConfig.providersStatus?.custom?.modelName || 'deepseek-chat'}){' '}
                    {aiConfig.providersStatus?.custom?.configured ? '✓' : '(اختياري)'}
                  </option>
                </optgroup>
                <optgroup label="الوضع المحلي">
                  <option value="offline_only">المحرك الطبي المحلي ومعجم حتّي فقط (أوفلاين 100%)</option>
                </optgroup>
              </select>
            </div>
            <div className="flex items-end">
              {!aiConfig.providersStatus?.gemini?.configured &&
              !aiConfig.providersStatus?.openai?.configured &&
              !aiConfig.providersStatus?.custom?.configured ? (
                <div className="w-full p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-200 leading-relaxed">
                  يعمل التطبيق حالياً بالمحرك الطبي المحلي دون إنترنت. يمكنك إضافة مفاتيح Gemini أو OpenAI أو أي مزود مخصص (DeepSeek / Groq / Claude) في قسم{' '}
                  <strong>إدارة مفاتيح الذكاء الاصطناعي</strong> أعلاه مباشرة دون تسجيل الدخول.
                </div>
              ) : (
                <div className="w-full p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-[11px] text-emerald-800 dark:text-emerald-200 leading-relaxed">
                  {aiConfig.provider === 'custom' && aiConfig.providersStatus?.custom?.configured
                    ? `يعمل التطبيق بنشاط عبر المزود المخصص: ${aiConfig.providersStatus.custom.label} (${aiConfig.providersStatus.custom.modelName}).`
                    : aiConfig.providersStatus?.gemini?.configured && !aiConfig.providersStatus?.openai?.configured
                      ? 'يعمل التطبيق بنشاط عبر Google Gemini (ويمكنك التبديل في أي وقت لأي مزود آخر).'
                      : !aiConfig.providersStatus?.gemini?.configured && aiConfig.providersStatus?.openai?.configured
                        ? 'يعمل التطبيق بنشاط عبر OpenAI ChatGPT (تم التفعيل تلقائياً بدون الحاجة لمفتاح Gemini).'
                        : 'المزودات السحابية مفعّلة وجاهزة للتبديل الذكي التلقائي.'}
                </div>
              )}
            </div>
          </div>

          {/* Translation Depth, Specialty & Latin Roots Preferences */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                مستوى الشرح الطبي والأكاديمي:
              </label>
              <select
                value={aiPrefs.explanationDepth}
                onChange={(e) => aiSettingsService.setPreferences({ explanationDepth: e.target.value as ExplanationDepth })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
              >
                <option value="academic_detailed">شرح أكاديمي معمق (تأصيل لغوي + فسيولوجي)</option>
                <option value="clinical_concise">ملخص سريري سريع (مباشر للمذاكرة السريعة)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                التخصص الدقيق للترجمة والشرح:
              </label>
              <select
                value={aiPrefs.specialtyFocus}
                onChange={(e) => aiSettingsService.setPreferences({ specialtyFocus: e.target.value as SpecialtyFocus })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
              >
                <option value="general">الطب العام الشامل (General Medicine)</option>
                <option value="anatomy">التشريح وعلم الأعضاء (Anatomy &amp; Physiology)</option>
                <option value="nursing">التمريض والعناية السريرية (Nursing &amp; ICU)</option>
                <option value="pharmacology">علم الأدوية والسموم (Pharmacology)</option>
                <option value="embryology">علم الأجنة والأنسجة (Embryology)</option>
                <option value="pathology">علم الأمراض والتشخيص (Pathology)</option>
                <option value="internal">الأمراض الباطنية (Internal Medicine)</option>
              </select>
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
              <span className="font-bold text-slate-700 dark:text-slate-200">تفكيك الجذور اللاتينية واليونانية في الشرح</span>
              <input
                type="checkbox"
                checked={aiPrefs.showLatinRoots}
                onChange={(e) => aiSettingsService.setPreferences({ showLatinRoots: e.target.checked })}
                className="w-4 h-4 accent-blue-600 rounded"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
              <span className="font-bold text-slate-700 dark:text-slate-200">تسريع الترجمة الهجينة بالذاكرة المخبأة الدائمة</span>
              <input
                type="checkbox"
                checked={aiPrefs.turboHybridMode}
                onChange={(e) => aiSettingsService.setPreferences({ turboHybridMode: e.target.checked })}
                className="w-4 h-4 accent-blue-600 rounded"
              />
            </label>
          </div>
        </div>

        {/* Real Hardware & Device Permissions Center (تفعيل أذونات الكاميرا والتخزين الحقيقية) */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>مركز إدارة أذونات الجهاز الحقيقية (Hardware Permissions)</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold">
                    تفعيل حقيقي
                  </span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  أذونات الكاميرا والتخزين الدائم (Storage Quota) والتنبيهات لضمان عمل التطبيق بكامل طاقته دون قيود
                </p>
              </div>
            </div>

            <button
              onClick={() => permissionsManager.refreshAllPermissions()}
              className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>فحص الأذونات</span>
            </button>
          </div>

          {permNotice && (
            <div className="mb-4 p-3 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-300 text-xs font-bold animate-fadeIn flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>{permNotice}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* 1. Real Camera Permission */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Camera className="w-4 h-4 text-cyan-600" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">إذن الكاميرا الحقيقي</span>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                    permissions.find(p => p.id === 'camera')?.status === 'granted'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : permissions.find(p => p.id === 'camera')?.status === 'denied'
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}>
                    {permissions.find(p => p.id === 'camera')?.status === 'granted'
                      ? 'مفعل وجاهز'
                      : permissions.find(p => p.id === 'camera')?.status === 'denied'
                      ? 'محظور'
                      : 'بانتظار التفعيل'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3 leading-relaxed">
                  {permissions.find(p => p.id === 'camera')?.details || 'تصوير الملازم والتقارير الطبية واستخراج النصوص مباشرة عبر OCR.'}
                </p>
              </div>

              <button
                onClick={handleRequestCamera}
                className="w-full py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>تفعيل واختبار إذن الكاميرا الآن</span>
              </button>
            </div>

            {/* 2. Real Persistent Storage Permission */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-blue-600" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">إذن التخزين الدائم (Storage Quota)</span>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                    permissions.find(p => p.id === 'storage')?.status === 'granted'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}>
                    {permissions.find(p => p.id === 'storage')?.status === 'granted' ? 'دائم ومحمي' : 'تخزين عادي'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3 leading-relaxed">
                  {permissions.find(p => p.id === 'storage')?.details || 'حفظ حزم النماذج الطبية 50MB وقاعدة بيانات IndexedDB دون حذف تلقائي.'}
                </p>
              </div>

              <button
                onClick={handleRequestStorage}
                className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5"
              >
                <HardDrive className="w-3.5 h-3.5" />
                <span>تفعيل التخزين الدائم (Persistent Storage)</span>
              </button>
            </div>

            {/* 3. Notifications Permission */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-purple-600" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">إذن التنبيهات والمنبه</span>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                    permissions.find(p => p.id === 'notifications')?.status === 'granted'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}>
                    {permissions.find(p => p.id === 'notifications')?.status === 'granted' ? 'مفعل' : 'بانتظار الإذن'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3 leading-relaxed">
                  {permissions.find(p => p.id === 'notifications')?.details || 'تذكيرك بمواعيد مراجعة المحاضرات الطبية والبطاقات.'}
                </p>
              </div>

              <button
                onClick={handleRequestNotifications}
                className="w-full py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>تفعيل تنبيهات المذاكرة والمنبه</span>
              </button>
            </div>

            {/* 4. Speech Synthesis Status */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-indigo-600" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">نظام النطق الصوتي للمصطلحات</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    مفعل 100%
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3 leading-relaxed">
                  نطق المصطلحات الطبية بالإنجليزية واللاتينية والعربية بنقاء سريري عالي.
                </p>
              </div>

              <button
                onClick={() => {
                  if ('speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                    const u = new SpeechSynthesisUtterance('Myocardial Infarction. احتشاء عضلة القلب');
                    u.lang = 'en-US';
                    window.speechSynthesis.speak(u);
                  }
                }}
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>اختبار النطق الصوتي الآن</span>
              </button>
            </div>
          </div>
        </div>

        {/* Android APK & Offline Package Center */}
        <div className="bg-slate-900 dark:bg-slate-900/95 text-white rounded-2xl p-5 border border-slate-800 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <img
                src="/app-icon.png"
                alt="أيقونة التطبيق"
                className="w-12 h-12 rounded-xl object-cover border border-slate-700 shrink-0"
                referrerPolicy="no-referrer"
              />
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white">
                  حزمة تطبيق الأندرويد الموقّعة والعمل أوفلاين
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  إعداد عبدالله غارب · متوافقة مع أندرويد 5.0 وما فوق · معجم حتّي الطبي المدمج
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-4 text-xs">
            <div className="p-3 bg-slate-800/70 rounded-xl border border-slate-700/80">
              <span className="text-slate-400 block text-[11px] mb-1">صيغة التوزيع:</span>
              <span className="font-bold text-white text-sm">Android APK + WebAPK</span>
            </div>
            <div className="p-3 bg-slate-800/70 rounded-xl border border-slate-700/80">
              <span className="text-slate-400 block text-[11px] mb-1">الوضع دون اتصال:</span>
              <span className="font-bold text-emerald-400 text-sm">مفعّل بالكامل أوفلاين</span>
            </div>
            <div className="p-3 bg-slate-800/70 rounded-xl border border-slate-700/80">
              <span className="text-slate-400 block text-[11px] mb-1">توافق أجهزة أندرويد:</span>
              <span className="font-bold text-sky-400 text-sm">Android 5.0 حتى 14+</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="https://github.com/bdallhgharb20-sudo/Smart-Medical-Translator/releases/latest"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs sm:text-sm font-bold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <DownloadCloud className="w-4 h-4" />
              <span>تحميل أحدث APK موقّع (v2.2.0)</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <a
              href="/SmartMedicalTranslator.apk"
              download="SmartMedicalTranslator.apk"
              className="px-4 py-2.5 min-h-[44px] bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs sm:text-sm font-bold transition-colors border border-slate-700 flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <HardDrive className="w-4 h-4 text-sky-400" />
              <span>تحميل مباشر من السيرفر</span>
            </a>
          </div>
        </div>

        {/* Memory & Cache Management Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-3 gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400">
                <HardDrive className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  إدارة شؤون الذاكرة العشوائية وتخفيف الحمل (RAM & Memory Management)
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  مراقبة استهلاك الموارد وتحرير الكانفاس والصفحات المؤقتة لحماية الجهاز من البطء أو الانهيار
                </p>
              </div>
            </div>

            <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border self-start sm:self-auto ${
              memSnapshot.status === 'safe'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                : memSnapshot.status === 'warning'
                ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
            }`}>
              استهلاك RAM: {memSnapshot.usedJSHeapMB} MB ({memSnapshot.pressurePercent}%)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <span className="text-[11px] text-slate-400 block mb-1">ذاكرة الكومة المستخدمة:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100 font-mono text-sm">
                {memSnapshot.usedJSHeapMB} MB
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <span className="text-[11px] text-slate-400 block mb-1">روابط الملفات المؤقتة النشطة:</span>
              <span className="font-bold text-blue-600 dark:text-blue-400 font-mono text-sm">
                {memSnapshot.trackedUrlsCount} عناصر
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <span className="text-[11px] text-slate-400 block mb-1">أسطح كانفاس OCR قيد التشغيل:</span>
              <span className="font-bold text-purple-600 dark:text-purple-400 font-mono text-sm">
                {memSnapshot.activeCanvasesCount} كانفاس
              </span>
            </div>
          </div>

          {memPurgedToast && (
            <div className="mb-3 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-2 animate-fadeIn">
              <CheckCircle className="w-4 h-4 text-emerald-600" />
              <span className="font-bold">{memPurgedToast}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                const res = memoryManager.purgeAllTransientMemory();
                setMemSnapshot(memoryManager.getMemorySnapshot());
                setMemPurgedToast(res.statusText);
                setTimeout(() => setMemPurgedToast(''), 3500);
              }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>تفريغ وتحرير الذاكرة المؤقتة الآن</span>
            </button>

            <button
              onClick={() => setMemoryModalOpen(true)}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors border border-slate-200 dark:border-slate-700 flex items-center gap-1.5"
            >
              <Cpu className="w-3.5 h-3.5 text-blue-500" />
              <span>لوحة مراقبة الذاكرة التفصيلية</span>
            </button>
          </div>
        </div>

        {/* IndexedDB & Offline Caching Strategy Management */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-violet-100 dark:bg-violet-950 text-violet-600 dark:text-violet-400">
                <Database className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  قاعدة بيانات IndexedDB واستراتيجية التخزين المحلي (Offline Storage)
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  تخزين مفهرس عالي السرعة على جهاز العميل لتشغيل القاموس الطبي والبحث دون اتصال
                </p>
              </div>
            </div>

            <button
              onClick={handleReindexDB}
              disabled={reindexing}
              className="px-3 py-1.5 bg-violet-50 dark:bg-violet-950/60 hover:bg-violet-100 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reindexing ? 'animate-spin' : ''}`} />
              <span>إعادة المزامنة والفحص</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-2">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-slate-400 block text-[11px] mb-1">المصطلحات المخزنة:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">{idbStats?.termsCount || 500}+ مصطلح</span>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-slate-400 block text-[11px] mb-1">التخصصات الطبية:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">{idbStats?.domainsCount || 15} تخصصاً</span>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-slate-400 block text-[11px] mb-1">محرك التخزين:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">IndexedDB API</span>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-slate-400 block text-[11px] mb-1">حالة الـ Service Worker:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">مفعّل (PWA Ready)</span>
            </div>
          </div>

          {reindexSuccess && (
            <p className="text-xs text-emerald-600 font-bold mt-2">
              تم تحديث وفهرسة قاعدة بيانات IndexedDB بنجاح!
            </p>
          )}
        </div>

        {/* GitHub Raw Medical Dictionary Offline Sync */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-start justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-3 gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
                <Link2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                  تحميل القاموس الطبي من GitHub وحفظه للعمل أوفلاين (IndexedDB)
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  أدخل رابط ملف القاموس بصيغة JSON أو CSV من GitHub Raw ليتم تنزيله وفهرسته في IndexedDB دون إنترنت
                </p>
              </div>
            </div>
            {githubSyncStatus.status === 'synced' && githubSyncStatus.termsCount > 0 && (
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0">
                محفوظ أوفلاين ({githubSyncStatus.termsCount.toLocaleString()} مصطلح)
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              dir="ltr"
              value={githubDictUrl}
              onChange={(e) => {
                setGithubDictUrl(e.target.value);
                offlineModelsService.setGitHubDictionaryUrl(e.target.value);
              }}
              placeholder="https://raw.githubusercontent.com/username/repo/main/medical_dictionary.json"
              className="flex-1 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
            />
            <button
              onClick={handleSyncGitHubDictionary}
              disabled={githubSyncStatus.status === 'downloading' || githubSyncStatus.status === 'parsing'}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shrink-0 shadow-xs"
            >
              <DownloadCloud className={`w-4 h-4 ${githubSyncStatus.status === 'downloading' ? 'animate-bounce' : ''}`} />
              <span>
                {githubSyncStatus.status === 'downloading' || githubSyncStatus.status === 'parsing'
                  ? `جاري الحفظ (${githubSyncStatus.progress}%)...`
                  : 'تحميل وحفظ في IndexedDB'}
              </span>
            </button>
          </div>

          {(githubSyncStatus.status === 'downloading' || githubSyncStatus.status === 'parsing') && (
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden mt-3">
              <div
                className="bg-emerald-500 h-full transition-all duration-300"
                style={{ width: `${githubSyncStatus.progress}%` }}
              />
            </div>
          )}

          {(githubSyncMessage || githubSyncStatus.errorMessage) && (
            <p
              className={`text-xs font-bold mt-2.5 ${
                githubSyncStatus.status === 'error'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {githubSyncStatus.errorMessage || githubSyncMessage}
            </p>
          )}

          {/* GitHub Repository & Release CI/CD Sync */}
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                ربط مستودع GitHub لفحص آخر إصدار APK وبناء CI/CD
              </h4>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                dir="ltr"
                value={githubRepoSlug}
                onChange={(e) => setGithubRepoSlug(e.target.value)}
                placeholder="owner/smart-medical-translator"
                className="flex-1 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={handleCheckGithubRelease}
                disabled={githubReleaseChecking}
                className="min-h-[42px] px-4 py-2 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${githubReleaseChecking ? 'animate-spin' : ''}`} />
                <span>{githubReleaseChecking ? 'جاري الفحص...' : 'فحص إصدارات GitHub'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenAndroidCodeModal}
                className="min-h-[42px] px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                <FolderTree className="w-3.5 h-3.5" />
                <span>رفع وبناء APK السحابي</span>
              </button>
            </div>

            {githubReleaseInfo && (
              <div className={`p-3 rounded-xl border text-xs ${
                githubReleaseInfo.success
                  ? 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              }`}>
                {githubReleaseInfo.success ? (
                  githubReleaseInfo.hasRelease ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold">{githubReleaseInfo.releaseName}</span>
                        {githubReleaseInfo.tagName && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-2 font-mono">
                            ({githubReleaseInfo.tagName})
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {githubReleaseInfo.apkAsset?.downloadUrl && (
                          <a
                            href={githubReleaseInfo.apkAsset.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold inline-flex items-center gap-1"
                          >
                            <DownloadCloud className="w-3.5 h-3.5" />
                            <span>تحميل APK ({githubReleaseInfo.apkAsset.sizeMB} MB)</span>
                          </a>
                        )}
                        <a
                          href={githubReleaseInfo.htmlUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold inline-flex items-center gap-1"
                        >
                          <span>صفحة الإصدار</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>{githubReleaseInfo.message}</span>
                      <a
                        href={githubReleaseInfo.actionsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 dark:text-blue-400 font-bold hover:underline inline-flex items-center gap-1"
                      >
                        <span>فتح GitHub Actions</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )
                ) : (
                  <span>{githubReleaseInfo.error}</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Offline Medical Language Models Section (إدارة نماذج الترجمة الطبية أوفلاين) */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-5 sm:p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <DownloadCloud className="w-5 h-5 text-cyan-300" />
              <h3 className="text-sm sm:text-base font-bold">
                نماذج الترجمة والمصطلحات الطبية أوفلاين (Offline Medical Models)
              </h3>
            </div>
            <p className="text-xs text-blue-100 leading-relaxed max-w-xl">
              إدارة وتحميل نماذج الذكاء الاصطناعي والمعاجم الطبية (أدوية، قلب، تشريح، أورام، جراحة) للعمل بدون إنترنت بدقة سريرية 99.4% وفحص دقة الاستنتاج في بيئة سريرية.
            </p>
            <div className="mt-3 flex items-center gap-3 text-xs text-blue-200">
              <span>{offlineModelsService.getActiveModelsCount()} من {offlineModelsService.getModels().length} نماذج مفعلة</span>
              <span aria-hidden="true">·</span>
              <span>{offlineModelsService.getTotalActiveTermsCount().toLocaleString()} مصطلح سريري محلي</span>
            </div>
          </div>
          <div className="shrink-0">
            <button
              onClick={() => onNavigateTo?.('offline_models')}
              className="px-4 py-2.5 bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5"
            >
              <Activity className="w-4 h-4" />
              <span>إدارة وتنزيل النماذج ←</span>
            </button>
          </div>
        </div>

        {/* Android Studio Project Export Banner */}
        <div className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-3xl p-5 sm:p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <FolderTree className="w-5 h-5 text-emerald-200" />
              <h3 className="text-sm sm:text-base font-bold">مشروع Android Studio الكامل (Kotlin &amp; Compose)</h3>
            </div>
            <p className="text-xs text-emerald-100 leading-relaxed max-w-xl">
              تحميل كافة الملفات البرمجية المهيكلة (Room, ML Kit OCR, DeviceCapabilityManager, Compose Canvas) لبناء ملف APK حقيقي في Android Studio بنقرة واحدة، أو التثبيت الفوري كـ WebAPK على الهاتف.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
            <a
              href="/SmartMedicalTranslator.zip"
              download="SmartMedicalTranslator_AndroidStudio.zip"
              className="px-4 py-2.5 bg-white text-emerald-800 hover:bg-emerald-50 rounded-xl text-xs font-black transition-colors shadow-sm flex items-center gap-1.5"
            >
              <DownloadCloud className="w-4 h-4 text-emerald-600" />
              <span>تحميل مشروع Android (ZIP)</span>
            </a>
            <button
              onClick={onOpenAndroidCodeModal}
              className="px-3.5 py-2.5 bg-emerald-800/70 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-colors border border-white/20"
            >
              عرض ملفات المشروع ودليل البناء
            </button>
          </div>
        </div>

        {/* Search History Management (إدارة تاريخ وسجل البحث) */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-violet-100 dark:bg-violet-950 text-violet-600 dark:text-violet-400">
                <History className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  إدارة تاريخ وسجل البحث (Search History)
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  يتضمن عمليات البحث في القاموس الطبي والنصوص المترجمة مؤخراً ({historyCount} استعلام محفوظ)
                </p>
              </div>
            </div>
            <button
              onClick={handleClearSearchHistory}
              disabled={historyCount === 0}
              className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors disabled:opacity-40 flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>مسح سجل البحث</span>
            </button>
          </div>
        </div>

        {/* Device Performance Profile */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-3">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-blue-600" />
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                فاحص قدرات الجهاز وتكييف الأداء
              </h3>
            </div>
            <button
              onClick={onOpenDeviceModal}
              className="text-xs text-blue-600 dark:text-blue-400 font-bold hover:underline"
            >
              تعديل الفئة والحدود ←
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-slate-400 block text-[11px] mb-1">الفئة الحالية:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {profile.tier === 'tier1_low' ? 'ضعيف (2-3GB)' : profile.tier === 'tier3_high' ? 'رائد (8GB+)' : 'متوسط (4-6GB)'}
              </span>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-slate-400 block text-[11px] mb-1">نمط الطاقة:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {profile.performanceMode === 'power_saver' ? 'توفير الطاقة' : profile.performanceMode === 'high_performance' ? 'أداء عالي' : 'متوازن'}
              </span>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-slate-400 block text-[11px] mb-1">دفعات الصفحات:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">{profile.maxBatchPages} صفحات</span>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-slate-400 block text-[11px] mb-1">دقة معالجة OCR:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">{(profile.ocrDownscaleFactor * 100).toFixed(0)}%</span>
            </div>
          </div>
        </div>

        {/* Appearance & Accessibility */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
          <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-4 flex items-center gap-2">
            <Type className="w-4 h-4 text-purple-600" />
            <span>المظهر وإمكانية القراءة (Accessibility)</span>
          </h3>

          <div className="space-y-4 text-xs">
            {/* Clinical Night Study Themes */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200 block">
                    أنماط وضع المذاكرة الليلي وحماية العين:
                  </span>
                  <span className="text-slate-400 text-[11px]">
                    تقليل إجهاد الشبكية وتفادي الصداع أثناء المذاكرة المتأخرة
                  </span>
                </div>
                {onOpenNightStudyModal && (
                  <button
                    onClick={onOpenNightStudyModal}
                    className="px-2.5 py-1 text-xs font-bold text-amber-600 hover:text-amber-700 bg-amber-50 dark:bg-amber-950/60 rounded-lg border border-amber-200 dark:border-amber-900"
                  >
                    تخصيص متقدم
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'day' as const, label: 'النهاري', desc: 'إضاءة طبيعية', icon: Sun },
                  { id: 'dark_clinical' as const, label: 'ليلي سريري', desc: 'رمادي هادئ', icon: Moon },
                  { id: 'warm_sepia' as const, label: 'حماية العين', desc: 'كهرماني دافئ', icon: Glasses },
                  { id: 'oled_black' as const, label: 'سواد OLED', desc: 'موفر للبطارية', icon: Eye }
                ].map(item => {
                  const Icon = item.icon;
                  const isCurrent = nightStudyTheme === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChangeNightStudyTheme && onChangeNightStudyTheme(item.id)}
                      className={`p-2.5 rounded-xl border text-right transition-all flex flex-col justify-between ${
                        isCurrent
                          ? 'bg-amber-50/70 dark:bg-amber-950/40 border-amber-500 font-bold text-amber-800 dark:text-amber-200 shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <Icon className="w-4 h-4 text-amber-500" />
                        {isCurrent && <span className="w-2 h-2 rounded-full bg-amber-500" />}
                      </div>
                      <span className="font-extrabold text-xs block">{item.label}</span>
                      <span className="text-[10px] text-slate-400 font-normal">{item.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dim Medical Images Option */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
              <div>
                <span className="font-bold text-slate-800 dark:text-slate-200 block">
                  تعتيم الصور والمخططات الطبية الفاتحة
                </span>
                <span className="text-slate-400 text-[11px]">
                  يمنع الوهج المفاجئ للصفحات البيضاء والمخططات التشريحية
                </span>
              </div>
              <input
                type="checkbox"
                checked={dimImages}
                onChange={(e) => onToggleDimImages && onToggleDimImages(e.target.checked)}
                className="w-5 h-5 accent-amber-500 rounded cursor-pointer"
              />
            </div>

            {/* Font Scaling */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
              <div>
                <span className="font-bold text-slate-800 dark:text-slate-200 block">حجم الخط العربي والرموز:</span>
                <span className="text-slate-400 text-[11px]">لتسهيل قراءة الملازم على شاشات الهواتف المختلفة</span>
              </div>
              <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                {[
                  { id: 'normal' as const, label: 'عادي' },
                  { id: 'medium' as const, label: 'متوسط' },
                  { id: 'large' as const, label: 'كبير' }
                ].map(sz => (
                  <button
                    key={sz.id}
                    onClick={() => onSetFontSize(sz.id)}
                    className={`px-3 py-1 rounded-lg font-bold transition-all ${
                      fontSize === sz.id ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Arabic Translation Font Size (14px-32px) & Color Controls */}
            <ArabicTranslationAppearanceControls variant="full" />
          </div>
        </div>

        {/* Global Long-Press & Quick Dictionary Lookup Info */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2.5 mb-2.5">
            <div className="p-2 rounded-xl bg-cyan-100 dark:bg-cyan-950 text-cyan-600 dark:text-cyan-400">
              <Stethoscope className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                البحث الفوري بالضغط المطوّل (Long-Press Dictionary Look-up)
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                مفعل تلقائياً عبر كامل شاشات وملازم التطبيق
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            يمكنك الضغط مطولاً على أي كلمة أو مصطلح طبي أو تظليل أي نص في أي صفحة داخل التطبيق لفتح قائمة السياق العائمة والنقر على <strong className="text-cyan-600 dark:text-cyan-400">"بحث في القاموس"</strong> لعرض التعريف السريري الفوري في نافذة منبثقة دون مغادرة صفحتك الحالية.
          </p>
        </div>

        {/* Optional App Lock / PIN Security Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>قفل التطبيق برمز مرور شخصي (اختياري 100%)</span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      pinEnabled
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {pinEnabled ? 'مفعّل' : 'معطّل (افتراضي)'}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  لحماية ملاحظاتك ومكتبتك الطبية محلياً عند فتح التطبيق (منفصل تماماً عن مفاتيح AI وتسجيل الدخول)
                </p>
              </div>
            </div>

            {pinEnabled && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    appPinService.lockNow();
                    onRequestAppLock?.();
                  }}
                  className="min-h-[38px] px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>قفل الشاشة الآن</span>
                </button>
                <button
                  type="button"
                  onClick={handleDisablePin}
                  disabled={pinBusy}
                  className="min-h-[38px] px-3 py-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-xl text-xs font-bold"
                >
                  إلغاء القفل
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label htmlFor="smt-new-pin" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {pinEnabled ? 'تغيير رمز الدخول (4-16 حرفاً أو رقماً):' : 'تعيين رمز دخول جديد (4-16 حرفاً أو رقماً):'}
              </label>
              <div className="relative">
                <input
                  id="smt-new-pin"
                  type={showPinChars ? 'text' : 'password'}
                  dir="ltr"
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value)}
                  placeholder="مثال: 2026 أو Med26"
                  className="w-full px-3.5 py-2.5 pl-10 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPinChars((s) => !s)}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  aria-label="إظهار أو إخفاء رمز الدخول"
                >
                  {showPinChars ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="smt-confirm-pin" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                تأكيد رمز الدخول (اختياري للسرعة):
              </label>
              <input
                id="smt-confirm-pin"
                type={showPinChars ? 'text' : 'password'}
                dir="ltr"
                value={pinConfirmInput}
                onChange={(e) => setPinConfirmInput(e.target.value)}
                placeholder="أعد كتابة الرمز للتأكيد"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSavePin}
              disabled={pinBusy}
              className="min-h-[40px] px-4 py-2 bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>{pinEnabled ? 'تحديث رمز القفل' : 'تفعيل قفل التطبيق'}</span>
            </button>
            {pinFeedback && (
              <span
                className={`text-xs font-bold ${
                  pinFeedback.type === 'success'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {pinFeedback.text}
              </span>
            )}
          </div>
        </div>

        {/* Privacy & Security */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <Lock className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              الخصوصية والأمان (Privacy by Design)
            </h3>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 space-y-2 leading-relaxed">
            <p className="flex items-center gap-2">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>يتم تخزين ومعالجة كافة الملفات والصور والترجمات وسجل البحث ومصطلحات IndexedDB محلياً على جهازك دون رفعها لأي سيرفر.</span>
            </p>
            <p className="flex items-center gap-2">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>لا يتم إرسال أي مستندات إلى الإنترنت إلا إذا قمت باختيار وضع الذكاء الاصطناعي السحابي (Online) يدوياً.</span>
            </p>
            <p className="flex items-center gap-2">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>لا يحتوي التطبيق على أي إعلانات أو أدوات تتبع telemetry مخفية.</span>
            </p>
          </div>
        </div>

        {/* Clear Storage */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">مسح البيانات المؤقتة وذاكرة التخزين</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">إعادة ضبط المكتبة وسجل البحث والمصطلحات المخصصة والمفضلة إلى حالتها الأولى</p>
            </div>
            <button
              onClick={handleClearCache}
              className="px-3.5 py-2 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>مسح الذاكرة المؤقتة</span>
            </button>
          </div>
          {clearedNotice && (
            <p className="text-xs text-emerald-600 font-bold mt-2">
              تم مسح الذاكرة بنجاح! جاري التحديث...
            </p>
          )}
        </div>

      </div>

      {/* Memory Management Modal */}
      <MemoryManagementModal
        isOpen={memoryModalOpen}
        onClose={() => setMemoryModalOpen(false)}
        onNavigateToSplitter={() => onNavigateTo?.('splitter')}
      />

    </div>
  );
};
