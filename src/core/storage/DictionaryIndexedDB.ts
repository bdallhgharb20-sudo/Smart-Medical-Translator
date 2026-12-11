import { DictionaryTerm, MedicalDomain } from '../../types';
import { INITIAL_MEDICAL_DICTIONARY } from '../dictionary/medicalDictionaryData';

export interface IndexedDBStats {
  isSupported: boolean;
  isOpen: boolean;
  termsCount: number;
  favoritesCount: number;
  domainsCount: number;
  lastSynced: string;
  storageEngine: string;
}

const DB_NAME = 'SmartMedicalTranslator_DB';
const DB_VERSION = 2;
const STORE_TERMS = 'medical_terms';
const STORE_METADATA = 'dictionary_metadata';
export const STORE_DOCUMENT_JOBS = 'document_jobs';
export const STORE_DOCUMENT_PAGES = 'document_pages';
export const STORE_AI_CHAT_SESSIONS = 'ai_chat_sessions';

class DictionaryIndexedDB {
  private db: IDBDatabase | null = null;
  private initPromise: Promise<boolean> | null = null;
  private isSupported: boolean = typeof window !== 'undefined' && 'indexedDB' in window;

  constructor() {
    if (this.isSupported) {
      this.initDB();
    }
  }

  public async initDB(): Promise<boolean> {
    if (!this.isSupported) {
      console.warn('IndexedDB is not supported in this browser environment. Falling back to in-memory/localStorage cache.');
      return false;
    }

    if (this.db) return true;
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise((resolve) => {
      try {
        const request = window.indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
          const db = (event.target as IDBOpenDBRequest).result;

          // 1. Create medical_terms store with rich indexes
          if (!db.objectStoreNames.contains(STORE_TERMS)) {
            const termStore = db.createObjectStore(STORE_TERMS, { keyPath: 'id' });
            termStore.createIndex('english', 'english', { unique: false });
            termStore.createIndex('arabic', 'arabic', { unique: false });
            termStore.createIndex('domain', 'domain', { unique: false });
            termStore.createIndex('isFavorite', 'isFavorite', { unique: false });
          }

          // 2. Create dictionary_metadata store
          if (!db.objectStoreNames.contains(STORE_METADATA)) {
            db.createObjectStore(STORE_METADATA, { keyPath: 'key' });
          }

          // 3. Create document_jobs store (500-page PDF batch persistence)
          if (!db.objectStoreNames.contains(STORE_DOCUMENT_JOBS)) {
            const jobStore = db.createObjectStore(STORE_DOCUMENT_JOBS, { keyPath: 'jobId' });
            jobStore.createIndex('updatedAt', 'updatedAt', { unique: false });
          }

          // 4. Create document_pages store (per-page indexed persistence)
          if (!db.objectStoreNames.contains(STORE_DOCUMENT_PAGES)) {
            const pageStore = db.createObjectStore(STORE_DOCUMENT_PAGES, { keyPath: 'key' });
            pageStore.createIndex('jobId', 'jobId', { unique: false });
            pageStore.createIndex('pageNumber', 'pageNumber', { unique: false });
          }

          // 5. Create ai_chat_sessions store (persistent specialized chat history)
          if (!db.objectStoreNames.contains(STORE_AI_CHAT_SESSIONS)) {
            const chatStore = db.createObjectStore(STORE_AI_CHAT_SESSIONS, { keyPath: 'id' });
            chatStore.createIndex('updatedAt', 'updatedAt', { unique: false });
          }
        };

        request.onsuccess = async (event) => {
          this.db = (event.target as IDBOpenDBRequest).result;
          
          // Seed database if empty
          await this.ensureSeedData();
          resolve(true);
        };

        request.onerror = (event) => {
          console.error('IndexedDB open error:', event);
          this.db = null;
          resolve(false);
        };
      } catch (err) {
        console.error('Failed to initialize IndexedDB:', err);
        resolve(false);
      }
    });

