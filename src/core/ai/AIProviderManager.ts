import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  Unsubscribe
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';
import { hasBackendServer, resolveApiUrl } from '../api/apiUrl';
import { aiSettingsService, AIModelId } from './AISettingsService';
import {
  cleanAndValidateApiKey,
  CustomProviderConfig,
  DirectSlotId,
  executeDirectChat,
  executeDirectProcess,
  isLocalCustomEndpoint,
  loadCustomProviderConfig,
  loadLocalVault,
  LocalVaultKeySlot,
  maskApiKey,
  persistCustomProviderConfig,
  persistLocalVault,
  testKeyLiveDirect
} from './DirectClientAI';

export type KeySlotId = 'gemini_1' | 'gemini_2' | 'openai_1' | 'openai_2' | 'custom_1';
export type AIProviderType = 'gemini' | 'openai' | 'custom';
export type KeySlotStatus = 'untested' | 'valid' | 'invalid' | 'quota_limited' | 'needs_resave';
export type KeyPriorityOrder = 'key_1_first' | 'key_2_first';
export type PrimaryProviderMode = 'gemini' | 'openai' | 'custom' | 'manual';

export interface EncryptedApiKeySlot {
  ownerId: string;
  slotId: KeySlotId;
  provider: AIProviderType;
  maskedKey: string;
  encryptedPayload: string;
  keyFingerprint?: string;
  status: KeySlotStatus;
  statusMessage?: string;
  lastTestedAt?: string;
  updatedAt: string;
}

export interface ProviderRoutingSettings {
  primaryProvider: PrimaryProviderMode;
  manualProvider: AIProviderType;
  autoFallbackEnabled: boolean;
  keyFallbackEnabled: boolean;
  geminiKeyPriority: KeyPriorityOrder;
  openaiKeyPriority: KeyPriorityOrder;
}

export interface AIUsageStats {
  dailyRequestLimit: number;
  dailyRequestsUsed: number;
  dailyUsageDate: string;
  totalRequests: number;
  geminiRequests: number;
  openaiRequests: number;
  customRequests: number;
  estimatedTokens: number;
  estimatedCostUsd: number;
}

export interface AIConnectionDiagnostics {
  lastActiveProvider: string;
  lastConnectionError: string;
  lastTestedAt: string;
  geminiConnected: boolean;
  openaiConnected: boolean;
  customConnected: boolean;
  geminiKeyCount: number;
  openaiKeyCount: number;
  customKeyCount: number;
  serverDefaultGeminiConfigured: boolean;
  serverDefaultOpenAIConfigured: boolean;
}

export interface AIProviderManagerSnapshot {
  isAuthenticated: boolean;
  uid: string | null;
  slots: Record<KeySlotId, EncryptedApiKeySlot | null>;
  customConfig: CustomProviderConfig;
  routing: ProviderRoutingSettings;
  usage: AIUsageStats;
  diagnostics: AIConnectionDiagnostics;
  approachingDailyLimit: boolean;
  isDailyLimitReached: boolean;
  isSyncing: boolean;
}

const GUEST_ROUTING_KEY = 'smt_ai_routing_prefs_v1';
const GUEST_USAGE_KEY = 'smt_ai_guest_usage_v1';
const GUEST_DIAG_KEY = 'smt_ai_guest_diag_v1';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function getDefaultRouting(): ProviderRoutingSettings {
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(GUEST_ROUTING_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          primaryProvider: ['gemini', 'openai', 'custom', 'manual'].includes(parsed.primaryProvider)
            ? parsed.primaryProvider
            : 'gemini',
          manualProvider: ['gemini', 'openai', 'custom'].includes(parsed.manualProvider)
            ? parsed.manualProvider
            : 'gemini',
          autoFallbackEnabled: parsed.autoFallbackEnabled !== false,
          keyFallbackEnabled: parsed.keyFallbackEnabled !== false,
          geminiKeyPriority: parsed.geminiKeyPriority === 'key_2_first' ? 'key_2_first' : 'key_1_first',
          openaiKeyPriority: parsed.openaiKeyPriority === 'key_2_first' ? 'key_2_first' : 'key_1_first'
        };
      }
    } catch {
      // ignore parse errors
    }
  }
  return {
    primaryProvider: 'gemini',
    manualProvider: 'gemini',
    autoFallbackEnabled: true,
    keyFallbackEnabled: true,
    geminiKeyPriority: 'key_1_first',
    openaiKeyPriority: 'key_1_first'
  };
}

function getDefaultUsage(): AIUsageStats {
  const today = todayIsoDate();
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(GUEST_USAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const sameDay = parsed.dailyUsageDate === today;
        return {
          dailyRequestLimit: Math.max(0, Math.floor(Number(parsed.dailyRequestLimit) || 0)),
          dailyRequestsUsed: sameDay ? Math.max(0, Math.floor(Number(parsed.dailyRequestsUsed) || 0)) : 0,
          dailyUsageDate: today,
          totalRequests: Math.max(0, Math.floor(Number(parsed.totalRequests) || 0)),
          geminiRequests: Math.max(0, Math.floor(Number(parsed.geminiRequests) || 0)),
          openaiRequests: Math.max(0, Math.floor(Number(parsed.openaiRequests) || 0)),
          customRequests: Math.max(0, Math.floor(Number(parsed.customRequests) || 0)),
          estimatedTokens: Math.max(0, Math.floor(Number(parsed.estimatedTokens) || 0)),
          estimatedCostUsd: Math.max(0, Number(parsed.estimatedCostUsd) || 0)
        };
      }
    } catch {
      // ignore parse errors
    }
  }
  return {
    dailyRequestLimit: 0,
    dailyRequestsUsed: 0,
    dailyUsageDate: today,
    totalRequests: 0,
    geminiRequests: 0,
    openaiRequests: 0,
    customRequests: 0,
    estimatedTokens: 0,
    estimatedCostUsd: 0
  };
}

