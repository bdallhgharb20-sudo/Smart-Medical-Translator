import { GoogleGenAI } from '@google/genai';
import {
  AIProviderType,
  ClientEncryptedSlotInput,
  decryptApiKey,
  getExpectedProviderForSlot,
  isValidSlotId,
  KeySlotId,
  ProviderRoutingConfig,
  sanitizeSecretFromText,
  ServerSlotUpdate
} from './aiVault';

export const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite'
]);
export const ALLOWED_OPENAI_MODELS = new Set(['gpt-4o', 'gpt-4o-mini', 'gpt-4.1']);

const AI_REQUEST_HEADERS = { 'User-Agent': 'aistudio-build' };

export function resolveModelForProvider(
  provider: AIProviderType,
  requestedModel?: unknown
): string {
  const m = typeof requestedModel === 'string' ? requestedModel.trim() : '';
  if (provider === 'openai') {
    return ALLOWED_OPENAI_MODELS.has(m) ? m : 'gpt-4o-mini';
  }
  if (m === 'gemini-3.5-flash-lite' || m === 'gemini-3.1-flash-lite') {
    return m;
  }
  return 'gemini-4-hydrogen';
}

export function getServerDefaultOpenAIKey(): string {
  const openAiEnvVar = ['OPENAI', 'API', 'KEY'].join('_');
  return (process.env[openAiEnvVar] || '').trim();
}

export function getServerDefaultGeminiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim();
}

export function isQuotaStatusOrMessage(err: any): boolean {
  const status = Number(err?.status || err?.statusCode || 0);
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('insufficient_quota') ||
    msg.includes('rate limit') ||
    msg.includes('quota')
  );
}

export function isAuthStatusOrMessage(err: any): boolean {
  const status = Number(err?.status || err?.statusCode || 0);
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 401 ||
    status === 403 ||
    msg.includes('api_key_invalid') ||
    msg.includes('invalid_api_key') ||
    msg.includes('incorrect api key') ||
    msg.includes('permission denied') ||
    msg.includes('unauthorized')
  );
}

export function isNonRetryableBadRequest(err: any): boolean {
  const status = Number(err?.status || err?.statusCode || 0);
  if (status !== 400) return false;
  // 400 with API_KEY_INVALID is actually an auth failure in Google APIs, so allow key switch there
  const msg = String(err?.message || '').toLowerCase();
  if (msg.includes('api_key_invalid') || msg.includes('api key not valid')) {
    return false;
  }
  return true;
}

export async function callOpenAIWithKey(params: {
  apiKey: string;
  model: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }>;
  jsonMode?: boolean;
  maxTokens?: number;
}): Promise<string> {
  const body: any = {
    model: params.model,
    messages: params.messages
  };
  if (params.jsonMode) {
    body.response_format = { type: 'json_object' };
  }
  if (params.maxTokens) {
    body.max_tokens = params.maxTokens;
  }

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const err: any = new Error(
      sanitizeSecretFromText(`OpenAI HTTP ${response.status}: ${errText.slice(0, 260)}`, [params.apiKey])
    );
    err.status = response.status;
    throw err;
  }

  const json: any = await response.json();
  const content = json?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map((p: any) => p?.text || '').join('');
  }
  return '';
}

export function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: AI_REQUEST_HEADERS }
  });
}

