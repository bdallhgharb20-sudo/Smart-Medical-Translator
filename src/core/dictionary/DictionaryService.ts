import { DictionaryTerm, MedicalDomain } from '../../types';
import { INITIAL_MEDICAL_DICTIONARY } from './medicalDictionaryData';
import { OXFORD_COMPREHENSIVE_LEXICON } from './oxfordComprehensiveLexicon';
import { dictionaryIndexedDB, IndexedDBStats } from '../storage/DictionaryIndexedDB';

const OXFORD_SEED_TERMS: DictionaryTerm[] = (() => {
  const medicalKeys = new Set(INITIAL_MEDICAL_DICTIONARY.map((t) => t.english.trim().toLowerCase()));
  const list: DictionaryTerm[] = [];
  let idx = 1;
  for (const [key, entry] of Object.entries(OXFORD_COMPREHENSIVE_LEXICON)) {
    const cleanKey = key.trim().replace(/_/g, ' ');
    if (!cleanKey || !entry?.arabic || medicalKeys.has(cleanKey.toLowerCase())) continue;
    list.push({
      id: `oxf-${idx++}`,
      english: cleanKey,
      arabic: entry.arabic,
      definition: entry.definition || `مدخل قاموس أكسفورد الشامل (${entry.domain}): ${cleanKey} ➔ ${entry.arabic}`,
      domain: entry.domain || 'أكسفورد عام',
      source: 'Oxford English-Arabic Dictionary',
      isFavorite: false
    });
  }
  return list;
})();

const BASE_COMBINED_DICTIONARY: DictionaryTerm[] = [...INITIAL_MEDICAL_DICTIONARY, ...OXFORD_SEED_TERMS];

class DictionaryService {
  private terms: DictionaryTerm[] = [];
  private favoritesSet: Set<string> = new Set();
  private listeners: (() => void)[] = [];
  private isIndexedDBReady: boolean = false;
  private idCounter: number = 0;

  private customDomains: Set<string> = new Set();

  constructor() {
    this.loadDictionary();
    this.initIndexedDBSync();
  }

  private loadDictionary() {
    // Fast initial synchronous load from local state/localStorage
    if (typeof localStorage !== 'undefined') {
      try {
        const savedFavs = localStorage.getItem('smt_dict_favs');
        if (savedFavs) {
          const arr = JSON.parse(savedFavs);
          this.favoritesSet = new Set(arr);
        }
        const savedCustomDomains = localStorage.getItem('smt_custom_domains');
        if (savedCustomDomains) {
          const doms: string[] = JSON.parse(savedCustomDomains);
          this.customDomains = new Set(doms);
        }
        const savedCustom = localStorage.getItem('smt_dict_custom');
        const customTerms: DictionaryTerm[] = savedCustom ? JSON.parse(savedCustom) : [];
        this.terms = [...BASE_COMBINED_DICTIONARY, ...customTerms].map(t => ({
          ...t,
          isFavorite: this.favoritesSet.has(t.id)
        }));
      } catch {
        this.terms = [...BASE_COMBINED_DICTIONARY];
      }
    } else {
      this.terms = [...BASE_COMBINED_DICTIONARY];
    }
  }

  private async initIndexedDBSync() {
    try {
      const ready = await dictionaryIndexedDB.initDB();
      this.isIndexedDBReady = ready;
      if (ready) {
        // Sync any custom terms from IndexedDB into memory
        const dbTerms = await dictionaryIndexedDB.getAllTerms();
        if (dbTerms && dbTerms.length > 0) {
          // Merge with any newer terms
          const map = new Map<string, DictionaryTerm>();
          this.terms.forEach(t => map.set(t.id, t));
          dbTerms.forEach(t => map.set(t.id, {
            ...t,
            isFavorite: this.favoritesSet.has(t.id) || t.isFavorite
          }));
          this.terms = Array.from(map.values());
          this.notify();
        }
      }
    } catch (err) {
      console.warn('IndexedDB sync error in DictionaryService:', err);
    }
  }

  public getAllTerms(): DictionaryTerm[] {
    return this.terms;
  }

  public getFavorites(): DictionaryTerm[] {
    return this.terms.filter(t => t.isFavorite);
  }

  public toggleFavorite(id: string): boolean {
    const term = this.terms.find(t => t.id === id);
    if (!term) return false;
    term.isFavorite = !term.isFavorite;

    if (term.isFavorite) {
      this.favoritesSet.add(id);
    } else {
      this.favoritesSet.delete(id);
    }

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('smt_dict_favs', JSON.stringify(Array.from(this.favoritesSet)));
    }

    // Persist to IndexedDB asynchronously
    if (this.isIndexedDBReady) {
      dictionaryIndexedDB.toggleFavorite(id).catch(e => console.warn('IDB favorite error:', e));
    }