export function getSlotProvider(slotId: KeySlotId): AIProviderType {
  if (slotId === 'custom_1') return 'custom';
  return slotId.startsWith('openai_') ? 'openai' : 'gemini';
}

export function validateApiKeyFormat(
  provider: AIProviderType,
  rawKey: string,
  customConfig?: CustomProviderConfig
): { valid: boolean; cleaned: string; error?: string } {
  return cleanAndValidateApiKey(provider, rawKey, customConfig || loadCustomProviderConfig());
}

function localSlotToEncryptedSlot(localSlot: LocalVaultKeySlot): EncryptedApiKeySlot {
  return {
    ownerId: 'local_device',
    slotId: localSlot.slotId,
    provider: localSlot.provider,
    maskedKey: localSlot.maskedKey,
    encryptedPayload: 'LOCAL_DEVICE_KEY',
    status: localSlot.status,
    statusMessage: localSlot.statusMessage,
    lastTestedAt: localSlot.lastTestedAt,
    updatedAt: localSlot.updatedAt
  };
}

class AIProviderManager {
  private uid: string | null = null;
  private unsubProfile: Unsubscribe | null = null;
  private unsubKeys: Unsubscribe | null = null;
  private localVault: Record<DirectSlotId, LocalVaultKeySlot | null> = {
    gemini_1: null,
    gemini_2: null,
    openai_1: null,
    openai_2: null,
    custom_1: null
  };
  private slots: Record<KeySlotId, EncryptedApiKeySlot | null> = {
    gemini_1: null,
    gemini_2: null,
    openai_1: null,
    openai_2: null,
    custom_1: null
  };
  private customConfig: CustomProviderConfig = loadCustomProviderConfig();
  private routing: ProviderRoutingSettings = getDefaultRouting();
  private usage: AIUsageStats = getDefaultUsage();
  private lastActiveProvider = '';
  private lastConnectionError = '';
  private lastTestedAt = '';
  private serverDefaultGemini = false;
  private serverDefaultOpenAI = false;
  private isSyncing = false;
  private listeners: Array<(snap: AIProviderManagerSnapshot) => void> = [];

  constructor() {
    if (typeof window !== 'undefined') {
      this.customConfig = loadCustomProviderConfig();
      this.loadGuestDiag();
      this.reloadLocalVaultIntoSlots();

      onAuthStateChanged(auth, (user) => {
        this.bindUser(user?.uid ?? null);
      });

      aiSettingsService.subscribe((cfg) => {
        this.serverDefaultGemini = Boolean(cfg.providersStatus?.gemini?.configured);
        this.serverDefaultOpenAI = Boolean(cfg.providersStatus?.openai?.configured);
        this.notify();
      });
    }
  }

