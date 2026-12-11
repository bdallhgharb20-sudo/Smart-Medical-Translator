import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { initializeApp, getApps, getApp, App as AdminApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export type KeySlotId = 'gemini_1' | 'gemini_2' | 'openai_1' | 'openai_2';
export type AIProviderType = 'gemini' | 'openai';
export type KeySlotStatus = 'untested' | 'valid' | 'invalid' | 'quota_limited' | 'needs_resave';

export interface DecodedFirebaseUser {
  uid: string;
  email?: string;
  emailVerified?: boolean;
}

export interface ClientEncryptedSlotInput {
  slotId: KeySlotId;
  provider: AIProviderType;
  encryptedPayload: string;
  status?: KeySlotStatus;
}

export interface ProviderRoutingConfig {
  primaryProvider: 'gemini' | 'openai' | 'manual';
  manualProvider: AIProviderType;
  autoFallbackEnabled: boolean;
  keyFallbackEnabled: boolean;
  geminiKeyPriority: 'key_1_first' | 'key_2_first';
  openaiKeyPriority: 'key_1_first' | 'key_2_first';
}

export interface ServerSlotUpdate {
  slotId: KeySlotId;
  status: KeySlotStatus;
  message: string;
}

let cachedAdminApp: AdminApp | null = null;
let ephemeralMasterKey: Buffer | null = null;

function readConfiguredProjectId(): string | null {
  try {
    const configPath = path.resolve('firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    const projectId = typeof parsed?.projectId === 'string' ? parsed.projectId.trim() : '';
    if (!projectId || projectId === 'remixed-project-id' || projectId === 'DEFAULT_GHP_PROJECT') {
      return null;
    }
    return projectId;
  } catch {
    return null;
  }
}

function getFirebaseAdminApp(): AdminApp | null {
  if (cachedAdminApp) return cachedAdminApp;
  const projectId = readConfiguredProjectId();
  if (!projectId) return null;
  try {
    cachedAdminApp = getApps().length > 0 ? getApp() : initializeApp({ projectId });
    return cachedAdminApp;
  } catch (err) {
    console.warn('[AI Vault] Firebase Admin initialization warning:', sanitizeSecretFromText(String(err)));
    return null;
  }
}

function getMasterEncryptionKey(): Buffer {
  const configuredSecret = (process.env.KEY_ENCRYPTION_SECRET || '').trim();
  if (configuredSecret) {
    return crypto.createHash('sha256').update(configuredSecret, 'utf8').digest();
  }
  if (!ephemeralMasterKey) {
    ephemeralMasterKey = crypto.randomBytes(32);
  }
  return ephemeralMasterKey;
}

export function isValidSlotId(slotId: unknown): slotId is KeySlotId {
  return slotId === 'gemini_1' || slotId === 'gemini_2' || slotId === 'openai_1' || slotId === 'openai_2';
}

export function getExpectedProviderForSlot(slotId: KeySlotId): AIProviderType {
  return slotId.startsWith('openai_') ? 'openai' : 'gemini';
}

export function validateApiKeyServer(
  provider: AIProviderType,
  rawKey: unknown
): { valid: boolean; cleaned: string; error?: string } {
  if (typeof rawKey !== 'string') {
    return { valid: false, cleaned: '', error: 'المفتاح مطلوب كنص صالح.' };
  }
  const cleaned = rawKey.trim();
  if (!cleaned) {
    return { valid: false, cleaned: '', error: 'لا يمكن حفظ مفتاح فارغ.' };
  }
  if (/\s/.test(cleaned)) {
    return { valid: false, cleaned: '', error: 'صيغة المفتاح غير صالحة لاحتوائه على مسافات.' };
  }
  if (provider === 'gemini') {
    if (!cleaned.startsWith('AIza') || cleaned.length < 24 || cleaned.length > 180 || !/^[A-Za-z0-9_-]+$/.test(cleaned)) {
      return {
        valid: false,
        cleaned: '',
        error: 'مفتاح Gemini غير صالح. يجب أن يبدأ بـ AIza ولا يقل عن 24 حرفاً.'
      };
    }
  } else {
    if (!cleaned.startsWith('sk-') || cleaned.length < 24 || cleaned.length > 260 || !/^[A-Za-z0-9._-]+$/.test(cleaned)) {
      return {
        valid: false,
        cleaned: '',
        error: 'مفتاح OpenAI غير صالح. يجب أن يبدأ بـ sk- ولا يقل عن 24 حرفاً.'
      };
    }
  }
  return { valid: true, cleaned };
}

export function maskApiKey(rawKey: string): string {
  const clean = (rawKey || '').trim();
  if (clean.length <= 10) {
    return '••••';
  }
  const prefixLen = clean.startsWith('sk-proj-') ? 7 : clean.startsWith('AIza') ? 6 : 4;
  const start = clean.slice(0, prefixLen);
  const end = clean.slice(-4);
  return `${start}••••${end}`;
}

export function fingerprintApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey.trim(), 'utf8').digest('hex').slice(0, 16);
}