    this.notify();
    return term.isFavorite;
  }

  public addCustomTerm(newTerm: Omit<DictionaryTerm, 'id' | 'isFavorite'>): DictionaryTerm {
    const cleanEn = (newTerm.english || '').trim().toLowerCase();
    const existing = this.terms.find(
      (t) => t.english.trim().toLowerCase() === cleanEn && (!newTerm.source || t.source === newTerm.source)
    );
    if (existing) {
      return existing;
    }

    const term: DictionaryTerm = {
      ...newTerm,
      id: `custom-${Date.now()}-${++this.idCounter}`,
      isFavorite: false
    };
    this.terms.push(term);

    if (typeof localStorage !== 'undefined') {
      const customOnly = this.terms.filter(t => t.id.startsWith('custom-'));
      localStorage.setItem('smt_dict_custom', JSON.stringify(customOnly));
    }

    // Persist to IndexedDB for offline durability
    if (this.isIndexedDBReady) {
      dictionaryIndexedDB.upsertTerm(term).catch(e => console.warn('IDB insert error:', e));
    }

    this.notify();
    return term;
  }

  public async bulkAddTerms(
    newTerms: Omit<DictionaryTerm, 'id' | 'isFavorite'>[],
    sourceLabel: string = 'GitHub Medical Dictionary'
  ): Promise<{ addedCount: number; updatedCount: number; totalCount: number }> {
    if (!Array.isArray(newTerms) || newTerms.length === 0) {
      return { addedCount: 0, updatedCount: 0, totalCount: this.terms.length };
    }

    const existingMap = new Map<string, number>();
    this.terms.forEach((t, index) => {
      existingMap.set(t.english.trim().toLowerCase(), index);
    });

    const toPersist: DictionaryTerm[] = [];
    let addedCount = 0;
    let updatedCount = 0;

    for (const item of newTerms) {
      const cleanEn = (item.english || '').trim();
      const cleanAr = (item.arabic || '').trim();
      if (!cleanEn || !cleanAr) continue;

      const key = cleanEn.toLowerCase();
      const existingIdx = existingMap.get(key);

      if (existingIdx !== undefined) {
        const current = this.terms[existingIdx];
        // Upgrade/enrich custom terms or store GitHub override if different
        if (current.id.startsWith('custom-') || current.source === sourceLabel) {
          const updated: DictionaryTerm = {
            ...current,
            arabic: cleanAr,
            definition: item.definition || current.definition,
            domain: item.domain || current.domain,
            abbreviations: item.abbreviations || current.abbreviations,
            synonyms: item.synonyms || current.synonyms,
            examples: item.examples || current.examples,
            source: sourceLabel
          };
          this.terms[existingIdx] = updated;
          toPersist.push(updated);
          updatedCount++;
        }
        continue;
      }

      const created: DictionaryTerm = {
        ...item,
        english: cleanEn,
        arabic: cleanAr,
        definition: item.definition || `ترجمة مصطلح طبي مستورد من ${sourceLabel}`,
        domain: item.domain || 'طبي عام',
        source: item.source || sourceLabel,
        id: `custom-gh-${Date.now()}-${++this.idCounter}`,
        isFavorite: false
      };

      existingMap.set(key, this.terms.length);
      this.terms.push(created);
      toPersist.push(created);
      addedCount++;
    }

    if (toPersist.length > 0) {
      if (typeof localStorage !== 'undefined') {
        try {
          const customOnly = this.terms.filter(t => t.id.startsWith('custom-'));
          // Guard localStorage 5MB quota: keep primary storage in IndexedDB if huge
          const serialized = JSON.stringify(customOnly);
          if (serialized.length < 2_500_000) {
            localStorage.setItem('smt_dict_custom', serialized);
          }
        } catch (lsErr) {
          console.warn('localStorage quota warning during GitHub bulk dict import (saved in IndexedDB):', lsErr);
        }
      }

      try {
        await dictionaryIndexedDB.initDB();
        await dictionaryIndexedDB.bulkInsertTerms(toPersist);
        await dictionaryIndexedDB.setMetadata('last_synced', new Date().toISOString());
        await dictionaryIndexedDB.setMetadata('github_last_count', String(toPersist.length));
      } catch (idbErr) {
        console.warn('IndexedDB bulk insert warning:', idbErr);
      }

      this.notify();
    }

    return {
      addedCount,
      updatedCount,
      totalCount: this.terms.length
    };
  }

  public removeTermsBySource(source: string): number {
    if (!source) return 0;
    const before = this.terms.length;
    this.terms = this.terms.filter((t) => !(t.id.startsWith('custom-') && t.source === source));
    const removed = before - this.terms.length;

    if (removed > 0) {
      if (typeof localStorage !== 'undefined') {
        const customOnly = this.terms.filter(t => t.id.startsWith('custom-'));
        localStorage.setItem('smt_dict_custom', JSON.stringify(customOnly));
      }
      if (this.isIndexedDBReady) {
        dictionaryIndexedDB.removeTermsBySource(source).catch(e => console.warn('IDB delete by source error:', e));
      }
      this.notify();
    }
    return removed;
  }

  public getCustomDomains(): string[] {
    return Array.from(this.customDomains);
  }

  public getAllDomains(): string[] {
    const set = new Set<string>();
    // Add all static built-in domains
    this.terms.forEach(t => {
      if (t.domain) set.add(t.domain);
    });
    // Add custom domains
    this.customDomains.forEach(d => set.add(d));
    return Array.from(set);
  }

  public addCustomDomain(domainName: string): boolean {
    const trimmed = domainName.trim();
    if (!trimmed) return false;
    this.customDomains.add(trimmed);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('smt_custom_domains', JSON.stringify(Array.from(this.customDomains)));
    }
    this.notify();
    return true;
  }

  public removeCustomDomain(domainName: string): boolean {
    const deleted = this.customDomains.delete(domainName);
    if (deleted && typeof localStorage !== 'undefined') {
      localStorage.setItem('smt_custom_domains', JSON.stringify(Array.from(this.customDomains)));
    }
    this.notify();
    return deleted;
  }

  public getTerms(): DictionaryTerm[] {
    return this.terms;
  }

  public search(query: string, domain?: MedicalDomain): DictionaryTerm[] {
    let results = this.terms;
    if (domain) {
      results = results.filter(t => t.domain === domain);
    }
    if (!query.trim()) {
      return results;
    }

    const clean = query.trim().toLowerCase();
    const rawQ = query.trim();
    const matched = results.filter(t => {
      const matchEnglish = t.english.toLowerCase().includes(clean);
      const matchArabic = t.arabic.includes(rawQ);
      const matchDef = t.definition.includes(rawQ);
      const matchAbbr = t.abbreviations?.some(a => a.toLowerCase().includes(clean));
      const matchSyn = t.synonyms?.some(s => s.toLowerCase().includes(clean));
      return matchEnglish || matchArabic || matchDef || matchAbbr || matchSyn;
    });

    return matched.sort((a, b) => {
      const aEn = a.english.toLowerCase();
      const bEn = b.english.toLowerCase();
      const aExact = aEn === clean || a.arabic === rawQ ? 0 : aEn.startsWith(clean) ? 1 : 2;
      const bExact = bEn === clean || b.arabic === rawQ ? 0 : bEn.startsWith(clean) ? 1 : 2;
      return aExact - bExact;
    });
  }

  /**
   * Exact or close single term lookup
   */
  public searchTerm(termStr: string): DictionaryTerm | undefined {
    if (!termStr || !termStr.trim()) return undefined;
    const clean = termStr.trim().toLowerCase();
    return this.terms.find(t =>
      t.english.toLowerCase() === clean ||
      t.arabic === termStr.trim() ||
      t.abbreviations?.some(a => a.toLowerCase() === clean)
    );
  }

  private escapeRegExp(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  private matchesTokenBoundary(haystack: string, needle: string): boolean {
    const trimmed = needle.trim();
    if (!trimmed) return false;
    const escaped = this.escapeRegExp(trimmed);
    const hasOnlyWordChars = /^[a-z0-9_]+$/i.test(trimmed);
    const regex = hasOnlyWordChars
      ? new RegExp(`\\b${escaped}\\b`, 'i')
      : new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    return regex.test(haystack);
  }

  /**
   * Scans an English or Arabic medical text and extracts all detected medical terms
   */
  public extractTermsFromText(text: string): DictionaryTerm[] {
    if (!text || text.trim().length === 0) return [];

    const matched: DictionaryTerm[] = [];

    for (const term of this.terms) {
      if (term.english && this.matchesTokenBoundary(text, term.english)) {
        matched.push(term);
        continue;
      }
      if (term.abbreviations) {
        let matchedAbbr = false;
        for (const abbr of term.abbreviations) {
          if (abbr && this.matchesTokenBoundary(text, abbr)) {
            matched.push(term);
            matchedAbbr = true;
            break;
          }
        }
        if (matchedAbbr) continue;
      }
      if (term.arabic && text.includes(term.arabic)) {
        if (!matched.some(m => m.id === term.id)) {
          matched.push(term);
        }
      }
    }

    return matched;
  }

  public async getIndexedDBStats(): Promise<IndexedDBStats> {
    return dictionaryIndexedDB.getStats();
  }

  public async forceReindexDatabase(): Promise<boolean> {
    const success = await dictionaryIndexedDB.resetAndReseed();
    if (success) {
      this.loadDictionary();
      this.notify();
    }
    return success;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach(fn => fn());
  }
}

export const dictionaryService = new DictionaryService();
