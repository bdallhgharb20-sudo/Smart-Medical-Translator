export type DirectSlotId = 'gemini_1' | 'gemini_2' | 'openai_1' | 'openai_2' | 'custom_1';
export type DirectProviderType = 'gemini' | 'openai' | 'custom';
export type DirectKeyStatus = 'untested' | 'valid' | 'invalid' | 'quota_limited' | 'needs_resave';
export type DirectPriorityOrder = 'key_1_first' | 'key_2_first';
export type DirectPrimaryProviderMode = 'gemini' | 'openai' | 'custom' | 'manual';
export type CustomProviderProtocol = 'openai_compatible' | 'anthropic';

export interface CustomProviderConfig {
  label: string;
  baseUrl: string;
  modelName: string;
  protocol: CustomProviderProtocol;
}

export interface CustomProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
  modelName: string;
  protocol: CustomProviderProtocol;
  keyHint: string;
}

export const CUSTOM_PROVIDER_PRESETS: CustomProviderPreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek AI',
    baseUrl: 'https://api.deepseek.com/v1',
    modelName: 'deepseek-chat',
    protocol: 'openai_compatible',
    keyHint: 'sk-...'
  },
  {
    id: 'groq',
    label: 'Groq (Llama / Mixtral)',
    baseUrl: 'https://api.groq.com/openai/v1',
    modelName: 'llama-3.3-70b-versatile',
    protocol: 'openai_compatible',
    keyHint: 'gsk_...'
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    modelName: 'google/gemini-2.5-flash',
    protocol: 'openai_compatible',
    keyHint: 'sk-or-...'
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    baseUrl: 'https://api.anthropic.com/v1',
    modelName: 'claude-3-5-sonnet-latest',
    protocol: 'anthropic',
    keyHint: 'sk-ant-...'
  },
  {
    id: 'ollama',
    label: 'مزود مخصص / Ollama محلي',
    baseUrl: 'http://localhost:11434/v1',
    modelName: 'llama3.1',
    protocol: 'openai_compatible',
    keyHint: 'اختياري للخادم المحلي'
  }
];

export const DEFAULT_CUSTOM_PROVIDER_CONFIG: CustomProviderConfig = {
  label: 'DeepSeek AI',
  baseUrl: 'https://api.deepseek.com/v1',
  modelName: 'deepseek-chat',
  protocol: 'openai_compatible'
};

export interface LocalVaultKeySlot {
  slotId: DirectSlotId;
  provider: DirectProviderType;
  rawKey: string;
  maskedKey: string;
  status: DirectKeyStatus;
  statusMessage?: string;
  lastTestedAt?: string;
  updatedAt: string;
}

export interface DirectRoutingConfig {
  primaryProvider: DirectPrimaryProviderMode;
  manualProvider: DirectProviderType;
  autoFallbackEnabled: boolean;
  keyFallbackEnabled: boolean;
  geminiKeyPriority: DirectPriorityOrder;
  openaiKeyPriority: DirectPriorityOrder;
}

export interface DirectSlotUpdate {
  slotId: DirectSlotId;
  status: 'valid' | 'invalid' | 'quota_limited' | 'untested';
  message: string;
}

const LOCAL_VAULT_STORAGE_KEY = 'smt_local_ai_vault_v1';
const CUSTOM_PROVIDER_CONFIG_KEY = 'smt_custom_ai_provider_v1';

const ALL_SLOT_IDS: DirectSlotId[] = ['gemini_1', 'gemini_2', 'openai_1', 'openai_2', 'custom_1'];

const STRICT_APP_CHAT_SYSTEM_INSTRUCTION = `أنت المساعد الطبي الذكي المدمج حصرياً داخل تطبيق «المترجم الطبي الذكي — Smart Medical Translator» لطلاب الطب والتمريض والعلوم الصحية.
مهامك داخل التطبيق فقط:
1. ترجمة النصوص الطبية والصحية والأكاديمية بين الإنجليزية والعربية مع تفكيك الجذور اللاتينية/اليونانية وتقديم الترجمة بين السطور كلمة بكلمة عند الحاجة.
2. شرح المحاضرات والملازم الطبية، تلخيصها، تحليل الصور الطبية أو الوصفات والمختبرات المرفقة، واستخراج المصطلحات السريرية.
3. الإجابة عن أسئلة المستخدم الطبية والصحية والأكاديمية ومساعدته في استخدام أدوات التطبيق.
أسلوب الرد: لغة عربية طبية واضحة ومنظمة مع ذكر المصطلح الإنجليزي بين قوسين، وعدم اختلاق أي كلمة غير موجودة في النص أو المرفق.`;

interface NativeHttpResult {
  ok: boolean;
  status: number;
  body: string;
  error?: string;
}

const nativeHttpPending = new Map<string, (res: NativeHttpResult) => void>();

function ensureNativeHttpResolverRegistered(): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as {
    __smtNativeHttpResolve?: (requestId: string, payloadJson: string) => void;
  };
  if (!w.__smtNativeHttpResolve) {
    w.__smtNativeHttpResolve = (requestId: string, payloadJson: string) => {
      const resolver = nativeHttpPending.get(requestId);
      if (!resolver) return;
      nativeHttpPending.delete(requestId);
      try {
        const parsed = JSON.parse(payloadJson || '{}');
        resolver({
          ok: Boolean(parsed.ok),
          status: Number(parsed.status || 0),
          body: typeof parsed.body === 'string' ? parsed.body : '',
          error: typeof parsed.error === 'string' ? parsed.error : undefined
        });
      } catch {
        resolver({ ok: false, status: 0, body: '', error: 'Invalid native HTTP payload' });
      }
    };
  }
}