export function encryptApiKey(plaintextKey: string, uid: string, slotId: KeySlotId): string {
  const key = getMasterEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`${uid}:${slotId}`, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(plaintextKey, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export type DecryptResult =
  | { ok: true; apiKey: string }
  | { ok: false; code: 'INVALID_PAYLOAD' | 'DECRYPT_MISMATCH' };

export function decryptApiKey(encryptedPayload: string, uid: string, slotId: KeySlotId): DecryptResult {
  if (typeof encryptedPayload !== 'string' || !encryptedPayload.startsWith('v1.')) {
    return { ok: false, code: 'INVALID_PAYLOAD' };
  }
  const parts = encryptedPayload.split('.');
  if (parts.length !== 4) {
    return { ok: false, code: 'INVALID_PAYLOAD' };
  }
  try {
    const [, ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const authTag = Buffer.from(tagB64, 'base64url');
    const ciphertext = Buffer.from(dataB64, 'base64url');

    if (iv.length !== 12 || authTag.length !== 16 || ciphertext.length === 0) {
      return { ok: false, code: 'INVALID_PAYLOAD' };
    }

    const key = getMasterEncryptionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.from(`${uid}:${slotId}`, 'utf8'));
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    if (!decrypted) {
      return { ok: false, code: 'DECRYPT_MISMATCH' };
    }
    return { ok: true, apiKey: decrypted };
  } catch {
    return { ok: false, code: 'DECRYPT_MISMATCH' };
  }
}

export function sanitizeSecretFromText(rawText: string, knownSecrets: string[] = []): string {
  let out = String(rawText || '');
  for (const secret of knownSecrets) {
    if (secret && secret.length >= 6) {
      out = out.split(secret).join('[REDACTED_KEY]');
    }
  }
  out = out
    .replace(/AIza[A-Za-z0-9_-]{12,}/g, '[REDACTED_GEMINI_KEY]')
    .replace(/sk-(?:proj-|svcacct-)?[A-Za-z0-9._-]{12,}/g, '[REDACTED_OPENAI_KEY]')
    .replace(/(?:ghp|gho|ghu|ghs)_[A-Za-z0-9_]{16,}/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/github_pat_[A-Za-z0-9_]{20,}/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/Bearer\s+[A-Za-z0-9._-]{16,}/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/key=[A-Za-z0-9_-]{12,}/gi, 'key=[REDACTED_KEY]');
  return out;
}

export async function verifyFirebaseBearerToken(authHeader?: string): Promise<DecodedFirebaseUser> {
  if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    const err: any = new Error('AUTH_REQUIRED');
    err.status = 401;
    throw err;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    const err: any = new Error('AUTH_REQUIRED');
    err.status = 401;
    throw err;
  }

  const adminApp = getFirebaseAdminApp();
  if (!adminApp) {
    const err: any = new Error('FIREBASE_NOT_CONFIGURED');
    err.status = 503;
    throw err;
  }

  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: decoded.email_verified
    };
  } catch {
    const err: any = new Error('INVALID_AUTH_TOKEN');
    err.status = 401;
    throw err;
  }
}

// Sliding-window in-memory rate limiter
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(
  bucketKey: string,
  maxRequests = 40,
  windowMs = 60_000
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const timestamps = (rateBuckets.get(bucketKey) || []).filter((ts) => ts > cutoff);

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0] || now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(bucketKey, timestamps);
    return { allowed: false, retryAfterSeconds };
  }

  timestamps.push(now);
  rateBuckets.set(bucketKey, timestamps);

  if (rateBuckets.size > 2000) {
    // Prune stale buckets periodically
    for (const [k, arr] of rateBuckets.entries()) {
      if (arr.length === 0 || arr[arr.length - 1] <= cutoff) {
        rateBuckets.delete(k);
      }
    }
  }

  return { allowed: true, retryAfterSeconds: 0 };
}
