import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Brain,
  HelpCircle,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Trophy,
  Volume2,
  Flame,
  Clock,
  Bookmark,
  BookmarkCheck,
  ChevronRight,
  Filter,
  ArrowRight,
  Sparkles,
  Award,
  Layers,
  Zap,
  BookOpen
} from 'lucide-react';
import { DictionaryTerm, MedicalDomain } from '../types';
import { dictionaryService } from '../core/dictionary/DictionaryService';
import { MEDICAL_DOMAINS } from '../core/dictionary/medicalDictionaryData';

interface ClinicalQuizProps {
  terms: DictionaryTerm[];
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onNavigateToFlashcards?: () => void;
  onNavigateToDictionary?: () => void;
}

interface Question {
  id: string;
  term: DictionaryTerm;
  questionType: 'en_to_ar' | 'ar_to_en' | 'definition_to_term';
  questionPrompt: string;
  questionSub?: string;
  correctAnswer: string;
  options: string[];
  explanation: string;
}

export const ClinicalQuiz: React.FC<ClinicalQuizProps> = ({
  terms,
  onToggleFavorite,
  onNavigateToFlashcards,
  onNavigateToDictionary
}) => {
  // Quiz setup settings
  const [selectedDomain, setSelectedDomain] = useState<MedicalDomain | 'ALL'>('ALL');
  const [onlyFavorites, setOnlyFavorites] = useState<boolean>(false);
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [enableTimer, setEnableTimer] = useState<boolean>(true);
  const [quizState, setQuizState] = useState<'setup' | 'active' | 'results'>('setup');

  // Active quiz state
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [isAnswered, setIsAnswered] = useState<boolean>(false);
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [maxStreak, setMaxStreak] = useState<number>(0);
  const [answersHistory, setAnswersHistory] = useState<{
    question: Question;
    userAnswer: string;
    isCorrect: boolean;
  }[]>([]);

  // Timer
  const [timerSeconds, setTimerSeconds] = useState<number>(0);
  const [poolError, setPoolError] = useState<string>('');
  const timerRef = useRef<any>(null);

  // Available candidate terms based on filters
  const candidateTerms = useMemo(() => {
    return terms.filter(t => {
      if (onlyFavorites && !t.isFavorite) return false;
      if (selectedDomain !== 'ALL' && t.domain !== selectedDomain) return false;
      return true;
    });
  }, [terms, onlyFavorites, selectedDomain]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Timer runner
  useEffect(() => {
    if (quizState === 'active' && enableTimer) {
      timerRef.current = setInterval(() => {
        setTimerSeconds(s => s + 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [quizState, enableTimer]);

  // Audio pronunciation helper
  const handleSpeak = (text: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      window.speechSynthesis.speak(u);
    }
  };

  // Generate quiz questions
  const generateQuestions = (termsToUse: DictionaryTerm[], count: number): Question[] => {
    if (termsToUse.length === 0) return [];

    // Shuffle candidate terms
    const shuffled = [...termsToUse].sort(() => 0.5 - Math.random());
    const selected = shuffled.slice(0, Math.min(count, shuffled.length));

    return selected.map((term, index) => {
      // Pick question type randomly or balanced
      const types: ('en_to_ar' | 'ar_to_en' | 'definition_to_term')[] = ['en_to_ar', 'ar_to_en', 'definition_to_term'];
      const qType = types[index % types.length];

      let questionPrompt = '';
      let questionSub: string | undefined = undefined;
      let correctAnswer = '';
      let distractors: string[] = [];

      if (qType === 'en_to_ar') {
        questionPrompt = term.english;
        questionSub = term.abbreviations?.length ? `الاختصار: ${term.abbreviations.join(', ')}` : undefined;
        correctAnswer = term.arabic;

        // Pick 3 distractors in Arabic from other terms
        const otherArabic = terms
          .filter(t => t.id !== term.id)
          .map(t => t.arabic);
        distractors = [...new Set(otherArabic)]
          .sort(() => 0.5 - Math.random())
          .slice(0, 3);
      } else if (qType === 'ar_to_en') {
        questionPrompt = `ما هو المصطلح الطبي الإنجليزي المقابل لـ "${term.arabic}"؟`;
        questionSub = `التخصص: ${term.domain}`;
        correctAnswer = term.english;

        const otherEnglish = terms
          .filter(t => t.id !== term.id)
          .map(t => t.english);
        distractors = [...new Set(otherEnglish)]
          .sort(() => 0.5 - Math.random())
          .slice(0, 3);
      } else {
        // definition_to_term
        questionPrompt = term.definition;
        questionSub = `أي مصطلح طبي يطابق هذا التعريف السريري في تخصص ${term.domain}؟`;
        correctAnswer = `${term.english} (${term.arabic})`;

        const otherCombined = terms
          .filter(t => t.id !== term.id)
          .map(t => `${t.english} (${t.arabic})`);
        distractors = [...new Set(otherCombined)]
          .sort(() => 0.5 - Math.random())
          .slice(0, 3);
      }

      // If we don't have enough distractors, fill with generic medical terms
      while (distractors.length < 3) {
        distractors.push(`خيار سريري بديل ${distractors.length + 1}`);
      }

      // Combine and shuffle options
      const options = [correctAnswer, ...distractors].sort(() => 0.5 - Math.random());

      return {
        id: `q_${term.id}_${index}`,
        term,
        questionType: qType,
        questionPrompt,
        questionSub,
        correctAnswer,
        options,
        explanation: `${term.definition} • الترجمة المعتمدة: ${term.arabic} (${term.english})`
      };
    });
  };

  // Start new quiz
  const handleStartQuiz = (customTermsList?: DictionaryTerm[]) => {
    const pool = customTermsList || candidateTerms;
    if (pool.length < 4) {
      setPoolError('يجب توفر 4 مصطلحات على الأقل لإنشاء خيارات الاختبار. حاول توسيع نطاق التخصص أو إلغاء فلتر المفضلة.');
      setTimeout(() => setPoolError(''), 4500);
      return;
    }
    setPoolError('');

    const generated = generateQuestions(pool, questionCount);
    setQuestions(generated);
    setCurrentIndex(0);
    setSelectedOption(null);
    setIsAnswered(false);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setAnswersHistory([]);
    setTimerSeconds(0);
    setQuizState('active');
  };

  // Retest only missed questions
  const handleRetestMissed = () => {
    const missedTerms = answersHistory
      .filter(a => !a.isCorrect)
      .map(a => a.question.term);

    if (missedTerms.length === 0) return;

    // Remove duplicates
    const uniqueMissed = Array.from(new Map(missedTerms.map(t => [t.id, t])).values());
    handleStartQuiz(uniqueMissed);
  };

  // Handle selecting an option
  const handleSelectOption = (option: string) => {
    if (isAnswered) return;

    const currentQuestion = questions[currentIndex];
    const isCorrect = option === currentQuestion.correctAnswer;

    setSelectedOption(option);
    setIsAnswered(true);

    if (isCorrect) {
      setScore(s => s + 1);
      setStreak(st => {
        const next = st + 1;
        if (next > maxStreak) setMaxStreak(next);
        return next;
      });
    } else {
      setStreak(0);
    }

    setAnswersHistory(prev => [
      ...prev,
      {
        question: currentQuestion,
        userAnswer: option,
        isCorrect
      }
    ]);
  };

  // Next question or finish
  const handleNextQuestion = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(prev => prev + 1);
      setSelectedOption(null);
      setIsAnswered(false);
    } else {
      setQuizState('results');
    }
  };

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  // ==========================================
  // VIEW 1: QUIZ SETUP
  // ==========================================
  if (quizState === 'setup') {
    return (
      <div className="max-w-2xl mx-auto py-4 animate-fadeIn">
        {/* Banner */}
        <div className="bg-gradient-to-br from-violet-600 to-indigo-700 rounded-3xl p-6 sm:p-8 text-white shadow-xl shadow-indigo-600/10 mb-6 text-right relative overflow-hidden">
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-white text-xs font-bold mb-3">
              <Brain className="w-4 h-4 text-amber-300" />
              <span>نظام التقييم السريري الذاتي</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black mb-2">
              اختبر حصيلتك الطبية وعزّز ذاكرتك السريرية
            </h2>
            <p className="text-xs sm:text-sm text-indigo-100 max-w-lg leading-relaxed">
              أسئلة متعددة الخيارات (MCQs) مبنية على أكثر من 500 مصطلح سريري، مع شروحات طبية فورية وتطبيقية تعزز الفهم الأكاديمي للاختبارات والمناوبات.
            </p>
          </div>

          <div className="absolute left-[-20px] bottom-[-20px] w-40 h-40 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        </div>

        {/* Configuration Box */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6 text-right">
          
          {/* Domain Selection */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-violet-500" />
                <span>اختر التخصص الطبي المستهدف:</span>
              </span>
              <span className="text-[11px] font-normal text-slate-400">
                ({candidateTerms.length} مصطلح متاح)
              </span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-1 border border-slate-100 dark:border-slate-800 rounded-2xl">
              <button
                type="button"
                onClick={() => setSelectedDomain('ALL')}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all text-right ${
                  selectedDomain === 'ALL'
                    ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                }`}
              >
                جميع التخصصات ({terms.length})
              </button>
              {MEDICAL_DOMAINS.map(d => {
                const count = terms.filter(t => t.domain === d).length;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelectedDomain(d)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all text-right ${
                      selectedDomain === d
                        ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {d} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Filter by Favorites */}
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/40">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500 text-white">
                <BookmarkCheck className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                  قصر الاختبار على مصطلحات المفضلة
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  اختبر فقط الكلمات التي وضعت لها إشارة مرجعية ({terms.filter(t => t.isFavorite).length} مصطلح)
                </span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={onlyFavorites}
              onChange={(e) => setOnlyFavorites(e.target.checked)}
              className="w-5 h-5 accent-amber-600 rounded cursor-pointer"
            />
          </div>

          {/* Number of Questions */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
              عدد أسئلة الاختبار:
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[5, 10, 15, 20].map(cnt => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setQuestionCount(cnt)}
                  className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                    questionCount === cnt
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {cnt} أسئلة
                </button>
              ))}
            </div>
          </div>

          {/* Options: Timer */}
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-indigo-500" />
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                تفعيل التوقيت وحساب سرعة الإجابة
              </span>
            </div>
            <input
              type="checkbox"
              checked={enableTimer}
              onChange={(e) => setEnableTimer(e.target.checked)}
              className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
            />
          </div>

          {poolError && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 rounded-2xl text-xs font-bold text-rose-700 dark:text-rose-300 text-right animate-fadeIn">
              ⚠️ {poolError}
            </div>
          )}

          {/* Start Button */}
          <button
            onClick={() => handleStartQuiz()}
            disabled={candidateTerms.length < 4}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white font-extrabold text-sm shadow-lg shadow-violet-600/25 flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Zap className="w-4 h-4 text-amber-300" />
            <span>بدء الاختبار السريري الذاتي الآن</span>
          </button>

          {/* Quick shortcuts to other study modes */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            {onNavigateToFlashcards && (
              <button
                onClick={onNavigateToFlashcards}
                className="hover:text-violet-600 flex items-center gap-1 font-bold"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>الانتقال لوضع بطاقات الفلاش (Flashcards) ←</span>
              </button>
            )}
            {onNavigateToDictionary && (
              <button
                onClick={onNavigateToDictionary}
                className="hover:text-violet-600 flex items-center gap-1 font-bold"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>تصفح القاموس الكامل ←</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // VIEW 2: ACTIVE QUIZ
  // ==========================================
  if (quizState === 'active') {
    const currentQ = questions[currentIndex];
    const progressPercent = ((currentIndex + 1) / questions.length) * 100;

    return (
      <div className="max-w-2xl mx-auto py-4 animate-fadeIn">
        {/* Top Status Bar */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs mb-4">
          <div className="flex items-center justify-between mb-2.5 text-xs font-bold">
            <div className="flex items-center gap-3">
              <span className="px-2.5 py-1 rounded-xl bg-violet-50 dark:bg-violet-950/80 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-900">
                السؤال {currentIndex + 1} من {questions.length}
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                الدرجة الحالية: {score}
              </span>
            </div>

            <div className="flex items-center gap-3">
              {streak >= 2 && (
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 animate-bounce">
                  <Flame className="w-4 h-4 fill-amber-500 text-amber-500" />
                  <span>{streak} متتالية!</span>
                </span>
              )}
              {enableTimer && (
                <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 font-mono">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{formatTimer(timerSeconds)}</span>
                </span>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
            <div
              className="bg-gradient-to-r from-violet-600 to-indigo-600 h-full rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Question Card */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-md text-right mb-4">
          {/* Header of Question */}
          <div className="flex items-start justify-between gap-3 mb-4">
            <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold border border-indigo-200 dark:border-indigo-900">
              {currentQ.term.domain}
            </span>

            <div className="flex items-center gap-2">
              <button
                onClick={(e) => onToggleFavorite(currentQ.term.id, e)}
                className="p-1.5 text-slate-400 hover:text-amber-500 rounded-lg transition-colors"
                title="إضافة لمفضلة القاموس"
              >
                {currentQ.term.isFavorite ? (
                  <BookmarkCheck className="w-4 h-4 text-amber-500 fill-amber-500" />
                ) : (
                  <Bookmark className="w-4 h-4" />
                )}
              </button>
              {currentQ.questionType === 'en_to_ar' && (
                <button
                  onClick={() => handleSpeak(currentQ.term.english)}
                  className="p-1.5 text-slate-400 hover:text-violet-600 rounded-lg transition-colors"
                  title="نطق المصطلح بالإنجليزي"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Question Prompt */}
          <div className="mb-6">
            <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-relaxed mb-2">
              {currentQ.questionPrompt}
            </h3>
            {currentQ.questionSub && (
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
                {currentQ.questionSub}
              </p>
            )}
          </div>

          {/* MCQ Options List */}
          <div className="space-y-3 mb-6">
            {currentQ.options.map((opt, idx) => {
              const letter = ['أ', 'ب', 'ج', 'د'][idx] || `${idx + 1}`;
              const isSelected = selectedOption === opt;
              const isCorrect = opt === currentQ.correctAnswer;

              let btnStyle = 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-violet-400 hover:bg-violet-50/50';

              if (isAnswered) {
                if (isCorrect) {
                  btnStyle = 'bg-emerald-50 dark:bg-emerald-950/80 border-emerald-500 text-emerald-800 dark:text-emerald-200 font-bold shadow-xs';
                } else if (isSelected && !isCorrect) {
                  btnStyle = 'bg-rose-50 dark:bg-rose-950/80 border-rose-500 text-rose-800 dark:text-rose-200 font-bold';
                } else {
                  btnStyle = 'bg-slate-50/40 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 text-slate-400 opacity-60';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={isAnswered}
                  onClick={() => handleSelectOption(opt)}
                  className={`w-full p-4 rounded-2xl border text-right transition-all flex items-center justify-between gap-3 text-xs sm:text-sm font-semibold ${btnStyle}`}
                >
                  <span className="flex-1 leading-relaxed">{opt}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {isAnswered && isCorrect && (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {isAnswered && isSelected && !isCorrect && (
                      <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                    )}
                    <span className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs flex items-center justify-center font-bold">
                      {letter}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Post-Answer Explanation Box */}
          {isAnswered && (
            <div className="p-4 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 animate-fadeIn mb-6 text-right">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-900 dark:text-indigo-200 mb-1.5">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                <span>الشرح والتحليل السريري:</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                {currentQ.explanation}
              </p>
              {currentQ.term.examples && currentQ.term.examples.length > 0 && (
                <div className="mt-2 pt-2 border-t border-indigo-100 dark:border-indigo-900/60 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-bold">سياق سريري:</span> {currentQ.term.examples[0]}
                </div>
              )}
            </div>
          )}

          {/* Action Button: Next Question */}
          {isAnswered && (
            <button
              onClick={handleNextQuestion}
              className="w-full py-3.5 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white font-extrabold text-xs sm:text-sm shadow-md shadow-violet-600/20 flex items-center justify-center gap-2 transition-all"
            >
              <span>{currentIndex === questions.length - 1 ? 'عرض النتيجة النهائية' : 'السؤال التالي ←'}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // ==========================================
  // VIEW 3: RESULTS SUMMARY
  // ==========================================
  const percentage = Math.round((score / questions.length) * 100);
  const missedCount = questions.length - score;

  let badgeTitle = 'مستوى سريري استثنائي 🏆';
  let badgeColor = 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200';
  let badgeMsg = 'أداء رائع ومبهر! حصيلتك في المصطلحات الطبية ممتازة وجاهزة للاختبارات والمناوبات السريرية.';

  if (percentage < 60) {
    badgeTitle = 'بحاجة لمزيد من المراجعة 📚';
    badgeColor = 'text-amber-600 bg-amber-50 dark:bg-amber-950/60 border-amber-200';
    badgeMsg = 'بداية جيدة! ركّز على الأسئلة التي أخطأت فيها واستخدم بطاقات Flashcards لترسيخ المفاهيم.';
  } else if (percentage < 80) {
    badgeTitle = 'مستوى متقدم وجيد جداً 🩺';
    badgeColor = 'text-blue-600 bg-blue-50 dark:bg-blue-950/60 border-blue-200';
    badgeMsg = 'استيعاب ممتاز لمعظم المفاهيم مع بعض النقاط التي يمكنك تثبيتها بالإعادة السريعة.';
  }

  return (
    <div className="max-w-2xl mx-auto py-4 animate-fadeIn">
      {/* Score Header Card */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xl text-center mb-6">
        <div className="w-20 h-20 mx-auto rounded-3xl bg-violet-50 dark:bg-violet-950/80 flex items-center justify-center text-violet-600 mb-4 border border-violet-200 dark:border-violet-900">
          <Trophy className="w-10 h-10" />
        </div>

        <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-1">
          اكتمل الاختبار السريري بنجاح
        </h2>

        <div className={`inline-block px-4 py-1.5 rounded-full text-xs font-extrabold border my-3 ${badgeColor}`}>
          {badgeTitle}
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed mb-6">
          {badgeMsg}
        </p>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center mb-6">
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <span className="text-[11px] text-slate-400 block font-bold">النسبة المئوية</span>
            <span className="text-xl font-black text-violet-600 dark:text-violet-400">{percentage}%</span>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <span className="text-[11px] text-slate-400 block font-bold">الإجابات الصحيحة</span>
            <span className="text-xl font-black text-emerald-600">{score} من {questions.length}</span>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <span className="text-[11px] text-slate-400 block font-bold">أعلى تتابع (Streak)</span>
            <span className="text-xl font-black text-amber-500">{maxStreak} 🔥</span>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <span className="text-[11px] text-slate-400 block font-bold">الوقت المستغرق</span>
            <span className="text-xl font-black text-indigo-600 font-mono">{formatTimer(timerSeconds)}</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {missedCount > 0 && (
            <button
              onClick={handleRetestMissed}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-md shadow-amber-500/20 flex items-center gap-1.5 transition-all"
            >
              <RotateCcw className="w-4 h-4" />
              <span>إعادة اختبار الأسئلة الخاطئة فقط ({missedCount})</span>
            </button>
          )}

          <button
            onClick={() => setQuizState('setup')}
            className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs shadow-md shadow-violet-600/20 flex items-center gap-1.5 transition-all"
          >
            <Brain className="w-4 h-4" />
            <span>بدء اختبار جديد</span>
          </button>

          {onNavigateToFlashcards && (
            <button
              onClick={onNavigateToFlashcards}
              className="px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold text-xs transition-all flex items-center gap-1.5"
            >
              <Layers className="w-4 h-4" />
              <span>مراجعة البطاقات (Flashcards)</span>
            </button>
          )}
        </div>
      </div>

      {/* Review All Questions Detailed List */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 text-right px-2">
          مراجعة تفصيلية لجميع أسئلة الاختبار ({questions.length}):
        </h4>

        {answersHistory.map((entry, idx) => (
          <div
            key={idx}
            className={`p-4 rounded-2xl border text-right transition-all ${
              entry.isCorrect
                ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/60'
                : 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] px-2 py-0.5 rounded-full font-bold bg-white dark:bg-slate-800 border">
                {entry.question.term.domain}
              </span>
              <div className="flex items-center gap-1.5 text-xs font-bold">
                {entry.isCorrect ? (
                  <span className="text-emerald-600 flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" /> إجابة صحيحة
                  </span>
                ) : (
                  <span className="text-rose-600 flex items-center gap-1">
                    <XCircle className="w-4 h-4" /> إجابة خاطئة
                  </span>
                )}
              </div>
            </div>

            <div className="font-bold text-sm text-slate-900 dark:text-white mb-2">
              {entry.question.questionPrompt}
            </div>

            <div className="text-xs space-y-1 text-slate-600 dark:text-slate-300">
              <div>
                <span className="font-bold text-slate-400">إجابتك: </span>
                <span className={entry.isCorrect ? 'text-emerald-700 font-bold' : 'text-rose-600 font-bold'}>
                  {entry.userAnswer}
                </span>
              </div>
              {!entry.isCorrect && (
                <div>
                  <span className="font-bold text-slate-400">الإجابة الصحيحة: </span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                    {entry.question.correctAnswer}
                  </span>
                </div>
              )}
              <p className="pt-1 text-[11px] text-slate-500 border-t border-slate-200/60 dark:border-slate-800">
                {entry.question.explanation}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
