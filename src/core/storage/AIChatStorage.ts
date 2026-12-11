import { dictionaryIndexedDB, STORE_AI_CHAT_SESSIONS } from './DictionaryIndexedDB';
import { AIModelId } from '../ai/AISettingsService';

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  kind: 'image' | 'document';
  sizeBytes: number;
  previewUrl?: string;
  base64?: string;
  extractedText?: string;
}

export interface AIChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  modelUsed?: string;
  attachments?: ChatAttachment[];
  interlinearTokens?: Array<{ english: string; arabic: string }>;
  isError?: boolean;
}

export interface AIChatSession {
  id: string;
  title: string;
  model: AIModelId;
  messages: AIChatMessage[];
  createdAt: number;
  updatedAt: number;
}

const FALLBACK_LS_KEY = 'smt_ai_chat_sessions_v1';

class AIChatStorage {
  public async getSessions(): Promise<AIChatSession[]> {
    const db = await dictionaryIndexedDB.getDatabase();
    if (db) {
      const fromIdb = await new Promise<AIChatSession[]>((resolve) => {
        try {
          const tx = db.transaction(STORE_AI_CHAT_SESSIONS, 'readonly');
          const req = tx.objectStore(STORE_AI_CHAT_SESSIONS).getAll();
          req.onsuccess = () => {
            const list = (req.result || []) as AIChatSession[];
            resolve(list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
          };
          req.onerror = () => resolve([]);
        } catch {
          resolve([]);
        }
      });
      if (fromIdb.length > 0) return fromIdb;
    }

    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(FALLBACK_LS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return [];
  }

  public async saveSession(session: AIChatSession): Promise<boolean> {
    // Strip ultra-heavy base64 from persisted attachments after a limit to keep storage fast
    const slimSession: AIChatSession = {
      ...session,
      messages: session.messages.slice(-60).map((msg) => ({
        ...msg,
        attachments: msg.attachments?.map((att) => ({
          id: att.id,
          name: att.name,
          mimeType: att.mimeType,
          kind: att.kind,
          sizeBytes: att.sizeBytes,
          extractedText: att.extractedText?.slice(0, 4000)
        }))
      }))
    };

    const db = await dictionaryIndexedDB.getDatabase();
    if (db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_AI_CHAT_SESSIONS, 'readwrite');
          tx.objectStore(STORE_AI_CHAT_SESSIONS).put(slimSession);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }

    if (typeof localStorage !== 'undefined') {
      try {
        const current = await this.getSessions();
        const merged = [slimSession, ...current.filter((s) => s.id !== slimSession.id)].slice(0, 12);
        localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(merged));
      } catch {
        // ignore storage limits
      }
    }
    return true;
  }

  public async deleteSession(id: string): Promise<void> {
    const db = await dictionaryIndexedDB.getDatabase();
    if (db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_AI_CHAT_SESSIONS, 'readwrite');
          tx.objectStore(STORE_AI_CHAT_SESSIONS).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(FALLBACK_LS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(parsed.filter((s: any) => s.id !== id)));
          }
        }
      } catch {
        // ignore
      }
    }
  }
}

export const aiChatStorage = new AIChatStorage();
