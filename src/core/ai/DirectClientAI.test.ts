import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  cleanAndValidateApiKey,
  maskApiKey,
  sanitizeKeyFromMessage,
  getGeminiModelCandidates,
  buildLocalCandidateChain,
  parseJsonSafely,
  testKeyLiveDirect,
  executeDirectProcess,
  executeDirectChat,
  DirectRoutingConfig,
  DirectSlotId,
  LocalVaultKeySlot
} from './DirectClientAI';

const defaultRouting: DirectRoutingConfig = {
  primaryProvider: 'gemini',
  manualProvider: 'gemini',
  autoFallbackEnabled: true,
  keyFallbackEnabled: true,
  geminiKeyPriority: 'key_1_first',
  openaiKeyPriority: 'key_1_first'
};

test('cleanAndValidateApiKey trims quotes/zero-width/newlines/Bearer and detects cross-provider keys', () => {
  const validG = cleanAndValidateApiKey('gemini', '  "AIzaSyDemo\nValidKey\u200B1234567890"  ');
  assert.equal(validG.valid, true);
  assert.equal(validG.cleaned, 'AIzaSyDemoValidKey1234567890');

  const wrongSlot = cleanAndValidateApiKey('gemini', 'sk-proj-1234567890abcdefghij');
  assert.equal(wrongSlot.valid, false);
  assert.match(wrongSlot.error || '', /OpenAI/);

  const validO = cleanAndValidateApiKey('openai', 'Bearer sk-proj-1234567890\nabcdefghij');
  assert.equal(validO.valid, true);
  assert.equal(validO.cleaned, 'sk-proj-1234567890abcdefghij');

  const wrongOpenAISlot = cleanAndValidateApiKey('openai', 'AIzaSyDemoValidKey1234567890');
  assert.equal(wrongOpenAISlot.valid, false);
  assert.match(wrongOpenAISlot.error || '', /Gemini/);

  const validCustom = cleanAndValidateApiKey('custom', 'Bearer gsk_1234567890abcdefghij');
  assert.equal(validCustom.valid, true);
  assert.equal(validCustom.cleaned, 'gsk_1234567890abcdefghij');

  const localOllama = cleanAndValidateApiKey('custom', '', {
    label: 'Ollama',
    baseUrl: 'http://localhost:11434/v1',
    modelName: 'llama3.1',
    protocol: 'openai_compatible'
  });
  assert.equal(localOllama.valid, true);
  assert.equal(localOllama.cleaned, '');
});

test('maskApiKey and sanitizeKeyFromMessage hide raw secrets', () => {
  const masked = maskApiKey('AIzaSyDemoKeyValue12345678');
  assert.equal(masked.startsWith('AIzaSy'), true);
  assert.equal(masked.endsWith('5678'), true);
  assert.equal(masked.includes('DemoKey'), false);

  const sanitized = sanitizeKeyFromMessage('Failed with AIzaSySecretKey1234567890 and sk-1234567890abcdef and gsk_1234567890abcdef', [
    'AIzaSySecretKey1234567890'
  ]);
  assert.equal(sanitized.includes('SecretKey'), false);
  assert.equal(sanitized.includes('abcdef'), false);
});

test('getGeminiModelCandidates maps internal aliases to real public Gemini models', () => {
  assert.deepEqual(getGeminiModelCandidates('gemini-4-hydrogen'), [
    'gemini-2.5-flash',
    'gemini-2.0-flash',
    'gemini-1.5-flash'
  ]);
  assert.deepEqual(getGeminiModelCandidates('gemini-3.5-flash-lite'), [
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-2.0-flash'
  ]);
});

