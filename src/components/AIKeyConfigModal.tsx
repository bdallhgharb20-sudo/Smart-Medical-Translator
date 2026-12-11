import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  X,
  ShieldCheck,
  WifiOff,
  RefreshCw,
  Server,
  Cpu,
  Bot,
  KeyRound
, Eye, EyeOff, Check } from 'lucide-react';
import {
  aiSettingsService,
  AIConfig,
  AIModelId,
  SUPPORTED_GEMINI_MODELS,
  SUPPORTED_OPENAI_MODELS
} from '../core/ai/AISettingsService';
import { aiProviderManager, KeySlotId } from '../core/ai/AIProviderManager';

interface AIKeyConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSettings?: () => void;
}

export const AIKeyConfigModal: React.FC<AIKeyConfigModalProps> = ({ isOpen, onClose, onOpenSettings }) => {
  const [config, setConfig] = useState<AIConfig>(aiSettingsService.getConfig());
  const [selectedModel, setSelectedModel] = useState<AIModelId>(aiSettingsService.getModel());
  const [testingProvider, setTestingProvider] = useState<'active' | 'gemini' | 'openai' | null>(null);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [quickApiKey, setQuickApiKey] = useState<string>('');
  const [showQuickKey, setShowQuickKey] = useState<boolean>(false);
  const [savingQuickKey, setSavingQuickKey] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      const current = aiSettingsService.getConfig();
      setConfig(current);
      setSelectedModel(current.model);
      setTestResult(null);
      aiSettingsService.checkServerAvailability().then(() => {
        setConfig(aiSettingsService.getConfig());
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTestProvider = async (target: 'active' | 'gemini' | 'openai') => {
    setTestingProvider(target);
    setTestResult(null);

    let modelToTest: AIModelId = selectedModel;
    if (target === 'gemini') {
      modelToTest = selectedModel.startsWith('gemini-') ? selectedModel : 'gemini-2.5-flash';
    } else if (target === 'openai') {
      modelToTest =
        selectedModel === 'gpt-4o' || selectedModel === 'gpt-4o-mini' || selectedModel === 'gpt-4.1'
          ? selectedModel
          : 'gpt-4o-mini';
    }

    const result = await aiSettingsService.testServerConnection(modelToTest);
    setTestingProvider(null);
    setTestResult(result);
    const updated = aiSettingsService.getConfig();
    setConfig(updated);
    if (result.success) {
      setSelectedModel(modelToTest);
    }
  };

  const handleQuickSaveKey = async () => {
    const cleaned = quickApiKey.trim();
    if (!cleaned) {
      setTestResult({ success: false, message: 'يرجى لصق مفتاح API أولاً.' });
      return;
    }
    const targetSlot: KeySlotId = cleaned.startsWith('sk-')
      ? 'openai_1'
      : cleaned.startsWith('AIza')
        ? 'gemini_1'
        : isSelectedOpenAI
          ? 'openai_1'
          : 'gemini_1';
    setSavingQuickKey(true);
    setTestResult(null);
    const res = await aiProviderManager.saveApiKey(targetSlot, cleaned, true);
    setSavingQuickKey(false);
    setTestResult({ success: res.success, message: res.message });
    if (res.success) {
      setQuickApiKey('');
      if (targetSlot === 'openai_1' && !isSelectedOpenAI) {
        setSelectedModel('gpt-4o-mini');
        aiSettingsService.setModel('gpt-4o-mini');
      } else if (targetSlot === 'gemini_1' && isSelectedOpenAI) {
        setSelectedModel('gemini-2.5-flash');
        aiSettingsService.setModel('gemini-2.5-flash');
      } else {
        aiSettingsService.setModel(selectedModel);
      }
      setConfig(aiSettingsService.getConfig());
    }
  };

  const handleSave = () => {
    aiSettingsService.setModel(selectedModel);
    onClose();
  };

  const handleUseOffline = () => {
    aiSettingsService.setPreferOffline(true);
    setConfig(aiSettingsService.getConfig());
    setTestResult({
      success: true,
      message: 'تم تفعيل الوضع المحلي! سيعمل التطبيق كاملاً بالقاموس والمحرك الطبي الداخلي 100% دون الحاجة للإنترنت.'
    });
  };

  const geminiConfigured = Boolean(config.providersStatus?.gemini?.configured);
  const openaiConfigured = Boolean(config.providersStatus?.openai?.configured);
  const isSelectedOpenAI =
    selectedModel === 'gpt-4o' || selectedModel === 'gpt-4o-mini' || selectedModel === 'gpt-4.1';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 animate-fadeIn text-right" dir="rtl">
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 bg-gradient-to-r from-blue-600 via-indigo-600 to-sky-600 text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="font-black text-base sm:text-lg">إعدادات وفحص مزودي الذكاء الاصطناعي (Gemini &amp; ChatGPT)</h2>
              <p className="text-[11px] text-blue-100 font-medium">إدارة آمنة عبر الخادم الوسيط مع جاهزية العمل المحلي الكامل أوفلاين</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full hover:bg-white/20 text-white/80 hover:text-white transition-colors"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {/* Server Proxy Status Banner */}
          <div className={`p-4 rounded-2xl border flex items-start gap-3 ${
            config.preferOffline
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100'
              : config.serverAvailable
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
              : 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-100'
          }`}>
            {config.preferOffline ? (
              <WifiOff className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            ) : config.serverAvailable ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <Server className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            )}
            <div className="text-xs space-y-1">
              <p className="font-bold">
                {config.preferOffline
                  ? 'تم تفعيل الوضع المحلي الحصري (أوفلاين 100%)'
                  : config.serverAvailable
                  ? `الخادم الوسيط متصل ونشط (${config.model})`
                  : 'يعمل التطبيق بالمحرك الطبي المحلي مع إمكانية فحص الخادم الوسيط'}
              </p>
              <p className="text-[11px] opacity-80 leading-relaxed">
                يمكنك لصق مفتاح Gemini أو OpenAI مباشرة أدناه للاتصال الفوري بالإنترنت من جهازك دون الحاجة لتسجيل الدخول بحساب Google.
              </p>
            </div>
          </div>

          {/* Dedicated Provider Status & Testing Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Gemini Provider Card */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">Google Gemini</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">GEMINI_API_KEY</p>
                  </div>
                </div>
                <span className={`text-[11px] font-bold ${
                  geminiConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                }`}>
                  {geminiConfigured ? 'مفعّل بالخادم' : 'غير مفعّل'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleTestProvider('gemini')}
                disabled={testingProvider !== null}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-slate-800 dark:text-slate-100 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {testingProvider === 'gemini' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-600" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                )}
                <span>{testingProvider === 'gemini' ? 'جاري فحص Gemini...' : 'فحص اتصال Gemini'}</span>
              </button>
            </div>

            {/* OpenAI ChatGPT Provider Card */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">OpenAI ChatGPT (اختياري)</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">OPENAI_API_KEY</p>
                  </div>
                </div>
                <span className={`text-[11px] font-bold ${
                  openaiConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                }`}>
                  {openaiConfigured ? 'مفعّل بالخادم' : 'اختياري - غير مفعّل'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleTestProvider('openai')}
                disabled={testingProvider !== null}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-slate-800 dark:text-slate-100 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {testingProvider === 'openai' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                ) : (
                  <Bot className="w-3.5 h-3.5 text-emerald-600" />
                )}
                <span>{testingProvider === 'openai' ? 'جاري فحص ChatGPT...' : 'فحص اتصال ChatGPT'}</span>
              </button>
            </div>
          </div>

          {/* Google Gemini Models */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                <span>نماذج Google Gemini السحابية:</span>
              </label>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {geminiConfigured ? 'جاهز للعمل' : 'يتطلب GEMINI_API_KEY بالخادم'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SUPPORTED_GEMINI_MODELS.map((opt) => {
                const isSelected = selectedModel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSelectedModel(opt.id);
                      setTestResult(null);
                    }}
                    className={`p-3.5 rounded-2xl border text-right transition-all flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 shadow-sm ring-2 ring-blue-500/20'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-extrabold text-xs">{opt.labelAr}</span>
                      <Cpu className="w-4 h-4 text-blue-600 shrink-0" />
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {opt.subtitleAr}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* OpenAI ChatGPT Models */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Bot className="w-3.5 h-3.5 text-emerald-600" />
                <span>نماذج OpenAI ChatGPT:</span>
              </label>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {openaiConfigured ? 'جاهز للعمل' : 'اختياري (يعمل عبر Gemini أو محلياً بدونه)'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {SUPPORTED_OPENAI_MODELS.map((opt) => {
                const isSelected = selectedModel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSelectedModel(opt.id);
                      setTestResult(null);
                    }}
                    className={`p-3 rounded-2xl border text-right transition-all flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/80 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 shadow-sm ring-2 ring-emerald-500/20'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full gap-1">
                      <span className="font-extrabold text-[11px]">{opt.labelAr}</span>
                      <Bot className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {opt.subtitleAr}
                    </span>
                  </button>
                );
              })}
            </div>
            {isSelectedOpenAI && !openaiConfigured && (
              <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl p-2.5 leading-relaxed">
                لتفعيل ChatGPT مباشرة، أضف المتغير البيئي <code className="font-mono font-bold">OPENAI_API_KEY</code> في لوحة <strong>Settings &gt; Secrets</strong> أو ملف <code className="font-mono">.env</code> بالخادم. عند عدم توفره يتم التحويل تلقائياً إلى Gemini أو المعجم الطبي المحلي.
              </p>
            )}
          </div>

          {/* Test Result Message */}
          {testResult && (
            <div className={`p-3.5 rounded-xl text-xs flex items-start gap-2.5 ${
              testResult.success
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
            }`}>
              {testResult.success ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <span className="leading-relaxed">{testResult.message}</span>
            </div>
          )}

          {/* Direct Quick API Key Input (Works without Google Sign-In) */}
          <div className="p-4 rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-blue-600" />
                <span>إضافة مفتاح API مباشرة (Gemini أو OpenAI — بدون تسجيل دخول)</span>
              </label>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch gap-2">
              <div className="relative flex-1">
                <input
                  type={showQuickKey ? 'text' : 'password'}
                  value={quickApiKey}
                  onChange={(e) => setQuickApiKey(e.target.value)}
                  dir="ltr"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="AIza... (Gemini) أو sk-... (OpenAI)"
                  className="w-full min-h-[42px] pl-10 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-blue-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowQuickKey((s) => !s)}
                  aria-label={showQuickKey ? 'إخفاء المفتاح' : 'إظهار المفتاح'}
                  className="absolute left-1 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showQuickKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={handleQuickSaveKey}
                disabled={savingQuickKey || !quickApiKey.trim()}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0"
              >
                {savingQuickKey ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>{savingQuickKey ? 'جاري الفحص والحفظ...' : 'حفظ واختبار المفتاح'}</span>
              </button>
            </div>
          </div>

          {/* Personal Keys Vault & Server Secrets Guide */}
          <div className="p-4 bg-slate-100 dark:bg-slate-800/60 rounded-2xl text-[11px] text-slate-600 dark:text-slate-300 space-y-2 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                <KeyRound className="w-4 h-4 text-blue-600" />
                <span>إدارة مفاتيح Gemini و ChatGPT الشخصية</span>
              </div>
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px]"
                >
                  فتح إدارة المفاتيح في الإعدادات
                </button>
              )}
            </div>
            <ul className="space-y-1 pr-4 list-disc leading-relaxed">
              <li>
                يمكنك إضافة واختبار مفاتيحك الشخصية (<strong>Gemini Key 1/2</strong> و <strong>OpenAI Key 1/2</strong>) وتفعيل التبديل الذكي التلقائي من شاشة <strong>الإعدادات ➔ AI PROVIDERS &amp; API MANAGEMENT</strong>.
              </li>
              <li className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold list-none -mr-4 pt-0.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>تبقى الترجمة والقاموس الطبي وOCR متاحة محلياً بنسبة 100% حتى بدون إنترنت أو مفاتيح.</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={handleUseOffline}
            className="min-h-[40px] px-3 py-2 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <WifiOff className="w-3.5 h-3.5" />
            <span>العمل محلياً دون إنترنت</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleTestProvider('active')}
              disabled={testingProvider !== null}
              className="min-h-[40px] px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
            >
              {testingProvider === 'active' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              )}
              <span>{testingProvider === 'active' ? 'جاري الفحص...' : 'فحص النموذج المختار'}</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="min-h-[40px] px-5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-600/20 whitespace-nowrap"
            >
              <span>حفظ النموذج</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
