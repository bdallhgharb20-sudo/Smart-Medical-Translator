import { LibraryItem } from '../../types';

const INITIAL_LIBRARY_ITEMS: LibraryItem[] = [
  {
    id: 'lib-1',
    title: 'محاضرة علم الأجنة: مراحل الإخصاب الأولى (Fertilization)',
    type: 'pdf',
    dateAdded: '2026-10-01',
    pageCount: 14,
    sourceLang: 'en',
    status: 'completed',
    progressPercent: 100,
    category: 'علم الأجنة',
    originalContent: 'Fertilization is the fusion of gametes to initiate the development of a new individual organism. In humans, the process involves a sperm fusing with an ovum in the ampulla of the fallopian tube, yielding a diploid zygote.',
    translatedContent: 'الإخصاب هو عملية اندماج الجاميتات لبدء تطور كائن حي جديد. عند الإنسان، تتضمن العملية اندماج حيوان منوي مع بويضة في أمبولة قناة فالوب، مما ينتج لاقحة (زيجوت) ثنائية الصيغة الصبغية.',
    summary: 'تستعرض المحاضرة التسلسل الزمني للإخصاب وانقسامات الزيجوت وانغراس الكيسة الأريمية في بطانة الرحم.',
    isFavorite: true
  },
  {
    id: 'lib-2',
    title: 'مخطط تشريح القلب وعضلة البطين الأيسر',
    type: 'image',
    dateAdded: '2026-10-02',
    pageCount: 1,
    sourceLang: 'en',
    status: 'completed',
    progressPercent: 100,
    category: 'التشريح',
    originalContent: 'Anterior view showing the aorta arch, left ventricle, and surrounding thick myocardium layer.',
    translatedContent: 'منظر أمامي يوضح قوس الشريان الأبهر، والبطين الأيسر، وطبقة عضلة القلب السميكة المحيطة.',
    summary: 'مخطط مع أسهم توضيحية لترجمة التسميات الإنجليزية التشريحية للقلب إلى العربية.',
    isFavorite: true
  },
  {
    id: 'lib-3',
    title: 'ملزمة الأدوية: حركية الدواء والتوافر الحيوي (Pharmacology)',
    type: 'docx',
    dateAdded: '2026-10-03',
    pageCount: 8,
    sourceLang: 'en',
    status: 'in_progress',
    progressPercent: 65,
    category: 'الأدوية',
    originalContent: 'Bioavailability defines the rate and extent to which the active drug substance is absorbed and becomes available at the site of physiological action.',
    translatedContent: 'يعرف التوافر الحيوي بأنه معدل ونسبة امتصاص المادة الدوائية الفعالة ووصولها إلى موقع التأثير الفسيولوجي المنشود.',
    isFavorite: false
  }
];

class LibraryStorage {
  private items: LibraryItem[] = [];
  private listeners: (() => void)[] = [];

  constructor() {
    this.load();
  }

  private load() {
    if (typeof localStorage !== 'undefined') {
      try {
        const stored = localStorage.getItem('smt_library_items');
        if (stored) {
          this.items = JSON.parse(stored);
        } else {
          this.items = [...INITIAL_LIBRARY_ITEMS];
          this.save();
        }
      } catch {
        this.items = [...INITIAL_LIBRARY_ITEMS];
      }
    } else {
      this.items = [...INITIAL_LIBRARY_ITEMS];
    }
  }

  private save() {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('smt_library_items', JSON.stringify(this.items));
    }
    this.notify();
  }

  public getItems(): LibraryItem[] {
    return this.items;
  }

  public getItemById(id: string): LibraryItem | undefined {
    return this.items.find(i => i.id === id);
  }

  public addItem(item: Omit<LibraryItem, 'id' | 'dateAdded'>): LibraryItem {
    const newItem: LibraryItem = {
      ...item,
      id: 'lib-' + Date.now(),
      dateAdded: new Date().toISOString().split('T')[0]
    };
    this.items.unshift(newItem);
    this.save();
    return newItem;
  }

  public updateItem(id: string, updates: Partial<LibraryItem>) {
    const idx = this.items.findIndex(i => i.id === id);
    if (idx !== -1) {
      this.items[idx] = { ...this.items[idx], ...updates };
      this.save();
    }
  }

  public deleteItem(id: string) {
    this.items = this.items.filter(i => i.id !== id);
    this.save();
  }

  public toggleFavorite(id: string) {
    const item = this.items.find(i => i.id === id);
    if (item) {
      item.isFavorite = !item.isFavorite;
      this.save();
    }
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

export const libraryStorage = new LibraryStorage();
