export interface SearchHistoryEntry {
  id: string;
  query: string;
  category?: string;
  timestamp: number;
  formattedDate: string;
  type: 'dictionary' | 'translation';
}

class SearchHistoryService {
  private history: SearchHistoryEntry[] = [];
  private listeners: (() => void)[] = [];

  constructor() {
    this.load();
  }

  private load() {
    if (typeof localStorage !== 'undefined') {
      try {
        const data = localStorage.getItem('smt_search_history');
        if (data) {
          this.history = JSON.parse(data);
        } else {
          // Initial seed search history
          this.history = [
            {
              id: 'hist-1',
              query: 'Fertilization',
              category: 'علم الأجنة',
              timestamp: Date.now() - 3600000 * 2,
              formattedDate: 'اليوم، منذ ساعتين',
              type: 'dictionary'
            },
            {
              id: 'hist-2',
              query: 'Myocardium',
              category: 'التشريح',
              timestamp: Date.now() - 3600000 * 5,
              formattedDate: 'اليوم، منذ 5 ساعات',
              type: 'dictionary'
            },
            {
              id: 'hist-3',
              query: 'Bioavailability',
              category: 'الأدوية',
              timestamp: Date.now() - 86400000,
              formattedDate: 'أمس',
              type: 'translation'
            }
          ];
          this.save();
        }
      } catch {
        this.history = [];
      }
    }
  }

  private save() {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('smt_search_history', JSON.stringify(this.history));
    }
    this.notify();
  }

  public getHistory(type?: 'dictionary' | 'translation'): SearchHistoryEntry[] {
    if (type) {
      return this.history.filter(h => h.type === type);
    }
    return this.history;
  }

  public addEntry(query: string, type: 'dictionary' | 'translation' = 'dictionary', category?: string) {
    if (!query || !query.trim()) return;
    const clean = query.trim();

    // Remove existing identical query to place it at the top
    this.history = this.history.filter(h => h.query.toLowerCase() !== clean.toLowerCase());

    const now = new Date();
    const formattedDate = `${now.toLocaleDateString('ar-EG', { month: 'short', day: 'numeric' })} - ${now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}`;

    const newEntry: SearchHistoryEntry = {
      id: 'sh-' + Date.now(),
      query: clean,
      category,
      timestamp: Date.now(),
      formattedDate,
      type
    };

    this.history.unshift(newEntry);
    // Keep last 30 entries
    if (this.history.length > 30) {
      this.history = this.history.slice(0, 30);
    }
    this.save();
  }

  public deleteEntry(id: string) {
    this.history = this.history.filter(h => h.id !== id);
    this.save();
  }

  public clearHistory(type?: 'dictionary' | 'translation') {
    if (type) {
      this.history = this.history.filter(h => h.type !== type);
    } else {
      this.history = [];
    }
    this.save();
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter(l => l !== fn);
    };
  }

  private notify() {
    this.listeners.forEach(fn => fn());
  }
}

export const searchHistoryService = new SearchHistoryService();
