import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Search,
  Bookmark,
  BookmarkCheck,
  Plus,
  Volume2,
  Filter,
  Layers,
  Sparkles,
  HelpCircle,
  RotateCw,
  Check,
  Stethoscope,
  History,
  Clock,
  X,
  Trash2,
  Database,
  RefreshCw,
  Wifi,
  WifiOff,
  CheckCircle2,
  Brain,
  FolderPlus,
  Folder
} from 'lucide-react';
import { DictionaryTerm, MedicalDomain } from '../types';
import { dictionaryService } from '../core/dictionary/DictionaryService';
import { MEDICAL_DOMAINS } from '../core/dictionary/medicalDictionaryData';
import { searchHistoryService, SearchHistoryEntry } from '../core/storage/SearchHistoryService';
import { dictionaryIndexedDB, IndexedDBStats } from '../core/storage/DictionaryIndexedDB';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { SupportChannels } from '../components/SupportChannels';
import { ClinicalQuiz } from '../components/ClinicalQuiz';
import { ClinicalFlashcards } from '../components/ClinicalFlashcards';
import { DictionaryCategoriesModal } from '../components/DictionaryCategoriesModal';

interface DictionaryScreenProps {
  initialSearchQuery?: string;
  initialTab?: 'dictionary' | 'flashcards' | 'quiz';
  onNavigateTo: (screenKey: string, payload?: any) => void;
}

