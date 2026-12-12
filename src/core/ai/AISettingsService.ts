export type GeminiModelId =
  | 'gemini-2.5-flash'
  | 'gemini-2.5-pro'
  | 'gemini-2.0-flash'
  | 'gemini-4-hydrogen'
  | 'gemini-3.5-flash-lite'
  | 'gemini-3.1-flash-lite';
export type OpenAIModelId = 'gpt-4o' | 'gpt-4o-mini' | 'gpt-4.1';
export type CustomModelId = 'custom-provider';
export type AIModelId = GeminiModelId | OpenAIModelId | CustomModelId;
import { hasBackendServer, resolveApiUrl } from '../api/apiUrl';
import {
  isLocalCustomEndpoint,
  loadCustomProviderConfig,
  loadLocalVault,
  persistLocalVault,
  testKeyLiveDirect
} from './DirectClientAI';

export type AIProviderId = 'gemini' | 'openai' | 'custom' | 'offline_only';

export type ExplanationDepth = 'clinical_concise' | 'academic_detailed';
export type SpecialtyFocus =
  | 'general'
  | 'anatomy'
  | 'nursing'
  | 'pharmacology'
  | 'embryology'
  | 'pathology'
  | 'internal';

export interface AIModelOption {
  id: AIModelId;
  provider: 'gemini' | 'openai';
  labelAr: string;
  subtitleAr: string;
}

export interface GeminiModelOption {
  id: GeminiModelId;
  labelAr: string;
  subtitleAr: string;
}

export const SUPPORTED_GEMINI_MODELS: GeminiModelOption[] = [
  {
    id: 'gemini-2.5-flash',
    labelAr: 'Gemini 2.5 Flash (القياسي)',
    subtitleAr: 'سريع وفائق الدقة للترجمة السريرية وشرح المحاضرات والصور'
  },
  {
    id: 'gemini-2.5-pro',
    labelAr: 'Gemini 2.5 Pro (المتقدم)',
    subtitleAr: 'تحليل أكاديمي وسريري عميق للملازم والأسئلة المعقدة'
  },
  {
    id: 'gemini-2.0-flash',
    labelAr: 'Gemini 2.0 Flash (الخفيف)',
    subtitleAr: 'استجابة فورية وخفيفة للمفردات والنصوص الطويلة'
  }
];

export const SUPPORTED_OPENAI_MODELS: Array<{ id: OpenAIModelId; labelAr: string; subtitleAr: string }> = [
  {
    id: 'gpt-4o-mini',
    labelAr: 'ChatGPT (GPT-4o Mini السريع)',
    subtitleAr: 'سرعة عالية وتكلفة منخفضة للترجمة والشرح والملازم'
  },
  {
    id: 'gpt-4o',
    labelAr: 'ChatGPT (GPT-4o المتقدم)',
    subtitleAr: 'تحليل سريري عميق وفهم دقيق للصور والمحاضرات الطبية'
  },
  {
    id: 'gpt-4.1',
    labelAr: 'ChatGPT (GPT-4.1)',
    subtitleAr: 'دقة لغوية ومنهجية عالية للمقارنات الطبية والتشخيصية'
  }
];

export const ALL_AI_MODELS: AIModelOption[] = [
  ...SUPPORTED_GEMINI_MODELS.map((m) => ({ ...m, provider: 'gemini' as const })),
  ...SUPPORTED_OPENAI_MODELS.map((m) => ({ ...m, provider: 'openai' as const }))
];

export interface ProvidersStatus {
  gemini: { configured: boolean; models: GeminiModelId[] };
  openai: { configured: boolean; models: OpenAIModelId[] };
  custom: { configured: boolean; label: string; modelName: string };
}

export const ARABIC_FONT_SIZES = [14, 16, 18, 20, 22, 24, 26, 28, 30, 32] as const;
export type ArabicFontSizeOption = (typeof ARABIC_FONT_SIZES)[number];

export interface ArabicColorOption {
  id: string;
  labelAr: string;
  hex: string;
  isLight?: boolean;
  isDark?: boolean;
}