test('buildLocalCandidateChain respects priority order and autoFallbackEnabled', () => {
  const slots: Record<DirectSlotId, LocalVaultKeySlot | null> = {
    gemini_1: {
      slotId: 'gemini_1',
      provider: 'gemini',
      rawKey: 'AIzaSyKeyOne1111111111111',
      maskedKey: 'AIzaSy••••1111',
      status: 'valid',
      updatedAt: '2026-01-01'
    },
    gemini_2: {
      slotId: 'gemini_2',
      provider: 'gemini',
      rawKey: 'AIzaSyKeyTwo2222222222222',
      maskedKey: 'AIzaSy••••2222',
      status: 'valid',
      updatedAt: '2026-01-01'
    },
    openai_1: {
      slotId: 'openai_1',
      provider: 'openai',
      rawKey: 'sk-proj-OpenAiOne1111111111',
      maskedKey: 'sk-pro••••1111',
      status: 'valid',
      updatedAt: '2026-01-01'
    },
    openai_2: null,
    custom_1: null
  };

  const chain = buildLocalCandidateChain(slots, {
    ...defaultRouting,
    geminiKeyPriority: 'key_2_first'
  });
  assert.deepEqual(
    chain.map((c) => c.slotId),
    ['gemini_2', 'gemini_1', 'openai_1']
  );

  const noAuto = buildLocalCandidateChain(slots, {
    ...defaultRouting,
    autoFallbackEnabled: false
  });
  assert.deepEqual(
    noAuto.map((c) => c.slotId),
    ['gemini_1', 'gemini_2']
  );
});

test('parseJsonSafely extracts fenced JSON blocks', () => {
  const parsed = parseJsonSafely('Here is the result:\n```json\n{"translation":"احتشاء عضلة القلب"}\n```');
  assert.equal(parsed.translation, 'احتشاء عضلة القلب');
});

test('testKeyLiveDirect falls back from 404 model to next Gemini model and succeeds', async () => {
  const calls: string[] = [];
  const fakeFetch: typeof fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.includes('gemini-2.5-flash:')) {
      return new Response('model not found', { status: 404 });
    }
    return new Response(
      JSON.stringify({ candidates: [{ content: { parts: [{ text: 'OK' }] } }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const res = await testKeyLiveDirect({
    provider: 'gemini',
    apiKey: 'AIzaSyValidTestKey1234567890',
    model: 'gemini-4-hydrogen',
    fetchFn: fakeFetch
  });

  assert.equal(res.valid, true);
  assert.equal(res.status, 'valid');
  assert.equal(res.model, 'gemini-2.0-flash');
  assert.equal(calls.length, 2);
});

test('testKeyLiveDirect preserves untested status when network fails', async () => {
  const failingFetch: typeof fetch = (async () => {
    throw new TypeError('Failed to fetch');
  }) as typeof fetch;

  const res = await testKeyLiveDirect({
    provider: 'gemini',
    apiKey: 'AIzaSyOfflineNetworkKey12345',
    fetchFn: failingFetch
  });

  assert.equal(res.valid, false);
  assert.equal(res.status, 'untested');
  assert.equal(res.isNetworkError, true);
});

test('testKeyLiveDirect and executeDirectProcess support custom OpenAI-compatible and Anthropic providers', async () => {
  let compatCalls = 0;
  const compatFetch: typeof fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    compatCalls += 1;
    const payload = JSON.parse(String(init?.body || '{}'));
    if (payload.response_format) {
      return new Response('response_format unsupported', { status: 400 });
    }
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ translation: 'تصلب الشرايين' }) } }]
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const customCfg = {
    label: 'DeepSeek AI',
    baseUrl: 'https://api.deepseek.com/v1',
    modelName: 'deepseek-chat',
    protocol: 'openai_compatible' as const
  };

  const slots: Record<DirectSlotId, LocalVaultKeySlot | null> = {
    gemini_1: null,
    gemini_2: null,
    openai_1: null,
    openai_2: null,
    custom_1: {
      slotId: 'custom_1',
      provider: 'custom',
      rawKey: 'sk-deepseek-validkey1234567890',
      maskedKey: 'sk-dee••••7890',
      status: 'valid',
      updatedAt: '2026-01-01'
    }
  };

  const outcome = await executeDirectProcess({
    body: { action: 'translate', text: 'Atherosclerosis' },
    slots,
    routing: { ...defaultRouting, primaryProvider: 'custom' },
    requestedModel: 'custom-provider',
    customConfig: customCfg,
    fetchFn: compatFetch
  });

  assert.equal(outcome.success, true);
  assert.equal(outcome.provider, 'custom');
  assert.equal(outcome.data.translation, 'تصلب الشرايين');
  assert.equal(compatCalls, 2);

  const claudeFetch: typeof fetch = (async () => {
    return new Response(
      JSON.stringify({ content: [{ type: 'text', text: 'OK' }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const claudeTest = await testKeyLiveDirect({
    provider: 'custom',
    apiKey: 'sk-ant-api03-validclaude123456789',
    customConfig: {
      label: 'Anthropic Claude',
      baseUrl: 'https://api.anthropic.com/v1',
      modelName: 'claude-3-5-sonnet-latest',
      protocol: 'anthropic'
    },
    fetchFn: claudeFetch
  });

  assert.equal(claudeTest.valid, true);
  assert.equal(claudeTest.status, 'valid');
});

test('executeDirectProcess falls back on 429 quota to second key and filters hallucinated OCR tokens', async () => {
  const slots: Record<DirectSlotId, LocalVaultKeySlot | null> = {
    gemini_1: {
      slotId: 'gemini_1',
      provider: 'gemini',
      rawKey: 'AIzaSyQuotaKey11111111111',
      maskedKey: 'AIzaSy••••1111',
      status: 'untested',
      updatedAt: '2026-01-01'
    },
    gemini_2: {
      slotId: 'gemini_2',
      provider: 'gemini',
      rawKey: 'AIzaSyHealthyKey222222222',
      maskedKey: 'AIzaSy••••2222',
      status: 'untested',
      updatedAt: '2026-01-01'
    },
    openai_1: null,
    openai_2: null,
    custom_1: null
  };

  const fakeFetch: typeof fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('AIzaSyQuotaKey11111111111')) {
      return new Response('RESOURCE_EXHAUSTED quota exceeded', { status: 429 });
    }
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    translations: [
                      { source: 'heart', translation: 'قلب', domain: 'تشريح' },
                      { source: 'hallucinated_word', translation: 'وهم', domain: 'وهم' }
                    ]
                  })
                }
              ]
            }
          }
        ]
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const outcome = await executeDirectProcess({
    body: {
      action: 'translate_ocr_tokens',
      tokens: ['heart']
    },
    slots,
    routing: defaultRouting,
    fetchFn: fakeFetch
  });

  assert.equal(outcome.success, true);
  assert.equal(outcome.keySlotUsed, 'gemini_2');
  assert.equal(outcome.data.translations.length, 1);
  assert.equal(outcome.data.translations[0].source, 'heart');
  assert.equal(outcome.slotUpdates.length, 2);
  assert.equal(outcome.slotUpdates[0].status, 'quota_limited');
  assert.equal(outcome.slotUpdates[1].status, 'valid');
});