async function callNativeHttpBridge(url: string, init?: RequestInit): Promise<Response> {
  ensureNativeHttpResolverRegistered();
  const bridge = (window as unknown as {
    AndroidNative?: {
      httpRequestAsync?: (
        requestId: string,
        urlStr: string,
        method: string,
        headersJson: string,
        bodyStr: string
      ) => void;
    };
  }).AndroidNative;

  if (!bridge || typeof bridge.httpRequestAsync !== 'function') {
    throw new Error('Native HTTP bridge unavailable');
  }

  const reqId = `nat_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const method = String(init?.method || 'GET').toUpperCase();
  const headersRecord: Record<string, string> = {};
  if (init?.headers) {
    if (init.headers instanceof Headers) {
      init.headers.forEach((v, k) => {
        headersRecord[k] = v;
      });
    } else if (Array.isArray(init.headers)) {
      for (const [k, v] of init.headers) {
        headersRecord[k] = String(v);
      }
    } else {
      for (const [k, v] of Object.entries(init.headers)) {
        if (v !== undefined) headersRecord[k] = String(v);
      }
    }
  }
  const bodyStr = typeof init?.body === 'string' ? init.body : '';

  const nativeRes = await new Promise<NativeHttpResult>((resolve, reject) => {
    const timer = setTimeout(() => {
      nativeHttpPending.delete(reqId);
      reject(new Error('انتهت مهلة الاتصال بالخادم (Native HTTP timeout)'));
    }, 50000);

    nativeHttpPending.set(reqId, (res) => {
      clearTimeout(timer);
      resolve(res);
    });

    try {
      bridge.httpRequestAsync!(reqId, url, method, JSON.stringify(headersRecord), bodyStr);
    } catch (err) {
      clearTimeout(timer);
      nativeHttpPending.delete(reqId);
      reject(err);
    }
  });

  if (nativeRes.status === 0) {
    throw new Error(nativeRes.error || 'فشل الاتصال الشبكي بالخادم الخارجي');
  }

  return new Response(nativeRes.body, {
    status: nativeRes.status,
    headers: { 'Content-Type': 'application/json' }
  });
}

export async function smartClientFetch(
  url: string,
  init?: RequestInit,
  customFetchFn?: typeof fetch
): Promise<Response> {
  if (customFetchFn) {
    return customFetchFn(url, init);
  }

  try {
    return await fetch(url, init);
  } catch (fetchErr: any) {
    const hasNativeHttp =
      typeof window !== 'undefined' &&
      typeof (window as any).AndroidNative?.httpRequestAsync === 'function';
    if (hasNativeHttp) {
      return await callNativeHttpBridge(url, init);
    }
    const netErr: any = new Error(fetchErr?.message || 'تعذر الاتصال بالشبكة');
    netErr.isNetworkError = true;
    throw netErr;
  }
}

export function sanitizeKeyFromMessage(text: string, keys: string[]): string {
  let out = String(text || '');
  for (const k of keys) {
    if (k && k.length >= 6) {
      out = out.split(k).join('[REDACTED]');
    }
  }
  out = out.replace(/AIza[0-9A-Za-z._-]{12,}/g, 'AIza***');
  out = out.replace(/sk-[0-9A-Za-z._-]{12,}/g, 'sk-***');
  out = out.replace(/gsk_[0-9A-Za-z._-]{12,}/g, 'gsk_***');
  return out;
}

export function maskApiKey(rawKey: string): string {
  const clean = (rawKey || '').trim();
  if (!clean) return 'بدون مفتاح (محلي)';
  if (clean.length <= 10) return '••••••';
  return `${clean.slice(0, 6)}••••••${clean.slice(-4)}`;
}

export function isLocalCustomEndpoint(baseUrl?: string): boolean {
  const lower = String(baseUrl || '').trim().toLowerCase();
  return lower.includes('localhost') || lower.includes('127.0.0.1') || lower.includes('10.0.2.2');
}

export function cleanAndValidateApiKey(
  provider: DirectProviderType,
  rawKey: string,
  customConfig?: CustomProviderConfig
): { valid: boolean; cleaned: string; error?: string } {
  let cleaned = String(rawKey || '')
    .replace(/[\u200B-\u200D\uFEFF\u202A-\u202E]/g, '')
    .replace(/[\r\n\t]+/g, '')
    .trim()
    .replace(/^Bearer\s+/i, '')
    .replace(/^x-api-key:\s*/i, '')
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim();

  if (provider === 'custom') {
    if (!cleaned && isLocalCustomEndpoint(customConfig?.baseUrl)) {
      return { valid: true, cleaned: '' };
    }
    if (!cleaned) {
      return {
        valid: false,
        cleaned: '',
        error: 'يرجى إدخال مفتاح المزود المخصص (أو استخدام رابط محلي localhost/127.0.0.1 لـ Ollama).'
      };
    }
    if (/\s/.test(cleaned)) {
      return { valid: false, cleaned, error: 'المفتاح غير صالح لاحتوائه على مسافات داخلية.' };
    }
    if (cleaned.length < 6 || cleaned.length > 400) {
      return {
        valid: false,
        cleaned,
        error: 'طول مفتاح المزود المخصص غير صالح (يجب أن يكون 6 أحرف على الأقل).'
      };
    }
    return { valid: true, cleaned };
  }

  if (!cleaned) {
    return { valid: false, cleaned: '', error: 'لا يمكن حفظ مفتاح فارغ. يرجى إدخال المفتاح كاملاً.' };
  }
  if (/\s/.test(cleaned)) {
    return { valid: false, cleaned, error: 'المفتاح غير صالح لاحتوائه على مسافات بين الأحرف.' };
  }

  if (provider === 'gemini') {
    if (cleaned.startsWith('sk-')) {
      return {
        valid: false,
        cleaned,
        error:
          'هذا مفتاح OpenAI أو مزود آخر (يبدأ بـ sk-). يرجى وضعه في خانة OpenAI ChatGPT أو المزود المخصص، أو إدخال مفتاح Gemini يبدأ بـ AIza.'
      };
    }
    if (!cleaned.startsWith('AIza') || cleaned.length < 20 || cleaned.length > 220) {
      return {
        valid: false,
        cleaned,
        error: 'صيغة مفتاح Gemini غير صالحة. يجب أن يبدأ بـ AIza ولا يقل عن 20 حرفاً.'
      };
    }
    if (!/^[A-Za-z0-9._-]+$/.test(cleaned)) {
      return { valid: false, cleaned, error: 'مفتاح Gemini يحتوي على رموز غير مسموح بها.' };
    }
  } else {
    if (cleaned.startsWith('AIza')) {
      return {
        valid: false,
        cleaned,
        error: 'هذا مفتاح Google Gemini (يبدأ بـ AIza). يرجى وضعه في خانة Gemini أو إدخال مفتاح OpenAI يبدأ بـ sk-.'
      };
    }
    if (!cleaned.startsWith('sk-') || cleaned.length < 20 || cleaned.length > 350) {
      return {
        valid: false,
        cleaned,
        error: 'صيغة مفتاح OpenAI غير صالحة. يجب أن يبدأ المفتاح بـ sk- ولا يقل عن 20 حرفاً.'
      };
    }
    if (!/^[A-Za-z0-9._-]+$/.test(cleaned)) {
      return { valid: false, cleaned, error: 'مفتاح OpenAI يحتوي على رموز غير مسموح بها.' };
    }
  }
  return { valid: true, cleaned };
}

export function loadCustomProviderConfig(): CustomProviderConfig {
  let raw: string | null = null;
  try {
    if (typeof localStorage !== 'undefined') {
      raw = localStorage.getItem(CUSTOM_PROVIDER_CONFIG_KEY);
    }
  } catch {
    raw = null;
  }
  if (!raw && typeof window !== 'undefined') {
    try {
      const nativeRes = (window as any).AndroidNative?.loadAppSetting?.(CUSTOM_PROVIDER_CONFIG_KEY);
      if (typeof nativeRes === 'string' && nativeRes.trim().startsWith('{')) {
        raw = nativeRes;
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(CUSTOM_PROVIDER_CONFIG_KEY, raw);
        }
      }
    } catch {
      // ignore native load error
    }
  }
  if (!raw) return { ...DEFAULT_CUSTOM_PROVIDER_CONFIG };
  try {
    const parsed = JSON.parse(raw);
    return {
      label: String(parsed?.label || DEFAULT_CUSTOM_PROVIDER_CONFIG.label).trim().slice(0, 60),
      baseUrl: String(parsed?.baseUrl || DEFAULT_CUSTOM_PROVIDER_CONFIG.baseUrl).trim().slice(0, 260),
      modelName: String(parsed?.modelName || DEFAULT_CUSTOM_PROVIDER_CONFIG.modelName).trim().slice(0, 120),
      protocol: parsed?.protocol === 'anthropic' ? 'anthropic' : 'openai_compatible'
    };
  } catch {
    return { ...DEFAULT_CUSTOM_PROVIDER_CONFIG };
  }
}

export function persistCustomProviderConfig(cfg: CustomProviderConfig): CustomProviderConfig {
  const clean: CustomProviderConfig = {
    label: String(cfg.label || DEFAULT_CUSTOM_PROVIDER_CONFIG.label).trim().slice(0, 60) || 'مزود مخصص',
    baseUrl: String(cfg.baseUrl || DEFAULT_CUSTOM_PROVIDER_CONFIG.baseUrl).trim().replace(/\/+$/, '').slice(0, 260),
    modelName: String(cfg.modelName || DEFAULT_CUSTOM_PROVIDER_CONFIG.modelName).trim().slice(0, 120),
    protocol: cfg.protocol === 'anthropic' ? 'anthropic' : 'openai_compatible'
  };
  const json = JSON.stringify(clean);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CUSTOM_PROVIDER_CONFIG_KEY, json);
    }
  } catch {
    // ignore storage errors
  }
  try {
    if (typeof window !== 'undefined') {
      (window as any).AndroidNative?.saveAppSetting?.(CUSTOM_PROVIDER_CONFIG_KEY, json);
    }
  } catch {
    // ignore native errors
  }
  return clean;
}

export function getGeminiModelCandidates(requestedModel?: string): string[] {
  const m = String(requestedModel || '').trim();
  if (m === 'gemini-2.5-pro') {
    return ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.0-flash'];
  }
  if (m === 'gemini-2.0-flash') {
    return ['gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-1.5-flash'];
  }
  if (m === 'gemini-3.5-flash-lite' || m === 'gemini-3.1-flash-lite' || m === 'gemini-2.5-flash-lite') {
    return ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash'];
  }
  if (m === 'gemini-2.5-flash' || m === 'gemini-4-hydrogen' || !m) {
    return ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
  }
  if (m.startsWith('gemini-')) {
    return [m, 'gemini-2.5-flash', 'gemini-2.0-flash'];
  }
  return ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
}

export function resolveOpenAIModel(requestedModel?: string): string {
  const m = String(requestedModel || '').trim();
  if (m === 'gpt-4o' || m === 'gpt-4o-mini' || m === 'gpt-4.1') {
    return m;
  }
  return 'gpt-4o-mini';
}

export function parseJsonSafely(text: string): any {
  const raw = String(text || '').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      try {
        return JSON.parse(fenced[1].trim());
      } catch {
        // continue
      }
    }
    const firstBrace = raw.indexOf('{');
    const lastBrace = raw.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(raw.slice(firstBrace, lastBrace + 1));
      } catch {
        // continue
      }
    }
    return { rawOutput: raw };
  }
}

export function buildLocalCandidateChain(
  slots: Record<DirectSlotId, LocalVaultKeySlot | null>,
  routing: DirectRoutingConfig,
  requestedModel?: string,
  customConfig?: CustomProviderConfig
): Array<{ slotId: DirectSlotId; provider: DirectProviderType; apiKey: string; model: string }> {
  const reqStr = String(requestedModel || '').trim();
  const modelProvider: DirectProviderType | null =
    reqStr === 'custom-provider'
      ? 'custom'
      : reqStr.startsWith('gpt-')
        ? 'openai'
        : reqStr.startsWith('gemini-')
          ? 'gemini'
          : null;

  const primaryProvider: DirectProviderType =
    modelProvider ||
    (routing.primaryProvider === 'manual' ? routing.manualProvider : routing.primaryProvider);

  const fallbackOrder: DirectProviderType[] =
    primaryProvider === 'gemini'
      ? ['openai', 'custom']
      : primaryProvider === 'openai'
        ? ['gemini', 'custom']
        : ['gemini', 'openai'];

  const resolvedCustomModel = (customConfig || loadCustomProviderConfig()).modelName || 'deepseek-chat';

  const pickSlotsForProvider = (p: DirectProviderType): LocalVaultKeySlot[] => {
    if (p === 'custom') {
      const c1 = slots.custom_1;
      if (!c1) return [];
      const localNoKeyAllowed = isLocalCustomEndpoint((customConfig || loadCustomProviderConfig()).baseUrl);
      return c1.rawKey?.trim() || localNoKeyAllowed ? [c1] : [];
    }
    const s1 = slots[p === 'gemini' ? 'gemini_1' : 'openai_1'];
    const s2 = slots[p === 'gemini' ? 'gemini_2' : 'openai_2'];
    const order = p === 'gemini' ? routing.geminiKeyPriority : routing.openaiKeyPriority;
    const ordered = order === 'key_2_first' ? [s2, s1] : [s1, s2];
    const validSlots = ordered.filter((s): s is LocalVaultKeySlot => Boolean(s && s.rawKey?.trim()));
    if (!routing.keyFallbackEnabled && validSlots.length > 1) {
      return [validSlots[0]];
    }
    return validSlots;
  };

  const modelForProvider = (p: DirectProviderType): string => {
    if (p === 'openai') return resolveOpenAIModel(reqStr);
    if (p === 'custom') return resolvedCustomModel;
    return getGeminiModelCandidates(reqStr)[0];
  };

  const chain: Array<{ slotId: DirectSlotId; provider: DirectProviderType; apiKey: string; model: string }> = [];
  for (const s of pickSlotsForProvider(primaryProvider)) {
    chain.push({
      slotId: s.slotId,
      provider: primaryProvider,
      apiKey: s.rawKey.trim(),
      model: modelForProvider(primaryProvider)
    });
  }

  if (routing.autoFallbackEnabled && routing.primaryProvider !== 'manual') {
    for (const sec of fallbackOrder) {
      for (const s of pickSlotsForProvider(sec)) {
        chain.push({
          slotId: s.slotId,
          provider: sec,
          apiKey: s.rawKey.trim(),
          model: modelForProvider(sec)
        });
      }
    }
  }

  return chain;
}

export function loadLocalVault(): Record<DirectSlotId, LocalVaultKeySlot | null> {
  const empty: Record<DirectSlotId, LocalVaultKeySlot | null> = {
    gemini_1: null,
    gemini_2: null,
    openai_1: null,
    openai_2: null,
    custom_1: null
  };
  let raw: string | null = null;
  try {
    if (typeof localStorage !== 'undefined') {
      raw = localStorage.getItem(LOCAL_VAULT_STORAGE_KEY);
    }
  } catch {
    raw = null;
  }
  if (!raw && typeof window !== 'undefined') {
    try {
      const nativeRes = (window as any).AndroidNative?.loadLocalVault?.();
      if (typeof nativeRes === 'string' && nativeRes.trim().startsWith('{')) {
        raw = nativeRes;
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(LOCAL_VAULT_STORAGE_KEY, raw);
        }
      }
    } catch {
      // ignore native fallback error
    }
  }
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw);
    for (const k of ALL_SLOT_IDS) {
      const item = parsed?.[k];
      if (item && typeof item.rawKey === 'string' && (item.rawKey.trim() || k === 'custom_1')) {
        const provider: DirectProviderType =
          k === 'custom_1' ? 'custom' : k.startsWith('openai_') ? 'openai' : 'gemini';
        empty[k] = {
          slotId: k,
          provider,
          rawKey: item.rawKey.trim(),
          maskedKey: item.maskedKey || maskApiKey(item.rawKey),
          status: ['untested', 'valid', 'invalid', 'quota_limited', 'needs_resave'].includes(item.status)
            ? item.status
            : 'untested',
          statusMessage: typeof item.statusMessage === 'string' ? item.statusMessage : undefined,
          lastTestedAt: typeof item.lastTestedAt === 'string' ? item.lastTestedAt : undefined,
          updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString()
        };
      }
    }
  } catch {
    // ignore invalid json
  }
  return empty;
}

export function persistLocalVault(slots: Record<DirectSlotId, LocalVaultKeySlot | null>): void {
  const json = JSON.stringify(slots);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOCAL_VAULT_STORAGE_KEY, json);
    }
  } catch {
    // ignore storage errors
  }
  try {
    if (typeof window !== 'undefined') {
      (window as any).AndroidNative?.saveLocalVault?.(json);
    }
  } catch {
    // ignore native errors
  }
}

export function isQuotaHttpOrMsg(status: number, msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    status === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('insufficient_quota') ||
    lower.includes('rate limit') ||
    lower.includes('quota')
  );
}

export function isAuthHttpOrMsg(status: number, msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    status === 401 ||
    status === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid_api_key') ||
    lower.includes('incorrect api key') ||
    lower.includes('authentication_error') ||
    lower.includes('permission denied')
  );
}

export function isNetworkTransportError(err: any, status = 0, msg = ''): boolean {
  if (status > 0) return false;
  if (err?.isNetworkError) return true;
  const lower = msg.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network error') ||
    lower.includes('err_internet_disconnected') ||
    lower.includes('timeout') ||
    lower.includes('تعذر الاتصال') ||
    lower.includes('فشل الاتصال الشبكي') ||
    lower.includes('load failed')
  );
}

async function callGeminiDirect(params: {
  apiKey: string;
  requestedModel?: string;
  contents: any[];
  systemInstruction?: string;
  jsonMode?: boolean;
  maxOutputTokens?: number;
  fetchFn?: typeof fetch;
}): Promise<{ text: string; modelUsed: string }> {
  const candidates = getGeminiModelCandidates(params.requestedModel);
  let lastErr: any = null;

  for (const model of candidates) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(params.apiKey)}`;
    const payload: any = {
      contents: params.contents
    };
    if (params.systemInstruction) {
      payload.systemInstruction = { parts: [{ text: params.systemInstruction }] };
    }
    const genConfig: any = {};
    if (params.jsonMode) {
      genConfig.responseMimeType = 'application/json';
    }
    if (params.maxOutputTokens) {
      genConfig.maxOutputTokens = params.maxOutputTokens;
    }
    if (Object.keys(genConfig).length > 0) {
      payload.generationConfig = genConfig;
    }

    const res = await smartClientFetch(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      },
      params.fetchFn
    );

    if (res.ok) {
      const data: any = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts;
      const text = Array.isArray(parts)
        ? parts.map((p: any) => p?.text || '').join('')
        : '';
      return { text, modelUsed: model };
    }

    const errText = await res.text().catch(() => '');
    const cleanErr = sanitizeKeyFromMessage(errText.slice(0, 260), [params.apiKey]);
    const err: any = new Error(`Gemini HTTP ${res.status}: ${cleanErr}`);
    err.status = res.status;
    lastErr = err;

    if (res.status === 404) {
      continue;
    }
    throw err;
  }

  throw lastErr || new Error('Gemini model request failed');
}

