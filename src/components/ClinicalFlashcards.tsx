import React, { useState, useMemo, useEffect } from 'react';
import {
  Layers,
  RotateCw,
  Volume2,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  RefreshCw,
  Shuffle,
  ChevronLeft,
  ChevronRight,
  Filter,
  Check,
  ArrowRightLeft,
  Sparkles,
  Award,
  BookOpen,
  Brain
} from 'lucide-react';
import { DictionaryTerm, MedicalDomain } from '../types';
import { MEDICAL_DOMAINS } from '../core/dictionary/medicalDictionaryData';

interface ClinicalFlashcardsProps {
  terms: DictionaryTerm[];
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onNavigateToQuiz?: () => void;
  onNavigateToDictionary?: () => void;
}

export const ClinicalFlashcards: React.FC<ClinicalFlashcardsProps> = ({
  terms,
  onToggleFavorite,
  onNavigateToQuiz,
  onNavigateToDictionary
}) => {
  const [selectedDomain, setSelectedDomain] = useState<MedicalDomain | 'ALL'>('ALL');
  const [onlyFavorites, setOnlyFavorites] = useState<boolean>(false);
  const [onlyNeedsReview, setOnlyNeedsReview] = useState<boolean>(false);
  const [flipDirection, setFlipDirection] = useState<'en_to_ar' | 'ar_to_en'>('en_to_ar');

  // Mastery state map: termId -> 'mastered' | 'needs_review'
  const [masteryMap, setMasteryMap] = useState<Record<string, 'mastered' | 'needs_review'>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('smt_flashcards_mastery');
        return saved ? JSON.parse(saved) : {};
      } catch {
        return {};
      }
    }
    return {};
  });

  // Card navigation state
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);

  // Save mastery to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('smt_flashcards_mastery', JSON.stringify(masteryMap));
    } catch (e) {
      console.warn('Failed to save flashcards mastery', e);
    }
  }, [masteryMap]);

  // Filtered terms
  const filteredTerms = useMemo(() => {
    return terms.filter(t => {
      if (onlyFavorites && !t.isFavorite) return false;
      if (selectedDomain !== 'ALL' && t.domain !== selectedDomain) return false;
      if (onlyNeedsReview && masteryMap[t.id] !== 'needs_review') return false;
      return true;
    });
  }, [terms, onlyFavorites, selectedDomain, onlyNeedsReview, masteryMap]);

  // Keep index within bounds
  useEffect(() => {
    if (currentIndex >= filteredTerms.length) {
      setCurrentIndex(Math.max(0, filteredTerms.length - 1));
      setIsFlipped(false);
    }
  }, [filteredTerms.length, currentIndex]);

  const currentTerm = filteredTerms[currentIndex] || null;

  // Speak audio
  const handleSpeak = (text: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      window.speechSynthesis.speak(u);
    }
  };

  // Flip card
  const toggleFlip = () => {
    setIsFlipped(f => !f);
  };

  // Mark as Mastered
  const handleMarkMastered = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentTerm) return;
    setMasteryMap(prev => ({ ...prev, [currentTerm.id]: 'mastered' }));
    handleNext();
  };

  // Mark as Needs Review
  const handleMarkNeedsReview = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentTerm) return;
    setMasteryMap(prev => ({ ...prev, [currentTerm.id]: 'needs_review' }));
    handleNext();
  };

  // Navigation
  const handleNext = () => {
    if (currentIndex < filteredTerms.length - 1) {
      setCurrentIndex(i => i + 1);
      setIsFlipped(false);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex(i => i - 1);
      setIsFlipped(false);
    }
  };

  // Shuffle deck
  const handleShuffle = () => {
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  // Mastery statistics
  const totalTermsCount = terms.length;
  const masteredCount = Object.values(masteryMap).filter(v => v === 'mastered').length;
  const needsReviewCount = Object.values(masteryMap).filter(v => v === 'needs_review').length;
  const masteryPercentage = totalTermsCount > 0 ? Math.round((masteredCount / totalTermsCount) * 100) : 0;

  return (
    <div className="max-w-2xl mx-auto py-4 animate-fadeIn">
      {/* Header & Mastery Status */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm mb-5 text-right">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-4">
          <div>
            <div className="flex items-center gap-2 mb-1 justify-end sm:justify-start">
              <span className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-violet-600" />
                <span>بطاقات التعلم السريري والمراجعة التفاعلية</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              طريقة التكرار المتباعد لترسيخ المصطلحات الطبية والتشريحية للاختبارات والمستشفى
            </p>
          </div>

          {/* Quick Study Navigation */}
          {onNavigateToQuiz && (
            <button
              onClick={onNavigateToQuiz}
              className="px-3.5 py-2 rounded-xl bg-violet-50 dark:bg-violet-950 text-violet-700 dark:text-violet-300 font-bold text-xs border border-violet-200 dark:border-violet-900 hover:bg-violet-100 flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Brain className="w-3.5 h-3.5 text-violet-600" />
              <span>بدء اختبار سريري (Quiz)</span>
            </button>
          )}
        </div>

        {/* Progress & Mastery Bar */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">
            <span className="flex items-center gap-2">
              <span className="text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>متقن: {masteredCount}</span>
              </span>
              <span className="text-amber-600 flex items-center gap-1 mr-2">
                <RotateCw className="w-3.5 h-3.5" />
                <span>يحتاج مراجعة: {needsReviewCount}</span>
              </span>
            </span>
            <span className="text-violet-600 font-extrabold">
              نسبة الإتقان الكلية: {masteryPercentage}%
            </span>
          </div>

          <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
            <div
              className="bg-gradient-to-r from-emerald-500 to-violet-600 h-full rounded-full transition-all duration-300"
              style={{ width: `${masteryPercentage}%` }}
            />
          </div>
        </div>
      </div>

      {/* Control Bar: Filters & Direction */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs mb-5 space-y-3 text-right">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Medical Domain Dropdown */}
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedDomain}
              onChange={(e) => {
                setSelectedDomain(e.target.value as any);
                setCurrentIndex(0);
                setIsFlipped(false);
              }}
              className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 outline-none cursor-pointer"
            >
              <option value="ALL">جميع التخصصات ({terms.length})</option>
              {MEDICAL_DOMAINS.map(d => (
                <option key={d} value={d}>
                  {d} ({terms.filter(t => t.domain === d).length})
                </option>
              ))}
            </select>
          </div>

          {/* Toggle Direction (En -> Ar / Ar -> En) */}
          <button
            onClick={() => {
              setFlipDirection(d => (d === 'en_to_ar' ? 'ar_to_en' : 'en_to_ar'));
              setIsFlipped(false);
            }}
            className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-100"
            title="تبديل اتجاه البطاقة"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-500" />
            <span>
              {flipDirection === 'en_to_ar' ? 'إنجليزي ← عربي' : 'عربي ← إنجليزي'}
            </span>
          </button>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            onClick={() => {
              setOnlyFavorites(!onlyFavorites);
              setCurrentIndex(0);
              setIsFlipped(false);
            }}
            className={`px-3 py-1 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
              onlyFavorites
                ? 'bg-amber-50 dark:bg-amber-950 border-amber-300 text-amber-700 dark:text-amber-300 shadow-xs'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <BookmarkCheck className="w-3.5 h-3.5" />
            <span>المفضلة فقط ({terms.filter(t => t.isFavorite).length})</span>
          </button>

          <button
            onClick={() => {
              setOnlyNeedsReview(!onlyNeedsReview);
              setCurrentIndex(0);
              setIsFlipped(false);
            }}
            className={`px-3 py-1 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
              onlyNeedsReview
                ? 'bg-amber-50 dark:bg-amber-950 border-amber-300 text-amber-700 dark:text-amber-300 shadow-xs'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>يحتاج مراجعة فقط ({needsReviewCount})</span>
          </button>

          <span className="text-xs text-slate-400 mr-auto font-medium">
            المعروض: {filteredTerms.length} بطاقة
          </span>
        </div>
      </div>

      {/* Main Flashcard View */}
      {filteredTerms.length > 0 && currentTerm ? (
        <div className="space-y-4">
          {/* Card Indicator */}
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold px-2">
            <span>
              بطاقة <span className="text-violet-600 font-extrabold">{currentIndex + 1}</span> من{' '}
              {filteredTerms.length}
            </span>

            {/* Current card status tag */}
            {masteryMap[currentTerm.id] === 'mastered' && (
              <span className="text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> تم الحفظ
              </span>
            )}
            {masteryMap[currentTerm.id] === 'needs_review' && (
              <span className="text-amber-600 flex items-center gap-1">
                <RotateCw className="w-3.5 h-3.5" /> تحتاج تكرار
              </span>
            )}
          </div>

          {/* 3D Flip Card Container */}
          <div
            onClick={toggleFlip}
            className="w-full min-h-[340px] bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border-2 border-violet-300/80 dark:border-violet-800 shadow-xl cursor-pointer flex flex-col justify-between items-center text-center transition-all hover:scale-[1.01] hover:border-violet-500 relative select-none"
          >
            {/* Top Bar on Card */}
            <div className="w-full flex items-center justify-between text-xs">
              <span className="px-2.5 py-1 rounded-full bg-violet-50 dark:bg-violet-950 text-violet-700 dark:text-violet-300 font-bold border border-violet-200 dark:border-violet-900">
                {currentTerm.domain}
              </span>

              <div className="flex items-center gap-2">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSpeak(currentTerm.english);
                  }}
                  className="p-1.5 text-slate-400 hover:text-violet-600 rounded-lg transition-colors"
                  title="نطق المصطلح بالإنجليزي"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                <button
                  onClick={(e) => onToggleFavorite(currentTerm.id, e)}
                  className="p-1.5 text-slate-400 hover:text-amber-500 rounded-lg transition-colors"
                  title="إضافة للمفضلة"
                >
                  {currentTerm.isFavorite ? (
                    <BookmarkCheck className="w-4 h-4 text-amber-500 fill-amber-500" />
                  ) : (
                    <Bookmark className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Card Content (Front vs Back) */}
            <div className="my-auto py-6 px-4">
              {!isFlipped ? (
                /* FRONT */
                <div className="animate-fadeIn space-y-3">
                  <div className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white font-sans tracking-wide">
                    {flipDirection === 'en_to_ar' ? currentTerm.english : currentTerm.arabic}
                  </div>

                  {flipDirection === 'en_to_ar' && currentTerm.abbreviations && currentTerm.abbreviations.length > 0 && (
                    <div className="text-xs font-mono font-bold text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/60 inline-block px-3 py-1 rounded-lg">
                      الاختصار: {currentTerm.abbreviations.join(', ')}
                    </div>
                  )}

                  <p className="text-xs text-slate-400 pt-2 font-medium">
                    (انقر في أي مكان على البطاقة لعرض الإجابة والشرح الطبي)
                  </p>
                </div>
              ) : (
                /* BACK */
                <div className="animate-fadeIn space-y-4 max-w-lg text-right">
                  <div className="text-xl sm:text-2xl font-black text-violet-700 dark:text-violet-300">
                    {flipDirection === 'en_to_ar' ? currentTerm.arabic : currentTerm.english}
                  </div>

                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed font-medium bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                    {currentTerm.definition}
                  </p>

                  {currentTerm.examples && currentTerm.examples.length > 0 && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-indigo-50/50 dark:bg-indigo-950/30 p-2.5 rounded-xl border border-indigo-100 dark:border-indigo-900/40">
                      <span className="font-bold text-indigo-700 dark:text-indigo-300">سياق سريري:</span> {currentTerm.examples[0]}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Flip Indicator */}
            <div className="w-full flex items-center justify-between text-xs text-slate-400 pt-3 border-t border-slate-100 dark:border-slate-800">
              <span className="text-[11px]">
                {isFlipped ? 'الوجه الخلفي (الشرح)' : 'الوجه الأمامي'}
              </span>
              <span className="flex items-center gap-1 text-violet-600 font-bold text-xs">
                <RotateCw className="w-3.5 h-3.5" />
                <span>قلب البطاقة</span>
              </span>
            </div>
          </div>

          {/* Quick Mastery Buttons: Mastered vs Needs Review */}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={handleMarkNeedsReview}
              className="py-3 px-4 rounded-2xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-xs"
            >
              <RotateCw className="w-4 h-4 text-amber-600" />
              <span>يحتاج مراجعة (تكرار)</span>
            </button>

            <button
              onClick={handleMarkMastered}
              className="py-3 px-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>عرفت المصطلح (متقن)</span>
            </button>
          </div>

          {/* Navigation Controls: Previous / Next */}
          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              onClick={handlePrev}
              disabled={currentIndex === 0}
              className="flex-1 py-3 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
              <span>البطاقة السابقة</span>
            </button>

            <button
              onClick={handleNext}
              disabled={currentIndex === filteredTerms.length - 1}
              className="flex-1 py-3 px-4 bg-violet-600 hover:bg-violet-700 text-white rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md shadow-violet-600/20 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>البطاقة التالية</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-10 text-center border border-slate-200 dark:border-slate-800">
          <Layers className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 mb-1">
            لا توجد بطاقات مطابقة للفلاتر المحددة
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            حاول إلغاء تحديد المفضلة أو اختيار "جميع التخصصات".
          </p>
          <button
            onClick={() => {
              setSelectedDomain('ALL');
              setOnlyFavorites(false);
              setOnlyNeedsReview(false);
            }}
            className="px-4 py-2 bg-violet-600 text-white rounded-xl text-xs font-bold"
          >
            إعادة تعيين الفلاتر
          </button>
        </div>
      )}
    </div>
  );
};