test('executeDirectChat succeeds with OpenAI slot when Gemini has no keys', async () => {
  const slots: Record<DirectSlotId, LocalVaultKeySlot | null> = {
    gemini_1: null,
    gemini_2: null,
    openai_1: {
      slotId: 'openai_1',
      provider: 'openai',
      rawKey: 'sk-proj-OpenAiValid1234567890',
      maskedKey: 'sk-pro••••7890',
      status: 'valid',
      updatedAt: '2026-01-01'
    },
    openai_2: null,
    custom_1: null
  };

  const fakeFetch: typeof fetch = (async () => {
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: 'احتشاء عضلة القلب (Myocardial Infarction)' } }]
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const outcome = await executeDirectChat({
    body: {
      messages: [{ role: 'user', text: 'ما معنى Myocardial Infarction؟' }]
    },
    slots,
    routing: defaultRouting,
    requestedModel: 'gpt-4o-mini',
    fetchFn: fakeFetch
  });

  assert.equal(outcome.success, true);
  assert.equal(outcome.provider, 'openai');
  assert.match(outcome.reply, /Myocardial Infarction/);
});

test('public pdf.worker.min.mjs matches installed pdfjs-dist version', () => {
  const pkgPath = path.resolve(process.cwd(), 'node_modules/pdfjs-dist/package.json');
  const workerPath = path.resolve(process.cwd(), 'public/pdf.worker.min.mjs');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const workerHead = fs.readFileSync(workerPath, 'utf8').slice(0, 6000);
  assert.equal(pkg.version, '6.5.438');
  assert.ok(workerHead.includes('6.5.438'), 'public/pdf.worker.min.mjs must match pdfjs-dist 6.5.438');
});