async function callOpenAIDirect(params: {
  apiKey: string;
  requestedModel?: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }>;
  jsonMode?: boolean;
  maxTokens?: number;
  fetchFn?: typeof fetch;
}): Promise<{ text: string; modelUsed: string }> {
  const model = resolveOpenAIModel(params.requestedModel);
  const body: any = {
    model,
    messages: params.messages
  };
  if (params.jsonMode) {
    body.response_format = { type: 'json_object' };
  }
  if (params.maxTokens) {
    body.max_tokens = params.maxTokens;
  }

  const res = await smartClientFetch(
    'https://api.openai.com/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`
      },
      body: JSON.stringify(body)
    },
    params.fetchFn
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const cleanErr = sanitizeKeyFromMessage(errText.slice(0, 260), [params.apiKey]);
    const err: any = new Error(`OpenAI HTTP ${res.status}: ${cleanErr}`);
    err.status = res.status;
    throw err;
  }

  const data: any = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  const text =
    typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content.map((p: any) => p?.text || '').join('')
        : '';
  return { text, modelUsed: model };
}

function buildOpenAICompatibleEndpoint(baseUrl: string): string {
  const clean = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return 'https://api.deepseek.com/v1/chat/completions';
  if (clean.endsWith('/chat/completions')) return clean;
  return `${clean}/chat/completions`;
}

