import {
  dictionaryIndexedDB,
  STORE_DOCUMENT_JOBS,
  STORE_DOCUMENT_PAGES
} from './DictionaryIndexedDB';
import { ImageAnnotationBox } from '../../types';
import { OCRWordResult } from '../ocr/RealOCRService';
import { SentenceTranslationResult, WordTranslationToken } from '../translation/MedicalTranslationEngine';
import { PlacedCallout } from '../layout/TranslationLayoutEngine';

export interface StoredDocumentJob {
  jobId: string;
  fileName: string;
  fileType: 'pdf' | 'docx' | 'text';
  totalPages: number;
  completedPages: number;
  batchSize: number;
  status: 'in_progress' | 'paused' | 'completed';
  createdAt: number;
  updatedAt: number;
}

export interface StoredDocumentPage {
  key: string; // `${jobId}::${pageNumber}`
  jobId: string;
  pageNumber: number;
  originalText: string;
  translatedText: string;
  explanation: string;
  isTranslated: boolean;
  sentences?: SentenceTranslationResult[];
  wordTokens?: WordTranslationToken[];
  placedCallouts?: PlacedCallout[];
  imageDataUrl?: string;
  renderWidth?: number;
  renderHeight?: number;
  vectorWords?: OCRWordResult[];
  arabicBoxes?: Array<{ x: number; y: number; width: number; height: number }>;
  isArabicPage?: boolean;
  diagramScanned?: boolean;
  annotations?: ImageAnnotationBox[];
  updatedAt: number;
}

class LargeDocumentBatchDB {
  public async saveJob(job: StoredDocumentJob): Promise<boolean> {
    const db = await dictionaryIndexedDB.getDatabase();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_DOCUMENT_JOBS, 'readwrite');
        tx.objectStore(STORE_DOCUMENT_JOBS).put(job);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  public async getJob(jobId: string): Promise<StoredDocumentJob | null> {
    const db = await dictionaryIndexedDB.getDatabase();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_DOCUMENT_JOBS, 'readonly');
        const req = tx.objectStore(STORE_DOCUMENT_JOBS).get(jobId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  public async getAllJobs(): Promise<StoredDocumentJob[]> {
    const db = await dictionaryIndexedDB.getDatabase();
    if (!db) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_DOCUMENT_JOBS, 'readonly');
        const req = tx.objectStore(STORE_DOCUMENT_JOBS).getAll();
        req.onsuccess = () => {
          const list = (req.result || []) as StoredDocumentJob[];
          resolve(list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  public async getLatestSavedJob(): Promise<StoredDocumentJob | null> {
    const all = await this.getAllJobs();
    return all[0] || null;
  }

  public async savePagesBatch(jobId: string, pages: Array<Omit<StoredDocumentPage, 'key' | 'jobId' | 'updatedAt'>>): Promise<boolean> {
    const db = await dictionaryIndexedDB.getDatabase();
    if (!db || pages.length === 0) return false;
    const now = Date.now();
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_DOCUMENT_PAGES, 'readwrite');
        const store = tx.objectStore(STORE_DOCUMENT_PAGES);
        for (const p of pages) {
          const record: StoredDocumentPage = {
            ...p,
            key: `${jobId}::${p.pageNumber}`,
            jobId,
            updatedAt: now
          };
          store.put(record);
        }
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  public async getPage(jobId: string, pageNumber: number): Promise<StoredDocumentPage | null> {
    const db = await dictionaryIndexedDB.getDatabase();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_DOCUMENT_PAGES, 'readonly');
        const req = tx.objectStore(STORE_DOCUMENT_PAGES).get(`${jobId}::${pageNumber}`);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  public async getAllJobPages(jobId: string): Promise<StoredDocumentPage[]> {
    const db = await dictionaryIndexedDB.getDatabase();
    if (!db) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_DOCUMENT_PAGES, 'readonly');
        const index = tx.objectStore(STORE_DOCUMENT_PAGES).index('jobId');
        const req = index.getAll(IDBKeyRange.only(jobId));
        req.onsuccess = () => {
          const list = (req.result || []) as StoredDocumentPage[];
          resolve(list.sort((a, b) => a.pageNumber - b.pageNumber));
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  public async deleteJob(jobId: string): Promise<boolean> {
    const db = await dictionaryIndexedDB.getDatabase();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction([STORE_DOCUMENT_JOBS, STORE_DOCUMENT_PAGES], 'readwrite');
        tx.objectStore(STORE_DOCUMENT_JOBS).delete(jobId);
        const pageStore = tx.objectStore(STORE_DOCUMENT_PAGES);
        const index = pageStore.index('jobId');
        const cursorReq = index.openCursor(IDBKeyRange.only(jobId));
        cursorReq.onsuccess = (ev) => {
          const cursor = (ev.target as IDBRequest<IDBCursorWithValue | null>).result;
          if (!cursor) return;
          cursor.delete();
          cursor.continue();
        };
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }
}

export const largeDocumentBatchDB = new LargeDocumentBatchDB();
