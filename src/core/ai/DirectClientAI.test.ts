import test from 'node:test';
import assert from 'node:assert/strict';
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

test('cleanAndValidateApiKey trims quotes/zero-width chars and detects cross-provider keys', () => {
  const validG = cleanAndValidateApiKey('gemini', '  "AIzaSyDemoValidKey1234567890"  ');
  assert.equal(validG.valid, true);
  assert.equal(validG.cleaned, 'AIzaSyDemoValidKey1234567890');

  const wrongSlot = cleanAndValidateApiKey('gemini', 'sk-proj-1234567890abcdefghij');
  assert.equal(wrongSlot.valid, false);
  assert.match(wrongSlot.error || '', /OpenAI/);

  const validO = cleanAndValidateApiKey('openai', 'sk-proj-1234567890abcdefghij');
  assert.equal(validO.valid, true);

  const wrongOpenAISlot = cleanAndValidateApiKey('openai', 'AIzaSyDemoValidKey1234567890');
  assert.equal(wrongOpenAISlot.valid, false);
  assert.match(wrongOpenAISlot.error || '', /Gemini/);
});

test('maskApiKey and sanitizeKeyFromMessage hide raw secrets', () => {
  const masked = maskApiKey('AIzaSyDemoKeyValue12345678');
  assert.equal(masked.startsWith('AIzaSy'), true);
  assert.equal(masked.endsWith('5678'), true);
  assert.equal(masked.includes('DemoKey'), false);

  const sanitized = sanitizeKeyFromMessage('Failed with AIzaSySecretKey1234567890 and sk-1234567890abcdef', [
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
  const slots: Record<'gemini_1' | 'gemini_2' | 'openai_1' | 'openai_2', LocalVaultKeySlot | null> = {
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
    openai_2: null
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

test('executeDirectProcess falls back on 429 quota to second key and filters hallucinated OCR tokens', async () => {
  const slots: Record<'gemini_1' | 'gemini_2' | 'openai_1' | 'openai_2', LocalVaultKeySlot | null> = {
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
    openai_2: null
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
  const slots: Record<'gemini_1' | 'gemini_2' | 'openai_1' | 'openai_2', LocalVaultKeySlot | null> = {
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
    openai_2: null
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