function buildAnthropicEndpoint(baseUrl: string): string {
  const clean = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return 'https://api.anthropic.com/v1/messages';
  if (clean.endsWith('/messages')) return clean;
  if (clean.endsWith('/v1')) return `${clean}/messages`;
  return `${clean}/v1/messages`;
}

async function callCustomProviderDirect(params: {
  apiKey: string;
  customConfig: CustomProviderConfig;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }>;
  jsonMode?: boolean;
  maxTokens?: number;
  fetchFn?: typeof fetch;
}): Promise<{ text: string; modelUsed: string }> {
  const cfg = params.customConfig;
  const model = cfg.modelName?.trim() || DEFAULT_CUSTOM_PROVIDER_CONFIG.modelName;

  if (cfg.protocol === 'anthropic') {
    const endpoint = buildAnthropicEndpoint(cfg.baseUrl);
    const systemMsg = params.messages
      .filter((m) => m.role === 'system')
      .map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content)))
      .join('\n')
      .trim();

    const chatMsgs = params.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content)
      }));

    const payload: any = {
      model,
      max_tokens: params.maxTokens || 2048,
      messages: chatMsgs.length > 0 ? chatMsgs : [{ role: 'user', content: 'Ping' }]
    };
    if (systemMsg) {
      payload.system = systemMsg;
    }

    const res = await smartClientFetch(
      endpoint,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': params.apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify(payload)
      },
      params.fetchFn
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const cleanErr = sanitizeKeyFromMessage(errText.slice(0, 260), [params.apiKey]);
      const err: any = new Error(`${cfg.label || 'Anthropic'} HTTP ${res.status}: ${cleanErr}`);
      err.status = res.status;
      throw err;
    }

    const data: any = await res.json();
    const blocks = data?.content;
    const text = Array.isArray(blocks)
      ? blocks.map((b: any) => b?.text || '').join('')
      : String(data?.completion || '');
    return { text, modelUsed: model };
  }

  // OpenAI-compatible protocol (DeepSeek, Groq, OpenRouter, Together, Ollama, etc.)
  const endpoint = buildOpenAICompatibleEndpoint(cfg.baseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (params.apiKey.trim()) {
    headers.Authorization = `Bearer ${params.apiKey.trim()}`;
  }

  const sendCompat = async (withJsonFormat: boolean) => {
    const body: any = {
      model,
      messages: params.messages
    };
    if (withJsonFormat) {
      body.response_format = { type: 'json_object' };
    }
    if (params.maxTokens) {
      body.max_tokens = params.maxTokens;
    }
    return smartClientFetch(
      endpoint,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      },
      params.fetchFn
    );
  };

  let res = await sendCompat(Boolean(params.jsonMode));
  if (!res.ok && params.jsonMode && res.status === 400) {
    // Some OpenAI-compatible endpoints reject response_format: json_object
    res = await sendCompat(false);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const cleanErr = sanitizeKeyFromMessage(errText.slice(0, 260), [params.apiKey]);
    const err: any = new Error(`${cfg.label || 'Custom AI'} HTTP ${res.status}: ${cleanErr}`);
    err.status = res.status;
    throw err;
  }

  const data: any = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  const text =
    typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content.map((p: any) => p?.text || '').join('')
        : '';
  return { text, modelUsed: model };
}