    return this.initPromise;
  }

  public async getDatabase(): Promise<IDBDatabase | null> {
    if (!this.isSupported) return null;
    if (!this.db) {
      await this.initDB();
    }
    return this.db;
  }

  private async ensureSeedData(): Promise<void> {
    if (!this.db) return;

    const count = await this.countTerms();
    if (count === 0) {
      console.log(`[IndexedDB] Seeding ${INITIAL_MEDICAL_DICTIONARY.length} terms across 15 medical specialties...`);
      await this.bulkInsertTerms(INITIAL_MEDICAL_DICTIONARY);
      await this.setMetadata('last_synced', new Date().toISOString());
      await this.setMetadata('version', '1.0');
      await this.setMetadata('seeded_count', INITIAL_MEDICAL_DICTIONARY.length.toString());
      console.log('[IndexedDB] Seeding completed successfully. Offline dictionary is now ready in IndexedDB.');
    }
  }

  public async countTerms(): Promise<number> {
    if (!this.db) await this.initDB();
    if (!this.db) return 0;

    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_TERMS, 'readonly');
        const store = tx.objectStore(STORE_TERMS);
        const req = store.count();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(0);
      } catch {
        resolve(0);
      }
    });
  }

  public async getAllTerms(): Promise<DictionaryTerm[]> {
    if (!this.db) await this.initDB();
    if (!this.db) return INITIAL_MEDICAL_DICTIONARY;

    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_TERMS, 'readonly');
        const store = tx.objectStore(STORE_TERMS);
        const req = store.getAll();

        req.onsuccess = () => {
          if (req.result && req.result.length > 0) {
            resolve(req.result);
          } else {
            resolve(INITIAL_MEDICAL_DICTIONARY);
          }
        };

        req.onerror = () => {
          resolve(INITIAL_MEDICAL_DICTIONARY);
        };
      } catch {
        resolve(INITIAL_MEDICAL_DICTIONARY);
      }
    });
  }

  public async bulkInsertTerms(terms: DictionaryTerm[]): Promise<boolean> {
    if (!this.db) await this.initDB();
    if (!this.db) return false;

    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_TERMS, 'readwrite');
        const store = tx.objectStore(STORE_TERMS);

        terms.forEach((term) => {
          store.put(term);
        });

        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  public async upsertTerm(term: DictionaryTerm): Promise<boolean> {
    if (!this.db) await this.initDB();
    if (!this.db) return false;

    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_TERMS, 'readwrite');
        const store = tx.objectStore(STORE_TERMS);
        const req = store.put(term);

        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  public async removeTermsBySource(source: string): Promise<boolean> {
    if (!source) return false;
    if (!this.db) await this.initDB();
    if (!this.db) return false;

    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_TERMS, 'readwrite');
        const store = tx.objectStore(STORE_TERMS);
        const cursorReq = store.openCursor();

        cursorReq.onsuccess = (event) => {
          const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
          if (!cursor) return;
          const val = cursor.value as DictionaryTerm;
          if (val && typeof val.id === 'string' && val.id.startsWith('custom-') && val.source === source) {
            cursor.delete();
          }
          cursor.continue();
        };

        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  public async toggleFavorite(id: string): Promise<boolean> {
    if (!this.db) await this.initDB();
    if (!this.db) return false;

    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_TERMS, 'readwrite');
        const store = tx.objectStore(STORE_TERMS);
        const getReq = store.get(id);

        getReq.onsuccess = () => {
          const item: DictionaryTerm | undefined = getReq.result;
          if (item) {
            item.isFavorite = !item.isFavorite;
            const putReq = store.put(item);
            putReq.onsuccess = () => resolve(true);
            putReq.onerror = () => resolve(false);
          } else {
            resolve(false);
          }
        };

        getReq.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  public async getFavorites(): Promise<DictionaryTerm[]> {
    if (!this.db) await this.initDB();
    if (!this.db) return [];

    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_TERMS, 'readonly');
        const store = tx.objectStore(STORE_TERMS);
        const index = store.index('isFavorite');
        // In IndexedDB, booleans can be queried with IDBKeyRange.only(true)
        const req = index.getAll(IDBKeyRange.only(true));

        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => {
          // Fallback to manual filter
          this.getAllTerms().then(all => resolve(all.filter(t => t.isFavorite)));
        };
      } catch {
        this.getAllTerms().then(all => resolve(all.filter(t => t.isFavorite)));
      }
    });
  }

  public async getTermsByDomain(domain: MedicalDomain): Promise<DictionaryTerm[]> {
    if (!this.db) await this.initDB();
    if (!this.db) return INITIAL_MEDICAL_DICTIONARY.filter(t => t.domain === domain);

    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_TERMS, 'readonly');
        const store = tx.objectStore(STORE_TERMS);
        const index = store.index('domain');
        const req = index.getAll(IDBKeyRange.only(domain));

        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve(INITIAL_MEDICAL_DICTIONARY.filter(t => t.domain === domain));
      } catch {
        resolve(INITIAL_MEDICAL_DICTIONARY.filter(t => t.domain === domain));
      }
    });
  }

  public async setMetadata(key: string, value: string): Promise<void> {
    if (!this.db) return;
    try {
      const tx = this.db.transaction(STORE_METADATA, 'readwrite');
      tx.objectStore(STORE_METADATA).put({ key, value });
    } catch (e) {
      console.warn('Failed to set metadata:', e);
    }
  }

  public async getMetadata(key: string): Promise<string | null> {
    if (!this.db) return null;
    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_METADATA, 'readonly');
        const req = tx.objectStore(STORE_METADATA).get(key);
        req.onsuccess = () => resolve(req.result ? req.result.value : null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  public async getStats(): Promise<IndexedDBStats> {
    if (!this.isSupported) {
      return {
        isSupported: false,
        isOpen: false,
        termsCount: INITIAL_MEDICAL_DICTIONARY.length,
        favoritesCount: 0,
        domainsCount: 15,
        lastSynced: 'ذاكرة الجلسة (Memory)',
        storageEngine: 'In-Memory Fallback'
      };
    }

    const all = await this.getAllTerms();
    const favs = all.filter(t => t.isFavorite).length;
    const domains = new Set(all.map(t => t.domain)).size;
    const lastSynced = await this.getMetadata('last_synced') || 'جاهز ومحدث';

    return {
      isSupported: true,
      isOpen: this.db !== null,
      termsCount: all.length,
      favoritesCount: favs,
      domainsCount: domains,
      lastSynced,
      storageEngine: 'IndexedDB (Client Storage API)'
    };
  }

  public async resetAndReseed(): Promise<boolean> {
    if (!this.db) await this.initDB();
    if (!this.db) return false;

    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(STORE_TERMS, 'readwrite');
        const store = tx.objectStore(STORE_TERMS);
        store.clear();

        INITIAL_MEDICAL_DICTIONARY.forEach(term => {
          store.put(term);
        });

        tx.oncomplete = () => {
          this.setMetadata('last_synced', new Date().toISOString());
          resolve(true);
        };
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }
}

export const dictionaryIndexedDB = new DictionaryIndexedDB();
