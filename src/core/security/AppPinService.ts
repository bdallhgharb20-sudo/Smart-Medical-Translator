const APP_PIN_STORAGE_KEY = 'smt_app_pin_v1';

export interface StoredPinRecord {
  enabled: boolean;
  salt: string;
  hash: string;
  updatedAt: string;
}

function fallbackDeterministicHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i << 1);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  const payload = `smt-pin:${salt}:${pin}`;
  try {
    if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle && typeof TextEncoder !== 'undefined') {
      const encoded = new TextEncoder().encode(payload);
      const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below when SubtleCrypto is unavailable
  }
  return `fb_${fallbackDeterministicHash(payload)}`;
}

function generateSalt(): string {
  try {
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(12);
      globalThis.crypto.getRandomValues(bytes);
      return Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function readStoredPinRecord(): StoredPinRecord | null {
  let raw: string | null = null;
  try {
    if (typeof localStorage !== 'undefined') {
      raw = localStorage.getItem(APP_PIN_STORAGE_KEY);
    }
  } catch {
    raw = null;
  }

  if (!raw && typeof window !== 'undefined') {
    try {
      const nativeVal = (window as any).AndroidNative?.loadAppSetting?.(APP_PIN_STORAGE_KEY);
      if (typeof nativeVal === 'string' && nativeVal.trim().startsWith('{')) {
        raw = nativeVal;
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(APP_PIN_STORAGE_KEY, raw);
        }
      }
    } catch {
      // ignore
    }
  }

  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.enabled === 'boolean' && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return {
        enabled: parsed.enabled,
        salt: parsed.salt,
        hash: parsed.hash,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : ''
      };
    }
  } catch {
    // ignore malformed json
  }
  return null;
}

function writeStoredPinRecord(rec: StoredPinRecord | null): void {
  const serialized = rec ? JSON.stringify(rec) : '';
  try {
    if (typeof localStorage !== 'undefined') {
      if (rec) {
        localStorage.setItem(APP_PIN_STORAGE_KEY, serialized);
      } else {
        localStorage.removeItem(APP_PIN_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }

  try {
    if (typeof window !== 'undefined') {
      (window as any).AndroidNative?.saveAppSetting?.(APP_PIN_STORAGE_KEY, serialized);
    }
  } catch {
    // ignore native bridge errors
  }
}

export function validatePinFormat(rawPin: string): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = String(rawPin || '').trim();
  if (cleaned.length < 4 || cleaned.length > 16) {
    return {
      valid: false,
      cleaned,
      error: 'يجب أن يتكون رمز الدخول من 4 إلى 16 حرفاً أو رقماً.'
    };
  }
  if (/\s/.test(cleaned)) {
    return {
      valid: false,
      cleaned,
      error: 'رمز الدخول لا يجب أن يحتوي على مسافات.'
    };
  }
  return { valid: true, cleaned };
}

class AppPinService {
  private unlockedInSession = false;

  public isPinEnabled(): boolean {
    const rec = readStoredPinRecord();
    return Boolean(rec && rec.enabled && rec.hash);
  }

  public shouldShowLockScreen(): boolean {
    return this.isPinEnabled() && !this.unlockedInSession;
  }

  public lockNow(): void {
    if (this.isPinEnabled()) {
      this.unlockedInSession = false;
    }
  }

  public resetSessionForTesting(): void {
    this.unlockedInSession = false;
  }

  public async setPin(rawPin: string): Promise<{ success: boolean; message: string }> {
    const check = validatePinFormat(rawPin);
    if (!check.valid) {
      return { success: false, message: check.error || 'صيغة رمز الدخول غير صالحة.' };
    }

    const salt = generateSalt();
    const hash = await hashPinWithSalt(check.cleaned, salt);
    writeStoredPinRecord({
      enabled: true,
      salt,
      hash,
      updatedAt: new Date().toISOString()
    });
    this.unlockedInSession = true;
    return {
      success: true,
      message: 'تم تفعيل قفل التطبيق برمز الدخول بنجاح.'
    };
  }

  public async verifyPin(rawPin: string): Promise<{ valid: boolean; message: string }> {
    const rec = readStoredPinRecord();
    if (!rec || !rec.enabled || !rec.hash) {
      this.unlockedInSession = true;
      return { valid: true, message: 'قفل التطبيق غير مفعّل.' };
    }
    const cleaned = String(rawPin || '').trim();
    if (!cleaned) {
      return { valid: false, message: 'يرجى إدخال رمز الدخول.' };
    }
    const computed = await hashPinWithSalt(cleaned, rec.salt);
    if (computed === rec.hash) {
      this.unlockedInSession = true;
      return { valid: true, message: 'تم فتح قفل التطبيق بنجاح.' };
    }
    return { valid: false, message: 'رمز الدخول غير صحيح. حاول مرة أخرى.' };
  }

  public async disablePin(currentPin?: string): Promise<{ success: boolean; message: string }> {
    if (!this.isPinEnabled()) {
      writeStoredPinRecord(null);
      this.unlockedInSession = true;
      return { success: true, message: 'تم تعطيل قفل التطبيق.' };
    }

    if (currentPin !== undefined) {
      const check = await this.verifyPin(currentPin);
      if (!check.valid) {
        return { success: false, message: check.message };
      }
    }

    writeStoredPinRecord(null);
    this.unlockedInSession = true;
    return { success: true, message: 'تم إلغاء قفل التطبيق برمز الدخول.' };
  }
}

export const appPinService = new AppPinService();