export async function testKeyLiveDirect(params: {
  provider: DirectProviderType;
  apiKey: string;
  model?: string;
  customConfig?: CustomProviderConfig;
  fetchFn?: typeof fetch;
}): Promise<{
  valid: boolean;
  status: 'valid' | 'invalid' | 'quota_limited' | 'untested';
  model: string;
  message: string;
  isNetworkError?: boolean;
}> {
  const { provider, apiKey } = params;
  const resolvedCustomCfg = params.customConfig || loadCustomProviderConfig();
  const cleanCheck = cleanAndValidateApiKey(provider, apiKey, resolvedCustomCfg);
  const fallbackModel =
    provider === 'custom'
      ? resolvedCustomCfg.modelName || DEFAULT_CUSTOM_PROVIDER_CONFIG.modelName
      : provider === 'openai'
        ? resolveOpenAIModel(params.model)
        : getGeminiModelCandidates(params.model)[0];

  if (!cleanCheck.valid) {
    return {
      valid: false,
      status: 'invalid',
      model: fallbackModel,
      message: cleanCheck.error || 'صيغة المفتاح غير صالحة.'
    };
  }

  try {
    if (provider === 'custom') {
      const out = await callCustomProviderDirect({
        apiKey: cleanCheck.cleaned,
        customConfig: resolvedCustomCfg,
        messages: [{ role: 'user', content: 'Ping. Reply with OK.' }],
        maxTokens: 12,
        fetchFn: params.fetchFn
      });
      if (out.text.trim()) {
        return {
          valid: true,
          status: 'valid',
          model: out.modelUsed,
          message: `تم التحقق بنجاح: ${resolvedCustomCfg.label || 'المزود المخصص'} متصل ويعمل عبر (${out.modelUsed}).`
        };
      }
      return {
        valid: false,
        status: 'invalid',
        model: out.modelUsed,
        message: 'لم يرجع المزود المخصص استجابة صالحة.'
      };
    }

    if (provider === 'openai') {
      const out = await callOpenAIDirect({
        apiKey: cleanCheck.cleaned,
        requestedModel: params.model,
        messages: [{ role: 'user', content: 'Ping. Reply with OK.' }],
        maxTokens: 10,
        fetchFn: params.fetchFn
      });
      if (out.text.trim()) {
        return {
          valid: true,
          status: 'valid',
          model: out.modelUsed,
          message: `تم التحقق بنجاح: مفتاح OpenAI متصل ويعمل عبر (${out.modelUsed}).`
        };
      }
      return {
        valid: false,
        status: 'invalid',
        model: out.modelUsed,
        message: 'لم يرجع OpenAI استجابة صالحة.'
      };
    }

    const out = await callGeminiDirect({
      apiKey: cleanCheck.cleaned,
      requestedModel: params.model,
      contents: [{ role: 'user', parts: [{ text: 'Ping: reply with OK.' }] }],
      maxOutputTokens: 16,
      fetchFn: params.fetchFn
    });
    if (out.text.trim()) {
      return {
        valid: true,
        status: 'valid',
        model: out.modelUsed,
        message: `تم التحقق بنجاح: مفتاح Gemini متصل ويعمل مباشرة عبر (${out.modelUsed}).`
      };
    }
    return {
      valid: false,
      status: 'invalid',
      model: out.modelUsed,
      message: 'لم يرجع Gemini استجابة صالحة.'
    };
  } catch (err: any) {
    const status = Number(err?.status || 0);
    const cleanMsg = sanitizeKeyFromMessage(String(err?.message || ''), [cleanCheck.cleaned]);

    if (isQuotaHttpOrMsg(status, cleanMsg)) {
      return {
        valid: false,
        status: 'quota_limited',
        model: fallbackModel,
        message: 'المفتاح معترف به لكنه وصل مؤقتاً إلى حد الحصة أو الطلبات (429 Quota).'
      };
    }
    if (isAuthHttpOrMsg(status, cleanMsg)) {
      return {
        valid: false,
        status: 'invalid',
        model: fallbackModel,
        message: 'المفتاح غير صالح أو مرفوض من المزود (401/403). تأكد من نسخه كاملاً وتفعيل الصلاحيات.'
      };
    }
    if (isNetworkTransportError(err, status, cleanMsg)) {
      return {
        valid: false,
        status: 'untested',
        model: fallbackModel,
        isNetworkError: true,
        message:
          'تعذر الوصول للخادم حالياً (تحقق من الإنترنت أو الـ VPN). تم حفظ المفتاح محلياً وسيعمل بمجرد توفر اتصال سليم.'
      };
    }
    return {
      valid: false,
      status: 'untested',
      model: fallbackModel,
      message: `تعذر إتمام اختبار الاتصال: ${cleanMsg.slice(0, 150) || 'تحقق من اتصال الإنترنت'}`
    };
  }
}