export const DictionaryScreen: React.FC<DictionaryScreenProps> = ({
  initialSearchQuery = '',
  initialTab = 'dictionary',
  onNavigateTo
}) => {
  const [searchQuery, setSearchQuery] = useState<string>(initialSearchQuery);
  const [selectedDomain, setSelectedDomain] = useState<MedicalDomain | 'ALL'>('ALL');
  const [onlyFavorites, setOnlyFavorites] = useState<boolean>(false);
  const [terms, setTerms] = useState<DictionaryTerm[]>(dictionaryService.getAllTerms());
  const [activeTab, setActiveTab] = useState<'dictionary' | 'flashcards' | 'quiz'>(initialTab);
  const [showCategoriesModal, setShowCategoriesModal] = useState<boolean>(false);
  const [allDomainsList, setAllDomainsList] = useState<string[]>(() => dictionaryService.getAllDomains());
  const [visibleLimit, setVisibleLimit] = useState<number>(60);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
    if (initialSearchQuery !== undefined && initialSearchQuery !== '') {
      setSearchQuery(initialSearchQuery);
    }
  }, [initialTab, initialSearchQuery]);

  // Network and IndexedDB state
  const isOnline = useOnlineStatus();
  const [idbStats, setIdbStats] = useState<IndexedDBStats | null>(null);
  const [isReindexing, setIsReindexing] = useState<boolean>(false);
  const [reindexSuccess, setReindexSuccess] = useState<boolean>(false);

  // Search History state
  const [historyList, setHistoryList] = useState<SearchHistoryEntry[]>(searchHistoryService.getHistory('dictionary'));
  const [showHistoryPanel, setShowHistoryPanel] = useState<boolean>(false);

  // Flashcards state
  const [flashcardIndex, setFlashcardIndex] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);

  // New term modal state
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [newEnglish, setNewEnglish] = useState<string>('');
  const [newArabic, setNewArabic] = useState<string>('');
  const [newDefinition, setNewDefinition] = useState<string>('');
  const [newDomain, setNewDomain] = useState<MedicalDomain>('علم الأجنة');
  const [isAddingCustomDomain, setIsAddingCustomDomain] = useState<boolean>(false);
  const [customDomainInput, setCustomDomainInput] = useState<string>('');

  useEffect(() => {
    const unsubDict = dictionaryService.subscribe(() => {
      setTerms([...dictionaryService.getAllTerms()]);
      setAllDomainsList(dictionaryService.getAllDomains());
      updateStats();
    });
    const unsubHist = searchHistoryService.subscribe(() => {
      setHistoryList([...searchHistoryService.getHistory('dictionary')]);
    });

    updateStats();

    return () => {
      unsubDict();
      unsubHist();
    };
  }, []);

  const termCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    terms.forEach(t => {
      counts[t.domain] = (counts[t.domain] || 0) + 1;
    });
    return counts;
  }, [terms]);

  const updateStats = () => {
    dictionaryIndexedDB.getStats().then(s => setIdbStats(s));
  };

  const handleReindex = async () => {
    setIsReindexing(true);
    try {
      await dictionaryService.forceReindexDatabase();
      await updateStats();
      setReindexSuccess(true);
      setTimeout(() => setReindexSuccess(false), 2500);
    } finally {
      setIsReindexing(false);
    }
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (val.trim().length >= 3) {
      searchHistoryService.addEntry(val.trim(), 'dictionary', selectedDomain !== 'ALL' ? selectedDomain : undefined);
    }
  };

  const handleSelectHistoryItem = (query: string) => {
    setSearchQuery(query);
    setShowHistoryPanel(false);
    searchHistoryService.addEntry(query, 'dictionary');
  };

  useEffect(() => {
    setVisibleLimit(60);
  }, [searchQuery, selectedDomain, onlyFavorites]);

  const filteredTerms = React.useMemo(() => {
    const base = terms.filter(t => {
      if (onlyFavorites && !t.isFavorite) return false;
      if (selectedDomain !== 'ALL' && t.domain !== selectedDomain) return false;
      if (!searchQuery.trim()) return true;

      const q = searchQuery.toLowerCase().trim();
      const rawQ = searchQuery.trim();
      return (
        t.english.toLowerCase().includes(q) ||
        t.arabic.includes(rawQ) ||
        t.definition.includes(rawQ) ||
        t.abbreviations?.some(a => a.toLowerCase().includes(q))
      );
    });

    const q = searchQuery.toLowerCase().trim();
    if (!q) return base;
    const rawQ = searchQuery.trim();
    return [...base].sort((a, b) => {
      const aEn = a.english.toLowerCase();
      const bEn = b.english.toLowerCase();
      const aScore = aEn === q || a.arabic === rawQ ? 0 : aEn.startsWith(q) ? 1 : 2;
      const bScore = bEn === q || b.arabic === rawQ ? 0 : bEn.startsWith(q) ? 1 : 2;
      return aScore - bScore;
    });
  }, [terms, onlyFavorites, selectedDomain, searchQuery]);

  const displayedTerms = React.useMemo(
    () => filteredTerms.slice(0, visibleLimit),
    [filteredTerms, visibleLimit]
  );

  const handleToggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    dictionaryService.toggleFavorite(id);
  };

  const handleSpeak = (text: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = 0.9;
      window.speechSynthesis.speak(u);
    }
  };

  const handleAddTerm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEnglish.trim() || !newArabic.trim() || !newDefinition.trim()) return;

    dictionaryService.addCustomTerm({
      english: newEnglish.trim(),
      arabic: newArabic.trim(),
      definition: newDefinition.trim(),
      domain: newDomain
    });

    setNewEnglish('');
    setNewArabic('');
    setNewDefinition('');
    setShowAddModal(false);
  };

  const currentFlashcard = filteredTerms[flashcardIndex] || terms[0];

  return (
    <div className="pb-24 pt-4 px-3 sm:px-6 max-w-5xl mx-auto animate-fadeIn">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-violet-600" />
            <span>القاموس الشامل (حتّي الطبي + أكسفورد)</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            معجم حتّي الطبي وقاموس أكسفورد الشامل (العام والأكاديمي والتقني) للعمل دون إنترنت
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Mode Switch: Dictionary vs Flashcards vs Quiz */}
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs gap-1">
            <button
              onClick={() => setActiveTab('dictionary')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'dictionary'
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>دليل المصطلحات</span>
            </button>
            <button
              onClick={() => setActiveTab('flashcards')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'flashcards'
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>بطاقات الفلاش</span>
            </button>
            <button
              onClick={() => setActiveTab('quiz')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'quiz'
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <Brain className="w-3.5 h-3.5" />
              <span>اختبارات ذاتية (Quiz)</span>
            </button>
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            className="p-2 bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 rounded-xl hover:bg-violet-100 transition-colors"
            title="إضافة مصطلح طبي مخصص"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* IndexedDB Local Caching & Offline Status Banner */}
      <div className="bg-gradient-to-r from-violet-900/10 via-slate-900/5 to-blue-900/10 dark:from-violet-950/50 dark:to-slate-900/50 border border-violet-200/80 dark:border-violet-900/60 rounded-2xl p-3 sm:p-4 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-violet-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-violet-500/20">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                قاعدة بيانات القاموس المحلي (IndexedDB Storage)
              </span>
              <span className="text-[10px] px-2 py-0.2 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                <span>جاهز 100% بدون إنترنت</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {idbStats?.termsCount || terms.length} مصطلحاً مفهرساً عبر {idbStats?.domainsCount || 15} تخصصاً • محرك التخزين: {idbStats?.storageEngine || 'IndexedDB'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {!isOnline && (
            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-800 flex items-center gap-1">
              <WifiOff className="w-3 h-3" />
              <span>أنت غير متصل (يعمل محلياً)</span>
            </span>
          )}

          <button
            onClick={handleReindex}
            disabled={isReindexing}
            className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs disabled:opacity-50"
            title="إعادة فحص ومزامنة قاعدة بيانات IndexedDB"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-violet-600 ${isReindexing ? 'animate-spin' : ''}`} />
            <span>{isReindexing ? 'جاري الفحص...' : 'إعادة الفهرسة'}</span>
          </button>
        </div>
      </div>

      {reindexSuccess && (
        <div className="mb-3 p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>تمت إعادة مزامنة وفهرسة كافة المصطلحات الطبية في IndexedDB بنجاح!</span>
        </div>
      )}

      {activeTab === 'dictionary' ? (
        <>
          {/* Search bar & Filter */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 mb-4 shadow-xs relative">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1 relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  onFocus={() => setShowHistoryPanel(true)}
                  placeholder="ابحث بالإنجليزية أو العربية (مثل: Fertilization, عضلة القلب, Apoptosis)..."
                  className="w-full pr-10 pl-10 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium outline-none focus:border-violet-500"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute left-3 top-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setShowHistoryPanel(!showHistoryPanel)}
                  className={`px-3 py-2.5 rounded-xl text-xs font-bold border transition-colors flex items-center justify-center gap-1.5 ${
                    showHistoryPanel
                      ? 'bg-violet-50 dark:bg-violet-950 border-violet-300 text-violet-700 dark:text-violet-300'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                  title="سجل تاريخ البحث"
                >
                  <History className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                  <span className="hidden sm:inline">سجل البحث ({historyList.length})</span>
                </button>

                <button
                  onClick={() => setOnlyFavorites(!onlyFavorites)}
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-colors flex items-center justify-center gap-1.5 ${
                    onlyFavorites
                      ? 'bg-amber-50 dark:bg-amber-950 border-amber-300 text-amber-700 dark:text-amber-300'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <BookmarkCheck className="w-4 h-4" />
                  <span>المفضلة</span>
                </button>
              </div>
            </div>

            {/* Search History Dropdown / Panel */}
            {showHistoryPanel && (
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 animate-fadeIn">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-violet-500" />
                    <span>تاريخ وسجل عمليات البحث الأخيرة:</span>
                  </span>
                  {historyList.length > 0 && (
                    <button
                      onClick={() => searchHistoryService.clearHistory('dictionary')}
                      className="text-[11px] text-red-500 hover:text-red-700 flex items-center gap-1 font-semibold"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>مسح التاريخ</span>
                    </button>
                  )}
                </div>

                {historyList.length > 0 ? (
                  <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pt-1">
                    {historyList.map(entry => (
                      <div
                        key={entry.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-50/70 dark:bg-violet-950/40 text-violet-900 dark:text-violet-200 border border-violet-200/80 dark:border-violet-900/60 text-xs transition-all hover:bg-violet-100 dark:hover:bg-violet-900/40"
                      >
                        <button
                          onClick={() => handleSelectHistoryItem(entry.query)}
                          className="font-bold flex items-center gap-1.5 text-right"
                        >
                          <Search className="w-3 h-3 text-violet-500" />
                          <span>{entry.query}</span>
                        </button>
                        <span className="text-[10px] text-slate-400 font-normal pr-1 border-r border-violet-200 dark:border-violet-800">
                          {entry.formattedDate}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            searchHistoryService.deleteEntry(entry.id);
                          }}
                          className="text-slate-400 hover:text-red-500 mr-1 p-0.5"
                          title="حذف هذا المصطلح من السجل"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic py-1">لا توجد عمليات بحث مسجلة حتى الآن.</p>
                )}
              </div>
            )}

            {/* Medical Domains Horizontal Scrollbar */}
            <div className="flex items-center gap-1.5 overflow-x-auto pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 scrollbar-none">
              {/* Category Manager Modal Button */}
              <button
                type="button"
                onClick={() => setShowCategoriesModal(true)}
                className="px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 bg-violet-50 dark:bg-violet-950/80 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 hover:bg-violet-100 dark:hover:bg-violet-900/60 flex items-center gap-1.5 transition-all shadow-xs"
                title="إدارة وتصفح تصنيفات القاموس وإضافة تصنيف مخصص"
              >
                <FolderPlus className="w-3.5 h-3.5 text-violet-600" />
                <span>إدارة وتصفح التصنيفات ({allDomainsList.length})</span>
              </button>

              <button
                onClick={() => setSelectedDomain('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all ${
                  selectedDomain === 'ALL'
                    ? 'bg-violet-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                جميع التخصصات ({terms.length})
              </button>

              {allDomainsList.map(dom => (
                <button
                  key={dom}
                  onClick={() => setSelectedDomain(dom)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all ${
                    selectedDomain === dom
                      ? 'bg-violet-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  {dom} {termCounts[dom] ? `(${termCounts[dom]})` : ''}
                </button>
              ))}
            </div>
          </div>

          {/* Terms Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {displayedTerms.map(term => (
              <div
                key={term.id}
                className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 hover:border-violet-300 hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white font-sans">
                          {term.english}
                        </h3>
                        <button
                          onClick={(e) => handleSpeak(term.english, e)}
                          className="text-slate-400 hover:text-violet-600 p-0.5 rounded transition-colors"
                          title="نطق المصطلح"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="text-xs font-bold text-violet-700 dark:text-violet-300 mt-0.5">
                        {term.arabic}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-50 dark:bg-violet-950/80 text-violet-700 dark:text-violet-300 font-bold border border-violet-200 dark:border-violet-900">
                        {term.domain}
                      </span>
                      <button
                        onClick={(e) => handleToggleFavorite(term.id, e)}
                        className="p-1 text-slate-400 hover:text-amber-500 rounded-md transition-colors"
                        title="إضافة أو إزالة من المفضلة"
                      >
                        {term.isFavorite ? (
                          <BookmarkCheck className="w-4 h-4 text-amber-500 fill-amber-500" />
                        ) : (
                          <Bookmark className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-2 font-medium">
                    {term.definition}
                  </p>

                  {/* Abbreviations & Synonyms */}
                  {(term.abbreviations || term.synonyms) && (
                    <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500">
                      {term.abbreviations && (
                        <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                          اختصار: {term.abbreviations.join(', ')}
                        </span>
                      )}
                      {term.synonyms && (
                        <span className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                          مرادفات: {term.synonyms.join(', ')}
                        </span>
                      )}
                    </div>
                  )}

                  {term.examples && term.examples.length > 0 && (
                    <p className="text-[11px] text-slate-500 italic mt-2 font-sans">
                      "{term.examples[0]}"
                    </p>
                  )}
                </div>

                {term.source && (
                  <div className="mt-3 pt-2 text-[10px] text-slate-400 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
                    <span>المصدر: {term.source}</span>
                    <button
                      onClick={() => onNavigateTo('word_by_word', { initialText: term.examples?.[0] || term.english })}
                      className="text-violet-600 hover:text-violet-700 font-bold"
                    >
                      تحليل تعليمي ←
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
          {filteredTerms.length > visibleLimit && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleLimit(prev => prev + 60)}
                className="px-5 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold shadow-sm transition-colors"
              >
                عرض المزيد من المصطلحات ({filteredTerms.length - visibleLimit} متبقي)
              </button>
            </div>
          )}
        </>
      ) : activeTab === 'flashcards' ? (
        /* Clinical Flashcards Component */
        <ClinicalFlashcards
          terms={terms}
          onToggleFavorite={handleToggleFavorite}
          onNavigateToQuiz={() => setActiveTab('quiz')}
          onNavigateToDictionary={() => setActiveTab('dictionary')}
        />
      ) : (
        /* Clinical Self-Assessment Quiz Component */
        <ClinicalQuiz
          terms={terms}
          onToggleFavorite={handleToggleFavorite}
          onNavigateToFlashcards={() => setActiveTab('flashcards')}
          onNavigateToDictionary={() => setActiveTab('dictionary')}
        />
      )}

      {/* Support & Contact Section */}
      <SupportChannels className="mt-8" />

      {/* Add Custom Term Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white">
            <h3 className="text-sm font-bold mb-4">إضافة مصطلح طبي مخصص إلى القاموس المحلي</h3>
            <form onSubmit={handleAddTerm} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-500 mb-1">المصطلح بالإنجليزية:</label>
                <input
                  type="text"
                  required
                  value={newEnglish}
                  onChange={(e) => setNewEnglish(e.target.value)}
                  placeholder="e.g. Myocardium"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">الترجمة العربية:</label>
                <input
                  type="text"
                  required
                  value={newArabic}
                  onChange={(e) => setNewArabic(e.target.value)}
                  placeholder="مثال: عضلة القلب"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">التخصص أو التصنيف الطبي:</label>
                <div className="flex gap-2">
                  <select
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value as any)}
                    className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
                  >
                    {allDomainsList.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setIsAddingCustomDomain(!isAddingCustomDomain)}
                    className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-xl font-bold text-xs"
                    title="إضافة تصنيف جديد"
                  >
                    {isAddingCustomDomain ? 'إلغاء' : '+ تصنيف جديد'}
                  </button>
                </div>

                {isAddingCustomDomain && (
                  <div className="flex gap-2 mt-2 p-2.5 bg-violet-50 dark:bg-violet-950/40 rounded-xl border border-violet-200 dark:border-violet-900 animate-fadeIn">
                    <input
                      type="text"
                      value={customDomainInput}
                      onChange={(e) => setCustomDomainInput(e.target.value)}
                      placeholder="اسم التصنيف الطبي الجديد..."
                      className="flex-1 px-3 py-1.5 bg-white dark:bg-slate-900 rounded-lg text-xs font-bold border border-slate-300 dark:border-slate-700 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = customDomainInput.trim();
                        if (trimmed) {
                          dictionaryService.addCustomDomain(trimmed);
                          setAllDomainsList(dictionaryService.getAllDomains());
                          setNewDomain(trimmed as any);
                          setCustomDomainInput('');
                          setIsAddingCustomDomain(false);
                        }
                      }}
                      disabled={!customDomainInput.trim()}
                      className="px-3 py-1.5 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white rounded-lg font-bold text-xs"
                    >
                      إضافة
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">الشرح الطبي والتعريف:</label>
                <textarea
                  required
                  value={newDefinition}
                  onChange={(e) => setNewDefinition(e.target.value)}
                  rows={3}
                  placeholder="اكتب الشرح الطبي هنا..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
                />
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="submit"
                  className="flex-1 py-2 bg-violet-600 text-white font-bold rounded-xl"
                >
                  حفظ المصطلح
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-xl"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dictionary Categories Explorer & Manager Modal */}
      <DictionaryCategoriesModal
        isOpen={showCategoriesModal}
        onClose={() => setShowCategoriesModal(false)}
        selectedDomain={selectedDomain}
        onSelectDomain={(d) => setSelectedDomain(d)}
        termCounts={termCounts}
      />

    </div>
  );
};