  private loadGuestDiag() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(GUEST_DIAG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.lastActiveProvider = typeof parsed.lastActiveProvider === 'string' ? parsed.lastActiveProvider : '';
        this.lastConnectionError = typeof parsed.lastConnectionError === 'string' ? parsed.lastConnectionError : '';
        this.lastTestedAt = typeof parsed.lastTestedAt === 'string' ? parsed.lastTestedAt : '';
      }
    } catch {
      // ignore
    }
  }

  private persistGuestDiag() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(
        GUEST_DIAG_KEY,
        JSON.stringify({
          lastActiveProvider: this.lastActiveProvider,
          lastConnectionError: this.lastConnectionError,
          lastTestedAt: this.lastTestedAt
        })
      );
    } catch {
      // ignore
    }
  }

  private reloadLocalVaultIntoSlots() {
    this.localVault = loadLocalVault();
    const merged: Record<KeySlotId, EncryptedApiKeySlot | null> = { ...this.slots };
    for (const k of ['gemini_1', 'gemini_2', 'openai_1', 'openai_2', 'custom_1'] as KeySlotId[]) {
      const localItem = this.localVault[k];
      if (localItem) {
        merged[k] = localSlotToEncryptedSlot(localItem);
      } else if (!this.uid || k === 'custom_1') {
        merged[k] = null;
      }
    }
    this.slots = merged;
    this.syncVaultAvailabilityToAISettings();
  }

  private syncVaultAvailabilityToAISettings() {
    const gHas = Boolean(this.slots.gemini_1 || this.slots.gemini_2);
    const oHas = Boolean(this.slots.openai_1 || this.slots.openai_2);
    const cHas = Boolean(
      this.slots.custom_1 &&
      (this.localVault.custom_1?.rawKey || isLocalCustomEndpoint(this.customConfig.baseUrl))
    );
    const anyValid = [
      this.slots.gemini_1,
      this.slots.gemini_2,
      this.slots.openai_1,
      this.slots.openai_2,
      this.slots.custom_1
    ].some((s) => s?.status === 'valid');
    aiSettingsService.syncUserVaultAvailability(gHas, oHas, cHas, anyValid);
  }

  private bindUser(nextUid: string | null) {
    if (this.uid === nextUid) return;
    if (this.unsubProfile) {
      this.unsubProfile();
      this.unsubProfile = null;
    }
    if (this.unsubKeys) {
      this.unsubKeys();
      this.unsubKeys = null;
    }
    this.uid = nextUid;

    if (!nextUid) {
      this.routing = getDefaultRouting();
      this.usage = getDefaultUsage();
      this.loadGuestDiag();
      this.reloadLocalVaultIntoSlots();
      this.isSyncing = false;
      this.notify();
      return;
    }

    this.isSyncing = true;
    this.notify();

    const userPath = `users/${nextUid}`;
    this.unsubProfile = onSnapshot(
      doc(db, 'users', nextUid),
      (snapshot) => {
        this.isSyncing = false;
        if (snapshot.exists()) {
          const data = snapshot.data() as Record<string, any>;
          const today = todayIsoDate();
          const sameDay = data.dailyUsageDate === today;
          this.routing = {
            primaryProvider: ['gemini', 'openai', 'manual'].includes(data.primaryProvider)
              ? data.primaryProvider
              : 'gemini',
            manualProvider: data.manualProvider === 'openai' ? 'openai' : 'gemini',
            autoFallbackEnabled: data.autoFallbackEnabled !== false,
            keyFallbackEnabled: data.keyFallbackEnabled !== false,
            geminiKeyPriority: data.geminiKeyPriority === 'key_2_first' ? 'key_2_first' : 'key_1_first',
            openaiKeyPriority: data.openaiKeyPriority === 'key_2_first' ? 'key_2_first' : 'key_1_first'
          };
          this.usage = {
            dailyRequestLimit: Math.max(0, Math.floor(Number(data.dailyRequestLimit) || 0)),
            dailyRequestsUsed: sameDay ? Math.max(0, Math.floor(Number(data.dailyRequestsUsed) || 0)) : 0,
            dailyUsageDate: today,
            totalRequests: Math.max(0, Math.floor(Number(data.totalRequests) || 0)),
            geminiRequests: Math.max(0, Math.floor(Number(data.geminiRequests) || 0)),
            openaiRequests: Math.max(0, Math.floor(Number(data.openaiRequests) || 0)),
            customRequests: this.usage.customRequests || 0,
            estimatedTokens: Math.max(0, Math.floor(Number(data.estimatedTokens) || 0)),
            estimatedCostUsd: Math.max(0, Number(data.estimatedCostUsd) || 0)
          };
          this.lastActiveProvider = typeof data.lastActiveProvider === 'string' ? data.lastActiveProvider : '';
          this.lastConnectionError = typeof data.lastConnectionError === 'string' ? data.lastConnectionError : '';
          this.lastTestedAt = typeof data.lastTestedAt === 'string' ? data.lastTestedAt : '';
          this.syncActiveModelWithAISettings();
        }
        this.notify();
      },
      (err) => {
        this.isSyncing = false;
        this.notify();
        console.warn('Firestore profile listener notice:', err, userPath);
      }
    );

    const keysPath = `users/${nextUid}/aiKeys`;
    const keysQuery = query(collection(db, 'users', nextUid, 'aiKeys'), limit(10));
    this.unsubKeys = onSnapshot(
      keysQuery,
      (snap) => {
        this.localVault = loadLocalVault();
        const nextSlots: Record<KeySlotId, EncryptedApiKeySlot | null> = {
          gemini_1: null,
          gemini_2: null,
          openai_1: null,
          openai_2: null,
          custom_1: this.localVault.custom_1 ? localSlotToEncryptedSlot(this.localVault.custom_1) : null
        };
        snap.docs.forEach((docSnap) => {
          const d = docSnap.data() as EncryptedApiKeySlot;
          if (['gemini_1', 'gemini_2', 'openai_1', 'openai_2'].includes(d.slotId)) {
            nextSlots[d.slotId] = d;
          }
        });
        for (const k of ['gemini_1', 'gemini_2', 'openai_1', 'openai_2'] as KeySlotId[]) {
          if (!nextSlots[k] && this.localVault[k]) {
            nextSlots[k] = localSlotToEncryptedSlot(this.localVault[k]!);
          }
        }
        this.slots = nextSlots;
        this.syncVaultAvailabilityToAISettings();
        this.notify();
      },
      (err) => {
        console.warn('Firestore keys listener notice:', err, keysPath);
      }
    );
  }

  private syncActiveModelWithAISettings() {
    const cfg = aiSettingsService.getConfig();
    if (cfg.preferOffline) return;
    const targetProvider =
      this.routing.primaryProvider === 'manual'
        ? this.routing.manualProvider
        : this.routing.primaryProvider;
    const currentIsOpenAI = ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1'].includes(cfg.model);
    const currentIsCustom = cfg.model === 'custom-provider';
    if (targetProvider === 'custom' && !currentIsCustom) {
      aiSettingsService.setModel('custom-provider');
    } else if (targetProvider === 'openai' && !currentIsOpenAI) {
      aiSettingsService.setModel('gpt-4o-mini');
    } else if (targetProvider === 'gemini' && (currentIsOpenAI || currentIsCustom)) {
      aiSettingsService.setModel('gemini-2.5-flash');
    }
  }

  public getSnapshot(): AIProviderManagerSnapshot {
    const geminiSlots = [this.slots.gemini_1, this.slots.gemini_2].filter(Boolean) as EncryptedApiKeySlot[];
    const openaiSlots = [this.slots.openai_1, this.slots.openai_2].filter(Boolean) as EncryptedApiKeySlot[];
    const customSlots = [this.slots.custom_1].filter(Boolean) as EncryptedApiKeySlot[];
    const geminiValidUser = geminiSlots.some((s) => s.status === 'valid');
    const openaiValidUser = openaiSlots.some((s) => s.status === 'valid');
    const customValidUser = customSlots.some((s) => s.status === 'valid');
    const limitVal = this.usage.dailyRequestLimit;
    const usedVal = this.usage.dailyRequestsUsed;
    const approaching = limitVal > 0 && usedVal < limitVal && usedVal / limitVal >= 0.8;
    const reached = limitVal > 0 && usedVal >= limitVal;

    return {
      isAuthenticated: Boolean(this.uid),
      uid: this.uid,
      slots: { ...this.slots },
      customConfig: { ...this.customConfig },
      routing: { ...this.routing },
      usage: { ...this.usage },
      diagnostics: {
        lastActiveProvider: this.lastActiveProvider,
        lastConnectionError: this.lastConnectionError,
        lastTestedAt: this.lastTestedAt,
        geminiConnected: geminiValidUser || (this.serverDefaultGemini && aiSettingsService.getConfig().isValidated),
        openaiConnected: openaiValidUser || (this.serverDefaultOpenAI && aiSettingsService.getConfig().isValidated),
        customConnected: customValidUser,
        geminiKeyCount: geminiSlots.length,
        openaiKeyCount: openaiSlots.length,
        customKeyCount: customSlots.length,
        serverDefaultGeminiConfigured: this.serverDefaultGemini,
        serverDefaultOpenAIConfigured: this.serverDefaultOpenAI
      },
      approachingDailyLimit: approaching,
      isDailyLimitReached: reached,
      isSyncing: this.isSyncing
    };
  }

  public subscribe(listener: (snap: AIProviderManagerSnapshot) => void): () => void {
    this.listeners.push(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify() {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch (e) {
        console.warn('AIProviderManager listener error:', e);
      }
    });
  }

  private hasAnyLocalKey(): boolean {
    this.localVault = loadLocalVault();
    return Boolean(
      this.localVault.gemini_1?.rawKey ||
      this.localVault.gemini_2?.rawKey ||
      this.localVault.openai_1?.rawKey ||
      this.localVault.openai_2?.rawKey ||
      this.localVault.custom_1?.rawKey ||
      (this.localVault.custom_1 && isLocalCustomEndpoint(this.customConfig.baseUrl))
    );
  }

  public updateCustomProviderConfig(partial: Partial<CustomProviderConfig>): CustomProviderConfig {
    this.customConfig = persistCustomProviderConfig({
      ...this.customConfig,
      ...partial
    });
    this.syncVaultAvailabilityToAISettings();
    this.notify();
    return { ...this.customConfig };
  }

  public async saveApiKey(
    slotId: KeySlotId,
    rawKey: string,
    runTest = true,
    customOverride?: Partial<CustomProviderConfig>
  ): Promise<{ success: boolean; message: string; slot?: EncryptedApiKeySlot }> {
    const provider = getSlotProvider(slotId);
    if (provider === 'custom' && customOverride) {
      this.customConfig = persistCustomProviderConfig({ ...this.customConfig, ...customOverride });
    }
    const validation = validateApiKeyFormat(provider, rawKey, this.customConfig);
    if (!validation.valid) {
      return { success: false, message: validation.error || 'المفتاح غير صالح.' };
    }

    const uid = auth.currentUser?.uid;
    const nowIso = new Date().toISOString().slice(0, 40);

    // Optional cloud-encrypted vault path when signed in on hosted web server (Gemini/OpenAI only)
    if (provider !== 'custom' && uid && hasBackendServer()) {
      try {
        const token = await auth.currentUser!.getIdToken();
        const response = await fetch(resolveApiUrl('/api/ai-keys/save'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            slotId,
            provider,
            apiKey: validation.cleaned,
            runTest
          })
        });
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = await response.json();
          if (response.ok && data.success) {
            const slotDoc: EncryptedApiKeySlot = {
              ownerId: uid,
              slotId,
              provider,
              maskedKey: String(data.maskedKey || maskApiKey(validation.cleaned)).slice(0, 40),
              encryptedPayload: String(data.encryptedPayload || '').slice(0, 2048),
              status: (['untested', 'valid', 'invalid', 'quota_limited'].includes(data.status)
                ? data.status
                : 'untested') as KeySlotStatus,
              updatedAt: nowIso
            };
            if (typeof data.keyFingerprint === 'string' && data.keyFingerprint) {
              slotDoc.keyFingerprint = data.keyFingerprint.slice(0, 64);
            }
            if (typeof data.statusMessage === 'string' && data.statusMessage) {
              slotDoc.statusMessage = data.statusMessage.slice(0, 240);
            }
            if (typeof data.lastTestedAt === 'string' && data.lastTestedAt) {
              slotDoc.lastTestedAt = data.lastTestedAt.slice(0, 40);
            }

            // Mirror into local vault as well so offline/direct fallback also works
            this.localVault = loadLocalVault();
            this.localVault[slotId] = {
              slotId,
              provider,
              rawKey: validation.cleaned,
              maskedKey: slotDoc.maskedKey,
              status: slotDoc.status,
              statusMessage: slotDoc.statusMessage,
              lastTestedAt: slotDoc.lastTestedAt,
              updatedAt: nowIso
            };
            persistLocalVault(this.localVault);

            const slotPath = `users/${uid}/aiKeys/${slotId}`;
            try {
              await setDoc(doc(db, 'users', uid, 'aiKeys', slotId), slotDoc);
            } catch (err) {
              handleFirestoreError(err, OperationType.WRITE, slotPath);
            }
            return {
              success: slotDoc.status !== 'invalid',
              message:
                slotDoc.statusMessage ||
                `تم حفظ المفتاح المشفّر واختباره بنجاح (${slotDoc.maskedKey}).`,
              slot: slotDoc
            };
          }
        }
      } catch {
        // Fallback transparently to local device vault + direct provider API test
      }
    }

    // Standalone / Android APK / Guest-friendly direct vault (No Google Sign-In required)
    let status: KeySlotStatus = 'untested';
    let statusMessage = 'تم حفظ المفتاح محلياً على جهازك.';
    let lastTestedAt: string | undefined;

    if (runTest) {
      const targetModel =
        provider === 'custom'
          ? 'custom-provider'
          : provider === 'openai'
            ? aiSettingsService.getModel().startsWith('gpt-')
              ? aiSettingsService.getModel()
              : 'gpt-4o-mini'
            : aiSettingsService.getModel().startsWith('gemini-')
              ? aiSettingsService.getModel()
              : 'gemini-2.5-flash';
      const testRes = await testKeyLiveDirect({
        provider,
        apiKey: validation.cleaned,
        model: targetModel,
        customConfig: this.customConfig
      });
      status = testRes.status;
      statusMessage = testRes.message;
      lastTestedAt = nowIso;

      if (status === 'invalid' && /401|403|غير صالح|مرفوض/.test(statusMessage)) {
        this.lastConnectionError = statusMessage.slice(0, 240);
        this.lastTestedAt = nowIso;
        this.persistGuestDiag();
        this.notify();
        return {
          success: false,
          message: statusMessage
        };
      }
    }

    const maskedKey = maskApiKey(validation.cleaned);
    const localSlot: LocalVaultKeySlot = {
      slotId,
      provider,
      rawKey: validation.cleaned,
      maskedKey,
      status,
      statusMessage: statusMessage.slice(0, 240),
      lastTestedAt,
      updatedAt: nowIso
    };

    this.localVault = loadLocalVault();
    this.localVault[slotId] = localSlot;
    persistLocalVault(this.localVault);

    const encSlot = localSlotToEncryptedSlot(localSlot);
    this.slots = { ...this.slots, [slotId]: encSlot };

    if (status === 'valid') {
      this.lastActiveProvider = `${provider} (${slotId})`;
      this.lastConnectionError = '';
      if (provider === 'custom') {
        aiSettingsService.setModel('custom-provider');
      } else if (provider === 'openai' && !aiSettingsService.getModel().startsWith('gpt-')) {
        aiSettingsService.setModel('gpt-4o-mini');
      } else if (provider === 'gemini' && (aiSettingsService.getModel().startsWith('gpt-') || aiSettingsService.getModel() === 'custom-provider')) {
        aiSettingsService.setModel('gemini-2.5-flash');
      } else {
        aiSettingsService.setPreferOffline(false);
      }
    } else {
      aiSettingsService.setPreferOffline(false);
      this.lastConnectionError = status === 'untested' ? '' : statusMessage.slice(0, 240);
    }
    this.lastTestedAt = nowIso;
    this.persistGuestDiag();
    this.syncVaultAvailabilityToAISettings();
    this.notify();

    return {
      success: true,
      message: statusMessage,
      slot: encSlot
    };
  }

  public async testApiKey(
    slotId: KeySlotId,
    candidateRawKey?: string,
    customOverride?: Partial<CustomProviderConfig>
  ): Promise<{ success: boolean; status: KeySlotStatus; message: string }> {
    const provider = getSlotProvider(slotId);
    if (provider === 'custom' && customOverride) {
      this.customConfig = persistCustomProviderConfig({ ...this.customConfig, ...customOverride });
    }
    this.localVault = loadLocalVault();
    const existingLocal = this.localVault[slotId];
    const existingSlot = this.slots[slotId];

    let rawToTest = '';
    if (candidateRawKey !== undefined && candidateRawKey.trim().length > 0) {
      const check = validateApiKeyFormat(provider, candidateRawKey, this.customConfig);
      if (!check.valid) {
        return {
          success: false,
          status: 'invalid',
          message: check.error || 'صيغة المفتاح غير صالحة.'
        };
      }
      rawToTest = check.cleaned;
    } else if (existingLocal?.rawKey) {
      rawToTest = existingLocal.rawKey;
    } else if (provider === 'custom' && isLocalCustomEndpoint(this.customConfig.baseUrl)) {
      rawToTest = '';
    } else if (!existingSlot) {
      return {
        success: false,
        status: 'untested',
        message: 'يرجى إدخال المفتاح أو حفظه أولاً قبل اختبار الاتصال.'
      };
    }

    const uid = auth.currentUser?.uid;
    const nowIso = new Date().toISOString().slice(0, 40);

    // If no local raw key (web Firestore-encrypted key only), test via backend
    if (provider !== 'custom' && !rawToTest && uid && hasBackendServer() && existingSlot?.encryptedPayload) {
      try {
        const token = await auth.currentUser!.getIdToken();
        const response = await fetch(resolveApiUrl('/api/ai-keys/test'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            slotId,
            provider,
            encryptedPayload: existingSlot.encryptedPayload
          })
        });
        const data = await response.json();
        const status: KeySlotStatus = ['valid', 'invalid', 'quota_limited', 'untested'].includes(data.status)
          ? data.status
          : data.valid
            ? 'valid'
            : 'invalid';
        const message = String(data.message || data.error || 'انتهى الفحص.');
        return { success: Boolean(data.valid), status, message };
      } catch (err: any) {
        return {
          success: false,
          status: 'untested',
          message: err?.message || 'تعذر إجراء اختبار الاتصال بالخادم.'
        };
      }
    }

    const targetModel =
      provider === 'custom'
        ? 'custom-provider'
        : provider === 'openai'
          ? aiSettingsService.getModel().startsWith('gpt-')
            ? aiSettingsService.getModel()
            : 'gpt-4o-mini'
          : aiSettingsService.getModel().startsWith('gemini-')
            ? aiSettingsService.getModel()
            : 'gemini-2.5-flash';

    const live = await testKeyLiveDirect({
      provider,
      apiKey: rawToTest,
      model: targetModel,
      customConfig: this.customConfig
    });

    if (existingLocal && !candidateRawKey?.trim()) {
      this.localVault[slotId] = {
        ...existingLocal,
        status: live.status,
        statusMessage: live.message.slice(0, 240),
        lastTestedAt: nowIso,
        updatedAt: nowIso
      };
      persistLocalVault(this.localVault);
      this.slots = {
        ...this.slots,
        [slotId]: localSlotToEncryptedSlot(this.localVault[slotId]!)
      };
      this.syncVaultAvailabilityToAISettings();
    }

    this.lastTestedAt = nowIso;
    if (live.valid) {
      this.lastActiveProvider = `${provider} (${slotId})`;
      this.lastConnectionError = '';
    } else {
      this.lastConnectionError = live.message.slice(0, 240);
    }
    this.persistGuestDiag();
    this.notify();

    return {
      success: live.valid,
      status: live.status,
      message: live.message
    };
  }

  public async deleteApiKey(slotId: KeySlotId): Promise<{ success: boolean; message: string }> {
    this.localVault = loadLocalVault();
    if (this.localVault[slotId]) {
      this.localVault[slotId] = null;
      persistLocalVault(this.localVault);
    }
    this.slots = { ...this.slots, [slotId]: null };
    this.syncVaultAvailabilityToAISettings();
    this.notify();

    const uid = auth.currentUser?.uid;
    if (uid && slotId !== 'custom_1') {
      const slotPath = `users/${uid}/aiKeys/${slotId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'aiKeys', slotId));
      } catch (err) {
        console.warn('Firestore delete notice:', err, slotPath);
      }
    }
    return { success: true, message: 'تم حذف المفتاح نهائياً.' };
  }

  public async updateRoutingSettings(partial: Partial<ProviderRoutingSettings>): Promise<void> {
    const next: ProviderRoutingSettings = { ...this.routing, ...partial };
    this.routing = next;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(GUEST_ROUTING_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
    this.syncActiveModelWithAISettings();
    this.notify();

    const uid = auth.currentUser?.uid;
    if (uid) {
      try {
        const fsPrimary = next.primaryProvider === 'custom' ? 'manual' : next.primaryProvider;
        const fsManual = next.manualProvider === 'custom' ? 'gemini' : next.manualProvider;
        await updateDoc(doc(db, 'users', uid), {
          primaryProvider: fsPrimary,
          manualProvider: fsManual,
          autoFallbackEnabled: next.autoFallbackEnabled,
          keyFallbackEnabled: next.keyFallbackEnabled,
          geminiKeyPriority: next.geminiKeyPriority,
          openaiKeyPriority: next.openaiKeyPriority,
          updatedAt: new Date().toISOString().slice(0, 40)
        });
      } catch {
        // ignore Firestore sync error
      }
    }
  }

  public async updateDailyLimit(limitCount: number): Promise<void> {
    const cleanLimit = Math.max(0, Math.min(1000000, Math.floor(Number(limitCount) || 0)));
    this.usage = { ...this.usage, dailyRequestLimit: cleanLimit };
    this.persistGuestUsage();
    this.notify();

    const uid = auth.currentUser?.uid;
    if (uid) {
      try {
        await updateDoc(doc(db, 'users', uid), {
          dailyRequestLimit: cleanLimit,
          updatedAt: new Date().toISOString().slice(0, 40)
        });
      } catch {
        // ignore
      }
    }
  }

  public async resetUsageCounters(): Promise<void> {
    const today = todayIsoDate();
    this.usage = {
      ...this.usage,
      dailyRequestsUsed: 0,
      dailyUsageDate: today,
      totalRequests: 0,
      geminiRequests: 0,
      openaiRequests: 0,
      customRequests: 0,
      estimatedTokens: 0,
      estimatedCostUsd: 0
    };
    this.persistGuestUsage();
    this.notify();

    const uid = auth.currentUser?.uid;
    if (uid) {
      try {
        await updateDoc(doc(db, 'users', uid), {
          dailyRequestsUsed: 0,
          dailyUsageDate: today,
          totalRequests: 0,
          geminiRequests: 0,
          openaiRequests: 0,
          estimatedTokens: 0,
          estimatedCostUsd: 0,
          updatedAt: new Date().toISOString().slice(0, 40)
        });
      } catch {
        // ignore
      }
    }
  }

  private persistGuestUsage() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(GUEST_USAGE_KEY, JSON.stringify(this.usage));
    } catch {
      // ignore
    }
  }

  public checkDailyLimit(): { allowed: boolean; approaching: boolean; reason?: string } {
    const today = todayIsoDate();
    const usedToday = this.usage.dailyUsageDate === today ? this.usage.dailyRequestsUsed : 0;
    const cap = this.usage.dailyRequestLimit;
    if (cap > 0 && usedToday >= cap) {
      return {
        allowed: false,
        approaching: true,
        reason: `تم بلوغ الحد اليومي الاختياري للطلبات (${usedToday}/${cap}). يعمل التطبيق تلقائياً بالمحرك الطبي المحلي دون إنترنت، أو يمكنك رفع الحد من الإعدادات.`
      };
    }
    const approaching = cap > 0 && usedToday / cap >= 0.8;
    return { allowed: true, approaching };
  }

  public async buildExecutionEnvelope(requestedModel?: AIModelId): Promise<{
    headers: Record<string, string>;
    model: AIModelId;
    routingConfig: ProviderRoutingSettings;
    userKeySlots: Array<{ slotId: KeySlotId; provider: AIProviderType; encryptedPayload: string; status: KeySlotStatus }>;
    requestId: string;
    blockedByLimit: boolean;
    limitReason?: string;
  }> {
    const limitCheck = this.checkDailyLimit();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (auth.currentUser) {
      try {
        const token = await auth.currentUser.getIdToken();
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
      } catch {
        // ignore
      }
    }
    const activeModel = requestedModel || aiSettingsService.getModel();
    const userKeySlots = (Object.values(this.slots).filter(Boolean) as EncryptedApiKeySlot[]).map((s) => ({
      slotId: s.slotId,
      provider: s.provider,
      encryptedPayload: s.encryptedPayload,
      status: s.status
    }));
    const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    return {
      headers,
      model: activeModel,
      routingConfig: { ...this.routing },
      userKeySlots,
      requestId,
      blockedByLimit: !limitCheck.allowed,
      limitReason: limitCheck.reason
    };
  }

  public async handleExecutionResponse(json: any): Promise<void> {
    if (!json || typeof json !== 'object') return;
    aiSettingsService.handleServerAiResponse(json);
    const nowIso = new Date().toISOString().slice(0, 40);
    const today = todayIsoDate();
    const uid = auth.currentUser?.uid;

    if (Array.isArray(json.slotUpdates)) {
      this.localVault = loadLocalVault();
      let vaultChanged = false;
      for (const upd of json.slotUpdates) {
        if (
          upd &&
          ['gemini_1', 'gemini_2', 'openai_1', 'openai_2', 'custom_1'].includes(upd.slotId) &&
          ['valid', 'invalid', 'quota_limited', 'untested'].includes(upd.status)
        ) {
          const k = upd.slotId as KeySlotId;
          if (this.localVault[k]) {
            this.localVault[k] = {
              ...this.localVault[k]!,
              status: upd.status,
              statusMessage: String(upd.message || '').slice(0, 240),
              lastTestedAt: nowIso,
              updatedAt: nowIso
            };
            this.slots[k] = localSlotToEncryptedSlot(this.localVault[k]!);
            vaultChanged = true;
          }
          if (uid && k !== 'custom_1' && this.slots[k] && this.slots[k]?.encryptedPayload !== 'LOCAL_DEVICE_KEY') {
            try {
              await updateDoc(doc(db, 'users', uid, 'aiKeys', k), {
                status: upd.status,
                statusMessage: String(upd.message || '').slice(0, 240),
                lastTestedAt: nowIso,
                updatedAt: nowIso
              });
            } catch {
              // ignore
            }
          }
        }
      }
      if (vaultChanged) {
        persistLocalVault(this.localVault);
        this.syncVaultAvailabilityToAISettings();
      }
    }

    const usedProvider: 'gemini' | 'openai' | 'custom' | null =
      json.provider === 'gemini' || json.provider === 'openai' || json.provider === 'custom' ? json.provider : null;
    const tokensAdd = Math.max(0, Math.floor(Number(json.usageEstimate?.totalTokensEstimate) || 0));
    const costAdd = Math.max(0, Number(json.usageEstimate?.approxCostUsd) || 0);

    if (json.success && usedProvider) {
      const sameDay = this.usage.dailyUsageDate === today;
      const nextUsage: AIUsageStats = {
        dailyRequestLimit: this.usage.dailyRequestLimit,
        dailyRequestsUsed: (sameDay ? this.usage.dailyRequestsUsed : 0) + 1,
        dailyUsageDate: today,
        totalRequests: this.usage.totalRequests + 1,
        geminiRequests: this.usage.geminiRequests + (usedProvider === 'gemini' ? 1 : 0),
        openaiRequests: this.usage.openaiRequests + (usedProvider === 'openai' ? 1 : 0),
        customRequests: (this.usage.customRequests || 0) + (usedProvider === 'custom' ? 1 : 0),
        estimatedTokens: this.usage.estimatedTokens + tokensAdd,
        estimatedCostUsd: Number((this.usage.estimatedCostUsd + costAdd).toFixed(6))
      };
      this.usage = nextUsage;
      this.lastActiveProvider = `${usedProvider}${json.keySlotUsed ? ` (${json.keySlotUsed})` : ' (server)'}`;
      this.lastConnectionError = '';
      this.lastTestedAt = nowIso;
      this.persistGuestUsage();
      this.persistGuestDiag();
      this.notify();

      if (uid) {
        try {
          await updateDoc(doc(db, 'users', uid), {
            dailyRequestsUsed: nextUsage.dailyRequestsUsed,
            dailyUsageDate: today,
            totalRequests: nextUsage.totalRequests,
            geminiRequests: nextUsage.geminiRequests,
            openaiRequests: nextUsage.openaiRequests,
            estimatedTokens: nextUsage.estimatedTokens,
            estimatedCostUsd: nextUsage.estimatedCostUsd,
            lastActiveProvider: this.lastActiveProvider.slice(0, 40),
            lastConnectionError: '',
            updatedAt: nowIso
          });
        } catch {
          // ignore
        }
      }
    } else if (!json.success && json.error) {
      this.lastConnectionError = String(json.error).slice(0, 240);
      this.persistGuestDiag();
      this.notify();
    }
  }

  public async executeAIProcess(body: Record<string, any>): Promise<{
    ok: boolean;
    status: number;
    json: any;
  }> {
    const requestedModel = body?.model as AIModelId | undefined;
    const env = await this.buildExecutionEnvelope(requestedModel);
    if (env.blockedByLimit) {
      return {
        ok: true,
        status: 200,
        json: {
          success: false,
          isDailyLimitReached: true,
          fallbackAvailable: true,
          error: env.limitReason || 'تم بلوغ الحد اليومي للطلبات. يعمل المحرك المحلي تلقائياً.'
        }
      };
    }

    // Direct client execution when local keys exist or no backend server is present
    if (this.hasAnyLocalKey() || !hasBackendServer()) {
      const directJson = await executeDirectProcess({
        body,
        slots: this.localVault,
        routing: env.routingConfig,
        requestedModel: env.model,
        customConfig: this.customConfig
      });
      await this.handleExecutionResponse(directJson).catch(() => {});
      return { ok: true, status: 200, json: directJson };
    }

    try {
      const res = await fetch(resolveApiUrl('/api/ai/process'), {
        method: 'POST',
        headers: env.headers,
        body: JSON.stringify({
          ...body,
          model: env.model,
          routingConfig: env.routingConfig,
          userKeySlots: env.userKeySlots,
          requestId: env.requestId
        })
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        const directJson = await executeDirectProcess({
          body,
          slots: this.localVault,
          routing: env.routingConfig,
          requestedModel: env.model,
          customConfig: this.customConfig
        });
        await this.handleExecutionResponse(directJson).catch(() => {});
        return { ok: true, status: 200, json: directJson };
      }
      const json = await res.json().catch(() => ({ success: false, error: 'تعذر قراءة استجابة الخادم.' }));
      await this.handleExecutionResponse(json).catch(() => {});
      return { ok: res.ok, status: res.status, json };
    } catch {
      const directJson = await executeDirectProcess({
        body,
        slots: this.localVault,
        routing: env.routingConfig,
        requestedModel: env.model,
        customConfig: this.customConfig
      });
      await this.handleExecutionResponse(directJson).catch(() => {});
      return { ok: true, status: 200, json: directJson };
    }
  }

  public async executeAIChat(body: Record<string, any>): Promise<{
    ok: boolean;
    status: number;
    json: any;
  }> {
    const requestedModel = body?.model as AIModelId | undefined;
    const env = await this.buildExecutionEnvelope(requestedModel);
    if (env.blockedByLimit) {
      return {
        ok: true,
        status: 200,
        json: {
          success: false,
          isDailyLimitReached: true,
          error: env.limitReason || 'تم بلوغ الحد اليومي للطلبات.'
        }
      };
    }

    if (this.hasAnyLocalKey() || !hasBackendServer()) {
      const directJson = await executeDirectChat({
        body,
        slots: this.localVault,
        routing: env.routingConfig,
        requestedModel: env.model,
        customConfig: this.customConfig
      });
      await this.handleExecutionResponse(directJson).catch(() => {});
      return { ok: true, status: 200, json: directJson };
    }

    try {
      const res = await fetch(resolveApiUrl('/api/ai/chat'), {
        method: 'POST',
        headers: env.headers,
        body: JSON.stringify({
          ...body,
          model: env.model,
          routingConfig: env.routingConfig,
          userKeySlots: env.userKeySlots,
          requestId: env.requestId
        })
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        const directJson = await executeDirectChat({
          body,
          slots: this.localVault,
          routing: env.routingConfig,
          requestedModel: env.model,
          customConfig: this.customConfig
        });
        await this.handleExecutionResponse(directJson).catch(() => {});
        return { ok: true, status: 200, json: directJson };
      }
      const json = await res.json().catch(() => ({ success: false, error: 'تعذر قراءة استجابة المحادثة.' }));
      await this.handleExecutionResponse(json).catch(() => {});
      return { ok: res.ok, status: res.status, json };
    } catch {
      const directJson = await executeDirectChat({
        body,
        slots: this.localVault,
        routing: env.routingConfig,
        requestedModel: env.model,
        customConfig: this.customConfig
      });
      await this.handleExecutionResponse(directJson).catch(() => {});
      return { ok: true, status: 200, json: directJson };
    }
  }
}

export const aiProviderManager = new AIProviderManager();