function buildProcessPrompt(body: Record<string, any>): { prompt: string; safeTokens: string[] } {
  const action = String(body.action || 'translate');
  const safeText = String(body.text || '').slice(0, 32000);
  const options = body.options || {};
  const safeTokens: string[] = Array.isArray(body.tokens)
    ? body.tokens.filter((t: any) => typeof t === 'string').slice(0, 120)
    : [];

  const detailMode =
    options?.explanationDepth === 'academic_detailed'
      ? 'شرح أكاديمي تفصيلي موسع مع تفكيك الجذور اللاتينية والربط السريري'
      : 'شرح سريري موجز ومركز لطلاب الطب';
  const specialtyFocus =
    options?.specialtyFocus && options.specialtyFocus !== 'general'
      ? `التركيز التخصصي المطلوب: ${options.specialtyFocus}.`
      : '';

  if (action === 'word_by_word') {
    return {
      safeTokens,
      prompt: `أنت أستاذ ومعجمي طبي وأكاديمي موسوعي يجمع بين معجم حتّي الطبي وقاموس أكسفورد الإنجليزي-العربي. ${specialtyFocus}
المهمة: حلل الجملة/الفقرة التالية كلمة بكلمة بالترتيب الدقيق لأسلوب الترجمة التعليمية بين السطور، مع شرح سريري وأكاديمي (${detailMode}):
النص: """${safeText}"""
أخرج JSON فقط بالهيكل التالي:
{
  "fullTranslation": "الترجمة العربية الكاملة السليمة للجملة",
  "words": [
    {
      "english": "الكلمة بالإنجليزية تماماً دون تغيير",
      "arabic": "معنى عربي مباشر وموجز",
      "partOfSpeech": "نوع الكلمة",
      "isMedicalTerm": true,
      "note": "تفكيك الجذر اللاتيني أو ملاحظة سياقية"
    }
  ],
  "explanation": "شرح علمي منظم",
  "keyTerms": [
    { "term": "المصطلح", "arabic": "المعنى", "field": "التخصص" }
  ]
}`
    };
  }

  if (action === 'explain_lecture') {
    return {
      safeTokens,
      prompt: `أنت أستاذ طب ومحاضر جامعي في العلوم الصحية. ${specialtyFocus}
المهمة: شرح وتفكيك المحاضرة / الملزمة التالية للطلاب باللغة العربية بأسلوب تعليمي متقن (${detailMode}):
النص: """${safeText}"""
المطلوب إخراج JSON فقط يحتوي على:
{
  "title": "عنوان المحاضرة أو الموضوع",
  "sections": [
    {
      "heading": "العنوان الرئيسي أو الفرعي",
      "originalSnippet": "مقتطف من النص الأصلي",
      "translation": "ترجمة المقتطف بالعربية",
      "explanation": "شرح علمي مفصل ومبسّط باللغة العربية يربط الفسيولوجيا بالسريريات",
      "examples": ["أمثلة سريرية أو توضيحية"],
      "keyTerms": ["المصطلحات الأساسية مع جذرها اللاتيني"]
    }
  ],
  "conceptRelations": "توضيح العلاقات والترابط بين مفاهيم المحاضرة",
  "reviewQuestions": [
    {
      "question": "سؤال تدريبي للمراجعة",
      "options": ["خيار أ", "خيار ب", "خيار ج", "خيار د"],
      "correctAnswer": "الخيار الصحيح",
      "explanation": "شرح سبب الإجابة الصحيحة"
    }
  ]
}`
    };
  }

  if (action === 'summarize') {
    const summaryType = options?.summaryType || 'medium';
    return {
      safeTokens,
      prompt: `أنت أستاذ ومراجع طبي خبير. ${specialtyFocus}
المهمة: تلخيص الملزمة أو المحتوى الطبي التالي للطلاب بحسب نوع التلخيص المطلوب: "${summaryType}".
النص: """${safeText}"""
المطلوب إخراج JSON فقط يحتوي على:
{
  "summaryType": "${summaryType}",
  "executiveSummary": "خلاصة مكثفة للمحتوى",
  "bulletPoints": [
    {
      "point": "نقطة مهمة ملخصة",
      "sourceParagraph": "الفقرة الأصلية المقابلة من النص"
    }
  ],
  "keyDefinitions": [
    { "term": "المصطلح", "definition": "التعريف الدقيق المستخرج من المحتوى" }
  ],
  "comparisons": [
    { "conceptA": "المفهوم الأول", "conceptB": "المفهوم الثاني", "comparison": "أوجه الشبه والاختلاف" }
  ],
  "examQuestions": [
    "سؤال امتحاني متوقع 1",
    "سؤال امتحاني متوقع 2"
  ]
}`
    };
  }

  if (action === 'translate_ocr_tokens') {
    return {
      safeTokens,
      prompt: `أنت معجمي ومترجم موسوعي يجمع بين معجم حتّي الطبي وقاموس أكسفورد الإنجليزي-العربي، متخصص في أسلوب الترجمة بين السطور كلمة بكلمة أسفل الكلمات الإنجليزية واللاتينية والرموز (Interlinear Mode).
القواعد الصارمة:
1. ممنوع اختراع أو إضافة أو تعديل أي كلمة لم ترد في القائمة؛ أعد قيمة "source" مطابقة حرفياً بنسبة 100%.
2. ترجم كل كلمة أو رمز في القائمة دون استثناء.
3. اجعل "translation" معنى عربياً واحداً مباشراً وموجزاً قدر الإمكان بدون أقواس وبدون تكرار النص الإنجليزي.
قائمة الكلمات: ${JSON.stringify(safeTokens)}
أخرج JSON فقط بهذه البنية:
{
  "translations": [
    {
      "source": "نفس الكلمة تماماً من القائمة",
      "translation": "معنى عربي موجز ومباشر",
      "domain": "التخصص",
      "explanation": "ملاحظة موجزة"
    }
  ]
}`
    };
  }

  if (action === 'vision_ocr_translate') {
    return {
      safeTokens,
      prompt: `You are an expert clinical OCR and medical translation specialist.
Inspect this medical image carefully. Detect ONLY English medical words, labels, or clinical text physically present in this image.
If no legible text is present, return {"rawText": "", "items": []}.
Output ONLY valid JSON:
{
  "rawText": "full transcribed text from the image",
  "items": [
    {
      "english": "word or phrase",
      "arabic": "الترجمة الطبية الدقيقة",
      "box": { "x": 15.0, "y": 25.0, "width": 20.0, "height": 4.5 },
      "domain": "التخصص الطبي",
      "confidence": 95,
      "explanation": "شرح طبي موجز"
    }
  ]
}`
    };
  }

  const targetLang = options?.targetLang === 'en' ? 'الإنجليزية' : 'العربية';
  const sourceLang = options?.sourceLang === 'ar' ? 'العربية' : 'الإنجليزية';
  const style = options?.style || 'medical';
  return {
    safeTokens,
    prompt: `أنت مترجم علمي وطبي وأكاديمي خبير يجمع بين دقة معجم حتّي الطبي وشمولية قاموس أكسفورد الإنجليزي. ${specialtyFocus}
المهمة: ترجم النص التالي بدقة فائقة من ${sourceLang} إلى ${targetLang}.
نوع الترجمة: ${style === 'medical' ? 'ترجمة طبية وعلمية رصينة' : style === 'academic' ? 'ترجمة أكاديمية وتقنية دقيقة' : 'ترجمة شاملة واضحة'}.
أسلوب التوضيح: ${detailMode}.
النص المطلوب ترجمته: """${safeText}"""
قم بالرد بصيغة JSON فقط تحتوي على:
{
  "translation": "الترجمة الكاملة السليمة",
  "extractedTerms": [
    { "term": "المصطلح بالإنجليزية", "arabic": "المقابل بالعربي", "definition": "شرح علمي موجز مع الجذر اللاتيني", "domain": "التخصص" }
  ],
  "clarifications": "توضيحات علمية وملاحظات لغوية للمصطلحات"
}`
  };
}

