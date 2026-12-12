import React, { useState, useEffect } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Bot,
  Check,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe2,
  HelpCircle,
  Key,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  UserCheck,
  Wifi,
  XCircle
} from 'lucide-react';
import { useAuth } from '../core/auth/AuthContext';
import {
  aiProviderManager,
  AIProviderManagerSnapshot,
  AIProviderType,
  EncryptedApiKeySlot,
  KeyPriorityOrder,
  KeySlotId,
  KeySlotStatus,
  PrimaryProviderMode
} from '../core/ai/AIProviderManager';
import { aiSettingsService } from '../core/ai/AISettingsService';
import { isAndroidAppMode } from '../core/api/apiUrl';
import {
  CUSTOM_PROVIDER_PRESETS,
  CustomProviderConfig,
  CustomProviderProtocol,
  isLocalCustomEndpoint
} from '../core/ai/DirectClientAI';

const OFFICIAL_URLS = {
  gemini: 'https://aistudio.google.com/app/apikey',
  openai: 'https://platform.openai.com/api-keys',
  googleCloudGenAI: 'https://console.cloud.google.com/apis/library/generativelanguage.googleapis.com'
};

interface KeySlotRowProps {
  slotId: KeySlotId;
  label: string;
  provider: AIProviderType;
  slot: EncryptedApiKeySlot | null;
  isAuthenticated: boolean;
  onPromptSignIn: () => void;
}