export async function testProviderKeyLive(params: {
  provider: AIProviderType;
  apiKey: string;
  model?: string;
}): Promise<{
  valid: boolean;
  status: 'valid' | 'invalid' | 'quota_limited';
  model: string;
  message: string;
}> {
  const { provider, apiKey } = params;
  const targetModel = resolveModelForProvider(provider, params.model);

  try {
    if (provider === 'openai') {
      const reply = await callOpenAIWithKey({
        apiKey,
        model: targetModel,
        messages: [{ role: 'user', content: 'Ping. Reply with OK.' }],
        maxTokens: 12
      });
      if (reply.trim()) {
        return {
          valid: true,
          status: 'valid',
          model: targetModel,
          message: `تم التحقق بنجاح: مفتاح OpenAI متصل ويعمل عبر (${targetModel}).`
        };
      }
      return {
        valid: false,
        status: 'invalid',
        model: targetModel,
        message: 'لم يرجع OpenAI استجابة صالحة.'
      };
    }

    const client = createGeminiClient(apiKey);
    const res = await client.models.generateContent({
      model: targetModel,
      contents: 'Ping: reply with OK.'
    });
    if ((res.text || '').trim()) {
      return {
        valid: true,
        status: 'valid',
        model: targetModel,
        message: `تم التحقق بنجاح: مفتاح Gemini متصل ويعمل عبر (${targetModel}).`
      };
    }
    return {
      valid: false,
      status: 'invalid',
      model: targetModel,
      message: 'لم يرجع Gemini استجابة صالحة.'
    };
  } catch (err: any) {
    const cleanMsg = sanitizeSecretFromText(String(err?.message || ''), [apiKey]);
    if (isQuotaStatusOrMessage(err)) {
      return {
        valid: false,
        status: 'quota_limited',
        model: targetModel,
        message: 'المفتاح معترف به لكنه وصل مؤقتاً إلى حد الحصة أو الطلبات (429 Quota).'
      };
    }
    if (isAuthStatusOrMessage(err) || cleanMsg.toLowerCase().includes('api_key_invalid')) {
      return {
        valid: false,
        status: 'invalid',
        model: targetModel,
        message: 'المفتاح غير صالح أو مرفوض من المزود (401/403). تأكد من نسخه كاملاً وتفعيل الصلاحيات.'
      };
    }
    return {
      valid: false,
      status: 'invalid',
      model: targetModel,
      message: `تعذر إتمام اختبار الاتصال: ${cleanMsg.slice(0, 140) || 'خطأ في الشبكة'}`
    };
  }
}

export interface ExecutionCandidate {
  provider: AIProviderType;
  sourceType: 'user_slot' | 'server_default';
  slotId?: KeySlotId;
  apiKey: string;
}

export function buildExecutionCandidates(params: {
  uid: string | null;
  userKeySlots?: ClientEncryptedSlotInput[];
  routingConfig?: Partial<ProviderRoutingConfig>;
  requestedModel?: unknown;
}): {
  candidates: ExecutionCandidate[];
  slotUpdates: ServerSlotUpdate[];
  crossUserViolation: boolean;
} {
  const { uid, userKeySlots = [], routingConfig, requestedModel } = params;
  const slotUpdates: ServerSlotUpdate[] = [];
  let crossUserViolation = false;

  // Determine requested/preferred primary provider
  const reqModelStr = typeof requestedModel === 'string' ? requestedModel.trim() : '';
  const modelImpliesOpenAI = ALLOWED_OPENAI_MODELS.has(reqModelStr);
  const modelImpliesGemini = ALLOWED_GEMINI_MODELS.has(reqModelStr);

  const primaryChoice = routingConfig?.primaryProvider || (modelImpliesOpenAI ? 'openai' : 'gemini');
  let primaryProvider: AIProviderType;
  if (primaryChoice === 'manual') {
    primaryProvider =
      routingConfig?.manualProvider || (modelImpliesOpenAI ? 'openai' : 'gemini');
  } else if (modelImpliesOpenAI && primaryChoice !== 'gemini') {
    primaryProvider = 'openai';
  } else if (modelImpliesGemini && primaryChoice !== 'openai') {
    primaryProvider = 'gemini';
  } else {
    primaryProvider = primaryChoice === 'openai' ? 'openai' : 'gemini';
  }

  const secondaryProvider: AIProviderType = primaryProvider === 'gemini' ? 'openai' : 'gemini';
  const keyFallbackEnabled = routingConfig?.keyFallbackEnabled !== false;
  const autoFallbackEnabled = routingConfig?.autoFallbackEnabled !== false;

  const extractProviderUserKeys = (provider: AIProviderType): ExecutionCandidate[] => {
    if (!uid || !Array.isArray(userKeySlots)) return [];
    const slotOrder: KeySlotId[] =
      provider === 'gemini'
        ? routingConfig?.geminiKeyPriority === 'key_2_first'
          ? ['gemini_2', 'gemini_1']
          : ['gemini_1', 'gemini_2']
        : routingConfig?.openaiKeyPriority === 'key_2_first'
          ? ['openai_2', 'openai_1']
          : ['openai_1', 'openai_2'];

    const ordered: ExecutionCandidate[] = [];
    for (const slotId of slotOrder) {
      const slot = userKeySlots.find((s) => s && s.slotId === slotId);
      if (!slot || !slot.encryptedPayload) continue;
      if (!isValidSlotId(slot.slotId) || getExpectedProviderForSlot(slot.slotId) !== provider) continue;

      const dec = decryptApiKey(slot.encryptedPayload, uid, slot.slotId);
      if (!dec.ok) {
        if (dec.code === 'DECRYPT_MISMATCH') {
          crossUserViolation = true;
          slotUpdates.push({
            slotId: slot.slotId,
            status: 'needs_resave',
            message: 'تعذر فك تشفير المفتاح (مربوط بحساب آخر أو تغيّر مفتاح الخادم). أعد حفظ المفتاح.'
          });
        }
        continue;
      }

      ordered.push({
        provider,
        sourceType: 'user_slot',
        slotId: slot.slotId,
        apiKey: dec.apiKey
      });

      if (!keyFallbackEnabled) break;
    }
    return ordered;
  };

  const getServerFallbackCandidate = (provider: AIProviderType): ExecutionCandidate | null => {
    const key = provider === 'gemini' ? getServerDefaultGeminiKey() : getServerDefaultOpenAIKey();
    if (!key) return null;
    return {
      provider,
      sourceType: 'server_default',
      apiKey: key
    };
  };

  const candidates: ExecutionCandidate[] = [];

  // 1. Primary provider user keys
  const primaryUserKeys = extractProviderUserKeys(primaryProvider);
  candidates.push(...primaryUserKeys);

  // 2. Primary provider server default key (only if user has no personal keys for this provider, OR as key fallback)
  if (primaryUserKeys.length === 0 || keyFallbackEnabled) {
    const primaryDefault = getServerFallbackCandidate(primaryProvider);
    if (primaryDefault) candidates.push(primaryDefault);
  }

  // 3. Cross-provider auto-fallback (ONLY if enabled)
  if (autoFallbackEnabled) {
    const secondaryUserKeys = extractProviderUserKeys(secondaryProvider);
    candidates.push(...secondaryUserKeys);

    const secondaryDefault = getServerFallbackCandidate(secondaryProvider);
    if (secondaryDefault) candidates.push(secondaryDefault);
  }

  return { candidates, slotUpdates, crossUserViolation };
}