export async function executeDirectProcess(params: {
  body: Record<string, any>;
  slots: Record<DirectSlotId, LocalVaultKeySlot | null>;
  routing: DirectRoutingConfig;
  requestedModel?: string;
  customConfig?: CustomProviderConfig;
  fetchFn?: typeof fetch;
}): Promise<any> {
  const customCfg = params.customConfig || loadCustomProviderConfig();
  const candidates = buildLocalCandidateChain(params.slots, params.routing, params.requestedModel, customCfg);
  if (candidates.length === 0) {
    return {
      success: false,
      needsServerKey: true,
      fallbackAvailable: true,
      provider: 'none',
      error:
        'لا يوجد مفتاح API مضاف بعد. أضف مفتاح Gemini أو OpenAI أو مزود ذكاء اصطناعي مخصص من الإعدادات لتشغيل الذكاء الاصطناعي عبر الإنترنت.'
    };
  }

  const action = String(params.body?.action || 'translate');
  const { prompt, safeTokens } = buildProcessPrompt(params.body || {});
  const slotUpdates: DirectSlotUpdate[] = [];
  let lastError = '';
  let sawQuota = false;

  for (const cand of candidates) {
    try {
      let rawOutput = '';
      let modelUsed = cand.model;

      if (cand.provider === 'custom') {
        const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }> =
          action === 'vision_ocr_translate' &&
          typeof params.body?.image === 'string' &&
          customCfg.protocol === 'openai_compatible'
            ? [
                {
                  role: 'user',
                  content: [
                    { type: 'image_url', image_url: { url: params.body.image } },
                    { type: 'text', text: prompt }
                  ]
                }
              ]
            : [
                { role: 'system', content: 'You respond ONLY in valid JSON adhering strictly to the schema.' },
                { role: 'user', content: prompt }
              ];

        const res = await callCustomProviderDirect({
          apiKey: cand.apiKey,
          customConfig: customCfg,
          messages,
          jsonMode: true,
          fetchFn: params.fetchFn
        });
        rawOutput = res.text;
        modelUsed = res.modelUsed;
      } else if (cand.provider === 'openai') {
        const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }> =
          action === 'vision_ocr_translate' && typeof params.body?.image === 'string'
            ? [
                {
                  role: 'user',
                  content: [
                    { type: 'image_url', image_url: { url: params.body.image } },
                    { type: 'text', text: prompt }
                  ]
                }
              ]
            : [
                { role: 'system', content: 'You respond ONLY in valid JSON adhering strictly to the schema.' },
                { role: 'user', content: prompt }
              ];

        const res = await callOpenAIDirect({
          apiKey: cand.apiKey,
          requestedModel: cand.model,
          messages,
          jsonMode: true,
          fetchFn: params.fetchFn
        });
        rawOutput = res.text;
        modelUsed = res.modelUsed;
      } else {
        let contents: any[];
        if (action === 'vision_ocr_translate' && typeof params.body?.image === 'string') {
          const imageStr = params.body.image;
          const base64Data = imageStr.replace(/^data:image\/\w+;base64,/, '');
          const mimeType = imageStr.match(/^data:(image\/\w+);base64,/)?.[1] || 'image/jpeg';
          contents = [
            {
              role: 'user',
              parts: [{ inlineData: { data: base64Data, mimeType } }, { text: prompt }]
            }
          ];
        } else {
          contents = [{ role: 'user', parts: [{ text: prompt }] }];
        }

        const res = await callGeminiDirect({
          apiKey: cand.apiKey,
          requestedModel: cand.model,
          contents,
          jsonMode: true,
          fetchFn: params.fetchFn
        });
        rawOutput = res.text;
        modelUsed = res.modelUsed;
      }

      const parsedData = parseJsonSafely(rawOutput);
      if (action === 'translate_ocr_tokens' && Array.isArray(parsedData?.translations)) {
        const validLower = new Set(safeTokens.map((t) => t.toLowerCase()));
        parsedData.translations = parsedData.translations.filter((item: any) => {
          const src = String(item?.source || '').toLowerCase().trim();
          return validLower.has(src);
        });
      }

      slotUpdates.push({
        slotId: cand.slotId,
        status: 'valid',
        message: `متصل ويعمل مباشرة عبر ${modelUsed}`
      });

      const approxTokens = Math.max(10, Math.round((prompt.length + rawOutput.length) / 4));
      return {
        success: true,
        data: parsedData,
        source: modelUsed,
        provider: cand.provider,
        model: modelUsed,
        keySlotUsed: cand.slotId,
        slotUpdates,
        usageEstimate: {
          totalTokensEstimate: approxTokens,
          approxCostUsd: Number((approxTokens * 0.0000004).toFixed(6))
        }
      };
    } catch (err: any) {
      const status = Number(err?.status || 0);
      const cleanMsg = sanitizeKeyFromMessage(String(err?.message || ''), [cand.apiKey]);
      lastError = cleanMsg;
      if (isQuotaHttpOrMsg(status, cleanMsg)) {
        sawQuota = true;
        slotUpdates.push({
          slotId: cand.slotId,
          status: 'quota_limited',
          message: 'تجاوز حصة الطلبات مؤقتاً (429)'
        });
        continue;
      }
      if (isAuthHttpOrMsg(status, cleanMsg)) {
        slotUpdates.push({
          slotId: cand.slotId,
          status: 'invalid',
          message: 'مفتاح مرفوض أو غير صالح (401/403)'
        });
        continue;
      }
    }
  }

  return {
    success: false,
    isQuotaExceeded: sawQuota,
    retryAfterSeconds: sawQuota ? 60 : undefined,
    fallbackAvailable: true,
    slotUpdates,
    error: lastError || 'تعذر الاتصال بخدمة الذكاء الاصطناعي، تحقق من الإنترنت وصلاحية المفتاح.'
  };
}