const KeySlotRow: React.FC<KeySlotRowProps> = ({
  slotId,
  label,
  provider,
  slot,
  isAuthenticated,
  onPromptSignIn
}) => {
  const [draftKey, setDraftKey] = useState('');
  const [isEditing, setIsEditing] = useState(!slot);
  const [showDraft, setShowDraft] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busyAction, setBusyAction] = useState<'save' | 'test' | 'delete' | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (slot) {
      setIsEditing(false);
      setDraftKey('');
      setShowDraft(false);
      setConfirmDelete(false);
    } else {
      setIsEditing(true);
    }
  }, [slot?.maskedKey, slot?.updatedAt]);

  const handleSave = async () => {
    setBusyAction('save');
    setFeedback(null);
    const res = await aiProviderManager.saveApiKey(slotId, draftKey, true);
    setBusyAction(null);
    setFeedback({ ok: res.success, text: res.message });
    if (res.success || res.slot) {
      setDraftKey('');
      setShowDraft(false);
      setIsEditing(false);
    }
  };

  const handleTest = async () => {
    setBusyAction('test');
    setFeedback(null);
    const candidate = isEditing && draftKey.trim() ? draftKey.trim() : undefined;
    const res = await aiProviderManager.testApiKey(slotId, candidate);
    setBusyAction(null);
    setFeedback({ ok: res.success, text: res.message });
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusyAction('delete');
    setFeedback(null);
    const res = await aiProviderManager.deleteApiKey(slotId);
    setBusyAction(null);
    setConfirmDelete(false);
    setDraftKey('');
    setIsEditing(true);
    setFeedback({ ok: res.success, text: res.message });
  };

  const renderStatusLabel = (status?: KeySlotStatus) => {
    switch (status) {
      case 'valid':
        return <span className="text-emerald-600 dark:text-emerald-400 font-bold">متصل</span>;
      case 'invalid':
        return <span className="text-rose-600 dark:text-rose-400 font-bold">غير صالح</span>;
      case 'quota_limited':
        return <span className="text-amber-600 dark:text-amber-400 font-bold">تجاوز الحصة (429)</span>;
      case 'needs_resave':
        return <span className="text-amber-600 dark:text-amber-400 font-bold">يتطلب إعادة الحفظ</span>;
      case 'untested':
      default:
        return <span className="text-slate-500 dark:text-slate-400 font-semibold">غير مختبر</span>;
    }
  };

  const accentBorder =
    provider === 'gemini'
      ? 'border-blue-200 dark:border-blue-900/60'
      : 'border-emerald-200 dark:border-emerald-900/60';

  return (
    <div className={`p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border ${accentBorder} space-y-2.5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Key className={`w-4 h-4 shrink-0 ${provider === 'gemini' ? 'text-blue-600' : 'text-emerald-600'}`} />
          <div className="min-w-0">
            <span className="text-xs font-extrabold text-slate-900 dark:text-white block">{label}</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              المزود: {provider === 'gemini' ? 'Google Gemini' : 'OpenAI ChatGPT'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <span>الحالة: {slot ? renderStatusLabel(slot.status) : <span className="text-slate-400">غير مضاف</span>}</span>
        </div>
      </div>

      {/* Masked Saved Display (Plaintext key is NEVER placed back in UI or inputs after saving) */}
      {slot && !isEditing && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
          <div className="min-w-0">
            <span className="text-[11px] text-slate-400 block">المفتاح المحفوظ (مشفّر):</span>
            <code className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 tracking-wide" dir="ltr">
              {slot.maskedKey}
            </code>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleTest}
              disabled={busyAction !== null}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'test' ? 'animate-spin' : ''}`} />
              <span>{busyAction === 'test' ? 'جاري الفحص...' : 'اختبار الاتصال'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsEditing(true);
                setDraftKey('');
                setFeedback(null);
              }}
              disabled={busyAction !== null}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] font-bold flex items-center gap-1"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>تعديل</span>
            </button>

            <button
              type="button"
              onClick={handleDelete}
              disabled={busyAction !== null}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                confirmDelete
                  ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600'
                  : 'bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{confirmDelete ? 'تأكيد الحذف' : 'حذف'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Input / Edit Mode */}
      {isEditing && (
        <div className="space-y-2">
          <div className="flex items-stretch gap-1.5">
            <div className="relative flex-1">
              <input
                type={showDraft ? 'text' : 'password'}
                value={draftKey}
                onChange={(e) => {
                  setDraftKey(e.target.value);
                  setFeedback(null);
                }}
                dir="ltr"
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  provider === 'gemini'
                    ? 'AIza... أدخل مفتاح Google Gemini'
                    : 'sk-... أدخل مفتاح OpenAI ChatGPT'
                }
                className="w-full min-h-[44px] pl-10 pr-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-blue-500 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowDraft((s) => !s)}
                aria-label={showDraft ? 'إخفاء المفتاح' : 'إظهار المفتاح'}
                title={showDraft ? 'إخفاء المفتاح' : 'إظهار المفتاح'}
                className="absolute left-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showDraft ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={busyAction !== null}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              {busyAction === 'save' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>{busyAction === 'save' ? 'جاري التشفير والفحص...' : 'حفظ واختبار المفتاح'}</span>
            </button>

            <button
              type="button"
              onClick={handleTest}
              disabled={busyAction !== null || !draftKey.trim()}
              className="min-h-[40px] px-3 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'test' ? 'animate-spin' : ''}`} />
              <span>اختبار قبل الحفظ</span>
            </button>

            {slot && (
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setDraftKey('');
                  setShowDraft(false);
                  setFeedback(null);
                }}
                className="min-h-[40px] px-3 py-2 rounded-lg text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                إلغاء
              </button>
            )}
          </div>
        </div>
      )}

      {/* Status & Feedback Message */}
      {(feedback || slot?.statusMessage || slot?.lastTestedAt) && (
        <div
          className={`text-[11px] rounded-lg px-2.5 py-1.5 border flex items-start justify-between gap-2 ${
            feedback
              ? feedback.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
              : slot?.status === 'valid'
                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                : slot?.status === 'invalid'
                  ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          }`}
        >
          <span className="leading-relaxed">
            {feedback ? feedback.text : slot?.statusMessage}
          </span>
          {slot?.lastTestedAt && (
            <span className="text-[10px] opacity-75 shrink-0 font-mono" dir="ltr">
              {new Date(slot.lastTestedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export const AIProvidersManagementSection: React.FC = () => {
  const { user, authReady, isSigningIn, authError, signInWithGoogle, signOutUser, clearAuthError } = useAuth();
  const [snap, setSnap] = useState<AIProviderManagerSnapshot>(() => aiProviderManager.getSnapshot());
  const [dailyLimitInput, setDailyLimitInput] = useState<string>(() =>
    String(aiProviderManager.getSnapshot().usage.dailyRequestLimit || 0)
  );
  const [limitSavedMsg, setLimitSavedMsg] = useState<string>('');
  const [showCloudGuide, setShowCloudGuide] = useState<boolean>(false);
  const [serverTestBusy, setServerTestBusy] = useState<'gemini' | 'openai' | null>(null);
  const [serverTestNote, setServerTestNote] = useState<string>('');
  const [customDraftCfg, setCustomDraftCfg] = useState<CustomProviderConfig>(
    () => aiProviderManager.getSnapshot().customConfig
  );
  const [customDraftKey, setCustomDraftKey] = useState<string>('');
  const [showCustomKey, setShowCustomKey] = useState<boolean>(false);
  const [customBusy, setCustomBusy] = useState<'save' | 'test' | 'delete' | null>(null);
  const [customFeedback, setCustomFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmCustomDelete, setConfirmCustomDelete] = useState<boolean>(false);

  useEffect(() => {
    const unsub = aiProviderManager.subscribe((next) => {
      setSnap(next);
      setDailyLimitInput(String(next.usage.dailyRequestLimit || 0));
    });
    return unsub;
  }, []);

  const handleApplyCustomPreset = (presetId: string) => {
    const preset = CUSTOM_PROVIDER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const next: CustomProviderConfig = {
      label: preset.label,
      baseUrl: preset.baseUrl,
      modelName: preset.modelName,
      protocol: preset.protocol
    };
    setCustomDraftCfg(next);
    aiProviderManager.updateCustomProviderConfig(next);
    setCustomFeedback(null);
  };

  const handleSaveCustomProvider = async () => {
    setCustomBusy('save');
    setCustomFeedback(null);
    const savedCfg = aiProviderManager.updateCustomProviderConfig(customDraftCfg);
    const hasSavedSlot = Boolean(snap.slots.custom_1);
    if (!customDraftKey.trim() && hasSavedSlot) {
      const testRes = await aiProviderManager.testApiKey('custom_1', undefined, savedCfg);
      setCustomBusy(null);
      setCustomFeedback({
        ok: testRes.success || testRes.status === 'untested',
        text: testRes.success ? `تم تحديث إعدادات ${savedCfg.label}: ${testRes.message}` : testRes.message
      });
      return;
    }
    const res = await aiProviderManager.saveApiKey('custom_1', customDraftKey, true, savedCfg);
    setCustomBusy(null);
    setCustomFeedback({ ok: res.success, text: res.message });
    if (res.success || res.slot) {
      setCustomDraftKey('');
      setShowCustomKey(false);
    }
  };

  const handleTestCustomProvider = async () => {
    setCustomBusy('test');
    setCustomFeedback(null);
    const savedCfg = aiProviderManager.updateCustomProviderConfig(customDraftCfg);
    const candidate = customDraftKey.trim() ? customDraftKey.trim() : undefined;
    const res = await aiProviderManager.testApiKey('custom_1', candidate, savedCfg);
    setCustomBusy(null);
    setCustomFeedback({ ok: res.success, text: res.message });
  };

  const handleDeleteCustomProvider = async () => {
    if (!confirmCustomDelete) {
      setConfirmCustomDelete(true);
      return;
    }
    setCustomBusy('delete');
    setConfirmCustomDelete(false);
    const res = await aiProviderManager.deleteApiKey('custom_1');
    setCustomBusy(null);
    setCustomDraftKey('');
    setCustomFeedback({ ok: res.success, text: res.message });
  };

  const handleSaveDailyLimit = async () => {
    const parsed = Math.max(0, Math.floor(Number(dailyLimitInput) || 0));
    await aiProviderManager.updateDailyLimit(parsed);
    setLimitSavedMsg(parsed === 0 ? 'تم إلغاء الحد اليومي (استخدام غير مقيد).' : `تم تعيين الحد اليومي إلى ${parsed} طلباً.`);
    setTimeout(() => setLimitSavedMsg(''), 3000);
  };

  const handleTestServerDefault = async (provider: 'gemini' | 'openai') => {
    setServerTestBusy(provider);
    setServerTestNote('');
    const model = provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini';
    const res = await aiSettingsService.testServerConnection(model);
    setServerTestBusy(null);
    setServerTestNote(res.message);
  };

  const primaryKeySummary = (p: 'gemini' | 'openai') => {
    const s1 = snap.slots[`${p}_1` as KeySlotId];
    const s2 = snap.slots[`${p}_2` as KeySlotId];
    const pri = p === 'gemini' ? snap.routing.geminiKeyPriority : snap.routing.openaiKeyPriority;
    const primary = pri === 'key_2_first' ? s2 : s1;
    const backup = pri === 'key_2_first' ? s1 : s2;
    const fmt = (s: EncryptedApiKeySlot | null) =>
      !s ? 'غير مضاف' : s.status === 'valid' ? 'متصل' : s.status === 'invalid' ? 'غير صالح' : s.status === 'quota_limited' ? 'حد الحصة' : 'غير مختبر';
    return `الأساسي: ${fmt(primary)} · الاحتياطي: ${fmt(backup)}`;
  };

  return (
    <section className="space-y-4" aria-label="AI PROVIDERS & API MANAGEMENT">
      {/* 1. Optional Google Sign-In & Profile Binding Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {user ? (
            <div className="flex items-center gap-3 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'صورة الحساب'}
                  className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-blue-600 text-white font-extrabold flex items-center justify-center shrink-0">
                  {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                    {user.displayName || 'مستخدم Google'}
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate" dir="ltr">
                  {user.email}
                </p>
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
                  الحساب مربوط بخزانة المفاتيح المشفّرة (AES-256-GCM) المعزولة لهذا المستخدم فقط
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                  حساب Google للمزامنة السحابية (اختياري 100%)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {isAndroidAppMode()
                    ? 'على تطبيق الأندرويد: يتم حفظ مفاتيح Gemini و OpenAI وتشغيل الإنترنت والذكاء الاصطناعي مباشرة على جهازك دون الحاجة لتسجيل الدخول.'
                    : 'يمكنك حفظ واستخدام مفاتيح Gemini و OpenAI وتشغيل التطبيق بالكامل دون تسجيل دخول. تسجيل الدخول بحساب Google اختياري للمزامنة السحابية عبر المتصفح فقط.'}
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowCloudGuide((v) => !v)}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center gap-1.5"
                >
                  <HelpCircle className="w-4 h-4" />
                  <span>إعداد Gemini via Cloud</span>
                </button>
                <button
                  type="button"
                  onClick={() => signOutUser()}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-700 dark:text-slate-200 hover:text-rose-700 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>تسجيل الخروج وفصل الحساب</span>
                </button>
              </>
            ) : isAndroidAppMode() ? (
              <span className="min-h-[40px] px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>العمل المباشر بدون تسجيل دخول مفعّل</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => signInWithGoogle()}
                disabled={!authReady || isSigningIn}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 shadow-xs"
              >
                {isSigningIn ? <RefreshCw className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                <span>{isSigningIn ? 'جاري فتح Google...' : 'تسجيل الدخول باستخدام Google (اختياري)'}</span>
              </button>
            )}
          </div>
        </div>

        {authError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-center justify-between gap-2">
            <span>{authError}</span>
            <button type="button" onClick={clearAuthError} className="text-[11px] font-bold underline shrink-0">
              إغلاق
            </button>
          </div>
        )}

        {/* Official Gemini via Google Cloud Guided Path */}
        {(showCloudGuide || user) && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <span>المسار الرسمي لربط Gemini بحساب Google &amp; Google Cloud</span>
              </span>
              <a
                href={OFFICIAL_URLS.googleCloudGenAI}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 dark:text-blue-400 font-bold inline-flex items-center gap-1 hover:underline"
              >
                <span>تفعيل Generative Language API في Google Cloud</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <p className="leading-relaxed">
              تسجيل الدخول بحساب Google يوثّق هويتك ويحمي مفاتيحك، لكنه لا يستخرج تلقائياً مفاتيح Gemini. لإكمال الربط: أنشئ مفتاح API رسمياً من Google AI Studio أو من مشروعك في Google Cloud ثم أضفه في حقل <strong>Gemini API Key 1</strong> أدناه.
            </p>
          </div>
        )}
      </div>

      {/* 2. AI PROVIDERS & API MANAGEMENT */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-black tracking-wide text-slate-900 dark:text-white" dir="ltr">
                AI PROVIDERS &amp; API MANAGEMENT
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                إدارة مفاتيح Google Gemini و OpenAI ChatGPT بشكل مستقل مع تشفير الخادم والاختبار الحي
              </p>
            </div>
          </div>

          {!user && (
            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg px-2.5 py-1 self-start">
              الحفظ والاختبار المباشر مفعّل (بدون تسجيل دخول)
            </span>
          )}
        </div>

        {/* Provider Cards Grid: Gemini & OpenAI */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Google Gemini Column */}
          <div className="p-4 rounded-2xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/20 dark:bg-blue-950/10 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-blue-600" />
                <div>
                  <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">Google Gemini</h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">2 مفاتيح مستقلة (أساسي + احتياطي)</p>
                </div>
              </div>

              <a
                href={OFFICIAL_URLS.gemini}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <span>إنشاء Gemini API Key</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-blue-100 dark:border-blue-900/50 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <strong className="text-slate-800 dark:text-slate-100">طريقة الحصول على المفتاح:</strong> افتح{' '}
              <span dir="ltr" className="font-mono text-blue-600 dark:text-blue-400">aistudio.google.com</span> في المتصفح الخارجي، اضغط <strong>Create API Key</strong>، انسخ المفتاح ثم الصقه هنا واضغط «حفظ واختبار».
            </div>

            <KeySlotRow
              slotId="gemini_1"
              label="Gemini API Key 1"
              provider="gemini"
              slot={snap.slots.gemini_1}
              isAuthenticated={Boolean(user)}
              onPromptSignIn={() => void signInWithGoogle()}
            />

            <KeySlotRow
              slotId="gemini_2"
              label="Gemini API Key 2"
              provider="gemini"
              slot={snap.slots.gemini_2}
              isAuthenticated={Boolean(user)}
              onPromptSignIn={() => void signInWithGoogle()}
            />
          </div>

          {/* OpenAI ChatGPT Column */}
          <div className="p-4 rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/20 dark:bg-emerald-950/10 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-emerald-600" />
                <div>
                  <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">OpenAI ChatGPT</h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">اختياري · يدعم مفاتيح API و Service Accounts</p>
                </div>
              </div>

              <a
                href={OFFICIAL_URLS.openai}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <span>إنشاء OpenAI API Key</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-100 dark:border-emerald-900/50 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <strong className="text-slate-800 dark:text-slate-100">طريقة الحصول على المفتاح:</strong> افتح{' '}
              <span dir="ltr" className="font-mono text-emerald-600 dark:text-emerald-400">platform.openai.com/api-keys</span>، أنشئ مفتاحاً جديداً (أو Service Account Key من لوحة OpenAI الإدارية)، انسخه وألصقه هنا. لا يرتبط OpenAI بحساب Google لإنشاء المفاتيح.
            </div>

            <KeySlotRow
              slotId="openai_1"
              label="OpenAI API Key 1"
              provider="openai"
              slot={snap.slots.openai_1}
              isAuthenticated={Boolean(user)}
              onPromptSignIn={() => void signInWithGoogle()}
            />

            <KeySlotRow
              slotId="openai_2"
              label="OpenAI API Key 2"
              provider="openai"
              slot={snap.slots.openai_2}
              isAuthenticated={Boolean(user)}
              onPromptSignIn={() => void signInWithGoogle()}
            />
          </div>
        </div>

        {/* Custom AI Provider Card (DeepSeek, Groq, OpenRouter, Claude, Ollama) */}
        <div className="p-4 rounded-2xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/20 dark:bg-indigo-950/10 space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe2 className="w-5 h-5 text-indigo-600" />
              <div>
                <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                  مزود ذكاء اصطناعي آخر / مخصص (DeepSeek · Groq · OpenRouter · Claude · Ollama)
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  أضف أي مفتاح أو خادم OpenAI-Compatible أو Anthropic Claude واستخدمه مباشرة بدون تسجيل دخول
                </p>
              </div>
            </div>

            <div className="text-[11px] font-bold">
              {snap.slots.custom_1 ? (
                <span className={snap.slots.custom_1.status === 'valid' ? 'text-emerald-600 dark:text-emerald-400' : 'text-indigo-600 dark:text-indigo-400'}>
                  {snap.slots.custom_1.status === 'valid' ? 'متصل ومفعّل' : `محفوظ (${snap.slots.custom_1.maskedKey})`}
                </span>
              ) : (
                <span className="text-slate-400">غير مضاف (اختياري)</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CUSTOM_PROVIDER_PRESETS.map((preset) => {
              const active = customDraftCfg.baseUrl === preset.baseUrl;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyCustomPreset(preset.id)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                    active
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">اسم المزود:</label>
              <input
                type="text"
                value={customDraftCfg.label}
                onChange={(e) => setCustomDraftCfg((prev) => ({ ...prev, label: e.target.value }))}
                placeholder="DeepSeek AI"
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">البروتوكول:</label>
              <select
                value={customDraftCfg.protocol}
                onChange={(e) =>
                  setCustomDraftCfg((prev) => ({
                    ...prev,
                    protocol: e.target.value as CustomProviderProtocol
                  }))
                }
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="openai_compatible">متوافق مع OpenAI (/v1/chat/completions)</option>
                <option value="anthropic">Anthropic Claude (/v1/messages)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">رابط الـ API (Base URL):</label>
              <input
                type="url"
                dir="ltr"
                value={customDraftCfg.baseUrl}
                onChange={(e) => setCustomDraftCfg((prev) => ({ ...prev, baseUrl: e.target.value }))}
                placeholder="https://api.deepseek.com/v1"
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">اسم النموذج (Model):</label>
              <input
                type="text"
                dir="ltr"
                value={customDraftCfg.modelName}
                onChange={(e) => setCustomDraftCfg((prev) => ({ ...prev, modelName: e.target.value }))}
                placeholder="deepseek-chat"
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch gap-2">
            <div className="relative flex-1">
              <input
                type={showCustomKey ? 'text' : 'password'}
                value={customDraftKey}
                onChange={(e) => {
                  setCustomDraftKey(e.target.value);
                  setCustomFeedback(null);
                }}
                dir="ltr"
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  snap.slots.custom_1
                    ? `محفوظ: ${snap.slots.custom_1.maskedKey} — أدخل مفتاحاً جديداً للاستبدال`
                    : isLocalCustomEndpoint(customDraftCfg.baseUrl)
                      ? 'اختياري للخادم المحلي Ollama أو أدخل مفتاحك'
                      : 'sk-... / gsk_... / sk-or-... / sk-ant-...'
                }
                className="w-full min-h-[44px] pl-10 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-indigo-500 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowCustomKey((s) => !s)}
                aria-label={showCustomKey ? 'إخفاء المفتاح المخصص' : 'إظهار المفتاح المخصص'}
                className="absolute left-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showCustomKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveCustomProvider}
                disabled={customBusy !== null}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{customBusy === 'save' ? 'جاري الحفظ...' : 'حفظ واختبار المزود'}</span>
              </button>

              <button
                type="button"
                onClick={handleTestCustomProvider}
                disabled={customBusy !== null || (!customDraftKey.trim() && !snap.slots.custom_1 && !isLocalCustomEndpoint(customDraftCfg.baseUrl))}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-500 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${customBusy === 'test' ? 'animate-spin' : ''}`} />
                <span>اختبار الاتصال</span>
              </button>

              {snap.slots.custom_1 && (
                <button
                  type="button"
                  onClick={handleDeleteCustomProvider}
                  disabled={customBusy !== null}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 border ${
                    confirmCustomDelete
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{confirmCustomDelete ? 'تأكيد الحذف' : 'حذف'}</span>
                </button>
              )}
            </div>
          </div>

          {(customFeedback || snap.slots.custom_1?.statusMessage) && (
            <div
              className={`text-[11px] rounded-xl px-3 py-2 border ${
                customFeedback
                  ? customFeedback.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {customFeedback ? customFeedback.text : snap.slots.custom_1?.statusMessage}
            </div>
          )}
        </div>

        {/* 3. Independent AI Provider Manager Routing & Priority Controls */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-indigo-600" />
            <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
              مدير التوجيه والتبديل الذكي (AI Provider Manager)
            </h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                استراتيجية اختيار المزود الأساسي:
              </label>
              <select
                value={snap.routing.primaryProvider}
                onChange={(e) =>
                  void aiProviderManager.updateRoutingSettings({
                    primaryProvider: e.target.value as PrimaryProviderMode
                  })
                }
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
              >
                <option value="gemini">Gemini هو المزود الأساسي</option>
                <option value="openai">OpenAI هو المزود الأساسي</option>
                <option value="custom">المزود المخصص ({snap.customConfig.label})</option>
                <option value="manual">الاختيار اليدوي للمزود</option>
              </select>
            </div>

            {snap.routing.primaryProvider === 'manual' && (
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  المزود المختار يدوياً:
                </label>
                <select
                  value={snap.routing.manualProvider}
                  onChange={(e) =>
                    void aiProviderManager.updateRoutingSettings({
                      manualProvider: e.target.value as AIProviderType
                    })
                  }
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
                >
                  <option value="gemini">Google Gemini فقط</option>
                  <option value="openai">OpenAI ChatGPT فقط</option>
                  <option value="custom">المزود المخصص فقط ({snap.customConfig.label})</option>
                </select>
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                أولوية مفاتيح Gemini:
              </label>
              <select
                value={snap.routing.geminiKeyPriority}
                onChange={(e) =>
                  void aiProviderManager.updateRoutingSettings({
                    geminiKeyPriority: e.target.value as KeyPriorityOrder
                  })
                }
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
              >
                <option value="key_1_first">Key 1 أساسي ➔ Key 2 احتياطي</option>
                <option value="key_2_first">Key 2 أساسي ➔ Key 1 احتياطي</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                أولوية مفاتيح OpenAI:
              </label>
              <select
                value={snap.routing.openaiKeyPriority}
                onChange={(e) =>
                  void aiProviderManager.updateRoutingSettings({
                    openaiKeyPriority: e.target.value as KeyPriorityOrder
                  })
                }
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
              >
                <option value="key_1_first">Key 1 أساسي ➔ Key 2 احتياطي</option>
                <option value="key_2_first">Key 2 أساسي ➔ Key 1 احتياطي</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
              <div>
                <span className="font-bold text-slate-800 dark:text-slate-100 block">
                  التبديل التلقائي بين المفاتيح الاحتياطية
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  ينتقل تلقائياً إلى Key 2 عند فشل أو استهلاك Key 1
                </span>
              </div>
              <input
                type="checkbox"
                checked={snap.routing.keyFallbackEnabled}
                onChange={(e) =>
                  void aiProviderManager.updateRoutingSettings({ keyFallbackEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-blue-600 rounded shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
              <div>
                <span className="font-bold text-slate-800 dark:text-slate-100 block">
                  التبديل التلقائي بين Gemini و OpenAI عند الفشل
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  ينتقل للمزود الآخر عند نفاد الرصيد أو التعطل (يمكن تعطيله)
                </span>
              </div>
              <input
                type="checkbox"
                checked={snap.routing.autoFallbackEnabled}
                onChange={(e) =>
                  void aiProviderManager.updateRoutingSettings({ autoFallbackEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-blue-600 rounded shrink-0"
              />
            </label>
          </div>
        </div>
      </div>

      {/* 4. AI CONNECTION STATUS Diagnostics Panel */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-600 dark:text-sky-400">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-black tracking-wide text-slate-900 dark:text-white" dir="ltr">
                AI CONNECTION STATUS
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                لا تظهر حالة «متصل» إلا بعد نجاح اختبار اتصال فعلي حقيقي بالخادم المزود
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleTestServerDefault('gemini')}
              disabled={serverTestBusy !== null}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[11px] font-bold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center gap-1"
            >
              <Wifi className={`w-3.5 h-3.5 ${serverTestBusy === 'gemini' ? 'animate-pulse text-blue-600' : 'text-blue-600'}`} />
              <span>فحص Gemini الافتراضي</span>
            </button>
            <button
              type="button"
              onClick={() => void handleTestServerDefault('openai')}
              disabled={serverTestBusy !== null}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[11px] font-bold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center gap-1"
            >
              <Wifi className={`w-3.5 h-3.5 ${serverTestBusy === 'openai' ? 'animate-pulse text-emerald-600' : 'text-emerald-600'}`} />
              <span>فحص OpenAI الافتراضي</span>
            </button>
          </div>
        </div>

        {serverTestNote && (
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200">
            {serverTestNote}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs tabular-nums">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1">
            <span className="text-[11px] text-slate-500 block">حالة Google Gemini</span>
            <div className="flex items-center gap-1.5 font-extrabold">
              {snap.diagnostics.geminiConnected ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-700 dark:text-emerald-400">متصل</span>
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4 text-slate-400" />
                  <span className="text-slate-600 dark:text-slate-300">
                    {snap.diagnostics.serverDefaultGeminiConfigured ? 'جاهز بالخادم (غير مختبر)' : 'غير متصل'}
                  </span>
                </>
              )}
            </div>
            <span className="text-[11px] text-slate-500 block">
              المفاتيح المحفوظة: {snap.diagnostics.geminiKeyCount} / 2
            </span>
            <span className="text-[10px] text-slate-400 block">{primaryKeySummary('gemini')}</span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1">
            <span className="text-[11px] text-slate-500 block">حالة OpenAI ChatGPT</span>
            <div className="flex items-center gap-1.5 font-extrabold">
              {snap.diagnostics.openaiConnected ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-700 dark:text-emerald-400">متصل</span>
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4 text-slate-400" />
                  <span className="text-slate-600 dark:text-slate-300">
                    {snap.diagnostics.serverDefaultOpenAIConfigured ? 'جاهز بالخادم (غير مختبر)' : 'غير متصل (اختياري)'}
                  </span>
                </>
              )}
            </div>
            <span className="text-[11px] text-slate-500 block">
              المفاتيح المحفوظة: {snap.diagnostics.openaiKeyCount} / 2
            </span>
            <span className="text-[10px] text-slate-400 block">{primaryKeySummary('openai')}</span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1">
            <span className="text-[11px] text-slate-500 block">المزود المخصص</span>
            <div className="flex items-center gap-1.5 font-extrabold">
              {snap.diagnostics.customConnected ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-700 dark:text-emerald-400">متصل</span>
                </>
              ) : (
                <>
                  <Globe2 className="w-4 h-4 text-indigo-500" />
                  <span className="text-slate-600 dark:text-slate-300">
                    {snap.diagnostics.customKeyCount > 0 ? 'محفوظ محلياً' : 'اختياري'}
                  </span>
                </>
              )}
            </div>
            <span className="text-[11px] text-slate-500 block truncate">{snap.customConfig.label}</span>
            <span className="text-[10px] text-slate-400 block truncate font-mono" dir="ltr">{snap.customConfig.modelName}</span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1">
            <span className="text-[11px] text-slate-500 block">المزود النشط مؤخراً</span>
            <span className="font-extrabold text-slate-900 dark:text-white block">
              {snap.diagnostics.lastActiveProvider || 'المحرك المحلي (أوفلاين)'}
            </span>
            <span className="text-[11px] text-slate-500 block">
              وقت آخر اختبار:{' '}
              {snap.diagnostics.lastTestedAt
                ? new Date(snap.diagnostics.lastTestedAt).toLocaleString()
                : 'لم يُختبر بعد'}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1">
            <span className="text-[11px] text-slate-500 block">آخر رسالة خطأ (معقّمة)</span>
            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block leading-relaxed">
              {snap.diagnostics.lastConnectionError || 'لا توجد أخطاء مسجلة'}
            </span>
          </div>
        </div>
      </div>

      {/* 5. Usage, Token Estimation & Optional Daily Quota Cap */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                تتبع الاستهلاك وحدود الطلبات اليومية الاختيارية
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                أرقام الرموز والتكلفة هنا تقديرات تقريبية للمتابعة فقط وليست فواتير رسمية من مزودي الذكاء الاصطناعي
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void aiProviderManager.resetUsageCounters()}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
          >
            تصفير العدادات
          </button>
        </div>

        {snap.isDailyLimitReached && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              بلغت الحد اليومي الاختياري للطلبات ({snap.usage.dailyRequestsUsed} / {snap.usage.dailyRequestLimit}). تم التبديل التلقائي للمحرك الطبي المحلي لحماية حصتك.
            </span>
          </div>
        )}

        {!snap.isDailyLimitReached && snap.approachingDailyLimit && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              تنبيه: اقتربت من الحد اليومي الاختياري ({snap.usage.dailyRequestsUsed} / {snap.usage.dailyRequestLimit} طلباً).
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5 text-xs tabular-nums">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <span className="text-[11px] text-slate-500 block">طلبات اليوم</span>
            <strong className="text-sm font-black text-slate-900 dark:text-white">
              {snap.usage.dailyRequestsUsed}
              {snap.usage.dailyRequestLimit > 0 ? ` / ${snap.usage.dailyRequestLimit}` : ''}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <span className="text-[11px] text-slate-500 block">إجمالي الطلبات</span>
            <strong className="text-sm font-black text-slate-900 dark:text-white">{snap.usage.totalRequests}</strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <span className="text-[11px] text-slate-500 block">طلبات Gemini</span>
            <strong className="text-sm font-black text-blue-600 dark:text-blue-400">{snap.usage.geminiRequests}</strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <span className="text-[11px] text-slate-500 block">طلبات OpenAI</span>
            <strong className="text-sm font-black text-emerald-600 dark:text-emerald-400">{snap.usage.openaiRequests}</strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <span className="text-[11px] text-slate-500 block">طلبات المخصص</span>
            <strong className="text-sm font-black text-indigo-600 dark:text-indigo-400">{snap.usage.customRequests || 0}</strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <span className="text-[11px] text-slate-500 block">تقدير الرموز (Tokens)</span>
            <strong className="text-sm font-black text-slate-900 dark:text-white">
              {snap.usage.estimatedTokens.toLocaleString()}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <span className="text-[11px] text-slate-500 block">تقدير تقريبي (غير فواتيري)</span>
            <strong className="text-sm font-black text-slate-900 dark:text-white" dir="ltr">
              ${snap.usage.estimatedCostUsd.toFixed(4)}
            </strong>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              الحد اليومي الاختياري لعدد الطلبات (0 = غير مقيد):
            </label>
            <input
              type="number"
              min={0}
              max={1000000}
              value={dailyLimitInput}
              onChange={(e) => setDailyLimitInput(e.target.value)}
              dir="ltr"
              className="w-40 min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white tabular-nums outline-none focus:border-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveDailyLimit}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs"
          >
            حفظ الحد اليومي
          </button>
          {limitSavedMsg && (
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{limitSavedMsg}</span>
          )}
        </div>
      </div>
    </section>
  );
};