export const ARABIC_TRANSLATION_COLORS: ArabicColorOption[] = [
  { id: 'red', labelAr: 'الأحمر', hex: '#FF0000' },
  { id: 'black', labelAr: 'الأسود', hex: '#111827', isDark: true },
  { id: 'white', labelAr: 'الأبيض', hex: '#FFFFFF', isLight: true },
  { id: 'blue', labelAr: 'الأزرق', hex: '#2563EB' },
  { id: 'yellow', labelAr: 'الأصفر', hex: '#FACC15', isLight: true },
  { id: 'purple', labelAr: 'البنفسجي', hex: '#9333EA' },
  { id: 'pink', labelAr: 'الوردي', hex: '#EC4899' },
  { id: 'green', labelAr: 'الأخضر', hex: '#16A34A' },
  { id: 'cyan', labelAr: 'السماوي', hex: '#06B6D4', isLight: true },
  { id: 'gray', labelAr: 'الرمادي', hex: '#6B7280' },
  { id: 'brown', labelAr: 'البني', hex: '#92400E', isDark: true }
];

export interface ArabicContrastStyle {
  textShadow: string;
  backdropBg: string;
  canvasStroke: string;
  isLight: boolean;
  isVeryDark: boolean;
}

export function normalizeArabicFontSize(val?: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 20;
  let nearest: number = ARABIC_FONT_SIZES[3]; // 20
  let bestDiff = Infinity;
  for (const s of ARABIC_FONT_SIZES) {
    const d = Math.abs(s - num);
    if (d < bestDiff) {
      bestDiff = d;
      nearest = s;
    }
  }
  return nearest;
}

export function normalizeArabicColor(color?: string): string {
  const raw = (color || '').trim().toUpperCase();
  const match = ARABIC_TRANSLATION_COLORS.find((c) => c.hex.toUpperCase() === raw);
  return match ? match.hex : '#FF0000';
}

export function getArabicContrastStyle(colorHex?: string, forOverlayCanvas = false): ArabicContrastStyle {
  const hex = normalizeArabicColor(colorHex);
  const isWhite = hex === '#FFFFFF';
  const isYellow = hex === '#FACC15';
  const isCyan = hex === '#06B6D4';
  const isVeryDark = hex === '#111827' || hex === '#92400E' || hex === '#9333EA' || hex === '#2563EB';

  if (isWhite || isYellow) {
    return {
      textShadow: '0 1px 2px rgba(15, 23, 42, 0.95), 0 0 6px rgba(15, 23, 42, 0.72)',
      backdropBg: 'rgba(15, 23, 42, 0.78)',
      canvasStroke: 'rgba(15, 23, 42, 0.94)',
      isLight: true,
      isVeryDark: false
    };
  }

  if (isCyan) {
    return {
      textShadow: forOverlayCanvas
        ? '0 0 2px rgba(15, 23, 42, 0.92), 0 1px 3px rgba(15, 23, 42, 0.75)'
        : '0 1px 2px rgba(15, 23, 42, 0.65)',
      backdropBg: forOverlayCanvas ? 'rgba(15, 23, 42, 0.68)' : 'rgba(15, 23, 42, 0.08)',
      canvasStroke: 'rgba(15, 23, 42, 0.9)',
      isLight: true,
      isVeryDark: false
    };
  }

  if (isVeryDark) {
    return {
      textShadow: forOverlayCanvas
        ? '0 0 3px rgba(255, 255, 255, 0.96), 0 0 6px rgba(255, 255, 255, 0.9)'
        : '0 0 1.5px rgba(255, 255, 255, 0.65)',
      backdropBg: forOverlayCanvas ? 'rgba(255, 255, 255, 0.84)' : 'rgba(255, 255, 255, 0.08)',
      canvasStroke: 'rgba(255, 255, 255, 0.96)',
      isLight: false,
      isVeryDark: true
    };
  }

  return {
    textShadow: forOverlayCanvas
      ? '0 0 3px rgba(255, 255, 255, 0.96), 0 0 6px rgba(255, 255, 255, 0.92)'
      : '0 1px 1px rgba(15, 23, 42, 0.12)',
    backdropBg: forOverlayCanvas ? 'rgba(255, 255, 255, 0.8)' : 'transparent',
    canvasStroke: 'rgba(255, 255, 255, 0.95)',
    isLight: false,
    isVeryDark: false
  };
}