export async function executeDirectChat(params: {
  body: Record<string, any>;
  slots: Record<DirectSlotId, LocalVaultKeySlot | null>;
  routing: DirectRoutingConfig;
  requestedModel?: string;
  customConfig?: CustomProviderConfig;
  fetchFn?: typeof fetch;
}): Promise<any> {
  const customCfg = params.customConfig || loadCustomProviderConfig();
  const candidates = buildLocalCandidateChain(params.slots, params.routing, params.requestedModel, customCfg);
  if (candidates.length === 0) {
    return {
      success: false,
      needsServerKey: true,
      error: 'لا يوجد مفتاح API مضاف بعد. أضف مفتاح Gemini أو OpenAI أو مزوداً مخصصاً من الإعدادات لتشغيل المحادثة الذكية.'
    };
  }

  const body = params.body || {};
  const safeMessages: Array<{ role: 'user' | 'assistant'; text: string }> = Array.isArray(body.messages)
    ? body.messages
        .filter((m: any) => m && typeof m.text === 'string')
        .slice(-14)
        .map((m: any) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          text: String(m.text).slice(0, 12000)
        }))
    : [];

  const safeAttachments: Array<{
    name: string;
    mimeType: string;
    dataBase64?: string;
    extractedText?: string;
  }> = Array.isArray(body.attachments)
    ? body.attachments.filter((a: any) => a && typeof a.name === 'string').slice(0, 4)
    : [];

  const contextNote = [
    body.currentScreen ? `الشاشة المفتوحة حالياً: ${String(body.currentScreen).slice(0, 80)}` : '',
    body.translationPrefs?.explanationDepth
      ? `تفضيل الشرح: ${body.translationPrefs.explanationDepth === 'academic_detailed' ? 'تفصيلي أكاديمي مع الجذور اللاتينية' : 'موجز سريري'}`
      : '',
    body.translationPrefs?.specialtyFocus && body.translationPrefs.specialtyFocus !== 'general'
      ? `التخصص الطبي: ${body.translationPrefs.specialtyFocus}`
      : ''
  ]
    .filter(Boolean)
    .join('\n');

  const systemInstruction = contextNote
    ? `${STRICT_APP_CHAT_SYSTEM_INSTRUCTION}\n\n[سياق الجلسة الحالي]\n${contextNote}`
    : STRICT_APP_CHAT_SYSTEM_INSTRUCTION;

  const slotUpdates: DirectSlotUpdate[] = [];
  let lastError = '';
  let sawQuota = false;

  for (const cand of candidates) {
    try {
      let replyText = '';
      let modelUsed = cand.model;

      if (cand.provider === 'custom') {
        const compatMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }> = [
          { role: 'system', content: systemInstruction }
        ];
        safeMessages.forEach((msg, idx) => {
          const isLastUser = idx === safeMessages.length - 1 && msg.role === 'user';
          if (isLastUser && safeAttachments.length > 0) {
            let docTexts = '';
            const parts: any[] = [];
            for (const att of safeAttachments) {
              if (att.mimeType.startsWith('image/') && att.dataBase64 && customCfg.protocol === 'openai_compatible') {
                const url = att.dataBase64.startsWith('data:')
                  ? att.dataBase64
                  : `data:${att.mimeType};base64,${att.dataBase64}`;
                parts.push({ type: 'image_url', image_url: { url } });
              } else if (att.extractedText) {
                docTexts += `\n\n--- محتوى الملف (${att.name}) ---\n${att.extractedText}\n--- نهاية الملف ---`;
              }
            }
            if (parts.length > 0) {
              parts.push({ type: 'text', text: `${msg.text}${docTexts}`.trim() });
              compatMessages.push({ role: 'user', content: parts });
            } else {
              compatMessages.push({ role: 'user', content: `${msg.text}${docTexts}`.trim() });
            }
          } else {
            compatMessages.push({ role: msg.role, content: msg.text });
          }
        });
        const res = await callCustomProviderDirect({
          apiKey: cand.apiKey,
          customConfig: customCfg,
          messages: compatMessages,
          fetchFn: params.fetchFn
        });
        replyText = res.text;
        modelUsed = res.modelUsed;
      } else if (cand.provider === 'openai') {
        const openAiMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }> = [
          { role: 'system', content: systemInstruction }
        ];
        safeMessages.forEach((msg, idx) => {
          const isLastUser = idx === safeMessages.length - 1 && msg.role === 'user';
          if (isLastUser && safeAttachments.length > 0) {
            const parts: any[] = [];
            let docTexts = '';
            for (const att of safeAttachments) {
              if (att.mimeType.startsWith('image/') && att.dataBase64) {
                const url = att.dataBase64.startsWith('data:')
                  ? att.dataBase64
                  : `data:${att.mimeType};base64,${att.dataBase64}`;
                parts.push({ type: 'image_url', image_url: { url } });
              } else if (att.extractedText) {
                docTexts += `\n\n--- محتوى الملف (${att.name}) ---\n${att.extractedText}\n--- نهاية الملف ---`;
              }
            }
            parts.push({ type: 'text', text: `${msg.text}${docTexts}`.trim() });
            openAiMessages.push({ role: 'user', content: parts });
          } else {
            openAiMessages.push({ role: msg.role, content: msg.text });
          }
        });
        const res = await callOpenAIDirect({
          apiKey: cand.apiKey,
          requestedModel: cand.model,
          messages: openAiMessages,
          fetchFn: params.fetchFn
        });
        replyText = res.text;
        modelUsed = res.modelUsed;
      } else {
        const contents = safeMessages.map((msg, idx) => {
          const isLastUser = idx === safeMessages.length - 1 && msg.role === 'user';
          const parts: any[] = [];
          let combinedText = msg.text;
          if (isLastUser && safeAttachments.length > 0) {
            for (const att of safeAttachments) {
              if ((att.mimeType.startsWith('image/') || att.mimeType === 'application/pdf') && att.dataBase64) {
                const pureB64 = att.dataBase64.replace(/^data:[^;]+;base64,/, '');
                parts.push({ inlineData: { mimeType: att.mimeType, data: pureB64 } });
              }
              if (att.extractedText) {
                combinedText += `\n\n--- محتوى المستند (${att.name}) ---\n${att.extractedText}\n--- نهاية المستند ---`;
              }
            }
          }
          parts.push({ text: combinedText || 'حلّل وترجم المرفق طبياً.' });
          return {
            role: msg.role === 'assistant' ? 'model' : 'user',
            parts
          };
        });
        const res = await callGeminiDirect({
          apiKey: cand.apiKey,
          requestedModel: cand.model,
          contents,
          systemInstruction,
          fetchFn: params.fetchFn
        });
        replyText = res.text;
        modelUsed = res.modelUsed;
      }

      slotUpdates.push({
        slotId: cand.slotId,
        status: 'valid',
        message: `متصل ويعمل مباشرة عبر ${modelUsed}`
      });

      const approxTokens = Math.max(10, Math.round((replyText.length + 400) / 4));
      return {
        success: true,
        reply: replyText.trim(),
        provider: cand.provider,
        model: modelUsed,
        keySlotUsed: cand.slotId,
        slotUpdates,
        usageEstimate: {
          totalTokensEstimate: approxTokens,
          approxCostUsd: Number((approxTokens * 0.0000004).toFixed(6))
        }
      };
    } catch (err: any) {
      const status = Number(err?.status || 0);
      const cleanMsg = sanitizeKeyFromMessage(String(err?.message || ''), [cand.apiKey]);
      lastError = cleanMsg;
      if (isQuotaHttpOrMsg(status, cleanMsg)) {
        sawQuota = true;
        slotUpdates.push({
          slotId: cand.slotId,
          status: 'quota_limited',
          message: 'تجاوز حصة الطلبات مؤقتاً (429)'
        });
        continue;
      }
      if (isAuthHttpOrMsg(status, cleanMsg)) {
        slotUpdates.push({
          slotId: cand.slotId,
          status: 'invalid',
          message: 'مفتاح مرفوض أو غير صالح (401/403)'
        });
        continue;
      }
    }
  }

  return {
    success: false,
    isQuotaExceeded: sawQuota,
    retryAfterSeconds: sawQuota ? 60 : undefined,
    slotUpdates,
    error: lastError || 'تعذر الاتصال بخدمة المحادثة السحابية، تحقق من الإنترنت وصلاحية المفتاح.'
  };
}