// Single-pass requestId deduplication cache (prevents duplicate billable retries on identical requestId)
const inFlightAndRecentResults = new Map<
  string,
  { timestamp: number; responsePayload: any }
>();
const DEDUP_TTL_MS = 120_000;

export function getRecentRequestResult(requestId?: string): any | null {
  if (!requestId || typeof requestId !== 'string') return null;
  const hit = inFlightAndRecentResults.get(requestId);
  if (!hit) return null;
  if (Date.now() - hit.timestamp > DEDUP_TTL_MS) {
    inFlightAndRecentResults.delete(requestId);
    return null;
  }
  return hit.responsePayload;
}

export function storeRecentRequestResult(requestId: string | undefined, payload: any) {
  if (!requestId || typeof requestId !== 'string') return;
  if (inFlightAndRecentResults.size > 500) {
    const oldest = inFlightAndRecentResults.keys().next().value;
    if (oldest) inFlightAndRecentResults.delete(oldest);
  }
  inFlightAndRecentResults.set(requestId, {
    timestamp: Date.now(),
    responsePayload: payload
  });
}

export function estimateUsageAndCost(params: {
  provider: AIProviderType;
  model: string;
  inputChars: number;
  outputChars: number;
}) {
  const inputTokensEstimate = Math.max(1, Math.ceil(params.inputChars / 4));
  const outputTokensEstimate = Math.max(1, Math.ceil(params.outputChars / 4));
  const totalTokensEstimate = inputTokensEstimate + outputTokensEstimate;

  // Approximate indicative cost rates (clearly labeled as non-billing estimates in UI)
  const perMillionUsd =
    params.provider === 'openai'
      ? params.model === 'gpt-4o' || params.model === 'gpt-4.1'
        ? 5.0
        : 0.35
      : 0.25;

  const approxCostUsd = Number(((totalTokensEstimate / 1_000_000) * perMillionUsd).toFixed(6));

  return {
    inputTokensEstimate,
    outputTokensEstimate,
    totalTokensEstimate,
    approxCostUsd
  };
}