export interface TranslationPreferences {
  explanationDepth: ExplanationDepth;
  specialtyFocus: SpecialtyFocus;
  showLatinRoots: boolean;
  turboHybridMode: boolean;
  arabicFontSize: number;
  arabicColor: string;
}

export interface AIConfig {
  provider: AIProviderId;
  model: AIModelId;
  preferOffline: boolean;
  serverAvailable: boolean;
  isValidated: boolean;
  lastTestedAt?: number;
  providersStatus: ProvidersStatus;
}

const STORAGE_KEY = 'smt_ai_config';
const PREFS_STORAGE_KEY = 'smt_translation_prefs';

const DEFAULT_PROVIDERS_STATUS: ProvidersStatus = {
  gemini: { configured: false, models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'] },
  openai: { configured: false, models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1'] },
  custom: { configured: false, label: 'DeepSeek / مزود مخصص', modelName: 'deepseek-chat' }
};

const DEFAULT_PREFS: TranslationPreferences = {
  explanationDepth: 'academic_detailed',
  specialtyFocus: 'general',
  showLatinRoots: true,
  turboHybridMode: true,
  arabicFontSize: 20,
  arabicColor: '#FF0000'
};

class AISettingsService {
  private config: AIConfig = {
    provider: 'gemini',
    model: 'gemini-2.5-flash',
    preferOffline: false,
    serverAvailable: false,
    isValidated: false,
    providersStatus: DEFAULT_PROVIDERS_STATUS
  };

  private prefs: TranslationPreferences = { ...DEFAULT_PREFS };
  private cloudCooldownUntil = 0;
  private lastQuotaMessage = '';
  private listeners: ((config: AIConfig) => void)[] = [];
  private prefListeners: ((prefs: TranslationPreferences) => void)[] = [];

  constructor() {
    this.load();
    this.syncCssVariables();
    if (typeof window !== 'undefined') {
      this.checkServerAvailability();
    }
  }

  public syncCssVariables() {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const size = normalizeArabicFontSize(this.prefs.arabicFontSize);
    const color = normalizeArabicColor(this.prefs.arabicColor);
    const contrast = getArabicContrastStyle(color, false);
    root.style.setProperty('--arabic-trans-size', `${size}px`);
    root.style.setProperty('--arabic-trans-color', color);
    root.style.setProperty('--arabic-trans-shadow', contrast.textShadow);
    root.style.setProperty('--arabic-trans-bg', contrast.backdropBg);
  }

  private isOpenAIModel(model?: string): model is OpenAIModelId {
    return model === 'gpt-4o' || model === 'gpt-4o-mini' || model === 'gpt-4.1';
  }

  private isCustomModel(model?: string): model is CustomModelId {
    return model === 'custom-provider';
  }

  private sanitizeModel(model?: string): AIModelId {
    if (this.isCustomModel(model)) return 'custom-provider';
    if (this.isOpenAIModel(model)) return model;
    if (model === 'gemini-2.5-pro') return 'gemini-2.5-pro';
    if (model === 'gemini-2.0-flash' || model === 'gemini-3.5-flash-lite' || model === 'gemini-3.1-flash-lite') {
      return 'gemini-2.0-flash';
    }
    return 'gemini-2.5-flash';
  }

  private load() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.removeItem('smt_ai_api_key');
      localStorage.removeItem('smt_ai_provider');

      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        const preferOffline = Boolean(parsed.preferOffline) || parsed.provider === 'offline_only';
        const sanitizedModel = this.sanitizeModel(parsed.model);
        const inferredProvider: AIProviderId = preferOffline
          ? 'offline_only'
          : this.isCustomModel(sanitizedModel)
            ? 'custom'
            : this.isOpenAIModel(sanitizedModel)
              ? 'openai'
              : 'gemini';
        const customCfg = loadCustomProviderConfig();
        this.config = {
          provider: inferredProvider,
          model: sanitizedModel,
          preferOffline,
          serverAvailable: Boolean(parsed.serverAvailable),
          isValidated: Boolean(parsed.isValidated),
          lastTestedAt: parsed.lastTestedAt,
          providersStatus: {
            gemini: parsed.providersStatus?.gemini || DEFAULT_PROVIDERS_STATUS.gemini,
            openai: parsed.providersStatus?.openai || DEFAULT_PROVIDERS_STATUS.openai,
            custom: parsed.providersStatus?.custom || {
              configured: false,
              label: customCfg.label,
              modelName: customCfg.modelName
            }
          }
        };
      }

      const storedPrefs = localStorage.getItem(PREFS_STORAGE_KEY);
      if (storedPrefs) {
        const p = JSON.parse(storedPrefs);
        this.prefs = {
          explanationDepth: p.explanationDepth === 'clinical_concise' ? 'clinical_concise' : 'academic_detailed',
          specialtyFocus:
            ['general', 'anatomy', 'nursing', 'pharmacology', 'embryology', 'pathology', 'internal'].includes(p.specialtyFocus)
              ? p.specialtyFocus
              : 'general',
          showLatinRoots: p.showLatinRoots !== false,
          turboHybridMode: p.turboHybridMode !== false,
          arabicFontSize: normalizeArabicFontSize(p.arabicFontSize),
          arabicColor: normalizeArabicColor(p.arabicColor)
        };
      }
    } catch (e) {
      console.warn('Failed to load AI config from storage:', e);
    }
  }

  private persist() {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.config));
    }
    this.notify();
  }

  private persistPrefs() {
    this.syncCssVariables();
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(this.prefs));
    }
    const current = this.getPreferences();
    this.prefListeners.forEach((fn) => {
      try {
        fn(current);
      } catch (err) {
        console.warn('Pref listener error:', err);
      }
    });
  }

  public getConfig(): AIConfig {
    return {
      ...this.config,
      providersStatus: {
        gemini: { ...this.config.providersStatus.gemini },
        openai: { ...this.config.providersStatus.openai },
        custom: { ...(this.config.providersStatus.custom || DEFAULT_PROVIDERS_STATUS.custom) }
      }
    };
  }

  public getPreferences(): TranslationPreferences {
    return { ...this.prefs };
  }

  public setPreferences(partial: Partial<TranslationPreferences>) {
    const next: TranslationPreferences = { ...this.prefs, ...partial };
    if (partial.arabicFontSize !== undefined) {
      next.arabicFontSize = normalizeArabicFontSize(partial.arabicFontSize);
    }
    if (partial.arabicColor !== undefined) {
      next.arabicColor = normalizeArabicColor(partial.arabicColor);
    }
    this.prefs = next;
    this.persistPrefs();
  }

  public subscribePreferences(fn: (prefs: TranslationPreferences) => void): () => void {
    this.prefListeners.push(fn);
    fn(this.getPreferences());
    return () => {
      this.prefListeners = this.prefListeners.filter((l) => l !== fn);
    };
  }

  public getProvidersStatus(): ProvidersStatus {
    return this.getConfig().providersStatus;
  }

  public isProviderConfigured(provider: 'gemini' | 'openai' | 'custom'): boolean {
    return Boolean(this.config.providersStatus?.[provider]?.configured);
  }

  public syncUserVaultAvailability(
    hasGeminiUserKey: boolean,
    hasOpenAIUserKey: boolean,
    hasCustomUserKey: boolean,
    hasValidKey: boolean
  ) {
    const customCfg = loadCustomProviderConfig();
    const nextGemini = Boolean(this.config.providersStatus.gemini.configured || hasGeminiUserKey);
    const nextOpenAI = Boolean(this.config.providersStatus.openai.configured || hasOpenAIUserKey);
    const nextCustom = Boolean(hasCustomUserKey);
    const nextServerAvailable = nextGemini || nextOpenAI || nextCustom;
    const nextValidated = this.config.isValidated || hasValidKey;
    const prevCustom = this.config.providersStatus.custom || DEFAULT_PROVIDERS_STATUS.custom;

    if (
      this.config.providersStatus.gemini.configured === nextGemini &&
      this.config.providersStatus.openai.configured === nextOpenAI &&
      prevCustom.configured === nextCustom &&
      prevCustom.label === customCfg.label &&
      prevCustom.modelName === customCfg.modelName &&
      this.config.serverAvailable === nextServerAvailable &&
      this.config.isValidated === nextValidated
    ) {
      return;
    }

    this.config = {
      ...this.config,
      serverAvailable: nextServerAvailable,
      isValidated: nextValidated,
      providersStatus: {
        gemini: { ...this.config.providersStatus.gemini, configured: nextGemini },
        openai: { ...this.config.providersStatus.openai, configured: nextOpenAI },
        custom: {
          configured: nextCustom,
          label: customCfg.label,
          modelName: customCfg.modelName
        }
      }
    };
    this.persist();
  }

  public isCloudAvailable(): boolean {
    return this.config.serverAvailable && !this.config.preferOffline;
  }

  public isCloudTemporarilyLimited(): boolean {
    if (Date.now() < this.cloudCooldownUntil) {
      return true;
    }
    if (this.cloudCooldownUntil > 0) {
      this.cloudCooldownUntil = 0;
      this.lastQuotaMessage = '';
    }
    return false;
  }

  public getCooldownRemainingSeconds(): number {
    if (Date.now() >= this.cloudCooldownUntil) return 0;
    return Math.max(1, Math.ceil((this.cloudCooldownUntil - Date.now()) / 1000));
  }

  public getQuotaMessage(): string {
    return this.lastQuotaMessage;
  }

  public markQuotaExceeded(retryAfterSeconds = 60, message?: string) {
    const safeSec = Math.min(180, Math.max(5, Number(retryAfterSeconds) || 60));
    this.cloudCooldownUntil = Date.now() + safeSec * 1000;
    if (message) {
      this.lastQuotaMessage = message;
    }
    this.notify();
  }

  public handleServerAiResponse(json: any) {
    if (!json || typeof json !== 'object') return;
    if (json.isQuotaExceeded) {
      this.markQuotaExceeded(json.retryAfterSeconds || 60, json.message || json.error);
    } else if (json.needsServerKey) {
      const nextStatus: ProvidersStatus = {
        gemini: { ...this.config.providersStatus.gemini },
        openai: { ...this.config.providersStatus.openai },
        custom: { ...(this.config.providersStatus.custom || DEFAULT_PROVIDERS_STATUS.custom) }
      };
      if (json.provider === 'none') {
        nextStatus.gemini.configured = false;
        nextStatus.openai.configured = false;
        nextStatus.custom.configured = false;
      } else if (json.provider === 'gemini') {
        nextStatus.gemini.configured = false;
      } else if (json.provider === 'openai') {
        nextStatus.openai.configured = false;
      } else if (json.provider === 'custom') {
        nextStatus.custom.configured = false;
      }
      const anyAvailable = nextStatus.gemini.configured || nextStatus.openai.configured || nextStatus.custom.configured;
      this.config = {
        ...this.config,
        serverAvailable: anyAvailable,
        isValidated: anyAvailable ? this.config.isValidated : false,
        providersStatus: nextStatus
      };
      this.persist();
    } else if (json.success && !json.isQuotaExceeded) {
      this.cloudCooldownUntil = 0;
      this.lastQuotaMessage = '';
    }
  }

  public hasApiKey(): boolean {
    return this.isCloudAvailable();
  }

  public getModel(): AIModelId {
    return this.config.model;
  }

  public setModel(model: AIModelId) {
    this.cloudCooldownUntil = 0;
    const cleanModel = this.sanitizeModel(model);
    this.config = {
      ...this.config,
      provider: this.isCustomModel(cleanModel)
        ? 'custom'
        : this.isOpenAIModel(cleanModel)
          ? 'openai'
          : 'gemini',
      model: cleanModel,
      preferOffline: false
    };
    this.persist();
  }

  public setPreferOffline(preferOffline: boolean) {
    this.config = {
      ...this.config,
      provider: preferOffline
        ? 'offline_only'
        : this.isCustomModel(this.config.model)
          ? 'custom'
          : this.isOpenAIModel(this.config.model)
            ? 'openai'
            : 'gemini',
      preferOffline
    };
    this.persist();
  }

  public async checkServerAvailability(): Promise<boolean> {
    const localVault = loadLocalVault();
    const customCfg = loadCustomProviderConfig();
    const localGemini = Boolean(localVault.gemini_1?.rawKey || localVault.gemini_2?.rawKey);
    const localOpenAI = Boolean(localVault.openai_1?.rawKey || localVault.openai_2?.rawKey);
    const localCustom = Boolean(
      localVault.custom_1 &&
      (localVault.custom_1.rawKey || isLocalCustomEndpoint(customCfg.baseUrl))
    );
    const localAnyValid = Object.values(localVault).some((s) => s?.status === 'valid');

    let serverGemini = false;
    let serverOpenAI = false;
    let data: any = null;

    if (hasBackendServer()) {
      try {
        const res = await fetch(resolveApiUrl('/api/ai/status'));
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          data = await res.json();
          serverGemini = Boolean(data.providers?.gemini?.configured ?? data.serverConfigured);
          serverOpenAI = Boolean(data.providers?.openai?.configured);
          if (data.isQuotaExceeded && data.retryAfterSeconds) {
            this.markQuotaExceeded(data.retryAfterSeconds);
          }
        }
      } catch {
        // Standalone offline/APK mode - proceed with local keys
      }
    }

    const geminiConfigured = localGemini || serverGemini;
    const openaiConfigured = localOpenAI || serverOpenAI;
    const customConfigured = localCustom;
    const available = geminiConfigured || openaiConfigured || customConfigured;

    let nextModel = this.config.model;
    let nextProvider: AIProviderId = this.config.preferOffline
      ? 'offline_only'
      : this.isCustomModel(nextModel)
        ? 'custom'
        : this.isOpenAIModel(nextModel)
          ? 'openai'
          : 'gemini';

    if (!this.config.preferOffline) {
      if (this.isCustomModel(nextModel) && !customConfigured) {
        if (geminiConfigured) {
          nextModel = 'gemini-2.5-flash';
          nextProvider = 'gemini';
        } else if (openaiConfigured) {
          nextModel = 'gpt-4o-mini';
          nextProvider = 'openai';
        }
      } else if (this.isOpenAIModel(nextModel) && !openaiConfigured) {
        if (geminiConfigured) {
          nextModel = 'gemini-2.5-flash';
          nextProvider = 'gemini';
        } else if (customConfigured) {
          nextModel = 'custom-provider';
          nextProvider = 'custom';
        }
      } else if (!this.isOpenAIModel(nextModel) && !this.isCustomModel(nextModel) && !geminiConfigured) {
        if (openaiConfigured) {
          nextModel = 'gpt-4o-mini';
          nextProvider = 'openai';
        } else if (customConfigured) {
          nextModel = 'custom-provider';
          nextProvider = 'custom';
        }
      }
    }

    this.config = {
      ...this.config,
      provider: nextProvider,
      model: nextModel,
      serverAvailable: available,
      isValidated: available ? (this.config.isValidated || localAnyValid) : false,
      providersStatus: {
        gemini: {
          configured: geminiConfigured,
          models: data?.providers?.gemini?.models || ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash']
        },
        openai: {
          configured: openaiConfigured,
          models: data?.providers?.openai?.models || ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1']
        },
        custom: {
          configured: customConfigured,
          label: customCfg.label,
          modelName: customCfg.modelName
        }
      }
    };
    this.persist();
    return available;
  }

  public subscribe(fn: (config: AIConfig) => void): () => void {
    this.listeners.push(fn);
    fn(this.getConfig());
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  private notify() {
    const current = this.getConfig();
    this.listeners.forEach((fn) => {
      try {
        fn(current);
      } catch (err) {
        console.warn('Listener error in AISettingsService:', err);
      }
    });
  }

  public async testServerConnection(model?: AIModelId): Promise<{ success: boolean; message: string }> {
    const targetModel = this.sanitizeModel(model || this.config.model);
    const targetProvider: 'gemini' | 'openai' | 'custom' = this.isCustomModel(targetModel)
      ? 'custom'
      : this.isOpenAIModel(targetModel)
        ? 'openai'
        : 'gemini';

    const localVault = loadLocalVault();
    const customCfg = loadCustomProviderConfig();
    const localSlot =
      targetProvider === 'custom'
        ? localVault.custom_1
        : targetProvider === 'openai'
          ? localVault.openai_1 || localVault.openai_2
          : localVault.gemini_1 || localVault.gemini_2;

    if (localSlot && (localSlot.rawKey || (targetProvider === 'custom' && isLocalCustomEndpoint(customCfg.baseUrl)))) {
      const live = await testKeyLiveDirect({
        provider: targetProvider,
        apiKey: localSlot.rawKey || '',
        model: targetModel,
        customConfig: customCfg
      });
      const nowIso = new Date().toISOString().slice(0, 40);
      localVault[localSlot.slotId] = {
        ...localSlot,
        status: live.status,
        statusMessage: live.message.slice(0, 240),
        lastTestedAt: nowIso,
        updatedAt: nowIso
      };
      persistLocalVault(localVault);

      const nextStatus: ProvidersStatus = {
        gemini: { ...this.config.providersStatus.gemini },
        openai: { ...this.config.providersStatus.openai },
        custom: { ...(this.config.providersStatus.custom || DEFAULT_PROVIDERS_STATUS.custom) }
      };
      nextStatus[targetProvider].configured = true;

      this.config = {
        ...this.config,
        provider: targetProvider,
        model: targetModel,
        preferOffline: false,
        serverAvailable: true,
        isValidated: live.valid,
        lastTestedAt: Date.now(),
        providersStatus: nextStatus
      };
      this.persist();
      return { success: live.valid, message: live.message };
    }

    if (targetProvider === 'custom' || !hasBackendServer()) {
      const providerLabel =
        targetProvider === 'openai'
          ? 'OpenAI'
          : targetProvider === 'custom'
            ? customCfg.label || 'المزود المخصص'
            : 'Gemini';
      return {
        success: false,
        message: `لا يوجد مفتاح ${providerLabel} محفوظ بعد. أضف مفتاحك في الحقل المخصص أعلاه أو في الإعدادات.`
      };
    }

    try {
      const response = await fetch(resolveApiUrl('/api/ai/test-key'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: targetModel })
      });
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return {
          success: false,
          message: 'الخادم الوسيط غير متاح هنا. أضف مفتاح Gemini أو OpenAI أو مزوداً مخصصاً للعمل مباشرة عبر الإنترنت.'
        };
      }
      const data = await response.json();
      this.handleServerAiResponse(data);

      if (response.ok && data.success) {
        const nextStatus: ProvidersStatus = {
          gemini: { ...this.config.providersStatus.gemini },
          openai: { ...this.config.providersStatus.openai },
          custom: { ...(this.config.providersStatus.custom || DEFAULT_PROVIDERS_STATUS.custom) }
        };
        nextStatus[targetProvider].configured = true;
        this.config = {
          ...this.config,
          provider: targetProvider,
          model: targetModel,
          preferOffline: false,
          serverAvailable: true,
          isValidated: true,
          lastTestedAt: Date.now(),
          providersStatus: nextStatus
        };
        this.persist();
        return {
          success: true,
          message: data.message || `تم التحقق من اتصال (${targetModel}) بنجاح.`
        };
      }

      const nextStatus: ProvidersStatus = {
        gemini: { ...this.config.providersStatus.gemini },
        openai: { ...this.config.providersStatus.openai },
        custom: { ...(this.config.providersStatus.custom || DEFAULT_PROVIDERS_STATUS.custom) }
      };
      if (data.needsServerKey) {
        nextStatus[targetProvider].configured = false;
      }
      this.config = {
        ...this.config,
        model: targetModel,
        isValidated: false,
        providersStatus: nextStatus
      };
      this.persist();
      return {
        success: false,
        message: data.error || 'تعذر التحقق من اتصال الذكاء الاصطناعي عبر الخادم الوسيط.'
      };
    } catch (err: any) {
      return {
        success: false,
        message: `تعذر الاتصال بالخادم: ${err.message || 'تحقق من الإنترنت أو أضف مفتاحك الشخصي مباشرة'}`
      };
    }
  }
}

export const aiSettingsService = new AISettingsService();
