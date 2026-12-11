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
import { resolveApiUrl } from '../api/apiUrl';
import { aiSettingsService, AIModelId } from './AISettingsService';

export type KeySlotId = 'gemini_1' | 'gemini_2' | 'openai_1' | 'openai_2';
export type AIProviderType = 'gemini' | 'openai';
export type KeySlotStatus = 'untested' | 'valid' | 'invalid' | 'quota_limited' | 'needs_resave';
export type KeyPriorityOrder = 'key_1_first' | 'key_2_first';
export type PrimaryProviderMode = 'gemini' | 'openai' | 'manual';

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
  estimatedTokens: number;
  estimatedCostUsd: number;
}

export interface AIConnectionDiagnostics {
  lastActiveProvider: string;
  lastConnectionError: string;
  lastTestedAt: string;
  geminiConnected: boolean;
  openaiConnected: boolean;
  geminiKeyCount: number;
  openaiKeyCount: number;
  serverDefaultGeminiConfigured: boolean;
  serverDefaultOpenAIConfigured: boolean;
}

export interface AIProviderManagerSnapshot {
  isAuthenticated: boolean;
  uid: string | null;
  slots: Record<KeySlotId, EncryptedApiKeySlot | null>;
  routing: ProviderRoutingSettings;
  usage: AIUsageStats;
  diagnostics: AIConnectionDiagnostics;
  approachingDailyLimit: boolean;
  isDailyLimitReached: boolean;
  isSyncing: boolean;
}

const GUEST_ROUTING_KEY = 'smt_ai_routing_prefs_v1';
const GUEST_USAGE_KEY = 'smt_ai_guest_usage_v1';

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
          primaryProvider: ['gemini', 'openai', 'manual'].includes(parsed.primaryProvider)
            ? parsed.primaryProvider
            : 'gemini',
          manualProvider: parsed.manualProvider === 'openai' ? 'openai' : 'gemini',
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
    estimatedTokens: 0,
    estimatedCostUsd: 0
  };
}

export function getSlotProvider(slotId: KeySlotId): AIProviderType {
  return slotId.startsWith('openai_') ? 'openai' : 'gemini';
}

export function validateApiKeyFormat(
  provider: AIProviderType,
  rawKey: string
): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = (rawKey || '').trim();
  if (!cleaned) {
    return { valid: false, cleaned: '', error: 'لا يمكن حفظ مفتاح فارغ. يرجى إدخال المفتاح كاملاً.' };
  }
  if (/\s/.test(cleaned)) {
    return { valid: false, cleaned, error: 'المفتاح غير صالح لاحتوائه على مسافات أو أسطر فارغة.' };
  }
  if (provider === 'gemini') {
    if (!cleaned.startsWith('AIza') || cleaned.length < 24 || cleaned.length > 180) {
      return {
        valid: false,
        cleaned,
        error: 'صيغة مفتاح Gemini غير صالحة. يجب أن يبدأ المفتاح بـ AIza ولا يقل عن 24 حرفاً.'
      };
    }
    if (!/^[A-Za-z0-9_-]+$/.test(cleaned)) {
      return { valid: false, cleaned, error: 'مفتاح Gemini يحتوي على رموز غير مسموح بها.' };
    }
  } else {
    if (!cleaned.startsWith('sk-') || cleaned.length < 24 || cleaned.length > 260) {
      return {
        valid: false,
        cleaned,
        error: 'صيغة مفتاح OpenAI غير صالحة. يجب أن يبدأ المفتاح بـ sk- ولا يقل عن 24 حرفاً.'
      };
    }
    if (!/^[A-Za-z0-9._-]+$/.test(cleaned)) {
      return { valid: false, cleaned, error: 'مفتاح OpenAI يحتوي على رموز غير مسموح بها.' };
    }
  }
  return { valid: true, cleaned };
}

class AIProviderManager {
  private uid: string | null = null;
  private unsubProfile: Unsubscribe | null = null;
  private unsubKeys: Unsubscribe | null = null;
  private slots: Record<KeySlotId, EncryptedApiKeySlot | null> = {
    gemini_1: null,
    gemini_2: null,
    openai_1: null,
    openai_2: null
  };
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
      // Remove any legacy unsafe keys if ever existed
      try {
        localStorage.removeItem('smt_ai_api_key');
        localStorage.removeItem('gemini_api_key');
        localStorage.removeItem('openai_api_key');
      } catch {
        // ignore
      }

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
    this.slots = { gemini_1: null, gemini_2: null, openai_1: null, openai_2: null };