export async function executeProviderChain<T>(params: {
  uid: string | null;
  userKeySlots?: ClientEncryptedSlotInput[];
  routingConfig?: Partial<ProviderRoutingConfig>;
  requestedModel?: unknown;
  requestId?: string;
  inputChars: number;
  runCandidate: (candidate: ExecutionCandidate, model: string) => Promise<{ result: T; outputChars: number }>;
}): Promise<{
  success: boolean;
  result?: T;
  provider?: AIProviderType;
  model?: string;
  keySlotUsed?: KeySlotId | 'server_default';
  fallbackTriggered: boolean;
  slotUpdates: ServerSlotUpdate[];
  usageEstimate?: ReturnType<typeof estimateUsageAndCost>;
  errorCode?: 'NO_KEYS' | 'BAD_REQUEST' | 'QUOTA_EXCEEDED' | 'AUTH_FAILED' | 'UPSTREAM_ERROR' | 'CROSS_USER_FORBIDDEN';
  errorMessage?: string;
}> {
  const { candidates, slotUpdates, crossUserViolation } = buildExecutionCandidates(params);

  // If caller submitted ONLY invalid/tampered foreign encrypted keys and no valid candidate
  if (crossUserViolation && candidates.length === 0) {
    return {
      success: false,
      fallbackTriggered: false,
      slotUpdates,
      errorCode: 'CROSS_USER_FORBIDDEN',
      errorMessage: 'مفاتيح API المرسلة لا تتطابق مع جلسة المستخدم الحالية.'
    };
  }

  if (candidates.length === 0) {
    return {
      success: false,
      fallbackTriggered: false,
      slotUpdates,
      errorCode: 'NO_KEYS',
      errorMessage: 'لم يتم تفعيل أي مفتاح API صالح لـ Gemini أو OpenAI. يعمل المحرك الطبي المحلي تلقائياً.'
    };
  }

  const allSecrets = candidates.map((c) => c.apiKey);
  let lastErrorCode: 'QUOTA_EXCEEDED' | 'AUTH_FAILED' | 'UPSTREAM_ERROR' = 'UPSTREAM_ERROR';
  let lastSanitizedError = 'تعذر إتمام الطلب عبر مزود الذكاء الاصطناعي.';

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    const resolvedModel = resolveModelForProvider(candidate.provider, params.requestedModel);

    try {
      const { result, outputChars } = await params.runCandidate(candidate, resolvedModel);
      if (candidate.slotId) {
        slotUpdates.push({
          slotId: candidate.slotId,
          status: 'valid',
          message: `متصل ونشط (${resolvedModel})`
        });
      }
      const usageEstimate = estimateUsageAndCost({
        provider: candidate.provider,
        model: resolvedModel,
        inputChars: params.inputChars,
        outputChars
      });

      return {
        success: true,
        result,
        provider: candidate.provider,
        model: resolvedModel,
        keySlotUsed: candidate.slotId || 'server_default',
        fallbackTriggered: i > 0,
        slotUpdates,
        usageEstimate
      };
    } catch (err: any) {
      const sanitizedMsg = sanitizeSecretFromText(String(err?.message || ''), allSecrets);

      // 400 validation/content error MUST NOT fail over to backup keys or other providers
      if (isNonRetryableBadRequest(err)) {
        return {
          success: false,
          provider: candidate.provider,
          model: resolvedModel,
          fallbackTriggered: false,
          slotUpdates,
          errorCode: 'BAD_REQUEST',
          errorMessage: 'الطلب غير صالح أو مرفوض من المزود بسبب تنسيق المحتوى.'
        };
      }

      if (isQuotaStatusOrMessage(err)) {
        lastErrorCode = 'QUOTA_EXCEEDED';
        lastSanitizedError = `تم تجاوز حد الطلبات مؤقتاً للمزود (${candidate.provider}).`;
        if (candidate.slotId) {
          slotUpdates.push({
            slotId: candidate.slotId,
            status: 'quota_limited',
            message: 'وصل المفتاح إلى حد الحصة (429).'
          });
        }
      } else if (isAuthStatusOrMessage(err)) {
        lastErrorCode = 'AUTH_FAILED';
        lastSanitizedError = `مفتاح ${candidate.provider === 'gemini' ? 'Gemini' : 'OpenAI'} غير صالح أو منتهي الصلاحية.`;
        if (candidate.slotId) {
          slotUpdates.push({
            slotId: candidate.slotId,
            status: 'invalid',
            message: 'مفتاح غير صالح أو مرفوض (401/403).'
          });
        }
      } else {
        lastErrorCode = 'UPSTREAM_ERROR';
        lastSanitizedError = sanitizedMsg.slice(0, 160) || 'تعذر الاتصال بخادم المزود.';
      }
    }
  }

  return {
    success: false,
    fallbackTriggered: candidates.length > 1,
    slotUpdates,
    errorCode: lastErrorCode,
    errorMessage: lastSanitizedError
  };
}
