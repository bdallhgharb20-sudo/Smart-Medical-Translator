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
  KeyRound,
  Eye,
  EyeOff,
  Check,
  Globe2
} from 'lucide-react';
import {
  aiSettingsService,
  AIConfig,
  AIModelId,
  SUPPORTED_GEMINI_MODELS,
  SUPPORTED_OPENAI_MODELS
} from '../core/ai/AISettingsService';
import { aiProviderManager, KeySlotId } from '../core/ai/AIProviderManager';
import {
  CUSTOM_PROVIDER_PRESETS,
  CustomProviderConfig,
  CustomProviderProtocol,
  isLocalCustomEndpoint,
  loadCustomProviderConfig
} from '../core/ai/DirectClientAI';

interface AIKeyConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSettings?: () => void;
}

export const AIKeyConfigModal: React.FC<AIKeyConfigModalProps> = ({ isOpen, onClose, onOpenSettings }) => {
  const [config, setConfig] = useState<AIConfig>(aiSettingsService.getConfig());
  const [selectedModel, setSelectedModel] = useState<AIModelId>(aiSettingsService.getModel());
  const [testingProvider, setTestingProvider] = useState<'active' | 'gemini' | 'openai' | 'custom' | null>(null);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [quickProviderMode, setQuickProviderMode] = useState<'auto' | 'gemini' | 'openai' | 'custom'>('auto');
  const [quickApiKey, setQuickApiKey] = useState<string>('');
  const [showQuickKey, setShowQuickKey] = useState<boolean>(false);
  const [savingQuickKey, setSavingQuickKey] = useState<boolean>(false);
  const [customCfg, setCustomCfg] = useState<CustomProviderConfig>(() => loadCustomProviderConfig());

  useEffect(() => {
    if (isOpen) {
      const current = aiSettingsService.getConfig();
      setConfig(current);
      setSelectedModel(current.model);
      setCustomCfg(loadCustomProviderConfig());
      setTestResult(null);
      if (current.provider === 'custom') {
        setQuickProviderMode('custom');
      } else {
        setQuickProviderMode('auto');
      }
      aiSettingsService.checkServerAvailability().then(() => {
        setConfig(aiSettingsService.getConfig());
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isSelectedOpenAI =
    selectedModel === 'gpt-4o' || selectedModel === 'gpt-4o-mini' || selectedModel === 'gpt-4.1';
  const isSelectedCustom = selectedModel === 'custom-provider';

  const handleTestProvider = async (target: 'active' | 'gemini' | 'openai' | 'custom') => {
    setTestingProvider(target);
    setTestResult(null);

    let modelToTest: AIModelId = selectedModel;
    if (target === 'gemini') {
      modelToTest = selectedModel.startsWith('gemini-') ? selectedModel : 'gemini-2.5-flash';
    } else if (target === 'openai') {
      modelToTest = isSelectedOpenAI ? selectedModel : 'gpt-4o-mini';
    } else if (target === 'custom') {
      aiProviderManager.updateCustomProviderConfig(customCfg);
      modelToTest = 'custom-provider';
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

  const applyCustomPreset = (presetId: string) => {
    const preset = CUSTOM_PROVIDER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const next: CustomProviderConfig = {
      label: preset.label,
      baseUrl: preset.baseUrl,
      modelName: preset.modelName,
      protocol: preset.protocol
    };
    setCustomCfg(next);
    aiProviderManager.updateCustomProviderConfig(next);
    setQuickProviderMode('custom');
    setSelectedModel('custom-provider');
    setTestResult(null);
  };

  const handleQuickKeyChange = (val: string) => {
    setQuickApiKey(val);
    const trimmed = val.trim();
    if (trimmed.startsWith('sk-ant-')) {
      const anthropic = CUSTOM_PROVIDER_PRESETS.find((p) => p.id === 'anthropic');
      if (anthropic) {
        setCustomCfg({
          label: anthropic.label,
          baseUrl: anthropic.baseUrl,
          modelName: anthropic.modelName,
          protocol: anthropic.protocol
        });
      }
      setQuickProviderMode('custom');
    } else if (trimmed.startsWith('gsk_')) {
      const groq = CUSTOM_PROVIDER_PRESETS.find((p) => p.id === 'groq');
      if (groq) {
        setCustomCfg({
          label: groq.label,
          baseUrl: groq.baseUrl,
          modelName: groq.modelName,
          protocol: groq.protocol
        });
      }
      setQuickProviderMode('custom');
    } else if (trimmed.startsWith('sk-or-')) {
      const openrouter = CUSTOM_PROVIDER_PRESETS.find((p) => p.id === 'openrouter');
      if (openrouter) {
        setCustomCfg({
          label: openrouter.label,
          baseUrl: openrouter.baseUrl,
          modelName: openrouter.modelName,
          protocol: openrouter.protocol
        });
      }
      setQuickProviderMode('custom');
    }
  };

  const handleQuickSaveKey = async () => {
    const cleaned = quickApiKey.trim();
    const isCustomMode = quickProviderMode === 'custom' || isSelectedCustom;
    const allowEmptyCustom = isCustomMode && isLocalCustomEndpoint(customCfg.baseUrl);

    if (!cleaned && !allowEmptyCustom) {
      setTestResult({ success: false, message: 'يرجى لصق مفتاح API أولاً.' });
      return;
    }

    let targetSlot: KeySlotId;
    if (quickProviderMode === 'custom') {
      targetSlot = 'custom_1';
    } else if (quickProviderMode === 'gemini') {
      targetSlot = 'gemini_1';
    } else if (quickProviderMode === 'openai') {
      targetSlot = 'openai_1';
    } else if (cleaned.startsWith('sk-ant-') || cleaned.startsWith('gsk_') || cleaned.startsWith('sk-or-')) {
      targetSlot = 'custom_1';
    } else if (cleaned.startsWith('sk-')) {
      targetSlot = isSelectedCustom ? 'custom_1' : 'openai_1';
    } else if (cleaned.startsWith('AIza')) {
      targetSlot = 'gemini_1';
    } else {
      targetSlot = isSelectedCustom ? 'custom_1' : isSelectedOpenAI ? 'openai_1' : 'gemini_1';
    }

    setSavingQuickKey(true);
    setTestResult(null);
    const res = await aiProviderManager.saveApiKey(
      targetSlot,
      cleaned,
      true,
      targetSlot === 'custom_1' ? customCfg : undefined
    );
    setSavingQuickKey(false);
    setTestResult({ success: res.success, message: res.message });
    if (res.success || res.slot) {
      setQuickApiKey('');
      if (targetSlot === 'custom_1') {
        setSelectedModel('custom-provider');
        aiSettingsService.setModel('custom-provider');
      } else if (targetSlot === 'openai_1' && !isSelectedOpenAI) {
        setSelectedModel('gpt-4o-mini');
        aiSettingsService.setModel('gpt-4o-mini');
      } else if (targetSlot === 'gemini_1' && (isSelectedOpenAI || isSelectedCustom)) {
        setSelectedModel('gemini-2.5-flash');
        aiSettingsService.setModel('gemini-2.5-flash');
      } else {
        aiSettingsService.setModel(selectedModel);
      }
      setConfig(aiSettingsService.getConfig());
    }
  };

  const handleSave = () => {
    if (isSelectedCustom) {
      aiProviderManager.updateCustomProviderConfig(customCfg);
    }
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
  const customConfigured = Boolean(config.providersStatus?.custom?.configured);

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
              <h2 className="font-black text-base sm:text-lg">
                إعدادات ومفاتيح الذكاء الاصطناعي (Gemini / ChatGPT / مزود مخصص)
              </h2>
              <p className="text-[11px] text-blue-100 font-medium">
                يعمل مباشرة من جهازك بدون تسجيل دخول Google مع جاهزية كاملة أوفلاين
              </p>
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
          {/* Status Banner */}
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
                  ? `الاتصال السحابي نشط (${config.model === 'custom-provider' ? customCfg.label : config.model})`
                  : 'يعمل التطبيق بالمحرك الطبي المحلي مع إمكانية إضافة أي مفتاح AI'}
              </p>
              <p className="text-[11px] opacity-80 leading-relaxed">
                أدخل مفتاح Google Gemini أو OpenAI ChatGPT أو أي مزود آخر (DeepSeek، Groq، OpenRouter، Claude) لحفظه محلياً والترجمة الفورية دون تسجيل دخول.
              </p>
            </div>
          </div>

          {/* Dedicated Provider Status & Testing Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Gemini Card */}
            <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col justify-between gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">Google Gemini</h3>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">AIza...</p>
                  </div>
                </div>
                <span className={`text-[10px] font-bold ${
                  geminiConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                }`}>
                  {geminiConfigured ? 'مفعّل' : 'غير مضاف'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleTestProvider('gemini')}
                disabled={testingProvider !== null}
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-slate-800 dark:text-slate-100 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {testingProvider === 'gemini' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-600" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                )}
                <span>{testingProvider === 'gemini' ? 'جاري الفحص...' : 'فحص Gemini'}</span>
              </button>
            </div>

            {/* OpenAI Card */}
            <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col justify-between gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">OpenAI ChatGPT</h3>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">sk-...</p>
                  </div>
                </div>
                <span className={`text-[10px] font-bold ${
                  openaiConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                }`}>
                  {openaiConfigured ? 'مفعّل' : 'اختياري'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleTestProvider('openai')}
                disabled={testingProvider !== null}
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-slate-800 dark:text-slate-100 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {testingProvider === 'openai' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                ) : (
                  <Bot className="w-3.5 h-3.5 text-emerald-600" />
                )}
                <span>{testingProvider === 'openai' ? 'جاري الفحص...' : 'فحص ChatGPT'}</span>
              </button>
            </div>

            {/* Custom AI Provider Card */}
            <div className="p-3.5 rounded-2xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/50 dark:bg-indigo-950/20 flex flex-col justify-between gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-2 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 shrink-0">
                    <Globe2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{customCfg.label}</h3>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate font-mono">{customCfg.modelName}</p>
                  </div>
                </div>
                <span className={`text-[10px] font-bold shrink-0 ${
                  customConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                }`}>
                  {customConfigured ? 'مفعّل' : 'مخصص'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleTestProvider('custom')}
                disabled={testingProvider !== null}
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 hover:border-indigo-500 text-slate-800 dark:text-slate-100 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {testingProvider === 'custom' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                ) : (
                  <Globe2 className="w-3.5 h-3.5 text-indigo-600" />
                )}
                <span>{testingProvider === 'custom' ? 'جاري الفحص...' : 'فحص المزود المخصص'}</span>
              </button>
            </div>
          </div>

          {/* Direct Quick API Key Input (Works without Google Sign-In) */}
          <div className="p-4 rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-blue-600" />
                <span>إضافة مفتاح API مباشرة (يعمل بدون تسجيل دخول)</span>
              </label>

              <select
                value={quickProviderMode}
                onChange={(e) => {
                  const val = e.target.value as 'auto' | 'gemini' | 'openai' | 'custom';
                  setQuickProviderMode(val);
                  if (val === 'custom') setSelectedModel('custom-provider');
                  else if (val === 'openai') setSelectedModel('gpt-4o-mini');
                  else if (val === 'gemini') setSelectedModel('gemini-2.5-flash');
                }}
                aria-label="اختيار نوع المزود"
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-slate-100"
              >
                <option value="auto">كشف تلقائي للمفتاح</option>
                <option value="gemini">Google Gemini (AIza...)</option>
                <option value="openai">OpenAI ChatGPT (sk-...)</option>
                <option value="custom">مزود آخر (DeepSeek / Groq / Claude)</option>
              </select>
            </div>

            {(quickProviderMode === 'custom' || isSelectedCustom) && (
              <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900 space-y-2.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      قالب مزود جاهز:
                    </label>
                    <select
                      value={CUSTOM_PROVIDER_PRESETS.find((p) => p.baseUrl === customCfg.baseUrl)?.id || 'custom'}
                      onChange={(e) => applyCustomPreset(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                    >
                      {CUSTOM_PROVIDER_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                      <option value="custom">مخصص (رابط ونموذج حر)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      البروتوكول:
                    </label>
                    <select
                      value={customCfg.protocol}
                      onChange={(e) =>
                        setCustomCfg((prev) => ({
                          ...prev,
                          protocol: e.target.value as CustomProviderProtocol
                        }))
                      }
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                    >
                      <option value="openai_compatible">متوافق مع OpenAI (DeepSeek / Groq / OpenRouter / Ollama)</option>
                      <option value="anthropic">Anthropic Claude Messages API</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      رابط الخادم (Base URL):
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={customCfg.baseUrl}
                      onChange={(e) => setCustomCfg((prev) => ({ ...prev, baseUrl: e.target.value }))}
                      placeholder="https://api.deepseek.com/v1"
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      اسم النموذج (Model ID):
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={customCfg.modelName}
                      onChange={(e) => setCustomCfg((prev) => ({ ...prev, modelName: e.target.value }))}
                      placeholder="deepseek-chat"
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch gap-2">
              <div className="relative flex-1">
                <input
                  type={showQuickKey ? 'text' : 'password'}
                  value={quickApiKey}
                  onChange={(e) => handleQuickKeyChange(e.target.value)}
                  dir="ltr"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={
                    quickProviderMode === 'custom'
                      ? 'sk-... / gsk_... / sk-ant-... (مفتاح المزود المخصص)'
                      : 'AIza... (Gemini) أو sk-... (OpenAI) أو gsk_...'
                  }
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
                disabled={
                  savingQuickKey ||
                  (!quickApiKey.trim() && !(quickProviderMode === 'custom' && isLocalCustomEndpoint(customCfg.baseUrl)))
                }
                className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0"
              >
                {savingQuickKey ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>{savingQuickKey ? 'جاري الفحص والحفظ...' : 'حفظ واختبار المفتاح'}</span>
              </button>
            </div>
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

          {/* Google Gemini Models */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                <span>نماذج Google Gemini السحابية:</span>
              </label>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {geminiConfigured ? 'جاهز للعمل' : 'أضف مفتاح AIza... أعلاه'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
                    className={`p-3 rounded-2xl border text-right transition-all flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 shadow-sm ring-2 ring-blue-500/20'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-extrabold text-xs">{opt.labelAr}</span>
                      <Cpu className="w-4 h-4 text-blue-600 shrink-0" />
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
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
                <span>نماذج OpenAI ChatGPT و المزود المخصص:</span>
              </label>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {openaiConfigured || customConfigured ? 'جاهز للعمل' : 'اختياري'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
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

              <button
                type="button"
                onClick={() => {
                  setSelectedModel('custom-provider');
                  setQuickProviderMode('custom');
                  setTestResult(null);
                }}
                className={`p-3 rounded-2xl border text-right transition-all flex flex-col justify-between gap-1.5 ${
                  isSelectedCustom
                    ? 'border-indigo-600 bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200 shadow-sm ring-2 ring-indigo-500/20'
                    : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between w-full gap-1">
                  <span className="font-extrabold text-[11px] truncate">{customCfg.label}</span>
                  <Globe2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                </div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed truncate" dir="ltr">
                  {customCfg.modelName}
                </span>
              </button>
            </div>
          </div>

          {/* Personal Keys Vault Info */}
          <div className="p-4 bg-slate-100 dark:bg-slate-800/60 rounded-2xl text-[11px] text-slate-600 dark:text-slate-300 space-y-2 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                <KeyRound className="w-4 h-4 text-blue-600" />
                <span>إدارة كافة مفاتيح الذكاء الاصطناعي والخصوصية</span>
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
                يتم حفظ مفاتيحك محلياً على جهازك وتشفيرها عند تفعيل المزامنة السحابية الاختيارية، ولا يلزم تسجيل الدخول بحساب Google نهائياً.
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
