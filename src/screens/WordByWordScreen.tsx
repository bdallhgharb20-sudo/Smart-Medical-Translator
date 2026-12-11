import React, { useState, useEffect } from 'react';
import {
  BookCheck,
  Sparkles,
  Volume2,
  Copy,
  Check,
  Stethoscope,
  Info,
  ArrowRight,
  GraduationCap
} from 'lucide-react';
import { AppConnectivityMode, WordByWordBreakdown } from '../types';
import { translationEngine } from '../core/translation/TranslationEngine';
import { cleanExtractedMedicalText } from '../core/translation/textCleaner';
import { InterlinearWordView, InterlinearWordToken } from '../components/InterlinearWordView';

interface WordByWordScreenProps {
  connectivity: AppConnectivityMode;
  initialText?: string;
  onNavigateTo: (screenKey: string, payload?: any) => void;
}

export const WordByWordScreen: React.FC<WordByWordScreenProps> = ({
  connectivity,
  initialText,
  onNavigateTo
}) => {
  const [inputText, setInputText] = useState<string>(
    initialText || 'The embryo develops rapidly during the first trimester.'
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [breakdown, setBreakdown] = useState<WordByWordBreakdown | null>({
    originalSentence: 'The embryo develops rapidly during the first trimester.',
    fullTranslation: 'يتطور الجنين بسرعة خلال الثلث الأول من الحمل.',
    words: [
      { english: 'The', arabic: 'الـ', partOfSpeech: 'أداة تعريف', isMedicalTerm: false },
      { english: 'embryo', arabic: 'الجنين', partOfSpeech: 'اسم / مصطلح طبي', isMedicalTerm: true },
      { english: 'develops', arabic: 'يتطور / ينمو', partOfSpeech: 'فعل مضارع', isMedicalTerm: false },
      { english: 'rapidly', arabic: 'بسرعة', partOfSpeech: 'حال (Adverb)', isMedicalTerm: false },
      { english: 'during', arabic: 'خلال / أثناء', partOfSpeech: 'حرف جر زمني', isMedicalTerm: false },
      { english: 'the', arabic: 'الـ', partOfSpeech: 'أداة تعريف', isMedicalTerm: false },
      { english: 'first', arabic: 'الأول', partOfSpeech: 'صفة عددية', isMedicalTerm: false },
      { english: 'trimester', arabic: 'الثلث (3 أشهر)', partOfSpeech: 'مصطلح طبي سريري', isMedicalTerm: true }
    ],
    explanation:
      'توضح الجملة أن الجنين يمر بمراحل تكوين الأعضاء الرئيسية (Organogenesis) والتمايز النسيجي السريع جداً خلال الأسابيع الاثني عشر الأولى من الحمل.',
    keyTerms: [
      { term: 'Embryo', arabic: 'الجنين', field: 'علم الأجنة' },
      { term: 'Trimester', arabic: 'الثلث الحملي', field: 'التوليد والنساء' }
    ]
  });

  useEffect(() => {
    if (initialText && initialText.trim()) {
      setInputText(initialText);
      handleAnalyze(initialText);
    }
  }, [initialText]);

  const handleAnalyze = async (overrideText?: string) => {
    const raw = typeof overrideText === 'string' ? overrideText : inputText;
    const cleaned = cleanExtractedMedicalText(raw, 'en') || raw.trim();
    if (!cleaned) return;
    setLoading(true);
    setBreakdown(null);
    try {
      const res = await translationEngine.getWordByWordBreakdown({
        text: cleaned,
        connectivity
      });
      setBreakdown(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSpeak = (text: string, lang: string = 'en-US') => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      window.speechSynthesis.speak(u);
    }
  };

  return (
    <div className="pb-24 pt-4 px-3 sm:px-6 max-w-4xl mx-auto animate-fadeIn">
      
      {/* Screen Title */}
      <div className="mb-4">
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <BookCheck className="w-5 h-5 text-purple-600" />
          <span>الترجمة التعليمية كلمة بكلمة (Word-by-Word Breakdown)</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          تحليل تركيبي لكل كلمة إنجليزية وترجمتها مع مراعاة السياق العلمي وشرح الجملة بالعربية
        </p>
      </div>

      {/* Input Box */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 mb-6 shadow-xs">
        <label className="block text-xs font-bold text-slate-500 mb-2">أدخل الجملة الطبية لتحليلها:</label>
        <div className="flex flex-col sm:flex-row gap-2">
          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="مثال: The embryo develops rapidly."
            rows={2}
            dir="ltr"
            className="flex-1 px-4 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium outline-none focus:border-purple-500 resize-y text-left"
          />
          <button
            onClick={() => handleAnalyze()}
            disabled={loading || !inputText.trim()}
            className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md transition-colors flex items-center justify-center gap-2 shrink-0"
          >
            {loading ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>تحليل الجملة</span>
          </button>
        </div>

        {/* Quick example presets */}
        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs overflow-x-auto pb-1">
          <span className="text-slate-400 shrink-0">أمثلة سريعة:</span>
          {[
            'The embryo develops rapidly.',
            'Fertilization occurs in the uterine ampulla.',
            'Myocardium contracts to pump oxygenated blood.'
          ].map((ex, i) => (
            <button
              key={i}
              onClick={() => {
                setInputText(ex);
                handleAnalyze(ex);
              }}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-purple-50 hover:text-purple-600 shrink-0 transition-colors"
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      {breakdown && (
        <div className="space-y-4">
          
          {/* 1. Word-by-Word Interlinear Reading Flow (Pristine Textbook Style) */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
            <InterlinearWordView
              tokens={breakdown.words.map(w => ({
                english: w.english,
                arabic: w.arabic,
                isMedicalTerm: w.isMedicalTerm,
                partOfSpeech: w.partOfSpeech,
                definition: w.note,
                lineIndex: w.lineIndex,
                needsReview: w.needsReview,
                isPhoneticFallback: w.isPhoneticFallback
              }))}
              originalText={breakdown.originalSentence}
              fullTranslation={breakdown.fullTranslation}
              explanation={breakdown.explanation}
              showToolbar={true}
              onTermClick={(term) => onNavigateTo('dictionary', { searchQuery: term })}
            />
          </div>

          {/* 2. Full Translation Banner */}
          <div className="bg-gradient-to-r from-blue-50 to-sky-50 dark:from-blue-950/40 dark:to-sky-950/40 rounded-2xl p-5 border border-blue-200 dark:border-blue-900 shadow-xs">
            <div className="text-xs font-bold text-blue-700 dark:text-blue-300 mb-1">
              الترجمة الكاملة السليمة للجملة:
            </div>
            <div className="text-base font-extrabold text-blue-950 dark:text-blue-100 leading-relaxed">
              "{breakdown.fullTranslation}"
            </div>
          </div>

          {/* 3. Scientific Explanation */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800 mb-3">
              <Stethoscope className="w-4 h-4 text-emerald-600" />
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                الشرح العلمي والسياقي لطلاب العلوم الصحية:
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
              {breakdown.explanation}
            </p>
          </div>

          {/* 4. Key Terminology */}
          {breakdown.keyTerms && breakdown.keyTerms.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-xs font-bold text-slate-500 mb-2 block">المصطلحات العلمية المركزة:</span>
              <div className="flex flex-wrap gap-2">
                {breakdown.keyTerms.map((t, i) => (
                  <div
                    key={i}
                    onClick={() => onNavigateTo('dictionary', { searchQuery: t.term })}
                    className="px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-purple-100 transition-colors"
                  >
                    <span>{t.term}</span>
                    <span className="text-purple-400">({t.arabic})</span>
                    <span className="text-[10px] px-1.5 py-0.2 bg-purple-200/60 dark:bg-purple-900 text-purple-800 dark:text-purple-200 rounded-md">
                      {t.field}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      )}

    </div>
  );
};