    if (!nextUid) {
      this.routing = getDefaultRouting();
      this.usage = getDefaultUsage();
      this.lastActiveProvider = '';
      this.lastConnectionError = '';
      this.lastTestedAt = '';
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
        handleFirestoreError(err, OperationType.GET, userPath);
      }
    );

    const keysPath = `users/${nextUid}/aiKeys`;
    const keysQuery = query(collection(db, 'users', nextUid, 'aiKeys'), limit(10));
    this.unsubKeys = onSnapshot(
      keysQuery,
      (snap) => {
        const nextSlots: Record<KeySlotId, EncryptedApiKeySlot | null> = {
          gemini_1: null,
          gemini_2: null,
          openai_1: null,
          openai_2: null
        };
        snap.docs.forEach((docSnap) => {
          const d = docSnap.data() as EncryptedApiKeySlot;
          if (['gemini_1', 'gemini_2', 'openai_1', 'openai_2'].includes(d.slotId)) {
            nextSlots[d.slotId] = d;
          }
        });
        this.slots = nextSlots;
        const gHas = Boolean(nextSlots.gemini_1 || nextSlots.gemini_2);
        const oHas = Boolean(nextSlots.openai_1 || nextSlots.openai_2);
        const anyValid = [nextSlots.gemini_1, nextSlots.gemini_2, nextSlots.openai_1, nextSlots.openai_2].some(
          (s) => s?.status === 'valid'
        );
        aiSettingsService.syncUserVaultAvailability(gHas, oHas, anyValid);
        this.notify();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, keysPath);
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
    if (targetProvider === 'openai' && !currentIsOpenAI) {
      aiSettingsService.setModel('gpt-4o-mini');
    } else if (targetProvider === 'gemini' && currentIsOpenAI) {
      aiSettingsService.setModel('gemini-4-hydrogen');
    }
  }

  public getSnapshot(): AIProviderManagerSnapshot {
    const geminiSlots = [this.slots.gemini_1, this.slots.gemini_2].filter(Boolean) as EncryptedApiKeySlot[];
    const openaiSlots = [this.slots.openai_1, this.slots.openai_2].filter(Boolean) as EncryptedApiKeySlot[];

    const geminiValidUser = geminiSlots.some((s) => s.status === 'valid');
    const openaiValidUser = openaiSlots.some((s) => s.status === 'valid');

    const limitVal = this.usage.dailyRequestLimit;
    const usedVal = this.usage.dailyRequestsUsed;
    const approaching = limitVal > 0 && usedVal < limitVal && usedVal / limitVal >= 0.8;
    const reached = limitVal > 0 && usedVal >= limitVal;

    return {
      isAuthenticated: Boolean(this.uid),
      uid: this.uid,
      slots: { ...this.slots },
      routing: { ...this.routing },
      usage: { ...this.usage },
      diagnostics: {
        lastActiveProvider: this.lastActiveProvider,
        lastConnectionError: this.lastConnectionError,
        lastTestedAt: this.lastTestedAt,
        geminiConnected: geminiValidUser || (!this.uid && this.serverDefaultGemini && aiSettingsService.getConfig().isValidated),
        openaiConnected: openaiValidUser || (!this.uid && this.serverDefaultOpenAI && aiSettingsService.getConfig().isValidated),
        geminiKeyCount: geminiSlots.length,
        openaiKeyCount: openaiSlots.length,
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

  private async requireToken(): Promise<string> {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('يرجى تسجيل الدخول بحساب Google أولاً لحفظ وإدارة مفاتيحك الخاصة بأمان.');
    }
    return user.getIdToken();
  }

  public async saveApiKey(
    slotId: KeySlotId,
    rawKey: string,
    runTest = true
  ): Promise<{ success: boolean; message: string; slot?: EncryptedApiKeySlot }> {
    const provider = getSlotProvider(slotId);
    const validation = validateApiKeyFormat(provider, rawKey);
    if (!validation.valid) {
      return { success: false, message: validation.error || 'المفتاح غير صالح.' };
    }

    const uid = auth.currentUser?.uid;
    if (!uid) {
      return {
        success: false,
        message: 'سجّل الدخول بحساب Google أولاً لحفظ مفاتيحك مشفّرة ومعزولة في حسابك الشخصي.'
      };
    }

    try {
      const token = await this.requireToken();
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

      const data = await response.json();
      if (!response.ok || !data.success) {
        return {
          success: false,
          message: data.error || 'تعذر تشفير وحفظ المفتاح على الخادم.'
        };
      }

      const nowIso = new Date().toISOString().slice(0, 40);
      const slotDoc: EncryptedApiKeySlot = {
        ownerId: uid,
        slotId,
        provider,
        maskedKey: String(data.maskedKey || '').slice(0, 40),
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

      const slotPath = `users/${uid}/aiKeys/${slotId}`;
      try {
        await setDoc(doc(db, 'users', uid, 'aiKeys', slotId), slotDoc);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, slotPath);
      }

      const profilePath = `users/${uid}`;
      const profileUpdate: Record<string, any> = {
        updatedAt: nowIso
      };
      if (slotDoc.lastTestedAt) profileUpdate.lastTestedAt = slotDoc.lastTestedAt;
      if (slotDoc.status === 'valid') {
        profileUpdate.lastActiveProvider = `${provider} (${slotId})`;
        profileUpdate.lastConnectionError = '';
      } else if (slotDoc.status === 'invalid' || slotDoc.status === 'quota_limited') {
        profileUpdate.lastConnectionError = (slotDoc.statusMessage || '').slice(0, 240);
      }
      try {
        await updateDoc(doc(db, 'users', uid), profileUpdate);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, profilePath);
      }

      return {
        success: slotDoc.status !== 'invalid',
        message:
          slotDoc.statusMessage ||
          (slotDoc.status === 'valid'
            ? `تم حفظ المفتاح المشفّر واختباره بنجاح (${slotDoc.maskedKey}).`
            : `تم تشفير وحفظ المفتاح (${slotDoc.maskedKey}).`),
        slot: slotDoc
      };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'حدث خطأ أثناء حفظ المفتاح.'
      };
    }
  }

  public async testApiKey(
    slotId: KeySlotId,
    candidateRawKey?: string
  ): Promise<{ success: boolean; status: KeySlotStatus; message: string }> {
    const provider = getSlotProvider(slotId);
    const existingSlot = this.slots[slotId];
    const uid = auth.currentUser?.uid;

    if (candidateRawKey !== undefined && candidateRawKey.trim().length > 0) {
      const check = validateApiKeyFormat(provider, candidateRawKey);
      if (!check.valid) {
        return {
          success: false,
          status: 'invalid',
          message: check.error || 'صيغة المفتاح غير صالحة.'
        };
      }
    } else if (!existingSlot) {
      return {
        success: false,
        status: 'untested',
        message: 'يرجى إدخال المفتاح أو حفظه أولاً قبل اختبار الاتصال.'
      };
    }

    if (!uid) {
      return {
        success: false,
        status: 'untested',
        message: 'يرجى تسجيل الدخول بحساب Google لاختبار المفاتيح الشخصية بأمان.'
      };
    }

    try {
      const token = await this.requireToken();
      const response = await fetch(resolveApiUrl('/api/ai-keys/test'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          slotId,
          provider,
          apiKey: candidateRawKey?.trim() || undefined,
          encryptedPayload: !candidateRawKey?.trim() ? existingSlot?.encryptedPayload : undefined
        })
      });

      const data = await response.json();
      const status: KeySlotStatus = ['valid', 'invalid', 'quota_limited', 'untested'].includes(data.status)
        ? data.status
        : data.valid
          ? 'valid'
          : 'invalid';
      const nowIso = new Date().toISOString().slice(0, 40);
      const message = String(data.message || data.error || 'انتهى الفحص.');

      if (existingSlot && !candidateRawKey?.trim()) {
        const slotPath = `users/${uid}/aiKeys/${slotId}`;
        try {
          await updateDoc(doc(db, 'users', uid, 'aiKeys', slotId), {
            status,
            statusMessage: message.slice(0, 240),
            lastTestedAt: nowIso,
            updatedAt: nowIso
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, slotPath);
        }
      }

      const profilePath = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          lastTestedAt: nowIso,
          lastActiveProvider: status === 'valid' ? `${provider} (${slotId})` : this.lastActiveProvider || '',
          lastConnectionError: status === 'valid' ? '' : message.slice(0, 240),
          updatedAt: nowIso
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, profilePath);
      }

      return {
        success: Boolean(data.valid),
        status,
        message
      };
    } catch (err: any) {
      return {
        success: false,
        status: 'invalid',
        message: err?.message || 'تعذر إجراء اختبار الاتصال بالخادم.'
      };
    }
  }

  public async deleteApiKey(slotId: KeySlotId): Promise<{ success: boolean; message: string }> {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      return { success: false, message: 'غير مسجل الدخول.' };
    }
    const slotPath = `users/${uid}/aiKeys/${slotId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'aiKeys', slotId));
      return { success: true, message: 'تم حذف المفتاح من حسابك نهائياً.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, slotPath);
    }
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
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          primaryProvider: next.primaryProvider,
          manualProvider: next.manualProvider,
          autoFallbackEnabled: next.autoFallbackEnabled,
          keyFallbackEnabled: next.keyFallbackEnabled,
          geminiKeyPriority: next.geminiKeyPriority,
          openaiKeyPriority: next.openaiKeyPriority,
          updatedAt: new Date().toISOString().slice(0, 40)
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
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
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          dailyRequestLimit: cleanLimit,
          updatedAt: new Date().toISOString().slice(0, 40)
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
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
      estimatedTokens: 0,
      estimatedCostUsd: 0
    };
    this.persistGuestUsage();
    this.notify();

    const uid = auth.currentUser?.uid;
    if (uid) {
      const path = `users/${uid}`;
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
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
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
        // ignore token fetch error and proceed cleanly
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

    // 1. Update slot statuses reported by ServerAIProviderManager (e.g. key 1 invalid/quota -> fell back to key 2)
    if (uid && Array.isArray(json.slotUpdates)) {
      for (const upd of json.slotUpdates) {
        if (
          upd &&
          ['gemini_1', 'gemini_2', 'openai_1', 'openai_2'].includes(upd.slotId) &&
          ['valid', 'invalid', 'quota_limited', 'untested'].includes(upd.status)
        ) {
          const existing = this.slots[upd.slotId as KeySlotId];
          if (existing) {
            const slotPath = `users/${uid}/aiKeys/${upd.slotId}`;
            try {
              await updateDoc(doc(db, 'users', uid, 'aiKeys', upd.slotId), {
                status: upd.status,
                statusMessage: String(upd.message || '').slice(0, 240),
                lastTestedAt: nowIso,
                updatedAt: nowIso
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.UPDATE, slotPath);
            }
          }
        }
      }
    }

    // 2. Record usage estimates & diagnostics
    const usedProvider: 'gemini' | 'openai' | null =
      json.provider === 'gemini' || json.provider === 'openai' ? json.provider : null;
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
        estimatedTokens: this.usage.estimatedTokens + tokensAdd,
        estimatedCostUsd: Number((this.usage.estimatedCostUsd + costAdd).toFixed(6))
      };
      this.usage = nextUsage;
      this.lastActiveProvider = `${usedProvider}${json.keySlotUsed ? ` (${json.keySlotUsed})` : ' (server)'}`;
      this.lastConnectionError = '';
      this.persistGuestUsage();
      this.notify();

      if (uid) {
        const userPath = `users/${uid}`;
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
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, userPath);
        }
      }
    } else if (!json.success && json.error) {
      this.lastConnectionError = String(json.error).slice(0, 240);
      this.notify();
      if (uid) {
        const userPath = `users/${uid}`;
        try {
          await updateDoc(doc(db, 'users', uid), {
            lastConnectionError: this.lastConnectionError,
            updatedAt: nowIso
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, userPath);
        }
      }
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

    const json = await res.json().catch(() => ({ success: false, error: 'تعذر قراءة استجابة الخادم.' }));
    await this.handleExecutionResponse(json).catch(() => {});
    return { ok: res.ok, status: res.status, json };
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

    const json = await res.json().catch(() => ({ success: false, error: 'تعذر قراءة استجابة المحادثة.' }));
    await this.handleExecutionResponse(json).catch(() => {});
    return { ok: res.ok, status: res.status, json };
  }
}

export const aiProviderManager = new AIProviderManager();
